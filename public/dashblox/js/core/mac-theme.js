// 1984 Apple Macintosh Theme Manager, Boot Sequence & Classic Desk Accessories
import { playMacStartupBeep, playMacClick, playMoof, playTrashCrunch, playErrorBuzz } from '../othello/audio.js';

const MAC_THEME_KEY = 'bv_mac_theme';
const MAC_PHOSPHOR_KEY = 'bv_mac_phosphor';

function safeGet(k) {
  try { return localStorage.getItem(k); } catch { return null; }
}
function safeSet(k, v) {
  try { localStorage.setItem(k, v); } catch { /* ignore */ }
}

export function isMacThemeEnabled() {
  return safeGet(MAC_THEME_KEY) === '1';
}

export function isPhosphorEnabled() {
  return safeGet(MAC_PHOSPHOR_KEY) === '1';
}

export function setPhosphorEnabled(enabled) {
  safeSet(MAC_PHOSPHOR_KEY, enabled ? '1' : '0');
  if (typeof document !== 'undefined') {
    document.body.classList.toggle('mac-phosphor', !!enabled);
  }
  return !!enabled;
}

export function ensureMacStylesheet(href = 'css/macintosh.css') {
  if (typeof document === 'undefined') return;
  if (document.getElementById('macintosh-theme-css')) return;
  const link = document.createElement('link');
  link.id = 'macintosh-theme-css';
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
}

// Crisp 1-bit SVG Icons (Susan Kare inspired)
export const HAPPY_MAC_SVG = `
<svg viewBox="0 0 32 32" width="44" height="44" shape-rendering="crispEdges" aria-hidden="true">
  <rect x="5" y="2" width="22" height="28" fill="#fff" stroke="#000" stroke-width="2"/>
  <rect x="8" y="5" width="16" height="12" fill="#fff" stroke="#000" stroke-width="1.5"/>
  <rect x="12" y="8" width="2" height="2" fill="#000"/>
  <rect x="18" y="8" width="2" height="2" fill="#000"/>
  <rect x="15" y="9" width="2" height="3" fill="#000"/>
  <path d="M12 13 H14 V14 H18 V13 H20 V14 H18 V15 H14 V14 H12 Z" fill="#000"/>
  <rect x="17" y="21" width="6" height="2" fill="#000"/>
  <rect x="8" y="21" width="2" height="2" fill="#000"/>
</svg>`;

export const SAD_MAC_SVG = `
<svg viewBox="0 0 32 32" width="48" height="48" shape-rendering="crispEdges" aria-hidden="true">
  <rect x="5" y="2" width="22" height="28" fill="#000" stroke="#fff" stroke-width="1.5"/>
  <rect x="8" y="5" width="16" height="12" fill="#fff"/>
  <path d="M11 8 L13 10 M13 8 L11 10 M19 8 L21 10 M21 8 L19 10" stroke="#000" stroke-width="1.5"/>
  <path d="M12 15 H14 V14 H18 V15 H20" fill="none" stroke="#000" stroke-width="1.5"/>
</svg>`;

export const CLARUS_SVG = `
<svg viewBox="0 0 36 28" width="68" height="52" shape-rendering="crispEdges" aria-hidden="true">
  <rect x="6" y="8" width="18" height="10" fill="#000"/>
  <rect x="8" y="10" width="4" height="4" fill="#fff"/>
  <rect x="15" y="11" width="5" height="5" fill="#fff"/>
  <rect x="24" y="4" width="8" height="8" fill="#000"/>
  <rect x="28" y="6" width="2" height="2" fill="#fff"/>
  <rect x="22" y="4" width="3" height="3" fill="#000"/>
  <rect x="4" y="7" width="3" height="4" fill="#000"/>
  <rect x="7" y="18" width="3" height="6" fill="#000"/>
  <rect x="12" y="18" width="3" height="6" fill="#000"/>
  <rect x="18" y="18" width="3" height="6" fill="#000"/>
  <rect x="22" y="18" width="3" height="6" fill="#000"/>
</svg>`;

