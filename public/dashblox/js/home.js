import {
  requireSession, signOut, getCoins, addCoins, updateProfile, getSession,
  canClaimDaily, claimDailyBonus, getDailyStreak, STREAK_REWARDS, getXp, awardXp, getLevelInfo,
  getOwnedItems, getEquipped, buyItem, toggleEquip,
  getFriends, addFriend, removeFriend, UPGRADES, upgradePrice, getUpgrades, buyUpgrade,
  CHALLENGE_DEFS, getTodayChallenges, getChallenges, claimChallenge, claimAllClearBonus,
  canSpinWheel, recordWheelSpin, todayKey,
  getStreakFreezes, buyStreakFreeze, STREAK_FREEZE_COST,
  getUnlockedBadges, checkAutoBadges,
  STARTER_STEPS, getStarterAdventure, completeStarterStep, claimStarterReward,
  recordWorldPlayed, getLastWorld,
  isAdmin, isOwner, getRole, setRole, getAllUsers, setVerified, setBanned,
  getCustomBadges, createCustomBadge, deleteCustomBadge, grantBadge, revokeBadge,
  getSiteSettings, saveSiteSettings, getModLog, addModLog, dashBitzRain, adminResetAvatar,
  BUILTIN_BADGES, adminResetDailies, adminUnlockAll,
  WHEEL_TOKENS, hasInfiniteTokens, getTokens, giveToken, redeemToken, rollRandomToken,
  AVATAR_COLORS, SKIN_TONES, PANTS_COLORS, HAIR_STYLES,
  HAIR_COLORS, FACE_STYLES, EYE_COLORS, SHOE_COLORS,
  getOutfits, saveOutfit, deleteOutfit,
  REFERRAL_TIERS, capturePendingReferral, getReferralLink, getReferralState,
  claimReferralCode, claimReferralMilestone, fetchReferralSummary,
} from './auth.js?v=202612021940';
import {
  REALISM_PRESETS, getRealism, setRealism,
  JUICE_PRESETS, getJuiceLevel, setJuiceLevel, getJuiceMultiplier,
  getMuted, setMuted, getVolume, setVolume,
  HOME_BG_PRESETS, HOME_BG_FX, getHomeBg, setHomeBg,
  verifyAccountPassword, changeAccountPassword,
} from './settings.js';
import { sfx, hapticPattern } from './core/audio.js';
import {
  initSecrets, bindSevenTapTrigger, openGlitchCodex,
  getDiscoveredSecrets, SECRETS_REGISTRY,
  mountDoNotPressButton, bindBlackMarketTrigger, discoverSecret,
} from './core/secrets.js';
import {
  applySavedMacTheme, setMacThemeEnabled, isMacThemeEnabled,
  isPhosphorEnabled, setPhosphorEnabled,
} from './core/mac-theme.js';
import { MARKET_ITEMS, WORLDS_CATALOG, getWorldByHref } from './catalog.js?v=202612021940';
import {
  fetchAllCloudProfiles, fetchCloudAccountCount, ensureCloudProfile, joinWorldRoom, joinLobbyChannel,
  fetchLeaderboard, fetchChatHistory, postChatMessage, reportSafetyIncident, fetchSafetyIncidents, resolveSafetyIncident,
  isSupabaseOffline, findCloudProfileByUsername,
} from './supabase.js';
import {
  TEAMS, TEAM_ORDER, TEAM_SWITCH_COST, PERSONALITY_QUIZ,
  getUserTeam, setUserTeam, hasUsedTeamSwitch, markTeamSwitchUsed,
  scoreQuizAnswers, getFridayEventState, claimFridayOnlineBonus,
} from './teams.js?v=202611301930';
import {
  GUARD_BOT, COMMUNITY_RULES, inspectMessage, checkInteractionRate, blockUser,
  getSafetyConfig, setSafetyConfig, getSafetyIncidents, updateSafetyIncidentStatus, applyMute,
} from './core/safety.js';

const session = requireSession();
const $ = id => document.getElementById(id);

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function safeGameHref(href, fallback = 'play.html') {
  const s = String(href || '').trim();
  return /^[a-z0-9_-]+\.html(\?[a-z0-9_=&-]+)?$/i.test(s) ? s : fallback;
}

function safeColor(col, fallback = '#00b4ff') {
  const s = String(col || '').trim();
  return /^#[0-9a-f]{3,8}$/i.test(s) || /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i.test(s) ? s : fallback;
}

function showHubToast(title, sub = '', icon = '🎉') {
  let stack = document.getElementById('hub-toast-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'hub-toast-stack';
    stack.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:9999;display:flex;flex-direction:column;gap:10px;pointer-events:none;max-width:320px;';
    document.body.appendChild(stack);
  }
  const el = document.createElement('div');
  el.className = 'hub-toast glass';
  el.style.cssText = 'display:flex;align-items:center;gap:10px;padding:12px 14px;border-radius:14px;background:rgba(15,23,42,.92);color:#fff;border:1px solid rgba(255,255,255,.18);box-shadow:0 12px 28px rgba(0,0,0,.35);pointer-events:auto;transition:opacity .25s,transform .25s;';
  el.innerHTML = `<span style="font-size:1.5rem;line-height:1">${escapeHtml(icon)}</span><div style="min-width:0"><div style="font-weight:700;font-size:.92rem">${escapeHtml(title)}</div>${sub ? `<div style="font-size:.78rem;opacity:.82">${escapeHtml(sub)}</div>` : ''}</div>`;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    setTimeout(() => el.remove(), 260);
  }, 3400);
}

const hubSfx = {
  unlock: () => sfx.unlock(),
  click: () => sfx.click(),
  equip: () => sfx.equip(),
  buy: () => sfx.buy(),
  fanfare: () => sfx.win(),
};

let preview3D = null;
let preview3DPromise = null;
let preview3DFailed = false;
let viewMode = '3d';
let lastPreviewState = null;

async function ensure3DPreview() {
  if (preview3D) return preview3D;
  if (preview3DFailed) return null;
  if (preview3DPromise) return preview3DPromise;
  preview3DPromise = (async () => {
    try {
      const [THREE, { createAvatar }] = await Promise.all([
        import('three'),
        import('./game/avatar.js?v=202612021955'),
      ]);
      const canvas = $('avatar-3d-canvas');
      const wrap = $('avatar-3d-wrap');
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#38bdf8');
      scene.fog = new THREE.FogExp2('#bae6fd', 0.014);
      const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 140);
      camera.position.set(0, 4.4, 12.6);
      camera.lookAt(0, 2.8, 0);

      scene.add(new THREE.HemisphereLight('#ffffff', '#1e293b', 1.15));
      const dir = new THREE.DirectionalLight('#fffbeb', 1.35);
      dir.position.set(8, 16, 10);
      dir.castShadow = true;
      scene.add(dir);
      const rim = new THREE.DirectionalLight('#7cc8ff', 0.45);
      rim.position.set(-6, 5, -8);
      scene.add(rim);

      // 3D World Ground, Plaza Pad, Obby Blocks, Trees, Sun & Clouds
      const grass = new THREE.Mesh(
        new THREE.PlaneGeometry(90, 90),
        new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.88 }),
      );
      grass.rotation.x = -Math.PI / 2;
      grass.receiveShadow = true;
      scene.add(grass);

      const plaza = new THREE.Mesh(
        new THREE.CylinderGeometry(3.2, 3.4, 0.22, 32),
        new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.7 }),
      );
      plaza.position.y = 0.02;
      plaza.receiveShadow = true;
      scene.add(plaza);

      // Background Obby Blocks
      const obbySpecs = [
        [-6.5, 0.9, -7, 2.6, 1.8, 2.6, '#ef4444'],
        [-3.2, 1.6, -9, 2.4, 1.0, 2.4, '#facc15'],
        [4.2, 1.2, -8, 2.6, 2.4, 2.6, '#a855f7'],
      ];
      for (const [ox, oy, oz, ow, oh, od, oc] of obbySpecs) {
        const blk = new THREE.Mesh(new THREE.BoxGeometry(ow, oh, od), new THREE.MeshStandardMaterial({ color: oc, roughness: 0.55 }));
        blk.position.set(ox, oy, oz);
        blk.castShadow = true;
        blk.receiveShadow = true;
        scene.add(blk);
      }

      // Trees
      for (const [tx, tz] of [[-11, -11], [10, -10], [-12, 2], [12, 3]]) {
        const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.9, 3.2, 0.9), new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 }));
        trunk.position.set(tx, 1.6, tz);
        const leaves = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.2, 3.4), new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.8 }));
        leaves.position.set(tx, 4.5, tz);
        scene.add(trunk, leaves);
      }

      // Floating Golden Coin & Drifting Clouds
      const worldCoin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.55, 0.14, 16),
        new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#ca8a04', emissiveIntensity: 0.35, metalness: 0.6, roughness: 0.25 }),
      );
      worldCoin.rotation.x = Math.PI / 2;
      worldCoin.position.set(-3.2, 3.2, -9);
      scene.add(worldCoin);

      const sunBall = new THREE.Mesh(new THREE.SphereGeometry(2.6, 14, 14), new THREE.MeshBasicMaterial({ color: '#fef08a' }));
      sunBall.position.set(20, 22, -32);
      scene.add(sunBall);

      const clouds = [];
      const cloudMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
      for (let i = 0; i < 4; i++) {
        const cg = new THREE.Group();
        const c1 = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.4, 2.6), cloudMat);
        const c2 = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.6, 2.2), cloudMat);
        c2.position.set(0.6, 0.8, 0);
        cg.add(c1, c2);
        cg.position.set(-18 + i * 12, 13 + (i % 2) * 2.5, -24 - (i % 2) * 6);
        scene.add(cg);
        clouds.push(cg);
      }

      let avatarObj = null;
      let rotY = 0.35;
      let dragging = false;
      let lastX = 0;

      wrap.addEventListener('pointerdown', (e) => {
        dragging = true;
        lastX = e.clientX;
        wrap.setPointerCapture?.(e.pointerId);
      });
      wrap.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        rotY += (e.clientX - lastX) * 0.014;
        lastX = e.clientX;
      });
      const stopDrag = () => { dragging = false; };
      wrap.addEventListener('pointerup', stopDrag);
      wrap.addEventListener('pointercancel', stopDrag);

      const resize = () => {
        const w = wrap.clientWidth || $('avatar-stage')?.clientWidth || 280;
        const h = wrap.clientHeight || $('avatar-stage')?.clientHeight || 290;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      resize();
      window.addEventListener('resize', resize);

      let prevTime = performance.now();
      let rafId = 0;
      function loop(now) {
        rafId = 0;
        if (viewMode !== '3d' || document.hidden) return;
        const dt = Math.min(0.05, (now - prevTime) / 1000);
        prevTime = now;
        if (!dragging) rotY += dt * 0.55;
        worldCoin.rotation.z += dt * 2.4;
        clouds.forEach((c) => {
          c.position.x += dt * 0.9;
          if (c.position.x > 28) c.position.x = -28;
        });
        if (avatarObj) {
          avatarObj.group.rotation.y = rotY;
          avatarObj.animate('idle', 0, dt);
        }
        renderer.render(scene, camera);
        rafId = requestAnimationFrame(loop);
      }
      function ensureLoop() {
        if (!rafId && viewMode === '3d' && !document.hidden) {
          prevTime = performance.now();
          rafId = requestAnimationFrame(loop);
        }
      }
      document.addEventListener('visibilitychange', ensureLoop);
      ensureLoop();

      preview3D = {
        setAvatar(s, eq) {
          if (avatarObj) {
            avatarObj.group.traverse((node) => {
              if (node.geometry) node.geometry.dispose();
              if (node.material) {
                if (Array.isArray(node.material)) node.material.forEach((m) => { m.map?.dispose?.(); m.dispose(); });
                else { node.material.map?.dispose?.(); node.material.dispose(); }
              }
            });
            scene.remove(avatarObj.group);
          }
          avatarObj = createAvatar(s.displayName || s.username, { ...s, equipped: eq });
          avatarObj.group.rotation.y = rotY;
          scene.add(avatarObj.group);
          resize();
          renderer.render(scene, camera);
          ensureLoop();
          requestAnimationFrame(() => {
            if (viewMode === '3d') {
              resize();
              renderer.render(scene, camera);
            }
          });
        },
      };
      return preview3D;
    } catch {
      preview3DFailed = true;
      showHubToast('3D Preview Unavailable', 'Showing 2D avatar preview (WebGL disabled).', '🎨');
      const btn3d = $('btn-view-3d');
      if (btn3d) {
        btn3d.disabled = true;
        btn3d.title = '3D preview unavailable offline';
      }
      setPreviewMode('2d');
      return null;
    }
  })();
  return preview3DPromise;
}

function setPreviewMode(mode) {
  viewMode = !preview3DFailed ? '3d' : '2d';
  const is3d = viewMode === '3d';
  const btn3d = $('btn-view-3d');
  if (btn3d) btn3d.classList.toggle('active', is3d);
  $('avatar-preview').hidden = is3d;
  $('avatar-shadow').hidden = is3d;
  $('a-aura').hidden = is3d;
  $('avatar-3d-wrap').hidden = !is3d;
  if (is3d && lastPreviewState) {
    ensure3DPreview().then(p => { if (p && viewMode === '3d') p.setAvatar(lastPreviewState.s, lastPreviewState.eq); });
  }
}

function applyPreview(s, overrideEq = null) {
  const eq = overrideEq || getEquipped(s.username);
  const SKIN_THEMES = {
    skin_cyber: { torso: '#0f172a', pants: '#1e293b', skin: '#cbd5e1', face: 'cool' },
    skin_ninja: { torso: '#18181b', pants: '#09090b', skin: '#fbdcc4', face: 'fierce' },
    skin_astronaut: { torso: '#f8fafc', pants: '#e2e8f0', skin: '#fbdcc4', face: 'happy' },
    skin_lava: { torso: '#292524', pants: '#1c1917', skin: '#ea580c', face: 'fierce' },
    skin_gold: { torso: '#facc15', pants: '#eab308', skin: '#fde047', face: 'cool' },
    skin_cosmic: { torso: '#4c1d95', pants: '#1e1b4b', skin: '#c4b5fd', face: 'cool' },
  };
  const sk = SKIN_THEMES[eq.skin];
  $('a-torso').style.background = sk ? sk.torso : s.avatarColor;
  $('a-arm-l').style.background = sk ? sk.torso : s.avatarColor;
  $('a-arm-r').style.background = sk ? sk.torso : s.avatarColor;
  const skinCol = sk ? sk.skin : s.skinTone;
  $('a-head').style.background = skinCol;
  $('a-neck').style.background = skinCol;
  $('a-arm-l').querySelector('.a-hand').style.background = skinCol;
  $('a-arm-r').querySelector('.a-hand').style.background = skinCol;
  const pantsCol = sk ? sk.pants : s.pantsColor;
  $('a-leg-l').style.background = pantsCol;
  $('a-leg-r').style.background = pantsCol;
  $('a-hair').className = 'a-hair ' + (s.hairStyle || 'spiky');
  $('a-hair').style.background = s.hairStyle === 'cap' ? '' : (s.hairColor || HAIR_COLORS[0]);
  $('a-head').className = 'a-head face-' + (sk ? sk.face : (s.faceStyle || 'happy'));
  const eyeCol = s.eyeColor || EYE_COLORS[0];
  document.querySelectorAll('#avatar-preview .a-eye i').forEach(el => { el.style.background = eyeCol; });
  const shoeCol = s.shoeColor || SHOE_COLORS[0];
  document.querySelectorAll('#avatar-preview .a-shoe').forEach(el => { el.style.background = shoeCol; });
  const hatItem = MARKET_ITEMS.find(i => i.id === eq.hat);
  const faceItem = MARKET_ITEMS.find(i => i.id === eq.face);
  const backItem = MARKET_ITEMS.find(i => i.id === eq.back);
  const weaponItem = MARKET_ITEMS.find(i => i.id === eq.weapon);
  const petItem = MARKET_ITEMS.find(i => i.id === eq.pet);
  $('a-acc-hat').textContent = hatItem ? hatItem.icon : '';
  $('a-acc-face').textContent = faceItem ? faceItem.icon : '';
  $('a-acc-back').textContent = backItem ? backItem.icon : '';
  $('a-acc-weapon').textContent = weaponItem ? weaponItem.icon : '';
  if ($('a-acc-pet')) $('a-acc-pet').textContent = petItem ? petItem.icon : '';
  const auraMap = { gold_aura: 'gold', cyber_aura: 'cyber', ice_aura: 'ice', aura_hypernova: 'cyber' };
  $('a-aura').className = 'avatar-aura ' + (auraMap[eq.aura] || '');

  lastPreviewState = { s, eq };
  if (viewMode === '3d' && preview3D) preview3D.setAvatar(s, eq);

  const loadoutEl = $('avatar-loadout-strip');
  if (loadoutEl) {
    const slots = [
      { key: 'hat', label: 'Hat', emptyIcon: '🎩', item: hatItem },
      { key: 'weapon', label: 'Weapon', emptyIcon: '⚔️', item: weaponItem },
      { key: 'back', label: 'Back', emptyIcon: '🎒', item: backItem },
      { key: 'pet', label: 'Pet', emptyIcon: '🐾', item: petItem },
    ];
    loadoutEl.innerHTML = '';
    slots.forEach((sl) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'loadout-slot' + (sl.item ? ' equipped' : '');
      btn.title = sl.item ? `${sl.item.name} (Click to unequip)` : `No ${sl.label} equipped (Click to browse Marketplace)`;
      btn.innerHTML = `<span class="loadout-ico">${sl.item ? sl.item.icon : sl.emptyIcon}</span><span class="loadout-lbl">${sl.item ? sl.item.name : sl.label}</span>`;
      btn.onclick = () => {
        if (sl.item) {
          toggleEquip(s.username, sl.key, sl.item.id);
          hubSfx.equip();
          render();
        } else {
          location.hash = '#marketplace';
        }
      };
      loadoutEl.appendChild(btn);
    });
  }
}

function renderCoins() {
  const s = getSession();
  if (!s) return;
  const formatted = getCoins(s.username).toLocaleString();
  $('coin-count').textContent = formatted;
  if ($('md-coin-count')) $('md-coin-count').textContent = formatted;
}

function render() {
  const s = getSession();
  if (!s) return;
  $('user-name').textContent = s.displayName;
  $('welcome-name').textContent = s.displayName;
  $('avatar-dot').style.background = s.avatarColor;
  if ($('md-user-name')) $('md-user-name').textContent = s.displayName;
  if ($('md-avatar-dot')) $('md-avatar-dot').style.background = s.avatarColor;
  if ($('cockpit-avatar-box')) {
    $('cockpit-avatar-box').style.background = `linear-gradient(135deg, ${s.avatarColor || '#00b4ff'}, #1e293b)`;
  }
  if ($('cockpit-avatar-initial')) {
    $('cockpit-avatar-initial').textContent = ((s.displayName || s.username || 'P')[0] || 'P').toUpperCase();
  }
  if ($('cockpit-role-pill')) {
    const role = getRole(s.username);
    const archMap = {
      cyber_runner: '⚡ CYBER RUNNER (+5% SPRINT)',
      void_knight: '🛡️ VOID KNIGHT (+15 SHIELD HP)',
      pixel_mage: '🔮 PIXEL MAGE (+10% RUNE DMG)',
      solar_mecha: '🤖 SOLAR MECHA (+10% BITZ)',
    };
    const archLabel = archMap[s.starterArchetype] || '⚡ CYBER RUNNER';
    $('cockpit-role-pill').textContent = role === 'owner' ? `OWNER • ${archLabel}` : role === 'admin' ? `ADMIN • ${archLabel}` : s.guest ? `GUEST • ${archLabel}` : archLabel;
  }
  const guestPill = $('guest-mode-pill');
  if (guestPill) guestPill.hidden = !s.guest;
  applyPreview(s);
  renderCoins();
}

const guestSignupBtn = $('btn-guest-signup');
if (guestSignupBtn) {
  guestSignupBtn.addEventListener('click', () => {
    hubSfx.click();
    signOut();
  });
}

// Jump Back In (Multi-Recent Worlds Quick-Launch Strip) — module-scoped for Discover/Quick-Jump access
const recentStorageKey = 'bv_recent_worlds_' + (session?.username || 'guest');
function getRecentWorlds() {
  let list = [];
  try {
    const parsed = JSON.parse(localStorage.getItem(recentStorageKey) || '[]');
    if (Array.isArray(parsed)) list = parsed.filter((w) => w && w.href);
  } catch {
    list = [];
  }
  const last = session?.username ? getLastWorld(session.username) : null;
  if (last && last.href) {
    const safeLastHref = safeGameHref(last.href);
    if (!list.some((w) => w.href === safeLastHref)) {
      const meta = getWorldByHref(safeLastHref);
      list.unshift({
        id: last.id || meta?.id || safeLastHref,
        label: last.label || meta?.title || 'Recent World',
        href: safeLastHref,
        icon: meta?.icon || '🕹️',
        ts: last.ts || Date.now(),
      });
    }
  }
  return list.slice(0, 5);
}
function pushRecentWorld(id, label, href) {
  if (!session?.username) return;
  const safeHref = safeGameHref(href);
  const meta = getWorldByHref(safeHref);
  const entry = {
    id: id || meta?.id || safeHref,
    label: label || meta?.title || 'DashBlox World',
    href: safeHref,
    icon: meta?.icon || '🕹️',
    ts: Date.now(),
  };
  const next = [entry, ...getRecentWorlds().filter((w) => w.href !== safeHref)].slice(0, 5);
  localStorage.setItem(recentStorageKey, JSON.stringify(next));
}

