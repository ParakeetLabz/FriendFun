// Flap Cube — tap to flap through voxel pillars.
import { game, rand } from '../vr.js?v=1';
import { M } from '../models.js?v=1';
let bird, pipes, vy, score, spawnX, wing, coins, hills, sq = 0, streak, shieldT, shieldMesh, groundStripes, clouds = [], hiMat;
const GAP = 4.2;
game({
  id: 'flappy', title: 'Flap Cube', sky: 0x7cc6ff, tapIsAct: true,
  howto: 'Tap, click or press Space to flap. Fly through the gaps! Grab gold coins for +1 — 3 in a row gives a bubble shield. Skim a pillar for a CLOSE bonus.',
  keys: '[Space] / [↑] flap',
  padR: ['act'],
  init(G) {
    const { T, scene, camera } = G;
    camera.position.set(0, 0, 18); camera.lookAt(3, 0, 0);
    G.vox(200, 1, 8, 0x58c24f, 0, -7.5, 0); G.vox(200, 3, 8, 0xd9b26f, 0, -9.5, 0);
    groundStripes = new T.Group(); scene.add(groundStripes);
    const gsm = new T.MeshLambertMaterial({ color: 0x47a83f }), gsg = new T.BoxGeometry(1.2, 0.06, 8.02);
    for (let i = 0; i < 40; i++) { const m = new T.Mesh(gsg, gsm); m.position.set(-40 + i * 2.4, -6.98, 0); groundStripes.add(m); }
    const sun = new T.Mesh(new T.CircleGeometry(2.6, 32), new T.MeshBasicMaterial({ color: 0xfff1a8, fog: false })); sun.position.set(22, 9, -30); scene.add(sun);
    const halo = new T.Mesh(new T.CircleGeometry(4.4, 32), new T.MeshBasicMaterial({ color: 0xfff6c8, transparent: true, opacity: 0.35, fog: false })); halo.position.set(22, 9, -30.1); scene.add(halo);
    hills = new T.Group(); scene.add(hills);
    const hg = new T.SphereGeometry(1, 14, 8), hm = [new T.MeshLambertMaterial({ color: 0x6fcf7a }), new T.MeshLambertMaterial({ color: 0x55b866 })];
    for (let i = 0; i < 14; i++) { const h = new T.Mesh(hg, hm[i % 2]); const r = rand(5, 8); h.scale.set(r, r * 0.45, r * 0.6); h.position.set(-34 + i * 8, -8, -22 - rand(0, 4)); hills.add(h); }
    for (let i = 0; i < 9; i++) { const c = M.cloud(); c.position.set(rand(-20, 40), rand(4, 9), rand(-14, -8)); c.scale.setScalar(rand(0.7, 1.3)); c.userData.sp = rand(0.3, 0.9); scene.add(c); clouds.push(c); }
    M.scatter(scene, 'tree', 26, { area: [40, 2], cx: 10, cz: -6, y: -7, scale: 1.3 }); M.scatter(scene, 'bush', 20, { area: [40, 0.6], cx: 10, cz: -3.2, y: -7 });
    bird = M.bird(0xffd23f); bird.rotation.y = 0; scene.add(bird); wing = bird.userData.wing;
    shieldMesh = new T.Mesh(new T.SphereGeometry(1.15, 18, 12), new T.MeshBasicMaterial({ color: 0x7fe6ff, transparent: true, opacity: 0.3 })); shieldMesh.visible = false; bird.add(shieldMesh);
    hiMat = new T.MeshBasicMaterial({ color: 0xb8ffc4, transparent: true, opacity: 0.55 });
    pipes = new T.Group(); scene.add(pipes); coins = new T.Group(); scene.add(coins);
    G.onPress(k => { if (k === 'act' || k === 'up') { vy = 8.5; sq = 1; G.fx.sfx('jump'); G.fx.burst(bird.position.x - 0.6, bird.position.y - 0.3, 0, 0xffffff, 4, { speed: 2, size: 0.15, up: -1, life: 0.4 }); } });
  },
  start(G) { G.clear(pipes); G.clear(coins); vy = 0; score = 0; spawnX = 10; streak = 0; shieldT = 0; shieldMesh.visible = false; bird.position.set(0, 0, 0); bird.rotation.z = 0; },
  idle(G, dt, t) { bird.position.y = Math.sin(t * 3) * 0.5; wing.rotation.x = Math.sin(t * 15) * 0.6; for (const c of clouds) { c.position.x -= c.userData.sp * dt; if (c.position.x < -25) c.position.x = 45; } },
  update(G, dt, t) {
    vy -= 24 * dt; bird.position.y += vy * dt; bird.rotation.z = Math.max(-1.2, Math.min(0.5, vy * 0.06)); wing.rotation.x = Math.sin(t * 25) * 0.7;
    sq = Math.max(0, sq - dt * 5); bird.scale.set(1 - sq * 0.15, 1 + sq * 0.25, 1);
    const sp = 6 + Math.min(4, score * 0.1);
    for (const p of pipes.children) p.position.x -= sp * dt;
    for (const c of coins.children) { c.position.x -= sp * dt; c.rotation.y += dt * 4; c.position.y = c.userData.y + Math.sin(t * 4 + c.userData.ph) * 0.2; }
    for (const c of clouds) { c.position.x -= c.userData.sp * dt; if (c.position.x < -25) c.position.x = 45; }
    groundStripes.position.x = -((t * sp) % 2.4); hills.position.x = -((t * sp * 0.15) % 16);
    spawnX -= sp * dt;
    if (spawnX < 14) { const gy = rand(-3, 3.5), g = new G.T.Group(); g.position.x = spawnX + 8; g.userData = { gy, scored: false };
      for (let y = -7; y < 9; y++) { if (Math.abs(y + 0.5 - gy) < GAP / 2) continue; G.vox(1.8, 0.96, 1.8, y % 2 ? 0x3fd65a : 0x2fb34a, 0, y + 0.5, 0, g); }
      const lo = gy - GAP / 2 + 7, hi = 9 - (gy + GAP / 2);
      const s1 = new G.T.Mesh(new G.T.BoxGeometry(0.22, lo, 1.86), hiMat); s1.position.set(-0.55, -7 + lo / 2, 0); g.add(s1);
      const s2 = new G.T.Mesh(new G.T.BoxGeometry(0.22, hi, 1.86), hiMat); s2.position.set(-0.55, 9 - hi / 2, 0); g.add(s2);
      G.vox(2.3, 0.5, 2.3, 0x238a39, 0, gy - GAP / 2 - 0.25, 0, g); G.vox(2.3, 0.5, 2.3, 0x238a39, 0, gy + GAP / 2 + 0.25, 0, g);
      pipes.add(g);
      if (Math.random() < 0.55) { const c = M.coin(); const mid = Math.random() < 0.5; c.userData = { y: mid ? gy : rand(-3, 3.5), ph: rand(0, 6) }; c.position.set(g.position.x + (mid ? 0 : 3.5), c.userData.y, 0); c.scale.setScalar(1.4); coins.add(c); }
      spawnX += 7; }
    if (shieldT > 0) { shieldT -= dt; shieldMesh.visible = shieldT > 1.5 || Math.sin(t * 20) > 0; shieldMesh.scale.setScalar(1 + Math.sin(t * 6) * 0.06); if (shieldT <= 0) shieldMesh.visible = false; }
    for (let i = coins.children.length - 1; i >= 0; i--) { const c = coins.children[i];
      if (Math.abs(c.position.x) < 1 && Math.abs(c.position.y - bird.position.y) < 1) { score++; streak++; G.fx.sfx('coin'); G.fx.burst(c.position.x, c.position.y, 0, 0xffd23f, 12, { speed: 5 }); G.fx.pop('+1', c.position.x, c.position.y + 1, 0, '#ffd23f'); G.fx.combo(streak);
        if (streak >= 3 && shieldT <= 0) { streak = 0; shieldT = 6; G.fx.sfx('power'); G.fx.toast('Bubble shield!'); }
        coins.remove(c); continue; }
      if (c.position.x < -2.2 && !c.userData.miss) { c.userData.miss = true; streak = 0; }
      if (c.position.x < -16) coins.remove(c); }
    for (let i = pipes.children.length - 1; i >= 0; i--) { const p = pipes.children[i];
      if (Math.abs(p.position.x) < 1.4 && Math.abs(bird.position.y - p.userData.gy) > GAP / 2 - 0.55) {
        if (shieldT > 0) { shieldT = 0; shieldMesh.visible = false; G.fx.sfx('hit'); G.fx.shake(0.8); G.fx.flash('#7fe6ff', 0.3); G.fx.burst(bird.position.x, bird.position.y, 0, 0x7fe6ff, 16); pipes.remove(p); continue; }
        G.fx.sfx('hit'); G.fx.shake(1.2); G.fx.flash('#ff5050', 0.35); G.fx.burst(bird.position.x, bird.position.y, 0, [0xffd23f, 0xff8a3d], 20); return G.over(score, 'Bonk!'); }
      if (!p.userData.scored && p.position.x < -1.4) { p.userData.scored = true; score++;
        if (Math.abs(bird.position.y - p.userData.gy) > GAP / 2 - 1.1) { score++; G.fx.pop('CLOSE! +2', 0, bird.position.y + 1.4, 0, '#7fe6ff'); G.fx.sfx('combo'); } else G.fx.sfx('tap'); }
      if (p.position.x < -16) pipes.remove(p); }
    if (bird.position.y < -6.5 || bird.position.y > 9) { G.fx.sfx('hit'); G.fx.shake(1.2); G.fx.flash('#ff5050', 0.35); return G.over(score, 'Crash!'); }
    G.setScore(score);
  },
});
