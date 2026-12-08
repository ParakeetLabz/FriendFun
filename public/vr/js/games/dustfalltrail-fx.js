// Dustfall Trail — atmosphere: low sun with glow, circling birds,
// a rolling tumbleweed, drifting fireflies/embers and a waving saloon
// flag. Pure Three.js meshes and points — no textures, no canvas —
// so it runs in the headless test harness too.
// buildAtmosphere(G, chapter) adds a group to the scene and returns
// { update(dt, time, px, pz), clear() }.
import { T } from '../vr.js?v=1';
import { M } from '../models.js?v=1';

// Where the sun sits in the sky, per chapter (matches the world's
// lighting direction: low and warm at sunset, high at midday).
const SUN = {
  1: { pos: [-55, 14, 26], color: 0xffd98a, size: 7 },
  2: { pos: [30, 46, 18], color: 0xfff3c4, size: 6 },
  3: { pos: [-40, 18, -20], color: 0xe8a34c, size: 6 },
  4: { pos: [-52, 20, 20], color: 0xffc46b, size: 7 },
  5: { pos: [-48, 10, -26], color: 0xe89ab0, size: 6 },
  6: { pos: [52, 12, 22], color: 0xffd98a, size: 8 },
};
// Golden motes near the lanterns at dusk, fireflies after dark.
const MOTES = { 1: { n: 40, color: 0xffd23f, area: 46, y: [0.5, 7] }, 5: { n: 60, color: 0xc9ff7a, area: 46, y: [0.5, 5] }, 6: { n: 50, color: 0xffb347, area: 50, y: [0.5, 8] } };

