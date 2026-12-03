class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.prevY = y;
    this.width = 24;
    this.height = 46;
    this.animTimer = 0;
    
    // Geometry Dash Style locked line & offsets
    this.dashVisualOffset = 0;
    
    // Power-up timers
    this.magnetTimer = 0;
    this.hyperDashTimer = 0;
    this.slowMoTimer = 0;
    this.doublePointsTimer = 0;
    
    // Physics (Horizontal speeds are automatic now, vertical speed remains)
    this.vx = 0;
    this.vy = 0;
    this.gravity = 1750; // slightly higher gravity for tighter Geometry Dash jump feel
    this.jumpForce = -640; // slightly stronger jumps
    this.terminalVelocity = 1050; // slightly higher terminal velocity for faster drops
    this.pulseShieldTimer = 0; // Pulse shield power-up timer
    
    // Jump states
    this.onGround = false;
    this.jumpCount = 0;
    this.maxJumps = 2; // Double jump
    
    // Dash states
    this.canDash = true;
    this.isDashing = false;
    this.dashTimer = 0;
    this.dashDuration = 0.18; // 180ms dash
    this.dashSpeed = 950;
    this.dashCooldownTimer = 0;
    this.dashCooldown = 1.2; // 1.2s cooldown
    this.dashDirection = 1; // 1 = right, -1 = left (always face right during auto-run)
    
    // Combat / Lives
    this.lives = 2;
    this.maxLives = 2;
    this.isInvincible = false;
    this.invincibilityTimer = 0;
    this.invincibilityDuration = 1.8;
    this.blinkTimer = 0;
    this.isVisible = true;

    // Movement history (for trail rendering)
    this.trailTimer = 0;

    // Squash and stretch spring variables
    this.squashScaleX = 1.0;
    this.squashScaleY = 1.0;
    this.squashVelX = 0;
    this.squashVelY = 0;
    
    this.isHoldingSword = false;
    
    // Control bindings
    this.keys = {
      jump: false,
      dash: false
    };
  }

  reset(x, y) {
    this.x = x;
    this.y = y;
    this.prevY = y;
    this.vx = 0;
    this.vy = 0;
    this.onGround = false;
    this.jumpCount = 0;
    this.animTimer = 0;
    this.dashVisualOffset = 0;
    this.magnetTimer = 0;
    this.hyperDashTimer = 0;
    this.pulseShieldTimer = 0;
    this.slowMoTimer = 0;
    this.doublePointsTimer = 0;
    this.canDash = true;
    this.isDashing = false;
    this.dashTimer = 0;
    this.dashCooldownTimer = 0;
    this.lives = this.maxLives;
    this.isInvincible = false;
    this.invincibilityTimer = 0;
    this.isVisible = true;
    this.squashScaleX = 1.0;
    this.squashScaleY = 1.0;
    this.squashVelX = 0;
    this.squashVelY = 0;
    this.isHoldingSword = false;
    this.dashGhosts = [];
    this.keys = { jump: false, dash: false };
  }

  update(dt, gameSpeedMultiplier, scrollSpeed = 0) {
    // Spring physics for squash and stretch bounce-back
    const springTension = 180;
    const springDamping = 12;

    const forceX = -springTension * (this.squashScaleX - 1.0) - springDamping * this.squashVelX;
    this.squashVelX += forceX * dt;
    this.squashScaleX += this.squashVelX * dt;

    const forceY = -springTension * (this.squashScaleY - 1.0) - springDamping * this.squashVelY;
    this.squashVelY += forceY * dt;
    this.squashScaleY += this.squashVelY * dt;

    // 1. Cooldown timers
    if (this.hyperDashTimer > 0) {
      this.hyperDashTimer -= dt;
      this.canDash = true;
      this.dashCooldownTimer = 0;
    } else if (this.dashCooldownTimer > 0) {
      this.dashCooldownTimer -= dt;
      if (this.dashCooldownTimer <= 0) {
        this.canDash = true;
      }
    }

    if (this.magnetTimer > 0) {
      this.magnetTimer -= dt;
    }

    if (this.pulseShieldTimer > 0) {
      this.pulseShieldTimer -= dt;
    }

    if (this.slowMoTimer > 0) {
      this.slowMoTimer -= dt;
    }

    if (this.doublePointsTimer > 0) {
      this.doublePointsTimer -= dt;
    }
    
    if (this.isInvincible && !this.isDashing) {
      this.invincibilityTimer -= dt;
      this.blinkTimer += dt;
      if (this.blinkTimer >= 0.08) {
        this.isVisible = !this.isVisible;
        this.blinkTimer = 0;
      }
      if (this.invincibilityTimer <= 0) {
        this.isInvincible = false;
        this.isVisible = true;
      }
    }

    // 2. Dash / Auto-Run positioning behavior
    if (this.isDashing) {
      this.dashTimer -= dt;
      this.vy = 0; // Ignore gravity while dashing
      
      // Visual forward surge offset (surges forward by 120px)
      this.dashVisualOffset = Math.min(120, this.dashVisualOffset + 700 * dt);
      
      // Emit multi-colored dash ghosts (capturing full stickman pose)
      this.trailTimer += dt;
      if (this.trailTimer >= 0.035) {
        const colors = ['#00f3ff', '#ff0077', '#33ffaa', '#ffea00', '#d333ff'];
        const colorIndex = Math.floor(performance.now() / 80) % colors.length;
        this.dashGhosts.push({
          x: this.x,
          y: this.y,
          width: this.width,
          height: this.height,
          animTimer: this.animTimer,
          squashScaleX: this.squashScaleX,
          squashScaleY: this.squashScaleY,
          isDashing: this.isDashing,
          onGround: this.onGround,
          dashDirection: this.dashDirection,
          opacity: 0.65,
          color: colors[colorIndex],
          life: 0.28 // seconds to live
        });
        this.trailTimer = 0;
      }

      if (this.dashTimer <= 0) {
        this.isDashing = false;
      }
    } else {
      // Glides smoothly back to auto-run locked line
      this.dashVisualOffset = Math.max(0, this.dashVisualOffset - 250 * dt);
    }
    
    // Update active ghost positions (offset by scroll speed so they pin to platforms)
    const ghostLen = this.dashGhosts.length;
    for (let i = ghostLen - 1; i >= 0; i--) {
      const ghost = this.dashGhosts[i];
      ghost.x -= scrollSpeed * dt;
      ghost.opacity -= dt / ghost.life;
      if (ghost.opacity <= 0) {
        this.dashGhosts.splice(i, 1);
      }
    }
    
    // Auto-scroller locked position
    this.x = 160 + this.dashVisualOffset;

    // 3. Vertical physics (gravity)
    if (!this.onGround && !this.isDashing) {
      this.vy += this.gravity * dt;
      if (this.vy > this.terminalVelocity) {
        this.vy = this.terminalVelocity;
      }
    }
    
    // Apply vertical speed
    this.prevY = this.y;
    this.y += this.vy * dt;
    
    // Increment run animation timer (simulate constant run cycle when on ground)
    if (this.onGround) {
      this.animTimer += dt * 18 * gameSpeedMultiplier;
      // Emit running dust particles
      particles.emitRunDust(this.x, this.y + this.height, 120);
    } else {
      this.animTimer += dt * 5;
    }
  }

  moveTowards(current, target, step) {
    if (current < target) {
      return Math.min(current + step, target);
    } else {
      return Math.max(current - step, target);
    }
  }

  checkWorldBounds() {
    // Left boundary
    if (this.x < 0) {
      this.x = 0;
      this.vx = 0;
    }
    // Right boundary
    if (this.x + this.width > 1024) {
      this.x = 1024 - this.width;
      this.vx = 0;
    }
  }

  jump() {
    if (this.isDashing) return;
    
    if (this.onGround) {
      this.vy = this.jumpForce;
      this.onGround = false;
      this.jumpCount = 1;
      audio.playJump();
      particles.emitJumpDust(this.x + this.width / 2, this.y + this.height);
      this.squashScaleX = 0.70; // stretch horizontally thin
      this.squashScaleY = 1.35; // stretch vertically long
      this.squashVelX = 0;
      this.squashVelY = 0;
    } else if (this.jumpCount < this.maxJumps) {
      // Double jump
      this.vy = this.jumpForce * 0.95; // Slightly weaker second jump
      this.jumpCount++;
      audio.playDoubleJump();
      particles.emitJumpDust(this.x + this.width / 2, this.y + this.height);
      this.squashScaleX = 0.65;
      this.squashScaleY = 1.40;
      this.squashVelX = 0;
      this.squashVelY = 0;
    }
  }

  dash() {
    if ((!this.canDash && this.hyperDashTimer <= 0) || this.isDashing) return;
    
    this.isDashing = true;
    this.canDash = false;
    this.dashTimer = this.dashDuration;
    this.dashCooldownTimer = this.hyperDashTimer > 0 ? 0.04 : this.dashCooldown;
    this.vy = 0;
    this.trailTimer = 0;
    
    // Squash flat & stretch long for forward impulse
    this.squashScaleX = 1.45;
    this.squashScaleY = 0.65;
    this.squashVelX = 0;
    this.squashVelY = 0;

    // Play Dash Sound
    audio.playDash();
    
    // Flash particles at start of dash
    particles.emitJumpDust(this.x + this.width / 2, this.y + this.height / 2);
  }

  takeDamage() {
    if (this.isInvincible || this.isDashing) return false;
    
    this.shields--;
    audio.playHit();
    particles.emitSpikeHit(this.x + this.width / 2, this.y + this.height / 2);
    
    if (this.shields > 0) {
      // Knock player back and upwards
      this.vy = -350;
      this.vx = -this.dashDirection * 250;
      this.isInvincible = true;
      this.invincibilityTimer = this.invincibilityDuration;
      this.blinkTimer = 0;
    }
    
    return true; // Successfully took damage
  }

  heal() {
    // Replenish 1 shield (up to max)
    if (this.shields < this.maxShields) {
      this.shields++;
      return true;
    }
    return false;
  }

  // --- Collision Resolutions ---

  checkPlatformCollisions(platforms) {
    const playerBottom = this.y + this.height;
    const prevPlayerBottom = (this.prevY ?? this.y) + this.height;
    const fallSpeed = Math.abs(this.vy);

    // 1. Collide with solid Ground Floor at Y=520 (robust boundary check)
    if (playerBottom >= 520 && this.vy >= 0 && !this.isDashing) {
      if (!this.onGround) {
        const impact = Math.min(1.5, fallSpeed / 600);
        this.squashScaleY = 1.0 - (0.45 * impact); // squash down
        this.squashScaleX = 1.0 + (0.5 * impact);  // stretch wide
        this.squashVelX = 0;
        this.squashVelY = 0;
      }
      this.y = 520 - this.height;
      this.vy = 0;
      this.onGround = true;
      this.jumpCount = 0;
      return;
    }

    if (this.vy < 0 || this.isDashing) {
      this.onGround = false;
      return; // Pass through from below, or dash ignores platforms
    }

    let wasOnGround = false;
    const len = platforms.length;

    for (let i = 0; i < len; i++) {
      const plat = platforms[i];
      if (plat.x > this.x + this.width) break; // Early exit: platforms are sorted left-to-right
      if (plat.x + plat.width < this.x) continue;

      const overlapX = (this.x + this.width > plat.x) && (this.x < plat.x + plat.width);
      const crossedTop = (playerBottom >= plat.y) && (prevPlayerBottom <= plat.y + 10);

      if (overlapX && crossedTop) {
        if (!this.onGround) {
          const impact = Math.min(1.5, fallSpeed / 600);
          this.squashScaleY = 1.0 - (0.45 * impact); // squash down
          this.squashScaleX = 1.0 + (0.5 * impact);  // stretch wide
          this.squashVelX = 0;
          this.squashVelY = 0;
        }
        // Snap player to top of platform
        this.y = plat.y - this.height;
        this.vy = 0;
        this.onGround = true;
        this.jumpCount = 0; // Reset jumps
        wasOnGround = true;
        
        // Trigger crumbly platform fall timer if stepped on
        if (plat.type === 'crumbly' && plat.touchTimer === null) {
          plat.touchTimer = 0.65; // falls in 650ms
        }
        break;
      }
    }

    if (!wasOnGround) {
      this.onGround = false;
    }
  }

  draw(ctx) {
    if (!this.isVisible) return;

    // Draw active dash ghosts first
    const ghostLen = this.dashGhosts.length;
    for (let i = 0; i < ghostLen; i++) {
      this.drawGhost(ctx, this.dashGhosts[i]);
    }

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    
    let glowColor = '';
    let coreColor = '';
    if (this.isDashing) {
      glowColor = 'rgba(0, 243, 255, 0.22)';
      coreColor = '#00f3ff';
    } else if (this.isInvincible) {
      glowColor = 'rgba(255, 255, 255, 0.22)';
      coreColor = '#ffffff';
    } else {
      glowColor = 'rgba(255, 51, 51, 0.22)';
      coreColor = '#ff3333';
    }

    // Translate to ground contact point (feet) for squash pivot, scale, then translate up to hip
    ctx.translate(this.x + this.width / 2, this.y + this.height);
    ctx.scale(this.dashDirection * this.squashScaleX, this.squashScaleY);
    ctx.translate(0, -16); // offset up to hip draw center

    // Dynamic rotation if dashing
    if (this.isDashing) {
      ctx.rotate(0.2); // tilt slightly forward
    }

    // Glow pass (thick lines)
    this.drawStickman(ctx, glowColor, 9.0, this.onGround, this.isDashing, this.animTimer, this.vy, this.isHoldingSword);

    // Core pass (thin lines)
    this.drawStickman(ctx, coreColor, 3.5, this.onGround, this.isDashing, this.animTimer, this.vy, this.isHoldingSword);

    // Sword & Slash Arc Sweep Pass (when dashing)
    if (this.isHoldingSword) {
      const handX = 14;
      const handY = -11;
      
      // Fast swing oscillation for animating the slice
      const swing = Math.sin(performance.now() / 35) * 0.15;
      const angle = swing; // straight forward relative to body tilt

      // Handle (Tsuka): extends backward from hand position
      const handleLength = 5.5;
      const handleX = handX - Math.cos(angle) * handleLength;
      const handleY = handY - Math.sin(angle) * handleLength;

      // Guard (Tsuba): perpendicular line at the hand position
      const guardLength = 4.5;
      const guardAngle = angle + Math.PI / 2;
      const guardX1 = handX - Math.cos(guardAngle) * guardLength;
      const guardY1 = handY - Math.sin(guardAngle) * guardLength;
      const guardX2 = handX + Math.cos(guardAngle) * guardLength;
      const guardY2 = handY + Math.sin(guardAngle) * guardLength;

      // Curved Blade (Katana): starts at handX, handY and curves forward/upward
      const bladeLength = 28;
      const tipAngle = angle - 0.15; // curve upward slightly at tip
      const tipX = handX + Math.cos(tipAngle) * bladeLength;
      const tipY = handY + Math.sin(tipAngle) * bladeLength;

      // Curve control point (creates traditional curved katana spine)
      const cpAngle = angle - 0.05;
      const cpX = handX + Math.cos(cpAngle) * (bladeLength * 0.5);
      const cpY = handY + Math.sin(cpAngle) * (bladeLength * 0.5);

      // 1. Draw Hilt (Tsuka) - Neon Red/Pink wrapping
      ctx.strokeStyle = '#ff0077';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'square';
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.lineTo(handleX, handleY);
      ctx.stroke();

      // 2. Draw Guard (Tsuba) - Glowing Gold/Yellow disk
      ctx.strokeStyle = '#ffea00';
      ctx.lineWidth = 3.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(guardX1, guardY1);
      ctx.lineTo(guardX2, guardY2);
      ctx.stroke();

      // 3. Draw Blade - Glow Pass (Thick neon-cyan curve)
      ctx.strokeStyle = 'rgba(0, 243, 255, 0.35)';
      ctx.lineWidth = 7.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.quadraticCurveTo(cpX, cpY, tipX, tipY);
      ctx.stroke();

      // 3. Draw Blade - Core Pass (Thin white curve)
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.quadraticCurveTo(cpX, cpY, tipX, tipY);
      ctx.stroke();

      // 3.5. Draw crackling electricity around the blade (enhanced visibility & volume)
      ctx.strokeStyle = 'rgba(0, 243, 255, 0.45)';
      ctx.lineWidth = 3.5;
      for (let s = 0; s < 3; s++) {
        ctx.beginPath();
        ctx.moveTo(handX, handY);
        const segments = 4;
        for (let j = 1; j < segments; j++) {
          const t = j / segments;
          const mt = 1 - t;
          // Wider crackle offset (up to 9px)
          const px = mt * mt * handX + 2 * mt * t * cpX + t * t * tipX + (Math.random() - 0.5) * 9.5;
          const py = mt * mt * handY + 2 * mt * t * cpY + t * t * tipY + (Math.random() - 0.5) * 9.5;
          ctx.lineTo(px, py);
        }
        ctx.lineTo(tipX, tipY);
        ctx.stroke();
      }

      // Pass 2: White-cyan thin electric cores
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      for (let s = 0; s < 3; s++) {
        ctx.beginPath();
        ctx.moveTo(handX, handY);
        const segments = 5;
        for (let j = 1; j < segments; j++) {
          const t = j / segments;
          const mt = 1 - t;
          const px = mt * mt * handX + 2 * mt * t * cpX + t * t * tipX + (Math.random() - 0.5) * 7.5;
          const py = mt * mt * handY + 2 * mt * t * cpY + t * t * tipY + (Math.random() - 0.5) * 7.5;
          ctx.lineTo(px, py);
        }
        ctx.lineTo(tipX, tipY);
        ctx.stroke();
      }

      // Pass 3: Draw small horizontal/perpendicular side lightning branches branching off
      ctx.strokeStyle = '#00f3ff';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      for (let branch = 1; branch <= 3; branch++) {
        const t = branch / 4; // branch at 25%, 50%, 75% along length
        const mt = 1 - t;
        const bx = mt * mt * handX + 2 * mt * t * cpX + t * t * tipX;
        const by = mt * mt * handY + 2 * mt * t * cpY + t * t * tipY;

        // Angle perpendicular to blade curve
        const anglePerp = tipAngle + Math.PI / 2 + (Math.random() - 0.5) * 0.5;
        const branchLen = 5 + Math.random() * 6;
        const bxEnd = bx + Math.cos(anglePerp) * branchLen;
        const byEnd = by + Math.sin(anglePerp) * branchLen;

        ctx.moveTo(bx, by);
        // Zig-zag mid point
        ctx.lineTo(bx + (bxEnd - bx) * 0.5 + (Math.random() - 0.5) * 3, by + (byEnd - by) * 0.5 + (Math.random() - 0.5) * 3);
        ctx.lineTo(bxEnd, byEnd);
      }
      ctx.stroke();

      // 4. Draw neon slice arc sweep in front
      ctx.save();
      ctx.globalAlpha = 0.65 + Math.sin(performance.now() / 30) * 0.3;
      
      // Arc glow
      ctx.strokeStyle = 'rgba(0, 243, 255, 0.22)';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.arc(handX, handY, 36, angle - 0.65, angle + 0.65);
      ctx.stroke();

      // Arc core
      ctx.strokeStyle = '#00f3ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(handX, handY, 36, angle - 0.65, angle + 0.65);
      ctx.stroke();
      
      ctx.restore();
    }

    // 5. Draw Power-up Orbiting Indicators
    if (this.hyperDashTimer > 0 || this.magnetTimer > 0 || this.pulseShieldTimer > 0 || this.slowMoTimer > 0 || this.doublePointsTimer > 0) {
      ctx.lineWidth = 2.0;
      
      const pulseRadius = 14 + Math.sin(this.animTimer * 1.5) * 4;
      
      if (this.hyperDashTimer > 0) {
        // Dash ring glow pass
        ctx.strokeStyle = 'rgba(0, 243, 255, 0.22)';
        ctx.lineWidth = 5.0;
        ctx.beginPath();
        ctx.arc(0, -8, pulseRadius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#00f3ff';
        ctx.lineWidth = 2.0;
        ctx.stroke();
      }
      if (this.magnetTimer > 0) {
        // Magnet ring glow pass
        ctx.strokeStyle = 'rgba(211, 51, 255, 0.22)';
        ctx.lineWidth = 5.0;
        ctx.beginPath();
        ctx.arc(0, -8, pulseRadius + 5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#d333ff';
        ctx.lineWidth = 2.0;
        ctx.stroke();
      }
      if (this.slowMoTimer > 0) {
        // Time ring glow pass
        ctx.strokeStyle = 'rgba(255, 170, 0, 0.22)';
        ctx.lineWidth = 5.0;
        ctx.beginPath();
        ctx.arc(0, -8, pulseRadius + 2, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#ffaa00';
        ctx.lineWidth = 2.0;
        ctx.stroke();
      }
      if (this.doublePointsTimer > 0) {
        // Double points glow pass
        ctx.strokeStyle = 'rgba(255, 0, 119, 0.22)';
        ctx.lineWidth = 5.0;
        ctx.beginPath();
        ctx.arc(0, -8, pulseRadius + 4, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#ff0077';
        ctx.lineWidth = 2.0;
        ctx.stroke();
      }
      if (this.pulseShieldTimer > 0) {
        // Rotating Shield Ring glow pass
        ctx.strokeStyle = 'rgba(51, 255, 170, 0.25)';
        ctx.lineWidth = 6.0;
        ctx.beginPath();
        ctx.arc(0, -8, 28, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#33ffaa';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Orbiting shield nodes (no shadowBlur)
        const angle = performance.now() / 200;
        for (let i = 0; i < 3; i++) {
          const a = angle + (i * Math.PI * 2 / 3);
          const nx = Math.cos(a) * 28;
          const ny = -8 + Math.sin(a) * 28;

          ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
          ctx.beginPath();
          ctx.arc(nx, ny, 7.0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(nx, ny, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Faint outer warning range ripple (90px)
        ctx.save();
        ctx.globalAlpha = 0.08 + Math.sin(performance.now() / 100) * 0.04;
        ctx.strokeStyle = '#33ffaa';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, -8, 90, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  drawGhost(ctx, ghost) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    
    ctx.translate(ghost.x + ghost.width / 2, ghost.y + ghost.height);
    ctx.scale(ghost.dashDirection * ghost.squashScaleX, ghost.squashScaleY);
    ctx.translate(0, -16); // Hip center
    ctx.rotate(0.2); // Dash tilt

    // Glow pass (thick line, low opacity)
    ctx.globalAlpha = ghost.opacity * 0.35;
    this.drawStickman(ctx, ghost.color, 8.0, ghost.onGround, ghost.isDashing, ghost.animTimer, 0);

    // Core pass (thin line)
    ctx.globalAlpha = ghost.opacity;
    this.drawStickman(ctx, ghost.color, 3.0, ghost.onGround, ghost.isDashing, ghost.animTimer, 0);

    ctx.restore();
  }

  drawStickman(ctx, color, lw, onGround, isDashing, animTimer, vy, isHoldingSword = false) {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lw;

    // 1. Torso
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -13);
    ctx.stroke();

    // 2. Head
    ctx.beginPath();
    ctx.arc(0, -19, 5.5, 0, Math.PI * 2);
    ctx.fill();

    // 3. Arms
    ctx.beginPath();
    if (isHoldingSword) {
      // Front arm reaching forward horizontally to hold sword
      ctx.moveTo(0, -11);
      ctx.lineTo(14, -11);
      // Back arm balance
      ctx.moveTo(0, -11);
      ctx.lineTo(-8, -4);
    } else if (isDashing) {
      ctx.moveTo(0, -11);
      ctx.lineTo(-12, -9);
      ctx.moveTo(0, -11);
      ctx.lineTo(-9, -5);
    } else if (!onGround) {
      if (vy < 0) {
        ctx.moveTo(0, -11);
        ctx.lineTo(-8, -20);
        ctx.moveTo(0, -11);
        ctx.lineTo(8, -20);
      } else {
        ctx.moveTo(0, -11);
        ctx.lineTo(-10, -13);
        ctx.moveTo(0, -11);
        ctx.lineTo(10, -13);
      }
    } else {
      // Swing arms when running on ground (Fixes static slide bug!)
      const swing = Math.sin(animTimer);
      ctx.moveTo(0, -11);
      ctx.lineTo(swing * 8, -5);
      ctx.moveTo(0, -11);
      ctx.lineTo(-swing * 8, -5);
    }
    ctx.stroke();

    // 4. Legs
    ctx.beginPath();
    if (isDashing) {
      ctx.moveTo(0, 0);
      ctx.lineTo(-8, 3);
      ctx.lineTo(-14, 2);
      ctx.moveTo(0, 0);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-12, -1);
    } else if (!onGround) {
      ctx.moveTo(0, 0);
      ctx.lineTo(-6, 5);
      ctx.lineTo(-4, 11);
      ctx.moveTo(0, 0);
      ctx.lineTo(6, 5);
      ctx.lineTo(4, 11);
    } else {
      // Swing legs when running on ground
      const swing = Math.sin(animTimer);
      const cosVal = Math.cos(animTimer);
      ctx.moveTo(0, 0);
      ctx.lineTo(swing * 5, 8);
      ctx.lineTo(swing * 9, 16 - Math.max(0, cosVal) * 3);
      ctx.moveTo(0, 0);
      ctx.lineTo(-swing * 5, 8);
      ctx.lineTo(-swing * 9, 16 - Math.max(0, -cosVal) * 3);
    }
    ctx.stroke();
  }
}

// Expose globally
window.Player = Player;
