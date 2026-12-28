import Phaser from 'phaser';
import { crossing, isFlying, leader, WORLD_WIDTH } from '@kite-gully/shared';
import type { MatchEvent, MatchSize, Pech, PlayerState, Vec2 } from '@kite-gully/shared';
import { messageDialog, resultDialog } from './Dialog.ts';
import type { Action } from './Dialog.ts';
import { PracticeMatch } from './driver.ts';
import type { MatchDriver } from './driver.ts';
import { EmoteBubbles, emotePad } from './emotes.ts';
import { makeConfetti, makeSpark, shoutText, showSpark } from './effects.ts';
import { HoldInput } from './HoldInput.ts';
import { Hud, pechHint } from './Hud.ts';
import { KiteView } from './KiteView.ts';
import { getProfile } from './save.ts';
import { session, SessionEvent } from './session.ts';
import { buzz, Shouts, startMusic } from './sound.ts';
import { COLORS, TEAM_COLOR } from './theme.ts';
import { iconButton } from './ui.ts';
import { WorldScene } from './WorldScene.ts';

/** Longest stretch of time simulated in one frame, in seconds. */
const MAX_FRAME = 0.25;

type Phase = 'ready' | 'playing' | 'paused' | 'over';

/** Two against two can tangle four pairs of strings at once. */
const MAX_PECHS = 4;

/** One match, offline against bots or online with friends. */
export class MatchScene extends WorldScene {
  private driver!: MatchDriver;
  private hold!: HoldInput;
  private hud!: Hud;
  private shouts!: Shouts;
  private sparks: Phaser.GameObjects.Container[] = [];
  private confetti!: Phaser.GameObjects.Particles.ParticleEmitter;
  private dialog: Phaser.GameObjects.Container | null = null;
  private views = new Map<string, KiteView>();
  private phase: Phase = 'ready';
  /** Players in a practice match. */
  private size: MatchSize = 2;
  private skipIntro = false;

  constructor() {
    super('Match');
  }

  init(data: { online?: boolean; practice?: MatchSize }): void {
    this.size = data.practice ?? 2;
    this.skipIntro = data.practice !== undefined;
    this.driver = (data.online && session.match) || new PracticeMatch(getProfile(), this.size);
    this.dialog = null;
  }

