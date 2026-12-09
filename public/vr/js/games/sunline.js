// Sunline Drive — VoxelRush masterpiece: ultra-detailed open-road coastal driving.
// Modules: sunline-world (island/road/props), sunline-env (sky/time/weather), sunline-car (models/physics), sunline-audio, sunline-ui.
import { T } from '../three-hq-load.js?v=1';
import { makeRoad, makeTerrainFn, buildWorld, makeGate, glowPoints, ZONES, LIGHTHOUSE } from './sunline-world.js?v=2';
import { makeEnv, TIMES } from './sunline-env.js?v=1';
import { buildCar, buildTraffic, makeMaterials, makePhys, stepPhys, constrain, autopilot, SPECS } from './sunline-car.js?v=1';
import { makeAudio, STATIONS } from './sunline-audio.js?v=1';
import { buildUI, PAINTS, RIMS } from './sunline-ui.js?v=2';
import { clamp, lerp, sstep, n2, glowTexture as _gt } from './sunline-tex.js?v=1';
import * as X from './sunline-tex.js?v=1';

const ID = 'sunline', SAVE_KEY = 'voxelrush_sunline_save', BEST_KEY = 'voxelrush_best_sunline';
const COARSE = matchMedia('(pointer: coarse)').matches;
const save = Object.assign({ v: 1, model: 'gt', paint: 0, rim: 0, cam: 0, gfx: 'auto', vol: 0.8, music: 0.5, units: 'mph', steer: 1, shake: 1, time: 'Sunset', weather: 'clear', traffic: 1, station: 0, best: {}, splits: {}, medals: {}, unlocked: 1, odo: 0 }, (() => { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch (e) { return {}; } })());
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { } };
const SOFT = (() => { try { const g = document.createElement('canvas').getContext('webgl2'), e = g && g.getExtension('WEBGL_debug_renderer_info'); return !!(e && /swiftshader|llvmpipe|software/i.test(g.getParameter(e.UNMASKED_RENDERER_WEBGL))); } catch (x) { return false; } })();
const QG = new URLSearchParams(location.search).get('gfx'), GFX = QG || (save.gfx === 'auto' && SOFT ? 'low' : save.gfx);
const TIER = GFX === 'low' ? 0 : GFX === 'medium' ? 1 : GFX === 'high' ? 2 : (COARSE ? 1 : 2);
window.__vr = { state: 'load', frames: 0 };
const dbg = window.__dbg = { tier: TIER };
import('../social.js?v=1').then(m => m.presence && m.presence(ID)).catch(() => { });

const PROF = /prof/.test(location.search), PF = m => PROF && console.log('[prof]', m, Math.round(performance.now()));
if (PROF) { const ce = console.error.bind(console); let n = 0; console.error = (...a) => { if (n++ < 2) ce(String(a[0]).slice(0, 60), new Error().stack.split('\n').slice(2, 7).join(' <- ')); }; }
const UI = buildUI(save, COARSE);
const setState = s => { window.__vr.state = s; UI.state(s); };
// ---------------- renderer ----------------
const renderer = new T.WebGLRenderer({ antialias: TIER < 2, powerPreference: 'high-performance', preserveDrawingBuffer: false });
const PR = Math.min(devicePixelRatio || 1, TIER === 2 ? 2 : TIER === 1 ? 1.5 : 1);
renderer.setPixelRatio(PR); renderer.toneMapping = T.ACESFilmicToneMapping; renderer.outputColorSpace = T.SRGBColorSpace;
if (TIER >= 1) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; }
renderer.info.autoReset = false;
UI.stage.appendChild(renderer.domElement);
const scene = new T.Scene(), camera = new T.PerspectiveCamera(60, 1, 0.2, 7500);
scene.add(camera);
let composer = null, bloom = null, bokeh = null;
if (TIER >= 2) {
  const rt = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: 0 });
  composer = new T.EffectComposer(renderer, rt); composer.addPass(new T.RenderPass(scene, camera));
  bloom = new T.UnrealBloomPass(new T.Vector2(256, 256), 0.35, 0.55, 0.92); composer.addPass(bloom);
  bokeh = new T.BokehPass(scene, camera, { focus: 8, aperture: 0.0025, maxblur: 0.008 }); bokeh.enabled = false; composer.addPass(bokeh);
  composer.addPass(new T.OutputPass()); try { composer.addPass(new T.SMAAPass(innerWidth * PR, innerHeight * PR)); } catch (e) { }
}
const fit = () => { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (composer) { composer.setPixelRatio(PR); composer.setSize(w, h); bloom.resolution.set(w / 2, h / 2); } UI.resize(); };
addEventListener('resize', fit);

// ---------------- world ----------------
const R = makeRoad(), H = makeTerrainFn(R);
const env = makeEnv(scene, renderer, TIER);
const W = await buildWorld(scene, R, H, TIER, (p, m) => UI.loading(p, m));
PF('world done');
const NAMES = { villageA: 'Porto Lumen', bridge: 'Gull Viaduct', tunnel: 'Saltrock Tunnel', villageB: 'Vela Marina', beachA: 'Amber Beach', beachB: 'Coral Strand' };
// routes for Checkpoint Run (fractions of the loop)
const ROUTES = [
  { name: 'Coast Sprint', desc: 'Porto Lumen, Amber Beach and the Gull Viaduct', s0: 0.015, len: 0.29, cps: 5 },
  { name: 'Tunnel Run', desc: 'Saltrock Tunnel, the switchbacks and Vela Marina', s0: 0.40, len: 0.36, cps: 6 },
  { name: 'Grand Island Loop', desc: 'The whole island, lighthouse and all', s0: 0.015, len: 1.0, cps: 10 },
].map(r => ({ ...r, S0: r.s0 * R.L, LEN: r.len * R.L, gold: Math.round(r.len * R.L / 36), silver: Math.round(r.len * R.L / 31), bronze: Math.round(r.len * R.L / 25) }));

