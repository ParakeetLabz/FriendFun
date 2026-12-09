// VoxelRush shared game shell: renderer, HUD, start/game-over screens, input, best scores.
import { T } from './three-load.js?v=1';
export { T };
import { fx3d, fxAudio, buzz } from './fx.js?v=1';
import { kbMenus, kbHint, kbd, DESKTOP } from './keys.js?v=1';

export const FOOTER = ''; // copyright lives only on the hub home page
const KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'act', Enter: 'act', ShiftLeft: 'dash', ShiftRight: 'dash', KeyE: 'use', KeyQ: 'alt', KeyF: 'use' };
const EXT = { ShiftLeft: 1, ShiftRight: 1, KeyE: 1, KeyQ: 1, KeyF: 1 }; // only for games that declare a keys: hint (newer games)
const LABEL = { left: '◀', right: '▶', up: '▲', down: '▼', act: 'GO' };

export const HQ = !matchMedia('(pointer: coarse)').matches && !/Mobi|Android|iPhone|iPad/.test(navigator.userAgent);
const boxCache = {};
function boxGeo(w, h, d, bevel) {
  const m = Math.min(w, h, d), k = w + ',' + h + ',' + d + ',' + bevel;
  if (boxCache[k]) return boxCache[k];
  const g = bevel && m >= 0.12 ? new T.RoundedBoxGeometry(w, h, d, 2, Math.min(0.12, m * 0.18)) : new T.BoxGeometry(w, h, d);
  g.userData.cached = true; return (boxCache[k] = g);
}
function skyTex(hex) { // vertical gradient: lighter at the top, a touch deeper at the horizon
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d');
  const base = new T.Color(hex), top = base.clone().lerp(new T.Color(0xffffff), 0.28), low = base.clone().multiplyScalar(0.82);
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#' + top.getHexString()); gr.addColorStop(0.62, '#' + base.getHexString()); gr.addColorStop(1, '#' + low.getHexString());
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}

export function bestOf(id) { const v = localStorage.getItem('voxelrush_best_' + id); return v == null || +v === 0 ? null : +v; }

