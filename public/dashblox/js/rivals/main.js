// DashBlox RIVALS — First-Person 1v1 Tactical Arena Duel (Best of 5 Rounds).
import * as THREE from 'three';
import { createAvatar } from '../game/avatar.js';
import { createBody, stepBody } from '../game/physics.js';
import { requireSession, addCoins, awardXp, updateChallengeProgress, recordWorldPlayed, completeStarterStep, checkAutoBadges } from '../auth.js';
import { applyRealism } from '../settings.js';
import { ruinsSfx } from '../ruins/audio.js';
import { sfx, haptic, hapticPattern } from '../core/audio.js';
import { showWebGLUnavailable, createCameraJuice } from '../core/engine.js';
import { flashEdgeVignette } from '../core/vfx.js';
import { createMultiplayer } from '../multiplayer.js';
import { submitLeaderboardScore } from '../supabase.js';

const session = requireSession();
if (!session) {
  location.replace('index.html');
  throw new Error('Session required');
}
recordWorldPlayed(session.username, 'rivals', 'RIVALS', 'rivals.html');

const canvas = document.getElementById('game-canvas');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
} catch (err) {
  showWebGLUnavailable();
  throw err;
}
renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.1, 600);
const camJuice = createCameraJuice(camera);
window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0f172a);
scene.fog = new THREE.Fog(0x0f172a, 90, 320);

scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 1.15));
const sun = new THREE.DirectionalLight(0xfff7ed, 2.2);
sun.position.set(45, 95, 35);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera;
sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 260;
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);
applyRealism(renderer, sun, scene, { skyTop: '#0f172a', skyHorizon: '#334155', ground: '#1e293b', sunColor: '#fff7ed' });

// Arena Geometry (Symmetrical RIVALS-style Duel Map)
const parts = [];
const wallMeshes = [];
function addPart({ size, pos, color, solid = true, emissive = null }) {
  const matOpts = { color, roughness: 0.65, metalness: 0.15 };
  if (emissive) { matOpts.emissive = emissive; matOpts.emissiveIntensity = 0.55; matOpts.roughness = 0.25; }
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial(matOpts));
  mesh.position.set(...pos);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  const p = { mesh, size: new THREE.Vector3(...size), pos: mesh.position, delta: new THREE.Vector3(), solid };
  if (solid) { parts.push(p); wallMeshes.push(mesh); }
  return p;
}

// Floor & Perimeter Walls
addPart({ size: [84, 2, 104], pos: [0, -1, 0], color: '#1e293b' });
addPart({ size: [86, 14, 2], pos: [0, 7, 52], color: '#334155' });
addPart({ size: [86, 14, 2], pos: [0, 7, -52], color: '#334155' });
addPart({ size: [2, 14, 104], pos: [42, 7, 0], color: '#334155' });
addPart({ size: [2, 14, 104], pos: [-42, 7, 0], color: '#334155' });

// Center Bridge & Neon Trim
addPart({ size: [16, 4.5, 12], pos: [0, 2.25, 0], color: '#475569' });
addPart({ size: [16.4, 0.3, 12.4], pos: [0, 4.6, 0], color: '#38bdf8', emissive: '#38bdf8', solid: false });
// Ramps up to Center Bridge
addPart({ size: [8, 1.5, 6], pos: [-12, 0.75, 0], color: '#334155' });
addPart({ size: [8, 3.0, 6], pos: [-9, 1.5, 0], color: '#475569' });
addPart({ size: [8, 1.5, 6], pos: [12, 0.75, 0], color: '#334155' });
addPart({ size: [8, 3.0, 6], pos: [9, 1.5, 0], color: '#475569' });

// Symmetrical Cover Crates & Pillars
[
  [-18, 2.5, 20, 6, 5, 6, '#64748b'],
  [18, 2.5, -20, 6, 5, 6, '#64748b'],
  [18, 2.5, 20, 6, 5, 6, '#475569'],
  [-18, 2.5, -20, 6, 5, 6, '#475569'],
  [0, 2.0, 28, 10, 4, 3, '#334155'],
  [0, 2.0, -28, 10, 4, 3, '#334155'],
  [-28, 3.5, 0, 5, 7, 14, '#1e293b'],
  [28, 3.5, 0, 5, 7, 14, '#1e293b'],
].forEach(([x, y, z, w, h, d, col]) => addPart({ size: [w, h, d], pos: [x, y, z], color: col }));

