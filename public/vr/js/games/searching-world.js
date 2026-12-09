// Searching — world builder: islands, slabs, walls, rift panels, themed decor, skies, backdrops (planets, nebula, aurora), sea/cloud floors.
import { T, U, rng, fbm, vnoise, stoneTex, barkTex, leafTex, glowTex, waterNormalTex, surfTex, mats, merge, place, jitter, rbox, windify } from './searching-gfx.js?v=1';

export const THEMES = {
  garden: { top: 'grass', rock: 0xa89a86, trim: 0x6b5a40, moss: 0.7, below: 'clouds', belowC: 0xe7b08a },
  reef: { top: 'coral', rock: 0xc8d4d8, trim: 0x7fb8c0, moss: 0.15, below: 'ocean', belowC: 0x1c6f8a },
  dunes: { top: 'sand', rock: 0xc4895a, trim: 0x8a5a36, moss: 0, below: 'sand', belowC: 0xd9a066 },
  ice: { top: 'ice', rock: 0x9fb4c6, trim: 0xdfefff, moss: 0, below: 'clouds', belowC: 0xcfe6ff },
  neon: { top: 'neon', rock: 0x4a4560, trim: 0x2a2440, moss: 0, below: 'void', belowC: 0x140c24 },
  star: { top: 'obsidian', rock: 0x3a3048, trim: 0x2a2038, moss: 0, below: 'void', belowC: 0x0c0614 },
  ship: { top: 'metal', rock: 0x6a7078, trim: 0x3a4048, moss: 0, below: 'void', belowC: 0x05070c },
};
const sm = (c, r = 0.7, m = 0, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o });
const em = (c, e, i = 1.6, o = {}) => new T.MeshStandardMaterial({ color: c, emissive: e, emissiveIntensity: i, roughness: 0.4, ...o });

// collect geometry per material, merge at the end → few draw calls
function Bucket(root, shadows) {
  const B = new Map();
  return {
    add(mat, g, cast = true) { let b = B.get(mat); if (!b) B.set(mat, b = { g: [], cast }); b.g.push(g); b.cast = b.cast && cast; },
    flush() { for (const [mat, b] of B) { if (!b.g.length) continue; const m = new T.Mesh(merge(b.g), mat); m.castShadow = shadows && b.cast; m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); root.add(m); } B.clear(); },
  };
}