if (session) {
  render();

  // Daily DashBitz button + Streak Freeze + XP Level
  function renderProgression() {
    const streakEl = $('streak-badges');
    const info = getDailyStreak(session.username);
    if (streakEl) {
      const pills = STREAK_REWARDS.map((rew, i) => {
        const day = i + 1;
        const done = day <= info.streak;
        const next = !info.claimedToday && day === ((info.streak % STREAK_REWARDS.length) + 1);
        return `<span class="streak-pill${done ? ' done' : ''}${next ? ' next' : ''}">D${day} +${rew}</span>`;
      }).join('');
      const freezeBtn = `<button type="button" id="btn-streak-freeze" class="streak-pill" title="Streak Freeze protects your streak if you miss 1 day!">${info.freezeProtected ? '🛡️ Protected' : `❄️ ${info.freezes} Freeze${info.freezes === 1 ? '' : 's'}`} ${info.freezes < 3 ? `(+${STREAK_FREEZE_COST} DB)` : '(Max)'}</button>`;
      streakEl.innerHTML = pills + freezeBtn;
      const fBtn = $('btn-streak-freeze');
      if (fBtn) {
        fBtn.onclick = () => {
          const res = buyStreakFreeze(session.username);
          if (!res.ok) {
            showHubToast('Streak Freeze', res.error, '❄️');
            return;
          }
          hubSfx.buy();
          showHubToast('Streak Freeze Ready!', `You now hold ${res.freezes} Streak Freeze${res.freezes === 1 ? '' : 's'}.`, '❄️');
          renderCoins();
          renderProgression();
        };
      }
    }
    const xpInfo = getLevelInfo(getXp(session.username));
    const xpBar = $('xp-bar');
    const xpLabel = $('xp-label');
    if (xpBar) xpBar.style.width = `${xpInfo.progressPct}%`;
    if (xpLabel) xpLabel.textContent = `Lv ${xpInfo.level} ${xpInfo.title} • ${xpInfo.currentLevelXp}/${xpInfo.nextLevelXp} XP`;
    if ($('md-user-level')) $('md-user-level').textContent = `Lv ${xpInfo.level} ${xpInfo.title}`;
    if ($('top-user-lvl')) $('top-user-lvl').textContent = `Lv.${xpInfo.level}`;
    if ($('wheel-notify-dot')) {
      $('wheel-notify-dot').hidden = !(canSpinWheel(session.username) || canClaimDaily(session.username));
    }
  }

  function refreshDailyBtn() {
    const btn = $('btn-daily');
    if (canClaimDaily(session.username)) {
      const info = getDailyStreak(session.username);
      btn.disabled = false;
      btn.textContent = `🎁 Claim Day ${((info.streak % STREAK_REWARDS.length) + 1)} (+${info.nextReward} DB)`;
    } else {
      btn.disabled = true;
      btn.textContent = '✓ Daily Claimed';
    }
  }
  refreshDailyBtn();
  renderProgression();
  $('btn-daily').onclick = () => {
    const res = claimDailyBonus(session.username);
    if (res) {
      hubSfx.fanfare();
      if (res.freezeUsed) showHubToast('Streak Saved!', 'A Streak Freeze protected your daily streak!', '❄️');
      if (res.token) showHubToast('Day 7 Bonus!', `Earned ${res.token.icon} ${res.token.name} Token!`, '🎁');
      if (res.xpRes?.leveledUp) showHubToast(`Level ${res.xpRes.level}!`, `+${res.xpRes.bonusCoins} bonus DashBitz!`, '⭐');
      renderCoins();
      refreshDailyBtn();
      renderProgression();
    }
  };

  // Starter Adventure (3-Step Onboarding Checklist)
  function renderStarterAdventure() {
    const box = $('starter-adventure');
    if (!box) return;
    const state = getStarterAdventure(session.username);
    if (state.claimed) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const stepsHtml = STARTER_STEPS.map((st) => {
      const done = state.steps[st.id];
      return `<div class="starter-step${done ? ' done' : ''}"><span>${done ? '✅' : st.icon}</span><span>${st.label}</span></div>`;
    }).join('');
    box.innerHTML = `
      <div class="starter-head">
        <div>
          <strong>🚀 Starter Adventure (${state.completedCount}/${STARTER_STEPS.length})</strong>
          <div class="starter-sub">Complete 3 quick steps to earn +100 DashBitz &amp; Explorer Badge!</div>
        </div>
        <button id="btn-claim-starter" type="button" class="btn ${state.allDone ? 'btn-play' : 'btn-ghost'}" ${state.allDone ? '' : 'disabled'}>
          ${state.allDone ? '🎁 Claim 100 DB!' : `${state.completedCount}/3 Done`}
        </button>
      </div>
      <div class="starter-steps">${stepsHtml}</div>
    `;
    const claimBtn = $('btn-claim-starter');
    if (claimBtn && state.allDone) {
      claimBtn.onclick = () => {
        const res = claimStarterReward(session.username);
        if (!res.ok) return;
        hubSfx.fanfare();
        showHubToast('Starter Adventure Complete!', '+100 DashBitz & Explorer Badge unlocked!', '🚀');
        renderCoins();
        renderProgression();
        renderStarterAdventure();
      };
    }
  }
  window._refreshStarterAdventure = renderStarterAdventure;

  function buildWorldSceneHtml(scene) {
    if (scene === 'obby') {
      return '<div class="obby-art"><div class="plat p1"></div><div class="plat p2"></div><div class="plat p3"></div><div class="coin-float"></div><div class="lava-strip"></div></div>';
    }
    if (scene === 'labyrinth') {
      return '<div class="lab-art"><div class="lab-wall w1"></div><div class="lab-wall w2"></div><div class="lab-wall w3"></div><div class="lab-key">🔑</div></div>';
    }
    if (scene === 'build') {
      return '<div class="build-art"><div class="bp-grid"></div><div class="stack"><i class="b1"></i><i class="b2"></i><i class="b3"></i></div></div>';
    }
    if (scene === 'geodash') {
      return '<div class="gd-art"><div class="gd-cube"></div><div class="gd-spike s1"></div><div class="gd-spike s2"></div><div class="gd-floor"></div></div>';
    }
    if (scene === 'flappy') {
      return '<div class="flappy-art"><div class="flappy-pipe top"></div><div class="flappy-pipe bot"></div><div class="flappy-bird">🐤</div></div>';
    }
    const s = scene && typeof scene === 'object' ? scene : {};
    const parts = [];
    if (s.sun) parts.push('<div class="scene-sun"></div>');
    if (s.bg === 'stars') parts.push('<div class="scene-stars"></div>');
    else if (s.bg === 'grid') parts.push('<div class="scene-grid"></div>');
    if (s.orbit) parts.push('<div class="scene-orbit"></div>');
    if (s.doomGlow) parts.push('<div class="doom-visor-glow"></div>');
    if (s.left) parts.push(`<div class="scene-chip c-left">${escapeHtml(s.left)}</div>`);
    if (s.center) parts.push(`<div class="scene-pedestal">${escapeHtml(s.center)}</div>`);
    if (s.right) parts.push(`<div class="scene-chip c-right">${escapeHtml(s.right)}</div>`);
    return parts.join('');
  }

  function renderDiscoverGrid() {
    const grid = $('discover-grid');
    if (!grid) return;
    const emptyEl = $('discover-empty');
    grid.querySelectorAll('.game-card').forEach((el) => el.remove());
    const frag = document.createDocumentFragment();
    WORLDS_CATALOG.forEach((w, idx) => {
      const card = document.createElement('article');
      card.className = `game-card glass ${w.cardClass || `card-${w.id}`}`;
      if (w.cardId) card.id = w.cardId;
      card.dataset.cat = w.cat || 'arcade';
      card.dataset.genre = w.genre || 'arcade';
      card.dataset.worldId = w.id;
      card.dataset.order = String(idx);
      if (w.searchExtra) card.dataset.title = w.searchExtra;
      const metaHtml = (w.meta || []).map((m) => `<span>${escapeHtml(m)}</span>`).join('');
      const ctaHref = safeGameHref(w.href);
      const ctaClass = w.ctaClass || 'btn btn-play';
      const ctaIdAttr = w.ctaId ? ` id="${escapeHtml(w.ctaId)}"` : '';
      card.innerHTML = `
        <div class="thumb ${escapeHtml(w.thumbClass || `thumb-${w.id}`)}">
          <span class="badge">${escapeHtml(w.badge || '')}</span>
          <span class="playing-badge">${escapeHtml(w.playingBadge || '')}</span>
          ${buildWorldSceneHtml(w.scene)}
        </div>
        <div class="info">
          <h3>${escapeHtml(w.title)}</h3>
          <p>${escapeHtml(w.cardDesc || w.sub || '')}</p>
          <div class="meta-row">${metaHtml}</div>
          <a class="${escapeHtml(ctaClass)}"${ctaIdAttr} href="${ctaHref}">${escapeHtml(w.cta || '▶ Play')}</a>
        </div>
      `;
      frag.appendChild(card);
    });
    if (emptyEl) grid.insertBefore(frag, emptyEl);
    else grid.appendChild(frag);
  }
  renderDiscoverGrid();
  renderStarterAdventure();

  // Jump Back In (Multi-Recent Worlds Quick-Launch Strip)
  function renderJumpBackIn() {
    const box = $('jump-back-in');
    if (!box) return;
    const recent = getRecentWorlds();
    if (!recent.length) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const itemsHtml = recent.map((w, idx) => {
      const safeHref = safeGameHref(w.href);
      const meta = getWorldByHref(safeHref);
      const icon = escapeHtml(w.icon || meta?.icon || '🕹️');
      const label = escapeHtml(w.label || meta?.title || 'World');
      return `<a href="${safeHref}" class="recent-world-pill${idx === 0 ? ' is-latest' : ''}" data-recent-href="${safeHref}" title="Jump back into ${label}">
        <span class="rw-ico">${icon}</span>
        <span class="rw-label">${label}</span>
        <span class="rw-cta">${idx === 0 ? 'Continue →' : 'Play'}</span>
      </a>`;
    }).join('');
    box.innerHTML = `
      <div class="jump-inner">
        <span class="jump-title">🕹️ Jump Back In</span>
        <div class="recent-worlds-strip" id="recent-worlds-strip">${itemsHtml}</div>
      </div>
    `;
    box.querySelectorAll('.recent-world-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        hubSfx.click();
        hapticPattern?.([8]);
        const href = pill.dataset.recentHref;
        const meta = getWorldByHref(href);
        if (session && href) {
          recordWorldPlayed(session.username, meta?.id || href, meta?.title || pill.querySelector('.rw-label')?.textContent || 'World', href);
          pushRecentWorld(meta?.id || href, meta?.title || pill.querySelector('.rw-label')?.textContent || 'World', href);
        }
      });
    });
  }
  renderJumpBackIn();

  // Midnight countdown timer for Daily Challenges & Daily Items
  function updateCountdowns() {
    const now = new Date();
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    const sec = Math.max(0, Math.floor((midnight - now) / 1000));
    const h = String(Math.floor(sec / 3600)).padStart(2, '0');
    const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    $('daily-reset-timer').textContent = `Resets in ${h}:${m}:${s}`;
    $('shop-reset-timer').textContent = `Refreshes in ${h}:${m}:${s}`;
  }
  updateCountdowns();
  setInterval(updateCountdowns, 1000);

  // Daily Challenges (Rotating Multi-Genre + All-Clear Bonus Chest)
  function renderChallenges() {
    const grid = $('challenges-grid');
    grid.innerHTML = '';
    const data = getChallenges(session.username);
    const todayDefs = getTodayChallenges();
    let claimedCount = 0;
    todayDefs.forEach(def => {
      const prog = Math.min(def.goal, data.progress[def.key] || 0);
      const done = prog >= def.goal;
      const claimed = !!data.claimed[def.key];
      if (claimed) claimedCount += 1;
      const pct = Math.round((prog / def.goal) * 100);
      const card = document.createElement('article');
      card.className = 'chal-card glass';
      card.innerHTML = `
        <div class="chal-top">
          <div class="chal-icon">${def.icon}</div>
          <div><h3>${def.title}</h3><p>${def.desc}</p></div>
        </div>
        <div class="chal-bar"><div style="width:${pct}%"></div></div>
        <div class="chal-foot">
          <span>${prog} / ${def.goal} • +${def.reward} DashBitz</span>
          <button class="btn ${claimed ? 'btn-ghost' : (done ? 'btn-play' : 'btn-ghost')}" type="button" ${!done || claimed ? 'disabled' : ''}>
            ${claimed ? '✓ Claimed' : (done ? 'Claim!' : 'In Progress')}
          </button>
        </div>
      `;
      card.querySelector('button').onclick = () => {
        const res = claimChallenge(session.username, def.key);
        if (res) {
          hubSfx.fanfare();
          if (res.xpRes?.leveledUp) showHubToast(`Level ${res.xpRes.level}!`, `+${res.xpRes.bonusCoins} bonus DashBitz!`, '⭐');
          renderCoins();
          renderChallenges();
          renderProgression();
        }
      };
      grid.appendChild(card);
    });

    // All-Clear Bonus Chest
    const allDone = claimedCount === todayDefs.length;
    const chest = document.createElement('article');
    chest.className = 'chal-card glass chal-chest';
    chest.innerHTML = `
      <div class="chal-top">
        <div class="chal-icon">🧰</div>
        <div><h3>All-Clear Bonus Chest</h3><p>Claim all 3 daily quests for +75 DB, +35 XP &amp; a Token!</p></div>
      </div>
      <div class="chal-bar"><div style="width:${Math.round((claimedCount / todayDefs.length) * 100)}%"></div></div>
      <div class="chal-foot">
        <span>${claimedCount} / ${todayDefs.length} Quests Claimed</span>
        <button class="btn ${data.allClearClaimed ? 'btn-ghost' : (allDone ? 'btn-play' : 'btn-ghost')}" type="button" ${!allDone || data.allClearClaimed ? 'disabled' : ''}>
          ${data.allClearClaimed ? '✓ Opened' : (allDone ? 'Open Chest!' : 'Locked')}
        </button>
      </div>
    `;
    chest.querySelector('button').onclick = () => {
      const res = claimAllClearBonus(session.username);
      if (!res.ok) return;
      hubSfx.fanfare();
      showHubToast('All-Clear Chest Opened!', `+${res.coins} DB, +${res.xp} XP & ${res.token.icon} ${res.token.name} Token!`, '🧰');
      if (res.xpRes?.leveledUp) showHubToast(`Level ${res.xpRes.level}!`, `+${res.xpRes.bonusCoins} bonus DashBitz!`, '⭐');
      renderCoins();
      renderChallenges();
      renderProgression();
    };
    grid.appendChild(chest);
  }
  renderChallenges();

  // Blooket/Funtopia-style Daily Wheel (includes Token drops!)
  const WHEEL_SLICES = [
    { label: '+25 DB', coins: 25, color: '#0ea5e9' },
    { label: '🪙 Token!', coins: 0, tokenMin: 0, color: '#8b5cf6' },
    { label: '+50 DB', coins: 50, color: '#22c55e' },
    { label: '+100 DB', coins: 100, color: '#f59e0b' },
    { label: '✨ Rare+ Token!', coins: 0, tokenMin: 2, color: '#ec4899' },
    { label: '+35 DB', coins: 35, color: '#64748b' },
    { label: '+200 DB!', coins: 200, color: '#eab308' },
    { label: '🪙 Token!', coins: 0, tokenMin: 1, color: '#14b8a6' },
  ];
  let wheelAngle = 0;
  let spinning = false;

  function drawWheel(angle) {
    const canvas = $('wheel-canvas');
    const ctx = canvas.getContext('2d');
    const r = 156;
    const cx = 160, cy = 160;
    const step = (Math.PI * 2) / WHEEL_SLICES.length;
    ctx.clearRect(0, 0, 320, 320);
    WHEEL_SLICES.forEach((s, i) => {
      const a0 = angle + i * step;
      const a1 = a0 + step;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, a0, a1);
      ctx.closePath();
      ctx.fillStyle = s.color;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#0b1020';
      ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a0 + step / 2);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 17px Fredoka, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.label, r - 16, 0);
      ctx.restore();
    });
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fillStyle = '#0b1020';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
  drawWheel(wheelAngle);

  function refreshWheelBtn() {
    const can = canSpinWheel(session.username);
    $('btn-open-wheel').textContent = can ? '🎡 Daily Wheel (Ready!)' : '🎡 Daily Wheel ✓';
    $('wm-spin').disabled = !can || spinning;
    if (!can && !spinning) $('wm-spin').textContent = 'Come back tomorrow!';
    else if (can && !spinning) $('wm-spin').textContent = 'Spin!';
  }
  refreshWheelBtn();

  $('btn-open-wheel').onclick = () => {
    $('wm-result').textContent = canSpinWheel(session.username) ? 'Tap Spin to win DashBitz!' : 'You already spun today!';
    refreshWheelBtn();
    $('wheel-modal').hidden = false;
  };
  $('wm-close').onclick = () => { if (!spinning) $('wheel-modal').hidden = true; };

  $('wm-spin').onclick = () => {
    if (spinning || !canSpinWheel(session.username)) return;
    spinning = true;
    localStorage.setItem('bv_wheel_' + session.username, todayKey());
    $('wm-spin').disabled = true;
    $('wm-result').textContent = 'Spinning…';
    const winIdx = Math.floor(Math.random() * WHEEL_SLICES.length);
    const step = (Math.PI * 2) / WHEEL_SLICES.length;
    // Pointer is at top (-PI/2). Align slice winIdx center to -PI/2.
    const targetSliceCenter = winIdx * step + step / 2;
    const finalAngle = (Math.PI * 2 * (6 + Math.floor(Math.random() * 3))) + (-Math.PI / 2 - targetSliceCenter);
    const startAngle = wheelAngle % (Math.PI * 2);
    const startTime = performance.now();
    const dur = 3800;

    function anim(now) {
      const t = Math.min(1, (now - startTime) / dur);
      const ease = 1 - Math.pow(1 - t, 3.5);
      wheelAngle = startAngle + (finalAngle - startAngle) * ease;
      drawWheel(wheelAngle);
      if (t < 1) {
        requestAnimationFrame(anim);
      } else {
        spinning = false;
        const prize = WHEEL_SLICES[winIdx];
        recordWheelSpin(session.username, prize.coins);
        if (prize.tokenMin !== undefined) {
          const tok = rollRandomToken(prize.tokenMin);
          giveToken(session.username, tok.id, 1);
          $('wm-result').textContent = `🎉 You won ${tok.icon} ${tok.name} Token!`;
          lobby?.sendActivity?.(`${session.displayName} won a ${tok.icon} ${tok.name} Token on the Daily Wheel!`, null, tok.icon);
        } else {
          $('wm-result').textContent = `🎉 You won ${prize.label}!`;
          if (prize.coins >= 100) {
            lobby?.sendActivity?.(`${session.displayName} hit +${prize.coins} DashBitz on the Daily Prize Wheel!`, null, '🎡');
          }
        }
        const xpRes = awardXp(session.username, 15);
        completeStarterStep(session.username, 'spin_wheel');
        if (xpRes?.leveledUp) showHubToast(`Level ${xpRes.level}!`, `+${xpRes.bonusCoins} bonus DashBitz!`, '⭐');
        renderCoins();
        refreshWheelBtn();
        renderProgression();
        renderStarterAdventure();
        hubSfx.fanfare();
      }
    }
    requestAnimationFrame(anim);
  };

  // Token Vault Modal (12 Funtopia-style tokens, less rare, infinite for Owner)
  function renderTokensModal() {
    const inf = hasInfiniteTokens(session.username);
    const bag = getTokens(session.username);
    $('tm-inf-pill').hidden = !inf;
    $('tm-roll').textContent = inf ? '🎲 Roll Random Token (Free ∞)' : '🎲 Roll Random Token (100 DB)';

    const grid = $('tm-grid');
    grid.innerHTML = '';
    WHEEL_TOKENS.forEach(tok => {
      const count = bag[tok.id] || 0;
      const card = document.createElement('div');
      card.className = 'token-card';
      card.style.borderColor = tok.color;

      const icon = document.createElement('div');
      icon.className = 'tok-icon';
      icon.textContent = tok.icon;

      const name = document.createElement('div');
      name.className = 'tok-name';
      name.style.color = tok.color;
      name.textContent = tok.name;

      const meta = document.createElement('div');
      meta.className = 'tok-meta';
      meta.textContent = `${tok.weight}% odds · +${tok.value} DB`;

      const cnt = document.createElement('div');
      cnt.className = 'tok-count';
      cnt.textContent = inf ? 'Owned: ∞' : `Owned: ${count}`;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-sm ' + (inf || count > 0 ? 'btn-play' : 'btn-ghost');
      btn.disabled = !inf && count < 1;
      btn.textContent = `Redeem (+${tok.value} DB)`;
      btn.onclick = () => {
        const res = redeemToken(session.username, tok.id);
        if (!res.ok) { $('tm-msg').textContent = res.error; return; }
        renderCoins();
        $('tm-msg').textContent = `Redeemed ${tok.icon} ${tok.name} for +${tok.value} DashBitz!${inf ? ' (∞ kept)' : ''}`;
        renderTokensModal();
      };

      card.append(icon, name, meta, cnt, btn);
      grid.appendChild(card);
    });
  }

  $('btn-open-tokens').onclick = () => {
    $('tm-msg').textContent = '';
    renderTokensModal();
    $('tokens-modal').hidden = false;
  };
  $('tm-close').onclick = () => { $('tokens-modal').hidden = true; };
  $('tm-roll').onclick = () => {
    const inf = hasInfiniteTokens(session.username);
    if (!inf) {
      if (getCoins(session.username) < 100) {
        $('tm-msg').textContent = 'Need 100 DashBitz to roll!';
        return;
      }
      addCoins(session.username, -100);
      renderCoins();
    }
    const tok = rollRandomToken(0);
    if (!inf) giveToken(session.username, tok.id, 1);
    $('tm-msg').textContent = `🎉 Rolled ${tok.icon} ${tok.name} Token! (${tok.weight}% odds)`;
    renderTokensModal();
  };

  // Friends Strip + Friend Modal
  let activeFriend = null;
  const friendChats = {};

  function openFriendModal(f) {
    activeFriend = f;
    $('fm-name').textContent = f.displayName;
    $('fm-status').textContent = f.status;
    $('fm-avatar').style.background = f.color;
    $('fm-avatar').textContent = f.displayName[0].toUpperCase();
    $('fm-join').style.display = f.game ? '' : 'none';
    if (!friendChats[f.username]) {
      friendChats[f.username] = [];
    }
    const rmBtn = $('fm-remove');
    if (rmBtn) {
      rmBtn.onclick = () => {
        const updated = removeFriend(session.username, f.username);
        $('friend-modal').hidden = true;
        renderFriends(updated);
        updateCardLiveCounts(livePresence);
        const msgEl = $('friend-msg');
        if (msgEl) {
          msgEl.style.color = 'var(--muted)';
          msgEl.textContent = `Removed ${f.displayName || f.username} from friends.`;
          setTimeout(() => { msgEl.textContent = ''; }, 1800);
        }
      };
    }
    renderFriendChat();
    $('friend-modal').hidden = false;
  }

  function renderFriendChat() {
    if (!activeFriend) return;
    const log = $('fm-chat');
    log.innerHTML = '';
    (friendChats[activeFriend.username] || []).forEach(msg => {
      const p = document.createElement('p');
      p.textContent = msg;
      log.appendChild(p);
    });
    log.scrollTop = log.scrollHeight;
  }

  let livePresence = {};
  const plazaFeedItems = [
    { icon: '⚡', text: 'jbrinso cleared Mega Obby in 38.4s!' },
    { icon: '⚔️', text: 'ShadowValkyrie reached Island 12 in Skyfall Ruins!' },
    { icon: '🪐', text: 'CosmicRaider pulled off a Supernova Heist in Steal a Planet!' },
    { icon: '🪪', text: 'jbrinso earned an S+ License in Licensed to Drive!' },
  ];

  function renderPlazaFeed() {
    const feedEl = $('plaza-feed-list');
    if (!feedEl) return;
    feedEl.innerHTML = '';
    plazaFeedItems.slice(0, 8).forEach((item) => {
      const row = document.createElement('div');
      row.className = 'plaza-feed-item';
      row.innerHTML = `<span>${escapeHtml(item.icon || '⚡')}</span><span>${escapeHtml(item.text)}</span>`;
      feedEl.appendChild(row);
    });
  }

  function pushPlazaFeed(text, icon = '⚡') {
    if (!text) return;
    plazaFeedItems.unshift({ icon, text });
    if (plazaFeedItems.length > 12) plazaFeedItems.length = 12;
    renderPlazaFeed();
  }
  renderPlazaFeed();

  function appendPlazaChatMsg(msg, isHistory = false) {
    const log = $('plaza-chat-log');
    if (!log) return;
    const author = msg.display_name || msg.fromDisplay || msg.username || msg.from || 'Player';
    const username = String(msg.username || msg.from || author).toLowerCase();
    const isSelf = session && username === String(session.username || '').toLowerCase();
    const color = msg.avatar_color || msg.color || (isSelf ? session.avatarColor : '#00b4ff') || '#00b4ff';
    const text = String(msg.message || msg.text || '').trim();
    if (!text) return;

    const row = document.createElement('div');
    row.className = 'plaza-msg-row' + (isSelf ? ' is-self' : '');

    const dot = document.createElement('div');
    dot.className = 'plaza-msg-dot';
    dot.style.background = color;
    dot.textContent = username === 'dashguard' ? '🛡️' : (Array.from(author)[0] || '?').toUpperCase();

    const body = document.createElement('div');
    body.className = 'plaza-msg-body';

    const meta = document.createElement('div');
    meta.className = 'plaza-msg-meta';
    const nameEl = document.createElement('span');
    nameEl.className = 'plaza-msg-author';
    nameEl.style.color = color;
    nameEl.textContent = author;

    const timeEl = document.createElement('span');
    timeEl.className = 'plaza-msg-time';
    const ts = msg.created_at ? new Date(msg.created_at) : (msg.ts ? new Date(msg.ts) : new Date());
    timeEl.textContent = Number.isNaN(ts.getTime()) ? '' : ts.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    meta.append(nameEl, timeEl);

    if (!isSelf && username && username !== 'dashblox' && username !== 'dashguard') {
      const repBtn = document.createElement('button');
      repBtn.type = 'button';
      repBtn.textContent = '🚩';
      repBtn.title = `Report ${author} to DashGuard`;
      repBtn.setAttribute('aria-label', repBtn.title);
      repBtn.style.cssText = 'margin-left:auto;background:none;border:none;cursor:pointer;font-size:.75rem;opacity:.65;padding:0 3px;';
      repBtn.onclick = () => {
        const rate = checkInteractionRate(session?.username || 'Player', 'report');
        if (!rate.allowed) {
          appendPlazaChatMsg({ username: GUARD_BOT.username, display_name: GUARD_BOT.displayName, avatar_color: GUARD_BOT.avatarColor, message: rate.reason });
          return;
        }
        reportSafetyIncident({
          room: 'lobby',
          reporter: session?.username || 'Player',
          target: username,
          category: 'player_report',
          severity: 'medium',
          excerpt: text,
          actionTaken: 'player_reported',
        });
        appendPlazaChatMsg({ username: GUARD_BOT.username, display_name: GUARD_BOT.displayName, avatar_color: GUARD_BOT.avatarColor, message: `Reported ${author} for moderator review.` });
      };
      const blkBtn = document.createElement('button');
      blkBtn.type = 'button';
      blkBtn.textContent = '🔇';
      blkBtn.title = `Mute ${author}`;
      blkBtn.setAttribute('aria-label', blkBtn.title);
      blkBtn.style.cssText = 'background:none;border:none;cursor:pointer;font-size:.75rem;opacity:.65;padding:0 3px;';
      blkBtn.onclick = () => {
        blockUser(username);
        appendPlazaChatMsg({ username: GUARD_BOT.username, display_name: GUARD_BOT.displayName, avatar_color: GUARD_BOT.avatarColor, message: `Muted ${author}. Their messages are now hidden.` });
      };
      meta.append(repBtn, blkBtn);
    }

    const txtEl = document.createElement('div');
    txtEl.className = 'plaza-msg-text';
    txtEl.textContent = text;

    body.append(meta, txtEl);
    if (msg.videoUrl && /^(blob:|data:video\/|https?:)/i.test(String(msg.videoUrl))) {
      const vid = document.createElement('video');
      vid.src = msg.videoUrl;
      vid.controls = true;
      vid.playsInline = true;
      vid.style.cssText = 'display:block;max-width:250px;max-height:165px;border-radius:10px;margin-top:6px;background:#000;';
      body.appendChild(vid);
    }
    row.append(dot, body);
    log.appendChild(row);
    while (log.children.length > 50) log.removeChild(log.firstChild);
    log.scrollTop = log.scrollHeight;
    if (!isHistory && !isSelf) hubSfx.click();
  }

  fetchChatHistory('lobby', 25).then((rows) => {
    const log = $('plaza-chat-log');
    if (!log) return;
    log.innerHTML = '';
    if (!rows.length) {
      appendPlazaChatMsg({
        username: 'DashBlox',
        display_name: 'DashBlox Plaza',
        avatar_color: '#22c55e',
        message: 'Welcome to the Live Community Plaza! Say hi or join an active game room.',
      }, true);
      return;
    }
    rows.forEach((r) => appendPlazaChatMsg(r, true));
  });

  function updateCardLiveCounts(onlineMap) {
    const entries = Object.values(onlineMap || {});
    const totalOnline = Math.max(1, entries.length);
    if ($('plaza-online-count')) $('plaza-online-count').textContent = `🟢 ${totalOnline} in Plaza`;
    if ($('plaza-active-pill')) $('plaza-active-pill').textContent = `${totalOnline} online`;
    document.querySelectorAll('header nav a[data-nav-sec="friends"]').forEach((a) => {
      a.innerHTML = totalOnline > 1 ? `💬 Plaza <span class="nav-live-pill">${totalOnline}</span>` : '💬 Plaza';
    });

    const myFriends = new Set((getFriends(session.username) || []).map((f) => String(f.username || '').toLowerCase()));
    const myUname = String(session.username || '').toLowerCase();

    // Render active players list in the Plaza sidebar with +Friend, Wave & Join actions
    const onlineList = $('plaza-online-list');
    if (onlineList) {
      onlineList.innerHTML = '';
      const displayEntries = entries.length ? entries : [{
        username: session.username,
        displayName: session.displayName,
        avatarColor: session.avatarColor,
        status: 'In Hub',
        game: null,
      }];
      displayEntries.forEach((p) => {
        const pUname = String(p.username || '').toLowerCase();
        const isYou = pUname === myUname;
        const isFriend = !isYou && myFriends.has(pUname);

        const row = document.createElement('div');
        row.className = 'plaza-online-row';
        const left = document.createElement('div');
        left.className = 'plaza-online-user';
        const dot = document.createElement('div');
        dot.className = 'plaza-msg-dot';
        dot.style.background = p.avatarColor || '#00b4ff';
        dot.textContent = ((p.displayName || p.username || '?')[0] || '?').toUpperCase();
        const txtWrap = document.createElement('div');
        txtWrap.style.minWidth = '0';
        const nm = document.createElement('div');
        nm.className = 'plaza-online-name';
        nm.textContent = (p.displayName || p.username || 'Player') + (isYou ? ' (You)' : '') + (isFriend ? ' ⭐' : '');
        const st = document.createElement('div');
        st.className = 'plaza-online-status';
        st.textContent = p.status || 'In Hub';
        txtWrap.append(nm, st);
        left.append(dot, txtWrap);
        left.style.cursor = 'pointer';
        left.title = `Open ${p.displayName || p.username}'s profile & chat`;
        left.onclick = () => {
          openFriendModal({
            username: p.username,
            displayName: p.displayName || p.username,
            color: p.avatarColor || '#00b4ff',
            status: p.status || 'In Hub',
            game: p.game || null,
          });
        };
        row.appendChild(left);

        if (!isYou) {
          const actions = document.createElement('div');
          actions.style.cssText = 'display:flex;align-items:center;gap:5px;flex-shrink:0;';

          if (!isFriend && p.username) {
            const addB = document.createElement('button');
            addB.type = 'button';
            addB.className = 'plaza-act-btn';
            addB.textContent = '+Friend';
            addB.title = `Add ${p.displayName || p.username} as a friend`;
            addB.onclick = () => {
              try {
                const updated = addFriend(session.username, p.username, {
                  username: p.username,
                  displayName: p.displayName || p.username,
                  avatarColor: p.avatarColor,
                });
                renderFriends(updated);
                updateCardLiveCounts(livePresence);
                showHubToast(`Added ${p.displayName || p.username}!`, 'You can now DM & join their games anytime.', '⭐');
                lobby?.sendWave(p.username);
              } catch (err) {
                showHubToast('Friends', err.message, 'ℹ️');
              }
            };
            actions.appendChild(addB);
          }

          const waveB = document.createElement('button');
          waveB.type = 'button';
          waveB.className = 'plaza-act-btn';
          waveB.textContent = '👋';
          waveB.title = `Wave at ${p.displayName || p.username}`;
          waveB.setAttribute('aria-label', waveB.title);
          waveB.onclick = () => {
            lobby?.sendWave(p.username);
            showHubToast(`Waved at ${p.displayName || p.username}!`, p.status || 'In Hub', '👋');
          };
          actions.appendChild(waveB);

          const challB = document.createElement('button');
          challB.type = 'button';
          challB.className = 'plaza-act-btn';
          challB.style.borderColor = '#f59e0b';
          challB.style.color = '#fde047';
          challB.textContent = '⚔️';
          challB.title = `Challenge ${p.displayName || p.username} to a match!`;
          challB.setAttribute('aria-label', `Challenge ${p.displayName || p.username} to a match`);
          challB.onclick = () => {
            const targetHref = safeGameHref(p.game, 'rivals.html');
            const targetTitle = p.gameTitle || (p.game ? (p.status || '').replace(/^Playing\s+/i, '') : 'RIVALS 1v1');
            lobby?.sendChallenge(p.username, targetHref, targetTitle);
            showHubToast(`Challenged ${p.displayName || p.username}!`, `Joining ${targetTitle}…`, '⚔️');
            setTimeout(() => { location.href = targetHref; }, 650);
          };
          actions.appendChild(challB);

          if (p.game) {
            const safeJoin = safeGameHref(p.game, '');
            if (safeJoin) {
              const joinA = document.createElement('a');
              joinA.className = 'plaza-join-btn';
              joinA.href = safeJoin;
              joinA.textContent = '▶ Join';
              actions.appendChild(joinA);
            }
          }
          row.appendChild(actions);
        }
        onlineList.appendChild(row);
      });
    }

    // Dynamically update .playing-badge and avatar stacks on experience cards if online players are in that game
    document.querySelectorAll('#discover-grid .game-card').forEach((card) => {
      const link = card.querySelector('a[href]');
      const badge = card.querySelector('.playing-badge');
      if (!link || !badge) return;
      if (!badge.dataset.defaultBadge) badge.dataset.defaultBadge = badge.textContent;
      if (!link.dataset.defaultHref) link.dataset.defaultHref = link.getAttribute('href') || '';
      const href = link.dataset.defaultHref;
      const baseHref = href.split('?')[0];
      const isBuildCard = href.includes('mode=build');
      const inThisGame = entries.filter((p) => {
        if (!p.game) return false;
        if (isBuildCard) return p.game.includes('mode=build');
        if (baseHref === 'play.html') return p.game.startsWith('play.html') && !p.game.includes('mode=build');
        return p.game.startsWith(baseHref);
      });
      card.classList.toggle('has-live-players', inThisGame.length > 0);
      if (inThisGame.length > 0) {
        const stackHtml = `<span class="card-player-stack">${inThisGame.slice(0, 3).map((p) => {
          const initial = ((p.displayName || p.username || '?')[0] || '?').toUpperCase();
          return `<span class="card-player-dot" style="background:${safeColor(p.avatarColor)}">${escapeHtml(initial)}</span>`;
        }).join('')}</span>`;
        const label = inThisGame.length === 1
          ? `${inThisGame[0].displayName || inThisGame[0].username} playing`
          : `${inThisGame.length} playing now`;
        badge.innerHTML = `${stackHtml}<span>🟢 ${escapeHtml(label)}</span>`;
        // Point play link directly to the active player's room if they have a custom room param
        if (inThisGame[0].game) link.setAttribute('href', safeGameHref(inThisGame[0].game, href));
      } else {
        badge.textContent = badge.dataset.defaultBadge;
        link.setAttribute('href', href);
      }
    });
  }

  // Live Multiplayer Cursors on the Home Hub
  let hubCursorLayer = document.getElementById('hub-cursor-layer');
  if (!hubCursorLayer) {
    hubCursorLayer = document.createElement('div');
    hubCursorLayer.id = 'hub-cursor-layer';
    hubCursorLayer.className = 'hub-cursor-layer';
    document.body.appendChild(hubCursorLayer);
  }
  const hubRemoteCursors = new Map();
  let hubCursorsOn = localStorage.getItem('bv_cursors_off') !== '1';
  const toggleCursorsBtn = $('btn-toggle-cursors');
  if (toggleCursorsBtn) {
    const syncCurBtn = () => {
      toggleCursorsBtn.classList.toggle('active', hubCursorsOn);
      toggleCursorsBtn.textContent = hubCursorsOn ? '🖱️ Live Cursors: ON' : '🖱️ Live Cursors: OFF';
      hubCursorLayer.style.display = hubCursorsOn ? '' : 'none';
    };
    syncCurBtn();
    toggleCursorsBtn.onclick = () => {
      hubCursorsOn = !hubCursorsOn;
      localStorage.setItem('bv_cursors_off', hubCursorsOn ? '0' : '1');
      syncCurBtn();
    };
  }

  function handleHubRemoteCursor(payload) {
    if (!payload || !payload.clientId) return;
    if (String(payload.username || '').toLowerCase() === String(session.username || '').toLowerCase() && !payload.clientId) return;
    const id = payload.clientId;
    const color = safeColor(payload.avatarColor);
    const name = payload.displayName || payload.username || 'Player';
    const px = Math.max(4, Math.min(window.innerWidth - 24, Math.round((payload.nx ?? 0.5) * window.innerWidth)));
    const py = Math.max(4, Math.min(window.innerHeight - 24, Math.round((payload.ny ?? 0.5) * window.innerHeight)));

    let entry = hubRemoteCursors.get(id);
    if (!entry) {
      const el = document.createElement('div');
      el.className = 'hub-live-cursor';
      el.style.setProperty('--cur-col', color);
      el.innerHTML = `
        <svg class="hub-cursor-svg" viewBox="0 0 24 24" fill="none">
          <path d="M4 3L11.2 20.2L14.2 13.8L20.6 10.8L4 3Z" fill="${color}" stroke="#ffffff" stroke-width="2" stroke-linejoin="round"/>
        </svg>
        <div class="hub-cursor-pill"></div>
      `;
      hubCursorLayer.appendChild(el);
      entry = { el, pillEl: el.querySelector('.hub-cursor-pill'), lastTs: Date.now() };
      hubRemoteCursors.set(id, entry);
    }
    entry.lastTs = Date.now();
    entry.el.style.setProperty('--cur-col', color);
    entry.el.style.transform = `translate3d(${px}px, ${py}px, 0)`;
    if (entry.pillEl) {
      const hoverTxt = payload.hover ? ` • 👀 ${payload.hover}` : (payload.status ? ` • ${payload.status}` : '');
      entry.pillEl.textContent = `${name}${hoverTxt}`;
    }
    if (payload.click && hubCursorsOn) {
      const rip = document.createElement('div');
      rip.className = 'hub-cursor-ripple';
      rip.style.left = `${px}px`;
      rip.style.top = `${py}px`;
      rip.style.setProperty('--cur-col', color);
      hubCursorLayer.appendChild(rip);
      setTimeout(() => rip.remove(), 580);
    }
  }

  setInterval(() => {
    const now = Date.now();
    for (const [id, entry] of hubRemoteCursors) {
      if (now - entry.lastTs > 8000) {
        entry.el.remove();
        hubRemoteCursors.delete(id);
      }
    }
  }, 2500);

  const knownOnlineUsers = new Set();
  const lobby = joinLobbyChannel(
    { username: session.username, displayName: session.displayName, avatarColor: session.avatarColor, status: 'In Hub', game: null },
    {
      onPresenceSync(onlineMap) {
        const nextMap = onlineMap || {};
        for (const [uKey, meta] of Object.entries(nextMap)) {
          if (uKey === String(session.username || '').toLowerCase()) continue;
          const prev = livePresence[uKey];
          if (!knownOnlineUsers.has(uKey)) {
            knownOnlineUsers.add(uKey);
            pushPlazaFeed(`${meta.displayName || meta.username} is online (${meta.status || 'In Hub'})`, '🟢');
          } else if (prev && meta.game && prev.game !== meta.game) {
            pushPlazaFeed(`${meta.displayName || meta.username} jumped into ${meta.gameTitle || meta.status}!`, '🎮');
          }
        }
        livePresence = nextMap;
        renderFriends(getFriends(session.username));
        updateCardLiveCounts(livePresence);
      },
      onCursor(payload) {
        handleHubRemoteCursor(payload);
      },
      onLobbyChat(msg) {
        if (!msg) return;
        if (String(msg.username || msg.from || '').toLowerCase() === String(session.username || '').toLowerCase()) return;
        appendPlazaChatMsg(msg, false);
      },
      onBotNotice(notice) {
        appendPlazaChatMsg({
          username: GUARD_BOT.username,
          display_name: GUARD_BOT.displayName,
          avatar_color: GUARD_BOT.avatarColor,
          message: notice,
        }, false);
      },
      onActivity(act) {
        if (!act) return;
        const txt = act.text || act.summary;
        if (!txt) return;
        pushPlazaFeed(txt, act.icon || '🏆');
        showHubToast('Live World Feed', txt, act.icon || '🏆');
      },
      onDm(msg) {
        const fromKey = msg.from;
        friendChats[fromKey] = friendChats[fromKey] || [];
        friendChats[fromKey].push(`${msg.fromDisplay || msg.from}: ${msg.text}`);
        if (activeFriend && activeFriend.username.toLowerCase() === fromKey.toLowerCase()) renderFriendChat();
        else {
          const msgEl = $('friend-msg');
          msgEl.style.color = 'var(--primary)';
          msgEl.textContent = `💬 ${msg.fromDisplay || msg.from}: ${msg.text}`;
          showHubToast(`Message from ${msg.fromDisplay || msg.from}`, msg.text, '💬');
        }
      },
      onWave(msg) {
        const fromKey = msg.from;
        friendChats[fromKey] = friendChats[fromKey] || [];
        friendChats[fromKey].push(`${msg.fromDisplay || msg.from} waved at you! 👋`);
        if (activeFriend && activeFriend.username.toLowerCase() === fromKey.toLowerCase()) renderFriendChat();
        else {
          const msgEl = $('friend-msg');
          msgEl.style.color = 'var(--primary)';
          msgEl.textContent = `👋 ${msg.fromDisplay || msg.from} waved at you!`;
          showHubToast(`${msg.fromDisplay || msg.from} waved at you!`, 'Click Friends & Live Plaza to wave back or join them.', '👋');
        }
      },
      onChallenge(msg) {
        if (!msg) return;
        const sender = msg.fromDisplay || msg.from || 'A friend';
        const title = msg.gameTitle || 'DashBlox';
        const href = safeGameHref(msg.gameHref, 'play.html');
        document.querySelectorAll('.hub-challenge-banner').forEach((el) => el.remove());
        const banner = document.createElement('div');
        banner.className = 'hub-challenge-banner';
        banner.style.cssText = 'position:fixed;top:18px;left:50%;transform:translateX(-50%);z-index:10000;background:linear-gradient(135deg,rgba(15,23,42,0.97),rgba(30,27,75,0.97));border:2px solid #f59e0b;box-shadow:0 18px 48px rgba(0,0,0,0.75),0 0 28px rgba(245,158,11,0.45);border-radius:18px;padding:12px 18px;color:#fff;font-family:Fredoka,sans-serif;display:flex;align-items:center;gap:14px;max-width:min(520px,calc(100vw - 24px));';
        banner.innerHTML = `
          <span style="font-size:1.55rem;">⚔️</span>
          <div style="flex:1;min-width:0;">
            <div style="font-weight:800;font-size:0.95rem;color:#fde047;"></div>
            <div style="font-size:0.8rem;color:#e2e8f0;"></div>
          </div>
          <a style="background:linear-gradient(180deg,#22c55e,#16a34a);color:#fff;border:1px solid rgba(255,255,255,0.4);padding:7px 14px;border-radius:999px;font-weight:800;font-size:0.82rem;text-decoration:none;white-space:nowrap;" href="${href}">▶ Accept &amp; Join</a>
          <button type="button" aria-label="Dismiss challenge" style="background:rgba(255,255,255,0.1);color:#cbd5e1;border:1px solid rgba(255,255,255,0.2);border-radius:999px;padding:5px 10px;font-size:0.75rem;cursor:pointer;">✕</button>
        `;
        banner.querySelector('div > div:first-child').textContent = `${sender} challenged you!`;
        banner.querySelector('div > div:last-child').textContent = `Come play ${title} together right now!`;
        banner.querySelector('button').onclick = () => banner.remove();
        document.body.appendChild(banner);
        hubSfx.fanfare();
        setTimeout(() => banner.remove(), 12000);
      },
    }
  );
  updateCardLiveCounts(livePresence);

  // Broadcast local Hub cursor & hovered experience card (~14Hz)
  let lastHubCursorSent = 0;
  let lastHoveredGameTitle = '';
  window.addEventListener('pointermove', (e) => {
    const now = performance.now();
    if (now - lastHubCursorSent < 75) return;
    lastHubCursorSent = now;
    const nx = Number((e.clientX / Math.max(1, window.innerWidth)).toFixed(3));
    const ny = Number((e.clientY / Math.max(1, window.innerHeight)).toFixed(3));
    const card = e.target?.closest?.('.game-card');
    const hoverTitle = card ? (card.querySelector('h3')?.textContent || '').trim() : '';
    if (hoverTitle && hoverTitle !== lastHoveredGameTitle) {
      lastHoveredGameTitle = hoverTitle;
      lobby?.updateStatus?.({ status: `Checking out ${hoverTitle}` });
    } else if (!hoverTitle && lastHoveredGameTitle) {
      lastHoveredGameTitle = '';
      lobby?.updateStatus?.({ status: 'In Hub' });
    }
    lobby?.sendCursor?.({ nx, ny, hover: hoverTitle });
  }, { passive: true });

  window.addEventListener('pointerdown', (e) => {
    const nx = Number((e.clientX / Math.max(1, window.innerWidth)).toFixed(3));
    const ny = Number((e.clientY / Math.max(1, window.innerHeight)).toFixed(3));
    const card = e.target?.closest?.('.game-card');
    const hoverTitle = card ? (card.querySelector('h3')?.textContent || '').trim() : '';
    lobby?.sendCursor?.({ nx, ny, hover: hoverTitle, click: true });
    if (e.target?.closest?.('.btn, .tab, .game-card .btn, .modal-close')) {
      sfx.click();
      hapticPattern('tap');
    }
  }, { passive: true });

  // Tactile Magnetic 3D Card Tilt + Specular Glint + Subtle Hover Foley
  let activeTiltCard = null;
  window.addEventListener('pointermove', (e) => {
    const card = e.target?.closest?.('.game-card');
    if (activeTiltCard && activeTiltCard !== card) {
      activeTiltCard.style.removeProperty('--tilt-x');
      activeTiltCard.style.removeProperty('--tilt-y');
      activeTiltCard = null;
    }
    if (!card || e.pointerType === 'touch') return;
    const mult = getJuiceMultiplier();
    if (mult <= 0) return;
    if (activeTiltCard !== card) {
      activeTiltCard = card;
      sfx.hover();
    }
    const r = card.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    const maxTilt = 5.5 * Math.min(1.25, mult);
    const tiltY = ((px - 0.5) * 2 * maxTilt).toFixed(2);
    const tiltX = ((0.5 - py) * 2 * maxTilt).toFixed(2);
    card.style.setProperty('--tilt-x', `${tiltX}deg`);
    card.style.setProperty('--tilt-y', `${tiltY}deg`);
    card.style.setProperty('--glint-x', `${(px * 100).toFixed(1)}%`);
    card.style.setProperty('--glint-y', `${(py * 100).toFixed(1)}%`);
  }, { passive: true });

  let activeChatChannel = 'lobby';

  function readCachedChat(channel) {
    try {
      const raw = localStorage.getItem(`bv_chat_cache_${channel}`);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function saveCachedChat(channel, row) {
    if (!channel || !row || !row.message) return;
    try {
      const list = readCachedChat(channel);
      const stamp = row.created_at || new Date().toISOString();
        const entry = {
        username: row.username || 'Player',
        display_name: row.display_name || row.username || 'Player',
        avatar_color: row.avatar_color || '#38bdf8',
        role: row.role || 'player',
        message: row.message,
        videoUrl: row.videoUrl || null,
        created_at: stamp,
      };
      const dupe = list.some((m) => m.username === entry.username && m.message === entry.message && m.created_at === entry.created_at);
      if (!dupe) {
        list.push(entry);
        localStorage.setItem(`bv_chat_cache_${channel}`, JSON.stringify(list.slice(-40)));
      }
    } catch { /* ignore */ }
  }

  function renderTeamChatTabs() {
    const tabsEl = $('plaza-chat-tabs');
    if (!tabsEl) return;
    const myTeam = getUserTeam(session.username);
    const ownerMode = isOwner(session.username);
    const channels = [{ id: 'lobby', label: '💬 Global Plaza' }];
    if (ownerMode) {
      TEAM_ORDER.forEach((tid) => {
        channels.push({ id: `team_${tid}`, label: `${TEAMS[tid].icon} ${TEAMS[tid].short}` });
      });
    } else if (myTeam) {
      channels.push({ id: `team_${myTeam}`, label: `${TEAMS[myTeam].icon} ${TEAMS[myTeam].short} Chat` });
    } else {
      channels.push({ id: 'team_unassigned', label: '🛡️ Team Chat (Take Quiz)' });
    }
    if (!channels.some((c) => c.id === activeChatChannel)) activeChatChannel = 'lobby';
    tabsEl.innerHTML = '';
    channels.forEach((ch) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `pill-btn${activeChatChannel === ch.id ? ' active' : ''}`;
      b.textContent = ch.label;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(activeChatChannel === ch.id));
      b.onclick = () => {
        if (ch.id === 'team_unassigned') {
          openTeamQuizModal(false);
          return;
        }
        activeChatChannel = ch.id;
        renderTeamChatTabs();
        loadActiveChatHistory();
      };
      tabsEl.appendChild(b);
    });
  }

  function loadActiveChatHistory() {
    const targetChannel = activeChatChannel;
    const cached = readCachedChat(targetChannel);
    const renderRows = (rows) => {
      if (activeChatChannel !== targetChannel) return;
      const log = $('plaza-chat-log');
      if (!log) return;
      log.innerHTML = '';
      if (!rows.length) {
        const isTeam = targetChannel.startsWith('team_');
        const tid = targetChannel.replace('team_', '');
        appendPlazaChatMsg({
          username: 'DashBlox',
          display_name: isTeam ? `${TEAMS[tid]?.short || 'Team'} Chat` : 'DashBlox Plaza',
          avatar_color: isTeam ? (TEAMS[tid]?.color || '#38bdf8') : '#22c55e',
          message: isTeam ? `Welcome to ${TEAMS[tid]?.name || 'Team'} private chat! Coordinate for Friday Capture the Flag.` : 'Welcome to the Live Community Plaza! Say hi or join an active game room.',
        }, true);
        return;
      }
      rows.forEach((r) => appendPlazaChatMsg(r, true));
    };

    if (cached.length) renderRows(cached);

    fetchChatHistory(targetChannel, 25).then((remoteRows) => {
      const merged = [...cached];
      remoteRows.forEach((r) => {
        if (!merged.some((m) => m.username === r.username && m.message === r.message)) {
          merged.push(r);
        }
      });
      if (merged.length) {
        try { localStorage.setItem(`bv_chat_cache_${targetChannel}`, JSON.stringify(merged.slice(-40))); } catch {}
      }
      renderRows(merged);
    });
  }

  function submitPlazaChat(rawText) {
    const txt = String(rawText || '').trim().slice(0, 160);
    if (!txt) return;
    if (txt.toLowerCase() === '/rules') {
      appendPlazaChatMsg({
        username: GUARD_BOT.username,
        display_name: GUARD_BOT.displayName,
        avatar_color: GUARD_BOT.avatarColor,
        message: COMMUNITY_RULES.join(' | '),
      }, false);
      return;
    }
    if (activeChatChannel === 'lobby') {
      let cleanMsg = txt;
      if (lobby) {
        const res = lobby.sendLobbyChat(txt);
        if (!res || res.blocked) return;
        cleanMsg = res.message || txt;
      } else {
        const check = inspectMessage(txt, { username: session.username, role: getRole(session.username), room: 'lobby', maxLen: 160 });
        if (!check.allowed) {
          if (check.botNotice) {
            appendPlazaChatMsg({ username: GUARD_BOT.username, display_name: GUARD_BOT.displayName, avatar_color: GUARD_BOT.avatarColor, message: check.botNotice }, false);
          }
          return;
        }
        cleanMsg = check.cleanText;
      }
      const row = {
        username: session.username,
        display_name: session.displayName,
        avatar_color: session.avatarColor,
        message: cleanMsg,
        created_at: new Date().toISOString(),
      };
      saveCachedChat('lobby', row);
      appendPlazaChatMsg(row, false);
      return;
    }

    // Team Chat channel
    const check = inspectMessage(txt, { username: session.username, role: getRole(session.username), room: activeChatChannel, maxLen: 160 });
    if (!check.allowed) {
      if (check.botNotice) {
        appendPlazaChatMsg({ username: GUARD_BOT.username, display_name: GUARD_BOT.displayName, avatar_color: GUARD_BOT.avatarColor, message: check.botNotice }, false);
      }
      return;
    }
    const cleanMsg = check.cleanText;
    postChatMessage(activeChatChannel, {
      username: session.username,
      displayName: session.displayName,
      avatarColor: session.avatarColor,
      role: getRole(session.username),
    }, cleanMsg, 'chat');
    const row = {
      username: session.username,
      display_name: session.displayName,
      avatar_color: session.avatarColor,
      message: cleanMsg,
      created_at: new Date().toISOString(),
    };
    saveCachedChat(activeChatChannel, row);
    appendPlazaChatMsg(row, false);
  }

  renderTeamChatTabs();

  // 4-Team Crest Widget, 5-Question Personality Quiz & Friday 6–10 PM +100 DB Event
  function renderTeamCrest() {
    const tid = getUserTeam(session.username);
    const pill = $('team-crest-pill');
    const badge = $('team-crest-badge');
    const name = $('team-crest-name');
    const motto = $('team-crest-motto');
    const quizBtn = $('btn-team-quiz-open');
    const friPill = $('team-friday-pill');
    if (tid && TEAMS[tid]) {
      const t = TEAMS[tid];
      if (pill) { pill.textContent = t.short; pill.style.color = t.color; pill.style.borderColor = t.border; }
      if (badge) { badge.textContent = t.icon; badge.style.background = t.bg; badge.style.borderColor = t.border; }
      if (name) { name.textContent = t.name; name.style.color = t.color; }
      if (motto) motto.textContent = t.motto;
      if (quizBtn) {
        const switched = hasUsedTeamSwitch(session.username);
        if (tid === 'golden_owners') {
          quizBtn.textContent = 'Code-Only Team';
          quizBtn.disabled = true;
        } else if (isOwner(session.username)) {
          quizBtn.textContent = 'Retake Quiz';
          quizBtn.disabled = false;
        } else if (switched) {
          quizBtn.textContent = 'Team Locked';
          quizBtn.disabled = true;
        } else {
          quizBtn.textContent = `Switch (${TEAM_SWITCH_COST} DB)`;
          quizBtn.disabled = false;
        }
      }
    }
    const ev = getFridayEventState();
    if (friPill) {
      friPill.classList.toggle('is-live', ev.active);
      friPill.textContent = ev.active
        ? `🚩 Friday CTF ${ev.label} • +100 DB!`
        : `🔒 CTF Opens Fri 6–10 PM • ${ev.label}`;
    }
    const ctfBtn = $('btn-team-ctf');
    if (ctfBtn) {
      if (tid === 'golden_owners') {
        ctfBtn.textContent = ev.active ? '👁️ Watch CTF (LIVE!)' : '👁️ Watch CTF (Fri 6–10 PM)';
      } else {
        ctfBtn.textContent = ev.active ? '🚩 Play CTF (LIVE!)' : '🔒 CTF (Fri 6–10 PM)';
      }
    }
  }

  function openTeamQuizModal(isPaidSwitch = false) {
    const modal = $('team-quiz-modal');
    const body = $('team-quiz-body');
    if (!modal || !body) return;
    let step = 0;
    const answers = [];

    const renderStep = () => {
      if (step >= PERSONALITY_QUIZ.length) {
        const winningTeam = scoreQuizAnswers(answers);
        const t = TEAMS[winningTeam];
        if (isPaidSwitch && !isOwner(session.username)) {
          if (getCoins(session.username) < TEAM_SWITCH_COST) {
            body.innerHTML = `<p style="color:#fda4af;">You need ${TEAM_SWITCH_COST} DashBitz to switch teams!</p><button type="button" class="btn btn-ghost" id="qz-done-btn">Close</button>`;
            $('qz-done-btn').onclick = () => { modal.hidden = true; if (typeof releaseModalFocusTrap === 'function') releaseModalFocusTrap(modal); };
            return;
          }
          addCoins(session.username, -TEAM_SWITCH_COST);
          markTeamSwitchUsed(session.username);
          renderCoins();
        }
        setUserTeam(session.username, winningTeam);
        updateProfile(session.username, { team: winningTeam });
        renderTeamCrest();
        renderTeamChatTabs();
        hubSfx.fanfare();
        body.innerHTML = `
          <div style="text-align:center;padding:12px 0;">
            <div style="font-size:3rem;margin-bottom:6px;">${t.icon}</div>
            <h3 style="color:${t.color};font-size:1.35rem;margin-bottom:4px;">Welcome to ${t.name}!</h3>
            <p style="color:var(--text-secondary);font-size:.9rem;margin-bottom:14px;">${t.motto}</p>
            <button type="button" class="btn btn-play" id="qz-done-btn">Let's Go!</button>
          </div>
        `;
        $('qz-done-btn').onclick = () => { modal.hidden = true; if (typeof releaseModalFocusTrap === 'function') releaseModalFocusTrap(modal); };
        return;
      }
      const item = PERSONALITY_QUIZ[step];
      body.innerHTML = `
        <div style="font-size:.78rem;color:var(--muted);font-weight:700;">Question ${step + 1} of ${PERSONALITY_QUIZ.length}</div>
        <strong style="display:block;font-size:1.02rem;margin-top:4px;">${escapeHtml(item.q)}</strong>
        <div class="quiz-options"></div>
      `;
      const optsWrap = body.querySelector('.quiz-options');
      item.options.forEach((opt) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-ghost quiz-opt-btn';
        b.textContent = opt.text;
        b.onclick = () => {
          hubSfx.click();
          answers.push(opt.team);
          step += 1;
          renderStep();
        };
        optsWrap.appendChild(b);
      });
    };

    modal.hidden = false;
    renderStep();
    if (typeof trapFocusInModal === 'function') {
      trapFocusInModal(modal, () => { modal.hidden = true; if (typeof releaseModalFocusTrap === 'function') releaseModalFocusTrap(modal); });
    }
  }

  $('team-quiz-close')?.addEventListener('click', () => {
    const modal = $('team-quiz-modal');
    if (modal) { modal.hidden = true; if (typeof releaseModalFocusTrap === 'function') releaseModalFocusTrap(modal); }
  });
  $('btn-team-quiz-open')?.addEventListener('click', () => {
    const hasTeam = !!getUserTeam(session.username);
    openTeamQuizModal(hasTeam);
  });
  $('btn-open-team-chat')?.addEventListener('click', () => {
    const myTeam = getUserTeam(session.username);
    if (!myTeam && !isOwner(session.username)) {
      openTeamQuizModal(false);
      return;
    }
    activeChatChannel = `team_${myTeam || 'red'}`;
    renderTeamChatTabs();
    loadActiveChatHistory();
    document.getElementById('plaza-chat-tabs')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => $('plaza-chat-input')?.focus(), 350);
  });

  renderTeamCrest();
  const fridayBonus = claimFridayOnlineBonus(session.username);
  if (fridayBonus.claimed) {
    renderCoins();
    showHubToast('Friday Night Event!', '+100 DashBitz for being online Fri 6–10 PM!', '🚩');
  }
  if (!getUserTeam(session.username) && !session.guest) {
    setTimeout(() => openTeamQuizModal(false), 700);
  }
  setInterval(renderTeamCrest, 30000);

  if ($('plaza-chat-form')) {
    $('plaza-chat-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('plaza-chat-input');
      if (!input) return;
      const val = input.value;
      input.value = '';
      submitPlazaChat(val);
    });
  }
  if ($('btn-plaza-video') && $('plaza-video-input')) {
    $('btn-plaza-video').onclick = () => $('plaza-video-input').click();
    $('plaza-video-input').onchange = (e) => {
      const file = e.target?.files?.[0];
      e.target.value = '';
      if (!file || !file.type.startsWith('video/')) {
        showHubToast('Video Upload', 'Please select a valid video file.', '⚠️');
        return;
      }
      if (file.size > 15 * 1024 * 1024) {
        showHubToast('Video Too Large', 'Max video size is 15 MB.', '⚠️');
        return;
      }
      const postVideo = (videoUrl) => {
        const msgObj = {
          username: session.username,
          display_name: session.displayName,
          avatar_color: session.avatarColor,
          message: `🎬 Shared video: ${file.name}`,
          videoUrl,
          created_at: new Date().toISOString(),
        };
        if (file.size <= 2 * 1024 * 1024) saveCachedChat(activeChatChannel, msgObj);
        appendPlazaChatMsg(msgObj, false);
        showHubToast('Video Sent', `${file.name} posted to chat!`, '🎬');
      };
      if (file.size <= 2 * 1024 * 1024) {
        const reader = new FileReader();
        reader.onload = () => postVideo(String(reader.result || ''));
        reader.readAsDataURL(file);
      } else {
        postVideo(URL.createObjectURL(file));
      }
    };
  }

  document.querySelectorAll('[data-plaza-msg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      submitPlazaChat(btn.dataset.plazaMsg);
    });
  });

  $('fm-close').onclick = () => { $('friend-modal').hidden = true; };
  $('fm-form').onsubmit = (e) => {
    e.preventDefault();
    if (!activeFriend) return;
    const txt = $('fm-input').value.trim();
    if (!txt) return;
    $('fm-input').value = '';
    friendChats[activeFriend.username] = friendChats[activeFriend.username] || [];
    if (lobby) {
      const res = lobby.sendDm(activeFriend.username, txt);
      if (!res?.ok) {
        if (res?.botNotice) friendChats[activeFriend.username].push(res.botNotice);
        renderFriendChat();
        return;
      }
      friendChats[activeFriend.username].push(`${session.displayName}: ${res.payload?.text || txt}`);
    } else {
      const check = inspectMessage(txt, { username: session.username, role: getRole(session.username), room: 'dm', maxLen: 240 });
      if (!check.allowed) {
        if (check.botNotice) friendChats[activeFriend.username].push(check.botNotice);
        renderFriendChat();
        return;
      }
      friendChats[activeFriend.username].push(`${session.displayName}: ${check.cleanText}`);
    }
    renderFriendChat();
  };
  $('fm-wave').onclick = () => {
    if (!activeFriend) return;
    friendChats[activeFriend.username] = friendChats[activeFriend.username] || [];
    friendChats[activeFriend.username].push(`${session.displayName} waved! 👋`);
    lobby?.sendWave(activeFriend.username);
    renderFriendChat();
  };
  $('fm-join').onclick = () => {
    if (activeFriend?.game) location.href = safeGameHref(activeFriend.game, 'play.html');
  };

  function renderFriends(list) {
    const strip = $('friends-strip');
    strip.innerHTML = '';
    const merged = list.map(f => {
      const live = livePresence[String(f.username || '').toLowerCase()];
      if (live) {
        return { ...f, displayName: live.displayName || f.displayName, online: true, status: live.status || 'Online', game: live.game || null };
      }
      return { ...f, online: false, status: 'Offline', game: null };
    });
    const onlineCount = merged.filter(f => f.online).length;
    $('friends-online-count').textContent = `${onlineCount} friends online`;
    if (!merged.length) {
      strip.innerHTML = '<div style="color:var(--muted); font-size:.9rem; padding:10px 2px;">No friends yet — enter a username above to add one, or chat in the Live Plaza below!</div>';
      return;
    }
    merged.forEach(f => {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'friend-tile';
      const dotClass = f.game ? 'game' : (f.online ? 'on' : '');
      const pic = document.createElement('div');
      pic.className = 'f-pic';
      pic.style.background = f.color || '#00a2ff';
      pic.textContent = (f.displayName || f.username || '?')[0].toUpperCase();
      const dot = document.createElement('span');
      dot.className = `f-dot ${dotClass}`;
      pic.appendChild(dot);
      const nameEl = document.createElement('span');
      nameEl.className = 'f-name';
      nameEl.textContent = f.displayName || f.username;
      const statEl = document.createElement('span');
      statEl.className = 'f-stat';
      statEl.textContent = f.status;
      tile.append(pic, nameEl, statEl);
      const rmX = document.createElement('span');
      rmX.className = 'friend-remove-x';
      rmX.title = `Remove ${f.displayName || f.username}`;
      rmX.textContent = '✕';
      rmX.setAttribute('role', 'button');
      rmX.setAttribute('aria-label', `Remove ${f.displayName || f.username}`);
      rmX.style.cssText = 'margin-left:6px;padding:2px 6px;border-radius:999px;font-size:.72rem;background:rgba(239,68,68,.18);color:#fca5a5;cursor:pointer;';
      rmX.onclick = (e) => {
        e.stopPropagation();
        const updated = removeFriend(session.username, f.username);
        renderFriends(updated);
        updateCardLiveCounts(livePresence);
      };
      tile.appendChild(rmX);
      tile.onclick = () => openFriendModal(f);
      strip.appendChild(tile);
    });
  }
  renderFriends(getFriends(session.username));

  $('add-friend-form').onsubmit = async (e) => {
    e.preventDefault();
    const msgEl = $('friend-msg');
    const inputEl = $('add-friend-input');
    const raw = (inputEl?.value || '').trim();
    msgEl.textContent = '';
    if (!raw) return;
    try {
      const key = raw.toLowerCase();
      let verified = getAllUsers().find((u) => String(u.username || '').toLowerCase() === key) || null;
      if (!verified && typeof livePresence !== 'undefined' && livePresence) {
        const list = livePresence instanceof Map ? Array.from(livePresence.values()) : Object.values(livePresence);
        for (const p of list) {
          if (String(p?.username || '').toLowerCase() === key) {
            verified = { username: p.username, displayName: p.displayName || p.username, avatarColor: p.avatarColor };
            break;
          }
        }
      }
      if (!verified) {
        msgEl.style.color = 'var(--muted)';
        msgEl.textContent = 'Checking player…';
        verified = await findCloudProfileByUsername(raw);
      }
      const updated = addFriend(session.username, raw, verified);
      inputEl.value = '';
      renderFriends(updated);
      msgEl.style.color = 'var(--success)';
      msgEl.textContent = 'Friend added!';
      setTimeout(() => { msgEl.textContent = ''; }, 1800);
    } catch (err) {
      msgEl.style.color = 'var(--danger)';
      msgEl.textContent = err.message;
    }
  };

  // Daily Items (3 deterministic rotating deals at 20% off, excluding 0-DB invite rewards)
  function getDailyItems() {
    const pool = MARKET_ITEMS.filter(i => !i.referralOnly && i.price > 0);
    if (!pool.length) return [];
    const seed = todayKey().split('-').reduce((a, b) => a * 31 + Number(b), 7);
    const picked = [];
    for (let i = 0; i < Math.min(3, pool.length); i++) {
      const idx = (seed + i * 5) % pool.length;
      const base = pool[idx];
      picked.push({ ...base, price: Math.max(10, Math.round(base.price * 0.8)), origPrice: base.price });
    }
    return picked;
  }

  function renderDailyShop() {
    const grid = $('daily-grid');
    grid.innerHTML = '';
    const owned = getOwnedItems(session.username);
    const equipped = getEquipped(session.username);
    getDailyItems().forEach(item => {
      const isOwned = owned.includes(item.id);
      const isEq = equipped[item.slot] === item.id;
      const card = document.createElement('article');
      card.className = `m-card glass r-${item.rarity}`;
      card.innerHTML = `
        <div class="m-icon-box">
          <span class="rarity ${item.rarity}">20% OFF</span>
          <span>${item.icon}</span>
        </div>
        <div>
          <div class="m-name">${item.name}</div>
          <div class="m-creator">by ${item.creator}</div>
        </div>
        <div class="m-foot">
          <span class="m-price">${isOwned ? 'Owned' : `<s>${item.origPrice}</s> ${item.price} DB`}</span>
          <button class="btn ${isEq ? 'btn-play' : (isOwned ? 'btn-ghost' : 'btn-daily')}" type="button">
            ${isEq ? '✓ Equipped' : (isOwned ? 'Equip' : 'Buy Deal')}
          </button>
        </div>
      `;
      card.querySelector('button').onclick = () => {
        if (!isOwned) {
          const res = buyItem(session.username, item.id, item.price);
          if (!res.ok) { openItemModal(item); $('im-msg').textContent = res.error; return; }
          toggleEquip(session.username, item.slot, item.id);
          hubSfx.buy();
          if (['legendary', 'epic'].includes(item.rarity)) {
            lobby?.sendActivity?.(`${session.displayName} unlocked ${item.icon} ${item.name} (${item.rarity.toUpperCase()})!`, null, item.icon);
          }
        } else {
          toggleEquip(session.username, item.slot, item.id);
          hubSfx.equip();
        }
        render();
        renderDailyShop();
        renderMarket();
      };
      grid.appendChild(card);
    });
  }
  renderDailyShop();

  // Power Upgrades
  function renderUpgrades() {
    const grid = $('upgrades-grid');
    grid.innerHTML = '';
    const ups = getUpgrades(session.username);
    UPGRADES.forEach(u => {
      const lvl = ups[u.id] || 0;
      const maxed = lvl >= u.max;
      const price = upgradePrice(u, lvl);
      const pips = Array.from({ length: u.max }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('');
      const card = document.createElement('article');
      card.className = 'up-card';
      card.innerHTML = `
        <div class="up-head">
          <span class="up-icon">${u.icon}</span>
          <strong>${u.name}</strong>
          <span class="up-lvl">Lv ${lvl}/${u.max}</span>
        </div>
        <p class="up-desc">${u.desc}</p>
        <div class="up-pips">${pips}</div>
        <button class="btn ${maxed ? 'btn-ghost' : ''}" type="button" ${maxed ? 'disabled' : ''}>
          ${maxed ? '✓ Maxed Out' : `Upgrade — ${price.toLocaleString()} DashBitz`}
        </button>
      `;
      card.querySelector('button').onclick = () => {
        const res = buyUpgrade(session.username, u.id);
        if (!res.ok) { showHubToast('Upgrade Unavailable', res.error || 'Not enough DashBitz', '⚡'); return; }
        hubSfx.buy();
        renderCoins();
        renderUpgrades();
      };
      grid.appendChild(card);
    });
  }
  renderUpgrades();

  // Marketplace
  let marketFilter = 'all';
  let marketSearch = '';
  let marketSort = 'featured';
  let onlyOwned = false;
  let modalItem = null;

  function openItemModal(item) {
    modalItem = item;
    const owned = getOwnedItems(session.username).includes(item.id);
    const eq = getEquipped(session.username)[item.slot] === item.id;
    $('im-rarity').className = `rarity ${item.rarity}`;
    $('im-rarity').textContent = item.rarity;
    $('im-icon').textContent = item.icon;
    $('im-name').textContent = item.name;
    $('im-creator').textContent = `by ${item.creator}`;
    $('im-desc').textContent = item.desc;
    $('im-stats').textContent = `❤️ ${item.likes} likes  •  Slot: ${item.slot}  •  ${owned ? 'Owned' : (item.referralOnly ? `Invite ${item.milestoneReq} Friends` : `${item.price} DashBitz`)}`;
    $('im-msg').textContent = '';
    const buyBtn = $('im-buy');
    const isOwnerLocked = !owned && !!item.ownerOnly && item.ownerOnly !== String(session.username || '').toLowerCase();
    buyBtn.disabled = isOwnerLocked;
    if (isOwnerLocked) {
      buyBtn.className = 'btn btn-ghost';
      buyBtn.textContent = '🔒 Exclusive to Blitz';
    } else if (!owned && item.referralOnly) {
      buyBtn.className = 'btn btn-invite';
      buyBtn.textContent = `🎁 Invite ${item.milestoneReq} Friends to Unlock`;
    } else {
      buyBtn.className = 'btn ' + (eq ? 'btn-play' : (owned ? 'btn-ghost' : 'btn-daily'));
      buyBtn.textContent = eq ? '✓ Unequip' : (owned ? 'Equip Item' : `Buy for ${item.price} DashBitz`);
    }
    $('item-modal').hidden = false;
  }

  $('im-close').onclick = () => { $('item-modal').hidden = true; render(); };
  $('mf-inspect').onclick = () => openItemModal(MARKET_ITEMS.find(i => i.id === 'crown') || MARKET_ITEMS[0]);
  $('im-try').onclick = () => {
    if (!modalItem) return;
    const previewEq = { ...getEquipped(session.username), [modalItem.slot]: modalItem.id };
    applyPreview(getSession(), previewEq);
    $('item-modal').hidden = true;
    location.hash = '#avatar';
  };
  $('im-buy').onclick = () => {
    if (!modalItem) return;
    const owned = getOwnedItems(session.username).includes(modalItem.id);
    if (!owned) {
      if (modalItem.referralOnly) {
        $('item-modal').hidden = true;
        window.openDashBloxInviteModal?.();
        return;
      }
      const res = buyItem(session.username, modalItem.id, modalItem.price);
      if (!res.ok) { $('im-msg').textContent = res.error; return; }
      toggleEquip(session.username, modalItem.slot, modalItem.id);
      hubSfx.buy();
      if (['legendary', 'epic'].includes(modalItem.rarity)) {
        lobby?.sendActivity?.(`${session.displayName} unlocked ${modalItem.icon} ${modalItem.name} (${modalItem.rarity.toUpperCase()})!`, null, modalItem.icon);
      }
    } else {
      toggleEquip(session.username, modalItem.slot, modalItem.id);
      hubSfx.equip();
    }
    render();
    renderMarket();
    openItemModal(modalItem);
  };

  function renderMarket() {
    const grid = $('market-grid');
    grid.innerHTML = '';
    const owned = getOwnedItems(session.username);
    const equipped = getEquipped(session.username);

    let items = MARKET_ITEMS.filter(i => {
      if (marketFilter !== 'all' && i.slot !== marketFilter) return false;
      if (onlyOwned && !owned.includes(i.id)) return false;
      if (marketSearch && !i.name.toLowerCase().includes(marketSearch) && !i.creator.toLowerCase().includes(marketSearch)) return false;
      return true;
    });

    if (marketSort === 'low') items = [...items].sort((a, b) => a.price - b.price);
    else if (marketSort === 'high') items = [...items].sort((a, b) => b.price - a.price);
    else if (marketSort === 'owned') items = [...items].sort((a, b) => Number(owned.includes(b.id)) - Number(owned.includes(a.id)));

    if (!items.length) {
      grid.innerHTML = '<div class="market-empty glass">No items match your filter.</div>';
      return;
    }

    items.forEach(item => {
      const isOwned = owned.includes(item.id);
      const isEq = equipped[item.slot] === item.id;
      const isOwnerLocked = !isOwned && !!item.ownerOnly && item.ownerOnly !== String(session.username || '').toLowerCase();
      const card = document.createElement('article');
      card.className = `m-card glass r-${item.rarity}`;
      card.innerHTML = `
        <div class="m-icon-box">
          <span class="rarity ${item.rarity}">${item.rarity}</span>
          <span>${item.icon}</span>
          <span class="m-likes">❤️ ${item.likes}</span>
        </div>
        <div>
          <div class="m-name">${item.name}</div>
          <div class="m-creator">by ${item.creator}</div>
        </div>
        <div class="m-foot">
          <span class="m-price">${isOwned ? 'Owned' : (isOwnerLocked ? '🔒 Blitz Exclusive' : (item.referralOnly ? `🎁 ${item.milestoneReq} Invites` : `${item.price} DB`))}</span>
          <button class="btn ${isEq ? 'btn-play' : (isOwned ? 'btn-ghost' : (item.referralOnly ? 'btn-invite' : ''))}" type="button" ${isOwnerLocked ? 'disabled' : ''}>
            ${isEq ? '✓ Equipped' : (isOwned ? 'Equip' : (isOwnerLocked ? '🔒 Locked' : (item.referralOnly ? 'Invite' : 'Buy')))}
          </button>
        </div>
      `;
      card.onclick = (e) => {
        if (e.target.closest('button')) return;
        openItemModal(item);
      };
      card.querySelector('button').onclick = () => {
        if (isOwnerLocked) return;
        if (!isOwned) {
          if (item.referralOnly) {
            window.openDashBloxInviteModal?.();
            return;
          }
          const res = buyItem(session.username, item.id, item.price);
          if (!res.ok) { openItemModal(item); $('im-msg').textContent = res.error; return; }
          toggleEquip(session.username, item.slot, item.id);
          hubSfx.buy();
          if (['mythic', 'legendary', 'epic'].includes(item.rarity)) {
            lobby?.sendActivity?.(`${session.displayName} unlocked ${item.icon} ${item.name} (${item.rarity.toUpperCase()})!`, null, item.icon);
          }
        } else {
          toggleEquip(session.username, item.slot, item.id);
          hubSfx.equip();
        }
        render();
        renderMarket();
        renderLocker();
      };
      grid.appendChild(card);
    });
    renderLocker();
  }

  let lockerSlot = 'all';
  function renderLocker() {
    const grid = $('locker-grid');
    const countEl = $('locker-count');
    if (!grid) return;
    const owned = getOwnedItems(session.username);
    const equipped = getEquipped(session.username);
    const allOwnedItems = MARKET_ITEMS.filter((i) => owned.includes(i.id));
    if (countEl) countEl.textContent = `${allOwnedItems.length} owned`;

    const items = allOwnedItems.filter((i) => lockerSlot === 'all' || i.slot === lockerSlot);
    grid.innerHTML = '';
    if (!items.length) {
      grid.innerHTML = '<div class="market-empty glass">No owned items in this category yet — check out the Shop above!</div>';
      return;
    }
    items.forEach((item) => {
      const isEq = equipped[item.slot] === item.id;
      const card = document.createElement('article');
      card.className = `m-card glass r-${item.rarity}`;
      card.innerHTML = `
        <div class="m-icon-box">
          <span class="rarity ${item.rarity}">${item.rarity}</span>
          <span>${item.icon}</span>
          <span class="m-likes">${item.slot.toUpperCase()}</span>
        </div>
        <div>
          <div class="m-name">${item.name}</div>
          <div class="m-creator">by ${item.creator}</div>
        </div>
        <div class="m-foot">
          <span class="m-price">${isEq ? 'Equipped' : 'In Locker'}</span>
          <button class="btn ${isEq ? 'btn-play' : 'btn-ghost'}" type="button">${isEq ? '✓ Unequip' : 'Equip'}</button>
        </div>
      `;
      card.querySelector('button').onclick = () => {
        toggleEquip(session.username, item.slot, item.id);
        hubSfx.equip();
        render();
        renderMarket();
        renderLocker();
      };
      grid.appendChild(card);
    });
  }

  document.querySelectorAll('#locker-filters [data-lslot]').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('#locker-filters [data-lslot]').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      lockerSlot = b.dataset.lslot || 'all';
      renderLocker();
    });
  });

  renderMarket();

  $('market-search').addEventListener('input', (e) => { marketSearch = e.target.value.trim().toLowerCase(); renderMarket(); });
  $('market-sort').addEventListener('change', (e) => { marketSort = e.target.value; renderMarket(); });
  $('market-inv-btn').onclick = () => {
    onlyOwned = !onlyOwned;
    $('market-inv-btn').classList.toggle('active', onlyOwned);
    renderMarket();
  };

  $('market-tabs').querySelectorAll('button').forEach(btn => {
    btn.onclick = () => {
      $('market-tabs').querySelectorAll('button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      marketFilter = btn.dataset.cat;
      renderMarket();
    };
  });

  // Avatar Editor + 3D Preview + Outfit Presets
  const btn3dView = $('btn-view-3d');
  if (btn3dView) btn3dView.onclick = () => setPreviewMode('3d');
  setPreviewMode('3d');

  $('display-name').value = session.displayName;
  let chosenShirt = AVATAR_COLORS.includes(session.avatarColor) ? session.avatarColor : AVATAR_COLORS[0];
  let chosenSkin = SKIN_TONES.includes(session.skinTone) ? session.skinTone : SKIN_TONES[0];
  let chosenPants = PANTS_COLORS.includes(session.pantsColor) ? session.pantsColor : PANTS_COLORS[0];
  let chosenHair = HAIR_STYLES.includes(session.hairStyle) ? session.hairStyle : HAIR_STYLES[1];
  let chosenHairColor = HAIR_COLORS.includes(session.hairColor) ? session.hairColor : HAIR_COLORS[0];
  let chosenFace = FACE_STYLES.includes(session.faceStyle) ? session.faceStyle : FACE_STYLES[0];
  let chosenEye = EYE_COLORS.includes(session.eyeColor) ? session.eyeColor : EYE_COLORS[0];
  let chosenShoe = SHOE_COLORS.includes(session.shoeColor) ? session.shoeColor : SHOE_COLORS[0];
  let savedTimer;

  const draftAvatar = () => ({
    ...getSession(),
    avatarColor: chosenShirt,
    skinTone: chosenSkin,
    pantsColor: chosenPants,
    hairStyle: chosenHair,
    hairColor: chosenHairColor,
    faceStyle: chosenFace,
    eyeColor: chosenEye,
    shoeColor: chosenShoe,
  });

  function makeSwatchRow(containerId, list, getCurrent, onPick) {
    const el = $(containerId);
    el.innerHTML = '';
    const current = getCurrent();
    list.forEach(c => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch' + (c === current ? ' active' : '');
      b.style.background = c;
      b.setAttribute('aria-label', 'Color ' + c);
      b.onclick = () => {
        el.querySelectorAll('.swatch').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        onPick(c);
        applyPreview(draftAvatar());
      };
      el.appendChild(b);
    });
  }

  function makePillRow(containerId, list, getCurrent, onPick) {
    const el = $(containerId);
    el.innerHTML = '';
    const current = getCurrent();
    list.forEach(val => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pill-btn' + (val === current ? ' active' : '');
      b.textContent = val;
      b.onclick = () => {
        el.querySelectorAll('.pill-btn').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        onPick(val);
        applyPreview(draftAvatar());
      };
      el.appendChild(b);
    });
  }

  function renderAvatarControls() {
    makeSwatchRow('swatches', AVATAR_COLORS, () => chosenShirt, c => { chosenShirt = c; });
    makeSwatchRow('skin-swatches', SKIN_TONES, () => chosenSkin, c => { chosenSkin = c; });
    makeSwatchRow('pants-swatches', PANTS_COLORS, () => chosenPants, c => { chosenPants = c; });
    makeSwatchRow('hair-swatches', HAIR_COLORS, () => chosenHairColor, c => { chosenHairColor = c; });
    makeSwatchRow('eye-swatches', EYE_COLORS, () => chosenEye, c => { chosenEye = c; });
    makeSwatchRow('shoe-swatches', SHOE_COLORS, () => chosenShoe, c => { chosenShoe = c; });
    makePillRow('hair-pills', HAIR_STYLES, () => chosenHair, h => { chosenHair = h; });
    makePillRow('face-pills', FACE_STYLES, () => chosenFace, f => { chosenFace = f; });
  }
  renderAvatarControls();

  function renderOutfitPresets() {
    const wrap = $('outfit-presets');
    wrap.innerHTML = '';
    const presets = getOutfits(session.username);
    presets.forEach((p, idx) => {
      const card = document.createElement('div');
      card.className = 'preset-slot';

      const head = document.createElement('div');
      head.className = 'preset-head';
      const title = document.createElement('span');
      title.textContent = p ? (p.name || `Outfit ${idx + 1}`) : `Slot ${idx + 1} (Empty)`;
      head.appendChild(title);

      if (p) {
        const dots = document.createElement('div');
        dots.className = 'preset-dots';
        [p.avatarColor, p.pantsColor, p.hairColor || HAIR_COLORS[0]].forEach(col => {
          const d = document.createElement('span');
          d.className = 'preset-dot';
          d.style.background = col;
          dots.appendChild(d);
        });
        head.appendChild(dots);
      }

      const btns = document.createElement('div');
      btns.className = 'preset-btns';

      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'btn btn-ghost';
      saveBtn.textContent = p ? 'Overwrite' : 'Save';
      saveBtn.onclick = () => {
        saveOutfit(session.username, idx, {
          name: `Outfit ${idx + 1}`,
          avatarColor: chosenShirt,
          skinTone: chosenSkin,
          pantsColor: chosenPants,
          hairStyle: chosenHair,
          hairColor: chosenHairColor,
          faceStyle: chosenFace,
          eyeColor: chosenEye,
          shoeColor: chosenShoe,
          equipped: getEquipped(session.username),
        });
        renderOutfitPresets();
        $('saved-msg').style.color = 'var(--success)';
        $('saved-msg').textContent = `Saved to Slot ${idx + 1}!`;
        clearTimeout(savedTimer);
        savedTimer = setTimeout(() => ($('saved-msg').textContent = ''), 1800);
      };
      btns.appendChild(saveBtn);

      if (p) {
        const loadBtn = document.createElement('button');
        loadBtn.type = 'button';
        loadBtn.className = 'btn btn-play';
        loadBtn.textContent = 'Load';
        loadBtn.onclick = () => {
          chosenShirt = AVATAR_COLORS.includes(p.avatarColor) ? p.avatarColor : chosenShirt;
          chosenSkin = SKIN_TONES.includes(p.skinTone) ? p.skinTone : chosenSkin;
          chosenPants = PANTS_COLORS.includes(p.pantsColor) ? p.pantsColor : chosenPants;
          chosenHair = HAIR_STYLES.includes(p.hairStyle) ? p.hairStyle : chosenHair;
          chosenHairColor = HAIR_COLORS.includes(p.hairColor) ? p.hairColor : chosenHairColor;
          chosenFace = FACE_STYLES.includes(p.faceStyle) ? p.faceStyle : chosenFace;
          chosenEye = EYE_COLORS.includes(p.eyeColor) ? p.eyeColor : chosenEye;
          chosenShoe = SHOE_COLORS.includes(p.shoeColor) ? p.shoeColor : chosenShoe;
          updateProfile({
            avatarColor: chosenShirt,
            skinTone: chosenSkin,
            pantsColor: chosenPants,
            hairStyle: chosenHair,
            hairColor: chosenHairColor,
            faceStyle: chosenFace,
            eyeColor: chosenEye,
            shoeColor: chosenShoe,
          });
          if (p.equipped && typeof p.equipped === 'object') {
            const owned = getOwnedItems(session.username);
            const filtered = {};
            Object.entries(p.equipped).forEach(([slot, itemId]) => {
              if (owned.includes(itemId)) filtered[slot] = itemId;
            });
            localStorage.setItem('bv_equipped_' + session.username, JSON.stringify(filtered));
          }
          renderAvatarControls();
          render();
          renderMarket();
          renderDailyShop();
          $('saved-msg').style.color = 'var(--success)';
          $('saved-msg').textContent = `Loaded Outfit ${idx + 1}!`;
          clearTimeout(savedTimer);
          savedTimer = setTimeout(() => ($('saved-msg').textContent = ''), 1800);
        };

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-ghost';
        delBtn.textContent = '✕';
        delBtn.title = 'Delete preset';
        delBtn.setAttribute('aria-label', `Delete Outfit ${idx + 1}`);
        delBtn.onclick = () => {
          deleteOutfit(session.username, idx);
          renderOutfitPresets();
        };
        btns.append(loadBtn, delBtn);
      }

      card.append(head, btns);
      wrap.appendChild(card);
    });
  }
  renderOutfitPresets();

  $('btn-save-avatar').onclick = () => {
    clearTimeout(savedTimer);
    const name = $('display-name').value.trim();
    if (!/^[A-Za-z0-9_ ]{3,20}$/.test(name)) {
      $('saved-msg').textContent = 'Name must be 3-20 letters, numbers, spaces or _';
      $('saved-msg').style.color = 'var(--danger)';
      return;
    }
    updateProfile({
      displayName: name,
      avatarColor: chosenShirt,
      skinTone: chosenSkin,
      pantsColor: chosenPants,
      hairStyle: chosenHair,
      hairColor: chosenHairColor,
      faceStyle: chosenFace,
      eyeColor: chosenEye,
      shoeColor: chosenShoe,
    });
    render();
    completeStarterStep(session.username, 'customize');
    renderStarterAdventure();
    $('saved-msg').style.color = 'var(--success)';
    $('saved-msg').textContent = 'Saved!';
    savedTimer = setTimeout(() => ($('saved-msg').textContent = ''), 1800);
  };

  $('display-name').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); $('btn-save-avatar').click(); }
  });

  if ($('btn-random-avatar')) {
    $('btn-random-avatar').onclick = () => {
      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
      chosenShirt = pick(AVATAR_COLORS);
      chosenSkin = pick(SKIN_TONES);
      chosenPants = pick(PANTS_COLORS);
      chosenHair = pick(HAIR_STYLES);
      chosenHairColor = pick(HAIR_COLORS);
      chosenFace = pick(FACE_STYLES);
      chosenEye = pick(EYE_COLORS);
      chosenShoe = pick(SHOE_COLORS);
      renderAvatarControls();
      applyPreview(draftAvatar());
      hubSfx.equip();
      $('saved-msg').style.color = '#7dd3fc';
      $('saved-msg').textContent = '🎲 Randomized! Click Save to keep.';
    };
  }

  function setActiveNavSection(secId) {
    if (!secId) return;
    document.querySelectorAll('[data-nav-sec]').forEach((el) => {
      el.classList.toggle('active', el.dataset.navSec === secId);
    });
  }

  document.querySelectorAll('header nav a, .md-nav a, .mobile-bottom-dock a').forEach((link) => {
    link.addEventListener('click', () => {
      hubSfx.click();
      const sec = link.dataset.navSec;
      if (sec) setActiveNavSection(sec);
    });
  });

  // Topbar "More" dropdown toggle (<details id="nav-more-details">)
  const navMoreDetails = $('nav-more-details');
  const navMoreBtn = $('btn-nav-more');
  const navMoreMenu = $('nav-more-menu');
  if (navMoreDetails && navMoreMenu) {
    navMoreMenu.hidden = false;
    const closeMoreMenu = () => {
      navMoreDetails.open = false;
      navMoreBtn?.setAttribute('aria-expanded', 'false');
    };
    navMoreDetails.addEventListener('toggle', () => {
      const isOpen = Boolean(navMoreDetails.open);
      navMoreBtn?.setAttribute('aria-expanded', String(isOpen));
      if (isOpen) hubSfx.click();
    });
    navMoreMenu.querySelectorAll('a, button').forEach((el) => {
      el.addEventListener('click', closeMoreMenu);
    });
    document.addEventListener('click', (e) => {
      if (navMoreDetails.open && !navMoreDetails.contains(e.target)) {
        closeMoreMenu();
      }
    });
  }

  // Topbar User / Account dropdown (<details id="user-menu-details">)
  const userMenuDetails = $('user-menu-details');
  const userMenuBtn = $('btn-user-menu');
  const userMenuDropdown = $('user-menu-dropdown');
  if (userMenuDetails && userMenuDropdown) {
    const closeUserMenu = () => {
      userMenuDetails.open = false;
      userMenuBtn?.setAttribute('aria-expanded', 'false');
    };
    userMenuDetails.addEventListener('toggle', () => {
      const isOpen = Boolean(userMenuDetails.open);
      userMenuBtn?.setAttribute('aria-expanded', String(isOpen));
      if (isOpen) {
        if (navMoreDetails?.open) {
          navMoreDetails.open = false;
          navMoreBtn?.setAttribute('aria-expanded', 'false');
        }
        hubSfx.click();
      }
    });
    userMenuDropdown.querySelectorAll('a, button').forEach((el) => {
      el.addEventListener('click', closeUserMenu);
    });
    document.addEventListener('click', (e) => {
      if (userMenuDetails.open && !userMenuDetails.contains(e.target)) {
        closeUserMenu();
      }
    });
  }

  // Topbar scroll elevation + live scroll progress bar + floating back-to-top orb
  const hubTopbar = $('hub-top');
  const progressFill = $('topbar-progress-fill');
  const floatingTopBtn = $('btn-floating-top');
  if (floatingTopBtn) {
    floatingTopBtn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }
  if (hubTopbar || progressFill || floatingTopBtn) {
    let scrollRaf = 0;
    const onScroll = () => {
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(() => {
        scrollRaf = 0;
        const y = window.scrollY || document.documentElement.scrollTop || 0;
        if (hubTopbar) hubTopbar.classList.toggle('is-scrolled', y > 22);
        if (floatingTopBtn) floatingTopBtn.hidden = y < 520;
        if (progressFill) {
          const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
          const pct = Math.min(100, Math.max(0, (y / docH) * 100));
          progressFill.style.width = `${pct.toFixed(1)}%`;
        }
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  if (typeof IntersectionObserver !== 'undefined') {
    const navSections = ['discover', 'friends', 'leaderboards', 'trophies', 'marketplace', 'avatar']
      .map((id) => $(id))
      .filter(Boolean);
    const navObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target?.id) {
          setActiveNavSection(visible.target.id);
        }
      },
      { rootMargin: '-18% 0px -58% 0px', threshold: [0.05, 0.2, 0.5] },
    );
    navSections.forEach((sec) => navObserver.observe(sec));
  }

  if ($('btn-top-coins')) {
    $('btn-top-coins').onclick = () => {
      setActiveNavSection('marketplace');
      $('marketplace')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  }
  if ($('btn-top-wheel')) {
    $('btn-top-wheel').onclick = () => {
      $('btn-open-wheel')?.click();
    };
  }
  if ($('sgs-inspect-link')) {
    $('sgs-inspect-link').addEventListener('click', (e) => {
      e.preventDefault();
      $('mf-inspect')?.click();
    });
  }
  if ($('footer-open-wheel')) {
    $('footer-open-wheel').addEventListener('click', (e) => {
      e.preventDefault();
      $('btn-open-wheel')?.click();
    });
  }
  if ($('footer-open-settings')) {
    $('footer-open-settings').addEventListener('click', (e) => {
      e.preventDefault();
      $('btn-settings-open')?.click();
    });
  }
  if ($('footer-back-top')) {
    $('footer-back-top').addEventListener('click', (e) => {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  $('btn-logout').onclick = signOut;
  window.addEventListener('focus', () => {
    renderCoins();
    if (typeof renderProgression === 'function') renderProgression();
    if (typeof renderChallenges === 'function') renderChallenges();
    if (typeof renderStarterAdventure === 'function') renderStarterAdventure();
    if (typeof renderJumpBackIn === 'function') renderJumpBackIn();
  });

  // Site-wide settings (announcement banner + experience cards)
  const EXP_LIST = [
    { id: 'obby', defaultName: 'Mega Obby', selector: '.card-obby', creator: 'DashBlox Official', href: 'play.html' },
    { id: 'labyrinth', defaultName: 'Giant Labyrinth Obby', selector: '.card-labyrinth', creator: 'DashBlox Official', href: 'labyrinth.html' },
    { id: 'build', defaultName: 'Build Studio', selector: '.card-build', creator: 'DashBlox Official', href: 'play.html?mode=build' },
    { id: 'ruins', defaultName: 'Skyfall Ruins', selector: '.card-ruins', creator: 'DashBlox Official', href: 'ruins.html' },
    { id: 'tycoon', defaultName: 'Sky-Forge Tycoon', selector: '.card-tycoon', creator: 'DashBlox Official', href: 'tycoon.html' },
    { id: 'planet', defaultName: 'Steal a Planet', selector: '.card-planet', creator: 'DashBlox Official', href: 'planet.html' },
    { id: 'adoption', defaultName: 'My Dog Adoption Center', selector: '.card-adoption', creator: 'DashBlox Official', href: 'adoption.html' },
    { id: 'galaga', defaultName: 'StarBuster: Twin-Wing', selector: '.card-galaga', creator: 'DashBlox Official', href: 'galaga.html' },
    { id: 'rivals', defaultName: 'RIVALS', selector: '.card-rivals', creator: 'DashBlox Official', href: 'rivals.html' },
    { id: 'merge', defaultName: 'Merge a Soldier', selector: '.card-merge', creator: 'DashBlox Official', href: 'merge.html' },
    { id: 'race', defaultName: 'Turbo GP', selector: '.card-race', creator: 'DashBlox Official', href: 'race.html' },
    { id: 'oregon', defaultName: 'Dysentery Trail', selector: '.card-oregon', creator: 'DashBlox Official', href: 'oregon.html' },
    { id: 'pacman', defaultName: 'Chomp-Chomp Fever', selector: '.card-pacman', creator: 'DashBlox Official', href: 'pacman.html' },
    { id: 'brickbreaker', defaultName: 'Brick Breaker', selector: '.card-brick', creator: 'DashBlox Official', href: 'brickbreaker.html' },
    { id: 'education', defaultName: 'Education Mode', selector: '.card-edu', creator: 'DashBlox Official', href: 'education.html' },
    { id: 'brawl', defaultName: 'Monster Brawl', selector: '.card-brawl', creator: 'DashBlox Official', href: 'brawl.html' },
    { id: 'runner', defaultName: 'Neon Pulse Runner', selector: '.card-runner', creator: 'DashBlox Official', href: 'runner.html' },
    { id: 'drive', defaultName: 'Licensed to Drive', selector: '.card-drive', creator: 'DashBlox Official', href: 'drive.html' },
    { id: 'geodash', defaultName: 'Polygon Panic!', selector: '.card-geodash', creator: 'DashBlox Official', href: 'geodash.html' },
    { id: 'flappy', defaultName: 'Flap-Happy Bird', selector: '.card-flappy', creator: 'DashBlox Official', href: 'flappy.html' },
    { id: 'td', defaultName: 'Tower Defense', selector: '.card-td', creator: 'DashBlox Official', href: 'td.html' },
    { id: 'grandma', defaultName: "Escape Grandma's House", selector: '.card-grandma', creator: 'DashBlox Official', href: 'grandma.html' },
    { id: 'boggle', defaultName: 'Word Scramble Blitz', selector: '.card-boggle', creator: 'DashBlox Official', href: 'boggle.html' },
    { id: 'tetris', defaultName: 'BlockDrop Panic!', selector: '.card-tetris', creator: 'DashBlox Official', href: 'tetris.html' },
    { id: 'uno', defaultName: 'NO U! Card Chaos', selector: '.card-uno', creator: 'DashBlox Official', href: 'uno.html' },
    { id: 'forest', defaultName: 'Campfire Cryptids: 99 Nights', selector: '.card-forest', creator: 'DashBlox Official', href: 'forest.html' },
    { id: 'poker', defaultName: "BluffBlox Hold'em", selector: '.card-poker', creator: 'DashBlox Official', href: 'poker.html' },
    { id: 'solitaire', defaultName: 'Solo Stacker Cards', selector: '.card-solitaire', creator: 'DashBlox Official', href: 'solitaire.html' },
    { id: 'bendit', defaultName: 'Bend It Like Jackson', selector: '.card-bendit', creator: 'DashBlox Official', href: 'bendit.html' },
    { id: 'skate', defaultName: 'Neon SkateBlox', selector: '.card-skate', creator: 'DashBlox Official', href: 'skate.html' },
    { id: 'doom', defaultName: 'DOOMBLOX', selector: '.card-doom', creator: 'DashBlox Official', href: 'doom.html' },
    { id: 'rps', defaultName: 'Ro-Sham-Bro! 1v1', selector: '.card-rps', creator: 'DashBlox Official', href: 'rps.html' },
    { id: 'duckhunt', defaultName: 'Quack Attack Arcade', selector: '.card-duckhunt', creator: 'DashBlox Official', href: 'duckhunt.html' },
    { id: 'undertale', defaultName: 'UNDERBLOX: Soul Arena', selector: '.card-undertale', creator: 'DashBlox Official', href: 'undertale.html' },
    { id: 'streetkings', defaultName: 'Street Kings: Pixel Brawl', selector: '.card-streetkings', creator: 'DashBlox Official', href: 'fighter.html' },
    { id: 'sandboxels', defaultName: 'SandBoxed: Chaos Lab', selector: '.card-sandboxels', creator: 'DashBlox Official', href: 'sandboxels.html' },
    { id: 'invaders', defaultName: 'StarBuster Armada', selector: '.card-invaders', creator: 'DashBlox Official', href: 'invaders.html' },
    { id: 'pinball', defaultName: 'Neon Pinball', selector: '.card-pinball', creator: 'DashBlox Official', href: 'pinball.html' },
    { id: 'othello', defaultName: "Reversi '84 (PearMac)", selector: '.card-othello', creator: 'DashBlox Official', href: 'othello.html' },
    { id: 'dave', defaultName: 'Regular Dave', selector: '.card-dave', creator: 'DashBlox Official', href: 'dave.html' },
    { id: 'crownfall', defaultName: 'Crownfall: Chess Roguelike', selector: '.card-crownfall', creator: 'DashBlox Official', href: 'crownfall.html' },
    { id: 'paperboy', defaultName: 'Paper Route Blitz', selector: '.card-paperboy', creator: 'DashBlox Official', href: 'paperboy.html' },
    { id: 'beatblox', defaultName: 'BeatBlox Studio', selector: '.card-beatblox', creator: 'DashBlox Official', href: 'beatblox.html' },
    { id: 'ctf', defaultName: '4-Team Capture the Flag', selector: '.card-ctf', creator: 'DashBlox Official', href: 'ctf.html' },
    { id: 'battle2p', defaultName: '2P Battle Arena', selector: '.card-battle2p', creator: 'DashBlox Official', href: 'battle2p.html' },
    { id: 'trembling', defaultName: 'Trembling Earth: Beaumont County', selector: '.card-trembling', creator: 'DashBlox Official', href: 'trembling.html' },
    { id: 'pool', defaultName: 'Sunset Pool Lounge', selector: '.card-pool', creator: 'DashBlox Official', href: 'pool.html' },
    { id: 'ninja', defaultName: 'Ninja Obstacle Course', selector: '.card-ninja', creator: 'DashBlox Official', href: 'ninja.html' },
    { id: 'teamlounge', defaultName: 'Team Lounge 3D', selector: '.card-teamlounge', creator: 'DashBlox Official', href: 'teamlounge.html' },
    { id: 'mayhem', defaultName: 'Crash King: Car Mayhem', selector: '.card-mayhem', creator: 'DashBlox Official', href: 'mayhem.html' },
    { id: 'battalion', defaultName: 'Battalion: Alien Defense', selector: '.card-battalion', creator: 'DashBlox Official', href: 'battalion.html' },
    { id: 'paperio', defaultName: 'Circle.io: Territory Blitz', selector: '.card-paperio', creator: 'DashBlox Official', href: 'paperio.html' },
    { id: 'realmfront', defaultName: 'RealmFront: Dominion', selector: '.card-realmfront', creator: 'DashBlox Official', href: 'realmfront.html' },
    { id: 'archers', defaultName: 'Ragdoll Archers: Sky Duel', selector: '.card-archers', creator: 'DashBlox Official', href: 'archers.html' },
    { id: 'retrobowl', defaultName: 'Pixel Bowl: Retro Gridiron', selector: '.card-retrobowl', creator: 'DashBlox Official', href: 'retrobowl.html' },
    { id: 'seasonal', defaultName: 'Seasonal Obbys', selector: '.card-seasonal', creator: 'DashBlox Official', href: 'seasonal.html' },
    { id: 'craft', defaultName: 'Element Fusion: Infinite Craft', selector: '.card-craft', creator: 'DashBlox Official', href: 'craft.html' },
    { id: 'school', defaultName: 'School Playground & Campus 3D', selector: '.card-school', creator: 'DashBlox Official', href: 'school.html' },
    { id: 'ultrakill', defaultName: 'ULTRA-BLOX', selector: '.card-ultrakill', creator: 'DashBlox Official', href: 'ultrakill.html' },
    { id: 'marketblox', defaultName: 'MarketBlox', selector: '.card-marketblox', creator: 'DashBlox Official', href: 'marketblox.html' },
    { id: 'bloxheads', defaultName: 'BloxHeads', selector: '.card-bloxheads', creator: 'DashBlox Official', href: 'bloxheads.html' },
    { id: 'fnaf', defaultName: "Five Nights at Blox's", selector: '.card-fnaf', creator: 'DashBlox Official', href: 'fnaf.html' },
    { id: 'amongblox', defaultName: 'Among Blox: Space Impostor', selector: '.card-amongblox', creator: 'DashBlox Official', href: 'amongblox.html' },
    { id: 'mall', defaultName: 'Sky Mall & Food Court 3D', selector: '.card-mall', creator: 'DashBlox Official', href: 'mall.html' },
    { id: 'cybercity', defaultName: 'Neon Cyber City 3D', selector: '.card-cybercity', creator: 'DashBlox Official', href: 'cybercity.html' },
    { id: 'mansion', defaultName: 'Haunted Mansion 3D', selector: '.card-mansion', creator: 'DashBlox Official', href: 'mansion.html' },
    { id: 'beach', defaultName: 'Tropical Beach & Pier 3D', selector: '.card-beach', creator: 'DashBlox Official', href: 'beach.html' },
  ];

  function applySiteSettings() {
    const cfg = getSiteSettings();
    let banner = document.getElementById('site-announce-banner');
    if (cfg.announcement) {
      if (!banner) {
        banner = document.createElement('div');
        banner.id = 'site-announce-banner';
        banner.className = 'announce-banner';
        document.body.appendChild(banner);
      }
      banner.textContent = `📢 ADMIN: ${cfg.announcement}`;
    } else if (banner) {
      banner.remove();
    }

    EXP_LIST.forEach(exp => {
      const card = document.querySelector(exp.selector);
      if (!card) return;
      const state = cfg.games[exp.id] || {};
      const titleEl = card.querySelector('.info h3');
      if (titleEl) titleEl.textContent = state.title || exp.defaultName;
      card.classList.toggle('is-featured-exp', !!state.featured);
      card.classList.toggle('is-hidden-exp', !!state.hidden);
      if (!isAdmin(session.username)) {
        card.hidden = !!state.hidden;
      } else {
        card.hidden = false;
      }
    });
  }
  applySiteSettings();

  // Ensure cloud profile & live global presence so Admin list always notices online/cloud players
  function refreshAccountCount() {
    const localCount = getAllUsers().length;
    if ($('account-count')) $('account-count').textContent = String(Math.max(1, localCount));
    fetchCloudAccountCount().then((cloudCount) => {
      if ($('account-count')) {
        $('account-count').textContent = String(Math.max(1, localCount, cloudCount));
      }
    });
  }
  refreshAccountCount();
  setInterval(refreshAccountCount, 10000);

  ensureCloudProfile(session.username, session).then((prof) => {
    refreshAccountCount();
    if (prof?.role && prof.role !== getRole(session.username)) {
      const users = JSON.parse(localStorage.getItem('bv_users') || '{}');
      const k = session.username.toLowerCase();
      if (users[k]) { users[k].role = prof.role; localStorage.setItem('bv_users', JSON.stringify(users)); }
    }
  });

  const globalRoom = joinWorldRoom('dashblox-global', {
    username: session.username,
    displayName: session.displayName,
    avatar: { avatarColor: session.avatarColor },
  }, {
    onPresenceSync(players) {
      if (!players.length) return;
      const users = JSON.parse(localStorage.getItem('bv_users') || '{}');
      let changed = false;
      players.forEach((p) => {
        if (!p.username) return;
        const k = p.username.toLowerCase();
        if (!users[k]) {
          users[k] = {
            username: p.username,
            displayName: p.displayName || p.username,
            avatarColor: p.avatar?.avatarColor || '#00a2ff',
            role: 'player',
            created: Date.now(),
            cloudCached: true,
          };
          changed = true;
        } else {
          users[k] = { ...users[k] };
        }
      });
      if (changed) {
        localStorage.setItem('bv_users', JSON.stringify(users));
        refreshAccountCount();
      }
    },
    onEvent(payload) {
      if (payload.type === 'role_update' && payload.data?.username?.toLowerCase() === session.username.toLowerCase()) {
        const users = JSON.parse(localStorage.getItem('bv_users') || '{}');
        const k = session.username.toLowerCase();
        if (users[k]) {
          users[k].role = payload.data.role || 'player';
          users[k].roleExplicit = true;
          localStorage.setItem('bv_users', JSON.stringify(users));
          location.reload();
        }
      }
    },
  });

  // Admin & Owner Panel (Funtopia-style)
  if (isAdmin(session.username)) {
    const ownerMode = isOwner(session.username);
    $('btn-admin-open').hidden = false;
    $('admin-badge').hidden = false;
    $('admin-badge').textContent = ownerMode ? 'OWNER' : 'ADMIN';
    $('am-role-pill').textContent = ownerMode ? 'OWNER' : 'ADMIN';
    $('am-role-pill').className = 'role-tag ' + (ownerMode ? 'role-owner' : 'role-admin');
    $('am-tab-owner').hidden = !ownerMode;

    const setMsg = (txt) => { $('am-msg').textContent = txt; };
    const logAction = (action, target, detail = '') => {
      addModLog(session.username, action, target, detail);
      renderLog();
    };

    const switchTab = (tab) => {
      document.querySelectorAll('[data-am-tab]').forEach(btn => {
        const active = btn.dataset.amTab === tab;
        btn.classList.toggle('active', active);
        btn.classList.toggle('btn-ghost', !active);
      });
      ['players', 'badges', 'games', 'owner', 'safety', 'log'].forEach(id => {
        const panel = $('am-panel-' + id);
        if (panel) panel.hidden = id !== tab;
      });
      if (tab === 'safety') renderSafetyPanel();
    };
    document.querySelectorAll('[data-am-tab]').forEach(btn => {
      btn.onclick = () => switchTab(btn.dataset.amTab);
    });

    function allBadges() {
      return [...BUILTIN_BADGES, ...getCustomBadges()];
    }

    function renderBadges() {
      const list = $('am-badges-list');
      const custom = getCustomBadges();
      list.innerHTML = '';
      BUILTIN_BADGES.forEach(b => {
        const chip = document.createElement('span');
        chip.className = 'custom-badge-chip';
        chip.title = b.desc;
        chip.innerHTML = `<span class="chip-dot" style="background:${safeColor(b.color)}"></span><span>${escapeHtml(b.icon)} ${escapeHtml(b.name)}</span>`;
        list.appendChild(chip);
      });
      custom.forEach(b => {
        const chip = document.createElement('span');
        chip.className = 'custom-badge-chip';
        chip.title = b.desc || b.name;
        const dot = document.createElement('span');
        dot.className = 'chip-dot';
        dot.style.background = b.color;
        const lbl = document.createElement('span');
        lbl.textContent = `${b.icon} ${b.name}`;
        const del = document.createElement('button');
        del.type = 'button';
        del.textContent = '×';
        del.title = 'Delete badge';
        del.setAttribute('aria-label', `Delete badge ${b.name}`);
        del.onclick = () => {
          deleteCustomBadge(b.id);
          logAction('DELETE_BADGE', b.name);
          setMsg(`Deleted badge "${b.name}".`);
          renderBadges();
          renderPlayers($('am-player-search').value);
        };
        chip.append(dot, lbl, del);
        list.appendChild(chip);
      });
    }

    function renderPlayers(query = '') {
      const q = query.trim().toLowerCase();
      const users = getAllUsers().filter(u => !q || u.username.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q));
      const wrap = $('am-players-list');
      wrap.innerHTML = '';
      if (!users.length) {
        wrap.innerHTML = '<div class="admin-status">No players match that search.</div>';
        return;
      }
      const badges = allBadges();
      users.forEach(u => {
        const row = document.createElement('div');
        row.className = 'lbp-row admin-row-wrap';

        const top = document.createElement('div');
        top.className = 'admin-row-top';
        const ident = document.createElement('div');
        ident.className = 'admin-identity';

        const dot = document.createElement('span');
        dot.className = 'admin-avatar-dot';
        dot.style.background = u.avatarColor;

        const nameEl = document.createElement('strong');
        nameEl.textContent = u.username;

        const roleTag = document.createElement('span');
        roleTag.className = 'role-tag role-' + u.role;
        roleTag.textContent = u.role.toUpperCase();

        ident.append(dot, nameEl, roleTag);
        if (u.verified) {
          const v = document.createElement('span');
          v.className = 'verified-tag';
          v.textContent = '✓ Verified';
          ident.appendChild(v);
        }
        if (u.banned) {
          const b = document.createElement('span');
          b.className = 'banned-tag';
          b.textContent = '🚫 BANNED';
          ident.appendChild(b);
        }

        const status = document.createElement('span');
        status.className = 'admin-status';
        status.textContent = `${u.coins.toLocaleString()} DashBitz · ${u.badges.length} badges`;
        top.append(ident, status);

        const ctrls = document.createElement('div');
        ctrls.className = 'admin-controls';

        // Economy group
        const econ = document.createElement('div');
        econ.className = 'admin-inline';
        const amtIn = document.createElement('input');
        amtIn.type = 'number';
        amtIn.min = '1';
        amtIn.max = '10000';
        amtIn.value = '100';
        amtIn.style.width = '78px';
        const giveBtn = document.createElement('button');
        giveBtn.type = 'button';
        giveBtn.className = 'btn btn-sm btn-daily';
        giveBtn.textContent = 'Give DashBitz';
        giveBtn.onclick = () => {
          const n = Math.max(1, Math.min(10000, Math.floor(Number(amtIn.value) || 100)));
          addCoins(u.username, n);
          if (u.username === session.username) renderCoins();
          logAction('GIVE_COINS', u.username, `+${n}`);
          setMsg(`Gave ${n} DashBitz to ${u.username}.`);
          renderPlayers($('am-player-search').value);
        };
        econ.append(amtIn, giveBtn);

        if (ownerMode) {
          const takeBtn = document.createElement('button');
          takeBtn.type = 'button';
          takeBtn.className = 'btn btn-sm btn-ghost';
          takeBtn.textContent = 'Take';
          takeBtn.onclick = () => {
            const n = Math.max(1, Math.min(10000, Math.floor(Number(amtIn.value) || 100)));
            addCoins(u.username, -n);
            if (u.username === session.username) renderCoins();
            logAction('TAKE_COINS', u.username, `-${n}`);
            setMsg(`Took ${n} DashBitz from ${u.username}.`);
            renderPlayers($('am-player-search').value);
          };
          econ.appendChild(takeBtn);
        }
        ctrls.appendChild(econ);

        // Badges group
        const bGroup = document.createElement('div');
        bGroup.className = 'admin-inline';
        const sel = document.createElement('select');
        badges.forEach(b => {
          const opt = document.createElement('option');
          opt.value = b.id;
          opt.textContent = `${b.icon} ${b.name}`;
          sel.appendChild(opt);
        });
        const grantB = document.createElement('button');
        grantB.type = 'button';
        grantB.className = 'btn btn-sm';
        grantB.textContent = 'Grant badge';
        grantB.onclick = () => {
          grantBadge(u.username, sel.value);
          logAction('GRANT_BADGE', u.username, sel.value);
          setMsg(`Granted badge to ${u.username}.`);
          renderPlayers($('am-player-search').value);
        };
        const revB = document.createElement('button');
        revB.type = 'button';
        revB.className = 'btn btn-sm btn-ghost';
        revB.textContent = 'Revoke';
        revB.onclick = () => {
          revokeBadge(u.username, sel.value);
          logAction('REVOKE_BADGE', u.username, sel.value);
          setMsg(`Revoked badge from ${u.username}.`);
          renderPlayers($('am-player-search').value);
        };
        bGroup.append(sel, grantB, revB);
        ctrls.appendChild(bGroup);

        // Quick utility buttons
        const unlockBtn = document.createElement('button');
        unlockBtn.type = 'button';
        unlockBtn.className = 'btn btn-sm btn-play';
        unlockBtn.textContent = 'Give all items';
        unlockBtn.onclick = () => {
          adminUnlockAll(u.username, MARKET_ITEMS.map(i => i.id));
          if (u.username === session.username) { renderMarket(); renderDailyShop(); renderUpgrades(); }
          logAction('UNLOCK_ALL', u.username);
          setMsg(`Unlocked all items & upgrades for ${u.username}!`);
        };

        const resetDailyBtn = document.createElement('button');
        resetDailyBtn.type = 'button';
        resetDailyBtn.className = 'btn btn-sm btn-ghost';
        resetDailyBtn.textContent = 'Reset daily';
        resetDailyBtn.onclick = () => {
          adminResetDailies(u.username);
          if (u.username === session.username) { refreshDailyBtn(); refreshWheelBtn(); renderChallenges(); }
          logAction('RESET_DAILY', u.username);
          setMsg(`Reset daily wheel & tasks for ${u.username}.`);
        };

        const resetAvBtn = document.createElement('button');
        resetAvBtn.type = 'button';
        resetAvBtn.className = 'btn btn-sm btn-ghost';
        resetAvBtn.textContent = 'Reset avatar';
        resetAvBtn.onclick = () => {
          adminResetAvatar(u.username);
          if (u.username === session.username) applyPreview(getSession());
          logAction('RESET_AVATAR', u.username);
          setMsg(`Reset avatar for ${u.username}.`);
          renderPlayers($('am-player-search').value);
        };

        ctrls.append(unlockBtn, resetDailyBtn, resetAvBtn);
        row.append(top, ctrls);

        // Admin/Owner role promotion controls
        if (u.role !== 'owner' && String(u.username || '').trim().toLowerCase() !== 'bro') {
          const oRow = document.createElement('div');
          oRow.className = 'owner-controls';
          const oLbl = document.createElement('span');
          oLbl.className = 'owner-label';
          oLbl.textContent = '👑 Owner';

          const adminToggle = document.createElement('button');
          adminToggle.type = 'button';
          adminToggle.className = 'btn btn-sm ' + (u.role === 'admin' ? 'btn-ghost' : '');
          adminToggle.textContent = u.role === 'admin' ? 'Remove Admin' : 'Make Admin';
          adminToggle.onclick = () => {
            const nextRole = u.role === 'admin' ? 'player' : 'admin';
            setRole(u.username, nextRole);
            u.role = nextRole;
            const cp = (cloudProfiles || []).find((c) => String(c.username || '').toLowerCase() === String(u.username || '').toLowerCase());
            if (cp) cp.role = nextRole;
            globalRoom?.sendEvent('role_update', { username: u.username, role: nextRole });
            logAction('SET_ROLE', u.username, nextRole);
            setMsg(`${u.username} is now ${nextRole}.`);
            renderPlayers($('am-player-search').value);
          };

          const modToggle = document.createElement('button');
          modToggle.type = 'button';
          modToggle.className = 'btn btn-sm btn-ghost';
          modToggle.textContent = u.role === 'mod' ? 'Remove Mod' : 'Make Mod';
          modToggle.onclick = () => {
            const nextRole = u.role === 'mod' ? 'player' : 'mod';
            setRole(u.username, nextRole);
            logAction('SET_ROLE', u.username, nextRole);
            setMsg(`${u.username} is now ${nextRole}.`);
            renderPlayers($('am-player-search').value);
          };

          const verToggle = document.createElement('button');
          verToggle.type = 'button';
          verToggle.className = 'btn btn-sm btn-ghost';
          verToggle.textContent = u.verified ? 'Unverify' : '✓ Verify';
          verToggle.onclick = () => {
            setVerified(u.username, !u.verified);
            logAction(u.verified ? 'UNVERIFY' : 'VERIFY', u.username);
            setMsg(`${u.username} ${u.verified ? 'unverified' : 'verified'}.`);
            renderPlayers($('am-player-search').value);
          };

          const banToggle = document.createElement('button');
          banToggle.type = 'button';
          banToggle.className = 'btn btn-sm ' + (u.banned ? 'btn-play' : 'btn-danger');
          banToggle.textContent = u.banned ? 'Unban' : 'Ban';
          banToggle.onclick = () => {
            if (!u.banned) {
              const reason = prompt(`Ban reason for ${u.username}:`, 'Rule violation') || 'Rule violation';
              setBanned(u.username, true, reason);
              logAction('BAN', u.username, reason);
              setMsg(`Banned ${u.username}.`);
            } else {
              setBanned(u.username, false);
              logAction('UNBAN', u.username);
              setMsg(`Unbanned ${u.username}.`);
            }
            renderPlayers($('am-player-search').value);
          };

          oRow.append(oLbl, adminToggle, modToggle, verToggle, banToggle);

          // Wheel Token giver (Funtopia-style)
          const tokGroup = document.createElement('div');
          tokGroup.className = 'admin-inline';
          const tokSel = document.createElement('select');
          WHEEL_TOKENS.forEach(t => {
            const opt = document.createElement('option');
            opt.value = t.id;
            opt.textContent = `${t.icon} ${t.name}`;
            tokSel.appendChild(opt);
          });
          const tokBtn = document.createElement('button');
          tokBtn.type = 'button';
          tokBtn.className = 'btn btn-sm btn-token';
          tokBtn.textContent = '🪙 Give Token';
          tokBtn.onclick = () => {
            giveToken(u.username, tokSel.value, 1);
            const tObj = WHEEL_TOKENS.find(t => t.id === tokSel.value);
            logAction('GIVE_TOKEN', u.username, tObj ? tObj.name : tokSel.value);
            setMsg(`Gave ${tObj ? tObj.icon + ' ' + tObj.name : tokSel.value} Token to ${u.username}!`);
          };
          tokGroup.append(tokSel, tokBtn);
          oRow.appendChild(tokGroup);

          row.appendChild(oRow);
        }

        wrap.appendChild(row);
      });
    }

    function renderGames(query = '') {
      const q = query.trim().toLowerCase();
      const cfg = getSiteSettings();
      const wrap = $('am-games-list');
      wrap.innerHTML = '';
      EXP_LIST.filter(e => !q || (cfg.games[e.id]?.title || e.defaultName).toLowerCase().includes(q)).forEach(exp => {
        const state = cfg.games[exp.id] || {};
        const title = state.title || exp.defaultName;
        const row = document.createElement('div');
        row.className = 'lbp-row admin-row-wrap';

        const top = document.createElement('div');
        top.className = 'admin-row-top';
        const ident = document.createElement('div');
        ident.className = 'admin-identity';
        const tEl = document.createElement('strong');
        tEl.textContent = title;
        ident.appendChild(tEl);
        if (state.featured) {
          const ft = document.createElement('span');
          ft.className = 'feat-tag';
          ft.textContent = '⭐ FEATURED';
          ident.appendChild(ft);
        }
        if (state.hidden) {
          const ht = document.createElement('span');
          ht.className = 'unpub-tag';
          ht.textContent = 'HIDDEN';
          ident.appendChild(ht);
        }
        const meta = document.createElement('span');
        meta.className = 'admin-status';
        meta.textContent = `by ${exp.creator}`;
        top.append(ident, meta);

        const ctrls = document.createElement('div');
        ctrls.className = 'admin-controls';

        const pubBtn = document.createElement('button');
        pubBtn.type = 'button';
        pubBtn.className = 'btn btn-sm btn-ghost';
        pubBtn.textContent = state.hidden ? 'Publish' : 'Unpublish';
        pubBtn.onclick = () => {
          const cur = getSiteSettings();
          cur.games[exp.id] = { ...(cur.games[exp.id] || {}), hidden: !state.hidden };
          saveSiteSettings({ games: cur.games });
          applySiteSettings();
          logAction(state.hidden ? 'PUBLISH_GAME' : 'HIDE_GAME', title);
          renderGames($('am-game-search').value);
        };

        const featBtn = document.createElement('button');
        featBtn.type = 'button';
        featBtn.className = 'btn btn-sm ' + (state.featured ? 'btn-ghost' : 'btn-daily');
        featBtn.textContent = state.featured ? 'Unfeature' : '⭐ Feature';
        featBtn.onclick = () => {
          const cur = getSiteSettings();
          cur.games[exp.id] = { ...(cur.games[exp.id] || {}), featured: !state.featured };
          saveSiteSettings({ games: cur.games });
          applySiteSettings();
          logAction(state.featured ? 'UNFEATURE_GAME' : 'FEATURE_GAME', title);
          renderGames($('am-game-search').value);
        };

        const renBtn = document.createElement('button');
        renBtn.type = 'button';
        renBtn.className = 'btn btn-sm';
        renBtn.textContent = 'Rename';
        renBtn.onclick = () => {
          const next = prompt('New experience title:', title);
          if (!next || !next.trim()) return;
          const cur = getSiteSettings();
          cur.games[exp.id] = { ...(cur.games[exp.id] || {}), title: next.trim().slice(0, 32) };
          saveSiteSettings({ games: cur.games });
          applySiteSettings();
          logAction('RENAME_GAME', title, next.trim());
          renderGames($('am-game-search').value);
        };

        ctrls.append(pubBtn, featBtn, renBtn);
        row.append(top, ctrls);
        wrap.appendChild(row);
      });
    }

    function renderOwnerState() {
      const cfg = getSiteSettings();
      $('am-maint-btn').textContent = `🔧 Maintenance: ${cfg.maintenance ? 'ON' : 'OFF'}`;
      $('am-version-input').value = cfg.version;
      $('am-site-state').textContent = `Version: ${cfg.version} · Maintenance: ${cfg.maintenance ? 'ON' : 'OFF'} · Broadcast: ${cfg.announcement ? `"${cfg.announcement}"` : 'None'}`;
    }

    function renderLog() {
      const wrap = $('am-log-list');
      const entries = getModLog();
      wrap.innerHTML = '';
      if (!entries.length) {
        wrap.innerHTML = '<div class="admin-status">No admin actions recorded yet.</div>';
        return;
      }
      entries.forEach(item => {
        const row = document.createElement('div');
        row.className = 'mod-log-row';
        const t = new Date(item.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const timeEl = document.createElement('span');
        timeEl.className = 'admin-status';
        timeEl.textContent = t;
        const actorEl = document.createElement('strong');
        actorEl.textContent = item.actor || '';
        const actEl = document.createElement('span');
        actEl.className = 'mod-act';
        actEl.textContent = item.action || '';
        const targetEl = document.createElement('span');
        targetEl.textContent = item.target || '';
        row.append(timeEl, actorEl, actEl, targetEl);
        if (item.detail) {
          const detailEl = document.createElement('span');
          detailEl.className = 'admin-status';
          detailEl.textContent = `(${item.detail})`;
          row.appendChild(detailEl);
        }
        wrap.appendChild(row);
      });
    }

    function syncCloudPlayers() {
      return fetchAllCloudProfiles().then((cloud) => {
        if (!cloud.length) return;
        const users = JSON.parse(localStorage.getItem('bv_users') || '{}');
        cloud.forEach((c) => {
          if (!c.username) return;
          const k = c.username.toLowerCase();
          const normalizedRole = k === 'blitz' ? 'owner' : (k === 'bro' ? 'admin' : (c.role === 'owner' ? 'admin' : (c.role || 'player')));
          if (!users[k]) {
            users[k] = {
              username: c.username,
              displayName: c.display_name || c.username,
              avatarColor: c.avatar?.avatarColor || '#00a2ff',
              role: normalizedRole,
              created: Date.now(),
              cloudCached: true,
            };
          } else {
            users[k] = {
              ...users[k],
              role: normalizedRole,
            };
          }
        });
        localStorage.setItem('bv_users', JSON.stringify(users));
        renderPlayers($('am-player-search').value);
      }).catch(() => {});
    }

    setInterval(() => {
      if (!$('admin-modal').hidden) syncCloudPlayers();
    }, 8000);

    $('btn-admin-open').onclick = () => {
      $('admin-modal').hidden = false;
      setMsg('');
      try {
        renderPlayers($('am-player-search')?.value || '');
        renderBadges();
        renderGames($('am-game-search')?.value || '');
        renderOwnerState();
        syncCloudPlayers();
        renderSafetyPanel();
        renderLog();
      } catch (e) {
        setMsg(`⚠️ Admin load warning: ${e?.message || e}`);
      }
    };
    if ($('am-quick-admin-form')) {
      $('am-quick-admin-form').onsubmit = (e) => {
        e.preventDefault();
        const target = $('am-quick-admin-user').value.trim();
        if (!target) return;
        setRole(target, 'admin');
        const cp = (cloudProfiles || []).find((c) => String(c.username || '').toLowerCase() === target.toLowerCase());
        if (cp) cp.role = 'admin';
        globalRoom?.sendEvent('role_update', { username: target, role: 'admin' });
        logAction('SET_ROLE', target, 'admin');
        setMsg(`🛡️ ${target} is now an Admin!`);
        $('am-quick-admin-user').value = '';
        renderPlayers($('am-player-search').value);
      };
    }
    $('am-close').onclick = () => { $('admin-modal').hidden = true; };

    $('am-player-search-form').onsubmit = (e) => {
      e.preventDefault();
      renderPlayers($('am-player-search').value);
    };
    $('am-game-search-form').onsubmit = (e) => {
      e.preventDefault();
      renderGames($('am-game-search').value);
    };
    $('am-badge-form').onsubmit = (e) => {
      e.preventDefault();
      const badge = createCustomBadge({
        name: $('am-badge-name').value,
        icon: $('am-badge-icon').value,
        color: $('am-badge-color').value,
        desc: $('am-badge-desc').value,
      });
      if (!badge) return;
      $('am-badge-name').value = '';
      $('am-badge-desc').value = '';
      logAction('CREATE_BADGE', badge.name);
      setMsg(`Created badge "${badge.icon} ${badge.name}"!`);
      renderBadges();
      renderPlayers($('am-player-search').value);
    };
    $('am-announce-form').onsubmit = (e) => {
      e.preventDefault();
      const txt = $('am-announce-input').value.trim();
      if (!txt) return;
      saveSiteSettings({ announcement: txt });
      applySiteSettings();
      logAction('BROADCAST', 'ALL', txt);
      setMsg('Site-wide broadcast updated!');
      renderOwnerState();
    };
    $('am-announce-clear').onclick = () => {
      $('am-announce-input').value = '';
      saveSiteSettings({ announcement: '' });
      applySiteSettings();
      logAction('CLEAR_BROADCAST', 'ALL');
      setMsg('Broadcast cleared.');
      renderOwnerState();
    };
    $('am-rain-btn').onclick = () => {
      const amt = Math.max(1, Math.min(1000, Math.floor(Number($('am-rain-amount').value) || 50)));
      const count = dashBitzRain(amt);
      renderCoins();
      logAction('DASHBITZ_RAIN', `${count} players`, `+${amt}`);
      setMsg(`☁️ Rained +${amt} DashBitz on ${count} account(s)!`);
      renderPlayers($('am-player-search').value);
    };
    $('am-maint-btn').onclick = () => {
      const cfg = getSiteSettings();
      saveSiteSettings({ maintenance: !cfg.maintenance });
      logAction('MAINTENANCE', 'SITE', !cfg.maintenance ? 'ON' : 'OFF');
      renderOwnerState();
    };
    $('am-version-form').onsubmit = (e) => {
      e.preventDefault();
      const ver = $('am-version-input').value.trim() || 'Beta · 1.0';
      saveSiteSettings({ version: ver });
      logAction('SET_VERSION', 'SITE', ver);
      setMsg(`Saved version "${ver}".`);
      renderOwnerState();
    };
    async function renderSafetyPanel() {
      const togglesEl = $('am-safety-toggles');
      const listEl = $('am-safety-list');
      if (!togglesEl || !listEl) return;

      const cfg = getSafetyConfig();
      const flags = [
        ['enabled', '🤖 Bot Active'],
        ['strictMode', '🔍 Strict Filter'],
        ['autoMute', '🔇 Auto-Mute (3 strikes)'],
        ['blockLinks', '🔗 Block External Links'],
        ['blockPii', '🔒 Block PII / Contacts'],
        ['antiSpam', '⏱️ Anti-Spam / Flood'],
        ['antiCheat', '🏆 Anti-Cheat Bounds'],
      ];
      togglesEl.innerHTML = '';
      flags.forEach(([key, label]) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-sm ' + (cfg[key] ? 'btn-play' : 'btn-ghost');
        btn.textContent = `${label}: ${cfg[key] ? 'ON' : 'OFF'}`;
        btn.onclick = () => {
          setSafetyConfig({ [key]: !cfg[key] });
          logAction('SAFETY_CFG', key, !cfg[key] ? 'ON' : 'OFF');
          renderSafetyPanel();
        };
        togglesEl.appendChild(btn);
      });

      const localIncidents = getSafetyIncidents();
      const cloudIncidents = await fetchSafetyIncidents(40);
      const seenIds = new Set(localIncidents.map((i) => i.id));
      const merged = [
        ...localIncidents.map((i) => ({ ...i, source: 'local' })),
        ...cloudIncidents
          .filter((c) => !seenIds.has(c.id))
          .map((c) => ({
            id: c.id,
            ts: new Date(c.created_at).getTime() || Date.now(),
            room: c.room,
            reporter: c.reporter_username,
            target: c.target_username,
            category: c.category,
            severity: c.severity,
            excerpt: c.message_excerpt,
            actionTaken: c.action_taken,
            status: c.status,
            source: 'cloud',
          })),
      ].sort((a, b) => (b.ts || 0) - (a.ts || 0));

      listEl.innerHTML = '';
      if (!merged.length) {
        listEl.innerHTML = '<div class="admin-status">🛡️ No safety incidents or player reports yet. DashGuard is monitoring all rooms.</div>';
        return;
      }

      merged.slice(0, 40).forEach((inc) => {
        const row = document.createElement('div');
        row.className = 'mod-log-row';
        row.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:8px;justify-content:space-between;padding:8px 10px;border-bottom:1px solid rgba(255,255,255,.08);';

        const info = document.createElement('div');
        info.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:6px;flex:1;min-width:220px;';
        const sevColor = inc.severity === 'high' ? '#f87171' : inc.severity === 'medium' ? '#fbbf24' : '#94a3b8';
        const timeStr = new Date(inc.ts || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        info.innerHTML = `
          <span class="admin-status">${escapeHtml(timeStr)}</span>
          <span style="font-size:.7rem;font-weight:800;padding:2px 6px;border-radius:999px;background:rgba(255,255,255,.08);color:${sevColor};">${escapeHtml(inc.severity.toUpperCase())}</span>
          <strong>${escapeHtml(inc.target)}</strong>
          <span class="mod-act">${escapeHtml(inc.category)}</span>
          <span class="admin-status">(${escapeHtml(inc.actionTaken)} in ${escapeHtml(inc.room)})</span>
          ${inc.excerpt ? `<span style="color:#cbd5e1;font-size:.82rem;">"${escapeHtml(inc.excerpt)}"</span>` : ''}
        `;

        const btns = document.createElement('div');
        btns.style.cssText = 'display:flex;gap:4px;flex-wrap:wrap;';
        if (inc.status === 'open') {
          const muteBtn = document.createElement('button');
          muteBtn.type = 'button';
          muteBtn.className = 'btn btn-sm btn-ghost';
          muteBtn.textContent = 'Mute 10m';
          muteBtn.onclick = () => {
            applyMute(inc.target, 600000, `Moderator mute (${inc.category})`);
            logAction('MUTE_10M', inc.target, inc.category);
            setMsg(`🔇 Muted ${inc.target} for 10 minutes.`);
          };

          const banBtn = document.createElement('button');
          banBtn.type = 'button';
          banBtn.className = 'btn btn-sm btn-danger';
          banBtn.textContent = 'Ban';
          banBtn.onclick = () => {
            setBanned(inc.target, true, `Safety: ${inc.category}`);
            updateSafetyIncidentStatus(inc.id, 'resolved', session.username);
            if (inc.source === 'cloud') resolveSafetyIncident(inc.id, 'resolved', session.username);
            logAction('BAN', inc.target, inc.category);
            setMsg(`⛔ Banned ${inc.target}.`);
            renderSafetyPanel();
          };

          const resBtn = document.createElement('button');
          resBtn.type = 'button';
          resBtn.className = 'btn btn-sm btn-play';
          resBtn.textContent = 'Resolve';
          resBtn.onclick = async () => {
            updateSafetyIncidentStatus(inc.id, 'resolved', session.username);
            if (inc.source === 'cloud') await resolveSafetyIncident(inc.id, 'resolved', session.username);
            renderSafetyPanel();
          };

          btns.append(muteBtn, banBtn, resBtn);
        } else {
          const badge = document.createElement('span');
          badge.className = 'admin-status';
          badge.textContent = `✓ ${inc.status}`;
          btns.appendChild(badge);
        }

        row.append(info, btns);
        listEl.appendChild(row);
      });
    }

    if ($('am-safety-refresh')) {
      $('am-safety-refresh').onclick = () => renderSafetyPanel();
    }

    $('am-log-clear').onclick = () => {
      localStorage.removeItem('bv_mod_log');
      renderLog();
      setMsg('Action log cleared.');
    };
  }
}

// Game Settings Modal (Realism + Password Check/Change)
if (session) {
  const stModal = $('settings-modal');
  const stBtns = [...document.querySelectorAll('#st-realism-btns button')];
  const stDesc = $('st-realism-desc');
  const juiceBtns = [...document.querySelectorAll('#st-juice-btns button')];
  const juiceDesc = $('st-juice-desc');

  function renderRealismUI() {
    const cur = getRealism();
    stBtns.forEach((b) => {
      const active = b.dataset.realism === cur;
      b.classList.toggle('btn-play', active);
      b.classList.toggle('btn-ghost', !active);
    });
    stDesc.textContent = REALISM_PRESETS[cur]?.desc || '';
  }

  function renderJuiceUI() {
    const cur = getJuiceLevel();
    juiceBtns.forEach((b) => {
      const active = b.dataset.juice === cur;
      b.classList.toggle('btn-play', active);
      b.classList.toggle('btn-ghost', !active);
    });
    if (juiceDesc) juiceDesc.textContent = JUICE_PRESETS[cur]?.desc || '';
  }

  function renderAudioUI() {
    const m = getMuted();
    const v = Math.round(getVolume() * 100);
    if ($('st-mute-btn')) {
      $('st-mute-btn').textContent = m ? '🔇 Muted' : '🔊 Sound';
      $('st-mute-btn').classList.toggle('danger', m);
      $('st-mute-btn').classList.toggle('btn-ghost', !m);
    }
    if ($('st-vol-slider')) $('st-vol-slider').value = String(v);
    if ($('st-vol-val')) $('st-vol-val').textContent = `${v}%`;
  }

  function renderRetroUI() {
    const macOn = isMacThemeEnabled();
    const phosOn = isPhosphorEnabled();
    if ($('st-mac-toggle')) {
      $('st-mac-toggle').textContent = macOn ? '🖥️ Classic Mac 1984: ON' : '🖥️ Classic Mac 1984: OFF';
      $('st-mac-toggle').classList.toggle('btn-play', macOn);
      $('st-mac-toggle').classList.toggle('btn-ghost', !macOn);
    }
    if ($('st-phosphor-toggle')) {
      $('st-phosphor-toggle').textContent = phosOn ? '📺 CRT Phosphor: ON' : '📺 CRT Phosphor: OFF';
      $('st-phosphor-toggle').classList.toggle('btn-play', phosOn);
      $('st-phosphor-toggle').classList.toggle('btn-ghost', !phosOn);
    }
  }

  $('btn-settings-open').onclick = () => {
    renderRealismUI();
    renderJuiceUI();
    renderAudioUI();
    renderRetroUI();
    const isGuest = !!(session.guest || session.isGuest || /^Guest_/i.test(session.username || ''));
    if ($('st-password-section')) $('st-password-section').hidden = isGuest;
    if ($('st-guest-cta')) $('st-guest-cta').hidden = !isGuest;
    $('st-check-msg').textContent = '';
    $('st-change-msg').textContent = '';
    if ($('st-check-pass')) $('st-check-pass').value = '';
    if ($('st-cur-pass')) $('st-cur-pass').value = '';
    if ($('st-new-pass')) $('st-new-pass').value = '';
    stModal.hidden = false;
  };
  if ($('st-mac-toggle')) {
    $('st-mac-toggle').onclick = () => {
      const next = !isMacThemeEnabled();
      setMacThemeEnabled(next, { boot: next });
      if (next) discoverSecret('mac_1984', { username: session.username });
      renderRetroUI();
    };
  }
  if ($('st-phosphor-toggle')) {
    $('st-phosphor-toggle').onclick = () => {
      setPhosphorEnabled(!isPhosphorEnabled());
      renderRetroUI();
    };
  }
  if ($('st-guest-logout')) $('st-guest-logout').onclick = signOut;
  $('st-close').onclick = () => { stModal.hidden = true; };
  stModal.addEventListener('click', (e) => { if (e.target === stModal) stModal.hidden = true; });

  stBtns.forEach((b) => {
    b.onclick = () => {
      setRealism(b.dataset.realism);
      renderRealismUI();
    };
  });

  juiceBtns.forEach((b) => {
    b.onclick = () => {
      setJuiceLevel(b.dataset.juice);
      renderJuiceUI();
      sfx.click();
      hapticPattern('tap');
    };
  });

  if ($('st-mute-btn')) {
    $('st-mute-btn').onclick = () => {
      setMuted(!getMuted());
      renderAudioUI();
      sfx.click();
    };
  }
  if ($('st-vol-slider')) {
    $('st-vol-slider').oninput = (e) => {
      const pct = Number(e.target.value);
      setVolume(pct / 100);
      if (pct > 0 && getMuted()) setMuted(false);
      renderAudioUI();
    };
  }

  $('st-toggle-eye').onclick = () => {
    const inp = $('st-check-pass');
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    $('st-toggle-eye').setAttribute('aria-pressed', String(show));
    $('st-toggle-eye').textContent = show ? '🙈' : '👁️';
  };

  $('st-check-form').onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('st-check-submit');
    const msg = $('st-check-msg');
    if (btn) btn.disabled = true;
    try {
      const res = await verifyAccountPassword(session.username, $('st-check-pass').value);
      msg.style.color = res.ok ? '#4ade80' : '#f87171';
      msg.textContent = (res.ok ? '✅ ' : '❌ ') + res.reason;
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  $('st-change-form').onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('st-change-submit');
    const msg = $('st-change-msg');
    if (btn) btn.disabled = true;
    try {
      await changeAccountPassword(session.username, $('st-cur-pass').value, $('st-new-pass').value);
      msg.style.color = '#4ade80';
      msg.textContent = '✅ Password updated!';
      $('st-cur-pass').value = '';
      $('st-new-pass').value = '';
    } catch (err) {
      msg.style.color = '#f87171';
      msg.textContent = '❌ ' + (err.message || 'Could not update password.');
    } finally {
      if (btn) btn.disabled = false;
    }
  };
}

// Tier 1 Hub UI: Micro-SFX, Start Here banner, and Discover Category Tabs + Search
document.addEventListener('click', (e) => {
  if (e.target.closest('button, .btn, [data-cat]')) hubSfx.click();
});

const startHereBanner = $('start-here-banner');
const startHereClose = $('start-here-close');
if (startHereBanner) {
  if (localStorage.getItem('bv_start_here_dismissed') === '1') {
    startHereBanner.hidden = true;
  }
  if (startHereClose) {
    startHereClose.addEventListener('click', () => {
      startHereBanner.hidden = true;
      localStorage.setItem('bv_start_here_dismissed', '1');
    });
  }
}

(() => {
  const catButtons = [...document.querySelectorAll('#discover [data-cat]')].filter(
    (el) => el.tagName === 'BUTTON' || el.getAttribute('role') === 'tab',
  );
  const searchInput = $('discover-search');
  const cards = [...document.querySelectorAll('#discover .game-card')];
  if (!cards.length) return;
  const totalWorlds = Math.max(cards.length, WORLDS_CATALOG.length);
  const allTab = catButtons.find((b) => b.dataset.cat === 'all');
  if (allTab) allTab.textContent = `All (${cards.length})`;
  if (searchInput) searchInput.placeholder = `Search ${cards.length} experiences… (Press /)`;
  const worldCountBadge = $('world-count-badge');
  if (worldCountBadge) {
    worldCountBadge.textContent = `${totalWorlds} Worlds Online`;
  } else {
    const statusPill = document.querySelector('.world-status-pill');
    if (statusPill) {
      statusPill.innerHTML = `<span class="live-dot"></span>${totalWorlds} Worlds Online • v2.0`;
      statusPill.title = `All ${totalWorlds} Worlds Online`;
    }
  }
  const mdDiscoverLink = document.querySelector('.md-nav a[data-nav-sec="discover"]');
  if (mdDiscoverLink && /Experiences/i.test(mdDiscoverLink.textContent)) {
    mdDiscoverLink.textContent = `🎮 ${cards.length} Experiences`;
  }
  document.querySelectorAll('[data-world-count]').forEach((el) => {
    el.textContent = String(totalWorlds);
  });
  let activeCat = 'all';
  let activeGenre = 'all';

  // Keyboard shortcut: Ctrl+K / Cmd+K opens Universal Command Palette; "/" focuses experience search; Escape closes modals
  const cmdModal = $('cmd-palette-modal');
  const cmdInput = $('cmd-search-input');
  const cmdList = $('cmd-results-list');
  const cmdChipBtns = Array.from(document.querySelectorAll('#cmd-palette-modal .cmd-chips button'));
  const CMD_ITEMS = [
    ...WORLDS_CATALOG.map((w) => ({
      id: w.id,
      icon: w.icon,
      title: w.title,
      sub: w.sub,
      tag: w.badge || w.cat,
      tags: (w.tags || []).join(' '),
      cat: w.cat,
      genre: w.genre,
      href: w.href,
      isWorld: true,
    })),
    { icon: '💬', title: 'Live Community Plaza', sub: 'Chat, add friends & challenge online players', tag: 'Hub Section', section: 'friends' },
    { icon: '🏆', title: 'Global Leaderboards', sub: 'Live cloud rankings across all DashBlox modes', tag: 'Hub Section', section: 'leaderboards' },
    { icon: '🏅', title: 'Badge & Trophy Vault', sub: 'View unlocked achievements & milestone rings', tag: 'Hub Section', section: 'trophies' },
    { icon: '🛍️', title: 'Marketplace & Daily Drops', sub: 'Equip hats, pets, wings, weapons & auras', tag: 'Hub Section', section: 'marketplace' },
    { icon: '🎒', title: 'My Locker & Wardrobe', sub: 'Equip your owned gear, skins, hats & wings', tag: 'Hub Section', section: 'locker' },
    { icon: '🎨', title: '3D Avatar Studio', sub: 'Customize your 3D voxel rig & save outfit presets', tag: 'Hub Section', section: 'avatar' },
    { icon: '🎡', title: 'Spin Daily Prize Wheel', sub: 'Win bonus DashBitz & rare game tokens', tag: 'Quick Action', action: () => $('btn-open-wheel')?.click() },
    { icon: '🎁', title: 'Invite Friends & Earn DashBitz', sub: '+150 DB, +75 XP, Rare Token & exclusive Galaxy Fox pet!', tag: 'Quick Action', action: () => window.openDashBloxInviteModal?.() },
    { icon: '🎲', title: 'Surprise Me! (Random World)', sub: 'Jump straight into a random DashBlox experience', tag: 'Quick Action', action: () => $('btn-surprise')?.click() },
    { icon: '⚙️', title: '3D Realism & Account Settings', sub: 'Configure graphics quality & account security', tag: 'Quick Action', action: () => $('btn-settings-open')?.click() },
    { icon: '📋', title: 'Patch Notes & Release Timeline (v2.0)', sub: 'See every new world and design system upgrade', tag: 'Page', href: 'changelog.html' },
    { icon: '💡', title: 'Private Suggestions', sub: 'Send ideas & feedback privately to Blitz (Owner)', tag: 'Page', href: 'suggestions.html' },
  ];
  CMD_ITEMS.forEach((it) => {
    it.searchBlob = `${it.title} ${it.sub} ${it.tag} ${it.tags || ''}`.toLowerCase();
  });
  let cmdIndex = 0;
  let cmdCat = 'all';
  let cmdFiltered = CMD_ITEMS;
  let cmdReturnFocusEl = null;

  function matchesCmdCat(it, cat) {
    if (!cat || cat === 'all') return true;
    if (cat === 'recent') return Boolean(it.isRecent);
    if (cat === '3d') return Boolean(it.isWorld && (it.cat === '3d' || it.genre === 'worlds' || it.tags?.includes('3d')));
    if (cat === 'arcade') return Boolean(it.isWorld && (it.cat === 'arcade' || it.genre === 'arcade'));
    if (cat === 'multiplayer') return Boolean(it.isWorld && (it.cat === 'multiplayer' || it.tags?.includes('multiplayer')));
    if (cat === 'actions') return !it.isWorld;
    return true;
  }

  function setCmdCat(nextCat) {
    cmdCat = nextCat || 'all';
    cmdChipBtns.forEach((b) => {
      const val = b.dataset.cmdCat || b.dataset.cat || b.dataset.filter || 'all';
      const on = val === cmdCat;
      b.classList.toggle('active', on);
      if (b.hasAttribute('aria-selected')) b.setAttribute('aria-selected', String(on));
    });
    cmdIndex = 0;
    renderCmdList();
  }

  cmdChipBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      hubSfx.click();
      setCmdCat(btn.dataset.cmdCat || btn.dataset.cat || btn.dataset.filter || 'all');
      cmdInput?.focus();
    });
  });

  function closeCmdPalette() {
    if (cmdModal && !cmdModal.hidden) {
      cmdModal.hidden = true;
      cmdInput?.removeAttribute('aria-activedescendant');
      const target = cmdReturnFocusEl;
      cmdReturnFocusEl = null;
      if (target && typeof target.focus === 'function' && target.isConnected) {
        target.focus();
      }
    }
  }

  function triggerCmdItem(item) {
    if (!item) return;
    hubSfx.click();
    hapticPattern?.([8]);
    closeCmdPalette();
    if (item.action) {
      item.action();
    } else if (item.section) {
      setActiveNavSection(item.section);
      $(item.section)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (item.href) {
      if (session && item.isWorld) {
        recordWorldPlayed(session.username, item.id || item.title, item.title, item.href);
        pushRecentWorld(item.id || item.title, item.title, item.href);
      }
      location.href = item.href;
    }
  }

  function updateCmdActive() {
    if (!cmdList) return;
    const rows = cmdList.querySelectorAll('.cmd-item');
    let activeId = '';
    rows.forEach((el, i) => {
      const on = i === cmdIndex;
      el.classList.toggle('is-active', on);
      el.setAttribute('aria-selected', String(on));
      if (on && el.id) activeId = el.id;
    });
    if (cmdInput) {
      if (activeId) cmdInput.setAttribute('aria-activedescendant', activeId);
      else cmdInput.removeAttribute('aria-activedescendant');
    }
    rows[cmdIndex]?.scrollIntoView({ block: 'nearest' });
  }

  function appendCmdItems(items, startIdx) {
    items.forEach((it, offset) => {
      const idx = startIdx + offset;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `cmd-item-${idx}`;
      btn.className = 'cmd-item' + (idx === cmdIndex ? ' is-active' : '');
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(idx === cmdIndex));
      btn.innerHTML = `
        <div class="cmd-item-left">
          <span class="cmd-item-ico">${escapeHtml(it.icon)}</span>
          <div class="cmd-item-meta">
            <span class="cmd-item-title">${escapeHtml(it.title)}</span>
            <span class="cmd-item-sub">${escapeHtml(it.sub)}</span>
          </div>
        </div>
        <div class="cmd-item-right">
          <span class="cmd-item-tag">${escapeHtml(it.tag)}</span>
          <kbd class="cmd-enter-badge" aria-hidden="true">↵</kbd>
        </div>
      `;
      btn.addEventListener('mouseenter', () => {
        if (cmdIndex !== idx) {
          cmdIndex = idx;
          updateCmdActive();
        }
      });
      btn.addEventListener('click', () => triggerCmdItem(it));
      cmdList.appendChild(btn);
    });
  }

  function renderCmdList() {
    if (!cmdList) return;
    const q = (cmdInput?.value || '').trim().toLowerCase();
    const recentItems = getRecentWorlds().map((w) => {
      const meta = getWorldByHref(w.href);
      return {
        id: w.id || meta?.id || w.href,
        icon: w.icon || meta?.icon || '🕹️',
        title: w.label || meta?.title || 'Recent World',
        sub: meta?.sub || 'Recently played world',
        tag: 'Recent',
        tags: (meta?.tags || []).join(' '),
        cat: meta?.cat,
        genre: meta?.genre,
        href: w.href,
        isWorld: true,
        isRecent: true,
      };
    });

    cmdList.innerHTML = '';

    if (!q && cmdCat === 'recent') {
      cmdFiltered = recentItems;
      if (!cmdFiltered.length) {
        cmdList.innerHTML = '<div style="padding:18px;text-align:center;color:var(--muted);">No recent worlds played yet — launch any world to pin it here!</div>';
        return;
      }
      if (cmdIndex >= cmdFiltered.length) cmdIndex = 0;
      const lbl = document.createElement('div');
      lbl.className = 'cmd-group-label';
      lbl.textContent = 'Recent Worlds';
      cmdList.appendChild(lbl);
      appendCmdItems(recentItems, 0);
      updateCmdActive();
      return;
    }

    if (!q && cmdCat === 'all') {
      const recentHrefs = new Set(recentItems.map((r) => r.href));
      const restItems = CMD_ITEMS.filter((it) => !it.href || !recentHrefs.has(it.href));
      cmdFiltered = [...recentItems, ...restItems];
      if (cmdIndex >= cmdFiltered.length) cmdIndex = 0;
      if (recentItems.length) {
        const recentLbl = document.createElement('div');
        recentLbl.className = 'cmd-group-label';
        recentLbl.textContent = 'Recent Worlds';
        cmdList.appendChild(recentLbl);
        appendCmdItems(recentItems, 0);
      }
      const restLbl = document.createElement('div');
      restLbl.className = 'cmd-group-label';
      restLbl.textContent = recentItems.length ? 'All Worlds & Commands' : 'Quick Jump';
      cmdList.appendChild(restLbl);
      appendCmdItems(restItems, recentItems.length);
      updateCmdActive();
      return;
    }

    const basePool = cmdCat === 'recent' ? recentItems : CMD_ITEMS;
    cmdFiltered = basePool.filter((it) => {
      const catOk = cmdCat === 'recent' ? true : matchesCmdCat(it, cmdCat);
      if (!catOk) return false;
      if (!q) return true;
      const blob = it.searchBlob || `${it.title} ${it.sub} ${it.tag} ${it.tags || ''}`.toLowerCase();
      return blob.includes(q);
    });

    if (cmdIndex >= cmdFiltered.length) cmdIndex = 0;
    if (!cmdFiltered.length) {
      cmdInput?.removeAttribute('aria-activedescendant');
      cmdList.innerHTML = '<div style="padding:18px;text-align:center;color:var(--muted);">No matching worlds or commands found.</div>';
      return;
    }
    appendCmdItems(cmdFiltered, 0);
    updateCmdActive();
  }

  function openCmdPalette() {
    if (!cmdModal) return;
    hubSfx.click();
    if (document.activeElement instanceof HTMLElement && !cmdModal.contains(document.activeElement)) {
      cmdReturnFocusEl = document.activeElement;
    }
    cmdModal.hidden = false;
    cmdIndex = 0;
    if (cmdInput) cmdInput.value = '';
    setCmdCat('all');
    setTimeout(() => cmdInput?.focus(), 20);
  }

  if ($('btn-cmd-open')) $('btn-cmd-open').addEventListener('click', openCmdPalette);
  if ($('btn-dock-cmd')) $('btn-dock-cmd').addEventListener('click', openCmdPalette);
  if ($('btn-cmd-close')) $('btn-cmd-close').addEventListener('click', closeCmdPalette);
  if (cmdModal) {
    cmdModal.addEventListener('click', (e) => {
      if (e.target === cmdModal) closeCmdPalette();
    });
  }
  if (cmdInput) {
    cmdInput.addEventListener('input', () => {
      cmdIndex = 0;
      renderCmdList();
    });
    cmdInput.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (cmdFiltered.length) {
          hubSfx.click();
          cmdIndex = (cmdIndex + 1) % cmdFiltered.length;
          updateCmdActive();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (cmdFiltered.length) {
          hubSfx.click();
          cmdIndex = (cmdIndex - 1 + cmdFiltered.length) % cmdFiltered.length;
          updateCmdActive();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        triggerCmdItem(cmdFiltered[cmdIndex]);
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (cmdModal && !cmdModal.hidden) closeCmdPalette();
      else openCmdPalette();
      return;
    }
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    const isInput = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable;
    if (e.key === '/' && !isInput && !e.ctrlKey && !e.metaKey && searchInput) {
      e.preventDefault();
      hubSfx.click();
      searchInput.focus();
      searchInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (e.key === 'Escape') {
      if (document.activeElement === searchInput && searchInput.value) {
        clearTimeout(discoverSearchTimer);
        searchInput.value = '';
        applyDiscoverFilter();
      }
      const navMoreDetailsEl = $('nav-more-details');
      if (navMoreDetailsEl?.open) {
        const focusInsideMore = navMoreDetailsEl.contains(document.activeElement);
        navMoreDetailsEl.open = false;
        $('btn-nav-more')?.setAttribute('aria-expanded', 'false');
        if (focusInsideMore) $('btn-nav-more')?.focus();
      }
      const userMenuDetailsEl = $('user-menu-details');
      if (userMenuDetailsEl?.open) {
        const focusInsideUser = userMenuDetailsEl.contains(document.activeElement);
        userMenuDetailsEl.open = false;
        $('btn-user-menu')?.setAttribute('aria-expanded', 'false');
        if (focusInsideUser) $('btn-user-menu')?.focus();
      }
      if (cmdModal && !cmdModal.hidden) {
        closeCmdPalette();
      }
      const drawerEl = $('mobile-nav-drawer');
      if (drawerEl && !drawerEl.hidden) {
        closeMobileDrawer();
      }
      ['friend-modal', 'item-modal', 'wheel-modal', 'tokens-modal', 'invite-modal', 'admin-modal', 'settings-modal', 'bg-theme-modal'].forEach((id) => {
        const m = $(id);
        if (m && !m.hidden) m.hidden = true;
      });
    }
  });

  const genreWrap = $('genre-filters');
  if (genreWrap) {
    const genres = [
      { id: 'all', label: '✨ All Genres' },
      { id: 'worlds', label: '🌍 3D Worlds' },
      { id: 'cozy', label: '🐾 Cozy & Tycoon' },
      { id: 'action', label: '⚔️ Action' },
      { id: 'arcade', label: '🕹️ Arcade' },
      { id: 'brainy', label: '🧠 Brainy' },
    ];
    if (!genreWrap.querySelector('[data-genre]')) {
      const surprise = genreWrap.querySelector('#btn-surprise');
      genres.forEach((g) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'pill-btn' + (g.id === 'all' ? ' active' : '');
        b.dataset.genre = g.id;
        b.textContent = g.label;
        if (surprise) genreWrap.insertBefore(b, surprise);
        else genreWrap.appendChild(b);
      });
    }
    genreWrap.querySelectorAll('[data-genre]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeGenre = btn.dataset.genre || 'all';
        genreWrap.querySelectorAll('[data-genre]').forEach((b) => b.classList.toggle('active', b === btn));
        applyDiscoverFilter();
      });
    });
  }

  // Favorite Experiences Pinning & Cached Card Metadata
  let discoverSearchTimer = 0;
  let closeMobileDrawer = () => {
    const drawerEl = $('mobile-nav-drawer');
    if (drawerEl) drawerEl.hidden = true;
    document.body.classList.remove('drawer-open');
    $('btn-mobile-drawer-open')?.setAttribute('aria-expanded', 'false');
    $('btn-dock-menu')?.setAttribute('aria-expanded', 'false');
    $('btn-dock-menu')?.classList.remove('active');
  };
  const cardMeta = cards.map((card) => {
    const link = card.querySelector('a[href]');
    const href = link?.getAttribute('href') || '';
    const world = getWorldByHref(href);
    const title = card.querySelector('h3')?.textContent?.trim() || world?.title || '';
    const cat = card.dataset.cat || world?.cat || 'all';
    const genre = card.dataset.genre || world?.genre || 'all';
    const key = link?.id || title;
    const searchable = `${card.textContent} ${card.dataset.title || ''} ${(world?.tags || []).join(' ')} ${world?.sub || ''}`.toLowerCase();
    return { card, thumb: card.querySelector('.thumb'), link, href, world, title, cat, genre, key, searchable, favBtn: null };
  });
  const favStorageKey = 'bv_fav_worlds_' + (session?.username || 'guest');
  function getFavWorlds() {
    try {
      return new Set(JSON.parse(localStorage.getItem(favStorageKey) || '[]'));
    } catch {
      return new Set();
    }
  }
  function saveFavWorlds(set) {
    localStorage.setItem(favStorageKey, JSON.stringify([...set]));
  }
  function syncFavUI() {
    const favs = getFavWorlds();
    if ($('fav-count-pill')) {
      $('fav-count-pill').classList.add('tab-count');
      $('fav-count-pill').textContent = String(favs.size);
    }
    cardMeta.forEach((m) => {
      const btn = m.favBtn;
      if (btn) {
        const isFav = favs.has(m.key);
        btn.classList.toggle('is-fav', isFav);
        btn.textContent = isFav ? '★' : '☆';
        btn.title = isFav ? 'Remove from Favorites' : 'Pin to Favorites';
        btn.setAttribute('aria-pressed', String(isFav));
      }
    });
    updateCategoryCounts();
  }
  cardMeta.forEach((m) => {
    if (m.thumb && m.key && !m.thumb.querySelector('.fav-pin-btn')) {
      const pinBtn = document.createElement('button');
      pinBtn.type = 'button';
      pinBtn.className = 'fav-pin-btn';
      pinBtn.setAttribute('aria-label', `Toggle Favorite for ${m.title || 'World'}`);
      pinBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        hubSfx.equip();
        hapticPattern?.([8]);
        const favs = getFavWorlds();
        if (favs.has(m.key)) {
          favs.delete(m.key);
        } else {
          favs.add(m.key);
          showHubToast('Pinned to Favorites!', `${m.title || 'World'} added to your ⭐ Favorites tab.`, '⭐');
        }
        saveFavWorlds(favs);
        syncFavUI();
        applyDiscoverFilter();
      });
      m.thumb.appendChild(pinBtn);
      m.favBtn = pinBtn;
    } else if (m.thumb) {
      m.favBtn = m.thumb.querySelector('.fav-pin-btn');
    }
  });
  syncFavUI();

  function matchesUnifiedCat(targetCat, card, world, cat, genre) {
    if (targetCat === 'all') return true;
    if (targetCat === 'fav') return false; // handled separately
    if (cat === targetCat) return true;
    if (targetCat === 'multiplayer') return Boolean(world?.tags?.includes('multiplayer'));
    if (targetCat === '2p') return Boolean(world?.tags?.some((t) => ['2p', '2 player', 'co-op', '1v1'].includes(t)));
    if (targetCat === 'cards' || targetCat === 'brainy') {
      return cat === 'cards' || cat === 'single' || genre === 'brainy' || Boolean(world?.tags?.includes('cards') || world?.tags?.includes('brainy'));
    }
    if (targetCat === 'edu') return cat === 'edu' || Boolean(world?.tags?.includes('education'));
    if (targetCat === '3d') return cat === '3d' || genre === 'worlds';
    if (targetCat === 'arena') return cat === 'arena' || genre === 'action';
    if (targetCat === 'cozy') return genre === 'cozy';
    return genre === targetCat;
  }

  function updateCategoryCounts() {
    const favs = getFavWorlds();
    catButtons.forEach((btn) => {
      const targetCat = btn.dataset.cat || 'all';
      let count = 0;
      if (targetCat === 'fav') {
        for (let i = 0; i < cardMeta.length; i += 1) {
          if (favs.has(cardMeta[i].key)) count += 1;
        }
      } else {
        for (let i = 0; i < cardMeta.length; i += 1) {
          const m = cardMeta[i];
          if (matchesUnifiedCat(targetCat, m.card, m.world, m.cat, m.genre)) count += 1;
        }
      }
      let badge = btn.querySelector('.tab-count') || (targetCat === 'fav' ? $('fav-count-pill') : null);
      if (!badge) {
        if (targetCat === 'all') {
          btn.childNodes.forEach((n) => {
            if (n.nodeType === 3) n.textContent = n.textContent.replace(/\s*\(\d+\)\s*$/, ' ');
          });
        }
        badge = document.createElement('span');
        badge.className = 'tab-count';
        btn.appendChild(badge);
      } else {
        badge.classList.add('tab-count');
      }
      badge.textContent = String(count);
    });
  }

  function applyDiscoverFilter({ animate = false } = {}) {
    const q = (searchInput?.value || '').trim().toLowerCase();
    const favs = getFavWorlds();
    let visibleCount = 0;
    const revealedCards = [];
    for (let i = 0; i < cardMeta.length; i += 1) {
      const m = cardMeta[i];
      const catMatch = activeCat === 'fav' ? favs.has(m.key) : matchesUnifiedCat(activeCat, m.card, m.world, m.cat, m.genre);
      const genreMatch = activeGenre === 'all'
        ? true
        : activeGenre === 'new'
          ? (m.cat === 'new' || !!m.card.querySelector('.badge')?.textContent?.toUpperCase().includes('NEW'))
          : activeGenre === 'multiplayer'
            ? (m.cat === 'multiplayer' || m.genre === 'multiplayer' || !!m.card.querySelector('.badge')?.textContent?.toUpperCase().includes('MP'))
            : (m.genre === activeGenre || m.cat === activeGenre);
      const textMatch = !q || m.searchable.includes(q);
      const show = catMatch && genreMatch && textMatch;
      m.card.hidden = !show;
      if (show) {
        visibleCount += 1;
        if (animate) {
          m.card.classList.remove('card-reveal');
          revealedCards.push(m.card);
        }
      } else {
        m.card.classList.remove('card-reveal');
      }
    }
    if (animate && revealedCards.length) {
      requestAnimationFrame(() => {
        revealedCards.forEach((card, idx) => {
          card.style.setProperty('--reveal-delay', `${Math.min(idx, 12) * 18}ms`);
          card.classList.add('card-reveal');
        });
      });
    }
    const emptyEl = $('discover-empty');
    if (emptyEl) emptyEl.hidden = visibleCount > 0;
  }

  const discoverSortSel = $('discover-sort');
  if (discoverSortSel) {
    discoverSortSel.addEventListener('change', () => {
      hubSfx.click();
      const mode = discoverSortSel.value || 'featured';
      const grid = $('discover-grid');
      const emptyEl = $('discover-empty');
      if (!grid) return;
      const pt = session ? getLocalPlaytime(session.username) : null;
      const byGame = pt?.byGame || {};
      const sorted = [...cardMeta].sort((a, b) => {
        if (mode === 'az') {
          const ta = a.card.querySelector('h3')?.textContent || '';
          const tb = b.card.querySelector('h3')?.textContent || '';
          return ta.localeCompare(tb);
        }
        if (mode === 'new') {
          const na = a.card.querySelector('.badge')?.textContent?.toUpperCase().includes('NEW') ? 1 : 0;
          const nb = b.card.querySelector('.badge')?.textContent?.toUpperCase().includes('NEW') ? 1 : 0;
          if (nb !== na) return nb - na;
        }
        if (mode === 'played') {
          const pa = byGame[a.card.dataset.worldId] || 0;
          const pb = byGame[b.card.dataset.worldId] || 0;
          if (pb !== pa) return pb - pa;
        }
        return Number(a.card.dataset.order || 0) - Number(b.card.dataset.order || 0);
      });
      const frag = document.createDocumentFragment();
      sorted.forEach((m) => frag.appendChild(m.card));
      if (emptyEl) grid.insertBefore(frag, emptyEl);
      else grid.appendChild(frag);
      applyDiscoverFilter({ animate: true });
    });
  }

  catButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      hubSfx.click();
      activeCat = btn.dataset.cat || 'all';
      catButtons.forEach((b) => {
        const on = b === btn;
        b.classList.toggle('active', on);
        if (b.hasAttribute('aria-selected')) b.setAttribute('aria-selected', String(on));
      });
      applyDiscoverFilter({ animate: true });
    });
  });

  const clearFiltersBtn = $('btn-clear-filters');
  if (clearFiltersBtn) {
    clearFiltersBtn.addEventListener('click', () => {
      hubSfx.click();
      clearTimeout(discoverSearchTimer);
      activeCat = 'all';
      activeGenre = 'all';
      if (searchInput) searchInput.value = '';
      catButtons.forEach((b) => {
        const on = b.dataset.cat === 'all';
        b.classList.toggle('active', on);
        if (b.hasAttribute('aria-selected')) b.setAttribute('aria-selected', String(on));
      });
      if (genreWrap) {
        genreWrap.querySelectorAll('[data-genre]').forEach((b) => {
          b.classList.toggle('active', b.dataset.genre === 'all');
        });
      }
      applyDiscoverFilter({ animate: true });
    });
  }

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      clearTimeout(discoverSearchTimer);
      discoverSearchTimer = setTimeout(() => applyDiscoverFilter({ animate: false }), 80);
    });
  }

  const surpriseBtn = $('btn-surprise');
  if (surpriseBtn) {
    surpriseBtn.addEventListener('click', () => {
      hubSfx.click();
      hapticPattern?.('tap');
      const visible = cards.filter((c) => !c.hidden);
      const pool = visible.length ? visible : cards;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      const link = pick?.querySelector('a[href]');
      if (link) {
        const label = pick.querySelector('h3')?.textContent?.trim() || 'Random World';
        const href = link.getAttribute('href');
        if (session) {
          recordWorldPlayed(session.username, link.id || label, label, href);
          pushRecentWorld(link.id || label, label, href);
        }
        location.href = href;
      }
    });
  }

  const emptySurpriseBtn = $('btn-empty-surprise');
  if (emptySurpriseBtn && surpriseBtn) {
    emptySurpriseBtn.addEventListener('click', () => surpriseBtn.click());
  }

  cards.forEach((card) => {
    const link = card.querySelector('a[href]');
    if (!link) return;
    link.addEventListener('click', () => {
      if (!session) return;
      const label = card.querySelector('h3')?.textContent?.trim() || 'DashBlox World';
      const href = link.getAttribute('href');
      recordWorldPlayed(session.username, link.id || label, label, href);
      pushRecentWorld(link.id || label, label, href);
    });
  });

  if (session) {
    const newly = checkAutoBadges(session.username);
    newly.forEach((b) => showHubToast(`Badge Unlocked: ${b.name}!`, b.desc, b.icon));
  }

  function renderBadgeVault() {
    const grid = $('badge-vault-grid');
    if (!grid || !session) return;
    const all = [...BUILTIN_BADGES, ...getCustomBadges()];
    const unlockedIds = new Set(getUnlockedBadges(session.username));
    const unlockedCount = all.filter((b) => unlockedIds.has(b.id)).length;
    const pct = all.length ? Math.round((unlockedCount / all.length) * 100) : 0;
    const countEl = $('badge-vault-count');
    const barEl = $('badge-vault-bar');
    if (countEl) countEl.textContent = `${unlockedCount} / ${all.length} Unlocked`;
    if (barEl) barEl.style.width = `${pct}%`;

    // Sync Stitch Sidebar Badge Vault SVG Ring Progress Widget
    if ($('badge-ring-count')) $('badge-ring-count').textContent = `${unlockedCount} / ${all.length} Unlocked`;
    if ($('badge-ring-pct')) $('badge-ring-pct').textContent = `${pct}%`;
    if ($('badge-ring-circle')) {
      const circumference = 88;
      const offset = circumference - (pct / 100) * circumference;
      $('badge-ring-circle').setAttribute('stroke-dashoffset', String(offset.toFixed(1)));
    }
    if ($('badge-ring-title')) {
      $('badge-ring-title').textContent =
        pct >= 100 ? 'Grandmaster Collector' :
        pct >= 60 ? 'Voxel Champion' :
        pct >= 25 ? 'Rising Adventurer' : 'Explorer Novice';
    }

    grid.innerHTML = '';
    all.forEach((b) => {
      const isUnlocked = unlockedIds.has(b.id);
      const card = document.createElement('article');
      card.className = `badge-card ${isUnlocked ? 'unlocked' : 'locked'}`;
      card.style.setProperty('--badge-col', b.color || '#facc15');
      card.innerHTML = `
        <div class="badge-pedestal">${b.icon || '🏅'}</div>
        <div class="badge-meta">
          <div class="badge-title-row">
            <span class="badge-name">${b.name}</span>
            <span class="badge-state">${isUnlocked ? '✓ Earned' : 'Locked'}</span>
          </div>
          <div class="badge-desc">${b.desc || 'Special DashBlox achievement'}</div>
        </div>
      `;
      grid.appendChild(card);
    });
  }
  renderBadgeVault();
  window.addEventListener('focus', renderBadgeVault);

  document.querySelectorAll('[data-emote]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const emote = btn.dataset.emote;
      const prev = $('avatar-preview');
      if (prev) {
        prev.classList.remove('emote-wave', 'emote-cheer', 'emote-spin');
        void prev.offsetWidth;
        prev.classList.add('emote-' + emote);
        setTimeout(() => prev.classList.remove('emote-' + emote), 900);
      }
      hubSfx.equip();
    });
  });

  // Stitch Mobile Slide-Out Drawer & Dock Menu wiring
  const mobileDrawer = $('mobile-nav-drawer');
  const openDrawerBtn = $('btn-mobile-drawer-open');
  const dockMenuBtn = $('btn-dock-menu');
  const closeDrawerBtn = $('btn-mobile-drawer-close');
  const drawerBackdrop = $('mobile-drawer-backdrop');
  if (mobileDrawer && (openDrawerBtn || dockMenuBtn)) {
    let drawerReturnFocusEl = null;
    const getDrawerFocusables = () =>
      [...mobileDrawer.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(
        (el) => !el.hidden && el.offsetParent !== null,
      );
    closeMobileDrawer = (restoreFocus = true) => {
      const wasOpen = !mobileDrawer.hidden;
      mobileDrawer.hidden = true;
      document.body.classList.remove('drawer-open');
      openDrawerBtn?.setAttribute('aria-expanded', 'false');
      dockMenuBtn?.setAttribute('aria-expanded', 'false');
      dockMenuBtn?.classList.remove('active');
      const target = drawerReturnFocusEl;
      drawerReturnFocusEl = null;
      if (wasOpen && restoreFocus && target && typeof target.focus === 'function' && target.isConnected) {
        target.focus();
      }
    };
    const openDrawer = () => {
      hubSfx.click();
      hapticPattern?.([8]);
      if (document.activeElement instanceof HTMLElement && !mobileDrawer.contains(document.activeElement)) {
        drawerReturnFocusEl = document.activeElement;
      }
      mobileDrawer.hidden = false;
      document.body.classList.add('drawer-open');
      openDrawerBtn?.setAttribute('aria-expanded', 'true');
      dockMenuBtn?.setAttribute('aria-expanded', 'true');
      dockMenuBtn?.classList.add('active');
      requestAnimationFrame(() => {
        (closeDrawerBtn || getDrawerFocusables()[0])?.focus();
      });
    };
    mobileDrawer.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab' || mobileDrawer.hidden) return;
      const focusables = getDrawerFocusables();
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    });
    if (openDrawerBtn) openDrawerBtn.addEventListener('click', openDrawer);
    if (dockMenuBtn) dockMenuBtn.addEventListener('click', openDrawer);
    if (closeDrawerBtn) closeDrawerBtn.addEventListener('click', () => { hubSfx.click(); closeMobileDrawer(); });
    if (drawerBackdrop) drawerBackdrop.addEventListener('click', () => closeMobileDrawer());
    mobileDrawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => closeMobileDrawer(false));
    });
    const drawerActions = [
      ['md-btn-cmd', () => openCmdPalette()],
      ['md-btn-invite', () => (window.openDashBloxInviteModal ? window.openDashBloxInviteModal() : $('btn-open-invite')?.click())],
      ['md-btn-wheel', () => $('btn-open-wheel')?.click()],
      ['md-btn-settings', () => $('btn-settings-open')?.click()],
      ['md-btn-logout', () => signOut()],
    ];
    drawerActions.forEach(([id, fn]) => {
      const btn = $(id);
      if (btn) {
        btn.addEventListener('click', () => {
          hubSfx.click();
          closeMobileDrawer(false);
          fn();
        });
      }
    });
  }
})();

