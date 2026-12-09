// Tidewake — ocean, sky, weather, particles and wake.
// Gerstner waves are evaluated identically on the GPU (patched T.Water vertex shader) and on the CPU (Waves.height) so boats ride the real surface.
import { T } from '../three-hq-load.js?v=1';

// ---------- noise helpers ----------
const hash = (ix, iy) => { let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
export function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, o = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * vnoise(x * f + i * 17.3, y * f - i * 9.1); f *= 2.03; a *= 0.5; } return s / (1 - Math.pow(0.5, o)); }
// periodic (tileable) value noise for canvas textures: period p cells
export function tnoise(x, y, p, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const w = i => ((i % p) + p) % p, H = (a, b) => hash(w(a) + seed * 131, w(b) - seed * 71);
  const a = H(ix, iy), b = H(ix + 1, iy), c = H(ix, iy + 1), d = H(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function tfbm(x, y, p, o = 4, seed = 0) { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { s += a * tnoise(x * (1 << i), y * (1 << i), p * (1 << i), seed + i); n += a; a *= 0.5; } return s / n; }
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- textures ----------
export function makeWaterNormals(N = 256) {
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const W = []; for (let i = 0; i < 44; i++) { let kx, ky; do { kx = Math.round((rnd() * 2 - 1) * 13); ky = Math.round((rnd() * 2 - 1) * 13); } while (!kx && !ky); const k = Math.hypot(kx, ky); W.push([kx * 2 * Math.PI / N, ky * 2 * Math.PI / N, rnd() * 6.283, 1 / Math.pow(k, 1.25)]); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let dx = 0, dy = 0; for (const [kx, ky, ph, a] of W) { const c0 = Math.cos(kx * x + ky * y + ph) * a; dx += c0 * kx; dy += c0 * ky; }
    const s = 14, nx = -dx * s, ny = -dy * s, l = Math.hypot(nx, ny, 1), o = (y * N + x) * 4;
    d[o] = (nx / l * 0.5 + 0.5) * 255; d[o + 1] = (ny / l * 0.5 + 0.5) * 255; d[o + 2] = (1 / l * 0.5 + 0.5) * 255; d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.generateMipmaps = true; return t;
}
export function makeFoamTex(N = 128) {
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const n = tfbm(x / N * 6, y / N * 6, 6, 4, 3), cell = tnoise(x / N * 14, y / N * 14, 14, 9);
    const v = Math.max(0, Math.min(1, (n - 0.38) * 2.6)) * (0.55 + 0.45 * cell), o = (y * N + x) * 4;
    d[o] = d[o + 1] = d[o + 2] = v * 255; d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
}
export function softDot(N = 64) {
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), gr = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, N, N); return new T.CanvasTexture(c);
}

// ---------- Gerstner waves (shared CPU/GPU) ----------
const BASE = [[72, 0.55, 0], [41, 0.36, 0.55], [23, 0.22, -0.6], [13.5, 0.12, 1.1], [7.6, 0.065, -1.3], [4.4, 0.035, 0.35]];
export const Waves = {
  n: BASE.length, amp: 0.4, steep: 1.4, cx: 0, cz: 0, t: 0, list: [],
  init(windDir = 0.6) {
    this.list = BASE.map(([L, A, off]) => { const k = 2 * Math.PI / L, a = windDir + off; return { dx: Math.sin(a), dz: Math.cos(a), k, om: Math.sqrt(9.81 * k), A, E: Math.min(620, L * 13) }; });
    this.uW = this.list.map(() => new T.Vector4()); this.uE = this.list.map(() => 0); this.uQ = this.list.map(() => 0);
  },
  sync() { this.list.forEach((w, i) => { const a = w.A * this.amp; this.uW[i].set(w.dx, w.dz, w.k, a); this.uE[i] = w.E; this.uQ[i] = Math.min(this.steep, 0.85 / (w.k * Math.max(a, 1e-4) * this.n)); }); },
  _d: { x: 0, y: 0, z: 0 },
  disp(x, z) {
    const r = Math.hypot(x - this.cx, z - this.cz), o = this._d; o.x = o.y = o.z = 0;
    for (let i = 0; i < this.n; i++) {
      const w = this.list[i], fe = 1 - smooth(w.E * 0.5, w.E, r); if (fe <= 0) continue;
      const A = w.A * this.amp * fe, f = w.k * (w.dx * x + w.dz * z) - w.om * this.t, q = this.uQ[i] * A, c = Math.cos(f);
      o.x += q * w.dx * c; o.z += q * w.dz * c; o.y += A * Math.sin(f);
    }
    return o;
  },
  height(x, z) { let px = x, pz = z; for (let i = 0; i < 3; i++) { const d = this.disp(px, pz); px = x - d.x; pz = z - d.z; } return this.disp(px, pz).y; },
};

const VERT = `
uniform mat4 textureMatrix; uniform float time; uniform float uWT; uniform vec4 uW[6]; uniform float uQ[6]; uniform float uE[6]; uniform vec2 uC;
varying vec4 mirrorCoord; varying vec4 worldPosition; varying vec3 vWN; varying float vCrest;
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
void main() {
  vec4 wp = modelMatrix * vec4( position, 1.0 );
  float r = length( wp.xz - uC );
  vec3 dsp = vec3( 0.0 ); vec3 n = vec3( 0.0, 1.0, 0.0 ); float crest = 0.0;
  for ( int i = 0; i < 6; i ++ ) {
    vec4 w = uW[ i ]; float fe = 1.0 - smoothstep( uE[ i ] * 0.5, uE[ i ], r ); float A = w.w * fe;
    float f = w.z * dot( w.xy, wp.xz ) - sqrt( 9.81 * w.z ) * uWT; float s = sin( f ), c = cos( f ); float qa = uQ[ i ] * A;
    dsp.x += qa * w.x * c; dsp.z += qa * w.y * c; dsp.y += A * s;
    float wa = w.z * A; n.x -= w.x * wa * c; n.z -= w.y * wa * c; n.y -= uQ[ i ] * wa * s; crest += uQ[ i ] * wa * s;
  }
  wp.xyz += dsp; vWN = normalize( n ); vCrest = crest;
  worldPosition = wp; mirrorCoord = textureMatrix * wp;
  vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
  #include <shadowmap_vertex>
}`;

function radialGeo(seg, r0, ratio, add, rMax) {
  const rs = [0]; let r = r0; while (r < rMax) { rs.push(r); r = r * ratio + add; } rs.push(rMax);
  const pos = [0, 0, 0], idx = [];
  for (let i = 1; i < rs.length; i++) for (let j = 0; j < seg; j++) { const a = j / seg * Math.PI * 2; pos.push(Math.cos(a) * rs[i], Math.sin(a) * rs[i], 0); }
  for (let j = 0; j < seg; j++) idx.push(0, 1 + j, 1 + (j + 1) % seg);
  for (let i = 1; i < rs.length - 1; i++) { const a0 = 1 + (i - 1) * seg, b0 = 1 + i * seg; for (let j = 0; j < seg; j++) { const j1 = (j + 1) % seg; idx.push(a0 + j, b0 + j, b0 + j1, a0 + j, b0 + j1, a0 + j1); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => i % 3 === 2 ? 1 : 0), 3));
  g.setIndex(idx); return g;
}

