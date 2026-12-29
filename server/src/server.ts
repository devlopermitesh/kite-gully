import { randomInt } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Server } from 'socket.io';
import { NET } from '@kite-gully/shared';
import type {
  ClientToServerEvents, JoinReply, RoomError, ServerToClientEvents,
} from '@kite-gully/shared';
import { Room } from './room.ts';
import type { GameSocket, Member } from './room.ts';
import { isReply, readCode, readEmote, readFlag, readProfileIn, readSeat, readSize, readToken } from './validate.ts';

const MAX_ROOMS = 2000;
const IDLE_ROOM_MS = 15 * 60_000;
/** Wrong codes allowed per address each minute, so codes can't be guessed. */
const MAX_MISSES = 15;
/** Far above any human tapping; only a broken or hostile client gets here. */
const MAX_MESSAGES_PER_SECOND = 100;

export interface ServerOptions {
  port: number;
  /** Set behind a proxy that puts the player's address in X-Real-IP, as Railway does. */
  trustProxy?: boolean;
  graceSeconds?: number;
  matchSeconds?: number;
}

export interface GameServer {
  readonly port: number;
  readonly roomCount: () => number;
  readonly close: () => Promise<void>;
}

export async function startServer(options: ServerOptions): Promise<GameServer> {
  const rooms = new Map<string, Room>();
  const misses = new Map<string, number>();

  const http = createServer((request, response) => {
    const healthy = request.url === '/health';
    response.writeHead(healthy ? 200 : 404).end(healthy ? 'ok' : '');
  });
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(http, {
    // No cookies or accounts exist, so any origin is safe to answer.
    cors: { origin: '*' },
    transports: ['websocket'],
    serveClient: false,
    maxHttpBufferSize: 2048,
    // Notice a dead phone within about ten seconds.
    pingInterval: 5000,
    pingTimeout: 5000,
  });

  function newCode(): string {
    let code: string;
    do code = String(randomInt(10 ** NET.codeLength)).padStart(NET.codeLength, '0');
    while (rooms.has(code));
    return code;
  }

  function addressOf(socket: GameSocket): string {
    const real = socket.handshake.headers['x-real-ip'];
    return options.trustProxy && typeof real === 'string' ? real : socket.handshake.address;
  }

  io.on('connection', (socket) => {
    const address = addressOf(socket);
    let seat: { room: Room; member: Member } | null = null;
    let messages = 0;
    let windowStart = Date.now();

    socket.use((_event, next) => {
      const now = Date.now();
      if (now - windowStart >= 1000) {
        windowStart = now;
        messages = 0;
      }
      if (++messages > MAX_MESSAGES_PER_SECOND) socket.disconnect(true);
      else next();
    });

    const fail = (error: RoomError): JoinReply => ({ ok: false, error });

    const leave = (): void => {
      if (seat?.member.socket === socket) seat.room.leave(seat.member);
      seat = null;
    };

    /** Replies before announcing, so the player knows who they are first. */
    const sit = (room: Room, member: Member, reply: (r: JoinReply) => void, back = false): void => {
      seat = { room, member };
      reply({ ok: true, you: member.id, token: member.token, room: room.view() });
      room.announce(back ? member : undefined);
    };

    const miss = (): JoinReply => {
      misses.set(address, (misses.get(address) ?? 0) + 1);
      return fail('not-found');
    };
    const blocked = (): boolean => (misses.get(address) ?? 0) >= MAX_MISSES;

    // The first test app sends only a callback here, with no profile.
    socket.on('createRoom', (...args: unknown[]) => {
      const reply = args.at(-1);
      if (!isReply(reply)) return;
      if (rooms.size >= MAX_ROOMS) return reply(fail('busy'));
      leave();
      const room = new Room(newCode(), {
        size: readSize(args[0]),
        graceSeconds: options.graceSeconds ?? NET.reconnectGrace,
        matchSeconds: options.matchSeconds,
        onEmpty: (empty) => rooms.delete(empty.code),
      });
      rooms.set(room.code, room);
      sit(room, room.add(socket, readProfileIn(args[0])), reply);
    });

    socket.on('joinRoom', (request: unknown, reply: unknown) => {
      if (!isReply(reply)) return;
      const code = readCode(request);
      if (!code) return reply(fail('bad-request'));
      if (blocked()) return reply(fail('slow-down'));
      const room = rooms.get(code);
      if (!room) return reply(miss());
      if (seat?.room === room) return reply(fail('bad-request'));
      if (room.playing) return reply(fail('playing'));
      if (room.full) return reply(fail('full'));
      leave();
      sit(room, room.add(socket, readProfileIn(request)), reply);
    });

    socket.on('rejoinRoom', (request: unknown, reply: unknown) => {
      if (!isReply(reply)) return;
      const code = readCode(request);
      const token = readToken(request);
      if (!code || !token || seat) return reply(fail('bad-request'));
      if (blocked()) return reply(fail('slow-down'));
      const room = rooms.get(code);
      const member = room?.rejoin(token, socket);
      if (!room || !member) return reply(miss());
      sit(room, member, reply, true);
    });

    socket.on('leaveRoom', leave);

    socket.on('ready', (request: unknown) => {
      const ready = readFlag(request, 'ready');
      if (seat && ready !== null) seat.room.setReady(seat.member, ready);
    });

    socket.on('takeSeat', (request: unknown) => {
      const place = readSeat(request);
      if (seat && place !== null) seat.room.move(seat.member, place);
    });

    socket.on('setBot', (request: unknown) => {
      const place = readSeat(request);
      const on = readFlag(request, 'on');
      if (seat && place !== null && on !== null) seat.room.setBot(place, on);
    });

    socket.on('input', (request: unknown) => {
      const hold = readFlag(request, 'hold');
      if (seat && hold !== null) seat.room.setHold(seat.member, hold);
    });

    socket.on('emote', (request: unknown) => {
      const emote = readEmote(request);
      if (seat && emote !== null) seat.room.emote(seat.member, emote);
    });

    socket.on('disconnect', () => {
      // If the player already returned on a new socket, the seat isn't ours.
      if (seat?.member.socket === socket) seat.room.drop(seat.member);
      seat = null;
    });
  });

  const sweep = setInterval(() => {
    misses.clear();
    for (const room of rooms.values()) {
      if (room.playing || Date.now() - room.lastActive < IDLE_ROOM_MS) continue;
      const seated = room.sockets();
      room.close();
      rooms.delete(room.code);
      for (const socket of seated) socket.disconnect(true);
    }
  }, 60_000);
  sweep.unref();

  await new Promise<void>((resolve, reject) => {
    http.once('error', reject);
    http.listen(options.port, resolve);
  });

  return {
    port: (http.address() as AddressInfo).port,
    roomCount: () => rooms.size,
    close: async () => {
      clearInterval(sweep);
      for (const room of rooms.values()) room.close();
      rooms.clear();
      await io.close();
    },
  };
}
