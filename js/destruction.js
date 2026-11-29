/* ==========================================================================
   destruction.js — Organic Voronoi Pixel Shard Slicer & Floor Decal Engine
   Faithful to Pixel Toybox Sandbox:
   - Smooth trig-jittered Voronoi slicing with 1px dark fracture outlines
   - Full pre-break velocity & spin momentum inheritance
   - Zero early deletion: settled shards bake permanently onto floorDecalCanvas
     for O(1) rendering cost even after thousands of kills!
   - Also renders crisp persistent scorch craters, tread tracks, paint trails,
     and the 1000+ HP wall-breach Voronoi stone explosions!
   ========================================================================== */

window.NTR = window.NTR || {};

window.NTR.Destruction = (() => {
  const OUTLINE = [28, 16, 26]; // 1px dark tinted fracture ink (never pure #000)

  class DestructionEngine {
    constructor(width, height) {
      this.w = width;
      this.h = height;

      // Persistent pixel decal layer (settled shards, scorch craters, Painter splatters, treads)
      this.decalCanvas = document.createElement('canvas');
      this.decalCanvas.width = width;
      this.decalCanvas.height = height;
      this.dctx = this.decalCanvas.getContext('2d');
      this.dctx.imageSmoothingEnabled = false;

      // Live tumbling Voronoi shards & crisp pixel sparks/smoke
      this.shards = [];
      this.particles = [];
      this.decalCount = 0;
    }

    clear() {
      this.dctx.clearRect(0, 0, this.w, this.h);
      this.shards.length = 0;
      this.particles.length = 0;
      this.decalCount = 0;
    }

    // Slice any pixel-art sprite canvas into organic Voronoi shards!
    shatterSprite(srcCanvas, cx, cy, baseVx = 0, baseVy = 0, burstSpeed = 95, numPieces = 5, bounceFn = null) {
      if (!srcCanvas) return;
      const sw = srcCanvas.width;
      const sh = srcCanvas.height;
      const sctx = srcCanvas.getContext('2d');
      const src = sctx.getImageData(0, 0, sw, sh).data;

      // Pick random Voronoi seeds within opaque pixel bounding area
      const seeds = [];
      for (let i = 0; i < numPieces; i++) {
        const a = (i / numPieces) * Math.PI * 2 + Math.random() * 0.7;
        const rad = Math.min(sw, sh) * (0.18 + Math.random() * 0.22);
        seeds.push({
          x: sw * 0.5 + Math.cos(a) * rad,
          y: sh * 0.5 + Math.sin(a) * rad,
          pixels: [],
          sumX: 0,
          sumY: 0,
        });
      }

      const owner = new Int8Array(sw * sh);
      owner.fill(-1);

      for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
          const idx = y * sw + x;
          if (src[(idx << 2) + 3] < 40) continue;
          // Exact Pixel Toybox organic Voronoi trig jitter
          const jx = x + Math.sin(y * 0.9 + x * 0.4) * 1.4;
          const jy = y + Math.cos(x * 0.8 - y * 0.5) * 1.4;
          let best = 0;
          let bestD = 1e9;
          for (let s = 0; s < seeds.length; s++) {
            const dx = jx - seeds[s].x;
            const dy = jy - seeds[s].y;
            const d = dx * dx + dy * dy;
            if (d < bestD) {
              bestD = d;
              best = s;
            }
          }
          owner[idx] = best;
          seeds[best].pixels.push(idx);
          seeds[best].sumX += x;
          seeds[best].sumY += y;
        }
      }

      const halfW = sw * 0.5;
      const halfH = sh * 0.5;

      for (let s = 0; s < seeds.length; s++) {
        const sd = seeds[s];
        if (sd.pixels.length < 3) continue;

        let minX = sw, maxX = 0, minY = sh, maxY = 0;
        for (let k = 0; k < sd.pixels.length; k++) {
          const p = sd.pixels[k];
          const px = p % sw;
          const py = (p / sw) | 0;
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }

        const pw = maxX - minX + 3;
        const ph = maxY - minY + 3;
        const pieceCanvas = document.createElement('canvas');
        pieceCanvas.width = pw;
        pieceCanvas.height = ph;
        const pctx = pieceCanvas.getContext('2d');
        const pimg = pctx.createImageData(pw, ph);
        const pdata = pimg.data;

        for (let k = 0; k < sd.pixels.length; k++) {
          const p = sd.pixels[k];
          const px = p % sw;
          const py = (p / sw) | 0;

          // Check if bordering another Voronoi seed -> 1px dark fracture outline!
          const border =
            (px > 0 && owner[p - 1] !== s && owner[p - 1] !== -1) ||
            (px < sw - 1 && owner[p + 1] !== s && owner[p + 1] !== -1) ||
            (py > 0 && owner[p - sw] !== s && owner[p - sw] !== -1) ||
            (py < sh - 1 && owner[p + sw] !== s && owner[p + sw] !== -1);

          const dstIdx = ((py - minY + 1) * pw + (px - minX + 1)) << 2;
          if (border) {
            pdata[dstIdx] = OUTLINE[0];
            pdata[dstIdx + 1] = OUTLINE[1];
            pdata[dstIdx + 2] = OUTLINE[2];
            pdata[dstIdx + 3] = 255;
          } else {
            const si = p << 2;
            pdata[dstIdx] = src[si];
            pdata[dstIdx + 1] = src[si + 1];
            pdata[dstIdx + 2] = src[si + 2];
            pdata[dstIdx + 3] = src[si + 3];
          }
        }
        pctx.putImageData(pimg, 0, 0);

        const comX = sd.sumX / sd.pixels.length;
        const comY = sd.sumY / sd.pixels.length;
        const ox = comX - halfW;
        const oy = comY - halfH;
        const dirA = Math.atan2(oy, ox) + (Math.random() - 0.5) * 0.6;
        const spd = burstSpeed * (0.55 + Math.random() * 0.85);

        this.shards.push({
          canvas: pieceCanvas,
          x: cx + ox,
          y: cy + oy,
          z: 3 + Math.random() * 5,
          vx: baseVx * 0.72 + Math.cos(dirA) * spd,
          vy: baseVy * 0.72 + Math.sin(dirA) * spd,
          vz: 42 + Math.random() * 68,
          angle: (Math.random() - 0.5) * 0.5,
          omega: (Math.random() - 0.5) * 14,
          age: 0,
          onBounce: bounceFn,
        });
      }
    }

    // Shatter a rectangular amber fortress wall block (for the 1000+ HP breach!)
    shatterWallBlock(x, y, w, h, impulseX, impulseY) {
      const c = document.createElement('canvas');
      c.width = Math.max(8, Math.round(w));
      c.height = Math.max(8, Math.round(h));
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(c.width, c.height);
      const data = img.data;
      const ramp = window.NTR.Sprites.RAMPS.amberWall;

      for (let py = 0; py < c.height; py++) {
        for (let px = 0; px < c.width; px++) {
          const isMortar = (py % 6 === 0) || (((px + ((py / 6) | 0) * 6) % 12) === 0);
          const v = isMortar ? 0.14 : (0.55 + ((px + py) & 1) * 0.15 - (py / c.height) * 0.25);
          const col = window.NTR.Sprites.pickDitheredRamp(ramp.stops, v, px, py);
          const o = (py * c.width + px) << 2;
          data[o] = col[0];
          data[o + 1] = col[1];
          data[o + 2] = col[2];
          data[o + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      this.shatterSprite(c, x + w * 0.5, y + h * 0.5, impulseX, impulseY, 130, 8);
    }

    // Persistent crisp pixel decals (zero early deletion!)
    stampScorch(x, y, radius) {
      const r = Math.max(3, Math.round(radius));
      const cx = Math.round(x);
      const cy = Math.round(y);
      const ctx = this.dctx;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const d = Math.hypot(dx, dy);
          if (d > r) continue;
          const t = d / r;
          if (t < 0.48) {
            ctx.fillStyle = 'rgba(18, 12, 22, 0.52)';
            ctx.fillRect(cx + dx, cy + dy, 1, 1);
          } else if (t < 0.85 && (((cx + dx + cy + dy) & 1) === 0)) {
            ctx.fillStyle = 'rgba(32, 22, 34, 0.42)';
            ctx.fillRect(cx + dx, cy + dy, 1, 1);
          } else if (t >= 0.85 && (((cx + dx) & 1) === 0 && ((cy + dy) & 1) === 0)) {
            ctx.fillStyle = 'rgba(72, 42, 34, 0.35)';
            ctx.fillRect(cx + dx, cy + dy, 1, 1);
          }
        }
      }
      this.decalCount++;
    }

    stampPaint(x, y, radius, hexColor = '#f4e838') {
      const r = Math.max(2, Math.round(radius));
      const cx = Math.round(x);
      const cy = Math.round(y);
      const ctx = this.dctx;
      ctx.fillStyle = hexColor;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const d = Math.hypot(dx, dy);
          if (d <= r * 0.78 || (d <= r && (((dx * 3 + dy * 7) & 3) === 0))) {
            ctx.fillRect(cx + dx, cy + dy, 1, 1);
          }
        }
      }
      this.decalCount++;
    }

    stampTread(x, y, angle, isBehemoth = false) {
      const ctx = this.dctx;
      const spread = isBehemoth ? 10 : 7;
      const perpX = -Math.sin(angle) * spread;
      const perpY = Math.cos(angle) * spread;
      ctx.fillStyle = 'rgba(18, 14, 28, 0.24)';
      ctx.fillRect(Math.round(x + perpX), Math.round(y + perpY), 2, 2);
      ctx.fillRect(Math.round(x - perpX), Math.round(y - perpY), 2, 2);
    }

    // Crisp 1-2px spark / smoke / ember / cyan particles
    spawnBurst(x, y, count, colors, speedMin = 30, speedMax = 120, lifeMin = 0.18, lifeMax = 0.55, size = 2) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = speedMin + Math.random() * (speedMax - speedMin);
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: lifeMin + Math.random() * (lifeMax - lifeMin),
          maxLife: lifeMax,
          color: colors[i % colors.length],
          size: Math.random() < 0.4 ? Math.max(1, size - 1) : size,
          drag: 0.91,
        });
      }
    }

    update(dt, wallBoxes) {
      // Update tumbling Voronoi shards -> bake permanently into decalCanvas on rest!
      for (let i = this.shards.length - 1; i >= 0; i--) {
        const s = this.shards[i];
        s.age += dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.angle += s.omega * dt;

        // Vertical hop gravity
        s.vz -= 290 * dt;
        s.z += s.vz * dt;
        if (s.z <= 0) {
          s.z = 0;
          if (Math.abs(s.vz) > 26) {
            s.vz = -s.vz * 0.42;
            s.vx *= 0.72;
            s.vy *= 0.72;
            s.omega *= 0.65;
            if (s.onBounce) s.onBounce(Math.abs(s.vz));
          } else {
            s.vz = 0;
            s.vx *= Math.pow(0.06, dt);
            s.vy *= Math.pow(0.06, dt);
            s.omega *= Math.pow(0.04, dt);
          }
        } else {
          s.vx *= Math.pow(0.45, dt);
          s.vy *= Math.pow(0.45, dt);
        }

        // Bounce cleanly inside arena walls
        if (s.x < 22) { s.x = 22; s.vx = Math.abs(s.vx) * 0.6; }
        else if (s.x > this.w - 22) { s.x = this.w - 22; s.vx = -Math.abs(s.vx) * 0.6; }
        if (s.y < 22) { s.y = 22; s.vy = Math.abs(s.vy) * 0.6; }
        else if (s.y > this.h - 22) { s.y = this.h - 22; s.vy = -Math.abs(s.vy) * 0.6; }

        if (wallBoxes) {
          for (let w = 0; w < wallBoxes.length; w++) {
            const b = wallBoxes[w];
            if (s.x > b.x && s.x < b.x + b.w && s.y > b.y && s.y < b.y + b.h) {
              s.vx = -s.vx * 0.55;
              s.vy = -s.vy * 0.55;
              s.x += s.vx * dt * 2;
              s.y += s.vy * dt * 2;
              break;
            }
          }
        }

        // Settled shard -> bake permanently onto floorDecalCanvas! Zero early deletion, O(1) render!
        const speedSq = s.vx * s.vx + s.vy * s.vy;
        if (s.z === 0 && speedSq < 18 && Math.abs(s.omega) < 0.8 && s.age > 0.25) {
          const dctx = this.dctx;
          dctx.save();
          dctx.imageSmoothingEnabled = false;
          dctx.globalAlpha = 0.78;
          dctx.translate(Math.round(s.x), Math.round(s.y));
          dctx.rotate(s.angle);
          dctx.drawImage(s.canvas, -(s.canvas.width >> 1), -(s.canvas.height >> 1));
          dctx.restore();
          this.decalCount++;
          this.shards.splice(i, 1);
        }
      }

      // Update crisp pixel particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const damp = Math.pow(p.drag, dt * 60);
        p.vx *= damp;
        p.vy *= damp;
      }
    }

    renderDecals(ctx) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.decalCanvas, 0, 0);
    }

    renderShardsAndParticles(ctx) {
      ctx.imageSmoothingEnabled = false;
      for (let i = 0; i < this.shards.length; i++) {
        const s = this.shards[i];
        // Tiny 1px ground shadow when airborne
        if (s.z > 0.8) {
          ctx.fillStyle = 'rgba(12, 8, 22, 0.36)';
          ctx.fillRect(Math.round(s.x - 2), Math.round(s.y + 1), 4, 2);
        }
        ctx.save();
        ctx.translate(Math.round(s.x), Math.round(s.y - s.z));
        ctx.rotate(s.angle);
        ctx.drawImage(s.canvas, -(s.canvas.width >> 1), -(s.canvas.height >> 1));
        ctx.restore();
      }

      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x - p.size * 0.5), Math.round(p.y - p.size * 0.5), p.size, p.size);
      }
    }
  }

  return { DestructionEngine };
})();
