// Dustfall Trail — world builder for VoxelRush.
// Original voxel desert town, canyon and trails for chapters 1-6.
// Hero: Cole "Dusty" Reed, mail-rider. Horse: Comet.
// buildWorld(G, ch, S) builds one chapter into G.scene and returns
// { npcs, spots, horse, dust, update(dt, t) }.
// clearWorld(G, world) removes everything buildWorld added.
import { T } from '../vr.js?v=1';
import { M } from '../models.js?v=1';
import { buildPlayer, animatePlayer } from '../player.js?v=1';

// Module-level group: everything buildWorld adds lives under it, so
// clearWorld can remove it without touching the shell's own scene items.
let worldGroup = null;

const SAND = 0xd9b380;
const DIRT = 0xb98d5a;
const WOOD = 0x8a5a2b;
const WOOD_DARK = 0x6b4226;
const WOOD_LIGHT = 0xc58a4a;
const STONE = 0x9a8a7a;
const RED_ROCK = 0xa34a2e;
const RED_ROCK_DARK = 0x8a3a22;
const CACTUS = 0x3d8a4a;
const LEAF = 0x4c9a3f;

// Per-chapter lighting. Background and fog colours match the chapter
// mood; the sun colour, height and strength follow the time of day.
// Exported as SKY so the atmosphere module can match the sun to it.
export const SKY = {
  1: { bg: 0xff9a3c, fog: [0xff9a3c, 40, 140], sun: 0xffb36b, sunI: 1.9, sunPos: [-28, 10, 18] },
  2: { bg: 0x8ec9e8, fog: [0xcfe8f2, 50, 160], sun: 0xfff6dd, sunI: 2.4, sunPos: [12, 42, 10] },
  3: { bg: 0xc47a3a, fog: [0xc47a3a, 8, 55], sun: 0xe08a3a, sunI: 1.1, sunPos: [-18, 14, -8] },
  4: { bg: 0xffb347, fog: [0xffb347, 40, 140], sun: 0xffc06a, sunI: 1.9, sunPos: [-30, 16, 12] },
  5: { bg: 0x7a5a9a, fog: [0x8a6a9a, 30, 120], sun: 0xd98ab0, sunI: 1.2, sunPos: [-24, 9, -14] },
  6: { bg: 0xffd27a, fog: [0xffd27a, 40, 150], sun: 0xffd98a, sunI: 2.0, sunPos: [30, 12, 14] },
};
const LIGHT = SKY;

// NPC looks: buildPlayer colours { head, torso, larm, rarm, lleg, rleg }.
// Everyone gets a voxel hat where it fits; the kid (Pip) gets a cap.
const NPC_DEFS = {
  ada: {
    colors: { head: '#f2b38a', torso: '#d94f70', larm: '#f2b38a', rarm: '#f2b38a', lleg: '#5d4037', rleg: '#5d4037' },
    face: 'smile', hat: 0x8a5a2b, band: 0xd94f70, scale: 0.35,
  },
  merchant: {
    colors: { head: '#8d5524', torso: '#2e7d32', larm: '#8d5524', rarm: '#8d5524', lleg: '#37474f', rleg: '#37474f' },
    face: 'smile', hat: 0x2e7d32, band: 0xffd23f, scale: 0.35,
  },
  kid: {
    colors: { head: '#ffe0bd', torso: '#ffca28', larm: '#ffe0bd', rarm: '#ffe0bd', lleg: '#1565c0', rleg: '#1565c0' },
    face: 'grin', hat: 0xffca28, band: 0x1565c0, scale: 0.28,
  },
  hoarder: {
    colors: { head: '#c68642', torso: '#5d4037', larm: '#c68642', rarm: '#c68642', lleg: '#3e2723', rleg: '#3e2723' },
    face: 'smile', hat: 0x6d4c41, band: 0x8d6e63, scale: 0.35,
  },
  rosa: {
    colors: { head: '#ffe0bd', torso: '#7e57c2', larm: '#ffe0bd', rarm: '#ffe0bd', lleg: '#4a148c', rleg: '#4a148c' },
    face: 'smile', hat: 0x7e57c2, band: 0xffd23f, scale: 0.35,
  },
  sam: {
    colors: { head: '#8d5524', torso: '#1565c0', larm: '#8d5524', rarm: '#8d5524', lleg: '#5d4037', rleg: '#5d4037' },
    face: 'smile', hat: 0x6b4226, band: 0xffd23f, scale: 0.35,
  },
};

// Who is where, per chapter. Positions match the spots below.
const NPC_PLACEMENTS = {
  1: [
    { name: 'ada', x: -2, z: 2.5, rot: 0.6 },
    { name: 'merchant', x: 13, z: -8, rot: Math.PI },
    { name: 'rosa', x: -10, z: 8, rot: -0.8 },
  ],
  2: [
    { name: 'ada', x: -2, z: 2.5, rot: 0.6 },
    { name: 'merchant', x: 13, z: -8, rot: Math.PI },
    { name: 'rosa', x: -10, z: 8, rot: -0.8 },
    { name: 'kid', x: 4, z: 3.5, rot: -2.2 },
  ],
  3: [
    { name: 'kid', x: 38, z: 5, rot: Math.PI * 0.75 },
    { name: 'ada', x: -6, z: 4, rot: 1.2 },
    { name: 'sam', x: 24, z: 2, rot: -1.4 },
    { name: 'rosa', x: -36, z: 3, rot: 0.5 },
  ],
  4: [
    { name: 'sam', x: -3.5, z: -33, rot: Math.PI },
    { name: 'rosa', x: -7, z: -30, rot: 0.4 },
    { name: 'kid', x: -1, z: -31, rot: 0.2 },
    { name: 'merchant', x: -8, z: -30, rot: 0.8 },
  ],
  5: [
    { name: 'hoarder', x: 20, z: -47.5, rot: Math.PI * 0.9 },
    { name: 'ada', x: -2, z: 2.5, rot: 0.6 },
    { name: 'merchant', x: 13, z: -8, rot: Math.PI },
    { name: 'rosa', x: -10, z: 8, rot: -0.8 },
    { name: 'kid', x: 4, z: 3.5, rot: -2.2 },
  ],
  6: [
    { name: 'ada', x: -2, z: 2.5, rot: 0.6 },
    { name: 'rosa', x: -6, z: 3, rot: -0.5 },
    { name: 'sam', x: -32, z: 2, rot: 1.4 },
    { name: 'merchant', x: 13, z: -8, rot: Math.PI },
    { name: 'kid', x: -4, z: 5, rot: 0.9 },
    { name: 'hoarder', x: 4, z: 4.5, rot: -0.7 },
  ],
};

