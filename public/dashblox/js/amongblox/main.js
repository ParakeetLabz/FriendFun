// Among Blox: Space Impostor — Top-Down Spaceship Social Deduction & Tasks
import { requireSession, recordWorldPlayed, addCoins, awardXp } from '../auth.js';
import { createMultiplayer } from '../core/multiplayer.js';
import { submitLeaderboardScore } from '../supabase.js';
import { sfx, hapticPattern, toggleMute, isMuted } from '../core/audio.js';

const ROOMS = [
  { name: 'CAFETERIA', x: 0, y: 0, w: 320, h: 260, color: '#1e293b' },
  { name: 'MEDBAY', x: -360, y: 0, w: 220, h: 200, color: '#0f2937' },
  { name: 'NAVIGATION', x: 360, y: 0, w: 220, h: 200, color: '#172554' },
  { name: 'ENGINE', x: 0, y: -300, w: 240, h: 180, color: '#27272a' },
  { name: 'ELECTRICAL', x: 0, y: 300, w: 240, h: 180, color: '#292524' },
];

const VENTS = [
  { x: -360, y: -50 },
  { x: 0, y: 320 },
  { x: 360, y: -50 },
];

const TASK_SPOTS = [
  { name: 'Scan MedBay', x: -360, y: 40, done: false },
  { name: 'Fix Wiring', x: 0, y: 310, done: false },
  { name: 'Refuel Engine', x: 0, y: -310, done: false },
  { name: 'Chart Course', x: 360, y: 40, done: false },
];

