import lapetUrl from '../../assets/audio/AyeLapet.mp3';
import dheelUrl from '../../assets/audio/dhildedhil.mp3';
import musicUrl from '../../assets/audio/gamebackgroundaudio.mp3';
import kaiPoCheUrl from '../../assets/audio/kaipocheaudio.mp3';
import type Phaser from 'phaser';
import { save } from './save.ts';

export type Shout = 'lapet' | 'dheel' | 'kai-po-che';

export function loadSounds(scene: Phaser.Scene): void {
  scene.load.audio('music', musicUrl);
  scene.load.audio('lapet', lapetUrl);
  scene.load.audio('dheel', dheelUrl);
  scene.load.audio('kai-po-che', kaiPoCheUrl);
}

/** The Sound Manager outlives scenes, so reuse the track if it exists. */
export function startMusic(scene: Phaser.Scene): void {
  if (!save.music) return;
  const music = scene.sound.get('music') ?? scene.sound.add('music', { loop: true, volume: 0.3 });
  if (!music.isPlaying) music.play();
}

export function stopMusic(scene: Phaser.Scene): void {
  scene.sound.get('music')?.stop();
}

/** Shakes the phone, where it can. */
export function buzz(milliseconds: number): void {
  if (save.vibration) navigator.vibrate?.(milliseconds);
}

export class Shouts {
  private readonly scene: Phaser.Scene;
  private quietUntil = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  /** Cuts always sound; the pech shout waits its turn so it can't nag. */
  play(shout: Shout): void {
    const now = this.scene.time.now;
    if (shout === 'dheel' && now < this.quietUntil) return;
    this.quietUntil = now + 6000;
    if (save.sounds) this.scene.sound.play(shout, { volume: 0.9 });
  }
}
