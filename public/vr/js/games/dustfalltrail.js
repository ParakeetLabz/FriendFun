// Dustfall Trail — an original western story game for VoxelRush.
// Hero: Cole "Dusty" Reed, a drifter mail-rider. Six chapters, about
// 1.5 hours in total, with a save point at the end of every chapter.
// Dialogue is spoken with browser SpeechSynthesis (no audio files)
// and always shown as subtitles. All content is original, kid
// friendly, with no gore. Uses the shared shell (vr.js), orbit
// camera, player rig and shared models — no shared files are changed.
import { game, T } from '../vr.js?v=1';
import { buildPlayer, animatePlayer } from '../player.js?v=1';
import { orbitCam } from '../camera.js?v=1';
import { M } from '../models.js?v=1';
import { buildWorld, clearWorld } from './dustfalltrail-world.js?v=3';
import { VOICES, DIALOGUES, REACTIONS, CHATTER, endingFor, ENDINGS } from './dustfalltrail-story.js?v=3';
import { CHAPTERS, ENDING_HINT } from './dustfalltrail-chapters.js?v=3';
import { createTrailAudio } from './dustfalltrail-audio.js?v=3';
import { buildAtmosphere } from './dustfalltrail-fx.js?v=3';
import { createCinema, loadSettings, saveSettings, resolveTier, applyRenderer } from './dustfalltrail-cinema.js?v=3';

const SAVE_KEY = 'voxelrush_dustfall_save_v1';
const VOICE_KEY = 'voxelrush_dustfall_voice_v1';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const el = (tag, cls, html, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; (parent || document.body).appendChild(e); return e; };

function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (s && typeof s === 'object') return Object.assign({ chapter: 1, trustAda: 0, trustMerchant: 0, helpedKid: 0, trustHoarder: 0, savedWater: 0, choicesMade: 0, completed: {}, endings: {}, playSeconds: 0, unlocked: 1 }, s);
  } catch (e) { /* corrupted save: start fresh */ }
  return { chapter: 1, trustAda: 0, trustMerchant: 0, helpedKid: 0, trustHoarder: 0, savedWater: 0, choicesMade: 0, completed: {}, endings: {}, playSeconds: 0, unlocked: 1 };
}
let S = loadSave();
function saveGame() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* storage full/blocked: game still plays */ } }

// ---------- voice (SpeechSynthesis, text fallback) ----------
let voiceOn = localStorage.getItem(VOICE_KEY) !== '0';
let voicesLoaded = [];
function refreshVoices() { try { voicesLoaded = window.speechSynthesis ? speechSynthesis.getVoices() : []; } catch (e) { voicesLoaded = []; } }
if (typeof window !== 'undefined' && window.speechSynthesis) { refreshVoices(); speechSynthesis.onvoiceschanged = refreshVoices; }
// Each character keeps a stable voice of their own when the device has
// several English voices, so Ada never sounds like Marlowe.
const voicePick = {};
function pickVoiceFor(who) {
  const en = voicesLoaded.filter(x => /en[-_]/i.test(x.lang || ''));
  if (!en.length) return null;
  if (voicePick[who]) return voicePick[who];
  let h = 0;
  for (const c of who) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const named = en.filter(x => /google|natural|samantha|daniel|aria|guy|zira|jenny|ryan|sonia|libby|brian|emma/i.test(x.name || ''));
  const pool = named.length >= 3 ? named : en;
  const pick = pool[h % pool.length];
  voicePick[who] = pick;
  return pick;
}
function speak(who, text, onEnd) {
  if (!voiceOn || !window.speechSynthesis) { if (onEnd) setTimeout(onEnd, 0); return; }
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = VOICES[who] || VOICES.narrator;
    u.pitch = v.pitch; u.rate = v.rate; u.volume = 1;
    const pick = pickVoiceFor(who);
    if (pick) u.voice = pick;
    u.onend = () => { if (onEnd) onEnd(); };
    u.onerror = () => { if (onEnd) onEnd(); };
    speechSynthesis.speak(u);
  } catch (e) { if (onEnd) setTimeout(onEnd, 0); }
}
function stopVoice() { try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { /* no speech */ } }

// ---------- game state ----------
let G = null, cam = null, player = null, world = null;
let heading = 0, px = 0, pz = 0, moving = false, mounted = false, horseObj = null;
let chapter = null, taskIdx = 0, taskCount = 0, placedCount = 0;
let menuOpen = false, dlgOpen = false, introOpen = false, endOpen = false;
let collectibles = [], engineGroup = null, beacon = null, promptEl = null, objEl = null;
let curDialogue = null, curStep = 0, dlgDone = null;
const audio = createTrailAudio();
let atmo = null, lastHoof = 0;
const chatterIdx = {};
let settings = loadSettings();
let cinema = null, rendererReport = null, playAcc = 0, objWrap = null;
function applySettings() {
  audio.setVolume(settings.vol);
  audio.setMusicVol(settings.music);
  if (G) rendererReport = applyRenderer(G, resolveTier(settings.gfx), chapter ? chapter.n : 1);
  try { window.__dtRenderer = rendererReport; } catch (e) { /* no window */ }
}

function spot(id) { return (world && world.spots || []).find(s => s.id === id) || null; }
function npcPos(name) { const n = world && world.npcs && world.npcs[name]; return n ? { x: n.position.x, z: n.position.z } : (spot(name) || { x: 0, z: 0 }); }

function setObjective(text) { if (objEl) objEl.textContent = text; }
function toast(text) { if (G && G.fx) G.fx.pop(text, px, 2.5, pz, 0xffd23f); }

