import { KITE, SIM_DT, WORLD_WIDTH } from './constants.ts';
import { isFlying } from './match.ts';
import { wrapAngle } from './movement.ts';
import type { MatchState, PlayerState, Vec2 } from './types.ts';

/** A bot sees the match and answers with hold or release, just like a player. */
export interface BotState {
  readonly hold: boolean;
  /** Seconds until it reconsiders. */
  readonly wait: number;
  readonly seed: number;
  /** 0 is clumsy, 1 has near-perfect rhythm. */
  readonly skill: number;
}

export function createBot(seed: number, skill = 0.5): BotState {
  return { hold: false, wait: 0, seed: seed >>> 0, skill };
}

/** Mulberry32: small, seeded and identical on every device. */
function random(seed: number): { value: number; seed: number } {
  const next = (seed + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, seed: next };
}

function nearestRival(me: PlayerState, state: MatchState): PlayerState | undefined {
  const distance = (p: PlayerState) => Math.hypot(p.kite.x - me.kite.x, p.kite.y - me.kite.y);
  return state.players
    .filter((p) => p.team !== me.team && isFlying(p))
    .sort((a, b) => distance(a) - distance(b))[0];
}

/** Past the rival's kite on the far side, which makes the strings cross. */
function attackPoint(me: PlayerState, rival: PlayerState): Vec2 {
  const side = Math.sign(rival.anchor.x - me.anchor.x) || 1;
  const x = rival.kite.x + side * 150;
  return {
    x: Math.min(WORLD_WIDTH - KITE.marginX, Math.max(KITE.marginX, x)),
    y: rival.kite.y,
  };
}

function shouldHold(me: PlayerState, state: MatchState, hold: boolean): boolean {
  if (state.pechs.some((p) => p.a === me.id || p.b === me.id)) {
    return hold ? me.grip > 0.25 : me.grip > 0.85;
  }
  const rival = nearestRival(me, state);
  const target = rival ? attackPoint(me, rival) : { x: me.anchor.x, y: 700 };
  const dx = target.x - me.kite.x;
  const dy = target.y - me.kite.y;
  if (Math.hypot(dx, dy) < 60) return false;
  const off = Math.abs(wrapAngle(Math.atan2(dx, -dy) - me.kite.heading));
  return off < (hold ? 0.7 : 0.35);
}

export function stepBot(bot: BotState, id: string, state: MatchState): BotState {
  const me = state.players.find((p) => p.id === id);
  if (!me || !isFlying(me)) return { ...bot, hold: false, wait: 0 };
  if (bot.wait > 0) return { ...bot, wait: bot.wait - SIM_DT };

  const { value, seed } = random(bot.seed);
  // Clumsier bots react later and less evenly.
  const wait = 0.05 + (1 - bot.skill) * 0.5 * value;
  return { ...bot, seed, wait, hold: shouldHold(me, state, bot.hold) };
}