// ---------------- player car ----------------
const MAT = makeMaterials(TIER);
let car = null;
const glowTex = X.glowTexture();
function makePlayerCar() {
  if (car) { scene.remove(car.root); }
  car = buildCar(save.model, MAT, true); scene.add(car.root);
  applyPaint();
  // light glows (heads + tails) and headlight beams
  const gp = []; for (const p of car.headLights) gp.push(p.x, p.y, p.z + 0.05); for (const p of car.tailPos) gp.push(p.x, p.y, p.z - 0.05);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(gp, 3)); g.setAttribute('color', new T.Float32BufferAttribute([1, 0.97, 0.9, 1, 0.97, 0.9, 1, 0.1, 0.06, 1, 0.1, 0.06], 3));
  car.glow = new T.Points(g, new T.PointsMaterial({ size: 1.6, map: glowTex, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 })); car.glow.frustumCulled = false; car.body.add(car.glow);
  car.spots = [];
  const n = TIER >= 2 ? 2 : 1;
  for (let k = 0; k < n; k++) { const sp = new T.SpotLight(0xfff3e0, 0, 140, 0.46, 0.55, 1.25), x = n === 1 ? 0 : (k ? -0.55 : 0.55); sp.position.set(x, 0.68, 2.1); sp.target.position.set(x * 3, -1.5, 30); car.root.add(sp, sp.target); car.spots.push(sp); }
  // tail light glow on the road (brake), cheap
  car.tailPool = new T.Mesh(new T.PlaneGeometry(2.6, 3.4).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: glowTex, color: 0xff2020, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
  car.tailPool.position.set(0, 0.03, -3.4); car.root.add(car.tailPool);
}
function applyPaint() { const p = PAINTS[save.paint] || PAINTS[0]; MAT.paint.color.set(p.c); MAT.paint.metalness = p.m; MAT.paint.roughness = p.r; const rm = RIMS[save.rim] || RIMS[0]; MAT.rim.color.set(rm.c); MAT.rim.roughness = rm.r; MAT.rim.metalness = rm.m; }
makePlayerCar();
const P = makePhys();
P.onShift = up => audio.shift(up);

// ---------------- traffic ----------------
const TRAFFIC_COLORS = [0xdedede, 0x2b4c7e, 0x9a1c1c, 0x1e1e22, 0xc9b98f, 0x4f7a5a, 0x6e7178, 0xe2d24a, 0x2f8fb3, 0xf2f2ee];
const tkinds = ['sedan', 'hatch', 'van', 'sedan', 'hatch', 'sedan'];
const maxTraffic = TIER >= 2 ? 12 : TIER === 1 ? 8 : 5;
const traffic = [];
for (let i = 0; i < maxTraffic; i++) { const g = buildTraffic(tkinds[i % tkinds.length], TRAFFIC_COLORS[(i * 3) % TRAFFIC_COLORS.length], MAT); g.visible = false; scene.add(g); traffic.push({ g, s: 0, lane: 1, v: 20, vt: 20, on: false, len: g.userData.spec.top[0][0] - g.userData.spec.top[g.userData.spec.top.length - 1][0] }); }
const tglowG = new T.BufferGeometry(); tglowG.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(maxTraffic * 12), 3));
const tcol = []; for (let i = 0; i < maxTraffic; i++) tcol.push(1, 0.95, 0.85, 1, 0.95, 0.85, 1, 0.08, 0.05, 1, 0.08, 0.05); tglowG.setAttribute('color', new T.Float32BufferAttribute(tcol, 3));
const tglow = new T.Points(tglowG, new T.PointsMaterial({ size: 1.4, map: glowTex, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 })); tglow.frustumCulled = false; scene.add(tglow);
const trafficCount = () => save.traffic === 0 ? 0 : save.traffic === 2 ? maxTraffic : Math.ceil(maxTraffic / 2);
function spawnTraffic(t, near) {
  const ahead = Math.random() < 0.6; t.lane = Math.random() < 0.5 ? 1 : -1;
  const d = near ? (60 + Math.random() * 480) * (ahead ? 1 : -1) : (420 + Math.random() * 200) * (ahead ? 1 : -1);
  t.s = ((P.s + d) % R.L + R.L) % R.L; t.vt = t.lane > 0 ? 17 + Math.random() * 6 : 18 + Math.random() * 6; t.v = t.vt; t.on = true; t.g.visible = true;
  t.g.userData.paint.color.setHex(TRAFFIC_COLORS[(Math.random() * TRAFFIC_COLORS.length) | 0]);
}
const wrapD = d => { d %= R.L; if (d > R.L / 2) d -= R.L; if (d < -R.L / 2) d += R.L; return d; };
const qT = {}, M4 = new T.Matrix4(), VX = new T.Vector3(), VY = new T.Vector3(), VZ = new T.Vector3();
function orient(obj, q, yaw, lat) { // place on banked road surface, heading yaw
  VY.set(q.ux, q.uy, q.uz); VZ.set(Math.sin(yaw), 0, Math.cos(yaw)); VZ.addScaledVector(VY, -VZ.dot(VY)).normalize(); VX.crossVectors(VY, VZ);
  M4.makeBasis(VX, VY, VZ); obj.quaternion.setFromRotationMatrix(M4); obj.position.set(q.x + q.rfx * lat, R.surfY(q, lat), q.z + q.rfz * lat);
}
function updateTraffic(dt) {
  const want = trafficCount(); let on = 0;
  for (const t of traffic) { if (t.on) on++; }
  for (const t of traffic) { if (!t.on && on < want) { spawnTraffic(t, true); on++; } else if (t.on && on > want) { t.on = false; t.g.visible = false; on--; } }
  const gp = tglowG.attributes.position.array; let gi = 0;
  for (const t of traffic) {
    if (!t.on) { for (let k = 0; k < 12; k++) gp[gi++] = 0; continue; }
    const dir = t.lane; let vt = t.vt;
    for (const o of traffic) if (o !== t && o.on && o.lane === t.lane) { const gap = wrapD(o.s - t.s) * dir; if (gap > 0 && gap < 32) vt = Math.min(vt, o.v - (gap < 14 ? 4 : 0)); }
    const pg = wrapD(P.s - t.s) * dir; if (pg > 0 && pg < 30 && Math.abs(P.lat - 2.3 * t.lane) < 2.4) vt = Math.min(vt, Math.max(0, P.vx * dir) - (pg < 12 ? 5 : 0));
    t.v += clamp(vt - t.v, -7 * dt, 2.5 * dt); t.v = Math.max(0, t.v); t.s = ((t.s + t.v * dir * dt) % R.L + R.L) % R.L;
    const rel = wrapD(t.s - P.s); if (Math.abs(rel) > 700) { spawnTraffic(t, false); }
    R.at(t.s, qT); const lat = 2.3 * t.lane; orient(t.g, qT, Math.atan2(qT.fx, qT.fz) + (dir < 0 ? Math.PI : 0), lat);
    // collision with player (road-space boxes)
    const ds = wrapD(P.s - t.s), dl = P.lat - lat;
    if (Math.abs(ds) < (t.len / 2 + 2.25) * 0.95 && Math.abs(dl) < 1.85 && mode !== 'title') {
      const px = Math.abs(ds) / (t.len / 2 + 2.25), py = Math.abs(dl) / 1.85;
      const pq = R.at(P.s); const vAlong = P.vx * Math.cos(P.psi - Math.atan2(pq.fx, pq.fz));
      if (py > px) { const push = (1.85 - Math.abs(dl)) * Math.sign(dl || 1); P.x += pq.rfx * push; P.z += pq.rfz * push; P.vy *= -0.3; hit(Math.abs(P.vy) + 3); }
      else { const push = ((t.len / 2 + 2.25) * 0.95 - Math.abs(ds)) * Math.sign(ds || 1); P.x += pq.fx * push; P.z += pq.fz * push; const rv = vAlong - t.v * dir; if (rv * Math.sign(ds) < 0) { hit(Math.abs(rv)); P.vx = lerp(P.vx, t.v * dir * Math.sign(Math.cos(P.psi - Math.atan2(pq.fx, pq.fz))), 0.7); t.v = Math.max(0, t.v - 4); } }
    }
    // light glows
    const lights = [[0.56, 0.66, t.len / 2 - 0.1], [-0.56, 0.66, t.len / 2 - 0.1], [0.62, 0.85, -t.len / 2 + 0.05], [-0.62, 0.85, -t.len / 2 + 0.05]];
    for (const [x, y, z] of lights) { VX.set(x, y, z).applyQuaternion(t.g.quaternion).add(t.g.position); gp[gi++] = VX.x; gp[gi++] = VX.y; gp[gi++] = VX.z; }
  }
  tglowG.attributes.position.needsUpdate = true;
}

