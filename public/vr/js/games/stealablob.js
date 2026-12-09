// Steal a Blob — Zayd's FunTopia game, running on VoxelRush.
// The game itself is FunTopia's code (./sab-core.js + the blob catalog), unchanged except
// the lines marked "VR:" there. This file is the host: it builds the FunTopia-style `game`
// object that code expects (scene, camera, canvas, player position, solids, players map,
// chat line, relay send) on top of the VoxelRush shell, FunTopia's stealablob() world,
// FunTopia's movement physics, the VoxelRush player rig + Market look, orbit camera,
// multiplayer rooms (max 6) and the optional, plainly labelled bot rivals (solo only).
import { game as shell, T, rand, pick } from '../vr.js?v=1';
import { buildPlayer, animatePlayer, BOT_COLORS } from '../player.js?v=1';
import { orbitCam } from '../camera.js?v=1';
import { mpJoin, roomFromURL, lobbyButtons } from '../mp.js?v=1';
import { user } from '../account.js?v=1';
import { myLook } from '../items.js?v=1';
import { startStealABlob, SAB_BASES, sabGateDir } from './sab-core.js?v=2';

// ---------- FunTopia constants (game.js) ----------
const GRAVITY = 196.2, WALK = 16, JUMP = 50, HW = 0.9, H = 5.2;

// ---------- FunTopia world: worlds.js stealablob() template (verbatim) ----------
let nextId = 1;
function part(p, s, c, extra = {}) { return { id: 'p' + (nextId++), name: extra.name || 'Part', p, s, c, k: 'part', m: 'plastic', ...extra }; }
function startWorld(sky = '#8fc8ff') { nextId = 1; return { sky, parts: [] }; }
function stealablobWorld() {
  const w = startWorld('#8fc8ff');
  w.parts.push(part([0, -0.5, 0], [160, 1, 160], '#3d6b4f', { name: 'Ground', m: 'grass' }));
  // conveyor down the middle, with moving-look chevrons + lamp posts
  w.parts.push(part([0, 0.1, 0], [14, 0.4, 120], '#2a3550', { name: 'Conveyor', m: 'plastic' }));
  w.parts.push(part([-7.5, 0.4, 0], [1, 0.8, 120], '#ffd700', { name: 'ConveyorEdge', m: 'neon' }));
  w.parts.push(part([7.5, 0.4, 0], [1, 0.8, 120], '#ffd700', { name: 'ConveyorEdge', m: 'neon' }));
  for (let z = -55; z <= 55; z += 10) {
    w.parts.push(part([0, 0.32, z], [10, 0.08, 1.2], '#3a4763', { name: 'BeltStripe', m: 'plastic' }));
  }
  for (let z = -50; z <= 50; z += 20) {
    for (const sx of [-9, 9]) {
      w.parts.push(part([sx, 1, z], [0.5, 2, 0.5], '#1f2937', { name: 'LampPost', m: 'plastic' }));
      w.parts.push(part([sx, 2.2, z], [1.2, 0.6, 1.2], '#ffe066', { name: 'LampGlow', m: 'neon' }));
    }
  }
  // 7 bases (must match SAB_BASES in stealablob.js): platform + walls on 3
  // sides + a gated entrance facing the map center (posts, beam, sign) +
  // a display pad under each of the 6 blob slots.
  const bases = [[-22, -22], [22, -22], [-22, 22], [22, 22], [0, 26], [-26, 0], [26, 0]];
  const colors = ['#4a90e2', '#e24a4a', '#2ed573', '#ffd700', '#ff9f43', '#3ee6c4', '#ff5e8a'];
  bases.forEach(([x, z], i) => {
    const c = colors[i];
    // gate faces the map center along the dominant axis
    const gx = Math.abs(x) >= Math.abs(z) ? -Math.sign(x) : 0;
    const gz = gx === 0 ? -Math.sign(z) : 0;
    w.parts.push(part([x, 0.3, z], [14, 0.6, 12], c, { name: 'Base' + (i + 1), m: 'plastic' }));
    if (gx !== 0) {
      w.parts.push(part([x + gx * 6.85, 0.68, z], [0.5, 0.15, 12], '#ffffff', { name: 'GateTrim' + (i + 1), m: 'neon' }));
      w.parts.push(part([x - gx * 6.6, 1.8, z], [0.8, 2.4, 12], c, { name: 'BaseWall' + (i + 1), m: 'plastic' }));
      for (const sz of [-1, 1]) w.parts.push(part([x, 1.8, z + sz * 5.6], [12, 2.4, 0.8], c, { name: 'BaseWall' + (i + 1), m: 'plastic' }));
      for (const sz of [-1, 1]) w.parts.push(part([x + gx * 6.6, 2.2, z + sz * 2.5], [0.8, 3.2, 0.8], c, { name: 'GatePost' + (i + 1), m: 'plastic' }));
      w.parts.push(part([x + gx * 6.6, 4.2, z], [0.8, 0.8, 6.6], c, { name: 'GateBeam' + (i + 1), m: 'plastic' }));
      w.parts.push(part([x + gx * 6.6, 5.3, z], [0.8, 1.4, 5.2], c, { name: 'BaseSign' + (i + 1), m: 'plastic' }));
      w.parts.push(part([x + gx * 6.6, 6.05, z], [0.9, 0.18, 5.4], '#ffffff', { name: 'SignTrim' + (i + 1), m: 'neon' }));
    } else {
      w.parts.push(part([x, 0.68, z + gz * 5.85], [14, 0.15, 0.5], '#ffffff', { name: 'GateTrim' + (i + 1), m: 'neon' }));
      w.parts.push(part([x, 1.8, z - gz * 5.6], [14, 2.4, 0.8], c, { name: 'BaseWall' + (i + 1), m: 'plastic' }));
      for (const sx of [-1, 1]) w.parts.push(part([x + sx * 6.6, 1.8, z], [0.8, 2.4, 10], c, { name: 'BaseWall' + (i + 1), m: 'plastic' }));
      for (const sx of [-1, 1]) w.parts.push(part([x + sx * 2.5, 2.2, z + gz * 5.6], [0.8, 3.2, 0.8], c, { name: 'GatePost' + (i + 1), m: 'plastic' }));
      w.parts.push(part([x, 4.2, z + gz * 5.6], [6.6, 0.8, 0.8], c, { name: 'GateBeam' + (i + 1), m: 'plastic' }));
      w.parts.push(part([x, 5.3, z + gz * 5.6], [5.2, 1.4, 0.8], c, { name: 'BaseSign' + (i + 1), m: 'plastic' }));
      w.parts.push(part([x, 6.05, z + gz * 5.6], [5.4, 0.18, 0.9], '#ffffff', { name: 'SignTrim' + (i + 1), m: 'neon' }));
    }
    // slot pads (match sabSlotPos: 2 rows x 3 cols)
    for (let s = 0; s < 6; s++) {
      const row = Math.floor(s / 3), col = s % 3;
      w.parts.push(part([x + (col - 1) * 4, 0.66, z + (row - 0.5) * 4], [2.8, 0.12, 2.8], '#ffffff', { name: 'SlotPad' + (i + 1), m: 'plastic' }));
    }
  });
  // blocky trees + drifting clouds for atmosphere
  for (const [x, z] of [[-16, -40], [16, -38], [-18, 8], [18, 12], [-15, 38], [15, 40], [-34, -12], [34, 14]]) {
    w.parts.push(part([x, 1.2, z], [1, 2.4, 1], '#6b4a2f', { name: 'TreeTrunk', m: 'plastic' }));
    w.parts.push(part([x, 3.2, z], [3.4, 2.4, 3.4], '#2e8b57', { name: 'TreeTop', m: 'plastic' }));
    w.parts.push(part([x, 4.8, z], [2.2, 1.4, 2.2], '#3aa76d', { name: 'TreeTop2', m: 'plastic' }));
  }
  for (const [x, y, z] of [[-20, 14, -30], [22, 16, -10], [0, 15, 30], [-28, 17, 20], [28, 14, 35]]) {
    w.parts.push(part([x, y, z], [7, 1.6, 4], '#ffffff', { name: 'Cloud', m: 'plastic' }));
    w.parts.push(part([x + 2, y + 1, z], [4, 1.4, 3], '#ffffff', { name: 'Cloud', m: 'plastic' }));
  }
  // spawn sits beside the belt, not on it — the conveyor is for blobs only
  w.parts.push(part([14, 0.25, -40], [6, 0.5, 6], '#3a7bd5', { name: 'SpawnLocation', k: 'spawn', m: 'spawn' }));
  w.stealablob = true;
  return w;
}

