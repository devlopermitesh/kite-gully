import Phaser from 'phaser';
import { EMOTES } from '@kite-gully/shared';
import type { Vec2 } from '@kite-gully/shared';
import { session, SessionEvent } from './session.ts';
import { COLORS } from './theme.ts';
import { avatar, label, panel, Pill } from './ui.ts';

const PILL = { width: 440, height: 92, gapX: 476, gapY: 116 };

/** Buttons for the preset phrases, placed around the container's middle column. */
export function emotePad(
  scene: Phaser.Scene, columns: number, onPick: (emote: number) => void,
): Phaser.GameObjects.Container {
  return scene.add.container(0, 0, EMOTES.map((text, i) => {
    const pill = new Pill(scene, PILL.width, PILL.height, COLORS.white, text);
    pill.onTap(() => onPick(i));
    return pill.root.setPosition(
      ((i % columns) - (columns - 1) / 2) * PILL.gapX, Math.floor(i / columns) * PILL.gapY,
    );
  }));
}

/** Shows what players say, one bubble each. */
export class EmoteBubbles {
  private readonly scene: Phaser.Scene;
  private readonly parent: Phaser.GameObjects.Container;
  private readonly place: (id: string) => Vec2;
  private readonly shown = new Map<string, Phaser.GameObjects.Container>();

  constructor(
    scene: Phaser.Scene, parent: Phaser.GameObjects.Container, place: (id: string) => Vec2,
  ) {
    this.scene = scene;
    this.parent = parent;
    this.place = place;
  }

  listen(): void {
    session.events.on(SessionEvent.Emote, this.show, this);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      session.events.off(SessionEvent.Emote, this.show, this);
      this.shown.clear();
    });
  }

  private show({ from, emote }: { from: string; emote: number }): void {
    const text = EMOTES[emote];
    const player = session.room?.players.find((p) => p.id === from);
    if (!text || !player) return;
    this.shown.get(from)?.destroy();

    const words = label(this.scene, text, 38);
    const width = words.width + 130;
    const { x, y } = this.place(from);
    const bubble = this.scene.add.container(x, y, [
      ...panel(this.scene, width, 80, COLORS.yellow),
      avatar(this.scene, player.flyer, 88).setX(-width / 2 + 40),
      words.setX(38),
    ]).setScale(0.5);
    this.parent.add(bubble);
    this.shown.set(from, bubble);
    this.scene.tweens.chain({
      targets: bubble,
      tweens: [
        { scale: 1, duration: 200, ease: 'Back.easeOut' },
        { alpha: 0, delay: 2200, duration: 300 },
      ],
      onComplete: () => bubble.destroy(),
    });
  }
}
