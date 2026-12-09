// Mossveil — the four chapters: terrain, ruins, puzzles, glyphs, story cards, light + atmosphere, intro pans.
import { fbm, vnoise } from './mossveil-gfx.js?v=1';

const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function segD(x, z, pts) { let best = 1e9; for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1]; const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz; let t = L ? ((x - ax) * dx + (z - az) * dz) / L : 0; t = Math.max(0, Math.min(1, t)); const ex = ax + dx * t - x, ez = az + dz * t - z; const d = ex * ex + ez * ez; if (d < best) best = d; } return Math.sqrt(best); }
// terrain builder: base noise, bowl rim, circular + rectangular flats, carved rivers/lakes, dirt paths
export function terra(S) {
  const height = (x, z) => {
    let h = (S.base || 0) + (fbm(x * (S.freq || 0.02), z * (S.freq || 0.02), 4, 0, S.seed || 1) - 0.5) * 2 * (S.amp ?? 2.5);
    const d = Math.hypot(x - (S.cx || 0), z - (S.cz || 0)); if (d > (S.rim || 72)) h += Math.pow(d - (S.rim || 72), 1.6) * 0.35;
    for (const r of S.rects || []) { const [x0, z0, x1, z1, hh, soft] = r; const dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1); const dd = Math.hypot(dx, dz); const t = 1 - ss(0, soft, dd); h = h + (hh + (r[6] ? (fbm(x * 0.15, z * 0.15, 2, 0, 9) - 0.5) * r[6] : 0) - h) * t; }
    for (const f of S.flats || []) { const [fx, fz, rr, hh, soft] = f; const dd = Math.hypot(x - fx, z - fz); const t = 1 - ss(rr, rr + soft, dd); h = h + (hh - h) * t; }
    for (const rv of S.rivers || []) { const dd = segD(x, z, rv.pts); if (dd < rv.w + rv.bank) { const t = 1 - ss(rv.w * 0.5, rv.w + rv.bank, dd); h = h + (Math.min(h, rv.bed) - h) * t; } }
    for (const lk of S.lakes || []) { const dd = Math.hypot(x - lk[0], z - lk[1]); if (dd < lk[2] + lk[4]) { const t = 1 - ss(lk[2] * 0.7, lk[2] + lk[4], dd); h = h + (Math.min(h, lk[3]) - h) * t; } }
    return h;
  };
  const pathMask = (x, z) => { let m = 0; for (const p of S.paths || []) m = Math.max(m, 1 - ss(p.w * 0.35, p.w, segD(x, z, p.pts))); return m * (0.7 + vnoise(x * 0.4, z * 0.4, 0, 5) * 0.3); };
  const wetMask = (x, z) => { let m = 0; for (const rv of S.rivers || []) m = Math.max(m, 1 - ss(rv.w, rv.w + 1.6, segD(x, z, rv.pts))); for (const lk of S.lakes || []) m = Math.max(m, 1 - ss(lk[2], lk[2] + 1.5, Math.hypot(x - lk[0], z - lk[1]))); return m; };
  const clearAt = (x, z, cl) => { for (const p of S.paths || []) if (segD(x, z, p.pts) < p.w + cl) return true; for (const rv of S.rivers || []) if (segD(x, z, rv.pts) < rv.w + cl + 0.5) return true; for (const lk of S.lakes || []) if (Math.hypot(x - lk[0], z - lk[1]) < lk[2] + cl) return true; for (const c of S.clear || []) if (Math.hypot(x - c[0], z - c[1]) < c[2] + cl) return true; return false; };
  return { height, pathMask, wetMask, clearAt };
}

// ===================================================================== Chapter 1 — The Grove
const G1 = terra({ seed: 11, amp: 1.6, freq: 0.025, rim: 74,
  rects: [[-30, -20, 30, 21, 3.2, 1.4], [-40, 66, 40, 90, 15, 3]],
  flats: [[0, -58, 12, 0, 8], [0, 40, 16, 0, 6]],
  rivers: [{ pts: [[-90, -42], [-30, -39], [0, -38], [30, -37], [90, -34]], w: 3.2, bed: -1.6, bank: 1.5 }, { pts: [[4, 50], [20, 46], [40, 40], [90, 34]], w: 2.6, bed: -1.4, bank: 1.4 }],
  lakes: [[0, 52, 9, -1.8, 2.5]],
  paths: [{ pts: [[0, -66], [0, -44]], w: 2.2 }, { pts: [[0, -32], [0, -21]], w: 2 }, { pts: [[0, 22], [0, 30], [-8, 38], [-16, 48]], w: 2.2 }],
  clear: [[0, -58, 7], [-16, 48, 5], [0, 10, 14]] });
