import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createKite, KITE, SIM_HZ, stepKite, WORLD_HEIGHT, WORLD_WIDTH, wrapAngle,
} from '../src/index.ts';
import type { KiteState } from '../src/index.ts';

function run(kite: KiteState, hold: boolean, seconds: number): KiteState {
  for (let i = 0; i < seconds * SIM_HZ; i++) kite = stepKite(kite, { hold });
  return kite;
}

test('hold moves the kite towards its nose without turning it', () => {
  const right = run(createKite(300, 800, Math.PI / 2), true, 0.5);
  assert.ok(right.x > 400);
  assert.ok(Math.abs(right.y - 800) < 1e-6);
  assert.equal(right.heading, createKite(0, 0, Math.PI / 2).heading);
  assert.ok(run(createKite(500, 800), true, 0.5).y < 700);
});

test('release turns the kite clockwise and sinks it slowly', () => {
  const kite = run(createKite(500, 500), false, 1);
  assert.ok(kite.heading > 0);
  assert.ok(kite.y > 500 && kite.y < 500 + KITE.sinkSpeed);
  assert.equal(kite.x, 500);
});

test('the kite never leaves the world, whatever the input', () => {
  let kite = createKite(500, 800);
  for (let i = 0; i < 60 * SIM_HZ; i++) {
    kite = stepKite(kite, { hold: i % 97 > 30 });
    assert.ok(kite.x >= KITE.marginX && kite.x <= WORLD_WIDTH - KITE.marginX);
    assert.ok(kite.y >= KITE.marginTop && kite.y <= WORLD_HEIGHT - KITE.marginBottom);
    assert.ok(Math.abs(kite.heading) <= Math.PI);
  }
});

test('a kite pinned to an edge can fly away again', () => {
  const pinned = run(createKite(500, 200), true, 3);
  assert.equal(pinned.y, KITE.marginTop);
  assert.ok(run({ ...pinned, heading: wrapAngle(Math.PI) }, true, 1).y > pinned.y + 100);
});

test('stepping is deterministic and does not mutate its input', () => {
  const start = Object.freeze(createKite(500, 800, 0.4));
  assert.deepEqual(run(start, true, 2), run(start, true, 2));
});
