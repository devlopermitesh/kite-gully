import type Phaser from 'phaser';
import {
  createKite, createMatch, isFlying, LEFT_SEAT, RIGHT_SEAT, SIM_DT, stepControl, stepMatch,
  WORLD_WIDTH,
} from '@kite-gully/shared';
import type { MatchState, PlayerState, Vec2 } from '@kite-gully/shared';
import { makeConfetti, makeSpark, shoutText, showSpark } from './effects.ts';
import { HoldInput } from './HoldInput.ts';
import { pechHint } from './Hud.ts';
import { KiteView } from './KiteView.ts';
import { getProfile, save, update } from './save.ts';
import { buzz, Shouts } from './sound.ts';
import { COLORS } from './theme.ts';
import { button, label, panel, Pill, title } from './ui.ts';
import { WorldScene } from './WorldScene.ts';

const CENTRE = WORLD_WIDTH / 2;
const MAX_FRAME = 0.1;
/** Where the kites hang in step 3, so the strings stay crossed. */
const DUEL = { mine: { x: 690, y: 520 }, rival: { x: 300, y: 560 } };
/** The practice rival is half worn already, and our string never gives way. */
const RIVAL_STRENGTH = 0.5;
const SAFE_STRENGTH = 0.4;

const STEPS = [
  { heading: 'Hold to PULL', line: 'Press and hold to zoom forward!' },
  { heading: 'Release to LOOSEN', line: 'Lift your finger to turn your kite!' },
  { heading: 'Cross strings to CUT', line: 'Pull, rest, then pull again!' },
] as const;

/** Three hands-on steps, using the real flying and pech rules. */
export class TutorialScene extends WorldScene {
  private step = 0;
  private done = false;
  private practised = 0;
  private owed = 0;
  private state!: MatchState;
  private hold!: HoldInput;
  private shouts!: Shouts;
  private mine!: KiteView;
  private rival!: KiteView;
  private spark!: Phaser.GameObjects.Container;
  private confetti!: Phaser.GameObjects.Particles.ParticleEmitter;
  private hand!: Phaser.GameObjects.Container;
  private hint!: Pill;
  private card!: Phaser.GameObjects.Container;
  private dots!: Phaser.GameObjects.Container;

  constructor() {
    super('Tutorial');
  }

  create(): void {
    this.buildWorld('rooftops');
    // Reached from Settings, back means back; the first time there is only Skip.
    if (save.tutorialDone) this.onBack = () => this.scene.start('Settings');

    const { kite } = getProfile();
    this.rival = new KiteView(this, this.world, {
      kite: kite === 'peacock' ? 'tiger' : 'peacock', name: 'Rival', color: COLORS.teal,
    });
    this.mine = new KiteView(this, this.world, { kite, name: 'You', color: COLORS.orange });
    this.spark = makeSpark(this);
    this.confetti = makeConfetti(this);
    this.hand = this.makeHand();
    this.hint = new Pill(this, 360, 80, COLORS.yellow);
    this.card = this.add.container();
    this.world.add([
      this.spark, this.confetti, this.hand, this.hint.root.setPosition(CENTRE, 1480), this.card,
    ]);

    this.dots = this.add.container(200, 90);
    const skip = new Pill(this, 180, 84, COLORS.white, 'SKIP');
    skip.onTap(() => this.finish());
    this.top.add([this.dots, skip.root.setPosition(870, 90)]);

    this.hold = new HoldInput(this);
    this.shouts = new Shouts(this);
    this.go(0);
  }

  private go(step: number): void {
    this.step = step;
    this.done = false;
    this.practised = 0;
    this.owed = 0;
    this.spark.setVisible(false);
    this.hint.root.setVisible(false);
    this.hand.setVisible(true);
    this.rival.hide();
    this.state = createMatch([
      { id: 'me', team: 'A', ...LEFT_SEAT }, { id: 'rival', team: 'B', ...RIGHT_SEAT },
    ]);
    this.setPlayer('me', { kite: createKite(500, 800, 0.35) });
    this.setPlayer('rival', { strength: RIVAL_STRENGTH });

    const { heading, line } = STEPS[step] ?? STEPS[0];
    const last = step === STEPS.length - 1;
    this.card.removeAll(true);
    this.card.add([
      this.add.container(CENTRE, 1690, [
        ...panel(this, 916, 240, COLORS.white, 56),
        title(this, heading, 72).setY(-42),
        label(this, line, 42).setY(48),
      ]),
      button(this, 916, last ? "LET'S FLY" : 'NEXT', COLORS.orange,
        () => (last ? this.finish() : this.go(step + 1)), { icon: last ? 'kite' : 'next' })
        .setPosition(CENTRE, 1920),
    ]);

    this.dots.removeAll(true);
    this.dots.add([
      ...panel(this, 310, 68, COLORS.white),
      ...STEPS.map((_, i) => // The current dot is 26 wider than the rest.
        this.add.rectangle(-116 + i * 38 + (i > step ? 26 : i === step ? 13 : 0), 0,
        i === step ? 50 : 24, 24, i < step ? COLORS.teal : i === step ? COLORS.orange : COLORS.white)
        .setRounded(12).setStrokeStyle(4, COLORS.ink)),
      label(this, `${step + 1} of ${STEPS.length}`, 36).setX(85),
    ]);
  }

