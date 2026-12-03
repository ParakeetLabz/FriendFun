// Pure specifications, secret-shot triggers, hot-streak & career progression for Bend It Like Jackson.
// ZERO DOM and ZERO 'three' imports — directly unit-testable in Node.js.

export const GOAL_WIDTH = 7.32;
export const GOAL_HALF_W = GOAL_WIDTH / 2; // 3.66
export const GOAL_HEIGHT = 2.44;
export const GOAL_DEPTH = 2.15;
export const POST_RADIUS = 0.085;
export const BALL_RADIUS = 0.21;
export const PENALTY_Z = 11.0;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export const CHARACTER_SPECS = {
  jackson: {
    id: 'jackson',
    role: 'both',
    name: 'Jackson',
    shortName: 'JACKSON',
    number: 7,
    icon: '⚡',
    badge: 'DASHBLOX STAR #7',
    footSide: 1,
    curveMult: 1.0,
    powerAccuracyBoost: 0,
    loftBonus: 0,
    reachMult: 1.0,
    catchResistMult: 1.0,
    mindGameScatter: 0,
    streakThreshold: 0,
    unlockGoals: 0,
    unlockSaves: 0,
    unlockCups: 0,
    kits: ['classic'],
    tagline: 'All-round DashBlox hero #7.',
  },
  messi: {
    id: 'messi',
    role: 'kicker',
    name: 'Lionel Messi',
    shortName: 'MESSI',
    number: 10,
    icon: '🐐',
    badge: 'LA PULGA #10',
    footSide: -1,
    curveMult: 1.18,
    powerAccuracyBoost: 0.55,
    loftBonus: 0.04,
    reachMult: 1.0,
    catchResistMult: 1.0,
    mindGameScatter: 0,
    streakThreshold: 2,
    unlockGoals: 10,
    unlockSaves: 0,
    unlockCups: 1,
    kits: ['argentina', 'miami'],
    tagline: 'Left-foot wand! +18% curve, laser high-power accuracy & free-kick loft.',
  },
  dibu: {
    id: 'dibu',
    role: 'keeper',
    name: 'Emiliano "Dibu" Martínez',
    shortName: 'DIBU',
    number: 23,
    icon: '🧤',
    badge: 'GOLDEN GLOVE #23',
    footSide: 1,
    curveMult: 1.0,
    powerAccuracyBoost: 0,
    loftBonus: 0,
    reachMult: 1.12,
    catchResistMult: 1.25,
    mindGameScatter: 0.35,
    streakThreshold: 2,
    unlockGoals: 0,
    unlockSaves: 8,
    unlockCups: 1,
    kits: ['argentina_gk'],
    tagline: 'Penalty mind-games! +12% reach, +25% catch grip & forces CPU scatter.',
  },
};