const CH1 = {
  id: 0, name: 'The Grove', sub: 'Chapter I', seed: 21, glyphBase: 0, ...G1,
  sky: { elev: 34, az: 140, turb: 5, rayleigh: 1.4, sunI: 3.4, sunColor: 0xfff0d6, hemiSky: 0xcfe6ff, hemiGround: 0x435a26, hemiI: 0.55, fog: 0xb4cbb8, fogD: 0.013, exposure: 1.05, grade: [1.03, 1.0, 0.95], bloom: 0.45 },
  world: { size: 190, seed: 4, trees: { oak: 70, beech: 40, birch: 30, pine: 16, giant: 4 }, fixedTrees: [['giant', -22, -50, 1.05], ['giant', 24, 8, 1], ['giant', -24, 34, 1.1], ['giant', 22, 58, 0.9]], ringTrees: true,
    ferns: 300, rocks: 60, butterflies: 12, birds: 7, deer: [[18, -54], [-20, 30]],
    water: [{ pts: [[-90, -42], [-30, -39], [0, -38], [30, -37], [90, -34]], w: 3.6, y: -0.35 }, { pts: [[4, 50], [20, 46], [40, 40], [90, 34]], w: 3, y: -0.35 }, { x: 0, z: 52, r: 11, y: -0.35 }],
    falls: [{ x: 0, z: 61.6, y0: 15, y1: -0.3, w: 7, ry: Math.PI }],
    boulders: [[-8.5, 10, 66, 0.3, 0, 5, 9, 4], [8.5, 10, 66, 0, 0.5, 5, 9, 4], [-13, 5, 63, 0, 0, 4, 6, 4], [13, 5, 63, 0, 0, 4, 6, 4], [0, 16, 67.5, 0, 0, 7, 2.5, 3], [-6, 0, 64.5, 0, 1, 2.2, 1.6, 1.6], [6, 0, 64.5, 0, 2, 2.4, 1.5, 1.8]],
    rays: [[0, null, -58, 34, 4], [6, null, -54, 30, 2.5], [-8, 3.2, 8, 34, 4], [4, 3.2, 14, 30, 3], [-6, null, 40, 36, 4], [10, null, 30, 30, 3]] },
  spawn: [0, null, -62, 0], killY: -8,
  cine: { dur: 9, pos: [[18, 9, -80], [10, 6, -66], [-6, 5, -60], [-4, 3.6, -66]], look: [[0, 2, -50], [0, 1.5, -58], [0, 1.2, -60], [0, 1.4, -62]] },
  build(L) {
    const H = L.H;
    // start glade
    L.statue('owlstag', -6, H(-6, -52) - 0.1, -52, 0.5, 1.1);
    L.column(6.5, H(6.5, -51) - 0.2, -51, 1.9, 0.5, { broken: true }); L.column(8.2, H(8, -55) - 0.2, -55, 1.5, 0.5, { broken: true }); L.rubble(7, -53, 8, 2.5);
    L.glyph(6.5, H(6.5, -51) + 2.8, -51);
    L.talk(0, -62, 3, 'Oh! A traveler with a lantern! I am Ilvi, a lantern moth. The Mossveil has gone so quiet... will you help me wake it?');
    L.talk(1, -54, 4, 'See that glowing stone on the broken pillar? An ancient glyph! Hop up the rubble and grab it — each glyph holds a memory of the forest.');
    L.box(8.2, H(8.2, -53) - 0.3, -52.8, 1.2, 1.0, 1.2, { m: 'dark' });
    L.checkpoint(-3, -47);
    // stepping stones over the stream
    const stones = [[0.4, -42.6, 0.25], [-0.9, -40.0, 0.55], [0.8, -37.4, 0.85], [-0.4, -34.6, 0.5]];
    for (const [x, z, t] of stones) L.column(x, -1.8, z, t + 1.7, 0.62, { broken: true });
    L.column(3.6, -1.8, -38.4, 2.6, 0.5, { broken: true }); L.glyph(3.6, 1.9, -38.4);
    L.deep(-90, -44, 90, -31, -0.35);
    L.talk(0, -45, 3, 'Stepping stones! Jump from stone to stone. If you slip, don\'t worry — I\'ll carry you back.');
    L.checkpoint(3.2, -28.5);
    // terrace retaining wall with ivy climb
    L.wall(-8.5, -0.6, -20.6, 11, 3.8, 1.2, { broken: true, relief: -1 }); L.wall(8.5, -0.6, -20.6, 11, 3.8, 1.2, { broken: true });
    L.box(0, -0.6, -20.6, 6, 3.8, 1.2, { m: 'dark', climb: 'z-' });
    L.statue('turtle', -16, H(-16, -26), -26, 0.4, 1.2);
    L.talk(0, -24.5, 3.4, 'Ivy! Walk into the vines to climb, and keep pushing forward to reach the top.');
    // terrace: columns + glyph on a tall column
    for (let i = 0; i < 5; i++) L.column(-12 + i * 6, 3.2, -15, i === 2 ? 4.5 : 2.2 + (i % 2) * 1.6, 0.45, { broken: i !== 2 });
    L.box(-9.4, 3.2, -10, 1.3, 0.95, 1.3, { m: 'clean' }); L.column(-9.4, 3.2, -12.2, 1.4, 0.55, { broken: true });
    L.glyph(-9.4, 5.7, -12.2);
    L.checkpoint(-3, -12);
    // gate puzzle: push the rune block onto the plate
    const bb = [0.8, -7.3, 7.2, -3.9]; L.def.pushBounds = bb;
    L.push(4, 3.2, -7.2, 1.6); L.plate('p1', 4, 3.2, -4);
    L.talk(3, -9, 4, 'This door listens for weight. Push the rune block onto the round plate — walk into it and keep pushing.');
    L.wall(-7, 3.2, 0, 10, 3.8, 1, { relief: -1 }); L.wall(7, 3.2, 0, 10, 3.8, 1, { relief: -1 });
    L.gate(0, 3.2, 0, 4, 3.8, 0.8, ['p1']);
    L.talk(0, 2.5, 3, 'It opened! The ruins remember you now. Look around — glyphs like to hide in old places.', { need: ['p1'] });
    // courtyard
    L.wall(-12.5, 3.2, 10, 1, 3.4, 20, { broken: true, relief: 1 }); L.wall(12.5, 3.2, 10, 1, 3.4, 20, { broken: true, relief: -1 });
    L.wall(-7.5, 3.2, 20, 9, 3.6, 1); L.wall(7.5, 3.2, 20, 9, 3.6, 1);
    L.arch(0, 3.2, 20, 0, 6, 3.6, { key: 1 });
    L.floor(0, 3.2, 10, 22, 18, { holes: 0.12 });
    L.statue('owlstag', -9, 3.2, 4, 0.7); L.statue('fox', 9, 3.2, 4, -0.7); L.statue('owlstag', -9, 3.2, 16, 2.4); L.statue('fox', 9, 3.2, 16, -2.4);
    L.column(-4, 3.2, 8, 3.4, 0.4); L.column(4, 3.2, 8, 3.4, 0.4); L.column(-4, 3.2, 13, 2.2, 0.4, { broken: true }); L.column(4, 3.2, 13, 3.4, 0.4);
    L.glyph(-10.6, 4.3, 10);
    // thorn ring with a glyph inside (gap on the south side)
    for (let i = 0; i < 7; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 2 + 0.45; L.thorns(6 + Math.cos(a) * 2.6, 11 + Math.sin(a) * 2.6, 1.0); }
    L.glyph(6, 4.3, 11);
    L.talk(3, 9, 3, 'Thornbrambles! Their spikes prickle. There\'s a gap if you look closely.');
    L.checkpoint(-6, 18);
    // stairs down to the waterfall basin
    L.stairs(0, 0, 27.4, 2, 10, 0.32, 0.62, 5, { base: 0.4 });
    L.checkpoint(4, 30);
    // waterfall basin: ledge behind the curtain
    L.column(-6.5, -1.8, 57.5, 2.3, 0.55, { broken: true }); L.column(-5.0, -1.8, 59.8, 2.5, 0.55, { broken: true });
    L.box(0, -1.8, 62.8, 9, 2.6, 1.8, { m: 'dark' });
    L.glyph(0.5, 1.7, 62.8);
    L.talk(-4, 54, 5, 'I always wondered what hides behind the waterfall... the stones near the edge look hoppable!');
    L.deep(-12, 42, 12, 61.8, -0.35); L.deep(4, 30, 90, 60, -0.35);
    // exit: the Grove Gate
    L.arch(-18, H(-18, 48) - 0.2, 48, 1, 3.6, 4.2, { key: 1 }); L.floor(-18, H(-18, 48) + 0.05, 48, 4, 4.4, { col: false });
    L.exit(-18, H(-18, 48), 48, Math.PI / 2, ['p1']);
    L.talk(-12, 46, 4, 'The Grove Gate is glowing! Step through when you\'re ready. Glyphs you missed will wait for you.');
    L.rubble(-14, 44, 6); L.rubble(10, 26, 6);
  },
  // test helper: solve the puzzles instantly
  solve(P) { const b = P.lv.pushes[0]; b.x = 4; b.z = -4; },
};

