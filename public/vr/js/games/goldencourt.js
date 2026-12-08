// Golden Court — VoxelRush masterpiece basketball. Entry: UI, modes, camera, input, replay, online 1v1 (duel.js), audio/fx wiring.
import { T } from '../three-hq-load.js?v=1';
import { createWorld, C, TEAMS } from './goldencourt-arena.js?v=1';
import { makeAthlete } from './goldencourt-athlete.js?v=1';
import { createSim, newAth, FILL, SWEET, PERFECT_W, GOOD_W, SD_ANG } from './goldencourt-sim.js?v=1';
import * as AU from './goldencourt-audio.js?v=1';
import { kbMenus, kbHint, kbd, DESKTOP } from '../keys.js?v=1';
import { duelMenu } from '../duel.js?v=1';
import { roomFromURL } from '../mp.js?v=1';

const ID = 'goldencourt', SAVE = 'voxelrush_goldencourt_save', BEST = 'voxelrush_best_goldencourt';
const qs = new URLSearchParams(location.search);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const MISSIONS = [
  ['sd10', 'Score 10+ in the 3-Point Showdown'], ['sd18', 'Score 18+ in the 3-Point Showdown'], ['sd25', 'Score 25+ in the 3-Point Showdown'],
  ['money', 'Sink a money ball'], ['swish5', 'Swish 5 shots in one Showdown'], ['perf3', 'Hit 3 PERFECT releases in a row'],
  ['pr25', 'Make 25 shots in Practice'], ['sd30', 'Score 30+ in the 3-Point Showdown'], ['rack5', 'Clear a full rack 5 for 5']];
const BALLS = [['classic', 'Classic', 0], ['gold', 'Gold Rush', 3], ['ice', 'Ice Cold', 6], ['galaxy', 'Galaxy', 9]];
let save = { m: {}, ball: 'classic', gfx: 'auto', vol: 0.8, music: 1, cam: 'auto', diff: 1, wins: 0, losses: 0, games: 0 };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE) || '{}')); } catch { }
const persist = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch { } };
const best = () => +(localStorage.getItem(BEST) || 0);
const stars = () => Object.keys(save.m).filter(k => save.m[k]).length;

// ---------------------------------------------------------------- DOM
document.body.className = 'game-body gc';
document.title = 'Golden Court — VoxelRush';
const CSS = `
.gc{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#fff}
.gc-hide{display:none!important}
#gcStage{position:fixed;inset:0}#gcStage canvas{display:block;width:100%;height:100%}
.gc-vig{position:fixed;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 45%,transparent 55%,rgba(0,0,0,.5) 100%);z-index:1}
.gc-top{position:fixed;top:0;left:0;right:0;display:flex;align-items:center;gap:10px;padding:10px 12px;padding-top:max(10px,env(safe-area-inset-top));z-index:5;pointer-events:none}
.gc-top a{pointer-events:auto;background:rgba(10,14,28,.7);border:1px solid rgba(255,255,255,.14);border-radius:12px;padding:8px 12px;font-weight:800;font-size:14px;color:#fff;text-decoration:none;backdrop-filter:blur(6px)}
.gc-bug{margin-left:auto;margin-right:auto;display:flex;align-items:stretch;border-radius:12px;overflow:hidden;box-shadow:0 6px 24px rgba(0,0,0,.45);font-weight:900;transform:translateX(-30px)}
.gc-bug>div{padding:6px 12px;display:flex;align-items:center;gap:8px}
.gc-t0{background:linear-gradient(180deg,#ff8a4a,#d64f12)}.gc-t1{background:linear-gradient(180deg,#38d6cd,#11857f)}
.gc-bug b{font-size:22px;min-width:26px;text-align:center;font-variant-numeric:tabular-nums}.gc-bug small{font-size:11px;letter-spacing:1px;opacity:.95;max-width:90px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gc-mid{background:linear-gradient(180deg,#1b2342,#0b1022);flex-direction:column;gap:0!important;padding:4px 12px!important;min-width:74px;justify-content:center}
.gc-mid b{color:#ffd23f;font-size:20px}.gc-mid small{color:#9fb0e0;font-size:10px}
.gc-sc{color:#ff5b3a!important}
#score{position:fixed;right:12px;top:max(10px,env(safe-area-inset-top));z-index:5;background:rgba(10,14,28,.7);border:1px solid rgba(255,255,255,.14);border-radius:12px;padding:8px 12px;font-weight:900;font-size:16px;color:#ffd23f;min-width:44px;text-align:center}
#gcMsg{position:fixed;left:0;right:0;top:30%;text-align:center;z-index:4;pointer-events:none;font-weight:900;font-size:clamp(34px,8vw,84px);letter-spacing:2px;color:#fff;text-shadow:0 4px 0 rgba(0,0,0,.35),0 0 30px rgba(255,190,60,.55);opacity:0;transform:scale(.6);transition:opacity .2s,transform .35s cubic-bezier(.2,1.6,.4,1)}
#gcMsg.on{opacity:1;transform:scale(1)}#gcMsg small{display:block;font-size:.32em;letter-spacing:4px;color:#ffd23f}
.gc-pop{position:fixed;z-index:4;pointer-events:none;font-weight:900;font-size:26px;color:#ffd23f;text-shadow:0 3px 0 #000a;animation:gcpop 1.2s ease-out forwards;white-space:nowrap;transform:translate(-50%,-50%)}
@keyframes gcpop{0%{opacity:0;margin-top:10px;scale:.6}15%{opacity:1;scale:1.15}100%{opacity:0;margin-top:-60px;scale:1}}
#gcMeter{position:fixed;z-index:4;width:16px;height:96px;border-radius:9px;background:rgba(8,10,20,.75);border:2px solid rgba(255,255,255,.75);overflow:hidden;pointer-events:none;box-shadow:0 0 16px rgba(0,0,0,.5)}
#gcMeter i{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(0deg,#ffb02e,#fff3a8)}
#gcMeter u{position:absolute;left:0;right:0;background:rgba(80,255,140,.35)}#gcMeter s{position:absolute;left:0;right:0;background:#3dff8a;box-shadow:0 0 8px #3dff8a}
#gcLabel{position:fixed;z-index:4;font-weight:900;font-size:18px;pointer-events:none;transform:translate(-50%,0);text-shadow:0 2px 0 #000a;letter-spacing:1px}
#gcRacks{position:fixed;left:50%;transform:translateX(-50%);bottom:max(14px,env(safe-area-inset-bottom));z-index:4;display:flex;gap:10px;background:rgba(8,12,26,.7);padding:8px 12px;border-radius:14px;border:1px solid rgba(255,255,255,.12)}
#gcRacks div{display:flex;gap:4px;padding:2px 4px;border-radius:8px}#gcRacks div.cur{background:rgba(255,210,63,.18)}
#gcRacks span{width:11px;height:11px;border-radius:50%;background:#3a4466;box-shadow:inset 0 -2px 0 rgba(0,0,0,.3)}
#gcRacks span.mo{background:#6b5a2a}#gcRacks span.ok{background:#ff8a3a}#gcRacks span.mo.ok{background:#ffd23f;box-shadow:0 0 8px #ffd23f}#gcRacks span.no{background:#1a2036;opacity:.6}
.gc-ov{position:fixed;inset:0;z-index:9;display:flex;align-items:center;justify-content:center;padding:18px;background:radial-gradient(ellipse at 50% 30%,rgba(10,14,30,.25),rgba(4,6,14,.82))}
.gc-card{background:linear-gradient(180deg,rgba(26,32,62,.94),rgba(12,16,34,.96));border:1px solid rgba(255,210,63,.28);border-radius:22px;padding:22px;max-width:420px;width:100%;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.6);animation:gcin .35s cubic-bezier(.2,1.4,.4,1);max-height:calc(100vh - 36px);overflow:auto}
@keyframes gcin{from{transform:translateY(18px) scale(.94);opacity:.02}}
.gc-card h2{font-size:28px;margin:0 0 8px}.gc-card p{color:#aab5dc;font-size:14px;line-height:1.5;margin:6px 0}
.gc-logo{font-size:clamp(40px,10vw,64px);font-weight:900;line-height:.95;letter-spacing:1px;background:linear-gradient(180deg,#fff6c8,#ffd23f 45%,#d98a12);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 4px 0 rgba(0,0,0,.35));margin:4px 0 6px}
.gc-ball{width:54px;height:54px;border-radius:50%;margin:0 auto 6px;background:radial-gradient(circle at 35% 30%,#ffb070,#e0641e 45%,#7a2a08);position:relative;box-shadow:0 6px 18px rgba(0,0,0,.5);animation:gcbounce 1.1s infinite cubic-bezier(.5,0,.5,1)}
.gc-ball:before,.gc-ball:after{content:"";position:absolute;inset:0;border-radius:50%;border:2px solid #1a0d05}.gc-ball:before{clip-path:inset(0 48% 0 48%)}.gc-ball:after{clip-path:inset(48% 0 48% 0)}
@keyframes gcbounce{50%{transform:translateY(-8px)}}
.gc-b{display:block;width:100%;margin-top:9px;border:0;border-radius:14px;padding:13px;font-size:16px;font-weight:900;cursor:pointer;background:rgba(255,255,255,.08);color:#fff;border:1px solid rgba(255,255,255,.14);transition:transform .1s,filter .15s}
.gc-b:hover{filter:brightness(1.15)}.gc-b:active{transform:scale(.97)}
.gc-b.btn{background:linear-gradient(180deg,#ffd23f,#ff9a1f);color:#2a1400;border:0;margin-top:12px;font-size:18px;padding:15px;display:block;width:100%}
.gc-b.gc-hot{background:linear-gradient(180deg,#36d9cf,#139b93);color:#02201d;border:0}
.gc-row{display:flex;gap:8px;flex-wrap:wrap}.gc-row .gc-b{flex:1 1 0;min-width:70px;padding:10px 6px;font-size:14px}.gc-b.on{background:#ffd23f;color:#2a1400}
.gc-lab{font-size:12px;letter-spacing:2px;color:#ffd23f;margin-top:14px;text-align:left;font-weight:800}
.gc-mis{text-align:left;font-size:14px;color:#dfe6ff;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.06)}.gc-mis i{font-style:normal;color:#ffd23f;margin-right:8px}
.gc-big{font-size:54px;font-weight:900;color:#ffd23f;margin:2px 0}
.gc-keys{text-align:left;font-size:14px;line-height:1.9;color:#dfe6ff}.gc-keys kbd{background:#1c2547;border:1px solid #3a4680;border-bottom-width:2px;border-radius:5px;padding:1px 6px;font-weight:800;font-size:12px}
.gc-back{display:inline-block;margin-top:12px;color:#98a3c7;font-size:14px}
#gcPad{position:fixed;inset:auto 0 0 0;height:210px;z-index:6;pointer-events:none}
#gcJoy{position:absolute;left:max(18px,env(safe-area-inset-left));bottom:max(22px,env(safe-area-inset-bottom));width:130px;height:130px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.08),rgba(255,255,255,.03));border:2px solid rgba(255,255,255,.22);pointer-events:auto;touch-action:none}
#gcKnob{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,#b9c4ea);box-shadow:0 4px 14px rgba(0,0,0,.4)}
.gc-pb{position:absolute;border-radius:50%;pointer-events:auto;touch-action:none;display:flex;align-items:center;justify-content:center;font-weight:900;color:#fff;border:2px solid rgba(255,255,255,.35);user-select:none;-webkit-user-select:none;text-shadow:0 2px 0 #0006}
#gcShoot{right:max(20px,env(safe-area-inset-right));bottom:max(30px,env(safe-area-inset-bottom));width:96px;height:96px;font-size:17px;background:radial-gradient(circle at 35% 30%,#ffb070,#e0641e 60%,#8a320c)}
#gcAct{right:max(126px,calc(env(safe-area-inset-right) + 106px));bottom:max(24px,env(safe-area-inset-bottom));width:66px;height:66px;font-size:12px;background:rgba(33,212,196,.55)}
#gcCross{right:max(36px,env(safe-area-inset-right));bottom:max(138px,calc(env(safe-area-inset-bottom) + 118px));width:62px;height:62px;font-size:12px;background:rgba(120,90,255,.55)}
.gc-pb.down{filter:brightness(1.35);transform:scale(.94)}
#gcLoad{position:fixed;inset:0;z-index:20;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#05070d;color:#ffd23f;font-weight:900;font-size:18px;letter-spacing:3px}
.gc-replay{position:fixed;left:16px;top:66px;z-index:5;background:#d61f2c;color:#fff;font-weight:900;letter-spacing:3px;padding:6px 12px;border-radius:8px;animation:gcblink 1s infinite}
@keyframes gcblink{50%{opacity:.55}}
.gc-skip{position:fixed;right:14px;bottom:20px;z-index:5;color:#cfd6f5;font-size:13px;background:rgba(10,14,28,.7);padding:6px 10px;border-radius:10px}
`;
const st0 = document.createElement('style'); st0.textContent = CSS; document.head.appendChild(st0);
document.body.innerHTML = `
<div id="gcStage"></div><div class="gc-vig"></div>
<div class="gc-top"><a href="../index.html" id="gcBackLink">← VoxelRush</a>
 <div class="gc-bug gc-hide" id="gcBug"><div class="gc-t0"><small id="gcN0">BAY</small><b id="gcS0">0</b></div><div class="gc-mid"><b id="gcClk">60</b><small id="gcClkL">TIME</small></div><div class="gc-t1"><b id="gcS1">0</b><small id="gcN1">NGT</small></div></div></div>
<div id="score">0</div>
<div id="gcMsg"></div><div id="gcMeter" class="gc-hide"><u></u><s></s><i></i></div><div id="gcLabel"></div>
<div id="gcRacks" class="gc-hide"></div>
<div id="gcPad" class="gc-hide"><div id="gcJoy"><div id="gcKnob"></div></div><div class="gc-pb" id="gcShoot">SHOOT</div><div class="gc-pb" id="gcAct">STEAL</div><div class="gc-pb" id="gcCross">CROSS</div></div>
<div class="gc-ov kb-menu gc-hide" id="gcTitle"></div>
<div class="gc-ov kb-menu gc-hide" id="gcPanel"></div>
<div class="gc-ov kb-menu gc-hide" id="gcPause"><div class="gc-card"><h2>Paused</h2><button class="gc-b btn" id="gcResume">Resume</button><button class="gc-b" id="gcRestart">Restart</button><button class="gc-b" id="gcSet2">Settings</button><button class="gc-b" id="gcQuit">Quit to menu</button></div></div>
<div class="gc-ov kb-menu gc-hide" id="gcOver"><div class="gc-card"><h2 id="oh"></h2><div class="gc-big" id="ob"></div><p id="op"></p><p id="obest"></p><div id="gcOverBtns"></div></div></div>
<div id="gcLoad"><div class="gc-ball"></div>LOADING ARENA…</div>`;
const $ = id => document.getElementById(id);
window.__vr = { state: 'menu', frames: 0 };

