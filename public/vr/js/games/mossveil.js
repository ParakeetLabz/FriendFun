// Mossveil — a third-person exploration adventure through an ancient overgrown forest. VoxelRush masterpiece.
// Entry: page UI (title / chapters / settings / how-to / pause / results / photo mode), input (keyboard+mouse, touch), main loop, saves.
import { T, U, initGfx, autoTier, glowTex } from './mossveil-gfx.js?v=1';
import { createPlay } from './mossveil-play.js?v=5';
import { CHAPTERS, GLYPHS_PER, STORY } from './mossveil-levels.js?v=2';
import { CH2, ENDINGS, ENDING_TEXT } from './mossveil-ch2.js?v=2';
CHAPTERS[1] = CH2; GLYPHS_PER[1] = CH2.glyphs;
import { audioInit, SFX, setMood, setWater, setWind, setVolume, setMusic, suspend } from './mossveil-audio.js?v=1';
import { kbMenus, kbHint, kbd } from '../keys.js?v=1';

const OPEN = 2; // chapters playable in this version (Grove + Sunken Steps); the rest show as coming soon
const ID = 'mossveil', SAVE_K = 'voxelrush_mossveil_save', BEST_K = 'voxelrush_best_mossveil', SET_K = 'voxelrush_mossveil_settings';
const LOGF = /log=1/.test(location.search);
const TOUCH = matchMedia('(pointer: coarse)').matches;
const $ = id => document.getElementById(id);
const save = (() => { try { return JSON.parse(localStorage.getItem(SAVE_K)) || null; } catch (e) { return null; } })() || { unlocked: 0, glyphs: { 0: [], 1: [], 2: [], 3: [] }, done: {}, seen: 0 };
const settings = Object.assign({ gfx: 'auto', vol: 0.8, music: true, sens: 1, invert: false }, (() => { try { return JSON.parse(localStorage.getItem(SET_K)); } catch (e) { return null; } })() || {});
if (!save.endings) save.endings = {}; if (save.done[0] && OPEN > 1) save.unlocked = Math.max(save.unlocked, 1);
const OPEN_GLYPHS = GLYPHS_PER.slice(0, OPEN).reduce((a, b) => a + b, 0);
const writeSave = () => { try { localStorage.setItem(SAVE_K, JSON.stringify(save)); } catch (e) { } };
const totalGlyphs = () => Object.values(save.glyphs).reduce((a, g) => a + g.length, 0);
const writeBest = () => { const n = totalGlyphs(); const prev = +localStorage.getItem(BEST_K) || 0; if (n > prev) localStorage.setItem(BEST_K, n); };

