// Entry point: bootstraps Three.js renderer, world, avatar, obby, build mode, and game loop.
import * as THREE from 'three';
import { requireSession, createEngine, createCameraJuice } from '../core/engine.js';
import { createVFX, createFloatText, flashEdgeVignette } from '../core/vfx.js';
import { startAmbient, stopAmbient, haptic, hapticPattern } from '../core/audio.js';
import { initWorld, updateWorld, decorateHub, loadUserParts, parts, addPart, removePart, setPartColor, setAtmosphere, getAtmosphere } from './world.js';
import { createAvatar } from './avatar.js';
import { createControls } from './controls.js';
import { createBody, stepBody } from './physics.js';
import { buildObby } from './obby.js';
import { createBuilder } from './build.js';
import { createUI } from './ui.js';
import { sfx } from './audio.js';
import { createAgentManager } from './agents.js';
import { createMultiplayerManager } from './multiplayer.js';
import {
  getUpgrades, updateChallengeProgress, isAdmin, giveToken, rollRandomToken,
  WHEEL_TOKENS, hasInfiniteTokens, getTokens, consumeToken,
  getCoins, addCoins, awardXp, checkAutoBadges, recordWorldPlayed, completeStarterStep,
} from '../auth.js';
import { getPetPerks } from '../catalog.js';
import { applyRealism } from '../settings.js';
import { submitLeaderboardScore } from '../supabase.js';

const session = requireSession();
const engine = createEngine({ fov: 60, far: 1000, exposure: 1.05 });
const { canvas, renderer, camera } = engine;
const camJuice = createCameraJuice(camera);

const { scene, sun } = initWorld(renderer);
const vfx = createVFX(scene);
const floatText = createFloatText(document.body, camera);
applyRealism(renderer, sun, scene);
decorateHub();
loadUserParts(session.username);

const obby = buildObby(scene);
const controls = createControls(canvas);

const equipped = (() => {
  try { return JSON.parse(localStorage.getItem(`bv_equipped_${session.username}`)) || {}; } catch { return {}; }
})();
const petPerks = getPetPerks(equipped);
const avatar = createAvatar(session.displayName, { ...session, equipped });
scene.add(avatar.group);

recordWorldPlayed(session.username, 'obby', 'Mega Obby', 'play.html');

let currentStage = 0;
let runCoins = 0;
let runTime = 0;
let finished = false;
let deadCooldown = 0;
let camDip = 0;
let stepDustTimer = 0;
let coinCombo = 0;
let coinComboTimer = 0;

const bestKey = `bv_best_${session.username}`;
let totalCoins = getCoins(session.username);
let bestTime = Number(localStorage.getItem(bestKey)) || 0;

const upgrades = getUpgrades(session.username);
const archetypeKey = session.starterArchetype || 'cyber_runner';
const archSpeedBonus = archetypeKey === 'cyber_runner' ? 0.05 : 0;
const archHpBonus = archetypeKey === 'void_knight' ? 15 : 0;
const archDmgBonus = archetypeKey === 'pixel_mage' ? 0.10 : 0;
const archCoinBonus = archetypeKey === 'solar_mecha' ? 0.10 : 0;
const admin = { active: isAdmin(session.username), fly: false, god: false, superSpeed: false, superJump: false };
const tokenBuff = { timer: 0, speed: 1, jump: 1, coins: 1, fly: false, label: '' };
const physMods = {
  get speedMult() { return (1 + (upgrades.speed || 0) * 0.15 + archSpeedBonus) * (1 + petPerks.speedBonus) * (admin.superSpeed ? 2.5 : 1) * tokenBuff.speed; },
  get jumpMult() { return (admin.superJump ? 2 : 1) * tokenBuff.jump; },
  get fly() { return admin.fly || tokenBuff.fly; },
  flyY: 0,
};
const dmgMult = 1 + (upgrades.damage || 0) * 0.25 + archDmgBonus;
const maxHp = 100 + (upgrades.health || 0) * 30 + archHpBonus;
let hp = maxHp;
const baseCoinMult = (1 + (upgrades.greed || 0) * 0.5 + archCoinBonus) * (1 + petPerks.coinBonus);
const getCoinMult = () => baseCoinMult * tokenBuff.coins;

function grantCoins(delta, trackChallenge = true) {
  const amt = Math.max(0, Math.round(delta));
  if (!amt) return 0;
  totalCoins = addCoins(session.username, amt, { applyPetPerk: false });
  if (trackChallenge) {
    const ch = updateChallengeProgress(session.username, 'coins', amt);
    if (ch?.newlyCompleted && ch.def) {
      ui?.showGameToast('Quest Complete!', `${ch.def.title} (+${ch.def.reward} DB)`, ch.def.icon);
      sfx.reward();
    }
  }
  return amt;
}

function grantXp(baseAmount) {
  const scaled = Math.max(1, Math.round(baseAmount * (1 + petPerks.xpBonus)));
  const res = awardXp(session.username, scaled, { applyPetPerk: false });
  if (res?.leveledUp) {
    sfx.levelUp();
    haptic(25);
    ui?.showGameToast(`Level ${res.level}!`, `${res.title} (+${res.bonusCoins} DB)`, '⭐');
    totalCoins = getCoins(session.username);
    ui?.setCoins(totalCoins, runCoins);
  }
  const xpCh = res?.xpChallenge;
  if (xpCh?.newlyCompleted && xpCh.def) {
    ui?.showGameToast('Quest Complete!', `${xpCh.def.title} (+${xpCh.def.reward} DB)`, xpCh.def.icon);
  }
  return res;
}

