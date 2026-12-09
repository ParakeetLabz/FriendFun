// Prism Party — an original party story RPG: explore Huehaven with Lumi, Rook and Fen, ACT kindly, SPARE, and bring the colors home.
import { game2d, rr, text, shade } from '../vr2d.js?v=1';
import { DESKTOP } from '../keys.js?v=1';
import { fxAudio } from '../fx.js?v=1';
import { TS, drawMember, drawNPC, drawEnemy, drawProp, drawSave, drawChest, drawPrism, portrait, speakerName, renderMap, THEMES, star, circ, musicUnlock, setMusic, musicTick, drawLumi, drawRook, drawFen } from './prismparty-art.js?v=1';
import { PARTY, ITEMS, ENEMIES, CHAPTERS, SAVE_KEY } from './prismparty-data.js?v=1';
import { createBattle, wrap, panel, cursorGem } from './prismparty-battle.js?v=1';

const CTRL = DESKTOP ? 'Arrows / WASD move \u00b7 Z or Enter talk & confirm \u00b7 X or Shift cancel \u00b7 C party menu' : 'D-pad moves \u00b7 A talks & confirms \u00b7 B cancels \u00b7 C opens the party menu';
const SOLID = '#~rT';
let G, S, mode = 'title', grid = null, ents = [], mapImg = null, mapK = 0, trail = [], D = null, menu = null, shop = null, card = null, fade = 0, startT = 0, tsel = 0, ending = null, over = null, camX = 0, camY = 0, Z = 1, walkPh = 0, moving = false, chSnap = null;
const held = new Set();
const battle = createBattle({ get S() { return S; }, get fx() { return G.fx; }, onEnd: r => battleEnd(r), music: n => setMusic(n), W: () => G.W, H: () => G.H, VH: () => VH(), top: 64 });
let padEl = null;
const VH = () => G.H - (padEl && getComputedStyle(padEl).display !== 'none' ? 196 : DESKTOP ? 46 : 0);

function newState() {
  const S = { ch: 0, party: ['lumi', 'rook'], hp: {}, max: {}, atk: {}, spark: 0, items: ['candy', 'candy'], gleam: 20, flags: {}, spared: 0, fought: 0, chDone: 0, bossOut: {}, x: 0, y: 0, dir: 'down', inv: 0 };
  for (const m in PARTY) { S.max[m] = PARTY[m].hp; S.hp[m] = PARTY[m].hp; S.atk[m] = PARTY[m].atk; }
  return S;
}
const score = () => S.spared * 100 + S.chDone * 500 + (S.endBonus || 0);
const upd = () => G.setScore(score());

// ---------- chapters ----------
function loadChapter(ch, pos) {
  const C = CHAPTERS[ch]; S.ch = ch; grid = C.map.map(r => r.split('')); ents = []; let ci = 0, start = null;
  for (let y = 0; y < grid.length; y++) for (let x = 0; x < grid[y].length; x++) {
    const c = grid[y][x]; if (!'PSEB$cGABCD123456789'.includes(c)) continue;
    const e = { x: x * TS + 16, y: y * TS + 26, tx: x, ty: y, key: c, ph: Math.random() * 6 };
    grid[y][x] = c === 'B' ? C.bossUnder : c === 'E' ? ',' : '.';
    if (c === 'P') { start = e; continue; }
    if (c === 'S') e.type = 'save';
    else if (c === 'E') e.type = 'exit';
    else if (c === 'G') e.type = 'prism';
    else if (c === 'B') { if (S.flags['boss' + ch]) continue; e.type = 'boss'; e.id = C.boss; }
    else if (c === 'c') { e.type = 'chest'; e.i = ci++; e.open = !!S.flags['c' + ch + '_' + e.i]; }
    else if (/[1-9]/.test(c)) { if (S.flags['e' + ch + '_' + c]) continue; e.type = 'enemy'; e.group = C.groups[c]; e.hx = e.x; e.hy = e.y; if (!e.group) continue; }
    else { const n = C.npcs[c]; if (!n) continue; if (n.join && S.party.includes(n.join)) continue; e.type = 'npc'; e.npc = n; }
    ents.push(e);
  }
  const p = pos || start; S.x = p.x; S.y = p.y; trail = []; for (let i = 0; i < 60; i++) trail.push({ x: S.x, y: S.y, dir: 'down' });
  mapImg = null; setMusic(C.music);
}
function ensureMap() { const k = Math.min(2, Z * Math.min(2, devicePixelRatio || 1)); if (!mapImg || mapK !== k) { mapK = k; mapImg = renderMap(grid.map(r => r.join('')), CHAPTERS[S.ch].theme, k); } }
const tileAt = (px, py) => { const x = Math.floor(px / TS), y = Math.floor(py / TS); return (grid[y] || [])[x] || '#'; };
const solidEnt = e => ['save', 'npc', 'boss', 'chest', 'prism'].includes(e.type);
function blocked(px, py) {
  for (const [ox, oy] of [[-7, -5], [7, -5], [-7, 3], [7, 3]]) if (SOLID.includes(tileAt(px + ox, py + oy))) return true;
  for (const e of ents) if (solidEnt(e) && Math.abs(e.x - px) < 18 && Math.abs(e.y - py) < 14) return true;
  return false;
}
function snapshot() { return JSON.stringify(S); }
function enterChapter(ch) {
  if (ch > 0) for (const m in PARTY) { S.max[m] += 15; S.hp[m] = S.max[m]; S.atk[m] += 3; }
  loadChapter(ch); chSnap = snapshot();
  card = { t: 0, ch }; mode = 'card'; fade = 1;
}

// ---------- dialogue ----------
function talk(lines, done, choice) {
  D = { lines: lines.map(l => { const q = l.split('|'); const [sp, ex, t] = q.length < 3 ? [q[0], 'neutral', q[1] || ''] : [q[0], q[1], q.slice(2).join('|')]; return { sp, ex, t: t.replace('{CTRL}', CTRL) }; }), i: 0, typed: 0, done, choice, csel: 0, blip: 0 };
  mode = 'talk';
}
function talkInput(k) {
  const L = D.lines[D.i];
  if (D.choosing) { if (k === 'up' || k === 'down' || k === 'left' || k === 'right') { D.csel = 1 - D.csel; G.fx.sfx('step'); } else if (k === 'ok' || k === 'cancel') { const c = k === 'cancel' ? 1 : D.csel; const fn = D.choice.cb; D = null; mode = 'walk'; G.fx.sfx('select'); fn(c); } return; }
  if (k !== 'ok' && k !== 'cancel') return;
  if (D.typed < L.t.length) { D.typed = L.t.length; return; }
  if (D.i < D.lines.length - 1) { D.i++; D.typed = 0; G.fx.sfx('tap'); return; }
  if (D.choice) { D.choosing = 1; D.csel = 0; return; }
  const fn = D.done; D = null; mode = 'walk'; if (fn) fn();
}

