import type Phaser from 'phaser';
import { KITES, WORLD_WIDTH } from '@kite-gully/shared';
import type { KiteId } from '@kite-gully/shared';
import { getProfile, update } from './save.ts';
import { COLORS } from './theme.ts';
import { button, icon, panel, Pill, tappable } from './ui.ts';
import { WorldScene } from './WorldScene.ts';

const CENTRE = WORLD_WIDTH / 2;

/** My Patang: choose which kite to fly. They only differ in looks. */
export class PatangScene extends WorldScene {
  private kite!: KiteId;
  private content!: Phaser.GameObjects.Container;

  constructor() {
    super('Patang');
  }

  create(): void {
    this.kite = getProfile().kite;
    this.buildWorld('rooftops-blur');
    this.addHeader('My Patang', () => this.scene.start('Home'));
    this.content = this.add.container();
    this.world.add([
      this.content,
      button(this, 916, 'USE THIS KITE', COLORS.orange, () => {
        update({ profile: { ...getProfile(), kite: this.kite } });
        this.scene.start('Home');
      }, { icon: 'check' }).setPosition(CENTRE, 1920),
    ]);
    this.refresh();
  }

  private refresh(): void {
    this.content.removeAll(true);
    const name = KITES.find((k) => k.id === this.kite)?.name ?? '';
    this.content.add([
      this.picture(this.kite, 480).setPosition(CENTRE, 420).setAngle(14),
      new Pill(this, 360, 100, COLORS.white, name).root.setPosition(CENTRE, 790),
      this.add.container(CENTRE, 1240, panel(this, 916, 540, COLORS.white, 56)),
    ]);
    KITES.forEach(({ id }, i) => {
      const chosen = id === this.kite;
      const [shadow, face] = panel(this, 196, 220, chosen ? COLORS.yellow : COLORS.softBlue, 36);
      const root = this.add.container(
        CENTRE + ((i % 4) - 1.5) * 220, 1118 + Math.floor(i / 4) * 246,
        [shadow, face, this.picture(id, 170)],
      );
      if (chosen) {
        root.add([
          this.add.circle(82, -94, 32, COLORS.teal).setStrokeStyle(5, COLORS.ink),
          icon(this, 'check', 42, COLORS.white).setPosition(82, -94),
        ]);
      }
      tappable(root, face, () => {
        this.kite = id;
        this.refresh();
      });
      this.content.add(root);
    });
  }

  private picture(id: KiteId, height: number): Phaser.GameObjects.Image {
    const image = this.add.image(0, 0, `kite-${id}`);
    return image.setScale(height / image.height);
  }
}
