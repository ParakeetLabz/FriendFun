// Pooled 3D VFX system (dust rings, bursts, hearts, pulse rings, sparkles, confetti, trails) + 2D juice helpers.
import * as THREE from 'three';
import { getJuiceMultiplier } from '../settings.js';
import { CONFETTI_PALETTE, flashEdgeVignette, burstConfetti } from './vfx2d.js';

export { flashEdgeVignette, burstConfetti };

export function createVFX(scene) {
  const cubes = [];
  const rings = [];
  const stars = [];
  const ribbons = [];
  const springMeshes = new Map();

  const cubeGeo = new THREE.BoxGeometry(0.42, 0.42, 0.42);
  const ringGeo = new THREE.RingGeometry(0.45, 0.95, 24);
  const starGeo = new THREE.OctahedronGeometry(0.32, 0);
  const ribbonGeo = new THREE.BoxGeometry(0.36, 0.08, 0.22);

  const MAX_POOL = 120;

  function acquireMesh(pool, geo, matOpts, defaults) {
    let item = pool.find((p) => !p.active);
    if (!item) {
      if (pool.length >= MAX_POOL) {
        pool._cursor = ((pool._cursor ?? -1) + 1) % pool.length;
        item = pool[pool._cursor];
        return item;
      }
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial(matOpts));
      if (defaults.rotX) mesh.rotation.x = defaults.rotX;
      scene.add(mesh);
      item = { mesh, vel: new THREE.Vector3(), life: 0, maxLife: 1, gravity: 38, sway: 0, baseScale: 1, spinSpeed: 6, active: false, ...defaults };
      pool.push(item);
    }
    return item;
  }

  function acquireCube(color, scale = 1) {
    const item = acquireMesh(cubes, cubeGeo, { color, transparent: true, opacity: 1 }, {});
    item.mesh.material.color.set(color);
    item.mesh.material.opacity = 1;
    item.baseScale = scale;
    item.mesh.scale.setScalar(scale);
    item.mesh.rotation.set(0, 0, 0);
    item.spinSpeed = 6;
    item.active = true;
    item.mesh.visible = true;
    return item;
  }

  function acquireRing(color) {
    const item = acquireMesh(rings, ringGeo, { color, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }, { rotX: -Math.PI / 2, maxRadius: 4 });
    item.mesh.material.color.set(color);
    item.mesh.material.opacity = 0.85;
    item.mesh.scale.set(1, 1, 1);
    item.active = true;
    item.mesh.visible = true;
    return item;
  }

  function acquireStar(color) {
    const item = acquireMesh(stars, starGeo, { color, transparent: true, opacity: 1 }, {});
    item.mesh.material.color.set(color);
    item.mesh.material.opacity = 1;
    item.baseScale = 1;
    item.mesh.scale.setScalar(1);
    item.mesh.rotation.set(0, 0, 0);
    item.spinSpeed = 9;
    item.active = true;
    item.mesh.visible = true;
    return item;
  }

  function acquireRibbon(color) {
    const item = acquireMesh(ribbons, ribbonGeo, { color, transparent: true, opacity: 1 }, {});
    item.mesh.material.color.set(color);
    item.mesh.material.opacity = 1;
    item.baseScale = 1;
    item.mesh.scale.setScalar(1);
    item.mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
    item.spinSpeed = 10;
    item.active = true;
    item.mesh.visible = true;
    return item;
  }

  function dustRing(pos, color = '#e2e8f0', count = 8, speed = 7) {
    for (let i = 0; i < count; i++) {
      const c = acquireCube(color);
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const spd = speed * (0.7 + Math.random() * 0.5);
      c.mesh.position.set(pos.x, pos.y + 0.25, pos.z);
      c.vel.set(Math.cos(a) * spd, 2.5 + Math.random() * 2.5, Math.sin(a) * spd);
      c.gravity = 22;
      c.sway = 0;
      c.life = 0.35 + Math.random() * 0.15;
      c.maxLife = c.life;
    }
  }

  function burst(pos, color = '#facc15', count = 10, speed = 14) {
    for (let i = 0; i < count; i++) {
      const c = acquireCube(color);
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.75);
      c.mesh.position.set(pos.x, pos.y + 0.5, pos.z);
      c.vel.set(Math.cos(a) * spd, 5 + Math.random() * speed * 0.6, Math.sin(a) * spd);
      c.gravity = 38;
      c.sway = 0;
      c.life = 0.45 + Math.random() * 0.2;
      c.maxLife = c.life;
    }
  }

  function hearts(pos, count = 6) {
    const palette = ['#fb7185', '#f43f5e', '#f472b6', '#fde047'];
    for (let i = 0; i < count; i++) {
      const c = acquireCube(palette[i % palette.length]);
      c.mesh.position.set(
        pos.x + (Math.random() - 0.5) * 1.6,
        pos.y + 1.4 + Math.random() * 0.6,
        pos.z + (Math.random() - 0.5) * 1.6,
      );
      c.vel.set((Math.random() - 0.5) * 1.8, 3.8 + Math.random() * 2.2, (Math.random() - 0.5) * 1.8);
      c.gravity = -1.5;
      c.sway = 2.5 + Math.random() * 2;
      c.life = 0.85 + Math.random() * 0.35;
      c.maxLife = c.life;
    }
  }

  function sparkles(pos, color = '#fde047', count = 10, speed = 9) {
    for (let i = 0; i < count; i++) {
      const s = acquireStar(color);
      const a = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.5;
      const spd = speed * (0.45 + Math.random() * 0.7);
      s.mesh.position.set(pos.x, pos.y + 0.6, pos.z);
      s.vel.set(Math.cos(a) * spd, 3.5 + Math.random() * speed * 0.55, Math.sin(a) * spd);
      s.gravity = 14;
      s.sway = 1.6;
      s.life = 0.5 + Math.random() * 0.25;
      s.maxLife = s.life;
    }
  }

  function confetti(pos, count = 24) {
    for (let i = 0; i < count; i++) {
      const r = acquireRibbon(CONFETTI_PALETTE[i % CONFETTI_PALETTE.length]);
      const a = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 10;
      r.mesh.position.set(pos.x, pos.y + 0.8, pos.z);
      r.vel.set(Math.cos(a) * spd, 10 + Math.random() * 9, Math.sin(a) * spd);
      r.gravity = 16;
      r.sway = 3.2 + Math.random() * 2.5;
      r.life = 1.1 + Math.random() * 0.55;
      r.maxLife = r.life;
    }
  }

  function trail(pos, color = '#38bdf8', scale = 0.55) {
    const c = acquireCube(color, scale);
    c.mesh.position.set(
      pos.x + (Math.random() - 0.5) * 0.35,
      pos.y + 0.25 + Math.random() * 0.25,
      pos.z + (Math.random() - 0.5) * 0.35,
    );
    c.vel.set((Math.random() - 0.5) * 1.2, 1.2 + Math.random() * 1.4, (Math.random() - 0.5) * 1.2);
    c.gravity = -1;
    c.sway = 0;
    c.life = 0.24 + Math.random() * 0.1;
    c.maxLife = c.life;
  }

  function pulseRing(pos, color = '#38bdf8', maxRadius = 7, dur = 0.42) {
    const r = acquireRing(color);
    r.mesh.position.set(pos.x, pos.y + 0.25, pos.z);
    r.life = dur;
    r.maxLife = dur;
    r.maxRadius = maxRadius;
  }

  function squashStretch(mesh, { sx = 1.22, sy = 0.72, sz = 1.22, speed = 15 } = {}) {
    if (!mesh || !mesh.scale) return;
    const mult = getJuiceMultiplier();
    if (mult <= 0) return;
    const entry = springMeshes.get(mesh) || {
      base: mesh.scale.clone(),
      speed,
    };
    entry.speed = speed;
    springMeshes.set(mesh, entry);
    const k = Math.min(1.35, mult);
    mesh.scale.set(
      entry.base.x * (1 + (sx - 1) * k),
      entry.base.y * (1 + (sy - 1) * k),
      entry.base.z * (1 + (sz - 1) * k),
    );
  }

  function updateParticlePool(pool, dt) {
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.sway) p.mesh.position.x += Math.sin(p.life * 10) * p.sway * dt;
      p.mesh.rotation.x += dt * p.spinSpeed;
      p.mesh.rotation.y += dt * (p.spinSpeed * 0.85);
      const k = Math.max(0.01, p.life / p.maxLife);
      p.mesh.scale.setScalar(k * p.baseScale);
      p.mesh.material.opacity = k;
    }
  }

  function update(dt) {
    updateParticlePool(cubes, dt);
    updateParticlePool(stars, dt);
    updateParticlePool(ribbons, dt);
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const p = 1 - r.life / r.maxLife;
      const s = 1 + p * r.maxRadius;
      r.mesh.scale.set(s, s, 1);
      r.mesh.material.opacity = (1 - p) * 0.85;
    }
    if (springMeshes.size > 0) {
      for (const [mesh, entry] of springMeshes) {
        if (!mesh.parent) {
          springMeshes.delete(mesh);
          continue;
        }
        const alpha = 1 - Math.exp(-entry.speed * dt);
        mesh.scale.lerp(entry.base, alpha);
        if (mesh.scale.distanceToSquared(entry.base) < 0.00008) {
          mesh.scale.copy(entry.base);
          springMeshes.delete(mesh);
        }
      }
    }
  }

  function dispose() {
    springMeshes.clear();
    [cubes, rings, stars, ribbons].forEach((pool) => {
      for (const item of pool) {
        item.mesh.removeFromParent();
        item.mesh.material?.dispose();
      }
      pool.length = 0;
    });
    cubeGeo.dispose();
    ringGeo.dispose();
    starGeo.dispose();
    ribbonGeo.dispose();
  }

  return { dustRing, burst, hearts, sparkles, confetti, trail, pulseRing, squashStretch, update, dispose };
}

