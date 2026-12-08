// Ember Hollow — a cozy story RPG. Carry the last ember through four areas of the Hollow, talk to everyone,
// calm grumpy critters with ACTs and SPARE them (or fight), save at Hearthlights, and relight the Great Hearth.
// Modules: emberhollow-data.js (world + text + songs), emberhollow-battle.js (battles), emberhollow-art.js (drawing).
import { game2d, rr, shade } from '../vr2d.js?v=1';
import { fxAudio } from '../fx.js?v=1';
import { DESKTOP } from '../keys.js?v=1';
import { critter, hero, drawTile, savePoint, sign, chest, glow, panel, txt, wrap, FONT, hpBar, soul, hash } from './emberhollow-art.js?v=1';
import { ROOMS, AREAS, NPCS, ITEMS, SHOPS, ENEMIES, SOLID, FLICK, SONGS } from './emberhollow-data.js?v=1';
import { createBattle } from './emberhollow-battle.js?v=1';

const SAVE_KEY = 'emberhollow_save_v1', END_KEY = 'emberhollow_endings_v1';
const EXP_LV = [0, 10, 30, 60, 100, 160, 240, 340, 460];
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const BOSS_AFTER = {
  thistle: ['I stood guard so long, I forgot why.', 'Thanks for reminding me that some visitors are friends. Now go light that Hearth!'],
  brine: ["Arr, cross any time, matey!", "And if ye ever need a shanty sung, ye know where I'll be."],
};
const TOUCH = !DESKTOP;
let G, S = null, mode = 'title', dlg = null, menu = null, shop = null, titleSel = 0, trans = null, ending = null, banner = null, fadeA = 0, fadeT = null;
let roomC = null, TS = 40, cam = { x: 0, y: 0 }, walkT = 0, moving = false, stepAcc = 0, testNoEnc = false, testGod = false, lastArea = -1;
const padHeld = new Set();
const touchInset = () => TOUCH ? 206 : 44;

// ---------------- state ----------------
function newState() { return { room: 'm1', x: 9.5, y: 5.75, dir: 'down', hp: 20, lv: 1, exp: 0, gold: 0, items: ['muffin'], weapon: null, armor: null, flags: {}, kills: 0, spares: 0, bossSpared: 0, friends: [], encT: 14, time: 0 }; }
function stats() { const w = S.weapon ? ITEMS[S.weapon].atk : 0, a = S.armor ? ITEMS[S.armor].def : 0; return { atk: 10 + 2 * (S.lv - 1) + w, def: (S.lv - 1) + a, maxhp: 20 + 4 * (S.lv - 1) + 5 * S.bossSpared }; }
const loadSave = () => { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); return s && s.room && ROOMS[s.room] ? s : null; } catch (e) { return null; } };
const endingsSeen = () => { try { return JSON.parse(localStorage.getItem(END_KEY) || '[]'); } catch (e) { return []; } };
function saveGame() { S.savedAt = Date.now(); localStorage.setItem(SAVE_KEY, JSON.stringify(S)); }
function score() { if (!S) return 0; return S.spares * 100 + S.exp * 5 + S.gold + (S.endBonus || 0); }
const updScore = () => G && G.setScore(score());