// ---------- FunTopia part rendering (three-util.js: textures, partMaterial, boxGeometry) ----------
const texCache = {};
function canvasTex(name, size, draw) {
  if (texCache[name]) return texCache[name];
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); draw(g, size);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = 1000; t.colorSpace = T.SRGBColorSpace; // 1000 = THREE.RepeatWrapping (not exported by the bundle)
  t.anisotropy = 4;
  return (texCache[name] = t);
}
function noise(g, s, base, amt, n = 4000, sz = 2) {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) { const v = (Math.random() - 0.5) * amt; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(Math.random() * s, Math.random() * s, sz, sz); }
}
const TEX = {
  plastic: { scale: 4, make: () => canvasTex('plastic', 128, (g, s) => { noise(g, s, '#f4f4f4', 0.06, 1500, 2); }) },
  grass: { scale: 8, make: () => canvasTex('grass', 256, (g, s) => { noise(g, s, '#e8e8e8', 0.3, 9000, 2); }) },
  spawn: { scale: 0, make: () => canvasTex('spawn', 256, (g, s) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); g.strokeStyle = '#d0d0d0'; g.lineWidth = 18; g.beginPath(); g.arc(s / 2, s / 2, s * 0.32, 0, Math.PI * 2); g.stroke(); g.fillStyle = '#d0d0d0'; g.beginPath(); g.arc(s / 2, s / 2, s * 0.12, 0, Math.PI * 2); g.fill(); }) },
};
const matCache = new Map();
function partMaterial(m, color, tr = 0) {
  const k = m + '|' + color + '|' + tr;
  if (matCache.has(k)) return matCache.get(k);
  let mat;
  if (m === 'neon') mat = new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(1.15) });
  else {
    const t = (TEX[m] || TEX.plastic).make();
    mat = new T.MeshStandardMaterial({ color, map: t, roughness: m === 'metal' ? 0.35 : 0.85, metalness: m === 'metal' ? 0.6 : 0 });
  }
  if (tr > 0) { mat.transparent = true; mat.opacity = 1 - tr; }
  matCache.set(k, mat);
  return mat;
}
function boxGeometry(sx, sy, sz, m) {
  const g = new T.BoxGeometry(sx, sy, sz);
  const sc = (TEX[m] || TEX.plastic).scale;
  if (!sc) return g;
  const uv = g.attributes.uv;
  const dims = [[sz, sy], [sz, sy], [sx, sz], [sx, sz], [sx, sy], [sx, sy]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
    const i = f * 4 + v;
    uv.setXY(i, uv.getX(i) * dims[f][0] / sc, uv.getY(i) * dims[f][1] / sc);
  }
  return g;
}

