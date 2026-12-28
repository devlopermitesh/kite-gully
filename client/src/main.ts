import Phaser from 'phaser';
import '@fontsource/lilita-one';
import '@fontsource/nunito-sans/800.css';
import { FriendsScene } from './FriendsScene.ts';
import { HomeScene } from './HomeScene.ts';
import { LobbyScene } from './LobbyScene.ts';
import { MatchScene } from './MatchScene.ts';
import { TITLE_FONT, UI_FONT } from './theme.ts';

/** Above 2x the extra pixels cost budget phones more than they show. */
const MAX_PIXEL_RATIO = 2;

function screenSize(): { width: number; height: number } {
  const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  return {
    width: Math.max(1, Math.round(window.innerWidth * ratio)),
    height: Math.max(1, Math.round(window.innerHeight * ratio)),
  };
}

// Text drawn before its font arrives keeps the fallback, so wait. If a font
// fails to load, the fallback is still playable.
await Promise.allSettled([
  document.fonts.load(`40px ${TITLE_FONT}`),
  document.fonts.load(`800 40px ${UI_FONT}`),
]);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  backgroundColor: '#36a9f9',
  // FIT with a canvas shaped like the window: fills it, at device resolution.
  scale: { parent: 'game', mode: Phaser.Scale.FIT, ...screenSize() },
  input: { activePointers: 2 },
  scene: [HomeScene, FriendsScene, LobbyScene, MatchScene],
});

window.addEventListener('resize', () => {
  const { width, height } = screenSize();
  game.scale.setGameSize(width, height);
});
