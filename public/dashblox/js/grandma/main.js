// Escape from Grandma's House — Multiplayer Hide & Seek Entry Point.
import * as THREE from 'three';
import { requireSession, createEngine, createCameraJuice } from '../core/engine.js';
import { createVFX, createFloatText, flashEdgeVignette } from '../core/vfx.js';
import { sfx, startAmbient, stopAmbient, haptic, hapticPattern } from '../core/audio.js';
import { initSecrets, discoverSecret } from '../core/secrets.js';
import {
  getCoins, addCoins, awardXp, checkAutoBadges,
  updateChallengeProgress, recordWorldPlayed, completeStarterStep,
} from '../auth.js';
import { applyRealism } from '../settings.js';
import { createMultiplayer } from '../multiplayer.js';
import { submitLeaderboardScore } from '../supabase.js';
import { createAvatar } from '../game/avatar.js';
import { buildGrandmaHouse, resolveCircleAABB } from './world.js';
import { createGrandmaAI } from './ai.js';

const session = requireSession() || {
  username: 'Guest',
  displayName: 'Guest',
  avatarColor: '#38bdf8',
};
recordWorldPlayed(session.username, 'grandma', "Escape Grandma's House", 'grandma.html');
completeStarterStep(session.username, 'play_game');

const engine = createEngine({ fov: 62, far: 250, exposure: 1.05 });
const { canvas, renderer, camera } = engine;
const camJuice = createCameraJuice(camera);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x140f1e);
scene.fog = new THREE.Fog(0x140f1e, 18, 68);

scene.add(new THREE.HemisphereLight(0xffedd5, 0x1e1b4b, 0.85));
const sun = new THREE.DirectionalLight(0xfef3c7, 1.35);
sun.position.set(18, 32, 20);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);
applyRealism(renderer, sun, scene);

const vfx = createVFX(scene);
const floatText = createFloatText(document.body, camera);
const worldData = buildGrandmaHouse(scene);
const grandmaAI = createGrandmaAI(scene, worldData);

const equipped = (() => {
  try { return JSON.parse(localStorage.getItem(`bv_equipped_${session.username}`)) || {}; } catch { return {}; }
})();
const avatar = createAvatar(session.displayName, { ...session, equipped });
avatar.group.visible = false;
scene.add(avatar.group);

// DOM Elements
const $ = (id) => document.getElementById(id);
const elCoins = $('hud-coins');
const elKeys = $('hud-keys');
const elStatus = $('hud-status');
const elTimer = $('hud-timer');
const elAiMsg = $('hud-ai-msg');
const elVignette = $('heartbeat-vignette');
const elOverlay = $('round-overlay');
const elRoundIcon = $('round-icon');
const elRoundTitle = $('round-title');
const elRoundSub = $('round-sub');
const btnHide = $('btn-hide');
const btnDecoy = $('btn-decoy');
const btnSprint = $('btn-sprint');
const btnSpectatePov = $('btn-spectate-pov');
const btnNextRound = $('btn-next-round');

// Golden Keys (3 active per round)
const keyMeshes = [];
const keyGeo = new THREE.TorusGeometry(0.45, 0.12, 10, 20);
const keyMat = new THREE.MeshStandardMaterial({
  color: '#facc15',
  emissive: '#f59e0b',
  emissiveIntensity: 0.7,
  metalness: 0.8,
  roughness: 0.2,
});

function buildRoundKeys(indices = [0, 2, 4]) {
  for (const k of keyMeshes) scene.remove(k.mesh);
  keyMeshes.length = 0;
  indices.forEach((spawnIdx, idx) => {
    const sp = worldData.keySpawns[spawnIdx % worldData.keySpawns.length];
    const mesh = new THREE.Mesh(keyGeo, keyMat);
    mesh.position.set(sp.x, sp.y + 1.1, sp.z);
    scene.add(mesh);
    keyMeshes.push({ id: idx, spawnIdx, pos: sp.clone(), mesh, collected: false });
  });
}

