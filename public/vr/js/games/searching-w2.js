// Searching — World 2: Glasswater Reef. A sea of crystal islands. Light the lighthouse, meet Mira the diver-scout (double jump), follow Prime's trail.
const kettle = (x, y, z) => [
  { x, z: z + 3, y, w: 9, h: 5, d: 7, m: 'metal', trim: true }, { x, z: z + 3, y: y + 5, w: 6, h: 1.6, d: 5, m: 'metal' }, { x, z: z - 0.9, y: y + 1.5, w: 5, h: 2.2, d: 1.2, m: 'glass' },
  { x: x - 5.5, z: z + 3, y: y + 1, w: 2, h: 1.2, d: 5, m: 'trim' }, { x: x + 5.5, z: z + 3, y: y + 1, w: 2, h: 1.2, d: 5, m: 'trim' },
];
const tower = (x, y, z) => [ // the reef lighthouse: hollow, doorway on the south side
  { x, z: z - 2.75, y, w: 6, h: 12, d: 0.5, m: 'stone', trim: true }, { x: x - 2.75, z, y, w: 0.5, h: 12, d: 6, m: 'stone' }, { x: x + 2.75, z, y, w: 0.5, h: 12, d: 6, m: 'stone' },
  { x: x - 2, z: z + 2.75, y, w: 2, h: 12, d: 0.5, m: 'stone' }, { x: x + 2, z: z + 2.75, y, w: 2, h: 12, d: 0.5, m: 'stone' }, { x, z: z + 2.75, y: y + 4.6, w: 2, h: 7.4, d: 0.5, m: 'stone' },
  { x, z, y: y + 12, w: 3, h: 1.6, d: 3, m: 'glass', ghost: true }, { x, z, y: y + 13.6, w: 3.4, h: 0.4, d: 3.4, m: 'glow', ghost: true },
];
export const W2 = {
  id: 1, name: 'Glasswater Reef', sub: 'World 2 · The crystal sea', blurb: 'Light the lighthouse. Find a friend.', mood: 1, cellsNeed: 4, color: '#1c6f8a', titleAt: [0, 2, -30],
  def: {
    theme: 'reef', hearts: 6, killY: -7, extent: 80, accent: 0x2ad8e8, moteC: 0xbff8ff, floorY: -5,
    sky: { elev: 32, az: 160, sunColor: 0xfff2dc, sunI: 2.8, fog: 0xa8e0f0, fogD: 0.006, exposure: 0.95, hemiSky: 0xbfe8ff, hemiGround: 0x2a6a7a, hemiI: 0.8, bloom: 0.45, rayleigh: 1.4, turb: 4 },
    planets: [{ p: [120, 80, -240], r: 22, a: 0xbfe8ff, b: 0x6aa8c8, bands: 4, seed: 5, atm: 0xdff4ff, ring: 1, tilt: -0.3 }],
    spawn: [0, 2, 4, Math.PI],
    islands: [
      { x: 0, z: 0, y: 2, r: 12 }, { x: 0, z: -30, y: 2, r: 10 }, { x: 0, z: -66, y: 4, r: 12 }, { x: 19, z: -62, y: 8, r: 3.5 }, { x: 0, z: -100, y: 10, r: 12 },
      { x: -26, z: -40, y: 0, r: 5 }, { x: 28, z: -20, y: 1, r: 4 }, { x: -24, z: -96, y: 6, r: 4 },
    ],
    slabs: [{ x: 0, z: -16, y: 2, w: 3.4, d: 9, h: 0.8, m: 'wood' }, { x: 0, z: -70, y: 16, w: 6.4, d: 6.4, h: 0.5, m: 'stone' }],
    walls: [
      ...kettle(0, 2, 8), ...tower(0, 4, -70),
      { x: 8.5, z: -66, y: 4, w: 1, h: 4, d: 3, m: 'stone', trim: true }, { x: 21.8, z: -62, y: 8, w: 0.8, h: 4, d: 3, m: 'stone', trim: true },
      { x: 0, z: -81, y: -6, w: 2.6, h: 12.5, d: 2.6, m: 'stone', trim: true }, { x: 0, z: -84, y: -6, w: 2.6, h: 14.6, d: 2.6, m: 'stone', trim: true }, // double-jump pillars
      { x: -8, z: -108, y: 10, w: 3, h: 8, d: 3, m: 'stone', trim: true }, { x: 6, z: -110, y: 10, w: 5, h: 4, d: 1, m: 'stone', trim: true },
      { x: -6.5, z: -38.6, y: 2, w: 3, h: 2.2, d: 1.2, m: 'stone' }, { x: 6, z: -96, y: 10, w: 2, h: 2.6, d: 5, m: 'stone' }, // cover
    ],
    panels: [
      { x: -3.0, y: 6, z: -70, n: '-x', w: 2.6, h: 3, id: 'towerSide' },   // 0
      { x: -2.1, y: 16, z: -68.1, n: '+y', w: 1.8, h: 1.8, id: 'roof' },    // 1
      { x: 9, y: 5.6, z: -66, n: '+x', w: 2.6, h: 2.6, id: 'stubD' },     // 2
      { x: 21.4, y: 9.6, z: -62, n: '-x', w: 2.6, h: 2.6, id: 'stubE' },    // 3
      { x: 6, y: 11.6, z: -109.5, n: '+z', w: 2.6, h: 2.8, id: 'reefWall' },// 4
      { x: -8, y: 18, z: -108, n: '+y', w: 2.2, h: 2.2, id: 'spire' },      // 5
    ],
    decor: { seed: 21, n: 60 },
    keep: [[0, 4, 4], [0, 8, 8], [-6.5, -38.6, 3], [-5, -36, 2], [0, -70, 6], [-6, -62, 2], [6, -62, 2], [-7, -68, 2], [8.5, -66, 3], [0, -100, 4], [-8, -108, 3], [6, -110, 3], [-1, -109, 3]],
    pads: [{ id: 'l1', x: -6, y: 4, z: -61 }, { id: 'l2', x: 6, y: 4, z: -61 }],
    lifts: [{ path: [[0, 2, -42], [0, 4, -52.2]], w: 3, d: 3, speed: 2 }],
    doors: [{ x: 0, y: 4, z: -67.25, w: 2, h: 4.6, d: 0.5, cond: 'pad:l1 & pad:l2', frame: false }],
    crates: [{ x: -7.5, y: 4, z: -69 }, { x: 18, y: 8, z: -61 }],
    beacons: [{ x: 3, y: 2, z: 2, yaw: Math.PI }, { x: 4, y: 2, z: -26, yaw: Math.PI }, { x: -3, y: 4, z: -57, yaw: Math.PI }, { x: 3, y: 10, z: -91, yaw: Math.PI }],
    cells: [{ x: 1.4, y: 16, z: -71.2 }, { x: 1.2, y: 4, z: -71.4 }, { x: 5, y: 10, z: -103 }, { x: -7.1, y: 18, z: -107.1 }],
    clues: [{ id: 'trail', x: -4, y: 2, z: -24 }, { id: 'wake', x: -5, y: 10, z: -97 }, { id: 'giant', x: 5, y: 2, z: -33 }],
    npcs: [
      { id: 'mira', name: 'Mira', x: -5, y: 2, z: -36, yaw: 0.4, talk: true, hideIf: 'flag:lamp' },
      { id: 'mira2', name: 'Mira', x: -2.5, y: 4, z: -62, yaw: 0, talk: true, recruit: 'mira', cond: 'flag:lamp', hideIf: 'recruit:mira' },
    ],
    drones: [{ x: 6, y: 4, z: -72, grp: 'tower', r: 3, hp: 2 }, { x: -4, y: 10, z: -102, grp: 'reef', r: 4, hp: 2 }, { x: 5, y: 10, z: -98, grp: 'reef', r: 3, hp: 2 }],
    turrets: [{ x: -9, y: 4, z: -75, grp: 'tower', rate: 3, range: 15 }, { x: 8, y: 10, z: -106, grp: 'reef', rate: 3, range: 15 }],
    triggers: [
      { id: 'arrive', x: 0, z: -12, r: 4 }, { id: 'lagoon', x: 0, z: -39, r: 3 }, { id: 'tower', x: 0, z: -57, y: 4, r: 4 }, { id: 'lamp', x: 0, z: -70, y: 4, r: 1.6 },
      { id: 'pillars', x: 0, z: -77.5, y: 4, r: 3 }, { id: 'reef', x: 0, z: -90, y: 10, r: 3 },
    ],
    exit: { x: -1, y: 10, z: -109, yaw: 0, cond: 'cells & recruit:mira' },
  },
  intro: [['Tink', 'Glasswater Reef! The whole sea is clear as a window. Prime\'s rift trail goes right through here.'], ['Orrin', 'And so do his drones. Stay close, Tink.']],
  goal(f, O) {
    const n = O.cells.filter(c => c.got).length;
    if (!f.metMira) return 'Explore the reef — someone is hiding nearby';
    if (!f.lamp) return O.doors[0].open ? 'Climb into the lighthouse and light the lamp' : 'Open the lighthouse: weigh down both pads';
    if (!f.recruit_mira) return 'Talk to Mira by the lighthouse';
    if (n < 4) return `Find drive cells to recharge the Kettle (${n}/4)`;
    return 'Head to the jump ring on the high reef';
  },
  on: {
    start(c) { c.cine([[[14, 8, 14], [0, 3, 0]], [[0, 7, -8], [0, 4, -40]], [[3, 4.6, 9], [0, 3.4, 0]]], 5); c.sayAll(W2.intro); },
    arrive(c) { c.sayAll([['Tink', 'Scanning… one heartbeat on the next island. Small. Nervous. Possibly a fish. Possibly a person.']]); },
    talk_mira(c) {
      if (!c.f.metMira) { c.flag('metMira'); c.sayAll([['Mira', 'Stay back! …Wait. You\'re not wearing violet. Who are you?'], ['Orrin', 'Orrin Vale. I\'m chasing the man in violet armor. He took my family.'], ['Mira', 'Prime. His drones put out our lighthouse so no boats can find the reef. I\'m Mira — I scout the deep water.'], ['Mira', 'Light the lighthouse again and I\'ll help you. Two pads open the door. Heavy things, okay?']]); }
      else c.sayAll([['Mira', 'Both pads at the lighthouse. Crates work. The other crate is out on the rock — rifts, maybe?']]);
    },
    lagoon(c) { c.sayAll([['Tink', 'A floating platform! Hop on — it drifts to the lighthouse island.']]); },
    tower(c) { c.tension(0.5); c.sayAll([['Tink', 'Two pads, one crate here… and one on that rock out east. That panel by the wall looks like it wants a rift.']]); },
    lamp(c) { c.flag('lamp'); c.sfx('solve'); c.burst([0, 17.6, -70], 0xbff8ff); c.sayAll([['Orrin', 'There. The lamp is lit.'], ['Mira', '(from outside) You did it! The light is back! Come out here!']]); },
    talk_mira2(c) { c.sayAll([['Mira', 'Prime\'s rift went UP — to the high reef. You can\'t climb those pillars alone…'], ['Mira', '…so I\'m coming with you. Divers know how to kick twice. Jump, then jump again in the air!']], () => { c.recruit('mira'); }); },
    pillars(c) { if (!c.f.recruit_mira) c.sayAll([['Tink', 'Too high to jump. We need a friend with springy legs.']]); else c.sayAll([['Mira', 'Jump — and jump again at the top! Like kicking off a wave.']]); },
    reef(c) { c.tension(0.6); c.sayAll([['Tink', 'More drones! Zap zap.']]); },
    clue_trail(c) { c.sayAll([['Memory', 'A drone recording: Prime walks across the reef. Two golden lights float beside him, safe inside a bubble.'], ['Orrin', 'Elin and Wren. They\'re okay. He\'s keeping them safe… in his cold way.']]); },
    clue_wake(c) { c.sayAll([['Memory', 'Prime, talking to no one: "In my world the lights went out. Here, the lights still work. I will take what I lost."'], ['Tink', 'He sounds… lonely. Scary-lonely.']]); },
    clue_giant(c) { c.flag('coords'); c.sayAll([['Memory', 'The rift trail continues: Ember Dunes. A sleeping stone giant guards the sand.'], ['Mira', 'Giants. Great. I hope they like divers.']]); },
    droneDown(c) { const left = c.O.drones.filter(d => !d.down).length; if (!left && !c.f.allDown) { c.flag('allDown'); c.tension(0); } },
    exitOn(c) { c.sayAll([['Tink', 'All cells charged! The jump ring is up on the high reef.']]); },
  },
  outro: [['Mira', 'I\'ve never left the reef before. Is it scary out there?'], ['Orrin', 'A little. But it\'s less scary with a crew.'], ['Tink', 'Next stop: Ember Dunes. Bring sunscreen. I don\'t need any. I\'m a robot.']],
};