// shore map: r = shallowness, g = surf band.  bounds {x,z,size}
export function makeShoreTex(H, b, N) {
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const wx = b.x + (x / N - 0.5) * b.size, wz = b.z + (y / N - 0.5) * b.size, h = H(wx, wz), o = (y * N + x) * 4;
    d[o] = smooth(-16, -0.4, h) * 255; d[o + 1] = (h > 0.8 ? 0 : Math.exp(-Math.abs(h + 0.6) * 0.55)) * 255; d[o + 2] = 0; d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0); const t = new T.CanvasTexture(c); t.flipY = false; t.minFilter = T.LinearFilter; t.generateMipmaps = false; t.wrapS = t.wrapT = T.ClampToEdgeWrapping; return t;
}

export function makeOcean(scene, q, shoreTex, bounds) {
  Waves.init(0.6); Waves.sync();
  const normals = makeWaterNormals(q.tier === 'high' ? 512 : 256);
  const geo = q.tier === 'high' ? radialGeo(256, 0.9, 1.03, 0.22, 9000) : q.tier === 'mid' ? radialGeo(176, 1.2, 1.045, 0.35, 9000) : radialGeo(128, 1.6, 1.06, 0.5, 9000);
  const rt = q.tier === 'high' ? 512 : q.tier === 'mid' ? 256 : 128;
  const water = new T.Water(geo, { textureWidth: rt, textureHeight: rt, waterNormals: normals, sunDirection: new T.Vector3(0.3, 0.8, 0.2), sunColor: 0xffffff, waterColor: 0x062b3a, distortionScale: 3.2, fog: true });
  water.rotation.x = -Math.PI / 2; water.frustumCulled = false;
  const m = water.material, U = m.uniforms;
  Object.assign(U, { uWT: { value: 0 }, uW: { value: Waves.uW }, uQ: { value: Waves.uQ }, uE: { value: Waves.uE }, uC: { value: new T.Vector2() },
    uShore: { value: shoreTex }, uShoreM: { value: new T.Vector4(bounds.x, bounds.z, bounds.size, 0) }, uShallow: { value: new T.Color(0x1fc8c0) }, uFoamC: { value: new T.Color(0xf4fbff) },
    uAmb: { value: new T.Color(0x506070) }, uFoamT: { value: 0.32 }, uRip: { value: 1.5 } });
  U.size.value = 2.4;
  m.vertexShader = VERT;
  let fs = m.fragmentShader;
  fs = fs.replace('uniform vec3 waterColor;', `uniform vec3 waterColor; uniform float uWT; uniform sampler2D uShore; uniform vec4 uShoreM; uniform vec3 uShallow; uniform vec3 uFoamC; uniform vec3 uAmb; uniform float uFoamT; uniform float uRip; varying vec3 vWN; varying float vCrest;`);
  fs = fs.replace('vec3 surfaceNormal = normalize( noise.xzy * vec3( 1.5, 1.0, 1.5 ) );', 'vec3 surfaceNormal = normalize( noise.xzy * vec3( uRip, 1.0, uRip ) + vec3( vWN.x, 0.0, vWN.z ) * 1.5 );');
  fs = fs.replace('vec3 outgoingLight = albedo;', `
    vec2 suv = ( worldPosition.xz - uShoreM.xy ) / uShoreM.z + 0.5;
    vec4 sh = texture2D( uShore, suv );
    float fA = texture2D( normalSampler, worldPosition.xz * 0.043 + vec2( time * 0.013, - time * 0.009 ) ).r;
    float fB = texture2D( normalSampler, worldPosition.xz * 0.117 - vec2( time * 0.021, time * 0.017 ) ).g;
    float fn = fA * 0.6 + fB * 0.4;
    float lit = max( dot( sunDirection, surfaceNormal ), 0.0 );
    vec3 shallowCol = uShallow * ( uAmb * 1.3 + sunColor * ( 0.25 + lit * 0.5 ) );
    albedo = mix( albedo, mix( shallowCol, reflectionSample + specularLight, reflectance * 0.85 ), sh.r * 0.72 );
    float sss = pow( max( dot( eyeDirection, - sunDirection ), 0.0 ), 3.0 ) * clamp( vCrest * 1.4 + 0.1, 0.0, 1.0 );
    albedo += uShallow * sunColor * sss * 0.18;
    float crestF = smoothstep( uFoamT, uFoamT + 0.28, vCrest ) * smoothstep( 0.42, 0.62, fn );
    float band = sin( sh.r * 30.0 - uWT * 1.7 ) * 0.5 + 0.5;
    float shoreF = sh.g * smoothstep( 0.45, 0.8, fn * 0.75 + band * 0.45 );
    float foam = clamp( crestF + shoreF, 0.0, 1.0 );
    albedo = mix( albedo, uFoamC * ( uAmb * 1.4 + sunColor * ( lit * 0.55 + 0.25 ) ), foam * 0.88 );
    vec3 outgoingLight = albedo;`);
  m.fragmentShader = fs; m.needsUpdate = true;
  scene.add(water);
  return { water, U, normals };
}