export const BALL_SPECS = {
  classic: {
    id: 'classic',
    label: 'Pro',
    name: 'Jackson Pro Match',
    icon: '⚽',
    badge: 'BALANCED',
    isFunny: false,
    unlockGoals: 0,
    radius: 0.21,
    speedMult: 1.0,
    curlMult: 1.0,
    knuckleMult: 1.0,
    gravityMult: 1.0,
    drag: 0.12,
    windMult: 1.0,
    groundBounce: 0.52,
    groundFriction: 0.82,
    postBounce: 1.82,
    keeperPowerFactor: 1.0,
    netImpulseMult: 1.0,
    wobble: 0.0,
    spinDecay: 0.08,
    trailColor: 0x38bdf8,
    color: '#38bdf8',
    accent: '#bae6fd',
    desc: 'FIFA-grade match ball with crisp flight & reliable bend.',
    tagline: 'Crisp FIFA-grade balance across speed, bend & bounce.',
  },
  neon: {
    id: 'neon',
    label: 'Neon',
    name: 'Curve King Neon',
    icon: '🌀',
    badge: '+28% BEND',
    isFunny: false,
    unlockGoals: 0,
    radius: 0.21,
    speedMult: 0.98,
    curlMult: 1.28,
    knuckleMult: 0.95,
    gravityMult: 0.96,
    drag: 0.11,
    windMult: 1.05,
    groundBounce: 0.55,
    groundFriction: 0.83,
    postBounce: 1.84,
    keeperPowerFactor: 0.98,
    netImpulseMult: 1.0,
    wobble: 0.02,
    spinDecay: 0.04,
    trailColor: 0xf472b6,
    color: '#f472b6',
    accent: '#fbcfe8',
    desc: 'High-grip neon hexes that whip around the keeper.',
    tagline: 'High-grip neon panels that hold wicked Magnus curl.',
  },
  meteor: {
    id: 'meteor',
    label: 'Meteor',
    name: 'Meteor Striker',
    icon: '🔥',
    badge: '+16% POWER',
    isFunny: false,
    unlockGoals: 0,
    radius: 0.21,
    speedMult: 1.16,
    curlMult: 0.92,
    knuckleMult: 1.12,
    gravityMult: 1.04,
    drag: 0.09,
    windMult: 0.85,
    groundBounce: 0.48,
    groundFriction: 0.84,
    postBounce: 1.86,
    keeperPowerFactor: 1.22,
    netImpulseMult: 1.35,
    wobble: 0.04,
    spinDecay: 0.06,
    trailColor: 0xf97316,
    color: '#f97316',
    accent: '#fde047',
    desc: 'Blazing magma core built for unstoppable top-bins rockets.',
    tagline: 'Blazing magma velocity built to rattle the crossbar.',
  },
  prism: {
    id: 'prism',
    label: 'Prism',
    name: 'Cyber Prism',
    icon: '💎',
    badge: '+25% KNUCKLE',
    isFunny: false,
    unlockGoals: 0,
    radius: 0.21,
    speedMult: 1.02,
    curlMult: 1.08,
    knuckleMult: 1.25,
    gravityMult: 0.88,
    drag: 0.13,
    windMult: 1.15,
    groundBounce: 0.56,
    groundFriction: 0.82,
    postBounce: 1.85,
    keeperPowerFactor: 1.02,
    netImpulseMult: 1.05,
    wobble: 0.12,
    spinDecay: 0.07,
    trailColor: 0x22d3ee,
    color: '#a855f7',
    accent: '#22d3ee',
    desc: 'Holographic aero-shell with wicked late flutter & float.',
    tagline: 'Faceted aero-shell that floats and dances mid-air.',
  },
  gold: {
    id: 'gold',
    label: '24K',
    name: '24K Jackson Legend',
    icon: '🏆',
    badge: 'ELITE ALL',
    isFunny: false,
    unlockGoals: 0,
    radius: 0.21,
    speedMult: 1.1,
    curlMult: 1.18,
    knuckleMult: 1.15,
    gravityMult: 0.95,
    drag: 0.1,
    windMult: 0.92,
    groundBounce: 0.54,
    groundFriction: 0.84,
    postBounce: 1.85,
    keeperPowerFactor: 1.15,
    netImpulseMult: 1.25,
    wobble: 0.0,
    spinDecay: 0.05,
    trailColor: 0xfacc15,
    color: '#facc15',
    accent: '#fef08a',
    desc: 'Championship 24K gold edition. Elite speed, curve & dip.',
    tagline: '24K match prestige with elite speed, bend & punch.',
  },
  plasma: {
    id: 'plasma',
    label: 'Plasma',
    name: 'Plasma Supernova',
    icon: '⚡',
    badge: 'UNLOCK • 5 GOALS',
    isFunny: false,
    unlockGoals: 5,
    radius: 0.21,
    speedMult: 1.15,
    curlMult: 1.24,
    knuckleMult: 1.2,
    gravityMult: 0.9,
    drag: 0.09,
    windMult: 0.95,
    groundBounce: 0.58,
    groundFriction: 0.85,
    postBounce: 1.88,
    keeperPowerFactor: 1.2,
    netImpulseMult: 1.3,
    wobble: 0.06,
    spinDecay: 0.04,
    trailColor: 0x06b6d4,
    color: '#22d3ee',
    accent: '#f472b6',
    desc: 'Hyper-charged plasma core. Unlocks at 5 career goals!',
    tagline: 'Supercharged plasma sphere with explosive curl & speed.',
  },
  pumpkin: {
    id: 'pumpkin',
    label: 'Pumpkin',
    name: 'Spooky Pumpkin',
    icon: '🎃',
    badge: 'FUNNY • WOBBLY',
    isFunny: true,
    unlockGoals: 0,
    radius: 0.25,
    speedMult: 0.94,
    curlMult: 0.88,
    knuckleMult: 1.32,
    gravityMult: 1.14,
    drag: 0.16,
    windMult: 0.9,
    groundBounce: 0.34,
    groundFriction: 0.72,
    postBounce: 1.55,
    keeperPowerFactor: 1.18,
    netImpulseMult: 1.35,
    wobble: 0.35,
    spinDecay: 0.14,
    trailColor: 0xf97316,
    color: '#fb923c',
    accent: '#16a34a',
    desc: 'Lumpy ribbed jack-o-lantern that wobbles & thuds into the net.',
    tagline: 'Ribbed squash physics: heavy thud, odd wobble, chunky bounce!',
  },
  balloon: {
    id: 'balloon',
    label: 'Balloon',
    name: 'Helium Balloon',
    icon: '🎈',
    badge: 'FUNNY • FLOATY',
    isFunny: true,
    unlockGoals: 0,
    radius: 0.26,
    speedMult: 0.84,
    curlMult: 1.75,
    knuckleMult: 1.4,
    gravityMult: 0.24,
    drag: 0.56,
    windMult: 2.6,
    groundBounce: 0.88,
    groundFriction: 0.9,
    postBounce: 1.94,
    keeperPowerFactor: 0.35,
    netImpulseMult: 0.35,
    wobble: 0.45,
    spinDecay: 0.45,
    trailColor: 0xfb7185,
    color: '#f43f5e',
    accent: '#fecdd3',
    desc: 'Ultra-light party balloon that floats, catches wind & bends wildly!',
    tagline: 'Zero-gravity float, massive wind drift & boingy rebounds!',
  },
  bowling: {
    id: 'bowling',
    label: 'Bowling',
    name: '16lb Bowling Ball',
    icon: '🎳',
    badge: 'FUNNY • HEAVY',
    isFunny: true,
    unlockGoals: 0,
    radius: 0.22,
    speedMult: 1.06,
    curlMult: 0.16,
    knuckleMult: 0.1,
    gravityMult: 1.58,
    drag: 0.03,
    windMult: 0.15,
    groundBounce: 0.12,
    groundFriction: 0.92,
    postBounce: 1.35,
    keeperPowerFactor: 1.65,
    netImpulseMult: 2.2,
    wobble: 0.0,
    spinDecay: 0.02,
    trailColor: 0x6366f1,
    color: '#818cf8',
    accent: '#1e1b4b',
    desc: 'Solid 16lb wrecking ball that ignores wind & crushes keeper catches.',
    tagline: 'Heavy cannonball: drops fast, dead bounce, blasts through gloves!',
  },
  beachball: {
    id: 'beachball',
    label: 'Beach',
    name: 'Giant Beach Ball',
    icon: '🏖️',
    badge: 'FUNNY • BOINGY',
    isFunny: true,
    unlockGoals: 0,
    radius: 0.31,
    speedMult: 0.88,
    curlMult: 1.55,
    knuckleMult: 1.25,
    gravityMult: 0.42,
    drag: 0.48,
    windMult: 2.1,
    groundBounce: 0.85,
    groundFriction: 0.88,
    postBounce: 1.96,
    keeperPowerFactor: 0.45,
    netImpulseMult: 0.45,
    wobble: 0.25,
    spinDecay: 0.35,
    trailColor: 0x38bdf8,
    color: '#fde047',
    accent: '#ef4444',
    desc: 'Oversized colorful beach ball with huge bounce & summer-breeze curl.',
    tagline: 'Jumbo radius, breezy loft & springy post ricochets!',
  },
  disco: {
    id: 'disco',
    label: 'Disco',
    name: 'Mirror Disco Ball',
    icon: '🪩',
    badge: 'FUNNY • GROOVY',
    isFunny: true,
    unlockGoals: 0,
    radius: 0.22,
    speedMult: 1.04,
    curlMult: 1.22,
    knuckleMult: 1.1,
    gravityMult: 0.98,
    drag: 0.11,
    windMult: 1.0,
    groundBounce: 0.62,
    groundFriction: 0.85,
    postBounce: 1.88,
    keeperPowerFactor: 1.08,
    netImpulseMult: 1.15,
    wobble: 0.08,
    spinDecay: 0.04,
    trailColor: 0xe879f9,
    color: '#e879f9',
    accent: '#38bdf8',
    desc: 'Mirrored party sphere that spins cleanly & lights up the stadium!',
    tagline: 'Crisp mirror-tile spin with funky bounce & party vibes!',
  },
  watermelon: {
    id: 'watermelon',
    label: 'Melon',
    name: 'Juicy Watermelon',
    icon: '🍉',
    badge: 'FUNNY • SPLASH',
    isFunny: true,
    unlockGoals: 0,
    radius: 0.24,
    speedMult: 0.96,
    curlMult: 0.72,
    knuckleMult: 1.18,
    gravityMult: 1.2,
    drag: 0.14,
    windMult: 0.75,
    groundBounce: 0.25,
    groundFriction: 0.74,
    postBounce: 1.48,
    keeperPowerFactor: 1.28,
    netImpulseMult: 1.45,
    wobble: 0.22,
    spinDecay: 0.12,
    trailColor: 0x4ade80,
    color: '#22c55e',
    accent: '#f43f5e',
    desc: 'Dense striped melon that splats low on turf & rattles the net.',
    tagline: 'Dense summer melon: low splatter bounce & heavy net punch!',
  },
};

