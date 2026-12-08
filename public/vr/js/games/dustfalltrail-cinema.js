// Dustfall Trail — cinematic presentation for the Masterpiece upgrade.
// Original Dustfall code only. Learns the *techniques* of the VoxelRush
// Masterpiece games (Sunline Drive, Mossveil) without copying their code,
// characters, art or names:
//  - graphics tiers auto/high/medium/low with software-renderer detection
//    and per-tier pixel-ratio caps (Sunline/Mossveil pattern)
//  - warm filmic tone on the shared shell's renderer, per-chapter exposure
//  - cinematic title screen, letterbox chapter title cards, vignette
//  - settings menu (graphics, volume, music, voice), records screen
//    (chapters, choices, endings found — ??? for endings not found yet)
//  - photo mode (hide the HUD, letterbox, filters, zoom, save a picture)
//
// What this module deliberately does NOT do: the shared shell (vr.js)
// owns the renderer, scene and animation loop, and the shell's Three.js
// subset (three-load.js) exports no post-processing passes and no
// ACESFilmicToneMapping constant, so a real EffectComposer/UnrealBloom
// pass cannot be built from Dustfall's own files. Tone mapping is
// applied numerically (ACES = 4 in three r187) when the renderer honours
// it, and everything else is done with lights, fog, emissive windows and
// CSS. For true bloom/DoF the shared shell would need to switch to
// three-hq-load.js (which IS in the repo at js/three-hq-load.js) —
// described for Shay in the PR. Mixing the HQ build's classes into the
// shell's subset-built scene would break, so this module does not try.
import { T } from '../vr.js?v=3';

const SETTINGS_KEY = 'voxelrush_dustfall_settings_v1';
export const ACES_FILMIC = 4; // three r187 ToneMapping constant (no named export in the subset build)

export function detectSoftwareRenderer() {
  try {
    const c = document.createElement('canvas');
    const g = c.getContext('webgl2') || c.getContext('webgl');
    const e = g && g.getExtension('WEBGL_debug_renderer_info');
    const r = e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL) || '') : '';
    return /swiftshader|llvmpipe|software|basic render/i.test(r);
  } catch (err) { return false; }
}

export function isCoarsePointer() {
  try { return !!(typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches); } catch (e) { return false; }
}

// Tier table, same shape as the Masterpiece games: pixel-ratio cap,
// shadows on/off, shadow map size, atmosphere density.
export const TIERS = {
  low: { pr: 1, shadows: false, shadowMap: 0, atmo: 0.5, label: 'Low' },
  medium: { pr: 1.5, shadows: true, shadowMap: 1024, atmo: 0.75, label: 'Medium' },
  high: { pr: 2, shadows: true, shadowMap: 2048, atmo: 1, label: 'High' },
};
export function resolveTier(setting) {
  if (setting === 'low' || setting === 'medium' || setting === 'high') return setting;
  // auto: software renderer -> low, touch -> medium, desktop -> high.
  if (detectSoftwareRenderer()) return 'low';
  return isCoarsePointer() ? 'medium' : 'high';
}

export function loadSettings() {
  const d = { gfx: 'auto', vol: 0.8, music: 0.5, voice: true };
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (s && typeof s === 'object') return Object.assign(d, s);
  } catch (e) { /* corrupted settings: defaults */ }
  return d;
}
export function saveSettings(s) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch (e) { /* storage blocked */ }
}

// Per-chapter exposure: golden chapters glow a little brighter, the
// storm and dusk chapters sit a touch darker.
export const EXPOSURE = { 1: 1.12, 2: 1.05, 3: 0.92, 4: 1.08, 5: 0.95, 6: 1.15 };