// ---------------------------------------------------------------- world
const coarse = matchMedia('(pointer: coarse)').matches;
const autoTier = () => qs.get('gfx') || (coarse ? 'medium' : 'high');
const W = await createWorld(T, $('gcStage'), { tier: save.gfx === 'auto' ? autoTier() : save.gfx });
const S = createSim(T, W);
const ATH = [makeAthlete(T, W, 0, { num: 23 }), makeAthlete(T, W, 1, { num: 7 })];
S.diff = save.diff;
$('gcLoad').remove();
AU.setVolume(save.vol); AU.setMusic(!!save.music);

// racks for the showdown
const RIM = new T.Vector3(C.RIM_X, 0, 0);
const RACKS = SD_ANG.map((deg, i) => { const a = deg * Math.PI / 180, spot = new T.Vector3(C.RIM_X - Math.cos(a) * 7.15, 0, Math.sin(a) * 7.15);
  const tan = new T.Vector3(Math.sin(a), 0, Math.cos(a)); const rp = spot.clone().addScaledVector(tan, 0.85).addScaledVector(new T.Vector3(Math.cos(a), 0, -Math.sin(a)), 0.15);
  const g = W.makeRack(rp.x, rp.z, Math.atan2(-tan.x, -tan.z) + Math.PI / 2); g.visible = false;
  const balls = []; for (let k = 0; k < 5; k++) { const money = i === 4 || k === 4; const m = W.makeBall(money ? 'money' : save.ball); g.add(m); m.position.set(-0.46 + k * 0.23, 0.95, 0); balls.push({ m, money }); }
  return { spot, g, balls }; });

// ---------------------------------------------------------------- state
let mode = 'title', paused = false, online = null, menu = null, introT = 0, msgT = 0, camShake = 0, frames = 0;
const me = () => (online ? online.side : 0);
const sd = { t: 60, rack: 0, idx: 0, res: [], moving: false, pts: 0, makes: 0, shots: 0, swish: 0, perfRun: 0, bestRun: 0, endT: 0 };
const pr = { makes: 0, att: 0, streak: 0, waitT: 0 };
let rec = [], replay = null, recOn = false, lastBucket = null;
function setState(s) { window.__vr.state = s; }

// ---------------------------------------------------------------- HUD helpers
function msg(t, sub = '', dur = 1.3) { const m = $('gcMsg'); m.innerHTML = esc(t) + (sub ? `<small>${esc(sub)}</small>` : ''); m.classList.add('on'); msgT = dur; }
const pv = new T.Vector3();
function toScreen(x, y, z) { pv.set(x, y, z).project(W.camera); return [(pv.x * 0.5 + 0.5) * innerWidth, (-pv.y * 0.5 + 0.5) * innerHeight, pv.z < 1]; }
function pop(text, x, y, z, color = '#ffd23f', size = 26) { const [sx, sy, ok] = toScreen(x, y, z); if (!ok) return; const d = document.createElement('div'); d.className = 'gc-pop'; d.textContent = text; d.style.left = sx + 'px'; d.style.top = sy + 'px'; d.style.color = color; d.style.fontSize = size + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 1250); }
function setBug(show, n0, n1) { $('gcBug').classList.toggle('gc-hide', !show); if (n0 != null) $('gcN0').textContent = n0; if (n1 != null) $('gcN1').textContent = n1; }
function score(n) { $('score').textContent = n; }
function racksHud() {
  const r = $('gcRacks'); r.innerHTML = RACKS.map((rk, i) => `<div class="${i === sd.rack && mode === 'showdown' ? 'cur' : ''}">${rk.balls.map((b, k) => { const v = (sd.res[i] || [])[k]; return `<span class="${b.money ? 'mo ' : ''}${v === 1 ? 'ok' : v === 0 ? 'no' : ''}"></span>`; }).join('')}</div>`).join('');
}
function complete(id) { if (save.m[id]) return; save.m[id] = 1; persist(); const t = MISSIONS.find(m => m[0] === id); toast('Mission complete: ' + (t ? t[1] : id)); AU.sfx('perfect'); }
let toastEl = null;
function toast(t) { if (!toastEl) { toastEl = document.createElement('div'); toastEl.style.cssText = 'position:fixed;left:50%;top:70px;transform:translateX(-50%);z-index:12;background:linear-gradient(180deg,#2a3360,#151b38);border:1px solid #ffd23f;color:#fff;font-weight:800;padding:10px 16px;border-radius:12px;box-shadow:0 10px 30px #0008;transition:opacity .3s;pointer-events:none;font-size:14px;max-width:90vw;text-align:center'; document.body.appendChild(toastEl); }
  toastEl.textContent = '★ ' + t; toastEl.style.opacity = 1; clearTimeout(toast.t); toast.t = setTimeout(() => toastEl.style.opacity = 0, 2600); }

