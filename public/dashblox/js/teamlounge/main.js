// 3D Online Team Lounge with Persistent Team Chat & Retro Arcade BGM
import * as THREE from 'three';
import { createEngine } from '../core/engine.js';
import { createControls } from '../game/controls.js';
import { createAvatar } from '../game/avatar.js';
import { createMultiplayer } from '../core/multiplayer.js';
import { requireSession, getEquipped, getCoins, recordWorldPlayed } from '../auth.js';
import { fetchChatHistory, postChatMessage } from '../supabase.js';
import { toggleMute, isMuted, startRetroArcadeMusic, stopRetroArcadeMusic } from '../core/audio.js';
import { TEAMS, TEAM_ORDER, getUserTeam, getFridayEventState } from '../teams.js';

const user = requireSession();
if (user) {
  const equipped = getEquipped(user.username);
  const myTeamId = getUserTeam(user.username) || 'blue';
  const myTeam = TEAMS[myTeamId] || TEAMS.blue;
  const displayName = user.displayName || user.username;
  const teamChannel = `team_${myTeamId}`;

  const hudTeam = document.getElementById('hud-my-team');
  const hudFriday = document.getElementById('hud-friday-status');
  const hudOnline = document.getElementById('hud-online');
  const btnMute = document.getElementById('btn-mute');
  const chatTitle = document.getElementById('tl-chat-title');
  const chatLog = document.getElementById('tl-chat-log');
  const chatForm = document.getElementById('tl-chat-form');
  const chatInput = document.getElementById('tl-chat-input');

  if (hudTeam) {
    hudTeam.textContent = `${myTeam.icon} ${myTeam.name.toUpperCase()}`;
    hudTeam.style.color = myTeam.color;
  }
  if (chatTitle) {
    chatTitle.textContent = `${myTeam.icon} ${myTeam.short} Chat`;
    chatTitle.style.color = myTeam.color;
  }
  if (hudFriday) {
    const ev = getFridayEventState();
    hudFriday.textContent = ev.active ? `🚩 CTF LIVE! ${ev.label}` : `🔒 CTF: ${ev.label}`;
  }

  function syncMuteIcon() {
    if (btnMute) btnMute.textContent = isMuted() ? '🔇' : '🔊';
  }
  syncMuteIcon();
  btnMute?.addEventListener('click', () => {
    const muted = toggleMute();
    syncMuteIcon();
    if (!muted) startRetroArcadeMusic(185);
  });

  // Start retro arcade BGM on first interaction
  const unlockBgm = () => {
    if (!isMuted()) startRetroArcadeMusic(185);
    window.removeEventListener('pointerdown', unlockBgm);
    window.removeEventListener('keydown', unlockBgm);
  };
  window.addEventListener('pointerdown', unlockBgm, { passive: true });
  window.addEventListener('keydown', unlockBgm, { passive: true });

  // --- Persistent Team Chat ---
  function readCached() {
    try {
      const raw = localStorage.getItem(`bv_chat_cache_${teamChannel}`);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function saveCached(row) {
    try {
      const list = readCached();
      if (!list.some((m) => m.username === row.username && m.message === row.message && m.created_at === row.created_at)) {
        list.push(row);
        localStorage.setItem(`bv_chat_cache_${teamChannel}`, JSON.stringify(list.slice(-40)));
      }
    } catch {}
  }

  function renderChat(rows) {
    if (!chatLog) return;
    chatLog.innerHTML = '';
    if (!rows.length) {
      const div = document.createElement('div');
      div.style.color = '#94a3b8';
      div.textContent = `Welcome to ${myTeam.name} Lounge! Team chat is saved automatically.`;
      chatLog.appendChild(div);
      return;
    }
    rows.forEach((r) => {
      const div = document.createElement('div');
      const strong = document.createElement('strong');
      strong.style.color = r.avatar_color || myTeam.color;
      strong.textContent = `${r.display_name || r.username}: `;
      div.appendChild(strong);
      div.appendChild(document.createTextNode(r.message));
      chatLog.appendChild(div);
    });
    chatLog.scrollTop = chatLog.scrollHeight;
  }

  const cached = readCached();
  if (myTeamId === 'golden_owners') {
    if (chatTitle) chatTitle.textContent = '👑 Golden Owners (No Team Chat)';
    if (chatInput) {
      chatInput.disabled = true;
      chatInput.placeholder = 'Golden Owners have no team chat.';
    }
    if (chatLog) {
      chatLog.innerHTML = '<div style="color:#fde047;">👑 Golden Owners is an exclusive code-only spectator team with no team chat.</div>';
    }
  } else {
    renderChat(cached);
    fetchChatHistory(teamChannel, 25).then((remote) => {
      const merged = [...readCached()];
      remote.forEach((r) => {
        if (!merged.some((m) => m.username === r.username && m.message === r.message)) {
          merged.push(r);
        }
      });
      if (merged.length) {
        try { localStorage.setItem(`bv_chat_cache_${teamChannel}`, JSON.stringify(merged.slice(-40))); } catch {}
      }
      renderChat(merged);
    });
  }

  chatForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (myTeamId === 'golden_owners') return;
    const txt = (chatInput?.value || '').trim().slice(0, 160);
    if (!txt) return;
    chatInput.value = '';
    const row = {
      username: user.username,
      display_name: displayName,
      avatar_color: myTeam.color,
      message: txt,
      created_at: new Date().toISOString(),
    };
    saveCached(row);
    renderChat(readCached());
    postChatMessage(teamChannel, {
      username: user.username,
      displayName,
      avatarColor: myTeam.color,
      role: 'player',
    }, txt, 'chat').catch(() => {});
  });

  // --- 3D Lounge Scene ---
  const engine = createEngine({
    canvasId: 'game-canvas',
    fov: 60,
    near: 0.25,
    far: 450,
    exposure: 1.08,
    shadows: true,
  });

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#091126');
  scene.fog = new THREE.FogExp2('#091126', 0.006);

  scene.add(new THREE.HemisphereLight('#bae6fd', '#0f172a', 1.0));
  const sun = new THREE.DirectionalLight('#f8fafc', 1.35);
  sun.position.set(24, 48, 22);
  sun.castShadow = true;
  scene.add(sun);

  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(42, 42, 1.2, 48),
    new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.7, metalness: 0.2 })
  );
  floor.position.y = -0.6;
  floor.receiveShadow = true;
  scene.add(floor);

  const centerRing = new THREE.Mesh(
    new THREE.RingGeometry(6.5, 7.6, 36),
    new THREE.MeshBasicMaterial({ color: '#38bdf8', side: THREE.DoubleSide })
  );
  centerRing.rotation.x = -Math.PI / 2;
  centerRing.position.y = 0.04;
  scene.add(centerRing);

  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(2.1, 0),
    new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#eab308', emissiveIntensity: 0.55, metalness: 0.6, roughness: 0.2 })
  );
  crystal.position.set(0, 4.2, 0);
  scene.add(crystal);

  // 4 Team Lounge Zones in corners
  const corners = {
    red: [-20, -20],
    yellow: [20, -20],
    green: [-20, 20],
    blue: [20, 20],
  };
  for (const tid of TEAM_ORDER) {
    const t = TEAMS[tid];
    const [cx, cz] = corners[tid];

    const rug = new THREE.Mesh(
      new THREE.CylinderGeometry(8.5, 8.5, 0.12, 28),
      new THREE.MeshStandardMaterial({ color: t.color, emissive: t.color, emissiveIntensity: 0.22, roughness: 0.65 })
    );
    rug.position.set(cx, 0.06, cz);
    rug.receiveShadow = true;
    scene.add(rug);

    // Lounge bench
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(6.5, 1.1, 2.2),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 })
    );
    bench.position.set(cx, 0.55, cz + (cz < 0 ? -4 : 4));
    bench.castShadow = true;
    scene.add(bench);

    // Team Beacon Pillar
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 0.8, 7.5, 12),
      new THREE.MeshStandardMaterial({ color: t.color, emissive: t.color, emissiveIntensity: 0.45 })
    );
    pillar.position.set(cx, 3.75, cz);
    scene.add(pillar);

    const pl = new THREE.PointLight(t.color, 18, 28);
    pl.position.set(cx, 6.5, cz);
    scene.add(pl);
  }

  // --- Avatar & Controls ---
  const avatar = createAvatar(displayName, { ...user, equipped });
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.4, 24),
    new THREE.MeshBasicMaterial({ color: myTeam.color, side: THREE.DoubleSide })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.08;
  avatar.group.add(halo);
  scene.add(avatar.group);

  const [sx, sz] = corners[myTeamId] || [0, 8];
  const player = {
    pos: new THREE.Vector3(sx * 0.6, 0, sz * 0.6),
    vel: new THREE.Vector3(),
    yaw: 0,
    onGround: true,
  };

  const controls = createControls(engine.canvas, {
    showAction: false,
    showJump: true,
    showCameraReset: true,
  });
  controls.resetCamera(0, 0.3, 18);

  const mp = createMultiplayer({
    roomId: 'teamlounge',
    scene,
    session: user,
    equipped,
    enableSocialHud: false,
    onPlayersChange(list) {
      if (hudOnline) hudOnline.textContent = `${1 + list.length} ONLINE`;
    },
  });

  document.querySelectorAll('[data-emote]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.getAttribute('data-emote');
      avatar.setEmote(kind);
      mp.sendEmote(kind);
    });
  });

  recordWorldPlayed(user.username, 'teamlounge');

  const moveDir = new THREE.Vector3();
  const camTarget = new THREE.Vector3();
  let lastTime = performance.now();
  let elapsed = 0;

  function animateLoop(now) {
    requestAnimationFrame(animateLoop);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += dt;

    crystal.rotation.y = elapsed * 0.9;
    crystal.position.y = 4.2 + Math.sin(elapsed * 2) * 0.35;

    controls.moveVector(moveDir);
    const hasMove = moveDir.lengthSq() > 0.01;
    const speed = controls.sprintHeld() ? 19 : 13.5;
    if (hasMove) {
      player.vel.x += (moveDir.x * speed - player.vel.x) * (1 - Math.exp(-12 * dt));
      player.vel.z += (moveDir.z * speed - player.vel.z) * (1 - Math.exp(-12 * dt));
      const targetYaw = Math.atan2(moveDir.x, moveDir.z);
      let diff = targetYaw - player.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.yaw += diff * (1 - Math.exp(-12 * dt));
    } else {
      player.vel.x *= Math.exp(-10 * dt);
      player.vel.z *= Math.exp(-10 * dt);
    }
    player.vel.y -= 42 * dt;
    if (player.onGround && controls.jumpHeld()) {
      player.vel.y = 17;
      player.onGround = false;
    }
    player.pos.addScaledVector(player.vel, dt);
    if (player.pos.y <= 0) {
      player.pos.y = 0;
      player.vel.y = 0;
      player.onGround = true;
    }
    const r = Math.hypot(player.pos.x, player.pos.z);
    if (r > 39) {
      player.pos.x = (player.pos.x / r) * 39;
      player.pos.z = (player.pos.z / r) * 39;
    }

    const horiz = Math.hypot(player.vel.x, player.vel.z);
    const anim = !player.onGround ? (player.vel.y > 0 ? 'jump' : 'fall') : (horiz > 1.2 ? 'walk' : 'idle');
    avatar.group.position.copy(player.pos);
    avatar.group.rotation.y = player.yaw;
    avatar.animate(anim, horiz, dt);

    camTarget.set(player.pos.x, player.pos.y + 3.2, player.pos.z);
    controls.updateCamera(engine.camera, camTarget, dt);

    mp.update(dt, player.pos, player.yaw, anim, horiz, 0, getCoins(user.username), {
      yaw: controls.yaw,
      pitch: controls.pitch,
      fov: engine.camera.fov,
      pos: engine.camera.position,
    });

    engine.renderer.render(scene, engine.camera);
  }

  requestAnimationFrame(animateLoop);

  window.addEventListener('pagehide', () => {
    stopRetroArcadeMusic();
    controls.destroy();
    mp.destroy();
    engine.dispose();
  });
}
