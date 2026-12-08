// Pool Lounge — a social 3D hangout: a giant pool at a fancy mansion with water slides, diving boards, floaties,
// a hot tub, sun loungers and a control panel full of buttons. Real players only (rooms of 8), works solo offline.
import { game } from '../vr.js?v=1';
import { buildPlayer, animatePlayer, swimDepth, BOT_COLORS } from '../player.js?v=1';
import { orbitCam } from '../camera.js?v=1';
import { mpJoin, roomFromURL, newCode, ROOM_RE } from '../mp.js?v=1';
import { myLook } from '../items.js?v=1';
import { buildWorld, groundAt, inPool, inTub, POOL, TUB, BOARDS, KIOSK, BOUNDS, BTN_DEFS, POOL_COLOR_NAMES, FLOATIE_DEFS, labelTex } from './lounge-world.js?v=1';
import { createFx } from './lounge-fx.js?v=1';

const SC = 0.45, GRAV = 30, JUMP = 11, SPEED = 8.5, SWIM = 5.2, R = 0.55;
const EMOTES = [{ k: 'wave', label: 'Wave' }, { k: 'dance', label: 'Dance' }, { k: 'jump', label: 'Jump' }, { k: 'cannon', label: 'Cannonball' }];
const SPEEDS = ['Chill', 'Fast', 'Turbo'], SPEED_MUL = [0.75, 1, 1.4];
const TEST = /[?&]vrtest=1/.test(location.search);
let G, T, S, W, F, cam, me, ui, net = null, netMsg = 'Solo', myId = 'me';
const peers = new Map();
const ws = { wave: 0, fount: 1, night: 0, disco: 0, color: 0, bub: 0, speed: 1 }; let wv = 0, wby = '';
let seats = FLOATIE_DEFS.map(() => null), loungerSeat = [];
const joy = { x: 0, y: 0 }; let jumpQ = false, useQ = false, stateT = 0, hostT = 0, prompt = null, promptT = 0, splashes = 0, slideDone = 0, sitT = 0;
const dbgEvents = [];

function label(text, color = '#fff') {
  const tex = labelTex(text, 'rgba(10,14,30,.7)', color); const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false, transparent: true })); sp.scale.set(3.2, 0.8, 1); sp.renderOrder = 10; return sp;
}
function mkAvatar(look, name, mine) {
  const g = new T.Group(), body = buildPlayer(look || undefined, 'smile'); body.scale.setScalar(SC); g.add(body); S.add(g);
  G.shade(body, true, false);
  let tag = null; if (!mine) { tag = label(name || 'Player'); tag.position.y = 3.1; g.add(tag); }
  const sh = new T.Mesh(new T.CircleGeometry(0.7, 16), new T.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.22, depthWrite: false })); sh.rotation.x = -Math.PI / 2; S.add(sh);
  return { g, body, tag, sh };
}
function newMe() { return { x: 0, y: 0, z: -17, vx: 0, vy: 0, vz: 0, h: 0, mode: 'land', anim: 'idle', ground: true, dive: false, diveT: 0, bounce: 0, bounceT: 0, emote: null, emoteT: 0, eseq: 0, seat: null, slide: null, climb: null, fromSlide: false, tuck: false }; }

// ---------- world state (buttons) ----------
function applyW(w, v, by, fromNet) {
  if (!fromNet) { wv++; wby = myId; net && net.event({ k: 'w', w, v: wv, by: wby }); }
  else { if (v < wv || (v === wv && by <= wby)) return; wv = v; wby = by; }
  Object.assign(ws, w); paintPanel();
}
function pressBtn(k, fromKiosk) {
  const kb = W.kioskBtns.find(b => b.k === k); if (kb) kb.push = 1;
  G.fx.sfx('select'); G.fx.buzz(20);
  if (k === 'boom') { F.confetti(); net && net.event({ k: 'boom' }); toast('Confetti!'); dbgEvents.push('boom'); return; }
  if (k === 'music') { F.music(!F.musicOn()); toast(F.musicOn() ? 'Music on' : 'Music off'); paintPanel(); return; }
  const w = { ...ws };
  if (k === 'color') w.color = (w.color + 1) % POOL_COLOR_NAMES.length; else if (k === 'speed') w.speed = (w.speed + 1) % 3; else w[k] = w[k] ? 0 : 1;
  applyW(w); dbgEvents.push(k);
  toast(btnText(k, w));
}
function btnText(k, w = ws) {
  return k === 'wave' ? 'Wave machine ' + (w.wave ? 'ON' : 'off') : k === 'fount' ? 'Fountains ' + (w.fount ? 'ON' : 'off') : k === 'night' ? (w.night ? 'Night time' : 'Day time') : k === 'disco' ? 'Disco lights ' + (w.disco ? 'ON' : 'off')
    : k === 'color' ? 'Pool lights: ' + POOL_COLOR_NAMES[w.color] : k === 'bub' ? 'Bubble jets ' + (w.bub ? 'ON' : 'off') : k === 'speed' ? 'Slide speed: ' + SPEEDS[w.speed] : k === 'music' ? 'Music ' + (F && F.musicOn() ? 'ON' : 'off') : 'Fire confetti';
}

// ---------- seats ----------
function takeSeat(i) {
  const f = W.floaties[i]; if (seats[i] && seats[i] !== myId) { toast('Someone is riding that one'); return false; }
  leaveSeat(true); seats[i] = myId; sitT = performance.now(); me.seat = { type: 'floatie', i }; me.mode = 'seat'; me.emote = null;
  G.fx.sfx('jump'); F.splash(f.x, f.z, 0.6); net && net.event({ k: 'seat', f: i, on: 1 }); dbgEvents.push('sit' + i); return true;
}
function sitLounger(i) {
  if (loungerSeat[i] && loungerSeat[i] !== myId) { toast('That lounger is taken'); return; }
  leaveSeat(true); me.seat = { type: 'lounger', i }; me.mode = 'seat'; loungerSeat[i] = myId; G.fx.sfx('select');
}
function leaveSeat(quiet) {
  const s = me.seat; if (!s) return; me.seat = null;
  if (s.type === 'floatie') { if (seats[s.i] === myId) seats[s.i] = null; net && net.event({ k: 'seat', f: s.i, on: 0 }); const f = W.floaties[s.i]; me.x = f.x + Math.sin(f.h + Math.PI / 2) * (f.r + 0.4); me.z = f.z + Math.cos(f.h + Math.PI / 2) * (f.r + 0.4); me.mode = 'swim'; me.y = F.surf(me.x, me.z) - 1.7; if (!inPool(me.x, me.z, 0.6)) { me.x = Math.max(POOL.x0 + 1, Math.min(POOL.x1 - 1, me.x)); me.z = Math.max(POOL.z0 + 1, Math.min(POOL.z1 - 1, me.z)); } if (!quiet) F.splash(me.x, me.z, 0.7); }
  else { loungerSeat[s.i] = null; const l = W.loungers[s.i]; me.x = l.x + Math.cos(l.ry) * 1.6; me.z = l.z - Math.sin(l.ry) * 1.6; me.y = 0; me.mode = 'land'; }
}

