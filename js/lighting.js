/* ==========================================================================
   lighting.js — Multi-Source 4×4 Bayer-Dithered Dynamic Lighting Pipeline
   Pure pixel-art discipline: zero blurry radial gradients. Dual-channel
   additive light buffers (warmBuf + coolBuf + lightBuf) stepped through a
   crisp 4×4 Bayer ordered dither matrix + pre-baked static dusk/lamp buffers
   + directional 1px scanline pixel ground shadows.
   ========================================================================== */

window.NTR = window.NTR || {};

window.NTR.Lighting = (() => {
  const BAYER_4X4 = new Uint8Array([
     0,  8,  2, 10,
    12,  4, 14,  6,
     3, 11,  1,  9,
    15,  7, 13,  5,
  ]);

  // Lighting operates at crisp 2×2 pixel blocks across the 480×360 logical arena
  // (240×180 grid -> crisp 2px pixel-art Bayer dither stepping at 60 FPS!)
  const STEP = 2;

  class LightingEngine {
    constructor(width, height) {
      this.w = width;
      this.h = height;
      this.gw = Math.ceil(width / STEP);
      this.gh = Math.ceil(height / STEP);
      this.len = this.gw * this.gh;

      this.lightBuf = new Float32Array(this.len);
      this.warmBuf = new Float32Array(this.len);
      this.coolBuf = new Float32Array(this.len);

      // Static base buffers (wall braziers + subtle dusk courtyard glow)
      this.baseLightDusk = new Float32Array(this.len);
      this.baseWarmDusk = new Float32Array(this.len);
      this.baseLightBright = new Float32Array(this.len);
      this.baseWarmBright = new Float32Array(this.len);

      this.canvas = document.createElement('canvas');
      this.canvas.width = this.gw;
      this.canvas.height = this.gh;
      this.ctx = this.canvas.getContext('2d', { willReadFrequently: false });
      this.img = this.ctx.createImageData(this.gw, this.gh);
      this.data32 = new Uint32Array(this.img.data.buffer);

      this.duskMode = true; // Default: Moody Lit Fortress (toggleable via [L])
      this.torches = [];
      this.lights = [];
      this.bakeStaticBase();
    }

    setTorches(torchList) {
      this.torches = torchList;
      this.bakeStaticBase();
    }

    bakeStaticBase() {
      const { gw, gh, baseLightDusk, baseWarmDusk, baseLightBright, baseWarmBright } = this;
      baseLightDusk.fill(0.08);
      baseWarmDusk.fill(0);
      baseLightBright.fill(0.84);
      baseWarmBright.fill(0);

      // Gentle courtyard moonlight / overhead lantern falloff in dusk mode
      const cx = gw * 0.5;
      const cy = gh * 0.48;
      const maxD = Math.hypot(cx, cy);
      for (let y = 0; y < gh; y++) {
        const row = y * gw;
        for (let x = 0; x < gw; x++) {
          const d = Math.hypot(x - cx, y - cy) / maxD;
          const centerLift = Math.max(0, 1 - d * 1.02) * 0.30;
          baseLightDusk[row + x] = 0.16 + centerLift;
          baseLightBright[row + x] = 0.82 + centerLift * 0.65;
        }
      }

      // Bake warm fortress wall braziers
      for (const t of this.torches) {
        this._stampInto(baseLightDusk, baseWarmDusk, t.x / STEP, t.y / STEP, (t.r || 68) / STEP, 0.58, 0.42);
        this._stampInto(baseLightBright, baseWarmBright, t.x / STEP, t.y / STEP, (t.r || 56) / STEP, 0.16, 0.16);
      }
    }

    _stampInto(lBuf, cBuf, cx, cy, r, lStrength, cStrength) {
      const { gw, gh } = this;
      const x0 = Math.max(0, Math.floor(cx - r));
      const x1 = Math.min(gw - 1, Math.ceil(cx + r));
      const y0 = Math.max(0, Math.floor(cy - r));
      const y1 = Math.min(gh - 1, Math.ceil(cy + r));
      const r2 = r * r;
      const invR = 1 / r;

      for (let y = y0; y <= y1; y++) {
        const dy = y - cy;
        const dy2 = dy * dy;
        const row = y * gw;
        for (let x = x0; x <= x1; x++) {
          const dx = x - cx;
          const d2 = dx * dx + dy2;
          if (d2 >= r2) continue;
          const t = 1 - Math.sqrt(d2) * invR;
          const fall = t * t * (3 - 2 * t);
          const idx = row + x;
          lBuf[idx] += fall * lStrength;
          cBuf[idx] += fall * cStrength;
        }
      }
    }

    beginFrame(time) {
      this.lights.length = 0;
      if (this.duskMode) {
        this.lightBuf.set(this.baseLightDusk);
        this.warmBuf.set(this.baseWarmDusk);
      } else {
        this.lightBuf.set(this.baseLightBright);
        this.warmBuf.set(this.baseWarmBright);
      }
      this.coolBuf.fill(0);

      // Subtle torch flicker
      const flick = Math.sin(time * 13.7) * 0.08 + Math.cos(time * 23.1) * 0.05;
      for (let i = 0; i < this.torches.length; i++) {
        const t = this.torches[i];
        const f = 0.22 + flick * ((i & 1) ? 1 : -1);
        this.addLight(t.x, t.y, 44, f, 'warm');
      }
    }

    addLight(x, y, radius, intensity, channel = 'warm') {
      if (intensity <= 0.01 || radius <= 2) return;
      this.lights.push({ x, y, r: radius, intensity, channel });

      const cx = x / STEP;
      const cy = y / STEP;
      const r = radius / STEP;
      const x0 = Math.max(0, Math.floor(cx - r));
      const x1 = Math.min(this.gw - 1, Math.ceil(cx + r));
      const y0 = Math.max(0, Math.floor(cy - r));
      const y1 = Math.min(this.gh - 1, Math.ceil(cy + r));
      const r2 = r * r;
      const invR = 1 / r;
      const gw = this.gw;
      const lBuf = this.lightBuf;
      const cBuf = channel === 'cool' ? this.coolBuf : this.warmBuf;
      const tintMul = channel === 'cool' ? 0.78 : 0.72;

      for (let py = y0; py <= y1; py++) {
        const dy = py - cy;
        const dy2 = dy * dy;
        const row = py * gw;
        for (let px = x0; px <= x1; px++) {
          const dx = px - cx;
          const d2 = dx * dx + dy2;
          if (d2 >= r2) continue;
          const t = 1 - Math.sqrt(d2) * invR;
          const fall = t * t;
          const idx = row + px;
          lBuf[idx] += fall * intensity;
          cBuf[idx] += fall * intensity * tintMul;
        }
      }
    }

    // Compute local world light vector for normal-mapped sprites at (x, y)
    sampleSpriteLight(x, y) {
      // Base overhead directional dusk light (slightly from top-left)
      let lx = -0.18;
      let ly = -0.62;
      let lz = 0.76;
      let weightSum = this.duskMode ? 0.55 : 1.05;
      lx *= weightSum;
      ly *= weightSum;
      lz *= weightSum;

      let strongest = this.duskMode ? 0.55 : 0.95;
      const list = this.lights;
      for (let i = 0; i < list.length; i++) {
        const lt = list[i];
        const dx = lt.x - x;
        const dy = lt.y - y;
        const d2 = dx * dx + dy * dy;
        const maxR = lt.r * 1.45;
        if (d2 > maxR * maxR) continue;
        const dist = Math.sqrt(d2) || 1;
        const fall = Math.max(0, 1 - dist / maxR);
        const w = fall * fall * lt.intensity * 1.4;
        if (w < 0.04) continue;
        const inv = 1 / Math.hypot(dx, dy, 48);
        lx += dx * inv * w;
        ly += dy * inv * w;
        lz += 48 * inv * w;
        weightSum += w;
        strongest += w * 0.55;
      }

      const len = Math.hypot(lx, ly, lz) || 1;
      return {
        lx: lx / len,
        ly: ly / len,
        lz: lz / len,
        intensity: Math.min(1.35, Math.max(0.45, strongest)),
      };
    }

    // Render crisp 4×4 Bayer-dithered darkness + warm/cool additive light bloom
    renderOverlay(ctx, bossDarken = 0) {
      const { gw, gh, lightBuf, warmBuf, coolBuf } = this;
      const data = this.img.data;
      const maxDarkAlpha = this.duskMode ? Math.min(182, 134 + bossDarken * 36) : Math.min(115, 22 + bossDarken * 68);

      for (let y = 0; y < gh; y++) {
        const row = y * gw;
        const bRow = (y & 3) << 2;
        for (let x = 0; x < gw; x++) {
          const idx = row + x;
          const bayer = (BAYER_4X4[bRow | (x & 3)] + 0.5) / 16;

          const l = lightBuf[idx];
          const warm = warmBuf[idx];
          const cool = coolBuf[idx];

          const o = idx << 2;

          // First check crisp stepped additive glow (cool cyan or warm amber)
          const glowStrength = Math.max(warm, cool);
          if (glowStrength > 0.34 && l > 0.55) {
            const gLevel = Math.min(1, (glowStrength - 0.28) * 0.95);
            const steps = Math.floor(gLevel * 3 + bayer);
            if (steps >= 1) {
              const a = steps === 1 ? 26 : steps === 2 ? 52 : 76;
              if (cool >= warm) {
                // Cyan Nexus / Laser / Cryo glow
                data[o] = 56;
                data[o + 1] = 220;
                data[o + 2] = 255;
                data[o + 3] = a;
              } else {
                // Warm Amber / Fire / Blast glow
                data[o] = 255;
                data[o + 1] = 178;
                data[o + 2] = 74;
                data[o + 3] = a;
              }
              continue;
            }
          }

          // Otherwise crisp 4-level Bayer-dithered darkness overlay (#090612)
          const darkness = Math.max(0, Math.min(1, 1 - l));
          const level = Math.floor(darkness * 4 + bayer);
          if (level <= 0) {
            data[o + 3] = 0;
          } else {
            const stepped = Math.min(4, level) * 0.25;
            data[o] = 9;
            data[o + 1] = 6;
            data[o + 2] = 18;
            data[o + 3] = Math.round(stepped * maxDarkAlpha);
          }
        }
      }

      this.ctx.putImageData(this.img, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.canvas, 0, 0, this.w, this.h);
    }

    // Crisp 1px scanline directional pixel ground shadow
    drawPixelShadow(ctx, x, y, rx, ry, light) {
      const offX = Math.round(-(light ? light.lx : -0.2) * 4);
      const offY = Math.round(ry * 0.55 + 2);
      const cx = Math.round(x + offX);
      const cy = Math.round(y + offY);
      const irx = Math.max(2, Math.round(rx));
      const iry = Math.max(1, Math.round(ry * 0.48));
      ctx.fillStyle = 'rgba(12, 8, 22, 0.44)';
      for (let dy = -iry; dy <= iry; dy++) {
        const span = Math.round(irx * Math.sqrt(Math.max(0, 1 - (dy * dy) / ((iry + 0.5) * (iry + 0.5)))));
        if (span > 0) {
          ctx.fillRect(cx - span, cy + dy, span * 2, 1);
        }
      }
    }
  }

  return { LightingEngine, BAYER_4X4 };
})();