function showCopyFallback(label, text) {
  let box = $('hub-copy-fallback');
  if (!box) {
    box = document.createElement('div');
    box.id = 'hub-copy-fallback';
    box.style.cssText = 'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:9999;display:flex;align-items:center;gap:8px;padding:10px 14px;border-radius:14px;background:rgba(15,23,42,0.96);border:1.5px solid rgba(56,189,248,0.45);box-shadow:0 12px 32px rgba(0,0,0,0.55);color:#f8fafc;max-width:92vw;';
    const lbl = document.createElement('span');
    lbl.id = 'hub-copy-fallback-lbl';
    lbl.style.cssText = 'font-size:0.82rem;font-weight:600;white-space:nowrap;';
    const inp = document.createElement('input');
    inp.id = 'hub-copy-fallback-inp';
    inp.readOnly = true;
    inp.style.cssText = 'background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.2);border-radius:8px;padding:6px 10px;color:#fff;font-size:0.82rem;min-width:180px;max-width:46vw;';
    inp.addEventListener('focus', () => inp.select());
    const cls = document.createElement('button');
    cls.type = 'button';
    cls.className = 'btn btn-ghost btn-sm';
    cls.textContent = '✕';
    cls.addEventListener('click', () => { box.hidden = true; });
    box.append(lbl, inp, cls);
    document.body.appendChild(box);
  }
  $('hub-copy-fallback-lbl').textContent = label;
  const inp = $('hub-copy-fallback-inp');
  inp.value = text;
  box.hidden = false;
  inp.focus();
  inp.select();
}

