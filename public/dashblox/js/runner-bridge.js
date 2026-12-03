import { getSession, getCoins, addCoins, recordWorldPlayed, completeStarterStep } from './auth.js';
import { createMultiplayer } from './multiplayer.js';
import { submitLeaderboardScore } from './supabase.js';

const session = getSession();
const walletEl = document.getElementById('db-wallet');
const coinsEl = document.getElementById('db-coins');
const rewardEl = document.getElementById('db-reward-msg');

if (session) {
  recordWorldPlayed(session.username, 'runner', 'Neon Pulse Runner', 'runner.html');
}

const mp = session ? createMultiplayer({
  roomId: 'neon-pulse-runner',
  scene: null,
  session,
}) : null;

window.onRunnerTick = (dt, px, py, score, cores) => {
  mp?.update(dt, { x: px, y: py, z: 0 }, 0, 'walk', 10, cores || 0, Math.floor(score || 0));
};

window.addEventListener('dashblox:match-start', () => {
  document.getElementById('btn-play')?.click();
});
window.addEventListener('dashblox:coop-boost', () => {
  refreshCoins();
});

window.drawRunnerRemotes = (ctx) => {
  if (!mp) return;
  for (const r of mp.remotes.values()) {
    const rx = r.targetPos.x || 150;
    const ry = r.targetPos.y || 200;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = r.color || '#00f3ff';
    ctx.shadowColor = r.color || '#00f3ff';
    ctx.shadowBlur = 12;
    ctx.fillRect(rx, ry, 36, 44);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 12px Orbitron, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(r.displayName || r.username || 'Runner', rx + 18, ry - 10);
    ctx.restore();
  }
};

function refreshCoins() {
  if (!session) return;
  walletEl.hidden = false;
  coinsEl.textContent = getCoins(session.username);
}
refreshCoins();

window.onRunnerGameOver = (score, cores, timeSec) => {
  if (!session) {
    rewardEl.textContent = '';
    return;
  }
  const finalScore = Math.floor(score || 0);
  completeStarterStep(session.username, 'play_game');
  submitLeaderboardScore('runner', finalScore, Number((timeSec || 0).toFixed(2)), session);
  mp?.update(0.1, { x: 0, y: 0, z: 0 }, 0, 'idle', 0, cores || 0, finalScore);
  if (finalScore >= 1200) {
    mp?.announceActivity?.(`${session.displayName} scored ${finalScore.toLocaleString()} pts in Neon Pulse Runner!`, '⚡');
  }
  const earned = finalScore >= 150 ? Math.min(50, Math.floor(finalScore / 250) + 1) : 0;
  if (earned > 0) {
    addCoins(session.username, earned);
    refreshCoins();
    rewardEl.textContent = `+${earned} DashBitz earned!`;
  } else {
    rewardEl.textContent = '';
  }
};
