// Searching — World 1: Hollowmere (Orrin's home sky-garden at dusk). Wake Tink, find the Rift Pistol, learn rifts, power the jump drive.
// Level data + story script. Coordinates: islands y = top surface; walls y = bottom; slabs y = top.

const house = (x, z) => [ // Orrin's garden workshop: three walls + roof beams, open to the south
  { x, z: z - 4, y: 0, w: 10, h: 4.2, d: 0.6, m: 'wood', trim: true }, { x: x - 5, z, y: 0, w: 0.6, h: 4.2, d: 8, m: 'wood', trim: true }, { x: x + 5, z, y: 0, w: 0.6, h: 4.2, d: 8, m: 'wood', trim: true },
  { x, z, y: 4.2, w: 11, h: 0.4, d: 9, m: 'trim', ghost: true }, { x: x - 3.4, z: z + 3.7, y: 0, w: 0.4, h: 4.2, d: 0.4, m: 'wood' }, { x: x + 3.4, z: z + 3.7, y: 0, w: 0.4, h: 4.2, d: 0.4, m: 'wood' },
  { x: x - 2, z: z - 2.6, y: 0, w: 3.2, h: 1.0, d: 1.4, m: 'wood' }, // workbench
  { x: x + 3, z: z - 3, y: 0, w: 1.4, h: 2.4, d: 1.4, m: 'metal' }, { x: x - 4, z: z + 1, y: 0, w: 1, h: 2, d: 2.6, m: 'wood' },
];
const gazebo = (x, z) => { const o = []; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; o.push({ x: x + Math.cos(a) * 3.2, z: z + Math.sin(a) * 3.2, y: 0, w: 0.35, h: 3.2, round: true, m: 'stone' }); } o.push({ x, z, y: 3.2, w: 7.4, h: 0.35, round: true, m: 'trim', ghost: true }); o.push({ x, z, y: 0, w: 1.6, h: 0.6, round: true, m: 'stone' }); return o; };
const kettle = (x, y, z) => [ // the Kettle — Orrin's round little ship, docked on the far island
  { x, z: z - 3, y, w: 9, h: 5, d: 7, m: 'metal', trim: true }, { x, z: z - 3, y: y + 5, w: 6, h: 1.6, d: 5, m: 'metal' }, { x, z: z + 1.2, y: y + 1.5, w: 5, h: 2.2, d: 1.4, m: 'glass' },
  { x: x - 5.5, z: z - 3, y: y + 1, w: 2, h: 1.2, d: 5, m: 'trim' }, { x: x + 5.5, z: z - 3, y: y + 1, w: 2, h: 1.2, d: 5, m: 'trim' }, { x, z: z - 7, y: y + 1.5, w: 3, h: 2, d: 1.2, m: 'glow', ghost: true },
];