// ---------- scene state ----------
let G, S, cam, sab = null, chatEl, cross;
const joy = { x: 0, y: 0 };
const camMeshes = [];
const me = { pos: new T.Vector3(), vel: new T.Vector3(), onGround: false, wasGround: false, coyote: 0, jumpBuf: 0, jumping: false, keyJump: false, touchJump: false, facing: 0, anim: 'idle' };
let meChar = null, meBody = null, stateT = 0, beltT = 2, bestT = 0, ownT = -1, spawnPos = new T.Vector3(14, 0.5, -40);

// ---------- multiplayer (VoxelRush rooms, 6 players max) ----------
const MPROOM = roomFromURL(); let net = null, mpErr = '';
const pending = [];                 // events that arrive before the game module exists
const players = new Map();          // pid (room seat, or bot number) → { name, char, body, tx, ty, tz, th, anim, bot? }
const idToPid = new Map();
const NH = {
  onJoin: p => { addPeer(p); if (sab) { net.event({ own: sab.ownedList() }, p.id); if (net.isHost()) net.event({ belt: sab.beltSnapshot() }, p.id); } },
  onLeave: p => { const pid = idToPid.get(p.id); if (pid == null) return; if (sab) sab.playerLeft(pid); const q = players.get(pid); if (q && S) S.remove(q.char); players.delete(pid); idToPid.delete(p.id); sys(`👋 ${q?.name || 'Someone'} left`); },
  onState: (id, d) => { const q = players.get(idToPid.get(id)); if (!q || !d) return; q.tx = +d.x || 0; q.ty = +d.y || 0; q.tz = +d.z || 0; q.th = +d.h || 0; q.anim = typeof d.a === 'string' ? d.a : 'idle'; },
  onEvent: (id, d) => { if (!sab) { pending.push([id, d]); return; } netEvent(id, d); },
  onHost: id => { if (net && id === net.id) sys('⭐ You are now the room host'); },
  onClose: () => { sys('⚠️ Disconnected from the room'); },
};
function netEvent(id, d) {
  const pid = idToPid.get(id); if (pid == null || !d || typeof d !== 'object') return;
  // FunTopia's wire: 'blob:<action>:<id>' (game.js used the jam relay; here it's a room event)
  if (typeof d.j === 'string' && d.j.startsWith('blob:') && d.j.length < 40) sab.onBlobWire(pid, d.j);
  else if (Array.isArray(d.own)) sab.applyOwned(pid, d.own);
  else if (d.belt && id === net.host()) sab.applyBelt(d.belt);
}
if (MPROOM) { try { net = await mpJoin('stealablob', MPROOM, { ...NH, look: myLook() }); } catch (e) { mpErr = e.message || 'Could not join'; net = null; } }

function label(text, color = '#ffffff') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.font = '900 34px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 7; g.strokeStyle = 'rgba(0,0,0,.75)';
  g.strokeText(text, 128, 32); g.fillStyle = color; g.fillText(text, 128, 32);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  const s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(5, 1.25, 1); s.position.y = 6.4; return s;
}
function makeChar(colors, name, color) {
  const char = new T.Group(), body = buildPlayer(colors, 'smile'); char.add(body);
  if (name) char.add(label(name, color));
  G.shade(body); S.add(char); return { char, body };
}
function addPeer(p) {
  if (!p || idToPid.has(p.id) || !S) return;
  const pid = p.seat, { char, body } = makeChar(p.look || BOT_COLORS[pid % BOT_COLORS.length], p.name || 'Player');
  idToPid.set(p.id, pid);
  players.set(pid, { id: p.id, name: p.name || 'Player', char, body, tx: spawnPos.x, ty: spawnPos.y, tz: spawnPos.z, th: 0, anim: 'idle' });
  char.position.copy(spawnPos);
  if (sab) sys(`🫧 ${p.name || 'A player'} joined`);
}

// FunTopia game.sys(): a chat line
function sys(msg) {
  if (!chatEl) return;
  const d = document.createElement('div'); d.className = 'sab-line'; d.textContent = String(msg); chatEl.appendChild(d);
  while (chatEl.children.length > 6) chatEl.firstChild.remove();
  setTimeout(() => d.classList.add('old'), 7000); setTimeout(() => d.remove(), 8000);
}
// FunTopia game.send(): blob events ride the room relay
function send(m) {
  if (!m || m.t !== 'jam' || typeof m.track !== 'string') return;
  if (net) { net.event({ j: m.track }); return; }
  const p = m.track.split(':'); // solo: my slap on a bot rival
  if (p[1] === 'slap') botSlapped(Number(p[2]));
}

