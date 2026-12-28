import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createBot, createMatch, leader, mirrorSetup, SEATS, stepBot, stepMatch,
} from '../src/index.ts';
import type { MatchState } from '../src/index.ts';

const setups = SEATS.map((seat, i) => ({ id: `p${i + 1}`, ...seat }));

function play(round: number): MatchState {
  let state = createMatch(setups, 60);
  let bots = setups.map((_, i) => createBot(round * 1000 + i * 77, 0.5));
  while (state.ticksLeft > 0) {
    bots = bots.map((bot, i) => stepBot(bot, setups[i]!.id, state));
    state = stepMatch(state, Object.fromEntries(bots.map((b, i) => [setups[i]!.id, b]))).state;
  }
  return state;
}

test('the two teams of a 2v2 are mirror images', () => {
  for (const i of [0, 2]) {
    const { anchor, spin } = mirrorSetup(setups[i]!);
    assert.deepEqual([anchor, spin], [setups[i + 1]!.anchor, setups[i + 1]!.spin]);
  }
});

test('a 2v2 gives neither team nor seat an edge, and teammates never tangle', () => {
  const wins = { A: 0, B: 0 };
  const cuts = [0, 0, 0, 0];
  for (let round = 0; round < 150; round++) {
    const state = play(round);
    const winner = leader(state);
    if (winner) wins[winner]++;
    state.players.forEach((p, i) => { cuts[i]! += p.cuts; });
    for (const { a, b } of state.pechs) {
      assert.notEqual(setups.findIndex((s) => s.id === a) % 2, setups.findIndex((s) => s.id === b) % 2);
    }
  }
  const share = wins.A / (wins.A + wins.B);
  assert.ok(share > 0.36 && share < 0.64, `team A won ${JSON.stringify(wins)}`);
  const inner = (cuts[0]! + cuts[1]!) / cuts.reduce((a, b) => a + b);
  assert.ok(inner > 0.38 && inner < 0.62, `cuts by seat ${cuts}`);
});
