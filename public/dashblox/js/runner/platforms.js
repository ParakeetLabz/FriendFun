function compactArray(arr, keepFn) {
  let writeIndex = 0;
  for (let i = 0; i < arr.length; i++) {
    if (keepFn(arr[i])) {
      arr[writeIndex] = arr[i];
      writeIndex++;
    }
  }
  arr.length = writeIndex;
}

class PlatformManager {
  constructor() {
    this.platforms = [];
    this.yellowBoxes = [];
    this.spikes = [];
    this.powerups = [];
    this.enemies = [];
    this.ninjaStars = [];
    this.jumpPads = [];
    
    // Level generation settings
    this.canvasWidth = 1024;
    this.canvasHeight = 576;
    this.minPlatformY = 180;
    this.maxPlatformY = 460;
    
    // Scrolling speed variables
    this.baseSpeed = 380;
    this.currentSpeed = this.baseSpeed;
    this.maxSpeed = 850;
    this.speedIncreaseRate = 18.0; // Speed increases by 18px/s every 10 seconds of gameplay
    
    // Spawn tracking
    this.lastPlatformX = 0;
  }

  reset() {
    this.platforms = [];
    this.yellowBoxes = [];
    this.spikes = [];
    this.powerups = [];
    this.enemies = [];
    this.ninjaStars = [];
    this.jumpPads = [];
    this.currentSpeed = this.baseSpeed;
    this.lastPlatformX = 0;
    
    // 1. Initial safe zone platforms for starting the run (always stable)
    this.spawnPlatform(0, 420, 500, 'stable'); // Main large start platform
    this.spawnPlatform(580, 360, 300, 'stable'); // Second platform
    this.spawnPlatform(940, 400, 260, 'stable'); // Third platform
  }

  update(dt, timeElapsed) {
    // Increase scroll speed over time (difficulty scaling - faster maximums!)
    if (this.currentSpeed < this.maxSpeed) {
      this.currentSpeed += (this.speedIncreaseRate / 10) * dt;
    }

    const speedX = this.currentSpeed;

    // 1. Move, fall, and filter platforms
    const platLen = this.platforms.length;
    for (let i = 0; i < platLen; i++) {
      const plat = this.platforms[i];
      plat.x -= speedX * dt;
      
      // If stepped on (crumbly), run timer and fall
      if (plat.touchTimer !== null) {
        plat.touchTimer -= dt;
        if (plat.touchTimer > 0) {
          // Emit orange crumble sparks while shaking
          particles.emitCrumbleSparks(plat.x, plat.y, plat.width);
        } else {
          plat.vy += 1200 * dt; // gravity for platform
          plat.y += plat.vy * dt;
        }
      }
    }
    this.compactPlatforms();

    // 2. Move and filter yellow boxes
    const boxLen = this.yellowBoxes.length;
    for (let i = 0; i < boxLen; i++) {
      this.yellowBoxes[i].x -= speedX * dt;
    }
    this.compactYellowBoxes();

    // 3. Move and filter spikes
    const spikeLen = this.spikes.length;
    for (let i = 0; i < spikeLen; i++) {
      this.spikes[i].x -= speedX * dt;
    }
    this.compactSpikes();

    // 4. Move and filter Power-ups
    const pLen = this.powerups.length;
    for (let i = 0; i < pLen; i++) {
      this.powerups[i].x -= speedX * dt;
    }
    this.compactPowerups();

    // 5. Move and filter Enemies
    const enemyLen = this.enemies.length;
    for (let i = 0; i < enemyLen; i++) {
      const enemy = this.enemies[i];
      enemy.x -= speedX * dt;
      // Shoot ninja stars
      if (enemy.active) {
        enemy.fireTimer -= dt;
        if (enemy.fireTimer <= 0) {
          const enemyType = enemy.enemyType || 'ninja';
          if (enemyType === 'ninja') {
            // Shoot a fast glowing ninja star left (parabolic arc)
            this.ninjaStars.push({
              x: enemy.x - 10,
              y: enemy.y + 5,
              width: 18,
              height: 18,
              vx: -(speedX + 340), // Really strong and fast!
              vy: -200, 
              gravity: 550,
              angle: 0,
              active: true,
              projType: 'star'
            });
            enemy.fireTimer = 0.8 + Math.random() * 0.6; // Faster fire rate for strong ninjas
          } else {
            // Police officer: shoots a straight red laser bullet horizontally left
            this.ninjaStars.push({
              x: enemy.x - 15,
              y: enemy.y + 11, // shoot from gun height
              width: 22,
              height: 6,
              vx: -(speedX + 440), // Goes straight and fast!
              vy: 0,
              gravity: 0, // No gravity, goes straight
              angle: 0,
              active: true,
              projType: 'laser'
            });
            enemy.fireTimer = 1.0 + Math.random() * 0.8;
          }
        }
        
        // Sync vertical height with parent platform (if falling)
        if (enemy.parentPlat) {
          enemy.y = enemy.parentPlat.y - enemy.height;
        }
      }
    }
    this.compactEnemies();

    // 6. Move and filter Ninja Stars (Enemy Projectiles)
    const starLen = this.ninjaStars.length;
    for (let i = 0; i < starLen; i++) {
      const star = this.ninjaStars[i];
      star.x += star.vx * dt;
      if (star.vy !== undefined) {
        star.vy += star.gravity * dt;
        star.y += star.vy * dt;
      }
      star.angle += 12 * dt; // spin effect
    }
    this.compactNinjaStars();

    // 6.5. Move and filter Jump Pads
    const padLen = this.jumpPads.length;
    for (let i = 0; i < padLen; i++) {
      const pad = this.jumpPads[i];
      pad.x -= speedX * dt;
      if (pad.parentPlat) {
        pad.y = pad.parentPlat.y - pad.height;
      }
    }
    this.compactJumpPads();

    // 7. Procedural spawning logic
    const rightEdge = this.getRightmostPlatformEdge();
    if (rightEdge < this.canvasWidth + 200) {
      this.generateNextPlatform(rightEdge, timeElapsed);
    }
  }

