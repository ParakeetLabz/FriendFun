// Gear Fury world kit — original arenas, textures and robot models (all drawn in code).
// makeKit(G) -> { arena(i), robot(kind), sprite(color,size), glowTex, M (materials), geo helpers }
export const ARENAS = [
  { name: 'Smelter Pit', H: 24, sky: 0x3b1a24, skyTop: 0x1a0a14, floor: 0x4a423d, accent: 0xff7a1a, wall: 0x3d3633, metal: 0x6e655e, start: [0, 20], exit: [0, 15],
    solids: [['pillar', -12, -12, 2.6, 2.6, 9], ['pillar', 12, -12, 2.6, 2.6, 9], ['pillar', -12, 12, 2.6, 2.6, 9], ['pillar', 12, 12, 2.6, 2.6, 9],
      ['furnace', 0, 0, 5.6, 5.6, 3.6], ['plat', -18, 0, 8, 12, 2], ['step', -12.9, 0, 2, 4, 1], ['plat', 18, 0, 8, 12, 2], ['step', 12.9, 0, 2, 4, 1],
      ['crate', 5, -17, 1.8, 1.8, 1.8], ['crate', 6.9, -17, 1.8, 1.8, 1.8], ['crate', 5.9, -17, 1.6, 1.6, 1.6, 1.8], ['crate', -6, 17, 1.8, 1.8, 1.8], ['crate', -4.3, 18.3, 1.4, 1.4, 1.4],
      ['cover', 0, -9, 6, 1, 1.3], ['cover', -7, 6, 1, 5, 1.3]],
    turrets: [[-18, 2, -4], [18, 2, 4], [-18, 2, 4], [18, 2, -4], [0, 0, -21], [8, 0, 21]] },
  { name: 'Coolant Yard', H: 26, sky: 0x14485a, skyTop: 0x07161f, floor: 0x36434d, accent: 0x2de2e6, wall: 0x2c3a44, metal: 0x63717c, start: [0, 22], exit: [0, 14],
    solids: [['tank', -9, -9, 4.8, 4.8, 6.5], ['tank', 9, -9, 4.8, 4.8, 6.5], ['tank', -9, 9, 4.8, 4.8, 6.5], ['tank', 9, 9, 4.8, 4.8, 6.5],
      ['plat', 0, -22, 30, 4, 2.2], ['step', -16.5, -22, 3, 4, 1.1], ['step', 16.5, -22, 3, 4, 1.1],
      ['cover', 0, 0, 8, 1.2, 1.4], ['crate', 18, 10, 2, 2, 2], ['crate', 19.6, 12.2, 1.6, 1.6, 1.6], ['crate', 18, 10, 1.4, 1.4, 1.4, 2], ['crate', -18, 12, 2, 2, 2], ['crate', -16.2, 10.6, 1.6, 1.6, 1.6],
      ['pillar', -21, 4, 2, 2, 8], ['pillar', 21, 4, 2, 2, 8]],
    turrets: [[0, 2.2, -22], [-10, 2.2, -22], [10, 2.2, -22], [0, 0, 23], [-23, 0, -8], [23, 0, -8]] },
  { name: 'Gear Spire', H: 28, sky: 0x2a1a4a, skyTop: 0x0c0718, floor: 0x332c44, accent: 0xc77dff, wall: 0x2a2438, metal: 0x6a6280, start: [0, 23], exit: [0, 0],
    solids: [['pillar', 14.7, 8.5, 2.6, 2.6, 10], ['pillar', -14.7, 8.5, 2.6, 2.6, 10], ['pillar', 14.7, -8.5, 2.6, 2.6, 10], ['pillar', -14.7, -8.5, 2.6, 2.6, 10], ['pillar', 0, 17, 2.6, 2.6, 10], ['pillar', 0, -17, 2.6, 2.6, 10],
      ['plat', 10, 10, 5, 5, 0.6, 1.4], ['plat', -10, 10, 5, 5, 0.6, 1.4], ['plat', 10, -10, 5, 5, 0.6, 1.4], ['plat', -10, -10, 5, 5, 0.6, 1.4], ['step', 0, 0, 7, 7, 0.45]],
    turrets: [[10, 2, 10], [-10, 2, -10], [10, 2, -10], [-10, 2, 10], [0, 0, -25], [0, 0, 25]] },
];

