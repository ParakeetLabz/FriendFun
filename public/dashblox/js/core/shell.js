// Shared DashBlox Game Shell — Dynamic World Switcher, Mute Parity & Offline Notice Pill.
import { WORLDS_CATALOG, getPetPerks, getEquippedTheme } from '../catalog.js';
import { getSession, getEquipped, hasEducationBoost } from '../auth.js';
import { isMuted, toggleMute, onVolumeChange } from './audio.js';
import { isSupabaseOffline } from '../supabase.js';
import { applySavedMacTheme } from './mac-theme.js';

let initialized = false;
let switcherWired = new WeakSet();
let muteShortcutBound = false;
let offlinePollTimer = null;
let offlineDismissed = false;

function isTypingTarget(el) {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable === true;
}

function getCurrentPageKey() {
  try {
    const file = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    const search = (location.search || '').toLowerCase();
    return { file, full: `${file}${search}` };
  } catch {
    return { file: 'index.html', full: 'index.html' };
  }
}

function findActionsContainer(existingSwitcher) {
  return (
    document.querySelector('.top-actions') ||
    existingSwitcher?.parentElement ||
    document.querySelector('[class*="-actions"], [class*="-hud-pills"]') ||
    document.querySelector('.hud-top, header')
  );
}

function findHubAnchor(container) {
  if (!container) return null;
  return (
    container.querySelector('#btn-leave, #btn-home') ||
    Array.from(container.children).find(
      (el) => el.tagName === 'A' && /(?:^|\/)home\.html(?:$|[?#])/i.test(el.getAttribute('href') || ''),
    ) ||
    null
  );
}

function populateSwitcherMenu(switcher) {
  let menu = switcher.querySelector('.db-switch-menu, .db-switcher-menu');
  if (!menu) {
    menu = document.createElement('div');
    menu.className = 'db-switch-menu db-switcher-menu';
    menu.setAttribute('role', 'menu');
    switcher.appendChild(menu);
  } else {
    menu.classList.add('db-switch-menu', 'db-switcher-menu');
    menu.setAttribute('role', 'menu');
  }

  // Ensure the full 35-world catalog scrolls cleanly without modifying shared CSS files.
  menu.style.maxHeight = 'min(70vh, 420px)';
  menu.style.overflowY = 'auto';
  menu.style.overscrollBehavior = 'contain';

  const current = getCurrentPageKey();
  const frag = document.createDocumentFragment();

  const hubLink = document.createElement('a');
  hubLink.className = 'db-switch-item db-switch-all';
  hubLink.href = 'home.html#discover';
  hubLink.setAttribute('role', 'menuitem');
  hubLink.style.marginTop = '0';
  hubLink.style.borderTop = 'none';
  hubLink.style.borderBottom = '1px solid rgba(255, 255, 255, 0.12)';
  hubLink.style.paddingTop = '8px';
  hubLink.style.paddingBottom = '9px';
  hubLink.style.marginBottom = '4px';
  hubLink.textContent = `← Hub (All ${WORLDS_CATALOG.length} Worlds)`;
  frag.appendChild(hubLink);

  for (const world of WORLDS_CATALOG) {
    const link = document.createElement('a');
    link.className = 'db-switch-item';
    link.href = world.href;
    link.setAttribute('role', 'menuitem');
    link.textContent = `${world.icon} ${world.title}`;

    const hrefLower = String(world.href || '').toLowerCase();
    const hrefFile = hrefLower.split('#')[0].split('?')[0];
    const isCurrent = hrefLower.includes('?')
      ? current.full === hrefLower
      : current.file === hrefFile && !(hrefFile === 'play.html' && current.full.includes('mode=build'));

    if (isCurrent) {
      link.classList.add('is-current');
      link.setAttribute('aria-current', 'page');
    }
    frag.appendChild(link);
  }

  menu.replaceChildren(frag);
}

function clampSwitcherMenu(switcher) {
  const menu = switcher?.querySelector('.db-switch-menu');
  const summary = switcher?.querySelector('summary');
  if (!menu || !summary || !switcher.open) return;
  const rect = summary.getBoundingClientRect();
  const vw = window.innerWidth || 390;
  const maxW = Math.min(240, vw - 16);
  menu.style.setProperty('position', 'fixed', 'important');
  menu.style.setProperty('width', `${maxW}px`, 'important');
  menu.style.setProperty('max-width', `${maxW}px`, 'important');
  menu.style.setProperty('top', `${Math.min(window.innerHeight - 120, Math.max(8, Math.round(rect.bottom + 6)))}px`, 'important');
  const desiredLeft = Math.round(rect.right - maxW);
  const clampedLeft = Math.max(8, Math.min(vw - maxW - 8, desiredLeft));
  menu.style.setProperty('left', `${clampedLeft}px`, 'important');
  menu.style.setProperty('right', 'auto', 'important');
}

function wireSwitcherInteractions(switcher) {
  if (!switcher || switcherWired.has(switcher)) return;
  switcherWired.add(switcher);

  const summary = switcher.querySelector('summary');
  if (summary) {
    summary.setAttribute('aria-haspopup', 'menu');
    summary.setAttribute('aria-expanded', switcher.open ? 'true' : 'false');
    summary.addEventListener('click', () => {
      requestAnimationFrame(() => {
        if (switcher.open) clampSwitcherMenu(switcher);
      });
    });
    switcher.addEventListener('toggle', () => {
      summary.setAttribute('aria-expanded', switcher.open ? 'true' : 'false');
      if (switcher.open) clampSwitcherMenu(switcher);
    });
    window.addEventListener('resize', () => {
      if (switcher.open) clampSwitcherMenu(switcher);
    });
  }

  document.addEventListener('pointerdown', (e) => {
    if (switcher.open && !switcher.contains(e.target)) {
      switcher.open = false;
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && switcher.open) {
      switcher.open = false;
      summary?.focus();
    }
  });
}

function ensureSwitcher(injectSwitcher) {
  let switcher = document.querySelector('.db-switcher');
  if (!switcher && !injectSwitcher) return null;

  if (!switcher) {
    const container = findActionsContainer(null);
    if (!container) return null;

    switcher = document.createElement('details');
    switcher.className = 'db-switcher';

    const summary = document.createElement('summary');
    summary.className = 'btn db-switch-btn';
    summary.title = 'Switch Game';
    summary.innerHTML = '⚡ <span>Switch</span>';
    switcher.appendChild(summary);

    const anchor = findHubAnchor(container);
    if (anchor) {
      container.insertBefore(switcher, anchor);
    } else {
      container.appendChild(switcher);
    }
  }

  populateSwitcherMenu(switcher);
  wireSwitcherInteractions(switcher);
  return switcher;
}

function syncMuteButton(btn) {
  if (!btn) return;
  const muted = isMuted();
  btn.textContent = muted ? '🔇' : '🔊';
  btn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  btn.setAttribute('aria-label', muted ? 'Unmute audio' : 'Mute audio');
  if (!btn.title) btn.title = 'Mute (M)';
}

function ensureMuteButton(switcher) {
  let btn = document.getElementById('btn-mute');
  let injected = false;

  if (!btn) {
    const container = findActionsContainer(switcher);
    if (container) {
      btn = document.createElement('button');
      btn.id = 'btn-mute';
      btn.type = 'button';
      btn.className = 'btn icon';
      btn.title = 'Mute (M)';
      btn.style.width = '44px';
      btn.style.height = '44px';
      btn.style.minWidth = '44px';
      btn.style.minHeight = '44px';
      btn.style.padding = '0';

      const anchor = switcher && switcher.parentElement === container ? switcher : findHubAnchor(container);
      if (anchor) {
        container.insertBefore(btn, anchor);
      } else {
        container.appendChild(btn);
      }

      btn.addEventListener('click', () => {
        toggleMute();
      });
      injected = true;
    }
  }

  if (btn) {
    syncMuteButton(btn);
    onVolumeChange(() => syncMuteButton(btn));
  }

  // Bind M shortcut without double-toggling games that already handle KeyM in their own main.js.
  if (injected && !muteShortcutBound) {
    muteShortcutBound = true;
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.code !== 'KeyM' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        if (isTypingTarget(e.target)) return;
        const beforeMuted = isMuted();
        queueMicrotask(() => {
          if (isMuted() === beforeMuted) {
            toggleMute();
          }
        });
      },
      { capture: true },
    );
  }

  return btn;
}

