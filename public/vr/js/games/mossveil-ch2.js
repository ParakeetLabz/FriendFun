// Mossveil — Chapter II "The Sunken Steps" (long version): the drowned stairways, the western reeds (briars, lily-stone
// rafts, the Briar Matriarch), the eastern shrine (sun-stone seal, Pip the lost turtle-spirit), the Moon Door and the
// Drowned Warden. Enemies/rafts/briars/boss live in mossveil-foes.js + mossveil-boss.js (created through def.extras).
import { terra } from './mossveil-levels.js?v=2';
import { createFoes } from './mossveil-foes.js?v=2';

const G2 = terra({ seed: 23, amp: 1.2, freq: 0.03, rim: 78, base: -3.2,
  rects: [[-30, -76, 30, -48, 6, 2.2], [-34, 34, 34, 66, 6, 2], [-62, -44, -38, 30, 1.2, 4, 0.8], [38, -44, 62, 30, 1.2, 4, 0.8]],
  flats: [[0, -6, 7, 0.6, 2.5], [0, 20, 7.5, 0.6, 2.5], [-12, -18, 3, 0.4, 2], [24, -14, 3.6, 0.6, 2], [-50, -34, 7.5, 1.2, 3], [48, -33, 8, 1.2, 3]],
  rivers: [{ pts: [[-80, 4], [-30, 4]], w: 5, bed: -2.2, bank: 2 }, { pts: [[-80, -20], [-30, -20]], w: 5, bed: -2.2, bank: 2 }, { pts: [[30, 4], [80, 4]], w: 5, bed: -2.2, bank: 2 }],
  lakes: [[0, 73, 7, -3.2, 2.5]],
  paths: [{ pts: [[-50, 27], [-50, -30]], w: 1.8 }, { pts: [[50, 27], [50, -30]], w: 1.8 }],
  clear: [[0, -60, 8], [0, 44, 8], [0, 57, 15], [-50, 24, 6], [-50, 14, 7], [-50, -6, 7], [-50, -34, 9], [50, 24, 6], [50, 14, 7], [50, -8, 7], [48, -33, 10], [24, -14, 4], [-44, 41, 9], [44, 41, 9]] });

