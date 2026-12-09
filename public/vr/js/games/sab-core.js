// Steal a Blob — Funtopia game mode (original blob characters, no copied assets).
// VoxelRush port: this file is FunTopia's stealablob.js kept verbatim except the lines
// marked "VR:" (three import, MeshPhysicalMaterial, game passes, late-join sync, keyboard API).
// Deterministic blob spawning (seeded by gameId) + relayed buy/steal/slap events,
// so every client in the room agrees on blobs without server-side game state.
import { T as THREE } from '../three-load.js?v=1'; // VR: VoxelRush's three bundle
import { SAB_BLOBS_1 } from './sab-catalog-1.js?v=1'; // VR: catalog split into two <80KB files
import { SAB_BLOBS_2 } from './sab-catalog-2.js?v=1';

export const SAB_BASES = [
  { x: -22, z: -22 }, { x: 22, z: -22 }, { x: -22, z: 22 }, { x: 22, z: 22 },
  { x: 0, z: 26 }, { x: -26, z: 0 }, { x: 26, z: 0 }, // VR: purple base (0,-26) removed at Zayd's ask
];
export const SAB_SLOTS = 6;
// Rebirth base expansion: each rebirth adds +2 blob slots (and a bigger
// platform to hold them), up to +6 slots (3 rebirths). Cap keeps bases
// from growing forever.
export const SAB_SLOT_BONUS = 2;
export const SAB_MAX_BONUS_REBIRTHS = 3;
export const SAB_MAX_SLOTS = SAB_SLOTS + SAB_SLOT_BONUS * SAB_MAX_BONUS_REBIRTHS; // 12
export function sabSlotsFor(rebirths) {
  const r = Math.max(0, Math.min(SAB_MAX_BONUS_REBIRTHS, Math.floor(rebirths || 0)));
  return SAB_SLOTS + SAB_SLOT_BONUS * r;
}
// Gate direction for a base (matches worlds.js stealablob()): the gate
// faces the map center, so the base grows out the back, away from the gate.
export function sabGateDir(baseIdx) {
  const b = SAB_BASES[baseIdx];
  const gx = Math.abs(b.x) >= Math.abs(b.z) ? -Math.sign(b.x) : 0;
  const gz = gx === 0 ? -Math.sign(b.z) : 0;
  return { x: gx, z: gz };
}
export function sabSlotPos(baseIdx, slotIdx) {
  const b = SAB_BASES[baseIdx];
  if (slotIdx < SAB_SLOTS) {
    const row = Math.floor(slotIdx / 3), col = slotIdx % 3;
    return { x: b.x + (col - 1) * 4, z: b.z + (row - 0.5) * 4 };
  }
  // Expansion rows sit on the deck behind the base (away from the gate),
  // 2 slots per row, one row per rebirth (up to 3 rows).
  const g = sabGateDir(baseIdx);
  const bx = -g.x, bz = -g.z;   // back direction
  const px = -bz, pz = bx;      // across the back
  const pair = Math.floor((slotIdx - SAB_SLOTS) / 2);
  const side = (slotIdx - SAB_SLOTS) % 2;
  const back = 9 + pair * 4;    // 9, 13, 17 behind base center
  const lat = side === 0 ? -2 : 2;
  return { x: b.x + bx * back + px * lat, z: b.z + bz * back + pz * lat };
}
// Base colors + names, in the same order as worlds.js stealablob() colors.
export const SAB_BASE_COLORS = [
  { hex: '#4a90e2', name: 'blue' }, { hex: '#e24a4a', name: 'red' },
  { hex: '#2ed573', name: 'green' }, { hex: '#ffd700', name: 'gold' },
  { hex: '#ff9f43', name: 'orange' },
  { hex: '#3ee6c4', name: 'teal' }, { hex: '#ff5e8a', name: 'pink' },
];

const RARITY_W = { common: 72, rare: 19, epic: 6, legendary: 2.2, mythic: 0.8, secret: 0 };
// Mystery Blocks: a rare belt spawn that hides a random blob. One in twenty
// spawns is a block instead of a blob; buying it cracks it open to reveal a
// random blob (same rarity weights as the belt, secret never included).
const MYSTERY_CHANCE = 0.05;
const MYSTERY_PRICE = 1000;
const MYSTERY_DEF = { name: 'Mystery Block', rarity: 'mystery', price: MYSTERY_PRICE, income: 0, color: '#2d1b4e', hat: null };
export const SAB_BLOBS = [...SAB_BLOBS_1, ...SAB_BLOBS_2];
const RARITY_COLOR = { common: 0x9aa5b1, rare: 0x4a90e2, epic: 0x9b59e6, legendary: 0xf5b301, mythic: 0xff5e8a, secret: 0x9d4edd, mystery: 0xb388ff };
// One-of-one blob for @scout: a black void blob. Reserved id 90001 is far beyond
// the conveyor's sequential ids, so spawnBlob() is deterministic for it on every
// client and the grant below stays in sync across the room.
const SCOUT_BLOB_ID = 90001;
const SCOUT_BLOB_NAME = 'Scout Blob';

function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) h = ((h * 31) + s.charCodeAt(i)) >>> 0; return h; }
function mulberry(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function pickBlob(rnd) {
  const total = 100;
  let roll = rnd() * total, rarity = 'common';
  for (const [k, w] of Object.entries(RARITY_W)) { roll -= w; if (roll <= 0) { rarity = k; break; } }
  const pool = SAB_BLOBS.filter(b => b.rarity === rarity);
  return pool[Math.floor(rnd() * pool.length)];
}

// --- graphics helpers (canvas textures, shared) ---
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function makeGlowTexture(hex) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const ctx = cv.getContext('2d');
  const gr = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, hex); gr.addColorStop(0.4, hex + 'aa'); gr.addColorStop(1, hex + '00');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, 128, 128);
  const tx = new THREE.CanvasTexture(cv); return tx;
}
function makeStarTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.beginPath();
  ctx.moveTo(32, 2); ctx.quadraticCurveTo(38, 26, 62, 32); ctx.quadraticCurveTo(38, 38, 32, 62);
  ctx.quadraticCurveTo(26, 38, 2, 32); ctx.quadraticCurveTo(26, 26, 32, 2); ctx.fill();
  return new THREE.CanvasTexture(cv);
}
const STAR_TEX = () => (makeStarTexture._t || (makeStarTexture._t = makeStarTexture()));

function shade(hex, f) {
  const c = new THREE.Color(hex); c.multiplyScalar(f); return c;
}

