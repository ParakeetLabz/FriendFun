// Tidewake — a VoxelRush open-water boat adventure. Entry module: renderer, environment (day/night + weather), effects, cameras, input, main loop.
// Modules: tidewake-ocean (water/sky/particles), tidewake-world (archipelago), tidewake-boats (boats + physics), tidewake-audio, tidewake-career (missions/UI).
import { T } from '../three-hq-load.js?v=1';
import { Waves, makeOcean, makeSky, Particles, Wake, Rain, makeBolt, makeFoamTex, softDot, smooth } from './tidewake-ocean.js?v=2';
import { buildWorld, grid, mapCanvas, BOUNDS, H, ISLANDS } from './tidewake-world.js?v=1';
import { Boat, BOATS } from './tidewake-boats.js?v=1';
import { Sound } from './tidewake-audio.js?v=1';
import { initCareer, loadSave } from './tidewake-career.js?v=2';

const G = window.__tw = { T, state: 'loading', frames: 0, camMode: 'chase', hudHidden: false };
window.__vr = { get state() { return G.state === 'loading' ? 'menu' : G.state; }, get frames() { return G.frames; } };
addEventListener('keydown', e => { if (G.state === 'loading' && (e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter')) G.pendingStart = true; });
const save = G.save = loadSave();
const url = new URLSearchParams(location.search);
const coarse = matchMedia('(pointer: coarse)').matches, small = Math.min(innerWidth, innerHeight) < 560;
const soft = (() => { try { const gl = document.createElement('canvas').getContext('webgl2'), e = gl && gl.getExtension('WEBGL_debug_renderer_info'); return !!e && /swiftshader|llvmpipe|software/i.test(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)); } catch (e) { return false; } })();
const auto = soft ? 'low' : !coarse ? 'high' : small ? 'low' : 'mid', tier = ['low', 'mid', 'high'].includes(url.get('q')) ? url.get('q') : (save.settings.gfx !== 'auto' ? save.settings.gfx : auto);
const Q = G.q = { tier, auto, soft };
document.body.classList.add('game-body');
// loading veil
const veil = document.createElement('div'); veil.id = 'twveil'; veil.innerHTML = '<div><b>Tidewake</b><span id="twload">Charting the islands…</span></div>';
veil.style.cssText = 'position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 40%,#0f3a52,#04121c);color:#e8f6ff;font:700 15px system-ui;text-align:center;transition:opacity .8s';
veil.firstChild.style.cssText = 'display:flex;flex-direction:column;gap:10px'; veil.querySelector('b').style.cssText = 'font-size:44px;letter-spacing:2px;font-weight:900';
document.body.appendChild(veil);
const step = (msg) => new Promise(r => { const el = document.getElementById('twload'); if (el) el.textContent = msg; setTimeout(r, 16); });

// ---------- renderer ----------
const renderer = G.renderer = new T.WebGLRenderer({ antialias: tier !== 'high', powerPreference: 'high-performance' });
renderer.setPixelRatio(soft ? 0.5 : Math.min(devicePixelRatio || 1, tier === 'high' ? 1.75 : tier === 'mid' ? 1.5 : 1));
renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.5;
renderer.shadowMap.enabled = tier !== 'low'; renderer.shadowMap.type = tier === 'high' ? T.PCFSoftShadowMap : T.PCFShadowMap;
const stage = document.createElement('div'); stage.id = 'stage'; stage.appendChild(renderer.domElement); document.body.prepend(stage);
renderer.domElement.style.touchAction = 'none';
const scene = G.scene = new T.Scene();
const camera = G.camera = new T.PerspectiveCamera(58, innerWidth / innerHeight, 0.3, 20000); camera.layers.enable(1);
scene.fog = new T.Fog(0xb8cfe0, 300, 4000);

await step('Raising the islands…');
const GN = tier === 'high' ? 512 : 256, hg = grid(GN);
// shore texture straight from the height grid
const shoreTex = (() => { const c = document.createElement('canvas'); c.width = c.height = GN; const g = c.getContext('2d'), img = g.createImageData(GN, GN), d = img.data;
  for (let i = 0; i < GN * GN; i++) { const h = hg[i]; d[i * 4] = smooth(-16, -0.4, h) * 255; d[i * 4 + 1] = (h > 0.8 ? 0 : Math.exp(-Math.abs(h + 0.6) * 0.55)) * 255; d[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0); const t = new T.CanvasTexture(c); t.flipY = false; t.generateMipmaps = false; t.minFilter = T.LinearFilter; return t; })();
G.mapImg = mapCanvas(hg, GN);
await step('Filling the ocean…');
const ocean = G.ocean = makeOcean(scene, Q, shoreTex, BOUNDS);
const sky = G.sky = makeSky(renderer, scene, Q);
{ const w = ocean.water, orig = w.onBeforeRender, every = tier === 'high' ? 1 : tier === 'mid' ? 2 : 3; let n = 0; w.onBeforeRender = function (...a) { if (n++ % every === 0) orig.apply(this, a); }; }
await step('Building the harbor…');
const world = G.world = buildWorld(scene, Q);
// tiny/far stuff out of the water reflection on mobile tiers
await step('Launching your boat…');
const boat = G.boat = new Boat(scene, save.boat in BOATS && save.owned.includes(save.boat) ? save.boat : 'skimmer');
const DOCK0 = world.docks[0]; boat.place(-48, 8, 0);
// parked boats in the marina for life
{ const mk = (id, x, z, yaw) => { const b = new Boat(scene, id); b.place(x, z, yaw); b.update(0.016, {}, world, { wind: { x: 0, z: 1 }, windSpeed: 5 }); b.model.cap.visible = false; return b; }; G.parked = [mk('windlass', 108, -36, Math.PI), mk('bess', 156, -36, Math.PI)]; }

// ---------- lights ----------
const sun = new T.DirectionalLight(0xffffff, 3); sun.castShadow = tier !== 'low'; scene.add(sun, sun.target);
const SS = tier === 'high' ? 30 : 20; Object.assign(sun.shadow.camera, { left: -SS, right: SS, top: SS, bottom: -SS, near: 1, far: 500 });
sun.shadow.mapSize.set(tier === 'high' ? 2048 : 1024, tier === 'high' ? 2048 : 1024); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
const hemi = new T.HemisphereLight(0xbfd8ff, 0x1d3a48, 0.6); scene.add(hemi);

// ---------- post (desktop) ----------
let composer = null, bloom = null;
if (tier === 'high') {
  const rt = new T.WebGLRenderTarget(innerWidth, innerHeight, { type: T.HalfFloatType, samples: 4 });
  composer = new T.EffectComposer(renderer, rt); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight);
  composer.addPass(new T.RenderPass(scene, camera));
  bloom = new T.UnrealBloomPass(new T.Vector2(innerWidth / 2, innerHeight / 2), 0.28, 0.5, 0.9); composer.addPass(bloom);
  composer.addPass(new T.OutputPass());
}
G.post = () => ({ composer, bloom });
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer?.setSize(innerWidth, innerHeight); });

// ---------- effects ----------
const dot = softDot(), foamTex = makeFoamTex();
const spray = new Particles(scene, tier === 'low' ? 260 : 700, { tex: dot, color: 0xf4faff, gravity: -9.8, drag: 0.9, alpha: 0.75, scale: 420 });
const smoke = new Particles(scene, 160, { tex: dot, color: 0x6a6e73, gravity: 0.8, drag: 0.4, alpha: 0.38, grow: 1.6, scale: 420 });
const wake = new Wake(scene, foamTex, 90);
const rain = new Rain(scene, tier === 'high' ? 2200 : tier === 'mid' ? 1100 : 500);
const bolt = makeBolt(scene);
for (const o of [spray.pts, smoke.pts, wake.mesh, rain.mesh, bolt]) o.layers.set(1);
G.sound = new Sound();

// ---------- environment: time of day + weather ----------
export const WX = {
  calm: { amp: 0.36, steep: 1.3, wind: 5, cov: 0.22, dens: 0.35, turb: 3, ray: 1.7, mie: 0.004, fogN: 380, fogF: 4600, haze: 0.3, rain: 0, bolt: 0, dim: 1, dist: 2.4, rip: 1.2, foam: 0.38, grey: 0 },
  choppy: { amp: 1.0, steep: 1.6, wind: 9, cov: 0.52, dens: 0.55, turb: 6, ray: 1.4, mie: 0.006, fogN: 260, fogF: 3200, haze: 0.45, rain: 0, bolt: 0, dim: 0.85, dist: 3.6, rip: 1.6, foam: 0.26, grey: 0.15 },
  storm: { amp: 2.3, steep: 1.85, wind: 14, cov: 0.98, dens: 0.95, turb: 16, ray: 0.5, mie: 0.012, fogN: 30, fogF: 640, haze: 0.97, rain: 1, bolt: 1, dim: 0.22, dist: 6, rip: 2.3, foam: 0.14, grey: 0.85 },
  fog: { amp: 0.28, steep: 1.2, wind: 3, cov: 0.7, dens: 0.6, turb: 8, ray: 1.0, mie: 0.01, fogN: 8, fogF: 300, haze: 1, rain: 0, bolt: 0, dim: 0.55, dist: 2, rip: 1.1, foam: 0.4, grey: 0.7 },
};
const E = G.env = { time: 17.6, rate: 72, wx: { ...WX.calm }, wxName: 'calm', wxNext: 240, windDir: 0.6, wind: { x: 0, z: 1 }, windSpeed: 5, night: 0, sunEl: 0, lastEnv: -1, envT: 0, flash: 0, boltCd: 5 };
G.setWeather = (name, instant) => { E.wxName = name; E.wxNext = 180 + Math.random() * 160; if (instant) { E.wx = { ...WX[name] }; E.envNow = true; } if (name === 'storm' || name === 'fog') setTimeout(() => G.sound.foghorn(), 1500); };
G.setTime = h => { E.time = h; E.envNow = true; };
const sunDir = new T.Vector3(), moonDir = new T.Vector3(), cFog = new T.Color(), cTmp = new T.Color(), cDay = new T.Color(), cSet = new T.Color(), cNight = new T.Color(), cGrey = new T.Color();
cDay.setRGB(0.70, 0.80, 0.90, T.SRGBColorSpace); cSet.setRGB(0.96, 0.70, 0.50, T.SRGBColorSpace); cNight.setRGB(0.035, 0.05, 0.085, T.SRGBColorSpace); cGrey.setRGB(0.42, 0.46, 0.5, T.SRGBColorSpace);
const sunWarm = new T.Color(), moonC = new T.Color(0x8fa6d8);
function envUpdate(dt, playing) {
  if (playing) { E.time = (E.time + dt * E.rate / 3600) % 24; if (save.settings.weather === 'auto') { E.wxNext -= dt; if (E.wxNext < 0) { const r = Math.random(); G.setWeather(r < 0.42 ? 'calm' : r < 0.78 ? 'choppy' : r < 0.9 ? 'storm' : 'fog'); } } else if (E.wxName !== save.settings.weather) G.setWeather(save.settings.weather); }
  const tgt = WX[E.wxName], k = Math.min(1, dt / 18); for (const key in tgt) E.wx[key] += (tgt[key] - E.wx[key]) * k; const W = E.wx;
  const el = Math.sin((E.time - 6) / 12 * Math.PI) * 62 * Math.PI / 180, az = E.time / 24 * Math.PI * 2 + 2.4; E.sunEl = el;
  sunDir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)); moonDir.set(-sunDir.x, Math.max(0.25, -sunDir.y), -sunDir.z).normalize();
  const elD = el * 180 / Math.PI, day = smooth(-5, 8, elD), night = E.night = 1 - smooth(-9, 1, elD), low = 1 - smooth(4, 26, elD);
  // sky
  const su = sky.su; su.sunPosition.value.copy(sunDir); su.turbidity.value = W.turb; su.rayleigh.value = W.ray; su.mieCoefficient.value = W.mie;
  su.cloudCoverage.value = W.cov; su.cloudDensity.value = W.dens; su.time.value += dt * (0.6 + W.wind * 0.12);
  sky.starMat.uniforms.uO.value = night * (1 - W.cov * 0.85); sky.starMat.uniforms.uT.value += dt;
  sky.moon.material.opacity = night * (1 - W.cov * 0.7); sky.moon.position.copy(camera.position).addScaledVector(moonDir, 6000);
  // horizon / fog colour
  cFog.copy(cDay).lerp(cSet, low * day * 0.85).lerp(cNight, night).lerp(cTmp.copy(cGrey).multiplyScalar(0.25 + 0.75 * day), W.grey);
  scene.fog.color.copy(cFog); scene.fog.near = W.fogN; scene.fog.far = W.fogF; sky.haze.material.uniforms.uC.value.copy(cFog); sky.haze.material.uniforms.uO.value = W.haze * (0.55 + 0.45 * smooth(0.3, 0.9, W.haze)) + night * 0.2;
  sky.haze.material.uniforms.uP.value = 3 + (1 - W.haze) * 9;
  // lights
  sunWarm.setRGB(1, 0.62 + 0.38 * (1 - low), 0.42 + 0.58 * (1 - low));
  const isMoon = elD < -2; sun.color.copy(isMoon ? moonC : sunWarm); sun.intensity = isMoon ? 0.35 * (1 - W.cov * 0.6) : 3.2 * day * W.dim * (0.75 + 0.25 * (1 - low));
  E.lightDir = isMoon ? moonDir : sunDir;
  hemi.intensity = (0.18 + 0.55 * day) * (0.6 + 0.4 * W.dim) + E.flash * 4; hemi.color.copy(cFog).lerp(cTmp.set(0xbfd8ff), 0.5); hemi.groundColor.set(0x1b3442).multiplyScalar(0.3 + 0.7 * day);
  scene.environmentIntensity = (0.25 + 0.75 * day) * (0.55 + 0.45 * W.dim) + night * 0.15;
  renderer.toneMappingExposure = 0.48 + night * 0.55 + W.grey * 0.12 * day + E.flash * 1.5;
  // water
  const U = ocean.U; U.sunDirection.value.copy(isMoon ? moonDir : sunDir); U.sunColor.value.copy(isMoon ? moonC : sunWarm).multiplyScalar(isMoon ? 0.35 : (0.3 + 0.7 * day) * (0.25 + 0.75 * W.dim));
  U.distortionScale.value = W.dist; U.uRip.value = W.rip; U.uFoamT.value = W.foam; U.uAmb.value.copy(cFog).multiplyScalar(0.55);
  U.waterColor.value.setRGB(0.012, 0.09, 0.13).multiplyScalar(0.25 + 0.75 * day).lerp(cTmp.setRGB(0.04, 0.06, 0.07), W.grey * 0.6);
  U.uShallow.value.setRGB(0.07, 0.55, 0.52).multiplyScalar(0.15 + 0.85 * day * W.dim + 0.0);
  wake.tint.copy(cFog).lerp(cTmp.set(0xffffff), 0.6 * day).multiplyScalar(0.35 + 0.65 * day);
  Waves.amp = W.amp; Waves.steep = W.steep; Waves.sync();
  E.windSpeed = W.wind; E.windDir += dt * 0.004; E.wind.x = Math.sin(E.windDir); E.wind.z = Math.cos(E.windDir);
  // PMREM refresh when the light changed enough
  E.envT -= dt; const sig = el * 30 + W.cov * 6 + W.grey * 8;
  if (Math.abs(sig - E.lastEnv) > (tier === 'low' ? 1.6 : 0.8) && E.envT <= 0 || E.envNow) { E.envNow = false; sky.env(); E.lastEnv = sig; E.envT = tier === 'low' ? 6 : 2; }
  E.flash = Math.min(1, Math.max(0, E.flash - Math.max(0, dt) * 6));
}

