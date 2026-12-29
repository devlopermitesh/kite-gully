import Phaser from 'phaser';
import { FLYER_COUNT } from '@kite-gully/shared';
import { COLORS, INK_TEXT, TITLE_FONT, UI_FONT } from './theme.ts';

type Text = Phaser.GameObjects.Text;
type Container = Phaser.GameObjects.Container;

const OUTLINE = 6;

export function title(scene: Phaser.Scene, text: string, size: number, color = INK_TEXT): Text {
  return scene.add
    .text(0, 0, text, { fontFamily: TITLE_FONT, fontSize: size, color })
    .setOrigin(0.5);
}

export function label(scene: Phaser.Scene, text: string, size: number, color = INK_TEXT): Text {
  return scene.add
    .text(0, 0, text, { fontFamily: UI_FONT, fontSize: size, fontStyle: '800', color })
    .setOrigin(0.5);
}

/** Outlined rounded box with the hard drop shadow used on every screen. */
export function panel(
  scene: Phaser.Scene,
  width: number,
  height: number,
  color: number,
  radius = height / 2,
): [shadow: Phaser.GameObjects.Rectangle, face: Phaser.GameObjects.Rectangle] {
  return [
    scene.add.rectangle(0, 10, width, height, COLORS.ink).setRounded(radius)
      .setStrokeStyle(OUTLINE, COLORS.ink),
    scene.add.rectangle(0, 0, width, height, color).setRounded(radius)
      .setStrokeStyle(OUTLINE, COLORS.ink),
  ];
}

/** A pill whose text can change while it stays centred. */
export class Pill {
  readonly root: Container;
  private readonly text: Text;
  private readonly face: Phaser.GameObjects.Rectangle;

  constructor(scene: Phaser.Scene, width: number, height: number, color: number, text = '') {
    this.text = label(scene, text, height * 0.5);
    const [shadow, face] = panel(scene, width, height, color);
    this.face = face;
    this.root = scene.add.container(0, 0, [shadow, face, this.text]);
  }

  onTap(action: () => void): void {
    tappable(this.root, this.face, action);
  }

  set(text: string): void {
    // Redrawing a Text uploads a texture, so skip it when nothing changed.
    if (this.text.text !== text) this.text.setText(text);
  }
}

/** One of the white line drawings in public/icons, tinted. */
export function icon(
  scene: Phaser.Scene, name: string, size: number, color: number = COLORS.ink,
): Phaser.GameObjects.Image {
  return scene.add.image(0, 0, `icon-${name}`).setDisplaySize(size, size).setTint(color);
}

/** A flyer's portrait in an outlined ring. */
export function avatar(
  scene: Phaser.Scene, flyer: number, size: number, ring: number = COLORS.white,
): Container {
  return scene.add.container(0, 0, [
    scene.add.circle(0, 0, size / 2, ring).setStrokeStyle(5, COLORS.ink),
    scene.add.image(0, 0, `flyer-${flyer % FLYER_COUNT}`).setDisplaySize(size * 0.9, size * 0.9),
  ]);
}

/** The game's name, as on the splash and home screens. */
export function logo(scene: Phaser.Scene): Text[] {
  return [
    title(scene, 'Kite', 170, '#ffffff').setStroke('#232238', 20).setPosition(470, 270),
    title(scene, 'Gully', 190, '#ffd02e').setStroke('#232238', 20).setPosition(530, 425),
  ];
}

/** Makes a panel tappable, with a small press animation. */
export function tappable(root: Container, face: Phaser.GameObjects.Rectangle, onTap: () => void): void {
  face.setInteractive({ useHandCursor: true });
  const release = () => root.setScale(1);
  face.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => root.setScale(0.95));
  face.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, release);
  face.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
    release();
    onTap();
  });
}

export function button(
  scene: Phaser.Scene, width: number, text: string, color: number, onTap: () => void,
  { height = 140, fontSize = 60, icon: iconName = '' } = {},
): Container {
  const [shadow, face] = panel(scene, width, height, color, height * 0.4);
  const light = color === COLORS.navy;
  const words = title(scene, text, fontSize, light ? '#ffffff' : INK_TEXT);
  const root = scene.add.container(0, 0, [shadow, face, words]);
  if (iconName) {
    // Centre the icon and words as one group. An arrow points onward, so it goes last.
    const side = iconName === 'next' ? -1 : 1;
    const size = fontSize * 1.1;
    const gap = fontSize * 0.35;
    words.setX(side * (size + gap) / 2);
    root.add(icon(scene, iconName, size, light ? COLORS.white : COLORS.ink)
      .setX(-side * (words.width + gap) / 2));
  }
  tappable(root, face, onTap);
  return root;
}

export function iconButton(scene: Phaser.Scene, name: string, onTap: () => void): Container {
  const [shadow, face] = panel(scene, 92, 92, COLORS.white);
  const root = scene.add.container(0, 0, [shadow, face, icon(scene, name, 56)]);
  tappable(root, face, onTap);
  return root;
}

export function pauseButton(scene: Phaser.Scene, onTap: () => void): Container {
  const [shadow, face] = panel(scene, 92, 92, COLORS.white);
  const root = scene.add.container(0, 0, [
    shadow, face,
    scene.add.rectangle(-12, 0, 11, 36, COLORS.ink),
    scene.add.rectangle(12, 0, 11, 36, COLORS.ink),
  ]);
  tappable(root, face, onTap);
  return root;
}

export function backButton(scene: Phaser.Scene, onTap: () => void): Container {
  const [shadow, face] = panel(scene, 92, 92, COLORS.white);
  const arrow = scene.add.graphics().lineStyle(8, COLORS.ink)
    .lineBetween(20, 0, -18, 0).lineBetween(-20, 0, -2, -18).lineBetween(-20, 0, -2, 18);
  const root = scene.add.container(0, 0, [shadow, face, arrow]);
  tappable(root, face, onTap);
  return root;
}
