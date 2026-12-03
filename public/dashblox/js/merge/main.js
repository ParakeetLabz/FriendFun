// Merge a Soldier — 3D Tactical Merge, Base Defense & Raid Game for DashBlox.
import * as THREE from 'three';
import { requireSession, createEngine, makeSkyTexture, makeBillboardSign } from '../core/engine.js';
import { createVFX, flashEdgeVignette } from '../core/vfx.js';
import { applyRealism } from '../settings.js';
import { addCoins, awardXp, updateChallengeProgress, recordWorldPlayed, completeStarterStep, checkAutoBadges } from '../auth.js';
import { ruinsSfx } from '../ruins/audio.js';
import { sfx, haptic, hapticPattern } from '../core/audio.js';
import { createMultiplayer } from '../multiplayer.js';
import { submitLeaderboardScore } from '../supabase.js';

const session = requireSession();
recordWorldPlayed(session.username, 'merge', 'Merge a Soldier', 'merge.html');
const engine = createEngine({ fov: 54, far: 600, exposure: 1.08 });
const { canvas, renderer, camera } = engine;

const scene = new THREE.Scene();
const mp = createMultiplayer({
  roomId: 'merge-soldier',
  scene,
  session,
  onEvent(payload) {
    if (payload?.type === 'merge_up' && payload.data) {
      showBanner(`🪖 ${payload.username} forged a Tier ${payload.data.tier} ${payload.data.name}! (+15 Co-Op Gold)`);
      gold += 15;
      updateHUD();
    }
  },
});
scene.background = makeSkyTexture('#1d4ed8', '#60a5fa', '#dbeafe');
scene.fog = new THREE.Fog(0xbfdbfe, 90, 320);

scene.add(new THREE.HemisphereLight(0xeef6ff, 0x365314, 1.15));
const sun = new THREE.DirectionalLight(0xfff7ed, 2.5);
sun.position.set(45, 85, 35);
sun.castShadow = true;
const sc = sun.shadow.camera;
sc.left = -52; sc.right = 52; sc.top = 52; sc.bottom = -52; sc.near = 1; sc.far = 240;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

applyRealism(renderer, sun, scene, {
  skyTop: '#1d4ed8',
  skyHorizon: '#dbeafe',
  ground: '#365314',
  sunColor: '#fffbeb',
});

const vfx = createVFX(scene);

// --- Soldier Tiers ---
const TIERS = [
  null,
  { tier: 1, name: 'Recruit',        color: '#22c55e', accent: '#14532d', hp: 75,   dmg: 14,  range: 22, rate: 0.85, scale: 0.92 },
  { tier: 2, name: 'Rifleman',       color: '#38bdf8', accent: '#0c4a6e', hp: 160,  dmg: 28,  range: 24, rate: 0.72, scale: 1.02 },
  { tier: 3, name: 'Heavy Gunner',   color: '#f97316', accent: '#7c2d12', hp: 340,  dmg: 56,  range: 25, rate: 0.56, scale: 1.14 },
  { tier: 4, name: 'Cyber Commando', color: '#a855f7', accent: '#3b0764', hp: 720,  dmg: 115, range: 27, rate: 0.46, scale: 1.26 },
  { tier: 5, name: 'Mech Paladin',   color: '#eab308', accent: '#713f12', hp: 1500, dmg: 235, range: 29, rate: 0.40, scale: 1.40 },
  { tier: 6, name: 'Titan Mech',     color: '#ef4444', accent: '#7f1d1d', hp: 3100, dmg: 490, range: 32, rate: 0.34, scale: 1.58 },
];

const RIVALS = [
  'Outpost Alpha',
  'Iron Bastion',
  'Crimson Citadel',
  'Cyber Fortress',
  'Titan HQ',
  'Omega Stronghold',
];

// --- Procedural Battlefield Textures ---
function makeBattleGroundTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#4d7c0f';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 5);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(34, 34);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeRoadTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#475569';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 320; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.12)';
    g.fillRect(Math.random() * 128, Math.random() * 128, 3, 3);
  }
  g.strokeStyle = 'rgba(15,23,42,0.22)';
  g.lineWidth = 2;
  g.strokeRect(1, 1, 126, 126);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 14);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Ground & Combat Lane
