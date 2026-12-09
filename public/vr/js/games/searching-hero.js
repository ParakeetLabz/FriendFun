// Searching — characters: Dr. Orrin Vale (+ Rift Pistol), Tink the repair bot, crew, Vale Prime, flashback echoes. Blended animator (NaN-safe).
import { T, mats, glowTex } from './searching-gfx.js?v=1';
import { buildPlayer } from './searching-player.js?v=1';

export const SCALE = 0.36; // rig ~5.2 units → ~1.87 m
const fin = (v, d = 0) => Number.isFinite(v) ? v : d;
function stdM(c, r = 0.6, m = 0, o = {}) { return new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o }); }
function mesh(geo, mat, x = 0, y = 0, z = 0, parent) { const o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; if (parent) parent.add(o); return o; }
const RB = (w, h, d, r = 0.1) => new T.RoundedBoxGeometry(w, h, d, 2, Math.min(r, Math.min(w, h, d) / 2 - 0.01));
function glowSprite(color, s, op = 0.6) { const sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity: op, depthWrite: false, blending: T.AdditiveBlending })); sp.scale.setScalar(s); return sp; }

// re-skin the blocky rig with PBR fabrics
function reskin(top, map) {
  const M = mats();
  top.traverse(o => {
    if (!o.isMesh) return; o.castShadow = true; const m = o.material; if (!m) return;
    if (m.map && m.type === 'MeshBasicMaterial') { o.material = new T.MeshStandardMaterial({ map: m.map, transparent: true, roughness: 0.6, depthWrite: false }); o.castShadow = false; return; }
    const hex = '#' + m.color.getHexString(); const spec = map[hex];
    o.material = spec ? (spec.isMaterial ? spec : M.fab(spec, 0.9)) : M.fab(m.color.getHex(), 0.9);
  });
}
function blobShadow() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const b = new T.Mesh(new T.PlaneGeometry(1.4, 1.4), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false })); b.rotation.x = -Math.PI / 2; b.renderOrder = 2; return b;
}

// ---------- the Rift Pistol (original design: chunky brass frame, twin glass cores orange + violet, coil fins) ----------
export function buildPistol() {
  const g = new T.Group(); const M = mats();
  const body = stdM(0x2c3340, 0.35, 0.7), brass = M.brass;
  mesh(RB(0.42, 0.5, 1.5, 0.12), body, 0, 0, 0.55, g);
  mesh(RB(0.36, 0.8, 0.36, 0.1), stdM(0x5a3a22, 0.7), 0, -0.5, 0.05, g).rotation.x = 0.25;
  mesh(new T.CylinderGeometry(0.14, 0.18, 0.5, 14), brass, 0, 0.05, 1.45, g).rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) mesh(new T.TorusGeometry(0.22, 0.04, 6, 16), brass, 0, 0.05, 0.85 + i * 0.16, g);
  const coreA = new T.MeshStandardMaterial({ color: 0xffb070, emissive: 0xff7a1a, emissiveIntensity: 2.2, roughness: 0.2, transparent: true, opacity: 0.9 });
  const coreB = new T.MeshStandardMaterial({ color: 0xd2a8ff, emissive: 0x9a4cff, emissiveIntensity: 2.2, roughness: 0.2, transparent: true, opacity: 0.9 });
  const a = mesh(new T.CapsuleGeometry(0.1, 0.35, 4, 10), coreA, -0.2, 0.32, 0.4, g); a.rotation.x = Math.PI / 2;
  const b = mesh(new T.CapsuleGeometry(0.1, 0.35, 4, 10), coreB, 0.2, 0.32, 0.4, g); b.rotation.x = Math.PI / 2;
  const tip = glowSprite(0xffffff, 0.9, 0.0); tip.position.set(0, 0.05, 1.75); g.add(tip);
  g.userData = { coreA, coreB, tip };
  return g;
}

