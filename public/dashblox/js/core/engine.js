// Shared Three.js engine bootstrap, adaptive quality, sky/sign helpers, and session guard.
import * as THREE from 'three';
import { getJuiceMultiplier } from '../settings.js';
import { requireSession as authRequireSession } from '../auth.js';

export function requireSession() {
  return authRequireSession();
}

export function showWebGLUnavailable() {
  if (document.getElementById('db-webgl-unavailable')) return;
  const notice = document.createElement('div');
  notice.id = 'db-webgl-unavailable';
  notice.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;background:#0b1021;color:#f8fafc;font-family:system-ui,sans-serif;padding:24px;text-align:center;z-index:99999;';
  notice.innerHTML = '<div><h2 style="margin:0 0 8px;">3D WebGL Unavailable</h2><p style="margin:0 0 16px;color:#94a3b8;">Please enable hardware acceleration or try a modern browser.</p><a href="home.html" style="color:#38bdf8;font-weight:700;">← Back to Hub</a></div>';
  document.body.appendChild(notice);
}

export function createEngine({
  canvasId = 'game-canvas',
  fov = 60,
  near = 0.2,
  far = 800,
  exposure = 1.05,
  shadows = true,
} = {}) {
  const canvas = document.getElementById(canvasId);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (err) {
    showWebGLUnavailable();
    throw err;
  }
  let lowQuality = false;
  try {
    lowQuality = localStorage.getItem('bv_realism') === 'low' || localStorage.getItem('bv_quality') === 'low';
  } catch { /* storage blocked */ }

  function applyQuality() {
    renderer.setPixelRatio(lowQuality ? 1 : Math.min(devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = shadows && !lowQuality;
    renderer.shadowMap.type = lowQuality ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
    renderer.setSize(innerWidth, innerHeight);
  }

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  applyQuality();

  const camera = new THREE.PerspectiveCamera(fov, innerWidth / innerHeight, near, far);
  const onResize = () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  };
  window.addEventListener('resize', onResize);

  const onContextLost = (e) => {
    e.preventDefault();
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost);

  function setQuality(mode) {
    lowQuality = mode === 'low';
    try {
      localStorage.setItem('bv_quality', lowQuality ? 'low' : 'high');
      localStorage.setItem('bv_realism', lowQuality ? 'low' : 'high');
    } catch { /* storage blocked */ }
    applyQuality();
    return lowQuality ? 'low' : 'high';
  }

  function toggleQuality() {
    return setQuality(lowQuality ? 'high' : 'low');
  }

  function dispose() {
    window.removeEventListener('resize', onResize);
    renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
    const cachedEnvs = envCache.get(renderer);
    if (cachedEnvs) {
      for (const tex of cachedEnvs.values()) tex.dispose?.();
      cachedEnvs.clear();
      envCache.delete(renderer);
    }
    renderer.dispose();
  }

  return {
    canvas,
    renderer,
    camera,
    setQuality,
    toggleQuality,
    isLowQuality: () => lowQuality,
    dispose,
  };
}

export function makeSkyTexture(top = '#3d8bff', mid = '#8cc8ff', bottom = '#e6f4ff') {
  const c = document.createElement('canvas');
  c.width = 2;
  c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, top);
  grad.addColorStop(0.55, mid);
  grad.addColorStop(1, bottom);
  g.fillStyle = grad;
  g.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeBillboardSign(text, sub = '', {
  w = 420,
  h = 110,
  bg = 'rgba(15,23,42,0.84)',
  textColor = '#ffffff',
  subColor = '#fde047',
  scaleDiv = 48,
} = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.beginPath();
  if (g.roundRect) g.roundRect(6, 6, w - 12, h - 12, 18);
  else g.rect(6, 6, w - 12, h - 12);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.3)';
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = textColor;
  g.font = 'bold 28px Fredoka, sans-serif';
  g.textAlign = 'center';
  g.fillText(text, w / 2, sub ? 46 : h / 2 + 8);
  if (sub) {
    g.fillStyle = subColor;
    g.font = 'bold 24px Fredoka, sans-serif';
    g.fillText(sub, w / 2, 84);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sprite.scale.set(w / scaleDiv, h / scaleDiv, 1);
  return { sprite, canvas: c, ctx: g, tex, w, h };
}

export function createBoxPartFactory(scene, parts) {
  const geoCache = new Map();
  const matCache = new Map();

  function getBoxGeo(sx, sy, sz) {
    const key = `${sx}:${sy}:${sz}`;
    let g = geoCache.get(key);
    if (!g) {
      g = new THREE.BoxGeometry(sx, sy, sz);
      geoCache.set(key, g);
    }
    return g;
  }

  function getMat({ color, roughness = 0.72, metalness = 0.06, emissive = null, emissiveIntensity = 0.4, opacity = 1 }) {
    const key = `${color}|${roughness}|${metalness}|${emissive || ''}|${emissiveIntensity}|${opacity}`;
    let m = matCache.get(key);
    if (!m) {
      const opts = { color, roughness, metalness };
      if (emissive) {
        opts.emissive = emissive;
        opts.emissiveIntensity = emissiveIntensity;
        opts.roughness = 0.25;
      }
      if (opacity < 1) {
        opts.transparent = true;
        opts.opacity = opacity;
      }
      m = new THREE.MeshStandardMaterial(opts);
      matCache.set(key, m);
    }
    return m;
  }

  function addPart({ size, pos, color, solid = true, emissive = null, emissiveIntensity = 0.4, roughness = 0.7, metalness = 0.08, opacity = 1 }) {
    const mesh = new THREE.Mesh(
      getBoxGeo(size[0], size[1], size[2]),
      getMat({ color, roughness, metalness, emissive, emissiveIntensity, opacity }),
    );
    mesh.position.set(...pos);
    mesh.castShadow = opacity === 1;
    mesh.receiveShadow = true;
    scene.add(mesh);
    const p = { mesh, size: new THREE.Vector3(...size), pos: mesh.position, delta: new THREE.Vector3(), solid };
    if (solid) parts.push(p);
    return p;
  }

  addPart.dispose = () => {
    for (const g of geoCache.values()) g.dispose();
    for (const m of matCache.values()) m.dispose();
    geoCache.clear();
    matCache.clear();
  };

  return addPart;
}

export function createCameraJuice(camera) {
  const baseFov = camera.fov || 60;
  let trauma = 0;
  let fovOffset = 0;
  let hitStopTimer = 0;

  function addTrauma(amount = 0.3) {
    const mult = getJuiceMultiplier();
    if (mult <= 0) return;
    trauma = Math.min(1, Math.max(0, trauma + amount * mult));
  }

  function fovKick(deltaFov = 6) {
    const mult = getJuiceMultiplier();
    if (mult <= 0) return;
    fovOffset = Math.max(-15, Math.min(25, fovOffset + deltaFov * mult));
  }

  function hitStop(sec = 0.05) {
    const mult = getJuiceMultiplier();
    if (mult <= 0) return;
    hitStopTimer = Math.max(hitStopTimer, sec * Math.min(1.25, mult));
  }

  function impact({ trauma: t = 0.35, fov = 4, stop = 0.045 } = {}) {
    if (t) addTrauma(t);
    if (fov) fovKick(fov);
    if (stop) hitStop(stop);
  }

  function update(dt, timeScaleOut = null) {
    const rawDt = Math.min(0.1, Math.max(0, dt));
    let scale = 1;
    if (hitStopTimer > 0) {
      hitStopTimer = Math.max(0, hitStopTimer - rawDt);
      scale = 0.08;
    }

    if (trauma > 0) {
      const shake = trauma * trauma * 1.35;
      camera.position.x += (Math.random() - 0.5) * shake;
      camera.position.y += (Math.random() - 0.5) * shake;
      trauma = Math.max(0, trauma - rawDt * 2.4);
    }

    if (Math.abs(fovOffset) > 0.02) {
      fovOffset *= Math.exp(-10 * rawDt);
      if (Math.abs(fovOffset) <= 0.02) fovOffset = 0;
      camera.fov = baseFov + fovOffset;
      camera.updateProjectionMatrix();
    } else if (camera.fov !== baseFov) {
      camera.fov = baseFov;
      camera.updateProjectionMatrix();
    }

    const scaledDt = rawDt * scale;
    if (timeScaleOut && typeof timeScaleOut === 'object') {
      timeScaleOut.scale = scale;
      timeScaleOut.dt = scaledDt;
    }
    return scaledDt;
  }

  return { addTrauma, fovKick, hitStop, impact, update };
}

const envCache = new WeakMap();

/**
 * Generates a cached PMREM environment map from a procedural sky-horizon-ground
 * equirectangular canvas so PBR materials receive realistic sky reflections and bounce light.
 */
export function createProceduralEnvMap(renderer, {
  skyTop = '#3d8bff',
  skyHorizon = '#dbeafe',
  ground = '#3f6212',
  sunColor = '#fff7ed',
  intensity = 0.9,
} = {}) {
  if (!renderer || intensity <= 0) return null;
  let cache = envCache.get(renderer);
  if (!cache) {
    cache = new Map();
    envCache.set(renderer, cache);
  }
  const key = `${skyTop}|${skyHorizon}|${ground}|${sunColor}|${intensity.toFixed(2)}`;
  if (cache.has(key)) return cache.get(key);

  const w = 256;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');

  // Vertical sky -> horizon -> ground bounce gradient
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, skyTop);
  grad.addColorStop(0.48, skyHorizon);
  grad.addColorStop(0.52, skyHorizon);
  grad.addColorStop(1, ground);
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);

  // Soft solar specular lobe for realistic metallic/glossy highlights
  const sunX = w * 0.68;
  const sunY = h * 0.28;
  const sunGrad = g.createRadialGradient(sunX, sunY, 2, sunX, sunY, 44);
  sunGrad.addColorStop(0, sunColor);
  sunGrad.addColorStop(0.25, 'rgba(255, 248, 225, 0.75)');
  sunGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  g.fillStyle = sunGrad;
  g.fillRect(0, 0, w, h);

  // Modulate overall brightness to match realism preset intensity
  if (intensity < 1) {
    g.fillStyle = `rgba(0, 0, 0, ${Math.max(0, Math.min(0.85, 1 - intensity))})`;
    g.fillRect(0, 0, w, h);
  }

  const equirect = new THREE.CanvasTexture(c);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envTex = pmrem.fromEquirectangular(equirect).texture;
  equirect.dispose();
  pmrem.dispose();

  cache.set(key, envTex);
  return envTex;
}
