// Sunline Drive — menus, HUD, touch controls, photo-mode UI (DOM + canvas, keyboard navigable).
export const PAINTS = [
  { n: 'Ember Orange', c: 0xe8541c, m: 0.55, r: 0.3 }, { n: 'Coastal Blue', c: 0x1f5fae, m: 0.6, r: 0.28 }, { n: 'Pearl White', c: 0xf1efe9, m: 0.25, r: 0.25 },
  { n: 'Pine Green', c: 0x1e4d3a, m: 0.6, r: 0.3 }, { n: 'Graphite', c: 0x2c2f34, m: 0.7, r: 0.32 }, { n: 'Cherry', c: 0xa3121f, m: 0.55, r: 0.28 },
  { n: 'Sunburst Yellow', c: 0xf2b705, m: 0.45, r: 0.3 }, { n: 'Lagoon Teal', c: 0x16858a, m: 0.6, r: 0.28 }];
export const RIMS = [{ n: 'Silver', c: 0xd0d3d8, m: 0.92, r: 0.22 }, { n: 'Gunmetal', c: 0x4a4d52, m: 0.9, r: 0.3 }, { n: 'Bronze', c: 0xa47a43, m: 0.95, r: 0.26 }, { n: 'Gloss Black', c: 0x121214, m: 0.5, r: 0.15 }];
const hex = c => '#' + c.toString(16).padStart(6, '0');
export const fmtT = t => { if (t == null) return '--:--.--'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2); };

