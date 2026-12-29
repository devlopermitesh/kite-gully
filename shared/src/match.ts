import { MATCH, PECH, SIM_DT, SIM_HZ } from './constants.ts';
import { createKite, stepKite } from './movement.ts';
import { crossing, pechWear, stepGrip } from './pech.ts';
import type {
  KiteInput, KiteState, MatchEvent, MatchState, Pech, PlayerSetup, PlayerState, Spin, Team, Vec2,
} from './types.ts';

function spawnKite(anchor: Vec2): KiteState {
  return createKite(anchor.x, MATCH.spawnY);
}

export function createMatch(
  players: readonly PlayerSetup[], seconds: number = MATCH.duration,
): MatchState {
  return {
    players: players.map((setup) => ({
      ...setup,
      kite: spawnKite(setup.anchor),
      hold: false,
      strength: 1,
      grip: 1,
      looseFor: 0,
      cuts: 0,
      respawnIn: 0,
    })),
    pechs: [],
    ticksLeft: Math.round(seconds * SIM_HZ),
  };
}

export const isFlying = (player: PlayerState): boolean => player.respawnIn <= 0;

export const secondsLeft = (state: MatchState): number => Math.ceil(state.ticksLeft / SIM_HZ);

export function teamCuts(state: MatchState, team: Team): number {
  return state.players.reduce((sum, p) => sum + (p.team === team ? p.cuts : 0), 0);
}

/** The team with more cuts, or null while they are level. */
export function leader(state: MatchState): Team | null {
  const difference = teamCuts(state, 'A') - teamCuts(state, 'B');
  return difference === 0 ? null : difference > 0 ? 'A' : 'B';
}

/** The part of a player that depends only on their own input. */
export type Control = Pick<PlayerState, 'kite' | 'grip' | 'looseFor'>;

/** One step of a flying player. Clients also run this to predict their own kite. */
export function stepControl(control: Control, hold: boolean, spin: Spin): Control {
  return { kite: stepKite(control.kite, { hold }, spin), ...stepGrip(control, hold) };
}

function movePlayer(player: PlayerState, hold: boolean, events: MatchEvent[]): PlayerState {
  if (!isFlying(player)) {
    const respawnIn = player.respawnIn - SIM_DT;
    // Half a step of tolerance, so rounding can't add an extra step.
    if (respawnIn > SIM_DT / 2) return { ...player, respawnIn };
    events.push({ type: 'respawn', id: player.id });
    return {
      ...player, kite: spawnKite(player.anchor), hold: false, strength: 1, grip: 1, looseFor: 0, respawnIn: 0,
    };
  }
  return { ...player, hold, ...stepControl(player, hold, player.spin) };
}

/** Advances the match by one SIM_DT step. Missing inputs count as released. */
export function stepMatch(
  state: MatchState,
  inputs: Readonly<Record<string, KiteInput | undefined>>,
): { state: MatchState; events: MatchEvent[] } {
  if (state.ticksLeft <= 0) return { state, events: [] };

  const events: MatchEvent[] = [];
  const moved = state.players.map((p) => movePlayer(p, inputs[p.id]?.hold ?? false, events));

  const pechs: Pech[] = [];
  const wear = new Map<string, number>();
  const rivals = new Map<string, { by: string; point: Vec2; damage: number }>();
  moved.forEach((a, i) => {
    for (const b of moved.slice(i + 1)) {
      if (a.team === b.team || !isFlying(a) || !isFlying(b)) continue;
      const point = crossing(a.anchor, a.kite, b.anchor, b.kite);
      if (!point) continue;
      pechs.push({ a: a.id, b: b.id, point });
      if (!state.pechs.some((p) => p.a === a.id && p.b === b.id)) {
        events.push({ type: 'pech', a: a.id, b: b.id, point });
      }
      for (const [player, rival] of [[a, b], [b, a]] as const) {
        const damage = pechWear(player, rival);
        wear.set(player.id, (wear.get(player.id) ?? 0) + damage);
        // With several rivals at once, the hardest bite gets the cut.
        if (damage > (rivals.get(player.id)?.damage ?? 0)) {
          rivals.set(player.id, { by: rival.id, point, damage });
        }
      }
    }
  });

  const scored = new Map<string, number>();
  const worn = moved.map((player): PlayerState => {
    if (!isFlying(player)) return player;
    const damage = wear.get(player.id);
    if (damage === undefined) {
      return { ...player, strength: Math.min(1, player.strength + PECH.mend * SIM_DT) };
    }
    const strength = player.strength - damage;
    const rival = rivals.get(player.id);
    if (strength > 0 || !rival) return { ...player, strength: Math.max(0, strength) };
    scored.set(rival.by, (scored.get(rival.by) ?? 0) + 1);
    events.push({ type: 'cut', by: rival.by, victim: player.id, point: rival.point });
    return { ...player, hold: false, strength: 0, respawnIn: MATCH.respawnDelay };
  });

  const players = worn.map((p) => ({ ...p, cuts: p.cuts + (scored.get(p.id) ?? 0) }));
  const flying = new Set(players.filter(isFlying).map((p) => p.id));
  const ticksLeft = state.ticksLeft - 1;
  if (ticksLeft === 0) events.push({ type: 'end' });
  return {
    state: { players, ticksLeft, pechs: pechs.filter((p) => flying.has(p.a) && flying.has(p.b)) },
    events,
  };
}