// ---------- FunTopia movement physics (game.js overlaps / moveAxis / physics) ----------
function overlaps(b, x, y, z, hw = HW) { return x + hw > b.min[0] && x - hw < b.max[0] && y + H > b.min[1] && y < b.max[1] && z + hw > b.min[2] && z - hw < b.max[2]; }
function blockedAt(x, y, z) { for (const b of game.solids) if (overlaps(b, x, y, z)) return true; return false; }
function moveAxis(B, ax, d) {
  const P = B.pos; P.setComponent(ax, P.getComponent(ax) + d);
  for (const b of game.solids) {
    if (!overlaps(b, P.x, P.y, P.z)) continue;
    if (ax === 1) {
      if (d <= 0) { P.y = b.max[1]; if (B.vel.y < 0) B.vel.y = 0; B.onGround = true; }
      else { P.y = b.min[1] - H; if (B.vel.y > 0) B.vel.y = 0; }
    } else {
      const step = b.max[1] - P.y;
      if (step > 0 && step <= 1.3 && B.wasGround && !blockedAt(P.x, b.max[1] + 0.01, P.z)) { P.y = b.max[1] + 0.01; continue; }
      if (d > 0) P.setComponent(ax, b.min[ax] - HW - 0.001); else P.setComponent(ax, b.max[ax] + HW + 0.001);
    }
  }
}
function physics(B, dt, mx, mz, speed = WALK) {
  let l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; l = 1; }
  B.vel.x = mx * speed; B.vel.z = mz * speed;
  if (B.onGround) { B.coyote = 0.12; B.jumping = false; } else B.coyote = Math.max(0, B.coyote - dt);
  B.jumpBuf = Math.max(0, B.jumpBuf - dt);
  if (B.jumpBuf > 0 && (B.onGround || B.coyote > 0)) { B.vel.y = JUMP; B.onGround = false; B.coyote = 0; B.jumpBuf = 0; B.jumping = true; if (B === me) G.fx.sfx('jump'); }
  B.vel.y = Math.max(B.vel.y - GRAVITY * dt, -160);
  if (B.jumping && !B.keyJump && B.vel.y > 20) { B.vel.y = 20; B.jumping = false; } // FunTopia: releasing jump early = short hop
  B.wasGround = B.onGround; B.onGround = false;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(B.vel.x), Math.abs(B.vel.y), Math.abs(B.vel.z)) * dt / 0.4)), sdt = dt / steps;
  for (let i = 0; i < steps; i++) { moveAxis(B, 0, B.vel.x * sdt); moveAxis(B, 2, B.vel.z * sdt); moveAxis(B, 1, B.vel.y * sdt); }
  if (l > 0.05) B.facing = Math.atan2(mx, mz);
  B.anim = !B.onGround ? (B.vel.y > 0 ? 'jump' : 'fall') : l > 0.05 ? 'walk' : 'idle';
  if (B.pos.y < -300) { B.pos.copy(spawnPos); B.vel.set(0, 0, 0); }
  return l;
}

// ---------- the FunTopia `game` object ----------
const game = {
  o: { gameId: 'stealablob' }, myId: null, me: { name: 'Player' }, players, solids: [], pos: me.pos,
  scene: null, camera: null, canvas: null, c: null, sys, send,
};

