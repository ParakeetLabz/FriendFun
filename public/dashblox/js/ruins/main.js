// Skyfall Ruins — Floating Ruins Roguelike Arena Entry Point.
import * as THREE from 'three';
import { requireSession, createEngine, createCameraJuice } from '../core/engine.js';
import { createAvatar } from '../game/avatar.js';
import { createControls } from '../game/controls.js';
import { createBody, stepBody } from '../game/physics.js';
import { getUpgrades, addCoins, awardXp, checkAutoBadges, updateChallengeProgress, recordWorldPlayed, completeStarterStep } from '../auth.js';
import { applyRealism, getRealism, setRealism, REALISM_PRESETS } from '../settings.js';
import { createMultiplayer } from '../multiplayer.js';
import { submitLeaderboardScore } from '../supabase.js';
import { createRuinsWorld } from './world.js';
import { WEAPONS, RELICS, buildWeaponMesh, createVFX } from './combat.js';
import { createVFX as createCoreVFX, flashEdgeVignette } from '../core/vfx.js';
import { createEntityManager, FORGE_COSTS } from './entities.js';
import { ruinsSfx, sfx, startAmbient, stopAmbient, haptic, hapticPattern } from '../core/audio.js';
import { initSecrets, discoverSecret } from '../core/secrets.js';

const session = requireSession();
recordWorldPlayed(session.username, 'ruins', 'Skyfall Ruins', 'ruins.html');
const engine = createEngine({ fov: 60, far: 800, exposure: 1.05 });
const { canvas, renderer, camera } = engine;
const camJuice = createCameraJuice(camera);

const world = createRuinsWorld();
applyRealism(renderer, world.sun, world.scene);
const vfx = createVFX(world.scene);
const coreVfx = createCoreVFX(world.scene);
const controls = createControls(canvas);

const equipped = (() => {
  try { return JSON.parse(localStorage.getItem(`bv_equipped_${session.username}`)) || {}; } catch { return {}; }
})();
const upgrades = getUpgrades(session.username);

// Player Avatar (with custom weapon mesh attached to right side)
const avatar = createAvatar(session.displayName, { ...session, equipped });
world.scene.add(avatar.group);

const elOnline = document.getElementById('hud-online');
const mp = createMultiplayer({
  roomId: 'skyfall-ruins',
  scene: world.scene,
  session,
  equipped,
  onPlayersChange(list) {
    if (elOnline) elOnline.textContent = `🟢 ${list.length + 1} Online`;
  },
  onEvent(payload) {
    if (payload?.type === 'relic_picked' && payload.data) {
      showBanner(`✨ ${payload.username} claimed ${payload.data.icon} ${payload.data.name}! (+12 Co-Op HP)`, 2.2);
      pState.hp = Math.min(pState.maxHp, pState.hp + 12);
    } else if (payload?.type === 'island_cleared' && payload.data) {
      showBanner(`⚔️ ${payload.username} reached Island ${payload.data.island}!`, 2.0);
    }
  },
});
let weaponMesh = null;
function equipRuinsWeapon(weaponId) {
  if (weaponMesh && weaponMesh.parent) weaponMesh.parent.remove(weaponMesh);
  weaponMesh = buildWeaponMesh(weaponId);
  weaponMesh.position.set(1.55, 2.35, 0.45);
  weaponMesh.rotation.x = Math.PI * 0.35;
  avatar.group.add(weaponMesh);
}