// ---------- dialogue ----------
// Reactions that a scene earns from earlier choices, e.g. Pip remembering
// how Cole saved him, or Marlowe remembering a kindness in chapter 2.
function reactionsFor(ch, key) {
  const out = [];
  for (const r of REACTIONS[ch + '-' + key] || []) {
    const val = S[r.flag];
    if (r.min != null ? (val || 0) >= r.min : !!val) out.push({ who: r.who, text: r.text });
  }
  return out;
}
// Open a slice of a chapter's dialogue, with any earned reactions first.
function openDialogue(ch, key, done) {
  showDialogue([...reactionsFor(ch, key), ...dialogueSlice(ch, key)], done);
}
function showDialogue(steps, done) {
  curDialogue = steps; curStep = 0; dlgDone = done || null; dlgOpen = true;
  const box = document.getElementById('dt-dlg'); box.classList.remove('hide');
  renderStep();
}
function renderStep() {
  const steps = curDialogue || [];
  if (curStep >= steps.length) { closeDialogue(); return; }
  const st = steps[curStep];
  const v = VOICES[st.who] || VOICES.narrator;
  document.getElementById('dt-who').textContent = v.label;
  document.getElementById('dt-text').textContent = st.text;
  const ch = document.getElementById('dt-choices'); ch.innerHTML = '';
  const cont = document.getElementById('dt-cont');
  if (st.choices && st.choices.length) {
    cont.style.display = 'none';
    st.choices.forEach(c => {
      const b = el('button', 'dt-choice', c.label, ch);
      b.addEventListener('click', () => {
        for (const [k, v] of Object.entries(c.set || {})) { S[k] = (typeof v === 'number') ? (S[k] || 0) + v : v; }
        S.choicesMade = (S.choicesMade || 0) + 1; saveGame();
        if (G && G.fx) G.fx.sfx('coin');
        audio.chime('choice');
        // A choice with a follow-up line shows it next, so the choice
        // visibly matters instead of vanishing into the next line.
        if (c.after) {
          const extra = Array.isArray(c.after) ? c.after : [c.after];
          curDialogue.splice(curStep + 1, 0, ...extra);
        }
        curStep++; renderStep();
      });
    });
  } else {
    cont.style.display = '';
  }
  document.getElementById('dt-replay').onclick = () => speak(st.who, st.text);
  speak(st.who, st.text);
}
function closeDialogue() {
  stopVoice(); dlgOpen = false; curDialogue = null;
  document.getElementById('dt-dlg').classList.add('hide');
  const d = dlgDone; dlgDone = null; if (d) d();
}
function dialogueSlice(ch, key) {
  const all = DIALOGUES[ch] || [];
  const third = Math.max(1, Math.ceil(all.length / 3));
  let start = key === 'intro' ? 0 : key === 'mid' ? third : third * 2;
  let end = key === 'intro' ? third : key === 'mid' ? third * 2 : all.length;
  // If a choice step lives in an earlier slice that was never played
  // (e.g. chapter 6 has no 'mid' talk), start at that choice instead.
  const played = (window.__dtPlayed || (window.__dtPlayed = {}))[ch] || [];
  for (let i = 0; i < start; i++) {
    if (all[i] && all[i].choices && !played.includes(i)) { start = i; break; }
  }
  const slice = all.slice(start, end);
  for (let i = start; i < end; i++) played.push(i);
  (window.__dtPlayed || (window.__dtPlayed = {}))[ch] = played;
  return slice.length ? slice : all.slice(0, 1);
}

