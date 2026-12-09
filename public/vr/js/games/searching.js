// Searching — a VoxelRush masterpiece story adventure. Dr. Orrin Vale, his robot Tink and the Rift Pistol hunt Vale Prime across the worlds.
// Entry: page UI (title / star map / settings / how-to / pause / results), input (keyboard+mouse, touch), story runner, main loop, saves.
import { T, U, initGfx, autoTier, glowTex } from './searching-gfx.js?v=1';
import { createPlay } from './searching-play.js?v=2';
import { buildPrime, buildPistol } from './searching-hero.js?v=1';
import { BOSSES } from './searching-boss.js?v=2';
import { WORLDS, CREW_INFO } from './searching-worlds.js?v=2';
import { audioInit, SFX, setMood, setTension, setWind, setVolume, setMusic, suspend } from './searching-audio.js?v=1';
import { kbMenus, kbHint, kbd } from '../keys.js?v=1';

const ID = 'searching', SAVE_K = 'voxelrush_searching_save', BEST_K = 'voxelrush_best_searching', SET_K = 'voxelrush_searching_settings';
const TOUCH = matchMedia('(pointer: coarse)').matches;
const NOR = /norender=1/.test(location.search); // tests: render only on demand
const $ = id => document.getElementById(id);
const blank = () => ({ worlds: {}, cp: null, crew: ['tink'], seen: 0 });
const save = (() => { try { return JSON.parse(localStorage.getItem(SAVE_K)) || null; } catch (e) { return null; } })() || blank();
if (!save.worlds) save.worlds = {}; if (!save.crew) save.crew = ['tink'];
const settings = Object.assign({ gfx: 'auto', vol: 0.8, music: true, sens: 1, invert: false }, (() => { try { return JSON.parse(localStorage.getItem(SET_K)); } catch (e) { return null; } })() || {});
const writeSave = () => { try { localStorage.setItem(SAVE_K, JSON.stringify(save)); } catch (e) { } };
const wsave = i => save.worlds[i] || (save.worlds[i] = { done: false, cells: 0, clues: [], best: 0 });
const score = () => Object.values(save.worlds).reduce((a, w) => a + (w.done ? 100 : 0) + (w.cells || 0) * 10 + (w.clues || []).length * 25, 0);
const writeBest = () => { const n = score(); const prev = +localStorage.getItem(BEST_K) || 0; if (n > prev) localStorage.setItem(BEST_K, n); };
const unlocked = i => i === 0 || !!save.worlds[i - 1]?.done;