// ===================================================================== Chapter 2 — The Sunken Steps
const G2 = terra({ seed: 23, amp: 1.2, freq: 0.03, rim: 70, base: -3.2,
  rects: [[-30, -76, 30, -48, 6, 2.2], [-34, 34, 34, 70, 6, 2], [-60, -40, -36, 30, 1.2, 6, 2], [36, -40, 60, 30, 1.2, 6, 2]],
  flats: [[0, -6, 7, 0.6, 2.5], [0, 20, 7.5, 0.6, 2.5], [-12, -18, 3, 0.4, 2]],
  paths: [], clear: [[0, -60, 8], [0, 44, 8]] });
const CH2 = {
  id: 1, name: 'The Sunken Steps', sub: 'Chapter II', seed: 33, glyphBase: 6, ...G2,
  sky: { elev: 18, az: 210, turb: 9, rayleigh: 2.2, mie: 0.008, sunI: 2.4, sunColor: 0xffe2c0, hemiSky: 0xbfd3e6, hemiGround: 0x3a4a3a, hemiI: 0.7, fog: 0x9fb4b8, fogD: 0.018, exposure: 1.0, grade: [0.98, 1.0, 1.04], bloom: 0.5 },
  world: { size: 180, seed: 8, trees: { oak: 30, beech: 30, birch: 40, pine: 30, giant: 2 }, fixedTrees: [['giant', -20, -60, 1], ['giant', 22, 50, 1]], ringTrees: true, treeThresh: 0.3,
    ferns: 200, rocks: 50, butterflies: 6, birds: 9, deer: [[-46, 0]],
    water: [{ x: 0, z: -4, sx: 120, sz: 80, y: 0, tint: 0x173c3e, op: 0.86 }],
    rays: [[0, 6, -60, 30, 4], [-6, 0.6, -6, 30, 3], [5, 0.6, 20, 30, 3]] },
  spawn: [0, null, -66, 0], killY: -8,
  cine: { dur: 9, pos: [[-24, 16, -40], [-14, 10, -10], [10, 9, 10], [0, 8.5, -74]], look: [[0, 0, -10], [0, 1, 10], [0, 2, 30], [0, 6.5, -64]] },
  build(L) {
    L.deep(-70, -48, 70, 34, 0);
    L.talk(0, -64, 3, 'The Sunken Steps! Long ago the lake rose and swallowed the stairways. The water is too deep to swim — stay on the stones.');
    L.statue('turtle', -6, 6, -58, 0.3); L.statue('turtle', 6, 6, -58, -0.3);
    L.floor(0, 6, -56, 12, 10);
    // grand staircase down into the lake
    for (let i = 0; i < 17; i++) L.box(0, -2, -50.6 + i * 0.95, 6.5, 8 - i * 0.33 - 0.1, 0.97, { m: i % 3 ? 'stone' : 'clean', bevel: 0.05 });
    L.box(0, -2, -32, 9, 2.3, 6, { m: 'stone' });
    L.column(-4, 0.3, -32, 3.6, 0.45, { broken: true }); L.column(4, 0.3, -32, 4.5, 0.45);
    L.checkpoint(2.5, -31);
    L.glyph(-8, 7, -60.5);
    // stepping pillars
    const pil = [[-1.5, -26.5, 0.9], [1.4, -23.5, 1.3], [-0.6, -20.4, 1.7], [1.8, -17.3, 1.2], [0, -14, 0.9]];
    for (const [x, z, t] of pil) L.column(x, -3.2, z, t + 3.1, 0.62, { broken: true });
    L.column(-3.6, -3.2, -20.6, 4.6, 0.55, { broken: true }); L.column(-6.4, -3.2, -19.6, 5.0, 0.55, { broken: true }); L.glyph(-6.4, 2.8, -19.6);
    L.talk(1, -29, 3, 'Pillar to pillar — take your time. Hold Shift if you need a running start.');
    // island A: arch, lever, timed bridge
    L.arch(0, 0.6, -6, 0, 4, 4, { key: 1 }); L.rubble(-4, -3, 6);
    L.checkpoint(-3, -8);
    L.statue('fox', 5, 0.6, -3, -1.2, 0.8); L.glyph(5.4, 1.6, -0.9);
    L.lever('lv', 0, 0.6, 0.5, Math.PI);
    L.bridge([[0, 0.6, 3.5, 2.2, 2], [0, 0.6, 5.7, 2.2, 2], [0, 0.6, 7.9, 2.2, 2], [0, 0.6, 10.1, 2.2, 2], [0, 0.6, 12.3, 2.2, 2]], s => s.lv || s.lv2b, 8, { depth: 2.6 });
    L.lever('lv2b', 1.6, 0.6, 14.2, 0);
    L.column(3.2, -3.2, 8.5, 4.2, 0.5, { broken: true }); L.glyph(3.2, 2.0, 8.5);
    L.talk(0, -1.5, 2.6, 'A lever! Pull it with E. The stones will rise — but only for a little while, so hurry across!');
    // island B: push block below the ledge
    L.checkpoint(4, 16);
    L.def.pushBounds = [-6, 14, 2.5, 22.2];
    L.push(-1.8, 0.6, 16.2, 1.2);
    L.wall(0, 0.6, 24.2, 14, 2.4, 1.4, { relief: -1 });
    L.box(0, 0.6, 26, 14, 2.4, 3.6, { col: true, m: 'stone' });
    L.talk(-2, 18, 3.2, 'That ledge is too high to jump... but that rune block isn\'t. Push it against the wall and use it as a step!');
    for (let i = 0; i < 6; i++) { const a = i / 7 * Math.PI * 2 + 0.4; L.thorns(-5.5 + Math.cos(a) * 1.8, 17.5 + Math.sin(a) * 1.8, 0.8); }
    L.glyph(-5.5, 1.6, 17.5);
    // upper terrace: stairs to the exit + ivy tower
    L.stairs(0, 3.0, 27.8, 0, 9, 0.33, 0.7, 5, { base: 0.2 });
    L.wall(-9, 6, 40, 4, 4.5, 4, { climb: 'x+' }); L.glyph(-9, 11.4, 40);
    L.talk(-5, 39, 3, 'Ivy on the old watchtower — something glints on top!');
    L.checkpoint(5, 38);
    L.arch(0, 6, 46, 0, 4, 4.4, { key: 1 }); L.exit(0, 6, 46, 0, null);
    L.talk(0, 42, 4, 'Beyond this arch lie the Lantern Halls. It\'s dark in there — your lantern will light the way.');
  },
};