// ---------- sky dome (space nebula / alien gradient) ----------
function skyDome(o) {
  const mat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: { value: new T.Color(o.top ?? 0x05030f) }, uMid: { value: new T.Color(o.mid ?? 0x241040) }, uBot: { value: new T.Color(o.bot ?? 0x401a3a) }, uNeb: { value: new T.Color(o.neb ?? 0x7a3aff) }, uNeb2: { value: new T.Color(o.neb2 ?? 0xff7a3a) }, uStars: { value: o.stars ?? 1 }, uAur: { value: o.aurora ?? 0 }, uTime: U.time, uSun: { value: new T.Vector3(...(o.sunDir || [0.3, 0.4, -0.8])).normalize() }, uSunC: { value: new T.Color(o.sunC ?? 0xffd8a0) } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 uTop,uMid,uBot,uNeb,uNeb2,uSunC,uSun; uniform float uStars,uAur,uTime; varying vec3 vD;
      float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
      float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float fb(vec3 p){ return n3(p)*0.5+n3(p*2.1)*0.27+n3(p*4.3)*0.15+n3(p*8.7)*0.08; }
      void main(){ vec3 d = normalize(vD); float y = d.y;
        vec3 c = y > 0.0 ? mix(uMid, uTop, smoothstep(0.0, 0.75, y)) : mix(uMid, uBot, smoothstep(0.0, -0.5, y));
        float nb = fb(d * 2.2 + vec3(3.0)); float nb2 = fb(d * 3.7 - vec3(7.0));
        c += uNeb * pow(smoothstep(0.45, 0.85, nb), 2.0) * 0.55 * (0.6 + 0.4 * smoothstep(-0.2, 0.5, y));
        c += uNeb2 * pow(smoothstep(0.55, 0.9, nb2), 2.5) * 0.4;
        vec3 sp = floor(d * 380.0); float st = h(sp); float tw = 0.7 + 0.3 * sin(uTime * 2.0 + st * 60.0);
        c += vec3(1.0, 0.97, 0.92) * step(0.9965, st) * tw * uStars * (0.5 + 0.5 * smoothstep(-0.1, 0.3, y));
        vec3 sp2 = floor(d * 140.0); c += vec3(0.8, 0.9, 1.0) * step(0.9992, h(sp2 + 3.0)) * uStars;
        float sd = max(0.0, dot(d, uSun)); c += uSunC * (pow(sd, 900.0) * 6.0 + pow(sd, 12.0) * 0.35 + pow(sd, 3.0) * 0.08);
        if (uAur > 0.0) { float a = sin(d.x * 6.0 + uTime * 0.3 + fb(d * 3.0 + uTime * 0.05) * 4.0) * 0.5 + 0.5; float band = smoothstep(0.15, 0.35, y) * smoothstep(0.75, 0.4, y);
          c += mix(vec3(0.1, 1.0, 0.6), vec3(0.6, 0.3, 1.0), a) * pow(a, 3.0) * band * uAur * 0.6; }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const m = new T.Mesh(new T.SphereGeometry(500, 48, 24), mat); m.renderOrder = -10; m.frustumCulled = false; return m;
}
function planetTex(seed, cA, cB, bands) {
  const n = 256, c = document.createElement('canvas'); c.width = n * 2; c.height = n; const g = c.getContext('2d'), im = g.createImageData(n * 2, n), d = im.data; const A = new T.Color(cA), B = new T.Color(cB);
  for (let y = 0; y < n; y++) for (let x = 0; x < n * 2; x++) { const u = x / (n * 2), v = y / n; let t = bands ? (Math.sin(v * 22 + fbm(u * 6, v * 6, 4, 6, seed) * 5) * 0.5 + 0.5) : fbm(u * 8, v * 4, 5, 8, seed); t = Math.max(0, Math.min(1, t)); const i = (y * n * 2 + x) * 4;
    d[i] = (A.r + (B.r - A.r) * t) * 255; d[i + 1] = (A.g + (B.g - A.g) * t) * 255; d[i + 2] = (A.b + (B.b - A.b) * t) * 255; d[i + 3] = 255; }
  g.putImageData(im, 0, 0); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
function planet(o, root) {
  const g = new T.Group(); g.position.set(...o.p);
  const m = new T.Mesh(new T.SphereGeometry(o.r, 48, 32), new T.MeshStandardMaterial({ map: planetTex(o.seed || 1, o.a, o.b, o.bands), roughness: 1, emissive: o.glow ? new T.Color(o.glow) : 0x000000, emissiveIntensity: o.glow ? 0.25 : 0, fog: false }));
  m.rotation.z = o.tilt || 0.3; g.add(m);
  const at = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: o.atm || 0x9fd0ff, transparent: true, opacity: 0.35, depthWrite: false, blending: T.AdditiveBlending, fog: false })); at.scale.setScalar(o.r * 2.7); g.add(at);
  if (o.ring) { const rg = new T.Mesh(new T.RingGeometry(o.r * 1.4, o.r * 2.2, 64), new T.MeshBasicMaterial({ color: o.ring, transparent: true, opacity: 0.45, side: T.DoubleSide, fog: false, depthWrite: false })); rg.rotation.x = 1.25; rg.rotation.y = 0.2; g.add(rg); }
  g.userData.spin = m; root.add(g); return g;
}