// ---------------------------------------------------------------- page
document.title = 'Searching — VoxelRush';
document.body.className = 'sr';
const st = document.createElement('style'); st.textContent = `
.sr{margin:0;overflow:hidden;background:#0c0814;color:#f6f0ff;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;touch-action:none;-webkit-user-select:none;user-select:none}
.sr *{box-sizing:border-box}
#stage{position:fixed;inset:0}#stage canvas{display:block;width:100%;height:100%;transition:filter .6s}
.vig{position:fixed;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 45%,transparent 55%,rgba(8,4,16,.55) 100%);z-index:1}
.hud{position:fixed;left:0;right:0;top:0;display:flex;align-items:center;gap:8px;padding:10px 12px;padding-top:max(10px,env(safe-area-inset-top));z-index:5;pointer-events:none;font-weight:700;flex-wrap:wrap}
.hud>*{pointer-events:auto}
.glass{background:rgba(20,12,34,.62);border:1px solid rgba(230,210,255,.18);border-radius:12px;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
.hud .back{color:#f6f0ff;text-decoration:none;padding:8px 12px;font-size:14px}
.chip{padding:7px 11px;font-size:14px;display:flex;align-items:center;gap:7px}
.hearts{display:flex;gap:4px}.hearts i{width:18px;height:16px;display:block;background:#ff6a8a;clip-path:path('M9 16 L1.5 8.3 A4.3 4.3 0 0 1 9 2.6 A4.3 4.3 0 0 1 16.5 8.3 Z');filter:drop-shadow(0 0 4px #ff6a8a)}.hearts i.off{background:rgba(255,255,255,.18);filter:none}
.cell{width:11px;height:17px;border-radius:4px;background:linear-gradient(#fff3c4,#ffa020);box-shadow:0 0 8px #ffa020}
.clu{width:15px;height:15px;transform:rotate(45deg);border:2px solid #c9a8ff;box-shadow:0 0 8px #a05cff}
.sp{flex:1}.hbtn{cursor:pointer;color:#f6f0ff;font:700 14px system-ui;min-width:40px;height:36px}
.obj{position:fixed;left:12px;top:calc(max(10px,env(safe-area-inset-top)) + 52px);z-index:4;font-size:14px;font-weight:700;padding:7px 12px;max-width:min(420px,calc(100vw - 24px));pointer-events:none;transition:opacity .4s}
.obj b{color:#ffb070;margin-right:6px}
.xh{position:fixed;left:50%;top:50%;width:30px;height:30px;margin:-15px 0 0 -15px;z-index:3;pointer-events:none;display:none}
.xh i{position:absolute;inset:0;border-radius:50%;border:3px solid transparent}.xh .a{border-left-color:#ff8a2a;opacity:.35}.xh .b{border-right-color:#a05cff;opacity:.35}.xh .a.on,.xh .b.on{opacity:1;filter:drop-shadow(0 0 4px currentColor)}
.xh:after{content:'';position:absolute;left:13px;top:13px;width:4px;height:4px;border-radius:50%;background:#fff;box-shadow:0 0 4px #000}
.prompt{position:fixed;left:50%;bottom:22%;transform:translateX(-50%);z-index:5;padding:8px 16px;font-weight:700;font-size:15px;opacity:0;transition:opacity .2s;pointer-events:none;border-radius:999px;white-space:nowrap}
.prompt kbd{background:#f6f0ff;color:#1a1030;border-radius:6px;padding:1px 7px;margin-right:6px;font:800 13px system-ui}
.card{position:fixed;left:50%;bottom:max(16px,env(safe-area-inset-bottom));transform:translate(-50%,20px);width:min(660px,calc(100vw - 24px));z-index:7;display:flex;gap:12px;align-items:center;padding:12px 16px;opacity:0;transition:.25s;pointer-events:none;border-radius:16px}
.card.on{opacity:1;transform:translate(-50%,0);pointer-events:auto}
.card canvas{width:58px;height:58px;flex:none;border-radius:50%}
.card b{display:block;font-size:13px;letter-spacing:.06em;text-transform:uppercase;margin-bottom:3px}
.card p{margin:0;font-size:16px;line-height:1.4;min-height:2.8em}
.touch .card{bottom:auto;top:calc(max(10px,env(safe-area-inset-top)) + 96px);padding:10px 12px}.touch .card #face{width:42px;height:42px}
.lbox:before,.lbox:after{content:'';position:fixed;left:0;right:0;height:0;background:#000;z-index:2;transition:height .6s}.lbox:before{top:0}.lbox:after{bottom:0}
.lbox.on:before,.lbox.on:after{height:9vh}
.skip{position:fixed;right:14px;top:calc(max(10px,env(safe-area-inset-top)) + 9vh + 6px);z-index:6;font-size:12px;opacity:0;transition:.4s;padding:6px 10px;pointer-events:none}
.skip.on{opacity:.8}
.ctitle{position:fixed;left:0;right:0;top:30%;text-align:center;z-index:6;pointer-events:none;opacity:0;transition:opacity 1s}.ctitle.on{opacity:1}
.ctitle small{letter-spacing:.3em;text-transform:uppercase;color:#ffb070;font-weight:800}.ctitle h2{margin:.2em 0;font-size:clamp(36px,7vw,72px);font-weight:900;letter-spacing:.02em;text-shadow:0 4px 30px #a05cff}.ctitle p{margin:0;color:#e6d8ff;font-size:17px}
.fade{position:fixed;inset:0;background:#000;opacity:1;z-index:20;pointer-events:none;transition:opacity .7s}.fade.out{opacity:0}
.flash{position:fixed;inset:0;background:radial-gradient(circle,#e6d4ff,#a05cff 50%,#3a1060);opacity:0;z-index:4;pointer-events:none;transition:opacity .4s}
.title{position:fixed;inset:0;z-index:10;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px;padding:20px;background:linear-gradient(180deg,rgba(10,6,20,.15),rgba(10,6,20,.55))}
.title.hide,.over.hide{display:none}
.logo{text-align:center;display:block}.logo .tag{display:block;position:static}.logo h1{margin:0;font-size:clamp(52px,11vw,110px);font-weight:900;letter-spacing:.04em;line-height:1;background:linear-gradient(90deg,#ff8a2a,#ffd0a0 45%,#c9a8ff 55%,#a05cff);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 6px 24px rgba(160,92,255,.5))}
.logo .tag{margin-top:8px;font-size:17px;color:#efe6ff;text-shadow:0 2px 10px #000}
.menu{display:flex;flex-direction:column;gap:10px;width:min(300px,80vw)}
.btn{cursor:pointer;font:800 17px system-ui;color:#f6f0ff;background:rgba(24,14,40,.72);border:1px solid rgba(230,210,255,.25);border-radius:14px;padding:13px 18px;backdrop-filter:blur(6px)}
.btn:hover{background:rgba(48,28,80,.8)}.btn.pri{background:linear-gradient(90deg,#ff7a1a,#a05cff);border-color:transparent;color:#fff}
.btn[disabled]{opacity:.45;cursor:default}
.load{text-align:center;font-size:14px;color:#d8c8f0}
.over{position:fixed;inset:0;z-index:12;display:flex;align-items:center;justify-content:center;padding:16px}.over.dim{background:rgba(8,4,16,.6)}
.panel{width:min(560px,100%);max-height:calc(100vh - 32px);overflow:auto;padding:22px;border-radius:18px;background:rgba(22,14,38,.94);border:1px solid rgba(230,210,255,.2)}
.panel h2{margin:0 0 12px;font-size:24px}.panel p{line-height:1.5;color:#e6dcf6}
.panel .row{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:10px 0}.panel .row button{min-width:120px}
.panel .acts{display:flex;gap:10px;flex-wrap:wrap;margin-top:16px}.panel .acts .btn{flex:1}
.panel table{width:100%;border-collapse:collapse}.panel td{padding:6px 4px;border-bottom:1px solid rgba(255,255,255,.08)}.panel td:last-child{text-align:right;font-weight:800}
.map{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin:8px 0}
.wn{cursor:pointer;text-align:left;font:700 14px system-ui;color:#f6f0ff;border-radius:14px;padding:12px;border:1px solid rgba(230,210,255,.22);background:radial-gradient(circle at 20% 20%,var(--c,#3a2060),rgba(22,14,38,.9) 70%);min-height:96px}
.wn small{display:block;opacity:.75;font-weight:600;margin-top:3px}.wn.lock{opacity:.45;cursor:default}.wn .st{display:block;margin-top:8px;font-size:12px;color:#ffd0a0}
.crew{display:flex;gap:8px;flex-wrap:wrap}.crew span{padding:6px 10px;border-radius:999px;background:rgba(255,255,255,.08);font-size:13px}.crew span.no{opacity:.35}
.pad{position:fixed;inset:0;z-index:4;pointer-events:none;display:none}.touch .pad.on{display:block}
.stick{position:absolute;left:max(18px,env(safe-area-inset-left));bottom:max(22px,env(safe-area-inset-bottom));width:130px;height:130px;border-radius:50%;background:rgba(255,255,255,.1);border:2px solid rgba(255,255,255,.25);pointer-events:auto}
.stick i{position:absolute;left:40px;top:40px;width:50px;height:50px;border-radius:50%;background:rgba(255,255,255,.55)}
.pbtns{position:absolute;right:max(14px,env(safe-area-inset-right));bottom:max(18px,env(safe-area-inset-bottom));width:240px;height:250px;pointer-events:none}
.pb{position:absolute;border-radius:50%;display:flex;align-items:center;justify-content:center;font:900 12px system-ui;background:rgba(20,12,34,.55);border:2px solid rgba(255,255,255,.35);pointer-events:auto;color:#fff;text-align:center}
.pb.on{background:rgba(255,255,255,.35)}.pb.ra{border-color:#ff8a2a;color:#ffc090}.pb.rb{border-color:#a05cff;color:#d8c0ff}.pb.zp{border-color:#7fe8ff;color:#bff4ff}
.pop{position:fixed;z-index:6;transform:translate(-50%,-50%);font-weight:900;font-size:18px;pointer-events:none;animation:pop 1.3s forwards;text-shadow:0 2px 8px #000}
@keyframes pop{0%{opacity:0;transform:translate(-50%,-30%) scale(.7)}15%{opacity:1;transform:translate(-50%,-60%) scale(1.1)}100%{opacity:0;transform:translate(-50%,-160%)}}
.pind{position:fixed;z-index:5;width:64px;height:64px;margin:-32px 0 0 -32px;display:none;align-items:center;justify-content:center;flex-direction:column;pointer-events:none;color:#ffe27a;font-weight:900;font-size:11px;text-shadow:0 0 6px #000;animation:pindp .7s ease-in-out infinite alternate}.pind i{width:0;height:0;border-left:16px solid transparent;border-right:16px solid transparent;border-bottom:26px solid #ffd060;filter:drop-shadow(0 0 6px #ffb020)}@keyframes pindp{from{opacity:.75}to{opacity:1}}
.toast{position:fixed;left:50%;top:22%;transform:translateX(-50%);z-index:6;padding:10px 18px;border-radius:14px;font-weight:800;opacity:0;transition:.3s;pointer-events:none}.toast.on{opacity:1}
.touch .kb-hint{display:none}
.bbar{position:fixed;left:50%;top:calc(max(10px,env(safe-area-inset-top)) + 56px);transform:translateX(-50%);width:min(460px,70vw);z-index:5;text-align:center;font-weight:900;font-size:13px;letter-spacing:.12em;text-transform:uppercase;display:none;pointer-events:none}.bbar div{height:10px;border-radius:6px;background:rgba(255,255,255,.15);overflow:hidden;margin-top:4px;border:1px solid rgba(255,255,255,.25)}.bbar i{display:block;height:100%;background:linear-gradient(90deg,#ff8a2a,#ffd070);transition:width .3s}
.touch .obj{top:auto;bottom:calc(max(22px,env(safe-area-inset-bottom)) + 140px);font-size:12.5px;max-width:calc(100vw - 270px)}
`; document.head.appendChild(st);
document.body.innerHTML = `<div id="stage"></div><div class="vig"></div><div class="lbox" id="lbox"></div><div class="flash" id="flash"></div>
<div class="hud" id="hud" style="display:none"><a class="back glass" href="../index.html">← VoxelRush</a><div class="chip glass hearts" id="hearts"></div><div class="chip glass"><span class="cell"></span><span id="cells">0/4</span></div><div class="chip glass"><span class="clu"></span><span id="clues">0/3</span></div><div class="sp"></div><button class="hbtn glass" id="bpause" aria-label="Pause">II</button></div>
<div class="obj glass" id="obj"></div><div class="bbar" id="bbar"><span id="bname"></span><div><i id="bhp"></i></div></div><div class="xh" id="xh"><i class="a" id="xa"></i><i class="b" id="xb"></i></div>
<div class="prompt glass" id="prompt"></div><div class="toast glass" id="toast"></div><div class="pind" id="pind"><i></i><span>PANEL</span></div>
<div class="card glass" id="card"><canvas id="face" width="116" height="116"></canvas><div><b id="who"></b><p id="ctext"></p></div></div>
<div class="ctitle" id="ctitle"><small id="csub"></small><h2 id="cname"></h2><p id="cline"></p></div><div class="skip glass" id="skip">Press any key / tap to skip</div>
<div class="pad" id="pad"><div class="stick" id="stick"><i id="knob"></i></div><div class="pbtns">
 <div class="pb" id="tj" style="right:0;bottom:0;width:80px;height:80px;font-size:14px">JUMP</div>
 <div class="pb ra" id="ta" style="right:92px;bottom:58px;width:60px;height:60px">RIFT A</div><div class="pb rb" id="tb" style="right:46px;bottom:128px;width:60px;height:60px">RIFT B</div>
 <div class="pb zp" id="tz" style="right:164px;bottom:4px;width:56px;height:56px">ZAP</div><div class="pb" id="tu" style="right:92px;bottom:0;width:52px;height:52px;display:none" >USE</div>
 <div class="pb" id="ts" style="right:0;bottom:96px;width:44px;height:44px;font-size:10px">SCAN</div><div class="pb" id="tr" style="right:176px;bottom:72px;width:46px;height:46px;font-size:10px">RUN</div>
 <div class="pb" id="td" style="right:120px;bottom:190px;width:50px;height:50px;font-size:10px;display:none">DASH</div></div></div>
<div class="title" id="title"><div class="logo"><h1>Searching</h1><div class="tag">Across every world. For the people he loves.</div></div>
 <div class="menu"><div class="load" id="load">Charging the jump drive…</div><button class="btn pri" id="go">Play</button><button class="btn" id="bmap">Star map</button><button class="btn" id="bset">Settings</button><button class="btn" id="bhow">How to play</button></div></div>
<div class="over dim hide" id="pnl"><div class="panel" id="pnlb"></div></div>
<div class="fade" id="fade"></div>`;
if (TOUCH) document.body.classList.add('touch');
import('../social.js?v=1').then(m => m.presence && m.presence(ID)).catch(() => { });
kbMenus({ onEscMenu: () => { if ($('pnl').classList.contains('hide')) return false; closePanel(); return true; } });
const HINT = kbd('[WASD] move · [Mouse] aim · [L-click] orange rift · [R-click] violet rift · [Q] zap · [Space] jump · [E] use · [T] scan · [Esc] pause');
kbHint('');