export function showMacBootOverlay({ subtitle = 'Welcome to Macintosh.', onDone = null } = {}) {
  if (typeof document === 'undefined') return;
  playMacStartupBeep();
  const existing = document.getElementById('mac-boot-overlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'mac-boot-overlay';
  overlay.className = 'mac-boot-overlay';
  overlay.innerHTML = `
    <div class="mac-boot-card">
      ${HAPPY_MAC_SVG}
      <h2 style="margin:10px 0 6px;font-family:var(--mac-font-title);font-size:16px;">${subtitle}</h2>
      <p style="margin:0;font-size:12px;">PearMac 128K • System 1.0 • DashBlox</p>
      <p style="margin:10px 0 0;font-size:11px;opacity:.7;">Click anywhere to continue</p>
    </div>
  `;
  document.body.appendChild(overlay);

  let closed = false;
  const finish = () => {
    if (closed) return;
    closed = true;
    overlay.remove();
    if (typeof onDone === 'function') onDone();
  };
  overlay.addEventListener('click', finish);
  setTimeout(finish, 1450);
}

export function triggerSadMacGag(onTriggerSecret = null) {
  if (typeof document === 'undefined') return;
  playErrorBuzz();
  const overlay = document.createElement('div');
  overlay.className = 'mac-boot-overlay';
  overlay.style.background = '#000';
  overlay.style.backgroundImage = 'none';
  overlay.innerHTML = `
    <div class="mac-boot-card" style="background:#000;color:#fff;border-color:#fff;box-shadow:none;">
      ${SAD_MAC_SVG}
      <div style="font-family:var(--mac-font-mono);font-size:15px;margin-top:10px;letter-spacing:2px;">0F0003</div>
      <div style="font-family:var(--mac-font-sys);font-size:12px;margin-top:8px;">Just kidding! Happy Thanksgiving, Dad!</div>
    </div>
  `;
  document.body.appendChild(overlay);
  if (typeof onTriggerSecret === 'function') onTriggerSecret();
  setTimeout(() => overlay.remove(), 1700);
}

export function makeMacWindowDraggable(winEl, handleEl) {
  if (!winEl || !handleEl) return;
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let origLeft = 0;
  let origTop = 0;

  handleEl.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    dragging = true;
    const rect = winEl.getBoundingClientRect();
    winEl.style.transform = 'none';
    winEl.style.left = `${rect.left}px`;
    winEl.style.top = `${rect.top}px`;
    startX = e.clientX;
    startY = e.clientY;
    origLeft = rect.left;
    origTop = rect.top;
    handleEl.setPointerCapture?.(e.pointerId);
  });

  handleEl.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    const nx = Math.max(4, Math.min(window.innerWidth - 100, origLeft + dx));
    const ny = Math.max(26, Math.min(window.innerHeight - 60, origTop + dy));
    winEl.style.left = `${nx}px`;
    winEl.style.top = `${ny}px`;
  });

  const stop = () => { dragging = false; };
  handleEl.addEventListener('pointerup', stop);
  handleEl.addEventListener('pointercancel', stop);
}

