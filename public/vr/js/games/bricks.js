// Brick Bash — voxel brick breaker.
import { game } from '../vr.js?v=1';
import { M } from '../models.js?v=1';
const W = 14, H = 20;
let pad, ball, bricks, bv, lives, score, stuck, level, dragX = null, caps, stars, trail, chain = 0, wideT = 0, padBase = 1, squash = 0;
const COLS = [0xff4f9a, 0xff7a1a, 0xffd23f, 0x3fd65a, 0x21d4c4, 0x3d7bff];
function layout(G) {
  G.clear(bricks);
  for (let r = 0; r < 6; r++) for (let c = 0; c < 9; c++) {
    if ((level % 2) && (r + c) % 3 === 0) continue;
    const b = G.vox(1.36, 0.6, 0.8, COLS[r], -W / 2 + 0.95 + c * 1.5, H - 3 - r * 0.8, 0, bricks);
    b.material.emissive.set(COLS[r]); b.material.emissiveIntensity = 0.22; b.userData.hp = r === 0 && level > 0 ? 2 : 1; b.userData.ph = Math.random() * 6;
    b.userData.cap = Math.random() < 0.12 ? (Math.random() < 0.7 ? 'wide' : 'life') : null;
    if (b.userData.cap) { const g = G.vox(0.3, 0.3, 0.3, 0xffffff, 0, 0, 0.45, b); g.material.emissive.set(0xffffff); g.material.emissiveIntensity = 0.8; }
  }
}
function dropCap(G, kind, x, y) { const c = G.vox(0.9, 0.45, 0.45, kind === 'wide' ? 0x21d4c4 : 0xff4f9a, x, y, 0, caps); c.material.emissive.set(kind === 'wide' ? 0x21d4c4 : 0xff4f9a); c.material.emissiveIntensity = 0.6; c.userData.kind = kind; }
game({
  id: 'bricks', title: 'Brick Bash', sky: 0x0d1130,
  howto: 'Smash every brick. ◀ ▶ or drag to move the paddle. GO / Space / tap launches the ball. Bricks with a white gem drop capsules: teal = wide paddle, pink = extra ball. Chain hits without touching the paddle for bonus points.',
  padL: ['left', 'right'], padR: ['act'], tapIsAct: true,
  keys: '[A][D] / [←][→] move · [Shift] fast move · [Space] launch',
  init(G) {
    const { T, scene, camera } = G;
    G.onResize = () => { const d = G.aspect < 0.8 ? 30 / G.aspect * 0.75 : 27; camera.position.set(0, H / 2, d); camera.lookAt(0, H / 2, 0); }; G.onResize();
    const fr = 0x3a4680;
    for (const [w, h, x, y] of [[0.5, H + 1, -W / 2 - 0.25, H / 2], [0.5, H + 1, W / 2 + 0.25, H / 2], [W + 1, 0.5, 0, H + 0.25]]) { const m = G.vox(w, h, 1, fr, x, y, 0); m.material.emissive.set(0x3d7bff); m.material.emissiveIntensity = 0.25; }
    const back = G.vox(W, H, 0.2, 0x111633, 0, H / 2, -0.6); back.material.emissive.set(0x0b1024); back.material.emissiveIntensity = 0.5;
    const gl = []; for (let i = 0; i <= W; i += 2) gl.push(-W / 2 + i, 0, -0.45, -W / 2 + i, H, -0.45); for (let j = 0; j <= H; j += 2) gl.push(-W / 2, j, -0.45, W / 2, j, -0.45);
    const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(gl, 3)); scene.add(new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0x2a3566, transparent: true, opacity: 0.5 })));
    const sp = []; for (let i = 0; i < 260; i++) sp.push((Math.random() - 0.5) * 90, Math.random() * 60 - 15, -8 - Math.random() * 30);
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3)); stars = new T.Points(sg, new T.PointsMaterial({ color: 0xcfd6ff, size: 0.18 })); scene.add(stars);
    pad = M.paddle(0x21d4c4); pad.position.set(0, 1, 0); scene.add(pad); ball = M.ball(0xfff6c8, 0.3); scene.add(ball);
    ball.traverse(m => { if (m.material && m.material.emissive) { m.material.emissive.set(0xffe08a); m.material.emissiveIntensity = 0.6; } });
    trail = []; for (let i = 0; i < 8; i++) { const t = new T.Mesh(new T.SphereGeometry(0.22 - i * 0.02, 8, 6), new T.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.35 - i * 0.04, blending: T.AdditiveBlending, depthWrite: false })); scene.add(t); trail.push(t); }
    bricks = new T.Group(); scene.add(bricks); caps = new T.Group(); scene.add(caps); bv = new T.Vector2();
    G.onPress(k => { if (k === 'act' && stuck) { stuck = false; bv.set(3, 10 + level); G.fx.sfx('shoot'); } });
    const cv = G.renderer.domElement;
    cv.addEventListener('pointermove', e => { if (G.state !== 'play' || (e.pointerType !== 'mouse' && !e.buttons && e.pressure === 0)) return; const r = cv.getBoundingClientRect(); dragX = ((e.clientX - r.left) / r.width - 0.5) * (W + 4); });
  },
  idle(G, dt, t) { stars.rotation.z = Math.sin(t * 0.05) * 0.05; if (bricks) bricks.children.forEach(b => b.position.z = Math.sin(t * 2 + b.userData.ph) * 0.06); },
  start(G) { lives = 3; score = 0; level = 0; stuck = true; chain = 0; wideT = 0; G.clear(caps); layout(G); pad.position.x = 0; },
  update(G, dt, t) {
    stars.rotation.z = Math.sin(t * 0.05) * 0.05;
    for (const b of bricks.children) b.position.z = Math.sin(t * 2 + b.userData.ph) * 0.06;
    wideT = Math.max(0, wideT - dt); const tw = wideT > 0 ? 1.7 : 1; padBase += (tw - padBase) * Math.min(1, dt * 8);
    squash = Math.max(0, squash - dt * 4); pad.scale.set(padBase * (1 + squash * 0.25), 1 - squash * 0.4, 1);
    const hw = 1.6 * padBase;
    const mv = (G.held('right') ? 1 : 0) - (G.held('left') ? 1 : 0);
    if (mv) { pad.position.x += mv * (G.held('dash') ? 26 : 16) * dt; dragX = null; } else if (dragX != null) pad.position.x += (dragX - pad.position.x) * Math.min(1, dt * 18);
    pad.position.x = Math.max(-W / 2 + hw - 0.3, Math.min(W / 2 - hw + 0.3, pad.position.x));
    for (const c of [...caps.children]) { c.position.y -= 5 * dt; c.rotation.x += dt * 4;
      if (c.position.y < 1.6 && c.position.y > 0.4 && Math.abs(c.position.x - pad.position.x) < hw + 0.3) { caps.remove(c); G.fx.sfx('power'); G.fx.burst(c.position.x, 1.4, 0, c.userData.kind === 'wide' ? 0x21d4c4 : 0xff4f9a, 16);
        if (c.userData.kind === 'wide') { wideT = 10; G.fx.pop('WIDE!', c.position.x, 2, 0, '#21d4c4'); } else { lives++; G.fx.pop('+1 ♥', c.position.x, 2, 0, '#ff4f9a'); } }
      else if (c.position.y < -1) caps.remove(c); }
    if (stuck) { ball.position.set(pad.position.x, 1.6, 0); trail.forEach(m => m.position.copy(ball.position)); G.setScore(score, `${score} · ♥${lives}`); return; }
    for (let i = trail.length - 1; i > 0; i--) trail[i].position.lerp(trail[i - 1].position, 0.6); trail[0].position.copy(ball.position);
    const steps = 3;
    for (let s = 0; s < steps; s++) {
      ball.position.x += bv.x * dt / steps; ball.position.y += bv.y * dt / steps;
      if (ball.position.x < -W / 2 + 0.3) { ball.position.x = -W / 2 + 0.3; bv.x = Math.abs(bv.x); G.fx.sfx('tap'); }
      if (ball.position.x > W / 2 - 0.3) { ball.position.x = W / 2 - 0.3; bv.x = -Math.abs(bv.x); G.fx.sfx('tap'); }
      if (ball.position.y > H - 0.3) { ball.position.y = H - 0.3; bv.y = -Math.abs(bv.y); G.fx.sfx('tap'); }
      if (bv.y < 0 && Math.abs(ball.position.y - 1.4) < 0.3 && Math.abs(ball.position.x - pad.position.x) < hw) { const off = (ball.position.x - pad.position.x) / hw; const sp = bv.length() * 1.01; bv.set(off * sp * 0.8, Math.abs(sp * Math.cos(off * 0.9))); if (bv.y < 4) bv.y = 4; squash = 1; chain = 0; G.fx.sfx('jump'); }
      for (const b of bricks.children) { const dx = ball.position.x - b.position.x, dy = ball.position.y - b.position.y;
        if (Math.abs(dx) < 0.98 && Math.abs(dy) < 0.6) { if (Math.abs(dx) / 0.98 > Math.abs(dy) / 0.6) bv.x = Math.sign(dx) * Math.abs(bv.x); else bv.y = Math.sign(dy) * Math.abs(bv.y);
          b.userData.hp--;
          if (b.userData.hp <= 0) { bricks.remove(b); chain++; const pts = 10 + Math.max(0, chain - 1) * 5; score += pts;
            G.fx.burst(b.position.x, b.position.y, 0.3, b.material.color.getHex(), 12, { speed: 6 }); G.fx.sfx(chain > 2 ? 'combo' : 'hit'); G.fx.pop('+' + pts, b.position.x, b.position.y, 0.5);
            if (chain > 1) G.fx.combo(chain); if (b.userData.cap) dropCap(G, b.userData.cap, b.position.x, b.position.y); }
          else { b.material.color.multiplyScalar(0.6); G.fx.sfx('tap'); G.fx.shake(0.3); }
          break; } }
    }
    if (ball.position.y < -1) { lives--; stuck = true; chain = 0; G.fx.sfx('hurt'); G.fx.shake(1.2); G.fx.flash('#ff4f9a', 0.3); G.fx.buzz(80); if (lives <= 0) return G.over(score, 'Out of balls'); }
    if (!bricks.children.length) { level++; score += 100; stuck = true; G.fx.sfx('boom'); G.fx.toast('Level ' + (level + 1) + '!  +100'); G.fx.shake(0.8); layout(G); }
    G.setScore(score, `${score} · ♥${lives}`);
  },
});