// speaker portraits
const FACES = { Orrin: ['#ffb070', '#6b4a2f', 'O'], Tink: ['#bff4ff', '#ff8a2a', '◉'], Elin: ['#ffe8a8', '#ffb040', 'E'], Wren: ['#ffe8a8', '#ffb040', 'W'], 'Vale Prime': ['#e6d4ff', '#2a1f3d', '▬'], Memory: ['#c9a8ff', '#3a2060', '✦'], Mira: ['#9ff4ff', '#1c6f8a', 'M'], Kodo: ['#d8c0a0', '#6a5040', 'K'], Nova: ['#ff9ad8', '#40206a', 'N'], Juno: ['#ffb060', '#8a3a1a', 'J'], '': ['#f6f0ff', '#2a2040', '…'] };
function drawFace(who) { const c = $('face'), g = c.getContext('2d'), f = FACES[who] || FACES['']; g.clearRect(0, 0, 116, 116); const gr = g.createRadialGradient(58, 50, 6, 58, 58, 58); gr.addColorStop(0, f[0]); gr.addColorStop(1, f[1]); g.fillStyle = gr; g.beginPath(); g.arc(58, 58, 56, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = '900 50px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#000'; g.shadowBlur = 8; g.fillText(f[2], 58, 62); $('who').textContent = who || 'Story'; $('who').style.color = f[0]; }

// ---------------------------------------------------------------- engine
const tier = settings.gfx === 'auto' ? autoTier() : settings.gfx;
const G = initGfx(tier);
$('stage').appendChild(G.renderer.domElement);
addEventListener('resize', () => G.resize());
const S = { state: 'menu', frames: 0, w: 0, fps: 0, cardQ: [], cardT: 0, typed: 0, titleT: 0, run: null, cine: null };
window.__vr = S;
let P = null, WD = null, flags = {}, extra = [];

// particles
const sparks = []; const sparkM = () => new T.SpriteMaterial({ map: glowTex(), color: 0xffffff, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
function burst(p, col = 0xffd8a0, n = 24) { for (let i = 0; i < n; i++) { let s = sparks.find(s => s.life <= 0); if (!s) { if (sparks.length > 90) break; s = { sp: new T.Sprite(sparkM()), life: 0, v: new T.Vector3() }; G.scene.add(s.sp); sparks.push(s); }
  s.sp.material.color.set(col); s.sp.position.set(p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]); s.v.set((Math.random() - 0.5) * 5, Math.random() * 4 + 1, (Math.random() - 0.5) * 5); s.life = 0.7 + Math.random() * 0.6; s.sp.visible = true; } }
function updSparks(dt) { for (const s of sparks) { if (s.life <= 0) continue; s.life -= dt; s.v.y -= 4 * dt; s.sp.position.addScaledVector(s.v, dt); s.sp.scale.setScalar(0.4 * Math.max(0, s.life)); s.sp.material.opacity = Math.min(1, s.life * 1.5); if (s.life <= 0) s.sp.visible = false; } }
function popText(txt, wp, col = '#fff') { const v = new T.Vector3(wp.x, wp.y, wp.z).project(G.camera); if (v.z > 1) return; const d = document.createElement('div'); d.className = 'pop'; d.textContent = txt; d.style.color = col; d.style.left = (v.x * 0.5 + 0.5) * innerWidth + 'px'; d.style.top = (-v.y * 0.5 + 0.5) * innerHeight + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 1300); }
// easy mode: when the highlighted 'next' panel is off-screen, a bouncing arrow on the screen edge points at it
const _pv = new T.Vector3(); function pind() { const el = $('pind'); const pn = P && !P.cine && P.nextPanel; if (!pn) { el.style.display = 'none'; return; }
  _pv.copy(pn.mk).project(G.camera); const behind = _pv.z > 1; let x = _pv.x, y = _pv.y; if (behind) { x = -x; y = -y; }
  if (!behind && Math.abs(x) < 0.85 && Math.abs(y) < 0.8) { el.style.display = 'none'; return; }
  const m = Math.max(Math.abs(x) / 0.85, Math.abs(y) / 0.8, 1e-3); if (behind || m > 1) { x /= m; y /= m; } if (behind && Math.abs(y) < 0.5 && Math.abs(x) < 0.5) y = 0.8;
  const W = innerWidth, H = innerHeight; el.style.display = 'flex'; el.style.left = ((x + 1) / 2 * W) + 'px'; el.style.top = ((1 - y) / 2 * H) + 'px'; el.firstChild.style.transform = 'rotate(' + Math.atan2(x, y) + 'rad)'; }
let toastT = 0; function toast(t, secs) { $('toast').textContent = t; $('toast').classList.add('on'); toastT = secs || 2.4; }

// ---------------------------------------------------------------- story cards
const keyText = t => t.replace(/\[SCAN\]/g, TOUCH ? 'SCAN' : 'T').replace(/\[E\]/g, TOUCH ? 'USE' : 'E');
function say(who, text, done) { S.cardQ.push({ who, text: keyText(text), done }); if (S.cardQ.length === 1) showCard(); }
function sayAll(list, done) { list.forEach((l, i) => say(l[0], l[1], i === list.length - 1 ? done : null)); if (!list.length && done) done(); }
function showCard() { const c = S.cardQ[0]; if (!c) { $('card').classList.remove('on'); return; } drawFace(c.who); $('ctext').textContent = ''; S.typed = 0; S.cardT = 2.6 + c.text.length * 0.04; $('card').classList.add('on'); SFX.talk && SFX.talk(c.who === 'Tink' ? 1.6 : c.who === 'Vale Prime' ? 0.6 : c.who === 'Wren' ? 1.4 : 1); }
function updCard(dt) { const c = S.cardQ[0]; if (!c) return; if (S.typed < c.text.length) { S.typed = Math.min(c.text.length, S.typed + dt * 50); $('ctext').textContent = c.text.slice(0, S.typed | 0); return; } S.cardT -= dt; if (S.cardT <= 0) nextCard(); }
function nextCard() { const c = S.cardQ.shift(); if (c && c.done) try { c.done(); } catch (e) { console.warn(e); } if (S.cardQ.length) showCard(); else $('card').classList.remove('on'); }
function advanceCard() { const c = S.cardQ[0]; if (!c) return false; if (S.typed < c.text.length) S.typed = c.text.length; else nextCard(); return true; }
$('card').addEventListener('pointerdown', e => { e.stopPropagation(); advanceCard(); });

// ---------------------------------------------------------------- cinematics: camera keyframes [[pos],[target]]...
function cine(keys, dur, o = {}) {
  if (!P) return; const ks = keys.map(k => [new T.Vector3(...k[0]), new T.Vector3(...k[1])]);
  P.cine = { cam: { p: ks[0][0].clone(), t: ks[0][1].clone() }, fov: o.fov || 50 }; P.cam.snap = true;
  S.cine = { ks, dur, t: 0, o, flashed: false }; $('lbox').classList.add('on'); $('skip').classList.add('on'); $('prompt').style.opacity = 0;
  if (o.dim) G.renderer.domElement.style.filter = 'sepia(.55) saturate(1.2) brightness(1.05) contrast(.95)';
}
function updCine(dt) { const c = S.cine; if (!c) return; c.t += dt; const u = Math.min(1, c.t / c.dur), n = c.ks.length - 1; const f = u * n, i = Math.max(0, Math.min(n - 1, f | 0)), k = n ? f - i : 0; const e = k * k * (3 - 2 * k);
  const a = c.ks[i], b = c.ks[Math.min(n, i + 1)]; P.cine.cam.p.lerpVectors(a[0], b[0], e); P.cine.cam.t.lerpVectors(a[1], b[1], e);
  if (c.o.flash && !c.flashed && S.cardQ.length && /violet rift/.test(S.cardQ[0].text)) { c.flashed = true; $('flash').style.opacity = 0.75; SFX.warp && SFX.warp(); setTimeout(() => $('flash').style.opacity = 0, 500); }
  if ((c.t >= c.dur || (c.o.hold && c.t > 1.2 && !S.cardQ.length && c.t > c.dur * 0.5)) && (!c.o.hold || !S.cardQ.length)) endCine(); }
function endCine() { if (!S.cine) return; S.cine = null; if (P) { P.cine = null; P.cam.snap = true; } $('lbox').classList.remove('on'); $('skip').classList.remove('on'); G.renderer.domElement.style.filter = ''; }
function skipCine() { if (!S.cine) return; const o = S.cine.o; if (o.hold) { while (S.cardQ.length) nextCard(); } endCine(); }

// ---------------------------------------------------------------- level context for story scripts
const ctx = {
  get f() { return flags; }, get O() { return P.O; }, get P() { return P; }, touch: TOUCH,
  flag(k, v = true) { flags[k] = v; ctx.objective(); },
  say, sayAll, cine: (k, d, o = {}) => cine(k, d, { hold: true, ...o }), burst: (p, c) => burst(p, c),
  sfx(n, a) { SFX[n] && SFX[n](a); }, mood(m, ten) { setMood(m); if (ten != null) setTension(ten); }, tension: x => setTension(x),
  tink(on) { P.tink.root.visible = !!on; if (on) { P.tink.root.position.copy(P.p).add(new T.Vector3(0, 2, 0)); P.tink.eyeM.emissiveIntensity = 2.2; } },
  objective() { if (!P || !WD) return; const t = WD.goal(flags, P.O); $('obj').innerHTML = '<b>GOAL</b>' + t; },
  prime(p, yaw, holo) { ctx.primeHide(); const H = buildPrime(); H.root.position.set(...p); H.root.rotation.y = yaw || 0; if (holo) H.root.traverse(o => { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.55; o.material.depthWrite = false; if (o.material.emissive) { o.material.emissive.setHex(0x8a4aff); o.material.emissiveIntensity = Math.max(0.5, o.material.emissiveIntensity || 0); } } o.castShadow = false; });
    G.scene.add(H.root); ctx._prime = H; SFX.warp && SFX.warp(); burst([p[0], p[1] + 2, p[2]], 0xa05cff, 30); },
  primeHide() { if (ctx._prime) { burst(ctx._prime.root.position.clone().add(new T.Vector3(0, 2, 0)), 0xa05cff, 20); G.scene.remove(ctx._prime.root); ctx._prime = null; } },
  hidePedestalPistol() { const pp = extra.find(e => e.userData.pedestal); if (pp) { G.scene.remove(pp); extra = extra.filter(e => e !== pp); } },
  recruit(id) { flags['recruit_' + id] = true; if (!save.crew.includes(id)) { save.crew.push(id); writeSave(); } const ci = CREW_INFO[id]; if (ci) toast(ci.name + ' joined the crew! ' + ci.gift); SFX.win && SFX.win(); ctx.objective(); },
  toast,
  startBoss() { const b = WD.boss; if (!b || P.O.boss) return; const B = BOSSES[b.kind](G, P, { ...b, gens: P.O.turrets.filter(t => t.grp === 'gen'), pilot: b.kind === 'prime' ? buildPrime : null }, ev); P.O.boss = B; $('bname').textContent = B.name; $('bbar').style.display = 'block'; hudBoss(); setTension(1); },
};
function hudBoss() { const B = P && P.O.boss; if (!B || B.down) { $('bbar').style.display = 'none'; return; } $('bhp').style.width = (B.hp / B.max * 100) + '%'; }
const run = (k, ...a) => { const h = WD && WD.on && WD.on[k]; if (h) try { h(ctx, ...a); } catch (e) { console.warn('story', k, e); } };

