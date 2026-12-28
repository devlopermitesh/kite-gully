import Phaser from 'phaser';
import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import type {
  ClientToServerEvents, JoinReply, MatchSize, RoomError, RoomView, ServerToClientEvents,
} from '@kite-gully/shared';
import { OnlineMatch } from './OnlineMatch.ts';
import { getProfile } from './save.ts';

const env = import.meta.env;
/**
 * Release builds only offer online play when a server is configured. Keep it
 * unset in public builds until parent permission has passed legal review.
 */
const SERVER_URL: string | undefined =
  env.VITE_SERVER_URL || (env.DEV ? `http://${location.hostname}:3001` : undefined);
const REPLY_TIMEOUT = 8000;

export type JoinProblem = RoomError | 'offline';

export const SessionEvent = {
  /** Someone joined, left, got ready or dropped. */
  Room: 'room',
  /** A match began, or we came back to one. */
  Match: 'match',
  /** Our seat is gone for good. */
  Lost: 'lost',
  /** Someone sent an emote. */
  Emote: 'emote',
} as const;

/** The connection to the server. It outlives scenes, so there is just one. */
class Session {
  readonly available = SERVER_URL !== undefined;
  readonly events = new Phaser.Events.EventEmitter();
  you = '';
  room: RoomView | null = null;
  match: OnlineMatch | null = null;
  connected = false;
  private token = '';
  private socket: Socket<ServerToClientEvents, ClientToServerEvents> | null = null;

  create(size: MatchSize): Promise<JoinProblem | null> {
    return this.join((socket) => socket.timeout(REPLY_TIMEOUT).emitWithAck('createRoom', {
      profile: getProfile(), size,
    }));
  }

  joinRoom(code: string): Promise<JoinProblem | null> {
    return this.join((socket) => socket.timeout(REPLY_TIMEOUT).emitWithAck('joinRoom', {
      code, profile: getProfile(),
    }));
  }

  ready(ready: boolean): void {
    this.socket?.emit('ready', { ready });
  }

  takeSeat(seat: number): void {
    this.socket?.emit('takeSeat', { seat });
  }

  setBot(seat: number, on: boolean): void {
    this.socket?.emit('setBot', { seat, on });
  }

  emote(emote: number): void {
    if (this.connected) this.socket?.emit('emote', { emote });
  }

  leave(): void {
    this.socket?.emit('leaveRoom');
    this.reset();
  }

  private async join(
    ask: (socket: NonNullable<Session['socket']>) => Promise<JoinReply>,
  ): Promise<JoinProblem | null> {
    const socket = this.open();
    try {
      const reply = await ask(socket);
      if (!reply.ok) return reply.error;
      this.seat(reply);
      return null;
    } catch {
      this.reset();
      return 'offline';
    }
  }

  private seat(reply: Extract<JoinReply, { ok: true }>): void {
    this.you = reply.you;
    this.token = reply.token;
    this.room = reply.room;
    this.connected = true;
  }

  private open(): NonNullable<Session['socket']> {
    if (this.socket) return this.socket;
    const socket: NonNullable<Session['socket']> = io(SERVER_URL, {
      transports: ['websocket'], forceNew: true, reconnectionDelay: 500, reconnectionDelayMax: 2000,
    });
    this.socket = socket;

    socket.on('connect', () => {
      if (this.room) void this.rejoin(socket, this.room.code);
    });
    socket.on('disconnect', () => {
      this.connected = false;
    });
    socket.on('room', (room) => {
      this.room = room;
      if (room.phase === 'lobby') this.match = null;
      this.events.emit(SessionEvent.Room, room);
    });
    socket.on('matchStart', (start) => {
      this.match = new OnlineMatch(start, (hold) => {
        // Anything sent while offline would be replayed at the wrong moment.
        if (this.connected) socket.emit('input', { hold });
      });
      this.events.emit(SessionEvent.Match, this.match);
    });
    socket.on('state', (snapshot) => this.match?.receive(snapshot));
    socket.on('matchEnd', (snapshot) => this.match?.receive(snapshot));
    socket.on('emote', (message) => this.events.emit(SessionEvent.Emote, message));
    return socket;
  }

  private async rejoin(socket: NonNullable<Session['socket']>, code: string): Promise<void> {
    try {
      const reply = await socket.timeout(REPLY_TIMEOUT)
        .emitWithAck('rejoinRoom', { code, token: this.token });
      if (socket !== this.socket) return;
      if (reply.ok) {
        this.seat(reply);
      } else {
        this.reset();
        this.events.emit(SessionEvent.Lost);
      }
    } catch {
      // Dropped again before the answer came; the next connect retries.
    }
  }

  private reset(): void {
    this.socket?.disconnect();
    this.socket = null;
    this.room = null;
    this.match = null;
    this.connected = false;
  }
}

export const session = new Session();
