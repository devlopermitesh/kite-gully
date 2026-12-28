import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import { makeProfile } from '@kite-gully/shared';
import type {
  ClientToServerEvents, JoinReply, MatchStart, RoomView, ServerToClientEvents, Snapshot,
} from '@kite-gully/shared';
import { startServer } from '../src/server.ts';
import type { GameServer } from '../src/server.ts';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;
type Joined = Extract<JoinReply, { ok: true }>;

let server: GameServer;
const clients: Client[] = [];

before(async () => {
  // Real rules, short clocks.
  server = await startServer({ port: 0, trustProxy: true, graceSeconds: 0.4, matchSeconds: 2.5 });
});
after(async () => {
  for (const client of clients) client.disconnect();
  await server.close();
});

async function connect(address = '10.0.0.1', port = server.port): Promise<Client> {
  const client: Client = io(`http://127.0.0.1:${port}`, {
    transports: ['websocket'], forceNew: true, reconnection: false,
    extraHeaders: { 'x-real-ip': address },
  });
  clients.push(client);
  await new Promise<void>((resolve, reject) => {
    client.once('connect', resolve);
    client.once('connect_error', reject);
  });
  return client;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function next<T>(client: Client, event: string, ok: (value: T) => boolean = () => true): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`No ${event}`)), 5000);
    const listen = (value: T) => {
      if (!ok(value)) return;
      clearTimeout(timer);
      client.off(event as never, listen as never);
      resolve(value);
    };
    client.on(event as never, listen as never);
  });
}

function joined(reply: JoinReply): Joined {
  assert.ok(reply.ok, `Expected to join, got ${JSON.stringify(reply)}`);
  return reply;
}

async function pair() {
  const a = await connect();
  const b = await connect();
  const host = joined(await a.emitWithAck('createRoom', { profile: makeProfile(), size: 2 }));
  const guest = joined(await b.emitWithAck('joinRoom', { code: host.room.code, profile: makeProfile() }));
  return { a, b, host, guest, code: host.room.code };
}

async function startMatch() {
  const room = await pair();
  const starts = Promise.all([
    next<MatchStart>(room.a, 'matchStart'), next<MatchStart>(room.b, 'matchStart'),
  ]);
  room.a.emit('ready', { ready: true });
  room.b.emit('ready', { ready: true });
  return { ...room, starts: await starts };
}

test('two players meet with a numeric code and generated names', async () => {
  const { host, guest, code } = await pair();
  assert.match(code, /^\d{6}$/);
  assert.notEqual(host.you, guest.you);
  assert.deepEqual(guest.room.players.map((p) => p.team), ['A', 'B']);
  for (const player of guest.room.players) assert.match(player.name, /^[A-Za-z]+\d{2}$/);
  assert.ok(!JSON.stringify(guest.room).includes(host.token), 'tokens stay private');
});

test('a full room, an unknown code and malformed requests are refused', async () => {
  const { code } = await pair();
  const c = await connect('10.0.0.2');
  assert.deepEqual(await c.emitWithAck('joinRoom', { code, profile: makeProfile() }), { ok: false, error: 'full' });
  for (const bad of [null, 'x', {}, { code: 123456 }, { code: 'KIT4AB' }, { code: '12345' }]) {
    assert.deepEqual(
      await c.emitWithAck('joinRoom', bad as never), { ok: false, error: 'bad-request' },
    );
  }
  const raw = c as unknown as { emit: (event: string, ...args: unknown[]) => void };
  // None of these may crash the server or reach a room.
  for (const event of ['createRoom', 'joinRoom', 'rejoinRoom', 'leaveRoom', 'ready', 'input', 'emote', 'takeSeat', 'setBot']) {
    raw.emit(event, { hold: 'yes', ready: 1 });
    raw.emit(event);
  }
  await pause(50);
  assert.ok(c.connected);
});

