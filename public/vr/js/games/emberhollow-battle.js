// Ember Hollow — battle screen: FIGHT / ACT / ITEM / MERCY, timing-bar attacks, kindness meter + spare,
// and the dodge box where you steer a little flame through each enemy's own bullet patterns.
import { rr, shade } from '../vr2d.js?v=1';
import { critter, soul, icon, panel, txt, wrap, FONT, hpBar, glow } from './emberhollow-art.js?v=1';
import { ENEMIES, AREAS } from './emberhollow-data.js?v=1';

const BTN = ['FIGHT', 'ACT', 'ITEM', 'MERCY'], BTNK = ['fight', 'act', 'item', 'mercy'], BTNC = ['#ff8a3a', '#ffd23f', '#5fe07a', '#ff6fae'];
const rnd = (a, b) => a + Math.random() * (b - a), pk = a => a[Math.floor(Math.random() * a.length)];
const tri = x => { const f = x - Math.floor(x); return f < 0.5 ? f * 4 - 1 : 3 - f * 4; };

// ---------------- bullet patterns (box-local coords: 0..bw, 0..bh; so = soul) ----------------
function edgeSpawn(bw, bh) { const e = Math.floor(Math.random() * 4); return e === 0 ? [rnd(0, bw), -8] : e === 1 ? [rnd(0, bw), bh + 8] : e === 2 ? [-8, rnd(0, bh)] : [bw + 8, rnd(0, bh)]; }
const PAT = {
  rain(s, dt, L, bw, bh, so, add) { if ((s.a -= dt) <= 0) { s.a = 0.3 / (1 + L); add({ k: 'drop', x: rnd(4, bw - 4), y: -8, vy: 105 + 70 * L, r: 4 }); } },
  flutter(s, dt, L, bw, bh, so, add) { if ((s.a -= dt) <= 0) { s.a = 0.3 / (1 + L * 0.8); add({ k: 'dust', x: rnd(0, bw), y: -6, vy: 48 + 30 * L, r: 4, sway: 46, sf: 3, ph: rnd(0, 6) }); } },
  pebbles(s, dt, L, bw, bh, so, add) { if ((s.a -= dt) <= 0) { s.a = 0.6 / (1 + L * 0.7); const l = Math.random() < 0.5; add({ k: 'pebble', x: l ? -6 : bw + 6, y: rnd(8, bh * 0.4), vx: (l ? 1 : -1) * rnd(70, 120), vy: -30, g: 260, bounce: 1, r: 5, life: 6 }); } },
  zigzag(s, dt, L, bw, bh, so, add) { if ((s.a -= dt) <= 0) { s.a = 0.5 / (1 + L * 0.7); const l = Math.random() < 0.5, y = rnd(16, bh - 16); add({ k: 'leaf', x: l ? -8 : bw + 8, y, y0: y, vx: (l ? 1 : -1) * (85 + 40 * L), zig: 24, zf: 1.5, r: 5 }); } },
  homing(s, dt, L, bw, bh, so, add) { if ((s.a -= dt) <= 0) { s.a = 0.95 / (1 + L * 0.6); const [x, y] = edgeSpawn(bw, bh); add({ k: 'spark', x, y, sp: 72 + 30 * L, home: 2.2, life: 3.3, r: 4.5 }); } },
  rings(s, dt, L, bw, bh, so, add) { if ((s.a -= dt) <= 0) { s.a = 1.25 / (1 + L * 0.5); const cx = rnd(20, bw - 20), cy = rnd(10, bh * 0.45), n = 7 + Math.round(L * 4), o = rnd(0, 6);
      add({ k: 'puff', x: cx, y: cy, warn: 0.45, act: 0, r: 0, after: () => { for (let i = 0; i < n; i++) { const a = o + i / n * Math.PI * 2; add({ k: 'spore', x: cx, y: cy, vx: Math.cos(a) * (62 + 20 * L), vy: Math.sin(a) * (62 + 20 * L), r: 4, life: 4 }); } } }); } },
  spores(s, dt, L, bw, bh, so, add) { if ((s.a -= dt) <= 0) { s.a = 0.9 / (1 + L * 0.5); const cx = rnd(10, bw - 10), cy = rnd(10, bh - 10), n = 6, o = rnd(0, 6);
      add({ k: 'puff', x: cx, y: cy, warn: 0.6, act: 0, r: 0, after: () => { for (let i = 0; i < n; i++) { const a = o + i / n * Math.PI * 2; add({ k: 'spore', x: cx, y: cy, vx: Math.cos(a) * 52, vy: Math.sin(a) * 52, r: 4, life: 3.5 }); } } }); } },
  drops(s, dt, L, bw, bh, so, add) { if ((s.a -= dt) <= 0) { s.a = 0.42 / (1 + L * 0.7); add({ k: 'drop', x: rnd(4, bw - 4), y: -8, vy: 95 + 50 * L, r: 4.5, floor: b => { add({ k: 'drop', x: b.x, y: bh - 5, vx: -60, vy: -60, g: 200, r: 3, life: 1.2 }); add({ k: 'drop', x: b.x, y: bh - 5, vx: 60, vy: -60, g: 200, r: 3, life: 1.2 }); } }); } },
  hops(s, dt, L, bw, bh, so, add) { if ((s.a -= dt) <= 0) { s.a = 0.85 / (1 + L * 0.5); const l = Math.random() < 0.5, x = l ? 0 : bw, y = bh, tf = 1.15, g = 300;
      add({ k: 'mallow', x, y, vx: (so.x - x) / tf, vy: -(g * tf) / 2 + (so.y - y) / tf, g, r: 8, life: 3 }); } },
  lasers(s, dt, L, bw, bh, so, add) { if ((s.a -= dt) <= 0) { s.a = 1.15 / (1 + L * 0.4); s.h = !s.h; add({ k: 'laser', horiz: s.h, pos: s.h ? Math.max(8, Math.min(bh - 8, so.y + rnd(-14, 14))) : Math.max(8, Math.min(bw - 8, so.x + rnd(-14, 14))), warn: 0.8, act: 0.35, th: 14, r: 0 }); } },
  bubbles(s, dt, L, bw, bh, so, add) { if ((s.a -= dt) <= 0) { s.a = 0.55 / (1 + L * 0.6); add({ k: 'bubble', x: rnd(10, bw - 10), y: bh + 8, vy: -(42 + 20 * L), r: 8, sway: 30, sf: 2.5, ph: rnd(0, 6), popAt: rnd(1.4, 2.6), pop: b => { for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; add({ k: 'drop', x: b.x, y: b.y, vx: Math.cos(a) * 70, vy: Math.sin(a) * 70, r: 3, life: 1.6 }); } } }); } },
  embers(s, dt, L, bw, bh, so, add) { if ((s.a -= dt) <= 0) { s.a = 0.26 / (1 + L * 0.7); add({ k: 'ember', x: rnd(0, bw), y: -6, vy: 85 + 50 * L, r: 4, homeX: 26 }); } },
  quills(s, dt, L, bw, bh, so, add) { if ((s.a -= dt) <= 0) { s.a = 0.55 / (1 + L * 0.6); const [x, y] = edgeSpawn(bw, bh), a = Math.atan2(so.y - y, so.x - x), v = 145 + 40 * L; add({ k: 'quill', x, y, hold: 0.4, vx: Math.cos(a) * v, vy: Math.sin(a) * v, ang: a, r: 4 }); } },
  rolls(s, dt, L, bw, bh, so, add) { if ((s.a -= dt) <= 0) { s.a = 1.35 / (1 + L * 0.4); const d = Math.random() < 0.5 ? 1 : -1; add({ k: 'ball', x: d > 0 ? -16 : bw + 16, y: Math.max(14, Math.min(bh - 14, so.y)), vx: d * (220 + 60 * L), hold: 0.65, r: 12, row: 1, life: 3 }); } },
  waves(s, dt, L, bw, bh, so, add) { if ((s.a -= dt) <= 0) { s.a = 1.5 / (1 + L * 0.3); const gy = rnd(30, bh - 30), d = (s.n = (s.n || 0) + 1) % 2 ? 1 : -1; for (let y = 6; y < bh; y += 14) if (Math.abs(y - gy) > 27) add({ k: 'wave', x: d > 0 ? -8 : bw + 8, y, vx: d * (80 + 20 * L), r: 5, life: 5 }); } },
  claws(s, dt, L, bw, bh, so, add) { if ((s.a -= dt) <= 0) { s.a = 1.25 / (1 + L * 0.3); const w = 50, x0 = Math.max(0, Math.min(bw - w, so.x - w / 2 + rnd(-30, 30))); add({ k: 'claw', x0, w, gy: rnd(28, bh - 28), gh: 48, warn: 0.75, act: 0.4, r: 0 }); } },
  notes(s, dt, L, bw, bh, so, add) { if ((s.a -= dt) <= 0) { s.a = 0.42 / (1 + L * 0.5); const y = rnd(12, bh - 12); add({ k: 'note', x: bw + 8, y, y0: y, vx: -(78 + 30 * L), zig: 18, zf: 1.1, r: 5 }); } },
  firerain(s, dt, L, bw, bh, so, add) { PAT.embers(s, dt, L * 0.6, bw, bh, so, add); if ((s.b = (s.b ?? 0.8) - dt) <= 0) { s.b = 1.5 / (1 + L * 0.4); add({ k: 'fireball', x: rnd(16, bw - 16), y: -10, vy: 120, r: 9, floor: b => { for (let i = 0; i < 6; i++) { const a = Math.PI + i / 5 * Math.PI; add({ k: 'ember', x: b.x, y: bh - 6, vx: Math.cos(a) * 90, vy: Math.sin(a) * 120, g: 160, r: 3.5, life: 2 }); } } }); } },
  combo(s, dt, L, bw, bh, so, add) { const sub = ['rings', 'lasers', 'homing', 'firerain'][Math.floor(s.t / 1.8) % 4]; s[sub] = s[sub] || { a: 0.1, t: 0 }; s[sub].t += dt; PAT[sub](s[sub], dt, L, bw, bh, so, add); },
};

