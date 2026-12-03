// DOOMBLOX HUD, Canvas2D reactive Cyber-Marine visor portrait, live Automap, modals, and combat feedback.
import {
  BIOME_DEFS,
  GRID_CELL,
  MOD_DEFS,
  MUTATOR_DEFS,
  SCORING,
  WEAPONS,
  getWeapon,
} from './constants.js';

const MAX_POPUPS = 8;

export class DoomHud {
  constructor() {
    this.elSector = document.getElementById('hud-sector');
    this.elKeys = document.getElementById('hud-keys');
    this.elSeed = document.getElementById('hud-seed');
    this.elMutator = document.getElementById('hud-mutator');
    this.elScore = document.getElementById('hud-score');
    this.elCombo = document.getElementById('hud-combo');
    this.elHp = document.getElementById('hud-hp');
    this.elHpFill = document.getElementById('hud-hp-fill');
    this.elArmor = document.getElementById('hud-armor');
    this.elArmorFill = document.getElementById('hud-armor-fill');
    this.elBuffs = document.getElementById('hud-buffs');
    this.elMods = document.getElementById('hud-mods');
    this.elWeapon = document.getElementById('hud-weapon');
    this.elAmmo = document.getElementById('hud-ammo');
    this.elWeaponStrip = document.getElementById('weapon-strip');

    this.elBossBar = document.getElementById('hud-boss-bar');
    this.elBossName = document.getElementById('hud-boss-name');
    this.elBossHp = document.getElementById('hud-boss-hp');
    this.elBossFill = document.getElementById('hud-boss-fill');

    this.elHitmarker = document.getElementById('hitmarker');
    this.elVignette = document.getElementById('damage-vignette');
    this.elPopups = document.getElementById('floating-popups');
    this.elBanner = document.getElementById('banner');

    this.elStartModal = document.getElementById('start-modal');
    this.elDraftModal = document.getElementById('draft-modal');
    this.elPauseModal = document.getElementById('pause-modal');
    this.elGameoverModal = document.getElementById('gameover-modal');

    this.elStartBest = document.getElementById('start-best');
    this.elGoTitle = document.getElementById('go-title');
    this.elGoScore = document.getElementById('go-score');
    this.elGoSector = document.getElementById('go-sector');
    this.elGoKills = document.getElementById('go-kills');
    this.elGoCoins = document.getElementById('go-coins');
    this.elGoXp = document.getElementById('go-xp');

    this.modCardEls = Array.from(document.querySelectorAll('#draft-modal .mod-card'));
    this.weaponSlotEls = Array.from(document.querySelectorAll('#weapon-strip .w-slot'));

    this.automapDock = document.getElementById('automap-dock');
    this.btnAutomapToggle = document.getElementById('btn-automap-toggle');
    this.automapCanvas = document.getElementById('hud-automap');
    this.automapCtx = this.automapCanvas ? this.automapCanvas.getContext('2d') : null;

    this.portraitCanvas = document.getElementById('hud-portrait');
    this.portraitCtx = this.portraitCanvas ? this.portraitCanvas.getContext('2d') : null;

    this.automapExpanded = false;
    this.hitmarkerTimer = 0;
    this.hitmarkerKill = false;
    this.damageTimer = 0;
    this.damageDir = 'all';
    this.bannerTimer = 0;
    this.fireFlashTimer = 0;
    this.gloryTimer = 0;
    this.lastStatus = '';
    this.lastDraftSignature = '';
    this.lastModsSignature = '';
    this.lastBuffsSignature = '';
    this.animTime = 0;
    this._automapTimer = 0;
    this._portraitTimer = 0;
    this._forceCanvasRedraw = true;
  }

