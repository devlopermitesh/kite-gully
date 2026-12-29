import type Phaser from 'phaser';
import { FLYER_COUNT, makeNickname, makeProfile, WORLD_WIDTH } from '@kite-gully/shared';
import type { Profile } from '@kite-gully/shared';
import { save, update } from './save.ts';
import { COLORS } from './theme.ts';
import { avatar, button, label, panel, Pill, tappable } from './ui.ts';
import { WorldScene } from './WorldScene.ts';

const CENTRE = WORLD_WIDTH / 2;

/** Pick a portrait and a generated nickname. Names can't be typed. */
export class FlyerScene extends WorldScene {
  private first = false;
  private profile!: Profile;
  private content!: Phaser.GameObjects.Container;

  constructor() {
    super('Flyer');
  }

  init(data: { first?: boolean }): void {
    this.first = data.first === true;
    this.profile = save.profile ?? makeProfile();
  }

  create(): void {
    this.buildWorld('rooftops-blur');
    if (this.first) {
      this.top.add(new Pill(this, 600, 96, COLORS.white, 'Choose Your Flyer').root
        .setPosition(CENTRE, 90));
    } else {
      this.addHeader('Choose Your Flyer', () => this.scene.start('Home'));
    }
    this.content = this.add.container();
    this.world.add(this.content);
    this.world.add(button(this, 916, this.first ? 'START FLYING' : 'SAVE', COLORS.orange, () => {
      update({ profile: this.profile });
      this.scene.start(save.tutorialDone ? 'Home' : 'Tutorial');
    }, { icon: this.first ? 'kite' : 'check' }).setPosition(CENTRE, 1920));
    this.refresh();
  }

  private change(changes: Partial<Profile>): void {
    this.profile = { ...this.profile, ...changes };
    this.refresh();
  }

  private refresh(): void {
    const { name, flyer } = this.profile;
    this.content.removeAll(true);
    this.content.add([
      avatar(this, flyer, 400, COLORS.yellow).setPosition(CENTRE, 400),
      this.add.container(CENTRE, 1000, panel(this, 916, 520, COLORS.white, 56)),
      this.add.container(CENTRE, 1500, panel(this, 916, 216, COLORS.white, 56)),
      this.add.rectangle(300, 1500, 456, 140, COLORS.softBlue).setRounded(40)
        .setStrokeStyle(5, COLORS.ink),
      label(this, name, 42).setPosition(300, 1500),
      button(this, 360, 'NEW NAME', COLORS.teal, () => this.change({ name: makeNickname() }), {
        fontSize: 48, icon: 'shuffle',
      }).setPosition(742, 1500),
    ]);
    // The longest names still have to fit their box.
    const text = this.content.getAt<Phaser.GameObjects.Text>(4);
    text.setScale(Math.min(1, 420 / text.width));

    for (let i = 0; i < FLYER_COUNT; i++) {
      const [shadow, face] = panel(this, 200, 200, i === flyer ? COLORS.yellow : COLORS.white);
      const root = this.add.container(
        CENTRE + ((i % 3) - 1) * 290, 884 + Math.floor(i / 3) * 236,
        [shadow, face, this.add.image(0, 0, `flyer-${i}`).setDisplaySize(172, 172)],
      );
      tappable(root, face, () => this.change({ flyer: i }));
      this.content.add(root);
    }
  }
}
