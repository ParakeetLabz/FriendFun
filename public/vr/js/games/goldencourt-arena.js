// Golden Court — arena + renderer pipeline (procedural: canvas textures, instanced crowd, verlet nets, reflective hardwood).
export const C = { HX: 14, HZ: 7.5, RIM_X: 12.42, RIM_Y: 3.05, RIM_R: 0.2286, BOARD_X: 12.8, BALL_R: 0.12, ARC: 6.75, CORNER_Z: 6.6 };
export const TEAMS = [
  { name: 'Bayview Blaze', abbr: 'BAY', main: '#f2672a', alt: '#ffffff', trim: '#1b2440', skin: 0x8d5a3b, hair: 0x1a1210 },
  { name: 'Northgate Tides', abbr: 'NGT', main: '#1fb8b0', alt: '#0e2342', trim: '#f4d35e', skin: 0xd9a27a, hair: 0x3b2414 },
];
const TIERS = { low: { pr: 1, refl: 0, bloom: 0, crowd: 0.45, shafts: 0, samples: 0 }, medium: { pr: 1.5, refl: 0.3, bloom: 0.5, crowd: 0.75, shafts: 1, samples: 2 }, high: { pr: 2, refl: 0.55, bloom: 1, crowd: 1, shafts: 1, samples: 4 } };
const rnd = (a, b) => a + Math.random() * (b - a);
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

