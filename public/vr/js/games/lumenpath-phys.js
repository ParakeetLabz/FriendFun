// Lumen Path — deterministic platformer simulation (no three.js; runs in node for level validation).
// Fixed step DT. Tile grid: y up, cell (cx,cy) spans [cx,cx+1]x[cy,cy+1]. Hero pos = bottom-centre.
export const DT = 1 / 120;
export const P = {
  g: 40, maxFall: 17, run: 7.6, accG: 75, accA: 48, fric: 70, jumpV: 14.2, cut: 0.5, coyote: 0.1, buffer: 0.13,
  wallFall: 3.2, wjX: 8.6, wjY: 13.2, wjLock: 0.16, glideFall: 2.3, dashV: 19, dashT: 0.15, bounceV: 20.5,
  hw: 0.3, hh: 0.82, gearPeriod: 3.2, lampT: 7, lampR: 10,
};
// tile codes
export const E_ = 0, SOLID = 1, ONEWAY = 2, SPK = 3, SPKD = 4, HAZ = 5, DOOR = 6, LITB = 7, DARKB = 8, DRAFT = 9, BRIDGE = 10, GEARA = 11, GEARB = 12, BOUNCE = 13;
const CH = { '#': SOLID, '=': ONEWAY, '^': SPK, 'v': SPKD, '!': HAZ, 'D': DOOR, '+': LITB, 'x': DARKB, '|': DRAFT, 'B': BRIDGE, '1': GEARA, '2': GEARB, 'k': BOUNCE };

export function parseLevel(L) {
  const rows = L.map, H = rows.length, W = Math.max(...rows.map(r => r.length));
  const grid = new Uint8Array(W * H), out = { W, H, grid, def: L, stars: [], orbs: [], lamps: [], cps: [], doors: [], exit: null, start: null, bridges: [], lightCells: [] };
  for (let r = 0; r < H; r++) { const row = rows[r], cy = H - 1 - r;
    for (let cx = 0; cx < W; cx++) { const c = row[cx] || ' ', i = cy * W + cx;
      if (CH[c] != null) grid[i] = CH[c];
      if (c === '|' ) grid[i] = DRAFT;
      if (c === 'S') out.start = { x: cx + 0.5, y: cy };
      if (c === 'C') out.cps.push({ x: cx + 0.5, y: cy });
      if (c === '*') out.stars.push({ x: cx + 0.5, y: cy + 0.5 });
      if (c === 'o') out.orbs.push({ x: cx + 0.5, y: cy + 0.5 });
      if (c === 'T') out.lamps.push({ x: cx + 0.5, y: cy + 0.5 });
      if (c === 'E') out.exit = { x: cx + 0.5, y: cy };
      if (c === 'B') out.bridges.push(i);
    } }
  // doors: vertical runs of D
  const seen = new Set();
  for (let cx = 0; cx < W; cx++) for (let cy = 0; cy < H; cy++) { const i = cy * W + cx; if (grid[i] !== DOOR || seen.has(i)) continue;
    let y1 = cy; while (y1 + 1 < H && grid[(y1 + 1) * W + cx] === DOOR) y1++;
    const cells = []; for (let y = cy; y <= y1; y++) { seen.add(y * W + cx); cells.push(y * W + cx); }
    out.doors.push({ x: cx, y0: cy, y1, cells }); }
  out.doorOf = new Int16Array(W * H).fill(-1); out.doors.forEach((d, k) => d.cells.forEach(i => out.doorOf[i] = k));
  // which lamps light each light/dark block
  const R = (L.lampR || P.lampR);
  out.lampsOf = new Map();
  for (let i = 0; i < grid.length; i++) if (grid[i] === LITB || grid[i] === DARKB) { const cx = i % W + 0.5, cy = (i / W | 0) + 0.5;
    const ls = []; out.lamps.forEach((l, k) => { if (Math.hypot(l.x - cx, l.y - cy) <= R) ls.push(k); }); out.lampsOf.set(i, ls); out.lightCells.push(i); }
  if (!out.start) out.start = { x: 1.5, y: 2 };
  out.movers = (L.movers || []).map(m => ({ ...m, w: m.w || 3, h: m.h || 0.5, period: m.period || 4, phase: m.phase || 0 }));
  out.crushers = (L.crushers || []).map(c => ({ ...c, w: c.w || 2, h: c.h || 1.5, period: c.period || 3, phase: c.phase || 0 }));
  return out;
}

