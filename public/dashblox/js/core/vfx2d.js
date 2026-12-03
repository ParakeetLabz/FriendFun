// 2D DOM Juice & VFX helpers (zero Three.js dependencies for 2D/DOM games).
import { getJuiceMultiplier } from '../settings.js';

export const CONFETTI_PALETTE = ['#f43f5e', '#facc15', '#38bdf8', '#4ade80', '#a855f7', '#fb923c'];

let edgeVignetteEl = null;
let edgeVignetteTimer = null;

// Peripheral screen-edge pulse (keeps central playfield 100% unobstructed)
export function flashEdgeVignette(kind = 'boost', intensity = 0.75) {
  if (typeof document === 'undefined') return;
  const mult = getJuiceMultiplier();
  if (mult <= 0) return;

  if (!edgeVignetteEl) {
    edgeVignetteEl = document.createElement('div');
    edgeVignetteEl.id = 'db-edge-vignette';
    edgeVignetteEl.style.cssText = [
      'position:fixed',
      'inset:0',
      'pointer-events:none',
      'z-index:850',
      'opacity:0',
      'transition:opacity 180ms cubic-bezier(0.22,1,0.36,1)',
    ].join(';');
    document.body.appendChild(edgeVignetteEl);
  }

  const colors = {
    boost: 'rgba(0, 212, 255, 0.34)',
    combo: 'rgba(250, 204, 21, 0.32)',
    danger: 'rgba(244, 63, 94, 0.42)',
    win: 'rgba(34, 197, 94, 0.35)',
  };
  const c = colors[kind] || colors.boost;
  const alpha = Math.max(0.15, Math.min(1, intensity * mult));
  edgeVignetteEl.style.boxShadow = `inset 0 0 ${Math.round(70 + 40 * alpha)}px ${c}`;
  edgeVignetteEl.style.opacity = String(alpha);

  clearTimeout(edgeVignetteTimer);
  edgeVignetteTimer = setTimeout(() => {
    if (edgeVignetteEl) edgeVignetteEl.style.opacity = '0';
  }, 150);
}

// 2D DOM Confetti Celebration Burst for Hub / Quest / Shop Claims
export function burstConfetti(originEl = null, { count = 26, spread = 140 } = {}) {
  if (typeof document === 'undefined') return;
  let ox = window.innerWidth * 0.5;
  let oy = window.innerHeight * 0.4;
  if (originEl && typeof originEl.getBoundingClientRect === 'function') {
    const rect = originEl.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      ox = rect.left + rect.width * 0.5;
      oy = rect.top + rect.height * 0.5;
    }
  }

  for (let i = 0; i < count; i++) {
    const chip = document.createElement('span');
    const color = CONFETTI_PALETTE[i % CONFETTI_PALETTE.length];
    const w = 6 + Math.random() * 6;
    const h = 4 + Math.random() * 5;
    const angle = (Math.random() * Math.PI * 2);
    const dist = spread * (0.35 + Math.random() * 0.85);
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist - 40 + Math.random() * 80;
    const rot = (Math.random() - 0.5) * 720;

    chip.style.cssText = [
      'position:fixed',
      `left:${ox}px`,
      `top:${oy}px`,
      `width:${w}px`,
      `height:${h}px`,
      `background:${color}`,
      'border-radius:2px',
      'pointer-events:none',
      'z-index:9999',
    ].join(';');
    document.body.appendChild(chip);

    const dur = 650 + Math.random() * 450;
    if (typeof chip.animate === 'function') {
      const anim = chip.animate([
        { opacity: 1, transform: 'translate(-50%, -50%) scale(0.7) rotate(0deg)' },
        { opacity: 1, transform: `translate(calc(-50% + ${dx * 0.7}px), calc(-50% + ${dy * 0.6}px)) scale(1.1) rotate(${rot * 0.5}deg)`, offset: 0.45 },
        { opacity: 0, transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy + 90}px)) scale(0.8) rotate(${rot}deg)` },
      ], { duration: dur, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
      anim.onfinish = () => chip.remove();
    } else {
      setTimeout(() => chip.remove(), dur);
    }
  }
}

export function resizeCanvas2D(canvas, logicalW, logicalH, maxDpr = 2) {
  if (!canvas || !logicalW || !logicalH) return 1;
  const dpr = Math.min(Math.max(1, window.devicePixelRatio || 1), maxDpr);
  const targetW = Math.round(logicalW * dpr);
  const targetH = Math.round(logicalH * dpr);
  if (canvas.width !== targetW) canvas.width = targetW;
  if (canvas.height !== targetH) canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return dpr;
}