export function makeKit(G) {
  const T = G.T, GC = {}, MC = {};
  const geo = (k, f) => GC[k] || (GC[k] = f());
  const rbox = (w, h, d) => geo('r' + w + ',' + h + ',' + d, () => Math.min(w, h, d) >= 0.16 ? new T.RoundedBoxGeometry(w, h, d, 2, Math.min(0.1, Math.min(w, h, d) * 0.2)) : new T.BoxGeometry(w, h, d));
  const box = (w, h, d) => geo('b' + w + ',' + h + ',' + d, () => new T.BoxGeometry(w, h, d));
  const cyl = (a, b, h, n = 16) => geo('c' + a + ',' + b + ',' + h + ',' + n, () => new T.CylinderGeometry(a, b, h, n));
  const sph = (r, a = 16, b = 12) => geo('s' + r + ',' + a, () => new T.SphereGeometry(r, a, b));
  const tor = (r, t, a = 8, b = 24) => geo('t' + r + ',' + t + ',' + b, () => new T.TorusGeometry(r, t, a, b));
  const std = (c, m = 0.35, r = 0.5, e) => { const k = 's' + c + m + r + (e || ''); return MC[k] || (MC[k] = new T.MeshStandardMaterial({ color: c, metalness: m, roughness: r, emissive: e || 0, emissiveIntensity: e ? 1 : 0 })); };
  const bas = c => MC['b' + c] || (MC['b' + c] = new T.MeshBasicMaterial({ color: c }));
  const add = c => MC['a' + c] || (MC['a' + c] = new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false }));
  const mesh = (g, m, x = 0, y = 0, z = 0, p) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); if (p) p.add(o); return o; };
  const cnv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
  const hex = n => '#' + new T.Color(n).getHexString();
  const shadeHex = (n, f) => '#' + new T.Color(n).multiplyScalar(f).getHexString();
  const glowTex = cnv(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#ffffff'); r.addColorStop(0.25, 'rgba(255,255,255,.75)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  const sprite = (color, size, op = 1) => { const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false })); s.scale.set(size, size, 1); return s; };
  const hazard = cnv(128, 32, (g, w, h) => { g.fillStyle = '#1b1b22'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffc43d'; for (let x = -32; x < w + 32; x += 32) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 16, h); g.lineTo(x + 32, 0); g.lineTo(x + 16, 0); g.fill(); } });
  hazard.wrapS = 1000;
  const hazM = new T.MeshStandardMaterial({ map: hazard, roughness: 0.6, metalness: 0.2 });
  const crateTex = cnv(128, 128, (g) => { g.fillStyle = '#7a5a3a'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#5c4129'; for (let y = 0; y < 128; y += 21) g.fillRect(0, y, 128, 3);
    g.strokeStyle = '#3e2c1c'; g.lineWidth = 12; g.strokeRect(6, 6, 116, 116); g.beginPath(); g.moveTo(12, 12); g.lineTo(116, 116); g.stroke();
    g.fillStyle = '#c9c2b5'; [[10, 10], [118, 10], [10, 118], [118, 118]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }); });
  const crateM = new T.MeshStandardMaterial({ map: crateTex, roughness: 0.8, metalness: 0.05 });
  const built = [];

  // merge same-material sibling meshes (no children, not marked dyn) into one mesh each — cuts draw calls a lot
  const m4 = new T.Matrix4(), vv = new T.Vector3();
  function mergeSiblings(root) {
    const parents = []; root.traverse(o => { if (o.children.length > 1) parents.push(o); });
    for (const par of parents) {
      const by = new Map();
      for (const c of par.children) { if (!c.isMesh || c.children.length || c.userData.dyn || !c.geometry.attributes.uv) continue; const k = c.material.uuid; if (!by.has(k)) by.set(k, []); by.get(k).push(c); }
      for (const list of by.values()) {
        if (list.length < 2) continue;
        let nv = 0, ni = 0; for (const c of list) { nv += c.geometry.attributes.position.count; ni += c.geometry.index ? c.geometry.index.count : c.geometry.attributes.position.count; }
        const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni);
        let ov = 0, oi = 0;
        for (const c of list) { c.updateMatrix(); m4.copy(c.matrix); const ga = c.geometry.attributes, n = ga.position.count;
          for (let i = 0; i < n; i++) { vv.fromBufferAttribute(ga.position, i).applyMatrix4(m4); pos.set([vv.x, vv.y, vv.z], (ov + i) * 3); vv.fromBufferAttribute(ga.normal, i).transformDirection(m4); nor.set([vv.x, vv.y, vv.z], (ov + i) * 3); uv[(ov + i) * 2] = ga.uv.getX(i); uv[(ov + i) * 2 + 1] = ga.uv.getY(i); }
          if (c.geometry.index) { const ix = c.geometry.index.array; for (let i = 0; i < ix.length; i++) idx[oi++] = ix[i] + ov; } else for (let i = 0; i < n; i++) idx[oi++] = ov + i;
          ov += n; par.remove(c); }
        const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); bg.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); bg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        bg.setIndex(Array.from(idx)); bg.computeBoundingSphere(); bg.userData.merged = true;
        const mm = new T.Mesh(bg, list[0].material); par.add(mm);
      }
    }
  }

  function floorTex(A) {
    const t = cnv(256, 256, (g) => {
      g.fillStyle = hex(A.floor); g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const v = 0.86 + ((i * 7 + j * 3) % 5) * 0.04; g.fillStyle = shadeHex(A.floor, v); g.fillRect(i * 64 + 3, j * 64 + 3, 58, 58);
        g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(i * 64 + 3, j * 64 + 58, 58, 3); g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(i * 64 + 3, j * 64 + 3, 58, 2);
        g.fillStyle = 'rgba(255,255,255,.18)'; [[8, 8], [55, 8], [8, 55], [55, 55]].forEach(([x, y]) => g.fillRect(i * 64 + x, j * 64 + y, 3, 3)); }
      g.strokeStyle = hex(A.accent); g.globalAlpha = 0.18; g.lineWidth = 2; g.strokeRect(1, 1, 254, 254); g.globalAlpha = 1;
      for (let k = 0; k < 40; k++) { g.fillStyle = 'rgba(0,0,0,' + (Math.random() * 0.12) + ')'; g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 10, 1 + Math.random() * 3); }
    });
    t.wrapS = t.wrapT = 1000; t.repeat.set(A.H / 4, A.H / 4); return t;
  }
  function wallTex(A) {
    const t = cnv(128, 256, (g) => {
      g.fillStyle = hex(A.wall); g.fillRect(0, 0, 128, 256);
      g.fillStyle = shadeHex(A.wall, 1.25); g.fillRect(6, 6, 54, 244); g.fillRect(68, 6, 54, 244);
      g.fillStyle = shadeHex(A.wall, 0.7); g.fillRect(6, 120, 116, 8); g.fillRect(60, 0, 8, 256);
      g.fillStyle = 'rgba(255,255,255,.2)'; for (let y = 14; y < 256; y += 40) { g.fillRect(12, y, 3, 3); g.fillRect(112, y, 3, 3); }
      g.fillStyle = hex(A.accent); g.globalAlpha = 0.5; g.fillRect(28, 60, 18, 4); g.fillRect(84, 180, 18, 4); g.globalAlpha = 1;
    });
    t.wrapS = 1000; return t;
  }
  function gear(r, teeth, mat, depth = 0.4) {
    const g = new T.Group(); mesh(tor(r, r * 0.22, 6, 24), mat, 0, 0, 0, g);
    const tg = box(r * 0.32, r * 0.34, depth); for (let i = 0; i < teeth; i++) { const a = i / teeth * Math.PI * 2; const m = mesh(tg, mat, Math.cos(a) * r * 1.2, Math.sin(a) * r * 1.2, 0, g); m.rotation.z = a; }
    for (let i = 0; i < 3; i++) { const s = mesh(box(r * 2, r * 0.14, depth * 0.6), mat, 0, 0, 0, g); s.rotation.z = i * Math.PI / 3; }
    mesh(cyl(r * 0.28, r * 0.28, depth * 1.4, 12), mat, 0, 0, 0, g).rotation.x = Math.PI / 2;
    return g;
  }

  function arena(i) {
    if (built[i]) return built[i];
    const A = ARENAS[i], H = A.H, g = new T.Group(), boxes = [], anim = [];
    const metal = std(A.metal, 0.55, 0.42), dark = std(A.wall, 0.3, 0.7), acc = bas(A.accent), accAdd = add(A.accent), gold = std(0xffc43d, 0.7, 0.3);
    const fl = mesh(new T.PlaneGeometry(H * 2, H * 2), new T.MeshStandardMaterial({ map: floorTex(A), roughness: 0.75, metalness: 0.25 }), 0, 0, 0, g); fl.rotation.x = -Math.PI / 2;
    // glowing floor lines
    const ln = (w, d, x, z) => mesh(box(w, 0.04, d), acc, x, 0.02, z, g);
    const q = H * 0.62; ln(q * 2, 0.18, 0, -q); ln(q * 2, 0.18, 0, q); ln(0.18, q * 2, -q, 0); ln(0.18, q * 2, q, 0);
    for (let k = -1; k <= 1; k += 2) { ln(0.12, H * 0.5, k * 2.2, H * 0.62 + 0.0); }
    // walls
    const wt = wallTex(A), WH = 10;
    [[0, -H - 1, H * 2 + 4, 2], [0, H + 1, H * 2 + 4, 2], [-H - 1, 0, 2, H * 2 + 4], [H + 1, 0, 2, H * 2 + 4]].forEach(([x, z, w, d], k) => {
      const t = wt.clone(); t.needsUpdate = true; t.repeat.set(Math.max(w, d) / 5, 1);
      mesh(box(w, WH, d), new T.MeshStandardMaterial({ map: t, roughness: 0.7, metalness: 0.3 }), x, WH / 2, z, g);
      boxes.push([x - w / 2, 0, z - d / 2, x + w / 2, 40, z + d / 2]);
      const along = k < 2, L = (along ? w : d) - 4, inX = along ? 0 : (x < 0 ? 0.98 : -0.98), inZ = along ? (z < 0 ? 0.98 : -0.98) : 0;
      const strip = (y, th, m) => mesh(along ? box(L, th, 0.1) : box(0.1, th, L), m, x + inX * 1.04, y, z + inZ * 1.04, g);
      strip(0.6, 0.5, hazM); strip(1.2, 0.08, acc); strip(6.4, 0.12, acc); strip(WH, 0.5, metal);
      for (let s = -L / 2 + 3; s < L / 2; s += 6) { const bx = along ? s : x + inX * 1.2, bz = along ? z + inZ * 1.2 : s; mesh(box(along ? 0.7 : 0.5, WH, along ? 0.5 : 0.7), metal, along ? bx : bx, WH / 2, bz, g); }
      // pipes
      const pipe = mesh(cyl(0.28, 0.28, L, 10), std(0x8a7f74, 0.6, 0.35), x + inX * 1.3, 8.2, z + inZ * 1.3, g); pipe.rotation[along ? 'z' : 'x'] = Math.PI / 2;
      // wall gears
      for (let s = -1; s <= 1; s += 2) { const gr = gear(1.6, 10, s < 0 ? gold : metal); gr.userData.dyn = true; gr.position.set(along ? s * H * 0.45 : x + inX * 1.5, 5.2, along ? z + inZ * 1.5 : s * H * 0.45); if (!along) gr.rotation.y = Math.PI / 2; g.add(gr); const sp = (s < 0 ? 0.5 : -0.7) * (k % 2 ? 1 : -1); anim.push((dt) => { gr.rotation.z += dt * sp; }); }
    });
    // skyline beyond the walls
    for (let k = 0; k < 26; k++) {
      const a = k / 26 * Math.PI * 2 + 0.1, r = H + 10 + (k * 37 % 13), h = 14 + (k * 53 % 19), w = 3 + (k % 3) * 1.5;
      const tw = mesh(box(w, h, w), std(new T.Color(A.wall).multiplyScalar(0.55).getHex(), 0.2, 0.9), Math.cos(a) * r, h / 2, Math.sin(a) * r, g);
      for (let wv = 0; wv < 4; wv++) mesh(box(w * 0.3, 0.4, 0.05), k % 2 ? acc : bas(0xffd9a0), 0, -h / 2 + 4 + wv * 2.6 + (k % 2), w / 2 + 0.03, tw).position.x = (wv % 2 - 0.5) * w * 0.4;
      tw.lookAt(0, h / 2, 0);
      if (k % 4 === 0) { const sm = sprite(A.accent, 6, 0.35); sm.position.set(0, h / 2 + 1, 0); tw.add(sm); }
    }
    // solids
    for (const s of A.solids) {
      const [kind, x, z, w, d, h, y0 = 0] = s; boxes.push([x - w / 2, y0, z - d / 2, x + w / 2, y0 + h, z + d / 2]);
      if (kind === 'pillar') {
        mesh(rbox(w, h, d), metal, x, h / 2, z, g); mesh(box(w + 0.5, 0.9, d + 0.5), dark, x, 0.45, z, g);
        mesh(box(w + 0.12, 0.6, d + 0.12), hazM, x, 1.3, z, g); mesh(box(w + 0.1, 0.16, d + 0.1), acc, x, h * 0.6, z, g); mesh(box(w + 0.4, 0.5, d + 0.4), dark, x, h - 0.25, z, g);
        const l = sprite(A.accent, 3.2, 0.8); l.position.set(x, h + 0.6, z); g.add(l); const lb = mesh(sph(0.35), acc, x, h + 0.5, z, g); lb.userData.dyn = true;
        anim.push((dt, t) => { l.material.opacity = 0.55 + Math.sin(t * 3 + x) * 0.25; lb.scale.setScalar(1 + Math.sin(t * 3 + x) * 0.15); });
      } else if (kind === 'furnace') {
        const r = w / 2; mesh(cyl(r, r * 1.08, h, 20), dark, x, h / 2, z, g);
        for (let b = 0; b < 3; b++) mesh(tor(r * 1.02, 0.12, 6, 28), metal, x, 0.6 + b * 1.2, z, g).rotation.x = Math.PI / 2;
        const core = mesh(cyl(r * 0.7, r * 0.7, 0.3, 20), bas(0xffa13a), x, h + 0.05, z, g); core.userData.dyn = true;
        for (let a = 0; a < 4; a++) { const o = mesh(box(1.2, 0.9, 0.2), bas(0xff6a1a), x + Math.sin(a * Math.PI / 2) * (r + 0.02), 1.3, z + Math.cos(a * Math.PI / 2) * (r + 0.02), g); o.rotation.y = a * Math.PI / 2; }
        const fg = sprite(0xff7a1a, 9, 0.6); fg.position.set(x, h + 1.2, z); g.add(fg);
        mesh(cyl(0.9, 1.1, 6, 12), metal, x + r * 0.5, h + 3, z - r * 0.5, g);
        anim.push((dt, t) => { fg.material.opacity = 0.45 + Math.sin(t * 5) * 0.12 + Math.sin(t * 13) * 0.05; core.material.color.setHSL(0.07 + Math.sin(t * 2) * 0.015, 1, 0.58); });
      } else if (kind === 'plat') {
        mesh(rbox(w, h, d), metal, x, y0 + h / 2, z, g); mesh(box(w + 0.06, 0.12, d + 0.06), acc, x, y0 + h - 0.08, z, g);
        if (y0 > 0) { const u = sprite(A.accent, Math.max(w, d) * 1.2, 0.35); u.position.set(x, y0 - 0.2, z); g.add(u); anim.push((dt, t) => { u.material.opacity = 0.25 + Math.sin(t * 2 + x) * 0.1; }); }
        else { for (let e = -1; e <= 1; e += 2) mesh(box(w * 0.9, 0.5, 0.06), hazM, x, 0.5, z + e * (d / 2 + 0.02), g); }
      } else if (kind === 'step' || kind === 'cover') {
        mesh(rbox(w, h, d), kind === 'cover' ? dark : metal, x, y0 + h / 2, z, g); mesh(box(w + 0.04, 0.12, d + 0.04), kind === 'cover' ? hazM : acc, x, y0 + h - 0.06, z, g);
      } else if (kind === 'crate') {
        mesh(rbox(w, h, d), crateM, x, y0 + h / 2, z, g);
      } else if (kind === 'tank') {
        const r = w / 2; mesh(cyl(r, r, h, 22), std(0xb7c4cc, 0.6, 0.3), x, h / 2, z, g);
        const dome = mesh(new T.SphereGeometry(r, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2), std(0xb7c4cc, 0.6, 0.3), x, h, z, g);
        for (let b = 0; b < 3; b++) mesh(tor(r + 0.04, 0.1, 6, 28), metal, x, 0.8 + b * 2.2, z, g).rotation.x = Math.PI / 2;
        const win = mesh(box(0.7, h * 0.6, 0.1), acc, x, h * 0.45, z + r + 0.02, g);
        const fill = mesh(box(0.5, h * 0.5, 0.12), bas(0xffffff), x, h * 0.4, z + r + 0.04, g); fill.userData.dyn = true;
        anim.push((dt, t) => { fill.scale.y = 0.6 + Math.sin(t * 0.8 + x) * 0.35; fill.position.y = 0.4 * h - (1 - fill.scale.y) * h * 0.25; });
        void dome; void win;
      }
    }
    // drifting embers / mist motes
    const N = G.hq ? 160 : 70, pos = new Float32Array(N * 3);
    for (let k = 0; k < N; k++) { pos[k * 3] = (Math.random() * 2 - 1) * H; pos[k * 3 + 1] = Math.random() * 12; pos[k * 3 + 2] = (Math.random() * 2 - 1) * H; }
    const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    const pts = new T.Points(pg, new T.PointsMaterial({ color: A.accent, size: 0.16, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false })); g.add(pts);
    anim.push((dt) => { const a = pg.attributes.position.array; for (let k = 0; k < N; k++) { a[k * 3 + 1] += dt * (0.4 + (k % 5) * 0.15); a[k * 3] += Math.sin(a[k * 3 + 1] + k) * dt * 0.3; if (a[k * 3 + 1] > 13) a[k * 3 + 1] = 0; } pg.attributes.position.needsUpdate = true; });
    // sky dome
    const skyT = cnv(4, 256, (c) => { const gr = c.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, hex(A.skyTop)); gr.addColorStop(0.55, hex(A.sky)); gr.addColorStop(1, shadeHex(A.sky, 1.5)); c.fillStyle = gr; c.fillRect(0, 0, 4, 256); });
    const sky = mesh(new T.SphereGeometry(180, 24, 12), new T.MeshBasicMaterial({ map: skyT, side: T.BackSide, fog: false, depthWrite: false }), 0, 0, 0, g); sky.renderOrder = -1;
    const moon = sprite(A.accent, 40, 0.5); moon.position.set(-60, 70, -120); moon.material.fog = false; g.add(moon);
    mergeSiblings(g);
    return (built[i] = { g, boxes, anim, A, H });
  }

  // ---------- robots (feet at y=0, facing +z) ----------
  function robot(kind) {
    const g = new T.Group(), parts = {};
    if (kind === 'scrapper') {
      const body = std(0xd9682b, 0.45, 0.45), dk = std(0x2d2f3a, 0.5, 0.5), st = std(0x9aa3b5, 0.7, 0.3);
      parts.legL = new T.Group(); parts.legR = new T.Group(); parts.legL.position.set(-0.32, 0.85, 0); parts.legR.position.set(0.32, 0.85, 0); g.add(parts.legL, parts.legR);
      [parts.legL, parts.legR].forEach(l => { mesh(rbox(0.26, 0.85, 0.3), dk, 0, -0.4, 0, l); mesh(rbox(0.36, 0.18, 0.5), st, 0, -0.78, 0.06, l); });
      parts.torso = new T.Group(); parts.torso.position.y = 1.1; g.add(parts.torso);
      mesh(rbox(1.0, 0.8, 0.7), body, 0, 0.1, 0, parts.torso); mesh(box(0.6, 0.18, 0.04), hazM, 0, -0.1, 0.36, parts.torso);
      mesh(cyl(0.12, 0.12, 0.3, 8), st, -0.32, 0.55, -0.2, parts.torso); mesh(cyl(0.12, 0.12, 0.3, 8), st, 0.32, 0.55, -0.2, parts.torso);
      const head = new T.Group(); head.position.set(0, 0.72, 0.05); parts.torso.add(head);
      mesh(rbox(0.62, 0.46, 0.55), dk, 0, 0, 0, head); parts.eye = mesh(sph(0.15), bas(0x37f0ff), 0, 0.02, 0.27, head); mesh(box(0.5, 0.06, 0.06), body, 0, 0.18, 0.28, head);
      const ant = mesh(cyl(0.02, 0.02, 0.35, 5), st, 0.18, 0.38, 0, head); mesh(sph(0.06, 8, 6), bas(0xffd23f), 0, 0.2, 0, ant);
      parts.armL = new T.Group(); parts.armR = new T.Group(); parts.armL.position.set(-0.62, 0.32, 0); parts.armR.position.set(0.62, 0.32, 0); parts.torso.add(parts.armL, parts.armR);
      [parts.armL, parts.armR].forEach((a, k) => { mesh(sph(0.17, 10, 8), st, 0, 0, 0, a); mesh(rbox(0.22, 0.6, 0.22), dk, 0, -0.32, 0.05, a);
        const saw = mesh(cyl(0.3, 0.3, 0.06, 12), st, 0, -0.68, 0.18, a); saw.rotation.z = Math.PI / 2; parts['saw' + k] = saw;
        mesh(tor(0.3, 0.03, 4, 12), bas(0xffd23f), 0, 0, 0, saw).rotation.y = Math.PI / 2; });
      Object.assign(parts, { r: 0.95, cy: 1.15, hp: 34 });
    } else if (kind === 'drone') {
      const sh = std(0x6c7a99, 0.7, 0.3), dk = std(0x23263a, 0.5, 0.5);
      parts.core = new T.Group(); g.add(parts.core);
      mesh(sph(0.55), sh, 0, 0, 0, parts.core); mesh(tor(0.68, 0.08, 6, 24), std(0xffc43d, 0.6, 0.3), 0, 0, 0, parts.core).rotation.x = Math.PI / 2;
      mesh(cyl(0.3, 0.38, 0.2, 14), dk, 0, 0, 0.45, parts.core).rotation.x = Math.PI / 2; parts.eye = mesh(sph(0.2), bas(0xff3b5c), 0, 0, 0.55, parts.core);
      parts.rot = [];
      for (let k = -1; k <= 1; k += 2) { mesh(box(0.9, 0.08, 0.12), dk, k * 0.7, 0.35, 0, parts.core); const hub = mesh(cyl(0.08, 0.08, 0.18, 8), dk, k * 1.1, 0.45, 0, parts.core);
        const bl = mesh(box(1.0, 0.03, 0.14), std(0xdde3ee, 0.4, 0.4), 0, 0.1, 0, hub); parts.rot.push(bl); const rg = sprite(0xffffff, 1.1, 0.15); rg.position.y = 0.1; hub.add(rg); }
      mesh(cyl(0.03, 0.03, 0.4, 5), dk, 0, -0.65, 0, parts.core); parts.tip = mesh(sph(0.08, 8, 6), bas(0xff3b5c), 0, -0.88, 0, parts.core);
      const gl = sprite(0xff3b5c, 1.6, 0.5); gl.position.z = 0.6; parts.core.add(gl); parts.glow = gl;
      Object.assign(parts, { r: 0.85, cy: 0, hp: 22 });
    } else if (kind === 'turret') {
      const sh = std(0x7b8499, 0.65, 0.35), dk = std(0x262836, 0.5, 0.5);
      mesh(cyl(1.0, 1.2, 0.5, 16), dk, 0, 0.25, 0, g); mesh(box(1.9, 0.12, 0.3), hazM, 0, 0.5, 0, g); mesh(cyl(0.45, 0.6, 1.0, 12), sh, 0, 1.0, 0, g);
      parts.head = new T.Group(); parts.head.position.y = 1.6; g.add(parts.head);
      mesh(rbox(1.2, 0.7, 1.0), sh, 0, 0, 0, parts.head); mesh(box(1.24, 0.12, 0.6), std(0x3dd6a0, 0.4, 0.4), 0, 0.3, -0.1, parts.head);
      for (let k = -1; k <= 1; k += 2) { const b = mesh(cyl(0.12, 0.14, 1.0, 10), dk, k * 0.3, -0.05, 0.8, parts.head); b.rotation.x = Math.PI / 2; mesh(tor(0.14, 0.04, 4, 10), bas(0x3dffb0), 0, 0.5, 0, b).rotation.x = Math.PI / 2; }
      parts.eye = mesh(sph(0.16), bas(0x3dffb0), 0, 0.05, 0.5, parts.head);
      parts.glow = sprite(0x3dffb0, 0.1, 0.9); parts.glow.position.set(0, 0, 1.3); parts.head.add(parts.glow);
      Object.assign(parts, { r: 1.05, cy: 1.35, hp: 48 });
    } else if (kind === 'boss') {
      const sh = std(0x8c5a2b, 0.55, 0.4), dk = std(0x24212e, 0.5, 0.5), gold = std(0xffc43d, 0.75, 0.25), st = std(0xa7afc0, 0.7, 0.3);
      parts.legL = new T.Group(); parts.legR = new T.Group(); parts.legL.position.set(-1.3, 3, 0); parts.legR.position.set(1.3, 3, 0); g.add(parts.legL, parts.legR);
      [parts.legL, parts.legR].forEach(l => { mesh(rbox(0.9, 3, 1.0), dk, 0, -1.4, 0, l); mesh(rbox(1.5, 0.5, 2.0), st, 0, -2.75, 0.3, l); mesh(sph(0.55, 12, 8), gold, 0, 0, 0, l); });
      parts.torso = new T.Group(); parts.torso.position.y = 4.2; g.add(parts.torso);
      mesh(rbox(3.4, 2.4, 2.2), sh, 0, 0, 0, parts.torso); mesh(box(2.6, 0.4, 0.06), hazM, 0, -0.9, 1.11, parts.torso);
      parts.eye = mesh(sph(0.55), bas(0xff7a1a), 0, 0.15, 1.05, parts.torso); parts.glow = sprite(0xff7a1a, 3.5, 0.7); parts.glow.position.set(0, 0.15, 1.4); parts.torso.add(parts.glow);
      mesh(tor(0.7, 0.12, 6, 20), gold, 0, 0.15, 1.1, parts.torso);
      parts.gear = gear(1.25, 12, gold, 0.5); parts.gear.position.set(0, 2.2, 0); parts.torso.add(parts.gear);
      mesh(sph(0.45, 12, 8), bas(0xffd23f), 0, 2.2, 0.25, parts.torso);
      for (let k = -1; k <= 1; k += 2) { const sp = new T.Group(); sp.position.set(k * 2.1, 0.6, 0); parts.torso.add(sp); mesh(rbox(1.0, 1.0, 1.0), st, 0, 0, 0, sp);
        const c = mesh(cyl(0.3, 0.36, 1.8, 12), dk, 0, -0.1, 0.9, sp); c.rotation.x = Math.PI / 2; mesh(tor(0.34, 0.06, 4, 12), bas(0xff7a1a), 0, 0.9, 0, c).rotation.x = Math.PI / 2;
        mesh(cyl(0.12, 0.12, 1.2, 6), dk, k * 0.2, 1.0, -0.4, sp); mesh(sph(0.16, 8, 6), bas(0xff3b5c), k * 0.2, 1.65, -0.4, sp); parts['arm' + (k < 0 ? 'L' : 'R')] = sp; }
      Object.assign(parts, { r: 2.6, cy: 4.2, hp: 1700 });
    }
    for (const v of Object.values(parts)) (Array.isArray(v) ? v : [v]).forEach(o => { if (o && o.isObject3D) o.userData.dyn = true; });
    mergeSiblings(g);
    const meshes = []; g.traverse(m => { if (m.isMesh && m.material && m.material.isMeshStandardMaterial) meshes.push(m); });
    return { g, parts, meshes };
  }
  return { mergeSiblings, arena, robot, sprite, glowTex, gear, mesh, box, rbox, cyl, sph, tor, std, bas, add, hazM };
}
