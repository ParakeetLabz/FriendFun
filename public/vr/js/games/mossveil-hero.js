// Mossveil — hero (VoxelRush blocky player + explorer outfit, PBR), blended animator with squash/stretch + secondary motion, and the moth guide Ilvi.
import { T, mats, fabricTex, glowTex } from './mossveil-gfx.js?v=1';
import { buildPlayer } from './mossveil-player.js?v=2';

export const HERO_SCALE = 0.36; // rig ~5.2 units → ~1.87 m
const SKIN = 0xf0c08a;
function stdM(c, r = 0.6, m = 0) { return new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m }); }
function mesh(geo, mat, x = 0, y = 0, z = 0, parent) { const o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; if (parent) parent.add(o); return o; }

export function buildHero() {
  const M = mats();
  const top = buildPlayer({ head: '#f0c08a', torso: '#7d6b3e', larm: '#7d6b3e', rarm: '#7d6b3e', lleg: '#4f3d2b', rleg: '#4f3d2b' }, 'smile');
  const L = top.userData.limbs;
  const shirt = M.fab(0x86744a, 0.92), pants = M.fab(0x54412d, 0.95), skin = stdM(SKIN, 0.55);
  // re-skin the rig with PBR fabrics / skin
  top.traverse(o => {
    if (!o.isMesh) return; o.castShadow = true;
    const m = o.material; if (!m) return;
    if (m.map && m.type === 'MeshBasicMaterial') { o.material = new T.MeshStandardMaterial({ map: m.map, transparent: true, roughness: 0.6, depthWrite: false }); o.castShadow = false; return; }
    const hex = m.color ? m.color.getHex() : 0; let nm = null;
    if (hex === new T.Color('#7d6b3e').getHex()) nm = shirt; else if (hex === new T.Color('#4f3d2b').getHex()) nm = pants; else if (hex === new T.Color('#f0c08a').getHex()) nm = skin;
    else { const c = m.color.clone(); if (c.r > 0.6 && c.g > 0.5) nm = skin; else nm = M.fab(c.getHex(), 0.9); }
    o.material = nm;
  });
  const leather = M.leather(0x6b4423), leather2 = M.leather(0x9a6b3c), hatM = M.fab(0xa98754, 0.85), dark = M.leather(0x3a2618), brass = M.brass;
  // hands + boots + cuffs
  for (const a of [L.larm, L.rarm]) { mesh(new T.RoundedBoxGeometry(1.02, 0.5, 1.02, 2, 0.15), skin, 0, -1.78, 0, a); mesh(new T.RoundedBoxGeometry(1.08, 0.22, 1.08, 2, 0.08), M.fab(0x6e5c34), 0, -1.45, 0, a); }
  for (const l of [L.lleg, L.rleg]) { const b = mesh(new T.RoundedBoxGeometry(1.08, 0.62, 1.16, 2, 0.16), dark, 0, -1.7, 0.04, l); mesh(new T.BoxGeometry(1.1, 0.1, 1.2), leather2, 0, 0.26, 0, b); }
  // hat (wide brim + crown + band)
  const hat = new T.Group(); hat.position.y = 1.18; L.head.add(hat);
  const brimG = new T.CylinderGeometry(1.18, 1.22, 0.09, 40); const bp = brimG.attributes.position; for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), z = bp.getZ(i), r = Math.hypot(x, z); if (r > 0.8) bp.setY(i, bp.getY(i) + (Math.abs(x) > 0.6 ? 0.08 : -0.05) * (r - 0.8) * 2); } brimG.computeVertexNormals();
  mesh(brimG, hatM, 0, 0, 0, hat);
  const crownG = new T.CylinderGeometry(0.58, 0.68, 0.62, 32); const cp = crownG.attributes.position; for (let i = 0; i < cp.count; i++) if (cp.getY(i) > 0.2 && Math.abs(cp.getX(i)) < 0.2) cp.setY(i, cp.getY(i) - 0.12); crownG.computeVertexNormals();
  mesh(crownG, hatM, 0, 0.33, 0, hat);
  mesh(new T.CylinderGeometry(0.69, 0.69, 0.14, 32, 1, true), dark, 0, 0.1, 0, hat);
  const feather = mesh(new T.ConeGeometry(0.07, 0.75, 6), stdM(0x2f8f6a, 0.6), 0.62, 0.4, -0.2, hat); feather.rotation.set(-0.5, 0, -0.45);
  // scarf
  const scarf = mesh(new T.TorusGeometry(0.72, 0.16, 8, 20), M.fab(0xc2502e, 0.8), 0, 1.02, 0, L.torso); scarf.rotation.x = Math.PI / 2; scarf.scale.set(1.25, 0.8, 1);
  const tail = mesh(new T.RoundedBoxGeometry(0.34, 0.6, 0.12, 2, 0.05), scarf.material, 0.45, 0.65, 0.55, L.torso); tail.rotation.z = 0.25;
  // belt + buckle
  mesh(new T.RoundedBoxGeometry(2.08, 0.26, 1.08, 2, 0.06), leather, 0, -0.88, 0, L.torso);
  mesh(new T.BoxGeometry(0.34, 0.3, 0.06), brass, 0, -0.88, 0.55, L.torso);
  // strap across chest (front + back)
  const strapF = mesh(new T.BoxGeometry(0.26, 2.7, 0.06), leather2, 0, 0, 0.53, L.torso); strapF.rotation.z = 0.72;
  const strapB = mesh(new T.BoxGeometry(0.26, 2.7, 0.06), leather2, 0, 0, -0.53, L.torso); strapB.rotation.z = -0.72;
  // satchel (swinging, left hip)
  const satP = new T.Group(); satP.position.set(-1.0, -0.55, 0.1); L.torso.add(satP);
  const sat = mesh(new T.RoundedBoxGeometry(0.42, 0.85, 1.0, 3, 0.12), leather2, -0.18, -0.55, 0, satP);
  mesh(new T.RoundedBoxGeometry(0.46, 0.4, 1.04, 2, 0.1), leather, -0.2, -0.28, 0, satP);
  mesh(new T.BoxGeometry(0.06, 0.14, 0.18), brass, -0.43, -0.42, 0, satP);
  // map tube on the back
  const tube = mesh(new T.CylinderGeometry(0.2, 0.2, 1.9, 14), leather, 0, 0.1, -0.68, L.torso); tube.rotation.z = 1.2;
  mesh(new T.CylinderGeometry(0.23, 0.23, 0.16, 14), brass, 0, 0.9, 0, tube); mesh(new T.CylinderGeometry(0.23, 0.23, 0.16, 14), brass, 0, -0.9, 0, tube);
  // lantern (swinging, right hip)
  const lanP = new T.Group(); lanP.position.set(1.08, -0.85, 0.25); L.torso.add(lanP);
  mesh(new T.TorusGeometry(0.16, 0.04, 6, 12), brass, 0, -0.1, 0, lanP);
  const lan = new T.Group(); lan.position.y = -0.62; lanP.add(lan);
  mesh(new T.CylinderGeometry(0.2, 0.36, 0.18, 8), brass, 0, 0.42, 0, lan);
  mesh(new T.CylinderGeometry(0.36, 0.38, 0.12, 8), brass, 0, -0.32, 0, lan);
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; mesh(new T.CylinderGeometry(0.035, 0.035, 0.7, 4), brass, Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3, lan); }
  const flameM = new T.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffa53a, emissiveIntensity: 2.2, roughness: 0.3, transparent: true, opacity: 0.92 });
  const flame = mesh(new T.SphereGeometry(0.18, 12, 10), flameM, 0, 0.02, 0, lan); flame.scale.y = 1.5; flame.castShadow = false;
  const glass = new T.Mesh(new T.CylinderGeometry(0.29, 0.29, 0.62, 12, 1, true), new T.MeshPhysicalMaterial({ color: 0xfff1d0, roughness: 0.08, transmission: 0, transparent: true, opacity: 0.25, emissive: 0xffb050, emissiveIntensity: 0.25, side: T.DoubleSide, depthWrite: false })); glass.position.y = 0.05; lan.add(glass);
  const lglow = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: 0xffb860, transparent: true, opacity: 0.55, depthWrite: false, blending: T.AdditiveBlending })); lglow.scale.setScalar(2.6); lan.add(lglow);
  const light = new T.PointLight(0xffb45a, 0, 16, 1.6); light.position.y = 0.1; lan.add(light);
  // blob shadow (soft contact shadow, always)
  const blobC = document.createElement('canvas'); blobC.width = blobC.height = 64; const bg = blobC.getContext('2d'); const gr = bg.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); bg.fillStyle = gr; bg.fillRect(0, 0, 64, 64);
  const blob = new T.Mesh(new T.PlaneGeometry(1.4, 1.4), new T.MeshBasicMaterial({ map: new T.CanvasTexture(blobC), transparent: true, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.renderOrder = 2;
  top.scale.setScalar(HERO_SCALE);
  const root = new T.Group(); root.add(top);
  const H = { root, rig: top, L, hat, satP, lanP, lan, flame, flameM, glow: lglow, light, blob, tail,
    a: { ph: 0, w: { idle: 1, walk: 0, run: 0, air: 0, climb: 0, push: 0, wave: 0 }, sq: 0, sqv: 0, sat: [0, 0, 0, 0], lan: [0, 0, 0, 0], yawV: 0, lastYaw: 0, look: 0, hatLag: 0, cph: 0 } };
  return H;
}
const lerp = (a, b, k) => a + (b - a) * k;
const PIV = 2.6;
// s: { speed, run (0..1), grounded, vy, climb (bool), climbV, push (bool), pose ('wave'|'cheer'|null), land (impulse), jump (impulse), ax, az (local accel), t }
export function animHero(H, s, dt) {
  if (!(dt > 0) || !Number.isFinite(dt)) dt = 1 / 60; for (const key of ['speed', 'vy', 'land', 'jump', 'ax', 'az', 't', 'yaw', 'climbV']) if (s[key] !== undefined && !Number.isFinite(s[key])) s[key] = 0;
  const A = H.a, L = H.L, w = A.w, k = 1 - Math.exp(-dt * 10);
  const sp = s.speed;
  const tgt = { idle: 0, walk: 0, run: 0, air: 0, climb: 0, push: 0, wave: 0 };
  if (s.climb) tgt.climb = 1; else if (!s.grounded) tgt.air = 1; else if (s.push) tgt.push = 1; else if (s.pose) tgt.wave = 1;
  else if (sp > 0.3) { const r = Math.min(1, Math.max(0, (sp - 3.2) / 3)); tgt.run = r; tgt.walk = 1 - r; } else tgt.idle = 1;
  for (const n in w) w[n] = lerp(w[n], tgt[n], k);
  // stride phase by distance (no foot sliding)
  A.ph += (s.grounded ? sp : 0) * dt / (w.run > 0.5 ? 2.6 : 1.9) * Math.PI * 2 + (s.push ? dt * 5 : 0);
  if (s.climb) A.cph += s.climbV * dt * 3.2;
  const P = A.ph, sn = Math.sin(P), cs = Math.cos(P), t = s.t;
  let la = 0, ra = 0, laz = 0.08, raz = -0.08, ll = 0, rl = 0, tilt = 0, roll = 0, bob = 0, hx = 0, hy = 0;
  const add = (wt, o) => { if (wt < 0.001) return; la += o.la * wt; ra += o.ra * wt; laz += (o.laz || 0) * wt; raz += (o.raz || 0) * wt; ll += o.ll * wt; rl += o.rl * wt; tilt += (o.tilt || 0) * wt; roll += (o.roll || 0) * wt; bob += (o.bob || 0) * wt; hx += (o.hx || 0) * wt; hy += (o.hy || 0) * wt; };
  add(w.idle, { la: Math.sin(t * 1.6) * 0.05, ra: -Math.sin(t * 1.6) * 0.05, laz: 0.05, raz: -0.05, ll: 0, rl: 0, tilt: 0.02, bob: Math.sin(t * 2.2) * 0.03, hy: Math.sin(t * 0.4) * 0.35 + Math.sin(t * 0.13) * 0.2, hx: Math.sin(t * 0.7) * 0.05 });
  add(w.walk, { la: sn * 0.75, ra: -sn * 0.75, laz: 0.1, raz: -0.1, ll: -sn * 0.8, rl: sn * 0.8, tilt: 0.06, bob: Math.abs(cs) * 0.14, roll: sn * 0.04 });
  add(w.run, { la: sn * 1.25 - 0.35, ra: -sn * 1.25 - 0.35, laz: 0.18, raz: -0.18, ll: -sn * 1.15 - 0.1, rl: sn * 1.15 - 0.1, tilt: 0.24, bob: Math.abs(cs) * 0.32, roll: sn * 0.06, hx: -0.12 });
  const up = s.vy > 0;
  add(w.air, up ? { la: -2.5, ra: -2.2, laz: 0.4, raz: -0.4, ll: -0.9, rl: 0.15, tilt: -0.05, hx: -0.15 } : { la: -1.9 + Math.sin(t * 12) * 0.25, ra: -1.9 - Math.sin(t * 12) * 0.25, laz: 0.9, raz: -0.9, ll: -0.25 + Math.sin(t * 9) * 0.3, rl: -0.25 - Math.sin(t * 9) * 0.3, tilt: 0.1, hx: 0.2 });
  const c2 = Math.sin(A.cph);
  add(w.climb, { la: -2.7 + c2 * 0.45, ra: -2.7 - c2 * 0.45, laz: 0.15, raz: -0.15, ll: -0.6 - c2 * 0.5, rl: -0.6 + c2 * 0.5, tilt: -0.05, hx: -0.35 });
  add(w.push, { la: -1.45 + sn * 0.08, ra: -1.45 - sn * 0.08, laz: 0.12, raz: -0.12, ll: -sn * 0.55 - 0.2, rl: sn * 0.55 - 0.2, tilt: 0.38, bob: Math.abs(cs) * 0.06 });
  if (s.pose === 'cheer') add(w.wave, { la: -2.9 + Math.sin(t * 10) * 0.2, ra: -2.9 - Math.sin(t * 10) * 0.2, laz: 0.3, raz: -0.3, ll: 0, rl: 0, bob: Math.abs(Math.sin(t * 10)) * 0.25 });
  else add(w.wave, { la: 0.05, ra: -2.8, laz: 0.05, raz: -0.3 + Math.sin(t * 11) * 0.45, ll: 0, rl: 0, hy: 0.2, hx: -0.1 });
  const kk = 1 - Math.exp(-dt * 22);
  L.larm.rotation.x = lerp(L.larm.rotation.x, la, kk); L.rarm.rotation.x = lerp(L.rarm.rotation.x, ra, kk);
  L.larm.rotation.z = lerp(L.larm.rotation.z, laz, kk); L.rarm.rotation.z = lerp(L.rarm.rotation.z, raz, kk);
  L.lleg.rotation.x = lerp(L.lleg.rotation.x, ll, kk); L.rleg.rotation.x = lerp(L.rleg.rotation.x, rl, kk);
  // turn lean from yaw velocity
  const yv = Math.atan2(Math.sin(s.yaw - A.lastYaw), Math.cos(s.yaw - A.lastYaw)) / Math.max(dt, 1e-3); A.lastYaw = s.yaw;
  A.yawV = lerp(A.yawV, Math.max(-6, Math.min(6, yv)), 1 - Math.exp(-dt * 6));
  roll += -A.yawV * 0.035 * Math.min(1, sp / 5);
  const b = L.body; b.rotation.x = lerp(b.rotation.x, tilt, kk); b.rotation.z = lerp(b.rotation.z, roll, kk);
  b.position.set(0, PIV - PIV * Math.cos(b.rotation.x) + bob, -PIV * Math.sin(b.rotation.x));
  L.head.rotation.y = lerp(L.head.rotation.y, hy, 1 - Math.exp(-dt * 4)); L.head.rotation.x = lerp(L.head.rotation.x, hx, kk);
  // squash & stretch (spring)
  if (s.land) { A.sqv -= Math.min(6, s.land) * 1.1; } if (s.jump) { A.sqv += 4.5; }
  A.sqv += (-A.sq * 220 - A.sqv * 16) * dt; A.sq += A.sqv * dt; A.sq = Math.max(-0.28, Math.min(0.25, A.sq));
  const sy = 1 + A.sq, sxz = 1 / Math.sqrt(Math.max(0.5, sy)); H.rig.scale.set(HERO_SCALE * sxz, HERO_SCALE * sy, HERO_SCALE * sxz);
  // breathing
  L.torso.scale.y = 1 + Math.sin(t * 2.4) * 0.012 * (w.idle + 0.3);
  // secondary: pendulums driven by local acceleration + gait bounce
  const pend = (p, gx, gz, kS, damp) => { p[1] += (-p[0] * kS - p[1] * damp - gx) * dt; p[0] += p[1] * dt; p[3] += (-p[2] * kS - p[3] * damp - gz) * dt; p[2] += p[3] * dt; p[0] = Math.max(-1, Math.min(1, p[0])); p[2] = Math.max(-1, Math.min(1, p[2])); };
  const bounce = (w.walk + w.run * 2) * Math.sin(P * 2) * 6;
  pend(A.sat, s.ax * 0.9 + bounce * 0.3, -s.az * 0.6, 60, 5); pend(A.lan, s.ax * 1.2 + bounce * 0.4, -s.az * 0.8, 45, 3.5);
  H.satP.rotation.set(A.sat[0] - b.rotation.x * 0.8, 0, A.sat[2] * 0.6 + 0.05);
  H.lanP.rotation.set(A.lan[0] - b.rotation.x - L.torso.rotation.x, 0, A.lan[2]);
  H.tail.rotation.z = 0.25 + Math.sin(t * 3) * 0.06 + A.sat[2] * 0.3; H.tail.rotation.x = -A.sat[0] * 0.4 - w.run * 0.5;
  A.hatLag = lerp(A.hatLag, -s.az * 0.012 - w.run * 0.06, 1 - Math.exp(-dt * 6)); H.hat.rotation.x = A.hatLag; H.hat.position.y = 1.18 + Math.max(0, -A.sq) * 0.6;
  // lantern flicker
  const fl = 0.85 + Math.sin(t * 13) * 0.06 + Math.sin(t * 29.7) * 0.05 + Math.sin(t * 5.3) * 0.04;
  H.flame.scale.set(1, 1.5 * fl, 1); H.flameM.emissiveIntensity = 2.2 * fl; H.glow.material.opacity = 0.5 * fl * (H.lit ? 1.4 : 1);
  if (H.lit) H.light.intensity = 26 * fl;
}

// ---------- Ilvi, the lantern moth ----------
function wingTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(20, 64, 4, 40, 64, 110); gr.addColorStop(0, 'rgba(255,248,210,1)'); gr.addColorStop(0.45, 'rgba(160,230,255,.85)'); gr.addColorStop(0.8, 'rgba(120,150,255,.55)'); gr.addColorStop(1, 'rgba(120,150,255,0)');
  g.fillStyle = gr; g.beginPath(); g.moveTo(4, 64); g.bezierCurveTo(30, -10, 128, 0, 120, 52); g.bezierCurveTo(124, 90, 60, 120, 4, 70); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(6, 66); g.quadraticCurveTo(50, 40 + i * 8, 110, 20 + i * 18); g.stroke(); }
  g.fillStyle = 'rgba(255,220,140,.95)'; g.beginPath(); g.arc(78, 48, 9, 0, 7); g.fill(); g.fillStyle = 'rgba(80,60,160,.8)'; g.beginPath(); g.arc(78, 48, 4, 0, 7); g.fill();
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
export function buildMoth() {
  const g = new T.Group(), wt = wingTex();
  const bodyM = new T.MeshStandardMaterial({ color: 0xfff2cf, emissive: 0xffd88a, emissiveIntensity: 1.2, roughness: 0.8 });
  const body = new T.Mesh(new T.CapsuleGeometry(0.06, 0.22, 4, 10), bodyM); body.rotation.x = Math.PI / 2; g.add(body);
  const head = new T.Mesh(new T.SphereGeometry(0.07, 10, 8), bodyM); head.position.z = 0.17; g.add(head);
  for (const s of [-1, 1]) { const an = new T.Mesh(new T.ConeGeometry(0.025, 0.2, 5), bodyM); an.position.set(s * 0.04, 0.08, 0.24); an.rotation.set(0.9, 0, s * -0.4); g.add(an); }
  const wm = new T.MeshStandardMaterial({ map: wt, transparent: true, side: T.DoubleSide, emissive: 0x9fd8ff, emissiveMap: wt, emissiveIntensity: 1.4, depthWrite: false, roughness: 0.5 });
  const wings = [];
  for (const s of [-1, 1]) for (const lo of [0, 1]) {
    const p = new T.Group(); p.position.set(0, 0.02, lo ? -0.06 : 0.04); g.add(p);
    const geo = new T.PlaneGeometry(lo ? 0.34 : 0.5, lo ? 0.3 : 0.42); geo.translate((lo ? 0.17 : 0.25), 0, 0); geo.rotateX(-Math.PI / 2);
    const m = new T.Mesh(geo, wm); m.scale.x = s; m.rotation.y = lo ? -0.35 * s : 0.2 * s; p.add(m); wings.push({ p, s, lo });
  }
  const glow = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: 0xbfe8ff, transparent: true, opacity: 0.8, depthWrite: false, blending: T.AdditiveBlending })); glow.scale.setScalar(1.6); g.add(glow);
  const light = null;
  const trail = []; // spark trail handled by world particles
  return { g, wings, glow, light, trail, pos: new T.Vector3(), vel: new T.Vector3(), t: 0 };
}
export function animMoth(m, dt, t, target) {
  // flutter around a target point with a gentle lissajous drift
  const off = new T.Vector3(Math.sin(t * 0.9) * 0.9 + Math.sin(t * 2.3) * 0.25, 0.4 + Math.sin(t * 1.7) * 0.35, Math.cos(t * 0.7) * 0.9);
  const want = target.clone().add(off);
  m.vel.addScaledVector(want.sub(m.pos), dt * 6).multiplyScalar(Math.exp(-dt * 3));
  m.pos.addScaledVector(m.vel, dt); m.g.position.copy(m.pos);
  if (m.vel.lengthSq() > 0.01) m.g.rotation.y = Math.atan2(m.vel.x, m.vel.z);
  const f = Math.sin(t * 22) * 0.9;
  for (const w of m.wings) w.p.rotation.z = w.s * (f * (w.lo ? 0.8 : 1) + 0.15);
  m.glow.material.opacity = 0.6 + Math.sin(t * 3) * 0.15;
}
