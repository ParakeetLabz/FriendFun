// Cube Invasion — voxel space shooter.
import { game, rand } from '../vr.js?v=1';
import { M } from '../models.js?v=1';
let ship, foes, shots, bombs, drops, dir, speed, wave, lives, score, cool, G0, stars, planet, ring, flame, ufo, ufoT, rapid, streak, shield, shieldT, shieldMesh, starMat;
const COLS = [0xff4f9a, 0xffd23f, 0x3fd65a, 0x21d4c4, 0xb05cff];
function foe(G, x, z, row) {
  const c = COLS[row % 5], g = M.invader(row, c); g.rotation.x = -0.55;
  g.position.set(x, 0, z); g.userData.pts = (5 - row) * 10; g.userData.col = c; g.userData.ph = Math.random() * 6; foes.add(g); return g;
}
function newWave(G) { G.clear(foes); for (let r = 0; r < 5; r++) for (let c = 0; c < 8; c++) foe(G, (c - 3.5) * 2.4, -22 + r * 2.2, r); dir = 1; speed = 2 + wave * 0.6; }
function boomAt(G, p, col, n = 16) { G.fx.burst(p.x, p.y + 0.3, p.z, col, n, { speed: 7, size: 0.35 }); }
game({
  id: 'invaders', title: 'Cube Invasion', sky: 0x070b1c,
  howto: 'Blast the voxel waves before they land.<br>◀ ▶ move · GO / Space fire (hold for auto-fire).<br>Grab falling orange gems for rapid fire, blue gems charge a shield (Shift). Shoot the gold saucer for +300!',
  keys: '[A] [D] / [←] [→] move · [Space] fire (hold) · [Shift] shield when charged',
  padL: ['left', 'right'], padR: ['dash', 'act'],
  init(G) {
    const { T, scene, camera } = G; G0 = G;
    camera.position.set(0, 24, 14); camera.lookAt(0, 0, -8);
    const n = 260, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = rand(-60, 60); pos[i * 3 + 1] = rand(-20, -4); pos[i * 3 + 2] = rand(-80, 12); }
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    starMat = new T.PointsMaterial({ color: 0xffffff, size: 0.35, transparent: true, opacity: 0.9 });
    stars = new T.Points(sg, starMat); scene.add(stars);
    planet = new T.Mesh(new T.SphereGeometry(7, 24, 16), new T.MeshStandardMaterial({ color: 0x5a3cff, emissive: 0x2a1060, roughness: 0.8 }));
    planet.position.set(-26, -14, -46); scene.add(planet);
    ring = new T.Mesh(new T.RingGeometry(9, 12.5, 40), new T.MeshBasicMaterial({ color: 0xffb35c, side: T.DoubleSide, transparent: true, opacity: 0.55 }));
    ring.rotation.x = 1.2; ring.position.copy(planet.position); scene.add(ring);
    G.vox(30, 0.2, 0.5, 0x2a3566, 0, -0.6, 2);
    const studG = new T.BoxGeometry(0.3, 0.12, 0.3), studM = new T.MeshBasicMaterial({ color: 0x21d4c4 });
    for (let i = -14; i <= 14; i += 2) { const s = new T.Mesh(studG, studM); s.position.set(i, -0.45, 2); scene.add(s); }
    ship = new T.Group(); scene.add(ship);
    ship.add(M.ship(0x21d4c4));
    flame = new T.Mesh(new T.ConeGeometry(0.35, 1.2, 8), new T.MeshBasicMaterial({ color: 0xff9a2a, transparent: true, opacity: 0.85, blending: T.AdditiveBlending }));
    flame.rotation.x = -Math.PI / 2; flame.position.set(0, 0, 1.4); ship.add(flame);
    shieldMesh = new T.Mesh(new T.SphereGeometry(1.7, 18, 12), new T.MeshBasicMaterial({ color: 0x5cc8ff, transparent: true, opacity: 0.28, blending: T.AdditiveBlending })); shieldMesh.visible = false; ship.add(shieldMesh);
    ufo = new T.Group();
    const disc = new T.Mesh(new T.CylinderGeometry(1.6, 1.9, 0.45, 18), new T.MeshStandardMaterial({ color: 0xffd23f, metalness: 0.6, roughness: 0.3, emissive: 0x553300 }));
    const dome = new T.Mesh(new T.SphereGeometry(0.85, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: 0x8ff7ff, emissive: 0x2299aa, transparent: true, opacity: 0.85 }));
    dome.position.y = 0.2; ufo.add(disc, dome);
    for (let i = 0; i < 6; i++) { const l = new T.Mesh(new T.SphereGeometry(0.16, 8, 6), new T.MeshBasicMaterial({ color: i % 2 ? 0xff4f9a : 0x3fd65a })); l.position.set(Math.cos(i) * 1.7, -0.05, Math.sin(i) * 1.7); ufo.add(l); }
    ufo.visible = false; scene.add(ufo);
    foes = new T.Group(); shots = new T.Group(); bombs = new T.Group(); drops = new T.Group(); scene.add(foes, shots, bombs, drops);
    G.onPress(k => { if (k === 'dash' && shield >= 1 && shieldT <= 0) { shield = 0; shieldT = 4; G.fx.sfx('power'); G.fx.toast('Shield up!'); } });
  },
  start(G) { wave = 0; lives = 3; score = 0; cool = 0; rapid = 0; streak = 0; shield = 0.4; shieldT = 0; ufoT = 8; ufo.visible = false; ship.position.set(0, 0, 2); G.clear(shots); G.clear(bombs); G.clear(drops); newWave(G); },
  idle(G, dt, t) { stars.rotation.y = t * 0.01; ring.rotation.z = t * 0.1; ship.position.y = Math.sin(t * 2) * 0.15; },
  update(G, dt) {
    const t = performance.now() / 1000;
    stars.rotation.y = t * 0.01; starMat.opacity = 0.75 + Math.sin(t * 3) * 0.2; ring.rotation.z = t * 0.1; planet.rotation.y = t * 0.05;
    const mv = (G.held('right') ? 1 : 0) - (G.held('left') ? 1 : 0);
    ship.position.x = Math.max(-13, Math.min(13, ship.position.x + mv * 14 * dt));
    ship.rotation.z += ((-mv * 0.35) - ship.rotation.z) * Math.min(1, dt * 10); ship.position.y = Math.sin(t * 3) * 0.12;
    flame.scale.set(1, 0.8 + Math.random() * 0.5 + Math.abs(mv) * 0.4, 1);
    rapid -= dt; shieldT -= dt; shieldMesh.visible = shieldT > 0; if (shieldT > 0) shieldMesh.material.opacity = 0.2 + Math.sin(t * 12) * 0.1;
    shield = Math.min(1, shield + dt / 25);
    cool -= dt; const cap = rapid > 0 ? 6 : 3;
    if (G.held('act') && cool <= 0 && shots.children.length < cap) { cool = rapid > 0 ? 0.12 : 0.32; G.vox(0.25, 0.25, 1, rapid > 0 ? 0xff7a1a : 0xffd23f, ship.position.x, 0, 1, shots); G.fx.sfx('shoot'); }
    let edge = false;
    for (const f of foes.children) { f.position.x += dir * speed * dt; if (Math.abs(f.position.x) > 13.5) edge = true; f.rotation.y = Math.sin(t * 3.3 + f.position.z) * 0.2; f.position.y = Math.sin(t * 4 + f.userData.ph) * 0.25; }
    if (edge) { dir *= -1; for (const f of foes.children) { f.position.x += dir * speed * dt * 2; f.position.z += 1; } G.fx.sfx('step'); }
    if (foes.children.length && Math.random() < dt * (0.8 + wave * 0.3)) { const f = foes.children[Math.floor(Math.random() * foes.children.length)]; G.vox(0.35, 0.35, 0.6, 0xff4f9a, f.position.x, 0, f.position.z + 0.6, bombs); }
    ufoT -= dt;
    if (!ufo.visible && ufoT <= 0) { ufo.visible = true; ufo.userData.d = Math.random() < 0.5 ? 1 : -1; ufo.position.set(-16 * ufo.userData.d, 0.5, -25); }
    if (ufo.visible) { ufo.position.x += ufo.userData.d * 6 * dt; ufo.rotation.y += dt * 3; if (Math.abs(ufo.position.x) > 17) { ufo.visible = false; ufoT = rand(10, 16); } }
    for (let i = shots.children.length - 1; i >= 0; i--) { const s = shots.children[i]; s.position.z -= 30 * dt;
      if (ufo.visible && Math.abs(ufo.position.x - s.position.x) < 2 && Math.abs(ufo.position.z - s.position.z) < 1) {
        shots.remove(s); ufo.visible = false; ufoT = rand(12, 18); score += 300; boomAt(G, ufo.position, 0xffd23f, 30);
        G.fx.pop('+300', ufo.position.x, 1, ufo.position.z, '#ffd23f'); G.fx.sfx('boom'); G.fx.shake(0.8); G.fx.flash('#ffd23f', 0.25); continue; }
      let hit = null; for (const f of foes.children) if (Math.abs(f.position.x - s.position.x) < 1.1 && Math.abs(f.position.z - s.position.z) < 0.8) { hit = f; break; }
      if (hit) { streak++; const mult = 1 + Math.floor(streak / 5); const pts = hit.userData.pts * mult; score += pts; boomAt(G, hit.position, hit.userData.col);
        G.fx.pop('+' + pts, hit.position.x, 1, hit.position.z); G.fx.sfx('hit'); if (streak >= 5 && streak % 5 === 0) { G.fx.combo(mult + 1); G.fx.sfx('combo'); }
        if (Math.random() < 0.09) { const pw = Math.random() < 0.6 ? 'rapid' : 'shield'; const d = new G.T.Group(); d.userData.kind = pw;
          d.add(new G.T.Mesh(new G.T.OctahedronGeometry(0.55), new G.T.MeshStandardMaterial({ color: pw === 'rapid' ? 0xff7a1a : 0x5cc8ff, emissive: pw === 'rapid' ? 0x803000 : 0x1a5577 })));
          d.position.set(hit.position.x, 0, hit.position.z); drops.add(d); }
        foes.remove(hit); shots.remove(s); }
      else if (s.position.z < -30) { shots.remove(s); streak = 0; } }
    for (let i = drops.children.length - 1; i >= 0; i--) { const d = drops.children[i]; d.position.z += 7 * dt; d.rotation.y += dt * 4; d.position.y = Math.sin(t * 6 + i) * 0.3;
      if (Math.abs(d.position.x - ship.position.x) < 1.4 && Math.abs(d.position.z - ship.position.z) < 1) { drops.remove(d);
        if (d.userData.kind === 'rapid') { rapid = 7; G.fx.toast('Rapid fire!'); } else { shield = 1; G.fx.toast('Shield charged — press Shift'); }
        G.fx.sfx('coin'); G.fx.burst(ship.position.x, 0.5, ship.position.z, 0xffffff, 14); score += 25; G.fx.pop('+25', ship.position.x, 1, ship.position.z, '#8ff7ff'); }
      else if (d.position.z > 6) drops.remove(d); }
    for (let i = bombs.children.length - 1; i >= 0; i--) { const s = bombs.children[i]; s.position.z += (9 + wave) * dt; s.rotation.z += dt * 8;
      const sh = shieldT > 0;
      if (Math.abs(s.position.x - ship.position.x) < (sh ? 1.8 : 1.1) && Math.abs(s.position.z - ship.position.z) < (sh ? 1.6 : 0.8)) { bombs.remove(s);
        if (sh) { G.fx.sfx('tap'); G.fx.burst(s.position.x, 0.3, s.position.z, 0x5cc8ff, 8); continue; }
        lives--; streak = 0; G.fx.sfx('hurt'); G.fx.shake(1.2); G.fx.flash('#ff2244', 0.35); G.fx.buzz(80); boomAt(G, ship.position, 0x21d4c4, 20);
        ship.visible = false; setTimeout(() => ship.visible = true, 150); if (lives <= 0) return G.over(score, 'Ship destroyed'); }
      else if (s.position.z > 6) bombs.remove(s); }
    if (foes.children.some(f => f.position.z > 0.5)) return G.over(score, 'They landed!');
    if (!foes.children.length) { wave++; score += 100; G.fx.sfx('power'); G.fx.toast('Wave ' + (wave + 1) + '!'); G.fx.flash('#21d4c4', 0.2); newWave(G); }
    G.setScore(score, `${score} · ♥${lives} · W${wave + 1}${rapid > 0 ? ' · RAPID' : ''}${shield >= 1 ? ' · SHIELD' : ''}`);
  },
});