// ---------------------------------------------------------------- panels
const show = (id, on = true) => $(id).classList.toggle('gc-hide', !on);
function hideAll() { for (const id of ['gcTitle', 'gcPanel', 'gcPause', 'gcOver']) show(id, false); }
function titleScreen() {
  hideAll(); show('gcTitle');
  const b = best();
  $('gcTitle').innerHTML = `<div class="gc-card"><div class="gc-ball"></div><div class="gc-logo">GOLDEN<br>COURT</div>
   <p>Arena basketball — 3-Point Showdown and free practice.</p>${b ? `<p style="color:#ffd23f;font-weight:800">Showdown best: ${b} pts · ★ ${stars()}/${MISSIONS.length}</p>` : ''}
   <button class="gc-b btn" id="go">Play — 3-Point Showdown</button>
   <button class="gc-b gc-hot gc-hide" id="tDuel">1v1 to 11</button>
   <button class="gc-b" id="tPrac">Practice</button>
   <div class="gc-row"><button class="gc-b" id="tMis">Missions</button><button class="gc-b" id="tSet">Settings</button><button class="gc-b" id="tHow">How to play</button></div>
   <a class="gc-back" href="../index.html">← VoxelRush</a></div>`;
  $('go').onclick = () => { AU.audioInit(); startShowdown(); };
  $('tDuel').onclick = () => { AU.audioInit(); openDuel(); };
  $('tPrac').onclick = () => { AU.audioInit(); startPractice(); };
  $('tMis').onclick = () => { AU.audioInit(); missionsPanel(); }; $('tSet').onclick = () => { AU.audioInit(); settingsPanel(titleScreen); }; $('tHow').onclick = () => { AU.audioInit(); howPanel(); };
}
function panel(html, back) { show('gcTitle', false); show('gcPanel'); $('gcPanel').innerHTML = `<div class="gc-card">${html}<button class="gc-b btn" id="pBack" data-kbdefault>Back</button></div>`; $('pBack').onclick = () => { show('gcPanel', false); AU.sfx('select'); back(); }; panel.back = back; }
function howPanel() {
  panel(`<h2>How to play</h2><div class="gc-keys">
   <b>Shooting:</b> hold <kbd>Space</kbd> (or SHOOT) to rise, release at the top of the jump when the meter hits the <span style="color:#3dff8a">green line</span>. Early = short, late = long. PERFECT releases swish.<br>
   <b>Move</b> <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / arrows · <b>Sprint</b> <kbd>Shift</kbd> · <b>Crossover</b> <kbd>Q</kbd> · <b>Steal / Pump fake</b> <kbd>E</kbd><br>
   On defense, <kbd>Space</kbd> jumps to block. Sprint at the rim and shoot to <b>dunk</b>; close in = layup.<br>
   <kbd>Esc</kbd> pause · <kbd>R</kbd> restart · <kbd>M</kbd> mute<br>
   <b>Touch:</b> left stick moves (push far to sprint), SHOOT hold/release, STEAL / FAKE, CROSS.</div>
   <p><b>3-Point Showdown:</b> 60 seconds, 5 racks. Orange balls 1 pt, gold money balls 2 pts — the last rack is all money balls.</p>
`, titleScreen);
}
function missionsPanel() {
  const s = stars();
  panel(`<h2>Missions</h2><p>★ ${s} / ${MISSIONS.length} — stars unlock new balls.</p>
   ${MISSIONS.map(([id, t]) => `<div class="gc-mis"><i>${save.m[id] ? '★' : '☆'}</i>${esc(t)}</div>`).join('')}
   <div class="gc-lab">BALL</div><div class="gc-row">${BALLS.map(([id, n, need]) => `<button class="gc-b ${save.ball === id ? 'on' : ''}" data-ball="${id}" ${s < need ? 'disabled style="opacity:.45"' : ''}>${n}${s < need ? ` (★${need})` : ''}</button>`).join('')}</div>`, titleScreen);
  $('gcPanel').querySelectorAll('[data-ball]').forEach(b => b.onclick = () => { save.ball = b.dataset.ball; persist(); setBallSkin(); AU.sfx('select'); missionsPanel(); });
}
function setBallSkin() { RACKS.forEach(rk => rk.balls.forEach(b => { if (!b.money) b.m.material.map = W.ballTex(save.ball); })); for (const b of S.balls) if (!b.money) { b.mesh.material.map = W.ballTex(save.ball); } }
function settingsPanel(back) {
  const row = (lab, key, opts) => `<div class="gc-lab">${lab}</div><div class="gc-row">${opts.map(([v, n]) => `<button class="gc-b ${save[key] === v ? 'on' : ''}" data-k="${key}" data-v="${v}">${n}</button>`).join('')}</div>`;
  panel(`<h2>Settings</h2>${row('GRAPHICS', 'gfx', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}
   <div class="gc-lab">SOUND ${Math.round(save.vol * 100)}%</div><div class="gc-row"><button class="gc-b" id="vDn">− Quieter</button><button class="gc-b" id="vUp">+ Louder</button></div>
   ${row('MUSIC', 'music', [[1, 'On'], [0, 'Off']])}${row('CAMERA', 'cam', [['auto', 'Auto'], ['broadcast', 'Broadcast'], ['behind', 'Behind']])}
   <p style="font-size:12px">Now: ${W.tier} graphics · ${W.renderer.info.render.calls} draw calls</p>`, back);
  $('gcPanel').querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const k = b.dataset.k; let v = b.dataset.v; if (k === 'music' || k === 'diff') v = +v; save[k] = v; persist(); applySettings(); AU.sfx('select'); settingsPanel(back); });
  $('vDn').onclick = () => { save.vol = clamp(Math.round((save.vol - 0.1) * 10) / 10, 0, 1); persist(); AU.setVolume(save.vol); AU.sfx('select'); settingsPanel(back); };
  $('vUp').onclick = () => { save.vol = clamp(Math.round((save.vol + 0.1) * 10) / 10, 0, 1); persist(); AU.setVolume(save.vol); AU.sfx('select'); settingsPanel(back); };
}
function applySettings() { W.setTier(save.gfx === 'auto' ? autoTier() : save.gfx); AU.setMusic(!!save.music); S.diff = save.diff; }

// ---------------------------------------------------------------- mode setup
function resetAth(a, x, z, yaw) { Object.assign(a, newAth(a.team)); a.x = x; a.z = z; a.yaw = yaw; return a; }
function baseStart(m) {
  hideAll(); paused = false; mode = m; S.mode = m === 'title' ? 'title' : m; S.clearBalls(); S.ev.length = 0; rec = []; replay = null; lastBucket = null;
  S.ath = [resetAth(newAth(0), 6, 0, Math.PI / 2)];
  ATH[1].setVisible(false); ATH[0].setVisible(true);
  RACKS.forEach(r => r.g.visible = false); show('gcRacks', false); show('gcMeter', false); $('gcLabel').textContent = '';
  for (const H of W.hoops) H.net.reset();
  W.flashBoard(false); introT = 0; camShake = 0; setState(m === 'title' ? 'menu' : 'play');
  show('gcPad', m !== 'title' && !DESKTOP); padMode(m);
  kbHint(m === 'title' ? '' : kbd(m === 'showdown' ? '[Space] hold + release to shoot · [Esc] pause · [R] restart' : '[WASD] move · [Shift] sprint · [Space] shoot / block · [Q] crossover · [E] steal / fake · [Esc] pause'));
  S.onMade = null; S.onPick = null; S.onTurnover = null; S.rules = null;
}
function padMode(m) { $('gcAct').style.display = m === 'duel' ? '' : 'none'; $('gcCross').style.display = m === 'showdown' ? 'none' : ''; }

// ----- title demo (attract mode)
function startTitle() {
  if (online) leaveOnline();
  baseStart('title'); setBug(false); score(best() || 0);
  const a = S.ath[0]; a.x = 7; a.z = 1.5; const b = S.newBall(save.ball); S.give(0, b);
  S.ath.push(resetAth(newAth(1), 9.5, -2.5, -Math.PI / 2)); ATH[1].setVisible(true);
  const auto = { t: 0, tgt: [7, 0], relAt: 0 };
  S.rules = dt => {
    auto.t += dt; const a = S.ath[0], c = a.ctrl, d = S.ath[1];
    // defender drifts with the shooter (pure scenery)
    d.ctrl.mx = clamp((a.x + 1.4 - d.x) * 0.6, -0.7, 0.7); d.ctrl.mz = clamp((a.z * 0.8 - d.z) * 0.6, -0.7, 0.7); d.def = true;
    c.cross = false;
    if (a.hasBall && a.act === 'idle') { const dx = auto.tgt[0] - a.x, dz = auto.tgt[1] - a.z, dd = Math.hypot(dx, dz); c.mx = dd > 0.3 ? dx / dd * 0.7 : 0; c.mz = dd > 0.3 ? dz / dd * 0.7 : 0;
      if (Math.random() < dt * 0.5) c.cross = true;
      if (dd < 0.4 && auto.t > 2.2) { c.shoot = true; auto.relAt = (SWEET + (Math.random() - 0.5) * 0.12) * FILL; auto.t = 0; } }
    else if (a.act === 'shoot') c.shoot = a.actT < auto.relAt;
    else { c.shoot = false; c.mx = c.mz = 0; }
    if (!a.hasBall) { const b = S.balls[0]; if (b && b.owner < 0 && b.passTo < 0 && b.shot && (b.shot.floor || b.shot.made) && b.shot.t > 1.1) { const tgtP = new T.Vector3(a.x, 1.2, a.z); b.v.copy(S.solve(b.p, tgtP, 28)); b.passTo = 0; b.shot = null; auto.tgt = [[6.2, 0], [8, 4.2], [8.5, -4], [10.5, 5.5], [9.5, 2]][(Math.random() * 5) | 0]; } }
  };
  titleScreen(); AU.music(1); AU.crowdBase(0.05);
}

