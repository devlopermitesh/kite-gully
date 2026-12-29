import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createMatch, LEFT_SEAT, packPlayer, RIGHT_SEAT, SIM_DT, stepMatch, WORLD_WIDTH,
} from '@kite-gully/shared';
import type { MatchEvent, MatchStart, Snapshot } from '@kite-gully/shared';
import { OnlineMatch } from '../src/OnlineMatch.ts';

/** Runs a client against the real rules, `delay` steps apart plus random jitter. */
function play(you: 'p1' | 'p2', delay: number, jitter: number, stall = false) {
  const setups = [
    { id: 'p1', team: 'A' as const, ...LEFT_SEAT, name: 'One', flyer: 0, kite: 'sun' as const },
    { id: 'p2', team: 'B' as const, ...RIGHT_SEAT, name: 'Two', flyer: 1, kite: 'tiger' as const },
  ];
  let match = createMatch(setups);
  let ack = 0;
  let ackAge = 0;
  let hold = false;
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const snapshot = (events: MatchEvent[] = []): Snapshot => ({
    players: match.players.map(packPlayer), pechs: match.pechs, ticksLeft: match.ticksLeft,
    events, ack, ackAge,
  });

  const toServer: { at: number; hold: boolean }[] = [];
  const toClient: { at: number; snapshot: Snapshot }[] = [];
  let now = 0;
  // Like a real connection, messages are late but never overtake each other.
  const arrival = (queue: { at: number }[]) =>
    Math.max(queue.at(-1)?.at ?? 0, now + delay + Math.floor(random() * jitter));

  const start: MatchStart = { you, players: setups, snapshot: snapshot() };
  const client = new OnlineMatch(start, (value) => {
    toServer.push({ at: arrival(toServer), hold: value });
  });

  let firstStep = 0;
  let largestStep = 0;
  let last = client.pose(you);
  const history: { x: number; y: number }[] = [];
  const errors: number[] = [];
  let pending: MatchEvent[] = [];
  for (now = 0; now < 1200; now++) {
    while (toServer[0] && toServer[0].at <= now) {
      hold = toServer.shift()?.hold ?? false;
      ack++;
      ackAge = 0;
    }
    ackAge++;
    const result = stepMatch(match, { [you]: { hold } });
    match = result.state;
    pending.push(...result.events);
    const mine = match.players.find((p) => p.id === you)!;
    history.push(mine.kite);
    if (now % 3 === 2) {
      toClient.push({ at: arrival(toClient), snapshot: snapshot(pending) });
      pending = [];
    }
    while (toClient[0] && toClient[0].at <= now) client.receive(toClient.shift()!.snapshot);
    if (stall && now > 300 && now < 420) continue;

    client.advance(SIM_DT, Math.floor(now / 40) % 2 === 1);
    const pose = client.pose(you);
    // We run ahead of the server, but should never wander off its path.
    if (now > 700) {
      const x = you === 'p2' ? WORLD_WIDTH - pose.x : pose.x;
      errors.push(Math.min(...history.slice(-1 - delay).map((h) => Math.hypot(h.x - x, h.y - pose.y))));
    }
    const moved = Math.hypot(pose.x - last.x, pose.y - last.y);
    // The server idles a little longer than we do before our first press lands.
    if (now < 120) firstStep = Math.max(firstStep, moved);
    else if (!stall || now > 440) largestStep = Math.max(largestStep, moved);
    last = pose;
    assert.ok(Number.isFinite(pose.x + pose.y + pose.heading));
  }
  return { client, firstStep, largestStep, worst: Math.max(...errors) };
}

test('with steady lag, prediction needs no visible correction', () => {
  for (const you of ['p1', 'p2'] as const) {
    // 520 units a second is 8.7 a step; anything near that is ordinary flight.
    for (const delay of [6, 12]) {
      const { firstStep, largestStep } = play(you, delay, 0);
      assert.ok(largestStep < 9.5, `${you}, ${delay} steps late: ${largestStep}`);
      assert.ok(firstStep < 20, `${you}, ${delay} steps late, at the start: ${firstStep}`);
    }
  }
});

test('with jitter, corrections stay smooth and never pile up', () => {
  const { largestStep, worst } = play('p1', 5, 5);
  assert.ok(largestStep < 16, `largest step ${largestStep}`);
  assert.ok(worst < 130, `furthest from the server ${worst}`);
});

test('a stalled phone catches up with the server', () => {
  const { worst } = play('p1', 4, 2, true);
  assert.ok(worst < 130, `furthest from the server ${worst}`);
});

test('the right-hand player sees themselves on the left, turning clockwise', () => {
  const { client } = play('p2', 3, 0);
  const me = client.state.players.find((p) => p.id === 'p2');
  assert.deepEqual(me?.anchor, { ...LEFT_SEAT.anchor });
  assert.equal(me?.spin, 1);
  assert.equal(client.profiles.p2?.name, 'You');
  assert.equal(client.profiles.p1?.name, 'One');
});

test('hiding the app lets go of the string once', () => {
  const setups = [
    { id: 'p1', team: 'A' as const, ...LEFT_SEAT, name: 'One', flyer: 0, kite: 'sun' as const },
    { id: 'p2', team: 'B' as const, ...RIGHT_SEAT, name: 'Two', flyer: 1, kite: 'tiger' as const },
  ];
  const state = createMatch(setups);
  const sent: boolean[] = [];
  const client = new OnlineMatch({
    you: 'p1', players: setups,
    snapshot: {
      players: state.players.map(packPlayer), pechs: [], ticksLeft: state.ticksLeft, events: [],
      ack: 0, ackAge: 0,
    },
  }, (hold) => sent.push(hold));
  client.advance(0.1, true);
  client.release();
  client.release();
  assert.deepEqual(sent, [true, false]);
});