// ---------------------------------------------------------------- events from the play core
function ev(type, o) {
  if (!P && type !== 'padOn') return;
  switch (type) {
    case 'rift': SFX.rift(o.k); burst(o.pos, o.k ? 0xa05cff : 0xff8a2a, 14);
      if (!o.linked && P.nextPanel) { const up = P.nextPanel.mk.y > P.p.y + 4; toast(up ? 'Now look UP — shoot the other rift at the glowing arrow!' : 'Now shoot the other rift at the glowing arrow!', 4); }
      else if (o.linked && !S.linkN) { S.linkN = 1; toast('Rifts linked! Walk into one to come out the other.', 3.5); } break;
    case 'riftHint': toast(o.up ? 'Tink: Look UP! Aim at the bouncing yellow arrow — the rift snaps onto that panel.' : 'Tink: Over here! Aim at the bouncing yellow arrow.', 5); SFX.beep && SFX.beep(); break;
    case 'fizzle': SFX.fizzle(); if (!S.fizzN) { S.fizzN = 1; toast('Rifts only stick to white hex panels'); } break;
    case 'through': SFX.through(); break;
    case 'zap': SFX.zap(); break;
    case 'zapHit': burst(o.at, 0x9fe8ff, 12); SFX.bonk(); break;
    case 'droneStun': popText('stunned!', o.p, '#bff4ff'); break;
    case 'droneDown': popText('zzz', o.p, '#bff4ff'); SFX.snap && SFX.snap(); run('droneDown', o); break;
    case 'turretOff': popText('off!', new T.Vector3(o.x, o.y + 1, o.z), '#bff4ff'); break;
    case 'turretDown': popText('zzz', new T.Vector3(o.x, o.y + 1, o.z), '#bff4ff'); SFX.snap && SFX.snap(); run('turretDown', o); break;
    case 'droneCharge': SFX.charge && SFX.charge(); break;
    case 'shoot': SFX.beep && SFX.beep(); break;
    case 'hurt': SFX.hurt(); hudHearts(); break;
    case 'down': toast('Orrin is dizzy — back to the last beacon'); break;
    case 'fall': SFX.hurt(); break;
    case 'respawn': hudHearts(); SFX.warp && SFX.warp(); break;
    case 'jump': SFX.jump(); break; case 'djump': SFX.djump(); break; case 'land': SFX.land(o); break; case 'dash': SFX.snap && SFX.snap(); break;
    case 'bounce': SFX.jump(); burst([o.x, o.y + 0.5, o.z], 0x3affb0, 10); break;
    case 'padOn': SFX.click(); if (o.sticky) flags['pad_' + o.id] = true; ctx.objective(); break; case 'padOff': SFX.click(); break;
    case 'door': SFX.door(); if (o.open) burst([o.g.position.x, o.y + 2, o.g.position.z], 0x3affb0, 10); break;
    case 'grab': SFX.grab(); break; case 'drop': SFX.grab(); break; case 'crateReset': toast('The crate floated back'); break;
    case 'locked': toast(o.why === 'nova' ? 'Needs a hacker for this terminal' : o.why === 'kodo' ? 'Too heavy — someone strong could lift it' : 'Locked'); SFX.fizzle(); break;
    case 'hack': SFX.solve(); burst([o.x, o.y + 1.4, o.z], 0x3affb0, 14); run('hack_' + o.id, o); ctx.objective(); break;
    case 'cell': { SFX.part(); burst([o.x, o.y + 1, o.z], 0xffb040, 26); const n = P.O.cells.filter(c => c.got).length; popText('Drive cell ' + n + '/' + P.O.cells.length, new T.Vector3(o.x, o.y + 2, o.z), '#ffd890'); hudCount(); ctx.objective(); run('cell', o); break; }
    case 'clue': SFX.clue(); burst([o.x, o.y + 1.6, o.z], 0xa05cff, 20); hudCount(); run('clue_' + o.id, o); ctx.objective(); break;
    case 'clueAgain': run('clue_' + o.id, o); break;
    case 'talk': run('talk_' + o.id, o); break;
    case 'beacon': SFX.beacon(); burst([o.x, o.y + 2.7, o.z], 0x7fd8ff, 16); checkpoint(o.i); break;
    case 'trigger': run(o.id, o); break;
    case 'exitOn': SFX.charge && SFX.charge(); run('exitOn', o); break;
    case 'exit': finishWorld(); break;
    case 'bossHit': SFX.boom && SFX.boom(); burst(P.O.boss.root.position.clone().add(new T.Vector3(0, 5, 0)), 0xffc060, 22); hudBoss(); break;
    case 'bossBlock': case 'bossBonk': SFX.fizzle(); break;
    case 'bossSlam': SFX.boom && SFX.boom(); P.cam.shake = 0.5; break;
    case 'bossWind': SFX.charge && SFX.charge(); break;
    case 'bossOpen': SFX.hum && SFX.hum(); break;
    case 'bossPhase': hudBoss(); run('bossPhase', o); break; case 'bossStagger': run('bossStagger', o); break;
    case 'bossDown': hudBoss(); SFX.win(); burst(o.root.position.clone().add(new T.Vector3(0, 5, 0)), 0xffe0a0, 40); run('bossDown', o); ctx.objective(); break;
  }
}

