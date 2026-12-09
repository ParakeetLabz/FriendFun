// Mossveil — living world: terrain, instanced forest (4 tree types), grass that follows the hero, ferns, rocks, flowers,
// water + waterfall, god rays, motes, fireflies, butterflies, birds, deer.
import { T, U, rng, fbm, vnoise, barkTex, leafTex, groundTex, waterNormalTex, glowTex, rayTex, windify, mats, merge, place, jitter } from './mossveil-gfx.js?v=1';

const GC = {}; // geometry cache across chapters
const v3 = (x, y, z) => new T.Vector3(x, y, z);
// ---------- tree geometry ----------
function trunkGeo(h, r0, r1, flare, seed, lean = 0) {
  const R = 12, S = 14, pos = [], uv = [], idx = [], r = rng(seed);
  const circ = 2 * Math.PI * r0;
  for (let j = 0; j <= S; j++) {
    const y = h * Math.pow(j / S, 1.25), tt = y / h;
    for (let i = 0; i <= R; i++) {
      const a = i / R * Math.PI * 2; let rad = r0 + (r1 - r0) * tt;
      const f = Math.max(0, 1 - y / (h * 0.16)); rad += f * f * r0 * flare * (0.75 + 0.45 * Math.max(0, Math.sin(a * 5 + seed)));
      rad *= 0.9 + vnoise(a * 2.1, y * 0.6, 0, seed) * 0.22;
      const lx = Math.sin(tt * 2.2 + seed) * lean * tt * h * 0.06;
      pos.push(Math.cos(a) * rad + lx, y, Math.sin(a) * rad); uv.push(i / R * Math.max(1, Math.round(circ / 1.2)), y / 1.6);
    }
  }
  for (let j = 0; j < S; j++) for (let i = 0; i < R; i++) { const a = j * (R + 1) + i, b = a + R + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function branch(from, dir, len, r0) {
  const g = new T.CylinderGeometry(r0 * 0.35, r0, len, 6, 3); g.translate(0, len / 2, 0);
  const q = new T.Quaternion().setFromUnitVectors(v3(0, 1, 0), dir.clone().normalize()); g.applyQuaternion(q); g.translate(from.x, from.y, from.z);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * len / 1.6); return g;
}
function cards(center, size, n, r, canopyC, outward = 0.6) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const g = new T.PlaneGeometry(size, size, 1, 1);
    g.rotateY(r() * Math.PI); g.rotateX((r() - 0.5) * 1.4); g.rotateZ((r() - 0.5) * 0.8);
    g.translate(center.x + (r() - 0.5) * size * 0.4, center.y + (r() - 0.5) * size * 0.3, center.z + (r() - 0.5) * size * 0.4);
    const p = g.attributes.position, nn = g.attributes.normal;
    for (let k = 0; k < p.count; k++) { const d = v3(p.getX(k) - canopyC.x, (p.getY(k) - canopyC.y) * 0.8 + outward, p.getZ(k) - canopyC.z).normalize(); nn.setXYZ(k, d.x, d.y, d.z); }
    out.push(g);
  }
  return out;
}
function treeType(kind) {
  if (GC['t' + kind]) return GC['t' + kind];
  const r = rng(kind.length * 31 + 5), wood = [], leaves = [];
  let h;
  if (kind === 'pine') {
    h = 17; wood.push(trunkGeo(h, 0.42, 0.06, 0.6, 3));
    const cc = v3(0, h * 0.55, 0);
    for (let j = 0; j < 9; j++) { const y = h * (0.28 + j * 0.08), rad = (1 - j / 9) * 4.2 + 0.6, n = 7 - (j >> 1);
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + j; const g = new T.PlaneGeometry(rad * 1.25, rad * 0.9); g.translate(0, -rad * 0.2, 0); g.rotateX(-Math.PI / 2 + 0.55); g.translate(0, 0, rad * 0.45); g.rotateY(a); g.translate(0, y, 0);
        const p = g.attributes.position, nn = g.attributes.normal; for (let k = 0; k < p.count; k++) { const d = v3(p.getX(k), (p.getY(k) - cc.y) * 0.3 + 1.2, p.getZ(k)).normalize(); nn.setXYZ(k, d.x, d.y, d.z); } leaves.push(g); } }
  } else if (kind === 'birch') {
    h = 13; wood.push(trunkGeo(h, 0.26, 0.08, 0.4, 7, 1));
    const cc = v3(0, h * 0.72, 0);
    for (let i = 0; i < 6; i++) { const y = h * (0.5 + r() * 0.35), a = r() * 6.28, d = v3(Math.cos(a), 0.9 + r() * 0.6, Math.sin(a)); const len = 2 + r() * 1.6; wood.push(branch(v3(0, y, 0), d, len, 0.09)); const tip = v3(0, y, 0).addScaledVector(d.normalize(), len); leaves.push(...cards(tip, 2.6, 3, r, cc)); }
    for (let i = 0; i < 8; i++) leaves.push(...cards(v3((r() - 0.5) * 3, h * (0.62 + r() * 0.35), (r() - 0.5) * 3), 2.4, 2, r, cc));
  } else if (kind === 'giant') {
    h = 28; wood.push(trunkGeo(h * 0.75, 1.9, 0.7, 1.6, 11));
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + r() * 0.4; const d = v3(Math.cos(a), -0.35, Math.sin(a)); const g = branch(v3(Math.cos(a) * 1.2, 2.2, Math.sin(a) * 1.2), d, 4.5 + r() * 2, 0.75); wood.push(g); }
    const cc = v3(0, h * 0.78, 0);
    for (let i = 0; i < 9; i++) { const y = h * (0.5 + r() * 0.2), a = i / 9 * 6.28 + r(), d = v3(Math.cos(a), 0.55 + r() * 0.4, Math.sin(a)); const len = 7 + r() * 4; wood.push(branch(v3(0, y, 0), d, len, 0.55)); const tip = v3(0, y, 0).addScaledVector(d.normalize(), len); leaves.push(...cards(tip, 6.5, 6, r, cc)); }
    for (let i = 0; i < 10; i++) leaves.push(...cards(v3((r() - 0.5) * 10, h * (0.78 + r() * 0.2), (r() - 0.5) * 10), 6, 4, r, cc));
  } else { // oak (broad) / beech variants share
    h = kind === 'beech' ? 19 : 14; const r0 = kind === 'beech' ? 0.48 : 0.62;
    wood.push(trunkGeo(h * 0.7, r0, r0 * 0.45, 1.1, kind === 'beech' ? 5 : 9));
    const cc = v3(0, h * 0.68, 0);
    const nb = kind === 'beech' ? 6 : 7;
    for (let i = 0; i < nb; i++) { const y = h * (0.38 + r() * 0.3), a = i / nb * 6.28 + r() * 0.5, d = v3(Math.cos(a), 0.45 + r() * 0.6, Math.sin(a)); const len = 3 + r() * 2.5; wood.push(branch(v3(0, y, 0), d, len, r0 * 0.45)); const tip = v3(0, y, 0).addScaledVector(d.normalize(), len); leaves.push(...cards(tip, 3.6, 4, r, cc)); }
    for (let i = 0; i < 12; i++) { const a = r() * 6.28, rr = Math.sqrt(r()) * 4; leaves.push(...cards(v3(Math.cos(a) * rr, h * (0.62 + r() * 0.32), Math.sin(a) * rr), 3.4, 2, r, cc)); }
  }
  const out = { wood: merge(wood), leaves: merge(leaves), h };
  return (GC['t' + kind] = out);
}
const LEAFK = { oak: 'oak', beech: 'oak', birch: 'birch', pine: 'pine', giant: 'oak' };
function treeMats(kind, lk) {
  const k = 'm' + kind + lk; if (GC[k]) return GC[k];
  const b = barkTex(kind === 'birch' ? 'birch' : 'oak');
  const wood = windify(new T.MeshStandardMaterial({ map: b.map, normalMap: b.normal, roughness: 0.95, color: kind === 'birch' ? 0xe8e4dc : 0xa08a78 }), 30, 0.05, 0);
  const leaf = windify(new T.MeshStandardMaterial({ map: leafTex(lk), alphaTest: 0.45, side: T.DoubleSide, roughness: 0.75, color: 0xffffff }), treeType(kind).h, kind === 'giant' ? 0.18 : 0.3, 0.05);
  return (GC[k] = { wood, leaf });
}

