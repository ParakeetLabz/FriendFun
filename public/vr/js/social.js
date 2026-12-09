// VoxelRush social client: coins, presence (for friends), profile cache. Signed-in players only; guests are untouched.
import { token } from './account.js?v=1';
export async function api(path, data) {
  const t = token(); if (!t) { const e = new Error('Sign in first'); e.status = 401; throw e; }
  let r; try { r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + t }, body: JSON.stringify(data || {}) }); }
  catch { throw new Error('Can\u2019t reach VoxelRush. Check your connection.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'Something went wrong (' + r.status + ')'); e.status = r.status; e.data = j; throw e; }
  return j;
}
export function cacheProfile(p) {
  if (!p) return; if (p.look) localStorage.setItem('voxelrush_look', JSON.stringify(p.look));
  if (typeof p.coins === 'number') localStorage.setItem('voxelrush_coins', String(p.coins));
}
export async function profile() { const p = await api('/api/profile'); cacheProfile(p); return p; }
export const coinsCached = () => { const v = localStorage.getItem('voxelrush_coins'); return v == null ? null : +v; };

// Coins for finishing a game (server caps per game and per day). el = element to show "+N coins" in.
export async function earn(game, score, el) {
  if (!token()) { if (el) el.innerHTML = '<a href="../index.html" style="color:var(--yel);font-weight:700">Sign in</a> to earn coins for the Market'; return; }
  try {
    const r = await api('/api/coins/earn', { game, score: Number(score) || 0 });
    if (typeof r.coins === 'number') localStorage.setItem('voxelrush_coins', String(r.coins));
    if (el) el.innerHTML = r.added > 0 ? `<b style="color:var(--yel)">+${r.added} coins</b> · you have ${r.coins}` : r.reason === 'day' ? 'Daily coin limit reached — come back tomorrow' : r.reason === 'game' ? 'Coin limit for this game today — try another game' : `You have ${r.coins} coins`;
  } catch (e) { if (e.status === 401) { if (el) el.textContent = ''; } }
}

// Presence: tells friends you're online (and which room you're in, so they can join). Every 60 s while the tab is visible.
let timer = null, cur = { game: '', room: '' };
export function presence(game = '', room = '') {
  cur = { game, room }; if (!token()) return;
  if (!presence.p) { presence.p = 1; profile().catch(() => { }); } // refresh cached look/coins for next time
  const ping = () => { if (document.visibilityState !== 'hidden' && token()) api('/api/ping', { ...cur, since: +localStorage.getItem('voxelrush_admsince') || Date.now() - 300000 }).then(r => {
    if (!r || !Array.isArray(r.msgs)) return; if (r.now) localStorage.setItem('voxelrush_admsince', String(r.now - 5000));
    if (r.msgs.length) import('./admin-msg.js?v=1').then(m => { for (const x of r.msgs) m.adminMsg(x.id, x.m); profile().catch(() => { }); }).catch(() => { });
  }).catch(() => { }); };
  ping(); clearInterval(timer); timer = setInterval(ping, 60000);
  if (!presence.v) { presence.v = 1; document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') ping(); }); }
}
