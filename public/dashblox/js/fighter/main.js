// Street Kings: Pixel Brawl — original retro 2D pixel fighting game for DashBlox.
// All fighters, names, designs and move names are original to this project.
import { requireSession, addCoins, awardXp, recordWorldPlayed, checkAutoBadges, getFighterUnlocks, saveFighterUnlocks } from '../auth.js';
import { submitLeaderboardScore } from '../supabase.js';
import { getVolume, isMuted, setMuted, toggleMute } from '../core/audio.js';
import { isTouchDevice, createTouchPad, createActionButtons } from '../core/touch.js';
import { createMultiplayer } from '../core/multiplayer.js';

const session = requireSession();
if (!session) throw new Error('Session required');
recordWorldPlayed(session.username, 'streetkings', 'Street Kings', 'fighter.html');

const canvas = document.getElementById('sk-canvas');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;
const VW = 384, VH = 216, FLOOR = 196;
const $ = (id) => document.getElementById(id);

// ───────────────────────── Pixel font (3x5) ─────────────────────────
const FONT = {
  A:'010101111101101',B:'110101110101110',C:'011100100100011',D:'110101101101110',E:'111100110100111',
  F:'111100110100100',G:'011100101101011',H:'101101111101101',I:'111010010010111',J:'001001001101010',
  K:'101101110101101',L:'100100100100111',M:'101111111101101',N:'110101101101101',O:'010101101101010',
  P:'110101110100100',Q:'010101101110011',R:'110101110101101',S:'011100010001110',T:'111010010010010',
  U:'101101101101111',V:'101101101101010',W:'101101111111101',X:'101101010101101',Y:'101101010010010',
  Z:'111001010100111','0':'111101101101111','1':'010110010010111','2':'110001010100111','3':'110001010001110',
  '4':'101101111001001','5':'111100110001110','6':'011100111101111','7':'111001010010010','8':'111101111101111',
  '9':'111101111001110','!':'010010010000010','.':'000000000000010',':':'000010000010000','-':'000000111000000',
  '+':'000010111010000',"'":'010010000000000','?':'110001010000010','/':'001001010100100',' ':'000000000000000',
};
function textW(str, s) { return str.length * 4 * s - s; }
function drawText(str, x, y, s = 1, color = '#fff', align = 'left', shadow = '#000') {
  str = String(str).toUpperCase();
  let sx = align === 'center' ? x - textW(str, s) / 2 : align === 'right' ? x - textW(str, s) : x;
  sx = Math.round(sx); y = Math.round(y);
  const pass = (ox, oy, col) => {
    ctx.fillStyle = col;
    for (let i = 0; i < str.length; i++) {
      const g = FONT[str[i]] || FONT['?'];
      for (let p = 0; p < 15; p++) if (g[p] === '1') ctx.fillRect(sx + i * 4 * s + (p % 3) * s + ox, y + Math.floor(p / 3) * s + oy, s, s);
    }
  };
  if (shadow) pass(s, s, shadow);
  pass(0, 0, color);
}