// ---------------- particles: tyre smoke / spray / sparks, skid marks ----------------
function particles(n, size, color, additive) {
  const g = new T.BufferGeometry(), pos = new Float32Array(n * 3), col = new Float32Array(n * 4); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 4));
  const m = new T.PointsMaterial({ size, map: glowTex, vertexColors: true, transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending });
  const p = new T.Points(g, m); p.frustumCulled = false; scene.add(p);
  const S = { p, n, v: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n), i: 0, c: new T.Color(color) };
  S.emit = (x, y, z, vx, vy, vz, life, c) => { const i = S.i++ % n; pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; S.v[i * 3] = vx; S.v[i * 3 + 1] = vy; S.v[i * 3 + 2] = vz; S.life[i] = S.max[i] = life; const cc = c || S.c; col[i * 4] = cc.r; col[i * 4 + 1] = cc.g; col[i * 4 + 2] = cc.b; };
  S.update = (dt, grav, drag) => { for (let i = 0; i < n; i++) { if (S.life[i] <= 0) { col[i * 4 + 3] = 0; continue; } S.life[i] -= dt; const k = S.life[i] / S.max[i];
    S.v[i * 3 + 1] -= grav * dt; for (let a = 0; a < 3; a++) { S.v[i * 3 + a] *= 1 - drag * dt; pos[i * 3 + a] += S.v[i * 3 + a] * dt; } col[i * 4 + 3] = additive ? k : Math.sin(k * Math.PI) * 0.42; }
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; };
  return S;
}
const smoke = particles(TIER >= 1 ? 160 : 70, 3.2, 0xd8d8d8, false), sparks = particles(80, 0.35, 0xffb040, true);
const SKN = 700, skid = new T.InstancedMesh(new T.PlaneGeometry(0.24, 0.5).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6 }), SKN);
skid.count = 0; skid.frustumCulled = false; scene.add(skid); let skidI = 0, skidLast = null;

// ---------------- lamp light pool (nearest lamps become real lights) ----------------
const NL = TIER >= 2 ? 4 : TIER === 1 ? 2 : 0, lampLights = [];
for (let i = 0; i < NL; i++) { const l = new T.PointLight(0xffc27a, 0, 34, 1.6); scene.add(l); lampLights.push(l); }
function updateLampLights() {
  if (!NL) return; const cx = P.x, cz = P.z, cand = [];
  if (env.night > 0.05) for (const l of W.lamps) { const d = (l[0] - cx) ** 2 + (l[2] - cz) ** 2; if (d < 9000) cand.push([d, l, 0]); }
  for (const l of W.tunnelLamps) { const d = (l[0] - cx) ** 2 + (l[2] - cz) ** 2; if (d < 9000) cand.push([d, l, 1]); }
  cand.sort((a, b) => a[0] - b[0]);
  lampLights.forEach((L, i) => { const c = cand[i]; if (!c) { L.intensity = 0; return; } L.position.set(c[1][0], c[1][1] - 0.3, c[1][2]); L.color.setHex(c[2] ? 0xffcf8a : 0xffbd72); L.intensity = c[2] ? 14 : 22 * env.night; });
}

// ---------------- audio ----------------
const audio = makeAudio(); audio.vol = save.vol; audio.music = save.music; audio.station = save.station; audio.radioOn = save.station >= 0;
const wake = () => audio.init();
addEventListener('pointerdown', wake); addEventListener('keydown', wake); addEventListener('touchstart', wake, { passive: true });