// Cookie Decoy props
const decoys = [];
const cookieGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.14, 14);
const cookieMat = new THREE.MeshStandardMaterial({
  color: '#d97706',
  emissive: '#f59e0b',
  emissiveIntensity: 0.35,
  roughness: 0.6,
});

function spawnCookieProp(x, z) {
  const mesh = new THREE.Mesh(cookieGeo, cookieMat);
  mesh.position.set(x, 0.2, z);
  scene.add(mesh);
  decoys.push({ mesh, life: 6.0 });
  vfx.sparkles(new THREE.Vector3(x, 0.6, z), '#fbbf24', 10, 8);
}

// Round & Player State
const ROUND_DURATION = 150;
const state = {
  pos: worldData.playerSpawns[0].clone(),
  yaw: 0,
  pitch: 0.08,
  hidden: false,
  hidingSpot: null,
  caught: false,
  escaped: false,
  sprinting: false,
  decoyCd: 0,
  keysCollected: 0,
  roundTime: ROUND_DURATION,
  noiseCd: 0,
  heartbeatCd: 0,
  aiSyncCd: 0,
  lastNetAi: null,
  aiMsgTimer: 0,
};

let totalCoins = getCoins(session.username);
function refreshCoinsUI() {
  if (elCoins) elCoins.textContent = totalCoins.toLocaleString();
}
refreshCoinsUI();

function showAiMessage(txt, sec = 2.6) {
  if (!elAiMsg || !txt) return;
  elAiMsg.textContent = `👵 "${txt}"`;
  elAiMsg.hidden = false;
  state.aiMsgTimer = sec;
}

function updateKeysUI() {
  if (elKeys) elKeys.textContent = `🔑 ${state.keysCollected} / 3`;
  if (state.keysCollected >= 3 && !worldData.exitDoor.unlocked) {
    worldData.exitDoor.setUnlocked(true);
    sfx.reward();
    showAiMessage('The front door is unlocked! Run!', 3.0);
  }
}

function resetRound(broadcast = true) {
  const sp = worldData.playerSpawns[Math.floor(Math.random() * worldData.playerSpawns.length)];
  state.pos.copy(sp);
  state.pos.y = 0;
  state.yaw = 0;
  state.pitch = 0.08;
  state.hidden = false;
  state.hidingSpot = null;
  state.caught = false;
  state.escaped = false;
  state.decoyCd = 0;
  state.keysCollected = 0;
  state.roundTime = ROUND_DURATION;
  worldData.exitDoor.setUnlocked(false);

  const pool = worldData.keySpawns.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, 3);
  buildRoundKeys(pool);
  updateKeysUI();
  grandmaAI.reset();
  if (elOverlay) elOverlay.hidden = true;
  if (elVignette) elVignette.classList.remove('active');
  mp?.setSpectate?.(null);

  if (broadcast) {
    mp?.sendEvent?.('round_reset', { keyIndices: pool });
  }
  if (elAiMsg) {
    elAiMsg.textContent = '🔑 Find 3 Golden Keys & reach the Front Door!';
    elAiMsg.hidden = false;
    state.aiMsgTimer = 4.0;
  }
}

// Multiplayer Setup
const mp = createMultiplayer({
  roomId: 'grandma-house',
  scene,
  session,
  equipped,
  onEvent(payload) {
    if (!payload) return;
    const { type, data } = payload;
    if (type === 'grandma_state' && data) {
      state.lastNetAi = data;
    } else if (type === 'key_picked' && data) {
      const k = keyMeshes.find((item) => item.id === data.keyId);
      if (k && !k.collected) {
        k.collected = true;
        k.mesh.visible = false;
        state.keysCollected = keyMeshes.filter((x) => x.collected).length;
        updateKeysUI();
        sfx.coin(state.keysCollected);
      }
    } else if (type === 'door_unlocked') {
      worldData.exitDoor.setUnlocked(true);
    } else if (type === 'decoy_tossed' && data) {
      spawnCookieProp(data.x, data.z);
      grandmaAI.notifyNoise(new THREE.Vector3(data.x, 0, data.z), 2.5, 'cookie');
    } else if (type === 'player_caught' && data?.username) {
      showAiMessage(`Gotcha, ${data.username}!`, 2.4);
    } else if (type === 'round_reset') {
      resetRound(false);
      if (Array.isArray(data?.keyIndices)) buildRoundKeys(data.keyIndices);
    }
  },
});

