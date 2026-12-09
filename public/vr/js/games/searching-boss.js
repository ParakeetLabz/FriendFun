// Searching — bosses. Each boss: { update(dt,t,P), zapHit(pos) → hit|null, aimAt() → Vector3|null, hp, max, name, phase, down, dispose() }.
// Kid-friendly: bosses are machines; when beaten they power down with sparks and a sleepy "zzz".
import { T, glowTex, mats, rbox } from './searching-gfx.js?v=1';

const em = (c, e, i = 1.8) => new T.MeshStandardMaterial({ color: c, emissive: e, emissiveIntensity: i, roughness: 0.35 });
const sm = (c, r = 0.5, m = 0.5) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
const glow = (c, s, op = 0.6) => { const g = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: c, transparent: true, opacity: op, depthWrite: false, blending: T.AdditiveBlending })); g.scale.setScalar(s); return g; };
const mesh = (g, m, p, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };

// ring shockwave helper (jump over it)
function makeWaves(root) {
  const W = []; const m = new T.MeshBasicMaterial({ color: 0xffb060, transparent: true, opacity: 0.8, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending });
  return {
    spawn(x, y, z, speed = 9, max = 18) { const g = new T.Mesh(new T.TorusGeometry(1, 0.16, 6, 48), m.clone()); g.rotation.x = Math.PI / 2; g.position.set(x, y + 0.25, z); root.add(g); W.push({ g, r: 1, x, y, z, speed, max, hit: false }); },
    update(dt, P) { for (let i = W.length - 1; i >= 0; i--) { const w = W[i]; w.r += w.speed * dt; w.g.scale.setScalar(w.r); w.g.material.opacity = 0.8 * (1 - w.r / w.max);
        const d = Math.hypot(P.p.x - w.x, P.p.z - w.z); if (!w.hit && Math.abs(d - w.r) < 0.6 && P.p.y - w.y < 0.7) { w.hit = true; P.hurt('wave', new T.Vector3(P.p.x - w.x, 0, P.p.z - w.z)); }
        if (w.r >= w.max) { root.remove(w.g); W.splice(i, 1); } } },
    clear() { for (const w of W) root.remove(w.g); W.length = 0; },
  };
}

