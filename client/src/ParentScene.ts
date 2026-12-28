import type Phaser from 'phaser';
import { WORLD_WIDTH } from '@kite-gully/shared';
import { numberPad } from './numberPad.ts';
import type { PadKey } from './numberPad.ts';
import { save, update } from './save.ts';
import { session } from './session.ts';
import { COLORS } from './theme.ts';
import { button, icon, label, panel, Pill, title } from './ui.ts';
import { WorldScene } from './WorldScene.ts';

const CENTRE = WORLD_WIDTH / 2;
const TRIES = 3;
const between = (low: number, high: number) => low + Math.floor(Math.random() * (high - low + 1));

/**
 * Ask a Parent: online play stays off until a grown-up turns it on.
 *
 * The sum only keeps young children out. It is NOT verified parental consent,
 * which needs a real method and legal review before launch.
 */
export class ParentScene extends WorldScene {
  private next: 'Friends' | 'Settings' = 'Settings';
  private content!: Phaser.GameObjects.Container;
  private tries = TRIES;

  constructor() {
    super('Parent');
  }

  init(data: { next: 'Friends' | 'Settings' }): void {
    this.next = data.next;
    this.tries = TRIES;
  }

  create(): void {
    this.buildWorld('rooftops-blur');
    this.addHeader('Ask a Parent', () => this.leave());
    this.content = this.add.container();
    this.world.add(this.content);
    this.ask();
  }

  private leave(): void {
    this.scene.start(this.next === 'Friends' ? 'Home' : 'Settings');
  }

  private ask(): void {
    this.show('Grown-ups only', [
      'Playing with friends uses the internet.',
      'Please hand this phone to your parent',
      'or guardian so they can decide.',
    ]);
    this.content.add(button(this, 916, "I'M THE GROWN-UP", COLORS.orange, () => this.question(), {
      icon: 'family',
    }).setPosition(CENTRE, 1920));
  }

  private question(problem = ''): void {
    const a = between(12, 19);
    const b = between(6, 9);
    const answer = String(a * b);
    let typed = '';

    this.content.removeAll(true);
    const box = title(this, '', 84).setPosition(CENTRE, 560);
    const press = (key: PadKey) => {
      if (key === 'ENTER') check();
      else if (key === 'CLEAR') typed = '';
      else if (key === 'DELETE') typed = typed.slice(0, -1);
      else if (typed.length < 3) typed += key;
      // The answer may have moved us on already.
      if (box.active) box.setText(typed);
    };
    const check = () => {
      if (typed === '') return;
      if (typed === answer) this.controls();
      else if (--this.tries > 0) this.question('Not quite. Here is a new one');
      else this.scene.start('Home', { notice: 'Ask a grown-up to help you' });
    };
    this.content.add([
      this.add.container(CENTRE, 960, panel(this, 916, 1420, COLORS.white, 56)),
      label(this, problem || 'Answer this to continue', 42).setPosition(CENTRE, 325),
      title(this, `${a} x ${b} = ?`, 96).setPosition(CENTRE, 430),
      this.add.rectangle(CENTRE, 560, 360, 130, COLORS.softBlue).setRounded(40)
        .setStrokeStyle(5, COLORS.ink),
      box,
      numberPad(this, press).setPosition(CENTRE, 745),
      button(this, 836, 'CONTINUE', COLORS.orange, check).setPosition(CENTRE, 1540),
    ]);
  }

  private controls(): void {
    const allowed = save.onlineAllowed;
    this.show('Online play', [
      'Friends join with a private room code.',
      'There is no chat, only 4 set phrases.',
      'Nicknames are made by the game.',
      'No ads and nothing to buy.',
    ]);
    this.content.add([
      new Pill(this, 620, 84, allowed ? COLORS.teal : COLORS.yellow,
        `Online play is ${allowed ? 'ON' : 'OFF'}`).root.setPosition(CENTRE, 1130),
      button(this, 916, allowed ? 'TURN IT OFF' : 'KEEP IT OFF', COLORS.navy, () => this.decide(false))
        .setPosition(CENTRE, 1920),
      button(this, 916, allowed ? 'KEEP IT ON' : 'ALLOW ONLINE PLAY', COLORS.orange,
        () => this.decide(true), { icon: 'check' }).setPosition(CENTRE, 1745),
    ]);
  }

  private decide(allowed: boolean): void {
    update({ onlineAllowed: allowed });
    if (!allowed) session.leave();
    if (allowed && this.next === 'Friends') this.scene.start('Friends');
    else this.leave();
  }

  private show(heading: string, lines: readonly string[]): void {
    this.content.removeAll(true);
    const height = 330 + lines.length * 70;
    this.content.add(this.add.container(CENTRE, 740, [
      ...panel(this, 916, height, COLORS.white, 56),
      this.add.circle(0, -height / 2, 80, COLORS.yellow).setStrokeStyle(6, COLORS.ink),
      icon(this, 'family', 100).setY(-height / 2),
      title(this, heading, 80).setY(-height / 2 + 150),
      ...lines.map((line, i) => label(this, line, 42).setY(-height / 2 + 250 + i * 70)),
    ]));
  }
}
