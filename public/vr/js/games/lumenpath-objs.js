// Lumen Path — interactive objects (stars, orbs, doors, lamps, light/shadow blocks, bridges, gears, movers, crushers,
// checkpoints, exit gate, bloom pads, collapse front) + particle systems + weather.
import { LITB, DARKB, BRIDGE, GEARA, GEARB, BOUNCE, lit, gearOn, gearWarn, P } from './lumenpath-phys.js?v=1';
import { gearGeo, softDot, fbm } from './lumenpath-world.js?v=1';
const ZF = 0.62, ZB = -2.6;
const H = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// ---------- particles ----------
export class Particles {
  constructor(T, scene, max, additive, tex) {
    this.max = max; this.n = 0; const g = new T.BufferGeometry();
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3); this.c = new Float32Array(max * 3); this.s = new Float32Array(max); this.a = new Float32Array(max); this.l = new Float32Array(max); this.l0 = new Float32Array(max); this.gr = new Float32Array(max); this.dr = new Float32Array(max); this.sp = new Float32Array(max);
    g.setAttribute('position', new T.BufferAttribute(this.p, 3)); g.setAttribute('color', new T.BufferAttribute(this.c, 3)); g.setAttribute('size', new T.BufferAttribute(this.s, 1)); g.setAttribute('alpha', new T.BufferAttribute(this.a, 1));
    this.mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending, uniforms: { map: { value: tex }, scale: { value: 400 } },
      vertexShader: 'attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float scale; void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vC; varying float vA; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC, t.a * vA); if (gl_FragColor.a < 0.01) discard; }' });
    this.pts = new T.Points(g, this.mat); this.pts.frustumCulled = false; this.geo = g; scene.add(this.pts); this.T = T;
  }
  spawn(x, y, z, vx, vy, vz, life, size, col, grav = 0, drag = 0, spin = 0) {
    let i = this.n < this.max ? this.n++ : (Math.random() * this.max) | 0;
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z; this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz;
    const c = typeof col === 'number' ? [(col >> 16 & 255) / 255, (col >> 8 & 255) / 255, (col & 255) / 255] : col; this.c[i * 3] = c[0]; this.c[i * 3 + 1] = c[1]; this.c[i * 3 + 2] = c[2];
    this.s[i] = size; this.l[i] = this.l0[i] = life; this.gr[i] = grav; this.dr[i] = drag; this.sp[i] = spin; this.a[i] = 1;
  }
  burst(x, y, z, n, col, o = {}) { for (let k = 0; k < n; k++) { const a = Math.random() * Math.PI * 2, s = (o.speed || 3) * (0.3 + Math.random() * 0.7); this.spawn(x, y, z + (Math.random() - 0.5) * (o.zs || 0.4), Math.cos(a) * s, Math.sin(a) * s * (o.flat || 1) + (o.up || 0), (Math.random() - 0.5) * s * 0.5, (o.life || 0.6) * (0.6 + Math.random() * 0.6), (o.size || 0.25) * (0.6 + Math.random() * 0.8), col, o.grav ?? -6, o.drag ?? 2); } }
  update(dt) {
    for (let i = 0; i < this.n; i++) { this.l[i] -= dt; if (this.l[i] <= 0) { const j = --this.n; if (i !== j) { for (let k = 0; k < 3; k++) { this.p[i * 3 + k] = this.p[j * 3 + k]; this.v[i * 3 + k] = this.v[j * 3 + k]; this.c[i * 3 + k] = this.c[j * 3 + k]; } this.s[i] = this.s[j]; this.l[i] = this.l[j]; this.l0[i] = this.l0[j]; this.gr[i] = this.gr[j]; this.dr[i] = this.dr[j]; this.sp[i] = this.sp[j]; } i--; continue; }
      const d = Math.exp(-this.dr[i] * dt); this.v[i * 3] *= d; this.v[i * 3 + 1] = this.v[i * 3 + 1] * d + this.gr[i] * dt; this.v[i * 3 + 2] *= d;
      if (this.sp[i]) { this.v[i * 3] += Math.sin(this.l[i] * 7 + i) * this.sp[i] * dt; }
      this.p[i * 3] += this.v[i * 3] * dt; this.p[i * 3 + 1] += this.v[i * 3 + 1] * dt; this.p[i * 3 + 2] += this.v[i * 3 + 2] * dt;
      const k = this.l[i] / this.l0[i]; this.a[i] = Math.min(1, k * 3) * Math.min(1, (1 - k) * 8 + 0.2); }
    this.geo.setDrawRange(0, this.n); for (const a of ['position', 'color', 'size', 'alpha']) this.geo.attributes[a].needsUpdate = true;
  }
}
function starShape(T, r1, r0) { const s = new T.Shape(); for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? r0 : r1; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } return s; }
function stripeTex(T) { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#1c1c22'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#f2c230'; for (let i = -64; i < 128; i += 22) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 11, 0); g.lineTo(i + 11 - 64, 64); g.lineTo(i - 64, 64); g.fill(); } const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; return t; }
function glyphTex(T, col) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128); g.strokeStyle = col; g.lineWidth = 5; g.shadowColor = col; g.shadowBlur = 12;
  g.strokeRect(10, 10, 108, 108); g.beginPath(); g.arc(64, 64, 26, 0, 7); g.stroke(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; g.beginPath(); g.moveTo(64 + Math.cos(a) * 34, 64 + Math.sin(a) * 34); g.lineTo(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46); g.stroke(); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; }