// ---------- interactions ----------
const dist = (x, z) => Math.hypot(me.x - x, me.z - z);
function nearest() {
  if (me.seat) return { label: me.seat.type === 'floatie' ? 'Hop off' : 'Get up', fn: () => leaveSeat() };
  if (me.mode === 'slide' || me.climb) return null;
  let best = null, bd = 1e9; const cand = (d, max, o) => { if (d < max && d < bd) { bd = d; best = o; } };
  W.floaties.forEach((f, i) => { if (!seats[i] || seats[i] === myId) cand(dist(f.x, f.z) - f.r * 0.6, 2.4, { label: 'Ride ' + (/^Lulu/.test(f.name) ? '' : 'the ') + f.name, fn: () => takeSeat(i) }); });
  if (me.mode === 'land') {
    W.slides.forEach(s => cand(dist(s.base[0], s.base[1]), 3.4, { label: 'Climb the ' + s.def.name + ' slide', fn: () => climbSlide(s.i) }));
    const hb = BOARDS[1]; cand(dist(hb.x0 - 2.8, hb.z), 2.4, { label: 'Climb the high board', fn: () => climbBoard() });
    W.loungers.forEach((l, i) => { if (!loungerSeat[i] || loungerSeat[i] === myId) cand(dist(l.x, l.z), 2.4, { label: 'Relax on the lounger', fn: () => sitLounger(i) }); });
    cand(dist(KIOSK.x, KIOSK.z + 1.5), 4.5, { label: 'Use the pool controls', fn: () => panel(true) });
  }
  return best;
}
function climbSlide(i) {
  const s = W.slides[i], a = s.at(0.5); me.emote = null;
  me.climb = { fx: me.x, fy: me.y, fz: me.z, tx: a.p.x, ty: a.p.y - s.R + 0.3, tz: a.p.z, t: 0, dur: 1.1, then: () => { me.mode = 'slide'; me.slide = { i, s: 0.5, v: 7 }; G.fx.sfx('power'); } };
  me.mode = 'climb';
}
function climbBoard() {
  const b = BOARDS[1]; me.climb = { fx: me.x, fy: me.y, fz: me.z, tx: b.x0 - 0.6, ty: b.y, tz: b.z, t: 0, dur: 0.9, then: () => { me.mode = 'land'; me.h = Math.PI / 2; } }; me.mode = 'climb';
}
function doEmote(k) {
  if (G.state !== 'play') return;
  if (me.seat && k !== 'wave') leaveSeat();
  if (me.mode === 'slide' || me.mode === 'climb') return;
  me.eseq++; me.emote = k; me.emoteT = k === 'dance' ? 5 : 2.2;
  if (k === 'jump' || k === 'cannon') {
    if (me.mode === 'swim') { me.mode = 'air'; me.vy = k === 'cannon' ? 9 : 7.5; me.tuck = k === 'cannon'; F.splash(me.x, me.z, 0.6); }
    else if (me.ground) { me.vy = k === 'cannon' ? 13 : JUMP; me.ground = false; me.mode = 'air'; me.tuck = k === 'cannon'; if (k === 'cannon') { me.vx += Math.sin(me.h) * 7; me.vz += Math.cos(me.h) * 7; } }
    G.fx.sfx('jump');
  }
}
function use() {
  if (G.state !== 'play') return; const n = nearest(); if (n) n.fn();
}

