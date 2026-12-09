// VoxelRush admin messages: on-screen notice for broadcasts, coin notes and "removed by an admin".
// Used by mp.js (players in rooms, instant) and social.js (signed-in players anywhere, with the 60 s ping). Same id is shown once.
const SEEN = 'voxelrush_admseen';
function seen(id) {
  if (!id) return false;
  let l = []; try { l = JSON.parse(localStorage.getItem(SEEN) || '[]'); } catch { }
  if (l.includes(id)) return true;
  l.push(id); try { localStorage.setItem(SEEN, JSON.stringify(l.slice(-60))); } catch { } return false;
}
function css() {
  if (document.getElementById('vr-adm-css')) return;
  const s = document.createElement('style'); s.id = 'vr-adm-css';
  s.textContent = `.vr-adm{position:fixed;left:50%;top:calc(14px + env(safe-area-inset-top));transform:translate(-50%,-20px);opacity:0;z-index:2147483000;max-width:min(92vw,520px);
  background:#14181f;color:#fff;border:2px solid #ffd447;border-radius:14px;padding:12px 16px 12px 14px;font:600 15px/1.35 system-ui,-apple-system,Segoe UI,sans-serif;
  box-shadow:0 10px 30px rgba(0,0,0,.45);display:flex;gap:10px;align-items:flex-start;transition:opacity .25s,transform .25s;pointer-events:auto}
  .vr-adm.on{opacity:1;transform:translate(-50%,0)}.vr-adm b{color:#ffd447;font-size:12px;letter-spacing:.06em;text-transform:uppercase;display:block;margin-bottom:2px}
  .vr-adm.red{border-color:#ff6b6b}.vr-adm.red b{color:#ff8a8a}.vr-adm button{margin-left:auto;background:none;border:0;color:#aab;font-size:18px;cursor:pointer;padding:0 0 0 6px}`;
  document.head.appendChild(s);
}
// opt: { kick, close, coins: {delta, now} }
export function adminMsg(id, text, opt = {}) {
  if (!text || seen(id)) return;
  if (opt.coins && typeof opt.coins.now === 'number') { try { localStorage.setItem('voxelrush_coins', String(opt.coins.now)); dispatchEvent(new CustomEvent('vr-coins', { detail: opt.coins })); } catch { } }
  const go = opt.kick || opt.close;
  const show = () => {
    css(); const d = document.createElement('div'); d.className = 'vr-adm' + (go ? ' red' : ''); d.setAttribute('role', 'alert');
    const t = document.createElement('div'); const h = document.createElement('b'); h.textContent = go ? 'VoxelRush admin' : 'Message from VoxelRush'; t.appendChild(h);
    t.appendChild(document.createTextNode(text + (go ? ' Taking you back to the hub…' : ''))); d.appendChild(t);
    const x = document.createElement('button'); x.setAttribute('aria-label', 'Close'); x.textContent = '×'; x.onclick = () => d.remove(); d.appendChild(x);
    document.body.appendChild(d); requestAnimationFrame(() => d.classList.add('on'));
    if (!go) setTimeout(() => { d.classList.remove('on'); setTimeout(() => d.remove(), 300); }, 7000);
  };
  document.body ? show() : addEventListener('DOMContentLoaded', show);
  if (go) setTimeout(() => { location.href = '/'; }, 4000);
}