// ---------- interactions ----------
function interact() {
  const dx = { left: -1, right: 1 }[S.dir] || 0, dy = { up: -1, down: 1 }[S.dir] || 0, fx = S.x + dx * 22, fy = S.y + dy * 22;
  let best = null, bd = 1e9; for (const e of ents) { if (!solidEnt(e)) continue; const d = Math.hypot(e.x - fx, e.y - fy); if (d < 26 && d < bd) { bd = d; best = e; } }
  if (!best) for (const e of ents) { if (!solidEnt(e)) continue; const d = Math.hypot(e.x - S.x, e.y - S.y); if (d < 32 && d < bd) { bd = d; best = e; } }
  if (!best) return; G.fx.sfx('tap');
  const C = CHAPTERS[S.ch];
  if (best.type === 'npc') { const n = best.npc, seen = S.flags['t' + S.ch + best.key];
    if (n.shop) return talk(n.lines, () => { shop = { sel: 0, list: C.shop }; mode = 'shop'; });
    if (n.join) return talk(n.lines, () => { S.party.push(n.join); S.hp[n.join] = S.max[n.join]; ents.splice(ents.indexOf(best), 1); G.fx.sfx('power'); G.fx.burst((best.x - camX) * Z, (best.y - camY - 20) * Z + G.top + 26, ['#c9a7ff', '#ffb3d9', '#fff'], 24); G.fx.toast('Fen joined the party!'); for (const t of trail) { t.x = S.x; t.y = S.y; } });
    S.flags['t' + S.ch + best.key] = 1; return talk(seen && n.again ? n.again : n.lines); }
  if (best.type === 'save') { for (const m of S.party) S.hp[m] = S.max[m]; G.fx.sfx('power'); G.fx.burst((best.x - camX) * Z, (best.y - camY - 20) * Z + G.top + 26, ['#fff3a6', '#ff8ad0', '#7fe8ff'], 22);
    return talk(['|The save prism hums warmly. Everyone\u2019s HP is restored!', '|Save your journey?'], null, { cb: c => { if (c === 0) { save(); G.fx.toast('Saved!'); G.fx.sfx('coin'); } } }); }
  if (best.type === 'chest') { if (best.open) return talk(['|The chest is empty.']); const r = C.chests[best.i] || { gleam: 10 }; best.open = true; S.flags['c' + S.ch + '_' + best.i] = 1; G.fx.sfx('coin');
    if (r.item && S.items.length < 12) { S.items.push(r.item); return talk([`|You found a ${ITEMS[r.item].n}! (${ITEMS[r.item].d})`]); } S.gleam += r.gleam || 15; return talk([`|You found ${r.gleam || 15} Gleam!`]); }
  if (best.type === 'prism') return talk([S.flags.lit ? '|The Great Prism blazes with every color.' : '|The Great Prism. Its light has gone grey and quiet.']);
  if (best.type === 'boss') return bossFlow(best);
}
function bossFlow(e) {
  const C = CHAPTERS[S.ch];
  if (C.needFen && !S.party.includes('fen')) { S.y -= 18; return talk(C.noFen); }
  talk(C.bossPre, () => startBattle([e.id], { boss: e }));
}
function startBattle(ids, o = {}) {
  S.spark = 0; G.fx.sfx('boom'); G.fx.flash('#fff', 0.5); G.fx.shake(0.6); fade = 0.8; held.clear();
  battle.start(ids, o); mode = 'battle'; S._bo = o;
}
function battleEnd(r) {
  const o = S._bo || {}; fade = 0.8;
  if (r.lost) { mode = 'gameover'; over = { sel: 0 }; setMusic('peak'); return; }
  for (const m of S.party) if (S.hp[m] <= 0) S.hp[m] = Math.ceil(S.max[m] * 0.25);
  S.spared += r.spared.length; S.fought += r.fought.length; S.gleam += r.gleam; S.inv = 1.5; upd();
  setMusic(CHAPTERS[S.ch].music); mode = 'walk';
  if (o.ent) { S.flags['e' + S.ch + '_' + o.ent.key] = 1; ents.splice(ents.indexOf(o.ent), 1); }
  if (o.boss) { const C = CHAPTERS[S.ch], how = r.spared.length ? 'spare' : 'fight'; S.flags['boss' + S.ch] = 1; S.bossOut[S.ch] = how; S.chDone++; upd(); ents.splice(ents.indexOf(o.boss), 1);
    if (C.boss === 'hush') { if (how === 'spare') S.flags.lit = 1; return talk(how === 'spare' ? C.bossSpare : C.bossFight, () => finishGame(how)); }
    talk(how === 'spare' ? C.bossSpare : C.bossFight); }
}
function finishGame(how) {
  S.endBonus = how === 'spare' ? 1000 : 300; upd(); mode = 'ending'; ending = { t: 0, how }; setMusic('win'); G.fx.sfx('win'); G.fx.flash('#fff', 0.6);
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { }
}
function endNow() { const how = ending.how; G.over(score(), how === 'spare' ? `Victory! Prism Ending \u2014 the Hush found its color (${S.spared} spared)` : `Victory! Silver Ending \u2014 the colors came home (${S.spared} spared)`); }
function save() { const d = JSON.parse(snapshot()); delete d._bo; try { localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, S: d, at: Date.now() })); } catch (e) { } }
function loadSave() { try { const d = JSON.parse(localStorage.getItem(SAVE_KEY)); if (d && d.v === 1 && d.S) return d; } catch (e) { } return null; }
function continueGame() { const d = loadSave(); if (!d) return newGame(); S = Object.assign(newState(), d.S); loadChapter(S.ch, { x: S.x, y: S.y }); chSnap = snapshot(); mode = 'walk'; fade = 1; upd(); G.fx.toast('Welcome back!'); }
function newGame() { S = newState(); upd(); enterChapter(0); }

