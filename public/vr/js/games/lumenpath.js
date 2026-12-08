// Lumen Path — a cinematic 2.5D platformer. Guide a little paper-lantern spirit through Dusk Meadow, the Clockwork Caves
// and the Storm Spires, then outrun the fading dark in The Last Light. Entry module: renderer, post, camera, input, UI, saves.
import { T } from '../three-hq-load.js?v=1';
import { kbMenus, kbHint, kbd } from '../keys.js?v=1';
import { LEVELS as ALL_LEVELS, WORLDS } from './lumenpath-levels.js?v=1';
// v1: World 1 (Dusk Meadow) ships; later worlds stay locked until they're finished.
const LEVELS = ALL_LEVELS.filter(l => l.world === 0);
import { parseLevel, createSim, step, DT, P, starsGot } from './lumenpath-phys.js?v=1';
import { buildWorld, envFor, WSTYLE } from './lumenpath-world.js?v=1';
import { buildObjects } from './lumenpath-objs.js?v=1';
import { makeHero } from './lumenpath-hero.js?v=1';
import { audioInit, playMusic, stopMusic, sfx, setVolumes, setMuted, isMuted } from './lumenpath-audio.js?v=1';

const ID = 'lumenpath', SAVE = 'voxelrush_lumenpath_save', SET = 'voxelrush_lumenpath_settings';
const COARSE = matchMedia('(pointer: coarse)').matches, DESK = !COARSE && matchMedia('(hover:hover)').matches;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));
const fmtT = s => s == null ? '—' : `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;
// ---------- save / settings ----------
function loadSave() { try { const s = JSON.parse(localStorage.getItem(SAVE) || 'null'); if (s && s.lv) return s; } catch (e) { } return { unlocked: 0, lv: {} }; }
let save = loadSave();
const persist = () => { localStorage.setItem(SAVE, JSON.stringify(save)); localStorage.setItem('voxelrush_best_' + ID, String(totalStars())); };
const totalStars = () => Object.values(save.lv).reduce((a, l) => a + (l.stars || []).filter(Boolean).length, 0);
let settings = { gfx: 'auto', music: 0.7, sfx: 0.8 }; try { Object.assign(settings, JSON.parse(localStorage.getItem(SET) || '{}')); } catch (e) { }
const saveSettings = () => localStorage.setItem(SET, JSON.stringify(settings));
const autoQ = () => DESK ? 2 : 1;
const Q = () => settings.gfx === 'auto' ? autoQ() : ({ low: 0, medium: 1, high: 2 })[settings.gfx];
setVolumes(settings.music, settings.sfx);

// ---------- DOM ----------
document.body.className = 'game-body lp';
document.title = 'Lumen Path — VoxelRush';
const css = document.createElement('style'); css.textContent = `
.lp{font-family:ui-rounded,"SF Pro Rounded",system-ui,-apple-system,"Segoe UI",sans-serif;background:#05060c}
.lp #stage{position:fixed;inset:0}.lp #stage canvas{display:block;width:100%;height:100%}
.lp .hide{display:none!important}
.lp-top{position:fixed;top:0;left:0;right:0;display:flex;align-items:center;gap:8px;padding:10px 12px;padding-top:max(10px,env(safe-area-inset-top));z-index:6;pointer-events:none}
.lp-top>*{pointer-events:auto}
.lp-chip{background:rgba(12,14,28,.55);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid rgba(255,220,160,.18);border-radius:12px;padding:7px 11px;color:#fff3dc;font-weight:800;font-size:14px;font-variant-numeric:tabular-nums;white-space:nowrap}
.lp-chip a{color:inherit;text-decoration:none}
.lp-stars{display:flex;gap:4px;align-items:center}.lp-star{width:18px;height:18px;opacity:.28;transition:transform .3s cubic-bezier(.2,2,.4,1),opacity .2s}.lp-star.on{opacity:1;transform:scale(1.15)}
.lp-sp{flex:1}.lp-pbtn{cursor:pointer;border:1px solid rgba(255,220,160,.18);background:rgba(12,14,28,.55);color:#fff3dc;border-radius:12px;width:40px;height:36px;font-weight:900;font-size:14px}
.lp-ov{position:fixed;inset:0;z-index:9;display:flex;align-items:center;justify-content:center;padding:20px;background:radial-gradient(ellipse at center,rgba(8,8,20,.35),rgba(5,5,14,.78))}
.lp-ov.clear{background:linear-gradient(180deg,rgba(5,5,14,0) 40%,rgba(5,5,14,.55))}
.lp-card{background:linear-gradient(160deg,rgba(40,30,60,.86),rgba(16,14,32,.9));backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(255,210,140,.25);border-radius:22px;padding:24px 22px;max-width:420px;width:100%;color:#fff3dc;text-align:center;box-shadow:0 20px 70px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.08);animation:lpIn .35s cubic-bezier(.2,1.3,.4,1)}
@keyframes lpIn{from{transform:translateY(14px) scale(.96);opacity:0}}
.lp-card h2{font-size:26px;margin:0 0 6px;letter-spacing:.3px}.lp-card p{color:#d8c8b0;font-size:14px;line-height:1.5;margin:6px 0}
.lp .btn,.lp-b{display:block;width:100%;margin:10px 0 0;border:0;border-radius:14px;padding:13px 18px;font:900 17px ui-rounded,system-ui,sans-serif;cursor:pointer;color:#2a1400;background:linear-gradient(180deg,#ffd27a,#ff9d3c);box-shadow:0 6px 18px rgba(255,140,40,.3),inset 0 -2px 0 rgba(0,0,0,.15);transition:transform .1s,filter .15s}
.lp-b{background:rgba(255,255,255,.08);color:#fff3dc;box-shadow:inset 0 0 0 1px rgba(255,220,160,.2)}
.lp .btn:hover,.lp-b:hover{filter:brightness(1.12);transform:translateY(-1px)}.lp .btn:active,.lp-b:active{transform:scale(.97)}
.lp-title{position:fixed;inset:0;z-index:8;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:20px;background:radial-gradient(ellipse at 50% 60%,rgba(0,0,0,0),rgba(5,4,12,.55))}
.lp-logo{font-size:clamp(44px,9vw,92px);font-weight:900;letter-spacing:1px;color:#fff6e2;text-shadow:0 0 18px rgba(255,170,70,.85),0 0 60px rgba(255,120,40,.55),0 4px 0 rgba(90,40,10,.6);margin:0;line-height:1;text-align:center}
.lp-sub{color:#ffe2b0;opacity:.85;font-weight:700;margin:10px 0 22px;letter-spacing:2px;text-transform:uppercase;font-size:13px;text-align:center}
.lp-menu{width:min(320px,86vw)}
.lp-back{position:fixed;left:12px;top:max(10px,env(safe-area-inset-top));z-index:10}
.lp-map{max-width:880px}.lp-worlds{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-top:10px;text-align:left}
.lp-w{border-radius:16px;padding:10px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04)}.lp-w h3{margin:0 0 6px;font-size:14px;letter-spacing:.5px}
.lp-lv{display:flex;align-items:center;gap:8px;width:100%;margin:5px 0;border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.25);color:#fff3dc;border-radius:11px;padding:8px 9px;font:800 13px ui-rounded,system-ui,sans-serif;cursor:pointer;text-align:left}
.lp-lv:disabled{opacity:.38;cursor:default}.lp-lv .n{min-width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.1);font-size:12px}
.lp-lv .s{margin-left:auto;color:#ffd36a;letter-spacing:1px;font-size:12px;white-space:nowrap}.lp-lv:not(:disabled):hover{border-color:#ffc870}
.lp-card.wide{max-width:900px;max-height:88vh;overflow:auto}
.lp-res-stars{display:flex;justify-content:center;gap:10px;margin:8px 0 4px}.lp-res-stars svg{width:56px;height:56px;opacity:.2;transform:scale(.6);transition:all .45s cubic-bezier(.2,2,.4,1)}.lp-res-stars svg.on{opacity:1;transform:scale(1)}
.lp-row{display:flex;justify-content:space-between;padding:6px 4px;border-bottom:1px solid rgba(255,255,255,.07);font-weight:700;font-size:15px}.lp-row b{color:#ffd36a}
.lp-cardtitle{position:fixed;left:0;right:0;top:22%;z-index:7;text-align:center;pointer-events:none;color:#fff6e2;transition:opacity .6s}
.lp-cardtitle .w{font-size:13px;letter-spacing:4px;text-transform:uppercase;opacity:.8}.lp-cardtitle .t{font-size:clamp(30px,6vw,56px);font-weight:900;text-shadow:0 0 24px rgba(255,170,70,.7)}
.lp-fade{position:fixed;inset:0;z-index:11;background:#05050c;pointer-events:none;transition:opacity .45s;opacity:1}
.lp-prompt{position:fixed;z-index:6;pointer-events:none;transform:translate(-50%,-100%);background:rgba(10,10,20,.7);color:#fff3dc;border:1px solid #ffd27a;border-radius:9px;padding:3px 8px;font:900 13px ui-rounded,system-ui,sans-serif;animation:lpBob 1s ease-in-out infinite alternate}
@keyframes lpBob{to{transform:translate(-50%,-115%)}}
.lp-touch{position:fixed;left:0;right:0;bottom:0;z-index:6;pointer-events:none;padding:0 14px max(16px,env(safe-area-inset-bottom));display:flex;justify-content:space-between;align-items:flex-end}
.lp-touch .g{display:flex;gap:10px;align-items:flex-end;pointer-events:auto}
.lp-tb{width:68px;height:68px;border-radius:50%;border:1.5px solid rgba(255,220,160,.35);background:rgba(20,18,36,.42);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);color:#fff3dc;font:900 22px ui-rounded,system-ui,sans-serif;touch-action:none;user-select:none;-webkit-user-select:none}
.lp-tb.big{width:84px;height:84px;background:rgba(255,160,60,.42)}.lp-tb.sm{width:54px;height:54px;font-size:16px}.lp-tb.down{background:rgba(255,210,120,.7);color:#2a1400}
.lp-tb.use{position:absolute;right:20px;bottom:calc(max(16px,env(safe-area-inset-bottom)) + 100px);background:rgba(120,230,255,.5)}
@media (hover:hover) and (pointer:fine){.lp-touch{display:none!important}}
.lp-opt{display:flex;gap:6px;margin-top:8px}.lp-opt .lp-b{margin:0;padding:10px 6px;font-size:14px}.lp-opt .lp-b.on{background:linear-gradient(180deg,#ffd27a,#ff9d3c);color:#2a1400}
.lp-keys{text-align:left;font-size:14px;line-height:1.9;color:#eadcc6}.lp-keys kbd{background:#2a2440;border:1px solid #5a4a80;border-bottom-width:2px;border-radius:5px;padding:0 6px;font:800 12px system-ui;color:#fff}
.lp-rot{font-size:12px;opacity:.7;margin-top:10px}
#stage::after{content:'';position:fixed;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,transparent 55%,rgba(0,0,0,.42) 100%);z-index:1}
`;
document.head.appendChild(css);
const STAR_SVG = c => `<svg viewBox="0 0 24 24" class="${c}"><path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 9.2l7.1-.6z" fill="#ffd36a" stroke="#a8641a" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
document.body.innerHTML = `<div id="stage"></div>
<div class="lp-top hide" id="hud"><span class="lp-chip"><a href="../index.html">← VoxelRush</a></span><span class="lp-chip" id="hLv"></span><span class="lp-sp"></span>
<span class="lp-chip" id="hOrb" style="color:#9ff6ff"></span><span class="lp-chip lp-stars" id="hStars">${STAR_SVG('lp-star').repeat(3)}</span><span class="lp-chip" id="score">0:00.00</span><button class="lp-pbtn" id="pbtn" aria-label="Pause">II</button></div>
<a class="lp-chip lp-back" id="tback" href="../index.html">← VoxelRush</a>
<div class="lp-title" id="title"><h1 class="lp-logo">Lumen Path</h1><div class="lp-sub">a little light's long way home</div>
<div class="lp-menu kb-menu"><button class="btn" id="go">Play</button><button class="lp-b" id="bMap">Level Map</button><button class="lp-b" id="bSet">Settings</button><button class="lp-b" id="bHow">How to Play</button></div><div class="lp-sub" id="tStars" style="margin-top:14px"></div></div>
<div class="lp-ov hide" id="ovMap"><div class="lp-card wide lp-map kb-menu"><h2>Level Map</h2><p id="mapSum"></p><div class="lp-worlds" id="mapW"></div><button class="lp-b" id="mapBack">Back</button></div></div>
<div class="lp-ov hide" id="ovSet"><div class="lp-card kb-menu"><h2>Settings</h2><p>Graphics</p><div class="lp-opt" id="gOpt"></div><p style="margin-top:14px">Sound</p>
<button class="lp-b" id="sMus"></button><button class="lp-b" id="sSfx"></button><button class="lp-b" id="sMute"></button><button class="btn" id="setBack">Done</button></div></div>
<div class="lp-ov hide" id="ovHow"><div class="lp-card kb-menu"><h2>How to Play</h2><div class="lp-keys">${DESK ? '<kbd>←</kbd><kbd>→</kbd> or <kbd>A</kbd><kbd>D</kbd> run<br><kbd>Space</kbd> jump · hold in the air to <b>glide</b><br>Jump into a wall to <b>wall-jump</b> · hug a ledge to <b>grab</b><br><kbd>Shift</kbd> dash (hold <kbd>↑</kbd> to dash up)<br><kbd>E</kbd> / <kbd>X</kbd> light a lamp · <kbd>↓</kbd>+<kbd>Space</kbd> drop through planks<br><kbd>Esc</kbd> pause · <kbd>R</kbd> restart · <kbd>M</kbd> mute' : 'Left buttons: run (◀ ▶) and aim up (▲)<br>Big button: jump · hold in the air to <b>glide</b><br>Jump into walls to wall-jump · ledges grab you<br>Dash button: quick burst (hold ▲ to dash up)<br>Blue button near lamps: light them'}</div>
<p>Collect the 3 hidden stars in every level. Light orbs open doors. Glowing blocks only exist while a lamp is lit. Updrafts carry you when you glide. Spikes, thorns and pits send you back to the last lantern.</p><button class="btn" id="howBack">Got it</button></div></div>
<div class="lp-ov hide" id="ovPause"><div class="lp-card kb-menu"><h2>Paused</h2><button class="btn" id="pzR">Resume</button><button class="lp-b" id="pzS">Restart level</button><button class="lp-b" id="pzSet">Settings</button><button class="lp-b" id="pzM">Level Map</button><button class="lp-b" id="pzQ">Back to VoxelRush</button></div></div>
<div class="lp-ov clear hide" id="ovRes"><div class="lp-card kb-menu"><h2 id="rT">Level Complete</h2><div class="lp-res-stars" id="rS">${STAR_SVG('').repeat(3)}</div>
<div class="lp-row"><span>Time</span><b id="rTime"></b></div><div class="lp-row"><span>Best</span><b id="rBest"></b></div><div class="lp-row"><span>Stars found</span><b id="rStars"></b></div><div class="lp-row"><span>Retries</span><b id="rDeaths"></b></div><p id="rMsg"></p>
<button class="btn" id="rNext">Next level</button><button class="lp-b" id="rRetry">Play again</button><button class="lp-b" id="rMap">Level Map</button></div></div>
<div class="lp-cardtitle" id="ctitle" style="opacity:0"><div class="w" id="ctW"></div><div class="t" id="ctT"></div></div>
<div class="lp-prompt hide" id="prompt">${DESK ? 'E' : 'Use'}</div>
<div class="lp-touch hide" id="pad"><div class="g"><button class="lp-tb" data-k="l">◀</button><div style="display:flex;flex-direction:column;gap:8px;align-items:center"><button class="lp-tb sm" data-k="u">▲</button><button class="lp-tb" data-k="r">▶</button></div></div>
<div class="g"><button class="lp-tb" data-k="dash">⟫</button><button class="lp-tb big" data-k="jump">⤒</button></div><button class="lp-tb use hide" id="useBtn" data-k="use">✦</button></div>
<div class="lp-fade" id="fade"></div>`;
const $ = id => document.getElementById(id);
kbMenus({});
const showOv = id => { for (const o of ['ovMap', 'ovSet', 'ovHow', 'ovPause', 'ovRes']) $(o).classList.toggle('hide', o !== id); };

// ---------- renderer ----------
const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = T.ACESFilmicToneMapping; renderer.outputColorSpace = T.SRGBColorSpace;
renderer.shadowMap.type = T.PCFSoftShadowMap;
$('stage').appendChild(renderer.domElement);
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(36, 1, 0.1, 1200);
let composer = null, bloom = null, bokeh = null, fxaa = null, curQ = -1;
function setupQuality() {
  const q = Q(); curQ = q;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q === 2 ? 2 : q === 1 ? 1.5 : 1));
  renderer.shadowMap.enabled = q >= 1;
  if (composer) { composer.dispose(); composer = null; }
  if (q >= 1) {
    composer = new T.EffectComposer(renderer); composer.addPass(new T.RenderPass(scene, camera));
    bloom = new T.UnrealBloomPass(new T.Vector2(256, 256), 0.7, 0.55, 0.82); composer.addPass(bloom);
    bokeh = null; if (q === 2) { bokeh = new T.BokehPass(scene, camera, { focus: 18, aperture: 0.0016, maxblur: 0.006 }); composer.addPass(bokeh); }
    composer.addPass(new T.OutputPass());
    fxaa = T.FXAAPass ? new T.FXAAPass() : null; if (fxaa) composer.addPass(fxaa);
  }
  fit();
}
function fit() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  if (composer) { composer.setSize(w, h); composer.setPixelRatio(renderer.getPixelRatio()); const pr = renderer.getPixelRatio(); if (bloom) bloom.resolution.set(w * pr / 2, h * pr / 2); if (fxaa && fxaa.material && fxaa.material.uniforms.resolution) fxaa.material.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr)); } }
addEventListener('resize', fit);

// ---------- level runtime ----------
let G = null; // current level runtime
let mode = 'title'; // title | intro | play | pause | results | map
const vr = window.__vr = { state: 'menu', frames: 0 };
const cam = { x: 0, y: 0, z: 18, tx: 0, ty: 0, look: 0, shake: 0, zoom: 1, intro: 0, introDur: 3.4 };
const envCache = {};
const lightPool = [0, 1, 2].map(() => { const l = new T.PointLight(0xffffff, 0, 9, 1.8); scene.add(l); return l; });
function disposeLevel() { if (!G) return; G.world.dispose(); G.objs.dispose(); G.hero.dispose(); G = null; }
function loadLevel(idx, opts = {}) {
  const tA = performance.now(); disposeLevel(); if (Q() !== curQ) setupQuality();
  const L = LEVELS[idx], lv = parseLevel(L), sim = createSim(lv), q = Q(); const owned = (save.lv[L.id] || {}).stars;
  const world = buildWorld(T, scene, lv, q, renderer);
  const objs = buildObjects(T, scene, lv, q, sim, owned);
  const hero = makeHero(T, scene, q); hero.reset(sim.h);
  const w = L.world; if (!envCache[w]) envCache[w] = envFor(T, renderer, w); scene.environment = envCache[w]; scene.environmentIntensity = w === 1 ? 0.5 : 0.75;
  renderer.toneMappingExposure = WSTYLE[w].exp;
  if (bloom) { bloom.strength = w === 1 ? 0.9 : w === 2 ? 0.75 : 0.65; bloom.threshold = w === 1 ? 0.7 : 0.8; }
  G = { idx, L, lv, sim, world, objs, hero, acc: 0, route: null, rAt: 0, lastGust: 0, crystals: world.group.userData.crystals || [], menuOnly: !!opts.menu, glideSnd: 0 };
  const h = sim.h; cam.x = cam.tx = h.x; cam.y = cam.ty = h.y + 1.5; cam.look = 0; cam.zoom = 1;
  updateHud(true); (window.__lpT = window.__lpT || []).push([L.id, Math.round(performance.now() - tA)]);
  return G;
}
function startLevel(idx, skipIntro) {
  audioInit(); fadeOut(() => {
    loadLevel(idx); setMode('intro'); cam.intro = skipIntro ? cam.introDur : 0; playMusic(LEVELS[idx].world);
    $('ctW').textContent = (LEVELS[idx].world < 3 ? 'World ' + (LEVELS[idx].world + 1) + ' · ' : '') + WORLDS[LEVELS[idx].world].name; $('ctT').textContent = (LEVELS[idx].id === 'F' ? '' : LEVELS[idx].id + '  ') + LEVELS[idx].name; $('ctitle').style.opacity = 1;
    setTimeout(() => $('ctitle').style.opacity = 0, 2600);
    fadeIn();
  });
}
function fadeOut(cb) { $('fade').style.opacity = 1; setTimeout(cb, 380); }
function fadeIn() { setTimeout(() => $('fade').style.opacity = 0, 60); }
function setMode(m) {
  mode = m; vr.state = m === 'play' || m === 'intro' ? 'play' : m === 'pause' ? 'pause' : m === 'results' ? 'over' : 'menu';
  $('hud').classList.toggle('hide', !(m === 'play' || m === 'intro' || m === 'pause'));
  $('pad').classList.toggle('hide', !(m === 'play' || m === 'intro'));
  $('title').classList.toggle('hide', m !== 'title'); $('tback').classList.toggle('hide', m !== 'title');
  if (m === 'play' || m === 'intro') { showOv(null); kbHint(kbd('[←][→] run · [Space] jump / hold to glide · [Shift] dash · [E] lamp · [Esc] pause · [R] restart')); }
  else kbHint('');
  if (m !== 'play') $('prompt').classList.add('hide');
}
// ---------- input ----------
const held = { l: 0, r: 0, u: 0, d: 0, jump: 0, dash: 0, use: 0 };
const KEY = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', Space: 'jump', KeyZ: 'jump', KeyK: 'jump', ShiftLeft: 'dash', ShiftRight: 'dash', KeyC: 'dash', KeyJ: 'dash', KeyX: 'use', KeyE: 'use', KeyF: 'use' };
addEventListener('keydown', e => {
  audioInit();
  if (e.code === 'KeyM') { setMuted(!isMuted()); return; }
  if (e.code === 'Escape') { if (mode === 'play' || mode === 'intro') { pause(); e.preventDefault(); return; } if (mode === 'pause' && $('ovSet').classList.contains('hide')) { resume(); e.preventDefault(); return; }
    if (!$('ovSet').classList.contains('hide') || !$('ovHow').classList.contains('hide') || !$('ovMap').classList.contains('hide')) { closeSub(); e.preventDefault(); return; } }
  if (mode === 'play' || mode === 'intro') {
    if (e.code === 'KeyR') { restart(); return; }
    const k = KEY[e.code]; if (k) { held[k] = 1; e.preventDefault(); if (mode === 'intro') skipIntro(); }
  }
});
addEventListener('keyup', e => { const k = KEY[e.code]; if (k) held[k] = 0; });
addEventListener('blur', () => { for (const k in held) held[k] = 0; });
for (const b of document.querySelectorAll('.lp-tb')) { const k = b.dataset.k;
  const dn = e => { e.preventDefault(); audioInit(); held[k] = 1; b.classList.add('down'); if (mode === 'intro') skipIntro(); try { navigator.vibrate && navigator.vibrate(6); } catch (_) { } };
  const up = e => { e.preventDefault(); held[k] = 0; b.classList.remove('down'); };
  b.addEventListener('pointerdown', dn); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up); }
// swipe-free: tapping the game area while in intro skips it
$('stage').addEventListener('pointerdown', () => { audioInit(); if (mode === 'intro') skipIntro(); });
function skipIntro() { if (cam.intro < cam.introDur - 0.3) cam.intro = cam.introDur - 0.3; }
function pause() { if (!G) return; setMode('pause'); showOv('ovPause'); sfx('uiback'); }
function resume() { setMode(cam.intro < cam.introDur ? 'intro' : 'play'); for (const k in held) held[k] = 0; sfx('ui'); }
function restart() { if (!G) return; const i = G.idx; loadLevel(i); setMode('play'); cam.intro = cam.introDur; sfx('respawn'); }
let subFrom = null;
function closeSub() { showOv(null); if (subFrom === 'pause') { showOv('ovPause'); } sfx('uiback'); subFrom = null; }
$('pbtn').onclick = pause; $('pzR').onclick = resume; $('pzS').onclick = () => { showOv(null); restart(); };
$('pzSet').onclick = () => { subFrom = 'pause'; openSettings(); }; $('pzM').onclick = () => openMap(); $('pzQ').onclick = () => location.href = '../index.html';
$('go').onclick = () => { sfx('ui'); startLevel(nextLevel()); };
$('bMap').onclick = () => openMap(); $('bSet').onclick = () => { subFrom = 'title'; openSettings(); }; $('bHow').onclick = () => { subFrom = 'title'; showOv('ovHow'); };
$('howBack').onclick = closeSub; $('mapBack').onclick = () => { showOv(null); if (mode === 'pause') showOv('ovPause'); else if (mode === 'results') showOv('ovRes'); sfx('uiback'); };
$('setBack').onclick = closeSub;
$('rNext').onclick = () => { sfx('ui'); const n = G.idx + 1; if (n < LEVELS.length) startLevel(n); else toTitle(); };
$('rRetry').onclick = () => { sfx('ui'); startLevel(G.idx, true); }; $('rMap').onclick = () => openMap();
function nextLevel() { for (let i = 0; i < LEVELS.length; i++) if (!save.lv[LEVELS[i].id]?.done) return Math.min(i, save.unlocked); return 0; }
function toTitle() { fadeOut(() => { titleScene(); fadeIn(); }); }
function openMap() {
  sfx('ui'); const ws = $('mapW'); ws.innerHTML = '';
  WORLDS.slice(0, 1).forEach((w, wi) => { const d = document.createElement('div'); d.className = 'lp-w'; d.style.background = `linear-gradient(160deg, ${w.c}22, rgba(0,0,0,.2))`; d.innerHTML = `<h3 style="color:${w.c}">${wi < 3 ? 'World ' + (wi + 1) + ' · ' : ''}${w.name}</h3>`;
    LEVELS.forEach((L, i) => { if (L.world !== wi) return; const s = save.lv[L.id] || {}; const b = document.createElement('button'); b.className = 'lp-lv'; b.disabled = i > save.unlocked;
      const st = s.stars || [], n = st.filter(Boolean).length; b.innerHTML = `<span class="n" style="${s.done ? `background:${w.c};color:#1a1008` : ''}">${L.id === 'F' ? '✦' : L.id}</span><span>${L.name}${s.best ? `<br><small style="opacity:.7">${fmtT(s.best)}</small>` : ''}</span><span class="s">${i > save.unlocked ? 'locked' : '★'.repeat(n) + '☆'.repeat(3 - n)}</span>`;
      b.onclick = () => { showOv(null); startLevel(i); }; d.appendChild(b); }); ws.appendChild(d); });
  { const d = document.createElement('div'); d.className = 'lp-w'; d.style.opacity = '.6'; d.innerHTML = '<h3>More worlds coming soon</h3><p style="margin:4px 0 0">Clockwork Caves and Storm Spires are still being built.</p>'; ws.appendChild(d); }
  $('mapSum').textContent = `Stars found: ${totalStars()} / ${LEVELS.length * 3}`; showOv('ovMap');
  setTimeout(() => { const f = ws.querySelector('.lp-lv:not(:disabled)'); const all = [...ws.querySelectorAll('.lp-lv:not(:disabled)')]; (all[Math.min(all.length - 1, nextLevel())] || f)?.focus({ preventScroll: true }); }, 30);
}
function openSettings() { showOv('ovSet'); renderSettings(); sfx('ui'); }
function renderSettings() {
  const g = $('gOpt'); g.innerHTML = ''; for (const k of ['auto', 'low', 'medium', 'high']) { const b = document.createElement('button'); b.className = 'lp-b' + (settings.gfx === k ? ' on' : ''); b.textContent = k[0].toUpperCase() + k.slice(1) + (k === 'auto' ? ` (${['Low', 'Medium', 'High'][autoQ()]})` : ''); b.onclick = () => { settings.gfx = k; saveSettings(); renderSettings(); applyQuality(); }; g.appendChild(b); }
  $('sMus').textContent = 'Music: ' + Math.round(settings.music * 100) + '%'; $('sSfx').textContent = 'Effects: ' + Math.round(settings.sfx * 100) + '%'; $('sMute').textContent = isMuted() ? 'Sound: Off (M)' : 'Sound: On (M)';
}
const STEPS = [0, 0.3, 0.5, 0.7, 1];
$('sMus').onclick = () => { settings.music = STEPS[(STEPS.indexOf(settings.music) + 1) % STEPS.length] ?? 0.7; setVolumes(settings.music, settings.sfx); saveSettings(); renderSettings(); };
$('sSfx').onclick = () => { settings.sfx = STEPS[(STEPS.indexOf(settings.sfx) + 1) % STEPS.length] ?? 0.8; setVolumes(settings.music, settings.sfx); saveSettings(); renderSettings(); sfx('star'); };
$('sMute').onclick = () => { setMuted(!isMuted()); renderSettings(); };
function applyQuality() { if (Q() === curQ) return; setupQuality(); if (G) { const i = G.idx, m = mode, wasMenu = G.menuOnly; loadLevel(i, { menu: wasMenu }); if (!wasMenu) { cam.intro = cam.introDur; } mode = m; } }
// ---------- HUD ----------
let hudStars = -1, hudOrb = -1;
function updateHud(force) { if (!G) return; const s = G.sim;
  $('hLv').textContent = (G.L.id === 'F' ? '' : G.L.id + ' · ') + G.L.name; $('score').textContent = fmtT(s.time);
  const n = s.starGot.map(Boolean); const key = n.join(); if (force || key !== hudStars) { hudStars = key; [...$('hStars').children].forEach((e, i) => e.classList.toggle('on', !!n[i])); }
  if (force || s.carried !== hudOrb) { hudOrb = s.carried; $('hOrb').classList.toggle('hide', !G.lv.orbs.length); $('hOrb').textContent = '◉ ' + s.carried; } }
// ---------- results ----------
function finishLevel() {
  const s = G.sim, L = G.L, prev = save.lv[L.id] || { stars: [false, false, false] }; const got = s.starGot.slice(0, 3);
  const merged = [0, 1, 2].map(i => !!(prev.stars && prev.stars[i]) || !!got[i]); const best = prev.best ? Math.min(prev.best, s.time) : s.time; const newBest = !prev.best || s.time < prev.best;
  save.lv[L.id] = { done: true, stars: merged, best }; save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length - 1, G.idx + 1)); persist();
  setTimeout(() => { if (!G || G.sim !== s) return; setMode('results'); showOv('ovRes');
    $('rT').textContent = L.id === 'F' ? 'The light is home!' : 'Level Complete'; $('rTime').textContent = fmtT(s.time) + (newBest ? '  ✦ new best' : ''); $('rBest').textContent = fmtT(best);
    $('rStars').textContent = `${got.filter(Boolean).length} this run · ${merged.filter(Boolean).length}/3 total`; $('rDeaths').textContent = s.deaths;
    $('rMsg').textContent = L.id === 'F' ? `You carried the light all the way home. Total stars: ${totalStars()} / ${LEVELS.length * 3}.` : got.filter(Boolean).length < 3 ? 'Some stars are still hiding — look up, look down, look behind!' : 'Every star found. Brilliant!';
    $('rNext').textContent = G.idx + 1 < LEVELS.length ? 'Next level' : 'Back to title';
    const svgs = [...$('rS').children]; svgs.forEach(e => e.classList.remove('on')); got.forEach((g, i) => g && setTimeout(() => { svgs[i].classList.add('on'); sfx('orb'); }, 350 + i * 320));
  }, 1500);
}
// ---------- events -> juice ----------
function onEvents(evs) { const s = G.sim, h = s.h, O = G.objs;
  for (const e of evs) {
    G.hero.event(e, h);
    switch (e) {
      case 'jump': sfx('jump'); O.dust.burst(h.x, h.y + 0.05, 0, 6, 0xd8c0a0, { speed: 2, flat: 0.3, life: 0.4, size: 0.3, grav: 0 }); break;
      case 'walljump': sfx('walljump'); O.dust.burst(h.x + h.face * -0.3, h.y + 0.4, 0, 8, 0xd8c0a0, { speed: 2.5, life: 0.4, size: 0.28 }); break;
      case 'land': { const k = clamp(h.fallV / 16, 0.2, 1); sfx('land', k); O.dust.burst(h.x, h.y + 0.05, 0, Math.round(6 + k * 12), G.L.world === 1 ? 0x9ab0c8 : 0xd8c0a0, { speed: 2 + k * 3, flat: 0.25, life: 0.5, size: 0.32, grav: 0.5 }); if (k > 0.75) cam.shake = Math.max(cam.shake, 0.15); break; }
      case 'dash': sfx('dash'); O.glow.burst(h.x, h.y + 0.45, 0, 14, 0xffc070, { speed: 3, life: 0.35, size: 0.2, grav: 0 }); cam.shake = Math.max(cam.shake, 0.12); break;
      case 'star': sfx('star'); O.glow.burst(h.x, h.y + 0.6, 0.2, 40, 0xffe080, { speed: 6, life: 0.9, size: 0.26, grav: -2 }); cam.shake = 0.1; buzz(20); break;
      case 'orb': sfx('orb'); O.glow.burst(h.x, h.y + 0.6, 0.2, 26, 0x9ff8ff, { speed: 4, life: 0.7, size: 0.22, grav: 0 }); break;
      case 'door': sfx('door'); cam.shake = 0.25; buzz(30); break;
      case 'checkpoint': sfx('checkpoint'); break;
      case 'lamp': sfx('lamp'); break; case 'lampoff': sfx('lampoff'); break;
      case 'die': sfx('die'); O.glow.burst(h.x, h.y + 0.45, 0.2, 46, 0xffb060, { speed: 5, life: 0.8, size: 0.24, grav: -1 }); O.dust.burst(h.x, h.y + 0.45, 0.2, 14, 0x403040, { speed: 3, life: 0.8, size: 0.4, grav: 0 }); cam.shake = 0.35; buzz([30, 30, 40]); break;
      case 'respawn': sfx('respawn'); G.hero.reset(s.h); O.glow.burst(s.h.x, s.h.y + 0.5, 0.2, 30, 0xffd080, { speed: 2.5, life: 0.7, size: 0.2, grav: 3 }); break;
      case 'bounce': sfx('bounce'); O.bloomHit(h.x, h.y); break;
      case 'crumble': sfx('crumble'); break; case 'creak': sfx('creak'); break; case 'grab': sfx('grab'); break; case 'climb': sfx('step'); break;
      case 'win': sfx('win'); O.glow.burst(h.x, h.y + 0.8, 0.3, 80, 0xffe0a0, { speed: 7, life: 1.4, size: 0.3, grav: -1 }); finishLevel(); break;
    }
  } }
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { } };
// ---------- per-frame ----------
let lastT = performance.now(); let time = 0, fpsAcc = 0, fpsN = 0, fps = 0; const proj = new T.Vector3();
const DBG = { fast: 0 };
function frame() {
  requestAnimationFrame(frame);
  const nowT = performance.now(); let dt = Math.min((nowT - lastT) / 1000, 0.05); lastT = nowT; time += dt; vr.frames++;
  fpsAcc += dt; fpsN++; if (fpsAcc > 1) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
  if (!G) { render(); return; }
  const s = G.sim, h = s.h;
  if (mode === 'play') {
    // physics (fixed step); debug route playback steps deterministically per frame
    if (G.route) { for (let k = 0; k < (DBG.fast || 16) && G.route && !s.won; k++) { const a = G.route[G.rAt]; if (a == null) { G.route = null; break; } step(s, a); G.rAt++; onEvents(s.ev); } }
    else { G.acc += dt; let n = 0; while (G.acc >= DT && n < 12) { step(s, held); G.acc -= DT; n++; onEvents(s.ev); } if (n >= 12) G.acc = 0; }
    if (h.glide && !G.glideSnd) { sfx('glide'); G.glideSnd = 0.4; } G.glideSnd = Math.max(0, G.glideSnd - dt); if (!h.glide) G.glideSnd = 0;
    if (G.L.gust && s.gustWarn && !G.lastGust) { sfx('gust'); } G.lastGust = s.gustWarn || s.gust ? 1 : 0;
    if (G.world.lightning && G.world.lightning.struck) { G.world.lightning.struck = false; sfx('thunder', 0.3 + Math.random() * 0.8); cam.shake = Math.max(cam.shake, 0.08); }
    updateHud();
  } else if (mode === 'intro') { cam.intro += dt; if (cam.intro >= cam.introDur) setMode('play'); }
  else if (mode === 'title' || G.menuOnly) { idleDemo(dt); }
  // hero + world
  const ctx = { won: s.won, wind: s.gust * 2, gust: s.gust, gustDir: G.L.gust ? G.L.gust.dir : -1, camX: cam.x, camY: cam.y, viewW: cam.viewW, vents: G.world.vents, onStep: () => { sfx('step'); if (Math.random() < 0.5) G.objs.dust.spawn(h.x - h.face * 0.2, h.y + 0.05, 0, -h.face * 0.6, 0.4, 0, 0.35, 0.2, G.L.world === 1 ? 0x9ab0c8 : 0xc8b090, 0, 2); },
    onSlam: (x, y) => { if (Math.abs(x - h.x) < 16) { sfx('slam', clamp(1 - Math.abs(x - h.x) / 16, 0.1, 1)); cam.shake = Math.max(cam.shake, 0.22 * clamp(1 - Math.abs(x - h.x) / 12, 0, 1)); } } };
  G.hero.update(dt, h, ctx);
  if (h.wall && !h.ground && Math.random() < dt * 30) G.objs.dust.spawn(h.x + h.wall * 0.32, h.y + 0.7, 0.1, -h.wall * 0.3, 0.5, 0, 0.4, 0.15, 0xe0d0b0, -1, 1);
  if (h.glide && Math.random() < dt * 20) G.objs.glow.spawn(h.x + (Math.random() - 0.5) * 0.6, h.y + 0.7, -0.2, -h.vx * 0.2, -0.5, 0, 0.6, 0.12, 0xffd890, 0, 1);
  if (h.dash > 0) for (let k = 0; k < 2; k++) G.objs.glow.spawn(h.x, h.y + 0.45, -0.05, (Math.random() - 0.5), (Math.random() - 0.5), 0, 0.35, 0.22, 0xffb060, 0, 3);
  if (h.inDraft && Math.random() < dt * 15) G.objs.glow.spawn(h.x + (Math.random() - 0.5), h.y, 0.2, 0, 5, 0, 0.5, 0.1, 0xffffff, 0, 0);
  if (mode === 'title') titleCam(dt); else updateCamera(dt);
  G.world.update(dt, time, ctx); G.objs.update(dt, time, s, ctx);
  assignLights();
  // lamp prompt
  if (mode === 'play') { let near = null; for (const l of G.lv.lamps) if (Math.abs(l.x - h.x) < 1.4 && Math.abs(l.y - (h.y + 0.4)) < 1.5) near = l;
    $('prompt').classList.toggle('hide', !near || !DESK); $('useBtn').classList.toggle('hide', !near);
    if (near && DESK) { proj.set(near.x, near.y + 1.4, 0).project(camera); $('prompt').style.left = ((proj.x + 1) / 2 * innerWidth) + 'px'; $('prompt').style.top = ((1 - proj.y) / 2 * innerHeight) + 'px'; } }
  render();
}
function render() { if (DBG.skip && vr.frames % DBG.skip) return; if (composer) composer.render(); else renderer.render(scene, camera); }
function assignLights() { const h = G.sim.h, cands = [];
  for (const e of G.objs.emit) if (e.i > 0.01) cands.push(e);
  for (const c of G.crystals) cands.push({ x: c.x, y: c.y, c: c.c, i: 0.6 });
  cands.sort((a, b) => Math.abs(a.x - cam.x) - Math.abs(b.x - cam.x));
  lightPool.forEach((l, k) => { const e = cands[k]; if (e && Math.abs(e.x - cam.x) < 20) { l.position.set(e.x, e.y, 1.2); l.color.set(e.c); l.intensity = e.i * 14; l.distance = 9; } else l.intensity = 0; }); }
function updateCamera(dt) {
  const s = G.sim, h = s.h, lv = G.lv;
  const fovR = camera.fov * Math.PI / 360, asp = camera.aspect;
  const minH = 10.5, minW = 17;
  let dist = Math.max(minH / 2 / Math.tan(fovR), minW / 2 / (Math.tan(fovR) * asp)); dist = Math.min(dist, 34);
  // framing: lookahead in facing/velocity direction, vertical dead-zone that settles on ground height
  const lookT = clamp(h.face * 2.2 + h.vx * 0.22, -4, 4) * (G.L.chase ? 1.6 : 1);
  cam.look = damp(cam.look, lookT, 2.2, dt);
  let zoomT = 1; if (h.glide || h.inDraft) zoomT = 1.12; if (G.L.chase) zoomT = 1.1; if (s.won) zoomT = 0.72; if (Math.abs(h.vy) > 12) zoomT *= 1.05;
  cam.zoom = damp(cam.zoom, zoomT, 1.6, dt);
  const D = dist * cam.zoom; const halfH = Math.tan(fovR) * D, halfW = halfH * asp; cam.viewW = halfW * 2;
  let tx = h.x + cam.look, ty = cam.ty;
  const want = h.y + 1.2; if (h.ground || h.ledge || h.wall) ty = damp(ty, want, 4, dt); else { if (want > ty + 1.6) ty = want - 1.6; if (want < ty - 2.2) ty = want + 2.2; }
  if (h.dead > 0) { tx = cam.tx; ty = cam.ty; } cam.ty = ty; cam.tx = tx;
  // clamp to level bounds (allow seeing a bit of sky)
  const cx = clamp(tx, halfW - 2, lv.W - halfW + 2), cy = clamp(ty, halfH - 1.4, Math.max(halfH - 1.4, lv.H - halfH + (G.L.world === 1 ? 0.2 : 3)));
  cam.x = damp(cam.x, cx, 5, dt); cam.y = damp(cam.y, cy, 4, dt);
  let px = cam.x, py = cam.y + 0.6, pz = D, lx = cam.x, ly = cam.y;
  if (mode === 'intro' || (mode === 'pause' && cam.intro < cam.introDur)) { // cinematic flyover from the exit back to the hero
    const k = clamp(cam.intro / cam.introDur, 0, 1), e = k * k * (3 - 2 * k), ex = lv.exit ? lv.exit.x : lv.W;
    const sx = clamp(ex, halfW, lv.W - halfW), fx = clamp(lv.start.x + 3, halfW - 2, lv.W - halfW + 2);
    px = sx + (fx - sx) * e; py = lv.H * 0.6 + (cy + 0.6 - lv.H * 0.6) * e + Math.sin(k * Math.PI) * 2; pz = D * (1.55 - 0.55 * e); lx = px; ly = py - 0.6 - Math.sin(k * Math.PI) * 1.5;
    cam.x = fx; cam.y = cy;
  }
  cam.shake = Math.max(0, cam.shake - dt * 1.4); const sh = cam.shake * cam.shake * 1.2;
  camera.position.set(px + (Math.random() - 0.5) * sh, py + (Math.random() - 0.5) * sh, pz); camera.lookAt(lx, ly, 0);
  camera.rotation.z += Math.sin(time * 0.4) * 0.002;
  if (bokeh) bokeh.uniforms.focus.value = pz;
}
// idle "demo" for the title screen: hero idles, camera drifts slowly
function idleDemo(dt) { const s = G.sim; step(s, {}); s.time = 0; }
function titleScene() {
  stopMusic(); loadLevel(0, { menu: true }); G.menuOnly = true; setMode('title'); showOv(null);
  const n = totalStars(); $('tStars').textContent = n ? `★ ${n} / ${LEVELS.length * 3} stars` : '';
  $('go').textContent = Object.keys(save.lv).length ? 'Continue' : 'Play';
  cam.intro = cam.introDur; audioInit(); setTimeout(() => playMusic(4), 50);
}
function titleCam(dt) { const h = G.sim.h; const D = 11 + Math.sin(time * 0.15) * 1.5; camera.position.set(h.x + 2.5 + Math.sin(time * 0.2) * 3, h.y + 2.2 + Math.sin(time * 0.13) * 0.6, D); camera.lookAt(h.x + 1.5, h.y + 1.6, 0); cam.x = h.x; cam.y = h.y + 1; cam.viewW = 20; if (bokeh) bokeh.uniforms.focus.value = D; }
// ---------- debug hooks ----------
const ACTS = [[0,0,0,0,0,0,0],[0,1,0,0,0,0,0],[1,0,0,0,0,0,0],[0,1,0,0,1,0,0],[1,0,0,0,1,0,0],[0,0,0,0,1,0,0],[0,1,0,0,0,1,0],[1,0,0,0,0,1,0],[0,1,1,0,0,1,0],[1,0,1,0,0,1,0],[0,0,1,0,0,1,0],[0,0,0,0,0,0,1],[0,0,1,0,0,0,0],[0,1,0,0,1,1,0],[1,0,0,0,1,1,0],[0,1,1,0,1,1,0],[1,0,1,0,1,1,0]];
window.__dbg = {
  get mode() { return mode; }, get level() { return G && G.L.id; }, get x() { return G && +G.sim.h.x.toFixed(2); }, get y() { return G && +G.sim.h.y.toFixed(2); },
  get stars() { return G && starsGot(G.sim); }, get deaths() { return G && G.sim.deaths; }, get time() { return G && +G.sim.time.toFixed(2); }, get won() { return G && G.sim.won; },
  get fps() { return +fps.toFixed(1); }, get calls() { return renderer.info.render.calls; }, get tris() { return renderer.info.render.triangles; }, get q() { return curQ; }, get save() { return save; },
  levels: LEVELS.map(l => l.id), play(id) { const i = LEVELS.findIndex(l => l.id === id); startLevel(i, true); },
  load(id) { const i = LEVELS.findIndex(l => l.id === id); loadLevel(i); setMode('play'); cam.intro = cam.introDur; return G.L.id; },
  route(acts, fast = 16) { if (!G) return; DBG.fast = fast; G.route = acts.map(a => { const A = ACTS[a]; return { l: A[0], r: A[1], u: A[2], d: A[3], jump: A[4], dash: A[5], use: A[6] }; }).flatMap(x => Array(8).fill(x)); G.rAt = 0; return G.route.length; },
  lite(n) { DBG.skip = n; renderer.setPixelRatio(n ? 0.5 : Math.min(devicePixelRatio || 1, curQ === 2 ? 2 : curQ === 1 ? 1.5 : 1)); fit(); },
  get boot() { return window.__lpT; },
  teleport(x, y) { G.sim.h.x = x; G.sim.h.y = y; },
};
// ---------- boot ----------
setupQuality();
titleScene(); fadeIn();
requestAnimationFrame(frame);