// Weapon Catalog
const PRIMARIES = {
  ar: { id: 'ar', name: 'Assault Rifle', dmg: 18, crit: 28, rof: 0.11, mag: 28, reload: 1.35, spread: 0.018, pellets: 1, auto: true, zoom: 65, color: '#38bdf8' },
  smg: { id: 'smg', name: 'Hyper SMG', dmg: 12, crit: 20, rof: 0.065, mag: 40, reload: 1.15, spread: 0.032, pellets: 1, auto: true, zoom: 68, color: '#22c55e' },
  shotgun: { id: 'shotgun', name: 'Shotgun', dmg: 13, crit: 20, rof: 0.65, mag: 6, reload: 1.5, spread: 0.075, pellets: 6, auto: false, zoom: 65, color: '#f97316' },
  burst: { id: 'burst', name: 'Pulse Rifle', dmg: 25, crit: 42, rof: 0.22, mag: 24, reload: 1.3, spread: 0.005, pellets: 1, auto: false, zoom: 55, color: '#06b6d4' },
  sniper: { id: 'sniper', name: 'Sniper', dmg: 65, crit: 110, rof: 0.95, mag: 5, reload: 1.8, spread: 0.001, pellets: 1, auto: false, zoom: 32, color: '#a855f7' },
  railgun: { id: 'railgun', name: 'Railgun', dmg: 55, crit: 95, rof: 0.72, mag: 6, reload: 1.65, spread: 0.0, pellets: 1, auto: false, zoom: 45, color: '#facc15' },
  minigun: { id: 'minigun', name: 'Cyber Minigun', dmg: 11, crit: 17, rof: 0.072, mag: 65, reload: 2.1, spread: 0.038, pellets: 1, auto: true, zoom: 68, color: '#ef4444' },
};
const SECONDARY = { id: 'revolver', name: 'Revolver', dmg: 32, crit: 52, rof: 0.34, mag: 6, reload: 1.2, spread: 0.008, pellets: 1, auto: false, zoom: 60, color: '#facc15' };
const MELEE = { id: 'katana', name: 'Katana', dmg: 45, rof: 0.38, range: 7.5, speedBonus: 1.22, color: '#2dd4bf' };

// First-Person Viewmodel attached to Camera
const vmGroup = new THREE.Group();
camera.add(vmGroup);
scene.add(camera);

function buildViewmodel(slot, weaponId) {
  while (vmGroup.children.length) {
    const child = vmGroup.children[0];
    child.traverse?.((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
        else obj.material.dispose();
      }
    });
    vmGroup.remove(child);
  }
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.35, metalness: 0.6 });
  const accentCol = slot === 0 ? PRIMARIES[weaponId].color : slot === 1 ? SECONDARY.color : MELEE.color;
  const glow = new THREE.MeshStandardMaterial({ color: accentCol, emissive: accentCol, emissiveIntensity: 0.45 });

  if (slot === 2) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.85, 0.04), glow);
    blade.position.set(0, 0.25, -0.2);
    blade.rotation.x = -0.35;
    g.add(blade);
  } else if (slot === 0 && weaponId === 'minigun') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.55), dark);
    g.add(body);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const brl = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.52, 8), glow);
      brl.rotation.x = Math.PI / 2;
      brl.position.set(Math.cos(a) * 0.055, 0.02 + Math.sin(a) * 0.055, -0.45);
      g.add(brl);
    }
  } else if (slot === 0 && weaponId === 'railgun') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.16, 0.7), dark);
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.62), glow);
    railTop.position.set(0, 0.07, -0.42);
    const railBot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.62), glow);
    railBot.position.set(0, -0.02, -0.42);
    g.add(body, railTop, railBot);
  } else {
    const len = slot === 0 && weaponId === 'sniper' ? 0.9 : slot === 0 && weaponId === 'smg' ? 0.38 : 0.55;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, len), dark);
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, weaponId === 'shotgun' ? 0.44 : 0.35), glow);
    barrel.position.set(0, 0.04, -0.38);
    g.add(body, barrel);
  }
  g.position.set(0.32, -0.26, -0.55);
  vmGroup.add(g);
}

// Real Online Multiplayer Room (RIVALS 1v1 / Arena PvP)
const equipped = (() => {
  try { return JSON.parse(localStorage.getItem(`bv_equipped_${session.username}`)) || {}; } catch { return {}; }
})();

const mp = createMultiplayer({
  roomId: 'rivals-arena',
  scene,
  session,
  equipped,
  withHitboxes: true,
  onPlayersChange(list) {
    if (list.length > 0 && match.active) {
      showBanner(`${list[0].displayName} is in the Arena!`);
    }
  },
  onEvent(payload) {
    if (payload.type === 'shot' && payload.data) {
      const f = payload.data.from;
      const t = payload.data.to;
      if (f && t) spawnTracer(new THREE.Vector3(...f), new THREE.Vector3(...t), payload.data.color || 0xef4444);
    } else if (payload.type === 'hit' && payload.data?.targetId === mp.room.clientId) {
      if (!match.active || match.roundFreeze > 0) return;
      p.hp = Math.max(0, p.hp - (payload.data.dmg || 15));
      ruinsSfx.hurt();
      if (p.hp <= 0) {
        mp.sendEvent('ko', { killerId: payload.clientId });
        endRound(false);
      }
    } else if (payload.type === 'ko' && payload.data?.killerId === mp.room.clientId) {
      if (!match.active || match.roundFreeze > 0) return;
      endRound(true);
    }
  },
});

