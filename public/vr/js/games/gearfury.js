// Gear Fury — original high-speed first-person arena shooter. Smash rogue factory robots into sparks and bolts.
import { game, rand, pick } from '../vr.js?v=1';
import { makeKit, ARENAS } from './gearfury_world.js?v=1';

const TEST = /[?&]test=1/.test(location.search);
const PHONE = matchMedia('(pointer: coarse)').matches || /Mobi|Android|iPhone|iPad/.test(navigator.userAgent);
const WAVES = [
  [{ s: 4 }, { s: 3, d: 2 }, { s: 4, d: 2, t: 1 }],
  [{ d: 3, t: 2 }, { s: 5, d: 2 }, { s: 4, d: 3, t: 2 }],
  [{ s: 5, d: 3, t: 1 }, { s: 3, d: 4, t: 2 }, { boss: 1, s: 2 }],
];
const RANKS = [['D', 'Dented', 0, 1, '#9aa3b5'], ['C', 'Clanky', 200, 1.5, '#3dd6a0'], ['B', 'Bolted', 450, 2, '#3d9bff'], ['A', 'Amped', 750, 3, '#ff9a3d'], ['S', 'Supercharged', 1050, 4, '#ffd23f']];
const WEAP = [
  { name: 'Rivet Pistol', alt: 'Overcharge', cd: 0.19, altCd: 1.1, col: 0xffd23f },
  { name: 'Scatter Coil', alt: 'Gear Lob', cd: 0.72, altCd: 2.6, col: 0xff7a1a },
  { name: 'Arc Rail', alt: 'Arc Chain', cd: 1.15, altCd: 2.2, col: 0x37f0ff },
];
const PTS = { scrapper: 100, drone: 150, turret: 200, boss: 5000 };
const GRAV = 27, JUMP = 11, WALK = 11.5, HW = 0.42, EYE = 1.62;

let G, T, S, K, cam, world = null, arenaI = 0, waveI = 0, waveT = 0, phase = 'fight', exitT = 0, gate = null, showcase = [];
let P, style, score, kills, lastKillW = -1, multiT = 0, multiN = 0, slow = 0, tPlay = 0, spawnQ = [];
const enemies = [], shots = [], nades = [], pickups = [], fxl = [], kd = new Set();
let wi = 0, cd = 0, altCd = [0, 0, 0], mouseFire = false, touchFire = false, joy = { x: 0, y: 0 }, vm, vmG = [], fist, ui = {}, boss = null, boxes = [];
let V, tmp, tmp2, ray = {};

const V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const drop = g => { S.remove(g); g.traverse(m => { if (m.geometry && m.geometry.userData.merged) m.geometry.dispose(); }); };
const fwd = () => V3(-Math.sin(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), -Math.cos(P.yaw) * Math.cos(P.pitch));
const rankOf = () => { let r = 0; for (let i = 0; i < RANKS.length; i++) if (style.pts >= RANKS[i][2]) r = i; return r; };

// ---------- collision ----------
function overlaps(x, y, z, hw, h, b) { return x + hw > b[0] && x - hw < b[3] && y + h > b[1] && y < b[4] && z + hw > b[2] && z - hw < b[5]; }
function moveBody(p, v, hw, h, dt, info) {
  p.x += v.x * dt;
  for (const b of boxes) if (overlaps(p.x, p.y, p.z, hw, h, b)) {
    if (info.ground && b[4] - p.y <= 0.55 && !boxes.some(c => c !== b && overlaps(p.x, b[4] + 0.01, p.z, hw, h, c))) { p.y = b[4]; continue; }
    if (v.x > 0) { p.x = b[0] - hw - 1e-3; info.wall = [-1, 0]; } else { p.x = b[3] + hw + 1e-3; info.wall = [1, 0]; } v.x = 0;
  }
  p.z += v.z * dt;
  for (const b of boxes) if (overlaps(p.x, p.y, p.z, hw, h, b)) {
    if (info.ground && b[4] - p.y <= 0.55 && !boxes.some(c => c !== b && overlaps(p.x, b[4] + 0.01, p.z, hw, h, c))) { p.y = b[4]; continue; }
    if (v.z > 0) { p.z = b[2] - hw - 1e-3; info.wall = [0, -1]; } else { p.z = b[5] + hw + 1e-3; info.wall = [0, 1]; } v.z = 0;
  }
  p.y += v.y * dt; let gr = false;
  for (const b of boxes) if (overlaps(p.x, p.y, p.z, hw, h, b)) { if (v.y <= 0) { p.y = b[4]; gr = true; } else { p.y = b[1] - h - 1e-3; } v.y = 0; }
  if (p.y <= 0) { p.y = 0; if (v.y < 0) v.y = 0; gr = true; }
  return gr;
}
function rayBox(o, d, b) {
  let t0 = 0, t1 = 1e9;
  for (let a = 0; a < 3; a++) { const oa = a === 0 ? o.x : a === 1 ? o.y : o.z, da = a === 0 ? d.x : a === 1 ? d.y : d.z, mn = b[a], mx = b[a + 3];
    if (Math.abs(da) < 1e-8) { if (oa < mn || oa > mx) return 1e9; continue; }
    let ta = (mn - oa) / da, tb = (mx - oa) / da; if (ta > tb) { const s = ta; ta = tb; tb = s; } t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) return 1e9; }
  return t0;
}
function wallT(o, d, max) { let t = max; if (d.y < 0) t = Math.min(t, -o.y / d.y); for (const b of boxes) { const k = rayBox(o, d, b); if (k < t) t = k; } return t; }
function inSolid(p, r = 0) { if (p.y < 0) return true; return boxes.some(b => p.x > b[0] - r && p.x < b[3] + r && p.y > b[1] - r && p.y < b[4] + r && p.z > b[2] - r && p.z < b[5] + r); }
const ecenter = (e, out) => out.set(e.p.x, e.p.y + e.cy, e.p.z);
function rayEnemies(o, d, maxT, assist) {
  const hits = [];
  for (const e of enemies) { if (!e.live) continue; ecenter(e, tmp); tmp2.subVectors(tmp, o); const tc = tmp2.dot(d); if (tc < 0 || tc > maxT) continue;
    const d2 = tmp2.lengthSq() - tc * tc, r = e.r + assist; if (d2 < r * r) hits.push({ e, t: tc - Math.sqrt(Math.max(0, e.r * e.r - d2)) }); }
  return hits.sort((a, b) => a.t - b.t);
}
function autoAim(o, d, cone) {
  let best = null, bd = cone;
  for (const e of enemies) { if (!e.live) continue; ecenter(e, tmp); tmp2.subVectors(tmp, o); const L = tmp2.length(); if (L > 60) continue; tmp2.divideScalar(L);
    const ang = Math.acos(Math.min(1, tmp2.dot(d))); if (ang < bd && wallT(o, tmp2, L) >= L - e.r) { bd = ang; best = e; } }
  return best;
}

// ---------- visual fx helpers ----------
function tracer(a, b, color, w = 0.05, life = 0.12) {
  const m = new T.Mesh(K.box(1, 1, 1), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false }));
  const L = a.distanceTo(b); m.scale.set(w, w, L); m.position.copy(a).lerp(b, 0.5); m.lookAt(b); S.add(m); fxl.push({ m, life, max: life, kind: 'fade' });
}
function ring(p, color, r0, r1, life = 0.4, flat = true) {
  const m = new T.Mesh(K.tor(1, 0.06, 4, 32), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false }));
  m.position.copy(p); if (flat) m.rotation.x = Math.PI / 2; m.scale.setScalar(r0); S.add(m); fxl.push({ m, life, max: life, kind: 'grow', r0, r1 });
}
function orbBlast(p, color, r, life = 0.35) {
  const m = new T.Mesh(K.sph(1, 16, 10), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, blending: T.AdditiveBlending, depthWrite: false }));
  m.position.copy(p); S.add(m); fxl.push({ m, life, max: life, kind: 'grow', r0: r * 0.3, r1: r });
}
function bolt(pts, color, life = 0.25) {
  const arr = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; let prev = a.clone(); for (let s = 1; s <= 6; s++) { const q = a.clone().lerp(b, s / 6); if (s < 6) q.add(V3(rand(-0.4, 0.4), rand(-0.4, 0.4), rand(-0.4, 0.4))); arr.push(prev.x, prev.y, prev.z, q.x, q.y, q.z); prev = q; } }
  const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(arr, 3));
  const m = new T.LineSegments(gg, new T.LineBasicMaterial({ color, transparent: true, opacity: 1, blending: T.AdditiveBlending })); S.add(m); fxl.push({ m, life, max: life, kind: 'fade', dispose: true });
}
function tickFx(dt) {
  for (let i = fxl.length - 1; i >= 0; i--) { const f = fxl[i]; f.life -= dt; const k = Math.max(0, f.life / f.max);
    if (f.kind === 'grow') { f.m.scale.setScalar(f.r1 + (f.r0 - f.r1) * k); }
    f.m.material.opacity = (f.kind === 'grow' ? 0.8 : 1) * k;
    if (f.life <= 0) { S.remove(f.m); f.m.material.dispose(); if (f.dispose) f.m.geometry.dispose(); fxl.splice(i, 1); } }
}
function hitMark(kill) { ui.cross.classList.remove('hit', 'kill'); void ui.cross.offsetWidth; ui.cross.classList.add(kill ? 'kill' : 'hit'); }
function muzzle() { return cam.localToWorld(V3(0.26, -0.2, -0.95)); }

// ---------- style + score ----------
function addStyle(label, pts, color) {
  const before = rankOf(); style.pts = Math.min(1350, style.pts + pts);
  const el = document.createElement('div'); el.className = 'gf-ev'; el.textContent = '+ ' + label; el.style.color = color || '#eef2ff'; ui.feed.prepend(el);
  while (ui.feed.children.length > 5) ui.feed.lastChild.remove(); setTimeout(() => el.classList.add('out'), 1600); setTimeout(() => el.remove(), 2100);
  const after = rankOf(); if (after > before) { G.fx.sfx('combo'); ui.rank.classList.remove('up'); void ui.rank.offsetWidth; ui.rank.classList.add('up'); if (after >= 3) G.fx.toast(RANKS[after][1].toUpperCase() + '!'); }
}
function addScore(n) { score += Math.round(n * RANKS[rankOf()][3]); G.setScore(score); }