// ───────────────────────── Audio (tiny synth) ─────────────────────────
const audio = { ctx: null, muted: isMuted(), music: null };
function ac() { if (!audio.ctx) { try { audio.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } } return audio.ctx; }
function tone(freq, dur, type = 'square', vol = 0.06, slide = null, delay = 0) {
  if (isMuted()) return;
  const master = getVolume();
  if (master <= 0) return;
  const a = ac(); if (!a) return;
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(Math.max(0.0001, vol * master), t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.1, freq = 1500) {
  if (isMuted()) return;
  const master = getVolume();
  if (master <= 0) return;
  const a = ac(); if (!a) return;
  const b = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = b; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol * master;
  s.connect(f).connect(g).connect(a.destination); s.start();
}
const sfx = {
  whoosh: () => noise(0.08, 0.05, 2500),
  hit: (d) => { noise(0.12, 0.16, d > 70 ? 900 : 1800); tone(d > 70 ? 90 : 140, 0.12, 'square', 0.08, 50); },
  block: () => { tone(900, 0.05, 'square', 0.05); noise(0.05, 0.06, 4000); },
  special: () => tone(300, 0.25, 'sawtooth', 0.05, 900),
  super: () => { tone(200, 0.6, 'sawtooth', 0.07, 1200); tone(400, 0.6, 'square', 0.04, 1600, 0.05); },
  ko: () => { tone(400, 0.9, 'sawtooth', 0.08, 60); noise(0.5, 0.15, 700); },
  jump: () => tone(220, 0.08, 'square', 0.03, 440),
  select: () => tone(660, 0.07, 'square', 0.05, 990),
  announce: (txt) => {
    if (isMuted() || !('speechSynthesis' in window)) return;
    const master = getVolume();
    if (master <= 0) return;
    try { const u = new SpeechSynthesisUtterance(txt); u.rate = 0.9; u.pitch = 0.6; u.volume = Math.max(0, Math.min(1, 0.8 * master)); speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { /* ignore */ }
  },
};
// Original chiptune loop
const SONG = { bass: [45,45,57,45,43,43,55,43,41,41,53,41,43,43,55,47], lead: [69,0,72,74,0,72,69,0,67,0,69,72,0,74,76,0] };
function startMusic() {
  stopMusic(); if (isMuted()) return; const a = ac(); if (!a) return;
  let step = 0; const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  audio.music = setInterval(() => {
    if (isMuted() || paused) return;
    const b = SONG.bass[step % 16]; tone(mtof(b), 0.12, 'triangle', 0.05);
    if (step % 32 >= 16) { const l = SONG.lead[step % 16]; if (l) tone(mtof(l), 0.1, 'square', 0.02); }
    step++;
  }, 125);
}
function stopMusic() { if (audio.music) clearInterval(audio.music); audio.music = null; }

// ───────────────────────── Roster (original characters) ─────────────────────────
// Special slots: [0] = ↓↘→+P or Special, [1] = →↓↘+P or →+Special, [2] = ↓↙←+K or ↓+Special
const ROSTER = [
  { id: 'blaze', name: 'BLAZE', title: 'Firefighter brawler', stage: 0, size: 1, hp: 1000, walk: 1.5, jumpV: 6.6, jumpX: 2.1, grav: 0.36, power: 1, fx: '#fb923c',
    look: { skin: '#e8b48a', hair: '#3b2314', hairStyle: 'short', top: '#ea580c', sleeve: '#ea580c', pants: '#1f2937', shoes: '#111', hands: '#facc15', belt: '#fde047', acc: 'helmet', acc2: '#dc2626' },
    specials: [
      { name: 'EMBER SHOT', type: 'proj', startup: 12, recovery: 26, speed: 3.2, dmg: 80, w: 14, h: 10, y: 40, shape: 'flame', color: '#fb923c' },
      { name: 'FLARE RISE', type: 'rise', startup: 3, vy: 6.6, vx: 1.2, inv: 8, hits: 2, dmg: 60, recovery: 20, color: '#fb923c' },
      { name: 'BACKDRAFT SPIN', type: 'spin', startup: 6, dur: 34, speed: 2.4, hits: 3, dmg: 35, lift: 14, recovery: 14 },
      { name: 'AXE CHOP', type: 'dash', startup: 7, dur: 22, speed: 2.4, leap: 30, dmg: 90, level: 'overhead', pose: 'leap', recovery: 14, trail: true },
    ],
    super: { name: 'INFERNO HOSE', type: 'beam', startup: 12, dur: 50, interval: 5, hits: 10, dmg: 30, color: '#f97316', core: '#fef08a' } },
  { id: 'volta', name: 'VOLTA', title: 'Electro DJ', stage: 3, size: 0.96, hp: 950, walk: 1.6, jumpV: 6.6, jumpX: 2.2, grav: 0.36, power: 0.95, fx: '#22d3ee',
    look: { skin: '#c68a5e', hair: '#ec4899', hairStyle: 'mohawk', top: '#7c3aed', sleeve: '#7c3aed', pants: '#0f172a', shoes: '#22d3ee', hands: '#c68a5e', belt: '#22d3ee', acc: 'headphones', acc2: '#22d3ee' },
    specials: [
      { name: 'BASS DROP', type: 'proj', startup: 14, recovery: 24, speed: 2.6, dmg: 70, w: 10, h: 18, y: 9, shape: 'wave', color: '#22d3ee', level: 'low' },
      { name: 'STATIC FIELD', type: 'aura', startup: 5, dur: 36, interval: 9, hits: 4, dmg: 26, radius: 32, recovery: 14, color: '#67e8f9' },
      { name: 'RECORD SCRATCH', type: 'teleport', recovery: 10 },
      { name: 'FEEDBACK FAN', type: 'fan', startup: 12, recovery: 24, speed: 3, dmg: 40, w: 8, h: 8, y: 44, shape: 'spark', color: '#a855f7' },
    ],
    super: { name: 'DROP THE BEAT', type: 'beam', startup: 12, dur: 46, interval: 5, hits: 9, dmg: 32, color: '#a855f7', core: '#67e8f9' } },
  { id: 'granite', name: 'GRANITE', title: 'Stonemason grappler', stage: 2, size: 1.22, hp: 1200, walk: 1.1, jumpV: 6.2, jumpX: 1.8, grav: 0.38, power: 1.2, fx: '#d6d3d1',
    look: { skin: '#d9a07a', hair: '#57534e', hairStyle: 'bald', beard: '#78350f', top: '#78716c', sleeve: null, pants: '#365314', shoes: '#422006', hands: '#a8a29e', belt: '#a16207', acc: 'bandana', acc2: '#b45309' },
    specials: [
      { name: 'QUARRY CRUSH', type: 'grab', startup: 5, range: 34, dmg: 190, hold: 36, style: 'slam', whiff: 28 },
      { name: 'BOULDER TOSS', type: 'proj', startup: 16, recovery: 26, speed: 2.4, vy: -3.6, grav: 0.13, dmg: 110, w: 14, h: 14, y: 50, shape: 'rock', color: '#a8a29e' },
      { name: 'GROUND POUND', type: 'slam', startup: 16, range: 70, dmg: 100, recovery: 22 },
      { name: 'SHOULDER RAM', type: 'dash', startup: 10, dur: 22, speed: 3.6, dmg: 110, level: 'mid', pose: 'armor', armor: true, recovery: 20, trail: true },
    ],
    super: { name: 'LANDSLIDE', type: 'grab', startup: 6, range: 40, dmg: 400, hold: 70, style: 'multi', whiff: 34 } },
  { id: 'skye', name: 'SKYE', title: 'Parkour courier', stage: 1, size: 0.92, hp: 900, walk: 1.9, jumpV: 7, jumpX: 2.5, grav: 0.38, power: 0.9, fx: '#2dd4bf',
    look: { skin: '#f1c9a5', hair: '#f59e0b', hairStyle: 'pony', top: '#0d9488', sleeve: '#0d9488', pants: '#1e3a8a', shoes: '#f8fafc', hands: '#f1c9a5', belt: '#facc15', acc: 'cap', acc2: '#facc15' },
    specials: [
      { name: 'RAPID KICKS', type: 'flurry', startup: 5, dur: 30, interval: 5, hits: 6, dmg: 18, reach: 32, kick: true, recovery: 12 },
      { name: 'ROOFTOP DIVE', type: 'dive', startup: 5, vy: 6, up: 14, dvx: 3.8, dvy: 4.6, dmg: 80, recovery: 14 },
      { name: 'SLIDE TACKLE', type: 'dash', startup: 6, dur: 18, speed: 4.4, dmg: 70, level: 'low', pose: 'slide', knockdown: true, recovery: 16 },
      { name: 'WALL RUN SPIN', type: 'spin', startup: 4, dur: 30, speed: 3.2, hits: 4, dmg: 24, lift: 22, recovery: 12 },
    ],
    super: { name: 'EXPRESS DELIVERY', type: 'rush', startup: 8, dur: 30, speed: 6, dmg: 26, kick: true } },
  { id: 'rook', name: 'ROOK', title: 'Chess-club boxer', stage: 0, size: 1.02, hp: 1000, walk: 1.6, jumpV: 6.4, jumpX: 2, grav: 0.37, power: 1.05, fx: '#f87171',
    look: { skin: '#8d5a3b', hair: '#111', hairStyle: 'short', top: '#f8fafc', sleeve: null, pants: '#111', pantsChecker: true, shoes: '#dc2626', hands: '#dc2626', bigHands: true, belt: '#dc2626', acc: 'none' },
    specials: [
      { name: 'CHECKMATE DASH', type: 'dash', startup: 8, dur: 16, speed: 5, dmg: 95, level: 'mid', pose: 'dashpunch', recovery: 16 },
      { name: 'CASTLE GUARD', type: 'counter', window: 28, dmg: 130, recovery: 18 },
      { name: 'KNIGHT HOP', type: 'dash', startup: 6, dur: 24, speed: 2.6, leap: 34, dmg: 85, level: 'overhead', pose: 'leap', recovery: 12 },
      { name: 'BISHOP BARRAGE', type: 'flurry', startup: 4, dur: 28, interval: 4, hits: 7, dmg: 16, reach: 30, recovery: 12 },
    ],
    super: { name: 'ENDGAME RUSH', type: 'rush', startup: 8, dur: 30, speed: 6, dmg: 28 } },
  { id: 'nova', name: 'NOVA', title: 'Rookie astronaut', stage: 2, size: 1, hp: 950, walk: 1.4, jumpV: 6.4, jumpX: 2.2, grav: 0.28, power: 1, fx: '#f9a8d4',
    look: { skin: '#f1c9a5', hair: '#111', hairStyle: 'short', top: '#e2e8f0', sleeve: '#e2e8f0', pants: '#cbd5e1', shoes: '#64748b', hands: '#94a3b8', belt: '#f472b6', acc: 'space', acc2: '#f472b6' },
    specials: [
      { name: 'GRAVITY ORB', type: 'proj', startup: 14, recovery: 24, speed: 1.8, dmg: 50, hits: 2, w: 14, h: 14, y: 38, shape: 'orb', color: '#f472b6' },
      { name: 'ORBIT WARP', type: 'teleport', recovery: 10 },
      { name: 'COMET RISE', type: 'rise', startup: 3, vy: 6.2, vx: 1.6, inv: 6, hits: 3, dmg: 40, recovery: 22, color: '#93c5fd' },
      { name: 'JETPACK DIVE', type: 'dive', startup: 5, vy: 5.4, up: 16, dvx: 3.4, dvy: 4.2, dmg: 85, recovery: 14 },
    ],
    super: { name: 'METEOR SHOWER', type: 'meteor', startup: 14, count: 9, dmg: 42, shape: 'meteor' } },
  { id: 'juno', name: 'JUNO', title: 'Street-food chef', stage: 3, size: 1, hp: 1000, walk: 1.5, jumpV: 6.5, jumpX: 2.1, grav: 0.36, power: 1, fx: '#fca5a5',
    look: { skin: '#6b4226', hair: '#111', hairStyle: 'bun', top: '#f8fafc', sleeve: '#f8fafc', pants: '#334155', shoes: '#111', hands: '#6b4226', belt: '#dc2626', acc: 'chef', acc2: '#fff' },
    specials: [
      { name: 'PAN TOSS', type: 'proj', startup: 11, recovery: 24, speed: 3.6, dmg: 75, w: 12, h: 10, y: 40, shape: 'pan', color: '#334155' },
      { name: 'FLAMBE', type: 'flame', startup: 10, dur: 28, interval: 7, hits: 4, dmg: 26, reach: 54, recovery: 16 },
      { name: 'WHISK TWISTER', type: 'spin', startup: 6, dur: 30, speed: 2.6, hits: 3, dmg: 34, lift: 6, recovery: 14 },
      { name: 'CHILI SCATTER', type: 'fan', startup: 11, recovery: 24, speed: 3.2, dmg: 38, w: 8, h: 8, y: 42, shape: 'chili', color: '#dc2626' },
    ],
    super: { name: 'FOOD FIGHT', type: 'meteor', startup: 14, count: 9, dmg: 40, shape: 'pan' } },
  { id: 'shade', name: 'SHADE', title: 'Stage magician', stage: 1, size: 1, hp: 950, walk: 1.6, jumpV: 6.6, jumpX: 2.2, grav: 0.36, power: 0.98, fx: '#facc15',
    look: { skin: '#f1d3b3', hair: '#e5e7eb', hairStyle: 'short', top: '#111827', sleeve: '#111827', pants: '#111827', shoes: '#000', hands: '#f8fafc', belt: '#facc15', acc: 'tophat', acc2: '#facc15', cape: '#7e22ce' },
    specials: [
      { name: 'CARD SHARP', type: 'proj', startup: 9, recovery: 20, speed: 4.4, dmg: 60, w: 8, h: 6, y: 42, shape: 'card', color: '#f8fafc' },
      { name: 'VANISHING ACT', type: 'teleport', recovery: 8 },
      { name: 'TOP HAT RISE', type: 'rise', startup: 3, vy: 6.4, vx: 1, inv: 8, hits: 2, dmg: 55, recovery: 20, color: '#facc15' },
      { name: 'HAT TRICK', type: 'proj', startup: 12, recovery: 22, speed: 2.8, dmg: 65, w: 12, h: 8, y: 6, shape: 'hat', color: '#111', level: 'low' },
    ],
    super: { name: 'GRAND FINALE', type: 'beam', startup: 12, dur: 46, interval: 5, hits: 9, dmg: 32, color: '#facc15', core: '#fff' } },
  { id: 'koi', name: 'KOI', title: 'Deep-sea diver', stage: 1, size: 0.98, hp: 980, walk: 1.5, jumpV: 6.6, jumpX: 2.2, grav: 0.34, power: 1, fx: '#38bdf8',
    look: { skin: '#e0ac7e', hair: '#0c4a6e', hairStyle: 'short', top: '#0284c7', sleeve: '#0284c7', pants: '#0c4a6e', shoes: '#f97316', hands: '#facc15', belt: '#f97316', acc: 'goggles', acc2: '#f97316' },
    specials: [
      { name: 'BUBBLE BURST', type: 'proj', startup: 12, recovery: 24, speed: 2.4, dmg: 45, hits: 2, w: 14, h: 14, y: 40, shape: 'bubble', color: '#7dd3fc' },
      { name: 'TIDAL RISE', type: 'rise', startup: 3, vy: 6.6, vx: 1.2, inv: 7, hits: 3, dmg: 38, recovery: 20, color: '#38bdf8' },
      { name: 'SHARK SLIDE', type: 'dash', startup: 6, dur: 20, speed: 4.2, dmg: 72, level: 'low', pose: 'slide', knockdown: true, recovery: 16, trail: true },
      { name: 'ANCHOR DROP', type: 'slam', startup: 18, range: 64, dmg: 95, recovery: 22 },
    ],
    super: { name: 'TSUNAMI', type: 'beam', startup: 12, dur: 50, interval: 5, hits: 10, dmg: 30, color: '#0ea5e9', core: '#e0f2fe' } },
  { id: 'bolt', name: 'BOLT', title: 'Scrapyard robot', stage: 2, size: 1.08, hp: 1100, walk: 1.2, jumpV: 6.2, jumpX: 1.9, grav: 0.38, power: 1.1, fx: '#facc15',
    look: { skin: '#94a3b8', hair: '#475569', hairStyle: 'bald', top: '#64748b', sleeve: '#94a3b8', pants: '#334155', shoes: '#1e293b', hands: '#cbd5e1', bigHands: true, belt: '#facc15', acc: 'antenna', acc2: '#ef4444' },
    specials: [
      { name: 'ROCKET FIST', type: 'dash', startup: 10, dur: 18, speed: 5, dmg: 100, level: 'mid', pose: 'dashpunch', armor: true, recovery: 18, trail: true },
      { name: 'MAGNET PULL', type: 'grab', startup: 8, range: 62, dmg: 150, hold: 34, style: 'slam', whiff: 26 },
      { name: 'SPARK PLUG', type: 'proj', startup: 13, recovery: 24, speed: 3.4, dmg: 70, w: 10, h: 10, y: 44, shape: 'spark', color: '#facc15' },
      { name: 'PISTON SPIN', type: 'spin', startup: 8, dur: 30, speed: 1.8, hits: 4, dmg: 30, lift: 4, recovery: 16 },
    ],
    super: { name: 'OVERCLOCK', type: 'rush', startup: 8, dur: 30, speed: 5.5, dmg: 30 } },
  { id: 'moss', name: 'MOSS', title: 'Forest ranger', stage: 3, size: 1, hp: 1000, walk: 1.5, jumpV: 6.6, jumpX: 2.1, grav: 0.36, power: 1, fx: '#4ade80',
    look: { skin: '#a46a43', hair: '#3f2a14', hairStyle: 'pony', top: '#3f6212', sleeve: '#3f6212', pants: '#78350f', shoes: '#422006', hands: '#a46a43', belt: '#a16207', acc: 'ranger', acc2: '#854d0e' },
    specials: [
      { name: 'SEED SPREAD', type: 'fan', startup: 11, recovery: 22, speed: 3, dmg: 36, w: 7, h: 7, y: 42, shape: 'seed', color: '#84cc16' },
      { name: 'VINE LASH', type: 'flurry', startup: 6, dur: 24, interval: 6, hits: 4, dmg: 26, reach: 48, recovery: 14 },
      { name: 'ROOT SNARE', type: 'slam', startup: 14, range: 80, dmg: 80, recovery: 20 },
      { name: 'TREETOP DROP', type: 'dive', startup: 5, vy: 6.4, up: 15, dvx: 3.4, dvy: 4.8, dmg: 82, recovery: 14 },
    ],
    super: { name: 'OVERGROWTH', type: 'meteor', startup: 14, count: 9, dmg: 42, shape: 'log' } },
  { id: 'riff', name: 'RIFF', title: 'Punk guitarist', stage: 0, size: 1, hp: 950, walk: 1.6, jumpV: 6.8, jumpX: 2.3, grav: 0.37, power: 1, fx: '#f472b6',
    look: { skin: '#f1c9a5', hair: '#22c55e', hairStyle: 'spiky', top: '#111827', sleeve: null, pants: '#7f1d1d', shoes: '#111', hands: '#f1c9a5', belt: '#e5e7eb', acc: 'shades' },
    specials: [
      { name: 'POWER CHORD', type: 'proj', startup: 13, recovery: 24, speed: 2.8, dmg: 72, w: 10, h: 20, y: 30, shape: 'chord', color: '#f472b6' },
      { name: 'STAGE DIVE', type: 'dive', startup: 4, vy: 6.8, up: 13, dvx: 4, dvy: 5, dmg: 80, recovery: 14 },
      { name: 'AMP SPIN', type: 'spin', startup: 6, dur: 32, speed: 2.4, hits: 4, dmg: 28, lift: 10, recovery: 14 },
      { name: 'MOSH CHARGE', type: 'dash', startup: 8, dur: 18, speed: 4.6, dmg: 90, level: 'mid', pose: 'armor', armor: true, recovery: 18, trail: true },
    ],
    super: { name: 'ENCORE', type: 'beam', startup: 12, dur: 48, interval: 5, hits: 10, dmg: 30, color: '#ec4899', core: '#fdf2f8' } },
  // ───── SECRET UNLOCKABLE FIGHTERS (stronger stats + upgraded attacks) ─────
  { id: 'tempest', name: 'TEMPEST', title: 'Storm sorceress', secret: true, unlock: { type: 'arcade', n: 1, hint: 'Clear Arcade mode once' }, stage: 2, size: 1, hp: 1080, walk: 1.75, jumpV: 6.9, jumpX: 2.3, grav: 0.34, power: 1.15, fx: '#fde047',
    look: { skin: '#d8b4a0', hair: '#e0e7ff', hairStyle: 'pony', top: '#1e3a8a', sleeve: '#1e3a8a', pants: '#312e81', shoes: '#93c5fd', hands: '#e0e7ff', belt: '#facc15', acc: 'circlet', acc2: '#38bdf8', cape: '#1d4ed8' },
    specials: [
      { name: 'LIGHTNING LANCE', type: 'proj', startup: 9, recovery: 18, speed: 4.8, dmg: 55, hits: 2, w: 16, h: 8, y: 42, shape: 'bolt', color: '#fde047' },
      { name: 'CYCLONE RISE', type: 'rise', startup: 2, vy: 7.2, vx: 1.4, inv: 11, hits: 4, dmg: 40, recovery: 18, color: '#93c5fd' },
      { name: 'THUNDER STRIKE', type: 'strike', startup: 10, warn: 22, dmg: 115, recovery: 18, color: '#fde047', style: 'bolt' },
      { name: 'STORM STEP', type: 'teleport', recovery: 4 },
    ],
    super: { name: 'HURRICANE', type: 'beam', startup: 10, dur: 60, interval: 4, hits: 15, dmg: 28, color: '#3b82f6', core: '#f0f9ff' } },
  { id: 'obsidian', name: 'OBSIDIAN', title: 'Living lava golem', secret: true, unlock: { type: 'wins', n: 15, hint: 'Win 15 matches vs the CPU' }, stage: 0, size: 1.3, hp: 1350, walk: 1.1, jumpV: 6.1, jumpX: 1.8, grav: 0.39, power: 1.3, fx: '#f97316',
    look: { skin: '#292524', hair: '#292524', hairStyle: 'bald', top: '#1c1917', sleeve: '#292524', pants: '#1c1917', shoes: '#7c2d12', hands: '#f97316', bigHands: true, belt: '#f97316', acc: 'horns', acc2: '#fb923c', cracks: '#fb923c' },
    specials: [
      { name: 'MAGMA FIST', type: 'dash', startup: 9, dur: 18, speed: 4.8, dmg: 130, level: 'mid', pose: 'dashpunch', armor: true, recovery: 18, trail: true },
      { name: 'MOLTEN GRAB', type: 'grab', startup: 5, range: 40, dmg: 230, hold: 38, style: 'slam', whiff: 26 },
      { name: 'ERUPTION', type: 'slam', startup: 14, range: 95, dmg: 125, recovery: 20 },
      { name: 'LAVA BOMB', type: 'proj', startup: 14, recovery: 22, speed: 2.6, vy: -3.8, grav: 0.13, dmg: 125, w: 14, h: 14, y: 54, shape: 'lava', color: '#f97316' },
    ],
    super: { name: 'VOLCANO', type: 'meteor', startup: 12, count: 13, dmg: 46, shape: 'meteor' } },
  { id: 'specter', name: 'SPECTER', title: 'Phantom knight', secret: true, unlock: { type: 'perfects', n: 3, hint: 'Win 3 PERFECT rounds' }, stage: 3, size: 1.02, hp: 1020, walk: 1.85, jumpV: 6.6, jumpX: 2.4, grav: 0.29, power: 1.15, fx: '#a78bfa',
    look: { skin: '#cbd5e1', hair: '#4c1d95', hairStyle: 'bald', top: '#475569', sleeve: '#64748b', pants: '#334155', shoes: '#1e293b', hands: '#94a3b8', belt: '#a78bfa', acc: 'hood', acc2: '#4c1d95', cape: '#4c1d95' },
    specials: [
      { name: 'SOUL ORB', type: 'proj', startup: 11, recovery: 20, speed: 2.3, dmg: 40, hits: 3, w: 14, h: 14, y: 40, shape: 'soul', color: '#c4b5fd' },
      { name: 'PHASE SHIFT', type: 'teleport', recovery: 4 },
      { name: 'HAUNTING SPIN', type: 'spin', startup: 4, dur: 36, speed: 2.8, hits: 5, dmg: 27, lift: 18, recovery: 12 },
      { name: 'GRAVE HANDS', type: 'strike', startup: 8, warn: 18, dmg: 100, recovery: 16, color: '#a78bfa', style: 'hands' },
    ],
    super: { name: 'BANSHEE RUSH', type: 'rush', startup: 6, dur: 30, speed: 6.5, dmg: 34 } },
  { id: 'monarch', name: 'MONARCH', title: 'Secret final boss', secret: true, boss: true, unlock: { type: 'boss', hint: 'Defeat the secret final boss at the end of Arcade' }, stage: 2, size: 1.12, hp: 1400, walk: 1.55, jumpV: 6.6, jumpX: 2.1, grav: 0.36, power: 1.3, fx: '#facc15',
    look: { skin: '#e8b48a', hair: '#f8fafc', hairStyle: 'short', beard: '#e5e7eb', top: '#7f1d1d', sleeve: '#7f1d1d', pants: '#111827', shoes: '#facc15', hands: '#facc15', bigHands: true, belt: '#facc15', acc: 'crown', acc2: '#facc15', cape: '#991b1b' },
    specials: [
      { name: 'ROYAL DECREE', type: 'fan', startup: 10, recovery: 20, speed: 3.6, dmg: 52, w: 9, h: 9, y: 44, shape: 'gem', color: '#facc15' },
      { name: 'THRONE RISE', type: 'rise', startup: 2, vy: 7, vx: 1.3, inv: 12, hits: 3, dmg: 58, recovery: 18, color: '#facc15' },
      { name: 'SCEPTER STRIKE', type: 'strike', startup: 9, warn: 20, dmg: 125, recovery: 16, color: '#facc15', style: 'bolt' },
      { name: "KING'S CHARGE", type: 'dash', startup: 8, dur: 20, speed: 5, dmg: 120, level: 'mid', pose: 'armor', armor: true, recovery: 16, trail: true },
    ],
    super: { name: 'CORONATION', type: 'beam', startup: 10, dur: 60, interval: 4, hits: 15, dmg: 32, color: '#facc15', core: '#fff7ed' } },
];
const STAGE_NAMES = ['NEON ALLEY', 'HARBOR DOCK', 'ROOFTOP', 'NIGHT MARKET'];
const THROW = { name: 'THROW', type: 'grab', startup: 2, range: 30, dmg: 110, hold: 26, style: 'toss', whiff: 16, isThrow: true };

const NORMALS = {
  sp: { pose: 'punch', startup: 4, active: 3, recovery: 7, dmg: 45, reach: [6, 27], hy: [36, 47], level: 'high', hitstun: 15, blockstun: 9, push: 2.4 },
  sk: { pose: 'kick', startup: 7, active: 4, recovery: 13, dmg: 75, reach: [6, 33], hy: [22, 38], level: 'mid', hitstun: 19, blockstun: 12, push: 3 },
  cp: { pose: 'cpunch', startup: 4, active: 3, recovery: 7, dmg: 40, reach: [6, 25], hy: [18, 30], level: 'mid', hitstun: 14, blockstun: 8, push: 2.4 },
  ck: { pose: 'sweep', startup: 8, active: 4, recovery: 18, dmg: 65, reach: [4, 33], hy: [0, 9], level: 'low', knockdown: true, hitstun: 20, blockstun: 12, push: 2.6 },
  jp: { pose: 'jpunch', startup: 4, active: 8, recovery: 4, dmg: 55, reach: [2, 23], hy: [16, 42], level: 'overhead', hitstun: 17, blockstun: 10, push: 2 },
  jk: { pose: 'jkick', startup: 5, active: 10, recovery: 4, dmg: 70, reach: [2, 27], hy: [2, 24], level: 'overhead', hitstun: 18, blockstun: 11, push: 2.4 },
  // Command normals
  up: { pose: 'uppercut', startup: 5, active: 6, recovery: 20, dmg: 95, reach: [2, 22], hy: [22, 74], level: 'mid', knockdown: true, launch: 5.5, hitstun: 24, blockstun: 12, push: 2, lowStart: true },
  fk: { pose: 'fkick', startup: 9, active: 4, recovery: 16, dmg: 85, reach: [8, 38], hy: [28, 46], level: 'mid', hitstun: 20, blockstun: 13, push: 4, lunge: 1.1 },
  bk: { pose: 'bkick', startup: 12, active: 5, recovery: 18, dmg: 105, reach: [6, 37], hy: [26, 48], level: 'mid', knockdown: true, hitstun: 24, blockstun: 14, push: 4 },
  oh: { pose: 'overhead', startup: 16, active: 4, recovery: 14, dmg: 70, reach: [6, 27], hy: [30, 58], level: 'overhead', hitstun: 20, blockstun: 10, push: 2.6, windup: true },
  jd: { pose: 'jelbow', startup: 3, active: 12, recovery: 4, dmg: 60, reach: [-4, 15], hy: [-6, 18], level: 'overhead', hitstun: 18, blockstun: 10, push: 1.6 },
};
const DIFFS = {
  easy: { block: 0.18, react: 0.25, think: 26, aggro: 0.35, aa: 0.15, combo: 0.15 },
  normal: { block: 0.45, react: 0.5, think: 16, aggro: 0.55, aa: 0.4, combo: 0.45 },
  hard: { block: 0.75, react: 0.8, think: 9, aggro: 0.7, aa: 0.7, combo: 0.8 },
};

// ───────────────────────── Pose system ─────────────────────────
// Joints in units: x forward, y up from feet. hip, sh, head, eF/hF (front arm), eB/hB, kF/fF (front leg), kB/fB
const BASE = { hip: [0, 26], sh: [1, 42], head: [2, 50], eF: [8, 36], hF: [12, 42], eB: [3, 35], hB: [8, 40], kF: [5, 13], fF: [8, 0], kB: [-4, 13], fB: [-8, 0] };
const CROUCH = { hip: [0, 14], sh: [4, 28], head: [6, 36], eF: [10, 24], hF: [13, 30], eB: [6, 22], hB: [10, 27], kF: [10, 12], fF: [9, 0], kB: [-6, 10], fB: [-9, 0] };
const AIR = { hip: [0, 26], sh: [1, 41], head: [2, 49], eF: [8, 36], hF: [11, 42], eB: [-3, 36], hB: [2, 40], kF: [8, 22], fF: [4, 13], kB: [-2, 20], fB: [-7, 12] };
const DOWN = { hip: [-2, 4], sh: [-18, 5], head: [-26, 6], eF: [-14, 10], hF: [-10, 4], eB: [-20, 10], hB: [-24, 3], kF: [8, 8], fF: [16, 2], kB: [6, 4], fB: [18, 4] };
const L = (a, b, e) => [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
function pose(base, over, e = 1) { const p = {}; for (const k in base) p[k] = over[k] ? L(base[k], over[k], e) : base[k]; return p; }

function getPose(name, e, t) {
  const b = Math.sin(t * 0.09) * 1.3, b2 = Math.sin(t * 0.09 + 0.8) * 1.6;
  switch (name) {
    // Breathing fight stance: shoulders, guard hands and knees all bob slightly out of phase.
    case 'idle': return pose(BASE, { hip: [0, 26 + b * 0.4], sh: [1.5, 42 + b], head: [2.5, 50 + b], eF: [8, 36 + b2], hF: [12.5, 42 + b2], eB: [3, 35 + b], hB: [8, 40 + b], kF: [5.5, 13 + b * 0.3], kB: [-4.5, 13 + b * 0.3] });
    // Walk: legs stride, arms counter-swing, body bobs twice per stride.
    case 'walk': { const s = Math.sin(t * 0.22), c = Math.cos(t * 0.22), bob = Math.abs(c) * 1.4;
      return pose(BASE, { hip: [0, 26 + bob], sh: [2, 42 + bob], head: [3, 50 + bob], kF: [4 + s * 4, 13 + Math.max(0, c) * 2], fF: [6 + s * 7, Math.max(0, c) * 3], kB: [-3 - s * 4, 13 + Math.max(0, -c) * 2], fB: [-6 - s * 7, Math.max(0, -c) * 3],
        eF: [8 - s * 2, 36 + bob], hF: [12 - s * 3, 42 + bob], eB: [3 + s * 2, 35 + bob], hB: [8 + s * 3, 40 + bob] }); }
    case 'dashf': return pose(BASE, { hip: [2, 22], sh: [9, 37], head: [12, 44], eF: [12, 30], hF: [8, 24], eB: [0, 32], hB: [-6, 30], kF: [10, 12], fF: [16, 2], kB: [-6, 10], fB: [-14, 4] });
    case 'dashb': return pose(BASE, { hip: [-2, 28], sh: [-5, 43], head: [-6, 51], eF: [6, 40], hF: [10, 46], eB: [-1, 38], hB: [4, 44], kF: [6, 16], fF: [8, 6], kB: [-4, 14], fB: [-8, 4] });
    case 'taunt': { const p = Math.sin(t * 0.25) * 2;
      return pose(BASE, { sh: [1, 43], head: [2, 51 + p * 0.3], eF: [9, 37], hF: [-1, 40 + p * 0.2], eB: [-5, 37], hB: [5, 41], kF: [6, 13], fF: [9, 0] }); }
    case 'armor': return pose(BASE, { hip: [2, 24], sh: [8, 38], head: [11, 45], eF: [14, 40], hF: [12, 46], eB: [10, 36], hB: [9, 42], kF: [9, 12], fF: [14, 0], kB: [-7, 10], fB: [-15, 2] });
    case 'fan': return pose(BASE, { hF: [20, 52], eF: [12, 50], hB: [-8, 38], eB: [-4, 36], sh: [2, 43], head: [3, 51] }, e);
    case 'crouch': return CROUCH;
    case 'jump': return AIR;
    case 'punch': return pose(BASE, { hF: [27, 43], eF: [16, 43], sh: [4, 42], head: [4, 50], hB: [5, 39] }, e);
    case 'kick': return pose(BASE, { kF: [13, 28], fF: [33, 32], sh: [-4, 40], head: [-4, 47], hF: [6, 44] }, e);
    case 'cpunch': return pose(CROUCH, { hF: [25, 28], eF: [16, 27] }, e);
    case 'sweep': return pose(CROUCH, { hip: [0, 10], sh: [-3, 24], head: [-4, 32], fF: [33, 2], kF: [16, 6], hB: [-10, 2], eB: [-6, 12] }, e);
    case 'jpunch': return pose(AIR, { hF: [21, 31], eF: [12, 35] }, e);
    case 'jkick': return pose(AIR, { kF: [12, 18], fF: [27, 12] }, e);
    case 'uppercut': return pose(CROUCH, { hip: [2, 28], sh: [5, 45], head: [6, 53], eF: [11, 54], hF: [13, 68], eB: [0, 37], hB: [5, 41], kF: [7, 14], fF: [9, 0], kB: [-5, 12], fB: [-9, 0] }, e);
    case 'fkick': return pose(BASE, { hip: [2, 28], kF: [15, 34], fF: [37, 42], sh: [-6, 41], head: [-7, 48], hF: [4, 46], kB: [-2, 13], fB: [-4, 0] }, e);
    case 'bkick': return pose(BASE, { sh: [-9, 37], head: [-13, 41], kF: [14, 32], fF: [37, 38], hF: [-6, 38], eF: [-3, 36], hB: [-11, 33], kB: [-2, 13], fB: [-4, 0] }, e);
    case 'overhead': return pose(BASE, { hF: [22, 40], eF: [15, 50], hB: [18, 38], eB: [12, 46], sh: [5, 44], head: [7, 51], kF: [9, 13], fF: [13, 0] }, e);
    case 'jelbow': return pose(AIR, { hF: [7, 26], eF: [13, 30], sh: [3, 40], head: [4, 47], kF: [6, 20], fF: [2, 10] }, e);
    case 'hit': return pose(BASE, { hip: [-2, 26], sh: [-6, 40], head: [-9, 47], eF: [-2, 34], hF: [2, 30], eB: [-10, 36], hB: [-14, 40], kB: [-6, 13], fB: [-10, 0] });
    case 'chit': return pose(CROUCH, { sh: [-3, 27], head: [-5, 34] });
    case 'block': return pose(BASE, { hF: [9, 48], eF: [9, 40], hB: [7, 46], eB: [6, 39], sh: [0, 42], head: [0, 50] });
    case 'cblock': return pose(CROUCH, { hF: [10, 34], eF: [10, 28], hB: [8, 33], eB: [7, 27] });
    case 'down': return DOWN;
    case 'fall': return pose(BASE, { hip: [0, 24], sh: [-12, 32], head: [-18, 36], eF: [-6, 38], hF: [-2, 44], eB: [-16, 26], hB: [-20, 22], kF: [8, 22], fF: [16, 18], kB: [4, 14], fB: [10, 8] });
    case 'push': return pose(BASE, { hF: [24, 40], hB: [22, 37], eF: [15, 39], eB: [13, 37], sh: [4, 42], head: [5, 50], kF: [8, 13], fF: [12, 0], kB: [-6, 12], fB: [-12, 0] }, e);
    case 'rise': return pose(BASE, { hip: [2, 28], sh: [4, 44], head: [5, 52], eF: [9, 54], hF: [10, 66], eB: [0, 38], hB: [4, 42], kF: [8, 20], fF: [4, 10], kB: [-2, 14], fB: [-4, 2] });
    case 'spin': { const a = t * 0.7, c = Math.cos(a) * 22, s = Math.sin(a) * 3;
      return pose(BASE, { hip: [0, 30], sh: [0, 44], head: [1, 52], hF: [6, 50], eF: [4, 46], hB: [-6, 50], eB: [-4, 46], kF: [c / 2, 30], fF: [c, 30 + s], kB: [-c / 2, 28], fB: [-c, 28 - s] }); }
    case 'flurry': { const k = (t >> 1) % 3; return pose(BASE, { hF: [22 + k * 2, 38 + k * 4], eF: [14, 40], hB: [24 - k * 2, 46 - k * 4], eB: [13, 42], sh: [4, 42], head: [4, 50] }); }
    case 'kickflurry': { const k = (t >> 1) % 3; return pose(BASE, { kF: [13, 26], fF: [28, 18 + k * 9], sh: [-4, 41], head: [-5, 48], fB: [-6, 0] }); }
    case 'grab': return pose(BASE, { hF: [18, 44], hB: [16, 40], eF: [10, 44], eB: [8, 40], sh: [4, 42], head: [5, 50] });
    case 'lift': return pose(BASE, { hF: [10, 64], hB: [8, 62], eF: [7, 55], eB: [5, 54] });
    case 'slam': return pose(BASE, { hip: [0, 16], sh: [6, 26], head: [9, 34], hF: [14, 2], hB: [12, 2], eF: [11, 14], eB: [9, 14], kF: [9, 10], kB: [-6, 9] });
    case 'dashpunch': return pose(BASE, { sh: [6, 40], head: [9, 47], hF: [29, 40], eF: [18, 40], hB: [-6, 36], eB: [0, 34], kF: [6, 12], fF: [10, 0], kB: [-8, 10], fB: [-16, 2] });
    case 'slide': return pose(BASE, { hip: [0, 8], sh: [-10, 16], head: [-16, 20], fF: [26, 2], kF: [13, 6], kB: [2, 6], fB: [8, 0], hB: [-18, 4], eB: [-14, 10], hF: [-4, 18], eF: [-6, 14] });
    case 'leap': return pose(AIR, { hF: [16, 50], eF: [8, 52], hB: [14, 48], eB: [6, 50] });
    case 'dive': return pose(AIR, { hip: [0, 20], sh: [-4, 34], head: [-6, 42], kF: [8, 10], fF: [18, -2], kB: [-4, 16], fB: [-8, 10] });
    case 'counter': return pose(BASE, { hF: [12, 46], hB: [14, 40], eF: [6, 42], eB: [8, 36], sh: [-1, 42], head: [-1, 50] });
    case 'win': { const p = Math.abs(Math.sin(t * 0.15)) * 4;
      return pose(BASE, { hF: [6, 64 + p], eF: [6, 55 + p * 0.5], hB: [-6, 28], eB: [-8, 34], sh: [1, 43 + p * 0.2], head: [2, 51 + p * 0.3] }); }
    default: return BASE;
  }
}
// Rotate a whole joint set around a pivot (used for flips / tumbling).
function rotateJoints(J, a, pv = [0, 28]) {
  const c = Math.cos(a), s = Math.sin(a), out = {};
  for (const k in J) { const dx = J[k][0] - pv[0], dy = J[k][1] - pv[1]; out[k] = [pv[0] + dx * c - dy * s, pv[1] + dx * s + dy * c]; }
  return out;
}
function blendJoints(cur, tgt, k) {
  if (!cur) return tgt;
  const out = {};
  for (const j in tgt) out[j] = cur[j] ? [cur[j][0] + (tgt[j][0] - cur[j][0]) * k, cur[j][1] + (tgt[j][1] - cur[j][1]) * k] : tgt[j];
  return out;
}

// ───────────────────────── Pixel drawing ─────────────────────────
const OUT = '#0b0714';
const OUTLINE = OUT;
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) * k)), g = Math.max(0, Math.min(255, ((n >> 8) & 255) * k)), b = Math.max(0, Math.min(255, (n & 255) * k));
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
function seg(c, a, b, w, col) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))));
  c.fillStyle = col; const h = Math.floor(w / 2);
  for (let i = 0; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, y = a[1] + (b[1] - a[1]) * i / n; c.fillRect(Math.round(x) - h, Math.round(y) - h, w, w); }
}
function disc(c, cx, cy, r, col) {
  c.fillStyle = col; cx = Math.round(cx); cy = Math.round(cy);
  for (let dy = -r; dy <= r; dy++) { const w = Math.round(Math.sqrt(r * r - dy * dy)); c.fillRect(cx - w, cy + dy, w * 2 + 1, 1); }
}
function drawFighter(c, ch, x, y, face, poseName, e, t, opts = {}) {
  const s = ch.size, lk = ch.look, J = opts.joints || getPose(poseName, e, t);
  const P = (k) => [x + face * J[k][0] * s, y - J[k][1] * s];
  const fl = opts.flash ? '#ffffff' : opts.tint || null;
  const OUT = opts.tint || OUTLINE;
  const col = (cl, back) => fl || (back ? shade(cl, 0.72) : cl);
  const arm = Math.max(3, Math.round(4 * s)), leg = Math.max(4, Math.round(5 * s)), tor = Math.round(10 * s);
  const hip = P('hip'), sh = P('sh'), hd = P('head');
  const limb = (a, b, cc, w, back) => { seg(c, a, b, w + 2, OUT); seg(c, a, b, w, col(cc, back)); };
  const hand = (p, back) => { const r = lk.bigHands ? 3 : 2; c.fillStyle = OUT; c.fillRect(Math.round(p[0]) - r - 1, Math.round(p[1]) - r - 1, r * 2 + 2, r * 2 + 2); c.fillStyle = col(lk.hands, back); c.fillRect(Math.round(p[0]) - r, Math.round(p[1]) - r, r * 2, r * 2); };
  const foot = (p, back) => { const fx = Math.round(p[0]), fy = Math.round(p[1]); c.fillStyle = OUT; c.fillRect(face > 0 ? fx - 3 : fx - 5, fy - 3, 9, 4); c.fillStyle = col(lk.shoes, back); c.fillRect(face > 0 ? fx - 2 : fx - 4, fy - 2, 7, 2); };
  const sleeve = lk.sleeve || lk.skin;
  // cape behind everything
  if (lk.cape) { const cp = [hip[0] - face * 10 * s, hip[1] + 4 * s]; seg(c, sh, cp, Math.round(9 * s) + 2, OUT); seg(c, sh, cp, Math.round(9 * s), fl || lk.cape); }
  // back arm + leg
  limb(sh, P('eB'), sleeve, arm, true); limb(P('eB'), P('hB'), lk.skin === sleeve ? lk.skin : sleeve, arm, true); hand(P('hB'), true);
  limb(hip, P('kB'), lk.pants, leg, true); limb(P('kB'), P('fB'), lk.pants, leg, true); foot(P('fB'), true);
  // torso
  seg(c, hip, sh, tor + 2, OUT); seg(c, hip, sh, tor, col(lk.top));
  if (!lk.sleeve && !fl) { seg(c, L(hip, sh, 0.55), sh, Math.max(2, tor - 4), lk.top); }
  if (lk.pantsChecker && !fl) { c.fillStyle = '#f8fafc'; c.fillRect(Math.round(hip[0]) - 3, Math.round(hip[1]) - 1, 3, 3); c.fillRect(Math.round(hip[0]) + 1, Math.round(hip[1]) + 2, 3, 3); }
  c.fillStyle = fl || lk.belt; c.fillRect(Math.round(hip[0] - tor / 2), Math.round(hip[1] - 2), tor, 2);
  if (lk.acc === 'helmet' && !fl) { const m = L(hip, sh, 0.6); c.fillStyle = '#fde047'; c.fillRect(Math.round(m[0] - tor / 2), Math.round(m[1]), tor, 2); }
  if (lk.cracks && !fl) { const m1 = L(hip, sh, 0.3), m2 = L(hip, sh, 0.72); c.fillStyle = (t >> 3) % 4 ? lk.cracks : '#fde047';
    c.fillRect(Math.round(m1[0]) - 3, Math.round(m1[1]), 4, 1); c.fillRect(Math.round(m1[0]), Math.round(m1[1]) - 2, 1, 3); c.fillRect(Math.round(m2[0]) - 1, Math.round(m2[1]) - 1, 1, 4); c.fillRect(Math.round(m2[0]) + 1, Math.round(m2[1]) + 1, 3, 1); }
  // front leg
  limb(hip, P('kF'), lk.pants, leg, false); limb(P('kF'), P('fF'), lk.pants, leg, false); foot(P('fF'), false);
  // head
  const r = Math.round(5 * s); disc(c, hd[0], hd[1], r + 1, OUT); disc(c, hd[0], hd[1], r, col(lk.skin));
  if (!fl) {
    const hx = Math.round(hd[0]), hy = Math.round(hd[1]);
    c.fillStyle = lk.hair;
    if (lk.hairStyle === 'short') { c.fillRect(hx - r, hy - r - 1, r * 2 + 1, 3); c.fillRect(face > 0 ? hx - r : hx + r - 2, hy - r, 3, r); }
    if (lk.hairStyle === 'mohawk') { c.fillRect(hx - 1, hy - r - 4, 3, r + 2); }
    if (lk.hairStyle === 'pony') { c.fillRect(hx - r, hy - r - 1, r * 2 + 1, 3); c.fillRect(hx - face * (r + 3), hy - 2, 4, 6); }
    if (lk.hairStyle === 'bun') { c.fillRect(hx - r, hy - r - 1, r * 2 + 1, 3); }
    if (lk.beard) { c.fillStyle = lk.beard; c.fillRect(face > 0 ? hx - 1 : hx - r + 1, hy + 1, r, r - 1); }
    c.fillStyle = OUT; c.fillRect(hx + face * Math.round(r * 0.5), hy - 1, 1, 2);
    const a2 = lk.acc2;
    if (lk.acc === 'helmet') { c.fillStyle = a2; c.fillRect(hx - r - 1, hy - r - 2, r * 2 + 3, 4); c.fillRect(face > 0 ? hx - r - 3 : hx - r, hy - r + 1, r * 2 + 6, 2); c.fillStyle = '#fde047'; c.fillRect(hx - 1, hy - r - 1, 2, 2); }
    if (lk.acc === 'headphones') { c.fillStyle = OUT; c.fillRect(hx - r, hy - r - 2, r * 2 + 1, 2); c.fillStyle = a2; c.fillRect(hx - face * 2 - 2, hy - 2, 4, 5); }
    if (lk.acc === 'bandana') { c.fillStyle = a2; c.fillRect(hx - r, hy - r, r * 2 + 1, 3); c.fillRect(hx - face * (r + 3), hy - r + 1, 4, 2); }
    if (lk.acc === 'cap') { c.fillStyle = a2; c.fillRect(hx - r, hy - r - 1, r * 2 + 1, 3); c.fillRect(hx - face * (r + 3) - (face > 0 ? 0 : 0), hy - r + 1, 4, 2); }
    if (lk.acc === 'space') { c.fillStyle = 'rgba(226,232,240,0.55)'; disc(c, hx, hy, r + 3, 'rgba(226,232,240,0.45)'); c.fillStyle = a2; c.fillRect(face > 0 ? hx : hx - r, hy - 2, r, 4); }
    if (lk.acc === 'chef') { c.fillStyle = OUT; c.fillRect(hx - r, hy - r - 9, r * 2 + 1, 9); c.fillStyle = '#fff'; c.fillRect(hx - r + 1, hy - r - 8, r * 2 - 1, 8); }
    if (lk.acc === 'tophat') { c.fillStyle = '#000'; c.fillRect(hx - r - 2, hy - r - 1, r * 2 + 5, 2); c.fillRect(hx - r + 1, hy - r - 10, r * 2 - 1, 9); c.fillStyle = a2; c.fillRect(hx - r + 1, hy - r - 3, r * 2 - 1, 2); }
    if (lk.hairStyle === 'spiky') { c.fillStyle = lk.hair; for (let k = -r; k <= r; k += 3) c.fillRect(hx + k, hy - r - 3 - ((k + r) % 2), 2, 4); c.fillRect(hx - r, hy - r - 1, r * 2 + 1, 2); }
    if (lk.acc === 'goggles') { c.fillStyle = OUT; c.fillRect(hx - r, hy - 3, r * 2 + 1, 4); c.fillStyle = a2; c.fillRect(face > 0 ? hx : hx - r + 1, hy - 2, r, 2); c.fillStyle = '#e0f2fe'; c.fillRect(face > 0 ? hx + 1 : hx - r + 2, hy - 2, 1, 1); }
    if (lk.acc === 'antenna') { c.fillStyle = '#94a3b8'; c.fillRect(hx - 1, hy - r - 6, 1, 6); c.fillStyle = (t >> 4) % 2 ? a2 : '#fff'; c.fillRect(hx - 2, hy - r - 8, 3, 3); c.fillStyle = a2; c.fillRect(face > 0 ? hx : hx - r, hy - 2, r, 2); }
    if (lk.acc === 'ranger') { c.fillStyle = a2; c.fillRect(hx - r - 3, hy - r, r * 2 + 7, 2); c.fillRect(hx - r + 1, hy - r - 4, r * 2 - 1, 4); c.fillStyle = '#facc15'; c.fillRect(hx - r + 1, hy - r - 1, r * 2 - 1, 1); }
    if (lk.acc === 'shades') { c.fillStyle = '#000'; c.fillRect(face > 0 ? hx - 1 : hx - r, hy - 2, r + 2, 2); }
    if (lk.acc === 'circlet') { c.fillStyle = '#facc15'; c.fillRect(hx - r, hy - r + 1, r * 2 + 1, 1); c.fillStyle = a2; c.fillRect(hx + face * Math.round(r * 0.6) - 1, hy - r, 2, 2); }
    if (lk.acc === 'horns') { c.fillStyle = OUT; c.fillRect(hx - r - 1, hy - r - 5, 4, 6); c.fillRect(hx + r - 2, hy - r - 5, 4, 6); c.fillStyle = '#e7e5e4'; c.fillRect(hx - r, hy - r - 4, 2, 4); c.fillRect(hx + r - 1, hy - r - 4, 2, 4);
      c.fillStyle = a2; c.fillRect(hx + face * Math.round(r * 0.5) - 1, hy - 1, 2, 1); }
    if (lk.acc === 'hood') { c.fillStyle = a2; c.fillRect(hx - r - 1, hy - r - 2, r * 2 + 3, 4); c.fillRect(face > 0 ? hx - r - 1 : hx + r - 1, hy - r, 3, r * 2); c.fillStyle = '#000'; c.fillRect(face > 0 ? hx : hx - r + 1, hy - 2, r, 4);
      c.fillStyle = (t >> 3) % 6 ? '#c4b5fd' : '#000'; c.fillRect(hx + face * 2 - (face > 0 ? 0 : 1), hy - 1, 2, 1); }
    if (lk.acc === 'crown') { c.fillStyle = OUT; c.fillRect(hx - r - 1, hy - r - 5, r * 2 + 3, 5); c.fillStyle = a2; c.fillRect(hx - r, hy - r - 3, r * 2 + 1, 3);
      for (const k of [-r, 0, r]) c.fillRect(hx + k - (k > 0 ? 1 : 0), hy - r - 5, 2, 2); c.fillStyle = '#dc2626'; c.fillRect(hx - 1, hy - r - 2, 2, 1); }
  }
  // front arm
  limb(sh, P('eF'), sleeve, arm, false); limb(P('eF'), P('hF'), sleeve, arm, false); hand(P('hF'), false);
}

