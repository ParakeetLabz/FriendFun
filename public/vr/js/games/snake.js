// Voxel Snake — grow the snake, don't bite yourself.
import { game, rand } from '../vr.js?v=1';
import { M } from '../models.js?v=1';
const N = 16;
let body, dir, next, food, foodM, segs, timer, score, halo, bonus, bonusM, bonusT, combo, lastEat, squash = 0, ringM;
const key = (x, z) => x + ',' + z;
const wx = x => x - N / 2 + 0.5;
function freeCell() { const used = new Set(body.map(b => key(...b))); if (food) used.add(key(...food)); if (bonus) used.add(key(...bonus)); let x, z; do { x = Math.floor(Math.random() * N); z = Math.floor(Math.random() * N); } while (used.has(key(x, z))); return [x, z]; }
function placeFood() { food = null; food = freeCell(); foodM.position.set(wx(food[0]), 0.5, wx(food[1])); halo.position.set(wx(food[0]), 0.03, wx(food[1])); }
function draw(G, boost) { G.clear(segs); body.forEach(([x, z], i) => { const m = i === 0 ? M.snakeHead(boost ? 0xffe066 : 0x9cff6b) : M.snakeBody(i % 3 === 0 ? 0x2fb04a : i % 2 ? 0x3fd65a : 0x33c24e); m.userData.i = i; m.position.set(wx(x), 0.45, wx(z)); if (i === 0) m.rotation.y = Math.atan2(dir[0], dir[1]); else m.scale.setScalar(1 - Math.min(0.3, i * 0.012)); segs.add(m); }); }
const drift = (G, dt) => (G.clouds || []).forEach(c => { c.position.x += c.userData.cl * dt; if (c.position.x > 30) c.position.x = -30; });
game({
  id: 'snake', title: 'Voxel Snake', sky: 0x0e1a14, swipe: true,
  howto: 'Eat the gold gems to grow. Arrows / WASD or swipe to turn. Hold Shift for a speed burst. Grab the pink star berry before its ring shrinks away for +3. Eat fast to chain combos (x3+ = double points). Don\u2019t hit walls or yourself.',
  keys: '[WASD] / [Arrows] turn · [Shift] hold to speed up',
  padL: ['left', 'right'], padR: ['up', 'down'],
  init(G) {
    const { T, scene, camera } = G;
    G.onResize = () => { camera.position.set(0, G.aspect < 0.8 ? 27 : 19, G.aspect < 0.8 ? 9 : 11); camera.lookAt(0, 0, 0.8); }; G.onResize();
    for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) G.vox(0.98, 0.2, 0.98, (x + z) % 2 ? 0x2f6b3a : 0x2a5f34, wx(x), -0.1, wx(z));
    for (const s of [-1, 1]) { G.vox(N + 1, 1, 0.5, 0x6b4a2a, 0, 0.3, s * (N / 2 + 0.25)); G.vox(0.5, 1, N + 1, 0x6b4a2a, s * (N / 2 + 0.25), 0.3, 0); }
    // corner posts with glowing lanterns
    const lampM = new T.MeshBasicMaterial({ color: 0xffd27a }), lampG = new T.SphereGeometry(0.28, 10, 8);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { G.vox(0.8, 1.6, 0.8, 0x4d3420, sx * (N / 2 + 0.25), 0.6, sz * (N / 2 + 0.25)); const l = new T.Mesh(lampG, lampM); l.position.set(sx * (N / 2 + 0.25), 1.65, sz * (N / 2 + 0.25)); scene.add(l); }
    foodM = M.gem(0xffd23f); scene.add(foodM);
    halo = new T.Mesh(new T.RingGeometry(0.35, 0.5, 24), new T.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.6, side: T.DoubleSide })); halo.rotation.x = -Math.PI / 2; scene.add(halo);
    bonusM = M.gem(0xff4f9a); bonusM.visible = false; scene.add(bonusM);
    ringM = new T.Mesh(new T.RingGeometry(0.5, 0.62, 32), new T.MeshBasicMaterial({ color: 0xff4f9a, transparent: true, opacity: 0.8, side: T.DoubleSide })); ringM.rotation.x = -Math.PI / 2; ringM.visible = false; scene.add(ringM);
    M.scatter(scene, 'tree', 30, { area: [22, 22], avoid: (x, z) => Math.abs(x) < N / 2 + 2 && Math.abs(z) < N / 2 + 2 });
    M.scatter(scene, 'flower', 30, { area: [20, 20], avoid: (x, z) => Math.abs(x) < N / 2 + 1 && Math.abs(z) < N / 2 + 1 });
    G.clouds = []; for (let i = 0; i < 4; i++) { const c = M.cloud(); c.position.set(rand(-25, 25), rand(10, 14), rand(-30, -12)); c.userData.cl = rand(0.3, 0.8); scene.add(c); G.clouds.push(c); }
    M.ground(scene, 80, 80, 0x1f4a2a, { y: -0.21 }); segs = new T.Group(); scene.add(segs);
    G.onPress(k => { const d = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[k]; if (d && (d[0] !== -dir[0] || d[1] !== -dir[1])) { next = d; G.fx.sfx('step'); } if (k === 'dash') G.fx.sfx('dash'); });
    window.__dbg = {};
  },
  start(G) { body = [[8, 8], [7, 8], [6, 8]]; dir = [1, 0]; next = dir; timer = 0; score = 0; combo = 0; lastEat = -9; bonus = null; bonusT = 0; bonusM.visible = ringM.visible = false; food = null; placeFood(); draw(G); },
  idle(G, dt, t) { foodM.rotation.y = t; halo.scale.setScalar(1 + Math.sin(t * 3) * 0.15); drift(G, dt); },
  update(G, dt, t) {
    foodM.rotation.y = t * 2; foodM.position.y = 0.5 + Math.sin(t * 5) * 0.1; halo.scale.setScalar(1 + Math.sin(t * 6) * 0.2); halo.material.opacity = 0.4 + Math.sin(t * 6) * 0.2;
    drift(G, dt);
    // bonus star berry: appears now and then, fades after 6s
    if (!bonus && score >= 2 && Math.random() < dt * 0.08) { bonus = freeCell(); bonusT = 6; bonusM.visible = ringM.visible = true; bonusM.position.set(wx(bonus[0]), 0.55, wx(bonus[1])); ringM.position.set(wx(bonus[0]), 0.04, wx(bonus[1])); G.fx.sfx('power'); }
    if (bonus) { bonusT -= dt; bonusM.rotation.y = t * 4; bonusM.scale.setScalar(0.8 + Math.sin(t * 10) * 0.12); ringM.scale.setScalar(Math.max(0.05, bonusT / 6) * 1.4); if (bonusT <= 0) { bonus = null; bonusM.visible = ringM.visible = false; } }
    squash = Math.max(0, squash - dt * 3);
    segs.children.forEach(m => { const i = m.userData.i || 0; m.position.y = 0.45 + Math.sin(t * 8 - i * 0.6) * 0.05 + (i === 0 ? squash * 0.25 : 0); });
    const boosting = G.held('dash');
    timer += dt; const step = Math.max(0.07, 0.17 - score * 0.004) * (boosting ? 0.55 : 1);
    if (timer < step) return; timer = 0; dir = next;
    const h = [body[0][0] + dir[0], body[0][1] + dir[1]];
    if (h[0] < 0 || h[1] < 0 || h[0] >= N || h[1] >= N || body.slice(0, -1).some(b => b[0] === h[0] && b[1] === h[1])) { G.fx.sfx('hit'); G.fx.shake(1.2); G.fx.flash('#ff3b3b', 0.35); G.fx.burst(wx(body[0][0]), 0.6, wx(body[0][1]), 0x9cff6b, 24); return G.over(score, 'Ouch!'); }
    body.unshift(h);
    if (bonus && h[0] === bonus[0] && h[1] === bonus[1]) { score += 3; body.push([...body[body.length - 1]]); G.fx.sfx('power'); G.fx.burst(wx(h[0]), 0.6, wx(h[1]), 0xff4f9a, 22); G.fx.pop('+3 STAR', wx(h[0]), 1.2, wx(h[1]), '#ff8fc4'); G.fx.flash('#ff4f9a', 0.18); bonus = null; bonusM.visible = ringM.visible = false; squash = 1; }
    if (h[0] === food[0] && h[1] === food[1]) {
      combo = (t - lastEat < 4) ? combo + 1 : 1; lastEat = t;
      const pts = combo >= 3 ? 2 : 1; score += pts; squash = 1;
      G.fx.sfx(combo >= 3 ? 'combo' : 'coin'); G.fx.buzz(15); G.fx.burst(wx(h[0]), 0.6, wx(h[1]), 0xffd23f, 16); G.fx.pop('+' + pts, wx(h[0]), 1.2, wx(h[1])); G.fx.combo(combo);
      placeFood();
    } else body.pop();
    draw(G, boosting); G.setScore(score);
    window.__dbg = { head: body[0], len: body.length, score, combo };
  },
});