// ---------- floors below the islands ----------
function floorPlane(kind, color, y, root, Q) {
  if (kind === 'ocean') {
    const n = waterNormalTex(); n.repeat.set(40, 40);
    const m = new T.Mesh(new T.PlaneGeometry(1600, 1600), new T.MeshPhysicalMaterial({ color, roughness: 0.12, metalness: 0.1, normalMap: n, normalScale: new T.Vector2(0.5, 0.5), clearcoat: 0.6, transparent: true, opacity: 0.92 }));
    m.rotation.x = -Math.PI / 2; m.position.y = y; root.add(m); return { update(t) { n.offset.set(t * 0.004, t * 0.003); } };
  }
  if (kind === 'sand') {
    const s = surfTex('sand'); s.map.repeat.set(120, 120); s.normal.repeat.set(120, 120);
    const g = new T.PlaneGeometry(1600, 1600, 64, 64); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 0.05) * 1.6 + Math.cos(p.getY(i) * 0.07 + p.getX(i) * 0.02) * 1.2 + fbm(p.getX(i) * 0.01, p.getY(i) * 0.01, 3) * 6); g.computeVertexNormals();
    const m = new T.Mesh(g, new T.MeshStandardMaterial({ map: s.map, normalMap: s.normal, roughness: 0.95, color })); m.rotation.x = -Math.PI / 2; m.position.y = y - 2; m.receiveShadow = true; root.add(m); return null;
  }
  if (kind === 'clouds') {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), im = g.createImageData(256, 256), d = im.data;
    for (let i = 0; i < 256 * 256; i++) { const x = i % 256, yy = i / 256 | 0; const v = fbm(x / 64, yy / 64, 5, 4, 3); const a = Math.max(0, Math.min(1, (v - 0.35) * 2.2)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; d[i * 4 + 3] = a * 255; }
    g.putImageData(im, 0, 0); const tx = new T.CanvasTexture(c); tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.repeat.set(10, 10);
    const layers = [];
    for (let k = 0; k < (Q.post ? 3 : 2); k++) { const m = new T.Mesh(new T.PlaneGeometry(1400, 1400), new T.MeshBasicMaterial({ map: tx.clone(), color, transparent: true, opacity: 0.75 - k * 0.15, depthWrite: false })); m.material.map.repeat.set(8 + k * 3, 8 + k * 3); m.rotation.x = -Math.PI / 2; m.position.y = y - k * 6; root.add(m); layers.push(m); }
    return { update(t) { layers.forEach((m, k) => m.material.map.offset.set(t * 0.002 * (k + 1), t * 0.0013 * (k + 1))); } };
  }
  return null;
}

// ---------- rift panel texture (white ceramic hex tiles, faint cyan) ----------
let panelTx = null;
function panelTex() {
  if (panelTx) return panelTx; const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d');
  g.fillStyle = '#e9eef2'; g.fillRect(0, 0, n, n); g.strokeStyle = 'rgba(80,170,210,.55)'; g.lineWidth = 3;
  const R = 22; for (let row = -1; row < 8; row++) for (let col = -1; col < 8; col++) { const cx = col * R * 1.73 + (row % 2) * R * 0.866, cy = row * R * 1.5; g.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6; g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); } g.closePath(); g.stroke(); }
  g.strokeStyle = 'rgba(60,140,190,.9)'; g.lineWidth = 8; g.strokeRect(4, 4, n - 8, n - 8);
  panelTx = new T.CanvasTexture(c); panelTx.colorSpace = T.SRGBColorSpace; return panelTx;
}

