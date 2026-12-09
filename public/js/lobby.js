// Fortnite-style lobby: your avatar on a 3D podium, friends beside you,
// mode select + a giant PLAY button. Funtopia's own art and characters.
import * as THREE from 'three';
import { buildCharacter, animateCharacter, makeNameTag } from './avatar3d.js?v=5b2f3286';
import { icons } from './icons.js?v=1aa0a4d3';
import { LOGO, displayNameOf, PLAY_LOGO, FAMILY_LOGO } from './ui.js?v=a89886d1';

const escH = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Calling All Villains logo, drawn as original inline SVG (purple wordmark + V motif).
const CAV_LOGO = `<svg viewBox="0 0 150 48" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Calling All Villains"><defs><linearGradient id="cavg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8b4fe"/><stop offset=".55" stop-color="#a855f7"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs><polyline points="2,5 8,15 14,5" fill="none" stroke="#c084fc" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><polyline points="136,5 142,15 148,5" fill="none" stroke="#c084fc" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><text x="75" y="11" text-anchor="middle" style="font-size:9px;font-weight:900;letter-spacing:2px" fill="#e9d5ff" font-family="system-ui,sans-serif">ZAM!</text><text x="75" y="24" text-anchor="middle" style="font-size:11px;font-weight:900;letter-spacing:1px" fill="url(#cavg)" font-family="system-ui,sans-serif">CALLING ALL</text><text x="75" y="40" text-anchor="middle" style="font-size:16px;font-weight:900;letter-spacing:1px" fill="url(#cavg)" font-family="system-ui,sans-serif">VILLAINS</text></svg>`;

