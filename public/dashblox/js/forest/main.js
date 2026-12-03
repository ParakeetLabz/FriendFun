// 99 Nights in the Forest — Expanded Survival, Mine, Tools, Wolf Combat & Friend Rescues.
import * as THREE from 'three';
import { requireSession, createEngine, createCameraJuice } from '../core/engine.js';
import { createVFX, createFloatText } from '../core/vfx.js';
import { sfx, startAmbient, stopAmbient, haptic } from '../core/audio.js';
import {
  getCoins, addCoins, awardXp, checkAutoBadges,
  updateChallengeProgress, recordWorldPlayed, completeStarterStep,
} from '../auth.js';
import { applyRealism } from '../settings.js';
import { createMultiplayer } from '../multiplayer.js';
import { submitLeaderboardScore } from '../supabase.js';
import { createAvatar } from '../game/avatar.js';
import {
  buildForestWorld, WORLD_HALF, MINE_CENTER, isInsideMine,
} from './world.js';
import { createForestCreatures } from './creatures.js';

const session = requireSession() || {
  username: 'Guest',
  displayName: 'Guest',
  avatarColor: '#22c55e',
};
recordWorldPlayed(session.username, 'forest', '99 Nights in the Forest', 'forest.html');
completeStarterStep(session.username, 'play_game');

const engine = createEngine({ fov: 64, far: 300, exposure: 1.05 });
const { canvas, renderer, camera } = engine;
const camJuice = createCameraJuice(camera);

const scene = new THREE.Scene();
scene.add(camera);
const world = buildForestWorld(scene);
const creatures = createForestCreatures(scene);
applyRealism(renderer, world.fireLight, scene);

const vfx = createVFX(scene);
const floatText = createFloatText(document.body, camera);

const equipped = (() => {
  try { return JSON.parse(localStorage.getItem(`bv_equipped_${session.username}`)) || {}; } catch { return {}; }
})();
const avatar = createAvatar(session.displayName, { ...session, equipped });
avatar.group.visible = false;
scene.add(avatar.group);

// Player Flashlight SpotLight
const torchLight = new THREE.SpotLight(0xfef08a, 0, 38, Math.PI / 4.5, 0.42, 1.2);
const torchTarget = new THREE.Object3D();
scene.add(torchLight, torchTarget);
torchLight.target = torchTarget;

// First-Person Held Tool Viewmodel attached to Camera
const toolGroup = new THREE.Group();
toolGroup.position.set(0.46, -0.36, -0.68);
camera.add(toolGroup);

const vmHandleMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85 });
const vmStoneMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.55 });
const vmIronMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.7, roughness: 0.3 });
const vmCrystalMat = new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#0891b2', emissiveIntensity: 0.6 });

const vmAxe = new THREE.Group();
const axeShaft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.52, 0.06), vmHandleMat);
const axeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.04), vmStoneMat);
axeBlade.position.set(-0.08, 0.18, 0);
vmAxe.add(axeShaft, axeBlade);

const vmPick = new THREE.Group();
const pickShaft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.54, 0.06), vmHandleMat);
const pickHead = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.06), vmStoneMat);
pickHead.position.set(0, 0.22, 0);
vmPick.add(pickShaft, pickHead);

const vmSpear = new THREE.Group();
const spearShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), vmHandleMat);
spearShaft.rotation.x = Math.PI / 2.4;
const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 5), vmIronMat);
spearTip.rotation.x = Math.PI / 2.4 - Math.PI / 2;
spearTip.position.set(0, 0.14, -0.46);
vmSpear.add(spearShaft, spearTip);

toolGroup.add(vmAxe, vmPick, vmSpear);

function updateToolViewmodel() {
  vmAxe.visible = state.equippedSlot === 'axe';
  vmPick.visible = state.equippedSlot === 'pick';
  vmSpear.visible = state.equippedSlot === 'spear' && state.spearLevel > 0;
  axeBlade.material = state.axeLevel >= 3 ? vmIronMat : (state.axeLevel === 2 ? vmIronMat : vmStoneMat);
  pickHead.material = state.pickLevel >= 3 ? vmCrystalMat : (state.pickLevel === 2 ? vmIronMat : vmStoneMat);
  spearTip.material = state.spearLevel >= 2 ? vmCrystalMat : vmIronMat;
}

// DOM Elements
const $ = (id) => document.getElementById(id);
const elNight = $('hud-night');
const elPhase = $('hud-phase');
const elFire = $('hud-fire');
const elHp = $('hud-hp');
const elFriends = $('hud-friends');
const elWood = $('hud-wood');
const elStone = $('hud-stone');
const elCoal = $('hud-coal');
const elIron = $('hud-iron');
const elCrystal = $('hud-crystal');
const elBerries = $('hud-berries');
const elFang = $('hud-fang');
const elCoins = $('hud-coins');
const elAlert = $('hud-alert');
const elVignette = $('night-vignette');
const elOverlay = $('round-overlay');
const elRoundTitle = $('round-title');
const elRoundSub = $('round-sub');
const elCraftOverlay = $('craft-overlay');
const elCraftGrid = $('craft-grid');
const minimapCanvas = $('forest-minimap');
const minimapCtx = minimapCanvas?.getContext('2d');

const btnSpectatePov = $('btn-spectate-pov');
const btnRestart = $('btn-restart');
const btnGather = $('btn-gather');
const btnFire = $('btn-craft-fire');
const btnCraftMenu = $('btn-craft-menu');
const btnCloseCraft = $('btn-close-craft');
const btnEat = $('btn-eat');
const btnTorch = $('btn-torch');
const slotAxe = $('slot-axe');
const slotPick = $('slot-pick');
const slotSpear = $('slot-spear');

// Longer Day & Night Cycles!
const DAY_LEN = 90;
const NIGHT_LEN = 60;

const AXE_NAMES = ['', 'Old Axe', 'Good Axe', 'Strong Axe'];
const PICK_NAMES = ['', 'Wood Pick', 'Iron Pick', 'Crystal Pick'];
const SPEAR_NAMES = ['Fists', 'Wood Spear', 'Fang Spear'];

const state = {
  pos: new THREE.Vector3(0, 0, 5.5),
  yaw: 0,
  pitch: 0.06,
  hp: 100,
  maxHp: 100,
  wood: 2,
  stone: 0,
  coal: 0,
  iron: 0,
  crystal: 0,
  berries: 2,
  meat: 0,
  fang: 0,
  axeLevel: 1,
  pickLevel: 1,
  spearLevel: 0,
  equippedSlot: 'axe',
  torchLevel: 1,
  torchOn: false,
  battery: 100,
  dead: false,
  won: false,
  night: 1,
  isNight: false,
  phaseTimer: DAY_LEN,
  tNightVisual: 0,
  fireLevel: 1,
  fireFuel: 80,
  gatherCd: 0,
  swingTimer: 0,
  alertTimer: 0,
  syncCd: 0,
  lastNet: null,
  craftOpen: false,
  discoveredMine: false,
  wasDeerScared: false,
};

let totalCoins = getCoins(session.username);

