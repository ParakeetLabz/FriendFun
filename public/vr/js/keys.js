// VoxelRush keyboard layer: play every screen without clicking.
// - Any visible overlay/menu (shell start/game-over panel, 1v1 chooser, game menus marked [data-kbmenu] or class .kb-menu):
//   ↑↓←→ / Tab move a visible focus ring, Enter/Space pick, 1–9 pick the Nth button, Esc = back/close.
// - Desktop-only key hint strip (shell passes text).
// Exported: kbMenus(opts) is called once by the shells; kbHint(text) shows/updates the hint.
const CSS = `.kb-focus,.over .btn:focus-visible,.dl-b:focus-visible,button:focus-visible,a:focus-visible,input:focus-visible{outline:3px solid #ffd23f!important;outline-offset:3px;box-shadow:0 0 0 6px #ffd23f33!important}
.kb-hint{position:fixed;left:12px;bottom:10px;z-index:6;pointer-events:none;font:700 12px system-ui,sans-serif;color:#cfd6f5;background:rgba(11,16,32,.72);border:1px solid #2a3566;border-radius:10px;padding:6px 10px;max-width:calc(100vw - 24px);line-height:1.5}
.kb-hint kbd{display:inline-block;min-width:18px;text-align:center;background:#1c2547;border:1px solid #3a4680;border-bottom-width:2px;border-radius:5px;padding:0 4px;margin:0 1px;font:800 11px system-ui,sans-serif;color:#fff}
.kb-num{display:inline-block;font-size:11px;font-weight:900;opacity:.65;margin-right:6px}
@media not ((hover:hover) and (pointer:fine)){.kb-hint,.kb-num{display:none!important}}`;
export const DESKTOP = matchMedia('(hover:hover) and (pointer:fine)').matches;
let installed = false;
const visible = el => { if (!el || !el.isConnected) return false; const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false;
  for (let n = el; n && n !== document.body; n = n.parentElement) { const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false; } return true; };
// topmost visible overlay = last in DOM order with the highest z-index
function activeMenu() {
  const cands = [...document.querySelectorAll('.over:not(.hide), .dl-ov:not(.hide), [data-kbmenu], .kb-menu, .vr-pause:not(.hide)')].filter(visible);
  if (!cands.length) return null;
  cands.sort((a, b) => (+getComputedStyle(a).zIndex || 0) - (+getComputedStyle(b).zIndex || 0));
  return cands[cands.length - 1];
}
const items = m => [...m.querySelectorAll('button:not([disabled]), a[href], input:not([type=hidden]), [data-kb]')].filter(visible);
export function kbMenus(o = {}) {
  if (installed) return; installed = true;
  const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s);
  let lastMenu = null;
  addEventListener('keydown', e => {
    const m = activeMenu(); if (!m) { lastMenu = null; return; }
    const its = items(m); if (!its.length) return;
    const typing = e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
    let i = its.indexOf(document.activeElement);
    if (m !== lastMenu || i < 0) { lastMenu = m; if (!typing) { const def = its.find(x => x.classList.contains('btn') || x.matches('[data-kbdefault]')) || its.find(x => x.tagName === 'BUTTON') || its[0];
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) { def.focus({ preventScroll: true }); e.preventDefault(); e.stopImmediatePropagation(); return; } i = -1; } }
    const k = e.code;
    if (typing) { if (k === 'Enter') { const nx = its[its.indexOf(e.target) + 1]; if (nx && nx.tagName === 'BUTTON') { nx.click(); e.preventDefault(); e.stopImmediatePropagation(); } }
      else if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Escape') { const j = its.indexOf(e.target) + (k === 'ArrowUp' ? -1 : 1); (its[(j + its.length) % its.length]).focus(); e.preventDefault(); e.stopImmediatePropagation(); }
      return; }
    const mv = d => { const j = i < 0 ? 0 : (i + d + its.length) % its.length; its[j].focus({ preventScroll: true }); e.preventDefault(); e.stopImmediatePropagation(); };
    if (k === 'ArrowDown' || k === 'ArrowRight' || (k === 'Tab' && !e.shiftKey) || k === 'KeyS' || k === 'KeyD') return mv(1);
    if (k === 'ArrowUp' || k === 'ArrowLeft' || (k === 'Tab' && e.shiftKey) || k === 'KeyW' || k === 'KeyA') return mv(-1);
    if (/^Digit[1-9]$|^Numpad[1-9]$/.test(k)) { const btns = its.filter(x => x.tagName === 'BUTTON'); const b = btns[+k.slice(-1) - 1]; if (b) { b.focus(); b.click(); e.preventDefault(); e.stopImmediatePropagation(); } return; }
    if (k === 'Enter' || k === 'Space' || k === 'NumpadEnter') { if (e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      const t = i >= 0 ? its[i] : (its.find(x => x.classList.contains('btn') || x.matches('[data-kbdefault]')) || its.find(x => x.tagName === 'BUTTON'));
      if (t) { e.preventDefault(); e.stopImmediatePropagation(); t.tagName === 'INPUT' ? t.focus() : t.click(); } return; }
    if (k === 'Escape' && o.onEscMenu) { if (o.onEscMenu(m) !== false) { e.preventDefault(); e.stopImmediatePropagation(); } }
  }, true);
  // number labels on menu buttons (desktop only, purely visual)
  if (DESKTOP) { const tag = () => { const m = activeMenu(); if (!m) return; items(m).filter(x => x.tagName === 'BUTTON').forEach((b, n) => { if (n < 9 && !b.querySelector('.kb-num') && b.textContent.trim().length > 1 && !b.closest('.pad')) { const sp = document.createElement('span'); sp.className = 'kb-num'; sp.textContent = n + 1; b.prepend(sp); } }); };
    new MutationObserver(() => requestAnimationFrame(tag)).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] }); setTimeout(tag, 50); }
}
let hintEl = null;
export function kbHint(html) {
  if (!DESKTOP) return;
  if (!hintEl) { hintEl = document.createElement('div'); hintEl.className = 'kb-hint'; document.body.appendChild(hintEl); }
  hintEl.innerHTML = html; hintEl.style.display = html ? '' : 'none';
}
export const kbd = s => s.replace(/\[([^\]]+)\]/g, '<kbd>$1</kbd>');