export const GLOVE_SKINS = {
  cyan: { id: 'cyan', name: 'Cyber Cyan', color: 0x22d3ee, hex: '#22d3ee', unlockSaves: 0 },
  crimson: { id: 'crimson', name: 'Crimson Fury', color: 0xf43f5e, hex: '#f43f5e', unlockSaves: 0 },
  gold: { id: 'gold', name: '24K Gold Gloves', color: 0xfacc15, hex: '#facc15', unlockSaves: 5 },
};

export const CELEBRATIONS = {
  siuuu: { id: 'siuuu', name: 'SIUUU Spin', label: 'SIUUU', icon: '🐐', unlockGoals: 0 },
  slide: { id: 'slide', name: 'Knee Slide', label: 'Slide', icon: '🦵', unlockGoals: 0 },
  airplane: { id: 'airplane', name: 'Airplane', label: 'Plane', icon: '✈️', unlockGoals: 0 },
  backflip: { id: 'backflip', name: 'Backflip', label: 'Flip', icon: '🤸', unlockGoals: 3 },
  griddy: { id: 'griddy', name: 'The Griddy', label: 'Griddy', icon: '🕺', unlockGoals: 8 },
  messi_sky: { id: 'messi_sky', name: 'Messi Sky Point', label: 'Sky Point', icon: '☝️', unlockGoals: 0 },
  superhero: { id: 'superhero', name: 'Superhero Stance', label: 'Hero', icon: '🦸', unlockGoals: 0 },
  worm: { id: 'worm', name: 'The Worm', label: 'Worm', icon: '🪱', unlockGoals: 0 },
  trophy_lift: { id: 'trophy_lift', name: 'Trophy Lift', label: 'Trophy', icon: '🏆', unlockGoals: 0 },
  floss: { id: 'floss', name: 'The Floss', label: 'Floss', icon: '🕺', unlockGoals: 0 },
};

