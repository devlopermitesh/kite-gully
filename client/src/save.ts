import { makeProfile, readProfile } from '@kite-gully/shared';
import type { Profile } from '@kite-gully/shared';

const KEY = 'kite-gully';

interface Save {
  /** Null until the player has chosen a flyer. */
  profile: Profile | null;
  tutorialDone: boolean;
  /** Set on the Ask a Parent screen. It is a simple gate, not verified consent. */
  onlineAllowed: boolean;
  music: boolean;
  sounds: boolean;
  vibration: boolean;
}

function read(): Save {
  let saved: Record<string, unknown> = {};
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (typeof value === 'object' && value !== null) saved = value as Record<string, unknown>;
  } catch {
    // Damaged or blocked storage: start fresh.
  }
  return {
    profile: readProfile(saved.profile),
    tutorialDone: saved.tutorialDone === true,
    onlineAllowed: saved.onlineAllowed === true,
    music: saved.music !== false,
    sounds: saved.sounds !== false,
    vibration: saved.vibration !== false,
  };
}

/** Choices kept on this phone. Change them with `update`. */
export const save: Readonly<Save> = read();

export function update(changes: Partial<Save>): void {
  Object.assign(save, changes);
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Storage is full or blocked; the choice still lasts until the app closes.
  }
}

export function getProfile(): Profile {
  if (!save.profile) update({ profile: makeProfile() });
  return save.profile as Profile;
}
