import Phaser from 'phaser';
import { FLYER_COUNT, KITES, WORLD_WIDTH } from '@kite-gully/shared';
import { save } from './save.ts';
import { loadSounds } from './sound.ts';
import { COLORS } from './theme.ts';
import { logo, panel } from './ui.ts';
import { WorldScene } from './WorldScene.ts';

const ICONS = [
  'check', 'copy', 'family', 'gear', 'kite', 'learn', 'music', 'next', 'page', 'palette',
  'shield', 'shuffle', 'smile', 'sound', 'vibrate',
];
const BAR_WIDTH = 560;
/** Long enough to read the name, even when everything is cached. */
const MIN_TIME = 1200;

/** Shows the name while everything else loads; later scenes find it cached. */
export class SplashScene extends WorldScene {
  constructor() {
    super('Splash');
  }

  preload(): void {
    this.load.image('rooftops', 'art/rooftops.jpg');
  }

  create(): void {
    this.buildWorld('rooftops');
    const fill = this.add.rectangle(-BAR_WIDTH / 2, 0, 0, 32, COLORS.orange).setOrigin(0, 0.5)
      .setRounded(16);
    this.world.add([
      ...logo(this),
      this.add.container(WORLD_WIDTH / 2, 1920, [
        ...panel(this, BAR_WIDTH + 40, 64, COLORS.white), fill,
      ]),
    ]);

    this.load.on(Phaser.Loader.Events.PROGRESS, (done: number) => {
      fill.width = Math.max(32, BAR_WIDTH * done);
      fill.setRounded(16);
    });
    const ready = new Promise<void>((resolve) => {
      this.load.once(Phaser.Loader.Events.COMPLETE, () => resolve());
    });
    const seen = new Promise<void>((resolve) => {
      this.time.delayedCall(MIN_TIME, () => resolve());
    });
    void Promise.all([ready, seen]).then(() => this.next());

    this.load.image('rooftops-blur', 'art/rooftops-blur.jpg');
    for (const { id } of KITES) this.load.image(`kite-${id}`, `art/kite-${id}.png`);
    for (let i = 0; i < FLYER_COUNT; i++) this.load.image(`flyer-${i}`, `art/flyer-${i}.png`);
    for (const name of ICONS) this.load.svg(`icon-${name}`, `icons/${name}.svg`);
    loadSounds(this);
    this.load.start();
  }

  private next(): void {
    if (!save.profile) this.scene.start('Flyer', { first: true });
    else if (!save.tutorialDone) this.scene.start('Tutorial');
    else this.scene.start('Home');
  }
}