export const KEEPER_CELEBRATIONS = {
  dibu_shimmy: { id: 'dibu_shimmy', name: 'Dibu Shimmy', label: 'Shimmy', icon: '💃', unlockSaves: 0 },
  golden_glove_lift: { id: 'golden_glove_lift', name: 'Golden Glove Lift', label: 'Glove Cup', icon: '🏆', unlockSaves: 0 },
  finger_wag: { id: 'finger_wag', name: 'Finger Wag', label: 'No-No!', icon: '☝️', unlockSaves: 0 },
  keeper_moonwalk: { id: 'keeper_moonwalk', name: 'Keeper Moonwalk', label: 'Moonwalk', icon: '🌙', unlockSaves: 0 },
};

export const KICK_TYPES = {
  curl: {
    id: 'curl',
    name: 'Inside Curl',
    icon: '🌀',
    speedBase: 26.5,
    curlStrength: 16.5,
    knuckle: 0.0,
    loftBias: 0.12,
    desc: 'Sweeping Magnus bend around the keeper.',
  },
  power: {
    id: 'power',
    name: 'Power Rocket',
    icon: '🚀',
    speedBase: 34.0,
    curlStrength: 4.5,
    knuckle: 0.4,
    loftBias: 0.03,
    desc: 'Blistering laser strike. Hard to hold!',
  },
  knuckle: {
    id: 'knuckle',
    name: 'Knuckleball',
    icon: '⚡',
    speedBase: 30.5,
    curlStrength: 2.0,
    knuckle: 1.0,
    loftBias: 0.08,
    desc: 'Unpredictable late aero-swerve & dip.',
  },
  panenka: {
    id: 'panenka',
    name: 'Panenka Chip',
    icon: '🪶',
    speedBase: 17.5,
    curlStrength: 3.0,
    knuckle: 0.0,
    loftBias: 0.42,
    desc: 'Cheeky high-arcing chip over a diving keeper.',
  },
  trivela: {
    id: 'trivela',
    name: 'Trivela Whip',
    icon: '🔥',
    speedBase: 28.8,
    curlStrength: -18.0, // Outside-boot reverse whip!
    knuckle: 0.2,
    loftBias: 0.1,
    desc: 'Outside-of-the-boot reverse whip!',
  },
};