function getFriendBuffs() {
  const rescued = world.friends.filter((f) => f.rescued);
  return {
    count: rescued.length,
    fireSlow: world.friends[0]?.rescued ? 0.8 : 1.0,
    hpBonus: world.friends[1]?.rescued ? 20 : 0,
    dmgMult: world.friends[2]?.rescued ? 1.25 : 1.0,
    gatherBonus: world.friends[3]?.rescued ? 1 : 0,
  };
}

function showAlert(msg, sec = 2.8) {
  if (!elAlert || !msg) return;
  elAlert.textContent = msg;
  elAlert.hidden = false;
  state.alertTimer = sec;
}

let lastHudSig = '';
let minimapCd = 0;

function updateHUD(force = false) {
  const buffs = getFriendBuffs();
  state.maxHp = 100 + buffs.hpBonus;
  const secs = Math.ceil(state.phaseTimer);
  const sig = `${state.night}|${state.isNight}|${secs}|${state.fireLevel}|${Math.round(state.fireFuel)}|${Math.ceil(state.hp)}|${state.maxHp}|${buffs.count}|${state.wood}|${state.stone}|${state.coal}|${state.iron}|${state.crystal}|${state.berries}|${state.meat}|${state.fang}|${totalCoins}|${state.axeLevel}|${state.pickLevel}|${state.spearLevel}|${state.equippedSlot}|${state.torchOn}|${Math.round(state.battery)}`;
  if (!force && sig === lastHudSig) return;
  lastHudSig = sig;
  if (elNight) elNight.textContent = `🌙 Night ${state.night} / 99`;
  if (elPhase) {
    elPhase.textContent = state.isNight ? `🌑 Night (${secs}s)` : `☀️ Day (${secs}s)`;
  }
  if (elFire) elFire.textContent = `🔥 Lv.${state.fireLevel} (${Math.round(state.fireFuel)}%)`;
  if (elHp) elHp.textContent = `❤️ ${Math.ceil(state.hp)}/${state.maxHp}`;
  if (elFriends) elFriends.textContent = `🧑 ${buffs.count}/4`;
  if (elWood) elWood.textContent = `🪵 ${state.wood}`;
  if (elStone) elStone.textContent = `🪨 ${state.stone}`;
  if (elCoal) elCoal.textContent = `⚫ ${state.coal}`;
  if (elIron) elIron.textContent = `🟠 ${state.iron}`;
  if (elCrystal) elCrystal.textContent = `💎 ${state.crystal}`;
  if (elBerries) elBerries.textContent = `🫐 ${state.berries + state.meat}`;
  if (elFang) elFang.textContent = `🦴 ${state.fang}`;
  if (elCoins) elCoins.textContent = totalCoins.toLocaleString();

  if (slotAxe) {
    slotAxe.textContent = `1: 🪓 ${AXE_NAMES[state.axeLevel]}`;
    slotAxe.classList.toggle('is-active', state.equippedSlot === 'axe');
  }
  if (slotPick) {
    slotPick.textContent = `2: ⛏️ ${PICK_NAMES[state.pickLevel]}`;
    slotPick.classList.toggle('is-active', state.equippedSlot === 'pick');
  }
  if (slotSpear) {
    slotSpear.textContent = `3: 🗡️ ${SPEAR_NAMES[state.spearLevel]}`;
    slotSpear.classList.toggle('is-active', state.equippedSlot === 'spear');
  }
  if (btnTorch) {
    btnTorch.textContent = `4: 💡 Torch ${state.torchOn ? 'ON' : 'OFF'} (${Math.round(state.battery)}%)`;
  }
  if (btnEat) {
    btnEat.textContent = state.meat > 0 ? `Q: 🍖 Meat (${state.meat})` : `Q: 🫐 Eat (${state.berries})`;
  }
  updateToolViewmodel();
}

function getCraftRecipes() {
  return [
    {
      id: 'good_axe',
      title: '🪓 Good Axe',
      desc: '2x Tree Chop Speed • 24 Combat Dmg',
      costText: '4 🪵 + 3 🪨',
      owned: state.axeLevel >= 2,
      canAfford: state.wood >= 4 && state.stone >= 3,
      craft() {
        state.wood -= 4; state.stone -= 3;
        state.axeLevel = 2; state.equippedSlot = 'axe';
        return '🪓 Crafted Good Axe!';
      },
    },
    {
      id: 'strong_axe',
      title: '🪓 Strong Axe',
      desc: '1-Hit Trees • 34 Combat Dmg',
      costText: '6 🪵 + 4 🟠 Iron',
      owned: state.axeLevel >= 3,
      canAfford: state.wood >= 6 && state.iron >= 4,
      craft() {
        state.wood -= 6; state.iron -= 4;
        state.axeLevel = 3; state.equippedSlot = 'axe';
        return '🪓 Crafted Strong Axe!';
      },
    },
    {
      id: 'iron_pick',
      title: '⛏️ Iron Pickaxe',
      desc: 'Required to mine Iron & Crystal in the Mine!',
      costText: '4 🪵 + 4 🪨 + 2 ⚫ Coal',
      owned: state.pickLevel >= 2,
      canAfford: state.wood >= 4 && state.stone >= 4 && state.coal >= 2,
      craft() {
        state.wood -= 4; state.stone -= 4; state.coal -= 2;
        state.pickLevel = 2; state.equippedSlot = 'pick';
        return '⛏️ Crafted Iron Pickaxe! Head to the Mine!';
      },
    },
    {
      id: 'crystal_pick',
      title: '⛏️ Crystal Pickaxe',
      desc: '3x Mining Speed + Bonus Ore!',
      costText: '4 🟠 Iron + 3 💎 Crystal',
      owned: state.pickLevel >= 3,
      canAfford: state.iron >= 4 && state.crystal >= 3,
      craft() {
        state.iron -= 4; state.crystal -= 3;
        state.pickLevel = 3; state.equippedSlot = 'pick';
        return '💎 Crafted Crystal Pickaxe!';
      },
    },
    {
      id: 'wood_spear',
      title: '🗡️ Wood Spear',
      desc: 'Long Reach • 30 Dmg vs Wolves',
      costText: '4 🪵 + 2 🪨',
      owned: state.spearLevel >= 1,
      canAfford: state.wood >= 4 && state.stone >= 2,
      craft() {
        state.wood -= 4; state.stone -= 2;
        state.spearLevel = 1; state.equippedSlot = 'spear';
        return '🗡️ Crafted Wood Spear!';
      },
    },
    {
      id: 'fang_spear',
      title: '🗡️ Fang Spear',
      desc: '48 Dmg + Heavy Knockback vs Alpha Wolves!',
      costText: '4 🟠 Iron + 2 🦴 Wolf Fang',
      owned: state.spearLevel >= 2,
      canAfford: state.iron >= 4 && state.fang >= 2,
      craft() {
        state.iron -= 4; state.fang -= 2;
        state.spearLevel = 2; state.equippedSlot = 'spear';
        return '🗡️ Crafted Fang Spear!';
      },
    },
    {
      id: 'torch_up',
      title: `🔦 Upgrade Torch (Lv.${state.torchLevel + 1})`,
      desc: 'Brighter Beam, Longer Battery & Deer Stun',
      costText: state.torchLevel === 1 ? '3 🪵 + 2 ⚫ Coal' : '3 🟠 Iron + 2 💎 Crystal',
      owned: state.torchLevel >= 4,
      canAfford: state.torchLevel === 1 ? (state.wood >= 3 && state.coal >= 2) : (state.iron >= 3 && state.crystal >= 2),
      craft() {
        if (state.torchLevel === 1) { state.wood -= 3; state.coal -= 2; }
        else { state.iron -= 3; state.crystal -= 2; }
        state.torchLevel += 1;
        state.battery = 100;
        return `🔦 Torch upgraded to Lv.${state.torchLevel}!`;
      },
    },
    {
      id: 'wall_build',
      title: '🪵 Build Camp Barricade',
      desc: `Builds 1 perimeter wall (${world.walls.filter((w) => w.built).length}/8 built)`,
      costText: '4 🪵 + 2 🪨',
      owned: world.walls.every((w) => w.built && w.hp >= w.maxHp),
      canAfford: state.wood >= 4 && state.stone >= 2,
      craft() {
        const slot = world.walls
          .filter((w) => !w.built)
          .sort((a, b) => a.pos.distanceTo(state.pos) - b.pos.distanceTo(state.pos))[0];
        if (!slot) {
          const dmgWall = world.walls.find((w) => w.built && w.hp < w.maxHp);
          if (!dmgWall) return null;
          state.wood -= 4; state.stone -= 2;
          dmgWall.setBuilt(true, dmgWall.maxHp);
          mp?.sendEvent?.('build_wall', { id: dmgWall.id });
          return '🪵 Repaired Camp Barricade!';
        }
        state.wood -= 4; state.stone -= 2;
        slot.setBuilt(true, slot.maxHp);
        mp?.sendEvent?.('build_wall', { id: slot.id });
        return '🪵 Camp Barricade Built!';
      },
    },
  ];
}