resetRound(false);

// Controls: Keyboard, Mouse Look, Touch Joystick
const keys = new Set();
let dragLook = false;
let lastMouseX = 0;
let lastMouseY = 0;
let joyX = 0;
let joyY = 0;
let ambientStarted = false;

function ensureAmbient() {
  if (!ambientStarted && !sfx.muted) {
    ambientStarted = startAmbient('grandma');
  }
}

const btnMute = document.getElementById('btn-mute');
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

window.addEventListener('pagehide', () => stopAmbient(), { once: true });

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  ensureAmbient();
  keys.add(e.code);
  if (e.code === 'KeyE') toggleHide();
  if (e.code === 'KeyQ') tossDecoy();
  if (e.code === 'KeyM') {
    const muted = sfx.toggleMute();
    syncMuteBtn();
    if (muted) { stopAmbient(); ambientStarted = false; }
    else ensureAmbient();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => { keys.clear(); dragLook = false; });

canvas.addEventListener('mousedown', (e) => {
  sfx.unlock();
  ensureAmbient();
  if (e.button === 0 || e.button === 2) {
    dragLook = true;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
  }
});
window.addEventListener('mouseup', () => { dragLook = false; });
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

// Mobile touch-drag camera rotation on right side of canvas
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

// Touch Joystick & Buttons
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

// Actions
function toggleHide() {
  if (state.caught || state.escaped) return;
  if (state.hidden) {
    state.hidden = false;
    if (state.hidingSpot) {
      state.pos.set(state.hidingSpot.pos.x, 0, state.hidingSpot.pos.z);
    }
    state.hidingSpot = null;
    vfx.dustRing(state.pos, '#e2e8f0', 4, 4);
    sfx.click();
    return;
  }
  const near = worldData.hidingSpots.find(
    (s) => Math.hypot(state.pos.x - s.pos.x, state.pos.z - s.pos.z) <= (s.radius || 2.2) + 0.9,
  );
  if (near) {
    state.hidden = true;
    state.hidingSpot = near;
    state.yaw = near.peekYaw || 0;
    state.pitch = 0.05;
    vfx.dustRing(near.pos, '#a855f7', 5, 4);
    sfx.click();
    haptic(10);
  } else {
    sfx.error?.();
  }
}

function tossDecoy() {
  if (state.caught || state.escaped || state.decoyCd > 0) return;
  state.decoyCd = 10;
  const fx = -Math.sin(state.yaw);
  const fz = -Math.cos(state.yaw);
  const tx = state.pos.x + fx * 3.5;
  const tz = state.pos.z + fz * 3.5;
  const decoyPos = new THREE.Vector3(tx, 0.3, tz);
  spawnCookieProp(tx, tz);
  vfx.sparkles(decoyPos, '#fbbf24', 14, 10);
  vfx.pulseRing(decoyPos, '#f59e0b', 5, 0.45);
  grandmaAI.notifyNoise(new THREE.Vector3(tx, 0, tz), 2.5, 'cookie');
  mp?.sendEvent?.('decoy_tossed', { x: tx, z: tz });
  sfx.reward();
  haptic(12);
  showAiMessage('Ooh, fresh cookies?!', 2.2);
}

$('btn-home')?.addEventListener('click', () => { location.href = 'home.html'; });
btnHide?.addEventListener('click', toggleHide);
btnDecoy?.addEventListener('click', tossDecoy);
btnSprint?.addEventListener('mousedown', () => { state.sprinting = true; });
btnSprint?.addEventListener('mouseup', () => { state.sprinting = false; });
btnSprint?.addEventListener('mouseleave', () => { state.sprinting = false; });
window.addEventListener('blur', () => { state.sprinting = false; });
$('touch-hide')?.addEventListener('click', toggleHide);
$('touch-decoy')?.addEventListener('click', tossDecoy);
$('touch-sprint')?.addEventListener('touchstart', (e) => { e.preventDefault(); state.sprinting = true; }, { passive: false });
$('touch-sprint')?.addEventListener('touchend', () => { state.sprinting = false; });