// ---------- the builder ----------
// def: { theme, sky{...}, islands[{x,z,y,r,h}], slabs[{x,z,y,w,d,h,m}], walls[{x,z,y,w,d,h,m}], panels[{x,y,z,n:'+x'|'-x'|'+z'|'-z'|'+y',w,h}], decor{seed, n}, planets[] }
export function buildWorld(G, def) {
  const th = THEMES[def.theme] || THEMES.garden, Q = G.Q, M = mats();
  U.mossAmt.value = th.moss;
  const root = new T.Group(); G.scene.add(root);
  const B = Bucket(root, !!Q.shadow);
  const solids = [], cyls = [], panels = [];
  const st = stoneTex();
  const rockM = new T.MeshStandardMaterial({ map: st.map, normalMap: st.normal, roughnessMap: st.rough, roughness: 0.95, color: th.rock });
  const ts = surfTex(th.top); for (const x of [ts.map, ts.normal, ts.rough]) x.repeat.set(1, 1);
  const topM = new T.MeshStandardMaterial({ map: ts.map, normalMap: ts.normal, roughnessMap: ts.rough, roughness: th.top === 'ice' ? 0.25 : th.top === 'metal' ? 0.45 : 0.9, metalness: th.top === 'metal' ? 0.6 : 0, color: 0xffffff });
  const ms = surfTex('metal'); const metalM = new T.MeshStandardMaterial({ map: ms.map, normalMap: ms.normal, roughnessMap: ms.rough, metalness: 0.7, roughness: 0.5, color: def.metalC ?? 0xb8c2cc });
  const trimM = sm(th.trim, 0.6, 0.3);
  const glassM = new T.MeshPhysicalMaterial({ color: 0xbfe8ff, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.35, depthWrite: false });
  const glowM = em(0xbff4ff, def.accent ?? 0x3ab8ff, 1.8);
  const MAT = { rock: rockM, top: topM, metal: metalM, trim: trimM, glass: glassM, glow: glowM, stone: M.stoneClean, wood: M.wood };
  const tile = 4; // texture metres
  const topUV = (g, x0, z0) => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + x0) / tile, (p.getZ(i) + z0) / tile); return g; };
  // islands: round rock with grassy/sandy top + hanging root-rock underside
  (def.islands || []).forEach((o, i) => {
    const h = o.h ?? Math.max(3, o.r * 0.9), r = o.r, seg = Math.max(18, Math.min(40, r * 4 | 0));
    const body = new T.CylinderGeometry(r * 0.98, r * 0.7, h, seg, 3, true); jitter(body, Math.min(0.6, r * 0.08), i + 3, 0.6); place(body, o.x, o.y - h / 2 - 0.45, o.z); B.add(rockM, body);
    const under = new T.ConeGeometry(r * 0.7, h * 1.4, seg, 3); jitter(under, Math.min(0.8, r * 0.1), i + 11, 0.5); place(under, o.x, o.y - h - h * 0.7 - 0.1, o.z, Math.PI); B.add(rockM, under);
    const top = new T.CylinderGeometry(r, r * 0.99, 0.3, seg, 1); topUV(top, o.x, o.z); place(top, o.x, o.y - 0.15, o.z); B.add(topM, top);
    cyls.push({ x: o.x, z: o.z, r, y0: o.y - h, y1: o.y, kind: 'top', mat: th.top });
  });
  // slabs: box platforms with a top surface (y = top)
  (def.slabs || []).forEach(o => {
    const h = o.h ?? 1.2, mat = MAT[o.m || 'rock'] || rockM;
    const g = rbox(o.w, h, o.d, 0.12, 2); place(g, o.x, o.y - h / 2, o.z, 0, o.ry || 0); B.add(mat, g);
    if (!o.m || o.m === 'rock') { const t = new T.BoxGeometry(o.w + 0.04, 0.12, o.d + 0.04); topUV(t, o.x, o.z); place(t, o.x, o.y - 0.05, o.z, 0, o.ry || 0); B.add(topM, t); }
    solids.push(box(o.x, o.y - h, o.z, o.w, h, o.d, o.m === 'metal' ? 'metal' : th.top));
  });
  // walls / pillars / steps (y = bottom)
  (def.walls || []).forEach(o => {
    const mat = MAT[o.m || 'stone'] || M.stoneClean; const g = o.round ? new T.CylinderGeometry(o.w / 2, o.w / 2, o.h, 20) : rbox(o.w, o.h, o.d, 0.1, 2); place(g, o.x, o.y + o.h / 2, o.z); B.add(mat, g, o.m !== 'glass');
    if (o.trim) { const t = new T.BoxGeometry(o.w + 0.1, 0.2, (o.d || o.w) + 0.1); place(t, o.x, o.y + o.h, o.z); B.add(trimM, t); }
    if (!o.ghost) solids.push(box(o.x, o.y, o.z, o.w, o.h, o.d || o.w, o.m === 'metal' ? 'metal' : 'stone'));
  });
  // rift panels (thin ceramic slabs with a glowing frame; rifts only stick here)
  const pT = panelTex(); const pM = new T.MeshStandardMaterial({ map: pT, roughness: 0.35, metalness: 0.05, emissive: 0xffffff, emissiveIntensity: 0.55, emissiveMap: pT });
  (def.panels || []).forEach((o, i) => {
    const n = new T.Vector3(...({ '+x': [1, 0, 0], '-x': [-1, 0, 0], '+z': [0, 0, 1], '-z': [0, 0, -1], '+y': [0, 1, 0], '-y': [0, -1, 0] })[o.n]);
    const th2 = 0.25; let w, h, d;
    if (n.y) { w = o.w; h = th2; d = o.h; } else if (n.x) { w = th2; h = o.h; d = o.w; } else { w = o.w; h = o.h; d = th2; }
    const off = 0.1; const cx = o.x - n.x * (th2 / 2 - off), cz = o.z - n.z * (th2 / 2 - off), cy = n.y ? o.y - th2 / 2 + off : o.y;
    const g = new T.BoxGeometry(w, h, d); place(g, cx, cy, cz); B.add(pM, g);
    const fr = new T.BoxGeometry(n.x ? w : w + 0.18, n.y ? h : h + 0.18, n.z ? d : d + 0.18); place(fr, cx - n.x * 0.05, cy - n.y * 0.05, cz - n.z * 0.05); B.add(trimM, fr);
    solids.push(box(cx, cy - h / 2, cz, w, h, d, 'metal'));
    // tangent axes (u = horizontal along the panel, v = up or along z for floors)
    const up = n.y ? new T.Vector3(0, 0, -1) : new T.Vector3(0, 1, 0); const u = new T.Vector3().crossVectors(up, n).normalize();
    panels.push({ i, c: new T.Vector3(o.x + n.x * off, o.y + n.y * off, o.z + n.z * off), n, u, v: up, w: o.w, h: o.h, id: o.id });
  });
  decorate(def, th, B, MAT, root, cyls, solids, G);
  B.flush();
  // sky + backdrop
  const S = def.sky || {};
  let dome = null;
  if (S.dome) { G.setSky({ elev: S.elev ?? 20, az: S.az ?? 200, envColor: S.env ?? 0x403050, envI: S.envI ?? 0.9, bg: 0x000000, showSky: false, sunColor: S.sunColor, sunI: S.sunI ?? 2.2, hemiSky: S.hemiSky ?? 0xb8a8ff, hemiGround: S.hemiGround ?? 0x302040, hemiI: S.hemiI ?? 0.7, fog: S.fog ?? 0x2a1a40, fogD: S.fogD ?? 0.006, exposure: S.exposure ?? 1, grade: S.grade, sat: S.sat, bloom: S.bloom ?? 0.6, bloomT: S.bloomT ?? 0.9 }); G.scene.background = null; dome = skyDome(S.dome); root.add(dome); }
  else G.setSky({ elev: S.elev ?? 8, az: S.az ?? 210, turb: S.turb ?? 8, rayleigh: S.rayleigh ?? 2.6, mie: S.mie ?? 0.006, sunColor: S.sunColor ?? 0xffc890, sunI: S.sunI ?? 2.6, hemiSky: S.hemiSky ?? 0xffc8a8, hemiGround: S.hemiGround ?? 0x403028, hemiI: S.hemiI ?? 0.65, fog: S.fog ?? 0xd8a088, fogD: S.fogD ?? 0.007, exposure: S.exposure ?? 0.9, grade: S.grade, sat: S.sat, bloom: S.bloom ?? 0.5, bloomT: S.bloomT ?? 0.9, envI: S.envI ?? 0.9 });
  const pls = (def.planets || []).map(p => planet(p, root));
  const floor = floorPlane(th.below, th.belowC, def.floorY ?? -30, root, Q);
  // drifting motes / sparks
  const NM = Q.motes || 60, mg = new T.BufferGeometry(), mp = new Float32Array(NM * 3), r = rng(def.decor?.seed || 5); const ext = def.extent || 60;
  for (let i = 0; i < NM; i++) { mp[i * 3] = (r() - 0.5) * ext * 2; mp[i * 3 + 1] = r() * 18 - 2; mp[i * 3 + 2] = (r() - 0.5) * ext * 2; }
  mg.setAttribute('position', new T.BufferAttribute(mp, 3));
  const motes = new T.Points(mg, new T.PointsMaterial({ map: glowTex(), color: def.moteC ?? 0xffd8a0, size: 0.35, transparent: true, opacity: 0.8, depthWrite: false, blending: T.AdditiveBlending })); motes.frustumCulled = false; root.add(motes);
  const anim = root.userData.anim || [];
  return {
    root, solids, cyls, panels, mats: MAT,
    update(dt, t, cam) {
      if (dome) dome.position.copy(cam.position);
      for (const p of pls) p.userData.spin.rotation.y += dt * 0.01;
      if (floor) floor.update(t);
      const a = motes.geometry.attributes.position; for (let i = 0; i < NM; i++) { a.array[i * 3 + 1] += Math.sin(t * 0.7 + i) * 0.004 + 0.003; if (a.array[i * 3 + 1] > 20) a.array[i * 3 + 1] = -2; } a.needsUpdate = true;
      for (const f of anim) f(dt, t);
    },
    dispose() { G.scene.remove(root); root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); },
  };
}
export const box = (x, y, z, w, h, d, kind = 'stone') => ({ x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2, solid: true, kind });