function renderCraftMenu() {
  if (!elCraftGrid) return;
  elCraftGrid.innerHTML = '';
  for (const r of getCraftRecipes()) {
    const card = document.createElement('div');
    card.className = 'craft-item';
    const h3 = document.createElement('h3');
    h3.textContent = r.title;
    const desc = document.createElement('p');
    desc.textContent = `${r.desc} • Cost: ${r.costText}`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `btn ${r.owned ? '' : (r.canAfford ? 'btn-play' : '')}`;
    btn.disabled = r.owned || !r.canAfford;
    btn.textContent = r.owned ? '✅ Owned' : (r.canAfford ? 'Craft' : `Need ${r.costText}`);
    btn.addEventListener('click', () => {
      if (r.owned || !r.canAfford) return;
      const msg = r.craft();
      if (msg) {
        sfx.reward();
        haptic(15);
        showAlert(msg, 2.5);
        updateHUD();
        renderCraftMenu();
      }
    });
    card.append(h3, desc, btn);
    elCraftGrid.appendChild(card);
  }
}

function toggleCraftMenu(force) {
  state.craftOpen = typeof force === 'boolean' ? force : !state.craftOpen;
  if (elCraftOverlay) elCraftOverlay.hidden = !state.craftOpen;
  if (state.craftOpen) renderCraftMenu();
}

function resetRun(broadcast = true) {
  state.pos.set(0, 0, 5.5);
  state.yaw = 0;
  state.pitch = 0.06;
  state.hp = 100;
  state.maxHp = 100;
  state.wood = 2;
  state.stone = 0;
  state.coal = 0;
  state.iron = 0;
  state.crystal = 0;
  state.berries = 2;
  state.meat = 0;
  state.fang = 0;
  state.axeLevel = 1;
  state.pickLevel = 1;
  state.spearLevel = 0;
  state.equippedSlot = 'axe';
  state.torchLevel = 1;
  state.torchOn = false;
  state.battery = 100;
  state.dead = false;
  state.won = false;
  state.night = 1;
  state.isNight = false;
  state.phaseTimer = DAY_LEN;
  state.tNightVisual = 0;
  state.fireLevel = 1;
  state.fireFuel = 80;
  state.discoveredMine = false;
  state.wasDeerScared = false;
  toggleCraftMenu(false);

  world.setFireLevel(1, 0.8);
  world.setDayNight(0, false);
  world.trees.forEach((t) => { t.hp = t.maxHp; t.respawnTimer = 0; t.mesh.visible = true; });
  world.bushes.forEach((b) => { b.setReady(true); b.respawnTimer = 0; });
  world.stones.forEach((s) => { s.hp = s.maxHp; s.respawnTimer = 0; s.mesh.visible = true; });
  world.ores.forEach((o) => { o.hp = o.maxHp; o.respawnTimer = 0; o.mesh.visible = true; });
  world.crates.forEach((c) => c.setOpened(false));
  world.friends.forEach((f) => f.setRescued(false));
  world.walls.forEach((w) => w.setBuilt(false, 120));
  creatures.resetAll(1);

  if (elOverlay) elOverlay.hidden = true;
  if (elVignette) elVignette.classList.remove('active');
  mp?.setSpectate?.(null);
  updateHUD(true);
  showAlert('📖 Your 4 friends vanished in the woods! Follow yellow SOS beacons, explore the Mine & guard the fire!', 5.2);
  if (broadcast) mp?.sendEvent?.('round_reset', {});
}

// Multiplayer Setup
const mp = createMultiplayer({
  roomId: 'forest-99',
  scene,
  session,
  equipped,
  onEvent(payload) {
    if (!payload) return;
    const { type, data } = payload;
    if (type === 'forest_state' && data) {
      state.lastNet = data;
    } else if (type === 'gather_node' && data) {
      if (data.kind === 'tree') {
        const t = world.trees.find((x) => x.id === data.id);
        if (t) { t.hp = 0; t.respawnTimer = 24; t.mesh.visible = false; }
      } else if (data.kind === 'bush') {
        const b = world.bushes.find((x) => x.id === data.id);
        if (b) { b.setReady(false); b.respawnTimer = 20; }
      } else if (data.kind === 'stone') {
        const s = world.stones.find((x) => x.id === data.id);
        if (s) { s.hp = 0; s.respawnTimer = 28; s.mesh.visible = false; }
      } else if (data.kind === 'ore') {
        const o = world.ores.find((x) => x.id === data.id);
        if (o) { o.hp = 0; o.respawnTimer = 35; o.mesh.visible = false; }
      } else if (data.kind === 'crate') {
        const c = world.crates.find((x) => x.id === data.id);
        if (c) c.setOpened(true);
      }
    } else if (type === 'rescue_friend' && data) {
      const f = world.friends.find((x) => x.id === data.id);
      if (f && !f.rescued) {
        f.setRescued(true);
        showAlert(`🎉 ${f.name} was rescued! (${f.bonus})`, 3.5);
      }
    } else if (type === 'fuel_fire' && data) {
      state.fireFuel = Math.min(100, state.fireFuel + (data.amount || 35));
      if (data.level) state.fireLevel = data.level;
      world.setFireLevel(state.fireLevel, state.fireFuel / 100);
    } else if (type === 'build_wall' && data) {
      const w = world.walls.find((x) => x.id === data.id);
      if (w) w.setBuilt(true, w.maxHp);
    } else if (type === 'round_reset') {
      resetRun(false);
    }
  },
});

