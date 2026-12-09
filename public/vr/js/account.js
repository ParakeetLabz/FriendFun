// VoxelRush accounts (client). Token lives in localStorage on voxelrush.pages.dev only.
const TK = 'voxelrush_token', UK = 'voxelrush_user';
export const token = () => localStorage.getItem(TK);
export const user = () => (token() && localStorage.getItem(UK)) || null;
async function call(path, data, auth) {
  const h = { 'content-type': 'application/json' }; if (auth && token()) h.authorization = 'Bearer ' + token();
  let r; try { r = await fetch(path, { method: 'POST', headers: h, body: JSON.stringify(data || {}) }); } catch { throw new Error('Can\u2019t reach VoxelRush. Check your connection.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'Something went wrong (' + r.status + ')'); e.status = r.status; e.data = j; throw e; }
  return j;
}
function save(j) { localStorage.setItem(TK, j.token); localStorage.setItem(UK, j.username); dispatchEvent(new Event('vr-auth')); return j.username; }
export const signIn = (username, password) => call('/api/login', { username, password }).then(save);
export const signUp = (username, password) => call('/api/signup', { username, password }).then(save);
export async function signOut() { try { await call('/api/logout', {}, true); } catch { } localStorage.removeItem(TK); localStorage.removeItem(UK); dispatchEvent(new Event('vr-auth')); }
export async function check() { // drop a dead token
  if (!token()) return null;
  try { const r = await fetch('/api/me', { headers: { authorization: 'Bearer ' + token() } }); if (r.status === 401) { localStorage.removeItem(TK); localStorage.removeItem(UK); dispatchEvent(new Event('vr-auth')); return null; } if (r.ok) { const j = await r.json(); localStorage.setItem(UK, j.username); return j.username; } } catch { }
  return user();
}
export const extToken = ret => call('/api/ext-token', { return: ret }, true);
export const RENAME_COST = 250; // VoxelCoins to change your username
export const getProfile = () => call('/api/profile', {}, true);
export async function renameUsername(newName) {
  const j = await call('/api/account/rename', { newName }, true);
  localStorage.setItem(UK, j.username);
  if (typeof j.coins === 'number') localStorage.setItem('voxelrush_coins', String(j.coins));
  dispatchEvent(new Event('vr-auth')); return j;
}
export const changePassword = (current, password) => call('/api/account/password', { current, password }, true);
// Profile-picture poses: the same states js/player.js animatePlayer already
// knows (standing poses only — no swimming or sitting-in-water poses).
export const POSES = [
  { id: 'idle', name: 'Standing', blurb: 'Relaxed, ready for anything.' },
  { id: 'wave', name: 'Wave', blurb: 'A friendly hello.' },
  { id: 'cheer', name: 'Cheer', blurb: 'Arms up — you did it!' },
  { id: 'dance', name: 'Dance', blurb: 'Bouncy and full of energy.' },
  { id: 'jump', name: 'Jump', blurb: 'Mid-air, full of beans.' },
  { id: 'sit', name: 'Sit', blurb: 'Taking a breather.' },
];
export async function savePose(pose) {
  const j = await call('/api/look', { pose }, true);
  const look = (() => { try { return JSON.parse(localStorage.getItem('voxelrush_look') || '{}'); } catch { return {}; } })();
  look.pose = j.look && j.look.pose ? j.look.pose : pose;
  localStorage.setItem('voxelrush_look', JSON.stringify(look));
  dispatchEvent(new Event('vr-auth')); return j;
}

// Public profile (GET, no sign-in needed to view someone else). Sends the
// token when signed in so the server can say how you relate to them.
export async function getPublicProfile(name) {
  const h = {}; if (token()) h.authorization = 'Bearer ' + token();
  let r; try { r = await fetch('/api/profile/' + encodeURIComponent(name), { headers: h }); } catch { throw new Error('Can’t reach VoxelRush. Check your connection.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'Something went wrong (' + r.status + ')'); e.status = r.status; e.data = j; throw e; }
  return j;
}

// Shared 3D character preview (the same setup as the Market preview):
// renders the player's look in a pose on a canvas; drag spins it, and it
// turns slowly on its own. The pose is read through getPose() so the
// settings dialog can change poses live. Returns a stop() function.
export function previewCharacter(cv, look, getPose) {
  let dead = false;
  (async () => {
    try {
      const [{ T }, { buildPlayer, animatePlayer }, { resolveLook }] = await Promise.all([
        import('./three-load.js?v=1'), import('./player.js?v=1'), import('./items.js?v=1')]);
      if (dead || !cv || !cv.isConnected) return;
      const R = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
      R.setPixelRatio(Math.min(2, devicePixelRatio || 1));
      const S = new T.Scene(); const C = new T.PerspectiveCamera(32, 1, 0.1, 100);
      C.position.set(0, 3.4, 15); C.lookAt(0, 2.9, 0);
      S.add(new T.HemisphereLight(0xdfe8ff, 0x303050, 1.4));
      const d = new T.DirectionalLight(0xffffff, 2.2); d.position.set(4, 8, 6); S.add(d);
      const fl = new T.Mesh(new T.CylinderGeometry(3.2, 3.4, 0.4, 32), new T.MeshStandardMaterial({ color: 0x1c2547, roughness: .8 })); fl.position.y = -0.2; S.add(fl);
      const rig = buildPlayer(resolveLook(look || {}), 'smile'); S.add(rig);
      let spin = 0, drag = null, last = performance.now();
      cv.addEventListener('pointerdown', e => { drag = e.clientX; cv.setPointerCapture(e.pointerId); });
      cv.addEventListener('pointermove', e => { if (drag != null) { spin += (e.clientX - drag) * 0.012; drag = e.clientX; } });
      cv.addEventListener('pointerup', () => { drag = null; });
      const loop = t => { if (dead || !cv.isConnected) return;
        const dt = Math.min(0.05, (t - last) / 1000); last = t;
        const w = cv.clientWidth, h = cv.clientHeight;
        if (w && cv.width !== Math.floor(w * R.getPixelRatio())) { R.setSize(w, h, false); C.aspect = w / h; C.updateProjectionMatrix(); }
        if (drag == null) spin += dt * 0.6; rig.rotation.y = spin; animatePlayer(rig, getPose(), t / 1000, dt); R.render(S, C);
        requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    } catch { if (cv && cv.isConnected) cv.replaceWith(Object.assign(document.createElement('p'), { className: 'fine', textContent: '3D preview could not load on this device.' })); }
  })();
  return () => { dead = true; };
}

const CSS = `.vr-auth{position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;background:rgba(5,8,18,.75);padding:18px}
.vr-auth .panel{position:relative}.vr-auth input{display:block;width:100%;margin:8px 0;background:var(--panel2);border:1px solid var(--line);color:var(--text);border-radius:10px;padding:12px;font-size:16px}
.vr-auth .err{color:#ff8a8a;min-height:18px;font-size:13px;margin-top:4px}.vr-auth .sw{background:none;border:0;color:var(--cool);font-weight:700;margin-top:12px;cursor:pointer;font-size:14px}
.vr-auth .x{position:absolute;top:8px;right:10px;background:none;border:0;color:var(--muted);font-size:22px;cursor:pointer}
.vr-auth .sub{color:var(--muted);font-size:13px;line-height:1.5;margin:4px 0 10px}.vr-auth h3{margin:18px 0 2px;font-size:15px}
.vr-auth .ok{color:#7be495;min-height:18px;font-size:13px;margin-top:4px}.vr-auth .coinline{font-weight:800;color:var(--yel)}
.vr-auth .fine{color:var(--muted);font-size:12px;line-height:1.5;margin:4px 0 0}.vr-auth .confirm{border:1px solid var(--yel);border-radius:10px;padding:10px;margin-top:8px}
.vr-auth .pstats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0}.vr-auth .pstat{background:var(--panel2);border:1px solid var(--line);border-radius:10px;padding:9px 12px}.vr-auth .pstat b{display:block;font-size:17px}.vr-auth .pstat small{color:var(--muted);font-size:12px}.vr-auth .pname{font-size:22px;margin:2px 0}.vr-auth .pstatus{color:var(--muted);font-size:13px}.vr-auth .dot{width:10px;height:10px;border-radius:50%;background:#56607f;display:inline-block;vertical-align:middle;margin-right:6px}.vr-auth .dot.on{background:#3fd65a;box-shadow:0 0 8px #3fd65a}
.vr-auth .posebtn{background:var(--panel2);border:1px solid var(--line);color:var(--text);border-radius:999px;padding:7px 12px;font-size:13px;cursor:pointer}
.vr-auth .posebtn.on{background:var(--yel);color:#1a0a00;border-color:var(--yel);font-weight:800}.vr-auth .panel{max-height:calc(100vh - 36px);overflow:auto}`;
export function authForm(host, { title, onDone, closable = true } = {}) {
  if (!document.getElementById('vr-auth-css')) { const s = document.createElement('style'); s.id = 'vr-auth-css'; s.textContent = CSS; document.head.appendChild(s); }
  let mode = 'in';
  const wrap = document.createElement('div'); wrap.className = 'vr-auth';
  wrap.innerHTML = `<div class="panel">${closable ? '<button class="x" aria-label="Close">×</button>' : ''}<h2></h2><p class="sub"></p>
  <input id="vru" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="Username" maxlength="20">
  <input id="vrp" type="password" autocomplete="current-password" placeholder="Password" maxlength="100">
  <input id="vrp2" type="password" autocomplete="new-password" placeholder="Type the password again" maxlength="100">
  <div class="err"></div><button class="btn go"></button><br><button class="sw"></button></div>`;
  const q = s => wrap.querySelector(s);
  const paint = () => { q('h2').textContent = mode === 'in' ? (title || 'Sign in') : 'Create account';
    q('.sub').textContent = mode === 'in' ? 'Use your VoxelRush account.' : 'Pick a username (3\u201320 letters, numbers or _) and a password (6+).';
    q('#vrp2').style.display = mode === 'in' ? 'none' : ''; q('#vrp').autocomplete = mode === 'in' ? 'current-password' : 'new-password';
    q('.go').textContent = mode === 'in' ? 'Sign in' : 'Create account'; q('.sw').textContent = mode === 'in' ? 'New here? Create an account' : 'Have an account? Sign in'; q('.err').textContent = ''; };
  const close = () => wrap.remove();
  q('.sw').onclick = () => { mode = mode === 'in' ? 'up' : 'in'; paint(); };
  if (closable) { q('.x').onclick = close; wrap.addEventListener('click', e => { if (e.target === wrap) close(); }); }
  const go = async () => {
    const u = q('#vru').value.trim(), p = q('#vrp').value;
    if (mode === 'up' && p !== q('#vrp2').value) { q('.err').textContent = 'The passwords don\u2019t match.'; return; }
    q('.go').disabled = true; q('.err').textContent = '';
    try { const name = await (mode === 'in' ? signIn(u, p) : signUp(u, p)); close(); onDone && onDone(name); }
    catch (e) { q('.err').textContent = e.message; } finally { q('.go').disabled = false; }
  };
  q('.go').onclick = go; wrap.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  paint(); (host || document.body).appendChild(wrap); setTimeout(() => q('#vru').focus(), 50);
  return wrap;
}

// Account settings: change username (250 VoxelCoins), profile-picture pose,
// change password. Opens as a dialog over the page that opened it.
export function accountSettings(host) {
  if (!user()) { authForm(host, {}); return null; }
  if (!document.getElementById('vr-auth-css')) { const s = document.createElement('style'); s.id = 'vr-auth-css'; s.textContent = CSS; document.head.appendChild(s); }
  const wrap = document.createElement('div'); wrap.className = 'vr-auth';
  wrap.innerHTML = `<div class="panel"><button class="x" aria-label="Close">×</button><h2>Account settings</h2>
  <p class="sub" id="vs-who">Signed in.</p>
  <p class="sub"><span class="coinline" id="vs-coins">…</span> <span id="vs-earned"></span></p>
  <h3>Change username</h3>
  <p class="fine">3–20 letters, numbers or _. Costs <b>250 VoxelCoins</b>. Your password, coins, Market items, look, game progress and friends all move with you.</p>
  <input id="vs-name" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="New username" maxlength="20">
  <div class="err" id="vs-err"></div>
  <div class="confirm" id="vs-confirm" style="display:none"><p class="fine" id="vs-confirm-text"></p><button class="btn go" id="vs-yes">Yes, change it</button> <button class="sw" id="vs-no">Cancel</button></div>
  <button class="btn go" id="vs-rename">Change username — 250 coins</button>
  <div class="ok" id="vs-ok"></div>
  <h3>Profile picture pose</h3>
  <p class="fine">Pick how your character stands in your profile picture. This is the pose shown in the Market preview. Free — no coins.</p>
  <canvas id="vs-pv" width="260" height="190" style="width:100%;max-width:260px;display:block;margin:6px auto;border-radius:12px;background:#141a33"></canvas>
  <div id="vs-poses" style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center"></div>
  <p class="fine" id="vs-poseblurb" style="text-align:center"></p>
  <button class="btn go" id="vs-savepose" style="margin-top:8px">Save this pose</button>
  <div class="ok" id="vs-pose-ok"></div>
  <h3>Change password</h3>
  <input id="vs-cur" type="password" autocomplete="current-password" placeholder="Current password" maxlength="100">
  <input id="vs-new" type="password" autocomplete="new-password" placeholder="New password (6+)" maxlength="100">
  <input id="vs-new2" type="password" autocomplete="new-password" placeholder="Type the new password again" maxlength="100">
  <div class="err" id="vs-pwerr"></div><button class="btn go" id="vs-pw">Change password</button>
  <div class="ok" id="vs-pwok"></div></div>`;
  const q = s => wrap.querySelector(s);
  let me = user(), coins = null, look = null, pose = 'idle', stopPreview = null;
  const close = () => { if (stopPreview) stopPreview(); wrap.remove(); };
  q('.x').onclick = close; wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
  // ---- pose preview: the same 3D preview the Market uses (buildPlayer + animatePlayer) ----
  function startPreview() {
    const cv = q('#vs-pv'); if (!cv) return;
    stopPreview = previewCharacter(cv, look, () => pose);
  }
  const paintPoses = () => {
    q('#vs-poses').innerHTML = POSES.map(p => `<button class="posebtn ${p.id === pose ? 'on' : ''}" data-p="${p.id}">${p.name}</button>`).join('');
    q('#vs-poseblurb').textContent = (POSES.find(p => p.id === pose) || {}).blurb || '';
    q('#vs-poses').querySelectorAll('[data-p]').forEach(b => b.onclick = () => { pose = b.dataset.p; q('#vs-pose-ok').textContent = ''; paintPoses(); });
  };
  paintPoses();
  // ---- load the account: coins, items owned, saved pose ----
  getProfile().then(p => {
    me = p.username; look = p.look || null; pose = (p.look && p.look.pose) || 'idle'; coins = p.coins;
    q('#vs-who').textContent = 'Signed in as ' + me + '.';
    q('#vs-coins').textContent = coins + ' VoxelCoins';
    q('#vs-earned').textContent = `· earned ${p.earnedToday || 0} today (up to ${p.dayCap || 300} a day) · ${((p.owned || []).length)} item${(p.owned || []).length === 1 ? '' : 's'} owned`;
    paintPoses(); startPreview();
  }).catch(e => { q('#vs-who').textContent = 'Signed in as ' + me + '.'; q('#vs-coins').textContent = ''; startPreview(); });
  // ---- rename (250 coins, confirm first) ----
  q('#vs-rename').onclick = () => {
    const nn = q('#vs-name').value.trim();
    q('#vs-err').textContent = ''; q('#vs-ok').textContent = '';
    if (!/^[A-Za-z0-9_]{3,20}$/.test(nn)) { q('#vs-err').textContent = 'New username must be 3–20 letters, numbers or _.'; return; }
    if (nn === me) { q('#vs-err').textContent = 'That is already your username.'; return; }
    if (coins != null && coins < RENAME_COST) { q('#vs-err').textContent = `You have ${coins} coins — you need ${RENAME_COST - coins} more to change your username. Play games to earn up to 300 a day.`; return; }
    q('#vs-confirm-text').textContent = `Change your username from ${me} to ${nn} for 250 coins? You will have ${coins == null ? '?' : coins - RENAME_COST} left.`;
    q('#vs-confirm').style.display = '';
  };
  q('#vs-no').onclick = () => { q('#vs-confirm').style.display = 'none'; };
  q('#vs-yes').onclick = async () => {
    const nn = q('#vs-name').value.trim(); q('#vs-yes').disabled = true;
    try {
      const j = await renameUsername(nn); coins = j.coins; me = j.username;
      q('#vs-confirm').style.display = 'none'; q('#vs-who').textContent = 'Signed in as ' + me + '.';
      q('#vs-coins').textContent = coins + ' VoxelCoins';
      q('#vs-ok').textContent = 'Your username is now ' + me + ' — you have ' + coins + ' coins left.';
      q('#vs-name').value = '';
    } catch (e) {
      q('#vs-confirm').style.display = 'none';
      q('#vs-err').textContent = e.data && typeof e.data.need === 'number' ? `You need ${e.data.need} more coins to change your username. Play games to earn up to 300 a day.` : e.message;
      if (e.data && typeof e.data.coins === 'number') { coins = e.data.coins; q('#vs-coins').textContent = coins + ' VoxelCoins'; }
    } finally { q('#vs-yes').disabled = false; }
  };
  // ---- save pose ----
  q('#vs-savepose').onclick = async () => {
    q('#vs-pose-ok').textContent = '';
    try { await savePose(pose); q('#vs-pose-ok').textContent = 'Saved — your character now does the ' + pose + ' pose in your profile picture.'; }
    catch (e) { q('#vs-pose-ok').textContent = ''; q('#vs-err').textContent = e.message; }
  };
  // ---- change password (free) ----
  q('#vs-pw').onclick = async () => {
    const cur = q('#vs-cur').value, nw = q('#vs-new').value;
    q('#vs-pwerr').textContent = ''; q('#vs-pwok').textContent = '';
    if (nw !== q('#vs-new2').value) { q('#vs-pwerr').textContent = 'The new passwords don’t match.'; return; }
    q('#vs-pw').disabled = true;
    try { await changePassword(cur, nw); q('#vs-pwok').textContent = 'Password changed. Other devices were signed out.'; q('#vs-cur').value = q('#vs-new').value = q('#vs-new2').value = ''; }
    catch (e) { q('#vs-pwerr').textContent = e.message; } finally { q('#vs-pw').disabled = false; }
  };
  (host || document.body).appendChild(wrap);
  return wrap;
}


// Public profile view: anyone's character (live 3D pose), look and public
// stats. Your own profile also has an Account settings button. Never shows
// coins, password or anything private about another player.
export function viewProfile(name, host) {
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ago = t => { if (!t) return 'Not seen yet'; const m = Math.floor((Date.now() - t) / 60000); return m < 60 ? `Seen ${Math.max(1, m)} min ago` : m < 1440 ? `Seen ${Math.floor(m / 60)} h ago` : `Seen ${Math.floor(m / 1440)} d ago`; };
  if (!name) { if (user()) return viewProfile(user(), host); authForm(host, {}); return null; }
  if (!document.getElementById('vr-auth-css')) { const s = document.createElement('style'); s.id = 'vr-auth-css'; s.textContent = CSS; document.head.appendChild(s); }
  const wrap = document.createElement('div'); wrap.className = 'vr-auth';
  wrap.innerHTML = `<div class="panel"><button class="x" aria-label="Close">×</button><h2 class="pname">${esc(name)}</h2>
  <p class="pstatus" id="vp-status">Loading…</p>
  <canvas id="vp-pv" width="260" height="190" style="width:100%;max-width:260px;display:block;margin:6px auto;border-radius:12px;background:#141a33"></canvas>
  <div class="pstats" id="vp-stats"></div>
  <div class="err" id="vp-err"></div>
  <div id="vp-actions" style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:6px"></div>
  <p class="fine" id="vp-note" style="text-align:center"></p></div>`;
  const q = s => wrap.querySelector(s);
  let stopPreview = null; const me = user();
  const close = () => { if (stopPreview) stopPreview(); wrap.remove(); };
  q('.x').onclick = close; wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
  getPublicProfile(name).then(p => {
    const own = me && me.toLowerCase() === p.username.toLowerCase();
    const poseName = (POSES.find(x => x.id === (p.look && p.look.pose)) || {}).name || 'Standing';
    q('.pname').textContent = p.username;
    q('#vp-status').innerHTML = `<span class="dot ${p.online ? 'on' : ''}"></span>${p.online ? (p.game ? 'Online — playing ' + esc(p.game) : 'Online now') : esc(ago(p.seen))}`;
    const joined = p.joined ? new Date(p.joined).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
    q('#vp-stats').innerHTML = `<div class="pstat"><b>${p.items}</b><small>Market item${p.items === 1 ? '' : 's'} owned</small></div><div class="pstat"><b>${p.friends}</b><small>Friend${p.friends === 1 ? '' : 's'}</small></div><div class="pstat"><b>${esc(poseName)}</b><small>Profile pose</small></div><div class="pstat"><b>${esc(joined)}</b><small>Joined</small></div>`;
    stopPreview = previewCharacter(q('#vp-pv'), p.look, () => (p.look && p.look.pose) || 'idle');
    const A = q('#vp-actions');
    if (own) {
      A.innerHTML = `<button class="btn go" id="vp-set">Account settings</button>`;
      q('#vp-set').onclick = () => { close(); accountSettings(host); };
    } else if (me) {
      if (p.relation === 'friend') q('#vp-note').textContent = 'You are friends.';
      else if (p.relation === 'requested') q('#vp-note').textContent = 'Friend request sent — waiting for them.';
      else if (p.relation === 'incoming') {
        A.innerHTML = `<button class="btn go" id="vp-acc">Accept friend request</button>`;
        q('#vp-acc').onclick = async () => { try { await call('/api/friends/accept', { username: p.username }, true); A.innerHTML = ''; q('#vp-note').textContent = 'You are now friends!'; } catch (e) { q('#vp-err').textContent = e.message; } };
      } else {
        A.innerHTML = `<button class="btn go" id="vp-add">Add friend</button>`;
        q('#vp-add').onclick = async () => { try { const j = await call('/api/friends/request', { username: p.username }, true); A.innerHTML = ''; q('#vp-note').textContent = j.status === 'friends' ? 'You are now friends!' : 'Friend request sent.'; } catch (e) { q('#vp-err').textContent = e.message; } };
      }
    } else q('#vp-note').textContent = 'Sign in to add this player as a friend.';
  }).catch(e => { q('#vp-status').textContent = ''; q('#vp-err').textContent = e.status === 404 ? 'No VoxelRush player called ' + name + '.' : e.message; const cv = q('#vp-pv'); if (cv) cv.remove(); });
  (host || document.body).appendChild(wrap);
  return wrap;
}

