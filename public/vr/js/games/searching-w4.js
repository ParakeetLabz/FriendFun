// Searching — World 4: Frostspire. A frozen tower city. Nova the hacker is locked in her own lab by Prime's drones. Free her → terminals can be hacked.
const kettle = (x, y, z) => [
  { x, z: z + 3, y, w: 9, h: 5, d: 7, m: 'metal', trim: true }, { x, z: z + 3, y: y + 5, w: 6, h: 1.6, d: 5, m: 'metal' }, { x, z: z - 0.9, y: y + 1.5, w: 5, h: 2.2, d: 1.2, m: 'glass' },
  { x: x - 5.5, z: z + 3, y: y + 1, w: 2, h: 1.2, d: 5, m: 'trim' }, { x: x + 5.5, z: z + 3, y: y + 1, w: 2, h: 1.2, d: 5, m: 'trim' },
];
const lab = (x, y, z) => [ // Nova's lab: 8x8 room, door on the south (+z) side, closed by a door object
  { x, z: z - 4, y, w: 8, h: 5, d: 0.6, m: 'metal', trim: true }, { x: x - 4, z, y, w: 0.6, h: 5, d: 8, m: 'metal' }, { x: x + 4, z, y, w: 0.6, h: 5, d: 8, m: 'metal' },
  { x: x - 2.7, z: z + 4, y, w: 2.6, h: 5, d: 0.6, m: 'metal' }, { x: x + 2.7, z: z + 4, y, w: 2.6, h: 5, d: 0.6, m: 'metal' }, { x, z: z + 4, y: y + 4.2, w: 2.8, h: 0.8, d: 0.6, m: 'metal' },
  { x, z, y: y + 5, w: 8.6, h: 0.5, d: 8.6, m: 'glass', ghost: true },
];
export const W4 = {
  id: 3, name: 'Frostspire', sub: 'World 4 · The frozen city', blurb: 'A city of ice. A friend behind glass.', mood: 3, cellsNeed: 4, color: '#5a8ab0', titleAt: [0, 2, -40],
  def: {
    theme: 'ice', hearts: 7, killY: -8, extent: 90, accent: 0x9fe8ff, moteC: 0xffffff, floorY: -6,
    sky: { elev: 14, az: 200, sunColor: 0xdfeeff, sunI: 2.4, fog: 0xc8dcf0, fogD: 0.007, exposure: 0.8, hemiSky: 0xdfefff, hemiGround: 0x6a80a0, hemiI: 0.8, bloom: 0.4, turb: 2, rayleigh: 0.8 },
    planets: [{ p: [100, 70, -240], r: 26, a: 0xdfefff, b: 0x8ab0d0, bands: 3, seed: 13, atm: 0xffffff, ring: 1, tilt: 0.5 }],
    spawn: [0, 2, 4, Math.PI],
    islands: [{ x: 0, z: 0, y: 2, r: 12 }, { x: 0, z: -32, y: 2, r: 11 }, { x: 0, z: -66, y: 6, r: 12 }, { x: 0, z: -100, y: 6, r: 13 }, { x: -24, z: -50, y: 4, r: 4 }, { x: 22, z: -84, y: 9, r: 4 }],
    slabs: [{ x: 0, z: -16.5, y: 2, w: 3.4, d: 10, h: 0.8, m: 'stone' }, { x: 0, z: -84, y: 6, w: 3, d: 9, h: 0.6, m: 'stone' }],
    walls: [
      ...kettle(0, 2, 8), ...lab(0, 6, -104),
      { x: 0.5, z: -43, y: 2, w: 9, h: 6, d: 2, m: 'stone', trim: true }, // ice wall: the lift is the way up, the terminal powers it
      { x: -7, z: -60, y: 6, w: 2, h: 7, d: 2, m: 'stone', trim: true }, { x: 7, z: -60, y: 6, w: 2, h: 7, d: 2, m: 'stone', trim: true }, // spires
      { x: -9, z: -96, y: 6, w: 3, h: 3, d: 3, m: 'stone' }, { x: 9, z: -94, y: 6, w: 3, h: 3, d: 3, m: 'stone' }, { x: 6, z: -70, y: 6, w: 2.6, h: 2.4, d: 2.6, m: 'stone' },
      { x: 22, z: -86.5, y: 9, w: 3, h: 3, d: 0.8, m: 'stone', trim: true },
    ],
    panels: [
      { x: -7, y: 13, z: -60, n: '+y', w: 1.8, h: 1.8, id: 'spireL' },   // 0
      { x: 7, y: 9, z: -58.9, n: '+z', w: 1.8, h: 2.4, id: 'spireR' },   // 1
      { x: -3, y: 4.6, z: -41.9, n: '+z', w: 2.4, h: 2.8, id: 'iceWall' }, // 2
      { x: 22, y: 10.6, z: -86, n: '+z', w: 2.4, h: 2.4, id: 'perch' },  // 3
      { x: -6, y: 6, z: -78, n: '+y', w: 2, h: 2, id: 'plaza' },          // 4
    ],
    decor: { seed: 41, n: 55 },
    keep: [[0, 4, 4], [0, 8, 8], [0, -43, 6], [0, -36, 3], [-7, -60, 2], [7, -60, 2], [0, -104, 6], [0, -97, 3], [-9, -96, 3], [9, -94, 3], [6, -70, 2], [-6, -78, 2], [0, -84, 4]],
    hazards: [{ x0: -3.5, x1: 3.5, z0: -24, z1: -22, y: 2.05, kind: 'ice' }, { x0: -12, x1: -4, z0: -74, z1: -72, y: 6.05, kind: 'ice' }],
    terms: [{ id: 'lift', x: 4, y: 2, z: -38, yaw: Math.PI, need: 'any' }, { id: 'labDoor', x: 4.5, y: 6, z: -97.5, yaw: Math.PI, need: 'any' }, { id: 'bridge', x: 2.6, y: 6, z: -107.2, yaw: 0 }],
    lifts: [{ path: [[-7.6, 2, -38.6], [-2, 8.6, -53]], w: 3, d: 3, speed: 2.2, cond: 'term:lift' }],
    doors: [{ x: 0, y: 6, z: -100, w: 2.8, h: 4.2, d: 0.6, cond: 'term:labDoor & drones:guards', frame: false }],
    crates: [{ x: 3, y: 6, z: -62 }],
    pads: [{ id: 'gate', x: -3, y: 6, z: -68 }],
    beacons: [{ x: 3, y: 2, z: 2, yaw: Math.PI }, { x: 3, y: 2, z: -28, yaw: Math.PI }, { x: -3, y: 6, z: -58, yaw: Math.PI }, { x: 4, y: 6, z: -90, yaw: Math.PI }],
    cells: [{ x: -7, y: 13, z: -61.2 }, { x: 22, y: 9, z: -84 }, { x: -24, y: 4, z: -50 }, { x: 2.4, y: 6, z: -106.5 }],
    clues: [{ id: 'nova', x: -4, y: 2, z: -30 }, { id: 'key', x: 3, y: 6, z: -106 }, { id: 'neon', x: -3, y: 6, z: -92 }],
    npcs: [{ id: 'nova', name: 'Nova', x: -2.4, y: 6, z: -106, yaw: 0, talk: true, hideIf: 'recruit:nova', r: 3 }],
    drones: [{ x: 4, y: 6, z: -64, grp: 'plaza', r: 3, hp: 2 }, { x: -4, y: 6, z: -92, grp: 'guards', r: 3, hp: 2 }, { x: 5, y: 6, z: -96, grp: 'guards', r: 3, hp: 2 }],
    turrets: [{ x: -9, y: 9, z: -96, grp: 'guards', rate: 3, range: 15 }],
    jumps: [{ x: -21, y: 4, z: -50, v: 13, fwd: [3.8, 0, -1.2], cond: '' }],
    triggers: [{ id: 'arrive', x: 0, z: -12, r: 4 }, { id: 'wall', x: 0, z: -38, y: 2, r: 3.5 }, { id: 'plaza', x: 0, z: -58, y: 6, r: 4 }, { id: 'lab', x: 0, z: -90, y: 6, r: 4 }],
    exit: { x: 0, y: 6, z: -86, yaw: 0, cond: 'cells & recruit:nova' },
  },
  intro: [['Tink', 'Frostspire. Brr. My bolts are shivering.'], ['Kodo', 'Kodo likes snow. Snow is quiet.'], ['Mira', 'The trail says someone here built a key for Prime. Let\'s find out who.']],
  goal(f, O) {
    const n = O.cells.filter(c => c.got).length;
    if (!f.wallSeen) return 'Climb the frozen city — head for the ice wall';
    if (!O.terms[0].done) return 'Wake the lift terminal by the ice wall';
    if (!f.labSeen) return 'Cross the plaza to the glass lab';
    if (!f.recruit_nova) return O.doors[0].open ? 'Free whoever is locked in the lab' : 'Beat the lab guards and open the lab door';
    if (n < 4) return `Find drive cells (${n}/4)`;
    return 'Step into the jump ring in the plaza';
  },
  on: {
    start(c) { c.cine([[[15, 10, 12], [0, 3, -10]], [[0, 16, -50], [0, 6, -100]], [[3, 4.6, 9], [0, 3.4, 0]]], 5); c.sayAll(W4.intro); },
    arrive(c) { c.sayAll([['Tink', 'Careful — the shiny blue strips are ice water. Cold AND wet. Double bad.']]); },
    wall(c) { c.flag('wallSeen'); c.sayAll([['Orrin', 'A lift, frozen solid. That terminal still blinks — some terminals just need a push.']]); },
    hack_lift(c) { c.sayAll([['Tink', 'Lift online! Hop on.']]); },
    plaza(c) { c.tension(0.4); c.sayAll([['Mira', 'Spires with panels on top. And a cell up there. Classic.']]); },
    lab(c) { c.flag('labSeen'); c.tension(0.6); c.sayAll([['Tink', 'Someone is inside that glass lab! Guards out front. Zap them, then the door terminal.']]); },
    hack_labDoor(c) { c.sayAll([['Tink', 'Door unlocked!']]); },
    talk_nova(c) { c.sayAll([['Nova', 'Finally! Do you know how long I\'ve been talking to this wall? It does NOT talk back.'], ['Nova', 'I\'m Nova. Prime made me build him a key — a code that opens the Hollow Star. Then he locked me in.'], ['Orrin', 'He has my family there. Help me get in?'], ['Nova', 'I built the lock. I can build a way around it. Also, I can hack anything with a screen. Let\'s go.']], () => c.recruit('nova')); },
    hack_bridge(c) { c.sayAll([['Nova', 'See? Easy. That turned the heaters back on for the whole city. You\'re welcome, Frostspire.']]); },
    clue_nova(c) { c.sayAll([['Memory', 'A frozen poster: "MISSING — Nova, city engineer." Someone drew a smiley on it.'], ['Kodo', 'Kodo will find her.']]); },
    clue_key(c) { c.sayAll([['Memory', 'Nova\'s notes: "The Hollow Star key has two halves. Prime took one. His Herald guards the other — in the Neon Bazaar."'], ['Orrin', 'Then that\'s our next stop.']]); },
    clue_neon(c) { c.flag('coords'); c.sayAll([['Memory', 'Prime alone, by a window: "If I take his family, will mine come back?" He doesn\'t answer himself.'], ['Mira', 'He\'s not just mean. He\'s lost.']]); },
    exitOn(c) { c.sayAll([['Tink', 'Cells full! Jump ring is open in the plaza.']]); },
  },
  outro: [['Nova', 'So this is the Kettle. Who wired the drive with tape?'], ['Orrin', '…Me.'], ['Nova', 'I respect it. I hate it, but I respect it.'], ['Tink', 'Next: the Neon Bazaar. Prime\'s Herald is waiting.']],
};