const ground = new THREE.Mesh(
  new THREE.BoxGeometry(180, 2, 180),
  new THREE.MeshStandardMaterial({ map: makeBattleGroundTex(), roughness: 0.92, metalness: 0.02 }),
);
ground.position.y = -1;
ground.receiveShadow = true;
scene.add(ground);

const lane = new THREE.Mesh(
  new THREE.BoxGeometry(20, 0.14, 62),
  new THREE.MeshStandardMaterial({ map: makeRoadTex(), roughness: 0.82, metalness: 0.08 }),
);
lane.position.set(0, 0.07, 0);
lane.receiveShadow = true;
scene.add(lane);

// --- Fortified Bases ---
function buildFortress(zPos, primaryHex, darkHex, label) {
  const g = new THREE.Group();
  g.position.set(0, 0, zPos);

  const wallMat = new THREE.MeshStandardMaterial({ color: darkHex, roughness: 0.65, metalness: 0.25 });
  const trimMat = new THREE.MeshStandardMaterial({ color: primaryHex, roughness: 0.35, metalness: 0.45 });
  const coreMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    emissive: primaryHex,
    emissiveIntensity: 0.6,
    roughness: 0.2,
    metalness: 0.6,
  });

  const keep = new THREE.Mesh(new THREE.BoxGeometry(14, 6, 7), wallMat);
  keep.position.y = 3;
  keep.castShadow = true;
  keep.receiveShadow = true;
  g.add(keep);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(15, 0.9, 8), trimMat);
  roof.position.y = 6.45;
  roof.castShadow = true;
  g.add(roof);

  for (const tx of [-7.5, 7.5]) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.2, 9, 8), wallMat);
    tower.position.set(tx, 4.5, 0);
    tower.castShadow = true;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(2.3, 2.2, 8), trimMat);
    cap.position.set(tx, 10.1, 0);
    cap.castShadow = true;
    g.add(tower, cap);
  }

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.7, 0), coreMat);
  core.position.set(0, 8.6, 0);
  g.add(core);

  const sign = makeBillboardSign(label, '', { bg: 'rgba(15,23,42,0.88)', textColor: '#ffffff', scaleDiv: 42 });
  sign.sprite.position.set(0, 12.2, 0);
  g.add(sign.sprite);

  scene.add(g);
  return { group: g, core };
}

const allyBaseVisual = buildFortress(29, '#3b82f6', '#1e293b', '🛡️ YOUR BASE');
const enemyBaseVisual = buildFortress(-29, '#ef4444', '#27272a', '🏴 RIVAL BASE');

// --- 4x3 Tactical Merge Grid (12 Pads) ---
const GRID_COLS = 4;
const GRID_ROWS = 3;
const pads = [];
const padHitMeshes = [];
const padBaseMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55, metalness: 0.35 });
const padSelectMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.55, roughness: 0.3 });
const padMergeHintMat = new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.55, roughness: 0.3 });

for (let r = 0; r < GRID_ROWS; r++) {
  for (let c = 0; c < GRID_COLS; c++) {
    const x = (c - 1.5) * 4.8;
    const z = 11 + r * 4.4;
    const padMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.9, 0.32, 16), padBaseMat);
    padMesh.position.set(x, 0.18, z);
    padMesh.receiveShadow = true;
    scene.add(padMesh);

    const pad = { id: pads.length, x, z, mesh: padMesh, soldier: null };
    padMesh.userData.pad = pad;
    pads.push(pad);
    padHitMeshes.push(padMesh);
  }
}