// ===================================================================== Chapter 3 — The Lantern Halls (night)
const G3 = terra({ seed: 37, amp: 0.8, freq: 0.03, rim: 64,
  rects: [[-16, -64, 16, 52, 0, 3], [-5.5, 20.6, 5.5, 39.8, -6, 0.3]], flats: [],
  paths: [{ pts: [[0, -64], [0, -38]], w: 2.4 }], clear: [[0, -50, 6]] });
const CH3 = {
  id: 2, name: 'The Lantern Halls', sub: 'Chapter III', seed: 45, glyphBase: 12, ...G3, lantern: true, moss: 1.2,
  sky: { elev: -4, az: 40, turb: 2, rayleigh: 0.6, sunI: 0.35, sunColor: 0x8fb0ff, hemiSky: 0x2a3a66, hemiGround: 0x0c140c, hemiI: 0.28, fog: 0x0b1424, fogD: 0.03, exposure: 1.15, envI: 0.25, grade: [0.94, 1.0, 1.1], bloom: 0.9, bloomT: 0.6, bg: 0x060a14, showSky: false },
  world: { size: 150, seed: 12, trees: { oak: 40, pine: 30, beech: 20, giant: 3 }, ringTrees: true, treeThresh: 0.3,
    ferns: 220, rocks: 40, butterflies: 0, birds: 0, fireflies: 1, ffArea: [0, -10, 30], moteCol: 0x9fd8ff, grassTint: 0x8aa08a },
  spawn: [0, null, -60, 0], killY: -5,
  cine: { dur: 9, pos: [[10, 14, -70], [6, 9, -45], [-4, 8, -30], [0, 3.4, -66]], look: [[0, 0, -40], [0, 1, -25], [0, 1, -15], [0, 1.4, -60]] },
  build(L) {
    L.talk(0, -60, 3, 'Night falls in the Lantern Halls. Stay close to your lantern — and to me!');
    // entry corridor
    for (const s of [-1, 1]) { L.wall(s * 4, 0, -46, 1, 4.6, 16, { broken: true, relief: -s }); }
    L.brazier(-2.8, -52, true); L.brazier(2.8, -52, false); L.mushrooms(-6, -56, 10, 2.5); L.mushrooms(7, -44, 8);
    L.checkpoint(2.6, -40);
    // hall 1: light-beam puzzle
    L.wall(-13, 0, -24, 1, 5, 24, { relief: 1 }); L.wall(13, 0, -24, 1, 5, 24, { relief: -1 });
    L.wall(-8.5, 0, -36, 9, 5, 1); L.wall(8.5, 0, -36, 9, 5, 1);
    L.wall(-7.5, 0, -12, 11, 5, 1); L.wall(7.5, 0, -12, 11, 5, 1);
    L.floor(0, 0.0, -24, 25, 23, { col: false, holes: 0.08 });
    const by = 1.25;
    L.source(-11.2, by, -28, 1, 0xbfe0ff);
    L.mirror(4, 0, -28, 2); L.mirror(4, 0, -18, 1);
    L.receiver('r1', -8, by, -18);
    L.gate(0, 0, -12, 4, 5, 0.8, ['r1']);
    L.brazier(-10, -33, true); L.brazier(10, -33, false); L.brazier(10, -15, true);
    L.statue('owlstag', 9.5, 0, -24, -1.57, 0.9);
    L.glyph(-11, 1.2, -31);
    L.talk(0, -32, 4, 'Moonlight from the crystal! Turn the owl statues with E so their mirrors carry the light to the sleeping crystal.');
    L.talk(0, -14, 3, 'The crystal woke up! Listen — a door is moving.', { need: ['r1'] });
    L.checkpoint(-3, -14.5);
    // hall 2: two plates (block + you) → latched gate
    L.wall(-13, 0, 2, 1, 5, 26, { relief: 1 }); L.wall(13, 0, 2, 1, 5, 26, { relief: -1 });
    L.def.pushBounds = [-9, -8, 9, 12];
    L.push(-6.4, 0, -4, 1.6); L.plate('pa', 6.4, 0, 6); L.plate('pb', -6.4, 0, 6);
    L.wall(-7.5, 0, 14, 11, 5, 1); L.wall(7.5, 0, 14, 11, 5, 1);
    L.gate(0, 0, 14, 4, 5, 0.8, s => (L.sig._latch2 = L.sig._latch2 || (s.pa && s.pb)));
    L.brazier(-10, 0, false); L.brazier(10, 0, true); L.mushrooms(10, 10, 10, 1.6);
    L.column(-9.5, 0, 10.5, 2.0, 0.45, { broken: true }); L.box(-7.6, 0, 11.2, 1.2, 1.1, 1.2, { m: 'dark' }); L.glyph(-9.5, 3.1, 10.5);
    L.talk(0, -6, 3.5, 'Two plates, one door. The block can hold one plate down... who will hold the other?');
    // corridor over the pit with a lever bridge
    L.checkpoint(3, 17);
    for (const s of [-1, 1]) L.wall(s * 6, -6, 30, 1, 11, 22, { broken: true });
    L.box(0, -6, 19.6, 11, 6, 2, { m: 'stone' });
    L.lever('lv3', -2.5, 0, 18.5, 0);
    L.bridge([[0, 0, 22, 2.4, 2.2], [0, 0, 24.4, 2.4, 2.2], [0, 0, 26.8, 2.4, 2.2], [0, 0, 29.2, 2.4, 2.2], [0, 0, 31.6, 2.4, 2.2], [0, 0, 34, 2.4, 2.2], [0, 0, 36.4, 2.4, 2.2], [0, 0, 38.8, 2.4, 2.2]], s => s.lv3 || s.lv3b, 9, { depth: 4 });
    L.lever('lv3b', 2.5, 0, 41.4, Math.PI);
    L.column(3.6, -6, 30, 6.6, 0.5, { broken: true }); L.glyph(3.6, 1.6, 30);
    L.box(0, -6, 41.6, 11, 6, 3.6, { m: 'stone' });
    L.talk(0, 18.8, 2.8, 'A dark pit... and a lever. The bridge only stays up for a moment — run with Shift!');
    // hall 3: climb to the balcony + exit
    L.checkpoint(-3, 42.5); L.brazier(4.5, 44.5, false);
    L.floor(0, 0, 50, 14, 12, { col: true });
    L.wall(0, 0, 57, 14, 4, 2, { climb: 'z-' });
    L.wall(-7.5, 0, 50, 1, 6, 14); L.wall(7.5, 0, 50, 1, 6, 14);
    L.box(0, 4, 60, 14, 0.4, 4, { m: 'clean' });
    L.mushrooms(-4, 46, 8, 1.5); L.glyph(5.6, 5.2, 59.5);
    L.arch(-3.5, 4.4, 60, 0, 3, 3.6, { key: 1 }); L.exit(-3.5, 4.4, 60.2, 0, null);
    L.talk(0, 53, 3, 'Climb the ivy to the balcony. Beyond it... the Crown Ruin.');
  },
};

