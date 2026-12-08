// Mossveil — the Drowned Warden: Chapter II boss. A huge moss-stone guardian clouded by murk rises from the pool.
// Three phases with clear tells (glowing ground rings, raised fists, a rising murk tide). Hit it by stomping on a fist
// while it is stuck in the floor (or flashing your lantern beside it). At zero health it kneels and the player chooses:
// FREE it (USE) or SHATTER it (lantern flash) — which, together with whether Pip was rescued, picks the chapter ending.
import { T, rbox, jitter } from './mossveil-gfx.js?v=1';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function makeBoss(C, o) {
  const { root, M, r, sig, tell, lob, poof, wave, emit, glowSprite, assemble, add, std, L } = C;
  const Y = o.floorY, A = o.arena, BASE = -2.2;
  const W = { st: 'sleep', hp: 6, max: 6, t: 0, atk: null, seq: 0, phase: 1, pause: 0, chosen: null, ending: null, canChoose: false, flinch: 0, bar: null, wisps: [] };
  // ---------- body ----------
  const g = new T.Group(); g.position.set(o.x, BASE - 8, o.z); g.rotation.y = Math.PI; root.add(g);
  const mossM = std(0x4c7a2a, { roughness: 0.95 }), eyeM = std(0x1a0c2a, { emissive: 0xa070ff, emissiveIntensity: 2.6 }), heartM = std(0x2a1840, { emissive: 0x8a4cff, emissiveIntensity: 2.2, roughness: 0.15, metalness: 0.2 }), vineM = std(0x2f4a22, { roughness: 0.9 });
  const S1 = [], S2 = [], S3 = [], S4 = [];
  add(S1, rbox(4.8, 2.6, 3.4, 0.4), 0, 2.2, 0); add(S1, rbox(6.4, 4.8, 3.9, 0.55), 0, 6.0, 0); add(S1, rbox(5.2, 1.2, 3.4, 0.3), 0, 8.6, 0);
  for (const s of [-1, 1]) { add(S1, jitter(new T.SphereGeometry(1.55, 16, 12), 0.18, 4 + s), s * 3.7, 7.7, 0); add(S1, rbox(1.5, 3.0, 1.5, 0.3), s * 4.2, 5.4, 0.2, 0.15, 0, s * 0.18); add(S2, rbox(1.2, 0.5, 1.6, 0.15), s * 4.25, 3.9, 0.35, 0, 0, s * 0.18); }
  add(S2, rbox(4.2, 3.2, 0.6, 0.2), 0, 6.2, 1.85); add(S2, rbox(2.6, 0.4, 0.5, 0.1), 0, 4.0, 1.8);
  for (let i = 0; i < 22; i++) { const s = i % 2 ? 1 : -1, a = r(); add(S3, jitter(new T.SphereGeometry(0.35 + r() * 0.45, 9, 7), 0.08, i), s * (2.6 + a * 2.2), 8.4 + r() * 0.9, (r() - 0.5) * 2.6, 0, 0, 0, 1, 0.6, 1); }
  for (let i = 0; i < 10; i++) add(S4, new T.CylinderGeometry(0.07, 0.05, 2.5 + r() * 2, 5), (r() - 0.5) * 6, 5 + r() * 2, 1.95 + r() * 0.1, 0, 0, (r() - 0.5) * 0.5);
  const body = assemble([[M.stone, S1], [M.stoneDark, S2], [mossM, S3], [vineM, S4]]); g.add(body);
  const head = new T.Group(); head.position.set(0, 9.3, 0.2); g.add(head);
  const H1 = [], H2 = [], H3 = [];
  add(H1, rbox(3.0, 2.4, 2.7, 0.45), 0, 1.0, 0); add(H1, rbox(3.3, 0.55, 0.9, 0.15), 0, 1.75, 1.15); add(H1, rbox(2.2, 0.7, 1.2, 0.2), 0, -0.05, 0.9);
  for (let i = 0; i < 9; i++) add(H3, jitter(new T.SphereGeometry(0.3 + r() * 0.3, 8, 6), 0.06, i + 30), (r() - 0.5) * 2.8, 2.25 + r() * 0.2, (r() - 0.5) * 2.2, 0, 0, 0, 1, 0.55, 1);
  for (const s of [-1, 1]) add(H2, new T.SphereGeometry(0.3, 14, 10), s * 0.72, 1.2, 1.38, 0, 0, 0, 1.2, 0.8, 0.5);
  head.add(assemble([[M.stone, H1], [eyeM, H2], [mossM, H3]]));
  const heart = new T.Mesh(new T.OctahedronGeometry(0.78, 0), heartM); heart.position.set(0, 6.4, 2.35); g.add(heart);
  const heartGlow = glowSprite(0x9a6cff, 3.4, 0.7); heart.add(heartGlow);
  const aura = glowSprite(0x6a3cd0, 16, 0.32); aura.position.set(0, 6, -1); g.add(aura);
  // ---------- fists ----------
  const crackM = std(0x2a1a08, { emissive: 0xffb84a, emissiveIntensity: 0, roughness: 0.4 });
  const fists = [-1, 1].map((s, i) => {
    const F1 = [], F2 = [], F3 = [];
    add(F1, rbox(2.1, 1.6, 2.1, 0.35), 0, 0, 0); for (let k = 0; k < 4; k++) add(F2, rbox(0.44, 0.46, 0.55, 0.12), -0.72 + k * 0.48, 0.45, -1.02);
    add(F2, rbox(0.6, 0.7, 1.0, 0.15), s * 1.15, 0.05, -0.3);
    for (let k = 0; k < 7; k++) add(F3, new T.SphereGeometry(0.16 + r() * 0.08, 8, 6), (r() - 0.5) * 1.6, 0.81, (r() - 0.5) * 1.6, 0, 0, 0, 1, 0.3, 1);
    for (let k = 0; k < 6; k++) add(F1, jitter(new T.SphereGeometry(0.22, 7, 5), 0.05, k), (r() - 0.5) * 1.8, 0.8, (r() - 0.5) * 1.8, 0, 0, 0, 1, 0.5, 1);
    const fg = assemble([[M.stone, F1], [M.stoneDark, F2], [crackM, F3]]); root.add(fg);
    const rest = [o.x + s * 7, Y + 4.4, o.z - 7];
    const F = { g: fg, s, i, rest, x: rest[0], y: BASE - 6, z: rest[2], tx: rest[0], ty: rest[1], tz: rest[2], st: 'rest', t: 0 };
    F.box = L.addBox(0, 0, 0, 0, 0, 0, { kind: 'foe' }); F.box.solid = false; fg.position.set(F.x, F.y, F.z); return F;
  });
  // murk tide (phase 3): a low wall sweeping toward the door
  const tide = new T.Mesh(rbox(A[1] - A[0] + 4, 0.7, 0.9, 0.3), std(0x2a1840, { emissive: 0x7a4cff, emissiveIntensity: 1.4, transparent: true, opacity: 0.85, roughness: 0.2 })); tide.visible = false; root.add(tide);
  const tideGlow = glowSprite(0xa070ff, 6, 0.6); tide.add(tideGlow); tideGlow.scale.set(30, 2.5, 1);
  const heartPos = () => ({ x: o.x, y: g.position.y + 6.4, z: o.z - 2.35 });
  const clampA = (x, z) => [clamp(x, A[0], A[1]), clamp(z, A[2], A[3])];
  const tA = () => W.phase === 1 ? 1.75 : W.phase === 2 ? 1.55 : 1.4, tS = () => W.phase === 1 ? 4.2 : W.phase === 2 ? 3.8 : 3.4;
  const SEQ = { 1: ['slam0', 'slam1', 'rest'], 2: ['slam0', 'orbs', 'slam1', 'orbs'], 3: ['tide', 'slam0', 'orbs', 'slam1', 'slam0'] };
  function startAtk(P) {
    const list = SEQ[W.phase], k = list[W.seq++ % list.length];
    if (k === 'rest') { W.atk = { kind: 'rest', t: 0, d: 1.4 }; return; }
    if (k === 'orbs') { W.atk = { kind: 'orbs', t: 0, n: W.phase === 3 ? 3 : 2, shot: 0 }; return; }
    if (k === 'tide') { W.atk = { kind: 'tide', t: 0, z: A[3] + 1.5 }; tide.visible = true; tide.position.set(o.x, Y - 0.5, A[3] + 1.5); emit('say', 'The murk is rising — jump over the wave!'); return; }
    const f = fists[k === 'slam0' ? 0 : 1]; const [tx, tz] = clampA(P.p.x, P.p.z);
    W.atk = { kind: 'slam', f, t: 0, tA: tA(), tx, tz, ring: tell(tx, Y, tz, 2.3, tA() + 0.16, 0xff7a4a) }; f.st = 'aim';
  }
  function endAtk() { if (W.atk && W.atk.f) { const f = W.atk.f; f.st = 'rise'; f.t = 0; f.box.solid = false; crackM.emissiveIntensity = 0; } if (W.atk && W.atk.kind === 'tide') tide.visible = false; W.atk = null; W.pause = W.phase === 3 ? 1.1 : 1.4; }
  function hit(f) {
    W.hp--; W.flinch = 0.7; poof(f.x, Y + 1, f.z, 0xffd080, 26, 4); emit('bosshit', W.hp); f.st = 'recoil'; f.t = 0; f.box.solid = false; crackM.emissiveIntensity = 0; W.atk = null; W.pause = 1.1;
    if (W.hp <= 0) { kneel(); return; }
    if (W.hp === 4 || W.hp === 2) { W.phase = W.hp === 4 ? 2 : 3; W.seq = 0; W.pause = 2.2; W.roar = 1.6; emit('bossphase', W.phase);
      for (const s of [1]) W.wisps.push(C.spawnWisp(o.x + s * 9, Y + 2.2, A[2] + 6, { boss: true })); }
  }
  function kneel() {
    W.st = 'kneel'; W.t = 0; W.bar = null; W.atk = null; tide.visible = false; crackM.emissiveIntensity = 0;
    for (const w of W.wisps) if (!w.dead) { w.dead = true; w.g.visible = false; poof(w.x, w.y, w.z, 0xffe6a0, 14); }
    fists.forEach(f => { f.st = 'down'; f.box.solid = false; }); emit('kneel');
  }
  function choose(k, P) {
    if (!W.canChoose || W.chosen) return; W.chosen = k; W.t = 0; sig.bossDone = true;
    if (k === 'free') { const pip = C.getPip && C.getPip(); W.ending = pip && pip.free ? 'dawn' : 'keeper'; heartM.emissive.setHex(0x5fffd0); eyeM.emissive.setHex(0x9fffe0); aura.material.color.setHex(0x8affd8); poof(o.x, Y + 4, o.z - 3, 0x9fffe0, 40, 5);
      if (W.ending === 'dawn') pip.home = [o.x, g.position.y + 11.9, o.z - 0.6]; }
    else { W.ending = 'stones'; poof(o.x, Y + 4, o.z - 3, 0xc8c0b0, 50, 6); W.parts = [body, head, heart, ...fists.map(f => f.g)].map(m => ({ m, v: new T.Vector3((r() - 0.5) * 3, 2 + r() * 2, (r() - 0.5) * 3), w: (r() - 0.5) * 2 })); }
    emit('ending', W.ending);
  }
  const fistAt = (f, dt, k) => { f.x += (f.tx - f.x) * Math.min(1, dt * k); f.y += (f.ty - f.y) * Math.min(1, dt * k); f.z += (f.tz - f.z) * Math.min(1, dt * k); };
  return {
    get bar() { return W.bar; }, get ending() { return W.ending; }, W, fists,
    choose,
    near(P) { if (W.canChoose && !W.chosen && P.p.z > A[2] + 5 && Math.abs(P.p.x - o.x) < 11 && P.p.y > Y - 1) return { kind: 'x', prompt: 'Free the Warden', use: () => choose('free', P) }; return null; },
    flash(P) {
      if (W.canChoose && !W.chosen && P.p.z > A[2] + 2 && P.p.y > Y - 1) { choose('shatter', P); return; }
      if (W.atk && W.atk.kind === 'slam' && W.atk.f.st === 'stuck' && Math.hypot(P.p.x - W.atk.f.x, P.p.z - W.atk.f.z) < 4.6) hit(W.atk.f);
    },
    update(dt, P, ev) {
      const p = P.p, alive = P.dead <= 0; W.t += dt;
      // wake when the hero steps into the arena
      if (W.st === 'sleep') { if (sig.sW && sig.sE && p.z > o.trigger && p.y > Y - 1 && alive) { W.st = 'rise'; W.t = 0; ev('bosswake');
          P.cine = { t: 0, dur: 4.6, pc: new T.CatmullRomCurve3([[o.x - 9, Y + 3, A[2] + 1], [o.x - 4, Y + 4.5, A[2] + 4], [o.x + 4, Y + 5, A[2] + 3], [p.x + 3, p.y + 3.4, p.z - 6]].map(a => new T.Vector3(...a))), lc: new T.CatmullRomCurve3([[o.x, Y + 4, o.z], [o.x, Y + 6, o.z], [o.x, Y + 7, o.z], [p.x, p.y + 1.5, p.z]].map(a => new T.Vector3(...a))) }; }
        return; }
      // body + fists rising out of the pool
      if (W.st === 'rise') { const k = Math.min(1, W.t / 3.6), e = 1 - (1 - k) * (1 - k); g.position.y = BASE - 8 + 8 * e; g.position.x = o.x + (k < 1 ? Math.sin(W.t * 40) * 0.05 : 0); if ((W.t * 5 | 0) !== W._sp) { W._sp = W.t * 5 | 0; poof(o.x + (r() - 0.5) * 8, 0.3, o.z - 3 + (r() - 0.5) * 4, 0xbfe8ff, 6, 3); }
        for (const f of fists) { f.tx = f.rest[0]; f.ty = f.rest[1]; f.tz = f.rest[2]; fistAt(f, dt, 1.6); }
        if (k >= 1) { W.st = 'fight'; W.t = 0; W.pause = 1.2; ev('bossready'); } }
      if (W.st === 'fight') {
        W.bar = { name: 'The Drowned Warden', hp: W.hp, max: W.max };
        if (W.roar > 0) { W.roar -= dt; g.position.x = o.x + Math.sin(W.t * 50) * 0.07; } else g.position.x = o.x;
        if (!alive && W.atk) endAtk();
        if (!W.atk) { W.pause -= dt; if (W.pause <= 0 && alive && !P.cine && !(W.roar > 0)) startAtk(P); }
        const a = W.atk;
        if (a && a.kind === 'rest') { a.t += dt; if (a.t > a.d) endAtk(); }
        else if (a && a.kind === 'orbs') { a.t += dt; while (a.shot < a.n && a.t > 0.3 + a.shot * 0.28) { const rr = a.shot === 0 ? 0 : 1.8 + r() * 2.4, an = r() * 6.28; const [tx, tz] = clampA(p.x + Math.cos(an) * rr + P.v.x * 0.3, p.z + Math.sin(an) * rr + P.v.z * 0.3); lob('murk', heartPos(), { x: tx, y: Y, z: tz }, 1.25, 1.25, 4.5); a.shot++; ev('spit'); }
          heartM.emissiveIntensity = 2.2 + Math.sin(W.t * 20) * 1.2; if (a.t > 0.3 + a.n * 0.28 + 1.4) { heartM.emissiveIntensity = 2.2; endAtk(); } }
        else if (a && a.kind === 'tide') { a.t += dt; if (a.t < 1.1) tide.position.y = Y - 0.5 + Math.min(1, a.t / 1.1) * 0.85; else { a.z -= dt * 4.6; tide.position.z = a.z; if (alive && !a.hit && Math.abs(p.z - a.z) < 0.6 && p.y < Y + 0.72 && Math.abs(p.x - o.x) < (A[1] - A[0]) / 2 + 2) { a.hit = true; P.damage(1, p.x, a.z + 1); } if (a.z < A[2] - 1.5) endAtk(); } }
        else if (a && a.kind === 'slam') { const f = a.f; a.t += dt;
          if (f.st === 'aim') { if (a.t < a.tA * 0.55) { [a.tx, a.tz] = clampA(p.x, p.z); a.ring.m.position.set(a.tx, Y + 0.07, a.tz); a.ring.f.position.set(a.tx, Y + 0.06, a.tz); }
            f.tx = a.tx; f.ty = Y + 4.6; f.tz = a.tz; fistAt(f, dt, 7); if (a.t >= a.tA) { f.st = 'drop'; f.t = 0; } }
          else if (f.st === 'drop') { f.t += dt; const k = Math.min(1, f.t / 0.16); f.x = a.tx; f.z = a.tz; f.y = Y + 4.6 - (4.6 - 0.2) * k * k;
            if (k >= 1) { f.st = 'stuck'; f.t = 0; ev('slam'); wave(a.tx, Y, a.tz, 6, 1.25); poof(a.tx, Y + 0.3, a.tz, 0xcfc4a8, 16, 4);
              if (alive && Math.hypot(p.x - a.tx, p.z - a.tz) < 1.6 && p.y < Y + 1.8) P.damage(1, a.tx, a.tz + 0.01);
              const b = f.box; b.x0 = f.x - 1.05; b.x1 = f.x + 1.05; b.z0 = f.z - 1.05; b.z1 = f.z + 1.05; b.y0 = Y - 0.6; b.y1 = Y + 1.0; b.solid = true;
              if (!W.toldStomp) { W.toldStomp = 1; emit('say', 'Its fist is stuck! Jump on top of it — or flash your lantern right next to it!'); } } }
          else if (f.st === 'stuck') { f.t += dt; crackM.emissiveIntensity = 1.6 + Math.sin(f.t * 10) * 0.8;
            if (alive && P.grounded && P.ground === f.box) { P.v.y = 10; P.grounded = false; P.ground = null; hit(f); }
            else if (f.t > tS()) endAtk(); } }
        // flinch / breathing / head tracks the hero
        if (W.flinch > 0) { W.flinch -= dt; g.rotation.x = -Math.sin(W.flinch * 9) * 0.06; heartM.emissiveIntensity = 4; } else g.rotation.x = 0;
      }
      if (W.st === 'kneel') { const k = Math.min(1, W.t / 1.8); if (!W.chosen) { g.position.y = BASE - k * 1.8; g.rotation.x = k * 0.22; aura.material.opacity = 0.32 * (1 - k); heartM.emissiveIntensity = 1 + Math.sin(W.t * 6) * 0.6; eyeM.emissiveIntensity = 2.6 - k * 1.8; }
        if (W.t > 2.0 && !W.canChoose && !W.chosen) { W.canChoose = true; emit('choice'); }
        for (const f of fists) { f.tx = o.x + f.s * 5.5; f.ty = Y - 0.1; f.tz = A[3] + 1; fistAt(f, dt, 2); }
        if (W.chosen === 'free') { const e = Math.min(1, W.t / 3); g.position.y = BASE - 1.8 + e * 1.8; g.rotation.x = 0.22 + e * 0.12; aura.material.opacity = 0.25 * e; eyeM.emissiveIntensity = 2.4; heartM.emissiveIntensity = 2.6 + Math.sin(W.t * 2) * 0.4; }
        if (W.chosen === 'shatter' && W.parts) { for (const q of W.parts) { q.v.y -= 9 * dt; q.m.position.addScaledVector(q.v, dt); q.m.rotation.z += q.w * dt; const s = Math.max(0.01, q.m.scale.x - dt * 0.35); q.m.scale.setScalar(s); if (s <= 0.02) q.m.visible = false; } aura.material.opacity = 0; }
      }
      // idle breathing, head look, fists hover
      if (W.st === 'fight' || W.st === 'rise') {
        body.scale.y = 1 + Math.sin(W.t * 1.6) * 0.012; const hy = Math.atan2(p.x - o.x, -(p.z - o.z)); head.rotation.y += (clamp(-hy, -0.6, 0.6) - head.rotation.y) * Math.min(1, dt * 2); heart.rotation.y += dt * 1.2; aura.material.opacity = 0.28 + Math.sin(W.t * 2) * 0.05;
        for (const f of fists) if (f.st === 'rest' || f.st === 'rise' || f.st === 'recoil') { f.tx = f.rest[0]; f.ty = f.rest[1] + Math.sin(W.t * 1.7 + f.i * 2) * 0.35; f.tz = f.rest[2]; fistAt(f, dt, f.st === 'recoil' ? 5 : 3); if (f.st !== 'rest' && Math.abs(f.y - f.ty) < 0.4) f.st = 'rest'; }
      }
      for (const f of fists) { if (W.chosen === 'shatter') continue; f.g.position.set(f.x, f.y, f.z); f.g.rotation.set(f.st === 'stuck' || f.st === 'drop' ? 0 : Math.sin(W.t + f.i) * 0.1, Math.PI + f.s * 0.15, f.st === 'recoil' ? Math.sin(W.t * 30) * 0.2 : 0); }
    },
    dbg() { return { st: W.st, hp: W.hp, phase: W.phase, atk: W.atk && W.atk.kind, fst: fists.map(f => f.st), can: W.canChoose, chosen: W.chosen, ending: W.ending, y: +g.position.y.toFixed(2) }; },
    _hit() { const f = fists[0]; f.x = 0; hit(f); },
  };
}