  reset() {
    this.hitmarkerTimer = 0;
    this.hitmarkerKill = false;
    this.damageTimer = 0;
    this.fireFlashTimer = 0;
    this.gloryTimer = 0;
    this.lastDraftSignature = '';
    this.lastModsSignature = '';
    this.lastBuffsSignature = '';
    this._forceCanvasRedraw = true;
    if (this.elHitmarker) {
      this.elHitmarker.hidden = true;
      this.elHitmarker.classList.remove('kill');
    }
    if (this.elVignette) {
      this.elVignette.style.opacity = '0';
    }
    if (this.elPopups) {
      this.elPopups.innerHTML = '';
    }
    if (this.elBossBar) {
      this.elBossBar.hidden = true;
    }
  }

  setPersonalBest(bestScore) {
    if (!this.elStartBest) return;
    const clean = Number.isFinite(bestScore) && bestScore > 0 ? Math.floor(bestScore) : 0;
    this.elStartBest.textContent = `Personal Best: ${clean}`;
  }

  toggleAutomap(forceState = null) {
    this.automapExpanded = typeof forceState === 'boolean' ? forceState : !this.automapExpanded;
    if (this.automapDock) {
      this.automapDock.classList.toggle('expanded', this.automapExpanded);
    }
    if (this.automapCanvas) {
      this.automapCanvas.classList.toggle('expanded', this.automapExpanded);
    }
    if (this.btnAutomapToggle) {
      this.btnAutomapToggle.setAttribute('aria-expanded', this.automapExpanded ? 'true' : 'false');
      this.btnAutomapToggle.textContent = this.automapExpanded ? '⤡' : '⤢';
    }
    return this.automapExpanded;
  }

  showBanner(text, duration = 2.8) {
    if (!this.elBanner || !text) return;
    this.elBanner.textContent = text;
    this.elBanner.classList.add('show');
    this.bannerTimer = duration;
  }

  announceSector(snapshot) {
    if (!snapshot) return;
    const biome = BIOME_DEFS[snapshot.biomeId];
    const mutator = snapshot.mutatorId ? MUTATOR_DEFS[snapshot.mutatorId] : null;
    const biomeName = biome ? biome.name : snapshot.biomeId;
    const parts = [`SECTOR ${snapshot.sectorNum} · ${biomeName}`];
    if (mutator) parts.push(`${mutator.icon} ${mutator.name}`);
    parts.push(`SEED ${snapshot.seed}`);
    this.showBanner(parts.join(' · '), 3.2);
  }

  spawnPopup(text, color = '#fde047') {
    if (!this.elPopups || !text) return;
    while (this.elPopups.children.length >= MAX_POPUPS) {
      this.elPopups.removeChild(this.elPopups.firstElementChild);
    }
    const el = document.createElement('div');
    el.className = 'doom-popup';
    el.textContent = text;
    el.style.color = color;
    const jitterX = (Math.random() - 0.5) * 80;
    const jitterY = (Math.random() - 0.5) * 28;
    el.style.left = `calc(50% + ${jitterX.toFixed(0)}px)`;
    el.style.top = `calc(42% + ${jitterY.toFixed(0)}px)`;
    this.elPopups.appendChild(el);
    el.addEventListener('animationend', () => el.remove(), { once: true });
    setTimeout(() => { if (el.parentNode) el.remove(); }, 950);
  }

