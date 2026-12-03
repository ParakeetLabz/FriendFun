import {
  requireSession, addCoins, awardXp, recordWorldPlayed, checkAutoBadges, updateChallengeProgress,
} from '../auth.js';
import { sfx, isMuted, toggleMute, onVolumeChange } from '../core/audio.js';
import { CATEGORIES, ELEMENTS, TOOLS, EL_BY_ID, EL_BY_KEY } from './elements.js';
import { SandboxSim } from './sim.js';

const session = requireSession();
if (session) {
  recordWorldPlayed(session.username, 'sandboxels', 'PixelLab: Falling Sand', 'sandboxels.html');
}

const $ = (id) => document.getElementById(id);
const canvas = $('sim-canvas');
const ctx = canvas.getContext('2d', { alpha: false });
const imgData = ctx.createImageData(canvas.width, canvas.height);

const sim = new SandboxSim(canvas.width, canvas.height);
const discKey = session ? `bv_sandbox_disc_${session.username}` : null;
if (discKey) {
  try {
    const saved = JSON.parse(localStorage.getItem(discKey) || '[]');
    if (Array.isArray(saved)) {
      for (const k of saved) {
        if (typeof k === 'string' && EL_BY_KEY[k]) sim.discovered.add(k);
      }
    }
  } catch { /* ignore */ }
}
function persistDiscovered() {
  if (!discKey) return;
  try { localStorage.setItem(discKey, JSON.stringify([...sim.discovered])); } catch { /* ignore */ }
}

let paused = false;
let speed = 1;
let thermalView = false;
let brushRadius = 3;
let activeCat = 'land';
let selectedKey = 'sand';
let selectedIsTool = false;
let sessionCoins = 0;

function syncMuteBtn() {
  const m = isMuted();
  if ($('btn-mute')) $('btn-mute').textContent = m ? '🔇' : '🔊';
}
syncMuteBtn();
onVolumeChange(syncMuteBtn);

function showToast(msg) {
  const el = $('px-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove('show'), 2600);
}

function awardSandboxReward(coins, xp, reason) {
  if (!session) return;
  sessionCoins += coins;
  addCoins(session.username, coins);
  awardXp(session.username, xp);
  updateChallengeProgress(session.username, 'coins_earned', coins);
  checkAutoBadges(session.username, { world: 'sandboxels' });
  if ($('hud-coins')) $('hud-coins').textContent = `+${sessionCoins} DB`;
  if (reason) showToast(`${reason} (+${coins} DB)`);
}

sim.onDiscover = (key) => {
  persistDiscovered();
  const el = EL_BY_KEY[key];
  if ($('hud-discovered')) {
    $('hud-discovered').textContent = `${sim.discovered.size} / ${ELEMENTS.length - 1}`;
  }
  if (el) {
    if (!isMuted()) sfx?.coin?.();
    awardSandboxReward(3, 10, `🔬 Discovered ${el.name}!`);
  }
};

sim.onExplode = () => {
  if (!isMuted()) sfx?.hit?.();
};

function updateSelectionDesc() {
  const descEl = $('selected-desc');
  if (!descEl) return;
  if (selectedIsTool) {
    const t = TOOLS.find((x) => x.key === selectedKey);
    if (t) descEl.innerHTML = `<strong>${t.icon} ${t.name}</strong> — ${t.desc}`;
  } else {
    const el = EL_BY_KEY[selectedKey];
    if (el) descEl.innerHTML = `<strong>${el.name}</strong> — ${el.desc}`;
  }
}

function renderCategories() {
  const wrap = $('cat-tabs');
  if (!wrap) return;
  wrap.innerHTML = '';
  for (const cat of CATEGORIES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'px-btn' + (activeCat === cat.id ? ' active' : '');
    btn.textContent = cat.label;
    btn.onclick = () => {
      activeCat = cat.id;
      renderCategories();
      renderElements();
    };
    wrap.appendChild(btn);
  }
}

function renderElements() {
  const grid = $('elements-grid');
  if (!grid) return;
  grid.innerHTML = '';

  if (activeCat === 'tools') {
    for (const t of TOOLS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'px-el-btn' + (selectedIsTool && selectedKey === t.key ? ' selected' : '');
      const sw = document.createElement('span');
      sw.className = 'px-swatch';
      sw.style.background = `rgb(${t.color.join(',')})`;
      const lbl = document.createElement('span');
      lbl.textContent = `${t.icon} ${t.name}`;
      btn.append(sw, lbl);
      btn.onclick = () => {
        selectedKey = t.key;
        selectedIsTool = true;
        renderElements();
        updateSelectionDesc();
      };
      grid.appendChild(btn);
    }
    return;
  }

  for (const el of ELEMENTS) {
    if (el.id === 0 || el.cat !== activeCat) continue;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'px-el-btn' + (!selectedIsTool && selectedKey === el.key ? ' selected' : '');
    const sw = document.createElement('span');
    sw.className = 'px-swatch';
    sw.style.background = `rgb(${el.color.join(',')})`;
    const lbl = document.createElement('span');
    lbl.textContent = el.name;
    btn.append(sw, lbl);
    btn.onclick = () => {
      selectedKey = el.key;
      selectedIsTool = false;
      renderElements();
      updateSelectionDesc();
    };
    grid.appendChild(btn);
  }
}

// Pointer drawing with line interpolation
let isDrawing = false;
let lastPt = null;

function canvasToGrid(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(((clientX - rect.left) / rect.width) * canvas.width);
  const y = Math.floor(((clientY - rect.top) / rect.height) * canvas.height);
  return {
    x: Math.max(0, Math.min(canvas.width - 1, x)),
    y: Math.max(0, Math.min(canvas.height - 1, y)),
  };
}

function paintLine(p0, p1) {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const steps = Math.max(1, Math.max(Math.abs(dx), Math.abs(dy)));
  for (let s = 0; s <= steps; s++) {
    const x = Math.round(p0.x + (dx * s) / steps);
    const y = Math.round(p0.y + (dy * s) / steps);
    sim.paintBrush(x, y, brushRadius, selectedKey, selectedIsTool);
  }
}

function updateHoverInspector(pt) {
  const insp = $('insp-hover');
  if (!insp || !sim.inBounds(pt.x, pt.y)) return;
  const i = sim.idx(pt.x, pt.y);
  const el = EL_BY_ID[sim.grid[i]] || ELEMENTS[0];
  const temp = Math.round(sim.temp[i]);
  insp.innerHTML = `<strong>${el.name}</strong> • ${temp}°C • (${pt.x}, ${pt.y})`;
}

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  canvas.setPointerCapture?.(e.pointerId);
  isDrawing = true;
  const pt = canvasToGrid(e.clientX, e.clientY);
  lastPt = pt;
  paintLine(pt, pt);
  updateHoverInspector(pt);
});

