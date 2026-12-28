import { WORLD_HEIGHT, WORLD_WIDTH } from '@kite-gully/shared';

/** World units kept free above the play area for the score bar. */
const TOP_SPACE = 100;
/** World units shown below the play area: rooftops, then the bottom wall. */
const BOTTOM_SPACE = 460;

export interface Layout {
  /** Screen pixels per world unit. */
  scale: number;
  /** Screen position of the world's top-left corner. */
  x: number;
  y: number;
}

/** Fits the whole world on screen, so no device sees more or less of it. */
export function fitWorld(width: number, height: number): Layout {
  const scale = Math.min(
    width / WORLD_WIDTH,
    height / (TOP_SPACE + WORLD_HEIGHT + BOTTOM_SPACE),
  );
  return {
    scale,
    x: (width - WORLD_WIDTH * scale) / 2,
    y: height - (WORLD_HEIGHT + BOTTOM_SPACE) * scale,
  };
}

/** Height of the status bar or camera cut-out, in screen pixels. */
export function safeTop(canvasWidth: number): number {
  const inset = getComputedStyle(document.documentElement).getPropertyValue('--safe-top');
  return (parseFloat(inset) || 0) * (canvasWidth / window.innerWidth);
}