// ---------- chapter flow ----------
function spawnPos(ch) {
  if (ch === 3) return { x: -16, z: 4 };
  if (ch === 6) return { x: -4, z: 4 };
  return { x: 0, z: 8 };
}
function startChapter(n, keepState) {
  chapter = CHAPTERS[n - 1];
  if (!keepState) window.__dtPlayed = {};
  taskIdx = 0; taskCount = 0; placedCount = 0; mounted = false;
  if (world) clearWorld(G, world);
  if (engineGroup) { G.scene.remove(engineGroup); engineGroup = null; }
  if (atmo) { atmo.clear(); atmo = null; }
  world = buildWorld(G, n, S);
  horseObj = world.horse || null;
  applySettings();
  atmo = buildAtmosphere(G, n);
  audio.setChapter(n, { onThunder: () => { if (G && G.fx) G.fx.flash('#cfe0ff', 0.22); } });
  audio.ensure();
  engineGroup = new T.Group(); G.scene.add(engineGroup);
  const sp = spawnPos(n);
  px = sp.x; pz = sp.z; heading = Math.PI;
  if (player) { player.position.set(px, 0, pz); player.rotation.y = heading; player.visible = true; }
  if (cam) cam.snap(Math.PI, 0.45, 12);
  buildCollectibles();
  showIntro();
}
function buildCollectibles() {
  collectibles = [];
  if (!world) return;
  const defs = { 'mail bag': 0xffd23f, 'pump part': 0x9aa0b0, 'lantern': 0xffd23f, 'plank': 0xc58a4a };
  for (const t of chapter.tasks) {
    if (t.kind !== 'collect') continue;
    const s = spot(t.spot); if (!s) continue;
    for (let i = 0; i < (t.count || 1); i++) {
      const ang = (i / Math.max(1, t.count || 1)) * Math.PI * 2;
      const m = t.item === 'lantern' ? M.coin(0xffd23f) : G.vox(0.7, 0.7, 0.7, defs[t.item] || 0xffd23f, 0, 0, 0, engineGroup);
      m.position.set(s.x + Math.cos(ang) * 1.7, 1.0, s.z + Math.sin(ang) * 1.7);
      m.userData.collect = t.id; m.userData.baseY = 1.0; m.userData.phase = i;
      collectibles.push(m);
    }
  }
}
function currentTask() { return chapter && chapter.tasks[taskIdx]; }
function updateObjective() {
  const t = currentTask();
  if (!t) { setObjective('Chapter complete!'); return; }
  const done = t.kind === 'collect' || t.kind === 'place' ? ` (${taskCount}/${t.count || 1})` : '';
  // A ride task needs Comet first: point the player (and the beacon) at
  // the horse, not at the far destination, or the task looks finished
  // on foot and the player has no idea why it will not complete.
  if (t.kind === 'ride' && !mounted && horseObj) {
    setObjective(`Ch ${chapter.n} · Mount Comet first — press E near the horse`);
    if (beacon) { beacon.position.set(horseObj.position.x, 0.2, horseObj.position.z); beacon.visible = true; }
    return;
  }
  setObjective(`Ch ${chapter.n} · ${t.label}${done}`);
  const s = spot(t.spot || t.npc);
  if (beacon && s) { beacon.position.set(s.x, 0.2, s.z); beacon.visible = true; }
  else if (beacon) beacon.visible = false;
}
function completeTask() {
  const t = currentTask(); if (!t) return;
  if (G && G.fx) { G.fx.sfx('win'); G.fx.burst(px, 2, pz, 0xffd23f, 16); }
  audio.chime('task');
  taskIdx++; taskCount = 0; placedCount = 0;
  if (taskIdx >= chapter.tasks.length) finishChapter();
  else updateObjective();
  // A story beat: after this task, a scene plays (e.g. Marlowe arriving
  // at the bridge) before the next task begins.
  if (t.beat) openDialogue(chapter.n, t.beat);
}
function finishChapter() {
  if (chapter.n === 6) {
    const e = endingFor(S);
    S.endings = S.endings || {};
    if (e && e.id) S.endings[e.id] = 1;
  }
  S.completed[chapter.n] = true;
  S.unlocked = Math.max(S.unlocked || 1, Math.min(6, chapter.n + 1));
  saveGame();
  if (G && G.fx) G.fx.sfx('power');
  audio.chime('chapter');
  // Closing scene first for chapters whose ending dialogue no talk task
  // covers (the storm ride home, the rebuilt bridge at sunset).
  if (chapter.autoOutro) { openDialogue(chapter.n, chapter.autoOutro, () => showEndCard()); return; }
  showEndCard();
}
function showEndCard() {
  endOpen = true;
  const box = document.getElementById('dt-end'); box.classList.remove('hide');
  const doneCount = Object.keys(S.completed || {}).length;
  const endCount = Object.keys(S.endings || {}).length;
  const secs = Math.round(S.playSeconds || 0);
  const stats = `Choices made: ${S.choicesMade || 0} · Chapters finished: ${doneCount} of 6 · Endings found: ${endCount} of 3 · Time on the trail: ${Math.floor(secs / 60)} min ${secs % 60} sec`;
  document.getElementById('dt-end-stats').textContent = stats;
  const endList = document.getElementById('dt-end-endings');
  if (endList) {
    endList.innerHTML = '';
    if (chapter.n === 6) {
      ENDINGS.forEach(e => {
        const got = !!(S.endings || {})[e.id];
        const row = el('div', 'dt-endrow' + (got ? ' found' : ''), '', endList);
        row.textContent = (got ? '★ ' : '☆ ') + (got ? e.title : '???') + ' — ' + e.hint;
      });
    }
  }
  if (chapter.n === 6) {
    const e = endingFor(S);
    // An epilogue line that remembers how Cole chose to leave.
    let extra = '';
    if (S.stayAWhile) extra = ' Cole stays a while — Dustfall has a spare room, and a mail-rider of its own.';
    else if (S.promiseReturn) extra = ' Cole rides on, but every trail he takes bends back toward Dustfall.';
    document.getElementById('dt-end-title').textContent = 'The End — ' + e.title;
    document.getElementById('dt-end-text').textContent = e.text + ' ' + chapter.outro + extra;
    document.getElementById('dt-end-next').textContent = 'Chapter Select';
  } else {
    document.getElementById('dt-end-title').textContent = 'Chapter ' + chapter.n + ' Complete!';
    document.getElementById('dt-end-text').textContent = chapter.outro + ' Your progress is saved — pick up at Chapter ' + (chapter.n + 1) + ' any time.';
    document.getElementById('dt-end-next').textContent = 'Next Chapter';
  }
}
function showIntro() {
  introOpen = true;
  const box = document.getElementById('dt-intro'); box.classList.remove('hide');
  document.getElementById('dt-intro-title').textContent = 'Chapter ' + chapter.n + ' of 6: ' + chapter.title;
  document.getElementById('dt-intro-text').textContent = chapter.intro;
  document.getElementById('dt-intro-recap').textContent = chapter.recap || '';
  document.getElementById('dt-intro-hint').textContent = chapter.hint + ' ' + ENDING_HINT;
  updateObjective();
}
// What the player's story looks like so far, for the chapter menu.
function storySoFar() {
  const bits = [];
  if ((S.trustAda || 0) >= 1) bits.push('Ada trusts you');
  if (S.trustMerchant) bits.push('Marlowe owes you a favour');
  if (S.helpedKid) bits.push('Pip is safe because of you');
  if (S.trustHoarder) bits.push('Hobb is your friend');
  if (S.savedWater) bits.push('the water is coming home');
  if (S.braveRide) bits.push('you rode straight through the storm');
  if (S.calmGuide) bits.push('your voice led Pip home');
  return bits.length ? 'Your story so far: ' + bits.join(' · ') + '.' : '';
}
function showMenu() {
  menuOpen = true;
  const box = document.getElementById('dt-menu'); box.classList.remove('hide');
  document.getElementById('dt-sofar').textContent = storySoFar();
  const list = document.getElementById('dt-chapters'); list.innerHTML = '';
  CHAPTERS.forEach(c => {
    const unlocked = c.n <= (S.unlocked || 1);
    const done = S.completed && S.completed[c.n];
    const b = el('button', 'dt-chapter' + (done ? ' done' : ''), (done ? '★ ' : '') + 'Chapter ' + c.n + ': ' + c.title + (unlocked ? '' : ' (locked)'), list);
    b.disabled = !unlocked;
    b.addEventListener('click', () => { hideMenu(); S.chapter = c.n; saveGame(); startChapter(c.n); });
  });
  document.getElementById('dt-continue').textContent = S.completed && Object.keys(S.completed).length ? 'Continue — Chapter ' + Math.min(6, S.unlocked || 1) : 'Start Chapter 1';
}
function hideMenu() { menuOpen = false; document.getElementById('dt-menu').classList.add('hide'); }

