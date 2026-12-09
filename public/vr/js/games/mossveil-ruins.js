// Mossveil — ruins kit + puzzle objects. makeLevel(G, def) runs def.build(L) and returns the level runtime:
// colliders (static + moving AABBs, cylinders), signals (plates, receivers, levers), gates, timed bridges, push blocks,
// light-beam statues, glyph stones, checkpoints, thorns, talk zones, deep water, exit.
import { T, U, rng, fbm, vnoise, mats, merge, place, jitter, boxUV, rbox, glowTex, runeTex, leafTex, stoneTex, windify } from './mossveil-gfx.js?v=1';

const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // 0:+z 1:+x 2:-z 3:-x
export { DIRS };
function reliefTex() {
  if (reliefTex.t) return reliefTex.t; const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, n, n); g.strokeStyle = '#d8d8d8'; g.lineWidth = 9; g.lineCap = 'round';
  g.strokeRect(14, 14, n - 28, n - 28);
  g.beginPath(); for (let a = 0; a < 18; a += 0.15) { const r = 4 + a * 4.6; g.lineTo(n / 2 + Math.cos(a) * r, n / 2 + Math.sin(a) * r); } g.stroke();
  g.lineWidth = 6; for (let i = 0; i < 4; i++) { const x = i % 2 ? n - 46 : 46, y = i > 1 ? n - 46 : 46; g.beginPath(); g.moveTo(x - 18, y); g.quadraticCurveTo(x, y - 26, x + 18, y); g.quadraticCurveTo(x, y + 26, x - 18, y); g.stroke(); }
  const im = g.getImageData(0, 0, n, n).data, h = new Float32Array(n * n); for (let i = 0; i < n * n; i++) h[i] = im[i * 4] / 255 + fbm((i % n) / n * 16, Math.floor(i / n) / n * 16, 2, 16, 3) * 0.15;
  // blur heights a little
  const h2 = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (let k = -2; k <= 2; k++) s += h[y * n + (x + k + n) % n] + h[((y + k + n) % n) * n + x]; h2[y * n + x] = s / 10; }
  const nc = document.createElement('canvas'); nc.width = nc.height = n; const ng = nc.getContext('2d'), od = ng.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const l = h2[y * n + (x - 1 + n) % n], r = h2[y * n + (x + 1) % n], u = h2[((y - 1 + n) % n) * n + x], d = h2[((y + 1) % n) * n + x]; let nx = (l - r) * 6, ny = (d - u) * 6; const L = Math.hypot(nx, ny, 1); const i = (y * n + x) * 4; od.data[i] = (nx / L * 0.5 + 0.5) * 255; od.data[i + 1] = (ny / L * 0.5 + 0.5) * 255; od.data[i + 2] = (1 / L * 0.5 + 0.5) * 255; od.data[i + 3] = 255; }
  ng.putImageData(od, 0, 0); const t = new T.CanvasTexture(nc); return (reliefTex.t = t);
}
function ivyTex() {
  if (ivyTex.t) return ivyTex.t; const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), r = rng(42);
  for (let v = 0; v < 7; v++) { let x = 20 + v * 36 + r() * 10, y = 0; g.strokeStyle = '#3b2c18'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 0);
    while (y < n) { y += 12; x += (r() - 0.5) * 14; g.lineTo(x, y); } g.stroke();
    for (let y2 = 0; y2 < n; y2 += 7) { const xx = 20 + v * 36 + (r() - 0.5) * 30, s = 6 + r() * 6; g.fillStyle = `rgb(${40 + r() * 40 | 0},${90 + r() * 60 | 0},${30 + r() * 20 | 0})`; g.save(); g.translate(xx, y2); g.rotate(r() * 6.3); g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.8, 0); g.lineTo(0, s * 0.6); g.lineTo(-s * 0.8, 0); g.closePath(); g.fill(); g.restore(); } }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; return (ivyTex.t = t);
}