// Tracers & Particles
const tracers = [];
function spawnTracer(from, to, color = 0x38bdf8) {
  if (tracers.length >= 40) {
    const old = tracers.shift();
    scene.remove(old.line);
    old.line.geometry.dispose();
    old.line.material.dispose();
  }
  const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 });
  const line = new THREE.Line(geo, mat);
  scene.add(line);
  tracers.push({ line, life: 0.09 });
}

// AI Challenger Bot (active when no human opponent is in the room)
const botAvatar = createAvatar('ShadowDuelist', {
  avatarColor: '#ef4444',
  skinTone: '#fbdcc4',
  pantsColor: '#0f172a',
  hairStyle: 'ninja',
  hairColor: '#18181b',
  faceStyle: 'fierce',
  equipped: { weapon: 'cyber_blaster', hat: 'ninja_mask' },
});
const hitMat = new THREE.MeshBasicMaterial({ visible: false });
const botBodyBox = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.8, 1.8), hitMat);
botBodyBox.position.y = 2.1;
botBodyBox.userData = { isBot: true, isHead: false };
const botHeadBox = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.9, 1.9), hitMat);
botHeadBox.position.y = 4.55;
botHeadBox.userData = { isBot: true, isHead: true };
botAvatar.group.add(botBodyBox, botHeadBox);
scene.add(botAvatar.group);

const bot = {
  pos: new THREE.Vector3(0, 0, -40),
  hp: 100,
  maxHp: 100,
  fireCd: 1.0,
  strafePhase: 0,
};

function damageBot(dmg, crit) {
  if (!match.active || match.roundFreeze > 0 || mp.remotes.size > 0) return;
  bot.hp = Math.max(0, bot.hp - dmg);
  showHitmarker(crit);
  ruinsSfx.hit(crit);
  if (bot.hp <= 0) {
    endRound(true);
  }
}

// Player State
const playerBody = createBody(0, 2, 40);
const p = {
  yaw: 0,
  pitch: 0,
  hp: 100,
  maxHp: 100,
  slot: 0, // 0=Primary, 1=Secondary, 2=Katana
  primaryId: 'ar',
  ammo: [28, 6],
  reloading: 0,
  fireCd: 0,
  slideCd: 0,
  slideTimer: 0,
  slideDir: new THREE.Vector3(),
  grenadeCd: 0,
  ads: false,
  recoil: 0,
  mouseDown: false,
};

const match = {
  active: false,
  paused: false,
  round: 1,
  pWins: 0,
  rWins: 0,
  roundFreeze: 0,
  dashBitz: 0,
  elapsed: 0,
};

// Controls
const keys = new Set();
const pauseModal = document.getElementById('pause-modal');
function togglePause(forceState) {
  if (!match.active) return;
  const next = typeof forceState === 'boolean' ? forceState : !match.paused;
  match.paused = next;
  pauseModal.hidden = !next;
  if (next) {
    keys.clear();
    p.mouseDown = false;
    p.ads = false;
    document.exitPointerLock?.();
  }
}

window.addEventListener('keydown', (e) => {
  if (['Space', 'Tab'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.code === 'KeyP' && !e.repeat) togglePause();
  if (!match.active || match.paused) return;
  if (e.code === 'Digit1') switchSlot(0);
  if (e.code === 'Digit2') switchSlot(1);
  if (e.code === 'Digit3') switchSlot(2);
  if (e.code === 'KeyR') startReload();
  if (e.code === 'KeyG') throwGrenade();
  if (e.code === 'ShiftLeft' || e.code === 'KeyC') triggerSlide();
  if (e.code === 'KeyM') {
    const m = ruinsSfx.toggleMute();
    btnMute.textContent = m ? '🔇' : '🔊';
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => {
  keys.clear();
  p.mouseDown = false;
  p.ads = false;
});
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== canvas) {
    p.mouseDown = false;
    p.ads = false;
  }
});

function safePointerLock() {
  try {
    const res = canvas.requestPointerLock?.();
    if (res && typeof res.catch === 'function') res.catch(() => {});
  } catch {}
}