export function openDeskAccessory(type, hooks = {}) {
  if (typeof document === 'undefined') return;
  playMacClick();
  const prev = document.getElementById('mac-da-window');
  if (prev) prev.remove();

  const win = document.createElement('div');
  win.id = 'mac-da-window';
  win.className = 'mac-window mac-da-window';
  win.setAttribute('role', 'dialog');

  const titles = {
    about: 'About Macintosh DashBlox…',
    puzzle: 'Puzzle',
    calculator: 'Calculator',
    notepad: 'Note Pad',
    pagesetup: 'Page Setup — Clarus',
  };

  win.innerHTML = `
    <div class="mac-titlebar" id="mac-da-titlebar">
      <button type="button" class="mac-close-box" id="mac-da-close" aria-label="Close"></button>
      <span class="mac-titlebar-text">${titles[type] || 'Desk Accessory'}</span>
    </div>
    <div class="mac-window-body" id="mac-da-body"></div>
  `;
  document.body.appendChild(win);
  makeMacWindowDraggable(win, win.querySelector('#mac-da-titlebar'));
  win.querySelector('#mac-da-close').addEventListener('click', () => {
    playMacClick();
    win.remove();
  });

  const body = win.querySelector('#mac-da-body');

  if (type === 'about') {
    body.innerHTML = `
      <div style="text-align:center;">
        ${HAPPY_MAC_SVG}
        <h3 style="margin:8px 0 4px;font-family:var(--mac-font-title);font-size:15px;">DashBlox Macintosh Edition</h3>
        <p style="margin:0;font-size:12px;">System 1.0 • 128K RAM • Thanksgiving 2026</p>
        <p style="margin:8px 0 12px;font-size:12px;">Made with love for Dad!</p>
        <div id="mac-case-sigs" hidden style="border:1px solid #000;padding:8px;margin-bottom:10px;font-family:var(--mac-font-mono);font-size:10.5px;text-align:left;background:var(--mac-paper);">
          <strong>Inside the 1984 Case:</strong><br/>
          Andy Hertzfeld • Bill Atkinson • Susan Kare • Burrell Smith • Steve Jobs • <em>&amp; The Brinson Family (Thanksgiving '26)</em>
        </div>
        <div style="display:flex;justify-content:center;gap:8px;">
          <button type="button" class="mac-btn" id="mac-about-sigs">1984 Signatures</button>
          <button type="button" class="mac-btn mac-btn-default" id="mac-about-ok">OK</button>
        </div>
      </div>
    `;
    body.querySelector('#mac-about-sigs').addEventListener('click', () => {
      playMacClick();
      const el = body.querySelector('#mac-case-sigs');
      el.hidden = !el.hidden;
    });
    body.querySelector('#mac-about-ok').addEventListener('click', () => {
      playMacClick();
      win.remove();
    });
  } else if (type === 'puzzle') {
    // Andy Hertzfeld's 1984 15-Puzzle
    let tiles = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 0, 15];
    const renderPuzzle = () => {
      const solved = tiles.slice(0, 15).every((v, i) => v === i + 1);
      body.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:2px;border:2px solid #000;background:#000;padding:2px;width:200px;margin:0 auto;">
          ${tiles.map((v, i) => v === 0
            ? `<div style="height:44px;background:#000;"></div>`
            : `<button type="button" data-idx="${i}" style="height:44px;background:var(--mac-paper);color:#000;border:1px solid #000;font-family:var(--mac-font-title);font-size:15px;font-weight:700;cursor:pointer;">${v}</button>`
          ).join('')}
        </div>
        <div style="text-align:center;margin-top:10px;font-size:12px;">
          ${solved ? '<strong>Solved! Classic 1984 Hertzfeld Puzzle!</strong>' : 'Click a tile next to the blank space.'}
        </div>
        <div style="text-align:center;margin-top:8px;">
          <button type="button" class="mac-btn" id="mac-puz-shuffle">Shuffle</button>
        </div>
      `;
      if (solved && typeof hooks.onPuzzleSolved === 'function') {
        hooks.onPuzzleSolved();
      }
      body.querySelectorAll('button[data-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.idx);
          const blank = tiles.indexOf(0);
          const r1 = Math.floor(idx / 4), c1 = idx % 4;
          const r2 = Math.floor(blank / 4), c2 = blank % 4;
          if (Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1) {
            playMacClick();
            [tiles[idx], tiles[blank]] = [tiles[blank], tiles[idx]];
            renderPuzzle();
          }
        });
      });
      body.querySelector('#mac-puz-shuffle').addEventListener('click', () => {
        playMacClick();
        for (let k = 0; k < 40; k++) {
          const b = tiles.indexOf(0);
          const br = Math.floor(b / 4), bc = b % 4;
          const nbrs = [];
          if (br > 0) nbrs.push(b - 4);
          if (br < 3) nbrs.push(b + 4);
          if (bc > 0) nbrs.push(b - 1);
          if (bc < 3) nbrs.push(b + 1);
          const pick = nbrs[(Math.random() * nbrs.length) | 0];
          [tiles[b], tiles[pick]] = [tiles[pick], tiles[b]];
        }
        renderPuzzle();
      });
    };
    renderPuzzle();
  } else if (type === 'calculator') {
    let expr = '0';
    let fresh = true;
    const keys = ['C', '/', '*', '-', '7', '8', '9', '+', '4', '5', '6', '=', '1', '2', '3', '0'];
    const evalCalcExpr = (raw) => {
      const tokens = String(raw || '0').match(/(\d+(?:\.\d+)?|[+\-*/])/g);
      if (!tokens || !tokens.length) return 0;
      const values = [];
      let i = 0;
      const readNumber = () => {
        let sign = 1;
        while (tokens[i] === '+' || tokens[i] === '-') {
          if (tokens[i] === '-') sign *= -1;
          i++;
        }
        const n = Number(tokens[i++]);
        return Number.isFinite(n) ? sign * n : NaN;
      };
      let cur = readNumber();
      if (!Number.isFinite(cur)) return NaN;
      while (i < tokens.length) {
        const op = tokens[i++];
        const rhs = readNumber();
        if (!Number.isFinite(rhs)) return NaN;
        if (op === '*') cur *= rhs;
        else if (op === '/') cur = rhs === 0 ? NaN : cur / rhs;
        else if (op === '+' || op === '-') {
          values.push(cur, op);
          cur = rhs;
        } else return NaN;
      }
      values.push(cur);
      let acc = values[0];
      for (let j = 1; j < values.length; j += 2) {
        acc = values[j] === '+' ? acc + values[j + 1] : acc - values[j + 1];
      }
      return acc;
    };
    const renderCalc = () => {
      body.innerHTML = `
        <div style="width:190px;margin:0 auto;border:2px solid #000;padding:8px;background:repeating-conic-gradient(#000 0 25%, var(--mac-paper) 0 50%) 0 0 / 4px 4px;">
          <div style="background:var(--mac-paper);border:1.5px solid #000;padding:6px 8px;text-align:right;font-family:var(--mac-font-mono);font-size:16px;font-weight:700;margin-bottom:8px;overflow:hidden;">${expr}</div>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;">
            ${keys.map((k) => `<button type="button" class="mac-btn" data-k="${k}" style="padding:6px 0;">${k}</button>`).join('')}
          </div>
        </div>
      `;
      body.querySelectorAll('button[data-k]').forEach((b) => {
        b.addEventListener('click', () => {
          playMacClick();
          const k = b.dataset.k;
          if (k === 'C') { expr = '0'; fresh = true; }
          else if (k === '=') {
            const val = evalCalcExpr(expr);
            expr = Number.isFinite(val) ? String(Number(val.toFixed(6))) : 'Error';
            fresh = true;
          } else if ('+-*/'.includes(k)) {
            expr = (expr === 'Error' ? '0' : expr) + k;
            fresh = false;
          } else {
            expr = (fresh || expr === '0' || expr === 'Error') ? k : expr + k;
            fresh = false;
          }
          renderCalc();
        });
      });
    };
    renderCalc();
  } else if (type === 'notepad') {
    const pages = [
      'Nov 26, 2026 — Happy Thanksgiving, Dad!\n\nWelcome back to the 1984 Macintosh. Try beating the Mac at Othello, or explore the Apple menu Desk Accessories!\n\n— Josh & the Boys',
      'Secret Easter Egg Hints:\n\n1. Open Page Setup and flip Clarus the Dogcow ("Moof!").\n2. Type "1984" or "sadmac" on the Hub.\n3. Check "About" for the 1984 case signatures.\n4. Turn on Verbose Mode in Othello!',
    ];
    let page = 0;
    const renderNote = () => {
      body.innerHTML = `
        <div style="border:1px solid #000;padding:10px;min-height:130px;white-space:pre-wrap;font-family:var(--mac-font-sys);font-size:12.5px;line-height:1.45;">${pages[page]}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:11.5px;">
          <button type="button" class="mac-btn" id="mac-np-prev">◀</button>
          <span>Page ${page + 1} of ${pages.length}</span>
          <button type="button" class="mac-btn" id="mac-np-next">▶</button>
        </div>
      `;
      body.querySelector('#mac-np-prev').addEventListener('click', () => {
        playMacClick();
        page = (page + pages.length - 1) % pages.length;
        renderNote();
      });
      body.querySelector('#mac-np-next').addEventListener('click', () => {
        playMacClick();
        page = (page + 1) % pages.length;
        renderNote();
      });
    };
    renderNote();
  } else if (type === 'pagesetup') {
    let flipH = false;
    let flipV = false;
    const renderClarus = () => {
      const tx = flipH ? -1 : 1;
      const ty = flipV ? -1 : 1;
      body.innerHTML = `
        <div style="display:flex;gap:14px;align-items:center;">
          <div style="border:1.5px solid #000;padding:10px;background:var(--mac-paper);display:grid;place-items:center;">
            <div style="transform:scale(${tx}, ${ty});">${CLARUS_SVG}</div>
          </div>
          <div style="font-size:12px;display:flex;flex-direction:column;gap:6px;">
            <strong>Clarus the Dogcow</strong>
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
              <input type="checkbox" id="clarus-fh" ${flipH ? 'checked' : ''}> Flip Horizontal
            </label>
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
              <input type="checkbox" id="clarus-fv" ${flipV ? 'checked' : ''}> Flip Vertical
            </label>
            <button type="button" class="mac-btn mac-btn-default" id="clarus-moof">Moof!</button>
          </div>
        </div>
      `;
      body.querySelector('#clarus-fh').addEventListener('change', (e) => {
        flipH = e.target.checked;
        playMoof();
        if (typeof hooks.onClarusMoof === 'function') hooks.onClarusMoof();
        renderClarus();
      });
      body.querySelector('#clarus-fv').addEventListener('change', (e) => {
        flipV = e.target.checked;
        playMoof();
        if (typeof hooks.onClarusMoof === 'function') hooks.onClarusMoof();
        renderClarus();
      });
      body.querySelector('#clarus-moof').addEventListener('click', () => {
        playMoof();
        if (typeof hooks.onClarusMoof === 'function') hooks.onClarusMoof();
      });
    };
    renderClarus();
  }
}

export function mountGlobalMacChrome(hooks = {}) {
  if (typeof document === 'undefined') return;
  if (!isMacThemeEnabled()) {
    document.getElementById('mac-global-menubar')?.remove();
    document.getElementById('mac-desktop-trash')?.remove();
    document.body.classList.remove('has-mac-menubar');
    return;
  }

  document.body.classList.add('has-mac-menubar');
  if (!document.getElementById('mac-global-menubar')) {
    const bar = document.createElement('header');
    bar.id = 'mac-global-menubar';
    bar.className = 'mac-menubar';
    const nowStr = () => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    bar.innerHTML = `
      <div class="mac-menubar-left">
        <div class="mac-menu-wrap" data-menu="apple">
          <button type="button" class="mac-menu-btn" aria-label="Apple Menu"><svg viewBox="0 0 14 14" width="13" height="13" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path d="M8 1h2v2H8V1zM4 4h2v1h2V4h3v2h-1v4h1v2H9v1H8v-1H6v1H5v-1H3V6H2V4h2z"/></svg></button>
          <div class="mac-dropdown">
            <button type="button" class="mac-drop-item" data-da="about">About Macintosh DashBlox…</button>
            <div class="mac-drop-sep"></div>
            <button type="button" class="mac-drop-item" data-da="calculator">Calculator</button>
            <button type="button" class="mac-drop-item" data-da="notepad">Note Pad (Dad's Note)</button>
            <button type="button" class="mac-drop-item" data-da="puzzle">Puzzle (1984)</button>
            <button type="button" class="mac-drop-item" data-da="pagesetup">Page Setup (Clarus)…</button>
          </div>
        </div>
        <div class="mac-menu-wrap" data-menu="file">
          <button type="button" class="mac-menu-btn">File</button>
          <div class="mac-dropdown">
            <button type="button" class="mac-drop-item" data-action="othello">Open Othello (1984) ⌘O</button>
            <button type="button" class="mac-drop-item" data-action="hub">DashBlox Hub</button>
            <div class="mac-drop-sep"></div>
            <button type="button" class="mac-drop-item" data-action="exit">Exit Classic Mac Mode</button>
          </div>
        </div>
        <div class="mac-menu-wrap" data-menu="special">
          <button type="button" class="mac-menu-btn">Special</button>
          <div class="mac-dropdown">
            <button type="button" class="mac-drop-item" data-action="phosphor">Toggle Warm CRT Phosphor</button>
            <button type="button" class="mac-drop-item" data-action="sadmac">💣 System Bomb Test…</button>
          </div>
        </div>
      </div>
      <div class="mac-menubar-right">
        <button type="button" class="mac-menu-btn" id="mac-exit-pill" style="font-size:11px;border-left:1px solid #000;">Exit Mac Mode</button>
        <span id="mac-menubar-clock">${nowStr()}</span>
      </div>
    `;
    document.body.prepend(bar);

    setInterval(() => {
      const cl = document.getElementById('mac-menubar-clock');
      if (cl) cl.textContent = nowStr();
    }, 15000);

    const closeAll = () => bar.querySelectorAll('.mac-menu-wrap.open').forEach((w) => w.classList.remove('open'));
    bar.querySelectorAll('.mac-menu-wrap').forEach((wrap) => {
      const btn = wrap.querySelector('.mac-menu-btn');
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const wasOpen = wrap.classList.contains('open');
        closeAll();
        if (!wasOpen) {
          playMacClick();
          wrap.classList.add('open');
        }
      });
    });
    document.addEventListener('click', (e) => {
      if (!bar.contains(e.target)) closeAll();
    });

    bar.querySelectorAll('[data-da]').forEach((item) => {
      item.addEventListener('click', () => {
        closeAll();
        openDeskAccessory(item.dataset.da, hooks);
      });
    });
    bar.querySelector('[data-action="othello"]')?.addEventListener('click', () => {
      closeAll();
      location.href = 'othello.html';
    });
    bar.querySelector('[data-action="hub"]')?.addEventListener('click', () => {
      closeAll();
      location.href = 'home.html';
    });
    const doExit = () => {
      closeAll();
      setMacThemeEnabled(false, { boot: false });
      if (typeof hooks.onThemeChange === 'function') hooks.onThemeChange(false);
    };
    bar.querySelector('[data-action="exit"]')?.addEventListener('click', doExit);
    bar.querySelector('#mac-exit-pill')?.addEventListener('click', doExit);
    bar.querySelector('[data-action="phosphor"]')?.addEventListener('click', () => {
      closeAll();
      playMacClick();
      setPhosphorEnabled(!isPhosphorEnabled());
    });
    bar.querySelector('[data-action="sadmac"]')?.addEventListener('click', () => {
      closeAll();
      triggerSadMacGag(hooks.onSadMac);
    });
  }

  if (!document.getElementById('mac-desktop-trash') && !location.pathname.endsWith('othello.html')) {
    const trash = document.createElement('button');
    trash.id = 'mac-desktop-trash';
    trash.type = 'button';
    trash.className = 'mac-trash-can';
    trash.title = 'Empty Trash';
    const trashStates = ['Trash', '1 Floppy', 'Moof!', 'Empty'];
    let trashIdx = 0;
    const renderTrash = () => {
      trash.innerHTML = `<span style="font-size:20px;line-height:1;">${trashIdx % 2 === 0 ? '🗑️' : '⛁'}</span><span>${trashStates[trashIdx]}</span>`;
    };
    renderTrash();
    trash.addEventListener('click', () => {
      playTrashCrunch();
      trashIdx = (trashIdx + 1) % trashStates.length;
      renderTrash();
    });
    document.body.appendChild(trash);
  }
}

export function setMacThemeEnabled(enabled, { boot = true, cssHref = 'css/macintosh.css', hooks = {} } = {}) {
  const next = !!enabled;
  safeSet(MAC_THEME_KEY, next ? '1' : '0');
  if (typeof document !== 'undefined') {
    if (next) ensureMacStylesheet(cssHref);
    document.body.classList.toggle('theme-mac1984', next);
    document.body.classList.toggle('mac-phosphor', next && isPhosphorEnabled());
    mountGlobalMacChrome(hooks);
    if (next && boot) {
      showMacBootOverlay({ subtitle: 'Welcome to Macintosh.' });
    }
  }
  return next;
}

export function applySavedMacTheme({ cssHref = 'css/macintosh.css', hooks = {} } = {}) {
  if (typeof document === 'undefined') return false;
  const enabled = isMacThemeEnabled();
  if (enabled) {
    ensureMacStylesheet(cssHref);
    document.body.classList.add('theme-mac1984');
    if (isPhosphorEnabled()) document.body.classList.add('mac-phosphor');
    mountGlobalMacChrome(hooks);
  }
  return enabled;
}