export function makeLevel(G, def, cb = {}) {
  const M = mats(), root = new T.Group(); G.scene.add(root);
  const r = rng(def.seed || 3);
  const B = { stone: [], clean: [], dark: [], relief: [], ivy: [], brass: [] };
  const boxes = [], cyls = [], plates = [], gates = [], bridges = [], pushes = [], mirrors = [], receivers = [], sources = [], glyphs = [], cps = [], thorns = [], talks = [], deeps = [], levers = [], exits = [], lights = [], updates = [];
  const sig = {};
  const addBox = (x0, y0, z0, x1, y1, z1, o = {}) => { const b = { x0, y0, z0, x1, y1, z1, climb: o.climb || 0, kind: o.kind || 'stone', ref: o.ref || null, solid: o.solid !== false }; boxes.push(b); return b; };
  const L = { def, addBox, M,
    G, T, r, sig, root,
    H: def.height,
    // ---- static architecture ----
    box(x, y, z, w, h, d, o = {}) {
      const g = o.round === false ? boxUV(w, h, d) : rbox(w, h, d, o.bevel ?? 0.07); place(g, x, y + h / 2, z, 0, o.ry || 0, 0); B[o.m || 'stone'].push(g);
      if (o.col !== false) addBox(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, o);
      if (o.climb) L.ivy(x, y, z, w, h, d, o.climb);
    },
    // a wall of individual weathered bricks (one collider)
    wall(x, y, z, w, h, d, o = {}) {
      const along = w >= d, len = along ? w : d, th = along ? d : w; const bh = o.bh || 0.5, bl = o.bl || 1.1;
      const rows = Math.max(1, Math.round(h / bh)), rh = h / rows;
      for (let i = 0; i < rows; i++) {
        const n = Math.max(1, Math.round(len / bl)), bw = len / n, off = (i % 2) * bw * 0.5;
        for (let j = -1; j < n; j++) {
          let a = -len / 2 + j * bw + off, b = a + bw; a = Math.max(a, -len / 2); b = Math.min(b, len / 2); if (b - a < 0.15) continue;
          if (o.broken && i >= rows - 2 && r() < (i === rows - 1 ? 0.45 : 0.2)) continue;
          const c = (a + b) / 2, ww = (b - a) - 0.03, hh = rh - 0.03, dd = th * (0.96 + r() * 0.06);
          const g = boxUV(along ? ww : dd, hh, along ? dd : ww, 2);
          place(g, x + (along ? c : (r() - 0.5) * 0.04), y + i * rh + rh / 2, z + (along ? (r() - 0.5) * 0.04 : c), (r() - 0.5) * 0.03, (r() - 0.5) * 0.04, (r() - 0.5) * 0.03);
          B[o.m || (r() < 0.25 ? 'dark' : 'stone')].push(g);
        }
      }
      if (o.col !== false) addBox(x - w / 2, y, z - d / 2, x + w / 2, y + (o.broken ? h - rh : h), z + d / 2, o);
      if (o.climb) L.ivy(x, y, z, w, h, d, o.climb);
      if (o.relief) { const g = new T.PlaneGeometry(Math.min(2.4, len * 0.6), Math.min(2.4, h * 0.6)); const s = o.relief; if (along) place(g, x, y + h * 0.5, z + s * (d / 2 + 0.02), 0, s > 0 ? 0 : Math.PI, 0); else place(g, x + s * (w / 2 + 0.02), y + h * 0.5, z, 0, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0); B.relief.push(g); }
    },
    // ivy curtain on faces: sides = 'x+','x-','z+','z-' (string, may combine) or true
    ivy(x, y, z, w, h, d, sides) {
      const all = sides === true ? 'x+x-z+z-' : sides;
      const f = (s, nx, nz) => { if (!all.includes(s)) return; const ww = nx ? d : w; const g = new T.PlaneGeometry(ww * 0.92, h * 0.98, 1, 1); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ww / 2.2, uv.getY(i) * h / 2.2);
        place(g, x + nx * (w / 2 + 0.05), y + h / 2, z + nz * (d / 2 + 0.05), 0, Math.atan2(nx, nz), 0); B.ivy.push(g); };
      f('x+', 1, 0); f('x-', -1, 0); f('z+', 0, 1); f('z-', 0, -1);
    },
    floor(x, y, z, w, d, o = {}) { // paving
      const ts = o.tile || 1.2, nx = Math.round(w / ts), nz = Math.round(d / ts);
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { if (o.holes && r() < o.holes) continue; const g = boxUV(w / nx - 0.04, 0.3, d / nz - 0.04, 2); place(g, x - w / 2 + (i + 0.5) * w / nx, y - 0.15 + (r() - 0.5) * 0.04, z - d / 2 + (j + 0.5) * d / nz, (r() - 0.5) * 0.02, 0, (r() - 0.5) * 0.02); B[r() < 0.3 ? 'clean' : 'stone'].push(g); }
      if (o.col !== false) addBox(x - w / 2, y - 0.5, z - d / 2, x + w / 2, y, z + d / 2);
    },
    stairs(x, y, z, dir, n, rise, run, width, o = {}) {
      const [dx, dz] = DIRS[dir];
      for (let i = 0; i < n; i++) { const cx = x + dx * (i + 0.5) * run, cz = z + dz * (i + 0.5) * run, h = (i + 1) * rise + (o.base || 0);
        const w = dx ? run : width, d = dx ? width : run; L.box(cx, y - (o.base || 0), cz, w + 0.02, h, d + 0.02, { m: i % 3 === 1 ? 'clean' : 'stone', bevel: 0.05 }); }
    },
    column(x, y, z, h, rad = 0.45, o = {}) {
      const parts = []; const g = new T.CylinderGeometry(rad, rad * 1.06, h, 20, Math.max(2, Math.round(h * 2)));
      const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)); const k = 1 - 0.05 * Math.max(0, Math.cos(a * 10)) - (vnoise(a * 3, p.getY(i), 0, 5) - 0.5) * 0.06; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
        if (o.broken && p.getY(i) > h / 2 - 0.01) p.setY(i, p.getY(i) - vnoise(a * 2, 0, 0, x) * 0.5); }
      g.computeVertexNormals(); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * h / 2);
      place(g, x, y + h / 2 + 0.3, z); parts.push(g);
      const base = rbox(rad * 2.6, 0.3, rad * 2.6, 0.05); place(base, x, y + 0.15, z); parts.push(base);
      if (!o.broken) { const cap = rbox(rad * 2.7, 0.32, rad * 2.7, 0.05); place(cap, x, y + h + 0.46, z); parts.push(cap); }
      B[o.m || 'clean'].push(...parts);
      const top = y + h + (o.broken ? 0.1 : 0.62); cyls.push({ x, z, r: rad + 0.05, y0: y, y1: top });
      return top;
    },
    arch(x, y, z, ry, span = 4, h = 4.5, o = {}) {
      const th = o.th || 1.1, ax = ry ? 0 : 1, az = ry ? 1 : 0; const pw = 0.9;
      for (const s of [-1, 1]) L.wall(x + ax * s * (span / 2 + pw / 2), y, z + az * s * (span / 2 + pw / 2), ax ? pw : th, h, ax ? th : pw, { bh: 0.55, bl: 0.9 });
      const n = 11, R = span / 2 + pw / 2;
      for (let i = 0; i < n; i++) { const a0 = i / n * Math.PI, a1 = (i + 1) / n * Math.PI, am = (a0 + a1) / 2; const g = boxUV(R * (a1 - a0) - 0.04, pw * 0.85, th, 2);
        g.rotateZ(am + Math.PI / 2); place(g, 0, 0, 0); const cx = Math.cos(am) * R, cy = Math.sin(am) * R;
        g.translate(cx, cy, 0); if (ry) g.rotateY(Math.PI / 2); g.translate(x, y + h, z); B[i === 5 ? 'clean' : 'stone'].push(g); }
      if (o.key) { const k = rbox(0.6, 0.7, th + 0.15, 0.06); place(k, x, y + h + R + 0.05, z, 0, ry ? Math.PI / 2 : 0, 0); B.clean.push(k); }
    },
    rubble(x, z, n = 6, spread = 2) { for (let i = 0; i < n; i++) { const s = 0.2 + r() * 0.5, px = x + (r() - 0.5) * spread * 2, pz = z + (r() - 0.5) * spread * 2; const g = jitter(boxUV(s * 1.4, s, s * 1.1), s * 0.25, i + 3, 2); place(g, px, def.height(px, pz) + s * 0.35, pz, r(), r() * 6, r() * 0.5); B[r() < 0.5 ? 'stone' : 'dark'].push(g); } },
    statue(kind, x, y, z, ry = 0, s = 1) { const g = statueGeo(kind, r); place(g, x, y, z, 0, ry, 0, s); B[kind === 'fox' ? 'clean' : 'stone'].push(g); cyls.push({ x, z, r: 0.95 * s, y0: y, y1: y + (kind === 'turtle' ? 1.2 : 1.0) * s }); },
    // ---- gameplay objects ----
    glyph(x, y, z) { glyphs.push(makeGlyph(root, glyphs.length + (def.glyphBase || 0), x, y, z)); },
    checkpoint(x, z, ry = 0, yy) { const y = yy ?? def.height(x, z); const o = makeLanternPost(root, x, y, z, ry); cps.push(o); cyls.push({ x, z, r: 0.42, y0: y, y1: y + 2.2 }); },
    plate(id, x, y, z) { plates.push(makePlate(root, id, x, y, z)); sig[id] = false; },
    lever(id, x, y, z, ry = 0) { const o = makeLever(root, id, x, y, z, ry); levers.push(o); sig[id] = false; cyls.push({ x, z, r: 0.3, y0: y, y1: y + 1 }); },
    push(x, y, z, s = 1.6) { const o = makePush(root, x, y, z, s); o.box = addBox(x - s / 2, y, z - s / 2, x + s / 2, y + s, z + s / 2, { kind: 'push', ref: o }); pushes.push(o); return o; },
    gate(x, y, z, w, h, d, cond) { const o = makeGate(root, x, y, z, w, h, d, cond); o.box = addBox(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, { kind: 'gate', ref: o }); gates.push(o); },
    // timed bridge: list of [x,y,z,w,d] slabs (y = top). cond rising edge raises them for `time` seconds (0 = stays while cond)
    bridge(slabs, cond, time = 0, o = {}) {
      const br = { cond, time, t: 0, up: 0, k: 0, slabs: [], warn: 0, depth: o.depth || 3.2, latch: !!o.latch, was: false };
      slabs.forEach(([x, y, z, w, d], i) => { const m = new T.Mesh(rbox(w, 0.5, d, 0.08), M.stoneClean); m.castShadow = m.receiveShadow = true; root.add(m);
        const rune = new T.Mesh(new T.PlaneGeometry(w * 0.6, d * 0.6), new T.MeshBasicMaterial({ map: runeTex(i + 3), color: 0x7fe9ff, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false })); rune.rotation.x = -Math.PI / 2; rune.position.y = 0.26; m.add(rune);
        const b = addBox(x - w / 2, y - 0.5, z - d / 2, x + w / 2, y, z + d / 2, { kind: 'bridge' }); br.slabs.push({ m, rune, b, x, y, z, i, ph: r() * 6 }); });
      bridges.push(br);
    },
    mirror(x, y, z, dir) { const o = makeMirror(root, x, y, z, dir); mirrors.push(o); cyls.push({ x, z, r: 0.7, y0: y, y1: y + 2.4 }); },
    source(x, y, z, dir, col = 0xfff1b8) { sources.push({ x, y, z, dir, col }); const m = new T.Mesh(new T.OctahedronGeometry(0.45, 0), new T.MeshStandardMaterial({ color: 0xfff6d8, emissive: col, emissiveIntensity: 3, roughness: 0.2 })); m.position.set(x, y, z); root.add(m); const gl = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: col, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false })); gl.scale.setScalar(3.4); m.add(gl); updates.push((dt, t) => { m.rotation.y = t; m.position.y = y + Math.sin(t * 1.5) * 0.08; });
      const ped = rbox(1, y - def.height(x, z) - 0.4, 1, 0.06); place(ped, x, (y + def.height(x, z) - 0.4) / 2 - 0.0, z); B.clean.push(ped); cyls.push({ x, z, r: 0.55, y0: 0, y1: y - 0.4 }); },
    receiver(id, x, y, z) { receivers.push(makeReceiver(root, id, x, y, z, B)); sig[id] = false; cyls.push({ x, z, r: 0.6, y0: y - 3, y1: y + 0.6 }); },
    thorns(x, z, rad = 1.5) { thorns.push(makeThorns(root, x, z, rad, def.height, r)); },
    talk(x, z, rad, text, o = {}) { talks.push({ x, z, r: rad, text, done: false, need: o.need }); },
    deep(x0, z0, x1, z1, y) { deeps.push({ x0, z0, x1, z1, y }); },
    exit(x, y, z, ry, cond) { exits.push(makeExit(root, x, y, z, ry, cond)); },
    light(x, y, z, col, inten, dist) { const l = new T.PointLight(col, inten, dist, 1.6); l.position.set(x, y, z); root.add(l); lights.push(l); return l; },
    brazier(x, z, lit = true) { const y = def.height(x, z); const g = []; const bowl = new T.CylinderGeometry(0.55, 0.3, 0.45, 12); place(bowl, x, y + 1.25, z); g.push(bowl); const leg = new T.CylinderGeometry(0.14, 0.22, 1.05, 8); place(leg, x, y + 0.52, z); g.push(leg); B.brass.push(...g);
      const fm = new T.SpriteMaterial({ map: glowTex(), color: 0xff9a3a, transparent: true, blending: T.AdditiveBlending, depthWrite: false }); const fl = new T.Sprite(fm); fl.position.set(x, y + 1.85, z); fl.scale.set(1.2, 1.9, 1); root.add(fl);
      const fl2 = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: 0xffdf9a, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); fl2.position.set(x, y + 1.6, z); fl2.scale.set(0.6, 0.9, 1); root.add(fl2);
      const l = lit ? L.light(x, y + 2, z, 0xff9a4a, 14, 14) : null; updates.push((dt, t) => { const f = 0.8 + Math.sin(t * 11 + x) * 0.1 + Math.sin(t * 23 + z) * 0.1; if (l) l.intensity = 16 * f; fl.scale.set(1.1 * f, 1.9 * f, 1); fl2.material.rotation = Math.sin(t * 3) * 0.2; });
      cyls.push({ x, z, r: 0.55, y0: y, y1: y + 1.5 }); },
    mushrooms(x, z, n = 8, spread = 2) { for (let i = 0; i < n; i++) { const px = x + (r() - 0.5) * spread * 2, pz = z + (r() - 0.5) * spread * 2, s = 0.5 + r() * 0.9, y = def.height(px, pz); mush.push([px, y, pz, s]); } },
  };
  const mush = [];
  def.build(L);
  // ---- flush merged static geometry ----
  const st = stoneTex();
  const relief = new T.MeshStandardMaterial({ map: st.map, normalMap: reliefTex(), roughness: 0.9, color: 0xbdb5a4, normalScale: new T.Vector2(1.6, 1.6) });
  const ivyM = windify(new T.MeshStandardMaterial({ map: ivyTex(), alphaTest: 0.5, side: T.DoubleSide, roughness: 0.8 }), 6, 0.05, 0.02);
  const MM = { stone: M.stone, clean: M.stoneClean, dark: M.stoneDark, relief, ivy: ivyM, brass: new T.MeshStandardMaterial({ color: 0x7a5a30, roughness: 0.45, metalness: 0.85 }) };
  for (const k in B) { if (!B[k].length) continue; const g = merge(B[k]); const m = new T.Mesh(g, MM[k]); m.castShadow = k !== 'relief'; m.receiveShadow = true; root.add(m); }
  if (mush.length) { // glowing mushrooms (instanced caps + stems)
    const capG = new T.SphereGeometry(0.16, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2); capG.scale(1, 0.6, 1); capG.translate(0, 0.22, 0);
    const stG = new T.CylinderGeometry(0.035, 0.05, 0.24, 6); stG.translate(0, 0.12, 0);
    const cap = new T.InstancedMesh(capG, new T.MeshStandardMaterial({ color: 0x9ff7ff, emissive: 0x38d6e8, emissiveIntensity: 1.6, roughness: 0.4 }), mush.length), stm = new T.InstancedMesh(stG, new T.MeshStandardMaterial({ color: 0xe8f2e0, emissive: 0x2a6060, emissiveIntensity: 0.4 }), mush.length);
    const m4 = new T.Matrix4(), q = new T.Quaternion(); mush.forEach(([x, y, z, s], i) => { q.setFromEuler(new T.Euler((r() - 0.5) * 0.3, r() * 6, (r() - 0.5) * 0.3)); m4.compose(new T.Vector3(x, y, z), q, new T.Vector3(s, s, s)); cap.setMatrixAt(i, m4); stm.setMatrixAt(i, m4); }); root.add(cap, stm);
  }
  // ---- beam visuals ----
  const beamGeo = new T.CylinderGeometry(1, 1, 1, 8, 1, true); beamGeo.translate(0, 0.5, 0); beamGeo.rotateX(Math.PI / 2);
  const beamMat = new T.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false, fog: false });
  const coreMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false, fog: false });
  const segs = []; for (let i = 0; i < 12; i++) { const a = new T.Mesh(beamGeo, beamMat), b = new T.Mesh(beamGeo, coreMat); a.visible = b.visible = false; root.add(a, b); const hit = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: 0xffe3a0, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); hit.visible = false; hit.scale.setScalar(2.2); root.add(hit); segs.push({ a, b, hit }); }
  let beamPath = []; let beamDirty = true;
  function traceBeams() {
    beamPath = []; for (const rc of receivers) rc.lit = false;
    for (const s of sources) {
      let x = s.x, z = s.z, y = s.y, d = s.dir, from = null;
      for (let bounce = 0; bounce < 10; bounce++) {
        const [dx, dz] = DIRS[d]; let best = 60, hitObj = null;
        for (const m of mirrors) { if (m === from) continue; const t = (m.x - x) * dx + (m.z - z) * dz; if (t <= 0.1 || t >= best) continue; const px = x + dx * t, pz = z + dz * t; if (Math.hypot(px - m.x, pz - m.z) < 0.6) { best = t; hitObj = m; } }
        for (const rc of receivers) { const t = (rc.x - x) * dx + (rc.z - z) * dz; if (t <= 0.1 || t >= best) continue; if (Math.hypot(x + dx * t - rc.x, z + dz * t - rc.z) < 0.6) { best = t; hitObj = rc; } }
        for (const b of boxes) { if (!b.solid || y < b.y0 || y > b.y1 || b.kind === 'bridge') continue; // slab test in XZ
          let t0 = 0, t1 = best; for (const [o, dd, lo, hi] of [[x, dx, b.x0, b.x1], [z, dz, b.z0, b.z1]]) { if (Math.abs(dd) < 1e-6) { if (o < lo || o > hi) { t0 = 1e9; } } else { let a = (lo - o) / dd, c = (hi - o) / dd; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); } }
          if (t0 <= t1 && t0 > 0.05 && t0 < best) { best = t0; hitObj = null; } }
        beamPath.push([x, y, z, x + dx * best, y, z + dz * best]);
        if (hitObj && hitObj.kind === 'mirror' && hitObj.settled) { x = hitObj.x; z = hitObj.z; d = hitObj.dir; from = hitObj; hitObj.lit = true; continue; }
        if (hitObj && hitObj.kind === 'recv') hitObj.lit = true;
        break;
      }
    }
    for (const rc of receivers) sig[rc.id] = rc.lit || rc.latched;
    segs.forEach((s, i) => { const p = beamPath[i]; s.a.visible = s.b.visible = s.hit.visible = !!p; if (!p) return; const len = Math.hypot(p[3] - p[0], p[5] - p[2]); s.a.position.set(p[0], p[1], p[2]); s.b.position.set(p[0], p[1], p[2]); s.a.lookAt(p[3], p[4], p[5]); s.b.lookAt(p[3], p[4], p[5]); s.a.scale.set(0.12, 0.12, len); s.b.scale.set(0.035, 0.035, len); s.hit.position.set(p[3], p[4], p[5]); });
  }
  // ---- runtime ----
  const LV = {
    def, root, boxes, cyls, plates, gates, bridges, pushes, mirrors, receivers, glyphs, cps, thorns, talks, deeps, levers, exits, sig, lights,
    get beam() { return beamPath; },
    dirtyBeam() { beamDirty = true; },
    cond(c) { if (!c) return true; if (typeof c === 'function') return c(sig); return c.every(id => sig[id]); },
    update(dt, t, hero, ev) {
      for (const u of updates) u(dt, t);
      // plates: hero or any push block on top
      for (const p of plates) {
        let on = Math.hypot(hero.x - p.x, hero.z - p.z) < 0.95 && Math.abs(hero.y - p.y) < 0.5 && hero.grounded;
        for (const b of pushes) if (Math.hypot(b.x - p.x, b.z - p.z) < 0.7 && Math.abs(b.y - p.y) < 0.6) on = true;
        if (on && !sig[p.id]) ev('plate', p); sig[p.id] = on; p.k += ((on ? 1 : 0) - p.k) * Math.min(1, dt * 10); p.top.position.y = 0.12 - p.k * 0.08; p.ring.material.opacity = 0.25 + p.k * 0.75;
      }
      for (const l of levers) { if (l.pulse > 0) { l.pulse -= dt; sig[l.id] = true; } else sig[l.id] = false; l.arm.rotation.x += ((l.pulse > 0 ? 0.7 : -0.7) - l.arm.rotation.x) * Math.min(1, dt * 8); }
      // mirrors (smooth turn; beam only reflects when settled)
      for (const m of mirrors) { const want = m.dir * Math.PI / 2; const d = Math.atan2(Math.sin(want - m.rot), Math.cos(want - m.rot)); m.rot += d * Math.min(1, dt * 7); m.g.rotation.y = m.rot; const s = Math.abs(d) < 0.03; if (s !== m.settled) { m.settled = s; beamDirty = true; } m.disc.material.emissiveIntensity = m.lit ? 2.2 + Math.sin(t * 6) * 0.3 : 0.15; }
      if (beamDirty || (t * 4 | 0) !== LV._bt) { LV._bt = t * 4 | 0; beamDirty = false; const before = receivers.map(x => x.lit); traceBeams(); receivers.forEach((rc, i) => { if (rc.lit && !before[i]) { rc.latched = true; sig[rc.id] = true; ev('recv', rc); } }); }
      for (const rc of receivers) { rc.k += ((rc.lit || rc.latched ? 1 : 0) - rc.k) * Math.min(1, dt * 3); rc.crystal.material.emissiveIntensity = 0.3 + rc.k * 3; rc.crystal.rotation.y += dt * (0.3 + rc.k * 2); rc.glow.material.opacity = rc.k * 0.9; }
      for (const g of gates) { const open = LV.cond(g.cond); if (open && !g.open) ev('gate', g); g.open = open; g.k += ((open ? 1 : 0) - g.k) * Math.min(1, dt * 1.4); const dy = -g.h * 0.98 * g.k; g.mesh.position.y = g.y + g.h / 2 + dy + (g.k > 0.02 && g.k < 0.98 ? (Math.random() - 0.5) * 0.02 : 0); g.box.y1 = g.y + g.h + dy; g.box.solid = g.k < 0.9; g.runes.material.opacity = 0.2 + g.k * 0.8; }
      for (const br of bridges) {
        const c = LV.cond(br.cond);
        if (br.time) { if (c && !br.was) { br.t = br.time; ev('bridge', br); } if (br.t > 0) br.t -= dt; br.was = c; br.up = br.t > 0 ? 1 : 0; br.warn = br.t > 0 && br.t < 2.5 ? 1 : 0; }
        else { if (c && !br.up) ev('bridge', br); br.up = c || (br.latch && br.up) ? 1 : 0; }
        br.k += (br.up - br.k) * Math.min(1, dt * 2.4);
        for (const s of br.slabs) { const lag = Math.max(0, Math.min(1, br.k * (1 + s.i * 0.12) - s.i * 0.06)); const dy = -br.depth * (1 - lag) + (br.warn ? Math.sin(t * 30 + s.i) * 0.03 : 0);
          s.m.position.set(s.x, s.y - 0.25 + dy, s.z); s.b.y1 = s.y + dy; s.b.y0 = s.y - 0.5 + dy; s.b.solid = lag > 0.6; s.rune.material.opacity = lag * (br.warn ? 0.5 + Math.sin(t * 14) * 0.5 : 0.8); }
      }
      for (const g of glyphs) if (!g.got) { g.g.rotation.y = t * 0.8 + g.ph; g.g.position.y = g.y + Math.sin(t * 1.8 + g.ph) * 0.12; }
      for (const e of exits) { const on = LV.cond(e.cond); e.k += ((on ? 1 : 0) - e.k) * Math.min(1, dt * 1.5); e.veil.material.opacity = e.k * (0.55 + Math.sin(t * 2) * 0.1); e.veil.material.uniforms && (e.veil.material.uniforms.uT.value = t); e.on = on; }
      for (const c of cps) { c.k += ((c.lit ? 1 : 0) - c.k) * Math.min(1, dt * 3); c.flame.material.opacity = c.k * (0.8 + Math.sin(t * 13 + c.x) * 0.15); c.fm.emissiveIntensity = c.k * 2.5; }
      for (const p of pushes) { if (p.anim) { p.anim.t += dt / p.anim.d; const k = Math.min(1, p.anim.t), e = k * k * (3 - 2 * k); p.x = p.anim.x0 + (p.anim.x1 - p.anim.x0) * e; p.z = p.anim.z0 + (p.anim.z1 - p.anim.z0) * e; p.y = p.anim.y0 + (p.anim.y1 - p.anim.y0) * e; if (k >= 1) p.anim = null; }
        const s = p.s; p.box.x0 = p.x - s / 2; p.box.x1 = p.x + s / 2; p.box.z0 = p.z - s / 2; p.box.z1 = p.z + s / 2; p.box.y0 = p.y; p.box.y1 = p.y + s; p.mesh.position.set(p.x, p.y + s / 2, p.z); p.rune.material.opacity = p.anim ? 0.9 : 0.35 + Math.sin(t * 2) * 0.1; }
    },
    dispose() { if (LV.x && LV.x.dispose) LV.x.dispose(); G.scene.remove(root); root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); },
  };
  if (def.extras) LV.x = def.extras(L, LV);
  return LV;
}