// Interaction spots per chapter. Every id the chapter tasks use is here.
const SPOTS = {
  1: [
    { id: 'ada', x: -2, z: 2.5, r: 3, label: 'Ada by the well' },
    { id: 'saloon', x: -14, z: -7, r: 3.5, label: 'Saloon door' },
    { id: 'store', x: 13, z: -8, r: 3.5, label: 'General store' },
  ],
  2: [
    { id: 'ada', x: -2, z: 2.5, r: 3, label: 'Ada by the well' },
    { id: 'well', x: 0, z: 0, r: 3, label: 'The dry well' },
    { id: 'store', x: 13, z: -8, r: 3.5, label: 'General store' },
    { id: 'pump', x: 2.5, z: 1.5, r: 2.5, label: 'Old pump' },
  ],
  3: [
    { id: 'trail', x: 24, z: 4, r: 4, label: 'East trail' },
    { id: 'kid', x: 38, z: 5, r: 3, label: 'Pip on the trail' },
    { id: 'lantern', x: 30, z: 4, r: 3, label: 'Trail lantern' },
    { id: 'gate', x: -38, z: 0, r: 4, label: 'Town gate' },
  ],
  4: [
    { id: 'bridge', x: 0, z: -38, r: 4, label: 'Broken bridge' },
    { id: 'planks', x: -4, z: -33.5, r: 3, label: 'Spare planks' },
    { id: 'canyon', x: 0, z: -48, r: 4, label: 'Canyon pass' },
  ],
  5: [
    { id: 'wagon', x: -28, z: 6, r: 3.5, label: 'Water wagon' },
    { id: 'clues', x: 10, z: -32, r: 3, label: 'Clues by the canyon' },
    { id: 'shack', x: 20, z: -50, r: 3.5, label: 'Hoarder shack' },
    { id: 'hoarder', x: 20, z: -47.5, r: 3, label: 'Hoarder Hobb' },
  ],
  6: [
    { id: 'ada', x: -2, z: 2.5, r: 3, label: 'Ada by the well' },
    { id: 'gate', x: -38, z: 0, r: 4, label: 'West gate' },
    { id: 'wagon', x: -28, z: 6, r: 3.5, label: 'Water wagon' },
    { id: 'canyon', x: 0, z: -48, r: 4, label: 'Canyon pass' },
  ],
};

function addHat(G, npc, hatColor, bandColor) {
  // buildPlayer rig is ~5.2 units tall in local space; head top ~5.2.
  // The npc group is scaled (~0.35), so these local sizes come out human-size.
  G.vox(2.6, 0.22, 2.6, hatColor, 0, 5.15, 0, npc);
  G.vox(1.5, 0.9, 1.5, hatColor, 0, 5.7, 0, npc);
  G.vox(1.56, 0.28, 1.56, bandColor, 0, 5.32, 0, npc);
}

function makeNpc(G, group, def, x, z, rot) {
  const npc = buildPlayer(def.colors, def.face);
  npc.scale.setScalar(def.scale);
  npc.position.set(x, 0, z);
  npc.rotation.y = rot || 0;
  group.add(npc);
  if (def.hat != null) addHat(G, npc, def.hat, def.band);
  G.shade(npc);
  return npc;
}

function makeBuilding(G, group, o) {
  // o: x, z, w, d, h, wall, roof, sign (colour of the sign board), rot,
  // upper (second floor), porch (posts + awning), lit (glowing windows),
  // chimney (smoke-stack box on the roof).
  const g = new T.Group();
  g.position.set(o.x, 0, o.z);
  g.rotation.y = o.rot || 0;
  group.add(g);
  G.vox(o.w, o.h, o.d, o.wall, 0, o.h / 2, 0, g);
  if (o.upper) {
    G.vox(o.w * 0.72, 2.4, o.d * 0.8, o.wall, 0, o.h + 1.2, -o.d * 0.06, g);
    G.vox(o.w * 0.72 + 0.6, 0.4, o.d * 0.8 + 0.6, o.roof, 0, o.h + 2.55, -o.d * 0.06, g);
    G.vox(0.9, 0.9, 0.15, 0xffe9a8, -o.w * 0.2, o.h + 1.2, o.d * 0.36, g);
    G.vox(0.9, 0.9, 0.15, 0xffe9a8, o.w * 0.2, o.h + 1.2, o.d * 0.36, g);
  }
  G.vox(o.w + 0.8, 0.5, o.d + 0.8, o.roof, 0, o.h + (o.upper ? 2.85 : 0.25), 0, g);
  G.vox(o.w * 0.5, 0.4, o.d * 0.5, o.roof, 0, o.h + (o.upper ? 3.25 : 0.65), 0, g);
  if (o.chimney) {
    G.vox(0.7, 1.6, 0.7, 0x8a5a4a, o.w * 0.28, o.h + 1.1, -o.d * 0.2, g);
    G.vox(0.9, 0.25, 0.9, 0x6b4226, o.w * 0.28, o.h + 1.95, -o.d * 0.2, g);
  }
  // Porch: two posts and an awning shading the door.
  if (o.porch) {
    G.vox(0.28, 2.4, 0.28, WOOD_DARK, -o.w / 2 + 0.5, 1.2, o.d / 2 + 1.0, g);
    G.vox(0.28, 2.4, 0.28, WOOD_DARK, o.w / 2 - 0.5, 1.2, o.d / 2 + 1.0, g);
    G.vox(o.w * 0.9, 0.22, 1.6, o.roof, 0, 2.6, o.d / 2 + 0.9, g);
  }
  // Door on the +z face, two windows beside it, sign board above the door.
  G.vox(1.4, 2.4, 0.2, 0x3a2a1a, 0, 1.2, o.d / 2 + 0.05, g);
  const winL = G.vox(1.0, 1.0, 0.15, 0xffe9a8, -o.w / 2 + 1.2, 2.2, o.d / 2 + 0.05, g);
  const winR = G.vox(1.0, 1.0, 0.15, 0xffe9a8, o.w / 2 - 1.2, 2.2, o.d / 2 + 0.05, g);
  if (o.lit) {
    // Warm lamplight in the windows on evening chapters.
    for (const w of [winL, winR]) {
      w.material.emissive = new T.Color(0xffb347);
      w.material.emissiveIntensity = 0.95;
    }
  }
  // Shutters beside the windows.
  G.vox(0.35, 1.1, 0.1, WOOD_DARK, -o.w / 2 + 0.5, 2.2, o.d / 2 + 0.06, g);
  G.vox(0.35, 1.1, 0.1, WOOD_DARK, o.w / 2 - 0.5, 2.2, o.d / 2 + 0.06, g);
  if (o.sign != null) G.vox(o.w * 0.6, 0.7, 0.2, o.sign, 0, o.h - 0.6, o.d / 2 + 0.08, g);
  G.shade(g);
  return g;
}