// ---------- physics ----------
function solidsPush() {
  if (me.y > 3) return;
  for (const [x, z, r] of W.solids) { const dx = me.x - x, dz = me.z - z, d = Math.hypot(dx, dz), m = r + R; if (d < m && d > 1e-4) { me.x = x + dx / d * m; me.z = z + dz / d * m; } }
  for (const [x, z, r] of W.cols) { const dx = me.x - x, dz = me.z - z, d = Math.hypot(dx, dz), m = r + R; if (d < m && d > 1e-4 && me.y > 1.5) { me.x = x + dx / d * m; me.z = z + dz / d * m; } }
  me.x = Math.max(BOUNDS.x0, Math.min(BOUNDS.x1, me.x)); me.z = Math.max(BOUNDS.z0, Math.min(BOUNDS.z1, me.z));
}
function enterWater(vy) {
  const s = me.tuck ? 2.4 : Math.min(1.8, 0.5 + Math.abs(vy) / 12); F.splash(me.x, me.z, s); splashes++;
  if (me.tuck) { G.fx.shake(0.6); G.fx.pop('CANNONBALL!', me.x, POOL.wy + 3, me.z, '#21d4c4'); G.fx.buzz(60); }
  if (me.fromSlide) { slideDone++; G.fx.pop('SPLASH!', me.x, POOL.wy + 3, me.z, '#ffd23f'); me.fromSlide = false; }
  me.mode = 'swim'; me.diveT = me.dive || Math.abs(vy) > 14 ? 1.1 : 0.35; me.vy = 0; me.tuck = false; me.emote = null; me.vx *= 0.4; me.vz *= 0.4;
}
function stepMe(dt, t) {
  const ix = (G.held('right') ? 1 : 0) - (G.held('left') ? 1 : 0) + joy.x, iz = (G.held('down') ? 1 : 0) - (G.held('up') ? 1 : 0) + joy.y;
  let [mx, mz] = cam.move(ix, iz); const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
  const moving = l > 0.12, jq = jumpQ; jumpQ = false; if (useQ) { useQ = false; use(); }
  const diveHeld = G.held('dash') || G.held('alt') || ui.diveHeld;
  if (moving && me.emote && me.emote !== 'jump' && me.emote !== 'cannon') me.emote = null;
  if (me.emote) { me.emoteT -= dt; if (me.emoteT <= 0 && me.mode !== 'air') me.emote = null; }
  if (moving && me.mode !== 'seat' && me.mode !== 'slide') { const want = Math.atan2(mx, mz); me.h += Math.atan2(Math.sin(want - me.h), Math.cos(want - me.h)) * Math.min(1, dt * 10); }
  if (me.mode === 'climb') {
    const c = me.climb; c.t += dt; const k = Math.min(1, c.t / c.dur), e = k * k * (3 - 2 * k);
    me.x = c.fx + (c.tx - c.fx) * e; me.z = c.fz + (c.tz - c.fz) * e; me.y = c.fy + (c.ty - c.fy) * Math.min(1, k * 1.3) + Math.sin(k * 30) * 0.05; me.anim = 'carry';
    if (k >= 1) { me.climb = null; c.then(); }
    return;
  }
  if (me.mode === 'slide') {
    const sl = me.slide, s = W.slides[sl.i], mul = SPEED_MUL[ws.speed], a = s.at(sl.s);
    sl.v += (-a.t.y * 24 - 0.8) * dt * mul; sl.v = Math.max(6 * mul, Math.min(24 * mul, sl.v)); sl.s += sl.v * dt;
    const b = s.at(Math.min(s.total, sl.s)); const pos = b.p.clone().addScaledVector(b.u, -s.R + 0.32);
    me.x = pos.x; me.y = pos.y; me.z = pos.z; me.h = Math.atan2(b.t.x, b.t.z); me.anim = 'recline';
    if (Math.random() < 0.25) G.fx.burst(me.x, me.y + 0.2, me.z, [0xffffff, 0x9fe8ff], 1, { speed: 1.5, up: 1, life: 0.4, size: 0.18 });
    if (sl.s >= s.total) { me.mode = 'air'; me.vx = b.t.x * sl.v * 0.8; me.vz = b.t.z * sl.v * 0.8; me.vy = b.t.y * sl.v * 0.8 + 3; me.slide = null; me.fromSlide = true; G.fx.sfx('dash'); }
    return;
  }
  if (me.mode === 'seat') {
    const s = me.seat;
    if (s.type === 'floatie') { const f = W.floaties[s.i]; if (moving) { f.vx += mx * 7 * dt; f.vz += mz * 7 * dt; } if (jq) { leaveSeat(); me.mode = 'air'; me.vy = 7; return; }
      me.x = f.x; me.z = f.z; me.y = f.y + f.seat - 1.75 * SC; me.h = f.h; me.anim = me.emote === 'wave' ? 'wave' : f.pose; }
    else { const l = W.loungers[s.i]; me.x = l.x - Math.sin(l.ry) * 0.3 * 0; me.z = l.z; me.y = 0.82 - 1.75 * SC; me.h = l.ry + Math.PI; me.anim = 'recline'; if (jq || moving) leaveSeat(); }
    return;
  }
  if (me.mode === 'swim') {
    const surf = F.surf(me.x, me.z), sp = SWIM * (me.dive ? 0.9 : 1);
    me.vx += (mx * sp - me.vx) * Math.min(1, dt * 4); me.vz += (mz * sp - me.vz) * Math.min(1, dt * 4);
    me.x += me.vx * dt; me.z += me.vz * dt;
    me.x = Math.max(POOL.x0 + 0.5, Math.min(POOL.x1 - 0.5, me.x)); me.z = Math.max(POOL.z0 + 0.5, Math.min(POOL.z1 - 0.5, me.z));
    me.diveT = Math.max(0, me.diveT - dt); me.dive = diveHeld || me.diveT > 0;
    // bubble jets push swimmers up a little
    let lift = 0; if (ws.bub) for (const [bx, bz] of F.bubbleJets) if (Math.hypot(me.x - bx, me.z - bz) < 1.4) lift = 0.6;
    const anim = me.dive ? 'dive' : moving ? 'swim' : (me.emote === 'wave' || me.emote === 'dance' ? 'wave' : 'tread');
    const ty = me.dive ? POOL.floor + 0.25 : surf - swimDepth(anim) * SC + lift;
    me.y += (ty - me.y) * Math.min(1, dt * (me.dive ? 1.8 : me.y < ty ? 2.6 : 5)); me.anim = anim;
    if (!me.dive && moving && Math.random() < dt * 6) F.ripple(me.x, me.z, 0.06);
    if (!me.dive && moving && Math.random() < dt * 5) G.fx.burst(me.x + Math.sin(me.h) * 0.8, surf + 0.1, me.z + Math.cos(me.h) * 0.8, 0xffffff, 1, { speed: 1.5, up: 2, size: 0.15, life: 0.5 });
    // floaties get nudged
    for (const f of W.floaties) { const dx = f.x - me.x, dz = f.z - me.z, d = Math.hypot(dx, dz); if (d < f.r + 0.4 && d > 0.01 && !me.dive) { f.vx += dx / d * 2.5 * dt * 4; f.vz += dz / d * 2.5 * dt * 4; } }
    // walk out on the steps
    const g = groundAt(me.x, me.z, me.y + 3); if (g > surf - 1.3 && g > POOL.floor) { me.mode = 'land'; me.y = g; me.ground = true; return; }
    if (jq) {
      const e = [me.x - POOL.x0, POOL.x1 - me.x, me.z - POOL.z0, POOL.z1 - me.z], m = Math.min(...e), side = e.indexOf(m);
      if (m < 1.8 && !me.dive) { // climb out at the edge
        if (side === 0) me.x = POOL.x0 - 1.1; else if (side === 1) me.x = POOL.x1 + 1.1; else if (side === 2) me.z = POOL.z0 - 1.1; else me.z = POOL.z1 + 1.1;
        me.y = groundAt(me.x, me.z) + 0.05; me.vy = 4; me.mode = 'air'; me.vx = me.vz = 0; F.splash(me.x * 0.95, me.z * 0.95, 0.5); G.fx.sfx('jump'); dbgEvents.push('climbout');
      } else if (!me.dive) { me.mode = 'air'; me.vy = 8; F.splash(me.x, me.z, 0.5); G.fx.sfx('jump'); }
    }
    return;
  }
  // land / air
  const spd = SPEED * (inTub(me.x, me.z) ? 0.5 : 1), k = me.ground ? 12 : 3;
  me.vx += (mx * spd - me.vx) * Math.min(1, dt * k); me.vz += (mz * spd - me.vz) * Math.min(1, dt * k);
  const onBoard = BOARDS.find(b => me.ground && Math.abs(me.y - (b.y + 0.12)) < 0.05 && Math.abs(me.z - b.z) < 0.8 && me.x >= b.x0 + 1 && me.x <= b.x1);
  if (jq && me.ground) {
    if (onBoard) { const now = t; me.bounce = now - me.bounceT < 1.6 ? Math.min(3, me.bounce + 1) : 1; me.bounceT = now; me.vy = 10 + me.bounce * 3; const bm = W.boardMesh.find(q => q.b === onBoard); if (bm) bm.vel = -2 - me.bounce; G.fx.sfx('jump'); if (me.bounce > 1) G.fx.pop('BOUNCE x' + me.bounce, me.x, me.y + 2.5, me.z, '#ffd23f'); }
    else me.vy = JUMP;
    me.ground = false; me.mode = 'air';
  }
  const ox = me.x, oz = me.z; me.x += me.vx * dt; me.z += me.vz * dt; solidsPush();
  let g = groundAt(me.x, me.z, me.y);
  if (me.ground && g > me.y + 1.25) { me.x = ox; me.z = oz; g = groundAt(me.x, me.z, me.y); } // wall (terrace edge etc.)
  me.vy -= GRAV * dt; let ny = me.y + me.vy * dt;
  me.dive = !me.ground && diveHeld && !me.tuck;
  const water = inPool(me.x, me.z);
  if (water && ny < F.surf(me.x, me.z) - 0.4) { me.y = ny; enterWater(me.vy); return; }
  if (ny <= g && me.vy <= 0) { if (!me.ground && me.vy < -14) { G.fx.sfx('step'); G.fx.burst(me.x, g + 0.1, me.z, 0xffffff, 6, { speed: 3, up: 1 }); } if (!me.ground && inTub(me.x, me.z)) F.splash(me.x, me.z, 0.4, TUB.wy); me.y = g; me.vy = 0; me.ground = true; me.mode = 'land'; me.tuck = false; if (me.emote === 'jump' || me.emote === 'cannon') me.emote = null; }
  else { if (me.ground && g < me.y - 0.6) me.ground = false; if (!me.ground) me.y = ny; else me.y = g; }
  if (!me.ground) me.mode = 'air';
  if (me.y < -10) Object.assign(me, newMe());
  const sp = Math.hypot(me.vx, me.vz), tub = inTub(me.x, me.z);
  me.anim = me.tuck ? 'tuck' : !me.ground ? (me.dive ? 'dive' : me.vy > 0 ? 'jump' : 'fall') : sp > 1 ? 'walk' : me.emote === 'wave' ? 'wave' : me.emote === 'dance' ? 'dance' : tub ? 'sit' : 'idle';
}