const WEAPON_DAMAGE = { wooden_sword: 20, blaze_blade: 40, cyber_blaster: 55, plasma_hammer: 90 };
const weaponId = equipped.weapon || null;
const baseDamage = WEAPON_DAMAGE[weaponId] || 10;

// Combat Guard Bots in the Hub Arena
const bots = [];
const boltGeo = new THREE.SphereGeometry(0.32, 10, 10);
const boltMat = new THREE.MeshBasicMaterial({ color: 0x00a2ff });
const boltPool = [];
const _fwd = new THREE.Vector3();
const _botCenter = new THREE.Vector3();
function spawnBolt(x, y, z, fwd, dmg) {
  let b = boltPool.find(item => !item.active);
  if (!b) {
    const mesh = new THREE.Mesh(boltGeo, boltMat);
    scene.add(mesh);
    b = { mesh, vel: new THREE.Vector3(), life: 0, dmg: 0, active: false };
    boltPool.push(b);
  }
  b.mesh.position.set(x, y, z).addScaledVector(fwd, 1.5);
  b.vel.copy(fwd).multiplyScalar(65);
  b.life = 1.5;
  b.dmg = dmg;
  b.active = true;
  b.mesh.visible = true;
}
function spawnBot(x, z, botMaxHp = 60) {
  const g = new THREE.Group();
  const bodyM = new THREE.Mesh(new THREE.BoxGeometry(2, 2.4, 1.2), new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.5 }));
  bodyM.position.y = 2.2;
  bodyM.castShadow = true;
  const headM = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 1.3), new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4 }));
  headM.position.y = 4.1;
  headM.castShadow = true;
  const eyeM = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.25, 0.1), new THREE.MeshBasicMaterial({ color: '#facc15' }));
  eyeM.position.set(0, 4.15, 0.66);
  const hpBg = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.26), new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide }));
  hpBg.position.y = 5.4;
  const hpFg = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.18), new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide }));
  hpFg.position.set(0, 5.4, 0.02);
  g.add(bodyM, headM, eyeM, hpBg, hpFg);
  g.position.set(x, 0, z);
  scene.add(g);
  bots.push({
    group: g,
    bodyMat: bodyM.material,
    home: new THREE.Vector3(x, 0, z),
    hp: botMaxHp,
    maxHp: botMaxHp,
    hpFg,
    respawn: 0,
    flash: 0,
    recoil: new THREE.Vector3(),
    phase: Math.random() * 6,
  });
}
[[22, -24], [28, -18], [26, -30], [14, -28], [18, -14]].forEach(([bx, bz]) => spawnBot(bx, bz, 60));

let attackCooldown = 0;
function triggerAttack() {
  if (attackCooldown > 0 || builder.active) return;
  attackCooldown = weaponId === 'cyber_blaster' ? 0.28 : 0.35;
  avatar.swing();
  sfx.click();
  const dmg = Math.round(baseDamage * dmgMult);
  _fwd.set(Math.sin(avatar.group.rotation.y), 0, Math.cos(avatar.group.rotation.y));

  if (weaponId === 'cyber_blaster') {
    spawnBolt(body.pos.x, body.pos.y + 3, body.pos.z, _fwd, dmg);
    return;
  }

  const range = weaponId === 'plasma_hammer' ? 7.5 : 5.5;
  for (const b of bots) {
    if (b.respawn > 0) continue;
    const d = b.group.position.distanceTo(body.pos);
    if (d <= range) hitBot(b, dmg);
  }
}

function hitBot(b, dmg) {
  b.hp -= dmg;
  b.flash = 0.14;
  b.bodyMat.emissive.setHex(0xffffff);
  b.bodyMat.emissiveIntensity = 0.85;
  const kx = b.group.position.x - body.pos.x;
  const kz = b.group.position.z - body.pos.z;
  const kl = Math.hypot(kx, kz) || 1;
  b.recoil.set((kx / kl) * 14, 0, (kz / kl) * 14);
  vfx.burst(b.group.position, '#f87171', 8, 12);

  const ratio = Math.max(0, b.hp / b.maxHp);
  b.hpFg.scale.x = Math.max(0.001, ratio);
  if (b.hp <= 0) {
    b.respawn = 5;
    b.group.visible = false;
    vfx.pulseRing(b.group.position, '#ef4444', 6, 0.4);
    const reward = grantCoins(15 * getCoinMult(), true);
    sfx.coin(2);
    haptic(14);
    camJuice.addTrauma(0.25);
    vfx.sparkles(b.group.position, '#fde047', 12, 10);
    floatText.spawn(b.group.position.clone().setY(3.5), `+${reward} 🪙`, { color: '#fde047', scale: 1.15 });
    grantXp(15);
    const botCh = updateChallengeProgress(session.username, 'bot_kos', 1);
    if (botCh?.newlyCompleted && botCh.def) {
      ui.showGameToast('Quest Complete!', `${botCh.def.title} (+${botCh.def.reward} DB)`, botCh.def.icon);
    }
    ui.setCoins(totalCoins, runCoins);
    ui.updateLeaderboard(totalCoins, currentStage);
    ui.toast(`Bot defeated! +${reward} DashBitz`);
  } else {
    sfx.land();
  }
}

const body = createBody(0, 2, 0);