export function createBattle(api) {
  let B = null;
  let G = api.G; const R = {};
  function layout() {
    const W = G.W, H = G.H, top = G.top + 6, bottom = H - (api.touch() ? 214 : 46);
    R.small = W < 520; R.fs = R.small ? 14 : 16;
    R.btnH = R.small ? 40 : 44; R.btnY = bottom - R.btnH;
    const bw = Math.min(W - 24, 600), bx = (W - bw) / 2; R.btnW = (bw - 3 * 8) / 4; R.btnX = bx;
    R.hudY = R.btnY - 18;
    const mh = Math.max(104, Math.min(150, (bottom - top) * 0.36));
    R.mb = { x: bx, y: R.hudY - 14 - mh, w: bw, h: mh };
    const dw = Math.min(bw, B && B.e.boss ? 270 : 230), dh = Math.min(mh + 30, 180);
    R.db = { x: (W - dw) / 2, y: R.mb.y + R.mb.h - dh, w: dw, h: dh };
    R.eTop = top; R.eBot = R.mb.y - 26; R.eSize = Math.max(70, Math.min(B && B.e.boss ? 190 : 150, (R.eBot - R.eTop) * 0.72));
    R.ex = W / 2; R.ey = R.eBot - 4;
  }
  const canSpare = () => B.mercy >= 100 && (!B.e.boss || B.turn >= (B.e.minTurns || 0));
  function setText(s) { B.tw = { s, n: 0 }; }
  function msg(lines, next) { B.phase = 'msg'; B.lines = lines.filter(Boolean); B.li = 0; B.next = next; setText(B.lines[0]); }
  function toMenu() { B.phase = 'menu'; setText(B.flav); }
  function start(id, opts = {}) {
    G = api.G;
    const e = ENEMIES[id];
    B = { id, e, hp: e.hp, hpShow: e.hp, mercy: 0, turn: 0, used: {}, phase: 'menu', sel: 0, subSel: 0, bul: [], so: { x: 0, y: 0 }, inv: 0, t: 0, hit: 0, deadT: -1, sparedT: -1, pdead: -1, area: opts.area || 0, box: null, pt: 0, intro: 0 };
    B.flav = e.boss ? `* ${e.n} blocks the way!` : `* ${e.n} ${pk(['draws near!', 'bumps into you!', 'pops out of the moss!'])}`;
    setText(B.flav); layout(); B.box = { ...R.mb }; api.music(e.song || 'battle');
  }
  function choose(i) {
    const e = B.e; api.sfx('select');
    if (i === 0) { B.phase = 'aim'; B.aim = { p: 0, done: false, t: 0 }; return; }
    if (i === 1) { B.phase = 'sub'; B.subSel = 0; B.sub = { items: ['Check', ...e.acts.map(a => a.n)], pick: doAct }; return; }
    if (i === 2) { const names = api.itemNames(); if (!names.length) { msg(['* Your bag is empty.'], toMenu); return; } B.phase = 'sub'; B.subSel = 0; B.sub = { items: names, pick: j => { const lines = api.useItem(j); api.sfx('power'); msg(lines, enemyTurn); } }; return; }
    B.phase = 'sub'; B.subSel = 0; B.sub = { items: e.boss ? ['Spare'] : ['Spare', 'Flee'], spare: true, pick: j => j === 0 ? spare() : flee() };
  }
  function doAct(j) {
    const e = B.e;
    if (j === 0) { msg(['* ' + e.check], toMenu); return; }
    const a = e.acts[j - 1], cnt = B.used[a.n] || 0; let gain, text;
    if (a.need && !B.used[a.need]) { gain = 0; text = a.fail; }
    else if (a.once && cnt) { gain = 0; text = `You already did that. ${e.n} remembers.`; }
    else if (a.friends) { const f = api.friends(); gain = Math.min(45, 8 + f.n * 6); text = f.n ? `You tell him about everyone you befriended: ${f.names}. They are all waiting by the cold Hearth.` : 'You try to tell him about your friends... but you could not think of anyone.'; if (cnt) gain = Math.round(gain / 2); }
    else { gain = cnt ? Math.round(a.m / 2) : a.m; text = a.t; }
    if (!(a.need && !B.used[a.need])) B.used[a.n] = cnt + 1;
    const lines = ['* ' + text];
    if (gain > 0) { const was = B.mercy; B.mercy = Math.min(100, B.mercy + gain); api.sfx(B.mercy >= 100 ? 'power' : 'combo'); G.fx.pop('+' + gain + ' calm', R.ex, R.ey - R.eSize * 0.9, '#ffd23f'); G.fx.burst(R.ex, R.ey - R.eSize * 0.5, ['#ffd23f', '#ff9fd0', '#fff'], 14, { speed: 160, gravity: -60, size: 5 });
      if (B.mercy >= 100 && was < 100) lines.push(e.boss && B.turn + 1 < (e.minTurns || 0) ? `* ${e.n} is softening... just a little longer.` : `* ${e.n} seems calm now. You could SPARE it.`); }
    msg(lines, enemyTurn);
  }
  function spare() {
    const e = B.e;
    if (!canSpare()) { msg([`* ${e.n} isn't ready to go yet.` + (B.mercy >= 100 ? ' Keep going a little longer!' : ' Try ACTing kindly first.')], enemyTurn); return; }
    B.sparedT = 0; api.sfx('win'); G.fx.burst(R.ex, R.ey - R.eSize * 0.5, ['#ffd23f', '#fff', '#ff9fd0', '#7cf3ff'], 40, { speed: 240, gravity: -80, size: 6 }); G.fx.flash('#fff6c8', 0.3);
    const gold = e.boss ? e.gold : Math.ceil(e.gold / 2) + 1;
    msg([e.boss ? '* ' + e.spare : `* You spared ${e.n}! It wanders off happily.`, gold ? `* You got ${gold} glints.` : ''], () => finish('spare', { gold }));
  }
  function flee() { if (Math.random() < 0.75) { api.sfx('dash'); msg(['* You slipped away into the dark.'], () => finish('flee', {})); } else msg(['* You tried to run, but tripped over your cloak!'], enemyTurn); }
  function strike() {
    const e = B.e, a = B.aim; a.done = true; a.t = 0;
    const acc = 1 - Math.abs(a.p - 0.5) * 2, st = api.stats();
    let dmg = Math.max(1, Math.round((st.atk - e.def) * (0.45 + acc * 1.35) * rnd(0.9, 1.1))); const crit = acc > 0.9; if (crit) dmg = Math.round(dmg * 1.25);
    a.dmg = dmg; B.hp = Math.max(0, B.hp - dmg); B.hit = 0.6; B.mercy = Math.max(0, B.mercy - 15);
    api.sfx('hit'); G.fx.shake(crit ? 1.4 : 0.8); G.fx.buzz(30); G.fx.pop((crit ? 'CRIT ' : '') + dmg, R.ex + rnd(-20, 20), R.ey - R.eSize * 0.95, crit ? '#ffd23f' : '#ff5a5a');
    G.fx.burst(R.ex, R.ey - R.eSize * 0.5, ['#fff', '#ffb36a'], 12, { speed: 200 });
  }
  function kill() {
    const e = B.e; B.deadT = 0; api.sfx('boom'); G.fx.shake(1.2);
    msg([e.boss ? '* ' + e.killLine : `* ${e.n}'s glow went out...`, e.exp || e.gold ? `* You got ${e.exp} EXP and ${e.gold} glints.` : ''], () => finish('kill', { exp: e.exp, gold: e.gold }));
  }
  function finish(res, info) { const id = B.id; B = null; api.end(res, Object.assign({ id }, info)); }
  function enemyTurn() {
    const e = B.e; B.phase = 'talk'; B.pt = 0;
    B.bubble = e.boss ? e.talk[Math.min(B.turn, e.talk.length - 1)] : (B.mercy >= 100 ? pk(['...', '*happy noises*', ':)']) : pk(e.talk));
  }
  function startDodge() {
    const e = B.e; B.phase = 'dodge'; B.pt = 0; B.bul = []; B.inv = 0;
    const k = e.boss ? e.pats[B.turn % e.pats.length] : pk(e.pats);
    const L = e.boss ? Math.min(1, 0.2 + B.turn * 0.13) : Math.min(0.6, 0.08 + B.area * 0.12) * (B.mercy >= 100 ? 0.5 : 1);
    B.pat = { k, s: { a: 0.25, t: 0 }, L, dur: e.boss ? 6.5 : 4.8 };
    B.so = { x: (R.db.w - 8) / 2, y: (R.db.h - 8) / 2 };
  }
  function endDodge() {
    const e = B.e; B.turn++; B.bul = []; B.phase = 'menu';
    const f = e.boss ? e.flavor[B.turn % e.flavor.length] : pk(e.flavor);
    B.flav = canSpare() ? `* ${e.n} looks calm and friendly.` : (B.mercy >= 100 && e.boss ? `* ${e.n} is almost ready to listen.` : '* ' + f);
    setText(B.flav);
  }
  function hurt() {
    if (api.god && api.god()) { B.inv = 0.9; return; }
    const st = api.stats(), dmg = Math.max(1, B.e.atk - Math.floor(st.def / 2)); const S = api.S();
    S.hp = Math.max(0, S.hp - dmg); B.inv = 0.9; api.sfx('hurt'); G.fx.shake(0.7); G.fx.flash('#ff3b3b', 0.18); G.fx.buzz(60);
    if (S.hp <= 0) { B.phase = 'pdead'; B.pdead = 0; api.music(null); api.sfx('lose'); }
  }
  function press(k) {
    G = api.G; if (!B || B.t < 0.5) return; const ph = B.phase;
    if (ph === 'menu') {
      if (k === 'left' || k === 'up') { B.sel = (B.sel + 3) % 4; api.sfx('tap'); }
      else if (k === 'right' || k === 'down') { B.sel = (B.sel + 1) % 4; api.sfx('tap'); }
      else if (k === 'ok') choose(B.sel);
    } else if (ph === 'sub') {
      const n = B.sub.items.length;
      if (k === 'up') B.subSel = (B.subSel + n - 1) % n; else if (k === 'down') B.subSel = (B.subSel + 1) % n;
      else if (k === 'left') B.subSel = Math.max(0, B.subSel - 4); else if (k === 'right') B.subSel = Math.min(n - 1, B.subSel + 4);
      else if (k === 'back') { B.phase = 'menu'; api.sfx('tap'); return; }
      else if (k === 'ok') { const j = B.subSel; api.sfx('select'); B.sub.pick(j); return; }
      api.sfx('tap');
    } else if (ph === 'aim') { if (k === 'ok' && !B.aim.done) strike(); else if (k === 'back' && !B.aim.done && B.aim.p < 0.15) B.phase = 'menu'; }
    else if (ph === 'msg') {
      if (k !== 'ok' && k !== 'back') return;
      if (B.tw.n < B.tw.s.length) { B.tw.n = B.tw.s.length; return; }
      if (k !== 'ok') return;
      if (++B.li < B.lines.length) { setText(B.lines[B.li]); api.sfx('tap'); } else { const nx = B.next; B.next = null; nx && nx(); }
    } else if (ph === 'talk') { if (k === 'ok' && B.pt > 0.35) startDodge(); }
  }
  function update(dt) {
    G = api.G; if (!B) return; layout(); B.t += dt; B.intro = Math.min(1, B.intro + dt * 2.5);
    if (B.tw && B.tw.n < B.tw.s.length) { const n0 = Math.floor(B.tw.n); B.tw.n = Math.min(B.tw.s.length, B.tw.n + dt * 55); if (Math.floor(B.tw.n) !== n0 && n0 % 3 === 0 && B.tw.s[n0] !== ' ') api.blip(B.phase === 'menu' ? 0.5 : 1); }
    B.hit = Math.max(0, B.hit - dt); B.hpShow += (B.hp - B.hpShow) * Math.min(1, dt * 6);
    if (B.deadT >= 0) B.deadT += dt; if (B.sparedT >= 0) B.sparedT += dt;
    const tgt = B.phase === 'dodge' || B.phase === 'pdead' ? R.db : R.mb, k = 1 - Math.exp(-dt * 14);
    for (const p of ['x', 'y', 'w', 'h']) B.box[p] += (tgt[p] - B.box[p]) * k;
    if (B.phase === 'aim') { const a = B.aim; if (!a.done) { a.p += dt / 1.25; if (a.p >= 1) { a.done = true; a.miss = true; a.t = 0; api.sfx('tap'); G.fx.pop('MISS', R.ex, R.ey - R.eSize, '#cfd6f5'); } }
      else if ((a.t += dt) > 0.85) { if (B.hp <= 0) kill(); else enemyTurn(); } }
    else if (B.phase === 'talk') { if ((B.pt += dt) > 2.2) startDodge(); }
    else if (B.phase === 'dodge') {
      B.pt += dt; const bw = R.db.w - 8, bh = R.db.h - 8, so = B.so;
      if (B.pt > 0.3) {
        const sp = api.held('slow') ? 70 : 135; let dx = (api.held('right') ? 1 : 0) - (api.held('left') ? 1 : 0), dy = (api.held('down') ? 1 : 0) - (api.held('up') ? 1 : 0);
        if (dx && dy) { dx *= 0.7071; dy *= 0.7071; } so.x = Math.max(6, Math.min(bw - 6, so.x + dx * sp * dt)); so.y = Math.max(6, Math.min(bh - 6, so.y + dy * sp * dt));
        const P = B.pat; P.s.t += dt; const add = b => { b.t = 0; b.vx = b.vx || 0; b.vy = b.vy || 0; B.bul.push(b); return b; };
        if (B.pt < P.dur) PAT[P.k](P.s, dt, P.L, bw, bh, so, add);
        B.inv = Math.max(0, B.inv - dt);
        for (let i = B.bul.length - 1; i >= 0; i--) {
          const b = B.bul[i]; b.t += dt; let live = true, hits = false;
          if (b.warn != null) { if (b.t >= b.warn && b.after) { b.after(); b.after = null; } if (b.t > b.warn + b.act) live = false;
            else if (b.t >= b.warn && b.act > 0) { if (b.k === 'laser') hits = b.horiz ? Math.abs(so.y - b.pos) < b.th / 2 + 2 : Math.abs(so.x - b.pos) < b.th / 2 + 2; else if (b.k === 'claw') hits = so.x > b.x0 - 3 && so.x < b.x0 + b.w + 3 && Math.abs(so.y - b.gy) > b.gh / 2 - 3; } }
          else if (b.hold && b.t < b.hold) { /* telegraph */ }
          else {
            if (b.home) { const sp2 = b.sp, a0 = Math.atan2(b.vy, b.vx), want = Math.atan2(so.y - b.y, so.x - b.x); let d = want - a0; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
              const a1 = (b.vx || b.vy) ? a0 + Math.max(-b.home * dt, Math.min(b.home * dt, d)) : want; b.vx = Math.cos(a1) * sp2; b.vy = Math.sin(a1) * sp2; }
            if (b.homeX) b.vx += Math.sign(so.x - b.x) * b.homeX * dt;
            b.vy += (b.g || 0) * dt; b.x += b.vx * dt; b.y += b.vy * dt;
            if (b.sway) b.x += Math.sin(b.t * b.sf + b.ph) * b.sway * dt;
            if (b.zig) b.y = b.y0 + tri(b.t * b.zf) * b.zig;
            if (b.bounce && b.y > bh - b.r) { b.y = bh - b.r; b.vy = -Math.abs(b.vy) * 0.72; }
            if (b.floor && b.y > bh - b.r) { b.floor(b); live = false; }
            if (b.popAt && b.t > b.popAt) { b.pop(b); live = false; }
            if (b.t > (b.life || 4.5) || b.x < -40 || b.x > bw + 40 || b.y < -40 || b.y > bh + 40) live = false;
            if (live && b.r) hits = Math.hypot(b.x - so.x, b.y - so.y) < b.r + 3.5;
          }
          if (hits && B.inv <= 0) { hurt(); if (b.r) live = false; if (B.phase !== 'dodge') break; }
          if (!live) B.bul.splice(i, 1);
        }
      }
      if (B.phase === 'dodge' && B.pt > P_DONE()) endDodge();
    } else if (B.phase === 'pdead') { if ((B.pdead += dt) > 1.8) { B.phase = 'gone'; finish('dead', {}); } }
  }
  const P_DONE = () => B.pat.dur + 0.9;

  // ---------------- drawing ----------------
  function draw(c, t) {
    G = api.G; if (!B) return; layout(); const W = G.W, H = G.H, e = B.e, ar = AREAS[B.area] || AREAS[0];
    // backdrop
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, ar.battleBg[1]); g.addColorStop(0.6, ar.battleBg[0]); g.addColorStop(1, '#05040a'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.save(); c.globalAlpha = 0.18; c.strokeStyle = ar.pal.accent; c.lineWidth = 1; const hz = R.ey + 4;
    for (let i = -10; i <= 10; i++) { c.beginPath(); c.moveTo(W / 2 + i * 26, hz); c.lineTo(W / 2 + i * 140, H); c.stroke(); }
    for (let j = 0; j < 6; j++) { const y = hz + Math.pow(j / 6, 1.6) * (H - hz) + ((t * 14) % 20) * (j / 6); c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); } c.restore();
    for (let i = 0; i < 26; i++) { const x = (i * 97.3 + t * (8 + i % 5 * 3)) % W, y = (i * 53.1 + Math.sin(t + i) * 12) % (R.eBot) + 10; c.fillStyle = i % 3 ? ar.pal.accent + '55' : '#ffffff44'; c.fillRect(x, y, 2 + i % 3, 2 + i % 3); }
    // enemy
    const shakeX = B.hit > 0 ? Math.sin(B.t * 70) * 8 * B.hit : 0;
    let alpha = 1, rise = 0; if (B.sparedT >= 0) { alpha = Math.max(0.15, 1 - B.sparedT * 0.5); rise = B.sparedT * 20; } if (B.deadT >= 0) alpha = Math.max(0, 1 - B.deadT * 0.8);
    if (alpha > 0) {
      glow(c, R.ex, R.ey - R.eSize * 0.45, R.eSize * 0.9, (e.spec.glow || ar.pal.accent) + '40');
      const mood = B.deadT >= 0 || B.hit > 0.2 ? 'hurt' : B.sparedT >= 0 || canSpare() ? 'happy' : e.boss ? (B.mercy < 35 ? 'angry' : B.mercy < 100 ? 'sad' : 'calm') : (B.mercy >= 50 ? 'calm' : '');
      critter(c, R.ex + shakeX, R.ey - rise, R.eSize * (0.6 + 0.4 * B.intro), e.spec, { t, mood, flash: B.hit > 0.4 ? 0.8 : B.deadT >= 0 ? Math.min(1, B.deadT) : 0, alpha, talk: B.phase === 'talk' });
      if (B.deadT >= 0 && B.deadT < 1.2 && Math.random() < 0.6) G.fx.burst(R.ex + rnd(-R.eSize * 0.3, R.eSize * 0.3), R.ey - rnd(0, R.eSize * 0.8), ['#9a90a8', '#5a5266', '#d0c8d8'], 2, { speed: 40, gravity: -120, size: 5, life: 1 });
    }
    // name + bars
    const nm = e.n; const nmY = Math.max(G.top + 10, R.ey - R.eSize * ((e.spec.hat || e.spec.cap || e.spec.horns || e.spec.antenna) ? 1.42 : 1.12) - 14);
    { const bw3 = Math.min(160, W * 0.4) + 34, bh3 = (B.hp < e.hp ? 34 : 24) + R.fs; c.fillStyle = 'rgba(12,8,20,.62)'; rr(c, W / 2 - bw3 / 2, nmY - R.fs - 2, bw3, bh3, 9); c.fill(); }
    txt(c, nm, W / 2, nmY, R.fs, canSpare() ? '#ffd23f' : '#f4ead2', 'center', 800);
    const bw2 = Math.min(160, W * 0.4);
    if (B.hp < e.hp) { hpBar(c, W / 2 - bw2 / 2, nmY + 11, bw2, 7, B.hpShow, e.hp, '#5fe07a', '#3a1420'); }
    hpBar(c, W / 2 - bw2 / 2, nmY + (B.hp < e.hp ? 21 : 11), bw2, 7, B.mercy, 100, '#ffd23f', '#2a2440');
    icon(c, 'mercy', W / 2 - bw2 / 2 - 10, nmY + (B.hp < e.hp ? 24.5 : 14.5), 9, '#ff6fae');
    // speech bubble
    if (B.phase === 'talk' && B.bubble) { c.font = FONT(R.fs - 1, 800); const lines = wrap(c, B.bubble, Math.min(170, W * 0.42), FONT(R.fs - 1, 800)); const lh = R.fs + 3, bwid = Math.min(190, W * 0.46), bh = lines.length * lh + 16;
      let bx = R.ex + R.eSize * 0.42, by = R.ey - R.eSize * 0.95; if (bx + bwid > W - 8) bx = W - 8 - bwid; by = Math.max(G.top + 4, by);
      c.fillStyle = '#fffdf4'; rr(c, bx, by, bwid, bh, 10); c.fill(); c.beginPath(); c.moveTo(bx + 4, by + bh * 0.6); c.lineTo(bx - 10, by + bh * 0.75); c.lineTo(bx + 6, by + bh * 0.85); c.fill();
      lines.forEach((l, i) => txt(c, l, bx + 10, by + 10 + lh / 2 + i * lh, R.fs - 1, '#1a1226', 'left', 800)); }
    // box
    const bx0 = B.box.x, by0 = B.box.y, bw0 = B.box.w, bh0 = B.box.h;
    panel(c, bx0, by0, bw0, bh0, '#f4ead2', 'rgba(6,5,12,.96)');
    c.save(); c.beginPath(); c.rect(bx0 + 4, by0 + 4, bw0 - 8, bh0 - 8); c.clip();
    const ph = B.phase, ix = bx0 + 16, iy = by0 + 16, iw = bw0 - 32;
    if (ph === 'menu' || ph === 'msg') { const lines = wrap(c, B.tw.s, iw, FONT(R.fs)); let left = Math.floor(B.tw.n); const lh = R.fs + 7;
      lines.forEach((l, i) => { if (left <= 0) return; const s = l.slice(0, left); left -= l.length + 1; txt(c, s, ix, iy + lh / 2 + i * lh, R.fs); });
      if (ph === 'msg' && B.tw.n >= B.tw.s.length && Math.sin(t * 6) > -0.3) { c.fillStyle = '#ffd23f'; c.beginPath(); const ax = bx0 + bw0 - 22, ay = by0 + bh0 - 18; c.moveTo(ax - 6, ay - 4); c.lineTo(ax + 6, ay - 4); c.lineTo(ax, ay + 3); c.fill(); } }
    else if (ph === 'sub') { const its = B.sub.items, cols = its.length > 4 ? 2 : 1, cw = iw / cols, lh = R.fs + 9;
      its.forEach((s, i) => { const col = Math.floor(i / 4), row = i % 4, x = ix + col * cw + 22, y = iy + lh / 2 + row * lh; const sel = i === B.subSel;
        const yel = B.sub.spare && i === 0 && canSpare(); txt(c, s, x, y, R.fs, yel ? '#ffd23f' : sel ? '#fff' : '#bfb6a0', 'left', sel ? 800 : 700); if (sel) soul(c, x - 12, y, t); }); }
    else if (ph === 'aim') { const a = B.aim, tx = ix, tw2 = iw, ty = by0 + bh0 / 2;
      for (let i = 0; i < 20; i++) { const f = 1 - Math.abs((i + 0.5) / 20 - 0.5) * 2; c.fillStyle = `hsl(${30 + f * 100},70%,${22 + f * 30}%)`; rr(c, tx + i * tw2 / 20 + 1, ty - 22, tw2 / 20 - 2, 44, 4); c.fill(); }
      c.strokeStyle = '#f4ead2'; c.lineWidth = 2; c.beginPath(); c.moveTo(tx + tw2 / 2, ty - 28); c.lineTo(tx + tw2 / 2, ty + 28); c.stroke();
      const cx = tx + a.p * tw2; c.fillStyle = a.done ? (Math.sin(t * 30) > 0 ? '#fff' : '#ffd23f') : '#fff'; rr(c, cx - 4, ty - 30, 8, 60, 3); c.fill();
      txt(c, a.done ? (a.miss ? 'MISS' : '') : 'Press Z / Enter to strike!', bx0 + bw0 / 2, by0 + bh0 - 14, R.fs - 3, '#bfb6a0', 'center'); }
    else if (ph === 'dodge' || ph === 'pdead' || ph === 'talk') {
      const ox = bx0 + 4, oy = by0 + 4;
      if (ph !== 'talk') { for (const b of B.bul) drawBullet(c, b, ox, oy, t, bw0 - 8, bh0 - 8);
        if (ph === 'pdead') { const k = B.pdead; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; c.fillStyle = i % 2 ? '#ff6a1a' : '#ffd23f'; c.globalAlpha = Math.max(0, 1 - k / 1.5); c.fillRect(ox + B.so.x + Math.cos(a) * k * 50 - 3, oy + B.so.y + Math.sin(a) * k * 50 - 3 + k * k * 20, 6, 6); } c.globalAlpha = 1; }
        else soul(c, ox + B.so.x, oy + B.so.y, t, B.inv > 0); }
    }
    c.restore();
    // HUD line
    const S = api.S(), st = api.stats(), hy = R.hudY;
    txt(c, `LV ${S.lv}`, R.btnX + 2, hy, R.fs, '#f4ead2', 'left', 800);
    const hx = R.btnX + (R.small ? 52 : 64); txt(c, 'HP', hx, hy, R.fs - 2, '#f4ead2', 'left', 800);
    const barW = Math.min(150, st.maxhp * 4); hpBar(c, hx + 28, hy - 7, barW, 14, S.hp, st.maxhp, S.hp / st.maxhp < 0.3 ? '#ff5a5a' : '#ffd23f', '#5a1420');
    txt(c, `${S.hp} / ${st.maxhp}`, hx + 36 + barW, hy, R.fs, '#f4ead2', 'left', 800);
    if (B.phase === 'dodge' && api.touch() === false) txt(c, 'hold Shift = careful', R.btnX + R.mb.w, hy, R.fs - 4, '#8a83a0', 'right');
    // buttons
    for (let i = 0; i < 4; i++) { const x = R.btnX + i * (R.btnW + 8), y = R.btnY, sel = i === B.sel && (B.phase === 'menu' || B.phase === 'sub' && B.sub && B.sel === i), col = BTNC[i];
      c.fillStyle = 'rgba(0,0,0,.4)'; rr(c, x + 2, y + 4, R.btnW, R.btnH, 9); c.fill();
      c.fillStyle = sel ? col : shade(col, 0.32); rr(c, x, y, R.btnW, R.btnH, 9); c.fill(); c.strokeStyle = col; c.lineWidth = 2.5; rr(c, x + 1, y + 1, R.btnW - 2, R.btnH - 2, 8); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.16)'; rr(c, x + 4, y + 3, R.btnW - 8, R.btnH * 0.3, 6); c.fill();
      const fc = sel ? '#1a0e06' : col, small = R.btnW < 92;
      if (sel && B.phase === 'menu') soul(c, x + (small ? R.btnW / 2 : 18), y + (small ? -12 : R.btnH / 2), t); else if (!small) icon(c, BTNK[i], x + 18, y + R.btnH / 2, 15, fc);
      txt(c, BTN[i], x + (small ? R.btnW / 2 : R.btnW / 2 + 10), y + R.btnH / 2 + 1, small ? 13 : 16, fc, 'center', 900); }
  }
  function drawBullet(c, b, ox, oy, t, bw, bh) {
    const x = ox + b.x, y = oy + b.y;
    switch (b.k) {
      case 'drop': case 'wave': c.fillStyle = b.k === 'wave' ? '#9fe0ff' : '#6fc3ff'; c.beginPath(); c.moveTo(x, y - b.r * 1.8); c.quadraticCurveTo(x + b.r, y, x, y + b.r); c.quadraticCurveTo(x - b.r, y, x, y - b.r * 1.8); c.fill(); c.fillStyle = '#fff8'; c.fillRect(x - 1, y - b.r * 0.6, 1.5, 2); break;
      case 'dust': c.fillStyle = '#f0e8ff'; c.beginPath(); c.arc(x, y, b.r, 0, 7); c.fill(); c.fillStyle = '#b49cff88'; c.beginPath(); c.arc(x, y, b.r + 2.5, 0, 7); c.fill(); break;
      case 'pebble': c.fillStyle = '#6a6278'; rr(c, x - b.r, y - b.r, b.r * 2, b.r * 2, 2); c.fill(); c.fillStyle = '#b0a8c0'; c.fillRect(x - b.r + 1, y - b.r + 1, b.r, 2); break;
      case 'leaf': c.save(); c.translate(x, y); c.rotate(b.t * 6); c.fillStyle = '#9ad35a'; c.beginPath(); c.ellipse(0, 0, b.r + 2, b.r - 1.5, 0, 0, 7); c.fill(); c.strokeStyle = '#4a7a2a'; c.lineWidth = 1; c.beginPath(); c.moveTo(-b.r, 0); c.lineTo(b.r, 0); c.stroke(); c.restore(); break;
      case 'spark': glow(c, x, y, 10, '#fff27a99'); c.fillStyle = '#fffbd0'; c.save(); c.translate(x, y); c.rotate(t * 8); c.fillRect(-1.5, -5, 3, 10); c.fillRect(-5, -1.5, 10, 3); c.restore(); break;
      case 'spore': c.fillStyle = '#ff8fc8'; c.beginPath(); c.arc(x, y, b.r, 0, 7); c.fill(); c.fillStyle = '#fff6'; c.beginPath(); c.arc(x - 1, y - 1, b.r * 0.4, 0, 7); c.fill(); break;
      case 'puff': { const k = Math.min(1, b.t / b.warn); c.strokeStyle = `rgba(255,170,220,${0.3 + k * 0.5})`; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 4 + (1 - k) * 14, 0, 7); c.stroke(); break; }
      case 'mallow': c.fillStyle = '#fff7ee'; rr(c, x - b.r, y - b.r, b.r * 2, b.r * 2, b.r * 0.6); c.fill(); c.fillStyle = '#1a1226'; c.fillRect(x - 4, y - 2, 2, 2); c.fillRect(x + 2, y - 2, 2, 2); c.fillStyle = '#ff9fb8'; c.fillRect(x - 2, y + 2, 4, 1.5); break;
      case 'laser': { const on = b.t >= b.warn, k = on ? 1 : (Math.sin(b.t * 30) > 0 ? 0.6 : 0.25), th = on ? b.th : 2;
        c.fillStyle = on ? '#fff3c4' : `rgba(255,80,80,${k})`; if (b.horiz) c.fillRect(ox, oy + b.pos - th / 2, bw, th); else c.fillRect(ox + b.pos - th / 2, oy, th, bh);
        if (on) { c.fillStyle = 'rgba(255,140,40,.45)'; if (b.horiz) c.fillRect(ox, oy + b.pos - th, bw, th * 2); else c.fillRect(ox + b.pos - th, oy, th * 2, bh); }
        else { c.fillStyle = '#ff5050'; c.font = FONT(12, 900); c.textAlign = 'center'; c.fillText('!', b.horiz ? ox + 8 : ox + b.pos, b.horiz ? oy + b.pos - 6 : oy + 12); } break; }
      case 'claw': { const on = b.t >= b.warn; c.fillStyle = on ? 'rgba(255,110,90,.9)' : (Math.sin(b.t * 30) > 0 ? 'rgba(255,80,80,.35)' : 'rgba(255,80,80,.15)');
        c.fillRect(ox + b.x0, oy, b.w, b.gy - b.gh / 2); c.fillRect(ox + b.x0, oy + b.gy + b.gh / 2, b.w, bh - b.gy - b.gh / 2);
        if (on) { c.fillStyle = '#ffd0c0'; c.fillRect(ox + b.x0, oy + b.gy - b.gh / 2 - 3, b.w, 3); c.fillRect(ox + b.x0, oy + b.gy + b.gh / 2, b.w, 3); } break; }
      case 'bubble': c.strokeStyle = '#bff4ff'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, b.r, 0, 7); c.stroke(); c.fillStyle = '#bff4ff33'; c.fill(); c.fillStyle = '#fff'; c.fillRect(x - 3, y - 4, 2, 2); break;
      case 'ember': case 'fireball': glow(c, x, y, b.r * 2.6, '#ff7a1a88'); c.fillStyle = '#ff8a2a'; c.beginPath(); c.arc(x, y, b.r, 0, 7); c.fill(); c.fillStyle = '#ffe27a'; c.beginPath(); c.arc(x, y, b.r * 0.5, 0, 7); c.fill(); break;
      case 'quill': { c.save(); c.translate(x, y); c.rotate(b.ang); if (b.hold && b.t < b.hold) c.globalAlpha = 0.45 + 0.4 * Math.sin(b.t * 30); c.fillStyle = '#e8d8c0'; c.beginPath(); c.moveTo(9, 0); c.lineTo(-8, -3); c.lineTo(-8, 3); c.closePath(); c.fill(); c.fillStyle = '#5a3f2a'; c.fillRect(-9, -2, 5, 4); c.restore(); break; }
      case 'ball': if (b.t < b.hold) { c.fillStyle = Math.sin(b.t * 30) > 0 ? 'rgba(255,80,80,.3)' : 'rgba(255,80,80,.12)'; c.fillRect(ox, y - b.r, bw, b.r * 2); }
        else { c.save(); c.translate(x, y); c.rotate(b.t * 14 * Math.sign(b.vx)); c.fillStyle = '#5a3f2a'; for (let i = 0; i < 8; i++) { c.rotate(Math.PI / 4); c.beginPath(); c.moveTo(0, -b.r - 4); c.lineTo(-4, -b.r + 4); c.lineTo(4, -b.r + 4); c.fill(); } c.fillStyle = '#b08a6a'; c.beginPath(); c.arc(0, 0, b.r, 0, 7); c.fill(); c.restore(); } break;
      case 'note': c.fillStyle = '#ffe9a8'; c.beginPath(); c.ellipse(x, y + 2, 4.5, 3.5, -0.4, 0, 7); c.fill(); c.fillRect(x + 3, y - 9, 1.8, 11); c.fillRect(x + 3, y - 9, 6, 2); break;
      default: c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, b.r || 3, 0, 7); c.fill();
    }
  }
  return { get active() { return !!B; }, get B() { return B; }, start, update, draw, press };
}
