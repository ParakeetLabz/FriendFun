// BloxHeads — Cuphead-Style Run-and-Gun & Multi-Phase Boss Battle
import { requireSession, recordWorldPlayed, addCoins, awardXp } from '../auth.js';
import { submitLeaderboardScore } from '../supabase.js';
import { sfx, hapticPattern, toggleMute, isMuted, startRetroArcadeMusic, stopRetroArcadeMusic } from '../core/audio.js';

const user = requireSession();
if (user) {
  const displayName = user.displayName || user.username;
  const canvas = document.getElementById('bh-canvas');
  const ctx = canvas.getContext('2d');
  const hudHp = document.getElementById('hud-hp');
  const hudGun = document.getElementById('hud-gun');
  const hudPhase = document.getElementById('hud-boss-phase');
  const hudBossHp = document.getElementById('hud-boss-hp');
  const startOverlay = document.getElementById('start-overlay');
  const overOverlay = document.getElementById('over-overlay');
  const overTitle = document.getElementById('over-title');
  const overDesc = document.getElementById('over-desc');
  const btnStart = document.getElementById('btn-start');
  const btnAgain = document.getElementById('btn-again');
  const btnMute = document.getElementById('btn-mute');

  btnMute?.addEventListener('click', () => {
    const muted = toggleMute();
    if (btnMute) btnMute.textContent = isMuted() ? '🔇' : '🔊';
    if (!muted && running) startRetroArcadeMusic(138);
  });

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  const keys = new Set();
  let mouseDown = false;
  let pointerAim = null; // { x, y }
  let running = false;
  let player = null;
  let boss = null;
  let pBullets = [];
  let eBullets = [];
  let sparks = [];
  let earnedDb = 0;

  function firePlayerWeapon(overrideX = null, overrideY = null) {
    if (!running || !player || player.shootCd > 0) return;
    player.shootCd = player.gun === 'pea' ? 0.13 : 0.24;
    const gunX = player.x + player.facing * 20;
    const gunY = player.y - 26;

    let baseAngle = player.facing >= 0 ? 0 : Math.PI;
    const tx = overrideX ?? pointerAim?.x ?? null;
    const ty = overrideY ?? pointerAim?.y ?? null;
    if (tx !== null && ty !== null) {
      baseAngle = Math.atan2(ty - gunY, tx - gunX);
      player.facing = Math.cos(baseAngle) >= 0 ? 1 : -1;
    }

    const offsets = player.gun === 'pea' ? [0] : [-0.24, 0, 0.24];
    for (const off of offsets) {
      const a = baseAngle + off;
      pBullets.push({
        x: gunX,
        y: gunY,
        vx: Math.cos(a) * 720,
        vy: Math.sin(a) * 720,
        dmg: player.gun === 'pea' ? 16 : 11,
      });
    }
    sfx.coin?.();
  }

  function triggerJumpOrParry() {
    if (!running || !player) return;
    for (let i = eBullets.length - 1; i >= 0; i--) {
      const eb = eBullets[i];
      if (eb.pink && Math.hypot(eb.x - player.x, eb.y - (player.y - 24)) < 68) {
        eBullets.splice(i, 1);
        player.vy = -500;
        player.super = Math.min(5, player.super + 1);
        sfx.checkpoint?.();
        updateHud();
        return;
      }
    }
    if (player.onGround) {
      player.vy = -580;
      player.onGround = false;
    }
  }

  function triggerDash() {
    if (!running || !player || player.dashCd > 0) return;
    player.dashCd = 0.6;
    player.dashTimer = 0.16;
    player.invuln = Math.max(player.invuln, 0.24);
  }

  function triggerSuper() {
    if (!running || !player || !boss || player.super < 5) return;
    player.super = 0;
    boss.hp -= 260;
    for (let i = 0; i < 18; i++) {
      sparks.push({ x: boss.x, y: boss.y - 50, vx: (Math.random() - 0.5) * 420, vy: (Math.random() - 0.5) * 420, color: '#fde047', life: 0.45 });
    }
    hapticPattern?.([45, 30, 60]);
    sfx.win?.();
    updateHud();
    if (boss.hp <= 0) endMatch(true);
  }

  function switchGun() {
    if (!running || !player) return;
    player.gun = player.gun === 'pea' ? 'spread' : 'pea';
    updateHud();
  }

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (!running) return;
    if (e.code === 'KeyQ') switchGun();
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') triggerDash();
    if (e.code === 'KeyE') triggerSuper();
    if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') {
      e.preventDefault();
      triggerJumpOrParry();
    }
    if (e.code === 'KeyF' || e.code === 'KeyJ' || e.code === 'KeyZ' || e.code === 'Enter') {
      pointerAim = null;
      firePlayerWeapon();
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  window.addEventListener('pointerdown', (e) => {
    if (!running) return;
    if (e.target.closest('button, a, .hud-top, .bh-overlay')) return;
    mouseDown = true;
    pointerAim = { x: e.clientX, y: e.clientY };
    firePlayerWeapon(e.clientX, e.clientY);
  });
  window.addEventListener('pointermove', (e) => {
    if (mouseDown) pointerAim = { x: e.clientX, y: e.clientY };
  });
  window.addEventListener('pointerup', () => { mouseDown = false; });
  window.addEventListener('blur', () => { mouseDown = false; keys.clear(); });

  // On-screen action buttons
  document.getElementById('bh-act-shoot')?.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    pointerAim = null;
    if (player && boss) player.facing = boss.x >= player.x ? 1 : -1;
    firePlayerWeapon();
  });
  document.getElementById('bh-act-jump')?.addEventListener('click', triggerJumpOrParry);
  document.getElementById('bh-act-dash')?.addEventListener('click', triggerDash);
  document.getElementById('bh-act-gun')?.addEventListener('click', switchGun);
  document.getElementById('bh-act-super')?.addEventListener('click', triggerSuper);

  function updateHud() {
    if (!player || !boss) return;
    if (hudHp) hudHp.textContent = `HP ${'❤️'.repeat(Math.max(0, player.hp))} • SUPER ${player.super}/5`;
    if (hudGun) hudGun.textContent = `${player.gun === 'pea' ? 'PEASHOOTER' : 'SPREADSHOT'} • +${earnedDb} DB`;
    if (hudPhase) hudPhase.textContent = `PHASE ${boss.phase}`;
    if (hudBossHp) hudBossHp.textContent = `${Math.max(0, Math.round((boss.hp / boss.maxHp) * 100))}%`;
  }

  function startMatch() {
    running = true;
    earnedDb = 0;
    pBullets = [];
    eBullets = [];
    sparks = [];
    mouseDown = false;
    pointerAim = null;
    player = { x: canvas.width * 0.2, y: canvas.height * 0.72, vx: 0, vy: 0, hp: 3, super: 0, gun: 'pea', shootCd: 0, dashCd: 0, dashTimer: 0, invuln: 0, onGround: true, facing: 1 };
    boss = { x: canvas.width * 0.78, y: canvas.height * 0.65, hp: 1200, maxHp: 1200, phase: 1, cd: 1.0, bob: 0 };
    startOverlay.hidden = true;
    overOverlay.hidden = true;
    startRetroArcadeMusic(138);
    updateHud();
  }

  function endMatch(won) {
    running = false;
    mouseDown = false;
    stopRetroArcadeMusic();
    const db = won ? 90 : 15;
    earnedDb += db;
    addCoins(user.username, db, { source: 'bloxheads' });
    awardXp(user.username, won ? 65 : 20);
    recordWorldPlayed(user.username, 'bloxheads');
    if (won) submitLeaderboardScore('bloxheads', 3000, user.username, displayName).catch(() => {});
    if (overTitle) overTitle.textContent = won ? '🏆 KNOCKOUT!' : '💀 YOU DIED!';
    if (overDesc) overDesc.textContent = won ? `You defeated the Voxel Baron! +${earnedDb} DB!` : `Reached Phase ${boss.phase}! +${earnedDb} DB!`;
    overOverlay.hidden = false;
  }

  btnStart?.addEventListener('click', startMatch);
  btnAgain?.addEventListener('click', startMatch);

  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0.001, (loop.last ? (now - loop.last) / 1000 : 0.016)));
    loop.last = now;
    const W = canvas.width;
    const H = canvas.height;
    const groundY = H * 0.78;

    if (running) {
      if (player.shootCd > 0) player.shootCd -= dt;
      if (player.dashCd > 0) player.dashCd -= dt;
      if (player.invuln > 0) player.invuln -= dt;

      const move = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      if (move !== 0) player.facing = move;
      if (player.dashTimer > 0) {
        player.dashTimer -= dt;
        player.vx = player.facing * 680;
      } else {
        player.vx = move * 290;
      }
      player.vy += 1250 * dt;
      player.x = Math.max(30, Math.min(W - 30, player.x + player.vx * dt));
      player.y += player.vy * dt;
      if (player.y >= groundY) {
        player.y = groundY;
        player.vy = 0;
        player.onGround = true;
      }

      const shootHeld = mouseDown || keys.has('KeyF') || keys.has('KeyJ') || keys.has('KeyZ') || keys.has('Enter');
      if (shootHeld && player.shootCd <= 0) {
        if (!mouseDown) pointerAim = null;
        firePlayerWeapon();
      }

      // Boss AI
      boss.x = W * 0.78;
      boss.y = groundY - 30;
      boss.bob += dt * 2.5;
      boss.phase = boss.hp < boss.maxHp * 0.35 ? 3 : (boss.hp < boss.maxHp * 0.7 ? 2 : 1);
      boss.cd -= dt;
      if (boss.cd <= 0) {
        boss.cd = boss.phase === 3 ? 0.65 : (boss.phase === 2 ? 0.95 : 1.3);
        const pink = Math.random() < 0.35;
        eBullets.push({ x: boss.x - 40, y: groundY - 25 - Math.random() * 110, vx: -340 - boss.phase * 55, vy: (Math.random() - 0.5) * 90, pink });
      }

      for (let i = pBullets.length - 1; i >= 0; i--) {
        const pb = pBullets[i];
        pb.x += pb.vx * dt;
        pb.y += pb.vy * dt;
        const bossCenterY = boss.y - 55 + Math.sin(boss.bob) * 14;
        if (Math.hypot(pb.x - boss.x, pb.y - bossCenterY) < 74) {
          boss.hp -= pb.dmg;
          sparks.push({ x: pb.x, y: pb.y, vx: (Math.random() - 0.5) * 200, vy: (Math.random() - 0.5) * 200, color: '#38bdf8', life: 0.22 });
          pBullets.splice(i, 1);
          updateHud();
          if (boss.hp <= 0) { endMatch(true); break; }
        } else if (pb.x > W + 40 || pb.x < -40 || pb.y < -40 || pb.y > H + 40) {
          pBullets.splice(i, 1);
        }
      }

      for (let i = eBullets.length - 1; i >= 0; i--) {
        const eb = eBullets[i];
        eb.x += eb.vx * dt;
        eb.y += eb.vy * dt;
        if (player.invuln <= 0 && Math.hypot(eb.x - player.x, eb.y - (player.y - 24)) < 24) {
          eBullets.splice(i, 1);
          player.hp--;
          player.invuln = 1.2;
          updateHud();
          if (player.hp <= 0) { endMatch(false); break; }
        } else if (eb.x < -30) eBullets.splice(i, 1);
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.life <= 0) sparks.splice(i, 1);
      }
    }

    // Draw Inkwell Stage
    ctx.fillStyle = '#29170f';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#451a03';
    ctx.fillRect(0, groundY, W, H - groundY);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, groundY, W, 5);

    if (player) {
      ctx.fillStyle = player.invuln > 0 ? '#fde047' : '#38bdf8';
      ctx.fillRect(player.x - 16, player.y - 44, 32, 44);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(player.x, player.y - 50, 14, 0, Math.PI * 2); ctx.fill();
      // Finger gun barrel indicator
      ctx.fillStyle = '#fde047';
      ctx.fillRect(player.x + (player.facing >= 0 ? 12 : -24), player.y - 30, 12, 6);
    }
    if (boss) {
      const by = boss.y + Math.sin(boss.bob) * 14;
      ctx.fillStyle = boss.phase === 3 ? '#dc2626' : '#a855f7';
      ctx.fillRect(boss.x - 52, by - 110, 104, 110);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(boss.x - 32, by - 82, 20, 20);
      ctx.fillRect(boss.x + 8, by - 82, 20, 20);
    }
    ctx.fillStyle = '#38bdf8';
    for (const pb of pBullets) {
      ctx.beginPath();
      ctx.arc(pb.x, pb.y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const eb of eBullets) {
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, 12, 0, Math.PI * 2);
      ctx.fillStyle = eb.pink ? '#f472b6' : '#ef4444';
      ctx.fill();
    }
    for (const s of sparks) {
      ctx.fillStyle = s.color;
      ctx.fillRect(s.x - 3, s.y - 3, 6, 6);
    }
  }

  requestAnimationFrame(loop);
  window.addEventListener('pagehide', stopRetroArcadeMusic);
}
