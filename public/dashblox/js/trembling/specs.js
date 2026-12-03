// Pure data specifications, deterministic PRNG, Mystery Contracts, Relics, Casebook & Career math.
// ZERO DOM / window / document / Three.js imports so Node.js (scripts/verify.mjs) tests this directly.

export const GAME_META = {
  id: 'trembling',
  title: 'Trembling Earth: Tales of Beaumont County',
  subtitle: 'Inspired by the Novels of Buck Brinson',
  version: '1.0.0',
};

export const CHARACTERS = [
  {
    id: 'renfro',
    name: 'Deputy B.L. Renfro',
    shortName: 'B.L. Renfro & McCue',
    era: '1946–1949',
    book: 'The Knowing Tree / Okefenokee Moon',
    tagline: 'WWII veteran turned Beaumont deputy, backed by his loyal tracking hound McCue.',
    meleeName: 'Iron Hatchet',
    rangedName: 'Service Revolver',
    passiveName: 'McCue Scent & Lunge',
    passiveDesc: 'McCue follows beside you, illuminates golden scent trails to clues, and lunges at nearby foes.',
    maxHp: 120,
    speed: 148,
    maxOil: 100,
    meleeDmg: 24,
    meleeRange: 44,
    meleeArc: 1.75,
    meleeCd: 0.34,
    rangedDmg: 20,
    rangedSpeed: 410,
    rangedCd: 0.48,
    dodgeCd: 0.85,
    unlockDesc: 'Unlocked from the start',
    colors: { primary: '#5c4d3c', accent: '#eab308', hair: '#3b2618', skin: '#f1c29b' },
  },
  {
    id: 'boone',
    name: 'Boone Russell',
    shortName: 'Boone Russell',
    era: 'Summer 1967',
    book: 'Footfalls on the Trembling Earth / The Staircase',
    tagline: 'Hardened by the scorching summer of ’67, built to stand ground against nightmare forces.',
    meleeName: 'Cane Machete',
    rangedName: 'Flare Snare',
    passiveName: 'Trembling Grit',
    passiveDesc: 'Wide machete arcs cleave multiple foes; Flare Snares root enemies in bright light.',
    maxHp: 110,
    speed: 164,
    maxOil: 95,
    meleeDmg: 28,
    meleeRange: 52,
    meleeArc: 2.3,
    meleeCd: 0.38,
    rangedDmg: 16,
    rangedSpeed: 330,
    rangedCd: 0.62,
    dodgeCd: 0.8,
    unlockDesc: 'Reach Act III or collect 1,500 Grit',
    colors: { primary: '#991b1b', accent: '#fde047', hair: '#291d14', skin: '#ecc09c' },
  },
  {
    id: 'zac',
    name: 'Zac Caudell',
    shortName: 'Zac Caudell',
    era: 'Summer 1967',
    book: 'Footfalls on the Trembling Earth',
    tagline: 'Quick-footed survivor of Beaumont backroads with a hunter’s knife and ricochet slingshot.',
    meleeName: 'Hunting Knife',
    rangedName: 'Ricochet Slingshot',
    passiveName: 'Backroad Reflex',
    passiveDesc: 'Fastest movement and shortest dodge-roll cooldown; slingshot stones bounce off cypress & walls.',
    maxHp: 100,
    speed: 174,
    maxOil: 90,
    meleeDmg: 19,
    meleeRange: 40,
    meleeArc: 1.45,
    meleeCd: 0.24,
    rangedDmg: 17,
    rangedSpeed: 440,
    rangedCd: 0.36,
    dodgeCd: 0.56,
    unlockDesc: 'Solve 1 Mystery Contract or defeat 25 foes',
    colors: { primary: '#1e3a5f', accent: '#38bdf8', hair: '#6b4226', skin: '#f3c6a0' },
  },
  {
    id: 'charlie',
    name: 'Charlotte "Charlie" Woodall',
    shortName: 'Charlie Woodall',
    era: 'August 1949',
    book: 'Okefenokee Moon',
    tagline: 'Fierce ally from the river bend who wields high-oil lantern flame and healing swamp salve.',
    meleeName: 'Blazing Lantern Arc',
    rangedName: 'Sun-Salve Fire-Bottle',
    passiveName: 'Riverbank Light',
    passiveDesc: 'Huge oil tank; melee burns shadow threats and Sun-Salve hits restore +6 HP.',
    maxHp: 110,
    speed: 154,
    maxOil: 140,
    meleeDmg: 22,
    meleeRange: 48,
    meleeArc: 2.1,
    meleeCd: 0.35,
    rangedDmg: 22,
    rangedSpeed: 310,
    rangedCd: 0.66,
    dodgeCd: 0.78,
    unlockDesc: 'Clear Act II or unlock 6 Casebook entries',
    colors: { primary: '#0f766e', accent: '#fb923c', hair: '#5a2d18', skin: '#f5cbb0' },
  },
];

export const ACTS = [
  {
    id: 'knowing_tree',
    index: 0,
    title: 'Act I: The Knowing Tree',
    era: '1946 • Pine Woods & Twilight Hollow',
    book: 'The Knowing Tree',
    subtitle: 'A cold case from age six still whispers beneath the scarred Georgia pines.',
    palette: {
      groundA: '#1c2b1e',
      groundB: '#162318',
      shallowA: '#1b3538',
      shallowB: '#152b2e',
      deep: '#0c1820',
      wall: '#2b1f16',
      foliage: '#214027',
      boardwalk: '#5b3f28',
      reeds: '#385e32',
      darkness: 'rgba(6, 11, 9, 0.78)',
      accent: '#f59e0b',
    },
    enemies: ['briar_hound', 'hollow_prowler', 'lantern_wisp'],
    bossId: 'hollow_man',
    weather: 'fireflies',
  },
  {
    id: 'okefenokee_moon',
    index: 1,
    title: 'Act II: Okefenokee Moon',
    era: 'August 1949 • Abandoned Well & Cypress Swamp',
    book: 'Okefenokee Moon',
    subtitle: 'Left for dead in blackwater, B.L. Renfro climbs out to hunt the Church of Ezekiel.',
    palette: {
      groundA: '#152224',
      groundB: '#111c1e',
      shallowA: '#162d3d',
      shallowB: '#112533',
      deep: '#07131d',
      wall: '#24221d',
      foliage: '#1c3b34',
      boardwalk: '#4c3a2b',
      reeds: '#2c5346',
      darkness: 'rgba(4, 10, 18, 0.84)',
      accent: '#38bdf8',
    },
    enemies: ['ezekiel_zealot', 'gator_snapper', 'mire_leech'],
    bossId: 'elder_vance',
    weather: 'rain',
  },
  {
    id: 'footfalls_67',
    index: 2,
    title: "Act III: Footfalls of '67",
    era: 'Summer 1967 • Beaumont Backroads & Timber Mill',
    book: 'Footfalls on the Trembling Earth',
    subtitle: 'Scorching Georgia heat shimmers over red clay as Luther Monks closes the gap.',
    palette: {
      groundA: '#3b281c',
      groundB: '#322117',
      shallowA: '#2a3326',
      shallowB: '#222b1e',
      deep: '#121814',
      wall: '#3a2218',
      foliage: '#4f3a1f',
      boardwalk: '#6e492b',
      reeds: '#715b29',
      darkness: 'rgba(20, 9, 6, 0.72)',
      accent: '#fb7185',
    },
    enemies: ['roadhouse_bruiser', 'monks_hound', 'ambush_gunner'],
    bossId: 'luther_monks',
    weather: 'heat',
  },
  {
    id: 'the_staircase',
    index: 3,
    title: 'Act IV: The Staircase',
    era: 'Heart of Beaumont Swamp • Ancient Steps',
    book: 'The Staircase',
    subtitle: 'Beyond nature, man, or law waits Holwak-í beneath the trembling stones.',
    palette: {
      groundA: '#181926',
      groundB: '#12131f',
      shallowA: '#1e2740',
      shallowB: '#171f35',
      deep: '#070914',
      wall: '#262335',
      foliage: '#28324a',
      boardwalk: '#48455c',
      reeds: '#364b5c',
      darkness: 'rgba(5, 4, 15, 0.87)',
      accent: '#c084fc',
    },
    enemies: ['trembling_shade', 'root_weaver', 'whisper_echo'],
    bossId: 'holwaki',
    weather: 'spores',
  },
];