// ───────────────────────── Stage backgrounds ─────────────────────────
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const stageCache = {};
function bands(c, cols, y0, y1) { const h = (y1 - y0) / cols.length; cols.forEach((cl, i) => { c.fillStyle = cl; c.fillRect(0, Math.round(y0 + i * h), VW, Math.ceil(h) + 1); }); }
function buildStage(id) {
  const cv = document.createElement('canvas'); cv.width = VW; cv.height = VH; const c = cv.getContext('2d'); const R = rng(id * 99 + 7);
  if (id === 0) { // Neon Alley
    bands(c, ['#0b0420', '#140a33', '#1e1047', '#2a1660', '#3b1d74'], 0, 120);
    for (let i = 0; i < 40; i++) { c.fillStyle = '#c4b5fd'; c.fillRect(R() * VW | 0, R() * 60 | 0, 1, 1); }
    for (let x = 0; x < VW; x += 26 + (R() * 20 | 0)) { const h = 50 + R() * 70 | 0, w = 22 + R() * 18 | 0; c.fillStyle = '#120a26'; c.fillRect(x, 140 - h, w, h);
      for (let wy = 140 - h + 4; wy < 134; wy += 6) for (let wx = x + 3; wx < x + w - 3; wx += 5) if (R() < 0.4) { c.fillStyle = R() < 0.5 ? '#facc15' : '#f0abfc'; c.fillRect(wx, wy, 2, 3); } }
    c.fillStyle = '#3f1d2e'; c.fillRect(0, 120, VW, 56);
    for (let y = 122; y < 176; y += 6) for (let x = (y / 6 % 2) * 6; x < VW; x += 12) { c.fillStyle = '#4c2236'; c.fillRect(x, y, 11, 5); }
    c.fillStyle = '#4a5568'; c.fillRect(0, 176, VW, 40); c.fillStyle = '#2d3748'; for (let x = 0; x < VW; x += 24) c.fillRect(x, 176, 1, 40);
    c.fillStyle = '#facc15'; for (let x = 0; x < VW; x += 30) c.fillRect(x, 205, 16, 2);
  } else if (id === 1) { // Harbor dock sunset
    bands(c, ['#3b0764', '#6b21a8', '#be185d', '#ea580c', '#f59e0b', '#fde68a'], 0, 120);
    disc(c, 192, 108, 22, '#fef3c7'); c.fillStyle = '#f59e0b'; for (let y = 96; y < 130; y += 5) c.fillRect(160, y, 64, 1);
    bands(c, ['#1e3a8a', '#1e40af', '#1d4ed8'], 120, 168);
    c.fillStyle = '#111827'; c.fillRect(40, 108, 50, 12); c.fillRect(56, 88, 4, 20); c.fillRect(290, 112, 40, 8); c.fillRect(306, 96, 3, 16);
    c.fillStyle = '#78350f'; c.fillRect(0, 168, VW, 48); c.fillStyle = '#92400e'; for (let y = 170; y < 216; y += 7) c.fillRect(0, y, VW, 5);
    c.fillStyle = '#451a03'; for (let x = 0; x < VW; x += 48) c.fillRect(x, 160, 6, 16);
  } else if (id === 2) { // Rooftop day
    bands(c, ['#38bdf8', '#7dd3fc', '#bae6fd', '#e0f2fe'], 0, 150);
    for (let i = 0; i < 6; i++) { const x = R() * VW | 0, y = 10 + R() * 50 | 0; c.fillStyle = '#fff'; c.fillRect(x, y, 30, 6); c.fillRect(x + 6, y - 4, 16, 4); }
    for (let x = 0; x < VW; x += 30) { const h = 30 + R() * 50 | 0; c.fillStyle = '#94a3b8'; c.fillRect(x, 150 - h, 26, h); c.fillStyle = '#64748b'; for (let wy = 154 - h; wy < 146; wy += 6) c.fillRect(x + 3, wy, 20, 2); }
    c.fillStyle = '#7c2d12'; c.fillRect(300, 70, 34, 40); c.fillStyle = '#9a3412'; c.fillRect(300, 70, 34, 5); c.fillStyle = '#431407'; c.fillRect(304, 110, 3, 40); c.fillRect(327, 110, 3, 40);
    c.fillStyle = '#1f2937'; c.fillRect(30, 90, 90, 40); c.fillStyle = '#f472b6'; c.fillRect(34, 94, 82, 32);
    c.fillStyle = '#57534e'; c.fillRect(0, 150, VW, 66); c.fillStyle = '#44403c'; for (let i = 0; i < 300; i++) c.fillRect(R() * VW | 0, 152 + R() * 64 | 0, 1, 1);
    c.fillStyle = '#a8a29e'; c.fillRect(0, 146, VW, 5);
  } else { // Night market
    bands(c, ['#020617', '#0f172a', '#1e1b4b'], 0, 110);
    for (let x = 0; x < VW; x += 64) { const colA = ['#dc2626', '#16a34a', '#2563eb', '#ca8a04'][(x / 64) % 4];
      c.fillStyle = '#292524'; c.fillRect(x + 4, 104, 56, 64); c.fillStyle = '#fde68a'; c.fillRect(x + 10, 120, 44, 20);
      for (let i = 0; i < 7; i++) { c.fillStyle = i % 2 ? '#fff' : colA; c.fillRect(x + 2 + i * 8, 96, 8, 10); } }
    c.fillStyle = '#44403c'; c.fillRect(0, 168, VW, 48); c.fillStyle = '#57534e'; for (let x = 0; x < VW; x += 16) for (let y = 170; y < 216; y += 8) c.fillRect(x + ((y / 8) % 2) * 8, y, 14, 6);
  }
  stageCache[id] = cv; return cv;
}
function drawStage(id, t) {
  ctx.drawImage(stageCache[id] || buildStage(id), 0, 0);
  if (id === 0) { const on = (t >> 4) % 7 !== 0; drawText('ARCADE', 70, 128, 2, on ? '#f0abfc' : '#581c87', 'center', on ? '#86198f' : null); drawText('NOODLES', 300, 132, 2, '#67e8f9', 'center', '#155e75'); crowd(t, 150, ['#1e1036', '#2a1650']); }
  if (id === 1) { ctx.fillStyle = '#93c5fd'; for (let i = 0; i < 14; i++) ctx.fillRect(((i * 53 + t * 0.4) % VW) | 0, 126 + (i * 7) % 40, 8, 1); crowd(t, 156, ['#1e293b', '#334155']); }
  if (id === 2) { drawText('STREET KINGS', 75, 104, 1, '#fff', 'center', '#831843'); crowd(t, 140, ['#475569', '#334155']); }
  if (id === 3) { for (let x = 10; x < VW; x += 28) { const y = 30 + Math.round(Math.sin(t * 0.04 + x) * 2) + (x % 3) * 4; ctx.fillStyle = '#7f1d1d'; ctx.fillRect(x, y, 8, 10); ctx.fillStyle = '#f97316'; ctx.fillRect(x + 1, y + 1, 6, 8); }
    ctx.fillStyle = '#1c1917'; ctx.fillRect(0, 28, VW, 1); crowd(t, 156, ['#1c1917', '#292524']); }
}
function crowd(t, y, cols) {
  for (let i = 0; i < 26; i++) { const x = i * 15 + (i % 2) * 5, b = ((t >> 3) + i) % 6 < 3 ? 0 : 2;
    ctx.fillStyle = cols[i % 2]; ctx.fillRect(x, y + b, 10, 18); disc(ctx, x + 5, y - 3 + b, 4, cols[i % 2]); }
}

