// Sunline Drive — sky, sun/moon, time of day, weather, rain, environment lighting.
import { T } from '../three-hq-load.js?v=1';
import { sstep, lerp, clamp, rng } from './sunline-tex.js?v=1';

export const TIMES = { Sunrise: 6.4, Day: 11.5, Sunset: 17.7, Night: 22.5 };
export function makeEnv(scene, renderer, tier) {
  const E = { time: TIMES.Sunset, cycle: false, weather: 'clear', rain: 0, wet: 0, fogK: 0, night: 0, dusk: 0, sunEl: 0, tunnel: 0, sunDir: new T.Vector3(), exposure: 0.6, envDirty: true };
  const sky = new T.Sky(); sky.scale.setScalar(7000); sky.frustumCulled = false; scene.add(sky);
  const envScene = new T.Scene(), envSky = new T.Sky(); envSky.scale.setScalar(50); envScene.add(envSky);
  const U = sky.material.uniforms, EU = envSky.material.uniforms;
  const pmrem = new T.PMREMGenerator(renderer); let envRT = null;
  const sun = new T.DirectionalLight(0xffffff, 3); scene.add(sun, sun.target); E.sun = sun;
  const hemi = new T.HemisphereLight(0xbcd4ff, 0x4e4636, 0.8); scene.add(hemi); E.hemi = hemi;
  if (tier >= 1) { sun.castShadow = true; const ss = tier >= 2 ? 2048 : 1024, S = tier >= 2 ? 46 : 32; sun.shadow.mapSize.set(ss, ss); Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 260 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.camera.updateProjectionMatrix(); E.shadowSpan = S * 2 / ss; }
  scene.fog = new T.FogExp2(0x9fb3c8, 0.00035); E.fog = scene.fog;
  // stars + moon
  const r = rng(77), sp = [], sc = [];
  for (let i = 0; i < 2600; i++) { const u = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u); if (u < -0.05) continue; sp.push(s * Math.cos(a) * 6000, Math.abs(u) * 6000, s * Math.sin(a) * 6000); const b = 0.5 + r() * 0.5; sc.push(b, b, b * (0.9 + r() * 0.2)); }
  const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3)); sg.setAttribute('color', new T.Float32BufferAttribute(sc, 3));
  const stars = new T.Points(sg, new T.PointsMaterial({ size: tier >= 2 ? 1.8 : 1.4, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, fog: false, depthWrite: false })); stars.frustumCulled = false; scene.add(stars);
  const mc = document.createElement('canvas'); mc.width = mc.height = 128; const mg = mc.getContext('2d'); const gr = mg.createRadialGradient(64, 64, 10, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,245,1)'); gr.addColorStop(0.22, 'rgba(240,244,255,1)'); gr.addColorStop(0.26, 'rgba(200,215,255,0.35)'); gr.addColorStop(1, 'rgba(160,180,255,0)'); mg.fillStyle = gr; mg.fillRect(0, 0, 128, 128);
  mg.fillStyle = 'rgba(170,175,190,0.35)'; for (const [x, y, rr] of [[56, 58, 4], [70, 66, 3], [62, 74, 2.5]]) { mg.beginPath(); mg.arc(x, y, rr, 0, 7); mg.fill(); }
  const mt = new T.CanvasTexture(mc); mt.colorSpace = T.SRGBColorSpace;
  const moon = new T.Sprite(new T.SpriteMaterial({ map: mt, transparent: true, fog: false, depthWrite: false, blending: T.AdditiveBlending })); moon.scale.setScalar(420); scene.add(moon);
  // rain streaks (GPU animated around the camera)
  const RN = tier >= 2 ? 7000 : tier === 1 ? 3500 : 1600, rp = new Float32Array(RN * 6), re = new Float32Array(RN * 2);
  for (let i = 0; i < RN; i++) { const x = r(), y = r(), z = r(); rp.set([x, y, z, x, y, z], i * 6); re[i * 2] = 0; re[i * 2 + 1] = 1; }
  const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.BufferAttribute(rp, 3)); rg.setAttribute('tail', new T.BufferAttribute(re, 1));
  const rainMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uCam: { value: new T.Vector3() }, uVel: { value: new T.Vector3() }, uA: { value: 0 }, uCol: { value: new T.Color(0.7, 0.75, 0.82) } },
    vertexShader: `attribute float tail; uniform float uT; uniform vec3 uCam; uniform vec3 uVel; varying float vA;
      void main(){ vec3 box = vec3(56.0, 32.0, 56.0); vec3 q = position; q.y -= uT * 0.3 * (0.8 + 0.4 * fract(q.x * 91.7));
        vec3 w = uCam + (fract(q - uCam / box) - 0.5) * box;
        vec3 rel = vec3(0.6, -9.0, 0.0) - uVel; w -= normalize(rel) * tail * min(2.2, length(rel) * 0.04); vA = 1.0 - tail * 0.7;
        float d = length(w - uCam); vA *= smoothstep(30.0, 4.0, d) * smoothstep(0.6, 2.5, d);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `uniform float uA; uniform vec3 uCol; varying float vA; void main(){ gl_FragColor = vec4(uCol, vA * uA); }` });
  const rain = new T.LineSegments(rg, rainMat); rain.frustumCulled = false; rain.renderOrder = 5; scene.add(rain);
  // horizon colour probe for fog (reads the sky itself so fog always matches it)
  const probeRT = new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType }), probeCam = new T.PerspectiveCamera(60, 1, 0.1, 100), px = new Uint16Array(8 * 8 * 4), fogC = new T.Color();
  const probe = () => {
    const acc = [0, 0, 0], old = renderer.getRenderTarget(); probeCam.position.set(0, 0, 0);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; probeCam.lookAt(Math.cos(a), 0.06, Math.sin(a)); renderer.setRenderTarget(probeRT); renderer.render(envScene, probeCam); renderer.readRenderTargetPixels(probeRT, 0, 0, 8, 8, px);
      for (let i = 0; i < 64; i++) for (let c = 0; c < 3; c++) acc[c] += T.DataUtils.fromHalfFloat(px[i * 4 + c]); }
    renderer.setRenderTarget(old); fogC.setRGB(acc[0] / 256, acc[1] / 256, acc[2] / 256);
  };
  let envT = 0, lastEnvTime = -99, lastW = '';
  E.setTime = h => { E.time = (h + 24) % 24; E.envDirty = true; };
  E.setWeather = w => { E.weather = w; E.envDirty = true; };
  const targ = { rain: 0, wet: 0, fogK: 0 };
  E.update = (dt, cam, carVel, simT) => {
    if (E.cycle) E.time = (E.time + dt * 24 / 480) % 24;
    targ.rain = E.weather === 'rain' ? 1 : 0; targ.wet = E.weather === 'rain' ? 1 : 0; targ.fogK = E.weather === 'fog' ? 1 : 0;
    const k = Math.min(1, dt * 0.6); E.rain = lerp(E.rain, targ.rain, k); E.fogK = lerp(E.fogK, targ.fogK, k); E.wet = lerp(E.wet, targ.wet, Math.min(1, dt * (targ.wet > E.wet ? 0.35 : 0.12)));
    const a = (E.time - 6) / 12 * Math.PI, el = Math.asin(Math.sin(a) * 0.9), cosEl = Math.cos(el);
    E.sunDir.set(-Math.cos(a) * cosEl, Math.sin(el), -0.45 * cosEl).normalize(); E.sunEl = el;
    const day = sstep(-0.12, 0.25, Math.sin(el)); E.night = 1 - sstep(-0.16, 0.02, Math.sin(el)); E.dusk = (1 - sstep(0.05, 0.35, Math.sin(el))) * (1 - E.night);
    const ov = Math.max(E.rain, E.fogK);
    for (const u of [U, EU]) { u.sunPosition.value.copy(E.sunDir); u.turbidity.value = lerp(2.2, 11, ov); u.rayleigh.value = lerp(lerp(1.4, 2.6, E.dusk), 0.6, ov * 0.8); u.mieCoefficient.value = lerp(0.004, 0.02, ov); u.mieDirectionalG.value = lerp(0.82, 0.6, ov);
      u.cloudCoverage.value = lerp(0.32, 0.97, E.rain) * (1 - E.fogK * 0.3) + E.fogK * 0.6; u.cloudDensity.value = lerp(0.45, 0.95, ov); u.time.value = simT; u.showSunDisc.value = 1 - ov; }
    // lights
    const moonDir = E.sunDir.clone().multiplyScalar(-1); moonDir.y = Math.abs(moonDir.y) * 0.8 + 0.25; moonDir.normalize();
    const L = E.night > 0.5 ? moonDir : E.sunDir, warm = new T.Color().setHSL(lerp(0.12, 0.06, E.dusk), lerp(0.25, 0.85, E.dusk), lerp(0.92, 0.62, E.dusk));
    sun.color.copy(E.night > 0.5 ? new T.Color(0x9fb6ff) : warm);
    const tn = 1 - E.tunnel * 0.94;
    sun.intensity = (E.night > 0.5 ? 0.28 * E.night : lerp(0.0, 3.4, day) * (1 - E.dusk * 0.25)) * (1 - ov * 0.7) * tn;
    hemi.intensity = (lerp(0.12, 0.85, day) + ov * 0.25) * lerp(1, 0.3, E.tunnel); hemi.color.setHSL(0.6, lerp(0.35, 0.5, E.night), lerp(0.75, 0.25, E.night)); hemi.groundColor.setHSL(0.1, 0.2, lerp(0.3, 0.06, E.night));
    E.lightDir = L;
    sun.position.copy(cam).addScaledVector(L, 140); sun.target.position.copy(cam);
    if (sun.castShadow && E.shadowFocus) { const f = E.shadowFocus, sp = E.shadowSpan; const sx = Math.round(f.x / sp) * sp, sz = Math.round(f.z / sp) * sp; sun.target.position.set(sx, f.y, sz); sun.position.set(sx, f.y, sz).addScaledVector(L, 140); }
    stars.material.opacity = E.night * (1 - ov) * 0.95; stars.position.copy(cam);
    moon.position.copy(cam).addScaledVector(moonDir, 5000); moon.material.opacity = E.night * (1 - ov * 0.85);
    E.exposure = lerp(lerp(0.5, 0.62, E.dusk), 1.15, E.night) * lerp(1, 1.15, ov) * lerp(1, 1.5, E.tunnel);
    // rain
    rainMat.uniforms.uT.value = simT; rainMat.uniforms.uCam.value.copy(cam); if (carVel) rainMat.uniforms.uVel.value.copy(carVel); rainMat.uniforms.uA.value = E.rain * (1 - E.tunnel) * (E.night > 0.5 ? 0.35 : 0.55); rain.visible = E.rain > 0.02;
    rainMat.uniforms.uCol.value.setRGB(lerp(0.75, 0.3, E.night), lerp(0.78, 0.33, E.night), lerp(0.85, 0.4, E.night));
    // env map + fog probe (throttled)
    envT -= dt; const wsig = E.weather + Math.round(E.rain * 10) + Math.round(E.fogK * 10);
    if (E.envDirty || (envT <= 0 && (Math.abs(E.time - lastEnvTime) > 0.08 || wsig !== lastW))) {
      envT = tier >= 2 ? 0.5 : 2.5; lastEnvTime = E.time; lastW = wsig; E.envDirty = false;
      const nrt = pmrem.fromScene(envScene, 0, 0.1, 100); if (envRT) envRT.dispose(); envRT = nrt; scene.environment = envRT.texture; probe();
    }
    const fogDen = lerp(lerp(0.00032, 0.0011, E.rain), 0.0095, E.fogK);
    scene.fog.density = fogDen; scene.fog.color.copy(fogC); if (E.fogK > 0.01) scene.fog.color.lerp(new T.Color().setRGB(0.55, 0.58, 0.6).multiplyScalar(lerp(1, 0.04, E.night) * day + 0.02), E.fogK * 0.6);
    scene.environmentIntensity = lerp(1, 0.15, E.tunnel) * lerp(1, 0.6, E.night);
  };
  E.objects = { sky, stars, moon, rain };
  return E;
}
