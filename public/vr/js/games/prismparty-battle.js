// Prism Party — turn-based battles: FIGHT / ACT / ITEM / SPARE / DEFEND, team-up ACTs, Spark meter, bullet-dodge box.
import { rr, text, shade } from '../vr2d.js?v=1';
import { drawEnemy, drawMember, star, circ, ell } from './prismparty-art.js?v=1';
import { PARTY, ITEMS, ENEMIES } from './prismparty-data.js?v=1';
const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);
const FONT = 'system-ui,-apple-system,Segoe UI,Roboto,sans-serif';

export function wrap(ctx, s, maxW, size) { ctx.font = `700 ${size}px ${FONT}`; const out = []; for (const para of s.split('\n')) { let line = ''; for (const w of para.split(' ')) { const tst = line ? line + ' ' + w : w; if (ctx.measureText(tst).width > maxW && line) { out.push(line); line = w; } else line = tst; } out.push(line); } return out; }
export function panel(ctx, x, y, w, h, accent = '#6a5cff') {
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 14; const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#1d1640'); g.addColorStop(1, '#0f0b26'); ctx.fillStyle = g; rr(ctx, x, y, w, h, 12); ctx.fill(); ctx.restore();
  ctx.lineWidth = 2.5; ctx.strokeStyle = accent; rr(ctx, x, y, w, h, 12); ctx.stroke(); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,.12)'; rr(ctx, x + 4, y + 4, w - 8, h - 8, 9); ctx.stroke();
}
export function cursorGem(ctx, x, y, t, col = '#ffd23f') { ctx.save(); ctx.translate(x + Math.sin(t * 8) * 2, y); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-6, -6); ctx.lineTo(5, 0); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill(); ctx.restore(); }
export function soulGem(ctx, x, y, t, a = 1) { ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.rotate(Math.sin(t * 3) * 0.3); ctx.shadowColor = '#fff'; ctx.shadowBlur = 10; const g = ctx.createLinearGradient(-7, -7, 7, 7); g.addColorStop(0, '#ff4f9a'); g.addColorStop(0.33, '#ffd23f'); g.addColorStop(0.66, '#3fd4ff'); g.addColorStop(1, '#b05cff'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(7, 5); ctx.lineTo(-7, 5); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(2.5, 2); ctx.lineTo(-1.5, 2); ctx.fill(); ctx.restore(); }
function hpBar(ctx, x, y, w, h, v, max, c) { ctx.fillStyle = 'rgba(0,0,0,.5)'; rr(ctx, x, y, w, h, h / 2); ctx.fill(); const f = Math.max(0, Math.min(1, v / max)); if (f > 0) { ctx.fillStyle = c; rr(ctx, x, y, Math.max(h, w * f), h, h / 2); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.3)'; rr(ctx, x + 2, y + 1, Math.max(0, w * f - 4), h * 0.35, h / 4); ctx.fill(); } }
function icon(ctx, k, x, y, s, c) { ctx.save(); ctx.translate(x, y); ctx.fillStyle = c; ctx.strokeStyle = c; ctx.lineWidth = 2.2 * s; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (k === 0) { ctx.beginPath(); ctx.moveTo(-6 * s, 6 * s); ctx.lineTo(6 * s, -6 * s); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-6 * s, 1 * s); ctx.lineTo(-1 * s, 6 * s); ctx.stroke(); }
  else if (k === 1) { rr(ctx, -7 * s, -6 * s, 14 * s, 9 * s, 3 * s); ctx.fill(); ctx.beginPath(); ctx.moveTo(-3 * s, 3 * s); ctx.lineTo(-5 * s, 7 * s); ctx.lineTo(1 * s, 3 * s); ctx.fill(); }
  else if (k === 2) { rr(ctx, -6 * s, -3 * s, 12 * s, 10 * s, 3 * s); ctx.fill(); ctx.beginPath(); ctx.arc(0, -3 * s, 3.5 * s, Math.PI, 0); ctx.stroke(); }
  else if (k === 3) { ctx.beginPath(); ctx.moveTo(0, 6 * s); ctx.bezierCurveTo(-9 * s, -1 * s, -4 * s, -9 * s, 0, -3 * s); ctx.bezierCurveTo(4 * s, -9 * s, 9 * s, -1 * s, 0, 6 * s); ctx.fill(); }
  else { ctx.beginPath(); ctx.moveTo(0, -7 * s); ctx.lineTo(6 * s, -4 * s); ctx.lineTo(5 * s, 3 * s); ctx.lineTo(0, 7 * s); ctx.lineTo(-5 * s, 3 * s); ctx.lineTo(-6 * s, -4 * s); ctx.closePath(); ctx.fill(); }
  ctx.restore(); }
const CMDS = ['FIGHT', 'ACT', 'ITEM', 'SPARE', 'DEFEND'];

// ---------- bullet patterns (box-local coords) ----------
function mk(P, o) { const b = Object.assign({ vx: 0, vy: 0, r: 5, life: 8, age: 0, shape: 'dot', col: P.col }, o); P.list.push(b); return b; }
const PATS = {
  seeds(P, dt) { P.c -= dt; if (P.c <= 0) { P.c = 0.6 / P.d; const x = rnd(0, P.w), a = Math.atan2(P.soul.y + 10, P.soul.x - x), v = rnd(110, 140); mk(P, { x, y: -10, vx: Math.cos(a) * v, vy: Math.sin(a) * v, shape: 'seed', r: 4.5 }); } },
  leaves(P, dt) { P.c -= dt; if (P.c <= 0) { P.c = 0.32 / P.d; const x0 = rnd(0, P.w), ph = rnd(0, 6); mk(P, { x: x0, y: -10, vy: rnd(55, 75), shape: 'leaf', r: 5, fn(b) { b.x = x0 + Math.sin(b.age * 2.6 + ph) * 28; } }); } },
  bubbles(P, dt) { P.c -= dt; if (P.c <= 0) { P.c = 0.36 / P.d; const x0 = rnd(0, P.w), ph = rnd(0, 6); mk(P, { x: x0, y: P.h + 10, vy: -rnd(70, 95), shape: 'bubble', r: rnd(5, 8), fn(b) { b.x = x0 + Math.sin(b.age * 3 + ph) * 16; } }); } },
  rain(P, dt) { P.c -= dt; if (P.c <= 0) { P.c = 0.12 / P.d; mk(P, { x: rnd(0, P.w), y: -8, vy: rnd(170, 220), vx: rnd(-15, 15), shape: 'drop', r: 3.2 }); } },
  zigzag(P, dt) { P.c -= dt; if (P.c <= 0) { P.c = 0.5 / P.d; const L = Math.random() < 0.5, y0 = rnd(10, P.h - 10); mk(P, { x: L ? -10 : P.w + 10, y: y0, vx: L ? 120 : -120, shape: 'dot', r: 5, fn(b) { b.y = y0 + (((b.age * 2.5) % 2) < 1 ? 1 : -1) * 18 * Math.abs(Math.sin(b.age * 4)); } }); } },
  rocks(P, dt) { P.c -= dt; if (P.c <= 0) { P.c = 0.7 / P.d; mk(P, { x: rnd(10, P.w - 10), y: -14, vy: 30, ay: 260, vx: rnd(-30, 30), shape: 'rock', r: 8 }); } },
  ring(P, dt) { P.c -= dt; if (P.c <= 0) { P.c = 1.5 / P.d; const n = 14, gap = Math.floor(rnd(0, n)), R = Math.max(P.w, P.h) * 0.75, cx = P.w / 2, cy = P.h / 2; for (let i = 0; i < n; i++) { if (i === gap || i === (gap + 1) % n || i === (gap + 2) % n) continue; const a = i / n * TAU + P.t; mk(P, { x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, vx: -Math.cos(a) * 62, vy: -Math.sin(a) * 62, r: 5, life: R / 62 + 0.4, shape: 'star' }); } } },
  sweep(P, dt) { P.c -= dt; if (P.c <= 0) { P.c = 1.25 / P.d; const n = Math.ceil(P.w / 16), g = Math.floor(rnd(1, n - 4)); for (let i = 0; i <= n; i++) { if (i >= g && i < g + 4) continue; mk(P, { x: i * 16, y: -10, vy: 75, r: 5, shape: 'thorn' }); } } },
  thorns(P, dt) { P.c -= dt; if (P.c <= 0) { P.c = 0.42 / P.d; const L = Math.random() < 0.5; mk(P, { x: L ? -10 : P.w + 10, y: rnd(6, P.h - 6), vx: L ? rnd(80, 110) : -rnd(80, 110), r: 5.5, shape: 'thorn' }); } },
  lasers(P, dt) { P.c -= dt; if (P.c <= 0) { P.c = 1.3 / P.d; const hz = Math.random() < 0.5, pos = hz ? Math.max(8, Math.min(P.h - 8, P.soul.y + rnd(-25, 25))) : Math.max(8, Math.min(P.w - 8, P.soul.x + rnd(-25, 25))); mk(P, { kind: 'laser', hz, pos, x: -999, y: -999, life: 1.25, warn: 0.8, bw: 9 }); } },
  bounce(P, dt) { P.c -= dt; if (P.c <= 0) { P.c = 1.4 / P.d; const a = rnd(0, TAU); mk(P, { x: rnd(10, P.w - 10), y: 4, vx: Math.cos(a) * 105, vy: Math.abs(Math.sin(a)) * 105 + 30, r: 6.5, life: 4.2, bounce: 1, shape: 'ball' }); } },
  clock(P, dt) { if (!P.once) { P.once = 1; for (let arm = 0; arm < 2; arm++) for (let k = 0; k < 5; k++) mk(P, { x: 0, y: 0, r: 4.5, shape: 'dot', life: 99, fn(b) { const a = P.t * 1.1 + arm * Math.PI, rad = 34 + k * 13; b.x = P.w / 2 + Math.cos(a) * rad; b.y = P.h / 2 + Math.sin(a) * rad; } }); } PATS.seeds(P, dt * 0.5); },
  notes(P, dt) { P.c -= dt; if (P.c <= 0) { P.c = 0.45 / P.d; const L = Math.random() < 0.5, y0 = rnd(14, P.h - 14), ph = rnd(0, 6); mk(P, { x: L ? -10 : P.w + 10, y: y0, vx: L ? 95 : -95, r: 5.5, shape: 'note', fn(b) { b.y = y0 + Math.sin(b.age * 4 + ph) * 22; } }); } },
  stars(P, dt) { P.c -= dt; if (P.c <= 0) { P.c = 0.95 / P.d; const ty = rnd(30, P.h - 30); mk(P, { x: rnd(20, P.w - 20), y: -10, vy: 120, r: 7, shape: 'star', fn(b) { if (b.y >= ty) { b.life = 0; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; mk(P, { x: b.x, y: b.y, vx: Math.cos(a) * 85, vy: Math.sin(a) * 85, r: 4, shape: 'dot', col: '#fff3a6' }); } } } }); } },
  snake(P, dt) { P.c -= dt; if (P.c <= 0) { P.c = 1.7 / P.d; const y0 = rnd(25, P.h - 25), L = Math.random() < 0.5; for (let i = 0; i < 9; i++) mk(P, { x: L ? -10 - i * 13 : P.w + 10 + i * 13, y: y0, vx: L ? 110 : -110, r: 5, shape: 'dot', fn(b) { b.y = y0 + Math.sin(b.x * 0.05) * 26; } }); } },
  ink(P, dt) { P.c -= dt; if (P.c <= 0) { P.c = 0.85 / P.d; const side = Math.floor(rnd(0, 4)); const x = side === 0 ? -10 : side === 1 ? P.w + 10 : rnd(0, P.w), y = side === 2 ? -10 : side === 3 ? P.h + 10 : rnd(0, P.h); mk(P, { x, y, r: 7, life: 3.6, shape: 'ink', fn(b, d) { const a = Math.atan2(P.soul.y - b.y, P.soul.x - b.x); b.vx += (Math.cos(a) * 60 - b.vx) * d * 1.2; b.vy += (Math.sin(a) * 60 - b.vy) * d * 1.2; } }); } },
  static(P, dt) { P.c -= dt; if (P.c <= 0) { P.c = 0.26 / P.d; const near = Math.random() < 0.5; mk(P, { x: near ? P.soul.x + rnd(-30, 30) : rnd(0, P.w), y: near ? P.soul.y + rnd(-30, 30) : rnd(0, P.h), r: 6, life: 1.1, warn: 0.55, shape: 'spark' }); } },
  spiral(P, dt) { P.c -= dt; if (P.c <= 0) { P.c = 0.11 / P.d; const a = Math.PI / 2 + Math.sin(P.t * 2.2) * 1.15; mk(P, { x: P.w / 2, y: -12, vx: Math.cos(a) * 105, vy: Math.sin(a) * 105, r: 4.5, shape: 'dot' }); } },
  hushwave(P, dt) { PATS.rain(P, dt * 0.55); P.c2 = (P.c2 || 0) - dt; if (P.c2 <= 0) { P.c2 = 2.2 / P.d; const s = P.c; P.c = 0; PATS.ring(P, 0); P.c = s; } },
};