function isRoomHost() {
  if (!mp?.clientId) return true;
  const ids = [mp.clientId, ...(mp.remotes ? [...mp.remotes.keys()] : [])].filter(Boolean).sort();
  return ids[0] === mp.clientId;
}

// Primary Swing / Gather / Combat / Rescue Action
function performSwing() {
  if (state.dead || state.won || state.gatherCd > 0 || state.craftOpen) return;
  state.gatherCd = 0.28;
  state.swingTimer = 0.24;

  const buffs = getFriendBuffs();

  // 1. Check Combat vs Nearby Wolves
  const bestDmg = Math.max(
    12,
    state.axeLevel === 3 ? 34 : (state.axeLevel === 2 ? 24 : 14),
    state.spearLevel === 2 ? 48 : (state.spearLevel === 1 ? 30 : 0),
  ) * buffs.dmgMult;
  const reach = state.spearLevel > 0 ? (state.spearLevel === 2 ? 4.8 : 4.4) : 3.6;
  const kb = state.spearLevel === 2 ? 6.5 : 4.2;

  const hitWolf = creatures.damageNearbyWolf(state.pos, state.yaw, reach, Math.round(bestDmg), kb);
  if (hitWolf) {
    sfx.hit?.(true);
    haptic(16);
    camJuice.addTrauma(0.22);
    vfx.sparkles(hitWolf.pos.clone().setY(1.2), '#ef4444', 10, 8);
    floatText.spawn(hitWolf.pos.clone().setY(2.0), `-${hitWolf.damage}`, { color: '#fca5a5' });
    if (hitWolf.killed) {
      state.fang += hitWolf.isAlpha ? 2 : 1;
      state.meat += 1;
      sfx.reward();
      showAlert(`🐺 Defeated ${hitWolf.isAlpha ? 'Alpha Wolf' : 'Shadow Wolf'}! +Wolf Fang & Meat!`, 2.2);
    }
    updateHUD();
    return;
  }

  // 2. Check Rescuing Trapped Friends
  for (const f of world.friends) {
    if (f.rescued) continue;
    if (Math.hypot(state.pos.x - f.pos.x, state.pos.z - f.pos.z) < 4.2) {
      const guards = creatures.getGuardsAliveCount(f.id);
      if (guards > 0) {
        showAlert(`🐺 Defeat ${guards} guarding wolf(ves) to free ${f.name}!`, 2.2);
        sfx.error?.();
        return;
      }
      f.setRescued(true);
      if (f.id === 'leo') state.hp = Math.min(120, state.hp + 20);
      totalCoins = addCoins(session.username, 35);
      awardXp(session.username, 40);
      sfx.win();
      haptic(25);
      vfx.confetti(state.pos.clone().setY(2.0), 28);
      mp?.sendEvent?.('rescue_friend', { id: f.id });
      const rescuedCount = world.friends.filter((x) => x.rescued).length;
      if (rescuedCount >= 4) {
        totalCoins = addCoins(session.username, 100);
        showAlert(`🎉 ALL 4 FRIENDS SAVED! +100 DashBitz! (${f.bonus})`, 4.5);
      } else {
        showAlert(`🎉 Rescued ${f.name}! (${rescuedCount}/4) • ${f.bonus}`, 3.8);
      }
      updateHUD();
      return;
    }
  }

  // 3. Check Supply Crates
  for (const c of world.crates) {
    if (c.opened) continue;
    if (Math.hypot(state.pos.x - c.pos.x, state.pos.z - c.pos.z) < 3.4) {
      c.setOpened(true);
      state.wood += 4;
      state.coal += 2;
      state.iron += 2;
      state.berries += 2;
      sfx.reward();
      haptic(14);
      vfx.sparkles(c.pos.clone().setY(1.0), '#fbbf24', 14, 9);
      floatText.spawn(c.pos.clone().setY(1.8), '+4🪵 +2⚫ +2🟠', { color: '#fde047' });
      mp?.sendEvent?.('gather_node', { kind: 'crate', id: c.id });
      updateHUD();
      return;
    }
  }

  // 4. Check Mine Ores (Coal, Iron, Crystal)
  for (const o of world.ores) {
    if (!o.mesh.visible) continue;
    if (Math.hypot(state.pos.x - o.pos.x, state.pos.z - o.pos.z) < 3.6) {
      if ((o.kind === 'iron' || o.kind === 'crystal') && state.pickLevel < 2) {
        showAlert('⛏️ Craft an Iron Pickaxe (C) to mine Iron & Crystal!', 2.2);
        sfx.error?.();
        return;
      }
      o.hp -= state.pickLevel;
      sfx.hit?.(false);
      haptic(12);
      camJuice.addTrauma(0.16);
      const color = o.kind === 'crystal' ? '#22d3ee' : (o.kind === 'iron' ? '#fb923c' : '#94a3b8');
      vfx.sparkles(o.pos.clone().setY(1.1), color, 10, 8);
      if (o.hp <= 0) {
        o.mesh.visible = false;
        o.respawnTimer = 35;
        const amt = (state.pickLevel >= 3 ? 3 : 2) + buffs.gatherBonus;
        state[o.kind] += amt;
        sfx.reward();
        const icon = o.kind === 'crystal' ? '💎' : (o.kind === 'iron' ? '🟠' : '⚫');
        floatText.spawn(o.pos.clone().setY(2.0), `+${amt} ${icon}`, { color });
        mp?.sendEvent?.('gather_node', { kind: 'ore', id: o.id });
      } else {
        floatText.spawn(o.pos.clone().setY(1.8), 'Clink!', { color });
      }
      updateHUD();
      return;
    }
  }

  // 5. Check Trees
  for (const t of world.trees) {
    if (!t.mesh.visible) continue;
    if (Math.hypot(state.pos.x - t.pos.x, state.pos.z - t.pos.z) < 3.8) {
      t.hp -= state.axeLevel;
      sfx.hit?.(false);
      haptic(10);
      camJuice.addTrauma(0.14);
      vfx.sparkles(t.pos.clone().setY(1.8), '#a3e635', 8, 8);
      if (t.hp <= 0) {
        t.mesh.visible = false;
        t.respawnTimer = 24;
        const amt = 2 + (state.axeLevel - 1) + buffs.gatherBonus;
        state.wood += amt;
        sfx.reward();
        floatText.spawn(t.pos.clone().setY(2.4), `+${amt} 🪵`, { color: '#bef264' });
        mp?.sendEvent?.('gather_node', { kind: 'tree', id: t.id });
      } else {
        floatText.spawn(t.pos.clone().setY(2.2), 'Chop!', { color: '#fde047' });
      }
      updateHUD();
      return;
    }
  }

  // 6. Check Berry Bushes
  for (const b of world.bushes) {
    if (!b.ready) continue;
    if (Math.hypot(state.pos.x - b.pos.x, state.pos.z - b.pos.z) < 3.3) {
      b.setReady(false);
      b.respawnTimer = 20;
      state.berries += 2;
      sfx.coin(2);
      haptic(8);
      vfx.sparkles(b.pos.clone().setY(1.0), '#f472b6', 8, 7);
      floatText.spawn(b.pos.clone().setY(1.8), '+2 🫐', { color: '#f472b6' });
      mp?.sendEvent?.('gather_node', { kind: 'bush', id: b.id });
      updateHUD();
      return;
    }
  }

  // 7. Check Stone Boulders
  for (const s of world.stones) {
    if (!s.mesh.visible) continue;
    if (Math.hypot(state.pos.x - s.pos.x, state.pos.z - s.pos.z) < 3.6) {
      s.hp -= state.pickLevel;
      sfx.hit?.(false);
      haptic(12);
      camJuice.addTrauma(0.16);
      vfx.sparkles(s.pos.clone().setY(1.2), '#94a3b8', 8, 8);
      if (s.hp <= 0) {
        s.mesh.visible = false;
        s.respawnTimer = 28;
        const amt = 2 + (state.pickLevel - 1) + buffs.gatherBonus;
        state.stone += amt;
        sfx.reward();
        floatText.spawn(s.pos.clone().setY(2.0), `+${amt} 🪨`, { color: '#cbd5e1' });
        mp?.sendEvent?.('gather_node', { kind: 'stone', id: s.id });
      } else {
        floatText.spawn(s.pos.clone().setY(1.8), 'Mine!', { color: '#cbd5e1' });
      }
      updateHUD();
      return;
    }
  }
}