// ---------- floaties ----------
function stepFloaties(dt, t) {
  for (const f of W.floaties) {
    const rider = seats[f.i];
    if (rider && rider !== myId) { const p = peers.get(rider); if (p && p.f === f.i) { const k = Math.min(1, dt * 8); f.x += (p.fx - f.x) * k; f.z += (p.fz - f.z) * k; f.h += Math.atan2(Math.sin(p.fh - f.h), Math.cos(p.fh - f.h)) * k; f.vx = f.vz = 0; } }
    else {
      if (!rider) { f.vx += Math.sin(t * 0.3 + f.i * 1.7) * 0.15 * dt; f.vz += Math.cos(t * 0.27 + f.i) * 0.15 * dt; f.vh += (Math.sin(t * 0.2 + f.i) * 0.05 - f.vh) * dt; }
      if (F.waveK > 0.05) f.vx += Math.cos(f.x * 0.32 - t * 2.4) * F.waveK * 2.2 * dt;
      if (ws.bub) for (const [bx, bz] of F.bubbleJets) { const dx = f.x - bx, dz = f.z - bz, d = Math.hypot(dx, dz); if (d < 2.5 && d > 0.01) { f.vx += dx / d * 3 * dt; f.vz += dz / d * 3 * dt; } }
      if (rider === myId) { const sp = Math.hypot(f.vx, f.vz); if (sp > 0.4) f.h += Math.atan2(Math.sin(Math.atan2(f.vx, f.vz) - f.h), Math.cos(Math.atan2(f.vx, f.vz) - f.h)) * Math.min(1, dt * 2.5); if (sp > 4.5) { f.vx *= 4.5 / sp; f.vz *= 4.5 / sp; } }
      f.vx *= 1 - dt * 0.6; f.vz *= 1 - dt * 0.6; f.x += f.vx * dt; f.z += f.vz * dt; f.h += f.vh * dt;
      if (f.tx != null && !rider) { const k = Math.min(1, dt * 2); f.x += (f.tx - f.x) * k; f.z += (f.tz - f.z) * k; f.h += Math.atan2(Math.sin(f.th - f.h), Math.cos(f.th - f.h)) * k; }
    }
    const m = f.r * 0.8;
    if (f.x < POOL.x0 + m) { f.x = POOL.x0 + m; f.vx = Math.abs(f.vx) * 0.5; } if (f.x > POOL.x1 - m) { f.x = POOL.x1 - m; f.vx = -Math.abs(f.vx) * 0.5; }
    if (f.z < POOL.z0 + m) { f.z = POOL.z0 + m; f.vz = Math.abs(f.vz) * 0.5; } if (f.z > POOL.z1 - m) { f.z = POOL.z1 - m; f.vz = -Math.abs(f.vz) * 0.5; }
  }
  for (let i = 0; i < W.floaties.length; i++) for (let j = i + 1; j < W.floaties.length; j++) { const a = W.floaties[i], b = W.floaties[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = (a.r + b.r) * 0.8; if (d < m && d > 0.01) { const p = (m - d) / 2, nx = dx / d, nz = dz / d; a.x -= nx * p; a.z -= nz * p; b.x += nx * p; b.z += nz * p; a.vx -= nx * 0.3; a.vz -= nz * 0.3; b.vx += nx * 0.3; b.vz += nz * 0.3; } }
  for (const f of W.floaties) {
    const h0 = F.waterH(f.x, f.z), hx = F.waterH(f.x + 1, f.z) - h0, hz = F.waterH(f.x, f.z + 1) - h0;
    f.y = POOL.wy + h0 + Math.sin(t * 2 + f.i) * 0.04 - (seats[f.i] ? 0.08 : 0);
    f.m.position.set(f.x, f.y, f.z); f.m.rotation.set(-hz * 0.9, f.h, hx * 0.9, 'YXZ');
  }
}

// ---------- multiplayer ----------
function addPeer(p) {
  if (peers.has(p.id) || p.id === myId) return;
  const av = mkAvatar(p.look || BOT_COLORS[p.seat % BOT_COLORS.length], p.name); av.g.visible = false; av.sh.visible = false;
  peers.set(p.id, { ...p, ...av, x: 0, y: 0, z: 0, h: 0, tx: 0, ty: 0, tz: 0, th: 0, a: 'idle', f: -1, fx: 0, fz: 0, fh: 0, seen: 0, eseq: 0, prevA: 'idle' });
}
function dropPeer(id) { const q = peers.get(id); if (!q) return; S.remove(q.g); S.remove(q.sh); peers.delete(id); seats = seats.map(s => s === id ? null : s); loungerSeat = loungerSeat.map(s => s === id ? null : s); }
const H = {
  onJoin: p => { addPeer(p); toast((p.name || 'A player') + ' joined the lounge'); status(); },
  onLeave: p => { const q = peers.get(p.id); toast(((q && q.name) || 'A player') + ' left'); dropPeer(p.id); status(); },
  onHost: () => status(),
  onState: (id, d) => {
    const q = peers.get(id); if (!q || !d) return;
    q.tx = d.x; q.ty = d.y; q.tz = d.z; q.th = d.h; q.a = d.a || 'idle'; q.seen = performance.now(); q.ls = d.ls ?? -1;
    if (!q.g.visible) { q.x = d.x; q.y = d.y; q.z = d.z; q.h = d.h; }
    const pf = q.f; q.f = d.f ?? -1; q.fx = d.fx; q.fz = d.fz; q.fh = d.fh;
    if (net.isHost()) { if (q.f >= 0 && !seats[q.f]) seats[q.f] = id; if (pf >= 0 && q.f !== pf && seats[pf] === id) seats[pf] = null; }
    else if (q.f >= 0 && !seats[q.f]) seats[q.f] = id;
    loungerSeat = loungerSeat.map(s => s === id ? null : s); if (q.ls >= 0) loungerSeat[q.ls] = id;
    if (d.e && d.e !== q.eseq) { q.eseq = d.e; if (d.ek === 'wave') G.fx.pop('Hi!', q.x, q.y + 3.2, q.z, '#ffd23f'); }
    if (id === net.host()) {
      if (d.w) applyW(d.w, d.v, d.by, true);
      if (d.st) { const mine = me.seat && me.seat.type === 'floatie' ? me.seat.i : -1; seats = d.st.map(s => s || null);
        if (mine >= 0 && seats[mine] !== myId) { if (seats[mine] && performance.now() - sitT > 900) { toast('Someone got there first!'); me.seat = null; me.mode = 'swim'; } else { seats[mine] = myId; if (performance.now() - sitT > 1500) net.event({ k: 'seat', f: mine, on: 1 }); } } }
      if (d.fl) for (const [i, x, z, h] of d.fl) { const f = W.floaties[i]; if (f && !seats[i]) { f.tx = x; f.tz = z; f.th = h; } }
    }
  },
  onEvent: (id, d) => {
    if (!d) return;
    if (d.k === 'w') applyW(d.w, d.v, d.by, true);
    else if (d.k === 'boom') { F.confetti(); dbgEvents.push('boom-remote'); }
    else if (d.k === 'seat' && net.isHost()) { const i = d.f | 0; if (i < 0 || i >= seats.length) return; if (d.on) { if (!seats[i] || seats[i] === id) seats[i] = id; } else if (seats[i] === id) seats[i] = null; }
  },
  onClose: () => { net = null; netMsg = 'Offline (disconnected)'; toast('Disconnected — you are solo now'); for (const id of [...peers.keys()]) dropPeer(id); status(); },
};
async function connect() {
  const r = roomFromURL(), local = /^(vr\.local|localhost|127\.|$)/.test(location.hostname) || location.protocol === 'file:';
  const room = r || (local ? null : 'quick'); if (!room) { netMsg = 'Solo'; status(); return; }
  netMsg = 'Connecting…'; status();
  try { net = await mpJoin('lounge', room, { ...H, look: myLook() }); myId = net.id; seats = seats.map(s => s === 'me' ? myId : s); for (const p of net.players.values()) addPeer(p); netMsg = ''; toast(net.room.startsWith('QP') ? 'Joined the shared lounge' : 'Joined room ' + net.room); }
  catch (e) { net = null; netMsg = e.message === 'full' ? 'Room full (8 max) — solo' : 'Solo (offline)'; }
  status();
}
function netTick(dt) {
  if (!net) return; stateT -= dt; if (stateT > 0) return; stateT = 0.1; hostT++;
  for (const q of peers.values()) { const on = q.seen && performance.now() - q.seen < 4000; q.g.visible = on; q.sh.visible = on; }
  const st = { x: +me.x.toFixed(2), y: +me.y.toFixed(2), z: +me.z.toFixed(2), h: +me.h.toFixed(2), a: me.anim, f: me.seat && me.seat.type === 'floatie' ? me.seat.i : -1, ls: me.seat && me.seat.type === 'lounger' ? me.seat.i : -1, e: me.eseq, ek: me.emote || '' };
  if (st.f >= 0) { const f = W.floaties[st.f]; st.fx = +f.x.toFixed(2); st.fz = +f.z.toFixed(2); st.fh = +f.h.toFixed(2); }
  if (net.isHost() && hostT % 3 === 0) { st.w = ws; st.v = wv; st.by = wby; st.st = seats; st.fl = W.floaties.filter(f => !seats[f.i]).map(f => [f.i, +f.x.toFixed(2), +f.z.toFixed(2), +f.h.toFixed(2)]); }
  if (G.state === 'play' || (net.isHost() && hostT % 3 === 0)) net.state(G.state === 'play' ? st : { x: -999, y: -50, z: 0, h: 0, a: 'idle', f: -1, w: st.w, v: st.v, by: st.by, st: st.st, fl: st.fl });
}
function drawPeers(dt, t) {
  for (const q of peers.values()) {
    if (q.tx < -900) { q.g.visible = q.sh.visible = false; continue; }
    const k = Math.min(1, dt * 10); q.x += (q.tx - q.x) * k; q.y += (q.ty - q.y) * k; q.z += (q.tz - q.z) * k; q.h += Math.atan2(Math.sin(q.th - q.h), Math.cos(q.th - q.h)) * k;
    const wet = q.a === 'swim' || q.a === 'tread' || q.a === 'dive', was = q.prevA === 'swim' || q.prevA === 'tread' || q.prevA === 'dive';
    if (wet && !was && q.g.visible && inPool(q.x, q.z)) F.splash(q.x, q.z, q.prevA === 'tuck' ? 2.2 : 1); q.prevA = q.a;
    q.g.position.set(q.x, q.y, q.z); q.g.rotation.y = q.h; animatePlayer(q.body, q.a, t, dt);
    q.sh.visible = q.g.visible && !inPool(q.x, q.z); q.sh.position.set(q.x, groundAt(q.x, q.z, q.y + 0.2) + 0.03, q.z);
  }
}

// ---------- UI ----------
function el(tag, cls, html, parent = document.body) { const d = document.createElement(tag); d.className = cls; if (html != null) d.innerHTML = html; parent.appendChild(d); return d; }
function toast(m) { if (!ui) return; const d = el('div', 'lg-toast', '', ui.toasts); d.textContent = m; setTimeout(() => d.remove(), 2600); while (ui.toasts.children.length > 3) ui.toasts.firstChild.remove(); }
function status() {
  if (!ui) return; const n = peers.size + 1;
  const txt = net ? (net.room.startsWith('QP') ? 'Shared lounge' : 'Room ' + net.room) + ' · ' + n + ' here' : netMsg || 'Solo';
  ui.net.textContent = txt; if (G) G.setScore(n, net ? n + ' here' : (netMsg || 'Solo'));
  for (const b of document.querySelectorAll('.lg-roominfo')) b.textContent = net ? (net.room.startsWith('QP') ? 'You are in the shared lounge (' + net.room + ')' : 'Private room code: ' + net.room) + ' · ' + n + '/8 players' : (netMsg || 'Solo') + ' — playing on your own';
}
function roomBox(parent) {
  const box = el('div', 'lg-room', `<div class="lg-roominfo"></div><div class="lg-row"><button class="lg-opt" data-r="quick">Shared lounge</button><button class="lg-opt" data-r="new">New room</button></div>
    <div class="lg-row"><input class="lg-in" maxlength="8" placeholder="Room code" autocapitalize="characters"><button class="lg-opt" data-r="join">Join code</button></div><div class="lg-err"></div>`, parent);
  box.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { const r = b.dataset.r;
    if (r === 'quick') location.search = '?mp=quick'; else if (r === 'new') location.search = '?room=' + newCode();
    else { const v = box.querySelector('.lg-in').value.trim().toUpperCase(); if (!ROOM_RE.test(v)) { box.querySelector('.lg-err').textContent = 'Codes are 3–8 letters/numbers'; return; } location.search = '?room=' + v; } });
  return box;
}
function paintPanel() {
  if (!ui) return;
  ui.ctl.querySelectorAll('[data-b]').forEach(b => { const k = b.dataset.b, on = k === 'music' ? F && F.musicOn() : k === 'boom' ? false : k === 'color' || k === 'speed' ? true : !!ws[k]; b.classList.toggle('on', on); b.querySelector('small').textContent = btnText(k); });
  for (const kb of W.kioskBtns) { const on = kb.k === 'music' ? F && F.musicOn() : kb.k === 'boom' ? false : kb.k === 'color' || kb.k === 'speed' ? true : !!ws[kb.k]; kb.cap.material.emissiveIntensity = on ? 0.95 : 0.12; }
}
let panelOpen = null;
function panel(which) { // which: true/'ctl' | 'room' | false
  const w = which === true ? 'ctl' : which;
  for (const k of ['ctl', 'room']) { const on = w === k; ui[k].style.display = on ? 'block' : 'none'; ui[k].classList.toggle('kb-menu', on); }
  panelOpen = w || null; if (w) { joy.x = joy.y = 0; paintPanel(); status(); }
}
function buildUI() {
  const css = el('style', '', `
  .lg-top{position:fixed;top:56px;right:10px;display:flex;gap:6px;z-index:7}
  .lg-hb{background:rgba(10,14,30,.75);color:#fff;border:1px solid #3a4680;border-radius:12px;padding:8px 12px;font:800 13px system-ui,sans-serif;cursor:pointer}
  .lg-net{position:fixed;top:58px;left:10px;z-index:6;background:rgba(10,14,30,.7);color:#bff4ff;border-radius:999px;padding:6px 12px;font:800 12px system-ui,sans-serif;pointer-events:none}
  .lg-toasts{position:fixed;top:100px;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;gap:4px;align-items:center;z-index:7;pointer-events:none}
  .lg-toast{background:rgba(10,14,30,.85);color:#fff;border-radius:10px;padding:6px 12px;font:700 13px system-ui,sans-serif}
  .lg-prompt{position:fixed;left:50%;bottom:112px;transform:translateX(-50%);z-index:6;background:rgba(10,14,30,.82);color:#fff;border:2px solid #21d4c4;border-radius:14px;padding:8px 14px;font:800 15px system-ui,sans-serif;pointer-events:none;display:none;white-space:nowrap}
  .lg-prompt kbd{background:#21d4c4;color:#0b1020;border-radius:6px;padding:1px 7px;margin-right:6px}
  .lg-emotes{position:fixed;right:10px;bottom:62px;display:flex;gap:6px;z-index:6}
  .lg-em{background:rgba(255,255,255,.92);color:#1c2547;border:0;border-radius:12px;padding:8px 10px;font:900 12px system-ui,sans-serif;box-shadow:0 3px 0 #9aa6d6;cursor:pointer}
  .lg-em b{color:#ff4f9a;margin-right:4px}
  .lg-panel{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:20;background:linear-gradient(160deg,#1c2547,#2a1c47);border:2px solid #ffd23f;border-radius:20px;padding:14px;width:min(94vw,460px);display:none;box-shadow:0 20px 60px rgba(0,0,0,.5);color:#fff;font-family:system-ui,sans-serif}
  .lg-panel h3{margin:0 0 10px;text-align:center;font:900 20px system-ui,sans-serif;letter-spacing:.5px}
  .lg-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
  .lg-b{border:0;border-radius:14px;padding:10px 4px;font:900 13px system-ui,sans-serif;color:#fff;cursor:pointer;background:#33406b;box-shadow:0 4px 0 #11162c;display:flex;flex-direction:column;align-items:center;gap:3px;min-height:64px;justify-content:center}
  .lg-b small{font:700 10px system-ui,sans-serif;opacity:.85}
  .lg-b.on{box-shadow:0 4px 0 #11162c,0 0 16px var(--c);background:var(--c);color:#0b1020}
  .lg-close{display:block;margin:12px auto 0;background:#ff7a1a;color:#fff;border:0;border-radius:12px;padding:10px 22px;font:900 14px system-ui,sans-serif;cursor:pointer}
  .lg-room{margin:10px 0 4px}.lg-row{display:flex;gap:8px;justify-content:center;margin:6px 0;flex-wrap:wrap}
  .lg-roominfo{font-size:13px;color:#bff4ff;text-align:center;margin-bottom:4px}
  .lg-opt{background:#33406b;color:#fff;border:1px solid #4a5a99;border-radius:10px;padding:9px 12px;font:800 14px system-ui,sans-serif;cursor:pointer}
  .lg-in{width:120px;background:#121a36;border:1px solid #4a5a99;color:#fff;border-radius:10px;padding:9px;font-size:16px;text-transform:uppercase}
  .lg-err{color:#ff8a8a;font-size:13px;min-height:16px;text-align:center}
  .lg-joy{position:fixed;left:16px;bottom:30px;width:130px;height:130px;border-radius:50%;background:rgba(28,37,71,.5);border:2px solid rgba(255,255,255,.35);z-index:6;touch-action:none}
  .lg-joy i{position:absolute;left:40px;top:40px;width:50px;height:50px;border-radius:50%;background:#21d4c4;opacity:.9}
  .lg-act{position:fixed;z-index:6;border:0;border-radius:50%;color:#fff;font:900 14px system-ui,sans-serif;touch-action:none}
  .lg-jump{right:18px;bottom:96px;width:84px;height:84px;background:#ff7a1a;box-shadow:0 5px 0 #b8520c}
  .lg-use{right:110px;bottom:72px;width:70px;height:70px;background:#21a4d4;box-shadow:0 5px 0 #136a8a;font-size:12px}
  .lg-dive{right:24px;bottom:196px;width:64px;height:64px;background:#7c4dff;box-shadow:0 5px 0 #4a2a9a;font-size:12px}
  @media (hover:hover) and (pointer:fine){.lg-joy,.lg-act{display:none}}
  @media not ((hover:hover) and (pointer:fine)){.lg-emotes{left:50%;right:auto;transform:translateX(-50%);top:96px;bottom:auto}.lg-prompt{bottom:auto;top:140px;font-size:13px}.kb-n{display:none}}
  .lg-hide{display:none!important}`); document.head.appendChild(css);
  ui = { top: el('div', 'lg-top lg-hide'), net: el('div', 'lg-net lg-hide'), toasts: el('div', 'lg-toasts'), prompt: el('div', 'lg-prompt'), emotes: el('div', 'lg-emotes lg-hide'),
    joy: el('div', 'lg-joy lg-hide', '<i></i>'), jump: el('button', 'lg-act lg-jump lg-hide', 'JUMP'), use: el('button', 'lg-act lg-use lg-hide', 'USE'), dive: el('button', 'lg-act lg-dive lg-hide', 'DIVE'),
    ctl: el('div', 'lg-panel'), room: el('div', 'lg-panel') };
  const hb = (txt, fn) => { const b = el('button', 'lg-hb', txt, ui.top); b.onclick = e => { e.stopPropagation(); fn(); b.blur(); }; };
  hb('Pool controls<b class="kb-n"> [C]</b>', () => panel(panelOpen === 'ctl' ? false : 'ctl')); hb('Room<b class="kb-n"> [V]</b>', () => panel(panelOpen === 'room' ? false : 'room'));
  EMOTES.forEach((em, i) => { const b = el('button', 'lg-em', `<b class="kb-n">${i + 1}</b>${em.label}`, ui.emotes); b.onclick = e => { e.stopPropagation(); doEmote(em.k); b.blur(); }; });
  ui.ctl.innerHTML = '<h3>POOL CONTROLS</h3><div class="lg-grid"></div><button class="lg-close">Close</button>';
  BTN_DEFS.forEach(d => { const b = el('button', 'lg-b', `${d.label}<small></small>`, ui.ctl.querySelector('.lg-grid')); b.dataset.b = d.k; b.style.setProperty('--c', d.c); b.onclick = () => pressBtn(d.k); });
  ui.ctl.querySelector('.lg-close').onclick = () => panel(false);
  ui.room.innerHTML = '<h3>LOUNGE ROOMS</h3>'; roomBox(ui.room); el('button', 'lg-close', 'Close', ui.room).onclick = () => panel(false);
  const ov = document.querySelector('#over .panel'), go = document.getElementById('go'); const rb2 = roomBox(document.createElement('div')); ov.insertBefore(rb2, go.nextSibling);
  // touch controls
  const J = ui.joy, knob = J.firstChild; let id = null;
  const upd = e => { const r = J.getBoundingClientRect(); let x = (e.clientX - r.left - 65) / 50, y = (e.clientY - r.top - 65) / 50; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } joy.x = x; joy.y = y; knob.style.transform = `translate(${x * 40}px,${y * 40}px)`; };
  J.addEventListener('pointerdown', e => { id = e.pointerId; J.setPointerCapture(id); upd(e); }); J.addEventListener('pointermove', e => { if (e.pointerId === id) upd(e); });
  const end = () => { id = null; joy.x = joy.y = 0; knob.style.transform = ''; }; J.addEventListener('pointerup', end); J.addEventListener('pointercancel', end);
  ui.jump.addEventListener('pointerdown', e => { e.preventDefault(); jumpQ = true; });
  ui.use.addEventListener('pointerdown', e => { e.preventDefault(); useQ = true; });
  ui.dive.addEventListener('pointerdown', e => { e.preventDefault(); ui.diveHeld = true; }); for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) ui.dive.addEventListener(ev, () => { ui.diveHeld = false; });
  // keys: 1-4 emotes, C controls, V room (capture so an open panel can close on Esc without pausing)
  document.addEventListener('keydown', e => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) { if (e.code === 'Escape') { panel(false); e.preventDefault(); e.stopPropagation(); } return; }
    if (panelOpen && (e.code === 'Escape' || (e.code === 'KeyC' && panelOpen === 'ctl') || (e.code === 'KeyV' && panelOpen === 'room'))) { panel(false); e.preventDefault(); e.stopPropagation(); return; }
    if (G.state !== 'play' || panelOpen || e.repeat) return;
    if (/^Digit[1-4]$/.test(e.code)) { doEmote(EMOTES[+e.code.slice(5) - 1].k); e.preventDefault(); }
    else if (e.code === 'KeyC') panel('ctl'); else if (e.code === 'KeyV') panel('room');
  }, true);
  paintPanel(); status();
}
const playUI = on => { for (const k of ['top', 'emotes', 'joy', 'jump', 'use', 'dive']) ui[k].classList.toggle('lg-hide', !on); if (!on) { panel(false); ui.prompt.style.display = 'none'; } };

