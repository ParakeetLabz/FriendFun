// Pixel Bowl: Retro Gridiron — Retro 16-bit Football Passing, Juking, Downs & Upgrades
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

const user = requireSession();
if (user) {
  const displayName = user.displayName || user.username;
  const canvas = document.getElementById('rb-canvas');
  const ctx = canvas.getContext('2d');

  const hudMatch = document.getElementById('hud-match');
  const hudCc = document.getElementById('hud-cc');
  const hudDb = document.getElementById('hud-db');
  const hudQtr = document.getElementById('hud-qtr');
  const hudClk = document.getElementById('hud-clk');
  const sbEl = document.getElementById('rb-scoreboard');
  const toastsEl = document.getElementById('rb-toasts');
  const startOverlay = document.getElementById('start-overlay');
  const overOverlay = document.getElementById('over-overlay');
  const overTitle = document.getElementById('over-title');
  const overDesc = document.getElementById('over-desc');
  const btnStart = document.getElementById('btn-start');
  const btnAgain = document.getElementById('btn-again');
  const btnMute = document.getElementById('btn-mute');
  const btnSnap = document.getElementById('btn-snap');
  const btnFg = document.getElementById('btn-fg');
  const btnXp = document.getElementById('btn-xp');
  const btn2pt = document.getElementById('btn-2pt');
  const btnUpgQb = document.getElementById('btn-upg-qb');
  const btnUpgWr = document.getElementById('btn-upg-wr');

  function showToast(text) {
    if (!toastsEl) return;
    const el = document.createElement('div');
    el.className = 'rb-toast';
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
    if (!muted && running) startRetroArcadeMusic(160);
  });

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  // Football Game State (100-yard field: 0 = Own Goal, 100 = Enemy Goal)
  let running = false;
  let phase = 'pre_snap'; // 'pre_snap' | 'live' | 'ball_air' | 'pat_choice' | 'over'
  let homeScore = 0;
  let awayScore = 0;
  let qtr = 1;
  let qtrClock = 45;
  let down = 1;
  let yardsToGo = 10;
  let ballYard = 25;
  let coachCredits = 2;
  let earnedDb = 0;
  let qbArmBonus = 0;
  let wrSpeedBonus = 0;

  let qb = null;
  let receivers = [];
  let defenders = [];
  let ball = null;
  let carrier = null;
  let playTimer = 0;

  // Dragging to pass
  let dragging = false;
  let dragStart = null;
  let dragCur = null;
  const keys = new Set();

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (!running) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (phase === 'pre_snap') snapBall();
      else if (phase === 'live' && carrier) {
        // Dive forward!
        carrier.yard += 2.2;
        showToast('💨 DIVE!');
      }
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  canvas.addEventListener('pointerdown', (e) => {
    if (!running || phase !== 'live' || carrier !== qb) return;
    dragging = true;
    dragStart = { x: e.clientX, y: e.clientY };
    dragCur = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    dragCur = { x: e.clientX, y: e.clientY };
  });
  window.addEventListener('pointerup', () => {
    if (!dragging || !running || phase !== 'live' || carrier !== qb) { dragging = false; return; }
    dragging = false;
    const dx = dragStart.x - dragCur.x;
    const dy = dragStart.y - dragCur.y;
    const pull = Math.hypot(dx, dy);
    if (pull < 18) return;
    const power = Math.min(34, 14 + pull * 0.12 + qbArmBonus * 2);
    const ang = Math.atan2(dy, dx);
    // Launch pass in yard/lane space
    ball = {
      yard: qb.yard,
      lane: qb.lane,
      vx: Math.cos(ang) * power * 1.45,
      vy: Math.sin(ang) * power * 0.95,
      airTime: 0.72,
      z: 6,
    };
    carrier = null;
    phase = 'ball_air';
    sfx.coin?.();
  });

  function setupPlay() {
    phase = 'pre_snap';
    playTimer = 0;
    ball = null;
    qb = { yard: Math.max(2, ballYard - 3), lane: 0.5, isQb: true };
    carrier = qb;
    receivers = [
      { yard: ballYard, lane: 0.2, routeY: -0.04, spd: 12.5 + wrSpeedBonus, name: 'WR1' },
      { yard: ballYard, lane: 0.8, routeY: 0.04, spd: 12.0 + wrSpeedBonus, name: 'WR2' },
      { yard: ballYard - 1, lane: 0.36, routeY: 0.02, spd: 10.8 + wrSpeedBonus, name: 'TE' },
    ];
    defenders = [
      { yard: Math.min(99, ballYard + 6), lane: 0.22, spd: 9.8 },
      { yard: Math.min(99, ballYard + 7), lane: 0.78, spd: 9.8 },
      { yard: Math.min(99, ballYard + 5), lane: 0.45, spd: 9.4 },
      { yard: Math.min(99, ballYard + 14), lane: 0.5, spd: 10.4 },
    ];
    updateHud();
  }

  function snapBall() {
    if (!running || phase !== 'pre_snap') return;
    phase = 'live';
    updateHud();
  }

  function endPlay(newYard, reason = '') {
    const gained = Math.round(newYard - ballYard);
    if (newYard >= 100) {
      homeScore += 6;
      coachCredits += 2;
      earnedDb += 15;
      addCoins(user.username, 15, { source: 'retrobowl_td' });
      sfx.win?.();
      hapticPattern?.([40, 30, 60]);
      showToast('🎉 TOUCHDOWN! (+6 PTS • +15 DB)');
      phase = 'pat_choice';
      updateHud();
      return;
    }
    ballYard = Math.max(5, Math.min(99, Math.round(newYard)));
    yardsToGo -= gained;
    if (yardsToGo <= 0) {
      down = 1;
      yardsToGo = Math.min(10, 100 - ballYard);
      showToast(`📏 FIRST DOWN! (+${gained} yds)`);
    } else {
      down++;
      if (reason) showToast(reason);
      if (down > 4) {
        // Turnover on downs: away team simulates a drive
        const awayPts = Math.random() < 0.45 ? 7 : (Math.random() < 0.5 ? 3 : 0);
        awayScore += awayPts;
        showToast(awayPts ? `Turnover on downs! Rivals score ${awayPts}.` : 'Turnover on downs! Defense holds!');
        down = 1;
        yardsToGo = 10;
        ballYard = 25;
      }
    }
    setupPlay();
  }

  function startMatch() {
    running = true;
    homeScore = 0;
    awayScore = 0;
    qtr = 1;
    qtrClock = 45;
    down = 1;
    yardsToGo = 10;
    ballYard = 25;
    earnedDb = 0;
    startOverlay.hidden = true;
    overOverlay.hidden = true;
    setupPlay();
    startRetroArcadeMusic(160);
  }

  function finishGame() {
    running = false;
    phase = 'over';
    stopRetroArcadeMusic();
    const won = homeScore >= awayScore;
    const bonusDb = won ? 35 : 10;
    earnedDb += bonusDb;
    addCoins(user.username, bonusDb, { source: 'retrobowl' });
    awardXp(user.username, won ? 60 : 25);
    recordWorldPlayed(user.username, 'retrobowl');
    updateChallengeProgress(user.username, 'retrobowl', 1);
    checkAutoBadges(user.username, { coins: getCoins(user.username) });
    const score = homeScore * 100 + (won ? 500 : 0);
    if (score > 0) submitLeaderboardScore('retrobowl', score, user.username, displayName).catch(() => {});

    if (overTitle) overTitle.textContent = won ? '🏆 PIXEL BOWL VICTORY!' : '📣 FINAL WHISTLE';
    if (overDesc) overDesc.textContent = `Final Score: DashBlox ${homeScore} – ${awayScore} Rivals! Earned +${earnedDb} DB!`;
    overOverlay.hidden = false;
    updateHud();
  }

  btnStart?.addEventListener('click', startMatch);
  btnAgain?.addEventListener('click', startMatch);
  btnSnap?.addEventListener('click', snapBall);

  btnFg?.addEventListener('click', () => {
    if (!running || phase !== 'pre_snap') return;
    if (ballYard >= 55) {
      homeScore += 3;
      earnedDb += 6;
      addCoins(user.username, 6, { source: 'retrobowl_fg' });
      showToast('🥅 FIELD GOAL IS GOOD! (+3 PTS)');
    } else {
      showToast('🥅 Field Goal missed short!');
    }
    down = 1;
    yardsToGo = 10;
    ballYard = 25;
    setupPlay();
  });

  btnXp?.addEventListener('click', () => {
    if (phase !== 'pat_choice') return;
    homeScore += 1;
    showToast('🥅 Extra Point GOOD! (+1)');
    down = 1;
    yardsToGo = 10;
    ballYard = 25;
    setupPlay();
  });

  btn2pt?.addEventListener('click', () => {
    if (phase !== 'pat_choice') return;
    if (Math.random() < 0.65) {
      homeScore += 2;
      showToast('🔥 2-PT CONVERSION GOOD! (+2)');
    } else {
      showToast('❌ 2-Pt Attempt Stopped!');
    }
    down = 1;
    yardsToGo = 10;
    ballYard = 25;
    setupPlay();
  });

  btnUpgQb?.addEventListener('click', () => {
    if (coachCredits < 2) { showToast('Need 2 Coach Credits!'); return; }
    coachCredits -= 2;
    qbArmBonus++;
    showToast('💪 QB Arm Strength Upgraded!');
    updateHud();
  });

  btnUpgWr?.addEventListener('click', () => {
    if (coachCredits < 2) { showToast('Need 2 Coach Credits!'); return; }
    coachCredits -= 2;
    wrSpeedBonus += 1.4;
    showToast('⚡ Receiver Speed Upgraded!');
    updateHud();
  });

  function updateHud() {
    if (hudMatch) hudMatch.textContent = `DASH ${homeScore} - ${awayScore} RIVALS`;
    if (hudCc) hudCc.textContent = `${coachCredits} CC`;
    if (hudDb) hudDb.textContent = `+${earnedDb} DB`;
    if (hudQtr) hudQtr.textContent = `QTR ${qtr}`;
    if (hudClk) {
      const s = Math.max(0, Math.ceil(qtrClock));
      hudClk.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    }
    if (sbEl) {
      const ord = ['1ST', '2ND', '3RD', '4TH'][Math.min(3, down - 1)];
      const posTxt = ballYard <= 50 ? `OWN ${ballYard}` : `OPP ${100 - ballYard}`;
      sbEl.textContent = `${ord} & ${Math.max(1, yardsToGo)} • BALL ON ${posTxt}`;
    }
    if (btnSnap) btnSnap.hidden = phase !== 'pre_snap';
    if (btnFg) btnFg.hidden = !(phase === 'pre_snap' && down === 4 && ballYard >= 55);
    if (btnXp) btnXp.hidden = phase !== 'pat_choice';
    if (btn2pt) btn2pt.hidden = phase !== 'pat_choice';
  }

  function stepPlay(dt) {
    qtrClock -= dt;
    if (qtrClock <= 0) {
      if (qtr < 4) {
        qtr++;
        qtrClock = 45;
        if (qtr === 3) {
          const awayPts = Math.random() < 0.55 ? 7 : 3;
          awayScore += awayPts;
          showToast(`Halftime! Rivals drive for ${awayPts} pts.`);
        } else {
          showToast(`⏱️ Quarter ${qtr}!`);
        }
      } else {
        finishGame();
        return;
      }
    }

    if (phase === 'live') {
      playTimer += dt;
      // Receivers run routes downfield
      for (const r of receivers) {
        if (carrier === r) continue;
        r.yard = Math.min(102, r.yard + r.spd * dt);
        r.lane = Math.max(0.1, Math.min(0.9, r.lane + r.routeY * dt));
      }
      // Carrier movement (W/S juke; auto-run forward if receiver caught ball, or D/Right to scramble with QB)
      if (carrier) {
        const dy = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
        carrier.lane = Math.max(0.08, Math.min(0.92, carrier.lane + dy * 0.42 * dt));
        if (carrier !== qb || keys.has('KeyD') || keys.has('ArrowRight')) {
          carrier.yard += (carrier === qb ? 9.5 : carrier.spd) * dt;
          if (carrier.yard >= 100) {
            endPlay(100);
            return;
          }
        }
      }
      // Defenders pursue ball carrier or receivers
      for (const d of defenders) {
        const target = carrier || receivers[0];
        const dx = target.yard - d.yard;
        const dl = (target.lane - d.lane) * 45;
        const dist = Math.hypot(dx, dl) || 1;
        d.yard += (dx / dist) * d.spd * dt;
        d.lane += ((dl / dist) * d.spd * dt) / 45;
        if (carrier && Math.hypot(carrier.yard - d.yard, (carrier.lane - d.lane) * 40) < 1.9) {
          endPlay(carrier.yard, carrier === qb ? '💥 SACKED!' : `💥 Tackled (${Math.round(carrier.yard - ballYard)} yds)`);
          return;
        }
      }
    } else if (phase === 'ball_air' && ball) {
      ball.yard += ball.vx * dt;
      ball.lane += (ball.vy * dt) / 45;
      ball.airTime -= dt;
      ball.z = Math.sin(Math.max(0, ball.airTime / 0.72) * Math.PI) * 28;
      // Check catch
      for (const r of receivers) {
        if (Math.hypot(ball.yard - r.yard, (ball.lane - r.lane) * 42) < 3.6) {
          carrier = r;
          phase = 'live';
          ball = null;
          showToast(`🙌 CAUGHT by ${r.name}!`);
          return;
        }
      }
      if (ball.airTime <= 0 || ball.yard > 103 || ball.lane < 0 || ball.lane > 1) {
        ball = null;
        endPlay(ballYard, '🏈 Incomplete Pass!');
      }
    }
  }

  function render() {
    const W = canvas.width;
    const H = canvas.height;
    ctx.fillStyle = '#0f291e';
    ctx.fillRect(0, 0, W, H);

    const viewStartYard = Math.max(0, Math.min(72, ballYard - 12));
    const pxPerYard = W / 32;
    const topY = H * 0.22;
    const fieldH = H * 0.58;

    const toX = (yard) => (yard - viewStartYard) * pxPerYard;
    const toY = (lane) => topY + lane * fieldH;

    // Alternating turf stripes + End zones
    for (let y = 0; y <= 110; y += 5) {
      const sx = toX(y);
      const sw = 5 * pxPerYard;
      if (y >= 100) ctx.fillStyle = '#dc2626';
      else if (y < 0) ctx.fillStyle = '#2563eb';
      else ctx.fillStyle = (y / 5) % 2 === 0 ? '#15803d' : '#166534';
      ctx.fillRect(sx, topY, sw + 1, fieldH);
    }

    // Yard lines & numbers
    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = 2;
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '800 14px monospace';
    ctx.textAlign = 'center';
    for (let y = 0; y <= 100; y += 5) {
      const x = toX(y);
      ctx.beginPath();
      ctx.moveTo(x, topY);
      ctx.lineTo(x, topY + fieldH);
      ctx.stroke();
      if (y % 10 === 0 && y > 0 && y < 100) {
        const label = y <= 50 ? y : 100 - y;
        ctx.fillText(String(label), x, topY + 20);
        ctx.fillText(String(label), x, topY + fieldH - 10);
      }
    }

    // Line of scrimmage (blue) & 1st down line (yellow)
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(toX(ballYard), topY); ctx.lineTo(toX(ballYard), topY + fieldH); ctx.stroke();

    ctx.strokeStyle = '#facc15';
    ctx.beginPath(); ctx.moveTo(toX(Math.min(100, ballYard + yardsToGo)), topY); ctx.lineTo(toX(Math.min(100, ballYard + yardsToGo)), topY + fieldH); ctx.stroke();

    // Passing arc preview while dragging
    if (dragging && qb && dragStart && dragCur) {
      const dx = dragStart.x - dragCur.x;
      const dy = dragStart.y - dragCur.y;
      const pull = Math.hypot(dx, dy);
      if (pull >= 18) {
        const power = Math.min(34, 14 + pull * 0.12 + qbArmBonus * 2);
        const ang = Math.atan2(dy, dx);
        ctx.fillStyle = '#fde047';
        for (let i = 1; i <= 8; i++) {
          const t = i * 0.085;
          const py = qb.yard + Math.cos(ang) * power * 1.45 * t;
          const pl = qb.lane + (Math.sin(ang) * power * 0.95 * t) / 45;
          ctx.beginPath();
          ctx.arc(toX(py), toY(pl), 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Pixel Players
    const drawUnit = (u, color, label = '') => {
      if (!u) return;
      const ux = toX(u.yard);
      const uy = toY(u.lane);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(ux - 9, uy + 8, 18, 5);
      ctx.fillStyle = color;
      ctx.fillRect(ux - 9, uy - 10, 18, 18);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ux - 5, uy - 15, 10, 7);
      if (label) {
        ctx.fillStyle = '#fde047';
        ctx.font = '700 11px monospace';
        ctx.fillText(label, ux, uy - 20);
      }
    };

    if (qb) drawUnit(qb, '#38bdf8', carrier === qb ? 'QB 🏈' : 'QB');
    for (const r of receivers) drawUnit(r, '#22d3ee', carrier === r ? `${r.name} 🏈` : r.name);
    for (const d of defenders) drawUnit(d, '#ef4444');

    if (ball) {
      ctx.fillStyle = '#92400e';
      ctx.beginPath();
      ctx.ellipse(toX(ball.yard), toY(ball.lane) - ball.z, 8, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  let lastTime = performance.now();
  let hudTick = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    if (running) {
      stepPlay(dt);
      hudTick += dt;
      if (hudTick >= 0.4) {
        hudTick = 0;
        updateHud();
      }
    }
    render();
  }

  setupPlay();
  requestAnimationFrame(loop);
  window.addEventListener('pagehide', stopRetroArcadeMusic);
}