// ---------------- music: tiny chiptune sequencer on the shared WebAudio (M mutes) ----------------
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const freq = n => { const m = /^([A-G])(#?)(\d)$/.exec(n); if (!m) return 0; return 440 * Math.pow(2, (NOTE[m[1]] + (m[2] ? 1 : 0) + (+m[3] + 1) * 12 - 69) / 12); };
function track(str) { const tk = str.split(/\s+/).filter(x => x && x !== '|'), out = new Array(tk.length).fill(null);
  tk.forEach((x, i) => { if (x === '-' || x === '.') return; let len = 1; while (tk[i + len] === '-') len++; out[i] = { f: freq(x), len }; }); return out; }
const songCache = {}; const MUS = { name: null, s: null, step: 0, next: 0 };
function music(name) { if (name === 'none') name = null; if (MUS.name === name) return; MUS.name = name; MUS.step = 0; MUS.next = performance.now() / 1000 + 0.15;
  if (!name) { MUS.s = null; return; } const d = SONGS[name]; if (!d) { MUS.s = null; return; }
  MUS.s = songCache[name] || (songCache[name] = { bpm: d.bpm, w: d.w, lead: track(d.lead), bass: track(d.bass), drum: d.drum ? d.drum.split(/\s+/) : null }); }
function musicTick() {
  const now = performance.now() / 1000; if (!MUS.s || fxAudio.muted || G.state !== 'play') { MUS.next = now + 0.05; return; }
  if (MUS.next < now - 0.3) MUS.next = now + 0.03; const s = MUS.s, sd = 60 / s.bpm / 2;
  while (MUS.next < now + 0.14) { const d = Math.max(0, MUS.next - now), i = MUS.step;
    const L = s.lead[i % s.lead.length], Bn = s.bass[i % s.bass.length];
    if (L && L.f) fxAudio.tone(L.f, L.f * 1.001, L.len * sd * 0.95, s.w, s.w === 'sawtooth' ? 0.035 : 0.05, d);
    if (Bn && Bn.f) fxAudio.tone(Bn.f, Bn.f, Bn.len * sd * 0.9, 'triangle', 0.11, d);
    if (s.drum) { const k = s.drum[i % s.drum.length]; if (k === 'k') fxAudio.tone(150, 45, 0.12, 'sine', 0.22, d); else if (k === 's') fxAudio.noise(0.08, 0.08, 1800, d); else if (k === 'h') fxAudio.noise(0.03, 0.03, 6000, d); }
    MUS.step++; MUS.next += sd; }
}
const roomSong = () => { const r = ROOMS[S.room]; return r.song || AREAS[r.area].song; };
const blip = (v = 1) => fxAudio.tone(560 + Math.random() * 60, 520, 0.035, 'square', 0.035 * v);

// ---------------- battle wiring ----------------
const battle = createBattle({
  get G() { return G; }, get S() { return () => S; }, stats: () => stats(), touch: () => TOUCH,
  sfx: n => G.fx.sfx(n), blip, music: n => music(n), held: k => held(k),
  itemNames: () => S.items.map(id => ITEMS[id].n), useItem: i => useItem(i),
  friends: () => { const f = S.friends; return { n: Math.min(6, f.length), names: f.length > 4 ? f.slice(0, 4).join(', ') + ' and more' : f.join(', ') }; },
  end: (res, info) => battleEnd(res, info), god: () => testGod,
});
function held(k) { if (k === 'slow' || k === 'run') return G.held('dash'); return G.held(k) || padHeld.has(k); }
function useItem(i) {
  const id = S.items[i], it = ITEMS[id], st = stats(); if (!it) return ['* Nothing happened.'];
  if (it.heal) { S.items.splice(i, 1); const h = Math.min(it.heal, st.maxhp - S.hp); S.hp += h; return [`* You ${/Tea/.test(it.n) ? 'drank' : 'ate'} the ${it.n}. ${S.hp >= st.maxhp ? 'HP maxed out!' : '+' + h + ' HP.'}`]; }
  if (it.atk) { S.items.splice(i, 1); if (S.weapon) S.items.push(S.weapon); S.weapon = id; return [`* You equipped the ${it.n}. ATK is now ${stats().atk}.`]; }
  if (it.def) { S.items.splice(i, 1); if (S.armor) S.items.push(S.armor); S.armor = id; return [`* You put on the ${it.n}. DEF is now ${stats().def}.`]; }
  return ['* Nothing happened.'];
}
function addFriend(n) { if (!S.friends.includes(n)) S.friends.push(n); }
function battleEnd(res, info) {
  const e = ENEMIES[info.id];
  if (res === 'dead') { mode = 'dead'; updScore(); setTimeout(() => G.over(score(), 'Your ember flickered out... Press Play again, then Continue from your last Hearthlight.'), 200); return; }
  if (res === 'spare') { S.spares++; S.gold += info.gold || 0; addFriend(e.n); if (e.boss) { S.flags[info.id] = 'spared'; S.bossSpared++; S.hp = Math.min(stats().maxhp, S.hp + 5); } }
  if (res === 'kill') { S.kills++; S.gold += info.gold || 0; S.exp += info.exp || 0; if (e.boss) S.flags[info.id] = 'killed';
    let lv = 1; EXP_LV.forEach((v, i) => { if (S.exp >= v) lv = i + 1; }); if (lv > S.lv) { S.lv = lv; S.hp = Math.min(stats().maxhp, S.hp + 4); G.fx.toast('LV up! LV ' + lv); G.fx.sfx('power'); } }
  updScore(); mode = 'world'; fadeA = 1; music(roomSong());
  if (info.id === 'smolder' && res !== 'flee') { startEnding(res === 'spare' ? (S.kills === 0 ? 'warm' : 'flicker') : 'cold'); return; }
  if (e.boss && res === 'spare') say([BOSS_AFTER[info.id][0]], { who: e.n, spec: e.spec });
  if (e.boss && res === 'kill') say(['* The way forward is open... but it feels a little colder.']);
}

// ---------------- dialogue ----------------
const SPEC_BY_NAME = { Flick: FLICK }; Object.values(NPCS).forEach(n => SPEC_BY_NAME[n.name] = n.spec); Object.values(ENEMIES).forEach(e => SPEC_BY_NAME[e.n] = e.spec);
function say(items, o = {}) { dlg = { q: items.slice(), who: o.who || null, spec: o.spec || null, onDone: o.onDone, cur: null, tw: { s: '', n: 0 }, ask: null, sel: 0 }; nextLine(); }
function nextLine() {
  const d = dlg; if (!d) return;
  while (d.q.length) {
    const it = d.q.shift();
    if (typeof it === 'string') { d.cur = { who: d.who, spec: d.spec, t: it }; d.ask = null; d.tw = { s: it, n: 0 }; return; }
    if (it.ask) { d.cur = { who: d.who, spec: d.spec, t: it.ask }; d.ask = it; d.sel = 0; d.tw = { s: it.ask, n: 0 }; return; }
    if (it.t) { d.cur = { who: it.w, spec: SPEC_BY_NAME[it.w] || null, t: it.t }; d.ask = null; d.tw = { s: it.t, n: 0 }; return; }
    if (it.do) { const r = doAction(it.do); if (r === 'stop') { const od = d.onDone; dlg = null; od && od(); return; } }
  }
  const od = d.onDone; dlg = null; od && od();
}
function doAction(a) {
  const [k, v] = a.split(':');
  if (k === 'flag') S.flags[v] = true;
  else if (k === 'heal') S.hp = stats().maxhp;
  else if (k === 'save') { saveGame(); G.fx.sfx('coin'); }
  else if (k === 'give') { if (S.items.length >= 8) dlg.q.unshift('* Your bag is full, so you leave it for later.'); else { S.items.push(v); G.fx.sfx('coin'); dlg.q.unshift(`* You got the ${ITEMS[v].n}!`); } }
  else if (k === 'shop') { shop = { id: v, sel: 0, msg: 'What would you like?' }; return 'stop'; }
}
function dlgPress(k) {
  const d = dlg; if (k !== 'ok' && k !== 'back' && !d.ask) return;
  if (d.tw.n < d.tw.s.length) { if (k === 'ok' || k === 'back') d.tw.n = d.tw.s.length; return; }
  if (d.ask) { const n = d.ask.opts.length;
    if (k === 'left' || k === 'up') { d.sel = (d.sel + n - 1) % n; G.fx.sfx('tap'); return; } if (k === 'right' || k === 'down') { d.sel = (d.sel + 1) % n; G.fx.sfx('tap'); return; }
    if (k === 'ok') { const then = d.ask.then[d.sel] || []; d.ask = null; d.q.unshift(...then); G.fx.sfx('select'); nextLine(); } return; }
  if (k === 'ok') { G.fx.sfx('tap'); nextLine(); }
}

// ---------------- world helpers ----------------
const room = () => ROOMS[S.room];
const tileAt = (x, y) => { const r = room().map[y]; return r ? (r[x] ?? '#') : '#'; };
function bossPos(o) { const st = S.flags[o.id]; if (st === 'spared' && o.after) return o.after; return [o.x, o.y]; }
function objAt(tx, ty) {
  for (const o of room().objs) {
    if (o.t === 'trig') continue;
    if (o.t === 'boss') { const st = S.flags[o.id]; if (st === 'killed' || (st === 'spared' && !o.after)) continue; const [bx, by] = bossPos(o); if (bx === tx && by === ty) return o; continue; }
    if (o.t === 'hut') { if (ty === o.y && (tx === o.x || tx === o.x + 1)) return o; continue; }
    if (o.t === 'hearth') { if (ty === o.y && (tx === o.x || tx === o.x + 1)) return o; continue; }
    if (o.x === tx && o.y === ty) return o;
  }
  return null;
}
const solidAt = (tx, ty) => SOLID.has(tileAt(tx, ty)) || !!objAt(tx, ty);
function blocked(x, y) { const x0 = Math.floor(x - 0.3), x1 = Math.floor(x + 0.3), y0 = Math.floor(y - 0.32), y1 = Math.floor(y - 0.04);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (solidAt(tx, ty)) return true; return false; }
function enterRoom(id, tx, ty) {
  S.room = id; S.x = tx + 0.5; S.y = ty + 0.75; roomC = null; const r = room();
  if (r.area !== lastArea) { banner = { a: AREAS[r.area].name, b: r.name, t: 0 }; lastArea = r.area; } else banner = { a: '', b: r.name, t: 0.8 };
  music(roomSong());
}
function goExit(d) {
  const r = room(), ex = r.exits[d]; if (!ex) return;
  const cells = []; r.map.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === d) cells.push([x, y]); }));
  const minx = Math.min(...cells.map(c => c[0])), miny = Math.min(...cells.map(c => c[1])), vert = cells.every(c => c[0] === minx);
  const cx = Math.floor(S.x), cy = Math.floor(S.y - 0.2);
  const nx = vert ? ex[1] : ex[1] + Math.max(0, Math.min(cells.length - 1, cx - minx)), ny = vert ? ex[2] + Math.max(0, Math.min(cells.length - 1, cy - miny)) : ex[2];
  fadeT = { t: 0, go: () => enterRoom(ex[0], nx, ny) }; G.fx.sfx('step');
}
function startBattle(enemyId) { if (testGod) S.hp = stats().maxhp; mode = 'trans'; trans = { t: 0, id: enemyId }; G.fx.sfx('dash'); G.fx.flash('#ffffff', 0.25); music(null); }
function interact() {
  const [dx, dy] = DIRS[S.dir]; const tx = Math.floor(S.x + dx * 0.8), ty = Math.floor(S.y - 0.2 + dy * 0.8);
  let o = objAt(tx, ty); if (!o) { const t2 = [Math.floor(S.x + dx * 0.4), Math.floor(S.y - 0.2 + dy * 0.4)]; o = objAt(t2[0], t2[1]); }
  if (!o) return false;
  if (o.t === 'npc') { const n = NPCS[o.id]; o.face = S.x < o.x + 0.5 ? -1 : 1; addFriend(n.name); say(n.lines(S, S.flags), { who: n.name, spec: n.spec }); return true; }
  if (o.t === 'sign') { say(o.text.map(s => s)); return true; }
  if (o.t === 'save') { say(['* The little flame in the Hearthlight feels like a promise.', { do: 'heal' }, '* Your HP was fully restored.', { ask: 'Save your journey?', opts: ['Save', 'Not now'], then: [[{ do: 'save' }, '* Journey saved. (On this device.)'], []] }]); G.fx.sfx('power'); G.fx.burst((o.x + 0.5) * TS - cam.x, (o.y + 0.1) * TS - cam.y, ['#ffd23f', '#ff8a1f'], 14, { speed: 120, gravity: -80 }); return true; }
  if (o.t === 'chest') { if (S.flags[o.flag]) say(['* The chest is empty. Someone (you) already looted it.']); else { S.flags[o.flag] = true; say([{ do: 'give:' + o.item }]); } return true; }
  if (o.t === 'boss') { const e = ENEMIES[o.id]; if (S.flags[o.id] === 'spared') { say(BOSS_AFTER[o.id] || ['...'], { who: e.n, spec: e.spec }); return true; } }
  if (o.t === 'hut') { say(['* A cozy little mushroom house. Someone is snoring inside.']); return true; }
  if (o.t === 'hearth') { say([S.flags.hearthLit ? '* The Great Hearth crackles warmly.' : '* The Great Hearth. Cold, grey ash. It must have been enormous once.']); return true; }
  return false;
}
function bossCheck() {
  for (const o of room().objs) if (o.t === 'boss' && !S.flags[o.id] && !S.flags['pre_' + o.id]) {
    if (Math.hypot(S.x - (o.x + 0.5), S.y - (o.y + 0.75)) < (o.big ? 2.6 : 1.7)) { const e = ENEMIES[o.id]; S.flags['pre_' + o.id] = true; if (o.id === 'smolder') S.flags.smolderMet = true;
      say(e.pre, { who: e.n, spec: e.spec, onDone: () => { delete S.flags['pre_' + o.id]; startBattle(o.id); } }); return true; }
  }
  for (const o of room().objs) if (o.t === 'trig' && !S.flags[o.flag]) {
    const tx = Math.floor(S.x), ty = Math.floor(S.y - 0.2); if (tx >= o.x && tx < o.x + o.w && ty >= o.y && ty < o.y + o.h) { S.flags[o.flag] = true; say(o.pre, { onDone: () => startBattle(o.enemy) }); return true; }
  }
  return false;
}

