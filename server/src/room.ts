import { randomBytes, randomInt } from 'node:crypto';
import type { Socket } from 'socket.io';
import {
  createBot, createMatch, EMOTE_GAP, makeProfile, NET, packPlayer, LEFT_SEAT, RIGHT_SEAT, SIM_DT, stepBot, stepMatch,
} from '@kite-gully/shared';
import type {
  BotState, ClientToServerEvents, KiteInput, MatchEvent, MatchState, MatchStart, PlayerSetup, Profile, RoomView,
  ServerToClientEvents, Snapshot,
} from '@kite-gully/shared';

export type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

const SEATS: readonly PlayerSetup[] = [
  { id: 'p1', team: 'A', ...LEFT_SEAT },
  { id: 'p2', team: 'B', ...RIGHT_SEAT },
];
/** A stand-in should keep the match alive, not win it. */
const STAND_IN_SKILL = 0.3;
/** After a stall, skip time rather than racing to catch up. */
const MAX_CATCH_UP = 0.25;

export interface Member {
  readonly setup: PlayerSetup;
  readonly profile: Profile;
  readonly token: string;
  socket: GameSocket | null;
  ready: boolean;
  hold: boolean;
  ack: number;
  ackAge: number;
  /** Set while a bot is flying for a player who dropped out. */
  bot: BotState | null;
  graceTimer: NodeJS.Timeout | null;
  lastEmote: number;
}

export interface RoomOptions {
  graceSeconds: number;
  matchSeconds?: number | undefined;
  onEmpty: (room: Room) => void;
}

export class Room {
  readonly code: string;
  lastActive = Date.now();
  private readonly options: RoomOptions;
  private members: Member[] = [];
  private match: MatchState | null = null;
  private events: MatchEvent[] = [];
  private loop: NodeJS.Timeout | null = null;
  private clock = 0;
  private owed = 0;
  private sinceSnapshot = 0;

  constructor(code: string, options: RoomOptions) {
    this.code = code;
    this.options = options;
  }

  get playing(): boolean {
    return this.match !== null;
  }

  get full(): boolean {
    return this.members.length >= SEATS.length;
  }

  sockets(): GameSocket[] {
    return this.members.flatMap((m) => (m.socket ? [m.socket] : []));
  }

  view(): RoomView {
    return {
      code: this.code,
      phase: this.playing ? 'playing' : 'lobby',
      players: this.members.map((m) => ({
        id: m.setup.id,
        ...m.profile,
        team: m.setup.team,
        ready: m.ready,
        connected: m.socket !== null,
      })),
    };
  }

  /** Seats a new player. The caller checks `full` and `playing` first. */
  add(socket: GameSocket, wanted: Profile | null): Member {
    const setup = SEATS.find((seat) => !this.members.some((m) => m.setup.id === seat.id));
    if (!setup) throw new Error('Room is full');
    // Two friends can roll the same nickname; the second gets a new one.
    let profile = wanted ?? makeProfile();
    while (this.members.some((m) => m.profile.name === profile.name)) {
      profile = { ...profile, name: makeProfile().name };
    }
    const member: Member = {
      setup,
      profile,
      token: randomBytes(16).toString('hex'),
      socket,
      ready: false,
      hold: false,
      ack: 0,
      ackAge: 0,
      bot: null,
      graceTimer: null,
      lastEmote: 0,
    };
    this.members.push(member);
    this.members.sort((a, b) => a.setup.id.localeCompare(b.setup.id));
    return member;
  }

  /** Returns a dropped player to their seat, taking over from any bot. */
  rejoin(token: string, socket: GameSocket): Member | null {
    const member = this.members.find((m) => m.token === token);
    if (!member) return null;
    const old = member.socket;
    member.socket = socket;
    this.stopGrace(member);
    member.bot = null;
    this.resetInput(member);
    if (old && old !== socket) old.disconnect(true);
    return member;
  }

  /** Tells everyone who is here, and brings a returning player into the match. */
  announce(returning?: Member): void {
    this.lastActive = Date.now();
    const view = this.view();
    for (const member of this.members) member.socket?.emit('room', view);
    if (returning && this.match) {
      returning.socket?.emit('matchStart', this.startFor(returning, this.match));
    }
  }

  setReady(member: Member, ready: boolean): void {
    if (this.playing) return;
    member.ready = ready;
    if (this.full && this.members.every((m) => m.ready && m.socket)) this.start();
    else this.announce();
  }

  setHold(member: Member, hold: boolean): void {
    if (!this.playing) return;
    member.hold = hold;
    member.ack++;
    member.ackAge = 0;
  }