// --- Articulated 3D Soldier Factory ---
const _barGeo = new THREE.PlaneGeometry(2.0, 0.24);
function createSoldierMesh(tier, isEnemy = false) {
  const cfg = TIERS[tier];
  const g = new THREE.Group();
  const s = cfg.scale;

  const armorMat = new THREE.MeshStandardMaterial({
    color: isEnemy ? '#dc2626' : cfg.color,
    roughness: tier >= 4 ? 0.25 : 0.5,
    metalness: tier >= 3 ? 0.55 : 0.18,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: isEnemy ? '#450a0a' : cfg.accent,
    roughness: 0.6,
    metalness: 0.25,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: isEnemy ? '#fde047' : '#e0f2fe',
    emissive: isEnemy ? '#f97316' : (tier >= 4 ? cfg.color : '#38bdf8'),
    emissiveIntensity: tier >= 4 ? 0.85 : 0.4,
    roughness: 0.2,
  });
  const gunMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.35, metalness: 0.78 });

  // Legs
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.95, 0.44), darkMat);
  legL.position.set(-0.28, 0.48, 0);
  legL.castShadow = true;
  const legR = legL.clone();
  legR.position.x = 0.28;

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.15, 0.65), armorMat);
  torso.position.y = 1.5;
  torso.castShadow = true;

  // Head + Helmet + Visor
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, 0.68), armorMat);
  head.position.y = 2.45;
  head.castShadow = true;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.12), visorMat);
  visor.position.set(0, 2.48, 0.35);

  // Weapon
  const gunLen = tier >= 5 ? 1.5 : tier >= 3 ? 1.25 : 0.95;
  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, gunLen), gunMat);
  gun.position.set(0.62, 1.48, gunLen * 0.42);
  gun.castShadow = true;

  g.add(legL, legR, torso, head, visor, gun);

  if (tier >= 3) {
    for (const sx of [-0.66, 0.66]) {
      const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.72), darkMat);
      pauldron.position.set(sx, 1.92, 0);
      pauldron.castShadow = true;
      g.add(pauldron);
    }
  }
  if (tier >= 5) {
    const jetpack = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.85, 0.36), darkMat);
    jetpack.position.set(0, 1.65, -0.45);
    g.add(jetpack);
  }

  // Tier ring
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.05, 20),
    new THREE.MeshBasicMaterial({ color: isEnemy ? '#ef4444' : cfg.color, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  g.add(ring);

  // Floating HP Bar
  const hpBg = new THREE.Mesh(_barGeo, new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide }));
  hpBg.position.y = 3.25;
  const hpFg = new THREE.Mesh(_barGeo, new THREE.MeshBasicMaterial({ color: isEnemy ? 0xef4444 : 0x22c55e, side: THREE.DoubleSide }));
  hpFg.position.set(0, 3.25, 0.02);
  g.add(hpBg, hpFg);

  g.scale.setScalar(s);
  g.rotation.y = isEnemy ? 0 : Math.PI;
  scene.add(g);

  return { group: g, legL, legR, hpFg, hpBg };
}

// --- Game State ---
let stage = 1;
let gold = 120;
let recruitCost = 30;
let allyBaseHp = 1000;
let allyBaseMaxHp = 1000;
let enemyBaseHp = 1000;
let enemyBaseMaxHp = 1000;
let selectedPad = null;
let gameOver = false;
let goldTick = 0;
let enemySpawnTimer = 2.5;
const _rawCoins = (() => {
  try { return Number(localStorage.getItem(`bv_coins_${session.username}`)); } catch { return 0; }
})();
let totalCoinsEarned = Number.isFinite(_rawCoins) && _rawCoins >= 0 ? Math.floor(_rawCoins) : 0;

const units = []; // All active soldiers (garrisoned + marching allies + enemies)
const bolts = [];
const boltGeo = new THREE.SphereGeometry(0.24, 8, 8);

// --- DOM References ---
const hudGold = document.getElementById('hud-gold');
const hudStage = document.getElementById('hud-stage');
const hudAllyHp = document.getElementById('hud-ally-hp');
const hudEnemyHp = document.getElementById('hud-enemy-hp');
const barAlly = document.getElementById('bar-ally');
const barEnemy = document.getElementById('bar-enemy');
const hudCoins = document.getElementById('hud-coins');
const hudSel = document.getElementById('hud-selection');
const banner = document.getElementById('banner');
const modal = document.getElementById('result-modal');
const modalTitle = document.getElementById('modal-title');
const modalDesc = document.getElementById('modal-desc');
const btnNextStage = document.getElementById('btn-next-stage');
const btnRecruit = document.getElementById('btn-recruit');
const btnAutoMerge = document.getElementById('btn-auto-merge');
const btnSendOne = document.getElementById('btn-send-one');
const btnAllAttack = document.getElementById('btn-all-attack');
const btnRecall = document.getElementById('btn-recall');
const btnMute = document.getElementById('btn-mute');

function showBanner(msg) {
  banner.textContent = msg;
  banner.classList.add('show');
  clearTimeout(showBanner._t);
  showBanner._t = setTimeout(() => banner.classList.remove('show'), 2200);
}

