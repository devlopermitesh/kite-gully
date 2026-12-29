/** Every kite a player can pick, in the order My Patang shows them. */
export const KITES = [
  { id: 'sun', name: 'Surya' },
  { id: 'stripes', name: 'Lehar' },
  { id: 'duo', name: 'Jodi' },
  { id: 'stars', name: 'Tara' },
  { id: 'checks', name: 'Shatranj' },
  { id: 'peacock', name: 'Mor' },
  { id: 'tiger', name: 'Baagh' },
  { id: 'rainbow', name: 'Saatrang' },
] as const;

export type KiteId = (typeof KITES)[number]['id'];

export const FLYER_COUNT = 6;

/** The only things players can say to each other. */
export const EMOTES = ['Kai Po Che!', 'Lapet!', 'Ready?', 'Well played!'] as const;

/** Seconds between emotes from one player. */
export const EMOTE_GAP = 1;

const FIRST = [
  'Turbo', 'Bijli', 'Rocket', 'Toofani', 'Jugnu', 'Masti', 'Chatpata', 'Super', 'Rangeela', 'Zippy',
  'Dhoom', 'Sky', 'Jalebi', 'Mango', 'Laddoo', 'Hawa',
] as const;
const SECOND = [
  'Patang', 'Manjha', 'Firki', 'Cheel', 'Pilot', 'Tiger', 'Mor', 'Tota', 'Comet', 'Champ', 'Udaan',
  'Dragon',
] as const;
const NICKNAME = new RegExp(`^(${FIRST.join('|')})(${SECOND.join('|')})[1-9]\\d$`);

export interface Profile {
  readonly name: string;
  /** Portrait number, from 0. */
  readonly flyer: number;
  readonly kite: KiteId;
}

const pick = <T>(items: readonly T[]): T =>
  items[Math.floor(Math.random() * items.length)] as T;

export function makeNickname(): string {
  return `${pick(FIRST)}${pick(SECOND)}${10 + Math.floor(Math.random() * 90)}`;
}

export function makeProfile(): Profile {
  return {
    name: makeNickname(), flyer: Math.floor(Math.random() * FLYER_COUNT), kite: pick(KITES).id,
  };
}

const BOT_NAMES = ['Bijli Bot', 'Toofani Bot', 'Jugnu Bot', 'Hawa Bot'] as const;

/** A bot that says so in its name, and looks unlike anyone already playing. */
export function makeBotProfile(others: readonly Profile[]): Profile {
  const flyers = Array.from({ length: FLYER_COUNT }, (_, i) => i);
  return {
    name: BOT_NAMES.find((name) => !others.some((o) => o.name === name)) ?? BOT_NAMES[0],
    flyer: pick(flyers.filter((flyer) => !others.some((o) => o.flyer === flyer))),
    kite: pick(KITES.filter((kite) => !others.some((o) => o.kite === kite.id))).id,
  };
}

/**
 * Reads a profile from a socket or saved file. Only names the generator could
 * have made are accepted, so nobody can slip in a real name or a message.
 */
export function readProfile(value: unknown): Profile | null {
  if (typeof value !== 'object' || value === null) return null;
  const { name, flyer, kite } = value as Record<string, unknown>;
  const known = KITES.find((k) => k.id === kite);
  if (typeof name !== 'string' || !NICKNAME.test(name) || !known) return null;
  if (typeof flyer !== 'number' || !Number.isInteger(flyer)) return null;
  if (flyer < 0 || flyer >= FLYER_COUNT) return null;
  return { name, flyer, kite: known.id };
}