// ---------------- input ----------------
function input(k, src) {
  if (G.state !== 'play') return;
  if (mode === 'title') { const n = titleOpts().length; if (k === 'up' || k === 'left') { titleSel = (titleSel + n - 1) % n; G.fx.sfx('tap'); } else if (k === 'down' || k === 'right') { titleSel = (titleSel + 1) % n; G.fx.sfx('tap'); } else if (k === 'ok') titlePick(); return; }
  if (mode === 'battle') { battle.press(k === 'menu' ? 'back' : k); return; }
  if (mode === 'ending' || mode === 'world') {
    if (dlg) { dlgPress(k); return; }
    if (mode === 'ending') return;
    if (shop) { shopPress(k); return; }
    if (menu) { menuPress(k); return; }
    if (fadeT) return;
    if (k === 'ok') { interact(); return; }
    if ((k === 'back' && src !== 'shift') || k === 'menu') { menu = { page: 'main', sel: 0, isel: 0, msg: '' }; G.fx.sfx('select'); }
  }
}
function titleOpts() { return loadSave() ? ['Continue', 'New Game'] : ['New Game']; }
function titlePick() {
  const o = titleOpts()[titleSel]; G.fx.sfx('select');
  if (o === 'Continue') { S = loadSave(); S.hp = Math.max(1, S.hp); mode = 'world'; lastArea = -1; enterRoom(S.room, Math.floor(S.x), Math.floor(S.y - 0.75)); fadeA = 1; updScore(); say(['* You continue your journey. The ember in your lantern flickers hello.']); return; }
  S = newState(); mode = 'world'; lastArea = -1; enterRoom('m1', 9, 5); fadeA = 1; updScore();
  say([{ w: 'Flick', t: '...Ow. Okay. Nobody hurt? Good. That was a LONG fall.' }, { w: 'Flick', t: "Hi! I'm Flick, the ember in your lantern. Please don't drop me again." },
    { w: 'Flick', t: 'We fell into Ember Hollow. Long ago, the Great Hearth at the top of Cinder Spire kept this whole place warm... but it went out.' },
    { w: 'Flick', t: "If we can reach it, maybe I can help light it again! Let's head east." },
    TOUCH ? '* (Move with the pad. A talks and checks things. B opens your bag.)' : '* (Arrows/WASD move · Z or Enter talks and checks things · X or C opens your bag · Shift runs.)']);
}
function menuPress(k) {
  const m = menu;
  if (m.page === 'main') { const n = 3; if (k === 'up') m.sel = (m.sel + n - 1) % n; else if (k === 'down') m.sel = (m.sel + 1) % n; else if (k === 'back' || k === 'menu') menu = null;
    else if (k === 'ok') { if (m.sel === 0) { if (!S.items.length) m.msg = 'Your bag is empty.'; else { m.page = 'items'; m.isel = 0; m.msg = ''; } } else if (m.sel === 1) m.page = 'stats'; else menu = null; }
    G.fx.sfx('tap'); return; }
  if (m.page === 'items') { const n = S.items.length; if (!n) { m.page = 'main'; return; }
    if (k === 'up') m.isel = (m.isel + n - 1) % n; else if (k === 'down') m.isel = (m.isel + 1) % n; else if (k === 'back' || k === 'menu') m.page = 'main';
    else if (k === 'ok') { m.msg = useItem(m.isel)[0].replace('* ', ''); G.fx.sfx('power'); updScore(); if (m.isel >= S.items.length) m.isel = Math.max(0, S.items.length - 1); if (!S.items.length) m.page = 'main'; }
    G.fx.sfx('tap'); return; }
  if (m.page === 'stats') { if (k === 'back' || k === 'ok' || k === 'menu') { m.page = 'main'; G.fx.sfx('tap'); } }
}
function shopPress(k) {
  const list = SHOPS[shop.id], n = list.length + 1;
  if (k === 'up') { shop.sel = (shop.sel + n - 1) % n; G.fx.sfx('tap'); return; } if (k === 'down') { shop.sel = (shop.sel + 1) % n; G.fx.sfx('tap'); return; }
  const leave = () => { const nm = shop.id === 'mira' ? 'Mira' : 'Shellby'; shop = null; say([nm === 'Mira' ? 'Come back anytime! Bring friends. Bring an appetite.' : 'Take it slow out there, friend.'], { who: nm, spec: SPEC_BY_NAME[nm] }); };
  if (k === 'back') { leave(); return; }
  if (k !== 'ok') return;
  if (shop.sel === list.length) { leave(); return; }
  const id = list[shop.sel], it = ITEMS[id];
  if (S.gold < it.price) { shop.msg = 'Not enough glints!'; G.fx.sfx('hurt'); return; }
  if (S.items.length >= 8) { shop.msg = 'Your bag is full!'; G.fx.sfx('hurt'); return; }
  S.gold -= it.price; S.items.push(id); shop.msg = `Bought the ${it.n}! Thank you!`; G.fx.sfx('coin'); updScore();
}