canvas.addEventListener('pointermove', (e) => {
  const pt = canvasToGrid(e.clientX, e.clientY);
  updateHoverInspector(pt);
  if (!isDrawing) return;
  paintLine(lastPt || pt, pt);
  lastPt = pt;
});

const stopDrawing = () => {
  isDrawing = false;
  lastPt = null;
};
canvas.addEventListener('pointerup', stopDrawing);
canvas.addEventListener('pointercancel', stopDrawing);
canvas.addEventListener('pointerleave', stopDrawing);

// Controls
function togglePause() {
  paused = !paused;
  if ($('btn-play-pause')) $('btn-play-pause').textContent = paused ? '▶️ Play' : '⏸️ Pause';
  if ($('btn-pause')) $('btn-pause').textContent = paused ? '▶️' : '⏸️';
  $('btn-play-pause')?.classList.toggle('active', !paused);
}

$('btn-play-pause')?.addEventListener('click', togglePause);
$('btn-pause')?.addEventListener('click', togglePause);

$('btn-step')?.addEventListener('click', () => {
  if (!paused) togglePause();
  sim.step();
});

$('btn-speed')?.addEventListener('click', () => {
  speed = speed === 1 ? 2 : speed === 2 ? 4 : 1;
  if ($('btn-speed')) $('btn-speed').textContent = `⚡ ${speed}x`;
});

$('btn-thermal')?.addEventListener('click', () => {
  thermalView = !thermalView;
  $('btn-thermal')?.classList.toggle('active', thermalView);
});

$('btn-mute')?.addEventListener('click', () => {
  toggleMute();
  syncMuteBtn();
});

$('btn-clear')?.addEventListener('click', () => {
  sim.clear();
});

$('btn-leave')?.addEventListener('click', () => {
  location.href = 'home.html';
});

document.querySelectorAll('[data-brush]').forEach((btn) => {
  btn.addEventListener('click', () => {
    brushRadius = Number(btn.getAttribute('data-brush')) || 3;
    document.querySelectorAll('[data-brush]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
  });
});

document.querySelectorAll('[data-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const preset = btn.getAttribute('data-preset');
    sim.loadPreset(preset);
    showToast(`Loaded ${btn.textContent.trim()} preset`);
  });
});

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (e.code === 'Space') { e.preventDefault(); togglePause(); }
  else if (e.key === 'h' || e.key === 'H') { thermalView = !thermalView; $('btn-thermal')?.classList.toggle('active', thermalView); }
  else if (e.key === 'm' || e.key === 'M') { toggleMute(); syncMuteBtn(); }
  else if (e.key === 'c' || e.key === 'C') { sim.clear(); }
});

// Boot
renderCategories();
renderElements();
updateSelectionDesc();
sim.loadPreset('volcano');
if ($('hud-discovered')) $('hud-discovered').textContent = `${sim.discovered.size} / ${ELEMENTS.length - 1}`;

// Periodic active play reward every 45s while experimenting
setInterval(() => {
  if (!paused && sim.activeCount > 50 && document.visibilityState === 'visible') {
    awardSandboxReward(4, 15, '');
  }
}, 45000);

let frames = 0;
let lastFpsAt = performance.now();
let currentFps = 60;
let rafId = 0;

function scheduleLoop() {
  if (!rafId && !document.hidden) {
    rafId = requestAnimationFrame(loop);
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  } else {
    frames = 0;
    lastFpsAt = performance.now();
    scheduleLoop();
  }
});

function loop(now) {
  rafId = 0;
  if (document.hidden) return;
  rafId = requestAnimationFrame(loop);

  if (!paused) {
    for (let s = 0; s < speed; s++) {
      sim.step();
    }
  } else if (isDrawing) {
    // Re-count active particles when painting while paused
    let c = 0;
    for (let i = 0; i < sim.size; i++) if (sim.grid[i] !== 0) c++;
    sim.activeCount = c;
  }

  sim.renderToImageData(imgData, thermalView);
  ctx.putImageData(imgData, 0, 0);

  frames++;
  if (now - lastFpsAt >= 500) {
    currentFps = Math.round((frames * 1000) / (now - lastFpsAt));
    frames = 0;
    lastFpsAt = now;
    if ($('hud-particles')) $('hud-particles').textContent = sim.activeCount.toLocaleString();
    if ($('insp-perf')) $('insp-perf').textContent = `${currentFps} FPS • Tick ${sim.tickCount.toLocaleString()}`;
  }
}

scheduleLoop();