// Tier 3: Invite Link & Global Leaderboards
(() => {
  const inviteBtn = $('btn-copy-invite');
  if (inviteBtn && session) {
    inviteBtn.addEventListener('click', async () => {
      const inviteUrl = getReferralLink(session.username);
      try {
        await navigator.clipboard.writeText(inviteUrl);
        const prev = inviteBtn.textContent;
        inviteBtn.textContent = '✓ Invite Link Copied!';
        showHubToast('Personal Invite Link Copied!', 'Share it for +150 DashBitz & +1 Rare Token per friend!', '🎁');
        setTimeout(() => { inviteBtn.textContent = prev; }, 2200);
      } catch {
        showCopyFallback('Copy invite:', inviteUrl);
      }
    });
  }

  const MODE_META = {
    obby: { href: 'play.html', unit: 'pts', timePrimary: true },
    labyrinth: { href: 'labyrinth.html', unit: 's' },
    ruins: { href: 'ruins.html', unit: 'pts' },
    tycoon: { href: 'tycoon.html', unit: 'cash' },
    planet: { href: 'planet.html', unit: 'cash' },
    adoption: { href: 'adoption.html', unit: 'pts' },
    rivals: { href: 'rivals.html', unit: 'pts' },
    merge: { href: 'merge.html', unit: 'pts' },
    race: { href: 'race.html', unit: 'pts', showTime: true },
    drive: { href: 'drive.html', unit: 'pts', showTime: true },
    runner: { href: 'runner.html', unit: 'pts' },
    galaga: { href: 'galaga.html', unit: 'pts' },
    pacman: { href: 'pacman.html', unit: 'pts' },
    brickbreaker: { href: 'brickbreaker.html', unit: 'pts' },
    geodash: { href: 'geodash.html', unit: '%' },
    flappy: { href: 'flappy.html', unit: 'pts' },
    brawl: { href: 'brawl.html', unit: 'pts' },
    oregon: { href: 'oregon.html', unit: 'pts' },
    solitaire: { href: 'solitaire.html', unit: 'pts', showTime: true },
    poker: { href: 'poker.html', unit: 'DB' },
    education: { href: 'education.html', unit: 'pts' },
    td: { href: 'td.html', unit: 'pts' },
    uno: { href: 'uno.html', unit: 'pts' },
    tetris: { href: 'tetris.html', unit: 'pts' },
    boggle: { href: 'boggle.html', unit: 'pts' },
    grandma: { href: 'grandma.html', unit: 'pts' },
    bendit: { href: 'bendit.html', unit: 'pts' },
    skate: { href: 'skate.html', unit: 'pts' },
    doom: { href: 'doom.html', unit: 'pts' },
    rps: { href: 'rps.html', unit: 'wins' },
    duckhunt: { href: 'duckhunt.html', unit: 'pts' },
    undertale: { href: 'undertale.html', unit: 'pts' },
    streetkings: { href: 'fighter.html', unit: 'wins' },
    invaders: { href: 'invaders.html', unit: 'pts' },
    pinball: { href: 'pinball.html', unit: 'pts' },
    othello: { href: 'othello.html', unit: 'pts' },
    forest: { href: 'forest.html', unit: '🌙' },
    dave: { href: 'dave.html', unit: 'pts' },
    crownfall: { href: 'crownfall.html', unit: 'pts' },
    paperboy: { href: 'paperboy.html', unit: 'pts' },
    beatblox: { href: 'beatblox.html', unit: 'pts' },
    ctf: { href: 'ctf.html', unit: 'pts' },
    battle2p: { href: 'battle2p.html', unit: 'pts' },
    trembling: { href: 'trembling.html', unit: 'pts' },
    // Sunset Pool Lounge (pool) temporarily held until blockverse/pool.html is committed/pushed.
  };

  function formatLbValue(mode, row) {
    const meta = MODE_META[mode] || { unit: 'pts' };
    if (meta.timePrimary && typeof row.best_time === 'number' && row.best_time > 0) {
      return `⏱️ ${row.best_time.toFixed(1)}s`;
    }
    const pts = Number(row.score || 0).toLocaleString();
    if (meta.showTime && typeof row.best_time === 'number' && row.best_time > 0) {
      return `${pts} ${meta.unit} • ${row.best_time.toFixed(1)}s`;
    }
    return `${pts} ${meta.unit}`;
  }

  const lbMode = $('leaderboard-mode');
  const lbList = $('leaderboard-list');
  const lbPodium = $('leaderboard-podium');
  const lbRankPill = $('lb-your-rank');
  const lbPlayBtn = $('btn-lb-play');
  const lbRefreshBtn = $('btn-lb-refresh');
  const lbPills = $('lb-mode-pills');

  if (lbMode && lbList) {
    async function renderLeaderboard() {
      const mode = lbMode.value || 'obby';
      const meta = MODE_META[mode] || { href: 'play.html', unit: 'pts' };
      if (lbPlayBtn) lbPlayBtn.href = meta.href;
      if (lbPills) {
        lbPills.querySelectorAll('[data-lb-mode]').forEach((b) => {
          b.classList.toggle('active', b.dataset.lbMode === mode);
        });
      }

      lbList.innerHTML = isSupabaseOffline()
        ? '<li class="lb-empty">Offline Mode — Local Scores</li>'
        : '<li class="lb-empty">Loading live cloud rankings…</li>';
      if (lbPodium) lbPodium.innerHTML = '';
      const rows = await fetchLeaderboard(mode, 15);
      lbList.innerHTML = '';

      if (!rows.length) {
        if (mode === 'obby') {
          let localBest = 0;
          try { localBest = Number(localStorage.getItem('bv_best_' + session?.username) || 0); } catch { localBest = 0; }
          if (lbRankPill) lbRankPill.textContent = 'Rank: #1 (Local)';
          const li = document.createElement('li');
          li.className = 'lb-row is-you';
          const nameEl = document.createElement('span');
          nameEl.textContent = `🥇 #1 ${session?.displayName || session?.username || 'You'} (You)`;
          const valEl = document.createElement('strong');
          valEl.textContent = localBest > 0 ? `${localBest.toFixed(1)}s` : 'No runs yet';
          li.append(nameEl, valEl);
          lbList.appendChild(li);
          return;
        }
        if (lbRankPill) lbRankPill.textContent = 'Rank: —';
        const li = document.createElement('li');
        li.className = 'lb-empty';
        li.textContent = 'No scores yet — play a round to set the #1 record!';
        lbList.appendChild(li);
        return;
      }

      const myUser = String(session?.username || '').toLowerCase();
      let myRank = 0;

      // Render Top 3 Podium Cards
      if (lbPodium) {
        rows.slice(0, 3).forEach((r, idx) => {
          const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉';
          const card = document.createElement('div');
          card.className = `lb-podium-card rank-${idx + 1}`;
          const name = r.display_name || r.username || 'Player';
          const isYou = myUser && String(r.username || name).toLowerCase() === myUser;
          const col = safeColor(r.avatar_color);
          card.innerHTML = `
            <span class="lb-podium-medal">${medal}</span>
            <span class="lb-avatar-dot" style="background:${col}">${escapeHtml((name[0] || '?').toUpperCase())}</span>
            <div class="lb-podium-info">
              <div class="lb-podium-name">${escapeHtml(name)}${isYou ? ' (You)' : ''}</div>
              <div class="lb-podium-score">${escapeHtml(formatLbValue(mode, r))}</div>
            </div>
          `;
          lbPodium.appendChild(card);
        });
      }

      rows.forEach((r, i) => {
        const name = r.display_name || r.username || 'Player';
        const isYou = myUser && String(r.username || name).toLowerCase() === myUser;
        if (isYou && !myRank) myRank = i + 1;
        const val = formatLbValue(mode, r);

        const li = document.createElement('li');
        li.className = 'lb-row' + (isYou ? ' is-you' : '');

        const left = document.createElement('div');
        left.className = 'lb-hub-left';

        const rankBadge = document.createElement('span');
        rankBadge.className = 'lb-rank' + (i === 0 ? ' top1' : i === 1 ? ' top2' : i === 2 ? ' top3' : '');
        rankBadge.textContent = i === 0 ? '🥇 1' : i === 1 ? '🥈 2' : i === 2 ? '🥉 3' : `#${i + 1}`;

        const avDot = document.createElement('span');
        avDot.className = 'lb-avatar-dot';
        avDot.style.background = r.avatar_color || '#00b4ff';
        avDot.textContent = (name[0] || '?').toUpperCase();

        const nameEl = document.createElement('span');
        nameEl.textContent = `${name}${isYou ? ' (You)' : ''}`;

        left.append(rankBadge, avDot, nameEl);

        const valEl = document.createElement('strong');
        valEl.textContent = val;

        li.append(left, valEl);
        lbList.appendChild(li);
      });

      if (lbRankPill) {
        lbRankPill.textContent = myRank ? `Your Rank: #${myRank}` : 'Unranked — Play now!';
      }
    // Sync Top Worlds Sidebar Widget with live leaderboard #1 records
    if (rows[0]) {
      const hrefMap = {
        obby: 'play.html',
        ruins: 'ruins.html',
        merge: 'merge.html',
        drive: 'drive.html',
        galaga: 'galaga.html',
      };
      const targetHref = hrefMap[mode];
      if (targetHref) {
        const tagEl = document.querySelector(`.lb-teaser-row[href="${targetHref}"] .lbt-tag`);
        if (tagEl) tagEl.textContent = `${formatLbValue(mode, rows[0])} (${rows[0].display_name || rows[0].username})`;
      }
    }
    }

    lbMode.addEventListener('change', renderLeaderboard);
    if (lbRefreshBtn) lbRefreshBtn.addEventListener('click', renderLeaderboard);
    if (lbPills) {
      lbPills.querySelectorAll('[data-lb-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          lbMode.value = btn.dataset.lbMode || 'obby';
          renderLeaderboard();
        });
      });
    }
    renderLeaderboard();
  }
})();