function updateOfflinePill() {
  const existing = document.getElementById('db-offline-pill');
  const offline = isSupabaseOffline();

  if (!offline || offlineDismissed) {
    if (existing) existing.remove();
    return;
  }
  if (existing) return;

  const pill = document.createElement('div');
  pill.id = 'db-offline-pill';
  pill.setAttribute('role', 'status');
  pill.setAttribute('aria-live', 'polite');
  Object.assign(pill.style, {
    position: 'fixed',
    bottom: '14px',
    left: '50%',
    transform: 'translateX(-50%)',
    zIndex: '65',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '10px',
    padding: '7px 12px 7px 14px',
    borderRadius: '999px',
    background: 'rgba(15, 23, 42, 0.94)',
    border: '1.5px solid rgba(250, 204, 21, 0.55)',
    color: '#fef08a',
    fontFamily: "var(--font-display, 'Plus Jakarta Sans', system-ui, sans-serif)",
    fontSize: '13px',
    fontWeight: '700',
    boxShadow: '0 10px 28px rgba(0, 0, 0, 0.5)',
    backdropFilter: 'blur(12px)',
    maxWidth: 'calc(100vw - 24px)',
    whiteSpace: 'nowrap',
  });

  const label = document.createElement('span');
  label.textContent = '📡 Offline mode — progress saved locally';
  pill.appendChild(label);

  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.textContent = '✕';
  dismiss.setAttribute('aria-label', 'Dismiss offline notice');
  Object.assign(dismiss.style, {
    background: 'rgba(255, 255, 255, 0.12)',
    border: 'none',
    borderRadius: '999px',
    color: '#f8fafc',
    width: '24px',
    height: '24px',
    display: 'grid',
    placeItems: 'center',
    cursor: 'pointer',
    fontSize: '12px',
    lineHeight: '1',
    padding: '0',
    flexShrink: '0',
  });
  dismiss.addEventListener('click', () => {
    offlineDismissed = true;
    pill.remove();
    if (offlinePollTimer) {
      clearInterval(offlinePollTimer);
      offlinePollTimer = null;
    }
  });
  pill.appendChild(dismiss);

  document.body?.appendChild(pill);
}