// A cinema overlay (settings / records / how-to) is open on top of the game.
function overlayOpen() {
  for (const id of ['dt-settings', 'dt-records', 'dt-how']) {
    const e = document.getElementById(id);
    if (e && !e.classList.contains('hide')) return true;
  }
  return false;
}
function setHudVisible(v) {
  const d = v ? '' : 'none';
  if (objWrap) objWrap.style.display = d;
  if (promptEl) promptEl.style.display = d;
  for (const id of ['dt-talk', 'dt-voice', 'dt-settings-btn', 'dt-photo-btn']) {
    const e = document.getElementById(id);
    if (e) e.style.display = d;
  }
}

// ---------- UI ----------
function buildUI() {
  el('style', '', `
.dt-obj{position:fixed;top:calc(56px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:5;pointer-events:none;text-align:center;font:800 14px system-ui,sans-serif;color:#fff;text-shadow:0 2px 4px rgba(0,0,0,.8);width:min(94vw,560px)}
.dt-obj span{background:rgba(10,14,30,.62);border:1px solid rgba(255,255,255,.2);border-radius:999px;padding:6px 14px;display:inline-block}
.dt-prompt{position:fixed;left:50%;bottom:calc(120px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:6;font:800 15px system-ui,sans-serif;color:#ffd23f;text-shadow:0 2px 4px #000;display:none;text-align:center}
.dt-talk{position:fixed;right:16px;bottom:calc(120px + env(safe-area-inset-bottom));z-index:6;width:84px;height:84px;border-radius:50%;border:2px solid rgba(255,255,255,.4);background:rgba(255,122,26,.9);color:#1a0a00;font:900 14px system-ui,sans-serif;display:none;box-shadow:0 4px 12px rgba(0,0,0,.4)}
.dt-dlg{position:fixed;left:50%;bottom:calc(12px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:9;width:min(94vw,640px);max-height:calc(100vh - 80px);overflow-y:auto;background:rgba(16,20,40,.94);border:2px solid #ff7a1a;border-radius:16px;padding:14px 16px;color:#eef2ff}
.dt-dlg.hide,.dt-ov.hide{display:none}
.dt-who{font:900 15px system-ui,sans-serif;color:#ffd23f;margin-bottom:4px}
.dt-text{font:500 16px/1.5 system-ui,sans-serif;min-height:48px}
.dt-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;justify-content:flex-end}
.dt-btn{background:#1c2547;color:#fff;border:1px solid #3a4680;border-radius:10px;padding:9px 13px;font:800 14px system-ui,sans-serif;cursor:pointer}
.dt-btn.main{background:#ff7a1a;color:#1a0a00;border-color:#ff7a1a}
.dt-choice{display:block;width:100%;text-align:left;background:#2a3566;color:#fff;border:1px solid #4a5a9a;border-radius:10px;padding:10px 12px;font:700 15px system-ui,sans-serif;margin-top:6px;cursor:pointer}
.dt-ov{position:fixed;inset:0;z-index:10;display:flex;align-items:center;justify-content:center;background:rgba(5,8,18,.78);padding:20px}
.dt-card{background:#141b33;border:1px solid #2a3566;border-radius:18px;padding:24px 22px;max-width:480px;width:100%;text-align:center;color:#eef2ff;max-height:100%;overflow-y:auto;-webkit-overflow-scrolling:touch}
.dt-card h2{font-size:26px;margin-bottom:8px}
.dt-card p{color:#98a3c7;font-size:15px;line-height:1.55;margin-bottom:8px}
.dt-chapter{display:block;width:100%;text-align:left;background:#1c2547;color:#fff;border:1px solid #3a4680;border-radius:10px;padding:10px 12px;font:800 14px system-ui,sans-serif;margin-top:6px;cursor:pointer}
.dt-chapter:disabled{opacity:.45;cursor:default}
.dt-chapter.done{border-color:#ffd23f}
.dt-voice{position:fixed;top:calc(56px + env(safe-area-inset-top));right:12px;z-index:6;background:rgba(20,27,51,.85);border:1px solid #2a3566;color:#fff;border-radius:10px;padding:8px 10px;font:800 13px system-ui,sans-serif;cursor:pointer}
.dt-hudbtn{position:fixed;right:12px;z-index:6;background:rgba(20,27,51,.85);border:1px solid #2a3566;color:#fff;border-radius:10px;padding:8px 10px;font:800 13px system-ui,sans-serif;cursor:pointer}
.dt-title h1{font:400 clamp(40px,8vw,58px) Georgia,'Palatino Linotype',serif;letter-spacing:.02em;background:linear-gradient(180deg,#fff8de,#ffd23f 55%,#ff7a1a);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 4px 18px rgba(0,0,0,.55));margin:0}
.dt-tag{font:italic 16px Georgia,serif;color:#e9e4cf}
.dt-vig{position:fixed;inset:0;z-index:4;pointer-events:none;background:radial-gradient(ellipse at center,transparent 58%,rgba(10,6,2,.42) 100%)}
.dt-lb{position:fixed;left:0;right:0;height:0;z-index:8;background:#000;transition:height .5s ease;pointer-events:none}
.dt-lb-top{top:0}.dt-lb-bot{bottom:0}
.dt-lb.on{height:7vh}
.dt-titlecard{position:fixed;left:0;right:0;top:26%;text-align:center;z-index:9;pointer-events:none;opacity:0;transition:opacity 1s}
.dt-titlecard.on{opacity:1}
.dt-tc-kicker{letter-spacing:.4em;text-transform:uppercase;font:700 13px system-ui,sans-serif;color:#ffd23f;text-shadow:0 2px 8px #000}
.dt-tc-title{font:400 clamp(34px,7vw,60px) Georgia,'Palatino Linotype',serif;color:#fff8de;text-shadow:0 2px 30px rgba(0,0,0,.6),0 0 40px rgba(255,180,80,.35);margin:6px 0 0}
.dt-tc-sub{font:italic 16px Georgia,serif;color:#e8e2cc;max-width:560px;margin:10px auto 0;padding:0 16px;text-shadow:0 1px 8px #000}
.dt-seg{background:#1c2547;color:#fff;border:1px solid #3a4680;border-radius:8px;padding:7px 10px;font:800 13px system-ui,sans-serif;margin-left:4px;cursor:pointer}
.dt-seg.on{background:#ff7a1a;color:#1a0a00;border-color:#ff7a1a}
.dt-setrow{display:flex;justify-content:space-between;align-items:center;gap:10px;text-align:left}
.dt-setnote{font-size:12.5px;color:#98a3c7;text-align:left}
.dt-endrow{text-align:left;background:#1c2547;border:1px solid #3a4680;border-radius:10px;padding:8px 10px;font:700 13px system-ui,sans-serif;margin-top:6px;color:#c8d0ea}
.dt-endrow.found{border-color:#ffd23f;color:#fff}
.dt-photo-bar{position:fixed;left:50%;bottom:max(14px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:9;display:flex;gap:8px;flex-wrap:wrap;justify-content:center;background:rgba(10,16,12,.72);border:1px solid rgba(255,255,255,.15);border-radius:16px;padding:8px;width:max-content;max-width:calc(100vw - 20px)}
.dt-photo-bar.hide{display:none}
body.dt-photo .dt-obj,body.dt-photo .dt-prompt,body.dt-photo .dt-talk,body.dt-photo .dt-voice,body.dt-photo .dt-hudbtn{display:none}
`, document.head);
  objWrap = el('div', 'dt-obj', '<span id="dt-obj-text">Dustfall Trail</span>');
  objEl = document.getElementById('dt-obj-text');
  promptEl = el('div', 'dt-prompt', '');
  const talk = el('button', 'dt-talk', 'TALK', document.body); talk.id = 'dt-talk';
  talk.addEventListener('click', () => doUse());
  const voice = el('button', 'dt-voice', voiceOn ? '🔊 Voice: on' : '🔇 Voice: off', document.body); voice.id = 'dt-voice';
  voice.addEventListener('click', () => {
    voiceOn = !voiceOn; localStorage.setItem(VOICE_KEY, voiceOn ? '1' : '0');
    if (!voiceOn) stopVoice();
    voice.textContent = voiceOn ? '🔊 Voice: on' : '🔇 Voice: off';
    const vb = document.getElementById('dt-voice2'); if (vb) vb.textContent = voiceOn ? 'Voice: on' : 'Voice: off';
  });
  // dialogue box
  const dlg = el('div', 'dt-dlg hide', '', document.body); dlg.id = 'dt-dlg';
  dlg.innerHTML = '<div class="dt-who" id="dt-who"></div><div class="dt-text" id="dt-text"></div><div id="dt-choices"></div><div class="dt-row"><button class="dt-btn" id="dt-replay">↻ Replay line</button><button class="dt-btn" id="dt-voice2">Voice: on</button><button class="dt-btn main" id="dt-cont">Continue ›</button></div>';
  document.getElementById('dt-cont').addEventListener('click', () => { curStep++; renderStep(); });
  document.getElementById('dt-voice2').addEventListener('click', () => { document.getElementById('dt-voice').click(); });
  document.getElementById('dt-voice2').textContent = voiceOn ? 'Voice: on' : 'Voice: off';
  const setBtn = el('button', 'dt-hudbtn', '⚙ Settings', document.body); setBtn.id = 'dt-settings-btn';
  setBtn.style.top = 'calc(100px + env(safe-area-inset-top))';
  setBtn.addEventListener('click', () => { if (cinema) cinema.openSettings(); });
  const photoBtn = el('button', 'dt-hudbtn', '📷 Photo', document.body); photoBtn.id = 'dt-photo-btn';
  photoBtn.style.top = 'calc(144px + env(safe-area-inset-top))';
  photoBtn.addEventListener('click', () => { if (cinema && G.state === 'play' && !dlgOpen && !menuOpen && !introOpen && !endOpen) cinema.setPhoto(true); });
  // chapter intro card
  const intro = el('div', 'dt-ov hide', '', document.body); intro.id = 'dt-intro';
  intro.innerHTML = '<div class="dt-card"><h2 id="dt-intro-title"></h2><p id="dt-intro-recap" style="color:#ffd23f;font-weight:700"></p><p id="dt-intro-text"></p><p id="dt-intro-hint" style="font-size:13px"></p><button class="dt-btn main" id="dt-intro-go">Start Chapter</button></div>';
  document.getElementById('dt-intro-go').addEventListener('click', () => {
    introOpen = false; intro.classList.add('hide'); audio.ensure();
    if (G && G.fx) G.fx.sfx('select');
    if (cinema && chapter) cinema.showTitleCard(chapter);
    // Opening scene for chapters whose intro dialogue no talk task covers.
    if (chapter && chapter.autoIntro) openDialogue(chapter.n, chapter.autoIntro);
  });
  // chapter-end card
  const end = el('div', 'dt-ov hide', '', document.body); end.id = 'dt-end';
  end.innerHTML = '<div class="dt-card"><h2 id="dt-end-title"></h2><p id="dt-end-text"></p><p id="dt-end-stats" style="font-size:13px;color:#ffd23f"></p><div id="dt-end-endings"></div><button class="dt-btn main" id="dt-end-next">Next Chapter</button><br><button class="dt-btn" id="dt-end-replay">Replay this chapter</button> <button class="dt-btn" id="dt-end-menu">Chapter Select</button></div>';
  document.getElementById('dt-end-replay').addEventListener('click', () => { endOpen = false; end.classList.add('hide'); startChapter(chapter.n); });
  document.getElementById('dt-end-next').addEventListener('click', () => {
    endOpen = false; end.classList.add('hide');
    if (chapter.n === 6) { showMenu(); return; }
    S.chapter = chapter.n + 1; saveGame(); startChapter(chapter.n + 1);
  });
  document.getElementById('dt-end-menu').addEventListener('click', () => { endOpen = false; end.classList.add('hide'); showMenu(); });
  // chapter select menu
  const menu = el('div', 'dt-ov hide', '', document.body); menu.id = 'dt-menu';
  menu.innerHTML = '<div class="dt-card dt-title"><h1>Dustfall Trail</h1><p class="dt-tag">A western story in six chapters — ride, talk and help Dustfall.</p><p>Cole “Dusty” Reed, mail-rider. About an hour and a half of story. Your choices shape the ending.</p><p id="dt-sofar" style="font-size:13px;color:#ffd23f"></p><p style="font-size:13px">Move: WASD / arrows or the on-screen pad · Talk / use: E or the TALK button · Pause: Esc · Voice: speech with subtitles, replay any line · Sound: M · Photo: P.</p><div id="dt-chapters"></div><button class="dt-btn main" id="dt-continue" style="margin-top:12px">Start Chapter 1</button><br><button class="dt-btn" id="dt-menu-records">My Journey</button> <button class="dt-btn" id="dt-menu-settings">Settings</button> <button class="dt-btn" id="dt-menu-how">How to play</button></div>';
  document.getElementById('dt-menu-records').addEventListener('click', () => { if (cinema) cinema.openRecords(); });
  document.getElementById('dt-menu-settings').addEventListener('click', () => { if (cinema) cinema.openSettings(); });
  document.getElementById('dt-menu-how').addEventListener('click', () => { if (cinema) cinema.openHow(); });
  document.getElementById('dt-continue').addEventListener('click', () => { hideMenu(); const n = Math.min(6, S.unlocked || 1); S.chapter = n; saveGame(); startChapter(n); });
  // beacon marker for the current objective
  beacon = new T.Mesh(new T.CylinderGeometry(1.6, 1.6, 7, 12, 1, true), new T.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.28, side: T.DoubleSide, depthWrite: false }));
  beacon.visible = false; G.scene.add(beacon);
}

