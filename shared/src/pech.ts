import { PECH, SIM_DT } from './constants.ts';
import type { PlayerState, Vec2 } from './types.ts';

/** Where segments a1-a2 and b1-b2 cross, or null if they don't. */
export function crossing(a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2): Vec2 | null {
  const ax = a2.x - a1.x;
  const ay = a2.y - a1.y;
  const bx = b2.x - b1.x;
  const by = b2.y - b1.y;
  const cross = ax * by - ay * bx;
  if (Math.abs(cross) < 1e-9) return null;
  const dx = b1.x - a1.x;
  const dy = b1.y - a1.y;
  const t = (dx * by - dy * bx) / cross;
  const u = (dx * ay - dy * ax) / cross;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: a1.x + ax * t, y: a1.y + ay * t } : null;
}

export function stepGrip(
  { grip, looseFor }: Pick<PlayerState, 'grip' | 'looseFor'>,
  hold: boolean,
): Pick<PlayerState, 'grip' | 'looseFor'> {
  if (hold) return { grip: Math.max(0, grip - SIM_DT / PECH.gripFade), looseFor: 0 };
  const recovering = looseFor >= PECH.gripPause;
  return {
    grip: recovering ? Math.min(1, grip + SIM_DT / PECH.gripRecover) : grip,
    looseFor: looseFor + SIM_DT,
  };
}

/** Strength `player` loses in one step of a pech with `rival`. */
export function pechWear(player: PlayerState, rival: PlayerState): number {
  const bite = rival.hold ? PECH.holdBite + PECH.gripBite * rival.grip : PECH.looseBite;
  const exposure = player.hold ? 1 : PECH.looseWear;
  const toughness = 1 + Math.min(PECH.maxBonus, player.cuts * PECH.bonusPerCut);
  return (PECH.wear * bite * exposure * SIM_DT) / toughness;
}
