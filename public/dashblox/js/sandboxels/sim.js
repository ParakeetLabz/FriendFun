import {
  ELEMENTS, EL_BY_ID, EL_BY_KEY,
  STATE_EMPTY, STATE_POWDER, STATE_LIQUID, STATE_SOLID, STATE_GAS, STATE_ENERGY,
} from './elements.js';

export class SandboxSim {
  constructor(width = 160, height = 100) {
    this.width = width;
    this.height = height;
    this.size = width * height;
    this.grid = new Uint8Array(this.size);
    this.temp = new Float32Array(this.size);
    this.life = new Uint16Array(this.size);
    this.varColor = new Int8Array(this.size);
    this.cloneId = new Uint8Array(this.size);
    this.charge = new Uint8Array(this.size);
    this.updated = new Uint8Array(this.size);
    this.tickCount = 0;
    this.activeCount = 0;
    this.discovered = new Set(['sand', 'water', 'fire', 'stone', 'wood']);
    this.onDiscover = null;
    this.onExplode = null;
    this.clear();
  }

  idx(x, y) {
    return y * this.width + x;
  }

  inBounds(x, y) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  clear() {
    this.grid.fill(0);
    this.temp.fill(20);
    this.life.fill(0);
    this.varColor.fill(0);
    this.cloneId.fill(0);
    this.charge.fill(0);
    this.activeCount = 0;
  }

  discover(key) {
    if (!key || key === 'empty') return;
    if (!this.discovered.has(key)) {
      this.discovered.add(key);
      this.onDiscover?.(key);
    }
  }

  setCell(x, y, elId, opts = {}) {
    if (!this.inBounds(x, y)) return false;
    const i = this.idx(x, y);
    const el = EL_BY_ID[elId] || ELEMENTS[0];
    this.grid[i] = el.id;
    this.temp[i] = opts.temp !== undefined ? opts.temp : el.temp;
    this.life[i] = opts.life !== undefined ? opts.life : (el.life || 0);
    this.varColor[i] = Math.floor(Math.random() * 25) - 12;
    this.cloneId[i] = opts.cloneId || 0;
    this.charge[i] = opts.charge || 0;
    this.updated[i] = 1;
    if (el.id !== 0) this.discover(el.key);
    return true;
  }

  swap(i1, i2) {
    const g = this.grid[i1]; this.grid[i1] = this.grid[i2]; this.grid[i2] = g;
    const t = this.temp[i1]; this.temp[i1] = this.temp[i2]; this.temp[i2] = t;
    const l = this.life[i1]; this.life[i1] = this.life[i2]; this.life[i2] = l;
    const v = this.varColor[i1]; this.varColor[i1] = this.varColor[i2]; this.varColor[i2] = v;
    const c = this.cloneId[i1]; this.cloneId[i1] = this.cloneId[i2]; this.cloneId[i2] = c;
    const ch = this.charge[i1]; this.charge[i1] = this.charge[i2]; this.charge[i2] = ch;
    this.updated[i1] = 1;
    this.updated[i2] = 1;
  }

