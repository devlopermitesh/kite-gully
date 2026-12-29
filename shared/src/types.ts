export interface Vec2 {
  x: number;
  y: number;
}

/** The only thing a client ever sends about its kite. */
export interface KiteInput {
  hold: boolean;
}

export interface KiteState {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  /** Direction of the nose in radians. 0 is up, positive is clockwise. */
  readonly heading: number;
  /** Current turn rate in radians per second. */
  readonly turn: number;
}

export type Team = 'A' | 'B';

/** Which way a released kite turns: 1 is clockwise, -1 is anticlockwise. */
export type Spin = 1 | -1;

export interface PlayerSetup {
  readonly id: string;
  readonly team: Team;
  readonly anchor: Vec2;
  readonly spin: Spin;
}

export interface PlayerState extends PlayerSetup {
  readonly kite: KiteState;
  readonly hold: boolean;
  /** String strength (DOR), from 1 down to 0. */
  readonly strength: number;
  /** How hard the next pull bites, 0 to 1. */
  readonly grip: number;
  /** Seconds since the string was last held. */
  readonly looseFor: number;
  readonly cuts: number;
  /** Seconds until a new kite, or 0 while flying. */
  readonly respawnIn: number;
}

/** Two rival strings that are crossed right now. */
export interface Pech {
  readonly a: string;
  readonly b: string;
  readonly point: Vec2;
}

export interface MatchState {
  readonly players: readonly PlayerState[];
  readonly pechs: readonly Pech[];
  /** Steps left; time is counted in whole steps so it never drifts. */
  readonly ticksLeft: number;
}

export type MatchEvent =
  | { readonly type: 'pech'; readonly a: string; readonly b: string; readonly point: Vec2 }
  | { readonly type: 'cut'; readonly by: string; readonly victim: string; readonly point: Vec2 }
  | { readonly type: 'respawn'; readonly id: string }
  | { readonly type: 'end' };