// ---------- generic crew/hero builder ----------
// spec: { colors, skin, face, extras(L, top) }
function makeChar(colors, face, map, extras, scale = SCALE) {
  const top = buildPlayer(colors, face); const L = top.userData.limbs;
  reskin(top, map); extras && extras(L, top);
  top.scale.setScalar(scale);
  const root = new T.Group(); root.add(top);
  return { root, rig: top, L, sc: scale, a: newAnim() };
}
const newAnim = () => ({ ph: 0, w: { idle: 1, walk: 0, run: 0, air: 0, wave: 0, aim: 0, cheer: 0, sad: 0 }, sq: 0, sqv: 0, yawV: 0, lastYaw: 0, cape: [0, 0] });

export function buildHero() {
  const M = mats();
  const C = { head: '#e0ac80', torso: '#6b4a2f', larm: '#6b4a2f', rarm: '#6b4a2f', lleg: '#3c4a52', rleg: '#3c4a52' };
  const skin = stdM(0xe0ac80, 0.55);
  const H = makeChar(C, 'smile', { '#e0ac80': skin, '#6b4a2f': M.leather(0x6b4a2f), '#3c4a52': M.fab(0x3c4a52, 0.95) }, (L) => {
    const dark = M.leather(0x2a1e16), scarfM = M.fab(0xe8742a, 0.8), brass = M.brass, fur = M.fab(0xd9c7a8, 1);
    for (const a of [L.larm, L.rarm]) { mesh(RB(1.04, 0.5, 1.04, 0.15), skin, 0, -1.78, 0, a); mesh(RB(1.1, 0.28, 1.1, 0.08), fur, 0, -1.42, 0, a); }
    for (const l of [L.lleg, L.rleg]) { mesh(RB(1.1, 0.66, 1.2, 0.16), dark, 0, -1.68, 0.05, l); mesh(RB(1.08, 0.5, 1.12, 0.1), M.fab(0x2e3a40), 0, -0.6, 0, l); }
    // fleece collar + scarf + tail
    const col = mesh(new T.TorusGeometry(0.78, 0.2, 8, 22), fur, 0, 0.98, 0, L.torso); col.rotation.x = Math.PI / 2; col.scale.set(1.25, 0.75, 1);
    const sc = mesh(new T.TorusGeometry(0.7, 0.15, 8, 20), scarfM, 0, 1.1, 0, L.torso); sc.rotation.x = Math.PI / 2; sc.scale.set(1.15, 0.8, 1);
    const tail = mesh(RB(0.36, 0.9, 0.12, 0.05), scarfM, -0.5, 0.45, -0.58, L.torso); tail.rotation.z = -0.2; L.scarf = tail;
    // jacket zipper + pockets + belt
    mesh(new T.BoxGeometry(0.06, 1.8, 0.04), brass, 0.12, 0, 0.52, L.torso);
    for (const s of [-1, 1]) mesh(RB(0.6, 0.45, 0.1, 0.04), M.leather(0x5a3c25), s * 0.55, -0.4, 0.53, L.torso);
    mesh(RB(2.08, 0.24, 1.08, 0.06), dark, 0, -0.9, 0, L.torso); mesh(new T.BoxGeometry(0.3, 0.26, 0.06), brass, 0, -0.9, 0.55, L.torso);
    // jump-drive pack on the back (glowing ring)
    const pk = mesh(RB(1.4, 1.5, 0.55, 0.15), stdM(0x39424f, 0.4, 0.6), 0, 0.05, -0.78, L.torso);
    const ring = mesh(new T.TorusGeometry(0.42, 0.07, 8, 24), new T.MeshStandardMaterial({ color: 0x9ee8ff, emissive: 0x3ab8ff, emissiveIntensity: 1.6 }), 0, 0.1, -0.3, pk); ring.castShadow = false; L.ring = ring;
    // hair (dark, swept) + goggles on forehead
    const hair = stdM(0x3a2a22, 0.8);
    mesh(new T.CylinderGeometry(0.66, 0.66, 0.34, 24), hair, 0, 1.12, -0.02, L.head);
    const fr = mesh(RB(1.1, 0.3, 0.5, 0.12), hair, 0.08, 1.1, 0.42, L.head); fr.rotation.z = -0.12;
    mesh(RB(0.3, 0.5, 0.9, 0.1), hair, -0.6, 0.85, -0.15, L.head); mesh(RB(0.3, 0.5, 0.9, 0.1), hair, 0.6, 0.85, -0.15, L.head);
    const gog = mesh(new T.TorusGeometry(0.66, 0.06, 6, 28), dark, 0, 0.98, 0, L.head); gog.rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) { const ln = mesh(new T.CylinderGeometry(0.2, 0.2, 0.14, 16), brass, s * 0.26, 1.0, 0.6, L.head); ln.rotation.x = Math.PI / 2; mesh(new T.CircleGeometry(0.15, 16), stdM(0x7fd0ff, 0.05, 0.2, { emissive: 0x204060 }), s * 0.26, 1.0, 0.68, L.head); }
  });
  const pistol = buildPistol(); pistol.scale.setScalar(1.2); pistol.position.set(0, -1.85, 0.35); pistol.rotation.x = -Math.PI / 2; H.L.rarm.add(pistol);
  H.pistol = pistol; H.blob = blobShadow(); H.kind = 'hero';
  const light = new T.PointLight(0xffa860, 0, 9, 1.8); light.position.set(0, 1.4, 0.6); H.root.add(light); H.light = light;
  return H;
}