function buildBlobMesh(b) {
  const g = new THREE.Group();
  const refs = {};
  // glossy jelly body
  const bodyMat = new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.12, metalness: 0.05 }); // VR: no MeshPhysicalMaterial in the bundle (was clearcoat 1)
  const body = new THREE.Mesh(new THREE.SphereGeometry(1.3, 28, 20), bodyMat);
  body.scale.y = 0.85; body.position.y = 1.3; body.castShadow = true;
  g.add(body); refs.body = body; refs.bodyMat = bodyMat;
  // cartoon gloss shine (upper-left of the face)
  const shine = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }));
  shine.scale.set(1, 1.5, 0.3); shine.position.set(-0.55, 1.95, 1.05); g.add(shine);
  // expressive eyes: white + pupil + highlight, grouped for blinking
  refs.eyes = [];
  for (const sx of [-1, 1]) {
    const eg = new THREE.Group(); eg.position.set(sx * 0.52, 1.68, 1.02);
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.33, 14, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 }));
    white.scale.z = 0.55; eg.add(white);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.2 }));
    pupil.position.set(0, 0, 0.2); eg.add(pupil);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    glint.position.set(0.07, 0.08, 0.34); eg.add(glint);
    g.add(eg); refs.eyes.push(eg);
  }
  // blush cheeks
  for (const sx of [-1, 1]) {
    const ch = new THREE.Mesh(new THREE.CircleGeometry(0.22, 16),
      new THREE.MeshBasicMaterial({ color: 0xff8fab, transparent: true, opacity: 0.55, depthWrite: false }));
    ch.position.set(sx * 0.98, 1.28, 1.02); g.add(ch);
  }
  // mouth: open smile for the soft blobs, classic smile otherwise
  if (b.name === 'Gooey' || b.name === 'Pudding') {
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.3, 16, 0, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x5b2233, roughness: 0.6 }));
    mouth.rotation.z = Math.PI; mouth.position.set(0, 1.28, 1.16); g.add(mouth);
  } else {
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.055, 6, 14, Math.PI), new THREE.MeshStandardMaterial({ color: 0x1a1a1a }));
    smile.rotation.z = Math.PI; smile.position.set(0, 1.3, 1.15); g.add(smile);
  }
  // waddly feet + little arms (darker shade of the body)
  const dark = shade(b.color, 0.75);
  refs.feet = []; refs.arms = [];
  for (const sx of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), new THREE.MeshStandardMaterial({ color: dark, roughness: 0.3 }));
    f.scale.set(1, 0.55, 1.25); f.position.set(sx * 0.55, 0.24, 0.35); f.castShadow = true; g.add(f); refs.feet.push(f);
    const a = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), new THREE.MeshStandardMaterial({ color: dark, roughness: 0.3 }));
    a.scale.set(0.7, 1.2, 0.7); a.position.set(sx * 1.28, 1.1, 0.15); g.add(a); refs.arms.push(a);
  }
  // hats, upgraded
  if (b.hat === 'crown') {
    const gold = new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.85, roughness: 0.25 });
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.68, 0.55, 8), gold);
    c.position.y = 2.55; g.add(c);
    for (let i = 0; i < 3; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.4, 4), gold);
      const ang = (i / 3) * Math.PI * 2;
      spike.position.set(Math.cos(ang) * 0.5, 2.95, Math.sin(ang) * 0.5); g.add(spike);
    }
    for (const sx of [-1, 1]) {
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), new THREE.MeshStandardMaterial({ color: 0xff2d55, emissive: 0xff2d55, emissiveIntensity: 0.7 }));
      gem.position.set(sx * 0.45, 2.55, 0.55); g.add(gem);
    }
  } else if (b.hat === 'bow') {
    const pink = new THREE.MeshStandardMaterial({ color: 0xff5e8a, roughness: 0.4 });
    for (const sx of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.13, 8, 16), pink);
      loop.position.set(sx * 0.35, 2.45, 0.55); loop.rotation.z = sx * 0.5; g.add(loop);
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), pink);
    knot.position.set(0, 2.45, 0.6); g.add(knot);
  } else if (b.hat === 'ears') {
    for (const sx of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.0, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }));
      e.position.set(sx * 0.7, 2.45, 0); e.rotation.z = sx * -0.15; g.add(e);
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.65, 8), new THREE.MeshStandardMaterial({ color: 0xffb3c8, roughness: 0.5 }));
      inner.position.set(sx * 0.7, 2.4, 0.2); inner.rotation.z = sx * -0.15; g.add(inner);
    }
  } else if (b.hat === 'halo') {
    const hg = new THREE.Group(); hg.position.y = 2.75;
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.1, 8, 28), new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xffd700, emissiveIntensity: 1.2 }));
    h.rotation.x = Math.PI / 2; hg.add(h);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeGlowTexture('#ffd700'), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.setScalar(2.2); hg.add(glow);
    g.add(hg); refs.halo = hg;
  } else if (b.hat === 'sparkle') {
    const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.38), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x3ee6c4, emissiveIntensity: 1.4 }));
    s.position.y = 2.65; g.add(s); refs.spinHat = s;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeGlowTexture('#3ee6c4'), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.setScalar(2.0); glow.position.y = 2.65; g.add(glow);
  } else if (b.hat === 'scout') {
    // campaign hat: wide flat brim + domed crown, void-purple band
    const green = new THREE.MeshStandardMaterial({ color: 0x4a6741, roughness: 0.55 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.1, 20), green);
    brim.position.y = 2.42; g.add(brim);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.62, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), green);
    crown.scale.y = 0.9; crown.position.y = 2.44; g.add(crown);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.07, 8, 20), new THREE.MeshStandardMaterial({ color: 0x9d4edd, roughness: 0.5, emissive: 0x9d4edd, emissiveIntensity: 0.4 }));
    band.rotation.x = Math.PI / 2; band.position.y = 2.5; g.add(band);
  }
  // rarity ring + soft ground glow (pulses in tick)
  const rc = RARITY_COLOR[b.rarity];
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.07, 8, 40), new THREE.MeshStandardMaterial({ color: rc, emissive: rc, emissiveIntensity: 0.8 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.12; g.add(ring); refs.ring = ring;
  const glowDisc = new THREE.Mesh(new THREE.CircleGeometry(2.3, 24),
    new THREE.MeshBasicMaterial({ map: makeGlowTexture('#' + rc.toString(16).padStart(6, '0')), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  glowDisc.rotation.x = -Math.PI / 2; glowDisc.position.y = 0.06; g.add(glowDisc); refs.glowDisc = glowDisc;
  // orbiting sparkles for epic and up
  if (b.rarity === 'epic' || b.rarity === 'legendary' || b.rarity === 'mythic' || b.rarity === 'secret') {
    const sg = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: STAR_TEX(), color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
      const ang = (i / 4) * Math.PI * 2;
      sp.position.set(Math.cos(ang) * 1.9, 1.2 + (i % 2) * 0.9, Math.sin(ang) * 1.9);
      sp.scale.setScalar(0.35); sg.add(sp);
    }
    g.add(sg); refs.sparkles = sg;
  }
  // void aura for secret-rarity blobs (the Scout Blob's black-void glow)
  if (b.rarity === 'secret') {
    const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeGlowTexture('#9d4edd'), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    aura.scale.setScalar(4.2); aura.position.y = 1.35; g.add(aura); refs.aura = aura;
  }
  // floating name + price/income label
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160;
  const tex = new THREE.CanvasTexture(cv);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  label.scale.set(4.6, 1.44, 1); label.position.y = 3.9; g.add(label);
  refs.labelCv = cv; refs.labelTex = tex;
  g.userData.refs = refs;
  drawLabel(b, refs);
  return g;
}

function makeQuestionTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#2d1b4e'; ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#b388ff'; ctx.lineWidth = 10; ctx.strokeRect(10, 10, 236, 236);
  ctx.fillStyle = '#ffd700'; ctx.font = 'bold 170px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', 128, 140);
  return new THREE.CanvasTexture(cv);
}

// Mystery Block mesh: a dark box with a glowing gold "?" on every face.
// Same refs shape as a blob mesh, so the tick's waddle/blink/ring code works.
function buildMysteryMesh(b) {
  const g = new THREE.Group();
  const refs = {};
  const boxMat = new THREE.MeshStandardMaterial({ map: makeQuestionTexture(), roughness: 0.35, metalness: 0.25 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.7, 1.7), boxMat);
  body.position.y = 1.35; body.castShadow = true;
  g.add(body); refs.body = body; refs.bodyMat = boxMat;
  // little eyes on the front face (they blink in tick, like blobs)
  refs.eyes = [];
  for (const sx of [-1, 1]) {
    const eg = new THREE.Group(); eg.position.set(sx * 0.35, 1.55, 0.87);
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 }));
    white.scale.z = 0.5; eg.add(white);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.2 }));
    pupil.position.set(0, 0, 0.1); eg.add(pupil);
    g.add(eg); refs.eyes.push(eg);
  }
  // stubby feet + arms (dark), so the tick's waddle code has something to move
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1030, roughness: 0.5 });
  refs.feet = []; refs.arms = [];
  for (const sx of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.25, 0.6), dark);
    f.position.set(sx * 0.45, 0.13, 0.2); g.add(f); refs.feet.push(f);
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.7, 0.25), dark);
    a.position.set(sx * 0.98, 1.35, 0); g.add(a); refs.arms.push(a);
  }
  // gold ring + purple ground glow (pulse in tick, like blobs)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.07, 8, 40), new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xffd700, emissiveIntensity: 0.8 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.12; g.add(ring); refs.ring = ring;
  const glowDisc = new THREE.Mesh(new THREE.CircleGeometry(2.3, 24),
    new THREE.MeshBasicMaterial({ map: makeGlowTexture('#b388ff'), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  glowDisc.rotation.x = -Math.PI / 2; glowDisc.position.y = 0.06; g.add(glowDisc); refs.glowDisc = glowDisc;
  // orbiting gold sparkles, like epic+ blobs
  const sg = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: STAR_TEX(), color: 0xffd700, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
    const ang = (i / 4) * Math.PI * 2;
    sp.position.set(Math.cos(ang) * 1.9, 1.2 + (i % 2) * 0.9, Math.sin(ang) * 1.9);
    sp.scale.setScalar(0.35); sg.add(sp);
  }
  g.add(sg); refs.sparkles = sg;
  // floating name + price label
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160;
  const tex = new THREE.CanvasTexture(cv);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  label.scale.set(4.6, 1.44, 1); label.position.y = 3.9; g.add(label);
  refs.labelCv = cv; refs.labelTex = tex;
  g.userData.refs = refs;
  drawLabel(b, refs);
  return g;
}

function drawLabel(b, refs) {
  refs = refs || b.mesh.userData.refs;
  const cv = refs.labelCv, ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 512, 160);
  const rc = '#' + RARITY_COLOR[b.rarity].toString(16).padStart(6, '0');
  ctx.fillStyle = 'rgba(0,0,0,0.62)'; roundRect(ctx, 8, 8, 496, 144, 28); ctx.fill();
  ctx.strokeStyle = rc; ctx.lineWidth = 6; roundRect(ctx, 8, 8, 496, 144, 28); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 52px sans-serif';
  ctx.fillText(b.name, 256, 66);
  if (b.state === 'walking') {
    ctx.fillStyle = '#ffd700'; ctx.font = 'bold 44px sans-serif';
    ctx.fillText('🪙 ' + b.price.toLocaleString(), 256, 128);
  } else {
    ctx.fillStyle = '#7dff8a'; ctx.font = 'bold 44px sans-serif';
    ctx.fillText('💰 ' + b.income + '/s', 256, 128);
  }
  refs.labelTex.needsUpdate = true;
}

