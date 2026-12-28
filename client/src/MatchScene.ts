import Phaser from 'phaser';
import { crossing, isFlying, leader, WORLD_WIDTH } from '@kite-gully/shared';
import type { MatchEvent, Pech, PlayerState, Vec2 } from '@kite-gully/shared';
import { messageDialog, resultDialog } from './Dialog.ts';
import type { Action } from './Dialog.ts';
import { PracticeMatch } from './driver.ts';
import type { MatchDriver } from './driver.ts';
import { HoldInput } from './HoldInput.ts';
import { Hud } from './Hud.ts';
import { KiteView } from './KiteView.ts';
import { session, SessionEvent } from './session.ts';
import { Shouts, startMusic } from './sound.ts';
import { COLORS, TEAM_COLOR } from './theme.ts';
import { title } from './ui.ts';
import { WorldScene } from './WorldScene.ts';

/** Longest stretch of time simulated in one frame, in seconds. */
const MAX_FRAME = 0.25;

type Phase = 'ready' | 'playing' | 'paused' | 'over';

/** One match, offline against a bot or online against a friend. */
export class MatchScene extends WorldScene {
  private driver!: MatchDriver;
  private hold!: HoldInput;
  private hud!: Hud;
  private shouts!: Shouts;
  private spark!: Phaser.GameObjects.Container;
  private confetti!: Phaser.GameObjects.Particles.ParticleEmitter;
  private dialog: Phaser.GameObjects.Container | null = null;
  private views = new Map<string, KiteView>();
  private phase: Phase = 'ready';

  constructor() {
    super('Match');
  }

  init(data: { online?: boolean }): void {
    this.driver = (data.online && session.match) || new PracticeMatch();
    this.dialog = null;
  }

  create(): void {
    this.buildWorld('rooftops');
    const { me, names, state } = this.driver;
    // Our own kite goes last, so it is drawn on top.
    const players = [...state.players].sort((a, b) => Number(a.id === me) - Number(b.id === me));
    this.views = new Map(players.map(({ id, team }) => [id, new KiteView(this, this.world, {
      texture: id === me ? 'kite-sun' : 'kite-peacock', name: names[id] ?? id, color: TEAM_COLOR[team],
    })]));

    this.spark = this.add.container(0, 0, [
      this.add.star(0, 0, 7, 24, 58, COLORS.yellow).setStrokeStyle(6, COLORS.ink),
      title(this, 'PECH!', 64, '#ffd02e').setStroke('#232238', 12).setPosition(0, -95).setAngle(-6),
    ]).setVisible(false);
    this.makeConfetti();
    this.hud = new Hud(this, () => this.pause());
    this.world.add([this.spark, this.confetti, this.hud.bottom]);
    this.top.add(this.hud.top);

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

    if (this.driver.online) {
      this.play();
    } else {
      this.phase = 'ready';
      this.show(messageDialog(this, 'Practice', [
        'Hold to pull, release to loosen.',
        'Cross strings, then pull and rest',
        'in rhythm to cut your rival!',
      ], [{ text: "LET'S FLY", color: COLORS.orange, onTap: () => this.play() }]));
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
    const { me, names } = this.driver;
    switch (event.type) {
      case 'pech':
        this.shouts.play('dheel');
        break;
      case 'cut': {
        const won = event.by === me;
        this.shouts.play(won ? 'kai-po-che' : 'lapet');
        this.confetti.explode(won ? 40 : 14, event.point.x, event.point.y);
        this.shoutText(won ? 'KAI PO CHE!' : 'You got cut!', event.point);
        break;
      }
      case 'respawn':
        break;
      case 'end':
        this.finish(names);
        break;
    }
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
    const pech = state.pechs[0];
    this.spark.setVisible(pech !== undefined && this.phase !== 'over');
    if (pech) {
      // The star swells while your pull is biting.
      const bite = me.hold ? me.grip : 0;
      const point = this.crossingOf(pech, kites);
      this.spark.setPosition(point.x, point.y)
        .setScale(0.85 + bite * 0.45 + Math.sin(this.time.now / 60) * 0.05);
    }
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
      if (session.room?.players.some((p) => !p.connected)) return 'Your friend lost connection';
    }
    if (!isFlying(me)) return `New kite in ${Math.ceil(me.respawnIn)}...`;
    if (this.pechOf(me)) {
      if (me.hold) return me.grip > 0.25 ? 'Pulling!' : 'Let go!';
      return me.grip > 0.85 ? 'Pull now!' : 'Rest...';
    }
    return "Cross your rival's string";
  }

  private pechOf(player: PlayerState): Pech | undefined {
    return this.driver.state.pechs.find((p) => p.a === player.id || p.b === player.id);
  }

  private play(): void {
    this.show(null);
    this.phase = 'playing';
    startMusic(this);
  }

  private restart(): void {
    this.driver = new PracticeMatch();
    this.play();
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
      // The match carries on for the friend, so this is only a menu.
      this.show(messageDialog(this, 'Leave match?', ['Your friend is still flying!'], [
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

  private finish(names: Readonly<Record<string, string>>): void {
    this.phase = 'over';
    const { state, me, online } = this.driver;
    this.show(resultDialog(this, state, names, [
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

  private shoutText(text: string, point: Vec2): void {
    const shout = title(this, text, 110, '#ffd02e').setStroke('#232238', 16).setAngle(-5);
    // Keep the whole word on screen wherever the cut happened.
    const half = shout.width / 2 + 30;
    shout.setPosition(Phaser.Math.Clamp(point.x, half, WORLD_WIDTH - half), point.y).setScale(0.4);
    this.world.add(shout);
    this.tweens.chain({
      targets: shout,
      tweens: [
        { scale: 1, duration: 250, ease: 'Back.easeOut' },
        { y: '-=120', alpha: 0, delay: 900, duration: 400 },
      ],
      onComplete: () => shout.destroy(),
    });
  }

  private makeConfetti(): void {
    if (!this.textures.exists('confetti')) {
      const paper = this.make.graphics({}, false);
      paper.fillStyle(0xffffff).fillRect(0, 0, 18, 12).generateTexture('confetti', 18, 12);
      paper.destroy();
    }
    this.confetti = this.add.particles(0, 0, 'confetti', {
      emitting: false,
      lifespan: 1500,
      speed: { min: 180, max: 620 },
      gravityY: 500,
      rotate: { start: 0, end: 540 },
      alpha: { start: 1, end: 0 },
      tint: [COLORS.orange, COLORS.teal, COLORS.yellow, COLORS.white, 0xe5383b],
    });
  }
}