export const ENEMY_SPECS = {
  briar_hound: {
    id: 'briar_hound',
    name: 'Briar Hound',
    hp: 36,
    speed: 98,
    dmg: 12,
    radius: 11,
    score: 65,
    pattern: 'dash',
    shadowWeak: false,
    color: '#78350f',
    accent: '#fde047',
  },
  hollow_prowler: {
    id: 'hollow_prowler',
    name: 'Hollow Prowler',
    hp: 46,
    speed: 74,
    dmg: 14,
    radius: 12,
    score: 85,
    pattern: 'stalk_cloak',
    shadowWeak: true,
    color: '#1e293b',
    accent: '#f59e0b',
  },
  lantern_wisp: {
    id: 'lantern_wisp',
    name: 'Swamp Wisp',
    hp: 30,
    speed: 68,
    dmg: 11,
    radius: 10,
    score: 75,
    pattern: 'ranged_orbit',
    shadowWeak: true,
    color: '#0ea5e9',
    accent: '#fef08a',
  },
  ezekiel_zealot: {
    id: 'ezekiel_zealot',
    name: 'Ezekiel Zealot',
    hp: 54,
    speed: 82,
    dmg: 15,
    radius: 12,
    score: 95,
    pattern: 'ranged_hex',
    shadowWeak: false,
    color: '#312e81',
    accent: '#f43f5e',
  },
  gator_snapper: {
    id: 'gator_snapper',
    name: 'Blackwater Gator',
    hp: 66,
    speed: 86,
    dmg: 17,
    radius: 13,
    score: 110,
    pattern: 'water_lunge',
    shadowWeak: false,
    color: '#14532d',
    accent: '#84cc16',
  },
  mire_leech: {
    id: 'mire_leech',
    name: 'Mire Crawler',
    hp: 40,
    speed: 108,
    dmg: 12,
    radius: 10,
    score: 80,
    pattern: 'dash',
    shadowWeak: false,
    color: '#4c1d95',
    accent: '#38bdf8',
  },
  roadhouse_bruiser: {
    id: 'roadhouse_bruiser',
    name: 'Backroad Enforcer',
    hp: 76,
    speed: 76,
    dmg: 18,
    radius: 13,
    score: 120,
    pattern: 'heavy_charge',
    shadowWeak: false,
    color: '#7c2d12',
    accent: '#fdba74',
  },
  monks_hound: {
    id: 'monks_hound',
    name: 'Red-Clay Hound',
    hp: 48,
    speed: 122,
    dmg: 14,
    radius: 11,
    score: 100,
    pattern: 'dash',
    shadowWeak: false,
    color: '#991b1b',
    accent: '#fca5a5',
  },
  ambush_gunner: {
    id: 'ambush_gunner',
    name: 'Backroad Rifleman',
    hp: 52,
    speed: 68,
    dmg: 16,
    radius: 12,
    score: 115,
    pattern: 'ranged_burst',
    shadowWeak: false,
    color: '#3f3f46',
    accent: '#fb923c',
  },
  trembling_shade: {
    id: 'trembling_shade',
    name: 'Trembling Shade',
    hp: 68,
    speed: 96,
    dmg: 18,
    radius: 12,
    score: 135,
    pattern: 'stalk_cloak',
    shadowWeak: true,
    color: '#1e1b4b',
    accent: '#c084fc',
  },
  root_weaver: {
    id: 'root_weaver',
    name: 'Staircase Weaver',
    hp: 72,
    speed: 64,
    dmg: 17,
    radius: 13,
    score: 140,
    pattern: 'ranged_hex',
    shadowWeak: true,
    color: '#064e3b',
    accent: '#2dd4bf',
  },
  whisper_echo: {
    id: 'whisper_echo',
    name: 'Whisper Echo',
    hp: 58,
    speed: 104,
    dmg: 16,
    radius: 11,
    score: 130,
    pattern: 'ranged_orbit',
    shadowWeak: true,
    color: '#3b0764',
    accent: '#f0abfc',
  },
};

export const BOSS_SPECS = {
  hollow_man: {
    id: 'hollow_man',
    name: 'The Hollow Man',
    title: 'Shadow of 1940 • Act I Boss',
    hp: 340,
    speed: 88,
    dmg: 18,
    radius: 20,
    score: 650,
    shadowWeak: true,
    badgeId: null,
    color: '#0f172a',
    accent: '#f59e0b',
  },
  elder_vance: {
    id: 'elder_vance',
    name: 'Elder Vance',
    title: 'SUAFR Church of Ezekiel • Act II Boss',
    hp: 460,
    speed: 78,
    dmg: 20,
    radius: 21,
    score: 900,
    shadowWeak: false,
    badgeId: 'trembling_well',
    color: '#312e81',
    accent: '#38bdf8',
  },
  luther_monks: {
    id: 'luther_monks',
    name: 'Luther Monks',
    title: 'The Beaumont Juggernaut • Act III Boss',
    hp: 590,
    speed: 96,
    dmg: 24,
    radius: 22,
    score: 1200,
    shadowWeak: false,
    badgeId: 'trembling_monks',
    color: '#7f1d1d',
    accent: '#fb923c',
  },
  holwaki: {
    id: 'holwaki',
    name: 'Holwak-í',
    title: 'Entity of The Staircase • Act IV Boss',
    hp: 760,
    speed: 98,
    dmg: 24,
    radius: 24,
    score: 1800,
    shadowWeak: true,
    badgeId: 'trembling_staircase',
    color: '#1e1b4b',
    accent: '#c084fc',
  },
};