// ---------- statues of original creatures ----------
function statueGeo(kind, r) {
  const P = [];
  const add = (g, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => { place(g, x, y, z, rx, ry, rz, sx, sy, sz); P.push(g); };
  const sph = (rad, ws = 14, hs = 10) => jitter(new T.SphereGeometry(rad, ws, hs), rad * 0.06, 5, 3);
  add(rbox(1.7, 0.9, 1.7, 0.08), 0, 0.45, 0); add(rbox(1.9, 0.18, 1.9, 0.05), 0, 0.99, 0);
  if (kind === 'owlstag') { // antlered owl
    add(sph(0.72), 0, 1.95, 0, 0, 0, 0, 1, 1.25, 0.92);
    for (const s of [-1, 1]) { add(sph(0.36), s * 0.62, 1.95, -0.05, 0, 0, s * 0.18, 0.75, 1.55, 1.25); add(sph(0.12, 8, 6), s * 0.25, 1.1, 0.35, 0, 0, 0, 1.4, 0.6, 1.4); }
    add(sph(0.55), 0, 2.98, 0.05, 0, 0, 0, 1.12, 0.95, 1);
    for (const s of [-1, 1]) { add(new T.TorusGeometry(0.17, 0.05, 6, 14), s * 0.22, 3.02, 0.48); add(sph(0.11, 8, 6), s * 0.22, 3.02, 0.47); }
    add(new T.ConeGeometry(0.09, 0.28, 6), 0, 2.84, 0.56, Math.PI / 2 + 0.3, 0, 0);
    for (const s of [-1, 1]) { const b = new T.CylinderGeometry(0.035, 0.07, 1.0, 5); add(b, s * 0.48, 3.75, 0, 0, 0, -s * 0.5);
      for (let k = 0; k < 3; k++) add(new T.CylinderGeometry(0.02, 0.045, 0.42, 4), s * (0.45 + k * 0.12), 3.6 + k * 0.2, 0.06, 0.3, 0, s * (0.6 - k * 0.5)); }
  } else if (kind === 'turtle') { // mossback turtle-dragon
    add(new T.SphereGeometry(1.15, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0, 1.05, 0, 0, 0, 0, 1.15, 0.75, 1.4);
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28, d = i ? 0.75 : 0; add(new T.CylinderGeometry(0.28, 0.32, 0.12, 6), Math.cos(a) * d, 1.85 - (i ? 0.2 : 0), Math.sin(a) * d * 1.2, Math.sin(a) * 0.35 * (i ? 1 : 0), 0, -Math.cos(a) * 0.3 * (i ? 1 : 0)); }
    add(sph(0.38), 0, 1.45, 1.75, 0, 0, 0, 0.9, 0.8, 1.3); add(new T.CylinderGeometry(0.22, 0.32, 0.6, 8), 0, 1.25, 1.35, 1.1, 0, 0);
    for (const s of [-1, 1]) { add(new T.ConeGeometry(0.08, 0.5, 5), s * 0.2, 1.8, 1.6, -0.6, 0, s * 0.3); add(new T.CylinderGeometry(0.2, 0.25, 0.4, 7), s * 0.95, 1.15, 0.85); add(new T.CylinderGeometry(0.2, 0.25, 0.4, 7), s * 0.95, 1.15, -0.85); add(sph(0.06, 6, 4), s * 0.17, 1.55, 2.05); }
    add(new T.ConeGeometry(0.18, 0.9, 6), 0, 1.15, -1.75, -Math.PI / 2 - 0.2, 0, 0);
  } else { // vellfox: tall-eared guardian fox, sitting
    add(sph(0.55), 0, 1.75, -0.1, -0.25, 0, 0, 1, 1.35, 1);
    add(sph(0.36), 0, 1.75, 0.32, 0, 0, 0, 1, 1.2, 0.8);
    add(sph(0.42), 0, 2.75, 0.18, 0, 0, 0, 1, 0.95, 1);
    add(new T.ConeGeometry(0.2, 0.55, 6), 0, 2.65, 0.62, Math.PI / 2, 0, 0, 1, 1, 0.9);
    for (const s of [-1, 1]) { add(new T.ConeGeometry(0.16, 0.75, 4), s * 0.24, 3.35, 0.1, 0, 0, -s * 0.18); add(new T.CylinderGeometry(0.1, 0.12, 0.7, 6), s * 0.24, 1.42, 0.48); add(sph(0.07, 6, 4), s * 0.16, 2.85, 0.5); }
    const tail = new T.TorusGeometry(0.55, 0.16, 8, 16, Math.PI * 1.2); add(tail, 0.25, 1.32, -0.2, Math.PI / 2, 0, 0.6);
  }
  return merge(P);
}
function makeGlyph(root, idx, x, y, z) {
  const g = new T.Group(); g.position.set(x, y, z); root.add(g);
  const st = new T.Mesh(rbox(0.62, 0.8, 0.16, 0.06), mats().stoneClean); st.castShadow = true; g.add(st);
  const rm = new T.MeshStandardMaterial({ map: runeTex(idx), color: 0x000000, emissive: 0x7fffe0, emissiveMap: runeTex(idx), emissiveIntensity: 2.2, transparent: true, depthWrite: false });
  for (const s of [-1, 1]) { const f = new T.Mesh(new T.PlaneGeometry(0.5, 0.5), rm); f.position.z = s * 0.085; f.rotation.y = s < 0 ? Math.PI : 0; g.add(f); }
  const gl = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: 0x8affd8, transparent: true, opacity: 0.6, depthWrite: false, blending: T.AdditiveBlending })); gl.scale.setScalar(2); g.add(gl);
  const col = new T.Mesh(new T.CylinderGeometry(0.3, 0.6, 7, 10, 1, true), new T.MeshBasicMaterial({ color: 0x7fffe0, transparent: true, opacity: 0.08, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false })); col.position.y = 3.2; g.add(col);
  return { g, idx, x, y, z, got: false, ph: idx * 1.7 };
}
function makeLanternPost(root, x, y, z, ry) {
  const M = mats(), P = [];
  const add = (geo, px, py, pz, rx = 0, rry = 0) => { place(geo, px, py, pz, rx, rry, 0); P.push(geo); };
  add(rbox(0.9, 0.3, 0.9, 0.05), 0, 0.15, 0); add(new T.CylinderGeometry(0.2, 0.26, 1.1, 6), 0, 0.85, 0); add(rbox(0.75, 0.15, 0.75, 0.04), 0, 1.45, 0);
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) add(boxUV(0.1, 0.5, 0.1), a * 0.27, 1.77, b * 0.27);
  add(new T.ConeGeometry(0.7, 0.5, 4), 0, 2.27, 0, 0, Math.PI / 4); add(new T.SphereGeometry(0.1, 8, 6), 0, 2.56, 0);
  const g = merge(P); const m = new T.Mesh(g, M.stone); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; root.add(m);
  const fm = new T.MeshStandardMaterial({ color: 0xffe0a0, emissive: 0xff9a3a, emissiveIntensity: 0, roughness: 0.4 });
  const core = new T.Mesh(new T.SphereGeometry(0.14, 10, 8), fm); core.position.set(x, y + 1.77, z); root.add(core);
  const flame = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: 0xffb35a, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending })); flame.position.set(x, y + 1.8, z); flame.scale.setScalar(1.6); root.add(flame);
  return { x, y, z, lit: false, k: 0, flame, fm };
}
function makePlate(root, id, x, y, z) {
  const g = new T.Group(); g.position.set(x, y, z); root.add(g);
  const base = new T.Mesh(new T.CylinderGeometry(1.0, 1.08, 0.12, 24), mats().stoneDark); base.position.y = 0.04; base.receiveShadow = true; g.add(base);
  const top = new T.Mesh(new T.CylinderGeometry(0.82, 0.86, 0.14, 24), mats().stoneClean); top.position.y = 0.12; top.castShadow = top.receiveShadow = true; g.add(top);
  const ring = new T.Mesh(new T.RingGeometry(0.55, 0.72, 32), new T.MeshBasicMaterial({ color: 0x7fe9ff, transparent: true, opacity: 0.25, blending: T.AdditiveBlending, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.075; top.add(ring);
  return { id, x, y, z, k: 0, top, ring };
}
function makeLever(root, id, x, y, z, ry) {
  const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; root.add(g);
  const b = new T.Mesh(rbox(0.7, 0.5, 0.5, 0.05), mats().stoneClean); b.position.y = 0.25; b.castShadow = true; g.add(b);
  const arm = new T.Group(); arm.position.y = 0.5; g.add(arm);
  const st = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.9, 6), mats().wood); st.position.y = 0.45; arm.add(st);
  const kn = new T.Mesh(new T.SphereGeometry(0.12, 10, 8), mats().brass); kn.position.y = 0.92; arm.add(kn);
  return { id, x, y, z, arm, pulse: 0, kind: 'lever' };
}
function makePush(root, x, y, z, s) {
  const m = new T.Mesh(rbox(s, s, s, 0.09, 1.6), mats().stone); m.castShadow = m.receiveShadow = true; root.add(m);
  const rm = new T.MeshBasicMaterial({ map: runeTex(5), color: 0x7fe9ff, transparent: true, opacity: 0.4, blending: T.AdditiveBlending, depthWrite: false });
  const rune = new T.Group(); for (let i = 0; i < 4; i++) { const p = new T.Mesh(new T.PlaneGeometry(s * 0.6, s * 0.6), rm); const a = i * Math.PI / 2; p.position.set(Math.sin(a) * (s / 2 + 0.01), 0, Math.cos(a) * (s / 2 + 0.01)); p.rotation.y = a; rune.add(p); } m.add(rune); rune.material = rm;
  return { mesh: m, rune: { material: rm }, x, y, z, s, anim: null, kind: 'push', x0: x, z0: z, y0: y };
}
function makeGate(root, x, y, z, w, h, d, cond) {
  const M = mats(); const mesh = new T.Mesh(rbox(w, h, d, 0.08, 2), M.stoneDark); mesh.castShadow = mesh.receiveShadow = true; mesh.position.set(x, y + h / 2, z); root.add(mesh);
  const runes = new T.Mesh(new T.PlaneGeometry(Math.min(w, d) > 0.8 ? 1 : Math.max(w, d) * 0.5, Math.min(1.4, h * 0.5)), new T.MeshBasicMaterial({ map: runeTex(9), color: 0x7fe9ff, transparent: true, opacity: 0.2, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
  if (w >= d) runes.position.z = d / 2 + 0.02; else { runes.position.x = w / 2 + 0.02; runes.rotation.y = Math.PI / 2; } mesh.add(runes);
  const r2 = runes.clone(); if (w >= d) r2.position.z = -d / 2 - 0.02; else r2.position.x = -w / 2 - 0.02; mesh.add(r2);
  return { mesh, runes, x, y, z, w, h, d, cond, k: 0, open: false };
}
function makeMirror(root, x, y, z, dir) {
  const M = mats(), g = new T.Group(); g.position.set(x, y, z); root.add(g);
  const P = []; const add = (geo, px, py, pz, rx = 0, ry = 0, rz = 0, s = 1) => { place(geo, px, py, pz, rx, ry, rz, s); P.push(geo); };
  add(new T.CylinderGeometry(0.75, 0.85, 0.45, 18), 0, 0.22, 0);
  add(jitter(new T.SphereGeometry(0.42, 12, 10), 0.03, 3), 0, 1.0, 0, 0, 0, 0, 1); P[P.length - 1].scale(1, 1.3, 0.9);
  add(jitter(new T.SphereGeometry(0.32, 12, 10), 0.02, 4), 0, 1.68, 0.02);
  for (const s of [-1, 1]) { add(new T.TorusGeometry(0.1, 0.035, 6, 10), s * 0.13, 1.72, 0.29); add(new T.CylinderGeometry(0.03, 0.05, 0.6, 5), s * 0.28, 2.1, 0, 0, 0, -s * 0.5); add(new T.CylinderGeometry(0.02, 0.035, 0.28, 4), s * 0.42, 2.18, 0.05, 0.3, 0, -s * 0.9); add(new T.CylinderGeometry(0.09, 0.07, 0.55, 6), s * 0.3, 1.18, 0.32, -1.2, 0, s * 0.3); }
  const body = new T.Mesh(merge(P), M.stoneClean); body.castShadow = true; g.add(body);
  const discM = new T.MeshStandardMaterial({ color: 0xd9b26a, metalness: 1, roughness: 0.15, emissive: 0xffd88a, emissiveIntensity: 0.15 });
  const disc = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 0.06, 28), discM); disc.rotation.x = Math.PI / 2; disc.position.set(0, 1.25, 0.62); disc.castShadow = true; g.add(disc);
  const rim = new T.Mesh(new T.TorusGeometry(0.43, 0.04, 6, 28), mats().brass); rim.position.copy(disc.position); g.add(rim);
  const arrow = new T.Mesh(new T.ConeGeometry(0.16, 0.4, 4), new T.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false })); arrow.rotation.x = Math.PI / 2; arrow.position.set(0, 0.48, 0.95); g.add(arrow);
  return { g, disc, x, y, z, dir, rot: dir * Math.PI / 2, settled: true, lit: false, kind: 'mirror' };
}
function makeReceiver(root, id, x, y, z, B) {
  const ped = new T.CylinderGeometry(0.45, 0.6, 1.0, 8); place(ped, x, y - 1.0, z); B.clean.push(ped);
  const crystal = new T.Mesh(new T.OctahedronGeometry(0.42, 0), new T.MeshStandardMaterial({ color: 0xbff6ff, emissive: 0x6fe8ff, emissiveIntensity: 0.3, roughness: 0.1, metalness: 0.1, flatShading: true })); crystal.scale.y = 1.6; crystal.position.set(x, y, z); root.add(crystal);
  const glow = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: 0x8ff0ff, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false })); glow.scale.setScalar(3.5); crystal.add(glow);
  return { id, x, y, z, crystal, glow, k: 0, lit: false, latched: false, kind: 'recv' };
}
function makeThorns(root, x, z, rad, H, r) {
  const parts = [];
  for (let i = 0; i < Math.round(rad * rad * 6); i++) { const a = r() * 6.28, d = Math.sqrt(r()) * rad, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, h = 0.5 + r() * 0.9;
    const c = new T.CylinderGeometry(0.02, 0.06, h, 4); c.translate(0, h / 2, 0); place(c, px, H(px, pz), pz, (r() - 0.5) * 1.2, r() * 6, (r() - 0.5) * 1.2); parts.push(c);
    for (let k = 0; k < 3; k++) { const s = new T.ConeGeometry(0.025, 0.14, 3); s.rotateZ(Math.PI / 2); s.translate(0.06, h * (0.3 + k * 0.25), 0); place(s, px, H(px, pz), pz, 0, r() * 6, 0); parts.push(s); } }
  const m = new T.Mesh(merge(parts), new T.MeshStandardMaterial({ color: 0x4a2a3a, roughness: 0.6 })); m.castShadow = true; root.add(m);
  const berries = new T.InstancedMesh(new T.SphereGeometry(0.05, 6, 4), new T.MeshStandardMaterial({ color: 0xd23a6a, emissive: 0x501020, roughness: 0.3 }), 12); const m4 = new T.Matrix4();
  for (let i = 0; i < 12; i++) { const a = r() * 6.28, d = r() * rad, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; m4.makeTranslation(px, H(px, pz) + 0.3 + r() * 0.6, pz); berries.setMatrixAt(i, m4); } root.add(berries);
  return { x, z, r: rad };
}
function makeExit(root, x, y, z, ry, cond) {
  const veilM = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    uniforms: { uT: { value: 0 }, opacity: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uT, opacity; varying vec2 vUv; void main(){ vec2 p = vUv - vec2(0.5, 0.35); float r = length(p * vec2(1.0, 0.8));
      float sw = sin(atan(p.y, p.x) * 6.0 + uT * 1.5 - r * 18.0) * 0.5 + 0.5; float a = smoothstep(0.62, 0.1, r) * (0.45 + sw * 0.55);
      gl_FragColor = vec4(mix(vec3(0.5,1.0,0.85), vec3(1.0,0.95,0.7), sw) * a * opacity * 1.6, 1.0); }` });
  Object.defineProperty(veilM, 'opacity', { get() { return veilM.uniforms.opacity.value; }, set(v) { if (veilM.uniforms) veilM.uniforms.opacity.value = v; } });
  const veil = new T.Mesh(new T.PlaneGeometry(3.6, 5), veilM); veil.position.set(x, y + 2.5, z); veil.rotation.y = ry; root.add(veil);
  const l = new T.PointLight(0x9fffe0, 0, 10, 1.8); l.position.set(x, y + 2, z); root.add(l);
  return { x, y, z, ry, cond, veil, k: 0, on: false, light: l };
}
