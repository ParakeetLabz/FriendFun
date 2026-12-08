// Golden Court — simulation: ball physics (rim/backboard/net/floor), shooting model, athlete movement & actions, game rules, Bot AI.
import { C } from './goldencourt-arena.js?v=1';
const G = 9.8, DRAG = 0.04, PI = Math.PI, R = C.BALL_R, clamp = (v, a, b) => v < a ? a : v > b ? b : v, rnd = (a, b) => a + Math.random() * (b - a);
export const FILL = 0.54, SWEET = 0.86, PERFECT_W = 0.055, GOOD_W = 0.16;
export const SD_ANG = [86, 45, 0, -45, -86];

export function newAth(team) {
  return { team, x: 6, z: 0, y: 0, vx: 0, vz: 0, vy: 0, yaw: Math.PI / 2, speed: 0, act: 'idle', actT: 0, hand: -1, hasBall: false, dribble: false, def: false, relT: -1, sub: '', subT: 0,
    stamina: 1, cool: 0, celeType: 0, ctrl: { mx: 0, mz: 0, sprint: false, shoot: false, steal: false, cross: false, fake: false, q: null }, _sh: false, ball: null, jumped: false, latV: 0, fwdV: 0, sqT: 0 };
}

export function createSim(T, W) {
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const S = { balls: [], ath: [], ev: [], mode: 'title', phase: 'idle', phaseT: 0, score: [0, 0], poss: 0, shotClock: 12, diff: 1, target: 11, sd: null, pr: null, t: 0, lastScore: null };
  const RIMS = W.hoops.map(H => ({ H, c: V(H.s * C.RIM_X, C.RIM_Y, 0), s: H.s, vib: 0, bend: 0, bendV: 0 }));
  const MAIN = RIMS.find(r => r.s > 0);
  const ev = (k, o = {}) => S.ev.push(Object.assign({ k }, o));
  S.MAIN = MAIN; S.RIMS = RIMS;

  // ---------------- balls ----------------
  S.newBall = (skin = 'classic', money = false) => { const b = { p: V(0, 1, 0), v: V(), w: V(), owner: -1, shot: null, money, skin, mesh: W.makeBall(skin), blob: W.blob(0.34), age: 0, grace: 0, clT: 0, dead: false, passTo: -1 }; S.balls.push(b); return b; };
  S.removeBall = b => { W.scene.remove(b.mesh); W.scene.remove(b.blob); b.dead = true; S.balls = S.balls.filter(x => x !== b); };
  S.clearBalls = () => { for (const b of [...S.balls]) S.removeBall(b); };
  const tq = V(), tn = V(), tv = V();
  function stepBall(b, dt) {
    const p = b.p, v = b.v, py = p.y;
    v.y -= G * dt; p.addScaledVector(v, dt); v.multiplyScalar(Math.exp(-dt * DRAG));
    b.clT -= dt;
    for (const r of RIMS) {
      const dx = p.x - r.c.x, dz = p.z - r.c.z, dy = p.y - r.c.y, rh = Math.hypot(dx, dz);
      if (Math.abs(dy) < 0.3 && rh < C.RIM_R + 0.3) {
        if (rh > 1e-4) tq.set(r.c.x + dx / rh * C.RIM_R, r.c.y, r.c.z + dz / rh * C.RIM_R); else tq.set(r.c.x + C.RIM_R, r.c.y, r.c.z);
        tn.copy(p).sub(tq); const d = tn.length(), md = R + 0.0095;
        if (d < md && d > 1e-6) {
          tn.divideScalar(d); p.copy(tq).addScaledVector(tn, md);
          const vn = v.dot(tn);
          if (vn < 0) { v.addScaledVector(tn, -vn * 1.52); tv.copy(tn).multiplyScalar(v.dot(tn)); v.sub(tv).multiplyScalar(0.84).add(tv);
            if (-vn > 0.35 && b.clT <= 0) { ev('clank', { v: clamp(-vn / 4, 0.2, 1.3) }); b.clT = 0.07; }
            r.vib = Math.min(1, r.vib + -vn * 0.15); if (b.shot) b.shot.rim = true; }
        }
        if (b.shot && !b.shot.made && r === MAIN && py >= r.c.y && p.y < r.c.y && rh < C.RIM_R - 0.035 && v.y < 0) { b.shot.made = true; S.made(b); }
        if (rh < C.RIM_R + 0.02 && p.y < r.c.y + 0.02 && p.y > r.c.y - 0.46) { const k = Math.exp(-dt * 4.5); v.x = v.x * k - dx * 9 * dt; v.z = v.z * k - dz * 9 * dt; v.y *= Math.exp(-dt * 1.4); b.inNet = r; }
      }
      const fx = r.s * C.BOARD_X, side = (p.x - fx) * r.s;
      if (side > -R && side < 0.07 && Math.abs(p.z) < 0.93 && p.y > 2.86 && p.y < 3.99 && v.x * r.s > 0) {
        p.x = fx - r.s * R; const imp = Math.abs(v.x); v.x = -v.x * 0.58; v.y *= 0.93; v.z *= 0.9;
        if (imp > 0.4) ev('board', { v: clamp(imp / 5, 0.2, 1.2) }); if (b.shot) b.shot.board = true; W.hoops[RIMS.indexOf(r)].shake = Math.min(1, imp * 0.12);
      }
    }
    if (p.y < R) { p.y = R; if (v.y < 0) { const imp = -v.y; v.y = imp * 0.74; if (v.y < 0.4) v.y = 0; v.x *= 0.9; v.z *= 0.9; if (imp > 0.9) ev('bounce', { v: clamp(imp / 6, 0.15, 1) }); if (b.shot) b.shot.floor = true; } }
    if (p.y <= R + 0.002 && v.y === 0) { const k = Math.exp(-dt * 0.8); v.x *= k; v.z *= k; }
  }

  // ---------------- shot model ----------------
  function solve(P, tg, deg) {
    let th = deg * PI / 180; const dx = tg.x - P.x, dz = tg.z - P.z, D = Math.max(0.05, Math.hypot(dx, dz)), H = tg.y - P.y; let den = 0;
    for (let i = 0; i < 20; i++) { const c = Math.cos(th); den = 2 * c * c * (D * Math.tan(th) - H); if (den > 0.05) break; th += 0.04; }
    const sp = Math.sqrt(G * D * D / den), vh = sp * Math.cos(th), tf = D / Math.max(0.5, vh), dk = 1 + DRAG * tf * 0.5; // compensate stepBall's air drag so aimed balls land on target
    return V(dx / D * vh * dk, sp * Math.sin(th) * dk, dz / D * vh * dk);
  }
  S.solve = solve;
  const distRim = (x, z) => Math.hypot(x - C.RIM_X, z);
  S.isThree = (x, z) => distRim(x, z) >= C.ARC - 0.03 || (Math.abs(z) >= C.CORNER_Z - 0.03 && x > C.RIM_X - 1.5);
  S.grade = m => { const tdiff = m - SWEET, a = Math.abs(tdiff); return { tdiff, perfect: a <= PERFECT_W, good: a <= GOOD_W, q: a <= PERFECT_W ? 1 : clamp(1 - (a - PERFECT_W) / 0.42, 0, 1), label: a <= PERFECT_W ? 'PERFECT' : a <= GOOD_W ? 'GOOD' : tdiff < 0 ? 'EARLY' : 'LATE' }; };
  function contestOf(i) {
    const a = S.ath[i], d = S.ath[1 - i]; if (!d || S.mode !== 'duel') return 0;
    const dist = Math.hypot(d.x - a.x, d.z - a.z), tox = C.RIM_X - a.x, toz = -a.z, tl = Math.hypot(tox, toz) || 1, dot = ((d.x - a.x) * tox + (d.z - a.z) * toz) / (dist * tl || 1);
    if (dot < 0.1) return 0; let c = clamp((1.9 - dist) / 1.3, 0, 1); if (!(d.act === 'block' || d.y > 0.15)) c *= 0.55; return c;
  }
  function release(i, m, kind) {
    const a = S.ath[i], b = a.ball; if (!b) return;
    const P = b.p.clone(); if (a.ballPos) P.copy(a.ballPos);
    const dx = C.RIM_X - P.x, dz = -P.z, D = Math.hypot(dx, dz) || 1, dir = V(dx / D, 0, dz / D), perp = V(-dir.z, 0, dir.x);
    const gr = kind === 'jump' ? S.grade(m) : { perfect: false, good: true, q: 0.85, label: '', tdiff: 0 };
    const con = contestOf(i);
    let e, along, lat;
    if (kind === 'jump') { e = gr.perfect ? 0.012 : 0.05 + (1 - gr.q) * 0.44; e += con * (gr.perfect ? 0.1 : 0.26); e *= 1 + Math.max(0, D - 7.2) * 0.14;
      along = Math.sign(gr.tdiff || 1) * e * rnd(0.55, 1); lat = rnd(-0.5, 0.5) * e * 0.9; }
    else { e = 0.02 + con * 0.32 + (Math.random() < 0.12 ? 0.14 : 0) * (1 - (a.skill || 0)); along = rnd(-1, 1) * e; lat = rnd(-1, 1) * e * 0.6; }
    const aim = V(C.RIM_X, C.RIM_Y, 0).addScaledVector(dir, 0.03 + along).addScaledVector(perp, lat);
    b.owner = -1; b.p.copy(P); b.v.copy(solve(P, aim, kind === 'layup' ? 63 : D < 3 ? 57 : 51)); b.w.copy(dir).cross(V(0, 1, 0)).multiplyScalar(15);
    const pts = S.mode === 'showdown' ? (b.money ? 2 : 1) : S.mode === 'duel' ? (S.isThree(a.x, a.z) ? 2 : 1) : (S.isThree(a.x, a.z) ? 3 : 2);
    b.shot = { by: i, team: a.team, pts, t: 0, rim: false, board: false, floor: false, made: false, q: gr.q, perfect: gr.perfect, kind, contest: con, x: a.x, z: a.z, D };
    a.hasBall = false; a.ball = null; a.relT = 0; b.grace = 0.3;
    ev('release', { i, label: gr.label, perfect: gr.perfect, good: gr.good, kind, m });
    if (S.mode === 'duel') S.shotClockHold = true;
  }
  S.made = (b) => {
    const s = b.shot; s.swish = !s.rim && !s.board; ev('score', { pts: s.pts, swish: s.swish, by: s.by, team: s.team, dunk: s.kind === 'dunk', kind: s.kind, perfect: s.perfect, money: b.money });
    S.onMade && S.onMade(b);
  };

  // ---------------- athletes ----------------
  function give(i, b) { const a = S.ath[i]; a.hasBall = true; a.ball = b; b.owner = i; b.shot = null; b.passTo = -1; a.dribble = S.mode !== 'showdown'; a.relT = -1; }
  S.give = give;
  function startShot(i) {
    const a = S.ath[i]; if (!a.hasBall) return;
    const D = distRim(a.x, a.z), sp = Math.hypot(a.vx, a.vz), tow = sp > 0.1 ? ((C.RIM_X - a.x) * a.vx + (-a.z) * a.vz) / (D * sp) : 0;
    a.actT = 0; a.relT = -1; a.jumped = false; a.dribble = false;
    if (S.mode !== 'showdown' && D < 2.9 && D > 0.9 && sp > 2.2 && tow > 0.55 && (a.ctrl.sprint || sp > 4.6)) { a.act = 'dunk'; a.sub = 'gather'; a.subT = 0; ev('gather', { i }); return; }
    if (S.mode !== 'showdown' && D < 2.4 && D > 0.6) { a.act = 'layup'; return; }
    a.act = 'shoot';
  }
  function stealTry(i) {
    const a = S.ath[i], h = S.ath[1 - i]; if (!h || !h.hasBall || !h.ballPos) return;
    const d = Math.hypot(h.x - a.x, h.z - a.z); const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), dot = ((h.x - a.x) * fx + (h.z - a.z) * fz) / (d || 1);
    if (d > 1.4 || dot < 0.3) { ev('whiff', { i }); return; }
    const bx = h.ballPos.x - h.x, bz = h.ballPos.z - h.z, shield = (bx * (a.x - h.x) + bz * (a.z - h.z)) < 0;
    let ch = 0.3 + (h.act === 'cross' ? 0.25 : 0) - (shield ? 0.16 : 0) + (h.act === 'fake' ? 0.15 : 0);
    if (Math.random() < ch) { const b = h.ball; h.hasBall = false; h.ball = null; h.cool = 0.7; b.owner = -1; b.shot = null; b.grace = 0.15; b.p.copy(h.ballPos);
      b.v.set((a.x - h.x) / (d || 1) * 2.2 + rnd(-0.8, 0.8), 2.4, (a.z - h.z) / (d || 1) * 2.2 + rnd(-0.8, 0.8)); ev('steal', { i }); S.onTurnover && S.onTurnover(1 - i, 'steal'); }
    else { a.cool = 0.35; ev('whiff', { i }); }
  }
  function blockCheck(i) {
    const a = S.ath[i]; if (a.y < 0.15) return;
    const hx = a.x + Math.sin(a.yaw) * 0.25, hz = a.z + Math.cos(a.yaw) * 0.25, hy = a.y + 2.45;
    for (const b of S.balls) { if (!b.shot || b.shot.by === i || b.shot.t > 0.42 || b.shot.blocked) continue;
      if (Math.hypot(b.p.x - hx, b.p.y - hy, b.p.z - hz) < 0.5 && Math.random() < 0.75) { b.shot.blocked = true; b.shot.made = true; // can't score
        b.v.set(-b.v.x * 0.35 + rnd(-1.5, 1.5), -1.5, -b.v.z * 0.35 + rnd(-2, 2)); ev('block', { i }); S.shotClockHold = false; } }
    const h = S.ath[1 - i];
    if (h && h.act === 'dunk' && (h.sub === 'air') && Math.hypot(h.x - a.x, h.z - a.z) < 1.0 && !h.blockTried) { h.blockTried = true; if (Math.random() < 0.3) { const b = h.ball; if (b) { h.hasBall = false; h.ball = null; b.owner = -1; b.shot = { blocked: true, made: true, by: 1 - i, t: 1 }; b.v.set(-3, 0.5, rnd(-2, 2)); } h.sub = 'fall'; h.subT = 0; ev('block', { i }); } }
  }
  const inPlay = () => S.phase === 'live' || S.mode === 'practice' || S.mode === 'title';
  function updAth(i, dt) {
    const a = S.ath[i], c = a.ctrl; a.actT += dt; a.cool -= dt; if (a.relT >= 0) a.relT += dt;
    const pressed = c.shoot && !a._sh, released = !c.shoot && a._sh; a._sh = c.shoot;
    const live = inPlay();
    let canMove = live && (a.act === 'idle' || a.act === 'cross'), maxSp = 0;
    // air physics
    if (a.y > 0 || a.vy > 0) { a.y += a.vy * dt; a.vy -= G * dt; if (a.y <= 0) { a.y = 0; a.vy = 0; a.landed = true; ev('land', { i }); } }
    switch (a.act) {
      case 'idle':
        if (live && pressed) { if (a.hasBall) startShot(i); else if (S.mode === 'duel' ? a.def : S.mode === 'practice') { a.act = 'block'; a.actT = 0; a.vy = 3.3; a.y = 0.001; a.landed = false; } }
        else if (live && c.cross && a.hasBall && a.dribble) { a.act = 'cross'; a.actT = 0; const s = a.hand, px = Math.cos(a.yaw) * s, pz = -Math.sin(a.yaw) * s; a.vx -= px * 4.2; a.vz -= pz * 4.2; ev('cross', { i });
          const d = S.ath[1 - i]; if (d && S.mode === 'duel' && Math.hypot(d.x - a.x, d.z - a.z) < 1.7 && Math.random() < 0.16 + (d.act === 'steal' ? 0.3 : 0)) { d.act = 'stumble'; d.actT = 0; ev('ankle', { i: 1 - i }); } }
        else if (live && c.steal && !a.hasBall && a.cool <= 0 && S.mode === 'duel') { a.act = 'steal'; a.actT = 0; a.stole = false; }
        else if (live && c.fake && a.hasBall) { a.act = 'fake'; a.actT = 0; ev('fake', { i }); }
        break;
      case 'cross': if (a.actT >= 0.36) { a.act = 'idle'; a.hand = -a.hand; } break;
      case 'steal': if (!a.stole && a.actT > 0.16) { a.stole = true; stealTry(i); } if (a.actT > 0.45) a.act = 'idle'; break;
      case 'block': blockCheck(i); if (a.landed && a.actT > 0.3) { a.act = 'idle'; a.landed = false; } break;
      case 'fake': if (a.actT > 0.5) { a.act = 'idle'; a.dribble = S.mode !== 'showdown'; } break;
      case 'stumble': if (a.actT > 0.6) a.act = 'idle'; break;
      case 'cele': if (a.actT > 1.3) a.act = 'idle'; break;
      case 'pick': if (a.actT > 0.42) { a.act = 'hold'; a.actT = 0; } break;
      case 'hold': if (live && a.hasBall && (pressed || (c.shoot && a.actT > 0.05 && S.mode === 'showdown'))) startShot(i); break;
      case 'shoot': {
        a.vx *= Math.exp(-dt * 8); a.vz *= Math.exp(-dt * 8);
        if (!a.jumped && a.actT >= 0.16) { a.jumped = true; a.vy = 3.0; a.y = 0.001; a.landed = false; }
        a.meter = a.actT / FILL;
        if (a.relT < 0 && a.hasBall && (released || (a.jumped && a.landed))) { const m = c.q != null ? c.q : a.meter; c.q = null; release(i, a.landed ? Math.max(m, 1.2) : m, 'jump'); }
        if (a.relT > 0.25 && a.landed) { a.act = 'idle'; a.landed = false; }
        break; }
      case 'layup': {
        const D = distRim(a.x, a.z), tx = (C.RIM_X - 0.35 - a.x), tz = -a.z, tl = Math.hypot(tx, tz) || 1, sp = clamp(D * 2, 1, 3.6);
        if (a.relT < 0) { a.vx = tx / tl * sp; a.vz = tz / tl * sp; } else { a.vx *= 0.9; a.vz *= 0.9; }
        if (!a.jumped && a.actT >= 0.12) { a.jumped = true; a.vy = 3.4; a.y = 0.001; a.landed = false; }
        if (a.relT < 0 && a.actT >= 0.42 && a.hasBall) release(i, 0, 'layup');
        if (a.landed && a.relT > 0.2) { a.act = 'idle'; a.landed = false; }
        a.x += a.vx * dt; a.z += a.vz * dt; break; }
      case 'dunk': dunk(i, dt); break;
    }
    // locomotion
    if (canMove) {
      maxSp = a.def ? 4.4 : 4.3; if (c.sprint && a.stamina > 0.05) { maxSp = 6.3; a.stamina -= dt * 0.22; } else a.stamina = Math.min(1, a.stamina + dt * 0.15);
      if (a.hasBall) maxSp *= 0.92; const m = Math.min(1, Math.hypot(c.mx, c.mz));
      const tx = c.mx * maxSp, tz = c.mz * maxSp, k = 1 - Math.exp(-dt * (m > 0.1 ? 7 : 9));
      const ovx = a.vx, ovz = a.vz;
      a.vx += (tx - a.vx) * k; a.vz += (tz - a.vz) * k;
      const sp0 = Math.hypot(ovx, ovz), sp1 = Math.hypot(a.vx, a.vz); a.sqT -= dt;
      if (sp0 > 2.6 && a.sqT <= 0 && (ovx * tx + ovz * tz) < sp0 * maxSp * m * 0.2 && m > 0.3) { ev('squeak', { i }); a.sqT = 0.35; }
      if (sp1 > 3 && Math.random() < dt * 0.6 && a.sqT <= 0) { ev('squeak', { i, soft: 1 }); a.sqT = 0.5; }
    } else if (a.act !== 'layup' && a.act !== 'dunk' && a.act !== 'shoot') { const k = Math.exp(-dt * 10); a.vx *= k; a.vz *= k; }
    if (a.act !== 'layup' && a.act !== 'dunk') { a.x += a.vx * dt; a.z += a.vz * dt; }
    const xmin = S.mode === 'title' ? -13.6 : 0.4; a.x = clamp(a.x, xmin, 13.7); a.z = clamp(a.z, -7.3, 7.3);
    a.speed = Math.hypot(a.vx, a.vz);
    // facing
    let fx = a.vx, fz = a.vz;
    const opp = S.ath[1 - i];
    if (a.def && opp) { fx = opp.x - a.x; fz = opp.z - a.z; }
    else if (a.act === 'shoot' || a.act === 'hold' || a.act === 'fake' || (a.hasBall && a.speed < 1.2) || a.act === 'layup' || (a.act === 'dunk' && a.sub !== 'fall')) { fx = C.RIM_X - a.x; fz = -a.z; }
    else if (a.speed < 0.6) { fx = Math.sin(a.yaw); fz = Math.cos(a.yaw); }
    if (a.act === 'pick' && a.pickPos) { fx = a.pickPos.x - a.x; fz = a.pickPos.z - a.z; }
    const ty = Math.atan2(fx, fz); let dy = ty - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); a.yaw += dy * (1 - Math.exp(-dt * 11));
    const cy = Math.cos(a.yaw), sy = Math.sin(a.yaw); a.latV = a.vx * cy - a.vz * sy; a.fwdV = a.vx * sy + a.vz * cy;
  }
  function dunk(i, dt) {
    const a = S.ath[i]; a.subT += dt;
    const fx = C.RIM_X - a.x, fz = -a.z, fl = Math.hypot(fx, fz) || 1;
    if (a.sub === 'gather') { a.vx *= Math.exp(-dt * 3); a.vz *= Math.exp(-dt * 3); a.x += a.vx * dt; a.z += a.vz * dt;
      if (a.subT > 0.2) { a.sub = 'air'; a.subT = 0; a.vy = 4.5; a.y = 0.001; a.landed = false; a.blockTried = false; const T0 = 0.44, dist = Math.max(0, fl - 0.5); a.vx = fx / fl * dist / T0; a.vz = fz / fl * dist / T0; ev('takeoff', { i }); } }
    else if (a.sub === 'air') { a.x += a.vx * dt; a.z += a.vz * dt; if (a.subT > 0.44) { a.sub = 'slam'; a.subT = 0; a.vx = a.vz = 0; } }
    else if (a.sub === 'slam') { a.vy = Math.max(a.vy, 0) * 0.5; if (a.subT > 0.09 && a.ball) { const b = a.ball; a.hasBall = false; a.ball = null; b.owner = -1; b.p.set(C.RIM_X, C.RIM_Y + 0.2, 0); b.v.set(0, -6.5, 0);
        b.shot = { by: i, team: a.team, pts: S.mode === 'duel' ? 1 : 2, t: 0, rim: true, board: false, floor: false, made: false, kind: 'dunk', q: 1, perfect: true, x: a.x, z: a.z };
        a.relT = 0; a.sub = 'hang'; a.subT = 0; MAIN.bendV -= 3.2; ev('dunk', { i }); W.hoops[RIMS.indexOf(MAIN)].net.kick(V(0, -7, 0)); } }
    else if (a.sub === 'hang') { a.vy = 0; const tgtY = 0.98; a.y += (tgtY - a.y) * Math.min(1, dt * 10); a.x += (C.RIM_X - 0.48 - a.x) * Math.min(1, dt * 6); a.z += (0 - a.z) * Math.min(1, dt * 6);
      a.rimL = a.rimL || V(); a.rimR = a.rimR || V(); a.rimL.set(C.RIM_X - C.RIM_R * 0.8, C.RIM_Y + MAIN.bend * 0.3, 0.14); a.rimR.set(C.RIM_X - C.RIM_R * 0.8, C.RIM_Y + MAIN.bend * 0.3, -0.14);
      MAIN.bend = Math.min(MAIN.bend, -0.08); if (a.subT > 0.45) { a.sub = 'fall'; a.subT = 0; a.vy = 0; a.vx = -0.8; } }
    else if (a.sub === 'fall') { a.x += a.vx * dt; if (a.landed || a.y <= 0) { a.act = 'idle'; a.sub = ''; a.landed = false; a.y = 0; } }
    if (a.sub !== 'hang') { a.rimL = a.rimR = null; }
  }
  function separate() { const [a, b] = S.ath; if (!a || !b) return; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), md = 0.72;
    if (d < md && d > 1e-4) { const push = (md - d) / 2, nx = dx / d, nz = dz / d; a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push; } }

  // ---------------- per-frame step ----------------
  S.step = (dt) => {
    S.t += dt; S.phaseT += dt;
    for (const r of RIMS) { r.bendV += (-r.bend * 160 - r.bendV * 9) * dt; r.bend += r.bendV * dt; r.bend = clamp(r.bend, -0.22, 0.12); r.vib *= Math.exp(-dt * 7);
      r.H.pivot.rotation.z = r.s * (r.bend + Math.sin(S.t * 70) * r.vib * 0.012); r.H.rimMesh.getWorldPosition(r.c);
      const hs = r.H.shake || 0; r.H.board.position.y = 3.425 + Math.sin(S.t * 55) * hs * 0.01; r.H.shake = hs * Math.exp(-dt * 6); }
    for (let i = 0; i < S.ath.length; i++) updAth(i, dt);
    separate();
    // balls
    const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
    for (const b of [...S.balls]) {
      b.age += dt; b.grace -= dt;
      if (b.owner >= 0) { const a = S.ath[b.owner]; if (a && a.ballPos) { b.v.copy(a.ballPos).sub(b.p).divideScalar(Math.max(dt, 1e-3)); b.p.copy(a.ballPos); } continue; }
      if (b.shot) b.shot.t += dt;
      for (let k = 0; k < sub; k++) stepBall(b, dt / sub);
      // pickups
      if (inPlay() && b.grace <= 0 && S.mode !== 'showdown') for (let i = 0; i < S.ath.length; i++) { const a = S.ath[i];
        if ((S.mode === 'title' && i > 0) || a.hasBall || a.cool > 0 || !(a.act === 'idle' || a.act === 'cross' || a.act === 'block' || a.act === 'steal')) continue;
        const sh = b.shot; if (sh && !(sh.rim || sh.board || sh.floor || sh.blocked || sh.t > 2.4)) continue; if (sh && sh.made && !sh.blocked) continue;
        if (Math.hypot(b.p.x - a.x, b.p.z - a.z) < 0.62 && b.p.y < 2.35 + a.y) { give(i, b); a.act = 'idle'; ev('pick', { i }); S.onPick && S.onPick(i, b); break; } }
      if (b.passTo >= 0) { const a = S.ath[b.passTo]; if (a && !a.hasBall && Math.hypot(b.p.x - a.x, b.p.z - a.z) < 0.8 && b.p.y < 2.2) { give(b.passTo, b); ev('pick', { i: b.passTo }); } }
    }
    for (const a of S.ath) if (a.hasBall && a.ball) a.ball.owner = S.ath.indexOf(a);
    S.rules && S.rules(dt);
  };

  // ---------------- Bot (only when the player picks "Play vs Bot") ----------------
  const bot = { t: 0, tgt: null, wait: 0, relAt: 0, jumpAt: -1, stealCD: 0, think: 0 };
  S.botReset = () => Object.assign(bot, { t: 0, tgt: null, wait: 0, relAt: 0, jumpAt: -1, stealCD: 1, think: 0 });
  const SPOTS = [[6.0, 0], [7.4, 4.6], [7.4, -4.6], [11.8, 6.9], [11.8, -6.9], [9.0, 2.6], [9.0, -2.6], [10.6, 1.0], [10.6, -1.0], [5.2, 2.2]];
  S.botStep = (i, dt) => {
    const me = S.ath[i], op = S.ath[1 - i], c = me.ctrl, sk = [0.5, 0.74, 0.93][S.diff] ?? 0.74, react = [0.45, 0.3, 0.18][S.diff] ?? 0.3;
    me.skill = sk; c.cross = c.steal = c.fake = false; bot.stealCD -= dt; bot.t += dt;
    if (!inPlay()) { c.mx = c.mz = 0; c.shoot = false; c.sprint = false; return; }
    const ball = S.balls[0];
    const go = (x, z, sprint, slow = 1) => { const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz); if (d < 0.15) { c.mx = c.mz = 0; return d; } const m = Math.min(1, d / 0.8) * slow; c.mx = dx / d * m; c.mz = dz / d * m; c.sprint = sprint && d > 1.2; return d; };
    if (me.hasBall) {
      if (me.act === 'shoot') { c.shoot = me.actT < bot.relAt; c.mx = c.mz = 0; return; }
      c.shoot = false;
      if (me.act !== 'idle') return;
      const D = distRim(me.x, me.z), g = Math.hypot(op.x - me.x, op.z - me.z);
      const tox = C.RIM_X - me.x, toz = -me.z, tl = Math.hypot(tox, toz) || 1, between = ((op.x - me.x) * tox + (op.z - me.z) * toz) / (g * tl || 1);
      const lane = between < 0.35 || g > 2.4 || op.act === 'stumble';
      bot.wait += dt;
      const shoot = () => { c.shoot = true; const n = (Math.random() - 0.5) * 2 * (1 - sk) * 0.34 + (Math.random() - 0.5) * 0.06; bot.relAt = (SWEET + n) * FILL; bot.tgt = null; bot.wait = 0; };
      if (S.shotClock < 2.2 + Math.random() * 0.4) return shoot();
      if (D < 2.7 && me.speed > 2.2) { c.sprint = true; return shoot(); }
      if (bot.drive) { go(C.RIM_X - 0.9, 0, true); if (D < 2.6) return shoot(); if (!lane && Math.random() < dt * 2) bot.drive = false; return; }
      if (lane && D < 7.5 && Math.random() < dt * (0.5 + sk)) { bot.drive = true; return; }
      if (!bot.tgt || bot.wait > 3.2) { bot.tgt = SPOTS[(Math.random() * SPOTS.length) | 0]; bot.wait = 0; }
      const d = go(bot.tgt[0], bot.tgt[1], false, 0.85);
      if (g < 1.35 && between > 0.4 && Math.random() < dt * (0.6 + sk)) c.cross = true;
      else if (g < 1.6 && Math.random() < dt * 0.25) c.fake = true;
      if (d < 0.5 && (g > 1.55 || bot.wait > 1.2) && Math.random() < dt * 3) return shoot();
      if (d < 0.5 && g > 2.4 && D < 8) return shoot();
      return;
    }
    bot.drive = false; c.shoot = false;
    if (op.hasBall) { // defend
      const tox = C.RIM_X - op.x, toz = -op.z, tl = Math.hypot(tox, toz) || 1, D = tl, gap = (D > 8.2 ? 1.9 : 1.05) + (1 - sk) * 0.45;
      const gx = op.x + tox / tl * gap, gz = op.z + toz / tl * gap, d = Math.hypot(gx - me.x, gz - me.z);
      if (me.act === 'stumble') { c.mx = c.mz = 0; return; }
      go(gx, gz, d > 1.6, Math.min(1, 0.55 + sk * 0.5));
      const od = Math.hypot(op.x - me.x, op.z - me.z);
      if ((op.act === 'shoot' || op.act === 'layup' || (op.act === 'dunk' && op.sub !== 'gather') || (op.act === 'fake' && Math.random() < 0.6 - sk * 0.4)) && bot.jumpAt < 0 && od < 2.4) bot.jumpAt = bot.t + react * rnd(0.7, 1.3) + (op.act === 'shoot' ? 0.08 : 0);
      if (bot.jumpAt > 0 && bot.t >= bot.jumpAt) { c.shoot = me.act === 'idle'; bot.jumpAt = -1; }
      if (op.act === 'idle' && od < 1.3 && bot.stealCD <= 0 && Math.random() < dt * (0.3 + sk * 0.5)) { c.steal = true; bot.stealCD = 1.8 - sk * 0.6; }
      return;
    }
    bot.jumpAt = -1;
    if (ball && ball.owner < 0) { const tx = ball.p.x + ball.v.x * 0.25, tz = ball.p.z + ball.v.z * 0.25; go(clamp(tx, 0.5, 13.6), clamp(tz, -7.2, 7.2), true); }
    else { c.mx = c.mz = 0; }
  };
  return S;
}