// ----- 3-point showdown
function startShowdown() {
  baseStart('showdown'); AU.music(0); AU.crowdBase(0.08);
  Object.assign(sd, { t: +(qs.get('sd') || 60), rack: 0, idx: 0, res: [[], [], [], [], []], moving: false, pts: 0, makes: 0, shots: 0, swish: 0, perfRun: 0, bestRun: 0, endT: 0, money: 0 });
  RACKS.forEach(r => { r.g.visible = true; r.balls.forEach(b => b.m.visible = true); });
  const a = S.ath[0], sp = RACKS[0].spot; a.x = sp.x; a.z = sp.z; a.yaw = Math.atan2(RIM.x - a.x, -a.z);
  S.phase = 'intro'; S.phaseT = 0; show('gcRacks'); racksHud(); setBug(true, 'PTS', 'BEST'); $('gcS0').textContent = 0; $('gcS1').textContent = best(); $('gcClk').textContent = sd.t; $('gcClkL').textContent = 'TIME'; score(0);
  for (const H of W.hoops) H.setClock(Math.min(99, sd.t));
  W.setJumbo({ names: ['PTS', 'BEST'], s0: 0, s1: best(), label: '3-POINT SHOWDOWN', clock: sd.t });
  S.onMade = b => { const p = b.shot.pts; sd.pts += p; sd.makes++; if (b.shot.swish) sd.swish++; if (b.money) { complete('money'); sd.money++; }
    const ri = b.rack, k = b.k; if (sd.res[ri]) sd.res[ri][k] = 1; racksHud(); $('gcS0').textContent = sd.pts; score(sd.pts); W.setJumbo({ names: ['PTS', 'BEST'], s0: sd.pts, s1: best(), label: '3-POINT SHOWDOWN', clock: Math.ceil(sd.t) });
    pop((p === 2 ? '+2 MONEY' : '+1') + (b.shot.swish ? ' SWISH' : ''), C.RIM_X, C.RIM_Y + 0.7, 0, p === 2 ? '#ffd23f' : '#fff', p === 2 ? 30 : 24); };
  S.rules = dt => {
    const a = S.ath[0], c = a.ctrl;
    if (S.phase === 'intro') { const n = 3 - Math.floor(S.phaseT); if (n !== sd.cd) { sd.cd = n; if (n > 0) { msg(String(n), '3-POINT SHOWDOWN', 0.8); AU.sfx('tick', 2); } } if (S.phaseT >= 3) { S.phase = 'live'; msg('GO!', '', 0.7); AU.sfx('horn'); AU.crowdSwell(0.6); } }
    if (S.phase === 'live') { const before = Math.ceil(sd.t); sd.t -= dt; const n = Math.max(0, Math.ceil(sd.t)); if (n !== before) { $('gcClk').textContent = n; for (const H of W.hoops) H.setClock(n, n <= 5); if (n <= 5 && n > 0) AU.sfx('tick'); W.setJumbo({ names: ['PTS', 'BEST'], s0: sd.pts, s1: best(), label: '3-POINT SHOWDOWN', clock: n }); }
      $('gcClk').classList.toggle('gc-sc', sd.t < 10);
      if (sd.t <= 0) { S.phase = 'end'; sd.endT = 0; AU.sfx('buzzer'); W.flashBoard(true); msg('BUZZER!', '', 1.2); } }
    if (S.phase === 'end') { sd.endT += dt; if (a.act === 'hold' || a.act === 'pick') { a.act = 'idle'; if (a.ball) { S.removeBall(a.ball); a.hasBall = false; a.ball = null; } }
      const flying = S.balls.some(b => b.shot && !b.shot.made && !b.shot.floor && b.shot.t < 3);
      if ((!flying && sd.endT > 1.2) || sd.endT > 4) return finishShowdown(); }
    // shooter automation
    if (S.phase === 'live' || S.phase === 'intro') {
      if (sd.moving) { const sp = RACKS[sd.rack].spot, dx = sp.x - a.x, dz = sp.z - a.z, d = Math.hypot(dx, dz);
        if (d < 0.15) { sd.moving = false; c.mx = c.mz = 0; } else { c.mx = dx / d * Math.min(1, d); c.mz = dz / d * Math.min(1, d); c.sprint = true; } }
      else if (S.phase === 'live' && a.act === 'idle' && !a.hasBall && a.speed < 1) {
        if (sd.idx >= 5) { if (sd.rack < 4) { sd.rack++; sd.idx = 0; sd.moving = true; racksHud(); } else if (!S.balls.some(b => b.shot && !b.shot.made && !b.shot.floor)) { S.phase = 'end'; sd.endT = 0; } }
        else { a.act = 'pick'; a.actT = 0; const rb = RACKS[sd.rack].balls[sd.idx]; a.pickPos = rb.m.getWorldPosition(new T.Vector3()); a.picked = false; }
      }
      if (a.act === 'pick' && !a.picked && a.actT >= 0.2) { a.picked = true; const rb = RACKS[sd.rack].balls[sd.idx]; rb.m.visible = false; const b = S.newBall(rb.money ? 'money' : save.ball, rb.money); b.rack = sd.rack; b.k = sd.idx; b.p.copy(a.pickPos); S.give(0, b); a.dribble = false; AU.sfx('pick'); }
      if (a.relT >= 0 && a.relT < 0.05 && !a.counted) { a.counted = true; sd.idx++; sd.shots++; } if (a.relT < 0) a.counted = false;
    }
    // misses mark + clean old balls
    for (const b of [...S.balls]) { if (b.shot && !b.shot.made && b.shot.floor && !b.marked) { b.marked = true; if (sd.res[b.rack]) { sd.res[b.rack][b.k] = 0; racksHud(); } }
      if (b.owner < 0 && b.shot && b.shot.t > 3.2) { const s = b.mesh.scale.x - dt * 2; if (s <= 0.05) S.removeBall(b); else { b.mesh.scale.setScalar(s); b.blob.visible = false; } } }
  };
}
function finishShowdown() {
  if (S.phase === 'over') return; S.phase = 'over';
  const old = best(), p = sd.pts; if (p > old) localStorage.setItem(BEST, String(p));
  save.games++; persist();
  if (p >= 10) complete('sd10'); if (p >= 18) complete('sd18'); if (p >= 25) complete('sd25'); if (p >= 30) complete('sd30'); if (sd.res.some(r => r && r.filter(Boolean).length === 5)) complete('rack5'); if (sd.swish >= 5) complete('swish5');
  overScreen(p > old && p > 0 ? 'NEW RECORD!' : 'Showdown over', p + ' pts', `${sd.makes} / ${sd.shots} made · ${sd.swish} swishes · ${sd.money} money balls · best PERFECT run ${sd.bestRun}`,
    `Best: ${Math.max(p, old)} pts · ${p >= 25 ? '★★★ Gold' : p >= 18 ? '★★ Silver' : p >= 10 ? '★ Bronze' : 'Reach 10 for Bronze'}`, [['Play again', startShowdown, 1], ['Main menu', startTitle]]);
  AU.crowdSwell(p > old ? 1.2 : 0.6, 3); if (p > old) { const a = S.ath[0]; a.act = 'cele'; a.actT = 0; a.celeType = 0; }
}