// ---------- bot rivals (solo only, off by default, plainly labelled "Bot 1".."Bot 5") ----------
// Bots act through the same relay events a real player sends (buy / steal / grab / deliver / sell / slap).
const bots = [];
function inBase(bi, x, z) { const b = SAB_BASES[bi]; return Math.abs(x - b.x) < 7 && Math.abs(z - b.z) < 6; }
function gateOut(bi, k = 10) { const b = SAB_BASES[bi], g = sabGateDir(bi); return [b.x + g.x * k, b.z + g.z * k]; }
function baseHere(x, z) { for (let i = 0; i < SAB_BASES.length; i++) if (inBase(i, x, z)) return i; return -1; }
function pathTo(bot, tx, tz, tb) { // waypoints through the gates
  const P = bot.B.pos, here = baseHere(P.x, P.z), path = [];
  if (here >= 0 && here !== tb) path.push(gateOut(here, 3), gateOut(here));
  if (tb >= 0 && here !== tb) path.push(gateOut(tb), gateOut(tb, 3));
  path.push([tx, tz]); return path;
}
function setBots(on) {
  if (on && bots.length) return;
  if (!on) { for (const b of bots) { S.remove(b.char); players.delete(b.pid); } bots.length = 0; return; }
  for (let i = 1; i <= 5; i++) {
    const { char, body } = makeChar(BOT_COLORS[(i - 1) % BOT_COLORS.length], 'Bot ' + i, '#ffd23f');
    const bp = SAB_BASES[i];
    const B = { pos: new T.Vector3(bp.x, 0.61, bp.z), vel: new T.Vector3(), onGround: true, wasGround: true, coyote: 0, jumpBuf: 0, jumping: false, keyJump: true, facing: 0, anim: 'idle' };
    const bot = { pid: i, name: 'Bot ' + i, char, body, B, coins: 300, plan: null, path: [], think: rand(0.5, 2.5), stun: 0, slapCd: 0, slapT: 0, stuck: 0, lost: 0, lastP: [bp.x, bp.z], incT: 0 };
    char.position.copy(B.pos); bots.push(bot);
    players.set(i, { name: bot.name, char, body, bot });
  }
}
function botSlapped(pid) {
  const bot = bots.find(b => b.pid === pid); if (!bot) return;
  bot.stun = 1.5; if (bot.plan && bot.plan.k === 'steal' && bot.plan.t != null && !bot.plan.grabbed) bot.plan = null;
  const dx = bot.B.pos.x - me.pos.x, dz = bot.B.pos.z - me.pos.z, d = Math.max(0.1, Math.hypot(dx, dz));
  bot.B.pos.x += dx / d * 6; bot.B.pos.z += dz / d * 6; G.fx.sfx('hit'); G.fx.shake(0.3);
}
function threatened(bot) { // am I stealing from, or carrying a blob out of, this bot's base?
  const blobs = sab.blobs, mb = sab.baseFor(bot.pid), ms = sab.mySteal, msb = ms && blobs.get(ms.blobId);
  if (msb && msb.base === mb) return true;
  for (const b of blobs.values()) if (b.state === 'following' && b.thief === game.myId && b.base === mb) return true;
  return false;
}
function botThink(bot) {
  const blobs = sab.blobs, mb = sab.baseFor(bot.pid);
  if (threatened(bot)) { bot.plan = { k: 'defend' }; bot.path = []; return; }
  const free = sab.freeSlot(mb) >= 0;
  if (free && Math.random() < 0.3) {
    const cands = [...blobs.values()].filter(b => b.state === 'owned' && b.owner != null && b.owner !== bot.pid && !b.noSteal && b.base !== mb);
    if (cands.length) {
      const mine = cands.filter(b => b.owner === game.myId), b = (mine.length && Math.random() < 0.45) ? pick(mine) : pick(cands);
      bot.plan = { k: 'steal', id: b.id }; bot.path = pathTo(bot, b.x + 1.5, b.z, b.base); return;
    }
  }
  if (free) {
    const afford = [...blobs.values()].filter(b => b.state === 'walking' && b.z > -50 && b.z < 25 && b.price <= bot.coins).sort((a, b) => b.price - a.price);
    if (afford.length) { const b = afford[0], side = SAB_BASES[mb].x < 0 ? -9.5 : 9.5; bot.plan = { k: 'buy', id: b.id, side }; bot.path = pathTo(bot, side, Math.min(45, b.z + 10), -1); return; }
  } else if (Math.random() < 0.3) {
    const worst = [...blobs.values()].filter(b => b.owner === bot.pid && b.state === 'owned').sort((a, b) => a.price - b.price)[0];
    if (worst) { bot.coins += Math.floor(worst.price / 2); sab.onBlob({ id: bot.pid, a: 'sell', b: worst.id }); }
  }
  const bp = SAB_BASES[mb]; bot.plan = { k: 'home' }; bot.path = pathTo(bot, bp.x + rand(-4, 4), bp.z + rand(-3, 3), mb);
}
function botUpdate(bot, dt) {
  const B = bot.B, P = B.pos, blobs = sab.blobs, mb = sab.baseFor(bot.pid);
  bot.slapCd -= dt; bot.incT += dt;
  if (bot.incT >= 1) { bot.incT = 0; let inc = 0; for (const b of blobs.values()) if (b.owner === bot.pid && b.state === 'owned') inc += b.income; bot.coins += inc; }
  if (bot.stun > 0) { bot.stun -= dt; physics(B, dt, 0, 0); B.anim = 'fall'; return; }
  let mx = 0, mz = 0;
  const seek = (tx, tz) => { const dx = tx - P.x, dz = tz - P.z, d = Math.hypot(dx, dz); if (d > 0.6) { mx = dx / d; mz = dz / d; } return d; };
  bot.think -= dt;
  const busy = bot.plan && bot.plan.k === 'steal' && bot.plan.t != null;
  if (!busy && bot.plan?.k !== 'defend' && threatened(bot)) { bot.plan = { k: 'defend' }; bot.path = []; }
  if (!bot.plan || (bot.think <= 0 && bot.plan.k === 'home')) { bot.think = rand(2, 5); botThink(bot); }
  const plan = bot.plan;
  if (plan.k === 'defend') {
    if (!threatened(bot)) bot.plan = null;
    else if (seek(me.pos.x, me.pos.z) < 3.4 && bot.slapCd <= 0) { bot.slapCd = 2; bot.slapT = 0.3; sab.onBlob({ id: bot.pid, a: 'slap', b: game.myId }); G.fx.sfx('hurt'); G.fx.shake(0.6); G.fx.buzz(80); }
  } else if (bot.path.length) {
    const [tx, tz] = bot.path[0]; if (seek(tx, tz) < 1) bot.path.shift();
  } else if (plan.k === 'buy') {
    const b = blobs.get(plan.id);
    if (!b || b.state !== 'walking' || b.z > 50 || b.price > bot.coins) bot.plan = null;
    else if (seek(plan.side, b.z) < 8 && Math.hypot(P.x - b.x, P.z - b.z) < 8 && sab.freeSlot(mb) >= 0) {
      bot.coins -= b.price; sab.onBlob({ id: bot.pid, a: 'buy', b: b.id });
      const bp = SAB_BASES[mb]; bot.plan = { k: 'home' }; bot.path = pathTo(bot, bp.x, bp.z, mb);
    }
  } else if (plan.k === 'steal') {
    const b = blobs.get(plan.id);
    if (plan.t == null) {
      if (!b || b.state !== 'owned' || b.owner === bot.pid) bot.plan = null;
      else if (seek(b.x + 1.5, b.z) < 1.5) { plan.t = 0; sab.onBlob({ id: bot.pid, a: 'steal', b: b.id }); }
    } else if (plan.grabbed) {
      if (!b || b.state !== 'following' || b.thief !== bot.pid) bot.plan = null;
      else { const bp = SAB_BASES[mb]; if (Math.hypot(P.x - bp.x, P.z - bp.z) < 8) { sab.onBlob({ id: bot.pid, a: 'deliver', b: b.id }); bot.plan = null; } else seek(bp.x, bp.z); }
    } else {
      plan.t += dt;
      if (!b || b.state !== 'owned' || !sab.steals.has(bot.pid)) bot.plan = null;
      else if (plan.t >= 3) { sab.onBlob({ id: bot.pid, a: 'grab', b: b.id }); plan.grabbed = true; const bp = SAB_BASES[mb]; bot.path = pathTo(bot, bp.x, bp.z, mb); }
    }
  }
  const moved = physics(B, dt, mx, mz, WALK * 0.8);
  if (moved > 0.05) {
    const prog = Math.hypot(P.x - bot.lastP[0], P.z - bot.lastP[1]);
    if (prog < dt * 3) { bot.stuck += dt; bot.lost += dt; } else { bot.stuck = 0; bot.lost = Math.max(0, bot.lost - dt); }
    if (bot.stuck > 0.5) { B.jumpBuf = 0.15; bot.stuck = 0; }
    if (bot.lost > 4) { bot.lost = 0; bot.plan = null; bot.path = []; }
  }
  bot.lastP = [P.x, P.z];
  if (bot.plan && bot.plan.k === 'steal' && bot.plan.t != null && !bot.plan.grabbed) B.anim = 'slap';
}