// ---------- menus ----------
function menuInput(k) {
  const n = S.items.length;
  if (menu.tgt >= 0) { if (k === 'up' || k === 'left') menu.tgt = (menu.tgt + S.party.length - 1) % S.party.length; else if (k === 'down' || k === 'right') menu.tgt = (menu.tgt + 1) % S.party.length; else if (k === 'cancel') menu.tgt = -1; else if (k === 'ok') useItem(menu.sel, S.party[menu.tgt]); return; }
  if (k === 'cancel' || k === 'menu') { mode = 'walk'; menu = null; G.fx.sfx('tap'); return; }
  if (!n) return; if (k === 'up') menu.sel = (menu.sel + n - 1) % n; else if (k === 'down') menu.sel = (menu.sel + 1) % n;
  else if (k === 'ok') { const it = ITEMS[S.items[menu.sel]]; if (it.all) useItem(menu.sel); else menu.tgt = 0; }
  if (k === 'up' || k === 'down') G.fx.sfx('step');
}
function useItem(i, who) { const it = ITEMS[S.items[i]]; const targets = it.all ? S.party : [who]; let tot = 0; for (const m of targets) { const h = Math.min(S.max[m] - S.hp[m], it.heal); S.hp[m] += h; tot += h; } S.items.splice(i, 1); menu.sel = Math.max(0, Math.min(menu.sel, S.items.length - 1)); menu.tgt = -1; G.fx.sfx('coin'); G.fx.toast(`${it.n}: +${tot} HP`); }
function shopInput(k) {
  const L = shop.list.length + 1;
  if (k === 'up') shop.sel = (shop.sel + L - 1) % L; else if (k === 'down') shop.sel = (shop.sel + 1) % L;
  else if (k === 'cancel' || (k === 'ok' && shop.sel === L - 1)) { shop = null; talk(['marble|happy|Roll safe, friends!']); return; }
  else if (k === 'ok') { const id = shop.list[shop.sel], it = ITEMS[id]; if (S.gleam < it.price) { G.fx.sfx('hurt'); G.fx.toast('Not enough Gleam'); } else if (S.items.length >= 12) { G.fx.toast('Bag is full (12)'); } else { S.gleam -= it.price; S.items.push(id); G.fx.sfx('coin'); G.fx.toast('Bought ' + it.n); } }
  if (k === 'up' || k === 'down') G.fx.sfx('step');
}

// ---------- input ----------
const KM = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', KeyZ: 'ok', Enter: 'ok', Space: 'ok', NumpadEnter: 'ok', KeyX: 'cancel', ShiftLeft: 'cancel', ShiftRight: 'cancel', Backspace: 'cancel', KeyC: 'menu' };
const DIRS = ['up', 'down', 'left', 'right'];
function press(k) {
  if (!G || G.state !== 'play' || performance.now() - startT < 280) return;
  musicUnlock();
  if (mode === 'title') { const opts = titleOpts(); if (k === 'up' || k === 'down') { tsel = (tsel + 1) % opts.length; G.fx.sfx('step'); } else if (k === 'ok') { G.fx.sfx('select'); opts[tsel] === 'Continue' ? continueGame() : newGame(); } return; }
  if (mode === 'card') { if (k === 'ok' && card.t > 0.6) card.t = 99; return; }
  if (mode === 'talk') return talkInput(k);
  if (mode === 'battle') return battle.input(k === 'menu' ? 'none' : k);
  if (mode === 'menu') return menuInput(k);
  if (mode === 'shop') return shopInput(k);
  if (mode === 'gameover') { const o = gameoverOpts(); if (DIRS.includes(k)) { over.sel = (over.sel + 1) % o.length; G.fx.sfx('step'); } else if (k === 'ok') { G.fx.sfx('select'); if (o[over.sel] === 'Continue from save') continueGame(); else { S = Object.assign(newState(), JSON.parse(chSnap)); loadChapter(S.ch); mode = 'walk'; fade = 1; upd(); } } return; }
  if (mode === 'ending') { if (k === 'ok' && ending.t > 2) endNow(); return; }
  if (mode === 'walk') { if (k === 'ok') interact(); else if (k === 'menu') { menu = { sel: 0, tgt: -1 }; mode = 'menu'; G.fx.sfx('select'); } }
}
const titleOpts = () => loadSave() ? ['Continue', 'New Game'] : ['New Game'];
const gameoverOpts = () => loadSave() ? ['Continue from save', 'Retry chapter'] : ['Retry chapter'];
function buildPad() {
  const st = document.createElement('style');
  st.textContent = `#pp-pad{position:fixed;left:0;right:0;bottom:calc(14px + env(safe-area-inset-bottom));z-index:6;display:flex;justify-content:space-between;align-items:flex-end;padding:0 14px;pointer-events:none}
#pp-pad .dp{display:grid;grid-template-columns:repeat(3,54px);grid-template-rows:repeat(3,54px);gap:4px;pointer-events:auto}
#pp-pad button{border:1px solid #4a3f8a;border-radius:14px;background:rgba(28,20,64,.82);color:#eef;font:900 20px system-ui,sans-serif;touch-action:none;padding:0}
#pp-pad button.down{background:#3fd4ff;color:#081830}
#pp-pad .ab{display:grid;grid-template-columns:62px 62px;grid-template-rows:62px 62px;gap:10px;pointer-events:auto}
#pp-pad .ab button{border-radius:50%}#pp-pad .a{background:rgba(255,122,26,.9);color:#2a0a00;grid-column:2;grid-row:1}#pp-pad .b{grid-column:1;grid-row:2;background:rgba(176,92,255,.85)}#pp-pad .c{grid-column:2;grid-row:2;font-size:16px!important;background:rgba(63,212,255,.8);color:#04202a}
@media (hover:hover) and (pointer:fine){#pp-pad{display:none!important}}`;
  document.head.appendChild(st);
  const pad = document.createElement('div'); pad.id = 'pp-pad';
  pad.innerHTML = `<div class="dp"><span></span><button data-k="up">\u25b2</button><span></span><button data-k="left">\u25c0</button><span></span><button data-k="right">\u25b6</button><span></span><button data-k="down">\u25bc</button><span></span></div><div class="ab"><button class="a" data-k="ok">A</button><button class="b" data-k="cancel">B</button><button class="c" data-k="menu">C</button></div>`;
  document.body.appendChild(pad); padEl = pad;
  pad.querySelectorAll('button').forEach(b => { const k = b.dataset.k;
    const dn = e => { e.preventDefault(); musicUnlock(); b.classList.add('down'); held.add(k); press(k); if (DIRS.includes(k)) { clearInterval(b._r); b._r = setInterval(() => { if (mode !== 'walk' && mode !== 'battle') press(k); }, 220); } };
    const up = e => { e.preventDefault(); b.classList.remove('down'); held.delete(k); clearInterval(b._r); };
    b.addEventListener('pointerdown', dn); b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up); });
}