  _processEvents(events, snapshot) {
    if (!Array.isArray(events) || events.length === 0) return;
    const player = snapshot?.player;
    for (const ev of events) {
      if (!ev || !ev.type) continue;
      if (ev.type === 'shoot') {
        this.fireFlashTimer = 0.12;
      } else if (ev.type === 'hit') {
        this.hitmarkerTimer = 0.14;
        this.hitmarkerKill = Boolean(ev.killed);
      } else if (ev.type === 'kill') {
        this.hitmarkerTimer = 0.18;
        this.hitmarkerKill = true;
        if (ev.isGlory) {
          this.gloryTimer = 0.45;
          this.spawnPopup(`GLORY KILL +${ev.score || 0}`, '#22d3ee');
        } else if (ev.score > 0) {
          this.spawnPopup(`+${ev.score}`, '#fde047');
        }
      } else if (ev.type === 'barrel') {
        if (ev.kills > 0) {
          this.spawnPopup(`BOOM x${ev.kills}! +${ev.score || 0}`, '#fb923c');
        }
      } else if (ev.type === 'pickup') {
        this.spawnPopup(ev.label || 'PICKUP', '#4ade80');
      } else if (ev.type === 'key') {
        const msg = ev.portalUnlocked ? 'PORTAL UNLOCKED!' : 'KEY CORE ACQUIRED!';
        this.spawnPopup(msg, '#38bdf8');
        this.showBanner(msg, 2.2);
      } else if (ev.type === 'boss_spawn') {
        this.showBanner(`⚠️ BOSS: ${ev.name || 'SECTOR TITAN'}!`, 3.2);
      } else if (ev.type === 'boss_phase') {
        this.showBanner('⚠️ BOSS PHASE 2 — AEGIS OVERCHARGE!', 2.6);
      } else if (ev.type === 'damage') {
        this.damageTimer = 0.36;
        this._computeDamageDirection(ev, player);
      }
    }
  }

  _computeDamageDirection(ev, player) {
    if (!player || typeof ev.sourceX !== 'number' || typeof ev.sourceZ !== 'number') {
      this.damageDir = 'all';
      return;
    }
    const dx = ev.sourceX - player.x;
    const dz = ev.sourceZ - player.z;
    if (dx * dx + dz * dz < 0.01) {
      this.damageDir = 'all';
      return;
    }
    const fwdX = -Math.sin(player.yaw || 0);
    const fwdZ = -Math.cos(player.yaw || 0);
    const rightX = Math.cos(player.yaw || 0);
    const rightZ = -Math.sin(player.yaw || 0);
    const frontDot = dx * fwdX + dz * fwdZ;
    const rightDot = dx * rightX + dz * rightZ;
    if (Math.abs(rightDot) > Math.abs(frontDot)) {
      this.damageDir = rightDot > 0 ? 'right' : 'left';
    } else {
      this.damageDir = frontDot >= 0 ? 'front' : 'back';
    }
  }

