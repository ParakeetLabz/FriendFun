// Shared DashBlox Touch Controls — D-Pad / Joystick & Action Button Clusters.

export function isTouchDevice() {
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    (navigator.maxTouchPoints || 0) > 0 ||
    window.matchMedia?.('(pointer: coarse)')?.matches === true
  );
}

const VARIANT_STYLES = {
  primary: 'background:linear-gradient(180deg,rgba(0,180,255,0.34),rgba(37,99,235,0.42));border-color:rgba(56,189,248,0.65);color:#f8fafc;',
  emerald: 'background:linear-gradient(180deg,rgba(34,197,94,0.34),rgba(21,128,61,0.42));border-color:rgba(74,222,128,0.65);color:#f0fdf4;',
  gold: 'background:linear-gradient(180deg,rgba(250,204,21,0.34),rgba(180,83,9,0.42));border-color:rgba(250,204,21,0.65);color:#fef9c3;',
  danger: 'background:linear-gradient(180deg,rgba(244,63,94,0.38),rgba(159,18,57,0.46));border-color:rgba(251,113,133,0.7);color:#fff1f2;',
  default: 'background:rgba(15,23,42,0.76);border-color:rgba(255,255,255,0.28);color:#f8fafc;',
};

export function createActionButtons(buttons = [], opts = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'db-touch-cluster';
  const side = opts.side === 'left' ? 'left' : 'right';
  const bottom = opts.bottom || 'calc(14px + env(safe-area-inset-bottom, 0px))';
  const offset = opts.offset || '14px';
  const gap = Number.isFinite(opts.gap) ? opts.gap : 10;
  const zIndex = Number.isFinite(opts.zIndex) ? opts.zIndex : 18;
  wrap.style.cssText = `position:fixed;${side}:${offset};bottom:${bottom};display:flex;align-items:center;gap:${gap}px;z-index:${zIndex};pointer-events:none;user-select:none;touch-action:none;`;

  buttons.forEach((cfg) => {
    const size = Math.max(44, Number(cfg.size) || 56);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'touch-action-btn';
    if (cfg.id) btn.dataset.touchId = cfg.id;
    btn.setAttribute('aria-label', cfg.ariaLabel || cfg.label || cfg.id || 'Action');
    const vStyle = VARIANT_STYLES[cfg.variant] || VARIANT_STYLES.default;
    btn.style.cssText = `pointer-events:auto;width:${size}px;height:${size}px;min-width:${size}px;min-height:${size}px;border-radius:16px;border:1.5px solid;box-shadow:inset 0 1px 0 rgba(255,255,255,0.24),0 6px 16px rgba(0,0,0,0.45);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-family:var(--font-display,system-ui,sans-serif);font-weight:700;cursor:pointer;touch-action:none;user-select:none;transition:transform 0.08s ease;${vStyle}`;

    if (cfg.icon) {
      const ico = document.createElement('span');
      ico.textContent = cfg.icon;
      ico.style.cssText = `font-size:${cfg.label ? '1.1rem' : '1.3rem'};line-height:1;pointer-events:none;`;
      btn.appendChild(ico);
    }
    if (cfg.label) {
      const lbl = document.createElement('span');
      lbl.textContent = cfg.label;
      lbl.style.cssText = 'font-size:0.62rem;line-height:1;letter-spacing:0.02em;opacity:0.92;pointer-events:none;';
      btn.appendChild(lbl);
    }

    let active = false;
    const press = (e) => {
      e.preventDefault();
      if (active) return;
      active = true;
      btn.style.transform = 'scale(0.92)';
      try { btn.setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
      cfg.onPress?.(e);
    };
    const release = (e) => {
      if (!active) return;
      active = false;
      btn.style.transform = '';
      cfg.onRelease?.(e);
    };

    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
    wrap.appendChild(btn);
  });

  document.body?.appendChild(wrap);
  return {
    el: wrap,
    setVisible(visible) {
      wrap.style.display = visible ? 'flex' : 'none';
    },
    destroy() {
      wrap.remove();
    },
  };
}

export function createTouchPad(opts = {}) {
  const size = Math.max(96, Number(opts.size) || 120);
  const side = opts.side === 'right' ? 'right' : 'left';
  const bottom = opts.bottom || 'calc(14px + env(safe-area-inset-bottom, 0px))';
  const offset = opts.offset || '14px';
  const zIndex = Number.isFinite(opts.zIndex) ? opts.zIndex : 18;

  const pad = document.createElement('div');
  pad.className = 'touch-joy-base';
  pad.setAttribute('aria-label', opts.ariaLabel || 'Touch D-Pad');
  pad.style.cssText = `position:fixed;${side}:${offset};bottom:${bottom};width:${size}px;height:${size}px;border-radius:999px;background:rgba(15,23,42,0.72);border:1.5px solid rgba(255,255,255,0.24);box-shadow:inset 0 1px 0 rgba(255,255,255,0.18),0 8px 20px rgba(0,0,0,0.45);z-index:${zIndex};touch-action:none;user-select:none;display:grid;place-items:center;`;

  const knob = document.createElement('div');
  const knobSize = Math.round(size * 0.4);
  knob.style.cssText = `width:${knobSize}px;height:${knobSize}px;border-radius:999px;background:rgba(56,189,248,0.45);border:1.5px solid rgba(125,211,252,0.85);box-shadow:0 4px 12px rgba(0,0,0,0.4);pointer-events:none;transition:transform 0.05s linear;`;
  pad.appendChild(knob);

  const state = { left: false, right: false, up: false, down: false, dx: 0, dy: 0 };
  let activeId = null;

  const emit = () => opts.onChange?.({ ...state });

  const updateFromPoint = (clientX, clientY) => {
    const r = pad.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const maxR = Math.max(12, r.width * 0.38);
    let dx = (clientX - cx) / maxR;
    let dy = (clientY - cy) / maxR;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    knob.style.transform = `translate(${(dx * maxR * 0.65).toFixed(1)}px, ${(dy * maxR * 0.65).toFixed(1)}px)`;
    const dead = 0.28;
    state.dx = dx;
    state.dy = dy;
    state.left = dx < -dead;
    state.right = dx > dead;
    state.up = dy < -dead;
    state.down = dy > dead;
    emit();
  };

  const reset = () => {
    activeId = null;
    knob.style.transform = '';
    state.left = state.right = state.up = state.down = false;
    state.dx = state.dy = 0;
    emit();
  };

  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    activeId = e.pointerId;
    try { pad.setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
    updateFromPoint(e.clientX, e.clientY);
  });
  pad.addEventListener('pointermove', (e) => {
    if (activeId !== e.pointerId) return;
    updateFromPoint(e.clientX, e.clientY);
  });
  pad.addEventListener('pointerup', (e) => { if (activeId === e.pointerId) reset(); });
  pad.addEventListener('pointercancel', (e) => { if (activeId === e.pointerId) reset(); });
  pad.addEventListener('lostpointercapture', reset);

  document.body?.appendChild(pad);
  return {
    el: pad,
    setVisible(visible) {
      pad.style.display = visible ? 'grid' : 'none';
    },
    destroy() {
      pad.remove();
    },
  };
}