// ---------------------------------------------------------------- loading worlds
let token = 0;
async function loadWorld(i, forTitle) {
  const my = ++token; WD = WORLDS[i]; S.w = i;
  if (P) { P.dispose(); P = null; } $('bbar').style.display = 'none'; for (const e of extra) G.scene.remove(e); extra = []; ctx.primeHide(); endCine();
  flags = { tink: false }; if (i > 0) { flags.tink = flags.pistol = flags.zap = true; for (const c of save.crew) flags['recruit_' + c] = true; }
  const cp = !forTitle && save.cp && save.cp.w === i ? save.cp : null; if (cp) Object.assign(flags, cp.flags);
  P = createPlay(G, WD.def, flags, ev);
  // props: pistol on its pedestal (world 1) and sleeping Tink on the bench
  if (WD.pedestal && !flags.pistol) { const g = buildPistol(); g.scale.setScalar(0.9); g.position.set(...WD.pedestal); g.userData.pedestal = true; const sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: 0xff9a4a, transparent: true, opacity: 0.5, depthWrite: false, blending: T.AdditiveBlending })); sp.scale.setScalar(2.4); g.add(sp); G.scene.add(g); extra.push(g); }
  if (!flags.tink && WD.tinkBench) { P.tink.root.visible = true; P.tink.root.position.set(...WD.tinkBench); P.tink.root.rotation.set(0, 0.6, 1.2); P.tink.eyeM.emissiveIntensity = 0.05; P.tink.jet.material.opacity = 0; P.tinkAsleep = true; }
  if (cp) restore(cp);
  if (forTitle) return;
  setMood(WD.mood); setTension(0);
  hudHearts(); hudCount(); ctx.objective();
}
function restore(cp) {
  const O = P.O; (cp.cells || []).forEach(k => { const c = O.cells[k]; if (c) { c.got = true; c.g.visible = false; } }); (cp.clues || []).forEach(id => { const c = O.clues.find(q => q.id === id); if (c) c.got = true; });
  for (const p of O.pads) if (flags['pad_' + p.id]) { p.on = true; p.sticky = true; }
  for (const d of O.drones) if ((cp.drones || []).includes(d.i)) { d.down = true; d.p.y = d.home.y - 1.2; }
  for (const t of O.triggers) if ((cp.trig || []).includes(t.id)) t.done = true;
  for (const t of O.terms) if ((cp.terms || []).includes(t.id)) t.done = true;
  const b = O.beacons[cp.beacon]; if (b) { b.lit = true; b.lamp.material.emissive.setHex(0x3ab8ff); b.lamp.material.emissiveIntensity = 2.4; b.sp.material.opacity = 0.7; b.lt.intensity = 4; P.cp.set(b.x, b.y + 0.1, b.z); P.cpYaw = b.yaw; P.p.copy(P.cp); P.yaw = b.yaw; P.cam.yaw = b.yaw + Math.PI; P.cam.snap = true; }
  if (flags.tink) { P.tink.root.visible = true; P.tinkAsleep = false; P.tink.root.rotation.set(0, 0, 0); }
  if (flags.pistol) ctx.hidePedestalPistol();
  if (flags.bossSeen && !flags.bossDown && WD.boss) ctx.startBoss();
}
function checkpoint(bi) { const O = P.O; save.cp = { w: S.w, beacon: bi, flags: { ...flags }, cells: O.cells.filter(c => c.got).map(c => c.i), clues: O.clues.filter(c => c.got).map(c => c.id), drones: O.drones.filter(d => d.down).map(d => d.i), trig: O.triggers.filter(t => t.done).map(t => t.id), terms: O.terms.filter(t => t.done).map(t => t.id) };
  if (!flags.pistol) save.cp.flags.pistol = false; writeSave(); }