function updateHUD() {
  hudGold.textContent = `💰 ${Math.floor(gold)} Gold`;
  const rivalName = RIVALS[(stage - 1) % RIVALS.length];
  hudStage.textContent = `Raid ${stage} • Rival: ${rivalName}`;
  hudAllyHp.textContent = `${Math.max(0, Math.ceil(allyBaseHp))} / ${allyBaseMaxHp}`;
  hudEnemyHp.textContent = `${Math.max(0, Math.ceil(enemyBaseHp))} / ${enemyBaseMaxHp}`;
  barAlly.style.width = `${Math.max(0, (allyBaseHp / allyBaseMaxHp) * 100)}%`;
  barEnemy.style.width = `${Math.max(0, (enemyBaseHp / enemyBaseMaxHp) * 100)}%`;
  hudCoins.textContent = `🪙 ${totalCoinsEarned}`;
  btnRecruit.textContent = `🪖 Recruit (${recruitCost}g)`;
  btnRecruit.disabled = gold < recruitCost || !pads.some(p => !p.soldier) || gameOver;
  btnSendOne.disabled = !(selectedPad && selectedPad.soldier) || gameOver;

  if (selectedPad && selectedPad.soldier) {
    const u = selectedPad.soldier;
    const cfg = TIERS[u.tier];
    hudSel.innerHTML = `Selected: <strong>Tier ${u.tier} ${cfg.name}</strong> (HP ${Math.ceil(u.hp)}/${u.maxHp} • DMG ${cfg.dmg}) — Click matching Tier ${u.tier} to <strong>MERGE</strong> or click <strong>Attack</strong>!`;
  } else {
    hudSel.innerHTML = 'Click a pad to select a soldier • Click another same-tier soldier to <strong>MERGE</strong> • Right-drag to orbit';
  }
}

function refreshPadHighlights() {
  for (const p of pads) {
    if (p === selectedPad) {
      p.mesh.material = padSelectMat;
    } else if (selectedPad && selectedPad.soldier && p.soldier && p.soldier.tier === selectedPad.soldier.tier && p.soldier.tier < 6) {
      p.mesh.material = padMergeHintMat;
    } else {
      p.mesh.material = padBaseMat;
    }
  }
}

function spawnUnit({ tier, isEnemy, pad = null, x = 0, z = 0 }) {
  const cfg = TIERS[tier];
  const scaleHp = isEnemy ? cfg.hp * (0.85 + stage * 0.15) : cfg.hp;
  const scaleDmg = isEnemy ? cfg.dmg * (0.8 + stage * 0.12) : cfg.dmg;
  const vis = createSoldierMesh(tier, isEnemy);
  const posX = pad ? pad.x : x;
  const posZ = pad ? pad.z : z;
  vis.group.position.set(posX, 0.34, posZ);

  const unit = {
    tier,
    isEnemy,
    pad,
    mode: isEnemy ? 'march' : (pad ? 'garrison' : 'march'),
    hp: scaleHp,
    maxHp: scaleHp,
    dmg: scaleDmg,
    range: cfg.range,
    rate: cfg.rate,
    cd: Math.random() * 0.3,
    phase: Math.random() * 6,
    vis,
  };
  if (pad) pad.soldier = unit;
  units.push(unit);
  return unit;
}

function removeUnit(u) {
  if (u.pad && u.pad.soldier === u) u.pad.soldier = null;
  scene.remove(u.vis.group);
  u.vis.group.traverse((o) => {
    if (o.geometry && o.geometry !== _barGeo) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
  });
  const idx = units.indexOf(u);
  if (idx >= 0) units.splice(idx, 1);
}

function tryRecruit() {
  if (gameOver) return;
  const emptyPad = pads.find(p => !p.soldier);
  if (!emptyPad) {
    showBanner('Garrison full! Merge soldiers to free space.');
    return;
  }
  if (gold < recruitCost) {
    showBanner(`Need ${recruitCost} Gold to recruit!`);
    return;
  }
  gold -= recruitCost;
  const u = spawnUnit({ tier: 1, isEnemy: false, pad: emptyPad });
  vfx.pulseRing(u.vis.group.position, '#22c55e', 3.5, 0.35);
  ruinsSfx.coin();
  updateHUD();
  refreshPadHighlights();
}