export function buildAtmosphere(G, chapter) {
  const ch = Math.min(6, Math.max(1, chapter | 0 || 1));
  const group = new T.Group();
  group.name = 'dustfall-atmosphere';
  G.scene.add(group);
  // Geometries/materials created fresh here (not the shared cached ones
  // inside M.* models) so clear() can free them safely.
  const mine = [];
  const track = (x) => { mine.push(x); return x; };

  // ---- low sun: bright core + two soft glow rings, always facing the camera ----
  const sunDef = SUN[ch] || SUN[1];
  const sun = new T.Group();
  sun.position.set(sunDef.pos[0], sunDef.pos[1], sunDef.pos[2]);
  group.add(sun);
  const core = new T.Mesh(track(new T.CircleGeometry(sunDef.size, 24)), track(new T.MeshBasicMaterial({ color: sunDef.color, fog: false })));
  sun.add(core);
  const rings = [];
  for (const [r, o] of [[sunDef.size * 1.8, 0.28], [sunDef.size * 3.0, 0.12]]) {
    const ring = new T.Mesh(track(new T.CircleGeometry(r, 24)), track(new T.MeshBasicMaterial({ color: sunDef.color, transparent: true, opacity: o, fog: false, depthWrite: false })));
    ring.position.z = -0.5;
    sun.add(ring); rings.push(ring);
  }

  // ---- birds circling high over the town ----
  const birds = [];
  const birdColors = [0x3a3a3a, 0x5a4a3a, 0x2e4a6b];
  for (let i = 0; i < 4; i++) {
    const b = M.bird(birdColors[i % birdColors.length]);
    b.scale.setScalar(0.55);
    group.add(b);
    birds.push({ g: b, r: 20 + i * 4, h: 17 + i * 2.2, speed: 0.10 + i * 0.02, phase: i * 1.7, cx: -4 + i * 2, cz: -6 });
  }

  // ---- tumbleweed rolling down the main street ----
  const weed = new T.Group();
  const weedMat = track(new T.MeshStandardMaterial({ color: 0x9a7a3a, roughness: 0.9 }));
  for (let i = 0; i < 3; i++) {
    const bar = new T.Mesh(track(new T.BoxGeometry(1.1, 0.09, 0.09)), weedMat);
    bar.rotation.set(i * 1.1, i * 0.7, i * 1.9);
    weed.add(bar);
    const bar2 = new T.Mesh(track(new T.BoxGeometry(0.09, 1.1, 0.09)), weedMat);
    bar2.rotation.set(i * 0.9, i * 1.3, i * 0.4);
    weed.add(bar2);
  }
  weed.position.set(-50, 0.7, 2);
  group.add(weed);
  let weedX = -50;
  const weedSpeed = ch === 3 ? 6.5 : 2.2;

  // ---- drifting motes / fireflies (dusk chapters) ----
  let motes = null, moteVel = null;
  const moteDef = MOTES[ch];
  if (moteDef) {
    const N = moteDef.n, pos = new Float32Array(N * 3);
    moteVel = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * moteDef.area;
      pos[i * 3 + 1] = moteDef.y[0] + Math.random() * (moteDef.y[1] - moteDef.y[0]);
      pos[i * 3 + 2] = (Math.random() - 0.5) * moteDef.area;
      moteVel[i * 3] = (Math.random() - 0.5) * 0.5;
      moteVel[i * 3 + 1] = 0.1 + Math.random() * 0.25;
      moteVel[i * 3 + 2] = (Math.random() - 0.5) * 0.5;
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    mine.push(geo);
    const mat = new T.PointsMaterial({ color: moteDef.color, size: 0.45, transparent: true, opacity: 0.85 });
    mine.push(mat);
    motes = new T.Points(geo, mat);
    motes.frustumCulled = false;
    group.add(motes);
  }

  // ---- dust devils: spinning dust columns on the storm chapter ----
  let devils = null;
  if (ch === 3) {
    devils = [];
    for (let d = 0; d < 2; d++) {
      const N = 60, pos = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 4, r = 0.5 + (i / N) * 1.6;
        pos[i * 3] = Math.cos(a) * r;
        pos[i * 3 + 1] = (i / N) * 7;
        pos[i * 3 + 2] = Math.sin(a) * r;
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      mine.push(geo);
      const mat = new T.PointsMaterial({ color: 0xd8a06a, size: 0.9, transparent: true, opacity: 0.55 });
      mine.push(mat);
      const pts = new T.Points(geo, mat);
      pts.frustumCulled = false;
      pts.position.set(d === 0 ? 14 : -22, 0, d === 0 ? -14 : 12);
      group.add(pts);
      devils.push({ pts, speed: 1.2 + d * 0.5, phase: d * 2.4 });
    }
  }

  // ---- saloon flag, waving over the roof ----
  const flag = new T.Group();
  flag.position.set(-14, 5.6, -11);
  group.add(flag);
  const pole = new T.Mesh(track(new T.BoxGeometry(0.12, 1.6, 0.12)), track(new T.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.8 })));
  pole.position.y = 0.6;
  flag.add(pole);
  const cloth = new T.Mesh(track(new T.BoxGeometry(1.5, 0.8, 0.06)), track(new T.MeshStandardMaterial({ color: 0xd94f70, roughness: 0.7, side: T.DoubleSide })));
  cloth.position.set(0.85, 1.15, 0);
  flag.add(cloth);

  function update(dt, time) {
    const d = dt || 0.016, t = time || 0;
    // The sun always faces the camera.
    if (G.camera) sun.lookAt(G.camera.position);
    for (let i = 0; i < rings.length; i++) {
      rings[i].material.opacity = (i === 0 ? 0.28 : 0.12) * (0.9 + 0.1 * Math.sin(t * 0.8 + i * 2));
    }
    // Birds circle and flap.
    for (const b of birds) {
      const a = t * b.speed + b.phase;
      b.g.position.set(b.cx + Math.cos(a) * b.r, b.h + Math.sin(t * 0.7 + b.phase) * 1.2, b.cz + Math.sin(a) * b.r);
      b.g.rotation.y = -a - Math.PI / 2;
      const wing = b.g.userData && b.g.userData.wing;
      if (wing) wing.rotation.x = Math.sin(t * 9 + b.phase) * 0.55;
    }
    // Tumbleweed rolls east, bounces, and loops back.
    weedX += d * weedSpeed;
    if (weedX > 56) weedX = -56;
    weed.position.set(weedX, 0.7 + Math.abs(Math.sin(t * 3 + weedX)) * 0.35, 2 + Math.sin(weedX * 0.15) * 1.5);
    weed.rotation.z -= d * weedSpeed * 0.9;
    weed.rotation.x += d * 0.4;
    // Motes drift up and sideways, wrapping around the town.
    if (motes) {
      const attr = motes.geometry.getAttribute('position'), arr = attr.array;
      const area = moteDef.area, top = moteDef.y[1];
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += moteVel[i] * d + Math.sin(t * 0.8 + i) * d * 0.3;
        arr[i + 1] += moteVel[i + 1] * d;
        arr[i + 2] += moteVel[i + 2] * d;
        if (arr[i] > area / 2) arr[i] = -area / 2;
        if (arr[i] < -area / 2) arr[i] = area / 2;
        if (arr[i + 1] > top) arr[i + 1] = moteDef.y[0];
        if (arr[i + 2] > area / 2) arr[i + 2] = -area / 2;
        if (arr[i + 2] < -area / 2) arr[i + 2] = area / 2;
      }
      attr.needsUpdate = true;
      motes.material.opacity = 0.65 + Math.sin(t * 2.2) * 0.2;
    }
    // Dust devils spin and drift across the storm trail.
    if (devils) {
      for (const dv of devils) {
        dv.pts.rotation.y += d * dv.speed;
        dv.pts.position.x += Math.sin(t * 0.4 + dv.phase) * d * 0.8;
        dv.pts.position.z += Math.cos(t * 0.3 + dv.phase) * d * 0.6;
      }
    }
    // The flag waves in the wind.
    cloth.rotation.y = Math.sin(t * 3.1) * 0.35;
    cloth.rotation.z = Math.sin(t * 2.3) * 0.08;
  }

  function clear() {
    G.scene.remove(group);
    // Only free what this module created: M.* models share cached
    // geometries/materials with the rest of the game and must be left alone.
    for (const x of mine) { try { x.dispose(); } catch (e) { /* already gone */ } }
  }

  return { update, clear };
}