// ---------- sky ----------
export function makeSky(renderer, scene, q) {
  const sky = new T.Sky(); sky.scale.setScalar(18000); sky.renderOrder = -10; scene.add(sky);
  const su = sky.material.uniforms; su.turbidity.value = 4; su.rayleigh.value = 1.6; su.mieCoefficient.value = 0.004; su.mieDirectionalG.value = 0.86;
  su.cloudScale.value = 0.00022; su.cloudSpeed.value = 0.00003; su.cloudElevation.value = 0.55;
  const envScene = new T.Scene(), skyE = new T.Sky(); skyE.scale.setScalar(18000); skyE.material = sky.material; envScene.add(skyE);
  const pmrem = new T.PMREMGenerator(renderer); let envRT = null;
  // stars + moon
  const sg = new T.BufferGeometry(), sp = [], ss = []; let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < (q.tier === 'low' ? 700 : 1600); i++) { const u = rnd() * 2 - 1, a = rnd() * 6.283, y = Math.abs(u) * 0.98 + 0.02, r = Math.sqrt(1 - y * y); sp.push(Math.cos(a) * r * 8000, y * 8000, Math.sin(a) * r * 8000); ss.push(rnd()); }
  sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3)); sg.setAttribute('aS', new T.Float32BufferAttribute(ss, 1));
  const starMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending, uniforms: { uO: { value: 0 }, uT: { value: 0 } },
    vertexShader: 'attribute float aS; varying float vA; uniform float uT; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mv; gl_Position.z = gl_Position.w*0.99999; gl_PointSize = 1.2 + aS*aS*2.6; vA = 0.55 + 0.45*sin(uT*(1.5+aS*3.) + aS*40.); }',
    fragmentShader: 'uniform float uO; varying float vA; void main(){ vec2 d = gl_PointCoord-.5; float a = smoothstep(.5,.0,length(d)); gl_FragColor = vec4(vec3(.85,.9,1.)*a*vA*uO, a*uO); }' });
  const stars = new T.Points(sg, starMat); stars.frustumCulled = false; stars.renderOrder = -9; scene.add(stars);
  const mc = document.createElement('canvas'); mc.width = mc.height = 128; const mg = mc.getContext('2d');
  const grd = mg.createRadialGradient(64, 64, 20, 64, 64, 64); grd.addColorStop(0, 'rgba(220,230,255,.5)'); grd.addColorStop(1, 'rgba(220,230,255,0)'); mg.fillStyle = grd; mg.fillRect(0, 0, 128, 128);
  mg.fillStyle = '#eef1f8'; mg.beginPath(); mg.arc(64, 64, 22, 0, 7); mg.fill(); mg.fillStyle = 'rgba(150,160,180,.45)'; [[57, 58, 6], [70, 70, 4], [66, 55, 3], [58, 72, 3]].forEach(([x, y, r]) => { mg.beginPath(); mg.arc(x, y, r, 0, 7); mg.fill(); });
  const moon = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(mc), transparent: true, depthWrite: false, fog: false, opacity: 0 })); moon.scale.setScalar(900); moon.renderOrder = -8; scene.add(moon);
  // horizon haze dome (matches fog so islands melt into the sky)
  const haze = new T.Mesh(new T.SphereGeometry(7500, 32, 12), new T.ShaderMaterial({ side: T.BackSide, transparent: true, depthWrite: false, fog: false, uniforms: { uC: { value: new T.Color() }, uO: { value: 0.3 }, uP: { value: 6 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position = p; gl_Position.z = p.w*0.99998; }',
    fragmentShader: 'uniform vec3 uC; uniform float uO; uniform float uP; varying vec3 vD; void main(){ float a = pow(1.0-clamp(vD.y,0.,1.), uP)*uO; if (vD.y < 0.) a = uO; gl_FragColor = vec4(uC, a); \n#include <colorspace_fragment>\n }' }));
  haze.renderOrder = -7; haze.frustumCulled = false; scene.add(haze);
  return {
    sky, su, stars, starMat, moon, haze, sunDir: new T.Vector3(),
    env() { if (envRT) envRT.dispose(); envRT = pmrem.fromScene(envScene, 0, 1, 30000); scene.environment = envRT.texture; return envRT.texture; },
    follow(cam) { sky.position.copy(cam.position); stars.position.copy(cam.position); haze.position.copy(cam.position); },
  };
}

