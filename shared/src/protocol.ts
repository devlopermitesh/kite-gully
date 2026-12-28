import { WORLD_WIDTH } from './constants.ts';
import type { MatchSize } from './constants.ts';
import type { Profile } from './profile.ts';
import type {
  KiteInput, MatchEvent, MatchState, PlayerSetup, PlayerState, Team, Vec2,
} from './types.ts';

/** A player as listed in the lobby. */
export interface RoomPlayer extends Profile {
  readonly id: string;
  /** Position in SEATS. */
  readonly seat: number;
  readonly team: Team;
  readonly bot: boolean;
  readonly ready: boolean;
  readonly connected: boolean;
}

export interface RoomView {
  readonly code: string;
  readonly phase: 'lobby' | 'playing';
  readonly size: MatchSize;
  readonly players: readonly RoomPlayer[];
}

export type RoomError = 'bad-request' | 'not-found' | 'full' | 'playing' | 'slow-down' | 'busy';

export type JoinReply =
  | {
    readonly ok: true;
    /** The player's id in this room. */
    readonly you: string;
    /** Secret that lets this device return after a dropped connection. */
    readonly token: string;
    readonly room: RoomView;
  }
  | { readonly ok: false; readonly error: RoomError };

/** What changes during a match; the seat itself is sent once, at the start. */
export type PlayerFrame = Omit<PlayerState, 'team' | 'anchor' | 'spin'>;

export interface Snapshot {
  readonly players: readonly PlayerFrame[];
  readonly pechs: MatchState['pechs'];
  readonly ticksLeft: number;
  /** Everything that happened since the previous snapshot. */
  readonly events: readonly MatchEvent[];
  /** How many inputs from the receiving player the server has applied. */
  readonly ack: number;
  /** Steps simulated since the last of those arrived. */
  readonly ackAge: number;
}

export interface MatchStart {
  readonly you: string;
  readonly players: readonly (PlayerSetup & Profile)[];
  readonly snapshot: Snapshot;
}

export interface ClientToServerEvents {
  createRoom: (
    request: { profile: Profile; size: MatchSize }, reply: (result: JoinReply) => void,
  ) => void;
  joinRoom: (
    request: { code: string; profile: Profile }, reply: (result: JoinReply) => void,
  ) => void;
  rejoinRoom: (
    request: { code: string; token: string }, reply: (result: JoinReply) => void,
  ) => void;
  leaveRoom: () => void;
  ready: (request: { ready: boolean }) => void;
  /** Moves to an empty seat, perhaps on the other team. */
  takeSeat: (request: { seat: number }) => void;
  /** Puts a bot in an empty seat, or takes one out. */
  setBot: (request: { seat: number; on: boolean }) => void;
  input: (input: KiteInput) => void;
  /** A position in EMOTES; there is no free text. */
  emote: (request: { emote: number }) => void;
}

export interface ServerToClientEvents {
  room: (room: RoomView) => void;
  matchStart: (start: MatchStart) => void;
  state: (snapshot: Snapshot) => void;
  matchEnd: (snapshot: Snapshot) => void;
  emote: (message: { from: string; emote: number }) => void;
}

/** Four decimals keep prediction accurate at a fraction of the size. */
const round = (value: number): number => Math.round(value * 1e4) / 1e4;

export function packPlayer(player: PlayerState): PlayerFrame {
  const { kite } = player;
  return {
    id: player.id,
    kite: {
      x: round(kite.x), y: round(kite.y), vx: round(kite.vx), vy: round(kite.vy),
      heading: round(kite.heading), turn: round(kite.turn),
    },
    hold: player.hold,
    strength: round(player.strength),
    grip: round(player.grip),
    looseFor: round(player.looseFor),
    cuts: player.cuts,
    respawnIn: round(player.respawnIn),
  };
}

export function unpackState(setups: readonly PlayerSetup[], snapshot: Snapshot): MatchState {
  const players = snapshot.players.flatMap((frame) => {
    const setup = setups.find((s) => s.id === frame.id);
    if (!setup) return [];
    const { team, anchor, spin } = setup;
    return [{ ...frame, team, anchor, spin }];
  });
  return { players, pechs: snapshot.pechs, ticksLeft: snapshot.ticksLeft };
}

const flipPoint = ({ x, y }: Vec2): Vec2 => ({ x: WORLD_WIDTH - x, y });

/** The same seat seen in a mirror. */
export function mirrorSetup<T extends PlayerSetup>(setup: T): T {
  return { ...setup, anchor: flipPoint(setup.anchor), spin: setup.spin === 1 ? -1 : 1 };
}

/** The same moment seen in a mirror, for whoever sits on the right. */
export function mirrorSnapshot(snapshot: Snapshot): Snapshot {
  return {
    ...snapshot,
    players: snapshot.players.map((player) => ({
      ...player,
      kite: {
        ...player.kite,
        x: WORLD_WIDTH - player.kite.x,
        vx: -player.kite.vx,
        heading: -player.kite.heading,
        turn: -player.kite.turn,
      },
    })),
    pechs: snapshot.pechs.map((pech) => ({ ...pech, point: flipPoint(pech.point) })),
    events: snapshot.events.map((event) =>
      ('point' in event ? { ...event, point: flipPoint(event.point) } : event)),
  };
}