export const CH2 = {
  id: 1, name: 'The Sunken Steps', sub: 'Chapter II', seed: 33, glyphBase: 6, glyphs: 14, hearts: 6, ...G2,
  sky: { elev: 18, az: 210, turb: 9, rayleigh: 2.2, mie: 0.008, sunI: 2.4, sunColor: 0xffe2c0, hemiSky: 0xbfd3e6, hemiGround: 0x3a4a3a, hemiI: 0.7, fog: 0x9fb4b8, fogD: 0.014, exposure: 1.0, grade: [0.98, 1.0, 1.04], bloom: 0.5 },
  world: { size: 196, seed: 8, trees: { oak: 34, beech: 30, birch: 44, pine: 34, giant: 2 }, fixedTrees: [['giant', -20, -60, 1], ['giant', 24, 52, 1]], ringTrees: true, treeThresh: 0.3,
    ferns: 220, rocks: 60, butterflies: 8, birds: 9, deer: [[-56, 20]],
    water: [{ x: 0, z: 0, sx: 170, sz: 170, y: 0, tint: 0x173c3e, op: 0.86 }],
    rays: [[0, 6, -60, 30, 4], [-6, 0.6, -6, 30, 3], [5, 0.6, 20, 30, 3], [-50, 1.2, 10, 30, 3], [50, 1.2, -30, 30, 3]] },
  spawn: [0, null, -66, 0], killY: -8,
  cine: { dur: 10, pos: [[-40, 18, -50], [-30, 14, 0], [24, 14, 20], [0, 8.5, -74]], look: [[0, 0, -10], [0, 2, 30], [0, 6, 60], [0, 6.5, -64]] },
  extras: createFoes, matriGlyph: [-50, -30.8, 2.4],
  foes: [['beetle', [-3, -2.5], [2, -2.5]], ['wisp', [2, 35, 7.6]],
    ['beetle', [-56, 19], [-43, 19]], ['guard', [-57, -8]], ['beetle', [-55, -11], [-43, -11]], ['wisp', [-56, -25]],
    ['beetle', [43, 17], [55, 17]], ['guard', [57, -9]], ['wisp', [52, -12]], ['wisp', [44, -34]], ['wisp', [53, -36]]],
  briars: [[-50, 11.8, 8, 1.2, 'w1'], [-54.4, 9.2, 1.2, 4.2, 'w1'], [-45.6, 9.2, 1.2, 4.2, 'w1'], [50, -19.5, 30, 1.4, 'e1'], [24.8, -15.4, 2.2, 2.2, 'pip']],
  rafts: [{ a: [-50, 8.4], b: [-50, -0.4] }, { a: [-50, -15.6], b: [-50, -24.4] }, { a: [50, 8.4], b: [50, -0.4] }, { a: [35.8, -14], b: [29, -14] }, { a: [-35, -30], b: [-35, 24], cond: 'sW', speed: 2.4, wait: 3 }],
  pip: [24.8, -15.4], matri: [-50, -34],
  seals: [['stone', -50, -41.5, 'sW'], ['crystal', -3.6, 11.4, 46.3, 'sW'], ['crystal', 3.6, 11.4, 46.3, 'sE']],
  boss: { x: 0, z: 71, floorY: 6, arena: [-12.5, 12.5, 49.5, 62.5], trigger: 50.8 },
  build(L) {
    const H = L.H;
    L.deep(-90, -90, 90, 90, 0);
    L.talk(0, -64, 3, 'The Sunken Steps! Long ago the lake rose and swallowed the stairways. Something murky stirs out here... stay close to your lantern.');
    L.talk(0, -58.5, 3, 'If a murky creature comes near, flash your lantern — press Q, right-click, or tap LIGHT. You have six hearts, and any lantern fills them back up. If they run out, I\'ll carry you back to a lantern.');
    L.statue('turtle', -6, 6, -58, 0.3); L.statue('turtle', 6, 6, -58, -0.3);
    L.floor(0, 6, -56, 12, 10);
    // grand staircase down into the lake
    for (let i = 0; i < 17; i++) L.box(0, -2, -50.6 + i * 0.95, 6.5, 8 - i * 0.33 - 0.1, 0.97, { m: i % 3 ? 'stone' : 'clean', bevel: 0.05 });
    L.box(0, -2, -32, 9, 2.3, 6, { m: 'stone' });
    L.column(-4, 0.3, -32, 3.6, 0.45, { broken: true }); L.column(4, 0.3, -32, 4.5, 0.45);
    L.checkpoint(2.5, -31, 0, 0.3);
    L.glyph(-8, 7, -60.5);
    // stepping pillars
    const pil = [[-1.5, -26.5, 0.9], [1.4, -23.5, 1.3], [-0.6, -20.4, 1.7], [1.8, -17.3, 1.2], [0, -14, 0.9]];
    for (const [x, z, t] of pil) L.column(x, -3.2, z, t + 3.1, 1.05, { broken: true }); // easy mode: wide pillar tops (was 0.62)
    L.column(-3.6, -3.2, -20.6, 4.6, 0.55, { broken: true }); L.column(-6.4, -3.2, -19.6, 5.0, 0.55, { broken: true }); L.glyph(-6.4, 2.8, -19.6);
    L.talk(1, -29, 3, 'Pillar to pillar — take your time, the tops are wide. If you slip into the water I\'ll bring you right back to this lantern.');
    // island A: arch, lever, timed bridge (a thornback patrols here)
    L.arch(0, 0.6, -6, 0, 4, 4, { key: 1 }); L.rubble(-4, -3, 6);
    L.checkpoint(-3, -8);
    L.talk(-1, -9, 3, 'A thornback beetle! Jump on its shell from above — or flash your lantern to flip it over.');
    L.statue('fox', 5, 0.6, -3, -1.2, 0.8); L.glyph(5.4, 1.6, -0.9);
    L.lever('lv', 0, 0.6, 0.5, Math.PI);
    L.bridge([[0, 0.6, 3.5, 2.2, 2], [0, 0.6, 5.7, 2.2, 2], [0, 0.6, 7.9, 2.2, 2], [0, 0.6, 10.1, 2.2, 2], [0, 0.6, 12.3, 2.2, 2]], s => s.lv || s.lv2b, 16, { depth: 2.6 }); // easy mode: 16 s (was 8)
    L.lever('lv2b', 1.6, 0.6, 14.2, 0);
    L.column(3.2, -3.2, 8.5, 4.2, 0.5, { broken: true }); L.glyph(3.2, 2.0, 8.5);
    L.talk(0, -1.5, 2.6, 'A lever! Pull it with E. The stones will rise and stay up for a good while — walk across!');
    // island B: push block below the ledge
    L.checkpoint(4, 16);
    L.def.pushBounds = [-6, 14, 2.5, 22.2];
    L.push(-1.8, 0.6, 16.2, 1.2);
    L.wall(0, 0.6, 24.2, 14, 2.4, 1.4, { relief: -1 });
    L.box(0, 0.6, 26, 14, 2.4, 3.6, { col: true, m: 'stone' });
    L.talk(-2, 18, 3.2, 'That ledge is too high to jump... but that rune block isn\'t. Push it against the wall and use it as a step!');
    for (let i = 0; i < 6; i++) { const a = i / 7 * Math.PI * 2 + 0.4; L.thorns(-5.5 + Math.cos(a) * 1.8, 17.5 + Math.sin(a) * 1.8, 0.8); }
    L.glyph(-5.5, 1.6, 17.5);
    // upper terrace: stairs + ivy watchtower
    L.stairs(0, 3.0, 27.8, 0, 9, 0.33, 0.7, 5, { base: 0.2 });
    L.wall(-9, 6, 40, 4, 4.5, 4, { climb: 'x+' }); L.glyph(-9, 11.4, 40);
    L.talk(-5, 39, 3, 'Ivy on the old watchtower — something glints on top!');
    L.checkpoint(5, 38);
    L.checkpoint(4.5, 26.2); // easy mode: extra lantern right after the push-block ledge
    L.talk(0, 31, 3.2, 'A murk wisp is floating up ahead! When it comes close, flash your lantern — Q, right-click, or the LIGHT button. One flash melts it.');
    // ---- the Moon Door (needs the west + east seals) ----
    L.wall(-22.5, 6, 47, 35, 4.6, 1.4, { relief: -1 }); L.wall(22.5, 6, 47, 35, 4.6, 1.4, { relief: -1 });
    L.arch(0, 6, 47, 0, 4, 4.6, { key: 1 });
    L.gate(0, 6, 47, 4, 4.6, 0.8, s => s.sW && s.sE);
    L.talk(0, 42.5, 3.5, 'The Moon Door... it\'s sealed by two seal-stones: one in the western reeds and one at the eastern shrine. The old piers lead down to both shores.');
    L.talk(0, 43.5, 3.5, 'Both seals are glowing! The Moon Door is open. I can feel something huge and sad waiting beyond it...', { need: ['sW', 'sE'] });
    // piers + stairs down to both shores
    for (const s of [-1, 1]) {
      L.box(s * 44, -3.2, 41, 14, 9.2, 7, { m: 'stone' }); L.box(s * 35.5, -3.2, 41, 4.4, 9.2, 5, { m: 'clean' });
      L.stairs(s * 46, 1.2, 27.5, 0, 14, 0.34, 0.72, 4, { base: 4.4 });
      L.column(s * 38, 6, 38.2, 2.2, 0.4, { broken: true }); L.column(s * 50.5, 6, 43.8, 3.0, 0.4);
    }
    L.checkpoint(-41, 43, 0, 6); L.checkpoint(41, 43, 0, 6);
    // ================= WEST: the Reedwalk =================
    L.checkpoint(-43, 24);
    L.talk(-46, 25.5, 4, 'The western reeds. Briar hedges have swallowed the old road — flash your lantern right next to them. Briars hate light!');
    // glyph on a broken column (hop the rock first)
    { const h = H(-59, 15); L.box(-57.3, h - 0.3, 15, 1.2, 1.2, 1.2, { m: 'dark' }); L.column(-59, h - 0.2, 15, 2.2, 0.55, { broken: true }); L.glyph(-59, h + 2.9, 15); }
    L.talk(-50, 14.5, 3.5, 'A drifting lily-stone! Hop on and ride it across the channel. Jump off when it reaches the far bank.');
    L.checkpoint(-44, -4);
    { const h = H(-57, -8); L.box(-57, h - 0.4, -8, 2, 1.4, 2, { m: 'dark' }); } { const h = H(57, -9); L.box(57, h - 0.4, -9, 2, 1.4, 2, { m: 'dark' }); }
    L.talk(-47, -5, 3.5, 'A mossguard on that rock — it spits water orbs. Watch for the circle on the ground and step aside, or flash it to make it sleepy.');
    L.glyph(-60, H(-60, -14) + 1.2, -14);
    L.talk(-48, -16, 3, 'Another lily-stone. Something glints high above its path... try jumping while you ride!');
    L.glyph(-49.2, 3.4, -20);
    L.checkpoint(-42, -27);
    L.talk(-46, -28.5, 3.5, 'Shh... that hill of thorns is breathing. It\'s the Briar Matriarch, and she guards the western seal!');
    for (const [x, z] of [[-54.5, -29.5], [-45.5, -29.5], [-54.5, -38.5], [-45.5, -38.5]]) L.column(x, H(x, z) - 0.2, z, 2.6, 0.62, { broken: true });
    L.glyph(-50, 9, -30.8); // lowered once the Matriarch is calmed
    L.talk(-40, -31, 3, 'The old ferry-stone drifts along the shore. It can carry you back north to the piers.', { need: ['sW'] });
    // secret glyph on a sunken pillar beside the ferry route
    L.column(-31.2, -3.2, 0, 4.6, 0.6, { broken: true }); L.glyph(-31.2, 2.3, 0);
    // ================= EAST: the Sun Shrine =================
    L.checkpoint(43, 24);
    L.talk(46, 25.5, 4, 'The eastern shore. The sun shrine is at the far end — and I hear something tiny calling from the water...');
    { const h = H(58.6, 12); L.box(58.6, h - 0.4, 12, 3, 5, 3, { m: 'dark', climb: 'x-' }); L.glyph(58.6, h + 5.5, 12); }
    L.talk(55, 10, 3, 'Ivy on the big rock! Walk into it to climb.');
    L.checkpoint(44, -4);
    L.talk(40.5, -14, 4, 'Listen! A tiny voice out on that islet — someone is trapped in the briars. The lily-stone can take us there.');
    L.glyph(22.4, 1.6, -11.8);
    L.checkpoint(44, -24);
    // sun-stone seal: two owl statues carry the light to the seal crystal
    L.floor(48, 1.22, -33, 16, 12, { col: false, holes: 0.1 });
    L.source(40.5, 2.45, -37, 1, 0xffe2a0);
    L.mirror(48, 1.2, -37, 2); L.mirror(48, 1.2, -29, 3);
    L.receiver('sE', 55, 2.45, -29);
    L.talk(46, -31, 4, 'A sun-stone shrine! Turn the two owl statues (E / USE) so the light reaches the seal crystal.');
    L.talk(50, -30, 4, 'The eastern seal is lit! Now back to the Moon Door — the ferry-stone along the shore is the quick way.', { need: ['sE'] });
    { const h = H(40, -41); L.column(40, h - 0.2, -41, 1.6, 0.55, { broken: true }); L.box(41.6, h - 0.3, -40.2, 1.1, 0.9, 1.1, { m: 'dark' }); L.glyph(40, h + 2.3, -41); }
    for (const [x, z] of [[41, -27], [55, -38]]) L.brazier(x, z, true);
    // ================= the Warden's pool =================
    L.checkpoint(5, 50.5);
    L.arch(0, 6, 53.5, 0, 4, 4.4, { key: 1 });
    L.floor(0, 6.02, 58, 20, 15, { col: false, holes: 0.06 });
    for (const s of [-1, 1]) { L.column(s * 11, 6, 52, 4.2, 0.55); L.column(s * 12, 6, 61, 3.2, 0.55, { broken: true }); L.statue('turtle', s * 13.5, 6, 56, s * -1.2, 0.9); }
    L.exit(0, 6, 53.5, Math.PI, s => s.bossDone);
  },
  solve(P) { const b = P.lv.pushes[0]; b.x = -1.8; b.z = 22.2; },
};

export const ENDINGS = [
  { id: 'dawn', name: 'Dawn over the Lake', hint: 'Free the Warden — with a little friend at your side.' },
  { id: 'keeper', name: 'The Quiet Keeper', hint: 'Free the Warden... but someone small is missing.' },
  { id: 'stones', name: 'Stones in Still Water', hint: 'Shatter the Warden.' },
];
export const ENDING_TEXT = {
  dawn: ['Pip paddles out to the Warden and squeaks hello. The great stone eyes light up — it was Pip\'s guardian all along, lost in the murk.', 'Together they lift the old stairways out of the water. The Sunken Steps shine in the sunrise, and the lake begins to sing.'],
  keeper: ['The murk melts away and the Warden bows to you. But its eyes keep searching the water, as if it is missing someone small.', 'It sinks back into the pool to keep watch. Maybe someone is still waiting out there on the lake...'],
  stones: ['The Warden crumbles into quiet, mossy stones. The murk is gone and the lake is safe.', 'But no one guards the Sunken Steps now. The water lies very still.'],
};
