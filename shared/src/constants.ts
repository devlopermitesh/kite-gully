/** Fixed world size. Every device simulates this space and scales it to fit. */
export const WORLD_WIDTH = 1000;
export const WORLD_HEIGHT = 1600;

/** The simulation always advances in whole steps of this length. */
export const SIM_HZ = 60;
export const SIM_DT = 1 / SIM_HZ;

/** Where the player's string leaves the firki: the reel in the rooftop art. */
export const PLAYER_ANCHOR = { x: 380, y: 1600 } as const;

export const KITE = {
  /** World units per second while the string is held. */
  pullSpeed: 520,
  /** Downward drift, in world units per second, while released. */
  sinkSpeed: 70,
  /** Turn, in radians per second, while released. */
  turnSpeed: 2.6,
  /** How quickly velocity and turning follow the input, per second. */
  response: 7,
  /** Closest the kite's centre may get to each edge of the world. */
  marginX: 80,
  marginTop: 90,
  marginBottom: 420,
} as const;

/** Where the rival's string starts: the mirror image of PLAYER_ANCHOR. */
export const RIVAL_ANCHOR = { x: WORLD_WIDTH - PLAYER_ANCHOR.x, y: PLAYER_ANCHOR.y } as const;

/**
 * The two sides are exact mirror images, down to the way the kites turn, so
 * neither has an advantage. Phones flip the view to show their player on the left.
 */
export const LEFT_SEAT = { anchor: PLAYER_ANCHOR, spin: 1 } as const;
export const RIGHT_SEAT = { anchor: RIVAL_ANCHOR, spin: -1 } as const;

/**
 * Seats fill in this order, so a 1v1 uses the first two. Teammates stand close
 * enough that everyone sees their own string come off the reel in the art.
 */
export const SEATS = [
  { team: 'A', ...LEFT_SEAT },
  { team: 'B', ...RIGHT_SEAT },
  { team: 'A', spin: 1, anchor: { x: 270, y: PLAYER_ANCHOR.y } },
  { team: 'B', spin: -1, anchor: { x: WORLD_WIDTH - 270, y: PLAYER_ANCHOR.y } },
] as const;

/** Players in a match: 1v1 or 2v2. */
export type MatchSize = 2 | 4;

export const NET = {
  /** Simulation steps between snapshots: 60 Hz / 3 = 20 Hz. */
  stepsPerSnapshot: 3,
  /** Seconds a dropped player has to return before a bot takes over. */
  reconnectGrace: 10,
  codeLength: 6,
} as const;

export const MATCH = {
  /** Round length in seconds. */
  duration: 180,
  /** Seconds a cut player waits for a new kite. */
  respawnDelay: 3,
  spawnY: 850,
} as const;

/**
 * Pech tuning. A fresh pull bites hard and then fades. Letting go softens the
 * wear on your string and, after a short pause, restores the bite. So rhythm
 * beats holding, and frantic tapping never recharges.
 */
export const PECH = {
  /** Strength lost per second at a bite of 1. Full strength is 1. */
  wear: 0.2,
  /** Bite of a held string, before and on top of its grip. */
  holdBite: 0.3,
  gripBite: 2.4,
  /** Bite of a loose string. */
  looseBite: 0.2,
  /** Share of wear a loose string takes. */
  looseWear: 0.5,
  /** Seconds of pulling that use up a full grip. */
  gripFade: 0.7,
  /** Seconds the string must stay loose before grip starts to return. */
  gripPause: 0.25,
  /** Seconds of loosening after that which restore a full grip. */
  gripRecover: 0.45,
  /** Strength regained per second outside a pech. */
  mend: 0.08,
  /** Extra toughness per cut scored, up to maxBonus. */
  bonusPerCut: 0.01,
  maxBonus: 0.04,
} as const;