// ---------- player damage / heal ----------
function hurt(dmg, from) {
  if (P.inv > 0 || P.dashT > 0 || G.state !== 'play') return false;
  P.hp -= dmg; P.inv = 0.4; style.pts = Math.max(0, style.pts - 150);
  G.fx.sfx('hurt'); G.fx.flash('#ff2a2a', 0.28); G.fx.shake(0.5); G.fx.buzz(60);
  if (from) { const a = Math.atan2(from.x - P.p.x, from.z - P.p.z) - Math.atan2(-Math.sin(P.yaw), -Math.cos(P.yaw)); ui.dir.style.transform = `rotate(${-a}rad)`; ui.dir.classList.remove('on'); void ui.dir.offsetWidth; ui.dir.classList.add('on'); }
  if (P.hp <= 0) die();
  return true;
}
function die() { P.hp = 0; if (G.state !== 'play') return; G.fx.sfx('boom'); G.fx.burst(P.p.x, P.p.y + 1, P.p.z, [0xffd23f, 0xff7a1a, 0x9aa3b5], 30, { speed: 8 }); G.over(score, 'Scrapped! ' + ARENAS[arenaI].name + ' · wave ' + (waveI + 1)); }
function heal(n) { const was = P.hp; P.hp = Math.min(100, P.hp + n); return P.hp - was; }

