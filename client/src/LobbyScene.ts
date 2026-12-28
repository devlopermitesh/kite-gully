import Phaser from 'phaser';
import { WORLD_WIDTH } from '@kite-gully/shared';
import type { RoomPlayer, Team } from '@kite-gully/shared';
import { EmoteBubbles, emotePad } from './emotes.ts';
import { session, SessionEvent } from './session.ts';
import { COLORS, TEAM_COLOR } from './theme.ts';
import { avatar, button, label, panel, Pill, title } from './ui.ts';
import { WorldScene } from './WorldScene.ts';

const CENTRE = WORLD_WIDTH / 2;
const TEAMS: readonly Team[] = ['A', 'B'];
const teamY = (team: Team) => 510 + TEAMS.indexOf(team) * 440;

/** Shows the code and who is here, and starts once both players are ready. */
export class LobbyScene extends WorldScene {
  private content!: Phaser.GameObjects.Container;

  constructor() {
    super('Lobby');
  }

  create(): void {
    this.buildWorld('rooftops-blur');
    this.addHeader('Lobby', () => {
      session.leave();
      this.scene.start('Home');
    });
    this.content = this.add.container();
    // Kept out of the refreshed part, so bubbles outlast a change in the room.
    const talk = this.add.container();
    this.world.add([this.content, talk]);
    talk.add(emotePad(this, 2, (emote) => session.emote(emote)).setPosition(CENTRE, 1290));
    new EmoteBubbles(this, talk, (id) => {
      const team = session.room?.players.find((p) => p.id === id)?.team ?? 'A';
      return { x: 690, y: teamY(team) - 98 };
    }).listen();

    const lost = () => this.scene.start('Home', { notice: 'That room has closed' });
    const play = () => this.scene.start('Match', { online: true });
    session.events.on(SessionEvent.Room, this.refresh, this);
    session.events.on(SessionEvent.Match, play);
    session.events.on(SessionEvent.Lost, lost);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      session.events.off(SessionEvent.Room, this.refresh, this);
      session.events.off(SessionEvent.Match, play);
      session.events.off(SessionEvent.Lost, lost);
    });

    // The match may have begun while this scene was loading.
    if (session.match) play();
    else if (!session.room) lost();
    else this.refresh();
  }

  private refresh(): void {
    const { room } = session;
    if (!room) return;
    this.content.removeAll(true);

    const copied = new Pill(this, 250, 100, COLORS.yellow, 'COPY');
    copied.onTap(() => {
      // Clipboard access needs HTTPS or the app; without it, say so.
      const done = navigator.clipboard?.writeText(room.code);
      if (!done) copied.set('READ IT');
      else done.then(() => copied.set('COPIED'), () => copied.set('READ IT'));
    });
    this.content.add([
      this.add.container(CENTRE, 170, panel(this, 916, 200, COLORS.white, 56)),
      label(this, 'ROOM CODE', 36).setOrigin(0, 0.5).setPosition(90, 120),
      title(this, `${room.code.slice(0, 3)} ${room.code.slice(3)}`, 92).setOrigin(0, 0.5)
        .setPosition(90, 200),
      copied.root.setPosition(790, 170),
    ]);

    TEAMS.forEach((team) => {
      const player = room.players.find((p) => p.team === team);
      this.addTeam(team, player);
    });
    const versus = new Pill(this, 150, 76, COLORS.yellow, 'VS');
    this.content.add(versus.root.setPosition(CENTRE, 730));

    const ready = room.players.find((p) => p.id === session.you)?.ready ?? false;
    const waiting = room.players.length < 2;
    const status = new Pill(this, 860, 76, COLORS.white,
      waiting ? 'Tell your friend the code' : ready ? 'Waiting for your friend...' : 'Tap ready to play');
    this.content.add([
      status.root.setPosition(CENTRE, 1610),
      button(this, 916, ready ? 'NOT READY' : 'READY', ready ? COLORS.navy : COLORS.orange,
        () => session.ready(!ready)).setPosition(CENTRE, 1780),
    ]);
  }

  private addTeam(team: Team, player: RoomPlayer | undefined): void {
    const y = teamY(team);
    const you = player?.id === session.you ? ' (you)' : '';
    const state = !player ? '' : !player.connected ? 'Away' : player.ready ? 'Ready' : 'Not ready';
    const name = label(this, player ? player.name + you : 'Waiting for friend...', 42)
      .setOrigin(0, 0.5).setPosition(player ? 225 : 125, y + 45);
    // Leave room for the state on the right.
    name.setScale(Math.min(1, 440 / name.width));
    this.content.add([
      this.add.container(CENTRE, y, panel(this, 916, 330, TEAM_COLOR[team], 56)),
      label(this, `TEAM ${team}`, 52).setOrigin(0, 0.5).setPosition(90, y - 95),
      this.add.rectangle(CENTRE, y + 45, 836, 150, player ? COLORS.white : COLORS.softBlue)
        .setRounded(56).setStrokeStyle(5, COLORS.ink),
      name,
      label(this, state, 38).setOrigin(1, 0.5).setPosition(875, y + 45),
    ]);
    if (player) this.content.add(avatar(this, player.flyer, 120).setPosition(155, y + 45));
  }
}
