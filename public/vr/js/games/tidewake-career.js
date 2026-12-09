// Tidewake — Harbor career: save data, HUD, menus, touch controls, missions (deliveries, slalom, regattas, docking, photo spots), markers, test hooks.
import { kbMenus, kbHint, kbd, DESKTOP } from '../keys.js?v=1';
import { BOATS } from './tidewake-boats.js?v=1';
import { H, ISLANDS, BOUNDS, woodTex } from './tidewake-world.js?v=1';
import { Waves } from './tidewake-ocean.js?v=2';

const KEY = 'voxelrush_tidewake_save', BEST = 'voxelrush_best_tidewake';
export function loadSave() {
  const d = { coins: 0, career: 0, owned: ['skimmer'], boat: 'skimmer', photos: [], album: [], best: {}, deliveries: 0, done: 0, time: 9.5, tut: 0, settings: { gfx: 'auto', vol: 0.8, music: true, weather: 'auto' } };
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) return { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}) } }; } catch (e) { }
  return d;
}
const RANKS = [[0, 'Deckhand'], [400, 'Skipper'], [1200, 'Captain'], [3000, 'Harbor Master'], [6000, 'Legend of the Tides']];
const rankOf = c => { let r = RANKS[0]; for (const x of RANKS) if (c >= x[0]) r = x; return r; };
const CARGO = ['Fresh bread', 'Fishing nets', 'Mail sacks', 'Paint cans', 'Ice cream', 'Lantern oil', 'Seed packets', 'Postcards', 'Guitar strings', 'Kite fabric', 'Lemon crates', 'Sun hats'];
const HEAVY = ['Granite blocks', 'Ship anchor', 'Bell for the tower', 'Water tank'];

const CSS = `
#twhud{position:fixed;inset:0;pointer-events:none;z-index:5;font-family:system-ui,-apple-system,sans-serif;color:#f2fbff;text-shadow:0 1px 3px rgba(0,0,0,.45)}
#twhud.hide>*:not(#twtoast){opacity:0!important;pointer-events:none!important}
#twhud>*{transition:opacity .3s}
.twpill{background:rgba(6,22,34,.55);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);border:1px solid rgba(160,220,255,.22);border-radius:12px;padding:7px 12px;font-weight:800}
#twback{position:fixed;left:12px;top:max(10px,env(safe-area-inset-top));pointer-events:auto;color:#fff;text-decoration:none;font-size:14px}
#twright{position:fixed;right:12px;top:max(10px,env(safe-area-inset-top));display:flex;gap:8px;align-items:center}
#twcoins b{color:#ffd23f}#twcoins i{display:inline-block;width:14px;height:14px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#fff3a0,#ffc107 55%,#b37800);margin-right:6px;vertical-align:-2px;box-shadow:0 0 6px #ffc10788}
#twclock{font-size:13px;font-weight:700}
#twpause{pointer-events:auto;width:38px;height:34px;padding:0;color:#fff;font-size:15px;cursor:pointer}
#twcomp{position:fixed;left:50%;top:max(12px,env(safe-area-inset-top));transform:translateX(-50%);width:280px;height:28px;border-radius:10px}
#twmis{position:fixed;left:50%;top:calc(max(12px,env(safe-area-inset-top)) + 36px);transform:translateX(-50%);min-width:240px;max-width:min(440px,92vw);text-align:center;font-size:13px;line-height:1.35;display:none}
#twmis h4{font-size:15px;margin:0 0 2px;color:#7fe3ff;letter-spacing:.3px}#twmis .tm{font-variant-numeric:tabular-nums;color:#ffd23f;font-size:18px;font-weight:900}
#twdial{position:fixed;left:14px;bottom:52px;width:150px;height:150px}
#twmini{position:fixed;right:14px;bottom:16px;width:156px;height:156px;border-radius:50%;border:2px solid rgba(190,235,255,.5);box-shadow:0 4px 18px rgba(0,0,0,.35)}
#twprompt{position:fixed;left:50%;bottom:120px;transform:translateX(-50%);font-size:15px;font-weight:800;text-align:center;opacity:0}
#twtoast{position:fixed;left:50%;top:32%;transform:translate(-50%,-50%);font-size:22px;font-weight:900;text-align:center;opacity:0;transition:opacity .4s;letter-spacing:.3px}
#twarrow{position:fixed;width:34px;height:34px;margin:-17px 0 0 -17px;display:none}
#twflash{position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:7}
#twvig{position:fixed;inset:0;pointer-events:none;z-index:4;background:radial-gradient(ellipse at 50% 50%,transparent 58%,rgba(0,10,20,.42) 100%)}
.twov{position:fixed;inset:0;z-index:9;display:flex;align-items:center;justify-content:center;background:rgba(2,12,20,.5);padding:16px;font-family:system-ui,sans-serif;color:#eef8ff}
.twov.hide{display:none}
.twpanel{background:linear-gradient(180deg,rgba(14,42,60,.94),rgba(8,24,36,.96));border:1px solid rgba(150,215,255,.28);border-radius:20px;padding:22px;max-width:520px;width:100%;max-height:88vh;overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.5);animation:twpop .28s ease-out}
@keyframes twpop{from{transform:scale(.94) translateY(8px);opacity:0}to{transform:none;opacity:1}}
.twpanel h2{font-size:26px;margin:0 0 6px}.twpanel p{color:#a9c6d8;font-size:14px;line-height:1.5;margin:4px 0}
.twbtn{display:block;width:100%;margin:8px 0 0;padding:12px 14px;border-radius:12px;border:1px solid rgba(150,215,255,.25);background:rgba(30,70,95,.7);color:#fff;font-weight:800;font-size:15px;text-align:left;cursor:pointer}
.twbtn:hover{background:rgba(40,95,125,.85)}.twbtn.btn{background:linear-gradient(180deg,#ffb347,#ff7a1a);color:#2a1200;text-align:center;border:0;margin-top:14px;font-size:17px}
.twbtn small{display:block;font-weight:600;color:#9fc3d6;font-size:12px;margin-top:2px}.twbtn.btn small{color:#5a2a00}
.twbtn[disabled]{opacity:.45}
.twrow{display:flex;gap:8px;flex-wrap:wrap}.twrow .twbtn{flex:1 1 30%;text-align:center;width:auto}
.twbtn.on{background:#21d4c4;color:#04201d}
.twtag{display:inline-block;font-size:11px;font-weight:900;padding:2px 7px;border-radius:6px;margin-right:6px;vertical-align:1px;color:#04121c}
#twtitle{background:none;align-items:flex-end;justify-content:flex-start;padding:0 0 8vh 7vw}
#twtitle .twpanel{background:none;border:0;box-shadow:none;max-width:none;width:auto;padding:0;overflow:visible}#twtitle .twbtn{max-width:380px}#twtitle .sub{max-width:420px}
#twtitle h1{white-space:nowrap;font-size:clamp(44px,10vw,96px);font-weight:900;letter-spacing:3px;margin:0;line-height:.95;background:linear-gradient(180deg,#fff 30%,#bfe9ff);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 4px 18px rgba(0,30,60,.45))}
#twtitle .sub{font-size:16px;font-weight:700;color:#e8f6ff;margin:6px 0 16px;text-shadow:0 2px 8px rgba(0,0,0,.5)}
.medal{width:86px;height:86px;border-radius:50%;margin:10px auto;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:13px;color:#2a1a00;box-shadow:inset 0 -6px 0 rgba(0,0,0,.18),0 6px 20px rgba(0,0,0,.35)}
.big{font-size:40px;font-weight:900;color:#ffd23f;text-align:center;margin:4px 0}
.album{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px;margin-top:8px}.album figure{margin:0;font-size:11px;color:#a9c6d8}.album img{width:100%;border-radius:8px;display:block}
#twmapc{width:min(80vh,92vw);height:min(80vh,92vw);border-radius:16px;display:block;margin:6px auto}
#pad.twpad{position:fixed;inset:auto 0 0 0;height:0;pointer-events:none;z-index:6;padding:0;display:block}
#pad .lever{position:fixed;left:16px;bottom:max(24px,env(safe-area-inset-bottom));width:64px;height:190px;border-radius:32px;background:rgba(6,22,34,.5);border:1px solid rgba(160,220,255,.3);pointer-events:auto;touch-action:none}
#pad .lever .zero{position:absolute;left:8px;right:8px;top:50%;height:2px;background:rgba(255,255,255,.35)}
#pad .lever .knob{position:absolute;left:6px;width:52px;height:40px;margin-top:-20px;border-radius:14px;background:linear-gradient(180deg,#ffb347,#ff7a1a);box-shadow:0 3px 10px rgba(0,0,0,.4);top:50%}
#pad .wheel{position:fixed;right:18px;bottom:max(22px,env(safe-area-inset-bottom));width:140px;height:140px;border-radius:50%;pointer-events:auto;touch-action:none}
#pad .btns{position:fixed;right:12px;bottom:calc(max(22px,env(safe-area-inset-bottom)) + 150px);display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;width:200px;pointer-events:auto}
#pad .btns button{width:60px;height:46px;border-radius:12px;font-size:11px;font-weight:900;color:#fff;background:rgba(6,22,34,.55);border:1px solid rgba(160,220,255,.3);touch-action:none}
#pad .btns button.hot{background:linear-gradient(180deg,#ffb347,#ff7a1a);color:#2a1200;width:76px}
@media not ((hover:hover) and (pointer:fine)){#twdial{left:auto;right:50%;transform:translateX(50%);bottom:max(18px,env(safe-area-inset-bottom));width:110px;height:110px}#twmini{right:12px;top:calc(max(10px,env(safe-area-inset-top)) + 46px);bottom:auto;width:104px;height:104px}#twprompt{bottom:150px;font-size:13px;max-width:60vw}#twcomp{width:180px;top:calc(max(10px,env(safe-area-inset-top)) + 46px)}#twmis{top:calc(max(10px,env(safe-area-inset-top)) + 80px);font-size:12px;min-width:0}}
`;