// ---------------- state ----------------
let mode = 'title', run = null, gates = [], camMode = save.cam | 0, lightsOn = false, lightsAuto = true, simT = 0, introT = 0, shotT = 0, shot = 0, shake = 0, lastZone = '', drift = { pts: 0, t: 0, show: 0 }, photo = null, auto = false;
const inp = { steer: 0, gas: 0, brake: 0, hb: 0 }, keys = {};
env.setTime(TIMES[save.time] ?? TIMES.Sunset); env.cycle = save.time === 'Cycle'; env.setWeather(save.weather);
function place(s, lat = 2.3, speed = 0) { const q = R.at(s); P.x = q.x + q.rfx * lat; P.z = q.z + q.rfz * lat; P.psi = Math.atan2(q.fx, q.fz); P.vx = speed; P.vy = 0; P.w = 0; P.steer = 0; P.gear = 1; P.rev = false; P.hint = q.i; P.s = s; P.lat = lat; P.roll = P.pitch = P.rollV = P.pitchV = 0; P.ax = 0; skidLast = null; }
function hit(v) { if (v < 1.2) return; audio.impact(v); shake = Math.min(1.4, shake + v * 0.06); if (navigator.vibrate) try { navigator.vibrate(Math.min(60, v * 5)); } catch (e) { } }
function clearGates() { for (const g of gates) scene.remove(g); gates = []; }
function showTitle() { mode = 'title'; run = null; clearGates(); place(0.05 * R.L, 2.3, 22); for (const t of traffic) t.on = false; setState('menu'); UI.title(); shotT = 0; }
function startFree() { mode = 'free'; run = null; clearGates(); place(0.02 * R.L, 2.3, 0); for (const t of traffic) t.on = false; introT = 0; setState('play'); UI.hud('free'); UI.toast('Free Roam — enjoy the drive'); }
function startRun(k) {
  const r = ROUTES[k]; if (!r) return; mode = 'run'; clearGates(); for (const t of traffic) t.on = false;
  run = { k, r, t: 0, count: 3.2, cp: 0, prog: 0, lastS: r.S0 - 10, splits: [], done: false, cps: [] };
  for (let i = 1; i <= r.cps; i++) run.cps.push(r.LEN * i / r.cps);
  const g0 = makeGate(R, r.S0, 'START', ['#ff7a1a', '#ffb347']); scene.add(g0); gates.push(g0);
  run.cps.forEach((d, i) => { const g = makeGate(R, r.S0 + d - (i === run.cps.length - 1 && r.len >= 1 ? 2 : 0), i === run.cps.length - 1 ? 'FINISH' : 'CHECKPOINT ' + (i + 1), i === run.cps.length - 1 ? ['#1fbf75', '#9be15d'] : ['#2b8cff', '#21d4c4']); g.visible = i === 0 || i === run.cps.length - 1; scene.add(g); gates.push(g); });
  place(r.S0 - 9, 2.3, 0); introT = 0; setState('play'); UI.hud('run', r); audio.beep(false);
}
function finishRun() {
  const r = run.r, t = run.t, k = run.k, prev = save.best[k]; const nb = !prev || t < prev; if (nb) { save.best[k] = +t.toFixed(3); save.splits[k] = run.splits.map(x => +x.toFixed(3)); }
  const medal = t <= r.gold ? 'gold' : t <= r.silver ? 'silver' : t <= r.bronze ? 'bronze' : '';
  const order = { gold: 3, silver: 2, bronze: 1, '': 0 }; if (order[medal] > order[save.medals[k] || '']) save.medals[k] = medal;
  if (k === 0 && nb) { try { localStorage.setItem(BEST_KEY, String(+t.toFixed(3))); } catch (e) { } }
  if (save.unlocked < k + 2) save.unlocked = Math.min(3, k + 2);
  persist(); run.done = true; mode = 'results'; setState('over'); audio.chime(true);
  UI.results({ route: r, k, time: t, best: save.best[k], newBest: nb, medal, splits: run.splits, prevSplits: prev ? (save.splits[k] || []) : [], next: k < 2 && save.unlocked > k + 1 });
}
function pause() { if (window.__vr.state !== 'play') return; setState('pause'); UI.pause(mode); audio.horn(false); }
function resume() { if (window.__vr.state !== 'pause' && window.__vr.state !== 'photo') return; if (photo) exitPhoto(); setState('play'); UI.hud(mode === 'run' ? 'run' : 'free', run && run.r); }
function restart() { if (mode === 'run' && run) startRun(run.k); else if (mode === 'free') { const q = R.at(P.s); place(P.s, 2.3, 0); setState('play'); UI.hud('free'); } }
function enterPhoto() { if (mode === 'title') return; const prevState = window.__vr.state; photo = { yaw: P.psi + 2.4, pitch: 0.18, dist: 7.5, prev: prevState, exp: 0, dof: TIER >= 2, hide: false }; setState('photo'); UI.photo(true, photo); if (bokeh) bokeh.enabled = photo.dof; }
function exitPhoto() { photo = null; UI.photo(false); if (bokeh) bokeh.enabled = false; }
function snap() { audio.shutter(); UI.flash(); requestAnimationFrame(() => { render(); try { const a = document.createElement('a'); a.download = 'sunline-drive-' + Date.now() + '.png'; a.href = renderer.domElement.toDataURL('image/png'); a.click(); } catch (e) { UI.toast('Could not save the photo'); } }); }

