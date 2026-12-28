import Phaser from 'phaser';
import { PLAYER_ANCHOR, WORLD_WIDTH } from '@kite-gully/shared';
import { fitWorld, safeTop } from './layout.ts';
import { COLORS } from './theme.ts';
import { backButton, Pill } from './ui.ts';

/** Position of the reel inside rooftops.jpg, as a fraction of its width. */
const REEL_IN_ART = { x: 148 / 390, y: 685 / 390 };
/** World y where the art begins on every screen. */
const ART_TOP = PLAYER_ANCHOR.y - REEL_IN_ART.y * WORLD_WIDTH;
/** World y where the art ends and the drawn wall begins. */
const WALL_TOP = 1880;

/** Rooftop backdrop plus containers that scale to any screen. */
export abstract class WorldScene extends Phaser.Scene {
  /** World units, 1000 wide, with the play area at y 0 to 1600. */
  protected world!: Phaser.GameObjects.Container;
  /** Same scale, but follows the top of the screen below any cut-out. */
  protected top!: Phaser.GameObjects.Container;
  /** What the header arrow and Android's back button do; null leaves the app. */
  protected onBack: (() => void) | null = null;
  private backdrop!: Phaser.GameObjects.Image;
  private wall!: Phaser.GameObjects.Graphics;

  protected buildWorld(art: 'rooftops' | 'rooftops-blur'): void {
    // Scene objects are reused, so forget the last visit.
    this.onBack = null;
    // Fills the sides on screens wider than the play area.
    this.backdrop = this.add.image(0, 0, art).setAlpha(0.45);
    this.wall = this.add.graphics();
    this.world = this.add.container();
    const picture = this.add.image(0, 0, art).setOrigin(0);
    picture.setScale(WORLD_WIDTH / picture.width);
    picture.setPosition(
      PLAYER_ANCHOR.x - REEL_IN_ART.x * WORLD_WIDTH,
      ART_TOP,
    );
    this.world.add([picture, this.wall]);
    this.top = this.add.container();

    this.layout();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this);
    });
  }

  /** Returns false when there is nowhere to go back to. */
  goBack(): boolean {
    this.onBack?.();
    return this.onBack !== null;
  }

  protected addHeader(text: string, onBack: () => void): void {
    this.onBack = onBack;
    const width = text.length * 26 + 90;
    const heading = new Pill(this, width, 84, COLORS.white, text);
    this.top.add([
      backButton(this, onBack).setPosition(92, 90),
      heading.root.setPosition(175 + width / 2, 90),
    ]);
  }

  private layout(): void {
    const { width, height } = this.scale;
    const { scale, x, y } = fitWorld(width, height);
    this.world.setPosition(x, y).setScale(scale);
    this.top.setPosition(x, safeTop(width)).setScale(scale);
    // On most phones the art covers everything, so save painting the sky twice.
    this.backdrop.setVisible(x > 0 || y + ART_TOP * scale > 0)
      .setPosition(width / 2, height / 2)
      .setScale(Math.max(width / this.backdrop.width, height / this.backdrop.height));

    const left = -x / scale;
    const across = width / scale;
    const bottom = (height - y) / scale;
    this.wall
      .clear()
      .fillStyle(COLORS.wall)
      .fillRect(left, WALL_TOP, across, bottom - WALL_TOP)
      .fillStyle(COLORS.wallLight)
      .fillRect(left, WALL_TOP, across, 26)
      .fillStyle(COLORS.ink)
      .fillRect(left, WALL_TOP - 6, across, 8)
      .fillRect(left, WALL_TOP + 26, across, 5);
  }
}