// ---------------- ending ----------------
function startEnding(kind) {
  mode = 'ending'; ending = { kind, t: 0 }; S.flags.hearthLit = kind !== 'cold' ? true : 'dim'; music(kind === 'cold' ? 'cold' : 'warm');
  S.endBonus = { warm: 3000, flicker: 1500, cold: 800 }[kind];
  const seen = endingsSeen(); if (!seen.includes(kind)) { seen.push(kind); localStorage.setItem(END_KEY, JSON.stringify(seen)); }
  const L = {
    warm: ['* The Great Hearth roars back to life!', { w: 'Old Smolder', t: "It's... warm. I forgot how warm it could be." }, '* One by one, everyone you met climbs the Spire. Nana. Sprig. Mira. Captain Brine. Warden Thistle...', '* Even the critters you calmed come to curl up by the fire.', { w: 'Flick', t: 'We did it! And nobody got hurt. Not even once!' }, { w: 'Old Smolder', t: 'Stay as long as you like, little lantern. This is your home now, too.' }, '* WARM HEARTH ENDING. Everyone was spared.'],
    flicker: ['* The Great Hearth sputters back to life.', { w: 'Old Smolder', t: 'Thank you... for being patient with an old dragon.' }, '* Friends gather by the fire. But a few seats stay empty.', { w: 'Flick', t: "It's warm again. ...I just wish everyone could feel it." }, `* FLICKERING HEARTH ENDING. ${S.kills} glow${S.kills === 1 ? '' : 's'} went out along the way. Try sparing everyone next time.`],
    cold: ['* The coals roll into the Great Hearth, and it lights.', '* It is warm. But nobody comes up the Spire.', { w: 'Flick', t: "...It's so quiet. Was it supposed to be this quiet?" }, '* QUIET HOLLOW ENDING. The fire burns, but there is no one left to share it with.'],
  }[kind];
  const msg = { warm: 'Warm Hearth ending — you win! Everyone was spared.', flicker: 'Flickering Hearth ending — you win! (Spare everyone for the best ending.)', cold: 'Quiet Hollow ending — the fire burns alone. Try a kinder path.' }[kind];
  updScore(); setTimeout(() => say(L, { onDone: () => { updScore(); G.over(score(), msg); } }), 900);
}