// ---------- UI: FunTopia's chat line + VoxelRush touch joystick / buttons + keyboard ----------
function buildUI() {
  const css = document.createElement('style'); css.textContent = `
  .sab-c{position:fixed;left:0;right:0;top:54px;bottom:0;pointer-events:none;z-index:5;color:#fff;font-family:system-ui,sans-serif}
  .sab-c .sab-hud,.sab-c .sab-panel{pointer-events:auto}.sab-c .sab-hud{max-width:96vw}
  .sab-chat{position:fixed;left:12px;bottom:64px;z-index:5;display:flex;flex-direction:column;gap:3px;max-width:min(460px,70vw);pointer-events:none}
  .sab-line{background:rgba(0,0,0,.55);border-radius:8px;padding:4px 9px;font:700 13px system-ui,sans-serif;color:#fff;transition:opacity .9s}.sab-line.old{opacity:0}
  .sab-cross{position:fixed;left:50%;top:50%;width:8px;height:8px;margin:-4px;border-radius:50%;background:#fff;box-shadow:0 0 0 2px rgba(0,0,0,.5);z-index:5;pointer-events:none;display:none}
  .sab-joy{position:fixed;left:18px;bottom:28px;width:124px;height:124px;border-radius:50%;background:rgba(28,37,71,.5);border:2px solid rgba(255,255,255,.25);z-index:6;touch-action:none}
  .sab-joy i{position:absolute;left:35px;top:35px;width:50px;height:50px;border-radius:50%;background:rgba(255,255,255,.75)}
  .sab-tb{position:fixed;right:12px;bottom:24px;z-index:6;display:grid;grid-template-columns:auto auto;gap:8px;align-items:end}
  .sab-tb button{border:2px solid rgba(255,255,255,.3);background:rgba(28,37,71,.82);color:#fff;font:900 12px system-ui;border-radius:50%;width:62px;height:62px;touch-action:none;padding:0}
  .sab-tb .jmp{background:#3d7bff;width:74px;height:74px;font-size:14px}
  @media (hover:hover) and (pointer:fine){.sab-joy,.sab-tb{display:none}}
  @media (hover:none),(max-width:600px){.sab-chat{bottom:176px;max-width:62vw}.sab-line{font-size:11px}.sab-c .sab-hint{display:none}.sab-c .sab-pill{font-size:11px;padding:3px 7px}.sab-c .sab-hud{gap:4px;top:6px}.sab-c .sab-hud>span:nth-child(5){display:none}}`;
  document.head.appendChild(css);
  const mk = (cls, html = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; document.body.appendChild(e); return e; };
  game.c = mk('sab-c'); chatEl = mk('sab-chat'); cross = mk('sab-cross');
  const J = mk('sab-joy', '<i></i>'), knob = J.firstChild; let jid = null;
  const upd = e => { const r = J.getBoundingClientRect(); let x = (e.clientX - r.left - 62) / 48, y = (e.clientY - r.top - 62) / 48; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } joy.x = x; joy.y = y; knob.style.transform = `translate(${x * 38}px,${y * 38}px)`; };
  J.addEventListener('pointerdown', e => { e.preventDefault(); jid = e.pointerId; J.setPointerCapture(jid); upd(e); });
  J.addEventListener('pointermove', e => { if (e.pointerId === jid) upd(e); });
  const end = () => { jid = null; joy.x = joy.y = 0; knob.style.transform = ''; }; J.addEventListener('pointerup', end); J.addEventListener('pointercancel', end);
  const tb = mk('sab-tb');
  const btn = (txt, cls, fn) => { const b = document.createElement('button'); b.textContent = txt; b.className = cls; b.addEventListener('pointerdown', e => { e.preventDefault(); if (G.state === 'play') fn(true); }); const up = () => fn(false); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up); tb.appendChild(b); };
  btn('Buy / Steal', '', d => d && sab.keyUse()); btn('Slap', '', d => d && sab.keySlap());
  btn('Sell', '', d => d && sab.keySell()); btn('Jump', 'jmp', d => { me.touchJump = d; if (d) me.jumpBuf = 0.15; });
  // keyboard: FunTopia plays with mouse clicks; these keys reach the same actions without clicking
  addEventListener('keydown', e => {
    if (G.state !== 'play' || e.repeat || (e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) return;
    const k = e.code;
    if (k === 'KeyE' || k === 'KeyF') sab.keyUse(); else if (k === 'KeyQ') sab.keySlap(); else if (k === 'KeyX') sab.keySell();
    else if (k === 'KeyB') sab.rebirth(); else if (k === 'KeyV') sab.toggleSell(); else if (k === 'KeyG') sab.passes(); else if (k === 'KeyN') sab.sellAll();
  });
}

