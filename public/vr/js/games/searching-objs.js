// Searching — gameplay objects: crates, pads, doors, lifts, beacons, drive cells, clue projectors, crew NPCs, terminals, jump pads, hazards, drones, turrets, exit gate.
import { T, glowTex, mats, rbox, surfTex } from './searching-gfx.js?v=1';
import { box } from './searching-world.js?v=1';
import { buildCrew, buildEcho, animChar } from './searching-hero.js?v=1';

const sm = (c, r = 0.6, m = 0, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o });
const em = (c, e, i = 1.8, o = {}) => new T.MeshStandardMaterial({ color: c, emissive: e, emissiveIntensity: i, roughness: 0.35, ...o });
const glow = (c, s, op = 0.6) => { const g = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: c, transparent: true, opacity: op, depthWrite: false, blending: T.AdditiveBlending })); g.scale.setScalar(s); return g; };
const mesh = (g, m, p, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; p && p.add(o); return o; };
const fin = (v, d = 0) => Number.isFinite(v) ? v : d;

export function makeObjs(G, def, W, ev, flags) {
  const root = new T.Group(); G.scene.add(root); const M = mats();
  const metal = W.mats.metal, trim = W.mats.trim;
  const O = { root, crates: [], pads: [], doors: [], lifts: [], beacons: [], cells: [], clues: [], npcs: [], terms: [], jumps: [], hazards: [], drones: [], turrets: [], orbs: [], triggers: [], exit: null, dyn: [], flags };
  // ---------- condition language: "pad:a & term:t1 & cells & recruit:mira & flag:x & !flag:y"
  O.cond = (s) => { if (!s) return true; return s.split('&').every(p => { p = p.trim(); let neg = false; if (p[0] === '!') { neg = true; p = p.slice(1); } const [k, v] = p.split(':'); let r = false;
    if (k === 'pad') r = !!O.pads.find(q => q.id === v && q.on); else if (k === 'term') r = !!O.terms.find(q => q.id === v && q.done); else if (k === 'cells') r = O.cells.every(c => c.got); else if (k === 'recruit') r = !!flags['recruit_' + v];
    else if (k === 'flag') r = !!flags[v]; else if (k === 'drones') r = O.drones.filter(d => !v || d.grp === v).every(d => d.down); else if (k === 'clue') r = !!O.clues.find(c => c.id === v && c.got); else r = !!flags[p];
    return neg ? !r : r; }); };
  // ---------- crates
  const crateTex = (() => { const s = surfTex('metal'); return s; })();
  const crateM = new T.MeshStandardMaterial({ map: crateTex.map, normalMap: crateTex.normal, color: 0xd8a24a, roughness: 0.5, metalness: 0.4 });
  const heavyM = new T.MeshStandardMaterial({ map: crateTex.map, normalMap: crateTex.normal, color: 0x6a7a8a, roughness: 0.4, metalness: 0.7 });
  (def.crates || []).forEach((o, i) => { const s = o.heavy ? 1.3 : 0.9; const g = new T.Group(); g.position.set(o.x, o.y, o.z); root.add(g);
    mesh(rbox(s, s, s, 0.08, 1), o.heavy ? heavyM : crateM, g, 0, s / 2, 0); for (const y of [0.1, s - 0.1]) mesh(new T.BoxGeometry(s + 0.04, 0.1, s + 0.04), trim, g, 0, y, 0);
    const lt = mesh(new T.BoxGeometry(s * 0.5, s * 0.12, 0.04), em(0xbff4ff, o.heavy ? 0xffa040 : 0x3ab8ff, 1.6), g, 0, s * 0.62, s / 2 + 0.01); lt.castShadow = false;
    const c = { i, g, s, heavy: !!o.heavy, p: g.position, v: new T.Vector3(), home: new T.Vector3(o.x, o.y, o.z), held: false, b: box(o.x, o.y, o.z, s, s, s, 'metal') }; c.b.crate = c; O.crates.push(c); O.dyn.push(c.b); });
  // ---------- pressure pads
  (def.pads || []).forEach(o => { const g = new T.Group(); g.position.set(o.x, o.y, o.z); root.add(g);
    mesh(new T.CylinderGeometry(0.95, 1.05, 0.16, 28), metal, g, 0, 0.08, 0); const top = mesh(new T.CylinderGeometry(0.78, 0.78, 0.12, 28), em(0x203040, 0x3ab8ff, 0.3), g, 0, 0.2, 0);
    const ring = mesh(new T.TorusGeometry(0.88, 0.04, 6, 32), em(0xbff4ff, 0x3ab8ff, 0.6), g, 0, 0.18, 0); ring.rotation.x = Math.PI / 2; ring.castShadow = false;
    O.pads.push({ id: o.id, g, top, ring, x: o.x, y: o.y, z: o.z, on: false, k: 0, heavy: !!o.heavy, sticky: !!o.sticky }); });
  // ---------- doors (slide down when open). y = bottom
  (def.doors || []).forEach(o => { const g = new T.Group(); g.position.set(o.x, o.y, o.z); root.add(g); const w = o.w, h = o.h, d = o.d ?? 0.6;
    const p = mesh(rbox(w, h, d, 0.08, 2), metal, g, 0, h / 2, 0); const s = mesh(new T.BoxGeometry(Math.max(0.1, w * 0.9), 0.14, Math.max(0.1, d * 0.9) + 0.06), em(0xffd0a0, 0xff7a1a, 1.5), g, 0, h * 0.7, 0); s.castShadow = false;
    const frameM = trim; if (o.frame !== false) { const fw = w > d; mesh(new T.BoxGeometry(fw ? 0.4 : d + 0.3, h + 0.4, fw ? d + 0.3 : 0.4), frameM, root, o.x + (fw ? -w / 2 - 0.2 : 0), o.y + h / 2 + 0.2, o.z + (fw ? 0 : -d / 2 - 0.2)); mesh(new T.BoxGeometry(fw ? 0.4 : d + 0.3, h + 0.4, fw ? d + 0.3 : 0.4), frameM, root, o.x + (fw ? w / 2 + 0.2 : 0), o.y + h / 2 + 0.2, o.z + (fw ? 0 : d / 2 + 0.2)); }
    const dr = { g, strip: s, h, k: 0, open: false, cond: o.cond, b: box(o.x, o.y, o.z, w, h, d, 'metal'), y: o.y }; O.doors.push(dr); O.dyn.push(dr.b); });
  // ---------- lifts / moving platforms: path [[x,y,z],...]; cond optional; mode 'loop' | 'goto' (go to end while cond, else back)
  (def.lifts || []).forEach(o => { const g = new T.Group(); root.add(g); const w = o.w ?? 3, d = o.d ?? 3, h = 0.5;
    mesh(rbox(w, h, d, 0.1, 2), metal, g, 0, -h / 2, 0); const e = mesh(new T.BoxGeometry(w + 0.06, 0.08, d + 0.06), em(0xbff4ff, 0x3ab8ff, 1.2), g, 0, -h + 0.06, 0); e.castShadow = false;
    const jet = glow(0x7fd8ff, Math.max(w, d) * 0.9, 0.35); jet.position.y = -h - 0.3; g.add(jet);
    const pts = o.path.map(p => new T.Vector3(...p)); g.position.copy(pts[0]);
    const L = { g, pts, w, d, h, t: 0, seg: 0, dir: 1, speed: o.speed ?? 2.2, cond: o.cond, mode: o.mode || (o.cond ? 'goto' : 'loop'), wait: 0, dv: new T.Vector3(), b: box(pts[0].x, pts[0].y - h, pts[0].z, w, h, d, 'metal') }; L.b.lift = L; O.lifts.push(L); O.dyn.push(L.b); });
  // ---------- beacons (checkpoints)
  (def.beacons || []).forEach((o, i) => { const g = new T.Group(); g.position.set(o.x, o.y, o.z); root.add(g);
    mesh(new T.CylinderGeometry(0.5, 0.7, 0.4, 8), metal, g, 0, 0.2, 0); mesh(new T.CylinderGeometry(0.12, 0.16, 2.2, 8), trim, g, 0, 1.4, 0);
    const lamp = mesh(new T.OctahedronGeometry(0.32, 0), em(0x404850, 0x000000, 0), g, 0, 2.7, 0); const sp = glow(0x7fd8ff, 2.6, 0); sp.position.y = 2.7; g.add(sp);
    const lt = new T.PointLight(0x7fd8ff, 0, 10, 2); lt.position.y = 2.7; g.add(lt);
    O.beacons.push({ i, g, lamp, sp, lt, x: o.x, y: o.y, z: o.z, yaw: o.yaw || 0, lit: false }); });
  // ---------- drive cells (collectible energy cells; needed to power the jump drive)
  const cellM = em(0xfff0c0, 0xffa020, 2.4);
  (def.cells || []).forEach((o, i) => { const g = new T.Group(); g.position.set(o.x, o.y + 1, o.z); root.add(g);
    mesh(new T.CylinderGeometry(0.22, 0.22, 0.6, 12), cellM, g); for (const y of [-0.34, 0.34]) mesh(new T.CylinderGeometry(0.26, 0.26, 0.08, 12), M.brass, g, 0, y, 0);
    const sp = glow(0xffb040, 2, 0.6); g.add(sp); O.cells.push({ i, g, x: o.x, y: o.y, z: o.z, got: false, hidden: !!o.hidden }); });
  // ---------- clue projectors (holo memories of Vale Prime)
  (def.clues || []).forEach(o => { const g = new T.Group(); g.position.set(o.x, o.y, o.z); root.add(g);
    mesh(new T.CylinderGeometry(0.45, 0.55, 0.5, 6), metal, g, 0, 0.25, 0); const lens = mesh(new T.CylinderGeometry(0.25, 0.3, 0.1, 12), em(0xe6d4ff, 0xa05cff, 1.8), g, 0, 0.55, 0); lens.castShadow = false;
    const holo = new T.Mesh(new T.ConeGeometry(0.7, 1.6, 20, 1, true), new T.MeshBasicMaterial({ color: 0xb98cff, transparent: true, opacity: 0.18, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending })); holo.position.y = 1.4; holo.rotation.x = Math.PI; g.add(holo);
    const ico = mesh(new T.IcosahedronGeometry(0.28, 0), em(0xe6d4ff, 0xa05cff, 2.2, { wireframe: true }), g, 0, 1.6, 0); ico.castShadow = false;
    O.clues.push({ id: o.id, g, holo, ico, x: o.x, y: o.y, z: o.z, got: false, card: o.card }); });
  // ---------- crew NPCs + echoes
  (def.npcs || []).forEach(o => { const H = o.echo ? buildEcho(o.kid) : buildCrew(o.id); if (o.solid && H.mat) { H.mat.transparent = false; H.mat.opacity = 1; H.mat.depthWrite = true; if (H.mat.emissiveIntensity !== undefined) H.mat.emissiveIntensity *= 0.3; } H.root.position.set(o.x, o.y, o.z); H.root.rotation.y = o.yaw || 0; root.add(H.root);
    const n = { id: o.id, H, x: o.x, y: o.y, z: o.z, yaw: o.yaw || 0, talk: o.talk, recruit: o.recruit, cond: o.cond, done: false, pose: o.pose || null, name: o.name, echo: !!o.echo, hideIf: o.hideIf, r: o.r ?? 2.2 };
    O.npcs.push(n); });
  // ---------- terminals (Nova can hack them)
  (def.terms || []).forEach(o => { const g = new T.Group(); g.position.set(o.x, o.y, o.z); g.rotation.y = o.yaw || 0; root.add(g);
    mesh(rbox(0.9, 1.3, 0.5, 0.08, 1), metal, g, 0, 0.65, 0); const scr = mesh(new T.PlaneGeometry(0.7, 0.5), em(0x101820, 0xff4a6a, 1.2), g, 0, 1.05, 0.26); scr.rotation.x = -0.3; scr.castShadow = false;
    O.terms.push({ id: o.id, g, scr, x: o.x, y: o.y, z: o.z, done: false, need: o.need ?? 'hack' }); });
  // ---------- jump pads
  (def.jumps || []).forEach(o => { const g = new T.Group(); g.position.set(o.x, o.y, o.z); root.add(g);
    mesh(new T.CylinderGeometry(1.0, 1.15, 0.25, 24), metal, g, 0, 0.12, 0); const c = mesh(new T.CylinderGeometry(0.8, 0.8, 0.1, 24), em(0xfff0c0, 0x3affb0, 1.4), g, 0, 0.28, 0); c.castShadow = false;
    const ar = glow(0x3affb0, 2.2, 0.5); ar.position.y = 0.8; g.add(ar); O.jumps.push({ g, c, ar, x: o.x, y: o.y, z: o.z, v: o.v ?? 15, fwd: o.fwd ? new T.Vector3(...o.fwd) : null, cond: o.cond }); });
  // ---------- hazards: { x0,x1,z0,z1,y, kind:'zap'|'lava', period, on }
  (def.hazards || []).forEach(o => { const w = o.x1 - o.x0, d = o.z1 - o.z0; const m = o.kind === 'lava' ? em(0xff8a3a, 0xff4a10, 1.6) : new T.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.6, blending: T.AdditiveBlending, depthWrite: false });
    const g = new T.Mesh(new T.PlaneGeometry(w, d, 8, 8), m); g.rotation.x = -Math.PI / 2; g.position.set((o.x0 + o.x1) / 2, o.y + 0.05, (o.z0 + o.z1) / 2); root.add(g);
    O.hazards.push({ ...o, mesh: g, on: true, period: o.period || 0, phase: o.phase || 0 }); });
  // ---------- story triggers (walk into → event)
  (def.triggers || []).forEach(o => O.triggers.push({ ...o, done: false }));
  // ---------- drones (Prime's scout drones — zap to power them down)
  const droneM = sm(0x4a3a6a, 0.3, 0.8), droneM2 = sm(0x2a2038, 0.4, 0.6);
  (def.drones || []).forEach((o, i) => { const g = new T.Group(); g.position.set(o.x, o.y + 1.6, o.z); root.add(g);
    const body = mesh(new T.SphereGeometry(0.5, 20, 14), droneM, g); mesh(new T.TorusGeometry(0.56, 0.08, 8, 24), droneM2, g).rotation.x = Math.PI / 2;
    const eyeM = em(0xffe0f0, 0xff3a7a, 2.4); const eye = mesh(new T.SphereGeometry(0.17, 12, 10), eyeM, g, 0, 0, 0.45); eye.castShadow = false;
    const fins = []; for (let k = 0; k < 3; k++) { const f = mesh(new T.BoxGeometry(0.08, 0.5, 0.34), droneM2, g); const a = k / 3 * Math.PI * 2; f.position.set(Math.cos(a) * 0.55, -0.1, Math.sin(a) * 0.55); f.rotation.y = -a; fins.push(f); }
    const jet = glow(0xff6aa8, 1.2, 0.55); jet.position.y = -0.6; g.add(jet);
    const zz = glow(0xbff4ff, 0.01, 0); zz.position.y = 0.9; g.add(zz);
    O.drones.push({ i, g, body, eye, eyeM, jet, zz, home: new T.Vector3(o.x, o.y + 1.6, o.z), p: g.position, v: new T.Vector3(), st: 'patrol', t: Math.random() * 6, hp: o.hp ?? 2, hp0: o.hp ?? 2, down: false, stun: 0, cd: 1 + Math.random(), r: o.r ?? 5, grp: o.grp, aggro: o.aggro ?? 11, speed: o.speed ?? 2.6 }); });
  // ---------- turrets (shoot slow glowing orbs; zap to switch off for a while)
  (def.turrets || []).forEach(o => { const g = new T.Group(); g.position.set(o.x, o.y, o.z); root.add(g);
    mesh(new T.CylinderGeometry(0.6, 0.8, 0.8, 10), droneM2, g, 0, 0.4, 0); const head = new T.Group(); head.position.y = 1.1; g.add(head);
    mesh(new T.SphereGeometry(0.5, 16, 12), droneM, head); const eyeM = em(0xffe0f0, 0xff3a7a, 2.4); mesh(new T.CylinderGeometry(0.14, 0.18, 0.6, 10), droneM2, head, 0, 0, 0.5).rotation.x = Math.PI / 2; const eye = mesh(new T.SphereGeometry(0.13, 10, 8), eyeM, head, 0, 0, 0.82);
    O.turrets.push({ g, head, eye, eyeM, x: o.x, y: o.y + 1.1, z: o.z, cd: 1.5 + Math.random(), rate: o.rate ?? 2.6, range: o.range ?? 16, off: 0, hp: o.hp ?? 2, down: false, grp: o.grp }); });
  const orbM = new T.MeshBasicMaterial({ color: 0xffb0d8 }); const orbG = new T.SphereGeometry(0.22, 12, 8);
  // ---------- exit gate (jump-drive ring)
  if (def.exit) { const o = def.exit, g = new T.Group(); g.position.set(o.x, o.y, o.z); g.rotation.y = o.yaw || 0; root.add(g);
    const ring = mesh(new T.TorusGeometry(2.1, 0.28, 12, 48), M.brass, g, 0, 2.4, 0); const inner = mesh(new T.TorusGeometry(1.8, 0.08, 8, 48), em(0xbff4ff, 0x3ab8ff, 0.3), g, 0, 2.4, 0); inner.castShadow = false;
    for (const s of [-1, 1]) mesh(new T.BoxGeometry(0.5, 2.6, 0.7), metal, g, s * 2.1, 0.9, 0);
    const disc = new T.Mesh(new T.CircleGeometry(1.8, 48), new T.MeshBasicMaterial({ color: 0x7fd8ff, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending })); disc.position.y = 2.4; g.add(disc);
    const lt = new T.PointLight(0x7fd8ff, 0, 14, 2); lt.position.y = 2.4; g.add(lt);
    O.exit = { g, ring, inner, disc, lt, x: o.x, y: o.y, z: o.z, cond: o.cond ?? 'cells', on: false, k: 0 }; }

  // ---------------- per-frame ----------------
  O.update = (dt, t, P) => {
    O.cullT = (O.cullT || 0) - dt; if (O.cullT <= 0) { O.cullT = 0.3; const R2 = (G.Q.shadow ? 70 : 48) ** 2; for (const g of root.children) { if (g === O.exit?.g) continue; const dx = g.position.x - P.p.x, dz = g.position.z - P.p.z, dy = g.position.y - P.p.y; g.visible = dx * dx + dz * dz + dy * dy * 0.3 < R2; } } // distance cull (keeps phone draw calls down)
    const pp = P.p;
    // crates physics (simple gravity onto static solids/tops)
    for (const c of O.crates) {
      if (c.held) { c.b.solid = false; continue; } c.b.solid = true;
      c.v.y -= 22 * dt; c.v.x *= Math.exp(-dt * 6); c.v.z *= Math.exp(-dt * 6);
      const ny = c.p.y + c.v.y * dt; const gy = P.groundAt(c.p.x, c.p.z, c.p.y + 0.3, c.s * 0.45, c.b);
      if (ny <= gy) { c.p.y = gy; c.v.y = 0; } else c.p.y = ny;
      c.p.x += c.v.x * dt; c.p.z += c.v.z * dt;
      if (c.p.y < (def.killY ?? -14)) { c.p.copy(c.home); c.v.set(0, 0, 0); ev('crateReset', c); }
      setB(c.b, c.p.x, c.p.y, c.p.z, c.s, c.s, c.s);
    }
    // pads
    for (const p of O.pads) {
      let on = Math.hypot(pp.x - p.x, pp.z - p.z) < 1.0 && Math.abs(pp.y - p.y - 0.25) < 0.6 && !p.heavy;
      for (const c of O.crates) if (!c.held && (!p.heavy || c.heavy) && Math.hypot(c.p.x - p.x, c.p.z - p.z) < 1.05 && Math.abs(c.p.y - p.y - 0.25) < 0.6) on = true;
      if (p.sticky && p.on) on = true;
      if (on !== p.on) { p.on = on; ev(on ? 'padOn' : 'padOff', p); }
      p.k += ((on ? 1 : 0) - p.k) * Math.min(1, dt * 10); p.top.position.y = 0.2 - p.k * 0.07; p.top.material.emissiveIntensity = 0.3 + p.k * 1.8; p.ring.material.emissiveIntensity = 0.6 + p.k * 2;
    }
    // doors
    for (const d of O.doors) { const open = O.cond(d.cond); if (open !== d.open) { d.open = open; ev('door', d); } d.k += ((open ? 1 : 0) - d.k) * Math.min(1, dt * 2.2); d.g.position.y = d.y - d.h * 0.98 * d.k; d.b.y1 = d.y + d.h - d.h * 0.98 * d.k; d.b.solid = d.k < 0.85; d.strip.material.emissive.setHex(open ? 0x3affb0 : 0xff7a1a); }
    // lifts
    for (const L of O.lifts) { const prev = L.g.position.clone(); const on = O.cond(L.cond);
      if (L.mode === 'loop') { if (L.wait > 0) L.wait -= dt; else { const a = L.pts[L.seg], b = L.pts[(L.seg + 1) % L.pts.length]; const len = Math.max(0.01, a.distanceTo(b)); L.t += dt * L.speed / len; L.g.position.lerpVectors(a, b, Math.min(1, L.t)); if (L.t >= 1) { L.t = 0; L.seg = (L.seg + 1) % L.pts.length; L.wait = 1.0; } } }
      else { const a = L.pts[0], b = L.pts[L.pts.length - 1], len = Math.max(0.01, a.distanceTo(b)); L.t = Math.max(0, Math.min(1, L.t + (on ? 1 : -1) * dt * L.speed / len)); L.g.position.lerpVectors(a, b, L.t); }
      L.dv.subVectors(L.g.position, prev); setB(L.b, L.g.position.x, L.g.position.y - L.h, L.g.position.z, L.w, L.h, L.d); }
    // beacons / cells / clues visuals
    for (const b of O.beacons) { b.lamp.rotation.y += dt * (b.lit ? 2 : 0.3); if (b.lit) b.lamp.position.y = 2.7 + Math.sin(t * 2 + b.i) * 0.08; }
    for (const c of O.cells) { if (c.got) continue; c.g.rotation.y += dt * 1.6; c.g.position.y = c.y + 1 + Math.sin(t * 2.2 + c.i) * 0.18; }
    for (const c of O.clues) { c.ico.rotation.y += dt * 1.2; c.ico.rotation.x += dt * 0.7; c.holo.material.opacity = c.got ? 0.06 : 0.14 + Math.sin(t * 3) * 0.05; }
    for (const j of O.jumps) { const on = O.cond(j.cond); j.c.material.emissiveIntensity = on ? 1.2 + Math.sin(t * 6) * 0.5 : 0.1; j.ar.material.opacity = on ? 0.35 + Math.sin(t * 6) * 0.2 : 0; j.on = on; }
    for (const tm of O.terms) tm.scr.material.emissive.setHex(tm.done ? 0x3affb0 : 0xff4a6a);
    for (const h of O.hazards) { if (h.period) { const ph = ((t + h.phase) % h.period) / h.period; h.on = ph < 0.55; } h.mesh.visible = h.on; if (h.kind === 'zap' && h.on) h.mesh.material.opacity = 0.35 + Math.random() * 0.35; }
    // NPCs idle
    for (const n of O.npcs) { const vis = !(n.hideIf && O.cond(n.hideIf)) && (!n.cond || O.cond(n.cond)); n.H.root.visible = vis; if (!vis) continue;
      const dx = pp.x - n.x, dz = pp.z - n.z, d = Math.hypot(dx, dz); if (d < 6 && !n.echo) { const yaw = Math.atan2(dx, dz); let dd = yaw - n.H.root.rotation.y; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); n.H.root.rotation.y += dd * Math.min(1, dt * 4); }
      animChar(n.H, { speed: 0, grounded: true, vy: 0, pose: n.talking ? 'wave' : n.pose, aim: 0, t: t + n.x, yaw: n.H.root.rotation.y }, dt);
      if (n.echo) { n.H.mat.opacity = 0.45 + Math.sin(t * 2 + n.x) * 0.12; n.H.root.position.y = n.y + Math.sin(t * 1.3) * 0.05; } }
    // exit
    if (O.exit) { const e = O.exit, on = O.cond(e.cond); if (on && !e.on) ev('exitOn', e); e.on = on; e.k += ((on ? 1 : 0) - e.k) * Math.min(1, dt * 1.5);
      e.disc.material.opacity = e.k * (0.55 + Math.sin(t * 4) * 0.12); e.inner.material.emissiveIntensity = 0.3 + e.k * 2.5; e.lt.intensity = e.k * 6; e.ring.rotation.z += dt * e.k * 0.6; e.disc.rotation.z -= dt * 2; }
    // drones
    let danger = 0;
    for (const d of O.drones) { droneStep(d, dt, t, P); if (!d.down && d.st !== 'stun' && d.p.distanceTo(pp) < d.aggro) danger = 1; }
    for (const tu of O.turrets) { if (tu.down) { tu.eyeM.emissiveIntensity = 0.1; continue; } if (tu.off > 0) { tu.off -= dt; tu.eyeM.emissiveIntensity = 0.2; tu.head.rotation.x = 0.5; continue; } tu.eyeM.emissiveIntensity = 2.4; tu.head.rotation.x = 0;
      const dx = pp.x - tu.x, dz = pp.z - tu.z, dy = pp.y + 0.9 - tu.y, d = Math.hypot(dx, dz); const yaw = Math.atan2(dx, dz); tu.head.rotation.y = yaw;
      if (d < tu.range && Math.abs(dy) < 8) { danger = 1; tu.cd -= dt; if (tu.cd < 0.4) tu.eyeM.emissiveIntensity = 2.4 + Math.sin(t * 40) * 2; if (tu.cd <= 0) { tu.cd = tu.rate; const m = new T.Mesh(orbG, orbM); m.position.set(tu.x + Math.sin(yaw) * 0.9, tu.y, tu.z + Math.cos(yaw) * 0.9); const sp = glow(0xff6aa8, 1.4, 0.8); m.add(sp); root.add(m);
          const v = new T.Vector3(dx, dy, dz).normalize().multiplyScalar(7.5); O.orbs.push({ m, v, life: 4 }); ev('shoot', tu); } } else tu.cd = Math.max(tu.cd, 0.8); }
    for (let i = O.orbs.length - 1; i >= 0; i--) { const o = O.orbs[i]; o.m.position.addScaledVector(o.v, dt); o.life -= dt; const hp = o.m.position;
      const hit = Math.hypot(hp.x - pp.x, hp.z - pp.z) < 0.6 && hp.y > pp.y - 0.1 && hp.y < pp.y + 1.9;
      if (hit) P.hurt('orb', o.v); if (hit || o.life <= 0 || P.solidAt(hp)) { root.remove(o.m); O.orbs.splice(i, 1); } }
    O.danger = danger;
  };
  function droneStep(d, dt, t, P) {
    d.t += dt; const pp = P.p;
    if (d.down) { d.v.y -= 9 * dt; d.p.addScaledVector(d.v, dt); const gy = P.groundAt(d.p.x, d.p.z, d.p.y + 0.5, 0.4) + 0.45; if (d.p.y < gy) { d.p.y = gy; d.v.set(0, 0, 0); } d.g.rotation.z = 0.9; d.eyeM.emissiveIntensity = 0.1; d.jet.material.opacity = 0; d.zz.material.opacity = 0.6 + Math.sin(t * 3) * 0.2; d.zz.scale.setScalar(0.6 + Math.sin(t * 2) * 0.1); d.zz.position.y = 0.9 + (t % 2) * 0.3; return; }
    if (d.stun > 0) { d.stun -= dt; d.st = 'stun'; d.g.rotation.z = Math.sin(t * 14) * 0.4; d.eyeM.emissiveIntensity = 0.3 + Math.random(); d.p.y += (d.home.y - 0.8 - d.p.y) * Math.min(1, dt * 2); if (d.stun <= 0) d.st = 'patrol'; return; }
    d.g.rotation.z *= Math.exp(-dt * 5); d.eyeM.emissiveIntensity = d.st === 'wind' ? 2.4 + Math.sin(t * 40) * 2 : 2.4;
    const dx = pp.x - d.p.x, dz = pp.z - d.p.z, dist = Math.hypot(dx, dz), seen = dist < d.aggro && Math.abs(pp.y - d.home.y) < 6;
    const tgt = new T.Vector3();
    if (d.st === 'charge') { d.ct -= dt; d.p.addScaledVector(d.v, dt); if (d.ct <= 0) { d.st = 'recover'; d.rt = 1.2; d.v.multiplyScalar(0.2); } }
    else if (d.st === 'recover') { d.rt -= dt; d.v.multiplyScalar(Math.exp(-dt * 3)); d.p.addScaledVector(d.v, dt); if (d.rt <= 0) d.st = 'patrol'; }
    else if (d.st === 'wind') { d.wt -= dt; d.g.position.x += Math.sin(t * 50) * 0.01; if (d.wt <= 0) { d.st = 'charge'; d.ct = 0.7; d.v.set(dx, (pp.y + 1 - d.p.y), dz).normalize().multiplyScalar(8); ev('droneCharge', d); } }
    else if (seen) { d.st = 'chase'; tgt.set(pp.x - dx / Math.max(dist, 0.1) * 3.2, pp.y + 1.4, pp.z - dz / Math.max(dist, 0.1) * 3.2); d.cd -= dt; if (d.cd <= 0 && dist < 6) { d.st = 'wind'; d.wt = 1.0; d.cd = 3.6; } }
    else { d.st = 'patrol'; tgt.set(d.home.x + Math.cos(d.t * 0.5) * d.r, d.home.y + Math.sin(d.t * 1.3) * 0.3, d.home.z + Math.sin(d.t * 0.5) * d.r); }
    if (d.st === 'chase' || d.st === 'patrol') { const k = 1 - Math.exp(-dt * (d.st === 'chase' ? 1.6 : 1)); const mv = tgt.sub(d.p).multiplyScalar(k); const ml = mv.length(), mx = d.speed * dt; if (ml > mx) mv.multiplyScalar(mx / ml); d.p.add(mv); }
    if (d.p.distanceTo(d.home) > 26) { d.p.lerp(d.home, Math.min(1, dt)); }
    const yaw = Math.atan2(dx, dz); let dd = yaw - d.g.rotation.y; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); if (d.st !== 'patrol') d.g.rotation.y += dd * Math.min(1, dt * 6); else d.g.rotation.y += dt * 0.6;
    d.jet.material.opacity = 0.45 + Math.sin(t * 30) * 0.15;
    if (d.st === 'charge' && Math.hypot(pp.x - d.p.x, pp.z - d.p.z) < 1.0 && Math.abs(pp.y + 1 - d.p.y) < 1.3) { P.hurt('drone', d.v); d.st = 'recover'; d.rt = 1.4; d.v.multiplyScalar(-0.3); }
    if (![d.p.x, d.p.y, d.p.z].every(Number.isFinite)) d.p.copy(d.home);
  }
  // a zap bolt hit: returns true if something got hit
  O.zapHit = (pos, rad = 0.9) => {
    for (const d of O.drones) { if (d.down) continue; if (d.p.distanceTo(pos) < rad + 0.5) { d.hp--; if (d.hp <= 0) { d.down = true; d.v.set(0, 2, 0); ev('droneDown', d); } else { d.stun = 3.5; ev('droneStun', d); } return d; } }
    for (const tu of O.turrets) { if (tu.down) continue; const dp = Math.hypot(pos.x - tu.x, pos.z - tu.z); if (dp < rad + 0.6 && pos.y > tu.y - 1.6 && pos.y < tu.y + 1) { tu.hp--; if (tu.hp <= 0) { tu.down = true; ev('turretDown', tu); } else { tu.off = 6; ev('turretOff', tu); } return tu; } }
    return null;
  };
  O.reset = () => { // on respawn: un-held crates stay; orbs cleared
    for (const o of O.orbs) root.remove(o.m); O.orbs.length = 0;
    for (const d of O.drones) if (!d.down) { d.p.copy(d.home); d.st = 'patrol'; d.stun = 0; d.hp = d.hp0; }
  };
  O.dispose = () => { G.scene.remove(root); root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); };
  return O;
}
function setB(b, x, y, z, w, h, d) { b.x0 = x - w / 2; b.x1 = x + w / 2; b.y0 = y; b.y1 = y + h; b.z0 = z - d / 2; b.z1 = z + d / 2; }
