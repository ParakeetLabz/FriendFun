// Five Nights at Blox's — Horror Security Survival (VHS CCTV, Silhouettes, Horror Audio & Jumpscares)
import { requireSession, recordWorldPlayed, addCoins, awardXp } from '../auth.js';
import { submitLeaderboardScore } from '../supabase.js';
import { sfx, hapticPattern, toggleMute, isMuted } from '../core/audio.js';

const ROOM_NAMES = {
  '1A': 'Show Stage',
  '1B': 'Dining Hall',
  '2A': 'West Corridor (Left)',
  '4A': 'East Corridor (Right)',
  DOOR_L: 'Left Office Doorway!',
  DOOR_R: 'Right Office Doorway!',
};

const user = requireSession();
if (user) {
  const displayName = user.displayName || user.username;
  const officeEl = document.getElementById('fn-office');
  const hudPower = document.getElementById('hud-power');
  const hudUsage = document.getElementById('hud-usage');
  const hudClock = document.getElementById('hud-clock');
  const hallLeft = document.getElementById('hall-left');
  const hallRight = document.getElementById('hall-right');
  const hallLeftCanvas = document.getElementById('hall-left-canvas');
  const hallRightCanvas = document.getElementById('hall-right-canvas');
  const camCanvas = document.getElementById('cam-canvas');
  const camLabel = document.getElementById('cam-label');
  const camDesc = document.getElementById('cam-desc');
  const btnDoorL = document.getElementById('btn-door-l');
  const btnDoorR = document.getElementById('btn-door-r');
  const btnLightL = document.getElementById('btn-light-l');
  const btnLightR = document.getElementById('btn-light-r');
  const btnCamToggle = document.getElementById('btn-cam-toggle');
  const jumpscareOverlay = document.getElementById('jumpscare-overlay');
  const jumpscareCanvas = document.getElementById('jumpscare-canvas');
  const startOverlay = document.getElementById('start-overlay');
  const overOverlay = document.getElementById('over-overlay');
  const overTitle = document.getElementById('over-title');
  const overDesc = document.getElementById('over-desc');
  const btnStart = document.getElementById('btn-start');
  const btnAgain = document.getElementById('btn-again');
  const btnMute = document.getElementById('btn-mute');

  let audioCtx = null;
  function playHorrorTone(kind) {
    if (isMuted()) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx || audioCtx.state === 'closed') audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      if (kind === 'scream') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(180, now);
        osc.frequency.exponentialRampToValueAtTime(920, now + 0.14);
        osc.frequency.linearRampToValueAtTime(420, now + 0.75);
        g.gain.setValueAtTime(0.32, now);
        g.gain.exponentialRampToValueAtTime(0.01, now + 0.85);
        osc.connect(g); g.connect(audioCtx.destination);
        osc.start(now); osc.stop(now + 0.86);
      } else if (kind === 'slam') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(110, now);
        osc.frequency.exponentialRampToValueAtTime(38, now + 0.18);
        g.gain.setValueAtTime(0.24, now);
        g.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
        osc.connect(g); g.connect(audioCtx.destination);
        osc.start(now); osc.stop(now + 0.22);
      } else if (kind === 'step') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(75, now);
        osc.frequency.exponentialRampToValueAtTime(35, now + 0.12);
        g.gain.setValueAtTime(0.14, now);
        g.gain.exponentialRampToValueAtTime(0.01, now + 0.14);
        osc.connect(g); g.connect(audioCtx.destination);
        osc.start(now); osc.stop(now + 0.15);
      } else if (kind === 'static') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(140, now);
        g.gain.setValueAtTime(0.05, now);
        g.gain.exponentialRampToValueAtTime(0.005, now + 0.08);
        osc.connect(g); g.connect(audioCtx.destination);
        osc.start(now); osc.stop(now + 0.09);
      }
    } catch {}
  }

  btnMute?.addEventListener('click', () => {
    toggleMute();
    if (btnMute) btnMute.textContent = isMuted() ? '🔇' : '🔊';
  });

  let running = false;
  let blackout = false;
  let power = 100;
  let elapsedNight = 0; // 90s = 6 AM
  let doorL = false;
  let doorR = false;
  let lightL = false;
  let lightR = false;
  let camOn = true;
  let activeCam = '1A';
  let glitchTimer = 0;

  const bots = [
    { name: 'BloxBear', color: '#451a03', eyeColor: '#ffffff', room: '1A', path: ['1A', '1B', '4A', 'DOOR_R'], stepCd: 5.2 },
    { name: 'PixelBunny', color: '#312e81', eyeColor: '#ef4444', room: '1A', path: ['1A', '1B', '2A', 'DOOR_L'], stepCd: 4.2 },
    { name: 'CyberChick', color: '#713f12', eyeColor: '#fde047', room: '1A', path: ['1A', '1B', '4A', 'DOOR_R'], stepCd: 6.0 },
  ];

  function drawAnimatronicSilhouette(ctx, cx, cy, scale, bot, closeUp = false) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    // Dark looming body
    ctx.fillStyle = '#04060a';
    ctx.fillRect(-46, 20, 92, 130);
    // Blocky head
    ctx.fillStyle = bot.color;
    ctx.fillRect(-38, -56, 76, 74);
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(-38, -56, 76, 74);
    // Ears
    if (bot.name === 'PixelBunny') {
      ctx.fillRect(-30, -104, 18, 48);
      ctx.fillRect(12, -104, 18, 48);
    } else if (bot.name === 'BloxBear') {
      ctx.beginPath(); ctx.arc(-36, -54, 15, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(36, -54, 15, 0, Math.PI * 2); ctx.fill();
    }
    // Hollow dark eye sockets + piercing pinprick glowing pupils!
    ctx.fillStyle = '#000';
    ctx.fillRect(-26, -34, 20, 20);
    ctx.fillRect(6, -34, 20, 20);
    ctx.fillStyle = closeUp ? '#ef4444' : bot.eyeColor;
    ctx.shadowColor = closeUp ? '#ef4444' : '#fff';
    ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(-16, -24, closeUp ? 5 : 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(16, -24, closeUp ? 5 : 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    // Jagged open jaw & teeth
    ctx.fillStyle = '#000';
    ctx.fillRect(-26, -4, 52, 20);
    ctx.fillStyle = '#e2e8f0';
    for (let tx = -22; tx <= 18; tx += 10) {
      ctx.fillRect(tx, -4, 6, 7);
      ctx.fillRect(tx, 9, 6, 7);
    }
    ctx.restore();
  }

  function renderHallCanvas(cvs, botAtDoor, isLit, isClosed) {
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    const W = cvs.width;
    const H = cvs.height;
    ctx.clearRect(0, 0, W, H);
    if (isClosed) return;
    if (isLit && botAtDoor) {
      ctx.fillStyle = 'rgba(254, 240, 138, 0.08)';
      ctx.fillRect(0, 0, W, H);
      drawAnimatronicSilhouette(ctx, W / 2, H * 0.52, 0.95, botAtDoor, true);
    } else if (!isLit && botAtDoor && Math.random() < 0.14) {
      // Creepy faint eye flicker in the dark!
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(W / 2 - 14, H * 0.36, 4, 4);
      ctx.fillRect(W / 2 + 10, H * 0.36, 4, 4);
    }
  }

  function renderCamCanvas() {
    if (!camCanvas) return;
    const ctx = camCanvas.getContext('2d');
    const W = camCanvas.width;
    const H = camCanvas.height;
    ctx.fillStyle = '#020408';
    ctx.fillRect(0, 0, W, H);

    if (!camOn || blackout) {
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 18px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(blackout ? 'SIGNAL LOST — POWER FAILURE' : 'MONITOR STANDBY', W / 2, H / 2);
      return;
    }

    // Room architectural lines
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.16)';
    ctx.lineWidth = 2;
    ctx.strokeRect(40, 30, W - 80, H - 60);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(40, 30);
    ctx.moveTo(W, 0); ctx.lineTo(W - 40, 30);
    ctx.moveTo(0, H); ctx.lineTo(40, H - 30);
    ctx.moveTo(W, H); ctx.lineTo(W - 40, H - 30);
    ctx.stroke();

    const inRoom = bots.filter((b) => b.room === activeCam);
    inRoom.forEach((b, idx) => {
      const cx = W / 2 + (idx - (inRoom.length - 1) / 2) * 145;
      const closeUp = activeCam === '2A' || activeCam === '4A';
      const twitch = glitchTimer > 0 ? (Math.random() - 0.5) * 18 : 0;
      drawAnimatronicSilhouette(ctx, cx + twitch, closeUp ? H * 0.62 : H * 0.55, closeUp ? 1.45 : 0.95, b, closeUp);
    });

    // VHS static & scanlines
    for (let i = 0; i < (glitchTimer > 0 ? 180 : 55); i++) {
      ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.18})`;
      ctx.fillRect(Math.random() * W, Math.random() * H, 12 + Math.random() * 40, 2);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
  }

  function renderOffice() {
    const usage = 1 + (doorL ? 1 : 0) + (doorR ? 1 : 0) + (lightL ? 1 : 0) + (lightR ? 1 : 0) + (camOn ? 1 : 0);
    if (hudPower) {
      hudPower.textContent = `POWER: ${Math.max(0, Math.ceil(power))}%`;
      hudPower.style.color = power < 25 ? '#ef4444' : '#4ade80';
    }
    if (hudUsage) hudUsage.textContent = `USAGE: ${'▮'.repeat(usage)}`;
    const hr = Math.min(6, Math.floor(elapsedNight / 15));
    if (hudClock) hudClock.textContent = hr === 0 ? '12 AM' : `${hr} AM`;

    const atLeft = bots.find((b) => b.room === 'DOOR_L');
    const atRight = bots.find((b) => b.room === 'DOOR_R');
    if (hallLeft) hallLeft.className = 'fn-hall' + (doorL ? ' closed' : (lightL ? ' lit' : ''));
    if (hallRight) hallRight.className = 'fn-hall' + (doorR ? ' closed' : (lightR ? ' lit' : ''));
    renderHallCanvas(hallLeftCanvas, atLeft, lightL, doorL);
    renderHallCanvas(hallRightCanvas, atRight, lightR, doorR);

    if (camOn && !blackout) {
      const inRoom = bots.filter((b) => b.room === activeCam);
      if (camLabel) camLabel.textContent = `● REC — CAM ${activeCam} (${ROOM_NAMES[activeCam] || ''})`;
      if (camDesc) camDesc.textContent = inRoom.length ? `⚠️ ${inRoom.map((b) => b.name).join(', ')} STARING AT CAMERA` : 'All quiet... for now.';
    } else {
      if (camLabel) camLabel.textContent = blackout ? 'SIGNAL LOST' : 'MONITOR OFF (SAVING POWER)';
      if (camDesc) camDesc.textContent = blackout ? 'Power out...' : 'Click a CAM button to view.';
    }
    renderCamCanvas();
  }

  function triggerJumpscare(killerBot, killerName) {
    running = false;
    playHorrorTone('scream');
    hapticPattern?.([80, 30, 100, 30, 120]);
    if (jumpscareOverlay && jumpscareCanvas) {
      jumpscareOverlay.hidden = false;
      const ctx = jumpscareCanvas.getContext('2d');
      let frame = 0;
      const scareTimer = setInterval(() => {
        frame++;
        ctx.fillStyle = frame % 2 === 0 ? '#180202' : '#000000';
        ctx.fillRect(0, 0, 800, 600);
        drawAnimatronicSilhouette(
          ctx,
          400 + (Math.random() - 0.5) * 24,
          330 + (Math.random() - 0.5) * 24,
          3.4 + (frame % 3) * 0.25,
          killerBot || bots[0],
          true
        );
      }, 45);
      setTimeout(() => {
        clearInterval(scareTimer);
        jumpscareOverlay.hidden = true;
        finishGameOver(false, killerName);
      }, 950);
    } else {
      finishGameOver(false, killerName);
    }
  }

  function finishGameOver(won, killer = '') {
    running = false;
    const db = won ? 100 : 12;
    addCoins(user.username, db, { source: 'fnaf' });
    awardXp(user.username, won ? 75 : 20);
    recordWorldPlayed(user.username, 'fnaf');
    if (won) {
      sfx.win?.();
      submitLeaderboardScore('fnaf', Math.round(1000 + power * 10), user.username, displayName).catch(() => {});
    }
    if (overTitle) {
      overTitle.textContent = won ? '🕕 6:00 AM — YOU SURVIVED!' : `😱 JUMPSCARE! (${killer})`;
      overTitle.style.color = won ? '#fde047' : '#ef4444';
    }
    if (overDesc) {
      overDesc.textContent = won ? `Made it to 6:00 AM with ${Math.ceil(power)}% Power left! +${db} DB!` : `${killer} lunged from the dark! +${db} DB!`;
    }
    overOverlay.hidden = false;
  }

  document.querySelectorAll('[data-cam]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (blackout) return;
      activeCam = btn.getAttribute('data-cam') || '1A';
      camOn = true;
      glitchTimer = 0.22;
      playHorrorTone('static');
      if (btnCamToggle) btnCamToggle.textContent = '📺 Monitor: ON';
      renderOffice();
    });
  });

  btnCamToggle?.addEventListener('click', () => {
    if (blackout) return;
    camOn = !camOn;
    playHorrorTone('static');
    if (btnCamToggle) btnCamToggle.textContent = camOn ? '📺 Monitor: ON' : '📺 Monitor: OFF';
    renderOffice();
  });
  btnDoorL?.addEventListener('click', () => { if (!blackout) { doorL = !doorL; playHorrorTone('slam'); renderOffice(); } });
  btnDoorR?.addEventListener('click', () => { if (!blackout) { doorR = !doorR; playHorrorTone('slam'); renderOffice(); } });
  btnLightL?.addEventListener('click', () => { if (!blackout) { lightL = !lightL; if (lightL) lightR = false; renderOffice(); } });
  btnLightR?.addEventListener('click', () => { if (!blackout) { lightR = !lightR; if (lightR) lightL = false; renderOffice(); } });

  function startShift() {
    running = true;
    blackout = false;
    officeEl?.classList.remove('blackout');
    power = 100;
    elapsedNight = 0;
    doorL = false; doorR = false; lightL = false; lightR = false; camOn = true;
    bots.forEach((b, i) => { b.room = '1A'; b.stepCd = 4.2 + i * 1.3; });
    startOverlay.hidden = true;
    overOverlay.hidden = true;
    if (jumpscareOverlay) jumpscareOverlay.hidden = true;
    renderOffice();
  }

  btnStart?.addEventListener('click', startShift);
  btnAgain?.addEventListener('click', startShift);

  let lastTime = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    if (running) {
      if (glitchTimer > 0) glitchTimer -= dt;
      elapsedNight += dt;
      if (elapsedNight >= 90) {
        finishGameOver(true);
        return;
      }
      if (!blackout) {
        const usage = 1 + (doorL ? 1 : 0) + (doorR ? 1 : 0) + (lightL ? 1 : 0) + (lightR ? 1 : 0) + (camOn ? 1 : 0);
        power -= usage * 0.42 * dt;
        if (power <= 0) {
          power = 0;
          blackout = true;
          doorL = false; doorR = false; lightL = false; lightR = false; camOn = false;
          officeEl?.classList.add('blackout');
          playHorrorTone('slam');
          renderOffice();
          setTimeout(() => {
            if (running && blackout) triggerJumpscare(bots[0], 'Power Outage — BloxBear');
          }, 2200);
          return;
        }

        for (const b of bots) {
          b.stepCd -= dt;
          if (b.stepCd <= 0) {
            b.stepCd = 4.0 + Math.random() * 2.8;
            const idx = b.path.indexOf(b.room);
            if (idx < b.path.length - 1) {
              b.room = b.path[idx + 1];
              if (b.room === '2A' || b.room === '4A' || b.room === 'DOOR_L' || b.room === 'DOOR_R') {
                playHorrorTone('step');
                glitchTimer = 0.28;
              }
            } else {
              const blocked = (b.room === 'DOOR_L' && doorL) || (b.room === 'DOOR_R' && doorR);
              if (blocked) {
                b.room = '1B';
                playHorrorTone('slam');
              } else {
                triggerJumpscare(b, b.name);
                return;
              }
            }
          }
        }
      }
      renderOffice();
    }
  }

  renderOffice();
  requestAnimationFrame(loop);
}