test('profiles are shared, but typed names never are', async () => {
  const a = await connect('10.0.0.5');
  const b = await connect('10.0.0.5');
  const mine = { name: 'TurboPatang27', flyer: 3, kite: 'tiger' as const };
  const host = joined(await a.emitWithAck('createRoom', { profile: mine, size: 2 }));
  const [listed] = host.room.players;
  assert.deepEqual([listed?.name, listed?.flyer, listed?.kite], ['TurboPatang27', 3, 'tiger']);
  const { code } = host.room;

  const typed = { ...mine, name: 'Rohan Sharma' };
  const guest = joined(await b.emitWithAck('joinRoom', { code, profile: typed }));
  assert.ok(!JSON.stringify(guest.room).includes('Rohan'));
  b.emit('leaveRoom');

  const same = joined(await b.emitWithAck('joinRoom', { code, profile: mine }));
  assert.equal(new Set(same.room.players.map((p) => p.name)).size, 2);
});

test('emotes reach both players, slowly, and only from the list', async () => {
  const { a, b, host } = await pair();
  const heard: unknown[] = [];
  b.on('emote', (message) => heard.push(message));
  a.emit('emote', { emote: 99 });
  a.emit('emote', { emote: 'hello' as never });
  a.emit('emote', { emote: 1 });
  a.emit('emote', { emote: 2 });
  await pause(80);
  assert.deepEqual(heard, [{ from: host.you, emote: 1 }]);
});

test('the first test app, which sends no profile, still works', async () => {
  const c = await connect('10.0.0.6');
  const old = c as unknown as { emitWithAck: (event: string) => Promise<JoinReply> };
  assert.match(joined(await old.emitWithAck('createRoom')).room.players[0]?.name ?? '', /^[A-Za-z]+\d{2}$/);
});

test('guessing codes is cut off, for that address only', async () => {
  const guesser = await connect('10.0.0.3');
  let last: JoinReply | undefined;
  for (let i = 0; i < 40; i++) {
    last = await guesser.emitWithAck('joinRoom', {
      code: String(i).padStart(6, '0'), profile: makeProfile(),
    });
  }
  assert.deepEqual(last, { ok: false, error: 'slow-down' });
  const { code } = await pair();
  assert.match(code, /^\d{6}$/);
});

test('a flood of messages disconnects the sender', async () => {
  const c = await connect('10.0.0.4');
  const gone = next(c, 'disconnect');
  for (let i = 0; i < 300; i++) c.emit('input', { hold: i % 2 === 0 });
  await gone;
});

test('a match runs from ready to result, then the room can play again', async () => {
  const { a, b, host, starts } = await startMatch();
  assert.deepEqual(starts.map((s) => s.you), ['p1', 'p2']);

  const snapshots: Snapshot[] = [];
  a.on('state', (s) => snapshots.push(s));
  a.emit('input', { hold: true });
  const [endA, endB] = await Promise.all([
    next<Snapshot>(a, 'matchEnd'), next<Snapshot>(b, 'matchEnd'),
  ]);

  assert.ok(snapshots.length > 35 && snapshots.length < 60, `${snapshots.length} snapshots in 2.5 s`);
  const [me, rival] = snapshots.at(-1)?.players ?? [];
  assert.ok(me && rival);
  assert.ok(me.kite.y < 700, 'the held kite climbed');
  assert.ok(rival.kite.y > 850, 'the released kite sank');
  assert.equal(snapshots.at(-1)?.ack, 1);
  assert.equal(endA.ticksLeft, 0);
  assert.deepEqual(endA.players, endB.players);
  assert.ok(endA.events.some((e) => e.type === 'end'));

  const again = next<MatchStart>(a, 'matchStart');
  a.emit('ready', { ready: true });
  b.emit('ready', { ready: true });
  assert.equal((await again).you, host.you);
});

test('a dropped player can return to the same kite', async () => {
  const { a, b, guest, code } = await startMatch();
  await pause(150);
  b.disconnect();
  await next<RoomView>(a, 'room', (r) => r.players.some((p) => !p.connected));

  const back = await connect();
  const restarted = next<MatchStart>(back, 'matchStart');
  assert.equal(joined(await back.emitWithAck('rejoinRoom', { code, token: guest.token })).you, 'p2');
  const start = await restarted;
  assert.equal(start.you, 'p2');
  assert.equal(start.snapshot.ack, 0);
  assert.ok(start.snapshot.ticksLeft < 150);

  const wrong = await connect();
  assert.equal((await wrong.emitWithAck('rejoinRoom', { code, token: '0'.repeat(32) })).ok, false);
});