btnSpectatePov?.addEventListener('click', () => {
  if (elOverlay) elOverlay.hidden = true;
  mp?.cycleSpectate?.(1);
});
btnNextRound?.addEventListener('click', () => resetRound(true));

function endRound(won, reasonTitle, reasonSub) {
  if (won) {
    state.escaped = true;
    totalCoins = addCoins(session.username, 50);
    refreshCoinsUI();
    updateChallengeProgress(session.username, 'coins', 50);
    awardXp(session.username, 40);
    checkAutoBadges(session.username, { obbyWon: true, coins: totalCoins });
    if (state.roundTime >= 60) {
      discoverSecret('grandma_cookies', { onReward: () => { totalCoins = getCoins(session.username); refreshCoinsUI(); } });
    }
    submitLeaderboardScore('grandma', Math.ceil(state.roundTime) * 10 + 500, null, session);
    sfx.win();
    hapticPattern('win');
    flashEdgeVignette('win', 0.85);
    camJuice.impact({ trauma: 0.3, fov: 8, stop: 0.04 });
    vfx.confetti(state.pos.clone().setY(2.2), 34);
    if (elRoundIcon) elRoundIcon.textContent = '🏆';
  } else {
    state.caught = true;
    sfx.oof();
    hapticPattern('crash');
    flashEdgeVignette('danger', 0.9);
    camJuice.impact({ trauma: 0.65, fov: -5, stop: 0.055 });
    mp?.sendEvent?.('player_caught', { username: session.displayName });
    if (elRoundIcon) elRoundIcon.textContent = '👵';
  }
  if (btnSpectatePov) btnSpectatePov.hidden = won || !(mp?.remotes && mp.remotes.size > 0);
  if (elRoundTitle) elRoundTitle.textContent = reasonTitle;
  if (elRoundSub) elRoundSub.textContent = reasonSub;
  if (elOverlay) elOverlay.hidden = false;
}

function isRoomHost() {
  if (!mp?.clientId) return true;
  const ids = [mp.clientId, ...(mp.remotes ? [...mp.remotes.keys()] : [])].filter(Boolean).sort();
  return ids[0] === mp.clientId;
}

// Main Loop
setTimeout(() => $('loading')?.classList.add('hide'), 220);

let lastTime = performance.now();
const moveVec = new THREE.Vector3();