export const KEEPER_TECHNIQUES = {
  catch: {
    id: 'catch',
    name: 'Two-Hand Catch',
    icon: '🧤',
    reachMult: 0.88,
    reboundPower: 0.0, // Clean hold!
    powerResist: 0.94,
    catchPowerFactor: 0.94,
    scoreBonus: 180,
    desc: 'Cleanly traps the ball for bonus points. Tighter reach.',
  },
  punch: {
    id: 'punch',
    name: 'Fist Punch',
    icon: '👊',
    reachMult: 1.06,
    reboundPower: 1.25,
    powerResist: 1.35,
    catchPowerFactor: 1.35,
    scoreBonus: 120,
    desc: 'Explosive parry! Best vs Power Rockets & Knuckleballs.',
  },
  fingertip: {
    id: 'fingertip',
    name: 'Fingertip Stretch',
    icon: '🖐️',
    reachMult: 1.24,
    reboundPower: 0.55,
    powerResist: 0.9,
    catchPowerFactor: 0.9,
    scoreBonus: 150,
    desc: 'Maximum reach to tip top-corner curlers wide!',
  },
};

export const TRICK_SHOTS = {
  boomerang: {
    id: 'boomerang',
    name: 'Banana Boomerang',
    shortName: 'Boomerang',
    icon: '🍌',
    callout: '🍌 BANANA BOOMERANG!',
    trailColor: 0xfacc15,
    burstColor: 0xfde047,
    scoreBonus: 250,
    speedMult: 1.0,
    curlMult: 2.25,
    gravityMult: 1.0,
    loftBonus: 0.04,
    suppressScatter: false,
    sfxStyle: 'whip',
    hint: 'Curl/Trivela + extreme spin (90%+) + Sweet-Spot power.',
  },
  zigzag: {
    id: 'zigzag',
    name: 'Lightning Zig-Zag',
    shortName: 'Zig-Zag',
    icon: '⚡',
    callout: '⚡ LIGHTNING ZIG-ZAG!',
    trailColor: 0x22d3ee,
    burstColor: 0x38bdf8,
    scoreBonus: 280,
    speedMult: 1.0,
    curlMult: 0.25,
    gravityMult: 1.0,
    loftBonus: 0.0,
    suppressScatter: true,
    sfxStyle: 'electric',
    hint: 'Knuckleball + wiggle spin Left-Right-Left before striking.',
  },
  ghost_mirage: {
    id: 'ghost_mirage',
    name: 'Ghost Mirage',
    shortName: 'Mirage',
    icon: '👻',
    callout: '👻 GHOST MIRAGE STRIKE!',
    trailColor: 0xe879f9,
    burstColor: 0xf0abfc,
    scoreBonus: 300,
    speedMult: 1.12,
    curlMult: 1.05,
    gravityMult: 0.85,
    loftBonus: 0.0,
    suppressScatter: true,
    sfxStyle: 'mirage',
    hint: 'Hit Sweet-Spot power with Power/Curl while ON FIRE.',
  },
  frog_hop: {
    id: 'frog_hop',
    name: 'Frog-Hop Skipper',
    shortName: 'Frog-Hop',
    icon: '🐸',
    callout: '🐸 FROG-HOP SKIPPER!',
    trailColor: 0x4ade80,
    burstColor: 0x86efac,
    scoreBonus: 260,
    speedMult: 0.78,
    curlMult: 0.4,
    gravityMult: 2.45,
    loftBonus: 0.0,
    suppressScatter: true,
    sfxStyle: 'boing',
    hint: 'Double-tap Down (S/↓), or aim low with a soft Power tap.',
  },
  bicycle_360: {
    id: 'bicycle_360',
    name: '360° Bicycle Tornado',
    shortName: 'Bicycle 360',
    icon: '🔄',
    callout: '🔄 360° BICYCLE TORNADO!',
    trailColor: 0xf472b6,
    burstColor: 0x22d3ee,
    scoreBonus: 350,
    speedMult: 1.08,
    curlMult: 0.3,
    gravityMult: 1.0,
    loftBonus: 0.05,
    suppressScatter: true,
    sfxStyle: 'tornado',
    hint: 'Hold Up (W/↑) and double-tap Shoot quickly!',
  },
  meteor_dip: {
    id: 'meteor_dip',
    name: 'Orbital Meteor Dip',
    shortName: 'Meteor Dip',
    icon: '🚀',
    callout: '🚀 ORBITAL METEOR DIP!',
    trailColor: 0xf97316,
    burstColor: 0xfef08a,
    scoreBonus: 320,
    speedMult: 0.85,
    curlMult: 0.15,
    gravityMult: 1.0,
    loftBonus: 0.02,
    suppressScatter: true,
    sfxStyle: 'meteor',
    hint: 'Zero-spin Power Rocket in the red zone (>92%) aimed high or from Free-Kick.',
  },
  paradinha: {
    id: 'paradinha',
    name: 'Paradinha Fake-Stutter',
    shortName: 'Paradinha',
    icon: '🧀',
    callout: '🧀 PARADINHA FAKE-STUTTER!',
    trailColor: 0xfde047,
    burstColor: 0xfbbf24,
    scoreBonus: 270,
    speedMult: 0.92,
    curlMult: 0.8,
    gravityMult: 1.0,
    loftBonus: 0.22,
    suppressScatter: true,
    sfxStyle: 'cheeky',
    hint: 'Pick Panenka and tap Q/E/Space during the run-up to freeze the keeper!',
  },
  magneto_bins: {
    id: 'magneto_bins',
    name: 'Magnetic Top-Bins',
    shortName: 'Magneto',
    icon: '🧲',
    callout: '🧲 BAR-DOWN MAGNETO!',
    trailColor: 0xfacc15,
    burstColor: 0x38bdf8,
    scoreBonus: 400,
    speedMult: 1.08,
    curlMult: 1.0,
    gravityMult: 1.0,
    loftBonus: 0.0,
    suppressScatter: true,
    sfxStyle: 'magnet',
    hint: 'Aim top corners at high power (86-92%) while ON FIRE, or clang woodwork hot!',
  },
};