export function createSim(lv) {
  const s = { lv, t: 0, steps: 0, time: 0, deaths: 0, won: false,
    h: null, cp: { ...lv.start }, cpIdx: -1,
    starGot: lv.stars.map(() => false), orbGot: lv.orbs.map(() => false), orbBank: lv.orbs.map(() => false), carried: 0,
    doorOpen: lv.doors.map(() => false), doorT: lv.doors.map(() => 0), lampT: lv.lamps.map(() => 0),
    bridge: new Map(), // cell -> {t: time since touched, gone}
    mov: lv.movers.map(m => ({ x: m.x, y: m.y, dx: 0, dy: 0 })), cru: lv.crushers.map(c => ({ x: c.x, y: c.y, dy: 0 })),
    gust: 0, gustWarn: 0, front: -1e9, prev: {}, ev: [] };
  spawn(s); placeDyn(s, 0); return s;
}
function spawn(s) {
  s.h = { x: s.cp.x, y: s.cp.y, vx: 0, vy: 0, face: 1, ground: true, gTime: 0, coy: 0, buf: 0, wall: 0, wjLock: 0, lockDir: 0, ledge: 0, climb: 0,
    dash: 0, dashDX: 0, dashDY: 0, canDash: true, glide: false, jumped: false, dead: 0, ride: -1, airT: 0, fallV: 0, stand: 0, inDraft: false, bounceT: 0 };
}
const ease = p => 0.5 - 0.5 * Math.cos(p * Math.PI * 2);
function placeDyn(s, t) {
  const lv = s.lv;
  lv.movers.forEach((m, k) => { const o = s.mov[k], p = ease(((t / m.period) + m.phase) % 1);
    const nx = m.x + (m.dx || 0) * p, ny = m.y + (m.dy || 0) * p; o.dx = nx - o.x; o.dy = ny - o.y; o.x = nx; o.y = ny; });
  lv.crushers.forEach((c, k) => { const o = s.cru[k], ph = ((t / c.period) + c.phase) % 1;
    // hold up 45%, slam 8%, hold down 17%, rise 30%
    let p; if (ph < 0.45) p = 0; else if (ph < 0.53) { const q = (ph - 0.45) / 0.08; p = q * q; } else if (ph < 0.7) p = 1; else p = 1 - (ph - 0.7) / 0.3;
    const ny = c.y - (c.drop || 3) * p; o.dy = ny - o.y; o.y = ny; o.p = p; o.ph = ph; });
}
export function gearOn(s, code) { const a = ((s.t / P.gearPeriod) % 1) < 0.5; return code === GEARA ? a : !a; }
export function gearWarn(s) { const f = (s.t / P.gearPeriod) % 0.5; return f > 0.5 - 0.42 / P.gearPeriod; }
export function lit(s, i) { const ls = s.lv.lampsOf.get(i); if (!ls) return false; for (const k of ls) if (s.lampT[k] > 0) return true; return false; }
export function solidCode(s, i) {
  const c = s.lv.grid[i];
  switch (c) {
    case SOLID: case BOUNCE: return 1;
    case DOOR: return s.doorOpen[s.lv.doorOf[i]] ? 0 : 1;
    case LITB: return lit(s, i) ? 1 : 0;
    case DARKB: return lit(s, i) ? 0 : 1;
    case BRIDGE: { const b = s.bridge.get(i); return b && b.gone ? 0 : 1; }
    case GEARA: case GEARB: return gearOn(s, c) ? 1 : 0;
    case ONEWAY: return 2;
  }
  return 0;
}
function cellSolid(s, cx, cy) {
  const lv = s.lv; if (cx < 0 || cx >= lv.W) return 1; if (cy < 0) return 0; if (cy >= lv.H) return 1;
  return solidCode(s, cy * lv.W + cx);
}
function boxes(s) { // dynamic solid AABBs
  const out = []; s.lv.movers.forEach((m, k) => out.push({ x0: s.mov[k].x, x1: s.mov[k].x + m.w, y0: s.mov[k].y, y1: s.mov[k].y + m.h, mv: k }));
  s.lv.crushers.forEach((c, k) => out.push({ x0: s.cru[k].x, x1: s.cru[k].x + c.w, y0: s.cru[k].y, y1: s.cru[k].y + c.h, cr: k })); return out;
}
// does box overlap a solid? returns list of solid rects
function solidsIn(s, x0, y0, x1, y1, prevY, dropping) {
  const r = [];
  for (let cy = Math.floor(y0); cy <= Math.floor(y1 - 1e-6); cy++) for (let cx = Math.floor(x0); cx <= Math.floor(x1 - 1e-6); cx++) {
    const c = cellSolid(s, cx, cy); if (!c) continue;
    if (c === 2) { if (dropping || prevY == null || prevY < cy + 1 - 0.02) continue; }
    r.push({ x0: cx, x1: cx + 1, y0: cy, y1: cy + 1, ow: c === 2, cx, cy });
  }
  for (const b of s._bx) if (x1 > b.x0 && x0 < b.x1 && y1 > b.y0 && y0 < b.y1) r.push(b);
  return r;
}
const ov = (h, b) => h.x + P.hw > b.x0 && h.x - P.hw < b.x1 && h.y + P.hh > b.y0 && h.y < b.y1;