// ---------------- drawing: world ----------------
function buildRoom() {
  const r = room(), ar = AREAS[r.area], d = Math.min(2, devicePixelRatio || 1), cols = r.map[0].length, rows = r.map.length;
  const cv = document.createElement('canvas'); cv.width = Math.ceil(cols * TS * d); cv.height = Math.ceil(rows * TS * d); const c = cv.getContext('2d'); c.scale(d, d);
  const isW = (x, y) => { const ch = r.map[y]?.[x]; return ch === undefined || ch === '#' || ch === ' '; };
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { let ch = r.map[y][x]; if (/\d/.test(ch)) ch = 'p';
    drawTile(c, ch, x * TS, y * TS, TS, ar.pal, x, y, { solidBelow: isW(x, y + 1), solidAbove: isW(x, y - 1), liqAbove: '~L'.includes(r.map[y - 1]?.[x] || '#') }); }
  // soft shadow under walls onto floor
  for (let y = 1; y < rows; y++) for (let x = 0; x < cols; x++) if (!isW(x, y) && isW(x, y - 1)) { const g = c.createLinearGradient(0, y * TS, 0, y * TS + TS * 0.4); g.addColorStop(0, 'rgba(0,0,0,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x * TS, y * TS, TS, TS * 0.4); }
  roomC = { cv, id: S.room, ts: TS, w: cols * TS, h: rows * TS };
}
function hut(c, x, y, ts, col, t) {
  c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(x + ts, y + ts * 0.92, ts * 1.0, ts * 0.22, 0, 0, 7); c.fill();
  c.fillStyle = '#efe3cc'; rr(c, x + ts * 0.25, y - ts * 0.3, ts * 1.5, ts * 1.2, ts * 0.2); c.fill(); c.fillStyle = '#d8c8a8'; c.fillRect(x + ts * 0.25, y + ts * 0.65, ts * 1.5, ts * 0.25);
  c.fillStyle = '#6a4630'; rr(c, x + ts * 0.8, y + ts * 0.2, ts * 0.4, ts * 0.7, ts * 0.18); c.fill(); c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(x + ts * 1.12, y + ts * 0.58, 2, 0, 7); c.fill();
  c.fillStyle = '#ffe9a8'; rr(c, x + ts * 0.38, y + ts * 0.05, ts * 0.3, ts * 0.28, 4); c.fill(); rr(c, x + ts * 1.32, y + ts * 0.05, ts * 0.3, ts * 0.28, 4); c.fill();
  c.fillStyle = shade(col, 0.65); c.beginPath(); c.ellipse(x + ts, y - ts * 0.28, ts * 1.18, ts * 0.32, 0, 0, 7); c.fill();
  const g = c.createLinearGradient(0, y - ts * 1.3, 0, y - ts * 0.3); g.addColorStop(0, shade(col, 1.3)); g.addColorStop(1, col); c.fillStyle = g; c.beginPath(); c.ellipse(x + ts, y - ts * 0.4, ts * 1.15, ts * 0.9, 0, Math.PI, 0); c.fill();
  c.fillStyle = 'rgba(255,255,255,.8)'; [[0.55, -0.85, 0.12], [1.3, -1.0, 0.16], [1.65, -0.6, 0.09], [0.95, -1.15, 0.08]].forEach(([a, b, r2]) => { c.beginPath(); c.arc(x + ts * a, y + ts * b, ts * r2, 0, 7); c.fill(); });
  c.fillStyle = 'rgba(200,200,220,.25)'; const sm = (t * 10) % 20; c.beginPath(); c.arc(x + ts * 1.6, y - ts * 1.25 - sm, 3 + sm * 0.2, 0, 7); c.fill();
}
function hearthDraw(c, x, y, ts, t) {
  const lit = S.flags.hearthLit;
  c.fillStyle = '#3a2a2a'; rr(c, x - ts * 0.3, y - ts * 1.2, ts * 2.6, ts * 2.1, ts * 0.2); c.fill();
  c.fillStyle = '#5a4040'; for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { rr(c, x - ts * 0.25 + i * ts * 0.42 + (j % 2) * ts * 0.2, y - ts * 1.15 + j * ts * 0.42, ts * 0.38, ts * 0.36, 3); c.fill(); }
  c.fillStyle = '#120808'; c.beginPath(); c.ellipse(x + ts, y + ts * 0.5, ts * 0.85, ts * 0.9, 0, Math.PI, 0); c.fill();
  if (lit === true) { for (let i = 0; i < 9; i++) { const fx = x + ts * (0.35 + i * 0.16), h = ts * (0.6 + Math.sin(t * 9 + i * 1.7) * 0.18 + (i % 3) * 0.1); c.fillStyle = i % 2 ? '#ff7a1a' : '#ffb347'; c.beginPath(); c.moveTo(fx - ts * 0.14, y + ts * 0.5); c.quadraticCurveTo(fx, y + ts * 0.5 - h * 1.4, fx + ts * 0.14, y + ts * 0.5); c.fill(); }
    c.fillStyle = '#fff2a8'; c.beginPath(); c.ellipse(x + ts, y + ts * 0.35, ts * 0.3, ts * 0.2, 0, 0, 7); c.fill(); }
  else { c.fillStyle = '#6a6070'; for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(x + ts * (0.4 + i * 0.2), y + ts * 0.42, ts * 0.12, 0, 7); c.fill(); } if (lit === 'dim') { c.fillStyle = '#ff7a1a88'; c.beginPath(); c.arc(x + ts, y + ts * 0.3, ts * 0.18 + Math.sin(t * 5) * 2, 0, 7); c.fill(); } }
}
function drawWorld(c, t) {
  const W = G.W, H = G.H, r = room(), ar = AREAS[r.area];
  const nts = Math.round(Math.max(30, Math.min(52, Math.min(W / 13, (H - G.top - (TOUCH ? 150 : 0)) / 9.5))));
  if (nts !== TS) { TS = nts; roomC = null; } if (!roomC || roomC.id !== S.room) buildRoom();
  const ts = TS, viewH = H - G.top - (TOUCH ? touchInset() - 40 : 0), cyMid = G.top + viewH / 2;
  const tx = roomC.w <= W ? (roomC.w - W) / 2 : Math.max(0, Math.min(roomC.w - W, S.x * ts - W / 2));
  const ty = roomC.h <= viewH ? (roomC.h - viewH) / 2 - G.top : Math.max(-G.top, Math.min(roomC.h - H + (TOUCH ? touchInset() - 40 : 0), S.y * ts - (cyMid)));
  cam.x += (tx - cam.x) * (cam.snap ? 1 : 0.2); cam.y += (ty - cam.y) * (cam.snap ? 1 : 0.2); cam.snap = false;
  if (Math.abs(cam.x - tx) > ts * 6 || Math.abs(cam.y - ty) > ts * 6) { cam.x = tx; cam.y = ty; }
  const ox = Math.round(-cam.x), oy = Math.round(-cam.y);
  c.fillStyle = ar.bg; c.fillRect(0, 0, W, H);
  c.drawImage(roomC.cv, ox, oy, roomC.w, roomC.h);
  // animated tile overlays + light sources
  const lights = []; const x0 = Math.max(0, Math.floor(-ox / ts)), x1 = Math.min(r.map[0].length - 1, Math.ceil((W - ox) / ts)), y0 = Math.max(0, Math.floor(-oy / ts)), y1 = Math.min(r.map.length - 1, Math.ceil((H - oy) / ts));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const ch = r.map[y][x], px = ox + x * ts, py = oy + y * ts;
    if (ch === ',') { c.strokeStyle = shade(ar.pal.grass, 1.25); c.lineWidth = Math.max(1.5, ts * 0.05); c.lineCap = 'round'; for (let i = 0; i < 3; i++) { const bx = px + ts * (0.2 + i * 0.3 + hash(x, y, i) * 0.1), by = py + ts * (0.55 + hash(y, x, i) * 0.4), sw = Math.sin(t * 2.2 + x * 0.7 + i) * ts * 0.08; c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(bx + sw * 0.5, by - ts * 0.2, bx + sw, by - ts * 0.38); c.stroke(); } }
    else if (ch === '~') { c.fillStyle = 'rgba(255,255,255,.13)'; const k = (t * 18 + hash(x, y) * ts) % ts; c.fillRect(px + k * 0.8, py + hash(y, x) * ts * 0.8 + ts * 0.1, ts * 0.32, 2); c.fillRect(px + ((k + ts * 0.5) % ts) * 0.8, py + hash(x, y, 3) * ts * 0.8 + ts * 0.1, ts * 0.2, 2); }
    else if (ch === 'L') { c.fillStyle = `rgba(255,${180 + Math.sin(t * 2 + x) * 40 | 0},60,${0.25 + Math.sin(t * 3 + x * 1.3 + y) * 0.12})`; c.fillRect(px, py, ts, ts); if (hash(x, y) > 0.7) { const b = (t * 0.8 + hash(x, y, 2) * 5) % 1; c.fillStyle = '#ffd27a'; c.beginPath(); c.arc(px + ts * hash(y, x, 1), py + ts * 0.5, ts * 0.08 * b, 0, 7); c.fill(); } if ((x + y) % 2 === 0) lights.push([px + ts / 2, py + ts / 2, ts * 1.4, 'rgba(255,110,30,.22)']); }
    else if (ch === 'c') lights.push([px + ts / 2, py + ts * 0.5, ts * 1.6, (ar.pal.crystal || '#7cf3ff') + '50']);
    else if (ch === 'T' && ar.pal.tree === 'mush') lights.push([px + ts / 2, py + ts * 0.3, ts * 1.2, hash(x, y) > 0.5 ? 'rgba(255,111,176,.28)' : 'rgba(164,107,255,.28)']);
    else if (ch === '*') lights.push([px + ts / 2, py + ts / 2, ts * 1.1, 'rgba(255,240,180,.35)']);
    else if (/\d/.test(ch)) { c.fillStyle = `rgba(255,230,160,${0.12 + Math.sin(t * 3) * 0.06})`; c.fillRect(px + 3, py + 3, ts - 6, ts - 6); }
  }
  // drawables sorted by feet-y
  const D = [];
  for (const o of r.objs) {
    if (o.t === 'trig') continue;
    const wx = ox + (o.x + 0.5) * ts, wy = oy + (o.y + 0.82) * ts;
    if (o.t === 'npc') { const n = NPCS[o.id], talking = dlg && dlg.cur && dlg.cur.who === n.name; D.push([wy, () => { critter(c, wx, wy, ts * 1.25, n.spec, { t: t + o.x, talk: talking && dlg.tw.n < dlg.tw.s.length, look: (o.face || 0) }); if (!dlg && Math.hypot(S.x - o.x - 0.5, S.y - o.y - 0.8) < 1.6) { c.fillStyle = '#ffd23f'; c.font = FONT(Math.round(ts * 0.4), 900); c.textAlign = 'center'; c.fillText('!', wx, wy - ts * 1.25 + Math.sin(t * 5) * 3); } }]); }
    else if (o.t === 'save') { D.push([wy, () => savePoint(c, wx, wy, ts, t)]); lights.push([wx, wy - ts * 0.8, ts * 2, 'rgba(255,170,60,.35)']); }
    else if (o.t === 'sign') D.push([wy, () => sign(c, wx, wy, ts)]);
    else if (o.t === 'chest') D.push([wy, () => chest(c, wx, wy, ts, S.flags[o.flag], t)]);
    else if (o.t === 'hut') D.push([oy + (o.y + 0.95) * ts, () => hut(c, ox + o.x * ts, oy + o.y * ts, ts, o.c, t)]);
    else if (o.t === 'hearth') { D.push([oy + (o.y + 1) * ts, () => hearthDraw(c, ox + o.x * ts, oy + o.y * ts, ts, t)]); if (S.flags.hearthLit === true) lights.push([ox + (o.x + 1) * ts, oy + (o.y + 0.4) * ts, ts * 5, 'rgba(255,150,50,.45)']); }
    else if (o.t === 'boss') { const st = S.flags[o.id], e = ENEMIES[o.id];
      if (st === 'killed') { D.push([wy, () => { c.fillStyle = '#6a6070'; c.beginPath(); c.ellipse(wx, wy - 3, ts * 0.35, ts * 0.12, 0, 0, 7); c.fill(); c.fillStyle = '#8a8090'; c.beginPath(); c.ellipse(wx, wy - 6, ts * 0.2, ts * 0.08, 0, 0, 7); c.fill(); }]); continue; }
      if (st === 'spared' && !o.after) continue;
      const [bx, by] = bossPos(o), px2 = ox + (bx + 0.5) * ts, py2 = oy + (by + 0.82) * ts;
      D.push([py2, () => critter(c, px2, py2, ts * (o.big ? 2.6 : 1.7), e.spec, { t, mood: st === 'spared' ? 'happy' : o.id === 'smolder' ? 'sad' : 'angry' })]);
      if (e.spec.glow) lights.push([px2, py2 - ts, ts * 3, 'rgba(255,90,30,.25)']); }
  }
  const hx = ox + S.x * ts, hy = oy + S.y * ts;
  D.push([hy, () => hero(c, hx, hy, ts * 1.15, S.dir, walkT, moving)]);
  D.sort((a, b) => a[0] - b[0]); for (const d of D) d[1]();
  // darkness with lantern light
  const fl = 1 + Math.sin(t * 9) * 0.025 + Math.sin(t * 5.7) * 0.03, lx = hx, ly = hy - ts * 0.55;
  const g = c.createRadialGradient(lx, ly, ts * 1.3 * fl, lx, ly, ts * 5.6 * fl); g.addColorStop(0, 'rgba(6,4,14,0)'); g.addColorStop(1, `rgba(6,4,14,${ar.dark})`); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'lighter'; glow(c, lx, ly, ts * 2.2 * fl, 'rgba(255,170,70,.16)');
  for (const [x, y, rr2, col] of lights) if (x > -rr2 && x < W + rr2 && y > -rr2 && y < H + rr2) glow(c, x, y, rr2, col);
  c.globalCompositeOperation = 'source-over';
  // HUD pill
  const st = stats(); const px = 12, py = G.top + 4, pw = TOUCH ? 168 : 200;
  c.fillStyle = 'rgba(10,8,20,.7)'; rr(c, px, py, pw, 30, 10); c.fill(); c.strokeStyle = 'rgba(244,234,210,.25)'; c.lineWidth = 1; rr(c, px, py, pw, 30, 10); c.stroke();
  txt(c, 'LV' + S.lv, px + 10, py + 15, 12, '#f4ead2', 'left', 800); hpBar(c, px + 44, py + 10, pw - 120, 10, S.hp, st.maxhp, S.hp / st.maxhp < 0.3 ? '#ff5a5a' : '#ffd23f', '#5a1420');
  txt(c, `${S.hp}/${st.maxhp}`, px + pw - 70, py + 15, 12, '#f4ead2', 'left', 800);
  txt(c, `${S.gold}g`, px + pw - 8, py + 15, 11, '#ffd23f', 'right', 800);
  // area banner
  if (banner && banner.t < 3) { const a = banner.t < 0.4 ? banner.t / 0.4 : banner.t > 2.4 ? (3 - banner.t) / 0.6 : 1; c.globalAlpha = Math.max(0, a);
    if (banner.a) { txt(c, banner.a, W / 2, G.top + 64, Math.min(34, W / 12), '#ffe9b0', 'center', 900); c.fillStyle = '#ffd23f'; c.fillRect(W / 2 - 60, G.top + 84, 120, 2); }
    txt(c, banner.b, W / 2, G.top + (banner.a ? 100 : 60), 15, '#cfc6b0', 'center', 700); c.globalAlpha = 1; }
}