function fuelCampfire() {
  if (state.dead || state.won) return;
  if (state.pos.distanceTo(world.firePos) > 8.5) {
    showAlert('Move closer to the campfire to fuel it!', 1.8);
    sfx.error?.();
    return;
  }
  let amount = 0;
  if (state.coal >= 1) {
    state.coal -= 1;
    amount = 55;
  } else if (state.wood >= 2) {
    state.wood -= 2;
    amount = 35;
  } else {
    showAlert('Need 2 Wood 🪵 or 1 Coal ⚫ to fuel the campfire!', 2.0);
    sfx.error?.();
    return;
  }
  state.fireFuel = Math.min(100, state.fireFuel + amount);
  let leveledUp = false;
  if (state.fireFuel >= 95 && state.fireLevel < 5) {
    state.fireLevel += 1;
    leveledUp = true;
    showAlert(`🔥 Campfire upgraded to Lv.${state.fireLevel}! Safe zone expanded!`, 2.6);
  }
  world.setFireLevel(state.fireLevel, state.fireFuel / 100);
  if (leveledUp) {
    sfx.win();
    vfx.pulseRing(new THREE.Vector3(0, 0.5, 0), '#fb923c', 9, 0.55);
  } else {
    sfx.reward();
  }
  haptic(14);
  vfx.sparkles(new THREE.Vector3(0, 1.5, 0), '#fb923c', 14, 10);
  mp?.sendEvent?.('fuel_fire', { level: state.fireLevel, amount });
  updateHUD();
}

function eatFood() {
  if (state.dead || state.won) return;
  if (state.hp >= state.maxHp) return;
  if (state.meat > 0) {
    state.meat -= 1;
    state.hp = Math.min(state.maxHp, state.hp + 45);
    floatText.spawn(state.pos.clone().setY(2.5), '+45 ❤️', { color: '#4ade80' });
  } else if (state.berries > 0) {
    state.berries -= 1;
    state.hp = Math.min(state.maxHp, state.hp + 25);
    floatText.spawn(state.pos.clone().setY(2.5), '+25 ❤️', { color: '#4ade80' });
  } else {
    showAlert('No berries or meat left!', 1.8);
    sfx.error?.();
    return;
  }
  sfx.coin(3);
  haptic(10);
  updateHUD();
}

function toggleTorch() {
  if (state.dead || state.won) return;
  if (!state.torchOn && state.battery <= 1) {
    showAlert('Torch battery empty! Recharge in camp or daytime.', 1.8);
    return;
  }
  state.torchOn = !state.torchOn;
  sfx.click();
  updateHUD();
}

// Input Wiring
const keys = new Set();
let dragLook = false;
let lastMouseX = 0;
let lastMouseY = 0;
let joyX = 0;
let joyY = 0;
let ambientStarted = false;

function ensureAmbient() {
  if (!ambientStarted && !sfx.muted) {
    ambientStarted = startAmbient('forest');
  }
}

window.addEventListener('pagehide', () => stopAmbient(), { once: true });

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  ensureAmbient();
  keys.add(e.code);
  if (e.code === 'KeyC') { toggleCraftMenu(); return; }
  if (e.code === 'Escape' && state.craftOpen) { toggleCraftMenu(false); return; }
  if (state.craftOpen) return;

  if (e.code === 'Space' || e.code === 'KeyE') { e.preventDefault(); performSwing(); }
  if (e.code === 'KeyF') fuelCampfire();
  if (e.code === 'Digit1') { state.equippedSlot = 'axe'; updateHUD(); }
  if (e.code === 'Digit2') { state.equippedSlot = 'pick'; updateHUD(); }
  if (e.code === 'Digit3') { state.equippedSlot = 'spear'; updateHUD(); }
  if (e.code === 'Digit4' || e.code === 'KeyT') toggleTorch();
  if (e.code === 'Digit5' || e.code === 'KeyQ') eatFood();
  if (e.code === 'KeyM') {
    const muted = sfx.toggleMute();
    syncMuteBtn();
    if (muted) { stopAmbient(); ambientStarted = false; }
    else ensureAmbient();
  }
});

let tabPaused = false;
const btnMute = $('btn-mute');
const syncMuteBtn = () => {
  if (btnMute) btnMute.textContent = sfx.muted ? '🔇' : '🔊';
};
syncMuteBtn();
if (btnMute) {
  btnMute.onclick = () => {
    const muted = sfx.toggleMute();
    syncMuteBtn();
    if (muted) { stopAmbient(); ambientStarted = false; }
    else ensureAmbient();
  };
}
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => { keys.clear(); dragLook = false; tabPaused = true; });
window.addEventListener('focus', () => { tabPaused = false; });
document.addEventListener('visibilitychange', () => {
  tabPaused = document.hidden;
  if (document.hidden) { keys.clear(); dragLook = false; }
});