// ───────────────────────── Game state ─────────────────────────
const keys = new Set(), pressed = new Set();
let fighters = [], projectiles = [], parts = [], floaters = [];
let hitstop = 0, shake = 0, superFreeze = 0, superUser = null, slowmo = 0, frame = 0, paused = false;
const game = { mode: 'arcade', diff: 'normal', phase: 'menu', round: 1, timer: 99 * 60, wins: [0, 0], announce: null, phaseT: 0, stage: 0, picks: [null, null], ladder: [], ladderIdx: 0 };
const other = (f) => (fighters[0] === f ? fighters[1] : fighters[0]);
const blank = () => ({ left: false, right: false, up: false, down: false, p: false, k: false, s: false, sup: false });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const MAPS = {
  p1solo: { left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], p: ['KeyJ', 'KeyZ'], k: ['KeyK', 'KeyX'], s: ['KeyL', 'KeyC'], sup: ['KeyI', 'KeyV'] },
  p1: { left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'], p: ['KeyJ'], k: ['KeyK'], s: ['KeyL'], sup: ['KeyI'] },
  p2: { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'], p: ['Comma', 'Numpad1'], k: ['Period', 'Numpad2'], s: ['Slash', 'Numpad3'], sup: ['Quote', 'Numpad0'] },
};
const touchDirs = { left: false, right: false, up: false, down: false, block: false };
function readKeys(map, touchSide = -1) {
  const i = blank();
  for (const k of ['left', 'right', 'up', 'down']) i[k] = map[k].some((c) => keys.has(c));
  for (const k of ['p', 'k', 's', 'sup']) i[k] = map[k].some((c) => pressed.has(c));
  if (touchSide >= 0) {
    if (touchDirs.left) i.left = true;
    if (touchDirs.right) i.right = true;
    if (touchDirs.up) i.up = true;
    if (touchDirs.down) i.down = true;
    if (touchDirs.block && fighters[touchSide]) {
      if (fighters[touchSide].face === 1) i.left = true;
      else i.right = true;
    }
  }
  return i;
}

// ───────────────────────── Online 1v1 Multiplayer State ─────────────────────────
function sanitizeRoomCode(raw) {
  return String(raw || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24);
}
function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function pixelSafeName(str, max = 10) {
  return String(str || 'PLAYER').toUpperCase().replace(/[^A-Z0-9 .:!?'/+-]/g, '').trim().slice(0, max) || 'PLAYER';
}
function randomRoomCode() {
  const base = String(session.username || 'sk').replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase() || 'SK';
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${base}-${rand}`;
}
const net = {
  mp: null,
  roomCode: '',
  myId: '',
  peerId: null,
  peerName: 'Opponent',
  isHost: true,
  mySide: 0,
  myFighterId: ROSTER[0].id,
  peerFighterId: ROSTER[0].id,
  myReady: false,
  peerReady: false,
  myRematch: false,
  peerRematch: false,
  rematchBtn: null,
  matchSeq: 0,
  startTimer: null,
  remoteHeld: { left: false, right: false, up: false, down: false },
  remoteEdges: { p: false, k: false, s: false, sup: false },
  lastRemoteInputSeq: 0,
  inputSeq: 0,
  lastSentInputSig: '',
  lastInputSendMs: 0,
  lastStateSendMs: 0,
  matchNames: ['P1', 'P2'],
};
function emitNetSfx(evt) {
  if (game.mode === 'online' && net.isHost && net.mp && net.peerId) {
    net.mp.sendEvent('sk_sfx', evt);
  }
}

function makeFighter(ch, side, ctrl) {
  return { ch, side, ctrl, x: side === 0 ? 130 : 254, y: FLOOR, vx: 0, vy: 0, face: side === 0 ? 1 : -1, hp: ch.hp, maxHp: ch.hp, trail: ch.hp,
    meter: game.round > 1 && fighters[side] ? fighters[side].meter : 0, state: 'idle', st: 0, move: null, inp: blank(), buf: [], fr: 0, combo: 0, comboShow: 0, comboShowT: 0,
    invuln: 0, projInvuln: 0, flash: 0, airAttacked: false, alpha: 1, crouchBlock: false, crouchHit: false, ai: { t: 0, dir: null, dirT: 0, reactCD: 0 }, label: null, labelT: 0, lastHitBy: null };
}

// ───────────────────────── Boxes ─────────────────────────
const airborne = (f) => f.y < FLOOR - 0.5;
function isCrouching(f) {
  if (f.state === 'crouch') return true;
  if (f.state === 'attack' && (f.move.name === 'cp' || f.move.name === 'ck')) return true;
  if (f.state === 'attack' && f.move.N.lowStart && f.move.t <= f.move.N.startup) return true;
  if (f.state === 'blockstun') return f.crouchBlock;
  if (f.state === 'hitstun') return f.crouchHit;
  if (f.state === 'special' && f.move.def.pose === 'slide') return true;
  return false;
}
function hurtbox(f) {
  if (['down', 'getup'].includes(f.state) || (f.state === 'ko' && !airborne(f))) return null;
  const s = f.ch.size, hw = 9 * s, h = (isCrouching(f) ? 34 : airborne(f) ? 46 : 54) * s;
  return { l: f.x - hw, r: f.x + hw, t: f.y - h, b: f.y };
}
function hitbox(f, reach, hy) {
  const s = f.ch.size, x0 = f.x + f.face * reach[0] * s, x1 = f.x + f.face * reach[1] * s;
  return { l: Math.min(x0, x1), r: Math.max(x0, x1), t: f.y - hy[1] * s, b: f.y - hy[0] * s };
}
function overlap(a, b) { return a && b && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t ? { x: (Math.max(a.l, b.l) + Math.min(a.r, b.r)) / 2, y: (Math.max(a.t, b.t) + Math.min(a.b, b.b)) / 2 } : null; }
function tryHit(f, o, reach, hy, h) { const pt = overlap(hitbox(f, reach, hy), hurtbox(o)); return pt ? applyHit(f, o, h, pt) : 'whiff'; }

// ───────────────────────── Effects ─────────────────────────
function spark(pt, kind, color) {
  const n = kind === 'heavy' ? 14 : kind === 'block' ? 6 : 9;
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = 1 + Math.random() * (kind === 'heavy' ? 3.5 : 2.4);
    parts.push({ x: pt.x, y: pt.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 14 + Math.random() * 8, col: kind === 'block' ? '#93c5fd' : (Math.random() < 0.5 ? '#fff' : color || '#fde047'), sz: kind === 'heavy' ? 2 : 1 }); }
  parts.push({ x: pt.x, y: pt.y, vx: 0, vy: 0, life: 6, col: kind === 'block' ? '#bfdbfe' : '#fff', star: kind === 'heavy' ? 9 : 6 });
}
function dust(x, y, n = 5) { for (let i = 0; i < n; i++) parts.push({ x: x + (Math.random() - 0.5) * 16, y, vx: (Math.random() - 0.5) * 1.5, vy: -Math.random() * 0.8, life: 18, col: '#d6d3d1', sz: 2 }); }
// Cartoon pixel blood: drops fly away from the hit and leave small floor splats that fade out.
let stains = [];
let bloodOn = localStorage.getItem('sk_blood') !== '0';
const BLOOD_COLS = ['#dc2626', '#b91c1c', '#ef4444', '#991b1b'];
function bleed(pt, dir, dmg, big = false) {
  if (!bloodOn) return;
  const n = Math.min(26, Math.round(4 + dmg / 10) + (big ? 12 : 0));
  for (let i = 0; i < n; i++) parts.push({ x: pt.x, y: pt.y, vx: dir * (0.6 + Math.random() * 2.6) + (Math.random() - 0.5), vy: -0.6 - Math.random() * 2.4,
    life: 70, col: BLOOD_COLS[(Math.random() * 4) | 0], sz: Math.random() < 0.35 ? 2 : 1, blood: true });
}
function addStain(x) {
  stains.push({ x: Math.round(x), w: 2 + ((Math.random() * 4) | 0), life: 420, col: BLOOD_COLS[(Math.random() * 4) | 0] });
  if (stains.length > 60) stains.shift();
}
function label(f, txt, col = '#fde047') { floaters.push({ x: f.x, y: f.y - 70 * f.ch.size, txt, col, life: 50 }); }

// ───────────────────────── Hit resolution ─────────────────────────
function applyHit(a, d, h, pt) {
  if (d.invuln > 0 || ['down', 'getup', 'fall', 'ko'].includes(d.state)) return 'whiff';
  if (h.projectile && d.projInvuln > 0) return 'whiff';
  // Armored charge: soaks one hit (half damage, no flinch).
  if (d.state === 'special' && d.move?.def?.armor && !d.move.armorUsed && !h.unblockable && d.move.t >= (d.move.def.startup || 0) - 4) {
    d.move.armorUsed = true; d.hp = Math.max(1, d.hp - Math.round(h.dmg * 0.5)); d.flash = 4;
    spark(pt, 'block', '#fde047'); sfx.block(); label(d, 'ARMOR!', '#fde047'); hitstop = Math.max(hitstop, 6);
    emitNetSfx({ k: 'armor', x: Math.round(pt.x), y: Math.round(pt.y), s: d.side });
    return 'armor';
  }
  if (d.state === 'special' && d.move.def.type === 'counter' && d.move.t >= 3 && d.move.t <= d.move.def.window && !h.unblockable) { triggerCounter(d, a, h); return 'counter'; }
  const srcX = h.srcX ?? a.x, dir = srcX > d.x ? -1 : 1;
  const awayHeld = srcX > d.x ? d.inp.left : d.inp.right;
  const crouch = d.inp.down;
  let blocked = ['idle', 'walk', 'crouch', 'blockstun'].includes(d.state) && !airborne(d) && awayHeld && !h.unblockable;
  if (blocked && h.level === 'low' && !crouch) blocked = false;
  if (blocked && h.level === 'overhead' && crouch) blocked = false;
  d.lastHitBy = a;
  if (blocked) {
    const chip = h.chip ? Math.round(h.dmg * 0.18) : 0; d.hp = Math.max(0, d.hp - chip);
    d.state = 'blockstun'; d.st = h.blockstun || 12; d.crouchBlock = crouch; d.vx = dir * (h.push || 2);
    a.meter = Math.min(100, a.meter + h.dmg * 0.05); d.meter = Math.min(100, d.meter + h.dmg * 0.04);
    spark(pt, 'block'); sfx.block(); hitstop = Math.max(hitstop, 4);
    emitNetSfx({ k: 'block', x: Math.round(pt.x), y: Math.round(pt.y) });
    if (d.hp <= 0) ko(d, dir);
    return 'block';
  }
  const scale = Math.max(0.4, 1 - Math.max(0, a.combo - 1) * 0.1), dmg = Math.round(h.dmg * scale);
  d.hp = Math.max(0, d.hp - dmg); a.combo++;
  a.meter = Math.min(100, a.meter + dmg * 0.12); d.meter = Math.min(100, d.meter + dmg * 0.08);
  d.flash = 3; d.alpha = 1; if (d.state !== 'held') d.move = null;
  const wasAir = airborne(d);
  if (d.hp <= 0) ko(d, dir);
  else if (h.hold) { d.state = 'held'; }
  else if (h.knockdown || wasAir || h.launch) { d.state = 'fall'; d.move = null; d.vy = -(h.launch || 3.4); d.vx = dir * ((h.push || 2) * 0.7 + 1); d.y = Math.min(d.y, FLOOR - 1); }
  else { d.state = 'hitstun'; d.st = h.hitstun || 16; d.crouchHit = crouch && !wasAir; d.vx = dir * (h.push || 2); }
  spark(pt, dmg >= 80 ? 'heavy' : 'hit', a.ch.fx); sfx.hit(dmg); bleed(pt, dir, dmg, d.hp <= 0);
  hitstop = Math.max(hitstop, dmg >= 90 ? 9 : dmg >= 55 ? 7 : 5); shake = Math.max(shake, dmg / 25);
  emitNetSfx({ k: 'hit', x: Math.round(pt.x), y: Math.round(pt.y), d: dmg, dir, col: a.ch.fx, big: d.hp <= 0 ? 1 : 0 });
  return 'hit';
}
function ko(d, dir) {
  d.state = 'ko'; d.move = null; d.vy = -4.6; d.vx = dir * 2.2; d.y = Math.min(d.y, FLOOR - 1);
  slowmo = 50; shake = 6; sfx.ko(); emitNetSfx({ k: 'ko' });
}
function triggerCounter(d, a, h) {
  label(d, 'COUNTER!', '#f87171'); sfx.special(); d.invuln = 14; emitNetSfx({ k: 'counter', s: d.side });
  if (h.projectile) { d.move.t = d.move.def.window; return; }
  d.state = 'land'; d.st = 12; d.move = null;
  const pt = { x: (a.x + d.x) / 2, y: a.y - 36 };
  applyHit(d, a, { dmg: 130 * d.ch.power, unblockable: true, knockdown: true, launch: 4, push: 3 }, pt);
}

// ───────────────────────── Actions ─────────────────────────
function seqMatch(buf, seq, win, now) {
  let i = seq.length - 1;
  for (let j = buf.length - 1; j >= 0 && i >= 0; j--) { if (now - buf[j].t > win) break; if (buf[j].d === seq[i]) i--; }
  return i < 0;
}
function canBeThrown(o) { return !airborne(o) && o.invuln <= 0 && ['idle', 'walk', 'crouch', 'attack', 'land'].includes(o.state); }
function tryActions(f, o, specialsOnly = false) {
  const i = f.inp; if (!(i.p || i.k || i.s || i.sup)) return false;
  const fwd = f.face === 1 ? i.right : i.left;
  if ((i.sup || ((i.p || i.k) && seqMatch(f.buf, [2, 3, 6, 2, 3, 6], 30, f.fr))) && f.meter >= 100) return startSpecial(f, o, f.ch.super, true);
  let sp = null;
  if (i.s) sp = i.down ? 2 : fwd ? 1 : (f.face === 1 ? i.left : i.right) ? 3 : 0;
  else if (i.p && seqMatch(f.buf, [6, 2, 3], 16, f.fr)) sp = 1;
  else if (i.p && seqMatch(f.buf, [2, 3, 6], 16, f.fr)) sp = 0;
  else if (i.k && seqMatch(f.buf, [2, 1, 4], 16, f.fr)) sp = 2;
  else if (i.p && seqMatch(f.buf, [2, 1, 4], 16, f.fr)) sp = 3;
  if (sp !== null && f.ch.specials[sp]) return startSpecial(f, o, f.ch.specials[sp], false);
  if (specialsOnly) { if (i.p && f.move?.name === 'sp') return startNormal(f, 'sp'); return false; }
  if (i.p && fwd && Math.abs(o.x - f.x) < 30 && canBeThrown(o)) return startSpecial(f, o, THROW, false);
  const back = f.face === 1 ? i.left : i.right;
  if (i.p) return startNormal(f, i.down && fwd ? 'up' : i.down ? 'cp' : fwd ? 'oh' : 'sp');
  if (i.k) return startNormal(f, i.down ? 'ck' : fwd ? 'fk' : back ? 'bk' : 'sk');
  return false;
}
function startNormal(f, name) { f.state = 'attack'; f.move = { kind: 'normal', name, N: NORMALS[name], t: 0, hitDone: false, hit: false }; f.vx = 0; sfx.whoosh(); emitNetSfx({ k: 'whoosh' }); return true; }
function startDash(f, dir) {
  f.state = 'dash'; f.dashDir = dir; f.st = 0; f.move = null;
  f.vx = f.face * dir * (dir > 0 ? 4 : 3.4) * (f.ch.walk / 1.5 * 0.5 + 0.5);
  if (dir < 0) { f.invuln = 7; f.vy = -2.2; }
  dust(f.x, FLOOR, 4); sfx.whoosh(); emitNetSfx({ k: 'whoosh' });
}
function startSpecial(f, o, def, isSuper) {
  if ((def.type === 'proj' || def.type === 'fan' || def.type === 'strike') && projectiles.some((p) => p.owner === f && !p.dead && !p.meteor)) return false;
  f.state = 'special'; f.move = { kind: 'special', def, t: 0, hits: 0, cd: 0, done: false, phase: 0, t2: 0 }; f.vx = 0;
  if (isSuper) { f.meter = 0; superFreeze = 36; superUser = f; sfx.super(); label(f, def.name, '#facc15'); emitNetSfx({ k: 'super', s: f.side, txt: def.name }); }
  else { if (!def.isThrow) { label(f, def.name, '#fff'); sfx.special(); emitNetSfx({ k: 'special', s: f.side, txt: def.name }); } f.meter = Math.min(100, f.meter + 2); }
  return true;
}
function endMove(f, rec = 0) {
  // If the fighter was hit/countered/grabbed during their move, don't overwrite that state.
  if (f.state !== 'special' && f.state !== 'attack') { if (f.state !== 'held') f.move = null; return; }
  f.move = null; f.vx = 0; f.alpha = 1;
  if (airborne(f)) { f.state = 'jump'; f.vy = Math.max(0, f.vy); f.airAttacked = true; return; }
  if (rec > 0) { f.state = 'land'; f.st = rec; } else f.state = 'idle';
}

function specialStep(f, o) {
  if (!f.move || !f.move.def) { f.move = null; f.state = airborne(f) ? 'jump' : 'idle'; return; }
  const m = f.move, d = m.def, s = f.ch.size, pw = f.ch.power; m.t++; if (m.cd > 0) m.cd--;
  const grav = () => { f.vy += f.ch.grav; f.x += f.vx; f.y += f.vy; };
  switch (d.type) {
    case 'proj':
      if (m.t === d.startup) projectiles.push({ owner: f, x: f.x + f.face * 18 * s, y: f.y - d.y * s, vx: f.face * d.speed, vy: d.vy || 0, grav: d.grav || 0, w: d.w, h: d.h, dmg: d.dmg * pw, hits: d.hits || 1, cd: 0, shape: d.shape, color: d.color, level: d.level || 'mid', t: 0 });
      if (m.t >= d.startup + d.recovery) endMove(f);
      break;
    case 'fan': // three-way spread shot
      if (m.t === d.startup) for (const vy of [-0.7, 0, 0.7]) projectiles.push({ owner: f, x: f.x + f.face * 18 * s, y: f.y - d.y * s, vx: f.face * d.speed, vy, grav: 0, w: d.w, h: d.h, dmg: d.dmg * pw, hits: 1, cd: 0, shape: d.shape, color: d.color, level: 'mid', t: 0 });
      if (m.t >= d.startup + d.recovery) endMove(f);
      break;
    case 'strike': // telegraphed hit that lands on the opponent's spot from above/below
      if (m.t === d.startup) projectiles.push({ owner: f, x: clamp(o.x, 10, VW - 10), y: FLOOR - 30, vx: 0, vy: 0, grav: 0, w: 18, h: 60, dmg: d.dmg * pw, hits: 1, cd: 0, shape: d.style || 'bolt', color: d.color, level: 'mid', t: 0, strike: true, warn: d.warn });
      if (m.t >= d.startup + d.recovery) endMove(f);
      break;
    case 'rise':
      if (m.t === d.startup) { f.vy = -d.vy; f.vx = f.face * d.vx; f.invuln = d.inv; }
      if (m.t >= d.startup) {
        grav();
        if (m.hits < d.hits && m.cd <= 0 && f.vy < 1) { const last = m.hits === d.hits - 1;
          const r = tryHit(f, o, [0, 20], [16, 72], { dmg: d.dmg * pw, hitstun: 20, blockstun: 10, push: 1.5, level: 'mid', knockdown: last, launch: last ? 5 : 0, chip: true });
          if (r !== 'whiff') { m.hits++; m.cd = 5; } }
        if (m.t > d.startup + 2 && f.y >= FLOOR) { f.y = FLOOR; dust(f.x, FLOOR); endMove(f, d.recovery); }
      }
      break;
    case 'dash':
      if (m.t >= d.startup && m.t < d.startup + d.dur) {
        if (!m.done) f.x += f.face * d.speed;
        if (d.leap) f.y = FLOOR - Math.sin(Math.PI * (m.t - d.startup) / d.dur) * d.leap;
        if (!m.done) { const r = tryHit(f, o, [0, 26], d.pose === 'slide' ? [0, 12] : [14, 50], { dmg: d.dmg * pw, hitstun: 22, blockstun: 14, push: 3, level: d.level, knockdown: d.knockdown, chip: true }); if (r !== 'whiff') m.done = true; }
      }
      if (m.t >= d.startup + d.dur) { f.y = FLOOR; endMove(f, d.recovery); }
      break;
    case 'spin':
      if (m.t >= d.startup && m.t < d.startup + d.dur) {
        f.x += f.face * d.speed; f.y = FLOOR - Math.min(d.lift, (m.t - d.startup) * 2); f.projInvuln = 2;
        if (m.hits < d.hits && m.cd <= 0) { const last = m.hits === d.hits - 1;
          const r = tryHit(f, o, [-22, 25], [22, 42], { dmg: d.dmg * pw, hitstun: 18, blockstun: 10, push: 1.4, level: 'mid', knockdown: last, chip: true });
          if (r !== 'whiff') { m.hits++; m.cd = 7; } }
      }
      if (m.t >= d.startup + d.dur) { f.y = FLOOR; endMove(f, d.recovery); }
      break;
    case 'flurry':
      if (m.t >= d.startup && m.t < d.startup + d.dur && m.hits < d.hits && (m.t - d.startup) % d.interval === 0) {
        const last = m.hits === d.hits - 1;
        const r = tryHit(f, o, [4, d.reach], d.kick ? [16, 42] : [30, 50], { dmg: d.dmg * pw, hitstun: 14, blockstun: 8, push: last ? 3 : 0.6, level: 'mid', knockdown: last, chip: true });
        if (r !== 'whiff') m.hits++;
      }
      if (m.t >= d.startup + d.dur) endMove(f, d.recovery);
      break;
    case 'grab':
      if (m.phase === 0) {
        if (m.t === d.startup) {
          if (Math.abs(o.x - f.x) <= d.range * s && canBeThrown(o)) { m.phase = 1; o.state = 'held'; o.move = null; o.vx = 0; o.vy = 0; sfx.whoosh(); }
          else if (d.isThrow) { endMove(f); startNormal(f, 'sp'); return; }
        }
        if (m.phase === 0 && m.t >= d.startup + d.whiff) endMove(f);
      } else {
        if (o.state !== 'held') { endMove(f, 10); break; }
        m.t2++; const fr = m.t2 / d.hold;
        if (d.style === 'toss') { o.x = f.x + f.face * (16 - 34 * fr) * s; o.y = FLOOR - Math.sin(fr * Math.PI) * 30; }
        else if (d.style === 'multi') { o.x = f.x + f.face * 14 * s; o.y = FLOOR - Math.abs(Math.sin(fr * Math.PI * 3)) * 42;
          if (m.t2 % Math.round(d.hold / 3) === 0 && m.t2 < d.hold) { shake = 5; dust(o.x, FLOOR, 8); const hp = o.hp; o.hp = Math.max(1, o.hp - Math.round(d.dmg * 0.15)); if (hp !== o.hp) { spark({ x: o.x, y: FLOOR - 10 }, 'heavy', f.ch.fx); sfx.hit(90); } } }
        else { o.x = f.x + f.face * 14 * s; o.y = FLOOR - Math.sin(Math.min(1, fr * 1.4) * Math.PI) * 38; }
        if (m.t2 >= d.hold) {
          o.y = FLOOR; if (d.style === 'toss') o.x = clamp(o.x, 12, VW - 12);
          const dmg = d.style === 'multi' ? d.dmg * 0.55 : d.dmg;
          applyHit(f, o, { dmg: dmg * pw, unblockable: true, knockdown: true, launch: 2.5, push: 2, srcX: d.style === 'toss' ? f.x + f.face * 40 : f.x }, { x: o.x, y: FLOOR - 20 });
          dust(o.x, FLOOR, 10); shake = 6; endMove(f, 14);
        }
      }
      break;
    case 'teleport':
      f.invuln = 2;
      f.alpha = m.t < 12 ? 1 - m.t / 12 : m.t < 24 ? (m.t - 12) / 12 : 1;
      if (m.t === 12) { let nx = o.x + (o.x > f.x ? 28 : -28); if (nx < 14 || nx > VW - 14) nx = o.x + (o.x > f.x ? -28 : 28); f.x = clamp(nx, 14, VW - 14); f.face = o.x >= f.x ? 1 : -1; }
      if (m.t >= 24) endMove(f, d.recovery);
      break;
    case 'counter':
      if (m.t >= d.window + d.recovery) endMove(f);
      break;
    case 'dive':
      if (m.t === d.startup) { f.vy = -d.vy; f.vx = f.face * 1; }
      if (m.t >= d.startup) {
        if (m.phase === 0 && m.t >= d.startup + d.up) { m.phase = 1; f.vx = f.face * d.dvx; f.vy = d.dvy; }
        if (m.phase === 1) { f.x += f.vx; f.y += f.vy; if (!m.done) { const r = tryHit(f, o, [0, 22], [-6, 18], { dmg: d.dmg * pw, hitstun: 20, blockstun: 12, push: 2, level: 'overhead', chip: true }); if (r !== 'whiff') { m.done = true; m.phase = 2; f.vx = -f.face * 1.6; f.vy = -3.2; } } }
        else grav();
        if (f.y >= FLOOR && m.t > d.startup + 2) { f.y = FLOOR; dust(f.x, FLOOR); endMove(f, d.recovery); }
      }
      break;
    case 'slam':
      if (m.t === d.startup) { shake = 6; dust(f.x - 30, FLOOR, 8); dust(f.x + 30, FLOOR, 8); sfx.hit(100);
        for (let k = -1; k <= 1; k += 2) parts.push({ x: f.x, y: FLOOR - 3, vx: k * 3, vy: 0, life: 20, col: '#d6d3d1', wave: true });
        if (!airborne(o) && Math.abs(o.x - f.x) < d.range * s) applyHit(f, o, { dmg: d.dmg * pw, hitstun: 20, blockstun: 14, push: 3, level: 'low', knockdown: true, chip: true, srcX: f.x }, { x: o.x, y: FLOOR - 4 }); }
      if (m.t >= d.startup + d.recovery) endMove(f);
      break;
    case 'aura':
      if (m.t >= d.startup && m.t < d.startup + d.dur) {
        if (frame % 2 === 0) { const a = Math.random() * 6.28; parts.push({ x: f.x + Math.cos(a) * d.radius, y: f.y - 28 + Math.sin(a) * d.radius * 0.8, vx: 0, vy: 0, life: 6, col: d.color, sz: 2 }); }
        if (m.hits < d.hits && (m.t - d.startup) % d.interval === 0 && Math.abs(o.x - f.x) < d.radius * s + 8 && o.y > f.y - 70) {
          const last = m.hits === d.hits - 1; const r = applyHit(f, o, { dmg: d.dmg * pw, hitstun: 14, blockstun: 8, push: last ? 3 : 0.8, level: 'mid', knockdown: last, chip: true }, { x: o.x, y: o.y - 28 }); if (r !== 'whiff') m.hits++; }
      }
      if (m.t >= d.startup + d.dur + d.recovery) endMove(f);
      break;
    case 'flame':
      if (m.t >= d.startup && m.t < d.startup + d.dur) {
        for (let k = 0; k < 2; k++) parts.push({ x: f.x + f.face * 18, y: f.y - 38 + (Math.random() - 0.5) * 6, vx: f.face * (2.5 + Math.random() * 1.5), vy: (Math.random() - 0.5) * 0.8, life: 14, col: Math.random() < 0.5 ? '#f97316' : '#fde047', sz: 3 });
        if (m.hits < d.hits && (m.t - d.startup) % d.interval === 0) { const r = tryHit(f, o, [10, d.reach], [26, 48], { dmg: d.dmg * pw, hitstun: 14, blockstun: 9, push: 1.2, level: 'mid', knockdown: m.hits === d.hits - 1, chip: true }); if (r !== 'whiff') m.hits++; }
      }
      if (m.t >= d.startup + d.dur + d.recovery) endMove(f);
      break;
    case 'beam':
      if (m.t >= d.startup && m.t < d.startup + d.dur) {
        shake = Math.max(shake, 1.5);
        const hb = hurtbox(o), by0 = f.y - 50 * s, by1 = f.y - 28 * s;
        if (m.hits < d.hits && (m.t - d.startup) % d.interval === 0 && hb && Math.sign(o.x - f.x) === f.face && hb.t < by1 && hb.b > by0) {
          const last = m.hits === d.hits - 1; const r = applyHit(f, o, { dmg: d.dmg, hitstun: 12, blockstun: 8, push: last ? 4 : 0.5, level: 'mid', chip: true, knockdown: last, launch: last ? 5 : 0 }, { x: o.x - f.face * 8, y: (by0 + by1) / 2 });
          if (r !== 'whiff') m.hits++; }
      }
      if (m.t >= d.startup + d.dur + 20) endMove(f);
      break;
    case 'rush':
      if (m.phase === 0) {
        if (m.t >= d.startup && m.t < d.startup + d.dur) { f.x += f.face * d.speed;
          const r = tryHit(f, o, [0, 26], [10, 50], { dmg: 40, hitstun: 30, blockstun: 16, push: 2, level: 'mid', chip: true });
          if (r === 'hit' && o.state !== 'ko') { m.phase = 1; m.t2 = 0; o.state = 'held'; } else if (r === 'block') endMove(f, 18); }
        if (m.phase === 0 && m.t >= d.startup + d.dur) endMove(f, 22);
      } else {
        if (o.state !== 'held' && o.state !== 'hitstun') { endMove(f, 10); break; }
        m.t2++; o.x = clamp(f.x + f.face * 22 * s, 12, VW - 12); o.y = FLOOR;
        if (m.t2 % 5 === 0 && m.t2 < 50) { applyHit(f, o, { dmg: d.dmg, hold: true, unblockable: true }, { x: o.x - f.face * 6, y: o.y - 30 - Math.random() * 15 }); if (o.state === 'ko') { endMove(f, 10); break; } o.state = 'held'; }
        if (m.t2 >= 54) { o.state = 'hitstun'; applyHit(f, o, { dmg: 90, unblockable: true, knockdown: true, launch: 6, push: 4 }, { x: o.x, y: o.y - 40 }); endMove(f, 16); }
      }
      break;
    case 'meteor':
      if (m.t >= d.startup && m.t < d.startup + d.count * 7 && (m.t - d.startup) % 7 === 0)
        projectiles.push({ owner: f, x: clamp(o.x + (Math.random() - 0.5) * 80, 10, VW - 10), y: -12, vx: 0, vy: 3.4 + Math.random(), grav: 0, w: 12, h: 12, dmg: d.dmg, hits: 1, cd: 0, shape: d.shape, color: '#f97316', level: 'high', t: 0, meteor: true });
      if (m.t >= d.startup + d.count * 7 + 10) endMove(f);
      break;
  }
}

// ───────────────────────── Fighter step ─────────────────────────
// Safety net: if a fighter sits in a non-neutral state far longer than any move can last, recover them.
const STATE_LIMITS = { held: 110, special: 220, attack: 80, hitstun: 150, blockstun: 150, land: 60, jump: 200, fall: 160, down: 80, getup: 40, dash: 40 };
function recoverFighter(f) {
  f.state = 'idle'; f.move = null; f.st = 0; f.vx = 0; f.vy = 0; f.y = FLOOR; f.alpha = 1; f.invuln = 20; f.airAttacked = false;
}
function watchdog(f) {
  if (!Number.isFinite(f.x)) f.x = f.side === 0 ? 130 : 254;
  if (!Number.isFinite(f.y)) f.y = FLOOR;
  if (!Number.isFinite(f.vx)) f.vx = 0;
  if (!Number.isFinite(f.vy)) f.vy = 0;
  if (!Number.isFinite(f.st)) f.st = 0;
  if (f.y > FLOOR) f.y = FLOOR;
  // A grounded state while floating in the air = frozen mid-air. Make them drop back down.
  if (airborne(f) && ['idle', 'walk', 'crouch', 'land', 'getup', 'down'].includes(f.state)) { f.state = 'jump'; f.move = null; f.vy = Math.max(0, f.vy); f.vx = 0; f.airAttacked = true; }
  if (airborne(f) && (f.state === 'hitstun' || f.state === 'blockstun')) { f.state = 'fall'; f.vy = Math.max(0, f.vy); }
  // Attack/special with a missing move object would crash rendering — reset it.
  if ((f.state === 'attack' && !f.move?.N) || (f.state === 'special' && !f.move?.def)) { f.move = null; f.state = airborne(f) ? 'jump' : 'idle'; f.airAttacked = true; }
  if (f.state !== f.wdState) { f.wdState = f.state; f.wdT = 0; return; }
  f.wdT = (f.wdT || 0) + 1;
  const lim = STATE_LIMITS[f.state];
  if (lim && f.wdT > lim && f.hp > 0) { recoverFighter(f); f.wdState = 'idle'; f.wdT = 0; }
  // Grounded but stuck in an airborne state with no vertical motion
  if ((f.state === 'jump' || f.state === 'fall') && f.y >= FLOOR - 0.5 && f.vy === 0 && f.wdT > 3) {
    if (f.state === 'fall') { f.state = 'down'; f.st = 40; } else recoverFighter(f);
  }
}
function stepFighter(f, o) {
  f.fr++;
  const i = f.inp, fwd = f.face === 1 ? i.right : i.left, back = f.face === 1 ? i.left : i.right;
  const dx = fwd && !back ? 1 : back && !fwd ? -1 : 0, dy = i.up ? 1 : i.down ? -1 : 0, dn = 5 + dx + dy * 3;
  if (!f.buf.length || f.buf[f.buf.length - 1].d !== dn) { f.buf.push({ d: dn, t: f.fr }); if (f.buf.length > 20) f.buf.shift(); }
  if (f.invuln > 0) f.invuln--; if (f.projInvuln > 0) f.projInvuln--; if (f.flash > 0) f.flash--;
  if (!['hitstun', 'fall', 'held'].includes(o.state) && f.combo > 0) { if (f.combo >= 2) { f.comboShow = f.combo; f.comboShowT = 60; } f.combo = 0; }
  if (f.comboShowT > 0) f.comboShowT--;
  const locked = game.phase !== 'fight';
  const faceOpp = () => { f.face = o.x >= f.x ? 1 : -1; };

  switch (f.state) {
    case 'idle': case 'walk': case 'crouch': {
      faceOpp();
      if (locked) { f.state = 'idle'; break; }
      if (tryActions(f, o)) break;
      // Double-tap → / ← to dash or backdash
      if (f.buf.length >= 3) { const b3 = f.buf.slice(-3);
        if (b3[2].t === f.fr && f.fr - b3[0].t <= 14 && b3[1].d === 5) {
          if (b3[0].d === 6 && b3[2].d === 6) { startDash(f, 1); break; }
          if (b3[0].d === 4 && b3[2].d === 4) { startDash(f, -1); break; } } }
      if (i.up) { f.state = 'jump'; f.vy = -f.ch.jumpV; f.vx = dx * f.face * f.ch.jumpX; f.airAttacked = false; sfx.jump(); break; }
      if (i.down) { f.state = 'crouch'; break; }
      if (dx) { f.state = 'walk'; f.x += dx * f.face * f.ch.walk * (dx < 0 ? 0.8 : 1); } else f.state = 'idle';
      break;
    }
    case 'jump':
      f.vy += f.ch.grav; f.x += f.vx; f.y += f.vy;
      if (f.move) { const m = f.move, N = m.N; m.t++;
        if (!m.hitDone && m.t > N.startup && m.t <= N.startup + N.active) { const r = tryHit(f, o, N.reach, N.hy, { ...N, dmg: N.dmg * f.ch.power }); if (r !== 'whiff') m.hitDone = true; }
        if (m.t > N.startup + N.active + N.recovery) f.move = null; }
      else if (!locked && !f.airAttacked && (i.p || i.k)) { const an = i.p && i.down ? 'jd' : i.k ? 'jk' : 'jp'; f.move = { kind: 'normal', name: an, N: NORMALS[an], t: 0 }; f.airAttacked = true; sfx.whoosh(); }
      if (f.y >= FLOOR) { f.y = FLOOR; f.vy = 0; f.vx = 0; f.move = null; f.state = 'land'; f.st = 3; dust(f.x, FLOOR, 3); }
      break;
    case 'attack': {
      const m = f.move, N = m.N; m.t++;
      if (N.lunge && !m.hitDone && m.t <= N.startup + N.active) f.x += f.face * N.lunge;
      if (!m.hitDone && m.t > N.startup && m.t <= N.startup + N.active) { const r = tryHit(f, o, N.reach, N.hy, { ...N, dmg: N.dmg * f.ch.power }); if (r !== 'whiff') { m.hitDone = true; m.hit = true; } }
      if (f.state !== 'attack') break; // got countered during the swing
      if (m.hit && !locked && tryActions(f, o, true)) break;
      if (m.t >= N.startup + N.active + N.recovery) endMove(f);
      break;
    }
    case 'special': specialStep(f, o); break;
    case 'hitstun': case 'blockstun': {
      f.st--; const nx = f.x + f.vx; f.x = clamp(nx, 12, VW - 12);
      if (nx !== f.x && f.lastHitBy && !airborne(f.lastHitBy)) f.lastHitBy.x -= (nx - f.x);
      f.vx *= 0.82; if (f.st <= 0) { f.state = i.down ? 'crouch' : 'idle'; f.vx = 0; }
      break;
    }
    case 'fall': case 'ko':
      // Keep falling until truly on the floor (the old check left fighters hovering <0.5px above it, frozen)
      if (f.y < FLOOR || f.vy < 0) { f.vy += 0.3; f.x += f.vx; f.y += f.vy; }
      if (f.y >= FLOOR - 0.5 && f.vy >= 0) { f.y = FLOOR;
        // Bounce once off the floor on a hard landing for extra impact
        if (f.vy > 3.2 && !f.bounced) { f.bounced = true; f.vy = -f.vy * 0.35; f.y = FLOOR - 1; dust(f.x, FLOOR, 10); shake = Math.max(shake, 3); sfx.hit(60); break; }
        f.bounced = false;
        if (f.vy > 1) { dust(f.x, FLOOR, 8); shake = Math.max(shake, 2); } f.vy = 0; f.vx = 0; if (f.state === 'fall') { f.state = 'down'; f.st = 40; } }
      break;
    case 'dash':
      f.st++; f.x += f.vx; f.vx *= 0.9;
      if (f.dashDir < 0) { f.vy += 0.32; f.y = Math.min(FLOOR, f.y + f.vy); }
      if (f.st % 4 === 0) dust(f.x - f.face * f.dashDir * 6, FLOOR, 1);
      if (f.st >= 16) { f.state = 'idle'; f.y = FLOOR; f.vy = 0; f.vx = 0; }
      break;
    case 'down': f.st--; if (f.st <= 0) { f.state = 'getup'; f.st = 14; } break;
    case 'getup': f.st--; if (f.st <= 0) { f.state = 'idle'; f.invuln = 6; } break;
    case 'land': f.st--; if (f.st <= 0) f.state = 'idle'; break;
    case 'held': {
      // Only stay held while the opponent is actively performing a grab/rush on us.
      const hm = o.move;
      const holding = o.state === 'special' && hm && hm.def && (hm.def.type === 'grab' || hm.def.type === 'rush') && hm.phase === 1;
      if (!holding) { f.state = 'fall'; f.vy = -2; f.vx = 0; f.y = Math.min(f.y, FLOOR - 1); }
      break;
    }
    case 'win': break;
  }
  f.x = clamp(f.x, 12, VW - 12);
  watchdog(f);
  if (f.hp < f.trail) f.trail = Math.max(f.hp, f.trail - 4);
}

function separate(a, b) {
  if (a.state === 'held' || b.state === 'held' || Math.abs(a.y - b.y) > 40) return;
  const minD = 9 * a.ch.size + 9 * b.ch.size, d = b.x - a.x;
  if (Math.abs(d) < minD) { const push = (minD - Math.abs(d)) / 2, sgn = d === 0 ? (a.side === 0 ? 1 : -1) : Math.sign(d); a.x -= sgn * push; b.x += sgn * push;
    if (a.x < 12) { b.x += 12 - a.x; a.x = 12; } if (b.x < 12) { a.x += 12 - b.x; b.x = 12; } if (a.x > VW - 12) { b.x -= a.x - (VW - 12); a.x = VW - 12; } if (b.x > VW - 12) { a.x -= b.x - (VW - 12); b.x = VW - 12; } }
}

function stepProjectiles() {
  for (const p of projectiles) {
    if (p.dead) continue;
    if (p.strike) { // warning marker, then a short active column at that spot
      p.t++;
      if (p.t === p.warn) { sfx.hit(85); shake = Math.max(shake, 3); for (let k = 0; k < 8; k++) parts.push({ x: p.x + (Math.random() - 0.5) * 14, y: FLOOR - 2, vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 3, life: 16, col: p.color, sz: 2 }); }
      if (p.t >= p.warn && p.t < p.warn + 8 && !p.hitDone) { const so = other(p.owner), spt = overlap({ l: p.x - 9, r: p.x + 9, t: 0, b: FLOOR }, hurtbox(so));
        if (spt) { const r = applyHit(p.owner, so, { dmg: p.dmg, hitstun: 22, blockstun: 14, push: 1.5, level: 'mid', chip: true, projectile: true, knockdown: true, launch: 4, srcX: p.x }, spt); if (r !== 'whiff') p.hitDone = true; } }
      if (p.t > p.warn + 12) p.dead = true;
      continue;
    }
    p.t++; p.vy += p.grav; p.x += p.vx; p.y += p.vy; if (p.cd > 0) p.cd--;
    if ((p.grav || p.meteor) && p.y >= FLOOR - p.h / 2) { p.dead = true; dust(p.x, FLOOR, 6); continue; }
    if (p.x < -30 || p.x > VW + 30 || p.t > 400) { p.dead = true; continue; }
    const pb = { l: p.x - p.w / 2, r: p.x + p.w / 2, t: p.y - p.h / 2, b: p.y + p.h / 2 };
    for (const q of projectiles) { if (q === p || q.dead || q.owner === p.owner || q.meteor || p.meteor || q.strike) continue;
      if (overlap(pb, { l: q.x - q.w / 2, r: q.x + q.w / 2, t: q.y - q.h / 2, b: q.y + q.h / 2 })) { p.hits--; q.hits--; spark({ x: (p.x + q.x) / 2, y: p.y }, 'hit', '#fff'); sfx.block(); if (p.hits <= 0) p.dead = true; if (q.hits <= 0) q.dead = true; } }
    if (p.dead || p.cd > 0) continue;
    const o = other(p.owner), pt = overlap(pb, hurtbox(o));
    if (pt) { const r = applyHit(p.owner, o, { dmg: p.dmg, hitstun: 18, blockstun: 14, push: 2.4, level: p.level, chip: true, projectile: true, srcX: p.x - p.vx * 4 }, pt);
      if (r !== 'whiff') { p.hits--; p.cd = 12; if (p.hits <= 0) p.dead = true; } }
  }
  projectiles = projectiles.filter((p) => !p.dead);
}

// ───────────────────────── CPU AI ─────────────────────────
function specialIdx(f, types) { return f.ch.specials.findIndex((s) => types.includes(s.type)); }
function pressSpecial(f, inp, idx) { inp.s = true; const tw = f.face === 1 ? 'right' : 'left', aw = f.face === 1 ? 'left' : 'right'; if (idx === 1) inp[tw] = true; if (idx === 2) inp.down = true; if (idx === 3) inp[aw] = true; }
function aiInput(f, o) {
  const D = DIFFS[game.diff], ai = f.ai, inp = blank(), R = Math.random, dist = Math.abs(o.x - f.x);
  const tw = o.x > f.x ? 'right' : 'left', aw = tw === 'right' ? 'left' : 'right';
  const bonus = (game.mode === 'arcade' ? game.ladderIdx * 0.03 : 0) + (f.ch.boss ? 0.15 : 0);
  if (ai.reactCD > 0) ai.reactCD--;
  if (ai.dirT > 0) { ai.dirT--; Object.assign(inp, ai.dir); }
  if (game.phase !== 'fight') return inp;
  const oAtk = (o.state === 'attack' && o.move?.N && o.move.t <= o.move.N.startup + 2) || (o.state === 'special' && (o.move?.t ?? 99) < 14) || (o.state === 'jump' && o.vy > -3 && dist < 60);
  const proj = projectiles.find((p) => p.owner === o && !p.meteor && Math.sign(f.x - p.x) === Math.sign(p.vx) && Math.abs(f.x - p.x) < 110);
  const ready = ['idle', 'walk', 'crouch', 'blockstun'].includes(f.state);
  if (ready && ai.reactCD <= 0 && ((oAtk && dist < 80) || proj)) {
    ai.reactCD = D.think;
    if (R() < D.block + bonus) { const low = (o.move?.name === 'ck') || proj?.level === 'low' || o.move?.def?.level === 'low' || o.move?.def?.type === 'slam'; ai.dir = { ...blank(), [aw]: true, down: low && !(o.state === 'jump') }; ai.dirT = 20; return Object.assign(inp, ai.dir); }
    if (proj && R() < D.react) { ai.dir = { ...blank(), up: true, [tw]: true }; ai.dirT = 3; return Object.assign(inp, ai.dir); }
  }
  if (f.state === 'attack' && f.move.hit && R() < D.combo) { const idx = specialIdx(f, ['flurry', 'dash', 'proj', 'rise', 'spin', 'flame']); if (idx >= 0) pressSpecial(f, inp, idx); return inp; }
  if (f.state === 'jump' && !f.airAttacked && dist < 50 && f.vy > 0) { inp.k = true; return inp; }
  if (!['idle', 'walk', 'crouch'].includes(f.state)) return inp;
  if (o.state === 'jump' && dist < 70 && R() < D.aa * 0.25) { const idx = specialIdx(f, ['rise']); if (idx >= 0 && R() < 0.5) pressSpecial(f, inp, idx); else { inp.down = true; inp[tw] = true; inp.p = true; } return inp; }
  if (f.meter >= 100 && R() < 0.03) { const t = f.ch.super.type; if (t === 'beam' || t === 'meteor' || (t === 'rush' && dist < 150) || (t === 'grab' && dist < 40)) { inp.sup = true; return inp; } }
  if (--ai.t > 0) return inp;
  ai.t = D.think + (R() * 10 | 0);
  const r = R(), pi = specialIdx(f, ['proj', 'strike', 'fan']);
  if (dist > 130) {
    if (pi >= 0 && r < 0.45) pressSpecial(f, inp, pi);
    else if (r < 0.6 + D.aggro * 0.2) { ai.dir = { ...blank(), [tw]: true }; ai.dirT = 22; }
    else if (r < 0.75) { ai.dir = { ...blank(), up: true, [tw]: true }; ai.dirT = 3; }
  } else if (dist > 42) {
    const di = specialIdx(f, ['dash', 'dive', 'spin', 'teleport', 'fan']);
    if (r < D.aggro * 0.4) { ai.dir = { ...blank(), [tw]: true }; ai.dirT = 14; }
    else if (r < D.aggro * 0.4 + 0.1) { ai.dir = { ...blank(), up: true, [tw]: true }; ai.dirT = 3; }
    else if (r < D.aggro * 0.4 + 0.2 && f.state !== 'crouch') { startDash(f, 1); }
    else if (di >= 0 && r < 0.68) pressSpecial(f, inp, di);
    else if (r < 0.76) pressSpecial(f, inp, (R() * f.ch.specials.length) | 0);
    else if (pi >= 0 && r < 0.84) pressSpecial(f, inp, pi);
    else if (r < 0.9) startDash(f, -1);
    else { ai.dir = { ...blank(), [aw]: true }; ai.dirT = 12; }
  } else {
    const gi = specialIdx(f, ['grab', 'flurry', 'aura', 'flame', 'slam']);
    if (r < 0.12 && canBeThrown(o)) { inp[tw] = true; inp.p = true; }
    else if (gi >= 0 && r < 0.3) pressSpecial(f, inp, gi);
    else if (r < 0.42) inp.p = true;
    else if (r < 0.52) { inp.down = true; inp[tw] = true; inp.p = true; }
    else if (r < 0.62) inp.k = true;
    else if (r < 0.7) { inp[tw] = true; inp.k = true; }
    else if (r < 0.76) { inp[aw] = true; inp.k = true; }
    else if (r < 0.86) { inp.down = true; inp.k = true; }
    else { ai.dir = { ...blank(), [aw]: true, down: R() < 0.5 }; ai.dirT = 16; }
  }
  return inp;
}

// ───────────────────────── Round flow ─────────────────────────
function announce(txt, col = '#facc15', dur = 60, speak = null) {
  game.announce = { txt, col, t: dur, max: dur };
  if (speak) {
    sfx.announce(speak);
    emitNetSfx({ k: 'ann', sp: speak });
  }
}
function startRound() {
  const [a, b] = game.picks;
  fighters = [makeFighter(a.ch, 0, a.ctrl), makeFighter(b.ch, 1, b.ctrl)];
  projectiles = []; parts = []; floaters = []; stains = [];
  game.timer = 99 * 60; game.phase = 'intro'; game.phaseT = 0; hitstop = 0; superFreeze = 0; slowmo = 0;
  const finalRound = game.wins[0] === 1 && game.wins[1] === 1;
  const bossIntro = game.round === 1 && b.ch.boss && b.ctrl === 'cpu';
  if (bossIntro) announce('BOSS FIGHT!', '#facc15', 70, `Here comes ${b.ch.name.toLowerCase()}`);
  else announce(finalRound ? 'FINAL ROUND' : `ROUND ${game.round}`, '#facc15', 70, finalRound ? 'Final round' : `Round ${game.round}`);
  if (game.mode === 'online' && net.isHost) sendHostState(true);
}
function stepGame() {
  game.phaseT++;
  if (game.announce && --game.announce.t <= 0) game.announce = null;
  if (game.phase === 'intro' && game.phaseT === 75) { announce('FIGHT!', '#f87171', 40, 'Fight!'); game.phase = 'fight'; game.phaseT = 0; }
  if (game.phase === 'fight') {
    if (--game.timer <= 0) { game.timer = 0; endRound(true); }
    else if (fighters.some((f) => f.hp <= 0)) endRound(false);
  }
  if (game.phase === 'ko') {
    if (game.phaseT === 80) {
      const w = game.roundWinner;
      if (w >= 0) { const wf = fighters[w]; if (!airborne(wf) && !['ko', 'down', 'fall'].includes(wf.state)) { wf.state = 'win'; wf.move = null; }
        announce(wf.hp === wf.maxHp ? 'PERFECT!' : `${wf.ch.name} WINS`, '#facc15', 90, wf.hp === wf.maxHp ? 'Perfect!' : `${wf.ch.name.toLowerCase()} wins`); }
      else announce('DRAW', '#e5e7eb', 90, 'Draw');
    }
    if (game.phaseT === 190) {
      if (game.wins[0] >= 2 || game.wins[1] >= 2) endMatch();
      else { game.round++; startRound(); }
    }
  }
}
function endRound(timeUp) {
  game.phase = 'ko'; game.phaseT = 0;
  const [a, b] = fighters, ra = a.hp / a.maxHp, rb = b.hp / b.maxHp;
  let w = ra > rb ? 0 : rb > ra ? 1 : -1;
  if (!timeUp) w = a.hp <= 0 && b.hp <= 0 ? -1 : a.hp <= 0 ? 1 : 0;
  game.roundWinner = w;
  if (w >= 0) game.wins[w]++; else { game.wins[0]++; game.wins[1]++; }
  // Perfect round by a human player vs the CPU counts toward unlocks
  if (w >= 0 && fighters[w].ctrl !== 'cpu' && fighters[1 - w].ctrl === 'cpu' && fighters[w].hp === fighters[w].maxHp) { prog.perfects++; saveProg(); }
  announce(timeUp ? 'TIME' : 'K.O.', '#f87171', 75, timeUp ? 'Time' : 'K O');
}

// ───────────────────────── Online Netcode (Host-Authoritative 1v1) ─────────────────────────
function encodeMove(f) {
  if (!f.move) return null;
  if (f.move.kind === 'normal') return [0, f.move.name, f.move.t];
  if (f.move.kind === 'special' && f.move.def) {
    const idx = f.move.def === f.ch.super ? -2 : f.move.def === THROW ? -3 : f.ch.specials.indexOf(f.move.def);
    return [1, idx, f.move.t, f.move.phase || 0];
  }
  return null;
}
function decodeMove(f, mv) {
  if (!Array.isArray(mv)) return null;
  if (mv[0] === 0) {
    const N = NORMALS[mv[1]];
    return N ? { kind: 'normal', name: mv[1], N, t: mv[2] || 0 } : null;
  }
  if (mv[0] === 1) {
    const def = mv[1] === -2 ? f.ch.super : mv[1] === -3 ? THROW : f.ch.specials[mv[1]];
    return def ? { kind: 'special', def, t: mv[2] || 0, phase: mv[3] || 0 } : null;
  }
  return null;
}
function serializeFighter(f) {
  return {
    x: Math.round(f.x * 10) / 10,
    y: Math.round(f.y * 10) / 10,
    vx: Math.round(f.vx * 10) / 10,
    vy: Math.round(f.vy * 10) / 10,
    fc: f.face,
    hp: f.hp,
    tr: Math.round(f.trail),
    mt: Math.round(f.meter),
    st: f.state,
    stt: f.st,
    fr: f.fr,
    fl: f.flash,
    al: Math.round(f.alpha * 100) / 100,
    cb: f.crouchBlock ? 1 : 0,
    ch: f.crouchHit ? 1 : 0,
    dd: f.dashDir || 0,
    cm: f.combo,
    cs: f.comboShow,
    cst: f.comboShowT,
    mv: encodeMove(f),
  };
}
function sendHostState(force = false) {
  if (game.mode !== 'online' || !net.isHost || !net.mp || !net.peerId || fighters.length < 2) return;
  const now = performance.now();
  if (!force && now - net.lastStateSendMs < 40) return; // ~25Hz
  net.lastStateSendMs = now;
  net.mp.sendEvent('sk_state', {
    ms: net.matchSeq,
    f: frame,
    ph: game.phase,
    pt: game.phaseT,
    rd: game.round,
    tm: game.timer,
    w: [game.wins[0], game.wins[1]],
    rw: game.roundWinner ?? -1,
    sf: superFreeze,
    su: superUser ? superUser.side : -1,
    hs: hitstop,
    sm: slowmo,
    an: game.announce ? [game.announce.txt, game.announce.col, game.announce.t, game.announce.max] : null,
    p: [serializeFighter(fighters[0]), serializeFighter(fighters[1])],
    pr: projectiles.map((p) => ({
      o: p.owner?.side ?? 0,
      x: Math.round(p.x * 10) / 10,
      y: Math.round(p.y * 10) / 10,
      vx: Math.round(p.vx * 10) / 10,
      vy: Math.round(p.vy * 10) / 10,
      sh: p.shape,
      cl: p.color,
      t: p.t,
      sk: p.strike ? 1 : 0,
      wr: p.warn || 0,
      mt: p.meteor ? 1 : 0,
    })),
  });
}
function applyHostState(st) {
  if (!st || game.mode !== 'online' || net.isHost || fighters.length < 2) return;
  if (typeof st.ms === 'number' && st.ms !== net.matchSeq) return;
  const prevPhase = game.phase;
  const prevRound = game.round;
  frame = st.f ?? frame;
  game.phase = st.ph || game.phase;
  game.phaseT = st.pt ?? game.phaseT;
  game.round = st.rd ?? game.round;
  game.timer = st.tm ?? game.timer;
  if (Array.isArray(st.w)) game.wins = [st.w[0] || 0, st.w[1] || 0];
  game.roundWinner = st.rw ?? -1;
  superFreeze = st.sf || 0;
  superUser = st.su >= 0 ? fighters[st.su] : null;
  hitstop = st.hs || 0;
  slowmo = st.sm || 0;
  game.announce = Array.isArray(st.an) ? { txt: st.an[0], col: st.an[1], t: st.an[2], max: st.an[3] } : null;
  if (game.round !== prevRound) {
    parts = []; floaters = []; stains = [];
  }
  if (Array.isArray(st.p) && st.p.length === 2) {
    for (let idx = 0; idx < 2; idx++) {
      const f = fighters[idx], pf = st.p[idx];
      if (!f || !pf) continue;
      f.netX = pf.x;
      f.netY = pf.y;
      if (!Number.isFinite(f.x) || Math.abs(f.x - pf.x) > 45 || Math.abs(f.y - pf.y) > 45 || game.round !== prevRound) {
        f.x = pf.x;
        f.y = pf.y;
      }
      f.vx = pf.vx; f.vy = pf.vy; f.face = pf.fc;
      f.hp = pf.hp; f.trail = pf.tr; f.meter = pf.mt;
      f.state = pf.st; f.st = pf.stt; f.fr = pf.fr;
      f.flash = pf.fl; f.alpha = pf.al;
      f.crouchBlock = !!pf.cb; f.crouchHit = !!pf.ch;
      f.dashDir = pf.dd || 0;
      f.combo = pf.cm || 0; f.comboShow = pf.cs || 0; f.comboShowT = pf.cst || 0;
      f.move = decodeMove(f, pf.mv);
    }
  }
  projectiles = Array.isArray(st.pr)
    ? st.pr.map((p) => ({
      owner: fighters[p.o] || fighters[0],
      x: p.x, y: p.y, vx: p.vx, vy: p.vy,
      shape: p.sh, color: p.cl, t: p.t,
      strike: !!p.sk, warn: p.wr || 0, meteor: !!p.mt,
    }))
    : [];
  if (game.phase === 'over' && prevPhase !== 'over') {
    endMatch();
  }
}
function handleNetSfx(d) {
  if (!d || game.mode !== 'online' || net.isHost) return;
  if (d.k === 'hit') {
    const pt = { x: d.x ?? VW / 2, y: d.y ?? FLOOR - 30 };
    spark(pt, (d.d || 0) >= 80 ? 'heavy' : 'hit', d.col || '#fde047');
    sfx.hit(d.d || 50);
    bleed(pt, d.dir || 1, d.d || 50, !!d.big);
    shake = Math.max(shake, (d.d || 40) / 25);
  } else if (d.k === 'block') {
    spark({ x: d.x ?? VW / 2, y: d.y ?? FLOOR - 30 }, 'block');
    sfx.block();
  } else if (d.k === 'armor') {
    spark({ x: d.x ?? VW / 2, y: d.y ?? FLOOR - 30 }, 'block', '#fde047');
    sfx.block();
    if (fighters[d.s]) label(fighters[d.s], 'ARMOR!', '#fde047');
  } else if (d.k === 'counter') {
    if (fighters[d.s]) label(fighters[d.s], 'COUNTER!', '#f87171');
    sfx.special();
  } else if (d.k === 'super') {
    sfx.super();
    if (fighters[d.s] && d.txt) label(fighters[d.s], d.txt, '#facc15');
  } else if (d.k === 'special') {
    sfx.special();
    if (fighters[d.s] && d.txt) label(fighters[d.s], d.txt, '#fff');
  } else if (d.k === 'ko') {
    sfx.ko();
    shake = 6;
  } else if (d.k === 'whoosh') {
    sfx.whoosh();
  } else if (d.k === 'jump') {
    sfx.jump();
  } else if (d.k === 'ann' && d.sp) {
    sfx.announce(d.sp);
  }
}
function sendGuestInput() {
  if (game.mode !== 'online' || net.isHost || !net.mp || !net.peerId) return;
  const i = readKeys(MAPS.p1solo, 1);
  const sig = `${i.left ? 1 : 0}${i.right ? 1 : 0}${i.up ? 1 : 0}${i.down ? 1 : 0}`;
  const hasEdge = i.p || i.k || i.s || i.sup;
  const now = performance.now();
  if (!hasEdge && sig === net.lastSentInputSig && now - net.lastInputSendMs < 100) return;
  net.lastSentInputSig = sig;
  net.lastInputSendMs = now;
  net.mp.sendEvent('sk_input', {
    l: i.left ? 1 : 0, r: i.right ? 1 : 0, u: i.up ? 1 : 0, d: i.down ? 1 : 0,
    p: i.p ? 1 : 0, k: i.k ? 1 : 0, s: i.s ? 1 : 0, sup: i.sup ? 1 : 0,
    seq: ++net.inputSeq,
  });
}

// ───────────────────────── Main loop ─────────────────────────
let acc = 0, last = performance.now();
let errorCount = 0;
function recoverFromError(err) {
  // Never let one bad frame freeze the whole game: log it, un-stick both fighters, keep playing.
  errorCount++;
  console.error('[Street Kings] recovered from error:', err);
  try {
    hitstop = 0; superFreeze = 0; slowmo = 0; superUser = null;
    projectiles = projectiles.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));
    for (const f of fighters) { if (f.state !== 'ko' && f.state !== 'win') recoverFighter(f); }
  } catch { /* ignore */ }
}
function loop(now) {
  requestAnimationFrame(loop);
  acc += Math.min(100, now - last); last = now;
  while (acc >= 1000 / 60) {
    acc -= 1000 / 60;
    const isOnlineActive = game.mode === 'online' && ['intro', 'fight', 'ko'].includes(game.phase);
    if ((!paused || isOnlineActive) && ['intro', 'fight', 'ko'].includes(game.phase)) { try { tick(); } catch (err) { recoverFromError(err); } }
    pressed.clear();
  }
  try { render(); } catch (err) { ctx.restore(); recoverFromError(err); }
}
function tick() {
  if (game.mode === 'online' && !net.isHost) {
    // Guest: send compact inputs and smoothly interpolate authoritative Host snapshots
    sendGuestInput();
    frame++;
    if (superFreeze > 0) superFreeze--;
    if (hitstop > 0) hitstop--;
    if (game.announce && --game.announce.t <= 0) game.announce = null;
    for (const f of fighters) {
      if (Number.isFinite(f.netX)) f.x += (f.netX - f.x) * 0.48;
      if (Number.isFinite(f.netY)) f.y += (f.netY - f.y) * 0.48;
      updateAnim(f);
    }
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy; if (!p.star && !p.wave) p.vy += p.blood ? 0.16 : 0.08; p.life--;
      if (p.blood && p.y >= FLOOR) { if (Math.random() < 0.5) addStain(p.x); p.life = 0; }
    }
    parts = parts.filter((p) => p.life > 0);
    for (const s of stains) s.life--; stains = stains.filter((s) => s.life > 0);
    for (const fl of floaters) { fl.y -= 0.4; fl.life--; } floaters = floaters.filter((f) => f.life > 0);
    return;
  }
  frame++;
  if (superFreeze > 0) { superFreeze--; if (game.mode === 'online') sendHostState(); return; }
  if (hitstop > 0) { hitstop--; if (game.mode === 'online') sendHostState(); return; }
  if (slowmo > 0) { slowmo--; if (slowmo % 3) { if (game.mode === 'online') sendHostState(); return; } }
  for (const f of fighters) {
    if (f.ctrl === 'cpu') f.inp = aiInput(f, other(f));
    else if (f.ctrl === 'net') {
      f.inp = { ...net.remoteHeld, ...net.remoteEdges };
      net.remoteEdges = { p: false, k: false, s: false, sup: false };
    } else {
      f.inp = readKeys(f.ctrl === 'p1' ? (game.mode === '2p' ? MAPS.p1 : MAPS.p1solo) : MAPS.p2, f.ctrl === 'p1' ? f.side : -1);
    }
  }
  stepFighter(fighters[0], fighters[1]); stepFighter(fighters[1], fighters[0]);
  updateAnim(fighters[0]); updateAnim(fighters[1]);
  separate(fighters[0], fighters[1]); stepProjectiles();
  for (const p of parts) {
    p.x += p.vx; p.y += p.vy; if (!p.star && !p.wave) p.vy += p.blood ? 0.16 : 0.08; p.life--;
    if (p.blood && p.y >= FLOOR) { if (Math.random() < 0.5) addStain(p.x); p.life = 0; }
  }
  parts = parts.filter((p) => p.life > 0);
  for (const s of stains) s.life--; stains = stains.filter((s) => s.life > 0);
  for (const fl of floaters) { fl.y -= 0.4; fl.life--; } floaters = floaters.filter((f) => f.life > 0);
  const prevPhase = game.phase;
  stepGame();
  if (game.mode === 'online' && net.isHost) {
    sendHostState(game.phase !== prevPhase);
  }
}

// ───────────────────────── Rendering ─────────────────────────
function poseOf(f) {
  const m = f.move;
  if ((f.state === 'attack' && !m?.N) || (f.state === 'special' && !m?.def)) return ['idle', 1];
  switch (f.state) {
    case 'idle': return [game.phase === 'intro' && game.phaseT < 55 ? 'taunt' : 'idle', 1]; case 'walk': return ['walk', 1]; case 'crouch': return ['crouch', 1];
    case 'dash': return [f.dashDir > 0 ? 'dashf' : 'dashb', 1];
    case 'jump': if (m) { const N = m.N; return [N.pose, m.t < N.startup ? m.t / N.startup : 1]; } return ['jump', 1];
    case 'attack': { const N = m.N, t = m.t, e = t <= N.startup ? t / N.startup : t <= N.startup + N.active ? 1 : 1 - (t - N.startup - N.active) / N.recovery;
      if (N.windup && t < N.startup - 3) return ['lift', 1];
      if (N.lowStart && t < N.startup - 1) return ['crouch', 1];
      return [N.pose, Math.max(0, e)]; }
    case 'hitstun': return [f.crouchHit ? 'chit' : 'hit', 1];
    case 'blockstun': return [f.crouchBlock ? 'cblock' : 'block', 1];
    case 'fall': case 'held': return ['fall', 1];
    case 'ko': return [airborne(f) ? 'fall' : 'down', 1];
    case 'down': return ['down', 1]; case 'getup': return ['crouch', 1]; case 'land': return ['crouch', 1]; case 'win': return ['win', 1];
    case 'special': {
      const d = m.def;
      const ext = (st) => Math.min(1, m.t / Math.max(1, st));
      switch (d.type) {
        case 'proj': return ['push', ext(d.startup)];
        case 'fan': return ['fan', ext(d.startup)];
        case 'rise': return [m.t < d.startup ? 'crouch' : 'rise', 1];
        case 'dash': return [m.t < d.startup ? 'crouch' : d.pose, 1];
        case 'spin': return [m.t < d.startup ? 'crouch' : 'spin', 1];
        case 'flurry': return [d.kick ? 'kickflurry' : 'flurry', 1];
        case 'grab': return [m.phase === 1 ? (d.style === 'toss' ? 'grab' : 'lift') : 'grab', 1];
        case 'counter': return ['counter', 1];
        case 'dive': return [m.t < d.startup ? 'crouch' : m.phase >= 1 ? 'dive' : 'jump', 1];
        case 'slam': return [m.t < d.startup - 6 ? 'lift' : 'slam', 1];
        case 'aura': return ['lift', 1];
        case 'flame': case 'beam': return ['push', ext(d.startup || 1)];
        case 'rush': return [m.phase === 1 ? (d.kick ? 'kickflurry' : 'flurry') : 'dashpunch', 1];
        case 'meteor': return ['rise', 1];
        case 'strike': return ['lift', 1];
        default: return ['idle', 1];
      }
    }
  }
  return ['idle', 1];
}
// ── Animation: smooth pose blending, forward flips, afterimages ──
function blendRate(f) {
  if (f.flash > 0) return 0.85;                                   // snap into hit reactions
  if (f.state === 'attack') { const N = f.move?.N; return N && f.move.t <= N.startup + N.active ? 0.7 : 0.35; }
  if (f.state === 'special' || f.state === 'dash') return 0.6;
  if (f.state === 'fall' || f.state === 'ko' || f.state === 'down') return 0.3;
  if (f.state === 'getup' || f.state === 'land') return 0.28;
  return 0.42;
}
function wantsTrail(f) {
  if (f.state === 'dash') return true;
  if (f.state !== 'special' || !f.move?.def) return false;
  const d = f.move.def;
  return d.trail || ['rise', 'spin', 'dive', 'rush', 'teleport', 'beam', 'meteor'].includes(d.type) || (d.type === 'grab' && f.move.phase === 1) || (f.move.def === f.ch.super);
}
function updateAnim(f) {
  const [pn, e] = poseOf(f);
  let tgt = getPose(pn, e, f.fr);
  // Forward/back flip on diagonal jumps (no attack out)
  if (f.state === 'jump' && !f.move && Math.abs(f.vx) > 0.4) {
    f.airT = (f.airT || 0) + 1;
    const total = (2 * f.ch.jumpV) / f.ch.grav, p = Math.min(1, f.airT / (total * 0.85));
    const dir = Math.sign(f.vx * f.face);
    tgt = rotateJoints(tgt, -dir * p * Math.PI * 2, [0, 32]);
  } else if (f.state !== 'jump') f.airT = 0;
  // Tumbling knockdown
  if ((f.state === 'fall' || (f.state === 'ko' && airborne(f))) && f.vy < 2) tgt = rotateJoints(tgt, Math.min(0.9, (f.tumble = (f.tumble || 0) + 0.06)), [0, 26]);
  else f.tumble = 0;
  const snap = f.state === 'jump' && f.airT > 0;  // flips need exact rotation, no lag
  f.J = snap ? tgt : blendJoints(f.J, tgt, blendRate(f));
  // Afterimage trail
  f.ghosts = f.ghosts || [];
  if (wantsTrail(f) && f.fr % 2 === 0) { f.ghosts.push({ J: f.J, x: f.x, y: f.y, face: f.face, life: 10 }); if (f.ghosts.length > 5) f.ghosts.shift(); }
  for (const g of f.ghosts) g.life--;
  f.ghosts = f.ghosts.filter((g) => g.life > 0);
  // Secret fighters give off a power aura
  if (f.ch.secret && f.fr % 5 === 0 && !['ko', 'down'].includes(f.state)) {
    parts.push({ x: f.x + (Math.random() - 0.5) * 22 * f.ch.size, y: f.y - Math.random() * 56 * f.ch.size, vx: 0, vy: -0.5 - Math.random() * 0.5, life: 16, col: f.ch.fx, sz: 1 });
  }
}
function drawProjectile(p) {
  const x = Math.round(p.x), y = Math.round(p.y);
  if (p.strike) {
    if (p.t < p.warn) { if ((p.t >> 2) % 2) { ctx.fillStyle = p.color; ctx.fillRect(x - 9, FLOOR - 1, 18, 2); ctx.fillRect(x - 1, FLOOR - 7, 2, 4); ctx.fillRect(x - 1, FLOOR - 2, 2, 1); } return; }
    if (p.shape === 'hands') { const rise = Math.min(1, (p.t - p.warn) / 4) * 34;
      for (const k of [-7, 0, 7]) { const top = [x + k * 1.3, FLOOR - rise - Math.abs(7 - Math.abs(k)) * 0.6]; seg(ctx, [x + k, FLOOR], top, 5, OUT); seg(ctx, [x + k, FLOOR], top, 3, p.color); ctx.fillStyle = '#ede9fe'; ctx.fillRect(Math.round(top[0]) - 2, Math.round(top[1]) - 2, 4, 3); } }
    else { let px = x, py = -4; while (py < FLOOR) { const nx = x + (Math.random() - 0.5) * 12, ny = Math.min(FLOOR, py + 14 + Math.random() * 8); seg(ctx, [px, py], [nx, ny], 5, p.color); seg(ctx, [px, py], [nx, ny], 2, '#fff'); px = nx; py = ny; }
      disc(ctx, x, FLOOR - 2, 7, p.color); disc(ctx, x, FLOOR - 2, 4, '#fff'); }
    return;
  }
  if (p.shape === 'bolt') { let px = x - Math.sign(p.vx) * 8; ctx.fillStyle = p.color; for (let k = 0; k < 4; k++) { const nx = px + Math.sign(p.vx) * 4, ny = y + (k % 2 ? 3 : -3); seg(ctx, [px, y + (k % 2 ? -3 : 3)], [nx, ny], 3, p.color); seg(ctx, [px, y + (k % 2 ? -3 : 3)], [nx, ny], 1, '#fff'); px = nx; } }
  else if (p.shape === 'lava') { disc(ctx, x, y, 7, OUT); disc(ctx, x, y, 6, '#7c2d12'); disc(ctx, x - 1, y - 1, 3, '#f97316'); ctx.fillStyle = '#fde047'; ctx.fillRect(x - 2, y - 2, 2, 2);
    if (frame % 2 === 0) parts.push({ x, y, vx: -p.vx * 0.2, vy: -0.4, life: 10, col: '#fb923c', sz: 2 }); }
  else if (p.shape === 'soul') { const fl = (frame >> 2) % 2; disc(ctx, x, y, 7, '#4c1d95'); disc(ctx, x, y, 6, p.color); ctx.fillStyle = p.color; ctx.fillRect(x - Math.sign(p.vx) * 6 - 2, y - 3 + fl, 5, 6);
    ctx.fillStyle = '#1e1b4b'; ctx.fillRect(x - 3, y - 2, 2, 2); ctx.fillRect(x + 1, y - 2, 2, 2); ctx.fillRect(x - 1, y + 2, 2, 1 + fl); }
  else if (p.shape === 'gem') { ctx.fillStyle = OUT; ctx.fillRect(x - 4, y - 1, 9, 3); ctx.fillRect(x - 1, y - 4, 3, 9); ctx.fillStyle = p.color; ctx.fillRect(x - 3, y, 7, 1); ctx.fillRect(x, y - 3, 1, 7); ctx.fillRect(x - 1, y - 1, 3, 3); ctx.fillStyle = '#fff'; ctx.fillRect(x, y - 1, 1, 1); }
  else if (p.shape === 'flame' || p.shape === 'meteor') { disc(ctx, x, y, 6, OUT); disc(ctx, x, y, 5, '#f97316'); disc(ctx, x + Math.sign(p.vx || 1), y, 3, '#fde047');
    if (frame % 2 === 0) parts.push({ x: x - Math.sign(p.vx || 0) * 6, y: y + (p.meteor ? -6 : 0) + (Math.random() - 0.5) * 6, vx: -(p.vx || 0) * 0.2, vy: p.meteor ? -0.5 : 0, life: 8, col: '#fb923c', sz: 2 }); }
  else if (p.shape === 'wave') { for (let k = 0; k < 3; k++) { ctx.fillStyle = k === 1 ? '#ecfeff' : p.color; ctx.fillRect(x - 5 + k * 4, y - 9 + ((frame + k * 3) % 6 < 3 ? 0 : 2), 2, 16); } }
  else if (p.shape === 'rock') { ctx.fillStyle = OUT; ctx.fillRect(x - 8, y - 7, 16, 14); ctx.fillStyle = '#a8a29e'; ctx.fillRect(x - 7, y - 6, 14, 12); ctx.fillStyle = '#78716c'; ctx.fillRect(x - 3, y - 2, 4, 4); }
  else if (p.shape === 'orb') { const r = 6 + (frame >> 2) % 2; disc(ctx, x, y, r + 1, '#831843'); disc(ctx, x, y, r, '#f472b6'); disc(ctx, x, y, r - 3, '#fdf2f8'); }
  else if (p.shape === 'pan') { const a = frame * 0.4; disc(ctx, x, y, 6, OUT); disc(ctx, x, y, 5, '#475569'); seg(ctx, [x, y], [x + Math.cos(a) * 11, y + Math.sin(a) * 11], 2, '#78350f'); }
  else if (p.shape === 'card') { const flip = (frame >> 2) % 2; ctx.fillStyle = OUT; ctx.fillRect(x - 5, y - (flip ? 4 : 2), 10, flip ? 8 : 4); ctx.fillStyle = '#fff'; ctx.fillRect(x - 4, y - (flip ? 3 : 1), 8, flip ? 6 : 2); ctx.fillStyle = '#dc2626'; ctx.fillRect(x - 1, y - 1, 2, 2); }
  else if (p.shape === 'bubble') { const r = 6 + ((frame >> 3) % 2); disc(ctx, x, y, r + 1, '#0c4a6e'); disc(ctx, x, y, r, '#7dd3fc'); disc(ctx, x, y, r - 2, '#bae6fd'); ctx.fillStyle = '#fff'; ctx.fillRect(x - 3, y - 4, 2, 2); }
  else if (p.shape === 'spark') { const k = (frame >> 1) % 2; ctx.fillStyle = p.color; ctx.fillRect(x - 5, y - 1, 10, 2); ctx.fillRect(x - 1, y - 5, 2, 10); ctx.fillStyle = '#fff'; ctx.fillRect(x - 2 + k, y - 2 + k, 3, 3);
    if (frame % 3 === 0) parts.push({ x, y, vx: (Math.random() - 0.5), vy: (Math.random() - 0.5), life: 6, col: p.color, sz: 1 }); }
  else if (p.shape === 'seed') { disc(ctx, x, y, 3, '#365314'); disc(ctx, x, y, 2, p.color); }
  else if (p.shape === 'chili') { const a = frame * 0.5; seg(ctx, [x - Math.cos(a) * 4, y - Math.sin(a) * 2], [x + Math.cos(a) * 4, y + Math.sin(a) * 2], 4, '#7f1d1d'); seg(ctx, [x - Math.cos(a) * 3, y - Math.sin(a) * 2], [x + Math.cos(a) * 3, y + Math.sin(a) * 2], 2, p.color); ctx.fillStyle = '#16a34a'; ctx.fillRect(x - 1, y - 3, 2, 2); }
  else if (p.shape === 'hat') { const hop = Math.abs(Math.sin(p.t * 0.25)) * 4; ctx.fillStyle = '#000'; ctx.fillRect(x - 6, y + 2 - hop, 12, 2); ctx.fillRect(x - 4, y - 6 - hop, 8, 8); ctx.fillStyle = '#facc15'; ctx.fillRect(x - 4, y - hop, 8, 1); }
  else if (p.shape === 'chord') { for (let k = 0; k < 3; k++) { const r = 4 + k * 3 + ((frame >> 1) % 3); ctx.fillStyle = k === 0 ? '#fdf2f8' : p.color; const sx = x + Math.sign(p.vx) * (k * 2);
      ctx.fillRect(sx, y - r, 2, r * 2); } ctx.fillStyle = '#fff'; ctx.fillRect(x - 3, y - 8, 2, 6); ctx.fillRect(x - 3, y - 8, 4, 1); }
  else if (p.shape === 'log') { ctx.fillStyle = OUT; ctx.fillRect(x - 8, y - 4, 16, 8); ctx.fillStyle = '#92400e'; ctx.fillRect(x - 7, y - 3, 14, 6); ctx.fillStyle = '#fbbf24'; ctx.fillRect(x + 4, y - 2, 3, 4); ctx.fillStyle = '#16a34a'; ctx.fillRect(x - 3, y - 6, 3, 2); }
}
function drawBeam(f) {
  const m = f.move, d = m.def; if (m.t < d.startup || m.t >= d.startup + d.dur) { if (m.t < d.startup) disc(ctx, f.x + f.face * 26 * f.ch.size, f.y - 40 * f.ch.size, 3 + (m.t % 4), d.core); return; }
  const x0 = Math.round(f.x + f.face * 24 * f.ch.size), y = Math.round(f.y - 39 * f.ch.size), x1 = f.face > 0 ? VW : 0, w = 10 + Math.round(Math.sin(frame * 0.8) * 2);
  const l = Math.min(x0, x1), r = Math.max(x0, x1);
  ctx.fillStyle = OUT; ctx.fillRect(l, y - w / 2 - 1, r - l, w + 2); ctx.fillStyle = d.color; ctx.fillRect(l, y - w / 2, r - l, w); ctx.fillStyle = d.core; ctx.fillRect(l, y - 2, r - l, 4);
  disc(ctx, x0, y, w / 2 + 3, d.color); disc(ctx, x0, y, w / 2, d.core);
}
function bar(x, y, w, h, frac, trail, flip, col) {
  ctx.fillStyle = OUT; ctx.fillRect(x - 1, y - 1, w + 2, h + 2); ctx.fillStyle = '#7f1d1d'; ctx.fillRect(x, y, w, h);
  const tw = Math.round(w * trail), fw = Math.round(w * frac);
  ctx.fillStyle = '#f87171'; ctx.fillRect(flip ? x + w - tw : x, y, tw, h);
  ctx.fillStyle = col; ctx.fillRect(flip ? x + w - fw : x, y, fw, h); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(flip ? x + w - fw : x, y, fw, 2);
}
function render() {
  ctx.save();
  if (shake > 0.3 && !paused) { ctx.translate(Math.round((Math.random() - 0.5) * shake), Math.round((Math.random() - 0.5) * shake)); shake *= 0.9; } else shake = 0;
  drawStage(game.stage, frame);
  if (!fighters.length) { ctx.restore(); drawTitle(); return; }
  if (superFreeze > 0) { ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, VW, VH); for (let k = 0; k < 8; k++) { ctx.fillStyle = superUser.ch.fx; ctx.fillRect(0, (k * 31 + frame * 6) % VH, VW, 1); } }
  // shadows
  for (const f of fighters) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; const w = Math.round(14 * f.ch.size * Math.max(0.4, 1 - (FLOOR - f.y) / 120)); ctx.fillRect(Math.round(f.x - w), FLOOR - 1, w * 2, 3); }
  // floor blood splats
  for (const s of stains) { ctx.globalAlpha = Math.min(1, s.life / 120) * 0.85; ctx.fillStyle = s.col; ctx.fillRect(s.x - (s.w >> 1), FLOOR - 1, s.w, 2); ctx.fillRect(s.x - (s.w >> 1) + 1, FLOOR + 1, Math.max(1, s.w - 2), 1); }
  ctx.globalAlpha = 1;
  const order = superUser && superFreeze > 0 ? [other(superUser), superUser] : fighters;
  for (const f of order) {
    // afterimages
    for (const g of f.ghosts || []) { ctx.globalAlpha = (g.life / 10) * 0.45; drawFighter(ctx, f.ch, g.x, g.y, g.face, 'idle', 1, f.fr, { joints: g.J, tint: f.ch.fx }); }
    ctx.globalAlpha = 1;
    if (f.alpha < 1 && frame % 2 && f.alpha < 0.5) continue;
    if (f.state === 'getup' && frame % 2) { /* flicker */ }
    const [pn, e] = poseOf(f);
    const jit = hitstop > 0 && f.flash > 0 ? (frame % 2 ? 1 : -1) : 0; // impact shake on the fighter taking the hit
    drawFighter(ctx, f.ch, f.x + jit, f.y, f.face, pn, e, f.fr, { flash: f.flash > 0, joints: f.J });
    if (f.state === 'special' && f.move?.def?.type === 'beam') drawBeam(f);
    if (f.state === 'special' && f.move?.def?.type === 'counter' && frame % 4 < 2) { ctx.fillStyle = 'rgba(248,113,113,0.5)'; ctx.fillRect(Math.round(f.x - 14), Math.round(f.y - 58 * f.ch.size), 28, Math.round(58 * f.ch.size)); }
  }
  for (const p of projectiles) drawProjectile(p);
  for (const p of parts) {
    ctx.fillStyle = p.col;
    if (p.star) { const s = p.star; ctx.fillRect(Math.round(p.x - s), Math.round(p.y), s * 2, 1); ctx.fillRect(Math.round(p.x), Math.round(p.y - s), 1, s * 2); ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s); }
    else if (p.wave) { ctx.fillRect(Math.round(p.x) - 4, Math.round(p.y) - 6, 8, 6); }
    else ctx.fillRect(Math.round(p.x), Math.round(p.y), p.sz || 1, p.sz || 1);
  }
  for (const fl of floaters) drawText(fl.txt, fl.x, fl.y, 1, fl.col, 'center');
  ctx.restore();
  drawHud();
}
function drawHud() {
  const [a, b] = fighters;
  bar(10, 10, 150, 8, a.hp / a.maxHp, a.trail / a.maxHp, false, '#facc15');
  bar(VW - 160, 10, 150, 8, b.hp / b.maxHp, b.trail / b.maxHp, true, '#facc15');
  if (game.mode === 'online') {
    const p1Tag = net.mySide === 0 ? 'YOU' : 'P1';
    const p2Tag = net.mySide === 1 ? 'YOU' : 'P2';
    const p1Label = `${a.ch.name} ${p1Tag}:${pixelSafeName(net.matchNames[0], 8)}`;
    const p2Label = `${pixelSafeName(net.matchNames[1], 8)}:${p2Tag} ${b.ch.name}`;
    drawText(p1Label, 10, 21, 1, net.mySide === 0 ? '#38bdf8' : '#fff');
    drawText(p2Label, VW - 10, 21, 1, net.mySide === 1 ? '#38bdf8' : '#fff', 'right');
  } else {
    drawText(a.ch.name, 10, 21, 1, '#fff');
    drawText(b.ch.name, VW - 10, 21, 1, '#fff', 'right');
  }
  for (let k = 0; k < 2; k++) { ctx.fillStyle = game.wins[0] > k ? '#facc15' : '#334155'; ctx.fillRect(150 - k * 8, 21, 6, 5); ctx.fillStyle = game.wins[1] > k ? '#facc15' : '#334155'; ctx.fillRect(VW - 156 + k * 8, 21, 6, 5); }
  ctx.fillStyle = OUT; ctx.fillRect(VW / 2 - 13, 6, 26, 16); ctx.fillStyle = '#1e1b4b'; ctx.fillRect(VW / 2 - 12, 7, 24, 14);
  drawText(String(Math.ceil(game.timer / 60)).padStart(2, '0'), VW / 2, 9, 2, game.timer < 600 ? '#f87171' : '#fff', 'center');
  for (const [f, x, flip] of [[a, 10, false], [b, VW - 100, true]]) {
    const full = f.meter >= 100;
    bar(x, VH - 10, 90, 4, f.meter / 100, f.meter / 100, flip, full ? (frame % 10 < 5 ? '#22d3ee' : '#a5f3fc') : '#3b82f6');
    drawText(full ? 'SUPER!' : 'SUPER', flip ? VW - 10 : 10, VH - 18, 1, full ? '#facc15' : '#94a3b8', flip ? 'right' : 'left');
    const c = f.combo >= 2 ? f.combo : f.comboShowT > 0 ? f.comboShow : 0;
    if (c >= 2) drawText(`${c} HITS`, flip ? VW - 12 : 12, 40, 2, '#fde047', flip ? 'right' : 'left', '#b91c1c');
  }
  if (game.announce) { const an = game.announce, sc = an.txt.length > 9 ? 3 : 4, pop = an.max - an.t < 6 ? 1 + (6 - (an.max - an.t)) * 0.15 : 1;
    drawText(an.txt, VW / 2, VH / 2 - 20, Math.round(sc * pop), an.col, 'center', '#7f1d1d'); }
}
function drawTitle() {
  drawText('STREET KINGS', VW / 2, 40, 5, '#facc15', 'center', '#b91c1c');
  drawText('PIXEL BRAWL', VW / 2, 74, 2, '#fff', 'center');
  ROSTER.filter((ch) => !ch.secret).forEach((ch, k) => drawFighter(ctx, ch, 18 + k * 31.5, 170, 1, k % 2 ? 'idle' : 'win', 1, frame + k * 9));
  if (frame % 60 < 40) drawText('CHOOSE A MODE', VW / 2, 190, 1, '#c7d2fe', 'center');
  frame++;
}

// ───────────────────────── Menus & Online Lobby ─────────────────────────
const ovMenu = $('ov-menu'), ovOnline = $('ov-online'), ovSel = $('ov-select'), ovRes = $('ov-result'), ovDc = $('ov-disconnect'), ovPause = $('ov-pause');
const onlinePill = $('sk-online-pill'), pillRoomEl = $('sk-pill-room');
function updateMenuModeUi() {
  const isOnline = game.mode === 'online';
  const diffRow = $('diff-row');
  if (diffRow) diffRow.hidden = isOnline || game.mode === '2p';
  const goBtn = $('btn-go');
  if (goBtn) goBtn.textContent = isOnline ? '🌐 ENTER ONLINE LOBBY' : '▶ SELECT FIGHTER';
}
document.querySelectorAll('#mode-row .sk-btn').forEach((b) => b.onclick = () => {
  document.querySelectorAll('#mode-row .sk-btn').forEach((x) => x.classList.remove('on'));
  b.classList.add('on');
  game.mode = b.dataset.mode;
  updateMenuModeUi();
  sfx.select();
});
document.querySelectorAll('#diff-row .sk-btn').forEach((b) => b.onclick = () => { document.querySelectorAll('#diff-row .sk-btn').forEach((x) => x.classList.remove('on')); b.classList.add('on'); game.diff = b.dataset.diff; sfx.select(); });
const INPUTS = ['↓↘→ + P  (or Special)', '→↓↘ + P  (or → + Special)', '↓↙← + K  (or ↓ + Special)', '↓↙← + P  (or ← + Special)'];
function movesText(ch) { return `${ch.name} — ${ch.title}\n` + ch.specials.map((s, k) => `• ${s.name}: ${INPUTS[k]}`).join('\n') + `\n★ SUPER ${ch.super.name}: ↓↘→↓↘→ + P (or Super button, full meter)\n• Uppercut ↘+P • Overhead →+P • Lunge kick →+K • Back kick ←+K • Sweep ↓+K • Elbow drop ↓+P in air • Throw →+P up close\n• Dash →→ • Backdash ←← • Diagonal jumps do flips!`; }
function setBlood(v) { bloodOn = v; localStorage.setItem('sk_blood', v ? '1' : '0'); const b = $('btn-blood'); b.textContent = v ? '🩸 BLOOD: ON' : '🚫 BLOOD: OFF'; b.classList.toggle('on', v); if (!v) { stains = []; parts = parts.filter((p) => !p.blood); } }
$('btn-blood').onclick = () => { setBlood(!bloodOn); sfx.select(); };
setBlood(bloodOn);
let selStep = 0;
// ── Unlock progress (saved per player in localStorage + synced to cloud profile) ──
const SECRET_FIGHTER_IDS = ROSTER.filter((c) => c.secret).map((c) => c.id);
const isBlitzAccount = String(session.username || '').trim().toLowerCase() === 'blitz';
const PROG_KEY = `sk_progress_${String(session.username || '').trim().toLowerCase()}`;
const LEGACY_PROG_KEY = `sk_progress_${session.username}`;

function normalizeUnlockedIds(list) {
  if (!Array.isArray(list)) return [];
  const valid = new Set(SECRET_FIGHTER_IDS);
  const out = [];
  const seen = new Set();
  for (const item of list) {
    const id = String(item || '').trim().toLowerCase();
    if (!valid.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function loadProg() {
  const base = { wins: 0, perfects: 0, arcadeClears: 0, bossBeaten: false, unlocked: [] };
  const mergedUnlocks = new Set(normalizeUnlockedIds(getFighterUnlocks(session.username)));
  const keys = [...new Set([PROG_KEY, LEGACY_PROG_KEY])];
  for (const k of keys) {
    try {
      const raw = JSON.parse(localStorage.getItem(k) || 'null');
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        base.wins = Math.max(base.wins, Number(raw.wins) || 0);
        base.perfects = Math.max(base.perfects, Number(raw.perfects) || 0);
        base.arcadeClears = Math.max(base.arcadeClears, Number(raw.arcadeClears) || 0);
        base.bossBeaten = base.bossBeaten || !!raw.bossBeaten;
        for (const id of normalizeUnlockedIds(raw.unlocked)) mergedUnlocks.add(id);
      }
    } catch { /* ignore */ }
  }
  if (isBlitzAccount) {
    for (const id of SECRET_FIGHTER_IDS) mergedUnlocks.add(id);
    base.bossBeaten = true;
  }
  base.unlocked = [...mergedUnlocks];
  return base;
}

let prog = loadProg();

function saveProg({ syncUnlocks = true } = {}) {
  prog.unlocked = normalizeUnlockedIds(prog.unlocked);
  if (isBlitzAccount) {
    prog.unlocked = [...new Set([...prog.unlocked, ...SECRET_FIGHTER_IDS])];
    prog.bossBeaten = true;
  }
  try {
    const serialized = JSON.stringify(prog);
    localStorage.setItem(PROG_KEY, serialized);
    if (LEGACY_PROG_KEY !== PROG_KEY) {
      localStorage.setItem(LEGACY_PROG_KEY, serialized);
    }
  } catch { /* ignore */ }
  if (syncUnlocks) {
    prog.unlocked = normalizeUnlockedIds(saveFighterUnlocks(session.username, prog.unlocked));
  }
}

function applyEarnedUnlocks() {
  const fresh = [];
  for (const ch of ROSTER) {
    if (!ch.secret || prog.unlocked.includes(ch.id)) continue;
    const u = ch.unlock;
    const ok = u.type === 'arcade' ? prog.arcadeClears >= u.n
      : u.type === 'wins' ? prog.wins >= u.n
      : u.type === 'perfects' ? prog.perfects >= u.n
      : u.type === 'boss' ? prog.bossBeaten
      : false;
    if (ok) {
      prog.unlocked.push(ch.id);
      fresh.push(ch);
    }
  }
  return fresh;
}

// Reconcile any milestone unlocks earned before refresh and ensure Blitz + existing unlocks persist & sync to cloud.
const startupFreshUnlocks = applyEarnedUnlocks();
if (isBlitzAccount || startupFreshUnlocks.length > 0 || prog.unlocked.length > 0) {
  saveProg({ syncUnlocks: true });
}

function syncUnlocksFromStorage({ rerender = false } = {}) {
  const persisted = normalizeUnlockedIds(getFighterUnlocks(session.username));
  const beforeCount = prog.unlocked.length;
  const merged = new Set([...normalizeUnlockedIds(prog.unlocked), ...persisted]);
  if (isBlitzAccount) {
    for (const id of SECRET_FIGHTER_IDS) merged.add(id);
    prog.bossBeaten = true;
  }
  prog.unlocked = [...merged];
  const changed = prog.unlocked.length !== beforeCount;
  if (changed) {
    saveProg({ syncUnlocks: false });
    if (rerender && ovSel && !ovSel.hidden) {
      renderSelectGrid();
    }
  }
  return changed;
}

window.addEventListener('dashblox:profile-synced', (e) => {
  const syncedUser = e?.detail?.username;
  if (syncedUser && String(syncedUser).trim().toLowerCase() !== String(session.username || '').trim().toLowerCase()) {
    return;
  }
  const detailUnlocks = Array.isArray(e?.detail?.skUnlocks) ? normalizeUnlockedIds(e.detail.skUnlocks) : [];
  if (detailUnlocks.length) {
    saveFighterUnlocks(session.username, detailUnlocks, { skipCloud: true });
  }
  syncUnlocksFromStorage({ rerender: true });
});

const isUnlocked = (ch) => !ch.secret || prog.unlocked.includes(ch.id);
function unlockProgress(ch) {
  const u = ch.unlock; if (!u) return '';
  if (u.type === 'arcade') return `${Math.min(prog.arcadeClears, u.n)}/${u.n}`;
  if (u.type === 'wins') return `${Math.min(prog.wins, u.n)}/${u.n}`;
  if (u.type === 'perfects') return `${Math.min(prog.perfects, u.n)}/${u.n}`;
  return prog.bossBeaten ? 'done' : 'not yet';
}
function checkUnlocks() {
  const fresh = applyEarnedUnlocks();
  saveProg({ syncUnlocks: fresh.length > 0 || isBlitzAccount });
  if (fresh.length) { addCoins(session.username, 50 * fresh.length); awardXp(session.username, 80 * fresh.length); }
  return fresh;
}
const BOSS = ROSTER.find((c) => c.boss);
function fighterById(id) {
  return ROSTER.find((c) => c.id === id) || ROSTER[0];
}
function myDisplayName() {
  return String(session.displayName || session.username || 'Player').slice(0, 24);
}
function drawSlotPortrait(canvasId, ch) {
  const cv = $(canvasId);
  if (!cv) return;
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.fillStyle = ch ? (ch.secret ? '#422006' : '#1e1b4b') : '#0f172a';
  c.fillRect(0, 0, cv.width, cv.height);
  if (ch) drawFighter(c, ch, 24, 52, 1, 'idle', 1, 0, {});
}
function clearOnlineStartTimer() {
  if (net.startTimer) { clearTimeout(net.startTimer); net.startTimer = null; }
}
function syncOnlineRoles() {
  const remotes = net.mp?.remotes ? [...net.mp.remotes.values()] : [];
  const myId = net.myId || net.mp?.room?.clientId || '';
  if (!remotes.length) {
    net.peerId = null;
    net.peerName = 'Opponent';
    net.peerReady = false;
    net.peerRematch = false;
    net.isHost = true;
    net.mySide = 0;
    return;
  }
  remotes.sort((a, b) => String(a.clientId).localeCompare(String(b.clientId)));
  const peer = remotes[0];
  net.peerId = peer.clientId;
  net.peerName = String(peer.displayName || peer.username || 'Opponent').slice(0, 24);
  const participants = [myId, peer.clientId].filter(Boolean).sort();
  net.isHost = participants[0] === myId;
  net.mySide = net.isHost ? 0 : 1;
}
function renderOnlineLobby() {
  if (!ovOnline) return;
  const roomEl = $('ol-room-code');
  if (roomEl) roomEl.textContent = net.roomCode || '---';
  if (pillRoomEl) pillRoomEl.textContent = net.roomCode ? `• ${net.roomCode}` : '';
  const hasPeer = !!net.peerId;
  const myCh = fighterById(net.myFighterId);
  const peerCh = hasPeer ? fighterById(net.peerFighterId) : null;
  const p1IsMe = net.mySide === 0;
  const p1Name = p1IsMe ? myDisplayName() : (hasPeer ? net.peerName : 'Waiting…');
  const p2Name = !p1IsMe ? myDisplayName() : (hasPeer ? net.peerName : 'Waiting for opponent…');
  const p1Ch = p1IsMe ? myCh : peerCh;
  const p2Ch = !p1IsMe ? myCh : peerCh;
  const p1Ready = p1IsMe ? net.myReady : (hasPeer && net.peerReady);
  const p2Ready = !p1IsMe ? net.myReady : (hasPeer && net.peerReady);

  $('ol-tag-0').textContent = p1IsMe ? 'P1 • HOST (YOU)' : 'P1 • HOST';
  $('ol-tag-1').textContent = !p1IsMe ? 'P2 • GUEST (YOU)' : 'P2 • GUEST';
  $('ol-name-0').textContent = p1Name;
  $('ol-name-1').textContent = p2Name;
  $('ol-fighter-0').textContent = p1Ch ? `${p1Ch.secret ? '★ ' : ''}${p1Ch.name}` : '---';
  $('ol-fighter-1').textContent = p2Ch ? `${p2Ch.secret ? '★ ' : ''}${p2Ch.name}` : '---';
  $('ol-state-0').textContent = p1Ready ? '✅ READY' : (p1Ch ? '⏳ PICKING' : 'OPEN SLOT');
  $('ol-state-1').textContent = p2Ready ? '✅ READY' : (p2Ch ? '⏳ PICKING' : 'OPEN SLOT');
  $('ol-slot-0').classList.toggle('is-me', p1IsMe);
  $('ol-slot-1').classList.toggle('is-me', !p1IsMe);
  $('ol-slot-0').classList.toggle('is-ready', p1Ready);
  $('ol-slot-1').classList.toggle('is-ready', p2Ready);
  drawSlotPortrait('ol-cv-0', p1Ch);
  drawSlotPortrait('ol-cv-1', p2Ch);

  const readyBtn = $('ol-ready-btn');
  if (readyBtn) {
    readyBtn.textContent = net.myReady ? '✅ READY!' : '⬜ READY UP';
    readyBtn.classList.toggle('ready-on', net.myReady);
  }
  const bothReady = hasPeer && net.myReady && net.peerReady;
  const startBtn = $('ol-start-btn');
  if (startBtn) {
    startBtn.hidden = !(net.isHost && bothReady);
  }
  const statusEl = $('ol-status');
  if (statusEl) {
    if (!hasPeer) statusEl.textContent = 'Waiting for opponent… Copy & share your Invite Link!';
    else if (bothReady) statusEl.textContent = net.isHost ? '⚔️ Both players ready! Starting match…' : '⚔️ Both players ready! Waiting for Host…';
    else if (net.myReady) statusEl.textContent = `Waiting for ${net.peerName} to Ready Up…`;
    else if (net.peerReady) statusEl.textContent = `${net.peerName} is READY! Pick your fighter & click READY UP.`;
    else statusEl.textContent = `Connected vs ${net.peerName}! Pick your fighter & Ready Up.`;
  }
  if (bothReady && net.isHost && !net.startTimer && game.phase === 'menu' && !ovOnline.hidden) {
    net.startTimer = setTimeout(() => {
      net.startTimer = null;
      if (game.mode === 'online' && net.isHost && net.peerId && net.myReady && net.peerReady && game.phase === 'menu') {
        hostStartOnlineMatch();
      }
    }, 650);
  } else if (!bothReady) {
    clearOnlineStartTimer();
  }
}
function broadcastOnlinePick() {
  if (!net.mp) return;
  net.mp.sendEvent('sk_pick', { fighterId: net.myFighterId, name: myDisplayName() });
  net.mp.sendEvent('sk_ready', { ready: net.myReady, fighterId: net.myFighterId, name: myDisplayName() });
}
function startOnlineMatchLocal(p1Id, p2Id, stage, p1Name, p2Name, matchSeq) {
  clearOnlineStartTimer();
  net.matchSeq = matchSeq || (net.matchSeq + 1);
  net.myRematch = false;
  net.peerRematch = false;
  net.rematchBtn = null;
  net.remoteHeld = { left: false, right: false, up: false, down: false };
  net.remoteEdges = { p: false, k: false, s: false, sup: false };
  net.lastRemoteInputSeq = 0;
  net.lastSentInputSig = '';
  net.matchNames = [String(p1Name || 'P1').slice(0, 24), String(p2Name || 'P2').slice(0, 24)];
  const p1Ch = fighterById(p1Id);
  const p2Ch = fighterById(p2Id);
  game.mode = 'online';
  game.stage = typeof stage === 'number' ? (stage % 4 + 4) % 4 : 0;
  game.picks = [
    { ch: p1Ch, ctrl: net.isHost ? 'p1' : 'net' },
    { ch: p2Ch, ctrl: net.isHost ? 'net' : 'p1' },
  ];
  ovMenu.hidden = true;
  ovOnline.hidden = true;
  ovSel.hidden = true;
  ovRes.hidden = true;
  ovDc.hidden = true;
  ovPause.hidden = true;
  paused = false;
  game.wins = [0, 0];
  game.round = 1;
  fighters = [];
  startRound();
  startMusic();
  ac()?.resume?.();
}
function hostStartOnlineMatch() {
  if (!net.isHost || !net.peerId || !net.mp) return;
  const stage = Math.floor(Math.random() * 4);
  const p1Id = net.myFighterId;
  const p2Id = net.peerFighterId;
  const p1Name = myDisplayName();
  const p2Name = net.peerName;
  const seq = net.matchSeq + 1;
  net.mp.sendEvent('sk_start', { p1Id, p2Id, stage, p1Name, p2Name, matchSeq: seq });
  startOnlineMatchLocal(p1Id, p2Id, stage, p1Name, p2Name, seq);
}
function connectOnlineRoom(code) {
  const cleanCode = sanitizeRoomCode(code) || randomRoomCode();
  if (net.mp && net.roomCode === cleanCode) {
    renderOnlineLobby();
    broadcastOnlinePick();
    return;
  }
  if (net.mp) {
    try { net.mp.destroy(); } catch { /* ignore */ }
    net.mp = null;
  }
  clearOnlineStartTimer();
  net.roomCode = cleanCode;
  net.peerId = null;
  net.peerName = 'Opponent';
  net.myReady = false;
  net.peerReady = false;
  net.myRematch = false;
  net.peerRematch = false;
  try {
    const url = new URL(location.href);
    url.searchParams.set('room', cleanCode);
    history.replaceState(null, '', url.toString());
  } catch { /* ignore */ }
  if (onlinePill) onlinePill.hidden = false;
  if (pillRoomEl) pillRoomEl.textContent = `• ${cleanCode}`;
  net.mp = createMultiplayer({
    roomId: 'streetkings',
    scene: null,
    session,
    onConnected(id) {
      net.myId = id;
      syncOnlineRoles();
      renderOnlineLobby();
      broadcastOnlinePick();
    },
    onPlayersChange() {
      const hadPeer = !!net.peerId;
      const oldPeerName = net.peerName;
      const wasInMatch = game.mode === 'online' && ['intro', 'fight', 'ko'].includes(game.phase);
      syncOnlineRoles();
      if (hadPeer && !net.peerId && wasInMatch) {
        stopMusic();
        game.phase = 'over';
        ovPause.hidden = true;
        ovRes.hidden = true;
        $('dc-text').textContent = `${oldPeerName} disconnected from the match.`;
        ovDc.hidden = false;
        return;
      }
      if (net.peerId) broadcastOnlinePick();
      renderOnlineLobby();
    },
    onEvent(payload) {
      if (!payload || !payload.type || payload.clientId === net.myId) return;
      const d = payload.data || {};
      if (payload.type === 'sk_pick') {
        if (d.fighterId) net.peerFighterId = d.fighterId;
        if (d.name) net.peerName = String(d.name).slice(0, 24);
        renderOnlineLobby();
      } else if (payload.type === 'sk_ready') {
        net.peerReady = !!d.ready;
        if (d.fighterId) net.peerFighterId = d.fighterId;
        if (d.name) net.peerName = String(d.name).slice(0, 24);
        renderOnlineLobby();
      } else if (payload.type === 'sk_start') {
        if (!net.isHost) {
          startOnlineMatchLocal(d.p1Id, d.p2Id, d.stage, d.p1Name, d.p2Name, d.matchSeq);
        }
      } else if (payload.type === 'sk_input') {
        if (net.isHost && game.mode === 'online') {
          net.remoteHeld = { left: !!d.l, right: !!d.r, up: !!d.u, down: !!d.d };
          const seq = Number(d.seq) || 0;
          if (seq > net.lastRemoteInputSeq) {
            net.lastRemoteInputSeq = seq;
            if (d.p) net.remoteEdges.p = true;
            if (d.k) net.remoteEdges.k = true;
            if (d.s) net.remoteEdges.s = true;
            if (d.sup) net.remoteEdges.sup = true;
          }
        }
      } else if (payload.type === 'sk_state') {
        applyHostState(d);
      } else if (payload.type === 'sk_sfx') {
        handleNetSfx(d);
      } else if (payload.type === 'sk_rematch') {
        net.peerRematch = true;
        if (net.rematchBtn) {
          net.rematchBtn.textContent = net.myRematch ? '⚔️ STARTING REMATCH…' : `🔥 ${net.peerName} WANTS REMATCH!`;
        }
        if (net.myRematch && net.peerRematch && net.isHost && game.phase === 'over') {
          hostStartOnlineMatch();
        }
      } else if (payload.type === 'sk_lobby') {
        net.peerReady = false;
        renderOnlineLobby();
      }
    },
  });
  net.myId = net.mp?.room?.clientId || net.myId;
  syncOnlineRoles();
  renderOnlineLobby();
}
function leaveOnlineRoom() {
  clearOnlineStartTimer();
  if (net.mp) {
    try { net.mp.destroy(); } catch { /* ignore */ }
    net.mp = null;
  }
  net.roomCode = '';
  net.peerId = null;
  net.myReady = false;
  net.peerReady = false;
  net.myRematch = false;
  net.peerRematch = false;
  if (onlinePill) onlinePill.hidden = true;
  try {
    const url = new URL(location.href);
    if (url.searchParams.has('room')) {
      url.searchParams.delete('room');
      history.replaceState(null, '', url.toString());
    }
  } catch { /* ignore */ }
}
function openOnlineLobby(requestedCode = '') {
  stopMusic();
  game.mode = 'online';
  game.phase = 'menu';
  fighters = [];
  paused = false;
  document.querySelectorAll('#mode-row .sk-btn').forEach((x) => x.classList.toggle('on', x.dataset.mode === 'online'));
  updateMenuModeUi();
  ovMenu.hidden = true;
  ovSel.hidden = true;
  ovRes.hidden = true;
  ovDc.hidden = true;
  ovPause.hidden = true;
  ovOnline.hidden = false;
  net.myReady = false;
  net.myRematch = false;
  net.peerRematch = false;
  connectOnlineRoom(requestedCode || net.roomCode || randomRoomCode());
  if (net.mp) net.mp.sendEvent('sk_lobby', {});
  broadcastOnlinePick();
  renderOnlineLobby();
}

function renderSelectGrid() {
  const grid = $('sel-grid');
  if (!grid) return;
  grid.innerHTML = '';
  ROSTER.forEach((ch) => {
    const locked = !isUnlocked(ch);
    const b = document.createElement('button'); b.className = 'sk-char'; b.type = 'button';
    if (locked) { b.style.opacity = '0.75'; b.style.borderColor = '#334155'; } else if (ch.secret) { b.style.borderColor = '#facc15'; b.style.boxShadow = '0 0 12px rgba(250,204,21,.45)'; }
    const cv = document.createElement('canvas'); cv.width = 48; cv.height = 56; const c = cv.getContext('2d');
    c.fillStyle = locked ? '#0f172a' : ch.secret ? '#422006' : '#312e81'; c.fillRect(0, 0, 48, 56);
    drawFighter(c, ch, 22, 52, 1, 'idle', 1, 0, locked ? { tint: '#1e293b' } : {});
    b.append(cv);
    b.insertAdjacentHTML('beforeend', locked ? `🔒 ???<small>${escapeHtml(ch.unlock.hint)}</small>` : `${ch.secret ? '★ ' : ''}${escapeHtml(ch.name)}<small>${escapeHtml(ch.title)}</small>`);
    b.onmouseenter = b.onfocus = () => { $('sk-moves').textContent = locked ? `🔒 SECRET FIGHTER\nHow to unlock: ${ch.unlock.hint}\nProgress: ${unlockProgress(ch)}\nSecret fighters have more health, stronger hits and upgraded special moves!` : movesText(ch); };
    b.onclick = () => { if (locked) { sfx.block(); $('sk-moves').textContent = `🔒 Locked! ${ch.unlock.hint} (progress: ${unlockProgress(ch)})`; return; } pick(ch); };
    grid.append(b);
  });
}

function openSelect() {
  syncUnlocksFromStorage();
  ovMenu.hidden = true; ovOnline.hidden = true; ovSel.hidden = false; selStep = 0;
  $('sel-title').textContent = game.mode === 'online' ? 'ONLINE 1v1 — CHOOSE YOUR FIGHTER' : 'PLAYER 1 — CHOOSE';
  renderSelectGrid();
}
function pick(ch) {
  sfx.select();
  if (game.mode === 'online') {
    net.myFighterId = ch.id;
    net.myReady = false;
    ovSel.hidden = true;
    ovOnline.hidden = false;
    broadcastOnlinePick();
    renderOnlineLobby();
    return;
  }
  if (selStep === 0) {
    game.picks[0] = { ch, ctrl: 'p1' };
    if (game.mode === 'arcade') {
      game.ladder = ROSTER.filter((c) => c !== ch && !c.boss && isUnlocked(c)).sort(() => Math.random() - 0.5).slice(0, 7);
      if (BOSS && ch !== BOSS) game.ladder.push(BOSS); // secret final boss
      game.ladderIdx = 0; return beginMatch();
    }
    selStep = 1; $('sel-title').textContent = game.mode === '2p' ? 'PLAYER 2 — CHOOSE' : 'CHOOSE OPPONENT';
  } else { game.picks[1] = { ch, ctrl: game.mode === '2p' ? 'p2' : 'cpu' }; beginMatch(); }
}
function beginMatch() {
  if (game.mode === 'arcade') game.picks[1] = { ch: game.ladder[game.ladderIdx], ctrl: 'cpu' };
  game.stage = game.mode === 'arcade' ? game.picks[1].ch.stage : Math.floor(Math.random() * 4);
  ovSel.hidden = true; ovRes.hidden = true; game.wins = [0, 0]; game.round = 1; fighters = [];
  startRound(); startMusic(); ac()?.resume?.();
}
function endMatch() {
  game.phase = 'over'; stopMusic();
  if (game.mode === 'online' && net.isHost) sendHostState(true);
  const p1won = game.wins[0] >= 2 && game.wins[1] < 2;
  const p2won = game.wins[1] >= 2 && game.wins[0] < 2;
  const btns = $('res-buttons'); btns.innerHTML = '';
  const add = (txt, fn) => { const b = document.createElement('button'); b.className = 'sk-btn'; b.type = 'button'; b.textContent = txt; b.onclick = fn; btns.append(b); return b; };
  let title, text;
  if (game.mode === 'online') {
    const winnerSide = p1won ? 0 : p2won ? 1 : -1;
    const iWon = winnerSide === net.mySide;
    if (iWon) {
      addCoins(session.username, 30);
      awardXp(session.username, 50);
      prog.wins++;
      title = '🏆 ONLINE VICTORY!';
      text = `You defeated ${net.peerName} (${game.wins[0]}-${game.wins[1]})! +30 DashBitz • +50 XP`;
    } else if (winnerSide < 0) {
      addCoins(session.username, 15);
      awardXp(session.username, 25);
      title = '🤝 DRAW GAME';
      text = `Dead even against ${net.peerName}! +15 DashBitz • +25 XP`;
    } else {
      addCoins(session.username, 10);
      awardXp(session.username, 20);
      title = '💥 DEFEAT';
      text = `${net.peerName} won ${Math.max(...game.wins)}-${Math.min(...game.wins)}. +10 DashBitz participation bonus!`;
    }
    saveProg();
    const matchScore = prog.wins * 100 + prog.arcadeClears * 500 + prog.perfects * 150 + (iWon ? 150 : 25);
    Promise.resolve(submitLeaderboardScore('streetkings', matchScore, null, session)).catch(() => {});
    checkAutoBadges(session.username, { firstWin: iWon });
    const fresh = checkUnlocks();
    if (fresh.length) { title = '🔓 NEW FIGHTER UNLOCKED!'; text = `${fresh.map((c) => `★ ${c.name} — ${c.title}`).join(' • ')} is now playable! (+${50 * fresh.length} DashBitz) • ` + text; sfx.super(); }
    const rBtn = add(net.peerRematch ? `🔥 ${net.peerName} WANTS REMATCH!` : '🔁 ONLINE REMATCH', () => {
      if (!net.peerId) { openOnlineLobby(net.roomCode); return; }
      net.myRematch = true;
      rBtn.disabled = true;
      rBtn.textContent = net.peerRematch ? '⚔️ STARTING REMATCH…' : '⏳ WAITING FOR OPPONENT…';
      net.mp?.sendEvent('sk_rematch', {});
      if (net.myRematch && net.peerRematch && net.isHost) {
        hostStartOnlineMatch();
      }
    });
    net.rematchBtn = rBtn;
    add('🌐 ONLINE LOBBY', () => { ovRes.hidden = true; openOnlineLobby(net.roomCode); });
    add('↩ MAIN MENU', toMenu);
    $('res-title').textContent = title; $('res-text').textContent = text;
    setTimeout(() => { ovRes.hidden = false; }, 300);
    return;
  }
  if (game.mode === '2p') { const w = p1won ? 0 : p2won ? 1 : -1;
    title = w < 0 ? 'DRAW GAME' : `PLAYER ${w + 1} WINS`; text = w < 0 ? 'Evenly matched!' : `${game.picks[w].ch.name} takes the match ${Math.max(...game.wins)}-${Math.min(...game.wins)}.`;
    add('🔁 REMATCH', beginMatch); }
  else if (p1won) {
    addCoins(session.username, 15); awardXp(session.username, 25);
    if (game.picks[1].ctrl === 'cpu') prog.wins++;
    if (game.mode === 'arcade') {
      const beat = game.ladder[game.ladderIdx];
      if (beat?.boss) prog.bossBeaten = true;
      game.ladderIdx++;
      const total = game.ladder.length;
      if (game.ladderIdx >= total) { prog.arcadeClears++; addCoins(session.username, 60); awardXp(session.username, 100); title = '👑 STREET KING!'; text = `${game.picks[0].ch.name} beat all ${total} challengers! +75 DashBitz`; add('🏆 PLAY AGAIN', openSelect); }
      else { const nxt = game.ladder[game.ladderIdx]; title = 'YOU WIN!'; text = `+15 DashBitz • Next challenger: ${nxt.boss ? '⚠️ ??? (SECRET BOSS)' : nxt.name} (${game.ladderIdx + 1}/${total})`; add('▶ NEXT FIGHT', beginMatch); }
    } else { title = 'YOU WIN!'; text = '+15 DashBitz'; add('🔁 REMATCH', beginMatch); }
  } else { title = 'YOU LOSE'; text = game.mode === 'arcade' ? `Stopped at challenger ${game.ladderIdx + 1}/${game.ladder.length}.` : 'Get back up and try again!'; add(game.mode === 'arcade' ? '🔁 CONTINUE' : '🔁 REMATCH', beginMatch); }
  saveProg();
  if (game.mode !== '2p') {
    const matchScore = prog.wins * 100 + prog.arcadeClears * 500 + prog.perfects * 150 + (game.mode === 'arcade' ? game.ladderIdx * 50 : 0);
    if (matchScore > 0) {
      Promise.resolve(submitLeaderboardScore('streetkings', matchScore, null, session)).catch(() => {});
    }
  }
  checkAutoBadges(session.username, { firstWin: p1won });
  const fresh = checkUnlocks();
  if (fresh.length) { title = '🔓 NEW FIGHTER UNLOCKED!'; text = `${fresh.map((c) => `★ ${c.name} — ${c.title}`).join(' • ')} is now playable! (+${50 * fresh.length} DashBitz) • ` + text; sfx.super(); }
  add('👤 CHARACTER SELECT', () => { ovRes.hidden = true; openSelect(); });
  add('↩ MAIN MENU', toMenu);
  $('res-title').textContent = title; $('res-text').textContent = text;
  setTimeout(() => { ovRes.hidden = false; }, 300);
}
function toMenu() {
  stopMusic();
  if (net.mp) leaveOnlineRoom();
  game.phase = 'menu';
  fighters = [];
  ovRes.hidden = true;
  ovPause.hidden = true;
  ovSel.hidden = true;
  ovOnline.hidden = true;
  ovDc.hidden = true;
  ovMenu.hidden = false;
  paused = false;
}
$('btn-go').onclick = () => {
  sfx.select();
  if (game.mode === 'online') openOnlineLobby();
  else openSelect();
};
$('sel-back-btn').onclick = () => {
  sfx.select();
  ovSel.hidden = true;
  if (game.mode === 'online') ovOnline.hidden = false;
  else ovMenu.hidden = false;
};
$('ol-pick-btn').onclick = () => { sfx.select(); openSelect(); };
$('ol-ready-btn').onclick = () => {
  sfx.select();
  net.myReady = !net.myReady;
  broadcastOnlinePick();
  renderOnlineLobby();
};
$('ol-start-btn').onclick = () => {
  sfx.select();
  hostStartOnlineMatch();
};
$('ol-back-btn').onclick = () => { sfx.select(); toMenu(); };
$('ol-copy').onclick = async () => {
  sfx.select();
  const url = `${location.origin}${location.pathname}?room=${encodeURIComponent(net.roomCode)}`;
  try { await navigator.clipboard.writeText(url); } catch { /* ignore */ }
  const btn = $('ol-copy');
  if (btn) {
    btn.textContent = '✅ LINK COPIED!';
    setTimeout(() => { btn.textContent = '🔗 COPY INVITE'; }, 1800);
  }
  const st = $('ol-status');
  if (st) st.textContent = `Invite link copied! Room: ${net.roomCode}`;
};
$('ol-join-btn').onclick = () => {
  const input = $('ol-join-input');
  const code = sanitizeRoomCode(input?.value);
  if (!code) { sfx.block(); return; }
  sfx.select();
  input.value = '';
  connectOnlineRoom(code);
};
$('ol-join-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('ol-join-btn').click();
});
$('dc-lobby-btn').onclick = () => { sfx.select(); ovDc.hidden = true; openOnlineLobby(net.roomCode); };
$('dc-menu-btn').onclick = () => { sfx.select(); toMenu(); };

function setPause(v) { if (!['intro', 'fight', 'ko'].includes(game.phase)) return; paused = v; ovPause.hidden = !v; }
$('btn-pause').onclick = () => setPause(!paused);
$('btn-resume').onclick = () => setPause(false);
$('btn-quit').onclick = toMenu;
const leaveBtn = $('btn-leave');
if (leaveBtn && leaveBtn.tagName !== 'A') {
  leaveBtn.onclick = () => { location.href = 'home.html'; };
}
function syncMuteUi(v) {
  audio.muted = v;
  const btn = $('btn-mute');
  if (btn) btn.textContent = v ? '🔇' : '🔊';
  if (v) { stopMusic(); try { speechSynthesis.cancel(); } catch { /* */ } }
  else if (['intro', 'fight', 'ko'].includes(game.phase)) startMusic();
}
function setMute(v) { syncMuteUi(setMuted(v)); }
$('btn-mute').onclick = () => syncMuteUi(toggleMute());
syncMuteUi(isMuted());
updateMenuModeUi();

const GAME_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Slash', 'Quote']);
addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)) return;
  if (e.code === 'Escape' || e.code === 'KeyP') { setPause(!paused); return; }
  if (e.code === 'KeyM' && !e.repeat) { syncMuteUi(toggleMute()); return; }
  if (GAME_KEYS.has(e.code) && game.phase !== 'menu') e.preventDefault();
  if (e.ctrlKey || e.metaKey || e.altKey) return; // shortcuts often swallow the matching keyup
  if (!e.repeat) pressed.add(e.code);
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
// Clear held keys whenever focus is lost so no key gets "stuck down" (e.g. after Alt+Tab, Ctrl/Win shortcuts).
let skTouchPad = null;
let skTouchBtns = null;
function releaseAllKeys() {
  keys.clear();
  pressed.clear();
  touchDirs.left = false;
  touchDirs.right = false;
  touchDirs.up = false;
  touchDirs.down = false;
  touchDirs.block = false;
  skTouchPad?.reset();
  skTouchBtns?.releaseAll();
}
document.addEventListener('visibilitychange', releaseAllKeys);
addEventListener('contextmenu', releaseAllKeys);
addEventListener('blur', () => { releaseAllKeys(); if (game.mode !== 'online') setPause(true); });

// Mobile & Tablet Arcade Touch Controls (z-index 18 sits cleanly under overlays at z-index 25)
if (isTouchDevice()) {
  skTouchPad = createTouchPad({
    mode: 'dpad',
    side: 'left',
    size: 122,
    zIndex: 18,
    ariaLabel: 'Arcade D-Pad',
    onChange(s) {
      touchDirs.left = s.left;
      touchDirs.right = s.right;
      touchDirs.up = s.up;
      touchDirs.down = s.down;
    },
  });

  const triggerBtn = (code) => {
    ac()?.resume?.();
    pressed.add(code);
  };

  skTouchBtns = createActionButtons([
    {
      id: 'punch',
      icon: '👊',
      label: 'Punch',
      variant: 'primary',
      size: 54,
      onPress() { triggerBtn('KeyJ'); },
    },
    {
      id: 'kick',
      icon: '🦵',
      label: 'Kick',
      variant: 'emerald',
      size: 54,
      onPress() { triggerBtn('KeyK'); },
    },
    {
      id: 'block',
      icon: '🛡️',
      label: 'Block',
      size: 52,
      onPress() { touchDirs.block = true; },
      onRelease() { touchDirs.block = false; },
    },
    {
      id: 'special',
      icon: '⚡',
      label: 'Spec',
      variant: 'danger',
      size: 54,
      onPress() { triggerBtn('KeyL'); },
    },
    {
      id: 'super',
      icon: '🌟',
      label: 'Super',
      variant: 'gold',
      size: 54,
      gridColumn: '2 / span 2',
      onPress() { triggerBtn('KeyI'); },
    },
  ], {
    side: 'right',
    layout: 'grid',
    columns: 3,
    gap: 8,
    zIndex: 18,
  });
}

// Auto-enter Online 1v1 Lobby when opened with ?room=<id>
const initialRoomParam = sanitizeRoomCode(new URLSearchParams(location.search).get('room'));
if (initialRoomParam) {
  openOnlineLobby(initialRoomParam);
}

requestAnimationFrame(loop);
