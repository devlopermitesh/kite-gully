import { randomInt } from 'node:crypto';

const FIRST = [
  'Turbo', 'Bijli', 'Rocket', 'Toofani', 'Jugnu', 'Masti', 'Chatpata', 'Super', 'Rangeela', 'Zippy',
  'Dhoom', 'Sky', 'Jalebi', 'Mango', 'Laddoo', 'Hawa',
];
const SECOND = [
  'Patang', 'Manjha', 'Firki', 'Cheel', 'Pilot', 'Tiger', 'Mor', 'Tota', 'Comet', 'Champ', 'Udaan',
  'Dragon',
];

const pick = (words: readonly string[]): string => words[randomInt(words.length)] ?? 'Patang';

/** Made here and never read from the player, so nobody can enter a real name. */
export function makeNickname(taken: readonly string[]): string {
  let name: string;
  do name = `${pick(FIRST)}${pick(SECOND)}${randomInt(10, 100)}`;
  while (taken.includes(name));
  return name;
}