  getRightmostPlatformEdge() {
    let rightmost = 0;
    const len = this.platforms.length;
    for (let i = 0; i < len; i++) {
      const edge = this.platforms[i].x + this.platforms[i].width;
      if (edge > rightmost) {
        rightmost = edge;
      }
    }
    return rightmost;
  }

  spawnPlatform(x, y, width, type = 'stable') {
    const height = 24;
    this.platforms.push({ x, y, width, height, type, touchTimer: null, vy: 0 });
    this.lastPlatformX = x + width;
  }

  generateNextPlatform(startX, timeElapsed) {
    const difficultyFactor = Math.min(1.0, timeElapsed / 100);

    const gapX = Math.random() * (60 * difficultyFactor) + 60;
    const platWidth = Math.max(90, 320 - (200 * difficultyFactor * Math.random()));
    
    const lastPlat = this.platforms[this.platforms.length - 1];
    let platY = 400;
    if (lastPlat) {
      const changeY = (Math.random() - 0.5) * 160;
      platY = Math.max(this.minPlatformY + 40, Math.min(this.maxPlatformY - 20, lastPlat.y + changeY));
    }

    const nextX = startX + gapX;
    
    // Choose platform type: stable vs crumbly (falling if you stay too long)
    // 30% of platforms are crumbly, glowing magenta/orange
    const type = Math.random() < 0.30 ? 'crumbly' : 'stable';
    const isDoubleTier = Math.random() < 0.45;
    
    if (isDoubleTier) {
      // Lower lane platform
      this.spawnPlatform(nextX, platY, platWidth, type);
      const platObj1 = this.platforms[this.platforms.length - 1];
      this.spawnEntitiesOnPlatform(platObj1, timeElapsed, difficultyFactor);
      
      // Upper lane platform
      const upperPlatY = platY - 145;
      if (upperPlatY >= this.minPlatformY) {
        // Upper platform is stable to prevent unavoidable falls
        this.spawnPlatform(nextX, upperPlatY, platWidth, 'stable');
        const platObj2 = this.platforms[this.platforms.length - 1];
        this.spawnEntitiesOnPlatform(platObj2, timeElapsed, difficultyFactor);
      }
    } else {
      // Single lane platform
      this.spawnPlatform(nextX, platY, platWidth, type);
      const platObj = this.platforms[this.platforms.length - 1];
      this.spawnEntitiesOnPlatform(platObj, timeElapsed, difficultyFactor);
    }

    // High difficulty addition: Ceiling hazard spikes pointing downwards in the gap
    if (difficultyFactor > 0.3 && Math.random() < 0.5) {
      const gapCenterX = startX + gapX / 2;
      this.spikes.push({
        x: gapCenterX - 12,
        y: platY - 140,
        width: 24,
        height: 20,
        type: 'down',
        active: true
      });
    }

    // --- Floor Obstacles Spawning ---
    // Spawn spikes and yellow cores on the ground floor (Y=520)
    // 1. Spike in the gap (classic trap for players falling off platforms)
    if (gapX > 80 && Math.random() < 0.25 + 0.35 * difficultyFactor) {
      this.spikes.push({
        x: startX + gapX / 2 - 12,
        y: 520 - 20,
        width: 24,
        height: 20,
        type: 'up',
        active: true
      });
    }

    // 2. Obstacles on the floor under the new platform span
    if (timeElapsed > 2) {
      const numFloorSpikes = Math.random() < 0.20 + 0.40 * difficultyFactor ? 1 : 0;
      for (let i = 0; i < numFloorSpikes; i++) {
        const floorSpikeX = nextX + Math.random() * (platWidth - 40) + 20;
        this.spikes.push({
          x: floorSpikeX,
          y: 520 - 20,
          width: 24,
          height: 20,
          type: 'up',
          active: true
        });
      }

      // Spawn yellow cores on the floor
      if (Math.random() < 0.35) {
        const floorCoreX = nextX + Math.random() * (platWidth - 40) + 20;
        
        // Ensure no overlap with floor spikes
        let overlaps = false;
        const spikeCount = this.spikes.length;
        for (let j = 0; j < spikeCount; j++) {
          const s = this.spikes[j];
          if (s.y > 490 && Math.abs(s.x - floorCoreX) < 45) {
            overlaps = true;
            break;
          }
        }
        
        if (!overlaps) {
          this.yellowBoxes.push({
            x: floorCoreX,
            y: 520 - 30 - 12, // float slightly above ground so the player can collide comfortably
            width: 30,
            height: 30,
            active: true
          });
        }
      }
    }
  }

