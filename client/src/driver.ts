import {
  createBot, createMatch, FLYER_COUNT, LEFT_SEAT, RIGHT_SEAT, SIM_DT, stepBot, stepMatch, wrapAngle,
} from '@kite-gully/shared';
import type { BotState, KiteState, MatchEvent, MatchState, Profile } from '@kite-gully/shared';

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
const BOT = 'bot';
/** Practice should be winnable for a new player. */
const BOT_SKILL = 0.3;

/** An offline round against a bot. */
export class PracticeMatch implements MatchDriver {
  readonly me = ME;
  readonly profiles: Readonly<Record<string, Profile>>;
  readonly online = false;
  state = createMatch([
    { id: ME, team: 'A', ...LEFT_SEAT },
    { id: BOT, team: 'B', ...RIGHT_SEAT },
  ]);
  private previous = this.state;
  private bot: BotState = createBot(Date.now(), BOT_SKILL);
  private owed = 0;

  constructor(profile: Profile) {
    this.profiles = {
      [ME]: { ...profile, name: 'You' },
      [BOT]: {
        name: 'Bijli Bot',
        flyer: (profile.flyer + 3) % FLYER_COUNT,
        kite: profile.kite === 'peacock' ? 'tiger' : 'peacock',
      },
    };
  }

  advance(dt: number, hold: boolean): MatchEvent[] {
    const happened: MatchEvent[] = [];
    this.owed += dt;
    while (this.owed >= SIM_DT) {
      this.owed -= SIM_DT;
      this.bot = stepBot(this.bot, BOT, this.state);
      const { state, events } = stepMatch(this.state, {
        [ME]: { hold }, [BOT]: { hold: this.bot.hold },
      });
      // Don't slide a new kite in from where the old one was cut.
      this.previous = events.some((e) => e.type === 'respawn') ? state : this.state;
      this.state = state;
      happened.push(...events);
    }
    return happened;
  }

  pose(id: string): KitePose {
    const index = this.state.players.findIndex((p) => p.id === id);
    const now = this.state.players[index];
    if (!now) throw new Error(`Unknown player ${id}`);
    return blend((this.previous.players[index] ?? now).kite, now.kite, this.owed / SIM_DT);
  }

  release(): void {}
}
