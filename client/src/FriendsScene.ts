import Phaser from 'phaser';
import { NET, WORLD_WIDTH } from '@kite-gully/shared';
import { session } from './session.ts';
import type { JoinProblem } from './session.ts';
import { COLORS, TITLE_FONT } from './theme.ts';
import { button, label, panel, Pill, title } from './ui.ts';
import { WorldScene } from './WorldScene.ts';

const PROBLEMS: Record<JoinProblem, string> = {
  'not-found': 'No room has that code',
  full: 'That room is full',
  playing: 'That match has already started',
  'slow-down': 'Too many tries. Wait a minute',
  busy: 'The server is busy. Try again soon',
  'bad-request': 'Something went wrong. Try again',
  offline: "Can't reach the server",
};
const SAFETY_TIP = 'Share your code only with friends you know';
const CENTRE = WORLD_WIDTH / 2;

/** Create a room, or type a friend's code on the number pad. */
export class FriendsScene extends WorldScene {
  private code = '';
  private busy = false;
  private digits: Phaser.GameObjects.Text[] = [];
  private message!: Pill;

  constructor() {
    super('Friends');
  }

  create(): void {
    this.code = '';
    this.busy = false;
    this.buildWorld('rooftops-blur');
    this.addHeader('Play With Friends', () => {
      session.leave();
      this.scene.start('Home');
    });

    this.world.add([
      this.add.container(CENTRE, 260, panel(this, 916, 370, COLORS.white, 56)),
      title(this, 'CREATE ROOM', 62).setPosition(CENTRE, 145),
      label(this, 'Make a room and share the code', 40).setPosition(CENTRE, 222),
      button(this, 836, 'CREATE', COLORS.orange, () => this.go(() => session.create()))
        .setPosition(CENTRE, 345),
      this.add.container(CENTRE, 1120, panel(this, 916, 1190, COLORS.white, 56)),
      title(this, 'JOIN ROOM', 62).setPosition(CENTRE, 590),
      button(this, 836, 'JOIN', COLORS.teal, () => this.join()).setPosition(CENTRE, 1605),
    ]);

    this.digits = Array.from({ length: NET.codeLength }, (_, i) => {
      const x = CENTRE + (i - (NET.codeLength - 1) / 2) * 140;
      const digit = this.add.text(x, 725, '', {
        fontFamily: TITLE_FONT, fontSize: 72, color: '#171a2e',
      }).setOrigin(0.5);
      this.world.add([
        this.add.rectangle(x, 725, 122, 136, COLORS.softBlue).setRounded(36)
          .setStrokeStyle(5, COLORS.ink),
        digit,
      ]);
      return digit;
    });

    ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLEAR', '0', 'DELETE'].forEach((key, i) => {
      this.world.add(
        button(this, 262, key, COLORS.softBlue, () => this.press(key), 130, key.length > 1 ? 44 : 64)
          .setPosition(CENTRE + ((i % 3) - 1) * 287, 890 + Math.floor(i / 3) * 172),
      );
    });

    this.message = new Pill(this, 900, 76, COLORS.white, SAFETY_TIP);
    this.world.add(this.message.root.setPosition(CENTRE, 1800));

    const type = (event: KeyboardEvent) => {
      if (/^\d$/.test(event.key)) this.press(event.key);
      else if (event.key === 'Backspace') this.press('DELETE');
      else if (event.key === 'Enter') this.join();
    };
    this.input.keyboard?.on(Phaser.Input.Keyboard.Events.ANY_KEY_DOWN, type);
  }

  private press(key: string): void {
    if (this.busy) return;
    if (key === 'CLEAR') this.code = '';
    else if (key === 'DELETE') this.code = this.code.slice(0, -1);
    else if (this.code.length < NET.codeLength) this.code += key;
    this.digits.forEach((digit, i) => digit.setText(this.code[i] ?? ''));
    this.message.set(SAFETY_TIP);
  }

  private join(): void {
    if (this.code.length < NET.codeLength) this.message.set('Enter all 6 numbers');
    else void this.go(() => session.joinRoom(this.code));
  }

  private async go(ask: () => Promise<JoinProblem | null>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.message.set('Connecting...');
    const problem = await ask();
    // The player may have gone back while we waited.
    if (!this.scene.isActive()) return;
    this.busy = false;
    if (problem) this.message.set(PROBLEMS[problem]);
    else this.scene.start('Lobby');
  }
}