// ---------- particles ----------
export class Particles {
  constructor(scene, max, o = {}) {
    this.max = max; this.n = 0; this.o = o; const g = new T.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.ttl = new Float32Array(max).fill(1); this.size = new Float32Array(max); this.al = new Float32Array(max);
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3)); g.setAttribute('aS', new T.BufferAttribute(this.size, 1)); g.setAttribute('aA', new T.BufferAttribute(this.al, 1));
    this.mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: o.add ? T.AdditiveBlending : T.NormalBlending, fog: true,
      uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { uTex: { value: o.tex }, uC: { value: new T.Color(o.color ?? 0xffffff) }, uScale: { value: o.scale ?? 300 } }]),
      vertexShader: `attribute float aS; attribute float aA; varying float vA; uniform float uScale;
#include <fog_pars_vertex>
void main(){ vec4 mvPosition = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mvPosition; float dz = -mvPosition.z; gl_PointSize = min(aS*uScale/max(0.5,dz), 72.0); vA = aA*smoothstep(2.0,7.0,dz);
#include <fog_vertex>
}`,
      fragmentShader: `uniform sampler2D uTex; uniform vec3 uC; varying float vA;
#include <fog_pars_fragment>
void main(){ vec4 t = texture2D(uTex, gl_PointCoord); gl_FragColor = vec4(uC, t.a*vA);
#include <colorspace_fragment>
#include <fog_fragment>
}` });
    this.pts = new T.Points(g, this.mat); this.pts.frustumCulled = false; scene.add(this.pts); this.g = g;
  }
  emit(x, y, z, vx, vy, vz, ttl, size) {
    if (this.n >= this.max) return; const i = this.n++, j = i * 3;
    this.pos[j] = x; this.pos[j + 1] = y; this.pos[j + 2] = z; this.vel[j] = vx; this.vel[j + 1] = vy; this.vel[j + 2] = vz; this.life[i] = 0; this.ttl[i] = ttl; this.size[i] = size;
  }
  update(dt) {
    const o = this.o, gr = o.gravity ?? -9.8, dr = Math.exp(-(o.drag ?? 0.6) * dt), grow = o.grow ?? 0, a0 = o.alpha ?? 0.8;
    for (let i = 0; i < this.n; i++) {
      this.life[i] += dt / this.ttl[i];
      if (this.life[i] >= 1) { const l = --this.n; if (i !== l) { for (let k = 0; k < 3; k++) { this.pos[i * 3 + k] = this.pos[l * 3 + k]; this.vel[i * 3 + k] = this.vel[l * 3 + k]; } this.life[i] = this.life[l]; this.ttl[i] = this.ttl[l]; this.size[i] = this.size[l]; } i--; continue; }
      const j = i * 3; this.vel[j] *= dr; this.vel[j + 2] *= dr; this.vel[j + 1] = this.vel[j + 1] * dr + gr * dt;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      this.size[i] += grow * dt; const L = this.life[i]; this.al[i] = a0 * Math.min(1, L * 8) * (1 - L) * (1 - L * 0.3);
    }
    this.g.setDrawRange(0, this.n); for (const k of ['position', 'aS', 'aA']) this.g.attributes[k].needsUpdate = true;
  }
}