const flashTimers = new WeakMap();

// 2-frame emissive hit flash on a 3D Mesh or Group without leaking materials
export function hitFlash(target, color = 0xffffff, durationMs = 55) {
  if (!target || getJuiceMultiplier() <= 0) return;
  const meshes = [];
  if (target.isMesh) meshes.push(target);
  else if (typeof target.traverse === 'function') {
    target.traverse((obj) => { if (obj.isMesh) meshes.push(obj); });
  }
  if (!meshes.length) return;

  for (const m of meshes) {
    const mat = m.material;
    if (!mat || !mat.emissive) continue;
    const prev = flashTimers.get(m);
    if (prev) clearTimeout(prev.timer);
    const saved = prev ? prev.saved : {
      emissive: mat.emissive.getHex(),
      intensity: mat.emissiveIntensity ?? 1,
    };
    mat.emissive.setHex(color);
    mat.emissiveIntensity = 1.15;
    const timer = setTimeout(() => {
      mat.emissive.setHex(saved.emissive);
      mat.emissiveIntensity = saved.intensity;
      flashTimers.delete(m);
    }, durationMs);
    flashTimers.set(m, { saved, timer });
  }
}

// Pooled 3D-to-2D Floating Combat/Reward Popup Text
export function createFloatText(container = document.body, camera = null) {
  const host = container || document.body;
  const pool = [];
  const proj = new THREE.Vector3();

  function acquireEl() {
    let item = pool.find((p) => !p.active);
    if (!item) {
      const el = document.createElement('div');
      el.className = 'float-popup';
      el.style.cssText = [
        'position:fixed',
        'left:0',
        'top:0',
        'pointer-events:none',
        'z-index:900',
        'font-family:Fredoka,system-ui,sans-serif',
        'font-weight:800',
        'font-size:22px',
        'letter-spacing:0.3px',
        'text-shadow:0 2px 0 rgba(15,23,42,0.85),0 4px 12px rgba(0,0,0,0.45)',
        'white-space:nowrap',
        'user-select:none',
        'display:none',
      ].join(';');
      host.appendChild(el);
      item = { el, active: false };
      pool.push(item);
    }
    return item;
  }

  function spawn(worldPos, text, { color = '#fde047', scale = 1, duration = 0.85, cam = camera } = {}) {
    if (!worldPos || !cam) return;
    proj.set(worldPos.x, worldPos.y, worldPos.z).project(cam);
    if (proj.z > 1) return;

    const x = (proj.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-proj.y * 0.5 + 0.5) * window.innerHeight;
    const item = acquireEl();
    const { el } = item;
    item.active = true;
    el.textContent = text;
    el.style.color = color;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.display = 'block';

    const durMs = Math.max(250, Math.round(duration * 1000));
    if (typeof el.animate === 'function') {
      const anim = el.animate([
        { opacity: 0, transform: `translate(-50%, -20%) scale(${0.6 * scale})` },
        { opacity: 1, transform: `translate(-50%, -65%) scale(${1.12 * scale})`, offset: 0.22 },
        { opacity: 1, transform: `translate(-50%, -115%) scale(${scale})`, offset: 0.7 },
        { opacity: 0, transform: `translate(-50%, -165%) scale(${0.92 * scale})` },
      ], { duration: durMs, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      anim.onfinish = () => {
        item.active = false;
        el.style.display = 'none';
      };
    } else {
      setTimeout(() => {
        item.active = false;
        el.style.display = 'none';
      }, durMs);
    }
  }

  function dispose() {
    pool.forEach((p) => p.el.remove());
    pool.length = 0;
  }

  return { spawn, dispose };
}