// ---------- enemies ----------
function spawnEnemy(kind, pos) {
  const r = K.robot(kind), e = { kind, g: r.g, parts: r.parts, meshes: r.meshes, r: r.parts.r, cy: r.parts.cy, hp: r.parts.hp, max: r.parts.hp, p: pos.clone(), v: V3(), cd: rand(1.2, 2.4), st: 'chase', t: 0, live: false, spawn: 0.9, flash: 0, a: rand(0, 6.28), dirS: Math.random() < 0.5 ? -1 : 1, rad: rand(9, 14), yaw: 0, ph: 0 };
  if (kind === 'boss') { e.hp = e.max = 1700; boss = e; ui.boss.classList.add('on'); }
  if (kind === 'drone') e.p.y = rand(4, 6);
  e.g.position.copy(e.p); e.g.scale.setScalar(0.01); S.add(e.g);
  const beam = new T.Mesh(K.cyl(1, 1, 1, 14, true), new T.MeshBasicMaterial({ color: ARENAS[arenaI].accent, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
  const bs = kind === 'boss' ? 3.5 : 1.3; beam.scale.set(bs, 30, bs); beam.position.set(e.p.x, 15, e.p.z); S.add(beam); e.beam = beam;
  ring(V3(e.p.x, 0.1, e.p.z), ARENAS[arenaI].accent, 0.2, bs * 1.6, 0.8);
  enemies.push(e); return e;
}
function freeSpot(minD = 11, y = 0) {
  const H = world.H - 2;
  for (let k = 0; k < 40; k++) { const p = V3(rand(-H, H), y, rand(-H, H)); if (p.distanceTo(P.p) < minD) continue; if (boxes.some(b => p.x > b[0] - 1.3 && p.x < b[3] + 1.3 && p.z > b[2] - 1.3 && p.z < b[5] + 1.3 && b[1] < 3)) continue; return p; }
  return V3(0, y, -H * 0.8);
}
function startWave() {
  const W = WAVES[arenaI][waveI]; spawnQ = [];
  const used = new Set();
  const tSpot = () => { const L = ARENAS[arenaI].turrets; for (let k = 0; k < 12; k++) { const i = Math.floor(Math.random() * L.length); if (used.has(i)) continue; const s = L[i]; const p = V3(s[0], s[1], s[2]); if (p.distanceTo(P.p) < 7) continue; used.add(i); return p; } return freeSpot(); };
  if (W.boss) spawnQ.push(['boss', V3(0, 0, -world.H * 0.55)]);
  for (let i = 0; i < (W.t || 0); i++) spawnQ.push(['turret', tSpot()]);
  for (let i = 0; i < (W.s || 0); i++) spawnQ.push(['scrapper', null]);
  for (let i = 0; i < (W.d || 0); i++) spawnQ.push(['drone', null]);
  waveT = 0; phase = 'fight';
  G.fx.toast(ARENAS[arenaI].name + ' · Wave ' + (waveI + 1) + '/3' + (W.boss ? ' · BOSS' : '')); G.fx.sfx('power');
}
function setFlash(e, on) { for (const m of e.meshes) { if (on) { if (!m.userData.m0) m.userData.m0 = m.material; m.material = K.bas(0xffffff); } else if (m.userData.m0) m.material = m.userData.m0; } }
function damage(e, dmg, src, at) {
  if (!e.live || e.hp <= 0) return false;
  if (e.kind === 'boss' && e.ph === 0 && e.hp - dmg < e.max * 0.5) { e.ph = 1; G.fx.toast('OVERDRIVE!'); G.fx.shake(1); G.fx.sfx('power'); }
  e.hp -= dmg; e.flash = 0.07; setFlash(e, true);
  const c = at || ecenter(e, V3());
  G.fx.pop(String(Math.round(dmg)), c.x, c.y + 0.6, c.z, dmg >= 40 ? '#ffd23f' : '#ffffff');
  G.fx.burst(c.x, c.y, c.z, [0xffd23f, 0xffffff], dmg >= 40 ? 10 : 5, { speed: 5, size: 0.12, life: 0.35, up: 1 });
  if (e.hp <= 0) { killEnemy(e, src); hitMark(true); return true; }
  G.fx.sfx('hit'); hitMark(false); return false;
}
function killEnemy(e, src) {
  e.live = false; const c = ecenter(e, V3()); const big = e.kind === 'boss';
  G.fx.burst(c.x, c.y, c.z, [0xffd23f, 0xff9a3d, 0xffffff], big ? 40 : 22, { speed: big ? 16 : 9, size: 0.16, life: 0.7 });
  G.fx.burst(c.x, c.y, c.z, [0x9aa3b5, 0x5b6377, 0xc9ced8], big ? 30 : 10, { speed: big ? 10 : 6, size: 0.32, life: 1.1, gravity: 18 });
  orbBlast(c, 0xffb347, big ? 7 : 2.2, big ? 0.7 : 0.3); ring(c, 0xffd23f, 0.3, big ? 12 : 3.5, 0.45, false);
  G.fx.sfx('boom'); G.fx.shake(big ? 1.6 : 0.35); if (big) { G.fx.flash('#fff3c0', 0.5); slow = 0.6; }
  drop(e.g); if (e.beam) { S.remove(e.beam); e.beam = null; }
  if (e === boss) { boss = null; ui.boss.classList.remove('on'); }
  kills++;
  // style
  const lab = []; let sp = { scrapper: 70, drone: 90, turret: 110, boss: 600 }[e.kind];
  if (src === 'parry') lab.push(['RETURN TO SENDER', 120, '#37f0ff']); else if (src === 'punch') lab.push(['KNOCKOUT', 90, '#ff9a3d']); else if (src === 'slam') lab.push(['CRASH DOWN', 100, '#ff9a3d']); else if (src === 'nade') lab.push(['GEARSPLOSION', 60, '#ff7a1a']); else if (src === 'chain') lab.push(['ARC CHAIN', 60, '#37f0ff']);
  if (!P.ground) lab.push(['AIRBORNE', 60, '#9bd0ff']); if (P.sinceDash < 0.5) lab.push(['DASH KILL', 60, '#ffd23f']); if (P.slide) lab.push(['SLIDE KILL', 50, '#3dd6a0']);
  if (typeof src === 'number' && src !== lastKillW && lastKillW >= 0) lab.push(['FRESH', 40, '#c77dff']); if (typeof src === 'number') lastKillW = src;
  if (multiT > 0) { multiN++; lab.push([multiN >= 3 ? 'MULTI-SCRAP' : 'DOUBLE', 80, '#ff3b5c']); } else multiN = 1; multiT = 0.7;
  if (c.distanceTo(P.p) > 30) lab.push(['LONG SHOT', 50, '#9bd0ff']);
  addStyle(big ? 'OVERGEAR SCRAPPED' : e.kind.toUpperCase(), sp, '#ffffff'); lab.forEach(l => { addStyle(l[0], l[1], l[2]); sp += l[1]; });
  addScore(PTS[e.kind] + (lab.length * 25)); if (lab.length >= 2) G.fx.combo(lab.length + 1);
  // repair cells
  if (!big) { const n = e.kind === 'turret' ? 2 : 1; for (let k = 0; k < n; k++) dropCell(c); }
}
function dropCell(c) {
  const g = new T.Group(); K.mesh(new T.OctahedronGeometry(0.28), K.std(0x3dff8a, 0.3, 0.3, 0x1a8a44), 0, 0, 0, g); K.mesh(K.tor(0.36, 0.04, 4, 16), K.bas(0xbfffd6), 0, 0, 0, g);
  const sp = K.sprite(0x3dff8a, 1.4, 0.7); g.add(sp); g.position.copy(c); S.add(g);
  pickups.push({ g, p: c.clone(), v: V3(rand(-3, 3), 6, rand(-3, 3)), t: 0 });
}
function enemyShot(from, dir, speed, dmg, color = 0xff5a2a, r = 0.28) {
  const g = new T.Group(); K.mesh(K.sph(r, 10, 8), K.bas(0xfff0d0), 0, 0, 0, g); const sp = K.sprite(color, r * 6, 0.9); g.add(sp); g.position.copy(from); S.add(g);
  shots.push({ g, sp, p: from.clone(), v: dir.clone().normalize().multiplyScalar(speed), dmg, r, owner: 'enemy', life: 6, color });
}
function aimAt(from, lead = 0.25) { return V3(P.p.x + P.v.x * lead, P.p.y + 1.1, P.p.z + P.v.z * lead).sub(from); }
function updateEnemy(e, dt, t) {
  if (e.spawn > 0) { e.spawn -= dt; const k = 1 - Math.max(0, e.spawn) / 0.9; e.g.scale.setScalar(Math.min(1, k * 1.3)); e.beam.material.opacity = 0.5 * (1 - k); if (e.spawn <= 0) { e.live = true; e.g.scale.setScalar(1); S.remove(e.beam); e.beam = null; } return; }
  if (e.flash > 0) { e.flash -= dt; if (e.flash <= 0) setFlash(e, false); }
  const dx = P.p.x - e.p.x, dz = P.p.z - e.p.z, dist = Math.hypot(dx, dz), face = Math.atan2(dx, dz), pt = e.parts;
  const turn = (to, k) => { let d = to - e.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; e.yaw += d * Math.min(1, dt * k); };
  if (e.kind === 'scrapper') {
    const sp = 7.2 + arenaI * 0.8;
    if (e.st === 'chase') { turn(face, 8); const k = Math.min(1, dt * 6); e.v.x += (Math.sin(e.yaw) * sp - e.v.x) * k; e.v.z += (Math.cos(e.yaw) * sp - e.v.z) * k; e.cd -= dt;
      if (dist < 2.6 && e.cd <= 0) { e.st = 'wind'; e.t = 0.38; pt.eye.material = K.bas(0xff3b5c); } }
    else if (e.st === 'wind') { e.t -= dt; e.v.multiplyScalar(0.8); pt.armL.rotation.x = pt.armR.rotation.x = -1.6 * (1 - e.t / 0.38);
      if (e.t <= 0) { e.st = 'swing'; e.t = 0.25; e.v.set(Math.sin(e.yaw) * 10, 0, Math.cos(e.yaw) * 10); if (dist < 3.2 && Math.abs(P.p.y - e.p.y) < 2) { if (hurt(14, e.p)) G.fx.sfx('hit'); } } }
    else { e.t -= dt; pt.armL.rotation.x = pt.armR.rotation.x = 0.9 * (e.t / 0.25); e.v.multiplyScalar(0.85); if (e.t <= 0) { e.st = 'chase'; e.cd = rand(0.9, 1.4); pt.eye.material = K.bas(0x37f0ff); } }
    const w = Math.hypot(e.v.x, e.v.z) * 0.9; pt.legL.rotation.x = Math.sin(t * w * 1.6) * 0.7; pt.legR.rotation.x = -Math.sin(t * w * 1.6) * 0.7; pt.torso.position.y = 1.1 + Math.abs(Math.sin(t * w * 1.6)) * 0.08;
    if (e.st === 'chase') { pt.armL.rotation.x = -Math.sin(t * w * 1.6) * 0.5; pt.armR.rotation.x = Math.sin(t * w * 1.6) * 0.5; }
    pt.saw0.rotation.x += dt * 20; pt.saw1.rotation.x += dt * 20;
    const ed = Math.hypot(dx, dz); if (ed < 1.3) { e.v.x -= dx / ed * 5; e.v.z -= dz / ed * 5; }
    moveGround(e, dt);
  } else if (e.kind === 'drone') {
    e.a += dt * 0.55 * e.dirS; const tx = P.p.x + Math.cos(e.a) * e.rad, tz = P.p.z + Math.sin(e.a) * e.rad, ty = 4.4 + Math.sin(t * 1.3 + e.rad) * 1.1;
    const k = Math.min(1, dt * 1.8); e.v.x += ((tx - e.p.x) * 1.2 - e.v.x) * k; e.v.y += ((ty - e.p.y) * 1.5 - e.v.y) * k; e.v.z += ((tz - e.p.z) * 1.2 - e.v.z) * k;
    const sp = Math.hypot(e.v.x, e.v.z), mx = 9 + arenaI; if (sp > mx) { e.v.x *= mx / sp; e.v.z *= mx / sp; }
    e.p.addScaledVector(e.v, dt); const H = world.H - 1.5; e.p.x = Math.max(-H, Math.min(H, e.p.x)); e.p.z = Math.max(-H, Math.min(H, e.p.z)); e.p.y = Math.max(2.6, e.p.y);
    for (const b of boxes) if (b[4] < 12 && e.p.x > b[0] - 0.9 && e.p.x < b[3] + 0.9 && e.p.z > b[2] - 0.9 && e.p.z < b[5] + 0.9 && e.p.y < b[4] + 0.9 && e.p.y > b[1] - 0.9) e.p.y = b[4] + 0.95;
    e.yaw = face; const pitch = Math.atan2(P.p.y + 1 - e.p.y, dist); pt.core.rotation.set(-pitch, 0, 0); pt.core.rotation.z = -e.v.x * 0.02;
    pt.rot.forEach((r, i) => { r.rotation.y += dt * (i ? 30 : -30); });
    e.cd -= dt; pt.glow.scale.setScalar(e.cd < 0.5 ? 1.6 + (0.5 - e.cd) * 4 : 1.6);
    if (e.cd <= 0) { e.cd = rand(2.0, 2.8) - arenaI * 0.25; const from = ecenter(e, V3()); enemyShot(from, aimAt(from, 0.3), 14 + arenaI * 1.5, 9); G.fx.sfx('shoot'); }
  } else if (e.kind === 'turret') {
    turn(face, 2.5); const pitch = Math.atan2(P.p.y + 1 - (e.p.y + 1.6), dist); pt.head.rotation.x = -pitch * 0.8;
    e.cd -= dt; const ch = e.cd < 0.7 ? (0.7 - e.cd) / 0.7 : 0; pt.glow.scale.setScalar(0.1 + ch * 2.2);
    if (e.cd <= 0) { e.cd = rand(2.6, 3.2) - arenaI * 0.3; const from = cam.position.clone().set(e.p.x + Math.sin(e.yaw) * 1.3, e.p.y + 1.6, e.p.z + Math.cos(e.yaw) * 1.3); const d = aimAt(from, 0.2);
      for (let s = -1; s <= 1; s++) { const dd = d.clone().applyAxisAngle(V3(0, 1, 0), s * 0.14); enemyShot(from, dd, 15 + arenaI * 2, 9, 0x3dffb0); } G.fx.sfx('shoot'); }
  } else if (e.kind === 'boss') { updateBoss(e, dt, t, dist, face, turn); }
  e.g.position.copy(e.p); e.g.rotation.y = e.yaw;
  if (e.kind === 'drone') e.g.rotation.y = e.yaw;
}
function moveGround(e, dt) {
  e.p.x += e.v.x * dt; e.p.z += e.v.z * dt; const r = e.r * 0.7, H = world.H - r; e.p.x = Math.max(-H, Math.min(H, e.p.x)); e.p.z = Math.max(-H, Math.min(H, e.p.z));
  let fy = 0; for (const b of boxes) if (b[4] - b[1] <= 0.6 && b[1] <= 0.01 && e.p.x > b[0] && e.p.x < b[3] && e.p.z > b[2] && e.p.z < b[5]) fy = Math.max(fy, b[4]); e.p.y = fy;
  for (const b of boxes) { if (b[1] > e.p.y + 1.5 || b[4] <= e.p.y + 0.05 || (b[4] - b[1] <= 0.6 && b[1] <= 0.01)) continue; if (e.p.x > b[0] - r && e.p.x < b[3] + r && e.p.z > b[2] - r && e.p.z < b[5] + r) {
    const o = [e.p.x - (b[0] - r), (b[3] + r) - e.p.x, e.p.z - (b[2] - r), (b[5] + r) - e.p.z], m = Math.min(...o), i = o.indexOf(m);
    if (i === 0) e.p.x = b[0] - r; else if (i === 1) e.p.x = b[3] + r; else if (i === 2) e.p.z = b[2] - r; else e.p.z = b[5] + r;
    // slide along to get around cover
    if (i < 2) e.p.z += Math.sign(P.p.z - e.p.z || 1) * dt * 4; else e.p.x += Math.sign(P.p.x - e.p.x || 1) * dt * 4; } }
  for (const o of enemies) if (o !== e && o.live && o.kind !== 'drone') { const ddx = e.p.x - o.p.x, ddz = e.p.z - o.p.z, dd = Math.hypot(ddx, ddz), m = e.r + o.r * 0.8; if (dd < m && dd > 0.01) { e.p.x += ddx / dd * (m - dd) * 0.5; e.p.z += ddz / dd * (m - dd) * 0.5; } }
}
function updateBoss(e, dt, t, dist, face, turn) {
  const pt = e.parts, rage = e.ph ? 1.45 : 1;
  turn(face, 1.5); const sp = dist > 9 ? 2.6 * rage : 0; e.v.set(Math.sin(e.yaw) * sp, 0, Math.cos(e.yaw) * sp); moveGround(e, dt);
  const w = sp ? t * 3 : 0; pt.legL.rotation.x = Math.sin(w) * 0.4; pt.legR.rotation.x = -Math.sin(w) * 0.4; pt.torso.position.y = 4.2 + Math.abs(Math.sin(w)) * 0.15;
  pt.gear.rotation.z += dt * (1.5 + e.ph * 2.5); pt.glow.material.opacity = 0.5 + Math.sin(t * 6) * 0.2;
  e.cd -= dt * rage;
  if (e.st === 'stomp') { e.t -= dt; pt.torso.position.y = 4.2 + Math.max(0, e.t - 0.2) * 3; if (e.t <= 0) { e.st = 'chase'; G.fx.sfx('boom'); G.fx.shake(1.2); ring(V3(e.p.x, 0.2, e.p.z), 0xff7a1a, 1, 2, 0.3); e.wave = { r: 2, p: e.p.clone(), hit: false }; } }
  if (e.wave) { e.wave.r += dt * 15; if (!e.wave.m) { e.wave.m = new T.Mesh(K.tor(1, 0.25, 4, 48), new T.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false })); e.wave.m.rotation.x = Math.PI / 2; S.add(e.wave.m); }
    e.wave.m.position.set(e.wave.p.x, 0.35, e.wave.p.z); e.wave.m.scale.setScalar(e.wave.r); e.wave.m.material.opacity = Math.max(0, 0.9 - e.wave.r / 40);
    const pd = Math.hypot(P.p.x - e.wave.p.x, P.p.z - e.wave.p.z); if (!e.wave.hit && Math.abs(pd - e.wave.r) < 0.9 && P.p.y < 0.7) { if (hurt(18, e.wave.p)) e.wave.hit = true; }
    if (e.wave.r > 40) { S.remove(e.wave.m); e.wave.m.material.dispose(); e.wave = null; } }
  if (e.cd <= 0 && e.st === 'chase') {
    const moves = ['ring', 'volley', 'stomp']; if (enemies.filter(o => o.kind === 'drone' && o.hp > 0).length < 2) moves.push('summon');
    const mv = pick(moves); e.cd = 3.2;
    if (mv === 'ring') { const c = V3(e.p.x, 1.3, e.p.z); for (let r = 0; r < 2; r++) setTimeout(() => { if (e.hp <= 0 || G.state !== 'play' || !enemies.includes(e)) return; const n = 18, off = r * 0.17; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + off; enemyShot(c, V3(Math.sin(a), 0, Math.cos(a)), 11, 10, 0xff7a1a, 0.38); } G.fx.sfx('shoot'); }, r * 550); G.fx.toast('Jump the ring!'); }
    else if (mv === 'volley') { for (let i = 0; i < 5; i++) setTimeout(() => { if (e.hp <= 0 || G.state !== 'play' || !enemies.includes(e)) return; const side = i % 2 ? pt.armL : pt.armR; const from = side.localToWorld(V3(0, 0, 1.8)); enemyShot(from, aimAt(from, 0.35), 19, 9, 0xff3b5c, 0.34); G.fx.sfx('shoot'); }, i * 260); }
    else if (mv === 'stomp') { e.st = 'stomp'; e.t = 0.7; }
    else { for (let k = 0; k < 2; k++) spawnEnemy('drone', V3(e.p.x + (k ? 4 : -4), 6, e.p.z)); }
  }
}