// ---------- picking (tap / click on things in the world) ----------
const ray = () => (ray.r || (ray.r = new T.Raycaster()));
function tapWorld(nx, ny) {
  if (G.state !== 'play' || cam.dragging || panelOpen) return;
  const r = ray(); r.setFromCamera({ x: nx, y: ny }, G.camera);
  const objs = [...W.kioskBtns.map(b => b.cap), ...W.kioskBtns.map(b => b.base), ...W.floaties.map(f => f.m), ...W.loungers.map(l => l.l)];
  const hit = r.intersectObjects(objs, true)[0]; if (!hit) return;
  let o = hit.object; if (o.userData.btn) return pressBtn(o.userData.btn, true);
  while (o && o.parent && o.parent !== S) o = o.parent;
  const fi = W.floaties.findIndex(f => f.m === o); if (fi >= 0) { if (dist(W.floaties[fi].x, W.floaties[fi].z) < 14 && me.mode !== 'slide' && me.mode !== 'climb') takeSeat(fi); else toast('Get closer to grab it'); return; }
  const li = W.loungers.findIndex(l => l.l === o); if (li >= 0) { if (dist(W.loungers[li].x, W.loungers[li].z) < 10 && (me.mode === 'land' || me.seat)) sitLounger(li); else toast('Walk over to relax'); }
}

