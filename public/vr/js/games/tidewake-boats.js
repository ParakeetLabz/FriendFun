// Tidewake — boats: lofted hulls with banded gelcoat, PBR fittings, three original boats, captain rig, buoyancy + handling physics.
import { T } from '../three-hq-load.js?v=1';
import { Waves, smooth, tnoise } from './tidewake-ocean.js?v=2';
import { merge, woodTex } from './tidewake-world.js?v=1';
import { buildPlayer, animatePlayer } from './tidewake-player.js?v=1';

// ---------- materials ----------
let MAT = null;
function mats() {
  if (MAT) return MAT;
  const teak = woodTex(256, [176, 122, 74]); teak.repeat.set(1, 1);
  const tc = document.createElement('canvas'); tc.width = tc.height = 256; const g = tc.getContext('2d');
  g.fillStyle = '#f7f5ef'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 2) for (let j = 0; j < 256; j += 2) { g.fillStyle = `rgba(0,0,0,${tnoise(i / 8, j / 8, 32, 3) * 0.05})`; g.fillRect(i, j, 2, 2); }
  g.strokeStyle = 'rgba(120,120,130,.35)'; g.lineWidth = 1.5; for (let y = 22; y < 256; y += 36) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y + 6); g.stroke(); }
  const sail = new T.CanvasTexture(tc); sail.colorSpace = T.SRGBColorSpace;
  MAT = {
    chrome: new T.MeshStandardMaterial({ color: 0xeef2f6, metalness: 1, roughness: 0.12 }),
    steel: new T.MeshStandardMaterial({ color: 0x8c949c, metalness: 0.8, roughness: 0.35 }),
    glass: new T.MeshPhysicalMaterial({ color: 0x1d3442, metalness: 0.1, roughness: 0.03, transparent: true, opacity: 0.42, envMapIntensity: 1.8, side: T.DoubleSide }),
    teak: new T.MeshStandardMaterial({ map: teak, roughness: 0.72 }),
    vinyl: new T.MeshPhysicalMaterial({ color: 0xf1e8d4, roughness: 0.55, sheen: 0.6, sheenColor: new T.Color(0xffffff) }),
    navyVinyl: new T.MeshPhysicalMaterial({ color: 0x25406a, roughness: 0.55, sheen: 0.4 }),
    dark: new T.MeshPhysicalMaterial({ color: 0x15171b, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.1 }),
    rubber: new T.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.92 }),
    white: new T.MeshPhysicalMaterial({ color: 0xf7f7f4, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.07 }),
    cream: new T.MeshPhysicalMaterial({ color: 0xf3ecdc, roughness: 0.35, clearcoat: 0.6 }),
    red: new T.MeshPhysicalMaterial({ color: 0xc8322a, roughness: 0.35, clearcoat: 0.6 }),
    orange: new T.MeshStandardMaterial({ color: 0xff6d1a, roughness: 0.5 }),
    yellow: new T.MeshStandardMaterial({ color: 0xffc72c, roughness: 0.45 }),
    alu: new T.MeshStandardMaterial({ color: 0xc7ccd2, metalness: 0.9, roughness: 0.3 }),
    sail: new T.MeshStandardMaterial({ map: sail, side: T.DoubleSide, roughness: 0.8 }),
    rope: new T.LineBasicMaterial({ color: 0x3a3f46 }),
    navR: new T.MeshStandardMaterial({ color: 0xff3020, emissive: 0xff2010, emissiveIntensity: 2 }),
    navG: new T.MeshStandardMaterial({ color: 0x30ff60, emissive: 0x10ff40, emissiveIntensity: 2 }),
    navW: new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4d0, emissiveIntensity: 2 }),
    gauge: new T.MeshStandardMaterial({ color: 0x0b0f14, emissive: 0x39d0ff, emissiveIntensity: 0.6, roughness: 0.2 }),
    deckGrey: new T.MeshStandardMaterial({ color: 0x5c6168, roughness: 0.85, map: teak }),
  };
  return MAT;
}
function hullMat(top, boot, bot, stripe, stripeY) {
  const m = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.06, side: T.DoubleSide });
  const U = { cTop: { value: new T.Color(top) }, cBoot: { value: new T.Color(boot) }, cBot: { value: new T.Color(bot) }, cStr: { value: new T.Color(stripe) }, sY: { value: stripeY } };
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHP; uniform vec3 cTop, cBoot, cBot, cStr; uniform float sY;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      float e = 0.012; vec3 hc = cTop;
      hc = mix(hc, cStr, smoothstep(sY - e, sY + e, vHP.y) * (1.0 - smoothstep(sY + 0.13 - e, sY + 0.13 + e, vHP.y)));
      hc = mix(cBoot, hc, smoothstep(0.17 - e, 0.17 + e, vHP.y));
      hc = mix(cBot, hc, smoothstep(0.03 - e, 0.03 + e, vHP.y));
      diffuseColor.rgb *= hc;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vHP.y < 0.03 ? 0.7 : roughnessFactor;'); };
  m.customProgramCacheKey = () => 'twhull';
  return m;
}