function mergeSoldiers(padA, padB) {
  const uA = padA.soldier;
  const uB = padB.soldier;
  if (!uA || !uB || uA === uB || uA.tier !== uB.tier || uA.tier >= 6) return false;
  const nextTier = uA.tier + 1;
  removeUnit(uA);
  removeUnit(uB);
  const merged = spawnUnit({ tier: nextTier, isEnemy: false, pad: padB });
  vfx.squashStretch(merged.vis.group, { sx: 1.32, sy: 0.68, sz: 1.32, speed: 14 });
  vfx.burst(merged.vis.group.position, TIERS[nextTier].color, 14, 12);
  vfx.pulseRing(merged.vis.group.position, '#facc15', 5.5, 0.45);
  ruinsSfx.portal();
  sfx.coin(nextTier);
  hapticPattern('combo');
  if (nextTier >= 3) flashEdgeVignette('combo', 0.55);
  selectedPad = padB;
  showBanner(`Merged into Tier ${nextTier} ${TIERS[nextTier].name}!`);
  if (nextTier >= 3) {
    mp.sendEvent?.('merge_up', { tier: nextTier, name: TIERS[nextTier].name });
  }
  updateHUD();
  refreshPadHighlights();
  return true;
}

function autoMerge() {
  if (gameOver) return;
  let mergedCount = 0;
  let didMerge = true;
  while (didMerge) {
    didMerge = false;
    for (let i = 0; i < pads.length; i++) {
      const a = pads[i];
      if (!a.soldier || a.soldier.tier >= 6) continue;
      for (let j = i + 1; j < pads.length; j++) {
        const b = pads[j];
        if (b.soldier && b.soldier.tier === a.soldier.tier) {
          mergeSoldiers(a, b);
          mergedCount++;
          didMerge = true;
          break;
        }
      }
      if (didMerge) break;
    }
  }
  if (mergedCount === 0) showBanner('No matching soldiers to merge!');
  selectedPad = null;
  updateHUD();
  refreshPadHighlights();
}

function deployPadToAttack(pad) {
  if (!pad || !pad.soldier || gameOver) return;
  const u = pad.soldier;
  pad.soldier = null;
  u.pad = null;
  u.mode = 'march';
  vfx.pulseRing(u.vis.group.position, '#f97316', 3.5, 0.35);
  ruinsSfx.launch();
  if (selectedPad === pad) selectedPad = null;
  updateHUD();
  refreshPadHighlights();
}

function allOutAttack() {
  if (gameOver) return;
  let count = 0;
  for (const p of pads) {
    if (p.soldier) {
      deployPadToAttack(p);
      count++;
    }
  }
  if (count > 0) showBanner(`🔥 ${count} soldiers charging Rival Base!`);
}

function recallAll() {
  if (gameOver) return;
  let recalled = 0;
  for (const u of units) {
    if (!u.isEnemy && u.mode === 'march') {
      const empty = pads.find(p => !p.soldier);
      if (!empty) break;
      u.mode = 'garrison';
      u.pad = empty;
      empty.soldier = u;
      u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.25);
      u.vis.group.position.set(empty.x, 0.34, empty.z);
      u.vis.group.rotation.y = Math.PI;
      u.vis.legL.rotation.x = 0;
      u.vis.legR.rotation.x = 0;
      vfx.pulseRing(u.vis.group.position, '#38bdf8', 3, 0.3);
      recalled++;
    }
  }
  if (recalled > 0) {
    ruinsSfx.click();
    showBanner(`🛡️ Recalled ${recalled} soldiers to defend!`);
  } else {
    showBanner('No marching soldiers or garrison is full!');
  }
  updateHUD();
  refreshPadHighlights();
}

function spawnBolt(fromPos, toPos, colorHex, dmg, isEnemy, targetUnit = null, targetBase = false) {
  const mesh = new THREE.Mesh(boltGeo, new THREE.MeshBasicMaterial({ color: colorHex }));
  mesh.position.set(fromPos.x, fromPos.y + 1.5, fromPos.z);
  scene.add(mesh);
  const dir = new THREE.Vector3().subVectors(toPos, fromPos);
  dir.y = 0;
  if (dir.lengthSq() > 0.001) dir.normalize();
  bolts.push({ mesh, vel: dir.multiplyScalar(48), life: 0.9, dmg, isEnemy, targetUnit, targetBase });
}

