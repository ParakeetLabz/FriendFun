// Mossveil — creatures + Chapter II set pieces: lantern flash, hearts damage, thornback beetles, shade wisps, mossguards,
// briar hedges (cleared by light), drifting lily-stone rafts, Pip the lost turtle-spirit, seal stones, the Briar Matriarch
// (mini-boss) and the hook-up for the Drowned Warden (mossveil-boss.js). Created by makeLevel through def.extras.
import { T, mats, merge, place, jitter, rbox, glowTex, rng } from './mossveil-gfx.js?v=1';
import { makeBoss } from './mossveil-boss.js?v=2';

const RAD = 0.36;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const std = (c, o = {}) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6 }, o));
const add = (P, geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => { place(geo, x, y, z, rx, ry, rz, sx, sy, sz); P.push(geo); return geo; };
// merge part lists per material into one group (few draw calls per creature)
function assemble(parts, shadow = true) { const g = new T.Group(); for (const [mat, list] of parts) { if (!list.length) continue; const m = new T.Mesh(merge(list), mat); m.castShadow = shadow; m.receiveShadow = true; g.add(m); } return g; }
const glowSprite = (col, s, op = 0.7) => { const sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: col, transparent: true, opacity: op, depthWrite: false, blending: T.AdditiveBlending })); sp.scale.setScalar(s); return sp; };