// ----- practice
function startPractice() {
  baseStart('practice'); AU.music(0); AU.crowdBase(0.035); Object.assign(pr, { makes: 0, att: 0, streak: 0, waitT: 0 });
  setBug(true, 'MADE', 'SHOTS'); $('gcS0').textContent = 0; $('gcS1').textContent = 0; $('gcClk').textContent = '0%'; $('gcClkL').textContent = 'FREE SHOOT'; score(0);
  const a = S.ath[0]; a.x = 7; a.z = 0; const b = S.newBall(save.ball); S.give(0, b); S.phase = 'live'; recOn = true;
  W.setJumbo({ names: ['MADE', 'SHOTS'], s0: 0, s1: 0, label: 'PRACTICE' });
  msg('PRACTICE', 'Shoot from anywhere', 1.4);
  S.onMade = b => { pr.makes++; pr.streak++; if (pr.makes >= 25) complete('pr25'); const s = b.shot; pop((s.kind === 'dunk' ? 'SLAM! ' : '') + '+' + s.pts + (s.swish ? ' SWISH' : ''), C.RIM_X, C.RIM_Y + 0.7, 0); prHud(); markBucket(b); };
  S.rules = dt => {
    const a = S.ath[0], b = S.balls[0]; if (!b) return;
    if (a.relT >= 0 && a.relT < 0.05 && !a.counted) { a.counted = true; pr.att++; prHud(); } if (a.relT < 0) a.counted = false;
    if (!a.hasBall && b.owner < 0 && b.passTo < 0) { const sh = b.shot; const res = !sh || sh.made || sh.floor || sh.blocked;
      if (res) { pr.waitT += dt; if (sh && !sh.made && sh.floor && !b.mk) { b.mk = 1; pr.streak = 0; } } else pr.waitT = 0;
      const far = Math.hypot(b.p.x - a.x, b.p.z - a.z) > 1.5; if (pr.waitT > 1.3 && far && b.p.y < 1.5) { b.v.copy(S.solve(b.p, new T.Vector3(a.x, 1.25, a.z), 25)); b.passTo = 0; b.shot = null; pr.waitT = 0; AU.sfx('dribble', 0.5); } }
    if (b.p.x > 16 || Math.abs(b.p.z) > 9.5 || b.p.x < -16) { b.p.set(clamp(b.p.x, -15, 15), 1, clamp(b.p.z, -8, 8)); b.v.set(0, 0, 0); }
  };
}
function prHud() { $('gcS0').textContent = pr.makes; $('gcS1').textContent = pr.att; $('gcClk').textContent = pr.att ? Math.round(pr.makes / pr.att * 100) + '%' : '0%'; score(pr.makes); W.setJumbo({ names: ['MADE', 'SHOTS'], s0: pr.makes % 100, s1: pr.att % 100, label: 'PRACTICE' }); }

// ----- 1v1 to 11
function openDuel() {
  hideAll(); setState('menu');
  if (!menu) menu = duelMenu({ game: ID, title: 'Golden Court 1v1', onBot: () => startDuel(null), onOnline: d => startDuel(d), onMsg: (d, m) => netMsg(m), onState: () => { }, onOppLeft: () => oppLeft() });
  else menu.show();
  addChooserBack();
}
function addChooserBack() { setTimeout(() => { const p = document.querySelector('.dl-ov:not(.hide) .dl-p'); if (p && p.querySelector('#dlB') && !p.querySelector('.gc-dlback')) { const b = document.createElement('button'); b.className = 'dl-b dl-s gc-dlback'; b.textContent = 'Back to Golden Court'; b.onclick = () => { menu.hide(); startTitle(); }; p.insertBefore(b, p.lastElementChild); } }, 30); }
const names = () => online ? (online.side === 0 ? [online.me, online.opp] : [online.opp, online.me]) : ['You', 'Bot'];
function startDuel(d) {
  online = d ? { d, side: d.side, me: d.me, opp: d.opp, sendT: 0, last: null, ev: [], inT: 0, ended: false } : null;
  baseStart('duel'); AU.music(0); AU.crowdBase(0.09); recOn = !online;
  S.ath.push(resetAth(newAth(1), 9, 0, -Math.PI / 2)); ATH[1].setVisible(true); S.botReset(); S.diff = save.diff;
  const b = S.newBall(save.ball); S.score = [0, 0]; S.poss = 0; S.shotClock = 12; S.phase = 'intro'; S.phaseT = 0;
  const [n0, n1] = names(); setBug(true, n0, n1); $('gcS0').textContent = 0; $('gcS1').textContent = 0; $('gcClk').textContent = 12; $('gcClkL').textContent = 'TO 11'; score(0);
  W.setJumbo({ names: [n0.slice(0, 8).toUpperCase(), n1 === 'Bot' ? 'Bot' : n1.slice(0, 8).toUpperCase()], s0: 0, s1: 0, label: 'GAME TO 11', clock: 12 });
  msg('1V1', online ? `${n0} vs ${n1}` : 'You vs Bot', 1.6); AU.sfx('horn');
  if (online && online.side === 1) { S.rules = null; return; } // client: host simulates
  S.onPick = (i) => { if (S.phase !== 'live') return; if (S.poss !== i) { S.poss = i; } S.shotClock = 12; S.shotClockHold = false; };
  S.onTurnover = (i) => { S.poss = i; S.shotClock = 12; };
  S.onMade = b => { const s = b.shot, t = s.team; S.score[t] += s.pts; S.phase = 'dead'; S.phaseT = 0; S.nextPoss = 1 - t; S.lastMade = s; markBucket(b);
    hostEv('made', { t, pts: s.pts, swish: s.swish, kind: s.kind, sc: [...S.score] }); };
  S.rules = dt => duelRules(dt);
}
function checkSetup(off) {
  const b = S.balls[0], o = S.ath[off], d = S.ath[1 - off];
  resetAth(o, 6.6, 0, Math.PI / 2); resetAth(d, 8.6, 0, -Math.PI / 2);
  S.give(off, b); o.act = 'hold'; o.dribble = false; S.poss = off; S.shotClock = 12; S.shotClockHold = false;
  for (const H of W.hoops) H.setClock(12);
}
function duelRules(dt) {
  const b = S.balls[0];
  if (S.phase === 'intro') { if (S.phaseT > 1.6) { checkSetup(0); S.phase = 'check'; S.phaseT = 0; hostEv('msg', { t: 'CHECK', s: names()[0] + ' ball' }); } return; }
  if (S.phase === 'check') { S.ath[S.poss].act = 'hold'; if (S.phaseT > 1.1) { const o = S.ath[S.poss]; o.act = 'idle'; o.dribble = true; S.phase = 'live'; S.phaseT = 0; hostEv('sfx', { n: 'whistle' }); } return; }
  if (S.phase === 'live') {
    for (const [i, a] of S.ath.entries()) a.def = S.poss !== i;
    if (b.shot && b.shot.rim && !b.rimReset) { b.rimReset = true; S.shotClock = 12; S.shotClockHold = false; }
    if (!b.shot) b.rimReset = false;
    const inFlight = b.owner < 0 && b.shot && !b.shot.rim && !b.shot.board && !b.shot.floor && !b.shot.made;
    if (!inFlight && (b.owner >= 0 || b.shot)) { const before = Math.ceil(S.shotClock); S.shotClock -= dt; const n = Math.max(0, Math.ceil(S.shotClock)); if (n !== before) { for (const H of W.hoops) H.setClock(n, n <= 3); $('gcClk').textContent = n; if (n <= 3 && n > 0) hostEv('sfx', { n: 'tick' }); } }
    if (S.shotClock <= 0) { hostEv('sfx', { n: 'buzzer' }); hostEv('msg', { t: 'SHOT CLOCK', s: 'turnover' }); dropBall(); S.phase = 'dead'; S.phaseT = 0; S.nextPoss = 1 - S.poss; W.flashBoard(true); return; }
    if (b.owner < 0 && b.p.y < 0.5 && (b.p.x > 14.15 || Math.abs(b.p.z) > 7.65 || b.p.x < -0.3)) { hostEv('sfx', { n: 'whistle' }); hostEv('msg', { t: 'OUT OF BOUNDS', s: '' }); S.phase = 'dead'; S.phaseT = 0; S.nextPoss = b.shot ? 1 - b.shot.team : 1 - S.poss; return; }
  }
  if (S.phase === 'dead') {
    for (const a of S.ath) { a.ctrl.mx = a.ctrl.mz = 0; a.def = false; }
    const s = S.lastMade;
    if (s && S.phaseT > 0.35 && !s.celebrated) { s.celebrated = true; const a = S.ath[s.by]; if (a.act === 'idle') { a.act = 'cele'; a.actT = 0; a.celeType = (Math.random() * 3) | 0; } const o = S.ath[1 - s.by]; if (o.act === 'idle' && S.score[s.team] >= S.target) { o.act = 'sad'; o.actT = 0; } }
    if (S.score[0] >= S.target || S.score[1] >= S.target) { if (S.phaseT > 2.2) return endDuel(S.score[0] >= S.target ? 0 : 1); return; }
    if (S.phaseT > 0.9 && !replay && lastBucket && lastBucket.want && !online) { startReplay(); return; }
    if (S.phaseT > (s ? 1.8 : 1.1) && !replay) { W.flashBoard(false); S.lastMade = null; lastBucket = null; checkSetup(S.nextPoss); S.phase = 'check'; S.phaseT = 0; hostEv('msg', { t: 'CHECK', s: names()[S.nextPoss] + ' ball' }); }
  }
}
function dropBall() { const b = S.balls[0]; for (const a of S.ath) if (a.ball === b) { a.hasBall = false; a.ball = null; } if (b.owner >= 0) { b.owner = -1; b.v.set(0, 1, 0); } b.shot = null; }
function endDuel(w) {
  if (S.phase === 'over') return; S.phase = 'over';
  const mine = me(), won = w === mine; hostEv('over', { w, sc: [...S.score] });
  showDuelOver(w, S.score);
}
function showDuelOver(w, sc) {
  const won = w === me(); if (online) online.ended = true;
  save.games++; if (won) save.wins++; else save.losses++; persist();
  if (won) { if (online) complete('winOn'); else { complete('win1'); if (save.diff === 2) complete('win3'); } }
  const [n0, n1] = names();
  overScreen(won ? 'YOU WIN!' : (online ? names()[w] + ' wins' : 'Bot wins'), `${sc[0]} – ${sc[1]}`, `${esc(n0)} vs ${esc(n1)} · game to 11`, `Record: ${save.wins} W – ${save.losses} L`,
    online ? [['Find another match', () => { leaveOnline(); openDuel(); }, 1], ['Main menu', startTitle]] : [['Play again', () => startDuel(null), 1], ['Change opponent', openDuel], ['Main menu', startTitle]]);
  AU.crowdSwell(won ? 1.3 : 0.5, 3); AU.sfx('buzzer'); W.flashBoard(true);
}
function oppLeft() { if (!online) return; const ended = online.ended; online = null; if (ended) return; S.phase = 'over'; overScreen('Opponent left', '—', 'The other player left the match.', '', [['Back to 1v1 chooser', () => openDuel(), 1], ['Main menu', startTitle]]); }
function leaveOnline() { if (menu && menu._net) { try { menu._net.close(); } catch { } menu._net = null; } menu && menu.setTag(''); online = null; }