// Viral Invite & Referral Rewards Hub Controller
(() => {
  if (!session) return;
  capturePendingReferral();

  const modal = $('invite-modal');
  const closeBtn = $('inv-close');
  const openBtns = [$('btn-open-invite'), $('ib-open-btn')].filter(Boolean);
  const linkInput = $('inv-link-input');
  const copyLinkBtn = $('inv-copy-link');
  const copyCodeBtn = $('inv-copy-code');
  const nativeShareBtn = $('inv-native-share');
  const feedbackEl = $('inv-share-feedback');
  const ibCopyBtn = $('ib-copy-btn');

  let refSummary = getReferralState(session.username);

  function setShareFeedback(msg) {
    if (!feedbackEl) return;
    feedbackEl.textContent = msg;
    setTimeout(() => {
      if (feedbackEl.textContent === msg) feedbackEl.textContent = '';
    }, 3000);
  }

  function getInviteUrl() {
    const base = getReferralLink(session.username);
    const world = $('inv-world-select')?.value || '';
    return world ? `${base}&next=${encodeURIComponent(world)}` : base;
  }

  function getShareMessage() {
    const worldSel = $('inv-world-select');
    const worldLabel = worldSel && worldSel.value ? worldSel.options[worldSel.selectedIndex]?.textContent?.trim() : 'DashBlox';
    return `Join me in ${worldLabel} on DashBlox! Use my invite link for +100 FREE DashBitz, +50 XP & a Free Token: ${getInviteUrl()}`;
  }

  async function copyText(text, okMsg) {
    try {
      await navigator.clipboard.writeText(text);
      setShareFeedback(okMsg);
      showHubToast(okMsg, 'Share with friends on Discord, SMS, or social!', '🎁');
    } catch {
      showCopyFallback('Copy & share:', text);
    }
  }

  function renderInviteModal() {
    const count = refSummary.referralCount || 0;
    const milestones = refSummary.milestones || [];
    const tierEarned = REFERRAL_TIERS
      .filter(t => milestones.includes(t.id))
      .reduce((sum, t) => sum + t.coins, 0);
    const totalEarned = count * 150 + tierEarned;

    if ($('inv-count')) $('inv-count').textContent = String(count);
    if ($('inv-earned')) $('inv-earned').textContent = `${totalEarned.toLocaleString()} DB`;
    const unlockedTier = [...REFERRAL_TIERS].reverse().find(t => count >= t.req);
    if ($('inv-tier-label')) $('inv-tier-label').textContent = unlockedTier ? `${unlockedTier.icon} ${unlockedTier.label}` : '🌱 Rookie';
    if ($('inv-secret-code-val')) $('inv-secret-code-val').textContent = session.username;
    if (linkInput) linkInput.value = getInviteUrl();

    const maxReq = REFERRAL_TIERS[REFERRAL_TIERS.length - 1].req;
    const nextTier = REFERRAL_TIERS.find(t => count < t.req);
    if ($('inv-next-goal')) {
      $('inv-next-goal').textContent = nextTier
        ? `Next goal: ${count}/${nextTier.req} (${nextTier.label})`
        : 'All 25+ invite milestones unlocked!';
    }
    if ($('inv-progress-fill')) {
      $('inv-progress-fill').style.width = `${Math.min(100, Math.round((count / maxReq) * 100))}%`;
    }

    const tiersEl = $('inv-tiers-list');
    if (tiersEl) {
      tiersEl.innerHTML = '';
      REFERRAL_TIERS.forEach(t => {
        const claimed = milestones.includes(t.id);
        const unlocked = count >= t.req;
        const card = document.createElement('div');
        card.className = `inv-tier-card${claimed ? ' claimed' : (unlocked ? ' unlocked' : '')}`;
        const rewText = t.itemName ? `+${t.coins} DB & ${t.itemName}` : `+${t.coins} DB & Badge`;
        card.innerHTML = `
          <div class="inv-tier-ico">${t.icon}</div>
          <div class="inv-tier-req">${t.req} ${t.req === 1 ? 'Invite' : 'Invites'}</div>
          <div class="inv-tier-name">${t.label}</div>
          <div class="inv-tier-rew">${rewText}</div>
          <button type="button" class="btn btn-sm ${claimed ? 'btn-ghost' : (unlocked ? 'btn-invite' : 'btn-ghost')}" ${claimed || !unlocked ? 'disabled' : ''}>
            ${claimed ? '✓ Claimed' : (unlocked ? 'Claim!' : `${count}/${t.req}`)}
          </button>
        `;
        const btn = card.querySelector('button');
        if (btn && unlocked && !claimed) {
          btn.onclick = async () => {
            btn.disabled = true;
            btn.textContent = 'Claiming…';
            const res = await claimReferralMilestone(session.username, t.id);
            if (!res.ok) {
              showHubToast('Could not claim', res.error || 'Try again', '⚠️');
              btn.disabled = false;
              btn.textContent = 'Claim!';
              return;
            }
            hubSfx?.buy?.();
            showHubToast(
              `${t.icon} ${t.label} Claimed!`,
              `+${res.coins} DashBitz${t.itemName ? ` + ${t.itemName}` : ''}!`,
              '🎉',
            );
            refSummary = await fetchReferralSummary(session.username);
            renderInviteModal();
            render();
          };
        }
        tiersEl.appendChild(card);
      });
    }

    const redeemWrap = $('inv-redeem-wrap');
    if (redeemWrap) {
      if (refSummary.referredBy || refSummary.referredById) {
        redeemWrap.innerHTML = `<div class="inv-redeem-head" style="margin-bottom:0"><strong>✅ Welcome Invite Bonus Claimed!</strong><span>Invited by @${escapeHtml(refSummary.referredBy || 'Friend')} (+100 DB &amp; +50 XP)</span></div>`;
      }
    }

    const squadEl = $('inv-squad-list');
    if (squadEl) {
      const refs = refSummary.referrals || [];
      if (!refs.length) {
        squadEl.innerHTML = '<p class="inv-empty">No friends joined via your link yet. Share your link above to earn +150 DB each!</p>';
      } else {
        squadEl.innerHTML = refs.map(r => `
          <div class="inv-list-row">
            <span>🤝 <strong>@${escapeHtml(r.referred_username)}</strong></span>
            <span style="color:#6ee7b7;font-weight:700">+${Number(r.referrer_bonus_coins) || 150} DB</span>
          </div>
        `).join('');
      }
    }

    const topEl = $('inv-top-list');
    if (topEl) {
      const top = refSummary.topInviters || [];
      if (!top.length) {
        topEl.innerHTML = '<p class="inv-empty">Be the first on the Top Inviters leaderboard!</p>';
      } else {
        topEl.innerHTML = top.map((u, idx) => `
          <div class="inv-list-row">
            <span>#${idx + 1} <strong>${escapeHtml(u.display_name || u.username)}</strong> <span style="opacity:.65">@${escapeHtml(u.username)}</span></span>
            <span style="color:#fde047;font-weight:700">${Number(u.referral_count) || 0} invites</span>
          </div>
        `).join('');
      }
    }
  }

  async function openInviteModal() {
    if (!modal) return;
    modal.hidden = false;
    renderInviteModal();
    refSummary = await fetchReferralSummary(session.username);
    // Auto-claim any newly unlocked milestones so players don't have to click Claim manually
    const count = refSummary.referralCount || 0;
    const claimed = refSummary.milestones || [];
    let autoClaimedAny = false;
    for (const t of REFERRAL_TIERS) {
      if (count >= t.req && !claimed.includes(t.id)) {
        const res = await claimReferralMilestone(session.username, t.id);
        if (res?.ok) {
          autoClaimedAny = true;
          hubSfx?.buy?.();
          showHubToast(
            `${t.icon} ${t.label} Unlocked!`,
            `+${res.coins} DashBitz${t.itemName ? ` + ${t.itemName}` : ''}!`,
            '🎉',
          );
        }
      }
    }
    if (autoClaimedAny) {
      refSummary = await fetchReferralSummary(session.username);
      render();
    }
    renderInviteModal();
  }

  window.openDashBloxInviteModal = openInviteModal;

  openBtns.forEach(b => b.addEventListener('click', openInviteModal));
  if (closeBtn && modal) {
    closeBtn.addEventListener('click', () => { modal.hidden = true; });
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.hidden = true; });
  }

  if (copyLinkBtn) copyLinkBtn.addEventListener('click', () => copyText(getInviteUrl(), '✓ Invite link copied!'));
  if ($('inv-secret-code-btn')) {
    $('inv-secret-code-btn').addEventListener('click', () => {
      hubSfx?.coin?.();
      copyText(session.username, `✓ Secret Code "${session.username}" copied!`);
    });
  }
  if ($('inv-world-select')) {
    $('inv-world-select').addEventListener('change', () => {
      if (linkInput) linkInput.value = getInviteUrl();
    });
  }
  if (ibCopyBtn) ibCopyBtn.addEventListener('click', () => copyText(getInviteUrl(), '✓ Invite link copied!'));
  if (copyCodeBtn) copyCodeBtn.addEventListener('click', () => copyText(session.username, `✓ Invite code "${session.username}" copied!`));
  if (nativeShareBtn) {
    nativeShareBtn.addEventListener('click', async () => {
      const msg = getShareMessage();
      if (navigator.share) {
        try {
          await navigator.share({ title: 'Join me on DashBlox!', text: msg, url: getInviteUrl() });
          setShareFeedback('✓ Shared!');
          return;
        } catch {
          // User cancelled or share unsupported — fall back to clipboard
        }
      }
      await copyText(msg, '✓ Share message + link copied!');
    });
  }

  const redeemForm = $('inv-redeem-form');
  if (redeemForm) {
    redeemForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = $('inv-redeem-input');
      const msgEl = $('inv-redeem-msg');
      const btn = $('inv-redeem-btn');
      const code = input?.value.trim() || '';
      if (!code) {
        if (msgEl) msgEl.textContent = 'Enter your friend\'s username first.';
        return;
      }
      if (btn) btn.disabled = true;
      const res = await claimReferralCode(session.username, code);
      if (btn) btn.disabled = false;
      if (!res.ok) {
        if (msgEl) {
          msgEl.style.color = '#fca5a5';
          msgEl.textContent = res.error || 'Could not redeem invite code.';
        }
        return;
      }
      hubSfx?.buy?.();
      showHubToast(
        `Welcome Bonus from @${res.referrer_username}!`,
        `+${res.bonus_coins || 100} DashBitz, +${res.bonus_xp || 50} XP & +1 Uncommon Token!`,
        '🎁',
      );
      refSummary = await fetchReferralSummary(session.username);
      renderInviteModal();
      render();
    });
  }

  // Celebrate welcome bonus if user just signed up via referral link
  try {
    const rawWelcome = localStorage.getItem('bv_welcome_bonus_toast');
    if (rawWelcome) {
      localStorage.removeItem('bv_welcome_bonus_toast');
      const wb = JSON.parse(rawWelcome);
      setTimeout(() => {
        showHubToast(
          `Welcome Bonus from @${wb.referrer}!`,
          `+${wb.coins || 100} DashBitz, +${wb.xp || 50} XP & +1 Uncommon Token unlocked!`,
          '🎁',
        );
      }, 650);
    }
  } catch {
    // Ignore
  }
})();

