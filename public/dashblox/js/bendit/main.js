// Bend It Like Jackson — Cutting-Edge 3D Penalty Shootout for DashBlox.
import * as THREE from 'three';
import {
  requireSession,
  addCoins,
  awardXp,
  updateChallengeProgress,
  recordWorldPlayed,
  completeStarterStep,
  checkAutoBadges,
  unlockBadge,
} from '../auth.js';
import { ruinsSfx } from '../ruins/audio.js';
import { showWebGLUnavailable } from '../core/engine.js';
import { submitLeaderboardScore } from '../supabase.js';
import { applyRealism } from '../settings.js';
import { soccerSfx } from './audio.js';
import { createMultiplayer } from '../multiplayer.js';
import { createAvatar } from '../game/avatar.js';
import {
  GOAL_HALF_W,
  GOAL_HEIGHT,
  GOAL_DEPTH,
  BALL_RADIUS,
  PENALTY_Z,
  BALL_SPECS,
  CHARACTER_SPECS,
  GLOVE_SKINS,
  KICK_TYPES,
  KEEPER_TECHNIQUES,
  CELEBRATIONS,
  KEEPER_CELEBRATIONS,
  TRICK_SHOTS,
  DEFAULT_CAREER,
  normalizeCareer,
  applyCareerEvent,
  diffCareerUnlocks,
  checkHotStreakTransform,
  resolveActiveCharacter,
  evaluateSecretShot,
  computeShotLaunch,
  stepBallPhysics,
  collideGoalFrame,
} from './physics.js';
import {
  buildStadium,
  createBallMesh,
  createSoccerPlayer,
  createDefenderWall,
  createMirageBalls,
  createClashRing,
  disposeObject3D,
} from './models.js';
import {
  resetPlayerPose,
  animateKickerRunup,
  animateKickerFollowThrough,
  animateKickerCelebration,
  animateKeeperPrep,
  animateKeeperDive,
  animateKeeperCelebration,
} from './animations.js';

const DIFFICULTIES = {
  rookie: { label: 'Easy', aiSaveSkill: 0.28, aiShotSpeed: 0.68, keeperReach: 1.25, dbMult: 0.9 },
  pro:    { label: 'Pro', aiSaveSkill: 0.52, aiShotSpeed: 0.82, keeperReach: 1.12, dbMult: 1.0 },
  world:  { label: 'Hard', aiSaveSkill: 0.74, aiShotSpeed: 0.96, keeperReach: 0.96, dbMult: 1.25 },
  legend: { label: 'GOAT', aiSaveSkill: 0.88, aiShotSpeed: 1.08, keeperReach: 0.88, dbMult: 1.5 },
};

const CUP_BRACKET = [
  { stage: 'QUARTERFINAL', opponent: 'Harbor FC', skillMult: 0.85, speedMult: 0.92, wall: false },
  { stage: 'SEMIFINAL', opponent: 'Neon United', skillMult: 1.02, speedMult: 1.02, wall: false },
  { stage: 'JACKSON CUP FINAL', opponent: 'FC Jackson', skillMult: 1.20, speedMult: 1.10, wall: true },
];

const DIVE_TARGETS = {
  'top-left':  { x: -2.75, y: 1.95, roll: 1.15 },
  'mid-left':  { x: -2.65, y: 1.22, roll: 1.32 },
  'low-left':  { x: -2.55, y: 0.48, roll: 1.48 },
  'center':    { x: 0.0,   y: 1.15, roll: 0.0 },
  'low-right': { x: 2.55,  y: 0.48, roll: -1.48 },
  'mid-right': { x: 2.65,  y: 1.22, roll: -1.32 },
  'top-right': { x: 2.75,  y: 1.95, roll: -1.15 },
};