// ---------- weapons ----------
function fire() {
  const o = cam.position.clone(), d = fwd(), m = muzzle(), W = WEAP[wi]; const assist = PHONE ? 0.5 : 0.18;
  G.fx.sfx('shoot'); vm.kick = wi === 1 ? 1.3 : wi === 2 ? 1.6 : 0.8; flashMuzzle(W.col);
  if (wi === 0) {
    const wt = wallT(o, d, 120); let h = rayEnemies(o, d, wt, assist)[0]; let end;
    if (!h) { const a = autoAim(o, d, PHONE ? 0.09 : 0.035); if (a) h = { e: a, t: ecenter(a, V3()).distanceTo(o) }; }
    if (h) { end = o.clone().addScaledVector(d, h.t); if (h.e.live) { end = ecenter(h.e, V3()).lerp(end, 0.5); } damage(h.e, 14, 0, end); } else { end = o.clone().addScaledVector(d, wt); sparkWall(end, 0xffd23f); }
    tracer(m, end, 0xffd23f, 0.05);
  } else if (wi === 1) {
    const acc = new Map(); for (let i = 0; i < 9; i++) { const dd = d.clone().add(V3(rand(-0.075, 0.075), rand(-0.06, 0.06), rand(-0.075, 0.075))).normalize(); const wt = wallT(o, dd, 60); const h = rayEnemies(o, dd, wt, assist)[0];
      const end = o.clone().addScaledVector(dd, h ? h.t : wt); if (h) acc.set(h.e, (acc.get(h.e) || 0) + 8); else if (i % 3 === 0) sparkWall(end, 0xff9a3d); tracer(m, end, 0xff9a3d, 0.035, 0.08); }
    if (!acc.size) { const a = autoAim(o, d, PHONE ? 0.12 : 0.05); if (a && ecenter(a, V3()).distanceTo(o) < 16) acc.set(a, 40); }
    for (const [e, dmg] of acc) { damage(e, dmg, 1); if (e.hp > 0 && e.kind !== 'boss' && e.kind !== 'turret') { e.v.addScaledVector(V3(d.x, 0, d.z).normalize(), 6); } }
    P.v.addScaledVector(d, P.ground ? -1.5 : -5);
  } else {
    const wt = wallT(o, d, 160); let hs = rayEnemies(o, d, wt, assist); if (!hs.length) { const a = autoAim(o, d, PHONE ? 0.07 : 0.03); if (a) hs = [{ e: a, t: 0 }]; }
    let n = 0; for (const h of hs) { damage(h.e, 75, 2); n++; } if (n >= 2) { addStyle('SKEWER x' + n, 100, '#37f0ff'); addScore(100 * n); }
    const end = o.clone().addScaledVector(d, wt); tracer(m, end, 0x37f0ff, 0.14, 0.32); tracer(m, end, 0xffffff, 0.05, 0.2); sparkWall(end, 0x37f0ff); G.fx.shake(0.25);
  }
}
function altFire() {
  if (altCd[wi] > 0) { G.fx.sfx('tap'); return; } altCd[wi] = WEAP[wi].altCd;
  const o = cam.position.clone(), d = fwd(), m = muzzle();
  if (wi === 0) { const wt = wallT(o, d, 140); const hs = rayEnemies(o, d, wt, 0.3); hs.forEach(h => damage(h.e, 45, 0)); if (!hs.length) { const a = autoAim(o, d, 0.05); if (a) damage(a, 45, 0); }
    const end = o.clone().addScaledVector(d, wt); tracer(m, end, 0xffd23f, 0.16, 0.3); tracer(m, end, 0xffffff, 0.06, 0.2); sparkWall(end, 0xffd23f); G.fx.sfx('dash'); vm.kick = 1.8; G.fx.shake(0.3); }
  else if (wi === 1) { const g = new T.Group(); const gr = K.gear(0.22, 8, K.std(0xffc43d, 0.7, 0.3), 0.12); g.add(gr); g.add(K.sprite(0xff7a1a, 1.2, 0.8)); g.position.copy(m); S.add(g);
    nades.push({ g, gr, p: m.clone(), v: d.clone().multiplyScalar(24).add(V3(0, 4, 0)).add(P.v.clone().multiplyScalar(0.5)), life: 2.5 }); G.fx.sfx('jump'); vm.kick = 1; }
  else { let a = autoAim(o, d, 0.2); const pts = [m]; const hitL = []; let from = o; while (a && hitL.length < 4) { hitL.push(a); const c = ecenter(a, V3()); pts.push(c); from = c; let nb = null, bd = 10; for (const e of enemies) { if (!e.live || hitL.includes(e)) continue; const dd = ecenter(e, V3()).distanceTo(from); if (dd < bd) { bd = dd; nb = e; } } a = nb; }
    if (!hitL.length) pts.push(o.clone().addScaledVector(d, 14)); bolt(pts, 0x8ff6ff); hitL.forEach(e => damage(e, 30, 'chain')); G.fx.sfx('power'); vm.kick = 1.2; }
}
function sparkWall(p, c) { G.fx.burst(p.x, p.y, p.z, [c, 0xffffff], 4, { speed: 4, size: 0.1, life: 0.3, up: 1 }); }
function explode(p, r, dmg) {
  orbBlast(p, 0xff9a3d, r, 0.4); ring(p, 0xffd23f, 0.5, r * 1.3, 0.4); G.fx.burst(p.x, p.y, p.z, [0xffd23f, 0xff7a1a, 0x5b6377], 26, { speed: 11, size: 0.2 }); G.fx.sfx('boom'); G.fx.shake(0.7);
  for (const e of enemies) { if (!e.live) continue; const dd = ecenter(e, V3()).distanceTo(p); if (dd < r + e.r) damage(e, dmg * (1 - Math.min(0.6, dd / (r + e.r) * 0.6)), 'nade'); }
  const pd = V3(P.p.x, P.p.y + 0.9, P.p.z).distanceTo(p); if (pd < r) { P.v.add(V3(P.p.x - p.x, 0, P.p.z - p.z).normalize().multiplyScalar(8)); P.v.y = Math.max(P.v.y, 9); addStyle('ROCKET HOP', 40, '#ff9a3d'); }
}
function flashMuzzle(c) { const f = vm.flash; f.material.color.set(c); f.material.opacity = 1; f.scale.setScalar(rand(0.5, 0.8)); vm.flashT = 0.05; }
function parry() {
  if (P.parryCd > 0) return; P.parryCd = 0.45; fist.t = 0.22; G.fx.sfx('dash');
  const c = V3(P.p.x, P.p.y + 1.2, P.p.z), d = fwd(); let got = false;
  for (const s of shots) { if (s.owner !== 'enemy') continue; tmp.subVectors(s.p, c); const L = tmp.length(); if (L < 3.6 && tmp.normalize().dot(d) > 0.2) {
    s.owner = 'player'; s.dmg = 45; const tgt = autoAim(cam.position, d, 0.35); s.v.copy(tgt ? ecenter(tgt, V3()).sub(s.p).normalize() : d.clone()).multiplyScalar(42); s.life = 3; s.sp.material.color.set(0x37f0ff); got = true; } }
  if (got) { slow = 0.12; G.fx.flash('#bff8ff', 0.3); G.fx.sfx('power'); G.fx.shake(0.4); heal(10); addStyle('PARRY', 140, '#37f0ff'); addScore(80); { const q = cam.localToWorld(V3(0, 0.4, -3)); G.fx.pop('PARRY!', q.x, q.y, q.z, '#37f0ff'); }; return; }
  for (const e of enemies) { if (!e.live) continue; const ec = ecenter(e, V3()); tmp.subVectors(ec, c); const L = tmp.length(); if (L < 2.6 + e.r && tmp.normalize().dot(d) > 0.35) {
    damage(e, e.kind === 'boss' ? 25 : 20, 'punch', ec); if (e.hp > 0 && e.kind === 'scrapper') { e.v.set(d.x * 18, 0, d.z * 18); e.st = 'chase'; e.cd = 1.2; } G.fx.shake(0.4); slow = 0.06; } }
}
function swap(n) { if (n === wi || n < 0 || n > 2) return; wi = n; vmG.forEach((g, i) => { g.visible = i === n; }); vm.raise = 1; G.fx.sfx('select'); updWeapUI(); }

