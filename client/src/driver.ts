import {
  createBot, createMatch, isFlying, makeBotProfile, SEATS, SIM_DT, stepBot, stepMatch,
  wrapAngle,
} from '@kite-gully/shared';
import type {
  BotState, KiteInput, KiteState, MatchEvent, MatchSize, MatchState, PlayerSetup, Profile,
} from '@kite-gully/shared';

/** Where to draw a kite right now, between simulation steps. */
export interface KitePose {
  x: number;
  y: number;
  heading: number;
}

/** Runs a match for the screen, whether it lives here or on the server. */
export interface MatchDriver {
  readonly me: string;
  /** Everyone's looks; our own name reads "You". */
  readonly profiles: Readonly<Record<string, Profile>>;
  readonly online: boolean;
  readonly state: MatchState;
  /** Moves time on by `dt` seconds and returns what happened. */
  advance(dt: number, hold: boolean): MatchEvent[];
  pose(id: string): KitePose;
  /** Lets go of the string when the app can no longer see the finger. */
  release(): void;
}

export function blend(from: KiteState, to: KiteState, t: number): KitePose {
  return {
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
    heading: from.heading + wrapAngle(to.heading - from.heading) * t,
  };
}

const ME = 'me';
/** Practice should be winnable for a new player. */
const BOT_SKILL = 0.3;

/** An offline round with bots in every other seat. */
export class PracticeMatch implements MatchDriver {
  readonly me = ME;
  readonly profiles: Readonly<Record<string, Profile>>;
  readonly online = false;
  state: MatchState;
  private previous: MatchState;
  private readonly bots = new Map<string, BotState>();
  private owed = 0;

  constructor(profile: Profile, size: MatchSize) {
    const profiles: Record<string, Profile> = { [ME]: { ...profile, name: 'You' } };
    const setups = SEATS.slice(0, size).map((seat, i): PlayerSetup => {
      if (i === 0) return { id: ME, ...seat };
      const id = `bot${i}`;
      profiles[id] = makeBotProfile(Object.values(profiles));
      this.bots.set(id, createBot(Date.now() + i * 7919, BOT_SKILL));
      return { id, ...seat };
    });
    this.profiles = profiles;
    this.state = createMatch(setups);
    this.previous = this.state;
  }

  advance(dt: number, hold: boolean): MatchEvent[] {
    const happened: MatchEvent[] = [];
    this.owed += dt;
    while (this.owed >= SIM_DT) {
      this.owed -= SIM_DT;
      const inputs: Record<string, KiteInput> = { [ME]: { hold } };
      for (const [id, bot] of this.bots) {
        const next = stepBot(bot, id, this.state);
        this.bots.set(id, next);
        inputs[id] = { hold: next.hold };
      }
      const { state, events } = stepMatch(this.state, inputs);
      this.previous = this.state;
      this.state = state;
      happened.push(...events);
    }
    return happened;
  }

  pose(id: string): KitePose {
    const index = this.state.players.findIndex((p) => p.id === id);
    const now = this.state.players[index];
    if (!now) throw new Error(`Unknown player ${id}`);
    const before = this.previous.players[index] ?? now;
    // Don't slide a new kite in from where the old one was cut.
    if (isFlying(before) !== isFlying(now)) return { ...now.kite };
    return blend(before.kite, now.kite, this.owed / SIM_DT);
  }

  release(): void {}
}
