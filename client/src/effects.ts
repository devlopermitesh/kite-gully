import Phaser from 'phaser';
import { WORLD_WIDTH } from '@kite-gully/shared';
import type { Vec2 } from '@kite-gully/shared';
import { COLORS } from './theme.ts';
import { title } from './ui.ts';

/** The star where two strings cross. */
export function makeSpark(scene: Phaser.Scene): Phaser.GameObjects.Container {
  return scene.add.container(0, 0, [
    scene.add.star(0, 0, 7, 24, 58, COLORS.yellow).setStrokeStyle(6, COLORS.ink),
    title(scene, 'PECH!', 64, '#ffd02e').setStroke('#232238', 12).setPosition(0, -95).setAngle(-6),
  ]).setVisible(false);
}

export function showSpark(
  spark: Phaser.GameObjects.Container, point: Vec2, bite: number, now: number, size = 1,
): void {
  spark.setVisible(true).setPosition(point.x, point.y)
    .setScale(size * (0.85 + bite * 0.45 + Math.sin(now / 60) * 0.05));
}

/** A word that pops up, then floats away. */
export function shoutText(
  scene: Phaser.Scene, world: Phaser.GameObjects.Container, text: string, point: Vec2,
): void {
  const shout = title(scene, text, 110, '#ffd02e').setStroke('#232238', 16).setAngle(-5);
  // Keep the whole word on screen wherever it happened.
  const half = shout.width / 2 + 30;
  shout.setPosition(Phaser.Math.Clamp(point.x, half, WORLD_WIDTH - half), point.y).setScale(0.4);
  world.add(shout);
  scene.tweens.chain({
    targets: shout,
    tweens: [
      { scale: 1, duration: 250, ease: 'Back.easeOut' },
      { y: '-=120', alpha: 0, delay: 900, duration: 400 },
    ],
    onComplete: () => shout.destroy(),
  });
}

export function makeConfetti(scene: Phaser.Scene): Phaser.GameObjects.Particles.ParticleEmitter {
  if (!scene.textures.exists('confetti')) {
    const paper = scene.make.graphics({}, false);
    paper.fillStyle(0xffffff).fillRect(0, 0, 18, 12).generateTexture('confetti', 18, 12);
    paper.destroy();
  }
  return scene.add.particles(0, 0, 'confetti', {
    emitting: false,
    lifespan: 1500,
    speed: { min: 180, max: 620 },
    gravityY: 500,
    rotate: { start: 0, end: 540 },
    alpha: { start: 1, end: 0 },
    tint: [COLORS.orange, COLORS.teal, COLORS.yellow, COLORS.white, 0xe5383b],
  });
}