// ---------------- drawing: UI overlays ----------------
function drawDialog(c, t) {
  const d = dlg, W = G.W, H = G.H, bw = Math.min(W - 20, 680), bh = TOUCH ? 132 : 142, bx = (W - bw) / 2, by = H - touchInset() - bh - 6;
  panel(c, bx, by, bw, bh);
  const port = d.cur && d.cur.spec, pw = port ? Math.min(100, bw * 0.24) : 0, fs = W < 520 ? 14 : 16;
  if (port) { c.save(); c.beginPath(); c.rect(bx + 8, by + 8, pw, bh - 16); c.clip(); c.fillStyle = 'rgba(255,255,255,.05)'; c.fillRect(bx + 8, by + 8, pw, bh - 16);
    critter(c, bx + 8 + pw / 2, by + bh - 14, pw * 1.05, port, { t, talk: d.tw.n < d.tw.s.length }); c.restore(); }
  const tx = bx + 18 + pw, tw = bw - 36 - pw; let ty = by + 22;
  if (d.cur && d.cur.who) { txt(c, d.cur.who, tx, ty, fs - 2, '#ffd23f', 'left', 900); ty += 20; }
  const lines = wrap(c, d.tw.s, tw, FONT(fs)); let left = Math.floor(d.tw.n); const lh = fs + 6;
  lines.forEach((l, i) => { if (left <= 0) return; txt(c, l.slice(0, left), tx, ty + i * lh, fs); left -= l.length + 1; });
  if (d.tw.n >= d.tw.s.length) {
    if (d.ask) { const n = d.ask.opts.length, ow = Math.min(150, tw / n); d.ask.opts.forEach((o, i) => { const x = tx + i * ow + 18, y = by + bh - 20; txt(c, o, x, y, fs, i === d.sel ? '#fff' : '#a89f8a', 'left', i === d.sel ? 900 : 700); if (i === d.sel) soul(c, x - 11, y, t); }); }
    else if (Math.sin(t * 6) > -0.3) { c.fillStyle = '#ffd23f'; const ax = bx + bw - 22, ay = by + bh - 18; c.beginPath(); c.moveTo(ax - 6, ay - 4); c.lineTo(ax + 6, ay - 4); c.lineTo(ax, ay + 3); c.fill(); }
  }
}
function drawMenu(c, t) {
  const m = menu, st = stats(), fs = G.W < 520 ? 14 : 16, x = 12, y = G.top + 42, w = Math.min(G.W - 24, 360);
  panel(c, x, y, 130, 120); ['BAG', 'STATS', 'CLOSE'].forEach((s, i) => { const yy = y + 28 + i * 30; txt(c, s, x + 36, yy, fs, m.page === 'main' && i === m.sel ? '#fff' : '#bfb6a0', 'left', 900); if (i === m.sel && m.page === 'main') soul(c, x + 20, yy, t); });
  if (m.page === 'items') { const h = 44 + S.items.length * 26 + 50; panel(c, x, y + 128, w, h);
    S.items.forEach((id, i) => { const yy = y + 128 + 26 + i * 26; txt(c, ITEMS[id].n, x + 36, yy, fs, i === m.isel ? '#fff' : '#bfb6a0', 'left', i === m.isel ? 900 : 700); if (i === m.isel) soul(c, x + 20, yy, t); });
    const it = ITEMS[S.items[m.isel]]; if (it) wrap(c, it.d, w - 32, FONT(fs - 3)).forEach((l, i) => txt(c, l, x + 16, y + 128 + h - 38 + i * 16, fs - 3, '#8fd0ff')); }
  if (m.page === 'stats') { panel(c, x, y + 128, w, 210); const L = [`LV ${S.lv}`, `HP ${S.hp} / ${st.maxhp}`, `ATK ${st.atk}   DEF ${st.def}`, `EXP ${S.exp}   NEXT ${EXP_LV[S.lv] != null ? EXP_LV[S.lv] - S.exp : '-'}`, `GLINTS ${S.gold}`, `WEAPON ${S.weapon ? ITEMS[S.weapon].n : 'Bare hands'}`, `ARMOR ${S.armor ? ITEMS[S.armor].n : 'Old cloak'}`, `FRIENDS MADE ${S.spares}`];
    L.forEach((s, i) => txt(c, s, x + 18, y + 128 + 24 + i * 23, fs - 1, i === 7 ? '#ffd23f' : '#f4ead2', 'left', 700)); }
  if (m.msg) { panel(c, x, G.H - touchInset() - 70, Math.min(G.W - 24, 520), 56); txt(c, m.msg.slice(0, 60), x + 16, G.H - touchInset() - 42, fs - 2); }
}
function drawShop(c, t) {
  const list = SHOPS[shop.id], fs = G.W < 520 ? 14 : 16, w = Math.min(G.W - 20, 460), x = (G.W - w) / 2, y = G.top + 40, h = 70 + (list.length + 1) * 28 + 70;
  panel(c, x, y, w, h); txt(c, shop.id === 'mira' ? 'Cap & Kettle' : "Shellby's Curiosities", x + 18, y + 24, fs + 2, '#ffd23f', 'left', 900); txt(c, `${S.gold} glints`, x + w - 18, y + 24, fs, '#ffd23f', 'right', 800);
  [...list, 'leave'].forEach((id, i) => { const yy = y + 60 + i * 28, sel = i === shop.sel; const nm = id === 'leave' ? 'Leave' : ITEMS[id].n; txt(c, nm, x + 40, yy, fs, sel ? '#fff' : '#bfb6a0', 'left', sel ? 900 : 700);
    if (id !== 'leave') txt(c, ITEMS[id].price + 'g', x + w - 20, yy, fs, S.gold >= ITEMS[id].price ? '#f4ead2' : '#7a6a6a', 'right', 800); if (sel) soul(c, x + 22, yy, t); });
  const it = ITEMS[list[shop.sel]]; const yb = y + 60 + (list.length + 1) * 28; if (it) wrap(c, it.d, w - 36, FONT(fs - 3)).forEach((l, i) => txt(c, l, x + 18, yb + i * 16, fs - 3, '#8fd0ff'));
  txt(c, shop.msg, x + 18, y + h - 20, fs - 2, '#f4ead2');
}
function drawTitle(c, t) {
  const W = G.W, H = G.H; const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1a0f2e'); g.addColorStop(0.55, '#2a1530'); g.addColorStop(1, '#0a0610'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  // cave silhouettes
  c.fillStyle = '#0d0818'; c.beginPath(); c.moveTo(0, H); for (let i = 0; i <= 12; i++) c.lineTo(i / 12 * W, H * 0.72 + Math.sin(i * 1.7) * 30 + (i % 3) * 14); c.lineTo(W, H); c.fill();
  c.fillStyle = '#140c22'; c.beginPath(); c.moveTo(0, 0); for (let i = 0; i <= 14; i++) c.lineTo(i / 14 * W, 60 + Math.abs(Math.sin(i * 2.3)) * 70); c.lineTo(W, 0); c.fill();
  for (let i = 0; i < 40; i++) { const x = (i * 71.3 + Math.sin(t * 0.7 + i) * 20) % W, y = H - ((t * (18 + i % 7 * 6) + i * 37) % H); c.fillStyle = i % 2 ? 'rgba(255,140,40,.7)' : 'rgba(255,210,90,.6)'; c.fillRect(x, y, 2 + i % 3, 2 + i % 3); }
  const cx = W / 2, cy = H * 0.5; glow(c, cx, cy - 40, Math.min(W, H) * 0.45, 'rgba(255,150,60,.28)');
  hero(c, cx, cy + 30, Math.min(150, H * 0.2), 'down', t, false);
  critter(c, cx - Math.min(150, W * 0.3), cy + 30, Math.min(90, H * 0.12), ENEMIES.moth.spec, { t, mood: 'happy' }); critter(c, cx + Math.min(150, W * 0.3), cy + 30, Math.min(90, H * 0.12), ENEMIES.shroomlet.spec, { t: t + 1, mood: 'happy' });
  const fs = Math.min(64, W / 8.5); c.save(); c.font = FONT(fs, 900); c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#3a1406'; c.fillText('EMBER HOLLOW', cx + 3, G.top + 40 + fs / 2 + 4); const tg = c.createLinearGradient(0, G.top + 40, 0, G.top + 40 + fs); tg.addColorStop(0, '#fff2b0'); tg.addColorStop(0.6, '#ffb347'); tg.addColorStop(1, '#ff6a1a'); c.fillStyle = tg; c.fillText('EMBER HOLLOW', cx, G.top + 40 + fs / 2); c.restore();
  txt(c, 'a tiny lantern, a big dark, lots of new friends', cx, G.top + 52 + fs, Math.min(15, W / 28), '#cfb8a0', 'center', 700);
  if (G.state !== 'play' || mode !== 'title') return;
  const opts = titleOpts(), sv = loadSave(), my = H - touchInset() - 40 - opts.length * 34;
  opts.forEach((o, i) => { const y = my + i * 34; txt(c, o, cx, y, 20, i === titleSel ? '#fff' : '#a89f8a', 'center', 900); if (i === titleSel) { soul(c, cx - 80, y, t); soul(c, cx + 80, y, t); } });
  if (sv) txt(c, `Saved: LV ${sv.lv} · ${ROOMS[sv.room].name} · ${sv.spares} friends`, cx, my + opts.length * 34 + 4, 12, '#8a83a0', 'center', 700);
  const es = endingsSeen(); if (es.length) txt(c, `Endings found: ${es.length} / 3`, cx, my - 34, 12, '#ffd23f', 'center', 800);
}
function drawEnding(c, t) {
  const W = G.W, H = G.H, k = ending.kind, cx = W / 2, cy = H * 0.42;
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, k === 'cold' ? '#16141c' : '#3a1a10'); g.addColorStop(1, '#0a0606'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  const fireR = Math.min(W, H) * (k === 'cold' ? 0.3 : 0.6); glow(c, cx, cy, fireR, k === 'cold' ? 'rgba(255,120,40,.22)' : 'rgba(255,150,50,.55)');
  for (let i = 0; i < 12; i++) { const fx = cx + (i - 5.5) * 9, h = 60 + Math.sin(t * 8 + i * 1.3) * 16 + (6 - Math.abs(i - 5.5)) * 9; c.fillStyle = i % 2 ? '#ff7a1a' : '#ffc14a'; c.beginPath(); c.moveTo(fx - 12, cy + 30); c.quadraticCurveTo(fx, cy + 30 - h, fx + 12, cy + 30); c.fill(); }
  c.fillStyle = '#4a3434'; rr(c, cx - 70, cy + 26, 140, 16, 6); c.fill();
  if (k !== 'cold') { const fr = [ENEMIES.smolder.spec, NPCS.nana.spec, NPCS.mira.spec, NPCS.sprig.spec, ...(S.flags.thistle === 'spared' ? [ENEMIES.thistle.spec] : []), ...(S.flags.brine === 'spared' ? [ENEMIES.brine.spec] : []), NPCS.soot.spec, NPCS.tumble.spec, ENEMIES.moth.spec, ENEMIES.pup.spec, ENEMIES.croak.spec];
    const n = k === 'warm' ? fr.length : Math.max(4, fr.length - Math.min(6, S.kills));
    for (let i = 0; i < n; i++) { const a = Math.PI * (0.08 + 0.84 * (i / (n - 1))), rx = Math.min(W * 0.44, 330), x = cx + Math.cos(a) * rx * (i % 2 ? 0.75 : 1), y = cy + 70 + Math.sin(a) * 30 + (i % 2) * 40; critter(c, x, y, i === 0 ? 140 : 70, fr[i], { t: t + i, mood: 'happy' }); } }
  hero(c, cx, cy + 130, 80, 'up', t, false);
}