canvas.addEventListener('mousedown', (e) => {
  ruinsSfx.unlock();
  if (match.active && document.pointerLockElement !== canvas) {
    safePointerLock();
    return;
  }
  if (e.button === 0) { p.mouseDown = true; if (match.active) tryFire(); }
  if (e.button === 2) p.ads = true;
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) p.mouseDown = false;
  if (e.button === 2) p.ads = false;
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas || !match.active) return;
  const sens = p.ads && p.slot === 0 && p.primaryId === 'sniper' ? 0.0012 : 0.0024;
  p.yaw -= e.movementX * sens;
  p.pitch = Math.max(-1.42, Math.min(1.42, p.pitch - e.movementY * sens));
});

function switchSlot(s) {
  if (p.slot === s) return;
  p.slot = s;
  p.reloading = 0;
  p.ads = false;
  buildViewmodel(s, p.primaryId);
}

function curWeapon() {
  return p.slot === 0 ? PRIMARIES[p.primaryId] : p.slot === 1 ? SECONDARY : MELEE;
}

function startReload() {
  if (p.slot === 2 || p.reloading > 0) return;
  const w = curWeapon();
  if (p.ammo[p.slot] >= w.mag) return;
  p.reloading = w.reload;
  ruinsSfx.click();
}

function triggerSlide() {
  if (p.slideCd > 0 || match.roundFreeze > 0) return;
  p.slideCd = 1.6;
  p.slideTimer = 0.28;
  const f = new THREE.Vector3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
  p.slideDir.copy(f);
  ruinsSfx.dodge();
}

const grenades = [];
function throwGrenade() {
  if (p.grenadeCd > 0 || match.roundFreeze > 0) return;
  p.grenadeCd = 7.0;
  const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(p.pitch, p.yaw, 0, 'YXZ')).normalize();
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 10, 10),
    new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 0.7 }),
  );
  mesh.position.copy(camera.position).addScaledVector(dir, 1.5);
  scene.add(mesh);
  grenades.push({ mesh, vel: dir.multiplyScalar(38).add(new THREE.Vector3(0, 12, 0)), fuse: 1.4 });
  ruinsSfx.swing(1.2);
}

const elHitmarker = document.getElementById('hitmarker');
function showHitmarker(crit) {
  elHitmarker.style.color = crit ? '#ef4444' : '#ffffff';
  elHitmarker.hidden = false;
  clearTimeout(showHitmarker._t);
  showHitmarker._t = setTimeout(() => { elHitmarker.hidden = true; }, 120);
}

const raycaster = new THREE.Raycaster();
function tryFire() {
  if (!match.active || match.roundFreeze > 0 || p.fireCd > 0 || p.reloading > 0) return;

  if (p.slot === 2) {
    // Katana Melee
    p.fireCd = MELEE.rof;
    p.recoil = 0.35;
    ruinsSfx.swing(1.3);
    mp.sendEvent('swing', {});
    for (const r of mp.remotes.values()) {
      if (playerBody.pos.distanceTo(r.targetPos) <= MELEE.range) {
        mp.sendEvent('hit', { targetId: r.clientId, dmg: MELEE.dmg, crit: false });
        showHitmarker(false);
        break;
      }
    }
    if (mp.remotes.size === 0 && playerBody.pos.distanceTo(bot.pos) <= MELEE.range) {
      damageBot(MELEE.dmg, false);
    }
    return;
  }

  const w = curWeapon();
  if (p.ammo[p.slot] <= 0) { startReload(); return; }
  p.ammo[p.slot] -= 1;
  p.fireCd = w.rof;
  p.recoil = Math.min(0.22, p.recoil + (w.id === 'sniper' ? 0.18 : 0.055));
  ruinsSfx.swing(w.id === 'sniper' ? 0.65 : w.id === 'shotgun' ? 0.75 : 1.4);

  const botTargets = mp.remotes.size === 0 ? [botBodyBox, botHeadBox] : [];
  const targets = [...mp.getHitboxes(), ...botTargets, ...wallMeshes];
  for (let i = 0; i < w.pellets; i++) {
    const spread = p.ads ? w.spread * 0.35 : w.spread;
    const dir = new THREE.Vector3(
      (Math.random() - 0.5) * spread,
      (Math.random() - 0.5) * spread,
      -1,
    ).applyEuler(new THREE.Euler(p.pitch, p.yaw, 0, 'YXZ')).normalize();

    raycaster.set(camera.position, dir);
    const hits = raycaster.intersectObjects(targets, false);
    const endPt = hits.length ? hits[0].point : camera.position.clone().addScaledVector(dir, 140);
    const startPt = camera.position.clone().addScaledVector(dir, 1.2).add(new THREE.Vector3(0, -0.15, 0));
    spawnTracer(startPt, endPt, w.color);
    mp.sendEvent('shot', { from: [startPt.x, startPt.y, startPt.z], to: [endPt.x, endPt.y, endPt.z], color: w.color });

    if (hits.length && hits[0].object.userData?.clientId) {
      const crit = hits[0].object.userData.isHead;
      mp.sendEvent('hit', { targetId: hits[0].object.userData.clientId, dmg: crit ? w.crit : w.dmg, crit });
      showHitmarker(crit);
      ruinsSfx.hit(crit);
    } else if (hits.length && hits[0].object.userData?.isBot) {
      const crit = hits[0].object.userData.isHead;
      damageBot(crit ? w.crit : w.dmg, crit);
    }
  }
  if (p.ammo[p.slot] === 0) startReload();
}