// ---------- viewmodel ----------
function buildViewmodel() {
  vm = new T.Group(); cam.add(vm); vm.scale.setScalar(0.82);
  const gm = K.std(0x3a3f52, 0.7, 0.35), dk = K.std(0x1c1e28, 0.5, 0.5), gold = K.std(0xffc43d, 0.8, 0.25), sleeve = K.std(0xd9682b, 0.3, 0.6), glove = K.std(0x2d2f3a, 0.2, 0.8);
  const arm = new T.Group(); vm.add(arm); K.mesh(K.rbox(0.13, 0.13, 0.45), sleeve, 0.02, -0.1, 0.3, arm); K.mesh(K.rbox(0.12, 0.12, 0.12), glove, 0, -0.06, 0.08, arm);
  // pistol
  let g = new T.Group(); vm.add(g); vmG.push(g);
  K.mesh(K.rbox(0.1, 0.14, 0.38), gm, 0, 0.04, -0.1, g); K.mesh(K.rbox(0.08, 0.16, 0.08), dk, 0, -0.08, 0.04, g).rotation.x = 0.25;
  const br = K.mesh(K.cyl(0.03, 0.03, 0.22, 10), dk, 0, 0.06, -0.38, g); br.rotation.x = Math.PI / 2;
  const drum = K.mesh(K.cyl(0.06, 0.06, 0.1, 8), gold, 0, 0.05, -0.12, g); drum.rotation.x = Math.PI / 2; g.userData.spin = drum;
  K.mesh(K.box(0.104, 0.02, 0.24), K.bas(0xffd23f), 0, 0.115, -0.08, g);
  // scatter coil
  g = new T.Group(); vm.add(g); vmG.push(g);
  K.mesh(K.rbox(0.16, 0.16, 0.5), gm, 0, 0.04, -0.12, g); K.mesh(K.rbox(0.09, 0.18, 0.09), dk, 0, -0.1, 0.06, g).rotation.x = 0.3;
  for (let k = -1; k <= 1; k += 2) { const b = K.mesh(K.cyl(0.035, 0.035, 0.3, 10), dk, k * 0.04, 0.05, -0.48, g); b.rotation.x = Math.PI / 2; }
  for (let k = 0; k < 3; k++) K.mesh(K.tor(0.1, 0.018, 4, 16), K.bas(0xff7a1a), 0, 0.05, -0.2 - k * 0.09, g);
  K.mesh(K.rbox(0.12, 0.1, 0.2), dk, 0, 0.02, 0.18, g);
  // arc rail
  g = new T.Group(); vm.add(g); vmG.push(g);
  K.mesh(K.rbox(0.14, 0.13, 0.6), gm, 0, 0.03, -0.15, g); K.mesh(K.rbox(0.08, 0.17, 0.08), dk, 0, -0.1, 0.06, g).rotation.x = 0.3;
  for (let k = -1; k <= 1; k += 2) K.mesh(K.box(0.025, 0.04, 0.55), gold, k * 0.05, 0.1, -0.5, g);
  const cells = []; for (let k = 0; k < 3; k++) cells.push(K.mesh(K.cyl(0.03, 0.03, 0.1, 8), K.bas(0x37f0ff), 0.08, 0.04, -0.05 - k * 0.12, g)); g.userData.cells = cells;
  K.mesh(K.cyl(0.035, 0.035, 0.2, 10), dk, 0, 0.14, -0.1, g).rotation.x = Math.PI / 2;
  vm.flash = K.sprite(0xffd23f, 0.6, 0); vm.flash.position.set(0, 0.06, -0.62); vm.add(vm.flash);
  vmG.forEach((gg, i) => { gg.visible = i === 0; gg.traverse(m => { if (m.isMesh) m.renderOrder = 5; }); });
  fist = new T.Group(); cam.add(fist); fist.position.set(-0.32, -0.35, -0.5); fist.visible = false; fist.t = 0;
  K.mesh(K.rbox(0.14, 0.14, 0.5), sleeve, 0, -0.04, 0.25, fist); K.mesh(K.rbox(0.18, 0.18, 0.2), glove, 0, 0, -0.05, fist); K.mesh(K.box(0.19, 0.04, 0.05), K.bas(0x37f0ff), 0, 0.06, -0.15, fist);
  vm.kick = 0; vm.raise = 0; vm.flashT = 0;
}