// ---------- lofted hull ----------
function hull(o) {
  const { L, B, D, sheer = 0.25, bowRise = 0.55, dead = 0.32, stern = 0.88, NS = 30 } = o;
  const st = [];
  for (let i = 0; i < NS; i++) {
    const s = i / (NS - 1), z = (s - 0.5) * L;
    let b = s < 0.45 ? B / 2 * (stern + (1 - stern) * smooth(0, 0.45, s)) : B / 2 * Math.pow(Math.max(0, 1 - Math.pow((s - 0.45) / 0.55, 2)), 0.55);
    b = Math.max(b, 0.02);
    const keel = -D * 0.42 + bowRise * D * Math.pow(Math.max(0, (s - 0.5) / 0.5), 2), sh = D * 0.58 + sheer * D * s * s;
    const chY = keel + dead * b * (1 - 0.6 * smooth(0.55, 1, s)) + 0.04, chX = b * 0.9;
    const bot = [], side = [];
    for (let j = 0; j <= 5; j++) { const u = j / 5; bot.push([chX * u, keel + (chY - keel) * Math.pow(u, 1.15), z]); }
    for (let j = 0; j <= 7; j++) { const u = j / 7; side.push([chX + (b - chX) * Math.sin(u * Math.PI / 2) + Math.sin(u * Math.PI) * 0.02 * B, chY + (sh - chY) * u, z]); }
    st.push({ s, z, b, keel, sh, bot, side });
  }
  const gridG = (rows, mirror) => { // rows[i][j] = [x,y,z]
    const pos = [], idx = [], R = rows.length, C = rows[0].length;
    for (const r of rows) for (const p of r) pos.push(mirror ? -p[0] : p[0], p[1], p[2]);
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < C - 1; j++) { const a = i * C + j, b = a + C; if (mirror) idx.push(a, a + 1, b, a + 1, b + 1, b); else idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const parts = [];
  for (const m of [false, true]) { parts.push(gridG(st.map(s => s.bot), m), gridG(st.map(s => s.side), m)); }
  // transom
  const t0 = st[0], ring = [...t0.bot, ...t0.side.slice(1)], tp = [], ti = [];
  const cy = (t0.keel + t0.sh) / 2; tp.push(0, cy, t0.z);
  ring.forEach(p => tp.push(p[0], p[1], p[2])); [...ring].reverse().forEach(p => tp.push(-p[0], p[1], p[2]));
  const n = ring.length * 2; for (let i = 1; i < n; i++) ti.push(0, i + 1, i);
  const tg = new T.BufferGeometry(); tg.setAttribute('position', new T.Float32BufferAttribute(tp, 3)); tg.setIndex(ti); tg.computeVertexNormals(); parts.push(tg);
  const geo = merge(parts);
  const gun = st.map(s => new T.Vector3(s.side[7][0], s.sh, s.z));
  // deck surface between gunwales (s0..s1), dy offset, uv in metres
  const deck = (s0, s1, dy = -0.03, inset = 0.05, crown = 0.05) => {
    const pos = [], uv = [], idx = []; const sel = st.filter(s => s.s >= s0 - 1e-6 && s.s <= s1 + 1e-6);
    sel.forEach(s => { const w = Math.max(0.01, s.side[7][0] - inset); for (let k = 0; k <= 6; k++) { const u = k / 6 * 2 - 1; pos.push(u * w, s.sh + dy + (1 - u * u) * crown, s.z); uv.push(u * w / 1.6, s.z / 1.6); } });
    for (let i = 0; i < sel.length - 1; i++) for (let k = 0; k < 6; k++) { const a = i * 7 + k, b = a + 7; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const at = s => { const f = s * (NS - 1), i = Math.min(NS - 2, Math.floor(f)), k = f - i; return { b: st[i].b + (st[i + 1].b - st[i].b) * k, sh: st[i].sh + (st[i + 1].sh - st[i].sh) * k, z: (s - 0.5) * L }; };
  return { geo, gun, deck, at, st };
}

class Kit {
  constructor() { this.g = {}; }
  add(key, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { geo.applyMatrix4(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(1, 1, 1))); (this.g[key] ||= []).push(geo); return geo; }
  build(parent, M, shadow = true) { for (const k in this.g) { const m = new T.Mesh(merge(this.g[k]), M[k]); m.castShadow = shadow && k !== 'glass'; m.receiveShadow = true; parent.add(m); } this.g = {}; }
}
const RB = (w, h, d, r = 0.06) => new T.RoundedBoxGeometry(w, h, d, 3, Math.min(r, Math.min(w, h, d) / 2 - 0.001));
const tubeAlong = (pts, r = 0.025, seg = 40) => new T.TubeGeometry(new T.CatmullRomCurve3(pts), seg, r, 6, false);
function rails(kit, gun, s0, s1, side, h = 0.55, key = 'chrome', step = 4) {
  const n = gun.length, i0 = Math.floor(s0 * (n - 1)), i1 = Math.ceil(s1 * (n - 1)), top = [];
  for (let i = i0; i <= i1; i++) { const p = gun[i]; top.push(new T.Vector3(side * (p.x - 0.07), p.y + h, p.z)); if ((i - i0) % step === 0) kit.add(key, new T.CylinderGeometry(0.018, 0.018, h, 6), side * (p.x - 0.07), p.y + h / 2, p.z); }
  kit.add(key, tubeAlong(top, 0.022));
}
function decal(text, col, w = 512, h = 96) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.font = `italic 900 ${h * 0.62}px system-ui,sans-serif`; g.fillStyle = col; g.textBaseline = 'middle'; g.fillText(text, 10, h / 2);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return new T.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
}
function wheel(kit, r, key = 'chrome') { const g = []; g.push(new T.TorusGeometry(r, 0.022, 6, 24)); for (let i = 0; i < 6; i++) { const s = new T.CylinderGeometry(0.012, 0.012, r * 2, 4); s.rotateZ(i / 6 * Math.PI); g.push(s); } g.push(new T.CylinderGeometry(0.05, 0.05, 0.08, 10).rotateX(Math.PI / 2)); return merge(g); }

// ---------- captain ----------
function captain(parent, x, y, z, sitting) {
  const c = buildPlayer(); c.scale.setScalar(0.34); c.position.set(x, y, z); parent.add(c);
  c.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  c.userData.sitting = sitting; return c;
}

// ---------- boats ----------
export const BOATS = {
  skimmer: { name: 'Skimmer', kind: 'Speedboat', price: 0, desc: 'Fast runabout. Space = turbo.', L: 7.4, B: 2.5, thrust: 9.5, cd: 0.0165, lin: 0.22, lat: 1.5, turn: 0.13, mass: 1, boost: 1.55, k: 20, d: 5.5, plane: 1, draft: 0.55 },
  bess: { name: 'Old Bess', kind: 'Harbor tug', price: 600, desc: 'Slow, steady, unbothered by waves. Hauls heavy cargo.', L: 10.4, B: 4, thrust: 4.2, cd: 0.046, lin: 0.4, lat: 2.4, turn: 0.2, mass: 1.6, boost: 1.4, k: 13, d: 4.6, plane: 0, draft: 1.1 },
  windlass: { name: 'Windlass', kind: 'Sailboat', price: 900, desc: 'Space = hoist/lower sail. Fastest across the wind.', L: 9.2, B: 3, thrust: 1.15, cd: 0.058, lin: 0.25, lat: 2.8, turn: 0.15, mass: 1.3, boost: 1, k: 15, d: 4.8, plane: 0, draft: 1.3, sail: true },
};

function buildSkimmer(M) {
  const g = new T.Group(), kit = new Kit(), Hl = hull({ L: 7.4, B: 2.5, D: 1.45, sheer: 0.22, bowRise: 0.6, dead: 0.38 });
  const hm = new T.Mesh(Hl.geo, hullMat(0xf7f7f4, 0x0fa3c8, 0x14284b, 0x0fa3c8, 0.62)); hm.castShadow = hm.receiveShadow = true; g.add(hm);
  kit.add('white', Hl.deck(0.6, 1, -0.02, 0.04, 0.09));
  kit.add('teak', Hl.deck(0.02, 0.6, -0.55, 0.12, 0));
  kit.add('teak', new T.BoxGeometry(2.1, 0.08, 0.6), 0, 0.12, -4.0); // swim platform
  kit.add('white', new T.BoxGeometry(2.3, 0.08, 0.3), 0, 0.73, Hl.at(0.6).z); // cuddy edge
  kit.add('rubber', tubeAlong(Hl.gun.map(p => new T.Vector3(p.x + 0.015, p.y - 0.02, p.z)), 0.035, 60)); kit.add('rubber', tubeAlong(Hl.gun.map(p => new T.Vector3(-p.x - 0.015, p.y - 0.02, p.z)), 0.035, 60));
  rails(kit, Hl.gun, 0.62, 0.96, 1, 0.32, 'chrome', 4); rails(kit, Hl.gun, 0.62, 0.96, -1, 0.32, 'chrome', 4);
  // console + windscreen
  kit.add('white', RB(0.95, 0.9, 0.85, 0.12), 0.48, 0.55, 0.65); kit.add('dark', RB(0.9, 0.12, 0.5, 0.04), 0.48, 1.03, 0.7, -0.35);
  kit.add('gauge', new T.CylinderGeometry(0.07, 0.07, 0.02, 16), 0.33, 1.07, 0.66, Math.PI / 2 - 0.35); kit.add('gauge', new T.CylinderGeometry(0.07, 0.07, 0.02, 16), 0.63, 1.07, 0.66, Math.PI / 2 - 0.35);
  const ws = new T.CylinderGeometry(1.45, 1.55, 0.45, 24, 1, true, -0.95, 1.9); kit.add('glass', ws, 0, 1.22, -0.1, -0.32);
  kit.add('chrome', new T.TorusGeometry(1.45, 0.022, 5, 24, 1.9).rotateZ(Math.PI / 2 - 0.95).rotateX(Math.PI / 2).translate(0, 0.225, 0), 0, 1.22, -0.1, -0.32);
  const wg = wheel(kit, 0.19); kit.add('chrome', wg, 0.48, 1.13, 0.38, -0.95);
  kit.add('chrome', new T.CylinderGeometry(0.015, 0.015, 0.22, 6), 0.78, 1.08, 0.52, -0.6); kit.add('dark', new T.SphereGeometry(0.04, 8, 6), 0.78, 1.18, 0.47);
  // seats
  for (const x of [0.48, -0.5]) { kit.add('vinyl', RB(0.62, 0.18, 0.55, 0.07), x, 0.42, -0.45); kit.add('vinyl', RB(0.62, 0.55, 0.14, 0.06), x, 0.75, -0.75, 0.15); kit.add('steel', new T.CylinderGeometry(0.05, 0.07, 0.3, 8), x, 0.2, -0.45); }
  kit.add('vinyl', RB(2.0, 0.22, 0.65, 0.08), 0, 0.32, -2.85); kit.add('vinyl', RB(2.0, 0.55, 0.16, 0.07), 0, 0.68, -3.18, -0.15);
  kit.add('navyVinyl', RB(0.4, 0.4, 0.4, 0.05), -0.75, 0.25, -1.6);
  // outboard
  const ob = new T.Group(); ob.position.set(0, 0, -3.95); g.add(ob);
  const okit = new Kit(); okit.add('dark', RB(0.6, 0.78, 0.72, 0.16), 0, 0.85, -0.25); okit.add('white', RB(0.62, 0.08, 0.74, 0.03), 0, 0.72, -0.25); okit.add('red', RB(0.61, 0.06, 0.73, 0.02), 0, 1.0, -0.25);
  okit.add('dark', RB(0.2, 1.1, 0.34, 0.05), 0, 0.05, -0.3); okit.add('dark', new T.CapsuleGeometry(0.11, 0.42, 4, 10).rotateX(Math.PI / 2), 0, -0.52, -0.28); okit.add('steel', new T.BoxGeometry(0.5, 0.025, 0.45), 0, -0.3, -0.3);
  okit.add('steel', RB(0.3, 0.35, 0.1, 0.03), 0, 0.45, 0.02); okit.build(ob, M);
  const prop = new T.Group(); prop.position.set(0, -0.52, -0.6); ob.add(prop);
  const pk = new Kit(); for (let i = 0; i < 3; i++) { const b = new T.BoxGeometry(0.05, 0.22, 0.02); b.translate(0, 0.12, 0); b.rotateY(0.5); b.rotateZ(i / 3 * Math.PI * 2); pk.add('steel', b); } pk.add('steel', new T.ConeGeometry(0.05, 0.1, 8).rotateX(-Math.PI / 2), 0, 0, -0.04); pk.build(prop, M);
  // nav lights + cleats + stern light
  kit.add('navR', new T.SphereGeometry(0.035, 6, 4), -0.18, 0.95, 3.45); kit.add('navG', new T.SphereGeometry(0.035, 6, 4), 0.18, 0.95, 3.45);
  kit.add('chrome', new T.CylinderGeometry(0.015, 0.015, 0.9, 5), -0.9, 1.15, -3.5); kit.add('navW', new T.SphereGeometry(0.04, 6, 4), -0.9, 1.62, -3.5);
  for (const x of [-1, 1]) { kit.add('chrome', new T.BoxGeometry(0.2, 0.04, 0.05), x * 1.05, 0.73, -3.3); kit.add('chrome', new T.BoxGeometry(0.2, 0.04, 0.05), x * 0.5, 0.86, 3.0); }
  kit.add('chrome', new T.TorusGeometry(0.22, 0.015, 4, 12, Math.PI), 0.7, 0.3, -4.25, 0, Math.PI / 2);
  kit.build(g, M);
  for (const sd of [1, -1]) { const d = new T.Mesh(new T.PlaneGeometry(1.5, 0.28), decal('SKIMMER', '#0f6f95')); d.position.set(sd * (Hl.at(0.7).b + 0.02), 0.5, 1.3); d.rotation.y = sd * Math.PI / 2; d.rotation.x = 0; if (sd < 0) d.scale.x = 1; g.add(d); }
  const cap = captain(g, 0.48, -0.16, -0.4, true);
  return { g, prop, wheel: null, cap, eye: new T.Vector3(0.48, 1.55, -0.2), spray: [[0.9, 0.2, 2.6], [-0.9, 0.2, 2.6]], stern: -3.9 };
}

function buildBess(M) {
  const g = new T.Group(), kit = new Kit(), Hl = hull({ L: 10.4, B: 4, D: 2.4, sheer: 0.35, bowRise: 0.5, dead: 0.18, stern: 0.94 });
  const hm = new T.Mesh(Hl.geo, hullMat(0x1d2024, 0xf2f2ee, 0x9a2b22, 0xd8b23a, 1.05)); hm.castShadow = hm.receiveShadow = true; g.add(hm);
  kit.add('deckGrey', Hl.deck(0, 1, -0.3, 0.12, 0.04));
  // bulwark caps + tyre fenders
  kit.add('red', tubeAlong(Hl.gun.map(p => new T.Vector3(p.x - 0.03, p.y, p.z)), 0.06, 60)); kit.add('red', tubeAlong(Hl.gun.map(p => new T.Vector3(-p.x + 0.03, p.y, p.z)), 0.06, 60));
  for (let i = 3; i < 26; i += 3) for (const sd of [-1, 1]) { const p = Hl.gun[i]; kit.add('rubber', new T.TorusGeometry(0.28, 0.12, 6, 12), sd * (p.x + 0.12), p.y - 0.55, p.z, 0, Math.PI / 2); }
  kit.add('rubber', new T.CapsuleGeometry(0.4, 1.6, 4, 10).rotateZ(Math.PI / 2), 0, Hl.at(1).sh - 0.6, 5.15);
  kit.add('rubber', new T.CapsuleGeometry(0.35, 2.6, 4, 10).rotateZ(Math.PI / 2), 0, 0.9, -5.2);
  // deckhouse + wheelhouse
  kit.add('cream', RB(2.8, 1.5, 4.0, 0.1), 0, 1.75, 0.3); kit.add('white', RB(2.6, 1.9, 2.3, 0.1), 0, 3.4, 0.9);
  kit.add('glass', new T.BoxGeometry(2.64, 0.8, 2.34), 0, 3.75, 0.9);
  kit.add('red', RB(3.0, 0.14, 2.8, 0.05), 0, 4.42, 0.95);
  for (const z of [1.4, 0.4, -0.6]) for (const sd of [-1, 1]) kit.add('glass', new T.CylinderGeometry(0.16, 0.16, 0.05, 14).rotateZ(Math.PI / 2), sd * 1.41, 1.85, z);
  // mast, radar, lights, horn, searchlight
  kit.add('steel', new T.CylinderGeometry(0.06, 0.08, 2.2, 8), 0, 5.5, 0.6); kit.add('steel', new T.BoxGeometry(1.2, 0.06, 0.06), 0, 5.9, 0.6);
  kit.add('navW', new T.SphereGeometry(0.07, 6, 4), 0, 6.6, 0.6); kit.add('navR', new T.SphereGeometry(0.06, 6, 4), -0.6, 5.98, 0.6); kit.add('navG', new T.SphereGeometry(0.06, 6, 4), 0.6, 5.98, 0.6);
  kit.add('yellow', new T.CylinderGeometry(0.06, 0.14, 0.4, 10).rotateX(Math.PI / 2), 0.7, 4.7, 1.7); kit.add('steel', new T.CylinderGeometry(0.16, 0.16, 0.22, 12).rotateX(Math.PI / 2), -0.8, 4.65, 1.8);
  // funnel
  kit.add('red', new T.CylinderGeometry(0.42, 0.5, 1.8, 16).scale(1, 1, 1.4), 0, 3.3, -1.3); kit.add('white', new T.CylinderGeometry(0.43, 0.43, 0.25, 16).scale(1, 1, 1.4), 0, 3.6, -1.3); kit.add('dark', new T.CylinderGeometry(0.44, 0.43, 0.35, 16).scale(1, 1, 1.4), 0, 4.2, -1.3);
  // tow bitt, winch, life rings
  kit.add('yellow', new T.CylinderGeometry(0.16, 0.18, 0.8, 10), -0.45, 1.6, -3.4); kit.add('yellow', new T.CylinderGeometry(0.16, 0.18, 0.8, 10), 0.45, 1.6, -3.4); kit.add('dark', new T.BoxGeometry(1.3, 0.12, 0.12), 0, 1.85, -3.4);
  kit.add('steel', new T.CylinderGeometry(0.35, 0.35, 1.2, 14).rotateZ(Math.PI / 2), 0, 1.6, -2.3); kit.add('rubber', new T.TorusGeometry(0.4, 0.05, 6, 16).rotateY(Math.PI / 2), 0, 1.6, -2.3);
  for (const sd of [-1, 1]) { kit.add('orange', new T.TorusGeometry(0.3, 0.07, 8, 18), sd * 1.32, 3.3, 0.3, 0, Math.PI / 2); }
  rails(kit, Hl.gun, 0.05, 0.25, 1, 0.5, 'steel', 3); rails(kit, Hl.gun, 0.05, 0.25, -1, 0.5, 'steel', 3);
  kit.add('teak', new T.BoxGeometry(1.8, 0.06, 0.9), 0, 2.53, 1.3);
  kit.add('dark', RB(1.2, 0.6, 0.4, 0.05), 0, 2.85, 1.75); const wh = wheel(kit, 0.25); kit.add('teak', wh, 0, 3.15, 1.45, 0.3);
  kit.build(g, M);
  const radar = new T.Mesh(RB(1.1, 0.1, 0.18, 0.04), M.white); radar.position.set(0, 4.75, 0.4); g.add(radar);
  for (const sd of [1, -1]) { const d = new T.Mesh(new T.PlaneGeometry(1.8, 0.34), decal('OLD BESS', '#f2f2ee')); d.position.set(sd * (Hl.at(0.82).b + 0.03), 1.6, 3.2); d.rotation.y = sd * Math.PI / 2; g.add(d); }
  const cap = captain(g, 0, 2.56, 1.0, false);
  return { g, prop: null, radar, cap, funnel: new T.Vector3(0, 4.5, -1.3), eye: new T.Vector3(0, 4.05, 1.3), spray: [[1.6, 0.3, 3.8], [-1.6, 0.3, 3.8]], stern: -5.2 };
}

function sailGeo(nu, nv) { const g = new T.PlaneGeometry(1, 1, nu, nv); return g; }
function buildWindlass(M) {
  const g = new T.Group(), kit = new Kit(), Hl = hull({ L: 9.2, B: 3.0, D: 1.6, sheer: 0.18, bowRise: 0.55, dead: 0.45, stern: 0.78 });
  const hm = new T.Mesh(Hl.geo, hullMat(0x17305c, 0xf4f4f0, 0xa12a22, 0xd6b25a, 0.7)); hm.castShadow = hm.receiveShadow = true; g.add(hm);
  kit.add('teak', Hl.deck(0, 1, -0.03, 0.06, 0.06));
  kit.add('chrome', tubeAlong(Hl.gun.map(p => new T.Vector3(p.x + 0.01, p.y + 0.01, p.z)), 0.03, 60)); kit.add('chrome', tubeAlong(Hl.gun.map(p => new T.Vector3(-p.x - 0.01, p.y + 0.01, p.z)), 0.03, 60));
  // cabin top with portholes + hatch
  kit.add('white', RB(2.0, 0.55, 3.2, 0.14), 0, Hl.at(0.5).sh + 0.25, 0.6);
  for (const z of [1.5, 0.9, 0.3, -0.3]) for (const sd of [-1, 1]) kit.add('glass', new T.BoxGeometry(0.04, 0.12, 0.3), sd * 1.0, Hl.at(0.5).sh + 0.28, z);
  kit.add('teak', RB(0.7, 0.12, 0.9, 0.04), 0, Hl.at(0.5).sh + 0.58, -0.2); kit.add('glass', RB(0.6, 0.06, 0.6, 0.03), 0, Hl.at(0.5).sh + 0.56, 1.3);
  // cockpit coamings + seats
  for (const sd of [-1, 1]) { kit.add('teak', RB(0.12, 0.35, 2.6, 0.03), sd * 1.0, Hl.at(0.2).sh + 0.15, -2.4); kit.add('navyVinyl', RB(0.5, 0.1, 2.2, 0.04), sd * 0.7, Hl.at(0.2).sh + 0.1, -2.4); }
  // wheel pedestal
  kit.add('steel', new T.CylinderGeometry(0.06, 0.09, 0.9, 10), 0, Hl.at(0.12).sh + 0.45, -3.25); kit.add('chrome', wheel(kit, 0.5), 0, Hl.at(0.12).sh + 0.95, -3.12);
  kit.add('dark', RB(0.25, 0.22, 0.12, 0.03), 0, Hl.at(0.12).sh + 1.05, -3.27);
  // pulpit / pushpit / lifelines
  const sh0 = Hl.at(0.95).sh; kit.add('chrome', tubeAlong([new T.Vector3(-0.45, sh0, 3.2), new T.Vector3(-0.35, sh0 + 0.6, 3.6), new T.Vector3(0, sh0 + 0.65, 4.2), new T.Vector3(0.35, sh0 + 0.6, 3.6), new T.Vector3(0.45, sh0, 3.2)], 0.022));
  const sh1 = Hl.at(0.03).sh; kit.add('chrome', tubeAlong([new T.Vector3(-1.2, sh1, -3.9), new T.Vector3(-1.2, sh1 + 0.65, -4.2), new T.Vector3(0, sh1 + 0.7, -4.45), new T.Vector3(1.2, sh1 + 0.65, -4.2), new T.Vector3(1.2, sh1, -3.9)], 0.022));
  rails(kit, Hl.gun, 0.08, 0.84, 1, 0.62, 'chrome', 4); rails(kit, Hl.gun, 0.08, 0.84, -1, 0.62, 'chrome', 4);
  // keel + rudder (seen when heeled), mast + spreaders
  kit.add('dark', new T.BoxGeometry(0.18, 1.4, 1.5), 0, -1.3, 0.3); kit.add('dark', new T.CapsuleGeometry(0.22, 1.2, 4, 10).rotateX(Math.PI / 2), 0, -2.0, 0.2); kit.add('dark', new T.BoxGeometry(0.1, 1.0, 0.6), 0, -0.9, -3.8);
  const mz = 1.7, mBase = Hl.at(0.68).sh; kit.add('alu', new T.CylinderGeometry(0.08, 0.1, 12.6, 10), 0, mBase + 6.3, mz); kit.add('alu', new T.BoxGeometry(2.4, 0.06, 0.08), 0, mBase + 7.3, mz);
  kit.add('navW', new T.SphereGeometry(0.06, 6, 4), 0, mBase + 12.65, mz); kit.add('navR', new T.SphereGeometry(0.04, 6, 4), -0.2, sh0 + 0.65, 3.85); kit.add('navG', new T.SphereGeometry(0.04, 6, 4), 0.2, sh0 + 0.65, 3.85);
  kit.build(g, M);
  const top = new T.Vector3(0, mBase + 12.4, mz), bow = new T.Vector3(0, Hl.at(1).sh, 4.55);
  const lg = new T.BufferGeometry().setFromPoints([top, bow, top, new T.Vector3(0, sh1 + 0.2, -4.4), top, new T.Vector3(1.2, mBase + 7.3, mz), new T.Vector3(1.2, mBase + 7.3, mz), new T.Vector3(1.35, Hl.at(0.6).sh, mz - 0.2), top, new T.Vector3(-1.2, mBase + 7.3, mz), new T.Vector3(-1.2, mBase + 7.3, mz), new T.Vector3(-1.35, Hl.at(0.6).sh, mz - 0.2)]);
  g.add(new T.LineSegments(lg, M.rope));
  // boom (pivot at mast) + mainsail + jib
  const boom = new T.Group(); boom.position.set(0, mBase + 1.15, mz); g.add(boom);
  const bm = new T.Mesh(new T.CylinderGeometry(0.07, 0.06, 4.1, 8).rotateX(Math.PI / 2).translate(0, 0, -2.05), M.alu); bm.castShadow = true; boom.add(bm);
  const furl = new T.Mesh(new T.CapsuleGeometry(0.14, 3.6, 4, 8).rotateX(Math.PI / 2).translate(0, 0.16, -2.0), M.navyVinyl); boom.add(furl);
  const mainG = sailGeo(8, 14), main = new T.Mesh(mainG, M.sail); main.castShadow = true; main.frustumCulled = false; boom.add(main);
  const jibG = sailGeo(6, 12), jib = new T.Mesh(jibG, M.sail); jib.castShadow = true; jib.frustumCulled = false; g.add(jib);
  const emb = new T.Mesh(new T.CircleGeometry(0.55, 24), new T.MeshStandardMaterial({ color: 0x17305c, side: T.DoubleSide, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3 })); main.add(emb);
  const cap = captain(g, 0, Hl.at(0.12).sh - 0.02, -3.75, false);
  return { g, prop: null, boom, main, mainG, jib, jibG, furl, emb, cap, mast: { top, bow, z: mz, base: mBase }, eye: new T.Vector3(0, Hl.at(0.12).sh + 1.75, -3.6), spray: [[1.2, 0.25, 3.4], [-1.2, 0.25, 3.4]], stern: -4.5 };
}

// ---------- Boat: model + physics ----------
const P5 = [[0, 0.4], [0, -0.4], [0.42, 0], [-0.42, 0], [0, 0]];
export class Boat {
  constructor(scene, id) {
    this.scene = scene; this.M = mats(); this.root = new T.Group(); scene.add(this.root);
    this.x = 0; this.z = 30; this.yaw = 0; this.u = 0; this.v = 0; this.r = 0; this.y = 0; this.vy = 0; this.pitch = 0; this.vp = 0; this.roll = 0; this.vr = 0;
    this.throttle = 0; this.rudder = 0; this.boostT = 1; this.boosting = false; this.hoist = 0; this.hoistOn = false; this.boomA = 0.4; this.boomV = 0; this.fill = 0; this.side = 1;
    this.air = false; this.events = []; this.t = 0; this.setType(id);
  }
  setType(id) {
    if (this.model) this.root.remove(this.model.g);
    this.id = id; this.S = BOATS[id];
    this.model = id === 'bess' ? buildBess(this.M) : id === 'windlass' ? buildWindlass(this.M) : buildSkimmer(this.M);
    this.root.add(this.model.g); this.hoist = 0; this.hoistOn = false;
  }
  get speed() { return Math.hypot(this.u, this.v); }
  fwd() { return { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }; }
  local(lx, lz) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return { x: this.x + lx * c + lz * s, z: this.z - lx * s + lz * c }; }
  place(x, z, yaw) { this.x = x; this.z = z; this.yaw = yaw; this.u = this.v = this.r = 0; this.y = Waves.height(x, z); this.vy = 0; this.pitch = this.roll = this.vp = this.vr = 0; }
  update(dt, inp, world, env) {
    const S = this.S; this.t += dt; this.events.length = 0;
    // controls
    this.throttle += ((inp.throttle ?? 0) - this.throttle) * Math.min(1, dt * (inp.lever ? 8 : 2.2));
    this.rudder += ((inp.rudder ?? 0) - this.rudder) * Math.min(1, dt * 4);
    if (S.sail) { if (inp.actPressed) { this.hoistOn = !this.hoistOn; this.events.push(this.hoistOn ? 'hoist' : 'lower'); } this.hoist += ((this.hoistOn ? 1 : 0) - this.hoist) * Math.min(1, dt * 0.9); }
    else { this.boosting = inp.act && this.boostT > 0.05 && this.throttle > 0.3; this.boostT = Math.max(0, Math.min(1, this.boostT + (this.boosting ? -dt / 4.5 : dt / 9))); }
    // sail force
    let fs = 0, heelT = 0;
    if (S.sail) {
      const w = env.wind, f = this.fwd(), from = Math.atan2(-w.x, -w.z), rel = Math.atan2(Math.sin(from - this.yaw), Math.cos(from - this.yaw)), a = Math.abs(rel);
      this.side = rel > 0 ? 1 : -1; // wind from +x-ish side (port/starboard)
      const eff = smooth(0.62, 1.15, a) * (0.62 + 0.38 * Math.sin(a)), ws = Math.min(env.windSpeed, 12.5);
      this.fill = eff * this.hoist; this.luff = this.hoist * (1 - smooth(0.5, 0.9, a));
      fs = 0.074 * ws * ws * this.fill; heelT = this.side * Math.min(0.42, ws * ws * 0.0028 * this.fill * Math.sin(Math.min(a, 2)) * 1.4);
      const tgt = this.side * Math.max(0.12, Math.min(1.35, (Math.PI - a) * 0.55));
      const prevSide = Math.sign(this.boomA); this.boomV += ((tgt - this.boomA) * 9 - this.boomV * 3.2) * dt; this.boomA += this.boomV * dt;
      if (prevSide && Math.sign(this.boomA) !== prevSide && this.hoist > 0.3) this.events.push('gybe');
    }
    // planar dynamics
    const thrust = this.throttle * S.thrust * (this.boosting ? S.boost : 1) * (this.throttle < 0 ? 0.5 : 1) * (S.sail && this.hoist > 0.5 ? 0.6 : 1);
    const au = (thrust + fs - S.cd * this.u * Math.abs(this.u) - S.lin * this.u) / S.mass;
    const av = (-S.lat * this.v * Math.abs(this.v) - S.lat * 0.9 * this.v) / S.mass;
    this.u += au * dt; this.v += av * dt;
    const ueff = this.u + this.throttle * 2.2;
    const ar = (-this.rudder * S.turn * ueff * (1 + Math.max(0, 6 - Math.abs(this.u)) * 0.06) - this.r * (1.6 + Math.abs(this.u) * 0.05)) / S.mass * 2.2;
    this.r += ar * dt; this.yaw += this.r * dt;
    // drift: turning slides the stern out
    this.v -= this.r * this.u * 0.08 * dt * (S.plane ? 1.2 : 0.6);
    // wave slope push
    const f = this.fwd(), rt = { x: f.z, z: -f.x };
    const L = S.L, B = S.B, hs = P5.map(([a, b]) => { const p = this.local(a * B, b * L); return Waves.height(p.x, p.z); });
    const gF = (hs[0] - hs[1]) / (0.8 * L), gS = (hs[3] - hs[2]) / (0.84 * B);
    this.u -= gF * 2.2 * dt; this.v += gS * 1.6 * dt;
    let vx = f.x * this.u + rt.x * this.v, vz = f.z * this.u + rt.z * this.v;
    this.x += vx * dt; this.z += vz * dt;
    // collisions
    const probes = [[0, 0.5], [0.45, 0.25], [-0.45, 0.25], [0.45, -0.42], [-0.45, -0.42], [0, -0.5]];
    let bump = 0;
    for (const [a, b] of probes) {
      const p = this.local(a * B, b * L), hit = world.hit(p.x, p.z, 0.25, S.draft);
      if (hit) { this.x += hit.nx * hit.d; this.z += hit.nz * hit.d; vx = f.x * this.u + rt.x * this.v; vz = f.z * this.u + rt.z * this.v; const vn = vx * hit.nx + vz * hit.nz;
        if (vn < 0) { vx -= 1.35 * vn * hit.nx; vz -= 1.35 * vn * hit.nz; bump = Math.max(bump, -vn); this.u = vx * f.x + vz * f.z; this.v = vx * rt.x + vz * rt.z; this.r *= 0.6; } }
    }
    if (bump > 0.6) this.events.push({ bump });
    // buoyancy: heave / pitch / roll springs
    const plane = S.plane ? smooth(5, 13, this.u) : 0, hump = S.plane ? smooth(3, 8, this.u) * (1 - smooth(9, 16, this.u)) : 0;
    const tY = (hs[0] + hs[1] + hs[2] + hs[3] + hs[4] * 2) / 6 + plane * 0.22 - (S.sail ? 0.05 : 0);
    const above = this.y - tY;
    const ay = above > 0.18 ? -9.8 * 0.85 - S.k * 0.15 * above - this.vy * 0.4 : S.k * (tY - this.y) - S.d * this.vy;
    const wasAir = this.air; this.air = above > 0.3; this.vy += ay * dt; this.y += this.vy * dt;
    if (wasAir && !this.air && this.vy < -2.2) this.events.push({ slam: -this.vy });
    const pT = Math.atan2(hs[0] - hs[1], 0.8 * L) + hump * 0.14 + plane * 0.05 + (this.boosting ? 0.03 : 0) - this.throttle * 0.01;
    const rT = Math.atan2(hs[2] - hs[3], 0.84 * B) * 0.9 + (S.plane ? -this.r * this.u * 0.035 : this.r * this.u * 0.02) + heelT;
    const kk = this.air ? 2 : 16, dd = this.air ? 0.6 : 4.2;
    this.vp += ((pT - this.pitch) * kk - this.vp * dd) / S.mass * dt; this.pitch += this.vp * dt;
    this.vr += ((rT - this.roll) * kk * 0.8 - this.vr * dd) / S.mass * dt; this.roll += this.vr * dt;
    // model transform
    const R = this.root; R.position.set(this.x, this.y, this.z); R.rotation.set(-this.pitch, this.yaw, this.roll, 'YXZ');
    this.animate(dt, env);
  }
  animate(dt, env) {
    const m = this.model, t = this.t;
    if (m.prop) m.prop.rotation.z += dt * (6 + Math.abs(this.throttle) * 70) * Math.sign(this.throttle || 1);
    if (m.radar) m.radar.rotation.y += dt * 2.5;
    // captain: steer pose
    const c = m.cap; animatePlayer(c, this.celebrate > 0 ? 'cheer' : (c.userData.sitting ? 'sit' : 'idle'), t, dt);
    if (!(this.celebrate > 0)) { const L = c.userData.limbs; L.larm.rotation.x = -1.15 + this.rudder * 0.3; L.rarm.rotation.x = -1.15 - this.rudder * 0.3; L.larm.rotation.z = 0.15; L.rarm.rotation.z = -0.15; L.head.rotation.y = this.rudder * 0.35 + Math.sin(t * 0.3) * 0.15; }
    if (this.celebrate > 0) this.celebrate -= dt;
    if (this.S.sail) this.updateSails(t);
  }
  updateSails(t) {
    const m = this.model, h = Math.max(0.04, this.hoist), luffH = (m.mast.top.y - m.boom.position.y - 0.4), foot = 3.9;
    m.boom.rotation.y = this.boomA; m.furl.visible = this.hoist < 0.6; m.furl.scale.set(1, 1 - this.hoist * 0.6, 1);
    const p = m.mainG.attributes.position, nu = 9, nv = 15, sgn = -Math.sign(this.boomA) || 1, depth = 0.55 * this.fill, fl = this.luff || 0;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const k = j * nu + i, v = 1 - j / (nv - 1), u = i / (nu - 1), w = 1 - v * 0.96; // chord width at this height
      const y = 0.1 + v * luffH * h, z = -u * foot * w, bul = Math.sin(Math.PI * u) * depth * w * (1 - v * 0.35) * 1.6 + fl * Math.sin(t * 22 + u * 9 + v * 6) * 0.06 * u;
      p.setXYZ(k, sgn * bul * (0.3 + h * 0.7), y, z);
    }
    p.needsUpdate = true; m.mainG.computeVertexNormals(); m.main.visible = this.hoist > 0.06;
    m.emb.position.set(sgn * depth * 0.9 * 0.5 + sgn * 0.02, 0.1 + luffH * h * 0.62, -foot * 0.18); m.emb.rotation.y = Math.PI / 2; m.emb.scale.setScalar(h);
    // jib: tack at bow, head up the forestay, clew to leeward near the mast
    const jp = m.jibG.attributes.position, top = m.mast.top, bow = m.mast.bow, head = new T.Vector3().lerpVectors(bow, top, 0.82 * h), cs = this.side;
    const clew = new T.Vector3(-cs * (0.5 + this.fill * 0.6), bow.y + 0.35, m.mast.z - 0.2), ju = 7, jv = 13;
    for (let j = 0; j < jv; j++) for (let i = 0; i < ju; i++) {
      const k = j * ju + i, v = 1 - j / (jv - 1), u = i / (ju - 1);
      const lx = bow.x + (head.x - bow.x) * v, ly = bow.y + (head.y - bow.y) * v, lz = bow.z + (head.z - bow.z) * v; // luff point
      const ex = lx + (clew.x - lx) * u * (1 - v), ey = ly + (clew.y - bow.y) * u * (1 - v), ez = lz + (clew.z - lz) * u * (1 - v);
      const bul = Math.sin(Math.PI * u) * (1 - v) * this.fill * 0.5 + (this.luff || 0) * Math.sin(t * 25 + u * 8 + v * 5) * 0.05;
      jp.setXYZ(k, ex - cs * bul, ey, ez);
    }
    jp.needsUpdate = true; m.jibG.computeVertexNormals(); m.jib.visible = this.hoist > 0.06;
  }
  // world-space helpers for effects
  worldPoint(v, out) { return out.copy(v).applyMatrix4(this.root.matrixWorld); }
}