export function initCareer(G, { }) {
  const { T, scene, boat, world, camera } = G, S = G.save, snd = G.sound;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const el = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); for (const k in attrs) e.setAttribute(k, attrs[k]); e.innerHTML = html; return e; };
  const persist = () => { S.time = G.env.time; try { localStorage.setItem(KEY, JSON.stringify(S)); localStorage.setItem(BEST, String(Math.floor(S.career))); } catch (e) { } };
  snd.setVol(S.settings.vol); snd.musicOn = S.settings.music;
  // ---------- HUD ----------
  const hud = el('div', { id: 'twhud' }, `
    <a id="twback" class="twpill" href="../index.html">← VoxelRush</a>
    <div id="twright"><div id="twclock" class="twpill"></div><div id="twcoins" class="twpill"><i></i><b>0</b></div><button id="twpause" class="twpill" aria-label="Pause">II</button></div>
    <canvas id="twcomp" class="twpill" width="560" height="56"></canvas>
    <div id="twmis" class="twpill"></div>
    <canvas id="twdial" width="300" height="300"></canvas>
    <canvas id="twmini" width="312" height="312"></canvas>
    <div id="twprompt" class="twpill"></div><div id="twtoast"></div>`);
  document.body.append(el('div', { id: 'twvig' }), hud, el('div', { id: 'twflash' }));
  const $ = id => document.getElementById(id);
  $('twpause').onclick = () => pause();
  const showHud = on => hud.style.display = on ? '' : 'none'; showHud(false);
  let toastT = 0; const toast = G.career_toast = (m, dur = 2.2) => { const t = $('twtoast'); t.textContent = m; t.style.opacity = 1; toastT = dur; };
  const flash = (a = 0.6) => { const f = $('twflash'); f.style.transition = 'none'; f.style.opacity = 0; if (f.animate) { f.getAnimations().forEach(x => x.cancel()); f.animate([{ opacity: a }, { opacity: 0 }], { duration: 500, easing: 'ease-out' }); } };
  let promptMsg = ''; const prompt = m => { if (m === promptMsg) return; promptMsg = m; const p = $('twprompt'); p.textContent = m; p.style.opacity = m ? 1 : 0; };
  // ---------- touch controls ----------
  const pad = el('div', { id: 'pad', class: 'pad twpad' }, `<div class="lever"><div class="zero"></div><div class="knob"></div></div><canvas class="wheel" width="280" height="280"></canvas>
    <div class="btns"><button data-b="cam">CAM</button><button data-b="map">MAP</button><button data-b="jobs">JOBS</button><button data-b="photo">PHOTO</button><button data-b="horn">HORN</button><button data-b="act" class="hot">TURBO</button></div>`);
  document.body.appendChild(pad); pad.style.display = 'none';
  const lever = pad.querySelector('.lever'), knob = pad.querySelector('.knob'), wheelC = pad.querySelector('.wheel'), actB = pad.querySelector('[data-b=act]');
  const setLever = e => { const r = lever.getBoundingClientRect(); let v = 1 - 2 * (e.clientY - r.top) / r.height; v = Math.max(-1, Math.min(1, v)); if (Math.abs(v) < 0.1) v = 0; G.touch.throttle = v; G.touch.lever = true; knob.style.top = (50 - v * 40) + '%'; };
  lever.addEventListener('pointerdown', e => { snd.init(); try { lever.setPointerCapture(e.pointerId); } catch { } setLever(e); }); lever.addEventListener('pointermove', e => { if (lever.hasPointerCapture(e.pointerId)) setLever(e); });
  let wRot = 0, wStart = null, wHeld = false;
  const ang = e => { const r = wheelC.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); };
  wheelC.addEventListener('pointerdown', e => { snd.init(); try { wheelC.setPointerCapture(e.pointerId); } catch { } wStart = ang(e); wHeld = true; });
  wheelC.addEventListener('pointermove', e => { if (!wHeld) return; const a = ang(e); let d = a - wStart; d = Math.atan2(Math.sin(d), Math.cos(d)); wStart = a; wRot = Math.max(-2.1, Math.min(2.1, wRot + d)); });
  const wUp = () => { wHeld = false; }; wheelC.addEventListener('pointerup', wUp); wheelC.addEventListener('pointercancel', wUp);
  pad.querySelectorAll('.btns button').forEach(b => { b.addEventListener('pointerdown', e => { e.preventDefault(); snd.init(); const k = b.dataset.b;
    if (k === 'act') { G.touch.act = true; G.touch.actPressed = true; } else if (k === 'cam') G.cycleCam(); else if (k === 'map') openMap(); else if (k === 'jobs') openBoard('jobs'); else if (k === 'photo') snap(); else if (k === 'horn') snd.horn(); });
    b.addEventListener('pointerup', () => { if (b.dataset.b === 'act') G.touch.act = false; }); b.addEventListener('pointercancel', () => { if (b.dataset.b === 'act') G.touch.act = false; }); });
  function drawWheel() { const g = wheelC.getContext('2d'); g.clearRect(0, 0, 280, 280); g.save(); g.translate(140, 140); g.rotate(wRot);
    g.strokeStyle = 'rgba(120,80,40,.95)'; g.lineWidth = 18; g.beginPath(); g.arc(0, 0, 100, 0, 7); g.stroke(); g.strokeStyle = 'rgba(200,150,90,.9)'; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 100, 0, 7); g.stroke();
    for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.strokeStyle = 'rgba(150,100,50,.95)'; g.lineWidth = 10; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -124); g.stroke(); g.fillStyle = '#c8955a'; g.beginPath(); g.arc(0, -124, 8, 0, 7); g.fill(); }
    g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(0, 0, 20, 0, 7); g.fill(); g.restore(); }

  // ---------- overlays ----------
  const ov = (id, extra = '') => { const o = el('div', { id, class: 'twov hide kb-menu ' + extra }); document.body.appendChild(o); return o; };
  const title = ov('twtitle'), pz = ov('twpz'), board = ov('twboard'), res = ov('twres'), mapO = ov('twmap'), setO = ov('twset'), howO = ov('twhow');
  const all = [title, pz, board, res, mapO, setO, howO];
  const hideAll = () => all.forEach(o => o.classList.add('hide'));
  const open = o => { all.forEach(x => x !== o && x.classList.add('hide')); o.classList.remove('hide'); setTimeout(() => { const b = o.querySelector('.btn') || o.querySelector('button'); b && b.focus({ preventScroll: true }); }, 30); };
  kbMenus({ onEscMenu: m => { if (m === pz) { resume(); return true; } if (m === board || m === mapO) { resume(); return true; } if (m === setO || m === howO) { back(); return true; } if (m === res) { cont(); return true; } return false; } });
  let backTo = null; const back = () => { if (backTo === 'title') showTitle(); else pause(); };
  const btn = (label, sub, on, cls = '') => { const b = el('button', { class: 'twbtn ' + cls }, label + (sub ? `<small>${sub}</small>` : '')); b.onclick = () => { snd.init(); snd.click(); on(); }; return b; };
  const setState = s => { G.state = s; };
  function showTitle() {
    setState('menu'); showHud(false); pad.style.display = 'none'; G.setTime(17.7); kbHint('');
    title.innerHTML = ''; const p = el('div', { class: 'twpanel' }, `<h1>TIDEWAKE</h1><div class="sub">Harbor career on the open sea · ${rankOf(S.career)[1]} · ${Math.floor(S.coins)} coins</div>`);
    const go = btn('Set sail', S.career > 0 ? 'Continue your career' : 'Start your harbor career', start, 'btn'); go.id = 'go'; p.append(go, btn('Settings', 'Graphics, sound, weather', () => { backTo = 'title'; openSettings(); }), btn('How to play', 'Controls and jobs', () => { backTo = 'title'; openHow(); }));
    const a = el('a', { class: 'twbtn', href: '../index.html' }, '← VoxelRush'); a.style.textAlign = 'center'; p.append(a); title.append(p); open(title);
  }
  function start() {
    hideAll(); G.setTime(S.time || 9.5); setState('play'); showHud(true); pad.style.display = DESKTOP ? 'none' : '';
    G.intro = 2.6; G.camMode = 'chase'; snd.init();
    kbHint(kbd('[W/S] throttle · [A/D] steer · [Space] ' + (boat.S.sail ? 'hoist sail' : 'turbo') + ' · [C] camera · [M] map · [J] jobs · [F] photo · [H] horn · [Esc] pause'));
    if (!S.tut) { setTimeout(() => toast('Hold W to throttle, A / D to steer', 3), 1800); setTimeout(() => toast('Open the Jobs board (J) for your first delivery', 3.2), 5600); S.tut = 1; persist(); }
  }
  function pause() { if (G.state !== 'play') return; setState('pause'); backTo = null; pz.innerHTML = ''; const r = rankOf(S.career);
    const p = el('div', { class: 'twpanel' }, `<h2>Paused</h2><p>${r[1]} · Career ${Math.floor(S.career)} coins · ${S.photos.length}/${photoSpots().length} photo spots · ${S.deliveries} deliveries</p>`);
    p.append(btn('Resume', '', resume, 'btn'), btn('Jobs board', mission ? 'Current: ' + mission.def.title : 'Pick a job', () => openBoard('jobs')), btn('Boats', 'Buy and switch boats', () => openBoard('boats')), btn('Photo album', S.album.length + ' photos', () => openBoard('album')), btn('Settings', '', () => { backTo = 'pause'; openSettings(); }), btn('Main menu', '', () => { persist(); showTitle(); }));
    pz.append(p); open(pz); }
  function resume() { hideAll(); setState('play'); }
  G.career_pause = pause;
  function openSettings() { if (G.state === 'play') setState('pause'); setO.innerHTML = ''; const s = S.settings, p = el('div', { class: 'twpanel' }, `<h2>Settings</h2><p>Graphics (now: ${G.q.tier}${s.gfx === 'auto' ? ', auto' : ''}) — changing it reloads the game.</p>`);
    const row = (items, cur, on) => { const r = el('div', { class: 'twrow' }); items.forEach(([v, l]) => { const b = btn(l, '', () => on(v)); if (v === cur) b.classList.add('on'); r.append(b); }); return r; };
    p.append(row([['auto', 'Auto'], ['low', 'Low'], ['mid', 'Medium'], ['high', 'High']], s.gfx, v => { s.gfx = v; persist(); location.reload(); }));
    p.append(el('p', {}, 'Sound volume: ' + Math.round(s.vol * 100) + '%'), row([[-1, 'Quieter'], [1, 'Louder'], [0, s.music ? 'Music: On' : 'Music: Off']], null, v => { if (v) s.vol = Math.max(0, Math.min(1, s.vol + v * 0.1)); else { s.music = !s.music; snd.musicOn = s.music; } snd.setVol(s.vol); persist(); openSettings(); }));
    p.append(el('p', {}, 'Weather'), row([['auto', 'Changing'], ['calm', 'Calm'], ['choppy', 'Choppy'], ['storm', 'Storm'], ['fog', 'Fog']], s.weather, v => { s.weather = v; if (v !== 'auto') G.setWeather(v); persist(); openSettings(); }));
    p.append(el('p', {}, 'Time of day'), row([[7, 'Dawn'], [12, 'Noon'], [18.2, 'Sunset'], [22.5, 'Night']], null, v => { G.setTime(v); toast('Time set'); }));
    p.append(btn('Back', '', back, 'btn')); setO.append(p); open(setO); }
  function openHow() { if (G.state === 'play') setState('pause'); howO.innerHTML = ''; const p = el('div', { class: 'twpanel' }, `<h2>How to play</h2>
    <p><b>Drive:</b> W/S or ↑/↓ throttle, A/D or ←/→ steer. Space = turbo (Skimmer, Old Bess) or hoist/lower the sail (Windlass). Shift also boosts. On touch: throttle lever (left) and the wheel (right).</p>
    <p><b>Sailing:</b> hoist the sail and point across the wind — the wind arrow on the compass shows where it blows. Straight into the wind the sail just flaps.</p>
    <p><b>Jobs (J):</b> deliveries between docks (slow down inside the ring to load and unload), buoy slaloms against the clock, sailing regattas, and docking challenges — park gently in the glowing slip.</p>
    <p><b>Photos (F):</b> lighthouses, the sea arch, the whale and dolphins are photo spots. Get close, frame them and snap. C switches camera (chase, helm, photo orbit), V hides the HUD.</p>
    <p><b>Coins</b> unlock Old Bess (tug, heavy cargo) and Windlass (sailboat, regattas). Weather and the clock keep changing — storms bring big waves, rain and lightning. M = map, R = reset boat, H = horn.</p>`);
    p.append(btn('Got it', '', back, 'btn')); howO.append(p); open(howO); }

  // ---------- missions ----------
  const docks = world.docks, slips = world.slips;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const clearAt = (x, z) => H(x, z) < -3;
  function course(pts, w, kind) { // pts: [{x,z}] centres; gate faces travel direction
    const gates = pts.map((p, i) => { const n = pts[Math.min(pts.length - 1, i + 1)], pr = pts[Math.max(0, i - 1)], dx = n.x - pr.x, dz = n.z - pr.z; return { x: p.x, z: p.z, a: Math.atan2(dx, dz), w: p.w || w }; });
    let L = 0; for (let i = 1; i < pts.length; i++) L += dist(pts[i], pts[i - 1]); return { gates, L, kind };
  }
  function loopAround(cx, cz, rx, rz, n, w, start = -Math.PI / 2) { let k = 1; for (let tries = 0; tries < 12; tries++, k += 0.08) { const pts = []; for (let i = 0; i <= n; i++) { const a = start + i / n * Math.PI * 2; pts.push({ x: cx + Math.cos(a) * rx * k, z: cz + Math.sin(a) * rz * k }); } if (pts.every(p => clearAt(p.x, p.z))) return pts; } return null; }
  const SL = [];
  { const pts = []; for (let i = 0; i < 10; i++) pts.push({ x: i === 0 || i === 9 ? 0 : (i % 2 ? 9 : -9), z: 95 + i * 30 }); SL.push({ id: 's_harbor', name: 'Harbor Slalom', ...course(pts, 6.5, 'orange') }); }
  { let pts; for (let R = 175; R < 320; R += 10) { pts = []; for (let i = 0; i < 10; i++) { const th = -1.0 + i * 0.22, x = -470 + Math.cos(th) * R, z = 320 + Math.sin(th) * R, off = i === 0 || i === 9 ? 0 : (i % 2 ? 8 : -8); pts.push({ x: x + Math.cos(th) * off, z: z + Math.sin(th) * off }); } if (pts.every(p => clearAt(p.x, p.z))) break; } SL.push({ id: 's_palm', name: 'Palm Key Weave', ...course(pts, 6.5, 'orange') }); }
  { const A = world.arch, d = { x: Math.sin(A.a), z: Math.cos(A.a) }, pp = { x: d.z, z: -d.x }, pts = [-160, -120, -80, -40, 0, 40, 80, 120].map((s, i) => { const off = s === 0 ? 0 : (i % 2 ? 8 : -8); return { x: A.x + d.x * s + pp.x * off, z: A.z + d.z * s + pp.z * off, w: s === 0 ? 8.5 : 0 }; }); SL.push({ id: 's_arch', name: 'Arch Run', ...course(pts, 6.5, 'orange') }); }
  const RG = [];
  { const pts = loopAround(390, 215, 150, 150, 6, 14); if (pts) RG.push({ id: 'r_gull', name: 'Gull Rock Circuit', ...course(pts, 14, 'mark') }); }
  { const pts = loopAround(775, -150, 240, 210, 8, 14); if (pts) RG.push({ id: 'r_twin', name: 'Twin Sisters Cup', ...course(pts, 14, 'mark') }); }
  SL.forEach(c => { c.par = [c.L / 15.5, c.L / 12, c.L / 9]; c.reward = 0; }); RG.forEach(c => { c.par = [c.L / 7.2, c.L / 5.8, c.L / 4.4]; });
  const DK = [{ id: 'k_b2', slip: 1, limit: 120, name: 'Slip B2' }, { id: 'k_b4', slip: 3, limit: 90, name: 'Slip B4' }, { id: 'k_b5', slip: 4, limit: 70, name: 'Slip B5' }];
  let jobs = [], jobN = 0;
  function newDelivery(heavy) { let a, b; do { a = Math.floor(Math.random() * docks.length); b = Math.floor(Math.random() * docks.length); } while (a === b || dist(docks[a], docks[b]) < 250);
    const d = dist(docks[a], docks[b]); return { type: 'delivery', id: 'd' + (jobN++), from: a, to: b, heavy, cargo: heavy ? HEAVY[Math.floor(Math.random() * HEAVY.length)] : CARGO[Math.floor(Math.random() * CARGO.length)], reward: Math.round((40 + d * 0.11) * (heavy ? 1.8 : 1) / 5) * 5, d,
      title: (heavy ? 'Heavy: ' : '') + '', }; }
  function refreshJobs() { while (jobs.filter(j => !j.heavy).length < 4) jobs.push(newDelivery(false)); while (jobs.filter(j => j.heavy).length < 1) jobs.push(newDelivery(true)); jobs.forEach(j => j.title = `${j.cargo} → ${docks[j.to].name}`); }
  refreshJobs();
  let mission = null; // { def, step, t, bumps, hold, gate, prevS, started }
  G.missionState = () => mission;
  // markers
  const ringMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { uC: { value: new T.Color(0x39e0ff) }, uT: { value: 0 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform vec3 uC; uniform float uT; varying vec2 vU; void main(){ float a = (0.55 + 0.45*sin(uT*4.0 - vU.x*30.0)); gl_FragColor = vec4(uC*a*1.6, a*0.9); }' });
  const ring = new T.Mesh(new T.RingGeometry(12.5, 14, 64, 1), ringMat); ring.rotation.x = -Math.PI / 2; ring.visible = false; scene.add(ring);
  const pillarMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false, uniforms: { uC: ringMat.uniforms.uC, uT: ringMat.uniforms.uT },
    vertexShader: 'varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform vec3 uC; uniform float uT; varying float vY; void main(){ float a = (1.0 - clamp(vY/160.0,0.,1.)); a *= a; gl_FragColor = vec4(uC, a*0.5*(0.8+0.2*sin(uT*3.0))); }' });
  const pillar = new T.Mesh(new T.CylinderGeometry(1.6, 2.4, 160, 16, 1, true).translate(0, 80, 0), pillarMat); pillar.visible = false; pillar.layers.set(1); scene.add(pillar);
  const slipLine = new T.LineLoop(new T.BufferGeometry().setFromPoints([new T.Vector3(-1, 0, -1), new T.Vector3(1, 0, -1), new T.Vector3(1, 0, 1), new T.Vector3(-1, 0, 1)]), new T.LineBasicMaterial({ color: 0x5dff9a, transparent: true, opacity: 0.9 })); slipLine.visible = false; scene.add(slipLine);
  const arrow = new T.Mesh(new T.ConeGeometry(0.7, 2.2, 4).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color: 0x39e0ff, emissive: 0x39e0ff, emissiveIntensity: 1.2, roughness: 0.3 })); arrow.visible = false; arrow.layers.set(1); scene.add(arrow);
  const crateMat = new T.MeshStandardMaterial({ map: woodTex(128, [178, 128, 76]), roughness: 0.8 });
  const cargoG = new T.Group(); [[0, 0, 0, 0.9], [0.6, 0, 0.35, 0.7], [-0.5, 0, -0.3, 0.75]].forEach(([x, y, z, s]) => { const c = new T.Mesh(new T.BoxGeometry(s, s, s), crateMat); c.position.set(x, s / 2, z); c.castShadow = true; cargoG.add(c); });
  const CARGO_AT = { skimmer: [0, 0.3, -1.7], bess: [0, 1.3, -3.4], windlass: [0, 0.82, -2.3] };
  const target = () => { if (!mission) return null; const d = mission.def;
    if (d.type === 'delivery') return docks[mission.step === 0 ? d.from : d.to];
    if (d.type === 'docking') return slips[d.slip];
    return mission.course.gates[mission.gate]; };
  function setMarkers() {
    const tg = target(); ring.visible = pillar.visible = slipLine.visible = false; if (!tg) { arrow.visible = false; return; }
    const col = { delivery: 0x39e0ff, slalom: 0xff8a2a, regatta: 0xffd23f, docking: 0x5dff9a }[mission.def.type]; ringMat.uniforms.uC.value.set(col); arrow.material.color.set(col); arrow.material.emissive.set(col);
    pillar.visible = true; pillar.position.set(tg.x, 0, tg.z);
    if (mission.def.type === 'delivery') { ring.visible = true; ring.scale.setScalar(1); }
    else if (mission.def.type === 'docking') { slipLine.visible = true; slipLine.position.set(tg.x, 1.0, tg.z); slipLine.scale.set(tg.w / 2, 1, tg.l / 2); slipLine.rotation.y = tg.a; }
    else { ring.visible = true; ring.scale.setScalar(tg.w / 13); }
  }
  function accept(def) {
    if (def.type === 'delivery' && def.heavy && boat.id !== 'bess') { toast('Heavy cargo needs Old Bess (tug)'); return false; }
    if (def.type === 'regatta' && boat.id !== 'windlass') { toast('Regattas are for the Windlass sailboat'); return false; }
    cancel(true); mission = { def, step: 0, t: 0, bumps: 0, hold: 0, gate: 0, started: def.type === 'docking', prevS: null };
    if (def.type === 'slalom' || def.type === 'regatta') { mission.course = def.course; world.clearBuoys(def.course.kind); for (const g of def.course.gates) { const px = Math.cos(g.a), pz = -Math.sin(g.a); world.addBuoy(def.course.kind, g.x + px * g.w, g.z + pz * g.w); world.addBuoy(def.course.kind, g.x - px * g.w, g.z - pz * g.w); } }
    setMarkers(); resume(); toast(def.type === 'delivery' ? 'Pick up: ' + docks[def.from].name : def.type === 'docking' ? 'Park gently in ' + slips[def.slip].name : 'Head to the start gate'); snd.ding(); return true;
  }
  function cancel(silent) { if (!mission) return; if (mission.def.type === 'slalom' || mission.def.type === 'regatta') world.clearBuoys(mission.course.kind); boat.root.remove(cargoG); mission = null; setMarkers(); if (!silent) toast('Job cancelled'); }
  const fmtT = s => { const m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); };
  function finish(ok, title, lines, coins, medal) {
    coins = Math.max(0, Math.round(coins)); S.coins += coins; S.career += coins; S.done++; persist();
    const def = mission?.def; cancel(true); boat.celebrate = ok ? 2.6 : 0; if (ok) snd.win();
    setState('over'); res.innerHTML = ''; const mc = { Gold: 'radial-gradient(circle at 35% 30%,#fff6b0,#ffc107 55%,#a87400)', Silver: 'radial-gradient(circle at 35% 30%,#ffffff,#c9d3dc 55%,#7d8a96)', Bronze: 'radial-gradient(circle at 35% 30%,#ffd9b0,#cd7f32 55%,#7a4410)' }[medal];
    const p = el('div', { class: 'twpanel', style: 'text-align:center' }, `<h2>${title}</h2>${mc ? `<div class="medal" style="background:${mc}">${medal.toUpperCase()}</div>` : ''}${lines.map(l => `<p>${l}</p>`).join('')}<div class="big">+<span id="twcount">0</span></div><p>${rankOf(S.career)[1]} · career ${Math.floor(S.career)}</p>`);
    p.append(btn('Continue', '', cont, 'btn'), btn('Jobs board', '', () => openBoard('jobs'))); res.append(p); open(res);
    let n = 0; const iv = setInterval(() => { n = Math.min(coins, n + Math.max(1, Math.ceil(coins / 30))); const c = $('twcount'); if (c) c.textContent = n; if (n >= coins) clearInterval(iv); else if (n % 3 === 0) snd.coin(); }, 30);
    G.lastResult = { ok, title, coins, medal, def: def && def.id };
    if (def && def.type === 'delivery') { jobs = jobs.filter(j => j !== def); refreshJobs(); }
  }
  function cont() { hideAll(); setState('play'); }
  G.career_cont = cont;
  let mPrompt = ''; const mp = t => { mPrompt = t; };
  function missionUpdate(dt) {
    mPrompt = ''; const m = mission; if (!m) return; const d = m.def, bp = { x: boat.x, z: boat.z }, tg = target(), sp = boat.speed;
    if (m.started) m.t += dt;
    let obj = '', timer = m.started ? fmtT(m.t) : '';
    if (d.type === 'delivery') {
      const dd = dist(bp, tg), inRing = dd < 14;
      obj = (m.step === 0 ? 'Pick up ' + d.cargo + ' at ' : 'Deliver to ') + tg.name + ` · ${Math.round(dd)} m`;
      if (inRing) { if (sp < 2.5) { m.hold += dt; mp(m.step === 0 ? 'Loading… hold steady' : 'Unloading… hold steady'); } else mp('Slow down inside the ring'); } else m.hold = 0;
      if (m.hold > 1.3) { m.hold = 0;
        if (m.step === 0) { m.step = 1; m.started = true; m.t = 0; const c = CARGO_AT[boat.id]; cargoG.position.set(c[0], c[1], c[2]); boat.root.add(cargoG); snd.ding(); toast('Cargo loaded — to ' + docks[d.to].name); setMarkers(); mp(''); }
        else { const par = d.d / 9 + 20, bonus = m.t < par ? Math.round((par - m.t) * 0.8) : 0, pen = Math.min(0.5, m.bumps * 0.08); S.deliveries++; mp('');
          finish(true, 'Delivered!', [`${d.cargo} to ${tg.name} in ${fmtT(m.t)}`, bonus ? `Speed bonus +${bonus}` : 'No speed bonus this time', m.bumps ? `Bumps: ${m.bumps} (−${Math.round(pen * 100)}%)` : 'Gentle handling — no bumps'], d.reward * (1 - pen) + bonus); return; } }
    } else if (d.type === 'docking') {
      const s = slips[d.slip], dx = bp.x - s.x, dz = bp.z - s.z, ca = Math.cos(s.a), sa = Math.sin(s.a), lx = dx * ca - dz * sa, lz = dx * sa + dz * ca;
      const da = Math.abs(Math.atan2(Math.sin(boat.yaw - s.a), Math.cos(boat.yaw - s.a))), inside = Math.abs(lx) < s.w / 2 - boat.S.B * 0.35 && Math.abs(lz) < s.l / 2 - 1;
      const left = d.limit - m.t; timer = fmtT(Math.max(0, left)); obj = `Park bow-first in ${s.name} · ${Math.round(Math.hypot(dx, dz))} m`;
      if (inside) { if (sp < 0.45 && da < 0.5) { m.hold += dt; mp('Hold it… perfect'); } else mp(da >= 0.5 ? 'Straighten up' : 'Ease off — stop inside the slip'); } else m.hold = 0;
      if (m.hold > 1.2) { const coins = 90 + Math.max(0, left) * 1.2 - m.bumps * 15; mp(''); finish(true, 'Docked!', [`${s.name} in ${fmtT(m.t)}`, m.bumps ? `Bumps: ${m.bumps}` : 'Not a scratch — perfect docking'], Math.max(30, coins), m.bumps === 0 && left > d.limit * 0.4 ? 'Gold' : m.bumps <= 1 ? 'Silver' : 'Bronze'); return; }
      if (left <= 0) { mp(''); finish(false, 'Out of time', ['The harbor master waved you off. Try again!'], 5); return; }
    } else {
      const c = m.course, g = c.gates[m.gate], dvx = Math.sin(g.a), dvz = Math.cos(g.a), s = (bp.x - g.x) * dvx + (bp.z - g.z) * dvz, lat = (bp.x - g.x) * dvz - (bp.z - g.z) * dvx;
      obj = (m.started ? `Gate ${m.gate}/${c.gates.length - 1}` : 'Cross the start gate') + ` · ${Math.round(Math.hypot(bp.x - g.x, bp.z - g.z))} m` + (d.type === 'regatta' && boat.hoist < 0.5 ? ' · Space: hoist sail' : '');
      if (m.prevS !== null && m.prevS < 0 && s >= 0 && Math.abs(lat) < g.w + 0.5) {
        if (!m.started) { m.started = true; m.t = 0; snd.ding(); toast('GO!', 1); } else snd.coin();
        m.gate++; if (m.gate >= c.gates.length) { const t = m.t, par = c.par, medal = t <= par[0] ? 'Gold' : t <= par[1] ? 'Silver' : t <= par[2] ? 'Bronze' : null, prev = S.best[d.id];
          if (!prev || t < prev) S.best[d.id] = t; const base = (medal === 'Gold' ? 160 : medal === 'Silver' ? 110 : medal === 'Bronze' ? 75 : 40) * (d.type === 'regatta' ? 1.6 : 1);
          finish(true, d.type === 'regatta' ? 'Regatta finished!' : 'Slalom complete!', [`${c.name}: ${fmtT(t)}`, `Gold ${fmtT(par[0])} · Silver ${fmtT(par[1])} · Bronze ${fmtT(par[2])}`, prev && t < prev ? 'New personal best!' : prev ? 'Best: ' + fmtT(prev) : 'First finish!'], base, medal); return; }
        m.prevS = null; setMarkers(); }
      else m.prevS = s;
      if (m.started && Math.hypot(bp.x - g.x, bp.z - g.z) > 600) { mp(''); toast('Too far off course'); cancel(true); return; }
    }
    $('twmis').style.display = 'block'; $('twmis').innerHTML = `<h4>${d.title}</h4><div>${obj}</div>${timer ? `<div class="tm">${timer}</div>` : ''}`;
  }
  G.career_onBump = k => { if (mission && k > 1.6) { mission.bumps++; } };

  // ---------- photo spots ----------
  const photoSpots = () => [...world.photo, { id: 'sunset', name: 'Golden Sunset', sun: true }];
  const prj = new T.Vector3();
  function spotInView() {
    for (const s of photoSpots()) { if (S.photos.includes(s.id)) continue;
      if (s.sun) { const e = G.env.sunEl; if (e > -0.02 && e < 0.14) { camera.getWorldDirection(prj); const sd = G.env.lightDir || prj; if (prj.dot(sd) > 0.82) return s; } continue; }
      const p = s.dyn ? s.dyn() : s; if (!p) continue; const dd = Math.hypot(p.x - camera.position.x, p.z - camera.position.z); if (dd > s.range || dd < (s.minDist || 0)) continue;
      prj.set(p.x, (p.y ?? 0) + (s.dyn ? 0.5 : 0), p.z).project(camera); if (prj.z < 1 && Math.abs(prj.x) < 0.78 && Math.abs(prj.y) < 0.85) return s; }
    return null;
  }
  let viewSpot = null, spotT = 0;
  function snap() { if (G.state !== 'play') return; snd.shutter(); flash(0.85); G.wantShot = true; const s = spotInView();
    if (s) { S.photos.push(s.id); const c = s.id === 'whale' || s.id === 'dolphins' || s.id === 'sunset' ? 90 : 60; S.coins += c; S.career += c; persist(); setTimeout(() => { toast('New photo spot: ' + s.name + '  +' + c); snd.coin(); }, 300); G.lastPhoto = s.id; }
    else setTimeout(() => toast('Nice shot!'), 250); }
  G.onShot = cv => { try { const c = document.createElement('canvas'); c.width = 192; c.height = Math.round(192 * cv.height / cv.width); c.getContext('2d').drawImage(cv, 0, 0, c.width, c.height); S.album.unshift({ src: c.toDataURL('image/jpeg', 0.62), cap: (G.lastPhoto ? photoSpots().find(s => s.id === G.lastPhoto)?.name : 'Snapshot') + ' · ' + clock() }); S.album = S.album.slice(0, 12); G.lastPhoto = null; persist(); } catch (e) { } };

  // ---------- board: jobs / boats / album ----------
  function openBoard(tab) {
    if (G.state === 'play') setState('pause'); board.innerHTML = ''; const p = el('div', { class: 'twpanel' });
    const tabs = el('div', { class: 'twrow' }); [['jobs', 'Jobs'], ['boats', 'Boats'], ['album', 'Album']].forEach(([k, l]) => { const b = btn(l, '', () => openBoard(k)); if (k === tab) b.classList.add('on'); tabs.append(b); });
    p.append(el('h2', {}, tab === 'jobs' ? 'Jobs board' : tab === 'boats' ? 'Boat shed' : 'Photo album'), tabs);
    const tag = (txt, col) => `<span class="twtag" style="background:${col}">${txt}</span>`;
    if (tab === 'jobs') {
      if (mission) p.append(btn('Cancel current job', mission.def.title, () => { cancel(); resume(); }));
      jobs.forEach(j => p.append(btn(tag(j.heavy ? 'HEAVY' : 'DELIVERY', j.heavy ? '#ff9f43' : '#39e0ff') + j.title, `From ${docks[j.from].name} · ${Math.round(j.d)} m · ${j.reward} coins${j.heavy && boat.id !== 'bess' ? ' · needs Old Bess' : ''}`, () => accept(j))));
      SL.forEach(c => p.append(btn(tag('SLALOM', '#ff8a2a') + c.name, `${c.gates.length - 1} gates · gold under ${fmtT(c.par[0])}${S.best[c.id] ? ' · best ' + fmtT(S.best[c.id]) : ''}`, () => accept({ type: 'slalom', id: c.id, title: c.name, course: c }))));
      RG.forEach(c => p.append(btn(tag('REGATTA', '#ffd23f') + c.name, `Sailboat only · ${Math.round(c.L)} m loop${S.best[c.id] ? ' · best ' + fmtT(S.best[c.id]) : ''}${boat.id !== 'windlass' ? ' · needs Windlass' : ''}`, () => accept({ type: 'regatta', id: c.id, title: c.name, course: c }))));
      DK.forEach(k => p.append(btn(tag('DOCKING', '#5dff9a') + 'Park in ' + k.name, `Port Mariel marina · ${k.limit}s limit · gentle wins`, () => accept({ type: 'docking', id: k.id, title: 'Docking: ' + k.name, slip: k.slip, limit: k.limit }))));
      p.append(el('p', {}, `Photo spots found: ${S.photos.length}/${photoSpots().length} — ${photoSpots().filter(s => !S.photos.includes(s.id)).map(s => s.name).slice(0, 4).join(', ') || 'all found!'}`));
    } else if (tab === 'boats') {
      p.append(el('p', {}, `You have <b style="color:#ffd23f">${Math.floor(S.coins)}</b> coins.`));
      for (const id in BOATS) { const B = BOATS[id], own = S.owned.includes(id);
        p.append(btn(`${B.name} <span style="opacity:.7">· ${B.kind}</span>`, `${B.desc} ${own ? (boat.id === id ? '· On the water' : '· Owned — tap to switch') : '· ' + B.price + ' coins'}`, () => {
          if (!own) { if (S.coins < B.price) { toast('Not enough coins yet'); return; } S.coins -= B.price; S.owned.push(id); snd.win(); toast(B.name + ' is yours!'); }
          if (boat.id !== id) { cancel(true); boat.setType(id); S.boat = id; boat.place(boat.x, boat.z, boat.yaw); kbHint(kbd('[W/S] throttle · [A/D] steer · [Space] ' + (boat.S.sail ? 'hoist sail' : 'turbo') + ' · [C] camera · [M] map · [J] jobs · [F] photo · [H] horn · [Esc] pause')); actB.textContent = boat.S.sail ? 'SAIL' : 'TURBO'; }
          persist(); openBoard('boats'); })); }
    } else {
      if (!S.album.length) p.append(el('p', {}, 'No photos yet — press F (or PHOTO) to snap. Discover lighthouses, the sea arch, the whale and dolphins!'));
      else p.append(el('div', { class: 'album' }, S.album.map(a => `<figure><img src="${a.src}" alt=""><figcaption>${a.cap}</figcaption></figure>`).join('')));
    }
    p.append(btn('Back to the sea', '', resume, 'btn')); board.append(p); open(board);
  }

  // ---------- map ----------
  function openMap() {
    if (G.state === 'play') setState('pause'); mapO.innerHTML = ''; const p = el('div', { class: 'twpanel', style: 'max-width:none;width:auto;padding:12px;text-align:center' });
    const c = el('canvas', { id: 'twmapc', width: 900, height: 900 }); p.append(c); drawMap(c.getContext('2d'), 900, null, 1); p.append(btn('Close map', '', resume, 'btn')); mapO.append(p); open(mapO);
  }
  const w2m = (x, z, N) => [((x - BOUNDS.x) / BOUNDS.size + 0.5) * N, ((z - BOUNDS.z) / BOUNDS.size + 0.5) * N];
  function drawMap(g, N, center, zoom) {
    g.save(); g.clearRect(0, 0, N, N);
    if (center) { g.translate(N / 2, N / 2); g.scale(zoom, zoom); const [cx, cy] = w2m(center.x, center.z, N); g.translate(-cx, -cy); }
    g.imageSmoothingEnabled = true; g.drawImage(G.mapImg, 0, 0, N, N);
    const s = N / 900 / (center ? zoom : 1);
    g.font = `800 ${16 * s * (center ? 1.6 : 1)}px system-ui`; g.textAlign = 'center';
    if (!center) for (const I of ISLANDS) if (I.name) { const [x, y] = w2m(I.x, I.z, N); g.fillStyle = 'rgba(0,0,0,.55)'; g.fillText(I.name, x + 1, y + 1); g.fillStyle = '#fff'; g.fillText(I.name, x, y); }
    for (const d of docks) { const [x, y] = w2m(d.x, d.z, N); g.fillStyle = '#7a5230'; g.fillRect(x - 5 * s, y - 5 * s, 10 * s, 10 * s); g.strokeStyle = '#fff'; g.lineWidth = 1.5 * s; g.strokeRect(x - 5 * s, y - 5 * s, 10 * s, 10 * s); }
    for (const sp of photoSpots()) { if (sp.sun || sp.dyn) continue; const [x, y] = w2m(sp.x, sp.z, N), got = S.photos.includes(sp.id); g.fillStyle = got ? '#ffd23f' : 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(x, y, 5 * s, 0, 7); g.fill(); }
    if (mission && (mission.def.type === 'slalom' || mission.def.type === 'regatta')) { g.strokeStyle = 'rgba(255,170,60,.85)'; g.lineWidth = 2 * s; g.beginPath(); mission.course.gates.forEach((gt, i) => { const [x, y] = w2m(gt.x, gt.z, N); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }
    const tg = target(); if (tg) { const [x, y] = w2m(tg.x, tg.z, N), pu = 8 + Math.sin(performance.now() / 200) * 3; g.strokeStyle = '#39e0ff'; g.lineWidth = 3 * s; g.beginPath(); g.arc(x, y, pu * s, 0, 7); g.stroke(); }
    const [bx, by] = w2m(boat.x, boat.z, N); g.translate(bx, by); g.rotate(-boat.yaw + Math.PI); g.fillStyle = '#ff7a1a'; g.strokeStyle = '#fff'; g.lineWidth = 2 * s; g.beginPath(); g.moveTo(0, -11 * s); g.lineTo(7 * s, 8 * s); g.lineTo(0, 4 * s); g.lineTo(-7 * s, 8 * s); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }
  // ---------- HUD drawing ----------
  const clock = () => { const h = G.env.time, hh = Math.floor(h), mm = Math.floor((h - hh) * 60); return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm; };
  function drawDial() {
    const c = $('twdial'), g = c.getContext('2d'), kn = boat.speed * 1.944; g.clearRect(0, 0, 300, 300); g.save(); g.translate(150, 150);
    g.fillStyle = 'rgba(6,22,34,.6)'; g.beginPath(); g.arc(0, 0, 140, 0, 7); g.fill(); g.strokeStyle = 'rgba(160,220,255,.35)'; g.lineWidth = 3; g.stroke();
    const max = boat.id === 'skimmer' ? 60 : boat.id === 'bess' ? 24 : 30, a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
    for (let i = 0; i <= 10; i++) { const a = a0 + (a1 - a0) * i / 10; g.strokeStyle = 'rgba(230,245,255,.8)'; g.lineWidth = i % 2 ? 2 : 4; g.beginPath(); g.moveTo(Math.cos(a) * 112, Math.sin(a) * 112); g.lineTo(Math.cos(a) * 126, Math.sin(a) * 126); g.stroke(); }
    const th = boat.throttle; g.strokeStyle = th >= 0 ? '#ff9a3c' : '#5ad1ff'; g.lineWidth = 10; g.beginPath(); g.arc(0, 0, 98, a0, a0 + (a1 - a0) * Math.abs(th)); g.stroke();
    const meter = boat.S.sail ? boat.hoist : boat.boostT; g.strokeStyle = boat.S.sail ? '#ffffff' : '#39e0ff'; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 84, a0, a0 + (a1 - a0) * meter); g.stroke();
    const na = a0 + (a1 - a0) * Math.min(1, kn / max); g.strokeStyle = '#ff4d3a'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(na) * 108, Math.sin(na) * 108); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 10, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '900 54px system-ui'; g.fillText(Math.round(kn), 0, 70); g.font = '800 20px system-ui'; g.fillStyle = '#9fd6ef'; g.fillText(boat.S.sail ? (boat.hoist > 0.5 ? 'KN · SAIL' : 'KN · MOTOR') : (boat.boosting ? 'KN · TURBO' : 'KNOTS'), 0, 98);
    g.restore();
  }
  function drawCompass() {
    const c = $('twcomp'), g = c.getContext('2d'), W = 560, Hh = 56, hd = -boat.yaw * 180 / Math.PI + 180; g.clearRect(0, 0, W, Hh); g.font = '800 20px system-ui'; g.textAlign = 'center';
    const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (let d = -90; d <= 90; d += 5) { const deg = ((Math.round(hd / 5) * 5 + d) % 360 + 360) % 360, x = W / 2 + (deg - hd + 540) % 360 * 0 + ((((deg - hd) % 360) + 540) % 360 - 180) * 3;
      if (x < 10 || x > W - 10) continue; g.fillStyle = 'rgba(230,245,255,.75)'; if (names[deg] !== undefined) { g.fillStyle = deg === 0 ? '#ff6b5a' : '#fff'; g.fillText(names[deg], x, 40); } else g.fillRect(x - 1, deg % 15 ? 34 : 28, 2, deg % 15 ? 8 : 14); }
    const wa = Math.atan2(G.env.wind.x, G.env.wind.z) * 180 / Math.PI, wdeg = (180 - wa + 360) % 360, wx = W / 2 + ((((wdeg - hd) % 360) + 540) % 360 - 180) * 3;
    if (wx > 10 && wx < W - 10) { g.fillStyle = '#7fe3ff'; g.beginPath(); g.moveTo(wx, 4); g.lineTo(wx - 7, 16); g.lineTo(wx + 7, 16); g.closePath(); g.fill(); }
    const tg = target(); if (tg) { const ta = Math.atan2(tg.x - boat.x, tg.z - boat.z), tdeg = (180 - ta * 180 / Math.PI + 360) % 360; let tx = W / 2 + ((((tdeg - hd) % 360) + 540) % 360 - 180) * 3; tx = Math.max(12, Math.min(W - 12, tx)); g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(tx, 10, 6, 0, 7); g.fill(); }
    g.fillStyle = '#ffd23f'; g.fillRect(W / 2 - 1.5, 44, 3, 12);
  }
  function drawMini() { const c = $('twmini'), g = c.getContext('2d'); g.save(); g.beginPath(); g.arc(156, 156, 156, 0, 7); g.clip(); drawMap(g, 312, boat, 3.2); g.restore(); }
  const wxName = { calm: 'Calm', choppy: 'Choppy', storm: 'Storm', fog: 'Fog' };

  // ---------- per frame ----------
  let hudT = 0, slowT = 0;
  function update(dt, playing) {
    ringMat.uniforms.uT.value += dt; if (wHeld === false) wRot *= Math.exp(-dt * 5); G.touch.rudder = !DESKTOP ? -(-wRot / 2.1) : 0; if (Math.abs(G.touch.rudder) < 0.04) G.touch.rudder = 0;
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('twtoast').style.opacity = 0; }
    if (playing) { missionUpdate(dt); if (!mission) $('twmis').style.display = 'none';
      spotT -= dt; if (spotT < 0) { spotT = 0.3; viewSpot = spotInView(); }
      prompt(mPrompt || (viewSpot ? 'Photo spot: ' + viewSpot.name + (DESKTOP ? ' — press F' : ' — tap PHOTO') : ''));
      if (mission) { const tg = target(); if (tg) { const h = Waves.height(tg.x, tg.z); ring.position.set(tg.x, h + 0.15, tg.z); const f = boat.fwd(), a = Math.atan2(tg.x - boat.x, tg.z - boat.z); arrow.visible = G.camMode !== 'helm' && dist(boat, tg) > 18; arrow.position.set(boat.x + f.x * 2, boat.y + boat.S.L * 0.45 + 2.6 + Math.sin(performance.now() / 300) * 0.25, boat.z + f.z * 2); arrow.rotation.set(0, a, 0); } } else arrow.visible = false;
      slowT += dt; if (slowT > 20) { slowT = 0; persist(); }
    }
    hudT -= dt; if (hudT < 0 && hud.style.display !== 'none') { hudT = 0.1; drawDial(); drawCompass(); drawMini(); $('twcoins').querySelector('b').textContent = Math.floor(S.coins); $('twclock').textContent = clock() + ' · ' + wxName[G.env.wxName]; if (!DESKTOP) drawWheel(); }
    if (!mapO.classList.contains('hide')) { const c = $('twmapc'); if (c && G.frames % 6 === 0) drawMap(c.getContext('2d'), 900, null, 1); }
  }
  function onKey(e) {
    if (G.state !== 'play') return; const k = e.code;
    if (k === 'Escape') pause(); else if (k === 'KeyM') openMap(); else if (k === 'KeyJ') openBoard('jobs'); else if (k === 'KeyF' || k === 'KeyP') snap(); else if (k === 'KeyB') openBoard('boats');
  }
  // ---------- debug / test hooks ----------
  const test = G.test = {
    accept(kind, i = 0) { const L = kind === 'delivery' ? jobs.filter(j => !j.heavy) : kind === 'slalom' ? SL : kind === 'regatta' ? RG : DK; const x = L[i]; if (!x) return false;
      return accept(kind === 'delivery' ? x : kind === 'docking' ? { type: 'docking', id: x.id, title: 'Docking: ' + x.name, slip: x.slip, limit: x.limit } : { type: kind, id: x.id, title: x.name, course: x }); },
    toTarget() { const tg = target(); if (!tg) return false; const d = mission.def;
      if (d.type === 'delivery') boat.place(tg.x, tg.z, boat.yaw);
      else if (d.type === 'docking') boat.place(tg.x, tg.z, tg.a);
      else { boat.place(tg.x - Math.sin(tg.a) * 10, tg.z - Math.cos(tg.a) * 10, tg.a); boat.u = 12; mission.prevS = null; }
      return true; },
    give(n) { S.coins += n; }, tp(x, z, yaw = 0) { boat.place(x, z, yaw); }, mission: () => mission && { type: mission.def.type, id: mission.def.id, step: mission.step, gate: mission.gate, t: mission.t },
    courses: () => ({ slalom: SL.map(c => ({ id: c.id, gates: c.gates.length, L: Math.round(c.L) })), regatta: RG.map(c => ({ id: c.id, gates: c.gates.length, L: Math.round(c.L) })) }),
  };
  function dbg() { window.__dbg = { state: G.state, tier: G.q.tier, fps: G.fps, calls: G.calls, cam: G.camMode, boat: { id: boat.id, x: +boat.x.toFixed(1), z: +boat.z.toFixed(1), yaw: +boat.yaw.toFixed(2), speed: +boat.speed.toFixed(2), y: +boat.y.toFixed(2), pitch: +boat.pitch.toFixed(3), roll: +boat.roll.toFixed(3), hoist: +boat.hoist.toFixed(2) },
    coins: Math.floor(S.coins), career: Math.floor(S.career), mission: test.mission(), time: clock(), weather: G.env.wxName, wave: +Waves.amp.toFixed(2), photos: S.photos.length, deliveries: S.deliveries, last: G.lastResult || null }; }
  return { update, onKey, showTitle, toast, flash, blocking: () => false, dbg, onBump: G.career_onBump, toggleHud: () => { hud.classList.toggle('hide'); G.hudHidden = hud.classList.contains('hide'); kbHint(G.hudHidden ? '' : kbd('[W/S] throttle · [A/D] steer · [Space] boost/sail · [C] camera · [M] map · [J] jobs · [F] photo · [Esc] pause')); }, persist };
}