function respawn(fullReset = false) {
  if (fullReset) {
    currentStage = 0;
    runCoins = 0;
    runTime = 0;
    finished = false;
    obby.resetCoins();
    body.pos.set(0, 2, 0);
    if (ui) {
      ui.setStage(currentStage, obby.maxStage);
      ui.setCoins(totalCoins, runCoins);
      ui.updateLeaderboard(totalCoins, currentStage);
    }
  } else {
    const cp = obby.checkpoints[currentStage];
    body.pos.copy(cp ? cp.spawn : new THREE.Vector3(0, 2, 0));
  }
  body.vel.set(0, 0, 0);
  body.grounded = false;
  body.ground = null;
  hp = maxHp;
  ui?.setHp(hp, maxHp);
}

let ui;
let agentManager;
let multiplayer;
const builder = createBuilder(
  scene,
  camera,
  controls,
  session.username,
  sfx,
  (msg) => ui?.toast(msg),
  (action, data) => multiplayer?.sendBlock?.(action, data),
);

function toggleBuild(force) {
  const next = typeof force === 'boolean' ? force : !builder.active;
  builder.setActive(next);
  ui.setBuildMode(next);
  ui.toast(next ? 'Build Mode ON — Click to place/edit' : 'Build Mode OFF');
}

function toggleAgentsPanel(force) {
  const panel = document.getElementById('agents-panel');
  const lb = document.getElementById('leaderboard');
  if (!panel) return;
  panel.hidden = typeof force === 'boolean' ? !force : !panel.hidden;
  if (lb) lb.hidden = !panel.hidden;
}

ui = createUI(session, builder, {
  onReset: () => respawn(false),
  onPlayAgain: () => respawn(true),
  onToggleBuild: toggleBuild,
  onToggleAgents: () => toggleAgentsPanel(),
  onToggleMute: () => ui.setMuteIcon(sfx.toggleMute()),
  onAdminCmd: (raw) => handleAdminCommand(raw),
  onChatSend: (txt) => {
    if (!multiplayer) return null;
    const res = multiplayer.sendChat(txt);
    if (res?.ok !== false) avatar.showBubble?.(res?.payload?.text || txt, 4.5);
    return res;
  },
  onEmotePreset: (emote, msg) => {
    avatar.setEmote(emote);
    if (msg) avatar.showBubble?.(msg, 3.2);
    multiplayer?.sendEmote?.(emote);
    if (msg) multiplayer?.sendChat?.(msg);
    haptic(8);
  },
});

window.addEventListener('dashblox:match-start', () => {
  respawn(true);
  ui?.toast('🚩 Synchronized Obby Speedrun — GO!');
});

window.addEventListener('dashblox:coop-boost', (e) => {
  const sender = e.detail?.sender || 'A friend';
  Object.assign(tokenBuff, { timer: 12, speed: 1.35, jump: 1.2, coins: 1.5, fly: false, label: `⚡ ${sender} Boost` });
  ui?.toast(`⚡ ${sender} boosted you! +35% Speed & 1.5x Coins for 12s!`);
  vfx.sparkles(body.pos.clone().setY(body.pos.y + 3), '#facc15', 18, 12);
});

multiplayer = createMultiplayerManager(scene, session, {
  onChat: (name, msg) => ui.addChat(name, msg),
  onToast: (msg) => ui.toast(msg),
  onBlock: (action, data, payload) => {
    if (action === 'clear_all') {
      parts.filter((p) => p.user).forEach(removePart);
      ui?.toast(`🧹 ${payload?.username || 'A builder'} cleared the build blocks`);
      return;
    }
    if (action === 'sync_all' && Array.isArray(data?.blocks)) {
      let added = 0;
      for (const b of data.blocks) {
        if (!b || !Array.isArray(b.pos)) continue;
        const exists = parts.some(
          (p) => p.user && Math.hypot(p.pos.x - b.pos[0], p.pos.y - b.pos[1], p.pos.z - b.pos[2]) < 0.25,
        );
        if (!exists) {
          addPart({ ...b, user: true });
          added++;
        }
      }
      if (added > 0) ui?.toast(`☁️ Loaded ${added} shared block${added === 1 ? '' : 's'} from ${payload?.username || 'room'}!`);
      return;
    }
    if (!data || !Array.isArray(data.pos)) return;
    const matchPart = () => parts.find(
      (p) => p.user && Math.hypot(p.pos.x - data.pos[0], p.pos.y - data.pos[1], p.pos.z - data.pos[2]) < 0.25,
    );
    if (action === 'add') {
      if (!matchPart()) addPart({ ...data, user: true });
    } else if (action === 'del') {
      const target = matchPart();
      if (target) removePart(target);
    } else if (action === 'paint') {
      const target = matchPart();
      if (target && data.color) setPartColor(target, data.color);
    }
  },
});

const isBuildLaunch = new URLSearchParams(location.search).get('mode') === 'build';
agentManager = createAgentManager(scene, (name, msg) => ui.addChat(name, msg));
agentManager.setEnabled(!isBuildLaunch);
multiplayer?.registerLocalBots?.(() => agentManager.getSpectateList());

function syncAgentsUI() {
  const tog = document.getElementById('ag-toggle');
  const status = document.getElementById('ag-status');
  if (tog) {
    tog.textContent = `🤖 Agents: ${agentManager.enabled ? 'ON' : 'OFF'}`;
    tog.classList.toggle('on', agentManager.enabled);
  }
  if (status) {
    status.textContent = `Active: ${agentManager.enabled ? agentManager.count : 0} agents • Chat: /agents`;
  }
  ui.updateLeaderboard(totalCoins, currentStage, agentManager.getLeaderboardRows());
}