  create(): void {
    this.buildWorld('rooftops');
    this.onBack = () => this.stepBack();
    const { me, profiles, state } = this.driver;
    // Our own kite goes last, so it is drawn on top.
    const players = [...state.players].sort((a, b) => Number(a.id === me) - Number(b.id === me));
    const team = players.at(-1)?.team;
    this.views = new Map(players.map((player) => [player.id, new KiteView(this, this.world, {
      kite: profiles[player.id]?.kite ?? 'sun',
      name: profiles[player.id]?.name ?? player.id,
      color: TEAM_COLOR[player.team],
      faint: player.team === team && player.id !== me,
    })]));

    this.sparks = Array.from({ length: MAX_PECHS }, () => makeSpark(this));
    this.confetti = makeConfetti(this);
    this.hud = new Hud(this, () => this.pause());
    this.world.add([...this.sparks, this.confetti, this.hud.bottom]);
    this.top.add(this.hud.top);

    if (this.driver.online) this.addEmotes();

    this.hold = new HoldInput(this);
    this.shouts = new Shouts(this);

    this.game.events.on(Phaser.Core.Events.HIDDEN, this.hide, this);
    session.events.on(SessionEvent.Match, this.resumeOnline, this);
    session.events.on(SessionEvent.Lost, this.lose, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.HIDDEN, this.hide, this);
      session.events.off(SessionEvent.Match, this.resumeOnline, this);
      session.events.off(SessionEvent.Lost, this.lose, this);
    });

    if (this.driver.online || this.skipIntro) {
      this.play();
    } else {
      this.phase = 'ready';
      this.show(messageDialog(this, 'Practice', [
        'Hold to pull, release to loosen.',
        'Cross strings, then pull and rest',
        'in rhythm to cut your rival!',
      ], [
        { text: '1 VS 1', color: COLORS.orange, onTap: () => this.play() },
        {
          text: '2 VS 2',
          color: COLORS.teal,
          onTap: () => this.scene.start('Match', { practice: 4 }),
        },
      ]));
    }
  }

  override update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, MAX_FRAME);
    if (this.phase === 'playing') {
      for (const event of this.driver.advance(dt, this.hold.hold)) this.react(event);
      // We came back after the match had finished without us.
      if (this.driver.online && this.phase === 'playing' && session.room?.phase === 'lobby') {
        this.scene.start('Lobby');
        return;
      }
    }
    // Kites hang still in a pause; after the end, cut kites finish drifting.
    this.draw(this.phase === 'paused' ? 0 : dt);
  }

  private react(event: MatchEvent): void {
    const { me } = this.driver;
    switch (event.type) {
      case 'pech':
        if (event.a !== me && event.b !== me) break;
        this.shouts.play('dheel');
        buzz(40);
        break;
      case 'cut': {
        const won = event.by === me;
        const lost = event.victim === me;
        this.shouts.play(this.sameTeam(event.by, me) ? 'kai-po-che' : 'lapet');
        this.confetti.explode(won ? 40 : 14, event.point.x, event.point.y);
        // Cuts between the others are cheered, but not across our screen.
        if (!won && !lost) break;
        buzz(won ? 120 : 300);
        shoutText(this, this.world, won ? 'KAI PO CHE!' : 'You got cut!', event.point);
        break;
      }
      case 'respawn':
        break;
      case 'end':
        this.finish();
        break;
    }
  }

  private sameTeam(a: string, b: string): boolean {
    const team = (id: string) => this.driver.state.players.find((p) => p.id === id)?.team;
    return team(a) === team(b);
  }

  private draw(dt: number): void {
    const { state, me: myId } = this.driver;
    const kites = new Map<string, Vec2>();
    for (const player of state.players) {
      const pose = this.driver.pose(player.id);
      kites.set(player.id, pose);
      const view = this.views.get(player.id);
      if (isFlying(player)) {
        const taut = player.hold || this.pechOf(player) !== undefined;
        view?.draw(pose, pose.heading, player.anchor, taut, player.cuts, dt);
      } else {
        view?.drawCut(pose, pose.heading, dt);
      }
    }
    if (this.dialog) this.views.forEach((view) => view.hideLabel());

    const me = state.players.find((p) => p.id === myId);
    if (!me) return;
    this.sparks.forEach((spark, i) => {
      const pech = this.phase === 'over' ? undefined : state.pechs[i];
      spark.setVisible(pech !== undefined);
      if (!pech) return;
      // Our star swells while our pull is biting; other people's stay small.
      const mine = pech.a === myId || pech.b === myId;
      const bite = mine && me.hold ? me.grip : 0;
      showSpark(spark, this.crossingOf(pech, kites), bite, this.time.now, mine ? 1 : 0.55);
    });
    this.hud.draw(state, me, this.hint(me));
  }

  /** Where the strings cross as drawn, which online differs from the server's. */
  private crossingOf(pech: Pech, kites: ReadonlyMap<string, Vec2>): Vec2 {
    const { players } = this.driver.state;
    const a = players.find((p) => p.id === pech.a);
    const b = players.find((p) => p.id === pech.b);
    const kiteA = kites.get(pech.a);
    const kiteB = kites.get(pech.b);
    if (!a || !b || !kiteA || !kiteB) return pech.point;
    return crossing(a.anchor, kiteA, b.anchor, kiteB) ?? pech.point;
  }

  private hint(me: PlayerState): string {
    if (this.phase !== 'playing') return '';
    if (this.driver.online) {
      if (!session.connected) return 'Reconnecting...';
      if (session.room?.players.some((p) => !p.connected)) return 'A friend lost connection';
    }
    if (!isFlying(me)) return `New kite in ${Math.ceil(me.respawnIn)}...`;
    if (this.pechOf(me)) return pechHint(me);
    return "Cross a rival's string";
  }

  private pechOf(player: PlayerState): Pech | undefined {
    return this.driver.state.pechs.find((p) => p.a === player.id || p.b === player.id);
  }

  private play(): void {
    this.show(null);
    this.phase = 'playing';
    startMusic(this);
  }

  /** Android's back button: opens the menu, or closes it again. */
  private stepBack(): void {
    if (this.phase === 'paused') this.play();
    else if (this.phase !== 'playing') this.goHome();
    else if (this.dialog) this.show(null);
    else this.pause();
  }

  private addEmotes(): void {
    const pad = emotePad(this, 1, (emote) => {
      session.emote(emote);
      pad.setVisible(false);
    }).setPosition(735, 330).setVisible(false);
    // Our team's bubbles go on the left and the rivals' on the right.
    const bubbles = new EmoteBubbles(this, this.hud.top, (id) => {
      const { me, state } = this.driver;
      const ours = this.sameTeam(id, me);
      const row = ours
        ? Number(id !== me)
        : state.players.filter((p) => !this.sameTeam(p.id, me)).findIndex((p) => p.id === id);
      return { x: ours ? 260 : 600, y: 215 + row * 100 };
    });
    this.hud.top.add([
      iconButton(this, 'smile', () => pad.setVisible(!pad.visible)).setPosition(912, 210), pad,
    ]);
    bubbles.listen();
  }

  private restart(): void {
    // The bots may bring other kites, so build the scene afresh.
    this.scene.start('Match', { practice: this.size });
  }

  private goHome(): void {
    if (this.driver.online) session.leave();
    this.scene.start('Home');
  }

  /** The app went into the background. */
  private hide(): void {
    this.driver.release();
    if (!this.driver.online) this.pause();
  }

  private pause(): void {
    if (this.phase !== 'playing') return;
    const home: Action = { text: 'HOME', color: COLORS.navy, onTap: () => this.goHome() };
    if (this.driver.online) {
      // The match carries on for the others, so this is only a menu.
      this.show(messageDialog(this, 'Leave match?', ['The others are still flying!'], [
        { text: 'KEEP FLYING', color: COLORS.orange, onTap: () => this.show(null) }, home,
      ]));
      return;
    }
    this.phase = 'paused';
    this.show(messageDialog(this, 'Paused', ['Your kite is waiting.'], [
      { text: 'RESUME', color: COLORS.orange, onTap: () => this.play() },
      { text: 'RESTART', color: COLORS.teal, onTap: () => this.restart() },
      home,
    ]));
  }

  private finish(): void {
    this.phase = 'over';
    const { state, me, online, profiles } = this.driver;
    this.show(resultDialog(this, state, profiles, [
      {
        text: 'REMATCH',
        color: COLORS.orange,
        onTap: () => (online ? this.scene.start('Lobby') : this.restart()),
      },
      { text: 'HOME', color: COLORS.navy, onTap: () => this.goHome() },
    ]));
    const won = leader(state) === state.players.find((p) => p.id === me)?.team;
    if (won) this.confetti.explode(90, WORLD_WIDTH / 2, 250);
  }

  /** We dropped out and got our kite back. */
  private resumeOnline(): void {
    if (!session.match) return;
    if (this.phase === 'over') {
      // A new round began while the result was still open.
      this.scene.start('Match', { online: true });
      return;
    }
    this.driver = session.match;
    this.show(null);
  }

  private lose(): void {
    if (this.driver.online) this.scene.start('Home', { notice: 'Lost the connection to your room' });
  }

  private show(dialog: Phaser.GameObjects.Container | null): void {
    this.dialog?.destroy();
    this.dialog = dialog;
    if (dialog) this.world.add(dialog);
    this.hud.top.setVisible(dialog === null);
    this.hud.bottom.setVisible(dialog === null);
  }
}