// ---------- grass / ferns / flowers ----------
function grassClump() {
  if (GC.grass) return GC.grass; const r = rng(77), pos = [], col = [], nor = [], idx = []; let v = 0;
  for (let b = 0; b < 9; b++) {
    const a = r() * 6.28, ox = (r() - 0.5) * 0.45, oz = (r() - 0.5) * 0.45, hh = 0.35 + r() * 0.45, w = 0.04 + r() * 0.03, bend = 0.15 + r() * 0.25, ca = Math.cos(a), sa = Math.sin(a);
    const dk = 0.8 + r() * 0.4;
    for (let s = 0; s <= 3; s++) { const t = s / 3, y = hh * t, off = bend * t * t, ww = w * (1 - t * 0.85);
      for (const side of [-1, 1]) { pos.push(ox + ca * off + -sa * ww * side, y, oz + sa * off + ca * ww * side); nor.push(ca * 0.3, 0.9, sa * 0.3); const c0 = [0.11, 0.2, 0.05], c1 = [0.42, 0.58, 0.18]; col.push((c0[0] + (c1[0] - c0[0]) * t) * dk, (c0[1] + (c1[1] - c0[1]) * t) * dk, (c0[2] + (c1[2] - c0[2]) * t) * dk); } }
    for (let s = 0; s < 3; s++) { const q = v + s * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } v += 8;
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return (GC.grass = g);
}
function fernGeo() {
  if (GC.fern) return GC.fern; const r = rng(5), parts = [];
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28 + r() * 0.4, L = 0.9 + r() * 0.5; const g = new T.PlaneGeometry(0.42, L, 1, 6); g.translate(0, L / 2, 0);
    const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const y = p.getY(k), t = y / L; p.setXYZ(k, p.getX(k), Math.sin(t * 1.9) * L * 0.55, (1 - Math.cos(t * 1.9)) * L * 0.42 + t * 0.25); }
    g.rotateY(a); g.computeVertexNormals(); const n = g.attributes.normal; for (let k = 0; k < n.count; k++) { n.setXYZ(k, n.getX(k) * 0.3, 0.95, n.getZ(k) * 0.3); } parts.push(g); }
  return (GC.fern = merge(parts));
}
function flowerGeo() {
  if (GC.flower) return GC.flower; const parts = [];
  const st = new T.CylinderGeometry(0.012, 0.015, 0.32, 3); st.translate(0, 0.16, 0); parts.push(st);
  for (let i = 0; i < 5; i++) { const p = new T.CircleGeometry(0.05, 5); p.scale(1, 1.8, 1); p.translate(0, 0.07, 0); p.rotateX(-Math.PI / 2 + 0.35); p.rotateY(i / 5 * 6.28); p.translate(0, 0.32, 0); parts.push(p); }
  const c = new T.SphereGeometry(0.03, 6, 4); c.translate(0, 0.33, 0); parts.push(c);
  const g = merge(parts); const cnt = g.attributes.position.count, col = new Float32Array(cnt * 3);
  for (let i = 0; i < cnt; i++) { const y = g.attributes.position.getY(i); const v = y < 0.3 ? [0.2, 0.4, 0.1] : [1, 1, 1]; col.set(v, i * 3); }
  g.setAttribute('color', new T.BufferAttribute(col, 3)); return (GC.flower = g);
}
function butterflyTex() {
  if (GC.bft) return GC.bft; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.beginPath(); g.ellipse(22, 22, 20, 16, -0.5, 0, 7); g.ellipse(18, 46, 13, 12, 0.4, 0, 7); g.fill();
  g.fillStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.ellipse(22, 22, 20, 16, -0.5, 0, 7); g.stroke(); g.beginPath(); g.arc(24, 18, 4, 0, 7); g.fill();
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return (GC.bft = t);
}

