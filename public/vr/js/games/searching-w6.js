// Searching — World 6: The Hollow Star. Prime's fortress inside a dark star. Every crew power is needed. Final battle with Vale Prime, then the family comes home.
const kettle = (x, y, z) => [
  { x, z: z + 3, y, w: 9, h: 5, d: 7, m: 'metal', trim: true }, { x, z: z + 3, y: y + 5, w: 6, h: 1.6, d: 5, m: 'metal' }, { x, z: z - 0.9, y: y + 1.5, w: 5, h: 2.2, d: 1.2, m: 'glass' },
  { x: x - 5.5, z: z + 3, y: y + 1, w: 2, h: 1.2, d: 5, m: 'trim' }, { x: x + 5.5, z: z + 3, y: y + 1, w: 2, h: 1.2, d: 5, m: 'trim' },
];
export const W6 = {
  id: 5, name: 'The Hollow Star', sub: 'World 6 · Prime\'s fortress', blurb: 'The end of the search.', mood: 5, cellsNeed: 4, color: '#5a2a8a', titleAt: [0, 2, -40], final: true,
  boss: { kind: 'prime', x: 0, y: 6, z: -134, arena: 12, hp: 7 },
  def: {
    theme: 'star', hearts: 8, killY: -10, extent: 100, accent: 0xb06aff, moteC: 0xd8b0ff, floorY: -10,
    sky: { elev: -8, az: 90, sunColor: 0xc89aff, sunI: 1.4, fog: 0x120820, fogD: 0.008, exposure: 1.5, hemiSky: 0xa88ad8, hemiGround: 0x40286a, hemiI: 1.7, bloom: 0.8, night: true, turb: 1, rayleigh: 0.2 },
    planets: [{ p: [0, 40, -300], r: 50, a: 0x2a1a3a, b: 0x0a0612, bands: 2, seed: 23, atm: 0xb06aff, ring: 1, tilt: 0.1 }],
    spawn: [0, 2, 4, Math.PI],
    islands: [{ x: 0, z: 0, y: 2, r: 12 }, { x: 0, z: -32, y: 2, r: 11 }, { x: 0, z: -66, y: 2, r: 11 }, { x: 0, z: -96, y: 2, r: 11 }, { x: 0, z: -134, y: 6, r: 17 }, { x: 0, z: -165, y: 6, r: 8 }],
    slabs: [{ x: 0, z: -16.5, y: 2, w: 3.4, d: 10, h: 0.8, m: 'metal' }, { x: 0, z: -78.6, y: 2, w: 3.4, d: 2.6, h: 0.8, m: 'metal' }, { x: 0, z: -149.5, y: 6, w: 3.4, d: 2, h: 0.6, m: 'metal' }],
    walls: [
      ...kettle(0, 2, 8),
      { x: 0, z: -40.5, y: 2, w: 12, h: 5, d: 1, m: 'metal', trim: true }, // star gate (door in middle)
      { x: 0, z: -58, y: 2, w: 2.6, h: 2.8, d: 2.6, m: 'metal', trim: true }, { x: 0, z: -60.8, y: 2, w: 2.6, h: 5.0, d: 2.6, m: 'metal', trim: true }, // double-jump steps to the upper hall
      { x: 0, z: -66, y: 2, w: 12, h: 4.6, d: 1, m: 'metal', trim: true },  // wall: over the top via steps (or through with heavy pad)
      { x: -11, z: -130, y: 6, w: 4, h: 8, d: 4, m: 'metal', trim: true }, { x: 11, z: -130, y: 6, w: 4, h: 8, d: 4, m: 'metal', trim: true }, // generator towers
      { x: 6.5, z: -105, y: 2, w: 9.6, h: 5, d: 1, m: 'metal', trim: true }, { x: -6.5, z: -105, y: 2, w: 9.6, h: 5, d: 1, m: 'metal', trim: true },
      { x: 1, z: -118.5, y: 6, w: 6, h: 4, d: 1, m: 'metal', trim: true }, { x: -7, z: -140, y: 6, w: 2.4, h: 2.6, d: 2.4, m: 'metal' }, { x: 8, z: -138, y: 6, w: 2.4, h: 2.6, d: 2.4, m: 'metal' },
    ],
    panels: [
      { x: 1, y: 7.7, z: -118, n: '+z', w: 2.6, h: 3, id: 'arenaWall' },  // 0
      { x: -10.6, y: 14, z: -129.2, n: '+y', w: 1.8, h: 1.8, id: 'genL' }, // 1
      { x: 10.6, y: 14, z: -129.2, n: '+y', w: 1.8, h: 1.8, id: 'genR' },  // 2
      { x: -5, y: 3.6, z: -40, n: '+z', w: 1.6, h: 2.6, id: 'gateL' },     // 3
    ],
    decor: { seed: 61, n: 45 },
    keep: [[0, 4, 4], [0, 8, 8], [0, -40, 7], [0, -60, 3], [0, -66, 7], [0, -134, 9], [-11, -130, 3], [11, -130, 3], [1, -119, 3], [0, -165, 4], [-7, -140, 2], [8, -138, 2], [0, -96, 4], [0, -105, 6], [0, -110, 3], [5, -100, 2]],
    terms: [{ id: 'star', x: 4, y: 2, z: -38.6, yaw: Math.PI }],
    doors: [{ x: 0, y: 2, z: -40.5, w: 3.4, h: 4.4, d: 0.6, cond: 'term:star', frame: false }, { x: 0, y: 2, z: -105, w: 3.4, h: 4.4, d: 0.6, cond: 'pad:hall', frame: false }],
    pads: [{ id: 'hall', x: 5, y: 2, z: -100, heavy: true }],
    lifts: [{ path: [[0, 2.4, -107.2], [0, 6.4, -117.6]], w: 3, d: 3, speed: 2 }],
    crates: [{ x: -5, y: 2, z: -94, heavy: true }],
    beacons: [{ x: 3, y: 2, z: 2, yaw: Math.PI }, { x: 3, y: 2, z: -30, yaw: Math.PI }, { x: 3, y: 2, z: -90, yaw: Math.PI }, { x: 4, y: 6, z: -121, yaw: Math.PI }],
    cells: [{ x: 0, y: 7, z: -60.8 }, { x: -3, y: 2, z: -70 }, { x: 10.6, y: 14, z: -131 }, { x: -3, y: 6, z: -163 }],
    clues: [{ id: 'room', x: -4, y: 2, z: -30 }, { id: 'photo', x: 4, y: 2, z: -96 }, { id: 'last', x: 3, y: 6, z: -163 }],
    npcs: [
      { id: 'elin', name: 'Elin', echo: true, solid: true, x: -1.2, y: 6, z: -167, yaw: 0, talk: true, cond: 'flag:bossDown' },
      { id: 'wren', name: 'Wren', echo: true, kid: true, solid: true, x: 1.2, y: 6, z: -167, yaw: 0, talk: true, cond: 'flag:bossDown' },
    ],
    turrets: [{ x: -11.6, y: 14, z: -131.6, grp: 'gen', hp: 1, rate: 3, range: 18 }, { x: 11.6, y: 14, z: -131.6, grp: 'gen', hp: 1, rate: 3, range: 18 }],
    drones: [{ x: 3, y: 2, z: -28, grp: 'hall1', r: 3, hp: 2 }, { x: -3, y: 2, z: -72, grp: 'hall2', r: 3, hp: 2 }, { x: 4, y: 2, z: -97, grp: 'hall3', r: 3, hp: 2 }],
    triggers: [{ id: 'arrive', x: 0, z: -14, r: 4 }, { id: 'gate', x: 0, z: -36, y: 2, r: 4 }, { id: 'steps', x: 0, z: -54, y: 2, r: 3 }, { id: 'gap', x: 0, z: -76, y: 2, r: 3 }, { id: 'hall', x: 0, z: -90, y: 2, r: 3 }, { id: 'arena', x: 0, z: -121, y: 6, r: 4 }],
    exit: { x: 0, y: 6, z: -160, yaw: 0, cond: 'flag:hugged' },
  },
  intro: [['Tink', 'The Hollow Star. It\'s… very dark. And very quiet.'], ['Nova', 'Key\'s working. Every lock in here will need one of us.'], ['Orrin', 'Then it\'s a good thing I brought all of you.']],
  goal(f, O) {
    if (!O.terms[0].done) return 'Nova: hack the star gate';
    if (!f.hallSeen) return 'Cross the halls — double jump, dash, and onward';
    if (!O.pads[0].on) return 'Kodo: put the heavy crate on the hall pad';
    if (!f.bossDown) return f.bossShield ? 'Rift onto the towers and zap both generators' : 'Face Vale Prime — jump the rings, zap the core';
    if (!f.hugged) return 'Go to Elin and Wren';
    return 'Step into the ring — take everyone home';
  },
  on: {
    start(c) { c.mood(5); c.cine([[[14, 9, 12], [0, 3, -10]], [[0, 18, -90], [0, 6, -134]], [[3, 4.6, 9], [0, 3.4, 0]]], 5.5); c.sayAll(W6.intro); },
    arrive(c) { c.sayAll([['Mira', 'Whatever happens… we\'re right behind you, Doc.']]); },
    gate(c) { c.sayAll([['Nova', 'Star gate. My own lock, ha. Give me a second.']]); },
    hack_star(c) { c.sayAll([['Nova', 'Open. Prime is going to be SO annoyed.']]); },
    steps(c) { c.sayAll([['Mira', 'Those steps are tall. Jump, jump again!']]); },
    gap(c) { c.sayAll([['Juno', 'Big gap! Jump, then DASH!']]); },
    hall(c) { c.flag('hallSeen'); c.sayAll([['Kodo', 'Heavy crate. Heavy door. Kodo\'s favorite kind of problem.']]); },
    arena(c) { if (c.f.bossSeen) return; c.flag('bossSeen'); c.tension(1);
      c.cine([[[8, 10, -114], [0, 8, -134]], [[4, 7, -120], [0, 9, -134]]], 4.5); c.startBoss();
      c.sayAll([['Vale Prime', 'You followed me through six worlds. With… friends.'], ['Orrin', 'Let them go. Elin and Wren aren\'t yours.'], ['Vale Prime', 'In my world, they were. Then the lights went out. I will not lose them twice!'], ['Tink', 'Battle frame! Jump the rings! Zap the core!']]); },
    bossPhase(c) { c.flag('bossShield'); c.sayAll([['Vale Prime', 'Shields! You can\'t reach me now!'], ['Nova', 'Generators on the towers again. Rift up!']]); },
    bossStagger(c) { c.flag('bossShield', false); c.sayAll([['Juno', 'Shield\'s gone! NOW!']]); },
    bossDown(c) { c.flag('bossDown'); c.tension(0); c.mood(6); c.cine([[[6, 9, -126], [0, 7, -134]]], 5);
      c.sayAll([['Vale Prime', '…The frame is down. I lost. Again.'], ['Orrin', 'You didn\'t lose them. You never had to take mine to feel better.'], ['Orrin', 'You sent everyone away in your world. Go back. Let someone help you. Tink can fix that drive of yours.'], ['Vale Prime', '…Maybe. Maybe I will.'], ['Vale Prime', 'They\'re past the arena. They\'re safe. I kept them safe. I… only wanted not to be alone.']]); },
    talk_elin(c) { if (!c.f.hugged) { c.flag('hugged'); c.sfx('win'); c.sayAll([['Elin', 'Orrin! You came. Of course you came.'], ['Wren', 'DAD! I knew you\'d find us! I told Elin a hundred times!'], ['Orrin', 'I looked everywhere. Every single world.'], ['Elin', 'And you made friends along the way. That\'s very you.'], ['Tink', 'Ring is ready. Let\'s go home. All of us.']]); c.objective(); } else c.sayAll([['Elin', 'Let\'s go home.']]); },
    talk_wren(c) { W6.on.talk_elin(c); },
    clue_room(c) { c.sayAll([['Memory', 'A room made to look exactly like Orrin\'s kitchen. Two cups. A drawing taped to the wall.'], ['Mira', 'He rebuilt your home. In the middle of a dark star.']]); },
    clue_photo(c) { c.sayAll([['Memory', 'A photo of Prime\'s own family, smiling, long ago. He keeps it by the door.'], ['Orrin', 'He wasn\'t always like this.']]); },
    clue_last(c) { c.sayAll([['Memory', 'A note in Prime\'s handwriting: "Tell Orrin I\'m sorry. I didn\'t know how to say it."']]); },
  },
  outro: [['Orrin', 'Home. Finally.'], ['Wren', 'Can the crew stay for dinner?'], ['Kodo', 'Kodo is VERY good at dinner.'], ['Tink', 'And Vale Prime? Last scan shows his ship heading home… with its lights on.'], ['Orrin', 'Good. Everyone deserves someone who comes looking.']],
};
