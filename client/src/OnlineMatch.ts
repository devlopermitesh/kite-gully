import {
  isFlying, mirrorSetup, mirrorSnapshot, NET, SIM_DT, SIM_HZ, stepControl, unpackState, wrapAngle,
} from '@kite-gully/shared';
import type {
  Control, KiteState, MatchEvent, MatchStart, MatchState, PlayerSetup, PlayerState, Profile,
  Snapshot,
} from '@kite-gully/shared';
import { blend } from './driver.ts';
import type { KitePose, MatchDriver } from './driver.ts';

/** How far behind the newest snapshot rivals are drawn, to hide network jitter. */
const RIVAL_DELAY = NET.stepsPerSnapshot * 2;
/** Never replay more than this many steps, however late a snapshot is. */
const MAX_REPLAY = SIM_HZ * 2;
/** Corrections larger than this jump instead of gliding. */
const SNAP_DISTANCE = 250;
const SETTLE_RATE = 10;

interface SentInput {
  /** Position in the stream of inputs, starting at 1. */
  readonly count: number;
  /** Local step from which it applies. */
  readonly tick: number;
  readonly hold: boolean;
}

interface Moment {
  readonly tick: number;
  readonly state: MatchState;
}

/**
 * Follows a match run by the server.
 *
 * Our own kite responds at once: every step is predicted, then corrected when a
 * snapshot arrives. A snapshot says how many of our inputs it includes and how
 * long ago the last one landed, which pins it to one of our local steps. We
 * restart from there and replay what the server hasn't seen yet.
 *
 * The player always appears on the left; a right-hand seat is mirrored on the
 * way in, so nothing after that point needs to know.
 */
export class OnlineMatch implements MatchDriver {
  readonly me: string;
  readonly profiles: Record<string, Profile> = {};
  readonly online = true;
  state: MatchState;

  private readonly setups: PlayerSetup[];
  private readonly mirrored: boolean;
  private readonly send: (hold: boolean) => void;
  private readonly events: MatchEvent[] = [];
  private readonly totalTicks: number;

  private tick = 0;
  private owed = 0;
  private hold = false;
  private sentCount = 0;
  private sent: SentInput[] = [];
  private control: Control;
  private before: KiteState;
  private offset: KitePose = { x: 0, y: 0, heading: 0 };

  private moments: Moment[] = [];
  private rivalTick = 0;

  constructor(start: MatchStart, send: (hold: boolean) => void) {
    this.me = start.you;
    this.send = send;
    this.mirrored = start.players.find((p) => p.id === start.you)?.spin === -1;
    this.setups = start.players.map((p) => (this.mirrored ? mirrorSetup(p) : p));
    for (const { id, name, flyer, kite } of start.players) {
      this.profiles[id] = { name: id === start.you ? 'You' : name, flyer, kite };
    }

    this.totalTicks = start.snapshot.ticksLeft;
    this.state = unpackState(this.setups, this.orient(start.snapshot));
    this.moments = [{ tick: 0, state: this.state }];
    this.control = this.player();
    this.before = this.control.kite;
  }

  receive(raw: Snapshot): void {
    const snapshot = this.orient(raw);
    const wasFlying = isFlying(this.player());
    const shown = this.control.kite;

    this.state = unpackState(this.setups, snapshot);
    this.events.push(...snapshot.events);
    this.moments.push({ tick: this.totalTicks - snapshot.ticksLeft, state: this.state });
    if (this.moments.length > 20) this.moments.shift();

    this.replay(snapshot);

    if (!wasFlying && isFlying(this.player())) {
      this.offset = { x: 0, y: 0, heading: 0 };
      return;
    }
    // Keep drawing the kite where it was and let the difference fade.
    const { kite } = this.control;
    const x = this.offset.x + shown.x - kite.x;
    const y = this.offset.y + shown.y - kite.y;
    this.offset = Math.hypot(x, y) > SNAP_DISTANCE
      ? { x: 0, y: 0, heading: 0 }
      : { x, y, heading: wrapAngle(this.offset.heading + shown.heading - kite.heading) };
  }