// ---------------------------------------------------------------- page
document.title = 'Mossveil — VoxelRush';
document.body.className = 'mv';
const st = document.createElement('style'); st.textContent = `
.mv{margin:0;overflow:hidden;background:#0b120c;color:#f3f1e6;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;touch-action:none;-webkit-user-select:none;user-select:none}
.mv *{box-sizing:border-box}
#stage{position:fixed;inset:0}#stage canvas{display:block;width:100%;height:100%;transition:filter .4s}
.vig{position:fixed;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 45%,transparent 55%,rgba(5,10,6,.55) 100%);z-index:1}
.mvhud{position:fixed;left:0;right:0;top:0;display:flex;align-items:center;gap:10px;padding:10px 12px;padding-top:max(10px,env(safe-area-inset-top));z-index:5;pointer-events:none;font-weight:700}
.mvhud>*{pointer-events:auto}
.mvhud .back{color:#f3f1e6;text-decoration:none;background:rgba(14,24,16,.62);border:1px solid rgba(220,235,200,.18);border-radius:12px;padding:8px 12px;font-size:14px;backdrop-filter:blur(6px)}
.chip{background:rgba(14,24,16,.62);border:1px solid rgba(220,235,200,.18);border-radius:12px;padding:7px 12px;font-size:14px;backdrop-filter:blur(6px);display:flex;align-items:center;gap:7px}
.gly{width:16px;height:16px;border-radius:4px;background:radial-gradient(circle,#c9fff0 0,#5fe0c2 45%,#1d6a5a 100%);box-shadow:0 0 10px #6fffe0}
.sp{flex:1}.hbtn{cursor:pointer;color:#f3f1e6;font:700 14px system-ui;min-width:40px;height:36px}
.prompt{position:fixed;left:50%;bottom:22%;transform:translateX(-50%);z-index:5;background:rgba(14,24,16,.72);border:1px solid rgba(220,235,200,.25);border-radius:999px;padding:8px 16px;font-weight:700;font-size:15px;opacity:0;transition:opacity .2s;pointer-events:none}
.prompt kbd{background:#f3f1e6;color:#13200f;border-radius:6px;padding:1px 7px;margin-right:6px;font:800 13px system-ui}
.card{position:fixed;left:50%;bottom:max(16px,env(safe-area-inset-bottom));transform:translate(-50%,20px);width:min(640px,calc(100vw - 24px));z-index:6;display:flex;gap:12px;align-items:center;background:linear-gradient(135deg,rgba(18,34,30,.9),rgba(26,30,52,.86));border:1px solid rgba(170,230,255,.35);border-radius:18px;padding:12px 16px;box-shadow:0 10px 40px rgba(0,0,0,.4),0 0 30px rgba(140,220,255,.15) inset;opacity:0;transition:opacity .35s,transform .35s;pointer-events:none}
.card.on{opacity:1;transform:translate(-50%,0);pointer-events:auto}
.card canvas{flex:0 0 auto;width:54px;height:54px}.card b{color:#bfe8ff;display:block;font-size:13px;letter-spacing:.08em;text-transform:uppercase;margin-bottom:2px}
.card p{margin:0;font-size:15.5px;line-height:1.4;font-family:Georgia,"Palatino Linotype",serif}
.lb{position:fixed;left:0;right:0;height:0;background:#000;z-index:4;transition:height .8s}.lb.t{top:0}.lb.b{bottom:0}.cine .lb{height:11vh}
.ctitle{position:fixed;left:0;right:0;top:30%;text-align:center;z-index:5;pointer-events:none;opacity:0;transition:opacity 1.2s}
.ctitle.on{opacity:1}.ctitle small{display:block;letter-spacing:.4em;text-transform:uppercase;font-size:14px;color:#cfe3c0}
.ctitle h2{margin:6px 0 0;font:400 clamp(34px,7vw,64px) Georgia,"Palatino Linotype",serif;text-shadow:0 2px 30px rgba(0,0,0,.6),0 0 40px rgba(200,255,220,.3)}
.ctitle p{font:italic 16px Georgia,serif;color:#e8e2cc;max-width:560px;margin:10px auto 0;padding:0 16px;text-shadow:0 1px 8px #000}
.skip{position:fixed;right:16px;bottom:13vh;z-index:6;font-size:13px;opacity:.7;display:none}.cine .skip{display:block}
.fade{position:fixed;inset:0;background:#050806;z-index:20;pointer-events:none;opacity:0;transition:opacity .45s}
.over{position:fixed;inset:0;z-index:10;display:flex;align-items:center;justify-content:center;padding:16px}.over.hide{display:none}
.over.dim{background:rgba(6,12,8,.55);backdrop-filter:blur(4px)}
.panel{width:min(430px,100%);max-height:calc(100vh - 32px);overflow:auto;background:linear-gradient(160deg,rgba(24,40,28,.92),rgba(14,22,18,.94));border:1px solid rgba(220,235,200,.2);border-radius:22px;padding:22px;box-shadow:0 20px 60px rgba(0,0,0,.5);text-align:center;animation:pin .35s ease-out}
@keyframes pin{from{transform:scale(.94);opacity:0}to{transform:none;opacity:1}}
.panel h2{margin:0 0 6px;font:400 30px Georgia,"Palatino Linotype",serif}.panel p{color:#cfd8c4;line-height:1.5;margin:8px 0}
.btn{display:block;width:100%;margin:9px 0;padding:13px 16px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.07);color:#f3f1e6;font:700 16px system-ui;cursor:pointer;transition:transform .12s,background .2s}
.btn:hover{background:rgba(255,255,255,.14);transform:translateY(-1px)}.btn.pri{background:linear-gradient(135deg,#d9b25a,#a8792e);color:#1b1408;border:0;box-shadow:0 6px 20px rgba(217,178,90,.35)}
.btn[disabled]{opacity:.4;cursor:default}
.title{position:fixed;inset:0;z-index:10;display:flex;flex-direction:column;justify-content:flex-end;padding:24px;padding-bottom:max(24px,env(safe-area-inset-bottom));background:linear-gradient(180deg,rgba(0,0,0,.15),transparent 30%,transparent 50%,rgba(4,10,6,.7))}
.title.hide{display:none}.title .logo{margin:0 auto auto;padding-top:10vh;text-align:center}
.title h1{margin:0;font:400 clamp(54px,12vw,120px) Georgia,"Palatino Linotype",serif;letter-spacing:.04em;background:linear-gradient(180deg,#fff8de,#d9c27a 55%,#8fb36a);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 4px 24px rgba(0,0,0,.55)) drop-shadow(0 0 28px rgba(220,255,200,.25))}
.title .tag{font:italic 18px Georgia,serif;color:#e9e4cf;text-shadow:0 2px 10px #000;margin-top:4px}
.title .menu{width:min(360px,100%);margin:0 auto}.title .load{text-align:center;font-size:13px;color:#cfd8c4;min-height:18px}
.chs{display:grid;gap:10px;text-align:left}.chs button{display:flex;justify-content:space-between;align-items:center}
.row{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:12px 0;text-align:left}.row select,.row input{accent-color:#d9b25a;font:600 15px system-ui}
.seg{display:flex;gap:4px}.seg button{flex:1;padding:8px 6px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:#f3f1e6;font:700 13px system-ui;cursor:pointer}.seg button.on{background:#d9b25a;color:#1b1408}
.howto{text-align:left;font-size:14.5px;line-height:1.6}.howto kbd{background:#f3f1e6;color:#13200f;border-radius:5px;padding:0 6px;font:800 12px system-ui}
.big{font:400 46px Georgia,serif;margin:6px 0}.stars{display:flex;gap:6px;justify-content:center;margin:10px 0}.stars i{width:22px;height:22px;border-radius:6px;background:#2b3a30;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)}.stars i.on{background:radial-gradient(circle,#d9fff4 0,#5fe0c2 50%,#1d6a5a 100%);box-shadow:0 0 12px #6fffe0}
.pad{position:fixed;inset:0;z-index:4;pointer-events:none;display:none}.touch .pad.on{display:block}
.stick{position:absolute;left:max(24px,env(safe-area-inset-left));bottom:max(30px,env(safe-area-inset-bottom));width:130px;height:130px;border-radius:50%;background:rgba(255,255,255,.08);border:2px solid rgba(255,255,255,.22);pointer-events:auto;backdrop-filter:blur(3px)}
.stick i{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px;border-radius:50%;background:rgba(255,255,255,.35);box-shadow:0 4px 12px rgba(0,0,0,.3)}
.pbtns{position:absolute;right:max(20px,env(safe-area-inset-right));bottom:max(26px,env(safe-area-inset-bottom));width:190px;height:170px;pointer-events:none}
.pb{position:absolute;border-radius:50%;background:rgba(14,24,16,.55);border:2px solid rgba(255,255,255,.28);color:#fff;font:800 13px system-ui;pointer-events:auto;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(3px)}
.pb.on{background:rgba(217,178,90,.7)}
.photo{position:fixed;left:50%;bottom:max(14px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:8;display:none;gap:8px;flex-wrap:wrap;justify-content:center;background:rgba(10,16,12,.72);border:1px solid rgba(255,255,255,.15);border-radius:16px;padding:8px;width:max-content;max-width:calc(100vw - 20px)}
.photo.on{display:flex}.photo button{padding:9px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.07);color:#fff;font:700 13px system-ui;cursor:pointer}
.pmode .mvhud,.pmode .prompt,.pmode .card,.pmode .pad,.pmode .kb-hint{display:none!important}
.pop{position:fixed;z-index:7;pointer-events:none;font:800 18px system-ui;color:#bfffe9;text-shadow:0 0 12px #3fe0b8,0 2px 6px #000;animation:pop 1.2s ease-out forwards}
@keyframes pop{0%{transform:translate(-50%,0) scale(.6);opacity:0}15%{transform:translate(-50%,-10px) scale(1.15);opacity:1}100%{transform:translate(-50%,-70px) scale(1);opacity:0}}
.tmr{position:fixed;left:50%;top:70px;transform:translateX(-50%);z-index:5;width:180px;height:8px;border-radius:9px;background:rgba(0,0,0,.4);overflow:hidden;display:none}.tmr i{display:block;height:100%;background:linear-gradient(90deg,#7fe9ff,#d9fff4)}

.hearts{display:none;gap:3px}.hearts.on{display:flex}.hearts i{width:18px;height:16px;background:#e8506a;clip-path:path('M9 15C3 10 0 7 0 4.2 0 1.8 1.9 0 4.3 0 6.2 0 7.6 1.1 9 2.6 10.4 1.1 11.8 0 13.7 0 16.1 0 18 1.8 18 4.2 18 7 15 10 9 15Z');filter:drop-shadow(0 0 4px #ff6a8a)}.hearts i.off{background:#3a2a30;filter:none}.hearts.hit{animation:hsh .35s}
@keyframes hsh{0%,100%{transform:none}25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}
.bbar{position:fixed;left:50%;top:max(58px,calc(env(safe-area-inset-top) + 50px));transform:translateX(-50%);z-index:5;width:min(460px,calc(100vw - 28px));text-align:center;display:none;pointer-events:none}.bbar.on{display:block}
.bbar b{font:400 17px Georgia,serif;letter-spacing:.06em;text-shadow:0 2px 8px #000}.bbar div{height:12px;margin-top:4px;border-radius:9px;background:rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.25);overflow:hidden}.bbar i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#8a4cff,#d0a0ff);transition:width .3s}
.hurtv{position:fixed;inset:0;z-index:3;pointer-events:none;background:radial-gradient(ellipse at 50% 50%,transparent 50%,rgba(220,40,70,.5));opacity:0;transition:opacity .25s}
.choice{position:fixed;left:50%;bottom:max(184px,calc(env(safe-area-inset-bottom) + 174px));transform:translateX(-50%);z-index:7;display:none;gap:10px;flex-wrap:wrap;justify-content:center;width:min(520px,calc(100vw - 24px))}.choice.on{display:flex}.touch .choice{bottom:max(250px,calc(env(safe-area-inset-bottom) + 240px))}.choice.on~.prompt,body:has(.choice.on) .prompt{opacity:0!important}
.choice button{flex:1;min-width:150px;padding:13px 14px;border-radius:14px;border:1px solid rgba(255,255,255,.2);font:800 15px system-ui;cursor:pointer;color:#fff}.choice .cf{background:linear-gradient(135deg,#2fb89a,#1a6a5a)}.choice .cs{background:linear-gradient(135deg,#7a5a9a,#3a2a5a)}.choice small{display:block;font:600 11.5px system-ui;opacity:.8;margin-top:2px}
.ends{text-align:left;font-size:14px;margin:10px 0}.ends div{padding:7px 10px;border-radius:10px;background:rgba(255,255,255,.05);margin:5px 0}.ends div.on{background:rgba(95,224,194,.16);border:1px solid rgba(95,224,194,.4)}.ends small{display:block;opacity:.7}
@media (max-width:520px){.chip{font-size:12px;padding:6px 9px}.mvhud .back{font-size:12px;padding:7px 9px}.card p{font-size:14px}.ctitle p{font-size:14px}}
`;
document.head.appendChild(st);
if (/nofx=1/.test(location.search)) { const s2 = document.createElement('style'); s2.textContent = '*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;filter:none!important}'; document.head.appendChild(s2); }
document.body.innerHTML = `
<div id="stage"></div><div class="vig"></div><div class="lb t"></div><div class="lb b"></div>
<div class="mvhud" id="hud"><a class="back" href="../index.html">← VoxelRush</a><span class="chip" id="chn">Mossveil</span><span class="chip hearts" id="hearts"></span><span class="sp"></span>
 <span class="chip"><span class="gly"></span><span id="score">0</span><span id="gch" style="opacity:.7"></span></span>
 <button class="chip hbtn" id="bphoto" title="Photo mode (P)">Photo</button><button class="chip hbtn" id="bpause" title="Pause (Esc)">II</button></div>
<div class="prompt" id="prompt"></div><div class="bbar" id="bbar"><b id="bname"></b><div><i id="bhp"></i></div></div><div class="hurtv" id="hurtv"></div>
<div class="choice" id="choice"><button class="cf" id="chf">Free the Warden<small>E / USE</small></button><button class="cs" id="chs">Shatter it<small>Q / LIGHT</small></button></div><div class="tmr" id="tmr"><i id="tmri"></i></div>
<div class="card" id="card"><canvas id="mothc" width="108" height="108"></canvas><div><b>Ilvi</b><p id="ctext"></p></div></div>
<div class="ctitle" id="ctitle"><small id="csub"></small><h2 id="cname"></h2><p id="cline"></p></div><div class="skip" id="skip">Press any key / tap to skip</div>
<div class="pad" id="pad"><div class="stick" id="stick"><i id="knob"></i></div>
 <div class="pbtns"><div class="pb" id="tj" style="right:0;bottom:0;width:84px;height:84px;font-size:15px">JUMP</div><div class="pb" id="tu" style="right:96px;bottom:8px;width:62px;height:62px">USE</div>
 <div class="pb" id="tr" style="right:14px;bottom:98px;width:58px;height:58px">RUN</div><div class="pb" id="tc" style="right:96px;bottom:86px;width:50px;height:50px;font-size:11px">CAM</div><div class="pb" id="tl" style="right:30px;bottom:166px;width:64px;height:64px;font-size:11.5px;display:none;border-color:rgba(255,226,150,.6)">LIGHT</div></div></div>
<div class="photo kb-menu" id="photo"><button id="ppose">Pose: none</button><button id="pfilt">Filter: natural</button><button id="pzin">Zoom +</button><button id="pzout">Zoom −</button><button id="psnap">Save photo</button><button id="pexit">Done</button></div>
<div class="title" id="title"><div class="logo"><h1>Mossveil</h1><div class="tag">A journey through the sleeping forest</div></div>
 <div class="menu"><div class="load" id="load">Growing the forest…</div><button class="btn pri" id="go">Play</button><button class="btn" id="bch">Chapters</button><button class="btn" id="bset">Settings</button><button class="btn" id="bhow">How to play</button></div></div>
<div class="over dim hide" id="pnl"><div class="panel" id="pnlb"></div></div>
<div class="fade" id="fade"></div>`;
if (TOUCH) document.body.classList.add('touch');
import('../social.js?v=1').then(m => m.presence(ID)).catch(() => { });
kbMenus({ onEscMenu: () => { if ($('pnl').classList.contains('hide')) return false; closePanel(); return true; } });
kbHint(kbd('[WASD] move · [Mouse] look · [Space] jump · [Shift] run · [E] use · [Q] lantern flash · [P] photo · [Esc] pause'));