let downPt = { x: 0, y: 0 };
canvas.addEventListener('mousedown', (e) => {
  sfx.unlock();
  ensureAmbient();
  downPt = { x: e.clientX, y: e.clientY };
  if (e.button === 0 || e.button === 2) {
    dragLook = true;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
  }
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0 && Math.hypot(e.clientX - downPt.x, e.clientY - downPt.y) < 6) {
    performSwing();
  }
  dragLook = false;
});
window.addEventListener('mousemove', (e) => {
  if (!dragLook && document.pointerLockElement !== canvas) return;
  const dx = document.pointerLockElement === canvas ? e.movementX : (e.clientX - lastMouseX);
  const dy = document.pointerLockElement === canvas ? e.movementY : (e.clientY - lastMouseY);
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
  state.yaw -= dx * 0.005;
  state.pitch = Math.max(-0.65, Math.min(0.85, state.pitch - dy * 0.0045));
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// Touch Camera Drag
let camTouchId = null;
let camTouchX = 0;
let camTouchY = 0;
canvas.addEventListener('touchstart', (e) => {
  sfx.unlock();
  ensureAmbient();
  if (camTouchId === null && e.changedTouches.length) {
    const t = e.changedTouches[0];
    camTouchId = t.identifier;
    camTouchX = t.clientX;
    camTouchY = t.clientY;
  }
}, { passive: true });
canvas.addEventListener('touchmove', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === camTouchId) {
      const dx = t.clientX - camTouchX;
      const dy = t.clientY - camTouchY;
      camTouchX = t.clientX;
      camTouchY = t.clientY;
      state.yaw -= dx * 0.0065;
      state.pitch = Math.max(-0.65, Math.min(0.85, state.pitch - dy * 0.0055));
    }
  }
}, { passive: true });
const endCamTouch = (e) => {
  for (const t of e.changedTouches) if (t.identifier === camTouchId) camTouchId = null;
};
canvas.addEventListener('touchend', endCamTouch);
canvas.addEventListener('touchcancel', endCamTouch);

// Touch Joystick
const joyBase = $('touch-joy-base');
const joyKnob = $('touch-joy-knob');
if (joyBase && joyKnob) {
  let joyId = null;
  const maxR = 36;
  const updateJoy = (t) => {
    const rect = joyBase.getBoundingClientRect();
    let dx = t.clientX - (rect.left + rect.width / 2);
    let dy = t.clientY - (rect.top + rect.height / 2);
    const d = Math.hypot(dx, dy);
    if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
    joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    joyX = dx / maxR;
    joyY = -dy / maxR;
  };
  joyBase.addEventListener('touchstart', (e) => {
    e.preventDefault();
    ensureAmbient();
    if (joyId === null && e.changedTouches.length) {
      joyId = e.changedTouches[0].identifier;
      updateJoy(e.changedTouches[0]);
    }
  }, { passive: false });
  joyBase.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) if (t.identifier === joyId) updateJoy(t);
  }, { passive: false });
  const endJoy = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyId) {
        joyId = null;
        joyX = 0; joyY = 0;
        joyKnob.style.transform = 'translate(0px, 0px)';
      }
    }
  };
  joyBase.addEventListener('touchend', endJoy);
  joyBase.addEventListener('touchcancel', endJoy);
}

$('btn-home')?.addEventListener('click', () => { location.href = 'home.html'; });
slotAxe?.addEventListener('click', () => { state.equippedSlot = 'axe'; updateHUD(); });
slotPick?.addEventListener('click', () => { state.equippedSlot = 'pick'; updateHUD(); });
slotSpear?.addEventListener('click', () => { state.equippedSlot = 'spear'; updateHUD(); });
btnGather?.addEventListener('click', performSwing);
btnFire?.addEventListener('click', fuelCampfire);
btnCraftMenu?.addEventListener('click', () => toggleCraftMenu());
btnCloseCraft?.addEventListener('click', () => toggleCraftMenu(false));
elCraftOverlay?.addEventListener('click', (e) => {
  if (e.target === elCraftOverlay) toggleCraftMenu(false);
});
btnEat?.addEventListener('click', eatFood);
btnTorch?.addEventListener('click', toggleTorch);
$('touch-gather')?.addEventListener('click', performSwing);
$('touch-fire')?.addEventListener('click', fuelCampfire);
$('touch-craft')?.addEventListener('click', () => toggleCraftMenu());
$('touch-torch')?.addEventListener('click', toggleTorch);
btnSpectatePov?.addEventListener('click', () => {
  if (elOverlay) elOverlay.hidden = true;
  mp?.cycleSpectate?.(1);
});
btnRestart?.addEventListener('click', () => resetRun(true));

function drawMinimap() {
  if (!minimapCtx) return;
  const w = minimapCanvas.width;
  const h = minimapCanvas.height;
  const cx = w / 2;
  const cy = h / 2;
  const r = w / 2 - 4;
  const range = 95;

  minimapCtx.clearRect(0, 0, w, h);
  minimapCtx.save();
  minimapCtx.beginPath();
  minimapCtx.arc(cx, cy, r, 0, Math.PI * 2);
  minimapCtx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  minimapCtx.fill();
  minimapCtx.clip();

  const cos = Math.cos(state.yaw);
  const sin = Math.sin(state.yaw);
  const toMap = (wx, wz) => {
    const dx = wx - state.pos.x;
    const dz = wz - state.pos.z;
    const rx = (dx * cos - dz * sin) / range * r;
    const ry = (dx * sin + dz * cos) / range * r;
    return [cx + rx, cy + ry];
  };

  // Campfire
  const [fx, fy] = toMap(0, 0);
  minimapCtx.fillStyle = '#fb923c';
  minimapCtx.beginPath();
  minimapCtx.arc(fx, fy, 4.5, 0, Math.PI * 2);
  minimapCtx.fill();

  // Mine
  const [mx, my] = toMap(MINE_CENTER.x, MINE_CENTER.z);
  minimapCtx.fillStyle = '#22d3ee';
  minimapCtx.fillRect(mx - 4, my - 4, 8, 8);

  // Friends
  for (const f of world.friends) {
    const [px, py] = toMap(f.pos.x, f.pos.z);
    minimapCtx.fillStyle = f.rescued ? '#4ade80' : '#facc15';
    minimapCtx.beginPath();
    minimapCtx.arc(px, py, f.rescued ? 3 : 4, 0, Math.PI * 2);
    minimapCtx.fill();
  }

  // Nearby Wolves / Deer
  minimapCtx.fillStyle = '#ef4444';
  for (const wolf of creatures.wolves) {
    if (!wolf.active) continue;
    if (Math.hypot(wolf.pos.x - state.pos.x, wolf.pos.z - state.pos.z) > 55) continue;
    const [wx, wy] = toMap(wolf.pos.x, wolf.pos.z);
    minimapCtx.beginPath();
    minimapCtx.arc(wx, wy, 2.5, 0, Math.PI * 2);
    minimapCtx.fill();
  }

  // Player Arrow
  minimapCtx.fillStyle = '#ffffff';
  minimapCtx.beginPath();
  minimapCtx.moveTo(cx, cy - 5);
  minimapCtx.lineTo(cx - 4, cy + 4);
  minimapCtx.lineTo(cx + 4, cy + 4);
  minimapCtx.closePath();
  minimapCtx.fill();
  minimapCtx.restore();
}

