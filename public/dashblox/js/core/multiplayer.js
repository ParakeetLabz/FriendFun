// Unified Real-Time Online Multiplayer Manager (Supabase Realtime Presence + Broadcast + Universal In-Game Social HUD).
import * as THREE from 'three';
import { joinWorldRoom, joinLobbyChannel, fetchChatHistory, fetchLeaderboard, reportSafetyIncident } from '../supabase.js';
import { createAvatar } from '../game/avatar.js';
import { getFriends, addFriend, addCoins, getRole } from '../auth.js';
import { COMMUNITY_RULES, checkInteractionRate, isUserBlocked, blockUser } from './safety.js';
import { getEffectiveGain, sfx, haptic } from './audio.js';

export function disposeObject3D(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (!m) continue;
      if (m.map) m.map.dispose();
      m.dispose();
    }
  });
}

export function resolveRoomId(baseRoomId) {
  if (typeof location === 'undefined') return baseRoomId;
  const params = new URLSearchParams(location.search);
  const custom = (params.get('room') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
  if (custom) return `${baseRoomId}:${custom}`;
  const shard = (params.get('shard') || '').replace(/[^0-9]/g, '').slice(0, 4);
  return shard ? `${baseRoomId}#${shard}` : baseRoomId;
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function safeColor(color, fallback = '#38bdf8') {
  const s = String(color || '').trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(s) ? s : fallback;
}

let alertAudioCtx = null;

function safeGameHref(href, fallback = 'play.html') {
  const s = String(href || '').trim();
  return /^[a-z0-9_-]+\.html(\?[a-z0-9_=&-]+)?$/i.test(s) ? s : fallback;
}

const MODE_MAP = {
  'dashblox-obby': { mode: 'obby', title: 'Mega Obby', href: 'play.html', unit: 's' },
  'skyfall-ruins': { mode: 'ruins', title: 'Skyfall Ruins', href: 'ruins.html', unit: 'pts' },
  'sky-forge-tycoon': { mode: 'tycoon', title: 'Sky-Forge Tycoon', href: 'tycoon.html', unit: '$' },
  'steal-a-planet': { mode: 'planet', title: 'Steal a Planet', href: 'planet.html', unit: '$' },
  'dog-adoption': { mode: 'adoption', title: 'Dog Adoption Center', href: 'adoption.html', unit: '$' },
  'rivals-arena': { mode: 'rivals', title: 'RIVALS 1v1', href: 'rivals.html', unit: 'pts' },
  'merge-soldier': { mode: 'merge', title: 'Merge a Soldier', href: 'merge.html', unit: 'pts' },
  'race-gp': { mode: 'race', title: 'Turbo GP', href: 'race.html', unit: 'pts' },
  'horizon-drive': { mode: 'drive', title: 'Licensed to Drive', href: 'drive.html', unit: 'pts' },
  'galaga-arcade': { mode: 'galaga', title: 'StarBuster: Twin-Wing', href: 'galaga.html', unit: 'pts' },
  'pacman-arcade': { mode: 'pacman', title: 'Chomp-Chomp Fever', href: 'pacman.html', unit: 'pts' },
  'brick-arcade': { mode: 'brickbreaker', title: 'Brick Breaker', href: 'brickbreaker.html', unit: 'pts' },
  'brickbreaker-arcade': { mode: 'brickbreaker', title: 'Brick Breaker', href: 'brickbreaker.html', unit: 'pts' },
  'monster-brawl': { mode: 'brawl', title: 'Monster Brawl', href: 'brawl.html', unit: 'pts' },
  'neon-runner': { mode: 'runner', title: 'Neon Pulse Runner', href: 'runner.html', unit: 'pts' },
  'neon-pulse-runner': { mode: 'runner', title: 'Neon Pulse Runner', href: 'runner.html', unit: 'pts' },
  'oregon-trail': { mode: 'oregon', title: 'Dysentery Trail', href: 'oregon.html', unit: 'mi' },
  'education-academy': { mode: 'education', title: 'DashBlox Academy', href: 'education.html', unit: 'pts' },
  'dashblox-academy': { mode: 'education', title: 'DashBlox Academy', href: 'education.html', unit: 'pts' },
  'grandma-house': { mode: 'grandma', title: "Escape Grandma's House", href: 'grandma.html', unit: '🔑' },
  'grandma': { mode: 'grandma', title: "Escape Grandma's House", href: 'grandma.html', unit: '🔑' },
  'tetris': { mode: 'tetris', title: 'BlockDrop Panic!', href: 'tetris.html', unit: 'pts' },
  'tetris-arena': { mode: 'tetris', title: 'BlockDrop Panic!', href: 'tetris.html', unit: 'pts' },
  'boggle': { mode: 'boggle', title: 'Word Scramble Blitz', href: 'boggle.html', unit: 'pts' },
  'boggle-arena': { mode: 'boggle', title: 'Word Scramble Blitz', href: 'boggle.html', unit: 'pts' },
  'uno': { mode: 'uno', title: 'NO U! Card Chaos', href: 'uno.html', unit: 'pts' },
  'uno-arena': { mode: 'uno', title: 'NO U! Card Chaos', href: 'uno.html', unit: 'pts' },
  'forest': { mode: 'forest', title: 'Campfire Cryptids: 99 Nights', href: 'forest.html', unit: '🌙' },
  'forest-99': { mode: 'forest', title: 'Campfire Cryptids: 99 Nights', href: 'forest.html', unit: '🌙' },
  'bendit': { mode: 'bendit', title: 'Bend It Like Jackson', href: 'bendit.html', unit: 'pts' },
  'bendit-arena': { mode: 'bendit', title: 'Bend It Like Jackson', href: 'bendit.html', unit: 'pts' },
  'bendit-soccer': { mode: 'bendit', title: 'Bend It Like Jackson', href: 'bendit.html', unit: 'pts' },
  'skate-park': { mode: 'skate', title: 'Neon SkateBlox', href: 'skate.html', unit: 'pts' },
  'doom': { mode: 'doom', title: 'DOOMBLOX', href: 'doom.html', unit: 'pts' },
  'doom-arena': { mode: 'doom', title: 'DOOMBLOX', href: 'doom.html', unit: 'pts' },
  'rps': { mode: 'rps', title: 'Ro-Sham-Bro! 1v1', href: 'rps.html', unit: 'wins' },
  'rps-arena': { mode: 'rps', title: 'Ro-Sham-Bro! 1v1', href: 'rps.html', unit: 'wins' },
  'duckhunt': { mode: 'duckhunt', title: 'Quack Attack Arcade', href: 'duckhunt.html', unit: 'pts' },
  'duckhunt-arcade': { mode: 'duckhunt', title: 'Quack Attack Arcade', href: 'duckhunt.html', unit: 'pts' },
  'undertale': { mode: 'undertale', title: 'UNDERBLOX: Soul Arena', href: 'undertale.html', unit: 'pts' },
  'undertale-arena': { mode: 'undertale', title: 'UNDERBLOX: Soul Arena', href: 'undertale.html', unit: 'pts' },
  'streetkings': { mode: 'streetkings', title: 'Street Kings: Pixel Brawl', href: 'fighter.html', unit: 'pts' },
  'fighter-arena': { mode: 'streetkings', title: 'Street Kings: Pixel Brawl', href: 'fighter.html', unit: 'pts' },
  'invaders': { mode: 'invaders', title: 'StarBuster Armada', href: 'invaders.html', unit: 'pts' },
  'invaders-arcade': { mode: 'invaders', title: 'StarBuster Armada', href: 'invaders.html', unit: 'pts' },
  'pinball': { mode: 'pinball', title: 'Neon Pinball', href: 'pinball.html', unit: 'pts' },
  'pinball-arcade': { mode: 'pinball', title: 'Neon Pinball', href: 'pinball.html', unit: 'pts' },
  'sandboxels': { mode: 'sandboxels', title: 'SandBoxed: Chaos Lab', href: 'sandboxels.html', unit: 'pts' },
  'othello': { mode: 'othello', title: "Reversi '84 (PearMac)", href: 'othello.html', unit: 'pts' },
  'pixellab': { mode: 'sandboxels', title: 'PixelLab: Falling Sand', href: 'sandboxels.html', unit: 'pts' },
  'dave': { mode: 'dave', title: 'Regular Dave', href: 'dave.html', unit: 'pts' },
  'regular-dave': { mode: 'dave', title: 'Regular Dave', href: 'dave.html', unit: 'pts' },
  'crownfall': { mode: 'crownfall', title: 'Crownfall: Chess Roguelike', href: 'crownfall.html', unit: 'pts' },
  'paperboy': { mode: 'paperboy', title: 'Paper Route Blitz', href: 'paperboy.html', unit: 'pts' },
  'beatblox': { mode: 'beatblox', title: 'BeatBlox Studio', href: 'beatblox.html', unit: 'pts' },
  'ctf': { mode: 'ctf', title: '4-Team Capture the Flag', href: 'ctf.html', unit: 'pts' },
  'battle2p': { mode: 'battle2p', title: '2P Battle Arena', href: 'battle2p.html', unit: 'pts' },
  '2p-battle': { mode: 'battle2p', title: '2P Battle Arena', href: 'battle2p.html', unit: 'pts' },
  'trembling': { mode: 'trembling', title: 'Trembling Earth: Beaumont County', href: 'trembling.html', unit: 'pts' },
  'trembling-earth': { mode: 'trembling', title: 'Trembling Earth: Beaumont County', href: 'trembling.html', unit: 'pts' },
  'pool': { mode: 'pool', title: 'Sunset Pool Lounge', href: 'pool.html', unit: 'pts' },
  'pool-lounge': { mode: 'pool', title: 'Sunset Pool Lounge', href: 'pool.html', unit: 'pts' },
  'ninja': { mode: 'ninja', title: 'Ninja Obstacle Course', href: 'ninja.html', unit: 'pts' },
  'ninja-course': { mode: 'ninja', title: 'Ninja Obstacle Course', href: 'ninja.html', unit: 'pts' },
  'teamlounge': { mode: 'teamlounge', title: 'Team Lounge 3D', href: 'teamlounge.html', unit: 'pts' },
  'team-lounge': { mode: 'teamlounge', title: 'Team Lounge 3D', href: 'teamlounge.html', unit: 'pts' },
  'mayhem': { mode: 'mayhem', title: 'Crash King: Car Mayhem', href: 'mayhem.html', unit: 'pts' },
  'car-mayhem': { mode: 'mayhem', title: 'Crash King: Car Mayhem', href: 'mayhem.html', unit: 'pts' },
  'battalion': { mode: 'battalion', title: 'Battalion: Alien Defense', href: 'battalion.html', unit: 'pts' },
  'paperio': { mode: 'paperio', title: 'Circle.io: Territory Blitz', href: 'paperio.html', unit: 'pts' },
  'realmfront': { mode: 'realmfront', title: 'RealmFront: Dominion', href: 'realmfront.html', unit: 'pts' },
  'archers': { mode: 'archers', title: 'Ragdoll Archers: Sky Duel', href: 'archers.html', unit: 'pts' },
  'retrobowl': { mode: 'retrobowl', title: 'Pixel Bowl: Retro Gridiron', href: 'retrobowl.html', unit: 'pts' },
  'seasonal': { mode: 'seasonal', title: 'Seasonal Obbys', href: 'seasonal.html', unit: 'pts' },
  'craft': { mode: 'craft', title: 'Element Fusion: Infinite Craft', href: 'craft.html', unit: 'pts' },
  'school': { mode: 'school', title: 'School Playground & Campus 3D', href: 'school.html', unit: 'pts' },
  'ultrakill': { mode: 'ultrakill', title: 'ULTRA-BLOX', href: 'ultrakill.html', unit: 'pts' },
  'marketblox': { mode: 'marketblox', title: 'MarketBlox', href: 'marketblox.html', unit: 'pts' },
  'bloxheads': { mode: 'bloxheads', title: 'BloxHeads', href: 'bloxheads.html', unit: 'pts' },
  'fnaf': { mode: 'fnaf', title: "Five Nights at Blox's", href: 'fnaf.html', unit: 'pts' },
  'amongblox': { mode: 'amongblox', title: 'Among Blox: Space Impostor', href: 'amongblox.html', unit: 'pts' },
  'mall': { mode: 'mall', title: 'Sky Mall & Food Court 3D', href: 'mall.html', unit: 'pts' },
  'cybercity': { mode: 'cybercity', title: 'Neon Cyber City 3D', href: 'cybercity.html', unit: 'pts' },
  'mansion': { mode: 'mansion', title: 'Haunted Mansion 3D', href: 'mansion.html', unit: 'pts' },
  'beach': { mode: 'beach', title: 'Tropical Beach & Pier 3D', href: 'beach.html', unit: 'pts' },
};

/**
 * Injects a sleek, non-intrusive Live Social & Multiplayer Drawer (Chat + Emotes + Room Invite + Live Room & Global Leaderboard)
 * into any game mode that doesn't already have its own #chat element.
 */
export function mountGameSocialOverlay({
  roomId,
  effectiveRoomId,
  session,
  mp,
  modeInfo,
  lobbyPresence = null,
}) {
  if (typeof document === 'undefined') return null;
  const hasNativeChat = !!document.getElementById('chat');
  if (document.getElementById('db-social-dock')) return null;

  const style = document.createElement('style');
  style.id = 'db-social-style';
  style.textContent = `
    .db-cursor-layer {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 9998;
      overflow: hidden;
    }
    .db-live-cursor {
      position: fixed;
      left: 0;
      top: 0;
      pointer-events: none;
      z-index: 9998;
      transition: transform 0.085s linear, opacity 0.25s ease;
      will-change: transform;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      filter: drop-shadow(0 4px 10px rgba(0,0,0,0.65));
    }
    .db-cursor-svg {
      width: 20px;
      height: 20px;
      flex-shrink: 0;
    }
    .db-cursor-pill {
      margin-left: 12px;
      margin-top: -3px;
      padding: 3px 9px;
      border-radius: 999px;
      font-family: 'Fredoka', 'Plus Jakarta Sans', system-ui, sans-serif;
      font-size: 0.72rem;
      font-weight: 800;
      color: #ffffff;
      background: var(--cur-col, #00b4ff);
      border: 1.5px solid rgba(255,255,255,0.85);
      box-shadow: 0 4px 12px rgba(0,0,0,0.45);
      white-space: nowrap;
      display: flex;
      align-items: center;
      gap: 5px;
    }
    .db-cursor-ripple {
      position: fixed;
      width: 34px;
      height: 34px;
      margin-left: -17px;
      margin-top: -17px;
      border-radius: 50%;
      border: 2.5px solid var(--cur-col, #38bdf8);
      pointer-events: none;
      z-index: 9997;
      animation: dbCurRipple 0.55s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }
    @keyframes dbCurRipple {
      from { transform: scale(0.3); opacity: 0.95; }
      to { transform: scale(1.85); opacity: 0; }
    }
    .db-emote-burst {
      position: fixed;
      pointer-events: none;
      z-index: 9999;
      font-size: 1.85rem;
      font-family: 'Fredoka', sans-serif;
      font-weight: 800;
      color: #fff;
      text-shadow: 0 4px 14px rgba(0,0,0,0.65);
      animation: dbEmoteFloat 1.55s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    @keyframes dbEmoteFloat {
      0% { transform: translate(-50%, 0) scale(0.5); opacity: 0; }
      18% { transform: translate(-50%, -18px) scale(1.15); opacity: 1; }
      100% { transform: translate(-50%, -95px) scale(0.95); opacity: 0; }
    }
    .db-social-dock {
      position: fixed;
      left: 14px;
      bottom: 14px;
      z-index: 32;
      font-family: 'Plus Jakarta Sans', 'Fredoka', system-ui, sans-serif;
      color: #f8fafc;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
      pointer-events: none;
    }
    .db-social-dock > * { pointer-events: auto; }
    .db-social-Dock-right {
      left: auto;
      right: 14px;
      bottom: 14px;
      align-items: flex-end;
    }
    .db-soc-pill-bar {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      max-width: calc(100vw - 28px);
      background: rgba(13, 20, 41, 0.88);
      border: 1.5px solid rgba(56, 189, 248, 0.42);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      padding: 6px 10px;
      border-radius: 999px;
      box-shadow: 0 10px 26px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.18);
    }
    .db-soc-pill-bar[hidden],
    .db-soc-restore[hidden] { display: none !important; }
    .db-soc-restore {
      background: rgba(13, 20, 41, 0.84);
      border: 1.5px solid rgba(56, 189, 248, 0.42);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      color: #f8fafc;
      font-family: 'Fredoka', system-ui, sans-serif;
      font-weight: 700;
      font-size: 0.76rem;
      padding: 6px 10px;
      border-radius: 999px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      opacity: 0.78;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.16);
      transition: opacity 0.15s ease, transform 0.15s ease, border-color 0.15s ease;
    }
    .db-soc-restore:hover {
      opacity: 1;
      border-color: #38bdf8;
      transform: translateY(-1px);
    }
    .db-soc-hide-btn {
      padding: 5px 8px;
      color: #cbd5e1;
    }
    .db-soc-btn {
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.16);
      color: #f8fafc;
      font-family: 'Fredoka', system-ui, sans-serif;
      font-weight: 700;
      font-size: 0.78rem;
      padding: 5px 10px;
      border-radius: 999px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      transition: all 0.15s ease;
    }
    .db-soc-btn:hover {
      background: rgba(0, 180, 255, 0.25);
      border-color: #38bdf8;
      transform: translateY(-1px);
    }
    .db-soc-btn.active {
      background: linear-gradient(180deg, #00b4ff, #2563eb);
      border-color: rgba(255, 255, 255, 0.35);
    }
    .db-soc-online-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #22c55e;
      box-shadow: 0 0 8px #22c55e;
      display: inline-block;
    }
    .db-soc-panel {
      width: min(350px, calc(100vw - 28px));
      background: rgba(13, 20, 41, 0.94);
      border: 1.5px solid rgba(56, 189, 248, 0.38);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border-radius: 18px;
      padding: 12px;
      box-shadow: 0 18px 42px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.18);
      display: flex;
      flex-direction: column;
      gap: 8px;
      animation: dbSocPop 0.2s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .db-soc-panel[hidden] { display: none !important; }
    @keyframes dbSocPop {
      from { opacity: 0; transform: translateY(10px) scale(0.96); }
      to { opacity: 1; transform: none; }
    }
    .db-soc-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.1);
      padding-bottom: 6px;
    }
    .db-soc-tabs {
      display: flex;
      gap: 3px;
      flex-wrap: wrap;
    }
    .db-soc-tab {
      background: transparent;
      border: none;
      color: #94a3b8;
      font-family: 'Fredoka', system-ui, sans-serif;
      font-weight: 700;
      font-size: 0.74rem;
      padding: 4px 8px;
      border-radius: 8px;
      cursor: pointer;
    }
    .db-soc-tab.active {
      background: rgba(0, 180, 255, 0.22);
      color: #38bdf8;
    }
    .db-soc-log {
      height: 135px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 0.81rem;
      padding-right: 4px;
    }
    .db-soc-msg {
      line-height: 1.32;
      word-break: break-word;
    }
    .db-soc-msg strong { color: #7dd3fc; }
    .db-soc-msg.sys { color: #fde047; font-style: italic; }
    .db-soc-emotes {
      display: flex;
      gap: 4px;
      flex-wrap: wrap;
    }
    .db-soc-emote {
      background: rgba(255, 255, 255, 0.07);
      border: 1px solid rgba(255, 255, 255, 0.14);
      color: #e2e8f0;
      border-radius: 999px;
      padding: 3px 8px;
      font-size: 0.73rem;
      font-weight: 700;
      cursor: pointer;
    }
    .db-soc-emote:hover {
      background: rgba(168, 85, 247, 0.28);
      border-color: #c084fc;
    }
    .db-soc-form {
      display: flex;
      gap: 6px;
    }
    .db-soc-input {
      flex: 1;
      background: rgba(6, 10, 22, 0.75);
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: 10px;
      padding: 6px 10px;
      color: #fff;
      font-size: 0.82rem;
      outline: none;
    }
    .db-soc-input:focus {
      border-color: #00b4ff;
    }
    .db-soc-lb {
      max-height: 190px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 5px;
      font-size: 0.8rem;
    }
    .db-soc-lb-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 6px 8px;
      border-radius: 9px;
      background: rgba(255, 255, 255, 0.05);
    }
    .db-soc-lb-row.me {
      background: rgba(0, 180, 255, 0.18);
      border: 1px solid rgba(56, 189, 248, 0.4);
      font-weight: 700;
    }
    .db-soc-mini-act {
      padding: 2px 7px;
      border-radius: 6px;
      font-size: 0.7rem;
      font-weight: 700;
      border: 1px solid rgba(255,255,255,0.2);
      background: rgba(255,255,255,0.08);
      color: #fff;
      cursor: pointer;
      text-decoration: none;
    }
    .db-soc-mini-act:hover {
      background: rgba(34, 197, 94, 0.35);
      border-color: #4ade80;
    }
    .db-soc-toast {
      background: rgba(15, 23, 42, 0.92);
      border: 1px solid rgba(56, 189, 248, 0.45);
      color: #f8fafc;
      padding: 6px 12px;
      border-radius: 12px;
      font-size: 0.79rem;
      font-weight: 600;
      box-shadow: 0 8px 20px rgba(0,0,0,0.45);
      animation: dbSocPop 0.2s ease;
    }
    .db-challenge-banner {
      position: fixed;
      top: 18px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 10000;
      background: linear-gradient(135deg, rgba(15, 23, 42, 0.96), rgba(30, 27, 75, 0.96));
      border: 2px solid #f59e0b;
      box-shadow: 0 18px 48px rgba(0, 0, 0, 0.75), 0 0 28px rgba(245, 158, 11, 0.45);
      border-radius: 18px;
      padding: 12px 18px;
      color: #fff;
      font-family: 'Fredoka', 'Plus Jakarta Sans', system-ui, sans-serif;
      display: flex;
      align-items: center;
      gap: 14px;
      max-width: min(520px, calc(100vw - 24px));
      animation: dbSocPop 0.25s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .db-challenge-join {
      background: linear-gradient(180deg, #22c55e, #16a34a);
      color: #fff;
      border: 1px solid rgba(255,255,255,0.4);
      padding: 7px 14px;
      border-radius: 999px;
      font-weight: 800;
      font-size: 0.82rem;
      text-decoration: none;
      white-space: nowrap;
      box-shadow: 0 4px 14px rgba(34, 197, 94, 0.45);
    }
    .db-challenge-dismiss {
      background: rgba(255,255,255,0.1);
      color: #cbd5e1;
      border: 1px solid rgba(255,255,255,0.2);
      border-radius: 999px;
      padding: 5px 10px;
      font-size: 0.75rem;
      cursor: pointer;
    }
    .db-countdown-overlay {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 9999;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      font-family: 'Fredoka', system-ui, sans-serif;
    }
    .db-countdown-num {
      font-size: clamp(4.5rem, 14vw, 8.5rem);
      font-weight: 900;
      color: #fde047;
      text-shadow: 0 10px 35px rgba(0,0,0,0.85), 0 0 40px rgba(250, 204, 21, 0.75);
      animation: dbCountPulse 0.85s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    .db-countdown-sub {
      font-size: 1.15rem;
      font-weight: 800;
      color: #38bdf8;
      background: rgba(13, 20, 41, 0.88);
      border: 1.5px solid rgba(56, 189, 248, 0.5);
      padding: 6px 16px;
      border-radius: 999px;
      margin-bottom: 10px;
      box-shadow: 0 8px 24px rgba(0,0,0,0.6);
    }
    @keyframes dbCountPulse {
      0% { transform: scale(0.35); opacity: 0; }
      35% { transform: scale(1.18); opacity: 1; }
      80% { transform: scale(1); opacity: 1; }
      100% { transform: scale(1.35); opacity: 0; }
    }
    .db-spec-banner {
      position: fixed;
      top: 14px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 9500;
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      justify-content: center;
      gap: 6px;
      background: rgba(13, 20, 41, 0.92);
      border: 1.5px solid rgba(56, 189, 248, 0.55);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      padding: 6px 12px;
      border-radius: 999px;
      color: #f8fafc;
      font-family: 'Fredoka', 'Plus Jakarta Sans', system-ui, sans-serif;
      font-size: 0.82rem;
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.2);
      max-width: calc(100vw - 24px);
    }
    .db-spec-banner[hidden] { display: none !important; }
    .db-spec-label {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 0 4px;
      white-space: nowrap;
    }
    @media (max-width: 700px) {
      .db-social-dock { bottom: 86px; left: 10px; }
      .db-social-dock.is-hidden { bottom: max(10px, env(safe-area-inset-bottom, 10px)); left: 10px; }
      .db-soc-pill-bar { padding: 5px 8px; gap: 4px; max-width: calc(100vw - 20px); border-radius: 16px; }
      .db-soc-btn { padding: 4px 8px; font-size: 0.73rem; }
    }
  `;
  document.head.appendChild(style);

  const cursorLayer = document.createElement('div');
  cursorLayer.className = 'db-cursor-layer';
  document.body.appendChild(cursorLayer);

  const dock = document.createElement('aside');
  dock.id = 'db-social-dock';
  dock.className = 'db-social-dock' + (hasNativeChat ? ' db-social-Dock-right' : '');

  const toastBox = document.createElement('div');
  toastBox.style.cssText = 'display:flex;flex-direction:column;gap:4px;pointer-events:none;';

  const panel = document.createElement('div');
  panel.className = 'db-soc-panel';
  panel.hidden = true; // Start collapsed so the game canvas & start modal are unobstructed

  panel.innerHTML = `
    <div class="db-soc-head">
      <div class="db-soc-tabs">
        ${hasNativeChat ? '' : '<button type="button" class="db-soc-tab active" data-tab="chat">💬 Chat</button>'}
        <button type="button" class="db-soc-tab ${hasNativeChat ? 'active' : ''}" data-tab="room">🟢 Room (<span id="db-soc-room-cnt">1</span>)</button>
        <button type="button" class="db-soc-tab" data-tab="global">🌐 All (<span id="db-soc-global-cnt">1</span>)</button>
        <button type="button" class="db-soc-tab" data-tab="top">🏆 Top 10</button>
      </div>
      <button type="button" class="db-soc-emote" id="db-soc-min" title="Minimize">✕</button>
    </div>
    <div id="db-soc-pane-chat" ${hasNativeChat ? 'hidden' : ''}>
      <div class="db-soc-log" id="db-soc-log"></div>
      <div class="db-soc-emotes" style="margin-top:6px;">
        <button type="button" class="db-soc-emote" data-emote="wave" data-msg="👋 Hey everyone!">👋 Wave</button>
        <button type="button" class="db-soc-emote" data-emote="cheer" data-msg="👏 GG!">👏 GG</button>
        <button type="button" class="db-soc-emote" data-emote="dance" data-msg="💃 Let's dance!">💃 Dance</button>
        <button type="button" class="db-soc-emote" data-emote="backflip" data-msg="🤸 Backflip!">🤸 Flip</button>
        <button type="button" class="db-soc-emote" data-emote="salute" data-msg="🫡 Respect!">🫡 Salute</button>
        <button type="button" class="db-soc-emote" data-emote="dab" data-msg="😎 Dab!">😎 Dab</button>
        <button type="button" class="db-soc-emote" data-emote="spin" data-msg="🔥 Let's go!">🔥 Hype</button>
        <button type="button" class="db-soc-emote" data-emote="drink" data-msg="🍹 Cheers!">🍹 Cheers</button>
      </div>
      <div class="db-soc-emotes" style="margin-top:4px;gap:3px;">
        <button type="button" class="db-soc-emote db-soc-emoji" data-emoji="😂">😂</button>
        <button type="button" class="db-soc-emote db-soc-emoji" data-emoji="🔥">🔥</button>
        <button type="button" class="db-soc-emote db-soc-emoji" data-emoji="💯">💯</button>
        <button type="button" class="db-soc-emote db-soc-emoji" data-emoji="👑">👑</button>
        <button type="button" class="db-soc-emote db-soc-emoji" data-emoji="🎉">🎉</button>
        <button type="button" class="db-soc-emote db-soc-emoji" data-emoji="😎">😎</button>
        <button type="button" class="db-soc-emote db-soc-emoji" data-emoji="❤️">❤️</button>
      </div>
      <form class="db-soc-form" id="db-soc-form" style="margin-top:6px;">
        <input class="db-soc-input" id="db-soc-input" maxlength="160" autocomplete="off" placeholder="Press / to chat or /help…">
        <button type="submit" class="db-soc-btn active">Send</button>
      </form>
    </div>
    <div id="db-soc-pane-room" ${hasNativeChat ? '' : 'hidden'}>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;padding:4px 6px;border-radius:8px;background:rgba(255,255,255,0.04);font-size:0.73rem;">
        <span style="color:#94a3b8;">Room: <strong style="color:#38bdf8;">${escapeHtml(effectiveRoomId)}</strong></span>
        <span style="display:flex;gap:4px;">
          <button type="button" class="db-soc-mini-act" id="db-soc-pub-room" title="Switch to main public room">🌐 Public</button>
          <button type="button" class="db-soc-mini-act" id="db-soc-priv-room" title="Create or join a private room code">+ Private</button>
        </span>
      </div>
      <form id="db-soc-priv-form" hidden style="display:flex;gap:6px;margin-bottom:6px;">
        <input class="db-soc-input" id="db-soc-priv-input" maxlength="28" autocomplete="off" placeholder="Room code (e.g. squad-vip)" style="flex:1;min-width:0;">
        <button type="submit" class="db-soc-mini-act" style="background:rgba(56,189,248,0.2);color:#e0f2fe;">Join</button>
      </form>
      <div id="db-soc-invite-box" hidden style="display:flex;gap:6px;margin-bottom:6px;">
        <input class="db-soc-input" id="db-soc-invite-input" readonly style="flex:1;min-width:0;">
        <button type="button" class="db-soc-mini-act" id="db-soc-invite-close">✕</button>
      </div>
      <div class="db-soc-lb" id="db-soc-room-list"></div>
    </div>
    <div id="db-soc-pane-global" hidden>
      <div class="db-soc-lb" id="db-soc-global-list"></div>
    </div>
    <div id="db-soc-pane-top" hidden>
      <div class="db-soc-lb" id="db-soc-top-list">Loading global rankings…</div>
    </div>
  `;

  const pillBar = document.createElement('div');
  pillBar.className = 'db-soc-pill-bar';
  pillBar.innerHTML = `
    ${hasNativeChat ? '' : '<button type="button" class="db-soc-btn" id="db-soc-chat-btn" title="Open Chat (/)">💬 Chat <span id="db-soc-unread" hidden style="background:#ef4444;color:#fff;border-radius:999px;padding:1px 6px;font-size:.66rem;font-weight:800;">0</span></button>'}
    <button type="button" class="db-soc-btn" id="db-soc-toggle">
      <span class="db-soc-online-dot"></span>
      <span id="db-soc-pill-label">🟢 1 in Room</span>
    </button>
    <button type="button" class="db-soc-btn" id="db-soc-watch-btn" title="Watch a player's POV">👁️ Watch</button>
    <button type="button" class="db-soc-btn" id="db-soc-voice-btn" title="Join / Leave Room Voice Chat">🎤 Voice</button>
    <button type="button" class="db-soc-btn" id="db-soc-mic-mute" title="Mute / Unmute Microphone" hidden>🔊 Mic</button>
    <button type="button" class="db-soc-btn" id="db-soc-match-btn" title="Start a synchronized 3-2-1-GO! match for everyone in this room">🚩 3-2-1 GO!</button>
    <button type="button" class="db-soc-btn active" id="db-soc-cursors-btn" title="Toggle live multiplayer cursors">🖱️ Cursors</button>
    <button type="button" class="db-soc-btn" id="db-soc-invite" title="Copy room invite link to play with friends">🔗 Invite</button>
    <button type="button" class="db-soc-btn db-soc-hide-btn" id="db-soc-hide" title="Hide communication bar" aria-label="Hide communication bar">✕</button>
  `;

  const restoreBtn = document.createElement('button');
  restoreBtn.type = 'button';
  restoreBtn.id = 'db-soc-restore';
  restoreBtn.className = 'db-soc-restore';
  restoreBtn.title = 'Show communication bar';
  restoreBtn.setAttribute('aria-label', 'Show communication bar');
  restoreBtn.hidden = true;
  restoreBtn.innerHTML = `<span class="db-soc-online-dot"></span><span>💬</span>`;

  dock.append(toastBox, panel, pillBar, restoreBtn);
  document.body.appendChild(dock);

  const watchPillBtn = pillBar.querySelector('#db-soc-watch-btn');
  if (watchPillBtn) {
    watchPillBtn.onclick = () => {
      if (mp.getSpectateTarget?.()) {
        mp.setSpectate?.(null);
        showMiniToast('🎥 Returned to your camera');
        return;
      }
      const next = mp.cycleSpectate?.(1);
      if (next) {
        showMiniToast(`👁️ Watching ${next.displayName || next.name || next.username}'s POV`);
      } else {
        panel.hidden = false;
        showMiniToast('👀 Nobody else in this room yet — check 🌐 All to watch players in other worlds!');
      }
    };
  }

  const logEl = panel.querySelector('#db-soc-log');
  const inputEl = panel.querySelector('#db-soc-input');
  const roomListEl = panel.querySelector('#db-soc-room-list');
  const globalListEl = panel.querySelector('#db-soc-global-list');
  const topListEl = panel.querySelector('#db-soc-top-list');
  const roomCntEl = panel.querySelector('#db-soc-room-cnt');
  const globalCntEl = panel.querySelector('#db-soc-global-cnt');
  const pillLabelEl = pillBar.querySelector('#db-soc-pill-label');
  const cursorsBtn = pillBar.querySelector('#db-soc-cursors-btn');

  let cursorsEnabled = true;
  try {
    cursorsEnabled = localStorage.getItem('bv_cursors_off') !== '1';
  } catch {
    cursorsEnabled = true;
  }
  if (cursorsBtn) {
    cursorsBtn.classList.toggle('active', cursorsEnabled);
    cursorLayer.style.display = cursorsEnabled ? '' : 'none';
    cursorsBtn.addEventListener('click', () => {
      cursorsEnabled = !cursorsEnabled;
      try {
        localStorage.setItem('bv_cursors_off', cursorsEnabled ? '0' : '1');
      } catch { /* storage blocked / quota exceeded */ }
      cursorsBtn.classList.toggle('active', cursorsEnabled);
      cursorLayer.style.display = cursorsEnabled ? '' : 'none';
      showMiniToast(cursorsEnabled ? '🖱️ Live multiplayer cursors ON' : '🖱️ Live multiplayer cursors hidden');
    });
  }

  // Live Remote Cursors Map: clientId -> { el, pillEl, lastTs }
  const remoteCursors = new Map();
  let lastLocalPointer = { x: Math.round(window.innerWidth * 0.5), y: Math.round(window.innerHeight * 0.5) };
  let lastCursorSendAt = 0;

  function spawnClickRipple(px, py, color) {
    if (!cursorsEnabled) return;
    const rip = document.createElement('div');
    rip.className = 'db-cursor-ripple';
    rip.style.left = `${px}px`;
    rip.style.top = `${py}px`;
    rip.style.setProperty('--cur-col', color || '#38bdf8');
    cursorLayer.appendChild(rip);
    setTimeout(() => rip.remove(), 580);
  }

  function spawnEmoteBurst(px, py, label) {
    const b = document.createElement('div');
    b.className = 'db-emote-burst';
    b.style.left = `${px}px`;
    b.style.top = `${py}px`;
    b.textContent = label;
    document.body.appendChild(b);
    setTimeout(() => b.remove(), 1600);
  }

  function handleRemoteCursor(payload) {
    if (!payload || !payload.clientId) return;
    const id = payload.clientId;
    const color = payload.avatarColor || '#00b4ff';
    const name = payload.displayName || payload.username || 'Player';
    const px = Math.max(4, Math.min(window.innerWidth - 20, Math.round((payload.nx ?? 0.5) * window.innerWidth)));
    const py = Math.max(4, Math.min(window.innerHeight - 20, Math.round((payload.ny ?? 0.5) * window.innerHeight)));

    let entry = remoteCursors.get(id);
    if (!entry) {
      const el = document.createElement('div');
      el.className = 'db-live-cursor';
      el.style.setProperty('--cur-col', color);
      el.innerHTML = `
        <svg class="db-cursor-svg" viewBox="0 0 24 24" fill="none">
          <path d="M4 3L11.2 20.2L14.2 13.8L20.6 10.8L4 3Z" fill="${escapeHtml(color)}" stroke="#ffffff" stroke-width="2" stroke-linejoin="round"/>
        </svg>
        <div class="db-cursor-pill"></div>
      `;
      cursorLayer.appendChild(el);
      entry = { el, pillEl: el.querySelector('.db-cursor-pill'), lastTs: Date.now(), px, py };
      remoteCursors.set(id, entry);
    }
    entry.lastTs = Date.now();
    entry.px = px;
    entry.py = py;
    entry.el.style.setProperty('--cur-col', color);
    entry.el.style.transform = `translate3d(${px}px, ${py}px, 0)`;
    if (entry.pillEl) {
      const actionTag = payload.hover ? ` • ${payload.hover}` : '';
      entry.pillEl.textContent = `${name}${actionTag}`;
    }
    if (payload.click) {
      spawnClickRipple(px, py, color);
    }
    if (payload.burst) {
      spawnEmoteBurst(px, py, payload.burst);
    }
  }

  // Clean up idle cursors after 8s of inactivity
  const cursorCleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [id, entry] of remoteCursors) {
      if (now - entry.lastTs > 8000) {
        entry.el.remove();
        remoteCursors.delete(id);
      }
    }
  }, 2500);

  const onPointerMove = (e) => {
    lastLocalPointer = { x: e.clientX, y: e.clientY };
    const now = performance.now();
    if (now - lastCursorSendAt < 75) return;
    lastCursorSendAt = now;
    if (document.pointerLockElement) return;
    const nx = Number((e.clientX / Math.max(1, window.innerWidth)).toFixed(3));
    const ny = Number((e.clientY / Math.max(1, window.innerHeight)).toFixed(3));
    const btn = e.target?.closest?.('button, a');
    const hover = btn ? (btn.textContent || '').trim().slice(0, 18) : '';
    mp.sendCursor?.({ nx, ny, hover });
  };
  const onPointerDown = (e) => {
    if (document.pointerLockElement) return;
    lastLocalPointer = { x: e.clientX, y: e.clientY };
    const nx = Number((e.clientX / Math.max(1, window.innerWidth)).toFixed(3));
    const ny = Number((e.clientY / Math.max(1, window.innerHeight)).toFixed(3));
    mp.sendCursor?.({ nx, ny, click: true });
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerdown', onPointerDown, { passive: true });

  function showMiniToast(text) {
    const t = document.createElement('div');
    t.className = 'db-soc-toast';
    t.textContent = text;
    toastBox.appendChild(t);
    setTimeout(() => t.remove(), 3000);
  }

  function playAlertTone(freq = 660, dur = 0.14) {
    try {
      const gainVal = getEffectiveGain(0.14);
      if (gainVal <= 0) return;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!alertAudioCtx || alertAudioCtx.state === 'closed') {
        alertAudioCtx = new Ctx();
      }
      if (alertAudioCtx.state === 'suspended') {
        alertAudioCtx.resume().catch(() => {});
      }
      const ctx = alertAudioCtx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(gainVal, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch {}
  }

  function showChallengeBanner(msg) {
    if (!msg) return;
    document.querySelectorAll('.db-challenge-banner').forEach((el) => el.remove());
    const sender = msg.fromDisplay || msg.from || 'A friend';
    const title = msg.gameTitle || 'DashBlox';
    const href = safeGameHref(msg.gameHref, 'play.html');
    const banner = document.createElement('div');
    banner.className = 'db-challenge-banner';
    banner.innerHTML = `
      <span style="font-size:1.55rem;">⚔️</span>
      <div style="flex:1;min-width:0;">
        <div style="font-weight:800;font-size:0.92rem;color:#fde047;">${escapeHtml(sender)} challenged you!</div>
        <div style="font-size:0.78rem;color:#e2e8f0;">Come play <strong>${escapeHtml(title)}</strong> together right now!</div>
      </div>
      <a class="db-challenge-join" href="${escapeHtml(href)}">▶ Accept &amp; Join</a>
      <button type="button" class="db-challenge-dismiss">✕</button>
    `;
    banner.querySelector('.db-challenge-dismiss')?.addEventListener('click', () => banner.remove());
    document.body.appendChild(banner);
    playAlertTone(587, 0.12);
    setTimeout(() => playAlertTone(880, 0.18), 130);
    setTimeout(() => banner.remove(), 12000);
  }

  let activeCountdownTimer = null;
  function runMatchCountdown(starterName) {
    if (activeCountdownTimer) clearInterval(activeCountdownTimer);
    document.querySelectorAll('.db-countdown-overlay').forEach((el) => el.remove());
    const wrap = document.createElement('div');
    wrap.className = 'db-countdown-overlay';
    document.body.appendChild(wrap);
    const steps = ['3', '2', '1', 'GO! 🚀'];
    let idx = 0;
    const renderStep = () => {
      if (idx >= steps.length) {
        clearInterval(activeCountdownTimer);
        activeCountdownTimer = null;
        wrap.remove();
        window.dispatchEvent(new CustomEvent('dashblox:match-start', { detail: { starterName } }));
        return;
      }
      const label = steps[idx];
      const isGo = idx === steps.length - 1;
      playAlertTone(isGo ? 987 : 523, isGo ? 0.28 : 0.14);
      wrap.innerHTML = `
        <div class="db-countdown-sub">🚩 ${escapeHtml(starterName || 'Player')} started a Room Match!</div>
        <div class="db-countdown-num" style="color:${isGo ? '#4ade80' : '#fde047'};">${label}</div>
      `;
      idx += 1;
    };
    renderStep();
    activeCountdownTimer = setInterval(renderStep, 900);
  }

  let unreadCount = 0;
  const unreadEl = pillBar.querySelector('#db-soc-unread');
  function syncUnread() {
    if (!unreadEl) return;
    unreadEl.hidden = unreadCount <= 0;
    unreadEl.textContent = unreadCount > 9 ? '9+' : String(unreadCount);
  }

  function appendChat(author, text, isSys = false, rawUsername = null) {
    if (!logEl) return;
    if (!isSys && panel.hidden) {
      unreadCount++;
      syncUnread();
    }
    const div = document.createElement('div');
    div.className = 'db-soc-msg' + (isSys ? ' sys' : '');
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (isSys) {
      div.textContent = `[${timeStr}] ${text}`;
    } else {
      const targetUser = rawUsername || author;
      const role = getRole(targetUser);
      const roleBadge = role === 'owner' ? '👑 ' : (role === 'admin' ? '🛡️ ' : '');
      const tSpan = document.createElement('span');
      tSpan.textContent = `[${timeStr}] `;
      tSpan.style.cssText = 'opacity:0.55;font-size:0.68rem;';
      const strong = document.createElement('strong');
      strong.textContent = `${roleBadge}${author}: `;
      if (role === 'owner') strong.style.color = '#facc15';
      else if (role === 'admin') strong.style.color = '#38bdf8';
      const span = document.createElement('span');
      span.textContent = text;
      div.append(tSpan, strong, span);
      const isSelf = session && String(targetUser).toLowerCase() === String(session.username || '').toLowerCase();
      if (!isSelf && targetUser && targetUser !== 'DashGuard') {
        const rep = document.createElement('button');
        rep.type = 'button';
        rep.textContent = '🚩';
        rep.title = `Report ${author} to DashGuard`;
        rep.style.cssText = 'margin-left:6px;background:none;border:none;cursor:pointer;font-size:0.75rem;opacity:0.65;padding:0 2px;';
        rep.onclick = () => {
          const rate = checkInteractionRate(session?.username || 'Player', 'report');
          if (!rate.allowed) {
            appendChat('', `🛡️ DashGuard: ${rate.reason}`, true);
            return;
          }
          reportSafetyIncident({
            room: effectiveRoomId,
            reporter: session?.username || 'Player',
            target: targetUser,
            category: 'player_report',
            severity: 'medium',
            excerpt: text,
            actionTaken: 'player_reported',
          });
          appendChat('', `🛡️ DashGuard: Reported ${author}.`, true);
        };
        const blk = document.createElement('button');
        blk.type = 'button';
        blk.textContent = '🔇';
        blk.title = `Mute ${author}`;
        blk.style.cssText = 'background:none;border:none;cursor:pointer;font-size:0.75rem;opacity:0.65;padding:0 2px;';
        blk.onclick = () => {
          blockUser(targetUser);
          appendChat('', `🛡️ DashGuard: Muted ${author}.`, true);
        };
        div.append(rep, blk);
      }
    }
    logEl.appendChild(div);
    while (logEl.children.length > 50) logEl.removeChild(logEl.firstChild);
    logEl.scrollTop = logEl.scrollHeight;
  }

  appendChat('', `🌐 Live in ${modeInfo.title} (${effectiveRoomId}) · 🛡️ DashGuard Active`, true);

  // Load recent room chat history from Supabase
  fetchChatHistory(effectiveRoomId, 15).then((rows) => {
    rows.forEach((r) => appendChat(r.display_name || r.username, r.message, r.kind === 'system', r.username));
  }).catch(() => {});

  // Prevent game hotkeys from firing while typing in social chat input
  if (inputEl) {
    inputEl.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') inputEl.blur();
    });
    inputEl.addEventListener('keyup', (e) => e.stopPropagation());
  }

  panel.querySelector('#db-soc-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const txt = (inputEl?.value || '').trim();
    if (!txt) return;
    inputEl.value = '';
    const lower = txt.toLowerCase();
    if (lower === '/help') {
      appendChat('', '💬 Commands: /help, /clear, /shrug, /cheers, /rules, /report <user> <reason>', true);
      return;
    }
    if (lower === '/clear') {
      if (logEl) logEl.innerHTML = '';
      appendChat('', '🧹 Chat cleared.', true);
      return;
    }
    if (lower === '/shrug') {
      const res = mp.sendChat('¯\\_(ツ)_/¯');
      if (res?.ok !== false) appendChat(session.displayName || session.username, '¯\\_(ツ)_/¯');
      return;
    }
    if (lower === '/cheers') {
      const res = mp.sendChat('🍹 Cheers everyone!');
      if (res?.ok !== false) appendChat(session.displayName || session.username, '🍹 Cheers everyone!');
      mp.sendEmote('drink');
      return;
    }
    if (lower === '/rules') {
      appendChat('', `🛡️ DashGuard Rules: ${COMMUNITY_RULES.join(' | ')}`, true);
      return;
    }
    if (lower.startsWith('/report ')) {
      const parts = txt.slice(8).trim().split(/\s+/);
      const target = parts.shift();
      const reason = parts.join(' ') || 'Reported via /report';
      if (target) {
        reportSafetyIncident({
          room: effectiveRoomId,
          reporter: session?.username || 'Player',
          target,
          category: 'player_report',
          severity: 'medium',
          excerpt: reason,
          actionTaken: 'player_reported',
        });
        appendChat('', `🛡️ DashGuard: Report submitted against ${target}.`, true);
      } else {
        appendChat('', '🛡️ DashGuard: Usage: /report <username> <reason>', true);
      }
      return;
    }
    const res = mp.sendChat(txt);
    if (res?.ok !== false) {
      appendChat(session.displayName || session.username, res?.payload?.text || txt);
    }
  });

  panel.querySelectorAll('.db-soc-emoji').forEach((btn) => {
    btn.addEventListener('click', () => {
      const emo = btn.dataset.emoji || '';
      if (!emo) return;
      if (inputEl && inputEl.value.trim()) {
        inputEl.value += emo;
        inputEl.focus();
      } else {
        const res = mp.sendChat(emo);
        if (res?.ok !== false) {
          appendChat(session.displayName || session.username, res?.payload?.text || emo);
        }
      }
    });
  });

  panel.querySelectorAll('[data-emote]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const emote = btn.dataset.emote || 'wave';
      const msg = btn.dataset.msg || `👋 ${emote}`;
      const res = mp.sendChat(msg);
      if (res?.ok === false) return;
      appendChat(session.displayName || session.username, res?.payload?.text || msg);
      mp.sendEmote(emote);
      spawnEmoteBurst(lastLocalPointer.x, lastLocalPointer.y, msg);
      const nx = Number((lastLocalPointer.x / Math.max(1, window.innerWidth)).toFixed(3));
      const ny = Number((lastLocalPointer.y / Math.max(1, window.innerHeight)).toFixed(3));
      mp.sendCursor?.({ nx, ny, burst: msg });
    });
  });

  panel.querySelectorAll('.db-soc-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      panel.querySelectorAll('.db-soc-tab').forEach((b) => b.classList.toggle('active', b === tab));
      const t = tab.dataset.tab;
      const cPane = panel.querySelector('#db-soc-pane-chat');
      const rPane = panel.querySelector('#db-soc-pane-room');
      const gPane = panel.querySelector('#db-soc-pane-global');
      const tPane = panel.querySelector('#db-soc-pane-top');
      if (cPane) cPane.hidden = t !== 'chat';
      if (rPane) rPane.hidden = t !== 'room';
      if (gPane) gPane.hidden = t !== 'global';
      if (tPane) tPane.hidden = t !== 'top';
      if (t === 'top') refreshGlobalTop();
      if (t === 'room') refreshRoomList();
      if (t === 'global') refreshGlobalOnlineList();
    });
  });

  panel.querySelector('#db-soc-min')?.addEventListener('click', () => {
    panel.hidden = true;
  });
  function openChatTab() {
    if (dockHidden) setDockHidden(false);
    panel.hidden = false;
    unreadCount = 0;
    syncUnread();
    panel.querySelector('.db-soc-tab[data-tab="chat"]')?.click();
    inputEl?.focus();
  }
  pillBar.querySelector('#db-soc-chat-btn')?.addEventListener('click', () => {
    if (!panel.hidden && !panel.querySelector('#db-soc-pane-chat')?.hidden) {
      panel.hidden = true;
    } else {
      openChatTab();
    }
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (!hasNativeChat && inputEl) {
        e.preventDefault();
        openChatTab();
      }
    }
  });
  pillBar.querySelector('#db-soc-toggle')?.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    if (!panel.hidden) {
      unreadCount = 0;
      syncUnread();
      refreshRoomList();
      refreshGlobalOnlineList();
      refreshGlobalTop();
    }
  });

  let dockHidden = false;
  function setDockHidden(hidden, persist = true) {
    dockHidden = !!hidden;
    if (dockHidden) panel.hidden = true;
    pillBar.hidden = dockHidden;
    restoreBtn.hidden = !dockHidden;
    dock.classList.toggle('is-hidden', dockHidden);
    if (persist) {
      try { localStorage.setItem('bv_social_dock_hidden', dockHidden ? '1' : '0'); } catch {}
    }
  }
  try {
    if (localStorage.getItem('bv_social_dock_hidden') === '1') {
      setDockHidden(true, false);
    }
  } catch {}
  pillBar.querySelector('#db-soc-hide')?.addEventListener('click', () => setDockHidden(true));
  restoreBtn.addEventListener('click', () => setDockHidden(false));

  const voiceBtn = pillBar.querySelector('#db-soc-voice-btn');
  const micMuteBtn = pillBar.querySelector('#db-soc-mic-mute');
  function syncVoiceButtons(active, muted) {
    if (voiceBtn) {
      voiceBtn.classList.toggle('active', !!active);
      voiceBtn.textContent = active ? '🎙️ Voice ON' : '🎤 Voice';
    }
    if (micMuteBtn) {
      micMuteBtn.hidden = !active;
      micMuteBtn.textContent = muted ? '🔇 Muted' : '🔊 Mic';
      micMuteBtn.classList.toggle('active', active && !muted);
    }
  }
  voiceBtn?.addEventListener('click', async () => {
    if (mp.isVoiceActive?.()) {
      mp.leaveVoice?.();
      syncVoiceButtons(false, false);
      showMiniToast('🎤 Left room voice chat');
    } else {
      if (voiceBtn) voiceBtn.textContent = '⏳ Connecting…';
      const ok = await mp.joinVoice?.();
      syncVoiceButtons(ok, mp.isMicMuted?.());
      if (ok) {
        showMiniToast('🎙️ Voice chat connected!');
        appendChat('', '🎙️ You joined room voice chat.', true);
      } else {
        showMiniToast('🎤 Microphone permission denied or unavailable.');
      }
    }
  });
  micMuteBtn?.addEventListener('click', () => {
    const muted = mp.toggleMicMute?.();
    syncVoiceButtons(mp.isVoiceActive?.(), muted);
    showMiniToast(muted ? '🔇 Microphone muted' : '🔊 Microphone live');
  });

  pillBar.querySelector('#db-soc-match-btn')?.addEventListener('click', () => {
    const starter = session.displayName || session.username || 'Player';
    mp.sendEvent?.('match_countdown', { starter });
    appendChat('', `🚩 ${starter} started a 3-2-1-GO! Room Match!`, true);
    runMatchCountdown(starter);
  });

  pillBar.querySelector('#db-soc-invite')?.addEventListener('click', async () => {
    const url = new URL(location.href);
    const inviteStr = url.toString();
    try {
      await navigator.clipboard.writeText(inviteStr);
      showMiniToast('🔗 Room invite link copied!');
    } catch {
      const box = panel.querySelector('#db-soc-invite-box');
      const inp = panel.querySelector('#db-soc-invite-input');
      if (box && inp) {
        panel.hidden = false;
        panel.querySelector('#db-soc-tab-room')?.click();
        inp.value = inviteStr;
        box.hidden = false;
        inp.focus();
        inp.select();
      }
    }
  });
  panel.querySelector('#db-soc-invite-close')?.addEventListener('click', () => {
    const box = panel.querySelector('#db-soc-invite-box');
    if (box) box.hidden = true;
  });

  panel.querySelector('#db-soc-pub-room')?.addEventListener('click', () => {
    const url = new URL(location.href);
    if (!url.searchParams.has('room')) {
      showMiniToast('🌐 You are already in the main public room!');
      return;
    }
    url.searchParams.delete('room');
    location.href = url.toString();
  });

  const privForm = panel.querySelector('#db-soc-priv-form');
  const privInput = panel.querySelector('#db-soc-priv-input');
  panel.querySelector('#db-soc-priv-room')?.addEventListener('click', () => {
    if (!privForm || !privInput) return;
    const defaultCode = `${(session.username || 'squad').toLowerCase()}-vip`;
    privForm.hidden = !privForm.hidden;
    if (!privForm.hidden) {
      if (!privInput.value) privInput.value = defaultCode;
      privInput.focus();
      privInput.select();
    }
  });
  privForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const clean = (privInput?.value || '').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 28);
    if (!clean) return;
    const url = new URL(location.href);
    url.searchParams.set('room', clean);
    location.href = url.toString();
  });

  let globalOnlineMap = {};
  function updateGlobalOnline(onlineMap) {
    globalOnlineMap = onlineMap || {};
    const entries = Object.values(globalOnlineMap);
    if (globalCntEl) globalCntEl.textContent = String(Math.max(1, entries.length));
    refreshGlobalOnlineList();
  }

  function refreshGlobalOnlineList() {
    if (!globalListEl) return;
    const entries = Object.values(globalOnlineMap);
    const list = entries.length ? entries : [{
      username: session.username,
      displayName: session.displayName || session.username,
      avatarColor: session.avatarColor || '#00b4ff',
      status: `Playing ${modeInfo.title}`,
      game: `${modeInfo.href}${location.search}`,
    }];
    const myFriends = new Set((getFriends(session.username) || []).map((f) => String(f.username || '').toLowerCase()));
    const myUname = String(session.username || '').toLowerCase();

    globalListEl.innerHTML = '';
    list.forEach((p) => {
      const pUname = String(p.username || '').toLowerCase();
      const isMe = pUname === myUname;
      const isFriend = myFriends.has(pUname);
      const row = document.createElement('div');
      row.className = `db-soc-lb-row ${isMe ? 'me' : ''}`;
      row.innerHTML = `
        <div style="display:flex;align-items:center;gap:6px;min-width:0;">
          <i style="width:10px;height:10px;border-radius:3px;background:${safeColor(p.avatarColor, '#38bdf8')};display:inline-block;flex-shrink:0;"></i>
          <div style="min-width:0;">
            <div style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(p.displayName || p.username)}${isMe ? ' (You)' : ''}${isFriend ? ' ⭐' : ''}</div>
            <div style="font-size:0.7rem;color:#7dd3fc;">${escapeHtml(p.status || 'In Hub')}</div>
          </div>
        </div>
        <div class="db-soc-act-wrap" style="display:flex;gap:4px;flex-shrink:0;"></div>
      `;
      const actWrap = row.querySelector('.db-soc-act-wrap');
      if (!isMe && actWrap) {
        if (!isFriend && p.username) {
          const addB = document.createElement('button');
          addB.type = 'button';
          addB.className = 'db-soc-mini-act';
          addB.textContent = '+Friend';
          addB.onclick = () => {
            try {
              addFriend(session.username, p.username, {
                username: p.username,
                displayName: p.displayName || p.username,
                avatarColor: p.color,
              });
              showMiniToast(`⭐ Added ${p.displayName || p.username} as a friend!`);
              lobbyPresence?.sendWave?.(p.username);
              refreshGlobalOnlineList();
              refreshRoomList();
            } catch (err) {
              showMiniToast(err.message || 'Already friends');
            }
          };
          actWrap.appendChild(addB);
        }
        const waveB = document.createElement('button');
        waveB.type = 'button';
        waveB.className = 'db-soc-mini-act';
        waveB.textContent = '👋';
        waveB.title = `Wave at ${p.displayName || p.username}`;
        waveB.onclick = () => {
          lobbyPresence?.sendWave?.(p.username);
          showMiniToast(`👋 Waved at ${p.displayName || p.username}!`);
        };
        actWrap.appendChild(waveB);

        const challB = document.createElement('button');
        challB.type = 'button';
        challB.className = 'db-soc-mini-act';
        challB.style.background = 'rgba(245, 158, 11, 0.25)';
        challB.style.borderColor = '#f59e0b';
        challB.textContent = '⚔️';
        challB.title = `Challenge ${p.displayName || p.username} to join your ${modeInfo.title} room`;
        challB.onclick = () => {
          const myHref = `${modeInfo.href}${location.search}`;
          lobbyPresence?.sendChallenge?.(p.username, myHref, modeInfo.title);
          showMiniToast(`⚔️ Sent ${modeInfo.title} invite to ${p.displayName || p.username}!`);
        };
        actWrap.appendChild(challB);

        if (p.game) {
          const safeJoin = safeGameHref(p.game, '');
          if (safeJoin) {
            const watchA = document.createElement('a');
            watchA.className = 'db-soc-mini-act';
            watchA.style.background = 'rgba(56,189,248,0.28)';
            watchA.style.borderColor = '#38bdf8';
            watchA.href = `${safeJoin}${safeJoin.includes('?') ? '&' : '?'}watch=${encodeURIComponent(p.username || '')}`;
            watchA.textContent = '👁️ Watch';
            watchA.title = `Jump in and watch ${p.displayName || p.username}'s POV`;
            actWrap.appendChild(watchA);

            const joinA = document.createElement('a');
            joinA.className = 'db-soc-mini-act';
            joinA.style.background = 'rgba(34,197,94,0.28)';
            joinA.style.borderColor = '#4ade80';
            joinA.href = safeJoin;
            joinA.textContent = '▶ Join';
            actWrap.appendChild(joinA);
          }
        }
      }
      globalListEl.appendChild(row);
    });
  }

  function refreshRoomList() {
    const remotes = [...mp.remotes.values()];
    const total = remotes.length + 1;
    if (roomCntEl) roomCntEl.textContent = String(total);
    if (pillLabelEl) pillLabelEl.textContent = `🟢 ${total} in ${modeInfo.title}`;
    if (!roomListEl) return;
    const myFriends = new Set((getFriends(session.username) || []).map((f) => String(f.username || '').toLowerCase()));
    const all = [
      {
        username: session.username,
        name: `${session.displayName || session.username} (You)`,
        color: session.avatarColor || '#00b4ff',
        stage: mp.localStats.stage,
        coins: mp.localStats.coins,
        me: true,
      },
      ...remotes.map((r) => ({
        clientId: r.clientId,
        username: r.username,
        name: r.displayName || r.username,
        color: r.color || '#38bdf8',
        stage: r.stage || 0,
        coins: r.coins || 0,
        has3D: !!(r.group || r.hasCamPov || r.lastMoveAt),
        me: false,
      })),
    ].sort((a, b) => (b.coins - a.coins) || (b.stage - a.stage));

    roomListEl.innerHTML = '';
    all.forEach((p, i) => {
      const isFriend = !p.me && myFriends.has(String(p.username || '').toLowerCase());
      const isWatched = !p.me && p.clientId && mp.getSpectateTarget?.()?.clientId === p.clientId;
      const row = document.createElement('div');
      row.className = `db-soc-lb-row ${p.me ? 'me' : ''}`;
      row.innerHTML = `
        <span style="display:flex;align-items:center;gap:6px;min-width:0;">
          <i style="width:9px;height:9px;border-radius:3px;background:${safeColor(p.color, '#38bdf8')};display:inline-block;flex-shrink:0;"></i>
          <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">#${i + 1} ${escapeHtml(p.name)}${isFriend ? ' ⭐' : ''}${isWatched ? ' 👁️' : ''}</span>
        </span>
        <span style="display:flex;align-items:center;gap:4px;flex-shrink:0;">
          <strong style="color:#fde047;">${Number(p.coins || 0).toLocaleString()} ${p.stage ? `• S${p.stage}` : ''}</strong>
        </span>
      `;
      if (!p.me && p.username) {
        if (p.has3D && p.clientId) {
          const watchB = document.createElement('button');
          watchB.type = 'button';
          watchB.className = 'db-soc-mini-act';
          watchB.style.background = isWatched ? 'rgba(56,189,248,0.35)' : '';
          watchB.textContent = isWatched ? '👁️ Exit' : '👁️';
          watchB.title = isWatched ? 'Stop watching POV' : `Watch ${p.name}'s POV`;
          watchB.onclick = () => {
            const nextId = isWatched ? null : p.clientId;
            mp.setSpectate?.(nextId);
            showMiniToast(nextId ? `👁️ Watching ${p.name}'s POV` : '🎥 Returned to your camera');
            refreshRoomList();
          };
          row.lastElementChild.appendChild(watchB);
        }

        const boostB = document.createElement('button');
        boostB.type = 'button';
        boostB.className = 'db-soc-mini-act';
        boostB.style.borderColor = '#facc15';
        boostB.textContent = '⚡';
        boostB.title = `Send a Co-Op Hype Boost (+25 DB) to ${p.name}`;
        boostB.onclick = () => {
          const now = Date.now();
          if (now - (boostB._lastAt || 0) < 8000) {
            showMiniToast('⏳ Boost recharging (8s)…');
            return;
          }
          boostB._lastAt = now;
          mp.sendEvent?.('coop_boost', {
            toUsername: p.username,
            toDisplay: p.name,
            fromDisplay: session.displayName || session.username,
            bonus: 25,
          });
          showMiniToast(`⚡ Sent a +25 DB Hype Boost to ${p.name}!`);
          spawnEmoteBurst(lastLocalPointer.x, lastLocalPointer.y, `⚡ Boosted ${p.name}!`);
        };
        row.lastElementChild.appendChild(boostB);

        const waveB = document.createElement('button');
        waveB.type = 'button';
        waveB.className = 'db-soc-mini-act';
        waveB.textContent = '👋';
        waveB.title = `Wave at ${p.name}`;
        waveB.onclick = () => {
          lobbyPresence?.sendWave?.(p.username);
          showMiniToast(`👋 Waved at ${p.name}!`);
        };
        row.lastElementChild.appendChild(waveB);

        if (!isFriend) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'db-soc-mini-act';
          btn.textContent = '+Friend';
          btn.onclick = () => {
            try {
              addFriend(session.username, p.username, {
                username: p.username,
                displayName: p.displayName || p.username,
                avatarColor: p.color,
              });
              showMiniToast(`⭐ Added ${p.name} as a friend!`);
              lobbyPresence?.sendWave?.(p.username);
              refreshRoomList();
              refreshGlobalOnlineList();
            } catch (err) {
              showMiniToast(err.message || 'Already friends');
            }
          };
          row.lastElementChild.appendChild(btn);
        }
      }
      roomListEl.appendChild(row);
    });
  }

  async function refreshGlobalTop() {
    if (!topListEl) return;
    const rows = await fetchLeaderboard(modeInfo.mode, 10);
    if (!rows.length) {
      topListEl.innerHTML = '<div style="color:#94a3b8;padding:6px;">No scores yet — claim #1!</div>';
      return;
    }
    topListEl.innerHTML = rows.map((r, i) => {
      const isMe = String(r.username || '').toLowerCase() === String(session.username || '').toLowerCase();
      const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`;
      const val = modeInfo.mode === 'obby' && typeof r.best_time === 'number'
        ? `${r.best_time.toFixed(1)}s`
        : `${Number(r.score || 0).toLocaleString()} ${modeInfo.unit}`;
      return `
        <div class="db-soc-lb-row ${isMe ? 'me' : ''}">
          <span>${medal} ${escapeHtml(r.display_name || r.username || 'Player')}</span>
          <strong style="color:#fde047;">${val}</strong>
        </div>
      `;
    }).join('');
  }

  const specBanner = document.createElement('div');
  specBanner.className = 'db-spec-banner';
  specBanner.hidden = true;
  document.body.appendChild(specBanner);
  let lastSpecBoostAt = 0;

  function refreshSpectateBanner() {
    const target = mp.getSpectateTarget?.();
    if (watchPillBtn) {
      watchPillBtn.classList.toggle('active', !!target);
      watchPillBtn.textContent = target ? '👁️ Watching' : '👁️ Watch';
    }
    if (!target) {
      specBanner.hidden = true;
      return;
    }
    specBanner.hidden = false;
    const mode = mp.getSpectateMode?.() || 'pov';
    const name = escapeHtml(target.displayName || target.username || 'Player');
    specBanner.innerHTML = `
      <span class="db-spec-label">👁️ Watching <strong>${name}'s POV</strong></span>
      <button type="button" class="db-soc-mini-act" data-spec-act="prev" title="Previous player">◀</button>
      <button type="button" class="db-soc-mini-act" data-spec-act="next" title="Next player">▶</button>
      <button type="button" class="db-soc-mini-act" data-spec-act="mode" title="Toggle 1st-Person / 3rd-Person">🎥 ${mode === 'pov' ? '1st-Person' : '3rd-Person'}</button>
      <button type="button" class="db-soc-mini-act" data-spec-act="boost" style="border-color:#facc15" title="Send Co-Op Boost (+25 DB)">⚡ Boost</button>
      <button type="button" class="db-soc-mini-act" data-spec-act="exit" style="border-color:#f87171">✕ Exit</button>
    `;
    const pulseSpecBanner = () => {
      specBanner.animate?.([
        { transform: 'translateX(-50%) scale(1.07)' },
        { transform: 'translateX(-50%) scale(1)' },
      ], { duration: 200, easing: 'ease-out' });
    };
    specBanner.querySelector('[data-spec-act="prev"]').onclick = () => {
      sfx.click();
      haptic(10);
      mp.cycleSpectate?.(-1);
      pulseSpecBanner();
    };
    specBanner.querySelector('[data-spec-act="next"]').onclick = () => {
      sfx.click();
      haptic(10);
      mp.cycleSpectate?.(1);
      pulseSpecBanner();
    };
    specBanner.querySelector('[data-spec-act="mode"]').onclick = () => {
      sfx.click();
      haptic(10);
      const next = (mp.getSpectateMode?.() || 'pov') === 'pov' ? 'follow' : 'pov';
      mp.setSpectateMode?.(next);
      pulseSpecBanner();
      showMiniToast(next === 'pov' ? '🎥 Switched to 1st-Person POV' : '🎥 Switched to 3rd-Person Follow');
    };
    specBanner.querySelector('[data-spec-act="boost"]').onclick = () => {
      const now = Date.now();
      if (now - lastSpecBoostAt < 8000) {
        showMiniToast('⏳ Boost recharging (8s)…');
        return;
      }
      lastSpecBoostAt = now;
      mp.sendEvent?.('coop_boost', {
        toUsername: target.username,
        toDisplay: target.displayName || target.username,
        from: session.displayName || session.username,
      });
      showMiniToast(`⚡ Sent a Hype Boost to ${target.displayName || target.username}!`);
    };
    specBanner.querySelector('[data-spec-act="exit"]').onclick = () => {
      mp.setSpectate?.(null);
      showMiniToast('🎥 Returned to your camera');
    };
  }

  refreshRoomList();
  refreshGlobalOnlineList();
  refreshGlobalTop();
  refreshSpectateBanner();

  return {
    appendChat,
    showMiniToast,
    showChallengeBanner,
    runMatchCountdown,
    refreshRoomList,
    refreshGlobalTop,
    refreshSpectateBanner,
    updateGlobalOnline,
    handleRemoteCursor,
    setHidden: (hidden) => setDockHidden(hidden),
    isHidden: () => dockHidden,
    destroy() {
      if (activeCountdownTimer) clearInterval(activeCountdownTimer);
      clearInterval(cursorCleanupTimer);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      specBanner.remove();
      cursorLayer.remove();
      dock.remove();
      style.remove();
    },
  };
}

export function createMultiplayer({
  roomId,
  scene = null,
  session,
  equipped = {},
  withHitboxes = false,
  enableSocialHud = true,
  onConnected = null,
  onChat = null,
  onBlock = null,
  onEvent = null,
  onEmote = null,
  onPlayersChange = null,
}) {
  const remotes = new Map();
  let sendTimer = 0;
  let lastSentKey = '';
  const tmpTarget = new THREE.Vector3();
  const localStats = { stage: 0, coins: 0 };
  const modeInfo = MODE_MAP[roomId] || {
    mode: String(roomId || 'obby').replace(/[^a-z0-9_-]/gi, '').toLowerCase(),
    title: roomId || 'DashBlox World',
    href: typeof location !== 'undefined' ? location.pathname.split('/').pop() || 'play.html' : 'play.html',
    unit: 'pts',
  };

  let socialHud = null;
  let spectateClientId = null;
  let spectateMode = 'pov';
  let getLocalBots = null;
  let pendingWatch = typeof location !== 'undefined'
    ? (new URLSearchParams(location.search).get('watch') || '').trim().toLowerCase() || null
    : null;

  function tryAutoWatch(r) {
    if (!pendingWatch || !r || spectateClientId) return;
    const uname = String(r.username || '').trim().toLowerCase();
    if (uname && uname === pendingWatch) {
      pendingWatch = null;
      api.setSpectate(r.clientId);
      socialHud?.showMiniToast?.(`👁️ Watching ${r.displayName || r.username}'s POV`);
    }
  }

  // --- WebRTC Mesh Voice Chat ---
  let voiceActive = false;
  let micMuted = false;
  let localVoiceStream = null;
  const voicePeers = new Map(); // peerId -> { pc, audio }
  const VOICE_ICE = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
  };

  function closeVoicePeer(peerId) {
    const entry = voicePeers.get(peerId);
    if (!entry) return;
    try { entry.pc.close(); } catch { /* ignore */ }
    if (entry.audio) {
      try { entry.audio.srcObject = null; entry.audio.remove(); } catch { /* ignore */ }
    }
    voicePeers.delete(peerId);
  }

  function createVoicePeer(peerId, initiator) {
    if (!voiceActive || !localVoiceStream || !peerId) return null;
    if (voicePeers.has(peerId)) return voicePeers.get(peerId);
    const pc = new RTCPeerConnection(VOICE_ICE);
    const entry = { pc, audio: null };
    voicePeers.set(peerId, entry);

    for (const track of localVoiceStream.getTracks()) {
      pc.addTrack(track, localVoiceStream);
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        room.sendEvent('voice_sig', { to: peerId, kind: 'ice', candidate: e.candidate.toJSON() });
      }
    };

    pc.ontrack = (e) => {
      if (!entry.audio && typeof document !== 'undefined') {
        const audio = document.createElement('audio');
        audio.autoplay = true;
        audio.playsInline = true;
        audio.style.display = 'none';
        document.body.appendChild(audio);
        entry.audio = audio;
      }
      if (entry.audio) {
        entry.audio.srcObject = e.streams[0] || new MediaStream([e.track]);
        entry.audio.play?.().catch(() => {});
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        closeVoicePeer(peerId);
      }
    };

    if (initiator) {
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer).then(() => offer))
        .then((offer) => room.sendEvent('voice_sig', { to: peerId, kind: 'offer', sdp: offer }))
        .catch(() => closeVoicePeer(peerId));
    }
    return entry;
  }

  async function joinVoice() {
    if (voiceActive) return true;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
      return false;
    }
    try {
      localVoiceStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      voiceActive = true;
      micMuted = false;
      room.sendEvent('voice_join', { displayName: session?.displayName || session?.username || 'Player' });
      const myId = room.clientId;
      for (const peerId of remotes.keys()) {
        if (myId && peerId !== myId && myId < peerId) {
          createVoicePeer(peerId, true);
        }
      }
      return true;
    } catch {
      leaveVoice();
      return false;
    }
  }

  function leaveVoice() {
    const wasActive = voiceActive;
    voiceActive = false;
    micMuted = false;
    for (const peerId of [...voicePeers.keys()]) closeVoicePeer(peerId);
    if (localVoiceStream) {
      for (const t of localVoiceStream.getTracks()) t.stop();
      localVoiceStream = null;
    }
    if (wasActive) {
      try { room.sendEvent('voice_leave', {}); } catch { /* ignore */ }
    }
  }

  function toggleMicMute() {
    if (!localVoiceStream) return false;
    micMuted = !micMuted;
    for (const t of localVoiceStream.getAudioTracks()) t.enabled = !micMuted;
    return micMuted;
  }

  async function handleVoiceSignal(fromId, data) {
    if (!voiceActive || !localVoiceStream || !fromId || !data) return;
    if (data.to && data.to !== room.clientId) return;
    try {
      if (data.kind === 'offer' && data.sdp) {
        const entry = createVoicePeer(fromId, false);
        if (!entry) return;
        await entry.pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
        const answer = await entry.pc.createAnswer();
        await entry.pc.setLocalDescription(answer);
        room.sendEvent('voice_sig', { to: fromId, kind: 'answer', sdp: answer });
      } else if (data.kind === 'answer' && data.sdp) {
        const entry = voicePeers.get(fromId);
        if (entry && entry.pc.signalingState === 'have-local-offer') {
          await entry.pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
        }
      } else if (data.kind === 'ice' && data.candidate) {
        const entry = voicePeers.get(fromId);
        if (entry) {
          await entry.pc.addIceCandidate(new RTCIceCandidate(data.candidate));
        }
      }
    } catch { /* ignore signaling race */ }
  }

  function ensureRemote(meta) {
    let r = remotes.get(meta.clientId);
    if (r) return r;

    const avData = meta.avatar || {};
    const displayName = meta.displayName || meta.username || 'Player';
    let av = null;
    let hitHead = null;
    let hitBody = null;
    if (scene) {
      av = createAvatar(displayName, {
        ...avData,
        equipped: avData.equipped || {},
      });
      av.group.position.set(0, 2, 0);
      if (withHitboxes) {
        hitBody = new THREE.Mesh(
          new THREE.BoxGeometry(2.2, 3.6, 1.8),
          new THREE.MeshBasicMaterial({ visible: false }),
        );
        hitBody.position.set(0, 2.2, 0);
        hitBody.userData = { isHead: false, clientId: meta.clientId };
        hitHead = new THREE.Mesh(
          new THREE.BoxGeometry(1.5, 1.5, 1.5),
          new THREE.MeshBasicMaterial({ visible: false }),
        );
        hitHead.position.set(0, 4.8, 0);
        hitHead.userData = { isHead: true, clientId: meta.clientId };
        av.group.add(hitBody, hitHead);
      }
      scene.add(av.group);
    }

    r = {
      clientId: meta.clientId,
      username: meta.username || 'Player',
      displayName,
      color: avData.avatarColor || '#38bdf8',
      avatar: av,
      group: av ? av.group : null,
      hitHead,
      hitBody,
      targetPos: new THREE.Vector3(0, 2, 0),
      vel: new THREE.Vector3(),
      lastMoveAt: performance.now(),
      targetYaw: 0,
      targetCamYaw: 0,
      targetCamPitch: 0,
      camYaw: 0,
      camPitch: 0,
      targetCamPos: null,
      camPos: null,
      camFov: 60,
      hasCamPov: false,
      anim: 'idle',
      speed: 0,
      stage: meta.stage || 0,
      coins: meta.coins || 0,
      meta: {},
    };
    remotes.set(meta.clientId, r);
    return r;
  }

  function removeRemote(clientId) {
    closeVoicePeer(clientId);
    const r = remotes.get(clientId);
    if (!r) return;
    if (spectateClientId === clientId) {
      spectateClientId = null;
      socialHud?.refreshSpectateBanner?.();
    }
    if (scene && r.group) {
      r.group.visible = true;
      scene.remove(r.group);
      disposeObject3D(r.group);
    }
    remotes.delete(clientId);
  }

  function notifyPlayers() {
    socialHud?.refreshRoomList();
    if (!onPlayersChange) return;
    onPlayersChange([...remotes.values()]);
  }

  const effectiveRoomId = resolveRoomId(roomId);

  // Also broadcast presence into the global lobby channel so friends on Home see which game we're playing!
  let latestGlobalMap = {};
  const lobbyPresence = session ? joinLobbyChannel({
    username: session.username,
    displayName: session.displayName || session.username,
    avatarColor: session.avatarColor || '#00a2ff',
    status: `Playing ${modeInfo.title}`,
    game: `${modeInfo.href}${typeof location !== 'undefined' ? location.search : ''}`,
    gameTitle: modeInfo.title,
  }, {
    onPresenceSync(onlineMap) {
      latestGlobalMap = onlineMap || {};
      socialHud?.updateGlobalOnline?.(latestGlobalMap);
    },
    onWave(msg) {
      if (msg?.fromDisplay || msg?.from) {
        socialHud?.showMiniToast(`👋 ${msg.fromDisplay || msg.from} waved at you!`);
        socialHud?.appendChat('', `👋 ${msg.fromDisplay || msg.from} waved at you!`, true);
      }
    },
    onDm(msg) {
      if (msg?.fromDisplay || msg?.from) {
        socialHud?.showMiniToast(`💬 DM from ${msg.fromDisplay || msg.from}: ${msg.text}`);
        socialHud?.appendChat(`[DM] ${msg.fromDisplay || msg.from}`, msg.text);
      }
    },
    onChallenge(msg) {
      if (msg?.fromDisplay || msg?.from) {
        socialHud?.showChallengeBanner?.(msg);
      }
    },
  }) : null;

  const room = joinWorldRoom(
    effectiveRoomId,
    {
      username: session.username,
      displayName: session.displayName || session.username,
      avatar: { ...session, equipped },
    },
    {
      onConnected(id) {
        onConnected?.(id, effectiveRoomId);
      },
      onCursor(payload) {
        socialHud?.handleRemoteCursor?.(payload);
      },
      onPresenceSync(players) {
        const prevIds = new Set(remotes.keys());
        const activeIds = new Set(players.map((p) => p.clientId));
        for (const id of [...remotes.keys()]) {
          if (!activeIds.has(id)) {
            const leaving = remotes.get(id);
            if (leaving) socialHud?.appendChat('', `👋 ${leaving.displayName} left the room`, true);
            removeRemote(id);
          }
        }
        for (const p of players) {
          const isNew = !prevIds.has(p.clientId);
          const rem = ensureRemote(p);
          if (isNew) {
            socialHud?.appendChat('', `🟢 ${rem.displayName} joined the room!`, true);
            socialHud?.showMiniToast(`🟢 ${rem.displayName} joined!`);
          }
          tryAutoWatch(rem);
        }
        notifyPlayers();
      },
      onMove(payload) {
        let r = remotes.get(payload.clientId);
        if (!r) {
          r = ensureRemote({ clientId: payload.clientId, username: payload.username, displayName: payload.displayName || payload.username || 'Player' });
          notifyPlayers();
        }
        const now = performance.now();
        const dtNet = Math.max(0.016, Math.min(0.5, (now - r.lastMoveAt) / 1000));
        r.lastMoveAt = now;
        let nx = r.targetPos.x;
        let ny = r.targetPos.y;
        let nz = r.targetPos.z;
        if (Array.isArray(payload.pos)) {
          [nx, ny, nz] = payload.pos;
        } else if (payload.pos && typeof payload.pos === 'object') {
          nx = payload.pos.x;
          ny = payload.pos.y;
          nz = payload.pos.z;
        }
        r.vel.set((nx - r.targetPos.x) / dtNet, (ny - r.targetPos.y) / dtNet, (nz - r.targetPos.z) / dtNet);
        if (r.vel.lengthSq() > 2500) r.vel.set(0, 0, 0);
        r.targetPos.set(nx, ny, nz);

        if (typeof payload.yaw === 'number') r.targetYaw = payload.yaw;
        if (payload.anim) r.anim = payload.anim;
        if (typeof payload.speed === 'number') r.speed = payload.speed;
        if (payload.cam && typeof payload.cam === 'object') {
          const hadCam = r.hasCamPov;
          if (typeof payload.cam.yaw === 'number' && Number.isFinite(payload.cam.yaw)) r.targetCamYaw = payload.cam.yaw;
          if (typeof payload.cam.pitch === 'number' && Number.isFinite(payload.cam.pitch)) r.targetCamPitch = payload.cam.pitch;
          if (typeof payload.cam.fov === 'number' && Number.isFinite(payload.cam.fov)) r.camFov = payload.cam.fov;
          if (Array.isArray(payload.cam.pos) && payload.cam.pos.length === 3) {
            const [cx, cy, cz] = payload.cam.pos;
            if (!r.targetCamPos) r.targetCamPos = new THREE.Vector3(cx, cy, cz);
            else r.targetCamPos.set(cx, cy, cz);
            if (!r.camPos) r.camPos = new THREE.Vector3(cx, cy, cz);
          }
          r.hasCamPov = true;
          if (!hadCam) socialHud?.refreshRoomList?.();
        }
        tryAutoWatch(r);
        const statsChanged = (typeof payload.stage === 'number' && payload.stage !== r.stage)
          || (typeof payload.coins === 'number' && payload.coins !== r.coins);
        if (typeof payload.stage === 'number') r.stage = payload.stage;
        if (typeof payload.coins === 'number') r.coins = payload.coins;
        if (statsChanged) socialHud?.refreshRoomList();
      },
      onChat(payload) {
        const r = remotes.get(payload.clientId);
        if (r?.avatar?.showBubble && payload.text) {
          r.avatar.showBubble(payload.text);
        }
        socialHud?.appendChat(payload.username || r?.displayName || 'Player', payload.text, false, payload.rawUsername || payload.username);
        socialHud?.showMiniToast(`💬 ${payload.username || 'Player'}: ${payload.text}`);
        onChat?.(payload);
      },
      onBotNotice(notice) {
        socialHud?.appendChat('', notice, true);
        socialHud?.showMiniToast(notice);
      },
      onBlock(payload) {
        onBlock?.(payload.action, payload.data, payload);
      },
      onEvent(payload) {
        if (payload.type === 'swing') {
          const r = remotes.get(payload.clientId);
          r?.avatar?.swing?.();
        } else if (payload.type === 'edu_quiz' && payload.data) {
          socialHud?.showMiniToast(`🎓 ${payload.data.text}`);
          socialHud?.appendChat('', `🎓 ${payload.data.text}`, true);
        } else if (payload.type === 'match_countdown') {
          const starter = payload.data?.starter || payload.username || 'Player';
          socialHud?.appendChat('', `🚩 ${starter} started a 3-2-1-GO! Room Match!`, true);
          socialHud?.runMatchCountdown?.(starter);
        } else if (payload.type === 'voice_join') {
          if (isUserBlocked(payload.username || payload.data?.username)) return;
          const name = payload.data?.displayName || payload.username || 'Player';
          socialHud?.appendChat('', `🎙️ ${name} joined voice chat.`, true);
          if (voiceActive && payload.clientId && payload.clientId !== room.clientId) {
            createVoicePeer(payload.clientId, room.clientId < payload.clientId);
          }
        } else if (payload.type === 'voice_leave') {
          closeVoicePeer(payload.clientId);
        } else if (payload.type === 'voice_sig') {
          if (!isUserBlocked(payload.username)) {
            handleVoiceSignal(payload.clientId, payload.data);
          }
        } else if (payload.type === 'coop_boost' && payload.data) {
          const sender = payload.data.fromDisplay || payload.username || 'A friend';
          const targetU = String(payload.data.toUsername || '').toLowerCase();
          const myU = String(session.username || '').toLowerCase();
          const bonus = Number(payload.data.bonus) || 25;
          if (!targetU || targetU === myU) {
            addCoins(session.username, bonus);
            socialHud?.showMiniToast(`⚡ ${sender} sent you a +${bonus} DB Hype Boost!`);
            socialHud?.appendChat('', `⚡ ${sender} sent you a +${bonus} DB Hype Boost!`, true);
            window.dispatchEvent(new CustomEvent('dashblox:coop-boost', { detail: { sender, bonus } }));
          } else {
            socialHud?.appendChat('', `⚡ ${sender} boosted ${payload.data.toDisplay || payload.data.toUsername}!`, true);
          }
        }
        onEvent?.(payload);
      },
      onEmote(payload) {
        const r = remotes.get(payload.clientId);
        if (r?.avatar?.setEmote && payload.name) {
          r.avatar.setEmote(payload.name);
          r.avatar.showBubble?.(`✨ ${payload.name.toUpperCase()}!`);
        }
        onEmote?.(payload);
      },
    },
  );

  let unloaded = false;
  const onUnload = () => {
    if (unloaded) return;
    unloaded = true;
    leaveVoice();
    room.leave();
    lobbyPresence?.leave();
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('pagehide', onUnload);
  }

  function update(dt, localPos, localYaw, localAnim, localSpeed, stage = 0, coins = 0, camPov = null) {
    if (stage !== localStats.stage || coins !== localStats.coins) {
      localStats.stage = stage;
      localStats.coins = coins;
      socialHud?.refreshRoomList();
    }
    sendTimer += dt;
    if (sendTimer >= 0.066) {
      sendTimer = 0;
      const px = Number((localPos?.x || 0).toFixed(2));
      const py = Number((localPos?.y || 0).toFixed(2));
      const pz = Number((localPos?.z || 0).toFixed(2));
      const ry = Number((localYaw || 0).toFixed(2));
      const sp = Number((localSpeed || 0).toFixed(2));
      let cam = null;
      if (camPov && typeof camPov === 'object') {
        const cy = Number((camPov.yaw || 0).toFixed(3));
        const cp = Number((camPov.pitch || 0).toFixed(3));
        const cf = camPov.fov ? Math.round(camPov.fov) : 60;
        const cpos = Array.isArray(camPov.pos)
          ? camPov.pos.map((v) => Number((v || 0).toFixed(2)))
          : (camPov.pos && typeof camPov.pos === 'object'
            ? [Number((camPov.pos.x || 0).toFixed(2)), Number((camPov.pos.y || 0).toFixed(2)), Number((camPov.pos.z || 0).toFixed(2))]
            : null);
        cam = { yaw: cy, pitch: cp, fov: cf, ...(cpos ? { pos: cpos } : {}) };
      }
      const camKey = cam ? `|${cam.yaw}|${cam.pitch}|${cam.fov}|${cam.pos ? cam.pos.join(',') : ''}` : '';
      const key = `${px}|${py}|${pz}|${ry}|${localAnim}|${stage}|${coins}${camKey}`;
      if (key !== lastSentKey) {
        lastSentKey = key;
        if (cam) {
          room.sendMove({ pos: [px, py, pz], yaw: ry, anim: localAnim, speed: sp, stage, coins, cam });
        } else {
          room.sendMove([px, py, pz], ry, localAnim, sp, stage, coins);
        }
      }
    }

    if (!scene) return;
    const now = performance.now();
    const k = 1 - Math.exp(-14 * dt);
    for (const r of remotes.values()) {
      if (!r.group) continue;
      const age = Math.min(0.12, (now - r.lastMoveAt) / 1000);
      tmpTarget.copy(r.targetPos).addScaledVector(r.vel, age * 0.5);
      r.group.position.lerp(tmpTarget, k);
      let diff = r.targetYaw - r.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      r.group.rotation.y += diff * k;
      if (r.hasCamPov) {
        let camDiff = r.targetCamYaw - r.camYaw;
        while (camDiff > Math.PI) camDiff -= Math.PI * 2;
        while (camDiff < -Math.PI) camDiff += Math.PI * 2;
        r.camYaw += camDiff * k;
        r.camPitch += (r.targetCamPitch - r.camPitch) * k;
        if (r.camPos && r.targetCamPos) r.camPos.lerp(r.targetCamPos, k);
      } else {
        r.camYaw = r.group.rotation.y + Math.PI;
        r.camPitch = 0;
      }
      r.avatar.animate(r.anim, r.speed, dt);
    }
  }

  function destroy() {
    leaveVoice();
    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('pagehide', onUnload);
    }
    for (const id of [...remotes.keys()]) removeRemote(id);
    socialHud?.destroy();
    room.leave();
    lobbyPresence?.leave();
  }

  const api = {
    room,
    remotes,
    localStats,
    modeInfo,
    update,
    sendChat: (txt) => room.sendChat(txt),
    sendBlock: (action, data) => room.sendBlock(action, data),
    sendEvent: (type, data) => room.sendEvent(type, data),
    sendEmote: (name) => room.sendEmote(name),
    sendCursor: (data) => room.sendCursor?.(data),
    joinVoice,
    leaveVoice,
    toggleMicMute,
    isVoiceActive: () => voiceActive,
    isMicMuted: () => micMuted,
    setSpectate(id) {
      if (spectateClientId && spectateClientId !== id) {
        const prev = api.getSpectateTarget();
        if (prev?.group) prev.group.visible = true;
      }
      spectateClientId = id || null;
      if (!spectateClientId) {
        for (const r of remotes.values()) {
          if (r.group) r.group.visible = true;
        }
        if (getLocalBots) {
          for (const b of getLocalBots() || []) {
            if (b?.group) b.group.visible = true;
          }
        }
      }
      socialHud?.refreshSpectateBanner?.();
      socialHud?.refreshRoomList?.();
    },
    getSpectateTarget() {
      if (!spectateClientId) return null;
      const remote = remotes.get(spectateClientId);
      if (remote) return remote;
      if (getLocalBots) {
        return (getLocalBots() || []).find((b) => b && b.clientId === spectateClientId) || null;
      }
      return null;
    },
    setSpectateMode(mode) {
      spectateMode = mode === 'follow' ? 'follow' : 'pov';
      if (spectateMode === 'follow' && spectateClientId) {
        const cur = api.getSpectateTarget();
        if (cur?.group) cur.group.visible = true;
      }
      socialHud?.refreshSpectateBanner?.();
      return spectateMode;
    },
    getSpectateMode() {
      return spectateMode;
    },
    registerLocalBots(getBotsFn) {
      getLocalBots = typeof getBotsFn === 'function' ? getBotsFn : null;
    },
    cycleSpectate(dir = 1) {
      let list = [...remotes.values()].filter((r) => !!(r.group || r.hasCamPov || r.lastMoveAt));
      if (!list.length && getLocalBots) {
        list = (getLocalBots() || []).filter((b) => !!(b && (b.group || b.hasCamPov)));
      }
      if (!list.length) {
        api.setSpectate(null);
        return null;
      }
      const curIdx = list.findIndex((r) => r.clientId === spectateClientId);
      const step = dir < 0 ? -1 : 1;
      const nextIdx = curIdx === -1 ? 0 : (curIdx + step + list.length) % list.length;
      const next = list[nextIdx];
      api.setSpectate(next.clientId);
      return next;
    },
    announceActivity: (summary, icon = '🏆') => lobbyPresence?.sendActivity(summary, modeInfo.href, icon),
    leave: destroy,
    destroy,
    getHitboxes() {
      const list = [];
      for (const r of remotes.values()) {
        if (r.hitHead) list.push(r.hitHead);
        if (r.hitBody) list.push(r.hitBody);
      }
      return list;
    },
  };

  if (enableSocialHud && typeof document !== 'undefined') {
    socialHud = mountGameSocialOverlay({
      roomId,
      effectiveRoomId,
      session,
      mp: api,
      modeInfo,
      lobbyPresence,
    });
    if (Object.keys(latestGlobalMap).length) {
      socialHud?.updateGlobalOnline?.(latestGlobalMap);
    }
  }

  return api;
}