// Floating 3D-to-2D Combat Text
const floatLayer = document.getElementById('float-layer');
function spawnFloatText(worldPos, text, color = '#fff') {
  const v = worldPos.clone().project(camera);
  if (v.z > 1) return;
  const el = document.createElement('div');
  el.className = 'float-text';
  el.textContent = text;
  el.style.color = color;
  el.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`;
  el.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
  floatLayer.appendChild(el);
  setTimeout(() => el.remove(), 850);
}

const entities = createEntityManager({
  scene: world.scene,
  world,
  vfx,
  sfx: ruinsSfx,
  onFloatText: spawnFloatText,
});

// Run State
const bestKey = `bv_ruins_best_${session.username}`;
const _rawBestIsland = (() => {
  try { return Number(localStorage.getItem(bestKey)); } catch { return 0; }
})();
let bestIsland = Number.isFinite(_rawBestIsland) && _rawBestIsland >= 0 ? Math.floor(_rawBestIsland) : 0;
let runId = 0;

const run = {
  active: false,
  paused: true,
  island: 1,
  wave: 1,
  maxWaves: 2,
  shards: 25,
  dashBitzEarned: 0,
  kills: 0,
  ringOuts: 0,
  weapon: WEAPONS.greatsword,
  relics: new Set(),
  portalOpen: false,
};

const maxHp = 100 + (upgrades.health || 0) * 25;
const baseDmgMult = 1 + (upgrades.damage || 0) * 0.15;
const baseSpeedMult = 1 + (upgrades.speed || 0) * 0.08;

const body = createBody(0, 2, 10);
const pState = {
  hp: maxHp,
  maxHp,
  attackCd: 0,
  dodgeCd: 0,
  dodgeTimer: 0,
  dodgeDir: new THREE.Vector3(),
  invuln: 0,
  blocking: false,
  parryWindow: 0,
  parryCd: 0,
  charging: false,
  chargeAmt: 0,
  knockVel: new THREE.Vector3(),
};

let trauma = 0;
let hitstop = 0;
let slowMo = 0;
const addTrauma = (amt) => { trauma = Math.min(1, trauma + amt); };

// UI Elements
const elHpFill = document.getElementById('hud-hp-fill');
const elHpText = document.getElementById('hud-hp-text');
const elIsland = document.getElementById('hud-island');
const elBiome = document.getElementById('hud-biome');
const elWave = document.getElementById('hud-wave');
const elShards = document.getElementById('hud-shards');
const elCoins = document.getElementById('hud-coins');
const elBanner = document.getElementById('banner');
const elChargeWrap = document.getElementById('charge-wrap');
const elChargeFill = document.getElementById('charge-fill');
const elDodgeBadge = document.getElementById('badge-dodge');
const elParryBadge = document.getElementById('badge-parry');
const elRelicsBar = document.getElementById('relics-bar');
const forgeBtns = [...document.querySelectorAll('.forge-btn')];

function showBanner(msg, dur = 2.4) {
  elBanner.textContent = msg;
  elBanner.classList.add('show');
  clearTimeout(showBanner._t);
  showBanner._t = setTimeout(() => elBanner.classList.remove('show'), dur * 1000);
}

function updateHUD() {
  elHpFill.style.width = `${Math.max(0, (pState.hp / pState.maxHp) * 100)}%`;
  elHpText.textContent = `${Math.ceil(pState.hp)}/${pState.maxHp}`;
  elIsland.textContent = run.island;
  elBiome.textContent = world.biome.name;
  elWave.textContent = run.portalOpen ? 'PORTAL OPEN' : `Wave ${run.wave}/${run.maxWaves}`;
  elShards.textContent = run.shards;
  elCoins.textContent = `+${run.dashBitzEarned} DB`;

  elDodgeBadge.classList.toggle('ready', pState.dodgeCd <= 0);
  elDodgeBadge.textContent = pState.dodgeCd <= 0 ? 'DODGE READY' : `DODGE ${pState.dodgeCd.toFixed(1)}s`;
  elParryBadge.classList.toggle('active', pState.blocking || pState.parryWindow > 0);
  elParryBadge.textContent = pState.parryWindow > 0 ? 'PARRY WINDOW!' : pState.blocking ? 'GUARDING' : 'PARRY [RMB/F]';

  elChargeWrap.hidden = !pState.charging;
  if (pState.charging) elChargeFill.style.width = `${Math.min(100, pState.chargeAmt * 100)}%`;

  forgeBtns.forEach((btn) => {
    const cost = FORGE_COSTS[btn.dataset.forge];
    btn.classList.toggle('affordable', run.shards >= cost);
  });
}

function renderRelicsBar() {
  elRelicsBar.innerHTML = '';
  for (const id of run.relics) {
    const r = RELICS.find((x) => x.id === id);
    if (!r) continue;
    const chip = document.createElement('span');
    chip.className = 'relic-chip';
    chip.title = `${r.name}: ${r.desc}`;
    chip.textContent = `${r.icon} ${r.name}`;
    elRelicsBar.appendChild(chip);
  }
}

// Start Island & Waves
function spawnWave(island, wave) {
  const scale = 1 + (island - 1) * 0.22;
  const count = 3 + island + wave;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const r = 13 + Math.random() * 6;
    let type = 'sentinel';
    if (i % 4 === 1) type = 'caster';
    else if (i % 5 === 3 && island >= 1) type = 'juggernaut';
    entities.spawnEnemy(type, Math.cos(a) * r, 3, Math.sin(a) * r, scale);
  }
  if (wave === run.maxWaves && island % 2 === 0) {
    entities.spawnEnemy('rival', 0, 4, -14, scale * 1.1);
    showBanner(`ISLAND ${island} — RIVAL CHAMPION APPROACHES!`, 2.6);
  } else {
    showBanner(`ISLAND ${island}: ${world.biome.name.toUpperCase()} — WAVE ${wave}`, 2.0);
  }
}

function startIsland(islandNum) {
  run.island = islandNum;
  run.wave = 1;
  run.maxWaves = islandNum >= 3 ? 3 : 2;
  run.portalOpen = false;
  entities.clearAll();
  world.generateIsland(islandNum);
  body.pos.set(0, 2, 14);
  body.vel.set(0, 0, 0);
  pState.knockVel.set(0, 0, 0);
  if (run.relics.has('spirit_bond')) entities.summonSpirit(body.pos, true);
  spawnWave(islandNum, 1);
  if (islandNum > bestIsland) {
    bestIsland = islandNum;
    try { localStorage.setItem(bestKey, String(bestIsland)); } catch { /* ignore */ }
  }
}

// Combat Execution
function executeStrike(heavy = false) {
  const w = run.weapon;
  pState.attackCd = heavy ? w.cooldown * 1.25 : w.cooldown;
  avatar.swing();
  mp.sendEvent('swing', {});
  if (heavy) {
    ruinsSfx.chargedSlam();
    addTrauma(0.38);
    vfx.spawnRing(body.pos, w.color, w.range * 1.15, 0.36);
  } else {
    ruinsSfx.swing(w.id === 'gauntlets' ? 1.35 : w.id === 'hammer' ? 0.72 : 1.0);
    vfx.spawnSlash(body.pos, avatar.group.rotation.y, w.color, w.range * 0.85);
  }

  const fwd = new THREE.Vector3(Math.sin(avatar.group.rotation.y), 0, Math.cos(avatar.group.rotation.y));
  const kbMult = run.relics.has('titanic_force') ? 1.55 : 1.0;
  const dmg = Math.round((heavy ? w.heavyDmg : w.dmg) * baseDmgMult);
  const kbPow = (heavy ? w.heavyKnockback : w.knockback) * kbMult;
  const reach = heavy ? w.range * 1.35 : w.range;
  const arc = heavy && w.whirlwind ? Math.PI : heavy ? w.arc * 1.25 : w.arc;

  let hitAny = false;
  for (let i = entities.enemies.length - 1; i >= 0; i--) {
    const e = entities.enemies[i];
    const toE = e.body.pos.clone().sub(body.pos);
    const flat = toE.clone().setY(0);
    const dist = flat.length();
    if (dist > reach || Math.abs(toE.y) > 6) continue;

    if (dist > 0.1) {
      const angle = fwd.angleTo(flat.normalize());
      if (angle > arc) continue;
    }

    hitAny = true;
    if (heavy && run.relics.has('gravity_slam')) {
      e.body.pos.lerp(body.pos.clone().addScaledVector(fwd, 3), 0.45);
    }
    const kbDir = flat.lengthSq() > 0.01 ? flat.normalize() : fwd.clone();
    const kbVec = kbDir.multiplyScalar(kbPow);
    kbVec.y = heavy ? 22 : 8;

    e.state = 'stagger';
    e.stateTimer = heavy ? 0.55 : 0.25;
    vfx.spawnBurst(e.body.pos.clone().add(new THREE.Vector3(0, 2.5, 0)), w.color, heavy ? 14 : 7, heavy ? 20 : 12);

    const killed = entities.damageEnemy(e, dmg, kbVec);
    spawnFloatText(e.body.pos.clone().add(new THREE.Vector3(0, 5, 0)), `${dmg}${heavy ? '!' : ''}`, heavy ? '#facc15' : '#ffffff');
    if (killed) {
      onEnemyDefeated(6, e.body.pos);
      entities.enemies.splice(i, 1);
    }
  }

  if (hitAny) {
    ruinsSfx.hit(heavy);
    hitstop = heavy ? 0.075 : 0.032;
    addTrauma(heavy ? 0.25 : 0.1);
    if (heavy && run.relics.has('vampiric_edge')) {
      pState.hp = Math.min(pState.maxHp, pState.hp + 6);
      spawnFloatText(body.pos.clone().add(new THREE.Vector3(0, 5.5, 0)), '+6 HP', '#34d399');
    }
  }

  // Echo Strike relic
  if (heavy && run.relics.has('echo_strike')) {
    const snapPos = body.pos.clone();
    const activeRunId = runId;
    setTimeout(() => {
      if (runId !== activeRunId || !run.active || run.paused) return;
      vfx.spawnRing(snapPos, '#a855f7', reach * 1.1, 0.3);
      ruinsSfx.chargedSlam();
      for (let i = entities.enemies.length - 1; i >= 0; i--) {
        const e = entities.enemies[i];
        if (e.body.pos.distanceTo(snapPos) <= reach * 1.1) {
          const dir = e.body.pos.clone().sub(snapPos).setY(0).normalize();
          const k = entities.damageEnemy(e, Math.round(dmg * 0.55), dir.multiplyScalar(kbPow * 0.7));
          if (k) { onEnemyDefeated(6, e.body.pos); entities.enemies.splice(i, 1); }
        }
      }
    }, 350);
  }
}

function triggerDodge() {
  if (!run.active || run.paused || pState.dodgeCd > 0) return;
  const cdMult = run.relics.has('rapid_forge') ? 0.75 : 1.0;
  pState.dodgeCd = (run.weapon.id === 'gauntlets' ? 0.75 : 1.05) * cdMult;
  pState.dodgeTimer = 0.22;
  pState.invuln = 0.34;
  pState.charging = false;
  pState.chargeAmt = 0;

  const move = controls.moveVector(new THREE.Vector3());
  if (move.lengthSq() > 0.05) pState.dodgeDir.copy(move);
  else pState.dodgeDir.set(Math.sin(avatar.group.rotation.y), 0, Math.cos(avatar.group.rotation.y));

  ruinsSfx.dodge();
  vfx.spawnGhost(body.pos, run.weapon.color);

  if (run.relics.has('meteor_dodge')) {
    vfx.spawnRing(body.pos, '#fb923c', 8, 0.3);
    for (let i = entities.enemies.length - 1; i >= 0; i--) {
      const e = entities.enemies[i];
      if (e.body.pos.distanceTo(body.pos) < 8.5) {
        const kb = e.body.pos.clone().sub(body.pos).setY(0).normalize().multiplyScalar(38);
        kb.y = 14;
        if (entities.damageEnemy(e, 24, kb)) {
          onEnemyDefeated(6, e.body.pos);
          entities.enemies.splice(i, 1);
        }
      }
    }
  }
}

let ambientStarted = false;
function ensureAmbient() {
  if (!ambientStarted && !ruinsSfx.muted) {
    ambientStarted = startAmbient('ruins');
  }
}

function onEnemyDefeated(coins = 6, pos = null) {
  run.kills++;
  run.dashBitzEarned += coins;
  addCoins(session.username, coins);
  updateChallengeProgress(session.username, 'bot_kos', 1);
  const xp = 12;
  awardXp(session.username, xp);
  sfx.coin(Math.min(10, run.kills));
  hapticPattern('hit');
  camJuice.impact({ trauma: 0.24, fov: 3, stop: 0.035 });
  if (run.kills % 5 === 0) flashEdgeVignette('combo', 0.5);
  if (pos) coreVfx.sparkles(pos.clone().setY(pos.y + 2.5), '#fde047', 10, 10);
}

function tryForge(kind) {
  if (!run.active || run.paused) return;
  const cost = FORGE_COSTS[kind];
  if (run.shards < cost) {
    showBanner(`Need ${cost} Crystal Shards!`, 1.2);
    return;
  }
  if (kind === 'spirit') {
    run.shards -= cost;
    entities.summonSpirit(body.pos, run.relics.has('spirit_bond'));
    spawnFloatText(body.pos.clone().add(new THREE.Vector3(0, 6, 0)), 'SPIRIT SUMMONED!', '#34d399');
  } else if (entities.forgeStructure(kind, body.pos, avatar.group.rotation.y)) {
    run.shards -= cost;
  }
}

// Input Bindings
controls.onKey = (e) => {
  ruinsSfx.unlock();
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyQ') { triggerDodge(); return true; }
  if (e.code === 'KeyF' && !e.repeat) {
    pState.blocking = true;
    if (pState.parryCd <= 0) { pState.parryWindow = 0.28; pState.parryCd = 0.55; }
    return true;
  }
  if (e.code === 'KeyE' && !e.repeat && run.active && !run.paused && pState.attackCd <= 0) {
    pState.charging = true;
    pState.chargeAmt = 0;
    return true;
  }
  if (e.code === 'Digit1') { tryForge('monolith'); return true; }
  if (e.code === 'Digit2') { tryForge('launchpad'); return true; }
  if (e.code === 'Digit3') { tryForge('shrine'); return true; }
  if (e.code === 'Digit4') { tryForge('spirit'); return true; }
  if (e.code === 'KeyL') { controls.toggleShiftLock(); return true; }
  if ((e.code === 'Escape' || e.code === 'KeyP') && run.active && relicModal.hidden && gameoverModal.hidden && weaponModal.hidden) {
    if (!e.repeat) togglePause();
    return true;
  }
  if (e.code === 'KeyM') {
    const muted = ruinsSfx.toggleMute();
    document.getElementById('btn-mute').textContent = muted ? '🔇' : '🔊';
    return true;
  }
  return false;
};

window.addEventListener('keyup', (e) => {
  if (e.code === 'KeyF') pState.blocking = false;
  if (e.code === 'KeyE' && pState.charging) {
    const heavy = pState.chargeAmt >= 0.75;
    pState.charging = false;
    pState.chargeAmt = 0;
    if (run.active && !run.paused) executeStrike(heavy);
  }
});

let leftDownTime = 0;
canvas.addEventListener('mousedown', (e) => {
  ruinsSfx.unlock();
  if (!run.active || run.paused) return;
  if (e.button === 0 && pState.attackCd <= 0) {
    leftDownTime = performance.now();
    pState.charging = true;
    pState.chargeAmt = 0;
  } else if (e.button === 2) {
    pState.blocking = true;
    if (pState.parryCd <= 0) { pState.parryWindow = 0.28; pState.parryCd = 0.55; }
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0 && pState.charging) {
    const held = (performance.now() - leftDownTime) / 1000;
    const heavy = pState.chargeAmt >= 0.75 || held >= run.weapon.chargeTime;
    pState.charging = false;
    pState.chargeAmt = 0;
    if (run.active && !run.paused) executeStrike(heavy);
  } else if (e.button === 2) {
    pState.blocking = false;
  }
});

// Weapon Select & Relic Draft Modals
const weaponModal = document.getElementById('weapon-modal');
const weaponGrid = document.getElementById('weapon-grid');
const relicModal = document.getElementById('relic-modal');
const relicGrid = document.getElementById('relic-grid');
const pauseModal = document.getElementById('pause-modal');
const gameoverModal = document.getElementById('gameover-modal');

function togglePause() {
  if (!run.active) return;
  run.paused = !run.paused;
  pauseModal.hidden = !run.paused;
}

function openWeaponSelect() {
  run.active = false;
  run.paused = true;
  weaponGrid.innerHTML = '';
  Object.values(WEAPONS).forEach((w) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'choice-card';
    card.style.borderColor = w.color;
    card.innerHTML = `
      <div class="choice-tag" style="color:${w.color}">${w.tag}</div>
      <h3>${w.name}</h3>
      <p>${w.desc}</p>
      <div class="choice-stats">DMG ${w.dmg}/${w.heavyDmg} • KNOCK ${w.knockback}/${w.heavyKnockback}</div>
    `;
    card.onclick = () => {
      ruinsSfx.unlock();
      ruinsSfx.click();
      weaponModal.hidden = true;
      startNewRun(w.id);
    };
    weaponGrid.appendChild(card);
  });
  weaponModal.hidden = false;
}

function startNewRun(weaponId) {
  runId += 1;
  run.weapon = WEAPONS[weaponId] || WEAPONS.greatsword;
  equipRuinsWeapon(run.weapon.id);
  run.relics.clear();
  renderRelicsBar();
  run.shards = 25;
  run.dashBitzEarned = 0;
  run.kills = 0;
  run.ringOuts = 0;
  pState.hp = pState.maxHp;
  pState.attackCd = 0;
  pState.dodgeCd = 0;
  pState.blocking = false;
  pState.charging = false;
  hitstop = 0;
  slowMo = 0;
  trauma = 0;
  run.active = true;
  run.paused = false;
  startIsland(1);
}

function openRelicDraft() {
  run.paused = true;
  relicGrid.innerHTML = '';
  const pool = [...RELICS].sort(() => Math.random() - 0.5).slice(0, 3);
  pool.forEach((r) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'choice-card';
    card.style.borderColor = r.color;
    card.innerHTML = `
      <div class="choice-tag" style="color:${r.color}">${r.icon} RUNIC MUTATION</div>
      <h3>${r.name}</h3>
      <p>${r.desc}</p>
    `;
    card.onclick = () => {
      ruinsSfx.relic();
      sfx.reward();
      haptic(15);
      coreVfx.sparkles(body.pos.clone().setY(body.pos.y + 3), r.color || '#fde047', 14, 11);
      run.relics.add(r.id);
      renderRelicsBar();
      if (run.relics.size >= 3) discoverSecret('ruins_colossus');
      pState.hp = Math.min(pState.maxHp, pState.hp + 25);
      run.dashBitzEarned += 20;
      addCoins(session.username, 20);
      awardXp(session.username, 15);
      mp.sendEvent?.('relic_picked', { icon: r.icon, name: r.name });
      mp.sendEvent?.('island_cleared', { island: run.island + 1 });
      relicModal.hidden = true;
      run.paused = false;
      startIsland(run.island + 1);
    };
    relicGrid.appendChild(card);
  });
  relicModal.hidden = false;
}

function triggerGameOver() {
  run.active = false;
  run.paused = true;
  haptic(25);
  const totalScore = run.island * 1000 + run.kills * 25 + run.ringOuts * 40;
  submitLeaderboardScore('ruins', totalScore, null, session);
  mp.announceActivity?.(`${session.displayName} reached Island ${run.island} (${totalScore.toLocaleString()} pts) in Skyfall Ruins!`, '⚔️');
  completeStarterStep(session.username, 'play_game');
  checkAutoBadges(session.username, { botKos: run.kills });
  document.getElementById('go-stats').textContent =
    `Reached Island ${run.island} (Best: ${bestIsland}) • ${run.kills} Defeated • ${run.ringOuts} Ring-Outs • +${run.dashBitzEarned} DashBitz`;
  gameoverModal.hidden = false;
  updateChallengeProgress(session.username, 'coins', run.dashBitzEarned);
}

document.getElementById('btn-retry').onclick = () => { gameoverModal.hidden = true; openWeaponSelect(); };
document.getElementById('btn-resume').onclick = () => togglePause();
const btnRealism = document.getElementById('btn-realism-cycle');
const order = ['low', 'medium', 'high', 'ultra'];
const syncRealismBtn = () => { btnRealism.textContent = `✨ Realism: ${REALISM_PRESETS[getRealism()].label}`; };
syncRealismBtn();
btnRealism.onclick = () => {
  const next = order[(order.indexOf(getRealism()) + 1) % order.length];
  setRealism(next);
  applyRealism(renderer, world.sun, world.scene);
  syncRealismBtn();
};
document.getElementById('btn-restart-run').onclick = () => { pauseModal.hidden = true; openWeaponSelect(); };
document.getElementById('btn-pause-home').onclick = () => { location.href = 'home.html'; };
document.getElementById('btn-leave').onclick = () => { location.href = 'home.html'; };
document.getElementById('btn-go-home').onclick = () => { location.href = 'home.html'; };
const btnMute = document.getElementById('btn-mute');
btnMute.textContent = ruinsSfx.muted ? '🔇' : '🔊';
btnMute.onclick = () => {
  const m = ruinsSfx.toggleMute();
  btnMute.textContent = m ? '🔇' : '🔊';
  if (m) { stopAmbient(); ambientStarted = false; }
  else ensureAmbient();
};
forgeBtns.forEach((b) => {
  b.onclick = () => tryForge(b.dataset.forge);
});

// Initialize
openWeaponSelect();
document.getElementById('loading').classList.add('hide');

window.addEventListener('dashblox:coop-boost', (e) => {
  const sender = e.detail?.sender || 'A friend';
  pState.hp = Math.min(pState.maxHp, pState.hp + 30);
  run.shards += 25;
  showBanner(`⚡ ${sender} sent you +30 HP & +25 Runic Shards!`, 2.4);
});

// Main Loop
let last = performance.now();
const moveVec = new THREE.Vector3();
const _camTarget = new THREE.Vector3();

function loop(now) {
  requestAnimationFrame(loop);
  if (document.hidden) { last = now; return; }
  const rawDt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;

  if (hitstop > 0) {
    hitstop -= rawDt;
    renderer.render(world.scene, camera);
    return;
  }

  const timeScale = slowMo > 0 ? 0.35 : 1.0;
  if (slowMo > 0) slowMo -= rawDt;
  const dt = rawDt * timeScale;
  const t = now / 1000;

  world.update(dt, t);
  vfx.update(dt);
  coreVfx.update(dt);
  ensureAmbient();

  if (run.active && !run.paused) {
    pState.attackCd = Math.max(0, pState.attackCd - dt);
    pState.dodgeCd = Math.max(0, pState.dodgeCd - dt);
    pState.invuln = Math.max(0, pState.invuln - dt);
    pState.parryWindow = Math.max(0, pState.parryWindow - dt);
    pState.parryCd = Math.max(0, pState.parryCd - dt);
    pState.knockVel.multiplyScalar(Math.exp(-7 * dt));

    if (pState.charging) {
      const rate = run.relics.has('rapid_forge') ? 1.25 : 1.0;
      pState.chargeAmt = Math.min(1, pState.chargeAmt + (dt / run.weapon.chargeTime) * rate);
    }

    if (pState.dodgeTimer > 0) {
      pState.dodgeTimer -= dt;
      body.pos.addScaledVector(pState.dodgeDir, 44 * dt);
      if (Math.random() < 0.45) vfx.spawnGhost(body.pos, run.weapon.color);
    } else {
      controls.moveVector(moveVec);
      const speedMod = baseSpeedMult * (pState.blocking ? 0.55 : pState.charging ? 0.72 : 1.0);
      const res = stepBody(body, world.parts, dt, moveVec, controls.jumpHeld(), { speedMult: speedMod });
      if (res.jumped) ruinsSfx.jump();
      if (res.landed) { ruinsSfx.land(); avatar.land(); }
    }

    body.pos.x += pState.knockVel.x * dt;
    body.pos.z += pState.knockVel.z * dt;

    if (moveVec.lengthSq() > 0.05 && pState.dodgeTimer <= 0) {
      const targetYaw = Math.atan2(moveVec.x, moveVec.z);
      let diff = targetYaw - avatar.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      avatar.group.rotation.y += diff * Math.min(1, 16 * dt);
    }

    avatar.group.position.copy(body.pos);
    const animState = !body.grounded ? (body.vel.y > 0 ? 'jump' : 'fall') : moveVec.lengthSq() > 0.05 ? 'walk' : 'idle';
    avatar.animate(animState, Math.hypot(body.vel.x, body.vel.z), dt);

    // Fall into abyss -> respawn on island with HP penalty
    if (body.pos.y < -22) {
      pState.hp -= 25;
      ruinsSfx.hurt();
      addTrauma(0.45);
      body.pos.set(0, 6, 12);
      body.vel.set(0, 0, 0);
      pState.knockVel.set(0, 0, 0);
      spawnFloatText(body.pos.clone().add(new THREE.Vector3(0, 5, 0)), '-25 ABYSS', '#ef4444');
    }

    // Update Enemies, Shards, Projectiles, Forged Structures & Spirit
    entities.update({
      dt,
      t,
      playerBody: body,
      playerState: pState,
      onPlayerHit(dmg, kb, blocked) {
        const finalDmg = blocked ? Math.round(dmg * 0.25) : dmg;
        pState.hp -= finalDmg;
        pState.knockVel.add(blocked ? kb.multiplyScalar(0.35) : kb);
        if (blocked) {
          ruinsSfx.block();
          spawnFloatText(body.pos.clone().add(new THREE.Vector3(0, 5, 0)), `BLOCK -${finalDmg}`, '#94a3b8');
        } else {
          ruinsSfx.hurt();
          addTrauma(0.35);
          spawnFloatText(body.pos.clone().add(new THREE.Vector3(0, 5, 0)), `-${finalDmg}`, '#ef4444');
        }
      },
      onPerfectParry(enemy) {
        ruinsSfx.parry();
        hitstop = 0.095;
        slowMo = 0.28;
        addTrauma(0.3);
        vfx.spawnRing(body.pos, '#facc15', 11, 0.35);
        vfx.spawnBurst(enemy.body.pos.clone().add(new THREE.Vector3(0, 2.5, 0)), '#facc15', 14, 18);
        spawnFloatText(body.pos.clone().add(new THREE.Vector3(0, 6, 0)), 'PERFECT PARRY!', '#facc15');

        enemy.state = 'stagger';
        enemy.stateTimer = 1.3;
        const kb = enemy.body.pos.clone().sub(body.pos).setY(0).normalize().multiplyScalar(52);
        kb.y = 14;
        const idx = entities.enemies.indexOf(enemy);
        if (idx >= 0 && entities.damageEnemy(enemy, 30, kb)) {
          onEnemyDefeated(8, enemy.body.pos);
          entities.enemies.splice(idx, 1);
        }

        if (run.relics.has('vampiric_edge')) {
          pState.hp = Math.min(pState.maxHp, pState.hp + 14);
        }
        if (run.relics.has('thunder_parry')) {
          vfx.spawnRing(body.pos, '#38bdf8', 15, 0.4);
          for (let i = entities.enemies.length - 1; i >= 0; i--) {
            const o = entities.enemies[i];
            if (o.body.pos.distanceTo(body.pos) < 15) {
              const d = o.body.pos.clone().sub(body.pos).setY(0).normalize().multiplyScalar(44);
              if (entities.damageEnemy(o, 36, d)) {
                onEnemyDefeated(6, o.body.pos);
                entities.enemies.splice(i, 1);
              }
            }
          }
        }
        run.shards += 6;
      },
      onRingOut() {
        run.ringOuts++;
        onEnemyDefeated(10, body.pos);
        if (run.relics.has('titanic_force')) pState.hp = Math.min(pState.maxHp, pState.hp + 12);
      },
      onShardPickup(val) {
        const bonus = run.relics.has('rapid_forge') ? Math.ceil(val * 1.4) : val;
        run.shards += bonus;
      },
      onHeal(amt) {
        pState.hp = Math.min(pState.maxHp, pState.hp + amt);
      },
    });

    // Wave / Portal Progression
    if (entities.enemies.length === 0 && !run.portalOpen) {
      if (run.wave < run.maxWaves) {
        run.wave++;
        spawnWave(run.island, run.wave);
      } else {
        run.portalOpen = true;
        world.activatePortal();
        ruinsSfx.portal();
        sfx.win();
        hapticPattern('win');
        flashEdgeVignette('win', 0.8);
        camJuice.impact({ trauma: 0.35, fov: 6, stop: 0.05 });
        coreVfx.confetti(body.pos.clone().setY(body.pos.y + 3), 24);
        awardXp(session.username, 35);
        completeStarterStep(session.username, 'play_game');
        checkAutoBadges(session.username, { obbyWon: true, botKos: run.kills });
        const totalScore = run.island * 1000 + run.kills * 25 + run.ringOuts * 40;
        submitLeaderboardScore('ruins', totalScore, null, session);
        showBanner('ISLAND CLEARED! STEP INTO THE ASCENSION PORTAL', 3.0);
      }
    }

    if (run.portalOpen && world.portal && body.pos.distanceTo(world.portal.pos) < 4.5) {
      ruinsSfx.portal();
      openRelicDraft();
    }

    if (pState.hp <= 0) {
      pState.hp = 0;
      triggerGameOver();
    }
  }

  // Camera + Trauma Shake (supports Live Spectator Mode: POV & Follow)
  const spec = mp.getSpectateTarget?.();
  if (spec?.group) {
    if (mp.getSpectateMode?.() !== 'follow') {
      spec.group.visible = false;
      camera.position.set(spec.group.position.x, spec.group.position.y + 3.4, spec.group.position.z);
      const yaw = spec.hasCamPov ? spec.camYaw : (spec.group.rotation.y + Math.PI);
      const pitch = spec.hasCamPov ? -spec.camPitch : 0;
      camera.rotation.set(pitch, yaw, 0, 'YXZ');
    } else {
      spec.group.visible = true;
      _camTarget.set(spec.group.position.x, spec.group.position.y + 3.4, spec.group.position.z);
      controls.updateCamera(camera, _camTarget, rawDt);
    }
  } else {
    _camTarget.set(body.pos.x, body.pos.y + 3.4, body.pos.z);
    controls.updateCamera(camera, _camTarget, rawDt);
  }
  camJuice.update(rawDt);
  if (trauma > 0) {
    const shake = trauma * trauma * 1.4;
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.y += (Math.random() - 0.5) * shake;
    trauma = Math.max(0, trauma - rawDt * 2.4);
  }

  world.sun.position.set(body.pos.x + 55, body.pos.y + 110, body.pos.z + 45);
  world.sun.target.position.copy(body.pos);

  const animSt = !body.grounded ? (body.vel.y > 0 ? 'jump' : 'fall') : moveVec.lengthSq() > 0.05 ? 'walk' : 'idle';
  mp.update(rawDt, body.pos, avatar.group.rotation.y, animSt, Math.hypot(body.vel.x, body.vel.z), run.island, run.dashBitzEarned, {
    yaw: controls.yaw,
    pitch: controls.pitch,
    pos: [camera.position.x, camera.position.y, camera.position.z],
    fov: camera.fov,
  });

  updateHUD();
  renderer.render(world.scene, camera);
}

requestAnimationFrame(loop);

initSecrets();
let ruinsBuf = '';
window.addEventListener('keydown', (e) => {
  if (e.key.length === 1 && /[a-z]/i.test(e.key)) {
    ruinsBuf = (ruinsBuf + e.key.toLowerCase()).slice(-10);
    if (ruinsBuf.endsWith('colossus')) {
      ruinsBuf = '';
      discoverSecret('ruins_colossus');
    }
  }
});