export async function lobbyPage(D) {
  const { api, esc, fmt, toast, avatarImgTag } = D;
  const me = D.me;
  const app = document.getElementById('app');
  app.className = 'fullscreen';
  let games = [], friends = [], party = { active: false }, siteVersion = '1.0';
  // Unread DM total for the MESSAGES rail badge; 0 (no badge) if the fetch
  // fails — the lobby must mount either way.
  let unreadDms = 0;
  // One parallel round of fetches (was three sequential awaits) so the
  // lobby paints promptly instead of leaving the previous page up for seconds.
  try {
    const [gRes, fRes, pRes, vRes, dRes] = await Promise.all([
      api('GET', '/api/games').catch(() => []),
      api('GET', '/api/friends').then(r => r.friends || []).catch(() => []),
      api('GET', '/api/event/party').catch(() => ({ active: false })),
      api('GET', '/api/version').catch(() => ({})),
      api('GET', '/api/dms').catch(() => []),
    ]);
    games = gRes; friends = fRes; party = pRes; siteVersion = vRes.version || '1.0';
    unreadDms = (dRes || []).reduce((s, c) => s + (c.unread || 0), 0);
  } catch {}
  const online = (friends || []).filter(f => f.online || f.gameId);
  const byPlaying = [...games].sort((a, b) => (b.playing || 0) - (a.playing || 0));
  const pick = mode => {
    if (mode === 'obby') return byPlaying.find(g => /obby|course|run|gauntlet|tower|climb/i.test(g.name)) || byPlaying[0];
    if (mode === 'hangout') return byPlaying.find(g => /hangout|plaza|town|baseplate|mansion|garden/i.test(g.name)) || byPlaying[0];
    return byPlaying[0];
  };
  let mode = 'featured';
  let feat = pick(mode);
  // 2.0: show real game art in the featured slot (was a dotted placeholder
  // with an emoji). Stored thumbnails may be null for VR games until
  // fillThumbs() seeds them — then the icon is the fallback.
  const featThumb = feat?.thumbnail
    ? `<img src="${esc(feat.thumbnail)}" alt="">`
    : feat?.icon ? esc(feat.icon) : `<span class="ic">${icons.gamepad}</span>`;
  const recentId = (me.recent || [])[0];
  const recent = games.find(g => g.id === recentId);

  app.innerHTML = `
  <div class="lobby">
    <div class="lb-bg"></div>
    <div class="lb-3d"></div>
    <header class="lb-top">
      <a class="lb-logo" href="#/home"><span class="lb-logo-mark">${LOGO}</span><span class="lb-logo-word">FUNTOPIA</span></a>
      <div class="lb-top-right">
        <a class="lb-tix" href="#/funtix" title="FunTix"><span class="ic">${icons.coins}</span> ${fmt(me.funtix ?? 0)}</a>
        <span class="lb-online" title="Total players"><span class="ic">${icons.people}</span> <b class="player-count">–</b></span>
        <div class="tb-user-wrap">
          <button class="lb-chip" title="Account menu">${avatarImgTag(me.avatar, 'headshot')}<b>${esc(displayNameOf(me))}</b><span>&#9662;</span></button>
          <div class="tb-menu lb-menu hidden">
            <a href="#/users/${encodeURIComponent(me.name)}" class="tb-menu-item"><span class="sb-ico">${icons.profile}</span>View Profile</a>
            <div class="tb-menu-sep"></div>
            <div class="tb-menu-head">Switch account</div>
            <div class="tb-accounts"></div>
            <button class="tb-menu-item tb-add-account"><span class="sb-ico">+</span>Add account</button>
            <div class="tb-menu-sep"></div>
            <button class="tb-menu-item tb-logout"><span class="sb-ico">&#9094;</span>Log out</button>
            <button class="tb-menu-item tb-logout-all"><span class="sb-ico">&#10006;</span>Log out all</button>
          </div>
        </div>
        <a class="lb-iconbtn" href="#/themes" title="Themes"><span class="ic">${icons.palette}</span></a>
        <a class="lb-iconbtn" href="#/settings" title="Settings"><span class="ic">${icons.gear}</span></a>
      </div>
    </header>
    ${party.active ? `<a class="lb-party-banner" href="#/play/g_party100"><span>🎉</span><b>100 Players Party is LIVE!</b> Free Neon Party Hat + disco plaza ›</a>` : ''}
    <nav class="lb-rail" aria-label="Lobby menu">
      <a class="lb-item lb-play-hero active" href="#/discover"><span class="ic">${PLAY_LOGO}</span>PLAY</a>
      <div class="lb-rail-grid">
        <div class="lb-rail-card" data-group="create">
          <button class="lb-item lb-rail-card-btn" type="button" aria-expanded="false" aria-haspopup="true"><span class="ic">${icons.create}</span><span class="lb-rail-card-label">Create</span><span class="ic lb-chev">${icons.chevron}</span></button>
          <div class="lb-rail-pop">
            <a class="lb-item" href="#/create"><span class="ic">${icons.create}</span>CREATE</a>
            <a class="lb-item" href="#/2ui"><span class="ic">${icons.grid}</span>2UI</a>
          </div>
        </div>
        <div class="lb-rail-card" data-group="stuff">
          <button class="lb-item lb-rail-card-btn" type="button" aria-expanded="false" aria-haspopup="true"><span class="ic">${icons.avatar}</span><span class="lb-rail-card-label">My Stuff</span><span class="ic lb-chev">${icons.chevron}</span></button>
          <div class="lb-rail-pop">
            <a class="lb-item" href="#/avatar"><span class="ic">${icons.avatar}</span>LOCKER</a>
            <a class="lb-item" href="#/catalog"><span class="ic">${icons.shop}</span>ITEM SHOP</a>
            <a class="lb-item" href="#/pets"><span class="ic">${icons.heart}</span>PETS</a>
            <a class="lb-item" href="#/tokens"><span class="ic">${icons.zap}</span>TOKENS</a>
          </div>
        </div>
        <div class="lb-rail-card" data-group="social">
          <button class="lb-item lb-rail-card-btn" type="button" aria-expanded="false" aria-haspopup="true"><span class="ic">${icons.people}</span><span class="lb-rail-card-label">Friends</span><span class="ic lb-chev">${icons.chevron}</span></button>
          <div class="lb-rail-pop">
            <a class="lb-item" href="#/friends"><span class="ic">${icons.people}</span>FRIENDS${me.requests?.length ? ` <i class="lb-dot">${me.requests.length}</i>` : ''}</a>
            <a class="lb-item" href="#/messages"><span class="ic">${icons.chat}</span>MESSAGES${unreadDms ? ` <i class="lb-dot">${unreadDms}</i>` : ''}</a>
            <a class="lb-item" href="#/trades"><span class="ic">${icons.refresh}</span>TRADES</a>
          </div>
        </div>
        <div class="lb-rail-card" data-group="more">
          <button class="lb-item lb-rail-card-btn" type="button" aria-expanded="false" aria-haspopup="true"><span class="ic">${icons.more}</span><span class="lb-rail-card-label">More</span><span class="ic lb-chev">${icons.chevron}</span></button>
          <div class="lb-rail-pop">
            <a class="lb-item" href="#/suggest"><span class="ic">${icons.bulb}</span>SUGGESTIONS</a>
            <a class="lb-item" href="#/forums"><span class="ic">${icons.chat}</span>FORUMS</a>
            <a class="lb-item" href="#/donate"><span class="ic">${icons.gift}</span>DONATE</a>
            <a class="lb-item" href="#/users/${encodeURIComponent(me.name)}"><span class="ic">${icons.award}</span>PROFILE</a>
            ${me.owner ? `<a class="lb-item lb-cav" href="#/owner" title="Owner Panel">${CAV_LOGO}</a>` : ''}
            ${me.admin && !me.owner ? `<a class="lb-item" href="#/admin"><span class="ic">${icons.shield}</span>ADMIN</a>` : ''}
          </div>
        </div>
      </div>
    </nav>
    <aside class="lb-panel">
      <div class="lb-mode-label">FEATURED MODE</div>
      <div class="lb-chips">
        <button data-m="featured" class="on"><span class="ic">${icons.star}</span> Featured</button>
        <button data-m="obby"><span class="ic">${icons.zap}</span> Obby</button>
        <button data-m="hangout"><span class="ic">${icons.home}</span> Hangout</button>
      </div>
      <div class="lb-feat">
        <div class="lb-feat-thumb">${featThumb}</div>
        <h2 class="lb-feat-name">${feat ? esc(feat.name) : 'No games yet'}</h2>
        <div class="lb-feat-meta">${feat ? `By @${esc(feat.creator || 'Funtopia')} · <span class="ic">${icons.people}</span> ${fmt(feat.playing || 0)} playing · <span class="ic">${icons.eye}</span> ${fmt(feat.visits || 0)}` : ''}</div>
      </div>
      <button class="lb-play" ${feat ? '' : 'disabled'}>${PLAY_LOGO} PLAY</button>
      <div class="lb-party">
        <div class="lb-mode-label">PARTY</div>
        <div class="lb-party-row">
          <span class="lb-pchip me">${avatarImgTag(me.avatar, 'headshot')}<b>You</b></span>
          ${online.slice(0, 3).map(f => `<span class="lb-pchip">${avatarImgTag(f.avatar, 'headshot')}<b>${esc(f.name)}</b>${f.gameId ? `<a href="#/play/${f.gameId}">Join</a>` : '<i>Online</i>'}</span>`).join('')}
          ${online.length ? '' : '<span class="lb-pempty">No friends online — invite some!</span>'}
        </div>
      </div>
    </aside>
    <div class="lb-nameplate"><b>${esc(displayNameOf(me))}</b>${me.displayName && me.displayName !== me.name ? `<span class="muted small">@${esc(me.name)}</span>` : ''}<span><span class="ic">${icons.award}</span> ${(me.badges || []).length} badges · <span class="ic">${icons.zap}</span> ${me.streak || 0} day streak</span></div>
    <div class="lb-emotes">${[['wave', '👋'], ['dance', '💃'], ['floss', '🕺'], ['spin', '🌀'], ['bow', '🙇'], ['cheer', '🎉'], ['laugh', '😂'], ['dab', '😎'], ['sit', '🪑'], ['salute', '🫡'], ['rock', '🎸'], ['shrug', '🤷']].map(([n, e]) => `<button data-e="${n}" title="${n}">${e}</button>`).join('')}</div>
    <footer class="lb-tiles">
      ${recent ? `<a class="lb-tile" href="#/play/${recent.id}"><span>⏩</span><b>Continue</b><i>${esc(recent.name)}</i></a>` : ''}
      <a class="lb-tile" href="#/discover"><span class="ic">${icons.trophy}</span><b>Charts</b><i>Top games right now</i></a>
      ${party.active ? `<a class="lb-tile" href="#/play/g_party100"><span>🎉</span><b>100 Players Party</b><i>Disco floor, DJ & free hat</i></a>` : ''}
      <a class="lb-tile" href="#/create"><span class="ic">${icons.alert}</span><b>Horror Gauntlet</b><i>Remix the 250-part course</i></a>
    </footer>
    <div class="lb-credit">Made by <b>BoldPStudios</b></div>
    <div class="lb-overlay" id="lb-overlay">
      <button class="lb-ov-close" title="Back to lobby">✕</button>
      <div class="lb-ov-body"></div>
    </div>
  </div>`;

  api('GET', '/api/social/me').then(soc => {
    const tiles = app.querySelector('.lb-tiles'); if (!tiles) return;
    const streak = me.streak || 0;
    const claimable = [7, 14, 30].find(m => streak >= m && !(soc.streakClaims || []).includes(m));
    const tile = document.createElement('div'); tile.className = 'lb-tile';
    if (claimable) {
      tile.innerHTML = `<span class="ic">${icons.gift}</span><b>Streak reward!</b><i>${claimable}-day streak — tap to claim</i>`;
      tile.style.cursor = 'pointer';
      tile.onclick = async () => { try { const r = await api('POST', '/api/social/streak-claim', { milestone: claimable }); toast(`+${r.amount} FunTix streak bonus!`); tile.querySelector('b').textContent = 'Claimed!'; } catch (err) { toast(err.message, true); } };
    } else tile.innerHTML = `<span class="ic">${icons.zap}</span><b>${streak}-day streak</b><i>${streak >= 30 ? 'All streak rewards claimed!' : `Next reward at ${[7, 14, 30].find(m => m > streak) || 30} days`}</i>`;
    tiles.appendChild(tile);
  }).catch(() => {});
  const playBtn = app.querySelector('.lb-play');
  const setFeat = g => {
    feat = g;
    // 2.0: swap the featured art too (before, only name/meta changed).
    const thumbEl = app.querySelector('.lb-feat-thumb');
    if (thumbEl) thumbEl.innerHTML = g?.thumbnail
      ? `<img src="${esc(g.thumbnail)}" alt="">`
      : g?.icon ? `<span>${esc(g.icon)}</span>` : `<span class="ic">${icons.gamepad}</span>`;
    app.querySelector('.lb-feat-name').textContent = g ? g.name : 'No games yet';
    app.querySelector('.lb-feat-meta').textContent = g ? `By @${g.creator || 'Funtopia'} · ${fmt(g.playing || 0)} playing · ${fmt(g.visits || 0)} visits` : '';
    playBtn.disabled = !g;
  };
  app.querySelectorAll('.lb-chips button').forEach(b => b.onclick = () => {
    app.querySelectorAll('.lb-chips button').forEach(x => x.classList.toggle('on', x === b));
    mode = b.dataset.m; setFeat(pick(mode));
  });
  const overlay = app.querySelector('#lb-overlay');
  const overlayBody = overlay.querySelector('.lb-ov-body');
  function closeOverlay() {
    overlay.classList.remove('open');
    window.__clearOverlayApp();
    window.__closeLobbyOverlay = null;
    history.replaceState(null, '', '#/home');
  }
  function openOverlay(hash) {
    if (hash === '#/home' || hash === '#/lobby') { closeOverlay(); return; }
    // Show a loading state at once — the page function awaits its API calls
    // before painting, and an empty overlay body reads as a black screen.
    overlayBody.innerHTML = '<div class="ov-loading"><div class="ov-spinner"></div><p>Loading…</p></div>';
    overlay.classList.add('open');
    // No ✕ on game pages — the game has its own menu/leave controls.
    overlay.querySelector('.lb-ov-close').style.display = (hash.startsWith('#/games/') || hash.startsWith('#/play/')) ? 'none' : '';
    window.__setOverlayApp(overlayBody);
    window.__closeLobbyOverlay = closeOverlay;
    if (location.hash === hash) window.__route();
    else location.hash = hash;
  }
  window.__openLobbyOverlay = openOverlay;
  // every lobby button opens its page as an overlay — the lobby stays underneath
  app.querySelectorAll('a[href^="#/"]').forEach(a => {
    a.addEventListener('click', e => { e.preventDefault(); openOverlay(a.getAttribute('href')); });
  });
  // links inside the overlay stay in the overlay
  overlay.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#/"]');
    if (a) { e.preventDefault(); e.stopPropagation(); openOverlay(a.getAttribute('href')); }
  });
  overlay.querySelector('.lb-ov-close').onclick = closeOverlay;
  playBtn.onclick = () => { if (feat) openOverlay('#/play/' + feat.id); };

  // Rail cards (u164): tapping a card opens its links in a small pop-over
  // panel; only one panel open at a time. Tapping the open card again,
  // tapping elsewhere, pressing Escape, resizing or scrolling closes it.
  // On phones the panel is fixed just above the rail (the rail scrolls, so
  // an absolute panel would be clipped); desktop/tablet use the CSS pop.
  const railCards = [...app.querySelectorAll('.lb-rail-card')];
  const closeRailPops = () => {
    railCards.forEach(card => {
      card.classList.remove('open');
      card.querySelector('.lb-rail-card-btn').setAttribute('aria-expanded', 'false');
      const pop = card.querySelector('.lb-rail-pop');
      pop.style.position = ''; pop.style.left = ''; pop.style.top = ''; pop.style.bottom = '';
    });
  };
  const positionRailPop = card => {
    if (!matchMedia('(max-width: 700px)').matches) return;
    const pop = card.querySelector('.lb-rail-pop');
    const r = card.getBoundingClientRect();
    pop.style.position = 'fixed';
    pop.style.bottom = `${Math.max(8, innerHeight - r.top + 8)}px`;
    pop.style.left = `${Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8))}px`;
    pop.style.top = 'auto';
  };
  const onRailDocClick = e => { if (!e.target.closest('.lb-rail-card')) closeRailPops(); };
  const onRailKey = e => { if (e.key === 'Escape') closeRailPops(); };
  railCards.forEach(card => {
    const btn = card.querySelector('.lb-rail-card-btn');
    const pop = card.querySelector('.lb-rail-pop');
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const wasOpen = card.classList.contains('open');
      closeRailPops();
      if (!wasOpen) {
        card.classList.add('open');
        btn.setAttribute('aria-expanded', 'true');
        positionRailPop(card);
      }
    });
    // picking a link closes the panel (the overlay opens on top of it)
    pop.addEventListener('click', e => { if (e.target.closest('a')) closeRailPops(); });
  });
  document.addEventListener('click', onRailDocClick);
  addEventListener('keydown', onRailKey);
  addEventListener('resize', closeRailPops);
  addEventListener('scroll', closeRailPops, true);

  // ---------- 3D stage ----------
  const holder = app.querySelector('.lb-3d');
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  holder.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  // stage theme: each app theme (Club) restyles the whole 3D stage
  const STAGE_THEMES = {
    default: { fog: 0x8fb8e8, rimR: 0xe8112d, rimV: 0x7c4dff, a: 0x7c4dff, b: 0x22d3ee, c: 0xb388ff },
    roblox: { fog: 0xf2f2f2, rimR: 0x0057a8, rimV: 0xe2231a, a: 0xe2231a, b: 0x0057a8, c: 0xff6b00 },
    rock: { fog: 0x0a0a0a, rimR: 0xff6b00, rimV: 0xc8102e, a: 0xc8102e, b: 0xff6b00, c: 0xff2e2e },
    ocean: { fog: 0x062a3a, rimR: 0x2dd4bf, rimV: 0x0284c7, a: 0x0284c7, b: 0x22d3ee, c: 0x2dd4bf },
    forest: { fog: 0x0d1f0d, rimR: 0x86efac, rimV: 0x16a34a, a: 0x16a34a, b: 0x4ade80, c: 0x86efac },
    sunset: { fog: 0x2a0f1e, rimR: 0xfb923c, rimV: 0xec4899, a: 0xec4899, b: 0xfb923c, c: 0xf472b6 },
    midnight: { fog: 0x0b0f1a, rimR: 0xa78bfa, rimV: 0x3b82f6, a: 0x3b82f6, b: 0x60a5fa, c: 0xa78bfa },
  };
  const currentStageTheme = () => {
    let saved = '';
    try { saved = localStorage.getItem('ff_theme') || ''; } catch {}
    if (me?.club && STAGE_THEMES[saved]) return STAGE_THEMES[saved];
    return STAGE_THEMES.default;
  };
  // accent materials, registered by role so a theme change recolors the stage live
  const stageMats = [];
  const regAccent = (mat, role) => { stageMats.push({ mat, role }); return mat; };
  let STAGE = currentStageTheme();
  scene.fog = new THREE.Fog(STAGE.fog, 14, 30);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(0, 4.1, 13.8);
  camera.lookAt(0, 2.1, 0);
  scene.add(new THREE.HemisphereLight(0xbfd9ff, 0x5a4a6a, 1.25));
  const key = new THREE.DirectionalLight(0xfff1d6, 2.1); key.position.set(4, 9, 7); scene.add(key);
  // soft violet fill from the back-left so the character is never half in shadow
  const fill = new THREE.DirectionalLight(0xc9b8ff, 0.7); fill.position.set(-6, 5, -6); scene.add(fill);
  const rimR = new THREE.PointLight(STAGE.rimR, 60, 30); rimR.position.set(-7, 3.5, -4); scene.add(rimR);
  const rimV = new THREE.PointLight(STAGE.rimV, 55, 30); rimV.position.set(7, 2.5, -5); scene.add(rimV);
  // warm wash from above the stage + a low front glow so the platform reads clearly
  const accentLight = new THREE.PointLight(STAGE.a, 42, 20); accentLight.position.set(0, 6.5, 1); scene.add(accentLight);
  const glowLight = new THREE.PointLight(STAGE.c, 18, 14); glowLight.position.set(0, 1.4, 4.5); scene.add(glowLight);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(26, 48), new THREE.MeshStandardMaterial({ color: 0x2b3040, roughness: 0.5, metalness: 0.2 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.5; scene.add(floor);
  // soft pool of accent light on the floor under the stage
  const floorGlow = new THREE.Mesh(new THREE.CircleGeometry(5.2, 48), regAccent(new THREE.MeshBasicMaterial({ color: STAGE.a, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false }), 'a'));
  floorGlow.rotation.x = -Math.PI / 2; floorGlow.position.y = -0.49; scene.add(floorGlow);
  // glowing rings flat on the floor
  const pulseMats = [];
  const floorRing = (r, role, op) => {
    const c = STAGE[role];
    const mat = regAccent(new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.2, transparent: true, opacity: op }), role);
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.06, 8, 64), mat);
    m.rotation.x = Math.PI / 2; m.position.y = -0.48; scene.add(m); pulseMats.push({ mat, base: 1.2 }); return m;
  };
  floorRing(8, 'a', 0.8);
  // top spotlight washing the stage
  const spot = new THREE.SpotLight(0xfff1d6, 60, 30, 0.55, 0.6, 1);
  spot.position.set(0, 12, 4); spot.target.position.set(0, 0, 0); scene.add(spot); scene.add(spot.target);
  const stage = new THREE.Group(); scene.add(stage);
  // center stage: one wide round platform, top surface at y=0 so the
  // character stands on it
  const platformMat = new THREE.MeshStandardMaterial({ color: 0x1c1e28, roughness: 0.4, metalness: 0.5 });
  const platform = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.9, 0.5, 48), platformMat);
  platform.position.y = -0.25; stage.add(platform);
  // glowing violet ring around the platform edge
  const edgeRing = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.07, 10, 64), regAccent(new THREE.MeshStandardMaterial({ color: STAGE.a, emissive: STAGE.a, emissiveIntensity: 1.8 }), 'a'));
  edgeRing.rotation.x = Math.PI / 2; edgeRing.position.y = 0.02; stage.add(edgeRing); pulseMats.push({ mat: edgeRing.material, base: 1.8 });
  // floating crystals + soft clouds (decor, rotates with the stage)
  const floaters = [];
  const crystal = (x, y, z, s, role) => {
    const c = STAGE[role];
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(s), regAccent(new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.9, roughness: 0.2, metalness: 0.6 }), role));
    m.position.set(x, y, z); stage.add(m); floaters.push({ m, baseY: y, speed: 0.4 + Math.random() * 0.3, phase: Math.random() * 6.28, spin: 0.35 }); return m;
  };
  crystal(-3.6, 2.4, 1.6, 0.35, 'a');
  crystal(3.6, 2.8, 1.6, 0.35, 'b');
  crystal(0, 4.6, -3.2, 0.3, 'c');
  // two soft clouds low at the platform edge — clusters of squashed white spheres
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, transparent: true, opacity: 0.92 });
  const cloud = (x, y, z, s) => {
    const g = new THREE.Group();
    const puff = (dx, dy, dz, r) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), cloudMat);
      m.position.set(dx, dy, dz); m.scale.y = 0.62; g.add(m);
    };
    puff(0, 0, 0, 0.9 * s); puff(0.85 * s, -0.08 * s, 0.15 * s, 0.62 * s); puff(-0.8 * s, -0.05 * s, -0.1 * s, 0.58 * s);
    g.position.set(x, y, z); stage.add(g);
    floaters.push({ m: g, baseY: y, speed: 0.25, phase: Math.random() * 6.28, spin: 0 });
    return g;
  };
  cloud(-5.4, 1.0, -1.6, 1);
  cloud(5.6, 1.2, -1.0, 1.15);
  // one big slow halo ring tilted over the center stage
  const bigHalo = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.045, 8, 80), regAccent(new THREE.MeshStandardMaterial({ color: STAGE.c, emissive: STAGE.c, emissiveIntensity: 1.3, transparent: true, opacity: 0.85 }), 'c'));
  bigHalo.position.set(0, 3.1, 0); bigHalo.rotation.x = Math.PI / 2.4; stage.add(bigHalo);
  pulseMats.push({ mat: bigHalo.material, base: 1.3 });
  // floating dust / stars — dimmer now: fewer points, lower opacity
  const pGeo = new THREE.BufferGeometry();
  const pCount = 110;
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * 30;
    pPos[i * 3 + 1] = Math.random() * 9;
    pPos[i * 3 + 2] = (Math.random() - 0.5) * 30;
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const stars = new THREE.Points(pGeo, regAccent(new THREE.PointsMaterial({ color: STAGE.c, size: 0.08, transparent: true, opacity: 0.45 }), 'c'));
  scene.add(stars);
  // light beam from above
  const beams = [];
  const beam = (x, z, role) => {
    const c = STAGE[role];
    const m = new THREE.Mesh(new THREE.ConeGeometry(1.6, 9, 24, 1, true), regAccent(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.04, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }), role));
    m.position.set(x, 4.5, z); scene.add(m); beams.push(m); return m;
  };
  beam(0, 0, 'a');
  // live stage recolor — called when a theme is picked (themes page / applyTheme)
  window.__setLobbyStage = () => {
    STAGE = currentStageTheme();
    scene.fog.color.setHex(STAGE.fog);
    rimR.color.setHex(STAGE.rimR);
    rimV.color.setHex(STAGE.rimV);
    accentLight.color.setHex(STAGE.a);
    glowLight.color.setHex(STAGE.c);
    for (const { mat, role } of stageMats) {
      mat.color.setHex(STAGE[role]);
      if (mat.emissive) mat.emissive.setHex(STAGE[role]);
    }
  };
  const chars = [];
  const addChar = (avatar, name, x, z, s) => {
    try {
      const c = buildCharacter(avatar, { gear: false });
      c.position.set(x, 0, z); c.scale.setScalar(s);
      const tag = makeNameTag(name); tag.position.y = 5.7; tag.scale.multiplyScalar(0.5); c.add(tag);
      stage.add(c); chars.push(c); return c;
    } catch { return null; }
  };
  addChar(me.avatar, me.name, 0, 0, 1);
  online.slice(0, 2).forEach((f, i) => addChar(f.avatar, f.name, i === 0 ? -2.3 : 2.3, -0.4, 0.94));
  let spin = 0, targetSpin = 0, dragging = false, lastX = 0;
  const el = renderer.domElement;
  el.style.touchAction = 'none';
  el.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; });
  addEventListener('pointerup', () => { dragging = false; });
  el.addEventListener('pointermove', e => { if (dragging) { targetSpin += (e.clientX - lastX) * 0.008; lastX = e.clientX; } });
  const resize = () => { const w = holder.clientWidth, h = holder.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  resize(); addEventListener('resize', resize);
  let myEmote = 'idle', emoteEnd = 0;
  app.querySelectorAll('.lb-emotes button').forEach(b => b.onclick = () => {
    const e = b.dataset.e;
    if (myEmote === e && clock.elapsedTime < emoteEnd) { myEmote = 'idle'; emoteEnd = 0; }
    else { myEmote = e; emoteEnd = clock.elapsedTime + 4; }
    app.querySelectorAll('.lb-emotes button').forEach(x => x.classList.toggle('on', x.dataset.e === myEmote && clock.elapsedTime < emoteEnd));
  });
  let raf = 0; const clock = new THREE.Clock();
  const tick = () => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, clock.getDelta()), t = clock.elapsedTime;
    let rm = false; try { rm = localStorage.getItem('ff_reduce_motion') === '1'; } catch {}
    if (!dragging && !rm) targetSpin += dt * 0.08;
    spin += (targetSpin - spin) * Math.min(1, dt * 6);
    stage.rotation.y = spin;
    floaters.forEach(f => { f.m.position.y = f.baseY + Math.sin(t * f.speed + f.phase) * 0.22; f.m.rotation.y += dt * f.spin; f.m.rotation.x += dt * f.spin * 0.5; });
    if (!rm) {
      pulseMats.forEach(p => { p.mat.emissiveIntensity = p.base + Math.sin(t * 1.4) * 0.25; });
      stars.material.opacity = 0.3 + Math.sin(t * 0.9) * 0.15;
    }
    bigHalo.rotation.z += dt * 0.15;
    beams.forEach((b, i) => { b.rotation.z = Math.sin(t * 0.35 + i * 1.3) * 0.06; });
    stars.rotation.y = t * 0.02;
    if (myEmote !== 'idle' && t >= emoteEnd) { myEmote = 'idle'; app.querySelectorAll('.lb-emotes button').forEach(x => x.classList.remove('on')); }
    chars.forEach((c, i) => { animateCharacter(c, i === 0 ? myEmote : 'idle', t + i * 1.7, dt); const p = c.userData.pet; if (p) p.position.y = Math.abs(Math.sin(t * 2.5 + i * 1.7)) * 0.18; });
    renderer.render(scene, camera);
  };
  tick();
  D.setCleanup(() => {
    cancelAnimationFrame(raf);
    removeEventListener('resize', resize);
    document.removeEventListener('click', onRailDocClick);
    removeEventListener('keydown', onRailKey);
    removeEventListener('resize', closeRailPops);
    removeEventListener('scroll', closeRailPops, true);
    if (window.__setLobbyStage) delete window.__setLobbyStage;
    renderer.dispose();
    holder.innerHTML = '';
  });
}