// ---------- the world ----------
export function buildWorld(G, lv) {
  const Q = G.Q, scene = G.scene, root = new T.Group(); scene.add(root);
  const upd = []; const rnd = rng(lv.seed || 9);
  const H = lv.height, size = lv.size || 180;
  // terrain
  {
    const seg = Q.terrSeg, g = new T.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, col = new Float32Array(p.count * 3), uv = g.attributes.uv;
    const cx = lv.center ? lv.center[0] : 0, cz = lv.center ? lv.center[1] : 0;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + cx, z = p.getZ(i) + cz; const y = H(x, z); p.setXYZ(i, x, y, z); uv.setXY(i, x / 3.2, z / 3.2);
      const pm = lv.pathMask ? lv.pathMask(x, z) : 0, wet = lv.wetMask ? lv.wetMask(x, z) : 0;
      const n = fbm(x * 0.05, z * 0.05, 3, 0, 61), n2 = vnoise(x * 0.3, z * 0.3, 0, 63);
      let c = lv.groundTint || [0.62, 0.78, 0.42];
      c = [c[0] * (0.75 + n * 0.5), c[1] * (0.78 + n * 0.4), c[2] * (0.75 + n2 * 0.4)];
      const dirt = [0.62, 0.5, 0.36]; c = c.map((v, k) => v + (dirt[k] - v) * pm);
      c = c.map(v => v * (1 - wet * 0.55));
      col.set(c, i * 3);
    }
    g.setAttribute('color', new T.BufferAttribute(col, 3)); g.computeVertexNormals();
    const gt = groundTex();
    const m = new T.MeshStandardMaterial({ map: gt.map, normalMap: gt.normal, vertexColors: true, roughness: 0.96, normalScale: new T.Vector2(1.2, 1.2) });
    const mesh = new T.Mesh(g, m); mesh.receiveShadow = true; root.add(mesh);
  }
  const ok = (x, z, clear = 1.2) => lv.vegOK ? lv.vegOK(x, z, clear) : true;
  // trees
  const trees = []; const colliders = [];
  const mix = lv.trees || { oak: 60, beech: 30, birch: 25, pine: 20, giant: 3 };
  const lk = lv.leaf || 'oak';
  const _m = new T.Matrix4(), _q = new T.Quaternion(), _s = new T.Vector3(), _p = new T.Vector3(), _c = new T.Color();
  for (const kind in mix) {
    const want = Math.round(mix[kind] * (kind === 'giant' ? 1 : Q.trees)); if (!want) continue;
    const tt = treeType(kind), tm = treeMats(kind, kind === 'pine' ? 'pine' : kind === 'birch' ? 'birch' : (LEAFK[kind] === 'oak' ? lk : LEAFK[kind]));
    const ring = lv.ringTrees ? Math.round(want * 0.6) : 0;
    const wim = new T.InstancedMesh(tt.wood, tm.wood, want + ring), lim = new T.InstancedMesh(tt.leaves, tm.leaf, want + ring);
    let n = 0, tries = 0;
    const put = (x, z, s) => { const y = H(x, z) - 0.15; _q.setFromAxisAngle(v3(0, 1, 0), rnd() * 6.28); _m.compose(_p.set(x, y, z), _q, _s.set(s, s * (0.9 + rnd() * 0.25), s)); wim.setMatrixAt(n, _m); lim.setMatrixAt(n, _m);
      _c.setHSL(0.24 + (rnd() - 0.5) * 0.07, 0.35 + rnd() * 0.3, 0.42 + rnd() * 0.25); if (lk === 'gold') _c.setHSL(0.08 + rnd() * 0.06, 0.6, 0.5 + rnd() * 0.15); lim.setColorAt(n, _c); n++; };
    const fixed = (lv.fixedTrees || []).filter(f => f[0] === kind);
    for (const f of fixed) { if (n >= want) break; put(f[1], f[2], f[3] || 1); colliders.push({ x: f[1], z: f[2], r: (kind === 'giant' ? 2.2 : 0.6) * (f[3] || 1) }); }
    while (n < want && tries++ < want * 40) {
      const x = (lv.center?.[0] || 0) + (rnd() - 0.5) * size * 0.86, z = (lv.center?.[1] || 0) + (rnd() - 0.5) * size * 0.86;
      if (fbm(x * 0.03, z * 0.03, 2, 0, kind.length) < (lv.treeThresh || 0.38)) continue;
      const cl = kind === 'giant' ? 9 : 3.2; if (!ok(x, z, cl)) continue;
      const s = (kind === 'giant' ? 0.8 : 0.75) + rnd() * 0.5; put(x, z, s); colliders.push({ x, z, r: (kind === 'giant' ? 2.1 : kind === 'birch' ? 0.35 : 0.55) * s });
    }
    for (let i = 0; i < ring && n < want + ring; i++) { // dense background ring for depth
      const a = rnd() * 6.28, d = size * (0.47 + rnd() * 0.1); const x = (lv.center?.[0] || 0) + Math.cos(a) * d, z = (lv.center?.[1] || 0) + Math.sin(a) * d; put(x, z, 1 + rnd() * 0.6);
    }
    wim.count = lim.count = n; wim.castShadow = lim.castShadow = !!Q.shadow; wim.receiveShadow = lim.receiveShadow = true;
    if (lim.instanceColor) lim.instanceColor.needsUpdate = true;
    wim.instanceMatrix.needsUpdate = lim.instanceMatrix.needsUpdate = true; wim.computeBoundingSphere(); lim.computeBoundingSphere();
    root.add(wim, lim); trees.push(wim, lim);
  }
  // ferns
  {
    const nF = Math.round((lv.ferns ?? 260) * Q.ferns), fm = windify(new T.MeshStandardMaterial({ map: leafTex('fern'), alphaTest: 0.5, side: T.DoubleSide, roughness: 0.8 }), 1.2, 0.08, 0.03);
    const im = new T.InstancedMesh(fernGeo(), fm, nF); let n = 0, tries = 0;
    while (n < nF && tries++ < nF * 30) { const x = (lv.center?.[0] || 0) + (rnd() - 0.5) * size * 0.8, z = (lv.center?.[1] || 0) + (rnd() - 0.5) * size * 0.8; if (!ok(x, z, 0.8) || fbm(x * 0.08, z * 0.08, 2, 0, 3) < 0.42) continue;
      const s = 0.7 + rnd() * 0.9; _q.setFromAxisAngle(v3(0, 1, 0), rnd() * 6.28); _m.compose(_p.set(x, H(x, z) - 0.05, z), _q, _s.set(s, s, s)); im.setMatrixAt(n, _m); _c.setHSL(0.26 + rnd() * 0.05, 0.5, 0.45 + rnd() * 0.2); im.setColorAt(n, _c); n++; }
    im.count = n; im.receiveShadow = true; im.castShadow = Q.shadowMap > 1024; root.add(im);
  }
  // rocks / boulders
  {
    const nR = lv.rocks ?? 50, g = jitter(new T.IcosahedronGeometry(1, 2), 0.45, 4, 1.1); const im = new T.InstancedMesh(g, mats().rock, nR); let n = 0, tries = 0;
    while (n < nR && tries++ < nR * 30) { const x = (lv.center?.[0] || 0) + (rnd() - 0.5) * size * 0.85, z = (lv.center?.[1] || 0) + (rnd() - 0.5) * size * 0.85; if (!ok(x, z, 1.5)) continue;
      const s = 0.3 + Math.pow(rnd(), 3) * 1.8; _q.setFromEuler(new T.Euler(rnd(), rnd() * 6, rnd())); _m.compose(_p.set(x, H(x, z) - s * 0.3, z), _q, _s.set(s * (1 + rnd() * 0.6), s * 0.7, s)); im.setMatrixAt(n, _m); n++; if (s > 0.9) colliders.push({ x, z, r: s * 0.9 }); }
    for (const b of lv.boulders || []) { if (n >= nR) break; _q.setFromEuler(new T.Euler(b[3] || 0, b[4] || 0, 0)); _m.compose(_p.set(b[0], b[1], b[2]), _q, _s.set(b[5], b[6] ?? b[5] * 0.8, b[7] ?? b[5])); im.setMatrixAt(n++, _m); }
    im.count = n; im.castShadow = im.receiveShadow = !!Q.shadow; root.add(im);
  }
  // grass + flowers that follow the hero (deterministic cells)
  const gm = windify(new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.85, color: lv.grassTint || 0xffffff }), 0.8, 0.14, 0);
  const R = Q.grassR, step = Q.grassStep, maxG = Math.ceil(Math.PI * R * R / (step * step) * 1.05);
  const gim = new T.InstancedMesh(grassClump(), gm, maxG); gim.receiveShadow = true; gim.frustumCulled = false; root.add(gim);
  const fim = new T.InstancedMesh(flowerGeo(), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: T.DoubleSide }), Math.ceil(maxG / 8)); fim.frustumCulled = false; root.add(fim);
  const fcols = lv.flowerCols || [0xf4f1e6, 0xe9c74a, 0x9fb7ff, 0xf29fc1, 0xd7a2ff];
  let gc = null;
  function regrass(px, pz) {
    gc = [px, pz]; let n = 0, f = 0; const x0 = Math.floor((px - R) / step), x1 = Math.ceil((px + R) / step), z0 = Math.floor((pz - R) / step), z1 = Math.ceil((pz + R) / step);
    for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
      const hx = vnoise(gx * 7.31, gz * 3.17, 0, 91), hz = vnoise(gx * 5.11, gz * 9.7, 0, 93);
      const x = (gx + hx) * step, z = (gz + hz) * step, d = Math.hypot(x - px, z - pz); if (d > R) continue;
      if (lv.grassOK && !lv.grassOK(x, z)) continue;
      const dens = fbm(x * 0.07, z * 0.07, 2, 0, 95); if (dens < (lv.grassThresh ?? 0.3)) continue;
      const edge = Math.min(1, (R - d) / 4), s = (0.7 + dens * 0.9) * edge * (lv.grassScale || 1);
      _q.setFromAxisAngle(v3(0, 1, 0), hx * 12); _m.compose(_p.set(x, H(x, z) - 0.03, z), _q, _s.set(s, s * (0.8 + hz * 0.6), s));
      if (n < maxG) gim.setMatrixAt(n++, _m);
      if (((gx * 31 + gz * 17) & 7) === 0 && dens > 0.45 && f < fim.instanceMatrix.count) { _m.compose(_p.set(x + 0.2, H(x, z), z + 0.1), _q, _s.set(edge, edge * (0.8 + hx * 0.5), edge)); fim.setMatrixAt(f, _m); fim.setColorAt(f, _c.set(fcols[(gx * 7 + gz * 3 & 0xffff) % fcols.length])); f++; }
    }
    gim.count = n; fim.count = f; gim.instanceMatrix.needsUpdate = fim.instanceMatrix.needsUpdate = true; if (fim.instanceColor) fim.instanceColor.needsUpdate = true;
  }
  // water
  const waters = [];
  const wn = waterNormalTex();
  function waterMat(flow = [0.02, 0.05], tint = 0x16403c, op = 0.84) {
    const m = new T.MeshStandardMaterial({ color: tint, roughness: 0.04, metalness: 0.05, normalMap: wn, normalScale: new T.Vector2(0.5, 0.5), transparent: true, opacity: op, envMapIntensity: 1.3 });
    m.onBeforeCompile = sh => { sh.uniforms.uTime = U.time; sh.uniforms.uFlow = { value: new T.Vector2(flow[0], flow[1]) };
      sh.fragmentShader = 'uniform float uTime; uniform vec2 uFlow;\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>', `
        vec3 mapN = texture2D( normalMap, vNormalMapUv + uFlow * uTime ).xyz * 2.0 - 1.0;
        vec3 mapN2 = texture2D( normalMap, vNormalMapUv * 0.47 - uFlow.yx * uTime * 0.6 + 0.3 ).xyz * 2.0 - 1.0;
        mapN = normalize(vec3((mapN.xy + mapN2.xy) * normalScale, 1.0));
        normal = normalize( tbn * mapN );`); };
    m.customProgramCacheKey = () => 'water' + flow.join(); return m;
  }
  for (const w of lv.water || []) {
    let g;
    if (w.pts) { // ribbon along polyline
      const pos = [], uv = [], idx = []; let acc = 0;
      for (let i = 0; i < w.pts.length; i++) { const p = w.pts[i], q = w.pts[Math.min(i + 1, w.pts.length - 1)], o = w.pts[Math.max(i - 1, 0)]; const dx = q[0] - o[0], dz = q[1] - o[1], L = Math.hypot(dx, dz) || 1; const nx = -dz / L, nz = dx / L; if (i) acc += Math.hypot(p[0] - w.pts[i - 1][0], p[1] - w.pts[i - 1][1]);
        pos.push(p[0] + nx * w.w, w.y, p[1] + nz * w.w, p[0] - nx * w.w, w.y, p[1] - nz * w.w); uv.push(0, acc / 6, w.w / 3, acc / 6); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
    } else { g = new T.PlaneGeometry(w.sx || w.r * 2, w.sz || w.r * 2, 1, 1); g.rotateX(-Math.PI / 2); g.translate(w.x, w.y, w.z); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w.sx || w.r * 2) / 6, uv.getY(i) * (w.sz || w.r * 2) / 6); }
    const m = new T.Mesh(g, waterMat(w.flow || (w.pts ? [0, -0.06] : [0.01, 0.012]), w.tint, w.op)); m.receiveShadow = true; m.renderOrder = 1; root.add(m); waters.push(w);
  }
  // waterfall(s)
  const falls = [];
  for (const f of lv.falls || []) {
    const g = new T.PlaneGeometry(f.w, f.y0 - f.y1, 8, 16); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); const t = 0.5 - y / (f.y0 - f.y1); p.setZ(i, Math.sin(t * Math.PI * 0.5) * 1.4 * t + Math.sin(p.getX(i) * 1.3) * 0.15); } g.computeVertexNormals();
    const mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, fog: true,
      uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { uTime: { value: 0 }, uCol: { value: new T.Color(f.col || 0xdff3f2) } }]),
      vertexShader: '#include <fog_pars_vertex>\nvarying vec2 vUv; void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}',
      fragmentShader: `#include <fog_pars_fragment>
        uniform float uTime; uniform vec3 uCol; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(41.3,289.1))) * 43758.5); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec2 q = vec2(vUv.x * 14.0, vUv.y * 3.0 + uTime * 2.4); float s = n(q) * 0.6 + n(q * vec2(2.3, 1.7) + 3.1) * 0.4;
          float streak = smoothstep(0.35, 0.85, s); float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
          float a = (0.42 + streak * 0.5) * edge * smoothstep(0.0, 0.06, 1.0 - vUv.y);
          vec3 c = mix(uCol * 0.7, vec3(1.0), streak * 0.8);
          gl_FragColor = vec4(c * 1.15, a);
          #include <fog_fragment>
        }` });
    const m = new T.Mesh(g, mat); m.position.set(f.x, (f.y0 + f.y1) / 2, f.z); m.rotation.y = f.ry || 0; root.add(m);
    // foam + mist sprites at the base
    const foam = []; const gt = glowTex();
    for (let i = 0; i < 10; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: gt, color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false })); s.userData.ph = rnd() * 6; s.userData.ox = (rnd() - 0.5) * f.w; root.add(s); foam.push(s); }
    falls.push({ f, mat, foam });
  }
  // god rays (merged crossed planes along the sun direction)
  let rays = null;
  if (lv.rays && lv.rays.length) {
    const parts = [], sd = G.sunDir.clone(); if (sd.y < 0.15) sd.set(0.35, 0.8, 0.3); sd.normalize();
    const q = new T.Quaternion().setFromUnitVectors(v3(0, 1, 0), sd);
    for (const r of lv.rays) { const len = r[3] || 34, w = r[4] || 3.5; for (let k = 0; k < 3; k++) { const g = new T.PlaneGeometry(w, len); g.translate(0, len / 2, 0); g.rotateY(k / 3 * Math.PI); g.applyQuaternion(q); g.translate(r[0], r[1] ?? H(r[0], r[2]), r[2]); parts.push(g); } }
    const m = new T.MeshBasicMaterial({ map: rayTex(), color: lv.rayCol || 0xfff0c0, transparent: true, opacity: lv.rayOp || 0.11, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false });
    rays = new T.Mesh(merge(parts), m); root.add(rays);
  }
  // motes (drift near the hero) + fireflies
  function points(n, col, size, add = true) {
    const g = new T.BufferGeometry(), pos = new Float32Array(n * 3), cc = new Float32Array(n * 3); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(cc, 3));
    const m = new T.PointsMaterial({ size, map: glowTex(), vertexColors: true, transparent: true, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending, color: col });
    const p = new T.Points(g, m); p.frustumCulled = false; root.add(p); return { p, pos, cc, n, seed: Array.from({ length: n }, () => [rnd(), rnd(), rnd(), rnd()]) };
  }
  const motes = points(Q.motes, lv.moteCol || 0xfff2c8, 0.12);
  const ff = lv.fireflies ? points(Math.round(Q.ff * lv.fireflies), 0xd8ff8a, 0.5) : null;
  // butterflies (2 instanced wing sets)
  const bfN = lv.butterflies ?? 10; let bf = null;
  if (bfN) {
    const wg = new T.PlaneGeometry(0.22, 0.22); wg.translate(0.11, 0, 0); wg.rotateX(-Math.PI / 2);
    const wm = new T.MeshStandardMaterial({ map: butterflyTex(), transparent: true, alphaTest: 0.3, side: T.DoubleSide, roughness: 0.6 });
    const Lw = new T.InstancedMesh(wg, wm, bfN), Rw = new T.InstancedMesh(wg, wm, bfN); Rw.scale.x = 1; root.add(Lw, Rw); Lw.frustumCulled = Rw.frustumCulled = false;
    const cols = [0xff9a3c, 0x66b8ff, 0xffe066, 0xffffff, 0xc58bff];
    for (let i = 0; i < bfN; i++) { _c.set(cols[i % cols.length]); Lw.setColorAt(i, _c); Rw.setColorAt(i, _c); }
    bf = { Lw, Rw, n: bfN, s: Array.from({ length: bfN }, () => ({ a: rnd() * 6.28, r: 2 + rnd() * 6, h: 0.6 + rnd() * 1.2, sp: 0.3 + rnd() * 0.4, ph: rnd() * 6 })) };
  }
  // birds (circling silhouettes)
  let birds = null;
  if (lv.birds) {
    const n = lv.birds, bm = new T.MeshStandardMaterial({ color: 0x3a3128, roughness: 0.8 });
    const bodyG = new T.CapsuleGeometry(0.12, 0.4, 3, 6); bodyG.rotateX(Math.PI / 2);
    const wingG = new T.PlaneGeometry(0.9, 0.32); wingG.translate(0.45, 0, 0); wingG.rotateX(-Math.PI / 2);
    const B = new T.InstancedMesh(bodyG, bm, n), WL = new T.InstancedMesh(wingG, new T.MeshStandardMaterial({ color: 0x3a3128, side: T.DoubleSide, roughness: 0.8 }), n), WR = new T.InstancedMesh(wingG, WL.material, n);
    for (const m of [B, WL, WR]) { m.frustumCulled = false; root.add(m); }
    birds = { B, WL, WR, n, s: Array.from({ length: n }, (_, i) => ({ cx: (rnd() - 0.5) * 60, cz: (rnd() - 0.5) * 60, r: 14 + rnd() * 20, h: 26 + rnd() * 14, sp: 0.15 + rnd() * 0.1, ph: rnd() * 6, dir: rnd() < 0.5 ? 1 : -1 })) };
  }
  // deer
  const deer = [];
  for (const d of lv.deer || []) deer.push(makeDeer(root, d[0], d[1], H, rnd));
  // ---- per-frame ----
  const tmpM = new T.Matrix4(), e = new T.Euler();
  const W = {
    root, colliders, trees, waters, regrass,
    update(dt, t, hero, cam) {
      if (!gc || Math.hypot(hero.x - gc[0], hero.z - gc[1]) > 2.5) regrass(hero.x, hero.z);
      for (const fl of falls) { fl.mat.uniforms.uTime.value = t; for (const s of fl.foam) { const k = (t * 0.7 + s.userData.ph) % 1; s.position.set(fl.f.x + Math.cos(fl.f.ry || 0) * s.userData.ox, fl.f.y1 + k * 2.2, fl.f.z + 1 + k * 0.8 - Math.sin(fl.f.ry || 0) * s.userData.ox); s.scale.setScalar(1.2 + k * 3); s.material.opacity = 0.4 * (1 - k); } }
      if (rays) rays.material.opacity = (lv.rayOp || 0.11) * (0.8 + Math.sin(t * 0.5) * 0.2);
      // motes: wrap in a box around the hero
      const mp = motes.pos, B = 14;
      for (let i = 0; i < motes.n; i++) { const s = motes.seed[i]; let x = s[0] * B * 2 + Math.sin(t * 0.3 + s[3] * 9) * 1.2, y = (s[1] * 7 + t * 0.12 * (s[2] - 0.3)) % 7, z = s[2] * B * 2 + Math.cos(t * 0.27 + s[0] * 7) * 1.2;
        x = ((x - hero.x) % (B * 2) + B * 3) % (B * 2) - B + hero.x; z = ((z - hero.z) % (B * 2) + B * 3) % (B * 2) - B + hero.z; if (y < 0) y += 7;
        mp[i * 3] = x; mp[i * 3 + 1] = H(x, z) + 0.3 + y; mp[i * 3 + 2] = z; const tw = 0.4 + 0.6 * Math.max(0, Math.sin(t * 1.5 + s[3] * 20)); motes.cc[i * 3] = motes.cc[i * 3 + 1] = motes.cc[i * 3 + 2] = tw; }
      motes.p.geometry.attributes.position.needsUpdate = motes.p.geometry.attributes.color.needsUpdate = true;
      if (ff) { const fp = ff.pos; const A = lv.ffArea || [hero.x, hero.z, 30];
        for (let i = 0; i < ff.n; i++) { const s = ff.seed[i]; const cx = (lv.ffArea ? A[0] : 0) + (s[0] - 0.5) * A[2] * 2, cz = (lv.ffArea ? A[1] : 0) + (s[1] - 0.5) * A[2] * 2;
          const x = cx + Math.sin(t * (0.2 + s[2] * 0.3) + s[3] * 9) * 2.5, z = cz + Math.cos(t * (0.17 + s[3] * 0.3) + s[2] * 7) * 2.5;
          fp[i * 3] = x; fp[i * 3 + 1] = H(x, z) + 0.6 + s[2] * 2.6 + Math.sin(t * 0.8 + s[0] * 10) * 0.4; fp[i * 3 + 2] = z;
          const b = Math.pow(Math.max(0, Math.sin(t * (1.1 + s[1]) + s[3] * 30)), 3); ff.cc[i * 3] = b * 0.85; ff.cc[i * 3 + 1] = b; ff.cc[i * 3 + 2] = b * 0.45; }
        ff.p.geometry.attributes.position.needsUpdate = ff.p.geometry.attributes.color.needsUpdate = true; }
      if (bf) { for (let i = 0; i < bf.n; i++) { const s = bf.s[i]; s.a += s.sp * dt; const x = hero.x + Math.cos(s.a + s.ph) * s.r + Math.sin(t * 0.7 + s.ph) * 2, z = hero.z + Math.sin(s.a * 1.3 + s.ph) * s.r, y = H(x, z) + s.h + Math.sin(t * 3 + s.ph) * 0.3;
          const yaw = s.a + Math.PI / 2, fl = Math.sin(t * 18 + s.ph) * 1.1; e.set(0, yaw, fl); tmpM.makeRotationFromEuler(e).setPosition(x, y, z); bf.Rw.setMatrixAt(i, tmpM); e.set(0, yaw + Math.PI, -fl); tmpM.makeRotationFromEuler(e); tmpM.setPosition(x, y, z); bf.Lw.setMatrixAt(i, tmpM); }
        bf.Lw.instanceMatrix.needsUpdate = bf.Rw.instanceMatrix.needsUpdate = true; }
      if (birds) { for (let i = 0; i < birds.n; i++) { const s = birds.s[i]; const a = t * s.sp * s.dir + s.ph; const x = s.cx + Math.cos(a) * s.r, z = s.cz + Math.sin(a) * s.r, y = s.h + Math.sin(t * 0.5 + s.ph) * 1.5;
          const yaw = -a * s.dir + (s.dir > 0 ? Math.PI : 0); const fl = Math.sin(t * 7 + s.ph) * 0.7 * (Math.sin(t * 0.6 + s.ph) > -0.2 ? 1 : 0.1);
          e.set(0, yaw, 0); tmpM.makeRotationFromEuler(e).setPosition(x, y, z); birds.B.setMatrixAt(i, tmpM); e.set(0, yaw, fl); tmpM.makeRotationFromEuler(e).setPosition(x, y, z); birds.WR.setMatrixAt(i, tmpM); e.set(0, yaw + Math.PI, -fl); tmpM.makeRotationFromEuler(e).setPosition(x, y, z); birds.WL.setMatrixAt(i, tmpM); }
        for (const m of [birds.B, birds.WL, birds.WR]) m.instanceMatrix.needsUpdate = true; }
      for (const d of deer) d.update(dt, t, hero);
    },
    dispose() { scene.remove(root); root.traverse(o => { if (o.geometry && !Object.values(GC).includes(o.geometry)) o.geometry.dispose(); }); },
  };
  return W;
}