function overScreen(h, big, p, bestTxt, btns) {
  for (const a of S.ath) Object.assign(a.ctrl, { mx: 0, mz: 0, shoot: false, sprint: false });
  setState('over'); show('gcPad', false); show('gcMeter', false); show('gcOver');
  $('oh').textContent = h; $('ob').textContent = big; $('op').innerHTML = p; $('obest').textContent = bestTxt;
  $('gcOverBtns').innerHTML = btns.map(([t], i) => `<button class="gc-b ${btns[i][2] ? 'btn' : ''}" data-i="${i}">${esc(t)}</button>`).join('');
  $('gcOverBtns').querySelectorAll('button').forEach(b => b.onclick = () => { AU.sfx('select'); btns[+b.dataset.i][1](); });
}

// ---------------------------------------------------------------- replay
function markBucket(b) { const s = b.shot; lastBucket = { t: S.t, rel: S.t - s.t, want: s.kind === 'dunk' || s.pts >= 2 || s.swish || (S.mode === 'duel' && Math.max(...S.score) >= S.target) }; }
function record() {
  if (!recOn || mode === 'title') return;
  const b = S.balls[0]; rec.push({ t: S.t, a: S.ath.map((_, i) => ATH[i].snapshot()), b: b ? [b.p.x, b.p.y, b.p.z, b.mesh.quaternion.x, b.mesh.quaternion.y, b.mesh.quaternion.z, b.mesh.quaternion.w] : null, bend: S.MAIN.bend });
  while (rec.length && rec[0].t < S.t - 5) rec.shift();
}
function startReplay() {
  if (!lastBucket) return; const t0 = lastBucket.rel - 1.3, t1 = lastBucket.t + 0.9; const fr = rec.filter(f => f.t >= t0 && f.t <= t1); lastBucket.want = false;
  if (fr.length < 10) return;
  replay = { fr, clock: fr[0].t, t1: fr[fr.length - 1].t, i: 0, cam: Math.random() < 0.5 ? 0 : 1 };
  const tag = document.createElement('div'); tag.className = 'gc-replay'; tag.id = 'gcRep'; tag.textContent = 'REPLAY'; document.body.appendChild(tag);
  const sk = document.createElement('div'); sk.className = 'gc-skip'; sk.id = 'gcSkip'; sk.textContent = DESKTOP ? 'Space / Enter to skip' : 'Tap to skip'; document.body.appendChild(sk);
  AU.crowdSwell(0.5, 2);
}
function endReplay() { replay = null; $('gcRep')?.remove(); $('gcSkip')?.remove(); S.phaseT = 5; }
function replayStep(dt) {
  const r = replay; r.clock += dt * 0.42; while (r.i < r.fr.length - 1 && r.fr[r.i + 1].t <= r.clock) r.i++;
  const f = r.fr[r.i]; f.a.forEach((s, i) => ATH[i].applySnap(s));
  const b = S.balls[0]; if (b && f.b) { b.mesh.position.set(f.b[0], f.b[1], f.b[2]); b.mesh.quaternion.set(f.b[3], f.b[4], f.b[5], f.b[6]); b.blob.position.set(f.b[0], 0.007, f.b[2]); }
  S.MAIN.bend = f.bend; S.MAIN.H.pivot.rotation.z = f.bend;
  W.hoops.forEach(H => H.net.step(dt * 0.42, b ? b.mesh.position : null));
  if (r.clock >= r.t1) endReplay();
}

// ---------------------------------------------------------------- online sync
function hostEv(k, o = {}) { const e = Object.assign({ k }, o); handleNetEv(e); if (online && online.side === 0) online.ev.push(e); }
function handleNetEv(e) {
  if (e.k === 'msg') msg(e.t, e.s || '', 1.1);
  else if (e.k === 'sfx') { AU.sfx(e.n); if (e.n === 'buzzer') W.flashBoard(true); }
  else if (e.k === 'made') { $('gcS0').textContent = e.sc[0]; $('gcS1').textContent = e.sc[1]; score(e.sc[me()]); const [n0, n1] = names();
    W.setJumbo({ names: [n0.slice(0, 8).toUpperCase(), n1 === 'Bot' ? 'Bot' : n1.slice(0, 8).toUpperCase()], s0: e.sc[0], s1: e.sc[1], label: Math.max(...e.sc) >= 10 ? 'GAME POINT' : 'GAME TO 11', clock: 12 });
    pop((e.kind === 'dunk' ? 'SLAM! ' : '') + '+' + e.pts + (e.swish ? ' SWISH' : ''), C.RIM_X, C.RIM_Y + 0.7, 0, e.t === 0 ? '#ff9a5a' : '#5ff0e6', 30); }
  else if (e.k === 'fx' && online && online.side === 1) fx(e.e, me());
  else if (e.k === 'over' && online && online.side === 1) { S.phase = 'over'; showDuelOver(e.w, e.sc); }
}
const ATH_F = ['x', 'z', 'y', 'yaw', 'speed', 'act', 'actT', 'hand', 'hasBall', 'dribble', 'def', 'relT', 'sub', 'subT', 'celeType'];
function netTick(dt) {
  if (!online) return; online.sendT -= dt;
  if (online.side === 0) { if (online.sendT <= 0) { online.sendT = 0.05; const b = S.balls[0];
      online.d.send({ t: 's', a: S.ath.map(a => ATH_F.map(k => typeof a[k] === 'number' ? Math.round(a[k] * 1000) / 1000 : a[k])), b: b ? [b.p.x, b.p.y, b.p.z, b.v.x, b.v.y, b.v.z, b.owner].map(v => Math.round(v * 1000) / 1000) : null, sc: S.score, cl: Math.ceil(S.shotClock), ph: S.phase, bend: Math.round(S.MAIN.bend * 1000) / 1000, ev: online.ev.splice(0) }); } }
  else { const c = ctrlOut; if (online.sendT <= 0 || c.dirty) { online.sendT = 0.05; c.dirty = false; online.d.send({ t: 'i', mx: Math.round(c.mx * 100) / 100, mz: Math.round(c.mz * 100) / 100, sp: c.sprint ? 1 : 0, sh: c.shoot ? 1 : 0, q: c.q }); c.q = null; } }
}
function netMsg(m) {
  if (!online) return;
  if (online.side === 0) { const c = S.ath[1] && S.ath[1].ctrl; if (!c) return;
    if (m.t === 'i') { c.mx = clamp(+m.mx || 0, -1, 1); c.mz = clamp(+m.mz || 0, -1, 1); c.sprint = !!m.sp; if (m.q != null) c.q = clamp(+m.q, 0, 2); c.shoot = !!m.sh; }
    else if (m.t === 'b') { if (m.k === 'cross') c.cross = true; if (m.k === 'act') { c.steal = true; c.fake = true; } } }
  else if (m.t === 's') { online.last = m; online.lastAt = performance.now(); for (const e of m.ev || []) handleNetEv(e); }
}
function clientApply(dt) {
  const m = online.last; if (!m) return;
  m.a.forEach((arr, i) => { const a = S.ath[i]; if (!a) return; ATH_F.forEach((k, j) => { const v = arr[j]; if (k === 'x' || k === 'z' || k === 'y') a[k] += (v - a[k]) * Math.min(1, dt * 14); else if (k === 'yaw') { let d = v - a.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); a.yaw += d * Math.min(1, dt * 14); } else if (k === 'actT' || k === 'subT') { if (a['_' + k] !== v) { a['_' + k] = v; a[k] = v; } else a[k] += dt; } else a[k] = v; }); });
  const b = S.balls[0]; if (b && m.b) { const own = m.b[6]; if (own >= 0) { b.owner = own; } else { if (b.owner >= 0 || b.p.distanceTo(new T.Vector3(m.b[0], m.b[1], m.b[2])) > 0.35 || online.bAt !== online.lastAt) { if (b.owner >= 0 || b.p.distanceTo(new T.Vector3(m.b[0], m.b[1], m.b[2])) > 0.35) b.p.set(m.b[0], m.b[1], m.b[2]); else b.p.lerp(new T.Vector3(m.b[0], m.b[1], m.b[2]), 0.5); b.v.set(m.b[3], m.b[4], m.b[5]); online.bAt = online.lastAt; } b.owner = -1; } }
  S.MAIN.bend = m.bend || 0;
  if (m.sc) { $('gcS0').textContent = m.sc[0]; $('gcS1').textContent = m.sc[1]; }
  if (m.cl != null && m.cl !== online.cl) { online.cl = m.cl; $('gcClk').textContent = m.cl; for (const H of W.hoops) H.setClock(m.cl, m.cl <= 3); }
  S.phase = m.ph === 'over' ? S.phase : m.ph;
}