document.getElementById('btn-agents').onclick = () => toggleAgentsPanel();
document.getElementById('ag-close').onclick = () => toggleAgentsPanel(false);
document.getElementById('ag-toggle').onclick = () => {
  agentManager.setEnabled(!agentManager.enabled);
  syncAgentsUI();
  ui.toast(`AI Agents ${agentManager.enabled ? 'ON' : 'OFF'}`);
};
document.getElementById('ag-reset').onclick = () => {
  agentManager.resetAgents();
  syncAgentsUI();
  ui.toast('AI Agents reset');
};
document.getElementById('ag-spawn-runner').onclick = () => {
  const a = agentManager.spawnAgent('playtester');
  syncAgentsUI();
  ui.toast(`Spawned ${a.name} (Playtester)`);
};
document.getElementById('ag-spawn-builder').onclick = () => {
  const a = agentManager.spawnAgent('builder');
  syncAgentsUI();
  ui.toast(`Spawned ${a.name} (Builder)`);
};
document.getElementById('ag-spawn-buddy').onclick = () => {
  const a = agentManager.spawnAgent('companion');
  syncAgentsUI();
  ui.toast(`Spawned ${a.name} (Companion)`);
};
document.getElementById('ag-clear-blocks').onclick = () => {
  agentManager.clearDemoBlocks();
  ui.toast('Cleared AI demo blocks');
};

function syncAdminUI() {
  const $ = id => document.getElementById(id);
  $('ap-fly').textContent = `🕊️ Fly: ${admin.fly ? 'ON' : 'OFF'}`;
  $('ap-fly').classList.toggle('on', admin.fly);
  $('ap-god').textContent = `🛡️ God: ${admin.god ? 'ON' : 'OFF'}`;
  $('ap-god').classList.toggle('on', admin.god);
  $('ap-speed').textContent = `⚡ Speed: ${admin.superSpeed ? 'ON' : 'OFF'}`;
  $('ap-speed').classList.toggle('on', admin.superSpeed);
  $('ap-jump').textContent = `🦘 Jump: ${admin.superJump ? 'ON' : 'OFF'}`;
  $('ap-jump').classList.toggle('on', admin.superJump);
}

function handleAdminCommand(raw) {
  const partsCmd = raw.trim().split(/\s+/);
  const cmd = partsCmd[0].toLowerCase();
  if (cmd === '/e' || cmd === '/emote') {
    const emote = (partsCmd[1] || 'wave').toLowerCase();
    if (avatar.setEmote(emote)) {
      multiplayer?.sendEmote?.(emote);
      ui.toast(`Emote: ${emote}`);
    } else {
      ui.toast('Emotes: /e wave | dance | sit | cheer | backflip | salute | spin | dab');
    }
    return true;
  }
  if (cmd === '/sky') {
    const preset = (partsCmd[1] || 'day').toLowerCase();
    const applied = setAtmosphere(preset);
    ui.toast(`Sky atmosphere: ${applied}`);
    return true;
  }
  if (!admin.active) return false;
  if (cmd === '/fly') { admin.fly = !admin.fly; syncAdminUI(); ui.toast(`Fly ${admin.fly ? 'ON' : 'OFF'}`); return true; }
  if (cmd === '/god') { admin.god = !admin.god; syncAdminUI(); ui.toast(`God Mode ${admin.god ? 'ON' : 'OFF'}`); return true; }
  if (cmd === '/speed') { admin.superSpeed = !admin.superSpeed; syncAdminUI(); ui.toast(`Super Speed ${admin.superSpeed ? 'ON' : 'OFF'}`); return true; }
  if (cmd === '/jump') { admin.superJump = !admin.superJump; syncAdminUI(); ui.toast(`Super Jump ${admin.superJump ? 'ON' : 'OFF'}`); return true; }
  if (cmd === '/nuke') { bots.forEach(b => { if (b.respawn <= 0) hitBot(b, 9999); }); ui.toast('💥 NUKED ALL BOTS!'); return true; }
  if (cmd === '/give') {
    const amt = Math.max(0, Math.floor(Number(partsCmd[1]) || 5000));
    grantCoins(amt, false);
    ui.setCoins(totalCoins, runCoins);
    ui.updateLeaderboard(totalCoins, currentStage);
    ui.toast(`+${amt.toLocaleString()} DashBitz!`);
    return true;
  }
  if (cmd === '/tp') {
    const arg = (partsCmd[1] || 'finish').toLowerCase();
    if (arg === 'finish') { body.pos.set(0, 26.5, 255); }
    else {
      const idx = Math.max(0, Math.min(obby.maxStage, Number(arg) || 0));
      body.pos.copy(obby.checkpoints[idx].spawn);
    }
    body.vel.set(0, 0, 0);
    ui.toast(`Teleported to ${arg}`);
    return true;
  }
  return false;
}

if (admin.active) {
  const btn = document.getElementById('btn-admin');
  const panel = document.getElementById('admin-panel');
  btn.hidden = false;
  btn.onclick = () => { panel.hidden = !panel.hidden; };
  document.getElementById('ap-close').onclick = () => { panel.hidden = true; };
  document.getElementById('ap-fly').onclick = () => handleAdminCommand('/fly');
  document.getElementById('ap-god').onclick = () => handleAdminCommand('/god');
  document.getElementById('ap-speed').onclick = () => handleAdminCommand('/speed');
  document.getElementById('ap-jump').onclick = () => handleAdminCommand('/jump');
  document.getElementById('ap-finish').onclick = () => handleAdminCommand('/tp finish');
  document.getElementById('ap-nuke').onclick = () => handleAdminCommand('/nuke');
  document.getElementById('ap-coins').onclick = () => handleAdminCommand('/give 5000');
}