export function startStealABlob(game) {
  // Spawn salt rotates every UTC day: the seed used to be only the gameId,
  // so the same game opened with the exact same blobs in the exact same
  // order every single session — a visible pattern. All clients share the
  // UTC date, so they still agree on every spawn; a session straddling
  // midnight UTC may briefly disagree on new spawns, and the buy/sell
  // relay heals that. Saved blobs store their own type (see saveProgress),
  // so the rotation never changes a blob you already own.
  const seed = hashStr(String(game.o.gameId || 'stealablob') + '|' + new Date().toISOString().slice(0, 10));
  // The pre-rotation seed (gameId only): rebuilds blobs from old v1 saves,
  // which stored an id but not the blob itself.
  const legacySeed = hashStr(String(game.o.gameId || 'stealablob'));
  const blobs = new Map(); // spawnIdx -> blob
  const steals = new Map(); // playerId -> { blobId, endsAt }
  let coins = 150, spawnIdx = 0, lastSpawn = 0, lastSlap = 0;
  let rebirths = 0, sellMode = false;
  const PASS_KEY = 'voxelrush_sab_passes'; // VR
  let passes = new Set(); try { passes = new Set(JSON.parse(localStorage.getItem(PASS_KEY) || '[]')); } catch (e) { }
  let mySteal = null; // { blobId, endsAt }

  // HUD
  const hud = document.createElement('div');
  hud.className = 'sab-hud';
  hud.innerHTML = `<span class="sab-pill">🪙 <b class="sab-coins">150</b></span><span class="sab-pill">💰 <b class="sab-inc">0</b>/s</span><span class="sab-pill">🫧 <b class="sab-owned">0</b></span><span class="sab-pill">🏠 <b class="sab-base">…</b></span><span class="sab-pill">📖 <b>${SAB_BLOBS.length.toLocaleString()}</b> blobs</span><span class="sab-pill sab-myst" style="display:none">❓ Mystery Block!</span><span class="sab-hint">Click a walking blob to buy · ❓ Mystery Block hides a random blob · enemy blob to steal · Sell mode: click your blob to sell</span>`;
  const style = document.createElement('style');
  style.textContent = `.sab-hud{position:absolute;top:12px;left:50%;transform:translateX(-50%);display:flex;gap:8px;z-index:5;flex-wrap:wrap;justify-content:center}.sab-pill{background:rgba(0,0,0,.6);border:1px solid rgba(255,255,255,.2);padding:6px 12px;border-radius:999px;font-size:14px;font-weight:700}.sab-hint{font-size:12px;color:#cfd8e3;align-self:center}.sab-btn{cursor:pointer;color:#fff;font-family:inherit}.sab-owned{color:#3ee6c4;font-weight:700}.sab-panel{position:absolute;top:64px;left:50%;transform:translateX(-50%);z-index:6;background:rgba(10,10,20,.94);border:1px solid rgba(255,255,255,.25);border-radius:14px;padding:12px 14px;flex-direction:column;gap:8px;min-width:290px;color:#fff;font-size:14px}.sab-prow{display:flex;gap:8px;align-items:center;justify-content:space-between}.sab-buy{background:#7c3aed;color:#fff;border:0;border-radius:999px;padding:6px 12px;font-weight:700;cursor:pointer;font-family:inherit}`;
  game.c.appendChild(style); game.c.appendChild(hud);
  const coinsEl = hud.querySelector('.sab-coins'), incEl = hud.querySelector('.sab-inc'), ownedEl = hud.querySelector('.sab-owned'), baseEl = hud.querySelector('.sab-base'), mystPill = hud.querySelector('.sab-myst');

  // action buttons: sell-mode toggle, rebirth
  function hudBtn(cls, label) { const b = document.createElement('button'); b.className = 'sab-pill sab-btn ' + cls; b.textContent = label; hud.appendChild(b); return b; }
  const sellBtn = hudBtn('sab-sell', '💰 Sell: OFF');
  const sellAllBtn = hudBtn('sab-sellall', '💰 Sell all');
  const rebBtn = hudBtn('sab-reb', '♻️ Rebirth');
  const passBtn = hudBtn('sab-pass', '🎟️ Passes'); // VR: game passes (FunTopia's earlier pass shop)
  let rebArmAt = 0;
  sellBtn.onclick = () => {
    sellMode = !sellMode;
    sellBtn.textContent = sellMode ? '💰 Sell: ON' : '💰 Sell: OFF';
    sellBtn.style.background = sellMode ? '#b8860b' : '';
    game.sys(sellMode ? '💰 Sell mode ON — click one of YOUR blobs to sell it for half price' : '💰 Sell mode off');
  };
  sellAllBtn.onclick = () => {
    const mine = [...blobs.values()].filter(b => b.state === 'owned' && b.owner === game.myId);
    if (!mine.length) { game.sys('💰 You have no blobs to sell'); return; }
    for (const b of mine) doSell(b);
  };
  rebBtn.onclick = () => {
    const now = Date.now();
    if (now - rebArmAt < 4000) { rebArmAt = 0; doRebirth(); return; }
    rebArmAt = now;
    rebBtn.textContent = '⚠️ Tap again!';
    game.sys(`♻️ Tap Rebirth again to confirm: you lose your coins + blobs, but your income becomes ×${multFor(rebirths + 1)} FOREVER (cost ${rebirthCost().toLocaleString()} coins)`);
    setTimeout(() => { if (Date.now() - rebArmAt >= 4000) refreshHud(); }, 4100);
  };
  // VR: game-passes panel. FunTopia sold these as FunTix catalog items through its
  // server; VoxelRush's server has no pass items, so they cost Blob Coins and the
  // owned list is kept on this device (localStorage 'voxelrush_sab_passes').
  const panel = document.createElement('div');
  panel.className = 'sab-panel kb-menu'; panel.style.display = 'none';
  game.c.appendChild(panel);
  function renderPasses() {
    panel.innerHTML = '';
    const head = document.createElement('div');
    head.innerHTML = `🎟️ <b>Game Passes</b> · you have <b>${Math.floor(coins).toLocaleString()}</b> Blob Coins`;
    panel.appendChild(head);
    for (const p of PASSES) {
      const row = document.createElement('div'); row.className = 'sab-prow';
      const txt = document.createElement('span');
      txt.innerHTML = `${p.emoji} <b>${p.name}</b><br><span style="color:#cfd8e3;font-size:12px">${p.desc}</span>`;
      row.appendChild(txt);
      if (hasPass(p.id)) {
        const o = document.createElement('span'); o.className = 'sab-owned'; o.textContent = '✓ Owned'; row.appendChild(o);
      } else {
        const b = document.createElement('button'); b.className = 'sab-buy'; b.textContent = p.price.toLocaleString() + ' Blob Coins'; b.onclick = () => buyPass(p); row.appendChild(b);
      }
      panel.appendChild(row);
    }
    const x = document.createElement('button'); x.className = 'sab-buy'; x.style.background = '#333'; x.textContent = 'Close'; x.onclick = () => { panel.style.display = 'none'; }; panel.appendChild(x);
  }
  function buyPass(p) {
    if (hasPass(p.id)) return;
    if (coins < p.price) { game.sys(`❌ You need ${p.price.toLocaleString()} Blob Coins for ${p.name}`); return; }
    coins -= p.price;
    passes.add(p.id);
    try { localStorage.setItem(PASS_KEY, JSON.stringify([...passes])); } catch (e) { }
    game.sys(`🎟️ You bought ${p.name}!`);
    renderPasses(); refreshHud();
  }
  passBtn.onclick = () => {
    const open = panel.style.display === 'none';
    panel.style.display = open ? 'flex' : 'none';
    if (open) renderPasses();
  };
  // one-shot particle bursts (buy / steal celebrations)
  const bursts = [];
  function burst(x, y, z, color) {
    const grp = new THREE.Group();
    for (let i = 0; i < 14; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: STAR_TEX(), color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.scale.setScalar(0.35 + Math.random() * 0.35);
      s.position.set(x, y, z);
      s.userData.v = new THREE.Vector3((Math.random() - 0.5) * 9, 4 + Math.random() * 5, (Math.random() - 0.5) * 9);
      grp.add(s);
    }
    game.scene.add(grp);
    bursts.push({ grp, t0: Date.now() });
  }
  function tickBursts(dt) {
    const t = Date.now();
    for (const br of [...bursts]) {
      const age = (t - br.t0) / 1000;
      if (age > 0.8) { game.scene.remove(br.grp); bursts.splice(bursts.indexOf(br), 1); continue; }
      for (const s of br.grp.children) {
        s.position.x += s.userData.v.x * dt; s.position.y += s.userData.v.y * dt; s.position.z += s.userData.v.z * dt;
        s.userData.v.y -= 14 * dt;
        s.material.opacity = 1 - age / 0.8;
      }
    }
  }

  // --- base assignment: deterministic, identical on every client ---
  // The old code gave every client base 0 for itself: myBase()/baseFor()
  // handed out the first free slot in *local arrival order*, and each client
  // claimed its own base on its first tick — before it had seen anyone
  // else's blob events — so every player landed on Base 1 (blue) on their
  // own screen, and clients disagreed about everyone else's base too.
  // Server pids are assigned sequentially at join (server.js nextPid++), so
  // pid order IS room join order, shared by every client. A player's base is
  // their rank among the players currently in the room (myId + game.players,
  // sorted by pid) — every client computes the same ranks from the same
  // server-broadcast player list, so everyone agrees on everyone's base.
  // Tradeoff: if a player leaves mid-game, the players after them shuffle
  // down one base (their blobs slide over with them). Blobs owned by a
  // player who left keep the base they were last seen in (frozenBases).
  // More than 7 players wrap (rank % 7): the map only has 7 bases.
  const frozenBases = new Map(); // pid -> baseIdx, for players who left
  let lastPidKey = '', lastRanks = new Map();
  function currentPids() {
    const s = new Set(game.players.keys());
    if (game.myId != null) s.add(game.myId);
    return [...s].sort((a, b) => a - b);
  }
  function baseFor(pid) {
    if (pid == null) return 0;
    const ranked = currentPids();
    const rank = ranked.indexOf(pid);
    if (rank >= 0) return rank % SAB_BASES.length;
    if (frozenBases.has(pid)) return frozenBases.get(pid);
    return 0;
  }
  function myBase() { return game.myId == null ? 0 : baseFor(game.myId); }
  // Rebirth counts per player: mine comes from my save, everyone else's
  // arrives over the blob relay ('reb' increments, 'rebcount' announces a
  // full count on join). Every client renders every base's expansion from
  // these counts, so a rebirthed base looks bigger to the whole room.
  const rebirthsByPid = new Map(); // pid -> rebirth count
  function rebirthsOf(pid) {
    if (pid === game.myId) return rebirths;
    return rebirthsByPid.get(pid) || 0;
  }
  function ownerOfBase(baseIdx) {
    const ranked = currentPids();
    return ranked[baseIdx] ?? null; // primary owner is the pid at this rank
  }
  let announcedRebirths = -1;
  function announceRebirths(force) {
    if (game.myId == null) return;
    if (!force && announcedRebirths === rebirths) return;
    announcedRebirths = rebirths;
    sendBlob('rebcount', rebirths);
  }
  // --- base expansion (rebirth grows your base) ---
  // A bigger base = a deck slab growing out the back (away from the gate)
  // plus a white slot pad under each new blob slot. Rebuilt per base
  // whenever its owner's rebirth count (or the room line-up) changes.
  const baseExpansions = new Map(); // baseIdx -> { grp, solid, pairs }
  function refreshBaseExpansions() {
    for (let i = 0; i < SAB_BASES.length; i++) {
      const owner = ownerOfBase(i);
      const pairs = owner == null ? 0 : Math.max(0, Math.min(SAB_MAX_BONUS_REBIRTHS, Math.floor(rebirthsOf(owner) || 0)));
      const cur = baseExpansions.get(i);
      if (cur && cur.pairs === pairs) continue;
      if (cur) {
        game.scene.remove(cur.grp);
        if (cur.solid) { const si = game.solids.indexOf(cur.solid); if (si >= 0) game.solids.splice(si, 1); }
        baseExpansions.delete(i);
      }
      if (pairs <= 0) continue;
      const b = SAB_BASES[i], c = SAB_BASE_COLORS[i].hex;
      const g = sabGateDir(i);
      const bx = -g.x, bz = -g.z;
      // deck runs from the platform's back edge (flush, so the two slabs
      // never overlap and z-fight) to 2 past the last new slot row, so the
      // platform grows to fit the new slots
      const deckFront = bx !== 0 ? 7 : 6, deckBack = 11 + (pairs - 1) * 4;
      const depth = deckBack - deckFront, deckW = 12, deckH = 0.6;
      const cc = (deckFront + deckBack) / 2;
      const cx = b.x + bx * cc, cz = b.z + bz * cc;
      const grp = new THREE.Group();
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(bx !== 0 ? depth : deckW, deckH, bz !== 0 ? depth : deckW),
        new THREE.MeshLambertMaterial({ color: c }));
      deck.position.set(cx, 0.3, cz);
      grp.add(deck);
      for (let s = SAB_SLOTS; s < SAB_SLOTS + pairs * 2; s++) {
        const p = sabSlotPos(i, s);
        const pad = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 2.8), new THREE.MeshLambertMaterial({ color: '#ffffff' }));
        pad.position.set(p.x, 0.66, p.z);
        grp.add(pad);
      }
      game.scene.add(grp);
      // walkable, so players can reach (and steal) the deck blobs
      const hw = (bx !== 0 ? depth : deckW) / 2, hd = (bz !== 0 ? depth : deckW) / 2;
      const solid = { p: { p: [cx, 0.3, cz], s: [hw * 2, deckH, hd * 2] }, min: [cx - hw, 0, cz - hd], max: [cx + hw, 0.6, cz + hd], _arrs: [game.solids] };
      game.solids.push(solid);
      baseExpansions.set(i, { grp, solid, pairs });
    }
    // keep the base pill honest about your capacity
    if (baseMarker) { const bc = SAB_BASE_COLORS[baseMarker.idx]; baseEl.textContent = `Base ${baseMarker.idx + 1} (${bc.name}) · ${sabSlotsFor(rebirths)} slots`; }
  }
  // Remember the base of anyone who leaves, so their orphan blobs don't
  // jump to base 0. Runs from tick; only does work when the player set changes.
  function noteLeavers() {
    const ranked = currentPids();
    const key = ranked.join(',');
    if (key === lastPidKey) return;
    const now = new Map(ranked.map((pid, i) => [pid, i % SAB_BASES.length]));
    for (const [pid, b] of lastRanks) if (!now.has(pid)) frozenBases.set(pid, b);
    lastRanks = now; lastPidKey = key;
    // the line-up changed (someone joined/left): re-announce my rebirth
    // count so newcomers learn it, and refresh every base's expansion
    announceRebirths(true);
    refreshBaseExpansions();
  }
  function freeSlot(baseIdx) {
    const cap = sabSlotsFor(rebirthsOf(ownerOfBase(baseIdx)));
    for (let s = 0; s < cap; s++) {
      const taken = [...blobs.values()].some(b => b.base === baseIdx && b.slot === s && (b.state === 'owned' || b.state === 'returning'));
      if (!taken) return s;
    }
    return -1;
  }
  // "YOUR BASE" beacon: the game never told the player which base is theirs
  // (they spawn at SpawnLocation, away from all bases), so mark it clearly.
  let baseMarker = null;
  function makeBaseMarker(quiet) {
    const idx = myBase();
    const bp = SAB_BASES[idx], bc = SAB_BASE_COLORS[idx];
    const grp = new THREE.Group();
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
    const ctx = cv.getContext('2d');
    ctx.font = '900 64px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.strokeText('⭐ YOUR BASE', 256, 64);
    ctx.fillStyle = '#ffd700'; ctx.fillText('⭐ YOUR BASE', 256, 64);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthTest: false }));
    label.scale.set(11, 2.75, 1); label.position.y = 8; label.renderOrder = 999;
    grp.add(label);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd700, transparent: true, opacity: 0.9 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(6, 0.18, 8, 48), ringMat);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.75;
    grp.add(ring);
    grp.position.set(bp.x, 0, bp.z);
    game.scene.add(grp);
    baseMarker = { grp, ringMat, idx };
    baseEl.textContent = `Base ${idx + 1} (${bc.name})`;
    if (!quiet) game.sys(`⭐ Your base is Base ${idx + 1} (${bc.name}) — follow the gold marker!`);
  }
  // --- game passes + rebirths ---
  // VR: same passes, effects and numbers as FunTopia's pass version (priced in Blob Coins here).
  const PASSES = [
    { id: 'pass_income2x', emoji: '💰', name: '2x Blob Income', desc: 'Your blobs earn double coins, forever.', price: 500 },
    { id: 'pass_faststeal', emoji: '⚡', name: 'Fast Steal', desc: 'Steal enemy blobs in 1.5s instead of 3s.', price: 250 },
    { id: 'pass_bigstart', emoji: '🪙', name: 'Big Start', desc: '+500 starting Blob Coins every join.', price: 200 },
  ];
  function hasPass(id) { return passes.has(id); }
  function startCoins() { return 150 + (hasPass('pass_bigstart') ? 500 : 0); }
  function multFor(r) { return (1 + r) * (hasPass('pass_income2x') ? 2 : 1); }
  function incomeMult() { return multFor(rebirths); }
  function rebirthCost() { return 2500 * (rebirths + 1) * (rebirths + 1); }

  // Progress autosave (localStorage, per game + player): Blob Coins and owned
  // blobs survive leaving and rejoining on the same device/browser. Server
  // persistence isn't an option without a new endpoint (server.js is at its
  // push size cap), and Blob Coins are client-side by design.
  // KEYED BY USERNAME, not session id: game.myId is a per-connection counter
  // (server nextPid++ on every join), so it changes on every rejoin and a
  // myId-keyed save would never restore. Usernames are stable.
  function saveName() { return (game.me && game.me.name) || game.myId; }
  function saveKey() { return 'sab-save:' + String(game.o.gameId || 'stealablob') + ':' + String(saveName()); }
  function saveProgress() {
    if (game.myId == null || !restoredSave) return; // never save before restore: the start-time HUD refresh would wipe last session's save
    try {
      const owned = [...blobs.values()]
        .filter(b => b.owner === game.myId && (b.state === 'owned' || b.state === 'returning'))
        // store the blob itself, not just its id: the spawn pool rotates
        // daily now, so an id alone would restore a different blob tomorrow
        .map(b => ({ id: b.id, base: b.base, slot: b.slot, def: { name: b.name, rarity: b.rarity, price: b.price, income: b.income, color: b.color, hat: b.hat || null, noSteal: !!b.noSteal } }));
      localStorage.setItem(saveKey(), JSON.stringify({ v: 2, gameId: game.o.gameId || 'stealablob', name: saveName(), coins: Math.floor(coins), rebirths, scoutGranted, owned }));
    } catch (e) { /* storage unavailable (private mode): progress just won't persist */ }
  }
  let restoredSave = false;
  function restoreSave() {
    if (restoredSave || game.myId == null) return;
    restoredSave = true;
    let s = null;
    try { s = JSON.parse(localStorage.getItem(saveKey()) || 'null'); } catch (e) { return; }
    if (!s || (s.v !== 1 && s.v !== 2) || s.gameId !== (game.o.gameId || 'stealablob') || s.name !== saveName()) return;
    if (Number.isFinite(s.coins) && s.coins >= 0) coins = Math.floor(s.coins);
    if (Number.isFinite(s.rebirths) && s.rebirths >= 0) rebirths = Math.min(100, Math.floor(s.rebirths));
    if (s.scoutGranted) scoutGranted = true;
    const entries = Array.isArray(s.owned) ? s.owned : [];
    let placed = 0;
    // Restored blobs go into your CURRENT base (rank among the players in
    // the room right now), not the base saved last session — the saved base
    // belonged to a different room line-up, and restoring into it put your
    // blobs in another player's base on everyone else's screen.
    const base = myBase();
    for (const e of entries) {
      if (!Number.isInteger(e.id) || e.id < 0) continue;
      if (blobs.has(e.id) && blobs.get(e.id).owner === game.myId) continue; // already mine
      let slot = (Number.isInteger(e.slot) && e.slot >= 0 && e.slot < SAB_MAX_SLOTS && e.slot < sabSlotsFor(rebirths)) ? e.slot : -1;
      if (slot < 0 || [...blobs.values()].some(b => b.base === base && b.slot === slot && (b.state === 'owned' || b.state === 'returning'))) {
        slot = freeSlot(base);
        if (slot < 0) continue; // base full: blob stays lost rather than stacking
      }
      let b = blobs.get(e.id);
      if (!b) {
        if (e.def && typeof e.def.name === 'string' && e.def.name.length <= 18 && RARITY_W[e.def.rarity] !== undefined) {
          // v2 save: rebuild this exact blob, not a random one
          spawnBlob(e.id, undefined, e.def);
        } else {
          // v1 save: no blob stored — rebuild with the old gameId-only seed
          spawnBlob(e.id, legacySeed);
        }
        b = blobs.get(e.id);
      }
      if (!b) continue;
      // a walking blob of the same id: take it over (no duplicate)
      b.state = 'owned'; b.owner = game.myId; b.base = base; b.slot = slot;
      const p = sabSlotPos(base, slot);
      b.x = p.x; b.z = p.z; b.surfY = 0.72;
      drawLabel(b);
      sendBlob('buy', b.id);
      placed++;
    }
    refreshHud();
    if (placed > 0 || coins !== startCoins()) game.sys(`💾 Progress restored: ${placed} blob${placed === 1 ? '' : 's'}, ${Math.floor(coins)} coins`);
  }
  // One-time gift: when @scout joins Steal a Blob, a black void Scout Blob is
  // placed in their base. Granted once per save (scoutGranted flag) so it can't
  // be farmed by selling + rejoining; it's unstealable (noSteal) so the
  // one-of-one can't be taken. Selling / rebirth still remove it, by choice.
  let scoutGranted = false;
  let scoutGrantChecked = false;
  function grantScoutBlob() {
    if (String(saveName()).toLowerCase() !== 'scout') return;
    if (scoutGranted) return;
    if ([...blobs.values()].some(b => b.name === SCOUT_BLOB_NAME && b.owner === game.myId)) { scoutGranted = true; saveProgress(); return; }
    const base = myBase();
    const slot = freeSlot(base);
    if (slot < 0) return; // base full: try again next join (flag stays unset)
    spawnBlob(SCOUT_BLOB_ID);
    const b = blobs.get(SCOUT_BLOB_ID);
    if (!b) return;
    b.state = 'owned'; b.owner = game.myId; b.base = base; b.slot = slot;
    const p = sabSlotPos(base, slot);
    b.x = p.x; b.z = p.z; b.surfY = 0.72;
    drawLabel(b);
    burst(b.x, 1.5, b.z, 0x9d4edd);
    sendBlob('buy', b.id);
    scoutGranted = true;
    saveProgress(); refreshHud();
    game.sys('🖤 A special Scout Blob — a black void blob made just for @scout — joined your base! It can never be stolen.');
  }
  function spawnBlob(idx, seedOverride, defOverride) {
    if (blobs.has(idx)) return; // never double-spawn (restore pre-creates ids)
    const rnd = mulberry((seedOverride ?? seed) + idx * 7919);
    // first draw of this idx's stream decides mystery or not (restored blobs
    // carry a defOverride and the Scout grant id is excluded, so neither can
    // ever become a block). Every client computes the same decision.
    const isMystery = !defOverride && idx !== SCOUT_BLOB_ID && rnd() < MYSTERY_CHANCE;
    const t = defOverride || (idx === SCOUT_BLOB_ID ? SAB_BLOBS.find(b => b.name === SCOUT_BLOB_NAME) : isMystery ? MYSTERY_DEF : pickBlob(rnd));
    const b = { id: idx, ...t, x: (rnd() - 0.5) * 8, z: -55, state: 'walking', owner: null, base: -1, slot: -1, mesh: null, surfY: 0.3 };
    b.mesh = isMystery ? buildMysteryMesh(b) : buildBlobMesh(b);
    b.mesh.traverse(o => o.userData.sabBlob = idx);
    game.scene.add(b.mesh);
    blobs.set(idx, b);
  }
  // The blob inside a Mystery Block is fixed per (day, block id) on its own
  // seeded stream, so every client in the room reveals the same blob without
  // any new wire message. pickBlob never returns the secret Scout Blob
  // (secret weight is 0), so a block can never grant it.
  function revealBlobFor(idx) { return pickBlob(mulberry(seed + idx * 104729)); }
  function announceMystery(idx) {
    const b = blobs.get(idx);
    if (b?.rarity === 'mystery') game.sys('❓ A Mystery Block appeared on the conveyor — 1,000 coins for a random blob!');
  }
  // Crack a Mystery Block open: the block bursts and the revealed blob runs
  // home to the buyer's base like a normal buy. Keeps the block's id, so the
  // 'buy' relay carries the reveal to every client with no extra message.
  // Returns false if the buyer's base is full (block stays put, no coins lost).
  function openMysteryBlock(b, buyerPid) {
    const base = baseFor(buyerPid);
    const slot = freeSlot(base);
    if (slot < 0) return false;
    const reveal = revealBlobFor(b.id);
    const bx = b.x, bz = b.z;
    removeBlob(b.id);
    burst(bx, 1.5, bz, 0xb388ff); burst(bx, 1.5, bz, 0xffd700);
    const nb = { id: b.id, ...reveal, x: bx, z: bz, state: 'returning', owner: buyerPid, base, slot, mesh: null, surfY: 0.3 };
    nb.mesh = buildBlobMesh(nb);
    nb.mesh.traverse(o => o.userData.sabBlob = nb.id);
    game.scene.add(nb.mesh);
    blobs.set(nb.id, nb);
    drawLabel(nb);
    game.sys(`🎁 ${playerName(buyerPid)} opened a Mystery Block and got a ${reveal.rarity} ${reveal.name}!`);
    return true;
  }
  function removeBlob(idx) {
    const b = blobs.get(idx);
    if (b?.mesh) game.scene.remove(b.mesh);
    blobs.delete(idx);
  }
  function refreshHud() {
    const mine = [...blobs.values()].filter(b => b.owner === game.myId && b.state === 'owned');
    coinsEl.textContent = Math.floor(coins).toLocaleString();
    incEl.textContent = mine.reduce((s, b) => s + b.income, 0) * incomeMult();
    ownedEl.textContent = mine.length;
    mystPill.style.display = [...blobs.values()].some(b => b.state === 'walking' && b.rarity === 'mystery') ? '' : 'none';
    if (Date.now() - rebArmAt >= 4000) rebBtn.textContent = `♻️×${rebirths} Rebirth ${rebirthCost().toLocaleString()}`;
    saveProgress(); // autosave on every HUD refresh (buys, events, income ticks)
  }
  function playerPos(pid) {
    if (pid === game.myId) return game.pos;
    return game.players.get(pid)?.char?.position || null;
  }
  function playerName(pid) {
    if (pid === game.myId) return game.me?.name || 'You';
    return game.players.get(pid)?.name || 'Someone';
  }
  // Wire transport: server.js is at the push size cap, so blob events ride the
  // existing jam relay (server broadcasts any jam track < 20 chars). Format:
  // 'blob:<action>:<id>' — game.js intercepts these before the jam handler.
  function sendBlob(a, b) { game.send({ t: 'jam', track: 'blob:' + a + ':' + b }); }
  function onBlobWire(fromId, track) {
    const parts = track.split(':');
    if (parts.length !== 3) return;
    onBlob({ id: fromId, a: parts[1], b: Number(parts[2]) });
  }

  // --- remote events (from the blob relay) ---
  function onBlob(m) {
    const from = m.id, a = m.a, bid = m.b;
    if (a === 'buy') {
      let b = blobs.get(bid);
      if (!b) { spawnBlob(bid); b = blobs.get(bid); }
      if (!b) return;
      if (bid === SCOUT_BLOB_ID) {
        // the Scout grant: placed straight into the owner's base, never walked the belt
        if (b.state === 'owned' && b.owner === from) return;
        const base = baseFor(from);
        const slot = freeSlot(base);
        if (slot < 0) return;
        b.state = 'owned'; b.owner = from; b.base = base; b.slot = slot;
        const p = sabSlotPos(base, slot);
        b.x = p.x; b.z = p.z; b.surfY = 0.72;
        drawLabel(b);
      } else if (b.rarity === 'mystery') {
        // a Mystery Block someone opened: same reveal on every client
        openMysteryBlock(b, from);
      } else {
        if (b.state !== 'walking') return;
        const base = baseFor(from);
        const slot = freeSlot(base);
        if (slot < 0) return;
        b.state = 'returning'; b.owner = from; b.base = base; b.slot = slot;
        burst(b.x, 1.5, b.z, 0xffd700); drawLabel(b);
        game.sys(`🫧 ${playerName(from)} bought ${b.name}!`);
      }
    } else if (a === 'steal') {
      const b = blobs.get(bid);
      if (!b || b.state !== 'owned') return;
      steals.set(from, { blobId: bid, endsAt: Date.now() + 3000 });
    } else if (a === 'grab') {
      const b = blobs.get(bid);
      if (!b || b.state !== 'owned') return;
      if (b.noSteal) return; // the Scout Blob can never be carried off
      b.state = 'following'; b.thief = from; b.owner = null;
      steals.delete(from);
      burst(b.x, 1.5, b.z, 0xff5e8a); drawLabel(b);
      game.sys(`🫧 ${playerName(from)} grabbed ${b.name}!`);
    } else if (a === 'deliver') {
      const b = blobs.get(bid);
      if (!b || b.state !== 'following') return;
      const base = baseFor(from);
      const slot = freeSlot(base);
      if (slot < 0) { b.state = 'owned'; b.owner = from; b.base = base; b.slot = -1; return; }
      b.state = 'returning'; b.owner = from; b.base = base; b.slot = slot; b.thief = null;
      burst(b.x, 1.5, b.z, 0xffd700); drawLabel(b);
      game.sys(`🫧 ${playerName(from)} stole ${b.name}!`);
    } else if (a === 'sell') {
      const b = blobs.get(bid);
      if (b && b.owner === from && (b.state === 'owned' || b.state === 'returning')) removeBlob(bid);
    } else if (a === 'reb') {
      if (bid === from) { // track id must be the sender's own pid (anti-grief)
        applyRebirth(from);
        if (from !== game.myId) {
          rebirthsByPid.set(from, (rebirthsByPid.get(from) || 0) + 1);
          refreshBaseExpansions();
          game.sys(`♻️ ${playerName(from)} rebirthed — their base grew!`);
        }
      }
    } else if (a === 'rebcount') {
      // a player announcing their total rebirth count (on join / rebirth)
      if (from !== game.myId && Number.isFinite(bid) && bid >= 0) {
        rebirthsByPid.set(from, Math.min(100, Math.floor(bid)));
        refreshBaseExpansions();
      }
    } else if (a === 'slap') {
      const target = bid;
      steals.delete(target);
      if (target === game.myId) {
        // knockback away from the slapper
        const sp = playerPos(from);
        if (sp) {
          const dx = game.pos.x - sp.x, dz = game.pos.z - sp.z;
          const d = Math.max(0.1, Math.hypot(dx, dz));
          game.pos.x += dx / d * 6; game.pos.z += dz / d * 6;
        }
        if (mySteal) { mySteal = null; game.sys('👋 Slapped! Your steal was stopped!'); }
      } else {
        game.sys(`👋 ${playerName(from)} slapped ${playerName(target)}!`);
      }
    }
    refreshHud();
  }

  // --- local actions ---
  function doBuy(b) {
    if (b.state !== 'walking') return;
    if (game.pos.distanceTo(new THREE.Vector3(b.x, game.pos.y, b.z)) > 8) { game.sys('Too far from that blob!'); return; }
    if (coins < b.price) { game.sys('Not enough Blob Coins!'); return; }
    const slot = freeSlot(myBase());
    if (slot < 0) { game.sys('Your base is full!'); return; }
    if (b.rarity === 'mystery') {
      coins -= b.price;
      if (openMysteryBlock(b, game.myId)) { sendBlob('buy', b.id); refreshHud(); }
      else { coins += b.price; game.sys('Your base is full!'); }
      return;
    }
    coins -= b.price;
    b.state = 'returning'; b.owner = game.myId; b.base = myBase(); b.slot = slot;
    burst(b.x, 1.5, b.z, 0xffd700); drawLabel(b);
    sendBlob('buy', b.id);
    game.sys(`🫧 You bought ${b.name}!`);
    refreshHud();
  }
  function doSell(b) {
    if (b.state !== 'owned' || b.owner !== game.myId) return;
    const refund = Math.floor(b.price / 2);
    coins += refund;
    removeBlob(b.id);
    sendBlob('sell', b.id);
    game.sys(`💰 Sold ${b.name} for ${refund} Blob Coins`);
    refreshHud();
  }
  // Rebirth wipes a player's blobs: owned/returning are removed, a blob they
  // were carrying drops back onto the belt. Applied locally for the rebirther
  // and mirrored on every other client via the 'reb' relay.
  function applyRebirth(pid) {
    for (const b of [...blobs.values()]) {
      if (b.owner === pid && (b.state === 'owned' || b.state === 'returning')) removeBlob(b.id);
      else if (b.thief === pid && b.state === 'following') { b.state = 'walking'; b.thief = null; b.owner = null; b.z = -55; b.x = Math.max(-4, Math.min(4, b.x)); drawLabel(b); }
    }
    steals.delete(pid);
    if (pid === game.myId) mySteal = null;
  }
  function doRebirth() {
    const cost = rebirthCost();
    if (coins < cost) { game.sys(`♻️ You need ${cost.toLocaleString()} Blob Coins to rebirth (you have ${Math.floor(coins).toLocaleString()})`); refreshHud(); return; }
    sendBlob('reb', game.myId);
    applyRebirth(game.myId);
    coins = startCoins();
    rebirths++;
    refreshBaseExpansions();
    announceRebirths(true);
    game.sys(`♻️ REBIRTH! Your income is now ×${incomeMult()} forever. Your base grew — ${sabSlotsFor(rebirths)} blob slots now!`);
    refreshHud();
  }
  function doSteal(b) {
    if (b.state !== 'owned' || b.owner === game.myId) return;
    if (b.noSteal) { game.sys(`🖤 ${b.name} can't be stolen — it belongs to @scout!`); return; }
    if (game.pos.distanceTo(new THREE.Vector3(b.x, game.pos.y, b.z)) > 8) { game.sys('Too far from that blob!'); return; }
    mySteal = { blobId: b.id, endsAt: Date.now() + (hasPass('pass_faststeal') ? 1500 : 3000) }; // VR: Fast Steal pass
    steals.set(game.myId, mySteal);
    sendBlob('steal', b.id);
    game.sys(`🫧 Stealing ${b.name}… stay close!`);
  }
  function doSlap(pid) {
    const now = Date.now();
    if (now - lastSlap < 2000) return;
    lastSlap = now;
    const pp = playerPos(pid);
    if (!pp) return;
    if (game.pos.distanceTo(new THREE.Vector3(pp.x, game.pos.y, pp.z)) > 6) { game.sys('Too far to slap!'); return; }
    sendBlob('slap', pid);
    const stopped = steals.has(pid);
    steals.delete(pid);
    if (stopped) game.sys(`👋 You slapped ${playerName(pid)} and stopped the steal!`);
    else game.sys(`👋 You slapped ${playerName(pid)}!`);
  }

  // --- clicks ---
  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  let downPos = null;
  function onDown(e) { downPos = [e.clientX, e.clientY]; }
  function onUp(e) {
    if (!downPos) return;
    const moved = Math.hypot(e.clientX - downPos[0], e.clientY - downPos[1]);
    downPos = null;
    if (moved > 6) return; // was a camera drag
    if (e.target !== game.canvas) return;
    mouse.x = (e.clientX / innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / innerHeight) * 2 + 1;
    if (document.pointerLockElement === game.canvas) { mouse.x = 0; mouse.y = 0; } // VR: mouse look aims through the crosshair
    ray.setFromCamera(mouse, game.camera);
    const hits = ray.intersectObjects([...blobs.values()].map(b => b.mesh).filter(Boolean), true);
    if (hits.length) {
      let o = hits[0].object;
      while (o && o.userData.sabBlob === undefined) o = o.parent;
      if (o) {
        const b = blobs.get(o.userData.sabBlob);
        if (b) {
          if (b.state === 'walking') doBuy(b);
          else if (b.state === 'owned' && b.owner !== game.myId) doSteal(b);
          else if (b.state === 'owned' && sellMode) doSell(b);
          return;
        }
      }
    }
    const phits = ray.intersectObjects([...game.players.values()].map(p => p.char).filter(Boolean), true);
    if (phits.length) {
      // find nearest player to the hit point
      let best = null, bd = 1e9;
      for (const [pid, p] of game.players) {
        const d = p.char.position.distanceTo(phits[0].point);
        if (d < bd) { bd = d; best = pid; }
      }
      if (best != null && bd < 4) doSlap(best);
    }
  }
  game.canvas.addEventListener('pointerdown', onDown);
  game.canvas.addEventListener('pointerup', onUp);

  // --- tick ---
  let lastIncome = 0;
  function tick(dt, now) {
    const t = Date.now();
    // restore saved progress as soon as your player id is known (before the
    // beacon, so the beacon marks your restored base)
    if (!restoredSave && game.myId != null) restoreSave();
    if (game.myId != null) announceRebirths(); // let the room know my rebirth count
    if (game.myId != null && !scoutGrantChecked) { scoutGrantChecked = true; grantScoutBlob(); }
    // claim + mark your base as soon as your player id is known; move the
    // marker (quietly) if your rank — and so your base — changed
    if (!baseMarker && game.myId != null) makeBaseMarker();
    else if (baseMarker && game.myId != null && myBase() !== baseMarker.idx) {
      game.scene.remove(baseMarker.grp); baseMarker = null; makeBaseMarker(true);
    }
    if (baseMarker) baseMarker.ringMat.opacity = 0.6 + Math.sin(t / 500) * 0.3;
    // keep every owned blob in its owner's current base: heals transient
    // disagreements (e.g. two players joining at the same instant) and the
    // shuffle when someone leaves mid-game
    noteLeavers();
    refreshBaseExpansions();
    for (const b of blobs.values()) {
      if ((b.state === 'owned' || b.state === 'returning') && b.owner != null) {
        const want = baseFor(b.owner);
        const cap = sabSlotsFor(rebirthsOf(b.owner));
        if (want !== b.base || b.slot >= cap) {
          const slot = freeSlot(want);
          if (slot >= 0) {
            b.base = want; b.slot = slot;
            // 'owned' blobs sit still (their x/z only change while
            // returning), so send them gliding to the new slot instead of
            // leaving them stranded in the old base
            if (b.state === 'owned') b.state = 'returning';
          }
        }
      }
    }
    // deterministic spawning
    if (t - lastSpawn > 2500) {
      lastSpawn = t;
      const walking = [...blobs.values()].filter(b => b.state === 'walking').length;
      if (walking < 12) { const si = spawnIdx++; spawnBlob(si); announceMystery(si); }
    }
    // my steal timer
    if (mySteal) {
      const sb = blobs.get(mySteal.blobId);
      if (!sb || sb.state !== 'owned' || game.pos.distanceTo(new THREE.Vector3(sb.x, game.pos.y, sb.z)) > 8) {
        mySteal = null; steals.delete(game.myId); // moved away or blob gone: cancel
      } else if (t >= mySteal.endsAt) {
        mySteal = null;
        sb.state = 'following'; sb.thief = game.myId; sb.owner = null;
        burst(sb.x, 1.5, sb.z, 0xff5e8a); drawLabel(sb);
        sendBlob('grab', sb.id);
        game.sys(`🫧 You grabbed ${sb.name}! Run to your base!`);
      }
    }
    // expire stale remote steals
    for (const [pid, s] of steals) if (t > s.endsAt + 1000) steals.delete(pid);
    // blob movement
    for (const b of [...blobs.values()]) {
      if (b.state === 'walking') {
        b.z += 5 * dt; b.surfY = 0.3;
        if (b.z > 55) removeBlob(b.id);
      } else if (b.state === 'returning') {
        const p = sabSlotPos(b.base, b.slot);
        const dx = p.x - b.x, dz = p.z - b.z;
        const d = Math.hypot(dx, dz);
        // rise smoothly from belt height to pad height as it nears its slot
        b.surfY = 0.3 + 0.42 * (1 - Math.min(1, d / 6));
        if (d < 0.5) { b.x = p.x; b.z = p.z; b.state = 'owned'; b.surfY = 0.72; }
        else { b.x += dx / d * 8 * dt; b.z += dz / d * 8 * dt; }
      } else if (b.state === 'following') {
        b.surfY = 0.3;
        const tp = playerPos(b.thief);
        if (!tp) { b.state = 'owned'; continue; }
        const dx = tp.x - b.x, dz = tp.z - b.z;
        const d = Math.hypot(dx, dz);
        if (d > 2) { b.x += dx / d * 7 * dt; b.z += dz / d * 7 * dt; }
        if (b.thief === game.myId) {
          const bp = SAB_BASES[myBase()];
          if (Math.hypot(game.pos.x - bp.x, game.pos.z - bp.z) < 8) {
            const slot = freeSlot(myBase());
            if (slot >= 0) {
              b.state = 'returning'; b.owner = game.myId; b.base = myBase(); b.slot = slot; b.thief = null;
              burst(b.x, 1.5, b.z, 0xffd700); drawLabel(b);
              sendBlob('deliver', b.id);
              game.sys(`🫧 You stole ${b.name}!`);
            }
          }
        }
      }
      if (b.mesh) {
        const refs = b.mesh.userData.refs;
        const moving = b.state !== 'owned';
        // face movement direction (smooth turn)
        const dx = b.x - (b.px ?? b.x), dz = b.z - (b.pz ?? b.z);
        if (Math.abs(dx) + Math.abs(dz) > 0.001) {
          const target = Math.atan2(dx, dz);
          let d = target - b.mesh.rotation.y;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          b.mesh.rotation.y += d * Math.min(1, dt * 10);
        }
        b.px = b.x; b.pz = b.z;
        // squash & stretch + bob + waddle
        const ph = t / 1000 * (moving ? 7 : 2.2) + b.id * 1.3;
        const sq = Math.sin(ph);
        const sy = 0.85 + sq * (moving ? 0.1 : 0.04);
        refs.body.scale.set(1 - sq * 0.05, sy, 1 - sq * 0.05);
        const groundY = b.state === 'owned' ? 0.72 : (b.surfY ?? 0.3);
        b.mesh.position.set(b.x, groundY + Math.abs(Math.sin(ph)) * 0.18, b.z);
        refs.feet[0].position.y = 0.24 + (moving ? Math.max(0, Math.sin(ph)) * 0.22 : 0);
        refs.feet[1].position.y = 0.24 + (moving ? Math.max(0, Math.sin(ph + Math.PI)) * 0.22 : 0);
        refs.arms[0].rotation.z = Math.sin(ph) * 0.35;
        refs.arms[1].rotation.z = -Math.sin(ph) * 0.35;
        // blink every few seconds
        const blink = ((t / 1000 + b.id * 1.7) % 3.7) < 0.12 ? 0.12 : 1;
        for (const e of refs.eyes) e.scale.y = blink;
        // rarity ring pulse + glow
        refs.ring.material.emissiveIntensity = 0.7 + Math.sin(t / 500 + b.id) * 0.35;
        const gs = 1 + Math.sin(t / 500 + b.id) * 0.08;
        refs.glowDisc.scale.set(gs, gs, 1);
        if (refs.sparkles) refs.sparkles.rotation.y = t / 1000;
        if (refs.aura) refs.aura.material.opacity = 0.4 + Math.sin(t / 500 + b.id) * 0.15;
        if (refs.halo) { refs.halo.rotation.y = t / 1000 * 0.8; refs.halo.position.y = 2.75 + Math.sin(t / 800) * 0.08; }
        if (refs.spinHat) { refs.spinHat.rotation.y = t / 1000 * 2; refs.spinHat.position.y = 2.65 + Math.sin(t / 700) * 0.1; }
        // rainbow blob cycles hue
        if (b.name === 'Rainbow Blob' || b.name === 'Galaxy Blob') refs.bodyMat.color.setHSL(((t / 3000) + b.id * 0.13) % 1, 0.85, 0.6);
      }
    }
    tickBursts(dt);
    // income
    if (t - lastIncome > 1000) {
      lastIncome = t;
      let inc = 0;
      for (const b of blobs.values()) if (b.owner === game.myId && b.state === 'owned') inc += b.income;
      coins += inc * incomeMult();
      refreshHud();
    }
  }
  // ---------- VR additions (VoxelRush rooms) ----------
  // FunTopia rooms never told a newcomer what was already owned or on the belt.
  // VoxelRush sends that once per join: each player announces their owned blobs
  // (with the blob itself, like a v2 save) and the room host sends the belt.
  function ownedList() {
    return [...blobs.values()].filter(b => b.owner === game.myId && (b.state === 'owned' || b.state === 'returning'))
      .map(b => [b.id, b.slot, { name: b.name, rarity: b.rarity, price: b.price, income: b.income, color: b.color, hat: b.hat || null, noSteal: !!b.noSteal }]);
  }
  function applyOwned(from, list) {
    if (from === game.myId || !Array.isArray(list)) return;
    const base = baseFor(from);
    for (const e of list.slice(0, SAB_MAX_SLOTS)) {
      if (!Array.isArray(e) || !Number.isInteger(e[0]) || e[0] < 0) continue;
      const [id, slotIn, def] = e;
      if (!def || typeof def.name !== 'string' || def.name.length > 18 || RARITY_W[def.rarity] === undefined) continue;
      let b = blobs.get(id);
      if (b && b.owner === from && (b.state === 'owned' || b.state === 'returning') && b.name === def.name) continue;
      if (b) removeBlob(id);
      spawnBlob(id, undefined, def);
      b = blobs.get(id); if (!b) continue;
      let slot = Number.isInteger(slotIn) && slotIn >= 0 && slotIn < SAB_MAX_SLOTS ? slotIn : -1;
      if (slot < 0 || [...blobs.values()].some(o => o !== b && o.base === base && o.slot === slot && (o.state === 'owned' || o.state === 'returning'))) slot = freeSlot(base);
      if (slot < 0) { removeBlob(id); continue; }
      b.state = 'owned'; b.owner = from; b.base = base; b.slot = slot;
      const p = sabSlotPos(base, slot); b.x = p.x; b.z = p.z; b.surfY = 0.72;
      drawLabel(b);
    }
    refreshHud();
  }
  // ls = ms since the host's last spawn, so every client's spawn clock fires in step
  function beltSnapshot() { return { si: spawnIdx, ls: Date.now() - lastSpawn, w: [...blobs.values()].filter(b => b.state === 'walking').map(b => [b.id, +b.x.toFixed(2), +b.z.toFixed(2)]) }; }
  // Reconcile with the host's belt (sent on join and every ~2 s): add missing
  // walking blobs, drop extras, pull positions back in line and adopt the
  // host's spawn index + spawn-clock phase, so both belts stay identical.
  function applyBelt(s) {
    if (!s || !Array.isArray(s.w) || !Number.isInteger(s.si) || s.si < 0) return;
    const hw = new Map();
    for (const e of s.w.slice(0, 40)) if (Array.isArray(e) && Number.isInteger(e[0]) && e[0] >= 0 && e[0] < s.si) hw.set(e[0], e);
    for (const b of [...blobs.values()]) if (b.state === 'walking' && !hw.has(b.id)) removeBlob(b.id);
    for (const [id, x, z] of hw.values()) {
      let b = blobs.get(id);
      if (b && b.state !== 'walking') continue; // bought / owned here already (event in flight to the host)
      if (!b) { spawnBlob(id); b = blobs.get(id); if (!b) continue; announceMystery(id); }
      const hz = Number.isFinite(+z) ? +z : -55;
      if (Math.abs(b.z - hz) > 0.4) b.z = hz;
      if (Number.isFinite(+x)) b.x = +x;
    }
    spawnIdx = s.si;
    const ls = Number.isFinite(+s.ls) ? Math.max(0, Math.min(2500, +s.ls)) : 0;
    lastSpawn = Date.now() - ls;
    refreshHud();
  }
  // A leaver's blobs stay in their base, stealable (as in FunTopia), under a
  // fresh local id so a newcomer who gets the same seat number doesn't inherit them.
  let leftN = 0;
  function playerLeft(pid) {
    const base = baseFor(pid), nid = -1000 - (++leftN);
    frozenBases.set(nid, base);
    for (const b of blobs.values()) {
      if (b.owner === pid) b.owner = nid;
      if (b.thief === pid && b.state === 'following') { b.state = 'owned'; b.thief = null; b.owner = nid; }
    }
    steals.delete(pid); rebirthsByPid.delete(pid);
  }
  // Keyboard actions (no clicking needed): E = buy / steal nearest, Q = slap nearest, X = sell nearest own.
  function nearestBlob(f, max) {
    let best = null, bd = max;
    for (const b of blobs.values()) { if (!f(b)) continue; const d = Math.hypot(b.x - game.pos.x, b.z - game.pos.z); if (d < bd) { bd = d; best = b; } }
    return best;
  }
  function keyUse() {
    const w = nearestBlob(b => b.state === 'walking', 8);
    if (w) { doBuy(w); return; }
    const s = nearestBlob(b => b.state === 'owned' && b.owner !== game.myId, 8);
    if (s) { doSteal(s); return; }
    game.sys('Walk up to a blob on the conveyor to buy it, or an enemy blob to steal it');
  }
  function keySell() {
    const b = nearestBlob(o => o.state === 'owned' && o.owner === game.myId, 8);
    if (b) doSell(b); else game.sys('💰 Walk up to one of your blobs to sell it');
  }
  function keySlap() {
    let best = null, bd = 6;
    for (const [pid, p] of game.players) { if (!p.char) continue; const d = Math.hypot(p.char.position.x - game.pos.x, p.char.position.z - game.pos.z); if (d < bd) { bd = d; best = pid; } }
    if (best != null) doSlap(best); else game.sys('Nobody close enough to slap');
  }

  // seed a few blobs immediately
  coins = startCoins(); // Big Start pass; a restored save overrides this on the first tick
  for (let i = 0; i < 6; i++) { const si = spawnIdx++; spawnBlob(si); announceMystery(si); }
  refreshHud();
  game.sys('🫧 Steal a Blob! Buy blobs on the conveyor, steal from rivals, slap thieves!');

  return {
    tick,
    onBlob,
    onBlobWire,
    // VR additions
    ownedList, applyOwned, beltSnapshot, applyBelt, playerLeft, keyUse, keySell, keySlap,
    rebirth: () => rebBtn.onclick(), toggleSell: () => sellBtn.onclick(), sellAll: () => sellAllBtn.onclick(), passes: () => passBtn.onclick(),
    blobs, steals, baseFor, myBase, freeSlot, get coins() { return coins; }, set coins(v) { coins = v; refreshHud(); },
    get rebirths() { return rebirths; }, get mySteal() { return mySteal; }, hasPass, incomeMult, panel,
    destroy() {
      saveProgress(); // final flush on leaving the game
      game.canvas.removeEventListener('pointerdown', onDown);
      game.canvas.removeEventListener('pointerup', onUp);
      for (const b of blobs.values()) if (b.mesh) game.scene.remove(b.mesh);
      for (const br of bursts) game.scene.remove(br.grp);
      bursts.length = 0;
      blobs.clear();
      for (const ex of baseExpansions.values()) {
        game.scene.remove(ex.grp);
        if (ex.solid) { const si = game.solids.indexOf(ex.solid); if (si >= 0) game.solids.splice(si, 1); }
      }
      baseExpansions.clear();
      if (baseMarker) game.scene.remove(baseMarker.grp);
      hud.remove(); style.remove(); panel.remove();
    },
  };
}