// ---------------------------------------------------------------- input
const keys = new Set(), ctrlOut = { mx: 0, mz: 0, sprint: false, shoot: false, q: null, dirty: false };
let tapAct = false, tapCross = false, joy = { x: 0, y: 0, id: null }, touchShoot = false, pressT = 0, shootDownT = 0, shootUpT = 0;
addEventListener('keydown', e => {
  if (e.code === 'Space' || e.code.startsWith('Arrow')) { if (window.__vr.state === 'play' || window.__vr.state === 'pause') e.preventDefault(); }
  if (replay && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) { endReplay(); e.preventDefault(); return; }
  if (e.repeat) return;
  AU.audioInit();
  if ((e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') && mode === 'title' && !$('gcTitle').classList.contains('gc-hide') && $('gcPanel').classList.contains('gc-hide') && $('go')) { e.preventDefault(); $('go').click(); return; }
  if (e.code === 'KeyM') { save.vol = save.vol > 0 ? 0 : 0.8; persist(); AU.setVolume(save.vol); toast(save.vol ? 'Sound on' : 'Muted'); return; }
  if (window.__vr.state === 'play') {
    if (e.code === 'Escape') { togglePause(); return; }
    if (e.code === 'KeyR' && !online) { restart(); return; }
    if (e.code === 'KeyE' || e.code === 'KeyF') tapAct = true;
    if (e.code === 'KeyQ') tapCross = true;
  }
  if (e.code === 'Space' && !keys.has('Space')) shootDownT = performance.now();
  keys.add(e.code);
});
addEventListener('keyup', e => { if (e.code === 'Space') shootUpT = performance.now(); keys.delete(e.code); });
addEventListener('blur', () => keys.clear());
function bindBtn(el, down, up) { el.addEventListener('pointerdown', e => { e.preventDefault(); AU.audioInit(); el.classList.add('down'); el.setPointerCapture(e.pointerId); down(); });
  const u = e => { el.classList.remove('down'); up && up(); }; el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u); }
bindBtn($('gcShoot'), () => { touchShoot = true; shootDownT = performance.now(); }, () => { touchShoot = false; shootUpT = performance.now(); });
bindBtn($('gcAct'), () => tapAct = true); bindBtn($('gcCross'), () => tapCross = true);
const J = $('gcJoy'), K = $('gcKnob');
J.addEventListener('pointerdown', e => { e.preventDefault(); AU.audioInit(); joy.id = e.pointerId; J.setPointerCapture(e.pointerId); joyMove(e); });
J.addEventListener('pointermove', e => { if (e.pointerId === joy.id) joyMove(e); });
const joyEnd = e => { if (e.pointerId !== joy.id) return; joy.id = null; joy.x = joy.y = 0; K.style.transform = ''; }; J.addEventListener('pointerup', joyEnd); J.addEventListener('pointercancel', joyEnd);
function joyMove(e) { const r = J.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2); const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } joy.x = dx; joy.y = dy; K.style.transform = `translate(${dx * 40}px,${dy * 40}px)`; }
$('gcStage').addEventListener('pointerdown', () => { if (replay) endReplay(); });
const camF = new T.Vector3(), camR = new T.Vector3();
function readInput() {
  let ix = 0, iy = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1; if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) iy += 1; if (keys.has('KeyS') || keys.has('ArrowDown')) iy -= 1;
  let sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  if (joy.id != null) { ix = joy.x; iy = -joy.y; if (Math.hypot(ix, iy) > 0.93) sprint = true; }
  const l = Math.hypot(ix, iy); if (l > 1) { ix /= l; iy /= l; }
  W.camera.getWorldDirection(camF); camF.y = 0; camF.normalize(); camR.crossVectors(camF, W.camera.up).normalize();
  const shoot = keys.has('Space') || touchShoot;
  const c = ctrlOut, wasShoot = c.shoot;
  c.mx = camR.x * ix + camF.x * iy; c.mz = camR.z * ix + camF.z * iy; c.sprint = sprint; c.shoot = shoot;
  if (shoot !== wasShoot) { c.dirty = true; if (shoot) pressT = shootDownT || performance.now(); else c.q = ((shootUpT > pressT ? shootUpT : performance.now()) - pressT) / 1000 / FILL; }
  const act = tapAct, cross = tapCross; tapAct = tapCross = false;
  if (online && online.side === 1) { if (act) online.d.send({ t: 'b', k: 'act' }); if (cross) online.d.send({ t: 'b', k: 'cross' }); if (shoot !== wasShoot && !shoot) {/* q sent with next input */ } return; }
  const a = S.ath[me()]; if (!a) return; const k = a.ctrl;
  if (mode !== 'showdown') { k.mx = c.mx; k.mz = c.mz; k.sprint = c.sprint; } k.shoot = c.shoot; k.steal = act; k.fake = act; k.cross = cross;
}
function togglePause() { if (online) return; paused = !paused; show('gcPause', paused); setState(paused ? 'pause' : 'play'); if (paused) keys.clear(); }
$('gcResume').onclick = () => togglePause();
$('gcRestart').onclick = () => { paused = false; restart(); };
$('gcQuit').onclick = () => { paused = false; startTitle(); };
$('gcSet2').onclick = () => { show('gcPause', false); settingsPanel(() => { show('gcPanel', false); show('gcPause', true); }); };
function restart() { hideAll(); if (mode === 'showdown') startShowdown(); else if (mode === 'practice') startPractice(); else if (mode === 'duel' && !online) startDuel(null); }
kbMenus({ onEscMenu: m => { if (m.id === 'gcPause') { togglePause(); return true; } if (m.id === 'gcPanel') { show('gcPanel', false); panel.back && panel.back(); return true; } if (m.classList.contains('dl-ov') && menu && !online) { menu.hide(); startTitle(); return true; } return false; } });

// ---------------------------------------------------------------- events → sound / fx
function processEvents() {
  const evs = S.ev.splice(0); const mine = me();
  for (const e of evs) {
    if (online && online.side === 0 && ['squeak', 'clank', 'board', 'bounce', 'score', 'dunk', 'block', 'steal', 'ankle', 'release', 'pick'].includes(e.k)) online.ev.push({ k: 'fx', e: { k: e.k, v: e.v, i: e.i, swish: e.swish, label: e.label, perfect: e.perfect, pts: e.pts } });
    fx(e, mine);
  }
}
function fx(e, mine) {
  switch (e.k) {
    case 'squeak': AU.sfx('squeak', e.soft ? 0.5 : 1); break;
    case 'clank': AU.sfx('clank', e.v); if (e.v > 0.5) W.cheer(0.15); break;
    case 'board': AU.sfx('board', e.v); break;
    case 'bounce': AU.sfx('dribble', e.v * 0.8); break;
    case 'pick': AU.sfx('pick'); break;
    case 'land': AU.sfx('dribble', 0.25); break;
    case 'takeoff': AU.sfx('squeak'); AU.crowdSwell(0.4, 1); break;
    case 'release': if (e.i === mine) { if (e.kind === 'jump') { const col = e.perfect ? '#3dff8a' : e.good ? '#ffffff' : '#ff6a5a'; showLabel(e.label, col); if (e.perfect) { AU.sfx('perfect'); if (mode === 'showdown') { sd.perfRun++; sd.bestRun = Math.max(sd.bestRun, sd.perfRun); } perfRun++; if (perfRun >= 3) complete('perf3'); } else { perfRun = 0; if (mode === 'showdown') sd.perfRun = 0; } } }
      AU.crowdBase(mode === 'duel' ? 0.13 : 0.1); setTimeout(() => AU.crowdBase(mode === 'duel' ? 0.09 : 0.07), 900); break;
    case 'score': { AU.sfx('swish', e.swish ? 1.2 : 0.8); const big = e.kind === 'dunk' ? 1.4 : e.pts >= 2 || e.money ? 1.0 : 0.7; AU.crowdSwell(big, 2.6); W.cheer(big);
      if (e.swish && e.kind !== 'dunk') pop('SWISH!', C.RIM_X, C.RIM_Y + 1.1, 0, '#ffffff', 22);
      if (e.by === mine && e.kind === 'dunk') complete('dunk'); break; }
    case 'dunk': AU.sfx('dunk'); camShake = 0.5; W.cheer(1.5); AU.crowdSwell(1.5, 3); msg('SLAM!', '', 1.0); break;
    case 'block': AU.sfx('block'); AU.crowdSwell(1, 2); W.cheer(0.8); msg('BLOCKED!', '', 0.9); camShake = 0.2; if (e.i === mine) complete('block'); break;
    case 'steal': AU.sfx('pick'); AU.crowdSwell(0.7, 1.6); msg('STOLEN!', '', 0.9); break;
    case 'ankle': AU.sfx('ooh'); AU.crowdSwell(0.9, 2); msg('ANKLES!', 'crossover', 1.0); W.cheer(0.7); if (e.i !== mine) complete('ankle'); break;
    case 'cross': AU.sfx('squeak'); break;
    case 'fake': AU.sfx('squeak', 0.6); break;
    case 'fx': fx(e.e, mine); break;
  }
}
let perfRun = 0;
function showLabel(t, col) { const l = $('gcLabel'); l.textContent = t; l.style.color = col; l.style.opacity = 1; clearTimeout(showLabel.t); showLabel.t = setTimeout(() => l.style.opacity = 0, 900); }