async function startWorld(i, fresh) {
  if (!WORLDS[i] || !unlocked(i)) return; closePanel(); $('title').classList.add('hide'); $('fade').classList.remove('out');
  audioInit(); setVolume(settings.vol); setMusic(settings.music); suspend(false);
  await new Promise(r => setTimeout(r, 380));
  if (fresh && save.cp && save.cp.w === i) { save.cp = null; writeSave(); }
  const resumed = !!(save.cp && save.cp.w === i);
  await loadWorld(i);
  S.state = 'play'; S.run = { t: 0, w: i }; S.cardQ = []; $('card').classList.remove('on');
  $('hud').style.display = ''; $('obj').style.display = ''; $('pad').classList.add('on'); kbHint(HINT);
  requestAnimationFrame(() => $('fade').classList.add('out'));
  if (!resumed) { showTitleCard(WD.sub, WD.name, WD.blurb); run('start'); } else { toast('Resumed at your last beacon'); }
  requestLock();
}
function showTitleCard(sub, name, line) { $('csub').textContent = sub; $('cname').textContent = name; $('cline').textContent = line; $('ctitle').classList.add('on'); setTimeout(() => $('ctitle').classList.remove('on'), 3200); }
function finishWorld() {
  const w = wsave(S.w), O = P.O; const cells = O.cells.filter(c => c.got).length, clues = O.clues.filter(c => c.got).map(c => c.id);
  const first = !w.done; w.done = true; w.cells = Math.max(w.cells || 0, cells); w.clues = [...new Set([...(w.clues || []), ...clues])]; const tm = Math.round(S.run.t); if (!w.best || tm < w.best) w.best = tm;
  save.cp = null; writeSave(); writeBest(); SFX.win(); unlock();
  sayAll(WD.outro || [], () => { });
  const wNow = S.w, pNow = P; setTimeout(() => { if (S.w !== wNow || P !== pNow) return; S.state = 'over'; $('pad').classList.remove('on'); kbHint(''); const next = WORLDS[S.w + 1];
    panel(`<h2>${WD.final ? 'The End' : WD.name + ' — complete!'}</h2><p>${WD.final ? 'Orrin searched every world — and brought everyone home. Thanks for playing!' : first ? 'The jump drive hums. A new world waits.' : 'Nice run.'}</p><table><tr><td>Time</td><td>${fmt(tm)}</td></tr><tr><td>Drive cells</td><td>${cells}/${O.cells.length}</td></tr><tr><td>Holo-memories</td><td>${clues.length}/${O.clues.length}</td></tr><tr><td>Rifts opened</td><td>${P.stats.rifts}</td></tr><tr><td>Total score</td><td>${score()}</td></tr></table>
      <div class="acts">${next ? `<button class="btn pri" id="rnext">Next: ${next.name}</button>` : ''}<button class="btn ${next ? '' : 'pri'}" id="rmap">Star map</button><button class="btn" id="rtitle">Title</button></div>`);
    if (next) $('rnext').onclick = () => startWorld(S.w + 1, true); $('rmap').onclick = () => starMap(); $('rtitle').onclick = () => toTitle(); }, WD.final ? 7000 : 2600);
}
const fmt = s => (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0');

// ---------------------------------------------------------------- menus
function panel(html) { $('pnlb').innerHTML = html; $('pnl').classList.remove('hide'); }
function closePanel() { if (S.state === 'pause') return resume(); if (S.state === 'over') return; $('pnl').classList.add('hide'); }
const LOCKED_NAMES = ['Glasswater Reef', 'Ember Dunes', 'Frostspire', 'Neon Bazaar', 'The Hollow Star'];
function starMap() {
  const all = []; for (let i = 0; i < 6; i++) { const W = WORLDS[i]; const ws = save.worlds[i]; const ok = W && unlocked(i);
    all.push(`<button class="wn ${ok ? '' : 'lock'}" data-w="${i}" style="--c:${W?.color || '#2a2040'}" ${ok ? '' : 'disabled'}>${i + 1}. ${W ? W.name : LOCKED_NAMES[i - 1]}<small>${W ? W.blurb : 'Coming soon'}</small><span class="st">${!W ? 'Coming soon' : ws?.done ? `Done · ${ws.cells} cells · ${(ws.clues || []).length} memories` : ok ? (save.cp?.w === i ? 'In progress' : 'Ready') : 'Locked'}</span></button>`); }
  const crew = ['tink', 'mira', 'kodo', 'nova', 'juno'].map(c => `<span class="${save.crew.includes(c) ? '' : 'no'}">${CREW_INFO[c]?.name || c}</span>`).join('');
  panel(`<h2>The Kettle — star map</h2><p>Every world Vale Prime passed through. Pick where to jump.</p><div class="map">${all.join('')}</div><p style="margin:12px 0 6px"><b>Crew</b></p><div class="crew">${crew}</div><div class="acts"><button class="btn" id="mback">Back</button></div>`);
  $('pnlb').querySelectorAll('.wn:not(.lock)').forEach(b => b.onclick = () => { const i = +b.dataset.w; if (save.cp && save.cp.w === i) return startWorld(i, false); startWorld(i, true); });
  $('mback').onclick = () => S.state === 'over' ? toTitle() : closePanel();
}
function settingsPanel() {
  const g = settings.gfx; panel(`<h2>Settings</h2>
  <div class="row"><span>Graphics</span><button class="btn" id="sg">${{ auto: 'Auto (' + tier + ')', low: 'Low', med: 'Medium', high: 'High' }[g] || g}</button></div>
  <div class="row"><span>Volume</span><input id="sv" type="range" min="0" max="1" step="0.05" value="${settings.vol}" style="width:150px"></div>
  <div class="row"><span>Music</span><button class="btn" id="sm">${settings.music ? 'On' : 'Off'}</button></div>
  <div class="row"><span>Look speed</span><input id="ss" type="range" min="0.4" max="2" step="0.1" value="${settings.sens}" style="width:150px"></div>
  <div class="row"><span>Invert look</span><button class="btn" id="si">${settings.invert ? 'On' : 'Off'}</button></div>
  <div class="row"><span>Save data</span><button class="btn" id="sr">Reset progress</button></div>
  <p style="font-size:13px;opacity:.8">Graphics change applies after reload.</p><div class="acts"><button class="btn pri" id="sok">Done</button></div>`);
  const store = () => { try { localStorage.setItem(SET_K, JSON.stringify(settings)); } catch (e) { } };
  $('sg').onclick = () => { const o = ['auto', 'low', 'med', 'high']; settings.gfx = o[(o.indexOf(settings.gfx) + 1) % o.length]; store(); settingsPanel(); };
  $('sv').oninput = e => { settings.vol = +e.target.value; setVolume(settings.vol); store(); };
  $('sm').onclick = () => { settings.music = !settings.music; setMusic(settings.music); store(); settingsPanel(); };
  $('ss').oninput = e => { settings.sens = +e.target.value; store(); };
  $('si').onclick = () => { settings.invert = !settings.invert; store(); settingsPanel(); };
  $('sr').onclick = () => { if ($('sr').dataset.k) { Object.assign(save, blank()); save.worlds = {}; writeSave(); $('sr').textContent = 'Progress reset'; } else { $('sr').dataset.k = 1; $('sr').textContent = 'Tap again to confirm'; } };
  $('sok').onclick = () => closePanel();
}
function howPanel() { panel(`<h2>How to play</h2>
  <p><b>Move</b> ${TOUCH ? 'left stick · drag to look' : 'WASD · mouse to look (click to lock) · arrow keys also turn the camera'} · <b>Jump</b> ${TOUCH ? 'JUMP' : 'Space'} · <b>Run</b> ${TOUCH ? 'RUN' : 'Shift'}</p>
  <p><b>Rift Pistol</b> ${TOUCH ? 'RIFT A / RIFT B' : 'Left click = orange rift, Right click = violet rift (or J / K)'} — rifts only stick to <b>white hex panels</b>. Walk into one, step out of the other. Drop into a floor rift from high up to fly out fast.</p>
  <p><b>Zap</b> ${TOUCH ? 'ZAP' : 'Q'} — powers down Prime's drones (they just nap). <b>Use / grab</b> ${TOUCH ? 'USE' : 'E'} — talk, play holo-memories, carry crates through rifts.</p>
  <p><b>Scan</b> ${TOUCH ? 'SCAN' : 'T'} — Tink lights up the next goal. Touch a <b>beacon</b> to save your spot. Collect the <b>drive cells</b> to charge the jump drive.</p>
  <p>Friends you meet join the crew and lend new powers. Find Vale Prime. Bring them home.</p><div class="acts"><button class="btn pri" id="hok">Got it</button></div>`); $('hok').onclick = () => closePanel(); }
function pause() { if (S.state !== 'play') return; S.state = 'pause'; unlock(); suspend(true); $('pad').classList.remove('on');
  panel(`<h2>Paused</h2><p>${WD.name} · ${$('obj').textContent.replace('GOAL', '')}</p><div class="menu" style="width:100%"><button class="btn pri" id="presume">Resume</button><button class="btn" id="pbeacon">Back to last beacon</button><button class="btn" id="pset">Settings</button><button class="btn" id="phow">How to play</button><button class="btn" id="pquit">Quit to title</button></div>`);
  $('presume').onclick = resume; $('pbeacon').onclick = () => { resume(); P.respawn(); }; $('pset').onclick = () => { S.state = 'pause2'; settingsPanel(); $('sok').onclick = () => { S.state = 'pause'; S.state = 'play'; pause(); }; };
  $('phow').onclick = () => { S.state = 'pause2'; howPanel(); $('hok').onclick = () => { S.state = 'play'; pause(); }; }; $('pquit').onclick = () => toTitle(); }
function resume() { if (S.state !== 'pause' && S.state !== 'pause2') return; S.state = 'play'; $('pnl').classList.add('hide'); suspend(false); $('pad').classList.add('on'); requestLock(); }
async function toTitle() { $('pnl').classList.add('hide'); S.state = 'menu'; unlock(); $('hud').style.display = 'none'; $('obj').style.display = 'none'; $('pad').classList.remove('on'); $('xh').style.display = 'none'; S.cardQ = []; $('card').classList.remove('on'); kbHint('');
  await loadWorld(0, true); $('title').classList.remove('hide'); menuButtons(); }
function menuButtons() { const any = Object.keys(save.worlds).length || save.cp; $('go').textContent = save.cp ? 'Continue' : any ? 'Play' : 'Play'; }
$('go').onclick = () => { if (save.cp && WORLDS[save.cp.w]) return startWorld(save.cp.w, false); const nxt = WORLDS.findIndex((w, i) => !save.worlds[i]?.done); if (nxt < 0 || Object.keys(save.worlds).length) { if (Object.keys(save.worlds).length) return starMap(); } startWorld(Math.max(0, nxt), true); };
$('bmap').onclick = starMap; $('bset').onclick = settingsPanel; $('bhow').onclick = howPanel; $('bpause').onclick = () => pause();

// ---------------------------------------------------------------- HUD
function hudHearts() { if (!P) return; $('hearts').innerHTML = Array.from({ length: P.maxHearts }, (_, i) => `<i class="${i < P.hearts ? '' : 'off'}"></i>`).join(''); }
function hudCount() { if (!P) return; $('cells').textContent = P.O.cells.filter(c => c.got).length + '/' + P.O.cells.length; $('clues').textContent = P.O.clues.filter(c => c.got).length + '/' + P.O.clues.length; }

// ---------------------------------------------------------------- input
const keys = new Set(); const I = { mx: 0, mz: 0, jump: false, jumpHeld: false, sprint: false, use: false, dash: false, look: [0, 0], zoom: 0, aiming: false };
const cv = G.renderer.domElement;
function requestLock() { if (!TOUCH && S.state === 'play' && document.pointerLockElement !== cv) { try { const r = cv.requestPointerLock(); r && r.catch && r.catch(() => { }); } catch (e) { } } }
function unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
let hadLock = false;
document.addEventListener('pointerlockchange', () => { const l = document.pointerLockElement === cv; if (hadLock && !l && S.state === 'play' && !(P && P.done)) pause(); hadLock = l; });
addEventListener('keydown', e => {
  if (e.target && /INPUT|SELECT/.test(e.target.tagName)) return;
  const c = e.code; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(c)) e.preventDefault();
  if (c === 'Escape') { if (S.state === 'play') pause(); else if (S.state === 'pause') resume(); else if (S.state === 'menu') closePanel(); return; }
  if (S.state === 'menu' && (c === 'Enter' || c === 'NumpadEnter') && !$('title').classList.contains('hide') && $('pnl').classList.contains('hide') && !e.repeat) { e.preventDefault(); $('go').click(); return; }
  if (S.state !== 'play') return;
  if (S.cine && !e.repeat) { if (!S.cardQ.length) skipCine(); else if (c === 'Space' || c === 'Enter' || c === 'KeyE') advanceCard(); else if (c === 'Backspace' || c === 'KeyX' || c === 'Tab') skipCine(); if (S.cine) return; }
  if (!e.repeat) { if (c === 'Space') I.jump = true; if (c === 'KeyE' || c === 'KeyF') { if (!(S.cardQ.length && !P.prompt && advanceCard())) I.use = true; } if (c === 'KeyQ' || c === 'KeyL') P.zap(); if (c === 'KeyJ') P.fireRift(0); if (c === 'KeyK') P.fireRift(1); if (c === 'KeyT') scan(); if (c === 'KeyC') I.dash = true; if (c === 'Enter') advanceCard(); }
  keys.add(c);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
cv.addEventListener('click', () => { if (S.state === 'play') requestLock(); });
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('mousedown', e => { if (S.state !== 'play' || TOUCH) return; if (S.cine) { if (!advanceCard()) skipCine(); return; } if (document.pointerLockElement !== cv) return; if (e.button === 0) P.fireRift(0); else if (e.button === 2) P.fireRift(1); });
addEventListener('mousemove', e => { if (document.pointerLockElement === cv) { const s = 0.0024 * settings.sens; I.look[0] += e.movementX * s; I.look[1] += e.movementY * s * (settings.invert ? -1 : 1); } });
cv.addEventListener('wheel', e => { e.preventDefault(); I.zoom = Math.pow(1.0012, e.deltaY); }, { passive: false });
const ptr = new Map(); let stickId = null, stick0 = null, pinch = 0;
const stickEl = $('stick'), knob = $('knob');
stickEl.addEventListener('pointerdown', e => { e.preventDefault(); stickId = e.pointerId; const r = stickEl.getBoundingClientRect(); stick0 = [r.left + r.width / 2, r.top + r.height / 2]; stickMove(e); stickEl.setPointerCapture?.(e.pointerId); });
function stickMove(e) { let dx = e.clientX - stick0[0], dy = e.clientY - stick0[1]; const d = Math.hypot(dx, dy), m = 52; if (d > m) { dx *= m / d; dy *= m / d; } knob.style.transform = `translate(${dx}px,${dy}px)`; S.stick = [dx / m, -dy / m]; }
stickEl.addEventListener('pointermove', e => { if (e.pointerId === stickId) stickMove(e); });
const stickUp = e => { if (e.pointerId !== stickId) return; stickId = null; S.stick = null; knob.style.transform = ''; };
stickEl.addEventListener('pointerup', stickUp); stickEl.addEventListener('pointercancel', stickUp);
cv.addEventListener('pointerdown', e => { if (S.state === 'play' && S.cine && e.pointerType === 'touch') { if (!advanceCard()) skipCine(); return; } if (document.pointerLockElement === cv) return; ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } });
addEventListener('pointermove', e => { const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (ptr.size >= 2) { const [a, b] = [...ptr.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) I.zoom = pinch / Math.max(30, d); pinch = d; return; }
  const s = (e.pointerType === 'touch' ? 0.0065 : 0.005) * settings.sens; I.look[0] += dx * s; I.look[1] += dy * s * (settings.invert ? -1 : 1); });
const pup = e => { ptr.delete(e.pointerId); if (ptr.size < 2) pinch = 0; }; addEventListener('pointerup', pup); addEventListener('pointercancel', pup);
const tbtn = (id, down, up) => { const el = $(id); el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); el.classList.add('on'); if (S.state === 'play') down(); }); const u = () => { el.classList.remove('on'); up && up(); }; el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u); el.addEventListener('pointerleave', u); };
let tJump = false, tRun = false;
tbtn('tj', () => { if (S.cine) { if (!advanceCard()) skipCine(); return; } I.jump = true; tJump = true; }, () => tJump = false);
tbtn('tu', () => { I.use = true; });
tbtn('ta', () => P.fireRift(0)); tbtn('tb', () => P.fireRift(1)); tbtn('tz', () => P.zap()); tbtn('ts', () => scan()); tbtn('td', () => { I.dash = true; });
tbtn('tr', () => { tRun = !tRun; setTimeout(() => $('tr').classList.toggle('on', tRun), 0); });