// ---------------- Dune Warden (World 3): a huge sandstone guardian machine. Slams → shockwave rings (jump them) → core opens → zap it.
// Phase 2 at half health: it raises a shield fed by two generators on high ledges (reach them with rifts, zap them).
export function makeWarden(G, P, o, ev) {
  const root = new T.Group(); root.position.set(o.x, o.y, o.z); G.scene.add(root); const M = mats();
  const L0 = o.look || {}; const stone = sm(L0.stone ?? 0xc4895a, 0.85, L0.metal ?? 0.05), dark = sm(L0.dark ?? 0x6a4a30, 0.7, 0.2), brass = M.brass, eyeM = em(0xfff0c0, L0.eye ?? 0xff7a1a, 2.4), coreM = em(0xffe0a0, L0.core ?? 0xff9a2a, 0.4);
  const body = new T.Group(); root.add(body);
  const torso = mesh(rbox(4.2, 3.6, 3, 0.4, 2), stone, body, 0, 5.2, 0); mesh(rbox(4.6, 0.5, 3.4, 0.15, 2), brass, body, 0, 7.1, 0); mesh(rbox(3, 1.2, 2.6, 0.3, 2), dark, body, 0, 3.0, 0);
  const head = new T.Group(); head.position.set(0, 7.9, 0.2); body.add(head); mesh(rbox(2.2, 1.6, 2, 0.35, 2), stone, head); const eye = mesh(new T.BoxGeometry(1.5, 0.28, 0.1), eyeM, head, 0, 0.05, 1.02); eye.castShadow = false;
  for (const s of [-1, 1]) { const h = mesh(new T.ConeGeometry(0.3, 1, 6), brass, head, s * 0.9, 1.1, 0); h.rotation.z = -s * 0.4; }
  const core = mesh(new T.IcosahedronGeometry(0.7, 1), coreM, body, 0, 5.2, 1.4); core.castShadow = false;
  const hatch = []; for (const s of [-1, 1]) { const h = mesh(rbox(0.9, 1.8, 0.3, 0.1, 1), dark, body, s * 0.5, 5.2, 1.55); hatch.push(h); }
  const arms = []; for (const s of [-1, 1]) { const a = new T.Group(); a.position.set(s * 2.7, 6.4, 0); body.add(a); mesh(rbox(1.3, 3.6, 1.3, 0.3, 2), stone, a, 0, -1.6, 0); const f = mesh(rbox(1.8, 1.4, 1.8, 0.35, 2), dark, a, 0, -3.8, 0); arms.push({ a, f, s }); }
  const legs = []; for (const s of [-1, 1]) legs.push(mesh(rbox(1.5, 3.4, 1.6, 0.3, 2), dark, body, s * 1.2, 1.7, 0));
  const shield = new T.Mesh(new T.SphereGeometry(5.6, 32, 20), new T.MeshBasicMaterial({ color: 0xffb060, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide })); shield.position.y = 4.6; root.add(shield);
  const coreGlow = glow(0xffa040, 3, 0); coreGlow.position.set(0, 5.2, 1.7); body.add(coreGlow);
  const waves = makeWaves(G.scene);
  const orbM = new T.MeshBasicMaterial({ color: 0xffd0a0 }), orbG = new T.SphereGeometry(0.3, 10, 8), orbs = [];
  const B = { name: o.name || 'Dune Warden', hp: o.hp || 6, max: o.hp || 6, phase: 1, down: false, st: 'intro', t: 0, open: 0, shield: 0, gens: o.gens || [], root, yaw: 0 };
  const p0 = new T.Vector3(o.x, o.y, o.z);
  B.aimAt = () => (B.open > 0 && !B.down) ? core.getWorldPosition(new T.Vector3()) : null;
  B.zapHit = (pos) => { if (B.down) return null; const c = core.getWorldPosition(new T.Vector3()); const near = pos.distanceTo(c) < 1.9;
    if (B.shield > 0.5 && pos.distanceTo(root.position.clone().setY(o.y + 4.6)) < 5.8) { ev('bossBlock', B); return { block: true }; }
    if (near && B.open > 0) { B.hp--; B.open = Math.max(B.open, 0.6); ev('bossHit', B); if (B.hp === Math.floor(B.max / 2) && B.phase === 1) { B.phase = 2; B.st = 'shieldUp'; B.t = 0; B.open = 0; ev('bossPhase', B); } if (B.hp <= 0) { B.down = true; B.st = 'down'; B.t = 0; waves.clear(); ev('bossDown', B); } return B; }
    const tc = root.position.clone().setY(o.y + 4.5); if (pos.distanceTo(tc) < 2.1) { ev('bossBonk', B); return { block: true }; } return null; };
  B.update = (dt, t, P) => {
    B.t += dt; const pp = P.p; waves.update(dt, P);
    const dx = pp.x - root.position.x, dz = pp.z - root.position.z; const want = Math.atan2(dx, dz); let d = want - B.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    if (!B.down && B.st !== 'slam') B.yaw += d * Math.min(1, dt * (B.phase === 2 ? 1.6 : 1.1)); root.rotation.y = B.yaw;
    // the warden is a solid pillar for the hero
    const dist = Math.hypot(dx, dz); if (dist < 2.6 && pp.y < o.y + 7) { pp.x = root.position.x + dx / Math.max(dist, 0.01) * 2.6; pp.z = root.position.z + dz / Math.max(dist, 0.01) * 2.6; }
    const genAlive = B.gens.filter(g => !g.down).length;
    B.shield += (((B.st === 'shield' || B.st === 'shieldUp') && genAlive ? 1 : 0) - B.shield) * Math.min(1, dt * 3); shield.material.opacity = B.shield * (0.18 + Math.sin(t * 5) * 0.05);
    B.open = Math.max(0, B.open - dt); const ok = B.open > 0 ? 1 : 0; for (const [i, h] of hatch.entries()) h.position.x += (((i ? 1 : -1) * (0.5 + ok * 0.75)) - h.position.x) * Math.min(1, dt * 8);
    coreM.emissiveIntensity = 0.4 + ok * (2.6 + Math.sin(t * 16)); coreGlow.material.opacity = ok * 0.7; core.rotation.y += dt * 2;
    for (let i = orbs.length - 1; i >= 0; i--) { const q = orbs[i]; q.m.position.addScaledVector(q.v, dt); q.life -= dt; const hp = q.m.position; if (Math.hypot(hp.x - pp.x, hp.z - pp.z) < 0.7 && hp.y > pp.y - 0.1 && hp.y < pp.y + 1.9) { P.hurt('orb', q.v); q.life = 0; } if (q.life <= 0) { G.scene.remove(q.m); orbs.splice(i, 1); } }
    const L = arms[0].a, R = arms[1].a;
    if (B.st === 'down') { body.rotation.x = Math.min(0.5, B.t * 0.4); eyeM.emissiveIntensity = Math.max(0.05, 2.4 - B.t * 2); body.position.y = -Math.min(1.2, B.t * 0.8); B.shield = 0; return; }
    eyeM.emissiveIntensity = 2.4;
    if (B.st === 'intro') { body.position.y = Math.min(0, -3 + B.t * 1.5); if (B.t > 2.2) { B.st = 'walk'; B.t = 0; } return; }
    if (B.st === 'shieldUp') { L.rotation.x = R.rotation.x = -2.6; if (B.t > 1.5) { B.st = 'shield'; B.t = 0; } return; }
    if (B.st === 'shield') { // fires orbs while the shield holds; when both generators are down it staggers
      L.rotation.x = R.rotation.x = -0.4 + Math.sin(t * 2) * 0.2; if (B.t > 2.2) { B.t = 0; shoot(P, 3); }
      if (!genAlive) { B.st = 'stagger'; B.t = 0; B.open = 5; ev('bossStagger', B); } return; }
    if (B.st === 'stagger') { body.rotation.z = Math.sin(t * 8) * 0.05; if (B.t > 5) { body.rotation.z = 0; B.st = 'walk'; B.t = 0; } return; }
    if (B.st === 'walk') { // stomp toward the hero a little, shoot sometimes
      const sp = dist > 10 ? 1.6 : 0; if (sp) { root.position.x += dx / dist * sp * dt; root.position.z += dz / dist * sp * dt; } const lim = o.arena || 14; const ox = root.position.x - p0.x, oz = root.position.z - p0.z, od = Math.hypot(ox, oz); if (od > lim) { root.position.x = p0.x + ox / od * lim; root.position.z = p0.z + oz / od * lim; }
      for (const [i, l] of legs.entries()) l.position.z = Math.sin(t * 3 + i * Math.PI) * 0.3 * (sp ? 1 : 0.2); L.rotation.x = Math.sin(t * 3) * 0.2; R.rotation.x = -Math.sin(t * 3) * 0.2;
      if (B.t > (B.phase === 2 ? 2.4 : 3.2)) { B.t = 0; if (Math.random() < 0.35 && dist > 8) shoot(P, B.phase === 2 ? 3 : 2); else { B.st = 'raise'; ev('bossWind', B); } } return; }
    if (B.st === 'raise') { L.rotation.x = R.rotation.x = -2.8 * Math.min(1, B.t / 0.9); if (B.t > 1.0) { B.st = 'slam'; B.t = 0; } return; }
    if (B.st === 'slam') { L.rotation.x = R.rotation.x = -2.8 + Math.min(1, B.t / 0.18) * 3.2; if (B.t > 0.18 && !B.slammed) { B.slammed = true; ev('bossSlam', B); const f = new T.Vector3(Math.sin(B.yaw), 0, Math.cos(B.yaw)); waves.spawn(root.position.x + f.x * 2, o.y, root.position.z + f.z * 2, B.phase === 2 ? 10 : 8, 20); if (B.phase === 2) setTimeout(() => !B.down && waves.spawn(root.position.x, o.y, root.position.z, 9, 20), 700); }
      if (B.t > 0.6) { B.slammed = false; B.st = 'tired'; B.t = 0; B.open = B.phase === 2 ? 3 : 3.6; ev('bossOpen', B); } return; }
    if (B.st === 'tired') { L.rotation.x = R.rotation.x = 0.4; head.rotation.x = 0.35; if (B.open <= 0 || B.t > 3.6) { head.rotation.x = 0; B.st = 'walk'; B.t = 0; } return; }
  };
  function shoot(P, n) { for (let i = 0; i < n; i++) { const m = new T.Mesh(orbG, orbM); m.add(glow(0xff9a40, 1.6, 0.8)); const s = head.getWorldPosition(new T.Vector3()); m.position.copy(s); G.scene.add(m); const tg = P.p.clone(); tg.y += 1; const v = tg.sub(s).normalize(); const a = (i - (n - 1) / 2) * 0.22; v.applyAxisAngle(new T.Vector3(0, 1, 0), a).multiplyScalar(8); orbs.push({ m, v, life: 4 }); } ev('shoot', B); }
  B.dispose = () => { waves.clear(); for (const q of orbs) G.scene.remove(q.m); G.scene.remove(root); };
  return B;
}

// ---------------- Prime's Herald (World 5) and Vale Prime (World 6) reuse the Warden's rhythm with different looks; added with those worlds.
// Vale Prime's battle-frame: a tall violet mech suit (Prime rides inside, safe in a glass cockpit). Same readable rhythm, faster.
export function makeFrame(G, P, o, ev) {
  const B = makeWarden(G, P, { ...o, name: o.name || 'Vale Prime', hp: o.hp || 7, look: { stone: 0x5a3a8a, dark: 0x241838, eye: 0xb06aff, core: 0xc080ff, metal: 0.6, ...(o.look || {}) } }, ev);
  if (o.pilot) { const pr = o.pilot(); pr.root.scale.setScalar(0.55); pr.root.position.set(0, 8.1, 0.9); B.root.children[0].add(pr.root); B.pilot = pr; }
  return B;
}
export const BOSSES = { warden: makeWarden, herald: (G, P, o, ev) => makeWarden(G, P, { ...o, name: o.name || "Prime's Herald", hp: o.hp || 6, look: { stone: 0x3a4a6a, dark: 0x1a2030, eye: 0x3affd0, core: 0x60ffe0, metal: 0.5 } }, ev), prime: makeFrame };
