import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createBot, createKite, createMatch, crossing, isFlying, leader, MATCH, PECH, LEFT_SEAT, RIGHT_SEAT,
  SIM_HZ, stepBot, stepMatch, teamCuts, WORLD_WIDTH,
} from '../src/index.ts';
import type { MatchEvent, MatchState } from '../src/index.ts';

const start = (): MatchState => createMatch([
  { id: 'a', team: 'A', ...LEFT_SEAT },
  { id: 'b', team: 'B', ...RIGHT_SEAT },
]);

/** Kites have swapped sides, so their strings cross. */
function tangled(bCuts = 0): MatchState {
  const state = start();
  return {
    ...state,
    players: state.players.map((p) => ({
      ...p,
      kite: createKite(p.id === 'a' ? 800 : 300, 600),
      cuts: p.id === 'b' ? bCuts : 0,
    })),
  };
}

/** Presses for `pull` seconds, then rests for `rest`. */
const rhythm = (pull: number, rest: number) => (tick: number): boolean =>
  (tick / SIM_HZ) % (pull + rest) < pull;

/** Fights one pech with the kites held in place, so only timing matters. */
function duel(state: MatchState, a: (t: number) => boolean, b: (t: number) => boolean): string {
  const kites = state.players.map((p) => p.kite);
  for (let tick = 0; tick < 60 * SIM_HZ; tick++) {
    const result = stepMatch(state, { a: { hold: a(tick) }, b: { hold: b(tick) } });
    const cuts = result.events.filter((e) => e.type === 'cut');
    if (cuts.length > 0) return cuts.map((e) => e.by).join();
    state = {
      ...result.state,
      players: result.state.players.map((p, i) => ({ ...p, kite: kites[i] ?? p.kite })),
    };
  }
  return 'none';
}

const goodRhythm = rhythm(0.5, 0.65);

test('crossing finds the shared point and ignores strings that miss', () => {
  assert.deepEqual(
    crossing({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 }), { x: 5, y: 5 },
  );
  assert.equal(crossing({ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 10 }, { x: 10, y: 0 }), null);
  assert.equal(crossing({ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 0, y: 1 }, { x: 5, y: 1 }), null);
});

test('uncrossed strings never wear, even with the kites close together', () => {
  let state = start();
  for (let i = 0; i < SIM_HZ; i++) state = stepMatch(state, {}).state;
  assert.equal(state.pechs.length, 0);
  assert.ok(state.players.every((p) => p.strength === 1));
});

test('rhythm beats holding, idling and frantic tapping from either side', () => {
  for (const poor of [() => true, () => false, rhythm(0.1, 0.1), rhythm(0.05, 0.1)]) {
    assert.equal(duel(tangled(), goodRhythm, poor), 'a');
    assert.equal(duel(tangled(), poor, goodRhythm), 'b');
  }
});

test('a skilled player still wins against the largest score bonus', () => {
  assert.equal(duel(tangled(50), goodRhythm, () => true), 'a');
  assert.equal(duel(tangled(50), goodRhythm, rhythm(0.25, 0.25)), 'a');
});

test('the score bonus decides otherwise equal play', () => {
  assert.equal(duel(tangled(PECH.maxBonus / PECH.bonusPerCut), goodRhythm, goodRhythm), 'b');
  assert.equal(duel(tangled(), goodRhythm, goodRhythm), 'b,a');
});

test('a cut scores for the rival and the player returns after the delay', () => {
  const weak = tangled();
  let { state, events } = stepMatch(
    { ...weak, players: weak.players.map((p) => (p.id === 'b' ? { ...p, strength: 1e-6 } : p)) }, {},
  );
  assert.ok(events.some((e) => e.type === 'cut' && e.by === 'a' && e.victim === 'b'));
  assert.equal(teamCuts(state, 'A'), 1);
  assert.equal(leader(state), 'A');
  assert.equal(state.pechs.length, 0);

  // Move the winner clear of the spawn point, so the new kite starts untangled.
  state = {
    ...state,
    players: state.players.map((p) => (p.id === 'a' ? { ...p, kite: createKite(100, 600) } : p)),
  };
  let steps = 0;
  do {
    ({ state, events } = stepMatch(state, { b: { hold: true } }));
    steps++;
  } while (!events.some((e) => e.type === 'respawn'));
  assert.equal(steps, MATCH.respawnDelay * SIM_HZ);
  assert.ok(state.players.every((p) => isFlying(p)));
  assert.equal(state.players[1]?.strength, 1);
});

test('a full bot round lasts three minutes, has cuts and replays identically', () => {
  const play = () => {
    let state = start();
    let a = createBot(1, 0.6);
    let b = createBot(2, 0.6);
    const log: MatchEvent[] = [];
    let steps = 0;
    while (state.ticksLeft > 0) {
      a = stepBot(a, 'a', state);
      b = stepBot(b, 'b', state);
      const result = stepMatch(state, { a, b });
      state = result.state;
      log.push(...result.events);
      steps++;
    }
    return { state, log, steps };
  };
  const round = play();
  assert.equal(round.steps, MATCH.duration * SIM_HZ);
  assert.equal(round.log.filter((e) => e.type === 'end').length, 1);
  const cuts = round.log.filter((e) => e.type === 'cut').length;
  assert.ok(cuts > 0);
  assert.equal(teamCuts(round.state, 'A') + teamCuts(round.state, 'B'), cuts);
  assert.deepEqual(stepMatch(round.state, { a: { hold: true } }).state, round.state);
  assert.deepEqual(play(), round);
});

test('the two sides are exact mirror images, so neither has an advantage', () => {
  let state = start();
  for (let tick = 0; tick < 20 * SIM_HZ; tick++) {
    const hold = (tick * 7) % 101 > 45;
    state = stepMatch(state, { a: { hold }, b: { hold } }).state;
    const [a, b] = state.players;
    assert.ok(a && b);
    assert.ok(Math.abs(a.kite.x + b.kite.x - WORLD_WIDTH) < 1e-6);
    assert.ok(Math.abs(a.kite.y - b.kite.y) < 1e-6);
    assert.ok(Math.abs(a.strength - b.strength) < 1e-9);
  }
});
