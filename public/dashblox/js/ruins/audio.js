// Synthesized Combat Juice & Ruins Audio — bridged to shared core/audio.js master bus.
import * as coreAudio from '../core/audio.js';
const coreSfx = coreAudio.sfx;

export function haptic(ms = 12) {
  if (typeof coreAudio.haptic === 'function') return coreAudio.haptic(ms);
  try { navigator.vibrate?.(ms); } catch { /* haptics unsupported */ }
}

export const ruinsSfx = {
  get muted() { return coreSfx.muted; },
  set muted(val) { coreSfx.muted = val; },
  unlock() { coreSfx.unlock(); },
  toggleMute() { return coreSfx.toggleMute(); },
  setVolume(vol) { return coreSfx.setVolume(vol); },
  getVolume() { return coreSfx.getVolume(); },
  jump() { coreSfx.jump(); },
  land() { coreSfx.land(); },
  swing(pitch = 1) { coreSfx.swing(pitch); },
  hit(heavy = false) { coreSfx.hit(heavy); },
  parry() { coreSfx.parry(); },
  block() { coreSfx.block(); },
  dodge() { coreSfx.dodge(); },
  chargedSlam() { coreSfx.chargedSlam(); },
  ringOut() { coreSfx.ringOut(); },
  shard() { coreSfx.shard(); },
  forge() { coreSfx.forge(); },
  launch() { coreSfx.launch(); },
  relic() { coreSfx.relic(); },
  portal() { coreSfx.portal(); },
  hurt() { coreSfx.hurt(); },
  click() { coreSfx.click(); },
  coin(combo = 1) { coreSfx.coin(combo); },
  levelUp() { coreSfx.levelUp(); },
  reward() { coreSfx.reward(); },
};