// ---------- update ----------
function walkUpdate(dt, t) {
  S.inv = Math.max(0, S.inv - dt);
  let dx = 0, dy = 0; if (held.has('left')) dx--; if (held.has('right')) dx++; if (held.has('up')) dy--; if (held.has('down')) dy++;
  moving = !!(dx || dy);
  if (moving) { if (dx && dy) { dx *= 0.7071; dy *= 0.7071; } const sp = 125 * dt;
    S.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
    const ox = S.x, oy = S.y; if (!blocked(S.x + dx * sp, S.y)) S.x += dx * sp; if (!blocked(S.x, S.y + dy * sp)) S.y += dy * sp;
    if (S.x !== ox || S.y !== oy) { walkPh += dt * 11; const l = trail[trail.length - 1]; if (Math.hypot(l.x - S.x, l.y - S.y) > 2) { trail.push({ x: S.x, y: S.y, dir: S.dir }); if (trail.length > 80) trail.shift(); } if (Math.floor(walkPh / Math.PI) !== Math.floor((walkPh - dt * 11) / Math.PI)) fxAudio.tone(180, 140, 0.03, 'triangle', 0.04); }
  }
  for (const e of ents) {
    if (e.type === 'enemy') { e.x = e.hx + Math.sin(t * 0.9 + e.ph) * 12; e.y = e.hy + Math.cos(t * 0.7 + e.ph) * 6; if (S.inv <= 0 && Math.hypot(e.x - S.x, e.y - S.y) < 22) { startBattle(e.group, { ent: e }); return; } }
    if (e.type === 'boss' && Math.hypot(e.x - S.x, e.y - S.y) < 30 && S.inv <= 0 && moving) { S.inv = 0.6; bossFlow(e); return; }
    if (e.type === 'exit' && Math.abs(e.x - S.x) < 14 && Math.abs(e.y - S.y) < 16) { const C = CHAPTERS[S.ch]; talk(C.outro.length ? C.outro : ['|...'], () => enterChapter(S.ch + 1)); return; }
  }
}

