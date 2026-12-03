// Ragdoll Archers: Sky Duel — Physics Ragdoll Bow Combat, Headshots, Apples & Special Arrows
import {
  requireSession,
  getCoins,
  recordWorldPlayed,
  addCoins,
  awardXp,
  checkAutoBadges,
  updateChallengeProgress,
} from '../auth.js';
import { submitLeaderboardScore } from '../supabase.js';
import { sfx, hapticPattern, toggleMute, isMuted, startRetroArcadeMusic, stopRetroArcadeMusic } from '../core/audio.js';

const GRAVITY = 880;

const user = requireSession();
if (user) {
  const displayName = user.displayName || user.username;
  const canvas = document.getElementById('arch-canvas');
  const ctx = canvas.getContext('2d');

  const hudHp = document.getElementById('hud-hp');
  const hudScore = document.getElementById('hud-score');
  const hudDb = document.getElementById('hud-db');
  const hudModeLbl = document.getElementById('hud-mode-lbl');
  const hudWave = document.getElementById('hud-wave');
  const toastsEl = document.getElementById('arch-toasts');
  const startOverlay = document.getElementById('start-overlay');
  const overOverlay = document.getElementById('over-overlay');
  const overTitle = document.getElementById('over-title');
  const overDesc = document.getElementById('over-desc');
  const btnStart = document.getElementById('btn-start');
  const btnStart2p = document.getElementById('btn-start-2p');
  const btnAgain = document.getElementById('btn-again');
  const btnMute = document.getElementById('btn-mute');
  const btnUpgHp = document.getElementById('btn-upg-hp');
  const btnUpgDmg = document.getElementById('btn-upg-dmg');

  function showToast(text) {
    if (!toastsEl) return;
    const el = document.createElement('div');
    el.className = 'arch-toast';
    el.textContent = String(text);
    toastsEl.appendChild(el);
    while (toastsEl.children.length > 3) toastsEl.firstChild.remove();
    setTimeout(() => el.remove(), 2200);
  }

  function syncMuteIcon() {
    if (btnMute) btnMute.textContent = isMuted() ? '🔇' : '🔊';
  }
  syncMuteIcon();
  btnMute?.addEventListener('click', () => {
    const muted = toggleMute();
    syncMuteIcon();
    if (!muted && running) startRetroArcadeMusic(150);
  });

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  // --- World Platforms ---
  function getPlatforms() {
    const W = canvas.width;
    const H = canvas.height;
    return [
      { x: W * 0.08, y: H * 0.72, w: W * 0.24, h: 22 },
      { x: W * 0.38, y: H * 0.62, w: W * 0.24, h: 22 },
      { x: W * 0.68, y: H * 0.72, w: W * 0.24, h: 22 },
    ];
  }

  function createArcher(x, y, color, isBot = false, name = 'Archer', maxHp = 100) {
    return {
      x,
      y,
      vx: 0,
      vy: 0,
      onGround: false,
      color,
      isBot,
      name,
      hp: maxHp,
      maxHp,
      aimAngle: isBot ? Math.PI : -0.35,
      wobble: 0,
      wobbleVel: 0,
      shootCd: 1.1 + Math.random() * 1.1,
      alive: true,
      isBoss: false,
    };
  }

  let mode = '1p'; // '1p' | '2p'
  let running = false;
  let wave = 1;
  let skulls = 0;
  let score = 0;
  let earnedDb = 0;
  let bowPowerBonus = 0;
  let arrowType = 'standard'; // 'standard' | 'triple' | 'bomb'
  let unlockedTriple = false;
  let unlockedBomb = false;

  let p1 = null;
  let enemies = [];
  let arrows = [];
  let apples = [];
  let particles = [];

  // Mouse Pull-Back Bow Aiming
  let dragging = false;
  let dragStart = null;
  let dragCur = null;
  const keys = new Set();

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (running && mode === '2p' && (e.code === 'Enter' || e.code === 'Numpad0')) {
      const p2 = enemies[0];
      if (p2 && p2.alive) fireArrow(p2, Math.PI + 0.32, 760, 'standard');
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  canvas.addEventListener('pointerdown', (e) => {
    if (!running || !p1 || !p1.alive) return;
    dragging = true;
    dragStart = { x: e.clientX, y: e.clientY };
    dragCur = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging || !p1) return;
    dragCur = { x: e.clientX, y: e.clientY };
    const dx = dragStart.x - dragCur.x;
    const dy = dragStart.y - dragCur.y;
    if (Math.hypot(dx, dy) > 8) {
      p1.aimAngle = Math.atan2(dy, dx);
    }
  });
  window.addEventListener('pointerup', () => {
    if (!dragging || !running || !p1 || !p1.alive) { dragging = false; return; }
    dragging = false;
    const dx = dragStart.x - dragCur.x;
    const dy = dragStart.y - dragCur.y;
    const pull = Math.min(180, Math.hypot(dx, dy));
    const speed = pull > 15 ? (420 + pull * 3.4) : 760;
    const ang = pull > 15 ? Math.atan2(dy, dx) : p1.aimAngle;
    fireArrow(p1, ang, speed, arrowType);
  });

  // Upgrades & Arrow Type Buttons
  document.querySelectorAll('.arch-btn[data-arrow]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.getAttribute('data-arrow');
      if (kind === 'triple' && !unlockedTriple) {
        if (skulls < 2) { showToast('Need 2 💀 Skulls!'); return; }
        skulls -= 2;
        unlockedTriple = true;
        showToast('🔱 Triple Arrows Unlocked!');
      } else if (kind === 'bomb' && !unlockedBomb) {
        if (skulls < 3) { showToast('Need 3 💀 Skulls!'); return; }
        skulls -= 3;
        unlockedBomb = true;
        showToast('💣 Explosive Arrows Unlocked!');
      }
      arrowType = kind;
      document.querySelectorAll('.arch-btn[data-arrow]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      updateHud();
    });
  });

  btnUpgHp?.addEventListener('click', () => {
    if (!running || !p1 || skulls < 2) { showToast('Need 2 💀 Skulls!'); return; }
    skulls -= 2;
    p1.maxHp += 25;
    p1.hp = Math.min(p1.maxHp, p1.hp + 40);
    showToast('❤️ Max HP +25!');
    updateHud();
  });

  btnUpgDmg?.addEventListener('click', () => {
    if (!running || skulls < 2) { showToast('Need 2 💀 Skulls!'); return; }
    skulls -= 2;
    bowPowerBonus += 12;
    showToast('⚡ Bow Power Increased!');
    updateHud();
  });

  function fireArrow(shooter, angle, speed, kind = 'standard') {
    const offsets = kind === 'triple' ? [-0.11, 0, 0.11] : [0];
    for (const off of offsets) {
      const a = angle + off;
      arrows.push({
        x: shooter.x + Math.cos(a) * 26,
        y: shooter.y - 36 + Math.sin(a) * 26,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        owner: shooter,
        kind,
        stuck: false,
        life: 6,
      });
    }
    sfx.coin?.();
  }

  function spawnParticles(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 320,
        vy: -80 - Math.random() * 240,
        color,
        life: 0.55 + Math.random() * 0.35,
      });
    }
  }

  function spawnWave(w) {
    wave = w;
    enemies = [];
    const plats = getPlatforms();
    const count = Math.min(4, 1 + Math.floor((w + 1) / 2));
    for (let i = 0; i < count; i++) {
      const plat = plats[i % 2 === 0 ? 2 : 1];
      const isBoss = w % 3 === 0 && i === 0;
      const e = createArcher(
        plat.x + plat.w * (0.35 + i * 0.2),
        plat.y - 40,
        isBoss ? '#a855f7' : '#ef4444',
        true,
        isBoss ? 'Giant Boss' : `Bot ${i + 1}`,
        isBoss ? 190 + w * 25 : 70 + w * 18
      );
      e.isBoss = isBoss;
      enemies.push(e);
    }
    if (Math.random() < 0.75) {
      apples.push({ x: canvas.width * 0.5, y: canvas.height * 0.32, r: 15, bob: 0 });
    }
    showToast(w % 3 === 0 ? `👹 WAVE ${w} — GIANT BOSS!` : `🏹 WAVE ${w}!`);
    updateHud();
  }

  function startMatch(selectedMode = '1p') {
    mode = selectedMode;
    running = true;
    wave = 1;
    skulls = 0;
    score = 0;
    earnedDb = 0;
    bowPowerBonus = 0;
    arrows = [];
    apples = [];
    particles = [];
    const plats = getPlatforms();
    p1 = createArcher(plats[0].x + plats[0].w * 0.5, plats[0].y - 40, '#38bdf8', false, displayName, 100);
    if (mode === '2p') {
      enemies = [createArcher(plats[2].x + plats[2].w * 0.5, plats[2].y - 40, '#ef4444', false, 'Player 2', 100)];
      if (hudModeLbl) hudModeLbl.textContent = '2P LOCAL PVP';
      if (hudWave) hudWave.textContent = 'DUEL';
    } else {
      if (hudModeLbl) hudModeLbl.textContent = '1P WAVE DUEL';
      spawnWave(1);
    }
    startOverlay.hidden = true;
    overOverlay.hidden = true;
    startRetroArcadeMusic(150);
    updateHud();
  }

  function endMatch(msg) {
    running = false;
    stopRetroArcadeMusic();
    const dbGain = Math.max(5, Math.round(score / 40));
    earnedDb += dbGain;
    addCoins(user.username, dbGain, { source: 'archers' });
    awardXp(user.username, 35);
    recordWorldPlayed(user.username, 'archers');
    updateChallengeProgress(user.username, 'archers', 1);
    checkAutoBadges(user.username, { coins: getCoins(user.username) });
    if (score > 0) submitLeaderboardScore('archers', score, user.username, displayName).catch(() => {});

    if (overTitle) overTitle.textContent = mode === '2p' ? '🏆 MATCH COMPLETE!' : '💀 DUEL OVER!';
    if (overDesc) overDesc.textContent = `${msg} Score: ${score} pts • Reached Wave ${wave} • Earned +${earnedDb} DB!`;
    overOverlay.hidden = false;
    updateHud();
  }

  btnStart?.addEventListener('click', () => startMatch('1p'));
  btnStart2p?.addEventListener('click', () => startMatch('2p'));
  btnAgain?.addEventListener('click', () => startMatch(mode));

  function updateHud() {
    if (hudHp && p1) hudHp.textContent = `HP ${Math.max(0, Math.round(p1.hp))} / ${p1.maxHp} • 💀 ${skulls}`;
    if (hudScore) hudScore.textContent = String(score);
    if (hudDb) hudDb.textContent = `+${earnedDb} DB`;
    if (hudWave && mode === '1p') hudWave.textContent = `WAVE ${wave}`;
  }

  function stepArcher(a, dt, plats, isP2 = false) {
    if (!a.alive) return;
    if (!a.isBot) {
      const left = isP2 ? keys.has('ArrowLeft') : keys.has('KeyA');
      const right = isP2 ? keys.has('ArrowRight') : keys.has('KeyD');
      const jump = isP2 ? keys.has('ArrowUp') : (keys.has('KeyW') || keys.has('Space'));
      a.vx = ((right ? 1 : 0) - (left ? 1 : 0)) * 210;
      if (jump && a.onGround) {
        a.vy = -440;
        a.onGround = false;
      }
    } else {
      a.shootCd -= dt;
      if (a.shootCd <= 0 && p1 && p1.alive) {
        a.shootCd = 1.6 + Math.random() * 1.1;
        const dx = p1.x - a.x;
        const dy = (p1.y - 35) - (a.y - 35);
        const speed = 730;
        const ang = Math.atan2(dy - 0.19 * Math.abs(dx), dx) + (Math.random() - 0.5) * 0.14;
        a.aimAngle = ang;
        fireArrow(a, ang, speed, 'standard');
      }
    }

    a.vy += GRAVITY * dt;
    a.x += a.vx * dt;
    a.y += a.vy * dt;

    // Springy ragdoll wobble
    a.wobbleVel += (-a.wobble * 24 - a.wobbleVel * 4.5) * dt;
    a.wobble += a.wobbleVel * dt;

    a.onGround = false;
    for (const pl of plats) {
      if (a.x >= pl.x && a.x <= pl.x + pl.w && a.y >= pl.y && a.y <= pl.y + pl.h + 16 && a.vy >= 0) {
        a.y = pl.y;
        a.vy = 0;
        a.onGround = true;
      }
    }

    if (a.y > canvas.height + 120) {
      a.hp = 0;
      a.alive = false;
      if (a === p1) endMatch('You fell off the sky platform!');
    }
  }

  function drawRagdoll(a) {
    if (!a.alive) return;
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(a.wobble);

    const sc = a.isBoss ? 1.45 : 1.0;
    ctx.strokeStyle = a.color;
    ctx.fillStyle = a.color;
    ctx.lineCap = 'round';
    ctx.lineWidth = 6 * sc;

    // Legs
    ctx.beginPath();
    ctx.moveTo(0, -24 * sc); ctx.lineTo(-10 * sc, 0);
    ctx.moveTo(0, -24 * sc); ctx.lineTo(10 * sc, 0);
    ctx.stroke();

    // Torso
    ctx.beginPath();
    ctx.moveTo(0, -24 * sc); ctx.lineTo(0, -52 * sc);
    ctx.stroke();

    // Head
    ctx.beginPath();
    ctx.arc(0, -64 * sc, 11 * sc, 0, Math.PI * 2);
    ctx.fill();

    // Bow Arm
    ctx.save();
    ctx.translate(0, -46 * sc);
    ctx.rotate(a.aimAngle);
    ctx.lineWidth = 4 * sc;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(20 * sc, 0);
    ctx.stroke();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3 * sc;
    ctx.beginPath();
    ctx.arc(16 * sc, 0, 14 * sc, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();
    ctx.restore();

    // HP Bar
    const bw = 44 * sc;
    ctx.fillStyle = 'rgba(15,23,42,0.8)';
    ctx.fillRect(-bw / 2, -88 * sc, bw, 6);
    ctx.fillStyle = a === p1 ? '#4ade80' : '#ef4444';
    ctx.fillRect(-bw / 2, -88 * sc, bw * Math.max(0, a.hp / a.maxHp), 6);
    ctx.restore();
  }

  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0.001, (loop.last ? (now - loop.last) / 1000 : 0.016)));
    loop.last = now;

    const plats = getPlatforms();
    const W = canvas.width;
    const H = canvas.height;

    if (running) {
      stepArcher(p1, dt, plats, false);
      enemies.forEach((e, idx) => stepArcher(e, dt, plats, mode === '2p' && idx === 0));

      // Apples
      for (const ap of apples) ap.bob += dt * 3;

      // Arrows
      for (let i = arrows.length - 1; i >= 0; i--) {
        const ar = arrows[i];
        ar.life -= dt;
        if (ar.life <= 0) { arrows.splice(i, 1); continue; }
        if (ar.stuck) continue;

        ar.vy += GRAVITY * dt;
        ar.x += ar.vx * dt;
        ar.y += ar.vy * dt;

        // Platform stick
        for (const pl of plats) {
          if (ar.x >= pl.x && ar.x <= pl.x + pl.w && ar.y >= pl.y && ar.y <= pl.y + pl.h) {
            if (ar.kind === 'bomb') {
              spawnParticles(ar.x, ar.y, '#fb923c', 18);
              arrows.splice(i, 1);
            } else {
              ar.stuck = true;
            }
            break;
          }
        }
        if (!arrows[i] || ar.stuck) continue;

        // Apple hit
        for (let ai = apples.length - 1; ai >= 0; ai--) {
          const ap = apples[ai];
          if (Math.hypot(ar.x - ap.x, ar.y - (ap.y + Math.sin(ap.bob) * 8)) < ap.r + 8) {
            apples.splice(ai, 1);
            if (ar.owner === p1) {
              p1.hp = Math.min(p1.maxHp, p1.hp + 30);
              showToast('🍎 Apple Heal (+30 HP)!');
              updateHud();
            }
          }
        }

        // Archer hit
        const targets = ar.owner === p1 ? enemies : [p1];
        for (const tg of targets) {
          if (!tg || !tg.alive) continue;
          const sc = tg.isBoss ? 1.45 : 1.0;
          const headDist = Math.hypot(ar.x - tg.x, ar.y - (tg.y - 64 * sc));
          const bodyHit = Math.abs(ar.x - tg.x) < 18 * sc && ar.y >= tg.y - 54 * sc && ar.y <= tg.y;
          if (headDist < 15 * sc || bodyHit) {
            const isHead = headDist < 15 * sc;
            const baseDmg = (ar.owner === p1 ? 34 + bowPowerBonus : 22) * (isHead ? 2.4 : 1.0);
            tg.hp -= baseDmg;
            tg.vx += (ar.vx >= 0 ? 1 : -1) * 140;
            tg.wobbleVel += (ar.vx >= 0 ? 1 : -1) * (isHead ? 9 : 5);
            spawnParticles(ar.x, ar.y, isHead ? '#fde047' : '#ef4444', isHead ? 18 : 10);
            if (ar.owner === p1 && isHead) showToast('💥 HEADSHOT!');
            if (ar.kind === 'bomb') {
              tg.hp -= 28;
              spawnParticles(ar.x, ar.y, '#fb923c', 22);
            }
            arrows.splice(i, 1);

            if (tg.hp <= 0) {
              tg.alive = false;
              if (tg === p1) {
                endMatch('Defeated in battle!');
              } else if (mode === '2p') {
                score += 300;
                endMatch(`${displayName} wins the 2P Duel!`);
              } else {
                skulls += tg.isBoss ? 3 : 1;
                score += tg.isBoss ? 250 : 100;
                const db = tg.isBoss ? 12 : 4;
                earnedDb += db;
                addCoins(user.username, db, { source: 'archers_kill' });
                hapticPattern?.([35, 25]);
                updateHud();
              }
            }
            break;
          }
        }
      }

      if (mode === '1p' && enemies.every((e) => !e.alive) && running) {
        spawnWave(wave + 1);
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life -= dt;
        pt.vy += 420 * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }
    }

    // Render Sky & Platforms
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#1e293b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    for (const pl of plats) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(pl.x, pl.y, pl.w, pl.h);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(pl.x, pl.y, pl.w, 4);
    }

    // Aiming Trajectory Arc
    if (dragging && p1 && p1.alive && dragStart && dragCur) {
      const dx = dragStart.x - dragCur.x;
      const dy = dragStart.y - dragCur.y;
      const pull = Math.min(180, Math.hypot(dx, dy));
      const speed = pull > 15 ? (420 + pull * 3.4) : 760;
      const ang = pull > 15 ? Math.atan2(dy, dx) : p1.aimAngle;
      ctx.fillStyle = 'rgba(253, 224, 71, 0.75)';
      for (let step = 1; step <= 12; step++) {
        const t = step * 0.05;
        const ax = p1.x + Math.cos(ang) * speed * t;
        const ay = (p1.y - 36) + Math.sin(ang) * speed * t + 0.5 * GRAVITY * t * t;
        ctx.beginPath();
        ctx.arc(ax, ay, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Apples
    ctx.font = '26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ap of apples) {
      ctx.fillText('🍎', ap.x, ap.y + Math.sin(ap.bob) * 8);
    }

    // Archers
    if (p1) drawRagdoll(p1);
    for (const e of enemies) drawRagdoll(e);

    // Arrows
    for (const ar of arrows) {
      ctx.save();
      ctx.translate(ar.x, ar.y);
      ctx.rotate(Math.atan2(ar.vy, ar.vx));
      ctx.strokeStyle = ar.kind === 'bomb' ? '#fb923c' : '#fde047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(14, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (const pt of particles) {
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x, pt.y, 5, 5);
    }
  }

  requestAnimationFrame(loop);
  window.addEventListener('pagehide', stopRetroArcadeMusic);
}