test('a dropped player waits out the grace period and the match still finishes', async () => {
  const { a, b } = await startMatch();
  b.disconnect();
  const holds: { at: number; hold: boolean }[] = [];
  const began = Date.now();
  a.on('state', (s) => holds.push({ at: Date.now() - began, hold: s.players[1]?.hold ?? false }));
  const closing = next<RoomView>(a, 'room', (r) => r.phase === 'lobby');
  await next<Snapshot>(a, 'matchEnd');
  assert.ok(holds.filter((h) => h.at < 300).every((h) => !h.hold), 'nobody flies during the wait');
  assert.equal((await closing).players.length, 1);
});

test('two friends can team up against bots', async () => {
  const [a, b, c] = await Promise.all([connect('10.0.0.7'), connect('10.0.0.7'), connect('10.0.0.7')]);
  const host = joined(await a.emitWithAck('createRoom', { profile: makeProfile(), size: 4 }));
  const { code } = host.room;
  const guest = joined(await b.emitWithAck('joinRoom', { code, profile: makeProfile() }));
  assert.deepEqual(guest.room.players.map((p) => p.team), ['A', 'B']);

  // Seats that are taken or don't exist are ignored.
  b.emit('takeSeat', { seat: 0 });
  b.emit('takeSeat', { seat: 9 });
  const together = next<RoomView>(a, 'room', (r) => r.players.every((p) => p.team === 'A'));
  b.emit('takeSeat', { seat: 2 });
  assert.equal((await together).players[1]?.id, guest.you, 'a move keeps the player id');

  const filled = next<RoomView>(a, 'room', (r) => r.players.length === 4);
  a.emit('setBot', { seat: 1, on: true });
  a.emit('setBot', { seat: 3, on: true });
  a.emit('setBot', { seat: 0, on: true });
  assert.deepEqual((await filled).players.map((p) => p.bot), [false, true, false, true]);

  // A third friend takes over a bot's seat, and gives it back by leaving.
  const third = joined(await c.emitWithAck('joinRoom', { code, profile: makeProfile() }));
  assert.equal(third.room.players.filter((p) => p.bot).length, 1);
  const left = next<RoomView>(a, 'room', (r) => r.players.length === 3);
  c.emit('leaveRoom');
  const gap = [0, 1, 2, 3].find((s) => third.room.players[s]?.id === third.you) ?? 0;
  await left;
  a.emit('setBot', { seat: gap, on: true });

  const starts = Promise.all([next<MatchStart>(a, 'matchStart'), next<MatchStart>(b, 'matchStart')]);
  a.emit('ready', { ready: true });
  b.emit('ready', { ready: true });
  const [start] = await starts;
  assert.deepEqual(start?.players.map((p) => p.team), ['A', 'B', 'A', 'B']);
  const lobby = next<RoomView>(a, 'room', (r) => r.phase === 'lobby');
  await next<Snapshot>(a, 'matchEnd');
  assert.equal((await lobby).players.length, 4, 'bots stay for the next round');
});

test('bots fly their own kites, and the kite of a player who dropped out', { timeout: 50_000 }, async () => {
  // Beginner bots can take several seconds to make their first pull.
  const longer = await startServer({ port: 0, graceSeconds: 0.4, matchSeconds: 60 });
  try {
    const a = await connect('10.0.0.8', longer.port);
    const b = await connect('10.0.0.8', longer.port);
    const { code } = joined(await a.emitWithAck('createRoom', { profile: makeProfile(), size: 4 })).room;
    joined(await b.emitWithAck('joinRoom', { code, profile: makeProfile() }));
    const held = new Set<string>();
    const all = new Promise<void>((resolve) => {
      a.on('state', (s) => {
        for (const p of s.players) if (p.hold) held.add(p.id);
        if (held.size === 3) resolve();
      });
    });
    for (const seat of [2, 3]) a.emit('setBot', { seat, on: true });
    const started = next<MatchStart>(a, 'matchStart');
    b.emit('ready', { ready: true });
    a.emit('ready', { ready: true });
    await started;
    b.disconnect();
    await all;
  } finally {
    await longer.close();
  }
});

test('rooms disappear once everyone has gone', async () => {
  for (const client of clients) client.disconnect();
  await pause(3200);
  assert.equal(server.roomCount(), 0);
});