// Tink scan: a light pillar on the next goal
let beam = null;
function scan() { if (!P || !flags.tink) { toast('Wake Tink first'); return; } const b = P.doScan(); if (!b) { toast('Tink: nothing left to find here!'); return; } SFX.beep && SFX.beep(); SFX.hum && SFX.hum();
  if (!beam) { beam = new T.Mesh(new T.CylinderGeometry(0.6, 0.6, 60, 16, 1, true), new T.MeshBasicMaterial({ color: 0x7fe8ff, transparent: true, opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); G.scene.add(beam); }
  beam.position.set(b[0], b[1] + 30, b[2]); beam.visible = true; beam.userData.t = 4; toast({ cell: 'Tink: a drive cell — there!', clue: 'Tink: a holo-memory — there!', crew: 'Tink: someone who could help us!', exit: 'Tink: the jump ring is ready!', beacon: 'Tink: a beacon — save your spot!' }[b[3]] || 'Tink: over there!'); }

// ---------------------------------------------------------------- loop
let last = performance.now(), fpsAcc = 0, fpsN = 0, stepAcc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000; if (!Number.isFinite(dt) || dt < 0) dt = 0; dt = Math.min(0.05, dt); last = now;
  fpsAcc += dt; fpsN++; if (fpsAcc > 1) { S.fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
  if (!P) return;
  if (S.state === 'menu' || S.state === 'over') titleCam(dt);
  else if (S.state === 'play') playFrame(dt);
  updCard(S.state === 'play' || S.state === 'over' || S.state === 'menu' ? dt : 0); updSparks(dt);
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('on'); }
  if (beam && beam.visible) { beam.userData.t -= dt; beam.material.opacity = Math.min(0.35, beam.userData.t * 0.2) * (0.8 + Math.sin(now * 0.01) * 0.2); if (beam.userData.t <= 0) beam.visible = false; }
  if (NOR) { S.frames++; return; }
  if (S.state !== 'pause' && S.state !== 'pause2' || S.frames % 6 === 0) { G.render(); S.frames++; }
}
function playFrame(dt) {
  const k = d => keys.has(d);
  I.mx = (k('KeyD') ? 1 : 0) - (k('KeyA') ? 1 : 0); I.mz = (k('KeyW') ? 1 : 0) - (k('KeyS') ? 1 : 0);
  if (k('ArrowLeft')) I.look[0] -= 2.2 * dt; if (k('ArrowRight')) I.look[0] += 2.2 * dt; if (k('ArrowUp')) I.look[1] -= 1.4 * dt; if (k('ArrowDown')) I.look[1] += 1.4 * dt;
  if (S.stick) { I.mx = S.stick[0]; I.mz = S.stick[1]; }
  I.sprint = k('ShiftLeft') || k('ShiftRight') || tRun; I.jumpHeld = k('Space') || tJump;
  updCine(dt); for (const e of extra) if (e.userData.pedestal) { e.rotation.y += dt * 1.2; e.position.y = WD.pedestal[1] + Math.sin(S.run.t * 2) * 0.1; }
  if (P.tinkAsleep && flags.tink) { P.tinkAsleep = false; P.tink.root.rotation.set(0, 0, 0); }
  const keepT = P.tinkAsleep; const tp = keepT ? P.tink.root.position.clone() : null;
  P.step(dt, I); S.run.t += dt;
  if (keepT) { P.tink.root.visible = true; P.tink.root.position.copy(tp); P.tink.eyeM.emissiveIntensity = 0.05 + (Math.sin(S.run.t * 2) > 0.95 ? 0.6 : 0); }
  I.jump = I.use = I.dash = false; I.look[0] = I.look[1] = 0; I.zoom = 0;
  if (P.hearts !== S.lastH) { S.lastH = P.hearts; hudHearts(); }
  const pr = $('prompt'); if (P.prompt && !P.cine) { pr.innerHTML = (TOUCH ? '' : '<kbd>E</kbd>') + P.prompt; pr.style.opacity = 1; } else pr.style.opacity = 0;
  $('tu').style.display = P.prompt && !P.cine ? 'flex' : 'none'; if (TOUCH && P.prompt) $('tu').textContent = P.near?.type === 'crate' || P.near?.type === 'drop' ? 'GRAB' : 'USE';
  $('td').style.display = flags.recruit_juno ? 'flex' : 'none';
  pind();
  const showX = flags.pistol && !P.cine; $('xh').style.display = showX ? 'block' : 'none'; $('xa').classList.toggle('on', !!P.rifts[0]); $('xb').classList.toggle('on', !!P.rifts[1]);
  for (const id of ['ta', 'tb', 'tz']) $(id).style.display = flags.pistol ? 'flex' : 'none';
  $('obj').style.opacity = P.cine ? 0 : 1;
  const sp = Math.hypot(P.v.x, P.v.z);
  if (P.grounded && sp > 0.8) { stepAcc += sp * dt; if (stepAcc > (sp > 6 ? 1.5 : 1.15)) { stepAcc = 0; SFX.step(P.ground && P.ground.kind === 'metal' ? 'metal' : 'grass'); } }
  setTension(P.O.danger ? 0.7 : 0); setWind(0.5);
}
function titleCam(dt) { // slow orbit over the world as the title backdrop
  S.titleT += dt; U.time.value += dt; const t = S.titleT * 0.06, c = G.camera; const cz = WD?.titleAt?.[2] ?? -20, cx = WD?.titleAt?.[0] ?? 0, cy = WD?.titleAt?.[1] ?? 2;
  c.position.set(cx + Math.sin(t) * 22, cy + 8 + Math.sin(t * 2.3) * 1.5, cz + Math.cos(t) * 22); c.lookAt(cx, cy + 1.5, cz); c.fov = 55; c.updateProjectionMatrix();
  P.W.update(dt, S.titleT, c); P.O.update(dt, S.titleT, P); G.sunFollow(new T.Vector3(cx, cy, cz));
}
requestAnimationFrame(frame);
(async () => { await loadWorld(0, true); $('load').style.display = 'none'; menuButtons(); requestAnimationFrame(() => $('fade').classList.add('out')); })().catch(e => { console.error(e); $('load').textContent = 'Could not start: ' + e.message; });

// ---------------------------------------------------------------- debug hooks (tests)
window.__dbg = {
  get state() { return S.state; }, get w() { return S.w; }, get fps() { return S.fps; }, get calls() { return G.calls; }, get tris() { return G.tris; }, tier,
  hero() { return P?.dbg.state(); }, P: () => P, G: () => G, start: (i = 0, fresh = true) => startWorld(i, fresh), get save() { return save; }, get flags() { return flags; },
  tp(x, y, z) { P.dbg.tp(x, y, z); }, rift(k, i, a, b) { return P.dbg.rift(k, i, a, b); }, skipCine() { while (S.cardQ.length) nextCard(); endCine(); }, cards() { return S.cardQ.length; },
  goal() { return $('obj').textContent; }, face(yaw) { P.cam.yaw = yaw + Math.PI; P.yaw = yaw; },
  sim(sec, inp = {}) { const n = Math.round(sec * 30); for (let i = 0; i < n; i++) { const In = { mx: 0, mz: 0, jump: false, jumpHeld: false, sprint: false, use: false, dash: false, look: [0, 0], zoom: 0, ...inp }; if (inp.jumpEvery && i % inp.jumpEvery === 0) In.jump = true; if (i && !inp.holdUse) In.use = false; if (i && inp.jump && !inp.jumpEvery) In.jump = false; updCine(1 / 30); updCard(1 / 30); P.step(1 / 30, In); } return P.dbg.state(); },
  use() { P.step(1 / 30, { mx: 0, mz: 0, look: [0, 0], use: true }); return P.near?.type; },
  collect() { for (const c of P.O.cells) if (!c.got) { P.dbg.tp(c.x, c.y + 0.1, c.z); P.step(1 / 30, { mx: 0, mz: 0, look: [0, 0] }); } return P.O.cells.filter(c => c.got).length; },
  scan, render() { G.render(); return G.calls; },
};
