import Phaser from 'phaser';
import { secondsLeft, teamCuts, WORLD_WIDTH } from '@kite-gully/shared';
import type { MatchState, PlayerState } from '@kite-gully/shared';
import { COLORS } from './theme.ts';
import { label, panel, pauseButton, Pill } from './ui.ts';

const BAR_WIDTH = 560;

/** Coaches the pull-and-rest rhythm during a pech. */
export function pechHint(me: PlayerState): string {
  if (me.hold) return me.grip > 0.25 ? 'Pulling!' : 'Let go!';
  return me.grip > 0.85 ? 'Pull now!' : 'Rest...';
}

/** Score, clock and pause along the top; string strength and hints below. */
export class Hud {
  /** Follows the top of the screen, below any camera cut-out. */
  readonly top: Phaser.GameObjects.Container;
  /** Sits on the wall at the bottom of the world. */
  readonly bottom: Phaser.GameObjects.Container;
  private readonly teamA: Pill;
  private readonly teamB: Pill;
  private readonly clock: Pill;
  private readonly fill: Phaser.GameObjects.Rectangle;
  private readonly percent: Phaser.GameObjects.Text;
  private readonly hint: Phaser.GameObjects.Text;
  private readonly hintBox: Phaser.GameObjects.Rectangle;

  constructor(scene: Phaser.Scene, onPause: () => void) {
    this.teamA = new Pill(scene, 250, 68, COLORS.orange);
    this.teamA.root.setPosition(167, 90);
    this.clock = new Pill(scene, 180, 68, COLORS.white);
    this.clock.root.setPosition(436, 90);
    this.teamB = new Pill(scene, 250, 68, COLORS.teal);
    this.teamB.root.setPosition(706, 90);
    this.top = scene.add.container(0, 0, [
      this.teamA.root, this.clock.root, this.teamB.root,
      pauseButton(scene, onPause).setPosition(912, 90),
    ]);

    const track = scene.add.rectangle(-BAR_WIDTH / 2 + 10, 0, BAR_WIDTH, 40, COLORS.softBlue)
      .setOrigin(0, 0.5).setRounded(20).setStrokeStyle(5, COLORS.ink);
    this.fill = scene.add.rectangle(track.x, 0, BAR_WIDTH, 34, COLORS.orange)
      .setOrigin(0, 0.5).setRounded(17);
    this.percent = label(scene, '', 38).setPosition(370, 0);
    const bar = scene.add.container(WORLD_WIDTH / 2, 1972, [
      ...panel(scene, 900, 92, COLORS.white),
      label(scene, 'DOR', 44).setPosition(-365, 0),
      track, this.fill, this.percent,
    ]);

    this.hint = label(scene, '', 40, '#ffffff');
    this.hintBox = scene.add.rectangle(0, 0, 100, 72, COLORS.ink).setRounded(36);
    this.bottom = scene.add.container(0, 0, [
      bar, scene.add.container(WORLD_WIDTH / 2, 1838, [this.hintBox, this.hint]),
    ]);
  }

  draw(state: MatchState, me: PlayerState, hint: string): void {
    this.teamA.set(`TEAM A  ${teamCuts(state, 'A')}`);
    this.teamB.set(`TEAM B  ${teamCuts(state, 'B')}`);
    const seconds = secondsLeft(state);
    this.clock.set(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);

    this.fill.width = Math.max(34, BAR_WIDTH * me.strength);
    this.fill.setRounded(17).setVisible(me.strength > 0)
      .setFillStyle(me.strength < 0.3 ? 0xe5383b : COLORS.orange);
    const percent = `${Math.ceil(me.strength * 100)}%`;
    if (this.percent.text !== percent) this.percent.setText(percent);

    if (this.hint.text !== hint) {
      this.hint.setText(hint);
      this.hintBox.setSize(this.hint.width + 60, 72).setRounded(36);
      // Shapes size from their top-left, so centre again after resizing.
      this.hintBox.setPosition(0, 0).setOrigin(0.5);
    }
    this.hintBox.setVisible(hint !== '');
  }
}