function endMatch(won) {
  if (gameOver) return;
  gameOver = true;
  if (won) {
    const coinReward = 25 + stage * 15;
    const xpReward = 40 + stage * 20;
    totalCoinsEarned = addCoins(session.username, coinReward);
    awardXp(session.username, xpReward);
    updateChallengeProgress(session.username, 'coins', coinReward);
    checkAutoBadges(session.username, { firstWin: true });
    completeStarterStep(session.username, 'play_game');
    const score = stage * 1000 + Math.floor(gold);
    submitLeaderboardScore('merge', score, null, session);
    mp.announceActivity?.(`${session.displayName} conquered Raid ${stage} (${RIVALS[(stage - 1) % RIVALS.length]}) in Merge a Soldier!`, '🪖');
    ruinsSfx.portal();
    sfx.win();
    haptic(28);
    modalTitle.textContent = `🏆 Raid ${stage} Victory!`;
    modalDesc.textContent = `You destroyed ${RIVALS[(stage - 1) % RIVALS.length]}! Earned +${coinReward} DashBitz & +${xpReward} XP.`;
    btnNextStage.textContent = `➡️ Raid ${stage + 1}`;
    btnNextStage.dataset.won = '1';
  } else {
    ruinsSfx.hurt();
    modalTitle.textContent = '💥 Base Destroyed!';
    modalDesc.textContent = 'Your defenders were overwhelmed. Merge stronger soldiers and try again!';
    btnNextStage.textContent = `🔄 Retry Raid ${stage}`;
    btnNextStage.dataset.won = '0';
  }
  modal.hidden = false;
  updateHUD();
}

function startStage(nextStage) {
  stage = nextStage;
  for (const u of [...units]) removeUnit(u);
  for (const b of bolts) {
    scene.remove(b.mesh);
    b.mesh.material?.dispose();
  }
  bolts.length = 0;
  for (const p of pads) p.soldier = null;
  selectedPad = null;

  allyBaseMaxHp = 1000 + (stage - 1) * 200;
  allyBaseHp = allyBaseMaxHp;
  enemyBaseMaxHp = 1000 + (stage - 1) * 450;
  enemyBaseHp = enemyBaseMaxHp;
  gold = 120 + (stage - 1) * 35;
  gameOver = false;
  enemySpawnTimer = 2.0;
  modal.hidden = true;

  // Give player 2 starter recruits
  spawnUnit({ tier: 1, isEnemy: false, pad: pads[0] });
  spawnUnit({ tier: 1, isEnemy: false, pad: pads[1] });
  updateHUD();
  refreshPadHighlights();
  showBanner(`Raid ${stage}: ${RIVALS[(stage - 1) % RIVALS.length]}!`);
}

// --- Raycasting & Orbit Camera Controls ---
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let camYaw = 0;
let camPitch = 0.62;
let camDist = 42;
let rightDrag = false;
let lastX = 0, lastY = 0;

let emptyOrbitDrag = false;
let dragMoved = 0;

canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  if (e.button === 2) {
    rightDrag = true;
    lastX = e.clientX;
    lastY = e.clientY;
    return;
  }
  if (e.button !== 0 || gameOver) return;
  const rect = canvas.getBoundingClientRect();
  pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(padHitMeshes, false);
  if (!hits.length) {
    emptyOrbitDrag = true;
    dragMoved = 0;
    lastX = e.clientX;
    lastY = e.clientY;
    return;
  }
  const clickedPad = hits[0].object.userData.pad;
  if (!selectedPad) {
    if (clickedPad.soldier) {
      selectedPad = clickedPad;
      ruinsSfx.click();
    }
  } else if (selectedPad === clickedPad) {
    selectedPad = null;
  } else if (selectedPad.soldier && clickedPad.soldier) {
    if (!mergeSoldiers(selectedPad, clickedPad)) {
      selectedPad = clickedPad;
      ruinsSfx.click();
    }
  } else if (selectedPad.soldier && !clickedPad.soldier) {
    // Move soldier to empty pad
    const u = selectedPad.soldier;
    selectedPad.soldier = null;
    u.pad = clickedPad;
    clickedPad.soldier = u;
    u.vis.group.position.set(clickedPad.x, 0.34, clickedPad.z);
    selectedPad = clickedPad;
    ruinsSfx.click();
  }
  updateHUD();
  refreshPadHighlights();
});