// Home Page Background Customizer & Live Canvas FX
(() => {
  const username = session?.username || 'guest';
  let currentBg = getHomeBg(username);

  // Replace inline-script canvas with a clean canvas so all 5 FX modes render without conflict
  let canvas = $('bg-squares-canvas');
  if (canvas && canvas.parentNode) {
    const fresh = document.createElement('canvas');
    fresh.id = 'bg-squares-canvas';
    fresh.setAttribute('aria-hidden', 'true');
    canvas.replaceWith(fresh);
    canvas = fresh;
  }
  const ctx = canvas ? canvas.getContext('2d') : null;
  const resizeCanvas = () => {
    if (!canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  };
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  const CELL = 24;
  const GAP = 4;
  const SQUARE_COLS = ['#22c55e', '#4ade80', '#38bdf8', '#a855f7', '#facc15', '#ec4899'];
  const trailMap = new Map();
  const particles = [];
  let rafId = 0;
  let lastT = performance.now();

  function seedParticles(mode) {
    particles.length = 0;
    if (!canvas || mode === 'squares' || mode === 'off') return;
    const count = mode === 'stars' ? 75 : mode === 'bubbles' ? 28 : 44;
    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * (canvas.width || 1200),
        y: Math.random() * (canvas.height || 800),
        r: mode === 'bubbles' ? (8 + Math.random() * 18) : (1.5 + Math.random() * 3.2),
        vx: (Math.random() - 0.5) * (mode === 'bubbles' ? 14 : 10),
        vy: mode === 'bubbles' ? -(18 + Math.random() * 26) : (mode === 'sparkles' ? -(8 + Math.random() * 16) : (Math.random() - 0.5) * 6),
        phase: Math.random() * Math.PI * 2,
        col: SQUARE_COLS[i % SQUARE_COLS.length],
      });
    }
  }

  function startFxLoop() {
    if (rafId || !ctx || document.hidden) return;
    if (currentBg.fx === 'off') {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    if (currentBg.fx === 'squares' && trailMap.size === 0) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    lastT = performance.now();
    rafId = requestAnimationFrame(tickFx);
  }

  function tickFx(now) {
    rafId = 0;
    if (!ctx || document.hidden) return;
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const fx = currentBg.fx || 'squares';
    if (fx === 'off') return;

    if (fx === 'squares') {
      for (const [k, v] of trailMap) {
        v.life -= dt * 0.45;
        if (v.life <= 0) { trailMap.delete(k); continue; }
        ctx.globalAlpha = v.life * v.a;
        ctx.fillStyle = v.col;
        const x = v.gx * CELL + GAP / 2;
        const y = v.gy * CELL + GAP / 2;
        const s = CELL - GAP;
        if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, s, s, 4); ctx.fill(); }
        else ctx.fillRect(x, y, s, s);
      }
      ctx.globalAlpha = 1;
      if (trailMap.size > 0) rafId = requestAnimationFrame(tickFx);
      return;
    }

    for (const p of particles) {
      p.phase += dt * 2.6;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y < -30) { p.y = h + 20; p.x = Math.random() * w; }
      if (p.y > h + 30) p.y = -20;
      if (p.x < -30) p.x = w + 20;
      if (p.x > w + 30) p.x = -20;

      const alpha = fx === 'stars'
        ? (0.3 + 0.65 * Math.abs(Math.sin(p.phase)))
        : fx === 'bubbles'
          ? 0.28
          : (0.25 + 0.75 * Math.abs(Math.sin(p.phase)));
      ctx.globalAlpha = alpha;

      if (fx === 'stars') {
        ctx.fillStyle = currentBg.dark ? '#f8fafc' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (fx === 'bubbles') {
        ctx.strokeStyle = currentBg.dark ? 'rgba(186,230,253,0.7)' : 'rgba(14,165,233,0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.stroke();
      } else if (fx === 'sparkles') {
        ctx.fillStyle = p.col;
        const s = p.r * 2.2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - s);
        ctx.lineTo(p.x + s * 0.35, p.y - s * 0.35);
        ctx.lineTo(p.x + s, p.y);
        ctx.lineTo(p.x + s * 0.35, p.y + s * 0.35);
        ctx.lineTo(p.x, p.y + s);
        ctx.lineTo(p.x - s * 0.35, p.y + s * 0.35);
        ctx.lineTo(p.x - s, p.y);
        ctx.lineTo(p.x - s * 0.35, p.y - s * 0.35);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    rafId = requestAnimationFrame(tickFx);
  }

  window.addEventListener('pointermove', (e) => {
    if (currentBg.fx !== 'squares' || !canvas) return;
    const gx = Math.floor(e.clientX / CELL);
    const gy = Math.floor(e.clientY / CELL);
    trailMap.set(`${gx},${gy}`, { gx, gy, col: SQUARE_COLS[(Math.random() * SQUARE_COLS.length) | 0], life: 1, a: 0.72 });
    if (Math.random() < 0.55) {
      const nx = gx + (Math.random() < 0.5 ? 1 : -1);
      const ny = gy + (Math.random() < 0.5 ? 1 : -1);
      trailMap.set(`${nx},${ny}`, { gx: nx, gy: ny, col: SQUARE_COLS[(Math.random() * SQUARE_COLS.length) | 0], life: 1, a: 0.42 });
    }
    startFxLoop();
  }, { passive: true });

  function applyHomeBg(cfg, persist = false) {
    currentBg = persist ? setHomeBg(username, cfg) : cfg;
    if (persist) {
      if (currentBg.id === 'mac1984') {
        setMacThemeEnabled(true, { boot: true });
        discoverSecret('mac_1984', { username });
      } else if (isMacThemeEnabled()) {
        setMacThemeEnabled(false, { boot: false });
      }
    }
    const grad = currentBg.id === 'navy'
      ? 'radial-gradient(1200px 600px at 10% -10%, #1d3a8a55, transparent), radial-gradient(900px 500px at 110% 10%, #7c3aed44, transparent), linear-gradient(180deg, #0b1020, #121a33)'
      : `linear-gradient(135deg, ${currentBg.c1}, ${currentBg.c2})`;
    document.documentElement.style.setProperty('--home-bg', grad);
    document.body.style.background = grad;
    document.body.classList.toggle('dark-home', currentBg.id === 'navy' ? true : !!currentBg.dark);
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    seedParticles(currentBg.fx);
    startFxLoop();
  }

  applyHomeBg(currentBg, false);
  const macHooks = {
    onClarusMoof: () => discoverSecret('clarus_moof', { username }),
    onPuzzleSolved: () => discoverSecret('andy_puzzle', { username }),
    onSadMac: () => discoverSecret('sad_mac_gag', { username }),
    onThemeChange: (on) => {
      if (!on) applyHomeBg(HOME_BG_PRESETS[0], true);
    },
  };
  applySavedMacTheme({ hooks: macHooks });

  const quipPill = $('hub-quip-pill');
  if (quipPill) {
    const QUIPS = [
      "💬 Pro Tip: Never ford the river in Dysentery Trail unless you brought 47 spare axles.",
      "🍐 Secret: Type '1984' anywhere on the Hub to boot Dad's PearMac 128K!",
      "🐮 Secret: Type 'moof' to summon Clarus the Dogcow from 1986.",
      "🃏 In NO U! Card Chaos, friendships are temporary—Wild +4 is forever.",
      "⚫ In Reversi '84, try Chaos Opening (🎲) for a brand-new tactical puzzle every match!",
      "⚽ In Bend It Like Jackson, nail 2 goals in a row to transform into Messi #10!",
      "🦆 Quack Attack Pro Tip: Don't miss, or the dog WILL laugh at you.",
      "🧪 SandBoxed: Chaos Lab — mixing lava and TNT is technically 'science'.",
    ];
    let qIdx = Math.floor(Math.random() * QUIPS.length);
    const renderQuip = () => { quipPill.textContent = QUIPS[qIdx]; };
    renderQuip();
    quipPill.addEventListener('click', () => {
      qIdx = (qIdx + 1) % QUIPS.length;
      hubSfx.click();
      renderQuip();
    });
  }

  const btnMacTheme = $('btn-mac-theme');
  if (btnMacTheme) {
    const syncMacBtn = () => {
      btnMacTheme.textContent = isMacThemeEnabled() ? '🖥️ Exit Classic Mac Mode' : '🖥️ Classic Mac 1984 Mode';
    };
    syncMacBtn();
    btnMacTheme.addEventListener('click', () => {
      const next = !isMacThemeEnabled();
      setMacThemeEnabled(next, { boot: next, hooks: macHooks });
      if (next) {
        discoverSecret('mac_1984', { username });
        showHubToast('Welcome to Macintosh!', '1984 Classic Mac Mode enabled.', '🖥️');
      } else {
        applyHomeBg(HOME_BG_PRESETS[0], true);
        showHubToast('Back to Modern DashBlox', 'Neon Voxel Arcade restored.', '🌌');
      }
      syncMacBtn();
      $('user-menu-details')?.removeAttribute('open');
    });
  }

  // Hydrate #bg-theme-modal
  const btnOpen = $('btn-bg-theme');
  const modal = $('bg-theme-modal');
  const presetGrid = $('bg-preset-grid');
  const c1Input = $('bg-c1');
  const c2Input = $('bg-c2');
  const btnApplyCustom = $('bg-apply-custom');
  const fxPills = $('bg-fx-pills');
  const btnReset = $('bg-theme-reset');
  const btnClose = $('bg-theme-close');
  const btnX = $('bg-theme-x');

  const FX_LABELS = {
    squares: '🟦 Squares',
    stars: '⭐ Stars',
    bubbles: '🫧 Bubbles',
    sparkles: '✨ Sparkles',
    off: '🚫 Off',
  };

  function renderThemeModal() {
    if (c1Input) c1Input.value = currentBg.c1;
    if (c2Input) c2Input.value = currentBg.c2;

    if (presetGrid) {
      presetGrid.innerHTML = '';
      HOME_BG_PRESETS.forEach((p) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'bg-preset-card' + (currentBg.id === p.id ? ' active' : '');
        card.style.background = `linear-gradient(135deg, ${p.c1}, ${p.c2})`;
        card.style.color = p.dark ? '#f8fafc' : '#0f172a';
        card.innerHTML = `<span class="bg-preset-icon">${p.icon}</span><span class="bg-preset-name">${p.name}</span>`;
        card.onclick = () => {
          applyHomeBg(p, true);
          hubSfx.equip();
          renderThemeModal();
          showHubToast('Theme Applied!', `${p.icon} ${p.name}`, p.icon);
        };
        presetGrid.appendChild(card);
      });
    }

    if (fxPills) {
      fxPills.innerHTML = '';
      HOME_BG_FX.forEach((fx) => {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = 'bg-fx-pill' + (currentBg.fx === fx ? ' active' : '');
        pill.textContent = FX_LABELS[fx] || fx;
        pill.onclick = () => {
          applyHomeBg({ ...currentBg, fx }, true);
          hubSfx.click();
          renderThemeModal();
        };
        fxPills.appendChild(pill);
      });
    }
  }

  if (btnOpen && modal) {
    btnOpen.onclick = () => {
      renderThemeModal();
      modal.hidden = false;
    };
  }
  if (btnClose && modal) {
    btnClose.onclick = () => { modal.hidden = true; };
  }
  if (btnX && modal) {
    btnX.onclick = () => { modal.hidden = true; };
  }
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.hidden = true;
    });
  }
  if (btnApplyCustom) {
    btnApplyCustom.onclick = () => {
      const c1 = c1Input?.value || currentBg.c1;
      const c2 = c2Input?.value || currentBg.c2;
      applyHomeBg({ id: 'custom', c1, c2, fx: currentBg.fx }, true);
      hubSfx.equip();
      renderThemeModal();
      showHubToast('Custom Gradient Saved!', 'Looking fresh!', '🎨');
    };
  }
  if (btnReset) {
    btnReset.onclick = () => {
      applyHomeBg(HOME_BG_PRESETS[0], true);
      hubSfx.click();
      renderThemeModal();
      showHubToast('Theme Reset', 'Back to DashBlox Navy.', '🌌');
    };
  }
})();