export function createMultiplayerManager(scene, session, { roomId = 'dashblox-obby', onChat, onToast, onEmote, onBlock } = {}) {
  const mp = createMultiplayer({
    roomId,
    scene,
    session,
    onConnected(_id, effectiveRoom) {
      onToast?.(`🌐 Connected to DashBlox Live (${effectiveRoom})!`);
    },
    onChat(payload) {
      onChat?.(payload.username || 'Player', payload.text);
    },
    onEmote,
    onBlock,
  });

  return {
    mp,
    update: mp.update,
    sendChat: mp.sendChat,
    sendEmote: mp.sendEmote,
    sendBlock: mp.sendBlock,
    sendEvent: mp.sendEvent,
    getSpectateTarget: mp.getSpectateTarget,
    setSpectate: mp.setSpectate,
    setSpectateMode: mp.setSpectateMode,
    getSpectateMode: mp.getSpectateMode,
    cycleSpectate: mp.cycleSpectate,
    registerLocalBots: mp.registerLocalBots,
    announceActivity: mp.announceActivity,
    getLeaderboardRows() {
      return [...mp.remotes.values()].map((r) => ({
        name: r.displayName,
        color: r.color,
        coins: r.coins,
        stage: r.stage,
      }));
    },
    get count() {
      return mp.remotes.size;
    },
    destroy: mp.destroy,
  };
}