const user = requireSession();
if (user) {
  const displayName = user.displayName || user.username;
  const canvas = document.getElementById('ab-canvas');
  const ctx = canvas.getContext('2d');
  const hudRole = document.getElementById('hud-role');
  const hudTasks = document.getElementById('hud-tasks');
  const hudRoom = document.getElementById('hud-room');
  const btnUse = document.getElementById('btn-use');
  const btnReport = document.getElementById('btn-report');
  const btnKill = document.getElementById('btn-kill');
  const btnVent = document.getElementById('btn-vent');
  const btnMute = document.getElementById('btn-mute');
  const startOverlay = document.getElementById('start-overlay');
  const meetingOverlay = document.getElementById('meeting-overlay');
  const meetingDesc = document.getElementById('meeting-desc');
  const voteGrid = document.getElementById('vote-grid');
  const btnSkipVote = document.getElementById('btn-skip-vote');
  const overOverlay = document.getElementById('over-overlay');
  const overTitle = document.getElementById('over-title');
  const overDesc = document.getElementById('over-desc');
  const btnStart = document.getElementById('btn-start');
  const btnAgain = document.getElementById('btn-again');

  btnMute?.addEventListener('click', () => {
    toggleMute();
    if (btnMute) btnMute.textContent = isMuted() ? '🔇' : '🔊';
  });

  createMultiplayer({ roomId: 'amongblox', session: user, enableSocialHud: true });

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  let selectedRolePref = 'random';
  document.querySelectorAll('.ab-role-btn').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('.ab-role-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      selectedRolePref = b.getAttribute('data-role') || 'random';
    });
  });

  const keys = new Set();
  let running = false;
  let inMeeting = false;
  let crew = [];
  let bodies = [];
  let tasks = [];
  let myIsImpostor = false;
  let killCd = 0;

  function updateHud() {
    const me = crew[0];
    if (!me) return;
    const aliveCnt = crew.filter((c) => c.alive).length;
    const doneTasks = tasks.filter((t) => t.done).length;
    if (hudRole) {
      hudRole.textContent = myIsImpostor ? '🔪 IMPOSTOR' : '🧑‍🚀 CREWMATE';
      hudRole.style.color = myIsImpostor ? '#ef4444' : '#38bdf8';
    }
    if (hudTasks) hudTasks.textContent = `TASKS: ${doneTasks}/${tasks.length} • ALIVE: ${aliveCnt}`;
    if (btnKill) btnKill.hidden = !myIsImpostor;
    if (btnVent) btnVent.hidden = !myIsImpostor;

    let roomName = 'CORRIDOR';
    for (const r of ROOMS) {
      if (Math.abs(me.x - r.x) < r.w / 2 && Math.abs(me.y - r.y) < r.h / 2) {
        roomName = r.name;
        break;
      }
    }
    if (hudRoom) hudRoom.textContent = roomName;
  }

  function startMatch() {
    running = true;
    inMeeting = false;
    bodies = [];
    tasks = TASK_SPOTS.map((t) => ({ ...t, done: false }));
    myIsImpostor = selectedRolePref === 'impostor' ? true : (selectedRolePref === 'crew' ? false : Math.random() < 0.45);
    const botColors = ['#ef4444', '#22c55e', '#facc15', '#ec4899', '#a855f7'];
    const botNames = ['Red', 'Lime', 'Yellow', 'Pink', 'Purple'];
    const impBotIdx = myIsImpostor ? -1 : (1 + Math.floor(Math.random() * 5));

    crew = [
      { name: displayName, color: '#38bdf8', x: 0, y: 40, alive: true, isBot: false, impostor: myIsImpostor, tx: 0, ty: 0, cd: 0 },
      ...botNames.map((nm, i) => ({
        name: nm,
        color: botColors[i],
        x: (i - 2) * 42,
        y: -40 + (i % 2) * 70,
        alive: true,
        isBot: true,
        impostor: i + 1 === impBotIdx,
        tx: (Math.random() - 0.5) * 400,
        ty: (Math.random() - 0.5) * 300,
        cd: 4 + Math.random() * 4,
      })),
    ];
    killCd = 3;
    startOverlay.hidden = true;
    meetingOverlay.hidden = true;
    overOverlay.hidden = true;
    updateHud();
  }

  function endMatch(won, reason) {
    running = false;
    inMeeting = false;
    meetingOverlay.hidden = true;
    const db = won ? 85 : 15;
    addCoins(user.username, db, { source: 'amongblox' });
    awardXp(user.username, won ? 65 : 20);
    recordWorldPlayed(user.username, 'amongblox');
    if (won) {
      sfx.win?.();
      submitLeaderboardScore('amongblox', 1200, user.username, displayName).catch(() => {});
    } else {
      hapticPattern?.([50, 30, 50]);
    }
    if (overTitle) {
      overTitle.textContent = won ? '🏆 VICTORY!' : '💀 DEFEAT!';
      overTitle.style.color = won ? '#4ade80' : '#ef4444';
    }
    if (overDesc) overDesc.textContent = `${reason} (+${db} DB)`;
    overOverlay.hidden = false;
  }

  function checkWinConditions() {
    if (!running) return;
    const aliveCrew = crew.filter((c) => c.alive && !c.impostor).length;
    const aliveImp = crew.filter((c) => c.alive && c.impostor).length;
    const doneTasks = tasks.filter((t) => t.done).length;
    if (aliveImp === 0) {
      endMatch(!myIsImpostor, 'The Impostor was ejected!');
    } else if (doneTasks >= tasks.length) {
      endMatch(!myIsImpostor, 'All spaceship tasks completed!');
    } else if (aliveImp >= aliveCrew) {
      endMatch(myIsImpostor, 'The Impostor overtook the ship!');
    } else if (!crew[0].alive) {
      endMatch(false, 'You were eliminated by the Impostor!');
    }
  }

  function callMeeting(reason) {
    if (!running || inMeeting) return;
    inMeeting = true;
    bodies = [];
    sfx.checkpoint?.();
    if (meetingDesc) meetingDesc.textContent = `${reason} Who is SUS?`;
    if (voteGrid) {
      voteGrid.innerHTML = '';
      crew.filter((c) => c.alive).forEach((c) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-ghost';
        b.style.borderColor = c.color;
        b.textContent = `${c.name}`;
        b.addEventListener('click', () => resolveVote(c));
        voteGrid.appendChild(b);
      });
    }
    meetingOverlay.hidden = false;
  }

  function resolveVote(target) {
    inMeeting = false;
    meetingOverlay.hidden = true;
    if (target) {
      target.alive = false;
      if (target.impostor) {
        checkWinConditions();
        return;
      }
    }
    // Reset positions to Cafeteria
    crew.forEach((c, i) => {
      if (c.alive) {
        c.x = (i - 2) * 35;
        c.y = 20;
      }
    });
    updateHud();
    checkWinConditions();
  }

  btnSkipVote?.addEventListener('click', () => resolveVote(null));

  function doUseOrTask() {
    if (!running || inMeeting) return;
    const me = crew[0];
    // Cafeteria Emergency Button
    if (Math.hypot(me.x, me.y) < 42) {
      callMeeting('Emergency Button pressed!');
      return;
    }
    if (!myIsImpostor) {
      for (const t of tasks) {
        if (!t.done && Math.hypot(me.x - t.x, me.y - t.y) < 55) {
          t.done = true;
          sfx.coin?.();
          updateHud();
          checkWinConditions();
          return;
        }
      }
    }
  }

  function doReport() {
    if (!running || inMeeting) return;
    const me = crew[0];
    const nearBody = bodies.find((b) => Math.hypot(me.x - b.x, me.y - b.y) < 95);
    if (nearBody) callMeeting(`Dead body (${nearBody.name}) reported!`);
  }

  function doKill() {
    if (!running || inMeeting || !myIsImpostor || killCd > 0) return;
    const me = crew[0];
    const target = crew.find((c) => c.alive && !c.impostor && Math.hypot(me.x - c.x, me.y - c.y) < 72);
    if (target) {
      target.alive = false;
      bodies.push({ x: target.x, y: target.y, color: target.color, name: target.name });
      killCd = 4.5;
      sfx.win?.();
      updateHud();
      checkWinConditions();
    }
  }

  function doVent() {
    if (!running || inMeeting || !myIsImpostor) return;
    const me = crew[0];
    const idx = VENTS.findIndex((v) => Math.hypot(me.x - v.x, me.y - v.y) < 60);
    if (idx >= 0) {
      const next = VENTS[(idx + 1) % VENTS.length];
      me.x = next.x;
      me.y = next.y;
      sfx.checkpoint?.();
      updateHud();
    }
  }

  btnUse?.addEventListener('click', doUseOrTask);
  btnReport?.addEventListener('click', doReport);
  btnKill?.addEventListener('click', doKill);
  btnVent?.addEventListener('click', doVent);
  btnStart?.addEventListener('click', startMatch);
  btnAgain?.addEventListener('click', startMatch);

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (!running || inMeeting) return;
    if (e.code === 'KeyE') doUseOrTask();
    if (e.code === 'KeyR') doReport();
    if (e.code === 'KeyK' || e.code === 'KeyF') doKill();
    if (e.code === 'KeyV') doVent();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  function clampToShip(p) {
    p.x = Math.max(-440, Math.min(440, p.x));
    p.y = Math.max(-365, Math.min(365, p.y));
  }

  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0.001, (loop.last ? (now - loop.last) / 1000 : 0.016)));
    loop.last = now;
    const W = canvas.width;
    const H = canvas.height;

    if (running && !inMeeting) {
      if (killCd > 0) killCd -= dt;
      const me = crew[0];
      const mx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const my = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
      if (mx || my) {
        const len = Math.hypot(mx, my);
        me.x += (mx / len) * 210 * dt;
        me.y += (my / len) * 210 * dt;
        clampToShip(me);
        updateHud();
      }

      // Bot AI
      for (const b of crew) {
        if (!b.isBot || !b.alive) continue;
        const dist = Math.hypot(b.tx - b.x, b.ty - b.y);
        if (dist < 18) {
          const r = ROOMS[Math.floor(Math.random() * ROOMS.length)];
          b.tx = r.x + (Math.random() - 0.5) * (r.w * 0.6);
          b.ty = r.y + (Math.random() - 0.5) * (r.h * 0.6);
        } else {
          b.x += ((b.tx - b.x) / dist) * 125 * dt;
          b.y += ((b.ty - b.y) / dist) * 125 * dt;
          clampToShip(b);
        }
        if (b.impostor) {
          b.cd -= dt;
          if (b.cd <= 0) {
            const victim = crew.find((c) => c.alive && !c.impostor && Math.hypot(b.x - c.x, b.y - c.y) < 55);
            if (victim) {
              victim.alive = false;
              bodies.push({ x: victim.x, y: victim.y, color: victim.color, name: victim.name });
              b.cd = 9.5;
              checkWinConditions();
            }
          }
        }
      }
    }

    // Draw Spaceship
    ctx.fillStyle = '#030712';
    ctx.fillRect(0, 0, W, H);
    // Starfield
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let i = 0; i < 40; i++) {
      ctx.fillRect(((i * 197) % W), ((i * 113) % H), 2, 2);
    }

    const camX = crew[0] ? crew[0].x : 0;
    const camY = crew[0] ? crew[0].y : 0;
    ctx.save();
    ctx.translate(W / 2 - camX, H / 2 - camY);

    // Corridors
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-360, -45, 720, 90);
    ctx.fillRect(-45, -300, 90, 600);

    // Rooms
    for (const r of ROOMS) {
      ctx.fillStyle = r.color;
      ctx.fillRect(r.x - r.w / 2, r.y - r.h / 2, r.w, r.h);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 4;
      ctx.strokeRect(r.x - r.w / 2, r.y - r.h / 2, r.w, r.h);
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.font = '800 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(r.name, r.x, r.y - r.h / 2 + 22);
    }

    // Cafeteria Emergency Button
    ctx.fillStyle = '#dc2626';
    ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 3; ctx.stroke();

    // Vents
    for (const v of VENTS) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(v.x - 16, v.y - 12, 32, 24);
      ctx.strokeStyle = '#64748b';
      ctx.strokeRect(v.x - 16, v.y - 12, 32, 24);
    }

    // Tasks
    for (const t of tasks) {
      ctx.fillStyle = t.done ? '#22c55e' : '#fde047';
      ctx.beginPath(); ctx.arc(t.x, t.y, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.fillText(t.done ? '✓' : t.name, t.x, t.y - 18);
    }

    // Fallen Bodies
    for (const bd of bodies) {
      ctx.fillStyle = bd.color;
      ctx.fillRect(bd.x - 14, bd.y - 8, 28, 16);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(bd.x - 2, bd.y - 14, 5, 10);
    }

    // Crewmates
    for (const c of crew) {
      if (!c.alive) continue;
      // Backpack
      ctx.fillStyle = c.color;
      ctx.fillRect(c.x - 18, c.y - 10, 8, 20);
      // Bean Body
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(c.x - 13, c.y - 18, 26, 34, 10) : ctx.rect(c.x - 13, c.y - 18, 26, 34);
      ctx.fill();
      // Visor
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(c.x - 2, c.y - 13, 14, 10);
      // Name
      ctx.fillStyle = c.impostor && myIsImpostor ? '#ef4444' : '#f8fafc';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(c.name, c.x, c.y - 24);
    }

    ctx.restore();
  }

  requestAnimationFrame(loop);
}