  spawnEntitiesOnPlatform(plat, timeElapsed, difficultyFactor) {
    const { x, y, width, type } = plat;
    
    // 1. Spawning Yellow Boxes (solid, bigger 30x30 collectibles)
    const boxCount = Math.floor(Math.random() * 3) + 1;
    const boxSpacing = 45;
    
    // Lower chance if spawning an enemy/power-up to keep layouts playable
    let spawnBoxes = Math.random() < 0.75;
    
    // 2. Spawn Power-ups (Hyper-Dash or Magnet)
    // 12% chance
    let spawnedPowerup = false;
    if (Math.random() < 0.12 && timeElapsed > 3) {
      const pTypes = ['magnet', 'hyperdash', 'pulse', 'timewarp', 'doublepoints'];
      const pType = pTypes[Math.floor(Math.random() * pTypes.length)];
      this.powerups.push({
        x: x + width / 2 - 12,
        y: y - 55,
        width: 24,
        height: 24,
        type: pType,
        active: true
      });
      spawnedPowerup = true;
      spawnBoxes = false; // prioritize powerups
    }

    // 3. Spawn Ninja Star Throwing Enemies (Drones) or Police Officers
    // 28% chance on stable platforms after 5 seconds
    let spawnedEnemy = false;
    if (!spawnedPowerup && type === 'stable' && timeElapsed > 5 && Math.random() < 0.28) {
      // 50% chance to spawn police, 50% to spawn ninja
      const enemyType = Math.random() < 0.5 ? 'police' : 'ninja';
      this.enemies.push({
        x: x + width / 2 - 13,
        y: y - 32,
        width: 26,
        height: 32,
        // Buffed ninja has faster fire timer, police has standard fire timer
        fireTimer: enemyType === 'ninja' ? (0.4 + Math.random() * 0.5) : (0.7 + Math.random() * 0.8),
        active: true,
        parentPlat: plat,
        enemyType: enemyType
      });
      spawnedEnemy = true;
      spawnBoxes = false; // prioritize enemies
    }

    // 3.5. Spawn Jump Pads (glowing green launcher pads)
    // 16% chance on stable platforms if no enemy or power-up spawned
    let spawnedJumpPad = false;
    if (!spawnedPowerup && !spawnedEnemy && type === 'stable' && Math.random() < 0.16) {
      this.jumpPads.push({
        x: x + width / 2 - 12,
        y: y - 10,
        width: 24,
        height: 10,
        active: true,
        parentPlat: plat
      });
      spawnedJumpPad = true;
      spawnBoxes = false; // prioritize jump pads
    }

    // Draw yellow boxes if no enemy or power-up was spawned
    if (spawnBoxes) {
      const isArc = Math.random() < 0.5;
      const boxSize = 30;

      for (let i = 0; i < boxCount; i++) {
        const platCenterX = x + width / 2;
        const groupWidth = boxCount * boxSpacing;
        const localX = platCenterX - groupWidth / 2 + (i * boxSpacing);
        
        let localY = y - 55;
        if (isArc) {
          const t = i / (boxCount - 1 || 1) - 0.5;
          localY -= (0.25 - t*t) * 110;
        }

        localY = Math.max(30, localY);

        this.yellowBoxes.push({
          x: localX,
          y: localY,
          width: boxSize,
          height: boxSize,
          active: true
        });
      }
    }

    // 4. Spawning Red Spikes
    // 35%-90% spike spawn rate on platforms
    if (timeElapsed > 4 && Math.random() < (0.35 + 0.55 * difficultyFactor)) {
      const spikeWidth = 24;
      const spikeHeight = 20;
      const maxSpikes = width > 200 ? 2 : 1;

      for (let i = 0; i < maxSpikes; i++) {
        const offset = Math.random() * (width - 50) + 25;
        const localX = x + offset;

        // Ensure we don't spawn a spike directly on top of another item
        let overlapping = false;
        
        const boxCount = this.yellowBoxes.length;
        for (let j = 0; j < boxCount; j++) {
          if (Math.abs(this.yellowBoxes[j].x - localX) < 35) {
            overlapping = true;
            break;
          }
        }
        
        if (!overlapping) {
          const enemyCount = this.enemies.length;
          for (let j = 0; j < enemyCount; j++) {
            if (Math.abs(this.enemies[j].x - localX) < 35) {
              overlapping = true;
              break;
            }
          }
        }

        if (!overlapping) {
          const pCount = this.powerups.length;
          for (let j = 0; j < pCount; j++) {
            if (Math.abs(this.powerups[j].x - localX) < 35) {
              overlapping = true;
              break;
            }
          }
        }

        if (!overlapping) {
          this.spikes.push({
            x: localX,
            y: y - spikeHeight,
            width: spikeWidth,
            height: spikeHeight,
            type: 'up',
            active: true
          });
          break;
        }
      }
    }
  }

  // Dedicated Zero-Allocation Compacters
  compactPlatforms() {
    let writeIndex = 0;
    const len = this.platforms.length;
    for (let i = 0; i < len; i++) {
      const plat = this.platforms[i];
      if (plat.x + plat.width > -50 && plat.y < 522) {
        this.platforms[writeIndex] = plat;
        writeIndex++;
      }
    }
    this.platforms.length = writeIndex;
  }

  compactYellowBoxes() {
    let writeIndex = 0;
    const len = this.yellowBoxes.length;
    for (let i = 0; i < len; i++) {
      const box = this.yellowBoxes[i];
      if (box.x + box.width > -50 && box.active) {
        this.yellowBoxes[writeIndex] = box;
        writeIndex++;
      }
    }
    this.yellowBoxes.length = writeIndex;
  }

  compactSpikes() {
    let writeIndex = 0;
    const len = this.spikes.length;
    for (let i = 0; i < len; i++) {
      const spike = this.spikes[i];
      if (spike.x + spike.width > -50 && spike.active !== false) {
        this.spikes[writeIndex] = spike;
        writeIndex++;
      }
    }
    this.spikes.length = writeIndex;
  }

