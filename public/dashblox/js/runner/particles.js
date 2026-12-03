class Particle {
  constructor(x = 0, y = 0, vx = 0, vy = 0, size = 0, color = '', life = 0, decay = 0, type = 'circle') {
    this.active = false;
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.size = size;
    this.maxSize = size;
    this.color = color;
    this.life = life; // Starting opacity/life (1.0)
    this.decay = decay; // Subtracted from life each frame
    this.type = type; // 'circle', 'square', 'star'
    this.angle = Math.random() * Math.PI * 2;
    this.spin = (Math.random() - 0.5) * 0.2;
    
    // Pre-allocated lightning points to eliminate GC churn
    this.points = Array.from({ length: 5 }, () => ({ x: 0, y: 0 }));
    this.numPoints = 0;
  }

  init(x, y, vx, vy, size, color, life, decay, type = 'circle', customAngle = null) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.size = size;
    this.color = color;
    this.life = life;
    this.decay = decay;
    this.type = type;
    this.angle = customAngle !== null ? customAngle : Math.random() * Math.PI * 2;
    this.spin = type === 'circle' ? (Math.random() - 0.5) * 0.2 : 0;
    this.active = true;

    if (type === 'shockwave') {
      this.maxSize = size;
      this.size = 0;
      this.numPoints = 0;
    } else if (type === 'lightning') {
      this.points[0].x = 0;
      this.points[0].y = 0;
      this.numPoints = 5;
      const segments = 4;
      const length = size;
      const angle = this.angle;
      for (let i = 1; i <= segments; i++) {
        const stepDist = (i / segments) * length;
        const perpendicularOffset = (Math.random() - 0.5) * (length * 0.25);
        const px = Math.cos(angle) * stepDist - Math.sin(angle) * perpendicularOffset;
        const py = Math.sin(angle) * stepDist + Math.cos(angle) * perpendicularOffset;
        this.points[i].x = px;
        this.points[i].y = py;
      }
    } else {
      this.numPoints = 0;
    }
  }

  update(dt, speedX = 0) {
    if (!this.active) return;
    
    // Apply velocity
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    
    // Particles move back with platforms
    this.x -= speedX * dt;
    
    // Rotation
    this.angle += this.spin;
    
    // Expand shockwave radius
    if (this.type === 'shockwave') {
      this.size = (1.0 - this.life) * this.maxSize;
    }
    
    // Decay life
    this.life -= this.decay * dt;
    if (this.life <= 0) {
      this.active = false;
    }
  }

  draw(ctx) {
    if (this.life <= 0 || !this.active) return;
    
    ctx.globalAlpha = this.life;

    if (this.type === 'square') {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);
      
      // Dual-pass glow instead of shadowBlur
      ctx.strokeStyle = this.color;
      ctx.fillStyle = this.color;
      ctx.globalAlpha = this.life * 0.25;
      ctx.lineWidth = this.size * 0.85;
      const r = this.size * 0.25;
      ctx.beginPath();
      ctx.roundRect(-this.size / 2, -this.size / 2, this.size, this.size, r);
      ctx.stroke();
      
      ctx.globalAlpha = this.life;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-this.size / 2, -this.size / 2, this.size, this.size, r);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (this.type === 'slash') {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);
      
      // Dual-pass glow instead of shadowBlur
      ctx.strokeStyle = this.color;
      ctx.globalAlpha = this.life * 0.3;
      ctx.lineWidth = 12 * this.life;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, this.size, -Math.PI / 3, Math.PI / 3);
      ctx.stroke();

      ctx.globalAlpha = this.life;
      ctx.lineWidth = 5 * this.life;
      ctx.beginPath();
      ctx.arc(0, 0, this.size, -Math.PI / 3, Math.PI / 3);
      ctx.stroke();

      // Hot white core
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2 * this.life;
      ctx.beginPath();
      ctx.arc(0, 0, this.size, -Math.PI / 4, Math.PI / 4);
      ctx.stroke();
      ctx.restore();
    } else if (this.type === 'shockwave') {
      ctx.save();
      ctx.strokeStyle = this.color;
      ctx.globalAlpha = this.life * 0.25;
      ctx.lineWidth = 8 * this.life;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = this.life;
      ctx.lineWidth = 3.5 * this.life;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (this.type === 'lightning') {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.beginPath();
      ctx.moveTo(this.points[0].x, this.points[0].y);
      for (let i = 1; i < this.numPoints; i++) {
        ctx.lineTo(this.points[i].x, this.points[i].y);
      }

      // Glow pass
      ctx.strokeStyle = this.color;
      ctx.globalAlpha = this.life * 0.3;
      ctx.lineWidth = 6 * this.life;
      ctx.stroke();

      // Core pass
      ctx.globalAlpha = this.life;
      ctx.lineWidth = 2.5 * this.life;
      ctx.stroke();

      // White inner core
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1 * this.life;
      ctx.stroke();
      ctx.restore();
    } else {
      // Default circle: Skip translation/rotation and save/restore matrices for major speedup
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

class ParticleSystem {
  constructor() {
    this.maxParticles = 800;
    this.particles = Array.from({ length: this.maxParticles }, () => new Particle());
    this.poolIndex = 0;

    this.backgroundStars = [];
    this.canvasWidth = 1024;
    this.canvasHeight = 576;
    
    // Parallax City Skyline Layers
    this.cityFar = [];
    this.cityMid = [];
    this.cityNear = [];
    this.time = 0; // cumulative time for animations

    // Caches and ambient lanes
    this.beamGrad = null;
    this.sweepGrad = null;
    this.droneLanes = [
      { y: 55, speed: -50, color: '#00f3ff' },
      { y: 100, speed: 70, color: '#ff0077' },
      { y: 145, speed: -40, color: '#33ffaa' }
    ];
    
    // Initialize background parallax stars & city
    this.initBackgroundStars();
    this.initCityLayers();
    this.ragdollLimbs = [];
  }

  getParticle() {
    for (let i = 0; i < this.maxParticles; i++) {
      const idx = (this.poolIndex + i) % this.maxParticles;
      if (!this.particles[idx].active) {
        this.poolIndex = (idx + 1) % this.maxParticles;
        return this.particles[idx];
      }
    }
    // Fallback: recycle oldest (overwrite)
    const p = this.particles[this.poolIndex];
    this.poolIndex = (this.poolIndex + 1) % this.maxParticles;
    return p;
  }

  initBackgroundStars() {
    this.backgroundStars = [];
    for (let i = 0; i < 60; i++) {
      this.backgroundStars.push({
        x: Math.random() * this.canvasWidth,
        y: Math.random() * (this.canvasHeight - 150),
        size: Math.random() * 2 + 0.5,
        speedFactor: Math.random() * 0.05 + 0.01, // Stars scroll extremely slowly
        opacity: Math.random() * 0.5 + 0.2
      });
    }
  }

  initCityLayers() {
    this.cityFar = [];
    this.cityMid = [];
    this.cityNear = [];

    // Far Layer (0.03 speed factor)
    let xFar = 0;
    while (xFar < this.canvasWidth + 400) {
      const width = Math.random() * 100 + 120; // 120 - 220
      const height = Math.random() * 150 + 180; // 180 - 330
      this.cityFar.push({
        x: xFar,
        width: width,
        height: height,
        color: '#0a0b1c',
        speedFactor: 0.03
      });
      xFar += width - 5; // slight overlap
    }

    // Mid Layer (0.08 speed factor, with glowing windows)
    let xMid = 0;
    while (xMid < this.canvasWidth + 400) {
      const width = Math.random() * 80 + 90; // 90 - 170
      const height = Math.random() * 100 + 120; // 120 - 220
      
      // Pre-generate random windows
      const windows = [];
      if (Math.random() < 0.85) {
        const rows = Math.floor(height / 20);
        const cols = Math.floor(width / 16);
        for (let r = 1; r < rows - 1; r++) {
          for (let c = 1; c < cols - 1; c++) {
            if (Math.random() < 0.35) { // 35% windows lit
              windows.push({
                dx: c * 16,
                dy: r * 20,
                baseColor: Math.random() < 0.65 ? 'rgba(255, 234, 0, ' : 'rgba(0, 243, 255, ',
                pulseOffset: Math.random() * Math.PI * 2,
                pulseSpeed: Math.random() * 2.5 + 0.8,
                isFlickerWindow: Math.random() < 0.12 // 12% flicker wildly
              });
            }
          }
        }
      }
      
      this.cityMid.push({
        x: xMid,
        width: width,
        height: height,
        color: '#10142c',
        speedFactor: 0.08,
        windows: windows
      });
      xMid += width - 5;
    }

    // Near Layer (0.16 speed factor, rooftop details/spires)
    let xNear = 0;
    while (xNear < this.canvasWidth + 400) {
      const width = Math.random() * 60 + 80; // 80 - 140
      const height = Math.random() * 60 + 70; // 70 - 130
      const spire = Math.random() < 0.55 ? {
        dx: Math.floor(Math.random() * (width - 20)) + 10,
        sh: Math.random() * 25 + 10 // spire height
      } : null;
      
      this.cityNear.push({
        x: xNear,
        width: width,
        height: height,
        color: '#161a38',
        speedFactor: 0.16,
        spire: spire
      });
      xNear += width - 5;
    }
  }

  update(dt, scrollSpeed) {
    this.time += dt;

    // 1. Update background parallax stars
    const starLen = this.backgroundStars.length;
    for (let i = 0; i < starLen; i++) {
      const star = this.backgroundStars[i];
      star.x -= scrollSpeed * star.speedFactor * dt;
      if (star.x < -10) {
        star.x = this.canvasWidth + 10;
        star.y = Math.random() * (this.canvasHeight - 150);
      }
    }

    // 2. Update Far City
    const farLen = this.cityFar.length;
    for (let i = 0; i < farLen; i++) {
      this.cityFar[i].x -= scrollSpeed * this.cityFar[i].speedFactor * dt;
    }
    if (farLen > 0 && this.cityFar[0].x + this.cityFar[0].width < 0) {
      const first = this.cityFar.shift();
      const last = this.cityFar[this.cityFar.length - 1];
      first.x = last.x + last.width - 5;
      this.cityFar.push(first);
    }

    // 3. Update Mid City
    const midLen = this.cityMid.length;
    for (let i = 0; i < midLen; i++) {
      this.cityMid[i].x -= scrollSpeed * this.cityMid[i].speedFactor * dt;
    }
    if (midLen > 0 && this.cityMid[0].x + this.cityMid[0].width < 0) {
      const first = this.cityMid.shift();
      const last = this.cityMid[this.cityMid.length - 1];
      first.x = last.x + last.width - 5;
      this.cityMid.push(first);
    }

    // 4. Update Near City
    const nearLen = this.cityNear.length;
    for (let i = 0; i < nearLen; i++) {
      this.cityNear[i].x -= scrollSpeed * this.cityNear[i].speedFactor * dt;
    }
    if (nearLen > 0 && this.cityNear[0].x + this.cityNear[0].width < 0) {
      const first = this.cityNear.shift();
      const last = this.cityNear[this.cityNear.length - 1];
      first.x = last.x + last.width - 5;
      this.cityNear.push(first);
    }

    // 5. Update active game particles
    const len = this.particles.length;
    for (let i = 0; i < len; i++) {
      const p = this.particles[i];
      if (p.active) {
        p.update(dt, scrollSpeed);
      }
    }

    // 6. Update Ragdoll Limbs
    const rLen = this.ragdollLimbs.length;
    for (let i = rLen - 1; i >= 0; i--) {
      const limb = this.ragdollLimbs[i];
      
      // Gravity
      limb.vy += limb.gravity * dt;
      
      // Update position
      limb.x += limb.vx * dt;
      limb.y += limb.vy * dt;
      
      // Drag/air resistance
      limb.vx *= 0.985;
      
      // Scroll speed translation
      limb.x -= scrollSpeed * dt;
      
      // Spin rotation
      limb.angle += limb.vr * dt;
      limb.vr *= 0.99; // slight rotational dampening
      
      // Floor Bounce
      const floorY = 520;
      if (limb.y >= floorY) {
        limb.y = floorY;
        limb.vy = -Math.abs(limb.vy) * limb.bounce;
        limb.vx *= 0.7; // friction on bounce
        limb.vr *= -0.5; // reverse rotation on bounce
        
        if (Math.abs(limb.vy) < 40) {
          limb.vy = 0;
          limb.gravity = 0;
        }
      }
      
      // Decay life
      limb.life -= limb.decay * dt;
      if (limb.life <= 0) {
        this.ragdollLimbs.splice(i, 1);
      }
    }
  }

  drawBackground(ctx) {
    ctx.save();
    
    // 1. Draw stars (optimized standard loop)
    const starLen = this.backgroundStars.length;
    ctx.fillStyle = '#00f3ff';
    for (let i = 0; i < starLen; i++) {
      const star = this.backgroundStars[i];
      ctx.globalAlpha = star.opacity;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0; // Reset transparency

    // 2. Draw Far City Silhouette
    const farLen = this.cityFar.length;
    for (let i = 0; i < farLen; i++) {
      const b = this.cityFar[i];
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x, this.canvasHeight - b.height, b.width, b.height);
    }

    // 3. Draw Mid City Silhouette and windows
    const midLen = this.cityMid.length;
    for (let i = 0; i < midLen; i++) {
      const b = this.cityMid[i];
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x, this.canvasHeight - b.height, b.width, b.height);
      
      const winLen = b.windows.length;
      for (let j = 0; j < winLen; j++) {
        const w = b.windows[j];
        let opacity = 0.3;
        if (w.isFlickerWindow) {
          const noise = Math.sin(this.time * 22 + w.pulseOffset);
          opacity = noise > 0.5 ? 0.8 : noise < -0.6 ? 0.05 : 0.35;
        } else {
          opacity = 0.2 + 0.18 * Math.sin(this.time * w.pulseSpeed + w.pulseOffset);
        }
        ctx.fillStyle = (w.baseColor || 'rgba(255, 234, 0, ') + opacity + ')';
        ctx.fillRect(b.x + w.dx, this.canvasHeight - b.height + w.dy, 3, 5);
      }
    }

    // 3.5 Draw background flying cyber-drones (traffic lanes in the sky)
    ctx.save();
    const laneLen = this.droneLanes.length;
    for (let i = 0; i < laneLen; i++) {
      const lane = this.droneLanes[i];
      let dx = (this.time * lane.speed) % (this.canvasWidth + 240);
      if (lane.speed < 0) {
        dx = this.canvasWidth + 240 + dx;
      }
      dx -= 120;

      // Glow pass
      ctx.fillStyle = lane.color;
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(dx, lane.y, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Core pass
      ctx.globalAlpha = 1.0;
      ctx.beginPath();
      ctx.arc(dx, lane.y, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Fading tail
      ctx.strokeStyle = lane.color;
      ctx.lineWidth = 1.0;
      ctx.globalAlpha = 0.18;
      ctx.beginPath();
      ctx.moveTo(dx, lane.y);
      ctx.lineTo(dx - (lane.speed * 0.16), lane.y);
      ctx.stroke();
    }
    ctx.restore();

    // 3.6 Neon digital scanline sweep across the background sky (cached gradient)
    const sweepY = (this.time * 85) % (this.canvasHeight + 200) - 100;
    ctx.save();
    ctx.globalAlpha = 0.10;
    if (!this.sweepGrad) {
      this.sweepGrad = ctx.createLinearGradient(0, -50, 0, 50);
      this.sweepGrad.addColorStop(0, 'rgba(0, 243, 255, 0)');
      this.sweepGrad.addColorStop(0.5, 'rgba(0, 243, 255, 0.95)');
      this.sweepGrad.addColorStop(1, 'rgba(0, 243, 255, 0)');
    }
    ctx.translate(0, sweepY);
    ctx.fillStyle = this.sweepGrad;
    ctx.fillRect(0, -50, this.canvasWidth, 100);
    ctx.restore();

    // 4. Draw Near City Silhouette
    const nearLen = this.cityNear.length;
    for (let i = 0; i < nearLen; i++) {
      const b = this.cityNear[i];
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x, this.canvasHeight - b.height, b.width, b.height);
      
      // Draw Spire detailing
      if (b.spire) {
        const sx = b.x + b.spire.dx;
        const sy = this.canvasHeight - b.height;
        const topY = sy - b.spire.sh;

        ctx.strokeStyle = b.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx, topY);
        ctx.stroke();

        // DYNAMIC SWEEPING BEACON LIGHT CONES (gradient cached)
        ctx.save();
        ctx.translate(sx, topY);
        const sweepAngle = Math.sin(this.time * 0.6 + sx * 0.02) * 0.35; 
        ctx.rotate(sweepAngle);

        const beamHeight = 160;
        if (!this.beamGrad) {
          this.beamGrad = ctx.createLinearGradient(0, 0, 0, -beamHeight);
          this.beamGrad.addColorStop(0, 'rgba(0, 243, 255, 0.18)');
          this.beamGrad.addColorStop(0.5, 'rgba(0, 243, 255, 0.05)');
          this.beamGrad.addColorStop(1, 'rgba(0, 243, 255, 0)');
        }

        ctx.fillStyle = this.beamGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-12, -beamHeight);
        ctx.lineTo(12, -beamHeight);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // BLINKING CYBER BEACON LIGHT (no shadowBlur, dual-pass fill glow)
        const beaconPulse = 0.4 + 0.6 * Math.max(0, Math.sin(this.time * 4.5 + sx * 0.05));
        
        ctx.fillStyle = `rgba(255, 51, 51, ${0.3 * beaconPulse})`;
        ctx.beginPath();
        ctx.arc(sx, topY, 4.0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(255, 51, 51, ${beaconPulse})`;
        ctx.beginPath();
        ctx.arc(sx, topY, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  drawForeground(ctx) {
    ctx.globalAlpha = 1.0;
    const len = this.particles.length;
    for (let i = 0; i < len; i++) {
      const p = this.particles[i];
      if (p.active) {
        p.draw(ctx);
      }
    }

    // Draw Ragdoll Limbs (with dual-pass neon styling)
    const rLen = this.ragdollLimbs.length;
    for (let i = 0; i < rLen; i++) {
      const limb = this.ragdollLimbs[i];
      ctx.save();
      ctx.globalAlpha = limb.life;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      
      // Draw Head
      if (limb.type === 'head') {
        ctx.fillStyle = limb.color;
        // Pass 1: Glow circle
        ctx.globalAlpha = limb.life * 0.25;
        ctx.beginPath();
        ctx.arc(limb.x, limb.y, limb.size * 1.5, 0, Math.PI * 2);
        ctx.fill();
        
        // Pass 2: White Core circle
        ctx.globalAlpha = limb.life;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(limb.x, limb.y, limb.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Line based limbs (torso, arm, leg)
        ctx.translate(limb.x, limb.y);
        ctx.rotate(limb.angle);
        
        const halfLen = limb.length / 2;
        
        // Pass 1: Glow line (thick neon color)
        ctx.globalAlpha = limb.life * 0.35;
        ctx.strokeStyle = limb.color;
        ctx.lineWidth = 7.0;
        ctx.beginPath();
        ctx.moveTo(0, -halfLen);
        ctx.lineTo(0, halfLen);
        ctx.stroke();
        
        // Pass 2: White Core line (thin)
        ctx.globalAlpha = limb.life;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, -halfLen);
        ctx.lineTo(0, halfLen);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1.0; // Reset
  }

  clear() {
    const len = this.particles.length;
    for (let i = 0; i < len; i++) {
      this.particles[i].active = false;
    }
    this.ragdollLimbs = [];
  }

  // --- Emitters ---

  emitRunDust(x, y, playerSpeedX) {
    // Small dust sparks kicked back
    const count = Math.random() < 0.4 ? 1 : 0;
    for (let i = 0; i < count; i++) {
      const size = Math.random() * 2 + 1;
      const vx = -playerSpeedX * 0.2 - (Math.random() * 40 + 20);
      const vy = (Math.random() - 0.5) * 10 - 5;
      const decay = Math.random() * 1.5 + 1.0;
      this.getParticle().init(x, y, vx, vy, size, '#00f3ff', 0.8, decay);
    }
  }

  emitJumpDust(x, y) {
    // Explosive dust horizontal sweeps
    for (let i = 0; i < 12; i++) {
      const size = Math.random() * 3 + 1.5;
      const angle = (Math.random() * Math.PI) + Math.PI; // Upwards hemisphere
      const speed = Math.random() * 150 + 50;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed * 0.4;
      const decay = Math.random() * 2.0 + 1.5;
      this.getParticle().init(x, y, vx, vy, size, '#00f3ff', 1.0, decay);
    }
  }

  emitDashTrail(x, y, width, height, isMovingLeft) {
    // Cyan glow ghosts of the player rectangle fading out
    const size = Math.max(width, height);
    const vx = 0;
    const vy = 0;
    const decay = 3.5; // Fades out very fast (around 0.3s)
    this.getParticle().init(x + width/2, y + height/2, vx, vy, size, 'rgba(0, 243, 255, 0.4)', 0.6, decay, 'square');
  }

  emitBoxShatter(x, y) {
    // Shattering yellow rounded square particles
    const color = '#ffea00';
    for (let i = 0; i < 18; i++) {
      const size = Math.random() * 8 + 4;
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 250 + 80;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;
      const decay = Math.random() * 1.2 + 0.8;
      this.getParticle().init(x, y, vx, vy, size, color, 1.0, decay, 'square');
    }
  }

  emitSpikeHit(x, y) {
    // Energetic red warning spikes explosion
    const color = '#ff3333';
    for (let i = 0; i < 25; i++) {
      const size = Math.random() * 6 + 3;
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 350 + 100;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;
      const decay = Math.random() * 1.5 + 1.0;
      this.getParticle().init(x, y, vx, vy, size, color, 1.0, decay);
    }
  }

  emitCrumbleSparks(x, y, width) {
    const count = Math.random() < 0.3 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const px = x + Math.random() * width;
      const size = Math.random() * 2.5 + 1.2;
      const vx = (Math.random() - 0.5) * 30;
      const vy = Math.random() * 100 + 40; // fall down
      const decay = Math.random() * 2.5 + 1.5;
      this.getParticle().init(px, y, vx, vy, size, '#ff5500', 0.9, decay);
    }
  }

  emitDeflectionSlash(x, y, isShield = false) {
    const color = isShield ? '#33ffaa' : '#00f3ff';
    const angle = (Math.random() - 0.5) * Math.PI * 0.5; // Random angled slice
    
    // Outer sweeping slash
    this.getParticle().init(x, y, 0, 0, 32, color, 1.0, 1.0 / 0.16, 'slash', angle);
    // Secondary white hot slice arc
    this.getParticle().init(x, y, 0, 0, 40, '#ffffff', 1.0, 1.0 / 0.10, 'slash', angle - 0.1);
  }

  emitComboSurgeBurst(x, y, comboCount) {
    // Base shatter is always triggered
    this.emitBoxShatter(x, y);

    if (comboCount >= 12) {
      // NEON DEMIGOD
      this.getParticle().init(x, y, 0, 0, 80, '#ff0055', 1.0, 1.0 / 0.35, 'shockwave');
      this.getParticle().init(x, y, 0, 0, 100, '#ffffff', 1.0, 1.0 / 0.22, 'shockwave');
      
      // Spawn 6 electric shock arcs
      for (let i = 0; i < 6; i++) {
        this.getParticle().init(x, y, 0, 0, 70 + Math.random() * 40, '#ff0055', 1.0, 1.0 / 0.14, 'lightning');
      }
    } 
    else if (comboCount >= 8) {
      // CHAOS SURGE
      this.getParticle().init(x, y, 0, 0, 70, '#33ffaa', 1.0, 1.0 / 0.30, 'shockwave');
      for (let i = 0; i < 20; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 320 + 120;
        this.getParticle().init(
          x, y, Math.cos(angle) * speed, Math.sin(angle) * speed,
          Math.random() * 3 + 2, '#33ffaa', 1.0, Math.random() * 1.5 + 1.0
        );
      }
    } 
    else if (comboCount >= 4) {
      // HYPER RUN
      this.getParticle().init(x, y, 0, 0, 55, '#00f3ff', 1.0, 1.0 / 0.25, 'shockwave');
      for (let i = 0; i < 10; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 200 + 80;
        this.getParticle().init(
          x, y, Math.cos(angle) * speed, Math.sin(angle) * speed,
          Math.random() * 2.5 + 1.5, '#00f3ff', 1.0, Math.random() * 2.0 + 1.0
        );
      }
    }
  }

  emitSkyLightning(hitX, hitY) {
    // Giant vertical lightning crash!
    // Spawn 2 electric bolts slightly offset
    for (let i = 0; i < 2; i++) {
      const offsetX = (Math.random() - 0.5) * 12;
      this.getParticle().init(
        hitX + offsetX,
        0, // top of screen
        0, 0,
        hitY, // size is the height of the strike
        '#00f3ff', // neon cyan/electric blue
        1.0,
        3.5, // fast decay (approx 280ms)
        'lightning',
        Math.PI / 2
      );
    }
    // Spawn a white hot vertical bolt in the center
    this.getParticle().init(
      hitX,
      0,
      0, 0,
      hitY,
      '#ffffff',
      1.0,
      5.0, // extremely fast fade
      'lightning',
      Math.PI / 2
    );

    // Spawn a ground impact shockwave & sparks at the target point
    this.getParticle().init(hitX, hitY, 0, 0, 45, '#00f3ff', 1.0, 4.0, 'shockwave');
    for (let i = 0; i < 8; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 200 + 100;
      this.getParticle().init(
        hitX, hitY,
        Math.cos(angle) * speed, Math.sin(angle) * speed,
        Math.random() * 4 + 2, '#00f3ff', 1.0, Math.random() * 2.0 + 1.5
      );
    }
  }

  emitPlayerRagdoll(x, y, vy) {
    this.ragdollLimbs = [];
    
    const color = '#ff3333'; // Neon red death color
    const gravity = 1800; // Match player gravity
    const bounce = 0.55; // Bounciness factor
    const decay = 0.35; // Fades out over 2.8 seconds
    
    // 1. Head (circle)
    this.ragdollLimbs.push({
      type: 'head',
      x: x,
      y: y - 19,
      vx: (Math.random() - 0.5) * 200 - 80,
      vy: vy * 0.4 - 200 - Math.random() * 150,
      angle: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 15,
      size: 5.5,
      color: color,
      gravity: gravity,
      bounce: bounce,
      life: 1.0,
      decay: decay
    });

    // Helper to add line-based limbs
    const addLimb = (type, dx, dy, vx, vy, length) => {
      this.ragdollLimbs.push({
        type: type,
        x: x + dx,
        y: y + dy,
        vx: vx,
        vy: vy,
        angle: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 20,
        length: length,
        color: color,
        gravity: gravity,
        bounce: bounce,
        life: 1.0,
        decay: decay
      });
    };

    // 2. Torso
    addLimb('torso', 0, -6.5, (Math.random() - 0.5) * 150 - 50, vy * 0.4 - 150 - Math.random() * 100, 13);
    // 3. Left Arm
    addLimb('arm', -4, -10, (Math.random() - 0.5) * 250 - 150, vy * 0.4 - 250 - Math.random() * 100, 10);
    // 4. Right Arm
    addLimb('arm', 4, -10, (Math.random() - 0.5) * 250 + 50, vy * 0.4 - 250 - Math.random() * 100, 10);
    // 5. Left Leg
    addLimb('leg', -4, 8, (Math.random() - 0.5) * 200 - 120, vy * 0.4 - 100 - Math.random() * 100, 14);
    // 6. Right Leg
    addLimb('leg', 4, 8, (Math.random() - 0.5) * 200 + 20, vy * 0.4 - 100 - Math.random() * 100, 14);
  }
}

// Instantiate globally
window.particles = new ParticleSystem();