export function game(o) {
  const lower = !!o.lowerBetter;
  document.body.className = 'game-body';
  document.title = o.title + ' — VoxelRush';
  document.body.innerHTML = `
  <div id="stage"></div>
  <div class="hud"><a class="back" href="../index.html">← VoxelRush</a><span class="title">${o.title}</span><span class="score" id="score">0</span></div>
  <div class="pad ${o.padAlways ? '' : 'touch-only'}" id="pad"><div class="grp" id="padL"></div><div class="grp" id="padR"></div></div>
  <div class="over" id="over"><div class="panel">
    <h2 id="oh"></h2><div class="big" id="ob"></div><p id="op"></p><p id="obest"></p>
    <button class="btn" id="go">Play</button>${FOOTER}</div></div>
`;
  const pz = document.createElement('div'); pz.className = 'over vr-pause hide'; pz.id = 'pz';
  pz.innerHTML = '<div class="panel"><h2>Paused</h2><button class="btn" id="pzr">Resume</button><br><button class="btn" id="pzs" style="background:var(--panel2);color:var(--text)">Restart</button><br><button class="btn" id="pzq" style="background:var(--panel2);color:var(--text)">Back to VoxelRush</button></div>';
  document.body.appendChild(pz);
  const $ = id => document.getElementById(id);
  import('./social.js?v=1').then(m => m.presence(o.id)).catch(() => { });
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(HQ ? 2 : 1.5, devicePixelRatio || 1));
  const shadows = HQ && o.shadows !== false;
  if (shadows) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; }
  $('stage').appendChild(renderer.domElement);
  const scene = new T.Scene();
  scene.background = o.flatSky ? new T.Color(o.sky ?? 0x0b1020) : skyTex(o.sky ?? 0x0b1020);
  if (o.fog) scene.fog = new T.Fog(o.sky ?? 0x0b1020, o.fog[0], o.fog[1]);
  const camera = new T.PerspectiveCamera(o.fov || 55, 1, 0.1, 400);
  scene.add(new T.HemisphereLight(0xe4ecff, 0x3a3150, 1.35));
  const sun = new T.DirectionalLight(0xfff4e0, 2.1); sun.position.set(6, 14, 8); scene.add(sun, sun.target);
  const SS = o.shadowSize || 30;
  if (shadows) { sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); Object.assign(sun.shadow.camera, { left: -SS, right: SS, top: SS, bottom: -SS, near: 1, far: 120 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.camera.updateProjectionMatrix(); }
  const sunOff = new T.Vector3(18, 34, 22); sun.position.copy(sunOff);
  const fit = () => { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); G.aspect = w / h; G.onResize && G.onResize(); };

  const held = new Set(), pressFns = [], tapFns = [];
  const press = k => { if (G.state === 'play') pressFns.forEach(f => f(k)); };
  const canPause = o.pause !== false;
  function pause() { if (G.state !== 'play') return; if (!canPause || (window.__vrOnline > 0 && o.pause !== true)) return; G.state = 'pause'; held.clear(); $('pz').classList.remove('hide'); o.onPause && o.onPause(G, true); }
  function resume() { if (G.state !== 'pause') return; $('pz').classList.add('hide'); G.state = 'play'; o.onPause && o.onPause(G, false); lockPtr(); }
  function lockPtr() { if (G.wantLock && DESKTOP) { try { const p = G.renderer && G.renderer.domElement.requestPointerLock?.(); p && p.catch && p.catch(() => { }); } catch (e) { } } }
  addEventListener('keydown', e => {
    if (e.code === 'Escape' && !e.repeat) { if (G.state === 'play') { pause(); e.preventDefault(); return; } if (G.state === 'pause') { resume(); e.preventDefault(); return; } }
    if (e.code === 'KeyR' && !e.repeat && (G.state === 'pause' || G.state === 'over' || (G.state === 'play' && o.restartKey)) && !(e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) { e.preventDefault(); begin(); return; }
    if (G.state === 'pause') return;
    const k = KEYMAP[e.code] && (EXT[e.code] && typeof o.keys !== 'string' ? null : KEYMAP[e.code]); if (!k) return; e.preventDefault();
    if (G.state !== 'play') { if (k === 'act' && !e.repeat) begin(); return; }
    if (!held.has(k)) { held.add(k); press(k); }
  });
  addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) held.delete(k); });
  const mk = (grp, k) => { const b = document.createElement('button'); b.textContent = LABEL[k]; if (k === 'act') b.className = 'act'; b.setAttribute('aria-label', k);
    const dn = e => { e.preventDefault(); b.classList.add('down'); held.add(k); press(k); };
    const up = e => { e.preventDefault(); b.classList.remove('down'); held.delete(k); };
    b.addEventListener('pointerdown', dn); b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
    $(grp).appendChild(b); };
  (o.padL || []).forEach(k => mk('padL', k)); (o.padR || []).forEach(k => mk('padR', k));
  // swipe + tap on the canvas
  let sx = 0, sy = 0, st = 0;
  const cv = renderer.domElement;
  cv.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; st = performance.now(); });
  cv.addEventListener('pointerup', e => {
    if (G.state !== 'play') return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (o.swipe && Math.hypot(dx, dy) > 30) { press(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')); return; }
    if (performance.now() - st < 500) { const r = cv.getBoundingClientRect(); const nx = (e.clientX - r.left) / r.width * 2 - 1, ny = -(e.clientY - r.top) / r.height * 2 + 1; tapFns.forEach(f => f(nx, ny, e)); if (o.tapIsAct) press('act'); }
  });

  const best = () => bestOf(o.id);
  const showBest = () => { const b = best(); $('obest').textContent = b == null ? '' : 'Best: ' + (o.fmt ? o.fmt(b) : b); };
  function begin() { $('over').classList.add('hide'); $('pz').classList.add('hide'); fxAudio.sfx('select'); held.clear(); G.state = 'play'; G.setScore(0); o.start(G); lockPtr(); }
  $('go').addEventListener('click', begin);
  $('pzr').addEventListener('click', () => resume()); $('pzs').addEventListener('click', () => begin()); $('pzq').addEventListener('click', () => { location.href = '../index.html'; });
  kbMenus({ onEscMenu: m => { if (m.id === 'over' || m.id === 'pz') { if (m.id === 'pz') resume(); else location.href = '../index.html'; return true; } return false; } });
  const padKeys = new Set([...(o.padL || []), ...(o.padR || [])]);
  const hintDefault = (padKeys.has('up') || padKeys.has('down') ? '[WASD] / [Arrows] move' : padKeys.has('left') || padKeys.has('right') ? '[A][D] / [←][→] move' : '') + (padKeys.has('act') || o.tapIsAct ? ' · [Space] action' : '');
  kbHint(kbd(((o.keys || hintDefault) + (canPause ? ' · [Esc] pause' : '') + '' + ' · [M] sound').replace(/^ · /, '')));
  $('oh').textContent = o.title; $('op').innerHTML = o.howto; $('ob').textContent = ''; showBest();

  const G = {
    T, scene, camera, renderer, sun, hq: HQ, shadows, state: 'menu',
    sunFollow(x, z) { sun.target.position.set(x, 0, z); sun.position.set(x + sunOff.x, sunOff.y, z + sunOff.z); },
    shade(obj, cast = true, recv = true) { if (!shadows) return obj; obj.traverse(m => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = recv; } }); return obj; }, aspect: 1, frames: 0, scoreVal: 0,
    held: k => held.has(k), onPress: f => pressFns.push(f), onTap: f => tapFns.push(f),
    setScore(n, label) { if (n > G.scoreVal && G.state === 'play') { const el = $('score'); const now = performance.now(); if (now - (G._bump || 0) > 180) { G._bump = now; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); } } G.scoreVal = n; $('score').textContent = label ?? (o.fmt ? o.fmt(n) : n); },
    over(final, msg) {
      if (G.state !== 'play') return; G.state = 'over';
      const b = best(), better = final != null && final > 0 && (b == null || (lower ? final < b : final > b));
      if (better) localStorage.setItem('voxelrush_best_' + o.id, final);
      fxAudio.sfx(better || /win|clear|victory|you won/i.test(msg || '') ? 'win' : 'lose'); buzz(better ? [30, 40, 30] : 120); if (document.pointerLockElement) document.exitPointerLock();
      $('oh').textContent = msg || 'Game over'; $('ob').textContent = final == null ? '—' : (o.fmt ? o.fmt(final) : final) + (better ? '  NEW BEST' : '');
      $('op').textContent = ''; showBest(); $('go').textContent = 'Play again';
      import('./social.js?v=1').then(m => m.earn(o.id, final, $('op'))).catch(() => { });
      setTimeout(() => $('over').classList.remove('hide'), 350);
    },
    vox(w, h, d, color, x = 0, y = 0, z = 0, parent) {
      const m = new T.Mesh(boxGeo(w, h, d, o.bevel !== false), new T.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.02 }));
      if (shadows) { m.castShadow = h > 0.25 && w * d < 400; m.receiveShadow = true; }
      m.position.set(x, y, z); (parent || scene).add(m); return m;
    },
    clear(group) { while (group.children.length) { const c = group.children.pop(); if (c.geometry && !c.geometry.userData.cached) c.geometry.dispose(); } },
  };
  G.fx = fx3d(G); G.pause = pause; G.resume = resume;
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && G.state === 'play' && G.wantLock && canPause) pause(); });
  window.__vr = G;
  addEventListener('resize', fit); fit();
  if (o.init) o.init(G);
  let last = performance.now();
  renderer.setAnimationLoop(now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (G.state === 'play') o.update(G, dt, now / 1000);
    if (o.idle && G.state !== 'play' && G.state !== 'pause') o.idle(G, dt, now / 1000);
    G.fx._tick(G.state === 'pause' ? 0 : dt); const shk = G.fx._pre(); renderer.render(scene, camera); if (shk) G.fx._post(dt); else G.fx._post(dt); G.frames++;
  });
  return G;
}

export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = a => a[Math.floor(Math.random() * a.length)];