window.addEventListener('pointerup', (e) => {
  if (e.button === 2) rightDrag = false;
  if (emptyOrbitDrag) {
    emptyOrbitDrag = false;
    if (dragMoved < 6) {
      selectedPad = null;
      updateHUD();
      refreshPadHighlights();
    }
  }
});
window.addEventListener('pointermove', (e) => {
  if (!rightDrag && !emptyOrbitDrag) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  dragMoved += Math.hypot(dx, dy);
  camYaw -= dx * 0.005;
  camPitch = Math.max(0.28, Math.min(1.25, camPitch + dy * 0.004));
  lastX = e.clientX;
  lastY = e.clientY;
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  camDist = Math.max(22, Math.min(68, camDist * (e.deltaY > 0 ? 1.08 : 0.92)));
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyA') deployPadToAttack(selectedPad);
  else if (e.code === 'Space') { e.preventDefault(); allOutAttack(); }
  else if (e.code === 'KeyR') recallAll();
  else if (e.code === 'KeyM') btnMute.click();
});

btnRecruit.addEventListener('click', tryRecruit);
btnAutoMerge.addEventListener('click', autoMerge);
btnSendOne.addEventListener('click', () => deployPadToAttack(selectedPad));
btnAllAttack.addEventListener('click', allOutAttack);
btnRecall.addEventListener('click', recallAll);
btnMute.addEventListener('click', () => {
  const muted = ruinsSfx.toggleMute();
  btnMute.textContent = muted ? '🔇' : '🔊';
});
document.getElementById('btn-leave').addEventListener('click', () => { location.href = 'home.html'; });
document.getElementById('btn-modal-hub').addEventListener('click', () => { location.href = 'home.html'; });
btnNextStage.addEventListener('click', () => {
  const won = btnNextStage.dataset.won === '1';
  startStage(won ? stage + 1 : stage);
});

// Start Stage 1 & hide loading
startStage(1);
setTimeout(() => document.getElementById('loading')?.classList.add('hide'), 250);

window.addEventListener('dashblox:coop-boost', (e) => {
  const sender = e.detail?.sender || 'A friend';
  gold += 80;
  allyBaseHp = Math.min(allyBaseMaxHp, allyBaseHp + 200);
  updateHUD();
  showBanner(`⚡ ${sender} reinforced your base (+80 Gold & +200 Base HP)!`);
});