if (/[?&]vrtest=1/.test(location.search)) window.__sab = { get sab() { return sab; }, game, players, bots, me, get net() { return net; }, setBots, physics };

shell({
  id: 'stealablob', title: 'Steal a Blob', sky: 0x8fc8ff, fov: 70, fog: [281, 867], shadowSize: 60,
  howto: 'Buy blobs on the conveyor, steal from rivals, slap thieves!<br>Click / tap a walking blob to buy it (❓ Mystery Blocks hide a random blob) · an enemy blob to steal it (stay close for 3 s, then run it home) · a player to slap them. Blobs earn coins every second. Sell for half price, Rebirth for ×income forever, and get Game Passes. Progress saves on this device.',
  keys: '[WASD] move · mouse look · [Space] jump · [E] buy / steal · [Q] slap · [X] sell · [V] sell mode · [N] sell all · [B] rebirth · [G] passes · click to buy / steal / slap',
  pause: !net,
  init(g) {
    G = g; S = g.scene;
    if (/[?&]norender=1/.test(location.search)) G.renderer.render = () => { }; // headless tests only (swiftshader is ~1 fps)
    game.scene = S; game.camera = G.camera; game.canvas = G.renderer.domElement;
    G.camera.far = 900; G.camera.updateProjectionMatrix();
    buildUI();
    // FunTopia world: every part is a box and a solid (game.js world build)
    const world = stealablobWorld();
    for (const p of world.parts) {
      const m = new T.Mesh(boxGeometry(p.s[0], p.s[1], p.s[2], p.m), partMaterial(p.m, p.c, p.tr || 0));
      m.position.set(p.p[0], p.p[1], p.p[2]);
      if (G.shadows) { m.castShadow = !p.tr && !/^(Ground|Cloud)$/.test(p.name); m.receiveShadow = true; }
      S.add(m);
      if (/Wall|Post|Beam|Sign|Tree|Lamp/.test(p.name)) camMeshes.push(m);
      // VR: the gate beam + sign hang at y 3.8, below FunTopia's 5.2-tall player, so in FunTopia they block the gate; here you can walk under them
      if (!/^(GateBeam|BaseSign|SignTrim)/.test(p.name)) game.solids.push({ p, min: [p.p[0] - p.s[0] / 2, p.p[1] - p.s[1] / 2, p.p[2] - p.s[2] / 2], max: [p.p[0] + p.s[0] / 2, p.p[1] + p.s[1] / 2, p.p[2] + p.s[2] / 2], _arrs: [game.solids] });
      if (p.k === 'spawn') spawnPos = new T.Vector3(p.p[0], p.p[1] + p.s[1] / 2, p.p[2]);
    }
    me.pos.copy(spawnPos);
    ({ char: meChar, body: meBody } = makeChar(undefined, null)); // your Market look
    meChar.position.copy(me.pos);
    if (net) { game.myId = net.seat; game.me.name = net.name || 'Player'; for (const p of net.players.values()) addPeer(p); }
    else { game.myId = 0; game.me.name = user() || localStorage.getItem('voxelrush_guest') || 'Player'; }
    sab = startStealABlob(game);
    for (const [id, d] of pending.splice(0)) netEvent(id, d);
    if (net) ownT = 1.5;
    // start panel: room info, or bots checkbox + Quick play / New room / Join by code
    const panel = document.querySelector('#over .panel');
    if (net) { const d = document.createElement('div'); d.className = 'mp-box'; d.innerHTML = `<b>${net.room.startsWith('QP') ? 'Quick play room' : 'Room ' + net.room}</b> · up to 6 players · share the code so friends can join<br><a href="stealablob.html" style="color:var(--cool)">Leave room</a>`; panel.appendChild(d); }
    else {
      const bt = document.createElement('label'); bt.className = 'mp-box'; bt.style.cssText = 'display:flex;gap:8px;align-items:center;justify-content:center;cursor:pointer';
      bt.innerHTML = '<input type="checkbox" id="sab-bots"> Add bot rivals (Bot 1–5)'; panel.appendChild(bt);
      const cb = bt.querySelector('input'); cb.checked = localStorage.getItem('voxelrush_sab_bots') === '1'; cb.onchange = () => localStorage.setItem('voxelrush_sab_bots', cb.checked ? '1' : '0');
      lobbyButtons(panel, 'stealablob', 'Play with friends');
      if (mpErr) { const e = document.createElement('div'); e.className = 'mp-err'; e.textContent = mpErr === 'full' ? 'That room is full (6 players max).' : 'Multiplayer: ' + mpErr; panel.appendChild(e); }
    }
    cam = orbitCam(G, { dist: 22, pitch: 0.42, min: 1.2, max: 70, height: 4.4, colliders: camMeshes }); cam.enabled = false;
    G.onPress(k => { if (k === 'act') me.jumpBuf = 0.15; });
  },
  start() {
    if (!net) setBots(localStorage.getItem('voxelrush_sab_bots') === '1');
    me.pos.copy(spawnPos); me.vel.set(0, 0, 0);
    cam.enabled = true; cam.snap(Math.PI * 0.75, 0.42, 22);
  },
  idle(g, dt, t) {
    G.camera.position.set(Math.sin(t * 0.12) * 70, 46, Math.cos(t * 0.12) * 70); G.camera.lookAt(0, 0, 0);
    tickWorld(dt, t, false);
  },
  update(g, dt, t) {
    const ix = (G.held('right') ? 1 : 0) - (G.held('left') ? 1 : 0) + joy.x, iz = (G.held('down') ? 1 : 0) - (G.held('up') ? 1 : 0) + joy.y;
    me.keyJump = G.held('act') || me.touchJump;
    const [mx, mz] = cam.move(ix, iz);
    physics(me, dt, mx, mz);
    if (cam.locked || cam.first) me.facing = cam.yaw + Math.PI;
    for (const bot of bots) botUpdate(bot, dt);
    tickWorld(dt, t, true);
    cam.update(dt, me.pos.x, me.pos.y, me.pos.z, me.facing, me.anim === 'walk');
    meChar.visible = !cam.first; cross.style.display = cam.locked ? 'block' : 'none';
    G.sunFollow(me.pos.x, me.pos.z);
    const c = Math.floor(sab.coins); G.setScore(c, '🪙 ' + c.toLocaleString());
    bestT -= dt; if (bestT <= 0) { bestT = 3; const b = +localStorage.getItem('voxelrush_best_stealablob') || 0; if (c > b) localStorage.setItem('voxelrush_best_stealablob', c); }
    window.__dbg = { x: +me.pos.x.toFixed(1), y: +me.pos.y.toFixed(1), z: +me.pos.z.toFixed(1), coins: c, owned: [...sab.blobs.values()].filter(b => b.owner === game.myId && b.state === 'owned').length, walking: [...sab.blobs.values()].filter(b => b.state === 'walking').length, base: sab.myBase(), bots: bots.length, players: players.size };
  },
});