UI.on({
  free: startFree, run: startRun, title: showTitle, resume, restart, pause, photo: enterPhoto, exitPhoto: () => { exitPhoto(); setState('pause'); UI.pause(mode); }, snap,
  setTime: name => { save.time = name; env.cycle = name === 'Cycle'; if (TIMES[name] != null) env.setTime(TIMES[name]); persist(); },
  setWeather: w => { save.weather = w; env.setWeather(w); persist(); },
  setTraffic: n => { save.traffic = n; persist(); },
  setPaint: i => { save.paint = i; applyPaint(); persist(); }, setRim: i => { save.rim = i; applyPaint(); persist(); },
  setModel: k => { save.model = k; persist(); makePlayerCar(); },
  setVol: v => { save.vol = v; audio.setVol(v); persist(); }, setMusic: v => { save.music = v; audio.setMusic(v); persist(); },
  setUnits: u => { save.units = u; persist(); }, setSteer: v => { save.steer = v; persist(); }, setShake: v => { save.shake = v; persist(); },
  setGfx: g => { save.gfx = g; persist(); location.reload(); },
  station: () => nextStation(), cam: () => nextCam(), lights: () => toggleLights(), horn: on => audio.horn(on),
  photoTime: h => { env.cycle = false; env.setTime(h); }, photoExp: e => { if (photo) photo.exp = e; }, photoDof: on => { if (photo) { photo.dof = on; if (bokeh) bokeh.enabled = on; } }, photoHide: on => { if (photo) photo.hide = on; },
  input: (k, v) => { inp[k] = v; touchIn[k] = v; }, getRoutes: () => ROUTES, getSave: () => save,
});
const touchIn = { steer: 0, gas: 0, brake: 0, hb: 0 };
const CAMS = ['Chase cam', 'Far chase', 'Hood cam', 'Bumper cam'];
function nextCam() { camMode = (camMode + 1) % 4; save.cam = camMode; persist(); UI.toast(CAMS[camMode]); audio.click(); }
function toggleLights() { lightsOn = !lightsOn; lightsAuto = false; UI.toast(lightsOn ? 'Headlights on' : 'Headlights off'); audio.click(); }
function nextStation() { const n = audio.station >= STATIONS.length - 1 ? -1 : audio.station + 1; audio.tune(n); save.station = n; persist(); UI.toast(n < 0 ? 'Radio off' : STATIONS[n].name + ' · ' + STATIONS[n].tag, 'radio'); }

