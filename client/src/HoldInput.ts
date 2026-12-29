import Phaser from 'phaser';

/** Touch anywhere but a button, mouse button or Space. Reports whether the string is held. */
export class HoldInput {
  private readonly pressed = new Set<number | 'space'>();

  constructor(scene: Phaser.Scene) {
    const { input, game } = scene;
    const down = (pointer: Phaser.Input.Pointer, over: unknown[]) => {
      // Pressing a button is not pulling the string.
      if (over.length === 0) this.pressed.add(pointer.id);
    };
    const up = (pointer: Phaser.Input.Pointer) => this.pressed.delete(pointer.id);
    input.on(Phaser.Input.Events.POINTER_DOWN, down);
    input.on(Phaser.Input.Events.POINTER_UP, up);
    input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, up);

    const space = input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    space?.on(Phaser.Input.Keyboard.Events.DOWN, () => this.pressed.add('space'));
    space?.on(Phaser.Input.Keyboard.Events.UP, () => this.pressed.delete('space'));

    // A call or app switch can swallow the release event.
    const clear = () => this.pressed.clear();
    game.events.on(Phaser.Core.Events.BLUR, clear);
    game.events.on(Phaser.Core.Events.HIDDEN, clear);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      game.events.off(Phaser.Core.Events.BLUR, clear);
      game.events.off(Phaser.Core.Events.HIDDEN, clear);
    });
  }

  get hold(): boolean {
    return this.pressed.size > 0;
  }
}