// ---------- interaction ----------
function nearestNpc() {
  if (!world || !world.npcs) return null;
  let best = null, bd = 1e9;
  for (const [name, n] of Object.entries(world.npcs)) { const d = dist2(px, pz, n.position.x, n.position.z); if (d < bd) { bd = d; best = name; } }
  return bd < 3.5 ? { name: best, d: bd } : null;
}
function doUse() {
  if (dlgOpen || menuOpen || introOpen || endOpen || !chapter || G.state !== 'play') return;
  if ((cinema && cinema.photoMode) || overlayOpen()) return;
  const t = currentTask(); if (!t) return;
  // Talk to the TASK npc first: other NPCs (or the horse) standing nearby
  // must never block the conversation the current task needs.
  if (t.kind === 'talk') {
    const p = npcPos(t.npc);
    if (dist2(px, pz, p.x, p.z) < 3.5) {
      if (mounted) mounted = false;
      openDialogue(chapter.n, t.dialogue, () => completeTask());
      return;
    }
    // Not near the task NPC: fall through, so a nearby townsfolk can chat.
  }
  // Mount the horse only when the task is a ride (never while a talk,
  // place or collect task is waiting at the same spot).
  if (horseObj && !mounted && t.kind === 'ride' && dist2(px, pz, horseObj.position.x, horseObj.position.z) < 3.5) {
    mounted = true; if (G.fx) G.fx.sfx('jump'); toast('Riding Comet!');
    updateObjective();
    return;
  }
  if (mounted && (t.kind === 'place' || t.kind === 'collect')) { mounted = false; }
  if (t.kind === 'place') {
    const s = spot(t.spot);
    if (s && dist2(px, pz, s.x, s.z) < s.r + 1 && taskCount < (t.count || 1)) {
      taskCount++;
      // Lay the plank exactly where the bridge is broken, so the repair
      // lines up with the gap instead of landing beside it.
      const gaps = (world && world.bridgeGaps) || [];
      const gz = gaps[taskCount - 1] != null ? gaps[taskCount - 1] : -38 - 4.8 + (taskCount - 1) * 1.2 + 2.4;
      const plank = G.vox(4.4, 0.22, 1.0, taskCount % 2 ? 0xc58a4a : 0x8a5a2b, 0, 0.9, gz, engineGroup);
      void plank;
      if (G.fx) G.fx.sfx('coin');
      if (taskCount >= (t.count || 1)) completeTask(); else updateObjective();
    }
    return;
  }
  if (t.kind === 'clue') {
    const s = spot(t.spot);
    if (s && dist2(px, pz, s.x, s.z) < s.r + 1) { if (G.fx) G.fx.sfx('select'); completeTask(); }
  }
  // Chatting with a townsfolk who is not part of the current task: a
  // short line that adds colour without advancing the story.
  const near = nearestNpc();
  if (near && CHATTER[near.name]) {
    const lines = CHATTER[near.name];
    const i = (chatterIdx[near.name] || 0) % lines.length;
    chatterIdx[near.name] = (chatterIdx[near.name] || 0) + 1;
    showDialogue([lines[i]]);
  }
}
function checkTasks(dt) {
  const t = currentTask(); if (!t) return;
  if (t.kind === 'collect') {
    for (const m of [...collectibles]) {
      if (m.userData.collect !== t.id) continue;
      if (dist2(px, pz, m.position.x, m.position.z) < 2.2) {
        engineGroup.remove(m); collectibles.splice(collectibles.indexOf(m), 1);
        taskCount++; if (G.fx) G.fx.sfx('coin');
        if (taskCount >= (t.count || 1)) { completeTask(); return; }
        updateObjective();
      }
    }
    return;
  }
  if (t.kind === 'reach' || t.kind === 'ride') {
    const s = spot(t.spot); if (!s) return;
    if (t.kind === 'ride' && !mounted) return; // must be riding
    if (dist2(px, pz, s.x, s.z) < s.r + 1) completeTask();
  }
}

