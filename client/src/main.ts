import Phaser from 'phaser';
import '@fontsource/lilita-one';
import '@fontsource/nunito-sans/800.css';
import { FlyerScene } from './FlyerScene.ts';
import { FriendsScene } from './FriendsScene.ts';
import { HomeScene } from './HomeScene.ts';
import { InfoScene } from './InfoScene.ts';
import { LobbyScene } from './LobbyScene.ts';
import { MatchScene } from './MatchScene.ts';
import { ParentScene } from './ParentScene.ts';
import { PatangScene } from './PatangScene.ts';
import { SettingsScene } from './SettingsScene.ts';
import { SplashScene } from './SplashScene.ts';
import { TITLE_FONT, UI_FONT } from './theme.ts';
import { TutorialScene } from './TutorialScene.ts';
import { WorldScene } from './WorldScene.ts';

/** Above 2x the extra pixels cost budget phones more than they show. */
const MAX_PIXEL_RATIO = 2;

/** Lowered while playing if the phone can't keep up. */
let pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
const SLOW_FPS = 45;

function screenSize(): { width: number; height: number } {
  return {
    width: Math.max(1, Math.round(window.innerWidth * pixelRatio)),
    height: Math.max(1, Math.round(window.innerHeight * pixelRatio)),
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
  scene: [
    SplashScene, FlyerScene, TutorialScene, HomeScene, ParentScene, FriendsScene, LobbyScene,
    MatchScene, PatangScene, SettingsScene, InfoScene,
  ],
});

/** Called by MainActivity for Android's back button. False means leave the app. */
function goBack(): boolean {
  const [scene] = game.scene.getScenes(true);
  return scene instanceof WorldScene && scene.goBack();
}
Object.assign(window, { goBack });
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') goBack();
});

function fitWindow(): void {
  const { width, height } = screenSize();
  game.scale.setGameSize(width, height);
}
window.addEventListener('resize', fitWindow);

// Smooth beats sharp: after six slow seconds of a match, draw fewer pixels.
let slowChecks = 0;
setInterval(() => {
  const struggling = game.scene.isActive('Match') && !document.hidden
    && game.loop.actualFps < SLOW_FPS;
  slowChecks = struggling ? slowChecks + 1 : 0;
  if (slowChecks < 3 || pixelRatio <= 1) return;
  slowChecks = 0;
  pixelRatio = Math.max(1, pixelRatio - 0.5);
  fitWindow();
}, 2000);
