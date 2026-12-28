import { WORLD_WIDTH } from '@kite-gully/shared';
import { session } from './session.ts';
import { loadSounds } from './sound.ts';
import { COLORS } from './theme.ts';
import { button, Pill, title } from './ui.ts';
import { WorldScene } from './WorldScene.ts';

/** Placeholder home until Sprint 4: just the ways to play. */
export class HomeScene extends WorldScene {
  private notice = '';

  constructor() {
    super('Home');
  }

  init(data: { notice?: string }): void {
    this.notice = data.notice ?? '';
  }

  /** Everything the game needs, loaded once; later scenes find it cached. */
  preload(): void {
    for (const art of ['rooftops.jpg', 'rooftops-blur.jpg', 'kite-sun.png', 'kite-peacock.png']) {
      const key = art.replace(/\.\w+$/, '');
      if (!this.textures.exists(key)) this.load.image(key, `art/${art}`);
    }
    if (!this.cache.audio.exists('music')) loadSounds(this);
  }

  create(): void {
    this.buildWorld('rooftops');
    this.world.add([
      title(this, 'Kite', 170, '#ffffff').setStroke('#232238', 20).setPosition(470, 190),
      title(this, 'Gully', 190, '#ffd02e').setStroke('#232238', 20).setPosition(530, 345),
      this.add.image(690, 780, 'kite-sun').setAngle(24).setScale(0.9),
      button(this, 680, 'PRACTICE', COLORS.teal, () => this.scene.start('Match'))
        .setPosition(620, 1790),
    ]);
    if (session.available) {
      this.world.add(button(this, 680, 'PLAY WITH FRIENDS', COLORS.orange, () => this.scene.start('Friends'))
        .setPosition(620, 1615));
    }
    if (this.notice) {
      const pill = new Pill(this, 860, 80, COLORS.white, this.notice);
      this.world.add(pill.root.setPosition(WORLD_WIDTH / 2, 540));
    }
  }
}