// ---------- wake ribbon (Kelvin arms + prop wash) ----------
const COLS = [-1, -0.86, -0.55, 0, 0.55, 0.86, 1];
export class Wake {
  constructor(scene, foamTex, max = 90) {
    this.max = max; this.pts = []; const nv = max * COLS.length;
    this.p = new Float32Array(nv * 3); this.c = new Float32Array(nv * 4); this.uv = new Float32Array(nv * 2);
    const idx = []; for (let i = 0; i < max - 1; i++) for (let j = 0; j < COLS.length - 1; j++) { const a = i * COLS.length + j, b = a + COLS.length; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.p, 3)); g.setAttribute('color', new T.BufferAttribute(this.c, 4)); g.setAttribute('uv', new T.BufferAttribute(this.uv, 2)); g.setIndex(idx);
    this.mat = new T.MeshBasicMaterial({ color: 0xffffff, alphaMap: foamTex, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    this.mesh = new T.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; scene.add(this.mesh); this.g = g; this.dist = 0; this.tint = new T.Color(1, 1, 1);
  }
  push(x, z, sx, sz, str, w0, spread) {
    const last = this.pts[0]; if (last) this.dist += Math.hypot(x - last.x, z - last.z);
    this.pts.unshift({ x, z, sx, sz, str, w0, spread, age: 0, d: this.dist }); if (this.pts.length > this.max) this.pts.pop();
  }
  update(dt, life = 7) {
    for (const p of this.pts) p.age += dt; while (this.pts.length && this.pts[this.pts.length - 1].age > life) this.pts.pop();
    const n = this.pts.length, C = COLS.length, tr = this.tint;
    for (let i = 0; i < this.max; i++) {
      const p = this.pts[Math.min(i, n - 1)];
      for (let j = 0; j < C; j++) {
        const v = i * C + j, o3 = v * 3, o4 = v * 4;
        if (!p) { this.p[o3] = this.p[o3 + 1] = this.p[o3 + 2] = 0; this.c[o4 + 3] = 0; continue; }
        const a = p.age / life, w = p.w0 + p.age * p.spread, f = COLS[j], x = p.x + p.sx * w * f, z = p.z + p.sz * w * f;
        this.p[o3] = x; this.p[o3 + 2] = z; this.p[o3 + 1] = Waves.height(x, z) + 0.06;
        const arm = (j === 1 || j === 5) ? 1 : 0, mid = j === 3 ? 1 : (j === 2 || j === 4) ? 0.45 : 0;
        let al = (arm * (1 - a) * 0.95 + mid * Math.max(0, 1 - a * 2.4)) * p.str; if (i >= n - 1) al = 0;
        this.c[o4] = tr.r; this.c[o4 + 1] = tr.g; this.c[o4 + 2] = tr.b; this.c[o4 + 3] = Math.min(1, al * (i === 0 ? 0 : 1));
        this.uv[v * 2] = f * w * 0.12; this.uv[v * 2 + 1] = p.d * 0.06;
      }
    }
    this.g.attributes.position.needsUpdate = this.g.attributes.color.needsUpdate = this.g.attributes.uv.needsUpdate = true;
  }
}

// ---------- rain + lightning ----------
export class Rain {
  constructor(scene, n) {
    this.n = n; const g = new T.BufferGeometry(); this.p = new Float32Array(n * 6); this.d = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { this.d[i * 3] = (Math.random() - 0.5) * 70; this.d[i * 3 + 1] = Math.random() * 40; this.d[i * 3 + 2] = (Math.random() - 0.5) * 70; }
    g.setAttribute('position', new T.BufferAttribute(this.p, 3)); this.g = g;
    this.mat = new T.LineBasicMaterial({ color: 0xb8c8dc, transparent: true, opacity: 0, depthWrite: false });
    this.mesh = new T.LineSegments(g, this.mat); this.mesh.frustumCulled = false; scene.add(this.mesh); this.k = 0;
  }
  update(dt, cam, k, wind) {
    this.k = k; this.mat.opacity = 0.42 * k; this.mesh.visible = k > 0.02; if (!this.mesh.visible) return;
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, vx = wind.x * 6, vz = wind.z * 6, vy = -26;
    for (let i = 0; i < this.n; i++) {
      const j = i * 3; this.d[j + 1] += vy * dt; this.d[j] += vx * dt; this.d[j + 2] += vz * dt;
      if (this.d[j + 1] < -cy - 1) { this.d[j + 1] += 40; this.d[j] = (Math.random() - 0.5) * 70; this.d[j + 2] = (Math.random() - 0.5) * 70; }
      const x = cx + this.d[j], y = cy + this.d[j + 1] - 10, z = cz + this.d[j + 2], o = i * 6;
      this.p[o] = x; this.p[o + 1] = y; this.p[o + 2] = z; this.p[o + 3] = x - vx * 0.035; this.p[o + 4] = y - vy * 0.035; this.p[o + 5] = z - vz * 0.035;
    }
    this.g.attributes.position.needsUpdate = true;
  }
}
export function makeBolt(scene) {
  const g = new T.BufferGeometry(); const N = 26; g.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 2 * 3 * 2), 3));
  const m = new T.LineBasicMaterial({ color: 0xe8f0ff, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, fog: false });
  const bolt = new T.LineSegments(g, m); bolt.frustumCulled = false; scene.add(bolt);
  bolt.userData.strike = (x, z) => {
    const a = g.attributes.position.array; let k = 0, px = x, py = 520, pz = z;
    const seg = (x0, y0, z0, x1, y1, z1) => { if (k + 6 > a.length) return; a[k++] = x0; a[k++] = y0; a[k++] = z0; a[k++] = x1; a[k++] = y1; a[k++] = z1; };
    for (let i = 0; i < N; i++) { const nx = px + (Math.random() - 0.5) * 40, ny = py - 520 / N, nz = pz + (Math.random() - 0.5) * 40; seg(px, py, pz, nx, ny, nz);
      if (i % 6 === 3) { seg(nx, ny, nz, nx + (Math.random() - 0.5) * 60, ny - 40, nz + (Math.random() - 0.5) * 60); } px = nx; py = ny; pz = nz; }
    while (k < a.length) a[k++] = 0; g.attributes.position.needsUpdate = true; m.opacity = 1;
  };
  return bolt;
}
