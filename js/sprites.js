/* ==========================================================================
   sprites.js — Procedural 3D Normal-Mapped Pixel-Art Sprite Engine
   Faithful to the Pixel Toybox craft bible:
   - Local-space Blinn-Phong lighting transform (toLocalLight)
   - Ordered 2×2 checkerboard ramp shading (pickDitheredRamp)
   - Quantized LRU offscreen light caching (cacheGetOrSet)
   - 1px dark tinted ink outlines (never pure flat #000000)
   - Zero blurry radial gradients or anti-aliased strokes
   ========================================================================== */

window.NTR = window.NTR || {};

window.NTR.Sprites = (() => {
  // Material RGB Ramps (Shadow -> Highlight)
  const RAMPS = {
    // Player tank paint ramps (selectable via Rainblow Load)
    emerald: {
      name: 'Classic Emerald',
      stops: [[18, 74, 38], [28, 128, 52], [54, 188, 72], [116, 232, 108], [198, 252, 184]],
      outline: [16, 36, 24],
    },
    crimson: {
      name: 'Crimson Guard',
      stops: [[92, 18, 30], [148, 28, 42], [204, 48, 52], [244, 92, 74], [255, 174, 146]],
      outline: [36, 16, 24],
    },
    cobalt: {
      name: 'Cobalt Titan',
      stops: [[24, 46, 104], [38, 80, 166], [62, 128, 224], [118, 178, 248], [196, 230, 255]],
      outline: [18, 16, 32],
    },
    brass: {
      name: 'Royal Brass',
      stops: [[96, 62, 26], [150, 104, 42], [206, 156, 66], [248, 212, 118], [255, 246, 198]],
      outline: [28, 18, 22],
    },
    amethyst: {
      name: 'Void Amethyst',
      stops: [[62, 22, 98], [104, 40, 156], [154, 76, 218], [202, 134, 248], [244, 214, 255]],
      outline: [26, 14, 38],
    },
    frost: {
      name: 'Glacier Ice',
      stops: [[48, 98, 148], [82, 152, 208], [132, 204, 244], [194, 236, 254], [242, 252, 255]],
      outline: [22, 42, 74],
    },
    obsidian: {
      name: 'Obsidian Gold',
      stops: [[28, 30, 42], [48, 52, 68], [76, 84, 104], [134, 144, 170], [248, 212, 118]],
      outline: [16, 14, 24],
    },
    coral: {
      name: 'Sunset Coral',
      stops: [[118, 34, 46], [178, 58, 56], [234, 102, 68], [252, 158, 96], [255, 226, 166]],
      outline: [36, 18, 24],
    },

    // Core material ramps
    steel: {
      stops: [[34, 39, 54], [60, 68, 90], [94, 106, 134], [142, 156, 186], [206, 218, 240]],
      outline: [18, 18, 30],
    },
    darkSteel: {
      stops: [[22, 24, 34], [38, 42, 56], [58, 64, 84], [92, 100, 124], [142, 152, 178]],
      outline: [14, 14, 22],
    },
    nexusCyan: {
      stops: [[16, 74, 108], [24, 134, 174], [52, 204, 236], [138, 244, 255], [234, 254, 255]],
      outline: [14, 28, 46],
    },
    nexusDanger: {
      stops: [[108, 24, 48], [174, 44, 62], [238, 92, 72], [255, 168, 108], [255, 236, 186]],
      outline: [34, 14, 24],
    },
    amberWall: {
      stops: [[92, 48, 20], [142, 78, 28], [192, 116, 38], [232, 156, 56], [255, 204, 106]],
      outline: [34, 18, 22],
    },
    gold: {
      stops: [[124, 78, 20], [182, 122, 32], [236, 176, 52], [255, 220, 102], [255, 248, 204]],
      outline: [34, 20, 18],
    },
    ceramic: {
      stops: [[112, 86, 72], [158, 126, 104], [204, 172, 146], [236, 212, 188], [252, 244, 232]],
      outline: [34, 22, 24],
    },
    bone: {
      stops: [[102, 96, 98], [148, 142, 138], [196, 190, 180], [232, 226, 214], [254, 250, 242]],
      outline: [24, 18, 28],
    },

    // Enemy material ramps
    blobPlum: {
      stops: [[34, 26, 44], [56, 44, 70], [84, 68, 102], [118, 98, 138], [164, 144, 184]],
      outline: [18, 14, 26],
    },
    haterRed: {
      stops: [[88, 18, 34], [142, 28, 46], [198, 48, 56], [240, 88, 78], [255, 168, 148]],
      outline: [34, 14, 22],
    },
    speederGold: {
      stops: [[128, 72, 18], [192, 118, 26], [244, 174, 42], [255, 220, 92], [255, 248, 194]],
      outline: [36, 20, 18],
    },
    feederBerry: {
      stops: [[86, 20, 68], [138, 34, 104], [192, 58, 144], [236, 108, 184], [255, 186, 224]],
      outline: [32, 14, 28],
    },
    sniperTeal: {
      stops: [[22, 58, 78], [36, 96, 126], [62, 148, 184], [118, 202, 232], [202, 244, 255]],
      outline: [14, 22, 34],
    },
    bugChitin: {
      stops: [[42, 58, 24], [74, 102, 38], [114, 148, 56], [166, 198, 86], [224, 242, 152]],
      outline: [20, 26, 16],
    },
    superbugGold: {
      stops: [[84, 58, 18], [142, 104, 28], [202, 158, 48], [246, 212, 92], [255, 246, 186]],
      outline: [30, 20, 14],
    },
    cloakerGhost: {
      stops: [[38, 36, 74], [64, 62, 118], [102, 104, 174], [156, 162, 228], [218, 226, 255]],
      outline: [18, 18, 38],
    },
    spawnerHive: {
      stops: [[68, 32, 64], [114, 54, 102], [166, 84, 144], [214, 134, 186], [248, 198, 228]],
      outline: [28, 16, 28],
    },
    eyeWhite: {
      stops: [[112, 100, 108], [162, 150, 156], [212, 204, 208], [242, 236, 238], [255, 252, 252]],
      outline: [34, 16, 24],
    },
    dodgerMint: {
      stops: [[20, 74, 72], [32, 124, 116], [56, 184, 168], [114, 232, 214], [202, 254, 244]],
      outline: [14, 28, 30],
    },
    flashlightSun: {
      stops: [[148, 106, 18], [212, 164, 28], [252, 218, 66], [255, 244, 148], [255, 254, 224]],
      outline: [42, 28, 14],
    },
    roundaboutOrange: {
      stops: [[116, 42, 18], [176, 72, 26], [232, 116, 40], [252, 168, 86], [255, 224, 162]],
      outline: [36, 18, 16],
    },
    ninjaIndigo: {
      stops: [[24, 24, 42], [40, 42, 68], [66, 70, 104], [102, 108, 148], [156, 164, 204]],
      outline: [14, 14, 24],
    },
    plagueToxic: {
      stops: [[26, 18, 36], [46, 30, 62], [74, 48, 96], [116, 84, 142], [178, 255, 112]],
      outline: [14, 10, 22],
    },
    hiderMoss: {
      stops: [[30, 52, 34], [52, 86, 48], [84, 128, 66], [128, 174, 96], [186, 222, 148]],
      outline: [18, 24, 18],
    },
    yoloFlame: {
      stops: [[132, 26, 24], [198, 54, 28], [248, 108, 34], [255, 182, 58], [255, 242, 164]],
      outline: [38, 14, 16],
    },
    painterYellow: {
      stops: [[142, 118, 16], [202, 178, 24], [248, 232, 48], [255, 248, 128], [255, 255, 212]],
      outline: [38, 30, 14],
    },
    megabugRoyal: {
      stops: [[62, 18, 42], [108, 30, 64], [164, 52, 86], [218, 92, 112], [255, 168, 156]],
      outline: [28, 10, 20],
    },
    healerJade: {
      stops: [[18, 84, 58], [30, 138, 92], [58, 198, 136], [126, 242, 184], [214, 255, 232]],
      outline: [14, 30, 24],
    },
    prismCrystal: {
      stops: [[56, 44, 118], [94, 82, 182], [148, 144, 236], [204, 216, 255], [250, 252, 255]],
      outline: [24, 18, 44],
    },
  };

  // 2.1 Local-Space Lighting Transform
  function toLocalLight(light, angle) {
    const wlx = light ? light.lx : -0.18;
    const wly = light ? light.ly : -0.62;
    const wlz = light ? light.lz : 0.76;
    const intensity = light ? light.intensity : 1.0;

    const c = Math.cos(-angle);
    const s = Math.sin(-angle);
    const lx = wlx * c - wly * s;
    const ly = wlx * s + wly * c;
    const lz = wlz;

    let hx = lx, hy = ly, hz = lz + 1.0;
    const hLen = Math.hypot(hx, hy, hz) || 1;
    return { lx, ly, lz, hx: hx / hLen, hy: hy / hLen, hz: hz / hLen, intensity };
  }

  // 2.2 Ordered 2×2 Checkerboard Ramp Shading
  function pickDitheredRamp(stops, val, x, y) {
    const clamped = Math.max(0, Math.min(1, val));
    const scaled = clamped * (stops.length - 1);
    let idx = Math.floor(scaled);
    const frac = scaled - idx;
    if (idx < stops.length - 1) {
      if (frac > 0.72) idx += 1;
      else if (frac > 0.28 && ((x + y) & 1) === 0) idx += 1;
    }
    return stops[idx];
  }

  // 2.3 Quantized LRU Offscreen Light Cache
  const spriteCache = new Map();
  const MAX_CACHE = 420;

  function cacheKey(id, variant, stage, ll) {
    return `${id}|${variant}|${stage}|${Math.round(ll.lx * 6)},${Math.round(ll.ly * 6)},${Math.round(Math.min(1.35, ll.intensity) * 8)}`;
  }

  function cacheGetOrSet(key, buildFn) {
    let val = spriteCache.get(key);
    if (val) return val;
    val = buildFn();
    if (spriteCache.size >= MAX_CACHE) {
      spriteCache.delete(spriteCache.keys().next().value);
    }
    spriteCache.set(key, val);
    return val;
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function setPx(data, w, x, y, r, g, b, a = 255) {
    const o = (y * w + x) << 2;
    data[o] = r;
    data[o + 1] = g;
    data[o + 2] = b;
    data[o + 3] = a;
  }

  // Apply crisp 1px dark tinted ink outline around opaque pixels
  function applyOutline(data, w, h, outlineRgb, skipExisting = true) {
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      if (data[(i << 2) + 3] > 32) mask[i] = 1;
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (mask[idx]) continue;
        const hit =
          (x > 0 && mask[idx - 1]) ||
          (x < w - 1 && mask[idx + 1]) ||
          (y > 0 && mask[idx - w]) ||
          (y < h - 1 && mask[idx + w]);
        if (hit) {
          setPx(data, w, x, y, outlineRgb[0], outlineRgb[1], outlineRgb[2], 255);
        }
      }
    }
  }

  function shadeNormal(nx, ny, nz, ao, gloss, ll, ramp) {
    const ndotl = Math.max(0, nx * ll.lx + ny * ll.ly + nz * ll.lz);
    let val = (0.20 + ndotl * 0.78) * ao * Math.min(1.28, ll.intensity);
    if (gloss > 0) {
      const ndoth = Math.max(0, nx * ll.hx + ny * ll.hy + nz * ll.hz);
      if (ndoth > 0.945 - gloss * 0.03) val = Math.max(val, 0.96);
    }
    return val;
  }

  // =========================================================================
  // 1. PLAYER TANK HULL (Normal-Mapped Beveled Armor + Animated Treads)
  // =========================================================================
  function getTankHullCanvas(paintId, treadFrame, isBehemoth, light, angle) {
    const ll = toLocalLight(light, angle);
    const key = cacheKey('tankHull', `${paintId}_${isBehemoth ? 1 : 0}`, treadFrame & 3, ll);
    return cacheGetOrSet(key, () => {
      const w = isBehemoth ? 36 : 26;
      const h = isBehemoth ? 32 : 24;
      const c = makeCanvas(w, h);
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(w, h);
      const data = img.data;

      const ramp = RAMPS[paintId] || RAMPS.emerald;
      const steel = RAMPS.darkSteel;
      const brass = RAMPS.brass;

      const pad = 2;
      const bodyTop = pad + 3;
      const bodyBot = h - pad - 4;
      const bodyLeft = pad + 2;
      const bodyRight = w - pad - 3;

      // Side treads (top & bottom of tank pointing +X)
      for (let x = pad + 1; x <= w - pad - 2; x++) {
        for (const side of [0, 1]) {
          const ty0 = side === 0 ? pad : h - pad - 4;
          const ty1 = ty0 + 3;
          for (let y = ty0; y <= ty1; y++) {
            const cleat = ((x + treadFrame) & 3) === 0;
            const ny = side === 0 ? -0.5 : 0.5;
            const nz = 0.85;
            const ao = cleat ? 0.56 : 1.02;
            const v = shadeNormal(0, ny, nz, ao, 0.2, ll, steel);
            const col = pickDitheredRamp(steel.stops, v, x, y);
            setPx(data, w, x, y, col[0], col[1], col[2], 255);
          }
        }
      }

      // Armored beveled chassis
      const bw = bodyRight - bodyLeft;
      const bh = bodyBot - bodyTop;
      const cx = (bodyLeft + bodyRight) * 0.5;
      const cy = (bodyTop + bodyBot) * 0.5;

      for (let y = bodyTop; y <= bodyBot; y++) {
        for (let x = bodyLeft; x <= bodyRight; x++) {
          let nx = ((x - cx) / (bw * 0.5)) * 0.42;
          let ny = ((y - cy) / (bh * 0.5)) * 0.42;
          let ao = 1.0;

          if (x === bodyLeft) nx = -0.84;
          else if (x === bodyRight) nx = 0.84;
          if (y === bodyTop) ny = -0.84;
          else if (y === bodyBot) ny = 0.84;

          // Panel seam + rear engine louver vents
          if (x === bodyLeft + 4 && y > bodyTop + 1 && y < bodyBot - 1) ao = 0.58;
          if (x >= bodyLeft + 1 && x <= bodyLeft + 3 && ((y - bodyTop) & 1) === 1 && y > bodyTop && y < bodyBot) {
            ao = 0.48;
          }

          // Corner rivets
          const isRivet =
            (x === bodyLeft + 2 || x === bodyRight - 2) &&
            (y === bodyTop + 2 || y === bodyBot - 2);
          if (isRivet) ao = 1.24;

          const nz = Math.sqrt(Math.max(0.08, 1 - nx * nx - ny * ny));
          const v = shadeNormal(nx, ny, nz, ao, 0.5, ll, ramp);
          const col = pickDitheredRamp(ramp.stops, v, x, y);
          setPx(data, w, x, y, col[0], col[1], col[2], 255);
        }
      }

      // Front Behemoth Spiked Ram Plow!
      if (isBehemoth) {
        for (let y = bodyTop - 1; y <= bodyBot + 1; y++) {
          const spike = ((y - bodyTop) % 4 === 1) ? 3 : ((y - bodyTop) % 4 === 2 ? 2 : 1);
          for (let dx = 1; dx <= spike; dx++) {
            const x = bodyRight + dx;
            if (x >= w - 1) continue;
            const v = shadeNormal(0.75, 0, 0.66, dx === spike ? 1.2 : 0.95, 0.8, ll, brass);
            const col = pickDitheredRamp(brass.stops, v, x, y);
            setPx(data, w, x, y, col[0], col[1], col[2], 255);
          }
        }
      } else {
        // Front brass bumper bar
        for (let y = bodyTop + 2; y <= bodyBot - 2; y++) {
          const x = bodyRight + 1;
          const v = shadeNormal(0.7, 0, 0.71, 1.05, 0.6, ll, brass);
          const col = pickDitheredRamp(brass.stops, v, x, y);
          setPx(data, w, x, y, col[0], col[1], col[2], 255);
        }
      }

      applyOutline(data, w, h, ramp.outline);
      ctx.putImageData(img, 0, 0);
      return c;
    });
  }

  // =========================================================================
  // 2. TANK TURRET & EVOLVING BARREL
  // =========================================================================
  function getTankTurretCanvas(paintId, style, chargeLvl, light, angle) {
    const ll = toLocalLight(light, angle);
    const key = cacheKey('turret', `${paintId}_${style}`, chargeLvl, ll);
    return cacheGetOrSet(key, () => {
      const w = 34;
      const h = 22;
      const c = makeCanvas(w, h);
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(w, h);
      const data = img.data;

      const ramp = RAMPS[paintId] || RAMPS.emerald;
      const steel = RAMPS.steel;
      const cyan = RAMPS.nexusCyan;
      const cx = 11;
      const cy = 11;

      const drawBarrel = (yOff, len, halfThick, useRamp) => {
        for (let x = cx + 3; x <= cx + 3 + len; x++) {
          for (let dy = -halfThick; dy <= halfThick; dy++) {
            const y = cy + yOff + dy;
            if (x < 1 || x >= w - 1 || y < 1 || y >= h - 1) continue;
            const ny = halfThick > 0 ? (dy / (halfThick + 0.4)) * 0.82 : 0;
            const nx = x === cx + 3 + len ? 0.65 : 0.1;
            const nz = Math.sqrt(Math.max(0.1, 1 - nx * nx - ny * ny));
            let ao = (x === cx + 3 + len - 1) ? 1.18 : 1.0;
            if (chargeLvl > 0 && x > cx + 6) ao += chargeLvl * 0.22;
            const v = shadeNormal(nx, ny, nz, ao, 0.75, ll, useRamp);
            const col = pickDitheredRamp(useRamp.stops, v, x, y);
            setPx(data, w, x, y, col[0], col[1], col[2], 255);
          }
        }
      };

      // Barrel evolution styles
      if (style === 'dual') {
        drawBarrel(-3, 14, 1, steel);
        drawBarrel(3, 14, 1, steel);
      } else if (style === 'minigun') {
        drawBarrel(-3, 15, 0, steel);
        drawBarrel(0, 16, 1, steel);
        drawBarrel(3, 15, 0, steel);
      } else if (style === 'heavy') {
        drawBarrel(0, 14, 3, steel);
      } else if (style === 'beam') {
        drawBarrel(-2, 14, 1, steel);
        drawBarrel(2, 14, 1, steel);
        drawBarrel(0, 15, 1, cyan);
      } else if (style === 'flame') {
        drawBarrel(0, 13, 2, RAMPS.brass);
      } else if (style === 'shotgun') {
        drawBarrel(0, 12, 2, steel);
        // Flanged wide muzzle
        for (let y = cy - 4; y <= cy + 4; y++) {
          const v = shadeNormal(0.6, (y - cy) * 0.15, 0.72, 1.12, 0.7, ll, steel);
          const col = pickDitheredRamp(steel.stops, v, cx + 15, y);
          setPx(data, w, cx + 15, y, col[0], col[1], col[2], 255);
          setPx(data, w, cx + 16, y, col[0], col[1], col[2], 255);
        }
      } else {
        drawBarrel(0, 14, 1, steel);
        // Muzzle tip ring
        for (let y = cy - 2; y <= cy + 2; y++) {
          const v = shadeNormal(0.55, (y - cy) * 0.25, 0.75, 1.15, 0.8, ll, steel);
          const col = pickDitheredRamp(steel.stops, v, cx + 17, y);
          setPx(data, w, cx + 17, y, col[0], col[1], col[2], 255);
        }
      }

      // Spherical/domed turret cupola
      const r = 6.2;
      for (let y = cy - 7; y <= cy + 7; y++) {
        for (let x = cx - 7; x <= cx + 7; x++) {
          const dx = (x - cx) / r;
          const dy = (y - cy) / r;
          const d2 = dx * dx + dy * dy;
          if (d2 > 1) continue;
          const nz = Math.sqrt(Math.max(0, 1 - d2));
          let ao = 1.0;
          // Hatch ring detail
          if (Math.abs(Math.sqrt(d2) - 0.56) < 0.12) ao = 0.68;
          if (chargeLvl > 0 && d2 < 0.22) ao += chargeLvl * 0.35;
          const v = shadeNormal(dx, dy, nz, ao, 0.85, ll, ramp);
          const useRamp = (chargeLvl >= 2 && d2 < 0.2) ? cyan : ramp;
          const col = pickDitheredRamp(useRamp.stops, v, x, y);
          setPx(data, w, x, y, col[0], col[1], col[2], 255);
        }
      }

      applyOutline(data, w, h, ramp.outline);
      ctx.putImageData(img, 0, 0);
      return c;
    });
  }

  // =========================================================================
  // 3. SPINNING CYAN NEXUS CRYSTAL ("The Blue Whirly Thingy")
  // =========================================================================
  function getNexusCanvas(form, rotStep, hpRatio, light) {
    const ll = toLocalLight(light, 0);
    const key = cacheKey('nexus', `${form}_${hpRatio < 0.3 ? 'low' : 'ok'}`, rotStep & 15, ll);
    return cacheGetOrSet(key, () => {
      const rOuter = form === 'giant' ? 21 : form === 'micro' ? 10 : 15;
      const size = rOuter * 2 + 8;
      const cx = size >> 1;
      const cy = size >> 1;
      const c = makeCanvas(size, size);
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(size, size);
      const data = img.data;

      const angle = (rotStep / 16) * Math.PI * 0.5;
      const ramp = hpRatio < 0.28 ? RAMPS.nexusDanger : RAMPS.nexusCyan;
      const ringRamp = form === 'danger' ? RAMPS.brass : RAMPS.steel;

      for (let y = 1; y < size - 1; y++) {
        for (let x = 1; x < size - 1; x++) {
          const dx = x - cx;
          const dy = y - cy;
          const dist = Math.hypot(dx, dy);
          if (dist > rOuter + 1.5) continue;

          const a = Math.atan2(dy, dx);
          // Razor-sharp outer 4-pointed crystal star
          const s1 = Math.pow(Math.abs(Math.cos((a - angle) * 2)), 1.75);
          const r1 = rOuter * (0.32 + 0.68 * s1);
          // Inner counter-rotating 4-pointed crystal star
          const s2 = Math.pow(Math.abs(Math.cos((a + angle * 1.4 + Math.PI * 0.25) * 2)), 1.65);
          const r2 = rOuter * (0.28 + 0.54 * s2);

          const inStar = dist <= r1 || dist <= r2;
          const inMobileRing = (form === 'mobile' || form === 'danger') && Math.abs(dist - rOuter * 0.78) < 1.3;

          if (!inStar && !inMobileRing) continue;

          if (inMobileRing && !inStar) {
            const nx = (dx / (dist || 1)) * 0.5;
            const ny = (dy / (dist || 1)) * 0.5;
            const v = shadeNormal(nx, ny, 0.85, 1.0, 0.8, ll, ringRamp);
            const col = pickDitheredRamp(ringRamp.stops, v, x, y);
            setPx(data, size, x, y, col[0], col[1], col[2], 255);
            continue;
          }

          // Crisp crystalline bevel facets with deep teal shadow planes & blazing cyan ridges
          const facetA = Math.round((a - angle) / (Math.PI / 4)) * (Math.PI / 4);
          const nx = Math.cos(facetA) * (dist / rOuter) * 0.92;
          const ny = Math.sin(facetA) * (dist / rOuter) * 0.92;
          const nz = Math.sqrt(Math.max(0.12, 1 - nx * nx - ny * ny));
          const isRidge = Math.abs(Math.sin((a - angle) * 2)) < 0.14 || Math.abs(Math.sin((a + angle * 1.4 + Math.PI * 0.25) * 2)) < 0.14;
          const coreBoost = dist < rOuter * 0.28 ? 0.34 : (isRidge ? 0.14 : -0.10);
          const v = shadeNormal(nx, ny, nz, 0.96, 1.0, ll, ramp) + coreBoost;
          const col = pickDitheredRamp(ramp.stops, v, x, y);
          setPx(data, size, x, y, col[0], col[1], col[2], 255);
        }
      }

      applyOutline(data, size, size, ramp.outline);
      ctx.putImageData(img, 0, 0);
      return c;
    });
  }

  // =========================================================================
  // 4. DRONES & TURRETS (Akimbo, Nexus Gun, Valkyrie, Bunker Turret)
  // =========================================================================
  function getMiniTurretCanvas(kind, light, angle) {
    const ll = toLocalLight(light, angle);
    const key = cacheKey('miniTurret', kind, 0, ll);
    return cacheGetOrSet(key, () => {
      const w = 20;
      const h = 16;
      const c = makeCanvas(w, h);
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(w, h);
      const data = img.data;

      const ramp =
        kind === 'nexus' ? RAMPS.nexusCyan :
        kind === 'bunker' ? RAMPS.brass :
        kind === 'valkyrie' ? RAMPS.cobalt :
        RAMPS.emerald;
      const steel = RAMPS.steel;
      const cx = 7;
      const cy = 8;

      // Barrel
      for (let x = cx + 2; x <= cx + 10; x++) {
        for (let dy = -1; dy <= 1; dy++) {
          const v = shadeNormal(0.1, dy * 0.6, 0.8, 1.05, 0.7, ll, steel);
          const col = pickDitheredRamp(steel.stops, v, x, cy + dy);
          setPx(data, w, x, cy + dy, col[0], col[1], col[2], 255);
        }
      }
      // Body dome
      const r = kind === 'bunker' ? 5.2 : 4.2;
      for (let y = cy - 6; y <= cy + 6; y++) {
        for (let x = cx - 6; x <= cx + 6; x++) {
          const dx = (x - cx) / r;
          const dy = (y - cy) / r;
          const d2 = dx * dx + dy * dy;
          if (d2 > 1) continue;
          const nz = Math.sqrt(Math.max(0, 1 - d2));
          const v = shadeNormal(dx, dy, nz, 1.05, 0.8, ll, ramp);
          const col = pickDitheredRamp(ramp.stops, v, x, y);
          setPx(data, w, x, y, col[0], col[1], col[2], 255);
        }
      }

      applyOutline(data, w, h, ramp.outline);
      ctx.putImageData(img, 0, 0);
      return c;
    });
  }

  // =========================================================================
  // 5. ALL 25+ ENEMIES + 4 MILESTONE BOSSES (Procedural Normal-Mapped)
  // =========================================================================
  const ENEMY_STYLES = {
    mini:        { ramp: 'blobPlum',        r: 7,  shape: 'blob',   eye: [255, 246, 204] },
    junior:      { ramp: 'spawnerHive',     r: 5,  shape: 'blob',   eye: [255, 224, 168] },
    hater:       { ramp: 'haterRed',        r: 8,  shape: 'angry',  eye: [255, 240, 160] },
    speeder:     { ramp: 'speederGold',     r: 7,  shape: 'dart',   eye: [255, 255, 232] },
    feeder:      { ramp: 'feederBerry',     r: 10, shape: 'chubby', eye: [255, 232, 184] },
    sniper:      { ramp: 'sniperTeal',      r: 8,  shape: 'visor',  eye: [120, 250, 255] },
    bug:         { ramp: 'bugChitin',       r: 8,  shape: 'beetle', eye: [255, 220, 90] },
    cloaker:     { ramp: 'cloakerGhost',    r: 8,  shape: 'ghost',  eye: [190, 235, 255] },
    spawner:     { ramp: 'spawnerHive',     r: 11, shape: 'hive',   eye: [255, 210, 120] },
    eye:         { ramp: 'eyeWhite',        r: 8,  shape: 'eyeball',eye: [224, 42, 54] },
    dodger:      { ramp: 'dodgerMint',      r: 7,  shape: 'dart',   eye: [232, 255, 250] },
    flashlight:  { ramp: 'flashlightSun',   r: 7,  shape: 'blob',   eye: [255, 255, 255] },
    roundabout:  { ramp: 'roundaboutOrange',r: 8,  shape: 'blob',   eye: [255, 245, 200] },
    bomber:      { ramp: 'haterRed',        r: 8,  shape: 'bomb',   eye: [255, 230, 96] },
    ninja:       { ramp: 'ninjaIndigo',     r: 7,  shape: 'ninja',  eye: [255, 84, 96] },
    smaller:     { ramp: 'haterRed',        r: 4,  shape: 'blob',   eye: [255, 250, 210] },
    blackplague: { ramp: 'plagueToxic',     r: 9,  shape: 'plague', eye: [168, 255, 96] },
    shieldbearer:{ ramp: 'steel',           r: 9,  shape: 'shield', eye: [255, 214, 118] },
    hider:       { ramp: 'hiderMoss',       r: 8,  shape: 'blob',   eye: [244, 255, 180] },
    healer:      { ramp: 'healerJade',      r: 8,  shape: 'healer', eye: [235, 255, 240] },
    yolo:        { ramp: 'yoloFlame',       r: 7,  shape: 'spiky',  eye: [255, 252, 210] },
    frostmite:   { ramp: 'frost',           r: 7,  shape: 'crystal',eye: [236, 252, 255] },
    derspieler:  { ramp: 'amethyst',        r: 9,  shape: 'visor',  eye: [255, 212, 92] },
    superbug:    { ramp: 'superbugGold',    r: 10, shape: 'beetle', eye: [255, 92, 64] },
    painter:     { ramp: 'painterYellow',   r: 8,  shape: 'blob',   eye: [48, 32, 64] },
    megabug:     { ramp: 'megabugRoyal',    r: 20, shape: 'megabug',eye: [255, 236, 120] },
    juggernaut:  { ramp: 'steel',           r: 21, shape: 'juggernaut', eye: [255, 94, 62] },
    matriarch:   { ramp: 'spawnerHive',     r: 21, shape: 'matriarch', eye: [255, 236, 118] },
    prism:       { ramp: 'prismCrystal',    r: 20, shape: 'prism',  eye: [120, 248, 255] },
  };

  function getEnemyCanvas(type, stage, light, hitFlash = false, frozen = false) {
    const spec = ENEMY_STYLES[type] || ENEMY_STYLES.mini;
    const ll = toLocalLight(light, 0);
    const variant = `${type}_${hitFlash ? 'F' : ''}${frozen ? 'C' : ''}`;
    const key = cacheKey('enemy', variant, stage & 3, ll);
    return cacheGetOrSet(key, () => {
      const r = spec.r;
      const pad = 4;
      const size = r * 2 + pad * 2;
      const cx = size >> 1;
      const cy = size >> 1;
      const c = makeCanvas(size, size);
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(size, size);
      const data = img.data;

      const baseRamp = frozen ? RAMPS.frost : (RAMPS[spec.ramp] || RAMPS.blobPlum);
      const shape = spec.shape;

      for (let y = 1; y < size - 1; y++) {
        for (let x = 1; x < size - 1; x++) {
          const dx = x - cx;
          const dy = y - cy;
          let rx = r;
          let ry = r;
          let nx = dx / rx;
          let ny = dy / ry;
          let inside = false;
          let ao = 1.0;
          let useRamp = baseRamp;

          if (shape === 'chubby') {
            rx = r * 1.08;
            ry = r * 0.94;
            nx = dx / rx;
            ny = dy / ry;
            inside = nx * nx + ny * ny <= 1;
          } else if (shape === 'dart') {
            // Tapered teardrop facing up (-Y)
            const taper = Math.max(0.45, 1 + (dy / r) * 0.35);
            nx = dx / (r * taper * 0.92);
            ny = dy / (r * 1.05);
            inside = nx * nx + ny * ny <= 1;
          } else if (shape === 'beetle' || shape === 'megabug') {
            // Armored oval shell with split wing-case seam & mandibles
            rx = r * 0.95;
            ry = r * 1.06;
            nx = dx / rx;
            ny = dy / ry;
            inside = nx * nx + ny * ny <= 1;
            // Front mandibles
            if (!inside && dy < -r * 0.65 && dy > -r * 1.25 && Math.abs(Math.abs(dx) - r * 0.36) < (r > 12 ? 3 : 1.6)) {
              inside = true;
              useRamp = RAMPS.bone;
              nx = dx > 0 ? 0.5 : -0.5;
              ny = -0.6;
            }
            if (inside && Math.abs(dx) < (r > 12 ? 1.1 : 0.8) && dy > -r * 0.35) ao = 0.52;
            // Multi-stage battle damage cracks on Megabug!
            if (shape === 'megabug' && stage > 0 && inside) {
              const cr1 = Math.abs(dx - dy * 0.7 - 3) < 1.1 && dy > -6;
              const cr2 = stage >= 2 && Math.abs(dx + dy * 0.8 + 4) < 1.1 && dy < 8;
              const cr3 = stage >= 3 && Math.abs(dx * 0.6 - dy + 2) < 1.2;
              if (cr1 || cr2 || cr3) {
                ao = 0.25;
                useRamp = RAMPS.yoloFlame;
              }
            }
          } else if (shape === 'crystal' || shape === 'prism') {
            // Faceted diamond / octagon
            const dMan = (Math.abs(dx) + Math.abs(dy)) / (r * 1.25);
            const dBox = Math.max(Math.abs(dx), Math.abs(dy)) / (r * 0.95);
            inside = dMan <= 1 && dBox <= 1;
            if (inside) {
              nx = Math.sign(dx) * 0.58;
              ny = Math.sign(dy) * 0.58;
              if (Math.abs(dx) < 1.2 || Math.abs(dy) < 1.2) ao = 1.25;
            }
          } else if (shape === 'spiky') {
            const a = Math.atan2(dy, dx);
            const rad = r * (0.78 + 0.28 * Math.abs(Math.cos(a * 4)));
            inside = Math.hypot(dx, dy) <= rad;
          } else if (shape === 'juggernaut') {
            // Heavy riveted octagonal siege tank boss
            const bx = Math.abs(dx) <= r * 0.96;
            const by = Math.abs(dy) <= r * 0.92;
            const cut = Math.abs(dx) + Math.abs(dy) <= r * 1.56;
            inside = bx && by && cut;
            if (inside) {
              nx = (dx / r) * 0.45;
              ny = (dy / r) * 0.45;
              if (Math.abs(dx) > r * 0.82) nx = Math.sign(dx) * 0.85;
              if (Math.abs(dy) > r * 0.78) ny = Math.sign(dy) * 0.85;
              if (Math.abs(dx) === Math.round(r * 0.55) || Math.abs(dy) === Math.round(r * 0.5)) ao = 0.6;
              if (Math.abs(dx) < 5 && Math.abs(dy) < 5) useRamp = RAMPS.haterRed;
              if (stage >= 2 && Math.abs(dx + dy * 0.6) < 1.3) useRamp = RAMPS.yoloFlame;
            }
          } else if (shape === 'matriarch') {
            const a = Math.atan2(dy, dx);
            const rad = r * (0.86 + 0.14 * Math.sin(a * 6));
            inside = Math.hypot(dx, dy) <= rad;
            if (inside && Math.hypot(dx - 7, dy - 5) < 4.5) useRamp = RAMPS.yoloFlame;
            if (inside && Math.hypot(dx + 7, dy - 4) < 4.5) useRamp = RAMPS.yoloFlame;
            if (inside && Math.hypot(dx, dy + 8) < 4.5) useRamp = RAMPS.yoloFlame;
          } else if (shape === 'bomb') {
            inside = nx * nx + ny * ny <= 1;
            // Brass fuse cap on top
            if (!inside && dy < -r * 0.7 && dy >= -r - 3 && Math.abs(dx) <= 2) {
              inside = true;
              useRamp = RAMPS.brass;
              nx = dx * 0.35;
              ny = -0.6;
            }
          } else if (shape === 'shield') {
            inside = nx * nx + ny * ny <= 1;
            // Steel riot-shield bar along front (-Y)
            if (dy >= -r - 2 && dy <= -r + 2 && Math.abs(dx) <= r + 1) {
              inside = true;
              useRamp = RAMPS.brass;
              nx = (dx / r) * 0.4;
              ny = -0.82;
              ao = 1.15;
            }
          } else {
            // Classic goofy round blob ("fat idiot"!)
            inside = nx * nx + ny * ny <= 1;
          }

          if (!inside) continue;

          // Ghostly checkerboard stipple for Cloaker
          if (shape === 'ghost' && (stage & 1) === 1 && ((x + y) & 1) === 0) continue;

          const nz = Math.sqrt(Math.max(0.08, 1 - Math.min(0.95, nx * nx + ny * ny)));
          let v = shadeNormal(nx, ny, nz, ao, shape === 'crystal' || shape === 'prism' ? 1.0 : 0.45, ll, useRamp);
          if (hitFlash) v = 1.0;

          // Ninja red headband
          if (shape === 'ninja' && dy >= -3 && dy <= -1) {
            useRamp = RAMPS.haterRed;
          }
          // Healer white/emerald cross badge
          if (shape === 'healer' && ((Math.abs(dx) <= 1 && Math.abs(dy + 1) <= 3) || (Math.abs(dy + 1) <= 1 && Math.abs(dx) <= 3))) {
            setPx(data, size, x, y, 238, 255, 242, 255);
            continue;
          }

          const col = hitFlash ? [255, 250, 236] : pickDitheredRamp(useRamp.stops, v, x, y);
          setPx(data, size, x, y, col[0], col[1], col[2], 255);
        }
      }

      // Expressive goofy pixel eyes (signature soul of the original game!)
      if (!hitFlash) {
        const ey = Math.round(cy - r * 0.2);
        const eyeCol = spec.eye;
        const pupilCol = [22, 14, 28];

        if (shape === 'eyeball') {
          // Giant single iris & pupil
          for (let dy = -3; dy <= 3; dy++) {
            for (let dx = -3; dx <= 3; dx++) {
              const d = Math.hypot(dx, dy);
              if (d <= 3.1) {
                const col = d <= 1.5 ? pupilCol : eyeCol;
                setPx(data, size, cx + dx, cy + dy - 1, col[0], col[1], col[2], 255);
              }
            }
          }
          setPx(data, size, cx - 1, cy - 2, 255, 255, 255, 255);
        } else if (shape === 'visor') {
          // Glowing sniper/cyber visor bar
          for (let dx = -Math.round(r * 0.55); dx <= Math.round(r * 0.55); dx++) {
            setPx(data, size, cx + dx, ey, eyeCol[0], eyeCol[1], eyeCol[2], 255);
            setPx(data, size, cx + dx, ey + 1, eyeCol[0], eyeCol[1], eyeCol[2], 255);
          }
        } else if (r >= 16) {
          // Boss multi-pixel glowing eyes
          for (const side of [-1, 1]) {
            const ex = cx + side * 6;
            for (let dy = -2; dy <= 1; dy++) {
              for (let dx = -2; dx <= 2; dx++) {
                setPx(data, size, ex + dx, ey + dy, eyeCol[0], eyeCol[1], eyeCol[2], 255);
              }
            }
            setPx(data, size, ex, ey, pupilCol[0], pupilCol[1], pupilCol[2], 255);
          }
        } else if (r >= 6) {
          const exOff = Math.max(2, Math.round(r * 0.38));
          for (const side of [-1, 1]) {
            const ex = cx + side * exOff;
            setPx(data, size, ex, ey, eyeCol[0], eyeCol[1], eyeCol[2], 255);
            setPx(data, size, ex + (side < 0 ? 1 : -1), ey, eyeCol[0], eyeCol[1], eyeCol[2], 255);
            setPx(data, size, ex, ey + 1, eyeCol[0], eyeCol[1], eyeCol[2], 255);
            setPx(data, size, ex + (side < 0 ? 1 : -1), ey + 1, pupilCol[0], pupilCol[1], pupilCol[2], 255);
            // Grumpy brow on hater
            if (shape === 'angry') {
              setPx(data, size, ex, ey - 1, baseRamp.outline[0], baseRamp.outline[1], baseRamp.outline[2], 255);
            }
          }
        } else {
          // Tiny enemy single-pixel eyes
          setPx(data, size, cx - 1, ey, eyeCol[0], eyeCol[1], eyeCol[2], 255);
          setPx(data, size, cx + 1, ey, eyeCol[0], eyeCol[1], eyeCol[2], 255);
        }
      }

      applyOutline(data, size, size, baseRamp.outline);
      ctx.putImageData(img, 0, 0);
      return c;
    });
  }

  // =========================================================================
  // 6. MINIONS, PROJECTILES, PICKUPS & CHEERLEADERS
  // =========================================================================
  function getMinionCanvas(kind, light) {
    const ll = toLocalLight(light, 0);
    const key = cacheKey('minion', kind, 0, ll);
    return cacheGetOrSet(key, () => {
      const r = kind === 'babySkeleton' ? 4 : kind === 'nicyTank' ? 6 : 6;
      const size = r * 2 + 6;
      const cx = size >> 1;
      const cy = size >> 1;
      const c = makeCanvas(size, size);
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(size, size);
      const data = img.data;

      const ramp =
        kind === 'skeleton' || kind === 'babySkeleton' ? RAMPS.bone :
        kind === 'nicyTank' ? RAMPS.emerald :
        RAMPS.nexusCyan;

      for (let y = 1; y < size - 1; y++) {
        for (let x = 1; x < size - 1; x++) {
          const dx = (x - cx) / r;
          const dy = (y - cy) / r;
          if (kind === 'nicyTank') {
            if (Math.abs(dx) > 0.95 || Math.abs(dy) > 0.85) continue;
          } else {
            if (dx * dx + dy * dy > 1) continue;
          }
          const nz = Math.sqrt(Math.max(0.1, 1 - Math.min(0.9, dx * dx + dy * dy)));
          const v = shadeNormal(dx, dy, nz, 1.05, 0.55, ll, ramp);
          const col = pickDitheredRamp(ramp.stops, v, x, y);
          setPx(data, size, x, y, col[0], col[1], col[2], 255);
        }
      }

      if (kind === 'skeleton' || kind === 'babySkeleton') {
        setPx(data, size, cx - 2, cy - 1, 24, 18, 28, 255);
        setPx(data, size, cx + 1, cy - 1, 24, 18, 28, 255);
        setPx(data, size, cx - 1, cy + 2, 24, 18, 28, 255);
        setPx(data, size, cx + 1, cy + 2, 24, 18, 28, 255);
      } else {
        // Cute friendly pink heart pixel emblem!
        setPx(data, size, cx - 1, cy - 1, 255, 118, 156, 255);
        setPx(data, size, cx + 1, cy - 1, 255, 118, 156, 255);
        setPx(data, size, cx, cy, 255, 118, 156, 255);
        setPx(data, size, cx, cy + 1, 255, 118, 156, 255);
      }

      applyOutline(data, size, size, ramp.outline);
      ctx.putImageData(img, 0, 0);
      return c;
    });
  }

  function getProjectileCanvas(kind, radiusPx, light) {
    const r = Math.max(2, Math.min(18, Math.round(radiusPx)));
    const ll = toLocalLight(light, 0);
    const key = cacheKey('proj', kind, r, ll);
    return cacheGetOrSet(key, () => {
      const size = r * 2 + 4;
      const cx = size >> 1;
      const cy = size >> 1;
      const c = makeCanvas(size, size);
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(size, size);
      const data = img.data;

      const ramp =
        kind === 'ceramic' || kind === 'spike' ? RAMPS.ceramic :
        kind === 'cryo' ? RAMPS.frost :
        kind === 'nexus' ? RAMPS.nexusCyan :
        kind === 'gravity' ? RAMPS.amethyst :
        kind === 'flame' ? RAMPS.yoloFlame :
        kind === 'mine' ? RAMPS.steel :
        kind === 'saw' ? RAMPS.steel :
        RAMPS.gold;

      for (let y = 1; y < size - 1; y++) {
        for (let x = 1; x < size - 1; x++) {
          const dx = x - cx;
          const dy = y - cy;
          let inside = false;
          let nx = dx / r;
          let ny = dy / r;

          if (kind === 'ceramic') {
            inside = Math.abs(dx) <= r && Math.abs(dy) <= r;
            if (Math.abs(dx) === r) nx = Math.sign(dx) * 0.85;
            if (Math.abs(dy) === r) ny = Math.sign(dy) * 0.85;
          } else if (kind === 'spike') {
            inside = Math.abs(dx) + Math.abs(dy) <= r + 0.5;
          } else if (kind === 'saw') {
            const a = Math.atan2(dy, dx);
            const rad = r * (0.72 + 0.28 * (((Math.floor((a + Math.PI) / (Math.PI / 4))) & 1) ? 1 : 0.25));
            inside = Math.hypot(dx, dy) <= rad && Math.hypot(dx, dy) >= r * 0.24;
          } else {
            inside = nx * nx + ny * ny <= 1;
          }

          if (!inside) continue;
          const nz = Math.sqrt(Math.max(0.1, 1 - Math.min(0.92, nx * nx + ny * ny)));
          const v = shadeNormal(nx, ny, nz, 1.08, 0.9, ll, ramp);
          const col = pickDitheredRamp(ramp.stops, v, x, y);
          setPx(data, size, x, y, col[0], col[1], col[2], 255);
        }
      }

      if (kind === 'mine') {
        // Blinking crimson LED core
        setPx(data, size, cx, cy, 255, 68, 68, 255);
        setPx(data, size, cx - 1, cy, 255, 130, 96, 255);
      }

      applyOutline(data, size, size, ramp.outline);
      ctx.putImageData(img, 0, 0);
      return c;
    });
  }

  function getPickupCanvas(kind, frame, light) {
    const ll = toLocalLight(light, 0);
    const key = cacheKey('pickup', kind, frame & 3, ll);
    return cacheGetOrSet(key, () => {
      const size = 14;
      const cx = 7;
      const cy = 7;
      const c = makeCanvas(size, size);
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(size, size);
      const data = img.data;

      if (kind === 'heart') {
        const ramp = RAMPS.haterRed;
        const rows = [
          '........',
          '.XX..XX.',
          'XXXXXXXX',
          'XXXXXXXX',
          '.XXXXXX.',
          '..XXXX..',
          '...XX...',
        ];
        for (let ry = 0; ry < rows.length; ry++) {
          for (let rx = 0; rx < 8; rx++) {
            if (rows[ry][rx] !== 'X') continue;
            const x = rx + 3;
            const y = ry + 3;
            const nx = (rx - 3.5) / 4;
            const ny = (ry - 3) / 4;
            const nz = Math.sqrt(Math.max(0.2, 1 - nx * nx - ny * ny));
            const v = shadeNormal(nx, ny, nz, 1.08, 0.8, ll, ramp);
            const col = pickDitheredRamp(ramp.stops, v, x, y);
            setPx(data, size, x, y, col[0], col[1], col[2], 255);
          }
        }
        applyOutline(data, size, size, ramp.outline);
      } else {
        // Spinning gold Coin!
        const ramp = RAMPS.gold;
        const widths = [4.5, 3.2, 1.8, 3.2];
        const rx = widths[frame & 3];
        const ry = 4.6;
        for (let y = 1; y < size - 1; y++) {
          for (let x = 1; x < size - 1; x++) {
            const dx = (x - cx) / rx;
            const dy = (y - cy) / ry;
            if (dx * dx + dy * dy > 1) continue;
            const nz = Math.sqrt(Math.max(0.15, 1 - dx * dx - dy * dy));
            const ao = Math.abs(dx) < 0.3 && Math.abs(dy) < 0.55 ? 1.24 : 1.0;
            const v = shadeNormal(dx, dy, nz, ao, 1.0, ll, ramp);
            const col = pickDitheredRamp(ramp.stops, v, x, y);
            setPx(data, size, x, y, col[0], col[1], col[2], 255);
          }
        }
        applyOutline(data, size, size, ramp.outline);
      }

      ctx.putImageData(img, 0, 0);
      return c;
    });
  }

  // =========================================================================
  // 7. CRISP 24×24 PIXEL-ART UPGRADE / SHOP ICONS (For Cards & Sidebar)
  // =========================================================================
  const iconCache = new Map();

  function renderUpgradeIconCanvas(iconType, accentHex) {
    const key = `${iconType}|${accentHex || ''}`;
    if (iconCache.has(key)) return iconCache.get(key);

    const c = makeCanvas(24, 24);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    const ink = '#181020';
    const px = (x, y, w, h, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    };

    // Crisp recessed pixel plate background
    px(1, 1, 22, 22, '#231d2e');
    px(2, 2, 20, 20, '#2c243a');
    px(2, 2, 20, 1, '#3a304d');
    px(2, 21, 20, 1, '#1a1524');

    const colMain = accentHex || '#f6b84c';
    const colHi = '#fff2c8';
    const colCyan = '#38d8f0';
    const colRed = '#f04c54';
    const colGreen = '#58d468';

    switch (iconType) {
      case 'rapid':
        px(4, 10, 11, 4, '#92a2be'); px(15, 11, 5, 2, '#d8e4f6');
        px(19, 9, 2, 2, colMain); px(20, 13, 2, 2, colMain); px(17, 7, 2, 2, colHi);
        break;
      case 'multi':
        for (const dy of [-5, 0, 5]) {
          px(5, 11 + dy, 9, 2, colMain);
          px(14, 11 + dy, 3, 2, colHi);
        }
        break;
      case 'giant':
        px(6, 6, 12, 12, colMain); px(8, 8, 5, 4, colHi); px(14, 14, 3, 3, '#a85a1c');
        break;
      case 'pierce':
        px(3, 11, 15, 2, colCyan); px(16, 9, 4, 6, colHi); px(10, 6, 2, 12, '#685482');
        break;
      case 'bounce':
        px(4, 18, 16, 2, '#d88c32');
        px(5, 7, 2, 2, colMain); px(7, 9, 2, 2, colMain); px(9, 11, 2, 2, colMain);
        px(11, 14, 2, 2, colHi); px(13, 11, 2, 2, colMain); px(15, 8, 2, 2, colHi);
        break;
      case 'beam':
        px(3, 9, 5, 6, '#92a2be');
        px(8, 9, 13, 6, colCyan); px(8, 11, 13, 2, '#e8feff');
        break;
      case 'ceramic':
        px(6, 6, 12, 12, '#d8b496'); px(7, 7, 10, 10, '#f4e0cc');
        px(11, 6, 2, 12, ink); px(6, 11, 12, 2, ink);
        break;
      case 'explode':
        px(8, 8, 8, 8, '#f06228'); px(10, 10, 4, 4, '#fff2b0');
        px(11, 4, 2, 4, colMain); px(11, 16, 2, 4, colMain);
        px(4, 11, 4, 2, colMain); px(16, 11, 4, 2, colMain);
        break;
      case 'mine':
        px(7, 8, 10, 8, '#6a7694'); px(9, 6, 6, 12, '#6a7694');
        px(10, 10, 4, 4, colRed); px(11, 11, 2, 2, '#ffe0cc');
        break;
      case 'nexus':
        px(10, 4, 4, 16, colCyan); px(4, 10, 16, 4, colCyan);
        px(7, 7, 10, 10, '#96f6ff'); px(10, 10, 4, 4, '#ffffff');
        break;
      case 'nexusGun':
        px(8, 11, 8, 8, colCyan); px(10, 13, 4, 4, '#e6feff');
        px(10, 5, 4, 7, '#a8b8d4'); px(11, 4, 2, 2, colHi);
        break;
      case 'heart':
        px(6, 7, 4, 4, colRed); px(14, 7, 4, 4, colRed);
        px(5, 9, 14, 4, colRed); px(7, 13, 10, 3, colRed); px(9, 16, 6, 2, colRed); px(11, 18, 2, 2, colRed);
        px(7, 8, 2, 2, '#ffccd0');
        break;
      case 'tank':
        px(5, 6, 14, 3, '#444c64'); px(5, 15, 14, 3, '#444c64');
        px(6, 8, 12, 8, colGreen); px(9, 10, 6, 4, '#a2f696');
        px(14, 11, 7, 2, '#c8d6ec');
        break;
      case 'speed':
        px(4, 7, 9, 2, colMain); px(7, 11, 12, 2, colHi); px(5, 15, 10, 2, colMain);
        px(16, 9, 4, 6, colHi);
        break;
      case 'minion':
        px(6, 7, 12, 10, colCyan); px(8, 9, 8, 6, '#96f6ff');
        px(9, 10, 2, 2, '#ff6a96'); px(13, 10, 2, 2, '#ff6a96'); px(11, 12, 2, 2, '#ff6a96');
        break;
      case 'skull':
        px(7, 5, 10, 9, '#ebe4d6'); px(8, 14, 8, 4, '#d2c8b6');
        px(9, 9, 2, 3, ink); px(13, 9, 2, 3, ink);
        px(10, 15, 1, 3, ink); px(13, 15, 1, 3, ink);
        break;
      case 'lightning':
        px(12, 4, 5, 3, colCyan); px(9, 7, 6, 3, '#d8feff');
        px(7, 10, 10, 3, colCyan); px(11, 13, 5, 3, '#d8feff'); px(8, 16, 5, 4, colCyan);
        break;
      case 'cryo':
        px(11, 4, 2, 16, '#98e2ff'); px(4, 11, 16, 2, '#98e2ff');
        px(7, 7, 2, 2, '#e8fbff'); px(15, 7, 2, 2, '#e8fbff');
        px(7, 15, 2, 2, '#e8fbff'); px(15, 15, 2, 2, '#e8fbff');
        px(10, 10, 4, 4, '#ffffff');
        break;
      case 'gravity':
        px(6, 6, 12, 12, '#7638b8'); px(8, 8, 8, 8, '#1a0c2c');
        px(5, 11, 2, 2, '#e6beff'); px(17, 11, 2, 2, '#e6beff');
        px(11, 5, 2, 2, '#e6beff'); px(11, 17, 2, 2, '#e6beff');
        break;
      case 'saw':
        px(7, 7, 10, 10, '#c0cce2'); px(10, 10, 4, 4, '#363c54');
        px(11, 4, 2, 3, '#eef6ff'); px(11, 17, 2, 3, '#eef6ff');
        px(4, 11, 3, 2, '#eef6ff'); px(17, 11, 3, 2, '#eef6ff');
        break;
      case 'flame':
        px(8, 12, 8, 7, '#e85224'); px(10, 7, 4, 9, '#ffa630');
        px(11, 4, 2, 5, '#ffe884'); px(10, 14, 4, 4, '#fff6c4');
        break;
      case 'shield':
        px(6, 5, 12, 8, colCyan); px(8, 13, 8, 4, colCyan); px(10, 17, 4, 3, colCyan);
        px(8, 7, 8, 6, '#b8faff');
        break;
      case 'coin':
        px(7, 5, 10, 14, '#e6a82e'); px(9, 6, 6, 12, '#ffdc64');
        px(11, 8, 2, 8, '#fff8cc');
        break;
      case 'chaos':
        px(5, 5, 6, 6, colRed); px(13, 5, 6, 6, colCyan);
        px(5, 13, 6, 6, colMain); px(13, 13, 6, 6, '#c868ff');
        px(9, 9, 6, 6, '#ffffff');
        break;
      case 'curse':
        px(8, 5, 8, 14, '#8c36b8'); px(6, 9, 12, 6, '#b856e8');
        px(10, 10, 4, 4, colRed);
        break;
      default:
        px(7, 7, 10, 10, colMain); px(9, 9, 6, 6, colHi);
    }

    iconCache.set(key, c);
    return c;
  }

  return {
    RAMPS,
    ENEMY_STYLES,
    toLocalLight,
    pickDitheredRamp,
    getTankHullCanvas,
    getTankTurretCanvas,
    getNexusCanvas,
    getMiniTurretCanvas,
    getEnemyCanvas,
    getMinionCanvas,
    getProjectileCanvas,
    getPickupCanvas,
    renderUpgradeIconCanvas,
  };
})();