// Apply the tier to the shell's renderer. Every step is guarded: the
// headless test stub has a fake renderer, and older devices may not
// honour tone mapping at all. Returns a report of what actually applied.
export function applyRenderer(G, tierName, chapter) {
  const tier = TIERS[tierName] || TIERS.high;
  const report = { tier: tierName, pr: null, toneMapping: false, srgb: false, shadows: tier.shadows };
  const r = G && G.renderer;
  if (!r) return report;
  try {
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || (typeof devicePixelRatio !== 'undefined' ? devicePixelRatio : 1) || 1;
    const pr = Math.min(tier.pr, dpr);
    if (typeof r.setPixelRatio === 'function') { r.setPixelRatio(pr); report.pr = pr; }
  } catch (e) { /* pixel ratio not adjustable */ }
  try {
    if ('toneMapping' in r || r.toneMapping !== undefined) { r.toneMapping = ACES_FILMIC; report.toneMapping = r.toneMapping === ACES_FILMIC; }
    else { r.toneMapping = ACES_FILMIC; report.toneMapping = r.toneMapping === ACES_FILMIC; }
  } catch (e) { /* renderer ignores tone mapping */ }
  try {
    if (T && T.SRGBColorSpace && 'outputColorSpace' in r) { r.outputColorSpace = T.SRGBColorSpace; report.srgb = true; }
  } catch (e) { /* colour space not adjustable */ }
  try {
    if ('toneMappingExposure' in r || r.toneMappingExposure !== undefined) r.toneMappingExposure = EXPOSURE[chapter] || 1;
    else r.toneMappingExposure = EXPOSURE[chapter] || 1;
  } catch (e) { /* exposure not adjustable */ }
  try {
    if (r.shadowMap) {
      r.shadowMap.enabled = tier.shadows;
      if (tier.shadows) r.shadowMap.type = (T && T.PCFSoftShadowMap) || r.shadowMap.type;
    }
    if (G.sun && tier.shadows && tier.shadowMap && G.sun.shadow && G.sun.shadow.mapSize) {
      G.sun.shadow.mapSize.set(tier.shadowMap, tier.shadowMap);
      G.sun.castShadow = true;
    } else if (G.sun && !tier.shadows) {
      G.sun.castShadow = false;
    }
  } catch (e) { /* shadows not adjustable */ }
  return report;
}

const el = (tag, cls, html, parent) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  (parent || document.body).appendChild(e);
  return e;
};
const FILTERS = [
  ['Natural', 'none'],
  ['Golden hour', 'sepia(0.35) saturate(1.35) contrast(1.05)'],
  ['Dusk', 'hue-rotate(-18deg) saturate(1.2) brightness(0.92)'],
  ['Old photo', 'sepia(0.7) contrast(1.1) brightness(0.96)'],
];