const CSS = `
*{box-sizing:border-box;margin:0;padding:0}html,body{height:100%;overflow:hidden;background:#0b0f18;color:#f4f1ea;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-user-select:none;user-select:none;touch-action:none}
#sl-stage,#sl-stage canvas{position:fixed;inset:0;width:100%;height:100%;display:block}
#vig{position:fixed;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,transparent 58%,rgba(0,0,0,.38) 100%)}
#drops{position:fixed;inset:0;width:100%;height:100%;pointer-events:none}
.scr{position:fixed;inset:0;display:none}.on{display:flex!important}
#load{background:radial-gradient(ellipse at 50% 30%,#3a2238 0%,#0b0f18 70%);flex-direction:column;align-items:center;justify-content:center;gap:22px;z-index:50}
.logo{text-align:center;line-height:.9}.logo .l1{font-weight:200;letter-spacing:.42em;font-size:clamp(34px,8vw,84px);padding-left:.42em;background:linear-gradient(180deg,#fff6e0,#ffb36b 55%,#ff6a3d);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 6px 24px rgba(255,120,60,.45))}
.logo .l2{font-weight:900;letter-spacing:.6em;font-size:clamp(14px,3vw,26px);padding-left:.6em;color:#fff;opacity:.92;margin-top:8px}.logo .sub{margin-top:14px;font-size:clamp(12px,2.2vw,15px);color:#ffd9b5;opacity:.8;letter-spacing:.12em;text-transform:uppercase}
.bar{width:min(360px,70vw);height:4px;border-radius:4px;background:rgba(255,255,255,.12);overflow:hidden}.bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#ff7a1a,#ffd36b);transition:width .2s}
#ldm{font-size:13px;color:#d9c9b8;letter-spacing:.08em}
#title{flex-direction:column;justify-content:space-between;align-items:flex-start;padding:max(22px,env(safe-area-inset-top)) clamp(18px,5vw,64px) 28px;background:linear-gradient(90deg,rgba(6,8,14,.62),rgba(6,8,14,.1) 55%,transparent);z-index:10}
#title .logo{text-align:left;margin-top:6vh}#title .logo .l1{padding-left:0}#title .logo .l2{padding-left:0}
.back{position:fixed;top:max(12px,env(safe-area-inset-top));right:14px;z-index:30;font-size:14px;font-weight:700;color:#fff;text-decoration:none;background:rgba(10,14,24,.55);border:1px solid rgba(255,255,255,.18);padding:8px 13px;border-radius:999px;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
.menu{display:flex;flex-direction:column;gap:9px;width:min(320px,86vw);margin-bottom:4vh}
.btn{appearance:none;border:1px solid rgba(255,255,255,.16);background:rgba(16,20,32,.58);color:#fff;font:600 16px system-ui,sans-serif;padding:13px 18px;border-radius:14px;text-align:left;cursor:pointer;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);transition:transform .12s,background .15s,border-color .15s;display:flex;align-items:center;gap:10px}
.btn:hover,.btn.kf{background:rgba(255,122,26,.22);border-color:#ffb36b;transform:translateX(4px)}.btn.pri{background:linear-gradient(90deg,#ff7a1a,#ff9f45);border:0;color:#1d0d02;font-weight:800}.btn.pri.kf,.btn.pri:hover{filter:brightness(1.1)}
.btn .k{margin-left:auto;font-size:11px;opacity:.55;border:1px solid currentColor;border-radius:5px;padding:1px 5px}
.hint{font-size:12px;color:#d8cfc4;opacity:.75;letter-spacing:.04em}
#panel{align-items:center;justify-content:center;background:rgba(5,7,12,.5);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);z-index:20;padding:16px}
.card{width:min(560px,100%);max-height:calc(100% - 20px);overflow:auto;background:linear-gradient(180deg,rgba(28,30,44,.92),rgba(14,16,26,.94));border:1px solid rgba(255,255,255,.12);border-radius:20px;padding:22px clamp(16px,4vw,28px);box-shadow:0 30px 80px rgba(0,0,0,.5);animation:pop .22s ease-out}
@keyframes pop{from{transform:scale(.96) translateY(8px);opacity:0}to{transform:none;opacity:1}}
.card h2{font-size:24px;font-weight:800;margin-bottom:4px}.card h3{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#ffb36b;margin:16px 0 8px}.card p{color:#cfc7bd;font-size:14px;line-height:1.5}
.row{display:flex;flex-wrap:wrap;gap:8px}.chip{appearance:none;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#eee;font:600 14px system-ui;padding:9px 13px;border-radius:999px;cursor:pointer;display:inline-flex;align-items:center;gap:8px}
.chip.sel{background:#ff7a1a;border-color:#ff7a1a;color:#1d0d02}.chip.kf,.chip:hover{outline:2px solid #ffd36b;outline-offset:1px}.chip:disabled{opacity:.35}
.dot{width:16px;height:16px;border-radius:50%;box-shadow:inset 0 -3px 5px rgba(0,0,0,.35),inset 0 2px 3px rgba(255,255,255,.45)}
.rt{display:flex;align-items:center;gap:12px;width:100%;text-align:left;margin-bottom:8px}.rt b{font-size:16px}.rt small{display:block;color:#bfb6aa;font-weight:500;font-size:12px;margin-top:2px}.rt .bt{margin-left:auto;text-align:right;font-variant-numeric:tabular-nums;font-size:14px}
.medal{width:22px;height:22px;border-radius:50%;flex:none;border:2px solid rgba(255,255,255,.25)}.m-gold{background:radial-gradient(circle at 35% 30%,#fff3b0,#e0a800)}.m-silver{background:radial-gradient(circle at 35% 30%,#fff,#9aa3ad)}.m-bronze{background:radial-gradient(circle at 35% 30%,#ffd2a8,#b0652b)}.m-{background:rgba(255,255,255,.08)}
input[type=range]{width:100%;accent-color:#ff7a1a}label.sl{display:block;font-size:13px;color:#ddd;margin:6px 0}
.big{font-size:clamp(40px,10vw,64px);font-weight:900;font-variant-numeric:tabular-nums;letter-spacing:-.02em;background:linear-gradient(180deg,#fff,#ffc58a);-webkit-background-clip:text;background-clip:text;color:transparent}
table.sp{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums;margin-top:6px}table.sp td{padding:4px 2px;border-bottom:1px solid rgba(255,255,255,.07)}.g{color:#6fe39a}.r{color:#ff7b7b}
.keys{display:grid;grid-template-columns:auto 1fr;gap:6px 12px;font-size:13px;color:#ddd}.keys kbd{font:700 11px system-ui;border:1px solid rgba(255,255,255,.3);border-bottom-width:3px;border-radius:6px;padding:2px 6px;white-space:nowrap}
#hud{position:fixed;inset:0;pointer-events:none;display:none;z-index:5}
.tl{position:absolute;top:max(14px,env(safe-area-inset-top));left:16px;text-shadow:0 2px 8px rgba(0,0,0,.6)}.tl .md{font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:#ffcf9e}.tl .tm{font-size:clamp(26px,5vw,40px);font-weight:800;font-variant-numeric:tabular-nums}.tl .sub2{font-size:13px;color:#e8e1d8;margin-top:2px}
#spd{position:absolute;right:12px;bottom:12px;width:190px;height:190px}#map{position:absolute;right:14px;top:max(58px,calc(env(safe-area-inset-top) + 50px));width:150px;height:150px;border-radius:50%;box-shadow:0 6px 20px rgba(0,0,0,.4)}
#cd{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);font-size:min(22vw,160px);font-weight:900;color:#fff;text-shadow:0 10px 40px rgba(0,0,0,.5);opacity:0}
#delta{position:absolute;left:50%;top:16%;transform:translateX(-50%);font-size:22px;font-weight:800;font-variant-numeric:tabular-nums;text-shadow:0 3px 12px rgba(0,0,0,.6);opacity:0;transition:opacity .3s;text-align:center}
#drift{position:absolute;left:50%;top:24%;transform:translateX(-50%);font-size:20px;font-weight:900;letter-spacing:.1em;color:#ffd36b;text-shadow:0 3px 12px rgba(0,0,0,.6);opacity:0}
#place{position:absolute;left:50%;bottom:22%;transform:translateX(-50%);text-align:center;opacity:0;transition:opacity .8s}#place b{display:block;font-size:clamp(22px,4.5vw,34px);font-weight:300;letter-spacing:.3em;text-transform:uppercase}#place i{display:block;width:120px;height:2px;margin:8px auto 0;background:linear-gradient(90deg,transparent,#ffb36b,transparent)}
#toast{position:fixed;left:50%;bottom:max(24px,env(safe-area-inset-bottom));transform:translateX(-50%);background:rgba(12,14,22,.72);border:1px solid rgba(255,255,255,.14);padding:9px 16px;border-radius:999px;font-size:14px;font-weight:600;opacity:0;transition:opacity .3s;z-index:40;pointer-events:none;backdrop-filter:blur(8px);white-space:nowrap}
#fade{position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:45;transition:opacity .35s}
#pad{position:fixed;inset:0;pointer-events:none;z-index:8;display:none}
@media (pointer:coarse){#pad.live{display:block}#spd{width:140px;height:140px;bottom:auto;top:max(60px,calc(env(safe-area-inset-top) + 54px));right:auto;left:50%;transform:translateX(-50%)}#map{width:104px;height:104px;top:auto;bottom:208px;right:14px}.kh{display:none}}
.steer{position:absolute;left:max(14px,env(safe-area-inset-left));bottom:max(18px,env(safe-area-inset-bottom));width:min(46vw,300px);height:96px;border-radius:48px;background:rgba(10,14,24,.4);border:1px solid rgba(255,255,255,.18);pointer-events:auto;backdrop-filter:blur(6px)}
.steer .kn{position:absolute;top:8px;left:50%;width:80px;height:80px;margin-left:-40px;border-radius:50%;background:radial-gradient(circle at 40% 35%,rgba(255,255,255,.55),rgba(255,255,255,.15));border:2px solid rgba(255,255,255,.6)}
.steer .ar{position:absolute;top:34px;font-size:22px;opacity:.5}.pd{position:absolute;pointer-events:auto;border-radius:18px;border:1px solid rgba(255,255,255,.22);background:rgba(10,14,24,.42);color:#fff;font:800 13px system-ui;display:flex;align-items:flex-end;justify-content:center;padding-bottom:10px;backdrop-filter:blur(6px);letter-spacing:.08em}
.pd.dn{background:rgba(255,122,26,.45)}#gas{right:max(14px,env(safe-area-inset-right));bottom:max(18px,env(safe-area-inset-bottom));width:78px;height:150px;background-image:repeating-linear-gradient(0deg,rgba(255,255,255,.12) 0 4px,transparent 4px 12px)}
#brk{right:104px;bottom:max(18px,env(safe-area-inset-bottom));width:78px;height:104px}#hbk{right:104px;bottom:134px;width:78px;height:46px;align-items:center;padding:0}
.tb{position:absolute;top:max(10px,env(safe-area-inset-top));left:12px;display:flex;gap:6px;pointer-events:auto}.tb button{width:46px;height:40px;border-radius:12px;border:1px solid rgba(255,255,255,.2);background:rgba(10,14,24,.5);color:#fff;font:800 11px system-ui;backdrop-filter:blur(6px)}
@media (pointer:coarse){.tl{top:auto;bottom:128px;left:16px}}
#photo{position:fixed;left:50%;bottom:max(14px,env(safe-area-inset-bottom));transform:translateX(-50%);width:min(640px,96vw);background:rgba(12,14,22,.78);border:1px solid rgba(255,255,255,.14);border-radius:18px;padding:12px 14px;display:none;z-index:25;gap:10px;flex-wrap:wrap;align-items:center;backdrop-filter:blur(10px)}
#photo label{flex:1 1 150px;font-size:12px;color:#ddd}#photo .chip{flex:none}#photo h4{width:100%;font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:#ffb36b}
.kh{position:fixed;left:50%;bottom:10px;transform:translateX(-50%);font-size:12px;color:#fff;opacity:.6;z-index:6;pointer-events:none;white-space:nowrap;text-shadow:0 1px 4px #000}.kh kbd{font:700 10px system-ui;border:1px solid rgba(255,255,255,.4);border-radius:4px;padding:0 4px;margin:0 2px}
`;