// ---------- UI ----------
function buildUI() {
  const css = document.createElement('style'); css.textContent = `
  .gf-x{position:fixed;left:50%;top:50%;width:26px;height:26px;margin:-13px 0 0 -13px;z-index:5;pointer-events:none}
  .gf-x i{position:absolute;background:#fff;box-shadow:0 0 4px #000a;border-radius:2px}
  .gf-x i:nth-child(1){left:12px;top:0;width:2px;height:8px}.gf-x i:nth-child(2){left:12px;bottom:0;width:2px;height:8px}.gf-x i:nth-child(3){top:12px;left:0;height:2px;width:8px}.gf-x i:nth-child(4){top:12px;right:0;height:2px;width:8px}
  .gf-x b{position:absolute;left:11px;top:11px;width:4px;height:4px;border-radius:50%;background:#ffd23f}
  .gf-x:after{content:'';position:absolute;inset:-6px;border:3px solid transparent;border-radius:4px;transform:rotate(45deg) scale(.5);opacity:0}
  .gf-x.hit:after{border-color:#fff;animation:gfhm .18s ease-out}.gf-x.kill:after{border-color:#ff3b5c;animation:gfhm .35s ease-out}
  @keyframes gfhm{0%{opacity:1;transform:rotate(45deg) scale(.6)}100%{opacity:0;transform:rotate(45deg) scale(1.3)}}
  .gf-hud{position:fixed;z-index:5;pointer-events:none;font:800 13px system-ui,sans-serif;color:#eef2ff;text-shadow:0 2px 0 #0008}
  .gf-hp{left:14px;bottom:78px;width:230px}.gf-bar{height:14px;border-radius:7px;background:#0b1020cc;border:1px solid #ffffff33;overflow:hidden;margin-top:4px}
  .gf-bar i{display:block;height:100%;background:linear-gradient(90deg,#3dff8a,#a6ff3d);transition:width .15s}.gf-hp.low .gf-bar i{background:linear-gradient(90deg,#ff3b5c,#ff9a3d)}
  .gf-pips{display:flex;gap:5px;margin-top:6px}.gf-pips i{flex:1;height:7px;border-radius:4px;background:#ffd23f;box-shadow:0 0 8px #ffd23f88;transition:opacity .1s}.gf-pips i.off{opacity:.18;box-shadow:none}
  .gf-wp{right:14px;bottom:78px;text-align:right}.gf-wp .n{font-size:17px}.gf-wp .s{display:flex;gap:6px;justify-content:flex-end;margin-top:6px}
  .gf-wp .s span{min-width:26px;padding:3px 6px;border-radius:7px;background:#0b1020aa;border:1px solid #ffffff2a;text-align:center;opacity:.6}.gf-wp .s span.on{opacity:1;border-color:#ffd23f;color:#ffd23f}
  .gf-wp .a{margin-top:4px;font-size:12px;opacity:.85}
  .gf-st{right:14px;top:60px;text-align:right;width:190px}.gf-rank{font:900 54px/1 system-ui,sans-serif;letter-spacing:-2px;display:inline-block;transform-origin:right center}
  .gf-rank.up{animation:gfup .35s ease-out}@keyframes gfup{0%{transform:scale(1.8)}100%{transform:scale(1)}}
  .gf-rn{font-size:12px;opacity:.9}.gf-sb{height:6px;border-radius:3px;background:#0b1020cc;margin-top:4px;overflow:hidden}.gf-sb i{display:block;height:100%;background:currentColor}
  .gf-feed{margin-top:6px}.gf-ev{font-size:12px;font-weight:900;transition:opacity .4s,transform .4s;animation:gfin .2s ease-out}.gf-ev.out{opacity:0;transform:translateX(20px)}
  @keyframes gfin{0%{transform:translateX(30px);opacity:0}100%{transform:none;opacity:1}}
  .gf-wave{left:50%;top:14px;transform:translateX(-50%);text-align:center;font-size:12px;background:#0b1020aa;border:1px solid #ffffff22;border-radius:10px;padding:5px 10px;white-space:nowrap}
  .gf-boss{left:50%;top:48px;transform:translateX(-50%);width:min(70vw,420px);text-align:center;display:none}.gf-boss.on{display:block}
  .gf-boss .gf-bar i{background:linear-gradient(90deg,#ff7a1a,#ffd23f)}
  .gf-vig{position:fixed;inset:0;z-index:4;pointer-events:none;background:radial-gradient(ellipse at center,transparent 55%,#ff1a1a 130%);opacity:0;transition:opacity .2s}
  .gf-dir{position:fixed;left:50%;top:50%;width:160px;height:160px;margin:-80px 0 0 -80px;z-index:5;pointer-events:none;opacity:0}
  .gf-dir:before{content:'';position:absolute;left:50%;top:-6px;margin-left:-22px;border:22px solid transparent;border-bottom:14px solid #ff3b5c;border-top:0}
  .gf-dir.on{animation:gfdir .8s ease-out}@keyframes gfdir{0%{opacity:1}100%{opacity:0}}
  .gf-joy{position:fixed;left:16px;bottom:30px;width:128px;height:128px;border-radius:50%;background:radial-gradient(circle,#ffffff14,#1c254799);border:2px solid #ffffff33;z-index:6;touch-action:none}
  .gf-joy i{position:absolute;left:38px;top:38px;width:52px;height:52px;border-radius:50%;background:#eef2ffcc;box-shadow:0 2px 10px #0008}
  .gf-btns{position:fixed;right:10px;bottom:24px;z-index:6;display:grid;grid-template-columns:repeat(3,62px);gap:7px;touch-action:none}
  .gf-btns button{height:56px;border-radius:14px;border:1px solid #ffffff33;background:#1c2547cc;color:#eef2ff;font:900 12px system-ui,sans-serif;touch-action:none;padding:0}
  .gf-btns button.f{background:#ff7a1add;color:#1a0a00;grid-row:span 2;height:119px;font-size:15px}.gf-btns button.dn{background:#21d4c4;color:#022}
  .gf-wsel{position:fixed;right:10px;top:150px;z-index:6;display:flex;flex-direction:column;gap:6px}.gf-wsel button{width:46px;height:40px;border-radius:10px;border:1px solid #ffffff33;background:#1c2547cc;color:#eef2ff;font:900 13px system-ui}
  .gf-wsel button.on{border-color:#ffd23f;color:#ffd23f}
  .gf-touch{display:none}
  @media (pointer:coarse){.gf-touch{display:grid}.gf-joy.gf-touch{display:block}.gf-wsel.gf-touch{display:flex}.gf-hp{bottom:auto;top:58px;left:12px;width:150px}.gf-wp{display:none}.gf-st{top:58px;width:120px}.gf-rank{font-size:40px}.gf-wave{top:auto;bottom:216px;font-size:11px}.gf-boss{top:96px}}
  .gf-hidden{display:none!important}`;
  document.head.appendChild(css);
  const el = (cls, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; document.body.appendChild(e); return e; };
  ui.vig = el('gf-vig'); ui.dir = el('gf-dir'); ui.cross = el('gf-x', '<i></i><i></i><i></i><i></i><b></b>');
  ui.hpBox = el('gf-hud gf-hp', '<div>HULL <span>100</span></div><div class="gf-bar"><i style="width:100%"></i></div><div class="gf-pips"><i></i><i></i><i></i></div>');
  ui.hpN = ui.hpBox.querySelector('span'); ui.hpI = ui.hpBox.querySelector('.gf-bar i'); ui.pips = [...ui.hpBox.querySelectorAll('.gf-pips i')];
  ui.wp = el('gf-hud gf-wp', '<div class="n"></div><div class="a"></div><div class="s"><span>1</span><span>2</span><span>3</span></div>');
  ui.st = el('gf-hud gf-st', '<span class="gf-rank">D</span><div class="gf-rn"></div><div class="gf-sb"><i></i></div><div class="gf-feed"></div>');
  ui.rank = ui.st.querySelector('.gf-rank'); ui.rn = ui.st.querySelector('.gf-rn'); ui.sb = ui.st.querySelector('.gf-sb i'); ui.feed = ui.st.querySelector('.gf-feed');
  ui.wave = el('gf-hud gf-wave'); ui.boss = el('gf-hud gf-boss', 'OVERGEAR<div class="gf-bar"><i style="width:100%"></i></div>'); ui.bossI = ui.boss.querySelector('i');
  ui.joy = el('gf-joy gf-touch', '<i></i>'); ui.btns = el('gf-btns gf-touch'); ui.wsel = el('gf-wsel gf-touch');
  ui.all = [ui.cross, ui.hpBox, ui.wp, ui.st, ui.wave, ui.joy, ui.btns, ui.wsel, ui.vig];
  const cv = G.renderer.domElement;
  const tb = (label, cls, down, up, parent = ui.btns) => { const b = document.createElement('button'); b.textContent = label; b.className = cls; let id = null, lx = 0, ly = 0;
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); id = e.pointerId; lx = e.clientX; ly = e.clientY; try { b.setPointerCapture(id); } catch (er) { } b.classList.add('dn'); if (G.state === 'play') down(); });
    b.addEventListener('pointermove', e => { if (e.pointerId !== id || cls !== 'f') return; P.yaw -= (e.clientX - lx) * 0.006; P.pitch -= (e.clientY - ly) * 0.006; lx = e.clientX; ly = e.clientY; });
    const end = e => { if (e.pointerId !== id) return; id = null; b.classList.remove('dn'); up && up(); }; b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end); parent.appendChild(b); return b; };
  tb('ALT', '', () => altFire()); tb('FIRE', 'f', () => { touchFire = true; }, () => { touchFire = false; }); tb('JUMP', '', () => jump());
  tb('DASH', '', () => dash()); tb('SLIDE', '', () => { P.slideHeld = true; slideStart(); }, () => { P.slideHeld = false; }); tb('PARRY', '', () => parry());
  ui.wbtn = [0, 1, 2].map(i => tb(String(i + 1), i ? '' : 'on', () => swap(i), null, ui.wsel));
  // joystick
  const knob = ui.joy.firstChild; let jid = null;
  const ju = e => { const r = ui.joy.getBoundingClientRect(); let x = (e.clientX - r.left - 64) / 48, y = (e.clientY - r.top - 64) / 48; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } joy.x = x; joy.y = y; knob.style.transform = `translate(${x * 38}px,${y * 38}px)`; };
  ui.joy.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); jid = e.pointerId; try { ui.joy.setPointerCapture(jid); } catch (er) { } ju(e); });
  ui.joy.addEventListener('pointermove', e => { if (e.pointerId === jid) ju(e); });
  const je = e => { if (e.pointerId !== jid) return; jid = null; joy.x = joy.y = 0; knob.style.transform = ''; }; ui.joy.addEventListener('pointerup', je); ui.joy.addEventListener('pointercancel', je);
  // touch look + mouse
  let lid = null, lx = 0, ly = 0;
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    if (G.state !== 'play') return;
    if (e.pointerType === 'mouse') { if (document.pointerLockElement !== cv) { try { const pr = cv.requestPointerLock?.(); pr && pr.catch && pr.catch(() => { }); } catch (er) { } } if (e.button === 0) mouseFire = true; else if (e.button === 2) altFire(); return; }
    lid = e.pointerId; lx = e.clientX; ly = e.clientY;
  });
  cv.addEventListener('pointermove', e => { if (e.pointerId === lid) { P.yaw -= (e.clientX - lx) * 0.0065; P.pitch -= (e.clientY - ly) * 0.0065; lx = e.clientX; ly = e.clientY; } });
  const lend = e => { if (e.pointerId === lid) lid = null; if (e.pointerType === 'mouse' && e.button === 0) mouseFire = false; }; cv.addEventListener('pointerup', lend); cv.addEventListener('pointercancel', lend);
  addEventListener('pointerup', e => { if (e.pointerType === 'mouse' && e.button === 0) mouseFire = false; });
  addEventListener('pointermove', e => { if (document.pointerLockElement === cv && G.state === 'play') { P.yaw -= e.movementX * 0.0022; P.pitch -= e.movementY * 0.0022; } });
  addEventListener('mousedown', e => { if (document.pointerLockElement === cv && G.state === 'play' && e.target !== cv) { if (e.button === 0) mouseFire = true; else if (e.button === 2) altFire(); } });
  addEventListener('wheel', e => { if (G.state === 'play') swap((wi + (e.deltaY > 0 ? 1 : 2)) % 3); }, { passive: true });
  const MINE = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyJ', 'KeyK', 'KeyC', 'ControlLeft', 'ControlRight', 'Digit1', 'Digit2', 'Digit3', 'KeyQ'];
  addEventListener('keydown', e => {
    if (G.state !== 'play' || !MINE.includes(e.code)) return; e.preventDefault(); if (e.repeat) return; kd.add(e.code);
    if (e.code === 'KeyK') altFire(); else if (e.code === 'KeyC' || e.code.startsWith('Control')) slideStart(); else if (e.code.startsWith('Digit')) swap(+e.code[5] - 1); else if (e.code === 'KeyQ') swap((wi + 1) % 3);
  });
  addEventListener('keyup', e => kd.delete(e.code)); addEventListener('blur', () => { kd.clear(); mouseFire = false; });
}
function showHud(on) { ui.all.forEach(e => e.classList.toggle('gf-hidden', !on)); if (!on) ui.boss.classList.remove('on'); }
function updWeapUI() { const W = WEAP[wi]; ui.wp.querySelector('.n').textContent = W.name; ui.wp.querySelectorAll('.s span').forEach((s, i) => s.classList.toggle('on', i === wi)); ui.wbtn.forEach((b, i) => b.classList.toggle('on', i === wi)); }
let lastHud = '';
function updHud() {
  const hp = Math.max(0, Math.ceil(P.hp)); ui.hpN.textContent = hp; ui.hpI.style.width = hp + '%'; ui.hpBox.classList.toggle('low', hp <= 30); ui.vig.style.opacity = hp <= 35 ? (0.35 + (35 - hp) / 60 + Math.sin(tPlay * 6) * 0.08) : 0;
  ui.pips.forEach((p, i) => p.classList.toggle('off', P.stam < i + 1));
  const r = rankOf(), R = RANKS[r], nx = RANKS[r + 1]; ui.rank.textContent = R[0]; ui.st.style.color = R[4]; ui.rn.textContent = R[1] + ' · x' + R[3];
  ui.sb.style.width = (nx ? (style.pts - R[2]) / (nx[2] - R[2]) * 100 : 100) + '%';
  const a = altCd[wi]; ui.wp.querySelector('.a').textContent = 'ALT · ' + WEAP[wi].alt + (a > 0 ? ' ' + a.toFixed(1) + 's' : ' READY');
  const live = enemies.filter(e => e.hp > 0).length + spawnQ.length;
  const w = phase === 'exit' ? ARENAS[arenaI].name + ' CLEAR · step into the gate' : ARENAS[arenaI].name + ' · Wave ' + (waveI + 1) + '/3 · ' + live + ' left';
  if (w !== lastHud) { ui.wave.textContent = w; lastHud = w; }
  if (boss) ui.bossI.style.width = Math.max(0, boss.hp / boss.max * 100) + '%';
}