  compactPowerups() {
    let writeIndex = 0;
    const len = this.powerups.length;
    for (let i = 0; i < len; i++) {
      const p = this.powerups[i];
      if (p.x + p.width > -50 && p.active) {
        this.powerups[writeIndex] = p;
        writeIndex++;
      }
    }
    this.powerups.length = writeIndex;
  }

  compactEnemies() {
    let writeIndex = 0;
    const len = this.enemies.length;
    for (let i = 0; i < len; i++) {
      const enemy = this.enemies[i];
      if (enemy.x + enemy.width > -50 && enemy.active && enemy.y < 700) {
        this.enemies[writeIndex] = enemy;
        writeIndex++;
      }
    }
    this.enemies.length = writeIndex;
  }

  compactNinjaStars() {
    let writeIndex = 0;
    const len = this.ninjaStars.length;
    for (let i = 0; i < len; i++) {
      const star = this.ninjaStars[i];
      if (star.x + star.width > -50 && star.y < 700 && star.active) {
        this.ninjaStars[writeIndex] = star;
        writeIndex++;
      }
    }
    this.ninjaStars.length = writeIndex;
  }

  compactJumpPads() {
    let writeIndex = 0;
    const len = this.jumpPads.length;
    for (let i = 0; i < len; i++) {
      const pad = this.jumpPads[i];
      if (pad.x + pad.width > -50 && pad.active && pad.y < 700) {
        this.jumpPads[writeIndex] = pad;
        writeIndex++;
      }
    }
    this.jumpPads.length = writeIndex;
  }

  // Check collision of player bounding box with yellow boxes
  checkYellowBoxCollisions(player) {
    let smashCount = 0;
    const px = player.x;
    const pw = player.width;
    const py = player.y;
    const ph = player.height;
    
    const len = this.yellowBoxes.length;
    for (let i = 0; i < len; i++) {
      const box = this.yellowBoxes[i];
      if (!box.active) continue;

      if (box.x > px + pw) break; // Early exit (sorted order)
      if (box.x + box.width < px) continue;

      const overlapX = (px + pw > box.x) && (px < box.x + box.width);
      const overlapY = (py + ph > box.y) && (py < box.y + box.height);

      if (overlapX && overlapY) {
        box.active = false;
        smashCount++;
      }
    }
    return smashCount;
  }

  // Check collision of player with red spikes
  checkSpikeCollisions(player) {
    const px = player.x;
    const pw = player.width;
    const py = player.y;
    const ph = player.height;
    const len = this.spikes.length;
    
    for (let i = 0; i < len; i++) {
      const spike = this.spikes[i];
      if (spike.active === false) continue;
      
      if (spike.x > px + pw) break; // Early exit (sorted order)
      if (spike.x + spike.width < px) continue;

      // Slightly shrink spike hitbox to make game feel fairer and responsive
      const paddingX = 4;
      const paddingY = 2;
      
      const overlapX = (px + pw > spike.x + paddingX) && 
                       (px < spike.x + spike.width - paddingX);
      const overlapY = (py + ph > spike.y + paddingY) && 
                       (py < spike.y + spike.height - paddingY);

      if (overlapX && overlapY) {
        return true; // Collided with spike
      }
    }
    return false;
  }

  // Check collision of player landing on a jump pad
  checkJumpPadCollisions(player) {
    const px = player.x;
    const pw = player.width;
    const py = player.y;
    const ph = player.height;
    const len = this.jumpPads.length;

    for (let i = 0; i < len; i++) {
      const pad = this.jumpPads[i];
      if (!pad.active) continue;
      
      if (pad.x > px + pw) break; // Early exit (sorted order)
      if (pad.x + pad.width < px) continue;
      
      const overlapX = (px + pw > pad.x) && (px < pad.x + pad.width);
      const playerBottom = py + ph;
      
      // Determine height relative to parent platform if falling
      let padY = pad.y;
      if (pad.parentPlat) {
        padY = pad.parentPlat.y - pad.height;
      }

      // Land on top of jump pad moving down
      const overlapY = (playerBottom >= padY) && (playerBottom <= padY + 12) && (player.vy >= 0);

      if (overlapX && overlapY) {
        // Cancel dash if active so the vertical launch is not overwritten to 0
        if (player.isDashing) {
          player.isDashing = false;
          player.dashVisualOffset = 0;
        }

        // Launch stickman extremely high (1.48x standard jump force)
        player.vy = player.jumpForce * 1.48;
        player.onGround = false;
        player.jumpCount = 1; // set double-jump reserve

        // Massive stretch on jump pad launch!
        player.squashScaleX = 0.55; // stretch thin
        player.squashScaleY = 1.55; // stretch vertically long
        player.squashVelX = 0;
        player.squashVelY = 0;
        
        // Emit visual feedback and play audio arpeggio sweep
        particles.emitJumpDust(pad.x + pad.width/2, padY);
        audio.playDoubleJump();
        
        return true;
      }
    }
    return false;
  }