function makeCactus(G, group, x, z, s) {
  const g = new T.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(s || 1);
  group.add(g);
  G.vox(0.7, 2.4, 0.7, CACTUS, 0, 1.2, 0, g);
  G.vox(0.5, 0.9, 0.5, CACTUS, 0.6, 1.1, 0, g);
  G.vox(0.5, 0.9, 0.5, CACTUS, -0.6, 1.5, 0, g);
  G.vox(0.5, 0.5, 0.5, 0xff6fae, 0, 2.6, 0, g);
  G.shade(g);
  return g;
}

function makeLantern(G, group, x, z, lanterns) {
  const g = new T.Group();
  g.position.set(x, 0, z);
  group.add(g);
  G.vox(0.25, 2.2, 0.25, WOOD_DARK, 0, 1.1, 0, g);
  const lamp = G.vox(0.55, 0.7, 0.55, 0xffd23f, 0, 2.4, 0, g);
  lamp.material.emissive = new T.Color(0xff9a1a);
  lamp.material.emissiveIntensity = 0.9;
  G.vox(0.7, 0.2, 0.7, WOOD_DARK, 0, 2.85, 0, g);
  lanterns.push(lamp);
  G.shade(g);
  return g;
}

function makeHorse(G, group, x, z, rot) {
  const brown = 0x8a5a2b, dark = 0x5d3a1a, maneC = 0x2e1a0c;
  const horse = new T.Group();
  horse.position.set(x, 0, z);
  horse.rotation.y = rot || 0;
  group.add(horse);
  G.vox(2.6, 1.1, 1.0, brown, 0, 1.25, 0, horse);
  const neck = G.vox(0.7, 1.1, 0.7, brown, 1.35, 1.95, 0, horse);
  neck.rotation.z = -0.45;
  G.vox(1.0, 0.6, 0.6, brown, 1.95, 2.4, 0, horse);
  G.vox(0.22, 0.45, 0.22, brown, 1.75, 2.85, 0, horse);
  G.vox(0.22, 0.45, 0.22, brown, 2.05, 2.85, 0, horse);
  G.vox(0.35, 0.9, 0.95, maneC, 1.15, 2.0, 0, horse);
  G.vox(1.0, 0.28, 1.15, 0x9c2b2b, 0, 1.9, 0, horse);
  G.vox(0.9, 0.5, 0.25, 0x9c2b2b, 0, 1.65, 0.62, horse);
  const tail = G.vox(0.28, 1.0, 0.28, maneC, -1.45, 1.05, 0, horse);
  tail.rotation.z = 0.25;
  const legs = [];
  for (const [lx, lz] of [[0.95, 0.3], [0.95, -0.3], [-0.95, 0.3], [-0.95, -0.3]]) {
    const pivot = new T.Group();
    pivot.position.set(lx, 1.0, lz);
    horse.add(pivot);
    G.vox(0.3, 1.0, 0.3, dark, 0, -0.5, 0, pivot);
    legs.push(pivot);
  }
  G.shade(horse);
  return { group: horse, legs, tail };
}

function makeDust(G, group) {
  const N = 900;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 90;
    pos[i * 3 + 1] = 0.3 + Math.random() * 10;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  const mat = new T.PointsMaterial({ color: 0xe8a34c, size: 0.7, transparent: true, opacity: 0.75 });
  const points = new T.Points(geo, mat);
  points.frustumCulled = false;
  group.add(points);
  return points;
}