// ---------- main loop ----------
function update(Gg, dt, time) {
  if (chapter && !menuOpen && !introOpen && !endOpen) {
    playAcc += dt || 0.016;
    if (playAcc >= 5) { S.playSeconds = (S.playSeconds || 0) + playAcc; playAcc = 0; saveGame(); }
  }
  if (!chapter || menuOpen || introOpen || endOpen || overlayOpen()) { if (world && world.update) world.update(dt, time, px, pz); if (atmo) atmo.update(dt, time); audio.update(dt, time); return; }
  if (cinema && cinema.photoMode) { if (world && world.update) world.update(dt, time, px, pz); if (atmo) atmo.update(dt, time); audio.update(dt, time); return; }
  if (dlgOpen) { if (world && world.update) world.update(dt, time, px, pz); if (atmo) atmo.update(dt, time); audio.update(dt, time); return; }
  // movement: camera-relative, WASD/arrows + shell pad
  const ix = (Gg.held('right') ? 1 : 0) - (Gg.held('left') ? 1 : 0);
  const iz = (Gg.held('down') ? 1 : 0) - (Gg.held('up') ? 1 : 0);
  const [dx, dz] = cam.move(ix, iz);
  const speed = mounted ? 13 : 7;
  moving = !!(ix || iz);
  if (moving) {
    heading = Math.atan2(dx, dz);
    px += dx * speed * dt; pz += dz * speed * dt;
    px = clamp(px, -58, 58); pz = clamp(pz, -58, 58);
    if (Gg.fx && Math.random() < dt * 2) Gg.fx.sfx('step');
  }
  if (mounted && horseObj) {
    horseObj.position.set(px, 0, pz); horseObj.rotation.y = heading;
    player.position.set(px, 1.55, pz); player.rotation.y = heading;
    animatePlayer(player, 'sit', time, dt);
    // Hoofbeats on the gallop.
    if (moving && time - lastHoof > 0.42) { lastHoof = time; audio.hoofbeat(); }
  } else {
    player.position.set(px, 0, pz); player.rotation.y = heading;
    animatePlayer(player, moving ? 'walk' : 'idle', time, dt);
    // On foot in a riding chapter, Comet trots over to Cole so the
    // horse is never stranded far down the trail.
    if (horseObj && (chapter.n === 3 || chapter.n === 6)) {
      const hx = horseObj.position.x, hz = horseObj.position.z;
      const hd = dist2(hx, hz, px, pz);
      if (hd > 4) {
        const step = Math.min(hd - 3, 3.5 * dt);
        horseObj.position.x = hx + (px - hx) / hd * step;
        horseObj.position.z = hz + (pz - hz) / hd * step;
        horseObj.rotation.y = Math.atan2(px - hx, pz - hz);
      }
    }
  }
  cam.update(dt, px, 1.6, pz, heading, moving);
  if (world && world.update) world.update(dt, time, px, pz);
  if (atmo) atmo.update(dt, time);
  audio.update(dt, time);
  // collectible bobbing
  for (const m of collectibles) { m.position.y = (m.userData.baseY || 1) + Math.sin(time * 3 + m.userData.phase) * 0.25; m.rotation.y += dt; }
  if (beacon) { beacon.rotation.y += dt * 0.8; beacon.material.opacity = 0.2 + Math.sin(time * 3) * 0.08; }
  // prompt / talk button
  const t = currentTask();
  let prompt = '';
  if (t) {
    if (t.kind === 'talk') { const p = npcPos(t.npc); if (dist2(px, pz, p.x, p.z) < 3.5) prompt = 'Press E / TALK to speak to ' + (VOICES[t.npc] ? VOICES[t.npc].label : t.npc); }
    else if (t.kind === 'place') { const s = spot(t.spot); if (s && dist2(px, pz, s.x, s.z) < s.r + 1) prompt = 'Press E / TALK to place a plank'; }
    else if (t.kind === 'clue') { const s = spot(t.spot); if (s && dist2(px, pz, s.x, s.z) < s.r + 1) prompt = 'Press E / TALK to look closer'; }
    else if (t.kind === 'ride' && horseObj && !mounted && dist2(px, pz, horseObj.position.x, horseObj.position.z) < 3.5) prompt = 'Press E / TALK to ride Comet';
    else if (mounted && t.kind === 'talk') prompt = 'Press E / TALK to get off the horse';
    // No task prompt: offer a chat with a nearby townsfolk.
    if (!prompt) {
      const near = nearestNpc();
      if (near && CHATTER[near.name]) prompt = 'Press E / TALK to chat with ' + (VOICES[near.name] ? VOICES[near.name].label : near.name);
    }
  }
  if (promptEl) { promptEl.textContent = prompt; promptEl.style.display = prompt ? 'block' : 'none'; }
  const talkBtn = document.getElementById('dt-talk');
  if (talkBtn) talkBtn.style.display = prompt ? 'block' : 'none';
  checkTasks(dt);
  if (Gg.setScore) Gg.setScore(chapter.n * 100 + taskIdx * 10 + taskCount, 'Ch ' + chapter.n);
}