// Initialize Glitch Codex & Easter Egg Engine across the Hub
(() => {
  const footerBrand = document.querySelector('.hub-footer .brand');
  const syncCodexPill = () => {
    const uname = session?.username || 'guest';
    const found = getDiscoveredSecrets(uname).length;
    if (found <= 0 || !footerBrand) return;
    let pill = document.getElementById('hub-codex-pill');
    if (!pill) {
      pill = document.createElement('button');
      pill.id = 'hub-codex-pill';
      pill.type = 'button';
      pill.className = 'btn btn-sm';
      pill.style.cssText = 'margin-top:10px;background:rgba(250,204,21,0.14);border:1px solid rgba(250,204,21,0.45);color:#fde047;font-weight:700;font-size:0.78rem;';
      pill.addEventListener('click', () => openGlitchCodex(secretOpts));
      footerBrand.parentElement?.appendChild(pill);
    }
    pill.textContent = `🗝️ Glitch Codex (${found}/${SECRETS_REGISTRY.length})`;
  };

  const secretOpts = {
    onReward: () => {
      const el = document.getElementById('nav-coins') || document.getElementById('coin-count');
      if (el && session?.username) el.textContent = getCoins(session.username).toLocaleString();
      syncCodexPill();
    },
  };
  initSecrets(secretOpts);
  mountDoNotPressButton(secretOpts);
  if (footerBrand) bindSevenTapTrigger(footerBrand, secretOpts);
  const mdCoinPill = document.getElementById('md-coin-count')?.parentElement;
  if (mdCoinPill) bindBlackMarketTrigger(mdCoinPill, secretOpts);
  syncCodexPill();
})();