// --- Main Simulation Loop ---
let prev = performance.now();
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000));
  prev = now;

  // Spin base cores
  allyBaseVisual.core.rotation.y += dt * 1.4;
  enemyBaseVisual.core.rotation.y -= dt * 1.4;

  if (!gameOver) {
    // Passive base gold income
    goldTick += dt;
    if (goldTick >= 1.0) {
      goldTick -= 1.0;
      gold += 6 + stage * 2;
      updateHUD();
    }
    mp.update(dt, { x: -16, y: 0.4, z: 24 }, Math.PI, 'idle', 0, stage, Math.floor(gold));

    // Enemy AI wave spawning
    enemySpawnTimer -= dt;
    if (enemySpawnTimer <= 0) {
      enemySpawnTimer = Math.max(2.1, 4.4 - stage * 0.28);
      const maxTier = Math.min(6, 1 + Math.floor(stage / 2));
      const eTier = 1 + Math.floor(Math.random() * maxTier);
      const laneX = (Math.random() - 0.5) * 14;
      spawnUnit({ tier: eTier, isEnemy: true, x: laneX, z: -22 });
    }

    // Update all soldiers
    for (const u of [...units]) {
      if (u.hp <= 0) continue;
      u.cd = Math.max(0, u.cd - dt);

      // Find nearest opponent
      let target = null;
      let bestDist = Infinity;
      for (const other of units) {
        if (other.isEnemy === u.isEnemy || other.hp <= 0) continue;
        const d = u.vis.group.position.distanceTo(other.vis.group.position);
        if (d < bestDist) { bestDist = d; target = other; }
      }

      const targetBaseZ = u.isEnemy ? 26 : -26;
      const distToBase = Math.abs(u.vis.group.position.z - targetBaseZ);
      const inRangeUnit = target && bestDist <= u.range;
      const inRangeBase = u.mode === 'march' && distToBase <= u.range * 0.85;

      if (inRangeUnit) {
        const dx = target.vis.group.position.x - u.vis.group.position.x;
        const dz = target.vis.group.position.z - u.vis.group.position.z;
        u.vis.group.rotation.y = Math.atan2(dx, dz);
        if (u.cd <= 0) {
          u.cd = u.rate;
          spawnBolt(
            u.vis.group.position,
            target.vis.group.position,
            u.isEnemy ? '#f87171' : TIERS[u.tier].color,
            u.dmg,
            u.isEnemy,
            target,
            false,
          );
        }
      } else if (inRangeBase) {
        u.vis.group.rotation.y = u.isEnemy ? 0 : Math.PI;
        if (u.cd <= 0) {
          u.cd = u.rate;
          spawnBolt(
            u.vis.group.position,
            new THREE.Vector3(0, 1.5, targetBaseZ),
            u.isEnemy ? '#f87171' : TIERS[u.tier].color,
            u.dmg,
            u.isEnemy,
            null,
            true,
          );
        }
      } else if (u.mode === 'march') {
        const dirZ = u.isEnemy ? 1 : -1;
        const speed = 5.4;
        u.vis.group.position.z += dirZ * speed * dt;
        u.vis.group.rotation.y = u.isEnemy ? 0 : Math.PI;
        u.phase += dt * 10;
        u.vis.legL.rotation.x = Math.sin(u.phase) * 0.55;
        u.vis.legR.rotation.x = -Math.sin(u.phase) * 0.55;
      }

      // Billboard HP bar toward camera
      u.vis.hpBg.lookAt(camera.position);
      u.vis.hpFg.lookAt(camera.position);
    }

    // Update projectile bolts
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.mesh.position.addScaledVector(b.vel, dt);
      b.life -= dt;
      let hit = false;

      if (b.targetUnit && b.targetUnit.hp > 0) {
        if (b.mesh.position.distanceTo(b.targetUnit.vis.group.position) < 1.6) {
          b.targetUnit.hp -= b.dmg;
          const pct = Math.max(0, b.targetUnit.hp / b.targetUnit.maxHp);
          b.targetUnit.vis.hpFg.scale.x = Math.max(0.01, pct);
          hit = true;
          if (b.targetUnit.hp <= 0) {
            vfx.burst(b.targetUnit.vis.group.position, b.targetUnit.isEnemy ? '#ef4444' : '#38bdf8', 10, 10);
            if (b.targetUnit.isEnemy) gold += 12 + b.targetUnit.tier * 8;
            removeUnit(b.targetUnit);
            updateHUD();
          }
        }
      } else if (b.targetBase) {
        const bz = b.isEnemy ? 26 : -26;
        if (Math.abs(b.mesh.position.z - bz) < 3.5) {
          hit = true;
          if (b.isEnemy) {
            allyBaseHp -= b.dmg;
            if (allyBaseHp <= 0) { allyBaseHp = 0; endMatch(false); }
          } else {
            enemyBaseHp -= b.dmg;
            if (enemyBaseHp <= 0) { enemyBaseHp = 0; endMatch(true); }
          }
          vfx.burst(b.mesh.position, b.isEnemy ? '#60a5fa' : '#f97316', 6, 8);
          updateHUD();
        }
      }

      if (hit || b.life <= 0) {
        scene.remove(b.mesh);
        b.mesh.material?.dispose();
        bolts.splice(i, 1);
      }
    }
  }

  vfx.update(dt);

  // Smooth third-person tactical camera
  const targetCamX = Math.sin(camYaw) * Math.cos(camPitch) * camDist;
  const targetCamY = Math.sin(camPitch) * camDist + 4;
  const targetCamZ = Math.cos(camYaw) * Math.cos(camPitch) * camDist + 6;
  camera.position.lerp(new THREE.Vector3(targetCamX, targetCamY, targetCamZ), 1 - Math.exp(-8 * dt));
  camera.lookAt(0, 1.5, 2);

  renderer.render(scene, camera);
}

requestAnimationFrame(tick);