// gentle deer: graze, wander, trot away from the hero, then calm down
function makeDeer(root, x, z, H, rnd) {
  const g = new T.Group(); root.add(g);
  const fur = new T.MeshStandardMaterial({ color: 0x8a5a34, roughness: 0.85 }), pale = new T.MeshStandardMaterial({ color: 0xe8d8c0, roughness: 0.9 }), dark = new T.MeshStandardMaterial({ color: 0x2a1c12, roughness: 0.5 });
  const M = (geo, m, px, py, pz, p = g) => { const o = new T.Mesh(geo, m); o.position.set(px, py, pz); o.castShadow = true; p.add(o); return o; };
  const body = M(new T.CapsuleGeometry(0.32, 0.9, 4, 10), fur, 0, 1.05, 0); body.rotation.x = Math.PI / 2; body.scale.set(1, 1, 0.9);
  M(new T.SphereGeometry(0.22, 8, 6), pale, 0, 1.0, -0.55).scale.set(1, 1.1, 0.6);
  const neck = new T.Group(); neck.position.set(0, 1.25, 0.5); g.add(neck);
  const nk = M(new T.CylinderGeometry(0.12, 0.18, 0.7, 8), fur, 0, 0.3, 0.05, neck); nk.rotation.x = 0.45;
  const head = new T.Group(); head.position.set(0, 0.62, 0.2); neck.add(head);
  M(new T.SphereGeometry(0.17, 10, 8), fur, 0, 0, 0, head).scale.set(0.9, 0.9, 1.3);
  M(new T.SphereGeometry(0.09, 8, 6), fur, 0, -0.05, 0.22, head).scale.set(1, 0.8, 1.3);
  M(new T.SphereGeometry(0.035, 6, 4), dark, 0, -0.03, 0.34, head);
  for (const s of [-1, 1]) { M(new T.SphereGeometry(0.03, 6, 4), dark, s * 0.11, 0.05, 0.12, head); const ear = M(new T.ConeGeometry(0.06, 0.2, 6), fur, s * 0.14, 0.14, -0.05, head); ear.rotation.z = -s * 1.0; }
  const legs = [];
  for (const [lx, lz] of [[-0.18, 0.42], [0.18, 0.42], [-0.18, -0.45], [0.18, -0.45]]) { const p = new T.Group(); p.position.set(lx, 0.95, lz); g.add(p); M(new T.CylinderGeometry(0.06, 0.04, 0.95, 6), fur, 0, -0.47, 0, p); M(new T.CylinderGeometry(0.045, 0.05, 0.1, 6), dark, 0, -0.93, 0, p); legs.push(p); }
  const tail = M(new T.SphereGeometry(0.08, 6, 5), pale, 0, 1.15, -0.62);
  const S = { x, z, yaw: rnd() * 6.28, tx: x, tz: z, mode: 'graze', tm: 2 + rnd() * 3, ph: 0, home: [x, z], sp: 0 };
  return { g, update(dt, t, hero) {
    const dh = Math.hypot(hero.x - S.x, hero.z - S.z);
    if (dh < 7 && S.mode !== 'flee') { S.mode = 'flee'; const a = Math.atan2(S.x - hero.x, S.z - hero.z); S.tx = S.x + Math.sin(a) * 14; S.tz = S.z + Math.cos(a) * 14; S.tm = 3; }
    S.tm -= dt;
    if (S.tm < 0) { if (S.mode === 'graze') { S.mode = 'walk'; const a = rnd() * 6.28; S.tx = S.home[0] + Math.sin(a) * 8; S.tz = S.home[1] + Math.cos(a) * 8; S.tm = 6; } else { S.mode = 'graze'; S.tm = 3 + rnd() * 4; } }
    const want = S.mode === 'flee' ? 5.5 : S.mode === 'walk' ? 1.2 : 0; const dx = S.tx - S.x, dz = S.tz - S.z, d = Math.hypot(dx, dz);
    if (d < 0.5 && S.mode !== 'graze') { S.mode = 'graze'; S.tm = 3 + rnd() * 3; }
    S.sp += ((d > 0.5 ? want : 0) - S.sp) * Math.min(1, dt * 3);
    if (d > 0.1) { const ty = Math.atan2(dx, dz); S.yaw += Math.atan2(Math.sin(ty - S.yaw), Math.cos(ty - S.yaw)) * Math.min(1, dt * 4); }
    S.x += Math.sin(S.yaw) * S.sp * dt; S.z += Math.cos(S.yaw) * S.sp * dt;
    S.ph += S.sp * dt * 2.6;
    g.position.set(S.x, H(S.x, S.z) + Math.abs(Math.sin(S.ph * 2)) * (S.sp > 3 ? 0.12 : 0.02), S.z); g.rotation.y = S.yaw;
    const sw = Math.min(1, S.sp / 2) * 0.6 + (S.sp > 3 ? 0.3 : 0);
    legs.forEach((l, i) => l.rotation.x = Math.sin(S.ph * 3 + (i === 0 || i === 3 ? 0 : Math.PI)) * sw);
    const graze = S.mode === 'graze' ? 1 : 0; neck.rotation.x += ((graze ? 1.25 : -0.1) - neck.rotation.x) * Math.min(1, dt * 2.5);
    head.rotation.y = graze ? Math.sin(t * 0.7) * 0.2 : Math.sin(t * 0.5) * 0.4; tail.position.y = 1.15 + Math.sin(t * 9) * 0.015;
  } };
}