// ---------- game ----------
let meAv;
game({
  id: 'lounge', title: 'Pool Lounge', sky: 0x9fe0ff, fov: 60, fog: [120, 330], shadowSize: 46, padL: [], padR: [],
  keys: '[WASD] move/swim · [Space] jump / climb out · [Shift] dive · [E] ride / sit / slide / use · [1]-[4] emotes · [C] pool controls · [V] room · drag to look',
  howto: 'Hang out at the mansion pool! Ride the 3 water slides, bounce on the diving boards, grab a floatie, chill in the hot tub, and press the buttons on the POOL CONTROLS panel — waves, fountains, disco, confetti, night time and more. You join the shared lounge with real players automatically.',
  init(g) {
    G = g; T = g.T; S = g.scene;
    W = buildWorld(G); F = createFx(G, W);
    loungerSeat = W.loungers.map(() => null);
    me = newMe(); meAv = mkAvatar(undefined, 'You', true);
    buildUI();
    cam = orbitCam(G, { dist: 12, pitch: 0.36, min: 2, max: 42, height: 1.5, autoBehind: true, mouseLook: false, shiftLock: false, colliders: W.colliders }); cam.enabled = false;
    G.onPress(k => { if (k === 'act') jumpQ = true; if (k === 'use') useQ = true; });
    G.onTap(tapWorld);
    if (TEST) G.renderer.render = () => { };
    window.__lg = { get me() { return me; }, get W() { return W; }, get F() { return F; }, get net() { return net; }, peers, ws, get seats() { return seats; }, get state() { return G.state; }, pressBtn, takeSeat, climbSlide, use, nearest, leaveSeat, tp: (x, z, y = 0) => { me.x = x; me.z = z; me.y = y; me.mode = 'land'; me.ground = false; me.seat = null; } };
    G.camera.position.set(0, 26, 44); G.camera.lookAt(0, 0, -6);
    connect();
  },
  start() {
    const keep = { eseq: me.eseq }; if (me.seat) leaveSeat(true); me = Object.assign(newMe(), keep);
    cam.enabled = true; cam.snap(Math.PI, 0.36, 12); playUI(true); paintPanel(); status();
    if (!F.musicOn() && !TEST) F.music(true);
  },
  update(g, dt, t) {
    if (!panelOpen) stepMe(dt, t); else { jumpQ = useQ = false; }
    world(dt, t, true);
    cam.update(dt, me.x, me.y, me.z, me.h, me.anim === 'walk' || me.anim === 'swim');
    promptT -= dt; if (promptT <= 0) { promptT = 0.15; prompt = nearest(); const desk = matchMedia('(hover:hover) and (pointer:fine)').matches;
      ui.prompt.style.display = prompt && !panelOpen ? 'block' : 'none'; if (prompt) ui.prompt.innerHTML = (desk ? '<kbd>E</kbd>' : 'USE: ') + prompt.label; ui.use.textContent = prompt ? 'USE' : 'USE'; ui.use.style.opacity = prompt ? 1 : 0.55; }
    if (me.mode === 'swim' && me.dive) { if (Math.random() < dt * 8) G.fx.burst(me.x, me.y + 2, me.z, 0xffffff, 1, { speed: 0.5, up: 3, gravity: -2, size: 0.12, life: 0.8 }); }
  },
  idle(g, dt, t) {
    world(dt, t, false);
    if (G.state === 'menu') { G.camera.position.set(Math.sin(t * 0.1) * 46, 24, 18 + Math.cos(t * 0.1) * 30); G.camera.lookAt(0, 0, -4); }
  },
  onPause() { joy.x = joy.y = 0; },
});
function world(dt, t, playing) {
  stepFloaties(dt, t);
  F.update(dt, t, ws, G.camera.position);
  // kiosk buttons + board flex
  for (const b of W.kioskBtns) { b.push = Math.max(0, b.push - dt * 4); b.cap.position.y = 0.33 - b.push * 0.12; }
  for (const bm of W.boardMesh) { bm.vel += (-bm.flex * 90 - bm.vel * 6) * dt; bm.flex += bm.vel * dt; bm.piv.rotation.z = bm.flex * 0.05; }
  // me
  meAv.g.visible = playing; meAv.sh.visible = playing && me.mode !== 'swim' && me.mode !== 'slide' && me.mode !== 'seat';
  if (playing) {
    const yo = me.mode === 'land' && me.ground && inTub(me.x, me.z) && me.anim === 'sit' ? -0.75 : 0;
    meAv.g.position.set(me.x, me.y + yo, me.z); meAv.g.rotation.y = me.h; animatePlayer(meAv.body, me.anim, t, dt);
    meAv.sh.position.set(me.x, groundAt(me.x, me.z, me.y + 0.2) + 0.03, me.z); meAv.body.visible = !cam.first;
    G.sunFollow(me.x, me.z);
  }
  drawPeers(dt, t); netTick(dt);
  dbgT -= dt; if (dbgT <= 0) { dbgT = 0.25; window.__dbg = { mode: me.mode, anim: me.anim, x: +me.x.toFixed(1), y: +me.y.toFixed(2), z: +me.z.toFixed(1), seat: me.seat, slide: me.slide && { i: me.slide.i, s: +me.slide.s.toFixed(1) }, slideDone, splashes, ws: { ...ws }, music: F.musicOn(), seats: seats.slice(), peers: peers.size, net: net ? { room: net.room, host: net.isHost(), id: myId } : netMsg, events: dbgEvents.slice(-12), prompt: prompt && prompt.label, panel: panelOpen }; }
}
let dbgT = 0;
