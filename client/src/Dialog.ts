import Phaser from 'phaser';
import { leader, teamCuts, WORLD_WIDTH } from '@kite-gully/shared';
import type { MatchState, Profile } from '@kite-gully/shared';
import { COLORS, TEAM_COLOR } from './theme.ts';
import { avatar, button, label, panel, Pill, title } from './ui.ts';

export interface Action {
  text: string;
  color: number;
  onTap: () => void;
}

/** Buttons stack upwards from the bottom of the world. */
function buttons(scene: Phaser.Scene, actions: Action[]): Phaser.GameObjects.Container[] {
  return actions.map(({ text, color, onTap }, i) =>
    button(scene, 916, text, color, onTap)
      .setPosition(WORLD_WIDTH / 2, 1790 + (i - actions.length + 1) * 175));
}

export function messageDialog(
  scene: Phaser.Scene, heading: string, lines: string[], actions: Action[],
): Phaser.GameObjects.Container {
  const height = 190 + lines.length * 64;
  return scene.add.container(0, 0, [
    scene.add.container(WORLD_WIDTH / 2, 800, [
      ...panel(scene, 916, height, COLORS.white, 56),
      title(scene, heading, 76).setY(-height / 2 + 85),
      ...lines.map((line, i) => label(scene, line, 42).setY(-height / 2 + 178 + i * 64)),
    ]),
    ...buttons(scene, actions),
  ]);
}

export function resultDialog(
  scene: Phaser.Scene, state: MatchState, profiles: Readonly<Record<string, Profile>>,
  actions: Action[],
): Phaser.GameObjects.Container {
  const winner = leader(state);
  const headline = title(scene, winner ? 'KAI PO CHE!' : 'WHAT A FIGHT!', 130, '#ffd02e')
    .setStroke('#232238', 18).setPosition(WORLD_WIDTH / 2, 190);
  const result = new Pill(
    scene, 460, 84, winner ? TEAM_COLOR[winner] : COLORS.yellow,
    winner ? `Team ${winner} Wins!` : "It's a draw!",
  );
  result.root.setPosition(WORLD_WIDTH / 2, 335);

  const score = scene.add.container(WORLD_WIDTH / 2, 560, [
    ...panel(scene, 916, 150, COLORS.white, 56),
    label(scene, 'VS', 40),
  ]);
  for (const [team, x] of [['A', -250], ['B', 250]] as const) {
    const side = new Pill(scene, 380, 106, TEAM_COLOR[team], `TEAM ${team}   ${teamCuts(state, team)}`);
    score.add(side.root.setPosition(x, -3));
  }

  const ranked = [...state.players].sort((a, b) => b.cuts - a.cuts);
  const height = ranked.length * 130 + 30;
  const rows = scene.add.container(WORLD_WIDTH / 2, 680 + height / 2, panel(scene, 916, height, COLORS.white, 56));
  ranked.forEach((player, i) => {
    const y = -height / 2 + 80 + i * 130;
    rows.add([
      avatar(scene, profiles[player.id]?.flyer ?? 0, 104, TEAM_COLOR[player.team])
        .setPosition(-380, y),
      label(scene, profiles[player.id]?.name ?? player.id, 48).setOrigin(0, 0.5)
        .setPosition(-305, y),
      label(scene, `${player.cuts} cut`, 44).setOrigin(1, 0.5).setPosition(410, y),
    ]);
  });
  return scene.add.container(0, 0, [headline, result.root, score, rows, ...buttons(scene, actions)]);
}