export async function createWorld(T, host, opts = {}) {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.outputColorSpace = T.SRGBColorSpace;
  host.appendChild(renderer.domElement);
  renderer.info.autoReset = false;
  const scene = new T.Scene(); scene.background = new T.Color(0x05070d); scene.fog = new T.Fog(0x070a14, 34, 90);
  const camera = new T.PerspectiveCamera(36, 1, 0.1, 200); camera.layers.enable(1);
  const pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55;
  scene.add(new T.HemisphereLight(0xc6d6ff, 0x3a2a20, 0.55));
  const key = new T.DirectionalLight(0xfff0dc, 2.3); key.position.set(4, 20, 9); scene.add(key);
  const rim = new T.DirectionalLight(0x9cc4ff, 1.1); rim.position.set(-6, 10, -14); scene.add(rim);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const W = { T, renderer, scene, camera, C, tier: 'high', hoops: [], dyn: [], t: 0, excite: 0, layersFar: [] };

  // ---------- hardwood court texture ----------
  const big = !coarse;
  const [cc, g] = cv(big ? 4096 : 2048, big ? 2048 : 1024), CW = cc.width, CH = cc.height;
  const px = x => (x + 17) / 34 * CW, pz = z => (z + 10) / 20 * CH, sx = CW / 34, sz = CH / 20;
  g.fillStyle = '#d29a5e'; g.fillRect(0, 0, CW, CH);
  const pw = 0.075 * sz;
  for (let y = 0; y < CH; y += pw) { let x = -Math.random() * 200;
    while (x < CW) { const L = rnd(1.1, 3.4) * sx, l = rnd(-9, 9); g.fillStyle = `hsl(${31 + rnd(-3, 3)},${52 + l * 0.6}%,${58 + l}%)`; g.fillRect(x, y, L, pw); g.fillStyle = 'rgba(70,35,10,.35)'; g.fillRect(x, y, Math.max(1, sx * 0.008), pw); x += L; }
    g.fillStyle = 'rgba(80,40,12,.22)'; g.fillRect(0, y, CW, Math.max(1, pw * 0.12)); }
  for (let i = 0; i < CW * 2.2; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '90,45,15' : '255,230,190'},${rnd(0.03, 0.09)})`; g.fillRect(Math.random() * CW, Math.random() * CH, rnd(10, 80), Math.max(1, pw * 0.18)); }
  // apron (outside the lines) — deep navy stain
  g.fillStyle = 'rgba(16,26,58,.86)'; g.fillRect(0, 0, CW, pz(-7.5)); g.fillRect(0, pz(7.5), CW, CH - pz(7.5)); g.fillRect(0, 0, px(-14), CH); g.fillRect(px(14), 0, CW - px(14), CH);
  // painted keys + center logo
  const LW = 0.05 * sx;
  const key2 = (s) => { const bx = s * 14, fx = s * (14 - 5.8); g.fillStyle = 'rgba(214,134,30,.78)'; g.fillRect(Math.min(px(bx), px(fx)), pz(-2.45), Math.abs(px(bx) - px(fx)), pz(2.45) - pz(-2.45)); };
  key2(1); key2(-1);
  g.save(); g.translate(px(0), pz(0)); g.scale(sx, sz);
  g.fillStyle = 'rgba(214,134,30,.8)'; g.beginPath(); g.arc(0, 0, 1.8, 0, 7); g.fill();
  g.fillStyle = 'rgba(16,26,58,.9)'; g.beginPath(); g.arc(0, 0, 1.45, 0, 7); g.fill();
  g.fillStyle = '#f6c945'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.42 : 1.0; g.lineTo(Math.cos(a) * r, Math.sin(a) * r - 0.1); } g.fill();
  g.font = '900 0.34px system-ui,sans-serif'; g.textAlign = 'center'; g.fillStyle = '#ffffff'; g.fillText('GOLDEN', 0, 0.62); g.fillText('COURT', 0, 0.98); g.restore();
  // lines
  g.strokeStyle = '#f7f3ea'; g.lineWidth = LW; g.lineCap = 'butt';
  const L = (pts) => { g.beginPath(); pts.forEach(([x, z], i) => i ? g.lineTo(px(x), pz(z)) : g.moveTo(px(x), pz(z))); g.stroke(); };
  g.strokeRect(px(-14), pz(-7.5), px(14) - px(-14), pz(7.5) - pz(-7.5)); L([[0, -7.5], [0, 7.5]]);
  const ell = (cx, cz, r, a0, a1, dash) => { g.setLineDash(dash ? [0.3 * sx, 0.25 * sx] : []); g.beginPath(); g.ellipse(px(cx), pz(cz), r * sx, r * sz, 0, a0, a1); g.stroke(); g.setLineDash([]); };
  ell(0, 0, 1.8, 0, 7);
  for (const s of [1, -1]) {
    const rx = s * C.RIM_X, fx = s * (14 - 5.8);
    L([[s * 14, -2.45], [fx, -2.45], [fx, 2.45], [s * 14, 2.45]]);
    ell(fx, 0, 1.8, s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? Math.PI * 1.5 : Math.PI / 2);
    ell(fx, 0, 1.8, s > 0 ? -Math.PI / 2 : Math.PI / 2, s > 0 ? Math.PI / 2 : Math.PI * 1.5, true);
    const ca = Math.asin(C.CORNER_Z / C.ARC), cx = rx - s * Math.cos(ca) * C.ARC;
    L([[s * 14, -C.CORNER_Z], [cx, -C.CORNER_Z]]); L([[s * 14, C.CORNER_Z], [cx, C.CORNER_Z]]);
    g.beginPath(); g.ellipse(px(rx), pz(0), C.ARC * sx, C.ARC * sz, 0, s > 0 ? Math.PI - ca : -ca, s > 0 ? Math.PI + ca : ca); g.stroke();
    g.beginPath(); g.ellipse(px(rx), pz(0), 1.25 * sx, 1.25 * sz, 0, s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? Math.PI * 1.5 : Math.PI / 2); g.stroke();
    for (const z of [-2.45, 2.45]) for (const d of [1.75, 2.6, 3.45]) L([[s * (14 - d), z], [s * (14 - d), z + Math.sign(z) * 0.1]]);
  }
  g.font = `900 ${0.9 * sz}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#f6c945'; g.fillText('G O L D E N   C O U R T', px(0), pz(8.75));
  g.save(); g.translate(px(0), pz(-8.75)); g.rotate(Math.PI); g.fillText('G O L D E N   C O U R T', 0, 0); g.restore();
  for (const [s, tm] of [[-1, TEAMS[0]], [1, TEAMS[1]]]) { g.save(); g.translate(px(s * 15.4), pz(0)); g.rotate(-s * Math.PI / 2); g.font = `900 ${0.62 * sz}px system-ui,sans-serif`; g.fillStyle = tm.main; g.fillText(tm.name.toUpperCase(), 0, 0); g.restore(); }
  const courtTex = new T.CanvasTexture(cc); courtTex.colorSpace = T.SRGBColorSpace; courtTex.anisotropy = maxAniso; courtTex.generateMipmaps = true;
  // grain / roughness detail
  const [gc, gg] = cv(256, 256); gg.fillStyle = '#808080'; gg.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { const v = rnd(60, 200) | 0; gg.fillStyle = `rgba(${v},${v},${v},.35)`; gg.fillRect(Math.random() * 256, Math.random() * 256, rnd(8, 60), rnd(0.6, 1.6)); }
  const grainTex = new T.CanvasTexture(gc); grainTex.wrapS = grainTex.wrapT = T.RepeatWrapping;
  const grainTex2 = grainTex.clone(); grainTex2.repeat.set(10, 50);

  // ---------- floor: reflector with custom hardwood shader + standard fallback ----------
  const floorGeo = new T.PlaneGeometry(34, 20);
  const floorShader = { name: 'GCFloor', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, tCourt: { value: null }, tGrain: { value: null }, uRefl: { value: 1 }, uLight: { value: 1 } },
    vertexShader: `uniform mat4 textureMatrix; varying vec4 vR; varying vec2 vUv; varying vec3 vW;
      void main(){ vUv=uv; vR=textureMatrix*vec4(position,1.); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform sampler2D tDiffuse, tCourt, tGrain; uniform float uRefl, uLight; varying vec4 vR; varying vec2 vUv; varying vec3 vW;
      void main(){ vec3 base=texture2D(tCourt,vUv).rgb; float gr=texture2D(tGrain,vW.xz*vec2(.35,2.6)).r; float gr2=texture2D(tGrain,vW.xz*vec2(.09,.7)+.3).r;
        float rough=clamp(.18+(gr-.5)*.5+(gr2-.5)*.3,.05,.6);
        vec3 V=normalize(cameraPosition-vW); float F=.045+.955*pow(1.-max(V.y,0.),5.);
        vec4 r=vR; r.xy+=vec2(gr-.5,gr2-.5)*.035*r.w; vec2 o=vec2(.006,.003)*(.4+rough*2.)*r.w;
        vec3 refl=(texture2DProj(tDiffuse,r).rgb*2.+texture2DProj(tDiffuse,r+vec4(o,0,0)).rgb+texture2DProj(tDiffuse,r-vec4(o,0,0)).rgb+texture2DProj(tDiffuse,r+vec4(-o.x,o.y*2.,0,0)).rgb+texture2DProj(tDiffuse,r+vec4(o.x,-o.y*2.,0,0)).rgb)/6.;
        float pool=1.-smoothstep(9.,21.,length(vW.xz*vec2(.62,1.1)));
        float spec=pow(max(0.,1.-length(vW.xz*vec2(.06,.12))),3.);
        vec3 lit=base*uLight*(.42+.78*pool)*(.92+gr*.16)+spec*.05;
        vec3 col=lit*(1.-F*.4)+refl*mix(.16,.85,F)*(1.-rough*.55)*uRefl;
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` };
  const reflector = new T.Reflector(floorGeo, { shader: floorShader, textureWidth: 512, textureHeight: 512, clipBias: 0.003, multisample: coarse ? 0 : 4 });
  reflector.material.uniforms.tCourt.value = courtTex; reflector.material.uniforms.tGrain.value = grainTex;
  reflector.rotation.x = -Math.PI / 2; scene.add(reflector);
  const floorStd = new T.Mesh(floorGeo, new T.MeshStandardMaterial({ map: courtTex, roughness: 0.32, metalness: 0, roughnessMap: grainTex2, envMapIntensity: 0.9 }));
  floorStd.rotation.x = -Math.PI / 2; floorStd.visible = false; scene.add(floorStd);
  // dark surround floor
  const outer = new T.Mesh(new T.PlaneGeometry(140, 140), new T.MeshStandardMaterial({ color: 0x0c0f18, roughness: 0.9 })); outer.rotation.x = -Math.PI / 2; outer.position.y = -0.02; scene.add(outer);
  W.reflector = reflector; W.floorStd = floorStd;

  // ---------- shared materials ----------
  const mat = (c, r = 0.6, m = 0, extra = {}) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: r, metalness: m }, extra));
  const navy = mat(0x15203f, 0.75), gold = mat(0xf2b632, 0.35, 0.6), white = mat(0xf2f2f2, 0.5), steel = mat(0x8a93a6, 0.35, 0.8), dark = mat(0x111520, 0.8);
  const box = (w, h, d, m, x, y, z, parent, bev = 0) => { const geo = bev ? new T.RoundedBoxGeometry(w, h, d, 2, bev) : new T.BoxGeometry(w, h, d); const o = new T.Mesh(geo, m); o.position.set(x, y, z); (parent || scene).add(o); return o; };

  // ---------- LED text textures ----------
  function ledTex(words, colors, h = 64, w = 2048) {
    const [c, x] = cv(w, h); x.fillStyle = '#05060a'; x.fillRect(0, 0, w, h);
    let cx = 0, i = 0; x.font = `900 ${h * 0.62}px system-ui,sans-serif`; x.textBaseline = 'middle';
    while (cx < w) { const t = words[i % words.length]; x.fillStyle = colors[i % colors.length]; x.fillText(t, cx + 30, h / 2 + 2); cx += x.measureText(t).width + 90; i++; }
    x.fillStyle = 'rgba(0,0,0,.35)'; for (let y = 0; y < h; y += 3) x.fillRect(0, y, w, 1); for (let xx = 0; xx < w; xx += 3) x.fillRect(xx, 0, 1, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; return t;
  }
  const ledA = ledTex(['GOLDEN COURT', '★', 'VOXELRUSH', '★', 'BAYVIEW BLAZE', '★', 'NORTHGATE TIDES', '★', 'GET LOUD!'], ['#ffd23f', '#ffffff', '#21d4c4', '#ffffff', '#ff7a2a', '#ffffff', '#21d4c4', '#ffffff', '#ff4f9a']);
  const ledB = ledTex(['DEFENSE!', 'MAKE SOME NOISE', 'HOOP CITY', 'SWISH!', 'GOLDEN COURT'], ['#21d4c4', '#ffd23f', '#ff7a2a', '#ffffff', '#ffd23f']);
  const ledMatA = new T.MeshBasicMaterial({ map: ledA, color: new T.Color(1.7, 1.7, 1.7), toneMapped: true });
  const ledMatB = new T.MeshBasicMaterial({ map: ledB, color: new T.Color(1.5, 1.5, 1.5) });
  W.leds = [ledA, ledB];
  // courtside boards (far side + both baselines)
  const brdGeo = new T.BoxGeometry(1, 0.85, 0.12);
  const addBoard = (len, x, z, ry, m, rep) => { const b = new T.Mesh(brdGeo, [dark, dark, dark, dark, m, dark]); b.scale.x = len; b.position.set(x, 0.43, z); b.rotation.y = ry; scene.add(b); return b; };
  ledA.repeat.set(1.6, 1); ledB.repeat.set(0.9, 1);
  addBoard(30, 0, -9.4, 0, ledMatA); addBoard(16, -16.3, 0, Math.PI / 2, ledMatB); addBoard(16, 16.3, 0, -Math.PI / 2, ledMatB);
  // scorer's table
  const tbl = box(6, 0.85, 0.7, dark, 0, 0.43, 8.9, null, 0.04); const tf = new T.Mesh(new T.PlaneGeometry(5.9, 0.7), ledMatB); tf.position.set(0, 0.45, 8.54); tf.rotation.y = Math.PI; scene.add(tf);
  box(6.1, 0.05, 0.8, gold, 0, 0.88, 8.9);

  // ---------- stands + crowd (instanced) ----------
  const ROWS = 15, RD = 0.85, RH = 0.42;
  const sections = [ // [cx, cz, length, rotY, startDist]
    [0, -1, 33, 0, 10.4], [0, 1, 33, Math.PI, 10.4], [-1, 0, 19, Math.PI / 2, 17.3], [1, 0, 19, -Math.PI / 2, 17.3]];
  const stepGeos = [], seatM = [], fanM = [], fanSeatInfo = [];
  const tmp = new T.Object3D();
  for (const [sx2, sz2, len, ry, d0] of sections) {
    for (let r = 0; r < ROWS; r++) {
      const dist = d0 + r * RD, h = (r + 1) * RH + 0.4;
      const gg2 = new T.BoxGeometry(len + r * 1.2, h, RD); const m4 = new T.Matrix4().makeRotationY(ry); const off = new T.Vector3(0, h / 2, -dist - RD / 2).applyMatrix4(m4);
      m4.setPosition(off.x * (sx2 || sz2 ? 1 : 1), off.y, off.z); gg2.applyMatrix4(m4); stepGeos.push(gg2);
      const n = Math.floor((len + r * 1.2) / 0.62);
      for (let i = 0; i < n; i++) {
        if (Math.abs(i - n / 2) < 0.8 && r < 14 && (ry === 0)) continue; // aisle
        const lx = -((len + r * 1.2) / 2) + 0.31 + i * 0.62, p = new T.Vector3(lx, h, -dist - RD * 0.45).applyMatrix4(new T.Matrix4().makeRotationY(ry));
        seatM.push([p.x, p.y, p.z, ry, (Math.floor(i / 8) + r) % 5 === 0]);
        if (Math.random() < 0.86) fanM.push([p.x, p.y, p.z, ry, r]);
      }
    }
  }
  const stepMesh = new T.Mesh(T.mergeGeometries(stepGeos), mat(0x1a1f2c, 0.85)); scene.add(stepMesh); stepMesh.layers.set(1);
  // front fascia ribbons (LED) on each section
  for (const [sx2, sz2, len, ry, d0] of sections) { const f = new T.Mesh(new T.PlaneGeometry(len, 0.75), ry === 0 || ry === Math.PI ? ledMatA : ledMatB);
    const p = new T.Vector3(0, 0.62, -d0 + 0.01).applyMatrix4(new T.Matrix4().makeRotationY(ry)); f.position.copy(p); f.rotation.y = ry; scene.add(f);
    const top = f.clone(); const pt = new T.Vector3(0, ROWS * RH + 1.6, -d0 - ROWS * RD - 0.2).applyMatrix4(new T.Matrix4().makeRotationY(ry)); top.position.copy(pt); top.scale.set(1.25, 1.4, 1); scene.add(top); top.layers.set(1); }
  // seats
  const seatGeo = T.mergeGeometries([new T.BoxGeometry(0.5, 0.08, 0.45).translate(0, 0.42, 0), new T.BoxGeometry(0.5, 0.5, 0.07).translate(0, 0.66, -0.2)]);
  const seats = new T.InstancedMesh(seatGeo, mat(0xffffff, 0.55), seatM.length);
  const cNavy = new T.Color(0x22356e), cGold = new T.Color(0xe2a72a);
  seatM.forEach(([x, y, z, ry, gld], i) => { tmp.position.set(x, y - 0.4, z); tmp.rotation.set(0, ry, 0); tmp.updateMatrix(); seats.setMatrixAt(i, tmp.matrix); seats.setColorAt(i, gld ? cGold : cNavy); });
  scene.add(seats); seats.layers.set(1);
  // fans: one merged geometry with part ids (0 shirt,1 skin,2 hair,3 raised arms)
  const parts = [];
  const pg = (geo, id) => { const n = geo.attributes.position.count; geo.setAttribute('aPart', new T.Float32BufferAttribute(new Array(n).fill(id), 1)); if (geo.index) geo = geo.toNonIndexed(); return geo; };
  parts.push(pg(new T.CylinderGeometry(0.15, 0.19, 0.55, 7, 1).scale(1.1, 1, 0.68).translate(0, 0.72, 0), 0));
  { let hg = new T.IcosahedronGeometry(0.115, 1).translate(0, 1.13, 0.01); hg = hg.index ? hg.toNonIndexed() : hg; const n = hg.attributes.position.count, ar = new Float32Array(n);
    for (let i = 0; i < n; i += 3) { const y = (hg.attributes.position.getY(i) + hg.attributes.position.getY(i + 1) + hg.attributes.position.getY(i + 2)) / 3, z = (hg.attributes.position.getZ(i) + hg.attributes.position.getZ(i + 1) + hg.attributes.position.getZ(i + 2)) / 3; ar[i] = ar[i + 1] = ar[i + 2] = (y > 1.17 || (z < -0.03 && y > 1.08)) ? 2 : 1; }
    hg.setAttribute('aPart', new T.BufferAttribute(ar, 1)); parts.push(hg); }
  parts.push(pg(new T.BoxGeometry(0.08, 0.46, 0.08).translate(0.22, 1.17, 0.02).rotateZ(-0.12), 3));
  parts.push(pg(new T.BoxGeometry(0.08, 0.46, 0.08).translate(-0.22, 1.17, 0.02).rotateZ(0.12), 3));
  parts.forEach(p => { p.deleteAttribute('uv'); });
  const fanGeo = T.mergeGeometries(parts);
  const N = fanM.length, iShirt = new Float32Array(N * 3), iSkin = new Float32Array(N * 3), iPh = new Float32Array(N);
  const shirtPal = [TEAMS[0].main, TEAMS[1].main, '#ffffff', '#ffd23f', '#1b2440', TEAMS[0].main, '#ff4f9a', TEAMS[1].main, '#2d6cdf', '#e8e8e8'].map(c => new T.Color(c));
  const skinPal = [0x5a3825, 0x8d5a3b, 0xc68863, 0xe8b893, 0xf3d0b0, 0xa86f4c].map(c => new T.Color(c));
  const fans = new T.InstancedMesh(fanGeo, null, N);
  fanM.forEach(([x, y, z, ry, r], i) => { tmp.position.set(x, y - 0.38, z); tmp.rotation.set(0, ry + rnd(-0.15, 0.15), 0); const s = rnd(0.9, 1.08); tmp.scale.set(s, s, s); tmp.updateMatrix(); fans.setMatrixAt(i, tmp.matrix);
    const sc = shirtPal[(Math.random() * shirtPal.length) | 0], sk = skinPal[(Math.random() * skinPal.length) | 0]; sc.toArray(iShirt, i * 3); sk.toArray(iSkin, i * 3); iPh[i] = Math.random(); });
  fanGeo.setAttribute('iShirt', new T.InstancedBufferAttribute(iShirt, 3)); fanGeo.setAttribute('iSkin', new T.InstancedBufferAttribute(iSkin, 3)); fanGeo.setAttribute('iPh', new T.InstancedBufferAttribute(iPh, 1));
  const fanU = { uT: { value: 0 }, uEx: { value: 0 } };
  const fanMat = new T.MeshLambertMaterial({ color: 0xffffff });
  fanMat.onBeforeCompile = sh => { Object.assign(sh.uniforms, fanU);
    sh.vertexShader = 'attribute float aPart; attribute vec3 iShirt; attribute vec3 iSkin; attribute float iPh; uniform float uT, uEx; varying vec3 vC;\n' + sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
      float ph=iPh*6.2831; float fan=step(.3,fract(iPh*13.7)); float ex=clamp(uEx,0.,1.);
      float jump=ex*max(0.,sin(uT*7.5+ph))*fan; float idle=sin(uT*1.3+ph)*.012;
      if(aPart>2.5){ float r=mix(.08,1.,clamp(ex*1.6*step(.15,fract(iPh*7.1))+step(.985,fract(iPh*31.+uT*.05))*.8,0.,1.)); transformed.y=.92+(transformed.y-.92)*r; transformed.x+=sin(uT*6.+ph)*.08*ex*max(0.,transformed.y-.92); }
      transformed.y+=jump*.2+idle; transformed.x+=sin(uT*.7+ph)*.02;
      vC = aPart<.5 ? iShirt : (aPart<1.5||aPart>2.5 ? iSkin : vec3(.05,.04,.035));`);
    sh.fragmentShader = 'varying vec3 vC;\n' + sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( diffuse*vC, opacity );'); };
  fans.material = fanMat; fans.frustumCulled = false; scene.add(fans); fans.layers.set(1); W.fans = fans; W.fanTotal = N;
  // camera flashes in the crowd
  const FL = 160, flPos = new Float32Array(FL * 3), flCol = new Float32Array(FL * 3);
  for (let i = 0; i < FL; i++) { const f = fanM[(Math.random() * N) | 0]; flPos.set([f[0], f[1] + 0.8, f[2]], i * 3); }
  const flGeo = new T.BufferGeometry(); flGeo.setAttribute('position', new T.BufferAttribute(flPos, 3)); flGeo.setAttribute('color', new T.BufferAttribute(flCol, 3));
  const [dc, dg] = cv(64, 64); const rg = dg.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, '#fff'); rg.addColorStop(0.25, 'rgba(255,255,255,.6)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); dg.fillStyle = rg; dg.fillRect(0, 0, 64, 64);
  const dotTex = new T.CanvasTexture(dc);
  const flashes = new T.Points(flGeo, new T.PointsMaterial({ size: 0.9, map: dotTex, vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); scene.add(flashes); flashes.layers.set(1);

  // ---------- ceiling, truss, light banks, haze shafts ----------
  const ceil = new T.Mesh(new T.PlaneGeometry(90, 70), mat(0x07080d, 1)); ceil.rotation.x = Math.PI / 2; ceil.position.y = 21; scene.add(ceil); ceil.layers.set(1);
  const trussGeo = new T.BoxGeometry(1, 0.35, 0.35), truss = new T.InstancedMesh(trussGeo, steel, 8); let ti = 0;
  for (const [x, z, l, r] of [[0, -9, 30, 0], [0, 9, 30, 0], [-15, 0, 18, 1], [15, 0, 18, 1], [0, -4, 30, 0], [0, 4, 30, 0], [-7, 0, 18, 1], [7, 0, 18, 1]]) { tmp.position.set(x, 16, z); tmp.rotation.set(0, r ? Math.PI / 2 : 0, 0); tmp.scale.set(l, 1, 1); tmp.updateMatrix(); truss.setMatrixAt(ti++, tmp.matrix); }
  scene.add(truss); truss.layers.set(1);
  const lampGeo = new T.BoxGeometry(1.1, 0.12, 0.7), lamps = new T.InstancedMesh(lampGeo, new T.MeshBasicMaterial({ color: new T.Color(7, 6.6, 6) }), 24); const lampP = [];
  for (let i = 0; i < 12; i++) { const x = -13 + i * (26 / 11); lampP.push([x, -9], [x, 9]); }
  lampP.forEach(([x, z], i) => { tmp.position.set(x, 15.75, z); tmp.rotation.set(z < 0 ? 0.5 : -0.5, 0, 0); tmp.scale.set(1, 1, 1); tmp.updateMatrix(); lamps.setMatrixAt(i, tmp.matrix); });
  scene.add(lamps);
  const shaftMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { uA: { value: 0.05 } },
    vertexShader: 'varying float vY; varying vec3 vN, vV; void main(){ vY=uv.y; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: 'uniform float uA; varying float vY; varying vec3 vN, vV; void main(){ float e=abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(vec3(1.,.95,.85)*uA*pow(vY,1.6)*e*e,1.); }' });
  const shafts = new T.Group(); const shGeo = new T.CylinderGeometry(0.5, 4.2, 15.5, 20, 1, true); shGeo.translate(0, -7.75, 0);
  for (const [x, z] of [[-9, -7], [9, -7], [0, -7.5], [-9, 7], [9, 7], [0, 7.5]]) { const s = new T.Mesh(shGeo, shaftMat); s.position.set(x, 15.7, z); s.rotation.x = z < 0 ? 0.42 : -0.42; shafts.add(s); }
  scene.add(shafts); shafts.layers.set(1); W.shafts = shafts;

  // ---------- jumbotron ----------
  const [jc, jg] = cv(512, 300); const jTex = new T.CanvasTexture(jc); jTex.colorSpace = T.SRGBColorSpace;
  const jumbo = new T.Group(); jumbo.position.set(0, 12.6, 0); scene.add(jumbo);
  box(6.4, 3.8, 6.4, dark, 0, 0, 0, jumbo, 0.1);
  const jMat = new T.MeshBasicMaterial({ map: jTex, color: new T.Color(1.5, 1.5, 1.5) });
  for (let i = 0; i < 4; i++) { const s = new T.Mesh(new T.PlaneGeometry(5.9, 3.4), jMat); const a = i * Math.PI / 2; s.position.set(Math.sin(a) * 3.21, 0, Math.cos(a) * 3.21); s.rotation.y = a; jumbo.add(s); }
  for (const y of [-2.15, 2.15]) { const ring = new T.Mesh(new T.CylinderGeometry(4.0, 4.0, 0.42, 48, 1, true), ledMatB); ring.position.y = y; jumbo.add(ring); }
  box(0.15, 5, 0.15, steel, 0, 4.4, 0, jumbo);
  W.jumbo = jumbo;
  function seg7(x, d, X, Y, w, h, col) { // seven-segment digit
    const S = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g' }[d] || '';
    const t = w * 0.17, H2 = h / 2, segs = { a: [X + t, Y, w - 2 * t, t], b: [X + w - t, Y + t, t, H2 - 1.5 * t], c: [X + w - t, Y + H2 + 0.5 * t, t, H2 - 1.5 * t], d: [X + t, Y + h - t, w - 2 * t, t], e: [X, Y + H2 + 0.5 * t, t, H2 - 1.5 * t], f: [X, Y + t, t, H2 - 1.5 * t], g: [X + t, Y + H2 - t / 2, w - 2 * t, t] };
    for (const k in segs) { x.fillStyle = S.includes(k) ? col : 'rgba(255,255,255,.05)'; const [a, b, c, e] = segs[k]; x.fillRect(a, b, c, e); }
  }
  function num(x, n, digits, X, Y, w, h, col, gap = 8) { const s = String(n).padStart(digits, ' '); for (let i = 0; i < s.length; i++) seg7(x, s[i] === ' ' ? '' : s[i], X + i * (w + gap), Y, w, h, col); }
  W.setJumbo = (a = {}) => {
    const x = jg; x.fillStyle = '#04050a'; x.fillRect(0, 0, 512, 300);
    const gr = x.createLinearGradient(0, 0, 0, 300); gr.addColorStop(0, '#101a3a'); gr.addColorStop(1, '#05070f'); x.fillStyle = gr; x.fillRect(6, 6, 500, 288);
    x.textAlign = 'center'; x.font = '900 30px system-ui,sans-serif';
    const [n0, n1] = a.names || ['BAY', 'NGT'];
    x.fillStyle = TEAMS[0].main; x.fillText(n0, 128, 52); x.fillStyle = TEAMS[1].main; x.fillText(n1, 384, 52);
    num(x, a.s0 ?? 0, 2, 58, 72, 60, 110, '#ffd23f', 12); num(x, a.s1 ?? 0, 2, 314, 72, 60, 110, '#ffd23f', 12);
    x.fillStyle = '#ffffff'; x.font = '800 22px system-ui,sans-serif'; x.fillText(a.label || 'GOLDEN COURT', 256, 222);
    if (a.clock != null) num(x, a.clock, 2, 210, 236, 36, 52, '#ff4b3a', 10);
    x.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 0; y < 300; y += 3) x.fillRect(0, y, 512, 1);
    jTex.needsUpdate = true;
  };
  W.setJumbo();

  // ---------- hoops (both ends), shot clocks, nets ----------
  const glassMat = new T.MeshPhysicalMaterial({ color: 0xe8f4ff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, envMapIntensity: 2.2, clearcoat: 1, depthWrite: false });
  const rimMat = mat(0xff4f0c, 0.32, 0.55, { emissive: 0x220500 });
  const padMat = mat(0x16224a, 0.85);
  const redOff = new T.Color(0.12, 0.01, 0.01), redOn = new T.Color(6, 0.4, 0.2);
  for (const s of [1, -1]) {
    const H = { s, group: new T.Group() }; scene.add(H.group);
    const bx = s * 15.4;
    box(1.3, 1.0, 1.6, padMat, bx, 0.5, 0, H.group, 0.12); box(1.34, 0.1, 1.64, gold, bx, 0.95, 0, H.group);
    box(0.38, 3.2, 0.38, padMat, bx + s * 0.15, 2.5, 0, H.group, 0.08);
    const arm = box(2.6, 0.26, 0.3, padMat, s * 14.25, 3.65, 0, H.group, 0.06);
    const brace = box(2.2, 0.12, 0.14, steel, s * 14.35, 2.95, 0, H.group); brace.rotation.z = s * 0.38;
    const board = new T.Group(); board.position.set(s * (C.BOARD_X + 0.015), 3.425, 0); H.group.add(board); H.board = board;
    const glass = new T.Mesh(new T.BoxGeometry(0.03, 1.05, 1.8), glassMat); board.add(glass); glass.renderOrder = 2;
    const fr = 0.035; for (const [h2, w2, y, z] of [[fr, 1.8, 0.525, 0], [fr, 1.8, -0.525, 0], [1.05, fr, 0, 0.9], [1.05, fr, 0, -0.9]]) box(0.045, h2, w2, steel, 0, y, z, board);
    for (const [h2, w2, y, z] of [[0.05, 0.59, 0.2, 0], [0.45, 0.05, -0.0, 0.27], [0.45, 0.05, -0.0, -0.27]]) box(0.034, h2, w2, white, -s * 0.004, y - 0.15, z, board);
    box(0.1, 0.1, 1.86, padMat, 0, -0.56, 0, board, 0.03);
    const led = new T.MeshBasicMaterial({ color: redOff.clone() }); H.led = led;
    for (const [h2, w2, y, z] of [[0.025, 1.8, 0.56, 0], [1.05, 0.025, 0, 0.93], [1.05, 0.025, 0, -0.93]]) box(0.05, h2, w2, led, 0, y, z, board);
    // shot clock unit
    const [sc, sg] = cv(256, 128); const sTex = new T.CanvasTexture(sc); sTex.colorSpace = T.SRGBColorSpace;
    const sMat = new T.MeshBasicMaterial({ map: sTex, color: new T.Color(2.2, 2.2, 2.2) });
    const unit = new T.Mesh(new T.BoxGeometry(0.95, 0.42, 0.34), [dark, dark, dark, dark, sMat, sMat]); unit.rotation.y = Math.PI / 2; unit.position.set(s * (C.BOARD_X + 0.1), 4.18, 0); H.group.add(unit);
    H.setClock = (n, warn) => { sg.fillStyle = '#05060a'; sg.fillRect(0, 0, 256, 128); num(sg, n, 2, 60, 14, 56, 100, warn ? '#ff3030' : '#ff6a30', 16); sTex.needsUpdate = true; };
    H.setClock(24);
    // rim on a pivot so dunks can bend it
    const pivot = new T.Group(); pivot.position.set(s * C.BOARD_X, C.RIM_Y, 0); H.group.add(pivot); H.pivot = pivot;
    const rimMesh = new T.Mesh(new T.TorusGeometry(C.RIM_R, 0.0095, 10, 48), rimMat); rimMesh.rotation.x = Math.PI / 2; rimMesh.position.x = -s * (C.BOARD_X - C.RIM_X); pivot.add(rimMesh);
    box(0.16, 0.05, 0.14, rimMat, -s * 0.08, -0.02, 0, pivot); box(0.04, 0.16, 0.2, steel, -s * 0.005, -0.07, 0, pivot);
    H.rimMesh = rimMesh;
    H.net = makeNet(T, H, rimMesh);
    W.hoops.push(H);
  }
  function makeNet(T, H, rimMesh) {
    const NA = 12, NL = 6, nodes = [], links = [];
    for (let k = 0; k < NL; k++) for (let i = 0; i < NA; i++) {
      const a = (i + (k % 2) * 0.5) / NA * Math.PI * 2, r = C.RIM_R * (1 - 0.4 * (k / (NL - 1))) + (k === NL - 1 ? 0.012 : 0);
      nodes.push({ a, r, y: -k * 0.082, p: new T.Vector3(), o: new T.Vector3(), pin: k === 0 });
    }
    const id = (k, i) => k * NA + ((i % NA) + NA) % NA;
    for (let k = 0; k < NL - 1; k++) for (let i = 0; i < NA; i++) { links.push([id(k, i), id(k + 1, i)]); links.push([id(k, i), id(k + 1, k % 2 ? i + 1 : i - 1)]); }
    const ring = []; for (let k = 1; k < NL; k++) for (let i = 0; i < NA; i++) ring.push([id(k, i), id(k, i + 1)]);
    const pos = new Float32Array(links.length * 6), geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    const lineM = new T.LineBasicMaterial({ color: new T.Color(1.6, 1.6, 1.6) });
    const lines = new T.LineSegments(geo, lineM); lines.frustumCulled = false; scene.add(lines);
    const lines2 = new T.LineSegments(geo, lineM); lines2.frustumCulled = false; lines2.position.set(0.004, 0.003, 0.004); scene.add(lines2);
    const center = new T.Vector3(), tv = new T.Vector3();
    const anchor = (n, out) => { out.set(Math.cos(n.a) * n.r, n.y, Math.sin(n.a) * n.r); rimMesh.parent.localToWorld(out.add(new T.Vector3(rimMesh.position.x, 0, 0))); return out; };
    const all = [...links, ...ring].map(([a, b]) => [a, b, 0]);
    const net = { nodes, reset() { H.group.updateMatrixWorld(true); for (const n of nodes) { anchor(n, n.p); n.o.copy(n.p); } for (const l of all) l[2] = nodes[l[0]].p.distanceTo(nodes[l[1]].p); },
      step(dt, ball) {
        H.group.updateMatrixWorld(true);
        const g = -9.8 * dt * dt;
        for (const n of nodes) { if (n.pin) { anchor(n, n.p); n.o.copy(n.p); continue; }
          tv.copy(n.p).sub(n.o).multiplyScalar(0.965); n.o.copy(n.p); n.p.add(tv); n.p.y += g;
          if (ball) { tv.copy(n.p).sub(ball); const d = tv.length(), R = C.BALL_R + 0.012; if (d < R && d > 1e-5) { n.p.addScaledVector(tv, (R - d) / d); } } }
        for (let it = 0; it < 4; it++) for (const [a, b, rest] of all) { const A = nodes[a], B = nodes[b]; tv.copy(B.p).sub(A.p); const d = tv.length() || 1e-6, diff = (d - rest) / d * 0.5;
          if (d < rest * 0.82 && rest > 0) continue; // nets are rope: resist stretching, allow slack
          if (!A.pin) A.p.addScaledVector(tv, diff); if (!B.pin) B.p.addScaledVector(tv, -diff); else A.p.addScaledVector(tv, diff); }
        let j = 0; for (const [a, b] of links) { const A = nodes[a].p, B = nodes[b].p; pos[j++] = A.x; pos[j++] = A.y; pos[j++] = A.z; pos[j++] = B.x; pos[j++] = B.y; pos[j++] = B.z; }
        geo.attributes.position.needsUpdate = true;
      },
      kick(v) { for (const n of nodes) if (!n.pin) n.o.addScaledVector(v, -1 / 60 * (0.4 + Math.random() * 0.6)); } };
    net.reset(); return net;
  }
  W.flashBoard = (on) => { for (const H of W.hoops) H.led.color.copy(on ? redOn : redOff); };

  // ---------- benches + chairs along near side ----------
  const chairGeo = T.mergeGeometries([new T.BoxGeometry(0.5, 0.08, 0.5).translate(0, 0.46, 0), new T.BoxGeometry(0.5, 0.6, 0.08).translate(0, 0.76, 0.22), new T.BoxGeometry(0.06, 0.46, 0.06).translate(0.2, 0.23, 0.2), new T.BoxGeometry(0.06, 0.46, 0.06).translate(-0.2, 0.23, -0.2), new T.BoxGeometry(0.06, 0.46, 0.06).translate(0.2, 0.23, -0.2), new T.BoxGeometry(0.06, 0.46, 0.06).translate(-0.2, 0.23, 0.2)]);
  const chairs = new T.InstancedMesh(chairGeo, mat(0xffffff, 0.5), 20); let ci = 0;
  for (const side of [-1, 1]) for (let i = 0; i < 10; i++) { tmp.position.set(side * (3.5 + i * 0.75), 0, 8.6); tmp.rotation.set(0, Math.PI, 0); tmp.scale.set(1, 1, 1); tmp.updateMatrix(); chairs.setMatrixAt(ci, tmp.matrix); chairs.setColorAt(ci++, new T.Color(side < 0 ? TEAMS[0].main : TEAMS[1].main)); }
  scene.add(chairs);

  // ---------- blob shadows ----------
  const [bc, bg2] = cv(128, 128); const br = bg2.createRadialGradient(64, 64, 0, 64, 64, 64); br.addColorStop(0, 'rgba(0,0,0,.6)'); br.addColorStop(0.55, 'rgba(0,0,0,.28)'); br.addColorStop(1, 'rgba(0,0,0,0)'); bg2.fillStyle = br; bg2.fillRect(0, 0, 128, 128);
  const blobTex = new T.CanvasTexture(bc), blobGeo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  W.blob = (size) => { const m = new T.Mesh(blobGeo, new T.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.scale.set(size, 1, size); m.position.y = 0.006; m.renderOrder = 1; scene.add(m); return m; };

  // ---------- ball ----------
  W.ballSkins = { classic: ['#e0641e', '#141010'], gold: ['#e8b22c', '#2a1c08'], ice: ['#7fd6ff', '#0f2a44'], galaxy: ['#4a2a9a', '#ffd23f'], money: ['#f4d35e', '#c8202a'] };
  const ballTexCache = {};
  W.ballTex = (skin) => {
    if (ballTexCache[skin]) return ballTexCache[skin];
    const [c, x] = cv(512, 256), [base, seam] = W.ballSkins[skin] || W.ballSkins.classic;
    x.fillStyle = base; x.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${rnd(0.03, 0.09)})`; x.beginPath(); x.arc(Math.random() * 512, Math.random() * 256, rnd(0.6, 1.6), 0, 7); x.fill(); }
    if (skin === 'galaxy') for (let i = 0; i < 120; i++) { x.fillStyle = '#fff'; x.fillRect(Math.random() * 512, Math.random() * 256, 1.5, 1.5); }
    if (skin === 'money') { x.fillStyle = '#fff'; for (let i = 0; i < 4; i++) x.fillRect(i * 128 + 40, 0, 26, 256); }
    x.strokeStyle = seam; x.lineWidth = 5; x.beginPath(); x.moveTo(0, 128); x.lineTo(512, 128); x.stroke();
    for (const u of [0, 256, 512]) { x.beginPath(); x.moveTo(u, 0); x.lineTo(u, 256); x.stroke(); }
    for (const u0 of [128, 384]) { x.beginPath(); for (let v = 0; v <= 256; v += 4) { const lat = (v / 256 - 0.5) * Math.PI; const u = u0 + Math.sign(u0 - 256) * 70 * Math.cos(lat) * (v < 128 ? 1 : 1); x.lineTo(u, v); } x.stroke(); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return (ballTexCache[skin] = t);
  };
  const [nc, ng] = cv(256, 128); ng.fillStyle = '#888'; ng.fillRect(0, 0, 256, 128); for (let i = 0; i < 5000; i++) { ng.fillStyle = Math.random() < 0.5 ? '#aaa' : '#666'; ng.beginPath(); ng.arc(Math.random() * 256, Math.random() * 128, 0.8, 0, 7); ng.fill(); }
  const bumpTex = new T.CanvasTexture(nc);
  const ballGeo = new T.SphereGeometry(C.BALL_R, 40, 28);
  W.makeBall = (skin = 'classic', r = 1) => { const m = new T.Mesh(ballGeo, new T.MeshStandardMaterial({ map: W.ballTex(skin), bumpMap: bumpTex, bumpScale: 0.6, roughness: 0.62, metalness: skin === 'gold' || skin === 'money' ? 0.25 : 0 })); m.scale.setScalar(r); scene.add(m); return m; };
  // ball racks for the showdown
  W.makeRack = (x, z, ry) => { const g2 = new T.Group(); g2.position.set(x, 0, z); g2.rotation.y = ry; scene.add(g2);
    for (const sx3 of [-0.55, 0.55]) { box(0.05, 0.9, 0.05, steel, sx3, 0.45, 0.14, g2); box(0.05, 0.9, 0.05, steel, sx3, 0.45, -0.14, g2); }
    box(1.2, 0.04, 0.05, steel, 0, 0.82, 0.14, g2); box(1.2, 0.04, 0.05, steel, 0, 0.82, -0.14, g2); box(1.2, 0.04, 0.05, steel, 0, 0.3, 0, g2);
    return g2; };

  // ---------- post-processing ----------
  let composer = null, bloom = null;
  W.setTier = (name) => {
    const t = TIERS[name] || TIERS.medium; W.tier = name; W.tierCfg = t;
    renderer.setPixelRatio(Math.min(t.pr, devicePixelRatio || 1));
    reflector.visible = t.refl > 0; floorStd.visible = !reflector.visible;
    shafts.visible = !!t.shafts; flashes.visible = t.crowd > 0.5;
    fans.count = Math.floor(W.fanTotal * t.crowd);
    if (composer) { try { composer.dispose(); } catch { } } composer = null;
    if (t.bloom) {
      const rt = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: t.samples });
      composer = new T.EffectComposer(renderer, rt); composer.addPass(new T.RenderPass(scene, camera));
      bloom = new T.UnrealBloomPass(new T.Vector2(256, 256), 0.55, 0.55, 0.92); composer.addPass(bloom); composer.addPass(new T.OutputPass());
    }
    W.resize();
  };
  W.resize = () => {
    const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    const pr = renderer.getPixelRatio(), t = W.tierCfg || TIERS.medium;
    const rs = Math.min(1024, Math.round(Math.max(w, h) * pr * t.refl)); if (rs > 0) reflector.getRenderTarget().setSize(rs, Math.round(rs * h / w));
    if (composer) { composer.setPixelRatio(pr); composer.setSize(w, h); if (bloom && t.bloom < 1) bloom.setSize(Math.round(w * pr * t.bloom), Math.round(h * pr * t.bloom)); }
  };
  addEventListener('resize', W.resize);
  W.render = () => {
    if (reflector.visible) { const rc = reflector.getReflectionCamera(camera); if (W.tier === 'high') rc.layers.enable(1); else rc.layers.disable(1); }
    renderer.info.reset(); if (composer) composer.render(); else renderer.render(scene, camera);
  };
  W.update = (dt, t) => {
    W.t = t; fanU.uT.value = t; W.excite = Math.max(0, W.excite - dt * 0.35); fanU.uEx.value = Math.min(1, W.excite);
    ledA.offset.x = (t * 0.035) % 1; ledB.offset.x = (-t * 0.05) % 1;
    const fl = flGeo.attributes.color; const rate = 0.004 + W.excite * 0.05;
    for (let i = 0; i < FL; i++) { const on = Math.random() < rate ? 1.5 : flCol[i * 3] * 0.55; flCol[i * 3] = flCol[i * 3 + 1] = flCol[i * 3 + 2] = on < 0.02 ? 0 : on; }
    fl.needsUpdate = true;
    shaftMat.uniforms.uA.value = 0.035 + Math.sin(t * 0.4) * 0.006;
  };
  W.cheer = (v) => { W.excite = Math.max(W.excite, v); };
  W.setTier(opts.tier || (coarse ? 'medium' : 'high'));
  return W;
}