// ---------------------------------------------------------------- camera
const cam = { p: new T.Vector3(0, 9, 20), l: new T.Vector3(0, 1, 0), fov: 36 }, tp = new T.Vector3(), tl = new T.Vector3();
function camMode() { if (save.cam === 'broadcast') return 'broadcast'; if (save.cam === 'behind') return 'behind'; return innerWidth / innerHeight < 1 ? 'behind' : 'broadcast'; }
function updateCamera(dt, t) {
  const asp = innerWidth / innerHeight, portrait = asp < 1;
  let fov = 36, k = 1 - Math.exp(-dt * 3.5);
  const a = S.ath[me()] || S.ath[0], b = S.balls[0];
  const fx = b && b.owner < 0 ? lerp(a.x, b.p.x, 0.5) : a.x, fz = b && b.owner < 0 ? lerp(a.z, b.p.z, 0.5) : a.z;
  if (mode === 'title') { const an = t * 0.07; tp.set(Math.sin(an) * 17 + 2, 6.5 + Math.sin(t * 0.13) * 1.6, Math.cos(an) * 13.5); tl.set(5, 2.2, 0); fov = portrait ? 62 : 44; k = 1 - Math.exp(-dt * 1.5); }
  else if (replay) { const f = replay.fr[replay.i]; const bp = f.b ? tl.set(f.b[0], f.b[1], f.b[2]) : tl.set(C.RIM_X, 2.5, 0);
    if (replay.cam === 0) tp.set(C.RIM_X + 0.6, 1.0, 4.6); else tp.set(C.RIM_X - 4.5, 3.8, -5.2); tl.lerp(new T.Vector3(C.RIM_X - 1.5, 2.6, 0), 0.4); fov = portrait ? 58 : 40; k = 1 - Math.exp(-dt * 2.5); }
  else if (mode === 'showdown') { const dx = a.x - C.RIM_X, dz = a.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    tp.set(a.x + ux * 4.6 - uz * 0.9, 2.7, a.z + uz * 4.6 + ux * 0.9); tl.set(lerp(C.RIM_X, a.x, 0.18), 2.35, lerp(0, a.z, 0.18)); fov = portrait ? 66 : 48; }
  else if (camMode() === 'behind') { tp.set(fx - 10.8, 6.4, fz * 0.45); tl.set(Math.min(fx + 3.2, C.RIM_X - 0.5), 1.6, fz * 0.3); fov = portrait ? 62 : 46; }
  else { const cx = clamp(fx * 0.6 + 9 * 0.4, 3.8, 10.4); tp.set(cx, 6.9, 16.8); tl.set(cx + 0.4, 1.5, -0.6 + fz * 0.08); fov = asp < 1.45 ? 41 : 34; }
  if (introT < 2.4 && mode !== 'title') { introT += dt; const u = ease(clamp(introT / 2.4, 0, 1)); const sp = new T.Vector3(-2, 13, 8), sl = new T.Vector3(0, 9, 0); tp.lerpVectors(sp, tp, u); tl.lerpVectors(sl, tl, u); k = 1; }
  if (!(cam.p.lengthSq() < 1e5) || !(cam.l.lengthSq() < 1e5)) { cam.p.copy(tp); cam.l.copy(tl); } k = clamp(k, 0, 1);
  cam.p.lerp(tp, k); cam.l.lerp(tl, k); cam.fov += (fov - cam.fov) * k;
  W.camera.position.copy(cam.p);
  if (camShake > 0) { camShake = Math.max(0, camShake - dt); W.camera.position.x += (Math.random() - 0.5) * camShake * 0.5; W.camera.position.y += (Math.random() - 0.5) * camShake * 0.5; }
  W.camera.lookAt(cam.l); if (Math.abs(W.camera.fov - cam.fov) > 0.01) { W.camera.fov = cam.fov; W.camera.updateProjectionMatrix(); }
}

// ---------------------------------------------------------------- meter
const meterEl = $('gcMeter');
meterEl.querySelector('u').style.cssText = `bottom:${(SWEET - GOOD_W) / 1.15 * 100}%;height:${GOOD_W * 2 / 1.15 * 100}%`;
meterEl.querySelector('s').style.cssText = `bottom:${(SWEET - PERFECT_W) / 1.15 * 100}%;height:${PERFECT_W * 2 / 1.15 * 100}%`;
function updateMeter() {
  const a = S.ath[me()]; let m = -1;
  if (a && a.act === 'shoot' && a.relT < 0) m = online && online.side === 1 ? (ctrlOut.shoot ? (performance.now() - pressT) / 1000 / FILL : -1) : a.actT / FILL;
  const on = m >= 0; meterEl.classList.toggle('gc-hide', !on);
  if (on) { const [sx, sy] = toScreen(a.x, a.y + 2.1, a.z); meterEl.style.left = (sx + 46) + 'px'; meterEl.style.top = (sy - 60) + 'px'; meterEl.querySelector('i').style.height = Math.min(100, m / 1.15 * 100) + '%';
    const l = $('gcLabel'); l.style.left = (sx + 54) + 'px'; l.style.top = (sy - 88) + 'px'; }
  else if (a) { const [sx, sy] = toScreen(a.x, a.y + 2.1, a.z); const l = $('gcLabel'); if (l.style.opacity == 1) { l.style.left = (sx + 54) + 'px'; l.style.top = (sy - 88) + 'px'; } }
}

// ---------------------------------------------------------------- main loop
const NORENDER = qs.get('norender') === '1';
const ballSpinAx = new T.Vector3(), up = new T.Vector3(0, 1, 0);
let last = performance.now(), slow = 0, gT = 0; const DTMAX = Math.min(0.2, +(qs.get('dtmax') || 0.05));
const bounceSfx = () => AU.sfx('dribble', 0.55);
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.max(0, Math.min(DTMAX, (now - last) / 1000)); last = Math.max(last, now); gT += dt;
  window.__vr.frames = ++frames;
  if (msgT > 0) { msgT -= dt; if (msgT <= 0) $('gcMsg').classList.remove('on'); }
  // adaptive quality on auto
  if (save.gfx === 'auto' && mode !== 'title' && !qs.get('gfx')) { slow = dt > 0.034 ? slow + dt : Math.max(0, slow - dt * 0.5); if (slow > 3 && W.tier !== 'low') { W.setTier(W.tier === 'high' ? 'medium' : 'low'); slow = 0; } }
  const running = !paused && (window.__vr.state === 'play' || mode === 'title' || (mode === 'duel' && S.phase === 'over') || window.__vr.state === 'over');
  if (replay) { replayStep(dt); }
  else if (running) {
    if (window.__vr.state === 'play') readInput();
    if (online && online.side === 1) { clientApply(dt); for (const [i, a] of S.ath.entries()) { a.onBounce = bounceSfx; ATH[i].animate(a, dt, gT); }
      const b = S.balls[0]; if (b) { if (b.owner >= 0 && S.ath[b.owner] && S.ath[b.owner].ballPos) b.p.copy(S.ath[b.owner].ballPos); else { b.v.y -= 9.8 * dt; b.p.addScaledVector(b.v, dt); if (b.p.y < C.BALL_R) { b.p.y = C.BALL_R; b.v.y = Math.abs(b.v.y) * 0.7; } } }
      for (const r of S.RIMS) { r.H.pivot.rotation.z = r.s * (r === S.MAIN ? S.MAIN.bend : 0); }
    } else {
      if (mode === 'duel' && !online && S.ath[1]) S.botStep(1, dt);
      S.step(dt);
      for (const [i, a] of S.ath.entries()) { a.onBounce = bounceSfx; ATH[i].animate(a, dt, gT); }
      processEvents(); record();
    }
    netTick(dt);
    // balls: meshes, spin, shadows
    for (const b of S.balls) { b.mesh.position.copy(b.p);
      if (b.owner >= 0) { b.mesh.rotateOnWorldAxis(camR.set(1, 0, 0), dt * 6); }
      else { if (b.p.y <= C.BALL_R + 0.003) b.w.crossVectors(up, b.v).divideScalar(C.BALL_R); else b.w.multiplyScalar(Math.exp(-dt * 0.3)); const wl = b.w.length(); if (wl > 0.01) b.mesh.rotateOnWorldAxis(ballSpinAx.copy(b.w).divideScalar(wl), wl * dt); }
      b.blob.position.set(b.p.x, 0.007, b.p.z); const h = b.p.y; b.blob.scale.setScalar(0.32 + h * 0.08); b.blob.material.opacity = 0.9 / (1 + h * 0.8); }
    // nets
    const nb = S.balls.filter(b => Math.abs(Math.abs(b.p.x) - C.RIM_X) < 0.8 && b.p.y > 2.2 && b.p.y < 3.5);
    W.hoops.forEach(H => H.net.step(Math.min(dt, 1 / 30), nb.length ? nb[0].p : null));
  }
  W.update(dt, gT); updateCamera(dt, gT); updateMeter();
  if (window.__vr.state === 'play' && mode === 'duel') { const a = S.ath[me()]; $('gcAct').textContent = a && a.hasBall ? 'FAKE' : 'STEAL'; }
  if (!NORENDER) W.render();
  window.__dbg = { mode, phase: S.phase, tier: W.tier, calls: W.renderer.info.render.calls, tris: W.renderer.info.render.triangles, score: mode === 'duel' ? S.score.slice() : mode === 'showdown' ? sd.pts : pr.makes, sd: { t: Math.round(sd.t * 10) / 10, rack: sd.rack, idx: sd.idx, shots: sd.shots, makes: sd.makes },
    ath: S.ath.map(a => ({ x: +a.x.toFixed(2), z: +a.z.toFixed(2), act: a.act, ball: a.hasBall, m: +(a.meter || 0).toFixed(3) })), balls: S.balls.length, replay: !!replay, online: online ? online.side : null, poss: S.poss, shotClock: Math.round(S.shotClock * 10) / 10 };
}
window.__gcW = W; window.__gcS = S; startTitle();
requestAnimationFrame(frame);
const DUEL_ON = false; if (DUEL_ON && roomFromURL()) { AU.audioInit(); openDuel(); }
import('../social.js?v=1').then(m => m.presence && m.presence(ID)).catch(() => { });