function onNightSurvived(nightNum) {
  const isBloodMoon = nightNum % 5 === 0;
  const mult = isBloodMoon ? 2 : 1;
  const dbReward = (15 + nightNum * 2) * mult;
  const xpReward = 25 * mult;
  totalCoins = addCoins(session.username, dbReward);
  updateChallengeProgress(session.username, 'coins', dbReward);
  awardXp(session.username, xpReward);
  updateChallengeProgress(session.username, 'xp_earned', xpReward);
  submitLeaderboardScore('forest', nightNum, null, session);
  checkAutoBadges(session.username, { obbyWon: true, coins: totalCoins });
  sfx.win();
  haptic(22);
  vfx.confetti(state.pos.clone().setY(2.2), isBloodMoon ? 42 : 26);
  showAlert(
    isBloodMoon
      ? `🌅 BLOOD MOON ${nightNum} SURVIVED! 2x Bonus: +${dbReward} DashBitz & +${xpReward} XP!`
      : `🌅 Night ${nightNum} Survived! +${dbReward} DashBitz & +${xpReward} XP!`,
    3.8,
  );
  if (nightNum >= 99) {
    state.won = true;
    if (elRoundTitle) elRoundTitle.textContent = '99 Nights Complete!';
    if (elRoundSub) elRoundSub.textContent = `You conquered the forest with ${getFriendBuffs().count}/4 friends saved!`;
    if (elOverlay) elOverlay.hidden = false;
  }
}

function triggerDefeat() {
  state.dead = true;
  toggleCraftMenu(false);
  sfx.oof();
  haptic(35);
  camJuice.addTrauma(0.7);
  if (elRoundTitle) elRoundTitle.textContent = `Fallen on Night ${state.night}`;
  if (elRoundSub) elRoundSub.textContent = 'Watch surviving teammates POV or start a new run!';
  if (btnSpectatePov) btnSpectatePov.hidden = !(mp?.remotes && mp.remotes.size > 0);
  if (elOverlay) elOverlay.hidden = false;
}

resetRun(false);
setTimeout(() => $('loading')?.classList.add('hide'), 220);