// ---------- drawing ----------
function drawWorld(ctx, t) {
  ensureMap(); const C = CHAPTERS[S.ch], th = THEMES[C.theme], vh = VH();
  const sky = ctx.createLinearGradient(0, 0, 0, G.H); sky.addColorStop(0, th.sky[0]); sky.addColorStop(1, th.sky[1]); ctx.fillStyle = sky; ctx.fillRect(0, 0, G.W, G.H);
  const oy = G.top + 26, mw = grid[0].length * TS, mh = grid.length * TS, vw = G.W / Z, vhh = (vh - oy) / Z;
  const tx = mw <= vw ? (mw - vw) / 2 : Math.max(0, Math.min(mw - vw, S.x - vw / 2)), ty = mh <= vhh ? (mh - vhh) / 2 : Math.max(0, Math.min(mh - vhh, S.y - vhh / 2));
  camX += (tx - camX) * Math.min(1, 0.2 * 60 * 0.016 * 3); camY += (ty - camY) * Math.min(1, 0.6); if (Math.abs(tx - camX) > 200) camX = tx; if (Math.abs(ty - camY) > 200) camY = ty;
  ctx.save(); ctx.translate(0, oy); ctx.scale(Z, Z); ctx.translate(-camX, -camY);
  ctx.drawImage(mapImg, 0, 0, mapImg.width, mapImg.height, 0, 0, mw, mh);
  const x0 = Math.max(0, Math.floor(camX / TS) - 1), x1 = Math.min(grid[0].length, Math.ceil((camX + vw) / TS) + 1), y0 = Math.max(0, Math.floor(camY / TS) - 1), y1 = Math.min(grid.length, Math.ceil((camY + vhh) / TS) + 2);
  // animated water
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const c = grid[y][x]; if (c === '~') { const p = (t * 0.6 + x * 0.37 + y * 0.21) % 1; ctx.beginPath(); ctx.moveTo(x * TS + 4 + p * 14, y * TS + 12 + (x % 2) * 8); ctx.lineTo(x * TS + 12 + p * 14, y * TS + 12 + (x % 2) * 8); ctx.stroke(); } else if (c === 'f' && C.theme === 1) drawProp(ctx, 'f', x * TS, y * TS, C.theme, t, x, y); }
  // sorted drawables
  const L = [];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const c = grid[y][x]; if (c === 'T' || c === 'r') L.push({ y: y * TS + 28, f: () => drawProp(ctx, c, x * TS, y * TS, C.theme, t, x, y) }); }
  for (const e of ents) {
    if (e.x < camX - 60 || e.x > camX + vw + 60 || e.y < camY - 80 || e.y > camY + vhh + 80) continue;
    if (e.type === 'save') L.push({ y: e.y, f: () => drawSave(ctx, e.x, e.y, t) });
    else if (e.type === 'chest') L.push({ y: e.y, f: () => drawChest(ctx, e.x, e.y, e.open) });
    else if (e.type === 'prism') L.push({ y: e.y, f: () => drawPrism(ctx, e.x, e.y, 1, t, S.flags.lit) });
    else if (e.type === 'npc') L.push({ y: e.y, f: () => { drawNPC(ctx, e.npc.kind, e.x, e.y, 1, t + e.ph, 'neutral'); if (Math.hypot(e.x - S.x, e.y - S.y) < 44) bubble(ctx, e.x, e.y - 44, t); } });
    else if (e.type === 'enemy') L.push({ y: e.y, f: () => { drawEnemy(ctx, e.group[0], e.x, e.y, 0.45, t + e.ph, {}); if (e.group.length > 1) { ctx.fillStyle = '#ff4f9a'; rr(ctx, e.x + 8, e.y - 36, 18, 13, 6); ctx.fill(); text(ctx, 'x' + e.group.length, e.x + 17, e.y - 29, 9, '#fff'); } } });
    else if (e.type === 'boss') L.push({ y: e.y, f: () => drawEnemy(ctx, e.id, e.x, e.y, e.id === 'hush' ? 0.32 : e.id === 'marquee' ? 0.42 : 0.55, t, {}) });
    else if (e.type === 'exit') L.push({ y: e.y - 30, f: () => { ctx.save(); ctx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 4); const g = ctx.createLinearGradient(e.x - 16, 0, e.x + 16, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,200,.9)'); ctx.fillStyle = g; ctx.fillRect(e.x - 16, e.y - 30, 32, 34); ctx.restore(); } });
  }
  S.party.forEach((m, i) => { const p = i === 0 ? { x: S.x, y: S.y, dir: S.dir } : trail[Math.max(0, trail.length - 1 - i * 11)];
    L.push({ y: p.y - i * 0.01, f: () => drawMember(ctx, m, p.x, p.y, 1, { t: t + i * 0.7, dir: p.dir, walk: moving ? walkPh - i * 0.9 : 0, ex: m === 'rook' ? 'grin' : m === 'fen' ? 'shy' : 'neutral' }) }); });
  L.sort((a, b) => a.y - b.y); for (const d of L) d.f();
  ctx.restore();
  // ch3 color returning overlay + snow; ch2 fireflies; ch1 petals
  if (C.theme === 2) { const prog = Math.min(1, ents.filter(e => e.type === 'enemy').length ? (6 - ents.filter(e => e.type === 'enemy').length) / 6 : 1) * (S.flags.lit ? 2 : 1); ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = Math.min(0.8, prog * 0.4); const g = ctx.createLinearGradient(0, 0, G.W, G.H); g.addColorStop(0, '#ff6f9c'); g.addColorStop(0.5, '#ffd23f'); g.addColorStop(1, '#3fd4ff'); ctx.fillStyle = g; ctx.fillRect(0, 0, G.W, G.H); ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,.8)'; for (let i = 0; i < 40; i++) { const x = (i * 97 + t * 20 + Math.sin(t + i) * 20) % G.W, y = (i * 53 + t * 40 * (1 + i % 3) / 2) % G.H; ctx.fillRect(x, y, 2, 2); } }
  else if (C.theme === 1) { for (let i = 0; i < 18; i++) { const x = (i * 131 + Math.sin(t * 0.5 + i) * 40 + G.W) % G.W, y = (i * 71 + Math.cos(t * 0.4 + i) * 30 + G.H) % vh; ctx.save(); ctx.globalAlpha = 0.4 + 0.4 * Math.sin(t * 3 + i); circ(ctx, x, y, 2, ['#ffd23f', '#ff4f9a', '#3dfcff'][i % 3]); ctx.restore(); } }
  else { for (let i = 0; i < 12; i++) { const x = (i * 151 + t * 25) % (G.W + 40) - 20, y = (i * 89 + t * 18 + Math.sin(t + i) * 20) % vh; ctx.save(); ctx.globalAlpha = 0.6; ctx.translate(x, y); ctx.rotate(t + i); ctx.fillStyle = ['#ff9ac0', '#fff', '#ffd23f'][i % 3]; ctx.beginPath(); ctx.ellipse(0, 0, 3, 1.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); } }
  // hud pill
  const s = `Ch ${S.ch + 1} \u00b7 ${C.name}   \u2726 ${S.gleam}`; ctx.font = '800 12px system-ui,sans-serif'; const w = ctx.measureText(s).width + 24;
  ctx.fillStyle = 'rgba(16,10,40,.72)'; rr(ctx, 10, G.top + 4, w, 24, 12); ctx.fill(); text(ctx, s, 22, G.top + 16, 12, '#fff', 'left', 800);
  if (mode === 'walk' && DESKTOP) text(ctx, '[C] party', G.W - 14, G.top + 16, 11, 'rgba(255,255,255,.75)', 'right', 800);
}
function bubble(ctx, x, y, t) { ctx.save(); ctx.translate(x, y + Math.sin(t * 4) * 2); ctx.fillStyle = '#fff'; rr(ctx, -10, -9, 20, 15, 6); ctx.fill(); ctx.beginPath(); ctx.moveTo(-3, 6); ctx.lineTo(0, 10); ctx.lineTo(3, 6); ctx.fill(); text(ctx, DESKTOP ? 'Z' : 'A', 0, -1.5, 10, '#3a2a8a', 'center', 900); ctx.restore(); }
function drawTalk(ctx, t) {
  const L = D.lines[D.i], vh = VH(), w = Math.min(G.W - 20, 720), h = Math.min(150, Math.max(124, vh * 0.24)), x = (G.W - w) / 2, y = vh - h - 10;
  if (D.typed < L.t.length) { D.typed = Math.min(L.t.length, D.typed + 1.4); if ((D.blip = (D.blip + 1) % 3) === 0 && L.t[Math.floor(D.typed)] !== ' ') fxAudio.tone(L.sp === 'rook' ? 330 : L.sp === 'fen' ? 880 : L.sp ? 620 : 480, 500, 0.03, 'square', 0.04); }
  const col = L.sp ? (PARTY[L.sp] ? PARTY[L.sp].col : '#ffd27a') : '#8a7cff';
  panel(ctx, x, y, w, h, col);
  const ps = L.sp ? Math.min(h - 24, 104) : 0;
  if (L.sp) { portrait(ctx, L.sp, x + 12, y + 12, ps, L.ex, t); const nm = speakerName(L.sp) || (CHAPTERS[S.ch].npcs[Object.keys(CHAPTERS[S.ch].npcs).find(k => CHAPTERS[S.ch].npcs[k].kind === L.sp)] || {}).name || ''; if (nm) { ctx.font = '900 13px system-ui'; const nw = ctx.measureText(nm).width + 18; ctx.fillStyle = col; rr(ctx, x + 12, y - 12, nw, 22, 10); ctx.fill(); text(ctx, nm, x + 21, y - 1, 13, '#140c30', 'left', 900); } }
  const tx = x + 22 + ps, tw = w - (tx - x) - 18, fs = G.W < 420 ? 14 : 16;
  const lines = wrap(ctx, L.t.slice(0, Math.floor(D.typed)), tw, fs); lines.slice(0, 5).forEach((s, i) => text(ctx, s, tx, y + 24 + i * fs * 1.38, fs, L.sp ? '#fff' : '#e6deff', 'left', 700));
  if (D.choosing) { ['Yes', 'No'].forEach((o, i) => { const bx = tx + i * 90, by = y + h - 26; if (D.csel === i) cursorGem(ctx, bx, by, t); text(ctx, o, bx + 14, by, 15, D.csel === i ? '#ffe066' : '#fff', 'left', 900); }); }
  else if (D.typed >= L.t.length) cursorGem(ctx, x + w - 20, y + h - 18, t);
}
function drawMenu(ctx, t) {
  const vh = VH(), w = Math.min(G.W - 20, 640), h = Math.min(vh - G.top - 20, 420), x = (G.W - w) / 2, y = G.top + 10;
  ctx.fillStyle = 'rgba(8,4,24,.55)'; ctx.fillRect(0, 0, G.W, G.H); panel(ctx, x, y, w, h, '#3fd4ff');
  text(ctx, 'PARTY', x + 18, y + 22, 16, '#9cf0ff', 'left', 900); text(ctx, `\u2726 ${S.gleam} Gleam \u00b7 spared ${S.spared} \u00b7 fought ${S.fought}`, x + w - 16, y + 22, 11, '#ffd27a', 'right', 800);
  const cw = (w - 28) / S.party.length;
  S.party.forEach((m, i) => { const cx = x + 14 + i * cw, cy = y + 40, P = PARTY[m], on = menu.tgt === i; ctx.fillStyle = on ? shade(P.col, 0.4) : 'rgba(255,255,255,.05)'; rr(ctx, cx, cy, cw - 8, 110, 10); ctx.fill(); ctx.strokeStyle = P.col; ctx.lineWidth = on ? 3 : 1; ctx.stroke();
    drawMember(ctx, m, cx + (cw - 8) / 2, cy + 66, 1.3, { t: t + i, ex: 'happy' }); text(ctx, P.name, cx + (cw - 8) / 2, cy + 80, 13, '#fff', 'center', 900);
    text(ctx, `HP ${S.hp[m]}/${S.max[m]}  ATK ${S.atk[m]}`, cx + (cw - 8) / 2, cy + 97, 10, '#cfe8ff', 'center', 800); if (on) cursorGem(ctx, cx + 6, cy + 14, t); });
  text(ctx, 'ITEMS', x + 18, y + 170, 14, '#9cf0ff', 'left', 900);
  if (!S.items.length) text(ctx, 'Your bag is empty.', x + 18, y + 194, 13, '#a89cff', 'left', 700);
  const vis = Math.max(2, Math.floor((h - 200) / 22)), off = Math.max(0, Math.min(menu.sel - vis + 1, S.items.length - vis));
  S.items.slice(off, off + vis).forEach((id, k) => { const i = k + off, yy = y + 194 + k * 22, on = i === menu.sel && menu.tgt < 0; if (on) cursorGem(ctx, x + 22, yy, t); text(ctx, ITEMS[id].n, x + 36, yy, 13, on ? '#ffe066' : '#fff', 'left', on ? 900 : 700); text(ctx, ITEMS[id].d, x + w - 18, yy, 11, '#a89cff', 'right', 700); });
  text(ctx, menu.tgt >= 0 ? 'Use on who? (Z/A pick \u00b7 X/B back)' : (DESKTOP ? '[Z] use item \u00b7 [X]/[C] close' : 'A use item \u00b7 B/C close'), x + w / 2, y + h - 14, 11, '#a89cff', 'center', 800);
}
function drawShop(ctx, t) {
  const vh = VH(), w = Math.min(G.W - 20, 520), x = (G.W - w) / 2, n = shop.list.length + 1, h = 74 + n * 30, y = Math.max(G.top + 10, (vh - h) / 2);
  ctx.fillStyle = 'rgba(8,4,24,.5)'; ctx.fillRect(0, 0, G.W, G.H); panel(ctx, x, y, w, h, '#7fe8ff');
  drawNPC(ctx, 'marble', x + w - 40, y + 50, 1.3, t, 'happy');
  text(ctx, "Marble's Rolling Shop", x + 18, y + 22, 16, '#7fe8ff', 'left', 900); text(ctx, `\u2726 ${S.gleam} Gleam \u00b7 bag ${S.items.length}/12`, x + 18, y + 44, 12, '#ffd27a', 'left', 800);
  [...shop.list, 'leave'].forEach((id, i) => { const yy = y + 72 + i * 30, on = shop.sel === i; if (on) { ctx.fillStyle = 'rgba(255,255,255,.07)'; rr(ctx, x + 10, yy - 13, w - 90, 26, 8); ctx.fill(); cursorGem(ctx, x + 22, yy, t); }
    if (id === 'leave') { text(ctx, 'Leave', x + 36, yy, 14, on ? '#ffe066' : '#fff', 'left', 900); return; }
    const it = ITEMS[id]; text(ctx, it.n, x + 36, yy, 14, on ? '#ffe066' : '#fff', 'left', 900); text(ctx, it.price + ' \u2726', x + w - 94, yy, 13, S.gleam >= it.price ? '#ffd27a' : '#7a6a88', 'right', 900);
    if (on) text(ctx, it.d, x + 36, y + h - 14, 11, '#a89cff', 'left', 700); });
}
function drawTitle(ctx, t) {
  const W = G.W, H = G.H, g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#2a1a6a'); g.addColorStop(0.5, '#6a2a8a'); g.addColorStop(1, '#ff7aa8'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save(); for (let i = 0; i < 7; i++) { ctx.globalAlpha = 0.12; ctx.fillStyle = ['#ff4f6e', '#ffd23f', '#5fd068', '#3fd4ff', '#b05cff', '#ff8ad0', '#fff'][i]; ctx.beginPath(); ctx.moveTo(W / 2, H * 0.3); ctx.lineTo(W * (i / 7) - 100 + Math.sin(t * 0.5 + i) * 30, H); ctx.lineTo(W * ((i + 1) / 7) - 100 + Math.sin(t * 0.5 + i) * 30, H); ctx.fill(); } ctx.restore();
  for (let i = 0; i < 30; i++) { ctx.save(); ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 2 + i); star(ctx, (i * 97) % W, (i * 61) % (H * 0.6), 2.5, 1, '#fff'); ctx.restore(); }
  const vh = VH(), cy = G.top + Math.max(40, (vh - G.top) * 0.16), fs = Math.min(56, W / 7.5);
  drawPrism(ctx, W / 2, cy + 20, 0.9, t, true);
  ctx.save(); ctx.shadowColor = '#000a'; ctx.shadowBlur = 12; const tg = ctx.createLinearGradient(W / 2 - 160, 0, W / 2 + 160, 0); ['#ff6f9c', '#ffd23f', '#7bd66a', '#3fd4ff', '#c9a7ff'].forEach((c, i) => tg.addColorStop(i / 4, c));
  ctx.font = `900 ${fs}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = tg; ctx.fillText('PRISM PARTY', W / 2, cy + 60); ctx.restore();
  text(ctx, 'A colorful story RPG \u00b7 3 chapters', W / 2, cy + 60 + fs * 0.75, 14, '#fff', 'center', 700);
  const py = cy + 60 + fs * 0.75 + 110; drawLumi(ctx, W / 2 - 70, py + Math.abs(Math.sin(t * 3)) * -6, 2, { t, ex: 'happy' }); drawRook(ctx, W / 2 + 10, py + Math.abs(Math.sin(t * 3 + 1)) * -6, 1.8, { t, ex: 'grin' }); drawFen(ctx, W / 2 + 80, py, 1.9, { t, ex: 'happy' });
  const opts = titleOpts(), sv = loadSave(); tsel = Math.min(tsel, opts.length - 1);
  opts.forEach((o, i) => { const y = py + 46 + i * 44, on = tsel === i; ctx.fillStyle = on ? 'rgba(255,255,255,.2)' : 'rgba(16,10,40,.55)'; rr(ctx, W / 2 - 110, y - 18, 220, 36, 18); ctx.fill(); if (on) { ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 2.5; ctx.stroke(); cursorGem(ctx, W / 2 - 92, y, t); } text(ctx, o, W / 2, y, 17, on ? '#ffe066' : '#fff', 'center', 900); });
  if (sv) text(ctx, `Save: Chapter ${sv.S.ch + 1} \u00b7 ${sv.S.spared} spared`, W / 2, py + 46 + opts.length * 44, 12, '#fff', 'center', 700);
  text(ctx, DESKTOP ? '[\u2191\u2193] choose \u00b7 [Z]/[Enter] start' : 'D-pad choose \u00b7 A start', W / 2, Math.min(vh - 16, py + 46 + opts.length * 44 + 24), 12, 'rgba(255,255,255,.8)', 'center', 700);
}
function drawCard(ctx, t) {
  const a = Math.min(1, card.t * 2, Math.max(0, (3 - card.t) * 2)); ctx.fillStyle = '#0b0820'; ctx.fillRect(0, 0, G.W, G.H); ctx.save(); ctx.globalAlpha = a;
  const C = CHAPTERS[card.ch], th = THEMES[C.theme]; text(ctx, 'CHAPTER ' + (card.ch + 1), G.W / 2, VH() / 2 - 26, 18, th.deco[1] === '#ffd23f' ? '#ffd23f' : '#9cf0ff', 'center', 900); text(ctx, C.name, G.W / 2, VH() / 2 + 10, Math.min(40, G.W / 10), '#fff', 'center', 900);
  for (let i = 0; i < 5; i++) star(ctx, G.W / 2 - 80 + i * 40, VH() / 2 + 52, 6, 2.5, ['#ff6f9c', '#ffd23f', '#7bd66a', '#3fd4ff', '#c9a7ff'][i]); ctx.restore();
}
function drawGameover(ctx, t) {
  ctx.fillStyle = '#0b0820'; ctx.fillRect(0, 0, G.W, G.H); const vh = VH();
  for (let i = 0; i < 3; i++) { ctx.save(); ctx.globalAlpha = 0.6; drawMember(ctx, S.party[i] || 'lumi', G.W / 2 - 60 + i * 60, vh * 0.42, 1.6, { t, ex: 'sad' }); ctx.restore(); }
  text(ctx, 'The party\u2019s glow flickered out...', G.W / 2, vh * 0.52, 18, '#fff', 'center', 900); text(ctx, 'But friends always get back up!', G.W / 2, vh * 0.52 + 26, 13, '#c9a7ff', 'center', 700);
  gameoverOpts().forEach((o, i) => { const y = vh * 0.62 + i * 42, on = over.sel === i; if (on) cursorGem(ctx, G.W / 2 - 110, y, t); text(ctx, o, G.W / 2, y, 16, on ? '#ffe066' : '#fff', 'center', 900); });
}
function drawEnding(ctx, t) {
  const sp = ending.how === 'spare', vh = VH(), W = G.W; const g = ctx.createLinearGradient(0, 0, 0, G.H); g.addColorStop(0, sp ? '#ff9ac0' : '#9aa0b4'); g.addColorStop(0.5, sp ? '#ffd27a' : '#d8dce6'); g.addColorStop(1, sp ? '#7fe8ff' : '#8fb8d8'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, G.H);
  drawPrism(ctx, W / 2, vh * 0.42, 1.4, t, true);
  const py = vh * 0.68; drawLumi(ctx, W / 2 - 70, py - Math.abs(Math.sin(t * 4)) * 8, 1.8, { t, ex: sp ? 'happy' : 'neutral' }); drawRook(ctx, W / 2, py - Math.abs(Math.sin(t * 4 + 1)) * 8, 1.6, { t, ex: 'grin' }); drawFen(ctx, W / 2 + 70, py, 1.7, { t, ex: sp ? 'happy' : 'sad' });
  if (sp) drawEnemy(ctx, 'hush', W / 2 + Math.min(150, W * 0.3), vh * 0.5 + Math.sin(t * 2) * 6, 0.5, t, { silver: 1, ex: 'happy' });
  if (Math.random() < 0.12) G.fx.burst(Math.random() * W, Math.random() * vh * 0.5 + 60, ['#ff6f9c', '#ffd23f', '#7bd66a', '#3fd4ff', '#fff'], 16, { speed: 160, gravity: 120 });
  panel(ctx, W / 2 - Math.min(W - 30, 460) / 2, vh * 0.76, Math.min(W - 30, 460), 96, sp ? '#ffd23f' : '#c8ccd8');
  text(ctx, sp ? 'PRISM ENDING' : 'SILVER ENDING', W / 2, vh * 0.76 + 24, 20, sp ? '#ffe066' : '#e8ecff', 'center', 900);
  text(ctx, sp ? 'The Hush found its color \u2014 and a party.' : 'The colors came home... the peak is quiet.', W / 2, vh * 0.76 + 50, 13, '#fff', 'center', 700);
  text(ctx, `Spared ${S.spared} \u00b7 Fought ${S.fought} \u00b7 Score ${score()}`, W / 2, vh * 0.76 + 72, 12, '#ffd27a', 'center', 800);
  if (ending.t > 2) text(ctx, DESKTOP ? 'Press [Z] / [Enter]' : 'Press A', W / 2, vh * 0.76 + 110, 12, '#fff', 'center', 800);
}

G = game2d({
  id: 'prismparty', title: 'Prism Party', bg: '#0b0820', useR: false,
  keys: '[Arrows]/[WASD] move \u00b7 [Z]/[Enter] confirm \u00b7 [X]/[Shift] cancel \u00b7 [C] party',
  howto: 'An original story RPG. Lead Lumi, Rook and Fen across three chapters to bring Huehaven\u2019s colors back. In battles each friend picks FIGHT, ACT, ITEM, SPARE or DEFEND \u2014 ACT kindly (try team-ups!) to fill MERCY, then SPARE. Dodge sparkles with your prism; skim close to fill SPARK for skills. Save at glowing stars.',
  onPause() { held.clear(); },
  init(g) {
    G = g; buildPad();
    addEventListener('keydown', e => { const k = KM[e.code]; if (!k || G.state !== 'play') return; if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return; e.preventDefault(); if (DIRS.includes(k)) { held.add(k); if (!e.repeat || (mode !== 'walk' && mode !== 'battle')) press(k); } else if (!e.repeat) press(k); });
    addEventListener('keyup', e => { const k = KM[e.code]; if (k) held.delete(k); });
    addEventListener('blur', () => held.clear());
    S = newState();
    window.__pp = {
      jump(ch) { S = newState(); S.party = ['lumi', 'rook', 'fen']; for (let c = 1; c <= ch; c++) for (const m in PARTY) { S.max[m] += 15; S.hp[m] = S.max[m]; S.atk[m] += 3; } S.chDone = ch; upd(); loadChapter(ch); chSnap = snapshot(); mode = 'walk'; },
      boss(ch) { this.jump(ch); const b = ents.find(e => e.type === 'boss'); S.x = b.x; S.y = b.y + 36; startBattle([b.id], { boss: b }); },
      battle(ids) { startBattle(ids, {}); },
      ending(how) { finishGame(how); }, end() { endNow(); },
      save() { save(); }, give(n) { S.gleam += n; }, spark(n) { S.spark = n; },
      mercy() { const B = battle.B(); if (B) for (const e of B.en) e.mercy = 100; },
      hp1() { const B = battle.B(); if (B) for (const e of B.en) e.hp = 1; },
      tp(x, y) { S.x = x * TS + 16; S.y = y * TS + 26; },
      get S() { return S; },
    };
  },
  start(g) { held.clear(); S = newState(); mode = 'title'; tsel = 0; D = null; menu = null; shop = null; ending = null; startT = performance.now(); setMusic('title'); upd(); },
  update(g, dt, t) {
    musicTick(); fade = Math.max(0, fade - dt * 2.5);
    if (mode === 'walk') walkUpdate(dt, t);
    else if (mode === 'battle') battle.update(dt, t, k => held.has(k));
    else if (mode === 'card') { card.t += dt; if (card.t > 3) { mode = 'walk'; fade = 1; const C = CHAPTERS[card.ch]; if (C.intro && !S.flags['intro' + card.ch]) { S.flags['intro' + card.ch] = 1; talk(C.intro); } } }
    else if (mode === 'ending') { ending.t += dt; if (ending.t > 14) endNow(); }
    window.__dbg = { mode, ch: S.ch, x: Math.round(S.x), y: Math.round(S.y), tile: [Math.floor(S.x / TS), Math.floor(S.y / TS)], party: S.party.slice(), hp: { ...S.hp }, spark: Math.round(S.spark), spared: S.spared, fought: S.fought, gleam: S.gleam, items: S.items.slice(), score: score(), battle: battle.dbg, talk: D ? { i: D.i, n: D.lines.length, sp: D.lines[D.i].sp, choosing: !!D.choosing } : null, saved: !!localStorage.getItem(SAVE_KEY), title: mode === 'title' ? titleOpts()[tsel] : null, ents: ents.filter(e => e.type === 'enemy' || e.type === 'boss').length };
  },
  draw(g, ctx, t) {
    if (!G || G.state === 'menu') { drawTitleBg(ctx, t); return; }
    Z = Math.max(1, Math.min(2, Math.min(G.W / (13 * TS), (VH() - 90) / (9 * TS))));
    if (mode === 'title') drawTitle(ctx, t);
    else if (mode === 'card') drawCard(ctx, t);
    else if (mode === 'battle') battle.draw(ctx, t);
    else if (mode === 'gameover') drawGameover(ctx, t);
    else if (mode === 'ending') drawEnding(ctx, t);
    else { drawWorld(ctx, t); if (mode === 'talk' && D) drawTalk(ctx, t); else if (mode === 'menu') drawMenu(ctx, t); else if (mode === 'shop') drawShop(ctx, t); }
    if (fade > 0) { ctx.fillStyle = `rgba(255,255,255,${fade * 0.6})`; ctx.fillRect(0, 0, G.W, G.H); }
  },
});
function drawTitleBg(ctx, t) { if (!G || !G.W) return; const g = ctx.createLinearGradient(0, 0, G.W, G.H); g.addColorStop(0, '#2a1a6a'); g.addColorStop(1, '#ff7aa8'); ctx.fillStyle = g; ctx.fillRect(0, 0, G.W, G.H); drawPrism(ctx, G.W / 2, G.H * 0.3, 1, t, true); }