function optFiniteNum(val, fallback) {
  if (val === undefined) return fallback;
  if (typeof val === 'number') return Number.isFinite(val) ? val : NaN;
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val);
    return Number.isFinite(n) ? n : NaN;
  }
  return NaN;
}

/**
 * Pure deterministic secret-shot evaluator.
 * Safe defaults ensure empty or standard shots return `null`.
 */
export function evaluateSecretShot(ctx = {}) {
  const src = ctx && typeof ctx === 'object' && !Array.isArray(ctx) ? ctx : {};
  const role = src.role === undefined ? 'kicker' : src.role;

  if (role !== 'kicker') return null;

  const kickTypeId = src.kickTypeId === undefined ? 'curl' : src.kickTypeId;
  const spin = optFiniteNum(src.spin, 0);
  const power01 = optFiniteNum(src.power01, 0.74);
  const aimX = optFiniteNum(src.aimX, 0);
  const aimY = optFiniteNum(src.aimY, 1.2);
  const combo = optFiniteNum(src.combo, 0);
  const spinWiggleCount = optFiniteNum(src.spinWiggleCount, 0);
  const isOnFire = Boolean(src.isOnFire);
  const inputCombo = src.inputCombo === undefined ? null : src.inputCombo;
  const doubleTapUpShoot = Boolean(src.doubleTapUpShoot);
  const doubleTapDown = Boolean(src.doubleTapDown);
  const runupStutter = Boolean(src.runupStutter);
  const mode = src.mode === undefined ? 'cup' : src.mode;
  const hitTargetOrWoodwork = Boolean(src.hitTargetOrWoodwork);

  const onFire = Boolean(isOnFire || (Number.isFinite(combo) && combo >= 2));

  // Priority 0: Explicit validated input combo token
  if (typeof inputCombo === 'string' && Object.hasOwn(TRICK_SHOTS, inputCombo)) {
    return inputCombo;
  }

  // Priority 1: Mid-flight woodwork/target clang while ON FIRE
  if (onFire && Boolean(hitTargetOrWoodwork)) {
    return 'magneto_bins';
  }

  // Priority 2: Hold Up + double-tap Shoot
  if (Boolean(doubleTapUpShoot)) {
    return 'bicycle_360';
  }

  // Priority 3: Panenka run-up stutter
  if (kickTypeId === 'panenka' && Boolean(runupStutter)) {
    return 'paradinha';
  }

  // Priority 4: Knuckleball + spin wiggle
  if (kickTypeId === 'knuckle' && spinWiggleCount >= 2) {
    return 'zigzag';
  }

  // Priority 5: Red-zone zero-spin Power Rocket aimed high or in freekick
  if (
    kickTypeId === 'power' &&
    power01 > 0.92 &&
    Math.abs(spin) <= 0.08 &&
    (mode === 'freekick' || aimY >= 1.95)
  ) {
    return 'meteor_dip';
  }

  // Priority 6: Extreme spin Curl/Trivela at Sweet-Spot power
  if (
    (kickTypeId === 'curl' || kickTypeId === 'trivela') &&
    Math.abs(spin) >= 0.9 &&
    power01 >= 0.68 &&
    power01 <= 0.86
  ) {
    return 'boomerang';
  }

  // Priority 7: Double-tap Down OR low soft Power shot
  if (
    Boolean(doubleTapDown) ||
    (kickTypeId === 'power' && aimY <= 0.6 && power01 >= 0.28 && power01 <= 0.54)
  ) {
    return 'frog_hop';
  }

  // Priority 8: On-shot Magnetic Top-Bins (86%..92% aimed at upper corners while ON FIRE)
  if (
    onFire &&
    Math.abs(aimX) >= 2.3 &&
    aimY >= 1.72 &&
    power01 > 0.86 &&
    power01 <= 0.92
  ) {
    return 'magneto_bins';
  }

  // Priority 9: Ghost Mirage (ON FIRE + Sweet-Spot Power/Curl)
  if (
    onFire &&
    (kickTypeId === 'power' || kickTypeId === 'curl') &&
    power01 >= 0.68 &&
    power01 <= 0.86 &&
    Math.abs(spin) < 0.9
  ) {
    return 'ghost_mirage';
  }

  return null;
}