export const RELICS = [
  { id: 'spears_badge', name: "Spears' Deputy Badge", icon: '🛡️', rarity: 'rare', book: 'Okefenokee Moon', quote: 'Marcus Spears never let a partner walk alone.', desc: '+25 Max HP and +15% Melee Damage in memory of Marcus Spears.', hook: { maxHp: 25, meleeMult: 0.15 } },
  { id: 'mccue_collar', name: "McCue's Brass Collar", icon: '🐕', rarity: 'rare', book: 'Okefenokee Moon', quote: 'Good hound brass rings clear through blackwater fog.', desc: 'McCue’s lunges deal +12 damage and scent pulses last twice as long.', hook: { mccueBonus: 12, scentDurationMult: 2 } },
  { id: 'knowing_acorn', name: 'Knowing Tree Acorn', icon: '🌰', rarity: 'common', book: 'The Knowing Tree', quote: 'Old oaks remember every secret buried in 1940.', desc: 'Heal +15 HP at the start of every new Act.', hook: { actHeal: 15 } },
  { id: 'well_rope', name: 'Well-Climb Rope', icon: '🪢', rarity: 'common', book: 'Okefenokee Moon', quote: 'Forty feet down, only grit pulls you up.', desc: '+18% Move Speed in shallow water & -20% Dodge cooldown.', hook: { waterSpeed: 1, dodgeCdMult: -0.2 } },
  { id: 'cypress_oil', name: 'Refined Cypress Oil', icon: '🪔', rarity: 'common', book: 'Okefenokee Moon', quote: 'Clean oil buys one more mile before dawn.', desc: '+30 Max Lantern Oil and -25% Bright Lantern drain.', hook: { maxOil: 30, oilDrainMult: -0.25 } },
  { id: 'summer67_tags', name: "Summer '67 Dog Tags", icon: '🏷️', rarity: 'rare', book: 'Footfalls on the Trembling Earth', quote: 'Summer of sixty-seven asked boys to grow fast.', desc: '+20% Attack Speed (melee & ranged) when below 60% HP.', hook: { lowHpHaste: 0.2 } },
  { id: 'ezekiel_censer', name: 'Snatched Iron Censer', icon: '⛓️', rarity: 'legendary', book: 'Okefenokee Moon', quote: 'Stolen from the chapel before the hymns ended.', desc: 'Flare Burst deals 45 Light Damage in a huge radius and refunds 10 Oil on hit.', hook: { flareDmg: 45, flareRefund: 10, flareRadiusBonus: 45 } },
  { id: 'charlie_salve', name: "Charlie's Swamp Salve", icon: '🌿', rarity: 'rare', book: 'Okefenokee Moon', quote: 'Charlie brewed mercy from bitter riverbend roots.', desc: 'Campfires heal +25 extra HP and picking up Oil restores +6 HP.', hook: { oilHeal: 6, campHeal: 25 } },
  { id: 'copperhead_fang', name: 'Copperhead Fang', icon: '🐍', rarity: 'common', book: 'The Knowing Tree', quote: 'One dry-leaf strike carries venom all night.', desc: 'Ranged attacks poison enemies for +12 damage over 3 seconds.', hook: { poisonDmg: 12 } },
  { id: 'firefly_jar', name: 'Ogeechee Firefly Jar', icon: '✨', rarity: 'common', book: 'The Knowing Tree', quote: 'Ogeechee dusk still answers a steady glass light.', desc: 'Passively widens your lantern radius and regenerates +1.2 Oil/sec.', hook: { oilRegen: 1.2, lightBonus: 28 } },
  { id: 'mill_sawblade', name: 'Timber Mill Sawblade', icon: '⚙️', rarity: 'rare', book: 'Footfalls on the Trembling Earth', quote: 'Rusted mill steel still bites through timber.', desc: 'Ranged projectiles pierce +1 extra enemy.', hook: { pierce: 1 } },
  { id: 'staircase_stone', name: 'Carved Staircase Stone', icon: '🗿', rarity: 'legendary', book: 'The Staircase', quote: 'No mason in Beaumont carved these wet steps.', desc: 'Dodge-rolls trigger a shockwave around you for 24 damage.', hook: { dodgeShock: 24 } },
  { id: 'ogeechee_compass', name: 'Ogeechee Brass Compass', icon: '🧭', rarity: 'common', book: 'The Knowing Tree', quote: 'True north holds steady when pine trails twist.', desc: '+20% Score earned from kills and clue discoveries.', hook: { scoreMult: 0.2 } },
  { id: 'moonshine_flask', name: 'Bootlegger Tonic', icon: '🏺', rarity: 'common', book: 'Okefenokee Moon', quote: 'Warm corn spirit dulls the freezing river chill.', desc: '+18% Melee Damage and +12% Move Speed.', hook: { meleeMult: 0.18, speedMult: 0.12 } },
  { id: 'iron_horseshoe', name: 'Beaumont Horseshoe', icon: '🧲', rarity: 'common', book: 'The Knowing Tree', quote: 'Farmstead iron turns bad luck at the threshold.', desc: '15% chance to deflect incoming damage cleanly.', hook: { blockChance: 0.15 } },
  { id: 'cypress_boots', name: 'Cypress Waders', icon: '🥾', rarity: 'common', book: 'Okefenokee Moon', quote: 'Built for shin-deep mud and cypress knees.', desc: 'Move at full speed through blackwater and swamp reeds.', hook: { waterSpeed: 1 } },
  { id: 'silver_whistle', name: 'Silver Hound Whistle', icon: '📣', rarity: 'rare', book: 'Okefenokee Moon', quote: 'One sharp note cuts clean across flooded pines.', desc: 'Whistling (Q) grants +35% speed for 2.5s and stuns nearby shadow wisps.', hook: { whistleBuff: 1 } },
  { id: 'spanish_moss_cloak', name: 'Spanish Moss Cloak', icon: '🧥', rarity: 'rare', book: 'The Staircase', quote: 'Draped in gray moss, even shadows pass by.', desc: 'Standing in Reeds turns you semi-hidden and charges your next melee strike for +50% dmg.', hook: { reedAmbush: 0.5 } },
  { id: 'pine_resin', name: 'Fatwood Pine Resin', icon: '🪵', rarity: 'common', book: 'The Knowing Tree', quote: 'Fatwood sap catches fire at a single spark.', desc: 'Melee hits ignite foes with warm amber sparks for +6 bonus damage.', hook: { meleeFlat: 6 } },
  { id: 'river_lantern', name: 'Double-Wick River Lamp', icon: '🏮', rarity: 'legendary', book: 'Okefenokee Moon', quote: 'Two wicks push back the darkest river bend.', desc: 'Bright Lantern deals +40% bonus damage to shadow-weak threats.', hook: { lightDmgBonus: 0.4 } },
  { id: 'bloodhound_tooth', name: 'Bloodhound Fang', icon: '🦷', rarity: 'common', book: 'Footfalls on the Trembling Earth', quote: 'Monks loosed hounds hungry for red-clay scent.', desc: 'Every 5th enemy defeated restores +8 HP.', hook: { vampEvery5: 8 } },
  { id: 'beaumont_map', name: '1949 Survey Map', icon: '🗺️', rarity: 'rare', book: 'Okefenokee Moon', quote: 'Ink fades fast, yet every backroad stays marked.', desc: '+25% Ranged Damage and +15% Projectile Speed.', hook: { rangedMult: 0.25, projSpeedMult: 0.15 } },
  { id: 'lightning_jar', name: 'August Storm Jar', icon: '⚡', rarity: 'legendary', book: 'Footfalls on the Trembling Earth', quote: 'August heat cracks open when the sky breaks.', desc: 'Every 4th melee swing unleashes a chain-lightning arc for 30 damage.', hook: { chainEvery4: 30 } },
  { id: 'trembling_charm', name: 'Trembling Earth Charm', icon: '🔮', rarity: 'legendary', book: 'The Staircase', quote: 'Peat and bone hum beneath the rising steps.', desc: '+15 Max HP, +15% All Damage, +15 Max Oil, and +15% Score.', hook: { maxHp: 15, meleeMult: 0.15, rangedMult: 0.15, maxOil: 15, scoreMult: 0.15 } },
  { id: 'ogeechee_knee', name: 'Ogeechee Cypress Knee', icon: '🌾', rarity: 'common', book: 'Okefenokee Moon', quote: 'Step where cypress roots break the black water.', desc: 'Glide over blackwater & reeds and gain +10% Move Speed.', hook: { waterSpeed: 1, speedMult: 0.1 } },
  { id: 'charlie_porch_lamp', name: "Charlie's Porch Lamp", icon: '🕯️', rarity: 'rare', book: 'Okefenokee Moon', quote: 'Charlie leaves one flame burning for safe return.', desc: '+36px Lantern Radius and restore +3 Oil per enemy defeated.', hook: { lightBonus: 36, killOil: 3 } },
  { id: 'boone_matches', name: "Boone's Baitbox Matches", icon: '🔥', rarity: 'common', book: 'Footfalls on the Trembling Earth', quote: 'Boone kept dry matches sealed inside his tacklebox.', desc: 'Melee strikes sear foes for +15 burn damage over 3 seconds.', hook: { burnDmg: 15 } },
  { id: 'zac_penny_67', name: "Zac's '67 Lucky Penny", icon: '🪙', rarity: 'rare', book: 'Footfalls on the Trembling Earth', quote: 'Zac swore heads-up copper still bends the odds.', desc: '25% chance on any hit to land a 1.6x CRIT strike.', hook: { critChance: 0.25 } },
  { id: 'renfro_canteen', name: "Renfro's WWII Canteen", icon: '🥤', rarity: 'legendary', book: 'The Knowing Tree', quote: 'Carried from Europe back home to Beaumont County.', desc: 'Once per Act, survive a fatal blow with 35 HP and 1.6s invulnerability.', hook: { deathDefiance: 1 } },
  { id: 'holwaki_shard', name: "Holwak-í's Obsidian Shard", icon: '🪨', rarity: 'legendary', book: 'The Staircase', quote: 'Cold black glass chipped from an ancient threshold.', desc: '+35% Damage vs. Act Bosses and +55px Flare Burst radius.', hook: { bossMult: 0.35, flareRadiusBonus: 55 } },
];