export function buildWorld(G, ch, S) {
  const chapter = Math.min(6, Math.max(1, ch | 0 || 1));
  if (worldGroup) G.scene.remove(worldGroup);
  const group = new T.Group();
  group.name = 'dustfall-world';
  worldGroup = group;
  G.scene.add(group);

  // ---- lighting for this chapter ----
  const L = LIGHT[chapter];
  G.scene.background = new T.Color(L.bg);
  G.scene.fog = new T.Fog(L.fog[0], L.fog[1], L.fog[2]);
  if (G.sun) {
    G.sun.color.set(L.sun);
    G.sun.intensity = L.sunI;
    G.sun.position.set(L.sunPos[0], L.sunPos[1], L.sunPos[2]);
  }

  const clouds = [];
  const lanterns = [];
  const npcList = [];

  // ---- ground, streets and trails ----
  G.vox(120, 1.2, 120, SAND, 0, -0.6, 0, group);
  G.vox(76, 0.12, 7, DIRT, 0, 0.06, 0, group); // main street, east-west
  G.vox(7, 0.12, 30, DIRT, 0, 0.06, -22, group); // north trail to the bridge
  G.vox(38, 0.12, 5, DIRT, 38, 0.06, 4, group); // east trail (ch3 rescue)
  G.vox(22, 0.12, 5, DIRT, -48, 0.06, 0, group); // west trail (ch6 ride home)
  G.vox(110, 0.12, 10, 0x8a5a3a, 0, 0.05, -38, group); // dry gulch bed

  // ---- town buildings ----
  // Evening chapters (sunset / dusk) get lamplit windows.
  const evening = chapter === 1 || chapter === 5 || chapter === 6;
  makeBuilding(G, group, { x: -14, z: -11, w: 9, d: 7, h: 4.5, wall: 0x9c6b3f, roof: 0x7a3b2e, sign: 0xffd23f, upper: true, porch: true, lit: evening });
  makeBuilding(G, group, { x: 13, z: -12, w: 8, d: 7, h: 4, wall: 0xc9a06a, roof: 0x5d4037, sign: 0x2e7d32, porch: true, lit: evening });
  makeBuilding(G, group, { x: -13, z: 13, w: 8, d: 6, h: 3.8, wall: 0xb08a5a, roof: 0x6b4226, sign: 0x8a5a2b, chimney: true, lit: evening });
  makeBuilding(G, group, { x: 14, z: 13, w: 7, d: 6, h: 3.5, wall: 0xd9c49a, roof: 0x7a3b2e, sign: 0x7e57c2, porch: true, lit: evening });
  // Little schoolhouse on the west side, with a bell post out front.
  makeBuilding(G, group, { x: -24, z: 14, w: 6, d: 5, h: 3.4, wall: 0xe8dcc0, roof: 0x5d4037, sign: 0xffca28, lit: evening });
  const bell = new T.Group();
  bell.position.set(-24, 0, 9.5);
  group.add(bell);
  G.vox(0.25, 3.2, 0.25, WOOD_DARK, -0.5, 1.6, 0, bell);
  G.vox(0.25, 3.2, 0.25, WOOD_DARK, 0.5, 1.6, 0, bell);
  G.vox(1.3, 0.25, 0.25, WOOD_DARK, 0, 3.2, 0, bell);
  G.vox(0.5, 0.6, 0.5, 0xffd23f, 0, 2.8, 0, bell);
  G.shade(bell);
  // Stable, open front facing the street.
  const stable = new T.Group();
  stable.position.set(-26, 0, -3);
  group.add(stable);
  G.vox(8, 3.5, 6, WOOD, 0, 1.75, 0, stable);
  G.vox(8.8, 0.5, 6.8, WOOD_DARK, 0, 3.75, 0, stable);
  G.vox(3, 2.6, 0.2, WOOD_DARK, -2, 1.3, 3.05, stable);
  G.vox(3, 2.6, 0.2, WOOD_DARK, 2, 1.3, 3.05, stable);
  G.shade(stable);
  // Hoarder shack up in the canyon (ch5); a small hut stands there in other
  // chapters too, so the canyon always has somewhere to ride to.
  makeBuilding(G, group, { x: 20, z: -50, w: 5, d: 5, h: 3, wall: 0x6d4c33, roof: 0x4a3220, sign: null, rot: 0.3 });

  // ---- well in the town square ----
  const well = new T.Group();
  well.position.set(0, 0, 0);
  group.add(well);
  G.vox(2.2, 0.9, 0.4, STONE, 0, 0.45, 1.0, well);
  G.vox(2.2, 0.9, 0.4, STONE, 0, 0.45, -1.0, well);
  G.vox(0.4, 0.9, 1.6, STONE, 1.0, 0.45, 0, well);
  G.vox(0.4, 0.9, 1.6, STONE, -1.0, 0.45, 0, well);
  const water = G.vox(1.6, 0.15, 1.6, 0x3fa7d6, 0, 0.55, 0, well);
  water.material.emissive = new T.Color(0x1a6a9a);
  water.material.emissiveIntensity = 0.4;
  G.vox(0.25, 2.4, 0.25, WOOD_DARK, -1.0, 1.2, -1.0, well);
  G.vox(0.25, 2.4, 0.25, WOOD_DARK, 1.0, 1.2, -1.0, well);
  G.vox(2.6, 0.3, 2.2, WOOD, 0, 2.55, -1.0, well);
  G.vox(0.5, 0.5, 0.5, WOOD_LIGHT, 0, 1.1, 0, well);
  G.shade(well);

  // Old pump beside the well (the ch2 fix-it spot).
  if (chapter === 2) {
    const pump = new T.Group();
    pump.position.set(2.5, 0, 1.5);
    group.add(pump);
    G.vox(0.8, 1.4, 0.8, 0x5d4037, 0, 0.7, 0, pump);
    const handle = G.vox(1.2, 0.18, 0.18, 0x37474f, 0.4, 1.5, 0, pump);
    handle.rotation.z = 0.5;
    G.vox(0.4, 0.4, 0.9, 0x37474f, 0, 1.0, 0.4, pump);
    G.shade(pump);
  }

  // ---- water tower ----
  const tower = new T.Group();
  tower.position.set(20, 0, 12);
  group.add(tower);
  for (const [lx, lz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) {
    G.vox(0.35, 6, 0.35, WOOD_DARK, lx, 3, lz, tower);
  }
  G.vox(4.2, 3, 4.2, 0x7a9ab0, 0, 7.5, 0, tower);
  G.vox(4.8, 0.4, 4.8, WOOD_DARK, 0, 9.2, 0, tower);
  // Ladder up the south face, and a little platform under the tank.
  for (let i = 0; i < 6; i++) G.vox(0.7, 0.12, 0.12, WOOD_LIGHT, 0, 0.8 + i * 0.9, 2.15, tower);
  G.vox(0.12, 5.6, 0.12, WOOD_DARK, -0.4, 3.2, 2.15, tower);
  G.vox(0.12, 5.6, 0.12, WOOD_DARK, 0.4, 3.2, 2.15, tower);
  G.vox(4.4, 0.25, 1.2, WOOD, 0, 5.9, 1.6, tower);
  G.shade(tower);

  // ---- stable yard: hay bales, barrels and a trough ----
  for (const [hx, hz] of [[-22, -7], [-29, -7], [-25.5, -7]]) {
    G.vox(1.2, 0.9, 1.2, 0xe8c96a, hx, 0.45, hz, group);
    G.vox(1.24, 0.2, 1.24, 0xc9a83f, hx, 0.45, hz, group);
  }
  for (const [bx, bz] of [[16, -8.5], [16.8, -7.6], [10.5, -8.2]]) {
    const barrel = M.crate({ s: 0.8 });
    barrel.position.set(bx, 0, bz);
    group.add(barrel);
  }
  G.vox(2.2, 0.5, 0.8, WOOD_DARK, -22, 0.25, 0.5, group);
  const troughWater = G.vox(1.9, 0.12, 0.55, 0x3fa7d6, -22, 0.5, 0.5, group);
  troughWater.material.emissive = new T.Color(0x1a5a8a);
  troughWater.material.emissiveIntensity = 0.35;

  // ---- wagon (clue in ch5, farewell in ch6) ----
  const wagon = new T.Group();
  wagon.position.set(-28, 0, 6);
  wagon.rotation.y = 0.4;
  group.add(wagon);
  G.vox(3.4, 0.9, 1.8, WOOD, 0, 1.0, 0, wagon);
  G.vox(3.4, 0.7, 0.2, WOOD_DARK, 0, 1.7, 0.95, wagon);
  G.vox(3.4, 0.7, 0.2, WOOD_DARK, 0, 1.7, -0.95, wagon);
  G.vox(0.5, 0.5, 2.4, WOOD_DARK, 0, 0.6, 0, wagon);
  for (const [wx, wz] of [[-1.1, 1.05], [1.1, 1.05], [-1.1, -1.05], [1.1, -1.05]]) {
    G.vox(0.9, 0.9, 0.2, WOOD_DARK, wx, 0.45, wz, wagon);
  }
  const sack = M.crate({ s: 0.9 });
  sack.position.set(0.6, 1.45, 0);
  wagon.add(sack);
  G.shade(wagon);

  // ---- town gate (west end of main street) ----
  const gate = new T.Group();
  gate.position.set(-38, 0, 0);
  group.add(gate);
  G.vox(0.5, 3.4, 0.5, WOOD_DARK, 0, 1.7, -3.2, gate);
  G.vox(0.5, 3.4, 0.5, WOOD_DARK, 0, 1.7, 3.2, gate);
  G.vox(0.4, 0.6, 7.4, WOOD, 0, 3.1, 0, gate);
  G.vox(1.2, 0.8, 0.3, 0xffd23f, 0, 3.1, 0, gate);
  G.shade(gate);

  // ---- canyon: red rock walls, mesas and the bridge ----
  for (const [mx, mz, mw, mh] of [[-48, -52, 22, 11], [-16, -56, 26, 14], [16, -54, 24, 12], [46, -52, 20, 10]]) {
    G.vox(mw, mh, 6, RED_ROCK, mx, mh / 2, mz, group);
    G.vox(mw * 0.7, mh * 0.45, 6.4, RED_ROCK_DARK, mx, mh * 0.75, mz, group);
  }
  // Far mesas on the horizon, all round.
  for (const [mx, mz, mw, mh] of [[-52, -20, 14, 9], [54, -18, 16, 11], [-56, 22, 12, 8], [56, 26, 14, 9], [0, -62, 30, 16]]) {
    G.vox(mw, mh, 8, 0xb05a38, mx, mh / 2, mz, group);
  }
  // Gulch rims.
  G.vox(110, 1.2, 3, RED_ROCK_DARK, 0, 0.6, -33.5, group);
  G.vox(110, 1.2, 3, RED_ROCK_DARK, 0, 0.6, -42.5, group);

  // Bridge over the dry gulch at x=0, z=-38. Planks run across the gulch
  // (along z). In ch4 the middle planks are missing; whole in ch5/6.
  const bridge = new T.Group();
  bridge.position.set(0, 0, -38);
  group.add(bridge);
  for (const [bx, bz] of [[-2.2, -5.5], [2.2, -5.5], [-2.2, 5.5], [2.2, 5.5]]) {
    G.vox(0.5, 2.2, 0.5, WOOD_DARK, bx, 0.4, bz, bridge);
  }
  // Rope rails along both sides, and support posts down into the gulch.
  for (const rx of [-2.2, 2.2]) {
    G.vox(0.12, 0.12, 10.6, 0xd9c49a, rx, 1.7, 0, bridge);
    for (const pz of [-4.8, -2.4, 0, 2.4, 4.8]) G.vox(0.14, 0.9, 0.14, WOOD_DARK, rx, 1.25, pz, bridge);
  }
  for (const [sx, sz] of [[-1.6, -2.4], [1.6, -2.4], [-1.6, 2.4], [1.6, 2.4]]) {
    G.vox(0.4, 2.4, 0.4, WOOD_DARK, sx, -0.6, sz, bridge);
  }
  const plankCount = 9;
  const bridgeGaps = [];
  for (let i = 0; i < plankCount; i++) {
    const pz = -4.8 + i * 1.2;
    const isGap = chapter === 4 && i >= 3 && i <= 6;
    if (isGap) {
      bridgeGaps.push(-38 + pz);
      // Broken stubs at the edges of the gap.
      G.vox(1.4, 0.22, 0.5, WOOD, -1.2, 0.9, pz, bridge);
      G.vox(1.4, 0.22, 0.5, WOOD, 1.2, 0.9, pz, bridge);
      continue;
    }
    G.vox(4.4, 0.22, 1.0, i % 2 ? WOOD_LIGHT : WOOD, 0, 0.9, pz, bridge);
  }
  // Spare planks stacked by the south end of the bridge (ch4 pickup).
  if (chapter === 4) {
    for (let i = 0; i < 4; i++) {
      G.vox(3.2, 0.22, 0.9, WOOD_LIGHT, -4, 0.15 + i * 0.25, -33.5, group);
    }
  }
  G.shade(bridge);

  // Clue markers for ch5: a dropped bottle, a boot print board and a
  // spilled water barrel near the canyon mouth.
  if (chapter === 5) {
    G.vox(0.4, 0.7, 0.4, 0x3fa7d6, 8, 0.35, -32, group);
    G.vox(1.2, 0.15, 0.8, WOOD_DARK, 10, 0.1, -31, group);
    const barrel = M.crate({ s: 1 });
    barrel.position.set(12, 0, -33);
    group.add(barrel);
    // Hobb's hoard spills out of the shack: stacked barrels and crates.
    for (const [jx, jz, js] of [[17, -47, 1], [18.2, -47, 0.8], [17.5, -48.4, 0.9], [23, -47.5, 1], [23.4, -46.2, 0.8], [16, -52, 1]]) {
      const junk = M.crate({ s: js });
      junk.position.set(jx, 0, jz);
      junk.rotation.y = (jx * 7 + jz) % 1.2;
      group.add(junk);
    }
    G.vox(1.0, 1.0, 1.0, 0x3fa7d6, 22.5, 0.5, -48.6, group);
    G.vox(1.0, 1.0, 1.0, 0x7a9ab0, 22.5, 1.5, -48.6, group);
  }

  // ---- canyon arch and dry-creek pebbles ----
  const arch = new T.Group();
  arch.position.set(34, 0, -50);
  group.add(arch);
  G.vox(2.2, 7, 2.2, RED_ROCK, -3, 3.5, 0, arch);
  G.vox(2.2, 7, 2.2, RED_ROCK, 3, 3.5, 0, arch);
  G.vox(9.5, 2.4, 2.6, RED_ROCK_DARK, 0, 7.6, 0, arch);
  G.shade(arch);
  for (let px = -52; px <= 52; px += 7) {
    const peb = M.rock({ r: 0.35, color: 0x8a7a5a });
    peb.position.set(px + ((px * 13) % 3), 0, -38 + ((px * 7) % 3) - 1);
    peb.scale.setScalar(0.5 + ((px * 29) % 10) / 20);
    group.add(peb);
  }

  // ---- fences, cacti, rocks, crates, clouds ----
  for (const [fx, fz, rot] of [[-8, 6, 0], [8, 6, 0], [-20, 6, 0], [20, 6, 0], [-8, -18, 0], [8, -18, 0]]) {
    const f = M.fence(6, { color: 0xf1e3c6 });
    f.position.set(fx, 0, fz);
    f.rotation.y = rot;
    group.add(f);
  }
  // Fences lining the east and west trails.
  for (const [fx, fz] of [[20, 7.5], [30, 7.5], [-30, -3.5], [-44, -3.5]]) {
    const f = M.fence(5, { color: 0xf1e3c6 });
    f.position.set(fx, 0, fz);
    group.add(f);
  }
  // Bushes, wildflowers and grass tufts along the trails.
  for (const [bx, bz, bc] of [[-18, 12, 0x4c9a3f], [22, -12, 0x3d8a4a], [36, 8, 0x4c9a3f], [-40, -8, 0x3d8a4a], [6, -24, 0x4c9a3f], [-14, -26, 0x3d8a4a]]) {
    const bush = M.bush({ color: bc });
    bush.position.set(bx, 0, bz);
    group.add(bush);
  }
  for (const [fx, fz, fc] of [[-12, 10, 0xff6fae], [12, 10, 0xffe066], [-6, -6, 0xff6fae], [18, 6, 0x9a6bff], [-20, -2, 0xffe066], [8, 14, 0xff6fae]]) {
    const flower = M.flower({ color: fc });
    flower.position.set(fx, 0, fz);
    group.add(flower);
  }
  makeCactus(G, group, -20, 18, 1);
  makeCactus(G, group, 24, 18, 1.2);
  makeCactus(G, group, -32, -24, 0.9);
  makeCactus(G, group, 30, -26, 1.1);
  makeCactus(G, group, 44, 10, 1);
  makeCactus(G, group, -44, 14, 0.8);
  makeCactus(G, group, 12, -28, 1);
  for (const [rx, rz, rs] of [[-24, -20, 1], [26, -20, 1.3], [-36, 8, 0.9], [34, 14, 1.1], [44, -8, 1.2], [-10, -46, 1.4], [28, -44, 1]]) {
    const rock = M.rock({ r: 0.9, color: 0x8b8578 });
    rock.position.set(rx, 0, rz);
    rock.scale.setScalar(rs);
    group.add(rock);
  }
  for (const [cx, cz] of [[10, -8], [16, -8], [-22, 4]]) {
    const crate = M.crate({ s: 1 });
    crate.position.set(cx, 0, cz);
    group.add(crate);
  }
  for (const [cx, cy, cz, cs] of [[-30, 22, -30, 1.6], [0, 25, -45, 2], [30, 21, -20, 1.4], [-10, 24, 30, 1.5], [35, 23, 25, 1.7]]) {
    const cloud = M.cloud({ color: chapter === 3 ? 0xd8a06a : 0xffffff, op: chapter === 3 ? 0.85 : 0.95 });
    cloud.position.set(cx, cy, cz);
    cloud.scale.setScalar(cs);
    group.add(cloud);
    clouds.push(cloud);
  }

  // ---- lanterns: town square, saloon front, east trail ----
  makeLantern(G, group, 3, -3, lanterns);
  makeLantern(G, group, -3, -3, lanterns);
  makeLantern(G, group, -14, -7.5, lanterns);
  makeLantern(G, group, 22, 2, lanterns);
  makeLantern(G, group, 30, 6, lanterns);
  makeLantern(G, group, 38, 2.5, lanterns);
  if (chapter === 6) {
    // Farewell feast: bunting strung across main street, more lanterns.
    makeLantern(G, group, -36, -2.5, lanterns);
    makeLantern(G, group, -36, 2.5, lanterns);
    const buntColors = [0xffd23f, 0xd94f70, 0x3fa7d6, 0x4c9a3f, 0xff7a1a];
    for (let i = 0; i < 11; i++) {
      const bx = -10 + i * 2;
      const by = 4.6 - Math.sin((i / 10) * Math.PI) * 0.9;
      const flagMesh = G.vox(0.9, 0.9, 0.08, buntColors[i % buntColors.length], bx, by, -2, group);
      flagMesh.rotation.x = 0.15;
    }
    G.vox(0.25, 4.8, 0.25, WOOD_DARK, -11, 2.4, -2, group);
    G.vox(0.25, 4.8, 0.25, WOOD_DARK, 11, 2.4, -2, group);
  }

  // ---- NPCs for this chapter ----
  const npcs = {};
  for (const p of NPC_PLACEMENTS[chapter] || []) {
    const def = NPC_DEFS[p.name];
    if (!def) continue;
    const npc = makeNpc(G, group, def, p.x, p.z, p.rot);
    npcs[p.name] = npc;
    npcList.push({ npc, baseY: 0, baseRot: p.rot || 0, phase: npcList.length * 1.7 });
  }

  // ---- horse (Comet): only the riding chapters ----
  let horse = null;
  let horseParts = null;
  if (chapter === 3) {
    horseParts = makeHorse(G, group, -18, 4, Math.PI / 2);
    horse = horseParts.group;
  } else if (chapter === 6) {
    horseParts = makeHorse(G, group, -6, 4, -Math.PI / 2);
    horse = horseParts.group;
  }
  if (horse) horse.userData.comet = true;
  // Comet waits by the stable in the other chapters, so Cole's horse is
  // always part of the town; Pip's little pony waits by the trail in ch3.
  const extraHorses = [];
  if (chapter === 1 || chapter === 2) extraHorses.push(makeHorse(G, group, -24, 2, 0.5));
  if (chapter === 4) extraHorses.push(makeHorse(G, group, -6, -31, 1.2));
  if (chapter === 5) extraHorses.push(makeHorse(G, group, -26, 8, 0.9));
  if (chapter === 3) {
    const pony = makeHorse(G, group, 36, 7, -Math.PI / 2);
    pony.group.scale.setScalar(0.62);
    extraHorses.push(pony);
  }

  // ---- dust storm particles: chapter 3 only ----
  const dust = chapter === 3 ? makeDust(G, group) : null;

  // ---- dusk stars: chapter 5 only, faint points high over the canyon ----
  let stars = null;
  if (chapter === 5) {
    const N = 120, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const a = (i * 2.39996) % (Math.PI * 2), r = 20 + ((i * 37) % 40);
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = 26 + ((i * 13) % 18);
      pos[i * 3 + 2] = Math.sin(a) * r - 10;
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    const mat = new T.PointsMaterial({ color: 0xfff6dd, size: 0.5, transparent: true, opacity: 0.8, fog: false });
    stars = new T.Points(geo, mat);
    stars.frustumCulled = false;
    group.add(stars);
  }

  // ---- ambient wildlife: jackrabbits that hop about, prairie dogs that
  // pop up by their burrows. Original Dustfall animals, no dialogue,
  // never in the way of a task — they stay off the trails and spots.
  const critters = [];
  function makeRabbit(x, z) {
    const g = new T.Group();
    g.userData.critter = 'rabbit';
    g.position.set(x, 0, z);
    group.add(g);
    const body = G.vox(0.9, 0.6, 0.55, 0xc9a06a, 0, 0.45, 0, g);
    void body;
    G.vox(0.45, 0.45, 0.45, 0xc9a06a, 0.55, 0.75, 0, g);
    G.vox(0.12, 0.55, 0.12, 0xc9a06a, 0.45, 1.15, 0.1, g);
    G.vox(0.12, 0.55, 0.12, 0xc9a06a, 0.65, 1.15, 0.1, g);
    G.vox(0.5, 0.18, 0.18, 0x8a6a3a, -0.55, 0.35, 0, g);
    G.shade(g);
    return g;
  }
  function makePrairieDog(x, z) {
    const g = new T.Group();
    g.userData.critter = 'dog';
    g.position.set(x, 0, z);
    group.add(g);
    G.vox(0.5, 0.9, 0.5, 0xb98d5a, 0, 0.45, 0, g);
    G.vox(0.35, 0.3, 0.35, 0xb98d5a, 0, 1.0, 0, g);
    G.vox(0.1, 0.35, 0.1, 0xb98d5a, -0.1, 1.3, 0, g);
    G.vox(0.1, 0.35, 0.1, 0xb98d5a, 0.1, 1.3, 0, g);
    // Burrow mound beside it.
    G.vox(1.1, 0.3, 1.1, 0x8a6a3a, 1.2, 0.15, 0.4, g);
    G.shade(g);
    return g;
  }
  const rabbitHomes = [[-16, 16, 1], [26, 10, 2], [-30, -14, 3]];
  for (const [rx, rz, seed] of rabbitHomes) {
    critters.push({ g: makeRabbit(rx, rz), kind: 'rabbit', hx: rx, hz: rz, seed, phase: seed * 1.9 });
  }
  const dogHomes = [[18, 16, 1], [-34, 18, 2]];
  for (const [dx, dz, seed] of dogHomes) {
    critters.push({ g: makePrairieDog(dx, dz), kind: 'dog', hx: dx, hz: dz, seed, phase: seed * 2.3 });
  }

  // ---- gentle patrols: Rosa and Sam (never a task NPC in any chapter)
  // stroll a short way and back, so the town feels lived in. Task NPCs
  // (Ada, Marlowe, Pip, Hobb) stay exactly where their tasks expect them.
  const patrols = [];
  for (const item of npcList) {
    const nm = Object.keys(npcs).find(k => npcs[k] === item.npc);
    if (nm === 'rosa' || nm === 'sam') {
      patrols.push({ npc: item.npc, baseX: item.npc.position.x, baseZ: item.npc.position.z, baseRot: item.baseRot, amp: 0.8, speed: 0.35, phase: item.phase });
    }
  }

  const spots = (SPOTS[chapter] || []).map((s) => ({ ...s }));

  function update(dt, t, px, pz) {
    const d = dt || 0.016;
    const time = t || 0;
    for (const item of npcList) {
      animatePlayer(item.npc, 'idle', time + item.phase, d);
      item.npc.position.y = item.baseY + Math.sin(time * 2 + item.phase) * 0.03;
      // Turn to face Cole when he walks up close, drift back after.
      if (px != null && pz != null) {
        const dx = px - item.npc.position.x, dz = pz - item.npc.position.z;
        const dist = Math.hypot(dx, dz);
        const target = dist < 7 ? Math.atan2(dx, dz) : item.baseRot;
        let diff = target - item.npc.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        item.npc.rotation.y += diff * Math.min(1, d * 4);
      }
    }
    // Patrols: Rosa and Sam stroll a short way and back — but never while
    // Cole is close enough to talk, so the face-Cole turn above always wins.
    for (const p of patrols) {
      if (px != null && pz != null && Math.hypot(px - p.npc.position.x, pz - p.npc.position.z) < 4) continue;
      const nx = p.baseX + Math.sin(time * p.speed + p.phase) * p.amp;
      const dir = Math.cos(time * p.speed + p.phase) >= 0 ? 1 : -1;
      p.npc.position.x = nx;
      p.npc.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    // Wildlife: rabbits hop in little arcs around their home patch,
    // prairie dogs duck down into their burrows and pop back up.
    for (const c of critters) {
      if (c.kind === 'rabbit') {
        const hop = Math.max(0, Math.sin(time * 2.2 + c.phase));
        c.g.position.y = hop * 0.55;
        c.g.position.x = c.hx + Math.sin(time * 0.32 + c.phase) * 2.2;
        c.g.position.z = c.hz + Math.cos(time * 0.27 + c.phase * 1.3) * 1.6;
        c.g.rotation.y = Math.atan2(Math.cos(time * 0.32 + c.phase) * 2.2 * 0.32, -Math.sin(time * 0.27 + c.phase * 1.3) * 1.6 * 0.27);
      } else {
        const up = Math.sin(time * 0.5 + c.phase) > -0.2;
        c.g.position.y = up ? 0 : -0.55;
        c.g.rotation.y += d * 0.2;
      }
    }
    // Dusk stars twinkle faintly.
    if (stars) stars.material.opacity = 0.6 + Math.sin(time * 1.3) * 0.2;
    if (horseParts) {
      for (let i = 0; i < horseParts.legs.length; i++) {
        horseParts.legs[i].rotation.x = Math.sin(time * 1.6 + i * 1.6) * 0.08;
      }
      horseParts.tail.rotation.x = Math.sin(time * 2.2) * 0.25;
    }
    for (const extra of extraHorses) {
      for (let i = 0; i < extra.legs.length; i++) {
        extra.legs[i].rotation.x = Math.sin(time * 1.2 + i * 1.6) * 0.05;
      }
      extra.tail.rotation.x = Math.sin(time * 1.8 + extra.group.position.x) * 0.3;
      extra.group.position.y = Math.sin(time * 1.1 + extra.group.position.x) * 0.03;
    }
    for (const cloud of clouds) {
      cloud.position.x += d * (chapter === 3 ? 3.5 : 0.5);
      if (cloud.position.x > 62) cloud.position.x = -62;
    }
    if (water) water.position.y = 0.55 + Math.sin(time * 1.4) * 0.03;
    for (let i = 0; i < lanterns.length; i++) {
      lanterns[i].material.emissiveIntensity = 0.75 + Math.sin(time * 11 + i * 2.1) * 0.3;
    }
    if (dust) {
      const attr = dust.geometry.getAttribute('position');
      const arr = attr.array;
      // Gusts: the wind swells and eases instead of blowing flat.
      const wind = chapter === 3 ? 7 + Math.sin(time * 0.45) * 4 + Math.sin(time * 0.13) * 2 : 2;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += d * wind;
        arr[i + 1] += Math.sin(time * 2 + i) * d * 0.4;
        if (arr[i] > 45) arr[i] = -45;
        if (arr[i + 1] < 0.2) arr[i + 1] = 0.2;
        if (arr[i + 1] > 11) arr[i + 1] = 11;
      }
      attr.needsUpdate = true;
    }
  }

  return { npcs, spots, horse, dust, bridgeGaps, wildlife: critters.length, update };
}

export function clearWorld(G, world) {
  if (worldGroup) {
    G.scene.remove(worldGroup);
    worldGroup.traverse((obj) => {
      if (obj.isPoints && obj.geometry) obj.geometry.dispose();
    });
    worldGroup = null;
  }
}
