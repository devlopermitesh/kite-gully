import Phaser from 'phaser';
import { WORLD_WIDTH } from '@kite-gully/shared';
import type { MatchSize, RoomPlayer, Team } from '@kite-gully/shared';
import { EmoteBubbles, emotePad } from './emotes.ts';
import { session, SessionEvent } from './session.ts';
import { COLORS, TEAM_COLOR } from './theme.ts';
import { avatar, button, label, panel, Pill, title } from './ui.ts';
import { WorldScene } from './WorldScene.ts';

const CENTRE = WORLD_WIDTH / 2;
const TEAMS: readonly Team[] = ['A', 'B'];
const ROW = 132;

/** Where a team's panel starts, and where each seat's row is centred. */
const teamHeight = (size: MatchSize) => 112 + (size / 2) * ROW;
const teamTop = (team: Team, size: MatchSize) =>
  300 + TEAMS.indexOf(team) * (teamHeight(size) + 74);
const seatY = (seat: number, size: MatchSize) =>
  teamTop(TEAMS[seat % 2] ?? 'A', size) + 92 + (Math.floor(seat / 2) + 0.5) * ROW;

/** Shows the code and who is here, and starts once every seat is ready. */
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
    talk.add(emotePad(this, 2, (emote) => session.emote(emote)).setPosition(CENTRE, 1360));
    new EmoteBubbles(this, talk, (id) => {
      const seat = session.room?.players.find((p) => p.id === id)?.seat ?? 0;
      return { x: 690, y: seatY(seat, session.room?.size ?? 2) };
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

    const { size, players } = room;
    for (const team of TEAMS) {
      const height = teamHeight(size);
      const top = teamTop(team, size);
      const here = players.filter((p) => p.team === team).length;
      this.content.add([
        this.add.container(CENTRE, top + height / 2, panel(this, 916, height, TEAM_COLOR[team], 56)),
        label(this, `TEAM ${team}`, 48).setOrigin(0, 0.5).setPosition(90, top + 50),
        label(this, `${here} / ${size / 2}`, 38).setOrigin(1, 0.5).setPosition(910, top + 50),
      ]);
    }
    for (let seat = 0; seat < size; seat++) {
      this.addSeat(seat, size, players.find((p) => p.seat === seat));
    }
    const versus = new Pill(this, 150, 72, COLORS.yellow, 'VS');
    this.content.add(versus.root.setPosition(CENTRE, teamTop('B', size) - 34));

    const ready = players.find((p) => p.id === session.you)?.ready ?? false;
    const status = players.length < size
      ? size === 2 ? 'Tell your friend the code' : 'Share the code, or add bots'
      : ready ? 'Waiting for the others...' : 'Tap ready to play';
    this.content.add([
      new Pill(this, 860, 76, COLORS.white, status).root.setPosition(CENTRE, 1610),
      button(this, 916, ready ? 'NOT READY' : 'READY', ready ? COLORS.navy : COLORS.orange,
        () => session.ready(!ready)).setPosition(CENTRE, 1780),
    ]);
  }

  private addSeat(seat: number, size: MatchSize, player: RoomPlayer | undefined): void {
    const y = seatY(seat, size);
    const you = player?.id === session.you ? ' (you)' : '';
    const name = label(this, player ? player.name + you : 'Waiting...', 40)
      .setOrigin(0, 0.5).setPosition(player ? 205 : 120, y);
    // Leave room for the state on the right.
    name.setScale(Math.min(1, 450 / name.width));
    this.content.add([
      this.add.rectangle(CENTRE, y, 836, 116, player ? COLORS.white : COLORS.softBlue)
        .setRounded(56).setStrokeStyle(5, COLORS.ink),
      name,
    ]);
    if (player) this.content.add(avatar(this, player.flyer, 96).setPosition(145, y));

    if (player?.bot) {
      this.addAction('REMOVE', 215, 795, y, () => session.setBot(seat, false));
    } else if (player) {
      const state = !player.connected ? 'Away' : player.ready ? 'Ready' : 'Not ready';
      this.content.add(label(this, state, 38).setOrigin(1, 0.5).setPosition(880, y));
    } else if (size > 2) {
      this.addAction('SIT HERE', 230, 540, y, () => session.takeSeat(seat));
      this.addAction('ADD BOT', 230, 786, y, () => session.setBot(seat, true));
    }
  }

  private addAction(text: string, width: number, x: number, y: number, onTap: () => void): void {
    const pill = new Pill(this, width, 78, COLORS.yellow, text);
    pill.onTap(onTap);
    this.content.add(pill.root.setPosition(x, y));
  }
}
