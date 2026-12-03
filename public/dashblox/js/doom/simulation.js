// DOOMBLOX pure headless combat simulation, enemy AI, bosses, pickups, barrels, Cyber Mods, and roguelite loop.

import {
  CELL_SIZE,
  PILLAR_HEIGHT,
  RAMP_ELEVATION,
  PLAYER_RADIUS,
  PLAYER_EYE_HEIGHT,
  PLAYER_HEIGHT,
  GRID_CELL,
  PLAYER_DEFAULTS,
  AMMO_CONFIG,
  GAUNTLET_GLORY,
  PISTOL_BACKUP,
  ORB_DEFAULTS,
  BARREL_DEF,
  SCORING,
  DIFFICULTY_SCALING,
  WEAPONS,
  WEAPONS_BY_SLOT,
  ENEMY_DEFS,
  PICKUP_DEFS,
  MOD_DEFS,
  MOD_LIST,
  MUTATOR_DEFS,
} from './constants.js';
import {
  mulberry32,
  getDailySeed,
  generateSector,
  resolveCircleGridCollision,
  hasLineOfSight,
  castGridRay,
} from './sector.js';

const MAX_BOSS_ACTIVE_MINIONS = 4;
const MAX_BOSS_TOTAL_SUMMONS = 6;
const MINION_SUMMON_INTERVAL = 14.0;
const MAX_TOTAL_ALIVE_ENEMIES = 28;
const MAX_GROUND_PICKUPS = 48;
const MAX_STEP_DT = 0.05;
const AEGIS_SPARK_RADIUS_PAD = 0.9;
const AEGIS_SPARK_KNOCKBACK = 16.0;
const AEGIS_SPARK_DAMAGE = 10;
const AEGIS_SPARK_ICD = 0.4;
const SKY_CEILING_HEIGHT = 16.0;
const MAX_STEP_HEIGHT = 1.05;
const AIR_STEP_HEIGHT = 0.25;

function clamp(value, min, max) {
  return value < min ? min : (value > max ? max : value);
}

function finiteOr(value, fallback) {
  let num;
  try {
    num = Number(value);
  } catch {
    return fallback;
  }
  return Number.isFinite(num) ? num : fallback;
}

function parseStrictIntInRange(raw, min, max, fallback) {
  if (typeof raw === 'number') {
    if (!Number.isInteger(raw) || raw < min || raw > max) return fallback;
    return raw === 0 ? 0 : raw;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!/^[+-]?\d+$/.test(trimmed)) return fallback;
    const parsed = Number(trimmed);
    if (!Number.isInteger(parsed) || parsed < min || parsed > max) return fallback;
    return parsed === 0 ? 0 : parsed;
  }
  return fallback;
}

function normalizePlainObject(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return raw;
}

function normalizeSeedInt(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    return (Math.trunc(seed) >>> 0) || 1;
  }
  let str;
  try {
    str = String(seed ?? '1');
  } catch {
    return 0x9e3779b9;
  }
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

function mixSeedLocal(baseSeed, salt) {
  let h = (normalizeSeedInt(baseSeed) ^ (salt >>> 0)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) || 1;
}

function normalizeUpgrades(raw) {
  const src = normalizePlainObject(raw);
  return {
    speed: clamp(finiteOr(src.speed, 0), 0, 5),
    damage: clamp(finiteOr(src.damage, 0), 0, 5),
    health: clamp(finiteOr(src.health, 0), 0, 5),
    greed: clamp(finiteOr(src.greed, 0), 0, 5),
  };
}

function normalizePetPerks(raw) {
  const src = normalizePlainObject(raw);
  return {
    speedBonus: clamp(finiteOr(src.speedBonus, 0), 0, 0.5),
    coinBonus: clamp(finiteOr(src.coinBonus, 0), 0, 1.0),
    xpBonus: clamp(finiteOr(src.xpBonus, 0), 0, 1.0),
  };
}

function sanitizeInput(raw) {
  const src = normalizePlainObject(raw);
  const switchSlot = parseStrictIntInRange(src.switchSlot, 1, 5, 0);
  const useModChoice = parseStrictIntInRange(src.useModChoice, 0, 2, null);
  return {
    moveForward: clamp(finiteOr(src.moveForward, 0), -1, 1),
    moveStrafe: clamp(finiteOr(src.moveStrafe, 0), -1, 1),
    yawDelta: clamp(finiteOr(src.yawDelta, 0), -Math.PI, Math.PI),
    pitchDelta: clamp(finiteOr(src.pitchDelta, 0), -Math.PI, Math.PI),
    fire: Boolean(src.fire),
    switchSlot,
    dash: Boolean(src.dash),
    jump: Boolean(src.jump),
    useModChoice,
  };
}

function cloneMatrix(matrix) {
  if (!Array.isArray(matrix)) return [];
  const out = new Array(matrix.length);
  for (let z = 0; z < matrix.length; z++) {
    out[z] = Array.isArray(matrix[z]) ? matrix[z].slice() : [];
  }
  return out;
}

function cloneModChoice(mod, currentStacks) {
  return {
    id: mod.id,
    name: mod.name,
    icon: mod.icon,
    color: mod.color,
    desc: mod.desc,
    maxStacks: mod.maxStacks,
    currentStacks,
    nextStacks: currentStacks + 1,
    effects: { ...mod.effects },
  };
}

/**
 * Pure deterministic simulation for DOOMBLOX arcade FPS combat & roguelite progression.
 */
export class DoomSimulation {
  constructor(options = {}) {
    const opts = normalizePlainObject(options);
    this._defaultMode = opts.mode === 'daily' ? 'daily' : 'endless';
    this._explicitInitialSeed =
      opts.initialSeed !== undefined && opts.initialSeed !== null ? opts.initialSeed : null;
    this._runCounter = 0;

    this.mode = this._defaultMode;
    this.petPerks = normalizePetPerks(opts.petPerks);
    this.upgrades = normalizeUpgrades(opts.upgrades);
    this._pendingEvents = [];

    const initialResolvedSeed =
      this._explicitInitialSeed !== null
        ? this._explicitInitialSeed
        : (this.mode === 'daily' ? getDailySeed() : this._allocateFreshSeed());

    this._initRunState({ seed: initialResolvedSeed, mode: this.mode });
    this.status = 'title';
  }

  _allocateFreshSeed() {
    this._runCounter += 1;
    const now = Date.now() >>> 0;
    return ((now ^ Math.imul(this._runCounter, 0x9e3779b1)) >>> 0) || 1;
  }

  _initRunState({ seed, mode }) {
    this.mode = mode === 'daily' ? 'daily' : 'endless';
    this.seed = seed;
    this.sectorNum = 1;
    this.score = 0;
    this.combo = SCORING.comboMin;
    this.comboTimer = 0;
    this.kills = 0;
    this.elapsedSec = 0;
    this.sectorTimeSec = 0;
    this.sectorDamageTaken = false;
    this.coinsEarned = 0;
    this.xpEarned = 0;
    this.activeMods = {};
    this.modChoices = [];
    this._nextEntityId = 1;
    this._pendingEvents = [];
    this._bossTotalSummons = 0;

    this.combatRng = mulberry32(mixSeedLocal(this.seed, 0x517cc1b7));

    const startMaxHp = PLAYER_DEFAULTS.maxHp + Math.round(this.upgrades.health * 20);
    this.player = {
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      pitch: 0,
      hp: startMaxHp,
      maxHp: startMaxHp,
      armor: PLAYER_DEFAULTS.startArmor,
      maxArmor: PLAYER_DEFAULTS.maxArmor,
      grounded: true,
      dashCd: 0,
      dashMaxCd: PLAYER_DEFAULTS.dashCooldown,
      dashTimer: 0,
      dashDirX: 0,
      dashDirZ: -1,
      invulnTimer: 0,
      jumpPadCd: 0,
      fireCd: 0,
      prevFire: false,
      energyRegenTimer: 0,
      activeSlot: PLAYER_DEFAULTS.startSlot,
      weaponsUnlocked: PLAYER_DEFAULTS.startWeaponsUnlocked.slice(),
      ammo: {
        energy: AMMO_CONFIG.energy.start,
        shells: AMMO_CONFIG.shells.start,
        rockets: AMMO_CONFIG.rockets.start,
      },
      buffs: {
        overdrive: 0,
        turbo: 0,
        aegis: 0,
      },
      keysCollected: 0,
      keysRequired: 1,
      moveSpeed: PLAYER_DEFAULTS.moveSpeed,
    };

    this._loadSector(1);
    this._recomputeDerivedPlayerStats();
  }

  startRun(options = {}) {
    const opts = normalizePlainObject(options);
    const nextMode =
      opts.mode === 'daily' || opts.mode === 'endless' ? opts.mode : this._defaultMode;

    if (opts.petPerks !== undefined) {
      this.petPerks = normalizePetPerks(opts.petPerks);
    }
    if (opts.upgrades !== undefined) {
      this.upgrades = normalizeUpgrades(opts.upgrades);
    }

    let nextSeed;
    if (opts.seed !== undefined && opts.seed !== null) {
      nextSeed = opts.seed;
    } else if (nextMode === 'daily') {
      nextSeed = getDailySeed();
    } else if (!opts.newSeed && this._explicitInitialSeed !== null) {
      nextSeed = this._explicitInitialSeed;
    } else {
      nextSeed = this._allocateFreshSeed();
    }

    this._initRunState({ seed: nextSeed, mode: nextMode });
    this.status = 'playing';
    return this.getSnapshot();
  }

  restartRun(options = {}) {
    return this.startRun(options);
  }

  setPaused(paused) {
    const wantPaused = Boolean(paused);
    if (wantPaused && this.status === 'playing') {
      this.status = 'paused';
      this.player.prevFire = false;
    } else if (!wantPaused && this.status === 'paused') {
      this.status = 'playing';
      this.player.prevFire = false;
    }
    return this.status;
  }

  togglePause() {
    if (this.status === 'playing') {
      this.setPaused(true);
    } else if (this.status === 'paused') {
      this.setPaused(false);
    }
    return this.status;
  }

  _getModStacks(modId) {
    return this.activeMods[modId] || 0;
  }

  _getMutatorEffects() {
    const id = this.sector?.mutatorId;
    if (!id || !Object.hasOwn(MUTATOR_DEFS, id)) return {};
    return MUTATOR_DEFS[id].effects || {};
  }

  _recomputeDerivedPlayerStats() {
    const mut = this._getMutatorEffects();
    const vitStacks = this._getModStacks('cyber_vitality');
    const aegisStacks = this._getModStacks('aegis_weave');
    const thrustStacks = this._getModStacks('kinetic_thrusters');

    this.player.maxHp =
      PLAYER_DEFAULTS.maxHp +
      Math.round(this.upgrades.health * 20) +
      vitStacks * MOD_DEFS.cyber_vitality.effects.maxHpBonus;
    this.player.hp = clamp(this.player.hp, 0, this.player.maxHp);

    this.player.maxArmor =
      PLAYER_DEFAULTS.maxArmor +
      aegisStacks * MOD_DEFS.aegis_weave.effects.maxArmorBonus;
    this.player.armor = clamp(this.player.armor, 0, this.player.maxArmor);

    const speedMult =
      (1 + this.upgrades.speed * 0.08) *
      (1 + this.petPerks.speedBonus) *
      (1 + thrustStacks * MOD_DEFS.kinetic_thrusters.effects.moveSpeedMult) *
      (this.player.buffs.turbo > 0 ? ORB_DEFAULTS.turboSpeedMult : 1) *
      (mut.playerSpeedMult ?? 1);
    this.player.moveSpeed = PLAYER_DEFAULTS.moveSpeed * speedMult;

    const dashScale =
      Math.max(0.28, 1 + thrustStacks * MOD_DEFS.kinetic_thrusters.effects.dashCdMult) *
      (this.player.buffs.turbo > 0 ? ORB_DEFAULTS.turboCooldownMult : 1);
    this.player.dashMaxCd = PLAYER_DEFAULTS.dashCooldown * dashScale;
  }

  _getGroundElevation(x, z) {
    if (!this.sector) return 0;
    const cs = this.sector.cellSize;
    const cx = Math.floor(x / cs);
    const cz = Math.floor(z / cs);
    if (cx < 0 || cx >= this.sector.width || cz < 0 || cz >= this.sector.height) {
      return 0;
    }
    const cell = this.sector.grid[cz][cx];
    if (cell === GRID_CELL.WALL || cell === GRID_CELL.PILLAR) {
      return 0;
    }
    return this.sector.elevation[cz][cx] || 0;
  }

  _getPlayerCollisionGrid(maxReachableElev) {
    const reach = Number.isFinite(maxReachableElev)
      ? maxReachableElev
      : this.player.y + (this.player.grounded ? MAX_STEP_HEIGHT : AIR_STEP_HEIGHT);
    for (let i = 0; i < this._rampCells.length; i++) {
      const rc = this._rampCells[i];
      this._playerCollisionGrid[rc.cz][rc.cx] =
        rc.elev > reach ? GRID_CELL.WALL : GRID_CELL.RAMP;
    }
    return this._playerCollisionGrid;
  }