export function createBattle(api) {
  // api: { S (world state), fx, onEnd(result), music(name), W(), H(), VH(), top }
  let B = null;
  const S = () => api.S;
  const alive = m => S().hp[m] > 0;
  const say = (...m) => B.msgs.push(...m);
  function start(ids, o = {}) {
    const ch = S().ch;
    B = { o, en: ids.map((id, i) => { const d = ENEMIES[id]; const hp = Math.round(d.hp * (1 + ch * 0.12)); return { id, d, hp, max: hp, mercy: 0, used: {}, gone: 0, anim: 0, hurt: 0, k: i, ph: Math.random() * 6 }; }),
      phase: 'msgs', msgs: [], after: 'choose', turn: 0, plan: {}, order: [], ci: 0, ui: 'cmd', cmd: 0, sel: 0, tgt: 0, pick: null, flavor: '', tt: 0, typed: 0,
      bullets: null, spared: [], fought: [], gleam: 0, down: {}, guard: 0, defend: {}, fightQ: [], bar: null, boss: !!ENEMIES[ids[0]].boss, t0: 0, shake: 0 };
    say(ids.length > 1 ? `${ENEMIES[ids[0]].name} and friends appeared!` : `${ENEMIES[ids[0]].name} ${B.boss ? 'blocks the way!' : 'appeared!'}`);
    api.music(B.boss ? (ENEMIES[ids[0]].final ? 'hush' : 'boss') : 'battle');
    for (const m of S().party) if (S().hp[m] <= 0) S().hp[m] = 1;
  }
  const liveEn = () => B.en.filter(e => !e.gone);
  function beginTurn() {
    B.turn++; B.plan = {}; B.defend = {}; B.guard = 0;
    for (const m of S().party) if (S().hp[m] <= 0) { B.down[m] = (B.down[m] || 0) + 1; if (B.down[m] >= 2) { S().hp[m] = Math.ceil(S().max[m] * 0.3); B.down[m] = 0; say(`${PARTY[m].name} got back up!`); } }
    B.order = S().party.filter(alive); B.ci = 0; B.ui = 'cmd'; B.cmd = 0; B.sel = 0;
    const e = liveEn()[Math.floor(Math.random() * liveEn().length)]; B.flavor = e ? (e.mercy >= 100 ? `${e.d.name} looks ready to be spared!` : e.d.flavor[Math.floor(Math.random() * e.d.flavor.length)]) : '';
    if (B.msgs.length) { B.phase = 'msgs'; B.after = 'choose2'; } else B.phase = 'choose';
  }
  const curM = () => B.order[B.ci];
  function nextChooser() { const i = B.order.findIndex(m => !B.plan[m]); if (i < 0) { beginExec(); return; } B.ci = i; B.ui = 'cmd'; B.cmd = 0; B.sel = 0; }
  function undo(m) { const a = B.plan[m]; if (!a) return; if (a.cost) S().spark = Math.min(100, S().spark + a.cost); if (a.item) S().items.splice(a.slot, 0, a.item); for (const p of a.partners || []) delete B.plan[p]; delete B.plan[m]; }
  function commit(a) { const m = curM(); a.m = m; for (const p of a.partners || []) { if (B.plan[p] && B.plan[p].type !== 'assist') undo(p); else if (B.plan[p] && B.plan[p].type === 'assist') undo(B.plan[p].by); B.plan[p] = { type: 'assist', by: m }; } B.plan[m] = a; api.fx.sfx('select'); nextChooser(); }
  function cancel() {
    if (B.ui !== 'cmd') { api.fx.sfx('tap');
      if (B.ui === 'act') { B.ui = 'target'; B.sel = B.tgt; } else if (B.ui === 'itarget') { B.ui = 'item'; B.sel = 0; }
      else { B.ui = 'cmd'; B.cmd = Math.max(0, ['fight', 'act', 'item', 'spare'].indexOf(B.pick)); }
      return; }
    let j = -1; for (let i = B.order.length - 1; i >= 0; i--) { const a = B.plan[B.order[i]]; if (a && a.type !== 'assist') { j = i; break; } }
    if (j < 0) return; undo(B.order[j]); api.fx.sfx('tap'); const i = B.order.findIndex(m => !B.plan[m]); B.ci = i < 0 ? j : i; B.ui = 'cmd'; B.cmd = 0;
  }
  function actList(m, e) {
    const L = [{ n: 'Check', check: 1 }];
    for (const a of e.d.acts) { if (a.who === 'any') L.push({ n: a.n, act: a }); else if (a.who.length === 1) { if (a.who[0] === m) L.push({ n: a.n, act: a }); }
      else if (a.who.includes(m)) { const partners = a.who.filter(p => p !== m); const ok = partners.every(p => S().party.includes(p) && alive(p)); L.push({ n: a.n + ' (' + a.who.map(p => PARTY[p].name[0]).join('+') + ')', act: a, partners, dis: !ok, team: 1 }); } }
    for (const sk of PARTY[m].skills) L.push({ n: '\u2605 ' + sk.n, skill: sk, cost: sk.cost, dis: S().spark < sk.cost });
    return L;
  }
  function itemsList() { return S().items.map((id, i) => ({ n: ITEMS[id].n, id, slot: i })); }
  function confirm() {
    const m = curM(), en = liveEn();
    if (B.ui === 'cmd') {
      const c = CMDS[B.cmd]; api.fx.sfx('tap');
      if (c === 'DEFEND') return commit({ type: 'defend' });
      if (c === 'ITEM') { if (!S().items.length) { api.fx.toast('No items!'); return; } B.pick = 'item'; B.ui = 'item'; B.sel = 0; return; }
      B.pick = c.toLowerCase(); B.ui = 'target'; B.sel = Math.min(B.tgt, en.length - 1); return;
    }
    if (B.ui === 'target') { const e = en[B.sel]; if (!e) return; B.tgt = B.sel;
      if (B.pick === 'fight') return commit({ type: 'fight', e });
      if (B.pick === 'spare') return commit({ type: 'spare', e });
      B.ui = 'act'; B.sel = 0; api.fx.sfx('tap'); return; }
    if (B.ui === 'act') { const e = en[B.tgt], L = actList(m, e), it = L[B.sel]; if (!it) return; if (it.dis) { api.fx.sfx('hurt'); api.fx.toast(it.skill ? 'Not enough Spark!' : 'Needs a partner who can act!'); return; }
      if (it.skill) { S().spark -= it.cost; return commit({ type: 'skill', sk: it.skill, e, cost: it.cost }); }
      if (it.check) return commit({ type: 'check', e });
      return commit({ type: 'act', act: it.act, e, partners: it.partners || [] }); }
    if (B.ui === 'item') { const L = itemsList(), it = L[B.sel]; if (!it) return; if (ITEMS[it.id].all) { S().items.splice(it.slot, 1); return commit({ type: 'item', item: it.id, slot: it.slot }); } B.itm = it; B.ui = 'itarget'; B.sel = S().party.indexOf(m); return; }
    if (B.ui === 'itarget') { const it = B.itm, who = S().party[B.sel]; S().items.splice(it.slot, 1); return commit({ type: 'item', item: it.id, slot: it.slot, who }); }
  }
  function move(dir) {
    if (B.ui === 'cmd') { if (dir === 'left' || dir === 'up') B.cmd = (B.cmd + 4) % 5; else B.cmd = (B.cmd + 1) % 5; api.fx.sfx('step'); return; }
    const n = B.ui === 'target' ? liveEn().length : B.ui === 'act' ? actList(curM(), liveEn()[B.tgt]).length : B.ui === 'item' ? itemsList().length : S().party.length;
    if (dir === 'up' || dir === 'left') B.sel = (B.sel + n - 1) % n; else B.sel = (B.sel + 1) % n; api.fx.sfx('step');
  }
  // ---------- execution ----------
  function beginExec() {
    const q = [], fights = [];
    for (const m of S().party) { const a = B.plan[m]; if (!a || a.type === 'assist') continue; if (a.type === 'fight') fights.push(a); else q.push(a); }
    B.queue = q; B.fightQ = fights; B.phase = 'exec'; runNext();
  }
  const retarget = e => (e && !e.gone ? e : liveEn()[0]);
  function addMercy(e, v) { const was = e.mercy; e.mercy = Math.min(100, e.mercy + v); if (e.mercy >= 100 && was < 100) { api.fx.sfx('power'); say(`${e.d.name} can be SPARED now!`); } const p = enPos(e); api.fx.pop('+' + Math.round(e.mercy - was) + '%', p.x, p.y - 40, '#ffe066'); }
  function heal(m, v) { if (S().hp[m] <= 0 && !v.revive) return 0; const h = Math.min(S().max[m] - Math.max(0, S().hp[m]), v.n); S().hp[m] = Math.max(0, S().hp[m]) + h; if (h > 0) B.down[m] = 0; return h; }
  function apply(a) {
    const nm = PARTY[a.m].name, e = retarget(a.e);
    if (a.type === 'defend') { B.defend[a.m] = 1; S().spark = Math.min(100, S().spark + 16); say(`${nm} defends! (+16% Spark)`); return; }
    if (a.type === 'item') { const it = ITEMS[a.item]; api.fx.sfx('coin');
      if (it.all) { for (const m of S().party) heal(m, { n: it.heal, revive: 1 }); if (it.spark) S().spark = Math.min(100, S().spark + it.spark); say(`${nm} shares the ${it.n}. Everyone heals ${it.heal}!`); }
      else { const h = heal(a.who, { n: it.heal, revive: it.revive }); say(`${nm} uses ${it.n} on ${PARTY[a.who].name}. +${h} HP!`); } return; }
    if (!e) return;
    if (a.type === 'check') { say(`${e.d.name} \u2014 HP ${e.hp}/${e.max} \u00b7 MERCY ${Math.round(e.mercy)}%`, e.d.check); return; }
    if (a.type === 'spare') { if (e.mercy >= 100) { e.gone = 1; e.how = 'spare'; B.spared.push(e.id); B.gleam += e.d.gleam; api.fx.sfx('win'); const p = enPos(e); api.fx.burst(p.x, p.y - 30, ['#ffe066', '#ff8ad0', '#7fe8ff', '#fff'], 30, { speed: 200 }); say(`${nm} spared ${e.d.name}!`, e.d.spare); }
      else { addMercy(e, 6); say(`${nm} tries to spare ${e.d.name}... it isn\u2019t ready yet.`); } return; }
    if (a.type === 'act') { const k = a.act.n; const v = e.used[k] ? Math.ceil(a.act.m * 0.5) : a.act.m; e.used[k] = 1; say(a.act.t); addMercy(e, v); api.fx.sfx(a.partners.length ? 'combo' : 'coin'); if (a.partners.length) api.fx.combo(a.partners.length + 1); return; }
    if (a.type === 'skill') { const id = a.sk.id; api.fx.sfx('power'); api.fx.flash(PARTY[a.m].col, 0.25);
      if (id === 'guard') { B.guard = 1; say(`${nm} raises a Prism Guard! The party will take half damage.`); }
      else if (id === 'refract') { say(`${nm} fires a Refract Beam!`); for (const x of liveEn()) hurtEnemy(x, Math.round((12 + S().ch * 5) * rnd(0.9, 1.1)), a.m); }
      else if (id === 'bash') { say(`${nm} uses BOULDER BASH!`); api.fx.shake(1.2); hurtEnemy(e, Math.round(S().atk[a.m] * 2.6 * rnd(0.9, 1.1)), a.m); }
      else if (id === 'rally') { say(`${nm} lets out a BIG CHEER! Everyone feels friendlier.`); for (const x of liveEn()) addMercy(x, 25); }
      else if (id === 'lull') { say(`${nm} sings a soft Lullaby...`); for (const x of liveEn()) addMercy(x, 35); }
      else if (id === 'heal') { for (const m of S().party) heal(m, { n: 25 }); say(`${nm}\u2019s lantern glows. Party healed 25 HP!`); } }
  }
  function hurtEnemy(e, dmg, m) { if (e.gone) return; e.hp = Math.max(0, e.hp - dmg); e.hurt = 0.4; const p = enPos(e); api.fx.pop(String(dmg), p.x + rnd(-10, 10), p.y - 50, PARTY[m].col); api.fx.sfx('hit'); api.fx.burst(p.x, p.y - 30, PARTY[m].col, 12, { speed: 160 });
    if (e.hp <= 0) { e.gone = 1; e.how = 'fight'; B.fought.push(e.id); B.gleam += e.d.gleam; api.fx.sfx('boom'); api.fx.shake(0.8); say(`${e.d.name} tumbled away, dizzy!`); } }
  function runNext() {
    if (B.msgs.length) { B.phase = 'msgs'; B.after = 'exec'; B.typed = 0; B.tt = 0; return; }
    if (B.queue.length) { apply(B.queue.shift()); return runNext(); }
    if (B.fightQ.length && liveEn().length) { const a = B.fightQ.shift(); B.bar = { a, p: 0, done: 0, wait: 0 }; B.phase = 'bar'; return; }
    B.fightQ = [];
    if (!liveEn().length) return finish();
    startDodge();
  }
  function startDodge() {
    const en = liveEn(), L = lay(); const dens = 1 / Math.pow(en.length, 0.55);
    B.box = { w: L.bw, h: L.bh, x: L.bx, y: L.by }; B.soul = { x: L.bw / 2, y: L.bh / 2, inv: 0 };
    B.P = en.map((e, i) => { const pats = e.d.pats; const name = e.d.boss ? pats[(B.turn - 1 + i) % pats.length] : pats[Math.floor(Math.random() * pats.length)]; return { name, c: 0.3 + i * 0.2, d: dens * (e.d.boss ? 1 + S().ch * 0.1 : 0.85 + S().ch * 0.12), col: e.d.col, list: null, t: 0 }; });
    B.list = []; for (const p of B.P) { p.list = B.list; p.w = L.bw; p.h = L.bh; p.soul = B.soul; }
    B.dodgeT = B.boss ? 6.5 : 4.8; B.phase = 'dodge'; B.grazeFx = 0;
  }
  function finish() { B.phase = 'msgs'; B.after = 'end'; say(`You won! +${B.gleam} Gleam`); api.fx.sfx('win'); api.music('win'); }
  function hurtParty() {
    const al = S().party.filter(alive); if (!al.length) return; const m = al[Math.floor(Math.random() * al.length)];
    let dmg = 4 + S().ch * 2 + (B.boss ? 2 : 0); if (B.defend[m]) dmg = Math.ceil(dmg * 0.5); if (B.guard) dmg = Math.ceil(dmg * 0.5);
    S().hp[m] = Math.max(0, S().hp[m] - dmg); api.fx.sfx('hurt'); api.fx.shake(0.6); api.fx.buzz(40); B.soul.inv = 0.9;
    const c = cardPos(m); api.fx.pop('-' + dmg, c.x, c.y - 10, '#ff6f6f');
    if (S().hp[m] <= 0) { B.down[m] = 0; say(`${PARTY[m].name} is down! (back up in 2 turns)`); }
    if (!S().party.some(alive)) { B.phase = 'msgs'; B.after = 'lost'; say('The party\u2019s glow flickered out...'); }
  }
  function update(dt, t, held) {
    if (!B) return; B.t0 += dt;
    for (const e of B.en) { e.hurt = Math.max(0, e.hurt - dt); if (e.gone) e.anim = Math.min(1, e.anim + dt * 1.5); }
    if (B.phase === 'msgs') { B.tt += dt; B.typed += dt * 55; const cur = B.msgs[0]; if (!cur) { endMsgs(); return; } if (B.typed >= cur.length && B.tt > cur.length / 55 + 1.7) advance(); return; }
    if (B.phase === 'bar') { const br = B.bar; if (!br.done) { br.p += dt / 1.05; if (br.p >= 1) hitBar(0.12); } else { br.wait += dt; if (br.wait > 0.55) { B.bar = null; runNext(); } } return; }
    if (B.phase === 'dodge') {
      const so = B.soul, sp = 150; let dx = 0, dy = 0; if (held('left')) dx--; if (held('right')) dx++; if (held('up')) dy--; if (held('down')) dy++;
      if (dx && dy) { dx *= 0.7071; dy *= 0.7071; } so.x = Math.max(6, Math.min(B.box.w - 6, so.x + dx * sp * dt)); so.y = Math.max(6, Math.min(B.box.h - 6, so.y + dy * sp * dt)); so.inv = Math.max(0, so.inv - dt);
      for (const p of B.P) { p.t += dt; PATS[p.name](p, dt); }
      let grazing = 0;
      for (const b of B.list) {
        b.age += dt; if (b.fn) b.fn(b, dt); if (b.ay) b.vy += b.ay * dt; b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.bounce) { if (b.x < b.r || b.x > B.box.w - b.r) { b.vx *= -1; b.x = Math.max(b.r, Math.min(B.box.w - b.r, b.x)); } if (b.y < b.r || b.y > B.box.h - b.r) { b.vy *= -1; b.y = Math.max(b.r, Math.min(B.box.h - b.r, b.y)); } }
        let hit = false, near = false;
        if (b.kind === 'laser') { if (b.age > b.warn) { const d = Math.abs((b.hz ? so.y : so.x) - b.pos); hit = d < b.bw / 2 + 3; near = d < b.bw / 2 + 18; } }
        else if (!(b.warn && b.age < b.warn)) { const d = Math.hypot(b.x - so.x, b.y - so.y); hit = d < b.r + 3.5; near = d < b.r + 20; }
        if (hit && so.inv <= 0 && B.phase === 'dodge') { hurtParty(); b.life = Math.min(b.life, b.kind === 'laser' ? b.life : 0); }
        else if (near && !hit) { grazing = 1; if (!b.grazed) { b.grazed = 1; S().spark = Math.min(100, S().spark + 2.5); } }
      }
      if (grazing) { S().spark = Math.min(100, S().spark + dt * 9); B.grazeFx = 0.15; } B.grazeFx = Math.max(0, B.grazeFx - dt);
      B.list = B.list.filter(b => b.age < b.life && b.x > -60 && b.x < B.box.w + 60 && b.y > -60 && b.y < B.box.h + 60); for (const p of B.P) p.list = B.list;
      B.dodgeT -= dt; if (B.dodgeT <= 0 && B.phase === 'dodge') { B.list = []; beginTurn(); }
    }
  }
  function endMsgs() { const a = B.after; if (a === 'exec') { B.phase = 'exec'; runNext(); } else if (a === 'choose') beginTurn(); else if (a === 'choose2') B.phase = 'choose'; else if (a === 'end') { const r = { won: 1, spared: B.spared, fought: B.fought, gleam: B.gleam, en: B.en.map(e => ({ id: e.id, how: e.how })) }; B = null; api.onEnd(r); } else if (a === 'lost') { B = null; api.onEnd({ lost: 1 }); } }
  function advance() { B.msgs.shift(); B.typed = 0; B.tt = 0; if (!B.msgs.length) endMsgs(); }
  function hitBar(acc) { const br = B.bar; br.done = 1; const a = br.a, e = retarget(a.e); if (!e) return; const crit = acc > 0.9; const dmg = Math.max(1, Math.round(S().atk[a.m] * (0.6 + 1.6 * acc) * rnd(0.9, 1.1) * (crit ? 1.25 : 1))); if (crit) { api.fx.pop('PERFECT!', B.barX || 100, B.barY || 300, '#ffe066'); api.fx.sfx('combo'); } hurtEnemy(e, dmg, a.m); }
  function input(k) {
    if (!B) return;
    if (B.phase === 'msgs') { if (k === 'ok' || k === 'cancel') { const cur = B.msgs[0] || ''; if (B.typed < cur.length) B.typed = cur.length; else advance(); } return; }
    if (B.phase === 'bar') { if (k === 'ok' && !B.bar.done) hitBar(Math.max(0, 1 - Math.abs(B.bar.p - 0.75) / 0.75 * 1.6)); return; }
    if (B.phase !== 'choose') return;
    if (k === 'ok') confirm(); else if (k === 'cancel') cancel(); else if (['up', 'down', 'left', 'right'].includes(k)) move(k);
  }
  // ---------- layout + drawing ----------
  function lay() {
    const W = api.W(), top = api.top + 6, bot = api.VH() - 6, av = bot - top;
    const cardH = 58, sparkH = 18, cmdH = 48, textH = Math.max(96, Math.min(150, av * 0.28)), sceneH = av - cardH - sparkH - cmdH - textH - 6;
    const ty = top + sceneH, cy = ty + textH + 4, sy = cy + cmdH, cdy = sy + sparkH;
    const bw = Math.min(W - 36, 270), bh = Math.min(textH + sceneH * 0.35, 200);
    return { W, top, sceneH, ty, textH, cy, cmdH, sy, cdy, cardH, bw, bh, bx: (W - bw) / 2, by: ty + textH - bh - 10, px: Math.min(W - 24, 640), x0: (W - Math.min(W - 24, 640)) / 2 };
  }
  function enPos(e) { const L = lay(), en = B ? B.en : [], n = en.length, i = en.indexOf(e); const x0 = L.W * (n === 1 ? 0.66 : 0.42), span = L.W * 0.5; const x = n === 1 ? x0 : x0 + span * (i / (n - 1)); return { x, y: L.top + L.sceneH * (n > 1 && i % 2 ? 0.86 : 0.8) }; }
  function cardPos(m) { const L = lay(), i = S().party.indexOf(m), n = S().party.length, w = L.px / n; return { x: L.x0 + w * i + w / 2, y: L.cdy }; }
  function draw(ctx, t) {
    if (!B) return; const L = lay(), W = L.W;
    // backdrop
    const g = ctx.createLinearGradient(0, L.top, 0, L.top + L.sceneH); const th = [['#3a2a8a', '#ff8ad0'], ['#160a3a', '#5a1a6a'], ['#5a6078', '#c8ccd8']][S().ch] || ['#222', '#555']; g.addColorStop(0, th[0]); g.addColorStop(1, th[1]); ctx.fillStyle = g; ctx.fillRect(0, 0, W, L.top + L.sceneH + 4);
    ctx.save(); ctx.globalAlpha = 0.15; for (let i = 0; i < 14; i++) { const x = (i * 83 + t * 14 * (1 + i % 3)) % (W + 80) - 40, y = L.top + (i * 47) % Math.max(40, L.sceneH - 10); ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.4 + i); ctx.fillStyle = ['#ff4f9a', '#ffd23f', '#3fd4ff', '#7bd66a', '#b05cff'][i % 5]; ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(10, 8); ctx.lineTo(-10, 8); ctx.fill(); ctx.restore(); } ctx.restore();
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(W / 2, L.top + L.sceneH * 0.86, W * 0.6, L.sceneH * 0.16, 0, 0, TAU); ctx.fill();
    // party
    const ps = Math.max(0.9, Math.min(2.1, L.sceneH / 150));
    S().party.forEach((m, i) => { const x = W * 0.14 + (i % 2) * W * 0.07, y = L.top + L.sceneH * (0.5 + i * 0.16); const dn = S().hp[m] <= 0; ctx.save(); if (dn) { ctx.globalAlpha = 0.45; } const act = B.phase === 'choose' && curM() === m; drawMember(ctx, m, x, y, ps * (act ? 1.08 : 1), { t: t + i, dir: 'right', ex: dn ? 'sad' : act ? 'determined' : m === 'rook' ? 'grin' : 'neutral', walk: act ? t * 6 : 0 }); ctx.restore(); if (act) cursorGem(ctx, x - 22 * ps, y - 20 * ps, t, PARTY[m].col); });
    // enemies
    for (const e of B.en) { if (e.gone && e.anim >= 1) continue; const p = enPos(e), s = (e.d.boss ? 1.05 : 0.85) * Math.max(0.8, Math.min(1.7, L.sceneH / 170)); const a = e.gone ? 1 - e.anim : 1;
      ctx.save(); if (e.gone && e.how === 'spare') { ctx.globalAlpha = a; } if (e.gone && e.how === 'fight') { ctx.translate((p.x < W / 2 ? -1 : 1) * e.anim * 120, -e.anim * 60); ctx.globalAlpha = a; }
      drawEnemy(ctx, e.id, p.x, p.y, e.d.final ? s * 0.85 : s, t + e.ph, { hurt: e.hurt > 0, mercy: e.mercy, ready: e.mercy >= 100 && !e.gone, silver: e.how === 'spare' }); ctx.restore();
      if (!e.gone) { const tg = B.phase === 'choose' && B.ui !== 'cmd' && B.ui !== 'item' && B.ui !== 'itarget' && liveEn()[B.ui === 'act' ? B.tgt : B.sel] === e; if (tg) cursorGem(ctx, p.x - 44, p.y - 30, t); hpBar(ctx, p.x - 26, p.y + 6, 52, 6, e.mercy, 100, '#ffe066'); } }
    // dodge box or text box
    if (B.phase === 'dodge') drawBox(ctx, t, L);
    else { panel(ctx, L.x0, L.ty, L.px, L.textH, '#8a7cff'); drawText(ctx, t, L); }
    // commands
    const cm = curM(), bw = L.px / 5; for (let i = 0; i < 5; i++) { const x = L.x0 + i * bw + 3, y = L.cy, on = B.phase === 'choose' && B.cmd === i; const col = on ? PARTY[cm].col : '#5a5288';
      ctx.fillStyle = on ? shade(PARTY[cm].col, 0.35) : 'rgba(20,14,50,.85)'; rr(ctx, x, y, bw - 6, L.cmdH - 8, 10); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = on ? 2.5 : 1.5; ctx.stroke();
      icon(ctx, i, x + (bw - 6) / 2, y + 14, on ? 1.15 : 1, on ? '#fff' : '#a89cff'); text(ctx, CMDS[i], x + (bw - 6) / 2, y + 31, Math.min(12, bw / 6), on ? '#fff' : '#a89cff', 'center', 900); }
    // spark meter
    const sp = S().spark; hpBar(ctx, L.x0 + 66, L.sy + 3, L.px - 120, 11, sp, 100, sp >= 100 ? '#fff3a6' : '#ff8a3c'); text(ctx, 'SPARK', L.x0 + 32, L.sy + 9, 11, '#ffd27a', 'center', 900); text(ctx, Math.floor(sp) + '%', L.x0 + L.px - 26, L.sy + 9, 11, '#ffd27a', 'center', 900);
    if (B.grazeFx > 0) { ctx.save(); ctx.globalAlpha = B.grazeFx * 5; star(ctx, L.x0 + 66 + (L.px - 120) * sp / 100, L.sy + 8, 9, 3.5, '#fff'); ctx.restore(); }
    // party cards
    const n = S().party.length, cw = L.px / n; S().party.forEach((m, i) => { const x = L.x0 + i * cw + 3, y = L.cdy, on = B.phase === 'choose' && cm === m, P = PARTY[m];
      ctx.fillStyle = on ? shade(P.col, 0.3) : 'rgba(20,14,50,.9)'; rr(ctx, x, y, cw - 6, L.cardH - 4, 10); ctx.fill(); ctx.strokeStyle = P.col; ctx.lineWidth = on ? 2.5 : 1.2; ctx.stroke();
      ctx.save(); ctx.beginPath(); rr(ctx, x + 4, y + 4, 34, L.cardH - 12, 8); ctx.clip(); ctx.fillStyle = shade(P.col, 0.5); ctx.fillRect(x + 4, y + 4, 34, L.cardH - 12); drawMember(ctx, m, x + 21, y + (m === 'rook' ? 50 : 62), m === 'rook' ? 1 : 1.2, { t, ex: S().hp[m] <= 0 ? 'sad' : 'neutral' }); ctx.restore();
      text(ctx, P.name, x + 44, y + 14, 13, '#fff', 'left', 900); const a = B.plan[m]; if (a) text(ctx, a.type === 'assist' ? '\u2764' + PARTY[a.by].name[0] : a.type.toUpperCase().slice(0, 5), x + cw - 12, y + 14, 9, '#ffd27a', 'right', 900);
      hpBar(ctx, x + 44, y + 25, cw - 56, 9, Math.max(0, S().hp[m]), S().max[m], S().hp[m] <= 0 ? '#ff4f6e' : '#7bd66a'); text(ctx, S().hp[m] <= 0 ? 'DOWN' : Math.max(0, S().hp[m]) + '/' + S().max[m], x + 44, y + 44, 11, S().hp[m] <= 0 ? '#ff8a9a' : '#cfe8ff', 'left', 800); });
  }
  function drawText(ctx, t, L) {
    const x = L.x0 + 16, y = L.ty + 14, w = L.px - 32, fs = W0(L) < 420 ? 14 : 16, lh = fs * 1.35;
    if (B.phase === 'msgs') { const cur = B.msgs[0] || ''; const lines = wrap(ctx, '* ' + cur.slice(0, Math.floor(B.typed)), w, fs); lines.slice(0, 5).forEach((s, i) => text(ctx, s, x, y + 8 + i * lh, fs, '#fff', 'left', 700)); if (B.typed >= cur.length) cursorGem(ctx, x + w - 4, L.ty + L.textH - 14, t); return; }
    if (B.phase === 'bar') { const br = B.bar, P = PARTY[br.a.m]; text(ctx, P.name + ' attacks! Press Z / A on the star', x, y + 6, fs - 1, '#fff', 'left', 800); const bx = x, by = y + 24, bw = w, bh = Math.min(40, L.textH - 50);
      ctx.fillStyle = 'rgba(255,255,255,.08)'; rr(ctx, bx, by, bw, bh, 8); ctx.fill(); const tz = bx + bw * 0.75; const gz = ctx.createLinearGradient(tz - 40, 0, tz + 40, 0); gz.addColorStop(0, 'rgba(255,210,63,0)'); gz.addColorStop(0.5, 'rgba(255,210,63,.55)'); gz.addColorStop(1, 'rgba(255,210,63,0)'); ctx.fillStyle = gz; ctx.fillRect(tz - 40, by, 80, bh);
      star(ctx, tz, by + bh / 2, 10, 4, '#ffe066'); const mx = bx + bw * br.p; ctx.fillStyle = P.col; rr(ctx, mx - 4, by - 4, 8, bh + 8, 4); ctx.fill(); B.barX = tz; B.barY = by; return; }
    if (B.phase !== 'choose') return;
    const m = curM(), P = PARTY[m];
    if (B.ui === 'cmd') { text(ctx, P.name + '\u2019s turn \u2014 ' + P.role, x, y + 6, fs - 2, P.col, 'left', 900); wrap(ctx, '* ' + B.flavor, w, fs).slice(0, 3).forEach((s, i) => text(ctx, s, x, y + 30 + i * lh, fs, '#fff', 'left', 700)); return; }
    let items, title;
    if (B.ui === 'target') { title = (B.pick === 'fight' ? 'Fight' : B.pick === 'spare' ? 'Spare' : 'Act on') + ' who?'; items = liveEn().map(e => ({ n: e.d.name, mercy: e.mercy, hp: e.hp / e.max, ready: e.mercy >= 100 })); }
    else if (B.ui === 'act') { title = 'ACT \u00b7 ' + liveEn()[B.tgt].d.name; items = actList(m, liveEn()[B.tgt]); }
    else if (B.ui === 'item') { title = 'Items'; items = itemsList().map(i => ({ n: i.n, d: ITEMS[i.id].d })); }
    else { title = 'Use on who?'; items = S().party.map(p => ({ n: PARTY[p].name + '  ' + Math.max(0, S().hp[p]) + '/' + S().max[p] })); }
    text(ctx, title, x, y + 4, fs - 2, '#ffd27a', 'left', 900);
    const vis = Math.max(2, Math.floor((L.textH - 34) / lh)), off = Math.max(0, Math.min(B.sel - vis + 1, items.length - vis));
    items.slice(off, off + vis).forEach((it, k) => { const i = k + off, yy = y + 26 + k * lh, on = i === B.sel; if (on) { ctx.fillStyle = 'rgba(255,255,255,.08)'; rr(ctx, x - 6, yy - lh / 2, w + 8, lh, 6); ctx.fill(); cursorGem(ctx, x + 2, yy, t); }
      text(ctx, it.n + (it.cost ? '  ' + it.cost + '%' : ''), x + 16, yy, fs, it.dis ? '#6a6488' : it.ready ? '#ffe066' : it.team ? '#9cf0ff' : '#fff', 'left', on ? 900 : 700);
      if (it.mercy != null) { hpBar(ctx, x + w - 150, yy - 4, 60, 8, it.hp, 1, '#7bd66a'); hpBar(ctx, x + w - 80, yy - 4, 60, 8, it.mercy, 100, '#ffe066'); text(ctx, Math.round(it.mercy) + '%', x + w - 4, yy, 10, '#ffe066', 'right', 900); }
      if (on && (it.skill || it.d)) text(ctx, it.skill ? it.skill.d : it.d, x + w, yy, 10, '#a89cff', 'right', 700); });
    if (off > 0) text(ctx, '\u25b2', x + w - 4, y + 12, 10, '#a89cff'); if (off + vis < items.length) text(ctx, '\u25bc', x + w - 4, L.ty + L.textH - 10, 10, '#a89cff');
  }
  const W0 = L => L.W;
  function drawBox(ctx, t, L) {
    const bx = B.box.x, by = B.box.y, bw = B.box.w, bh = B.box.h;
    ctx.save(); ctx.fillStyle = 'rgba(8,4,24,.92)'; ctx.fillRect(bx, by, bw, bh); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.shadowColor = '#b05cff'; ctx.shadowBlur = 12; ctx.strokeRect(bx, by, bw, bh); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(bx, by, bw, bh); ctx.clip(); ctx.translate(bx, by);
    ctx.strokeStyle = 'rgba(176,92,255,.12)'; ctx.lineWidth = 1; for (let gx = (t * 10) % 20; gx < bw; gx += 20) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, bh); ctx.stroke(); } for (let gy = 0; gy < bh; gy += 20) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(bw, gy); ctx.stroke(); }
    for (const b of B.list) {
      if (b.kind === 'laser') { const on = b.age > b.warn; ctx.fillStyle = on ? '#fff' : `rgba(255,80,120,${0.25 + 0.25 * Math.sin(t * 30)})`; const ww = on ? b.bw : 2; if (b.hz) ctx.fillRect(0, b.pos - ww / 2, bw, ww); else ctx.fillRect(b.pos - ww / 2, 0, ww, bh); if (on) { ctx.save(); ctx.globalAlpha = 0.4; ctx.fillStyle = b.col; if (b.hz) ctx.fillRect(0, b.pos - ww, bw, ww * 2); else ctx.fillRect(b.pos - ww, 0, ww * 2, bh); ctx.restore(); } continue; }
      if (b.warn && b.age < b.warn) { ctx.strokeStyle = `rgba(255,233,74,${0.3 + 0.3 * Math.sin(t * 40)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 3, 0, TAU); ctx.stroke(); continue; }
      const c = b.col; ctx.save(); ctx.translate(b.x, b.y);
      if (b.shape === 'leaf') { ctx.rotate(b.age * 3); ell(ctx, 0, 0, b.r * 1.5, b.r * 0.8, c); ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(-b.r, -0.5, b.r * 2, 1); }
      else if (b.shape === 'bubble') { ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.stroke(); circ(ctx, -b.r * 0.35, -b.r * 0.35, b.r * 0.25, '#fff'); }
      else if (b.shape === 'drop') { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, -b.r * 2.2); ctx.quadraticCurveTo(b.r, 0, 0, b.r); ctx.quadraticCurveTo(-b.r, 0, 0, -b.r * 2.2); ctx.fill(); }
      else if (b.shape === 'star') { ctx.rotate(b.age * 4); star(ctx, 0, 0, b.r * 1.3, b.r * 0.55, c); }
      else if (b.shape === 'thorn') { ctx.rotate(Math.atan2(b.vy, b.vx)); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(b.r * 1.6, 0); ctx.lineTo(-b.r, -b.r * 0.8); ctx.lineTo(-b.r * 0.4, 0); ctx.lineTo(-b.r, b.r * 0.8); ctx.fill(); }
      else if (b.shape === 'note') { circ(ctx, 0, 0, b.r, c); ctx.fillStyle = c; ctx.fillRect(b.r - 2, -b.r * 2.4, 2.4, b.r * 2.4); ctx.fillRect(b.r - 2, -b.r * 2.4, 6, 3); }
      else if (b.shape === 'rock') { ctx.rotate(b.age * 2); ctx.fillStyle = '#a27b5c'; rr(ctx, -b.r, -b.r, b.r * 2, b.r * 2, b.r * 0.5); ctx.fill(); ctx.fillStyle = '#5fb35a'; ctx.fillRect(-b.r * 0.6, -b.r, b.r * 1.2, b.r * 0.5); }
      else if (b.shape === 'ink') { ell(ctx, 0, 0, b.r, b.r * 0.85, c); circ(ctx, -2, -2, 2, '#e8ecff'); circ(ctx, 2, -2, 2, '#e8ecff'); }
      else if (b.shape === 'spark') { ctx.rotate(b.age * 8); star(ctx, 0, 0, b.r * 1.3, b.r * 0.4, '#ffe94a', 4); }
      else if (b.shape === 'seed') { ctx.rotate(Math.atan2(b.vy, b.vx)); ell(ctx, 0, 0, b.r * 1.4, b.r * 0.8, '#e0b070'); ell(ctx, 1, -1, b.r * 0.5, b.r * 0.3, '#fff3d0'); }
      else { circ(ctx, 0, 0, b.r + 1.5, shade(c[0] === '#' && c.length === 7 ? c : '#ffffff', 0.55)); circ(ctx, 0, 0, b.r, c); circ(ctx, -b.r * 0.3, -b.r * 0.3, b.r * 0.35, 'rgba(255,255,255,.7)'); }
      ctx.restore(); }
    const so = B.soul; if (B.grazeFx > 0) { ctx.strokeStyle = 'rgba(255,240,160,.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(so.x, so.y, 14 + Math.random() * 3, 0, TAU); ctx.stroke(); }
    soulGem(ctx, so.x, so.y, t, so.inv > 0 ? (Math.sin(t * 40) > 0 ? 0.35 : 1) : 1);
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillRect(bx, by + bh + 4, bw * Math.max(0, B.dodgeT / (B.boss ? 6.5 : 4.8)), 3);
    text(ctx, 'Dodge! Skim close for SPARK', bx + bw / 2, by - 10, 11, '#ffd27a', 'center', 900);
  }
  return { start, update, draw, input, get on() { return !!B; }, get dbg() { return B ? { phase: B.phase, ui: B.ui, ci: B.ci, cur: B.order[B.ci], cmd: B.cmd, sel: B.sel, turn: B.turn, en: B.en.map(e => ({ id: e.id, hp: e.hp, mercy: e.mercy, gone: e.gone, how: e.how || null })), msgs: B.msgs.length, bullets: B.list ? B.list.length : 0 } : null; }, B: () => B };
}