let endRoundTimer = null;
function endRound(playerWon) {
  if (match.roundFreeze > 0) return;
  match.roundFreeze = 2.2;
  if (playerWon) {
    match.pWins += 1;
    match.dashBitz += 10;
    addCoins(session.username, 10);
    awardXp(session.username, 15);
    updateChallengeProgress(session.username, 'coins', 10);
    updateChallengeProgress(session.username, 'bot_kos', 1);
    ruinsSfx.parry();
    sfx.coin(match.pWins);
    hapticPattern('combo');
    flashEdgeVignette('win', 0.7);
    camJuice.impact({ trauma: 0.4, fov: 5, stop: 0.045 });
    showBanner(`ROUND ${match.round} WON! (+10 DashBitz)`);
  } else {
    match.rWins += 1;
    ruinsSfx.hurt();
    hapticPattern('crash');
    flashEdgeVignette('danger', 0.8);
    camJuice.impact({ trauma: 0.5, fov: -4, stop: 0.04 });
    showBanner(`ROUND ${match.round} LOST`);
  }

  clearTimeout(endRoundTimer);
  endRoundTimer = setTimeout(() => {
    const score = match.pWins * 300 + match.dashBitz * 10;
    submitLeaderboardScore('rivals', score, null, session);
    if (match.pWins >= 5 || match.rWins >= 5) {
      match.active = false;
      document.exitPointerLock?.();
      const wonMatch = match.pWins >= 5;
      if (wonMatch) {
        match.dashBitz += 40;
        addCoins(session.username, 40);
        awardXp(session.username, 40);
        updateChallengeProgress(session.username, 'coins', 40);
        checkAutoBadges(session.username, { firstWin: true });
        ruinsSfx.portal();
        sfx.win();
        hapticPattern('win');
        flashEdgeVignette('win', 0.9);
        submitLeaderboardScore('rivals', match.pWins * 300 + match.dashBitz * 10, null, session);
        mp.announceActivity?.(`${session.displayName} won a RIVALS 1v1 duel (${match.pWins}-${match.rWins})!`, '🎯');
      }
      completeStarterStep(session.username, 'play_game');
      document.getElementById('go-title').textContent = wonMatch ? '🏆 VICTORY!' : '💀 DEFEAT';
      document.getElementById('go-stats').textContent =
        `Final Score ${match.pWins} - ${match.rWins} • +${match.dashBitz} DashBitz earned!`;
      document.getElementById('gameover-modal').hidden = false;
    } else {
      match.round += 1;
      resetRound();
    }
  }, 1900);
}

function resetRound() {
  match.roundFreeze = 0.6;
  p.hp = p.maxHp;
  p.ammo = [PRIMARIES[p.primaryId].mag, SECONDARY.mag];
  p.reloading = 0;
  const ids = [mp.room?.clientId, ...mp.remotes.keys()].filter(Boolean).sort();
  const side = (ids.indexOf(mp.room?.clientId) % 2 === 0) ? 40 : -40;
  playerBody.pos.set(0, 2, side);
  playerBody.vel.set(0, 0, 0);
  p.yaw = side > 0 ? 0 : Math.PI;
  p.pitch = 0;
  bot.hp = bot.maxHp;
  bot.pos.set(0, 0, -side);
  bot.fireCd = 1.2;
  botAvatar.group.position.copy(bot.pos);
  showBanner(`ROUND ${match.round} — FIGHT!`);
}

// UI & Modals
const elScore = document.getElementById('hud-score');
const elHp = document.getElementById('hud-hp');
const elRivalHp = document.getElementById('hud-rival-hp');
const elAmmo = document.getElementById('hud-ammo');
const elWeapon = document.getElementById('hud-weapon');
const elBanner = document.getElementById('banner');
const btnMute = document.getElementById('btn-mute');
btnMute.textContent = ruinsSfx.muted ? '🔇' : '🔊';
btnMute.onclick = () => {
  const m = ruinsSfx.toggleMute();
  btnMute.textContent = m ? '🔇' : '🔊';
};

function showBanner(msg) {
  elBanner.textContent = msg;
  elBanner.classList.add('show');
  clearTimeout(showBanner._t);
  showBanner._t = setTimeout(() => elBanner.classList.remove('show'), 2000);
}