// ---------- themed decor ----------
function spotsOn(def, r, n, avoid) { // random points on island tops away from gameplay spots
  const out = []; const isl = def.islands || []; if (!isl.length) return out; let tries = 0;
  while (out.length < n && tries++ < n * 12) { const o = isl[(r() * isl.length) | 0]; if (o.noDecor) continue; const a = r() * Math.PI * 2, rr = o.r * (0.45 + r() * 0.48); const x = o.x + Math.cos(a) * rr, z = o.z + Math.sin(a) * rr;
    if (avoid.some(p => Math.hypot(p[0] - x, p[1] - z) < (p[2] || 2.6))) continue; out.push([x, o.y, z, r(), o]); }
  return out;
}
function decorate(def, th, B, MAT, root, cyls, solids, G) {
  const D = def.decor || {}; const r = rng(D.seed || 7); const Q = G.Q; const k = Q.trees ?? 1; const anim = root.userData.anim = [];
  const avoid = [...(def.keep || [])]; for (const s of def.slabs || []) avoid.push([s.x, s.z, Math.max(s.w, s.d) / 2 + 1]); for (const w of def.walls || []) avoid.push([w.x, w.z, Math.max(w.w, w.d || w.w) / 2 + 1]); for (const p of def.panels || []) avoid.push([p.x, p.z, 3]);
  const n = Math.round((D.n ?? 40) * k); const spots = spotsOn(def, r, n, avoid);
  const tree = (x, y, z, s, leafC, trunkC) => { // twisted alien tree: bent trunk + layered leaf clouds
    const bark = MAT.bark || (MAT.bark = new T.MeshStandardMaterial({ ...(() => { const b = barkTex('oak'); return { map: b.map, normalMap: b.normal }; })(), roughness: 0.9, color: trunkC }));
    const lm = MAT['leaf' + leafC] || (MAT['leaf' + leafC] = new T.MeshStandardMaterial({ color: leafC, roughness: 0.8, flatShading: true }));
    const h = 3.5 * s; let px = x, pz = z, py = y; const bend = r() * Math.PI * 2;
    for (let i = 0; i < 4; i++) { const seg = new T.CylinderGeometry(0.22 * s * (1 - i * 0.18), 0.3 * s * (1 - i * 0.15), h / 4 + 0.05, 8); const ox = Math.cos(bend) * 0.25 * s * i, oz = Math.sin(bend) * 0.25 * s * i; place(seg, x + ox, py + h / 8, z + oz, Math.sin(bend) * 0.15, 0, -Math.cos(bend) * 0.15); B.add(bark, seg); py += h / 4; px = x + ox; pz = z + oz; }
    for (let i = 0; i < 4; i++) { const l = new T.IcosahedronGeometry(1.1 * s * (1 - i * 0.12), 1); jitter(l, 0.25 * s, i + (x | 0), 1.2); place(l, px + (r() - 0.5) * 1.6 * s, py + (r() - 0.2) * 0.9 * s, pz + (r() - 0.5) * 1.6 * s); B.add(lm, l); }
    cyls.push({ x, z, r: 0.35 * s, y0: y, y1: y + h, kind: 'wood' });
  };
  if (th.top === 'grass') { // Hollowmere: dusk trees, glowing lamp-flowers, stone lab ruins, greenhouse frames
    for (const [x, y, z, q] of spots) {
      if (q < 0.4) tree(x, y, z, 0.8 + r() * 0.6, [0xd2572e, 0xe08a2e, 0xb8463a, 0x9a6ad0][(r() * 4) | 0], 0x6a5040);
      else if (q < 0.75) { const fm = MAT.flower || (MAT.flower = em(0xfff0c0, 0xffa040, 1.4)); const st = MAT.stem || (MAT.stem = new T.MeshStandardMaterial({ color: 0x3f6a2a, roughness: 0.8 }));
        for (let j = 0; j < 3; j++) { const ox = (r() - 0.5) * 1.2, oz = (r() - 0.5) * 1.2, hh = 0.5 + r() * 0.7; const s = new T.CylinderGeometry(0.03, 0.04, hh, 5); place(s, x + ox, y + hh / 2, z + oz); B.add(st, s, false); const b = new T.SphereGeometry(0.12, 8, 6); place(b, x + ox, y + hh, z + oz); B.add(fm, b, false); } }
      else { const g = new T.DodecahedronGeometry(0.4 + r() * 0.5, 0); jitter(g, 0.1, x | 0); place(g, x, y + 0.2, z, r(), r(), r()); B.add(MAT.rock, g); }
    }
  }
  if (th.top === 'coral') { // reef: crystal spires, coral fans, swaying kelp
    const cm = new T.MeshPhysicalMaterial({ color: 0x9ff4ff, emissive: 0x2ac8e8, emissiveIntensity: 0.6, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.82, clearcoat: 1 });
    const fan = MAT.fan || (MAT.fan = new T.MeshStandardMaterial({ color: 0xff7aa8, roughness: 0.7, side: T.DoubleSide }));
    for (const [x, y, z, q] of spots) {
      if (q < 0.45) { for (let j = 0; j < 3; j++) { const h = 1.2 + r() * 3.2; const g = new T.OctahedronGeometry(0.5, 0); g.scale(0.5 + r() * 0.3, h, 0.5 + r() * 0.3); place(g, x + (r() - 0.5) * 1.4, y + h * 0.4, z + (r() - 0.5) * 1.4, (r() - 0.5) * 0.4, r() * 3, (r() - 0.5) * 0.4); B.add(cm, g, false); } }
      else if (q < 0.75) { const g = new T.CircleGeometry(0.9 + r() * 0.6, 12, 0, Math.PI); jitter(g, 0.08, x | 0); place(g, x, y + 0.1, z, 0, r() * 3, 0); B.add(fan, g, false); }
      else { const kelp = MAT.kelp || (MAT.kelp = windify(new T.MeshStandardMaterial({ color: 0x4a9a5a, roughness: 0.7, side: T.DoubleSide }), 3, 0.4, 0.05)); const hh = 2 + r() * 2.5; const g = new T.PlaneGeometry(0.35, hh, 1, 6); g.translate(0, hh / 2, 0); place(g, x, y, z, 0, r() * 3); B.add(kelp, g, false); }
    }
  }
  if (th.top === 'sand') { // dunes: rock arches, wreck ribs, sun-banners, sand piles
    const ribM = MAT.rib || (MAT.rib = new T.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 0.85 }));
    for (const [x, y, z, q, o] of spots) {
      if (q < 0.35) { const g = new T.TorusGeometry(1.6 + r(), 0.35, 8, 16, Math.PI); jitter(g, 0.12, x | 0); place(g, x, y, z, 0, r() * 3); B.add(MAT.rock, g); }
      else if (q < 0.6) { for (let j = 0; j < 4; j++) { const g = new T.TorusGeometry(1.4, 0.12, 6, 12, Math.PI * 0.8); place(g, x + j * 0.7, y - 0.2, z, 0, Math.PI / 2, 0.2); B.add(ribM, g); } }
      else { const g = new T.SphereGeometry(1 + r() * 0.8, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1.4, 0.45, 1); place(g, x, y - 0.05, z); B.add(MAT.top, g, false); }
    }
  }
  if (th.top === 'ice') { // frost: ice spires, snow mounds, frozen antenna masts
    const im = new T.MeshPhysicalMaterial({ color: 0xd8f0ff, roughness: 0.1, metalness: 0, transmission: 0, transparent: true, opacity: 0.88, clearcoat: 1, emissive: 0x3a6a8a, emissiveIntensity: 0.15 });
    const snow = MAT.snow || (MAT.snow = new T.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.9 }));
    for (const [x, y, z, q] of spots) {
      if (q < 0.5) { const h = 1.5 + r() * 4; const g = new T.ConeGeometry(0.4 + r() * 0.4, h, 6); jitter(g, 0.08, x | 0); place(g, x, y + h / 2, z, (r() - 0.5) * 0.3, r() * 3, (r() - 0.5) * 0.3); B.add(im, g, false); }
      else if (q < 0.85) { const g = new T.SphereGeometry(0.8 + r() * 0.7, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1.3, 0.5, 1); place(g, x, y, z); B.add(snow, g, false); }
      else { const g = new T.CylinderGeometry(0.06, 0.08, 4, 6); place(g, x, y + 2, z); B.add(MAT.metal, g); const d = new T.SphereGeometry(0.25, 10, 8); place(d, x, y + 4, z); B.add(MAT.glow, d, false); }
    }
  }
  if (th.top === 'neon') { // bazaar: shop towers with glowing windows, signs, awnings
    const win = winTex(); const wM = new T.MeshStandardMaterial({ map: win, emissiveMap: win, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.6, color: 0x40385a });
    const neonC = [0xff3d9a, 0x3dffe0, 0xffd23f, 0x9a6bff];
    for (const [x, y, z, q] of spots) {
      if (q < 0.5) { const w = 2 + r() * 2, h = 4 + r() * 8; const g = new T.BoxGeometry(w, h, w); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 2, uv.getY(i) * h / 4); place(g, x, y + h / 2, z); B.add(wM, g); solids.push(box(x, y, z, w, h, w, 'metal'));
        const c = neonC[(r() * 4) | 0], sg = new T.BoxGeometry(w * 0.8, 0.5, 0.12); place(sg, x, y + h * (0.4 + r() * 0.4), z + w / 2 + 0.08); B.add(MAT['n' + c] || (MAT['n' + c] = em(c, c, 2.4)), sg, false); }
      else { const c = neonC[(r() * 4) | 0]; const g = new T.CylinderGeometry(0.05, 0.05, 2.5, 6); place(g, x, y + 1.25, z); B.add(MAT.metal, g); const l = new T.SphereGeometry(0.22, 10, 8); place(l, x, y + 2.6, z); B.add(MAT['n' + c] || (MAT['n' + c] = em(c, c, 2.4)), l, false); }
    }
  }
  if (th.top === 'obsidian') { // hollow star: dark spires with violet seams, floating shards
    const sp = MAT.spire || (MAT.spire = new T.MeshStandardMaterial({ color: 0x241c30, roughness: 0.3, metalness: 0.5, emissive: 0x5a1aa0, emissiveIntensity: 0.25 }));
    for (const [x, y, z, q] of spots) {
      if (q < 0.6) { const h = 2 + r() * 6; const g = new T.CylinderGeometry(0.05, 0.6 + r() * 0.5, h, 5); jitter(g, 0.1, x | 0); place(g, x, y + h / 2, z, (r() - 0.5) * 0.2, r() * 3); B.add(sp, g); }
      else { const g = new T.OctahedronGeometry(0.4 + r() * 0.4); place(g, x, y + 2 + r() * 3, z, r(), r(), r()); B.add(MAT.glow, g, false); }
    }
  }
  // floating rock bits far away (depth + scale)
  const far = Math.round((D.far ?? 30) * k), ext = def.extent || 60;
  for (let i = 0; i < far; i++) { const a = r() * Math.PI * 2, d = ext * (0.9 + r() * 1.4), s = 1.5 + r() * 5; const g = new T.DodecahedronGeometry(s, 1); jitter(g, s * 0.25, i + 40, 0.4); g.scale(1, 0.6, 1); place(g, (def.cx || 0) + Math.cos(a) * d, (r() - 0.6) * 30, (def.cz || 0) + Math.sin(a) * d, r(), r(), r()); B.add(MAT.rock, g, false);
    if (th.top === 'grass' || th.top === 'coral') { const t = new T.CylinderGeometry(s * 0.9, s * 0.9, 0.3, 10); place(t, (def.cx || 0) + Math.cos(a) * d, 0, (def.cz || 0) + Math.sin(a) * d); t.dispose(); } }
}
let winTx = null;
function winTex() {
  if (winTx) return winTx; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#0a0812'; g.fillRect(0, 0, 128, 128); const r = rng(3);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) { if (r() < 0.35) continue; g.fillStyle = ['#ffcf7a', '#7ae8ff', '#ff8ad0', '#fff1c0'][(r() * 4) | 0]; g.globalAlpha = 0.5 + r() * 0.5; g.fillRect(x * 32 + 6, y * 16 + 4, 20, 9); }
  winTx = new T.CanvasTexture(c); winTx.colorSpace = T.SRGBColorSpace; winTx.wrapS = winTx.wrapT = T.RepeatWrapping; return winTx;
}
