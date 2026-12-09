// Searching — World 3: Ember Dunes. Hot sand mesas. Prime's Dune Warden keeps Kodo, a gentle stone giant, asleep. Beat it, free Kodo (lift heavy crates).
const kettle = (x, y, z) => [
  { x, z: z + 3, y, w: 9, h: 5, d: 7, m: 'metal', trim: true }, { x, z: z + 3, y: y + 5, w: 6, h: 1.6, d: 5, m: 'metal' }, { x, z: z - 0.9, y: y + 1.5, w: 5, h: 2.2, d: 1.2, m: 'glass' },
  { x: x - 5.5, z: z + 3, y: y + 1, w: 2, h: 1.2, d: 5, m: 'trim' }, { x: x + 5.5, z: z + 3, y: y + 1, w: 2, h: 1.2, d: 5, m: 'trim' },
];
export const W3 = {
  id: 2, name: 'Ember Dunes', sub: 'World 3 · The burning sand', blurb: 'A giant sleeps. A warden watches.', mood: 2, cellsNeed: 4, color: '#a0522d', titleAt: [0, 2, -60],
  boss: { kind: 'warden', x: 0, y: 2, z: -100, arena: 11 },
  def: {
    theme: 'dunes', hearts: 7, killY: -6, extent: 90, accent: 0xffa040, moteC: 0xffd8a0, floorY: -4,
    sky: { elev: 18, az: 230, sunColor: 0xffc890, sunI: 3.0, fog: 0xe8b080, fogD: 0.005, exposure: 0.62, hemiSky: 0xffd8b0, hemiGround: 0x8a5030, hemiI: 0.6, bloom: 0.35, turb: 10, rayleigh: 3 },
    planets: [{ p: [-150, 60, -230], r: 30, a: 0xffb070, b: 0xa04a20, bands: 5, seed: 9, atm: 0xffc890, tilt: 0.2 }, { p: [90, 110, -260], r: 8, a: 0xffe0b0, b: 0xc08040, seed: 2 }],
    spawn: [0, 2, 4, Math.PI],
    islands: [{ x: 0, z: 0, y: 2, r: 12 }, { x: 0, z: -30, y: 2, r: 10 }, { x: 0, z: -58, y: 10, r: 9 }, { x: 0, z: -97, y: 2, r: 18 }, { x: 26, z: -40, y: 6, r: 5 }, { x: -28, z: -70, y: 4, r: 6 }],
    slabs: [
      { x: 0, z: -16, y: 2, w: 3.4, d: 9, h: 0.8, m: 'wood' },
      { x: 6, z: -68.5, y: 9, w: 3, d: 4, h: 0.8, m: 'wood' }, { x: 6, z: -72.2, y: 7.4, w: 3, d: 3.6, h: 0.8, m: 'wood' }, { x: 6, z: -75.6, y: 5.6, w: 3, d: 3.4, h: 0.8, m: 'wood' }, { x: 6, z: -78.8, y: 3.8, w: 3, d: 3.2, h: 0.8, m: 'wood' },
    ],
    walls: [
      ...kettle(0, 2, 8),
      { x: 0, z: -38.5, y: 2, w: 9, h: 9, d: 3, m: 'rock', trim: true },                 // mesa cliff with a rift panel
      { x: 10, z: -24, y: 2, w: 3, h: 4, d: 3, m: 'rock', trim: true },                  // high rock (jump pad)
      { x: -6, z: -28, y: 2, w: 2.4, h: 3, d: 2.4, m: 'rock' },
      { x: -13, z: -92, y: 2, w: 4, h: 8, d: 4, m: 'rock', trim: true }, { x: 13, z: -92, y: 2, w: 4, h: 8, d: 4, m: 'rock', trim: true }, // generator pillars
      { x: -1, z: -82, y: 2, w: 6, h: 4, d: 1, m: 'rock', trim: true },                  // arena wall with ground panel
      { x: -8, z: -104, y: 2, w: 2.4, h: 2.6, d: 2.4, m: 'rock' }, { x: 9, z: -100, y: 2, w: 2.4, h: 2.6, d: 2.4, m: 'rock' }, // cover
      { x: 9, z: -110.5, y: 2, w: 7.2, h: 5, d: 1, m: 'stone', trim: true }, { x: 4.6, z: -113, y: 2, w: 1, h: 5, d: 6, m: 'stone' }, { x: 13.4, z: -113, y: 2, w: 1, h: 5, d: 6, m: 'stone' }, { x: 9, z: -115.8, y: 2, w: 9.8, h: 5, d: 1, m: 'stone' }, // vault
      { x: 0, z: -114, y: 2, w: 1.2, h: 5, d: 1.2, m: 'metal', trim: true }, { x: -5, z: -114, y: 2, w: 1.2, h: 5, d: 1.2, m: 'metal', trim: true }, // Kodo's chain posts
    ],
    panels: [
      { x: 0, y: 4, z: -37, n: '+z', w: 2.6, h: 3, id: 'cliff' },          // 0
      { x: 0, y: 10, z: -53, n: '+y', w: 2.4, h: 2.4, id: 'mesaTop' },     // 1
      { x: -1, y: 3.7, z: -82.5, n: '-z', w: 2.6, h: 3, id: 'arenaWall' }, // 2
      { x: -12.6, y: 10, z: -91.2, n: '+y', w: 1.8, h: 1.8, id: 'genL' },  // 3
      { x: 12.6, y: 10, z: -91.2, n: '+y', w: 1.8, h: 1.8, id: 'genR' },   // 4
    ],
    decor: { seed: 31, n: 55 },
    keep: [[0, 4, 4], [0, 8, 8], [6, -26, 2], [0, -36, 3], [0, -53, 3], [-1, -84, 3], [0, -97, 9], [-13, -92, 3], [13, -92, 3], [9, -113, 6], [-2.5, -113, 4], [-8, -104, 2], [9, -100, 2], [-7, -106, 2], [8, -106, 2]],
    pads: [{ id: 'vault', x: 6, y: 2, z: -105, heavy: true }],
    doors: [{ x: 9, y: 2, z: -110.5, w: 2.4, h: 4.6, d: 0.6, cond: 'pad:vault', frame: false }],
    crates: [{ x: -4, y: 2, z: -25, heavy: true }, { x: -7, y: 2, z: -108, heavy: true }],
    jumps: [{ x: 6, y: 2, z: -25, v: 14, fwd: [4, 0, 0.8] }],
    beacons: [{ x: 3, y: 2, z: 2, yaw: Math.PI }, { x: 4, y: 2, z: -33, yaw: Math.PI }, { x: -3, y: 10, z: -60, yaw: Math.PI }, { x: 8, y: 2, z: -85, yaw: Math.PI }],
    cells: [{ x: 3, y: 10, z: -62 }, { x: 10, y: 6, z: -24 }, { x: -2.5, y: 2, z: -111 }, { x: 9, y: 2, z: -113.5 }],
    clues: [{ id: 'warden', x: 4, y: 2, z: -28 }, { id: 'sleep', x: -4, y: 10, z: -56 }, { id: 'ice', x: -6, y: 2, z: -110 }],
    npcs: [{ id: 'kodo', name: 'Kodo', x: -2.5, y: 2, z: -113.4, yaw: 0, talk: true, pose: 'sad', hideIf: 'recruit:kodo', r: 3.2 }],
    turrets: [{ x: -13.6, y: 10, z: -92.8, grp: 'gen', hp: 1, rate: 3.4, range: 18 }, { x: 13.6, y: 10, z: -92.8, grp: 'gen', hp: 1, rate: 3.4, range: 18 }],
    drones: [{ x: 3, y: 2, z: -58, grp: 'mesa', r: 3, hp: 2 }],
    triggers: [
      { id: 'arrive', x: 0, z: -12, r: 4 }, { id: 'heavy', x: -4, z: -25, y: 2, r: 2.6 }, { id: 'cliff', x: 0, z: -34, y: 2, r: 3 }, { id: 'mesa', x: 0, z: -53, y: 10, r: 3 },
      { id: 'arena', x: 6, z: -84, y: 2, r: 4 },
    ],
    exit: { x: -2.5, y: 2, z: -108, yaw: 0, cond: 'cells & recruit:kodo' },
  },
  intro: [['Tink', 'Ember Dunes. Temperature: toasty. Prime\'s trail is warm — like, actually warm.'], ['Mira', 'Sand everywhere. I miss water already.']],
  goal(f, O) {
    const n = O.cells.filter(c => c.got).length;
    if (!f.bossSeen) return 'Cross the mesas — follow the trail north';
    if (!f.bossDown) return f.bossShield ? 'Rift up to the two glowing generators and zap them' : 'Beat the Dune Warden — jump its shockwaves, zap its core';
    if (!f.recruit_kodo) return 'Wake Kodo, the stone giant';
    if (n < 4) return `Find drive cells (${n}/4) — Kodo can lift the heavy crates now`;
    return 'Step into the jump ring by Kodo\'s posts';
  },
  on: {
    start(c) { c.cine([[[16, 9, 12], [0, 3, -10]], [[0, 14, -40], [0, 4, -97]], [[3, 4.6, 9], [0, 3.4, 0]]], 5); c.sayAll(W3.intro); },
    arrive(c) { c.sayAll([['Tink', 'Look how far the mesas go. And something huge stomping in the distance. I am not scared. My fan is just loud.']]); },
    heavy(c) { if (!c.f.recruit_kodo) c.sayAll([['Orrin', 'Too heavy. We\'ll need someone strong for crates like this.']]); },
    cliff(c) { c.sayAll([['Mira', 'Panel on the cliff, panel on the high mesa. You know the drill, Doc.']]); },
    mesa(c) { c.tension(0.4); },
    clue_warden(c) { c.sayAll([['Memory', 'Prime\'s voice: "Warden, keep the giant asleep. Giants are loyal. I cannot have a loyal friend standing beside HIM."'], ['Orrin', 'He\'s afraid of me making friends. Interesting.']]); },
    clue_sleep(c) { c.sayAll([['Memory', 'A tiny song plays — a lullaby Elin used to hum. Prime hums it too, alone, off-key.'], ['Tink', 'He remembers it. Maybe part of him still feels things.']]); },
    clue_ice(c) { c.flag('coords'); c.sayAll([['Memory', 'Rift trail: Frostspire — a frozen tower city. Prime went to fetch something he called "the key to the Hollow Star".'], ['Orrin', 'The Hollow Star. That\'s where he\'s keeping them. I can feel it.']]); },
    arena(c) { if (c.f.bossSeen) return; c.flag('bossSeen'); c.cine([[[8, 8, -78], [0, 6, -100]], [[4, 5, -86], [0, 7, -100]]], 4); c.startBoss();
      c.sayAll([['Tink', 'THAT is the Dune Warden. It is very big and I am very small.'], ['Mira', 'It slams the ground — jump the rings! When its chest opens, zap the glowing core!']]); },
    bossPhase(c) { c.flag('bossShield'); c.sayAll([['Tink', 'It put up a shield! It\'s drawing power from those two generators on the pillars!'], ['Orrin', 'Rift up there and zap them. Ground panel… pillar top… go!']]); },
    bossStagger(c) { c.flag('bossShield', false); c.sayAll([['Mira', 'Shield\'s down! Hit the core!']]); },
    bossDown(c) { c.flag('bossDown'); c.tension(0); c.mood(2); c.cine([[[6, 6, -92], [0, 3, -100]]], 3.5); c.sayAll([['Tink', 'It… went to sleep. Zzz. Machines need naps too.'], ['Kodo', '(a deep rumble) …Is… the loud one… gone?']]); },
    talk_kodo(c) {
      if (!c.f.bossDown) { c.sayAll([['Kodo', '…so… sleepy… the warden… hums… and hums…'], ['Tink', 'The Warden is keeping him asleep. We have to beat it first!']]); return; }
      c.sayAll([['Kodo', 'You woke Kodo. Kodo is grateful. Kodo is also hungry. But mostly grateful.'], ['Orrin', 'Want to come with us? We\'re chasing the one who chained you.'], ['Kodo', 'Kodo comes. Kodo carries heavy things. Kodo is VERY good at heavy things.']], () => c.recruit('kodo'));
    },
    exitOn(c) { c.sayAll([['Tink', 'Cells full! The jump ring is open by Kodo\'s old posts.']]); },
  },
  outro: [['Kodo', 'The ship is small. Kodo will sit very still.'], ['Mira', 'You\'re sitting on my foot.'], ['Kodo', '…Kodo will sit very still somewhere else.'], ['Tink', 'Next: Frostspire. Bring a scarf. Orrin already has one.']],
};