export function createFoes(L, LV) {
  const def = L.def, H = def.height, root = L.root, sig = LV.sig, r = rng(def.seed * 7 + 3), M = mats();
  const foes = [], rafts = [], briars = [], tells = [], orbs = [], motes = [], waves = [];
  let say = null, evq = []; // ev is passed per update; queue events raised outside update
  const emit = (t, o) => evq.push([t, o]);
  const gy = (x, z, ref = 99) => { let g = H(x, z); for (const b of LV.boxes) if (b.solid && b.kind !== 'foe' && b.kind !== 'briar' && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 <= ref && b.y1 > g) g = b.y1; return g; };
  // ---------------- shared fx ----------------
  const flashS = new T.Mesh(new T.SphereGeometry(1, 24, 16), new T.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, fog: false, side: T.DoubleSide }));
  flashS.visible = false; root.add(flashS);
  const flashL = new T.PointLight(0xffe2a0, 0, 16, 1.5); root.add(flashL);
  let flashT = 0;
  const ringG = new T.RingGeometry(0.8, 1, 48); ringG.rotateX(-Math.PI / 2);
  const discG = new T.CircleGeometry(1, 40); discG.rotateX(-Math.PI / 2);
  function tell(x, y, z, rad, dur, col = 0xff8a3a) {
    let t = tells.find(t => !t.on);
    if (!t) { const m = new T.Mesh(ringG, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false })); const f = new T.Mesh(discG, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false })); m.renderOrder = f.renderOrder = 2; root.add(m, f); t = { m, f }; tells.push(t); }
    Object.assign(t, { on: true, x, y, z, rad, dur, t: 0 }); t.m.material.color.set(col); t.f.material.color.set(col); t.m.visible = t.f.visible = true; t.m.position.set(x, y + 0.07, z); t.f.position.set(x, y + 0.06, z); return t;
  }
  const orbMats = { water: std(0x7fd8ff, { emissive: 0x2a8cff, emissiveIntensity: 1.4, roughness: 0.1, transparent: true, opacity: 0.85 }), seed: std(0x8a5a2a, { emissive: 0x5a2a10, emissiveIntensity: 0.4, roughness: 0.8 }), murk: std(0x3a2a5a, { emissive: 0x7a4cff, emissiveIntensity: 1.6, roughness: 0.4 }) };
  const orbG = new T.SphereGeometry(0.32, 16, 12), seedG = jitter(new T.IcosahedronGeometry(0.34, 1), 0.08, 5);
  function lob(kind, from, to, dur = 1.1, rad = 1.25, arc = 4) {
    let o = orbs.find(o => !o.on && o.kind === kind);
    if (!o) { const m = new T.Mesh(kind === 'seed' ? seedG : orbG, orbMats[kind]); m.castShadow = true; const gl = glowSprite(kind === 'water' ? 0x7fd8ff : kind === 'murk' ? 0x9a6cff : 0xffc070, 1.4, kind === 'seed' ? 0.25 : 0.6); m.add(gl); root.add(m); o = { m, kind }; orbs.push(o); }
    Object.assign(o, { on: true, t: 0, dur, rad, arc, fx: from.x, fy: from.y, fz: from.z, tx: to.x, ty: to.y, tz: to.z }); o.m.visible = true; o.tell = tell(to.x, to.y, to.z, rad, dur, kind === 'water' ? 0x6fd0ff : kind === 'murk' ? 0xb07aff : 0xff8a3a); return o;
  }
  const moteM = () => new T.SpriteMaterial({ map: glowTex(), color: 0xffffff, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
  function poof(x, y, z, col = 0x9fffc8, n = 18, sp = 3) { for (let i = 0; i < n; i++) { let m = motes.find(m => m.life <= 0); if (!m) { if (motes.length > 90) break; m = { s: new T.Sprite(moteM()), life: 0, v: new T.Vector3() }; root.add(m.s); motes.push(m); } m.s.material.color.set(col); m.s.position.set(x + (r() - 0.5) * 0.6, y + r() * 0.6, z + (r() - 0.5) * 0.6); m.v.set((r() - 0.5) * sp, r() * sp + 0.5, (r() - 0.5) * sp); m.life = 0.7 + r() * 0.7; m.s.visible = true; } }
  // shockwave rings (boss) — expanding ground ring the player must jump over
  function wave(x, y, z, maxR, dur, col = 0xb07aff) { const m = new T.Mesh(new T.TorusGeometry(1, 0.16, 6, 48), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false, fog: false })); m.rotation.x = Math.PI / 2; m.position.set(x, y + 0.2, z); root.add(m); waves.push({ m, x, y, z, maxR, dur, t: 0, hit: false }); }
  const C = { L, LV, T, root, M, r, sig, gy, tell, lob, poof, wave, emit, glowSprite, assemble, add, std, foes, spawnWisp: (x, y, z, o) => wisp(x, y, z, o) };

  // ---------------- creatures ----------------
  const shellM = std(0x2c5a48, { roughness: 0.35, metalness: 0.15 }), spikeM = std(0x9a7444, { roughness: 0.7 }), bugM = std(0x1f2a24, { roughness: 0.7 }), eyeM = std(0x221a08, { emissive: 0xffc94a, emissiveIntensity: 2.2 });
  function beetle(a, b) {
    const P1 = [], P2 = [], P3 = [], P4 = [];
    add(P1, new T.SphereGeometry(0.66, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.22, 0, 0, 0, 0, 1, 0.78, 1.22);
    add(P1, new T.TorusGeometry(0.6, 0.06, 6, 24), 0, 0.24, 0, Math.PI / 2, 0, 0, 1, 1.25, 1);
    for (let i = 0; i < 7; i++) { const a2 = i / 7 * Math.PI * 2, rr = i % 2 ? 0.34 : 0.0; add(P2, new T.ConeGeometry(0.1, 0.38, 6), Math.cos(a2) * rr, 0.66 - rr * 0.2, Math.sin(a2) * rr * 1.2 - 0.05, Math.sin(a2) * rr * 1.2, 0, -Math.cos(a2) * rr * 1.2); }
    add(P2, new T.ConeGeometry(0.09, 0.42, 6), 0, 0.5, 0.62, 1.1, 0, 0);
    add(P3, new T.SphereGeometry(0.28, 14, 10), 0, 0.28, 0.74, 0, 0, 0, 1, 0.8, 1);
    for (const s of [-1, 1]) { for (let k = 0; k < 3; k++) add(P3, new T.CylinderGeometry(0.035, 0.03, 0.5, 5), s * 0.6, 0.12, -0.35 + k * 0.38, 0, 0, s * 1.0); add(P3, new T.CylinderGeometry(0.03, 0.015, 0.3, 5), s * 0.12, 0.42, 0.95, 0.7, 0, -s * 0.4); add(P4, new T.SphereGeometry(0.07, 8, 6), s * 0.12, 0.34, 0.95); }
    const g = assemble([[shellM, P1], [spikeM, P2], [bugM, P3], [eyeM, P4]]); root.add(g);
    const y = gy(a[0], a[1], 99);
    const o = { type: 'beetle', g, a, b, x: a[0], z: a[1], y, dir: 1, yaw: 0, stun: 0, dead: false, k: 0, ph: r() * 6, hw: 0.62 };
    o.box = L.addBox(o.x - o.hw, y, o.z - o.hw, o.x + o.hw, y + 0.72, o.z + o.hw, { kind: 'foe' }); foes.push(o); return o;
  }
  const wispM = std(0x261b38, { emissive: 0x4a2a8a, emissiveIntensity: 0.9, roughness: 0.3 }), wEyeM = std(0xffffff, { emissive: 0xe8f0ff, emissiveIntensity: 2 });
  function wisp(x, y, z, o2 = {}) {
    const P1 = [], P2 = [];
    add(P1, jitter(new T.SphereGeometry(0.42, 16, 12), 0.05, 7), 0, 0, 0);
    for (let i = 0; i < 4; i++) add(P1, new T.ConeGeometry(0.16 - i * 0.03, 0.5, 8), Math.sin(i * 1.7) * 0.12, -0.2 - i * 0.16, -0.32 - i * 0.18, -1.2, 0, 0);
    for (const s of [-1, 1]) add(P2, new T.SphereGeometry(0.085, 10, 8), s * 0.15, 0.06, 0.37, 0, 0, 0, 1, 1.3, 0.6);
    const g = assemble([[wispM, P1], [wEyeM, P2]], false); g.add(glowSprite(0x8a5cff, 2.4, 0.55)); root.add(g);
    const o = { type: 'wisp', g, hx: x, hy: y ?? gy(x, z) + 1.5, hz: z, x, y: y ?? gy(x, z) + 1.5, z, dead: false, ph: r() * 6, yaw: 0, sleep: 0, boss: !!o2.boss, k: 0 };
    o.g.position.set(o.x, o.y, o.z); foes.push(o); return o;
  }
  const guardM = std(0x8f8a78, { roughness: 0.9 }), mossM = std(0x4f7a2c, { roughness: 0.95 }), mouthM = std(0x0a1a2a, { emissive: 0x3ab0ff, emissiveIntensity: 1.6 }), gEyeM = std(0x0a2020, { emissive: 0x6fffe0, emissiveIntensity: 2 });
  function guard(x, z) {
    const y = gy(x, z, 99), P1 = [], P2 = [], P3 = [], P4 = [];
    add(P1, rbox(1.3, 0.8, 1.2, 0.2), 0, 0.4, 0); add(P1, rbox(1.1, 0.7, 1.0, 0.25), 0, 1.05, 0.05); add(P1, rbox(0.36, 0.3, 0.42, 0.1), -0.55, 0.15, 0.45); add(P1, rbox(0.36, 0.3, 0.42, 0.1), 0.55, 0.15, 0.45);
    for (const s of [-1, 1]) { add(P1, new T.SphereGeometry(0.2, 12, 10), s * 0.32, 1.45, 0.3); add(P4, new T.SphereGeometry(0.11, 10, 8), s * 0.32, 1.48, 0.46); }
    add(P3, new T.CylinderGeometry(0.3, 0.3, 0.1, 18), 0, 0.98, 0.56, Math.PI / 2, 0, 0, 1, 1, 0.45);
    for (let i = 0; i < 9; i++) add(P2, jitter(new T.SphereGeometry(0.16 + r() * 0.12, 8, 6), 0.04, i), (r() - 0.5) * 0.9, 1.35 + r() * 0.12, (r() - 0.5) * 0.7 - 0.1, 0, 0, 0, 1, 0.55, 1);
    const g = assemble([[guardM, P1], [mossM, P2], [mouthM, P3], [gEyeM, P4]]); root.add(g); g.position.set(x, y, z);
    const o = { type: 'guard', g, x, y, z, dead: false, cd: 1.5 + r(), sleep: 0, yaw: 0, eyes: P4, hw: 0.65 };
    o.box = L.addBox(x - o.hw, y, z - o.hw, x + o.hw, y + 1.4, z + o.hw, { kind: 'foe' }); foes.push(o); return o;
  }
  function kill(o, col = 0x9fffc8) { if (o.dead) return; o.dead = true; o.g.visible = false; if (o.box) o.box.solid = false; poof(o.x, o.y + 0.5, o.z, col, 22); emit('poof', o); }

  // ---------------- briars ----------------
  const briarM = std(0x2f4a22, { roughness: 0.9 }), thornM = std(0x6a4528, { roughness: 0.7 }), berryM = std(0x7a1a2a, { emissive: 0x3a0812, emissiveIntensity: 0.3, roughness: 0.4 });
  function briar(x, z, w, d, grp) {
    const y = gy(x, z, 99) - 0.1, P1 = [], P2 = [], P3 = [];
    const n = Math.max(3, Math.round(w * d * 1.3));
    for (let i = 0; i < n; i++) { const px = (r() - 0.5) * w, pz = (r() - 0.5) * d, s = 0.35 + r() * 0.35; add(P1, jitter(new T.IcosahedronGeometry(s, 0), s * 0.2, i), px, 0.3 + r() * 1.0, pz, r(), r(), r(), 1, 0.8 + r() * 0.5, 1);
      for (let k = 0; k < 3; k++) add(P2, new T.ConeGeometry(0.05, 0.34, 4), px + (r() - 0.5) * 0.7, 0.4 + r() * 1.1, pz + (r() - 0.5) * 0.7, (r() - 0.5) * 3, r() * 6, (r() - 0.5) * 3);
      if (r() < 0.35) add(P3, new T.SphereGeometry(0.07, 6, 5), px + (r() - 0.5) * 0.5, 0.8 + r() * 0.6, pz + (r() - 0.5) * 0.5); }
    const g = assemble([[briarM, P1], [thornM, P2], [berryM, P3]]); g.position.set(x, y, z); root.add(g);
    const o = { g, x, z, y, w, d, grp: grp || ('b' + briars.length), clear: 0, gone: false };
    o.box = L.addBox(x - w / 2, y, z - d / 2, x + w / 2, y + 1.7, z + d / 2, { kind: 'briar' }); briars.push(o); return o;
  }
  const boxDist = (b, px, pz) => Math.hypot(Math.max(b.x0 - px, 0, px - b.x1), Math.max(b.z0 - pz, 0, pz - b.z1));

  // ---------------- lily-stone rafts ----------------
  const lilyM = std(0x3f8a3a, { roughness: 0.55 }), petalM = std(0xffb8d8, { emissive: 0x6a2a40, emissiveIntensity: 0.25, roughness: 0.5 });
  function raft(o) {
    const P1 = [], P2 = [], P3 = [], y = o.y ?? 0.35;
    add(P1, jitter(new T.CylinderGeometry(1.3, 1.1, 0.55, 20, 1), 0.05, 3), 0, -0.27, 0);
    add(P2, new T.CylinderGeometry(1.34, 1.34, 0.05, 24, 1, false, 0.3, Math.PI * 2 - 0.6), 0, 0.02, 0);
    for (let i = 0; i < 6; i++) add(P3, new T.SphereGeometry(0.16, 8, 6), 0.75 + Math.cos(i) * 0.14, 0.14, -0.6 + Math.sin(i) * 0.14, 0, 0, 0, 1, 0.5, 1.6);
    const g = assemble([[M.stoneClean, P1], [lilyM, P2], [petalM, P3]]); root.add(g);
    const R = Object.assign({ g, y, t: 0, k: 0, dir: 1, wait: 2.6, speed: 1.6, x: o.a[0], z: o.a[1] }, o);
    R.len = Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]); R.box = L.addBox(R.x - 1.2, y - 0.5, R.z - 1.2, R.x + 1.2, y, R.z + 1.2, { kind: 'raft' });
    g.position.set(R.x, y, R.z); rafts.push(R); return R;
  }

  // ---------------- Pip, seals, matriarch ----------------
  let pip = null;
  function makePip(x, z) {
    const P1 = [], P2 = [], P3 = [];
    add(P1, new T.SphereGeometry(0.34, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.1, 0, 0, 0, 0, 1, 0.75, 1.1);
    add(P2, new T.SphereGeometry(0.16, 12, 10), 0, 0.18, 0.4); for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) add(P2, new T.SphereGeometry(0.1, 8, 6), a * 0.3, 0.06, b * 0.22, 0, 0, 0, 1.4, 0.45, 0.9);
    for (const s of [-1, 1]) add(P3, new T.SphereGeometry(0.045, 8, 6), s * 0.07, 0.24, 0.53);
    const g = assemble([[std(0x6fe0c8, { emissive: 0x2fb89a, emissiveIntensity: 0.9, roughness: 0.3 }), P1], [std(0xbff6e4, { emissive: 0x4fc8a8, emissiveIntensity: 0.5 }), P2], [std(0x101818), P3]], false);
    g.add(glowSprite(0x8affe0, 1.6, 0.5)); const y = gy(x, z) + 0.15; g.position.set(x, y, z); root.add(g);
    pip = { g, x, y, z, free: false, t: 0 };
  }
  const sealGlow = [];
  function sealCrystal(x, y, z, id) { const m = new T.Mesh(new T.OctahedronGeometry(0.42, 0), std(0xc8f6ff, { emissive: 0x2a6070, emissiveIntensity: 0.2, roughness: 0.2 })); m.position.set(x, y, z); root.add(m); const gl = glowSprite(0x8affff, 2.2, 0); gl.position.set(x, y, z); root.add(gl); sealGlow.push({ m, gl, id, k: 0 }); }
  function sealStone(x, z, id) { const y = gy(x, z); const g = new T.Mesh(rbox(1.1, 2.2, 0.7, 0.12), M.stoneClean); g.position.set(x, y + 1.1, z); g.castShadow = true; root.add(g); LV.cyls.push({ x, z, r: 0.6, y0: y, y1: y + 2.2 }); sealCrystal(x, y + 2.75, z, id); }
  let matri = null;
  function makeMatri(x, z) {
    const y = gy(x, z), P1 = [], P2 = [], P3 = [];
    add(P1, jitter(new T.SphereGeometry(2.0, 20, 14), 0.25, 11), 0, 0.5, 0, 0, 0, 0, 1, 0.62, 1);
    for (let i = 0; i < 14; i++) { const a = r() * 6.28, rr = 0.8 + r() * 1.1; add(P1, jitter(new T.SphereGeometry(0.45 + r() * 0.3, 10, 8), 0.08, i), Math.cos(a) * rr, 0.6 + r() * 0.8, Math.sin(a) * rr); }
    for (let i = 0; i < 46; i++) { const a = r() * 6.28, el = r() * 1.2, rr = 1.9 * Math.cos(el * 0.8); add(P2, new T.ConeGeometry(0.08, 0.55, 5), Math.cos(a) * rr, 0.5 + Math.sin(el) * 1.3, Math.sin(a) * rr, Math.sin(a) * (1.2 - el * 0.6), 0, -Math.cos(a) * (1.2 - el * 0.6)); }
    for (let i = 0; i < 6; i++) add(P3, new T.SphereGeometry(0.1, 8, 6), (r() - 0.5) * 3, 1 + r() * 0.8, (r() - 0.5) * 3);
    const body = assemble([[briarM, P1], [thornM, P2], [berryM, P3]]); const g = new T.Group(); g.add(body); g.position.set(x, y, z); root.add(g);
    const bud = new T.Group(); bud.position.y = 2.15; g.add(bud);
    const core = new T.Mesh(new T.SphereGeometry(0.38, 16, 12), std(0xfff2b0, { emissive: 0xffc040, emissiveIntensity: 0.4 })); bud.add(core);
    const petals = []; for (let i = 0; i < 6; i++) { const pg = new T.Group(); pg.rotation.y = i / 6 * Math.PI * 2; const p = new T.Mesh(new T.SphereGeometry(0.5, 12, 8), std(0xd8608a, { roughness: 0.5, emissive: 0x401020, emissiveIntensity: 0.3 })); p.scale.set(0.55, 1.1, 0.22); p.position.set(0, 0.45, 0.28); pg.add(p); bud.add(pg); petals.push(pg); }
    const coreGlow = glowSprite(0xffd060, 3, 0); bud.add(coreGlow);
    matri = { g, body, bud, core, coreGlow, petals, x, y, z, hp: 2, max: 2, st: 'idle', t: 0, vol: 0, open: 0, flinch: 0, calm: false };
    LV.cyls.push(matri.cyl = { x, z, r: 1.7, y0: y, y1: y + 2.2 });
  }
  // ---------------- build from the chapter def ----------------
  for (const f of def.foes || []) { if (f[0] === 'beetle') beetle(f[1], f[2]); else if (f[0] === 'wisp') wisp(f[1][0], f[1][2] ?? null, f[1][1]); else if (f[0] === 'guard') guard(f[1][0], f[1][1]); }
  for (const b of def.briars || []) briar(...b);
  for (const o of def.rafts || []) raft(o);
  if (def.pip) makePip(...def.pip);
  if (def.matri) makeMatri(...def.matri);
  for (const s of def.seals || []) s[0] === 'stone' ? sealStone(s[1], s[2], s[3]) : sealCrystal(s[1], s[2], s[3], s[4]);
  C.getPip = () => pip;
  const boss = def.boss ? makeBoss(C, def.boss) : null;

  // ---------------- runtime ----------------
  const X = {
    bar: null, get ending() { return boss ? boss.ending : null; }, foes, rafts, briars,
    get pip() { return pip; }, get matri() { return matri; }, boss,
    flash(P) {
      flashT = 0.0001; flashS.visible = true; const px = P.p.x, py = P.p.y + 1.1, pz = P.p.z;
      flashS.position.set(px, py, pz); flashL.position.set(px, py + 0.5, pz);
      for (const o of foes) { if (o.dead) continue; const d = Math.hypot(o.x - px, o.z - pz), dy = Math.abs(o.y - P.p.y);
        if (o.type === 'wisp' && Math.hypot(d, o.y - py) < 5.2) kill(o, 0xffe6a0);
        else if (o.type === 'beetle' && d < 4.6 && dy < 2.5) { if (!o.stun) emit('flip'); o.stun = 5; }
        else if (o.type === 'guard' && d < 6.5 && dy < 3.5) o.sleep = 7; }
      const hit = new Set(); for (const b of briars) if (!b.gone && b.clear === 0 && boxDist(b.box, px, pz) < 2.7 && Math.abs(b.y - P.p.y) < 3) hit.add(b.grp);
      for (const b of briars) if (hit.has(b.grp) && b.clear === 0) { b.clear = 0.0001; b.box.solid = false; poof(b.x, b.y + 1, b.z, 0xffc0e0, 14, 2.5); }
      if (hit.size) emit('briar');
      if (pip && !pip.free && Math.hypot(pip.x - px, pip.z - pz) < 3.2 && briars.every(b => b.grp !== 'pip' || b.clear)) { pip.free = true; sig.pip = true; emit('pip'); }
      if (matri && matri.st === 'bloom' && Math.hypot(matri.x - px, matri.z - pz) < 9) { matri.hp--; matri.st = 'flinch'; matri.t = 0; poof(matri.x, matri.y + 2.4, matri.z, 0xffe080, 20); emit('minihit', matri.hp); if (matri.hp <= 0) calmMatri(); }
      if (boss) boss.flash(P);
    },
    near(P) { return boss ? boss.near(P) : null; },
    choose(k, P) { if (boss) boss.choose(k, P); },
    update(dt, P, ev) {
      const p = P.p, alive = P.dead <= 0;
      // flash visual
      if (flashT > 0) { flashT += dt; const k = flashT / 0.5; flashS.scale.setScalar(0.6 + k * 5); flashS.material.opacity = Math.max(0, 0.55 * (1 - k)); flashL.intensity = Math.max(0, 60 * (1 - k)); if (k >= 1) { flashT = 0; flashS.visible = false; flashL.intensity = 0; } }
      // tells, orbs, waves, motes
      for (const t of tells) if (t.on) { t.t += dt; const k = Math.min(1, t.t / t.dur); t.m.scale.setScalar(t.rad * (0.35 + 0.65 * k)); t.f.scale.setScalar(t.rad * k); t.m.material.opacity = 0.55 + Math.sin(t.t * 18) * 0.3; t.f.material.opacity = 0.18 + k * 0.2; if (t.t >= t.dur + 0.05) { t.on = false; t.m.visible = t.f.visible = false; } }
      for (const o of orbs) if (o.on) { o.t += dt; const k = Math.min(1, o.t / o.dur); o.m.position.set(o.fx + (o.tx - o.fx) * k, o.fy + (o.ty - o.fy) * k + Math.sin(k * Math.PI) * o.arc, o.fz + (o.tz - o.fz) * k); o.m.rotation.x += dt * 5;
        if (k >= 1) { o.on = false; o.m.visible = false; poof(o.tx, o.ty + 0.2, o.tz, o.kind === 'water' ? 0x9fe8ff : o.kind === 'murk' ? 0xb48cff : 0xd8b070, 12, 2.6); ev('splat', o.kind);
          if (alive && Math.hypot(p.x - o.tx, p.z - o.tz) < o.rad + RAD * 0.5 && p.y < o.ty + 1.7 && p.y > o.ty - 1.2) P.damage(1, o.tx, o.tz); } }
      for (let i = waves.length - 1; i >= 0; i--) { const w = waves[i]; w.t += dt; const k = w.t / w.dur, R = w.maxR * k; w.m.scale.set(Math.max(0.01, R), Math.max(0.01, R), 1 + k); w.m.material.opacity = 0.9 * (1 - k);
        if (!w.hit && alive && Math.abs(Math.hypot(p.x - w.x, p.z - w.z) - R) < 0.55 && p.y < w.y + 0.55) { w.hit = true; P.damage(1, w.x, w.z); }
        if (k >= 1) { root.remove(w.m); w.m.geometry.dispose(); w.m.material.dispose(); waves.splice(i, 1); } }
      for (const m of motes) if (m.life > 0) { m.life -= dt; m.v.y -= 2.5 * dt; m.s.position.addScaledVector(m.v, dt); m.s.scale.setScalar(0.32 * Math.max(0, m.life)); m.s.material.opacity = Math.min(1, m.life * 1.6); if (m.life <= 0) m.s.visible = false; }
      // rafts (carry the hero)
      for (const R of rafts) {
        const ok = !R.cond || !!sig[R.cond]; const ox = R.x, oz = R.z;
        if (ok) { if (R.t > 0) R.t -= dt; else { R.k += R.dir * dt * R.speed / R.len; if (R.k >= 1 || R.k <= 0) { R.k = clamp(R.k, 0, 1); R.dir = -R.dir; R.t = R.wait; } } }
        const e = R.k * R.k * (3 - 2 * R.k); R.x = R.a[0] + (R.b[0] - R.a[0]) * e; R.z = R.a[1] + (R.b[1] - R.a[1]) * e;
        const b = R.box; b.x0 = R.x - 1.2; b.x1 = R.x + 1.2; b.z0 = R.z - 1.2; b.z1 = R.z + 1.2;
        // carry the hero while standing on it — and while hopping above it, so jumps on a moving raft land back on it
        if (P.grounded && P.ground === b) { P.ride = R; } else if (P.grounded || P.dead > 0 || P.climb) { if (P.ride === R) P.ride = null; }
        if (P.ride === R && (P.grounded || (p.y < R.y + 3.5 && Math.abs(p.x - R.x) < 2.2 && Math.abs(p.z - R.z) < 2.2))) { p.x += R.x - ox; p.z += R.z - oz; } else if (P.ride === R && !P.grounded) P.ride = null;
        R.g.position.set(R.x, R.y + Math.sin(P.t * 1.6 + R.a[0]) * 0.035, R.z); R.g.rotation.y = Math.sin(P.t * 0.4 + R.a[1]) * 0.15;
      }
      // briars: prick on contact, shrink when cleared
      for (const b of briars) {
        if (b.clear > 0 && !b.gone) { b.clear += dt; const k = Math.min(1, b.clear / 0.7); b.g.scale.set(1 - k * 0.9, Math.max(0.01, 1 - k), 1 - k * 0.9); if (k >= 1) { b.gone = true; b.g.visible = false; } }
        else if (!b.clear && alive && boxDist(b.box, p.x, p.z) < RAD + 0.08 && p.y < b.box.y1 - 0.2 && p.y + 1.7 > b.box.y0) { if (P.damage(1, clamp(p.x, b.box.x0, b.box.x1), clamp(p.z, b.box.z0, b.box.z1)) && !X._toldBriar) { X._toldBriar = 1; ev('say', 'Ouch — briars prickle! Stand close and flash your lantern to clear them.'); } }
      }
      // creatures
      for (const o of foes) {
        if (o.dead) continue; o.ph += dt;
        const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz);
        if (o.type === 'beetle') {
          if (o.stun > 0) { o.stun -= dt; if (o.stun <= 0) o.stun = 0; }
          else { const tx = o.dir > 0 ? o.b[0] : o.a[0], tz = o.dir > 0 ? o.b[1] : o.a[1]; let mx = tx - o.x, mz = tz - o.z; const md = Math.hypot(mx, mz);
            const sp = d < 5 && alive ? 1.9 : 1.2; if (md < 0.15) o.dir = -o.dir; else { o.x += mx / md * Math.min(md, sp * dt); o.z += mz / md * Math.min(md, sp * dt); }
            const wantYaw = d < 4 && alive ? Math.atan2(dx, dz) : Math.atan2(mx, mz); o.yaw += Math.atan2(Math.sin(wantYaw - o.yaw), Math.cos(wantYaw - o.yaw)) * Math.min(1, dt * 6); }
          o.y = gy(o.x, o.z, o.y + 0.6); const b = o.box; b.x0 = o.x - o.hw; b.x1 = o.x + o.hw; b.z0 = o.z - o.hw; b.z1 = o.z + o.hw; b.y0 = o.y; b.y1 = o.y + 0.72;
          o.k += ((o.stun ? 1 : 0) - o.k) * Math.min(1, dt * 8);
          o.g.position.set(o.x, o.y + o.k * 0.75 + (o.stun ? 0 : Math.abs(Math.sin(o.ph * 9)) * 0.05), o.z); o.g.rotation.set(0, o.yaw + (o.stun ? Math.sin(o.ph * 14) * 0.15 : 0), o.k * Math.PI);
          if (!alive) continue;
          if (P.grounded && P.ground === b) { kill(o); P.v.y = 9.5; P.grounded = false; P.ground = null; ev('stomp'); continue; }
          if (d < o.hw + RAD + 0.2 && p.y < o.y + 0.6 && p.y > o.y - 1.2) { if (o.stun) { kill(o); ev('stomp'); } else P.damage(1, o.x, o.z); }
        } else if (o.type === 'wisp') {
          const ty = p.y + 1.1, chase = alive && d < (o.boss ? 40 : 7) && Math.hypot(o.x - o.hx, o.z - o.hz) < (o.boss ? 40 : 14);
          let gx = chase ? p.x : o.hx + Math.sin(o.ph * 0.7) * 1.5, gz = chase ? p.z : o.hz + Math.cos(o.ph * 0.6) * 1.5, gyy = chase ? ty : o.hy + Math.sin(o.ph * 1.3) * 0.3;
          const mx = gx - o.x, my = gyy - o.y, mz = gz - o.z, md = Math.hypot(mx, my, mz) || 1, sp = chase ? (o.boss ? 1.6 : 1.7) : 1.0;
          if (md > 0.05) { o.x += mx / md * Math.min(md, sp * dt); o.y += my / md * Math.min(md, sp * dt); o.z += mz / md * Math.min(md, sp * dt); }
          o.yaw = Math.atan2(mx, mz); o.g.position.set(o.x, o.y + Math.sin(o.ph * 3) * 0.12, o.z); o.g.rotation.y = o.yaw; o.g.scale.setScalar(1 + Math.sin(o.ph * 5) * 0.06);
          if (alive && Math.hypot(dx, o.y - ty, dz) < 0.85) P.damage(1, o.x, o.z);
        } else if (o.type === 'guard') {
          o.g.rotation.y = o.yaw += Math.atan2(Math.sin(Math.atan2(dx, dz) - o.yaw), Math.cos(Math.atan2(dx, dz) - o.yaw)) * Math.min(1, dt * (o.sleep > 0 ? 0 : 3));
          if (o.sleep > 0) { o.sleep -= dt; o.g.position.y = o.y - 0.08 + Math.sin(o.ph * 2) * 0.03; }
          else { o.g.position.y = o.y; o.cd -= dt; if (alive && d < 13 && d > 1.4 && Math.abs(p.y - o.y) < 6 && o.cd <= 0) { o.cd = 4.6; const tyy = P.grounded ? p.y : gy(p.x, p.z, p.y + 0.3); lob('water', { x: o.x + Math.sin(o.yaw) * 0.6, y: o.y + 1.0, z: o.z + Math.cos(o.yaw) * 0.6 }, { x: p.x + P.v.x * 0.35, y: tyy, z: p.z + P.v.z * 0.35 }, 1.15, 1.2, 3.2); ev('spit'); } }
          if (!alive) continue;
          if (P.grounded && P.ground === o.box) { kill(o); P.v.y = 9.5; P.grounded = false; P.ground = null; ev('stomp'); continue; }
          if (d < o.hw + RAD + 0.15 && p.y < o.y + 1.2 && p.y > o.y - 1.5 && o.sleep <= 0) P.damage(1, o.x, o.z);
        }
      }
      // Pip
      if (pip) { pip.t += dt;
        if (pip.free && !pip.home) { const bx = p.x - Math.sin(P.yaw) * 1.3 + Math.cos(P.yaw) * 0.7, bz = p.z - Math.cos(P.yaw) * 1.3 - Math.sin(P.yaw) * 0.7; const k = Math.min(1, dt * 3.5); if (Math.hypot(pip.x - bx, pip.z - bz) > 25) { pip.x = bx; pip.z = bz; pip.y = p.y + 0.8; } pip.x += (bx - pip.x) * k; pip.z += (bz - pip.z) * k; pip.y += (p.y + 0.75 + Math.sin(pip.t * 3) * 0.12 - pip.y) * k; pip.g.rotation.y = Math.atan2(p.x - pip.x, p.z - pip.z); }
        else if (pip.home) { const h = pip.home; pip.x += (h[0] - pip.x) * dt * 1.2; pip.y += (h[1] - pip.y) * dt * 1.2; pip.z += (h[2] - pip.z) * dt * 1.2; }
        else pip.g.rotation.y = Math.sin(pip.t * 2) * 0.6;
        pip.g.position.set(pip.x, pip.y + (pip.free ? 0 : Math.abs(Math.sin(pip.t * 4)) * 0.08), pip.z); }
      // seals glow
      for (const s of sealGlow) { s.k += ((sig[s.id] ? 1 : 0) - s.k) * Math.min(1, dt * 2); s.m.material.emissiveIntensity = 0.2 + s.k * 2.6; s.m.material.emissive.setHex(s.k > 0.05 ? 0x5fffe0 : 0x2a6070); s.m.rotation.y += dt * (0.4 + s.k * 1.5); s.gl.material.opacity = s.k * 0.8; }
      // Briar Matriarch
      if (matri) updMatri(dt, P, ev);
      if (boss) boss.update(dt, P, ev);
      X.bar = boss && boss.bar ? boss.bar : (matri && matri.st !== 'idle' && !matri.calm && Math.hypot(p.x - matri.x, p.z - matri.z) < 18) ? { name: 'Briar Matriarch', hp: matri.hp, max: matri.max } : null;
      for (const [t, o] of evq) ev(t, o); evq = [];
    },
    dbg: {
      foes: () => foes.map(o => ({ t: o.type, x: +o.x.toFixed(1), y: +o.y.toFixed(1), z: +o.z.toFixed(1), dead: o.dead, stun: +(o.stun || 0).toFixed(1), sleep: +(o.sleep || 0).toFixed(1) })),
      rafts: () => rafts.map(R => ({ x: +R.x.toFixed(2), z: +R.z.toFixed(2), k: +R.k.toFixed(2) })),
      briars: () => briars.map(b => ({ grp: b.grp, gone: b.gone, solid: b.box.solid })),
      matri: () => matri && { st: matri.st, hp: matri.hp, calm: matri.calm },
      pip: () => pip && { free: pip.free, x: +pip.x.toFixed(1), z: +pip.z.toFixed(1) },
      boss: () => boss && boss.dbg(),
    },
    dispose() { },
  };
  function calmMatri() {
    const m = matri; m.calm = true; m.st = 'calm'; m.t = 0; sig.sW = true; m.cyl.r = 1.1; m.cyl.y1 = m.y + 1.2;
    for (const g of LV.glyphs) if (Math.abs(g.x - (def.matriGlyph?.[0] ?? 1e9)) < 0.1 && Math.abs(g.z - def.matriGlyph[1]) < 0.1) { g.y = def.matriGlyph[2]; g.g.position.y = g.y; }
    m.body.children.forEach(c => { if (c.material === briarM) c.material = std(0x5f9a3a, { roughness: 0.85 }); if (c.material === thornM) c.visible = false; });
    for (let i = 0; i < 14; i++) { const f = new T.Mesh(new T.SphereGeometry(0.13, 8, 6), std(0xffc0dc, { emissive: 0x8a3a5a, emissiveIntensity: 0.6 })); const a = r() * 6.28, rr = 0.6 + r() * 1.1; f.position.set(Math.cos(a) * rr, 0.7 + r() * 0.6, Math.sin(a) * rr); m.body.add(f); }
    poof(m.x, m.y + 2, m.z, 0xffc0e0, 40, 4); emit('mini');
  }
  function updMatri(dt, P, ev) {
    const m = matri, p = P.p, d = Math.hypot(p.x - m.x, p.z - m.z), alive = P.dead <= 0; m.t += dt;
    let openW = 0;
    if (m.calm) { const k = Math.min(1, m.t / 1.5); m.body.scale.setScalar(1 - k * 0.42); m.bud.position.y = 2.15 - k * 0.9; openW = 0.8; m.coreGlow.material.opacity = 0.5; }
    else if (m.st === 'idle') { if (alive && d < 11.5 && Math.abs(p.y - m.y) < 3) { m.st = 'volley'; m.t = 0; m.vol = 0; ev('miniwake'); } }
    else if (!alive) { m.t = Math.min(m.t, 0.5); if (m.st === 'bloom') { m.st = 'volley'; m.vol = 0; } }
    else if (m.st === 'volley') { if (m.t > 2.9) { m.t = 0; m.vol++; const n = m.hp <= 1 ? 3 : 2; for (let i = 0; i < n; i++) { const a = r() * 6.28, rr = i === 0 ? 0 : 1.6 + r() * 2.2; const tx = clamp(p.x + Math.cos(a) * rr + P.v.x * 0.3, m.x - 8, m.x + 8), tz = clamp(p.z + Math.sin(a) * rr + P.v.z * 0.3, m.z - 8, m.z + 8); lob('seed', { x: m.x, y: m.y + 2.4, z: m.z }, { x: tx, y: gy(tx, tz, m.y + 1), z: tz }, 1.2 + i * 0.12, 1.15, 5); } ev('spit');
        if (m.vol >= 1) { m.st = 'bloom'; m.t = -1.0; } } }
    else if (m.st === 'bloom') { openW = m.t < 0 ? 0.2 + Math.sin(m.t * 30) * 0.05 : 1; if (m.t > 5.2) { m.st = 'volley'; m.t = 0; m.vol = 0; } }
    else if (m.st === 'flinch') { openW = 0; if (m.t > 1.2) { m.st = 'volley'; m.t = 1.0; m.vol = 0; } }
    m.open += (openW - m.open) * Math.min(1, dt * 6);
    m.petals.forEach(pg => pg.children[0].rotation.x = 0.15 + m.open * 1.25);
    m.core.material.emissiveIntensity = 0.4 + m.open * 3; if (!m.calm) m.coreGlow.material.opacity = m.open * 0.9;
    if (!m.calm) m.body.scale.set(1 + Math.sin(m.t * 2.2) * 0.02, 1 + Math.sin(m.t * 2.2 + 1) * 0.03, 1);
    if (m.st === 'flinch') m.g.rotation.z = Math.sin(m.t * 30) * 0.04 * (1 - m.t); else m.g.rotation.z = 0;
    if (!m.calm && alive && d < 1.7 + RAD + 0.2 && p.y < m.y + 2.2) P.damage(1, m.x, m.z);
  }
  return X;
}
