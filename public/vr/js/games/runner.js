// Rush Run — endless 3-lane voxel runner.
import { game, rand, pick } from '../vr.js?v=1';
import { buildPlayer, animatePlayer } from '../player.js?v=1';
import { M } from '../models.js?v=1';
let hero;
let P, world, lane, y, vy, speed, dist, coins, spawnT, stripes, scenery, magnet, streak, streakT, shield, shieldMesh, glowL, glowR, blob, V1;
const LX = 2.4;
const score = () => Math.floor(dist) + coins * 10;
game({
  id: 'runner', title: 'Rush Run', sky: 0x151a3a, fog: [20, 70], swipe: true,
  howto: 'Dodge blocks, jump the low walls, grab coins.<br>Arrows / WASD, or swipe. Jump = ▲ / swipe up. ▼ = drop fast.<br>Gems = coin magnet · cyan crystal = shield · coin streaks build a combo.',
  keys: '[A] [D] / [←] [→] switch lane · [W] / [Space] jump · [S] drop fast',
  padL: ['left', 'right'], padR: ['up'],
  init(G) {
    const { T, scene, camera } = G;
    V1 = new T.Vector3(0.42, 0.42, 0.42);
    camera.position.set(0, 4.2, 7.5); camera.lookAt(0, 1, -6);
    G.vox(3 * LX + 1.2, 0.4, 200, 0x2b335e, 0, -0.2, -80);
    G.vox(40, 0.2, 200, 0x10142c, 0, -0.45, -80);
    const glowM = new T.MeshBasicMaterial({ color: 0xff9a3a });
    glowL = new T.Mesh(new T.BoxGeometry(0.42, 0.82, 200), glowM); glowL.position.set(-(1.5 * LX + 0.6), 0.2, -80); scene.add(glowL);
    glowR = glowL.clone(); glowR.position.x = 1.5 * LX + 0.6; scene.add(glowR);
    stripes = new T.Group(); scene.add(stripes);
    for (let i = 0; i < 24; i++) for (const s of [-0.5, 0.5]) G.vox(0.15, 0.05, 1.5, 0x8790c8, s * LX, 0.02, -i * 4, stripes);
    // scrolling scenery: neon towers + trees on both sides
    scenery = new T.Group(); scene.add(scenery);
    const tCols = [0x3d7bff, 0xb05cff, 0x21d4c4, 0xff4f9a];
    for (let i = 0; i < 18; i++) for (const side of [-1, 1]) {
      const g = new T.Group(); g.position.set(side * rand(7, 13), 0, -i * 8 - rand(0, 4));
      if (Math.random() < 0.55) {
        const h = rand(3, 11), c = pick(tCols);
        G.vox(rand(2, 3.4), h, rand(2, 3.4), 0x1d2347, 0, h / 2 - 0.3, 0, g);
        const win = new T.Mesh(new T.BoxGeometry(0.15, h * 0.8, 1.2), new T.MeshBasicMaterial({ color: c }));
        win.position.set(-side * 1.3, h / 2, 0); g.add(win);
        const cap = new T.Mesh(new T.BoxGeometry(1, 0.3, 1), new T.MeshBasicMaterial({ color: c })); cap.position.y = h + 0.1; g.add(cap);
      } else { const tr = pick([M.pine, M.tree])(); tr.scale.setScalar(rand(0.8, 1.3)); g.add(tr); }
      g.userData.sway = rand(0, 6); scenery.add(g);
    }
    const sg = new T.BufferGeometry(), sp = [];
    for (let i = 0; i < 260; i++) sp.push(rand(-60, 60), rand(8, 40), rand(-90, -40));
    sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3));
    scene.add(new T.Points(sg, new T.PointsMaterial({ color: 0xffffff, size: 0.25 })));
    P = new T.Group(); scene.add(P); hero = buildPlayer(); hero.scale.setScalar(0.42); hero.rotation.y = Math.PI; P.add(hero);
    blob = new T.Mesh(new T.CircleGeometry(0.7, 20), new T.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35 })); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02; scene.add(blob);
    shieldMesh = new T.Mesh(new T.SphereGeometry(1.4, 18, 12), new T.MeshBasicMaterial({ color: 0x21d4c4, transparent: true, opacity: 0.22, blending: T.AdditiveBlending })); shieldMesh.position.y = 1.1; shieldMesh.visible = false; P.add(shieldMesh);
    world = new T.Group(); scene.add(world);
    G.onPress(k => {
      if (k === 'left' && lane > -1) { lane--; G.fx.sfx('step'); }
      if (k === 'right' && lane < 1) { lane++; G.fx.sfx('step'); }
      if ((k === 'up' || k === 'act') && y <= 0.001) { vy = 9.5; G.fx.sfx('jump'); hero.scale.set(0.38, 0.48, 0.38); }
      if (k === 'down' && y > 0.05) { vy = -18; G.fx.sfx('dash'); }
    });
  },
  start(G) { G.clear(world); lane = 0; y = 0; vy = 0; speed = 14; dist = 0; coins = 0; spawnT = 0; magnet = 0; streak = 0; streakT = 0; shield = 0; P.position.set(0, 0, 0); },
  idle(G, dt, t) { P.rotation.y = Math.sin(t) * 0.4; animatePlayer(hero, 'idle', t, dt); },
  update(G, dt, t) {
    speed = Math.min(34, speed + dt * 0.35); dist += speed * dt;
    P.rotation.y = 0;
    P.position.x += (lane * LX - P.position.x) * Math.min(1, dt * 14);
    const wasAir = y > 0;
    vy -= 28 * dt; y = Math.max(0, y + vy * dt); P.position.y = y;
    if (wasAir && y === 0) { hero.scale.set(0.47, 0.36, 0.47); G.fx.burst(P.position.x, 0.1, 0.3, 0xaab4ff, 6, { speed: 3, size: 0.12 }); }
    hero.scale.lerp(V1, Math.min(1, dt * 10));
    blob.position.x = P.position.x; blob.scale.setScalar(1 - Math.min(0.6, y / 6));
    animatePlayer(hero, y > 0.05 ? 'jump' : 'walk', t * 1.6, dt);
    stripes.position.z = (stripes.position.z + speed * dt) % 4;
    const pulse = 0.6 + 0.4 * Math.sin(t * 4); glowL.material.color.setRGB(1, 0.45 + 0.2 * pulse, 0.15);
    for (const g of scenery.children) { g.position.z += speed * dt * 0.9; if (g.position.z > 10) g.position.z -= 144; g.rotation.z = Math.sin(t * 1.5 + g.userData.sway) * 0.03; }
    magnet = Math.max(0, magnet - dt); streakT -= dt; if (streakT < 0 && streak) streak = 0;
    shieldMesh.visible = shield > 0; shieldMesh.rotation.y += dt * 2; shieldMesh.scale.setScalar(1 + 0.05 * Math.sin(t * 8));
    spawnT -= dt;
    if (spawnT <= 0) {
      spawnT = rand(0.55, 1.0) * 16 / speed * 1.6;
      const free = pick([-1, 0, 1]);
      for (const l of [-1, 0, 1]) {
        if (l === free) {
          const r = Math.random();
          if (r < 0.07) { const g = M.gem(); g.position.set(l * LX, 1.2, -75); g.scale.setScalar(1.3); world.add(g); g.userData = { k: 'gem', l }; }
          else if (r < 0.11) { const s = new G.T.Mesh(new G.T.OctahedronGeometry(0.5), new G.T.MeshStandardMaterial({ color: 0x21d4c4, emissive: 0x21d4c4, emissiveIntensity: 0.8 })); s.position.set(l * LX, 1.2, -75); world.add(s); s.userData = { k: 'shield', l }; }
          else if (r < 0.7) for (let i = 0; i < 3; i++) { const c = M.coin(); c.position.set(l * LX, 1.1, -75 - i * 2); world.add(c); c.userData = { k: 'coin', l }; }
          continue;
        }
        const r = Math.random();
        if (r < 0.4) { const m = G.vox(LX - 0.5, 0.9, 0.8, 0xff4f9a, l * LX, 0.45, -75, world); m.userData = { k: 'low', l }; }
        else if (r < 0.8) { const m = M.crate({ s: LX - 0.5, color: 0x8f6cff }); m.position.set(l * LX, 0, -75); m.scale.y = 3 / (LX - 0.5); world.add(m); m.userData = { k: 'tall', l }; }
      }
    }
    for (let i = world.children.length - 1; i >= 0; i--) {
      const m = world.children[i], k = m.userData.k; m.position.z += speed * dt;
      if (k === 'coin' || k === 'gem' || k === 'shield') { m.rotation.y += dt * 4; m.position.y = (k === 'coin' ? 1.1 : 1.2) + Math.sin(t * 5 + m.position.z) * 0.15; }
      if (k === 'coin' && magnet > 0 && m.position.z > -18 && m.position.z < 1) m.position.x += (P.position.x - m.position.x) * Math.min(1, dt * 8);
      const near = Math.abs(m.position.z) < 0.7 && Math.abs(m.position.x - P.position.x) < LX * 0.55;
      if (near) {
        if (k === 'coin') {
          streak++; streakT = 1.2; const mult = streak >= 9 ? 3 : streak >= 5 ? 2 : 1; coins += mult;
          G.fx.sfx('coin'); G.fx.burst(m.position.x, m.position.y, 0, 0xffd23f, 8, { speed: 4, size: 0.12 }); G.fx.pop('+' + 10 * mult, m.position.x, m.position.y + 0.8, 0, '#ffd23f');
          if (streak === 5 || streak === 9 || (streak > 9 && streak % 5 === 0)) G.fx.combo(streak);
          world.remove(m); continue;
        }
        if (k === 'gem') { magnet = 7; G.fx.sfx('power'); G.fx.flash('#b05cff', 0.25); G.fx.toast('Coin magnet!'); G.fx.burst(m.position.x, 1.2, 0, 0xb05cff, 16); world.remove(m); continue; }
        if (k === 'shield') { shield = 1; G.fx.sfx('power'); G.fx.flash('#21d4c4', 0.25); G.fx.toast('Shield up!'); world.remove(m); continue; }
        if (k === 'tall' || y < 0.95) {
          if (shield > 0) { shield = 0; G.fx.sfx('boom'); G.fx.shake(1); G.fx.burst(m.position.x, 1, 0, 0x8f6cff, 18); world.remove(m); continue; }
          G.fx.sfx('hit'); G.fx.shake(1.6); G.fx.flash('#ff4f9a', 0.4); G.fx.burst(P.position.x, 1.2, 0, 0xff4f9a, 20);
          G.over(score(), 'Wipeout!'); return;
        }
      }
      if (m.position.z > 8) world.remove(m);
    }
    G.setScore(score());
  },
});