game({
  id: 'dustfalltrail',
  title: 'Dustfall Trail',
  howto: 'A western story in six chapters — about an hour and a half. Walk, talk, ride and help Dustfall. Chat with anyone you meet, and your choices shape the ending. Voice lines play with subtitles; turn voice off any time. Wind, music and hoofbeats play as you ride — M mutes sound. P takes a photo, Settings (top right) changes graphics, volume and music, and My Journey on the title screen tracks your chapters, choices and endings.',
  sky: 0xff9a3c, fog: [0xff9a3c, 40, 140], fov: 55, shadows: true,
  padL: ['left', 'right'], padR: ['up', 'down', 'act'],
  keys: '[WASD] move · [E] talk / use · [P] photo',
  init(g) {
    G = g;
    cinema = createCinema(G, {
      getSave: () => S,
      getSettings: () => settings,
      onSettings: (ns) => { settings = ns; saveSettings(ns); applySettings(); },
      getVoiceOn: () => voiceOn,
      onVoiceToggle: () => { const v = document.getElementById('dt-voice'); if (v) v.click(); },
      storySoFar,
      getEndings: () => ENDINGS,
      toast,
      zoomCamera: (f) => { if (cam) cam.zoom(f); },
      onPhoto: (on) => setHudVisible(!on),
    });
    try { window.__dtCinema = cinema; } catch (e) { /* no window */ }
    buildUI();
    applySettings();
    player = buildPlayer({ head: '#f2b38a', torso: '#3a6ea5', larm: '#f2b38a', rarm: '#f2b38a', lleg: '#5d4037', rleg: '#5d4037' }, 'smile');
    player.scale.setScalar(0.35);
    player.position.set(0, 0, 8);
    G.scene.add(player);
    G.shade(player);
    cam = orbitCam(G, { dist: 12, min: 4, max: 30, pitch: 0.42, height: 2.6, mouseLook: false, autoBehind: true });
    // backdrop world behind the title screen
    world = buildWorld(G, 1, S);
    horseObj = world.horse || null;
    engineGroup = new T.Group(); G.scene.add(engineGroup);
    G.onPress(k => { if (k === 'use' || k === 'act') doUse(); });
    G.onTap(() => { /* tap is camera drag in orbitCam; Talk button handles interaction */ });
    addEventListener('keydown', e => {
      if (dlgOpen && (e.code === 'Enter' || e.code === 'Space') && !e.repeat) { e.preventDefault(); const c = document.getElementById('dt-cont'); if (c && c.style.display !== 'none') { curStep++; renderStep(); } }
      if (e.code === 'KeyV' && !e.repeat) { const v = document.getElementById('dt-voice'); if (v) v.click(); }
      if (e.code === 'KeyP' && !e.repeat) {
        if (cinema) {
          if (cinema.photoMode) cinema.setPhoto(false);
          else if (G.state === 'play' && !dlgOpen && !menuOpen && !introOpen && !endOpen && !overlayOpen()) cinema.setPhoto(true);
        }
      }
      if (!e.repeat) audio.ensure();
    });
  },
  start(g) {
    G = g;
    showMenu();
  },
  update,
  idle(g, dt, time) { if (world && world.update) world.update(dt, time, px, pz); if (atmo) atmo.update(dt, time); audio.update(dt, time); if (player) animatePlayer(player, 'idle', time, dt); },
  onPause(g, paused) { if (paused) stopVoice(); },
});