export const CONTRACTS = [
  {
    id: 'cold_case_1940',
    title: 'The Knowing Tree Cold Case',
    bookRef: 'The Knowing Tree (1946)',
    brief: 'Trace the 1940 disappearance near the old oak before facing Holwak-í.',
    clueQuote: 'Six-year-old B.L. Renfro never forgot the footsteps beneath that oak.',
    clueNames: ['Carved Bark Initials', '1940 Sheriff Docket', 'Tarnished Locket'],
    bossBonusDesc: 'Shatters Holwak-í’s Phase 3 Void Shield and grants +580 Score.',
    rewardScore: 580,
  },
  {
    id: 'ezekiel_ledger',
    title: 'The SUAFR Church Ledger',
    bookRef: 'Okefenokee Moon (1949)',
    brief: 'Expose the hidden swamp routes used by the Church of Ezekiel.',
    clueQuote: 'Elder Vance’s hymns masked smuggling runs through the flooded cypress bottoms.',
    clueNames: ['Ciphered Hymn Sheet', 'Well-Stone Chalk Mark', 'Censer Ash Sample'],
    bossBonusDesc: 'Shatters Holwak-í’s Phase 3 Void Shield and grants +660 Score.',
    rewardScore: 660,
  },
  {
    id: 'monks_manifest',
    title: 'Footfalls at Red-Clay Crossing',
    bookRef: 'Footfalls on the Trembling Earth (1967)',
    brief: 'Reconstruct Luther Monks’ trail across the Beaumont backroads.',
    clueQuote: 'Deep heel marks in red clay proved Monks never left Beaumont County.',
    clueNames: ['Bootprint Cast', 'Timber Mill Waybill', 'Bent Tire Iron'],
    bossBonusDesc: 'Shatters Holwak-í’s Phase 3 Void Shield and grants +680 Score.',
    rewardScore: 680,
  },
  {
    id: 'staircase_survey',
    title: 'Steps Beneath the Blackwater',
    bookRef: 'The Staircase',
    brief: 'Map the impossible stone steps rising from the Okefenokee silt.',
    clueQuote: 'Every dry stone step descended straight into older, colder peat.',
    clueNames: ['Obsidian Step Rubbing', 'Swamp-Gas Compass Reading', 'Holwak-í Totem'],
    bossBonusDesc: 'Shatters Holwak-í’s Phase 3 Void Shield and grants +720 Score.',
    rewardScore: 720,
  },
  {
    id: 'spears_last_patrol',
    title: "Marcus Spears' Last Patrol",
    bookRef: 'Okefenokee Moon (1949)',
    brief: 'Recover the missing patrol notes Deputy Spears hid before August ’49.',
    clueQuote: 'Spears tore the last pages free before the ambush at the well.',
    clueNames: ['Patrol Notebook', 'Ferryman’s Receipt', 'Deputy Brass Button'],
    bossBonusDesc: 'Shatters Holwak-í’s Phase 3 Void Shield and grants +620 Score.',
    rewardScore: 620,
  },
  {
    id: 'ogeechee_tides',
    title: 'Ogeechee Bend Folklore',
    bookRef: 'Buck Brinson Collection',
    brief: 'Collect old river warnings passed down from farmstead to cypress dock.',
    clueQuote: 'Old farmhands swore the Ogeechee remembers every lantern carried after midnight.',
    clueNames: ['Faded River Chart', 'Cypress Knee Carving', 'Almanac Margin Note'],
    bossBonusDesc: 'Shatters Holwak-í’s Phase 3 Void Shield and grants +600 Score.',
    rewardScore: 600,
  },
  {
    id: 'vietnam_summer',
    title: 'Summer of ’67 Letters',
    bookRef: 'Footfalls on the Trembling Earth (1967)',
    brief: 'Gather three letters Boone and Zac kept dry inside a tin baitbox.',
    clueQuote: 'Draft notices and backroad maps shared the same rusted tacklebox in ’67.',
    clueNames: ['Postmarked Postcard', 'Draft Board Notice', 'Boone’s Pocket Map'],
    bossBonusDesc: 'Shatters Holwak-í’s Phase 3 Void Shield and grants +640 Score.',
    rewardScore: 640,
  },
  {
    id: 'charlie_botanicals',
    title: "Charlie's Moon-Lit Herbarium",
    bookRef: 'Okefenokee Moon (1949)',
    brief: 'Harvest three rare night-blooming swamp herbs to brew light-salve.',
    clueQuote: 'Charlie knew which pale petals bloom only under an August moon.',
    clueNames: ['Ghost Orchid Petal', 'Cypress Gum Drop', 'Moonwater Reed'],
    bossBonusDesc: 'Shatters Holwak-í’s Phase 3 Void Shield and grants +630 Score.',
    rewardScore: 630,
  },
];