export const DEFAULT_CAREER = {
  goals: 0,
  saves: 0,
  cups: 0,
  topSpeed: 0,
  unlockedMessi: false,
  unlockedDibu: false,
  selectedKicker: 'jackson',
  selectedKeeper: 'jackson',
  messiKit: 'argentina',
  discoveredTricks: [],
};

function toNonNegInt(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.floor(n);
}

export function normalizeCareer(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const goals = toNonNegInt(src.goals);
  const saves = toNonNegInt(src.saves);
  const cups = toNonNegInt(src.cups);
  const rawSpeed = Number(src.topSpeed);
  const topSpeed = Number.isFinite(rawSpeed) && rawSpeed > 0 ? rawSpeed : 0;

  const unlockedMessi =
    Boolean(src.unlockedMessi) ||
    goals >= CHARACTER_SPECS.messi.unlockGoals ||
    cups >= CHARACTER_SPECS.messi.unlockCups;

  const unlockedDibu =
    Boolean(src.unlockedDibu) ||
    saves >= CHARACTER_SPECS.dibu.unlockSaves ||
    cups >= CHARACTER_SPECS.dibu.unlockCups;

  const selectedKicker = src.selectedKicker === 'messi' && unlockedMessi ? 'messi' : 'jackson';
  const selectedKeeper = src.selectedKeeper === 'dibu' && unlockedDibu ? 'dibu' : 'jackson';
  const messiKit = CHARACTER_SPECS.messi.kits.includes(src.messiKit) ? src.messiKit : 'argentina';

  const seenTricks = new Set();
  const discoveredTricks = [];
  if (Array.isArray(src.discoveredTricks)) {
    for (const tid of src.discoveredTricks) {
      if (typeof tid === 'string' && Object.hasOwn(TRICK_SHOTS, tid) && !seenTricks.has(tid)) {
        seenTricks.add(tid);
        discoveredTricks.push(tid);
      }
    }
  }

  return {
    goals,
    saves,
    cups,
    topSpeed,
    unlockedMessi,
    unlockedDibu,
    selectedKicker,
    selectedKeeper,
    messiKit,
    discoveredTricks,
  };
}

