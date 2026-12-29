import { WORLD_WIDTH } from '@kite-gully/shared';
import { COLORS } from './theme.ts';
import { icon, label, panel } from './ui.ts';
import { WorldScene } from './WorldScene.ts';

interface Page {
  heading: string;
  icon: string;
  lines: readonly string[];
}

// The privacy text is a draft for legal review. Keep it true to what the game does.
const PAGES = {
  safety: {
    heading: 'Safety Tips',
    icon: 'shield',
    lines: [
      'Only share your room code with friends you know in real life.',
      'Keep your real name, school, address and phone number to yourself.',
      'If anything online feels wrong, leave the room and tell a grown-up.',
      'Flying a real kite? Stay off open roofs and roads, and keep far away from power lines.',
      'Never use glass-coated or nylon manjha. It hurts people and birds.',
    ],
  },
  privacy: {
    heading: 'Privacy',
    icon: 'page',
    lines: [
      'We never ask for your real name, phone number, photo or email.',
      'Your nickname, flyer, kite and settings are saved on this phone.',
      'When you play with friends, your nickname, flyer, kite and moves go through our game server.',
      'The server forgets a room when everyone leaves. It keeps no player accounts.',
      'There are no ads, no purchases and no chat.',
      'Draft: a full privacy policy will be here before launch.',
    ],
  },
} satisfies Record<string, Page>;

/** A page of short notes, opened from Settings. */
export class InfoScene extends WorldScene {
  private page: Page = PAGES.safety;

  constructor() {
    super('Info');
  }

  init(data: { page: keyof typeof PAGES }): void {
    this.page = PAGES[data.page];
  }

  create(): void {
    this.buildWorld('rooftops-blur');
    this.addHeader(this.page.heading, () => this.scene.start('Settings'));

    const notes = this.page.lines.map((line) =>
      label(this, line, 42).setOrigin(0).setWordWrapWidth(690).setLineSpacing(6));
    const height = notes.reduce((sum, note) => sum + note.height + 46, 60);
    const top = 940 - height / 2;
    this.world.add(this.add.container(WORLD_WIDTH / 2, 940, panel(this, 916, height, COLORS.white, 56)));
    let y = top + 54;
    for (const note of notes) {
      this.world.add([
        this.add.circle(135, y + 28, 38, COLORS.yellow).setStrokeStyle(5, COLORS.ink),
        icon(this, this.page.icon, 46).setPosition(135, y + 28),
        note.setPosition(205, y),
      ]);
      y += note.height + 46;
    }
  }
}