  draw(ctx, timeElapsed) {
    ctx.save();

    // 0. Draw the Grid Ground Floor (Scrolling Cyber Grid line at Y=520) - Glow and Core pass
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(0, 243, 255, 0.25)';
    ctx.beginPath();
    ctx.moveTo(0, 520);
    ctx.lineTo(1024, 520);
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.strokeStyle = '#00f3ff';
    ctx.stroke();

    // Floor scrolling grid ticks to give visual feedback of high speed scrolling
    ctx.lineWidth = 1.5;
    const scrollOffset = -(this.currentSpeed * (performance.now() / 1000)) % 40;
    ctx.beginPath();
    for (let x = scrollOffset; x < 1024; x += 40) {
      ctx.moveTo(x, 520);
      ctx.lineTo(x - 10, 535); // diagonal cyber ticks
    }
    ctx.stroke();

    // 1. Draw Platforms (gradient caching and relative translations)
    const platLen = this.platforms.length;
    if (!this.stableGradient) {
      this.stableGradient = ctx.createLinearGradient(0, 0, 0, 24);
      this.stableGradient.addColorStop(0, '#0a1d37');
      this.stableGradient.addColorStop(1, '#020914');
      
      this.crumblyGradient = ctx.createLinearGradient(0, 0, 0, 24);
      this.crumblyGradient.addColorStop(0, '#2d0413');
      this.crumblyGradient.addColorStop(1, '#0c0206');
    }

    for (let i = 0; i < platLen; i++) {
      const plat = this.platforms[i];
      // Flicker crumbly platforms if they are stepped on
      if (plat.type === 'crumbly' && plat.touchTimer !== null) {
        if (Math.floor(performance.now() / 50) % 2 === 0) {
          continue; // skip drawing to flicker
        }
      }

      let drawX = plat.x;
      let drawY = plat.y;
      if (plat.type === 'crumbly' && plat.touchTimer > 0) {
        drawX += (Math.random() - 0.5) * 6;
        drawY += (Math.random() - 0.5) * 6;
      }

      ctx.save();
      ctx.translate(drawX, drawY);

      ctx.fillStyle = plat.type === 'crumbly' ? this.crumblyGradient : this.stableGradient;
      ctx.fillRect(0, 0, plat.width, plat.height);

      // Glow pass
      ctx.strokeStyle = plat.type === 'crumbly' ? 'rgba(255, 0, 85, 0.25)' : 'rgba(0, 243, 255, 0.25)';
      ctx.lineWidth = 6;
      ctx.strokeRect(0, 0, plat.width, plat.height);

      // Core pass
      ctx.strokeStyle = plat.type === 'crumbly' ? '#ff0055' : '#00f3ff';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, plat.width, plat.height);

      // Cyber lines on platforms (batched/cached style)
      ctx.beginPath();
      ctx.moveTo(10, plat.height / 2);
      ctx.lineTo(plat.width - 10, plat.height / 2);
      ctx.strokeStyle = plat.type === 'crumbly' ? 'rgba(255, 0, 85, 0.4)' : 'rgba(0, 243, 255, 0.4)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.restore();
    }

    // 2. Draw Yellow Boxes (batched core/glow passes)
    const boxCount = this.yellowBoxes.length;

    // Glow pass path
    ctx.fillStyle = 'rgba(255, 234, 0, 0.2)';
    ctx.beginPath();
    for (let i = 0; i < boxCount; i++) {
      const box = this.yellowBoxes[i];
      if (box.active) {
        ctx.roundRect(box.x - 3, box.y - 3, box.width + 6, box.height + 6, 8);
      }
    }
    ctx.fill();