  explode(cx, cy, radius = 5) {
    const r2 = radius * radius;
    const FIRE = EL_BY_KEY.fire.id;
    const SMOKE = EL_BY_KEY.smoke.id;
    const WALL = EL_BY_KEY.wall.id;
    const TNT = EL_BY_KEY.tnt.id;
    const GP = EL_BY_KEY.gunpowder.id;

    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (!this.inBounds(nx, ny)) continue;
        const ni = this.idx(nx, ny);
        const targetId = this.grid[ni];
        if (targetId === WALL) continue;

        // Chain-react nearby explosives
        if ((targetId === TNT || targetId === GP) && d2 > 1 && Math.random() < 0.55) {
          this.setCell(nx, ny, FIRE, { temp: 1200, life: 18 });
          continue;
        }
        if (d2 <= r2 * 0.45) {
          this.setCell(nx, ny, FIRE, { temp: 1100, life: 14 + Math.floor(Math.random() * 14) });
        } else if (Math.random() < 0.72) {
          this.setCell(nx, ny, Math.random() < 0.55 ? FIRE : SMOKE, { temp: 450, life: 25 + Math.floor(Math.random() * 25) });
        }
      }
    }
    this.onExplode?.(radius);
  }

  paintBrush(cx, cy, radius, toolOrElKey, isTool = false) {
    const r = Math.max(0, Math.floor(radius));
    const r2 = r * r + 0.5;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r2) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (!this.inBounds(x, y)) continue;
        const i = this.idx(x, y);

        if (isTool) {
          if (toolOrElKey === 'erase') {
            this.setCell(x, y, 0);
          } else if (toolOrElKey === 'heat') {
            this.temp[i] = Math.min(3500, this.temp[i] + 95);
          } else if (toolOrElKey === 'cool') {
            this.temp[i] = Math.max(-250, this.temp[i] - 95);
          } else if (toolOrElKey === 'smash') {
            if (dx === 0 && dy === 0) this.explode(x, y, Math.max(4, r + 3));
          }
          continue;
        }

        const el = EL_BY_KEY[toolOrElKey];
        if (!el) continue;
        // Powders & gases scatter slightly when brushed for organic feel
        if ((el.state === STATE_POWDER || el.state === STATE_GAS) && r > 1 && Math.random() < 0.38) {
          continue;
        }
        if (this.grid[i] === 0 || el.state === STATE_SOLID || el.key === 'spark' || el.key === 'fire' || el.key === 'plasma') {
          this.setCell(x, y, el.id);
        }
      }
    }
  }

  step() {
    this.tickCount++;
    this.updated.fill(0);
    let count = 0;

    const W = this.width;
    const H = this.height;
    const leftToRight = (this.tickCount & 1) === 0;

    const SAND = EL_BY_KEY.sand.id;
    const WATER = EL_BY_KEY.water.id;
    const STONE = EL_BY_KEY.stone.id;
    const WOOD = EL_BY_KEY.wood.id;
    const FIRE = EL_BY_KEY.fire.id;
    const SMOKE = EL_BY_KEY.smoke.id;
    const STEAM = EL_BY_KEY.steam.id;
    const LAVA = EL_BY_KEY.lava.id;
    const OIL = EL_BY_KEY.oil.id;
    const ACID = EL_BY_KEY.acid.id;
    const PLANT = EL_BY_KEY.plant.id;
    const SEED = EL_BY_KEY.seed.id;
    const DIRT = EL_BY_KEY.dirt.id;
    const MUD = EL_BY_KEY.mud.id;
    const ICE = EL_BY_KEY.ice.id;
    const SNOW = EL_BY_KEY.snow.id;
    const GLASS = EL_BY_KEY.glass.id;
    const SALT = EL_BY_KEY.salt.id;
    const SALTWATER = EL_BY_KEY.saltwater.id;
    const ASH = EL_BY_KEY.ash.id;
    const HYDROGEN = EL_BY_KEY.hydrogen.id;
    const LN2 = EL_BY_KEY.ln2.id;
    const SPARK = EL_BY_KEY.spark.id;
    const PLASMA = EL_BY_KEY.plasma.id;
    const CLONER = EL_BY_KEY.cloner.id;
    const WALL = EL_BY_KEY.wall.id;
    const ANT = EL_BY_KEY.ant.id;

    // Bottom-to-top for falling elements, alternating horizontal sweep
    for (let y = H - 1; y >= 0; y--) {
      for (let xi = 0; xi < W; xi++) {
        const x = leftToRight ? xi : (W - 1 - xi);
        const i = y * W + x;
        const id = this.grid[i];
        if (id === 0) continue;
        count++;
        if (this.updated[i]) continue;

        const el = EL_BY_ID[id];
        let t = this.temp[i];

        // 1. Ambient temperature drift + neighbor heat exchange (sampled)
        if (id !== LAVA && id !== FIRE && id !== PLASMA && id !== LN2) {
          t += (20 - t) * 0.002;
        }
        if ((this.tickCount + x + y) % 3 === 0) {
          const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          for (let d = 0; d < 4; d++) {
            const nx = x + dirs[d][0];
            const ny = y + dirs[d][1];
            if (!this.inBounds(nx, ny)) continue;
            const ni = ny * W + nx;
            if (this.grid[ni] !== 0) {
              const diff = (this.temp[ni] - t) * 0.08;
              t += diff;
              this.temp[ni] -= diff;
            }
          }
        }
        this.temp[i] = t;

        // 2. Temperature state transitions
        if (id === SAND && t >= 1650) {
          this.setCell(x, y, GLASS, { temp: t });
          continue;
        }
        if (id === STONE && t >= 1100) {
          this.setCell(x, y, LAVA, { temp: t });
          continue;
        }
        if (id === LAVA && t < 550) {
          this.setCell(x, y, STONE, { temp: t });
          continue;
        }
        if (id === WATER) {
          if (t >= 100) {
            this.setCell(x, y, STEAM, { temp: 115 });
            continue;
          }
          if (t <= 0) {
            this.setCell(x, y, ICE, { temp: t });
            continue;
          }
        }
        if (id === SALTWATER) {
          if (t >= 104) {
            this.setCell(x, y, STEAM, { temp: 115 });
            continue;
          }
          if (t <= -12) {
            this.setCell(x, y, ICE, { temp: t });
            continue;
          }
        }
        if ((id === ICE || id === SNOW) && t > 1) {
          this.setCell(x, y, WATER, { temp: t });
          continue;
        }
        if (id === STEAM && t < 95 && Math.random() < 0.04) {
          this.setCell(x, y, WATER, { temp: 40 });
          continue;
        }
        if (id === MUD && t > 105 && Math.random() < 0.08) {
          this.setCell(x, y, DIRT, { temp: t });
          continue;
        }
        if (id === LN2 && t > -170 && Math.random() < 0.08) {
          this.setCell(x, y, 0);
          continue;
        }

        // Flammability auto-ignition from high temp
        if (el.flammable && t >= 260 && Math.random() < el.flammable) {
          if (el.explosive) {
            this.explode(x, y, el.explosive);
          } else {
            this.setCell(x, y, FIRE, { temp: 650, life: 24 });
          }
          continue;
        }

        // 3. Life-limited elements (Fire, Smoke, Steam, Hydrogen, Plasma, Spark)
        if (el.life) {
          if (this.life[i] <= 1) {
            if (id === FIRE && Math.random() < 0.25) {
              this.setCell(x, y, SMOKE, { temp: 60, life: 55 });
            } else {
              this.setCell(x, y, 0);
            }
            continue;
          }
          this.life[i]--;
        }

        // 4. Special element behaviors & reactions
        if (this.charge[i] > 0) this.charge[i]--;

        if (id === CLONER) {
          if (this.cloneId[i] === 0) {
            for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
              const nx = x + dx, ny = y + dy;
              if (!this.inBounds(nx, ny)) continue;
              const nid = this.grid[ny * W + nx];
              if (nid !== 0 && nid !== CLONER && nid !== WALL) {
                this.cloneId[i] = nid;
                break;
              }
            }
          } else if (Math.random() < 0.14) {
            const dirs = [[0, 1], [-1, 0], [1, 0], [0, -1]];
            const [dx, dy] = dirs[Math.floor(Math.random() * 4)];
            const nx = x + dx, ny = y + dy;
            if (this.inBounds(nx, ny) && this.grid[ny * W + nx] === 0) {
              this.setCell(nx, ny, this.cloneId[i]);
            }
          }
          continue;
        }

        if (id === SPARK) {
          // Spread charge to conductive neighbors
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (!this.inBounds(nx, ny)) continue;
            const ni = ny * W + nx;
            const nid = this.grid[ni];
            const nel = EL_BY_ID[nid];
            if (nid === 0) continue;
            if (nel.explosive) {
              this.explode(nx, ny, nel.explosive);
              break;
            }
            if (nel.flammable && Math.random() < 0.5) {
              this.setCell(nx, ny, FIRE, { temp: 650, life: 24 });
            } else if (nel.conductive && this.charge[ni] === 0 && Math.random() < 0.75) {
              this.charge[ni] = 4;
              // Spawn spark on adjacent empty cell sometimes
              if (Math.random() < 0.25) {
                const sx = nx + dx, sy = ny + dy;
                if (this.inBounds(sx, sy) && this.grid[sy * W + sx] === 0) {
                  this.setCell(sx, sy, SPARK, { life: 6 });
                }
              }
            }
          }
          // Random jitter movement
          const jx = x + Math.floor(Math.random() * 3) - 1;
          const jy = y + Math.floor(Math.random() * 3) - 1;
          if (this.inBounds(jx, jy) && this.grid[jy * W + jx] === 0) {
            this.swap(i, jy * W + jx);
          }
          continue;
        }

        if (el.conductive && this.charge[i] > 0) {
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (!this.inBounds(nx, ny)) continue;
            const ni = ny * W + nx;
            const nid = this.grid[ni];
            const nel = EL_BY_ID[nid];
            if (nel.explosive) {
              this.explode(nx, ny, nel.explosive);
            } else if (nel.conductive && this.charge[ni] === 0 && Math.random() < 0.85) {
              this.charge[ni] = 4;
            }
          }
        }

        if (id === FIRE || id === PLASMA) {
          for (const [dx, dy] of [[0, -1], [1, 0], [-1, 0], [0, 1]]) {
            const nx = x + dx, ny = y + dy;
            if (!this.inBounds(nx, ny)) continue;
            const ni = ny * W + nx;
            const nid = this.grid[ni];
            if (nid === 0) continue;
            const nel = EL_BY_ID[nid];
            this.temp[ni] = Math.min(3000, this.temp[ni] + (id === PLASMA ? 220 : 65));
            if (nid === WATER || nid === SALTWATER) {
              this.setCell(x, y, STEAM, { temp: 110 });
              break;
            }
            if (nel.explosive) {
              this.explode(nx, ny, nel.explosive);
              break;
            }
            if (nel.flammable && Math.random() < nel.flammable * 0.45) {
              if (nid === WOOD && Math.random() < 0.2) {
                this.setCell(nx, ny, ASH, { temp: 120 });
              } else {
                this.setCell(nx, ny, FIRE, { temp: 650, life: 28 });
              }
            }
          }
        }

        if (id === ACID) {
          const [dx, dy] = [[0, 1], [-1, 0], [1, 0], [0, -1]][Math.floor(Math.random() * 4)];
          const nx = x + dx, ny = y + dy;
          if (this.inBounds(nx, ny)) {
            const ni = ny * W + nx;
            const nid = this.grid[ni];
            if (nid !== 0 && nid !== ACID && nid !== GLASS && nid !== WALL && nid !== CLONER && Math.random() < 0.22) {
              this.setCell(nx, ny, Math.random() < 0.45 ? SMOKE : 0, { temp: 45, life: 30 });
              if (Math.random() < 0.4) {
                this.setCell(x, y, 0);
                continue;
              }
            }
          }
        }

        if (id === LAVA) {
          for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (!this.inBounds(nx, ny)) continue;
            const ni = ny * W + nx;
            const nid = this.grid[ni];
            if (nid === WATER || nid === SALTWATER || nid === ICE || nid === SNOW) {
              this.setCell(x, y, STONE, { temp: 220 });
              this.setCell(nx, ny, STEAM, { temp: 120 });
              break;
            }
            if (nid === LN2) {
              this.setCell(x, y, STONE, { temp: 20 });
              this.setCell(nx, ny, 0);
              break;
            }
          }
        }

        if (id === WATER) {
          for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (!this.inBounds(nx, ny)) continue;
            const ni = ny * W + nx;
            const nid = this.grid[ni];
            if (nid === SALT) {
              this.setCell(x, y, SALTWATER, { temp: t });
              this.setCell(nx, ny, 0);
              break;
            }
            if (nid === DIRT && Math.random() < 0.35) {
              this.setCell(nx, ny, MUD, { temp: t });
              if (Math.random() < 0.5) { this.setCell(x, y, 0); break; }
            }
            if (nid === FIRE) {
              this.setCell(nx, ny, STEAM, { temp: 105 });
            }
          }
        }

        if (id === SEED) {
          for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (!this.inBounds(nx, ny)) continue;
            const nid = this.grid[ny * W + nx];
            if (nid === WATER || nid === MUD) {
              this.setCell(x, y, PLANT, { temp: t });
              break;
            }
          }
        }

        if (id === PLANT && Math.random() < 0.03) {
          let watered = false;
          for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (!this.inBounds(nx, ny)) continue;
            const ni = ny * W + nx;
            if (this.grid[ni] === WATER || this.grid[ni] === MUD) {
              watered = true;
              if (this.grid[ni] === WATER && Math.random() < 0.35) this.setCell(nx, ny, 0);
              break;
            }
          }
          if (watered && y > 0) {
            const gx = x + (Math.random() < 0.3 ? (Math.random() < 0.5 ? -1 : 1) : 0);
            if (this.inBounds(gx, y - 1) && this.grid[(y - 1) * W + gx] === 0) {
              this.setCell(gx, y - 1, PLANT);
            }
          }
        }

        if (id === ANT) {
          // Ant eats adjacent plant/seed, or wanders left/right/climbs
          let ate = false;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1], [0, 1]]) {
            const nx = x + dx, ny = y + dy;
            if (!this.inBounds(nx, ny)) continue;
            const ni = ny * W + nx;
            if ((this.grid[ni] === PLANT || this.grid[ni] === SEED) && Math.random() < 0.15) {
              this.setCell(nx, ny, 0);
              ate = true;
              break;
            }
          }
          if (!ate && Math.random() < 0.45) {
            const dir = Math.random() < 0.5 ? -1 : 1;
            const nx = x + dir;
            if (this.inBounds(nx, y)) {
              if (this.grid[y * W + nx] === 0) {
                this.swap(i, y * W + nx);
                continue;
              } else if (y > 0 && this.grid[(y - 1) * W + nx] === 0) {
                this.swap(i, (y - 1) * W + nx);
                continue;
              }
            }
          }
        }

        // 5. Movement physics by state
        if (el.state === STATE_POWDER) {
          if (y + 1 < H) {
            const below = (y + 1) * W + x;
            const bEl = EL_BY_ID[this.grid[below]];
            if (this.grid[below] === 0 || (bEl.state === STATE_LIQUID && el.density > bEl.density * 0.7)) {
              this.swap(i, below);
              continue;
            }
            const dir = Math.random() < 0.5 ? -1 : 1;
            for (const d of [dir, -dir]) {
              const nx = x + d;
              if (this.inBounds(nx, y + 1)) {
                const diag = (y + 1) * W + nx;
                const dEl = EL_BY_ID[this.grid[diag]];
                if (this.grid[diag] === 0 || (dEl.state === STATE_LIQUID && el.density > dEl.density * 0.7)) {
                  this.swap(i, diag);
                  break;
                }
              }
            }
          }
        } else if (el.state === STATE_LIQUID) {
          if (y + 1 < H) {
            const below = (y + 1) * W + x;
            const bEl = EL_BY_ID[this.grid[below]];
            if (this.grid[below] === 0 || (bEl.state === STATE_LIQUID && el.density > bEl.density)) {
              this.swap(i, below);
              continue;
            }
          }
          const dir = Math.random() < 0.5 ? -1 : 1;
          let moved = false;
          for (const d of [dir, -dir]) {
            const nx = x + d;
            if (y + 1 < H && this.inBounds(nx, y + 1)) {
              const diag = (y + 1) * W + nx;
              const dEl = EL_BY_ID[this.grid[diag]];
              if (this.grid[diag] === 0 || (dEl.state === STATE_LIQUID && el.density > dEl.density)) {
                this.swap(i, diag);
                moved = true;
                break;
              }
            }
          }
          if (!moved) {
            const spread = id === LAVA ? 1 : 3;
            const d = Math.random() < 0.5 ? -1 : 1;
            for (let s = 1; s <= spread; s++) {
              const nx = x + d * s;
              if (!this.inBounds(nx, y)) break;
              const side = y * W + nx;
              if (this.grid[side] === 0) {
                this.swap(i, side);
                break;
              } else {
                break;
              }
            }
          }
        } else if (el.state === STATE_GAS) {
          if (y > 0) {
            const dx = Math.floor(Math.random() * 3) - 1;
            const nx = x + dx;
            const ny = y - 1;
            if (this.inBounds(nx, ny) && (this.grid[ny * W + nx] === 0 || EL_BY_ID[this.grid[ny * W + nx]].state === STATE_GAS && Math.random() < 0.25)) {
              this.swap(i, ny * W + nx);
              continue;
            }
          }
          const sideX = x + (Math.random() < 0.5 ? -1 : 1);
          if (this.inBounds(sideX, y) && this.grid[y * W + sideX] === 0) {
            this.swap(i, y * W + sideX);
          }
        }
      }
    }

    this.activeCount = count;
  }

  renderToImageData(imgData, thermalView = false) {
    const data = imgData.data;
    const len = this.size;
    for (let i = 0; i < len; i++) {
      const id = this.grid[i];
      const off = i * 4;
      if (id === 0) {
        if (thermalView && this.temp[i] > 35) {
          const glow = Math.min(90, Math.floor((this.temp[i] - 35) * 0.15));
          data[off] = 10 + glow;
          data[off + 1] = 8;
          data[off + 2] = 20;
        } else {
          data[off] = 5;
          data[off + 1] = 8;
          data[off + 2] = 20;
        }
        data[off + 3] = 255;
        continue;
      }

      if (thermalView) {
        const t = this.temp[i];
        let r = 0, g = 0, b = 0;
        if (t <= 0) {
          const k = Math.max(0, Math.min(1, (t + 200) / 200));
          r = 20;
          g = Math.floor(80 + 140 * k);
          b = 255;
        } else if (t < 300) {
          const k = t / 300;
          r = Math.floor(255 * k);
          g = Math.floor(220 - 60 * k);
          b = Math.floor(255 * (1 - k));
        } else {
          const k = Math.min(1, (t - 300) / 1400);
          r = 255;
          g = Math.floor(140 * (1 - k * 0.5) + 115 * k);
          b = Math.floor(220 * Math.max(0, k - 0.5) * 2);
        }
        data[off] = r;
        data[off + 1] = g;
        data[off + 2] = b;
        data[off + 3] = 255;
        continue;
      }

      const el = EL_BY_ID[id];
      const v = this.varColor[i];
      let r = el.color[0] + v;
      let g = el.color[1] + v;
      let b = el.color[2] + v;

      if (this.charge[i] > 0) {
        r = 255; g = 245; b = 120;
      } else if (id === 5 || id === 28) {
        // Fire / Plasma flicker
        const flick = Math.floor(Math.random() * 40) - 20;
        r += flick; g += flick;
      }

      data[off] = Math.max(0, Math.min(255, r));
      data[off + 1] = Math.max(0, Math.min(255, g));
      data[off + 2] = Math.max(0, Math.min(255, b));
      data[off + 3] = 255;
    }
  }

  loadPreset(name) {
    this.clear();
    const W = this.width;
    const H = this.height;

    if (name === 'volcano') {
      // Stone volcano cone with lava chamber & water moat
      for (let y = H - 45; y < H; y++) {
        const half = Math.floor((y - (H - 46)) * 0.9);
        for (let x = W / 2 - half; x <= W / 2 + half; x++) {
          if (Math.abs(x - W / 2) <= 4 && y < H - 8) {
            this.setCell(x, y, EL_BY_KEY.lava.id, { temp: 1350 });
          } else {
            this.setCell(x, y, EL_BY_KEY.stone.id);
          }
        }
      }
      for (let y = H - 10; y < H; y++) {
        for (let x = 2; x < 34; x++) this.setCell(x, y, EL_BY_KEY.water.id);
        for (let x = W - 34; x < W - 2; x++) this.setCell(x, y, EL_BY_KEY.water.id);
      }
    } else if (name === 'forest') {
      for (let x = 0; x < W; x++) {
        for (let y = H - 12; y < H; y++) this.setCell(x, y, EL_BY_KEY.dirt.id);
      }
      for (let t = 0; t < 6; t++) {
        const tx = 18 + t * 24;
        for (let y = H - 28; y < H - 12; y++) this.setCell(tx, y, EL_BY_KEY.wood.id);
        for (let dy = -6; dy <= 0; dy++) {
          for (let dx = -6; dx <= 6; dx++) {
            if (dx * dx + dy * dy <= 36) this.setCell(tx + dx, H - 28 + dy, EL_BY_KEY.plant.id);
          }
        }
      }
      for (let x = 15; x < W - 15; x += 4) {
        this.setCell(x, 8 + (x % 5), EL_BY_KEY.water.id);
      }
    } else if (name === 'acidlab') {
      // Glass beakers with acid, oil, water, and sand
      for (let bx of [32, 80, 128]) {
        for (let y = H - 40; y < H - 5; y++) {
          this.setCell(bx - 14, y, EL_BY_KEY.glass.id);
          this.setCell(bx + 14, y, EL_BY_KEY.glass.id);
        }
        for (let x = bx - 14; x <= bx + 14; x++) this.setCell(x, H - 5, EL_BY_KEY.glass.id);
      }
      for (let y = H - 28; y < H - 6; y++) {
        for (let x = 19; x <= 45; x++) this.setCell(x, y, EL_BY_KEY.acid.id);
        for (let x = 67; x <= 93; x++) this.setCell(x, y, y < H - 18 ? EL_BY_KEY.oil.id : EL_BY_KEY.water.id);
        for (let x = 115; x <= 141; x++) this.setCell(x, y, EL_BY_KEY.lava.id);
      }
    } else if (name === 'circuit') {
      for (let x = 20; x < W - 20; x++) this.setCell(x, H - 25, EL_BY_KEY.wire.id);
      for (let y = H - 45; y < H - 25; y++) {
        this.setCell(W - 21, y, EL_BY_KEY.wire.id);
      }
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          this.setCell(W - 21 + dx, H - 48 + dy, EL_BY_KEY.tnt.id);
        }
      }
      this.setCell(20, H - 26, EL_BY_KEY.spark.id);
    }
  }
}
