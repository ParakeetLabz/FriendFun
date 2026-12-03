// 3D Online 4-Team Capture the Flag Arena (Red, Yellow, Green, Blue) — Fridays 6:00–10:00 PM Only, Pure PvP
import * as THREE from 'three';
import { createEngine } from '../core/engine.js';
import { createControls } from '../game/controls.js';
import { createAvatar } from '../game/avatar.js';
import { createMultiplayer } from '../core/multiplayer.js';
import {
  requireSession,
  getEquipped,
  getCoins,
  recordWorldPlayed,
  addCoins,
  awardXp,
  checkAutoBadges,
  updateChallengeProgress,
} from '../auth.js';
import { submitLeaderboardScore } from '../supabase.js';
import { sfx, hapticPattern, toggleMute, isMuted, startRetroArcadeMusic, stopRetroArcadeMusic } from '../core/audio.js';
import { TEAMS, TEAM_ORDER, getUserTeam, getFridayEventState, claimFridayOnlineBonus } from '../teams.js';

const ARENA_HALF = 56;
const MATCH_SECONDS = 180;
const BASE_POSITIONS = {
  red: new THREE.Vector3(-38, 0, -38),
  yellow: new THREE.Vector3(38, 0, -38),
  green: new THREE.Vector3(-38, 0, 38),
  blue: new THREE.Vector3(38, 0, 38),
};