document.querySelectorAll('[data-primary]').forEach((btn) => {
  btn.onclick = () => {
    ruinsSfx.unlock();
    clearTimeout(endRoundTimer);
    p.primaryId = btn.dataset.primary;
    p.slot = 0;
    buildViewmodel(0, p.primaryId);
    match.active = true;
    match.paused = false;
    match.round = 1;
    match.pWins = 0;
    match.rWins = 0;
    match.dashBitz = 0;
    match.elapsed = 0;
    document.getElementById('loadout-modal').hidden = true;
    pauseModal.hidden = true;
    resetRound();
    safePointerLock();
  };
});

document.getElementById('btn-retry').onclick = () => {
  clearTimeout(endRoundTimer);
  document.getElementById('gameover-modal').hidden = true;
  document.getElementById('loadout-modal').hidden = false;
};
document.getElementById('btn-pause').onclick = () => togglePause();
document.getElementById('btn-resume').onclick = () => {
  togglePause(false);
  safePointerLock();
};
document.getElementById('btn-pause-loadout').onclick = () => {
  clearTimeout(endRoundTimer);
  match.active = false;
  match.paused = false;
  pauseModal.hidden = true;
  document.getElementById('loadout-modal').hidden = false;
};
document.getElementById('btn-pause-home').onclick = () => { location.href = 'home.html'; };
window.addEventListener('dashblox:match-start', () => {
  ruinsSfx.unlock();
  clearTimeout(endRoundTimer);
  p.primaryId = p.primaryId || 'ar';
  buildViewmodel(0, p.primaryId);
  match.active = true;
  match.paused = false;
  match.round = 1;
  match.pWins = 0;
  match.rWins = 0;
  match.dashBitz = 0;
  match.elapsed = 0;
  document.getElementById('loadout-modal').hidden = true;
  document.getElementById('gameover-modal').hidden = true;
  pauseModal.hidden = true;
  resetRound();
});
window.addEventListener('dashblox:coop-boost', (e) => {
  const sender = e.detail?.sender || 'A friend';
  p.hp = Math.min(p.maxHp, p.hp + 35);
  p.ammo = [PRIMARIES[p.primaryId].mag, SECONDARY.mag];
  showBanner(`⚡ ${sender} dropped an Ammo & +35 HP Supply Crate!`);
});
document.getElementById('btn-leave').onclick = () => { location.href = 'home.html'; };
document.getElementById('btn-go-home').onclick = () => { location.href = 'home.html'; };
document.getElementById('loading').classList.add('hide');

// Mobile Touch Controls (Joystick + Canvas Look + Action Buttons)
let touchJoyX = 0;
let touchJoyY = 0;
let touchJumpHeld = false;
{
  const joyBase = document.getElementById('touch-joy-base');
  const joyKnob = document.getElementById('touch-joy-knob');
  let joyId = null;
  if (joyBase && joyKnob) {
    const updateJoy = (touch) => {
      const rect = joyBase.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxR = rect.width * 0.38;
      let dx = touch.clientX - cx;
      let dy = touch.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
      joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      touchJoyX = dx / maxR;
      touchJoyY = -dy / maxR;
    };
    joyBase.addEventListener('touchstart', (e) => {
      e.preventDefault();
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
          touchJoyX = 0;
          touchJoyY = 0;
          joyKnob.style.transform = 'translate(0px, 0px)';
        }
      }
    };
    joyBase.addEventListener('touchend', endJoy);
    joyBase.addEventListener('touchcancel', endJoy);
  }

  let lookId = null;
  let lookX = 0;
  let lookY = 0;
  canvas.addEventListener('touchstart', (e) => {
    if (!match.active || match.paused) return;
    if (lookId === null && e.changedTouches.length) {
      lookId = e.changedTouches[0].identifier;
      lookX = e.changedTouches[0].clientX;
      lookY = e.changedTouches[0].clientY;
    }
  }, { passive: true });
  canvas.addEventListener('touchmove', (e) => {
    if (!match.active || match.paused) return;
    for (const t of e.changedTouches) {
      if (t.identifier === lookId) {
        const dx = t.clientX - lookX;
        const dy = t.clientY - lookY;
        lookX = t.clientX;
        lookY = t.clientY;
        p.yaw -= dx * 0.0045;
        p.pitch = Math.max(-1.42, Math.min(1.42, p.pitch - dy * 0.0045));
      }
    }
  }, { passive: true });
  const endLook = (e) => {
    for (const t of e.changedTouches) if (t.identifier === lookId) lookId = null;
  };
  canvas.addEventListener('touchend', endLook);
  canvas.addEventListener('touchcancel', endLook);

  const tFire = document.getElementById('touch-fire');
  if (tFire) {
    tFire.addEventListener('touchstart', (e) => { e.preventDefault(); p.mouseDown = true; if (match.active) tryFire(); }, { passive: false });
    tFire.addEventListener('touchend', () => { p.mouseDown = false; });
    tFire.addEventListener('touchcancel', () => { p.mouseDown = false; });
  }
  const tJump = document.getElementById('touch-jump');
  if (tJump) {
    tJump.addEventListener('touchstart', (e) => { e.preventDefault(); touchJumpHeld = true; }, { passive: false });
    tJump.addEventListener('touchend', () => { touchJumpHeld = false; });
    tJump.addEventListener('touchcancel', () => { touchJumpHeld = false; });
  }
  document.getElementById('touch-slide')?.addEventListener('click', () => { if (match.active) triggerSlide(); });
  document.getElementById('touch-reload')?.addEventListener('click', () => { if (match.active) startReload(); });
  document.getElementById('touch-nade')?.addEventListener('click', () => { if (match.active) throwGrenade(); });
  document.querySelectorAll('.touch-swap-btn[data-slot]').forEach((b) => {
    b.addEventListener('click', () => switchSlot(Number(b.dataset.slot)));
  });
}