// In-Game Token Usage (accessible to everyone; infinite for Owner)
const TOKEN_POWERS = {
  common: { desc: '+50 DB & 1.2x Speed (10s)', run: () => { grantCoins(50, false); ui.setCoins(totalCoins, runCoins); Object.assign(tokenBuff, { timer: 10, speed: 1.2, jump: 1, coins: 1, fly: false, label: 'Common' }); } },
  uncommon: { desc: '1.35x Speed Boost (15s)', run: () => Object.assign(tokenBuff, { timer: 15, speed: 1.35, jump: 1, coins: 1, fly: false, label: 'Uncommon' }) },
  rare: { desc: '1.35x High Jump (15s)', run: () => Object.assign(tokenBuff, { timer: 15, speed: 1, jump: 1.35, coins: 1, fly: false, label: 'Rare' }) },
  super_rare: { desc: '2x DashBitz Magnet (20s)', run: () => Object.assign(tokenBuff, { timer: 20, speed: 1.15, jump: 1, coins: 2, fly: false, label: 'Super Rare' }) },
  king: { desc: 'Full HP + 2x Coins (25s)', run: () => { hp = maxHp; ui.setHp(hp, maxHp); Object.assign(tokenBuff, { timer: 25, speed: 1.15, jump: 1.15, coins: 2, fly: false, label: 'King' }); } },
  galactic: { desc: '1.45x Moon Jump (20s)', run: () => Object.assign(tokenBuff, { timer: 20, speed: 1.15, jump: 1.45, coins: 1.5, fly: false, label: 'Galactic' }) },
  universal: { desc: 'Hyper Boost + 2x Coins (25s)', run: () => Object.assign(tokenBuff, { timer: 25, speed: 1.4, jump: 1.35, coins: 2, fly: false, label: 'Universal' }) },
  pumpkin: { desc: 'Spooky Dash 1.5x Speed (20s)', run: () => Object.assign(tokenBuff, { timer: 20, speed: 1.5, jump: 1.25, coins: 1.5, fly: false, label: 'Pumpkin' }) },
  scout: { desc: 'Warp to Next Checkpoint!', run: () => {
    const nextIdx = Math.min(obby.maxStage, currentStage + 1);
    const cp = obby.checkpoints[nextIdx];
    if (cp) { body.pos.copy(cp.spawn); body.vel.set(0, 0, 0); currentStage = nextIdx; ui.setStage(currentStage, obby.maxStage); }
  } },
  dr_pepper: { desc: 'Fizz Rush 1.6x Speed + Heal (20s)', run: () => { hp = maxHp; ui.setHp(hp, maxHp); Object.assign(tokenBuff, { timer: 20, speed: 1.6, jump: 1.2, coins: 1.5, fly: false, label: 'Dr. Pepper' }); } },
  skull: { desc: 'Full HP + 3x Coins (20s)', run: () => { hp = maxHp; ui.setHp(hp, maxHp); Object.assign(tokenBuff, { timer: 20, speed: 1.2, jump: 1, coins: 3, fly: false, label: 'Skull' }); } },
  glitch: { desc: 'Glitch Fly + 3x Coins (25s)', run: () => Object.assign(tokenBuff, { timer: 25, speed: 1.6, jump: 1.4, coins: 3, fly: true, label: 'Glitch' }) },
};

function renderGameTokens() {
  const inf = hasInfiniteTokens(session.username);
  const bag = getTokens(session.username);
  document.getElementById('tm-game-sub').textContent = inf
    ? 'Owner Mode: ∞ Infinite tokens! Click any token to activate its power-up.'
    : 'Activate any token you found for an instant in-game power-up!';
  const grid = document.getElementById('tm-game-grid');
  grid.innerHTML = '';
  WHEEL_TOKENS.forEach(tok => {
    const cnt = bag[tok.id] || 0;
    const pow = TOKEN_POWERS[tok.id];
    const card = document.createElement('div');
    card.className = 'tg-card';
    card.style.borderColor = tok.color;
    card.innerHTML = `<div class="tg-icon">${tok.icon}</div><div class="tg-name">${tok.name}</div><div class="tg-desc">${pow.desc}</div><div class="tg-cnt">${inf ? 'Owned: ∞' : `Owned: ${cnt}`}</div>`;
    const useBtn = document.createElement('button');
    useBtn.type = 'button';
    useBtn.className = 'btn ' + (inf || cnt > 0 ? 'primary' : '');
    useBtn.disabled = !inf && cnt < 1;
    useBtn.textContent = 'Use';
    useBtn.onclick = () => {
      const res = consumeToken(session.username, tok.id);
      if (!res.ok) { ui.toast(res.error); return; }
      pow.run();
      sfx.win();
      ui.toast(`${tok.icon} ${tok.name} activated! (${pow.desc})`);
      document.getElementById('tokens-modal').hidden = true;
    };
    card.appendChild(useBtn);
    grid.appendChild(card);
  });
}

document.getElementById('btn-tokens-game').onclick = () => {
  renderGameTokens();
  document.getElementById('tokens-modal').hidden = false;
};
document.getElementById('tm-game-close').onclick = () => {
  document.getElementById('tokens-modal').hidden = true;
};

