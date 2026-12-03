// WebAudio synthesized sound effects — bridged to shared core/audio.js master bus.
import { sfx as coreSfx, haptic } from '../core/audio.js';

export { haptic };

export const sfx = {
  get muted() { return coreSfx.muted; },
  set muted(val) { coreSfx.muted = val; },
  unlock() { coreSfx.unlock(); },
  toggleMute() { return coreSfx.toggleMute(); },
  setVolume(vol) { return coreSfx.setVolume(vol); },
  getVolume() { return coreSfx.getVolume(); },
  jump() { coreSfx.jump(); },
  land() { coreSfx.land(); },
  coin(combo = 1) { coreSfx.coin(combo); },
  checkpoint() { coreSfx.checkpoint(); },
  oof() { coreSfx.oof(); },
  place() { coreSfx.place(); },
  del() { coreSfx.del(); },
  click() { coreSfx.click(); },
  win() { coreSfx.win(); },
  levelUp() { coreSfx.levelUp(); },
  reward() { coreSfx.reward(); },
  hover() { coreSfx.hover(); },
  error() { coreSfx.error(); },
};