export function buildPrime() {
  const M = mats();
  const C = { head: '#c8b6d8', torso: '#2a1f3d', larm: '#2a1f3d', rarm: '#2a1f3d', lleg: '#1b1528', rleg: '#1b1528' };
  const armor = stdM(0x2a1f3d, 0.3, 0.75), armor2 = stdM(0x1b1528, 0.35, 0.7), glow = new T.MeshStandardMaterial({ color: 0xe6d4ff, emissive: 0xa05cff, emissiveIntensity: 2.4 });
  const H = makeChar(C, 'smile', { '#c8b6d8': stdM(0xc8b6d8, 0.5), '#2a1f3d': armor, '#1b1528': armor2 }, (L) => {
    for (const a of [L.larm, L.rarm]) { mesh(RB(1.12, 0.6, 1.12, 0.14), armor2, 0, -1.72, 0, a); mesh(RB(1.2, 0.5, 1.2, 0.14), armor, 0, -0.1, 0, a); mesh(new T.BoxGeometry(1.14, 0.06, 1.14), glow, 0, -1.4, 0, a); }
    for (const l of [L.lleg, L.rleg]) { mesh(RB(1.12, 0.7, 1.22, 0.16), armor2, 0, -1.66, 0.05, l); mesh(new T.BoxGeometry(1.12, 0.06, 1.12), glow, 0, -1.25, 0, l); }
    const chest = mesh(RB(2.1, 1.3, 1.1, 0.16), armor, 0, 0.3, 0, L.torso); mesh(new T.CylinderGeometry(0.3, 0.3, 0.1, 6), glow, 0, 0.35, 0.56, L.torso).rotation.x = Math.PI / 2;
    // visor helmet (cold white slit) — face hidden
    mesh(new T.CylinderGeometry(0.7, 0.68, 1.3, 24), armor, 0, 0.62, 0, L.head);
    const vis = mesh(RB(1.0, 0.18, 0.2, 0.06), new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xd8c8ff, emissiveIntensity: 3 }), 0, 0.72, 0.62, L.head); vis.castShadow = false;
    mesh(new T.ConeGeometry(0.16, 0.7, 4), armor2, 0.45, 1.4, -0.1, L.head).rotation.z = -0.4; mesh(new T.ConeGeometry(0.16, 0.7, 4), armor2, -0.45, 1.4, -0.1, L.head).rotation.z = 0.4;
    // cape
    const cape = new T.Group(); cape.position.set(0, 0.9, -0.62); L.torso.add(cape);
    const cg = new T.PlaneGeometry(2.3, 3.6, 4, 8); cg.translate(0, -1.8, 0);
    mesh(cg, new T.MeshStandardMaterial({ color: 0x3b1f5e, roughness: 0.7, side: T.DoubleSide }), 0, 0, 0, cape).rotation.x = 0.1; L.cape = cape;
  }, SCALE * 1.15);
  const halo = glowSprite(0xa05cff, 3.5, 0.35); halo.position.y = 1.2; H.root.add(halo); H.halo = halo;
  H.blob = blobShadow(); H.kind = 'prime';
  return H;
}