ui.setMuteIcon(sfx.muted);
ui.setHp(hp, maxHp);
ui.setCoins(totalCoins, runCoins);
ui.setStage(currentStage, obby.maxStage);
syncAgentsUI();

if (new URLSearchParams(location.search).get('mode') === 'build') {
  toggleBuild(true);
}

let ambientStarted = false;
function ensureAmbient() {
  if (!ambientStarted && !sfx.muted) {
    ambientStarted = startAmbient('obby');
  }
}

let downPos = { x: 0, y: 0 };
canvas.addEventListener('mousedown', (e) => {
  sfx.unlock();
  ensureAmbient();
  if (e.button === 0) downPos = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener('mouseup', (e) => {
  if (e.button === 0) {
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    if (dist < 6) {
      if (builder.active) builder.act();
      else triggerAttack();
    }
  }
});

const SKY_PRESETS = ['day', 'sunset', 'night', 'neon'];
controls.onKey = (e) => {
  ensureAmbient();
  if (e.key === '/') { e.preventDefault(); ui.focusChat(); return true; }
  if (e.code === 'KeyF') { triggerAttack(); return true; }
  if (e.code === 'KeyB') { toggleBuild(); return true; }
  if (e.code === 'KeyG') { toggleAgentsPanel(); return true; }
  if (e.code === 'KeyM') {
    const muted = sfx.toggleMute();
    ui.setMuteIcon(muted);
    if (muted) { stopAmbient(); ambientStarted = false; }
    else ensureAmbient();
    return true;
  }
  if (e.code === 'F9') {
    const q = engine.toggleQuality();
    ui.toast(`Graphics Quality: ${q.toUpperCase()}`);
    return true;
  }
  if (e.code === 'F10') {
    const next = SKY_PRESETS[(SKY_PRESETS.indexOf(getAtmosphere()) + 1) % SKY_PRESETS.length];
    setAtmosphere(next);
    ui.toast(`Sky atmosphere: ${next}`);
    return true;
  }
  if (e.code === 'Escape') {
    let closed = false;
    for (const id of ['help-modal', 'tokens-modal', 'finish-modal', 'admin-panel', 'agents-panel']) {
      const el = document.getElementById(id);
      if (el && !el.hidden) {
        el.hidden = true;
        closed = true;
      }
    }
    if (closed) return true;
  }
  if (e.code === 'KeyH') {
    const m = document.getElementById('help-modal');
    m.hidden = !m.hidden;
    return true;
  }
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    controls.toggleShiftLock();
    return true;
  }
  if (e.code === 'KeyR') {
    if (builder.active) builder.rotate();
    else respawn(false);
    return true;
  }
  if (builder.active) {
    if (e.key === '1') { ui.selectTool('place'); return true; }
    if (e.key === '2') { ui.selectTool('delete'); return true; }
    if (e.key === '3') { ui.selectTool('paint'); return true; }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); builder.undo(); return true; }
  }
  return false;
};

setTimeout(() => document.getElementById('loading')?.classList.add('hide'), 250);

const moveVec = new THREE.Vector3();
const camTarget = new THREE.Vector3();
let lastTime = performance.now();
let elapsed = 0;
let lbTimer = 0;