// ---------- input ----------
const keys = new Set(); let actEdge = false;
G.touch = { throttle: 0, rudder: 0, act: false, lever: false };
addEventListener('keydown', e => {
  if (e.repeat && keys.has(e.code)) return; keys.add(e.code); G.sound.init();
  if (G.state === 'menu' && (e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter')) setTimeout(() => { const go = document.getElementById('go'); if (G.state === 'menu' && go && go.offsetParent !== null && !go.closest('.hide')) go.click(); }, 0);
  if (G.state !== 'play') { G.career?.onKey(e); return; }
  if (e.code === 'Space') { actEdge = true; e.preventDefault(); }
  if (e.code === 'KeyC') G.cycleCam();
  if (e.code === 'KeyR') G.resetBoat();
  if (e.code === 'KeyH') G.sound.horn();
  if (e.code === 'KeyV') G.career.toggleHud();
  G.career?.onKey(e);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const kd = (...c) => c.some(k => keys.has(k));
function readInput() {
  const t = G.touch; let th = (kd('KeyW', 'ArrowUp') ? 1 : 0) - (kd('KeyS', 'ArrowDown') ? 1 : 0), ru = (kd('KeyD', 'ArrowRight') ? 1 : 0) - (kd('KeyA', 'ArrowLeft') ? 1 : 0);
  const lever = t.lever && !th; if (lever) th = t.throttle; if (!ru) ru = t.rudder;
  const inp = { throttle: th, rudder: ru, act: kd('Space', 'ShiftLeft', 'ShiftRight') || t.act, actPressed: actEdge || t.actPressed, lever };
  actEdge = false; t.actPressed = false; return inp;
}
// camera drag / zoom
const orbit = { yaw: 0.6, pitch: 0.28, dist: 18, drag: null, offYaw: 0, offT: 0 };
renderer.domElement.addEventListener('pointerdown', e => { G.sound.init(); orbit.drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
addEventListener('pointermove', e => { if (!orbit.drag || orbit.drag.id !== e.pointerId) return; const dx = e.clientX - orbit.drag.x, dy = e.clientY - orbit.drag.y; orbit.drag.x = e.clientX; orbit.drag.y = e.clientY;
  if (G.camMode === 'orbit') { orbit.yaw -= dx * 0.006; orbit.pitch = Math.max(-0.05, Math.min(1.3, orbit.pitch + dy * 0.004)); } else { orbit.offYaw -= dx * 0.006; orbit.offT = 2.5; } });
addEventListener('pointerup', e => { if (orbit.drag && orbit.drag.id === e.pointerId) orbit.drag = null; });
renderer.domElement.addEventListener('wheel', e => { orbit.dist = Math.max(6, Math.min(80, orbit.dist * (1 + Math.sign(e.deltaY) * 0.1))); e.preventDefault(); }, { passive: false });
G.cycleCam = () => { G.camMode = { chase: 'helm', helm: 'orbit', orbit: 'chase' }[G.camMode]; if (G.camMode === 'orbit') orbit.yaw = boat.yaw + Math.PI + 0.6; G.career?.toast({ chase: 'Chase camera', helm: 'Helm camera', orbit: 'Photo / orbit camera — drag to look, F to snap' }[G.camMode]); };
G.resetBoat = () => { // back to the nearest dock, upright
  let best = world.docks[0], bd = 1e9; for (const d of world.docks) { const dd = Math.hypot(d.x - boat.x, d.z - boat.z); if (dd < bd) { bd = dd; best = d; } }
  boat.place(best.x + Math.cos(best.a) * 6, best.z - Math.sin(best.a) * 6, best.a + Math.PI); G.career?.toast('Boat reset at ' + best.name); };

// ---------- cameras ----------
const camPos = new T.Vector3(60, 30, 80), camLook = new T.Vector3(), v1 = new T.Vector3(), v2 = new T.Vector3(), qBoat = new T.Quaternion(), qFlip = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI);
G.intro = 0; let shake = 0; G.shake = s => { shake = Math.max(shake, s); };
function updateCamera(dt) {
  const f = boat.fwd(), L = boat.S.L;
  if (G.state === 'menu' || G.state === 'loading') { const a = performance.now() / 1000 * 0.05; camPos.set(-48 + Math.sin(a) * 34, 7 + Math.sin(a * 0.7) * 2, 8 + Math.cos(a) * 34); camLook.set(boat.x, boat.y + 2.5, boat.z); }
  else if (G.camMode === 'helm') {
    boat.root.updateMatrixWorld(); boat.worldPoint(boat.model.eye, v1); camPos.copy(v1);
    qBoat.setFromRotationMatrix(boat.root.matrixWorld).multiply(qFlip); camera.position.copy(camPos); camera.quaternion.copy(qBoat); camera.rotateX(-0.06);
    G.intro = 0; return applyShake(dt);
  } else if (G.camMode === 'orbit') {
    v1.set(Math.sin(orbit.yaw) * Math.cos(orbit.pitch), Math.sin(orbit.pitch), Math.cos(orbit.yaw) * Math.cos(orbit.pitch)).multiplyScalar(orbit.dist);
    camPos.lerp(v2.set(boat.x + v1.x, boat.y + 2 + v1.y, boat.z + v1.z), 1 - Math.exp(-dt * 8)); camLook.set(boat.x, boat.y + 1.8, boat.z);
  } else {
    orbit.offT -= dt; if (orbit.offT < 0) orbit.offYaw *= Math.exp(-dt * 2);
    const sp = boat.speed, d = L * 1.75 + 3 + sp * 0.12, h = L * 0.42 + 2.2 + sp * 0.03, ya = boat.yaw + orbit.offYaw;
    v2.set(boat.x - Math.sin(ya) * d, boat.y + h, boat.z - Math.cos(ya) * d);
    const k = 1 - Math.exp(-dt * (G.intro > 0 ? 1.4 : 4)); camPos.lerp(v2, k);
    camLook.lerp(v1.set(boat.x + f.x * (3 + sp * 0.2), boat.y + 1.6, boat.z + f.z * (3 + sp * 0.2)), 1 - Math.exp(-dt * 8));
  }
  if (G.intro > 0) G.intro -= dt;
  const wh = Waves.height(camPos.x, camPos.z) + 0.9; if (camPos.y < wh) camPos.y = wh;
  const th = H(camPos.x, camPos.z) + 1.5; if (camPos.y < th) camPos.y = th;
  camera.position.copy(camPos); camera.lookAt(camLook); applyShake(dt);
}
function applyShake(dt) { if (shake > 0.001) { camera.position.x += (Math.random() - 0.5) * shake * 0.3; camera.position.y += (Math.random() - 0.5) * shake * 0.3; shake *= Math.exp(-dt * 7); } }

// ---------- per-frame effects ----------
let wakeT = 0, smokeT = 0, slapCd = 0; const tmpV = new T.Vector3(), vS = new T.Vector3();
function effects(dt) {
  const f = boat.fwd(), rt = { x: f.z, z: -f.x }, sp = boat.speed, S = boat.S, m = boat.model, vx = f.x * boat.u + rt.x * boat.v, vz = f.z * boat.u + rt.z * boat.v;
  wakeT -= dt; if (wakeT < 0 && sp > 0.5) { wakeT = 0.1; const st = boat.local(0, m.stern); wake.push(st.x, st.z, rt.x, rt.z, Math.min(1, sp / 10) * 0.85 + 0.1, S.B * 0.42, 0.7 + sp * 0.07); }
  wake.update(dt, 8.5);
  boat.root.updateMatrixWorld();
  if (sp > 2.5) for (const sp3 of m.spray) { const n = (sp - 2.5) * 5 * dt * (tier === 'low' ? 0.5 : 1) * (1 + Math.max(0, -boat.vy) * 0.5); for (let i = 0; i < n || Math.random() < n - i; i++) { if (i > 30) break;
    boat.worldPoint(vS.set(sp3[0], sp3[1], sp3[2] * (0.6 + Math.random() * 0.4)), tmpV); const out = Math.sign(sp3[0]);
    spray.emit(tmpV.x, Waves.height(tmpV.x, tmpV.z) + 0.1, tmpV.z, vx * 0.55 - rt.x * out * (1.5 + sp * 0.18) + (Math.random() - 0.5), 1.5 + sp * 0.22 + Math.random() * 1.5, vz * 0.55 - rt.z * out * (1.5 + sp * 0.18) + (Math.random() - 0.5), 0.7 + Math.random() * 0.5, 0.25 + Math.random() * 0.5); } }
  if (boat.id === 'skimmer' && sp > 11) { const n = (sp - 11) * 4 * dt; for (let i = 0; i < n || Math.random() < n - i; i++) { if (i > 15) break; const st = boat.local((Math.random() - 0.5) * 0.3, m.stern - 0.6); spray.emit(st.x, Waves.height(st.x, st.z) + 0.2, st.z, vx * 0.3 - f.x * 3, 3 + Math.random() * 3 + sp * 0.1, vz * 0.3 - f.z * 3, 1.1, 0.5 + Math.random() * 0.5); } }
  if (boat.id === 'bess') { smokeT -= dt; if (smokeT < 0) { smokeT = 0.12 - Math.abs(boat.throttle) * 0.07; boat.worldPoint(m.funnel, tmpV); smoke.emit(tmpV.x, tmpV.y, tmpV.z, E.wind.x * E.windSpeed * 0.25 - vx * 0.3, 1.5 + Math.abs(boat.throttle) * 2, E.wind.z * E.windSpeed * 0.25 - vz * 0.3, 3.2, 0.5); } }
  for (const ev of boat.events) {
    if (ev === 'hoist' || ev === 'lower') G.sound.sail(ev === 'hoist'); else if (ev === 'gybe') { G.sound.gybe(); G.shake(0.4); }
    else if (ev.slam) { G.sound.slap(ev.slam); G.shake(Math.min(1.5, ev.slam * 0.25)); for (let i = 0; i < Math.min(80, ev.slam * 14); i++) { const p = boat.local((Math.random() - 0.5) * S.B * 1.3, (Math.random() - 0.2) * S.L * 0.6); spray.emit(p.x, Waves.height(p.x, p.z) + 0.2, p.z, (Math.random() - 0.5) * 5 + vx * 0.4, 2 + Math.random() * 4, (Math.random() - 0.5) * 5 + vz * 0.4, 1, 0.4 + Math.random() * 0.6); } }
    else if (ev.bump) { G.sound.bump(ev.bump); G.shake(Math.min(2, ev.bump * 0.3)); G.career?.onBump(ev.bump); }
  }
  slapCd -= dt; if (slapCd < 0 && sp > 1 && E.wx.amp > 0.6 && Math.random() < dt * (0.5 + sp * 0.05)) { G.sound.slap(0.3 + E.wx.amp * 0.3); slapCd = 0.6; }
  spray.update(dt); smoke.update(dt); rain.update(dt, camera, E.wx.rain, E.wind);
  // lightning
  E.boltCd -= dt; if (E.wx.bolt > 0.6 && E.boltCd < 0) { E.boltCd = 5 + Math.random() * 9; const a = Math.random() * 6.28, d = 300 + Math.random() * 600; bolt.userData.strike(boat.x + Math.sin(a) * d, boat.z + Math.cos(a) * d); E.flash = 1; G.career?.flash(); G.sound.thunder(Math.min(2.6, d / 340), 1); }
  bolt.material.opacity = Math.max(0, bolt.material.opacity - dt * 5);
}

// ---------- main loop ----------
let last = performance.now(), fpsT = 0, fpsN = 0; G.fps = 0;
G.career = initCareer(G, { WX, Particles });
envUpdate(0.016, false); sky.env();
G.state = 'menu'; G.career.showTitle(); if (G.pendingStart) document.getElementById('go')?.click();
veil.style.opacity = '0'; setTimeout(() => veil.remove(), 900);
function frame(now) {
  requestAnimationFrame(frame);
  if (G.freeze) { last = now; return; }
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now; G.frames++; fpsT += dt; fpsN++; if (fpsT > 1) { G.fps = Math.round(fpsN / fpsT); fpsT = fpsN = 0; }
  const playing = G.state === 'play', live = G.state !== 'pause';
  if (live) {
    Waves.t += dt; Waves.cx = boat.x; Waves.cz = boat.z; ocean.U.uWT.value = Waves.t; ocean.U.uC.value.set(boat.x, boat.z); ocean.U.time.value += dt * 0.55;
    ocean.water.position.set(boat.x, 0, boat.z);
    envUpdate(dt, playing);
    const inp = playing && G.intro < 1.6 && !G.career.blocking() ? readInput() : { throttle: 0, rudder: 0 };
    boat.update(dt, inp, world, E);
    for (const p of G.parked) { p.t += dt; const h = Waves.height(p.x, p.z); p.root.position.y = h; p.root.rotation.z = Math.sin(p.t * 0.9 + p.x) * 0.03; }
    world.update(dt, Waves.t, E.night, boat);
    effects(dt);
    G.career.update(dt, playing);
    G.sound.update(dt, { rpm: Math.abs(boat.throttle) + (boat.boosting ? 0.4 : 0), boost: boat.boosting, type: boat.id, sail: boat.hoist > 0.5, speed: boat.speed, wind: E.wx.wind, rain: E.wx.rain, night: E.night > 0.5, nearLand: H(boat.x, boat.z) > -14, on: playing || G.state === 'over' ? 1 : 0.4 });
  }
  updateCamera(dt);
  sky.follow(camera);
  sun.position.copy(boat.root.position).addScaledVector(E.lightDir || sunDir, 200); sun.target.position.copy(boat.root.position);
  if (composer) { bloom.threshold = 12; bloom.strength = 0.25; composer.render(); } else renderer.render(scene, camera);
  G.calls = renderer.info.render.calls;
  if (G.wantShot) { G.wantShot = false; G.onShot?.(renderer.domElement); }
  if (G.frames % 10 === 0) G.career.dbg();
}
G.sim = (sec, dt = 0.05) => { for (let t = 0; t < sec; t += dt) { Waves.t += dt; Waves.cx = boat.x; Waves.cz = boat.z; Waves.sync(); boat.update(dt, { throttle: 0, rudder: 0 }, world, E); G.career.update(dt, G.state === 'play'); } G.career.dbg(); return window.__dbg; };
requestAnimationFrame(frame);