export const W1 = {
  id: 0, name: 'Hollowmere', sub: 'World 1 · Home', blurb: 'The sky-garden where it all began.', mood: 0, cellsNeed: 4,
  def: {
    theme: 'garden', hearts: 6, killY: -14, extent: 90, cx: 0, cz: -70, accent: 0x3ab8ff, moteC: 0xffd8a0,
    sky: { elev: 5, az: 200, sunColor: 0xffb070, sunI: 2.4, fog: 0xe0a080, fogD: 0.0065, exposure: 0.92, hemiSky: 0xffc8a8, hemiGround: 0x4a3028, bloom: 0.55 },
    planets: [{ p: [-160, 70, -260], r: 26, a: 0xf0b080, b: 0xa05a3a, bands: 3, seed: 3, atm: 0xffc890, ring: 1, tilt: 0.4 }, { p: [140, 95, -180], r: 9, a: 0xd8d0ff, b: 0x8a7ab8, seed: 8, atm: 0xc8b8ff }],
    spawn: [0, 0, 8, Math.PI],
    islands: [
      { x: 0, z: 0, y: 0, r: 14 },                 // home
      { x: 0, z: -36, y: 2, r: 12 },               // lab
      { x: 0, z: -64, y: 10, r: 11 },              // crate court
      { x: 0, z: -96, y: 10, r: 12 },              // watch garden (drones)
      { x: 0, z: -126, y: 2, r: 12 },              // low meadow
      { x: 0, z: -152, y: 10, r: 14 },             // the dock (Kettle)
      { x: 26, z: 4, y: -3, r: 5, noDecor: false }, { x: -24, z: -20, y: 5, r: 4 }, { x: 22, z: -84, y: 14, r: 4 }, // scenery islets
    ],
    slabs: [
      { x: 0, z: -14.6, y: 0, w: 3.4, d: 2.2, h: 0.8, m: 'wood' },      // broken bridge stub (home side)
      { x: 0, z: -23, y: 2, w: 3.4, d: 2.2, h: 0.8, m: 'wood' },        // broken bridge stub (lab side)
      { x: 0, z: -52, y: 12, w: 3.2, d: 6, h: 0.8, m: 'wood' },         // wall top → crate court
      { x: 0, z: -55.4, y: 10.8, w: 3.2, d: 1.6, h: 0.6, m: 'wood' },
      { x: 0, z: -79.5, y: 10, w: 3.4, d: 11, h: 0.8, m: 'wood' },         // court → watch garden
      { x: 0, z: -111.5, y: 10, w: 3.2, d: 7, h: 0.8, m: 'wood' },        // runway that ends over the meadow
      // stairs back up from the meadow to the runway (if you miss the drop)
      { x: 8, z: -116, y: 3.6, w: 2.4, d: 2.4 }, { x: 10, z: -112, y: 5.2, w: 2.4, d: 2.4 }, { x: 9, z: -108, y: 6.8, w: 2.4, d: 2.4 }, { x: 6, z: -105, y: 8.4, w: 2.4, d: 2.4 },
    ],
    walls: [
      ...house(-4, -4), ...gazebo(7, 5),
      { x: 0, z: -46, y: 2, w: 16, h: 10, d: 6, m: 'stone', trim: true },              // the lab cliff-wall (top y=12)
      { x: -4.9, z: -48.6, y: 12, w: 6.2, h: 1.0, d: 0.8, m: 'stone' }, { x: 4.9, z: -48.6, y: 12, w: 6.2, h: 1.0, d: 0.8, m: 'stone' }, // easy mode: low rails on top of the lab wall (gap in the middle = path on)
      { x: -7.6, z: -46, y: 12, w: 0.8, h: 1.0, d: 5.4, m: 'stone' }, { x: 7.6, z: -46, y: 12, w: 0.8, h: 1.0, d: 5.4, m: 'stone' },
      { x: -7, z: -32, y: 2, w: 4, h: 3, d: 4, m: 'stone' }, { x: 7.5, z: -34, y: 2, w: 2.4, h: 4, d: 2.4, m: 'metal', trim: true }, // lab clutter
      { x: 0, z: -36, y: 2, w: 1.6, h: 1.1, d: 1.6, m: 'metal', trim: true },          // pistol pedestal
      { x: -6, z: -66, y: 10, w: 5, h: 3, d: 5, m: 'stone', trim: true },              // crate pillar (top y=13)
      { x: -8, z: -66, y: 13, w: 1, h: 3, d: 4, m: 'stone' },                          // stub on the pillar (panel faces +x)
      { x: 6, z: -70, y: 10, w: 6, h: 4, d: 1, m: 'stone', trim: true },               // low wall with panel facing +z
      { x: -5.6, z: -74.5, y: 10, w: 7.2, h: 5, d: 1, m: 'stone', trim: true }, { x: 5.6, z: -74.5, y: 10, w: 7.2, h: 5, d: 1, m: 'stone', trim: true }, // court gate walls
      { x: -5.6, z: -106.5, y: 10, w: 7.2, h: 5, d: 1, m: 'stone', trim: true }, { x: 5.6, z: -106.5, y: 10, w: 7.2, h: 5, d: 1, m: 'stone', trim: true }, // garden gate walls
      { x: -7, z: -92, y: 10, w: 2, h: 2.6, d: 6, m: 'stone' }, { x: 7, z: -98, y: 10, w: 2, h: 2.6, d: 6, m: 'stone' }, // cover in the watch garden
      ...kettle(0, 10, -160),
    ],
    panels: [
      { x: -4, y: 3.5, z: -43, n: '+z', w: 2.6, h: 3, id: 'labA' },     // 0: lab wall, ground level
      { x: 3, y: 12, z: -46, n: '+y', w: 2.2, h: 2.2, id: 'labTop' },   // 1: floor on top of the lab wall
      { x: 6, y: 11.5, z: -69.5, n: '+z', w: 2.6, h: 2.8, id: 'courtA' },// 2: low wall in the court
      { x: -7.5, y: 14.5, z: -66, n: '+x', w: 2.6, h: 2.6, id: 'pillar' },// 3: stub on top of the crate pillar
      { x: 0, y: 2, z: -116.8, n: '+y', w: 3.2, h: 3.4, id: 'pit' },     // 4: meadow floor under the runway end
      { x: 0, y: 2, z: -136.4, n: '+y', w: 2.2, h: 2.2, id: 'fling' },   // 5: meadow floor by the dock cliff
    ],
    decor: { seed: 11, n: 70 },
    keep: [[0, 8, 3], [-4, -4, 7], [7, 5, 5], [0, -36, 3], [3, -11, 2], [0, -14, 3], [0, -23, 3], [0, -64, 6], [0, -96, 5], [0, -118, 3], [0, -136, 3], [0, -152, 8], [0, -160, 8], [5, -62, 2], [6, -68, 3]],
    pads: [{ id: 'bridge', x: 3, y: 0, z: -10, sticky: true }, { id: 'court', x: 4, y: 10, z: -61 }],
    lifts: [{ path: [[0, 0, -17.2], [0, 2, -20.4]], w: 3.2, d: 3, speed: 1.6, cond: 'pad:bridge' }],
    doors: [{ x: 0, y: 10, z: -74.5, w: 4, h: 4.6, d: 0.6, cond: 'pad:court', frame: false }, { x: 0, y: 10, z: -106.5, w: 4, h: 4.6, d: 0.6, cond: 'drones:scouts', frame: false }],
    crates: [{ x: -6.2, y: 13, z: -67.6 }],
    beacons: [{ x: -2, y: 0, z: 9, yaw: Math.PI }, { x: 5, y: 2, z: -30, yaw: Math.PI }, { x: -4, y: 10, z: -58, yaw: Math.PI }, { x: 3, y: 10, z: -87, yaw: Math.PI }, { x: -5, y: 2, z: -124, yaw: Math.PI }, { x: 6, y: 10, z: -145, yaw: Math.PI }],
    cells: [{ x: -4, y: 12, z: -47 }, { x: 0, y: 10, z: -77.5 }, { x: 0, y: 10, z: -110 }, { x: 6, y: 10, z: -150 }],
    clues: [{ id: 'night', x: 4, y: 0, z: -1.5 }, { id: 'scout', x: -5, y: 10, z: -101 }, { id: 'coords', x: -6, y: 10, z: -150 }],
    npcs: [
      { id: 'elin', echo: true, kid: false, x: 6.2, y: 0, z: 5.6, yaw: -2.2, cond: 'flag:flash', hideIf: 'flag:flashDone' },
      { id: 'wren', echo: true, kid: true, x: 7.8, y: 0, z: 4.2, yaw: -2.4, cond: 'flag:flash', hideIf: 'flag:flashDone' },
    ],
    drones: [{ x: -3, y: 10, z: -96, grp: 'scouts', r: 4, hp: 1, aggro: 7 }, { x: 4, y: 10, z: -100, grp: 'scouts', r: 3.5, hp: 1, aggro: 7 }],
    triggers: [
      { id: 'tink', x: -6, z: -6.4, r: 2.6 },
      { id: 'pistol', x: 0, z: -36, y: 2, r: 2.9, cond: 'flag:tink' },
      { id: 'labWall', x: -2, z: -40.5, y: 2, r: 4, cond: 'flag:pistol' },
      { id: 'top', x: 0, z: -47, y: 12, r: 4 },
      { id: 'court', x: 0, z: -58, y: 10, r: 3 },
      { id: 'garden', x: 0, z: -86, y: 10, r: 3 },
      { id: 'runway', x: 0, z: -112, y: 10, r: 2.4 },
      { id: 'meadow', x: 0, z: -126, y: 2, r: 8 },
      { id: 'dock', x: 0, z: -146, y: 10, r: 5 },
    ],
    exit: { x: 0, y: 10, z: -153, yaw: 0, cond: 'cells & flag:pistol' },
  },
  intro: [
    ['', 'Hollowmere drifts above the clouds. It is quiet here now. Too quiet.'],
    ['Orrin', 'One year. One year since the violet light. I kept the garden exactly how they left it.'],
    ['Orrin', 'Tonight the jump drive is ready. I just need my old helper… and a little courage.'],
  ],
  goal(f, O) {
    if (!f.tink) return 'Wake up Tink in the workshop';
    if (!O.clues[0].got) return 'Play the holo-memory by the workshop';
    if (!f.pistol) return O.pads[0].on ? 'Ride the lift to the lab and grab the Rift Pistol' : 'Step on the glowing pad to fix the bridge';
    const n = O.cells.filter(c => c.got).length;
    if (n < 4) return `Find drive cells for the jump drive (${n}/4)`;
    return 'The drive is charged — step into the ring at the Kettle';
  },
  on: {
    start(c) { c.cine([[[12, 5, 18], [0, 1.5, 0]], [[-6, 3, 10], [-4, 1.6, -4]], [[4, 2.6, 9], [0, 1.4, 0]]], 5.5); c.sayAll(W1.intro); },
    tink(c) {
      c.flag('tink'); c.tink(true); c.sfx('part'); c.burst([-6, 1.4, -6.6], 0x7fd8ff);
      c.sayAll([['Orrin', 'Come on, old friend… one more spark.'], ['Tink', '*bzzt* …BOOT COMPLETE! Orrin! You look tired. Also you missed a bolt.'], ['Orrin', 'Ha. I missed you too, Tink. We\'re going after them.'], ['Tink', 'Then you need me. Press [SCAN] and I will point at whatever matters!']]);
    },
    clue_night(c) { // the flashback — told softly, nobody gets hurt on screen
      c.flag('flash'); c.mood(0, 0.2);
      c.cine([[[12, 3.5, 13], [7, 1.6, 5]], [[9.5, 2.2, 9], [7, 1.4, 5]]], 13, { dim: true, flash: true });
      c.sayAll([
        ['Memory', 'One year ago. The lamps were just coming on.'],
        ['Elin', 'Orrin! Come see — Wren grew a lamp-flower all by herself.'],
        ['Wren', 'It glows orange like your scarf, Dad! Can we name it Sparky?'],
        ['Memory', 'Then the air went cold. A violet rift opened over the garden.'],
        ['Memory', 'A man stepped out. Violet armor. A cold white visor. And when he spoke… it was my own voice.'],
        ['Vale Prime', 'I lost my family in my world, Orrin. I will not lose them again. They come with me.'],
        ['Memory', 'I ran. I was too slow. The rift snapped shut — and Elin and Wren were gone.'],
        ['Orrin', 'He is me, from somewhere else. Somewhere colder. And I am going to find him.'],
      ], () => { c.flag('flashDone'); c.mood(0); c.objective(); });
    },
    pistol(c) {
      c.flag('pistol'); c.flag('zap'); c.sfx('charge'); c.burst([0, 3.8, -36], 0xff8a2a); c.hidePedestalPistol();
      c.sayAll([['Orrin', 'The Rift Pistol. Orange on one side, violet on the other.'], ['Tink', 'Rifts only stick to the WHITE hex panels. Make one orange, one violet — then walk in!'], ['Tink', c.touch ? 'Tap RIFT A and RIFT B to shoot. ZAP knocks out drones.' : 'Left click = orange rift. Right click = violet rift. Q = zap bolt.']]);
    },
    labWall(c) { c.sayAll([['Tink', 'That wall is way too tall! Shoot one rift at the white panel on the wall in front of you.'], ['Tink', 'Then look UP: see the bouncing arrow above the top of the wall? Aim at the arrow — the other rift snaps onto the panel up there. Then walk into the wall panel!']]); },
    top(c) { c.sayAll([['Tink', 'WHEE! You came out of the floor rift like a cork. Physics is fun.']]); },
    court(c) { c.sayAll([['Tink', 'The gate opens if something heavy sits on that pad. Like… the crate up on that pillar?'], ['Orrin', 'Rifts can carry more than me. Press [E] to grab it.']]); },
    garden(c) { c.tension(0.6); c.sayAll([['Tink', 'Uh-oh. Violet drones. Those are PRIME\'S scouts!'], ['Orrin', 'They\'ve been watching the house. Zap them — they just power down and nap.']]); },
    runway(c) { c.sayAll([['Tink', 'A floor panel below us, and one by the far cliff. Drop INTO a floor rift from high up — you fly out the other one just as fast!']]); },
    meadow(c) { if (!c.f.meadowSaid) { c.flag('meadowSaid'); c.sayAll([['Tink', 'Missed it? No problem — the steps lead back up.']]); } },
    dock(c) { c.prime([0, 10, -157], 0, true); c.sayAll([['Vale Prime', 'You built a jump drive. How… sweet. You will never catch me, Orrin.'], ['Orrin', 'Watch me.'], ['Tink', 'His hologram left a trail! Grab the coordinates on the holo-memory.']], () => c.primeHide()); },
    clue_scout(c) { c.sayAll([['Memory', 'A scout drone\'s log: "Target world Hollowmere. Prime watches the father. He must not follow."'], ['Orrin', 'So he expected me. Good. Let him worry.']]); },
    clue_coords(c) { c.flag('coords'); c.sayAll([['Memory', 'Prime\'s rift trail: first stop — Glasswater Reef, a sea of crystal islands.'], ['Tink', 'Someone there is hiding from his drones. Maybe a new friend for the crew!']]); },
    droneDown(c, d) { if (c.O.drones.every(q => q.down) && !c.f.scoutsDown) { c.flag('scoutsDown'); c.tension(0); c.sayAll([['Tink', 'Both scouts are snoozing. The gate is open!']]); } },
    exitOn(c) { c.sayAll([['Tink', 'All four cells! The jump drive is charged — the ring by the Kettle is glowing!']]); },
  },
  outro: [['Orrin', 'Elin. Wren. Hold on. I\'m coming.'], ['Tink', 'Course plotted: Glasswater Reef. Buckle up, buttercup!']],
};