const user = requireSession();
if (user) {
  const equipped = getEquipped(user.username);
  const myTeamId = getUserTeam(user.username) || 'red';
  const isSpectator = myTeamId === 'golden_owners';
  const myTeam = TEAMS[myTeamId] || TEAMS.red;
  const displayName = user.displayName || user.username;

  // DOM refs
  const scoresEl = document.getElementById('ctf-scores');
  const toastsEl = document.getElementById('ctf-toasts');
  const hudMyTeam = document.getElementById('hud-my-team');
  const hudScore = document.getElementById('hud-score');
  const hudDb = document.getElementById('hud-db');
  const hudCarrying = document.getElementById('hud-carrying');
  const hudEvent = document.getElementById('hud-event');
  const hudTimer = document.getElementById('hud-timer');
  const startOverlay = document.getElementById('start-overlay');
  const startTitle = document.getElementById('start-title');
  const startDesc = document.getElementById('start-desc');
  const overOverlay = document.getElementById('over-overlay');
  const overTitle = document.getElementById('over-title');
  const overDesc = document.getElementById('over-desc');
  const btnStart = document.getElementById('btn-start');
  const btnAgain = document.getElementById('btn-again');
  const btnMute = document.getElementById('btn-mute');

  function showToast(text, duration = 2600) {
    if (!toastsEl) return;
    const el = document.createElement('div');
    el.className = 'ctf-toast';
    el.textContent = String(text);
    toastsEl.appendChild(el);
    while (toastsEl.children.length > 3) {
      toastsEl.firstChild.remove();
    }
    setTimeout(() => el.remove(), duration);
  }

  function syncMuteIcon() {
    if (btnMute) btnMute.textContent = isMuted() ? '🔇' : '🔊';
  }
  syncMuteIcon();
  btnMute?.addEventListener('click', () => {
    const muted = toggleMute();
    syncMuteIcon();
    if (!muted && matchState === 'playing') {
      startRetroArcadeMusic();
    }
  });

  // --- 3D Engine & Scene ---
  const engine = createEngine({
    canvasId: 'game-canvas',
    fov: 62,
    near: 0.25,
    far: 520,
    exposure: 1.08,
    shadows: true,
  });

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#070d1f');
  scene.fog = new THREE.FogExp2('#070d1f', 0.0052);

  // Lighting
  const hemi = new THREE.HemisphereLight('#a5f3fc', '#0f172a', 0.95);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#f8fafc', 1.55);
  sun.position.set(34, 62, 28);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 180;
  sun.shadow.camera.left = -68;
  sun.shadow.camera.right = 68;
  sun.shadow.camera.top = 68;
  sun.shadow.camera.bottom = -68;
  scene.add(sun);

  // --- Arena Geometry & Tactical Cover ---
  const floorGeo = new THREE.PlaneGeometry(ARENA_HALF * 2 + 12, ARENA_HALF * 2 + 12);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshStandardMaterial({
    color: '#0e172e',
    roughness: 0.78,
    metalness: 0.18,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  const grid = new THREE.GridHelper(ARENA_HALF * 2, 28, '#38bdf8', '#1e293b');
  grid.position.y = 0.03;
  scene.add(grid);

  const wallMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    emissive: '#0ea5e9',
    emissiveIntensity: 0.14,
    roughness: 0.55,
    metalness: 0.45,
  });
  const wallConfigs = [
    [0, 3, -ARENA_HALF - 1.5, ARENA_HALF * 2 + 6, 6, 3],
    [0, 3, ARENA_HALF + 1.5, ARENA_HALF * 2 + 6, 6, 3],
    [-ARENA_HALF - 1.5, 3, 0, 3, 6, ARENA_HALF * 2 + 6],
    [ARENA_HALF + 1.5, 3, 0, 3, 6, ARENA_HALF * 2 + 6],
  ];
  for (const [x, y, z, w, h, d] of wallConfigs) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    wall.position.set(x, y, z);
    wall.receiveShadow = true;
    scene.add(wall);
  }

  // Center Boost Pad
  const centerRing = new THREE.Mesh(
    new THREE.RingGeometry(4.2, 5.4, 36),
    new THREE.MeshBasicMaterial({ color: '#fde047', side: THREE.DoubleSide })
  );
  centerRing.rotation.x = -Math.PI / 2;
  centerRing.position.y = 0.06;
  scene.add(centerRing);

  const centerBeacon = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.8, 0.55, 24),
    new THREE.MeshStandardMaterial({ color: '#eab308', emissive: '#facc15', emissiveIntensity: 0.6, metalness: 0.5, roughness: 0.3 })
  );
  centerBeacon.position.y = 0.28;
  centerBeacon.receiveShadow = true;
  scene.add(centerBeacon);

  // Tactical Cover Pillars
  const obstacles = [
    { x: 0, z: -18, w: 8, h: 4.5, d: 3.5, color: '#334155' },
    { x: 0, z: 18, w: 8, h: 4.5, d: 3.5, color: '#334155' },
    { x: -18, z: 0, w: 3.5, h: 4.5, d: 8, color: '#334155' },
    { x: 18, z: 0, w: 3.5, h: 4.5, d: 8, color: '#334155' },
    { x: -20, z: -20, w: 4.2, h: 5.5, d: 4.2, color: '#475569' },
    { x: 20, z: -20, w: 4.2, h: 5.5, d: 4.2, color: '#475569' },
    { x: -20, z: 20, w: 4.2, h: 5.5, d: 4.2, color: '#475569' },
    { x: 20, z: 20, w: 4.2, h: 5.5, d: 4.2, color: '#475569' },
  ];
  for (const ob of obstacles) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(ob.w, ob.h, ob.d),
      new THREE.MeshStandardMaterial({ color: ob.color, roughness: 0.5, metalness: 0.35 })
    );
    m.position.set(ob.x, ob.h / 2, ob.z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
  }

  // --- 4 Team Bases & 3D Flags ---
  const flags = {};
  for (const tid of TEAM_ORDER) {
    const t = TEAMS[tid];
    const base = BASE_POSITIONS[tid];

    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(4.4, 4.8, 0.35, 32),
      new THREE.MeshStandardMaterial({
        color: t.color,
        emissive: t.color,
        emissiveIntensity: 0.32,
        roughness: 0.4,
        metalness: 0.35,
      })
    );
    pad.position.set(base.x, 0.17, base.z);
    pad.receiveShadow = true;
    scene.add(pad);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.9, 5.5, 32),
      new THREE.MeshBasicMaterial({ color: t.color, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(base.x, 0.05, base.z);
    scene.add(ring);

    const pl = new THREE.PointLight(t.color, 22, 34);
    pl.position.set(base.x, 7.5, base.z);
    scene.add(pl);

    const flagGroup = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 6.2, 10),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.7, roughness: 0.25 })
    );
    pole.position.y = 3.1;
    pole.castShadow = true;
    flagGroup.add(pole);

    const finial = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 12, 12),
      new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#facc15', emissiveIntensity: 0.5 })
    );
    finial.position.y = 6.35;
    flagGroup.add(finial);

    const cloth = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 1.45, 0.14),
      new THREE.MeshStandardMaterial({
        color: t.color,
        emissive: t.color,
        emissiveIntensity: 0.42,
        roughness: 0.4,
      })
    );
    cloth.position.set(1.3, 5.2, 0);
    cloth.castShadow = true;
    flagGroup.add(cloth);

    flagGroup.position.set(base.x, 0, base.z);
    scene.add(flagGroup);

    flags[tid] = {
      teamId: tid,
      home: base.clone(),
      pos: base.clone(),
      carrierId: null, // 'local' | remoteId | null
      droppedTimer: 0,
      atHome: true,
      group: flagGroup,
      cloth,
    };
  }

  function createTeamHalo(color) {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.45, 24),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.08;
    return mesh;
  }

  // --- Local Player ---
  const avatar = createAvatar(displayName, { ...user, equipped });
  avatar.group.add(createTeamHalo(myTeam.color));
  if (isSpectator) avatar.group.visible = false;
  scene.add(avatar.group);

  const localBase = BASE_POSITIONS[myTeamId] || new THREE.Vector3(0, 12, 0);
  const player = {
    id: 'local',
    name: displayName,
    teamId: myTeamId,
    pos: isSpectator
      ? new THREE.Vector3(0, 12, 26)
      : localBase.clone().add(new THREE.Vector3(0, 0, myTeamId === 'red' || myTeamId === 'yellow' ? 5 : -5)),
    vel: new THREE.Vector3(),
    yaw: Math.atan2(-localBase.x, -localBase.z),
    onGround: true,
    carryingFlag: null,
    shootCd: 0,
    respawnTimer: 0,
    score: 0,
    earnedDb: 0,
  };

  // --- Controls ---
  const controls = createControls(engine.canvas, {
    showAction: true,
    actionIcon: '🎯',
    actionLabel: 'Blast',
    actionCode: 'KeyF',
    actionKey: 'f',
    actionHold: false,
    showJump: true,
    showCameraReset: true,
  });
  controls.resetCamera(player.yaw + Math.PI, 0.32, 18);

  // --- 3D Blaster Bolts ---
  const bolts = [];
  const boltGeo = new THREE.SphereGeometry(0.38, 10, 10);

  function spawnBolt(origin, dir, teamId, ownerId, broadcast = false) {
    const color = TEAMS[teamId]?.color || '#38bdf8';
    const mat = new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(boltGeo, mat);
    mesh.position.copy(origin);
    scene.add(mesh);
    bolts.push({
      mesh,
      mat,
      vel: dir.clone().normalize().multiplyScalar(58),
      teamId,
      ownerId,
      life: 1.35,
    });
    if (broadcast) {
      mp.sendEvent('ctf_shot', {
        pos: [origin.x, origin.y, origin.z],
        dir: [dir.x, dir.y, dir.z],
        teamId,
      });
    }
  }

  // --- Online Multiplayer (Pure PvP, No AI Bots) ---
  const mp = createMultiplayer({
    roomId: 'ctf',
    scene,
    session: user,
    equipped,
    enableSocialHud: true,
    onConnected(_id, effectiveRoom) {
      if (effectiveRoom.includes(':')) {
        showToast(`🌐 Joined private CTF room: ${effectiveRoom.split(':')[1]}`);
      }
    },
    onEvent(payload) {
      if (!payload || !payload.type) return;
      const d = payload.data || {};
      if (payload.type === 'ctf_shot' && Array.isArray(d.pos) && Array.isArray(d.dir)) {
        const orig = new THREE.Vector3(Number(d.pos[0]) || 0, Number(d.pos[1]) || 2, Number(d.pos[2]) || 0);
        const dir = new THREE.Vector3(Number(d.dir[0]) || 0, Number(d.dir[1]) || 0, Number(d.dir[2]) || 1);
        spawnBolt(orig, dir, String(d.teamId || 'red'), payload.from || 'remote', false);
      } else if (payload.type === 'ctf_flag' && d.flagId && flags[d.flagId]) {
        const f = flags[d.flagId];
        if (d.action === 'steal') {
          f.carrierId = payload.from || null;
          f.atHome = false;
          f.droppedTimer = 0;
          showToast(`⚡ ${d.by || 'Player'} stole ${TEAMS[d.flagId].short} Flag!`);
        } else if (d.action === 'drop' && Array.isArray(d.pos)) {
          f.carrierId = null;
          f.pos.set(Number(d.pos[0]) || 0, 0, Number(d.pos[2]) || 0);
          f.atHome = false;
          f.droppedTimer = 10;
        } else if (d.action === 'return') {
          returnFlagHome(d.flagId, d.by || '');
        }
        renderScoreboard();
      } else if (payload.type === 'ctf_capture' && d.teamId && teamScores[d.teamId] !== undefined) {
        teamScores[d.teamId] += Number(d.pts) || 200;
        if (d.stolenId) returnFlagHome(d.stolenId);
        showToast(`🚩 ${d.by || 'Player'} scored for ${TEAMS[d.teamId].name}!`);
        renderScoreboard();
      } else if (payload.type === 'ctf_hit' && d.target === user.username) {
        tagLocalPlayer();
      }
    },
  });

  // --- Match State & Friday 6:00–10:00 PM Gate ---
  const teamScores = { red: 0, yellow: 0, green: 0, blue: 0 };
  let matchState = 'ready'; // 'ready' | 'playing' | 'over'
  let timeLeft = MATCH_SECONDS;
  let elapsed = 0;

  function isFridayOpen() {
    return !!getFridayEventState().active;
  }

  function syncFridayGateUI() {
    const ev = getFridayEventState();
    if (ev.active) {
      if (isSpectator) {
        if (startTitle) {
          startTitle.textContent = '👑 GOLDEN OWNERS • WATCH MODE';
          startTitle.style.color = '#fbbf24';
        }
        if (startDesc) {
          startDesc.textContent = `Friday 6:00–10:00 PM Event is LIVE (${ev.label})! As a Golden Owner, you do not compete — enter Watch Mode to spectate all 4 teams in 3D.`;
        }
        if (btnStart) {
          btnStart.disabled = false;
          btnStart.textContent = '👁️ Watch 3D CTF Arena';
        }
        return;
      }
      if (startTitle) {
        startTitle.textContent = '4-TEAM CAPTURE THE FLAG 3D';
        startTitle.style.color = '#fde047';
      }
      if (startDesc) {
        startDesc.textContent = `Friday 6:00–10:00 PM Event is LIVE (${ev.label})! Pure PvP online multiplayer: steal rival flags, return them to your base pad to score 2x Points & +100 DB!`;
      }
      if (btnStart) {
        btnStart.disabled = false;
        btnStart.textContent = '▶ Enter 3D Arena';
      }
    } else {
      if (startTitle) {
        startTitle.textContent = '🔒 CTF OPENS FRIDAY 6:00–10:00 PM';
        startTitle.style.color = '#fda4af';
      }
      if (startDesc) {
        startDesc.textContent = `4-Team Capture the Flag is only open on Fridays from 6:00 PM to 10:00 PM! (${ev.label}). Hang out in the Team Lounge or run the Ninja Obstacle Course while you wait!`;
      }
      if (btnStart) {
        btnStart.disabled = true;
        btnStart.textContent = '🔒 Locked Until Friday 6:00 PM';
      }
    }
  }

  function renderScoreboard() {
    if (!scoresEl) return;
    scoresEl.innerHTML = TEAM_ORDER.map((tid) => {
      const t = TEAMS[tid];
      const f = flags[tid];
      const status = f.atHome ? '🏠' : '⚠️';
      const mine = tid === myTeamId ? ' (YOU)' : '';
      return `<div class="ctf-team-pill" style="color:${t.color};border-color:${t.color};">${t.short}${mine}: ${teamScores[tid]} ${status}</div>`;
    }).join('');
  }

  function updateHud() {
    const friday = isFridayOpen();
    if (hudMyTeam) {
      hudMyTeam.textContent = isSpectator ? '👑 GOLDEN OWNERS (WATCHING)' : `${myTeam.name.toUpperCase()}`;
      hudMyTeam.style.color = myTeam.color;
    }
    if (hudScore) hudScore.textContent = String(player.score);
    if (hudDb) hudDb.textContent = `+${player.earnedDb} DB`;
    if (hudCarrying) {
      if (player.carryingFlag) {
        const ft = TEAMS[player.carryingFlag];
        hudCarrying.textContent = `🚩 Carrying ${ft?.short || ''} Flag — Return Home!`;
        hudCarrying.hidden = false;
      } else {
        hudCarrying.hidden = true;
      }
    }
    if (hudEvent) hudEvent.textContent = friday ? 'FRIDAY 2X EVENT' : 'LOCKED (FRI 6–10PM)';
    if (hudTimer) {
      const s = Math.max(0, Math.ceil(timeLeft));
      const mm = String(Math.floor(s / 60)).padStart(2, '0');
      const ss = String(s % 60).padStart(2, '0');
      hudTimer.textContent = `${mm}:${ss}`;
    }
    renderScoreboard();
  }

  // --- Collision Helper ---
  function resolveObstacles(pos, radius = 1.15) {
    pos.x = Math.max(-ARENA_HALF + radius, Math.min(ARENA_HALF - radius, pos.x));
    pos.z = Math.max(-ARENA_HALF + radius, Math.min(ARENA_HALF - radius, pos.z));
    for (const ob of obstacles) {
      const hx = ob.w / 2 + radius;
      const hz = ob.d / 2 + radius;
      const dx = pos.x - ob.x;
      const dz = pos.z - ob.z;
      if (Math.abs(dx) < hx && Math.abs(dz) < hz && pos.y < ob.h) {
        const overlapX = hx - Math.abs(dx);
        const overlapZ = hz - Math.abs(dz);
        if (overlapX < overlapZ) {
          pos.x += dx >= 0 ? overlapX : -overlapX;
        } else {
          pos.z += dz >= 0 ? overlapZ : -overlapZ;
        }
      }
    }
  }

  // --- Firing Blaster ---
  function firePlayerBlaster() {
    if (isSpectator || matchState !== 'playing' || player.respawnTimer > 0 || player.shootCd > 0) return;
    player.shootCd = 0.28;
    const forward = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw)).normalize();
    const origin = player.pos.clone().add(new THREE.Vector3(0, 2.35, 0)).addScaledVector(forward, 1.4);
    spawnBolt(origin, forward, player.teamId, 'local', true);
    sfx.coin?.();
  }

  controls.onKey = (e) => {
    if (e.code === 'KeyF' || e.code === 'KeyJ') {
      firePlayerBlaster();
    }
  };

  let downPt = null;
  engine.canvas.addEventListener('pointerdown', (e) => {
    downPt = { x: e.clientX, y: e.clientY };
  });
  engine.canvas.addEventListener('pointerup', (e) => {
    if (!downPt || matchState !== 'playing') return;
    const moved = Math.hypot(e.clientX - downPt.x, e.clientY - downPt.y);
    downPt = null;
    if (moved < 8) {
      firePlayerBlaster();
    }
  });

  // --- Flag Pickup / Return / Capture ---
  function dropFlag(flagId) {
    const f = flags[flagId];
    if (!f) return;
    f.carrierId = null;
    f.pos.y = 0;
    f.droppedTimer = 10;
    mp.sendEvent('ctf_flag', { flagId, action: 'drop', pos: [f.pos.x, 0, f.pos.z] });
  }

  function returnFlagHome(flagId, byName = '') {
    const f = flags[flagId];
    if (!f) return;
    f.carrierId = null;
    f.pos.copy(f.home);
    f.atHome = true;
    f.droppedTimer = 0;
    if (byName) {
      showToast(`🛡️ ${byName} returned ${TEAMS[flagId].short} Flag!`);
    }
  }

  function handleLocalFlagTouch() {
    if (isSpectator || player.respawnTimer > 0) return;
    const radiusSq = 3.3 * 3.3;

    if (player.carryingFlag) {
      const homeDistSq = player.pos.distanceToSquared(BASE_POSITIONS[player.teamId]);
      if (homeDistSq <= 4.8 * 4.8) {
        const stolenId = player.carryingFlag;
        const pts = 200;
        teamScores[player.teamId] += pts;
        player.carryingFlag = null;
        returnFlagHome(stolenId);
        player.score += pts;
        const dbGain = 30;
        player.earnedDb += dbGain;
        addCoins(user.username, dbGain, { source: 'ctf_capture' });
        awardXp(user.username, 35);
        hapticPattern?.([35, 30, 55]);
        sfx.win?.();
        mp.sendEvent('ctf_capture', { teamId: player.teamId, stolenId, by: displayName, pts });
        showToast(`🚩 ${displayName} CAPTURED ${TEAMS[stolenId].short} Flag! (+${pts})`);
        updateHud();
        return;
      }
    }

    for (const tid of TEAM_ORDER) {
      const f = flags[tid];
      if (f.carrierId) continue;
      if (player.pos.distanceToSquared(f.pos) > radiusSq) continue;

      if (tid === player.teamId) {
        if (!f.atHome) {
          returnFlagHome(tid, displayName);
          mp.sendEvent('ctf_flag', { flagId: tid, action: 'return', by: displayName });
          player.score += 20;
          player.earnedDb += 4;
          addCoins(user.username, 4, { source: 'ctf_return' });
          updateHud();
        }
      } else if (!player.carryingFlag) {
        f.carrierId = 'local';
        f.atHome = false;
        f.droppedTimer = 0;
        player.carryingFlag = tid;
        mp.sendEvent('ctf_flag', { flagId: tid, action: 'steal', by: displayName });
        showToast(`⚡ ${displayName} stole ${TEAMS[tid].short} Flag!`);
        sfx.checkpoint?.();
        updateHud();
      }
    }
  }

  function tagLocalPlayer() {
    if (player.respawnTimer > 0) return;
    if (player.carryingFlag) {
      dropFlag(player.carryingFlag);
      player.carryingFlag = null;
    }
    player.respawnTimer = 2.6;
    const base = BASE_POSITIONS[player.teamId];
    player.pos.copy(base);
    player.vel.set(0, 0, 0);
    showToast('💥 Tagged! Respawning at base...');
    updateHud();
  }

  // --- Start & End Match ---
  function startMatch() {
    if (!isFridayOpen()) {
      syncFridayGateUI();
      showToast('🔒 Capture the Flag is only open Fridays 6:00–10:00 PM!');
      return;
    }
    for (const tid of TEAM_ORDER) {
      teamScores[tid] = 0;
      returnFlagHome(tid);
    }
    player.carryingFlag = null;
    player.score = 0;
    player.earnedDb = 0;
    player.respawnTimer = 0;
    player.pos.copy(localBase).add(new THREE.Vector3(0, 0, myTeamId === 'red' || myTeamId === 'yellow' ? 5 : -5));
    player.vel.set(0, 0, 0);

    const bonus = claimFridayOnlineBonus(user.username);
    if (bonus?.claimed) {
      player.earnedDb += bonus.amount;
      showToast(`🎉 Friday 6–10 PM Event: +${bonus.amount} DB Bonus!`, 3600);
    }

    startRetroArcadeMusic();
    timeLeft = MATCH_SECONDS;
    matchState = 'playing';
    startOverlay.hidden = true;
    overOverlay.hidden = true;
    updateHud();
  }

  function finishMatch() {
    matchState = 'over';
    stopRetroArcadeMusic();
    const sorted = [...TEAM_ORDER].sort((a, b) => teamScores[b] - teamScores[a]);
    const winner = sorted[0];
    const winTeam = TEAMS[winner];
    const bonusDb = winner === myTeamId ? 60 : 10;
    player.earnedDb += bonusDb;
    addCoins(user.username, bonusDb, { source: 'ctf_match' });
    awardXp(user.username, 40);
    recordWorldPlayed(user.username, 'ctf');
    updateChallengeProgress(user.username, 'ctf', 1);
    checkAutoBadges(user.username, { coins: getCoins(user.username) });
    if (player.score > 0) {
      submitLeaderboardScore('ctf', player.score, user.username, displayName).catch(() => {});
    }
    overTitle.textContent = `${winTeam.name.toUpperCase()} WINS!`;
    overTitle.style.color = winTeam.color;
    overDesc.textContent = `Final Score — ${sorted.map((t) => `${TEAMS[t].short}: ${teamScores[t]}`).join(' • ')}. You scored ${player.score} pts and earned +${player.earnedDb} DB!`;
    overOverlay.hidden = false;
    updateHud();
  }

  btnStart?.addEventListener('click', startMatch);
  btnAgain?.addEventListener('click', startMatch);

  // --- Main Animation Loop ---
  const moveDir = new THREE.Vector3();
  const camTarget = new THREE.Vector3();
  let lastTime = performance.now();
  let paused = document.hidden;
  let hudTick = 0;

  document.addEventListener('visibilitychange', () => {
    paused = document.hidden;
    if (paused) controls.clearInputs();
    else lastTime = performance.now();
  });

  function stepBolts(dt) {
    for (let i = bolts.length - 1; i >= 0; i--) {
      const bolt = bolts[i];
      bolt.life -= dt;
      bolt.mesh.position.addScaledVector(bolt.vel, dt);
      let hit = bolt.life <= 0 || Math.abs(bolt.mesh.position.x) > ARENA_HALF || Math.abs(bolt.mesh.position.z) > ARENA_HALF;

      if (!hit && player.teamId !== bolt.teamId && player.respawnTimer <= 0) {
        const dx = bolt.mesh.position.x - player.pos.x;
        const dz = bolt.mesh.position.z - player.pos.z;
        if (dx * dx + dz * dz < 1.8 * 1.8 && Math.abs(bolt.mesh.position.y - (player.pos.y + 2)) < 2.4) {
          hit = true;
          tagLocalPlayer();
        }
      }

      // Check hits against remote online players when local player fired the bolt
      if (!hit && bolt.ownerId === 'local' && mp.mp?.remotes) {
        for (const [, rem] of mp.mp.remotes) {
          if (!rem?.avatar?.group) continue;
          const rpos = rem.avatar.group.position;
          const dx = bolt.mesh.position.x - rpos.x;
          const dz = bolt.mesh.position.z - rpos.z;
          if (dx * dx + dz * dz < 1.9 * 1.9) {
            hit = true;
            player.score += 50;
            player.earnedDb += 5;
            addCoins(user.username, 5, { source: 'ctf_tag' });
            mp.sendEvent('ctf_hit', { target: rem.username || rem.displayName, by: displayName });
            showToast(`🎯 Tagged ${rem.displayName || 'Rival'}! (+50)`);
            updateHud();
            break;
          }
        }
      }

      if (hit) {
        scene.remove(bolt.mesh);
        bolt.mat.dispose();
        bolts.splice(i, 1);
      }
    }
  }

  function updateFlags(dt) {
    for (const tid of TEAM_ORDER) {
      const f = flags[tid];
      if (f.carrierId === 'local') {
        f.pos.set(player.pos.x, player.pos.y + 2.8, player.pos.z);
      } else if (f.carrierId && mp.mp?.remotes?.has(f.carrierId)) {
        const rem = mp.mp.remotes.get(f.carrierId);
        if (rem?.avatar?.group) {
          const rp = rem.avatar.group.position;
          f.pos.set(rp.x, rp.y + 2.8, rp.z);
        }
      } else if (!f.atHome && f.droppedTimer > 0) {
        f.droppedTimer -= dt;
        if (f.droppedTimer <= 0) returnFlagHome(tid);
      }
      f.group.position.copy(f.pos);
      f.cloth.rotation.y = Math.sin(elapsed * 5 + TEAM_ORDER.indexOf(tid)) * 0.22;
    }
  }

  function animateLoop(now) {
    requestAnimationFrame(animateLoop);
    if (paused) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += dt;

    if (matchState === 'playing') {
      timeLeft -= dt;
      hudTick += dt;
      if (hudTick >= 0.5) {
        hudTick = 0;
        updateHud();
        if (!isFridayOpen()) {
          finishMatch();
          return;
        }
      }
      if (timeLeft <= 0) {
        timeLeft = 0;
        finishMatch();
      }
    }

    if (matchState === 'playing') {
      if (player.shootCd > 0) player.shootCd -= dt;
      if (isSpectator) {
        avatar.group.visible = false;
        controls.moveVector(moveDir);
        const flySpeed = controls.sprintHeld() ? 28 : 18;
        player.pos.x = Math.max(-ARENA_HALF, Math.min(ARENA_HALF, player.pos.x + moveDir.x * flySpeed * dt));
        player.pos.z = Math.max(-ARENA_HALF, Math.min(ARENA_HALF, player.pos.z + moveDir.z * flySpeed * dt));
        if (controls.jumpHeld()) player.pos.y = Math.min(28, player.pos.y + 12 * dt);
      } else if (player.respawnTimer > 0) {
        player.respawnTimer -= dt;
        avatar.group.visible = false;
      } else {
        avatar.group.visible = true;
        controls.moveVector(moveDir);
        const hasMove = moveDir.lengthSq() > 0.01;
        const speed = controls.sprintHeld() ? 22.5 : 16.0;
        const accel = player.onGround ? 14 : 6;
        if (hasMove) {
          player.vel.x += (moveDir.x * speed - player.vel.x) * (1 - Math.exp(-accel * dt));
          player.vel.z += (moveDir.z * speed - player.vel.z) * (1 - Math.exp(-accel * dt));
          const targetYaw = Math.atan2(moveDir.x, moveDir.z);
          let diff = targetYaw - player.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          player.yaw += diff * (1 - Math.exp(-12 * dt));
        } else {
          player.vel.x *= Math.exp(-10 * dt);
          player.vel.z *= Math.exp(-10 * dt);
        }
        player.vel.y -= 44 * dt;
        if (player.onGround && controls.jumpHeld()) {
          player.vel.y = 18.5;
          player.onGround = false;
        }
        if (player.onGround && player.pos.x * player.pos.x + player.pos.z * player.pos.z < 4.5 * 4.5) {
          player.vel.y = 24;
          player.onGround = false;
        }
        player.pos.addScaledVector(player.vel, dt);
        if (player.pos.y <= 0) {
          player.pos.y = 0;
          player.vel.y = 0;
          player.onGround = true;
        }
        resolveObstacles(player.pos, 1.15);
        handleLocalFlagTouch();
      }
      stepBolts(dt);
      updateFlags(dt);
    }

    const horiz = Math.hypot(player.vel.x, player.vel.z);
    const anim = !player.onGround ? (player.vel.y > 0 ? 'jump' : 'fall') : (horiz > 1.2 ? 'walk' : 'idle');
    avatar.group.position.copy(player.pos);
    avatar.group.rotation.y = player.yaw;
    avatar.animate(anim, horiz, dt);

    camTarget.set(player.pos.x, player.pos.y + 3.4, player.pos.z);
    controls.updateCamera(engine.camera, camTarget, dt);

    mp.update(dt, player.pos, player.yaw, anim, horiz, 0, player.score, {
      yaw: controls.yaw,
      pitch: controls.pitch,
      fov: engine.camera.fov,
      pos: engine.camera.position,
    });

    engine.renderer.render(scene, engine.camera);
  }

  syncFridayGateUI();
  setInterval(() => {
    if (matchState === 'ready') syncFridayGateUI();
  }, 15000);
  updateHud();
  requestAnimationFrame(animateLoop);

  window.addEventListener('pagehide', () => {
    stopRetroArcadeMusic();
    controls.destroy();
    mp.destroy();
    engine.dispose();
  });
}