export function step(s, inp) {
  const lv = s.lv, h = s.h, pr = s.prev, dt = DT; s.ev.length = 0;
  const jumpP = inp.jump && !pr.jump, dashP = inp.dash && !pr.dash, useP = inp.use && !pr.use;
  s.prev = { jump: inp.jump, dash: inp.dash, use: inp.use };
  s.t += dt; s.steps++; if (!s.won) s.time += dt;
  // dynamic world
  placeDyn(s, s.t); s._bx = boxes(s);
  for (let k = 0; k < s.lampT.length; k++) if (s.lampT[k] > 0) { s.lampT[k] -= dt; if (s.lampT[k] <= 0) { s.lampT[k] = 0; s.ev.push('lampoff'); } }
  for (let k = 0; k < s.doorT.length; k++) if (s.doorOpen[k]) s.doorT[k] = Math.min(1, s.doorT[k] + dt * 2);
  for (const [i, b] of s.bridge) { b.t += dt; if (!b.gone && b.t > 0.5) { b.gone = true; s.ev.push('crumble'); } }
  const G = lv.def.gust; s.gust = 0; s.gustWarn = 0;
  if (G) { const c = (s.t + (G.phase || 0)) % G.period; if (c < G.on) s.gust = G.dir * (c < 0.25 ? c / 0.25 : c > G.on - 0.3 ? (G.on - c) / 0.3 : 1); else if (c > G.period - 0.9) s.gustWarn = G.dir; }
  if (lv.def.chase) { const C = lv.def.chase; if (s.front < -1e8) s.front = lv.start.x - C.back; s.front += (s.time > (C.delay || 2) ? C.speed : 0) * dt; }
  if (s.won) { h.vx *= 0.9; return; }
  if (h.dead > 0) { h.dead -= dt; if (h.dead <= 0) respawn(s); return; }
  // riding mover
  if (h.ride >= 0) { const m = s.mov[h.ride]; h.x += m.dx; h.y += m.dy; }
  const dir = (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
  if (h.wjLock > 0) h.wjLock -= dt;
  const mdir = h.wjLock > 0 && dir === -h.lockDir ? 0 : dir;
  if (jumpP) h.buf = P.buffer; else h.buf = Math.max(0, h.buf - dt);
  h.coy = h.ground ? P.coyote : Math.max(0, h.coy - dt);
  // ledge hang / climb
  if (h.climb > 0) { h.climb -= dt; const k = 1 - Math.max(0, h.climb) / 0.22; h.y = h.cy0 + (h.cy1 - h.cy0) * Math.min(1, k * 1.6); h.x = h.cx0 + (h.cx1 - h.cx0) * Math.max(0, (k - 0.4) / 0.6);
    if (h.climb <= 0) { h.x = h.cx1; h.y = h.cy1; h.ground = true; h.vx = 0; h.vy = 0; } post(s, inp, useP); return; }
  if (h.ledge) {
    h.vx = 0; h.vy = 0; h.canDash = true;
    if (jumpP || (inp.u && !pr.u0) || (dir === h.ledge && h.ledgeHold > 0.2)) { // climb up
      h.climb = 0.22; h.cx0 = h.x; h.cy0 = h.y; h.cx1 = h.ledgeX; h.cy1 = h.ledgeY; h.ledge = 0; s.ev.push('climb'); s.prev.u0 = inp.u; return; }
    h.ledgeHold += dt;
    if (inp.d || dir === -h.ledge) { h.ledge = 0; h.wall = 0; h.ledgeCd = 0.25; if (dir === -h.ledge && !inp.d) { h.vx = dir * 4; } }
    s.prev.u0 = inp.u; post(s, inp, useP); return;
  }
  s.prev.u0 = inp.u;
  if (h.ledgeCd > 0) h.ledgeCd -= dt;
  // dash
  if (h.dashCd > 0) h.dashCd -= dt;
  if (dashP && h.canDash && h.dash <= 0 && !(h.dashCd > 0)) {
    let dx = dir, dy = inp.u ? 1 : (inp.d && !h.ground ? -1 : 0); if (!dx && !dy) dx = h.face; const n = Math.hypot(dx, dy);
    h.dashDX = dx / n; h.dashDY = dy / n; h.dash = P.dashT; h.dashCd = 0.32; h.canDash = false; h.glide = false; s.ev.push('dash'); if (dx) h.face = Math.sign(dx);
  }
  if (h.dash > 0) {
    h.dash -= dt; h.vx = h.dashDX * P.dashV; h.vy = h.dashDY * P.dashV * 0.85;
    if (h.dash <= 0) { h.vx *= 0.55; h.vy = h.vy > 0 ? h.vy * 0.45 : h.vy * 0.5; }
  } else {
    // horizontal
    const acc = h.ground ? P.accG : P.accA, target = mdir * P.run;
    if (mdir) { if (Math.abs(h.vx) <= P.run || Math.sign(h.vx) !== mdir) h.vx += Math.sign(target - h.vx) * Math.min(Math.abs(target - h.vx), acc * dt); h.face = mdir; }
    else if (h.ground) h.vx -= Math.sign(h.vx) * Math.min(Math.abs(h.vx), P.fric * dt);
    else h.vx -= Math.sign(h.vx) * Math.min(Math.abs(h.vx), 9 * dt);
    if (Math.abs(h.vx) > P.run && h.ground) h.vx -= Math.sign(h.vx) * Math.min(Math.abs(h.vx) - P.run, 30 * dt);
    if (s.gust) { const sh = sheltered(s, -Math.sign(s.gust)); if (!sh) h.vx += s.gust * (G.force || 22) * dt * (h.ground ? 0.55 : 1); h.gusted = !sh; } else h.gusted = false;
    // gravity
    let gmul = 1; if (h.vy > 0 && !inp.jump && h.jumped) { h.vy *= Math.pow(P.cut, dt * 60 / 4); }
    h.vy -= P.g * gmul * dt;
    // wall slide
    h.wall = 0;
    if (!h.ground && dir && h.vy < 0 && touchingWall(s, dir)) { h.wall = dir; if (h.vy < -P.wallFall) h.vy = Math.min(h.vy + 90 * dt, -P.wallFall); h.canDash = true; }
    // glide: hold jump while falling, after jump was released at least once in air (or pressed again)
    h.glide = false;
    if (!h.ground && !h.wall && h.vy < 0 && inp.jump && h.glideArm) { h.glide = true; if (h.vy < -P.glideFall) h.vy = Math.max(h.vy, -P.glideFall - 2) + (-P.glideFall - h.vy) * Math.min(1, 9 * dt); }
    if (!inp.jump && !h.ground) h.glideArm = true;
    if (h.vy < -P.maxFall) h.vy = -P.maxFall;
    // updraft
    h.inDraft = inDraft(s);
    if (h.inDraft) { if (h.glide) h.vy = Math.min(h.vy + 70 * dt, 9.5); else if (h.vy < 4) h.vy += 30 * dt; }
    // jumps
    if (h.buf > 0) {
      if (h.coy > 0) { h.vy = P.jumpV; h.ground = false; h.coy = 0; h.buf = 0; h.jumped = true; h.glideArm = false; h.ride = -1; s.ev.push('jump'); if (inp.d) {} }
      else if (!h.ground && (touchingWall(s, 1) || touchingWall(s, -1))) { const wd = touchingWall(s, 1) ? 1 : -1;
        h.vx = -wd * P.wjX; h.vy = P.wjY; h.wjLock = P.wjLock; h.lockDir = -wd; h.face = -wd; h.buf = 0; h.jumped = true; h.glideArm = false; h.wall = 0; s.ev.push('walljump'); }
      else if (!h.ground) h.glideArm = true;
    }
  }
  // drop through one-way
  const dropping = inp.d && inp.jump && h.ground && onOneway(s);
  if (dropping) { h.y -= 0.05; h.ground = false; h.vy = -2; h.buf = 0; }
  // integrate X
  h.x += h.vx * dt;
  let hit = solidsIn(s, h.x - P.hw, h.y + 0.01, h.x + P.hw, h.y + P.hh, null);
  for (const b of hit) { if (b.ow) continue; if (h.vx > 0 || (h.x < (b.x0 + b.x1) / 2)) h.x = Math.min(h.x, b.x0 - P.hw - 1e-4); else h.x = Math.max(h.x, b.x1 + P.hw + 1e-4); if (h.dash > 0 && Math.abs(h.dashDY) < 0.5) h.dash = 0; h.vx = 0; }
  // integrate Y
  const py = h.y; h.y += h.vy * dt; const wasG = h.ground; h.ground = false; h.ride = -1; let landed = null;
  hit = solidsIn(s, h.x - P.hw + 0.02, h.y, h.x + P.hw - 0.02, h.y + P.hh, py, dropping);
  for (const b of hit) {
    if (h.vy <= 0 && py >= b.y1 - 0.06 - (b.mv != null ? 0.1 : 0)) { h.y = b.y1; landed = b; }
    else if (!b.ow && h.vy > 0) { h.y = Math.min(h.y, b.y0 - P.hh - 1e-4); h.vy = 0; s.ev.push('bonk'); }
    else if (!b.ow && h.vy <= 0 && py < b.y1 - 0.06) { /* inside (squish) */ }
  }
  if (landed) { h.ground = true; const fv = -h.vy; h.vy = 0; h.canDash = true; h.jumped = false; h.glideArm = false;
    if (landed.mv != null) h.ride = landed.mv;
    if (!wasG) { h.fallV = fv; if (h.airT > 0.08 || fv > 6) s.ev.push('land'); }
    if (landed.cx != null) { const i = landed.cy * lv.W + landed.cx, c = lv.grid[i];
      if (c === BOUNCE) { h.vy = P.bounceV; h.ground = false; h.jumped = false; h.glideArm = true; s.ev.push('bounce'); h.bounceT = 0.3; }
      if (c === BRIDGE && !s.bridge.has(i)) { s.bridge.set(i, { t: 0, gone: false }); s.ev.push('creak'); } }
    // also neighbours under feet for bridges
    for (const cx of [Math.floor(h.x - P.hw + 0.05), Math.floor(h.x + P.hw - 0.05)]) { const i = (Math.round(h.y) - 1) * lv.W + cx; if (lv.grid[i] === BRIDGE && !s.bridge.has(i) && solidCode(s, i)) s.bridge.set(i, { t: 0, gone: false }); }
  }
  h.airT = h.ground ? 0 : h.airT + dt;
  // ledge grab
  if (!h.ground && h.vy <= 0 && dir && !(h.ledgeCd > 0) && h.dash <= 0) {
    const cx = Math.floor(h.x + dir * (P.hw + 0.08)), topY = h.y + P.hh, cy = Math.floor(topY - 0.05);
    if (cellSolid(s, cx, cy) === 1 && !cellSolid(s, cx, cy + 1) && !cellSolid(s, cx, cy + 2) && topY - (cy + 1) > -0.3 && topY - (cy + 1) < 0.12 && !cellSolid(s, Math.floor(h.x), cy + 1)) {
      h.ledge = dir; h.ledgeHold = 0; h.y = cy + 1 - P.hh + 0.05; h.vx = 0; h.vy = 0; h.ledgeX = cx + 0.5 - dir * 0.15; h.ledgeY = cy + 1; h.face = dir; s.ev.push('grab'); h.canDash = true;
    }
  }
  // squish: still overlapping a solid after move
  const sq = solidsIn(s, h.x - P.hw + 0.08, h.y + 0.08, h.x + P.hw - 0.08, h.y + P.hh - 0.08, null).filter(b => !b.ow);
  if (sq.length) { const cr = sq.find(b => b.cr != null || b.mv != null); if (cr && cr.mv != null) { h.y = cr.y1; } else return die(s); }
  post(s, inp, useP);
}
function post(s, inp, useP) {
  const lv = s.lv, h = s.h;
  // hazards
  const x0 = h.x - P.hw + 0.06, x1 = h.x + P.hw - 0.06, y0 = h.y + 0.04, y1 = h.y + P.hh - 0.06;
  for (let cy = Math.floor(y0); cy <= Math.floor(y1); cy++) for (let cx = Math.floor(x0); cx <= Math.floor(x1); cx++) {
    if (cx < 0 || cx >= lv.W || cy < 0 || cy >= lv.H) continue; const c = lv.grid[cy * lv.W + cx];
    if (c === SPK && y0 < cy + 0.45 && x1 > cx + 0.12 && x0 < cx + 0.88) return die(s);
    if (c === SPKD && y1 > cy + 0.55 && x1 > cx + 0.12 && x0 < cx + 0.88) return die(s);
    if (c === HAZ) return die(s);
  }
  for (let k = 0; k < lv.crushers.length; k++) { const c = lv.crushers[k], o = s.cru[k]; if (o.dy < 0 && x1 > o.x && x0 < o.x + c.w && y1 > o.y - 0.05 && y0 < o.y + 0.3) return die(s); }
  if (h.y < -2) return die(s);
  if (lv.def.chase && h.x < s.front + 0.2) return die(s);
  const hx = h.x, hy = h.y + P.hh / 2;
  lv.stars.forEach((st, k) => { if (!s.starGot[k] && Math.abs(st.x - hx) < 0.75 && Math.abs(st.y - hy) < 0.85) { s.starGot[k] = true; s.ev.push('star'); } });
  lv.orbs.forEach((o, k) => { if (!s.orbGot[k] && Math.abs(o.x - hx) < 0.75 && Math.abs(o.y - hy) < 0.85) { s.orbGot[k] = true; s.carried++; s.ev.push('orb'); } });
  if (s.carried > 0) lv.doors.forEach((d, k) => { if (!s.doorOpen[k] && hx + P.hw + 0.25 > d.x && hx - P.hw - 0.25 < d.x + 1 && h.y < d.y1 + 1 && h.y + P.hh > d.y0) { s.doorOpen[k] = true; s.carried--; s.ev.push('door'); } });
  lv.cps.forEach((c, k) => { if (k > s.cpIdx && Math.abs(c.x - hx) < 0.8 && h.y > c.y - 0.5 && h.y < c.y + 2) { s.cpIdx = k; s.cp = { x: c.x, y: c.y }; s.ev.push('checkpoint');
    s.orbBank = s.orbGot.slice(); s.bankCarried = s.carried; } });
  lv.lamps.forEach((l, k) => { if (Math.abs(l.x - hx) < 1.3 && Math.abs(l.y - hy) < 1.4 && (useP || lv.def.lampTouch)) { if (s.lampT[k] < (lv.def.lampTime || P.lampT) - 0.3) s.ev.push('lamp'); s.lampT[k] = lv.def.lampTime || P.lampT; } });
  if (lv.exit && Math.abs(lv.exit.x - hx) < 0.7 && h.y > lv.exit.y - 0.3 && h.y < lv.exit.y + 1.6) { s.won = true; s.ev.push('win'); }
}
function die(s) { const h = s.h; if (h.dead > 0) return; h.dead = 0.75; s.deaths++; s.ev.push('die'); h.vx = 0; h.vy = 0; }
function respawn(s) {
  spawn(s); s.bridge.clear();
  // orbs collected after the last checkpoint return
  s.orbGot = s.orbBank.slice(); s.carried = s.bankCarried || 0;
  s.orbGot.forEach((g, k) => { });
  if (s.lv.def.chase) s.front = s.cp.x - s.lv.def.chase.back;
  s.ev.push('respawn');
}
function touchingWall(s, d) { const h = s.h, cx = Math.floor(h.x + d * (P.hw + 0.06));
  for (const yy of [h.y + 0.15, h.y + P.hh - 0.15]) { const c = cellSolid(s, cx, Math.floor(yy)); if (c === 1) return true; }
  for (const b of s._bx) if ((d > 0 ? Math.abs(b.x0 - (h.x + P.hw)) < 0.08 : Math.abs(b.x1 - (h.x - P.hw)) < 0.08) && h.y + P.hh > b.y0 && h.y < b.y1) return true;
  return false; }
function onOneway(s) { const h = s.h, cy = Math.round(h.y) - 1; if (Math.abs(h.y - Math.round(h.y)) > 0.02) return false;
  for (const cx of [Math.floor(h.x - P.hw + 0.02), Math.floor(h.x + P.hw - 0.02)]) { const c = cellSolid(s, cx, cy); if (c === 1) return false; }
  return cellSolid(s, Math.floor(h.x), cy) === 2; }
function inDraft(s) { const h = s.h, lv = s.lv, cx = Math.floor(h.x), cy = Math.floor(h.y + 0.4); if (cx < 0 || cx >= lv.W || cy < 0 || cy >= lv.H) return false; return lv.grid[cy * lv.W + cx] === DRAFT; }
function sheltered(s, up) { const h = s.h, cy = Math.floor(h.y + 0.4); for (let k = 1; k <= 3; k++) { const cx = Math.floor(h.x) + up * k; if (cellSolid(s, cx, cy) === 1 || cellSolid(s, cx, cy + 1) === 1) return true; } return false; }
export function starsGot(s) { return s.starGot.filter(Boolean).length; }