export const MOON_MODIFIERS = [
  { id: 'new_moon', name: 'New Moon Darkness', icon: '🌑', heat: 1, scoreMult: 0.2, desc: 'Swamp night is much darker; keep your lantern sharp.' },
  { id: 'bloodhound', name: 'Fierce Stalkers', icon: '🐺', heat: 1, scoreMult: 0.25, desc: 'Enemies move 18% faster across every clearing.' },
  { id: 'ezekiel_zeal', name: "Ezekiel's Zeal", icon: '🕯️', heat: 2, scoreMult: 0.35, desc: '+1 extra enemy spawns in combat and ambush clearings.' },
  { id: 'rising_water', name: 'Rising Blackwater', icon: '🌊', heat: 1, scoreMult: 0.2, desc: 'Flooded swamp channels appear more frequently.' },
  { id: 'lantern_drought', name: 'Lantern Drought', icon: '⛽', heat: 1, scoreMult: 0.2, desc: 'Bright Lantern drains 30% faster.' },
  { id: 'trembling_earth', name: 'Trembling Earth', icon: '🌋', heat: 2, scoreMult: 0.35, desc: 'All four Act Bosses have +25% HP and fiercer aggression.' },
];

export const CASEBOOK_ENTRIES = [
  // Characters (6)
  { id: 'cb_renfro', category: 'characters', title: 'B.L. Renfro', sub: '1946–1949 • Protagonist', body: 'Returning home from WWII in 1946, B.L. Renfro refuses to leave his mother’s murder unsolved. By August 1949 he wears a Beaumont deputy badge—surviving an abandoned well to hunt down the Church of Ezekiel.' },
  { id: 'cb_mccue', category: 'characters', title: 'McCue the Tracking Hound', sub: 'Loyal Companion', body: 'More than a bloodhound, McCue is Renfro’s lifeline in the dark cypress bottoms. His nose cuts through fog, blackwater, and fear to find what others miss.' },
  { id: 'cb_boone', category: 'characters', title: 'Boone Russell', sub: '1967 • Beaumont County', body: 'Raised in the stifling summer of 1967 with Vietnam looming, Boone Russell learns fast that ordinary rules won’t stop what walks out of the Georgia swamp.' },
  { id: 'cb_zac', category: 'characters', title: 'Zac Caudell', sub: '1967 • Co-Protagonist', body: 'Boone’s sharp-eyed friend who faces the onslaught of Luther Monks and ancient swamp dread side by side, refusing to break.' },
  { id: 'cb_charlie', category: 'characters', title: 'Charlotte "Charlie" Woodall', sub: '1949 • Okefenokee Moon', body: 'Fierce, resourceful, and steady under pressure—Charlie keeps Renfro anchored when the swamp night closes in.' },
  { id: 'cb_spears', category: 'characters', title: 'Deputy Marcus Spears', sub: '1949 • Fallen Partner', body: 'Renfro’s partner on that fateful August night in 1949. His courage against the SUAFR Church of Ezekiel drives the hunt for justice.' },
  // Books & Places (6)
  { id: 'cb_knowing_tree', category: 'books', title: 'The Knowing Tree (2021)', sub: 'Novel • Set in 1946', body: 'A post-WWII Southern homecoming mystery where childhood trauma meets small-town secrets under the South Georgia pines.' },
  { id: 'cb_okefenokee_moon', category: 'books', title: 'Okefenokee Moon (2023)', sub: 'Novel • Set in August 1949', body: 'A relentless survival-and-vengeance thriller plunging into the river swamps, abandoned wells, and the secretive SUAFR Church of Ezekiel.' },
  { id: 'cb_footfalls', category: 'books', title: 'Footfalls on the Trembling Earth (2020)', sub: 'Novel • Set in Summer 1967', body: 'Sweltering coming-of-age suspense in Beaumont County where Boone and Zac confront sheer malice in human form.' },
  { id: 'cb_staircase', category: 'books', title: 'The Staircase (2021)', sub: 'Novel • Beaumont County', body: 'Award-recognized Southern gothic mystery pushing beyond human limits as ancient swamp terror rises toward Beaumont County.' },
  { id: 'cb_beaumont', category: 'books', title: 'Beaumont County, Georgia', sub: 'Setting', body: 'A fictional South Georgia county framed by trembling earth, deep river swamps, red clay backroads, and generations of buried memory.' },
  { id: 'cb_well', category: 'books', title: 'The Abandoned Well', sub: 'Landmark', body: 'Deep, freezing, and forgotten by the road—where Renfro played dead beneath his enemies’ lanterns before turning hunter.' },
  // Threats (4)
  { id: 'cb_hollow_man', category: 'threats', title: 'The Hollow Man', sub: 'Act I Shadow Stalker', body: 'An echo of unsolved 1940 malice hiding between pine shadows. Only bright lantern light forces him into solid form.' },
  { id: 'cb_ezekiel', category: 'threats', title: 'SUAFR Church of Ezekiel', sub: 'Act II Cult Threat', body: 'A secretive, ruthless sect entrenched in the Okefenokee river swamps, guarded by Elder Vance and hex-ring rituals.' },
  { id: 'cb_monks', category: 'threats', title: 'Luther Monks', sub: 'Act III Juggernaut', body: 'Described as an unstoppable human killing machine who operates outside mercy or law—forcing Boone and Zac to fight back.' },
  { id: 'cb_holwaki', category: 'threats', title: 'Holwak-í', sub: 'Act IV Ancient Entity', body: 'An ancient, non-human force from the deep swamp that plays for keeps. Gathering your run’s 3 Mystery Clues cracks its darkest barrier.' },
  // Ogeechee River Author's Notes (6 hidden collectibles honoring Buck Brinson)
  { id: 'note_ogeechee_roots', category: 'author_notes', title: "Author's Note I: Ogeechee River Roots", sub: 'Buck Brinson Tribute', body: 'Buck Brinson grew up on a family farm near Georgia’s Ogeechee River—giving his books their unmistakable smell of pine needles, blackwater, and summer heat.' },
  { id: 'note_navy_voyage', category: 'author_notes', title: "Author's Note II: From Fleet to Fiction", sub: 'Buck Brinson Tribute', body: 'Before crafting Southern mysteries, Buck served active duty in the U.S. Navy across the Atlantic and Mediterranean fleets—bringing lived grit to veteran B.L. Renfro.' },
  { id: 'note_cs_journalism', category: 'author_notes', title: "Author's Note III: Code & Ink", sub: 'Buck Brinson Tribute', body: 'With a BA in Journalism and an MS in Computer Science from the University of South Carolina, Buck engineered systems by day and atmospheric mysteries by night—making a retro game adaptation a natural match!' },
  { id: 'note_trembling_name', category: 'author_notes', title: "Author's Note IV: Why the Earth Trembles", sub: 'Buck Brinson Tribute', body: '“Okefenokee” comes from Muscogee-Creek words for “land of the trembling earth”—peat mats floating over dark swamp water that literally ripple beneath your boots.' },
  { id: 'note_petigru', category: 'author_notes', title: "Author's Note V: The Petigru Review", sub: 'Buck Brinson Tribute', body: 'Buck shared early glimpses of Deputy Renfro and Okefenokee Moon with readers of The Petigru Review, the South Carolina Writers Association journal.' },
  { id: 'note_one_percent', category: 'author_notes', title: "Author's Note VI: One Percent Chance", sub: 'Buck Brinson Tribute', body: 'Even beyond Beaumont County, Buck’s imagination stretches into sci-fi with The Pitfall of One Percent Chance—proof a great storyteller never stops exploring new worlds.' },
];