export function checkHotStreakTransform(streaks = {}, role = 'kicker') {
  const isKeeper = role === 'keeper';
  const rawVal =
    typeof streaks === 'number'
      ? streaks
      : isKeeper
        ? (streaks?.keeperStreak ?? streaks?.keeper ?? 0)
        : (streaks?.kickerStreak ?? streaks?.kicker ?? 0);
  const streak = toNonNegInt(rawVal);
  const threshold = isKeeper
    ? CHARACTER_SPECS.dibu.streakThreshold
    : CHARACTER_SPECS.messi.streakThreshold;
  const transformed = streak >= threshold;
  const characterId = transformed ? (isKeeper ? 'dibu' : 'messi') : 'jackson';
  return { transformed, characterId, streak, threshold };
}

export function resolveActiveCharacter(career, streaks = {}, role = 'kicker') {
  const norm = normalizeCareer(career);
  if (role === 'keeper') {
    if (norm.selectedKeeper === 'dibu' && norm.unlockedDibu) return 'dibu';
    return checkHotStreakTransform(streaks, 'keeper').characterId;
  }
  if (norm.selectedKicker === 'messi' && norm.unlockedMessi) return 'messi';
  return checkHotStreakTransform(streaks, 'kicker').characterId;
}

export function applyCareerEvent(career, event = { type: 'migrate' }) {
  const curr = normalizeCareer(career);
  const ev = event && typeof event === 'object' ? event : { type: 'migrate' };
  const next = {
    ...curr,
    discoveredTricks: [...curr.discoveredTricks],
  };

  switch (ev.type) {
    case 'goal': {
      next.goals += 1;
      const spd = Number(ev.speedMph);
      if (Number.isFinite(spd) && spd > next.topSpeed) next.topSpeed = spd;
      if (typeof ev.trickId === 'string' && Object.hasOwn(TRICK_SHOTS, ev.trickId)) {
        if (!next.discoveredTricks.includes(ev.trickId)) {
          next.discoveredTricks.push(ev.trickId);
        }
      }
      break;
    }
    case 'save': {
      next.saves += 1;
      break;
    }
    case 'cup_win': {
      next.cups += 1;
      break;
    }
    case 'speed': {
      const spd = Number(ev.speedMph);
      if (Number.isFinite(spd) && spd > next.topSpeed) next.topSpeed = spd;
      break;
    }
    case 'trick_discovered': {
      if (typeof ev.trickId === 'string' && Object.hasOwn(TRICK_SHOTS, ev.trickId)) {
        if (!next.discoveredTricks.includes(ev.trickId)) {
          next.discoveredTricks.push(ev.trickId);
        }
      }
      break;
    }
    case 'select_kicker': {
      if (ev.characterId === 'jackson' || (ev.characterId === 'messi' && curr.unlockedMessi)) {
        next.selectedKicker = ev.characterId;
      }
      break;
    }
    case 'select_keeper': {
      if (ev.characterId === 'jackson' || (ev.characterId === 'dibu' && curr.unlockedDibu)) {
        next.selectedKeeper = ev.characterId;
      }
      break;
    }
    case 'select_messi_kit': {
      if (CHARACTER_SPECS.messi.kits.includes(ev.kit)) {
        next.messiKit = ev.kit;
      }
      break;
    }
    case 'migrate':
    default:
      break;
  }

  return normalizeCareer(next);
}

export const applyCareerProgression = applyCareerEvent;

export function diffCareerUnlocks(prevCareer, nextCareer) {
  const prev = normalizeCareer(prevCareer);
  const next = normalizeCareer(nextCareer);

  const balls = Object.values(BALL_SPECS)
    .filter((b) => b.unlockGoals > 0 && prev.goals < b.unlockGoals && next.goals >= b.unlockGoals)
    .map((b) => b.id);

  const gloves = Object.values(GLOVE_SKINS)
    .filter((g) => g.unlockSaves > 0 && prev.saves < g.unlockSaves && next.saves >= g.unlockSaves)
    .map((g) => g.id);

  const celebrations = Object.values(CELEBRATIONS)
    .filter((c) => c.unlockGoals > 0 && prev.goals < c.unlockGoals && next.goals >= c.unlockGoals)
    .map((c) => c.id);

  const prevTricks = new Set(prev.discoveredTricks);
  const tricks = next.discoveredTricks.filter((t) => !prevTricks.has(t));

  return {
    messi: !prev.unlockedMessi && next.unlockedMessi,
    dibu: !prev.unlockedDibu && next.unlockedDibu,
    balls,
    gloves,
    celebrations,
    tricks,
  };
}