// ---------- movement ----------
function jump() {
  if (G.state !== 'play') return;
  if (P.ground || P.coyote > 0) { P.v.y = JUMP; P.ground = false; P.coyote = 0; G.fx.sfx('jump'); if (P.slide) { P.slide = false; const h = Math.hypot(P.v.x, P.v.z); if (h > 12) addStyle('SLIDE HOP', 15, '#3dd6a0'); } return; }
  if (P.wallT > 0 && P.wj < 3) { P.wj++; P.v.y = JUMP * 0.95; P.v.x += P.wallN[0] * 9; P.v.z += P.wallN[1] * 9; P.wallT = 0; G.fx.sfx('jump'); G.fx.burst(P.p.x - P.wallN[0] * 0.4, P.p.y + 0.8, P.p.z - P.wallN[1] * 0.4, 0xdddddd, 6, { speed: 3, size: 0.1 }); addStyle('WALL JUMP', 15, '#9bd0ff'); }
}
function dash() {
  if (G.state !== 'play' || P.stam < 1) return; P.stam -= 1;
  const ix = (kd.has('KeyD') ? 1 : 0) - (kd.has('KeyA') ? 1 : 0) + joy.x, iz = (kd.has('KeyW') ? 1 : 0) - (kd.has('KeyS') ? 1 : 0) - joy.y;
  const f = V3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), r = V3(Math.cos(P.yaw), 0, -Math.sin(P.yaw)); const d = V3().addScaledVector(f, iz).addScaledVector(r, ix); if (d.lengthSq() < 0.01) d.copy(f); d.normalize();
  P.dashDir = d; P.dashT = 0.17; P.sinceDash = 0; G.fx.sfx('dash'); G.fx.buzz(15); P.fovK = 1;
}
function slideStart() {
  if (G.state !== 'play') return;
  if (!P.ground && P.p.y > 1.2 && !P.slam) { P.slam = true; P.v.set(0, -42, 0); G.fx.sfx('dash'); return; }
  if (P.ground && !P.slide) { P.slide = true; const f = V3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)); const h = Math.hypot(P.v.x, P.v.z); const d = h > 2 ? V3(P.v.x, 0, P.v.z).normalize() : f; P.slideDir = d; P.slideSpd = Math.max(17, h); G.fx.sfx('step'); }
}
function movePlayer(dt) {
  const ix = (kd.has('KeyD') ? 1 : 0) - (kd.has('KeyA') ? 1 : 0) + joy.x, iz = (kd.has('KeyW') ? 1 : 0) - (kd.has('KeyS') ? 1 : 0) - joy.y;
  const f = V3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), r = V3(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
  const wish = V3().addScaledVector(f, iz).addScaledVector(r, ix); if (wish.length() > 1) wish.normalize();
  const slideHeld = kd.has('KeyC') || kd.has('ControlLeft') || kd.has('ControlRight') || P.slideHeld;
  if (P.slide && (!slideHeld || !P.ground)) { if (!canStand()) { } else P.slide = false; }
  if (P.dashT > 0) { P.dashT -= dt; P.v.x = P.dashDir.x * 34; P.v.z = P.dashDir.z * 34; P.v.y = 0; if (P.dashT <= 0) { P.v.x *= 0.45; P.v.z *= 0.45; } if (Math.random() < 0.6) G.fx.burst(P.p.x, P.p.y + 0.6, P.p.z, 0xffd23f, 2, { speed: 1, size: 0.08, life: 0.3, up: 0 }); }
  else if (P.slide && P.ground) { P.slideSpd = Math.max(13, P.slideSpd - dt * 4); P.slideDir.lerp(wish.lengthSq() > 0.01 ? wish : P.slideDir, dt * 1.5).normalize(); P.v.x = P.slideDir.x * P.slideSpd; P.v.z = P.slideDir.z * P.slideSpd;
    if (Math.random() < 0.5) G.fx.burst(P.p.x, P.p.y + 0.1, P.p.z, 0xffb347, 1, { speed: 2, size: 0.07, life: 0.25, up: 1 }); }
  else if (P.ground) { const k = Math.min(1, dt * 14); P.v.x += (wish.x * WALK - P.v.x) * k; P.v.z += (wish.z * WALK - P.v.z) * k; }
  else { const before = Math.hypot(P.v.x, P.v.z); P.v.x += wish.x * 26 * dt; P.v.z += wish.z * 26 * dt; const after = Math.hypot(P.v.x, P.v.z), cap = Math.max(WALK, before); if (after > cap) { P.v.x *= cap / after; P.v.z *= cap / after; } }
  if (P.dashT <= 0) P.v.y = Math.max(-45, P.v.y - GRAV * dt);
  const h = P.slide ? 1.0 : 1.8, info = { ground: P.ground, wall: null }; const wasG = P.ground, vy = P.v.y;
  const steps = Math.max(1, Math.ceil(P.v.length() * dt / 0.35)); let gr = false;
  for (let i = 0; i < steps; i++) { if (moveBody(P.p, P.v, HW, h, dt / steps, info)) gr = true; }
  P.ground = gr; if (gr) { P.wj = 0; P.coyote = 0.1; } else P.coyote -= dt;
  if (info.wall && !gr) { P.wallT = 0.2; P.wallN = info.wall; if (P.v.y < -3) P.v.y = -3; } else P.wallT -= dt;
  if (gr && !wasG) { if (P.slam) { P.slam = false; G.fx.sfx('boom'); G.fx.shake(0.8); ring(V3(P.p.x, P.p.y + 0.2, P.p.z), 0xffd23f, 0.5, 7, 0.4); G.fx.burst(P.p.x, P.p.y + 0.2, P.p.z, [0xffd23f, 0xb7b7b7], 16, { speed: 9, size: 0.15, up: 2 });
      for (const e of enemies) if (e.live && e.kind !== 'drone' && Math.hypot(e.p.x - P.p.x, e.p.z - P.p.z) < 6 + e.r) damage(e, 32, 'slam'); }
    else if (vy < -14) { G.fx.sfx('step'); G.fx.shake(0.15); } P.land = Math.min(1, -vy / 30); }
  const HB = world.H - HW; P.p.x = Math.max(-HB, Math.min(HB, P.p.x)); P.p.z = Math.max(-HB, Math.min(HB, P.p.z));
}
function canStand() { return !boxes.some(b => overlaps(P.p.x, P.p.y + 0.01, P.p.z, HW, 1.8, b)); }

// ---------- arenas ----------
function clearActors() {
  enemies.forEach(e => { drop(e.g); if (e.beam) S.remove(e.beam); if (e.wave && e.wave.m) S.remove(e.wave.m); }); enemies.length = 0;
  shots.forEach(s => S.remove(s.g)); shots.length = 0; nades.forEach(n => S.remove(n.g)); nades.length = 0; pickups.forEach(p => S.remove(p.g)); pickups.length = 0;
  fxl.forEach(f => { S.remove(f.m); }); fxl.length = 0; spawnQ = []; boss = null; if (ui.boss) ui.boss.classList.remove('on');
  if (gate) { S.remove(gate); gate = null; }
}
function loadArena(i) {
  if (world) S.remove(world.g);
  arenaI = i; world = K.arena(i); S.add(world.g); boxes = world.boxes; const A = ARENAS[i];
  S.fog.color.set(A.sky); S.fog.near = 26; S.fog.far = 150;
  if (P) { P.p.set(A.start[0], 0, A.start[1]); P.v.set(0, 0, 0); P.yaw = 0; P.pitch = -0.05; }
}
function openGate() {
  phase = 'exit'; exitT = 12; const A = ARENAS[arenaI]; gate = new T.Group(); gate.position.set(A.exit[0], 0, A.exit[1]);
  const gr = K.gear(1.6, 12, K.std(0xffc43d, 0.8, 0.25, 0x553300), 0.4); gr.position.y = 2.4; gate.add(gr); gate.userData.gear = gr;
  const core = K.mesh(new T.CircleGeometry(1.6, 32), new T.MeshBasicMaterial({ color: A.accent, transparent: true, opacity: 0.6, blending: T.AdditiveBlending, side: T.DoubleSide, depthWrite: false }), 0, 2.4, 0, gate);
  const beam = K.mesh(K.cyl(1.2, 1.2, 30, 16), new T.MeshBasicMaterial({ color: A.accent, transparent: true, opacity: 0.22, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }), 0, 15, 0, gate);
  const gl = K.sprite(A.accent, 7, 0.8); gl.position.y = 2.4; gate.add(gl); void core; void beam; S.add(gate);
  ring(V3(A.exit[0], 0.2, A.exit[1]), A.accent, 0.5, 6, 0.8);
}
function nextArena() {
  const bonus = 600 * (arenaI + 1) + Math.max(0, Math.round(P.hp)) * 5; addScore(bonus); G.fx.toast('Arena clear! +' + bonus); G.fx.flash('#ffffff', 0.5); G.fx.sfx('power');
  clearActors(); loadArena(arenaI + 1); waveI = 0; heal(35); P.stam = 3; phase = 'intro'; waveT = 1.6;
}
function winGame() { addScore(5000 + Math.max(0, Math.round(P.hp)) * 20); G.over(score, 'Victory! The Gear Spire is silent'); }