// ---------------- main loop ----------------
function update(G0, dt, t) {
  musicTick(); if (!S && mode !== 'title') return;
  if (S) S.time += dt;
  if (banner) banner.t += dt; fadeA = Math.max(0, fadeA - dt * 3);
  if (dlg && dlg.tw.n < dlg.tw.s.length) { const n0 = Math.floor(dlg.tw.n); dlg.tw.n = Math.min(dlg.tw.s.length, dlg.tw.n + dt * 52); if (Math.floor(dlg.tw.n) !== n0 && n0 % 2 === 0 && dlg.tw.s[n0] !== ' ') blip(); }
  if (mode === 'battle') { battle.update(dt, t); return; }
  if (mode === 'trans') { trans.t += dt; if (trans.t > 0.7) { mode = 'battle'; battle.start(trans.id, { area: room().area }); trans = null; } return; }
  if (mode === 'ending') { ending.t += dt; return; }
  if (mode !== 'world') return;
  if (fadeT) { fadeT.t += dt; if (fadeT.t > 0.18 && fadeT.go) { fadeT.go(); fadeT.go = null; cam.snap = true; } if (fadeT.t > 0.36) fadeT = null; moving = false; return; }
  moving = false; if (dlg || menu || shop) return;
  let dx = (held('right') ? 1 : 0) - (held('left') ? 1 : 0), dy = (held('down') ? 1 : 0) - (held('up') ? 1 : 0);
  if (dx || dy) {
    if (dx && dy) { dx *= 0.7071; dy *= 0.7071; } S.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    const sp = (held('run') ? 5.6 : 3.7) * dt; let mv = 0;
    if (dx && !blocked(S.x + dx * sp, S.y)) { S.x += dx * sp; mv += Math.abs(dx * sp); }
    if (dy && !blocked(S.x, S.y + dy * sp)) { S.y += dy * sp; mv += Math.abs(dy * sp); }
    if (mv > 0) { moving = true; walkT += dt * (held('run') ? 1.4 : 1); stepAcc += mv;
      if (stepAcc >= 1) { stepAcc -= 1; const ch = tileAt(Math.floor(S.x), Math.floor(S.y - 0.2)); const r = room();
        if (ch === ',' && r.enc && !testNoEnc && --S.encT <= 0) { S.encT = 12 + Math.floor(Math.random() * 11); const pool = r.pool || AREAS[r.area].pool; startBattle(pool[Math.floor(Math.random() * pool.length)]); return; } } }
  }
  const ch = tileAt(Math.floor(S.x), Math.floor(S.y - 0.2)); if (/\d/.test(ch)) { goExit(ch); return; }
  bossCheck();
}
function draw(G2, c, t) {
  if (mode === 'title' || !S) { drawTitle(c, t); return; }
  if (mode === 'battle' && battle.active) { battle.draw(c, t); }
  else if (mode === 'ending') { drawEnding(c, t); }
  else { drawWorld(c, t); if (mode === 'trans' && trans) { const k = trans.t / 0.7; c.fillStyle = `rgba(0,0,0,${Math.min(1, k * 1.3)})`; c.fillRect(0, 0, G.W, G.H); if (k < 0.5) soul(c, G.W / 2, G.H / 2, t); } }
  if (menu) drawMenu(c, t); if (shop) drawShop(c, t); if (dlg) drawDialog(c, t);
  const fa = fadeT ? (fadeT.t < 0.18 ? fadeT.t / 0.18 : 1 - (fadeT.t - 0.18) / 0.18) : fadeA; if (fa > 0) { c.fillStyle = `rgba(0,0,0,${Math.min(1, fa)})`; c.fillRect(0, 0, G.W, G.H); }
  if (mode === 'dead') { c.fillStyle = 'rgba(0,0,0,.8)'; c.fillRect(0, 0, G.W, G.H); txt(c, 'Stay determined... no, stay WARM.', G.W / 2, G.H / 2, 16, '#ffb347', 'center', 800); }
}