    // Core pass path
    ctx.fillStyle = '#ffea00';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < boxCount; i++) {
      const box = this.yellowBoxes[i];
      if (box.active) {
        ctx.roundRect(box.x, box.y, box.width, box.height, 6);
      }
    }
    ctx.fill();
    ctx.stroke();

    // Gloss highlights pass
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    for (let i = 0; i < boxCount; i++) {
      const box = this.yellowBoxes[i];
      if (box.active) {
        ctx.fillRect(box.x + 4, box.y + 4, box.width - 8, 3.5);
      }
    }

    // 3. Draw Red Spikes
    const spikeLen = this.spikes.length;
    if (!this.spikeGradient) {
      this.spikeGradient = ctx.createLinearGradient(0, 0, 0, 20);
      this.spikeGradient.addColorStop(0, 'rgba(255, 51, 51, 0.65)');
      this.spikeGradient.addColorStop(1, 'rgba(30, 5, 5, 0.95)');
    }

    for (let i = 0; i < spikeLen; i++) {
      const spike = this.spikes[i];
      if (spike.active === false) continue;

      ctx.save();
      ctx.translate(spike.x, spike.y);

      // Glow pass
      ctx.strokeStyle = 'rgba(255, 51, 51, 0.25)';
      ctx.lineWidth = 7.0;
      ctx.beginPath();
      if (spike.type === 'down') {
        ctx.moveTo(0, 0);
        ctx.lineTo(spike.width, 0);
        ctx.lineTo(spike.width / 2, spike.height);
      } else {
        ctx.moveTo(0, spike.height);
        ctx.lineTo(spike.width, spike.height);
        ctx.lineTo(spike.width / 2, 0);
      }
      ctx.closePath();
      ctx.stroke();

      // Core pass
      ctx.fillStyle = this.spikeGradient;
      ctx.strokeStyle = '#ff3333';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      if (spike.type === 'down') {
        ctx.moveTo(0, 0);
        ctx.lineTo(spike.width, 0);
        ctx.lineTo(spike.width / 2, spike.height);
      } else {
        ctx.moveTo(0, spike.height);
        ctx.lineTo(spike.width, spike.height);
        ctx.lineTo(spike.width / 2, 0);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Dynamic blinking red warning beacon at the tip of each spike
      const beaconPulse = 0.4 + 0.6 * Math.max(0, Math.sin(performance.now() / 120 + spike.x * 0.04));
      ctx.fillStyle = `rgba(255, 40, 40, ${beaconPulse})`;
      const peakY = spike.type === 'down' ? spike.height : 0;
      ctx.beginPath();
      ctx.arc(spike.width / 2, peakY, 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // 3.8. Draw Jump Pads (glowing green launcher pads)
    const padLen = this.jumpPads.length;
    for (let i = 0; i < padLen; i++) {
      const pad = this.jumpPads[i];
      if (!pad.active) continue;
      
      let padY = pad.y;
      if (pad.parentPlat) {
        padY = pad.parentPlat.y - pad.height;
      }

      ctx.save();
      ctx.translate(pad.x, padY);

      // Glow pass
      ctx.strokeStyle = 'rgba(51, 255, 51, 0.25)';
      ctx.lineWidth = 6.0;
      ctx.beginPath();
      ctx.roundRect(0, 0, pad.width, pad.height, 3);
      ctx.stroke();

      // Core pass
      ctx.strokeStyle = '#33ff33';
      ctx.fillStyle = '#0f3a0f';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.roundRect(0, 0, pad.width, pad.height, 3);
      ctx.fill();
      ctx.stroke();

      // Draw arrows
      ctx.strokeStyle = '#33ff33';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pad.width/2 - 4, 7);
      ctx.lineTo(pad.width/2, 3);
      ctx.lineTo(pad.width/2 + 4, 7);
      ctx.stroke();

      ctx.restore();
    }

    // 4. Draw Power-ups
    const pCount = this.powerups.length;
    for (let i = 0; i < pCount; i++) {
      const p = this.powerups[i];
      if (!p.active) continue;
      
      ctx.save();
      ctx.lineWidth = 2;
      
      const bounce = Math.sin(performance.now() / 150) * 3.5;
      const py = p.y + bounce;

      if (p.type === 'hyperdash') {
        // Glow pass
        ctx.strokeStyle = 'rgba(0, 243, 255, 0.25)';
        ctx.fillStyle = 'rgba(0, 243, 255, 0.15)';
        ctx.lineWidth = 5.0;
        ctx.beginPath();
        ctx.arc(p.x + p.width/2, py + p.height/2, 11, 0, Math.PI*2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#00f3ff';
        ctx.lineWidth = 2.0;
        ctx.stroke();

        ctx.fillStyle = '#00f3ff';
        ctx.font = 'bold 9px Orbitron';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('DASH', p.x + p.width/2, py + p.height/2);
      } else if (p.type === 'magnet') {
        // Glow pass
        ctx.strokeStyle = 'rgba(211, 51, 255, 0.25)';
        ctx.fillStyle = 'rgba(211, 51, 255, 0.15)';
        ctx.lineWidth = 5.0;
        ctx.beginPath();
        ctx.arc(p.x + p.width/2, py + p.height/2, 11, 0, Math.PI*2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#d333ff';
        ctx.lineWidth = 2.0;
        ctx.stroke();

        ctx.fillStyle = '#d333ff';
        ctx.font = 'bold 9px Orbitron';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('MAG', p.x + p.width/2, py + p.height/2);
      } else if (p.type === 'pulse') {
        // Glow pass
        ctx.strokeStyle = 'rgba(51, 255, 170, 0.25)';
        ctx.fillStyle = 'rgba(51, 255, 170, 0.15)';
        ctx.lineWidth = 5.0;
        ctx.beginPath();
        ctx.arc(p.x + p.width/2, py + p.height/2, 11, 0, Math.PI*2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#33ffaa';
        ctx.lineWidth = 2.0;
        ctx.stroke();

        ctx.fillStyle = '#33ffaa';
        ctx.font = 'bold 9px Orbitron';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('SHLD', p.x + p.width/2, py + p.height/2);
      } else if (p.type === 'timewarp') {
        // Glow pass
        ctx.strokeStyle = 'rgba(255, 170, 0, 0.25)';
        ctx.fillStyle = 'rgba(255, 170, 0, 0.15)';
        ctx.lineWidth = 5.0;
        ctx.beginPath();
        ctx.arc(p.x + p.width/2, py + p.height/2, 11, 0, Math.PI*2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#ffaa00';
        ctx.lineWidth = 2.0;
        ctx.stroke();

        ctx.fillStyle = '#ffaa00';
        ctx.font = 'bold 9px Orbitron';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('TIME', p.x + p.width/2, py + p.height/2);
      } else if (p.type === 'doublepoints') {
        // Glow pass
        ctx.strokeStyle = 'rgba(255, 0, 119, 0.25)';
        ctx.fillStyle = 'rgba(255, 0, 119, 0.15)';
        ctx.lineWidth = 5.0;
        ctx.beginPath();
        ctx.arc(p.x + p.width/2, py + p.height/2, 11, 0, Math.PI*2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#ff0077';
        ctx.lineWidth = 2.0;
        ctx.stroke();

        ctx.fillStyle = '#ff0077';
        ctx.font = 'bold 9px Orbitron';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('2X', p.x + p.width/2, py + p.height/2);
      }
      ctx.restore();
    }

    // 5. Draw Enemies (Glowing Cyber Ninjas / Police Officers)
    const enemyCount = this.enemies.length;
    for (let i = 0; i < enemyCount; i++) {
      const enemy = this.enemies[i];
      if (!enemy.active) continue;
      
      const enemyType = enemy.enemyType || 'ninja';
      
      if (enemyType === 'ninja') {
        ctx.save();
        const bob = Math.sin(performance.now() / 150 + enemy.x * 0.08) * 2.5;
        const ey = enemy.y + bob;
        const cx = enemy.x + enemy.width / 2;

        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Menacing red warning glow outline if about to throw! (really strong ninja telegraph)
        if (enemy.fireTimer < 0.4 && Math.floor(performance.now() / 50) % 2 === 0) {
          ctx.strokeStyle = 'rgba(255, 51, 51, 0.45)';
          ctx.lineWidth = 9.0;
          ctx.beginPath();
          ctx.arc(cx, ey + 5.5, 11, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Draw Flowing Purple Scarf (trails to the right)
        ctx.strokeStyle = 'rgba(255, 0, 255, 0.22)';
        ctx.lineWidth = 6.0;
        ctx.beginPath();
        ctx.moveTo(cx + 2, ey + 11);
        ctx.bezierCurveTo(
          cx + 10, ey + 8 + Math.sin(performance.now() / 100) * 3,
          cx + 12, ey + 12,
          cx + 20, ey + 9 + Math.sin(performance.now() / 80) * 4
        );
        ctx.moveTo(cx + 2, ey + 12);
        ctx.bezierCurveTo(
          cx + 8, ey + 14 + Math.cos(performance.now() / 100) * 3,
          cx + 14, ey + 18,
          cx + 22, ey + 16 + Math.cos(performance.now() / 80) * 4
        );
        ctx.stroke();

        ctx.strokeStyle = '#ff00ff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cx + 2, ey + 11);
        ctx.bezierCurveTo(
          cx + 10, ey + 8 + Math.sin(performance.now() / 100) * 3,
          cx + 12, ey + 12,
          cx + 20, ey + 9 + Math.sin(performance.now() / 80) * 4
        );
        ctx.moveTo(cx + 2, ey + 12);
        ctx.bezierCurveTo(
          cx + 8, ey + 14 + Math.cos(performance.now() / 100) * 3,
          cx + 14, ey + 18,
          cx + 22, ey + 16 + Math.cos(performance.now() / 80) * 4
        );
        ctx.stroke();

        // Draw Ninja Body - Glow pass
        ctx.strokeStyle = 'rgba(211, 51, 255, 0.22)';
        ctx.lineWidth = 7.0;

        // Torso
        ctx.beginPath();
        ctx.moveTo(cx, ey + 10);
        ctx.lineTo(cx + 2, ey + 21);
        ctx.stroke();

        // Crouched Legs
        ctx.beginPath();
        ctx.moveTo(cx + 2, ey + 21);
        ctx.lineTo(cx - 5, ey + 25);
        ctx.lineTo(cx - 6, ey + 32);
        ctx.moveTo(cx + 2, ey + 21);
        ctx.lineTo(cx + 8, ey + 26);
        ctx.lineTo(cx + 9, ey + 32);
        ctx.stroke();

        // Arms
        ctx.beginPath();
        if (enemy.fireTimer < 0.4) {
          ctx.moveTo(cx, ey + 11);
          ctx.lineTo(cx + 9, ey + 4);
          ctx.lineTo(cx + 13, ey + 0);
          ctx.moveTo(cx, ey + 11);
          ctx.lineTo(cx - 8, ey + 14);
        } else {
          ctx.moveTo(cx, ey + 11);
          ctx.lineTo(cx + 6, ey + 15);
          ctx.lineTo(cx + 3, ey + 20);
          ctx.moveTo(cx, ey + 11);
          ctx.lineTo(cx - 7, ey + 15);
          ctx.lineTo(cx - 6, ey + 21);
        }
        ctx.stroke();

        // Ninja Body - Core pass
        ctx.strokeStyle = '#d333ff';
        ctx.lineWidth = 2.5;

        ctx.beginPath();
        ctx.moveTo(cx, ey + 10);
        ctx.lineTo(cx + 2, ey + 21);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(cx + 2, ey + 21);
        ctx.lineTo(cx - 5, ey + 25);
        ctx.lineTo(cx - 6, ey + 32);
        ctx.moveTo(cx + 2, ey + 21);
        ctx.lineTo(cx + 8, ey + 26);
        ctx.lineTo(cx + 9, ey + 32);
        ctx.stroke();

        ctx.beginPath();
        if (enemy.fireTimer < 0.4) {
          ctx.moveTo(cx, ey + 11);
          ctx.lineTo(cx + 9, ey + 4);
          ctx.lineTo(cx + 13, ey + 0);
          ctx.stroke();

          ctx.moveTo(cx, ey + 11);
          ctx.lineTo(cx - 8, ey + 14);
          ctx.stroke();

          // Charge spark glow
          ctx.fillStyle = 'rgba(0, 243, 255, 0.22)';
          ctx.beginPath();
          ctx.arc(cx + 13, ey + 0, 9.0 + Math.sin(performance.now() / 50) * 4, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#00f3ff';
          ctx.beginPath();
          ctx.arc(cx + 13, ey + 0, 4.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.moveTo(cx, ey + 11);
          ctx.lineTo(cx + 6, ey + 15);
          ctx.lineTo(cx + 3, ey + 20);
          
          ctx.moveTo(cx, ey + 11);
          ctx.lineTo(cx - 7, ey + 15);
          ctx.lineTo(cx - 6, ey + 21);
          ctx.stroke();
        }

        // Head
        ctx.fillStyle = '#1b082d';
        ctx.beginPath();
        ctx.arc(cx, ey + 5.5, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Visor (cyan)
        ctx.strokeStyle = '#00f3ff';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(cx - 3.5, ey + 5);
        ctx.lineTo(cx - 0.5, ey + 5);
        ctx.stroke();

        ctx.restore();
      } else {
        // Draw POLICE OFFICER - Cobalt blue stick figure with flashing shoulder lights
        ctx.save();
        const bob = Math.sin(performance.now() / 150 + enemy.x * 0.08) * 2.0;
        const ey = enemy.y + bob;
        const cx = enemy.x + enemy.width / 2;

        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Warning glow if about to fire blaster
        if (enemy.fireTimer < 0.45 && Math.floor(performance.now() / 45) % 2 === 0) {
          ctx.strokeStyle = 'rgba(255, 0, 85, 0.4)';
          ctx.lineWidth = 9.0;
          ctx.beginPath();
          ctx.arc(cx, ey + 5.5, 11, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Glow pass - Cobalt blue
        ctx.strokeStyle = 'rgba(0, 80, 255, 0.25)';
        ctx.lineWidth = 7.0;
        
        ctx.beginPath();
        ctx.moveTo(cx, ey + 8);
        ctx.lineTo(cx, ey + 22);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(cx, ey + 22);
        ctx.lineTo(cx - 5, ey + 32);
        ctx.moveTo(cx, ey + 22);
        ctx.lineTo(cx + 5, ey + 32);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(cx, ey + 11);
        ctx.lineTo(cx - 10, ey + 11); // blaster arm
        ctx.moveTo(cx, ey + 11);
        ctx.lineTo(cx + 6, ey + 16); // resting arm
        ctx.stroke();

        // Core pass - Cyan
        ctx.strokeStyle = '#00f3ff';
        ctx.lineWidth = 2.5;
        
        ctx.beginPath();
        ctx.moveTo(cx, ey + 8);
        ctx.lineTo(cx, ey + 22);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(cx, ey + 22);
        ctx.lineTo(cx - 5, ey + 32);
        ctx.moveTo(cx, ey + 22);
        ctx.lineTo(cx + 5, ey + 32);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(cx, ey + 11);
        ctx.lineTo(cx - 10, ey + 11);
        ctx.moveTo(cx, ey + 11);
        ctx.lineTo(cx + 6, ey + 16);
        ctx.stroke();

        // Blaster gun
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(cx - 8, ey + 11);
        ctx.lineTo(cx - 13, ey + 11);
        ctx.lineTo(cx - 13, ey + 14);
        ctx.stroke();

        // Head/Helmet
        ctx.fillStyle = '#0a102c';
        ctx.strokeStyle = '#00f3ff';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(cx, ey + 3.5, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Police Visor (Neon Red)
        ctx.strokeStyle = '#ff0055';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(cx - 3.5, ey + 3);
        ctx.lineTo(cx - 0.5, ey + 3);
        ctx.stroke();

        // Flashing Red/Blue shoulder sirens
        const timeSec = performance.now() / 150;
        const flashRed = Math.floor(timeSec) % 2 === 0;
        ctx.fillStyle = flashRed ? '#ff3333' : '#3355ff';
        ctx.beginPath();
        ctx.arc(cx + 4, ey + 8, 3.2, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.restore();
      }
    }

    // 6. Draw Ninja Stars or Police Lasers
    const starCount = this.ninjaStars.length;
    for (let i = 0; i < starCount; i++) {
      const star = this.ninjaStars[i];
      if (!star.active) continue;

      const projType = star.projType || 'star';

      if (projType === 'star') {
        ctx.save();
        ctx.translate(star.x + star.width/2, star.y + star.height/2);
        ctx.rotate(star.angle);

        // Glow pass
        ctx.strokeStyle = 'rgba(0, 243, 255, 0.25)';
        ctx.lineWidth = 5.0;
        ctx.beginPath();
        ctx.moveTo(0, -9);
        ctx.lineTo(2.5, -2.5);
        ctx.lineTo(9, 0);
        ctx.lineTo(2.5, 2.5);
        ctx.lineTo(0, 9);
        ctx.lineTo(-2.5, 2.5);
        ctx.lineTo(-9, 0);
        ctx.lineTo(-2.5, -2.5);
        ctx.closePath();
        ctx.stroke();

        // Core pass
        ctx.strokeStyle = '#ffffff';
        ctx.fillStyle = '#00f3ff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, -9);
        ctx.lineTo(2.5, -2.5);
        ctx.lineTo(9, 0);
        ctx.lineTo(2.5, 2.5);
        ctx.lineTo(0, 9);
        ctx.lineTo(-2.5, 2.5);
        ctx.lineTo(-9, 0);
        ctx.lineTo(-2.5, -2.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.restore();
      } else {
        // Draw straight glowing red laser bullet (for police officer)
        ctx.save();
        ctx.translate(star.x + star.width/2, star.y + star.height/2);
        
        // Glow pass
        ctx.strokeStyle = 'rgba(255, 0, 85, 0.35)';
        ctx.lineWidth = 7.0;
        ctx.beginPath();
        ctx.moveTo(-star.width/2, 0);
        ctx.lineTo(star.width/2, 0);
        ctx.stroke();

        // Core pass
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(-star.width/2, 0);
        ctx.lineTo(star.width/2, 0);
        ctx.stroke();
        
        ctx.restore();
      }
    }

    ctx.restore();
  }
}

// Expose globally
window.PlatformManager = PlatformManager;