const CREW = {
  mira: { C: { head: '#8d5a3b', torso: '#1f8a8a', larm: '#1f8a8a', rarm: '#1f8a8a', lleg: '#1d5560', rleg: '#1d5560' }, extras(L, M) {
    const hair = stdM(0x1a1412, 0.7); mesh(new T.CylinderGeometry(0.66, 0.66, 0.3, 24), hair, 0, 1.12, 0, L.head); const pony = mesh(new T.CapsuleGeometry(0.2, 0.8, 4, 10), hair, 0, 0.7, -0.75, L.head); pony.rotation.x = 0.5;
    const vis = mesh(new T.TorusGeometry(0.68, 0.07, 8, 28, Math.PI), stdM(0xffd23f, 0.3, 0.6), 0, 0.85, 0, L.head); vis.rotation.y = Math.PI;
    mesh(RB(1.3, 1.2, 0.5, 0.15), stdM(0xffd23f, 0.4, 0.3), 0, 0.1, -0.75, L.torso); for (const s of [-1, 1]) mesh(new T.CylinderGeometry(0.2, 0.2, 1.2, 12), stdM(0xeceff1, 0.3, 0.6), s * 0.35, 0.1, -1.1, L.torso);
    for (const l of [L.lleg, L.rleg]) mesh(RB(1.3, 0.2, 1.7, 0.08), stdM(0xffd23f, 0.5), 0, -1.95, 0.35, l); } },
  kodo: { C: { head: '#8f8a80', torso: '#7a7468', larm: '#8f8a80', rarm: '#8f8a80', lleg: '#6a655b', rleg: '#6a655b' }, scale: 1.55, face: 'none', extras(L, M) {
    const rock = M.rock; for (const p of [L.torso]) { mesh(RB(2.3, 0.9, 1.3, 0.3), rock, 0, 0.7, 0, p); mesh(RB(1.4, 0.6, 1.2, 0.25), M.stone, 0.4, -0.6, 0.1, p); }
    for (const a of [L.larm, L.rarm]) mesh(RB(1.3, 1.0, 1.3, 0.3), rock, 0, -1.6, 0, a);
    mesh(RB(1.4, 1.4, 1.3, 0.35), rock, 0, 0.6, 0, L.head);
    for (const s of [-1, 1]) { const e = mesh(new T.SphereGeometry(0.13, 10, 8), new T.MeshStandardMaterial({ color: 0xfff0b0, emissive: 0xffa83a, emissiveIntensity: 2.5 }), s * 0.3, 0.7, 0.66, L.head); e.castShadow = false; }
    for (let i = 0; i < 5; i++) mesh(new T.ConeGeometry(0.12, 0.4, 5), stdM(0x5e8a3a, 0.9), -0.6 + i * 0.3, 1.38, (i % 2) * 0.3 - 0.15, L.head); } },
  nova: { C: { head: '#f2c29a', torso: '#6a3fb5', larm: '#6a3fb5', rarm: '#6a3fb5', lleg: '#2b2f45', rleg: '#2b2f45' }, extras(L, M) {
    const hood = M.fab(0x6a3fb5, 0.95); const hd = mesh(new T.SphereGeometry(0.78, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hood, 0, 0.62, -0.08, L.head); hd.scale.set(1, 1.05, 1.05);
    const hair = stdM(0xff6fb5, 0.7); mesh(RB(1.1, 0.3, 0.4, 0.12), hair, 0, 1.08, 0.42, L.head);
    const ph = stdM(0x21d4c4, 0.3, 0.4, { emissive: 0x0a5a55 }); for (const s of [-1, 1]) { const c = mesh(new T.CylinderGeometry(0.28, 0.28, 0.2, 16), ph, s * 0.72, 0.62, 0, L.head); c.rotation.z = Math.PI / 2; }
    const wr = mesh(RB(1.12, 0.3, 1.12, 0.08), new T.MeshStandardMaterial({ color: 0x9effff, emissive: 0x21d4c4, emissiveIntensity: 1.5 }), 0, -1.3, 0, L.larm); wr.castShadow = false;
    mesh(RB(1.8, 0.5, 0.2, 0.08), hood, 0, -0.45, 0.55, L.torso); } },
  juno: { C: { head: '#e0894a', torso: '#d9481f', larm: '#d9481f', rarm: '#d9481f', lleg: '#3b2e2a', rleg: '#3b2e2a' }, face: 'smile', extras(L, M) {
    const furM = stdM(0xe0894a, 0.85), wh = stdM(0xfff3e6, 0.85);
    for (const s of [-1, 1]) { const e = mesh(new T.ConeGeometry(0.28, 0.7, 4), furM, s * 0.42, 1.45, 0, L.head); e.rotation.z = -s * 0.2; mesh(new T.ConeGeometry(0.14, 0.38, 4), wh, s * 0.42, 1.4, 0.07, L.head).rotation.z = -s * 0.2; }
    const snout = mesh(RB(0.6, 0.35, 0.4, 0.12), wh, 0, 0.42, 0.7, L.head); mesh(new T.SphereGeometry(0.09, 8, 6), stdM(0x1a1a1a, 0.4), 0, 0.5, 0.92, L.head);
    const tail = new T.Group(); tail.position.set(0, -0.9, -0.5); L.torso.add(tail); const tg = mesh(new T.CapsuleGeometry(0.3, 1.4, 4, 10), furM, 0, -0.4, -0.6, tail); tg.rotation.x = 1.0; mesh(new T.SphereGeometry(0.32, 10, 8), wh, 0, -0.85, -1.25, tail); L.cape = tail;
    mesh(RB(2.2, 0.4, 1.2, 0.1), M.leather(0x2b2220), 0, -0.85, 0, L.torso); mesh(RB(0.9, 0.7, 0.4, 0.1), M.leather(0x6b4423), -0.7, -0.6, 0.6, L.torso); } },
  elder: { C: { head: '#c9a27e', torso: '#4a6b8a', larm: '#4a6b8a', rarm: '#4a6b8a', lleg: '#3a4a5a', rleg: '#3a4a5a' }, extras(L, M) { const b = stdM(0xeeeeee, 0.9); mesh(RB(0.9, 0.6, 0.3, 0.12), b, 0, 0.1, 0.62, L.head); mesh(new T.CylinderGeometry(0.66, 0.66, 0.2, 24), b, 0, 1.15, 0, L.head); } },
};
export function buildCrew(id) {
  const M = mats(), c = CREW[id] || CREW.elder;
  const H = makeChar(c.C, c.face || 'smile', {}, L => c.extras(L, M), SCALE * (c.scale || 1));
  H.blob = blobShadow(); H.kind = id; H.root.add(H.blob); H.blob.position.y = 0.03; H.blob.scale.setScalar((c.scale || 1) * 1.0);
  return H;
}

// family "echoes" in the flashback — soft golden light silhouettes, faceless
export function buildEcho(kid) {
  const m = new T.MeshStandardMaterial({ color: 0xfff1c8, emissive: 0xffc860, emissiveIntensity: 1.6, transparent: true, opacity: 0.55, depthWrite: false, roughness: 0.4 });
  const top = buildPlayer({}, 'none'); top.traverse(o => { if (o.isMesh) { o.material = m; o.castShadow = false; } });
  top.scale.setScalar(SCALE * (kid ? 0.62 : 0.95)); const root = new T.Group(); root.add(top);
  const g = glowSprite(0xffd890, kid ? 1.6 : 2.6, 0.45); g.position.y = kid ? 0.7 : 1.1; root.add(g);
  return { root, rig: top, L: top.userData.limbs, sc: top.scale.x, a: newAnim(), kind: 'echo', mat: m };
}

// ---------- Tink: floating repair bot (big single eye, antenna, little arms, thruster) ----------
export function buildTink() {
  const g = new T.Group(); const shell = stdM(0xf3f1ea, 0.35, 0.15), orange = stdM(0xff8a2a, 0.45, 0.2), dark = stdM(0x2a3038, 0.4, 0.6);
  const body = mesh(new T.SphereGeometry(0.32, 24, 18), shell, 0, 0, 0, g);
  const band = mesh(new T.TorusGeometry(0.32, 0.05, 8, 28), orange, 0, -0.02, 0, g); band.rotation.x = Math.PI / 2;
  mesh(new T.CylinderGeometry(0.2, 0.22, 0.08, 20), dark, 0, 0, 0.29, g).rotation.x = Math.PI / 2;
  const eyeM = new T.MeshStandardMaterial({ color: 0xbff4ff, emissive: 0x39c8ff, emissiveIntensity: 2.2 }); const eye = mesh(new T.SphereGeometry(0.12, 16, 12), eyeM, 0, 0, 0.33, g); eye.scale.z = 0.5; eye.castShadow = false;
  const ant = mesh(new T.CylinderGeometry(0.015, 0.015, 0.3, 6), dark, 0.08, 0.42, 0, g); const bulb = mesh(new T.SphereGeometry(0.05, 10, 8), new T.MeshStandardMaterial({ color: 0xffd0a0, emissive: 0xff7a1a, emissiveIntensity: 2 }), 0.08, 0.58, 0, g); bulb.castShadow = false;
  const arms = []; for (const s of [-1, 1]) { const p = new T.Group(); p.position.set(s * 0.32, -0.05, 0.05); g.add(p); mesh(new T.CylinderGeometry(0.03, 0.03, 0.22, 6), dark, 0, -0.1, 0, p); mesh(new T.SphereGeometry(0.06, 8, 6), orange, 0, -0.22, 0, p); arms.push(p); }
  const jet = glowSprite(0x7fd8ff, 0.6, 0.7); jet.position.y = -0.38; g.add(jet);
  const light = new T.PointLight(0x7fd8ff, 0.6, 5, 2); light.position.set(0, 0, 0.4); g.add(light);
  const root = new T.Group(); root.add(g);
  return { root, g, eye, eyeM, arms, jet, bulb, light, vel: new T.Vector3(), t: Math.random() * 10, scanT: 0 };
}
export function animTink(K, dt, t, target, look) {
  dt = Math.max(0, Math.min(0.05, fin(dt)));
  if (![target.x, target.y, target.z].every(Number.isFinite)) return;
  const p = K.root.position; if (![p.x, p.y, p.z].every(Number.isFinite)) p.copy(target);
  const k = 1 - Math.exp(-dt * 3.2); p.x += (target.x - p.x) * k; p.y += (target.y + Math.sin(t * 2.2) * 0.08 - p.y) * k; p.z += (target.z - p.z) * k;
  if (p.distanceTo(target) > 12) p.copy(target);
  if (look) { const dx = look.x - p.x, dz = look.z - p.z; const yaw = Math.atan2(dx, dz); let d = yaw - K.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); K.root.rotation.y += d * Math.min(1, dt * 5); }
  K.g.rotation.z = Math.sin(t * 1.7) * 0.12; K.g.rotation.x = Math.sin(t * 1.3) * 0.08;
  K.arms[0].rotation.z = 0.3 + Math.sin(t * 3) * 0.25; K.arms[1].rotation.z = -0.3 - Math.sin(t * 3 + 1) * 0.25;
  K.jet.material.opacity = 0.5 + Math.sin(t * 30) * 0.15;
  if (K.scanT > 0) { K.scanT -= dt; K.eyeM.emissiveIntensity = 2.2 + Math.sin(t * 25) * 1.5; K.eye.scale.set(1 + Math.sin(t * 12) * 0.15, 1, 0.5); } else { K.eyeM.emissiveIntensity = 2.2; const bl = (t % 3.7) < 0.12 ? 0.15 : 1; K.eye.scale.set(1, bl, 0.5); }
}