  _getPlayerSupportElevation(x, z, prevY, maxReachableElev) {
    if (!this.sector) return 0;
    const cs = this.sector.cellSize;
    const w = this.sector.width;
    const h = this.sector.height;
    const grid = this.sector.grid;
    const elevation = this.sector.elevation;

    let ground = this._getGroundElevation(x, z);
    if (ground > maxReachableElev) {
      ground = 0;
    }

    // Footprint ledge support: keep player supported on an elevated slab while their
    // body circle still overlaps it AND they are already at/above (elev - 0.1).
    const r = PLAYER_RADIUS;
    const minCx = Math.max(0, Math.floor((x - r) / cs));
    const maxCx = Math.min(w - 1, Math.floor((x + r) / cs));
    const minCz = Math.max(0, Math.floor((z - r) / cs));
    const maxCz = Math.min(h - 1, Math.floor((z + r) / cs));
    for (let cz = minCz; cz <= maxCz; cz++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        if (grid[cz][cx] !== GRID_CELL.RAMP) continue;
        const elev = elevation[cz][cx] || 0;
        if (elev <= 0 || prevY < elev - 0.1) continue;
        const x0 = cx * cs;
        const x1 = x0 + cs;
        const z0 = cz * cs;
        const z1 = z0 + cs;
        const clX = Math.max(x0, Math.min(x, x1));
        const clZ = Math.max(z0, Math.min(z, z1));
        const dx = x - clX;
        const dz = z - clZ;
        if (dx * dx + dz * dz < r * r && elev > ground) {
          ground = elev;
        }
      }
    }
    return ground;
  }

  _loadSector(sectorNum) {
    const secData = generateSector(sectorNum, this.seed);
    this.sector = secData;
    this.sectorNum = secData.sectorNum;
    this.sectorTimeSec = 0;
    this.sectorDamageTaken = false;
    this.sectorKills = 0;
    this._bossTotalSummons = 0;
    this.projectiles = [];

    this._rampCells = [];
    this._playerCollisionGrid = cloneMatrix(secData.grid);
    for (let cz = 0; cz < secData.height; cz++) {
      for (let cx = 0; cx < secData.width; cx++) {
        if (secData.grid[cz][cx] === GRID_CELL.RAMP) {
          const rawElev = secData.elevation?.[cz]?.[cx];
          const elev = Number.isFinite(rawElev) && rawElev > 0 ? rawElev : RAMP_ELEVATION;
          this._rampCells.push({ cx, cz, elev });
        }
      }
    }

    // Initialize fog-of-war grid
    this.exploredCells = Array.from({ length: secData.height }, () =>
      new Array(secData.width).fill(false)
    );

    // Position player at spawn
    this.player.x = secData.spawn.x;
    this.player.z = secData.spawn.z;
    this.player.y = this._getGroundElevation(secData.spawn.x, secData.spawn.z);
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.vz = 0;
    this.player.yaw = secData.spawn.yaw || 0;
    this.player.pitch = 0;
    this.player.grounded = true;
    this.player.dashTimer = 0;
    this.player.invulnTimer = 0;
    this.player.jumpPadCd = 0;
    this.player.prevFire = false;
    this.player.keysCollected = 0;
    this.player.keysRequired = secData.keys.length;

    // Hydrate barrels
    this.barrels = secData.barrels.map((b) => ({
      id: this._nextEntityId++,
      x: b.x,
      y: this._getGroundElevation(b.x, b.z),
      z: b.z,
      hp: BARREL_DEF.hp,
      maxHp: BARREL_DEF.hp,
      radius: BARREL_DEF.radius,
      height: BARREL_DEF.height,
      exploded: false,
      fuseActive: false,
      fuseTimer: 0,
    }));

    // Hydrate pickups + key beacons
    this.pickups = [];
    for (let i = 0; i < secData.pickups.length; i++) {
      const p = secData.pickups[i];
      const def = PICKUP_DEFS[p.type];
      if (!def) continue;
      this.pickups.push({
        id: this._nextEntityId++,
        type: p.type,
        category: def.category,
        keyId: def.keyId || null,
        x: p.x,
        y: this._getGroundElevation(p.x, p.z),
        z: p.z,
        radius: def.radius,
        color: def.color,
        accent: def.accent,
        label: def.label,
        collected: false,
        dropped: false,
      });
    }
    for (let i = 0; i < secData.keys.length; i++) {
      const k = secData.keys[i];
      const def = PICKUP_DEFS[k.id];
      if (!def) continue;
      this.pickups.push({
        id: this._nextEntityId++,
        type: k.id,
        category: def.category,
        keyId: def.keyId,
        x: k.x,
        y: this._getGroundElevation(k.x, k.z),
        z: k.z,
        radius: def.radius,
        color: k.color || def.color,
        accent: def.accent,
        label: def.label,
        collected: false,
        dropped: false,
      });
    }

    // Hydrate jump pads
    this.jumpPads = secData.jumpPads.map((jp) => ({
      x: jp.x,
      y: this._getGroundElevation(jp.x, jp.z),
      z: jp.z,
      vx: finiteOr(jp.vx, 0),
      vy: finiteOr(jp.vy, PLAYER_DEFAULTS.jumpPadVelocity),
      vz: finiteOr(jp.vz, 0),
    }));

    // Hydrate portal
    this.portal = {
      x: secData.portal.x,
      y: this._getGroundElevation(secData.portal.x, secData.portal.z),
      z: secData.portal.z,
      radius: 2.0,
      unlocked: false,
    };

    // Hydrate enemies
    this.enemies = [];
    for (let i = 0; i < secData.enemySpawns.length; i++) {
      const s = secData.enemySpawns[i];
      const enemy = this._spawnEnemy(s.type, s.x, s.z, Boolean(s.isElite), false);
      if (enemy && enemy.isBoss) {
        this._pendingEvents.push({
          type: 'boss_spawn',
          id: enemy.id,
          bossType: enemy.type,
          enemyType: enemy.type,
          name: enemy.name,
          x: enemy.x,
          y: enemy.y,
          z: enemy.z,
          hp: enemy.hp,
          maxHp: enemy.maxHp,
          sectorNum: this.sectorNum,
        });
      }
    }
    this.sectorEnemiesTotal = this.enemies.length;

    this._markExploredAroundPlayer();
    this._recomputeDerivedPlayerStats();
  }

  _spawnEnemy(type, x, z, isElite = false, isSummoned = false) {
    const def = Object.hasOwn(ENEMY_DEFS, type) ? ENEMY_DEFS[type] : ENEMY_DEFS.trooper;
    const mut = this._getMutatorEffects();
    const sec = this.sectorNum;

    const hpScale =
      (1 + (sec - 1) * DIFFICULTY_SCALING.hpPerSector) *
      (isElite ? DIFFICULTY_SCALING.eliteHpMult : 1) *
      (mut.enemyHpMult ?? 1);
    const dmgScale =
      Math.min(DIFFICULTY_SCALING.maxDamageScale, 1 + (sec - 1) * DIFFICULTY_SCALING.damagePerSector) *
      (isElite ? DIFFICULTY_SCALING.eliteDamageMult : 1) *
      (mut.enemyDamageMult ?? 1);
    const spdScale =
      Math.min(DIFFICULTY_SCALING.maxSpeedScale, 1 + (sec - 1) * DIFFICULTY_SCALING.speedPerSector) *
      (mut.enemySpeedMult ?? 1);

    const maxHp = Math.max(1, Math.round(def.hp * hpScale));
    const scale = isElite ? DIFFICULTY_SCALING.eliteScale : 1.0;
    const radius = isElite ? Math.min(def.radius * 1.08, 1.95) : def.radius;
    const floorY = this._getGroundElevation(x, z);
    const spawnY = def.flying ? floorY + def.hoverHeight : floorY;
    const yaw = Math.atan2(-(this.player.x - x), -(this.player.z - z));

    const enemy = {
      id: this._nextEntityId++,
      type: def.id,
      name: def.name,
      isBoss: Boolean(def.isBoss),
      isElite: Boolean(isElite),
      isSummoned: Boolean(isSummoned),
      x,
      y: spawnY,
      z,
      vx: 0,
      vz: 0,
      knockVx: 0,
      knockVz: 0,
      yaw,
      radius,
      height: def.height,
      scale,
      flying: Boolean(def.flying),
      hoverHeight: def.hoverHeight,
      hp: maxHp,
      maxHp,
      damage: Math.max(1, Math.round(def.damage * dmgScale)),
      speed: def.speed * spdScale,
      score: Math.round(def.score * (isElite ? DIFFICULTY_SCALING.eliteScoreMult : 1)),
      alerted: isSummoned,
      state: isSummoned ? 'chase' : 'idle',
      cooldownTimer: 0.25 + this.combatRng() * 0.4,
      telegraphTimer: 0,
      telegraphDuration: def.telegraph,
      staggerTimer: 0,
      lungeTimer: 0,
      lungeHitDone: false,
      lungeDirX: 0,
      lungeDirZ: 0,
      hitFlash: 0,
      strafeDir: this.combatRng() < 0.5 ? 1 : -1,
      strafeSwitchTimer: 1.2 + this.combatRng() * 1.4,
      lastSeenX: this.player.x,
      lastSeenZ: this.player.z,
      hasLastSeen: isSummoned,
      phase: 1,
      shieldHp: 0,
      shieldMaxHp: 0,
      shieldTimer: 0,
      summonWavesUsed: 0,
      summonCooldown: 6.0,
      barragePattern: 0,
      aegisSparkCd: 0,
      dead: false,
    };
    this.enemies.push(enemy);
    return enemy;
  }

  _markExploredAroundPlayer() {
    if (!this.sector || !this.exploredCells) return;
    const cs = this.sector.cellSize;
    const pcx = Math.floor(this.player.x / cs);
    const pcz = Math.floor(this.player.z / cs);
    const r = 3;
    const minX = Math.max(0, pcx - r);
    const maxX = Math.min(this.sector.width - 1, pcx + r);
    const minZ = Math.max(0, pcz - r);
    const maxZ = Math.min(this.sector.height - 1, pcz + r);
    for (let cz = minZ; cz <= maxZ; cz++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const dx = cx - pcx;
        const dz = cz - pcz;
        if (dx * dx + dz * dz <= 9) {
          this.exploredCells[cz][cx] = true;
        }
      }
    }
  }

  _awardScore(basePoints) {
    const mut = this._getMutatorEffects();
    const scavStacks = this._getModStacks('ammo_scavenger');
    const mult =
      (mut.scoreMult ?? 1) * (1 + scavStacks * MOD_DEFS.ammo_scavenger.effects.scoreMult);
    const pts = Math.max(0, Math.round(basePoints * mult));
    this.score = Math.min(SCORING.maxScore, this.score + pts);
    return pts;
  }

  _calcCoins(baseCoins) {
    const mult = (1 + this.upgrades.greed * 0.25) * (1 + this.petPerks.coinBonus);
    const coins = Math.min(SCORING.maxCoinPayoutPerSync, Math.max(0, Math.round(baseCoins * mult)));
    this.coinsEarned += coins;
    return coins;
  }

  _calcXp(baseXp) {
    const mult = 1 + this.petPerks.xpBonus;
    const xp = Math.max(0, Math.round(baseXp * mult));
    this.xpEarned += xp;
    return xp;
  }

  applyModChoice(index) {
    if (this.status !== 'draft') return false;
    if (!Number.isInteger(index) || index < 0 || index >= this.modChoices.length) {
      return false;
    }

    const choice = this.modChoices[index];
    const modDef = Object.hasOwn(MOD_DEFS, choice.id) ? MOD_DEFS[choice.id] : null;
    if (!modDef) return false;

    const newStacks = Math.min(modDef.maxStacks, this._getModStacks(modDef.id) + 1);
    this.activeMods[modDef.id] = newStacks;
    this.modChoices = [];

    this._recomputeDerivedPlayerStats();
    if (modDef.effects?.instantHeal) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + modDef.effects.instantHeal);
    }
    if (modDef.effects?.instantArmor) {
      this.player.armor = Math.min(
        this.player.maxArmor,
        this.player.armor + modDef.effects.instantArmor
      );
    }

    this.sectorNum += 1;
    this._pendingEvents.push({
      type: 'mod_select',
      modId: modDef.id,
      index,
      stacks: newStacks,
      sectorNum: this.sectorNum,
    });

    this._loadSector(this.sectorNum);
    this.status = 'playing';
    return true;
  }

  _rollModChoices() {
    const available = [];
    for (let i = 0; i < MOD_LIST.length; i++) {
      const m = MOD_LIST[i];
      if (this._getModStacks(m.id) < m.maxStacks) {
        available.push(m);
      }
    }
    for (let i = available.length - 1; i > 0; i--) {
      const j = Math.floor(this.combatRng() * (i + 1));
      const tmp = available[i];
      available[i] = available[j];
      available[j] = tmp;
    }
    const count = Math.min(3, available.length);
    const choices = [];
    for (let i = 0; i < count; i++) {
      choices.push(cloneModChoice(available[i], this._getModStacks(available[i].id)));
    }
    return choices;
  }

  step(dt, rawInput = {}) {
    const numDt = finiteOr(dt, 0);
    if (numDt <= 0) return [];
    const stepDt = Math.min(numDt, MAX_STEP_DT);
    const input = sanitizeInput(rawInput);

    if (this.status === 'draft') {
      if (input.useModChoice !== null) {
        this.applyModChoice(input.useModChoice);
        const drained = this._pendingEvents.splice(0, this._pendingEvents.length);
        return drained;
      }
      return [];
    }

    if (this.status !== 'playing') {
      return [];
    }

    const events = this._pendingEvents.splice(0, this._pendingEvents.length);

    this.elapsedSec += stepDt;
    this.sectorTimeSec += stepDt;

    // Combo decay
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - stepDt);
      if (this.comboTimer === 0) {
        this.combo = SCORING.comboMin;
      }
    }

    // Power-up orb durations
    const buffs = this.player.buffs;
    if (buffs.overdrive > 0) buffs.overdrive = Math.max(0, buffs.overdrive - stepDt);
    if (buffs.turbo > 0) buffs.turbo = Math.max(0, buffs.turbo - stepDt);
    if (buffs.aegis > 0) buffs.aegis = Math.max(0, buffs.aegis - stepDt);

    this._recomputeDerivedPlayerStats();

    // Energy backup floor regeneration
    if (this.player.ammo.energy < PISTOL_BACKUP.ammoFloor) {
      this.player.energyRegenTimer += stepDt;
      while (this.player.energyRegenTimer >= PISTOL_BACKUP.regenInterval) {
        this.player.energyRegenTimer -= PISTOL_BACKUP.regenInterval;
        this.player.ammo.energy = Math.min(
          PISTOL_BACKUP.ammoFloor,
          this.player.ammo.energy + PISTOL_BACKUP.regenAmount
        );
      }
    } else {
      this.player.energyRegenTimer = 0;
    }

    // Player movement, dash, jump, jump pads, wall-sliding collision
    this._stepPlayerKinematics(stepDt, input, events);
    this._markExploredAroundPlayer();

    // Weapon switching & firing
    const shotInfo = this._stepPlayerWeapon(stepDt, input, events);

    // Barrel chain fuse updates
    if (this.status === 'playing') {
      this._stepBarrels(stepDt, events);
    }

    // Enemy AI, telegraphs, boss phases, summons, movement, separation
    if (this.status === 'playing') {
      this._stepEnemies(stepDt, shotInfo, events);
    }

    // Projectiles (player rockets & enemy bolts)
    if (this.status === 'playing') {
      this._stepProjectiles(stepDt, events);
    }

    // Pickups, orbs, keys
    if (this.status === 'playing') {
      this._stepPickups(events);
    }

    // Portal unlock & entry
    if (this.status === 'playing') {
      this._updatePortalUnlock(events);
      this._checkPortalEntry(events);
    }

    // Prune dead enemies so internal list stays compact
    this.enemies = this.enemies.filter((e) => !e.dead && e.hp > 0);
    this.pickups = this.pickups.filter((p) => !p.collected);
    this.barrels = this.barrels.filter((b) => !b.exploded);

    return events;
  }

  _stepPlayerKinematics(dt, input, events) {
    const p = this.player;
    const mut = this._getMutatorEffects();

    p.yaw += input.yawDelta;
    p.pitch = clamp(p.pitch + input.pitchDelta, -PLAYER_DEFAULTS.maxPitch, PLAYER_DEFAULTS.maxPitch);

    const sinY = Math.sin(p.yaw);
    const cosY = Math.cos(p.yaw);
    const fwdX = -sinY;
    const fwdZ = -cosY;
    const rightX = cosY;
    const rightZ = -sinY;

    let wx = fwdX * input.moveForward + rightX * input.moveStrafe;
    let wz = fwdZ * input.moveForward + rightZ * input.moveStrafe;
    const wLen = Math.hypot(wx, wz);
    if (wLen > 1) {
      wx /= wLen;
      wz /= wLen;
    }

    p.dashCd = Math.max(0, p.dashCd - dt);
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.jumpPadCd = Math.max(0, p.jumpPadCd - dt);

    if (input.dash && p.dashCd <= 0 && p.dashTimer <= 0) {
      const dashLen = Math.hypot(wx, wz);
      if (dashLen > 0.05) {
        p.dashDirX = wx / dashLen;
        p.dashDirZ = wz / dashLen;
      } else {
        p.dashDirX = fwdX;
        p.dashDirZ = fwdZ;
      }
      p.dashTimer = PLAYER_DEFAULTS.dashDuration;
      p.dashCd = p.dashMaxCd;
      p.invulnTimer = Math.max(p.invulnTimer, PLAYER_DEFAULTS.dashDuration);
      p.vx = p.dashDirX * PLAYER_DEFAULTS.dashSpeed;
      p.vz = p.dashDirZ * PLAYER_DEFAULTS.dashSpeed;
      events.push({ type: 'dash', x: p.x, y: p.y, z: p.z, vx: p.vx, vz: p.vz });
    }

    if (p.dashTimer > 0) {
      p.vx = p.dashDirX * PLAYER_DEFAULTS.dashSpeed;
      p.vz = p.dashDirZ * PLAYER_DEFAULTS.dashSpeed;
    } else if (p.grounded) {
      const accel = Math.min(1, PLAYER_DEFAULTS.groundAccel * dt);
      p.vx += (wx * p.moveSpeed - p.vx) * accel;
      p.vz += (wz * p.moveSpeed - p.vz) * accel;
    } else if (wLen > 1e-6) {
      const airAccel = Math.min(1, PLAYER_DEFAULTS.airAccel * dt);
      p.vx += (wx * p.moveSpeed - p.vx) * airAccel;
      p.vz += (wz * p.moveSpeed - p.vz) * airAccel;
    } else {
      const coastDrag = Math.max(0, 1 - 1.2 * dt);
      p.vx *= coastDrag;
      p.vz *= coastDrag;
    }

    const prevX = p.x;
    const prevZ = p.z;
    const prevY = p.y;
    const groundBefore = this._getGroundElevation(p.x, p.z);
    const stepAllow = p.grounded ? MAX_STEP_HEIGHT : AIR_STEP_HEIGHT;
    const maxReachable = Math.max(
      p.y + stepAllow,
      groundBefore + (p.grounded ? 0 : MAX_STEP_HEIGHT)
    );
    const candX = p.x + p.vx * dt;
    const candZ = p.z + p.vz * dt;
    const col = resolveCircleGridCollision(
      this._getPlayerCollisionGrid(maxReachable),
      candX,
      candZ,
      PLAYER_RADIUS,
      this.sector.cellSize
    );
    p.x = col.x;
    p.z = col.z;
    if (col.collided && p.dashTimer <= 0 && dt > 1e-6) {
      p.vx = (p.x - prevX) / dt;
      p.vz = (p.z - prevZ) / dt;
    }

    const groundAfterMove = this._getGroundElevation(p.x, p.z);

    // Jump Pad activation
    if (p.jumpPadCd <= 0) {
      for (let i = 0; i < this.jumpPads.length; i++) {
        const pad = this.jumpPads[i];
        const dist = Math.hypot(p.x - pad.x, p.z - pad.z);
        if (dist <= 1.55 && p.y <= groundAfterMove + 0.75) {
          p.vx = pad.vx;
          p.vz = pad.vz;
          p.vy = pad.vy ?? PLAYER_DEFAULTS.jumpPadVelocity;
          p.grounded = false;
          p.jumpPadCd = 0.35;
          events.push({ type: 'jump', viaPad: true, isPad: true, x: p.x, y: p.y, z: p.z });
          break;
        }
      }
    }

    // Standard Jump
    if (input.jump && p.grounded) {
      const jumpMult = mut.jumpMult ?? 1;
      p.vy = PLAYER_DEFAULTS.jumpVelocity * jumpMult;
      p.grounded = false;
      events.push({ type: 'jump', viaPad: false, isPad: false, x: p.x, y: p.y, z: p.z });
    }

    // Gravity & Ground Clamp
    const gravMult = mut.gravityMult ?? 1;
    p.vy -= PLAYER_DEFAULTS.gravity * gravMult * dt;
    p.y += p.vy * dt;

    const groundAfter = this._getPlayerSupportElevation(p.x, p.z, prevY, maxReachable);
    if (p.y <= groundAfter) {
      p.y = groundAfter;
      p.vy = 0;
      p.grounded = true;
    } else {
      p.grounded = false;
    }
  }

  _stepPlayerWeapon(dt, input, events) {
    const p = this.player;
    const mut = this._getMutatorEffects();

    if (
      input.switchSlot >= 1 &&
      input.switchSlot <= 5 &&
      p.weaponsUnlocked[input.switchSlot - 1]
    ) {
      if (p.activeSlot !== input.switchSlot) {
        p.activeSlot = input.switchSlot;
      }
    }

    p.fireCd = Math.max(0, p.fireCd - dt);
    const weapon = WEAPONS_BY_SLOT[p.activeSlot] || WEAPONS.pistol;

    const wantsFire = input.fire;
    const triggerAllowed = weapon.auto ? wantsFire : (wantsFire && !p.prevFire);
    p.prevFire = wantsFire;

    if (!triggerAllowed || p.fireCd > 0) {
      return null;
    }

    let isEmergency = false;
    if (weapon.ammoType !== 'none') {
      if (p.ammo[weapon.ammoType] >= weapon.ammoCost) {
        p.ammo[weapon.ammoType] -= weapon.ammoCost;
      } else if (weapon.id === 'pistol' && PISTOL_BACKUP.allowFreeEmergencyShot) {
        isEmergency = true;
      } else {
        return null;
      }
    }

    const capStacks = this._getModStacks('rapid_capacitor');
    const fireRateMult =
      (1 + capStacks * MOD_DEFS.rapid_capacitor.effects.fireRateMult) *
      (p.buffs.overdrive > 0 ? 1.35 : 1);
    const turboCdMult = p.buffs.turbo > 0 ? ORB_DEFAULTS.turboCooldownMult : 1;
    p.fireCd = (weapon.cooldown / fireRateMult) * turboCdMult;

    const dmgStacks = this._getModStacks('overclock_barrel');
    const globalDamageMult =
      (1 + this.upgrades.damage * 0.12) *
      (1 + dmgStacks * MOD_DEFS.overclock_barrel.effects.damageMult) *
      (p.buffs.overdrive > 0 ? ORB_DEFAULTS.overdriveDamageMult : 1) *
      (mut.playerDamageMult ?? 1);

    const shotDamage =
      weapon.damage * globalDamageMult * (isEmergency ? PISTOL_BACKUP.emergencyDamageScale : 1);

    const sinY = Math.sin(p.yaw);
    const cosY = Math.cos(p.yaw);
    const cosP = Math.cos(p.pitch);
    const sinP = Math.sin(p.pitch);
    const aimX = -sinY * cosP;
    const aimY = sinP;
    const aimZ = -cosY * cosP;
    const eyeY = p.y + PLAYER_EYE_HEIGHT;

    const shootInsertIdx = events.length;
    let shootHitX = null;
    let shootHitY = null;
    let shootHitZ = null;
    let shootHitDist = 0;

    if (weapon.isMelee) {
      this._fireGauntlet(weapon, shotDamage, -sinY, -cosY, events);
      shootHitX = p.x - sinY * weapon.range;
      shootHitY = eyeY + aimY * weapon.range;
      shootHitZ = p.z - cosY * weapon.range;
      shootHitDist = weapon.range;
    } else if (weapon.hitscan) {
      const hitSummary = this._fireHitscanWeapon(
        weapon,
        shotDamage,
        p.x,
        eyeY,
        p.z,
        aimX,
        aimY,
        aimZ,
        events
      );
      shootHitX = hitSummary.hitX;
      shootHitY = hitSummary.hitY;
      shootHitZ = hitSummary.hitZ;
      shootHitDist = hitSummary.hitDist;
    } else {
      // Rocket Launcher projectile
      const spawnDist = 0.85;
      const sx = p.x + aimX * spawnDist;
      const sy = Math.max(0.25, eyeY - 0.15 + aimY * spawnDist);
      const sz = p.z + aimZ * spawnDist;
      const blastStacks = this._getModStacks('blast_radius');
      const effSplash =
        weapon.splashRadius *
        (1 + blastStacks * MOD_DEFS.blast_radius.effects.splashMult) *
        (mut.splashMult ?? 1);
      const blastDmg =
        shotDamage * (1 + blastStacks * MOD_DEFS.blast_radius.effects.blastDamageMult);

      this.projectiles.push({
        id: this._nextEntityId++,
        owner: 'player',
        fromPlayer: true,
        weaponId: weapon.id,
        kind: 'rocket',
        x: sx,
        y: sy,
        z: sz,
        vx: aimX * weapon.speed,
        vy: aimY * weapon.speed,
        vz: aimZ * weapon.speed,
        radius: weapon.projectileRadius,
        damage: blastDmg,
        splashRadius: effSplash,
        knockback: weapon.knockback,
        selfDamageScale: weapon.selfDamageScale,
        color: weapon.color,
        life: weapon.range / weapon.speed,
      });
    }

    events.splice(shootInsertIdx, 0, {
      type: 'shoot',
      weaponId: weapon.id,
      slot: weapon.slot,
      x: p.x,
      y: eyeY,
      z: p.z,
      dx: aimX,
      dy: aimY,
      dz: aimZ,
      hitX: shootHitX,
      hitY: shootHitY,
      hitZ: shootHitZ,
      hitDist: shootHitDist,
      emergency: isEmergency,
    });

    return {
      weaponId: weapon.id,
      noiseRadius: weapon.isMelee ? 12 : 26,
    };
  }

  _fireGauntlet(weapon, shotDamage, fwdX, fwdZ, events) {
    const p = this.player;
    const cleaveCos = Math.cos(weapon.arcRad ?? GAUNTLET_GLORY.cleaveArcRad);

    for (let i = 0; i < this.enemies.length; i++) {
      if (this.status !== 'playing') break;
      const e = this.enemies[i];
      if (e.dead || e.hp <= 0) continue;
      const dx = e.x - p.x;
      const dz = e.z - p.z;
      const dist2D = Math.hypot(dx, dz);
      if (dist2D > weapon.range + e.radius) continue;
      const eMidY = e.flying ? e.y : e.y + e.height * 0.5;
      const dy = Math.abs(eMidY - (p.y + PLAYER_EYE_HEIGHT * 0.6));
      if (dy > 3.2) continue;

      let dirX = fwdX;
      let dirZ = fwdZ;
      if (dist2D > 0.05) {
        dirX = dx / dist2D;
        dirZ = dz / dist2D;
        const dot = dirX * fwdX + dirZ * fwdZ;
        if (dot < cleaveCos && dist2D > e.radius + PLAYER_RADIUS * 0.6) continue;
      }

      if (!hasLineOfSight(this.sector.grid, p.x, p.z, e.x, e.z, this.sector.cellSize, false)) {
        continue;
      }

      this._damageEnemy(
        e,
        shotDamage,
        {
          weaponId: weapon.id,
          dirX,
          dirZ,
          knockback: weapon.knockback,
          isGloryEligible: true,
        },
        events
      );
    }

    for (let i = 0; i < this.barrels.length; i++) {
      if (this.status !== 'playing') break;
      const b = this.barrels[i];
      if (b.exploded) continue;
      const dx = b.x - p.x;
      const dz = b.z - p.z;
      const dist2D = Math.hypot(dx, dz);
      if (dist2D > weapon.range + b.radius) continue;
      if (dist2D > 0.05) {
        const dot = (dx / dist2D) * fwdX + (dz / dist2D) * fwdZ;
        if (dot < cleaveCos) continue;
      }
      if (!hasLineOfSight(this.sector.grid, p.x, p.z, b.x, b.z, this.sector.cellSize, false)) {
        continue;
      }
      this._damageBarrel(b, shotDamage, events);
    }
  }

  _castWorld3D(ox, oy, oz, dx, dy, dz, maxDist, pillarRadiusPad = 0) {
    const sector = this.sector;
    const cs = sector ? sector.cellSize : CELL_SIZE;
    const dirLen = Math.hypot(dx, dy, dz);
    if (!sector || !Number.isFinite(maxDist) || maxDist <= 0 || dirLen < 1e-12) {
      return {
        hit: false,
        dist: 0,
        x: ox,
        y: oy,
        z: oz,
        cellX: Math.floor(ox / cs),
        cellZ: Math.floor(oz / cs),
        surface: 'none',
      };
    }

    const ndx = dx / dirLen;
    const ndy = dy / dirLen;
    const ndz = dz / dirLen;
    const grid = sector.grid;
    const elevation = sector.elevation;
    const width = sector.width;
    const height = sector.height;

    const tSkyMax =
      ndy > 1e-6 && oy < SKY_CEILING_HEIGHT ? (SKY_CEILING_HEIGHT - oy) / ndy : Infinity;
    const tLimit = Math.min(maxDist, tSkyMax);

    const getSlabTop = (cx, cz) => {
      const cell = grid[cz][cx];
      if (cell === GRID_CELL.WALL) return Infinity;
      if (cell === GRID_CELL.PILLAR) return PILLAR_HEIGHT + pillarRadiusPad;
      if (cell === GRID_CELL.RAMP) {
        const raw = elevation?.[cz]?.[cx];
        return Number.isFinite(raw) && raw > 0 ? raw : RAMP_ELEVATION;
      }
      return 0;
    };

    // Pure vertical ray (dx === 0, dz === 0)
    if (Math.hypot(ndx, ndz) < 1e-9) {
      const cx = Math.floor(ox / cs);
      const cz = Math.floor(oz / cs);
      if (cx < 0 || cx >= width || cz < 0 || cz >= height) {
        return { hit: true, dist: 0, x: ox, y: oy, z: oz, cellX: cx, cellZ: cz, surface: 'wall' };
      }
      const slabTop = getSlabTop(cx, cz);
      if (slabTop === Infinity || oy <= slabTop + 1e-6) {
        return {
          hit: true,
          dist: 0,
          x: ox,
          y: Number.isFinite(slabTop) ? slabTop : oy,
          z: oz,
          cellX: cx,
          cellZ: cz,
          surface: slabTop === Infinity ? 'wall' : 'ground',
        };
      }
      if (ndy < -1e-6) {
        const tGround = (slabTop - oy) / ndy;
        if (tGround >= 0 && tGround <= tLimit) {
          return {
            hit: true,
            dist: tGround,
            x: ox,
            y: slabTop,
            z: oz,
            cellX: cx,
            cellZ: cz,
            surface: 'slab_top',
          };
        }
      }
      if (tSkyMax <= maxDist) {
        return {
          hit: true,
          dist: tSkyMax,
          x: ox,
          y: SKY_CEILING_HEIGHT,
          z: oz,
          cellX: cx,
          cellZ: cz,
          surface: 'ceiling',
        };
      }
      return {
        hit: false,
        dist: maxDist,
        x: ox,
        y: oy + ndy * maxDist,
        z: oz,
        cellX: cx,
        cellZ: cz,
        surface: 'none',
      };
    }

    let cx = Math.floor(ox / cs);
    let cz = Math.floor(oz / cs);
    let tCurr = 0;
    let sx = ox;
    let sz = oz;
    const maxW = width * cs;
    const maxH = height * cs;

    // Clip into grid AABB if ray origin is outside bounds
    if (cx < 0 || cx >= width || cz < 0 || cz >= height) {
      const tx1 = Math.abs(ndx) < 1e-12 ? (ox >= 0 && ox < maxW ? -Infinity : Infinity) : (0 - ox) / ndx;
      const tx2 = Math.abs(ndx) < 1e-12 ? (ox >= 0 && ox < maxW ? Infinity : -Infinity) : (maxW - ox) / ndx;
      const tz1 = Math.abs(ndz) < 1e-12 ? (oz >= 0 && oz < maxH ? -Infinity : Infinity) : (0 - oz) / ndz;
      const tz2 = Math.abs(ndz) < 1e-12 ? (oz >= 0 && oz < maxH ? Infinity : -Infinity) : (maxH - oz) / ndz;
      const tEnter = Math.max(0, Math.min(tx1, tx2), Math.min(tz1, tz2));
      const tExit = Math.min(tLimit, Math.max(tx1, tx2), Math.max(tz1, tz2));
      if (tEnter >= tExit - 1e-12) {
        if (tSkyMax <= maxDist) {
          return {
            hit: true,
            dist: tSkyMax,
            x: ox + ndx * tSkyMax,
            y: SKY_CEILING_HEIGHT,
            z: oz + ndz * tSkyMax,
            cellX: cx,
            cellZ: cz,
            surface: 'ceiling',
          };
        }
        return {
          hit: false,
          dist: maxDist,
          x: ox + ndx * maxDist,
          y: oy + ndy * maxDist,
          z: oz + ndz * maxDist,
          cellX: cx,
          cellZ: cz,
          surface: 'none',
        };
      }
      const tProbe = tEnter + Math.min(1e-7, (tExit - tEnter) * 0.5);
      sx = clamp(ox + ndx * tProbe, 0, maxW - 1e-9);
      sz = clamp(oz + ndz * tProbe, 0, maxH - 1e-9);
      cx = Math.min(width - 1, Math.floor(sx / cs));
      cz = Math.min(height - 1, Math.floor(sz / cs));
      tCurr = tProbe;
    }

    const stepX = Math.abs(ndx) < 1e-12 ? 0 : (ndx > 0 ? 1 : -1);
    const stepZ = Math.abs(ndz) < 1e-12 ? 0 : (ndz > 0 ? 1 : -1);
    const tDeltaX = stepX === 0 ? Infinity : cs / Math.abs(ndx);
    const tDeltaZ = stepZ === 0 ? Infinity : cs / Math.abs(ndz);
    let tMaxX =
      tCurr + (stepX === 0 ? Infinity : (stepX > 0 ? (cx + 1) * cs - sx : sx - cx * cs) / Math.abs(ndx));
    let tMaxZ =
      tCurr + (stepZ === 0 ? Infinity : (stepZ > 0 ? (cz + 1) * cs - sz : sz - cz * cs) / Math.abs(ndz));

    const maxSteps = width + height + 8;
    for (let i = 0; i < maxSteps; i++) {
      const tMin = Math.min(tMaxX, tMaxZ);
      const tCellExit = Math.min(tLimit, tMin);
      const slabTop = getSlabTop(cx, cz);
      const yCurr = oy + ndy * tCurr;

      if (slabTop === Infinity) {
        return {
          hit: true,
          dist: Math.min(tCurr, maxDist),
          x: ox + ndx * Math.min(tCurr, maxDist),
          y: clamp(yCurr, 0, SKY_CEILING_HEIGHT),
          z: oz + ndz * Math.min(tCurr, maxDist),
          cellX: cx,
          cellZ: cz,
          surface: 'wall',
        };
      }

      // Entry face hit (or started at/below slab in this cell)
      if (yCurr <= slabTop + 1e-4) {
        const hitY = tCurr === 0 ? slabTop : clamp(yCurr, 0, slabTop);
        return {
          hit: true,
          dist: Math.min(tCurr, maxDist),
          x: ox + ndx * Math.min(tCurr, maxDist),
          y: hitY,
          z: oz + ndz * Math.min(tCurr, maxDist),
          cellX: cx,
          cellZ: cz,
          surface: slabTop === 0 ? 'ground' : 'slab_side',
        };
      }

      // Descending ray hits top cap / floor surface inside [tCurr, tCellExit]
      if (ndy < -1e-6) {
        const tTop = (slabTop - oy) / ndy;
        if (tTop >= tCurr - 1e-7 && tTop <= tCellExit + 1e-7) {
          const tHit = clamp(tTop, tCurr, tCellExit);
          return {
            hit: true,
            dist: tHit,
            x: ox + ndx * tHit,
            y: slabTop,
            z: oz + ndz * tHit,
            cellX: cx,
            cellZ: cz,
            surface: 'slab_top',
          };
        }
      }

      if (tMin > tLimit + 1e-9) {
        if (tSkyMax <= maxDist) {
          return {
            hit: true,
            dist: tSkyMax,
            x: ox + ndx * tSkyMax,
            y: SKY_CEILING_HEIGHT,
            z: oz + ndz * tSkyMax,
            cellX: cx,
            cellZ: cz,
            surface: 'ceiling',
          };
        }
        return {
          hit: false,
          dist: maxDist,
          x: ox + ndx * maxDist,
          y: oy + ndy * maxDist,
          z: oz + ndz * maxDist,
          cellX: cx,
          cellZ: cz,
          surface: 'none',
        };
      }

      const tieEps = Math.min(1e-9, Math.max(1e-12, tMin * 1e-11));
      if (stepX !== 0 && stepZ !== 0 && Math.abs(tMaxX - tMaxZ) < tieEps) {
        const nx = cx + stepX;
        const nz = cz + stepZ;
        const yTie = oy + ndy * tMin;
        const blockX = nx < 0 || nx >= width || yTie <= getSlabTop(nx, cz) + 1e-4;
        const blockZ = nz < 0 || nz >= height || yTie <= getSlabTop(cx, nz) + 1e-4;
        if (blockX && blockZ) {
          const hitD = Math.min(tMin, maxDist);
          return {
            hit: true,
            dist: hitD,
            x: ox + ndx * hitD,
            y: clamp(yTie, 0, SKY_CEILING_HEIGHT),
            z: oz + ndz * hitD,
            cellX: nx,
            cellZ: cz,
            surface: 'corner',
          };
        }
        cx = nx;
        cz = nz;
        tMaxX += tDeltaX;
        tMaxZ += tDeltaZ;
        tCurr = tMin;
      } else if (tMaxX < tMaxZ) {
        cx += stepX;
        tCurr = tMaxX;
        tMaxX += tDeltaX;
      } else {
        cz += stepZ;
        tCurr = tMaxZ;
        tMaxZ += tDeltaZ;
      }

      if (cx < 0 || cx >= width || cz < 0 || cz >= height) {
        const hitD = Math.min(tCurr, maxDist);
        return {
          hit: true,
          dist: hitD,
          x: ox + ndx * hitD,
          y: clamp(oy + ndy * hitD, 0, SKY_CEILING_HEIGHT),
          z: oz + ndz * hitD,
          cellX: cx,
          cellZ: cz,
          surface: 'wall',
        };
      }
    }

    return {
      hit: false,
      dist: maxDist,
      x: ox + ndx * maxDist,
      y: oy + ndy * maxDist,
      z: oz + ndz * maxDist,
      cellX: cx,
      cellZ: cz,
      surface: 'none',
    };
  }

  _cast3DHits(ox, oy, oz, dx, dy, dz, maxDist) {
    const worldHit = this._castWorld3D(ox, oy, oz, dx, dy, dz, maxDist, 0);
    const envDist = worldHit.dist;
    const envHitX = worldHit.x;
    const envHitY = worldHit.y;
    const envHitZ = worldHit.z;

    let bestDist = envDist;
    let hitType = 'wall';
    let hitTarget = null;

    const testCylinder = (cx, cz, radius, yMin, yMax) => {
      const fx = ox - cx;
      const fz = oz - cz;
      const a = dx * dx + dz * dz;
      if (a < 1e-9) {
        if (fx * fx + fz * fz > radius * radius) return -1;
        if (oy >= yMin && oy <= yMax) return 0;
        if (dy > 1e-6 && oy < yMin) return (yMin - oy) / dy;
        if (dy < -1e-6 && oy > yMax) return (yMax - oy) / dy;
        return -1;
      }
      const b = 2 * (fx * dx + fz * dz);
      const c = fx * fx + fz * fz - radius * radius;
      const disc = b * b - 4 * a * c;
      if (disc < 0) return -1;
      const sqrtDisc = Math.sqrt(disc);
      const t0 = (-b - sqrtDisc) / (2 * a);
      const t1 = (-b + sqrtDisc) / (2 * a);
      const tEnter = t0 >= 0 ? t0 : (t1 >= 0 ? 0 : -1);
      if (tEnter < 0 || tEnter >= bestDist) return -1;
      const yAt = oy + dy * tEnter;
      if (yAt >= yMin - 0.18 && yAt <= yMax + 0.18) {
        return tEnter;
      }
      if (t1 > tEnter) {
        const yExit = oy + dy * t1;
        if ((yAt < yMin && yExit >= yMin) || (yAt > yMax && yExit <= yMax)) {
          const tCap = yAt < yMin ? (yMin - oy) / dy : (yMax - oy) / dy;
          if (tCap >= tEnter && tCap <= t1 && tCap < bestDist) {
            return tCap;
          }
        }
      }
      return -1;
    };

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.dead || e.hp <= 0) continue;
      const yMin = e.flying ? e.y - e.height * 0.5 : e.y;
      const yMax = e.flying ? e.y + e.height * 0.5 : e.y + e.height;
      const t = testCylinder(e.x, e.z, e.radius * 1.08, yMin, yMax);
      if (t >= 0 && t < bestDist) {
        bestDist = t;
        hitType = 'enemy';
        hitTarget = e;
      }
    }

    for (let i = 0; i < this.barrels.length; i++) {
      const b = this.barrels[i];
      if (b.exploded) continue;
      const t = testCylinder(b.x, b.z, b.radius, b.y, b.y + b.height);
      if (t >= 0 && t < bestDist) {
        bestDist = t;
        hitType = 'barrel';
        hitTarget = b;
      }
    }

    return {
      hitType,
      target: hitTarget,
      dist: bestDist,
      x: hitType === 'wall' ? envHitX : ox + dx * bestDist,
      y: hitType === 'wall' ? envHitY : oy + dy * bestDist,
      z: hitType === 'wall' ? envHitZ : oz + dz * bestDist,
    };
  }

  _fireHitscanWeapon(weapon, shotDamage, ox, oy, oz, aimX, aimY, aimZ, events) {
    const chokeStacks = this._getModStacks('scatter_choke');
    const pelletCount =
      weapon.id === 'shotgun'
        ? weapon.pellets + chokeStacks * MOD_DEFS.scatter_choke.effects.bonusPellets
        : weapon.pellets;
    const effSpread =
      weapon.spread *
      Math.max(0.2, 1 + chokeStacks * MOD_DEFS.scatter_choke.effects.spreadMult);

    // Orthonormal basis perpendicular to aim vector for clean 3D spread
    const upX = 0;
    const upY = 1;
    const upZ = 0;
    let rightX = aimY * upZ - aimZ * upY;
    let rightY = aimZ * upX - aimX * upZ;
    let rightZ = aimX * upY - aimY * upX;
    let rLen = Math.hypot(rightX, rightY, rightZ);
    if (rLen < 1e-6) {
      rightX = 1;
      rightY = 0;
      rightZ = 0;
      rLen = 1;
    }
    rightX /= rLen;
    rightY /= rLen;
    rightZ /= rLen;

    const orthoUpX = rightY * aimZ - rightZ * aimY;
    const orthoUpY = rightZ * aimX - rightX * aimZ;
    const orthoUpZ = rightX * aimY - rightY * aimX;

    const enemyHits = new Map();
    const barrelHits = new Map();
    let repHitX = ox + aimX * weapon.range;
    let repHitY = oy + aimY * weapon.range;
    let repHitZ = oz + aimZ * weapon.range;
    let repHitDist = weapon.range;

    for (let pIdx = 0; pIdx < pelletCount; pIdx++) {
      const jitterR = effSpread > 0 ? (this.combatRng() * 2 - 1) * effSpread : 0;
      const jitterU = effSpread > 0 ? (this.combatRng() * 2 - 1) * effSpread * 0.6 : 0;
      let rdx = aimX + rightX * jitterR + orthoUpX * jitterU;
      let rdy = aimY + rightY * jitterR + orthoUpY * jitterU;
      let rdz = aimZ + rightZ * jitterR + orthoUpZ * jitterU;
      const len = Math.hypot(rdx, rdy, rdz) || 1;
      rdx /= len;
      rdy /= len;
      rdz /= len;

      const res = this._cast3DHits(ox, oy, oz, rdx, rdy, rdz, weapon.range);
      if (pIdx === 0 || res.dist < repHitDist) {
        repHitX = res.x;
        repHitY = res.y;
        repHitZ = res.z;
        repHitDist = res.dist;
      }

      if (res.hitType === 'enemy' && res.target) {
        let dmg = shotDamage;
        if (weapon.falloffStart !== undefined && weapon.falloffMin !== undefined) {
          const t = clamp(
            (res.dist - weapon.falloffStart) / Math.max(1, weapon.range - weapon.falloffStart),
            0,
            1
          );
          const falloff = 1 - t * (1 - weapon.falloffMin);
          dmg *= falloff;
        }
        const entry = enemyHits.get(res.target) || { damage: 0, dirX: rdx, dirZ: rdz, count: 0 };
        entry.damage += dmg;
        entry.count += 1;
        enemyHits.set(res.target, entry);
      } else if (res.hitType === 'barrel' && res.target) {
        barrelHits.set(res.target, (barrelHits.get(res.target) || 0) + shotDamage);
      }
    }

    for (const [enemy, info] of enemyHits.entries()) {
      const kb =
        weapon.id === 'shotgun'
          ? (weapon.knockback * info.count) / Math.max(1, weapon.pellets)
          : weapon.knockback;
      this._damageEnemy(
        enemy,
        info.damage,
        {
          weaponId: weapon.id,
          dirX: info.dirX,
          dirZ: info.dirZ,
          knockback: kb,
          isGloryEligible: false,
        },
        events
      );
    }

    for (const [barrel, dmg] of barrelHits.entries()) {
      if (this.status !== 'playing') break;
      this._damageBarrel(barrel, dmg, events);
    }

    return { hitX: repHitX, hitY: repHitY, hitZ: repHitZ, hitDist: repHitDist };
  }

  _damageEnemy(enemy, rawAmount, opts, events) {
    if (!enemy || enemy.dead || enemy.hp <= 0) return { dealt: 0, killed: false };
    let dmg = Math.max(0, finiteOr(rawAmount, 0));
    if (dmg <= 0) return { dealt: 0, killed: false };

    const weaponId = opts.weaponId || 'unknown';
    const dirX = finiteOr(opts.dirX, 0);
    const dirZ = finiteOr(opts.dirZ, 0);
    const knockback = finiteOr(opts.knockback, 0);

    enemy.alerted = true;
    enemy.hasLastSeen = true;
    enemy.lastSeenX = this.player.x;
    enemy.lastSeenZ = this.player.z;
    if (enemy.state === 'idle') enemy.state = 'chase';

    // Boss Energy Shield absorbs first
    if (enemy.shieldHp > 0) {
      const absorbed = Math.min(enemy.shieldHp, dmg);
      enemy.shieldHp -= absorbed;
      dmg -= absorbed;
      if (enemy.shieldHp <= 0) {
        enemy.shieldHp = 0;
        enemy.shieldTimer = 0;
        enemy.staggerTimer = Math.max(enemy.staggerTimer, 0.6);
        enemy.state = 'stagger';
      }
    }

    enemy.hp = Math.max(0, enemy.hp - dmg);
    enemy.hitFlash = 1.0;

    const mass = enemy.isBoss
      ? 4.0
      : (enemy.type === 'baron' ? 1.8 : (enemy.type === 'cacodrone' ? 1.2 : 1.0));
    const kLen = Math.hypot(dirX, dirZ);
    if (knockback > 0 && kLen > 1e-6) {
      enemy.knockVx += (dirX / kLen) * (knockback / mass);
      enemy.knockVz += (dirZ / kLen) * (knockback / mass);
    }

    if (!enemy.isBoss && enemy.hp > 0 && (rawAmount >= enemy.maxHp * 0.28 || knockback >= 15)) {
      enemy.staggerTimer = Math.max(enemy.staggerTimer, 0.16);
      enemy.state = 'stagger';
      enemy.telegraphTimer = 0;
    }

    if (enemy.isBoss && enemy.phase === 1 && enemy.hp > 0) {
      const def = ENEMY_DEFS[enemy.type];
      if (enemy.hp <= enemy.maxHp * (def.phase2Threshold ?? 0.5)) {
        enemy.phase = 2;
        enemy.shieldMaxHp = Math.round(enemy.maxHp * 0.25);
        enemy.shieldHp = enemy.shieldMaxHp;
        enemy.shieldTimer = 6.0;
        enemy.summonCooldown = 0;
        events.push({
          type: 'boss_phase',
          id: enemy.id,
          phase: 2,
          shieldHp: enemy.shieldHp,
        });
      }
    }

    const killed = enemy.hp <= 0;
    events.push({
      type: 'hit',
      weaponId,
      enemyId: enemy.id,
      damage: Math.round(rawAmount),
      x: enemy.x,
      y: enemy.flying ? enemy.y : enemy.y + enemy.height * 0.6,
      z: enemy.z,
      killed,
    });

    if (killed) {
      this._handleEnemyDeath(
        enemy,
        { weaponId, isGlory: Boolean(opts.isGloryEligible && weaponId === 'gauntlet') },
        events
      );
    }

    return { dealt: Math.round(rawAmount), killed };
  }

  _handleEnemyDeath(enemy, { weaponId, isGlory }, events) {
    if (enemy.dead) return;
    enemy.dead = true;
    enemy.hp = 0;

    this.kills += 1;
    this.sectorKills += 1;

    if (this.comboTimer > 0) {
      this.combo = Math.min(SCORING.comboMax, this.combo + SCORING.comboStepKills);
    } else {
      this.combo = SCORING.comboMin;
    }
    this.comboTimer = SCORING.comboDecaySec;

    const killScore = this._awardScore(enemy.score * this.combo);
    const baseCoins = enemy.isBoss ? SCORING.coinsPerBossKill : SCORING.coinsPerKill;
    const coins = this._calcCoins(baseCoins);
    const xp = this._calcXp(SCORING.xpPerKill * (enemy.isBoss ? 5 : 1));

    // Glory Kill bonuses (Plasma Gauntlet)
    if (isGlory) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + GAUNTLET_GLORY.healOnKill);
      const armorGain = Math.round(
        GAUNTLET_GLORY.armorOnKill *
          (1 + this._getModStacks('aegis_weave') * MOD_DEFS.aegis_weave.effects.armorGainMult)
      );
      this.player.armor = Math.min(this.player.maxArmor, this.player.armor + armorGain);
      const energyGain = Math.round(
        GAUNTLET_GLORY.energyOnKill *
          (1 + this._getModStacks('ammo_scavenger') * MOD_DEFS.ammo_scavenger.effects.ammoGainMult)
      );
      this.player.ammo.energy = Math.min(
        AMMO_CONFIG.energy.max,
        this.player.ammo.energy + energyGain
      );
    }

    // Siphon Core (vampiric_core): +4 HP on kill (+6 extra on Gauntlet) per stack
    const vampStacks = this._getModStacks('vampiric_core');
    if (vampStacks > 0) {
      const perStack = MOD_DEFS.vampiric_core.effects.killHeal + (isGlory ? 6 : 0);
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + vampStacks * perStack);
    }

    events.push({
      type: 'kill',
      enemyId: enemy.id,
      enemyType: enemy.type,
      isElite: enemy.isElite,
      isBoss: enemy.isBoss,
      weaponId,
      isGlory,
      score: killScore,
      combo: this.combo,
      coins,
      xp,
      x: enemy.x,
      y: enemy.y,
      z: enemy.z,
    });

    if (enemy.isBoss) {
      events.push({
        type: 'boss_defeat',
        id: enemy.id,
        bossType: enemy.type,
        name: enemy.name,
        sectorNum: this.sectorNum,
      });
      // Vaporize remaining summoned minions so boss death never leaves lingering adds
      for (let i = 0; i < this.enemies.length; i++) {
        const other = this.enemies[i];
        if (!other.dead && other.isSummoned) {
          other.dead = true;
          other.hp = 0;
        }
      }
      this._updatePortalUnlock(events);
    }

    this._maybeSpawnEnemyDrop(enemy);
  }

  _maybeSpawnEnemyDrop(enemy) {
    if (enemy.isSummoned) return;
    const activeCount = this.pickups.filter((p) => !p.collected).length;
    if (activeCount >= MAX_GROUND_PICKUPS) return;

    const def = ENEMY_DEFS[enemy.type];
    if (!def) return;
    const mut = this._getMutatorEffects();
    const chance = def.dropChance * (mut.ammoDropMult ? 1.25 : 1.0);
    if (!enemy.isBoss && !enemy.isElite && this.combatRng() >= chance) {
      return;
    }

    const p = this.player;
    const energyR = p.ammo.energy / AMMO_CONFIG.energy.max;
    const shellsR = p.ammo.shells / AMMO_CONFIG.shells.max;
    const rocketsR = p.ammo.rockets / AMMO_CONFIG.rockets.max;
    const hpR = p.hp / Math.max(1, p.maxHp);
    const armorR = p.armor / Math.max(1, p.maxArmor);

    let lowestAmmoType = 'energy';
    let lowestAmmoR = energyR;
    if (shellsR < lowestAmmoR) {
      lowestAmmoR = shellsR;
      lowestAmmoType = 'shells';
    }
    if (rocketsR < lowestAmmoR) {
      lowestAmmoR = rocketsR;
      lowestAmmoType = 'rockets';
    }

    let dropType;
    if (
      (p.ammo.shells <= 4 || p.ammo.energy <= 20 || p.ammo.rockets <= 0 || lowestAmmoR < 0.35) &&
      this.combatRng() < 0.72
    ) {
      dropType = lowestAmmoType;
    } else if (hpR < 0.55 && this.combatRng() < 0.65) {
      dropType = enemy.isBoss || enemy.isElite ? 'medkit' : 'stimpack';
    } else if (armorR < 0.4 && this.combatRng() < 0.5) {
      dropType = enemy.isBoss ? 'armor_vest' : 'armor_shard';
    } else {
      const table = def.dropTable;
      dropType = table[Math.floor(this.combatRng() * table.length)];
    }

    const pDef = PICKUP_DEFS[dropType];
    if (!pDef) return;
    const col = resolveCircleGridCollision(
      this.sector.grid,
      enemy.x,
      enemy.z,
      pDef.radius,
      this.sector.cellSize
    );
    this.pickups.push({
      id: this._nextEntityId++,
      type: dropType,
      category: pDef.category,
      keyId: null,
      x: col.x,
      y: this._getGroundElevation(col.x, col.z),
      z: col.z,
      radius: pDef.radius,
      color: pDef.color,
      accent: pDef.accent,
      label: pDef.label,
      collected: false,
      dropped: true,
    });
  }

  _damageBarrel(barrel, rawAmount, events) {
    if (!barrel || barrel.exploded) return;
    barrel.hp -= Math.max(0, finiteOr(rawAmount, 0));
    if (barrel.hp <= 0 && !barrel.fuseActive) {
      barrel.fuseActive = true;
      barrel.fuseTimer = 0;
      this._detonateBarrel(barrel, events);
    }
  }

  _stepBarrels(dt, events) {
    const due = [];
    for (let i = 0; i < this.barrels.length; i++) {
      const b = this.barrels[i];
      if (b.exploded || !b.fuseActive) continue;
      b.fuseTimer -= dt;
      if (b.fuseTimer <= 0) {
        due.push(b);
      }
    }
    for (let i = 0; i < due.length; i++) {
      if (this.status !== 'playing') break;
      this._detonateBarrel(due[i], events);
    }
  }

  _detonateBarrel(barrel, events) {
    if (!barrel || barrel.exploded) return;
    barrel.exploded = true;
    barrel.fuseActive = false;
    barrel.hp = 0;

    const mut = this._getMutatorEffects();
    const blastStacks = this._getModStacks('blast_radius');
    const effRadius =
      BARREL_DEF.explosionRadius *
      (1 + blastStacks * MOD_DEFS.blast_radius.effects.splashMult) *
      (mut.splashMult ?? 1);
    const effDamage =
      BARREL_DEF.damage * (1 + blastStacks * MOD_DEFS.blast_radius.effects.blastDamageMult);

    let barrelKills = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.status !== 'playing') break;
      const e = this.enemies[i];
      if (e.dead || e.hp <= 0) continue;
      const dx = e.x - barrel.x;
      const dz = e.z - barrel.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= effRadius && Math.abs(e.y - barrel.y) <= effRadius) {
        const falloff = Math.max(0.25, 1 - dist / effRadius);
        const dirX = dist > 1e-5 ? dx / dist : 0;
        const dirZ = dist > 1e-5 ? dz / dist : 0;
        const res = this._damageEnemy(
          e,
          effDamage * falloff,
          {
            weaponId: 'barrel',
            dirX,
            dirZ,
            knockback: BARREL_DEF.knockback * falloff,
            isGloryEligible: false,
          },
          events
        );
        if (res.killed) barrelKills += 1;
      }
    }

    const scoreAwarded = this._awardScore(BARREL_DEF.score);
    events.push({
      type: 'barrel',
      id: barrel.id,
      x: barrel.x,
      y: barrel.y,
      z: barrel.z,
      radius: effRadius,
      damage: Math.round(effDamage),
      kills: barrelKills,
      score: scoreAwarded,
    });

    const pdx = this.player.x - barrel.x;
    const pdz = this.player.z - barrel.z;
    const pDist = Math.hypot(pdx, pdz);
    if (pDist <= effRadius && Math.abs(this.player.y - barrel.y) <= effRadius) {
      const falloff = Math.max(0.25, 1 - pDist / effRadius);
      const pDmg = Math.round(effDamage * falloff * BARREL_DEF.playerDamageScale);
      this.damagePlayer(pDmg, { sourceX: barrel.x, sourceZ: barrel.z, isSelf: false }, events);
    }

    if (this.status === 'playing') {
      for (let i = 0; i < this.barrels.length; i++) {
        const other = this.barrels[i];
        if (other.exploded || other.fuseActive) continue;
        const d = Math.hypot(other.x - barrel.x, other.z - barrel.z);
        if (d <= effRadius) {
          other.fuseActive = true;
          other.fuseTimer = BARREL_DEF.chainDelay;
        }
      }
    }
  }

  damagePlayer(rawAmount, options = {}, eventsOut = null) {
    if (this.status !== 'playing' || this.player.hp <= 0) return 0;
    const opts = normalizePlainObject(options);
    const { sourceX, sourceZ, isSelf = false, bypassIframes = false } = opts;
    if (!bypassIframes && this.player.invulnTimer > 0) return 0;

    let dmg = Math.max(0, finiteOr(rawAmount, 0));
    if (dmg <= 0) return 0;

    if (this.player.buffs.aegis > 0) {
      dmg *= 1 - ORB_DEFAULTS.aegisDamageReduction;
    }
    dmg = Math.round(dmg);
    if (dmg <= 0) return 0;

    const maxAbsorb = Math.round(dmg * PLAYER_DEFAULTS.armorAbsorbRatio);
    const armorAbsorbed = Math.min(this.player.armor, maxAbsorb);
    this.player.armor = Math.max(0, Math.round(this.player.armor - armorAbsorbed));
    const hpDamage = Math.max(0, dmg - armorAbsorbed);
    this.player.hp = Math.max(0, Math.round(this.player.hp - hpDamage));
    this.sectorDamageTaken = true;

    const dmgEvent = {
      type: 'damage',
      amount: dmg,
      hpDamage,
      armorAbsorbed,
      sourceX: finiteOr(sourceX, this.player.x),
      sourceZ: finiteOr(sourceZ, this.player.z),
      hp: this.player.hp,
      armor: this.player.armor,
      isSelf: Boolean(isSelf),
    };
    const out = Array.isArray(eventsOut) ? eventsOut : this._pendingEvents;
    out.push(dmgEvent);

    if (this.player.hp <= 0) {
      this.status = 'gameover';
      this.player.prevFire = false;
      const goEvent = {
        type: 'game_over',
        score: this.score,
        sectorNum: this.sectorNum,
        kills: this.kills,
        elapsedSec: this.elapsedSec,
        coinsEarned: this.coinsEarned,
        xpEarned: this.xpEarned,
      };
      out.push(goEvent);
    }

    return dmg;
  }

  _stepEnemies(dt, shotInfo, events) {
    const p = this.player;
    const mut = this._getMutatorEffects();
    const grid = this.sector.grid;
    const cs = this.sector.cellSize;

    for (let i = 0; i < this.enemies.length; i++) {
      if (this.status !== 'playing') break;
      const e = this.enemies[i];
      if (e.dead || e.hp <= 0) continue;
      const def = ENEMY_DEFS[e.type];
      if (!def) continue;

      e.hitFlash = Math.max(0, e.hitFlash - dt * 8.0);
      e.cooldownTimer = Math.max(0, e.cooldownTimer - dt);
      e.aegisSparkCd = Math.max(0, e.aegisSparkCd - dt);
      e.strafeSwitchTimer -= dt;
      if (e.strafeSwitchTimer <= 0) {
        e.strafeDir = -e.strafeDir;
        e.strafeSwitchTimer = 1.2 + this.combatRng() * 1.4;
      }

      if (e.shieldTimer > 0) {
        e.shieldTimer = Math.max(0, e.shieldTimer - dt);
        if (e.shieldTimer === 0 && e.shieldHp > 0) {
          e.shieldHp = 0;
        }
      }

      const dxP = p.x - e.x;
      const dzP = p.z - e.z;
      const distToPlayer = Math.hypot(dxP, dzP);
      const los = hasLineOfSight(grid, e.x, e.z, p.x, p.z, cs, false);

      // Aegis Orb contact spark knockback
      if (
        p.buffs.aegis > 0 &&
        e.aegisSparkCd <= 0 &&
        distToPlayer <= PLAYER_RADIUS + e.radius + AEGIS_SPARK_RADIUS_PAD &&
        Math.abs(p.y - e.y) <= e.height + 1.2
      ) {
        e.aegisSparkCd = AEGIS_SPARK_ICD;
        const kdx = distToPlayer > 1e-5 ? -dxP / distToPlayer : 0;
        const kdz = distToPlayer > 1e-5 ? -dzP / distToPlayer : 1;
        this._damageEnemy(
          e,
          AEGIS_SPARK_DAMAGE,
          {
            weaponId: 'aegis_spark',
            dirX: kdx,
            dirZ: kdz,
            knockback: AEGIS_SPARK_KNOCKBACK,
            isGloryEligible: false,
          },
          events
        );
        if (e.dead || e.hp <= 0) continue;
      }

      // Alert / Wake
      const wakeRange = e.isBoss ? 46 : 34;
      if (!e.alerted) {
        const heardShot = shotInfo !== null && distToPlayer <= shotInfo.noiseRadius;
        if ((los && distToPlayer <= wakeRange) || heardShot) {
          e.alerted = true;
          e.state = 'chase';
          e.lastSeenX = p.x;
          e.lastSeenZ = p.z;
          e.hasLastSeen = true;
        }
      }

      if (los) {
        e.lastSeenX = p.x;
        e.lastSeenZ = p.z;
        e.hasLastSeen = true;
        e.yaw = Math.atan2(-dxP, -dzP);
      }

      // Boss Phase 2 Minion Summons
      if (e.isBoss && e.phase === 2 && e.hp > 0) {
        e.summonCooldown -= dt;
        const activeMinions = this.enemies.filter(
          (other) => !other.dead && other.hp > 0 && other.isSummoned
        ).length;
        const aliveTotal = this.enemies.filter((other) => !other.dead && other.hp > 0).length;
        if (
          e.summonCooldown <= 0 &&
          e.summonWavesUsed < 3 &&
          this._bossTotalSummons < MAX_BOSS_TOTAL_SUMMONS &&
          activeMinions < MAX_BOSS_ACTIVE_MINIONS &&
          aliveTotal < MAX_TOTAL_ALIVE_ENEMIES
        ) {
          this._summonBossMinions(e, activeMinions, aliveTotal);
          e.summonWavesUsed += 1;
          e.summonCooldown = MINION_SUMMON_INTERVAL;
        }
      }

      // Stagger state
      if (e.staggerTimer > 0) {
        e.staggerTimer = Math.max(0, e.staggerTimer - dt);
        if (e.staggerTimer === 0) {
          e.state = 'chase';
        }
        this._integrateEnemyMotion(e, 0, 0, dt);
        continue;
      }

      // Lunge state (Glitch Hound melee dash)
      if (e.state === 'lunge') {
        e.lungeTimer -= dt;
        const rushSpeed = e.speed * 1.85;
        this._integrateEnemyMotion(e, e.lungeDirX * rushSpeed, e.lungeDirZ * rushSpeed, dt);
        const curDist = Math.hypot(p.x - e.x, p.z - e.z);
        if (
          !e.lungeHitDone &&
          curDist <= def.attackRange + PLAYER_RADIUS * 0.4 &&
          Math.abs(p.y - e.y) <= e.height + 0.8 &&
          hasLineOfSight(grid, e.x, e.z, p.x, p.z, cs, true)
        ) {
          e.lungeHitDone = true;
          this.damagePlayer(e.damage, { sourceX: e.x, sourceZ: e.z }, events);
        }
        if (e.lungeTimer <= 0) {
          e.state = 'chase';
        }
        continue;
      }

      // Telegraph windup
      if (e.state === 'telegraph') {
        if (los && distToPlayer > 1e-4) {
          e.yaw = Math.atan2(-dxP, -dzP);
        }
        const slowFactor = e.type === 'baron' || e.type === 'boss_titan' ? 0 : 0.2;
        const dirX = distToPlayer > 1e-5 ? dxP / distToPlayer : 0;
        const dirZ = distToPlayer > 1e-5 ? dzP / distToPlayer : 0;
        this._integrateEnemyMotion(
          e,
          dirX * e.speed * slowFactor,
          dirZ * e.speed * slowFactor,
          dt
        );
        e.telegraphTimer -= dt;
        if (e.telegraphTimer <= 0) {
          this._executeEnemyAttack(e, def, mut, events);
          if (e.state !== 'lunge') {
            e.state = 'chase';
          }
        }
        continue;
      }

      // Start telegraph if ready
      if (
        e.alerted &&
        e.cooldownTimer <= 0 &&
        distToPlayer <= def.attackRange &&
        (def.attackType === 'melee'
          ? hasLineOfSight(grid, e.x, e.z, p.x, p.z, cs, true)
          : los)
      ) {
        e.state = 'telegraph';
        const windupScale = e.isBoss && e.phase === 2 ? 0.85 : 1.0;
        e.telegraphDuration = def.telegraph * windupScale;
        e.telegraphTimer = e.telegraphDuration;
        events.push({
          type: 'enemy_telegraph',
          id: e.id,
          enemyId: e.id,
          enemyType: e.type,
          x: e.x,
          y: e.y,
          z: e.z,
        });
        this._integrateEnemyMotion(e, 0, 0, dt);
        continue;
      }

      // Idle vs Chase movement
      if (!e.alerted) {
        this._integrateEnemyMotion(e, 0, 0, dt);
        continue;
      }

      const targetX = los ? p.x : (e.hasLastSeen ? e.lastSeenX : e.x);
      const targetZ = los ? p.z : (e.hasLastSeen ? e.lastSeenZ : e.z);
      const tdx = targetX - e.x;
      const tdz = targetZ - e.z;
      const tDist = Math.hypot(tdx, tdz);

      let moveVx = 0;
      let moveVz = 0;
      if (tDist > 0.35) {
        let dirX = tdx / tDist;
        let dirZ = tdz / tDist;

        // Corner probe steering around walls & pillars when advancing toward target
        const isAdvancing =
          def.attackType === 'melee' ||
          !los ||
          (e.isBoss || e.type === 'baron'
            ? distToPlayer > def.preferredRange
            : distToPlayer > def.preferredRange + 2);
        if (isAdvancing && tDist > 0.5) {
          const ahead = castGridRay(grid, e.x, e.z, dirX, dirZ, Math.min(4.5, tDist), cs, true);
          if (ahead.hit && ahead.dist < 2.2 + e.radius) {
            const angles = [Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2];
            let bestClear = ahead.dist;
            let bestDx = dirX;
            let bestDz = dirZ;
            const baseAngle = Math.atan2(dirZ, dirX);
            for (let a = 0; a < angles.length; a++) {
              const ang = baseAngle + angles[a];
              const px = Math.cos(ang);
              const pz = Math.sin(ang);
              const probe = castGridRay(grid, e.x, e.z, px, pz, 4.5, cs, true);
              if (probe.dist > bestClear) {
                bestClear = probe.dist;
                bestDx = px;
                bestDz = pz;
              }
            }
            dirX = bestDx;
            dirZ = bestDz;
          }
        }

        if (def.attackType === 'melee') {
          moveVx = dirX * e.speed;
          moveVz = dirZ * e.speed;
        } else if (e.isBoss || e.type === 'baron') {
          const strafeX = -dirZ * e.strafeDir;
          const strafeZ = dirX * e.strafeDir;
          const fwdScale = distToPlayer > def.preferredRange ? 0.85 : 0.25;
          moveVx = (dirX * fwdScale + strafeX * 0.45) * e.speed;
          moveVz = (dirZ * fwdScale + strafeZ * 0.45) * e.speed;
        } else {
          const strafeX = -dirZ * e.strafeDir;
          const strafeZ = dirX * e.strafeDir;
          if (!los || distToPlayer > def.preferredRange + 2) {
            moveVx = (dirX * 0.85 + strafeX * 0.3) * e.speed;
            moveVz = (dirZ * 0.85 + strafeZ * 0.3) * e.speed;
          } else if (distToPlayer < def.preferredRange * 0.55) {
            moveVx = (-dirX * 0.55 + strafeX * 0.75) * e.speed;
            moveVz = (-dirZ * 0.55 + strafeZ * 0.75) * e.speed;
          } else {
            moveVx = strafeX * 0.75 * e.speed;
            moveVz = strafeZ * 0.75 * e.speed;
          }
        }

        if (!los) {
          e.yaw = Math.atan2(-dirX, -dirZ);
        }
      }

      const collided = this._integrateEnemyMotion(e, moveVx, moveVz, dt);
      if (collided) {
        e.strafeDir = -e.strafeDir;
      }
    }

    // Pairwise enemy separation & player overlap resolution
    if (this.status === 'playing') {
      this._separateEnemiesAndPlayer();
    }
  }

  _integrateEnemyMotion(e, moveVx, moveVz, dt) {
    const nx = e.x + (moveVx + e.knockVx) * dt;
    const nz = e.z + (moveVz + e.knockVz) * dt;
    const col = resolveCircleGridCollision(
      this.sector.grid,
      nx,
      nz,
      e.radius,
      this.sector.cellSize
    );
    e.x = col.x;
    e.z = col.z;
    e.vx = moveVx;
    e.vz = moveVz;

    const damp = Math.exp(-10 * dt);
    e.knockVx *= damp;
    e.knockVz *= damp;

    const floorY = this._getGroundElevation(e.x, e.z);
    if (e.flying) {
      const targetY = floorY + e.hoverHeight + Math.sin(this.elapsedSec * 2.4 + e.id) * 0.25;
      e.y += (targetY - e.y) * Math.min(1, 6 * dt);
    } else {
      e.y += (floorY - e.y) * Math.min(1, 14 * dt);
    }
    return col.collided;
  }

  _separateEnemiesAndPlayer() {
    const n = this.enemies.length;
    const grid = this.sector.grid;
    const cs = this.sector.cellSize;

    for (let i = 0; i < n; i++) {
      const a = this.enemies[i];
      if (a.dead || a.hp <= 0) continue;
      for (let j = i + 1; j < n; j++) {
        const b = this.enemies[j];
        if (b.dead || b.hp <= 0) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        const minDist = a.radius + b.radius + 0.3;
        if (dist < minDist) {
          const nx = dist > 1e-5 ? dx / dist : 1;
          const nz = dist > 1e-5 ? dz / dist : 0;
          const overlap = minDist - dist;
          const invMassA = a.isBoss ? 0.25 : (a.type === 'baron' ? 0.55 : 1.0);
          const invMassB = b.isBoss ? 0.25 : (b.type === 'baron' ? 0.55 : 1.0);
          const total = invMassA + invMassB;
          a.x -= nx * overlap * (invMassA / total);
          a.z -= nz * overlap * (invMassA / total);
          b.x += nx * overlap * (invMassB / total);
          b.z += nz * overlap * (invMassB / total);
        }
      }
    }

    for (let i = 0; i < n; i++) {
      const e = this.enemies[i];
      if (e.dead || e.hp <= 0) continue;
      const dx = e.x - this.player.x;
      const dz = e.z - this.player.z;
      const dist = Math.hypot(dx, dz);
      const minDist = PLAYER_RADIUS + e.radius;
      if (dist < minDist && Math.abs(this.player.y - e.y) < e.height) {
        const nx = dist > 1e-5 ? dx / dist : 0;
        const nz = dist > 1e-5 ? dz / dist : 1;
        const push = minDist - dist;
        if (e.isBoss) {
          const groundAtP = this._getGroundElevation(this.player.x, this.player.z);
          const stepAllowP = this.player.grounded ? MAX_STEP_HEIGHT : AIR_STEP_HEIGHT;
          const maxReachP = Math.max(
            this.player.y + stepAllowP,
            groundAtP + (this.player.grounded ? 0 : MAX_STEP_HEIGHT)
          );
          const pCol = resolveCircleGridCollision(
            this._getPlayerCollisionGrid(maxReachP),
            this.player.x - nx * push,
            this.player.z - nz * push,
            PLAYER_RADIUS,
            cs
          );
          this.player.x = pCol.x;
          this.player.z = pCol.z;
        } else {
          e.x += nx * push;
          e.z += nz * push;
        }
      }
      const col = resolveCircleGridCollision(grid, e.x, e.z, e.radius, cs);
      e.x = col.x;
      e.z = col.z;
    }
  }

  _summonBossMinions(boss, activeMinions, aliveTotal) {
    const canSpawn = Math.min(
      2,
      MAX_BOSS_ACTIVE_MINIONS - activeMinions,
      MAX_BOSS_TOTAL_SUMMONS - this._bossTotalSummons,
      MAX_TOTAL_ALIVE_ENEMIES - aliveTotal
    );
    if (canSpawn <= 0) return;

    const pool =
      this.sectorNum >= 6 && boss.type === 'boss_overlord'
        ? ['trooper', 'imp', 'cacodrone']
        : ['trooper', 'imp'];

    let spawned = 0;
    for (let attempt = 0; attempt < 24 && spawned < canSpawn; attempt++) {
      const angle = this.combatRng() * Math.PI * 2;
      const radius = 6 + this.combatRng() * 10;
      const tx = boss.x + Math.cos(angle) * radius;
      const tz = boss.z + Math.sin(angle) * radius;
      const cx = Math.floor(tx / this.sector.cellSize);
      const cz = Math.floor(tz / this.sector.cellSize);
      if (
        cx <= 0 ||
        cx >= this.sector.width - 1 ||
        cz <= 0 ||
        cz >= this.sector.height - 1
      ) {
        continue;
      }
      const cell = this.sector.grid[cz][cx];
      if (cell !== GRID_CELL.FLOOR && cell !== GRID_CELL.RAMP) continue;
      if (Math.hypot(tx - this.player.x, tz - this.player.z) < 6.0) continue;

      const minionType = pool[Math.floor(this.combatRng() * pool.length)];
      const mDef = ENEMY_DEFS[minionType];
      const check = resolveCircleGridCollision(
        this.sector.grid,
        tx,
        tz,
        mDef.radius,
        this.sector.cellSize
      );
      if (check.collided) continue;

      this._spawnEnemy(minionType, check.x, check.z, false, true);
      this._bossTotalSummons += 1;
      spawned += 1;
    }
  }

  _executeEnemyAttack(enemy, def, mutEffects, events) {
    const p = this.player;
    const ox = enemy.x;
    const rawOy = enemy.flying ? enemy.y + 0.1 : enemy.y + enemy.height * 0.58;
    const oy = Math.min(SKY_CEILING_HEIGHT - 0.5, rawOy);
    const oz = enemy.z;
    const tx = p.x;
    const ty = p.y + PLAYER_EYE_HEIGHT * 0.62;
    const tz = p.z;

    const dx = tx - ox;
    const dy = ty - oy;
    const dz = tz - oz;
    const dist3D = Math.hypot(dx, dy, dz) || 1;
    const baseDirX = dx / dist3D;
    const baseDirY = dy / dist3D;
    const baseDirZ = dz / dist3D;
    const projSpeed = def.projectileSpeed * (mutEffects.projectileSpeedMult ?? 1);

    const spawnBolt = (yawOffset) => {
      const cosA = Math.cos(yawOffset);
      const sinA = Math.sin(yawOffset);
      const rx = baseDirX * cosA - baseDirZ * sinA;
      const rz = baseDirX * sinA + baseDirZ * cosA;
      this.projectiles.push({
        id: this._nextEntityId++,
        owner: 'enemy',
        fromPlayer: false,
        weaponId: enemy.type,
        kind: 'enemy_bolt',
        x: ox,
        y: oy,
        z: oz,
        vx: rx * projSpeed,
        vy: baseDirY * projSpeed,
        vz: rz * projSpeed,
        radius: def.projectileRadius,
        damage: enemy.damage,
        splashRadius: 0,
        knockback: 0,
        selfDamageScale: 0,
        color: def.projectileColor,
        life: 4.5,
      });
    };

    if (def.attackType === 'melee') {
      const hLen = Math.hypot(dx, dz) || 1;
      enemy.state = 'lunge';
      enemy.lungeTimer = 0.26;
      enemy.lungeHitDone = false;
      enemy.lungeDirX = dx / hLen;
      enemy.lungeDirZ = dz / hLen;
      enemy.cooldownTimer = def.cooldown;
      return;
    }

    if (def.attackType === 'projectile') {
      const jitter = (this.combatRng() - 0.5) * def.projectileSpread;
      spawnBolt(jitter);
      enemy.cooldownTimer = def.cooldown;
      return;
    }

    if (def.attackType === 'spread') {
      const count = def.projectileCount || 3;
      const half = (count - 1) / 2;
      for (let i = 0; i < count; i++) {
        const offset = (i - half) * def.projectileSpread;
        spawnBolt(offset);
      }
      enemy.cooldownTimer = def.cooldown;
      return;
    }

    // Boss barrage patterns
    enemy.barragePattern = (enemy.barragePattern + 1) % 2;
    if (enemy.barragePattern === 0) {
      const count = enemy.phase === 2 ? def.projectileCount + 2 : def.projectileCount;
      const half = (count - 1) / 2;
      const step = count > 1 ? (def.projectileSpread * 2) / (count - 1) : 0;
      for (let i = 0; i < count; i++) {
        spawnBolt((i - half) * step);
      }
    } else if (enemy.phase === 1) {
      for (let i = -1; i <= 1; i++) {
        spawnBolt(i * 0.08);
      }
    } else if (enemy.type === 'boss_overlord') {
      for (let i = 0; i < 8; i++) {
        spawnBolt((i * Math.PI * 2) / 8);
      }
      spawnBolt(0);
    } else {
      for (let i = -2; i <= 2; i++) {
        spawnBolt(i * 0.11);
      }
      const dist2D = Math.hypot(dx, dz);
      const floorY = this._getGroundElevation(p.x, p.z);
      if (dist2D <= 8.5 && p.y <= floorY + 1.2) {
        this.damagePlayer(Math.round(enemy.damage * 0.85), { sourceX: enemy.x, sourceZ: enemy.z }, events);
        if (dist2D > 1e-4) {
          p.vx += (dx / dist2D) * 18.0;
          p.vz += (dz / dist2D) * 18.0;
        }
      }
    }

    enemy.cooldownTimer = def.cooldown * (enemy.phase === 2 ? 0.72 : 1.0);
  }

  _stepProjectiles(dt, events) {
    const surviving = [];

    for (let i = 0; i < this.projectiles.length; i++) {
      if (this.status !== 'playing') {
        surviving.push(...this.projectiles.slice(i));
        break;
      }
      const proj = this.projectiles[i];
      proj.life -= dt;
      if (proj.life <= 0) {
        if (proj.fromPlayer && proj.kind === 'rocket') {
          this._detonateRocket(proj, events);
        }
        continue;
      }

      const ox = proj.x;
      const oy = proj.y;
      const oz = proj.z;
      const nx = ox + proj.vx * dt;
      const ny = oy + proj.vy * dt;
      const nz = oz + proj.vz * dt;

      // 3D swept ray check against walls, pillars, ramps/decks, floor, and sky ceiling
      const stepDx = nx - ox;
      const stepDy = ny - oy;
      const stepDz = nz - oz;
      const stepDist = Math.hypot(stepDx, stepDy, stepDz);
      const worldStep = this._castWorld3D(ox, oy, oz, stepDx, stepDy, stepDz, stepDist, proj.radius);
      const hitWorld = worldStep.hit;
      const hitX = worldStep.x;
      const hitY = worldStep.y;
      const hitZ = worldStep.z;

      if (proj.fromPlayer) {
        let bestT = Infinity;
        let impactedEntity = false;
        let impactX = hitX;
        let impactY = hitY;
        let impactZ = hitZ;

        // Test step segment against alive enemies & unexploded barrels
        const checkTargetHit = (tx, ty, tz, tr, th) => {
          const sx = hitX - ox;
          const sy = hitY - oy;
          const sz = hitZ - oz;
          const segLenSq3D = sx * sx + sy * sy + sz * sz;
          let t = 1;
          if (segLenSq3D > 1e-9) {
            const segLenSq2D = sx * sx + sz * sz;
            if (segLenSq2D > 1e-9) {
              t = clamp(((tx - ox) * sx + (tz - oz) * sz) / segLenSq2D, 0, 1);
            } else if (Math.abs(sy) > 1e-9) {
              t = clamp((ty + th * 0.5 - oy) / sy, 0, 1);
            } else {
              t = 0;
            }
          }
          const px = ox + sx * t;
          const pz = oz + sz * t;
          const py = oy + sy * t;
          const d2D = Math.hypot(tx - px, tz - pz);
          if (d2D <= tr + proj.radius && py >= ty - proj.radius && py <= ty + th + proj.radius) {
            return { hit: true, t, x: px, y: py, z: pz };
          }
          return { hit: false, t: Infinity };
        };

        for (let eIdx = 0; eIdx < this.enemies.length; eIdx++) {
          const e = this.enemies[eIdx];
          if (e.dead || e.hp <= 0) continue;
          const eBaseY = e.flying ? e.y - e.height * 0.5 : e.y;
          const chk = checkTargetHit(e.x, eBaseY, e.z, e.radius, e.height);
          if (chk.hit && chk.t < bestT) {
            bestT = chk.t;
            impactedEntity = true;
            impactX = chk.x;
            impactY = chk.y;
            impactZ = chk.z;
          }
        }

        for (let bIdx = 0; bIdx < this.barrels.length; bIdx++) {
          const b = this.barrels[bIdx];
          if (b.exploded) continue;
          const chk = checkTargetHit(b.x, b.y, b.z, b.radius, b.height);
          if (chk.hit && chk.t < bestT) {
            bestT = chk.t;
            impactedEntity = true;
            impactX = chk.x;
            impactY = chk.y;
            impactZ = chk.z;
          }
        }

        if (impactedEntity || hitWorld) {
          proj.x = impactX;
          proj.y = impactY;
          proj.z = impactZ;
          this._detonateRocket(proj, events);
          continue;
        }
      } else {
        // Enemy projectile vs Player
        const p = this.player;
        const sx = hitX - ox;
        const sy = hitY - oy;
        const sz = hitZ - oz;
        const segLenSq = sx * sx + sz * sz;
        let t = 1;
        if (segLenSq > 1e-9) {
          t = clamp(((p.x - ox) * sx + (p.z - oz) * sz) / segLenSq, 0, 1);
        } else if (Math.abs(sy) > 1e-9) {
          t = clamp((p.y + PLAYER_HEIGHT * 0.5 - oy) / sy, 0, 1);
        }
        const px = ox + sx * t;
        const pz = oz + sz * t;
        const py = oy + sy * t;
        const d2D = Math.hypot(p.x - px, p.z - pz);
        if (
          d2D <= proj.radius + PLAYER_RADIUS &&
          py >= p.y - 0.1 &&
          py <= p.y + PLAYER_HEIGHT
        ) {
          this.damagePlayer(proj.damage, { sourceX: ox, sourceZ: oz }, events);
          continue;
        }

        if (hitWorld) {
          continue;
        }
      }

      proj.x = nx;
      proj.y = ny;
      proj.z = nz;
      surviving.push(proj);
    }

    this.projectiles = surviving;
  }

  _detonateRocket(proj, events) {
    const rx = proj.x;
    const ry = proj.y;
    const rz = proj.z;
    const effSplash = proj.splashRadius;
    const blastDmg = proj.damage;

    for (let i = 0; i < this.enemies.length; i++) {
      if (this.status !== 'playing') break;
      const e = this.enemies[i];
      if (e.dead || e.hp <= 0) continue;
      const dx = e.x - rx;
      const dz = e.z - rz;
      const eCenterY = e.flying ? e.y : e.y + e.height * 0.5;
      const dy = eCenterY - ry;
      const dist = Math.hypot(dx, dy, dz);
      const horizDist = Math.hypot(dx, dz);
      const effDist = Math.min(dist, horizDist + Math.max(0, Math.abs(dy) - e.height * 0.5));
      if (effDist <= effSplash + e.radius) {
        const falloff = 1 - 0.7 * clamp(effDist / Math.max(0.1, effSplash), 0, 1);
        const dirX = horizDist > 1e-5 ? dx / horizDist : 0;
        const dirZ = horizDist > 1e-5 ? dz / horizDist : 0;
        this._damageEnemy(
          e,
          blastDmg * falloff,
          {
            weaponId: 'rocket',
            dirX,
            dirZ,
            knockback: proj.knockback * falloff,
            isGloryEligible: false,
          },
          events
        );
      }
    }

    events.push({
      type: 'explosion',
      kind: 'rocket',
      weaponId: 'rocket',
      source: 'rocket',
      x: rx,
      y: ry,
      z: rz,
      radius: effSplash,
    });

    for (let i = 0; i < this.barrels.length; i++) {
      if (this.status !== 'playing') break;
      const b = this.barrels[i];
      if (b.exploded) continue;
      const d = Math.hypot(b.x - rx, b.z - rz);
      if (d <= effSplash + b.radius && Math.abs(b.y - ry) <= effSplash + b.height) {
        const falloff = 1 - 0.7 * clamp(d / Math.max(0.1, effSplash), 0, 1);
        this._damageBarrel(b, blastDmg * falloff, events);
      }
    }

    // Capped self-damage
    if (this.status === 'playing') {
      const p = this.player;
      const pdx = p.x - rx;
      const pdz = p.z - rz;
      const dp = Math.hypot(pdx, pdz);
      if (dp <= effSplash && Math.abs(p.y + PLAYER_EYE_HEIGHT * 0.5 - ry) <= effSplash + 1.5) {
        const falloff = 1 - 0.7 * clamp(dp / Math.max(0.1, effSplash), 0, 1);
        const rawSelf = blastDmg * falloff * (proj.selfDamageScale ?? WEAPONS.rocket.selfDamageScale);
        const cappedSelf = Math.min(35, Math.round(rawSelf));
        this.damagePlayer(cappedSelf, { sourceX: rx, sourceZ: rz, isSelf: true }, events);
      }
    }
  }

  _stepPickups(events) {
    const p = this.player;
    const mut = this._getMutatorEffects();
    const scavStacks = this._getModStacks('ammo_scavenger');
    const aegisStacks = this._getModStacks('aegis_weave');
    const pickupRadius =
      PLAYER_DEFAULTS.pickupRadius *
      (1 + scavStacks * MOD_DEFS.ammo_scavenger.effects.pickupRadiusMult);

    for (let i = 0; i < this.pickups.length; i++) {
      const item = this.pickups[i];
      if (item.collected) continue;
      const dist = Math.hypot(p.x - item.x, p.z - item.z);
      if (dist > pickupRadius + item.radius * 0.25) continue;
      if (Math.abs(p.y - item.y) > 2.8) continue;

      const def = PICKUP_DEFS[item.type];
      if (!def) continue;

      if (def.category === 'health') {
        if (p.hp >= p.maxHp) continue;
        const before = p.hp;
        p.hp = Math.min(p.maxHp, p.hp + def.amount);
        item.collected = true;
        this._awardScore(def.score);
        events.push({
          type: 'pickup',
          pickupType: item.type,
          category: def.category,
          label: def.label,
          amount: p.hp - before,
          x: item.x,
          y: item.y,
          z: item.z,
        });
      } else if (def.category === 'armor') {
        if (p.armor >= p.maxArmor) continue;
        const before = p.armor;
        const gain = Math.round(
          def.amount * (1 + aegisStacks * MOD_DEFS.aegis_weave.effects.armorGainMult)
        );
        p.armor = Math.min(p.maxArmor, p.armor + gain);
        item.collected = true;
        this._awardScore(def.score);
        events.push({
          type: 'pickup',
          pickupType: item.type,
          category: def.category,
          label: def.label,
          amount: p.armor - before,
          x: item.x,
          y: item.y,
          z: item.z,
        });
      } else if (def.category === 'ammo') {
        const cap = AMMO_CONFIG[def.ammoType].max;
        if (p.ammo[def.ammoType] >= cap) continue;
        const before = p.ammo[def.ammoType];
        const gain = Math.round(
          def.amount *
            (1 + scavStacks * MOD_DEFS.ammo_scavenger.effects.ammoGainMult) *
            (mut.ammoDropMult ?? 1)
        );
        p.ammo[def.ammoType] = Math.min(cap, p.ammo[def.ammoType] + gain);
        item.collected = true;
        this._awardScore(def.score);
        events.push({
          type: 'pickup',
          pickupType: item.type,
          category: def.category,
          label: def.label,
          amount: p.ammo[def.ammoType] - before,
          x: item.x,
          y: item.y,
          z: item.z,
        });
      } else if (def.category === 'orb') {
        p.buffs[def.buffKey] = ORB_DEFAULTS.duration;
        if (def.buffKey === 'turbo') {
          p.dashCd = 0;
        }
        this._recomputeDerivedPlayerStats();
        item.collected = true;
        this._awardScore(def.score);
        events.push({
          type: 'pickup',
          pickupType: item.type,
          category: def.category,
          label: def.label,
          amount: ORB_DEFAULTS.duration,
          x: item.x,
          y: item.y,
          z: item.z,
        });
      } else if (def.category === 'key') {
        item.collected = true;
        p.keysCollected += 1;
        this._awardScore(def.score);
        this._updatePortalUnlock(events);
        events.push({
          type: 'key',
          id: item.type,
          keyId: def.keyId,
          color: item.color,
          keysCollected: p.keysCollected,
          keysRequired: p.keysRequired,
          portalUnlocked: this.portal.unlocked,
          x: item.x,
          y: item.y,
          z: item.z,
        });
      }
    }
  }

  _updatePortalUnlock(events) {
    if (this.portal.unlocked) return false;
    const bossAlive = this.enemies.some((e) => !e.dead && e.hp > 0 && e.isBoss);
    if (this.player.keysCollected >= this.player.keysRequired && !bossAlive) {
      this.portal.unlocked = true;
      events.push({
        type: 'portal',
        action: 'unlock',
        x: this.portal.x,
        y: this.portal.y,
        z: this.portal.z,
        sectorNum: this.sectorNum,
      });
      return true;
    }
    return false;
  }

  _checkPortalEntry(events) {
    if (!this.portal.unlocked) return;
    const d = Math.hypot(this.player.x - this.portal.x, this.player.z - this.portal.z);
    if (d > this.portal.radius || Math.abs(this.player.y - this.portal.y) > 3.0) {
      return;
    }

    const parLimit = SCORING.parTimeBaseSec + this.sectorNum * SCORING.parTimePerSectorSec;
    const noDamage = !this.sectorDamageTaken;
    const parTime = this.sectorTimeSec <= parLimit;
    const rawBonus =
      SCORING.sectorClearBase +
      (noDamage ? SCORING.noDamageBonus : 0) +
      (parTime ? SCORING.parTimeBonus : 0);

    const scoreBonus = this._awardScore(rawBonus);
    const coins = this._calcCoins(SCORING.coinsPerSectorClear);
    const xp = this._calcXp(SCORING.xpPerSectorClear);

    events.push({
      type: 'portal',
      action: 'enter',
      x: this.portal.x,
      y: this.portal.y,
      z: this.portal.z,
      sectorNum: this.sectorNum,
    });
    events.push({
      type: 'sector_clear',
      sectorNum: this.sectorNum,
      scoreBonus,
      noDamage,
      parTime,
      coins,
      xp,
    });

    const choices = this._rollModChoices();
    if (choices.length === 0) {
      // All 9 mods maxed out — auto-advance so endless runs never soft-lock
      this.modChoices = [];
      this.sectorNum += 1;
      this._loadSector(this.sectorNum);
      if (this._pendingEvents.length > 0) {
        events.push(...this._pendingEvents.splice(0, this._pendingEvents.length));
      }
    } else {
      this.modChoices = choices;
      this.status = 'draft';
      this.player.prevFire = false;
    }
  }

  getSectorData() {
    const s = this.sector;
    return {
      sectorNum: s.sectorNum,
      seed: s.seed,
      biomeId: s.biomeId,
      width: s.width,
      height: s.height,
      cellSize: s.cellSize,
      grid: cloneMatrix(s.grid),
      elevation: cloneMatrix(s.elevation),
      rooms: s.rooms.map((r) => ({ ...r })),
      spawn: { ...s.spawn },
      keys: s.keys.map((k) => ({ ...k })),
      portal: { ...s.portal },
      barrels: s.barrels.map((b) => ({ ...b })),
      jumpPads: s.jumpPads.map((jp) => ({ ...jp })),
      pickups: s.pickups.map((p) => ({ ...p })),
      enemySpawns: s.enemySpawns.map((es) => ({ ...es })),
      mutatorId: s.mutatorId,
    };
  }

  getSnapshot() {
    const p = this.player;
    let bossObj = null;
    const enemies = [];
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.dead || e.hp <= 0) continue;
      const snapEnemy = {
        id: e.id,
        type: e.type,
        name: e.name,
        x: e.x,
        y: e.y,
        z: e.z,
        yaw: e.yaw,
        hp: e.hp,
        maxHp: e.maxHp,
        radius: e.radius,
        height: e.height,
        scale: e.scale,
        flying: e.flying,
        isElite: e.isElite,
        isBoss: e.isBoss,
        isSummoned: e.isSummoned,
        state: e.state,
        hitFlash: e.hitFlash,
        telegraph: e.state === 'telegraph' ? e.telegraphTimer : 0,
        telegraphMax: e.telegraphDuration,
        phase: e.phase,
        shieldActive: e.shieldHp > 0,
        shieldHp: e.shieldHp,
        shieldMaxHp: e.shieldMaxHp,
      };
      enemies.push(snapEnemy);
      if (e.isBoss && !bossObj) {
        bossObj = {
          id: e.id,
          type: e.type,
          name: e.name,
          hp: e.hp,
          maxHp: e.maxHp,
          phase: e.phase,
          shieldActive: e.shieldHp > 0,
          shieldHp: e.shieldHp,
          shieldMaxHp: e.shieldMaxHp,
          x: e.x,
          y: e.y,
          z: e.z,
        };
      }
    }

    const projectiles = this.projectiles.map((pr) => ({
      id: pr.id,
      owner: pr.owner,
      fromPlayer: pr.fromPlayer,
      weaponId: pr.weaponId,
      kind: pr.kind,
      x: pr.x,
      y: pr.y,
      z: pr.z,
      vx: pr.vx,
      vy: pr.vy,
      vz: pr.vz,
      radius: pr.radius,
      color: pr.color,
      life: pr.life,
    }));

    const pickups = [];
    for (let i = 0; i < this.pickups.length; i++) {
      const pk = this.pickups[i];
      if (pk.collected) continue;
      pickups.push({
        id: pk.id,
        type: pk.type,
        category: pk.category,
        keyId: pk.keyId,
        x: pk.x,
        y: pk.y,
        z: pk.z,
        radius: pk.radius,
        color: pk.color,
        accent: pk.accent,
        label: pk.label,
      });
    }

    const barrels = [];
    for (let i = 0; i < this.barrels.length; i++) {
      const b = this.barrels[i];
      if (b.exploded) continue;
      barrels.push({
        id: b.id,
        x: b.x,
        y: b.y,
        z: b.z,
        hp: b.hp,
        maxHp: b.maxHp,
        radius: b.radius,
        height: b.height,
      });
    }

    return {
      status: this.status,
      mode: this.mode,
      seed: this.seed,
      sectorNum: this.sectorNum,
      biomeId: this.sector.biomeId,
      mutatorId: this.sector.mutatorId,
      width: this.sector.width,
      height: this.sector.height,
      cellSize: this.sector.cellSize,
      score: this.score,
      combo: this.combo,
      comboTimer: this.comboTimer,
      kills: this.kills,
      sectorKills: this.sectorKills,
      sectorEnemiesTotal: this.sectorEnemiesTotal,
      elapsedSec: this.elapsedSec,
      sectorTimeSec: this.sectorTimeSec,
      coinsEarned: this.coinsEarned,
      xpEarned: this.xpEarned,
      player: {
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: p.yaw,
        pitch: p.pitch,
        hp: p.hp,
        maxHp: p.maxHp,
        armor: p.armor,
        maxArmor: p.maxArmor,
        dashCd: p.dashCd,
        dashMaxCd: p.dashMaxCd,
        activeSlot: p.activeSlot,
        weaponsUnlocked: p.weaponsUnlocked.slice(),
        ammo: { ...p.ammo },
        buffs: { ...p.buffs },
        keysCollected: p.keysCollected,
        keysRequired: p.keysRequired,
        grounded: p.grounded,
        isDashing: p.dashTimer > 0,
        iframes: p.invulnTimer > 0,
        fireCd: p.fireCd,
        moveSpeed: p.moveSpeed,
      },
      modChoices:
        this.status === 'draft'
          ? this.modChoices.map((m) => ({ ...m, effects: { ...m.effects } }))
          : [],
      activeMods: { ...this.activeMods },
      enemies,
      projectiles,
      pickups,
      barrels,
      jumpPads: this.jumpPads.map((jp) => ({ ...jp })),
      portal: {
        x: this.portal.x,
        y: this.portal.y,
        z: this.portal.z,
        unlocked: this.portal.unlocked,
      },
      boss: bossObj,
      exploredCells: cloneMatrix(this.exploredCells),
      grid: cloneMatrix(this.sector.grid),
    };
  }
}