// ---------------- touch pad (d-pad + A/B) ----------------
function buildPad() {
  if (!TOUCH || document.getElementById('ehpad')) return;
  const st = document.createElement('style'); st.textContent = `.eh-pad{justify-content:space-between;align-items:flex-end}.eh-pad .dp{display:grid;grid-template-columns:repeat(3,56px);grid-template-rows:repeat(3,52px);gap:4px;pointer-events:auto}
.eh-pad button{width:56px!important;height:52px!important;font-size:20px!important;border-radius:14px!important}.eh-pad .ab{display:flex;gap:12px;align-items:flex-end;pointer-events:auto;padding-bottom:20px}
.eh-pad .ab button{width:68px!important;height:68px!important;border-radius:50%!important;font-size:24px!important}.eh-pad .ab .a{background:rgba(255,122,26,.9)!important;color:#1a0a00!important;margin-bottom:34px}`;
  document.head.appendChild(st);
  const p = document.createElement('div'); p.className = 'pad eh-pad'; p.id = 'ehpad';
  p.innerHTML = `<div class="dp"><span></span><button data-k="up">▲</button><span></span><button data-k="left">◀</button><span></span><button data-k="right">▶</button><span></span><button data-k="down">▼</button><span></span></div><div class="ab"><button data-k="back" class="b">B</button><button data-k="ok" class="a">A</button></div>`;
  document.body.appendChild(p);
  p.querySelectorAll('button').forEach(b => { const k = b.dataset.k;
    const dn = e => { e.preventDefault(); b.classList.add('down'); if (DIRS[k]) padHeld.add(k); input(k); };
    const up = e => { e.preventDefault(); b.classList.remove('down'); padHeld.delete(k); };
    b.addEventListener('pointerdown', dn); b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up); });
}

G = game2d({
  id: 'emberhollow', title: 'Ember Hollow', useR: true, bg: '#0a0610',
  keys: '[WASD] / [Arrows] move · [Z] / [Enter] talk + confirm · [X] / [Shift] back · [C] bag · hold [Shift] run',
  howto: 'A cozy story RPG. Carry the last ember through the Hollow, talk to everyone, and relight the Great Hearth. In battles, ACT kindly to calm critters, then pick MERCY to spare them, or FIGHT. Dodge with your little flame. Save at glowing Hearthlights. Arrows/WASD move, Z/Enter confirm, X/Shift back, C bag, M music. Phones: pad + A/B.',
  init(G0) { G = G0; buildPad();
    G.onPress(k => { if (k === 'act' || k === 'use') input('ok'); else if (k === 'dash') input('back', 'shift'); else if (DIRS[k]) input(k); });
    G.onTap((x, y) => { if (dlg || mode === 'title') input('ok'); });
  },
  onKey(G0, e) { if (e.repeat) return; if (e.code === 'KeyZ') input('ok'); else if (e.code === 'KeyX' || e.code === 'Backspace') { e.preventDefault(); input('back'); } else if (e.code === 'KeyC') input('menu'); },
  start(G0) { G = G0; S = null; mode = 'title'; dlg = null; menu = null; shop = null; trans = null; ending = null; banner = null; titleSel = 0; fadeA = 1; music('title'); G.setScore(0); },
  update, draw,
});

// ---------------- test hooks (read by the automated tests) ----------------
Object.defineProperty(window, '__dbg', { configurable: true, get: () => ({ mode, room: S && S.room, area: S && room().area, hp: S && S.hp, maxhp: S && stats().maxhp, lv: S && S.lv, exp: S && S.exp, gold: S && S.gold, kills: S && S.kills, spares: S && S.spares, flags: S && S.flags, items: S && S.items.slice(), x: S && +S.x.toFixed(2), y: S && +S.y.toFixed(2), dlg: !!dlg, ask: !!(dlg && dlg.ask), menu: !!menu, shop: !!shop, titleSel, titleOpts: mode === 'title' ? titleOpts() : null, ending: ending && ending.kind, saved: !!loadSave(), battle: battle.B ? { id: battle.B.id, phase: battle.B.phase, mercy: battle.B.mercy, hp: battle.B.hp, turn: battle.B.turn, sel: battle.B.sel, sub: battle.B.sub ? battle.B.sub.items : null, subSel: battle.B.subSel } : null }) });
window.__ehTest = {
  warp(id, x, y) { if (!S) { S = newState(); mode = 'world'; } dlg = null; enterRoom(id, x, y); cam.snap = true; },
  battle(id) { dlg = null; startBattle(id); }, noEnc(v = true) { testNoEnc = v; }, god(v = true) { testGod = v; },
  set(o) { Object.assign(S, o); updScore(); }, flags(o) { Object.assign(S.flags, o); }, ending(k) { startEnding(k); },
};