  _updateTransientOverlays(dt) {
    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - dt);
      if (this.elHitmarker) {
        this.elHitmarker.hidden = false;
        this.elHitmarker.classList.toggle('kill', this.hitmarkerKill);
      }
    } else if (this.elHitmarker && !this.elHitmarker.hidden) {
      this.elHitmarker.hidden = true;
      this.elHitmarker.classList.remove('kill');
    }

    if (this.damageTimer > 0) {
      this.damageTimer = Math.max(0, this.damageTimer - dt);
      if (this.elVignette) {
        const alpha = Math.min(0.95, this.damageTimer / 0.36);
        this.elVignette.style.opacity = String(alpha.toFixed(2));
        if (this.damageDir === 'left') {
          this.elVignette.style.boxShadow = 'inset 72px 0 90px -20px rgba(244, 63, 94, 0.85)';
        } else if (this.damageDir === 'right') {
          this.elVignette.style.boxShadow = 'inset -72px 0 90px -20px rgba(244, 63, 94, 0.85)';
        } else if (this.damageDir === 'back') {
          this.elVignette.style.boxShadow = 'inset 0 -72px 90px -20px rgba(244, 63, 94, 0.85)';
        } else {
          this.elVignette.style.boxShadow = 'inset 0 0 95px rgba(244, 63, 94, 0.8)';
        }
      }
    } else if (this.elVignette && this.elVignette.style.opacity !== '0') {
      this.elVignette.style.opacity = '0';
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0 && this.elBanner) {
        this.elBanner.classList.remove('show');
      }
    }

    if (this.fireFlashTimer > 0) this.fireFlashTimer = Math.max(0, this.fireFlashTimer - dt);
    if (this.gloryTimer > 0) this.gloryTimer = Math.max(0, this.gloryTimer - dt);
  }

  _updateModals(snapshot) {
    const status = snapshot.status || 'title';
    if (status !== this.lastStatus) {
      document.body.classList.remove('state-title', 'state-playing', 'state-paused', 'state-draft', 'state-gameover');
      document.body.classList.add(`state-${status}`);
      document.body.dataset.status = status;
      this.lastStatus = status;
    }

    if (this.elStartModal) this.elStartModal.hidden = status !== 'title';
    if (this.elPauseModal) this.elPauseModal.hidden = status !== 'paused';
    if (this.elDraftModal) this.elDraftModal.hidden = status !== 'draft';
    if (this.elGameoverModal) this.elGameoverModal.hidden = status !== 'gameover';

    if (status === 'draft') {
      const choices = Array.isArray(snapshot.modChoices) ? snapshot.modChoices : [];
      const sig = choices.map((c) => `${c.id}:${c.nextStacks}`).join('|');
      if (sig !== this.lastDraftSignature) {
        this.lastDraftSignature = sig;
        for (let i = 0; i < this.modCardEls.length; i++) {
          const btn = this.modCardEls[i];
          const mod = choices[i];
          if (!mod) {
            btn.hidden = true;
            continue;
          }
          btn.hidden = false;
          btn.disabled = false;
          btn.style.borderColor = mod.color || '#38bdf8';
          btn.innerHTML = '';
          const ico = document.createElement('span');
          ico.className = 'mod-icon';
          ico.textContent = mod.icon || '⚡';
          const name = document.createElement('span');
          name.className = 'mod-name';
          name.textContent = mod.name || mod.id;
          const stack = document.createElement('span');
          stack.className = 'mod-stack';
          stack.textContent = `STACK ${mod.nextStacks || 1} / ${mod.maxStacks || 5}`;
          const desc = document.createElement('span');
          desc.className = 'mod-desc';
          desc.textContent = mod.desc || '';
          btn.append(ico, name, stack, desc);
        }
      }
    } else {
      this.lastDraftSignature = '';
    }

    if (status === 'gameover') {
      const score = Math.max(0, Math.round(snapshot.score || 0));
      if (this.elGoTitle) {
        this.elGoTitle.textContent = snapshot.sectorNum >= 3 ? '🏆 LEGENDARY RUN' : '💀 CITADEL FALLEN';
      }
      if (this.elGoScore) this.elGoScore.textContent = String(score);
      if (this.elGoSector) this.elGoSector.textContent = String(Math.max(1, Math.round(snapshot.sectorNum || 1)));
      if (this.elGoKills) this.elGoKills.textContent = String(Math.max(0, Math.round(snapshot.kills || 0)));
      if (this.elGoCoins) this.elGoCoins.textContent = String(Math.max(0, Math.round(snapshot.coinsEarned || 0)));
      if (this.elGoXp) this.elGoXp.textContent = String(Math.max(0, Math.round(snapshot.xpEarned || 0)));
    }
  }

  _updateReadouts(snapshot) {
    const p = snapshot.player || {};
    const hp = Math.max(0, Math.round(p.hp ?? 0));
    const maxHp = Math.max(1, Math.round(p.maxHp ?? 100));
    const armor = Math.max(0, Math.round(p.armor ?? 0));
    const maxArmor = Math.max(1, Math.round(p.maxArmor ?? 100));

    if (this.elHp) {
      this.elHp.textContent = String(hp);
      this.elHp.style.color = hp <= 25 ? '#f43f5e' : hp <= 55 ? '#facc15' : '#4ade80';
    }
    if (this.elHpFill) {
      const pct = Math.min(100, Math.max(0, (hp / maxHp) * 100));
      this.elHpFill.style.width = `${pct.toFixed(1)}%`;
      this.elHpFill.style.background = hp <= 25
        ? 'linear-gradient(90deg, #e11d48, #f43f5e)'
        : hp <= 55
          ? 'linear-gradient(90deg, #f59e0b, #facc15)'
          : 'linear-gradient(90deg, #22c55e, #4ade80)';
    }

    if (this.elArmor) this.elArmor.textContent = String(armor);
    if (this.elArmorFill) {
      const apct = Math.min(100, Math.max(0, (armor / maxArmor) * 100));
      this.elArmorFill.style.width = `${apct.toFixed(1)}%`;
    }

    const slot = p.activeSlot || 2;
    const weapon = getWeapon(slot) || WEAPONS.pistol;
    if (this.elWeapon) this.elWeapon.textContent = weapon.name;
    if (this.elAmmo) {
      if (weapon.ammoType === 'none') {
        this.elAmmo.textContent = '∞';
      } else {
        const count = Math.max(0, Math.round(p.ammo?.[weapon.ammoType] ?? 0));
        this.elAmmo.textContent = String(count);
      }
    }

    for (const el of this.weaponSlotEls) {
      const s = Number(el.dataset.slot);
      el.classList.toggle('active', s === slot);
    }

    const score = Math.max(0, Math.round(snapshot.score || 0));
    const combo = Math.min(SCORING.comboMax, Math.max(SCORING.comboMin, Math.round(snapshot.combo || 1)));
    if (this.elScore) this.elScore.textContent = String(score);
    if (this.elCombo) this.elCombo.textContent = `x${combo}`;

    if (this.elSector) this.elSector.textContent = `SEC ${snapshot.sectorNum || 1}`;
    if (this.elKeys) {
      const kc = Math.max(0, Math.round(p.keysCollected || 0));
      const kr = Math.max(0, Math.round(p.keysRequired || 0));
      this.elKeys.textContent = `🔑 ${kc}/${kr}`;
    }
    if (this.elSeed) {
      const prefix = snapshot.mode === 'daily' ? 'DAILY' : 'SEED';
      this.elSeed.textContent = `${prefix} ${snapshot.seed ?? '—'}`;
    }
    if (this.elMutator) {
      const mut = snapshot.mutatorId ? MUTATOR_DEFS[snapshot.mutatorId] : null;
      if (mut) {
        this.elMutator.hidden = false;
        this.elMutator.textContent = `${mut.icon} ${mut.name}`;
      } else {
        this.elMutator.hidden = true;
      }
    }

    // Boss bar: strictly hidden unless snapshot.boss && snapshot.boss.hp > 0
    if (this.elBossBar) {
      const boss = snapshot.boss;
      if (boss && boss.hp > 0) {
        this.elBossBar.hidden = false;
        const bHp = Math.max(0, Math.ceil(boss.hp));
        const bMax = Math.max(1, Math.ceil(boss.maxHp || 1));
        if (this.elBossName) {
          const shieldTag = boss.shieldActive ? ' [AEGIS]' : '';
          this.elBossName.textContent = `${boss.name || 'SECTOR BOSS'}${shieldTag}`;
        }
        if (this.elBossHp) this.elBossHp.textContent = `${bHp} / ${bMax}`;
        if (this.elBossFill) {
          this.elBossFill.style.width = `${Math.min(100, Math.max(0, (bHp / bMax) * 100)).toFixed(1)}%`;
        }
      } else {
        this.elBossBar.hidden = true;
      }
    }

    // Timed buffs
    if (this.elBuffs) {
      const buffs = p.buffs || {};
      const activeBuffs = [];
      if (buffs.overdrive > 0) activeBuffs.push(`🔥 ${Math.ceil(buffs.overdrive)}s`);
      if (buffs.turbo > 0) activeBuffs.push(`⚡ ${Math.ceil(buffs.turbo)}s`);
      if (buffs.aegis > 0) activeBuffs.push(`🛡️ ${Math.ceil(buffs.aegis)}s`);
      const sig = activeBuffs.join('|');
      if (sig !== this.lastBuffsSignature) {
        this.lastBuffsSignature = sig;
        this.elBuffs.innerHTML = '';
        for (const label of activeBuffs) {
          const chip = document.createElement('span');
          chip.className = 'doom-badge-chip';
          chip.textContent = label;
          this.elBuffs.appendChild(chip);
        }
      }
    }

    // Active mods ({ [modId]: stacks })
    if (this.elMods) {
      const entries = Object.entries(snapshot.activeMods || {}).filter(([, st]) => st > 0);
      const sig = entries.map(([id, st]) => `${id}:${st}`).join('|');
      if (sig !== this.lastModsSignature) {
        this.lastModsSignature = sig;
        this.elMods.innerHTML = '';
        for (const [id, stacks] of entries) {
          const def = MOD_DEFS[id];
          const chip = document.createElement('span');
          chip.className = 'doom-badge-chip';
          chip.textContent = `${def?.icon || '⚙️'} x${stacks}`;
          chip.title = def?.name || id;
          this.elMods.appendChild(chip);
        }
      }
    }
  }

  _drawPortrait(snapshot) {
    const c = this.portraitCtx;
    if (!c || !this.portraitCanvas) return;
    const w = this.portraitCanvas.width;
    const h = this.portraitCanvas.height;
    const p = snapshot.player || {};
    const hp = Math.max(0, p.hp ?? 100);
    const maxHp = Math.max(1, p.maxHp ?? 100);
    const hpRatio = hp / maxHp;
    const buffs = p.buffs || {};
    const isDead = hp <= 0 || snapshot.status === 'gameover';
    const isOverdrive = (buffs.overdrive || 0) > 0;
    const isTurbo = (buffs.turbo || 0) > 0;
    const isAegis = (buffs.aegis || 0) > 0;
    const isHurt = this.damageTimer > 0;
    const isHyper = (snapshot.combo || 1) >= 3 || this.fireFlashTimer > 0 || this.gloryTimer > 0;

    c.clearRect(0, 0, w, h);

    // Background frame
    let bgColor = '#0b152b';
    let rimColor = '#38bdf8';
    if (isDead) {
      bgColor = '#1f0b14';
      rimColor = '#64748b';
    } else if (isHurt) {
      bgColor = '#3f0d1b';
      rimColor = '#f43f5e';
    } else if (isOverdrive) {
      bgColor = '#2a0f3b';
      rimColor = '#f43f5e';
    } else if (isAegis) {
      bgColor = '#0c2340';
      rimColor = '#60a5fa';
    } else if (hpRatio <= 0.3) {
      bgColor = '#2d0c16';
      rimColor = '#fb7185';
    } else if (hpRatio <= 0.6) {
      bgColor = '#1e1b0f';
      rimColor = '#facc15';
    }

    c.fillStyle = bgColor;
    c.fillRect(0, 0, w, h);

    // Subtle scanlines
    c.fillStyle = 'rgba(255,255,255,0.05)';
    for (let y = 2; y < h; y += 6) {
      c.fillRect(0, y, w, 2);
    }

    // Aegis / Overdrive aura ring
    if (!isDead && (isAegis || isOverdrive || isTurbo)) {
      c.strokeStyle = isOverdrive ? '#fb7185' : isAegis ? '#38bdf8' : '#22d3ee';
      c.lineWidth = 3;
      c.strokeRect(3, 3, w - 6, h - 6);
    }

    const bob = isDead ? 0 : Math.sin(this.animTime * (isTurbo ? 9 : 3.5)) * 1.6;
    const cx = w / 2;
    const cy = h / 2 + bob;

    // Helmet shell
    c.fillStyle = '#334155';
    c.beginPath();
    c.roundRect(cx - 24, cy - 26, 48, 50, 12);
    c.fill();
    c.strokeStyle = rimColor;
    c.lineWidth = 2;
    c.stroke();

    // Helmet crest
    c.fillStyle = '#475569';
    c.fillRect(cx - 7, cy - 29, 14, 10);
    c.fillStyle = rimColor;
    c.fillRect(cx - 3, cy - 27, 6, 6);

    // Visor plate
    c.fillStyle = '#070b18';
    c.beginPath();
    c.roundRect(cx - 19, cy - 13, 38, 22, 6);
    c.fill();

    // Visor tint
    let visorGlow = '#22d3ee';
    if (isDead) visorGlow = '#475569';
    else if (isHurt) visorGlow = '#f43f5e';
    else if (isOverdrive) visorGlow = '#fde047';
    else if (isHyper) visorGlow = '#fb923c';
    else if (hpRatio <= 0.3) visorGlow = '#f43f5e';
    else if (hpRatio <= 0.6) visorGlow = '#facc15';

    c.fillStyle = visorGlow;
    if (isDead) {
      // X eyes
      c.strokeStyle = '#ef4444';
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(cx - 13, cy - 6); c.lineTo(cx - 5, cy + 2);
      c.moveTo(cx - 5, cy - 6); c.lineTo(cx - 13, cy + 2);
      c.moveTo(cx + 5, cy - 6); c.lineTo(cx + 13, cy + 2);
      c.moveTo(cx + 13, cy - 6); c.lineTo(cx + 5, cy + 2);
      c.stroke();
    } else if (isHurt) {
      // Wincing slanted bars
      c.fillRect(cx - 14, cy - 5, 10, 4);
      c.fillRect(cx + 4, cy - 5, 10, 4);
    } else {
      // Expressive glowing cyber-eyes
      const eyeH = isHyper ? 7 : 6;
      c.fillRect(cx - 14, cy - 6, 10, eyeH);
      c.fillRect(cx + 4, cy - 6, 10, eyeH);
      c.fillStyle = '#ffffff';
      c.fillRect(cx - 12, cy - 5, 3, 2);
      c.fillRect(cx + 6, cy - 5, 3, 2);
    }

    // Chin breather grille
    c.fillStyle = '#1e293b';
    c.fillRect(cx - 11, cy + 12, 22, 9);
    c.fillStyle = isHurt ? '#f43f5e' : '#64748b';
    c.fillRect(cx - 8, cy + 14, 4, 5);
    c.fillRect(cx - 2, cy + 14, 4, 5);
    c.fillRect(cx + 4, cy + 14, 4, 5);
  }

  _drawAutomap(snapshot) {
    const c = this.automapCtx;
    if (!c || !this.automapCanvas) return;
    const w = this.automapCanvas.width;
    const h = this.automapCanvas.height;

    c.fillStyle = '#060b18';
    c.fillRect(0, 0, w, h);

    const grid = snapshot.grid;
    const explored = snapshot.exploredCells;
    if (!Array.isArray(grid) || grid.length === 0) return;

    const rows = grid.length;
    const cols = grid[0].length || 1;
    const cellSize = snapshot.cellSize || 6.0;
    const pad = 8;
    const scale = Math.min((w - pad * 2) / cols, (h - pad * 2) / rows);
    const ox = (w - cols * scale) / 2;
    const oy = (h - rows * scale) / 2;

    // Grid cells [cz][cx]
    for (let cz = 0; cz < rows; cz++) {
      const row = grid[cz];
      const expRow = explored?.[cz];
      for (let cx = 0; cx < cols; cx++) {
        const isExplored = expRow ? Boolean(expRow[cx]) : true;
        const cell = row[cx];
        const px = ox + cx * scale;
        const py = oy + cz * scale;
        if (!isExplored) {
          if (cell !== GRID_CELL.WALL) {
            c.fillStyle = 'rgba(15, 23, 42, 0.45)';
            c.fillRect(px, py, Math.ceil(scale), Math.ceil(scale));
          }
          continue;
        }
        if (cell === GRID_CELL.WALL) {
          c.fillStyle = '#334155';
        } else if (cell === GRID_CELL.PILLAR) {
          c.fillStyle = '#64748b';
        } else if (cell === GRID_CELL.RAMP) {
          c.fillStyle = '#1e40af';
        } else {
          c.fillStyle = '#0f172a';
        }
        c.fillRect(px, py, Math.ceil(scale), Math.ceil(scale));
      }
    }

    // Helper: world (x, z) -> canvas (px, py)
    const toMap = (wx, wz) => [
      ox + (wx / cellSize) * scale,
      oy + (wz / cellSize) * scale,
    ];

    // Pickups & Keys (from snapshot.pickups)
    if (Array.isArray(snapshot.pickups)) {
      for (const pk of snapshot.pickups) {
        const [mx, my] = toMap(pk.x, pk.z);
        if (pk.category === 'key') {
          c.fillStyle = pk.color || '#38bdf8';
          c.beginPath();
          c.moveTo(mx, my - 4.5);
          c.lineTo(mx + 4.5, my);
          c.lineTo(mx, my + 4.5);
          c.lineTo(mx - 4.5, my);
          c.closePath();
          c.fill();
        } else {
          c.fillStyle = pk.color || '#4ade80';
          c.fillRect(mx - 1.5, my - 1.5, 3, 3);
        }
      }
    }

    // Portal
    if (snapshot.portal) {
      const [px, py] = toMap(snapshot.portal.x, snapshot.portal.z);
      c.strokeStyle = snapshot.portal.unlocked ? '#22c55e' : '#a855f7';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(px, py, 5, 0, Math.PI * 2);
      c.stroke();
    }

    // Enemies
    if (Array.isArray(snapshot.enemies)) {
      for (const en of snapshot.enemies) {
        if (en.hp <= 0) continue;
        const [ex, ey] = toMap(en.x, en.z);
        c.fillStyle = en.isBoss ? '#facc15' : en.isElite ? '#fb923c' : '#f43f5e';
        c.beginPath();
        c.arc(ex, ey, en.isBoss ? 4.5 : 2.5, 0, Math.PI * 2);
        c.fill();
      }
    }

    // Player directional arrow (-sin(yaw), -cos(yaw))
    const p = snapshot.player;
    if (p) {
      const [px, py] = toMap(p.x, p.z);
      const yaw = p.yaw || 0;
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      const rx = Math.cos(yaw);
      const rz = -Math.sin(yaw);

      c.fillStyle = '#38bdf8';
      c.strokeStyle = '#ffffff';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(px + fx * 7, py + fz * 7);
      c.lineTo(px - fx * 4 + rx * 4.5, py - fz * 4 + rz * 4.5);
      c.lineTo(px - fx * 2, py - fz * 2);
      c.lineTo(px - fx * 4 - rx * 4.5, py - fz * 4 - rz * 4.5);
      c.closePath();
      c.fill();
      c.stroke();
    }
  }

  update(snapshot, events = [], dt = 1 / 60) {
    if (!snapshot) return;
    const stepDt = Math.max(0, dt || 0);
    this.animTime += stepDt;
    const prevStatus = this.lastStatus;
    this._processEvents(events, snapshot);
    this._updateTransientOverlays(stepDt);
    this._updateModals(snapshot);
    this._updateReadouts(snapshot);

    const hasEvents = Array.isArray(events) && events.length > 0;
    const force = this._forceCanvasRedraw || hasEvents || prevStatus !== this.lastStatus || stepDt === 0;
    this._forceCanvasRedraw = false;

    this._portraitTimer -= stepDt;
    if (force || this._portraitTimer <= 0) {
      this._portraitTimer = 0.08;
      this._drawPortrait(snapshot);
    }

    this._automapTimer -= stepDt;
    if (force || this._automapTimer <= 0) {
      this._automapTimer = 0.1;
      this._drawAutomap(snapshot);
    }
  }
}
