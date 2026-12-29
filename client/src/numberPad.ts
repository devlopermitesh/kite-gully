import Phaser from 'phaser';
import { COLORS } from './theme.ts';
import { button } from './ui.ts';

export type PadKey = 'CLEAR' | 'DELETE' | 'ENTER' | `${number}`;

const KEYS: readonly PadKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLEAR', '0', 'DELETE'];

/** Large number keys, 836 wide. A real keyboard works too and adds ENTER. */
export function numberPad(
  scene: Phaser.Scene, onKey: (key: PadKey) => void,
): Phaser.GameObjects.Container {
  const type = (event: KeyboardEvent) => {
    if (/^\d$/.test(event.key)) onKey(event.key as PadKey);
    else if (event.key === 'Backspace') onKey('DELETE');
    else if (event.key === 'Enter') onKey('ENTER');
  };
  const pad = scene.add.container(0, 0, KEYS.map((key, i) =>
    button(scene, 262, key, COLORS.softBlue, () => onKey(key), {
      height: 130, fontSize: key.length > 1 ? 44 : 64,
    }).setPosition(((i % 3) - 1) * 287, Math.floor(i / 3) * 172)));

  scene.input.keyboard?.on(Phaser.Input.Keyboard.Events.ANY_KEY_DOWN, type);
  pad.once(Phaser.GameObjects.Events.DESTROY, () => {
    scene.input.keyboard?.off(Phaser.Input.Keyboard.Events.ANY_KEY_DOWN, type);
  });
  return pad;
}
