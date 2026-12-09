// Player character — classic R6 blocky rig (adapted from Zayd's FunTopia avatar builder).
// Feet at y=0, facing +z, total height ~5.2 units. Use scale to fit a game's world.
// API: buildPlayer(colors?, face?) → THREE.Group (root). root.userData.limbs = { larm, rarm, lleg, rleg, head, torso, body, baseY }.
//   All parts live in an inner group limbs.body (identity unless a pose state tilts it), so games keep setting root position/rotation.y.
// animatePlayer(ch, state, t, dt) — call every frame. States:
//   'idle' 'walk' 'jump' 'fall' 'carry' 'cheer' 'slap'            (classic, unchanged)
//   'swim'  front crawl: body tilted forward ~70°, alternating overhead arm strokes, flutter kicks, gentle roll + bob
//   'tread' treading water: upright, sculling arms, slow egg-beater legs, bob
//   'dive'  head-down streamline (arms overhead) — for diving in/swimming down underwater
//   'sit'   seated (legs forward)   'recline' leaning back, hands behind head (sun loungers, floaties)
//   'wave'  right hand waving       'dance' bouncy arm/hip dance   'tuck' cannonball (knees to chest)
// Helpers: swimBob(t, amp=1) → small world-space y offset for floating rigs (multiply by your scale).
//          swimDepth(state) → rig units the ROOT should sit below the water line (multiply by scale): root.y = waterY - swimDepth(a)*scale.
//          SWIM_STATES = Set of the in-water states ('swim','tread','dive').
// Pose states blend in/out smoothly; switching back to a classic state restores the rig exactly.
import { T } from './three-load.js?v=1';
import { myLook, BY_ID } from './items.js?v=1';

