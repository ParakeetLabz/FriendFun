class Game {
  constructor() {
    this.canvas = document.getElementById('gameCanvas');
    this.ctx = this.canvas.getContext('2d');
    
    // States: 'MENU', 'PLAYING', 'PAUSED', 'GAMEOVER'
    this.state = 'MENU';
    
    // Entities
    this.player = new Player(150, 200);
    this.platformManager = new PlatformManager();
    
    // Time tracking
    this.lastTime = 0;
    this.timeElapsed = 0; // Duration of current run
    this.score = 0;
    this.yellowBoxesSmashed = 0;
    
    // Score multiplier combo
    this.combo = 1;
    this.comboTimer = 0;
    this.comboMaxDuration = 2.5; // Combo drops after 2.5 seconds without smash
    this.boxesToHealCount = 0; // Track consecutive collections for shields
    
    // Pre-allocated Floating Texts Pool (30 elements)
    this.floatingTextsPool = [];
    for (let i = 0; i < 30; i++) {
      this.floatingTextsPool.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        str: '',
        color: '#ffea00',
        font: '900 16px Orbitron',
        life: 0,
        maxLife: 1
      });
    }
    
    // Gameplay Feel systems
    this.trauma = 0;
    this.hitstopTimer = 0;
    this.pendingGameOver = false;
    this.gameOverCooldown = 0;
    this._gameOverUnlockAt = 0;
    this._rafId = null;
    this._boundLoop = (ts) => this.loop(ts);
    this.isUpKeyHeld = false;
    
    // Handle resizing
    this.resizeCanvas();
    window.addEventListener('resize', () => this.resizeCanvas());
    
    // Bind Keyboard events
    this.setupInput();
  }

  startLoop() {
    if (this._rafId !== null) return;
    this.lastTime = performance.now();
    this._rafId = requestAnimationFrame(this._boundLoop);
  }

  stopLoop() {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  init() {
    this._authMod = null;
    this._dbSession = null;
    import('../auth.js').then((mod) => {
      this._authMod = mod;
      this._dbSession = typeof mod.getSession === 'function' ? mod.getSession() : null;
    }).catch(() => {});

    // Connect callbacks to UIManager
    ui.init({
      play: () => this.startRun(),
      resume: () => this.togglePause(),
      restart: () => this.startRun(),
      quit: () => this.exitToMenu()
    });
    
    // Show Main Menu Screen initially
    ui.showMainMenu();
    this.render();
  }

  resizeCanvas() {
    // Keep canvas standard HD aspect ratio internally, responsive sizing is done in CSS
    this.canvas.width = 1024;
    this.canvas.height = 576;
    if (this.state === 'MENU' || this.state === 'PAUSED' || this.state === 'GAMEOVER') {
      this.render();
    }
  }

  setupInput() {
    window.addEventListener('keydown', (e) => {
      // Safety: if any button has focus, blur it immediately so Space/Enter cannot trigger clicks
      if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
        document.activeElement.blur();
      }

      // Track up key holding
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        this.isUpKeyHeld = true;
      }

      // Handle pause toggling cleanly (avoid repeat-toggle on long press, block default browser keys)
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (e.code === 'Escape' && document.querySelector('.db-switcher[open]')) return;
        if (this.state === 'PLAYING' || this.state === 'PAUSED') {
          if (!e.repeat) {
            this.togglePause();
          }
          e.preventDefault();
        }
        return;
      }

      // Menu interactions (Space/Enter)
      if (this.state === 'MENU') {
        if (e.code === 'Space' || e.code === 'Enter') {
          if (!e.repeat) {
            audio.init();
            this.startRun();
          }
          e.preventDefault();
          return;
        }
      }

      // Game Over restart interactions (Space/Enter with cooldown)
      if (this.state === 'GAMEOVER') {
        if (e.code === 'Space' || e.code === 'Enter') {
          if (!e.repeat && (this.gameOverCooldown <= 0 || performance.now() >= this._gameOverUnlockAt)) {
            audio.init();
            this.startRun();
          }
          e.preventDefault();
          return;
        }
      }

      // Playing gameplay keys
      if (this.state === 'PLAYING') {
        if (e.repeat) return; // Prevent repeated action on hold
        switch (e.code) {
          case 'Space':
          case 'ArrowUp':
          case 'KeyW':
            // Jump handles double jumps internally
            this.player.jump();
            e.preventDefault();
            break;
          case 'KeyS':
          case 'ArrowDown':
            // Dash button set to 'S' or 'Down Arrow'
            this.player.dash();
            e.preventDefault();
            break;
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        this.isUpKeyHeld = false;
      }
    });

    // Auto-pause when window loses focus
    window.addEventListener('blur', () => {
      this.isUpKeyHeld = false;
      if (this.state === 'PLAYING') {
        this.togglePause();
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.isUpKeyHeld = false;
        if (this.state === 'PLAYING') {
          this.togglePause();
        }
      }
    });

    // Touch tap zones for mobile: left half = Jump, right half = Dash
    this.canvas.addEventListener('touchstart', (e) => {
      if (this.state === 'PLAYING') {
        e.preventDefault();
        audio.init();
        const rect = this.canvas.getBoundingClientRect();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.clientX - rect.left < rect.width * 0.5) {
            this.player.jump();
          } else {
            this.player.dash();
          }
        }
      } else if (this.state === 'GAMEOVER' && (this.gameOverCooldown <= 0 || performance.now() >= this._gameOverUnlockAt)) {
        e.preventDefault();
        audio.init();
        this.startRun();
      }
    }, { passive: false });
  }

  startRun() {
    // Safety: blur active buttons
    if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
      document.activeElement.blur();
    }

    // State setups
    this.state = 'PLAYING';
    this.score = 0;
    this.yellowBoxesSmashed = 0;
    this.timeElapsed = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.boxesToHealCount = 0;
    
    // Gameplay Feel resets
    this.trauma = 0;
    this.hitstopTimer = 0;
    this.pendingGameOver = false;
    this.gameOverCooldown = 0;
    this.isUpKeyHeld = false;
    
    // Reset Floating Texts Pool
    for (let i = 0; i < this.floatingTextsPool.length; i++) {
      this.floatingTextsPool[i].active = false;
    }
    
    // Reset Entities
    this.player.reset(150, 250);
    this.platformManager.reset();
    particles.clear();
    
    // Audio initial triggers
    audio.startBGM();
    
    // UI hide panels
    ui.hideAllScreens();
    ui.showHUD();
    
    // Synchronize HUD
    ui.updateHUD(this.score, this.combo, 1, this.player.lives, this.player.canDash);

    if (this._authMod && this._dbSession) {
      this._authMod.recordWorldPlayed?.(this._dbSession.username, 'runner', 'Neon Pulse Runner', 'runner.html');
      this._authMod.completeStarterStep?.(this._dbSession.username, 'play_game');
    }

    this.startLoop();
  }

  togglePause() {
    if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
      document.activeElement.blur();
    }
    if (this.state === 'PLAYING') {
      this.state = 'PAUSED';
      audio.stopBGM();
      ui.showPauseMenu();
      this.stopLoop();
      this.render();
    } else if (this.state === 'PAUSED') {
      this.state = 'PLAYING';
      this.lastTime = performance.now(); // reset timer to prevent frame jump
      audio.startBGM();
      ui.hidePauseMenu();
      this.startLoop();
    }
  }

  exitToMenu() {
    if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
      document.activeElement.blur();
    }
    this.state = 'MENU';
    audio.stopBGM();
    ui.showMainMenu();
    this.stopLoop();
    this.render();
  }

  getJuiceMult() {
    try {
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return 0;
      const lvl = localStorage.getItem('bv_juice');
      if (lvl === 'subtle') return 0.45;
      if (lvl === 'overdrive') return 1.45;
    } catch { /* ignore */ }
    return 1.0;
  }

  addTrauma(amount) {
    const mult = this.getJuiceMult();
    if (mult <= 0) return;
    this.trauma = Math.min(1.0, this.trauma + amount * mult);
  }

  takeDamage() {
    if (this.player.isInvincible) return;

    this.player.lives--;
    try { navigator.vibrate?.([30, 20, 40]); } catch { /* ignore */ }
    
    // Trigger trauma and hitstop on taking damage
    this.addTrauma(0.70); // strong screen shake on taking hit
    this.hitstopTimer = 0.09 * Math.min(1.25, this.getJuiceMult()); // 90ms freeze frame

    if (this.player.lives <= 0) {
      this.triggerGameOver();
    } else {
      // Gain invincibility
      this.player.isInvincible = true;
      this.player.invincibilityTimer = this.player.invincibilityDuration;
      this.player.blinkTimer = 0;
      this.player.isVisible = false; // start with hidden for immediate blink feedback
      audio.playHit(); // play hit sound

      // Spawn damage sparks
      particles.emitSpikeHit(this.player.x + this.player.width/2, this.player.y + this.player.height/2);
      
      this.spawnFloatingText(
        this.player.x + this.player.width / 2,
        this.player.y - 20,
        0,
        'SYSTEM DAMAGE! 1 LIFE LEFT',
        '#ff3333',
        '900 14px Orbitron',
        1.6
      );
    }
  }

  loop(timestamp) {
    this._rafId = null;
    // 1. Calculate time delta
    let dt = (timestamp - this.lastTime) / 1000;
    this.lastTime = timestamp;

    // Cap delta time to prevent physics anomalies on tab backgrounding
    if (dt < 0) dt = 0;
    if (dt > 0.05) dt = 0.05;

    // 2. State machine checks
    if (this.state === 'PLAYING') {
      this.update(dt);
      this.render();
      if (this.state === 'PLAYING' || this.state === 'GAMEOVER') {
        this._rafId = requestAnimationFrame(this._boundLoop);
      }
    } else if (this.state === 'GAMEOVER') {
      if (this.gameOverCooldown > 0) {
        this.gameOverCooldown = Math.max(0, this.gameOverCooldown - dt);
      }
      // Update particle physics so ragdoll limbs fall and bounce
      particles.update(dt, 0);
      this.render();
      const hasRagdoll = particles.ragdollLimbs && particles.ragdollLimbs.length > 0;
      const hasActiveParticles = particles.particles && particles.particles.some((p) => p.active);
      if (this.gameOverCooldown > 0 || hasRagdoll || hasActiveParticles) {
        this._rafId = requestAnimationFrame(this._boundLoop);
      }
    }
  }

  update(dt) {
    // Linear decay of trauma (even during hitstop)
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - 1.6 * dt);
    }

    // Handle hitstop freeze frame
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      if (this.hitstopTimer <= 0) {
        this.hitstopTimer = 0;
        if (this.pendingGameOver) {
          this.triggerGameOverActual();
        }
      }
      return; // Freeze normal physics updates
    }

    this.timeElapsed += dt;

    let worldDt = dt;
    if (this.player.slowMoTimer > 0) {
      worldDt = dt * 0.45; // Slow down platforms, enemies, and projectiles
    }

    // A. Dynamic difficulty: update BGM tempo based on speed
    audio.setBPM(this.platformManager.currentSpeed / this.platformManager.baseSpeed);

    // B. Entity updates
    this.player.update(dt, this.platformManager.currentSpeed / this.platformManager.baseSpeed, this.platformManager.currentSpeed);
    this.player.isHoldingSword = this.player.isDashing; // Sword activates dynamically when dashing!
    this.platformManager.update(worldDt, this.timeElapsed);
    particles.update(worldDt, this.platformManager.currentSpeed);
    if (typeof window.onRunnerTick === 'function') {
      window.onRunnerTick(dt, this.player.x, this.player.y, this.score, this.yellowBoxesSmashed);
    }

    // B.5. Sword Slicing Collision checks (slice range in front of player)
    if (this.player.isDashing) {
      const px = this.player.x;
      const pw = this.player.width;
      const py = this.player.y;
      const ph = this.player.height;
      const sliceX = px + pw;
      const sliceW = 85; // slice range in front of player
      const sliceY = py - 15;
      const sliceH = ph + 30;

      // Slice Ninja Stars / Bullets
      const stars = this.platformManager.ninjaStars;
      const starsLen = stars.length;
      for (let i = 0; i < starsLen; i++) {
        const star = stars[i];
        if (!star.active) continue;

        const overlapX = (star.x < sliceX + sliceW) && (star.x + star.width > sliceX);
        const overlapY = (star.y < sliceY + sliceH) && (star.y + star.height > sliceY);

        if (overlapX && overlapY) {
          star.active = false;
          audio.playSmash();
          particles.emitDeflectionSlash(star.x + star.width / 2, star.y + star.height / 2, false);
          
          // Trigger epic vertical lightning strike!
          particles.emitSkyLightning(star.x + star.width / 2, star.y + star.height / 2);

          const isLaser = star.projType === 'laser';
          this.score += this.player.doublePointsTimer > 0 ? 200 : 100;
          this.addTrauma(isLaser ? 0.45 : 0.35); // more shake for lasers
          this.hitstopTimer = 0.035; // 35ms freeze frame
          this.spawnFloatingText(
            star.x + star.width / 2,
            star.y - 10,
            (Math.random() - 0.5) * 35,
            this.player.doublePointsTimer > 0 ? (isLaser ? 'LASER DEFLECT! +200' : 'SLICED! +200') : (isLaser ? 'LASER DEFLECT! +100' : 'SLICED! +100'),
            '#00f3ff',
            '900 13px Orbitron',
            0.95
          );
        }
      }

      // Slice Enemies
      const enemies = this.platformManager.enemies;
      const enemiesLen = enemies.length;
      for (let i = 0; i < enemiesLen; i++) {
        const enemy = enemies[i];
        if (!enemy.active) continue;

        const overlapX = (enemy.x < sliceX + sliceW) && (enemy.x + enemy.width > sliceX);
        const overlapY = (enemy.y < sliceY + sliceH) && (enemy.y + enemy.height > sliceY);

        if (overlapX && overlapY) {
          enemy.active = false;
          audio.playHit();
          particles.emitDeflectionSlash(enemy.x + enemy.width / 2, enemy.y + enemy.height / 2, false);

          // Trigger epic vertical lightning strike!
          particles.emitSkyLightning(enemy.x + enemy.width / 2, enemy.y + enemy.height / 2);

          const isPolice = enemy.enemyType === 'police';
          this.score += this.player.doublePointsTimer > 0 ? 500 : 250;
          this.addTrauma(0.50); // heavy hit shake
          this.hitstopTimer = 0.055; // 55ms freeze frame
          this.spawnFloatingText(
            enemy.x + enemy.width / 2,
            enemy.y - 10,
            (Math.random() - 0.5) * 40,
            this.player.doublePointsTimer > 0 ? (isPolice ? 'POLICE SMASH! +500' : 'NINJA SLICED! +500') : (isPolice ? 'POLICE SMASH! +250' : 'NINJA SLICED! +250'),
            '#00f3ff',
            'italic 900 15px Orbitron',
            1.1
          );
        }
      }
    }

    // Update floating pop-up texts
    for (let i = 0; i < this.floatingTextsPool.length; i++) {
      const text = this.floatingTextsPool[i];
      if (!text.active) continue;
      text.y -= 70 * dt; // float upwards
      if (text.vx) text.x += text.vx * dt;
      text.life -= dt;
      if (text.life <= 0) {
        text.active = false;
      }
    }

    // C. Magnet core attraction (pull yellow boxes to player hip)
    if (this.player.magnetTimer > 0) {
      const px = this.player.x + this.player.width / 2;
      const py = this.player.y + this.player.height / 2;
      this.platformManager.yellowBoxes.forEach(box => {
        if (!box.active) return;
        const dx = px - (box.x + box.width / 2);
        const dy = py - (box.y + box.height / 2);
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 240) {
          const force = ((240 - dist) / 240) * 1750; // strong magnetic pull (overcomes max speedX)
          box.x += (dx / dist) * force * dt;
          box.y += (dy / dist) * force * dt;
        }
      });
    }

    // D. Collision resolutions

    // Player with platforms & solid ground floor
    this.player.checkPlatformCollisions(this.platformManager.platforms);

    // Jump pads launch
    const hitJumpPad = this.platformManager.checkJumpPadCollisions(this.player);
    if (hitJumpPad) {
      this.addTrauma(0.35);
    }

    const px = this.player.x;
    const pw = this.player.width;
    const py = this.player.y;
    const ph = this.player.height;
    const hasShield = this.player.pulseShieldTimer > 0;
    const shieldRadius = 90;
    const spx = px + pw / 2;
    const spy = py + ph / 2 - 8;

    // Yellow boxes (Cores) collisions (already optimized inside platformManager check)
    const smashCount = this.platformManager.checkYellowBoxCollisions(this.player);
    if (smashCount > 0) {
      this.yellowBoxesSmashed += smashCount;
      
      this.combo += smashCount;
      this.comboTimer = this.comboMaxDuration;
      
      const scoreAward = 100 * this.combo * smashCount;
      this.score += this.player.doublePointsTimer > 0 ? scoreAward * 2 : scoreAward;

      audio.playSmash();
      particles.emitComboSurgeBurst(this.player.x + this.player.width/2, this.player.y + this.player.height/2, this.combo);
      
      // Combo popups & extra screen rumble for high combos!
      let comment = `+${scoreAward}`;
      let color = '#ffea00';
      let font = '900 16px Orbitron';

      if (this.combo >= 12) {
        comment = `COMBO x${this.combo}! NEON DEMIGOD!`;
        color = '#ff0055';
        font = 'italic 900 26px Orbitron';
        this.addTrauma(0.85);
        this.hitstopTimer = 0.12; // 120ms freeze
      } else if (this.combo >= 8) {
        comment = `COMBO x${this.combo}! CHAOS SURGE!`;
        color = '#33ffaa';
        font = 'italic 900 22px Orbitron';
        this.addTrauma(0.70);
        this.hitstopTimer = 0.08; // 80ms freeze
      } else if (this.combo >= 4) {
        comment = `COMBO x${this.combo}! HYPER RUN!`;
        color = '#00f3ff';
        font = '900 18px Orbitron';
        this.addTrauma(0.50);
        this.hitstopTimer = 0.05; // 50ms freeze
      } else if (this.combo >= 2) {
        comment = `COMBO x${this.combo}!`;
        color = '#ffea00';
        font = '900 16px Orbitron';
        this.addTrauma(0.35);
      } else {
        this.addTrauma(0.20);
      }

      this.spawnFloatingText(
        this.player.x + this.player.width / 2 + (Math.random() - 0.5) * 30,
        this.player.y - 20,
        (Math.random() - 0.5) * 40,
        comment,
        color,
        font,
        1.2
      );
    }

    // Consolidated Spikes Collisions (Shield Deflection + Player Damage in one loop)
    const spikes = this.platformManager.spikes;
    const spikesLen = spikes.length;
    for (let i = 0; i < spikesLen; i++) {
      const spike = spikes[i];
      if (spike.active === false) continue;
      
      const activeRadius = hasShield ? shieldRadius : 0;
      if (spike.x > px + pw + activeRadius) continue;
      if (spike.x + spike.width < px - activeRadius) continue;

      const sx = spike.x + spike.width / 2;
      const sy = spike.y + spike.height / 2;

      if (hasShield) {
        const dx = spx - sx;
        const dy = spy - sy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < shieldRadius) {
          spike.active = false; // vaporize/destroy spike
          audio.playSmash();
          particles.emitDeflectionSlash(sx, sy, true);
          this.score += this.player.doublePointsTimer > 0 ? 300 : 150;
          this.addTrauma(0.40);
          this.hitstopTimer = 0.04; // 40ms freeze
          this.spawnFloatingText(
            sx,
            sy - 10,
            (Math.random() - 0.5) * 35,
            this.player.doublePointsTimer > 0 ? 'SHIELD BLAST! +300' : 'SHIELD BLAST! +150',
            '#33ffaa',
            '900 12px Orbitron',
            0.95
          );
          continue; // Vaporized, so skip damage check
        }
      }

      // Damage collision check
      const paddingX = 4;
      const paddingY = 2;
      const overlapX = (px + pw > spike.x + paddingX) && 
                       (px < spike.x + spike.width - paddingX);
      const overlapY = (py + ph > spike.y + paddingY) && 
                       (py < spike.y + spike.height - paddingY);

      if (overlapX && overlapY) {
        if (this.player.isDashing) {
          // Smash through spike!
          spike.active = false;
          audio.playSmash();
          particles.emitDeflectionSlash(sx, sy, false);
          this.score += this.player.doublePointsTimer > 0 ? 400 : 200;
          this.addTrauma(0.50);
          this.hitstopTimer = 0.06; // 60ms freeze
          this.spawnFloatingText(
            sx,
            sy - 10,
            (Math.random() - 0.5) * 35,
            this.player.doublePointsTimer > 0 ? 'SPIKE SMASHED! +400' : 'SPIKE SMASHED! +200',
            '#00f3ff',
            'italic 900 14px Orbitron',
            1.05
          );
        } else {
          this.takeDamage();
          return;
        }
      }
    }

    // Power-ups collection collision (optimized loop)
    const powerups = this.platformManager.powerups;
    const powerupsLen = powerups.length;
    for (let i = 0; i < powerupsLen; i++) {
      const p = powerups[i];
      if (!p.active) continue;

      if (p.x > px + pw) continue;
      if (p.x + p.width < px) continue;

      const overlapX = (px + pw > p.x) && (px < p.x + p.width);
      const overlapY = (py + ph > p.y) && (py < p.y + p.height);

      if (overlapX && overlapY) {
        p.active = false;
        audio.playSmash();
        let label = '';
        let color = '#ffffff';
        // Reset all powerups when a new one is collected to prevent overlapping active visual states
        this.player.magnetTimer = 0;
        this.player.hyperDashTimer = 0;
        this.player.pulseShieldTimer = 0;
        this.player.slowMoTimer = 0;
        this.player.doublePointsTimer = 0;

        if (p.type === 'magnet') {
          this.player.magnetTimer = 6.0;
          label = 'MAGNET POWER!';
          color = '#d333ff';
        } else if (p.type === 'hyperdash') {
          this.player.hyperDashTimer = 4.0;
          label = 'HYPER DASH!';
          color = '#00f3ff';
        } else if (p.type === 'pulse') {
          this.player.pulseShieldTimer = 5.0;
          label = 'PULSE SHIELD!';
          color = '#33ffaa';
        } else if (p.type === 'timewarp') {
          this.player.slowMoTimer = 5.0;
          label = 'TIME WARP!';
          color = '#ffaa00';
        } else if (p.type === 'doublepoints') {
          this.player.doublePointsTimer = 6.0;
          label = 'DOUBLE SCORE!';
          color = '#ff0077';
        }

        this.spawnFloatingText(
          p.x + p.width/2,
          p.y - 15,
          0,
          label,
          color,
          'italic 900 20px Orbitron',
          1.4
        );
        particles.emitJumpDust(p.x + p.width/2, p.y + p.height/2);
      }
    }

    // Consolidated Enemies Collisions (Shield Deflection + Player Damage in one loop)
    const enemies = this.platformManager.enemies;
    const enemiesLen = enemies.length;
    for (let i = 0; i < enemiesLen; i++) {
      const enemy = enemies[i];
      if (!enemy.active) continue;

      const activeRadius = hasShield ? shieldRadius : 0;
      if (enemy.x > px + pw + activeRadius) continue;
      if (enemy.x + enemy.width < px - activeRadius) continue;

      const ex = enemy.x + enemy.width / 2;
      const ey = enemy.y + enemy.height / 2;

      if (hasShield) {
        const dx = spx - ex;
        const dy = spy - ey;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < shieldRadius) {
          enemy.active = false; // vaporize enemy
          audio.playHit();
          particles.emitDeflectionSlash(ex, ey, true);
          this.score += this.player.doublePointsTimer > 0 ? 500 : 250;
          this.addTrauma(0.55);
          this.hitstopTimer = 0.07; // 70ms freeze
          this.spawnFloatingText(
            ex,
            ey - 10,
            (Math.random() - 0.5) * 35,
            this.player.doublePointsTimer > 0 ? 'NINJA VAPORIZED! +500' : 'NINJA VAPORIZED! +250',
            '#33ffaa',
            '900 13px Orbitron',
            1.1
          );
          continue; // Deflected, skip standard damage check
        }
      }

      // Standard player collision
      const enemyPaddingX = 4;
      const enemyPaddingY = 2;
      const overlapX = (px + pw > enemy.x + enemyPaddingX) && 
                       (px < enemy.x + enemy.width - enemyPaddingX);
      const overlapY = (py + ph > enemy.y + enemyPaddingY) && 
                       (py < enemy.y + enemy.height - enemyPaddingY);

      if (overlapX && overlapY) {
        if (this.player.isDashing) {
          // Smash and destroy enemy drone while dashing!
          enemy.active = false;
          audio.playHit();
          particles.emitDeflectionSlash(ex, ey, false);
          this.score += this.player.doublePointsTimer > 0 ? 500 : 250;
          this.addTrauma(0.60);
          this.hitstopTimer = 0.08; // 80ms freeze
          this.spawnFloatingText(
            ex,
            ey - 10,
            (Math.random() - 0.5) * 40,
            this.player.doublePointsTimer > 0 ? 'NINJA SMASHED! +500' : 'NINJA SMASHED! +250',
            '#00f3ff',
            'italic 900 16px Orbitron',
            1.2
          );
        } else {
          // Crashing into enemy without dash is instant death!
          this.takeDamage();
          return;
        }
      }
    }

    // Consolidated Ninja Stars Collisions (Shield Deflection + Player Damage in one loop)
    const stars = this.platformManager.ninjaStars;
    const starsLen = stars.length;
    for (let i = 0; i < starsLen; i++) {
      const star = stars[i];
      if (!star.active) continue;

      const activeRadius = hasShield ? shieldRadius : 0;
      if (star.x > px + pw + Math.max(activeRadius, 250)) continue; 
      if (star.x + star.width < px - Math.max(activeRadius, 250)) continue;

      const sx = star.x + star.width / 2;
      const sy = star.y + star.height / 2;

      if (hasShield) {
        const dx = spx - sx;
        const dy = spy - sy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < shieldRadius) {
          star.active = false; // vaporize star
          audio.playSmash();
          particles.emitDeflectionSlash(sx, sy, true);
          this.score += this.player.doublePointsTimer > 0 ? 200 : 100;
          this.addTrauma(0.30);
          this.hitstopTimer = 0.03; // 30ms freeze
          this.spawnFloatingText(
            sx,
            sy - 10,
            (Math.random() - 0.5) * 35,
            this.player.doublePointsTimer > 0 ? 'DEFLECT! +200' : 'DEFLECT! +100',
            '#33ffaa',
            '900 12px Orbitron',
            0.95
          );
          continue; // Deflected, skip damage check
        }
      }

      // Standard player collision
      const starPaddingX = 5.5;
      const starPaddingY = 5.5;
      const overlapX = (px + pw > star.x + starPaddingX) && 
                       (px < star.x + star.width - starPaddingX);
      const overlapY = (py + ph > star.y + starPaddingY) && 
                       (py < star.y + star.height - starPaddingY);

      if (overlapX && overlapY) {
        if (this.player.isDashing) {
          // Deflect/destroy ninja star during dash!
          star.active = false;
          audio.playSmash();
          particles.emitDeflectionSlash(sx, sy, false);
          this.score += this.player.doublePointsTimer > 0 ? 200 : 100;
          this.addTrauma(0.40);
          this.hitstopTimer = 0.04; // 40ms freeze
          this.spawnFloatingText(
            sx,
            sy - 10,
            (Math.random() - 0.5) * 35,
            this.player.doublePointsTimer > 0 ? 'STAR DEFLECTED! +200' : 'STAR DEFLECTED! +100',
            '#00f3ff',
            '900 12px Orbitron',
            1.0
          );
        } else {
          // Instant elimination!
          this.takeDamage();
          return;
        }
      }
    }

    // E. Combo Decay
    if (this.combo > 1) {
      if (this.player.doublePointsTimer <= 0) {
        this.comboTimer -= dt;
      }
      if (this.comboTimer <= 0) {
        this.combo = 1;
      }
    }

    // F. Passive score gain
    this._passiveAcc = (this._passiveAcc || 0) + 10 * dt;
    const passiveScore = Math.floor(this._passiveAcc);
    this._passiveAcc -= passiveScore;
    this.score += this.player.doublePointsTimer > 0 ? passiveScore * 2 : passiveScore;

    // G. Death checks (falling below floor height of 520, fall limit at 590)
    if (this.player.y > 590) {
      this.triggerGameOver();
      return;
    }

    // Update UI HUD values (use Shields indicator for active powerup segments)
    let powerupSegments = 1; // 1 segment = normal
    if (this.player.hyperDashTimer > 0) powerupSegments = 3;
    else if (this.player.magnetTimer > 0) powerupSegments = 2;
    else if (this.player.pulseShieldTimer > 0) powerupSegments = 3;
    else if (this.player.slowMoTimer > 0) powerupSegments = 3;
    else if (this.player.doublePointsTimer > 0) powerupSegments = 2;

    ui.updateHUD(
      this.score, 
      this.combo, 
      powerupSegments, 
      this.player.lives, 
      this.player.canDash
    );
  }

  spawnFloatingText(x, y, vx, str, color, font, life = 1.2) {
    // Find an inactive slot
    for (let i = 0; i < this.floatingTextsPool.length; i++) {
      const txt = this.floatingTextsPool[i];
      if (!txt.active) {
        txt.active = true;
        txt.x = x;
        txt.y = y;
        txt.vx = vx;
        txt.str = str;
        txt.color = color;
        txt.font = font;
        txt.life = life;
        txt.maxLife = life;
        return;
      }
    }
    // If pool is full, reuse the oldest active text
    let oldest = null;
    let minLife = Infinity;
    for (let i = 0; i < this.floatingTextsPool.length; i++) {
      const txt = this.floatingTextsPool[i];
      if (txt.active && txt.life < minLife) {
        minLife = txt.life;
        oldest = txt;
      }
    }
    if (oldest) {
      oldest.x = x;
      oldest.y = y;
      oldest.vx = vx;
      oldest.str = str;
      oldest.color = color;
      oldest.font = font;
      oldest.life = life;
      oldest.maxLife = life;
    }
  }

  triggerGameOver() {
    if (this.pendingGameOver) return; // Prevent double trigger
    
    audio.stopBGM();
    audio.playHit();
    
    // Spawn death particles (they will freeze in mid-air because update is halted)
    particles.emitSpikeHit(this.player.x + this.player.width / 2, this.player.y + this.player.height / 2);
    
    // Spawn physical tumbling/bouncing ragdoll limbs!
    particles.emitPlayerRagdoll(this.player.x + this.player.width / 2, this.player.y + this.player.height / 2, this.player.vy);
    
    this.addTrauma(1.0);
    this.hitstopTimer = 0.15; // 150ms hitstop
    this.pendingGameOver = true;
  }

  triggerGameOverActual() {
    this.state = 'GAMEOVER';
    this.pendingGameOver = false;
    this.gameOverCooldown = 0.55; // 550ms reload cooldown to avoid accidental restart
    this._gameOverUnlockAt = performance.now() + 550;
    ui.showGameOverMenu(this.score, this.yellowBoxesSmashed, this.timeElapsed);
    const hasHook = typeof window.onRunnerGameOver === 'function';
    if (hasHook) {
      window.onRunnerGameOver(this.score, this.yellowBoxesSmashed, this.timeElapsed);
    }
    if (this._authMod && this._dbSession) {
      const uname = this._dbSession.username;
      const earned = this.score >= 150 ? Math.min(50, Math.floor(this.score / 250) + 1) : 0;
      if (earned > 0) {
        if (!hasHook) this._authMod.addCoins?.(uname, earned);
        this._authMod.updateChallengeProgress?.(uname, 'coins', earned);
      }
      const xpGain = Math.min(60, Math.max(5, Math.floor(this.score / 120)));
      this._authMod.awardXp?.(uname, xpGain);
      this._authMod.updateChallengeProgress?.(uname, 'runner_score', Math.floor(this.score), true);
      this._authMod.checkAutoBadges?.(uname);
    }
  }

  render() {
    // Clear screen
    this.ctx.fillStyle = '#070913';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Render parallax background elements (stars)
    particles.drawBackground(this.ctx);

    // Save context for camera screenshake
    this.ctx.save();
    
    if (this.trauma > 0) {
      const maxOffset = 24; // Maximum translation offset in pixels
      const traumaSq = this.trauma * this.trauma;
      const dx = (Math.random() - 0.5) * 2 * traumaSq * maxOffset;
      const dy = (Math.random() - 0.5) * 2 * traumaSq * maxOffset;
      
      // Rotational tilt shake: \theta = \text{random} \times 0.04 \times trauma^2
      const maxTilt = 0.04; // Maximum tilt angle in radians
      const angle = (Math.random() - 0.5) * 2 * traumaSq * maxTilt;
      
      const centerX = this.canvas.width / 2;
      const centerY = this.canvas.height / 2;
      this.ctx.translate(centerX + dx, centerY + dy);
      this.ctx.rotate(angle);
      this.ctx.translate(-centerX, -centerY);
    }

    // Render world objects
    this.platformManager.draw(this.ctx, this.timeElapsed);
    
    // Only draw player if not on game over screen or menu
    if (this.state === 'PLAYING' || this.state === 'PAUSED') {
      if (typeof window.drawRunnerRemotes === 'function') {
        window.drawRunnerRemotes(this.ctx);
      }
      this.player.draw(this.ctx);
    }

    // Draw active particle trails / explosions
    particles.drawForeground(this.ctx);

    // Draw floating pop-up texts (with arcade neon glow) - zero-allocation dual pass style
    this.ctx.save();
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';
    for (let i = 0; i < this.floatingTextsPool.length; i++) {
      const text = this.floatingTextsPool[i];
      if (!text.active) continue;

      const alpha = Math.max(0, Math.min(1.0, text.life * 2));
      this.ctx.font = text.font || '900 24px Orbitron';

      // Pass 1: Neon Glow Stroke
      this.ctx.globalAlpha = alpha * 0.5;
      this.ctx.strokeStyle = text.color;
      this.ctx.lineWidth = 6;
      this.ctx.lineJoin = 'round';
      this.ctx.strokeText(text.str, text.x, text.y);

      // Pass 2: White Core Fill
      this.ctx.globalAlpha = alpha;
      this.ctx.fillStyle = '#ffffff';
      this.ctx.fillText(text.str, text.x, text.y);
    }
    this.ctx.restore();

    this.ctx.restore();
  }
}

// Initialise the game object when the script is loaded
const game = new Game();
window.addEventListener('DOMContentLoaded', () => {
  game.init();
});
