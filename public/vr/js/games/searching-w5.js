// Searching — World 5: Neon Bazaar. A night market floating in the void. Prime's Herald stole Juno's hover-engine. Beat the Herald → Juno joins (dash).
const kettle = (x, y, z) => [
  { x, z: z + 3, y, w: 9, h: 5, d: 7, m: 'metal', trim: true }, { x, z: z + 3, y: y + 5, w: 6, h: 1.6, d: 5, m: 'metal' }, { x, z: z - 0.9, y: y + 1.5, w: 5, h: 2.2, d: 1.2, m: 'glass' },
  { x: x - 5.5, z: z + 3, y: y + 1, w: 2, h: 1.2, d: 5, m: 'trim' }, { x: x + 5.5, z: z + 3, y: y + 1, w: 2, h: 1.2, d: 5, m: 'trim' },
];
const stall = (x, y, z, c = 'trim') => [{ x, z, y, w: 3, h: 1.1, d: 1.6, m: 'wood' }, { x, z: z - 0.6, y: y + 1.1, w: 3, h: 1.6, d: 0.2, m: c }, { x, z, y: y + 2.7, w: 3.4, h: 0.2, d: 2, m: c }];
export const W5 = {
  id: 4, name: 'Neon Bazaar', sub: 'World 5 · The night market', blurb: 'Lights, noise, and a stolen engine.', mood: 4, cellsNeed: 4, color: '#c03a9a', titleAt: [0, 2, -36],
  boss: { kind: 'herald', x: 0, y: 2, z: -76, arena: 11 },
  def: {
    theme: 'neon', hearts: 7, killY: -8, extent: 90, accent: 0xff4ad8, moteC: 0xff9af0, floorY: -8,
    sky: { elev: -4, az: 120, sunColor: 0xb07aff, sunI: 1.2, fog: 0x1a0c2a, fogD: 0.009, exposure: 1.45, hemiSky: 0xb09aff, hemiGround: 0x50307a, hemiI: 1.7, bloom: 0.8, night: true, turb: 1, rayleigh: 0.2 },
    planets: [{ p: [-120, 50, -200], r: 24, a: 0xff7ad8, b: 0x5a1a8a, bands: 6, seed: 17, atm: 0xff9af0, ring: 1, tilt: -0.4 }, { p: [140, 90, -260], r: 10, a: 0x7affe8, b: 0x1a6a8a, seed: 4 }],
    spawn: [0, 2, 4, Math.PI],
    islands: [{ x: 0, z: 0, y: 2, r: 12 }, { x: 0, z: -34, y: 2, r: 12 }, { x: 0, z: -76, y: 2, r: 17 }, { x: 0, z: -113, y: 2, r: 9 }, { x: 26, z: -30, y: 5, r: 4 }],
    slabs: [{ x: 0, z: -17, y: 2, w: 3.4, d: 11, h: 0.8, m: 'metal' }, { x: 0, z: -54.5, y: 2, w: 3.4, d: 7, h: 0.8, m: 'metal' }, { x: 0, z: -96.5, y: 2, w: 3.4, d: 2.6, h: 0.8, m: 'metal' }],
    walls: [
      ...kettle(0, 2, 8), ...stall(-6, 2, -28, 'trim'), ...stall(6, 2, -28, 'glow'), ...stall(-7, 2, -38, 'glow'), ...stall(7, 2, -40, 'trim'),
      { x: 0, z: -45.5, y: 2, w: 8, h: 4.5, d: 1, m: 'metal', trim: true }, // market gate frame (door in the middle)
      { x: -4.6, z: -45.5, y: 2, w: 1.2, h: 4.5, d: 1, m: 'metal' }, { x: 4.6, z: -45.5, y: 2, w: 1.2, h: 4.5, d: 1, m: 'metal' },
      { x: -12, z: -72, y: 2, w: 4, h: 8, d: 4, m: 'metal', trim: true }, { x: 12, z: -72, y: 2, w: 4, h: 8, d: 4, m: 'metal', trim: true }, // generator towers
      { x: 1, z: -61.5, y: 2, w: 6, h: 4, d: 1, m: 'metal', trim: true }, { x: -7, z: -84, y: 2, w: 2.4, h: 2.6, d: 2.4, m: 'metal' }, { x: 8, z: -82, y: 2, w: 2.4, h: 2.6, d: 2.4, m: 'metal' },
      { x: 26, z: -32.4, y: 5, w: 3, h: 3, d: 0.8, m: 'metal', trim: true },
    ],
    panels: [
      { x: 1, y: 3.7, z: -61, n: '+z', w: 2.6, h: 3, id: 'arenaWall' },   // 0
      { x: -11.6, y: 10, z: -71.2, n: '+y', w: 1.8, h: 1.8, id: 'genL' },  // 1
      { x: 11.6, y: 10, z: -71.2, n: '+y', w: 1.8, h: 1.8, id: 'genR' },   // 2
      { x: 26, y: 6.6, z: -32, n: '+z', w: 2.4, h: 2.4, id: 'roofStall' }, // 3
      { x: -3, y: 3.4, z: -44.9, n: '+z', w: 1.6, h: 2.6, id: 'gateSide' },// 4
    ],
    decor: { seed: 51, n: 50 },
    keep: [[0, 4, 4], [0, 8, 8], [-6, -28, 2], [6, -28, 2], [-7, -38, 2], [7, -40, 2], [0, -45, 6], [0, -76, 9], [-12, -72, 3], [12, -72, 3], [1, -62, 3], [0, -113, 4], [-7, -84, 2], [8, -82, 2], [-3, -32, 2]],
    terms: [{ id: 'gate', x: 3, y: 2, z: -43.8, yaw: Math.PI }],
    doors: [{ x: 0, y: 2, z: -45.5, w: 3.4, h: 4.4, d: 0.6, cond: 'term:gate', frame: false }],
    beacons: [{ x: 3, y: 2, z: 2, yaw: Math.PI }, { x: 3, y: 2, z: -26, yaw: Math.PI }, { x: 4, y: 2, z: -64, yaw: Math.PI }, { x: 3, y: 2, z: -108, yaw: Math.PI }],
    cells: [{ x: 26, y: 5, z: -29 }, { x: -6, y: 4.9, z: -28 }, { x: 0, y: 2, z: -116 }, { x: 11.2, y: 10, z: -73 }],
    clues: [{ id: 'herald', x: -3, y: 2, z: -32 }, { id: 'half', x: 4, y: 2, z: -112 }, { id: 'star', x: -4, y: 2, z: -115 }],
    npcs: [
      { id: 'juno', name: 'Juno', x: 4, y: 2, z: -34, yaw: -0.6, talk: true, hideIf: 'flag:bossDown' },
      { id: 'juno2', name: 'Juno', x: -3, y: 2, z: -88, yaw: 0, talk: true, cond: 'flag:bossDown', hideIf: 'recruit:juno' },
    ],
    turrets: [{ x: -12.6, y: 10, z: -73.6, grp: 'gen', hp: 1, rate: 3.2, range: 18 }, { x: 12.6, y: 10, z: -73.6, grp: 'gen', hp: 1, rate: 3.2, range: 18 }],
    drones: [{ x: 3, y: 2, z: -8, grp: 'dock', r: 3, hp: 2 }, { x: -2, y: 2, z: -110, grp: 'far', r: 3, hp: 2 }],
    triggers: [{ id: 'arrive', x: 0, z: -14, r: 4 }, { id: 'market', x: 0, z: -26, y: 2, r: 4 }, { id: 'arena', x: 0, z: -64, y: 2, r: 4 }, { id: 'gap', x: 0, z: -92, y: 2, r: 3 }],
    exit: { x: 0, y: 2, z: -118, yaw: 0, cond: 'cells & recruit:juno' },
  },
  intro: [['Tink', 'The Neon Bazaar! Music, lights, snacks. I can\'t eat snacks. I am fine with this. Mostly.'], ['Nova', 'The Herald is here somewhere. It has the other half of the key.']],
  goal(f, O) {
    const n = O.cells.filter(c => c.got).length;
    if (!f.metJuno) return 'Explore the market — ask around about the Herald';
    if (!O.terms[0].done) return 'Nova can hack the market gate terminal';
    if (!f.bossDown) return f.bossShield ? 'Rift onto the two tower generators and zap them' : 'Beat Prime\'s Herald — jump the rings, zap the core';
    if (!f.recruit_juno) return 'Give Juno her engine back';
    if (n < 4) return `Find drive cells (${n}/4)`;
    return 'Dash across the gap to the jump ring';
  },
  on: {
    start(c) { c.cine([[[14, 9, 12], [0, 3, -10]], [[0, 12, -50], [0, 4, -76]], [[3, 4.6, 9], [0, 3.4, 0]]], 5); c.sayAll(W5.intro); },
    arrive(c) { c.sayAll([['Kodo', 'So many lights. Kodo will not touch anything. Kodo touched something.']]); },
    market(c) { c.tension(0.2); },
    talk_juno(c) {
      if (!c.f.metJuno) { c.flag('metJuno'); c.sayAll([['Juno', 'Hey, mister with the scarf! You look like you fight robots. Do you fight robots?'], ['Orrin', 'Sometimes. Mostly I fix them.'], ['Juno', 'I\'m Juno, fastest courier in the Bazaar. The Herald ripped the engine right off my hover-board! It\'s behind the gate.'], ['Nova', 'Gate terminal. Leave it to me.']]); }
      else c.sayAll([['Juno', 'The Herald is past the gate. Big, blue, rude. Get my engine!']]);
    },
    hack_gate(c) { c.sayAll([['Nova', 'Gate open. That was insulting. It used "password1".']]); },
    arena(c) { if (c.f.bossSeen) return; c.flag('bossSeen'); c.cine([[[8, 8, -58], [0, 6, -76]], [[4, 5, -62], [0, 7, -76]]], 4); c.startBoss();
      c.sayAll([['Tink', 'The Herald! It\'s like the Warden but… shinier. And grumpier.'], ['Mira', 'Same trick — jump the rings, zap the core when it opens!']]); },
    bossPhase(c) { c.flag('bossShield'); c.sayAll([['Nova', 'Shield up! The generators are on the two towers — rift up and zap them!']]); },
    bossStagger(c) { c.flag('bossShield', false); c.sayAll([['Juno', '(from the gate) Its shield is DOWN! Get it!']]); },
    bossDown(c) { c.flag('bossDown'); c.tension(0); c.mood(4); c.cine([[[6, 6, -68], [0, 3, -76]]], 3.5); c.sayAll([['Tink', 'Herald: powered down. It dropped a glowing key-half… and a hover-engine!']]); },
    talk_juno2(c) { c.sayAll([['Juno', 'MY ENGINE! You got it! Okay, you\'re my favorite people now.'], ['Juno', 'Take this — a tiny booster for your boots. Press DASH and zoom! You\'ll need it for that gap.'], ['Juno', '…Also I\'m coming with you. Couriers go everywhere. Even the Hollow Star.']], () => c.recruit('juno')); },
    gap(c) { if (!c.f.recruit_juno) c.sayAll([['Tink', 'Too far to jump. Even with a double jump. Someone fast could help…']]); else c.sayAll([['Juno', 'Jump, then DASH in the air! Whoosh!']]); },
    clue_herald(c) { c.sayAll([['Memory', 'Prime to the Herald: "Guard the key. And keep HIM away from the people here. People help him. I don\'t understand why."'], ['Orrin', 'Because I asked.']]); },
    clue_half(c) { c.sayAll([['Memory', 'The two key-halves click together. A map appears: a dark star, hollow in the middle, with two golden lights inside.'], ['Orrin', 'Elin. Wren. We\'re almost there.']]); },
    clue_star(c) { c.flag('coords'); c.sayAll([['Memory', 'Prime, very quietly: "Every world I visit, he has friends. In mine, I sent everyone away."'], ['Nova', 'Maybe that\'s the whole problem.']]); },
    exitOn(c) { c.sayAll([['Tink', 'Cells full! The last jump ring is across the gap. Next stop… the Hollow Star.']]); },
  },
  outro: [['Juno', 'Whoa, your ship is tiny! I love it.'], ['Nova', 'Key assembled. The Hollow Star is one jump away.'], ['Orrin', 'Everyone… thank you. I couldn\'t do this alone.'], ['Kodo', 'Nobody has to.']],
};