// Main Loop
let last = performance.now();
const moveVec = new THREE.Vector3();

function loop(now) {
  requestAnimationFrame(loop);
  if (document.hidden) { last = now; return; }
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (match.active && !match.paused) {
    match.elapsed += dt;
    match.roundFreeze = Math.max(0, match.roundFreeze - dt);
    p.fireCd = Math.max(0, p.fireCd - dt);
    p.slideCd = Math.max(0, p.slideCd - dt);
    p.grenadeCd = Math.max(0, p.grenadeCd - dt);
    p.recoil = Math.max(0, p.recoil - dt * 1.8);

    if (p.reloading > 0) {
      p.reloading -= dt;
      if (p.reloading <= 0) p.ammo[p.slot] = curWeapon().mag;
    }

    if (p.mouseDown && curWeapon().auto) tryFire();

    // Movement
    let f = touchJoyY, r = touchJoyX;
    if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) r += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) r -= 1;
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
    moveVec.set(-s * f + c * r, 0, -c * f - s * r);
    if (moveVec.lengthSq() > 1) moveVec.normalize();

    if (p.slideTimer > 0) {
      p.slideTimer -= dt;
      playerBody.pos.addScaledVector(p.slideDir, 42 * dt);
    }
    const spd = p.slot === 2 ? MELEE.speedBonus : 1.15;
    const res = stepBody(playerBody, parts, dt, moveVec, keys.has('Space') || touchJumpHeld, { speedMult: spd });
    if (res.jumped) ruinsSfx.jump();

    // Camera & ADS FOV
    const targetFov = p.ads ? (p.slot === 0 ? PRIMARIES[p.primaryId].zoom : 55) : 75;
    if (Math.abs(targetFov - camera.fov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, 14 * dt);
      camera.updateProjectionMatrix();
    }

    camera.position.set(playerBody.pos.x, playerBody.pos.y + (p.slideTimer > 0 ? 2.6 : 4.2), playerBody.pos.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = p.yaw;
    camera.rotation.x = p.pitch + p.recoil * 0.35;
    vmGroup.position.z = p.recoil * 0.25;

    // Sync Online Player Position & Animate Remote Players
    const animState = !playerBody.grounded ? 'jump' : moveVec.lengthSq() > 0.05 ? 'walk' : 'idle';
    mp.update(dt, playerBody.pos, p.yaw + Math.PI, animState, Math.hypot(playerBody.vel.x, playerBody.vel.z), match.pWins, p.hp, {
      yaw: p.yaw,
      pitch: p.pitch,
      pos: [camera.position.x, camera.position.y, camera.position.z],
      fov: camera.fov,
    });

    // AI Challenger Bot behavior when no human opponent is present
    const hasHumanOpponent = mp.remotes.size > 0;
    botAvatar.group.visible = !hasHumanOpponent;
    if (!hasHumanOpponent && match.roundFreeze <= 0 && bot.hp > 0) {
      bot.strafePhase += dt * 2.1;
      const toPlayer = new THREE.Vector3(playerBody.pos.x - bot.pos.x, 0, playerBody.pos.z - bot.pos.z);
      const dist = toPlayer.length() || 1;
      const dir = toPlayer.clone().divideScalar(dist);
      const strafe = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(Math.sin(bot.strafePhase) * 10);
      const advance = dist > 20 ? 7.5 : dist < 12 ? -5.5 : 0;
      bot.pos.x = Math.max(-36, Math.min(36, bot.pos.x + (dir.x * advance + strafe.x) * dt));
      bot.pos.z = Math.max(-46, Math.min(46, bot.pos.z + (dir.z * advance + strafe.z) * dt));
      botAvatar.group.position.copy(bot.pos);
      botAvatar.group.rotation.y = Math.atan2(toPlayer.x, toPlayer.z);
      botAvatar.animate('walk', 9, dt);

      bot.fireCd -= dt;
      if (bot.fireCd <= 0) {
        bot.fireCd = 0.65 + Math.random() * 0.45;
        const startPt = bot.pos.clone().add(new THREE.Vector3(0, 3.8, 0));
        const aimPt = playerBody.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3.2, 2.5 + (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 3.2));
        spawnTracer(startPt, aimPt, 0xef4444);
        ruinsSfx.swing(1.1);
        if (Math.random() < 0.36) {
          p.hp = Math.max(0, p.hp - 12);
          ruinsSfx.hurt();
          if (p.hp <= 0) endRound(false);
        }
      }
    }

    // Grenades
    for (let i = grenades.length - 1; i >= 0; i--) {
      const g = grenades[i];
      g.fuse -= dt;
      g.vel.y -= 36 * dt;
      g.mesh.position.addScaledVector(g.vel, dt);
      if (g.mesh.position.y < 0.4) { g.mesh.position.y = 0.4; g.vel.y *= -0.45; g.vel.x *= 0.7; g.vel.z *= 0.7; }
      if (g.fuse <= 0) {
        ruinsSfx.chargedSlam();
        for (const r of mp.remotes.values()) {
          const d = g.mesh.position.distanceTo(r.targetPos);
          if (d < 12) {
            mp.sendEvent('hit', { targetId: r.clientId, dmg: Math.round(75 * (1 - d / 14)), crit: false });
            showHitmarker(true);
          }
        }
        if (!hasHumanOpponent) {
          const db = g.mesh.position.distanceTo(bot.pos);
          if (db < 12) damageBot(Math.round(75 * (1 - db / 14)), true);
        }
        scene.remove(g.mesh);
        g.mesh.geometry.dispose();
        g.mesh.material.dispose();
        grenades.splice(i, 1);
      }
    }
  } else {
    botAvatar.group.visible = mp.remotes.size === 0;
    mp.update(dt, playerBody.pos, p.yaw + Math.PI, 'idle', 0, match.pWins, p.hp, {
      yaw: p.yaw,
      pitch: p.pitch,
      pos: [camera.position.x, camera.position.y, camera.position.z],
      fov: camera.fov,
    });
  }

  // Tracers
  for (let i = tracers.length - 1; i >= 0; i--) {
    tracers[i].life -= dt;
    if (tracers[i].life <= 0) {
      scene.remove(tracers[i].line);
      tracers[i].line.geometry.dispose();
      tracers[i].line.material.dispose();
      tracers.splice(i, 1);
    }
  }

  // HUD
  const w = curWeapon();
  const oppCount = mp.remotes.size;
  elScore.textContent = `${match.pWins} - ${match.rWins}`;
  elHp.textContent = `${p.hp} HP`;
  elRivalHp.textContent = oppCount > 0
    ? `🟢 ${oppCount} Online Opponent${oppCount > 1 ? 's' : ''}`
    : `🤖 ShadowDuelist: ${bot.hp} HP`;
  elWeapon.textContent = w.name;
  elAmmo.textContent = p.slot === 2 ? '∞' : p.reloading > 0 ? 'RELOADING…' : `${p.ammo[p.slot]} / ${w.mag}`;

  // Spectate POV / Follow Camera
  const spec = mp.getSpectateTarget?.();
  vmGroup.visible = !spec;
  if (spec) {
    const tp = spec.group ? spec.group.position : spec.targetPos;
    const sy = spec.hasCamPov ? spec.camYaw : ((spec.group ? spec.group.rotation.y : spec.targetYaw) - Math.PI);
    if (mp.getSpectateMode?.() !== 'follow') {
      if (spec.group) spec.group.visible = false;
      if (spec.hasCamPov && spec.camPos) camera.position.copy(spec.camPos);
      else camera.position.set(tp.x, tp.y + 4.2, tp.z);
      camera.rotation.order = 'YXZ';
      camera.rotation.y = sy;
      camera.rotation.x = spec.hasCamPov ? spec.camPitch : 0;
      if (spec.hasCamPov && spec.camFov && Math.abs(camera.fov - spec.camFov) > 0.1) {
        camera.fov = spec.camFov;
        camera.updateProjectionMatrix();
      }
    } else {
      if (spec.group) spec.group.visible = true;
      camera.position.set(tp.x + Math.sin(sy) * 8, tp.y + 5.2, tp.z + Math.cos(sy) * 8);
      camera.lookAt(tp.x, tp.y + 3.2, tp.z);
    }
  }

  camJuice.update(dt);
  renderer.render(scene, camera);
}

requestAnimationFrame(loop);
