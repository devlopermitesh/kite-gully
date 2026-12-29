import type Phaser from 'phaser';
import { WORLD_WIDTH } from '@kite-gully/shared';
import { save, update } from './save.ts';
import { session } from './session.ts';
import { buzz, startMusic, stopMusic } from './sound.ts';
import { COLORS } from './theme.ts';
import { icon, label, panel, Pill, tappable } from './ui.ts';
import { WorldScene } from './WorldScene.ts';

const CENTRE = WORLD_WIDTH / 2;
const ROW = { width: 836, height: 126, gap: 152 };
const VERSION = '1.1';

interface Row {
  name: string;
  icon: string;
  tint: number;
  /** Set on switches, missing on links. */
  on?: boolean;
  onTap: () => void;
}

export class SettingsScene extends WorldScene {
  private content!: Phaser.GameObjects.Container;

  constructor() {
    super('Settings');
  }

  create(): void {
    this.buildWorld('rooftops-blur');
    this.addHeader('Settings', () => this.scene.start('Home'));
    this.content = this.add.container();
    this.world.add([
      this.content,
      new Pill(this, 440, 72, COLORS.white, `Kite Gully  ${VERSION}`).root.setPosition(CENTRE, 1960),
    ]);
    this.refresh();
  }

  private rows(): Row[] {
    const change = (changes: Parameters<typeof update>[0]) => {
      update(changes);
      this.refresh();
    };
    const rows: Row[] = [
      {
        name: 'Music', icon: 'music', tint: COLORS.yellow, on: save.music,
        onTap: () => {
          change({ music: !save.music });
          if (save.music) startMusic(this);
          else stopMusic(this);
        },
      },
      {
        name: 'Sound Effects', icon: 'sound', tint: COLORS.yellow, on: save.sounds,
        onTap: () => change({ sounds: !save.sounds }),
      },
      {
        name: 'Vibration', icon: 'vibrate', tint: COLORS.yellow, on: save.vibration,
        onTap: () => {
          change({ vibration: !save.vibration });
          buzz(120);
        },
      },
      {
        name: 'How to Play', icon: 'learn', tint: COLORS.orange,
        onTap: () => this.scene.start('Tutorial'),
      },
      {
        name: 'Safety Tips', icon: 'shield', tint: COLORS.teal,
        onTap: () => this.scene.start('Info', { page: 'safety' }),
      },
      {
        name: 'Privacy', icon: 'page', tint: COLORS.white,
        onTap: () => this.scene.start('Info', { page: 'privacy' }),
      },
    ];
    // Nothing to control in a build that can't play online.
    if (session.available) {
      rows.splice(5, 0, {
        name: 'Parent Controls', icon: 'family', tint: 0xffd9c2,
        onTap: () => this.scene.start('Parent', { next: 'Settings' }),
      });
    }
    return rows;
  }

  private refresh(): void {
    this.content.removeAll(true);
    const rows = this.rows();
    const height = rows.length * ROW.gap + 60;
    const top = 950 - height / 2;
    this.content.add(this.add.container(CENTRE, 950, panel(this, 916, height, COLORS.white, 56)));
    rows.forEach((row, i) => {
      this.content.add(this.row(row).setPosition(CENTRE, top + 30 + ROW.gap * (i + 0.5)));
    });
  }

  private row({ name, icon: picture, tint, on, onTap }: Row): Phaser.GameObjects.Container {
    const [shadow, face] = panel(this, ROW.width, ROW.height, COLORS.softBlue, 36);
    const root = this.add.container(0, 0, [
      shadow, face,
      this.add.circle(-340, 0, 42, tint).setStrokeStyle(5, COLORS.ink),
      icon(this, picture, 52).setX(-340),
      label(this, name, 46).setOrigin(0, 0.5).setX(-270),
    ]);
    if (on === undefined) {
      root.add(icon(this, 'next', 50).setX(360));
    } else {
      root.add([
        this.add.rectangle(305, 0, 170, 80, on ? COLORS.teal : COLORS.white).setRounded(40)
          .setStrokeStyle(5, COLORS.ink),
        label(this, on ? 'ON' : 'OFF', 32).setX(on ? 272 : 338),
        this.add.circle(on ? 350 : 260, 0, 28, on ? COLORS.white : 0x8a8dbb)
          .setStrokeStyle(5, COLORS.ink),
      ]);
    }
    tappable(root, face, onTap);
    return root;
  }
}