const BEV = 0.22;
const faces = {};
// Face spec: eyes x mouth x brows x freckles x blush. Original faces map to
// specs (smile=dots+smile, grin=dots+grin, mad=dots+angled+frown,
// wink=wink+smile, star=star+smile, shades=shades+smile). New faces encode
// the spec in the id: fc_<eyes a-g><mouth a-h><brows a-c><freckles a-b><blush a-b>.
// The drawing below reproduces the original six faces exactly (same canvas
// calls, same order) and renders every new combination from the same parts.
const FACE_EYES = ['dots', 'wink', 'star', 'shades', 'happy', 'sleepy', 'wide'];
const FACE_MOUTHS = ['smile', 'grin', 'flat', 'open', 'frown', 'smirk', 'tongue', 'wavy'];
const FACE_BROWS = ['none', 'raised', 'angled'];
function faceSpec(kind = 'smile') {
  const k = String(kind);
  if (k === 'smile') return { eyes: 0, mouth: 0, brows: 0, freckles: 0, blush: 0 };
  if (k === 'grin') return { eyes: 0, mouth: 1, brows: 0, freckles: 0, blush: 0 };
  if (k === 'mad') return { eyes: 0, mouth: 4, brows: 2, freckles: 0, blush: 0 };
  if (k === 'wink') return { eyes: 1, mouth: 0, brows: 0, freckles: 0, blush: 0 };
  if (k === 'star') return { eyes: 2, mouth: 0, brows: 0, freckles: 0, blush: 0 };
  if (k === 'shades') return { eyes: 3, mouth: 0, brows: 0, freckles: 0, blush: 0 };
  if (/^[a-g][a-h][a-c][a-b][a-b]$/.test(k)) return { eyes: k.charCodeAt(0) - 97, mouth: k.charCodeAt(1) - 97, brows: k.charCodeAt(2) - 97, freckles: k.charCodeAt(3) - 97, blush: k.charCodeAt(4) - 97 };
  return { eyes: 0, mouth: 0, brows: 0, freckles: 0, blush: 0 };
}
function faceTex(kind = 'smile') {
  if (faces[kind]) return faces[kind];
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.scale(2, 2);
  g.fillStyle = '#111'; g.strokeStyle = '#111'; g.lineWidth = 7; g.lineCap = 'round';
  g.beginPath(); g.ellipse(44, 50, 7, 9, 0, 0, 7); g.ellipse(84, 50, 7, 9, 0, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(46.5, 46, 2.6, 0, 7); g.arc(86.5, 46, 2.6, 0, 7); g.fill();
  const spec = faceSpec(kind);
  // ---- eyes ----
  if (spec.eyes === 1) { g.clearRect(30, 36, 30, 30); g.beginPath(); g.moveTo(34, 52); g.lineTo(54, 52); g.stroke(); }
  else if (spec.eyes === 2) { g.clearRect(30, 36, 70, 30); const st = (cx, cy) => { g.fillStyle = '#ffc107'; g.strokeStyle = '#111'; g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 6 : 14, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } g.closePath(); g.fill(); g.stroke(); }; st(44, 50); st(84, 50); g.lineWidth = 7; g.strokeStyle = '#111'; }
  else if (spec.eyes === 3) { g.fillStyle = '#111'; g.beginPath(); g.roundRect(26, 38, 34, 22, 7); g.roundRect(68, 38, 34, 22, 7); g.fill(); g.fillRect(58, 42, 12, 5); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(31, 42, 10, 4); g.fillRect(73, 42, 10, 4); }
  else if (spec.eyes === 4) { g.clearRect(30, 36, 70, 30); g.beginPath(); g.moveTo(34, 54); g.quadraticCurveTo(44, 36, 54, 54); g.moveTo(74, 54); g.quadraticCurveTo(84, 36, 94, 54); g.stroke(); }
  else if (spec.eyes === 5) { g.clearRect(30, 36, 70, 30); g.fillStyle = '#111'; g.beginPath(); g.ellipse(44, 52, 7, 4, 0, 0, 7); g.ellipse(84, 52, 7, 4, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(34, 40); g.lineTo(54, 40); g.moveTo(74, 40); g.lineTo(94, 40); g.stroke(); }
  else if (spec.eyes === 6) { g.clearRect(30, 36, 70, 30); g.fillStyle = '#111'; g.beginPath(); g.ellipse(44, 50, 11, 12, 0, 0, 7); g.ellipse(84, 50, 11, 12, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(47, 45, 3.4, 0, 7); g.arc(87, 45, 3.4, 0, 7); g.fill(); }
  // ---- brows ----
  if (spec.brows === 1) { g.beginPath(); g.arc(44, 38, 10, Math.PI, 2 * Math.PI); g.arc(84, 38, 10, Math.PI, 2 * Math.PI); g.stroke(); }
  else if (spec.brows === 2) { g.beginPath(); g.moveTo(30, 32); g.lineTo(54, 42); g.moveTo(98, 32); g.lineTo(74, 42); g.stroke(); }
  // ---- mouth ----
  if (spec.mouth === 1) { g.fillStyle = '#111'; g.beginPath(); g.moveTo(34, 74); g.quadraticCurveTo(64, 118, 94, 74); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.fillRect(40, 76, 48, 8); }
  else if (spec.mouth === 2) { g.beginPath(); g.moveTo(40, 78); g.lineTo(88, 78); g.stroke(); }
  else if (spec.mouth === 3) { g.fillStyle = '#111'; g.beginPath(); g.ellipse(64, 80, 12, 14, 0, 0, 7); g.fill(); }
  else if (spec.mouth === 4) { g.beginPath(); g.arc(64, 104, 22, 1.2 * Math.PI, 1.8 * Math.PI); g.stroke(); }
  else if (spec.mouth === 5) { g.beginPath(); g.moveTo(40, 72); g.quadraticCurveTo(64, 88, 90, 62); g.stroke(); }
  else if (spec.mouth === 6) { g.beginPath(); g.arc(64, 66, 26, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke(); g.fillStyle = '#ff5e7a'; g.beginPath(); g.roundRect(56, 74, 16, 16, 6); g.fill(); }
  else if (spec.mouth === 7) { g.beginPath(); g.moveTo(38, 76); g.quadraticCurveTo(44, 68, 50, 76); g.quadraticCurveTo(56, 84, 62, 76); g.quadraticCurveTo(68, 68, 74, 76); g.quadraticCurveTo(80, 84, 86, 76); g.stroke(); }
  else if (spec.eyes === 2) { g.beginPath(); g.arc(64, 68, 24, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
  else if (spec.eyes === 3) { g.beginPath(); g.arc(64, 70, 22, 0.25 * Math.PI, 0.75 * Math.PI); g.stroke(); }
  else { g.beginPath(); g.arc(64, 66, 26, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke(); }
  // ---- freckles + blush ----
  if (spec.freckles) { g.fillStyle = '#8d5524'; g.beginPath(); g.arc(32, 62, 2, 0, 7); g.arc(40, 66, 2, 0, 7); g.arc(28, 67, 2, 0, 7); g.arc(96, 62, 2, 0, 7); g.arc(88, 66, 2, 0, 7); g.arc(100, 67, 2, 0, 7); g.fill(); }
  if (spec.blush) { g.fillStyle = 'rgba(255,120,150,0.55)'; g.beginPath(); g.arc(28, 64, 7, 0, 7); g.arc(100, 64, 7, 0, 7); g.fill(); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return (faces[kind] = t);
}
const geoCache = {};
function part(w, h, d, color, metal) {
  const k = [w, h, d].join(',');
  const geo = geoCache[k] || (geoCache[k] = new T.RoundedBoxGeometry(w, h, d, 3, Math.min(BEV, Math.min(w, h, d) / 2 - 0.01)));
  return new T.Mesh(geo, new T.MeshStandardMaterial(metal ? { color, roughness: 0.25, metalness: 0.65 } : { color, roughness: 0.45 }));
}
function shade(hex, f) { const c = new T.Color(hex); c.multiplyScalar(f); return c; }

export const DEFAULT_COLORS = { head: '#f5cd30', torso: '#1e88e5', larm: '#f5cd30', rarm: '#f5cd30', lleg: '#7cb342', rleg: '#7cb342' };
export const BOT_COLORS = [
  { head: '#f2b38a', torso: '#e53935', larm: '#f2b38a', rarm: '#f2b38a', lleg: '#37474f', rleg: '#37474f' },
  { head: '#8d5524', torso: '#8e24aa', larm: '#8d5524', rarm: '#8d5524', lleg: '#212121', rleg: '#212121' },
  { head: '#ffe0bd', torso: '#43a047', larm: '#ffe0bd', rarm: '#ffe0bd', lleg: '#5d4037', rleg: '#5d4037' },
  { head: '#c68642', torso: '#fb8c00', larm: '#c68642', rarm: '#c68642', lleg: '#1565c0', rleg: '#1565c0' },
  { head: '#f5cd30', torso: '#00acc1', larm: '#f5cd30', rarm: '#f5cd30', lleg: '#455a64', rleg: '#455a64' },
];

// colors: { head, torso, larm, rarm, lleg, rleg } and optionally Market items { hat, face, back, trail, metal }.
// Calling buildPlayer() or buildPlayer(DEFAULT_COLORS) builds YOUR character with the look you equipped in the Market.
export function buildPlayer(colors = DEFAULT_COLORS, face = 'smile') {
  if (colors === DEFAULT_COLORS) { colors = myLook(); }
  if (colors.face && colors.face !== 'fc_smile') face = colors.face;
  face = String(face).replace(/^fc_/, '');
  const C = { ...DEFAULT_COLORS, ...colors }, mt = String(colors.metal || '');
  const top = new T.Group(), root = new T.Group(); top.add(root); // root here = inner pose group; `top` is returned
  const torso = part(2, 2, 1, C.torso, mt.includes('t')); torso.position.y = 3; root.add(torso);
  const collar = part(2.04, 0.14, 1.04, shade(C.torso, 0.85)); collar.position.y = 0.94; torso.add(collar);
  const headPivot = new T.Group(); headPivot.position.y = 4; root.add(headPivot);
  const head = new T.Mesh(new T.CylinderGeometry(0.62, 0.62, 1.2, 24), new T.MeshStandardMaterial(mt.includes('s') ? { color: C.head, roughness: 0.25, metalness: 0.65 } : { color: C.head, roughness: 0.4, metalness: 0.05 }));
  head.position.y = 0.6; headPivot.add(head);
  const fm = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: faceTex(face), transparent: true }));
  fm.position.set(0, 0.6, 0.63); headPivot.add(fm);
  const limb = (x, y, color, m) => { const pv = new T.Group(); pv.position.set(x, y, 0); const p = part(1, 2, 1, color, m); p.position.y = -1; pv.add(p); root.add(pv); return pv; };
  const larm = limb(-1.5, 4, C.larm, mt.includes('s')), rarm = limb(1.5, 4, C.rarm, mt.includes('s')), lleg = limb(-0.5, 2, C.lleg, mt.includes('l')), rleg = limb(0.5, 2, C.rleg, mt.includes('l'));
  root.name = 'body'; top.userData.limbs = { larm, rarm, lleg, rleg, head: headPivot, torso, body: root, baseY: 3 };
  try { if (colors.hat) addHat(headPivot, colors.hat, colors.hatC); if (colors.back) addBack(torso, colors.back, colors.backC); if (colors.trail) addTrail(top, colors.trail, colors.trailCs); } catch (e) { }
  try { const kind = colors.torsoKind || 'tee'; if (kind === 'hoodie') addHoodie(torso, larm, rarm, C.torso); else if (kind === 'suit') addSuit(torso, larm, rarm, C.torso); } catch (e) { }
  return top;
}

// ---- Torso styles: real hoodies and suits (Market, 4000 items) ----
// A plain tee leaves the arms bare (skin colour, set by resolveLook).
// Hoodies and suits have long sleeves: resolveLook colours the arms with
// the shirt colour, and these details make the garment read in 3D.
// All detail meshes live in a group named 'torsoStyle' on the torso;
// cuffs ride on the arm pivots so they swing with the arms in every pose.
// Torso-local coords: the torso box spans x -1..1, y -1..1, z -0.5..0.5.
function addHoodie(torso, larm, rarm, c) {
  const g = new T.Group(); g.name = 'torsoStyle'; torso.add(g);
  // hood resting on the shoulders, behind the head (wider than the head,
  // so its edges peek out beside the neck from the front)
  M(new T.RoundedBoxGeometry(1.7, 0.85, 0.65, 3, 0.2), mat(c), 0, 1.18, -0.3, g);
  // kangaroo pocket on the belly, with a lighter top trim and a centre
  // seam (the pocket opens on both sides)
  M(new T.BoxGeometry(1.25, 0.7, 0.14), mat(shade(c, 0.82)), 0, -0.45, 0.52, g);
  M(new T.BoxGeometry(1.25, 0.07, 0.16), mat(shade(c, 1.12)), 0, -0.08, 0.52, g);
  M(new T.BoxGeometry(0.06, 0.7, 0.15), mat(shade(c, 0.7)), 0, -0.45, 0.52, g);
  // drawstrings hanging from the collar, with shirt-coloured tips
  for (const s of [-1, 1]) {
    M(new T.CylinderGeometry(0.035, 0.035, 0.5, 8), mat('#eef2ff'), s * 0.2, 0.6, 0.54, g);
    M(new T.SphereGeometry(0.06, 8, 6), mat(c), s * 0.2, 0.33, 0.54, g);
  }
  // cuffs at the wrists, riding on the arm pivots
  for (const arm of [larm, rarm]) M(new T.BoxGeometry(1.08, 0.3, 1.08), mat(shade(c, 0.8)), 0, -1.82, 0, arm);
}
function addSuit(torso, larm, rarm, c) {
  const g = new T.Group(); g.name = 'torsoStyle'; torso.add(g);
  // white shirt panel down the chest
  M(new T.BoxGeometry(0.85, 1.05, 0.06), mat('#ffffff'), 0, 0.42, 0.51, g);
  // lapels slanting from the shoulders to the centre (tops out)
  for (const s of [-1, 1]) { const l = M(new T.BoxGeometry(0.38, 1.05, 0.07), mat(shade(c, 0.8)), s * 0.45, 0.38, 0.53, g); l.rotation.z = s * -0.3; }
  // crimson tie + knot over the shirt
  M(new T.BoxGeometry(0.22, 0.85, 0.08), mat('#c62828'), 0, 0.1, 0.56, g);
  M(new T.BoxGeometry(0.28, 0.2, 0.09), mat('#c62828'), 0, 0.62, 0.56, g);
  // gold jacket buttons below the shirt panel, pocket square on the chest
  for (const y of [-0.25, -0.6]) { const b = M(new T.CylinderGeometry(0.055, 0.055, 0.05, 10), mat('#ffc107'), 0.32, y, 0.54, g); b.rotation.x = Math.PI / 2; }
  M(new T.BoxGeometry(0.32, 0.14, 0.06), mat('#ffffff'), -0.62, 0.28, 0.53, g);
  // white shirt cuffs peeking at the wrists, riding on the arm pivots
  for (const arm of [larm, rarm]) M(new T.BoxGeometry(1.08, 0.2, 1.08), mat('#ffffff'), 0, -1.86, 0, arm);
}

// ---- Market accessories (original low-poly models) ----
const mat = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.5, ...o });
const gold = () => mat('#ffc107', { roughness: 0.25, metalness: 0.7 });
function M(geo, m, x = 0, y = 0, z = 0, p) { const o = new T.Mesh(geo, m); o.position.set(x, y, z); if (p) p.add(o); return o; }
// Hat styles. Original ids (ht_cap, ht_beanie, ...) map by name; new ids are
// ht_<style code><2 letters> (e.g. ht_cpaa = cap #0), so every new hat is
// one of these 11 shapes in the colour its item was bought in.
const HAT_C = { ht_cap: '#ff7a1a', ht_beanie: '#3d7bff', ht_party: '#ff4f9a', ht_cone: '#ff6d00', ht_cat: '#424242', ht_phones: '#21d4c4', ht_top: '#1a1a1a', ht_wizard: '#5e35b1', ht_viking: '#9e9e9e' };
const HAT_STYLE = { cp: 'cap', be: 'beanie', pa: 'party', co: 'cone', ct: 'cat', ph: 'phones', tp: 'top', wz: 'wizard', vk: 'viking', ha: 'halo', cr: 'crown' };
const HAT_ORIG = { ht_cap: 'cap', ht_beanie: 'beanie', ht_party: 'party', ht_cone: 'cone', ht_cat: 'cat', ht_phones: 'phones', ht_top: 'top', ht_wizard: 'wizard', ht_viking: 'viking', ht_halo: 'halo', ht_crown: 'crown' };
function hatStyle(id) {
  if (id === 'ht_none') return null;
  const m = /^ht_([a-z]{2})([a-z]{2})$/.exec(String(id));
  if (m && HAT_STYLE[m[1]]) return HAT_STYLE[m[1]];
  return HAT_ORIG[id] || null;
}
function hatColour(id, colour) {
  if (colour) return colour;
  const it = BY_ID[id]; if (it && it.c) return it.c;
  return HAT_C[id] || '#ff7a1a';
}
function addHat(hp, id, colour) {
  const style = hatStyle(id); if (!style) return;
  const g = new T.Group(); g.name = 'hat'; hp.add(g); const c = hatColour(id, colour);
  if (style === 'cap') { M(new T.CylinderGeometry(0.66, 0.68, 0.34, 24), mat(c), 0, 1.3, 0, g); const b = M(new T.BoxGeometry(0.9, 0.07, 0.62), mat(c), 0, 1.16, 0.72, g); b.rotation.x = 0.12; M(new T.SphereGeometry(0.08, 8, 6), mat('#fff'), 0, 1.5, 0, g); }
  else if (style === 'beanie') { M(new T.SphereGeometry(0.69, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(c), 0, 1.08, 0, g); M(new T.CylinderGeometry(0.7, 0.7, 0.22, 24), mat('#eef2ff'), 0, 1.12, 0, g); M(new T.SphereGeometry(0.17, 10, 8), mat('#eef2ff'), 0, 1.82, 0, g); }
  else if (style === 'party') { M(new T.ConeGeometry(0.4, 0.95, 20), mat(c), 0, 1.66, 0, g); M(new T.TorusGeometry(0.33, 0.05, 6, 20), mat('#ffd23f'), 0, 1.38, 0, g).rotation.x = Math.PI / 2; M(new T.SphereGeometry(0.12, 8, 6), mat('#ffd23f'), 0, 2.16, 0, g); }
  else if (style === 'cone') { M(new T.ConeGeometry(0.58, 1.3, 20), mat(c), 0, 1.86, 0, g); M(new T.CylinderGeometry(0.42, 0.47, 0.2, 20), mat('#ffffff'), 0, 1.7, 0, g); M(new T.BoxGeometry(1.3, 0.1, 1.3), mat(c), 0, 1.24, 0, g); }
  else if (style === 'cat') { for (const s of [-1, 1]) { const e = M(new T.ConeGeometry(0.24, 0.48, 4), mat(c), s * 0.36, 1.4, 0, g); e.rotation.z = -s * 0.25; const i = M(new T.ConeGeometry(0.13, 0.3, 4), mat('#ff8fb1'), s * 0.36, 1.38, 0.06, g); i.rotation.z = -s * 0.25; } }
  else if (style === 'phones') { M(new T.TorusGeometry(0.74, 0.08, 8, 24, Math.PI), mat('#263238'), 0, 0.6, 0, g); for (const s of [-1, 1]) { const cup = M(new T.CylinderGeometry(0.28, 0.28, 0.22, 16), mat(c, { emissive: c, emissiveIntensity: 0.25 }), s * 0.72, 0.6, 0, g); cup.rotation.z = Math.PI / 2; } }
  else if (style === 'top') { M(new T.CylinderGeometry(0.5, 0.5, 0.95, 24), mat(c), 0, 1.7, 0, g); M(new T.CylinderGeometry(0.85, 0.85, 0.07, 24), mat(c), 0, 1.24, 0, g); M(new T.CylinderGeometry(0.51, 0.51, 0.16, 24), mat('#e53935'), 0, 1.34, 0, g); }
  else if (style === 'wizard') { const k = M(new T.ConeGeometry(0.66, 1.7, 22), mat(c), 0, 2.05, 0, g); k.rotation.z = 0.12; M(new T.CylinderGeometry(1.0, 1.0, 0.06, 24), mat(c), 0, 1.23, 0, g); for (let i = 0; i < 3; i++) M(new T.OctahedronGeometry(0.09), mat('#ffd23f', { emissive: '#ffd23f', emissiveIntensity: 0.6 }), Math.sin(i * 2.1) * 0.42, 1.5 + i * 0.3, Math.cos(i * 2.1) * 0.42 - 0.05 * i, g); }
  else if (style === 'viking') { M(new T.SphereGeometry(0.7, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(c, { roughness: 0.3, metalness: 0.6 }), 0, 1.02, 0, g); M(new T.CylinderGeometry(0.71, 0.71, 0.16, 24), gold(), 0, 1.05, 0, g); for (const s of [-1, 1]) { const h = M(new T.ConeGeometry(0.15, 0.7, 12), mat('#fff3d6'), s * 0.78, 1.45, 0, g); h.rotation.z = -s * 0.85; } }
  else if (style === 'halo') { const h = M(new T.TorusGeometry(0.5, 0.07, 10, 32), new T.MeshBasicMaterial({ color: c }), 0, 1.75, 0, g); h.rotation.x = Math.PI / 2; h.onBeforeRender = () => { h.position.y = 1.75 + Math.sin(performance.now() / 400) * 0.06; }; }
  else if (style === 'crown') { const cm = c === '#ffc107' ? gold() : mat(c, { roughness: 0.3, metalness: 0.5 }); M(new T.CylinderGeometry(0.6, 0.6, 0.36, 24, 1, true), cm, 0, 1.36, 0, g); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; M(new T.ConeGeometry(0.13, 0.32, 4), cm, Math.sin(a) * 0.55, 1.68, Math.cos(a) * 0.55, g); M(new T.OctahedronGeometry(0.08), mat(i % 2 ? '#e53935' : '#2979ff', { roughness: 0.1, metalness: 0.3 }), Math.sin(a) * 0.61, 1.36, Math.cos(a) * 0.61, g); } }
}
const BACK_C = { bk_pack: '#ff7a1a', bk_cape: '#e53935', bk_jet: '#90a4ae', bk_wings: '#ffffff' };
const BACK_STYLE = { pk: 'pack', cp: 'cape', jt: 'jet', wg: 'wings' };
const BACK_ORIG = { bk_pack: 'pack', bk_cape: 'cape', bk_jet: 'jet', bk_wings: 'wings' };
function backStyle(id) {
  if (id === 'bk_none') return null;
  const m = /^bk_([a-z]{2})([a-z]{2})$/.exec(String(id));
  if (m && BACK_STYLE[m[1]]) return BACK_STYLE[m[1]];
  return BACK_ORIG[id] || null;
}
function backColour(id, colour) {
  if (colour) return colour;
  const it = BY_ID[id]; if (it && it.c) return it.c;
  return BACK_C[id] || '#ff7a1a';
}
function addBack(t, id, colour) { // parented to the torso (center at torso origin, back face at z = -0.5)
  const style = backStyle(id); if (!style) return;
  const g = new T.Group(); g.name = 'back'; t.add(g);
  const c = backColour(id, colour);
  if (style === 'pack') { M(new T.BoxGeometry(1.4, 1.5, 0.6), mat(c), 0, -0.05, -0.8, g); M(new T.BoxGeometry(1.42, 0.5, 0.64), mat(id === 'bk_pack' ? '#d65a00' : shade(c, 0.72)), 0, 0.45, -0.8, g); M(new T.BoxGeometry(0.9, 0.5, 0.15), mat(id === 'bk_pack' ? '#d65a00' : shade(c, 0.72)), 0, -0.35, -1.12, g); }
  else if (style === 'cape') { const cp = M(new T.BoxGeometry(1.9, 2.7, 0.07), mat(c, { side: T.DoubleSide }), 0, -0.4, -0.6, g); cp.rotation.x = 0.14; M(new T.BoxGeometry(2.0, 0.18, 0.2), gold(), 0, 0.92, -0.52, g); cp.onBeforeRender = () => { cp.rotation.x = 0.14 + Math.sin(performance.now() / 300) * 0.05; }; }
  else if (style === 'jet') { for (const s of [-1, 1]) { M(new T.CylinderGeometry(0.33, 0.33, 1.4, 16), mat(c, { roughness: 0.3, metalness: 0.6 }), s * 0.42, 0, -0.85, g); M(new T.SphereGeometry(0.33, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#e53935'), s * 0.42, 0.7, -0.85, g); M(new T.ConeGeometry(0.26, 0.3, 12), mat('#37474f'), s * 0.42, -0.84, -0.85, g).rotation.x = Math.PI; const f = M(new T.ConeGeometry(0.2, 0.7, 10), new T.MeshBasicMaterial({ color: '#ff9100', transparent: true, opacity: 0.85 }), s * 0.42, -1.35, -0.85, g); f.rotation.x = Math.PI; f.onBeforeRender = () => { f.scale.y = 0.75 + Math.random() * 0.5; }; } }
  else if (style === 'wings') { for (const s of [-1, 1]) { const w = new T.Group(); w.position.set(s * 0.35, 0.3, -0.62); g.add(w); for (let i = 0; i < 3; i++) { const f = M(new T.BoxGeometry(1.9 - i * 0.45, 0.42, 0.06), mat(id === 'bk_wings' ? (i % 2 ? '#e3f2fd' : '#ffffff') : (i % 2 ? '#ffffff' : c)), s * (1.0 - i * 0.22), 0.25 - i * 0.36, 0, w); f.rotation.z = s * (0.35 + i * 0.12); } w.rotation.y = s * 0.35; w.onBeforeRender = () => { }; w.userData.s = s; const f0 = w.children[0]; f0.onBeforeRender = () => { w.rotation.y = s * (0.35 + Math.sin(performance.now() / 260) * 0.18); }; } }
}
const TRAIL_CS = { tr_bubble: ['#b3e5fc', '#e1f5fe', '#81d4fa'], tr_spark: ['#fff59d', '#ffffff', '#ffd23f'], tr_fire: ['#ff3d00', '#ff9100', '#ffd600'], tr_rainbow: ['#ff1744', '#ff9100', '#ffea00', '#00e676', '#2979ff', '#d500f9'] };
const TRAIL_STYLE = { bb: 'bubble', sp: 'spark', fr: 'fire', rb: 'rainbow' };
const TRAIL_ORIG = { tr_bubble: 'bubble', tr_spark: 'spark', tr_fire: 'fire', tr_rainbow: 'rainbow' };
function trailStyle(id) {
  if (id === 'tr_none') return null;
  const m = /^tr_([a-z]{2})([a-z]{2})$/.exec(String(id));
  if (m && TRAIL_STYLE[m[1]]) return TRAIL_STYLE[m[1]];
  return TRAIL_ORIG[id] || null;
}
function trailColours(id, colours) {
  if (colours && colours.length) return colours;
  const it = BY_ID[id]; if (it && it.cs) return it.cs;
  return TRAIL_CS[id];
}
function addTrail(root, id, colours) { // world-space trail that works in every game without game code
  const style = trailStyle(id); if (!style) return;
  const cs = trailColours(id, colours); if (!cs) return;
  const N = 18, geo = style === 'bubble' ? new T.IcosahedronGeometry(0.5, 1) : new T.BoxGeometry(0.7, 0.7, 0.7);
  const im = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ transparent: true, opacity: style === 'bubble' ? 0.55 : 0.9 }), N);
  im.frustumCulled = false; im.castShadow = false; im.name = 'trail';
  for (let i = 0; i < N; i++) im.setColorAt(i, new T.Color(cs[i % cs.length]));
  const hist = [], v = new T.Vector3(), m4 = new T.Matrix4(), q = new T.Quaternion(), sc = new T.Vector3(), I = new T.Matrix4();
  let last = 0;
  im.onBeforeRender = () => {
    root.updateWorldMatrix(true, false); const s = root.matrixWorld.getMaxScaleOnAxis();
    v.set(0, 1.6, -0.4).applyMatrix4(root.matrixWorld);
    const now = performance.now();
    if (!hist.length || hist[0].p.distanceTo(v) > 0.35 * s) { hist.unshift({ p: v.clone(), t: now }); if (hist.length > N) hist.pop(); }
    if (now - last > 60 && hist.length && now - hist[0].t > 120) { hist.pop(); last = now; } // fade out while standing still
    im.matrixWorld.copy(I); // draw in world space
    for (let i = 0; i < N; i++) {
      const h = hist[i]; if (!h) { m4.makeScale(0, 0, 0); im.setMatrixAt(i, m4); continue; }
      const k = (1 - i / N) * s * (style === 'spark' ? 0.55 + 0.35 * Math.sin(now / 90 + i) : 0.8);
      q.setFromAxisAngle(sc.set(0.3, 1, 0.2).normalize(), now / 300 + i); m4.compose(h.p, q, sc.set(k, k, k)); im.setMatrixAt(i, m4);
    }
    im.instanceMatrix.needsUpdate = true;
  };
  root.add(im);
}

export const SWIM_STATES = new Set(['swim', 'tread', 'dive']);
const POSES = new Set(['swim', 'tread', 'dive', 'sit', 'recline', 'wave', 'dance', 'tuck']);
export const swimBob = (t, amp = 1) => (Math.sin(t * 2.3) * 0.1 + Math.sin(t * 3.7 + 1) * 0.04) * amp;
export const swimDepth = s => s === 'swim' ? 2.45 : s === 'dive' ? 3.4 : s === 'tread' ? 3.85 : 0;
const PIV = 2.6; // body pivot height (rig units): tilts turn around the hips/chest

// state: 'idle' | 'walk' | 'jump' | 'fall' | 'carry' | 'cheer' | 'slap' | pose states above
export function animatePlayer(ch, state, t, dt) {
  const L = ch.userData.limbs; if (!L) return;
  if (POSES.has(state)) return pose(L, state, t, dt);
  if (L._pose) unpose(L, dt);
  let la = 0, ra = 0, ll = 0, rl = 0, laz = 0, raz = 0, bob = 0, tp = 0;
  if (state === 'walk' || state === 'carry') {
    const w = t * 10, s = Math.sin(w), c = Math.cos(w);
    la = s * 1.15; ra = -s * 1.15; ll = -s * 1.1; rl = s * 1.1; laz = 0.16; raz = -0.16; bob = Math.abs(c) * 0.16; tp = 0.1;
    if (state === 'carry') { la = ra = -Math.PI + 0.2; laz = 0.2; raz = -0.2; }
  } else if (state === 'jump') { const j = Math.sin(t * 9); la = ra = -Math.PI + 0.25 + j * 0.12; laz = 0.35; raz = -0.35; ll = -0.55; rl = 0.25; tp = -0.12; }
  else if (state === 'fall') { const f = Math.sin(t * 14); la = -2.4 + f * 0.5; ra = -2.4 - f * 0.5; laz = 0.9; raz = -0.9; ll = 0.35 + f * 0.4; rl = 0.35 - f * 0.4; }
  else if (state === 'cheer') { const c = Math.sin(t * 10); la = ra = -Math.PI + 0.35 + c * 0.25; bob = Math.abs(c) * 0.35; }
  else if (state === 'slap') { ra = -Math.PI / 2 + Math.sin(t * 30) * 0.6; raz = -0.3; }
  else { la = Math.sin(t * 2) * 0.05; ra = -la; }
  const k = Math.min(1, dt * 15);
  L.larm.rotation.x += (la - L.larm.rotation.x) * k; L.rarm.rotation.x += (ra - L.rarm.rotation.x) * k;
  L.lleg.rotation.x += (ll - L.lleg.rotation.x) * k; L.rleg.rotation.x += (rl - L.rleg.rotation.x) * k;
  L.larm.rotation.z += (laz - L.larm.rotation.z) * k; L.rarm.rotation.z += (raz - L.rarm.rotation.z) * k;
  L.torso.position.y += (L.baseY + bob - L.torso.position.y) * k;
  L.torso.rotation.x += (tp - L.torso.rotation.x) * k;
}
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// ease an angle toward a target along the short way round (so continuous strokes never spin backwards)
const toA = (o, key, v, k) => { o[key] += wrap(v - o[key]) * k; };
function setBody(L, tilt, roll, yaw, lift, k) {
  L._tilt = (L._tilt || 0) + (tilt - (L._tilt || 0)) * k; L._roll = (L._roll || 0) + (roll - (L._roll || 0)) * k;
  L._yaw = (L._yaw || 0) + (yaw - (L._yaw || 0)) * k; L._lift = (L._lift || 0) + (lift - (L._lift || 0)) * k;
  const b = L.body; if (!b) return; b.rotation.set(L._tilt, L._roll, L._yaw);
  // keep the pivot point (0,PIV,0) still while tilting: p = C - R·C  (R·C only depends on the tilt)
  b.position.set(0, PIV - PIV * Math.cos(L._tilt) + L._lift, -PIV * Math.sin(L._tilt));
}
function pose(L, s, t, dt) {
  L._pose = 1;
  const k = Math.min(1, dt * 9), ka = Math.min(1, dt * 18);
  let la = 0, ra = 0, laz = 0, raz = 0, lay = 0, ray = 0, ll = 0, rl = 0, llz = 0, rlz = 0, hx = 0, hy = 0, tilt = 0, roll = 0, yaw = 0, lift = 0, tq = 0;
  if (s === 'swim') {
    const w = t * 5.2; // one full arm cycle ≈ 1.2s
    la = -Math.PI + (w % (Math.PI * 2)); ra = wrap(la + Math.PI);
    const rec = a => Math.max(0, Math.sin(a)); // recovery half (arm over the back) → elbow out
    laz = 0.18 + rec(la) * 0.45; raz = -0.18 - rec(ra) * 0.45;
    ll = Math.sin(t * 15) * 0.38; rl = -ll; llz = -0.05; rlz = 0.05;
    tilt = 1.22; roll = Math.sin(w) * 0.32; hx = -0.75; hy = Math.max(0, Math.sin(w)) * 0.5 * Math.sign(Math.sin(w));
    lift = swimBob(t, 0.6);
  } else if (s === 'tread') {
    const w = t * 3.4, sc = Math.sin(w);
    la = -0.35 + sc * 0.35; ra = -0.35 - sc * 0.35; laz = 1.25 + Math.cos(w) * 0.12; raz = -1.25 - Math.cos(w) * 0.12; lay = sc * 0.4; ray = sc * 0.4;
    ll = -0.55 + Math.sin(t * 3) * 0.35; rl = -0.55 + Math.sin(t * 3 + Math.PI) * 0.35; llz = -0.22 + Math.cos(t * 3) * 0.12; rlz = 0.22 + Math.cos(t * 3 + Math.PI) * 0.12;
    tilt = 0.12; lift = swimBob(t, 1.4); hx = -0.08;
  } else if (s === 'dive') {
    la = ra = -Math.PI + 0.05; laz = -0.16; raz = 0.16; ll = Math.sin(t * 12) * 0.22; rl = -ll;
    tilt = Math.PI * 0.82; roll = Math.sin(t * 1.5) * 0.1; hx = 0.2;
  } else if (s === 'sit' || s === 'recline') {
    ll = rl = -Math.PI / 2 + 0.05; llz = -0.06; rlz = 0.06;
    if (s === 'sit') { la = ra = -0.55 + Math.sin(t * 1.6) * 0.04; laz = 0.12; raz = -0.12; }
    else { la = ra = -2.75; laz = 0.75; raz = -0.75; tilt = -0.62; hx = 0.25; ll = rl = -Math.PI / 2 + 0.62; }
    lift = 0;
  } else if (s === 'wave') {
    ra = -Math.PI + 0.25; raz = -0.35 + Math.sin(t * 12) * 0.45; la = Math.sin(t * 2) * 0.05; hy = 0.15; hx = Math.sin(t * 6) * 0.05;
  } else if (s === 'dance') {
    const w = t * 8, sn = Math.sin(w), up = Math.abs(Math.cos(w * 0.5));
    la = -Math.PI + 0.6 + sn * 0.6; ra = -Math.PI + 0.6 - sn * 0.6; laz = 0.4 + up * 0.3; raz = -0.4 - up * 0.3;
    ll = Math.max(0, sn) * -0.6; rl = Math.max(0, -sn) * -0.6; roll = sn * 0.18; yaw = Math.sin(w * 0.5) * 0.5; lift = up * 0.3; hx = sn * 0.12;
  } else if (s === 'tuck') {
    la = ra = -1.35; laz = -0.45; raz = 0.45; ll = rl = -2.35; tilt = 0.35; lift = 0.6; tq = -0.4; hx = 0.35;
  }
  // continuous strokes need the short-way angle ease; others use a plain ease
  const ak = s === 'swim' ? ka : k;
  toA(L.larm.rotation, 'x', la, ak); toA(L.rarm.rotation, 'x', ra, ak);
  L.larm.rotation.z += (laz - L.larm.rotation.z) * ak; L.rarm.rotation.z += (raz - L.rarm.rotation.z) * ak;
  L.larm.rotation.y += (lay - L.larm.rotation.y) * k; L.rarm.rotation.y += (ray - L.rarm.rotation.y) * k;
  L.lleg.rotation.x += (ll - L.lleg.rotation.x) * ka; L.rleg.rotation.x += (rl - L.rleg.rotation.x) * ka;
  L.lleg.rotation.z += (llz - L.lleg.rotation.z) * k; L.rleg.rotation.z += (rlz - L.rleg.rotation.z) * k;
  L.head.rotation.x += (hx - L.head.rotation.x) * k; L.head.rotation.y += (hy - L.head.rotation.y) * k;
  L.torso.position.y += (L.baseY - L.torso.position.y) * k; L.torso.rotation.x += (tq - L.torso.rotation.x) * k;
  setBody(L, tilt, roll, yaw, lift, k);
}
function unpose(L, dt) { // ease the extra joints back to the classic rest pose, then stop touching them
  const k = Math.min(1, dt * 10);
  for (const p of [L.larm, L.rarm]) { p.rotation.x = wrap(p.rotation.x); p.rotation.y -= p.rotation.y * k; }
  for (const p of [L.lleg, L.rleg]) p.rotation.z -= p.rotation.z * k;
  L.head.rotation.x -= L.head.rotation.x * k; L.head.rotation.y -= L.head.rotation.y * k;
  setBody(L, 0, 0, 0, 0, k);
  if (Math.abs(L._tilt) + Math.abs(L._roll) + Math.abs(L._yaw) + Math.abs(L._lift) + Math.abs(L.lleg.rotation.z) + Math.abs(L.head.rotation.x) < 0.002) {
    for (const p of [L.larm, L.rarm]) p.rotation.y = 0; L.lleg.rotation.z = L.rleg.rotation.z = 0; L.head.rotation.set(0, 0, 0);
    L._tilt = L._roll = L._yaw = L._lift = 0; setBody(L, 0, 0, 0, 0, 1); L._pose = 0;
  }
}