let lastTimerTenth = -1;
function tick(now) {
  rafId = requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  elapsed += dt;

  updateWorld(dt);
  vfx.update(dt);
  obby.update(dt, elapsed);
  agentManager.update(dt, elapsed, body.pos, obby, parts);
  lbTimer += dt;
  if (lbTimer >= 1.0) {
    lbTimer = 0;
    const rows = [
      ...(multiplayer ? multiplayer.getLeaderboardRows() : []),
      ...agentManager.getLeaderboardRows(),
    ];
    ui.updateLeaderboard(totalCoins, currentStage, rows);
  }

  if (deadCooldown > 0) deadCooldown -= dt;
  if (attackCooldown > 0) attackCooldown -= dt;

  // Update Guard Bots & Plasma Bolts
  for (const b of bots) {
    if (b.respawn > 0) {
      b.respawn -= dt;
      if (b.respawn <= 0) {
        b.hp = b.maxHp;
        b.hpFg.scale.x = 1;
        b.group.visible = true;
      }
      continue;
    }
    b.phase += dt * 1.8;
    if (b.flash > 0) {
      b.flash -= dt;
      if (b.flash <= 0) b.bodyMat.emissiveIntensity = 0;
    }
    b.recoil.multiplyScalar(Math.exp(-10 * dt));
    b.group.position.x = b.home.x + Math.sin(b.phase) * 3.5 + b.recoil.x * 0.25;
    b.group.position.z = b.home.z + b.recoil.z * 0.25;
    b.group.lookAt(body.pos.x, 0, body.pos.z);
    if (b.group.position.distanceTo(body.pos) < 2.4 && deadCooldown <= 0 && !admin.god) {
      deadCooldown = 0.7;
      hp = Math.max(0, hp - 25);
      ui.setHp(hp, maxHp);
      sfx.oof();
      if (hp <= 0) { ui.flashOof(); respawn(false); }
    }
  }
  for (let i = 0; i < boltPool.length; i++) {
    const bl = boltPool[i];
    if (!bl.active) continue;
    bl.life -= dt;
    bl.mesh.position.addScaledVector(bl.vel, dt);
    let hit = false;
    for (const b of bots) {
      if (b.respawn > 0) continue;
      _botCenter.set(b.group.position.x, 2.5, b.group.position.z);
      if (bl.mesh.position.distanceTo(_botCenter) < 2.2) {
        hitBot(b, bl.dmg);
        hit = true;
        break;
      }
    }
    if (hit || bl.life <= 0) {
      bl.active = false;
      bl.mesh.visible = false;
    }
  }

  const activeSpec = multiplayer?.getSpectateTarget?.();
  if (activeSpec) {
    moveVec.set(0, 0, 0);
    physMods.flyY = 0;
  } else {
    controls.moveVector(moveVec);
    physMods.flyY = (controls.keys.has('Space') || controls.keys.has('KeyE') ? 1 : 0) - (controls.keys.has('KeyQ') || controls.keys.has('KeyC') ? 1 : 0);
  }
  const step = stepBody(body, parts, dt, moveVec, activeSpec ? false : controls.jumpHeld(), physMods);
  if (step.jumped) {
    sfx.jump();
    hapticPattern('tap');
    vfx.squashStretch(avatar.group, { sx: 0.84, sy: 1.22, sz: 0.84, speed: 16 });
  }
  if (step.landed) {
    sfx.land();
    avatar.land();
    vfx.dustRing(body.pos);
    vfx.squashStretch(avatar.group, { sx: 1.22, sy: 0.76, sz: 1.22, speed: 15 });
    camDip = -0.35;
  }

  if (controls.shiftLock) {
    avatar.group.rotation.y = controls.yaw + Math.PI;
  } else if (moveVec.lengthSq() > 0.01) {
    const targetYaw = Math.atan2(moveVec.x, moveVec.z);
    let diff = targetYaw - avatar.group.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    avatar.group.rotation.y += diff * Math.min(1, dt * 14);
  }

  avatar.group.position.copy(body.pos);
  const hSpeed = Math.hypot(body.vel.x, body.vel.z);
  const animState = !body.grounded ? (body.vel.y > 0 ? 'jump' : 'fall') : (hSpeed > 0.8 ? 'walk' : 'idle');
  avatar.animate(animState, hSpeed, dt);
  if (body.grounded && hSpeed > 7) {
    stepDustTimer -= dt;
    if (stepDustTimer <= 0) {
      stepDustTimer = 0.22;
      vfx.dustRing(body.pos, '#e2e8f0', 2, 2.8);
      if (hSpeed > 15) vfx.trail(body.pos, '#38bdf8', 0.55);
    }
  } else {
    stepDustTimer = 0.08;
  }
  if (coinComboTimer > 0) {
    coinComboTimer -= dt;
    if (coinComboTimer <= 0) coinCombo = 0;
  }
  multiplayer?.update(dt, body.pos, avatar.group.rotation.y, animState, hSpeed, currentStage, totalCoins, {
    yaw: controls.yaw,
    pitch: controls.pitch,
    pos: [camera.position.x, camera.position.y, camera.position.z],
    fov: camera.fov,
  });

  if (body.pos.y < -25 && deadCooldown <= 0) {
    deadCooldown = 0.6;
    sfx.oof();
    haptic(25);
    camJuice.addTrauma(0.5);
    ui.flashOof();
    respawn(false);
  } else {
    const res = obby.checkBody(body);
    if (res.died && deadCooldown <= 0 && !admin.god) {
      deadCooldown = 0.6;
      sfx.oof();
      hapticPattern('crash');
      flashEdgeVignette('danger', 0.85);
      camJuice.addTrauma(0.55);
      ui.flashOof();
      respawn(false);
    }
    if (res.collected > 0) {
      coinCombo = Math.min(10, coinCombo + res.collected);
      coinComboTimer = 2.5;
      const gained = grantCoins(res.collected * 5 * getCoinMult(), true);
      runCoins += gained;
      sfx.coin(coinCombo);
      hapticPattern(coinCombo >= 5 ? 'combo' : 'collect');
      if (coinCombo >= 4) flashEdgeVignette('combo', 0.45);
      vfx.sparkles(body.pos.clone().setY(body.pos.y + 2.5), '#fde047', 10, 9);
      floatText.spawn(body.pos.clone().setY(body.pos.y + 4), `+${gained} 🪙`, { color: '#fde047' });
      grantXp(res.collected * 5);
      ui.setCoins(totalCoins, runCoins);
      ui.updateLeaderboard(totalCoins, currentStage);
    }
    if (res.gemsCollected > 0) {
      const gemCoins = grantCoins(res.gemsCollected * 20 * getCoinMult(), true);
      runCoins += gemCoins;
      sfx.coin(6);
      haptic(16);
      vfx.sparkles(body.pos.clone().setY(body.pos.y + 2.8), '#38bdf8', 16, 12);
      floatText.spawn(body.pos.clone().setY(body.pos.y + 4.4), `💎 +${gemCoins} DB!`, { color: '#38bdf8', scale: 1.2 });
      grantXp(res.gemsCollected * 20);
      ui.toast(`Bonus Gem! +${gemCoins} DashBitz`);
      ui.setCoins(totalCoins, runCoins);
      ui.updateLeaderboard(totalCoins, currentStage);
    }
    if (res.stageHit && res.stageHit.stage > currentStage) {
      currentStage = res.stageHit.stage;
      const stCh = updateChallengeProgress(session.username, 'stage', currentStage, true);
      if (stCh?.newlyCompleted && stCh.def) {
        ui.showGameToast('Quest Complete!', `${stCh.def.title} (+${stCh.def.reward} DB)`, stCh.def.icon);
      }
      sfx.checkpoint();
      hapticPattern('combo');
      flashEdgeVignette('win', 0.6);
      camJuice.impact({ trauma: 0.25, fov: 4, stop: 0.03 });
      vfx.confetti(body.pos.clone().setY(body.pos.y + 3), 18);
      floatText.spawn(body.pos.clone().setY(body.pos.y + 4.5), 'CHECKPOINT!', { color: '#4ade80', scale: 1.25 });
      grantXp(15);
      ui.setStage(currentStage, obby.maxStage);
      ui.updateLeaderboard(totalCoins, currentStage, agentManager.getLeaderboardRows());
      agentManager.onPlayerEvent('stage', currentStage);
      if (Math.random() < 0.15) {
        const tok = rollRandomToken(0);
        giveToken(session.username, tok.id, 1);
        ui.toast(`Checkpoint ${currentStage}! 🪙 Token Drop: ${tok.icon} ${tok.name}!`);
      } else {
        ui.toast(`Checkpoint ${currentStage} reached!`);
      }
    }
    if (res.finished && !finished) {
      finished = true;
      const medal = obby.getSpeedrunMedal(runTime);
      const bonus = grantCoins((50 + medal.bonus) * getCoinMult(), true);
      runCoins += bonus;
      if (!bestTime || runTime < bestTime) {
        bestTime = runTime;
        localStorage.setItem(bestKey, String(bestTime));
      }
      let droppedToken = null;
      if (Math.random() < 0.35) {
        droppedToken = rollRandomToken(0);
        giveToken(session.username, droppedToken.id, 1);
      }
      sfx.win();
      hapticPattern('win');
      flashEdgeVignette('win', 0.85);
      camJuice.impact({ trauma: 0.45, fov: 8, stop: 0.05 });
      vfx.confetti(body.pos.clone().setY(body.pos.y + 3), 36);
      floatText.spawn(body.pos.clone().setY(body.pos.y + 5), `${medal.icon} FINISH!`, { color: '#facc15', scale: 1.4 });
      grantXp(50);
      completeStarterStep(session.username, 'play_game');
      const badges = checkAutoBadges(session.username, { obbyWon: true, coins: totalCoins });
      badges.forEach((b) => ui.showGameToast('Badge Unlocked!', b.name, b.icon));
      ui.setCoins(totalCoins, runCoins);
      ui.updateLeaderboard(totalCoins, currentStage, agentManager.getLeaderboardRows());
      agentManager.onPlayerEvent('finish', `${runTime.toFixed(1)}s`);
      submitLeaderboardScore('obby', runCoins, Number(runTime.toFixed(2)), session);
      multiplayer?.announceActivity?.(`${session.displayName} finished Mega Obby in ${runTime.toFixed(1)}s (${medal.label})!`, medal.icon || '⚡');
      ui.showFinish(runTime, runCoins, bestTime, droppedToken, medal);
    }
  }

  if (currentStage > 0 && !finished && !builder.active) {
    runTime += dt;
  }
  if (tokenBuff.timer > 0) {
    tokenBuff.timer -= dt;
    if (tokenBuff.timer <= 0) {
      const ended = tokenBuff.label;
      Object.assign(tokenBuff, { timer: 0, speed: 1, jump: 1, coins: 1, fly: false, label: '' });
      if (ended) ui.toast(`${ended} Token boost ended.`);
    }
  }
  const tenth = Math.floor(runTime * 10);
  if (tenth !== lastTimerTenth) {
    lastTimerTenth = tenth;
    ui.setTimer(runTime);
  }

  // Texel-snapped shadow camera following to eliminate shadow-edge shimmering
  const snapX = Math.round(body.pos.x * 2) / 2;
  const snapZ = Math.round(body.pos.z * 2) / 2;
  sun.position.set(snapX + 60, body.pos.y + 120, snapZ + 40);
  sun.target.position.set(snapX, body.pos.y, snapZ);

  camDip += (0 - camDip) * Math.min(1, dt * 12);
  const spec = multiplayer?.getSpectateTarget?.();
  if (spec?.group) {
    if (multiplayer?.getSpectateMode?.() !== 'follow') {
      spec.group.visible = false;
      camera.position.set(spec.group.position.x, spec.group.position.y + 2.6, spec.group.position.z);
      const yaw = spec.hasCamPov ? spec.camYaw : (spec.group.rotation.y + Math.PI);
      const pitch = spec.hasCamPov ? -spec.camPitch : 0;
      camera.rotation.set(pitch, yaw, 0, 'YXZ');
      const targetFov = spec.camFov || 60;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }
    } else {
      spec.group.visible = true;
      camTarget.set(spec.group.position.x, spec.group.position.y + 3.6, spec.group.position.z);
      controls.updateCamera(camera, camTarget, dt);
    }
  } else {
    camTarget.set(body.pos.x, body.pos.y + 3.6 + camDip, body.pos.z);
    controls.updateCamera(camera, camTarget, dt);
  }
  camJuice.update(dt);

  if (builder.active) builder.updateHover();
  renderer.render(scene, camera);
}

let rafId = requestAnimationFrame(tick);

window.addEventListener('pagehide', () => {
  cancelAnimationFrame(rafId);
  stopAmbient();
  vfx.dispose?.();
  floatText.dispose?.();
  addPart.dispose?.();
  engine.dispose?.();
}, { once: true });