function loop(now) {
  requestAnimationFrame(loop);
  if (document.hidden) { lastTime = now; return; }
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  vfx.update(dt);
  if (state.decoyCd > 0) state.decoyCd = Math.max(0, state.decoyCd - dt);
  if (btnDecoy) {
    btnDecoy.disabled = state.decoyCd > 0;
    btnDecoy.textContent = state.decoyCd > 0 ? `🍪 ${Math.ceil(state.decoyCd)}s` : '🍪 Toss Cookie (Q)';
  }
  if (state.aiMsgTimer > 0) {
    state.aiMsgTimer -= dt;
    if (state.aiMsgTimer <= 0 && elAiMsg) elAiMsg.hidden = true;
  }

  // Round Timer
  if (!state.caught && !state.escaped) {
    state.roundTime = Math.max(0, state.roundTime - dt);
    if (elTimer) {
      const m = Math.floor(state.roundTime / 60);
      const s = String(Math.floor(state.roundTime % 60)).padStart(2, '0');
      elTimer.textContent = `⏱️ ${m}:${s}`;
    }
    if (state.roundTime <= 0) {
      endRound(false, "Time's Up!", 'Grandma locked the house for the night! Watch teammates or play again.');
    }
  }

  // Player Movement
  const spec = mp?.getSpectateTarget?.();
  const sprintHeld = state.sprinting || keys.has('ShiftLeft') || keys.has('ShiftRight');
  let speed = 0;
  if (!state.caught && !state.escaped && !state.hidden && !spec) {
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
      const moveSpeed = sprintHeld ? 12.2 : 7.8;
      speed = moveSpeed;
      state.pos.addScaledVector(moveVec, moveSpeed * dt);
      resolveCircleAABB(state.pos, 0.85, worldData.colliders);

      if (sprintHeld) {
        state.noiseCd -= dt;
        if (state.noiseCd <= 0) {
          state.noiseCd = 0.45;
          grandmaAI.notifyNoise(state.pos, 1.35, 'sprint');
        }
      }
    }
  }

  // Animate & Collect Keys
  for (const k of keyMeshes) {
    if (k.collected) continue;
    k.mesh.rotation.y += dt * 2.4;
    k.mesh.position.y = k.pos.y + 1.1 + Math.sin(now * 0.004 + k.id) * 0.18;
    if (!state.caught && !state.escaped && Math.hypot(state.pos.x - k.pos.x, state.pos.z - k.pos.z) < 2.0) {
      k.collected = true;
      k.mesh.visible = false;
      state.keysCollected = keyMeshes.filter((x) => x.collected).length;
      updateKeysUI();
      totalCoins = addCoins(session.username, 15);
      refreshCoinsUI();
      updateChallengeProgress(session.username, 'coins', 15);
      awardXp(session.username, 12);
      sfx.coin(state.keysCollected);
      haptic(14);
      vfx.sparkles(k.pos.clone().setY(1.2), '#fde047', 12, 10);
      floatText.spawn(k.pos.clone().setY(2.2), '🔑 +15 DB!', { color: '#fde047' });
      mp?.sendEvent?.('key_picked', { keyId: k.id });
    }
  }

  // Update Decoy Props
  for (let i = decoys.length - 1; i >= 0; i--) {
    decoys[i].life -= dt;
    if (decoys[i].life <= 0) {
      scene.remove(decoys[i].mesh);
      decoys.splice(i, 1);
    }
  }

  // Exit Door Escape Check
  if (
    !state.caught && !state.escaped && worldData.exitDoor.unlocked &&
    Math.hypot(state.pos.x - worldData.exitDoor.pos.x, state.pos.z - worldData.exitDoor.pos.z) < 2.6
  ) {
    endRound(true, 'You Escaped Grandma!', 'Collected all 3 Golden Keys! +50 DashBitz & +40 XP!');
  }

  // AI Grandma Brain (Host runs simulation, clients interpolate)
  if (isRoomHost()) {
    const playersList = [
      {
        pos: state.pos,
        hidden: state.hidden,
        hidingSpotId: state.hidingSpot?.id || null,
        sprinting: sprintHeld && speed > 0,
        escaped: state.escaped,
        caught: state.caught,
      },
      ...(mp?.remotes ? [...mp.remotes.values()].map((r) => ({
        pos: r.targetPos || r.group?.position || new THREE.Vector3(),
        hidden: false,
        hidingSpotId: null,
        sprinting: (r.speed || 0) > 9.5,
      })) : []),
    ];
    const priorityPts = keyMeshes.filter((k) => !k.collected).map((k) => k.pos);
    const aiRes = grandmaAI.update(dt, playersList, priorityPts);
    if (aiRes.speech) showAiMessage(aiRes.speech, 2.2);
    if (aiRes.caughtPlayer && aiRes.caughtPlayer.pos === state.pos && !state.caught && !state.escaped) {
      endRound(false, 'Caught by Grandma!', 'She spotted you! Watch teammates POV or try another round.');
    }
    state.aiSyncCd -= dt;
    if (state.aiSyncCd <= 0) {
      state.aiSyncCd = 0.08;
      mp?.sendEvent?.('grandma_state', grandmaAI.getState());
    }
  } else if (state.lastNetAi) {
    grandmaAI.applyNetworkState(state.lastNetAi, dt);
  }

  // Status Pill & Proximity Heartbeat
  const gDist = grandmaAI.group.position.distanceTo(state.pos);
  if (elStatus) {
    elStatus.classList.remove('danger', 'hidden-state');
    if (state.hidden) {
      elStatus.textContent = `🫣 HIDDEN (${state.hidingSpot?.label || 'Spot'})`;
      elStatus.classList.add('hidden-state');
    } else if (grandmaAI.state === 'chase' && gDist < 16) {
      elStatus.textContent = '👀 GRANDMA SEES YOU!';
      elStatus.classList.add('danger');
    } else {
      elStatus.textContent = '🏃 EXPLORING';
    }
  }
  if (elVignette) {
    const dangerClose = !state.caught && !state.escaped && gDist < 14;
    elVignette.classList.toggle('active', dangerClose);
    if (dangerClose) {
      state.heartbeatCd -= dt;
      if (state.heartbeatCd <= 0) {
        state.heartbeatCd = Math.max(0.35, gDist / 18);
        sfx.land?.();
        haptic(14);
      }
    }
  }
  // Contextual proximity prompt when no Grandma speech / goal banner is showing
  if (elAiMsg && state.aiMsgTimer <= 0 && !state.caught && !state.escaped) {
    if (state.hidden && state.hidingSpot) {
      elAiMsg.textContent = `🫣 [E] Exit ${state.hidingSpot.label}`;
      elAiMsg.hidden = false;
    } else {
      const nearSpot = worldData.hidingSpots.find(
        (s) => Math.hypot(state.pos.x - s.pos.x, state.pos.z - s.pos.z) <= (s.radius || 2.2) + 0.9,
      );
      if (nearSpot) {
        elAiMsg.textContent = `🫣 [E] Hide in ${nearSpot.label}`;
        elAiMsg.hidden = false;
      } else {
        elAiMsg.hidden = true;
      }
    }
  }

  // Multiplayer Sync
  const animSt = speed > 0.5 ? 'walk' : 'idle';
  mp?.update?.(dt, state.pos, state.yaw + Math.PI, animSt, speed, state.keysCollected, totalCoins, {
    yaw: state.yaw,
    pitch: -state.pitch,
    pos: [camera.position.x, camera.position.y, camera.position.z],
    fov: camera.fov,
  });

  // Camera: True Player POV Spectating or Local 1st-Person / Hiding Peek
  if (spec?.group) {
    if (mp?.getSpectateMode?.() !== 'follow') {
      spec.group.visible = false;
      camera.position.set(spec.group.position.x, spec.group.position.y + 2.6, spec.group.position.z);
      const yaw = spec.hasCamPov ? spec.camYaw : (spec.group.rotation.y + Math.PI);
      const pitch = spec.hasCamPov ? -spec.camPitch : 0;
      camera.rotation.set(pitch, yaw, 0, 'YXZ');
      const targetFov = spec.camFov || 62;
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
  } else if (state.hidden && state.hidingSpot) {
    camera.position.copy(state.hidingSpot.peekPos);
    camera.rotation.set(state.pitch, state.yaw, 0, 'YXZ');
  } else {
    camera.position.set(state.pos.x, state.pos.y + 2.4, state.pos.z);
    camera.rotation.set(state.pitch, state.yaw, 0, 'YXZ');
  }
  camJuice.update(dt);

  renderer.render(scene, camera);
}

requestAnimationFrame(loop);

const secretHooks = {
  onReward: () => {
    totalCoins = getCoins(session.username);
    refreshCoinsUI();
  },
};
initSecrets(secretHooks);
let cookieBuf = '';
window.addEventListener('keydown', (e) => {
  if (e.key.length === 1 && /[a-z]/i.test(e.key)) {
    cookieBuf = (cookieBuf + e.key.toLowerCase()).slice(-10);
    if (cookieBuf.endsWith('cookies')) {
      cookieBuf = '';
      discoverSecret('grandma_cookies', secretHooks);
    }
  }
});