// ---------- main ----------
function resetPlayer() {
  P = { p: V3(), v: V3(), yaw: 0, pitch: 0, hp: 100, ground: true, stam: 3, dashT: 0, dashDir: V3(), sinceDash: 9, slide: false, slideDir: V3(), slideSpd: 0, slideHeld: false, slam: false,
    wallT: 0, wallN: [0, 0], wj: 0, coyote: 0, inv: 0, parryCd: 0, fovK: 0, land: 0, eyeH: EYE, roll: 0 };
}
function updateWorldAnim(dt, t) { if (world) world.anim.forEach(f => f(dt, t)); }
game({
  id: 'gearfury', title: 'Gear Fury', sky: 0x3b1a24, fog: [26, 150], fov: 80, shadows: false, flatSky: true,
  keys: '[WASD] move · [Mouse] / [←] [→] look · [Click] / [J] fire · [K] alt · [1] [2] [3] weapon · [Space] jump · [Shift] dash · [C] slide / slam · [F] parry',
  howto: 'Rogue factory robots took over the forge. Smash them into sparks and bolts across 3 arenas!<br>Chain air kills, dash kills and weapon swaps to climb the <b>STYLE</b> rank D→S — it multiplies your score. Broken robots drop green repair cells.<br><b>Computer:</b> mouse look · WASD · Space jump (also off walls) · Shift dash · C slide (in air: slam) · click/J fire · right-click/K alt · 1-3 weapons · F parry orbs back.<br><b>Phone:</b> left stick moves, drag right side to look, buttons fire / jump / dash.',
  init(g) {
    G = g; T = g.T; S = g.scene; cam = g.camera; cam.rotation.order = 'YXZ'; S.add(cam); G.wantLock = true;
    V = T.Vector3; tmp = new V(); tmp2 = new V(); K = makeKit(G); void ray; void V;
    S.add(new T.AmbientLight(0xffffff, 0.35));
    resetPlayer(); style = { pts: 0 }; score = 0; kills = 0;
    buildUI(); buildViewmodel(); loadArena(0); showHud(false); vm.visible = false;
    // showcase robots for the title screen
    [['scrapper', -2.6, -6.5], ['drone', 0, -8.5], ['turret', 2.8, -7]].forEach(([k, x, z]) => { const r = K.robot(k); r.g.position.set(x, k === 'drone' ? 3 : 0, z); S.add(r.g); showcase.push({ g: r.g, parts: r.parts, k }); });
    G.onPress(k => { if (k === 'act') jump(); else if (k === 'dash') dash(); else if (k === 'use') parry(); });
    window.__gf = {
      kill() { if (!TEST || G.state !== 'play') return false; P.inv = 0; P.dashT = 0; P.hp = 1; hurt(999); return true; },
      toFinal() { if (!TEST || G.state !== 'play') return false; clearActors(); loadArena(2); waveI = 2; startWave(); return true; },
      clearWave() { if (!TEST || G.state !== 'play') return false; spawnQ = []; enemies.forEach(e => { e.spawn = 0; e.live = true; if (e.beam) { S.remove(e.beam); e.beam = null; } damage(e, 99999, 2); }); return true; },
    };
  },
  start() {
    showcase.forEach(s => S.remove(s.g)); showcase = [];
    clearActors(); resetPlayer(); style = { pts: 0 }; score = 0; kills = 0; lastKillW = -1; wi = 0; altCd = [0, 0, 0]; cd = 0; kd.clear(); mouseFire = touchFire = false; joy.x = joy.y = 0;
    loadArena(0); waveI = 0; phase = 'intro'; waveT = 1.2; tPlay = 0; showHud(true); vm.visible = true; swap(0); vmG.forEach((g, i) => { g.visible = i === 0; }); updWeapUI(); ui.feed.innerHTML = ''; G.setScore(0);
  },
  onPause() { kd.clear(); mouseFire = touchFire = false; },
  idle(g, dt, t) {
    updateWorldAnim(dt, t); tickFx(dt);
    if (G.state === 'over') { return; }
    const a = t * 0.12; cam.position.set(Math.sin(a) * 9.5, 4.6 + Math.sin(t * 0.3) * 0.6, -5 + Math.cos(a) * 9.5); cam.rotation.set(0, 0, 0); cam.lookAt(0, 1.6, -7);
    showcase.forEach((s, i) => { s.g.rotation.y = Math.sin(t * 0.8 + i) * 0.6; if (s.k === 'drone') { s.g.position.y = 3 + Math.sin(t * 2) * 0.3; s.parts.rot.forEach(r => { r.rotation.y += dt * 25; }); } if (s.k === 'scrapper') { s.parts.saw0.rotation.x += dt * 10; s.parts.saw1.rotation.x += dt * 10; } if (s.k === 'turret') s.parts.glow.scale.setScalar(0.5 + Math.sin(t * 3) * 0.4 + 0.4); });
  },
  update(g, rdt, t) {
    if (slow > 0) { slow -= rdt; } const dt = slow > 0 ? rdt * 0.12 : rdt; tPlay += dt;
    updateWorldAnim(dt, t); tickFx(dt);
    // keyboard look
    const tl = (kd.has('ArrowLeft') ? 1 : 0) - (kd.has('ArrowRight') ? 1 : 0), tu = (kd.has('ArrowUp') ? 1 : 0) - (kd.has('ArrowDown') ? 1 : 0);
    P.yaw += tl * 2.6 * rdt; P.pitch += tu * 1.6 * rdt; P.pitch = Math.max(-1.45, Math.min(1.45, P.pitch));
    if (!tu && !document.pointerLockElement && !PHONE && tl) P.pitch *= 1 - Math.min(1, rdt * 2);
    // timers
    P.inv -= dt; P.parryCd -= dt; P.sinceDash += dt; multiT -= dt; cd -= dt; for (let i = 0; i < 3; i++) altCd[i] = Math.max(0, altCd[i] - dt);
    P.stam = Math.min(3, P.stam + dt / 1.1); style.pts = Math.max(0, style.pts - (18 + rankOf() * 14) * dt);
    movePlayer(dt);
    // fire
    if ((mouseFire || touchFire || kd.has('KeyJ')) && cd <= 0 && vm.raise < 0.5) { fire(); cd = WEAP[wi].cd; }
    // waves
    if (phase === 'intro') { waveT -= dt; if (waveT <= 0) startWave(); }
    else if (phase === 'fight') {
      waveT -= dt; if (spawnQ.length && waveT <= 0) { const [k, p] = spawnQ.shift(); spawnEnemy(k, p || freeSpot()); waveT = 0.45; }
      for (let i = enemies.length - 1; i >= 0; i--) { const e = enemies[i]; if (e.hp > 0 || e.spawn > 0) updateEnemy(e, dt, t); else if (!e.live) { if (e.wave && e.wave.m) S.remove(e.wave.m); enemies.splice(i, 1); } }
      if (!spawnQ.length && !enemies.length) {
        if (waveI < 2) { waveI++; phase = 'intro'; waveT = 1.8; addScore(150); G.fx.sfx('coin'); }
        else if (arenaI < 2) { openGate(); G.fx.toast(ARENAS[arenaI].name + ' clear! Step into the gate'); }
        else { phase = 'won'; waveT = 1.6; }
      }
    } else if (phase === 'exit') { exitT -= dt; gate.userData.gear.rotation.z += dt * 2; gate.position.y = Math.sin(t * 2) * 0.1; const A = ARENAS[arenaI];
      if (Math.hypot(P.p.x - A.exit[0], P.p.z - A.exit[1]) < 2.2 || exitT <= 0) nextArena(); }
    else if (phase === 'won') { waveT -= dt; if (waveT <= 0) { winGame(); return; } }
    if (G.state !== 'play') return;
    // projectiles
    const pc = V3();
    for (let i = shots.length - 1; i >= 0; i--) { const s = shots[i]; s.life -= dt; s.p.addScaledVector(s.v, dt); s.g.position.copy(s.p); s.sp.material.opacity = 0.7 + Math.sin(t * 30 + i) * 0.3; let dead = s.life <= 0 || inSolid(s.p);
      if (!dead && s.owner === 'enemy') { pc.set(P.p.x, Math.max(P.p.y + 0.4, Math.min(P.p.y + (P.slide ? 0.8 : 1.5), s.p.y)), P.p.z); if (pc.distanceTo(s.p) < s.r + HW + 0.1) { hurt(s.dmg, s.p); dead = true; } }
      else if (!dead) { for (const e of enemies) { if (e.live && ecenter(e, pc).distanceTo(s.p) < e.r + s.r + 0.2) { damage(e, s.dmg, 'parry'); dead = true; break; } } }
      if (dead) { G.fx.burst(s.p.x, s.p.y, s.p.z, [s.color, 0xffffff], 5, { speed: 3, size: 0.1, life: 0.3 }); S.remove(s.g); s.sp.material.dispose(); shots.splice(i, 1); } }
    for (let i = nades.length - 1; i >= 0; i--) { const n = nades[i]; n.life -= dt; n.v.y -= 22 * dt; n.p.addScaledVector(n.v, dt); n.g.position.copy(n.p); n.gr.rotation.x += dt * 12; n.gr.rotation.y += dt * 7;
      let boom = n.life <= 0 || inSolid(n.p); if (!boom) for (const e of enemies) if (e.live && ecenter(e, pc).distanceTo(n.p) < e.r + 0.4) { boom = true; break; }
      if (boom) { explode(n.p.clone(), 5.5, 60); S.remove(n.g); nades.splice(i, 1); } }
    // pickups
    for (let i = pickups.length - 1; i >= 0; i--) { const k = pickups[i]; k.t += dt; const d = V3(P.p.x - k.p.x, P.p.y + 0.9 - k.p.y, P.p.z - k.p.z), L = d.length();
      if (L < 5.5 && k.t > 0.4) { k.v.lerp(d.normalize().multiplyScalar(16), Math.min(1, dt * 6)); } else { k.v.y -= 18 * dt; k.v.x *= 0.98; k.v.z *= 0.98; }
      k.p.addScaledVector(k.v, dt); let fy = 0.45; for (const b of boxes) if (k.p.x > b[0] && k.p.x < b[3] && k.p.z > b[2] && k.p.z < b[5] && b[4] < k.p.y + 0.5 && b[4] > fy - 0.45) fy = b[4] + 0.45; if (k.p.y < fy && k.v.y < 0) { k.p.y = fy; k.v.y = Math.abs(k.v.y) * 0.3; k.v.x *= 0.7; k.v.z *= 0.7; }
      k.g.position.set(k.p.x, k.p.y + Math.sin(k.t * 4) * 0.12, k.p.z); k.g.rotation.y += dt * 3;
      if (L < 1.3) { const h = heal(15); G.fx.sfx('coin'); G.fx.pop(h > 0 ? '+' + h + ' HULL' : '+50', k.p.x, k.p.y + 0.5, k.p.z, '#3dff8a'); G.fx.burst(k.p.x, k.p.y, k.p.z, 0x3dff8a, 8, { speed: 4, size: 0.1 }); if (h <= 0) addScore(50); S.remove(k.g); pickups.splice(i, 1); }
      else if (k.t > 14) { S.remove(k.g); pickups.splice(i, 1); } }
    // camera
    const targetEye = P.slide ? 0.85 : EYE; P.eyeH += (targetEye - P.eyeH) * Math.min(1, dt * 14); P.land *= Math.pow(0.002, dt);
    const hs = Math.hypot(P.v.x, P.v.z), bob = P.ground && !P.slide ? Math.sin(tPlay * hs * 1.1) * Math.min(1, hs / WALK) : 0;
    cam.position.set(P.p.x, P.p.y + P.eyeH + bob * 0.06 - P.land * 0.25, P.p.z);
    const side = (P.v.x * Math.cos(P.yaw) - P.v.z * Math.sin(P.yaw)); P.roll += ((P.wallT > 0 ? -P.wallN[0] * Math.cos(P.yaw) * 0.08 : 0) - side * 0.004 - P.roll) * Math.min(1, dt * 8);
    cam.rotation.set(P.pitch, P.yaw, P.roll);
    P.fovK *= Math.pow(0.02, dt); const fv = 80 + P.fovK * 12 + (P.slide ? 6 : 0) + Math.min(8, Math.max(0, hs - 12) * 0.5); if (Math.abs(cam.fov - fv) > 0.05) { cam.fov += (fv - cam.fov) * Math.min(1, dt * 10); cam.updateProjectionMatrix(); }
    // viewmodel
    vm.kick *= Math.pow(0.0005, dt); vm.raise = Math.max(0, vm.raise - dt * 5);
    vm.position.set(0.32 + Math.cos(tPlay * hs * 0.55) * 0.012 * Math.min(1, hs / WALK), -0.31 + bob * 0.014 - vm.raise * 0.3 - P.land * 0.04, -0.58 + vm.kick * 0.09);
    vm.rotation.set(vm.kick * 0.22, P.slide ? 0.15 : 0, P.slide ? 0.25 : 0);
    const cur = vmG[wi]; if (cur.userData.spin) cur.userData.spin.rotation.y += dt * (cd > 0 ? 18 : 2); if (cur.userData.cells) cur.userData.cells.forEach((c, i) => { c.visible = cd <= 0 || i < 3 * (1 - cd / WEAP[2].cd); });
    if (vm.flashT > 0) { vm.flashT -= rdt; if (vm.flashT <= 0) vm.flash.material.opacity = 0; }
    if (fist.t > 0) { fist.t -= rdt; fist.visible = true; const k = Math.sin((1 - fist.t / 0.22) * Math.PI); fist.position.set(-0.22, -0.3, -0.5 - k * 0.45); } else fist.visible = false;
    updHud();
    window.__dbg = { hp: Math.round(P.hp), arena: arenaI, wave: waveI, phase, enemies: enemies.length, queued: spawnQ.length, rank: RANKS[rankOf()][0], style: Math.round(style.pts), score, kills, weapon: WEAP[wi].name, x: +P.p.x.toFixed(1), z: +P.p.z.toFixed(1), y: +P.p.y.toFixed(1), yaw: +P.yaw.toFixed(2) };
  },
});