  override update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, MAX_FRAME);
    this.owed += dt;
    while (this.owed >= SIM_DT) {
      this.owed -= SIM_DT;
      if (this.step === 2 && !this.done) this.duel();
      else this.fly();
    }
    this.draw(dt);
  }

  /** Steps 1 and 2, and the victory lap after step 3. */
  private fly(): void {
    const { hold } = this.hold;
    this.setPlayer('me', { hold, ...stepControl(this.player('me'), hold, 1) });
    if (this.done) return;
    // Step 1 wants pulling. Step 2 wants letting go, once the kite is up.
    if (hold === (this.step === 0)) this.practised += SIM_DT;
    if (this.practised > (this.step === 0 ? 0.8 : 1.6)) this.succeed('NICE!', this.player('me').kite);
  }

  /** The real pech rules, with both kites held in place. */
  private duel(): void {
    const sway = Math.sin(this.time.now / 500);
    this.setPlayer('me', { kite: createKite(DUEL.mine.x + sway * 14, DUEL.mine.y, 0.35) });
    this.setPlayer('rival', { kite: createKite(DUEL.rival.x + sway * 10, DUEL.rival.y, -0.35) });
    const { state, events } = stepMatch(this.state, {
      me: { hold: this.hold.hold }, rival: { hold: false },
    });
    this.state = state;
    this.setPlayer('me', { strength: Math.max(SAFE_STRENGTH, this.player('me').strength) });
    if (this.hold.hold) this.hand.setVisible(false);

    const cut = events.find((e) => e.type === 'cut');
    if (cut?.type === 'cut') {
      this.shouts.play('kai-po-che');
      this.succeed('KAI PO CHE!', cut.point);
    }
  }

  private succeed(word: string, point: Vec2): void {
    this.done = true;
    this.hand.setVisible(false);
    this.confetti.explode(40, point.x, point.y);
    shoutText(this, this.world, word, point);
    buzz(80);
  }

  private draw(dt: number): void {
    const me = this.player('me');
    this.mine.draw(me.kite, me.kite.heading, me.anchor, me.hold || this.step === 2, me.cuts, dt);
    this.mine.hideLabel();
    if (this.step !== 2) return;

    const rival = this.player('rival');
    if (isFlying(rival)) {
      this.rival.draw(rival.kite, rival.kite.heading, rival.anchor, true, 0, dt);
      this.rival.hideLabel();
    } else {
      this.rival.drawCut(rival.kite, rival.kite.heading, dt);
    }
    const pech = this.done ? undefined : this.state.pechs[0];
    this.spark.setVisible(pech !== undefined);
    this.hint.root.setVisible(pech !== undefined);
    if (pech) {
      showSpark(this.spark, pech.point, me.hold ? me.grip : 0, this.time.now);
      this.hint.set(pechHint(me));
    }
  }

  private player(id: 'me' | 'rival'): PlayerState {
    const player = this.state.players.find((p) => p.id === id);
    if (!player) throw new Error(`Unknown player ${id}`);
    return player;
  }

  private setPlayer(id: 'me' | 'rival', changes: Partial<PlayerState>): void {
    this.state = {
      ...this.state,
      players: this.state.players.map((p) => (p.id === id ? { ...p, ...changes } : p)),
    };
  }

  private finish(): void {
    const first = !save.tutorialDone;
    update({ tutorialDone: true });
    this.scene.start(first ? 'Home' : 'Settings');
  }

  /** A pointing hand that presses and lifts, to show what to do. */
  private makeHand(): Phaser.GameObjects.Container {
    const skin = 0xffc9a3;
    const ring = this.add.circle(0, 0, 70, COLORS.yellow, 0.45).setStrokeStyle(6, COLORS.white);
    const finger = this.add.container(0, 0, [
      this.add.rectangle(0, 122, 104, 110, skin).setRounded(40).setStrokeStyle(7, COLORS.ink),
      this.add.rectangle(-12, 50, 46, 130, skin).setRounded(23).setStrokeStyle(7, COLORS.ink),
      this.add.rectangle(-5, 116, 84, 76, skin).setRounded(26),
    ]);
    this.tweens.add({
      targets: finger, y: 60, duration: 650, hold: 350, yoyo: true, repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.tweens.add({
      targets: ring, scale: 0.6, alpha: 0.3, duration: 650, hold: 350, yoyo: true, repeat: -1,
      ease: 'Sine.easeInOut',
    });
    return this.add.container(560, 1180, [ring, finger]);
  }
}