  advance(dt: number, hold: boolean): MatchEvent[] {
    this.owed += dt;
    while (this.owed >= SIM_DT) {
      this.owed -= SIM_DT;
      this.setHold(hold);
      this.before = this.control.kite;
      if (isFlying(this.player())) this.predict(this.hold);
      this.tick++;
    }

    const fade = Math.exp(-SETTLE_RATE * dt);
    this.offset.x *= fade;
    this.offset.y *= fade;
    this.offset.heading *= fade;
    this.followRivals(dt);

    // Show our own grip and string at once instead of a round trip late.
    if (isFlying(this.player())) {
      const { kite, grip, looseFor } = this.control;
      this.state = {
        ...this.state,
        players: this.state.players.map((p) =>
          (p.id === this.me ? { ...p, kite, grip, looseFor, hold: this.hold } : p)),
      };
    }
    return this.events.splice(0);
  }

  pose(id: string): KitePose {
    if (id === this.me) {
      const pose = blend(this.before, this.control.kite, this.owed / SIM_DT);
      return {
        x: pose.x + this.offset.x,
        y: pose.y + this.offset.y,
        heading: pose.heading + this.offset.heading,
      };
    }
    return this.rivalPose(id);
  }

  release(): void {
    this.setHold(false);
  }

  private orient(snapshot: Snapshot): Snapshot {
    return this.mirrored ? mirrorSnapshot(snapshot) : snapshot;
  }

  private player(): PlayerState {
    const player = this.state.players.find((p) => p.id === this.me);
    if (!player) throw new Error('The local player is missing from the match');
    return player;
  }

  /** Only changes are sent; the connection keeps them in order. */
  private setHold(hold: boolean): void {
    if (hold === this.hold) return;
    this.hold = hold;
    this.sent.push({ count: ++this.sentCount, tick: this.tick, hold });
    this.send(hold);
  }

  private predict(hold: boolean): void {
    this.control = stepControl(this.control, hold, this.player().spin);
  }

  private replay({ ack, ackAge }: Snapshot): void {
    // Older inputs are settled; the latest acknowledged one is our reference.
    this.sent = this.sent.filter((input) => input.count >= ack);
    const reference = this.sent[0]?.count === ack ? this.sent[0].tick : 0;
    const base = reference + ackAge;
    // If this device stalled, the server is ahead: catch up.
    this.tick = Math.max(this.tick, base);

    const me = this.player();
    this.control = { kite: me.kite, grip: me.grip, looseFor: me.looseFor };
    this.before = me.kite;
    if (!isFlying(me)) return;
    for (let tick = Math.max(base, this.tick - MAX_REPLAY); tick < this.tick; tick++) {
      this.before = this.control.kite;
      this.predict(this.sent.findLast((input) => input.tick <= tick)?.hold ?? false);
    }
  }

  private followRivals(dt: number): void {
    const newest = this.moments.at(-1)?.tick ?? 0;
    const target = newest - RIVAL_DELAY;
    this.rivalTick += dt * SIM_HZ;
    const drift = target - this.rivalTick;
    // Nudge towards the ideal delay; jump only when far out.
    if (Math.abs(drift) > SIM_HZ / 2) this.rivalTick = target;
    else this.rivalTick += drift * Math.min(1, dt * 2);
  }

  private rivalPose(id: string): KitePose {
    const find = (moment: Moment | undefined) => moment?.state.players.find((p) => p.id === id);
    const nextIndex = this.moments.findIndex((m) => m.tick >= this.rivalTick);
    const next = this.moments[nextIndex] ?? this.moments.at(-1);
    const last = this.moments[nextIndex - 1];
    const to = find(next);
    if (!to || !next) throw new Error(`Unknown player ${id}`);
    const from = find(last);
    const latest = find(this.moments.at(-1)) ?? to;
    // Around a cut or a new kite, positions jump, so don't blend across them.
    if (!from || !last || isFlying(from) !== isFlying(to)) return { ...to.kite };
    if (isFlying(latest) !== isFlying(to)) return { ...latest.kite };
    const t = (this.rivalTick - last.tick) / (next.tick - last.tick);
    return blend(from.kite, to.kite, Math.min(1, Math.max(0, t)));
  }
}