function initOfflineMonitor() {
  updateOfflinePill();
  window.addEventListener('offline', updateOfflinePill);
  window.addEventListener('online', () => {
    if (!isSupabaseOffline()) offlineDismissed = false;
    updateOfflinePill();
  });
  if (!offlinePollTimer) {
    offlinePollTimer = setInterval(updateOfflinePill, 4000);
  }
}

function getCurrentWorldMeta() {
  const current = getCurrentPageKey();
  return (
    WORLDS_CATALOG.find((w) => {
      const hrefLower = String(w.href || '').toLowerCase();
      const hrefFile = hrefLower.split('#')[0].split('?')[0];
      return hrefLower.includes('?')
        ? current.full === hrefLower
        : current.file === hrefFile && !(hrefFile === 'play.html' && current.full.includes('mode=build'));
    }) || null
  );
}

function toggleShellHelpModal() {
  let modal = document.getElementById('db-shell-help-modal');
  if (modal) {
    const nextHidden = !modal.hidden;
    modal.hidden = nextHidden;
    modal.style.display = nextHidden ? 'none' : 'grid';
    return;
  }
  const world = getCurrentWorldMeta();
  const customControls = document.body?.dataset?.controls || '';
  modal = document.createElement('div');
  modal.id = 'db-shell-help-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', 'Game Controls and Quick Actions');
  Object.assign(modal.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '10000',
    display: 'grid',
    placeItems: 'center',
    padding: '16px',
    background: 'rgba(7, 11, 25, 0.72)',
    backdropFilter: 'blur(8px)',
  });

  const card = document.createElement('div');
  Object.assign(card.style, {
    width: 'min(420px, 100%)',
    padding: '20px',
    borderRadius: '20px',
    background: 'rgba(15, 23, 42, 0.96)',
    border: '1.5px solid rgba(56, 189, 248, 0.38)',
    boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 24px 56px rgba(0, 0, 0, 0.65)',
    color: '#f8fafc',
    fontFamily: "var(--font, 'Plus Jakarta Sans', system-ui, sans-serif)",
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  });

  const title = document.createElement('div');
  title.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;';
  const h = document.createElement('strong');
  h.style.cssText = 'font-family:var(--font-display,sans-serif);font-size:1.1rem;';
  h.textContent = world ? `${world.icon} ${world.title}` : '🎮 DashBlox Controls';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.textContent = '✕';
  closeBtn.setAttribute('aria-label', 'Close Controls');
  closeBtn.style.cssText = 'width:36px;height:36px;border-radius:10px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.08);color:#fff;cursor:pointer;font-weight:700;';
  closeBtn.addEventListener('click', () => { modal.hidden = true; modal.style.display = 'none'; });
  title.append(h, closeBtn);

  const desc = document.createElement('p');
  desc.style.cssText = 'margin:0;font-size:0.86rem;color:#cbd5e1;line-height:1.45;';
  desc.textContent = customControls || world?.sub || 'Use keyboard/mouse or on-screen touch controls to play.';

  const keys = document.createElement('div');
  keys.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:0.8rem;color:#e2e8f0;';
  keys.innerHTML = [
    '<div style="padding:8px 10px;border-radius:10px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1)"><b>M</b> — Mute / Unmute</div>',
    '<div style="padding:8px 10px;border-radius:10px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1)"><b>?</b> — Toggle Help</div>',
    '<div style="padding:8px 10px;border-radius:10px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1)"><b>WASD / Arrows</b> — Move</div>',
    '<div style="padding:8px 10px;border-radius:10px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1)"><b>Esc</b> — Pause / Close</div>',
  ].join('');

  const actions = document.createElement('div');
  actions.style.cssText = 'display:flex;gap:8px;margin-top:4px;';
  const restartBtn = document.createElement('button');
  restartBtn.type = 'button';
  restartBtn.className = 'btn';
  restartBtn.style.cssText = 'flex:1;min-height:44px;border-radius:12px;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.1);color:#fff;font-weight:700;cursor:pointer;';
  restartBtn.textContent = '↻ Restart';
  restartBtn.addEventListener('click', () => location.reload());

  const hubBtn = document.createElement('a');
  hubBtn.href = 'home.html';
  hubBtn.style.cssText = 'flex:1;min-height:44px;display:inline-flex;align-items:center;justify-content:center;border-radius:12px;background:linear-gradient(180deg,#00b4ff,#3b82f6);color:#fff;font-weight:700;text-decoration:none;';
  hubBtn.textContent = '🏠 Hub';
  actions.append(restartBtn, hubBtn);

  card.append(title, desc, keys, actions);
  modal.appendChild(card);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) { modal.hidden = true; modal.style.display = 'none'; }
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) { modal.hidden = true; modal.style.display = 'none'; }
  });
  document.body?.appendChild(modal);
}