// ---------- animator (hero, crew, prime, echoes) ----------
const lerp = (a, b, k) => a + (b - a) * k;
const PIV = 2.6;
// s: { speed, grounded, vy, pose ('wave'|'cheer'|'sad'|null), aim (0..1), land, jump, yaw, t }
export function animChar(H, s, dt) {
  dt = Math.max(0, Math.min(0.05, fin(dt))); if (dt <= 0) return;
  const A = H.a, L = H.L, w = A.w, k = 1 - Math.exp(-dt * 10);
  const sp = Math.max(0, Math.min(20, fin(s.speed))), t = fin(s.t), vy = fin(s.vy);
  const tgt = { idle: 0, walk: 0, run: 0, air: 0, wave: 0, aim: 0, cheer: 0, sad: 0 };
  if (!s.grounded) tgt.air = 1; else if (s.pose === 'wave') tgt.wave = 1; else if (s.pose === 'cheer') tgt.cheer = 1; else if (s.pose === 'sad') tgt.sad = 1;
  else if (sp > 0.3) { const r = Math.min(1, Math.max(0, (sp - 3.4) / 3)); tgt.run = r; tgt.walk = 1 - r; } else tgt.idle = 1;
  for (const n in tgt) { w[n] = lerp(fin(w[n]), tgt[n], k); }
  w.aim = lerp(fin(w.aim), Math.max(0, Math.min(1, fin(s.aim))), 1 - Math.exp(-dt * 16));
  A.ph = fin(A.ph) + (s.grounded ? sp : 0) * dt / (w.run > 0.5 ? 2.6 : 1.9) * Math.PI * 2; if (A.ph > 1e4) A.ph -= 1e4;
  const P = A.ph, sn = Math.sin(P), cs = Math.cos(P);
  let la = 0, ra = 0, laz = 0.08, raz = -0.08, ll = 0, rl = 0, tilt = 0, roll = 0, bob = 0, hx = 0, hy = 0;
  const add = (wt, o) => { if (wt < 0.001) return; la += o.la * wt; ra += o.ra * wt; laz += (o.laz || 0) * wt; raz += (o.raz || 0) * wt; ll += o.ll * wt; rl += o.rl * wt; tilt += (o.tilt || 0) * wt; roll += (o.roll || 0) * wt; bob += (o.bob || 0) * wt; hx += (o.hx || 0) * wt; hy += (o.hy || 0) * wt; };
  add(w.idle, { la: Math.sin(t * 1.6) * 0.05, ra: -Math.sin(t * 1.6) * 0.05, laz: 0.05, raz: -0.05, ll: 0, rl: 0, tilt: 0.02, bob: Math.sin(t * 2.2) * 0.03, hy: Math.sin(t * 0.4) * 0.3, hx: Math.sin(t * 0.7) * 0.05 });
  add(w.walk, { la: sn * 0.75, ra: -sn * 0.75, laz: 0.1, raz: -0.1, ll: -sn * 0.8, rl: sn * 0.8, tilt: 0.06, bob: Math.abs(cs) * 0.14, roll: sn * 0.04 });
  add(w.run, { la: sn * 1.25 - 0.35, ra: -sn * 1.25 - 0.35, laz: 0.18, raz: -0.18, ll: -sn * 1.15 - 0.1, rl: sn * 1.15 - 0.1, tilt: 0.24, bob: Math.abs(cs) * 0.32, roll: sn * 0.06, hx: -0.12 });
  add(w.air, vy > 0 ? { la: -2.5, ra: -2.2, laz: 0.4, raz: -0.4, ll: -0.9, rl: 0.15, tilt: -0.05, hx: -0.15 } : { la: -1.9 + Math.sin(t * 12) * 0.25, ra: -1.9 - Math.sin(t * 12) * 0.25, laz: 0.9, raz: -0.9, ll: -0.25 + Math.sin(t * 9) * 0.3, rl: -0.25 - Math.sin(t * 9) * 0.3, tilt: 0.1, hx: 0.2 });
  add(w.wave, { la: 0.05, ra: -2.8, laz: 0.05, raz: -0.3 + Math.sin(t * 11) * 0.45, ll: 0, rl: 0, hy: 0.2, hx: -0.1 });
  add(w.cheer, { la: -2.9 + Math.sin(t * 10) * 0.2, ra: -2.9 - Math.sin(t * 10) * 0.2, laz: 0.3, raz: -0.3, ll: 0, rl: 0, bob: Math.abs(Math.sin(t * 10)) * 0.25 });
  add(w.sad, { la: 0.1, ra: 0.1, laz: 0.02, raz: -0.02, ll: 0, rl: 0, tilt: 0.12, hx: 0.45 });
  // aiming overrides the right arm (pistol forward) and turns the head a little
  ra = lerp(ra, -1.5, w.aim); raz = lerp(raz, -0.05, w.aim);
  const kk = 1 - Math.exp(-dt * 22);
  L.larm.rotation.x = lerp(fin(L.larm.rotation.x), la, kk); L.rarm.rotation.x = lerp(fin(L.rarm.rotation.x), ra, kk);
  L.larm.rotation.z = lerp(fin(L.larm.rotation.z), laz, kk); L.rarm.rotation.z = lerp(fin(L.rarm.rotation.z), raz, kk);
  L.lleg.rotation.x = lerp(fin(L.lleg.rotation.x), ll, kk); L.rleg.rotation.x = lerp(fin(L.rleg.rotation.x), rl, kk);
  const yw = fin(s.yaw), yv = Math.atan2(Math.sin(yw - fin(A.lastYaw)), Math.cos(yw - fin(A.lastYaw))) / Math.max(dt, 1e-3); A.lastYaw = yw;
  A.yawV = lerp(fin(A.yawV), Math.max(-6, Math.min(6, fin(yv))), 1 - Math.exp(-dt * 6));
  roll += -A.yawV * 0.035 * Math.min(1, sp / 5);
  const b = L.body; b.rotation.x = lerp(fin(b.rotation.x), tilt, kk); b.rotation.z = lerp(fin(b.rotation.z), roll, kk);
  b.position.set(0, PIV - PIV * Math.cos(b.rotation.x) + bob, -PIV * Math.sin(b.rotation.x));
  L.head.rotation.y = lerp(fin(L.head.rotation.y), hy, 1 - Math.exp(-dt * 4)); L.head.rotation.x = lerp(fin(L.head.rotation.x), hx, kk);
  // squash & stretch
  if (s.land) A.sqv = fin(A.sqv) - Math.min(6, fin(s.land)) * 1.1; if (s.jump) A.sqv = fin(A.sqv) + 4.5;
  A.sqv = fin(A.sqv) + (-fin(A.sq) * 220 - fin(A.sqv) * 16) * dt; A.sqv = Math.max(-30, Math.min(30, A.sqv)); A.sq = Math.max(-0.28, Math.min(0.25, fin(A.sq) + A.sqv * dt));
  const sy = 1 + A.sq, sxz = 1 / Math.sqrt(Math.max(0.5, sy)); H.rig.scale.set(H.sc * sxz, H.sc * sy, H.sc * sxz);
  // scarf / cape sway
  const swing = Math.sin(t * 3) * 0.08 + Math.min(1, sp / 6) * 0.6 + (s.grounded ? 0 : 0.4);
  if (L.scarf) L.scarf.rotation.x = -swing * 0.9;
  if (L.cape) L.cape.rotation.x = 0.1 + swing * 0.5;
  if (L.ring) L.ring.rotation.z += dt * (1 + sp * 0.4);
}
// returns true if anything in the rig went non-finite and was reset
export function healChar(H) {
  let bad = false; const A = H.a;
  for (const k of ['ph', 'sq', 'sqv', 'yawV', 'lastYaw']) if (!Number.isFinite(A[k])) { A[k] = 0; bad = true; }
  for (const n in A.w) if (!Number.isFinite(A.w[n])) { A.w = { idle: 1, walk: 0, run: 0, air: 0, wave: 0, aim: 0, cheer: 0, sad: 0 }; bad = true; break; }
  H.rig.traverse(o => { const r = o.rotation, p = o.position, s = o.scale; if (![r.x, r.y, r.z, p.x, p.y, p.z, s.x, s.y, s.z].every(Number.isFinite)) { bad = true; r.set(0, 0, 0); if (o === H.rig) { p.set(0, 0, 0); s.setScalar(H.sc); } else { if (![p.x, p.y, p.z].every(Number.isFinite)) p.set(0, 0, 0); if (![s.x, s.y, s.z].every(Number.isFinite)) s.setScalar(1); } } });
  if (H.rig.scale.x < H.sc * 0.3) { H.rig.scale.setScalar(H.sc); bad = true; }
  H.root.visible = true; H.rig.visible = true; return bad;
}