function tickWorld(dt, t, live) {
  if (!sab) return;
  try { sab.tick(dt, t); } catch (e) { console.warn('stealablob tick error:', e); }
  meChar.position.copy(me.pos); meChar.rotation.y = me.facing;
  animatePlayer(meBody, live ? me.anim : 'idle', t, dt);
  for (const q of players.values()) {
    if (q.bot) { const b = q.bot; q.char.position.copy(b.B.pos); q.char.rotation.y = b.B.facing; if (b.slapT > 0) b.slapT -= dt; animatePlayer(q.body, b.slapT > 0 ? 'slap' : b.B.anim, t, dt); continue; }
    const k = Math.min(1, dt * 10), P = q.char.position;
    P.x += (q.tx - P.x) * k; P.y += (q.ty - P.y) * k; P.z += (q.tz - P.z) * k;
    q.char.rotation.y += Math.atan2(Math.sin(q.th - q.char.rotation.y), Math.cos(q.th - q.char.rotation.y)) * k;
    animatePlayer(q.body, q.anim, t, dt);
  }
  if (net) {
    stateT -= dt; if (stateT <= 0) { stateT = 0.1; net.state({ x: +me.pos.x.toFixed(2), y: +me.pos.y.toFixed(2), z: +me.pos.z.toFixed(2), h: +me.facing.toFixed(2), a: me.anim }); }
    if ((beltT -= dt) <= 0 && net.isHost()) { beltT = 2; if ([...net.players.keys()].some(k => k !== net.id)) net.event({ belt: sab.beltSnapshot() }); } else if (beltT <= 0) beltT = 2; // keep every belt in step with the host's
    if (ownT > 0 && (ownT -= dt) <= 0) net.event({ own: sab.ownedList() }); // after my save is restored: tell the room exactly which blobs I own
  }
}