let helpShortcutBound = false;

function ensureHelpButton(switcher) {
  if (document.getElementById('btn-shell-help')) return document.getElementById('btn-shell-help');
  const container = findActionsContainer(switcher);
  if (!container) return null;
  const btn = document.createElement('button');
  btn.id = 'btn-shell-help';
  btn.type = 'button';
  btn.className = 'btn icon';
  btn.title = 'Controls & Quick Actions (?)';
  btn.setAttribute('aria-label', 'Controls & Quick Actions');
  btn.textContent = '?';
  btn.style.cssText = 'width:44px;height:44px;min-width:44px;min-height:44px;padding:0;font-weight:800;';
  const anchor = switcher && switcher.parentElement === container ? switcher : findHubAnchor(container);
  if (anchor) container.insertBefore(btn, anchor);
  else container.appendChild(btn);
  btn.addEventListener('click', toggleShellHelpModal);
  if (!helpShortcutBound) {
    helpShortcutBound = true;
    window.addEventListener('keydown', (e) => {
      if (e.key !== '?' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      e.preventDefault();
      toggleShellHelpModal();
    });
  }
  return btn;
}

function ensureFallbackSwitcherStyles(menu) {
  if (!menu || document.getElementById('db-shell-fallback-css')) return;
  try {
    if (typeof getComputedStyle === 'function' && getComputedStyle(menu).position === 'absolute') return;
  } catch { /* ignore */ }
  const style = document.createElement('style');
  style.id = 'db-shell-fallback-css';
  style.textContent = [
    '.db-switcher{position:relative;display:inline-flex;align-items:center}',
    '.db-switcher>summary{list-style:none;cursor:pointer;display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 12px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgba(15,23,42,.82);color:#f8fafc;font:700 13px/1 var(--font-display,system-ui,sans-serif)}',
    '.db-switcher>summary::-webkit-details-marker{display:none}',
    '.db-switch-menu{position:absolute;top:calc(100% + 8px);right:0;min-width:240px;padding:6px;border-radius:14px;background:rgba(15,23,42,.96);border:1px solid rgba(255,255,255,.16);box-shadow:0 16px 40px rgba(0,0,0,.55);z-index:9990;display:flex;flex-direction:column;gap:2px}',
    '.db-switch-item{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:9px;color:#e2e8f0;text-decoration:none;font:600 13px/1.25 system-ui,sans-serif;white-space:nowrap}',
    '.db-switch-item:hover{background:rgba(56,189,248,.16);color:#fff}',
    '.db-switch-item.is-current{background:rgba(56,189,248,.24);color:#7dd3fc}',
  ].join('');
  document.head?.appendChild(style);
}

function initWebGLSafetyGuard() {
  if (typeof document === 'undefined') return;
  document.addEventListener(
    'webglcontextlost',
    (e) => {
      if (e.defaultPrevented) return;
      if (document.getElementById('db-webgl-lost-banner')) return;
      const banner = document.createElement('div');
      banner.id = 'db-webgl-lost-banner';
      banner.setAttribute('role', 'alert');
      banner.style.cssText = 'position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:10001;display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:14px;background:rgba(15,23,42,.96);border:1.5px solid rgba(248,113,113,.6);color:#fecaca;font:700 13px/1.3 system-ui,sans-serif;box-shadow:0 12px 32px rgba(0,0,0,.55);';
      const txt = document.createElement('span');
      txt.textContent = '⚠️ Graphics context paused';
      const reload = document.createElement('button');
      reload.type = 'button';
      reload.textContent = '↻ Reload';
      reload.style.cssText = 'padding:6px 10px;border-radius:9px;border:none;background:#ef4444;color:#fff;font-weight:700;cursor:pointer;';
      reload.addEventListener('click', () => location.reload());
      banner.append(txt, reload);
      document.body?.appendChild(banner);
    },
    true,
  );
}

function ensureShellResponsiveCss() {
  if (document.getElementById('db-shell-responsive-css')) return;
  const st = document.createElement('style');
  st.id = 'db-shell-responsive-css';
  st.textContent = '@media (max-width:600px){#db-pet-perk-pill .db-pill-txt,#db-edu-boost-pill .db-pill-txt{display:none}#db-pet-perk-pill,#db-edu-boost-pill{padding:0 8px !important;min-height:34px !important}}';
  document.head?.appendChild(st);
}

function ensurePetPerkBadge(switcher) {
  if (document.getElementById('db-pet-perk-pill')) return document.getElementById('db-pet-perk-pill');
  const session = getSession();
  if (!session?.username) return null;
  const perks = getPetPerks(getEquipped(session.username));
  if (!perks.petItem) return null;
  const container = findActionsContainer(switcher);
  if (!container) return null;

  ensureShellResponsiveCss();
  const pill = document.createElement('a');
  pill.id = 'db-pet-perk-pill';
  pill.href = 'home.html#shop';
  pill.title = `${perks.petItem.name}: ${perks.label} (Active in all games!)`;
  pill.setAttribute('aria-label', pill.title);
  pill.style.cssText = 'display:inline-flex;align-items:center;gap:4px;min-height:36px;padding:0 9px;border-radius:999px;background:rgba(15,23,42,.82);border:1px solid rgba(56,189,248,.4);color:#e0f2fe;font:700 12px/1 var(--font-display,system-ui,sans-serif);text-decoration:none;white-space:nowrap;flex-shrink:0;';
  const pct = Math.round(Math.max(perks.coinBonus || 0, perks.xpBonus || 0) * 100);
  pill.innerHTML = `<span>${perks.petItem.icon}</span><span class="db-pill-txt">+${pct}%</span>`;

  const anchor = switcher && switcher.parentElement === container ? switcher : findHubAnchor(container);
  if (anchor) container.insertBefore(pill, anchor);
  else container.appendChild(pill);
  return pill;
}

let petToastBound = false;
let lastPetToastAt = 0;

function initPetRewardToast() {
  if (petToastBound || typeof window === 'undefined') return;
  petToastBound = true;
  window.addEventListener('dashblox:reward', (e) => {
    const d = e?.detail || {};
    if (!d.petItem || (!d.petCoinBonus && !d.petXpBonus)) return;
    const now = Date.now();
    if (now - lastPetToastAt < 4500) return;
    lastPetToastAt = now;

    const parts = [];
    if (d.petCoinBonus > 0) parts.push(`+${d.petCoinBonus} DB`);
    if (d.petXpBonus > 0) parts.push(`+${d.petXpBonus} XP`);

    let toast = document.getElementById('db-pet-reward-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'db-pet-reward-toast';
      toast.setAttribute('role', 'status');
      toast.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:9995;display:flex;align-items:center;gap:8px;padding:8px 12px;border-radius:12px;background:rgba(15,23,42,.92);border:1px solid rgba(56,189,248,.45);color:#f0f9ff;font:700 12.5px/1.2 var(--font-display,system-ui,sans-serif);box-shadow:0 10px 24px rgba(0,0,0,.45);pointer-events:none;transition:opacity .25s ease;';
      document.body?.appendChild(toast);
    }
    toast.textContent = `${d.petItem.icon} ${d.petItem.name} bonus: ${parts.join(' · ')}`;
    toast.style.opacity = '1';
    clearTimeout(toast._hideTimer);
    toast._hideTimer = setTimeout(() => {
      toast.style.opacity = '0';
    }, 2400);
  });
}

function applyEquippedSkinTheme(session) {
  if (!session?.username || typeof document === 'undefined') return null;
  const eq = getEquipped(session.username);
  const theme = getEquippedTheme(eq);
  if (!theme) return null;
  document.documentElement?.style.setProperty('--db-skin-accent', theme.primary);
  document.documentElement?.style.setProperty('--db-skin-glow', theme.glow);
  if (document.body) {
    document.body.dataset.equippedSkin = eq.skin || '';
    document.body.dataset.equippedAura = eq.aura || '';
  }
  if (!document.getElementById('db-skin-theme-css')) {
    const st = document.createElement('style');
    st.id = 'db-skin-theme-css';
    st.textContent = '.db-switcher>summary,#btn-mute,#btn-shell-help,#db-pet-perk-pill{border-color:var(--db-skin-accent,rgba(255,255,255,.2)) !important;box-shadow:0 0 12px var(--db-skin-glow,transparent)}';
    document.head?.appendChild(st);
  }
  return theme;
}

export function initGameShell(opts = {}) {
  const injectSwitcher = opts.injectSwitcher !== false;
  const switcher = ensureSwitcher(injectSwitcher);
  if (switcher) ensureFallbackSwitcherStyles(switcher.querySelector('.db-switch-menu'));
  const muteBtn = ensureMuteButton(switcher);
  const helpBtn = ensureHelpButton(switcher);
  const petPill = ensurePetPerkBadge(switcher);

  const session = getSession();
  applyEquippedSkinTheme(session);
  if (session?.username && hasEducationBoost(session.username) && !document.getElementById('db-edu-boost-pill')) {
    const container = findActionsContainer(switcher);
    if (container) {
      const eduPill = document.createElement('a');
      eduPill.id = 'db-edu-boost-pill';
      eduPill.href = 'education.html';
      eduPill.title = '2x DashBitz Homework Boost active!';
      eduPill.style.cssText = 'display:inline-flex;align-items:center;gap:4px;min-height:36px;padding:0 9px;border-radius:999px;background:rgba(20,83,45,.86);border:1px solid rgba(74,222,128,.5);color:#dcfce7;font:700 12px/1 var(--font-display,system-ui,sans-serif);text-decoration:none;white-space:nowrap;flex-shrink:0;';
      eduPill.innerHTML = '<span>🎓</span><span class="db-pill-txt">2x DB</span>';
      const anchor = switcher && switcher.parentElement === container ? switcher : findHubAnchor(container);
      if (anchor) container.insertBefore(eduPill, anchor);
      else container.appendChild(eduPill);
    }
  }

  if (!initialized) {
    initialized = true;
    initOfflineMonitor();
    initWebGLSafetyGuard();
    initPetRewardToast();
    applySavedMacTheme();
  } else {
    updateOfflinePill();
  }

  return { switcher, muteBtn, helpBtn, petPill };
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initGameShell(), { once: true });
  } else {
    initGameShell();
  }
}