  emote(member: Member, emote: number): void {
    const now = Date.now();
    if (now - member.lastEmote < EMOTE_GAP * 1000) return;
    member.lastEmote = now;
    for (const { socket } of this.members) socket?.emit('emote', { from: member.setup.id, emote });
  }

  /** The connection dropped; the seat is kept for a while. */
  drop(member: Member): void {
    member.socket = null;
    member.ready = false;
    member.hold = false;
    this.stopGrace(member);
    member.graceTimer = setTimeout(() => this.expire(member), this.options.graceSeconds * 1000);
    this.announce();
  }

  /** The player chose to go, so there is no reason to wait for them. */
  leave(member: Member): void {
    member.socket = null;
    this.stopGrace(member);
    this.expire(member);
  }

  close(): void {
    this.stopLoop();
    this.match = null;
    for (const member of this.members) this.stopGrace(member);
    this.members = [];
  }

  private expire(member: Member): void {
    member.graceTimer = null;
    if (this.playing) {
      member.bot = createBot(randomInt(2 ** 32), STAND_IN_SKILL);
    } else {
      this.members = this.members.filter((m) => m !== member);
    }
    // Nobody is here and nobody still has time to come back.
    if (this.members.every((m) => !m.socket && !m.graceTimer)) {
      this.close();
      this.options.onEmpty(this);
      return;
    }
    this.announce();
  }

  private stopGrace(member: Member): void {
    if (member.graceTimer) clearTimeout(member.graceTimer);
    member.graceTimer = null;
  }

  private resetInput(member: Member): void {
    member.hold = false;
    member.ack = 0;
    member.ackAge = 0;
  }

  private start(): void {
    this.match = createMatch(this.members.map((m) => m.setup), this.options.matchSeconds);
    this.events = [];
    this.owed = 0;
    this.sinceSnapshot = 0;
    for (const member of this.members) {
      member.ready = false;
      this.resetInput(member);
    }
    this.announce();
    for (const member of this.members) {
      member.socket?.emit('matchStart', this.startFor(member, this.match));
    }
    this.clock = performance.now();
    this.loop = setInterval(() => this.tick(), 1000 * SIM_DT);
  }

  private tick(): void {
    const now = performance.now();
    this.owed = Math.min(this.owed + (now - this.clock) / 1000, MAX_CATCH_UP);
    this.clock = now;
    while (this.owed >= SIM_DT && this.match) {
      this.owed -= SIM_DT;
      this.match = this.step(this.match);
      if (this.match.ticksLeft <= 0) {
        this.finish(this.match);
        return;
      }
    }
    if (this.match && this.sinceSnapshot >= NET.stepsPerSnapshot) {
      this.sinceSnapshot = 0;
      this.broadcast('state', this.match);
    }
  }

  private step(match: MatchState): MatchState {
    const inputs: Record<string, KiteInput> = {};
    for (const member of this.members) {
      if (member.bot) member.bot = stepBot(member.bot, member.setup.id, match);
      inputs[member.setup.id] = { hold: member.bot?.hold ?? member.hold };
      member.ackAge++;
    }
    const { state, events } = stepMatch(match, inputs);
    this.events.push(...events);
    this.sinceSnapshot++;
    return state;
  }

  private broadcast(event: 'state' | 'matchEnd', match: MatchState): void {
    const shared = {
      players: match.players.map(packPlayer),
      pechs: match.pechs,
      ticksLeft: match.ticksLeft,
      events: this.events,
    };
    for (const { socket, ack, ackAge } of this.members) {
      if (!socket) continue;
      const snapshot: Snapshot = { ...shared, ack, ackAge };
      // A slow phone may skip plain positions, but never a cut or the ending.
      if (event === 'state' && this.events.length === 0) socket.volatile.emit('state', snapshot);
      else socket.emit(event, snapshot);
    }
    this.events = [];
  }

  private finish(match: MatchState): void {
    this.stopLoop();
    this.broadcast('matchEnd', match);
    this.match = null;
    // Seats held by bots open up again for the next round.
    this.members = this.members.filter((m) => !m.bot);
    this.announce();
  }

  private startFor(member: Member, match: MatchState): MatchStart {
    return {
      you: member.setup.id,
      players: this.members.map((m) => ({ ...m.setup, ...m.profile })),
      snapshot: {
        players: match.players.map(packPlayer),
        pechs: match.pechs,
        ticksLeft: match.ticksLeft,
        events: [],
        ack: member.ack,
        ackAge: member.ackAge,
      },
    };
  }

  private stopLoop(): void {
    if (this.loop) clearInterval(this.loop);
    this.loop = null;
  }
}
