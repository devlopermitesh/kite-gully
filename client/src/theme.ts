import type { Team } from '@kite-gully/shared';

/** Palette from assets/README.md. */
export const COLORS = {
  sky: 0x36a9f9,
  ink: 0x232238,
  navy: 0x1d2148,
  orange: 0xff8a00,
  teal: 0x12b6a7,
  yellow: 0xffd02e,
  white: 0xffffff,
  softBlue: 0xe6f2ff,
  wall: 0x6a5488,
  wallLight: 0x8a72a8,
} as const;

export const INK_TEXT = '#171a2e';
export const TITLE_FONT = '"Lilita One"';
export const UI_FONT = '"Nunito Sans"';

export const TEAM_COLOR: Record<Team, number> = { A: COLORS.orange, B: COLORS.teal };