function initBendit() {
  const session = requireSession();
  if (!session) return;

  recordWorldPlayed(session.username, 'bendit', 'Bend It Like Jackson', 'bendit.html');

  const canvas = document.getElementById('bendit-canvas');
  const bestKey = `bv_bendit_best_${session.username}`;
  const careerKey = `bv_bendit_career_${session.username}`;
  const rawBest = Number(localStorage.getItem(bestKey));
  let highScore = Number.isFinite(rawBest) && rawBest > 0 ? Math.floor(rawBest) : 0;

  function loadCareer() {
    try {
      const raw = JSON.parse(localStorage.getItem(careerKey));
      return normalizeCareer(raw);
    } catch {
      return normalizeCareer(DEFAULT_CAREER);
    }
  }
  let career = loadCareer();
  function saveCareer() {
    try {
      career = normalizeCareer(career);
      localStorage.setItem(careerKey, JSON.stringify(career));
    } catch {}
  }

  // Renderer & Scene (detect software WebGL to keep SwiftShader/llvmpipe smooth without hurting hardware GPUs)
  const SOFTWARE_GL_RE = /swiftshader|llvmpipe|softpipe|lavapipe|software|microsoft basic render/i;
  function detectSoftwareWebGL() {
    try {
      const probeCanvas = document.createElement('canvas');
      probeCanvas.width = 1;
      probeCanvas.height = 1;
      const gl =
        probeCanvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
        probeCanvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
        probeCanvas.getContext('experimental-webgl', { failIfMajorPerformanceCaveat: false });
      if (!gl) return false;
      const base = String(gl.getParameter(gl.RENDERER) || '');
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const unmasked = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
      const rendererStr = unmasked || base;
      try {
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      } catch {}
      return SOFTWARE_GL_RE.test(rendererStr);
    } catch {
      return false;
    }
  }
  const softwareWebGL = detectSoftwareWebGL();

  let renderer = null;
  const glAttempts = softwareWebGL
    ? [
        { canvas, antialias: false, powerPreference: 'default', failIfMajorPerformanceCaveat: false },
        { canvas, antialias: false, failIfMajorPerformanceCaveat: false },
      ]
    : [
        { canvas, antialias: true, powerPreference: 'high-performance' },
        { canvas, antialias: false, powerPreference: 'default' },
        { canvas, antialias: false, failIfMajorPerformanceCaveat: false },
      ];
  for (const opts of glAttempts) {
    try {
      renderer = new THREE.WebGLRenderer(opts);
      break;
    } catch {
      renderer = null;
    }
  }
  if (!renderer) {
    showWebGLUnavailable(canvas, 'Bend It Like Jackson');
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = !softwareWebGL;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 160);

  // Online Multiplayer Stadium Presence & Sideline Avatars
  const remoteSoccerPlayers = new Map();
  const mp = createMultiplayer({
    roomId: 'bendit-soccer',
    scene: null,
    session,
    onPlayersChange(players) {
      const active = new Set(players.map((p) => p.clientId));
      for (const [id, av] of remoteSoccerPlayers) {
        if (!active.has(id)) {
          scene.remove(av.group);
          disposeObject3D(av.group);
          remoteSoccerPlayers.delete(id);
        }
      }
      let idx = 0;
      for (const p of players) {
        if (p.clientId === mp.clientId) continue;
        let av = remoteSoccerPlayers.get(p.clientId);
        if (!av) {
          av = createAvatar(p.displayName || p.username || 'Player', {
            avatarColor: p.avatarColor || '#00a2ff',
            hairStyle: p.hairStyle || 'spiky',
            hairColor: p.hairColor || '#2c1e16',
            faceStyle: p.faceStyle || 'happy',
          });
          av.group.scale.setScalar(0.38);
          scene.add(av.group);
          remoteSoccerPlayers.set(p.clientId, av);
        }
        const side = idx % 2 === 0 ? -1 : 1;
        const row = Math.floor(idx / 2);
        av.group.position.set(side * (7.2 + row * 1.4), 0, 4 + row * 1.8);
        av.group.lookAt(0, 0.8, 0);
        idx++;
      }
    },
  });

  // State
  const state = {
    ballId: 'classic',
    gloveId: 'cyan',
    mode: 'cup', // cup | duel | freekick | striker | keeper | targets
    diff: 'rookie',
    stadiumTheme: 'night',
    kickType: 'curl',
    keeperTech: 'catch',
    keeperDive: 'center',
    keeperDiveCustom: null, // { x, y, roll } when clicking directly on goal
    celebrationId: 'siuuu',
    keeperCelebId: 'dibu_shimmy',
    aiCelebrationId: 'siuuu',
    aiKeeperCelebId: 'finger_wag',

    cupStage: 0, // 0=QF, 1=SF, 2=Final

    phase: 'setup', // setup | aim | keeper_prep | runup | flight | resolve | replay | gameover
    role: 'kicker', // kicker | keeper
    round: 1,
    maxRounds: 6,
    youGoals: 0,
    cpuGoals: 0,
    roundDots: [],

    score: 0,
    combo: 0,
    kickerStreak: 0,
    keeperStreak: 0,
    bestStreak: 0,
    coinsEarned: 0,
    topSpeedMph: 0,
    maxCurveDeg: 0,
    topBinsCount: 0,
    cleanCatches: 0,
    woodworkHits: 0,
    perfectReads: 0,

    // Environment & Chaos
    windX: 0, // -1.9..+1.9 m/s^2 lateral wind
    camShake: 0,
    keeperTimingBoost: 1.0,
    keeperDivedAt: -1,
    keeperStamina: 100,
    keeperCaughtBall: false,
    keeperTauntTimer: 0,
    keeperTauntedThisRound: false,

    // Kick spot (penalty = 0, 11; freekick varies!)
    kickSpotX: 0,
    kickSpotZ: PENALTY_Z,
    hasWall: false,
    wallX: 0,
    wallZ: 5.5,
    wallJump: 0,
    wallShouldJump: false,
    wallPanna: false,

    // Aiming & Combos
    aimX: 1.9,
    aimY: 1.7,
    aimLocked: false,
    spin: 0.35,
    charging: false,
    chargeMode: 'hold', // hold | tap2
    chargeStartTime: 0,
    power: 0,
    powerDir: 1,

    spinWiggleBuffer: [],
    lastStrikeTapTime: 0,
    lastUpReleaseTime: 0,
    doubleTapUpShoot: false,
    lastDownTapTime: 0,
    doubleTapDown: false,
    runupStutter: false,
    runupDuration: 0.78,
    aiDiveDelay: 0,

    // Flight physics
    ballPos: new THREE.Vector3(0, BALL_RADIUS, PENALTY_Z),
    ballVel: new THREE.Vector3(),
    ballSpin: new THREE.Vector3(),
    knuckle: 0,
    gravity: 9.81,
    flightTime: 0,
    approxTime: 0.45,
    trickFreq: 0,
    trickAmp: 0,
    bounceCount: 0,
    magnetTarget: null,
    activeShotKickType: 'curl',
    shotIsOnFire: false,
    activeTrickId: null,
    lastTrickId: null,
    pinballHits: 0,

    shotResolved: false,
    keeperFumbled: false,
    hitWoodworkThisShot: false,
    wentUnderWall: false,
    lastOutcome: null,
    isTopBinsGoal: false,
    slowMoTimer: 0,
    runupTimer: 0,
    prepTimer: 0,
    resolveTimer: 0,

    aiDiveKey: 'center',
    aiShotPlan: null,
    kickerTellShown: false,
  };

  let benditReady = false;
  let windowFocused = true;
  let docHidden = Boolean(document.hidden);
  let webglContextLost = false;
  let advancingRound = false;

  function isGamePaused() {
    return docHidden || !windowFocused;
  }

  function getActiveKickerChar() {
    return resolveActiveCharacter(
      career,
      { kickerStreak: state.kickerStreak, keeperStreak: state.keeperStreak },
      'kicker'
    );
  }

  function getActiveKeeperChar() {
    return resolveActiveCharacter(
      career,
      { kickerStreak: state.kickerStreak, keeperStreak: state.keeperStreak },
      'keeper'
    );
  }

  function isOnFire() {
    const roleStreak = state.role === 'keeper' ? state.keeperStreak : state.kickerStreak;
    if (roleStreak >= 2) return true;
    if (state.mode !== 'duel' && state.mode !== 'cup' && state.combo >= 2) return true;
    return false;
  }

  // Read-only telemetry contract (TEST_INFRA_BENDIT.md § 2.1)
  window.__BENDIT__ = Object.freeze({
    getSnapshot() {
      return Object.freeze({
        ready: benditReady,
        phase: state.phase,
        mode: state.mode,
        difficulty: state.diff,
        round: state.round,
        maxRounds: state.maxRounds,
        role: state.role,
        score: state.score,
        youGoals: state.youGoals,
        cpuGoals: state.cpuGoals,
        combo: state.combo,
        kickerStreak: state.kickerStreak,
        keeperStreak: state.keeperStreak,
        isOnFire: isOnFire(),
        activeKickerChar: getActiveKickerChar(),
        activeKeeperChar: getActiveKeeperChar(),
        ballId: state.ballId,
        celebrationId: state.celebrationId,
        keeperCelebId: state.keeperCelebId,
        kickTypeId: state.kickType,
        keeperTechId: state.keeperTech,
        lastTrickId: state.lastTrickId,
        discoveredTricksCount: career.discoveredTricks.length,
        ballPos: { x: state.ballPos.x, y: state.ballPos.y, z: state.ballPos.z },
        ballVel: { x: state.ballVel.x, y: state.ballVel.y, z: state.ballVel.z },
        lastOutcome: state.lastOutcome,
        keeperStamina: state.keeperStamina,
        career: Object.freeze({
          goals: career.goals,
          saves: career.saves,
          cups: career.cups,
          topSpeed: career.topSpeed,
          unlockedMessi: career.unlockedMessi,
          unlockedDibu: career.unlockedDibu,
          selectedKicker: career.selectedKicker,
          selectedKeeper: career.selectedKeeper,
          messiKit: career.messiKit,
          discoveredTricks: [...career.discoveredTricks],
        }),
      });
    },
  });

  // World Objects
  let stadium = buildStadium(scene, state.stadiumTheme);
  function applyCurrentRealism() {
    if (softwareWebGL) {
      const area = Math.max(1, window.innerWidth * window.innerHeight);
      const swDpr = Math.min(1, Math.max(0.5, Math.sqrt(360000 / area)));
      renderer.setPixelRatio(swDpr);
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.shadowMap.enabled = false;
      renderer.toneMappingExposure = 1.08;
      if (stadium?.dirLight) stadium.dirLight.castShadow = false;
      scene.environment = null;
    } else {
      applyRealism(renderer, stadium.dirLight, scene);
    }
  }
  applyCurrentRealism();

  let ballMesh = createBallMesh(state.ballId);
  scene.add(ballMesh);

  const kicker = createSoccerPlayer({ isKeeper: false, jerseyColor: 0x0284c7, accentColor: 0xfacc15 });
  const keeper = createSoccerPlayer({ isKeeper: true, jerseyColor: 0x10b981, accentColor: 0x22d3ee, gloveColor: 0x22d3ee });
  scene.add(kicker.root);
  scene.add(keeper.root);

  const defenderWall = createDefenderWall();
  defenderWall.group.visible = false;
  scene.add(defenderWall.group);

  let mirageGroup = null;
  function disposeMirage() {
    if (mirageGroup) {
      mirageGroup.dispose();
      mirageGroup = null;
    }
  }

  const activeClashRings = [];
  function clearClashRings() {
    for (const r of activeClashRings) r.dispose();
    activeClashRings.length = 0;
  }
  function spawnClashRingAt(pos, type = 'fire') {
    if (activeClashRings.length >= 6) {
      const old = activeClashRings.shift();
      old.dispose();
    }
    const ring = createClashRing(type);
    ring.position.copy(pos);
    ring.lookAt(camera.position);
    scene.add(ring);
    activeClashRings.push(ring);
  }

  function syncHeroOutfits() {
    const kickerChar = state.role === 'kicker' ? getActiveKickerChar() : 'jackson';
    const keeperChar = getActiveKeeperChar();
    const desiredKit = kickerChar === 'messi' ? career.messiKit : 'classic';
    if (kicker.characterId !== kickerChar || (kickerChar === 'messi' && kicker.kitVariant !== desiredKit)) {
      kicker.setHeroOutfit({
        characterId: kickerChar,
        kitVariant: desiredKit,
        isKeeper: false,
      });
    }

    const desiredGlove = GLOVE_SKINS[state.gloveId]?.color || 0x22d3ee;
    if (keeper.characterId !== keeperChar) {
      keeper.setHeroOutfit({
        characterId: keeperChar,
        isKeeper: true,
        gloveColor: keeperChar === 'dibu' ? undefined : desiredGlove,
      });
    } else if (keeperChar !== 'dibu') {
      keeper.gloveMat.color.setHex(desiredGlove);
    }

    const kickerHot = kickerChar === 'messi' || (state.role === 'kicker' && isOnFire());
    const keeperHot = keeperChar === 'dibu' || (state.role === 'keeper' && isOnFire());
    kicker.setAura(kickerHot, kickerChar === 'messi' ? 0x74acdf : 0xf97316);
    keeper.setAura(keeperHot, keeperChar === 'dibu' ? 0xfacc15 : 0x38bdf8);
  }

  // Trajectory Preview Line
  const previewGeo = new THREE.BufferGeometry();
  const previewMat = new THREE.LineDashedMaterial({
    color: 0xfde047,
    dashSize: 0.35,
    gapSize: 0.22,
    transparent: true,
    opacity: 0.8,
  });
  const previewLine = new THREE.Line(previewGeo, previewMat);
  scene.add(previewLine);

  // 3D Glowing Goal Aim Ring
  const goalAimRing = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.31, 24),
    new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
  );
  goalAimRing.visible = false;
  scene.add(goalAimRing);

  // Ball Flight Ribbon Trail
  const TRAIL_COUNT = 28;
  const trailMeshes = [];
  const trailGroup = new THREE.Group();
  scene.add(trailGroup);
  for (let i = 0; i < TRAIL_COUNT; i++) {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS * 0.55, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0 })
    );
    m.visible = false;
    trailGroup.add(m);
    trailMeshes.push(m);
  }
  let trailIdx = 0;

  function emitTrailNode() {
    const tm = trailMeshes[trailIdx % TRAIL_COUNT];
    const trickSpec = state.activeTrickId ? TRICK_SHOTS[state.activeTrickId] : null;
    const ballSpec = BALL_SPECS[state.ballId] || BALL_SPECS.classic;
    const col = trickSpec?.trailColor ?? (state.shotIsOnFire ? 0xf97316 : ballSpec.trailColor);
    tm.position.copy(state.ballPos);
    tm.material.color.setHex(col);
    tm.material.opacity = state.shotIsOnFire || trickSpec ? 0.88 : 0.65;
    tm.scale.setScalar(state.shotIsOnFire || trickSpec ? 1.35 : 1.0);
    tm.visible = true;
    trailIdx++;
  }

  // Burst & Confetti Particles
  const particles = [];
  const particleGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
  function spawnBurst(pos, colorHex, count = 18, speed = 7) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(particleGeo, mat);
      mesh.position.copy(pos);
      scene.add(mesh);
      particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * speed * 2,
          Math.random() * speed * 1.4 + 1.5,
          (Math.random() - 0.5) * speed * 2
        ),
        life: 0.6 + Math.random() * 0.55,
        maxLife: 1.05,
      });
    }
  }

  function spawnBallImpactVfx(pos, ballId, kind = 'bounce') {
    const spec = BALL_SPECS[ballId] || BALL_SPECS.classic;
    if (ballId === 'bowling') {
      spawnBurst(pos, 0x3f2e18, kind === 'goal' ? 24 : 12, 6.5);
      if (kind === 'goal') spawnBurst(pos, 0xf8fafc, 16, 8);
      state.camShake = Math.max(state.camShake, kind === 'bounce' ? 0.18 : 0.34);
    } else if (ballId === 'balloon') {
      spawnBurst(pos, 0xfb7185, 10, 3.2);
    } else if (ballId === 'pumpkin') {
      spawnBurst(pos, 0xf97316, kind === 'goal' ? 22 : 12, 6);
      spawnBurst(pos, 0xfef08a, 8, 5);
    } else if (ballId === 'watermelon') {
      spawnBurst(pos, 0xf43f5e, kind === 'goal' ? 24 : 12, 7.5);
      spawnBurst(pos, 0x4ade80, kind === 'goal' ? 14 : 6, 6);
    } else if (ballId === 'disco') {
      const cols = [0xf8fafc, 0xf0abfc, 0x38bdf8, 0xfacc15];
      cols.forEach((c) => spawnBurst(pos, c, kind === 'goal' ? 8 : 3, 7));
      if (kind === 'goal') stadium.setDiscoMode(true, 3.2);
    } else if (ballId === 'beachball') {
      spawnBurst(pos, 0xfde047, 6, 5);
      spawnBurst(pos, 0x38bdf8, 6, 5);
    } else if (kind === 'goal') {
      spawnBurst(pos, spec.trailColor, 26, 9);
    } else if (kind === 'post') {
      spawnBurst(pos, 0xfacc15, 20, 8);
    }
  }

  function firePyroCannons() {
    const colors = [0xfacc15, 0x38bdf8, 0xf472b6, 0x4ade80];
    for (const x of [-4.2, 4.2]) {
      for (let i = 0; i < 24; i++) {
        const col = colors[i % colors.length];
        const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 1 });
        const mesh = new THREE.Mesh(particleGeo, mat);
        mesh.position.set(x, 0.3, -1.2);
        scene.add(mesh);
        particles.push({
          mesh,
          vel: new THREE.Vector3((Math.random() - 0.5) * 4.5, 8 + Math.random() * 6, (Math.random() - 0.5) * 3.5),
          life: 1.1 + Math.random() * 0.5,
          maxLife: 1.5,
        });
      }
    }
  }

  // Skill Target Rings
  const targetRings = [];
  function clearTargetRings() {
    for (const r of targetRings) {
      scene.remove(r.mesh);
      disposeObject3D(r.mesh);
    }
    targetRings.length = 0;
  }
  function spawnTargetRings() {
    clearTargetRings();
    const spots = [
      [-2.75, 1.85],
      [2.75, 1.85],
      [-2.65, 0.65],
      [2.65, 0.65],
      [0, 1.9],
    ];
    const pickA = spots[Math.floor(Math.random() * spots.length)];
    let pickB = spots[Math.floor(Math.random() * spots.length)];
    if (pickB === pickA) pickB = spots[(spots.indexOf(pickA) + 2) % spots.length];

    [pickA, pickB].forEach(([tx, ty], idx) => {
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(0.56, 0.065, 12, 32),
        new THREE.MeshBasicMaterial({ color: idx === 0 ? 0xfacc15 : 0xf472b6 })
      );
      mesh.position.set(tx, ty, -0.05);
      scene.add(mesh);
      targetRings.push({ mesh, x: tx, y: ty, hit: false });
    });
  }

  // Replay Buffer
  const replayFrames = [];
  let replayIdx = 0;

  // DOM Elements
  const $ = (id) => document.getElementById(id);
  const elScore = $('hud-score');
  const elCombo = $('hud-combo');
  const elBest = $('hud-best');
  const elCoins = $('hud-coins');
  const elRoleLabel = $('hud-role-label');
  const elMatchScore = $('hud-match-score');
  const elDots = $('hud-dots');
  const elAimReticle = $('aim-reticle');
  const elDiveReticle = $('dive-reticle');
  const elWindPill = $('wind-pill');
  const elKickerDock = $('kicker-dock');
  const elKeeperDock = $('keeper-dock');
  const elSpinSlider = $('spin-slider');
  const elSpinVal = $('spin-val');
  const elPowerFill = $('power-fill');
  const elPowerVal = $('power-val');
  const elBallBadge = $('hud-ball-badge');
  const elKeeperTell = $('keeper-tell');
  const elCallout = $('callout-banner');
  const elCalloutMain = $('callout-main');
  const elCalloutSub = $('callout-sub');
  const elSlowMo = $('slowmo-pill');
  const elBtnReplay = $('btn-replay');
  const elBtnNextRound = $('btn-next-round');
  const elSetupOverlay = $('setup-overlay');
  const elGameOverOverlay = $('gameover-overlay');
  const elBtnResumeLocker = $('btn-resume-locker');

  $('btn-mute').textContent = ruinsSfx.muted ? '🔇' : '🔊';
  elBest.textContent = highScore.toLocaleString();

  function refreshLockerUnlocks() {
    $('car-goals').textContent = career.goals;
    $('car-saves').textContent = career.saves;
    $('car-cups').textContent = career.cups;
    $('car-speed').textContent = `${career.topSpeed} MPH`;

    const tricksBadge = $('tricks-discovered-badge');
    if (tricksBadge) {
      const totalTricks = Object.keys(TRICK_SHOTS).length;
      tricksBadge.textContent = `${career.discoveredTricks.length}/${totalTricks} Tricks`;
    }

    const jacksonBtn = document.querySelector('#hero-select-grid [data-hero="jackson"]');
    const messiBtn = document.querySelector('#hero-select-grid [data-hero="messi"]');
    const dibuBtn = document.querySelector('#hero-select-grid [data-hero="dibu"]');
    if (messiBtn) {
      messiBtn.classList.toggle('locked', !career.unlockedMessi);
      messiBtn.classList.toggle('active', career.unlockedMessi && career.selectedKicker === 'messi');
      const sub = messiBtn.querySelector('.pick-sub');
      if (sub) sub.textContent = career.unlockedMessi ? 'UNLOCKED!' : `${career.goals}/10 Goals`;
    }
    if (dibuBtn) {
      dibuBtn.classList.toggle('locked', !career.unlockedDibu);
      dibuBtn.classList.toggle('active', career.unlockedDibu && career.selectedKeeper === 'dibu');
      const sub = dibuBtn.querySelector('.pick-sub');
      if (sub) sub.textContent = career.unlockedDibu ? 'UNLOCKED!' : `${career.saves}/8 Saves`;
    }
    if (jacksonBtn) {
      jacksonBtn.classList.toggle('active', career.selectedKicker === 'jackson' && career.selectedKeeper === 'jackson');
    }
    document.querySelectorAll('#hero-select-grid [data-messi-kit], #hero-select-grid [data-kit]').forEach((b) => {
      const k = b.dataset.messiKit || b.dataset.kit;
      b.classList.toggle('active', k === career.messiKit);
    });

    const plasmaBtn = document.querySelector('#ball-select-grid [data-ball="plasma"]');
    if (plasmaBtn) {
      const unlocked = career.goals >= 5;
      plasmaBtn.classList.toggle('locked', !unlocked);
      const sub = plasmaBtn.querySelector('.pick-sub');
      if (sub) sub.textContent = unlocked ? 'UNLOCKED!' : `${career.goals}/5 Goals`;
    }

    const goldGloveBtn = document.querySelector('#glove-select-grid [data-glove="gold"]');
    if (goldGloveBtn) {
      const unlocked = career.saves >= 5;
      goldGloveBtn.classList.toggle('locked', !unlocked);
      const sub = goldGloveBtn.querySelector('.pick-sub');
      if (sub) sub.textContent = unlocked ? 'UNLOCKED!' : `${career.saves}/5 Saves`;
    }

    const backflipBtn = document.querySelector('#celeb-select-grid [data-celeb="backflip"]');
    if (backflipBtn) {
      const unlocked = career.goals >= 3;
      backflipBtn.classList.toggle('locked', !unlocked);
      const sub = backflipBtn.querySelector('.pick-sub');
      if (sub) sub.textContent = unlocked ? 'UNLOCKED!' : `${career.goals}/3 Goals`;
    }

    const griddyBtn = document.querySelector('#celeb-select-grid [data-celeb="griddy"]');
    if (griddyBtn) {
      const unlocked = career.goals >= 8;
      griddyBtn.classList.toggle('locked', !unlocked);
      const sub = griddyBtn.querySelector('.pick-sub');
      if (sub) sub.textContent = unlocked ? 'UNLOCKED!' : `${career.goals}/8 Goals`;
    }

    document.querySelectorAll('#ball-select-grid [data-ball]').forEach((b) => {
      b.classList.toggle('active', b.dataset.ball === state.ballId);
    });
    document.querySelectorAll('#celeb-select-grid [data-celeb]').forEach((b) => {
      b.classList.toggle('active', b.dataset.celeb === state.celebrationId);
    });
    document.querySelectorAll('#keeper-celeb-select-grid [data-keeper-celeb]').forEach((b) => {
      b.classList.toggle('active', b.dataset.keeperCeleb === state.keeperCelebId);
    });
  }

  function showCallout(main, sub = '', color = '#fde047', duration = 1800) {
    elCalloutMain.textContent = main;
    elCalloutMain.style.color = color;
    elCalloutSub.textContent = sub;
    elCallout.classList.add('show');
    clearTimeout(showCallout._t);
    showCallout._t = setTimeout(() => elCallout.classList.remove('show'), duration);
  }

  function updateHud() {
    elScore.textContent = state.score.toLocaleString();
    const activeStreak = state.role === 'keeper' ? state.keeperStreak : state.kickerStreak;
    const activeKicker = getActiveKickerChar();
    const activeKeeper = getActiveKeeperChar();
    const fire = isOnFire();
    const dispCombo = Math.max(activeStreak, state.mode === 'duel' || state.mode === 'cup' ? activeStreak : state.combo);
    elCombo.textContent = fire ? `🔥 ON FIRE x${Math.max(2, dispCombo)}` : dispCombo === 1 ? '🔥x1' : '';

    if (state.score > highScore) {
      highScore = state.score;
      localStorage.setItem(bestKey, String(highScore));
    }
    elBest.textContent = highScore.toLocaleString();
    elCoins.textContent = `+${state.coinsEarned} DB`;

    const heroTag =
      state.role === 'kicker' && activeKicker === 'messi'
        ? ' • 🐐 MESSI #10'
        : state.role === 'keeper' && activeKeeper === 'dibu'
        ? ' • 🧤 DIBU #23'
        : '';

    if (state.mode === 'targets') {
      elRoleLabel.textContent = `TARGETS R${state.round}/8${heroTag}`;
      elMatchScore.textContent = `${state.score.toLocaleString()} PTS`;
    } else if (state.mode === 'freekick') {
      elRoleLabel.textContent = `WALL • ${Math.round(state.kickSpotZ)}M${heroTag}`;
      elMatchScore.textContent = `YOU ${state.youGoals} - ${state.cpuGoals} CPU`;
    } else if (state.mode === 'cup') {
      const cup = CUP_BRACKET[state.cupStage];
      elRoleLabel.textContent = `🏆 ${cup.stage} • ${state.role === 'kicker' ? '👟 KICK' : '🧤 KEEP'}${heroTag}`;
      elMatchScore.textContent = `YOU ${state.youGoals} - ${state.cpuGoals} ${cup.opponent.toUpperCase()}`;
    } else {
      const roundLabel = state.round > state.maxRounds ? 'SUDDEN DEATH' : `R${state.round}/${state.maxRounds}`;
      elRoleLabel.textContent = `${roundLabel} • ${state.role === 'kicker' ? '👟 KICKER' : '🧤 KEEPER'}${heroTag}`;
      elMatchScore.textContent = `YOU ${state.youGoals} - ${state.cpuGoals} CPU`;
    }

    elDots.innerHTML = '';
    const dotCount = Math.max(state.maxRounds, state.roundDots.length);
    for (let i = 0; i < dotCount; i++) {
      const d = document.createElement('span');
      d.className = 's-dot' + (state.roundDots[i] ? ` ${state.roundDots[i]}` : '');
      elDots.appendChild(d);
    }
  }

  function rebuildBallMesh() {
    const spec = BALL_SPECS[state.ballId] || BALL_SPECS.classic;
    const ballR = spec.radius ?? BALL_RADIUS;
    if (state.ballPos.y < ballR) state.ballPos.y = ballR;
    if (!ballMesh || ballMesh.userData?.ballId !== state.ballId) {
      if (ballMesh) {
        scene.remove(ballMesh);
        disposeObject3D(ballMesh);
      }
      ballMesh = createBallMesh(state.ballId);
      scene.add(ballMesh);
    }
    ballMesh.position.copy(state.ballPos);
    ballMesh.rotation.set(0, 0, 0);
    elBallBadge.textContent = `${spec.icon || '⚽'} ${spec.name}`;
    elBallBadge.style.color = spec.color;
  }

  function updateBallPreview(ballId) {
    rebuildBallMesh();
    const spec = BALL_SPECS[ballId] || BALL_SPECS.classic;
    spawnBurst(state.ballPos, spec.trailColor, 16, 4.5);
  }

  let lastPreviewKey = '';
  const _previewPos = new THREE.Vector3();
  const _previewVel = new THREE.Vector3();
  const _previewSpin = new THREE.Vector3();
  const _previewProj = new THREE.Vector3();

  function updateTrajectoryPreview() {
    if (state.phase !== 'aim' || state.role !== 'kicker') {
      previewLine.visible = false;
      goalAimRing.visible = false;
      elAimReticle.style.display = 'none';
      return;
    }
    previewLine.visible = true;
    goalAimRing.visible = true;
    goalAimRing.position.set(state.aimX, state.aimY, 0.03);
    goalAimRing.material.color.setHex(state.aimLocked ? 0xfde047 : 0x38bdf8);

    const fire = isOnFire();
    const activeChar = getActiveKickerChar();
    const previewKey = `${state.aimX.toFixed(3)}|${state.aimY.toFixed(3)}|${state.spin.toFixed(3)}|${state.kickType}|${state.ballId}|${state.kickSpotX.toFixed(2)}|${state.kickSpotZ.toFixed(2)}|${state.windX.toFixed(2)}|${fire ? 1 : 0}|${activeChar}`;
    if (previewKey !== lastPreviewKey) {
      lastPreviewKey = previewKey;
      const ballSpec = BALL_SPECS[state.ballId] || BALL_SPECS.classic;
      const ballR = ballSpec.radius ?? BALL_RADIUS;
      const kickType = KICK_TYPES[state.kickType] || KICK_TYPES.curl;
      const launch = computeShotLaunch({
        kickSpotX: state.kickSpotX,
        kickSpotZ: state.kickSpotZ,
        targetX: state.aimX,
        targetY: state.aimY,
        power01: 0.76,
        spin: state.spin,
        kickTypeId: state.kickType,
        ballId: state.ballId,
        windX: state.windX,
        isOnFire: fire,
        characterId: activeChar,
        trickId: null,
      });

      const pts = [];
      _previewPos.set(state.kickSpotX, ballR, state.kickSpotZ);
      _previewVel.copy(launch.vel);
      _previewSpin.copy(launch.spinVec || launch.spin);
      const stepDt = 0.03;
      let simT = 0;
      let simBounces = 0;
      for (let i = 0; i < 36; i++) {
        pts.push(_previewPos.clone());
        const res = stepBallPhysics(_previewPos, _previewVel, _previewSpin, stepDt, {
          ballSpec,
          kickType,
          trickId: null,
          flightTime: simT,
          approxTime: launch.approxTime,
          windX: state.windX,
          isOnFire: fire,
          bounceCount: simBounces,
          knuckle: 0,
        });
        simT += stepDt;
        if (res.hitGround) simBounces++;
        if (_previewPos.z <= 0) {
          pts.push(_previewPos.clone());
          break;
        }
      }
      previewGeo.setFromPoints(pts);
      previewLine.computeLineDistances();
    }

    _previewProj.set(state.aimX, state.aimY, 0).project(camera);
    if (_previewProj.z < 1) {
      elAimReticle.style.display = 'block';
      elAimReticle.classList.toggle('locked', state.aimLocked);
      elAimReticle.style.left = `${(_previewProj.x * 0.5 + 0.5) * window.innerWidth}px`;
      elAimReticle.style.top = `${(-_previewProj.y * 0.5 + 0.5) * window.innerHeight}px`;
    } else {
      elAimReticle.style.display = 'none';
    }
  }

  function setupKickSpotAndWall() {
    if (state.mode === 'freekick' && state.role === 'kicker') {
      state.kickSpotX = (Math.random() - 0.5) * 6.5;
      state.kickSpotZ = 14.5 + Math.random() * 4.5;
      state.hasWall = true;
    } else if (state.mode === 'cup' && state.cupStage === 2 && state.role === 'kicker') {
      // Cup Final includes a dramatic free-kick wall on round 3 & 5!
      state.hasWall = state.round === 3 || state.round === 5;
      state.kickSpotX = state.hasWall ? (state.round === 3 ? -2.4 : 2.4) : 0;
      state.kickSpotZ = state.hasWall ? 16.0 : PENALTY_Z;
    } else {
      state.kickSpotX = 0;
      state.kickSpotZ = PENALTY_Z;
      state.hasWall = false;
    }

    defenderWall.group.visible = state.hasWall;
    state.wallJump = 0;
    state.wallShouldJump = false;
    state.wallPanna = false;
    if (state.hasWall) {
      // Position wall ~6.2m in front of the ball along line to goal center
      state.wallX = state.kickSpotX * 0.45 + (state.kickSpotX >= 0 ? -0.45 : 0.45);
      state.wallZ = state.kickSpotZ - 6.2;
      defenderWall.group.position.set(state.wallX, 0, state.wallZ);
      defenderWall.group.lookAt(state.kickSpotX, 0, state.kickSpotZ);
    }
  }

  // Keyboard controls
  const keysDown = new Set();
  const keyDownTime = new Map();
  const keyProcessedInTick = new Set();
  const pendingTapSec = new Map();

  function clearKeyState() {
    keysDown.clear();
    keyDownTime.clear();
    keyProcessedInTick.clear();
    pendingTapSec.clear();
  }

  function resetPositionsForRound() {
    setupKickSpotAndWall();
    disposeMirage();

    const ballSpec = BALL_SPECS[state.ballId] || BALL_SPECS.classic;
    const ballR = ballSpec.radius ?? BALL_RADIUS;

    state.ballPos.set(state.kickSpotX, ballR, state.kickSpotZ);
    state.ballVel.set(0, 0, 0);
    state.ballSpin.set(0, 0, 0);
    ballMesh.position.copy(state.ballPos);
    ballMesh.rotation.set(0, 0, 0);

    for (const m of trailMeshes) m.visible = false;

    const kickerChar = state.role === 'kicker' ? getActiveKickerChar() : 'jackson';
    const footSide = CHARACTER_SPECS[kickerChar]?.footSide ?? 1;
    resetPlayerPose(kicker);
    kicker.root.position.set(state.kickSpotX - 1.3 * footSide, 0, state.kickSpotZ + 2.8);
    kicker.root.lookAt(state.kickSpotX, 0, 0);

    resetPlayerPose(keeper);
    keeper.root.position.set(0, 0, 0.25);
    keeper.root.rotation.set(0, 0, 0);

    syncHeroOutfits();
    keeper.setStamina(state.keeperStamina, state.keeperStamina <= 25);

    state.shotResolved = false;
    state.keeperFumbled = false;
    state.keeperCaughtBall = false;
    state.hitWoodworkThisShot = false;
    state.wentUnderWall = false;
    state.wallPanna = false;
    state.isTopBinsGoal = false;
    state.aimLocked = false;
    state.keeperDiveCustom = null;
    state.keeperTimingBoost = 1.0;
    state.keeperDivedAt = -1;
    state.keeperTauntTimer = 0;
    state.keeperTauntedThisRound = false;
    elDiveReticle.style.display = 'none';

    state.flightTime = 0;
    state.approxTime = 0.45;
    state.trickFreq = 0;
    state.trickAmp = 0;
    state.bounceCount = 0;
    state.magnetTarget = null;
    state.activeTrickId = null;
    state.lastTrickId = null;
    state.shotIsOnFire = false;
    state.pinballHits = 0;
    state.spinWiggleBuffer = [];
    state.lastStrikeTapTime = 0;
    state.doubleTapUpShoot = false;
    state.lastDownTapTime = 0;
    state.doubleTapDown = false;
    state.runupStutter = false;
    state.runupDuration = 0.78;
    state.aiDiveDelay = 0;

    state.slowMoTimer = 0;
    state.power = 0;
    state.powerDir = 1;
    state.charging = false;
    pendingTapSec.clear();
    keyDownTime.clear();
    keyProcessedInTick.clear();
    elPowerFill.style.width = '0%';
    elPowerVal.textContent = 'CLICK GOAL TO AIM';
    elPowerVal.style.color = '#fde047';
    elSlowMo.classList.remove('active');

    // Dynamic Stadium Wind (active in Free-Kick, Cup, World/Legend)
    const useWind = state.mode === 'freekick' || state.mode === 'cup' || state.diff === 'world' || state.diff === 'legend';
    state.windX = useWind ? Number(((Math.random() * 2 - 1) * 1.9).toFixed(2)) : 0;
    if (Math.abs(state.windX) < 0.25) {
      state.windX = 0;
      elWindPill.textContent = '🌬️ WIND: CALM';
    } else {
      const mph = Math.round(Math.abs(state.windX) * 5.5);
      elWindPill.textContent = `🌬️ WIND: ${mph} MPH ${state.windX > 0 ? '→' : '←'}`;
    }
    stadium.setWind(state.windX);

    if (state.mode === 'targets' || state.mode === 'freekick') {
      spawnTargetRings();
    } else {
      clearTargetRings();
    }
  }

  function startRound() {
    if (state.mode === 'striker' || state.mode === 'targets' || state.mode === 'freekick') {
      state.role = 'kicker';
    } else if (state.mode === 'keeper') {
      state.role = 'keeper';
    } else {
      state.role = state.round % 2 === 1 ? 'kicker' : 'keeper';
    }

    resetPositionsForRound();
    elBtnReplay.hidden = true;
    elBtnNextRound.hidden = true;
    updateHud();
    soccerSfx.whistle();

    const activeKicker = getActiveKickerChar();
    const activeKeeper = getActiveKeeperChar();
    if (state.role === 'kicker' && activeKicker === 'messi') {
      stadium.flashJumbotron('🐐 LIONEL MESSI #10', 'LA PULGA ON THE BALL!', '#74acdf');
    } else if (state.role === 'keeper' && activeKeeper === 'dibu') {
      stadium.flashJumbotron('🧤 DIBU: MIRA QUE TE COMO!', 'DIBU MARTÍNEZ #23 IN GOAL', '#facc15');
    } else {
      stadium.flashJumbotron('🐐 BEND IT LIKE JACKSON', 'WORLD FINALS • TOP BINS', '#fde047');
    }

    if (state.role === 'kicker') {
      state.phase = 'aim';
      elKickerDock.hidden = false;
      elKeeperDock.hidden = true;
      showCallout(
        state.hasWall ? 'BEND AROUND THE WALL!' : 'YOUR KICK!',
        'Click goal to lock aim • Hold/Tap Space to shoot',
        '#38bdf8',
        1500
      );
    } else {
      state.phase = 'keeper_prep';
      state.prepTimer = 0;
      state.runupTimer = 0;
      elKickerDock.hidden = true;
      elKeeperDock.hidden = false;
      state.keeperDive = 'center';
      document.querySelectorAll('#dive-grid .dive-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.dive === 'center');
      });
      prepareAiShot();
      if (activeKeeper === 'dibu') {
        soccerSfx.keeperTaunt();
        elKeeperTell.textContent = '🧤 DIBU MIND GAMES ACTIVE — MIRA QUE TE COMO!';
        showCallout('🧤 DIBU #23 — MIRA QUE TE COMO!', 'Catch/Punch/Stretch (1/2/3) • Taunt (C) • Click goal!', '#facc15', 1600);
      } else {
        showCallout('GUARD THE NET!', 'Pick Catch/Punch/Fingertip (1/2/3) & click goal to dive!', '#4ade80', 1500);
      }
    }
  }

  function beginKeeperRunup() {
    if (state.phase !== 'keeper_prep' || state.role !== 'keeper') return;
    elKeeperTell.textContent = '👀 WATCH STRIKER... CLICK GOAL TO DIVE!';
    state.phase = 'runup';
    state.runupTimer = 0;
    state.kickerTellShown = false;
  }

  function prepareAiShot() {
    const diff = DIFFICULTIES[state.diff] || DIFFICULTIES.pro;
    const cupMult = state.mode === 'cup'
      ? THREE.MathUtils.clamp(diff.aiShotSpeed * CUP_BRACKET[state.cupStage].speedMult, 0.55, 1.15)
      : diff.aiShotSpeed;
    const kickKeys = ['curl', 'power', 'knuckle', 'panenka', 'trivela'];
    const kickType = kickKeys[Math.floor(Math.random() * kickKeys.length)];
    const targetX = (Math.random() - 0.5) * (GOAL_HALF_W * 1.72);
    const targetY = 0.4 + Math.random() * (GOAL_HEIGHT - 0.65);
    const spin = (Math.random() * 2 - 1) * 0.85;
    const power01 = Math.min(0.96, (0.62 + Math.random() * 0.34) * cupMult);

    const celebIds = Object.keys(CELEBRATIONS);
    state.aiCelebrationId = celebIds[Math.floor(Math.random() * celebIds.length)];

    state.aiShotPlan = {
      kickType,
      targetX,
      targetY,
      spin,
      power01,
      leanDir: targetX < -0.8 ? -1 : targetX > 0.8 ? 1 : 0,
      tellText: targetX < -0.8 ? '👀 STRIKER OPENING HIPS LEFT — DIVE!' :
                targetX > 0.8 ? '👀 STRIKER LEANING RIGHT — DIVE!' :
                kickType === 'panenka' ? '👀 SHORT RUN-UP... CHIP?!' : '👀 POWER WIND-UP CENTER!',
    };
    elKeeperTell.textContent = 'PICK HANDS (1/2/3) — CLICK GOAL TO DIVE!';
  }

  function triggerKeeperTaunt() {
    if (state.role !== 'keeper' || (state.phase !== 'keeper_prep' && state.phase !== 'runup')) return;
    state.keeperTauntTimer = 0.9;
    state.keeperTauntedThisRound = true;
    soccerSfx.keeperTaunt();
    const isDibu = getActiveKeeperChar() === 'dibu';
    elKeeperTell.textContent = isDibu
      ? '😤 "MIRA QUE TE COMO!" — MIND GAMES!'
      : '😤 KEEPER TAUNTING STRIKER!';
    showCallout(
      isDibu ? '😤 MIRA QUE TE COMO!' : '😤 KEEPER MIND GAMES!',
      'Striker rattled — extra scatter!',
      '#facc15',
      1100
    );
  }

  function triggerKeeperTimingBoost() {
    if (state.role !== 'keeper') return;
    if ((state.phase === 'runup' && state.runupTimer >= 0.35) || (state.phase === 'flight' && state.flightTime <= 0.25)) {
      if (state.keeperTimingBoost <= 1.0) {
        state.keeperTimingBoost = 1.18;
        state.perfectReads++;
        elKeeperTell.textContent = '⚡ PERFECT TIMING (+18% REACH)!';
      }
    }
  }

  function recordSpinWiggle(dir) {
    const now = performance.now();
    state.spinWiggleBuffer = state.spinWiggleBuffer.filter((item) => now - item.t <= 6000);
    const last = state.spinWiggleBuffer[state.spinWiggleBuffer.length - 1];
    if (!last || last.dir !== dir) {
      state.spinWiggleBuffer.push({ dir, t: now });
    }
  }

  function persistDiscoveredTrick(trickId) {
    if (!trickId || !Object.hasOwn(TRICK_SHOTS, trickId)) return;
    career = applyCareerEvent(career, { type: 'trick_discovered', trickId });
    saveCareer();
    refreshLockerUnlocks();
  }

  function executeShot({ targetX, targetY, power01, spinAmount, kickTypeId }) {
    const now = performance.now();
    const validWiggles = state.spinWiggleBuffer.filter((item) => now - item.t <= 6000);
    const spinWiggleCount = Math.max(0, validWiggles.length - 1);
    const shotFire = state.role === 'kicker' ? isOnFire() : false;
    const activeKicker = state.role === 'kicker' ? getActiveKickerChar() : 'jackson';

    const trickId = state.role === 'kicker'
      ? evaluateSecretShot({
          role: 'kicker',
          kickTypeId,
          spin: spinAmount,
          power01,
          aimX: targetX,
          aimY: targetY,
          combo: state.kickerStreak,
          isOnFire: shotFire,
          spinWiggleCount,
          doubleTapUpShoot: state.doubleTapUpShoot,
          doubleTapDown: state.doubleTapDown,
          runupStutter: state.runupStutter,
          mode: state.mode,
          hitTargetOrWoodwork: false,
        })
      : null;

    const trickSpec = trickId ? TRICK_SHOTS[trickId] : null;
    let scatter = 0;
    if (power01 > 0.92 && !trickSpec?.suppressScatter) {
      scatter = (power01 - 0.92) * 8.5;
      if (state.role === 'kicker') {
        const kSpec = CHARACTER_SPECS[activeKicker] || CHARACTER_SPECS.jackson;
        scatter *= (1 - (kSpec.powerAccuracyBoost || 0));
      }
    }
    if (state.role === 'keeper') {
      if (getActiveKeeperChar() === 'dibu') {
        scatter += CHARACTER_SPECS.dibu.mindGameScatter || 0.35;
      }
      if (state.keeperTauntedThisRound) {
        scatter += 0.25;
      }
    }

    let finalX = targetX + (Math.random() - 0.5) * scatter;
    let finalY = targetY + (Math.random() - 0.5) * scatter * 0.6;
    if (state.role === 'keeper') {
      finalX = THREE.MathUtils.clamp(finalX, -GOAL_HALF_W - 0.65, GOAL_HALF_W + 0.65);
      finalY = THREE.MathUtils.clamp(finalY, 0.35, GOAL_HEIGHT + 0.35);
    }

    const ballSpec = BALL_SPECS[state.ballId] || BALL_SPECS.classic;
    const ballR = ballSpec.radius ?? BALL_RADIUS;
    state.ballPos.set(state.kickSpotX, Math.max(ballR, state.ballPos.y), state.kickSpotZ);

    const launch = computeShotLaunch({
      kickSpotX: state.kickSpotX,
      kickSpotZ: state.kickSpotZ,
      targetX: finalX,
      targetY: finalY,
      power01,
      spin: spinAmount,
      kickTypeId,
      ballId: state.ballId,
      windX: state.windX,
      isOnFire: shotFire,
      characterId: activeKicker,
      trickId,
    });

    state.ballVel.copy(launch.vel);
    state.ballSpin.copy(launch.spinVec || launch.spin);
    state.knuckle = launch.knuckle;
    state.gravity = launch.gravity;
    state.approxTime = launch.approxTime || 0.45;
    state.trickFreq = launch.trickFreq || 0;
    state.trickAmp = launch.trickAmp || 0;
    state.magnetTarget = launch.magnetTarget || null;
    state.bounceCount = 0;
    state.activeShotKickType = kickTypeId;
    state.shotIsOnFire = shotFire;
    state.activeTrickId = launch.trickId || null;
    state.lastTrickId = launch.trickId || null;
    state.wallShouldJump =
      state.hasWall &&
      (state.activeTrickId === 'frog_hop' ||
        kickTypeId === 'panenka' ||
        finalY >= 0.85);

    state.topSpeedMph = Math.max(state.topSpeedMph, launch.speedMph);
    if (launch.speedMph > career.topSpeed) {
      career = applyCareerEvent(career, { type: 'speed', speedMph: launch.speedMph });
      saveCareer();
    }
    const curveDeg = Math.round(Math.abs(launch.signedCurl) * 1.6);
    state.maxCurveDeg = Math.max(state.maxCurveDeg, curveDeg);

    if (state.role === 'kicker') {
      const diffSpec = DIFFICULTIES[state.diff] || DIFFICULTIES.pro;
      const baseSkill = state.mode === 'cup'
        ? THREE.MathUtils.clamp(diffSpec.aiSaveSkill * CUP_BRACKET[state.cupStage].skillMult, 0.15, 0.92)
        : diffSpec.aiSaveSkill;
      const trickMult = state.activeTrickId === 'ghost_mirage'
        ? 0.55
        : (state.activeTrickId && state.activeTrickId !== 'frog_hop' ? 0.72 : 1.0);
      const saveSkill = THREE.MathUtils.clamp(baseSkill * trickMult, 0.12, 0.92);

      if (state.activeTrickId === 'paradinha' || state.runupStutter) {
        state.aiDiveDelay = Math.max(state.aiDiveDelay, 0.72);
      } else {
        state.aiDiveDelay =
          state.diff === 'rookie' ? 0.16 :
          state.diff === 'pro' ? 0.10 :
          state.diff === 'world' ? 0.05 : 0;
      }

      const keys = Object.keys(DIVE_TARGETS);
      let bestKey = 'center';
      let bestDist = Infinity;
      for (const k of keys) {
        const dt = DIVE_TARGETS[k];
        const d = Math.hypot(dt.x - finalX, dt.y - finalY);
        if (d < bestDist) {
          bestDist = d;
          bestKey = k;
        }
      }
      const readsCorrect = Math.random() < saveSkill;
      if (readsCorrect) {
        state.aiDiveKey = bestKey;
      } else {
        const sideOf = (k) => (k.includes('left') ? -1 : k.includes('right') ? 1 : 0);
        const bestSide = sideOf(bestKey);
        const wrongKeys = keys.filter((k) => sideOf(k) !== bestSide);
        state.aiDiveKey = wrongKeys[Math.floor(Math.random() * wrongKeys.length)];
      }
      const kCelebs = Object.keys(KEEPER_CELEBRATIONS);
      state.aiKeeperCelebId = kCelebs[Math.floor(Math.random() * kCelebs.length)];
    }

    replayFrames.length = 0;
    state.flightTime = 0;
    state.phase = 'flight';
    goalAimRing.visible = false;
    if (state.role === 'keeper') {
      // Bullet-time reaction window so kids can read & dive!
      state.slowMoTimer = state.diff === 'rookie' ? 0.75 : state.diff === 'pro' ? 0.55 : 0.3;
    }

    if (ballSpec.isFunny) {
      soccerSfx.funnyBallImpact(state.ballId, 'kick');
    } else {
      soccerSfx.kick(power01, kickTypeId);
    }
    spawnBallImpactVfx(new THREE.Vector3(state.kickSpotX, 0.15, state.kickSpotZ), state.ballId, 'kick');
    spawnBurst(new THREE.Vector3(state.kickSpotX, 0.15, state.kickSpotZ), 0x4ade80, 14, 5.5);

    if (state.activeTrickId) {
      const tSpec = TRICK_SHOTS[state.activeTrickId];
      persistDiscoveredTrick(state.activeTrickId);
      soccerSfx.trickLaunch(state.activeTrickId);
      stadium.setCrowdExcitement(1.25);
      showCallout(tSpec.callout, tSpec.name, '#fde047', 1700);
      if (state.activeTrickId === 'ghost_mirage') {
        disposeMirage();
        mirageGroup = createMirageBalls(state.ballId, 2);
        mirageGroup.update(state.ballPos, 0, 0.016);
        scene.add(mirageGroup);
        spawnClashRingAt(state.ballPos, 'mirage');
      } else if (state.activeTrickId === 'meteor_dip' || shotFire) {
        spawnClashRingAt(state.ballPos, 'fire');
      } else if (state.activeTrickId === 'magneto_bins') {
        spawnClashRingAt(state.ballPos, 'gold');
      }
    } else if (shotFire) {
      spawnClashRingAt(state.ballPos, 'fire');
    }

    if (kickTypeId === 'power' || power01 > 0.85) state.camShake = Math.max(state.camShake, 0.22);
  }

  function startKickerRunup() {
    if (state.phase !== 'aim' || state.role !== 'kicker') return;
    state.charging = false;
    state.phase = 'runup';
    state.runupTimer = 0;
    elAimReticle.style.display = 'none';
    previewLine.visible = false;
  }

  function recordReplayFrame() {
    if (replayFrames.length > 260) return;
    replayFrames.push({
      ballPos: state.ballPos.clone(),
      ballQuat: ballMesh.quaternion.clone(),
      keeperPos: keeper.root.position.clone(),
      keeperRot: keeper.root.rotation.clone(),
      kickerPos: kicker.root.position.clone(),
      kickerRot: kicker.root.rotation.clone(),
      wallY: defenderWall.group.position.y,
    });
  }

  function awardReward(points, coins, isGoalOrSave) {
    state.score += points;
    const mult = (DIFFICULTIES[state.diff] || DIFFICULTIES.pro).dbMult * (isOnFire() || state.combo >= 2 ? 1.5 : 1.0);
    const db = Math.max(1, Math.round(coins * mult));
    state.coinsEarned += db;
    addCoins(session.username, db);
    updateChallengeProgress(session.username, 'coins', db);
    if (isGoalOrSave) {
      state.combo++;
      state.bestStreak = Math.max(state.bestStreak, state.combo);
    } else {
      state.combo = 0;
    }
    updateHud();
  }

  function handleMidFlightMagneto(hitPos) {
    if (state.role !== 'kicker' || state.shotResolved || !state.shotIsOnFire || state.activeTrickId) {
      return;
    }
    const magId = evaluateSecretShot({ role: 'kicker', isOnFire: true, hitTargetOrWoodwork: true });
    if (magId !== 'magneto_bins') return;
    state.activeTrickId = magId;
    state.lastTrickId = magId;
    state.magnetTarget = {
      x: state.ballPos.x >= 0 ? 2.75 : -2.75,
      y: 1.92,
      z: -0.35,
    };
    persistDiscoveredTrick(magId);
    soccerSfx.trickLaunch(magId);
    spawnClashRingAt(hitPos || state.ballPos, 'gold');
    showCallout(TRICK_SHOTS.magneto_bins.callout, 'ON-FIRE MAGNETIC RICOCHET!', '#fde047', 1700);
  }

  function resolveShot(outcome, detail = '') {
    if (state.shotResolved) return;
    state.shotResolved = true;
    state.lastOutcome = outcome;
    state.phase = 'resolve';
    state.resolveTimer = 0;
    elBtnReplay.hidden = false;
    elBtnNextRound.hidden = false;

    if (mirageGroup) {
      for (const decoy of mirageGroup.decoys || []) {
        spawnBurst(decoy.position, 0xe879f9, 8, 4.5);
      }
      disposeMirage();
    }

    const prevKickerChar = getActiveKickerChar();
    const prevKeeperChar = getActiveKeeperChar();
    let unlocks = null;

    const isTopBins = outcome === 'goal' && state.ballPos.y > 1.72 && Math.abs(state.ballPos.x) > 2.3;
    state.isTopBinsGoal = isTopBins;
    const ballSpec = BALL_SPECS[state.ballId] || BALL_SPECS.classic;

    if (outcome === 'goal') {
      if (ballSpec.isFunny) soccerSfx.funnyBallImpact(state.ballId, 'goal');
      else soccerSfx.netSwish();
      soccerSfx.crowdRoar('goal');
      stadium.setCrowdExcitement(1.25);
      spawnBallImpactVfx(state.ballPos, state.ballId, 'goal');
      if (isTopBins) firePyroCannons();

      if (state.role === 'kicker') {
        state.youGoals++;
        state.kickerStreak++;
        state.bestStreak = Math.max(state.bestStreak, state.kickerStreak);
        const prevCareer = career;
        career = applyCareerEvent(career, {
          type: 'goal',
          speedMph: state.topSpeedMph,
          trickId: state.lastTrickId || undefined,
        });
        saveCareer();
        unlocks = diffCareerUnlocks(prevCareer, career);

        state.roundDots.push('goal');
        if (isTopBins) state.topBinsCount++;
        let pts = (isTopBins ? 450 : 250) + state.kickerStreak * 60;
        let bonusTag = '';
        if (state.lastTrickId && TRICK_SHOTS[state.lastTrickId]) {
          const tb = TRICK_SHOTS[state.lastTrickId].scoreBonus;
          pts += tb;
          bonusTag += ` • ${TRICK_SHOTS[state.lastTrickId].icon} +${tb}`;
        }
        if (state.hitWoodworkThisShot) {
          pts *= 2;
          bonusTag += ' • 💥 BAR-DOWN 2X!';
        }
        if (state.wentUnderWall) {
          pts += 350;
          bonusTag += ' • 🧠 UNDER WALL +350!';
        }
        if (state.wallPanna) {
          pts += 350;
          bonusTag += ' • 👖 PANNA +350!';
        }
        awardReward(pts, isTopBins ? 16 : 10, true);

        const nextKickerChar = getActiveKickerChar();
        if (isTopBins || state.lastTrickId || state.kickerStreak >= 2) {
          stadium.triggerMascotRun(Math.random() < 0.5 ? 1 : -1);
        }

        if (prevKickerChar !== 'messi' && nextKickerChar === 'messi') {
          syncHeroOutfits();
          soccerSfx.starTransform('messi');
          stadium.flashJumbotron('🐐 LIONEL MESSI #10!', 'HOT STREAK ACTIVATED!', '#74acdf');
          spawnBurst(kicker.root.position.clone().add(new THREE.Vector3(0, 1, 0)), 0x74acdf, 24, 7);
          showCallout(
            '🐐 LA PULGA #10 — MESSI!',
            unlocks?.messi ? 'Permanently Unlocked + Hot Streak!' : '2+ Goal Streak! Left-Foot Curve & Laser Power!',
            '#74acdf',
            2400
          );
        } else if (unlocks?.messi) {
          soccerSfx.starTransform('messi');
          stadium.flashJumbotron('🐐 MESSI #10 UNLOCKED!', 'PERMANENT LOCKER HERO!', '#74acdf');
          showCallout('🐐 MESSI #10 UNLOCKED!', '10 Career Goals Reached — Select Anytime!', '#74acdf', 2400);
        } else {
          const heroName = nextKickerChar === 'messi' ? 'MESSI #10' : session.username.toUpperCase();
          stadium.flashJumbotron(isTopBins ? '🔥 TOP BINS!' : '⚽ GOOOAAAL!', `${state.topSpeedMph} MPH • ${heroName}`, '#4ade80');
          showCallout(
            state.hitWoodworkThisShot ? '💥 BAR-DOWN! PURE CLASS!' : isTopBins ? '🐐 MAGISTERIAL! TOP BINS!' : state.kickType === 'panenka' ? '🪶 CHEEKY PANENKA!' : '⚽ GOOOAAAL!',
            `${state.topSpeedMph} MPH • +${pts} pts${bonusTag}`,
            isTopBins || state.hitWoodworkThisShot ? '#fde047' : '#4ade80',
            2300
          );
        }
      } else {
        state.cpuGoals++;
        state.keeperStreak = 0;
        state.roundDots.push('miss');
        awardReward(0, 2, false);
        stadium.flashJumbotron('😬 GOAL CONCEDED', 'STRIKER FOUND THE CORNER', '#f43f5e');
        showCallout('😬 BEATEN!', detail || 'Striker found the corner', '#f43f5e', 1800);
      }
    } else if (outcome === 'save') {
      soccerSfx.crowdRoar('save');
      stadium.setCrowdExcitement(1.25);
      if (state.role === 'keeper') {
        firePyroCannons();
        state.youGoals++;
        state.keeperStreak++;
        state.bestStreak = Math.max(state.bestStreak, state.keeperStreak);
        const tech = KEEPER_TECHNIQUES[state.keeperTech];
        if (state.keeperTech === 'catch') state.cleanCatches++;
        const prevCareer = career;
        career = applyCareerEvent(career, { type: 'save' });
        saveCareer();
        unlocks = diffCareerUnlocks(prevCareer, career);

        const swatBonus = state.keeperTech === 'punch' ? (state.keeperTimingBoost > 1 ? 120 : 80) : 0;
        const pts = 300 + tech.scoreBonus + swatBonus + state.keeperStreak * 80;
        state.roundDots.push('save');
        awardReward(pts, 16, true);

        const nextKeeperChar = getActiveKeeperChar();
        if (prevKeeperChar !== 'dibu' && nextKeeperChar === 'dibu') {
          syncHeroOutfits();
          soccerSfx.starTransform('dibu');
          stadium.flashJumbotron('🧤 DIBU MARTÍNEZ #23!', 'GOLDEN GLOVE UNLEASHED!', '#4ade80');
          spawnBurst(keeper.root.position.clone().add(new THREE.Vector3(0, 1, 0)), 0xfacc15, 24, 7);
          showCallout(
            '🧤 DIBU MARTÍNEZ #23!',
            unlocks?.dibu ? 'Permanently Unlocked + Hot Streak!' : '2+ Save Streak! Mind Games & +12% Reach!',
            '#4ade80',
            2400
          );
        } else if (unlocks?.dibu) {
          soccerSfx.starTransform('dibu');
          stadium.flashJumbotron('🧤 DIBU #23 UNLOCKED!', 'PERMANENT LOCKER HERO!', '#4ade80');
          showCallout('🧤 DIBU #23 UNLOCKED!', '8 Career Saves Reached — Select Anytime!', '#4ade80', 2400);
        } else {
          stadium.flashJumbotron('🧤 BRICK WALL!', nextKeeperChar === 'dibu' ? 'DIBU #23 DENIES IT!' : 'WORLD CLASS SAVE!', '#38bdf8');
          const saveHeadline =
            state.keeperTech === 'punch' ? '👊 SWAT-BACK PARRY!' :
            state.keeperStreak >= 2 ? '🔥 UNBEATABLE! BRICK WALL!' :
            state.keeperTimingBoost > 1 ? '⚡ SPIDER-MAN SAVE!' :
            `🧤 ${tech.name.toUpperCase()} SAVE!`;
          showCallout(saveHeadline, `+${pts} pts • Denied!`, '#38bdf8', 2100);
        }
      } else {
        state.cpuGoals++;
        state.kickerStreak = 0;
        state.roundDots.push('miss');
        awardReward(25, 2, false);
        stadium.flashJumbotron('🧤 SAVED!', 'KEEPER GOT A HAND TO IT!', '#38bdf8');
        showCallout('🧤 SAVED BY KEEPER!', 'Add more bend or aim top corner!', '#f43f5e', 1800);
      }
    } else {
      soccerSfx.crowdRoar('miss');
      if (state.role === 'kicker') {
        state.cpuGoals++;
        state.kickerStreak = 0;
        state.roundDots.push('miss');
        awardReward(0, 1, false);
        showCallout('💨 WIDE / BLOCKED!', detail || 'Just off target', '#fb923c', 1700);
      } else {
        state.youGoals++;
        state.roundDots.push('save');
        awardReward(150, 8, true);
        showCallout('😮 OFF TARGET!', 'Keeper intimidated the striker!', '#4ade80', 1700);
      }
    }

    if (career.unlockedMessi) unlockBadge(session.username, 'bendit_messi');
    if (career.unlockedDibu) unlockBadge(session.username, 'bendit_dibu');
    refreshLockerUnlocks();
    updateHud();
  }

  function advanceMatch() {
    if (advancingRound || state.phase !== 'resolve') return;
    advancingRound = true;
    try {
      if (state.mode === 'targets' || state.mode === 'freekick') {
        const limit = state.mode === 'targets' ? 8 : 5;
        if (state.round >= limit) {
          finishMatch();
          return;
        }
        state.round++;
        startRound();
        return;
      }

      if (state.round >= state.maxRounds) {
        if (state.mode === 'duel' || state.mode === 'cup') {
          if (state.round % 2 === 0 && state.youGoals !== state.cpuGoals) {
            finishMatch();
            return;
          }
          if (state.round >= 10) {
            finishMatch();
            return;
          }
        } else {
          // Striker / Keeper Sudden Death if tied, max 8 rounds
          if (state.youGoals !== state.cpuGoals || state.round >= 8) {
            finishMatch();
            return;
          }
        }
      }

      state.round++;
      startRound();
    } finally {
      advancingRound = false;
    }
  }

  function finishMatch() {
    state.phase = 'gameover';
    elBtnReplay.hidden = true;
    elBtnNextRound.hidden = true;
    elKickerDock.hidden = true;
    elKeeperDock.hidden = true;
    elAimReticle.style.display = 'none';
    disposeMirage();

    const won = state.mode === 'targets' ? state.score >= 1200 : state.youGoals > state.cpuGoals;
    const isCupAdvance = state.mode === 'cup' && won && state.cupStage < 2;
    const isCupChamp = state.mode === 'cup' && won && state.cupStage === 2;

    if (isCupChamp) {
      career = applyCareerEvent(career, { type: 'cup_win' });
      saveCareer();
      unlockBadge(session.username, 'bendit_cup');
      if (career.unlockedMessi) unlockBadge(session.username, 'bendit_messi');
      if (career.unlockedDibu) unlockBadge(session.username, 'bendit_dibu');
      stadium.triggerMascotRun(1);
      firePyroCannons();
      awardReward(600, 35, true);
      refreshLockerUnlocks();
    }

    const grade =
      state.score >= 2200 ? 'S+' :
      state.score >= 1500 ? 'S' :
      state.score >= 1000 ? 'A' :
      state.score >= 550 ? 'B' : 'C';

    $('go-grade').textContent = isCupChamp ? '🏆 JACKSON CUP CHAMPION!' : `GRADE: ${grade}`;
    $('go-title').textContent = isCupAdvance ? `✅ ${CUP_BRACKET[state.cupStage].stage} WON!` : won ? '🏆 CHAMPIONS VICTORY!' : '⚽ FULL TIME!';
    $('go-subtitle').textContent =
      state.mode === 'targets'
        ? `Skill Targets Complete! Final Score: ${state.score.toLocaleString()} pts`
        : isCupAdvance
        ? `Advancing to ${CUP_BRACKET[state.cupStage + 1].stage} vs ${CUP_BRACKET[state.cupStage + 1].opponent}!`
        : `Final Shootout: YOU ${state.youGoals} - ${state.cpuGoals} CPU`;

    $('btn-rematch').textContent = isCupAdvance ? `▶ Play ${CUP_BRACKET[state.cupStage + 1].stage}` : '⚽ Play Again';
    $('btn-rematch').dataset.advanceCup = isCupAdvance ? '1' : '0';

    $('go-stats').innerHTML = `
      <div class="stat-box"><div class="stat-val">${state.score.toLocaleString()}</div><div class="stat-lbl">Match Score</div></div>
      <div class="stat-box"><div class="stat-val" style="color:#fde047;">+${state.coinsEarned} DB</div><div class="stat-lbl">DashBitz Earned</div></div>
      <div class="stat-box"><div class="stat-val" style="color:#f472b6;">${state.topSpeedMph} MPH</div><div class="stat-lbl">Top Shot Speed</div></div>
      <div class="stat-box"><div class="stat-val">${state.topBinsCount}</div><div class="stat-lbl">Top-Bins Goals</div></div>
      <div class="stat-box"><div class="stat-val">${state.cleanCatches}</div><div class="stat-lbl">Clean Catches</div></div>
      <div class="stat-box"><div class="stat-val">${state.bestStreak}x</div><div class="stat-lbl">Best Streak</div></div>
      <div class="stat-box"><div class="stat-val" style="color:#c084fc;">${career.discoveredTricks.length}/${Object.keys(TRICK_SHOTS).length}</div><div class="stat-lbl">Secret Tricks</div></div>
    `;

    awardXp(session.username, Math.min(50, Math.max(12, Math.floor(state.score / 50))));
    completeStarterStep(session.username, 'play_game');
    checkAutoBadges(session.username, { firstWin: won });
    submitLeaderboardScore('bendit', state.score, null, session).catch(() => {});

    elGameOverOverlay.hidden = false;
  }

  function startNewMatch(keepCupProgress = false) {
    if (!keepCupProgress) {
      state.cupStage = 0;
      state.score = 0;
      state.coinsEarned = 0;
      state.topSpeedMph = 0;
      state.maxCurveDeg = 0;
      state.topBinsCount = 0;
      state.cleanCatches = 0;
      state.woodworkHits = 0;
      state.bestStreak = 0;
    }
    state.round = 1;
    state.maxRounds = state.mode === 'targets' ? 8 : (state.mode === 'duel' || state.mode === 'cup') ? 6 : 5;
    state.youGoals = 0;
    state.cpuGoals = 0;
    state.roundDots = [];
    state.combo = 0;
    state.kickerStreak = 0;
    state.keeperStreak = 0;
    state.keeperStamina = 100;
    state.lastOutcome = null;
    state.lastTrickId = null;
    elBtnReplay.hidden = true;
    clearTargetRings();
    clearClashRings();
    disposeMirage();

    if (stadium.themeKey !== state.stadiumTheme) {
      stadium.dispose();
      stadium = buildStadium(scene, state.stadiumTheme);
      applyCurrentRealism();
    } else {
      stadium.reset();
    }
    rebuildBallMesh();

    elBtnResumeLocker.hidden = true;
    elSetupOverlay.hidden = true;
    elGameOverOverlay.hidden = true;
    startRound();
  }

  // --- Input & UI Wiring ---
  function bindGroup(containerId, attr, onSelect) {
    const el = $(containerId);
    if (!el) return;
    el.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn || !btn.dataset[attr]) return;
      if (btn.classList.contains('locked')) {
        showCallout('🔒 LOCKED!', btn.querySelector('.pick-sub')?.textContent || 'Keep playing to unlock!', '#fb923c', 1400);
        return;
      }
      el.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      onSelect(btn.dataset[attr]);
    });
  }

  // Dedicated Hero Grid Handler (independent striker & keeper hero slots + Messi kit)
  const heroGrid = $('hero-select-grid');
  if (heroGrid) {
    heroGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      if (btn.dataset.hero) {
        const hero = btn.dataset.hero;
        if (btn.classList.contains('locked')) {
          showCallout('🔒 LOCKED!', btn.querySelector('.pick-sub')?.textContent || 'Keep playing to unlock!', '#fb923c', 1400);
          return;
        }
        if (hero === 'messi') {
          career = applyCareerEvent(career, { type: 'select_kicker', characterId: 'messi' });
        } else if (hero === 'dibu') {
          career = applyCareerEvent(career, { type: 'select_keeper', characterId: 'dibu' });
        } else if (hero === 'jackson') {
          career = applyCareerEvent(career, { type: 'select_kicker', characterId: 'jackson' });
          career = applyCareerEvent(career, { type: 'select_keeper', characterId: 'jackson' });
        }
        saveCareer();
        refreshLockerUnlocks();
        syncHeroOutfits();
        updateTrajectoryPreview();
        return;
      }
      const kit = btn.dataset.messiKit || btn.dataset.kit;
      if (kit) {
        career = applyCareerEvent(career, { type: 'select_messi_kit', kit });
        saveCareer();
        refreshLockerUnlocks();
        syncHeroOutfits();
      }
    });
  }

  // Setup tabs (Play / Gear & Arena)
  const setupTabs = $('setup-tabs');
  if (setupTabs) {
    setupTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('.tab-btn');
      if (!btn) return;
      setupTabs.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const tab = btn.dataset.tab;
      $('tab-play').hidden = tab !== 'play';
      $('tab-gear').hidden = tab !== 'gear';
    });
  }

  bindGroup('ball-select-grid', 'ball', (val) => {
    state.ballId = val;
    updateBallPreview(val);
    updateTrajectoryPreview();
  });
  bindGroup('glove-select-grid', 'glove', (val) => {
    state.gloveId = val;
    syncHeroOutfits();
  });
  bindGroup('celeb-select-grid', 'celeb', (val) => { state.celebrationId = val; });
  bindGroup('keeper-celeb-select-grid', 'keeperCeleb', (val) => { state.keeperCelebId = val; });
  bindGroup('mode-select-grid', 'mode', (val) => { state.mode = val; });
  bindGroup('diff-select-grid', 'diff', (val) => { state.diff = val; });
  bindGroup('stadium-select-grid', 'stadium', (val) => {
    state.stadiumTheme = val;
    stadium.dispose();
    stadium = buildStadium(scene, state.stadiumTheme);
    stadium.setWind(state.windX);
    applyCurrentRealism();
  });

  bindGroup('kick-type-group', 'kick', (val) => {
    state.kickType = val;
    updateTrajectoryPreview();
  });

  bindGroup('keeper-tech-group', 'tech', (val) => {
    state.keeperTech = val;
  });

  bindGroup('dive-grid', 'dive', (val) => {
    state.keeperDive = val;
    state.keeperDiveCustom = null;
    triggerKeeperTimingBoost();
  });

  const btnKeeperTaunt = $('btn-keeper-taunt');
  if (btnKeeperTaunt) {
    btnKeeperTaunt.addEventListener('click', triggerKeeperTaunt);
  }

  let prevSliderVal = Number(elSpinSlider.value) / 100;
  let lastSliderDir = 0;
  elSpinSlider.addEventListener('input', () => {
    const nextSpin = Number(elSpinSlider.value) / 100;
    const delta = nextSpin - prevSliderVal;
    if (Math.abs(delta) >= 0.08) {
      const dir = delta > 0 ? 1 : -1;
      if (dir !== lastSliderDir) {
        recordSpinWiggle(dir);
        lastSliderDir = dir;
      }
    }
    prevSliderVal = nextSpin;
    state.spin = nextSpin;
    const pct = Math.round(Math.abs(state.spin) * 100);
    const dir = state.spin < -0.04 ? 'L' : state.spin > 0.04 ? 'R' : '';
    elSpinVal.textContent = dir ? `${state.spin > 0 ? '+' : '-'}${pct}% ${dir}` : '0% STRAIGHT';
    updateTrajectoryPreview();
  });

  // Raycast helper for clicking directly on the goal plane (z = 0)
  const raycaster = new THREE.Raycaster();
  const goalPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const pointerNdc = new THREE.Vector2();
  const hitPt = new THREE.Vector3();

  function screenToGoal(clientX, clientY) {
    pointerNdc.x = (clientX / window.innerWidth) * 2 - 1;
    pointerNdc.y = -(clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    if (raycaster.ray.intersectPlane(goalPlane, hitPt)) {
      return {
        x: THREE.MathUtils.clamp(hitPt.x, -GOAL_HALF_W - 0.55, GOAL_HALF_W + 0.55),
        y: THREE.MathUtils.clamp(hitPt.y, 0.28, GOAL_HEIGHT + 0.45),
      };
    }
    return null;
  }

  let pointerDraggingAim = false;
  let swipeStart = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (state.phase === 'aim' && state.role === 'kicker') {
      // Lower half swipe-to-bend gesture, or upper half click-to-aim!
      if (e.clientY > window.innerHeight * 0.56) {
        swipeStart = { x: e.clientX, y: e.clientY, t: performance.now(), midX: e.clientX };
      } else {
        pointerDraggingAim = true;
        const pt = screenToGoal(e.clientX, e.clientY);
        if (pt) {
          state.aimX = pt.x;
          state.aimY = pt.y;
          state.aimLocked = true;
          elPowerVal.textContent = 'AIM LOCKED — SHOOT!';
          updateTrajectoryPreview();
        }
      }
    } else if ((state.phase === 'keeper_prep' || state.phase === 'runup' || state.phase === 'flight') && state.role === 'keeper') {
      const pt = screenToGoal(e.clientX, e.clientY);
      if (pt) {
        const dx = THREE.MathUtils.clamp(pt.x, -GOAL_HALF_W + 0.5, GOAL_HALF_W - 0.5);
        const dy = THREE.MathUtils.clamp(pt.y, 0.45, GOAL_HEIGHT - 0.25);
        state.keeperDiveCustom = {
          x: dx,
          y: dy,
          roll: dx < -0.5 ? 1.25 : dx > 0.5 ? -1.25 : 0,
        };
        elDiveReticle.style.display = 'block';
        elDiveReticle.style.left = `${e.clientX}px`;
        elDiveReticle.style.top = `${e.clientY}px`;
        triggerKeeperTimingBoost();
      }
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (swipeStart && state.phase === 'aim' && state.role === 'kicker') {
      swipeStart.midX = swipeStart.midX * 0.75 + e.clientX * 0.25;
      const dx = e.clientX - swipeStart.x;
      const dy = swipeStart.y - e.clientY;
      if (dy > 24) {
        state.aimX = THREE.MathUtils.clamp((dx / (window.innerWidth * 0.35)) * GOAL_HALF_W, -GOAL_HALF_W, GOAL_HALF_W);
        state.aimY = THREE.MathUtils.clamp(0.45 + (dy / (window.innerHeight * 0.45)) * 2.0, 0.35, GOAL_HEIGHT + 0.2);
        const bend = THREE.MathUtils.clamp((e.clientX - swipeStart.midX) / 45, -1, 1);
        state.spin = bend;
        elSpinSlider.value = String(Math.round(bend * 100));
        const pct = Math.round(Math.abs(state.spin) * 100);
        const dir = state.spin < -0.04 ? 'L' : state.spin > 0.04 ? 'R' : '';
        elSpinVal.textContent = dir ? `${state.spin > 0 ? '+' : '-'}${pct}% ${dir}` : '0% STRAIGHT';
        elPowerFill.style.width = `${Math.min(100, Math.round((dy / 190) * 100))}%`;
        updateTrajectoryPreview();
      }
    } else if (state.phase === 'aim' && state.role === 'kicker' && (!state.aimLocked || pointerDraggingAim)) {
      const pt = screenToGoal(e.clientX, e.clientY);
      if (pt) {
        state.aimX = pt.x;
        state.aimY = pt.y;
      }
    }
  });

  window.addEventListener('pointerup', (e) => {
    pointerDraggingAim = false;
    if (swipeStart && state.phase === 'aim' && state.role === 'kicker') {
      const dy = swipeStart.y - e.clientY;
      const dtMs = Math.max(80, performance.now() - swipeStart.t);
      if (dy > 45) {
        const speedRatio = THREE.MathUtils.clamp((dy / dtMs) * 1.15, 0.35, 0.94);
        state.power = speedRatio;
        swipeStart = null;
        startKickerRunup();
        return;
      }
      swipeStart = null;
    }
    if (state.charging && state.phase === 'aim' && state.role === 'kicker') {
      const heldMs = performance.now() - state.chargeStartTime;
      if (heldMs > 240 && (state.power >= 0.30 || heldMs > 450)) {
        startKickerRunup();
      } else {
        state.chargeMode = 'tap2';
      }
    }
  });

  function handleStrikePress() {
    if (state.phase !== 'aim' || state.role !== 'kicker') return;
    const now = performance.now();
    state.aimLocked = true;
    if (!state.charging) {
      state.charging = true;
      state.chargeMode = 'hold';
      state.chargeStartTime = now;
      state.lastStrikeTapTime = now;
      state.power = 0.25;
      state.powerDir = 1;
    } else {
      const upHeld =
        keysDown.has('ArrowUp') ||
        keysDown.has('KeyW') ||
        (now - state.lastUpReleaseTime < 150);
      if (upHeld && now - state.lastStrikeTapTime <= 550) {
        state.doubleTapUpShoot = true;
      }
      startKickerRunup();
    }
  }

  const btnStrike = $('btn-strike');
  btnStrike.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    handleStrikePress();
  });

  function applyKeyboardKeeperDive() {
    const hDir = (keysDown.has('ArrowRight') || keysDown.has('KeyD') ? 1 : 0) -
                 (keysDown.has('ArrowLeft') || keysDown.has('KeyA') ? 1 : 0);
    const vDir = (keysDown.has('ArrowUp') || keysDown.has('KeyW') ? 1 : 0) -
                 (keysDown.has('ArrowDown') || keysDown.has('KeyS') ? 1 : 0);
    let dive = 'center';
    if (hDir < 0) {
      dive = vDir > 0 ? 'top-left' : vDir < 0 ? 'low-left' : 'mid-left';
    } else if (hDir > 0) {
      dive = vDir > 0 ? 'top-right' : vDir < 0 ? 'low-right' : 'mid-right';
    }
    state.keeperDive = dive;
    state.keeperDiveCustom = null;
    document.querySelectorAll('#dive-grid .dive-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.dive === dive);
    });
    triggerKeeperTimingBoost();
  }

  window.addEventListener('keydown', (e) => {
    keysDown.add(e.code);
    if (!e.repeat && state.phase === 'aim' && state.role === 'kicker' && elSetupOverlay.hidden && elGameOverOverlay.hidden) {
      keyDownTime.set(e.code, performance.now());
    }

    if (e.code === 'Escape' && !elSetupOverlay.hidden && !elBtnResumeLocker.hidden) {
      elBtnResumeLocker.hidden = true;
      elSetupOverlay.hidden = true;
      return;
    }

    // Block gameplay hotkeys while setup or gameover modal is visible
    if (!elSetupOverlay.hidden || !elGameOverOverlay.hidden) return;

    if (e.code === 'KeyM') $('btn-mute').click();

    if (e.code === 'Enter' && state.phase === 'resolve') {
      if (e.repeat) return;
      e.preventDefault();
      advanceMatch();
      return;
    }

    if (e.code === 'KeyR' && !elBtnReplay.hidden && state.phase === 'resolve') {
      if (e.repeat) return;
      triggerReplay();
      return;
    }

    // Paradinha stutter only during runup on Panenka (never during aim!)
    if (
      state.phase === 'runup' &&
      state.role === 'kicker' &&
      state.kickType === 'panenka' &&
      !state.runupStutter &&
      !e.repeat &&
      (e.code === 'KeyQ' || e.code === 'KeyE' || e.code === 'Space')
    ) {
      e.preventDefault();
      state.runupStutter = true;
      state.runupDuration = 1.15;
      state.aiDiveDelay = 0.72;
      showCallout('🧀 PARADINHA!', 'Keeper frozen by the stutter!', '#fde047', 1200);
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      if (e.repeat) return;
      if (state.phase === 'keeper_prep' && state.role === 'keeper') {
        beginKeeperRunup();
      } else if (state.phase === 'aim' && state.role === 'kicker') {
        handleStrikePress();
      }
      return;
    }

    if (state.role === 'kicker' && state.phase === 'aim' && !e.repeat) {
      if (e.code === 'KeyQ') recordSpinWiggle(-1);
      if (e.code === 'KeyE') recordSpinWiggle(1);
      if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        const now = performance.now();
        if (now - state.lastDownTapTime <= 450) {
          state.doubleTapDown = true;
        }
        state.lastDownTapTime = now;
      }

      const kickKeys = ['curl', 'power', 'knuckle', 'panenka', 'trivela'];
      const idx = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(e.code);
      if (idx !== -1) {
        state.kickType = kickKeys[idx];
        document.querySelectorAll('#kick-type-group .kick-pill').forEach((b) => {
          b.classList.toggle('active', b.dataset.kick === state.kickType);
        });
        updateTrajectoryPreview();
      }
    }

    if (state.role === 'keeper' && (state.phase === 'keeper_prep' || state.phase === 'runup' || state.phase === 'flight')) {
      if (e.code === 'KeyC' && !e.repeat) {
        triggerKeeperTaunt();
      }
      if (state.phase !== 'flight') {
        const techKeys = ['catch', 'punch', 'fingertip'];
        const idx = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
        if (idx !== -1) {
          state.keeperTech = techKeys[idx];
          document.querySelectorAll('#keeper-tech-group .tech-pill').forEach((b) => {
            b.classList.toggle('active', b.dataset.tech === state.keeperTech);
          });
        }
      }
      if (
        e.code === 'ArrowLeft' || e.code === 'KeyA' ||
        e.code === 'ArrowRight' || e.code === 'KeyD' ||
        e.code === 'ArrowUp' || e.code === 'KeyW' ||
        e.code === 'ArrowDown' || e.code === 'KeyS'
      ) {
        applyKeyboardKeeperDive();
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    keysDown.delete(e.code);
    if (keyDownTime.has(e.code)) {
      if (!keyProcessedInTick.has(e.code) && state.phase === 'aim' && state.role === 'kicker') {
        const dur = Math.min(0.25, Math.max(0.016, (performance.now() - keyDownTime.get(e.code)) / 1000));
        pendingTapSec.set(e.code, Math.min(0.35, (pendingTapSec.get(e.code) || 0) + dur));
      }
      keyDownTime.delete(e.code);
      keyProcessedInTick.delete(e.code);
    }
    if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      state.lastUpReleaseTime = performance.now();
    }
    if (e.code === 'Space' && state.charging && state.phase === 'aim' && state.role === 'kicker') {
      e.preventDefault();
      const heldMs = performance.now() - state.chargeStartTime;
      if (heldMs > 240 && (state.power >= 0.30 || heldMs > 450)) {
        startKickerRunup();
      } else {
        state.chargeMode = 'tap2';
      }
    }
  });

  // Pause/Resume on blur & visibilitychange (T2-F7-01)
  window.addEventListener('blur', () => {
    windowFocused = false;
    clearKeyState();
    state.charging = false;
    swipeStart = null;
  });
  window.addEventListener('focus', () => {
    windowFocused = true;
    lastTime = performance.now();
  });
  document.addEventListener('visibilitychange', () => {
    docHidden = Boolean(document.hidden);
    if (docHidden) {
      clearKeyState();
      state.charging = false;
      swipeStart = null;
    } else {
      lastTime = performance.now();
    }
  });

  // WebGL context loss / restore (T2-F7-04)
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    webglContextLost = true;
    clearKeyState();
    state.charging = false;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    webglContextLost = false;
    lastTime = performance.now();
    renderer.setSize(window.innerWidth, window.innerHeight);
    applyCurrentRealism();
  });

  function triggerReplay() {
    if (replayFrames.length < 4) return;
    state.phase = 'replay';
    replayIdx = 0;
    elSlowMo.classList.add('active');
  }

  $('btn-kickoff').addEventListener('click', () => startNewMatch(false));
  $('btn-rematch').addEventListener('click', () => {
    if ($('btn-rematch').dataset.advanceCup === '1') {
      state.cupStage++;
      startNewMatch(true);
    } else {
      startNewMatch(false);
    }
  });
  $('btn-change-setup').addEventListener('click', () => {
    refreshLockerUnlocks();
    elBtnResumeLocker.hidden = true;
    elGameOverOverlay.hidden = true;
    elSetupOverlay.hidden = false;
  });
  $('btn-locker').addEventListener('click', () => {
    refreshLockerUnlocks();
    elBtnResumeLocker.hidden = state.phase === 'setup' || state.phase === 'gameover';
    elSetupOverlay.hidden = false;
  });
  elBtnResumeLocker.addEventListener('click', () => {
    elBtnResumeLocker.hidden = true;
    elSetupOverlay.hidden = true;
  });
  $('btn-replay').addEventListener('click', triggerReplay);
  $('btn-next-round').addEventListener('click', () => {
    if (state.phase === 'resolve') advanceMatch();
  });
  $('btn-mute').addEventListener('click', () => {
    const muted = ruinsSfx.toggleMute();
    $('btn-mute').textContent = muted ? '🔇' : '🔊';
  });
  $('btn-leave').addEventListener('click', () => { location.href = 'home.html'; });
  $('btn-go-home').addEventListener('click', () => { location.href = 'home.html'; });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    if (softwareWebGL) {
      applyCurrentRealism();
    } else {
      renderer.setSize(window.innerWidth, window.innerHeight);
    }
  });

  // --- Main Animation & Physics Loop ---
  let lastTime = performance.now();
  let elapsed = 0;
  const camTargetPos = new THREE.Vector3(0, 2.35, 16.5);
  const camTargetLook = new THREE.Vector3(0, 1.2, 0);
  const camLookCurrent = new THREE.Vector3(0, 1.2, 0);

  function updateCamera(dt) {
    if (!elSetupOverlay.hidden || state.phase === 'setup') {
      camTargetPos.set(Math.sin(elapsed * 0.45) * 2.4, 1.35, PENALTY_Z + 3.2);
      camTargetLook.set(0, 0.75, 0);
    } else if (state.phase === 'replay') {
      camTargetPos.set(7.5, 2.6, 5.5);
      camTargetLook.copy(ballMesh.position);
    } else if (state.phase === 'resolve' && state.isTopBinsGoal) {
      camTargetPos.set(state.ballPos.x * 0.55, 2.1, 3.8);
      camTargetLook.set(state.ballPos.x * 0.85, 1.75, -0.5);
    } else if (state.role === 'kicker') {
      if (state.phase === 'flight' || state.phase === 'resolve') {
        camTargetPos.set(state.ballPos.x * 0.35, Math.max(1.8, state.ballPos.y + 1.1), Math.max(4.5, state.ballPos.z + 5.2));
        camTargetLook.set(state.ballPos.x * 0.6, 1.15, 0);
      } else {
        camTargetPos.set(state.kickSpotX * 1.15, 2.25, state.kickSpotZ + 5.2);
        camTargetLook.set(state.aimX * 0.25, 1.25, 0);
      }
    } else {
      camTargetPos.set(0, 2.05, -2.3);
      camTargetLook.set(state.ballPos.x * 0.3, 1.1, state.kickSpotZ * 0.6);
    }

    camera.position.lerp(camTargetPos, 1 - Math.exp(-dt * 6));
    if (state.camShake > 0.005) {
      camera.position.x += (Math.random() - 0.5) * state.camShake;
      camera.position.y += (Math.random() - 0.5) * state.camShake;
      state.camShake = Math.max(0, state.camShake - dt * 1.4);
    }
    camLookCurrent.lerp(camTargetLook, 1 - Math.exp(-dt * 8));
    camera.lookAt(camLookCurrent);
  }

  function animateCharacters(dt) {
    if (state.phase === 'replay') return;
    // Defender Wall Jump
    if (state.hasWall) {
      if (state.phase === 'flight' && state.wallShouldJump && state.flightTime < 0.7) {
        state.wallJump = Math.sin((state.flightTime / 0.7) * Math.PI) * 0.85;
      } else {
        state.wallJump = Math.max(0, state.wallJump - dt * 4);
      }
      defenderWall.group.position.y = state.wallJump;
    }

    const activeKickerChar = state.role === 'kicker' ? getActiveKickerChar() : 'jackson';
    const activeKeeperChar = getActiveKeeperChar();
    const footSide = CHARACTER_SPECS[activeKickerChar]?.footSide ?? 1;

    // Celebrations & Reactions during resolve
    if (state.phase === 'resolve') {
      const t = state.resolveTimer;
      if (state.lastOutcome === 'goal') {
        const kickerCeleb = state.role === 'kicker' ? state.celebrationId : state.aiCelebrationId;
        animateKickerCelebration(kicker, kickerCeleb, t, { dt, outcome: 'goal' });
        animateKeeperCelebration(keeper, 'slump', t, { dt, outcome: 'goal' });
      } else if (state.lastOutcome === 'save') {
        const keeperCeleb = state.role === 'keeper' ? state.keeperCelebId : state.aiKeeperCelebId;
        animateKeeperCelebration(keeper, keeperCeleb, t, { dt, outcome: 'save' });
        animateKickerCelebration(kicker, state.celebrationId, t, { dt, outcome: 'save' });
      } else {
        animateKeeperCelebration(keeper, state.role === 'keeper' ? state.keeperCelebId : 'finger_wag', t, { dt, outcome: 'miss' });
        animateKickerCelebration(kicker, state.celebrationId, t, { dt, outcome: 'miss' });
      }
      return;
    }

    if (state.phase === 'flight') {
      animateKickerFollowThrough(kicker, state.flightTime, {
        footSide,
        isBicycle: state.doubleTapUpShoot,
      });
    }

    if (state.phase === 'aim' || state.phase === 'keeper_prep' || (state.phase === 'runup' && state.role === 'kicker')) {
      animateKeeperPrep(keeper, elapsed, {
        isDibu: activeKeeperChar === 'dibu',
        isTaunting: state.keeperTauntTimer > 0,
        isPlayerKeeper: state.role === 'keeper',
      });
      return;
    }

    if (state.phase === 'runup' && state.role === 'keeper' && state.keeperTauntTimer > 0) {
      animateKeeperPrep(keeper, elapsed, {
        isDibu: activeKeeperChar === 'dibu',
        isTaunting: true,
        isPlayerKeeper: true,
      });
      return;
    }

    if (state.phase === 'flight' || (state.phase === 'runup' && state.role === 'keeper')) {
      // Paradinha fake-stutter (0.72s) and AI reaction delay hold keeper prep during early flight
      if (state.role === 'kicker' && state.phase === 'flight' && state.flightTime < state.aiDiveDelay) {
        animateKeeperPrep(keeper, elapsed, {
          isDibu: activeKeeperChar === 'dibu',
          isTaunting: false,
          isPlayerKeeper: false,
        });
        return;
      }

      const target = state.role === 'keeper'
        ? (state.keeperDiveCustom || DIVE_TARGETS[state.keeperDive] || DIVE_TARGETS.center)
        : (DIVE_TARGETS[state.aiDiveKey] || DIVE_TARGETS.center);
      const charSpec = state.role === 'keeper' ? (CHARACTER_SPECS[activeKeeperChar] || CHARACTER_SPECS.jackson) : CHARACTER_SPECS.jackson;
      const reachMult = state.role === 'keeper'
        ? KEEPER_TECHNIQUES[state.keeperTech].reachMult * (charSpec.reachMult || 1.0)
        : 1.0;
      const tech = state.role === 'keeper' ? state.keeperTech : 'fingertip';
      const isStarfish = state.role === 'keeper' && state.keeperTech === 'fingertip' && Math.abs(target.x) > 1.8 && state.keeperTimingBoost > 1.0;

      animateKeeperDive(keeper, {
        targetX: target.x,
        targetY: target.y,
        roll: target.roll,
        reachMult,
        tech,
        isStarfish,
        dt,
      });
    }
  }

  const _prevBallPos = new THREE.Vector3();
  const _localPrev = new THREE.Vector3();
  const _localCurr = new THREE.Vector3();
  const _hitLocal = new THREE.Vector3();
  const _wallNormal = new THREE.Vector3();
  const _ringVec = new THREE.Vector3();

  function stepPhysics(dt) {
    if (state.keeperCaughtBall && state.shotResolved) {
      state.ballPos.set(
        keeper.root.position.x,
        keeper.root.position.y + 1.05,
        keeper.root.position.z + 0.35
      );
      state.ballVel.set(0, 0, 0);
      ballMesh.position.copy(state.ballPos);
      return;
    }

    const ballSpec = BALL_SPECS[state.ballId] || BALL_SPECS.classic;
    const ballR = ballSpec.radius ?? BALL_RADIUS;
    const kickType = KICK_TYPES[state.activeShotKickType] || KICK_TYPES.curl;
    _prevBallPos.copy(state.ballPos);

    const stepRes = stepBallPhysics(state.ballPos, state.ballVel, state.ballSpin, dt, {
      ballSpec,
      kickType,
      trickId: state.activeTrickId,
      flightTime: state.flightTime,
      approxTime: state.approxTime,
      windX: state.windX,
      isOnFire: state.shotIsOnFire,
      bounceCount: state.bounceCount,
      magnetTarget: state.magnetTarget,
      knuckle: state.knuckle,
      trickFreq: state.trickFreq,
      trickAmp: state.trickAmp,
    });
    state.flightTime += dt;

    if (stepRes.hitGround) {
      state.bounceCount++;
      if (ballSpec.isFunny) soccerSfx.funnyBallImpact(state.ballId, 'bounce');
      spawnBallImpactVfx(state.ballPos, state.ballId, 'bounce');
    }

    ballMesh.position.copy(state.ballPos);
    ballMesh.rotation.x -= state.ballVel.length() * dt * 1.4;
    ballMesh.rotation.y += state.ballSpin.y * dt * 1.5;

    // Rotated Defender Wall Collision (prevents high-speed tunneling & detects PANNA!)
    if (state.hasWall && !state.shotResolved && !state.wallPanna && !state.wentUnderWall) {
      defenderWall.group.updateMatrixWorld(true);
      _localPrev.copy(_prevBallPos);
      defenderWall.group.worldToLocal(_localPrev);
      _localCurr.copy(state.ballPos);
      defenderWall.group.worldToLocal(_localCurr);
      const slabZ = 0.22 + ballR;
      if ((_localPrev.z >= -slabZ && _localCurr.z <= slabZ) || Math.abs(_localCurr.z) <= slabZ) {
        const denom = _localCurr.z - _localPrev.z;
        const tCross = Math.abs(denom) > 1e-5
          ? THREE.MathUtils.clamp((slabZ - _localPrev.z) / denom, 0, 1)
          : 0.5;
        const crossX = THREE.MathUtils.lerp(_localPrev.x, _localCurr.x, tCross);
        const crossY = THREE.MathUtils.lerp(_localPrev.y, _localCurr.y, tCross);
        if (Math.abs(crossX) < 1.08 + ballR) {
          if (
            crossY < 0.95 &&
            state.wallJump < 0.25 &&
            (Math.abs(crossX + 0.34) < 0.16 || Math.abs(crossX - 0.34) < 0.16)
          ) {
            state.wallPanna = true;
            showCallout('👖 PANNA!', 'Nut-megged the 3-man wall! (+350)', '#fde047', 1200);
          } else if (crossY - ballR < 1.85 && crossY + ballR > 0.12) {
            _hitLocal.set(crossX, crossY, 0.25 + ballR);
            const hitWorld = defenderWall.group.localToWorld(_hitLocal);
            state.ballPos.copy(hitWorld);
            ballMesh.position.copy(state.ballPos);
            _wallNormal.set(0, 0, 1);
            _wallNormal.applyQuaternion(defenderWall.group.quaternion).normalize();
            const vn = state.ballVel.dot(_wallNormal);
            if (vn < 0) {
              state.ballVel.addScaledVector(_wallNormal, -1.45 * vn);
            } else {
              state.ballVel.z = Math.max(4, Math.abs(state.ballVel.z) * 0.45);
            }
            state.ballVel.x += (Math.random() - 0.5) * 4;
            if (ballSpec.isFunny) soccerSfx.funnyBallImpact(state.ballId, 'save');
            else soccerSfx.gloveSave('punch');
            spawnBallImpactVfx(state.ballPos, state.ballId, 'save');
            spawnBurst(state.ballPos, 0xf43f5e, 14, 6);
            resolveShot('miss', 'Blocked by the 3-man wall!');
            return;
          } else if (state.wallJump >= 0.25 && Math.abs(crossX) < 1.08 + ballR && crossY + ballR <= 0.12) {
            state.wentUnderWall = true;
          }
        }
      }
    }

    // Skill Targets Ring Check
    if ((state.mode === 'targets' || state.mode === 'freekick') && !state.shotResolved) {
      for (const r of targetRings) {
        if (!r.hit && Math.abs(state.ballPos.z) < 0.52 && Math.hypot(state.ballPos.x - r.x, state.ballPos.y - r.y) < 0.72 + ballR * 0.5) {
          r.hit = true;
          r.mesh.visible = false;
          state.pinballHits++;
          soccerSfx.targetHit(state.combo + 1);
          _ringVec.set(r.x, r.y, 0);
          spawnBurst(_ringVec, 0xfacc15, 22, 8);
          awardReward(300 + state.combo * 100, 12, true);
          showCallout('🎯 TARGET SMASHED!', `+${300 + state.combo * 100} pts`, '#fde047', 1300);
          handleMidFlightMagneto(_ringVec);
          if (state.pinballHits >= 2) {
            soccerSfx.pinballRicochet(state.pinballHits);
            const pinBonus = 250 * state.pinballHits;
            awardReward(pinBonus, 10, true);
            spawnClashRingAt(state.ballPos, 'gold');
            showCallout('🎰 PINBALL GAMEBREAKER!', `+${pinBonus} pts (${state.pinballHits}x Ricochet!)`, '#fde047', 1600);
          }
        }
      }
    }

    // Goalpost / Crossbar Collision
    const frameHit = collideGoalFrame(state.ballPos, state.ballVel, ballSpec);
    if (frameHit.hit) {
      if (ballSpec.isFunny) soccerSfx.funnyBallImpact(state.ballId, 'post');
      else soccerSfx.postClang();
      state.woodworkHits++;
      state.hitWoodworkThisShot = true;
      state.pinballHits++;
      state.slowMoTimer = 0.75;
      state.camShake = Math.max(state.camShake, 0.28);
      spawnBallImpactVfx(frameHit.point, state.ballId, 'post');
      handleMidFlightMagneto(frameHit.point);
      if (state.pinballHits >= 2) {
        soccerSfx.pinballRicochet(state.pinballHits);
        const pinBonus = 250 * state.pinballHits;
        awardReward(pinBonus, 10, true);
        spawnClashRingAt(frameHit.point, 'gold');
        showCallout('🎰 PINBALL GAMEBREAKER!', `+${pinBonus} pts (${state.pinballHits}x Ricochet!)`, '#fde047', 1600);
      } else {
        showCallout('💥 WOODWORK CLANG!', 'Inches away!', '#fb923c', 1200);
      }
    }

    // Keeper Save Collision
    if (!state.shotResolved && !state.keeperFumbled && state.ballPos.z <= 0.72 && state.ballPos.z >= -0.4 && state.ballVel.z < 0) {
      const activeKeeperChar = getActiveKeeperChar();
      const charSpec = state.role === 'keeper' ? (CHARACTER_SPECS[activeKeeperChar] || CHARACTER_SPECS.jackson) : CHARACTER_SPECS.jackson;
      const diffReach = (DIFFICULTIES[state.diff] || DIFFICULTIES.pro).keeperReach || 1.0;
      const fireBoost = (state.role === 'keeper' && isOnFire()) ? 1.2 : 1.0;
      const reachMult = state.role === 'keeper'
        ? KEEPER_TECHNIQUES[state.keeperTech].reachMult * state.keeperTimingBoost * diffReach * fireBoost * (charSpec.reachMult || 1.0)
        : 1.0;
      const saveRadiusX = 0.96 * reachMult + ballR * 0.4;
      const saveRadiusY = 1.22 * reachMult + ballR * 0.4;
      const keeperCenterY = keeper.root.position.y + 0.95;

      const dx = Math.abs(state.ballPos.x - keeper.root.position.x);
      const dy = Math.abs(state.ballPos.y - keeperCenterY);
      if (dx < saveRadiusX && dy < saveRadiusY) {
        const tech = state.role === 'keeper' ? KEEPER_TECHNIQUES[state.keeperTech] : KEEPER_TECHNIQUES.punch;
        const impactSpeed = state.ballVel.length();
        const ballPowerFactor = ballSpec.keeperPowerFactor ?? 1.0;
        const charCatchResist = charSpec.catchResistMult || 1.0;
        const techDrainMult = state.role === 'keeper'
          ? (tech.id === 'punch' ? 0.55 : tech.id === 'fingertip' ? 0.85 : 1.0)
          : 0.95;
        const heavyBonus = ballPowerFactor >= 1.5 ? 1.25 : 1.0;
        const staminaLoss = Math.max(4, Math.round(impactSpeed * 0.55 * ballPowerFactor * heavyBonus * techDrainMult / charCatchResist));
        state.keeperStamina = Math.max(0, state.keeperStamina - staminaLoss);
        keeper.setStamina(state.keeperStamina, state.keeperStamina <= 25);

        if (state.role === 'keeper' && tech.id === 'fingertip' && Math.abs(state.ballPos.x - keeper.root.position.x) > 0.7) {
          soccerSfx.starfishSave();
        } else if (ballSpec.isFunny) {
          soccerSfx.funnyBallImpact(state.ballId, 'save');
        } else {
          soccerSfx.gloveSave(tech.id);
        }
        spawnClashRingAt(state.ballPos, 'frost');
        spawnBurst(state.ballPos, 0x38bdf8, 18, 7);
        state.slowMoTimer = 0.7;
        state.camShake = Math.max(state.camShake, tech.id === 'punch' ? 0.24 : 0.12);

        // Keeper Stamina Depletion Knockback into Net
        if (state.keeperStamina <= 0 || (state.keeperStamina <= 25 && ballPowerFactor >= 1.25 && impactSpeed > 25)) {
          state.keeperFumbled = true;
          keeper.root.position.z = -1.1;
          keeper.body.rotation.x = 0.65;
          state.ballVel.multiplyScalar(0.65);
          state.ballVel.z = -Math.max(4, Math.abs(state.ballVel.z));
          showCallout('💥 KEEPER KNOCKED INTO THE NET!', 'Stamina shattered!', '#f97316', 1400);
          return;
        }

        const effectiveForce = impactSpeed * ballPowerFactor;
        const catchLimit = 35.0 * (tech.powerResist || 0.94) * charCatchResist;
        if (tech.id === 'catch' && effectiveForce > catchLimit) {
          // Rocket too hot for a clean catch! Parries into the net!
          state.keeperFumbled = true;
          state.ballVel.z *= 0.45;
          state.ballVel.x += (Math.random() - 0.5) * 3;
          showCallout('💥 TOO HOT TO HANDLE!', 'Use Fist Punch vs Power Rockets!', '#fb923c', 1200);
          return;
        } else if (tech.id === 'catch') {
          state.keeperCaughtBall = true;
          state.ballVel.set(0, 0, 0);
        } else {
          state.ballVel.z = Math.max(tech.id === 'punch' ? 8 : 3, Math.abs(state.ballVel.z) * 0.55 * (tech.reboundPower || 0.7));
          state.ballVel.x += (state.ballPos.x - keeper.root.position.x) * 4.5;
          state.ballVel.y = Math.max(tech.id === 'punch' ? 3.2 : 2.5, state.ballVel.y * 0.5);
        }
        resolveShot('save');
        return;
      }
    }

    // Goal Line Check
    if (!state.shotResolved && state.ballPos.z < -0.15) {
      if (Math.abs(state.ballPos.x) < GOAL_HALF_W - ballR * 0.3 && state.ballPos.y < GOAL_HEIGHT - ballR * 0.2) {
        stadium.triggerNetImpact(state.ballPos, state.ballVel, ballSpec.netImpulseMult ?? 1.0);
        if (state.ballPos.y > 1.72 && Math.abs(state.ballPos.x) > 2.3) {
          state.slowMoTimer = 0.85;
        }
        resolveShot('goal');
      } else if (state.ballPos.z < -1.5) {
        resolveShot('miss');
      }
    }

    if (state.shotResolved && !state.keeperCaughtBall && state.ballPos.z < -GOAL_DEPTH + ballR && Math.abs(state.ballPos.x) < GOAL_HALF_W) {
      state.ballPos.z = -GOAL_DEPTH + ballR;
      state.ballVel.z = -state.ballVel.z * 0.25;
      state.ballVel.x *= 0.6;
      stadium.triggerNetImpact(state.ballPos, state.ballVel, ballSpec.netImpulseMult ?? 1.0);
    }

    if (!state.shotResolved && (state.flightTime > 3.4 || state.ballPos.z < -4.5)) {
      resolveShot('miss');
    }
  }

  function tick(now) {
    requestAnimationFrame(tick);
    if (webglContextLost) return;

    const rawDt = Math.min(0.20, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    if (isGamePaused() && state.phase !== 'setup') {
      renderer.render(scene, camera);
      return;
    }

    elapsed += rawDt;

    if (state.keeperTauntTimer > 0) {
      state.keeperTauntTimer = Math.max(0, state.keeperTauntTimer - rawDt);
    }

    for (let i = activeClashRings.length - 1; i >= 0; i--) {
      const alive = activeClashRings[i].update(rawDt);
      if (!alive) {
        activeClashRings[i].dispose();
        activeClashRings.splice(i, 1);
      }
    }

    // Spin 3D Ball on Penalty Spot when Setup Overlay is open & pause game simulation
    if (!elSetupOverlay.hidden) {
      ballMesh.rotation.y += rawDt * 1.6;
      ballMesh.rotation.x = Math.sin(elapsed * 1.2) * 0.25;
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= rawDt;
        if (p.life <= 0) { scene.remove(p.mesh); p.mesh.material.dispose(); particles.splice(i, 1); continue; }
        p.vel.y -= 14 * rawDt;
        p.mesh.position.addScaledVector(p.vel, rawDt);
        p.mesh.material.opacity = p.life / p.maxLife;
      }
      stadium.update(rawDt, state.windX, elapsed);
      updateCamera(rawDt);
      renderer.render(scene, camera);
      return;
    }

    let timeScale = 1.0;
    if (state.slowMoTimer > 0 && state.phase !== 'replay') {
      state.slowMoTimer -= rawDt;
      timeScale = 0.32;
      elSlowMo.classList.add('active');
    } else if (state.phase !== 'replay') {
      elSlowMo.classList.remove('active');
    }
    const dt = rawDt * timeScale;

    if (state.phase === 'keeper_prep' && state.role === 'keeper') {
      state.prepTimer += rawDt;
      if (state.prepTimer >= 1.15) {
        beginKeeperRunup();
      }
    }

    if (state.phase === 'aim' && state.role === 'kicker') {
      const consumeKeyDt = (code) => {
        if (keysDown.has(code)) {
          keyProcessedInTick.add(code);
          return rawDt;
        }
        if (pendingTapSec.has(code)) {
          const d = pendingTapSec.get(code);
          pendingTapSec.delete(code);
          return d;
        }
        return 0;
      };
      const dtLeft = consumeKeyDt('ArrowLeft') || consumeKeyDt('KeyA');
      const dtRight = consumeKeyDt('ArrowRight') || consumeKeyDt('KeyD');
      const dtUp = consumeKeyDt('ArrowUp') || consumeKeyDt('KeyW');
      const dtDown = consumeKeyDt('ArrowDown') || consumeKeyDt('KeyS');
      const dtQ = consumeKeyDt('KeyQ');
      const dtE = consumeKeyDt('KeyE');
      if (dtLeft > 0) state.aimX = Math.max(-GOAL_HALF_W - 0.5, state.aimX - dtLeft * 4.5);
      if (dtRight > 0) state.aimX = Math.min(GOAL_HALF_W + 0.5, state.aimX + dtRight * 4.5);
      if (dtUp > 0) state.aimY = Math.min(GOAL_HEIGHT + 0.4, state.aimY + dtUp * 3.2);
      if (dtDown > 0) state.aimY = Math.max(0.25, state.aimY - dtDown * 3.2);
      if (dtQ > 0 || dtE > 0) {
        const spinDelta = dtE * 1.4 - dtQ * 1.4;
        state.spin = THREE.MathUtils.clamp(state.spin + spinDelta, -1, 1);
        elSpinSlider.value = String(Math.round(state.spin * 100));
        const pct = Math.round(Math.abs(state.spin) * 100);
        const dir = state.spin < -0.04 ? 'L' : state.spin > 0.04 ? 'R' : '';
        elSpinVal.textContent = dir ? `${state.spin > 0 ? '+' : '-'}${pct}% ${dir}` : '0% STRAIGHT';
      }
      if (state.charging) {
        const chargeDt = Math.min(rawDt, 0.032);
        state.power += state.powerDir * chargeDt * 1.35;
        if (state.power >= 1.0) { state.power = 1.0; state.powerDir = -1; }
        if (state.power <= 0.22) { state.power = 0.22; state.powerDir = 1; }
        elPowerFill.style.width = `${Math.round(state.power * 100)}%`;
        const inSweet = state.power >= 0.68 && state.power <= 0.86;
        elPowerVal.textContent = inSweet ? '⭐ SWEET SPOT!' : `${Math.round(state.power * 100)}%`;
        elPowerVal.style.color = inSweet ? '#fde047' : state.power > 0.9 ? '#f43f5e' : '#38bdf8';
      }
      updateTrajectoryPreview();
    }

    // Kicker Run-Up
    if (state.phase === 'runup') {
      state.runupTimer += rawDt;
      const p = Math.min(1, state.runupTimer / (state.runupDuration || 0.78));
      const activeKickerChar = state.role === 'kicker' ? getActiveKickerChar() : 'jackson';
      const footSide = CHARACTER_SPECS[activeKickerChar]?.footSide ?? 1;

      animateKickerRunup(kicker, p, {
        kickSpotX: state.kickSpotX,
        kickSpotZ: state.kickSpotZ,
        footSide,
        isParadinha: state.role === 'kicker' && state.kickType === 'panenka' && state.runupStutter,
        isBicycle: state.role === 'kicker' && state.doubleTapUpShoot,
        isAi: state.role === 'keeper',
        lean: state.aiShotPlan?.leanDir ?? 0,
      });

      if (state.role === 'keeper' && state.aiShotPlan) {
        if (state.diff === 'rookie' || state.diff === 'pro') {
          goalAimRing.visible = true;
          goalAimRing.position.set(state.aiShotPlan.targetX, state.aiShotPlan.targetY, 0.03);
          goalAimRing.material.color.setHex(0xf43f5e);
        }
        if (!state.kickerTellShown && p > 0.35) {
          state.kickerTellShown = true;
          elKeeperTell.textContent = state.aiShotPlan.tellText;
        }
      }

      if (p >= 1) {
        if (state.role === 'kicker') {
          executeShot({
            targetX: state.aimX,
            targetY: state.aimY,
            power01: state.power || 0.74,
            spinAmount: state.spin,
            kickTypeId: state.kickType,
          });
        } else if (state.aiShotPlan) {
          executeShot({
            targetX: state.aiShotPlan.targetX,
            targetY: state.aiShotPlan.targetY,
            power01: state.aiShotPlan.power01,
            spinAmount: state.aiShotPlan.spin,
            kickTypeId: state.aiShotPlan.kickType,
          });
        }
      }
    }

    if (state.phase === 'flight' || state.phase === 'resolve') {
      const stepRawDt =
        state.phase === 'flight'
          ? Math.min(rawDt, state.flightTime < 1.2 ? 0.05 : 0.12)
          : rawDt;
      const stepDt = stepRawDt * timeScale;
      const subSteps = Math.max(4, Math.ceil(stepDt / 0.0125));
      const subDt = stepDt / subSteps;
      for (let s = 0; s < subSteps; s++) {
        stepPhysics(subDt);
        if (state.phase === 'flight' && (s % 2 === 1 || s === subSteps - 1)) {
          recordReplayFrame();
        }
      }
      if (state.phase === 'flight') {
        emitTrailNode();
        if (mirageGroup) {
          mirageGroup.update(state.ballPos, state.flightTime, stepDt);
        }
      } else {
        recordReplayFrame();
      }
      if (state.phase === 'resolve') {
        state.resolveTimer += rawDt;
        if (state.resolveTimer > 2.9) {
          advanceMatch();
        }
      }
    }

    if (state.phase === 'replay') {
      const f = replayFrames[Math.floor(replayIdx)];
      if (f) {
        ballMesh.position.copy(f.ballPos);
        ballMesh.quaternion.copy(f.ballQuat);
        keeper.root.position.copy(f.keeperPos);
        keeper.root.rotation.copy(f.keeperRot);
        kicker.root.position.copy(f.kickerPos);
        kicker.root.rotation.copy(f.kickerRot);
        if (typeof f.wallY === 'number') defenderWall.group.position.y = f.wallY;
        replayIdx += rawDt * 25;
      } else {
        elSlowMo.classList.remove('active');
        state.phase = 'resolve';
        state.resolveTimer = 1.6;
      }
    }

    for (const m of trailMeshes) {
      if (m.visible) {
        m.material.opacity -= rawDt * 1.4;
        m.scale.multiplyScalar(0.97);
        if (m.material.opacity <= 0.02) m.visible = false;
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= rawDt;
      if (p.life <= 0) {
        scene.remove(p.mesh);
        p.mesh.material.dispose();
        particles.splice(i, 1);
        continue;
      }
      p.vel.y -= 14 * rawDt;
      p.mesh.position.addScaledVector(p.vel, rawDt);
      p.mesh.material.opacity = p.life / p.maxLife;
      p.mesh.rotation.x += rawDt * 6;
    }

    for (const r of targetRings) {
      r.mesh.rotation.z += rawDt * 2.2;
    }

    animateCharacters(dt);
    stadium.update(rawDt, state.windX, elapsed);
    updateCamera(rawDt);
    renderer.render(scene, camera);
  }

  refreshLockerUnlocks();
  resetPositionsForRound();
  updateBallPreview(state.ballId);
  updateHud();
  benditReady = true;
  requestAnimationFrame(tick);
}

initBendit();