let lastTime = performance.now();
const moveVec = new THREE.Vector3();

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (tabPaused) {
    renderer.render(scene, camera);
    return;
  }

  world.update(dt, now * 0.001);
  vfx.update(dt);
  if (state.gatherCd > 0) state.gatherCd = Math.max(0, state.gatherCd - dt);
  if (state.alertTimer > 0) {
    state.alertTimer -= dt;
    if (state.alertTimer <= 0 && elAlert) elAlert.hidden = true;
  }

  // First-person Tool Swing Animation
  if (state.swingTimer > 0) {
    state.swingTimer = Math.max(0, state.swingTimer - dt);
    const p = Math.sin((state.swingTimer / 0.24) * Math.PI);
    toolGroup.rotation.set(-p * 0.95, p * 0.35, p * 0.25);
    toolGroup.position.set(0.46 - p * 0.14, -0.36 - p * 0.08, -0.68 - p * 0.12);
  } else {
    toolGroup.rotation.set(0, 0, 0);
    toolGroup.position.set(0.46, -0.36, -0.68);
  }

  // Node Respawns
  for (const t of world.trees) {
    if (!t.mesh.visible && t.respawnTimer > 0) {
      t.respawnTimer -= dt;
      if (t.respawnTimer <= 0) { t.hp = t.maxHp; t.mesh.visible = true; }
    }
  }
  for (const b of world.bushes) {
    if (!b.ready && b.respawnTimer > 0) {
      b.respawnTimer -= dt;
      if (b.respawnTimer <= 0) b.setReady(true);
    }
  }
  for (const s of world.stones) {
    if (!s.mesh.visible && s.respawnTimer > 0) {
      s.respawnTimer -= dt;
      if (s.respawnTimer <= 0) { s.hp = s.maxHp; s.mesh.visible = true; }
    }
  }
  for (const o of world.ores) {
    if (!o.mesh.visible && o.respawnTimer > 0) {
      o.respawnTimer -= dt;
      if (o.respawnTimer <= 0) { o.hp = o.maxHp; o.mesh.visible = true; }
    }
  }

  // Movement
  const spec = mp?.getSpectateTarget?.();
  let speed = 0;
  if (!state.dead && !state.won && !spec && !state.craftOpen) {
    let f = joyY;
    let r = joyX;
    if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) r += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) r -= 1;

    const sy = Math.sin(state.yaw);
    const cy = Math.cos(state.yaw);
    moveVec.set(-sy * f + cy * r, 0, -cy * f - sy * r);
    if (moveVec.lengthSq() > 0.001) {
      moveVec.normalize();
      const sprinting = keys.has('ShiftLeft') || keys.has('ShiftRight');
      speed = sprinting ? 12.6 : 9.4;
      state.pos.addScaledVector(moveVec, speed * dt);
      state.pos.x = Math.max(-WORLD_HALF, Math.min(WORLD_HALF, state.pos.x));
      state.pos.z = Math.max(-WORLD_HALF, Math.min(WORLD_HALF, state.pos.z));
    }
  }

  // Torch Battery & SpotLight
  if (state.torchOn) {
    state.battery = Math.max(0, state.battery - (4.5 / state.torchLevel) * dt);
    if (state.battery <= 0) state.torchOn = false;
  } else {
    const inCamp = state.pos.distanceTo(world.firePos) < (8 + state.fireLevel * 2.5);
    const chargeRate = (!state.isNight || inCamp) ? 15 : 3;
    state.battery = Math.min(100, state.battery + chargeRate * dt);
  }
  torchLight.intensity = state.torchOn ? (3.2 + state.torchLevel * 0.9) : 0;
  torchLight.position.set(state.pos.x, state.pos.y + 2.2, state.pos.z);
  torchTarget.position.set(
    state.pos.x - Math.sin(state.yaw) * 12,
    state.pos.y + 1.8 - Math.sin(state.pitch) * 4,
    state.pos.z - Math.cos(state.yaw) * 12,
  );

  // Day/Night, Campfire & Creatures
  const buffs = getFriendBuffs();
  const fireRadius = 8.2 + state.fireLevel * 2.6;
  const isBloodMoon = state.night % 5 === 0;
  if (isRoomHost()) {
    const burnRate = (state.isNight ? 1.5 : 0.55) * buffs.fireSlow;
    state.fireFuel = Math.max(0, state.fireFuel - burnRate * dt);
    world.setFireLevel(state.fireLevel, state.fireFuel / 100);

    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      if (!state.isNight) {
        state.isNight = true;
        state.phaseTimer = NIGHT_LEN;
        creatures.resetNight(state.night);
        showAlert(
          isBloodMoon
            ? `🩸 BLOOD MOON (Night ${state.night})! The Deer is enraged—stay inside the fire ring!`
            : `🌑 Night ${state.night} has fallen! Stay near the glowing fire ring!`,
          3.8,
        );
      } else {
        const survived = state.night;
        state.isNight = false;
        state.night = Math.min(99, state.night + 1);
        state.phaseTimer = DAY_LEN;
        onNightSurvived(survived);
      }
    }

    const playersList = [
      { pos: state.pos, yaw: state.yaw, torchOn: state.torchOn, torchLevel: state.torchLevel, hp: state.hp },
      ...(mp?.remotes ? [...mp.remotes.values()].map((rm) => ({
        pos: rm.targetPos || rm.group?.position || new THREE.Vector3(),
        yaw: rm.camYaw || 0,
        torchOn: false,
        torchLevel: 1,
        hp: 100,
      })) : []),
    ];
    const cRes = creatures.update(dt, state.isNight, fireRadius, state.fireFuel, playersList, world.walls, isBloodMoon);
    if (cRes.deerScared && !state.wasDeerScared) {
      floatText.spawn(creatures.deer.pos.clone().setY(5.6), '⚡ BLINDED!', { color: '#fde047' });
    }
    state.wasDeerScared = !!cRes.deerScared;
    for (const hit of cRes.hits) {
      if (hit.target && hit.target.pos === state.pos && !state.dead && !state.won) {
        state.hp = Math.max(0, state.hp - hit.damage);
        sfx.oof();
        haptic(22);
        camJuice.addTrauma(0.48);
        showAlert(`⚠️ Attacked by ${hit.by}! (-${hit.damage} HP)`, 1.5);
        if (state.hp <= 0) triggerDefeat();
      }
    }
    if (elVignette) {
      elVignette.classList.toggle('active', (state.isNight || cRes.dangerDist < 10) && cRes.dangerDist < 12 && !state.dead);
    }

    state.syncCd -= dt;
    if (state.syncCd <= 0) {
      state.syncCd = 0.1;
      mp?.sendEvent?.('forest_state', {
        night: state.night,
        isNight: state.isNight,
        phaseTimer: state.phaseTimer,
        fireLevel: state.fireLevel,
        fireFuel: state.fireFuel,
        creatures: creatures.getState(),
      });
    }
  } else if (state.lastNet) {
    const net = state.lastNet;
    if (net.isNight && !state.isNight) showAlert(`🌑 Night ${net.night} has fallen!`, 2.6);
    if (!net.isNight && state.isNight) onNightSurvived(state.night);
    state.night = net.night ?? state.night;
    state.isNight = !!net.isNight;
    state.phaseTimer = net.phaseTimer ?? state.phaseTimer;
    state.fireLevel = net.fireLevel ?? state.fireLevel;
    state.fireFuel = net.fireFuel ?? state.fireFuel;
    world.setFireLevel(state.fireLevel, state.fireFuel / 100);
    if (net.creatures) creatures.applyNetworkState(net.creatures, dt);
    if (elVignette) elVignette.classList.toggle('active', state.isNight && !state.dead);
  }

  // Smooth Dawn/Dusk Sky + Mine Interior Darkness + Blood Moon
  const targetNight = state.isNight ? 1 : 0;
  state.tNightVisual += (targetNight - state.tNightVisual) * Math.min(1, dt * 1.6);
  const inMine = isInsideMine(state.pos.x, state.pos.z);
  if (inMine && !state.discoveredMine) {
    state.discoveredMine = true;
    showAlert('⛏️ Entered the Iron & Crystal Mine! Mine Coal & Iron—watch for Cave Wolves!', 4.0);
  }
  world.setDayNight(state.tNightVisual, inMine, isBloodMoon);

  // Contextual Prompts
  if (elAlert && state.alertTimer <= 0 && !state.dead && !state.won && !state.craftOpen) {
    let prompt = '';
    const nearFriend = world.friends.find((f) => !f.rescued && Math.hypot(state.pos.x - f.pos.x, state.pos.z - f.pos.z) < 4.5);
    if (nearFriend) {
      const g = creatures.getGuardsAliveCount(nearFriend.id);
      prompt = g > 0
        ? `🐺 Defeat ${g} guarding wolf(ves) to free ${nearFriend.name}!`
        : `🧑 [Space/E] Rescue ${nearFriend.name}!`;
    } else if (state.pos.distanceTo(world.benchPos) <= 3.6) {
      prompt = '🛠️ [C] Open Workbench & Craft Tools';
    } else if (state.pos.distanceTo(world.firePos) <= 6.0 && (state.coal >= 1 || state.wood >= 2)) {
      prompt = state.coal >= 1 ? '🔥 [F] Fuel Campfire (1 Coal ⚫)' : '🔥 [F] Fuel Campfire (2 Wood 🪵)';
    } else if (world.crates.some((c) => !c.opened && Math.hypot(state.pos.x - c.pos.x, state.pos.z - c.pos.z) < 3.4)) {
      prompt = '📦 [Space/E] Open Supply Crate';
    } else if (world.ores.some((o) => o.mesh.visible && Math.hypot(state.pos.x - o.pos.x, state.pos.z - o.pos.z) < 3.6)) {
      const o = world.ores.find((x) => x.mesh.visible && Math.hypot(state.pos.x - x.pos.x, state.pos.z - x.pos.z) < 3.6);
      prompt = `⛏️ [Space/E] Mine ${o.kind.toUpperCase()}`;
    } else if (world.trees.some((t) => t.mesh.visible && Math.hypot(state.pos.x - t.pos.x, state.pos.z - t.pos.z) < 3.8)) {
      prompt = '🪓 [Space/E] Chop Pine Tree';
    } else if (world.bushes.some((b) => b.ready && Math.hypot(state.pos.x - b.pos.x, state.pos.z - b.pos.z) < 3.3)) {
      prompt = '🫐 [Space/E] Pick Berries';
    } else if (world.stones.some((s) => s.mesh.visible && Math.hypot(state.pos.x - s.pos.x, state.pos.z - s.pos.z) < 3.6)) {
      prompt = '🪨 [Space/E] Mine Stone';
    }
    if (prompt) {
      elAlert.textContent = prompt;
      elAlert.hidden = false;
    } else {
      elAlert.hidden = true;
    }
  }

  updateHUD();
  minimapCd -= dt;
  if (minimapCd <= 0) {
    minimapCd = 0.066;
    drawMinimap();
  }

  // Multiplayer Sync + POV Spectating
  const animSt = speed > 0.5 ? 'walk' : 'idle';
  mp?.update?.(dt, state.pos, state.yaw + Math.PI, animSt, speed, state.night, totalCoins, {
    yaw: state.yaw,
    pitch: -state.pitch,
    pos: [camera.position.x, camera.position.y, camera.position.z],
    fov: camera.fov,
  });

  if (spec?.group) {
    if (mp?.getSpectateMode?.() !== 'follow') {
      spec.group.visible = false;
      camera.position.set(spec.group.position.x, spec.group.position.y + 2.6, spec.group.position.z);
      const yaw = spec.hasCamPov ? spec.camYaw : (spec.group.rotation.y + Math.PI);
      const pitch = spec.hasCamPov ? -spec.camPitch : 0;
      camera.rotation.set(pitch, yaw, 0, 'YXZ');
      const targetFov = spec.camFov || 64;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }
    } else {
      spec.group.visible = true;
      const sy = spec.hasCamPov ? spec.camYaw : (spec.group.rotation.y + Math.PI);
      camera.position.set(
        spec.group.position.x + Math.sin(sy) * 6,
        spec.group.position.y + 4.2,
        spec.group.position.z + Math.cos(sy) * 6,
      );
      camera.lookAt(spec.group.position.x, spec.group.position.y + 2.4, spec.group.position.z);
    }
  } else {
    camera.position.set(state.pos.x, state.pos.y + 2.4, state.pos.z);
    camera.rotation.set(state.pitch, state.yaw, 0, 'YXZ');
  }
  camJuice.update(dt);

  renderer.render(scene, camera);
}

requestAnimationFrame(loop);