export const DEFAULT_CAREER = {
  runs: 0,
  clears: 0,
  bestScore: 0,
  dailyBest: 0,
  dailyBestDate: '',
  bestHeat: 0,
  highestLoop: 1,
  grit: 0,
  totalKills: 0,
  contractsSolved: 0,
  unlockedChars: ['renfro'],
  discoveredRelics: [],
  unlockedCasebook: ['cb_renfro', 'cb_mccue', 'cb_knowing_tree', 'cb_beaumont'],
  unlockedNotes: [],
  upgrades: {},
};

export const GRIT_UPGRADES = [
  {
    id: 'canvas_coat',
    name: 'Heavy Canvas Coat',
    icon: '🧥',
    maxRank: 3,
    costs: [120, 260, 450],
    desc: '+12 Max HP per rank across Story Saga & Boss Rush.',
    perRank: { maxHp: 12 },
  },
  {
    id: 'oil_tank',
    name: 'Brass Oil Reservoir',
    icon: '🪔',
    maxRank: 3,
    costs: [100, 220, 380],
    desc: '+18 Max Lantern Oil per rank.',
    perRank: { maxOil: 18 },
  },
  {
    id: 'honed_steel',
    name: 'Honed Swamp Steel',
    icon: '⚔️',
    maxRank: 3,
    costs: [150, 320, 550],
    desc: '+10% Melee & Ranged Damage per rank.',
    perRank: { meleeMult: 0.1, rangedMult: 0.1 },
  },
  {
    id: 'swamp_boots',
    name: 'Ogeechee Trail Boots',
    icon: '🥾',
    maxRank: 3,
    costs: [130, 280, 480],
    desc: '+6% Move Speed and -6% Dodge-Roll Cooldown per rank.',
    perRank: { speedMult: 0.06, dodgeCdMult: -0.06 },
  },
  {
    id: 'keen_nose',
    name: "McCue's Keen Nose",
    icon: '🐕',
    maxRank: 3,
    costs: [140, 300, 520],
    desc: '+12% Score and +15px Lantern Light Radius per rank.',
    perRank: { scoreMult: 0.12, lightBonus: 15 },
  },
];

export function getUpgradeCost(upgradeId, currentRank = 0) {
  const upg = GRIT_UPGRADES.find((u) => u.id === upgradeId);
  if (!upg) return null;
  const r = Math.max(0, Math.floor(Number(currentRank) || 0));
  if (r >= upg.maxRank) return null;
  return upg.costs[r] ?? null;
}

export function purchaseGritUpgrade(career = DEFAULT_CAREER, upgradeId) {
  const upg = GRIT_UPGRADES.find((u) => u.id === upgradeId);
  if (!upg) return { ok: false, reason: 'unknown', career };
  const upgrades = { ...(career?.upgrades || {}) };
  const rank = Math.max(0, Math.floor(Number(upgrades[upgradeId]) || 0));
  if (rank >= upg.maxRank) return { ok: false, reason: 'maxed', career };
  const cost = getUpgradeCost(upgradeId, rank);
  const grit = Math.max(0, Math.floor(Number(career?.grit) || 0));
  if (cost === null || grit < cost) return { ok: false, reason: 'insufficient_grit', career };

  const nextRank = rank + 1;
  upgrades[upgradeId] = nextRank;
  return {
    ok: true,
    reason: null,
    nextRank,
    cost,
    career: {
      ...career,
      grit: grit - cost,
      upgrades,
    },
  };
}

export function computeCareerBonuses(career = DEFAULT_CAREER) {
  const bonuses = {
    maxHp: 0,
    maxOil: 0,
    meleeMult: 0,
    rangedMult: 0,
    speedMult: 0,
    dodgeCdMult: 0,
    scoreMult: 0,
    lightBonus: 0,
  };
  const upgrades = career?.upgrades || {};
  for (const upg of GRIT_UPGRADES) {
    const rank = Math.max(0, Math.min(upg.maxRank, Math.floor(Number(upgrades[upg.id]) || 0)));
    if (rank <= 0) continue;
    for (const [k, v] of Object.entries(upg.perRank)) {
      bonuses[k] = (bonuses[k] || 0) + v * rank;
    }
  }
  return bonuses;
}

export function getDailySeedString(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `BEAUMONT-${y}-${m}-${d}`;
}

