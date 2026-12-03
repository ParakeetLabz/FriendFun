// Keyboard state + third-person orbit camera with shift-lock and mobile touch controls.
import * as THREE from 'three';

const TOUCH_STYLE_ID = 'bv-controls-touch-style';

function ensureTouchStyle() {
  if (typeof document === 'undefined' || !document.head) return;
  if (document.getElementById(TOUCH_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = TOUCH_STYLE_ID;
  style.textContent = `
.touch-joy-base {
  left: max(16px, env(safe-area-inset-left, 0px));
  bottom: calc(24px + env(safe-area-inset-bottom, 0px));
}
.touch-actions, .touch-action-group {
  right: max(16px, env(safe-area-inset-right, 0px));
  bottom: calc(24px + env(safe-area-inset-bottom, 0px));
  pointer-events: auto;
  align-items: flex-end;
  flex-wrap: wrap;
  justify-content: flex-end;
  max-width: 58vw;
}
.touch-action-btn {
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  line-height: 1.05;
  padding: 4px;
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
}
.touch-action-btn .t-ico {
  font-size: 1.15rem;
  line-height: 1;
  pointer-events: none;
}
.touch-action-btn .t-lbl {
  font-size: .62rem;
  font-weight: 700;
  letter-spacing: .02em;
  opacity: .92;
  pointer-events: none;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.touch-action-btn.touch-cam-reset {
  width: 46px;
  height: 46px;
  font-size: .72rem;
}
.touch-prompt-pill {
  position: fixed;
  left: 50%;
  bottom: calc(108px + env(safe-area-inset-bottom, 0px));
  transform: translateX(-50%);
  z-index: 17;
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 16px;
  border-radius: 999px;
  border: 1.5px solid rgba(56, 189, 248, 0.72);
  background: rgba(15, 23, 42, 0.86);
  color: #f8fafc;
  font-family: inherit;
  font-size: .84rem;
  font-weight: 700;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.38);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  cursor: pointer;
  max-width: min(88vw, 340px);
  text-align: center;
  touch-action: manipulation;
}
.touch-prompt-pill:active {
  transform: translateX(-50%) scale(0.95);
}
.touch-prompt-pill[hidden] {
  display: none !important;
}
.touch-hint-bar {
  position: fixed;
  left: 50%;
  bottom: calc(8px + env(safe-area-inset-bottom, 0px));
  transform: translateX(-50%);
  z-index: 16;
  pointer-events: none;
  padding: 4px 12px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.68);
  color: rgba(241, 245, 249, 0.92);
  font-family: inherit;
  font-size: .7rem;
  font-weight: 600;
  white-space: nowrap;
  max-width: calc(100vw - 270px);
  overflow: hidden;
  text-overflow: ellipsis;
}
.touch-hint-bar[hidden] {
  display: none !important;
}
.touch-enabled .chat {
  bottom: calc(148px + env(safe-area-inset-bottom, 0px));
  max-height: 120px;
  max-width: min(260px, 60vw);
}
@media (max-width: 560px) {
  .touch-hint-bar {
    bottom: calc(150px + env(safe-area-inset-bottom, 0px));
    max-width: min(90vw, 320px);
  }
}
@media (max-width: 420px) {
  .touch-joy-base {
    width: 96px;
    height: 96px;
    left: max(12px, env(safe-area-inset-left, 0px));
    bottom: calc(16px + env(safe-area-inset-bottom, 0px));
  }
  .touch-joy-knob {
    width: 40px;
    height: 40px;
  }
  .touch-actions, .touch-action-group {
    right: max(12px, env(safe-area-inset-right, 0px));
    bottom: calc(18px + env(safe-area-inset-bottom, 0px));
    gap: 8px;
  }
  .touch-action-btn {
    width: 54px;
    height: 54px;
  }
  .touch-action-btn.touch-cam-reset {
    width: 42px;
    height: 42px;
  }
  .touch-action-btn .t-ico {
    font-size: 1.05rem;
  }
  .touch-action-btn .t-lbl {
    font-size: .56rem;
  }
}
  `;
  document.head.appendChild(style);
}

export function createControls(dom, options = {}) {
  const keys = new Set();
  const isTouchDevice = typeof window !== 'undefined' && (
    ('ontouchstart' in window) ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
    !!window.matchMedia?.('(pointer: coarse)').matches
  );

  const state = {
    keys,
    yaw: 0, pitch: 0.35, dist: 22, targetDist: 22,
    shiftLock: false, rightDrag: false,
    enabled: true,
    mouse: new THREE.Vector2(), // NDC
    onKey: null, // (e) => bool handled
    isTouchDevice,
    touchWrap: null,
  };
  let lastX = 0, lastY = 0;
  let joyX = 0, joyY = 0;
  let touchJump = false;
  let touchSprint = false;
  let joyId = null;
  let camTouchId = null, camLastX = 0, camLastY = 0;
  let base = null, knob = null;
  let actionsEl = null;
  let promptEl = null;
  let hintEl = null;
  let hintTimer = null;
  let createdWrap = null;
  let promptOpts = {};
  let lastPromptTouchAt = 0;
  const activeTouchRelease = new Set();

  const isTyping = (e) => {
    const t = e.target;
    if (!t) return false;
    const tag = t.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!t.isContentEditable;
  };

  state.clearInputs = () => {
    for (const rel of [...activeTouchRelease]) {
      try { rel(); } catch {}
    }
    activeTouchRelease.clear();
    keys.clear();
    state.rightDrag = false;
    touchJump = false;
    touchSprint = false;
    joyX = 0;
    joyY = 0;
    joyId = null;
    camTouchId = null;
    if (knob) knob.style.transform = 'translate(0px, 0px)';
    if (createdWrap) {
      createdWrap.querySelectorAll('.touch-action-btn.active').forEach((b) => b.classList.remove('active'));
    }
  };

  const onKeyDown = (e) => {
    if (isTyping(e)) return;
    if (state.onKey && state.onKey(e)) return;
    keys.add(e.code);
    if (e.code === 'Space') e.preventDefault();
  };
  const onKeyUp = (e) => keys.delete(e.code);
  const onBlur = () => state.clearInputs();
  const onVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.hidden) state.clearInputs();
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onVisibilityChange);

  const onContextMenu = (e) => e.preventDefault();
  const onMouseDown = (e) => {
    if (e.button === 2) { state.rightDrag = true; lastX = e.clientX; lastY = e.clientY; }
    dom.focus();
  };
  const onMouseUp = (e) => { if (e.button === 2) state.rightDrag = false; };
  const onMouseMove = (e) => {
    state.mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    let dx = 0, dy = 0;
    if (state.shiftLock) { dx = e.movementX; dy = e.movementY; }
    else if (state.rightDrag) { dx = e.clientX - lastX; dy = e.clientY - lastY; lastX = e.clientX; lastY = e.clientY; }
    if (dx || dy) {
      state.yaw -= dx * 0.0055;
      state.pitch = Math.min(1.35, Math.max(-0.5, state.pitch + dy * 0.0045));
    }
  };
  const onWheel = (e) => {
    e.preventDefault();
    state.targetDist = Math.min(70, Math.max(5, state.targetDist * (e.deltaY > 0 ? 1.12 : 0.89)));
  };
  const onPointerLockChange = () => {
    state.shiftLock = document.pointerLockElement === dom;
  };

  dom.addEventListener('contextmenu', onContextMenu);
  dom.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('mousemove', onMouseMove);
  dom.addEventListener('wheel', onWheel, { passive: false });
  document.addEventListener('pointerlockchange', onPointerLockChange);

  state.toggleShiftLock = () => {
    try {
      if (state.shiftLock) {
        document.exitPointerLock?.();
      } else {
        const res = dom.requestPointerLock?.();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch { /* pointer lock unsupported or denied */ }
  };

  state.resetCamera = (yaw = 0, pitch = 0.35, dist = 22) => {
    state.yaw = Number.isFinite(yaw) ? yaw : 0;
    state.pitch = Math.min(1.35, Math.max(-0.5, Number.isFinite(pitch) ? pitch : 0.35));
    state.targetDist = Math.min(70, Math.max(5, Number.isFinite(dist) ? dist : 22));
  };

  function makeIconLabel(btn, icon, label) {
    const ico = document.createElement('span');
    ico.className = 't-ico';
    ico.textContent = icon;
    btn.appendChild(ico);
    if (label !== undefined && label !== null && String(label) !== '') {
      const lbl = document.createElement('span');
      lbl.className = 't-lbl';
      lbl.textContent = String(label);
      btn.appendChild(lbl);
    }
  }

  function buildJumpButton() {
    const btnJump = document.createElement('button');
    btnJump.type = 'button';
    btnJump.className = 'touch-action-btn touch-jump-btn';
    btnJump.dataset.act = 'jump';
    btnJump.setAttribute('aria-label', 'Jump');
    makeIconLabel(btnJump, '⬆', 'Jump');
    const releaseJump = () => {
      touchJump = false;
      btnJump.classList.remove('active');
      activeTouchRelease.delete(releaseJump);
    };
    btnJump.addEventListener('touchstart', (e) => {
      if (!state.enabled) return;
      e.preventDefault();
      touchJump = true;
      btnJump.classList.add('active');
      activeTouchRelease.add(releaseJump);
    }, { passive: false });
    btnJump.addEventListener('touchend', releaseJump);
    btnJump.addEventListener('touchcancel', releaseJump);
    return btnJump;
  }

  function buildActionButton(act) {
    if (act && (act.id === 'jump' || act.act === 'jump')) {
      return buildJumpButton();
    }
    const id = String(act?.id || act?.act || act?.code || 'action');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'touch-action-btn' + (act?.className ? ` ${act.className}` : '');
    btn.dataset.act = id;
    btn.setAttribute('aria-label', act?.ariaLabel || act?.label || id);
    makeIconLabel(btn, act?.icon ?? '⚡', act?.label ?? '');

    let pressed = false;
    let lastTouchAt = 0;

    const release = () => {
      if (!pressed) return;
      pressed = false;
      btn.classList.remove('active');
      activeTouchRelease.delete(release);
      if (id === 'sprint' || act?.code === 'ShiftLeft' || act?.code === 'ShiftRight') {
        touchSprint = false;
      }
      if (act?.hold && act?.code) {
        keys.delete(act.code);
        if (act.dispatchKeyUp !== false && typeof window !== 'undefined' && typeof KeyboardEvent === 'function') {
          try {
            window.dispatchEvent(new KeyboardEvent('keyup', { code: act.code, key: act.key || '', bubbles: true }));
          } catch {}
        }
      }
      if (typeof act?.onRelease === 'function') act.onRelease(act);
    };

    const press = () => {
      if (!state.enabled) return;
      if (pressed) return;
      pressed = true;
      btn.classList.add('active');
      activeTouchRelease.add(release);
      if (id === 'sprint' || act?.code === 'ShiftLeft' || act?.code === 'ShiftRight') {
        touchSprint = true;
      }
      if (act?.hold && act?.code) {
        keys.add(act.code);
      }
      if (typeof act?.onPress === 'function') act.onPress(act);
      if (typeof act?.onTap === 'function') act.onTap(act);
      if (act?.code) {
        state.onKey?.({ code: act.code, key: act.key || '', repeat: false, preventDefault() {} });
      }
    };

    btn.addEventListener('touchstart', (e) => {
      if (!state.enabled) return;
      e.preventDefault();
      lastTouchAt = Date.now();
      press();
    }, { passive: false });
    btn.addEventListener('touchend', () => {
      lastTouchAt = Date.now();
      release();
    });
    btn.addEventListener('touchcancel', () => {
      lastTouchAt = Date.now();
      release();
    });
    btn.addEventListener('click', () => {
      if (Date.now() - lastTouchAt < 500) return;
      if (!state.enabled) return;
      press();
      release();
    });

    return btn;
  }

  function renderDefaultActions() {
    const list = [];
    if (options.showAction !== false) {
      list.push({
        id: 'action',
        icon: options.actionIcon || '⚡',
        label: options.actionLabel ?? 'Act',
        code: options.actionCode || 'KeyF',
        key: options.actionKey || 'f',
        ariaLabel: options.actionAriaLabel || options.actionLabel || 'Action',
        hold: options.actionHold !== undefined ? !!options.actionHold : true,
      });
    }
    state.setTouchActions(list, {
      includeJump: options.showJump !== false,
      showCameraReset: !!options.showCameraReset,
    });
  }

  state.setTouchActions = (actions = [], opts = {}) => {
    if (!actionsEl) return;
    for (const rel of [...activeTouchRelease]) {
      try { rel(); } catch {}
    }
    activeTouchRelease.clear();
    touchJump = false;
    touchSprint = false;
    actionsEl.innerHTML = '';

    const items = Array.isArray(actions) ? actions : [];
    const hasJump = items.some((a) => a && (a.id === 'jump' || a.act === 'jump'));
    for (const act of items) {
      if (act) actionsEl.appendChild(buildActionButton(act));
    }

    const wantCamReset = opts.showCameraReset !== undefined ? !!opts.showCameraReset : !!options.showCameraReset;
    if (wantCamReset) {
      actionsEl.appendChild(buildActionButton({
        id: 'cam-reset',
        icon: '🎥',
        label: 'Cam',
        className: 'touch-cam-reset',
        ariaLabel: 'Reset Camera',
        onTap: () => state.resetCamera(),
      }));
    }

    const wantJump = opts.includeJump !== undefined ? !!opts.includeJump : (options.showJump !== false);
    if (wantJump && !hasJump) {
      actionsEl.appendChild(buildJumpButton());
    }
  };

  function ensurePromptElement(alwaysShow = false) {
    if (promptEl) {
      if (alwaysShow && !promptEl.parentElement && typeof document !== 'undefined' && document.body) {
        ensureTouchStyle();
        document.body.appendChild(promptEl);
      }
      return promptEl;
    }
    if (typeof document === 'undefined' || !document.body) return null;
    if (!createdWrap && !alwaysShow) return null;
    ensureTouchStyle();
    promptEl = document.createElement('button');
    promptEl.type = 'button';
    promptEl.className = 'touch-prompt-pill';
    promptEl.hidden = true;
    const triggerPrompt = () => {
      if (!state.enabled) return;
      if (typeof promptOpts.onTap === 'function') promptOpts.onTap();
      if (promptOpts.code) {
        state.onKey?.({ code: promptOpts.code, key: promptOpts.key || '', repeat: false, preventDefault() {} });
      }
    };
    promptEl.addEventListener('touchstart', (e) => {
      if (!state.enabled) return;
      e.preventDefault();
      lastPromptTouchAt = Date.now();
      triggerPrompt();
    }, { passive: false });
    promptEl.addEventListener('click', () => {
      if (Date.now() - lastPromptTouchAt < 500) return;
      triggerPrompt();
    });
    if (createdWrap) createdWrap.appendChild(promptEl);
    else document.body.appendChild(promptEl);
    return promptEl;
  }

  state.setActionPrompt = (text, opts = {}) => {
    promptOpts = opts || {};
    if (!text) {
      if (promptEl) promptEl.hidden = true;
      return;
    }
    const el = ensurePromptElement(!!opts.alwaysShow);
    if (!el) return;
    el.textContent = String(text);
    el.hidden = false;
  };

  state.setTouchHint = (text, opts = {}) => {
    if (hintTimer) {
      clearTimeout(hintTimer);
      hintTimer = null;
    }
    if (!hintEl) return;
    if (!text) {
      hintEl.hidden = true;
      hintEl.textContent = '';
      return;
    }
    hintEl.textContent = String(text);
    hintEl.hidden = false;
    if (opts && Number(opts.durationMs) > 0) {
      hintTimer = setTimeout(() => {
        if (hintEl) hintEl.hidden = true;
        hintTimer = null;
      }, Number(opts.durationMs));
    }
  };

  // Auto-inject mobile virtual joystick + Jump/Action buttons on touch/coarse-pointer devices
  if (isTouchDevice && typeof document !== 'undefined' && document.body && !document.querySelector('.touch-controls')) {
    ensureTouchStyle();
    document.body.classList.add('touch-enabled');
    const wrap = document.createElement('div');
    wrap.className = 'touch-controls';
    wrap.innerHTML = `
      <div class="touch-joy-base" aria-label="Move Joystick">
        <div class="touch-joy-knob"></div>
      </div>
      <div class="touch-actions touch-action-group"></div>
      <div class="touch-hint-bar" hidden></div>
    `;
    document.body.appendChild(wrap);
    createdWrap = wrap;
    state.touchWrap = wrap;

    base = wrap.querySelector('.touch-joy-base');
    knob = wrap.querySelector('.touch-joy-knob');
    actionsEl = wrap.querySelector('.touch-actions');
    hintEl = wrap.querySelector('.touch-hint-bar');
    ensurePromptElement(false);

    if (Array.isArray(options.actions)) {
      state.setTouchActions(options.actions, options);
    } else {
      renderDefaultActions();
    }

    const updateJoy = (t) => {
      const maxR = Math.max(24, (base.clientWidth || 112) * 0.34);
      const rect = base.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = t.clientX - cx;
      let dy = t.clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      joyX = dx / maxR;
      joyY = -dy / maxR;
    };
    base.addEventListener('touchstart', (e) => {
      if (!state.enabled) return;
      e.preventDefault();
      if (joyId === null && e.changedTouches.length) {
        joyId = e.changedTouches[0].identifier;
        updateJoy(e.changedTouches[0]);
      }
    }, { passive: false });
    base.addEventListener('touchmove', (e) => {
      if (!state.enabled) return;
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) updateJoy(t);
      }
    }, { passive: false });
    const resetJoy = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) {
          joyId = null;
          joyX = 0; joyY = 0;
          knob.style.transform = 'translate(0px, 0px)';
        }
      }
    };
    base.addEventListener('touchend', resetJoy);
    base.addEventListener('touchcancel', resetJoy);
  }

  // Touch-drag camera rotation on canvas
  const onCamTouchStart = (e) => {
    if (!state.enabled) return;
    if (camTouchId === null && e.changedTouches.length) {
      const t = e.changedTouches[0];
      camTouchId = t.identifier;
      camLastX = t.clientX;
      camLastY = t.clientY;
    }
  };
  const onCamTouchMove = (e) => {
    if (!state.enabled) return;
    for (const t of e.changedTouches) {
      if (t.identifier === camTouchId) {
        const dx = t.clientX - camLastX;
        const dy = t.clientY - camLastY;
        camLastX = t.clientX;
        camLastY = t.clientY;
        state.yaw -= dx * 0.0065;
        state.pitch = Math.min(1.35, Math.max(-0.5, state.pitch + dy * 0.0055));
      }
    }
  };
  const onCamTouchEnd = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === camTouchId) camTouchId = null;
    }
  };
  dom.addEventListener('touchstart', onCamTouchStart, { passive: true });
  dom.addEventListener('touchmove', onCamTouchMove, { passive: true });
  dom.addEventListener('touchend', onCamTouchEnd);
  dom.addEventListener('touchcancel', onCamTouchEnd);

  /** World-space move direction (unit or zero) from WASD/arrows/joystick relative to camera yaw. */
  state.moveVector = (out) => {
    out.set(0, 0, 0);
    if (!state.enabled) return out;
    let f = joyY, r = joyX;
    if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) r += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) r -= 1;
    const s = Math.sin(state.yaw), c = Math.cos(state.yaw);
    out.x = -s * f + c * r;
    out.z = -c * f - s * r;
    if (out.lengthSq() > 1) out.normalize();
    else if (out.lengthSq() > 0 && Math.abs(joyX) < 0.01 && Math.abs(joyY) < 0.01) out.normalize();
    return out;
  };
  state.jumpHeld = () => state.enabled && (keys.has('Space') || touchJump);
  state.sprintHeld = () => state.enabled && (keys.has('ShiftLeft') || keys.has('ShiftRight') || touchSprint);

  const tmp = new THREE.Vector3();
  const look = new THREE.Vector3();
  const smoothLook = new THREE.Vector3();
  let lookInit = false;
  let baseFov = null;

  state.updateCamera = (camera, target, dt) => {
    if (baseFov === null) baseFov = camera.fov;
    if (!lookInit || smoothLook.distanceToSquared(target) > 400) {
      smoothLook.copy(target);
      lookInit = true;
    } else {
      smoothLook.lerp(target, 1 - Math.exp(-18 * dt));
    }

    const moving = state.enabled && (
      Math.abs(joyX) > 0.1 || Math.abs(joyY) > 0.1 ||
      keys.has('KeyW') || keys.has('KeyA') || keys.has('KeyS') || keys.has('KeyD') ||
      keys.has('ArrowUp') || keys.has('ArrowDown') || keys.has('ArrowLeft') || keys.has('ArrowRight')
    );
    const jumping = state.enabled && (keys.has('Space') || touchJump);
    const targetFov = baseFov + (moving ? 3.5 : 0) + (jumping ? 1.5 : 0);
    if (Math.abs(camera.fov - targetFov) > 0.02) {
      camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-8 * dt));
      camera.updateProjectionMatrix();
    }

    state.dist += (state.targetDist - state.dist) * (1 - Math.exp(-10 * dt));
    const cp = Math.cos(state.pitch);
    tmp.set(Math.sin(state.yaw) * cp, Math.sin(state.pitch), Math.cos(state.yaw) * cp).multiplyScalar(state.dist);
    look.copy(smoothLook);
    if (state.shiftLock) {
      // over-the-shoulder offset
      look.x += Math.cos(state.yaw) * 1.8;
      look.z -= Math.sin(state.yaw) * 1.8;
    }
    camera.position.copy(look).add(tmp);
    if (camera.position.y < 0.5) camera.position.y = 0.5;
    camera.lookAt(look);
  };

  state.destroy = () => {
    state.clearInputs();
    if (hintTimer) {
      clearTimeout(hintTimer);
      hintTimer = null;
    }
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    dom.removeEventListener('contextmenu', onContextMenu);
    dom.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mouseup', onMouseUp);
    window.removeEventListener('mousemove', onMouseMove);
    dom.removeEventListener('wheel', onWheel);
    document.removeEventListener('pointerlockchange', onPointerLockChange);
    dom.removeEventListener('touchstart', onCamTouchStart);
    dom.removeEventListener('touchmove', onCamTouchMove);
    dom.removeEventListener('touchend', onCamTouchEnd);
    dom.removeEventListener('touchcancel', onCamTouchEnd);
    if (promptEl && promptEl.parentElement && promptEl.parentElement !== createdWrap) {
      promptEl.remove();
    }
    if (createdWrap) {
      createdWrap.remove();
      document.body?.classList.remove('touch-enabled');
      createdWrap = null;
    }
    state.touchWrap = null;
  };

  return state;
}
