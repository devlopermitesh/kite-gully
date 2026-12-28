import { EMOTES, NET, readProfile } from '@kite-gully/shared';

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

export function readFlag(value: unknown, key: 'hold' | 'ready'): boolean | null {
  const flag = field(value, key);
  return typeof flag === 'boolean' ? flag : null;
}

export const readProfileIn = (value: unknown) => readProfile(field(value, 'profile'));

export function readEmote(value: unknown): number | null {
  const emote = field(value, 'emote');
  return typeof emote === 'number' && emote in EMOTES ? emote : null;
}

export function isReply(value: unknown): value is (result: unknown) => void {
  return typeof value === 'function';
}
