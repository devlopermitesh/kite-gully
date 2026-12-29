import { PLAYER_ANCHOR, WORLD_WIDTH } from '@kite-gully/shared';
import { getProfile, save } from './save.ts';
import { session } from './session.ts';
import { COLORS } from './theme.ts';
import { avatar, button, iconButton, label, logo, panel, Pill, tappable } from './ui.ts';
import { WorldScene } from './WorldScene.ts';

const KITE = { x: 700, y: 830 };

/** The way to every other screen. */
export class HomeScene extends WorldScene {
  private notice = '';

  constructor() {
    super('Home');
  }

  init(data: { notice?: string }): void {
    this.notice = data.notice ?? '';
  }

  create(): void {
    this.buildWorld('rooftops');
    const { name, flyer, kite } = getProfile();

    const words = label(this, name, 40).setOrigin(0, 0.5);
    const width = words.width + 160;
    const [shadow, face] = panel(this, width, 100, COLORS.white);
    const me = this.add.container(45 + width / 2, 90, [
      shadow, face, avatar(this, flyer, 88).setX(-width / 2 + 54), words.setX(-width / 2 + 116),
    ]);
    tappable(me, face, () => this.scene.start('Flyer'));
    this.top.add([
      me, iconButton(this, 'gear', () => this.scene.start('Settings')).setPosition(912, 90),
    ]);

    const picture = this.add.image(KITE.x, KITE.y, `kite-${kite}`).setAngle(20);
    picture.setScale(340 / picture.height);
    this.tweens.add({
      targets: picture, angle: 28, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
    });
    this.world.add([
      ...logo(this),
      this.add.graphics().lineStyle(5, COLORS.ink)
        .lineBetween(PLAYER_ANCHOR.x, PLAYER_ANCHOR.y, KITE.x, KITE.y),
      picture,
      button(this, 690, 'PRACTICE', COLORS.teal, () => this.scene.start('Match'), { icon: 'kite' })
        .setPosition(620, 1770),
      button(this, 690, 'MY PATANG', COLORS.navy, () => this.scene.start('Patang'), {
        icon: 'palette',
      }).setPosition(620, 1945),
    ]);
    if (session.available) {
      this.world.add(button(this, 690, 'PLAY WITH FRIENDS', COLORS.orange, () => {
        if (save.onlineAllowed) this.scene.start('Friends');
        else this.scene.start('Parent', { next: 'Friends' });
      }, { fontSize: 56, icon: 'family' }).setPosition(620, 1595));
    }
    if (this.notice) {
      const pill = new Pill(this, 860, 80, COLORS.white, this.notice);
      this.world.add(pill.root.setPosition(WORLD_WIDTH / 2, 590));
    }
  }
}
