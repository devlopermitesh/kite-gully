import { KITE, SIM_DT, WORLD_HEIGHT, WORLD_WIDTH } from './constants.ts';
import type { KiteInput, KiteState, Spin, Vec2 } from './types.ts';

const TAU = Math.PI * 2;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** Wraps an angle into the range -PI (inclusive) to PI (exclusive). */
export function wrapAngle(angle: number): number {
  return ((((angle + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
}

export function noseDirection(heading: number): Vec2 {
  return { x: Math.sin(heading), y: -Math.cos(heading) };
}

export function createKite(x: number, y: number, heading = 0): KiteState {
  return { x, y, vx: 0, vy: 0, heading: wrapAngle(heading), turn: 0 };
}

/**
 * Advances a kite by one SIM_DT step.
 * Hold: fly towards the nose. Release: rotate and slowly sink.
 */
export function stepKite(kite: KiteState, input: KiteInput, spin: Spin = 1): KiteState {
  const nose = noseDirection(kite.heading);
  const targetVx = input.hold ? nose.x * KITE.pullSpeed : 0;
  const targetVy = input.hold ? nose.y * KITE.pullSpeed : KITE.sinkSpeed;
  const targetTurn = input.hold ? 0 : KITE.turnSpeed * spin;

  const blend = 1 - Math.exp(-KITE.response * SIM_DT);
  const vx = kite.vx + (targetVx - kite.vx) * blend;
  const vy = kite.vy + (targetVy - kite.vy) * blend;
  const turn = kite.turn + (targetTurn - kite.turn) * blend;

  const nextX = kite.x + vx * SIM_DT;
  const nextY = kite.y + vy * SIM_DT;
  const x = clamp(nextX, KITE.marginX, WORLD_WIDTH - KITE.marginX);
  const y = clamp(nextY, KITE.marginTop, WORLD_HEIGHT - KITE.marginBottom);

  return {
    x,
    y,
    // Stop pushing into an edge, so the kite slides along it.
    vx: x === nextX ? vx : 0,
    vy: y === nextY ? vy : 0,
    heading: wrapAngle(kite.heading + turn * SIM_DT),
    turn,
  };
}