export function buildObjects(T, scene, lv, q, sim, starsOwned) {
  const world = lv.def.world, hq = q >= 2, grp = new T.Group(); scene.add(grp); const W = lv.W;
  const dot = softDot(T); dot.colorSpace = T.SRGBColorSpace;
  const glow = new Particles(T, scene, hq ? 900 : 380, true, dot), dust = new Particles(T, scene, hq ? 500 : 220, false, dot);
  const halo = (c, s, op = 0.6) => { const sp = new T.Sprite(new T.SpriteMaterial({ map: dot, color: c, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: op })); sp.scale.set(s, s, 1); return sp; };
  const gold = new T.MeshStandardMaterial({ color: 0xffc94a, metalness: 1, roughness: 0.22, emissive: 0xff9a10, emissiveIntensity: 0.55 });
  const brass = new T.MeshStandardMaterial({ color: 0xc8963f, metalness: 0.95, roughness: 0.3 });
  const iron = new T.MeshStandardMaterial({ color: 0x5a5e6a, metalness: 0.9, roughness: 0.38 });
  const woodM = new T.MeshStandardMaterial({ color: 0x6a4428, roughness: 0.8 });
  const stoneM = new T.MeshStandardMaterial({ color: world === 1 ? 0x56647a : world === 2 ? 0x4a4860 : 0x8a7a6a, roughness: 0.85 });
  const emit = []; // dynamic light emitters for the light pool
  const O = { glow, dust, grp, emit };
  // stars
  const sg = new T.ExtrudeGeometry(starShape(T, 0.36, 0.16), { depth: 0.12, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2 }); sg.center();
  O.stars = lv.stars.map((s, k) => { const g = new T.Group(); g.position.set(s.x, s.y, 0); const m = new T.Mesh(sg, gold); m.castShadow = true; g.add(m); g.add(halo(0xffd060, 1.8, 0.5)); grp.add(g); if (starsOwned && starsOwned[k]) { m.material = gold.clone(); m.material.transparent = true; m.material.opacity = 0.45; } return { g, m, k: 0 }; });
  // orbs
  const orbM = new T.MeshStandardMaterial({ color: 0xbff8ff, emissive: 0x6ff0ff, emissiveIntensity: 2.2, roughness: 0.2 });
  const orbG = new T.IcosahedronGeometry(0.2, 2), ringG = new T.TorusGeometry(0.32, 0.018, 6, 32);
  const mkOrb = () => { const g = new T.Group(); g.add(new T.Mesh(orbG, orbM)); const r1 = new T.Mesh(ringG, brass); r1.rotation.x = 1.2; g.add(r1); const r2 = new T.Mesh(ringG, brass); r2.rotation.y = 1.2; g.add(r2); g.add(halo(0x7ff8ff, 1.6, 0.7)); g.userData.r = [r1, r2]; return g; };
  O.orbs = lv.orbs.map(o => { const g = mkOrb(); g.position.set(o.x, o.y, 0); grp.add(g); return g; });
  O.carried = [0, 1, 2].map(() => { const g = mkOrb(); g.scale.setScalar(0.6); g.visible = false; grp.add(g); return g; });
  // doors
  const doorTex = glyphTex(T, '#7ff8ff');
  O.doors = lv.doors.map(d => { const h = d.y1 - d.y0 + 1, g = new T.Group(); g.position.set(d.x + 0.5, d.y0, 0); grp.add(g);
    const panel = new T.Group(); g.add(panel);
    const slab = new T.Mesh(new T.BoxGeometry(0.8, h, 2.8), world === 1 ? iron : woodM); slab.position.set(0, h / 2, -1.0); slab.castShadow = true; slab.receiveShadow = true; panel.add(slab);
    for (let y = 0.5; y < h; y += 1) { const b = new T.Mesh(new T.BoxGeometry(0.86, 0.12, 2.86), brass); b.position.set(0, y, -1.0); panel.add(b); }
    const glyph = new T.Mesh(new T.PlaneGeometry(0.7, 0.7), new T.MeshBasicMaterial({ map: doorTex, transparent: true, blending: T.AdditiveBlending, opacity: 0.5 })); glyph.position.set(0, Math.min(h - 0.5, 1.5), 0.42); panel.add(glyph);
    const frame = new T.Mesh(new T.BoxGeometry(1.2, 0.3, 3), stoneM); frame.position.set(0, h + 0.1, -1); g.add(frame);
    return { g, panel, glyph, h, open: 0 }; });
  // lamps
  const lampHead = new T.MeshStandardMaterial({ color: 0xffe6b0, emissive: 0xffa040, emissiveIntensity: 0.1, roughness: 0.6 });
  O.lamps = lv.lamps.map(l => { const g = new T.Group(); g.position.set(l.x, l.y - 0.5, -0.2); grp.add(g);
    const post = new T.Mesh(new T.CylinderGeometry(0.06, 0.09, 1.1, 8), iron); post.position.y = 0.55; g.add(post);
    const base = new T.Mesh(new T.CylinderGeometry(0.22, 0.28, 0.15, 10), stoneM); base.position.y = 0.07; g.add(base);
    const hm = lampHead.clone(); const head = new T.Mesh(new T.SphereGeometry(0.22, 16, 10), hm); head.scale.y = 1.25; head.position.y = 1.3; g.add(head);
    const cap = new T.Mesh(new T.ConeGeometry(0.2, 0.15, 10), iron); cap.position.y = 1.62; g.add(cap);
    const hl = halo(0xffb050, 3.5, 0); hl.position.y = 1.3; g.add(hl);
    const ring = new T.Mesh(new T.RingGeometry(0.42, 0.5, 40), new T.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0.0, blending: T.AdditiveBlending, depthWrite: false })); ring.position.set(0, 1.3, 0.3); g.add(ring);
    const e = { x: l.x, y: l.y + 0.8, c: 0xffb050, i: 0 }; emit.push(e);
    return { g, hm, hl, ring, e, k: 0 }; });
  // light & shadow blocks: grouped by state signature (cells sharing the same lamps)
  const litMat = new T.MeshStandardMaterial({ color: 0xffe3a0, emissive: 0xffb040, emissiveIntensity: 1.1, transparent: true, opacity: 0.92, roughness: 0.2, metalness: 0 });
  const ghostMat = new T.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0.12, depthWrite: false, wireframe: false });
  const darkMat = new T.MeshStandardMaterial({ color: 0x24183a, emissive: 0x5a2aa0, emissiveIntensity: 0.35, roughness: 0.15, metalness: 0.2, flatShading: true });
  const darkGhost = new T.MeshBasicMaterial({ color: 0x8a5ad0, transparent: true, opacity: 0.1, depthWrite: false });
  const bg = new T.BoxGeometry(0.94, 0.94, 2.2), eg = new T.EdgesGeometry(bg); const edgeM = new T.LineBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0.55 });
  const darkG = new T.IcosahedronGeometry(0.62, 0); darkG.scale(0.9, 0.85, 1.9);
  O.light = lv.lightCells.map(i => { const x = i % W, y = i / W | 0, isLit = lv.grid[i] === LITB;
    const m = new T.Mesh(isLit ? bg : darkG, isLit ? ghostMat : darkMat); m.position.set(x + 0.5, y + 0.5, -0.5); if (!isLit) m.rotation.set(H(x, y, 1) * 3, H(x, y, 2) * 3, 0); grp.add(m);
    let ed = null; if (isLit) { ed = new T.LineSegments(eg, edgeM); m.add(ed); } return { i, m, isLit, ed, on: null }; });
  // bridges (instanced planks)
  const bridgeCells = lv.bridges; let bridgeIM = null;
  if (bridgeCells.length) { const pg = new T.BoxGeometry(0.92, 0.22, 2.4); bridgeIM = new T.InstancedMesh(pg, new T.MeshStandardMaterial({ color: 0x8a5a34, roughness: 0.85 }), bridgeCells.length); bridgeIM.castShadow = true; bridgeIM.receiveShadow = true; grp.add(bridgeIM);
    // ropes along bridge runs
    const rg = []; const ropeM = new T.MeshStandardMaterial({ color: 0xc8a070, roughness: 0.9 }); const rowsSeen = new Set();
    for (const i of bridgeCells) { const x = i % W, y = i / W | 0; if (rowsSeen.has(i)) continue; let x1 = x; while (lv.grid[y * W + x1 + 1] === BRIDGE) { x1++; rowsSeen.add(y * W + x1); }
      for (const z of [0.55, -1.7]) { const r = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, x1 - x + 1, 4), ropeM); r.rotation.z = Math.PI / 2; r.position.set((x + x1 + 1) / 2, y + 1.05, z); grp.add(r); } } }
  const bstate = bridgeCells.map(() => ({ y: 0, r: 0, vy: 0 }));
  // timed gear platforms (runs)
  const gearRuns = []; for (let y = 0; y < lv.H; y++) for (let x = 0; x < W; x++) { const c = lv.grid[y * W + x]; if ((c === GEARA || c === GEARB) && lv.grid[y * W + x - 1] !== c) { let x1 = x; while (lv.grid[y * W + x1 + 1] === c) x1++; gearRuns.push({ x0: x, x1: x1 + 1, y, c }); } }
  const gearOnM = new T.MeshStandardMaterial({ color: 0xd8a848, metalness: 0.95, roughness: 0.28, emissive: 0x402000, emissiveIntensity: 0.4 });
  const gearOnM2 = new T.MeshStandardMaterial({ color: 0x8ac8d8, metalness: 0.95, roughness: 0.28, emissive: 0x002030, emissiveIntensity: 0.4 });
  O.gears = gearRuns.map(r => { const w = r.x1 - r.x0, g = new T.Group(); g.position.set(r.x0 + w / 2, r.y + 0.5, -0.4); grp.add(g);
    const mat = (r.c === GEARA ? gearOnM : gearOnM2).clone(); mat.transparent = true;
    const slab = new T.Mesh(new T.RoundedBoxGeometry(w, 0.5, 2.2, 2, 0.08), mat); slab.position.y = 0.2; slab.castShadow = true; g.add(slab);
    const cogs = []; for (let k = 0; k < w; k++) { const c = new T.Mesh(gearGeo(T, 0.42, 10, 0.16), mat); c.position.set(-w / 2 + k + 0.5, -0.1, 0.75); g.add(c); cogs.push(c); }
    return { g, mat, cogs, r, k: 1 }; });
  // movers
  O.movers = lv.movers.map((m, k) => { const g = new T.Group(); grp.add(g);
    const slab = new T.Mesh(new T.RoundedBoxGeometry(m.w, m.h, 2.2, 2, 0.08), brass); slab.position.set(m.w / 2, m.h / 2, -0.4); slab.castShadow = true; slab.receiveShadow = true; g.add(slab);
    const cogs = []; for (let i = 0; i < 2; i++) { const c = new T.Mesh(gearGeo(T, 0.36, 9, 0.14), iron); c.position.set(0.5 + i * (m.w - 1), m.h / 2, 0.75); g.add(c); cogs.push(c); }
    const lamp = new T.Mesh(new T.SphereGeometry(0.08, 8, 6), new T.MeshBasicMaterial({ color: 0x7ff8ff })); lamp.position.set(m.w / 2, m.h / 2, 0.74); g.add(lamp);
    let chain = null; if (world === 1) { chain = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 1, 5), iron); chain.position.set(m.w / 2, 0, -0.4); g.add(chain); }
    return { g, cogs, chain, m }; });
  // crushers
  const stripes = stripeTex(T); const headM = new T.MeshStandardMaterial({ color: 0x6a6e7a, metalness: 0.9, roughness: 0.35 }); const stripeM = new T.MeshStandardMaterial({ map: stripes, roughness: 0.6 });
  O.crushers = lv.crushers.map(c => { const g = new T.Group(); grp.add(g);
    const head = new T.Mesh(new T.BoxGeometry(c.w, c.h, 2.4), headM); head.position.set(c.w / 2, c.h / 2, -0.5); head.castShadow = true; g.add(head);
    const band = new T.Mesh(new T.BoxGeometry(c.w + 0.04, 0.3, 2.44), stripeM); band.position.set(c.w / 2, 0.2, -0.5); g.add(band);
    const teeth = new T.Mesh(new T.BoxGeometry(c.w * 0.9, 0.12, 2.2), iron); teeth.position.set(c.w / 2, 0.02, -0.5); g.add(teeth);
    const rod = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 1, 10), brass); rod.position.set(c.w / 2, 0, -0.5); g.add(rod);
    return { g, rod, c, prevP: 0 }; });
  // checkpoints
  O.cps = lv.cps.map(c => { const g = new T.Group(); g.position.set(c.x, c.y, -0.6); grp.add(g);
    const base = new T.Mesh(new T.CylinderGeometry(0.3, 0.38, 0.3, 8), stoneM); base.position.y = 0.15; g.add(base);
    const post = new T.Mesh(new T.CylinderGeometry(0.12, 0.16, 1.0, 8), stoneM); post.position.y = 0.8; g.add(post);
    const box = new T.Mesh(new T.BoxGeometry(0.42, 0.42, 0.42), stoneM); box.position.y = 1.45; g.add(box);
    const roof = new T.Mesh(new T.ConeGeometry(0.42, 0.3, 4), stoneM); roof.position.y = 1.82; roof.rotation.y = Math.PI / 4; g.add(roof);
    const flameM = new T.MeshBasicMaterial({ color: 0x4a5a70 }); const flame = new T.Mesh(new T.SphereGeometry(0.12, 10, 8), flameM); flame.position.set(0, 1.45, 0.22); flame.scale.y = 1.4; g.add(flame);
    const hl = halo(0xffc060, 2.5, 0); hl.position.set(0, 1.45, 0.3); g.add(hl);
    const e = { x: c.x, y: c.y + 1.5, c: 0xffb060, i: 0 }; emit.push(e); return { g, flameM, hl, e, on: false }; });
  // exit gate
  if (lv.exit) { const g = new T.Group(); g.position.set(lv.exit.x, lv.exit.y, -0.3); grp.add(g);
    const arch = new T.Mesh(new T.TorusGeometry(1.05, 0.13, 10, 40, Math.PI), gold); arch.position.y = 1.2; g.add(arch);
    for (const s of [-1, 1]) { const p = new T.Mesh(new T.CylinderGeometry(0.13, 0.17, 1.2, 10), gold); p.position.set(s * 1.05, 0.6, 0); g.add(p); }
    const pm = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: 'uniform float t; varying vec2 vU; void main(){ vec2 p = vU - 0.5; p.y *= 0.85; float r = length(p); float a = atan(p.y, p.x); float sw = sin(a * 5. + r * 18. - t * 3.) * 0.5 + 0.5; float m = smoothstep(0.5, 0.1, r); vec3 c = mix(vec3(1.,0.75,0.35), vec3(1.,0.95,0.8), sw) * (0.5 + sw * 0.7); gl_FragColor = vec4(c, m * (0.45 + sw * 0.4)); }' });
    const disc = new T.Mesh(new T.PlaneGeometry(2.1, 2.4), pm); disc.position.y = 1.15; g.add(disc); g.add(Object.assign(halo(0xffd080, 5, 0.5), {})).position.y = 1.2;
    O.exit = { g, pm }; emit.push({ x: lv.exit.x, y: lv.exit.y + 1.2, c: 0xffd080, i: 1.2 }); }
  // bounce blooms
  const bounceCells = []; for (let i = 0; i < lv.grid.length; i++) if (lv.grid[i] === BOUNCE) bounceCells.push(i);
  const petalM = new T.MeshStandardMaterial({ color: world === 1 ? 0x6ff0ff : 0xff7aa8, emissive: world === 1 ? 0x105060 : 0x501028, roughness: 0.5, side: T.DoubleSide });
  O.blooms = bounceCells.map(i => { const x = i % W, y = i / W | 0, g = new T.Group(); g.position.set(x + 0.5, y + 1, -0.3); grp.add(g);
    for (let k = 0; k < 7; k++) { const p = new T.Mesh(new T.SphereGeometry(0.34, 10, 6), petalM); p.scale.set(0.55, 0.12, 1); const h = new T.Group(); h.rotation.y = k / 7 * Math.PI * 2; p.position.x = 0.32; p.rotation.z = 0.3; h.add(p); g.add(h); }
    const c = new T.Mesh(new T.SphereGeometry(0.17, 12, 8), new T.MeshStandardMaterial({ color: 0xffe060, emissive: 0x806010, roughness: 0.4 })); c.position.y = 0.06; g.add(c);
    return { g, x: x + 0.5, y: y + 1, k: 0 }; });
  // collapse front (finale)
  if (lv.def.chase) { const fm = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: 'uniform float t; varying vec2 vU; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5); } float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); } void main(){ vec2 p = vU * vec2(4., 12.); float v = n(p + vec2(-t*0.6, t*0.9)) * 0.6 + n(p*2.3 + vec2(t, -t*0.7)) * 0.4; float edge = smoothstep(0.55, 1.0, vU.x + (v - 0.5) * 0.35); vec3 c = mix(vec3(0.05,0.02,0.1), vec3(0.45,0.15,0.6), pow(v, 3.) * (1.-edge)); c += vec3(1.,0.5,0.9) * smoothstep(0.08, 0., abs(vU.x + (v-0.5)*0.35 - 0.9)) * 0.8; gl_FragColor = vec4(c, 1. - edge); }' });
    const fr = new T.Mesh(new T.PlaneGeometry(30, 40), fm); fr.position.z = 1.2; grp.add(fr); O.front = { fr, fm }; }
  // ambient weather
  const amb = { t: 0 };
  let rain = null;
  if (world === 2) { const n = q >= 2 ? 700 : q === 1 ? 320 : 160; const pos = new Float32Array(n * 6); const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.BufferAttribute(pos, 3));
    rain = { n, pos, rg, seeds: Array.from({ length: n }, () => [Math.random(), Math.random(), Math.random()]) };
    const rl = new T.LineSegments(rg, new T.LineBasicMaterial({ color: 0xaab8e0, transparent: true, opacity: 0.45, fog: false })); rl.frustumCulled = false; grp.add(rl); }
  O.update = (dt, t, s, ctx) => {
    amb.t += dt; const h = s.h;
    // stars
    O.stars.forEach((st, k) => { if (s.starGot[k]) { if (st.k < 1) { st.k = Math.min(1, st.k + dt * 1.6); st.g.position.y = lv.stars[k].y + st.k * 1.5; st.g.scale.setScalar(Math.max(0.001, 1 + st.k * 0.6 - st.k * st.k * 1.6)); } st.g.visible = st.k < 1; } else { st.k = 0; st.g.visible = true; st.g.scale.setScalar(1); st.g.position.y = lv.stars[k].y + Math.sin(t * 2 + k) * 0.12; }
      st.m.rotation.y = t * 1.8 + k; if (!s.starGot[k] && Math.random() < dt * 3) glow.spawn(lv.stars[k].x + (Math.random() - 0.5) * 0.7, lv.stars[k].y + (Math.random() - 0.5) * 0.7, 0.2, 0, 0.3, 0, 0.8, 0.12, 0xffe080, 0, 0); });
    O.orbs.forEach((g, k) => { g.visible = !s.orbGot[k]; g.position.y = lv.orbs[k].y + Math.sin(t * 2.5 + k) * 0.1; g.userData.r[0].rotation.z = t * 2; g.userData.r[1].rotation.x = t * 1.5; });
    O.carried.forEach((g, k) => { g.visible = k < s.carried && h.dead <= 0; if (!g.visible) return; const a = t * 2.2 + k * 2.1; const tx = h.x - h.face * (0.55 + k * 0.25) + Math.cos(a) * 0.15, ty = h.y + 1.05 + Math.sin(a) * 0.12;
      g.position.x += (tx - g.position.x) * Math.min(1, dt * 8); g.position.y += (ty - g.position.y) * Math.min(1, dt * 8); g.position.z = 0.25; g.userData.r[0].rotation.z = t * 3; });
    O.doors.forEach((d, k) => { const o = s.doorT[k]; d.panel.position.y = -d.h * (o * o * (3 - 2 * o)) * 1.02; d.glyph.material.opacity = s.doorOpen[k] ? 1 : 0.45 + Math.sin(t * 3) * 0.1; if (s.doorOpen[k] && o < 1 && Math.random() < 0.6) dust.spawn(lv.doors[k].x + 0.5 + (Math.random() - 0.5), lv.doors[k].y0 + 0.1, 0.4, (Math.random() - 0.5) * 2, 1 + Math.random(), 0, 0.8, 0.35, 0x8a8070, -1, 1); });
    O.lamps.forEach((l, k) => { const lt = s.lampT[k], max = lv.def.lampTime || P.lampT, on = lt > 0; l.k += ((on ? 1 : 0) - l.k) * Math.min(1, dt * 8); const flick = on && lt < 1.6 ? (Math.sin(t * 30) > 0 ? 1 : 0.4) : 1;
      l.hm.emissiveIntensity = 0.1 + l.k * 2.6 * flick; l.hl.material.opacity = l.k * 0.7 * flick; l.e.i = l.k * 1.4 * flick; l.ring.material.opacity = on ? 0.5 : 0; l.ring.scale.setScalar(0.4 + 0.6 * lt / max); l.ring.rotation.z = t; });
    O.light.forEach(b => { const on = lit(s, b.i); if (on !== b.on) { b.on = on; if (b.isLit) { b.m.material = on ? litMat : ghostMat; b.ed.material.opacity = on ? 0.9 : 0.35; } else { b.m.material = on ? darkGhost : darkMat; } } if (!b.isLit && !on) b.m.rotation.y += dt * 0.3; });
    litMat.emissiveIntensity = 1 + Math.sin(t * 4) * 0.15; ghostMat.opacity = 0.1 + Math.sin(t * 2.5) * 0.04;
    if (bridgeIM) { const m4 = new T.Matrix4(), qq = new T.Quaternion(), e = new T.Euler(), sc = new T.Vector3(1, 1, 1), p = new T.Vector3();
      bridgeCells.forEach((i, k) => { const b = s.bridge.get(i), st = bstate[k], x = i % W, y = i / W | 0; if (!b) { st.y = 0; st.r = 0; st.vy = 0; }
        else if (b.gone) { st.vy -= 20 * dt; st.y += st.vy * dt; st.r += dt * (H(x, y, 1) - 0.5) * 6; } else if (b.t > 0.05) { st.r = Math.sin(t * 50 + x) * 0.05 * b.t * 2; if (Math.random() < dt * 8) dust.spawn(x + 0.5, y + 0.8, 0, (Math.random() - 0.5), -1, 0, 0.6, 0.2, 0x6a4a30, -6, 0); }
        p.set(x + 0.5, y + 0.85 + Math.max(-30, st.y), -0.5); e.set(0, 0, st.r); qq.setFromEuler(e); sc.set(1, 1, 1); m4.compose(p, qq, sc); bridgeIM.setMatrixAt(k, m4); });
      bridgeIM.instanceMatrix.needsUpdate = true; }
    const warn = gearWarn(s);
    O.gears.forEach(gr => { const on = gearOn(s, gr.r.c); gr.k += ((on ? 1 : 0) - gr.k) * Math.min(1, dt * 14); gr.g.scale.set(1, 0.15 + gr.k * 0.85, 0.4 + gr.k * 0.6); gr.mat.opacity = 0.25 + gr.k * 0.75; gr.mat.emissiveIntensity = 0.4 + (warn && on ? (Math.sin(t * 40) > 0 ? 1.6 : 0) : 0); gr.cogs.forEach((c, i) => c.rotation.z = t * (i % 2 ? 2 : -2) * gr.k); });
    O.movers.forEach((mv, k) => { const o = s.mov[k]; mv.g.position.set(o.x, o.y, 0); mv.cogs.forEach((c, i) => c.rotation.z = -(o.x + o.y) * 2); if (mv.chain) { const top = 12.2 - o.y; mv.chain.scale.y = Math.max(0.01, top); mv.chain.position.y = mv.m.h + top / 2; } });
    O.crushers.forEach((cr, k) => { const o = s.cru[k]; const shake = o.ph > 0.36 && o.ph < 0.45 ? (Math.random() - 0.5) * 0.06 : 0; cr.g.position.set(cr.c.x + shake, o.y, 0); const top = (lv.H - 0.0) - (o.y + cr.c.h); cr.rod.scale.y = Math.max(0.01, top); cr.rod.position.y = cr.c.h + top / 2;
      if (cr.prevP < 0.99 && o.p >= 0.99) { ctx.onSlam && ctx.onSlam(cr.c.x + cr.c.w / 2, o.y); for (let i = 0; i < 14; i++) dust.spawn(cr.c.x + Math.random() * cr.c.w, o.y + 0.1, Math.random() - 0.5, (Math.random() - 0.5) * 6, Math.random() * 2, 0, 0.7, 0.4, 0x9a9080, -3, 3); for (let i = 0; i < 8; i++) glow.spawn(cr.c.x + Math.random() * cr.c.w, o.y, 0.5, (Math.random() - 0.5) * 7, Math.random() * 5, 0, 0.4, 0.1, 0xffc060, -15, 0); }
      cr.prevP = o.p; });
    O.cps.forEach((c, k) => { const on = k <= s.cpIdx; if (on && !c.on) { c.on = true; c.flameM.color.set(0xfff0b0); for (let i = 0; i < 30; i++) glow.spawn(lv.cps[k].x, lv.cps[k].y + 1.5, 0, (Math.random() - 0.5) * 5, Math.random() * 5, (Math.random() - 0.5) * 2, 0.9, 0.18, 0xffc060, -4, 1); } if (!on && c.on) { c.on = false; c.flameM.color.set(0x4a5a70); }
      c.hl.material.opacity = c.on ? 0.6 + Math.sin(t * 9 + k) * 0.08 : 0; c.e.i = c.on ? 0.8 : 0; });
    if (O.exit) { O.exit.pm.uniforms.t.value = t; if (Math.random() < dt * 12) glow.spawn(lv.exit.x + (Math.random() - 0.5) * 1.8, lv.exit.y + Math.random() * 0.4, 0, 0, 1 + Math.random(), 0, 1.4, 0.14, 0xffe0a0, 0, 0.3); }
    O.blooms.forEach(b => { b.k = Math.max(0, b.k - dt * 3); const s2 = 1 - Math.sin(b.k * Math.PI) * 0.4; b.g.scale.set(1 + (1 - s2) * 0.6, s2, 1 + (1 - s2) * 0.6); b.g.rotation.y = Math.sin(t + b.x) * 0.1; });
    if (O.front) { O.front.fm.uniforms.t.value = t; O.front.fr.position.set(s.front - 15 + 1.5, ctx.camY, 1.2); if (Math.random() < dt * 30) dust.spawn(s.front + Math.random() * 1.2, ctx.camY + (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 2, -1 - Math.random() * 2, -2 - Math.random() * 3, 0, 1.2, 0.35, 0x2a1a3a, -6, 0); if (Math.random() < dt * 20) glow.spawn(s.front + 0.2, ctx.camY + (Math.random() - 0.5) * 12, 1, -1, 0, 0, 0.8, 0.16, 0xff80e0, -2, 0); }
    // ambient
    const cx = ctx.camX, cy = ctx.camY, vw = ctx.viewW || 24;
    if (world === 0 && Math.random() < dt * (hq ? 9 : 4)) glow.spawn(cx + (Math.random() - 0.5) * vw, cy + (Math.random() - 0.3) * 9, -Math.random() * 3, (Math.random() - 0.5) * 0.4, (Math.random() - 0.3) * 0.4, 0, 4 + Math.random() * 3, 0.14, 0xdfff70, 0, 0, 1.2);
    if ((world === 0 && lv.def.id === '1-4' || world === 3) && Math.random() < dt * (hq ? 10 : 5)) dust.spawn(cx + vw * 0.6, cy + Math.random() * 10, -Math.random() * 3 + 0.5, -2 - Math.random() * 2 + (s.gust || 0) * 3, -0.6, 0, 7, 0.16, world === 3 ? 0xffd890 : 0xffa0c0, -0.2, 0, 3);
    if (world === 1 && Math.random() < dt * (hq ? 8 : 4)) dust.spawn(cx + (Math.random() - 0.5) * vw, cy + (Math.random() - 0.5) * 10, -Math.random() * 2, 0.1, 0.15, 0, 5, 0.09, 0xa8d8ff, 0, 0, 0.4);
    if (ctx.vents) for (const v of ctx.vents) if (Math.abs(v.x - cx) < vw && Math.random() < dt * (hq ? 14 : 6)) (world === 1 ? dust : glow).spawn(v.x + (Math.random() - 0.5) * v.w, v.y + 0.3, -0.3 + (Math.random() - 0.5), 0, 4 + Math.random() * 3, 0, v.h / 6, world === 1 ? 0.5 : 0.1, world === 1 ? 0xd0dce8 : 0xfff0d0, 0, 0.5, 2);
    if (world === 2 && s.gust && Math.random() < dt * 25) glow.spawn(cx - (s.gust > 0 ? 1 : -1) * vw * 0.6, cy + (Math.random() - 0.5) * 10, Math.random() - 0.5, s.gust * 22, 0, 0, 1.2, 0.07, 0xdde6ff, 0, 0);
    if (rain) { const p = rain.pos, sl = -0.15 + (s.gust || 0) * 0.6; for (let i = 0; i < rain.n; i++) { const sd = rain.seeds[i]; const fall = (t * (14 + sd[2] * 6) + sd[1] * 20) % 20; const x = cx + (sd[0] - 0.5) * vw * 1.4 - sl * fall, y = cy + 10 - fall, z = 2 - sd[2] * 10;
      p[i * 6] = x; p[i * 6 + 1] = y; p[i * 6 + 2] = z; p[i * 6 + 3] = x - sl * 0.6; p[i * 6 + 4] = y + 0.6; p[i * 6 + 5] = z; } rain.rg.attributes.position.needsUpdate = true; }
    glow.update(dt); dust.update(dt);
  };
  O.bloomHit = (x, y) => { for (const b of O.blooms) if (Math.abs(b.x - x) < 1.2 && Math.abs(b.y - y) < 1.2) { b.k = 1; } for (let i = 0; i < 16; i++) dust.spawn(x, y + 0.2, 0, (Math.random() - 0.5) * 5, 2 + Math.random() * 3, (Math.random() - 0.5) * 2, 1, 0.16, world === 1 ? 0x6ff0ff : 0xff9ac0, -5, 1, 2); };
  O.dispose = () => { scene.remove(grp, glow.pts, dust.pts); grp.traverse(o => { if (o.geometry) o.geometry.dispose(); }); glow.geo.dispose(); dust.geo.dispose(); };
  return O;
}