// createCinema(G, hooks) — hooks: { getSave, getSettings, onSettings,
//   onVoiceToggle, getVoiceOn, openMenu }. Returns the cinema API.
export function createCinema(G, hooks) {
  const h = hooks || {};
  // ---- vignette: a soft dark edge over the 3D view, always on ----
  const vig = el('div', 'dt-vig', '', document.body);
  vig.id = 'dt-vig';
  // ---- letterbox bars for title cards, dialogue cinematics, photo mode ----
  const lbTop = el('div', 'dt-lb dt-lb-top', '', document.body);
  lbTop.id = 'dt-lb-top';
  const lbBot = el('div', 'dt-lb dt-lb-bot', '', document.body);
  lbBot.id = 'dt-lb-bot';
  // ---- chapter title card (Mossveil-style serif card, fades in/out) ----
  const card = el('div', 'dt-titlecard', '', document.body);
  card.id = 'dt-titlecard';
  card.innerHTML = '<div class="dt-tc-kicker" id="dt-tc-kicker"></div><div class="dt-tc-title" id="dt-tc-title"></div><div class="dt-tc-sub" id="dt-tc-sub"></div>';
  let cardTimer = null;
  function showTitleCard(chapter, timeLabel) {
    if (!chapter) return;
    document.getElementById('dt-tc-kicker').textContent = 'Chapter ' + chapter.n + ' of 6 · ' + (timeLabel || chapter.time || '');
    document.getElementById('dt-tc-title').textContent = chapter.title;
    document.getElementById('dt-tc-sub').textContent = chapter.intro || '';
    card.classList.add('on');
    setLetterbox(true);
    if (cardTimer) clearTimeout(cardTimer);
    cardTimer = setTimeout(() => { card.classList.remove('on'); setLetterbox(false); }, 3400);
  }
  function setLetterbox(on) {
    lbTop.classList.toggle('on', !!on);
    lbBot.classList.toggle('on', !!on);
  }
  // ---- photo mode ----
  let photo = null;
  let snapPending = false;
  let renderWrapped = false;
  function wrapRender() {
    if (renderWrapped || !G.renderer || typeof G.renderer.render !== 'function') return;
    renderWrapped = true;
    const orig = G.renderer.render.bind(G.renderer);
    G.renderer.render = (scene, camera) => {
      orig(scene, camera);
      if (snapPending) {
        snapPending = false;
        finishSnap();
      }
    };
  }
  function finishSnap() {
    try {
      const cv = G.renderer && G.renderer.domElement;
      if (!cv || typeof cv.toDataURL !== 'function') { if (h.toast) h.toast('Photo could not be saved on this device'); return; }
      const a = document.createElement('a');
      a.download = 'dustfall-trail-' + Date.now() + '.png';
      a.href = cv.toDataURL('image/png');
      if (a.click) a.click();
      if (h.toast) h.toast('Photo saved!');
    } catch (e) { if (h.toast) h.toast('Photo could not be saved on this device'); }
  }
  function setPhoto(on) {
    if (on && !photo) {
      photo = { filter: 0, zoom: 1 };
      wrapRender();
      document.body.classList.add('dt-photo');
      setLetterbox(true);
      const bar = document.getElementById('dt-photo');
      if (bar) bar.classList.remove('hide');
      if (h.onPhoto) h.onPhoto(true);
    } else if (!on && photo) {
      photo = null;
      document.body.classList.remove('dt-photo');
      setLetterbox(false);
      const bar = document.getElementById('dt-photo');
      if (bar) bar.classList.add('hide');
      const cv = G.renderer && G.renderer.domElement;
      if (cv && cv.style) cv.style.filter = '';
      if (h.onPhoto) h.onPhoto(false);
    }
    return !!photo;
  }
  function photoFilter() {
    if (!photo) return;
    photo.filter = (photo.filter + 1) % FILTERS.length;
    const cv = G.renderer && G.renderer.domElement;
    if (cv && cv.style) cv.style.filter = FILTERS[photo.filter][1];
    const b = document.getElementById('dt-photo-filter');
    if (b) b.textContent = 'Filter: ' + FILTERS[photo.filter][0];
  }
  function photoZoom(dir) {
    if (!photo || !h.zoomCamera) return;
    h.zoomCamera(dir < 0 ? 0.8 : 1.25);
  }
  function photoSnap() {
    if (!photo) return;
    wrapRender();
    // The shell renders right after update() each frame; wrapping
    // renderer.render captures the next presented frame for the download.
    snapPending = true;
  }

  // ---- settings + records overlays (built once, hidden until opened) ----
  function buildOverlays() {
    const s = h.getSettings ? h.getSettings() : loadSettings();
    // Settings overlay
    const st = el('div', 'dt-ov hide', '', document.body);
    st.id = 'dt-settings';
    st.innerHTML = '<div class="dt-card"><h2>Settings</h2>'
      + '<p class="dt-setrow"><span>Graphics</span><span id="dt-set-gfx"></span></p>'
      + '<p class="dt-setnote" id="dt-set-gfxnote"></p>'
      + '<p class="dt-setrow"><span>Sound volume</span><input type="range" id="dt-set-vol" min="0" max="1" step="0.05"></p>'
      + '<p class="dt-setrow"><span>Music volume</span><input type="range" id="dt-set-mus" min="0" max="1" step="0.05"></p>'
      + '<p class="dt-setrow"><span>Voice lines</span><button class="dt-btn" id="dt-set-voice"></button></p>'
      + '<p class="dt-setnote">Graphics applies right away — no reload needed. Low turns shadows off for older devices.</p>'
      + '<button class="dt-btn main" id="dt-set-back">Back</button></div>';
    const gfxWrap = document.getElementById('dt-set-gfx');
    const gfxBtns = {};
    ['auto', 'low', 'medium', 'high'].forEach(g => {
      const b = el('button', 'dt-seg', g[0].toUpperCase() + g.slice(1), gfxWrap);
      b.addEventListener('click', () => {
        s.gfx = g; saveSettings(s);
        Object.keys(gfxBtns).forEach(k => gfxBtns[k].classList.toggle('on', k === g));
        const tier = resolveTier(g);
        document.getElementById('dt-set-gfxnote').textContent = 'Now: ' + TIERS[tier].label + ' (pixel ratio up to ' + TIERS[tier].pr + '×, shadows ' + (TIERS[tier].shadows ? 'on' : 'off') + ').';
        if (h.onSettings) h.onSettings(s);
      });
      gfxBtns[g] = b;
    });
    const syncSettings = () => {
      Object.keys(gfxBtns).forEach(k => gfxBtns[k].classList.toggle('on', k === s.gfx));
      const tier = resolveTier(s.gfx);
      document.getElementById('dt-set-gfxnote').textContent = 'Now: ' + TIERS[tier].label + ' (pixel ratio up to ' + TIERS[tier].pr + '×, shadows ' + (TIERS[tier].shadows ? 'on' : 'off') + ').';
      const vol = document.getElementById('dt-set-vol');
      const mus = document.getElementById('dt-set-mus');
      if (vol) vol.value = s.vol;
      if (mus) mus.value = s.music;
      const vb = document.getElementById('dt-set-voice');
      if (vb) vb.textContent = (h.getVoiceOn ? h.getVoiceOn() : s.voice) ? 'Voice: on' : 'Voice: off';
    };
    const volEl = document.getElementById('dt-set-vol');
    if (volEl) volEl.addEventListener('input', e => { s.vol = +e.target.value; saveSettings(s); if (h.onSettings) h.onSettings(s); });
    const musEl = document.getElementById('dt-set-mus');
    if (musEl) musEl.addEventListener('input', e => { s.music = +e.target.value; saveSettings(s); if (h.onSettings) h.onSettings(s); });
    const voiceBtn = document.getElementById('dt-set-voice');
    if (voiceBtn) voiceBtn.addEventListener('click', () => { if (h.onVoiceToggle) h.onVoiceToggle(); syncSettings(); });
    document.getElementById('dt-set-back').addEventListener('click', () => { st.classList.add('hide'); if (h.onSettingsClose) h.onSettingsClose(); });
    // Records overlay ("My Journey")
    const rec = el('div', 'dt-ov hide', '', document.body);
    rec.id = 'dt-records';
    rec.innerHTML = '<div class="dt-card"><h2>My Journey</h2><p id="dt-rec-stats"></p><div id="dt-rec-endings"></div><p id="dt-rec-story" style="font-size:13px;color:#ffd23f"></p><button class="dt-btn main" id="dt-rec-back">Back</button></div>';
    document.getElementById('dt-rec-back').addEventListener('click', () => { rec.classList.add('hide'); if (h.onRecordsClose) h.onRecordsClose(); });
    // How-to overlay
    const how = el('div', 'dt-ov hide', '', document.body);
    how.id = 'dt-how';
    how.innerHTML = '<div class="dt-card"><h2>How to play</h2>'
      + '<p>Walk with WASD or the arrow keys, or the on-screen pad. Press E (or the TALK button) to speak to people and use things. Ride Comet with the same key when a chapter asks you to mount up.</p>'
      + '<p>Talk to everyone — your choices shape which of the three endings you reach. P takes a photo, V turns voice lines on or off, M mutes sound, Esc pauses.</p>'
      + '<p>Your progress saves at the end of every chapter, and your journey — chapters, choices and endings found — is kept on the My Journey screen.</p>'
      + '<button class="dt-btn main" id="dt-how-back">Back</button></div>';
    document.getElementById('dt-how-back').addEventListener('click', () => { how.classList.add('hide'); if (h.onHowClose) h.onHowClose(); });
    // Photo bar
    const pb = el('div', 'dt-photo-bar hide', '', document.body);
    pb.id = 'dt-photo';
    pb.innerHTML = '<button class="dt-btn" id="dt-photo-filter">Filter: Natural</button><button class="dt-btn" id="dt-photo-zin">Zoom +</button><button class="dt-btn" id="dt-photo-zout">Zoom −</button><button class="dt-btn main" id="dt-photo-snap">Save photo</button><button class="dt-btn" id="dt-photo-done">Done</button>';
    document.getElementById('dt-photo-filter').addEventListener('click', photoFilter);
    document.getElementById('dt-photo-zin').addEventListener('click', () => photoZoom(-1));
    document.getElementById('dt-photo-zout').addEventListener('click', () => photoZoom(1));
    document.getElementById('dt-photo-snap').addEventListener('click', photoSnap);
    document.getElementById('dt-photo-done').addEventListener('click', () => setPhoto(false));
    return { settingsEl: st, recordsEl: rec, howEl: how, syncSettings };
  }
  const overlays = buildOverlays();

  function openSettings() { overlays.syncSettings(); overlays.settingsEl.classList.remove('hide'); }
  function openRecords() {
    const S = h.getSave ? h.getSave() : {};
    const done = Object.keys(S.completed || {}).length;
    const secs = Math.round(S.playSeconds || 0);
    const mins = Math.floor(secs / 60);
    const stats = 'Chapters finished: ' + done + ' of 6 · Choices made: ' + (S.choicesMade || 0) + ' · Time on the trail: ' + (mins > 0 ? mins + ' min ' : '') + (secs % 60) + ' sec';
    document.getElementById('dt-rec-stats').textContent = stats;
    const ends = (h.getEndings && h.getEndings()) || [];
    const found = S.endings || {};
    const box = document.getElementById('dt-rec-endings');
    box.innerHTML = '';
    ends.forEach(e => {
      const got = !!found[e.id];
      const row = el('div', 'dt-endrow' + (got ? ' found' : ''), '', box);
      row.textContent = (got ? '★ ' : '☆ ') + (got ? e.title : '???') + ' — ' + e.hint;
    });
    const story = document.getElementById('dt-rec-story');
    if (story) story.textContent = h.storySoFar ? h.storySoFar() : '';
    overlays.recordsEl.classList.remove('hide');
  }
  function openHow() { overlays.howEl.classList.remove('hide'); }

  return {
    showTitleCard, setLetterbox, openSettings, openRecords, openHow,
    syncSettings: overlays.syncSettings,
    setPhoto, photoFilter, photoZoom, photoSnap,
    get photoMode() { return !!photo; },
    get tier() { return resolveTier((h.getSettings ? h.getSettings() : loadSettings()).gfx); },
  };
}