export function buildUI(save, coarse) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  document.title = 'Sunline Drive — VoxelRush';
  document.body.innerHTML = `<div id="sl-stage"></div><div id="vig"></div><canvas id="drops"></canvas>
  <div id="load" class="scr on"><div class="logo"><div class="l1">SUNLINE</div><div class="l2">DRIVE</div></div><div class="bar"><i id="ldb"></i></div><div id="ldm">Starting the engine…</div></div>
  <a class="back" id="back" href="../index.html">← VoxelRush</a>
  <div id="title" class="scr kb-menu"><div class="logo"><div class="l1">SUNLINE</div><div class="l2">DRIVE</div><div class="sub">An open-road island cruise</div></div>
   <div><div class="menu" id="mm"><button id="go" class="btn pri">Free Roam<span class="k">1</span></button><button class="btn" data-a="runs">Checkpoint Run<span class="k">2</span></button><button class="btn" data-a="garage">Garage<span class="k">3</span></button><button class="btn" data-a="world">Time &amp; Weather<span class="k">4</span></button><button class="btn" data-a="settings">Settings<span class="k">5</span></button><button class="btn" data-a="howto">How to play<span class="k">6</span></button></div>
   <div class="hint" id="thint">${coarse ? 'Tap to choose' : 'Arrow keys + Enter, or click'}</div></div></div>
  <div id="panel" class="scr kb-menu"></div>
  <div id="hud"><div class="tl" id="tl"></div><canvas id="spd"></canvas><canvas id="map"></canvas><div id="cd"></div><div id="delta"></div><div id="drift"></div><div id="place"><b id="placeN"></b><i></i></div></div>
  <div class="kh" id="kh" style="display:none"><kbd>W A S D</kbd> drive · <kbd>Space</kbd> handbrake · <kbd>C</kbd> camera · <kbd>L</kbd> lights · <kbd>H</kbd> horn · <kbd>T</kbd> radio · <kbd>P</kbd> photo · <kbd>R</kbd> reset · <kbd>Esc</kbd> pause</div>
  <div id="pad"><div class="tb"><button data-t="pause">II</button><button data-t="cam">CAM</button><button data-t="lights">LIGHT</button><button data-t="horn">HORN</button><button data-t="station">RADIO</button><button data-t="photo">PHOTO</button></div>
   <div class="steer" id="steer"><span class="ar" style="left:16px">◀</span><span class="ar" style="right:16px">▶</span><div class="kn" id="knob"></div></div>
   <div class="pd" id="gas">GAS</div><div class="pd" id="brk">BRAKE</div><div class="pd" id="hbk">DRIFT</div></div>
  <div id="photo"></div><div id="toast"></div><div id="fade"></div>`;
  const $ = id => document.getElementById(id);
  const U = { stage: $('sl-stage'), wiperPhase: -1 }; let H = {}, cur = 'load', pnl = null, focusI = 0, panelStack = [];
  const panel = $('panel'), title = $('title');
  U.on = h => { H = h; };
  U.state = s => { cur = s; const play = s === 'play'; $('hud').style.display = play ? 'block' : 'none'; $('pad').classList.toggle('live', play); $('kh').style.display = play && !coarse ? 'block' : 'none';
    $('back').style.display = s === 'menu' || s === 'pause' || s === 'over' ? 'block' : 'none'; if (s !== 'menu') title.classList.remove('on'); if (s === 'play' || s === 'photo') closePanel(); $('load').classList.toggle('on', s === 'load'); };
  U.loading = (p, m) => { $('ldb').style.width = (p * 100).toFixed(0) + '%'; $('ldm').textContent = m; if (p >= 1) $('load').classList.remove('on'); };
  // ---------- menus ----------
  const navItems = () => { const root = panel.classList.contains('on') ? panel : title.classList.contains('on') ? $('mm') : null; return root ? [...root.querySelectorAll('button:not(:disabled),input[type=range]')] : []; };
  const setFocus = i => { const it = navItems(); it.forEach(e => e.classList.remove('kf')); if (!it.length) return; focusI = (i + it.length) % it.length; it[focusI].classList.add('kf'); if (!coarse) it[focusI].scrollIntoView({ block: 'nearest' }); };
  document.addEventListener('mouseover', e => { const b = e.target.closest && e.target.closest('#panel button,#mm button'); if (b) { const it = navItems(), i = it.indexOf(b); if (i >= 0) setFocus(i); } });
  U.menuKey = e => {
    if (cur === 'play' || cur === 'photo' || cur === 'load') return false;
    const it = navItems(); if (!it.length) return false; const el = it[focusI];
    if (e.code === 'ArrowDown' || (e.code === 'Tab' && !e.shiftKey)) setFocus(focusI + 1);
    else if (e.code === 'ArrowUp' || (e.code === 'Tab' && e.shiftKey)) setFocus(focusI - 1);
    else if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') && el && el.type === 'range') { el.value = +el.value + (e.code === 'ArrowRight' ? 1 : -1) * (+el.step || 0.05); el.dispatchEvent(new Event('input')); }
    else if (e.code === 'ArrowRight') setFocus(focusI + 1); else if (e.code === 'ArrowLeft') setFocus(focusI - 1);
    else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter') { if (el && el.tagName === 'BUTTON') el.click(); }
    else if (/^Digit[1-9]$/.test(e.code)) { const b = it.filter(x => x.tagName === 'BUTTON')[+e.code.slice(5) - 1]; if (b) b.click(); }
    else if (e.code === 'Escape') { const bk = panel.classList.contains('on') && panel.querySelector('[data-back]'); if (bk) bk.click(); else return false; }
    else return false;
    e.preventDefault(); return true;
  };
  const openPanel = (html, bind, def = 0) => { title.classList.remove('on'); panel.innerHTML = `<div class="card">${html}</div>`; panel.classList.add('on'); bind && bind(panel); focusI = def; setFocus(def); pnl = true; };
  function closePanel() { panel.classList.remove('on'); panel.innerHTML = ''; pnl = null; }
  const back = () => { closePanel(); const f = panelStack.pop(); if (f) f(); else if (cur === 'menu') { U.title(); } };
  const on = (root, sel, fn) => root.querySelectorAll(sel).forEach(b => b.addEventListener('click', e => { fn(b, e); }));
  U.title = () => { closePanel(); panelStack = []; title.classList.add('on'); focusI = 0; setFocus(0); };
  $('go').onclick = () => H.free && H.free();
  on(title, '[data-a]', b => { const a = b.dataset.a; panelStack = [U.title]; ({ runs: routesPanel, garage: garagePanel, world: worldPanel, settings: settingsPanel, howto: howtoPanel })[a](); });
  const backBtn = '<div class="row" style="margin-top:18px"><button class="chip" data-back>← Back</button></div>';
  const bindBack = p => on(p, '[data-back]', () => back());
  function routesPanel() {
    const RT = H.getRoutes(), sv = H.getSave();
    openPanel(`<h2>Checkpoint Run</h2><p>Race the clock through every gate. Beat a route to unlock the next.</p><h3>Routes</h3>` + RT.map((r, i) => {
      const lock = i + 1 > sv.unlocked; return `<button class="btn rt" data-r="${i}" ${lock ? 'disabled' : ''}><span class="medal m-${sv.medals[i] || ''}"></span><span><b>${r.name}</b><small>${lock ? 'Finish the previous route to unlock' : r.desc} · ${(r.LEN / 1000).toFixed(1)} km</small></span><span class="bt">${lock ? 'Locked' : 'Best ' + fmtT(sv.best[i])}<small>Gold ${fmtT(r.gold)}</small></span></button>`; }).join('') + backBtn,
      p => { on(p, '[data-r]', b => { closePanel(); H.run(+b.dataset.r); }); bindBack(p); });
  }
  function chips(label, opts, curv, cb, cls = '') { return { html: `<h3>${label}</h3><div class="row ${cls}">` + opts.map((o, i) => `<button class="chip ${o.v === curv ? 'sel' : ''}" data-g="${label}" data-i="${i}">${o.dot ? `<span class="dot" style="background:${o.dot}"></span>` : ''}${o.n}</button>`).join('') + '</div>', bind: p => on(p, `[data-g="${label}"]`, b => { p.querySelectorAll(`[data-g="${label}"]`).forEach(x => x.classList.remove('sel')); b.classList.add('sel'); cb(opts[+b.dataset.i].v); }) }; }
  function garagePanel() {
    const sv = H.getSave(), a = chips('Model', [{ n: 'Sunline GT (coupe)', v: 'gt' }, { n: 'Sunline Tourer (estate)', v: 'tourer' }], sv.model, v => H.setModel(v)),
      b = chips('Paint', PAINTS.map((p, i) => ({ n: p.n, v: i, dot: hex(p.c) })), sv.paint, v => H.setPaint(v)), c = chips('Wheels', RIMS.map((p, i) => ({ n: p.n, v: i, dot: hex(p.c) })), sv.rim, v => H.setRim(v));
    openPanel(`<h2>Garage</h2><p>Original Sunline designs: clear-coat paint, glass canopy, ten-spoke wheels and LED light signatures.</p>${a.html}${b.html}${c.html}${backBtn}`, p => { a.bind(p); b.bind(p); c.bind(p); bindBack(p); });
  }
  function worldPanel() {
    const sv = H.getSave(), a = chips('Time of day', ['Sunrise', 'Day', 'Sunset', 'Night', 'Cycle'].map(n => ({ n, v: n })), sv.time, v => H.setTime(v)),
      b = chips('Weather', [{ n: 'Clear', v: 'clear' }, { n: 'Rain', v: 'rain' }, { n: 'Fog', v: 'fog' }], sv.weather, v => H.setWeather(v)), c = chips('Traffic', [{ n: 'Off', v: 0 }, { n: 'Light', v: 1 }, { n: 'Busy', v: 2 }], sv.traffic, v => H.setTraffic(v));
    openPanel(`<h2>Time &amp; Weather</h2><p>Cycle runs a full day in about eight minutes — sunrise, noon, golden hour and a starry night with street lamps.</p>${a.html}${b.html}${c.html}${backBtn}`, p => { a.bind(p); b.bind(p); c.bind(p); bindBack(p); });
  }
  function settingsPanel() {
    const sv = H.getSave(), g = chips('Graphics (reloads)', ['auto', 'low', 'medium', 'high'].map(n => ({ n: n[0].toUpperCase() + n.slice(1), v: n })), sv.gfx, v => H.setGfx(v)),
      u = chips('Speed units', [{ n: 'mph', v: 'mph' }, { n: 'km/h', v: 'kmh' }], sv.units, v => H.setUnits(v)), s = chips('Camera shake', [{ n: 'On', v: 1 }, { n: 'Off', v: 0 }], sv.shake, v => H.setShake(v));
    openPanel(`<h2>Settings</h2><p>Graphics: Auto picks High on computers and Medium on iPad / phones.</p>${g.html}<h3>Sound</h3><label class="sl">Master volume<input type="range" min="0" max="1" step="0.05" value="${sv.vol}" id="sv"></label><label class="sl">Radio volume<input type="range" min="0" max="1" step="0.05" value="${sv.music}" id="sm"></label>${u.html}<h3>Handling</h3><label class="sl">Steering sensitivity<input type="range" min="0.6" max="1.4" step="0.05" value="${sv.steer}" id="ss"></label>${s.html}${backBtn}`,
      p => { g.bind(p); u.bind(p); s.bind(p); bindBack(p); p.querySelector('#sv').oninput = e => H.setVol(+e.target.value); p.querySelector('#sm').oninput = e => H.setMusic(+e.target.value); p.querySelector('#ss').oninput = e => H.setSteer(+e.target.value); });
  }
  function howtoPanel() {
    openPanel(`<h2>How to play</h2><p><b>Free Roam</b>: cruise the island coast road — villages, a stone viaduct, a mountain tunnel and a lighthouse. Slide the car to score drift points.<br><b>Checkpoint Run</b>: a time trial through every gate; gold, silver and bronze times to beat.<br><b>Photo mode</b>: pause the world, orbit the camera, change the time of day and snap a picture.</p>
      <h3>Keyboard</h3><div class="keys"><kbd>W / ↑</kbd><span>Gas</span><kbd>S / ↓</kbd><span>Brake · hold when stopped to reverse</span><kbd>A D / ← →</kbd><span>Steer</span><kbd>Space</kbd><span>Handbrake (drift)</span><kbd>C</kbd><span>Camera: chase · far · hood · bumper</span><kbd>L</kbd><span>Headlights</span><kbd>H</kbd><span>Horn</span><kbd>T</kbd><span>Radio station</span><kbd>P</kbd><span>Photo mode</span><kbd>R</kbd><span>Reset car / restart run</span><kbd>Esc</kbd><span>Pause</span><kbd>M</kbd><span>Mute</span></div>
      <h3>Touch</h3><p>Drag the steering slider left and right. Hold GAS and BRAKE; DRIFT is the handbrake. Buttons on top: pause, camera, lights, horn, radio, photo.</p>${backBtn}`, bindBack);
  }
  U.pause = mode => {
    panelStack = [];
    const self = () => U.pause(mode);
    openPanel(`<h2>Paused</h2><p>${mode === 'run' ? 'Checkpoint Run' : 'Free Roam'}</p><div class="menu" style="width:100%;margin:12px 0 0"><button class="btn pri" data-p="resume">Resume<span class="k">Esc</span></button><button class="btn" data-p="restart">${mode === 'run' ? 'Restart run' : 'Reset car to the road'}</button><button class="btn" data-p="photo">Photo mode</button>${mode === 'free' ? '<button class="btn" data-p="world">Time &amp; Weather</button>' : ''}<button class="btn" data-p="settings">Settings</button><button class="btn" data-p="howto">Controls</button><button class="btn" data-p="title">Exit to title</button></div>`,
      p => on(p, '[data-p]', b => { const a = b.dataset.p; if (a === 'resume') H.resume(); else if (a === 'restart') H.restart(); else if (a === 'photo') { closePanel(); H.photo(); } else if (a === 'title') H.title(); else { panelStack = [self]; ({ world: worldPanel, settings: settingsPanel, howto: howtoPanel })[a](); } }));
  };
  U.results = o => {
    const rows = o.splits.map((t, i) => { const pv = o.prevSplits[i], d = pv != null ? t - pv : null; return `<tr><td>${i === o.splits.length - 1 ? 'Finish' : 'Checkpoint ' + (i + 1)}</td><td style="text-align:right">${fmtT(t)}</td><td style="text-align:right" class="${d == null ? '' : d <= 0 ? 'g' : 'r'}">${d == null ? '' : (d <= 0 ? '−' : '+') + Math.abs(d).toFixed(2)}</td></tr>`; }).join('');
    const mn = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze', '': 'No medal' }[o.medal];
    openPanel(`<h2>${o.route.name}</h2><div style="display:flex;align-items:center;gap:14px;margin:8px 0"><span class="medal m-${o.medal}" style="width:54px;height:54px"></span><div><div class="big" id="ob">${fmtT(o.time)}</div><p>${mn}${o.newBest ? ' · <b style="color:#6fe39a">New best!</b>' : ' · Best ' + fmtT(o.best)}</p></div></div>
      <p>Gold ${fmtT(o.route.gold)} · Silver ${fmtT(o.route.silver)} · Bronze ${fmtT(o.route.bronze)}</p><table class="sp">${rows}</table>
      <div class="menu" style="width:100%;margin:16px 0 0"><button class="btn pri" data-o="retry">Retry<span class="k">Enter</span></button>${o.next ? '<button class="btn" data-o="next">Next route</button>' : ''}<button class="btn" data-o="free">Free Roam</button><button class="btn" data-o="title">Title</button></div>`,
      p => on(p, '[data-o]', b => { const a = b.dataset.o; if (a === 'retry') H.run(o.k); else if (a === 'next') H.run(o.k + 1); else if (a === 'free') H.free(); else H.title(); }));
  };
  // ---------- HUD ----------
  let routeInfo = null, hudMode = 'free';
  U.hud = (mode, r) => { hudMode = mode; routeInfo = r; closePanel(); };
  const toastEl = $('toast'); let toastT = 0;
  U.toast = m => { toastEl.textContent = m; toastEl.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => toastEl.style.opacity = 0, 1800); };
  let placeT = 0; U.place = n => { $('placeN').textContent = n; $('place').style.opacity = 1; clearTimeout(placeT); placeT = setTimeout(() => $('place').style.opacity = 0, 3200); };
  let deltaT = 0; U.split = (i, n, t, d, last) => { const el = $('delta'); el.innerHTML = `${last ? 'FINISH' : 'Checkpoint ' + i + ' / ' + (n - 1)}<br><span class="${d == null ? '' : d <= 0 ? 'g' : 'r'}">${fmtT(t)}${d == null ? '' : ' (' + (d <= 0 ? '−' : '+') + Math.abs(d).toFixed(2) + ')'}</span>`; el.style.opacity = 1; clearTimeout(deltaT); deltaT = setTimeout(() => el.style.opacity = 0, 2400); };
  U.flash = () => { const f = $('fade'); f.style.transition = 'none'; f.style.opacity = 0.85; requestAnimationFrame(() => { f.style.transition = 'opacity .45s'; f.style.opacity = 0; }); };
  const spd = $('spd'), sg = spd.getContext('2d'), map = $('map'), mg = map.getContext('2d'); let mapImg = null, mapK = 1, mapC = [0, 0];
  U.resize = () => { const d = Math.min(2, devicePixelRatio || 1); for (const c of [spd, map, drops]) { const r = c.getBoundingClientRect(); c.width = Math.max(1, Math.round(r.width * d)); c.height = Math.max(1, Math.round(r.height * d)); } mapImg = null; };
  function buildMap(R) {
    const c = document.createElement('canvas'), S = map.width; c.width = c.height = S; const g = c.getContext('2d'); let mx = 0; for (let i = 0; i < R.N; i += 10) mx = Math.max(mx, Math.abs(R.P[i * 3]), Math.abs(R.P[i * 3 + 2])); mapK = S * 0.44 / mx;
    const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); gr.addColorStop(0, '#1b4a63'); gr.addColorStop(1, '#0c2433'); g.fillStyle = gr; g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, 7); g.fill();
    const path = () => { g.beginPath(); for (let i = 0; i <= R.N; i += 6) { const k = (i % R.N) * 3, x = S / 2 + R.P[k] * mapK, y = S / 2 + R.P[k + 2] * mapK; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); };
    path(); g.fillStyle = '#4c6b3c'; g.fill(); g.lineWidth = S * 0.03; g.strokeStyle = '#d8c79a'; g.stroke(); g.lineWidth = S * 0.012; g.strokeStyle = '#f5f1e6'; g.stroke();
    const gi = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.3); gi.addColorStop(0, 'rgba(220,220,225,.55)'); gi.addColorStop(1, 'rgba(90,110,70,0)'); g.fillStyle = gi; g.beginPath(); g.arc(S / 2, S / 2, S * 0.3, 0, 7); g.fill();
    mapImg = c;
  }
  U.updateHUD = o => {
    { const dd = Math.min(2, devicePixelRatio || 1); if (Math.abs(spd.width - Math.round(spd.clientWidth * dd)) > 2 || Math.abs(map.width - Math.round(map.clientWidth * dd)) > 2 || Math.abs(drops.width - Math.round(drops.clientWidth * dd)) > 2) { if (spd.clientWidth > 0) U.resize(); } }
    const d = Math.min(2, devicePixelRatio || 1), mph = o.units === 'mph', v = o.speed * (mph ? 2.23694 : 3.6), vmax = mph ? 180 : 280;
    // speedometer
    const W2 = spd.width, cx = W2 / 2, cy = W2 / 2, r = W2 * 0.42; sg.clearRect(0, 0, W2, W2);
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, ang = x => a0 + (a1 - a0) * Math.min(1, x);
    const bg = sg.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.15); bg.addColorStop(0, 'rgba(14,16,26,.85)'); bg.addColorStop(1, 'rgba(14,16,26,.35)'); sg.fillStyle = bg; sg.beginPath(); sg.arc(cx, cy, r * 1.12, 0, 7); sg.fill();
    sg.lineCap = 'round'; sg.lineWidth = r * 0.07; sg.strokeStyle = 'rgba(255,255,255,.12)'; sg.beginPath(); sg.arc(cx, cy, r * 0.82, a0, a1); sg.stroke();
    const rpmK = o.rpm / 8000, rg = sg.createLinearGradient(0, W2, W2, 0); rg.addColorStop(0, '#21d4c4'); rg.addColorStop(0.7, '#ffd36b'); rg.addColorStop(1, '#ff3b3b');
    sg.strokeStyle = rg; sg.beginPath(); sg.arc(cx, cy, r * 0.82, a0, ang(rpmK)); sg.stroke();
    sg.lineWidth = r * 0.07; sg.strokeStyle = 'rgba(255,60,60,.55)'; sg.beginPath(); sg.arc(cx, cy, r * 0.82, ang(7000 / 8000), a1); sg.stroke();
    sg.fillStyle = '#fff'; sg.font = `600 ${r * 0.13}px system-ui`; sg.textAlign = 'center'; sg.textBaseline = 'middle';
    for (let s = 0; s <= vmax; s += mph ? 20 : 40) { const a = ang(s / vmax); sg.strokeStyle = 'rgba(255,255,255,.8)'; sg.lineWidth = d * 1.6; sg.beginPath(); sg.moveTo(cx + Math.cos(a) * r * 1.0, cy + Math.sin(a) * r * 1.0); sg.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92); sg.stroke(); if (W2 > 220) sg.fillText(s, cx + Math.cos(a) * r * 1.13, cy + Math.sin(a) * r * 1.13); }
    const na = ang(v / vmax); sg.strokeStyle = '#ff7a1a'; sg.lineWidth = d * 3; sg.shadowColor = '#ff7a1a'; sg.shadowBlur = 8 * d; sg.beginPath(); sg.moveTo(cx - Math.cos(na) * r * 0.12, cy - Math.sin(na) * r * 0.12); sg.lineTo(cx + Math.cos(na) * r * 0.95, cy + Math.sin(na) * r * 0.95); sg.stroke(); sg.shadowBlur = 0;
    sg.fillStyle = '#fff'; sg.font = `800 ${r * 0.5}px system-ui`; sg.fillText(Math.round(v), cx, cy + r * 0.18); sg.font = `600 ${r * 0.14}px system-ui`; sg.fillStyle = '#ffcf9e'; sg.fillText(mph ? 'MPH' : 'KM/H', cx, cy + r * 0.52);
    sg.font = `800 ${r * 0.22}px system-ui`; sg.fillStyle = o.gear === 'R' ? '#ff6b6b' : '#21d4c4'; sg.fillText(o.gear, cx, cy - r * 0.32);
    // minimap
    if (!mapImg) buildMap(o.R); const S = map.width; mg.clearRect(0, 0, S, S); mg.save(); mg.beginPath(); mg.arc(S / 2, S / 2, S / 2, 0, 7); mg.clip(); mg.drawImage(mapImg, 0, 0);
    if (o.run) { mg.fillStyle = '#ffd36b'; const q = o.R.at(o.run.r.S0 + (o.run.cps[o.run.cp] ?? 0)); mg.beginPath(); mg.arc(S / 2 + q.x * mapK, S / 2 + q.z * mapK, S * 0.03, 0, 7); mg.fill(); }
    for (const t of o.traffic) if (t.on) { const q = o.R.at(t.s); mg.fillStyle = 'rgba(255,255,255,.7)'; mg.fillRect(S / 2 + q.x * mapK - d, S / 2 + q.z * mapK - d, 2 * d, 2 * d); }
    const px = S / 2 + o.px * mapK, pz = S / 2 + o.pz * mapK; mg.translate(px, pz); mg.rotate(-o.psi + Math.PI); mg.fillStyle = '#ff7a1a'; mg.strokeStyle = '#fff'; mg.lineWidth = d; mg.beginPath(); mg.moveTo(0, -S * 0.05); mg.lineTo(S * 0.032, S * 0.035); mg.lineTo(-S * 0.032, S * 0.035); mg.closePath(); mg.fill(); mg.stroke(); mg.restore();
    // top-left info
    const tl = $('tl'), hh = Math.floor(o.time), mm = Math.floor((o.time - hh) * 60), clock = (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm, wx = { clear: 'Clear', rain: 'Rain', fog: 'Fog' }[o.weather];
    if (o.run) { const r2 = o.run; tl.innerHTML = `<div class="md">${r2.r.name}</div><div class="tm">${fmtT(r2.t)}</div><div class="sub2">Gate ${Math.min(r2.cp + 1, r2.cps.length)} / ${r2.cps.length} · Best ${fmtT(H.getSave().best[r2.k])}</div>`;
      const cd = $('cd'); if (r2.count > 0) { cd.textContent = Math.ceil(r2.count); cd.style.opacity = 1; cd.style.color = '#fff'; } else if (r2.count > -0.8) { cd.textContent = 'GO'; cd.style.color = '#6fe39a'; cd.style.opacity = 1 + r2.count; r2.count -= 0; } else cd.style.opacity = 0; }
    else { tl.innerHTML = `<div class="md">Free Roam</div><div class="sub2">${clock} · ${wx} · ${(o.odo / (mph ? 1609.34 : 1000)).toFixed(1)} ${mph ? 'mi' : 'km'} driven</div>`; $('cd').style.opacity = 0; }
    const dr = $('drift'); if (o.drift.t > 0.3) { dr.textContent = 'DRIFT ' + Math.round(o.drift.pts).toLocaleString(); dr.style.opacity = 1; } else dr.style.opacity = 0;
  };
  // ---------- rain drops on the lens (hood / bumper cams) ----------
  const drops = $('drops'), dg = drops.getContext('2d'), D = []; let wipeLast = 0;
  U.drops = (k, speed, dt) => {
    const Wd = drops.width, Hd = drops.height; if (!k && !D.length) { if (drops._c) { dg.clearRect(0, 0, Wd, Hd); drops._c = 0; } return; }
    drops._c = 1; dg.clearRect(0, 0, Wd, Hd);
    if (k > 0 && Math.random() < k * (0.6 + speed * 0.02)) D.push({ x: Math.random() * Wd, y: Math.random() * Hd * 0.9, r: (2 + Math.random() * 5) * (Wd / 900), a: 1, vy: 0 });
    const ph = U.wiperPhase, sweep = ph >= 0 && ph < 1 ? Math.sin(ph * Math.PI) : -1;
    for (let i = D.length - 1; i >= 0; i--) { const p = D[i]; p.vy += (speed * 0.02 + 0.2) * dt * 60 * 0.05; p.y += p.vy * dt * 20; p.x += (p.x - Wd / 2) * speed * 0.0004 * dt * 60;
      if (sweep >= 0) { const ang = Math.atan2(Hd - p.y, p.x - Wd * 0.5) / Math.PI, wa = 1 - sweep; if (Math.abs(ang - wa) < 0.06) p.a = 0; }
      if (!k) p.a -= dt * 0.5; if (p.a <= 0 || p.y > Hd) { D.splice(i, 1); continue; }
      const g = dg.createRadialGradient(p.x - p.r * 0.3, p.y - p.r * 0.3, 0, p.x, p.y, p.r); g.addColorStop(0, `rgba(255,255,255,${0.5 * p.a})`); g.addColorStop(0.6, `rgba(190,205,220,${0.18 * p.a})`); g.addColorStop(1, `rgba(40,50,60,${0.25 * p.a})`); dg.fillStyle = g; dg.beginPath(); dg.arc(p.x, p.y, p.r, 0, 7); dg.fill(); }
    if (D.length > 140) D.splice(0, D.length - 140);
  };
  // ---------- touch controls ----------
  const steer = $('steer'), knob = $('knob'); let sid = null, sx0 = 0;
  const setSteer = v => { H.input && H.input('steer', v); knob.style.transform = `translateX(${v * (steer.clientWidth / 2 - 44)}px)`; };
  steer.addEventListener('pointerdown', e => { sid = e.pointerId; sx0 = steer.getBoundingClientRect().left + steer.clientWidth / 2; steer.setPointerCapture(sid); setSteer(Math.max(-1, Math.min(1, (e.clientX - sx0) / (steer.clientWidth / 2 - 30)))); e.preventDefault(); });
  steer.addEventListener('pointermove', e => { if (e.pointerId !== sid) return; setSteer(Math.max(-1, Math.min(1, (e.clientX - sx0) / (steer.clientWidth / 2 - 30)))); });
  const endS = e => { if (e.pointerId !== sid) return; sid = null; setSteer(0); }; steer.addEventListener('pointerup', endS); steer.addEventListener('pointercancel', endS);
  for (const [id, k] of [['gas', 'gas'], ['brk', 'brake'], ['hbk', 'hb']]) { const el = $(id); const dn = e => { el.classList.add('dn'); H.input && H.input(k, 1); e.preventDefault(); }, up = () => { el.classList.remove('dn'); H.input && H.input(k, 0); };
    el.addEventListener('pointerdown', dn); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up); }
  document.querySelectorAll('[data-t]').forEach(b => { const t = b.dataset.t; if (t === 'horn') { b.addEventListener('pointerdown', () => H.horn(true)); b.addEventListener('pointerup', () => H.horn(false)); b.addEventListener('pointerleave', () => H.horn(false)); } else b.addEventListener('click', () => H[t] && H[t]()); });
  // ---------- photo mode ----------
  const ph = $('photo'); let phState = null, drag = null, pinch = null;
  U.photo = (onn, s) => {
    phState = onn ? s : null; ph.style.display = onn && !(s && s.hide) ? 'flex' : 'none'; $('hud').style.display = 'none'; $('pad').classList.remove('live'); $('kh').style.display = 'none';
    if (!onn) return; if (ph.dataset.b) { return; } ph.dataset.b = 1;
    ph.innerHTML = `<h4>Photo mode · drag to orbit · scroll / pinch to zoom</h4><label>Time of day<input type="range" id="pt" min="0" max="24" step="0.1"></label><label>Exposure<input type="range" id="pe" min="-1.5" max="1.5" step="0.05" value="0"></label>
      <button class="chip sel" id="pd">Depth of field</button><button class="chip" id="phd">Hide panel (H)</button><button class="chip sel" id="psn">Snap photo (Enter)</button><button class="chip" id="px">Exit (Esc)</button>`;
    $('pt').oninput = e => H.photoTime(+e.target.value); $('pe').oninput = e => H.photoExp(+e.target.value);
    $('pd').onclick = () => { const v = !$('pd').classList.contains('sel'); $('pd').classList.toggle('sel', v); H.photoDof(v); };
    $('phd').onclick = () => { if (phState) { phState.hide = true; ph.style.display = 'none'; U.toast('Tap or press H to show the panel'); } };
    $('psn').onclick = () => H.snap(); $('px').onclick = () => H.exitPhoto();
  };
  U.stage.addEventListener('pointerdown', e => { if (!phState) return; if (phState.hide) { phState.hide = false; ph.style.display = 'flex'; } drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
  addEventListener('pointermove', e => { if (!phState || !drag || e.pointerId !== drag.id) return; phState.yaw -= (e.clientX - drag.x) * 0.008; phState.pitch = Math.max(-0.05, Math.min(1.3, phState.pitch + (e.clientY - drag.y) * 0.006)); drag.x = e.clientX; drag.y = e.clientY; });
  addEventListener('pointerup', () => { drag = null; });
  addEventListener('wheel', e => { if (phState) phState.dist = Math.max(3.5, Math.min(30, phState.dist * (1 + Math.sign(e.deltaY) * 0.08))); }, { passive: true });
  U.stage.addEventListener('touchmove', e => { if (!phState || e.touches.length < 2) { pinch = null; return; } const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); if (pinch) phState.dist = Math.max(3.5, Math.min(30, phState.dist * pinch / d)); pinch = d; }, { passive: true });
  return U;
}