export function hashSeed(input) {
  const str = String(input || 'BEAUMONT');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createPrng(seedInput) {
  let a = (typeof seedInput === 'number' ? seedInput : hashSeed(seedInput)) >>> 0;
  if (a === 0) a = 0x6d2b79f5;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function computeRunScore({
  actsCleared = 0,
  loopNum = 1,
  roomsCleared = 0,
  kills = 0,
  cluesFound = 0,
  contractSolved = false,
  heatTotal = 0,
  elapsedSec = 0,
  won = false,
} = {}) {
  const base =
    Math.max(0, actsCleared) * 450 +
    Math.max(0, loopNum - 1) * 900 +
    Math.max(0, roomsCleared) * 95 +
    Math.max(0, kills) * 35 +
    Math.max(0, cluesFound) * 140 +
    (contractSolved ? 600 : 0) +
    (won ? 800 : 0);
  const speedBonus = won ? Math.max(0, Math.round(400 - Math.min(400, elapsedSec * 0.4))) : 0;
  const heatMult = 1 + Math.max(0, heatTotal) * 0.2;
  return Math.max(0, Math.round((base + speedBonus) * heatMult));
}

export function applyRunToCareer(prevCareer = DEFAULT_CAREER, summary = {}) {
  const base = {
    ...DEFAULT_CAREER,
    ...(prevCareer || {}),
    unlockedChars: [...new Set(['renfro', ...(prevCareer?.unlockedChars || [])])],
    discoveredRelics: [...new Set(prevCareer?.discoveredRelics || [])],
    unlockedCasebook: [...new Set([...DEFAULT_CAREER.unlockedCasebook, ...(prevCareer?.unlockedCasebook || [])])],
    unlockedNotes: [...new Set(prevCareer?.unlockedNotes || [])],
    upgrades: { ...(prevCareer?.upgrades || {}) },
  };

  const score = Math.max(0, Math.round(Number(summary.score) || 0));
  const kills = Math.max(0, Math.round(Number(summary.kills) || 0));
  const actsCleared = Math.max(0, Math.round(Number(summary.actsCleared) || 0));
  const maxActReached = Math.max(0, Math.round(Number(summary.maxActReached) || 0));
  const loopNum = Math.max(1, Math.round(Number(summary.loopNum) || 1));
  const heatTotal = Math.max(0, Math.round(Number(summary.heatTotal) || 0));
  const gritEarned = Math.max(25, Math.round(score * 0.35 + kills * 8));

  base.runs += 1;
  if (summary.won) base.clears += 1;
  base.bestScore = Math.max(base.bestScore, score);
  base.highestLoop = Math.max(base.highestLoop, loopNum);
  base.grit += gritEarned;
  base.totalKills += kills;
  if (summary.contractSolved) base.contractsSolved += 1;
  if (summary.won) base.bestHeat = Math.max(base.bestHeat, heatTotal);

  if (summary.isDaily && summary.dailyDate) {
    if (base.dailyBestDate !== summary.dailyDate) {
      base.dailyBestDate = summary.dailyDate;
      base.dailyBest = score;
    } else {
      base.dailyBest = Math.max(base.dailyBest, score);
    }
  }

  for (const rId of summary.relicIds || []) {
    if (!base.discoveredRelics.includes(rId)) base.discoveredRelics.push(rId);
  }
  for (const cbId of summary.casebookIds || []) {
    if (!base.unlockedCasebook.includes(cbId)) base.unlockedCasebook.push(cbId);
  }
  for (const noteId of summary.noteIds || []) {
    if (!base.unlockedNotes.includes(noteId)) base.unlockedNotes.push(noteId);
    if (!base.unlockedCasebook.includes(noteId)) base.unlockedCasebook.push(noteId);
  }

  // Unlock heroes by milestone
  if (maxActReached >= 2 || base.grit >= 1500) {
    if (!base.unlockedChars.includes('boone')) base.unlockedChars.push('boone');
  }
  if (base.contractsSolved >= 1 || base.totalKills >= 25) {
    if (!base.unlockedChars.includes('zac')) base.unlockedChars.push('zac');
  }
  if (actsCleared >= 2 || base.unlockedCasebook.length >= 6) {
    if (!base.unlockedChars.includes('charlie')) base.unlockedChars.push('charlie');
  }

  return base;
}

export function getRelicById(id) {
  return RELICS.find((r) => r.id === id) || null;
}

export function getCharacterById(id) {
  return CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
}

export const STORY_BEATS = {
  act_0: {
    id: 'act_0',
    speaker: 'Deputy B.L. Renfro',
    portraitId: 'renfro',
    eraTag: '1946 • The Knowing Tree',
    lines: [
      'Home from the war, and the pines around Beaumont still keep the silence from when I was six.',
      'Light the lantern, stay sharp, and watch the shadows—something in these woods remembers.',
    ],
    heroLines: {
      boone: [
        'The Beaumont pines feel older than ’67 tonight—like someone carved a warning before I was born.',
        'Keep the machete loose and a Flare Snare ready; whatever hunts here remembers every footstep.',
      ],
      zac: [
        'Even back in ’46 these pine hollows kept secrets nobody in Beaumont wanted dug up.',
        'Stay quick on the trail, load the slingshot, and don’t let the shadows box you in.',
      ],
      charlie: [
        'Long before the river rose in ’49, these scarred pines already held a cold shadow.',
        'Keep the lantern high and the salve close—darkness here only respects steady flame.',
      ],
    },
  },
  act_1: {
    id: 'act_1',
    speaker: 'Deputy B.L. Renfro',
    portraitId: 'renfro',
    eraTag: 'August 1949 • Okefenokee Moon',
    lines: [
      'They dropped Marcus Spears and left me for dead in freezing well-water. McCue and I climbed back out.',
      'Follow the cypress knees into the blackwater—the SUAFR Church of Ezekiel hides out here.',
    ],
    heroLines: {
      boone: [
        'Deputy Renfro survived this blackwater in ’49; the same cypress bends still hide the Church of Ezekiel.',
        'Watch the flooded channels and watch your footing—zealots wait where the boardwalk breaks.',
      ],
      zac: [
        'Renfro pulled himself out of an abandoned well here back in ’49. I’m not planning on falling in.',
        'Skip across the shallow water, bounce stones off the cypress knees, and keep moving.',
      ],
      charlie: [
        'August ’49 took Marcus Spears and nearly cost us Renfro. That debt gets settled in this blackwater.',
        'Follow the lantern glow past the cypress knees—the Church of Ezekiel won’t hide behind fog tonight.',
      ],
    },
  },
  act_2: {
    id: 'act_2',
    speaker: 'Boone Russell',
    portraitId: 'boone',
    eraTag: "Summer 1967 • Footfalls of '67",
    lines: [
      'Heat shimmers off the red clay so hard you can barely see the timber mill. Zac and I got blindsided once—never again.',
      'Luther Monks doesn’t stop for badges or prayers. Keep moving when he lowers his shoulders.',
    ],
    heroLines: {
      boone: [
        'Heat shimmers off the red clay so hard you can barely see the timber mill. Zac and I got blindsided once—never again.',
        'Luther Monks doesn’t stop for badges or prayers. Keep moving when he lowers his shoulders.',
      ],
      zac: [
        'Red-clay dust burns your throat out here in ’67. Boone and I swore Monks wouldn’t catch us flat-footed again.',
        'Stay light on your heels around the timber stacks—one ricochet stone buys the opening we need.',
      ],
      charlie: [
        'Even twenty years after ’49, Beaumont’s backroads still breed men like Luther Monks in the scorching heat.',
        'Keep the fire-bottles ready and don’t let him corner you along the timber road.',
      ],
    },
  },
  act_3: {
    id: 'act_3',
    speaker: 'Charlotte "Charlie" Woodall',
    portraitId: 'charlie',
    eraTag: 'The Staircase • Deep Swamp',
    lines: [
      'Stone steps rising out of peat bog that trembles with every footfall. Nothing natural built this place.',
      'Holwak-í waits at the top. If you solved the Mystery Contract, the truth will crack its dark shield!',
    ],
    heroLines: {
      boone: [
        'Stone steps rising out of peat bog that trembles underfoot—nothing in Beaumont County built this place.',
        'Holwak-í waits at the top. If we solved the Mystery Contract, the truth will crack its dark shield.',
      ],
      zac: [
        'Every step down here hums through the soles of your boots. Even Luther Monks looks small beside this.',
        'Holwak-í waits ahead—keep rolling, trust the clues we gathered, and break its barrier.',
      ],
      charlie: [
        'Stone steps rising out of peat bog that trembles with every footfall. Nothing natural built this place.',
        'Holwak-í waits at the top. If you solved the Mystery Contract, the truth will crack its dark shield!',
      ],
    },
  },
  boss_hollow_man: {
    id: 'boss_hollow_man',
    speaker: 'The Hollow Man',
    portraitId: 'hollow_man',
    eraTag: 'Act I Showdown',
    lines: [
      'You brought brass and lead into a cold case, boy—but shadows don’t bleed in the dark.',
    ],
    tip: 'Burn Bright Lantern or Flare to strip away his veil and land full-force strikes.',
  },
  boss_elder_vance: {
    id: 'boss_elder_vance',
    speaker: 'Elder Vance',
    portraitId: 'elder_vance',
    eraTag: 'SUAFR Church of Ezekiel',
    lines: [
      'How did a dead deputy climb up from the bottom of an abandoned well? No matter—the swamp keeps what it’s owed.',
    ],
    tip: 'Watch the glowing hex circles beneath your boots and clear his zealots fast.',
  },
  boss_luther_monks: {
    id: 'boss_luther_monks',
    speaker: 'Luther Monks',
    portraitId: 'luther_monks',
    eraTag: 'Beaumont Juggernaut',
    lines: [
      'You boys thought running through the pines would save you? Every road in Beaumont belongs to me.',
    ],
    tip: 'Dodge-roll perpendicular to his twin charges and stay clear of his Trembling Slam ring.',
  },
  boss_holwaki: {
    id: 'boss_holwaki',
    speaker: 'Holwak-í',
    portraitId: 'holwaki',
    eraTag: 'Ancient Entity of The Staircase',
    lines: [
      'Older than the river, older than law or mercy—the earth itself trembles when I walk.',
    ],
    tip: 'Survive its shadow clones and Eclipse Storm to push the darkness back beneath the Okefenokee Moon.',
  },
};

export const BOSS_PHASE_BARKS = {
  hollow_man: {
    p2: 'Put out that brass lamp, boy—the pines belong to the dark!',
    p3: 'No badge, no light, no witness leaves this hollow alive!',
  },
  elder_vance: {
    p2: 'Brethren of Ezekiel—raise the hex-ring and drown his flame!',
    p3: 'The blackwater claims every oath-breaker before midnight!',
  },
  luther_monks: {
    p2: 'Ain’t no badge in Beaumont can slow me down!',
    p3: 'Run all you want—I’ll split this timber road in two!',
  },
  holwaki: {
    p2: 'Step deeper into the trembling peat—your lantern weakens!',
    p3: 'Beneath the Okefenokee Moon, stone and shadow wake as one!',
  },
};

export const HERO_TRACK_LINES = {
  boone: 'Boone spots fresh bootprints leading toward the clue!',
  zac: 'Zac catches a faint metallic glint through the brush!',
  charlie: 'Charlie reads the reed-drift and traces the clue trail!',
};

export const LANDMARK_EVENTS = {
  knowing_tree: {
    id: 'knowing_tree',
    title: 'The Scarred Knowing Tree',
    subtitle: '1946 Pine Woods Landmark',
    desc: 'Deep initials from 1940 are carved into the oak bark. Warm sap glistens beside an old brass shell casing.',
    options: [
      { id: 'pray_rest', label: 'Rest Beneath the Canopy', desc: 'Restore +28 HP and +40 Lantern Oil.', reward: { hp: 28, oil: 40, score: 120 } },
      { id: 'bold_oath', label: 'Carve a Resolve Oath', desc: 'Sacrifice 15 HP to gain +150 Score and a bonus Folklore Relic!', reward: { hp: -15, score: 150, grantRelic: true } },
    ],
  },
  okefenokee_moon: {
    id: 'okefenokee_moon',
    title: 'The Abandoned Stone Well',
    subtitle: '1949 River Swamp Landmark',
    desc: 'Cold blackwater ripples forty feet below. A knotted rope and deputy flask hang on the rim.',
    options: [
      { id: 'draw_flask', label: 'Recover Deputy Flask', desc: 'Restore +25 HP and +50 Lantern Oil.', reward: { hp: 25, oil: 50, score: 140 } },
      { id: 'dredge_well', label: 'Dredge the Dark Water', desc: 'Spend 25 Oil to haul up +220 Score and a Folklore Relic.', reward: { oil: -25, score: 220, grantRelic: true } },
    ],
  },
  footfalls_67: {
    id: 'footfalls_67',
    title: "'67 Timber Mill Stash",
    subtitle: 'Beaumont Backroads Landmark',
    desc: 'Boone and Zac stashed waterproof matches, bandages, and spare iron inside a rusted sawdust bin.',
    options: [
      { id: 'patch_up', label: 'Take Field Bandages', desc: 'Restore +35 HP and +30 Lantern Oil.', reward: { hp: 35, oil: 30, score: 140 } },
      { id: 'grab_gear', label: 'Crack the Iron Locker', desc: 'Sacrifice 15 HP for +220 Score and a Folklore Relic.', reward: { hp: -15, score: 220, grantRelic: true } },
    ],
  },
  the_staircase: {
    id: 'the_staircase',
    title: 'The Obsidian Staircase Altar',
    subtitle: 'Heart of the Swamp Landmark',
    desc: 'Ancient carved stone hums under the Okefenokee Moon, reflecting lantern flame like still glass.',
    options: [
      { id: 'kindle_flame', label: 'Kindle the Ancient Wick', desc: 'Refill full Lantern Oil and heal +25 HP.', reward: { hp: 25, oil: 100, score: 180 } },
      { id: 'claim_totem', label: 'Seize the Moon Totem', desc: 'Spend 30 Oil for +300 Score and a Folklore Relic.', reward: { oil: -30, score: 300, grantRelic: true } },
    ],
  },
};

export function getStoryBeat(id) {
  return STORY_BEATS[id] || null;
}

export const PORCH_BANTER = {
  renfro: [
    'B.L. Renfro: "1946 to ’49 taught me one thing—never step off the porch without oil in your lamp."',
    'B.L. Renfro: "Marcus Spears would’ve liked this porch. We’ll finish what we started in August ’49."',
  ],
  boone: [
    'Boone Russell: "Summer of ’67 nearly broke Zac and me. We’re done running from what hides in Beaumont."',
    'Boone Russell: "Keep a Flare Snare ready—nothing in the Okefenokee likes sudden daylight."',
  ],
  zac: [
    'Zac Caudell: "Ricochet stone off a cypress trunk beats a straight fight with Luther Monks any day."',
    'Zac Caudell: "Stay light on your boots, watch the shadows, and keep rolling."',
  ],
  charlie: [
    'Charlie Woodall: "Brewed fresh swamp salve on the stove. Bright light heals as hard as it burns."',
    'Charlie Woodall: "Buck wrote these river bends wild—don’t trust blackwater that stays too still."',
  ],
};

export const ACT_ATMOSPHERE_ECHOES = {
  knowing_tree: 'Pine sap and 1946 dusk linger around the scarred trunk...',
  okefenokee_moon: 'Distant thunder rolls across the blackwater beneath an August moon...',
  footfalls_67: 'Red clay dust rises off the timber road in the ’67 heat...',
  the_staircase: 'Ancient stone steps hum beneath your boots—the trembling earth answers...',
};
