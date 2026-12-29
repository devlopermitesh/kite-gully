import Phaser from 'phaser';
import { noseDirection, WORLD_WIDTH } from '@kite-gully/shared';
import type { KiteId, Vec2 } from '@kite-gully/shared';
import { COLORS } from './theme.ts';
import { Pill } from './ui.ts';

const KITE_HEIGHT = 170;
/** Seconds a cut kite takes to drift out of sight. */
const DRIFT_TIME = 2.4;
/** Distance from the kite's centre to where its ribbons are tied. */
const TAIL_OFFSET = 78;
const RIBBON_POINTS = 7;
const RIBBON_SPACING = 15;

export interface KiteLook {
  kite: KiteId;
  name: string;
  color: number;
  /** Teammates' strings can't tangle with ours, so they stay in the background. */
  faint?: boolean;
}

/** Draws one kite, its ribbons and its string, all in world units. */
export class KiteView {
  private readonly name: string;
  private readonly labelWidth: number;
  private readonly lines: Phaser.GameObjects.Graphics;
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly label: Pill;
  private readonly stringAlpha: number;
  private ribbon: Vec2[] = [];
  private slack = 0;
  private drift: { x: number; y: number; heading: number; age: number } | null = null;

  constructor(scene: Phaser.Scene, world: Phaser.GameObjects.Container, look: KiteLook) {
    this.lines = scene.add.graphics();
    this.sprite = scene.add.image(0, 0, `kite-${look.kite}`);
    this.sprite.setScale(KITE_HEIGHT / this.sprite.height);
    this.labelWidth = look.name.length * 20 + 90;
    this.label = new Pill(scene, this.labelWidth, 56, look.color);
    this.name = look.name;
    this.stringAlpha = look.faint ? 0.35 : 1;
    world.add([this.lines, this.sprite, this.label.root]);
  }

  /** `taut` draws a straight string, as when pulling or tangled in a pech. */
  draw(kite: Vec2, heading: number, anchor: Vec2, taut: boolean, cuts: number, dt: number): void {
    if (this.drift) {
      this.drift = null;
      this.ribbon = [];
    }
    this.slack += ((taut ? 0 : 1) - this.slack) * (1 - Math.exp(-6 * dt));
    this.lines.clear().setAlpha(1);
    this.drawString(kite, anchor);
    this.drawKite(kite, heading, dt);
    this.sprite.setAlpha(1);
    this.label.set(`${this.name}  ${cuts}`);
    const half = this.labelWidth / 2 + 12;
    this.label.root.setVisible(true)
      .setPosition(Phaser.Math.Clamp(kite.x, half, WORLD_WIDTH - half), kite.y - 130);
  }

  hideLabel(): void {
    this.label.root.setVisible(false);
  }

  hide(): void {
    this.lines.clear();
    this.sprite.setAlpha(0);
    this.hideLabel();
    this.drift = null;
    this.ribbon = [];
  }

  /** The string is gone: the kite tumbles away on the wind and fades. */
  drawCut(kite: Vec2, heading: number, dt: number): void {
    this.drift ??= { x: kite.x, y: kite.y, heading, age: 0 };
    const drift = this.drift;
    drift.age += dt;
    drift.x += 130 * dt;
    drift.y += (Math.sin(drift.age * 5) * 60 + 90) * dt;
    drift.heading += 1.8 * dt;
    const alpha = Math.max(0, 1 - drift.age / DRIFT_TIME);
    this.lines.clear().setAlpha(alpha);
    this.drawKite(drift, drift.heading, dt);
    this.sprite.setAlpha(alpha);
    this.label.root.setVisible(false);
  }

  private drawKite(kite: Vec2, heading: number, dt: number): void {
    this.sprite.setPosition(kite.x, kite.y).setRotation(heading);
    const nose = noseDirection(heading);
    this.moveRibbon({ x: kite.x - nose.x * TAIL_OFFSET, y: kite.y - nose.y * TAIL_OFFSET }, nose, dt);
    this.drawRibbon(-5, COLORS.yellow, nose);
    this.drawRibbon(5, COLORS.orange, nose);
  }

  private drawString(kite: Vec2, anchor: Vec2): void {
    const length = Math.hypot(kite.x - anchor.x, kite.y - anchor.y);
    const curve = new Phaser.Curves.QuadraticBezier(
      new Phaser.Math.Vector2(anchor.x, anchor.y),
      new Phaser.Math.Vector2(
        (anchor.x + kite.x) / 2,
        (anchor.y + kite.y) / 2 + length * 0.16 * this.slack,
      ),
      new Phaser.Math.Vector2(kite.x, kite.y),
    );
    this.lines.lineStyle(5, COLORS.ink, this.stringAlpha).strokePoints(curve.getPoints(24));
  }

  /** Each point trails the one before it and droops a little. */
  private moveRibbon(knot: Vec2, nose: Vec2, dt: number): void {
    if (this.ribbon.length === 0) {
      for (let i = 0; i < RIBBON_POINTS; i++) {
        const distance = i * RIBBON_SPACING;
        this.ribbon.push({ x: knot.x - nose.x * distance, y: knot.y - nose.y * distance });
      }
    }
    let previous = knot;
    this.ribbon.forEach((point, i) => {
      if (i === 0) {
        point.x = knot.x;
        point.y = knot.y;
      } else {
        point.y += 90 * dt;
        const dx = point.x - previous.x;
        const dy = point.y - previous.y;
        const pull = RIBBON_SPACING / (Math.hypot(dx, dy) || 1);
        point.x = previous.x + dx * pull;
        point.y = previous.y + dy * pull;
      }
      previous = point;
    });
  }

  private drawRibbon(side: number, color: number, nose: Vec2): void {
    // The two ribbons share a path and fan out towards their ends.
    const points = this.ribbon.map((point, i) => {
      const spread = side * (0.4 + i * 0.45);
      return new Phaser.Math.Vector2(point.x - nose.y * spread, point.y + nose.x * spread);
    });
    this.lines.lineStyle(13, COLORS.ink).strokePoints(points);
    this.lines.lineStyle(7, color).strokePoints(points);
  }
}