// ---------------- keyboard ----------------
addEventListener('keydown', e => {
  if (e.repeat && !['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)) { if (window.__vr.state === 'play') e.preventDefault(); }
  const st = window.__vr.state;
  if (UI.menuKey(e)) return; // menus handle their own keys
  keys[e.code] = true;
  if (st === 'photo') { if (e.code === 'Escape' || e.code === 'KeyP') { exitPhoto(); setState('play'); UI.hud(mode === 'run' ? 'run' : 'free', run && run.r); } else if (e.code === 'Enter' || e.code === 'KeyK') snap(); else if (e.code === 'KeyH') { photo.hide = !photo.hide; UI.photo(true, photo); } e.preventDefault(); return; }
  if (st === 'play') {
    if (e.code === 'Escape') { pause(); e.preventDefault(); return; }
    if (e.repeat) return;
    if (e.code === 'KeyC') nextCam(); else if (e.code === 'KeyL') toggleLights(); else if (e.code === 'KeyT') nextStation();
    else if (e.code === 'KeyH') audio.horn(true); else if (e.code === 'KeyP') enterPhoto(); else if (e.code === 'KeyR') { restart(); UI.toast(mode === 'run' ? 'Run restarted' : 'Back on the road'); }
    else if (e.code === 'KeyM') { audio.muted = !audio.muted; UI.toast(audio.muted ? 'Muted' : 'Sound on'); }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  } else if (st === 'pause' && e.code === 'Escape') { resume(); e.preventDefault(); }
});
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyH') audio.horn(false); });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
let kSteer = 0;
function readInput(dt) {
  const L = keys.ArrowLeft || keys.KeyA, Rk = keys.ArrowRight || keys.KeyD, tgt = (Rk ? 1 : 0) - (L ? 1 : 0);
  kSteer += clamp(tgt - kSteer, -dt * (tgt ? 4.2 : 7), dt * (tgt ? 4.2 : 7));
  inp.steer = clamp((Math.abs(touchIn.steer) > 0.01 ? touchIn.steer : kSteer) * save.steer, -1, 1);
  inp.gas = Math.max(keys.ArrowUp || keys.KeyW ? 1 : 0, touchIn.gas); inp.brake = Math.max(keys.ArrowDown || keys.KeyS ? 1 : 0, touchIn.brake); inp.hb = keys.Space || touchIn.hb ? 1 : 0;
}

// ---------------- camera rig ----------------
const camPos = new T.Vector3(), camLook = new T.Vector3(), tmp = new T.Vector3(), tmp2 = new T.Vector3(), carQ = {};
let fovNow = 60, camInit = false;
function carLocal(x, y, z, out) { return out.set(x, y, z).applyQuaternion(car.root.quaternion).add(car.root.position); }
function updateCamera(dt) {
  const cp = car.root.position, speed = Math.abs(P.vx), f = tmp.set(Math.sin(P.psi), 0, Math.cos(P.psi));
  let pos = tmp2, look = new T.Vector3(), fov = 60, smooth = 7;
  if (photo) {
    photo.yaw += (keys.ArrowLeft || keys.KeyA ? 1 : 0) * dt * 1.2 - (keys.ArrowRight || keys.KeyD ? 1 : 0) * dt * 1.2; photo.pitch = clamp(photo.pitch + ((keys.ArrowUp || keys.KeyW ? 1 : 0) - (keys.ArrowDown || keys.KeyS ? 1 : 0)) * dt * 0.8, -0.05, 1.3);
    const d = photo.dist; pos.set(cp.x + Math.sin(photo.yaw) * Math.cos(photo.pitch) * d, cp.y + 0.6 + Math.sin(photo.pitch) * d, cp.z + Math.cos(photo.yaw) * Math.cos(photo.pitch) * d);
    const gy = H(pos.x, pos.z, 2) + 0.4; if (pos.y < gy) pos.y = gy; look.copy(cp).y += 0.7; camPos.copy(pos); camLook.copy(look); fov = 45;
    if (bokeh) bokeh.uniforms.focus.value = camPos.distanceTo(look);
  } else if (mode === 'title') {
    shotT += dt; if (shotT > 7.5) { shotT = 0; shot = (shot + 1) % 5; }
    const sp = [[-3.2, 0.75, 6.2], [5.6, 1.1, 0.8], [-12, 13, -24], null, [0.0, 1.6, -7.5]][shot];
    if (sp) { carLocal(sp[0], sp[1], sp[2] + (shot === 1 ? -shotT * 0.25 : 0), pos); look.copy(cp).y += 0.8; if (shot === 2) look.addScaledVector(f, 25); }
    else { if (shotT < dt * 1.5 || !shot3) { const q = R.at(P.s + 70); shot3 = new T.Vector3(q.x - q.rfx * 7.5, R.surfY(q, -6) + 1.2, q.z - q.rfz * 7.5); } pos.copy(shot3); look.copy(cp).y += 0.6; }
    camPos.copy(pos); camLook.copy(look); fov = shot === 2 ? 50 : 42;
    if (shot === 4) fov = 55;
  } else {
    const vdir = new T.Vector3(Math.sin(P.psi), 0, Math.cos(P.psi)), vel = new T.Vector3(-Math.cos(P.psi) * P.vy + Math.sin(P.psi) * P.vx, 0, Math.sin(P.psi) * P.vy + Math.cos(P.psi) * P.vx);
    if (speed > 4 && P.vx > 0) vdir.lerp(vel.normalize(), 0.45).normalize();
    if (camMode <= 1) {
      const dist = camMode ? 9.5 : 6.4, h = camMode ? 3.1 : 1.85; pos.copy(cp).addScaledVector(vdir, -dist); pos.y = cp.y + h + Math.max(0, -P.vx) * 0;
      look.copy(cp).addScaledVector(vdir, 4); look.y = cp.y + 0.95; fov = 58 + Math.min(1, speed / 70) * 14; smooth = 6;
    } else {
      const S = car.spec.gh, hood = camMode === 2; carLocal(0, hood ? car.S.top(S.z0 + 0.08) + 0.2 : 0.55, hood ? S.z0 + 0.08 : car.S.zmax + 0.12, pos); carLocal(0, hood ? 0.95 : 0.5, 40, look); fov = 66 + Math.min(1, speed / 70) * 8; smooth = 60;
    }
    // cinematic intro sweep
    if (introT < 2.6) { const k = sstep(0, 2.6, introT), a = P.psi + lerp(2.2, 0, k), d = lerp(11, 6.4, k); const ip = new T.Vector3(cp.x - Math.sin(a) * d, cp.y + lerp(4.5, 1.85, k), cp.z - Math.cos(a) * d); pos.lerp(ip, 1 - sstep(1.6, 2.6, introT)); if (introT < 0.02) camInit = false; }
    if (!camInit) { camPos.copy(pos); camLook.copy(look); camInit = true; }
    const ks = 1 - Math.exp(-dt * smooth); camPos.lerp(pos, ks); camLook.lerp(look, 1 - Math.exp(-dt * Math.max(smooth, 12)));
    if (camMode <= 1) { const g = H(camPos.x, camPos.z, 1) + 0.5; const q = R.track(camPos.x, camPos.z, P.hint); const rs = Math.abs(q.lat) < 7 ? R.surfY(q.q, clamp(q.lat, -6, 6)) + 0.8 : -1e9; camPos.y = Math.max(camPos.y, Math.min(g, 1e9), rs); }
  }
  fovNow = lerp(fovNow, fov, 1 - Math.exp(-dt * 4)); camera.fov = fovNow; camera.updateProjectionMatrix();
  camera.position.copy(camPos); camera.lookAt(camLook);
  // shake: speed rumble + impacts
  const sk = (save.shake ? 1 : 0) * ((mode !== 'title' && !photo ? Math.pow(Math.min(1, speed / 75), 2) * 0.012 + P.gravel * speed * 0.0006 : 0) + shake * 0.03);
  if (sk > 0) { camera.rotation.z += n2(simT * 23, 1) * sk; camera.rotation.x += n2(simT * 19, 7) * sk * 0.7; camera.position.y += n2(simT * 17, 3) * sk * 2; }
  shake = Math.max(0, shake - dt * 2.2);
}
let shot3 = null;

// ---------------- simulation step ----------------
const STEP = 1 / 120; let acc = 0;
const aiIn = { steer: 0, gas: 0, brake: 0, hb: 0 };
const wetLo = new T.Color(0.55, 0.55, 0.58), white = new T.Color(1, 1, 1);
let lastNight = -1;
function simulate(dt) {
  const st = window.__vr.state, live = st === 'play' || (mode === 'title' && st === 'menu');
  if (!live) return;
  if (st === 'play') readInput(dt);
  let I = inp;
  if (mode === 'title' || auto) { R.track(P.x, P.z, P.hint); I = autopilot(P, R, R.track(P.x, P.z, P.hint), aiIn, mode === 'title' ? 24 : 40); }
  if (run && run.count > 0) { run.count -= dt; const n = Math.ceil(run.count); if (n !== run.lastN && n >= 0) { run.lastN = n; if (n > 0) audio.beep(false); else { audio.beep(true); UI.toast('GO!'); } } I = { steer: I.steer, gas: 0, brake: 1, hb: 0, rev: I.gas }; }
  acc += dt; let n = 0; let imp = 0;
  while (acc >= STEP && n < 14) {
    const q = R.track(P.x, P.z, P.hint); P.hint = q.i; P.s = q.s; P.lat = q.lat;
    const gr = q.q.fy * Math.cos(P.psi - Math.atan2(q.q.fx, q.q.fz));
    stepPhys(P, I, STEP, { wet: env.wet, grade: gr });
    const q2 = R.track(P.x, P.z, P.hint); imp = Math.max(imp, constrain(P, R, q2)); P.s = q2.s; P.lat = q2.lat; P.hint = q2.i;
    acc -= STEP; n++;
  }
  if (n === 14) acc = 0;
  if (run && run.count > 0 && I.rev) P.rpm = lerp(P.rpm, 900 + I.rev * 5800, Math.min(1, dt * 6)); // rev at the line
  if (imp > 1.5) { hit(imp); for (let k = 0; k < 8 + imp; k++) { const side = P.lat > 0 ? 1 : -1, qq = R.at(P.s); sparks.emit(P.x + qq.rfx * side * 0.9, car.root.position.y + 0.4, P.z + qq.rfz * side * 0.9, (Math.random() - 0.5) * 6 + Math.sin(P.psi) * P.vx * 0.5, Math.random() * 4, (Math.random() - 0.5) * 6 + Math.cos(P.psi) * P.vx * 0.5, 0.3 + Math.random() * 0.3); } }
  // place car on the road surface (banked), body springs
  const q = R.at(P.s, carQ); const y = R.surfY(q, clamp(P.lat, -6, 6));
  orient(car.root, q, P.psi, P.lat); car.root.position.set(P.x, y, P.z);
  const speed = Math.abs(P.vx); P.bob = n2(P.s * 0.9, 2) * 0.006 * sstep(0, 20, speed) + P.gravel * n2(P.s * 6, 9) * 0.02;
  car.body.rotation.set(P.pitch, 0, P.roll); car.body.position.y = P.bob + 0.02;
  for (const w of car.wheels) { w.spin.rotation.x = P.wheelRot; if (w.front) w.pivot.rotation.y = -P.steer; }
  if (car.steeringWheel) car.steeringWheel.rotation.z = P.steer * 4;
  // skid marks + smoke + spray
  if (P.skid > 0.35 && speed > 3) { for (const sd of [1, -1]) { carLocal(sd * car.spec.track, 0, car.spec.zr, tmp); smoke.emit(tmp.x, tmp.y + 0.3, tmp.z, (Math.random() - 0.5) * 1.5, 0.6 + Math.random(), (Math.random() - 0.5) * 1.5, 1.4); } }
  if (env.wet > 0.4 && speed > 12 && Math.random() < env.wet * 0.9) { for (const sd of [1, -1]) { carLocal(sd * car.spec.track, 0.1, car.spec.zr - 0.4, tmp); smoke.emit(tmp.x, tmp.y, tmp.z, (Math.random() - 0.5) * 2 + Math.sin(P.psi) * speed * 0.3, 0.8 + Math.random() * 1.2, (Math.random() - 0.5) * 2 + Math.cos(P.psi) * speed * 0.3, 0.7, white); } }
  if (P.skid > 0.45) { carLocal(0, 0, car.spec.zr, tmp); if (!skidLast || skidLast.distanceTo(tmp) > 0.45) { for (const sd of [1, -1]) { carLocal(sd * car.spec.track, 0.035, car.spec.zr, tmp2); M4.makeRotationY(P.psi).setPosition(tmp2.x, R.surfY(q, clamp(P.lat + sd * 0.8, -6, 6)) + 0.03, tmp2.z); skid.setMatrixAt(skidI++ % SKN, M4); } skid.count = Math.min(SKN, Math.max(skid.count, skidI)); skid.instanceMatrix.needsUpdate = true; skidLast = tmp.clone(); } } else skidLast = null;
  smoke.update(dt, -0.3, 0.9); sparks.update(dt, 9, 0.5);
  // drift scoring (free roam juice)
  const beta = Math.atan2(P.vy, Math.max(1, P.vx));
  if (mode === 'free' && Math.abs(beta) > 0.22 && P.vx > 11) { drift.t += dt; drift.pts += dt * Math.abs(beta) * P.vx * 12; drift.show = 1.5; } else if (drift.t > 0) { if (drift.show <= 0 || Math.abs(beta) < 0.1) { if (drift.pts > 150) UI.toast('Drift +' + Math.round(drift.pts)); drift.t = 0; drift.pts = 0; } drift.show -= dt; }
  // checkpoint run logic
  if (run && !run.done && run.count <= 0) {
    run.t += dt; run.prog += wrapD(P.s - run.lastS); run.lastS = P.s;
    const cpd = run.cps[run.cp];
    if (run.prog >= cpd) { run.splits.push(run.t); const prevS = (save.splits[run.k] || [])[run.cp]; const last = run.cp === run.cps.length - 1;
      UI.split(run.cp + 1, run.cps.length, run.t, prevS != null ? run.t - prevS : null, last); run.cp++;
      const g = gates[run.cp]; if (g) g.visible = false; const gn = gates[run.cp + 1]; if (gn) gn.visible = true;
      if (last) finishRun(); else audio.chime(prevS == null || run.t <= prevS); }
  } else if (run && run.count > 0) { run.lastS = P.s; run.prog = wrapD(P.s - run.r.S0); }
  if (mode === 'free') save.odo += speed * dt;
  // zone names
  let zone = ''; for (const z of Object.keys(NAMES)) if (R.zw(P.s, z)) zone = z; const lh = Math.hypot(P.x - R.LH.x, P.z - R.LH.z) < 260; if (lh) zone = 'lh';
  if (zone !== lastZone) { if (zone && mode !== 'title') UI.place(zone === 'lh' ? 'Cape Ember Lighthouse' : NAMES[zone]); lastZone = zone; }
  env.tunnel = lerp(env.tunnel, R.zw(P.s, 'tunnel') && (camMode >= 2 || mode !== 'title' || true) ? 1 : 0, Math.min(1, dt * 3));
}

// ---------------- frame ----------------
let last = performance.now(), fpsA = 60, frameN = 0, lampTick = 0;
const carVel = new T.Vector3();
function render() { if (composer) composer.render(); else renderer.render(scene, camera); }
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000); last = now; fpsA = lerp(fpsA, 1 / Math.max(dt, 1e-3), 0.05);
  const st = window.__vr.state; window.__vr.frames++;
  if (st === 'load') return;
  const live = st === 'play' || st === 'menu';
  if (live) simT += dt;
  let _t = performance.now(); const _m = []; const MK = k => { const n = performance.now(); _m.push(k + ':' + Math.round(n - _t)); _t = n; };
  simulate(dt); MK('sim');
  if (st === 'play' && !(run && run.count > 0)) introT += dt; else if (st === 'play') introT = Math.min(introT + dt, 2.6);
  if (mode !== 'title' && st === 'play') updateTraffic(dt); else if (mode === 'title') updateTraffic(dt);
  MK('traf'); updateCamera(dt); MK('cam');
  // env & lighting
  carVel.set(Math.sin(P.psi) * P.vx, 0, Math.cos(P.psi) * P.vx);
  env.shadowFocus = car.root.position; env.update(live || photo ? dt : 0, camera.position, carVel, simT); MK('env');
  renderer.toneMappingExposure = env.exposure * (photo ? Math.pow(2, photo.exp) : 1);
  const night = env.night;
  if (lightsAuto) lightsOn = night > 0.35 || env.tunnel > 0.5 || env.fogK > 0.5 || env.rain > 0.6;
  const brake = (inp.brake > 0.1 && P.vx > 0.5 && mode !== 'title') || (mode === 'title' && aiIn.brake > 0) || (run && run.count > 0);
  MAT.tail.emissiveIntensity = (lightsOn ? 1.1 : 0.25) + (brake ? 3.2 : 0);
  MAT.headLED.emissiveIntensity = lightsOn ? 3.5 : 1.2;
  for (const s of car.spots) s.intensity = lightsOn ? 55 / car.spots.length * (TIER >= 2 ? 1.6 : 2) : 0;
  car.glow.material.opacity = lightsOn ? 0.9 : brake ? 0.5 : 0; car.tailPool.material.opacity = (brake ? 0.22 : 0) + (lightsOn ? 0.08 : 0) + env.wet * (brake ? 0.2 : 0);
  tglow.material.opacity = Math.max(night, env.fogK * 0.8, env.rain * 0.6, env.tunnel);
  W.lampGlow.material.opacity = night; W.pool.material.opacity = night * (0.5 + env.wet * 0.5);
  W.lhGlow.material.opacity = night * 0.9 + 0.05; W.beamM.opacity = night * 0.07 * (1 + env.fogK * 2); W.beam.rotation.y = simT * 0.6; W.lantern.material.emissiveIntensity = 0.3 + night * 3;
  if ((night > 0.5) !== (lastNight > 0.5)) { const c = new T.Color(); for (let i = 0; i < W.wins.count; i++) { const lit = night > 0.5 && W.winLit[i]; c.setRGB(lit ? 1.0 : 0.2, lit ? 0.78 : 0.23, lit ? 0.45 : 0.28); W.wins.setColorAt(i, c); } W.wins.instanceColor.needsUpdate = true; } lastNight = night;
  W.seaN.offset.set(simT * 0.012, simT * 0.007);
  for (let i = 0; i < W.boats.length; i++) { const b = W.boats[i]; b.position.y = Math.sin(simT * 0.9 + i) * 0.25; b.rotation.z = Math.sin(simT * 0.7 + i * 2) * 0.05; }
  W.roadMat.roughness = lerp(1, 0.28, env.wet); W.roadMat.color.copy(white).lerp(wetLo, env.wet); W.roadMat.envMapIntensity = lerp(0.6, 1.8, env.wet);
  W.groundMat.color.copy(white).lerp(wetLo, env.wet * 0.5); W.vergeMat.color.copy(W.groundMat.color);
  if (bloom) bloom.strength = lerp(0.3, 0.85, night) + env.tunnel * 0.2 + env.wet * 0.1;
  if (++lampTick % 8 === 0) updateLampLights();
  MK('mats');
  // wipers
  if (car.wipers) { const on = env.rain > 0.15; for (const w of car.wipers) { const ph = on ? (simT * 1.4) % 2 : 0, a = on ? Math.sin(Math.min(1, ph) * Math.PI) * 1.55 : 0; w.rotation.y = -a; } UI.wiperPhase = on ? (simT * 1.4) % 2 : -1; }
  // audio
  audio.update({ live: st === 'play' || st === 'menu', rpm: P.rpm, throttle: mode === 'title' ? aiIn.gas * 0.6 : (run && run.count > 0 ? (inp.gas || 0) : inp.gas), speed: Math.abs(P.vx), skid: P.skid, gravel: P.gravel, rain: env.rain, tunnel: env.tunnel, shifting: P.shiftT > 0, hood: camMode >= 2, photo: !!photo });
  MK('aud'); renderer.info.reset(); render(); MK('render');
  // HUD
  if (st === 'play') UI.updateHUD({ speed: Math.abs(P.vx), rpm: P.rpm, gear: P.rev ? 'R' : P.gear, units: save.units, run, drift, px: P.x, pz: P.z, psi: P.psi, time: env.time, weather: env.weather, odo: save.odo, cam: camMode, traffic, lights: lightsOn, R });
  UI.drops(st === 'play' && camMode >= 2 ? env.rain * (1 - env.tunnel) : 0, Math.abs(P.vx), dt);
  if (++frameN % 30 === 0) { dbg.calls = renderer.info.render.calls; dbg.tris = renderer.info.render.triangles; dbg.fps = Math.round(fpsA); }
  Object.assign(dbg, { mode, speed: +P.vx.toFixed(2), gear: P.gear, rpm: Math.round(P.rpm), s: Math.round(P.s), lat: +P.lat.toFixed(2), cam: camMode, night: +night.toFixed(2), time: +env.time.toFixed(2), weather: env.weather, run: run ? { t: +run.t.toFixed(2), cp: run.cp, of: run.cps.length, done: run.done } : null, traffic: traffic.filter(t => t.on).length });
  if (frameN % 300 === 0) persist();
  MK('hud'); if (PROF && frameN < 8) PF('frame ' + frameN + ' ' + _m.join(' '));
}
dbg.startRun = k => startRun(k); dbg.skipCount = () => { if (run) run.count = Math.min(run.count, 0.05); };
dbg.warp = f => { if (run) { const d = run.r.LEN * f; place(run.r.S0 + d, 2.3, 25); run.prog = d; run.lastS = P.s; while (run.cp < run.cps.length - 1 && run.cps[run.cp] < d) { run.splits.push(run.t); run.cp++; } } else place(f * R.L, 2.3, 20); };
dbg.auto = on => { auto = on; }; dbg.setTime = h => { env.cycle = false; env.setTime(h); }; dbg.setWeather = w => env.setWeather(w); dbg.cam = k => { camMode = k; };
dbg.photo = () => enterPhoto();
if (PROF) Object.assign(dbg, { _r: renderer, _s: scene, _c: camera, _e: env });
PF('pre-fit'); fit(); UI.loading(1, 'Ready'); showTitle(); env.update(0.016, camera.position, carVel, 0);
requestAnimationFrame(frame);
