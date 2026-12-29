import { EMOTES, NET, readProfile, SEATS } from '@kite-gully/shared';
import type { MatchSize } from '@kite-gully/shared';

/** Everything from a socket is untrusted, whatever its declared type says. */
const field = (value: unknown, key: string): unknown =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined;

const CODE = new RegExp(`^\\d{${NET.codeLength}}$`);
const TOKEN = /^[0-9a-f]{32}$/;

export function readCode(value: unknown): string | null {
  const code = field(value, 'code');
  return typeof code === 'string' && CODE.test(code) ? code : null;
}

export function readToken(value: unknown): string | null {
  const token = field(value, 'token');
  return typeof token === 'string' && TOKEN.test(token) ? token : null;
}

export function readFlag(value: unknown, key: 'hold' | 'ready' | 'on'): boolean | null {
  const flag = field(value, key);
  return typeof flag === 'boolean' ? flag : null;
}

export const readProfileIn = (value: unknown) => readProfile(field(value, 'profile'));

export function readSeat(value: unknown): number | null {
  const seat = field(value, 'seat');
  return typeof seat === 'number' && seat in SEATS ? seat : null;
}

/** Anything but a clear request for 2v2 is a 1v1, which older apps expect. */
export const readSize = (value: unknown): MatchSize => (field(value, 'size') === 4 ? 4 : 2);

export function readEmote(value: unknown): number | null {
  const emote = field(value, 'emote');
  return typeof emote === 'number' && emote in EMOTES ? emote : null;
}

export function isReply(value: unknown): value is (result: unknown) => void {
  return typeof value === 'function';
}