// ===================================================================== Chapter 4 — The Crown Ruin (golden hour)
const G4 = terra({ seed: 51, amp: 2.2, freq: 0.022, rim: 74,
  rects: [[-30, 8, 30, 52, 0, 4]], flats: [[0, -50, 10, 0, 6]],
  rivers: [{ pts: [[-90, -20], [-40, -18], [0, -24], [40, -22], [90, -18]], w: 2.6, bed: -1.4, bank: 1.4 }],
  paths: [{ pts: [[0, -62], [0, -30], [0, 6]], w: 2.2 }], clear: [[0, 30, 26]] });
const CH4 = {
  id: 3, name: 'The Crown Ruin', sub: 'Chapter IV', seed: 57, glyphBase: 18, ...G4,
  sky: { elev: 5, az: 250, turb: 8, rayleigh: 3, mie: 0.006, sunI: 3.0, sunColor: 0xffb26a, hemiSky: 0xffc9a0, hemiGround: 0x4a3420, hemiI: 0.45, fog: 0xd8a27a, fogD: 0.012, exposure: 1.0, grade: [1.06, 0.98, 0.9], bloom: 0.7 },
  world: { size: 190, seed: 16, leaf: 'gold', trees: { oak: 60, beech: 30, birch: 25, giant: 3 }, ringTrees: true,
    ferns: 220, rocks: 50, butterflies: 10, birds: 6, fireflies: 0.6, ffArea: [0, -30, 34], flowerCols: [0xffd27a, 0xff9f6a, 0xffffff, 0xf0a0ff],
    water: [{ pts: [[-90, -20], [-40, -18], [0, -24], [40, -22], [90, -18]], w: 3, y: -0.35 }],
    rays: [[0, null, -40, 40, 4], [10, null, -20, 36, 3], [-12, 3, 18, 40, 4], [6, 6, 30, 36, 3]], rayCol: 0xffc890, rayOp: 0.14 },
  spawn: [0, null, -58, 0], killY: -8,
  cine: { dur: 10, pos: [[30, 30, -40], [20, 22, 0], [-20, 20, 10], [0, 3.6, -64]], look: [[0, 6, 20], [0, 8, 30], [0, 10, 30], [0, 1.4, -58]] },
  build(L) {
    L.talk(0, -58, 3, 'There it is — the Crown Ruin. The forest\'s Crown of Light went dark long ago. Let\'s climb it together.');
    // log bridge over the river (stone slab bridge)
    L.box(0, -1.6, -24, 3.2, 1.8, 7.5, { m: 'clean' }); L.checkpoint(3, -16);
    L.glyph(-6, 0.9 + L.H(-6, -44), -44); L.column(-6, L.H(-6, -44) - 0.2, -44, 0.4, 0.5, { broken: true });
    L.statue('owlstag', -5, L.H(-5, -8), -8, 0.3); L.statue('owlstag', 5, L.H(5, -8), -8, -0.3);
    L.deep(-90, -28, 90, -17, -0.35);
    // tier 1 (y 3): ivy face on the south
    L.wall(0, -0.5, 18, 40, 3.5, 20, { relief: -1 });
    L.box(0, -0.5, 7.4, 6, 3.5, 0.8, { m: 'dark', climb: 'z-' });
    L.talk(0, 4, 3, 'The first tier — the ivy will help you up.');
    L.checkpoint(-8, 11);
    // timed bridge from tier 1 across a chasm to the west tower, stairs up to tier 2
    L.lever('lv4', -15, 3, 12, Math.PI / 2);
    L.box(-31, -0.5, 18, 6, 3.5, 20, { m: 'stone' });
    L.bridge([[-21.2, 3, 18, 2.2, 2.4], [-23.4, 3, 18, 2.2, 2.4], [-25.6, 3, 18, 2.2, 2.4], [-27.8, 3, 18, 2.2, 2.4]], s => s.lv4 || s.lv4b, 8, { depth: 3 });
    L.lever('lv4b', -30, 3, 14, -Math.PI / 2);
    L.stairs(-31, 3, 24.2, 0, 9, 0.33, 0.62, 3.2, { base: 0.2 }); L.box(-31, 3, 32, 6, 3.2, 4.4, { m: 'clean' });
    L.box(-21.5, 3, 30.4, 13, 3, 2.2, { m: 'stone' });
    L.glyph(-32, 4.3, 11);
    L.talk(-15, 14, 3, 'Pull the lever and race across before the stones sink!');
    // tier 2 (y 6): sun-beam puzzle with three statues
    L.wall(0, 3, 22, 30, 3, 16);
    L.checkpoint(-12, 28.5);
    L.source(-14, 7.25, 18, 1, 0xffd48a);
    L.mirror(-6, 6, 18, 2); L.mirror(-6, 6, 24, 3); L.mirror(8, 6, 24, 0);
    L.receiver('r4', 8, 7.25, 16);
    L.glyph(12.5, 7.2, 28.5);
    L.talk(-10, 24, 4, 'The sun itself! Turn the three statues so their mirrors carry its light to the crystal.');
    // tier 3 (y 9) via stairs, gated by the receiver
    L.gate(0, 6, 26.5, 4, 3.2, 0.8, ['r4']);
    L.stairs(0, 6, 27, 0, 9, 0.33, 0.6, 3.4, { base: 0.2 });
    L.wall(-2.3, 6, 29.7, 0.8, 3, 5.4); L.wall(2.3, 6, 29.7, 0.8, 3, 5.4);
    L.wall(0, 6, 36.5, 20, 3, 9);
    L.checkpoint(5, 34);
    const ring = [[-5.6, 34.2, 1.1], [-7.4, 36.6, 1.5], [-6.4, 39.0, 1.9], [-3.9, 40.0, 2.3], [-1.2, 40.5, 2.7]];
    for (const [x, z, t] of ring) L.column(x, 9, z, t - 0.62, 0.62);
    L.glyph(-6.4, 11.8, 39.0);
    // tier 4: the crown platform
    L.box(4, 0, 45, 10, 12, 6, { m: 'clean' });
    L.statue('owlstag', 7.5, 12, 46.5, 3.6, 0.9); L.statue('fox', 0.5, 12, 46.5, 2.6, 0.9);
    L.arch(4, 12, 44.6, 0, 3.4, 4.2, { key: 1 }); L.exit(4, 12, 44.8, 0, null);
    L.talk(-3, 36, 3.5, 'The top is so close! Hop along the pillars — each one a little higher.');
    L.talk(1, 43.5, 3, 'This is it... the Crown. Step into the light!');
  },
};

export const CHAPTERS = [CH1, CH2, CH3, CH4];
export const GLYPHS_PER = [6, 6, 6, 6];
export const STORY = {
  intro: ['Long ago, the Crown of Light shone over the Mossveil and the forest sang.', 'One night it went dark, and the old ruins fell asleep under moss and roots.', 'Now a lantern moth named Ilvi is looking for someone brave enough to wake them...'],
  ends: ['The Grove remembers. The path to the lake is open.', 'The lake sighs, and its stairways shine again.', 'The halls are bright with moonlight once more.', 'The Crown of Light blazes over the Mossveil. The whole forest sings — thanks to you!'],
};