// moth portrait
(() => { const c = $('mothc'), g = c.getContext('2d'); const gr = g.createRadialGradient(54, 54, 4, 54, 54, 54); gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.4, 'rgba(160,230,255,.6)'); gr.addColorStop(1, 'rgba(120,150,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 108, 108);
  g.fillStyle = 'rgba(190,235,255,.85)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(54 + s * 22, 44, 22, 15, s * -0.5, 0, 7); g.fill(); g.beginPath(); g.ellipse(54 + s * 17, 66, 13, 10, s * 0.4, 0, 7); g.fill(); }
  g.fillStyle = '#fff6d8'; g.beginPath(); g.ellipse(54, 56, 7, 18, 0, 0, 7); g.fill(); g.fillStyle = '#29224a'; g.beginPath(); g.arc(50, 44, 2.4, 0, 7); g.arc(58, 44, 2.4, 0, 7); g.fill();
  g.strokeStyle = '#fff6d8'; g.lineWidth = 2; g.beginPath(); g.moveTo(51, 39); g.quadraticCurveTo(44, 26, 38, 24); g.moveTo(57, 39); g.quadraticCurveTo(64, 26, 70, 24); g.stroke(); })();

// ---------------------------------------------------------------- engine
const tier = settings.gfx === 'auto' ? autoTier() : settings.gfx;
const G = initGfx(tier);
$('stage').appendChild(G.renderer.domElement);
addEventListener('resize', () => G.resize());
const S = { state: 'menu', frames: 0, ch: 0, run: null, fps: 0, cardQ: [], cardT: 0, typed: 0, lastStep: 0, photoFilt: 0, titleT: 0 };
window.__vr = S;
let P = null, ready = false, pendingStart = null;
const FILTERS = [['natural', ''], ['golden', 'sepia(.35) saturate(1.25) contrast(1.05) brightness(1.04)'], ['misty', 'saturate(.7) brightness(1.1) contrast(.92)'], ['vivid', 'saturate(1.45) contrast(1.08)'], ['mono', 'grayscale(1) contrast(1.15)']];

