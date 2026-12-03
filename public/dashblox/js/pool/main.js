// Sunset Pool Lounge — Main Game Loop, Swimming Physics, Floats, Slide, Diving Board, Beach Balls & Online Multiplayer.
import * as THREE from 'three';
import { createEngine } from '../core/engine.js';
import { createControls } from '../game/controls.js';
import { createAvatar } from '../game/avatar.js';
import { createMultiplayer } from '../core/multiplayer.js';
import {
  requireSession,
  getEquipped,
  recordWorldPlayed,
  addCoins,
  getCoins,
  getRole,
  awardXp,
  checkAutoBadges,
} from '../auth.js';
import { createPoolWorld, POOL_BOUNDS, WORLD_BOUNDS } from './world.js';
import { poolSfx, toggleMusic, stopMusic, isMusicPlaying, unlockAudio } from './audio.js';

const session = requireSession();
if (session) {
  initPoolLounge(session);
}

function initPoolLounge(user) {
  recordWorldPlayed(user.username, 'pool', 'Sunset Pool Lounge', 'pool.html');
  const equipped = getEquipped(user.username);

  // --- DOM References ---
  const onlineCountEl = document.getElementById('pool-online-count');
  const coinsValEl = document.getElementById('pool-coins-val');
  const actionBtn = document.getElementById('pool-action-btn');
  const lofiBtn = document.getElementById('btn-lofi');
  const inviteBtn = document.getElementById('btn-invite');
  const toastsEl = document.getElementById('pool-toasts');
  const chatForm = document.getElementById('pool-chat-form');
  const chatInput = document.getElementById('pool-chat-input');
  const chatFeed = document.getElementById('pool-chat-feed');
  const chatToggleBtn = document.getElementById('pool-chat-toggle');

  function appendPoolChat(author, text, isSys = false, rawUsername = null) {
    if (!chatFeed) return;
    const row = document.createElement('div');
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (isSys) {
      row.style.color = '#94a3b8';
      row.textContent = `[${timeStr}] ${text}`;
    } else {
      const role = getRole(rawUsername || author);
      const badge = role === 'owner' ? '👑 ' : (role === 'admin' ? '🛡️ ' : '');
      const tSpan = document.createElement('span');
      tSpan.textContent = `[${timeStr}] `;
      tSpan.style.opacity = '0.55';
      const strong = document.createElement('strong');
      strong.textContent = `${badge}${author}: `;
      strong.style.color = role === 'owner' ? '#facc15' : (role === 'admin' ? '#38bdf8' : '#f8fafc');
      const msgSpan = document.createElement('span');
      msgSpan.textContent = text;
      row.append(tSpan, strong, msgSpan);
    }
    chatFeed.appendChild(row);
    while (chatFeed.children.length > 40) chatFeed.firstChild.remove();
    chatFeed.scrollTop = chatFeed.scrollHeight;
  }

  appendPoolChat('', '🌴 Welcome to Sunset Pool Lounge! Press / or Enter to chat.', true);

  chatToggleBtn?.addEventListener('click', () => {
    if (!chatFeed) return;
    chatFeed.hidden = !chatFeed.hidden;
    chatToggleBtn.textContent = chatFeed.hidden ? '💬 Show' : '💬 Hide';
  });
  const vibeBtns = Array.from(document.querySelectorAll('.vibe-btn'));
  const emoteBtns = Array.from(document.querySelectorAll('.emote-btn'));

  function refreshCoinsDisplay() {
    if (coinsValEl) {
      coinsValEl.textContent = getCoins(user.username).toLocaleString();
    }
  }
  refreshCoinsDisplay();

  function showToast(text, kind = '') {
    if (!toastsEl) return;
    const el = document.createElement('div');
    el.className = 'pool-toast' + (kind ? ` ${kind}` : '');
    el.textContent = String(text);
    toastsEl.appendChild(el);
    setTimeout(() => el.remove(), 2900);
  }

  // --- Engine, Scene & World ---
  const engine = createEngine({
    canvasId: 'game-canvas',
    fov: 60,
    near: 0.25,
    far: 550,
    exposure: 1.05,
    shadows: true,
  });

  const scene = new THREE.Scene();
  const world = createPoolWorld(scene, engine.renderer);

  // --- Local Avatar ---
  const displayName = user.displayName || user.username;
  const avatar = createAvatar(displayName, { ...user, equipped });
  scene.add(avatar.group);

  // Spawn on the sunny South patio facing the pool
  const player = {
    pos: new THREE.Vector3(0, 0, 22),
    vel: new THREE.Vector3(),
    yaw: Math.PI, // Facing North (-Z) toward the pool
    onGround: true,
    inWater: false,
    wasInWater: false,
    mode: 'free', // 'free' | 'float' | 'lounger' | 'slide'
    activeFloat: null,
    activeLounger: null,
    slideT: 0,
    swimStrokeCd: 0,
    divingBounceCd: 0,
    divingAirborne: false,
    emotePose: null,
    emotePoseTimer: 0,
  };

  // --- Controls ---
  const controls = createControls(engine.canvas, {
    showAction: true,
    actionIcon: '✨',
    actionLabel: 'Act',
    actionCode: 'KeyE',
    actionKey: 'e',
    actionHold: false,
    showJump: true,
    showCameraReset: true,
  });
  controls.resetCamera(0, 0.28, 19);

  // Unlock Web Audio on first user gesture
  const unlockOnce = () => {
    unlockAudio();
    window.removeEventListener('pointerdown', unlockOnce);
    window.removeEventListener('keydown', unlockOnce);
  };
  window.addEventListener('pointerdown', unlockOnce, { passive: true });
  window.addEventListener('keydown', unlockOnce, { passive: true });

  // --- Splash Particle & Expanding Water Ripple System (pooled) ---
  const splashGroup = new THREE.Group();
  scene.add(splashGroup);

  const dropGeo = new THREE.SphereGeometry(0.24, 6, 6);
  const dropMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.85 });
  const drops = [];
  for (let i = 0; i < 64; i++) {
    const m = new THREE.Mesh(dropGeo, dropMat);
    m.visible = false;
    splashGroup.add(m);
    drops.push({ mesh: m, vel: new THREE.Vector3(), life: 0, maxLife: 0.6 });
  }
  let dropCursor = 0;

  const ringGeo = new THREE.RingGeometry(0.6, 0.92, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const ripples = [];
  for (let i = 0; i < 16; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(ringGeo, mat);
    m.visible = false;
    splashGroup.add(m);
    ripples.push({ mesh: m, mat, life: 0, maxLife: 0.9, maxScale: 4.5 });
  }
  let rippleCursor = 0;

  function spawnSplash(x, y, z, big = false, silent = false) {
    const count = big ? 22 : 9;
    for (let i = 0; i < count; i++) {
      const d = drops[dropCursor % drops.length];
      dropCursor++;
      const a = Math.random() * Math.PI * 2;
      const spd = (big ? 4.5 : 2.0) + Math.random() * (big ? 8.5 : 3.5);
      d.mesh.position.set(x + Math.cos(a) * 0.4, y + 0.3, z + Math.sin(a) * 0.4);
      d.vel.set(Math.cos(a) * spd, (big ? 10 : 5) + Math.random() * (big ? 9 : 4), Math.sin(a) * spd);
      d.maxLife = (big ? 0.65 : 0.42) + Math.random() * 0.25;
      d.life = d.maxLife;
      d.mesh.scale.setScalar(big ? 1.25 : 0.8);
      d.mesh.visible = true;
    }

    const r = ripples[rippleCursor % ripples.length];
    rippleCursor++;
    r.mesh.position.set(x, y + 0.08, z);
    r.mesh.scale.setScalar(0.5);
    r.maxScale = big ? 7.5 : 3.6;
    r.maxLife = big ? 1.1 : 0.75;
    r.life = r.maxLife;
    r.mat.opacity = 0.75;
    r.mesh.visible = true;

    if (!silent) poolSfx.splash(big);
  }

  function updateSplashes(dt) {
    for (const d of drops) {
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.mesh.visible = false;
        continue;
      }
      d.vel.y -= 28 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      const frac = d.life / d.maxLife;
      d.mesh.scale.setScalar(Math.max(0.15, frac * 1.1));
    }

    for (const r of ripples) {
      if (r.life <= 0) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.mesh.visible = false;
        continue;
      }
      const p = 1 - r.life / r.maxLife;
      const s = 0.5 + p * r.maxScale;
      r.mesh.scale.set(s, 1, s);
      r.mat.opacity = (1 - p) * 0.65;
    }
  }

  // --- Cozy Hangout Rewards (cooldown-gated) ---
  const rewardCooldowns = new Map();
  function grantChillReward(key, coins, xp, label, cooldownMs = 10000) {
    const now = performance.now();
    const prev = rewardCooldowns.get(key) || 0;
    if (now - prev < cooldownMs) return;
    rewardCooldowns.set(key, now);

    addCoins(user.username, coins, { source: 'pool' });
    awardXp(user.username, xp);
    checkAutoBadges(user.username, { coins: getCoins(user.username) });
    refreshCoinsDisplay();
    showToast(`+${coins} DB • +${xp} XP — ${label}`, 'reward');
  }

  // --- Online Multiplayer ---
  const mp = createMultiplayer({
    roomId: 'pool-lounge',
    scene,
    session: user,
    equipped,
    enableSocialHud: false,
    onConnected(_id, effectiveRoom) {
      if (effectiveRoom.includes(':')) {
        showToast(`🌐 Joined private pool room: ${effectiveRoom.split(':')[1]}`);
      }
    },
    onPlayersChange(list) {
      if (onlineCountEl) {
        onlineCountEl.textContent = String(1 + list.length);
      }
    },
    onChat(payload) {
      const sender = String(payload?.username || 'Player').slice(0, 24);
      const txt = String(payload?.text || '').trim().slice(0, 140);
      if (txt) {
        appendPoolChat(sender, txt, false, payload?.rawUsername || sender);
        showToast(`💬 ${sender}: ${txt}`);
      }
    },
    onEvent(payload) {
      if (!payload || !payload.type) return;
      const data = payload.data || {};
      if (payload.type === 'splash' && Array.isArray(data.pos) && data.pos.length === 3) {
        spawnSplash(Number(data.pos[0]) || 0, Number(data.pos[1]) || POOL_BOUNDS.waterY, Number(data.pos[2]) || 0, !!data.big, false);
      } else if (payload.type === 'ball_hit') {
        const ball = world.balls[Number(data.id)];
        if (ball && Array.isArray(data.pos) && Array.isArray(data.vel)) {
          ball.pos.set(Number(data.pos[0]) || 0, Number(data.pos[1]) || 0, Number(data.pos[2]) || 0);
          ball.vel.set(Number(data.vel[0]) || 0, Number(data.vel[1]) || 0, Number(data.vel[2]) || 0);
          poolSfx.beachBall();
        }
      }
    },
  });

  // --- Emote Handling ---
  function triggerEmote(kind) {
    unlockAudio();
    poolSfx.emoteChime(kind);
    if (kind === 'wave') {
      avatar.setEmote('wave');
      avatar.showBubble('👋 Hey everyone!');
      mp.sendEmote('wave');
    } else if (kind === 'dance') {
      avatar.setEmote('dance');
      avatar.showBubble('💃 Poolside vibes!');
      mp.sendEmote('dance');
    } else if (kind === 'splash') {
      avatar.setEmote('cheer');
      avatar.showBubble('💦 Splash!');
      mp.sendEmote('cheer');
      const sy = Math.max(POOL_BOUNDS.waterY, player.pos.y);
      spawnSplash(player.pos.x, sy, player.pos.z, true);
      mp.sendEvent('splash', { pos: [player.pos.x, sy, player.pos.z], big: true });
    } else if (kind === 'chill') {
      avatar.setEmote('sit');
      avatar.showBubble('😎 Pure chill mode');
      mp.sendEmote('sit');
    } else if (kind === 'drink') {
      avatar.setEmote('drink');
      avatar.showBubble('🍹 Cheers!');
      poolSfx.drinkSip();
      mp.sendEmote('drink');
    }
  }

  // --- Contextual Interaction System ---
  let currentPrompt = null;

  function findNearestInteraction() {
    if (player.mode === 'slide') return null;
    if (player.mode === 'float') {
      return { type: 'exit', label: '🏊 [E] Hop Off Float' };
    }
    if (player.mode === 'lounger') {
      return { type: 'exit', label: '🚶 [E] Stand Up' };
    }

    let best = null;
    let bestDist = Infinity;

    // Check pool floats
    for (const fl of world.floats) {
      const dist = Math.hypot(player.pos.x - fl.pos.x, player.pos.z - fl.pos.z);
      if (dist < 5.2 && dist < bestDist) {
        bestDist = dist;
        best = { type: 'float', target: fl, label: `🦩 [E] Hop on ${fl.name}` };
      }
    }

    // Check resort interactables (loungers, cabana, tiki bar, slide, diving board)
    for (const item of world.interactables) {
      const dist = player.pos.distanceTo(item.pos);
      if (dist < item.radius && dist < bestDist) {
        bestDist = dist;
        best = { type: item.type, target: item, label: `[E] ${item.label}` };
      }
    }
    return best;
  }

  function exitSpecialMode(jumpBoost = false) {
    if (player.mode === 'float') {
      player.activeFloat = null;
      player.mode = 'free';
      if (jumpBoost) player.vel.y = 14;
      avatar.setEmote(null);
      poolSfx.splash(false);
    } else if (player.mode === 'lounger') {
      player.activeLounger = null;
      player.mode = 'free';
      player.pos.y = Math.max(0, player.pos.y);
      if (jumpBoost) player.vel.y = 12;
      avatar.setEmote(null);
    }
  }

  function performInteraction() {
    unlockAudio();
    const prompt = findNearestInteraction();
    if (!prompt) return;

    if (prompt.type === 'exit') {
      exitSpecialMode(false);
      return;
    }

    if (prompt.type === 'float') {
      player.mode = 'float';
      player.activeFloat = prompt.target;
      player.vel.set(0, 0, 0);
      avatar.setEmote('sit');
      poolSfx.floatHop();
      grantChillReward('float_ride', 10, 8, 'Pool Float Chiller!', 25000);
      return;
    }

    if (prompt.type === 'lounger') {
      player.mode = 'lounger';
      player.activeLounger = prompt.target;
      player.pos.copy(prompt.target.sitPos);
      player.yaw = prompt.target.rotY;
      player.vel.set(0, 0, 0);
      avatar.setEmote('sit');
      poolSfx.emoteChime('chill');
      grantChillReward('lounger_chill', 10, 8, 'Sun Lounger Relax!', 30000);
      return;
    }

    if (prompt.type === 'tiki') {
      triggerEmote('drink');
      grantChillReward('tiki_drink', 10, 10, 'Tiki Smoothie Refresh!', 25000);
      return;
    }

    if (prompt.type === 'slide') {
      player.mode = 'slide';
      player.slideT = 0;
      player.vel.set(0, 0, 0);
      avatar.setEmote('sit');
      poolSfx.slideWhoosh();
      return;
    }

    if (prompt.type === 'dive') {
      launchCannonball();
    }
  }

  function launchCannonball() {
    player.divingBounceCd = 0.9;
    player.divingAirborne = true;
    player.vel.set(0, 24.5, 13.5);
    player.onGround = false;
    world.triggerBoardBounce();
    poolSfx.divingBoard();
    avatar.showBubble('💦 CANNONBALL!!');
  }

  // --- Wire UI Controls ---
  vibeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      unlockAudio();
      const v = btn.dataset.vibe || 'sunset';
      world.setVibe(v);
      vibeBtns.forEach((b) => b.classList.toggle('active', b === btn));
      const names = { day: '☀️ Sunny Day Vibes', sunset: '🌅 Golden Sunset Vibes', night: '🌙 Starry Night Pool Glow' };
      showToast(names[v] || 'Vibe updated');
    });
  });

  if (lofiBtn) {
    lofiBtn.addEventListener('click', () => {
      unlockAudio();
      const on = toggleMusic();
      lofiBtn.classList.toggle('on', on);
      lofiBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      showToast(on ? '🎵 Lo-Fi Chill Synth ON' : '🎵 Lo-Fi Chill Synth OFF');
    });
  }

  if (inviteBtn) {
    inviteBtn.addEventListener('click', () => {
      const url = new URL(location.href);
      if (!url.searchParams.get('room')) {
        const code = 'pool-' + Math.random().toString(36).slice(2, 6);
        url.searchParams.set('room', code);
        history.replaceState(null, '', url.toString());
      }
      navigator.clipboard?.writeText(url.toString())
        .then(() => showToast('🔗 Pool invite link copied!'))
        .catch(() => showToast(`🔗 Share URL: ${url.toString()}`));
    });
  }

  if (actionBtn) {
    actionBtn.addEventListener('click', () => performInteraction());
  }

  emoteBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.dataset.emote;
      if (kind) triggerEmote(kind);
    });
  });

  if (chatForm && chatInput) {
    chatInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') chatInput.blur();
    });
    chatInput.addEventListener('keyup', (e) => e.stopPropagation());
    chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = chatInput.value.trim().slice(0, 140);
      chatInput.value = '';
      chatInput.blur();
      if (!text) return;
      unlockAudio();
      const lower = text.toLowerCase();
      if (lower === '/help') {
        appendPoolChat('', '💬 Commands: /help, /clear, /cheers, /shrug', true);
        return;
      }
      if (lower === '/clear') {
        if (chatFeed) chatFeed.innerHTML = '';
        appendPoolChat('', '🧹 Chat cleared.', true);
        return;
      }
      if (lower === '/cheers') {
        triggerEmote('drink');
        appendPoolChat(displayName, '🍹 Cheers everyone!', false, user.username);
        mp.sendChat('🍹 Cheers everyone!');
        return;
      }
      const out = lower === '/shrug' ? '¯\\_(ツ)_/¯' : text;
      avatar.showBubble(out);
      appendPoolChat(displayName, out, false, user.username);
      mp.sendChat(out);
      poolSfx.emoteChime('wave');
    });
  }

  document.querySelectorAll('[data-emoji]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const emo = btn.dataset.emoji || '';
      if (!emo) return;
      unlockAudio();
      if (chatInput && chatInput.value.trim()) {
        chatInput.value += emo;
        chatInput.focus();
      } else {
        avatar.showBubble(emo);
        appendPoolChat(displayName, emo, false, user.username);
        mp.sendChat(emo);
        poolSfx.emoteChime('wave');
      }
    });
  });

  // Keyboard shortcuts
  controls.onKey = (e) => {
    if (e.repeat) return false;
    if (e.code === 'KeyE') {
      performInteraction();
      return true;
    }
    if (e.code === 'Digit1') { triggerEmote('wave'); return true; }
    if (e.code === 'Digit2') { triggerEmote('dance'); return true; }
    if (e.code === 'Digit3') { triggerEmote('splash'); return true; }
    if (e.code === 'Digit4') { triggerEmote('chill'); return true; }
    if (e.code === 'Digit5') { triggerEmote('drink'); return true; }
    if ((e.code === 'Enter' || e.key === '/') && chatInput && document.activeElement !== chatInput) {
      e.preventDefault();
      chatInput.focus();
      return true;
    }
    return false;
  };

  // --- Beach Ball Physics ---
  function updateBeachBalls(dt) {
    for (const b of world.balls) {
      const waterY = world.getWaterLevelAt(b.pos.x, b.pos.z);
      const floorY = world.getFloorY(b.pos.x, b.pos.z, b.pos.y);

      if (waterY > -100 && b.pos.y - b.radius < waterY) {
        // Buoyant bobbing on water
        const depth = waterY - (b.pos.y - b.radius);
        b.vel.y += Math.min(28, depth * 32) * dt;
        b.vel.multiplyScalar(Math.exp(-1.6 * dt));
      } else {
        // Light airy gravity for beach ball
        b.vel.y -= 17.5 * dt;
        b.vel.x *= Math.exp(-0.45 * dt);
        b.vel.z *= Math.exp(-0.45 * dt);
      }

      b.pos.addScaledVector(b.vel, dt);

      // Floor bounce
      if (b.pos.y - b.radius < floorY) {
        b.pos.y = floorY + b.radius;
        if (b.vel.y < -2.2) {
          b.vel.y = -b.vel.y * 0.72;
          poolSfx.beachBall();
        } else {
          b.vel.y = 0;
        }
      }

      // World boundary bounce
      if (b.pos.x < WORLD_BOUNDS.minX + 2 || b.pos.x > WORLD_BOUNDS.maxX - 2) {
        b.pos.x = Math.max(WORLD_BOUNDS.minX + 2, Math.min(WORLD_BOUNDS.maxX - 2, b.pos.x));
        b.vel.x *= -0.75;
      }
      if (b.pos.z < WORLD_BOUNDS.minZ + 2 || b.pos.z > WORLD_BOUNDS.maxZ - 2) {
        b.pos.z = Math.max(WORLD_BOUNDS.minZ + 2, Math.min(WORLD_BOUNDS.maxZ - 2, b.pos.z));
        b.vel.z *= -0.75;
      }

      // Player bump / volley collision
      const dx = b.pos.x - player.pos.x;
      const dy = b.pos.y - (player.pos.y + 2.4);
      const dz = b.pos.z - player.pos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < b.radius + 1.85 && dist > 0.01) {
        const nx = dx / dist;
        const nz = dz / dist;
        const speedBoost = Math.max(10, Math.hypot(player.vel.x, player.vel.z) * 1.45);
        b.vel.x = nx * speedBoost;
        b.vel.z = nz * speedBoost;
        b.vel.y = Math.max(9.5, b.vel.y + 7.5);
        b.pos.x += nx * 0.4;
        b.pos.z += nz * 0.4;
        poolSfx.beachBall();
        mp.sendEvent('ball_hit', {
          id: b.id,
          pos: [Number(b.pos.x.toFixed(2)), Number(b.pos.y.toFixed(2)), Number(b.pos.z.toFixed(2))],
          vel: [Number(b.vel.x.toFixed(2)), Number(b.vel.y.toFixed(2)), Number(b.vel.z.toFixed(2))],
        });
        grantChillReward('ball_volley', 5, 5, 'Beach Ball Volley!', 6000);
      }

      // Spin ball visually based on velocity
      b.mesh.position.copy(b.pos);
      b.mesh.rotation.x += b.vel.z * dt * 0.45;
      b.mesh.rotation.z -= b.vel.x * dt * 0.45;
    }
  }

  // --- Main Loop & Visibility Handling ---
  const moveDir = new THREE.Vector3();
  const camTarget = new THREE.Vector3();
  let lastTime = performance.now();
  let elapsed = 0;
  let hangoutTimer = 0;
  let paused = document.hidden;
  let rafId = null;

  document.addEventListener('visibilitychange', () => {
    paused = document.hidden;
    if (paused) {
      controls.clearInputs();
    } else {
      lastTime = performance.now();
    }
  });

  function stepPlayer(dt) {
    controls.moveVector(moveDir);
    const hasMove = moveDir.lengthSq() > 0.01;
    const jumpHeld = controls.jumpHeld();

    if (player.divingBounceCd > 0) player.divingBounceCd -= dt;
    if (player.swimStrokeCd > 0) player.swimStrokeCd -= dt;

    // 1. Water Slide Glide Mode
    if (player.mode === 'slide') {
      player.slideT += dt * 0.42;
      if (player.slideT >= 1) {
        player.mode = 'free';
        player.vel.set(-14, 5.5, 0.5);
        player.divingAirborne = true;
        avatar.setEmote(null);
        spawnSplash(player.pos.x, POOL_BOUNDS.waterY, player.pos.z, true);
        mp.sendEvent('splash', { pos: [player.pos.x, POOL_BOUNDS.waterY, player.pos.z], big: true });
        grantChillReward('water_slide', 20, 15, 'Tropical Water Slide!', 12000);
      } else {
        const pt = world.slideCurve.getPoint(player.slideT);
        const tan = world.slideCurve.getTangent(player.slideT);
        player.pos.set(pt.x, pt.y - 0.5, pt.z);
        player.yaw = Math.atan2(tan.x, tan.z);
      }
      return { anim: 'idle', speed: 0 };
    }

    // 2. Lounger / Cabana Mode
    if (player.mode === 'lounger') {
      if (hasMove || jumpHeld) {
        exitSpecialMode(jumpHeld);
      } else {
        return { anim: 'idle', speed: 0 };
      }
    }

    // 3. Riding Pool Float Mode
    if (player.mode === 'float' && player.activeFloat) {
      if (jumpHeld) {
        exitSpecialMode(true);
      } else {
        const fl = player.activeFloat;
        const paddleSpeed = 10.5;
        if (hasMove) {
          fl.vel.x += (moveDir.x * paddleSpeed - fl.vel.x) * (1 - Math.exp(-5 * dt));
          fl.vel.z += (moveDir.z * paddleSpeed - fl.vel.z) * (1 - Math.exp(-5 * dt));
          const targetYaw = Math.atan2(moveDir.x, moveDir.z);
          let diff = targetYaw - fl.rotY;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          fl.rotY += diff * (1 - Math.exp(-6 * dt));
        } else {
          fl.vel.multiplyScalar(Math.exp(-2.8 * dt));
        }
        fl.pos.x = Math.max(POOL_BOUNDS.minX + 2.6, Math.min(POOL_BOUNDS.maxX - 2.6, fl.pos.x + fl.vel.x * dt));
        fl.pos.z = Math.max(POOL_BOUNDS.minZ + 2.6, Math.min(POOL_BOUNDS.maxZ - 2.6, fl.pos.z + fl.vel.z * dt));

        player.pos.set(fl.pos.x, fl.mesh.position.y + fl.seatOffsetY, fl.pos.z);
        player.yaw = fl.rotY;
        player.vel.copy(fl.vel);
        return { anim: 'idle', speed: 0 };
      }
    }

    // 4. Free Walking & Swimming Physics
    const waterY = world.getWaterLevelAt(player.pos.x, player.pos.z);
    const floorY = world.getFloorY(player.pos.x, player.pos.z, player.pos.y);

    // Check if submerged enough to swim (torso/chest at water surface)
    const swimSurfaceY = waterY - 2.55;
    player.wasInWater = player.inWater;
    player.inWater = waterY > -100 && player.pos.y <= waterY - 1.35 && floorY < waterY - 1.4;

    // Entry splash!
    if (player.inWater && !player.wasInWater) {
      const isCannonball = player.divingAirborne || player.vel.y < -15;
      spawnSplash(player.pos.x, waterY, player.pos.z, isCannonball);
      mp.sendEvent('splash', { pos: [player.pos.x, waterY, player.pos.z], big: isCannonball });
      if (isCannonball) {
        grantChillReward('cannonball', 15, 12, 'Mega Cannonball!', 10000);
      }
      player.divingAirborne = false;
    }

    const moveSpeed = player.inWater ? 13.0 : (controls.sprintHeld() ? 22.0 : 16.5);
    const accel = player.inWater ? 6.5 : (player.onGround ? 14.0 : 6.0);

    if (hasMove) {
      player.vel.x += (moveDir.x * moveSpeed - player.vel.x) * (1 - Math.exp(-accel * dt));
      player.vel.z += (moveDir.z * moveSpeed - player.vel.z) * (1 - Math.exp(-accel * dt));
      const targetYaw = Math.atan2(moveDir.x, moveDir.z);
      let diff = targetYaw - player.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.yaw += diff * (1 - Math.exp(-12 * dt));
    } else {
      const drag = player.inWater ? 4.5 : (player.onGround ? 11.0 : 1.5);
      player.vel.x *= Math.exp(-drag * dt);
      player.vel.z *= Math.exp(-drag * dt);
    }

    if (player.inWater) {
      // Smooth buoyant swimming
      const targetY = swimSurfaceY + Math.sin(elapsed * 2.6) * 0.14;
      player.vel.y += (targetY - player.pos.y) * 16.0 * dt;
      player.vel.y *= Math.exp(-5.0 * dt);
      player.onGround = false;

      if (jumpHeld) {
        // Hop out of pool or tread higher
        player.vel.y = 14.5;
        spawnSplash(player.pos.x, waterY, player.pos.z, false);
      }

      if (hasMove && player.swimStrokeCd <= 0) {
        player.swimStrokeCd = 0.55;
        poolSfx.swimStroke();
        spawnSplash(player.pos.x, waterY, player.pos.z, false, true);
      }
    } else {
      // Deck / air gravity & jump
      player.vel.y -= 44.0 * dt;
      if (player.onGround && jumpHeld) {
        player.vel.y = 18.5;
        player.onGround = false;
      }
    }

    player.pos.addScaledVector(player.vel, dt);

    // Clamp to resort perimeter
    player.pos.x = Math.max(WORLD_BOUNDS.minX, Math.min(WORLD_BOUNDS.maxX, player.pos.x));
    player.pos.z = Math.max(WORLD_BOUNDS.minZ, Math.min(WORLD_BOUNDS.maxZ, player.pos.z));

    // Floor collision
    const nextFloor = world.getFloorY(player.pos.x, player.pos.z, player.pos.y);
    if (player.pos.y <= nextFloor) {
      if (!player.onGround && player.vel.y < -8) {
        avatar.land();
      }
      player.pos.y = nextFloor;
      player.vel.y = Math.max(0, player.vel.y);
      player.onGround = true;
      player.divingAirborne = false;
    } else {
      player.onGround = false;
    }

    // Auto-spring on the tip of the diving board!
    if (
      player.divingBounceCd <= 0
      && player.onGround
      && Math.abs(player.pos.x) < 1.1
      && player.pos.z > -15.4 && player.pos.z < -13.0
      && player.pos.y > 2.8
    ) {
      launchCannonball();
    }

    const horizSpeed = Math.hypot(player.vel.x, player.vel.z);
    let anim = 'idle';
    if (player.inWater) {
      anim = horizSpeed > 1.8 ? 'walk' : 'idle';
    } else if (!player.onGround) {
      anim = player.vel.y > 0 ? 'jump' : 'fall';
    } else if (horizSpeed > 1.2) {
      anim = 'walk';
    }
    return { anim, speed: horizSpeed };
  }

  function animateLoop(now) {
    rafId = requestAnimationFrame(animateLoop);
    if (paused) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += dt;

    // Periodic cozy hangout bonus every 60s
    hangoutTimer += dt;
    if (hangoutTimer >= 60) {
      hangoutTimer = 0;
      grantChillReward('hangout_time', 10, 10, 'Chill Hangout Bonus!', 50000);
    }

    const { anim, speed } = stepPlayer(dt);
    world.update(elapsed, dt);
    updateBeachBalls(dt);
    updateSplashes(dt);

    // Update avatar transform & swimming tilt
    avatar.group.position.copy(player.pos);
    avatar.group.rotation.y = player.yaw;
    const targetTilt = player.inWater && speed > 2.0 ? 0.55 : (player.mode === 'lounger' ? -0.45 : 0);
    avatar.group.rotation.x += (targetTilt - avatar.group.rotation.x) * (1 - Math.exp(-8 * dt));
    avatar.animate(anim, speed, dt);

    // Update contextual prompt button
    const nextPrompt = findNearestInteraction();
    if (nextPrompt?.label !== currentPrompt?.label) {
      currentPrompt = nextPrompt;
      if (actionBtn) {
        if (currentPrompt) {
          actionBtn.textContent = currentPrompt.label;
          actionBtn.hidden = false;
        } else {
          actionBtn.hidden = true;
        }
      }
    }

    // Update orbit camera
    camTarget.set(player.pos.x, player.pos.y + 3.6, player.pos.z);
    controls.updateCamera(engine.camera, camTarget, dt);

    // Sync online multiplayer
    mp.update(dt, player.pos, player.yaw, anim, speed, 0, getCoins(user.username), {
      yaw: controls.yaw,
      pitch: controls.pitch,
      fov: engine.camera.fov,
      pos: engine.camera.position,
    });

    engine.renderer.render(scene, engine.camera);
  }

  rafId = requestAnimationFrame(animateLoop);

  window.addEventListener('pagehide', () => {
    if (rafId) cancelAnimationFrame(rafId);
    if (isMusicPlaying()) stopMusic();
    controls.destroy();
    mp.destroy();
    engine.dispose();
  });
}
