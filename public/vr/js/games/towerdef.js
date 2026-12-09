// Block Keep — voxel tower defense. Tap/click grass tiles (or move the keyboard cursor) to build towers.
import { game } from '../vr.js?v=1';
import { M } from '../models.js?v=1';
const CW = 14, CH = 9;
const PATH = [[0, 1], [4, 1], [4, 6], [8, 6], [8, 2], [11, 2], [11, 7], [13, 7]];
let enemies, towers, shots, road, gold, lives, wave, kills, spawnLeft, spawnT, betweenT, ray, plane, hover, G0, cx, cz, rep, flag, ringR, ringM, cursorPost;
const wp = ([x, z]) => [x - CW / 2 + 0.5, z - CH / 2 + 0.5];
const TCOST = 50;
const DESK = matchMedia('(hover:hover) and (pointer:fine)').matches;
function buildRoad() { road = new Set(); for (let i = 0; i < PATH.length - 1; i++) { let [x, z] = PATH[i]; const [x2, z2] = PATH[i + 1]; while (x !== x2 || z !== z2) { road.add(x + ',' + z); x += Math.sign(x2 - x); z += Math.sign(z2 - z); } road.add(x2 + ',' + z2); } }
function startWave() { wave++; spawnLeft = 6 + wave * 2; spawnT = 0; G0.fx.toast('Wave ' + wave); G0.fx.sfx('power'); }
function place(G, x, z) {
  const { T, scene } = G;
  if (x < 0 || z < 0 || x >= CW || z >= CH || road.has(x + ',' + z)) { G.fx.sfx('tap'); return; }
  const t = towers.find(t => t.x === x && t.z === z);
  const [px, pz] = wp([x, z]);
  if (gold < TCOST) { G.fx.pop('Need $' + TCOST, px, 1.6, pz, '#ff7a7a'); G.fx.sfx('hurt'); return; }
  if (t) { if (t.lv >= 3) { G.fx.pop('MAX', px, 2.6, pz, '#ffd23f'); return; } t.lv++; gold -= TCOST; t.g.remove(t.m); t.m = M.tower(t.lv + 1); t.g.add(t.m); t.g.scale.set(1.3, 0.6, 1.3);
    G.fx.sfx('power'); G.fx.burst(px, 1.2, pz, 0xffd23f, 16); G.fx.pop('LV ' + (t.lv + 1), px, 2.8, pz, '#ffd23f'); return; }
  gold -= TCOST; const g = new T.Group(); g.position.set(px, 0, pz); scene.add(g);
  const m = M.tower(1); g.add(m); g.scale.set(1.3, 0.5, 1.3);
  towers.push({ x, z, g, m, lv: 0, cd: 0, px, pz });
  G.fx.sfx('select'); G.fx.burst(px, 0.4, pz, 0xc9a36b, 12, { up: 3 });
}
function moveCur(k) { const d = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[k]; if (!d) return; cx = Math.max(0, Math.min(CW - 1, cx + d[0])); cz = Math.max(0, Math.min(CH - 1, cz + d[1])); }
game({
  id: 'towerdef', title: 'Block Keep', sky: 0x16213a,
  howto: 'Blocks march down the road. Tap / click a grass tile to build a tower ($' + TCOST + '). Tap a tower to upgrade it ($' + TCOST + '). Earn gold for every block popped. Don\u2019t let 10 through!<br>Keyboard: arrows move the build cursor, Space builds/upgrades, Q calls the next wave early for bonus gold.',
  keys: '[Arrows] / [WASD] move cursor · [Space] build / upgrade · [Q] next wave early (+gold)',
  init(G) {
    const { T, scene, camera } = G; G0 = G; ray = new T.Raycaster(); plane = new T.Plane(new T.Vector3(0, 1, 0), 0);
    G.onResize = () => { const p = G.aspect < 0.8; camera.position.set(0, p ? 24 : 13, p ? 6 : 9); camera.lookAt(0, 0, 0.5); }; G.onResize();
    buildRoad();
    for (let x = 0; x < CW; x++) for (let z = 0; z < CH; z++) { const r = road.has(x + ',' + z); const [px, pz] = wp([x, z]); const g = (x * 7 + z * 13) % 5; G.vox(0.98, r ? 0.2 : 0.4, 0.98, r ? [0xc9a36b, 0xbf9a62, 0xd1ab73][g % 3] : ((x + z) % 2 ? [0x4cae4f, 0x52b655, 0x48a84b][g % 3] : [0x46a349, 0x43a046, 0x4aa94d][g % 3]), px, r ? -0.1 : 0, pz);
      if (!r && g === 0 && (x + z) % 3 === 0) { const f = M.flower(); f.scale.setScalar(0.35); f.position.set(px + 0.3, 0.2, pz - 0.3); scene.add(f); } }
    M.ground(scene, 60, 50, 0x3f8f42, { y: -0.22 }); M.scatter(scene, 'tree', 40, { area: [22, 16], avoid: (x, z) => Math.abs(x) < CW / 2 + 1 && Math.abs(z) < CH / 2 + 1 }); M.scatter(scene, 'rock', 12, { area: [20, 14], avoid: (x, z) => Math.abs(x) < CW / 2 + 1 && Math.abs(z) < CH / 2 + 1 });
    const [kx, kz] = wp(PATH[PATH.length - 1]);
    G.vox(1.6, 2, 1.6, 0x8a93a6, kx + 1, 1, kz); for (const [ox, oz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) G.vox(0.4, 0.4, 0.4, 0x9aa3b6, kx + 1 + ox, 2.2, kz + oz);
    G.vox(0.08, 1.4, 0.08, 0x5a4632, kx + 1, 2.8, kz);
    flag = G.vox(0.7, 0.4, 0.05, 0xff4f9a, kx + 1.38, 3.25, kz); flag.material = flag.material.clone();
    const spawnP = wp(PATH[0]); const cave = G.vox(1, 1.2, 1, 0x3a2f4a, spawnP[0] - 0.9, 0.6, spawnP[1]);
    enemies = new T.Group(); towers = []; shots = new T.Group(); scene.add(enemies, shots);
    hover = new T.Group(); scene.add(hover);
    ringM = new T.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9 });
    const fr = new T.Mesh(new T.RingGeometry(0.42, 0.52, 4, 1), ringM); fr.rotation.x = -Math.PI / 2; fr.rotation.z = Math.PI / 4; fr.scale.setScalar(1.35); fr.position.y = 0.25; hover.add(fr);
    cursorPost = new T.Mesh(new T.ConeGeometry(0.16, 0.35, 4), ringM); cursorPost.rotation.x = Math.PI; cursorPost.position.y = 1.6; hover.add(cursorPost);
    ringR = new T.Mesh(new T.RingGeometry(0.95, 1, 40), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, side: T.DoubleSide })); ringR.rotation.x = -Math.PI / 2; ringR.position.y = 0.24; hover.add(ringR);
    cx = 2; cz = 3;
    G.onTap((nx, ny) => {
      ray.setFromCamera(new T.Vector2(nx, ny), camera); const p = new T.Vector3(); if (!ray.ray.intersectPlane(plane, p)) return;
      const x = Math.floor(p.x + CW / 2), z = Math.floor(p.z + CH / 2); if (x < 0 || z < 0 || x >= CW || z >= CH) return;
      cx = x; cz = z; place(G, x, z);
    });
    G.onPress(k => {
      if (k === 'act') return place(G, cx, cz);
      if (k === 'alt' || k === 'use') { if (spawnLeft <= 0 && betweenT > 0) { const bonus = 10 + wave * 2; gold += bonus; betweenT = 0; G.fx.sfx('coin'); G.fx.toast('Early wave! +$' + bonus); } return; }
      moveCur(k); rep = 0.32; G.fx.sfx('tap');
    });
    window.__dbg = { get cx() { return cx; }, get cz() { return cz; }, get towers() { return towers.length; }, get gold() { return gold; }, get wave() { return wave; } };
  },
  start(G) { G.clear(enemies); for (const t of towers) G.scene.remove(t.g); towers = []; G.clear(shots); gold = 120; lives = 10; wave = 0; kills = 0; betweenT = 2; spawnLeft = 0; cx = 2; cz = 3; rep = 0; },
  idle(G, dt, t) { if (flag) flag.rotation.y = Math.sin(t * 3) * 0.3; },
  update(G, dt, t) {
    flag.rotation.y = Math.sin(t * 3) * 0.3; flag.material.color.setHSL(0.92, 0.9, lives > 3 ? 0.6 : 0.45 + 0.15 * Math.sin(t * 10));
    // cursor: key-repeat while held, draw highlight + range ring
    const hk = ['left', 'right', 'up', 'down'].find(k => G.held(k)); if (hk) { rep -= dt; if (rep <= 0) { moveCur(hk); rep = 0.11; } }
    { const [px, pz] = wp([cx, cz]); hover.position.x += (px - hover.position.x) * Math.min(1, dt * 18); hover.position.z += (pz - hover.position.z) * Math.min(1, dt * 18);
      const tw = towers.find(q => q.x === cx && q.z === cz), bad = road.has(cx + ',' + cz) || (!tw && gold < TCOST) || (tw && tw.lv >= 3);
      ringM.color.setHex(bad ? 0xff5a5a : 0xffd23f); cursorPost.position.y = 1.6 + Math.sin(t * 5) * 0.15; cursorPost.rotation.y += dt * 2;
      const rng = 2.6 + (tw ? Math.min(3, tw.lv + (gold >= TCOST ? 1 : 0)) : 0) * 0.5; ringR.scale.setScalar(rng); ringR.visible = !road.has(cx + ',' + cz); }
    for (const tw of towers) tw.g.scale.lerp(new G.T.Vector3(1, 1, 1), Math.min(1, dt * 8));
    if (spawnLeft <= 0 && !enemies.children.length) { betweenT -= dt; if (betweenT <= 0) { startWave(); betweenT = 4; } }
    if (spawnLeft > 0) { spawnT -= dt; if (spawnT <= 0) { spawnT = Math.max(0.35, 0.9 - wave * 0.04); spawnLeft--;
      const boss = spawnLeft === 0 && wave % 3 === 0; const s = boss ? 0.8 : 0.5;
      const e = M.creep(boss ? 0x8e24aa : [0xff4f9a, 0xff7a1a, 0xe53935][wave % 3], s / 0.62); { const p = wp(PATH[0]); e.position.set(p[0], 0, p[1]); } enemies.add(e);
      e.userData = { seg: 0, t: 0, hp: (3 + wave * 1.6) * (boss ? 6 : 1), max: (3 + wave * 1.6) * (boss ? 6 : 1), sp: (1.6 + wave * 0.06) * (boss ? 0.7 : 1), gold: boss ? 40 : 6, boss }; } }
    for (let i = enemies.children.length - 1; i >= 0; i--) { const e = enemies.children[i], u = e.userData;
      const a = wp(PATH[u.seg]), b = wp(PATH[u.seg + 1]); const len = Math.hypot(b[0] - a[0], b[1] - a[1]); u.t += u.sp * dt / len;
      if (u.t >= 1) { u.t -= 1; u.seg++; if (u.seg >= PATH.length - 1) { enemies.remove(e); lives--; G.fx.sfx('hurt'); G.fx.shake(0.8); G.fx.flash('#ff3355', 0.3); G.fx.buzz(60); if (lives <= 0) return G.over(kills, 'The keep fell'); continue; } }
      const A = wp(PATH[u.seg]), B = wp(PATH[u.seg + 1]); e.position.x = A[0] + (B[0] - A[0]) * u.t; e.position.z = A[1] + (B[1] - A[1]) * u.t; e.rotation.y = Math.atan2(B[0] - A[0], B[1] - A[1]); e.position.y = Math.abs(Math.sin(performance.now() / 120 + i)) * 0.15;
      e.scale.y = (0.55 + 0.45 * u.hp / u.max) * e.scale.x; }
    for (const tw of towers) { tw.cd -= dt; const range = 2.6 + tw.lv * 0.5; if (tw.cd > 0) continue;
      let best = null, bd = range; for (const e of enemies.children) { const d = Math.hypot(e.position.x - tw.px, e.position.z - tw.pz); if (d < bd) { bd = d; best = e; } }
      if (best) { tw.cd = 0.6 - tw.lv * 0.1; tw.g.rotation.y = Math.atan2(best.position.x - tw.px, best.position.z - tw.pz); tw.g.scale.set(1.08, 0.92, 1.08);
        const s = G.vox(0.18, 0.18, 0.18, [0xfff27a, 0x7af7ff, 0xff9af0, 0xffffff][tw.lv], tw.px, 1.3, tw.pz, shots); s.userData = { tgt: best, dmg: 1 + tw.lv * 1.2 }; } }
    for (let i = shots.children.length - 1; i >= 0; i--) { const s = shots.children[i], e = s.userData.tgt;
      if (!e.parent) { shots.remove(s); continue; }
      const d = new G.T.Vector3().subVectors(e.position, s.position); if (d.length() < 0.35) { e.userData.hp -= s.userData.dmg; shots.remove(s);
        G.fx.burst(e.position.x, 0.6, e.position.z, 0xfff27a, 4, { speed: 2, size: 0.08 });
        if (e.userData.hp <= 0) { gold += e.userData.gold; kills++; enemies.remove(e); G.fx.sfx(e.userData.boss ? 'boom' : 'coin'); if (e.userData.boss) G.fx.shake(1);
          G.fx.burst(e.position.x, 0.5, e.position.z, e.userData.boss ? 0xb05cff : 0xff7a1a, e.userData.boss ? 24 : 10); G.fx.pop('+$' + e.userData.gold, e.position.x, 1.4, e.position.z, '#ffd23f'); }
        continue; }
      s.position.addScaledVector(d.normalize(), 14 * dt); }
    const early = DESK && spawnLeft <= 0 && !enemies.children.length && betweenT > 0 ? ' · [Q] early' : '';
    G.setScore(kills, `$${gold} · ♥${lives} · W${wave} · ${kills} pops${early}`);
  },
});