// particles: glow sprite pool for pickups
const sparks = []; const sparkM = () => new T.SpriteMaterial({ map: glowTex(), color: 0x9fffe8, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
function burst(p, col = 0x9fffe8, n = 26) { for (let i = 0; i < n; i++) { let s = sparks.find(s => s.life <= 0); if (!s) { if (sparks.length > 80) break; s = { sp: new T.Sprite(sparkM()), life: 0, v: new T.Vector3() }; G.scene.add(s.sp); sparks.push(s); }
  s.sp.material.color.set(col); s.sp.position.copy(p); s.v.set((Math.random() - 0.5) * 4, Math.random() * 4 + 1, (Math.random() - 0.5) * 4); s.life = 0.8 + Math.random() * 0.6; s.sp.visible = true; } }
function updSparks(dt) { for (const s of sparks) { if (s.life <= 0) continue; s.life -= dt; s.v.y -= 3 * dt; s.sp.position.addScaledVector(s.v, dt); s.sp.scale.setScalar(0.35 * Math.max(0, s.life)); s.sp.material.opacity = Math.min(1, s.life * 1.5); if (s.life <= 0) s.sp.visible = false; } }
function popText(txt, wp) { const v = wp.clone().project(G.camera); const d = document.createElement('div'); d.className = 'pop'; d.textContent = txt; d.style.left = (v.x * 0.5 + 0.5) * innerWidth + 'px'; d.style.top = (-v.y * 0.5 + 0.5) * innerHeight + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 1300); }

// ---------------------------------------------------------------- story cards
function say(text) { S.cardQ.push(text); if (S.cardQ.length === 1) showCard(); }
function showCard() { const t = S.cardQ[0]; if (!t) { $('card').classList.remove('on'); return; } $('ctext').textContent = ''; S.typed = 0; S.cardT = 2.8 + t.length * 0.045; $('card').classList.add('on'); SFX.talk(); }
function updCard(dt) { const t = S.cardQ[0]; if (!t) return; if (S.typed < t.length) { S.typed = Math.min(t.length, S.typed + dt * 48); $('ctext').textContent = t.slice(0, S.typed | 0); return; } S.cardT -= dt; if (S.cardT <= 0) nextCard(); }
function nextCard() { S.cardQ.shift(); if (S.cardQ.length) showCard(); else $('card').classList.remove('on'); }
$('card').addEventListener('pointerdown', e => { e.stopPropagation(); const t = S.cardQ[0]; if (t && S.typed < t.length) S.typed = t.length; else nextCard(); });

// ---------------------------------------------------------------- events from gameplay
function ev(type, o) {
  const run = S.run || (S.run = { t: 0 });
  if (type === 'glyph') { SFX.glyph(); burst(new T.Vector3(o.x, o.y, o.z)); popText('+1 Glyph', new T.Vector3(o.x, o.y + 0.6, o.z)); const arr = save.glyphs[S.ch]; if (!arr.includes(o.idx)) arr.push(o.idx); writeSave(); writeBest(); hudGlyphs();
    if (!save.firstGlyph) { save.firstGlyph = 1; say('Wonderful! Every glyph you find awakens a memory of the forest. Each chapter hides its own.'); } }
  else if (type === 'checkpoint') { SFX.checkpoint(); burst(new T.Vector3(o.x, o.y + 1.8, o.z), 0xffc070, 14); }
  else if (type === 'talk') say(o.text);
  else if (type === 'jump') SFX.jump();
  else if (type === 'push') SFX.grind();
  else if (type === 'plate') SFX.click();
  else if (type === 'gate') { SFX.rumble(); SFX.solve(); }
  else if (type === 'bridge') { SFX.rumble(); }
  else if (type === 'recv') { SFX.solve(); burst(new T.Vector3(o.x, o.y, o.z), 0xbff6ff, 30); }
  else if (type === 'turn') { SFX.grind(); }
  else if (type === 'lever') SFX.lever();
  else if (type === 'hurt') { if (o === 'water') SFX.splash(); else SFX.ouch(); $('fade').style.opacity = 0.85; setTimeout(() => $('fade').style.opacity = 0, 520);
    if (o === 'thorns' && !run.toldThorn) { run.toldThorn = 1; setTimeout(() => say('Ouch, prickly! I carried you back to the last lantern. Try another way around.'), 700); }
    if (o !== 'thorns' && !run.toldFall) { run.toldFall = 1; setTimeout(() => say('Whoops! Don\'t worry — I\'ll always bring you back to the last lantern you lit.'), 700); } }
  else if (type === 'exit') { SFX.win(); setTimeout(chapterDone, 1800); }
  else if (type === 'cineEnd') { document.body.classList.remove('cine'); $('ctitle').classList.remove('on'); }
  // ---- creatures, hearts, bosses, endings (Chapter II) ----
  else if (type === 'ouch') { SFX.ouch(); hudHearts(); const h = $('hearts'); h.classList.remove('hit'); void h.offsetWidth; h.classList.add('hit'); $('hurtv').style.opacity = 1; setTimeout(() => $('hurtv').style.opacity = 0, 260);
    if (o <= 0 && !run.toldHearts) { run.toldHearts = 1; setTimeout(() => say('Out of hearts! I carried you back to the lantern and filled them up again.'), 700); } }
  else if (type === 'flash') { SFX.checkpoint(); }
  else if (type === 'heal') { SFX.checkpoint(); burst(new T.Vector3(o.x, o.y + 1.8, o.z), 0xff8aa0, 10); }
  else if (type === 'poof') { SFX.glyph(); if (!run.toldPoof) { run.toldPoof = 1; say(o.type === 'wisp' ? 'The light melts the murk right out of it! It was only a wisp of fog.' : 'It popped into a puff of moss and scurried home!'); } }
  else if (type === 'stomp') { SFX.land(2); }
  else if (type === 'flip') { SFX.click(); if (!run.toldFlip) { run.toldFlip = 1; say('It flipped over! Bump into it now, before it rolls back.'); } }
  else if (type === 'briar') { SFX.solve(); if (!run.toldBriar) { run.toldBriar = 1; say('The briars curl away from the light!'); } }
  else if (type === 'pip') { SFX.win(); burst(new T.Vector3(P.p.x, P.p.y + 1.4, P.p.z), 0x9fffe0, 30); say('A tiny turtle-spirit! "I\'m Pip! I got lost in the murk and the briars grabbed me. My big friend is somewhere in the lake..." Pip wants to come with us!'); }
  else if (type === 'say') say(o);
  else if (type === 'spit') SFX.tick();
  else if (type === 'splat') SFX.splash();
  else if (type === 'miniwake') { SFX.rumble(); say('The Briar Matriarch is awake! Dodge the seed pods — watch the rings on the ground. When her flower opens, flash your lantern!'); }
  else if (type === 'minihit') { SFX.lever(); if (o === 2) say('Her petals snapped shut! Keep dodging and wait for the flower to open again.'); }
  else if (type === 'mini') { SFX.solve(); SFX.win(); say('She\'s calm now — just a sleepy flowering bush. Look, the western seal-stone is glowing! And something sparkly came down for you.'); }
  else if (type === 'slam') { SFX.land(4); SFX.rumble(); shake(0.35); }
  else if (type === 'bosswake') { SFX.rumble(); document.body.classList.add('cine'); setMood(2); say('The water is moving... Something enormous is rising from the pool!'); }
  else if (type === 'bossready') { say('It\'s the Drowned Warden, clouded by murk! Watch the orange ring — its fist will slam there. Dodge, then hop on the stuck fist!'); }
  else if (type === 'bossphase') { SFX.rumble(); shake(0.5); say(o === 2 ? 'It\'s calling murk wisps! Flash them away — and look out for orbs from its heart.' : 'Last stretch! The murk tide is coming — jump over it!'); }
  else if (type === 'bosshit') { SFX.lever(); SFX.land(3); shake(0.25); }
  else if (type === 'kneel') { SFX.solve(); setMood(1); say('The Warden kneels... the murk is fading from its eyes. What should we do?'); }
  else if (type === 'choice') { $('choice').classList.add('on'); S.cardQ = []; say('Free the Warden with E / USE — or shatter it with your lantern flash (Q / LIGHT). Your choice changes how this chapter ends.'); }
  else if (type === 'ending') { $('choice').classList.remove('on'); S.cardQ = []; for (const t of ENDING_TEXT[o]) say(t); say('The Moon Gate is glowing. Step through it when you\'re ready.'); }
}
function hudHearts() { const h = $('hearts'); const mx = P ? P.maxHp : 0; S.lastHp = P ? P.hp : 0; h.classList.toggle('on', !!mx); $('tl').style.display = mx ? 'flex' : 'none'; if (!mx) return; h.innerHTML = Array.from({ length: mx }, (_, k) => `<i class="${k < P.hp ? '' : 'off'}"></i>`).join(''); }
let shakeT = 0; function shake(a) { shakeT = Math.max(shakeT, a); }
function hudBar() { const b = P && P.lv.x ? P.lv.x.bar : null; $('bbar').classList.toggle('on', !!b); if (!b) return; $('bname').textContent = b.name; $('bhp').style.width = (b.hp / b.max * 100) + '%'; }
function hudGlyphs() { $('score').textContent = totalGlyphs(); $('gch').textContent = P ? ' · ' + save.glyphs[S.ch].length + '/' + GLYPHS_PER[S.ch] + ' here' : ''; }

// ---------------------------------------------------------------- flow
function boot() {
  $('load').textContent = 'Growing the forest…';
  setTimeout(() => {
    P = createPlay(G, ev); P.load(CHAPTERS[0], { glyphs: save.glyphs[0] }); P.cine = null; ready = true;
    const hd = (location.search.match(/hide=([\w,]+)/) || [])[1]; if (hd) for (const k of hd.split(',')) { if (k === 'world') P.world.root.visible = false; else if (k === 'lv') P.lv.root.visible = false; else if (/^w\d+$/.test(k)) P.world.root.children[+k.slice(1)].visible = false; }
    $('load').textContent = save.unlocked > 0 || totalGlyphs() ? `Glyphs found: ${totalGlyphs()} / ${OPEN_GLYPHS}` : '';
    $('go').textContent = save.unlocked > 0 || save.seen ? 'Continue' : 'Play';
    if (pendingStart != null) { const c = pendingStart; pendingStart = null; startChapter(c); }
  }, 30);
}
function startChapter(i) {
  audioInit(); setVolume(settings.vol); setMusic(settings.music);
  if (!ready) { pendingStart = i; $('load').textContent = 'Almost ready…'; return; }
  closePanel(); $('title').classList.add('hide');
  $('fade').style.opacity = 1;
  setTimeout(() => {
    S.ch = i; P.load(CHAPTERS[i], { glyphs: save.glyphs[i] }); S.run = { t: 0 };
    setMood(i); save.seen = 1; writeSave();
    $('chn').textContent = CHAPTERS[i].name; hudGlyphs(); hudHearts(); $('choice').classList.remove('on');
    S.state = 'play'; S.cardQ = []; $('card').classList.remove('on');
    $('csub').textContent = CHAPTERS[i].sub; $('cname').textContent = CHAPTERS[i].name; $('cline').textContent = i === 0 ? STORY.intro.join(' ') : '';
    if (P.cine) { document.body.classList.add('cine'); $('ctitle').classList.add('on'); }
    $('pad').classList.add('on');
    $('fade').style.opacity = 0;
    requestLock();
  }, 450);
}
function chapterDone() {
  const i = S.ch; save.done[i] = true; save.unlocked = Math.max(save.unlocked, Math.min(OPEN - 1, i + 1)); writeSave(); writeBest();
  S.state = 'over'; unlock();
  const n = save.glyphs[i].length, last = i + 1 >= OPEN;
  const end = P.lv.x && P.lv.x.ending; if (end) { save.endings[end] = true; writeSave(); }
  const endHtml = end ? `<p style="font:400 22px Georgia,serif;color:#bff6e4;margin:2px 0">Ending: ${ENDINGS.find(e => e.id === end).name}</p><p style="font-family:Georgia,serif;font-style:italic">${ENDING_TEXT[end].join(' ')}</p>
    <div class="ends"><b>Endings found ${ENDINGS.filter(e => save.endings[e.id]).length} / ${ENDINGS.length}</b>${ENDINGS.map(e => `<div class="${save.endings[e.id] ? 'on' : ''}">${save.endings[e.id] ? e.name : '???'}<small>${e.hint}</small></div>`).join('')}</div>` : `<p style="font-family:Georgia,serif;font-style:italic">${STORY.ends[i]}</p>`;
  openPanel(`<h2>${last ? 'Chapter complete!' : 'Chapter complete'}</h2>${endHtml}${last ? '<p>More chapters of Mossveil are coming soon.</p>' : ''}
    <div class="big">${n} / ${GLYPHS_PER[i]}</div><div class="stars">${Array.from({ length: GLYPHS_PER[i] }, (_, k) => `<i class="${k < n ? 'on' : ''}"></i>`).join('')}</div>
    <p>Glyphs this chapter · total ${totalGlyphs()} / ${OPEN_GLYPHS} · time ${fmtT(S.run.t)}</p>
    ${last ? `<button class="btn pri" id="go2">${end ? 'Replay for another ending' : 'Play the Grove again'}</button>` : '<button class="btn pri" id="go2">Next chapter</button>'}
    <button class="btn" id="rp">Replay this chapter</button><button class="btn" id="tch">Chapters</button>`, true);
  $('go2').onclick = () => startChapter(last ? (end ? i : 0) : i + 1); $('rp').onclick = () => startChapter(i); $('tch').onclick = chaptersPanel;
}
const fmtT = s => `${s / 60 | 0}:${String(s % 60 | 0).padStart(2, '0')}`;
function openPanel(html, keep) { $('pnlb').innerHTML = html; $('pnl').classList.remove('hide'); $('pnl').dataset.keep = keep ? 1 : ''; const b = $('pnlb').querySelector('.btn'); b && setTimeout(() => b.focus({ preventScroll: true }), 30); }
function closePanel() { if (!$('pnl').classList.contains('hide') && $('pnl').dataset.keep && S.state === 'over') return; $('pnl').classList.add('hide'); if (S.state === 'pause') resume(); }
function chaptersPanel() {
  openPanel(`<h2>Chapters</h2><div class="chs">${CHAPTERS.map((c, i) => `<button class="btn" data-c="${i}" ${i >= OPEN || i > save.unlocked ? 'disabled' : ''}><span><small style="opacity:.6">${c.sub}</small><br>${c.name}</span><span>${i >= OPEN ? 'Coming soon' : i > save.unlocked ? 'Locked' : save.glyphs[i].length + '/' + GLYPHS_PER[i]}</span></button>`).join('')}</div><button class="btn" id="cb">Back</button>`);
  $('pnlb').querySelectorAll('[data-c]').forEach(b => b.onclick = () => startChapter(+b.dataset.c)); $('cb').onclick = () => { $('pnl').classList.add('hide'); if (S.state === 'pause') pausePanel(); };
}
function settingsPanel(back) {
  const seg = (k, opts) => `<div class="seg" data-k="${k}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(settings[k]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  openPanel(`<h2>Settings</h2>
    <div class="row"><span>Graphics</span>${seg('gfx', [['auto', 'Auto'], ['low', 'Low'], ['med', 'Medium'], ['high', 'High']])}</div>
    <p style="font-size:12.5px;margin-top:-6px;text-align:left;opacity:.7">Now: ${tier}. Changing it reloads the forest.</p>
    <div class="row"><span>Volume</span><input type="range" id="svol" min="0" max="1" step="0.05" value="${settings.vol}"></div>
    <div class="row"><span>Music</span>${seg('music', [[true, 'On'], [false, 'Off']])}</div>
    <div class="row"><span>Look speed</span><input type="range" id="ssens" min="0.4" max="2" step="0.1" value="${settings.sens}"></div>
    <div class="row"><span>Invert look Y</span>${seg('invert', [[false, 'No'], [true, 'Yes']])}</div>
    <button class="btn" id="sb">Back</button>`);
  $('pnlb').querySelectorAll('.seg').forEach(sg => sg.querySelectorAll('button').forEach(b => b.onclick = () => { const k = sg.dataset.k; let v = b.dataset.v; if (v === 'true') v = true; else if (v === 'false') v = false;
    settings[k] = v; localStorage.setItem(SET_K, JSON.stringify(settings)); sg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    if (k === 'gfx') location.reload(); if (k === 'music') setMusic(v); }));
  $('svol').oninput = e => { settings.vol = +e.target.value; setVolume(settings.vol); localStorage.setItem(SET_K, JSON.stringify(settings)); };
  $('ssens').oninput = e => { settings.sens = +e.target.value; localStorage.setItem(SET_K, JSON.stringify(settings)); };
  $('sb').onclick = () => { $('pnl').classList.add('hide'); if (back) back(); };
}
function howPanel(back) {
  openPanel(`<h2>How to play</h2><div class="howto">
    <p><b>Explore</b> the sleeping forest with Ilvi the lantern moth. Find the six glowing <b>glyph stones</b> hidden in each chapter, solve the old puzzles, and reach the glowing gate.</p>
    <p>${TOUCH ? 'Left stick: move · drag the screen: look · pinch: zoom · JUMP, USE (turn statues, pull levers), RUN, CAM (photo mode)' : '<kbd>W A S D</kbd> move · <kbd>Mouse</kbd> look (click to capture) · <kbd>Space</kbd> jump · <kbd>Shift</kbd> run · <kbd>E</kbd> use · <kbd>P</kbd> photo mode · <kbd>[</kbd> <kbd>]</kbd> turn camera · wheel zoom · <kbd>Esc</kbd> pause · <kbd>R</kbd> restart chapter'}</p>
    <p><b>Puzzles:</b> walk into rune blocks to push them · stand or put blocks on round plates · turn owl statues to aim beams of light · pull levers to raise stone bridges (hurry!) · walk into ivy to climb.</p>
    <p><b>Creatures (Chapter II):</b> you have hearts. Flash your lantern (${TOUCH ? 'LIGHT button' : '<kbd>Q</kbd> or right-click'}) to melt murk wisps, flip thornback beetles, make mossguards sleepy and clear briar hedges. Jump on beetles and mossguards to pop them. Bosses show a health bar — watch the glowing rings on the ground and dodge!</p>
    <p><b>Careful:</b> thornbrambles prickle and deep water is too deep — Ilvi always carries you back to the last stone lantern you lit.</p></div><button class="btn" id="hb">Back</button>`);
  $('hb').onclick = () => { $('pnl').classList.add('hide'); if (back) back(); };
}
function pausePanel() {
  openPanel(`<h2>Paused</h2><p>${CHAPTERS[S.ch].name} · glyphs ${save.glyphs[S.ch].length}/${GLYPHS_PER[S.ch]}</p><button class="btn pri" id="pr">Resume</button><button class="btn" id="prs">Restart chapter</button><button class="btn" id="pph">Photo mode</button><button class="btn" id="pch">Chapters</button><button class="btn" id="pst">Settings</button><button class="btn" id="phw">How to play</button><a class="btn" href="../index.html" style="text-decoration:none">Back to VoxelRush</a>`);
  $('pr').onclick = resume; $('prs').onclick = () => startChapter(S.ch); $('pph').onclick = () => { resume(); photo(true); }; $('pch').onclick = chaptersPanel; $('pst').onclick = () => settingsPanel(pausePanel); $('phw').onclick = () => howPanel(pausePanel);
}
function pause() { if (S.state !== 'play') return; if (P.photo) photo(false); S.state = 'pause'; unlock(); pausePanel(); suspend(true); }
function resume() { if (S.state !== 'pause') return; S.state = 'play'; $('pnl').classList.add('hide'); suspend(false); requestLock(); }
$('go').onclick = () => startChapter(firstOpen());
const firstOpen = () => { for (let i = 0; i <= save.unlocked; i++) if (!save.done[i]) return i; return save.unlocked; };
$('bch').onclick = chaptersPanel; $('bset').onclick = () => settingsPanel(); $('bhow').onclick = () => howPanel();
$('bpause').onclick = () => S.state === 'play' ? pause() : resume();
$('bphoto').onclick = () => photo(!P.photo);

// ---------------------------------------------------------------- photo mode
const POSES = [null, 'wave', 'cheer'];
function photo(on) {
  if (!P || S.state !== 'play') return; if (on && P.cine) return;
  if (on) { P.photo = { pose: null, fov: 45, pi: 0 }; P.cam.tdist = 5; document.body.classList.add('pmode'); $('photo').classList.add('on'); }
  else { P.photo = null; document.body.classList.remove('pmode'); $('photo').classList.remove('on'); G.renderer.domElement.style.filter = ''; S.photoFilt = 0; $('pfilt').textContent = 'Filter: natural'; P.cam.tdist = 6.5; }
}
$('ppose').onclick = () => { const p = P.photo; p.pi = (p.pi + 1) % POSES.length; p.pose = POSES[p.pi]; $('ppose').textContent = 'Pose: ' + (p.pose || 'none'); };
$('pfilt').onclick = () => { S.photoFilt = (S.photoFilt + 1) % FILTERS.length; const f = FILTERS[S.photoFilt]; G.renderer.domElement.style.filter = f[1]; $('pfilt').textContent = 'Filter: ' + f[0]; };
$('pzin').onclick = () => { P.photo.fov = Math.max(20, P.photo.fov - 7); }; $('pzout').onclick = () => { P.photo.fov = Math.min(75, P.photo.fov + 7); };
$('pexit').onclick = () => photo(false);
$('psnap').onclick = () => { G.render(); const src = G.renderer.domElement; const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const g = c.getContext('2d'); g.filter = FILTERS[S.photoFilt][1] || 'none'; g.drawImage(src, 0, 0);
  g.filter = 'none'; g.font = `600 ${Math.round(c.height * 0.028)}px Georgia, serif`; g.fillStyle = 'rgba(255,248,222,.85)'; g.fillText('Mossveil · ' + CHAPTERS[S.ch].name, c.height * 0.03, c.height * 0.96);
  SFX.snap(); $('fade').style.background = '#fff'; $('fade').style.opacity = 0.6; setTimeout(() => { $('fade').style.opacity = 0; setTimeout(() => $('fade').style.background = '#050806', 450); }, 80);
  try { const a = document.createElement('a'); a.download = 'mossveil-photo.png'; a.href = c.toDataURL('image/png'); a.click(); } catch (e) { } };

// ---------------------------------------------------------------- input
const keys = new Set(); const I = { mx: 0, mz: 0, jump: false, jumpHeld: false, sprint: false, use: false, flash: false, look: [0, 0], zoom: 0, skip: false, autoCam: TOUCH };
const cv = G.renderer.domElement;
function requestLock() { if (!TOUCH && S.state === 'play' && document.pointerLockElement !== cv) { try { const r = cv.requestPointerLock(); r && r.catch && r.catch(() => { }); } catch (e) { } } }
function unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
let hadLock = false;
document.addEventListener('pointerlockchange', () => { const l = document.pointerLockElement === cv; if (hadLock && !l && S.state === 'play' && !P.photo) pause(); hadLock = l; });
addEventListener('keydown', e => {
  if (e.target && /INPUT|SELECT/.test(e.target.tagName)) return;
  const c = e.code; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(c)) e.preventDefault();
  if (S.state === 'play' && P && P.cine && !e.repeat && c !== 'Escape') { I.skip = true; }
  if (c === 'Escape') { if (S.state === 'play') { if (P.photo) photo(false); else pause(); } else if (S.state === 'pause') resume(); else closePanel(); return; }
  if (S.state === 'menu' && (c === 'Enter' || c === 'NumpadEnter') && !$('title').classList.contains('hide') && $('pnl').classList.contains('hide') && !e.repeat) { e.preventDefault(); $('go').click(); return; }
  if (S.state !== 'play') return;
  if (!e.repeat) { if (c === 'Space') I.jump = true; if (c === 'KeyE' || c === 'KeyF') I.use = true; if (c === 'KeyQ') I.flash = true; if (c === 'KeyP') photo(!P.photo); if (c === 'KeyR') startChapter(S.ch); }
  if (c === 'BracketLeft' || c === 'Comma') P.cam.tyaw += 0.3; if (c === 'BracketRight' || c === 'Period') P.cam.tyaw -= 0.3;
  if (c === 'PageUp') I.zoom = 0.85; if (c === 'PageDown') I.zoom = 1.18;
  keys.add(c);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
cv.addEventListener('click', () => { if (S.state === 'play' && !P.photo) requestLock(); });
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('mousedown', e => { if (e.button === 2 && S.state === 'play') I.flash = true; });
addEventListener('mousemove', e => { if (document.pointerLockElement === cv) { const s = 0.0024 * settings.sens; I.look[0] += e.movementX * s; I.look[1] += e.movementY * s * (settings.invert ? -1 : 1); } });
cv.addEventListener('wheel', e => { e.preventDefault(); I.zoom = Math.pow(1.0012, e.deltaY); }, { passive: false });
// touch / mouse drag: left stick + look drag anywhere else
const ptr = new Map(); let stickId = null, stick0 = null, pinch = 0;
const stickEl = $('stick'), knob = $('knob');
stickEl.addEventListener('pointerdown', e => { e.preventDefault(); stickId = e.pointerId; const r = stickEl.getBoundingClientRect(); stick0 = [r.left + r.width / 2, r.top + r.height / 2]; stickMove(e); stickEl.setPointerCapture?.(e.pointerId); });
function stickMove(e) { let dx = e.clientX - stick0[0], dy = e.clientY - stick0[1]; const d = Math.hypot(dx, dy), m = 52; if (d > m) { dx *= m / d; dy *= m / d; } knob.style.transform = `translate(${dx}px,${dy}px)`; S.stick = [dx / m, -dy / m]; }
stickEl.addEventListener('pointermove', e => { if (e.pointerId === stickId) stickMove(e); });
const stickUp = e => { if (e.pointerId !== stickId) return; stickId = null; S.stick = null; knob.style.transform = ''; };
stickEl.addEventListener('pointerup', stickUp); stickEl.addEventListener('pointercancel', stickUp);
cv.addEventListener('pointerdown', e => { if (P && P.cine && S.state === 'play') I.skip = true; if (document.pointerLockElement === cv) return; ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } });
addEventListener('pointermove', e => { const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (ptr.size >= 2) { const [a, b] = [...ptr.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) I.zoom = pinch / Math.max(30, d); pinch = d; return; }
  const s = (e.pointerType === 'touch' ? 0.0065 : 0.005) * settings.sens; I.look[0] += dx * s; I.look[1] += dy * s * (settings.invert ? -1 : 1); });
const pup = e => { ptr.delete(e.pointerId); if (ptr.size < 2) pinch = 0; }; addEventListener('pointerup', pup); addEventListener('pointercancel', pup);
const tbtn = (id, down, up) => { const el = $(id); el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); el.classList.add('on'); down(); }); const u = () => { el.classList.remove('on'); up && up(); }; el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u); el.addEventListener('pointerleave', u); };
let tJump = false, tRun = false;
tbtn('tj', () => { I.jump = true; tJump = true; if (P?.cine) I.skip = true; }, () => tJump = false);
tbtn('tu', () => { I.use = true; });
tbtn('tr', () => { tRun = !tRun; setTimeout(() => $('tr').classList.toggle('on', tRun), 0); });
tbtn('tc', () => photo(!P.photo));
tbtn('tl', () => { I.flash = true; });
$('chf').onclick = () => P && P.lv.x && P.lv.x.choose('free', P); $('chs').onclick = () => P && P.lv.x && P.lv.x.choose('shatter', P);

// ---------------------------------------------------------------- loop
let last = performance.now(), fpsAcc = 0, fpsN = 0, stepAcc = 0, wasGround = true;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); if (!Number.isFinite(dt)) dt = 0; last = now;
  fpsAcc += dt; fpsN++; if (fpsAcc > 1) { S.fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
  if (!P) { return; }
  if (S.state === 'menu' || (S.state === 'over')) { titleCam(dt); }
  else if (S.state === 'play') {
    const k = d => keys.has(d);
    I.mx = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
    I.mz = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
    if (S.stick) { I.mx = S.stick[0]; I.mz = S.stick[1]; }
    I.sprint = k('ShiftLeft') || k('ShiftRight') || tRun; I.jumpHeld = k('Space') || tJump;
    P.step(dt, I); S.run.t += dt;
    I.jump = I.use = I.skip = I.flash = false;
    if (P.maxHp) { if (P.hp !== S.lastHp) { S.lastHp = P.hp; hudHearts(); } hudBar(); }
    if (shakeT > 0) { shakeT = Math.max(0, shakeT - dt); const a = shakeT * 0.35; G.camera.position.x += (Math.random() - 0.5) * a; G.camera.position.y += (Math.random() - 0.5) * a; } I.look[0] = I.look[1] = 0; I.zoom = 0;
    // HUD prompt + timed bridge bar
    const pr = $('prompt'); if (P.prompt && !P.cine) { pr.innerHTML = (TOUCH ? '<kbd>USE</kbd>' : '<kbd>E</kbd>') + P.prompt; pr.style.opacity = 1; } else pr.style.opacity = 0;
    const br = P.lv.bridges.find(b => b.time && b.t > 0); $('tmr').style.display = br ? 'block' : 'none'; if (br) { $('tmri').style.width = (br.t / br.time * 100) + '%'; if ((br.t * 2 | 0) !== S.tk) { S.tk = br.t * 2 | 0; SFX.tick(); } }
    // footsteps + landing sounds
    const sp = Math.hypot(P.v.x, P.v.z);
    if (P.grounded && sp > 0.8) { stepAcc += sp * dt; if (stepAcc > (sp > 6 ? 1.5 : 1.15)) { stepAcc = 0; SFX.step(P.ground && P.ground.kind ? 'stone' : 'grass'); } }
    if (P.grounded && !wasGround) SFX.land(1); wasGround = P.grounded;
    // ambience: water by distance
    let wd = 99; const p = P.p; for (const w of P.world.waters) { if (w.pts) for (const q of w.pts) wd = Math.min(wd, Math.hypot(p.x - q[0], p.z - q[1]) - w.w); else wd = Math.min(wd, Math.hypot(p.x - w.x, p.z - w.z) - (w.r || 20)); }
    for (const f of P.ch.world.falls || []) wd = Math.min(wd, Math.hypot(p.x - f.x, p.z - f.z) * 0.5 - 4);
    setWater(Math.max(0, 1 - wd / 22)); setWind(S.ch === 2 ? 0.4 : 0.8);
  } else if (S.state === 'pause') { /* frozen */ }
  updCard(S.state === 'pause' ? 0 : dt); updSparks(dt);
  if (S.state !== 'pause' || S.frames % 4 === 0) { const t0 = performance.now(); G.render(); S.frames++; if (LOGF) console.log('LOG f' + S.frames, Math.round(now - S.lastNow), 'render', Math.round(performance.now() - t0), 'progs', G.renderer.info.programs.length, 'calls', G.calls, 'lights', (()=>{let n=[];G.scene.traverse(o=>{if(o.isLight)n.push(o.type[0]+(o.visible?'':'-')+(o.castShadow?'s':''))});return n.join(',')})()); S.lastNow = now; }
}
function titleCam(dt) { // slow orbit over the grove as the title backdrop
  S.titleT += dt; P.t += dt; U.time.value += dt; const t = S.titleT * 0.05, c = G.camera, cz = -50;
  const a0 = performance.now(); P.world.update(dt, P.t, P.p, c); const a1 = performance.now(); P.lv.update(dt, P.t, { x: P.p.x, y: P.p.y, z: P.p.z, grounded: true }, () => { }); if (LOGF) console.log('LOG world', Math.round(a1 - a0), 'lv', Math.round(performance.now() - a1));
  c.position.set(Math.sin(t) * 16, 6 + Math.sin(t * 2.3) * 1.2, cz + Math.cos(t) * 16 - 4); c.lookAt(0, 2.4, cz + 4); c.fov = 52; c.updateProjectionMatrix();
}
requestAnimationFrame(frame);
boot();

// ---------------------------------------------------------------- debug hooks (tests)
window.__dbg = {
  get state() { return S.state; }, get ch() { return S.ch; }, get fps() { return S.fps; }, get calls() { return G.calls; }, get tris() { return G.tris; }, tier,
  get glyphs() { return totalGlyphs(); }, get here() { return P ? save.glyphs[S.ch].length : 0; },
  hero() { return P?.dbg.state(); }, P: () => P, G: () => G, start: i => startChapter(i),
  tp(x, z, y) { P.dbg.tp(x, z, y); }, sig() { return P.dbg.sig(); }, gates() { return P.dbg.gates(); }, pushes() { return P.dbg.pushes(); }, mirrors() { return P.dbg.mirrors(); }, glyphList() { return P.dbg.glyphs(); },
  // run the simulation without rendering: n steps of 1/30 s with a fixed input
  sim(sec, inp = {}) { const n = Math.round(sec * 30); for (let i = 0; i < n; i++) { const In = { mx: 0, mz: 0, jump: false, jumpHeld: false, sprint: false, use: false, look: [0, 0], zoom: 0, skip: false, ...inp }; if (inp.jumpEvery && i % inp.jumpEvery === 0) In.jump = true; if (i && !inp.holdUse) In.use = false; P.step(1 / 30, In); if (S.run) S.run.t += 1 / 30; } return P.dbg.state(); },
  x() { return P.lv.x ? { foes: P.lv.x.dbg.foes(), rafts: P.lv.x.dbg.rafts(), briars: P.lv.x.dbg.briars(), matri: P.lv.x.dbg.matri(), pip: P.lv.x.dbg.pip(), boss: P.lv.x.dbg.boss(), ending: P.lv.x.ending, bar: P.lv.x.bar } : null; }, get save() { return save; },
  face(yaw) { P.cam.yaw = P.cam.tyaw = yaw + Math.PI; P.yaw = yaw; },
  skipCine() { if (P.cine) { P.cine.t = 1e3; P.step(1 / 30, { mx: 0, mz: 0, look: [0, 0], skip: true }); } },
  collectAll() { for (const g of P.lv.glyphs) if (!g.got) { P.dbg.tp(g.x, g.z, g.y - 0.9); P.step(1 / 30, { mx: 0, mz: 0, look: [0, 0] }); } return save.glyphs[S.ch].length; },
};
