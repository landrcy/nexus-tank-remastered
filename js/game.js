/* ==========================================================================
   game.js — Nexus Tank Remastered Core Simulation, Renderer & UI Controller
   Combines the wild "Upgrade Spaghetti" wave-defense soul of Nexus Tank with
   Pixel Toybox Sandbox's procedural normal-mapped pixel art, 4×4 Bayer
   dynamic lighting, Voronoi destruction, spatial hash broadphase & CC0 Foley.
   ========================================================================== */

window.NTR = window.NTR || {};

(() => {
  const { ARENA_W, ARENA_H, WALL_T, ARENAS, UPGRADES, HEAVY_UPGRADES, ENEMIES, TANK_PAINTS, OH_GOD_LINES, buildPerimeterWalls } = window.NTR.Data;
  const Sprites = window.NTR.Sprites;
  const SFX = window.NTR.SFX;
  const { LightingEngine } = window.NTR.Lighting;
  const { DestructionEngine } = window.NTR.Destruction;
  const SpatialGrid = window.NTR.SpatialGrid;

  const SAVE_KEY = 'ntr_save_v1';

  // Persistent meta-progression
  const save = {
    coins: 0,
    heavy: [],             // owned heavy upgrade IDs
    disabledHeavy: [],     // toggled off (e.g. cautious_warrior / bold_champion)
    paint: 'emerald',
    arenaId: 'classic',
    bestWave: 0,
    totalKills: 0,
    runs: 0,
    seenEnemies: [],
    seenUpgrades: [],
  };

  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      Object.assign(save, parsed);
      if (!Array.isArray(save.heavy)) save.heavy = [];
      if (!Array.isArray(save.disabledHeavy)) save.disabledHeavy = [];
      if (!Array.isArray(save.seenEnemies)) save.seenEnemies = [];
      if (!Array.isArray(save.seenUpgrades)) save.seenUpgrades = [];
    } catch (_) {}
  }

  function writeSave() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch (_) {}
  }

  function hasHeavy(id) {
    return save.heavy.includes(id) && !save.disabledHeavy.includes(id);
  }

  function ownsHeavy(id) {
    return save.heavy.includes(id);
  }

  function markEnemySeen(type) {
    if (!save.seenEnemies.includes(type)) {
      save.seenEnemies.push(type);
      writeSave();
    }
  }

  function markUpgradeSeen(id) {
    if (!save.seenUpgrades.includes(id)) {
      save.seenUpgrades.push(id);
      writeSave();
    }
  }

  // =========================================================================
  // CORE ENGINE STATE
  // =========================================================================
  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;

  const lighting = new LightingEngine(ARENA_W, ARENA_H);
  const destruction = new DestructionEngine(ARENA_W, ARENA_H);
  const enemyGrid = new SpatialGrid(ARENA_W, ARENA_H, 32, 4096);

  // Offscreen static arena backdrop (masonry floor + beveled amber fortress walls)
  const backdropCanvas = document.createElement('canvas');
  backdropCanvas.width = ARENA_W;
  backdropCanvas.height = ARENA_H;
  const bctx = backdropCanvas.getContext('2d');
  bctx.imageSmoothingEnabled = false;

  const keys = Object.create(null);
  const mouse = { x: ARENA_W * 0.5, y: ARENA_H * 0.5, down: false, rightDown: false };

  const G = {
    mode: 'menu', // 'menu' | 'playing' | 'upgrade' | 'note' | 'paused' | 'dying' | 'gameover'
    time: 0,
    wave: 0,
    waveTimer: 0,
    waveActive: false,
    spawnQueue: [],
    spawnTimer: 0,
    evilFactor: 1,
    breached: false,
    breachNoteShown: false,
    arena: ARENAS[0],
    walls: [],
    shake: 0,
    bossDarken: 0,
    bossBannerTimer: 0,
    bossBannerText: '',
    combo: 0,
    comboTimer: 0,
    overdriveTimer: 0,
    killCount: 0,
    aegisKillCounter: 0,
    runBonusCoins: 0,
    pendingCoins: 0,
    nextUpgradeMultiplier: 1,
    pendingDrafts: 0,
    rerollsLeft: 0,
    draftChoices: [],
    boughtUpgrades: [],       // [{ id, count }]
    boughtCounts: Object.create(null),
    deathTimer: 0,
    ohGodPopups: [],
    floatingTexts: [],
    beams: [],
    lightningArcs: [],
    shockwaves: [],
    gravityWells: [],
    cheerleaders: [],

    tank: {
      x: 240, y: 195, vx: 0, vy: 0,
      hullAngle: -Math.PI * 0.5,
      turretAngle: -Math.PI * 0.5,
      recoil: 0,
      treadPhase: 0,
      treadAccum: 0,
      fireCd: 0,
      charging: false,
      chargeLevel: 1,
      dashCd: 0,
      dashTimer: 0,
      dashDirX: 0,
      dashDirY: -1,
      chillTimer: 0,
      volleyCounter: 0,
      muzzleFlash: 0,
      shieldHitTimer: 0,
    },

    nexus: {
      x: 240, y: 44,
      hp: 10, maxHp: 10,
      form: 'normal', // normal | giant | micro | mobile | danger
      mobile: false,
      rot: 0,
      gunCount: 0,
      gunAngle1: Math.PI * 0.5,
      gunAngle2: Math.PI * 0.5,
      gunDir1: 1,
      gunDir2: -1,
      gunCd: 0,
      backfireChance: 0,
      teslaLevel: 0,
      teslaCd: 0,
      shields: 0,
      hitFlash: 0,
      scale: 1,
    },

    stats: {},
    flags: {},

    enemies: [],
    bullets: [],
    minions: [],
    mines: [],
    drones: [],     // akimbo, valkyrie, bunker
    pickups: [],    // hearts, coins
  };

  function resetRunStats() {
    let startHp = 10;
    if (hasHeavy('live_long')) startHp += 5;
    if (hasHeavy('autumn_child')) startHp += 10;

    G.stats = {
      moveSpeed: 98,
      shotSpeed: 215,
      shotInterval: 0.44,
      shotCount: hasHeavy('winter_storm') ? 2 : 1,
      shotDamage: 1,
      bulletSize: 1.0,
      bounces: 0,
      explosionRadius: 0,
      mineCapBonus: 0,
      luckyDrawBonus: 0,
      nicyPerWave: 0,
      regenPerWave: 0,
      drainPerWave: 0,
      vampireHeal: 0,
      vampireAccum: 0,
      necroChance: 0,
      ammoVaultRate: 0,
      enemyCountMul: 1.0,
      coinMul: 1.0,
      chainLightning: 0,
      gravityPower: 0,
      sawCount: 0,
      homingStrength: 0,
      goldDropChance: 0,
      dashCooldown: hasHeavy('overdrive_thrusters') ? 1.15 : 1.9,
    };

    if (hasHeavy('cautious_warrior')) G.stats.enemyCountMul *= 0.55;
    if (hasHeavy('bold_champion')) {
      G.stats.enemyCountMul *= 1.85;
      G.stats.coinMul *= 1.4;
    }
    if (hasHeavy('caremaker')) G.stats.coinMul *= 2.0;

    G.flags = {
      piercing: false,
      charge: false,
      chargeMax: 2.5,
      mines: false,
      beam: false,
      ceramic: false,
      ceramicDouble: false,
      explosive: false,
      wildSpread: false,
      behemoth: false,
      barracks: false,
      homingMinions: false,
      teleport: false,
      laserShield: false,
      roulette: false,
      cryo: false,
      gravityWell: false,
      flamethrower: false,
      prismSplit: false,
      shockwaveDash: false,
      aegisShield: false,
      bunkerTurrets: false,
      overclock: false,
    };

    G.nexus = {
      x: ARENA_W * 0.5,
      y: 44,
      hp: startHp,
      maxHp: startHp,
      form: 'normal',
      mobile: false,
      rot: 0,
      gunCount: 0,
      gunAngle1: Math.PI * 0.5,
      gunAngle2: Math.PI * 0.5,
      gunDir1: 1,
      gunDir2: -1,
      gunCd: 0.4,
      backfireChance: 0,
      teslaLevel: 0,
      teslaCd: 0.6,
      shields: 0,
      hitFlash: 0,
      scale: 1,
    };

    G.tank = {
      x: ARENA_W * 0.5,
      y: 196,
      vx: 0, vy: 0,
      hullAngle: -Math.PI * 0.5,
      turretAngle: -Math.PI * 0.5,
      recoil: 0,
      treadPhase: 0,
      treadAccum: 0,
      fireCd: 0,
      charging: false,
      chargeLevel: 1,
      dashCd: 0,
      dashTimer: 0,
      dashDirX: 0,
      dashDirY: -1,
      chillTimer: 0,
      volleyCounter: 0,
      muzzleFlash: 0,
      shieldHitTimer: 0,
    };

    G.wave = 0;
    G.waveTimer = 5;
    G.waveActive = false;
    G.spawnQueue.length = 0;
    G.spawnTimer = 0;
    G.evilFactor = 1;
    G.breached = false;
    G.breachNoteShown = false;
    G.shake = 0;
    G.bossDarken = 0;
    G.bossBannerTimer = 0;
    G.combo = 0;
    G.comboTimer = 0;
    G.overdriveTimer = 0;
    G.killCount = 0;
    G.aegisKillCounter = 0;
    G.runBonusCoins = 0;
    G.pendingCoins = 0;
    G.nextUpgradeMultiplier = 1;
    G.pendingDrafts = 0;
    G.boughtUpgrades.length = 0;
    G.boughtCounts = Object.create(null);
    G.ohGodPopups.length = 0;
    G.floatingTexts.length = 0;
    G.beams.length = 0;
    G.lightningArcs.length = 0;
    G.shockwaves.length = 0;
    G.gravityWells.length = 0;

    G.enemies.length = 0;
    G.bullets.length = 0;
    G.minions.length = 0;
    G.mines.length = 0;
    G.drones.length = 0;
    G.pickups.length = 0;

    destruction.clear();
  }

  // =========================================================================
  // ARENA BAKING (Pixel Toybox Masonry + Normal-Mapped Amber Fortress Walls)
  // =========================================================================
  function selectArenaForRun() {
    if (ownsHeavy('arena_architect')) {
      const picked = ARENAS.find((a) => a.id === save.arenaId);
      if (picked) return picked;
    }
    // Classic Scratch charm: 80% Classic Courtyard, 20% surprise variant arena!
    if (Math.random() < 0.22) {
      return ARENAS[1 + Math.floor(Math.random() * (ARENAS.length - 1))];
    }
    return ARENAS[0];
  }

  function rebuildWallsAndBackdrop() {
    G.walls = buildPerimeterWalls(G.breached).concat(
      G.arena.interior.map((b) => ({ ...b, perimeter: false }))
    );
    lighting.setTorches(G.arena.torches);
    bakeArenaBackdrop();
  }

  function hash2D(x, y) {
    let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
  }

  function bakeArenaBackdrop() {
    // 1. Rich Pixel Toybox Masonry Floor (#231d2e mortar, #272133/#292336/#2e273d bricks, #352d46 top bevel)
    bctx.fillStyle = '#231d2e';
    bctx.fillRect(0, 0, ARENA_W, ARENA_H);

    const tileW = 24;
    const tileH = 12;
    const brickCols = ['#272133', '#292336', '#2c253a', '#2e273d'];

    for (let row = 0; row * tileH < ARENA_H; row++) {
      const y = row * tileH;
      const xOff = (row & 1) ? 12 : 0;
      for (let col = -1; col * tileW < ARENA_W + tileW; col++) {
        const x = col * tileW + xOff;
        const h = hash2D(col + 17, row + 31);
        bctx.fillStyle = brickCols[h & 3];
        bctx.fillRect(x + 1, y + 1, tileW - 2, tileH - 2);
        // 1px crisp top bevel
        bctx.fillStyle = '#352d46';
        bctx.fillRect(x + 1, y + 1, tileW - 2, 1);
        // Subtle wear pit on occasional stones
        if ((h & 15) === 0) {
          bctx.fillStyle = '#1f1929';
          bctx.fillRect(x + 4 + (h % 12), y + 4 + ((h >>> 4) % 4), 2, 2);
        }
      }
    }

    // 2. Carved Sanctuary Dais under the Nexus at (240, 44)
    const ncx = 240;
    const ncy = 44;
    for (let dy = -26; dy <= 26; dy++) {
      for (let dx = -26; dx <= 26; dx++) {
        const d = Math.hypot(dx, dy);
        if (d > 25.5) continue;
        if (d > 23.5) bctx.fillStyle = '#191424';
        else if (d > 21.5) bctx.fillStyle = '#265c72';
        else if (d > 17.5) bctx.fillStyle = '#2e2940';
        else if (d > 16.0) bctx.fillStyle = '#224c60';
        else bctx.fillStyle = ((dx + dy) & 1) ? '#272338' : '#2d2840';
        bctx.fillRect(ncx + dx, ncy + dy, 1, 1);
      }
    }

    // 3. Bottom Breach Gate Threshold Markings (x=196..284, y=342..360)
    bctx.fillStyle = '#1b1524';
    bctx.fillRect(196, ARENA_H - WALL_T, 88, WALL_T);
    for (let x = 200; x < 280; x += 8) {
      bctx.fillStyle = '#382c44';
      bctx.fillRect(x, ARENA_H - WALL_T + 2, 5, 14);
      bctx.fillStyle = '#4c384e';
      bctx.fillRect(x, ARENA_H - WALL_T + 2, 5, 2);
    }

    // If breached, draw scorched rubble thresholds at the two torn openings!
    if (G.breached) {
      bctx.fillStyle = '#18111f';
      bctx.fillRect(0, 148, WALL_T, 76);
      bctx.fillRect(376, 0, 66, WALL_T);
      for (let i = 0; i < 16; i++) {
        bctx.fillStyle = (i & 1) ? '#5a321c' : '#3a221c';
        bctx.fillRect(2 + (i * 5) % 12, 150 + (i * 17) % 70, 3, 3);
        bctx.fillRect(378 + (i * 11) % 60, 2 + (i * 7) % 12, 3, 3);
      }
    }

    // 4. Normal-Mapped Beveled Amber Fortress Walls (with 1px dark tinted mortar & iron bastions)
    const wallRamp = Sprites.RAMPS.amberWall;
    const ironRamp = Sprites.RAMPS.darkSteel;

    for (const w of G.walls) {
      // Cast 3px crisp drop shadow onto floor below & right of wall
      bctx.fillStyle = 'rgba(10, 6, 18, 0.45)';
      bctx.fillRect(w.x + 2, w.y + w.h, w.w, 4);
      bctx.fillRect(w.x + w.w, w.y + 2, 3, w.h + 2);

      const img = bctx.createImageData(w.w, w.h);
      const d = img.data;
      for (let py = 0; py < w.h; py++) {
        for (let px = 0; px < w.w; px++) {
          const isBorder = px === 0 || py === 0 || px === w.w - 1 || py === w.h - 1;
          const o = (py * w.w + px) << 2;
          if (isBorder) {
            d[o] = 28; d[o + 1] = 16; d[o + 2] = 22; d[o + 3] = 255;
            continue;
          }
          let nx = 0;
          let ny = 0;
          let ao = 1.0;
          if (px <= 2) nx = -0.78;
          else if (px >= w.w - 3) nx = 0.78;
          if (py <= 2) ny = -0.82;
          else if (py >= w.h - 3) ny = 0.82;

          // Brick courses
          const gy = w.y + py;
          const gx = w.x + px;
          const mortarY = (gy % 8) === 0;
          const mortarX = (((gx + ((gy / 8) | 0) * 7) % 16) === 0);
          if (mortarY || mortarX) ao = 0.56;

          // Slightly darker bottom wall for depth (homage to original Scratch walls!)
          if (w.side === 'bottom') ao *= 0.76;
          else if (w.side === 'top') ao *= 1.08;

          // Corner steel bastion caps on perimeter corners
          const inCorner =
            w.perimeter &&
            ((gx < WALL_T && gy < WALL_T) ||
             (gx >= ARENA_W - WALL_T && gy < WALL_T) ||
             (gx < WALL_T && gy >= ARENA_H - WALL_T) ||
             (gx >= ARENA_W - WALL_T && gy >= ARENA_H - WALL_T));

          const useRamp = inCorner ? ironRamp : wallRamp;
          const nz = Math.sqrt(Math.max(0.15, 1 - nx * nx - ny * ny));
          const ndotl = Math.max(0, nx * -0.25 + ny * -0.68 + nz * 0.68);
          const v = (0.24 + ndotl * 0.74) * ao;
          const col = Sprites.pickDitheredRamp(useRamp.stops, v, gx, gy);
          d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
        }
      }
      bctx.putImageData(img, w.x, w.y);
    }
  }

  // =========================================================================
  // COLLISION HELPERS (Circle vs AABB walls)
  // =========================================================================
  function resolveCircleWalls(obj, r) {
    let hit = false;
    for (let i = 0; i < G.walls.length; i++) {
      const b = G.walls[i];
      const cx = Math.max(b.x, Math.min(obj.x, b.x + b.w));
      const cy = Math.max(b.y, Math.min(obj.y, b.y + b.h));
      const dx = obj.x - cx;
      const dy = obj.y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 < r * r) {
        hit = true;
        const d = Math.sqrt(d2);
        if (d > 0.001) {
          const pen = r - d;
          obj.x += (dx / d) * pen;
          obj.y += (dy / d) * pen;
        } else {
          // Inside box: push out nearest edge
          const dl = Math.abs(obj.x - b.x);
          const dr = Math.abs(b.x + b.w - obj.x);
          const dt = Math.abs(obj.y - b.y);
          const db = Math.abs(b.y + b.h - obj.y);
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) obj.x = b.x - r;
          else if (m === dr) obj.x = b.x + b.w + r;
          else if (m === dt) obj.y = b.y - r;
          else obj.y = b.y + b.h + r;
        }
      }
    }
    // Keep tank inside outer screen bounds
    if (obj.x < r + 2) { obj.x = r + 2; hit = true; }
    if (obj.x > ARENA_W - r - 2) { obj.x = ARENA_W - r - 2; hit = true; }
    if (obj.y < r + 2) { obj.y = r + 2; hit = true; }
    if (obj.y > ARENA_H - r - 2) { obj.y = ARENA_H - r - 2; hit = true; }
    return hit;
  }

  function pointHitsWall(x, y, r = 2) {
    if (x < 2 || x > ARENA_W - 2 || y < 2 || y > ARENA_H - 2) return 'edge';
    for (let i = 0; i < G.walls.length; i++) {
      const b = G.walls[i];
      if (x + r > b.x && x - r < b.x + b.w && y + r > b.y && y - r < b.y + b.h) {
        return b;
      }
    }
    return null;
  }

  function getNexusRadius() {
    return G.nexus.form === 'giant' ? 20 : G.nexus.form === 'micro' ? 10 : 14;
  }

  // =========================================================================
  // HELPER SPAWNERS (Drones, Minions, Pickups, Floating Text, Effects)
  // =========================================================================
  G.addFloatingText = function (x, y, text, color = '#fff2c4') {
    G.floatingTexts.push({ x, y, text, color, life: 0.95, maxLife: 0.95 });
  };

  G.spawnAkimboDrone = function () {
    const count = G.drones.filter((d) => d.kind === 'akimbo').length;
    G.drones.push({
      kind: 'akimbo',
      x: G.nexus.x,
      y: G.nexus.y,
      angle: 0,
      orbitOffset: count * 2.1,
      fireCd: 0.3 + Math.random() * 0.4,
    });
  };

  G.spawnValkyrieDrones = function (n) {
    for (let i = 0; i < n; i++) {
      if (G.drones.filter((d) => d.kind === 'valkyrie').length >= 8) break;
      G.drones.push({
        kind: 'valkyrie',
        x: G.nexus.x,
        y: G.nexus.y,
        angle: 0,
        orbitPhase: (Math.PI * 2 * i) / n + Math.random(),
        fireCd: 0.35 + Math.random() * 0.3,
      });
    }
  };

  G.spawnBunkerTurret = function (x, y) {
    const existing = G.drones.filter((d) => d.kind === 'bunker');
    if (existing.length >= 5) {
      const idx = G.drones.indexOf(existing[0]);
      if (idx !== -1) G.drones.splice(idx, 1);
    }
    const tx = Math.max(WALL_T + 14, Math.min(ARENA_W - WALL_T - 14, x));
    const ty = Math.max(WALL_T + 14, Math.min(ARENA_H - WALL_T - 14, y));
    G.drones.push({
      kind: 'bunker',
      x: tx,
      y: ty,
      angle: Math.PI * 0.5,
      fireCd: 0.25,
    });
    destruction.spawnBurst(tx, ty, 8, ['#f6c858', '#fff0b8', '#9aa6c0'], 25, 70, 0.2, 0.4, 2);
  };

  G.spawnHealthDrop = function (x, y) {
    const val = 1 + Math.floor(Math.random() * 3);
    G.pickups.push({
      kind: 'heart',
      x: Math.max(26, Math.min(ARENA_W - 26, x)),
      y: Math.max(26, Math.min(ARENA_H - 26, y)),
      val,
      life: 14,
      bob: Math.random() * 6,
    });
  };

  G.spawnCoinDrop = function (x, y) {
    G.pickups.push({
      kind: 'coin',
      x: Math.max(26, Math.min(ARENA_W - 26, x)),
      y: Math.max(26, Math.min(ARENA_H - 26, y)),
      val: 1,
      life: 16,
      bob: Math.random() * 6,
    });
  };

  function spawnMinion(kind, x, y, angle = null) {
    if (G.minions.length >= 120) return;
    const a = angle !== null ? angle : Math.random() * Math.PI * 2;
    G.minions.push({
      kind, // 'nicy' | 'nicyTank' | 'skeleton' | 'babySkeleton'
      x, y,
      vx: Math.cos(a) * 68,
      vy: Math.sin(a) * 68,
      angle: a,
      r: kind === 'babySkeleton' ? 4 : 6,
      hp: kind === 'skeleton' ? 2 : 1,
      life: kind === 'nicyTank' ? 12 : 18,
      turnTimer: 0.15,
    });
  }

  function spawnShockwave(x, y, maxR, color = '#ffa440') {
    G.shockwaves.push({ x, y, r: 4, maxR, life: 0.28, maxLife: 0.28, color });
  }

  // =========================================================================
  // WAVE DIRECTOR & ENEMY SPAWNER
  // =========================================================================
  function startNextWave() {
    G.wave++;
    G.waveActive = true;
    G.spawnQueue.length = 0;
    G.spawnTimer = 0.05;

    // Inter-wave upgrade effects
    if (G.stats.nicyPerWave > 0) {
      for (let i = 0; i < G.stats.nicyPerWave; i++) {
        spawnMinion('nicy', G.nexus.x + (Math.random() - 0.5) * 20, G.nexus.y + 14, Math.PI * 0.5 + (Math.random() - 0.5) * 1.4);
      }
    }
    if (G.stats.regenPerWave > 0) {
      G.nexus.hp += G.stats.regenPerWave;
      G.nexus.maxHp = Math.max(G.nexus.maxHp, G.nexus.hp);
      G.addFloatingText(G.nexus.x, G.nexus.y - 16, `+${G.stats.regenPerWave} REGEN`, '#62f296');
      SFX.heal();
    }
    if (G.stats.drainPerWave > 0) {
      G.nexus.hp = Math.max(1, G.nexus.hp - G.stats.drainPerWave);
      G.addFloatingText(G.nexus.x, G.nexus.y - 14, `-${G.stats.drainPerWave} PACT`, '#d868ff');
    }
    if (G.stats.ammoVaultRate > 0 && G.wave % 2 === 0) {
      G.stats.shotCount += G.stats.ammoVaultRate;
      G.addFloatingText(G.tank.x, G.tank.y - 18, `VAULT +${G.stats.ammoVaultRate} SHOT!`, '#ffd65c');
      SFX.upgradePick(false);
    }
    if (G.flags.bunkerTurrets && G.wave % 2 === 0) {
      G.spawnBunkerTurret(G.tank.x, G.tank.y);
      G.addFloatingText(G.tank.x, G.tank.y - 16, 'TURRET DEPLOYED!', '#f0be58');
    }

    // Long-Term Relationship Heavy Upgrade (waves 10, 20, 30, 40)
    if (hasHeavy('long_term') && G.wave > 0 && G.wave % 10 === 0 && G.wave <= 40) {
      const roll = Math.floor(Math.random() * 5);
      if (roll === 0) { G.nexus.hp += 8; G.addFloatingText(G.nexus.x, G.nexus.y - 18, 'MILESTONE +8 HP!', '#62f296'); }
      else if (roll === 1) { G.stats.shotInterval *= 0.72; G.addFloatingText(G.tank.x, G.tank.y - 18, 'MILESTONE FIRE RATE!', '#ffd65c'); }
      else if (roll === 2) { G.stats.shotCount += 2; G.addFloatingText(G.tank.x, G.tank.y - 18, 'MILESTONE +2 SHOTS!', '#ffd65c'); }
      else if (roll === 3) { G.stats.moveSpeed += 26; G.addFloatingText(G.tank.x, G.tank.y - 18, 'MILESTONE SPEED!', '#78f0ff'); }
      else { G.stats.shotDamage += 1.5; G.addFloatingText(G.tank.x, G.tank.y - 18, 'MILESTONE +1.5 DMG!', '#ff7854'); }
      SFX.upgradePick(true);
    }

    // Check Milestone Bosses!
    let bossType = null;
    if (G.wave === 10) bossType = 'juggernaut';
    else if (G.wave === 20) bossType = 'matriarch';
    else if (G.wave === 30) bossType = 'prism';
    else if ((G.wave === 25 || G.wave === 50) && hasHeavy('new_challenger')) bossType = 'megabug';
    else if (G.wave > 30 && G.wave % 10 === 0) {
      const cycle = ['juggernaut', 'matriarch', 'megabug', 'prism'];
      bossType = cycle[((G.wave / 10) | 0) % cycle.length];
    }

    // Compute swarm count
    let count = Math.round((4 + G.wave * 2.5) * G.evilFactor * G.stats.enemyCountMul);
    if (hasHeavy('stubbornery') && !bossType && Math.random() < 0.12) {
      count = Math.max(2, Math.round(count * 0.3));
      G.addFloatingText(ARENA_W * 0.5, 130, 'ANCIENT BREATHER WAVE!', '#78e8ff');
    }
    if (bossType) {
      count = Math.max(4, Math.round(count * 0.4));
      G.spawnQueue.push(bossType);
      G.bossBannerText = `BOSS WAVE ${G.wave}: ${ENEMIES[bossType].name.toUpperCase()}`;
      G.bossBannerTimer = 3.2;
      SFX.waveStart(true);
    } else {
      SFX.waveStart(false);
    }

    // Build enemy pool unlocked at current wave
    const pool = Object.entries(ENEMIES)
      .filter(([, def]) => !def.isBoss && !def.noDirectSpawn && def.unlockWave <= G.wave)
      .map(([id]) => id);

    for (let i = 0; i < count; i++) {
      if (G.breached && Math.random() < 0.045) {
        G.spawnQueue.push('megabug');
      } else if (G.wave === 1 || Math.random() < 0.36) {
        G.spawnQueue.push('mini');
      } else {
        // Weight slightly toward newer unlocked enemy types so each wave feels fresh!
        const pick = Math.random() < 0.55
          ? pool[Math.max(0, pool.length - 1 - Math.floor(Math.random() * Math.min(5, pool.length)))]
          : pool[Math.floor(Math.random() * pool.length)];
        G.spawnQueue.push(pick);
      }
    }

    updateSidebarHUD();
  }

  function spawnEnemy(type, customX = null, customY = null) {
    const def = ENEMIES[type] || ENEMIES.mini;
    markEnemySeen(type);

    // Choose entry gate: bottom center gate, or any of the 3 gates when breached!
    let x = customX;
    let y = customY;
    let entryAngle = -Math.PI * 0.5;
    if (x === null || y === null) {
      const gateRoll = G.breached ? Math.floor(Math.random() * 3) : 0;
      if (gateRoll === 0) {
        x = 208 + Math.random() * 64;
        y = ARENA_H - 6;
        entryAngle = -Math.PI * 0.5;
      } else if (gateRoll === 1) {
        x = 6;
        y = 160 + Math.random() * 52;
        entryAngle = 0;
      } else {
        x = 386 + Math.random() * 44;
        y = 6;
        entryAngle = Math.PI * 0.5;
      }
    }

    // Gentle HP scaling with wave
    const waveScale = def.isBoss
      ? 1 + Math.max(0, G.wave - def.unlockWave) * 0.08
      : 1 + Math.floor(G.wave / 8) * 0.45;
    const maxHp = Math.max(1, Math.round(def.hp * waveScale * (G.breached && def.isBoss ? 1.25 : 1)));

    const e = {
      type,
      x, y,
      vx: Math.cos(entryAngle) * def.speed,
      vy: Math.sin(entryAngle) * def.speed,
      angle: entryAngle,
      r: def.r,
      hp: maxHp,
      maxHp,
      speed: def.speed * (0.94 + Math.random() * 0.12),
      dmg: def.dmg,
      isBoss: !!def.isBoss,
      bulletImmune: !!def.bulletImmune,
      ramOnly: !!def.ramOnly,
      age: 0,
      aiState: 'enter', // 'enter' | 'wander' | 'flank' | 'hide' | 'aim' | 'lunge' | 'march'
      stateTimer: 0.45 + Math.random() * 0.35,
      side: Math.random() < 0.5 ? -1 : 1,
      hitFlash: 0,
      chillTimer: 0,
      burnTimer: 0,
      burnTick: 0,
      dodgeCd: 0,
      spawnCd: 2.2 + Math.random() * 1.4,
      healCd: 1.4,
      paintCd: 0.08,
      cloakPhase: Math.random() * 6,
      hitByBeams: null,
    };

    // Specific opening routes from the original Scratch game
    if (type === 'roundabout') {
      e.aiState = 'flank';
      e.flankStage = 0;
    } else if (type === 'hider') {
      e.aiState = 'hide';
      e.stateTimer = 5.5;
    } else if (type === 'yolo') {
      const a = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.6;
      e.vx = Math.cos(a) * e.speed;
      e.vy = Math.sin(a) * e.speed;
      e.aiState = 'yolo';
    }

    G.enemies.push(e);
  }

  // =========================================================================
  // COMBAT: SHOOTING, PROJECTILES, EXPLOSIONS, CHAIN LIGHTNING, DAMAGE
  // =========================================================================
  function getTurretVisualStyle() {
    if (G.flags.beam) return 'beam';
    if (G.flags.flamethrower) return 'flame';
    if (G.stats.shotInterval <= 0.13) return 'minigun';
    if (G.stats.bulletSize >= 1.75) return 'heavy';
    if (G.flags.wildSpread || G.stats.shotCount >= 5) return 'shotgun';
    if (G.stats.shotCount >= 2) return 'dual';
    return 'standard';
  }

  function firePlayerVolley(chargeMul = 1) {
    const t = G.tank;
    t.recoil = Math.min(6, 2.5 + G.stats.bulletSize * 1.1);
    t.muzzleFlash = 0.08;
    t.volleyCounter++;

    const bonusLucky = G.stats.luckyDrawBonus > 0
      ? 1 + Math.floor(Math.random() * G.stats.luckyDrawBonus)
      : 0;
    const rawCount = Math.round((G.stats.shotCount + bonusLucky) * chargeMul);
    const shotCount = Math.max(1, Math.min(24, rawCount));

    const muzzleDist = G.flags.behemoth ? 19 : 16;
    const mx = t.x + Math.cos(t.turretAngle) * muzzleDist;
    const my = t.y + Math.sin(t.turretAngle) * muzzleDist;

    // Gravity Well every 4th volley
    if (G.flags.gravityWell && (t.volleyCounter % 4 === 0)) {
      const gx = t.x + Math.cos(t.turretAngle) * 105;
      const gy = t.y + Math.sin(t.turretAngle) * 105;
      G.gravityWells.push({
        x: Math.max(34, Math.min(ARENA_W - 34, gx)),
        y: Math.max(34, Math.min(ARENA_H - 34, gy)),
        r: 68 + G.stats.gravityPower * 12,
        power: 165 * G.stats.gravityPower,
        life: 2.2,
        maxLife: 2.2,
      });
      SFX.teleport();
    }

    // Beam mode!
    if (G.flags.beam && !G.flags.ceramic && !G.flags.barracks && !G.flags.flamethrower) {
      const beamCount = Math.min(5, Math.max(1, Math.ceil(shotCount / 2)));
      for (let i = 0; i < beamCount; i++) {
        const spread = beamCount > 1 ? ((i / (beamCount - 1)) - 0.5) * 0.34 : 0;
        fireLaserBeam(mx, my, t.turretAngle + spread, G.stats.shotDamage * 1.45, Math.min(14, 5 + G.stats.bulletSize * 3));
      }
      SFX.beam();
      G.shake = Math.max(G.shake, 3.2);
      return;
    }

    // Barracks mode — shoot friendly NicyTank drones!
    if (G.flags.barracks) {
      const spawnN = Math.min(6, shotCount);
      for (let i = 0; i < spawnN; i++) {
        const spread = spawnN > 1 ? (Math.random() - 0.5) * 0.5 : 0;
        spawnMinion('nicyTank', mx, my, t.turretAngle + spread);
      }
      SFX.shot(1.2, false);
      return;
    }

    // Flamethrower mode — roaring ember stream!
    if (G.flags.flamethrower) {
      const flames = Math.min(8, Math.max(2, shotCount));
      for (let i = 0; i < flames; i++) {
        const spread = (Math.random() - 0.5) * 0.44;
        spawnBullet({
          x: mx, y: my,
          angle: t.turretAngle + spread,
          speed: 145 + Math.random() * 55,
          r: Math.min(10, 3.5 * G.stats.bulletSize),
          dmg: G.stats.shotDamage * 0.55,
          kind: 'flame',
          life: 0.42 + Math.random() * 0.14,
          pierce: true,
          bounces: 0,
        });
      }
      SFX.flame();
      return;
    }

    // Standard / Ceramic / Cryo / Shotgun / Minigun / Ray of Doom bullets!
    const spreadArc = G.flags.wildSpread
      ? 0.78
      : shotCount > 1
        ? Math.min(0.55, 0.12 + shotCount * 0.045)
        : 0.02;

    for (let i = 0; i < shotCount; i++) {
      let off = 0;
      if (shotCount > 1) {
        const frac = i / (shotCount - 1) - 0.5;
        off = frac * spreadArc + (Math.random() - 0.5) * (G.flags.wildSpread ? 0.25 : 0.06);
      }
      const kind = G.flags.ceramic ? 'ceramic' : G.flags.cryo ? 'cryo' : 'normal';
      spawnBullet({
        x: mx, y: my,
        angle: t.turretAngle + off,
        speed: Math.min(680, G.stats.shotSpeed * (0.94 + Math.random() * 0.12)),
        r: Math.max(2.2, Math.min(16, 3.6 * G.stats.bulletSize)),
        dmg: G.stats.shotDamage,
        kind,
        life: 2.6,
        pierce: G.flags.piercing,
        bounces: G.stats.bounces,
        canMine: G.flags.mines,
        canSplit: G.flags.prismSplit,
        ceramicDepth: G.flags.ceramic ? 1 : 0,
      });
    }

    SFX.shot(G.stats.bulletSize, G.stats.shotInterval < 0.14);
    destruction.spawnBurst(mx, my, 3, ['#fff2b0', '#ffa83e', '#d86c28'], 35, 90, 0.08, 0.18, 2);
  }

  function spawnBullet(cfg) {
    if (G.bullets.length >= 360) return;
    const speed = cfg.speed || 220;
    G.bullets.push({
      x: cfg.x,
      y: cfg.y,
      vx: Math.cos(cfg.angle) * speed,
      vy: Math.sin(cfg.angle) * speed,
      speed,
      r: cfg.r || 3.5,
      dmg: cfg.dmg || 1,
      kind: cfg.kind || 'normal',
      life: cfg.life || 2.4,
      age: 0,
      pierce: !!cfg.pierce,
      bounces: cfg.bounces || 0,
      canMine: !!cfg.canMine,
      canSplit: !!cfg.canSplit,
      splitDone: false,
      ceramicDepth: cfg.ceramicDepth || 0,
      hitIds: new Set(),
    });
  }

  function fireLaserBeam(x0, y0, angle, dmg, width) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let endX = x0;
    let endY = y0;
    const step = 4;
    for (let dist = 4; dist < 620; dist += step) {
      const px = x0 + dx * dist;
      const py = y0 + dy * dist;
      if (pointHitsWall(px, py, 2)) {
        endX = px;
        endY = py;
        break;
      }
      endX = px;
      endY = py;
    }

    G.beams.push({ x0, y0, x1: endX, y1: endY, width, life: 0.18, maxLife: 0.18 });
    destruction.spawnBurst(endX, endY, 6, ['#e6feff', '#38d8f0', '#ffc458'], 30, 95, 0.12, 0.28, 2);

    // Hit every enemy along the beam segment!
    const segLen = Math.hypot(endX - x0, endY - y0) || 1;
    const hitW = width * 0.75;
    for (let i = G.enemies.length - 1; i >= 0; i--) {
      const e = G.enemies[i];
      const proj = (e.x - x0) * dx + (e.y - y0) * dy;
      if (proj < -e.r || proj > segLen + e.r) continue;
      const perp = Math.abs((e.x - x0) * -dy + (e.y - y0) * dx);
      if (perp <= hitW + e.r) {
        damageEnemy(e, dmg, 'beam', dx * 60, dy * 60);
      }
    }
  }

  function triggerCeramicShatter(x, y, depth) {
    if (depth <= 0) return;
    SFX.ceramicShatter();
    destruction.spawnBurst(x, y, 5, ['#f4e0cc', '#d8b496', '#98725a'], 45, 110, 0.12, 0.25, 2);
    const nextDepth = (G.flags.ceramicDouble && depth === 1) ? 1 : 0;
    const angles = [0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5];
    for (const a of angles) {
      spawnBullet({
        x: x + Math.cos(a) * 5,
        y: y + Math.sin(a) * 5,
        angle: a + (Math.random() - 0.5) * 0.12,
        speed: Math.min(480, G.stats.shotSpeed * 0.95),
        r: Math.max(2.5, Math.min(8, 2.8 * G.stats.bulletSize)),
        dmg: Math.max(1, G.stats.shotDamage * 0.75),
        kind: 'spike',
        life: 0.75,
        pierce: G.flags.piercing,
        bounces: G.stats.bounces > 0 ? 1 : 0,
        ceramicDepth: nextDepth,
      });
    }
  }

  function triggerExplosion(x, y, radius, dmg, fromEnemy = false) {
    SFX.explode(radius >= 44);
    G.shake = Math.max(G.shake, radius >= 44 ? 5.5 : 2.6);
    destruction.stampScorch(x, y, radius * 0.55);
    destruction.spawnBurst(x, y, radius >= 44 ? 18 : 10, ['#fff6c4', '#ffb438', '#f05228', '#523846'], 40, 145, 0.16, 0.45, 2);
    spawnShockwave(x, y, radius, '#ff9838');

    lighting.addLight(x, y, radius * 2.2, 1.35, 'warm');

    enemyGrid.query(x, y, radius + 24, (e) => {
      if (e.hp <= 0) return;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d <= radius + e.r) {
        const push = d > 1 ? 95 / d : 0;
        damageEnemy(e, dmg, fromEnemy ? 'explosion_chain' : 'explosion', (e.x - x) * push, (e.y - y) * push);
      }
    });
  }

  function triggerChainLightning(sourceEnemy, dmg, maxJumps) {
    const visited = new Set([sourceEnemy]);
    let curr = sourceEnemy;
    SFX.lightning();

    for (let j = 0; j < maxJumps; j++) {
      let best = null;
      let bestD = 96;
      enemyGrid.query(curr.x, curr.y, 96, (cand) => {
        if (cand.hp <= 0 || visited.has(cand)) return;
        const d = Math.hypot(cand.x - curr.x, cand.y - curr.y);
        if (d < bestD) {
          bestD = d;
          best = cand;
        }
      });
      if (!best) break;
      visited.add(best);
      G.lightningArcs.push({ x0: curr.x, y0: curr.y, x1: best.x, y1: best.y, life: 0.16, maxLife: 0.16 });
      damageEnemy(best, dmg * 0.72, 'lightning', 0, 0);
      curr = best;
    }
  }

  // Damage resolution honoring Bullet-Immune Bugs, Ram-Only Superbugs, Ninjas, Shieldbearers, Roulette!
  function damageEnemy(e, dmg, source = 'bullet', kbX = 0, kbY = 0) {
    if (e.hp <= 0) return false;

    const isNormalShot = source === 'bullet' || source === 'spike' || source === 'drone' || source === 'nexusBullet';
    const isSpecial = source === 'beam' || source === 'explosion' || source === 'explosion_chain' || source === 'flame' || source === 'lightning' || source === 'minion' || source === 'saw' || source === 'laserShield' || source === 'ram';

    // Superbug: ONLY killable by Ramming, Laser-Shield, or Orbital Sawblades!
    if (e.ramOnly && source !== 'ram' && source !== 'laserShield' && source !== 'saw') {
      SFX.hit(true);
      destruction.spawnBurst(e.x, e.y, 4, ['#ffdc64', '#ffffff'], 40, 85, 0.1, 0.2, 2);
      if (Math.random() < 0.35) G.addFloatingText(e.x, e.y - 10, 'RAM ONLY!', '#ffd65c');
      return false;
    }

    // Bullet-immune Bugs & Black Plague (immune to standard bullets — vulnerable to Ram, Explosion, Beam, Flame, Lightning, Minions, Saw, Shield!)
    if (e.bulletImmune && isNormalShot) {
      SFX.hit(true);
      destruction.spawnBurst(e.x, e.y, 4, ['#b4c6e0', '#ffffff'], 35, 80, 0.1, 0.2, 2);
      if (Math.random() < 0.25) G.addFloatingText(e.x, e.y - 10, 'ARMORED!', '#98e2ff');
      return false;
    }

    // Shieldbearer blocks frontal normal bullets (coming from ahead of its facing)
    if (e.type === 'shieldbearer' && isNormalShot && !G.flags.piercing) {
      const dot = kbX * Math.cos(e.angle) + kbY * Math.sin(e.angle);
      if (dot < -10) {
        SFX.bounce();
        destruction.spawnBurst(e.x, e.y - 6, 4, ['#f0be58', '#fff4cc'], 45, 90, 0.1, 0.2, 2);
        return false;
      }
    }

    // Ninja 45% dodge against normal bullets
    if (e.type === 'ninja' && isNormalShot && Math.random() < 0.45) {
      e.x += (Math.random() < 0.5 ? -1 : 1) * 14;
      resolveCircleWalls(e, e.r);
      destruction.spawnBurst(e.x, e.y, 5, ['#9ca4cc', '#e4e8ff'], 20, 60, 0.12, 0.24, 2);
      G.addFloatingText(e.x, e.y - 9, 'POOF!', '#a8b4e8');
      return false;
    }

    // Roulette upgrade 30% dodge
    if (G.flags.roulette && isNormalShot && Math.random() < 0.30) {
      G.addFloatingText(e.x, e.y - 9, 'MISS!', '#ff88a8');
      return false;
    }

    // Apply Cryo slow or Flame burn
    if (G.flags.cryo && (isNormalShot || source === 'beam')) {
      e.chillTimer = 2.6;
      SFX.cryoHit();
    }
    if (source === 'flame') {
      e.burnTimer = 2.8;
    }

    e.hp -= dmg;
    e.hitFlash = 0.08;
    if (!e.isBoss && isSpecial || isNormalShot) {
      e.x += kbX * 0.018;
      e.y += kbY * 0.018;
    }

    if (e.hp > 0) {
      SFX.hit(e.isBoss);
      return true;
    }

    // ENEMY KILLED!
    killEnemy(e, kbX, kbY);
    return true;
  }

  function killEnemy(e, impX = 0, impY = 0) {
    e.hp = 0;
    G.killCount++;
    save.totalKills++;
    G.combo++;
    G.comboTimer = 2.6;

    // Overclock Core combo trigger
    if (G.flags.overclock && G.combo >= 18 && G.overdriveTimer <= 0) {
      G.overdriveTimer = 5.0;
      G.combo = 0;
      SFX.overdrive();
      G.addFloatingText(G.tank.x, G.tank.y - 20, 'OVERDRIVE ×2!', '#ffe052');
      spawnShockwave(G.tank.x, G.tank.y, 48, '#ffe052');
    }

    // Aegis Crystal shield generation
    if (G.flags.aegisShield) {
      G.aegisKillCounter++;
      if (G.aegisKillCounter >= 14) {
        G.aegisKillCounter = 0;
        if (G.nexus.shields < 4) {
          G.nexus.shields++;
          SFX.heal();
          G.addFloatingText(G.nexus.x, G.nexus.y - 16, '+1 AEGIS!', '#58f0ff');
        }
      }
    }

    // Vampire heal
    if (G.stats.vampireHeal > 0) {
      G.stats.vampireAccum += G.stats.vampireHeal;
      if (G.stats.vampireAccum >= 1) {
        const gain = Math.floor(G.stats.vampireAccum);
        G.stats.vampireAccum -= gain;
        G.nexus.hp += gain;
        G.nexus.maxHp = Math.max(G.nexus.maxHp, G.nexus.hp);
        G.addFloatingText(G.nexus.x, G.nexus.y - 14, `+${gain}`, '#ff6884');
      }
    }

    // Voronoi Pixel Shard Shatter! (Zero early deletion — shards settle permanently on floor!)
    const lt = lighting.sampleSpriteLight(e.x, e.y);
    const stage = e.isBoss ? 3 : 0;
    const spriteCanvas = Sprites.getEnemyCanvas(e.type, stage, lt, false, e.chillTimer > 0);
    const pieces = e.isBoss ? 12 : (e.r >= 9 ? 5 : 4);
    destruction.shatterSprite(
      spriteCanvas,
      e.x, e.y,
      impX, impY,
      e.isBoss ? 145 : 78,
      pieces,
      (spd) => SFX.shardBounce(spd)
    );

    SFX.kill(e.isBoss);
    if (e.isBoss) {
      G.shake = Math.max(G.shake, 9);
      destruction.stampScorch(e.x, e.y, 28);
      spawnShockwave(e.x, e.y, 74, '#ffae44');
      G.runBonusCoins += (e.type === 'megabug' && (G.wave === 25 || G.wave === 50)) ? 15 : 5;
      G.addFloatingText(e.x, e.y - 18, `BOSS DEFEATED! +${e.type === 'megabug' ? 15 : 5} COINS`, '#ffd65c');
    }

    // Cryo freeze shatter splash!
    if (e.chillTimer > 0 && G.flags.cryo) {
      SFX.cryoHit();
      destruction.spawnBurst(e.x, e.y, 10, ['#e8fbff', '#8ce0ff', '#429ee0'], 45, 115, 0.14, 0.35, 2);
      enemyGrid.query(e.x, e.y, 44, (other) => {
        if (other !== e && other.hp > 0 && Math.hypot(other.x - e.x, other.y - e.y) <= 44) {
          other.chillTimer = Math.max(other.chillTimer, 2.0);
          damageEnemy(other, Math.max(1, G.stats.shotDamage * 0.65), 'explosion_chain', 0, 0);
        }
      });
    }

    // Painter permanent giant neon-yellow splatter!
    if (e.type === 'painter') {
      destruction.stampPaint(e.x, e.y, 13, '#f4e838');
    }

    // Bomber chain explosion on death!
    if (e.type === 'bomber') {
      triggerExplosion(e.x, e.y, 52, Math.max(3, G.stats.shotDamage * 2.2), true);
    }

    // Necromancer raises Skeleton minion!
    if (G.stats.necroChance > 0 && Math.random() < G.stats.necroChance) {
      spawnMinion('skeleton', e.x, e.y);
      SFX.necromancy();
    }

    // Amberlance Health Drop!
    if (hasHeavy('amberlance') && Math.random() < (e.isBoss ? 1.0 : 0.038)) {
      G.spawnHealthDrop(e.x, e.y);
    }

    // Golden Touch Physical Coin Drop!
    if (G.stats.goldDropChance > 0 && Math.random() < G.stats.goldDropChance) {
      G.spawnCoinDrop(e.x, e.y);
    }

    // Remove from array cleanly
    const idx = G.enemies.indexOf(e);
    if (idx !== -1) G.enemies.splice(idx, 1);
  }

  // =========================================================================
  // NEXUS DAMAGE & 1000+ HP WALL-BREACH EVENT & GAME OVER
  // =========================================================================
  function hitNexus(amount, attacker) {
    if (G.mode !== 'playing') return;

    // Backfire Nexus chance
    if (G.nexus.backfireChance > 0 && Math.random() < G.nexus.backfireChance) {
      SFX.nexusHit(true);
      G.addFloatingText(G.nexus.x, G.nexus.y - 16, 'BACKFIRE!', '#58f0ff');
      spawnShockwave(G.nexus.x, G.nexus.y, 34, '#58f0ff');
      return;
    }

    // Aegis Crystal Shield absorbs full hit!
    if (G.nexus.shields > 0) {
      G.nexus.shields--;
      SFX.nexusHit(true);
      G.addFloatingText(G.nexus.x, G.nexus.y - 16, 'SHIELD BLOCK!', '#7cf4ff');
      spawnShockwave(G.nexus.x, G.nexus.y, 38, '#7cf4ff');
      return;
    }

    G.nexus.hp -= amount;
    G.nexus.hitFlash = 0.22;
    G.shake = Math.max(G.shake, Math.min(10, 3 + amount * 1.2));
    SFX.nexusHit(false);
    G.addFloatingText(G.nexus.x, G.nexus.y - 16, `-${amount}`, '#ff5860');
    destruction.spawnBurst(G.nexus.x, G.nexus.y, 10, ['#38d8f0', '#e6feff', '#ff6470'], 40, 110, 0.14, 0.35, 2);

    if (G.nexus.hp <= 0) {
      G.nexus.hp = 0;
      triggerNexusDeath();
    }
    updateSidebarHUD();
  }

  function triggerWallBreachNote() {
    G.breachNoteShown = true;
    G.mode = 'note';
    SFX.upgradeOpen();
    document.getElementById('noteModal').hidden = false;
  }

  function executeWallBreach() {
    document.getElementById('noteModal').hidden = true;
    G.breached = true;
    G.mode = 'playing';
    G.runBonusCoins += 5;
    SFX.wallBreach();
    G.shake = 12;

    // Physically shatter both breached wall segments into real tumbling Voronoi stone chunks!!
    destruction.shatterWallBlock(0, 148, WALL_T, 76, 125, 0);
    destruction.shatterWallBlock(376, 0, 66, WALL_T, -20, 120);
    destruction.stampScorch(18, 186, 26);
    destruction.stampScorch(409, 18, 26);

    rebuildWallsAndBackdrop();
    G.addFloatingText(ARENA_W * 0.5, 130, 'WALLS BREACHED! +5 COINS!', '#ffd65c');
    updateSidebarHUD();
  }

  function triggerNexusDeath() {
    if (G.mode === 'dying' || G.mode === 'gameover') return;
    G.mode = 'dying';
    G.deathTimer = 1.65;
    G.shake = 14;
    SFX.nexusExplode();

    // Shatter the Nexus crystal into giant Voronoi cyan shards!
    const lt = lighting.sampleSpriteLight(G.nexus.x, G.nexus.y);
    const nCanvas = Sprites.getNexusCanvas(G.nexus.form, 0, 0.1, lt);
    destruction.shatterSprite(nCanvas, G.nexus.x, G.nexus.y, 0, 0, 165, 14);
    spawnShockwave(G.nexus.x, G.nexus.y, 92, '#38e8ff');
    destruction.stampScorch(G.nexus.x, G.nexus.y, 32);

    // Spawn comedic "OH GOD!" popups (homage to original Scratch sprite `OH GOD`)
    G.ohGodPopups.length = 0;
    for (let i = 0; i < 8; i++) {
      G.ohGodPopups.push({
        x: 70 + Math.random() * (ARENA_W - 140),
        y: 65 + Math.random() * (ARENA_H - 130),
        text: OH_GOD_LINES[i % OH_GOD_LINES.length],
        delay: i * 0.14,
        life: 0.72,
      });
    }

    // Calculate earned Coins
    const baseWaveCoins = Math.max(1, Math.round(G.wave * 0.42 + G.killCount / 45));
    G.pendingCoins = Math.max(1, Math.round(baseWaveCoins * G.stats.coinMul) + G.runBonusCoins);

    if (G.wave > save.bestWave) save.bestWave = G.wave;
    save.runs++;
    save.coins += G.pendingCoins;
    writeSave();
    updateSidebarHUD();
  }

  // =========================================================================
  // UPGRADE SPAGHETTI DRAFT SYSTEM
  // =========================================================================
  function getAvailableUpgrades() {
    const hasT1 = ownsHeavy('dream_stars');
    const hasT2 = ownsHeavy('incredible_feat');
    return UPGRADES.filter((u) => {
      if (u.tier === 1 && !hasT1) return false;
      if (u.tier === 2 && !hasT2) return false;
      // Don't repeat strictly one-time boolean upgrades (except stackables)
      const oneTime = new Set(['behemoth', 'nexus_follower', 'barracks', 'scarecrew', 'unpossible', 'the_future', 'sentry', 'roulette', 'beam', 'flamethrower', 'prism_split', 'shockwave_dash', 'overclock_core', 'cryo_rounds']);
      if (oneTime.has(u.id) && G.boughtCounts[u.id] > 0) return false;
      return true;
    });
  }

  function rollCardModifier() {
    if (G.wave < 4) return null;
    if (Math.random() > 0.28) return null;
    const r = Math.random();
    if (r < 0.34) return { id: 'double', label: '★ DOUBLE', cls: 'mod-double', tip: 'Activates this upgrade TWICE!' };
    if (r < 0.60) return { id: 'hp', label: '♥ +5 HP', cls: 'mod-hp', tip: 'Bonus +5 Nexus HP!' };
    if (r < 0.84) return { id: 'cursed', label: '☠ CURSED', cls: 'mod-cursed', tip: '+25% swarm danger, +3 Bonus Coins!' };
    return { id: 'more', label: '⚡ MORE!', cls: 'mod-more', tip: 'Immediately opens ANOTHER draft!' };
  }

  function openUpgradeDraft(isReroll = false) {
    G.mode = 'upgrade';
    if (!isReroll) {
      G.rerollsLeft = ownsHeavy('tactical_reroll') ? 1 : 0;
    }

    const pool = getAvailableUpgrades();
    const chosen = [];
    const copy = pool.slice();
    for (let i = 0; i < 3; i++) {
      if (copy.length === 0) break;
      const idx = Math.floor(Math.random() * copy.length);
      const upg = copy.splice(idx, 1)[0];
      chosen.push({ upg, mod: rollCardModifier() });
    }
    if (chosen.length === 0) {
      // Fallback: Witch's Curse & Care Package
      chosen.push({ upg: UPGRADES.find((u) => u.id === 'care_package'), mod: null });
      chosen.push({ upg: UPGRADES.find((u) => u.id === 'witch_curse'), mod: null });
    }

    G.draftChoices = chosen;
    SFX.upgradeOpen();
    renderUpgradeModal();
  }

  function pickUpgradeChoice(idx) {
    const choice = G.draftChoices[idx];
    if (!choice) return;
    const { upg, mod } = choice;

    const times = (mod && mod.id === 'double' ? 2 : 1) * G.nextUpgradeMultiplier;
    const isDouble = times >= 2;
    G.nextUpgradeMultiplier = 1;

    for (let t = 0; t < times; t++) {
      upg.apply(G, isDouble && t === 0);
    }

    // Clamp extreme stats for rock-solid 60 FPS
    G.stats.shotInterval = Math.max(0.048, Math.min(2.2, G.stats.shotInterval));
    G.stats.shotCount = Math.max(1, Math.min(26, Math.round(G.stats.shotCount)));
    G.stats.shotSpeed = Math.max(70, Math.min(680, G.stats.shotSpeed));
    G.stats.moveSpeed = Math.max(0, Math.min(260, G.stats.moveSpeed));
    G.stats.bulletSize = Math.max(0.45, Math.min(3.5, G.stats.bulletSize));
    G.stats.shotDamage = Math.max(1, Math.min(18, G.stats.shotDamage));

    // Apply card modifier extras
    if (mod) {
      if (mod.id === 'hp') {
        G.nexus.hp += 5;
        G.nexus.maxHp = Math.max(G.nexus.maxHp, G.nexus.hp);
      } else if (mod.id === 'cursed') {
        G.evilFactor += 0.25;
        G.runBonusCoins += 3;
      } else if (mod.id === 'more') {
        G.pendingDrafts++;
      }
    }

    // Track in build stack & codex
    G.boughtCounts[upg.id] = (G.boughtCounts[upg.id] || 0) + times;
    const existing = G.boughtUpgrades.find((b) => b.id === upg.id);
    if (existing) existing.count += times;
    else G.boughtUpgrades.push({ id: upg.id, count: times });
    markUpgradeSeen(upg.id);

    SFX.upgradePick(isDouble);
    G.addFloatingText(G.tank.x, G.tank.y - 20, `${upg.name}${isDouble ? ' ×2!' : '!'}`, '#ffd65c');

    if (G.pendingDrafts > 0) {
      G.pendingDrafts--;
      openUpgradeDraft(false);
    } else {
      document.getElementById('upgradeModal').hidden = true;
      G.mode = 'playing';
      // Check 1000+ HP Secret Wall Breach!
      if (G.nexus.hp >= 1000 && !G.breachNoteShown) {
        triggerWallBreachNote();
      }
    }
    updateSidebarHUD();
  }

  // =========================================================================
  // MAIN SIMULATION STEP (Fixed 60Hz safe delta)
  // =========================================================================
  function update(dt) {
    G.time += dt;
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 24);
    if (G.bossBannerTimer > 0) G.bossBannerTimer = Math.max(0, G.bossBannerTimer - dt);

    // Update cheerleaders (playable on Main Menu!)
    for (let i = G.cheerleaders.length - 1; i >= 0; i--) {
      const ch = G.cheerleaders[i];
      ch.x += ch.vx * dt;
      ch.y += ch.vy * dt;
      ch.vy += 320 * dt;
      ch.rot += ch.omega * dt;
      if (ch.y > ARENA_H + 30) G.cheerleaders.splice(i, 1);
    }

    if (G.mode === 'menu') {
      updateMenuDemo(dt);
      destruction.update(dt, G.walls);
      return;
    }

    if (G.mode === 'dying') {
      G.deathTimer -= dt;
      destruction.update(dt, G.walls);
      for (let i = G.shockwaves.length - 1; i >= 0; i--) {
        const sw = G.shockwaves[i];
        sw.life -= dt;
        sw.r = sw.maxR * (1 - sw.life / sw.maxLife);
        if (sw.life <= 0) G.shockwaves.splice(i, 1);
      }
      for (const p of G.ohGodPopups) {
        if (p.delay > 0) p.delay -= dt;
        else p.life -= dt;
      }
      if (G.deathTimer <= 0) {
        G.mode = 'gameover';
        showGameOverModal();
      }
      return;
    }

    if (G.mode !== 'playing') return;

    // 1000+ HP Secret Wall Breach check during live gameplay too!
    if (G.nexus.hp >= 1000 && !G.breachNoteShown) {
      triggerWallBreachNote();
      return;
    }

    // Combo & Overdrive timers
    if (G.comboTimer > 0) {
      G.comboTimer -= dt;
      if (G.comboTimer <= 0) G.combo = 0;
    }
    if (G.overdriveTimer > 0) G.overdriveTimer = Math.max(0, G.overdriveTimer - dt);

    // Smooth boss atmosphere dimming
    const hasBoss = G.enemies.some((e) => e.isBoss);
    const targetDark = hasBoss || G.breached ? 1 : 0;
    G.bossDarken += (targetDark - G.bossDarken) * Math.min(1, dt * 2.5);

    // 1. Wave Spawning & Countdown
    if (G.waveActive) {
      if (G.spawnQueue.length > 0) {
        G.spawnTimer -= dt;
        if (G.spawnTimer <= 0) {
          const nextType = G.spawnQueue.shift();
          spawnEnemy(nextType);
          G.spawnTimer = Math.max(0.06, 0.24 - G.wave * 0.004);
        }
      } else if (G.enemies.length === 0) {
        // Wave Cleared!
        G.waveActive = false;
        G.waveTimer = G.breached ? 7 : 12;
        G.addFloatingText(ARENA_W * 0.5, 118, `WAVE ${G.wave} CLEARED!`, '#62f296');
        // Upgrade draft roll (78% base, 100% with The Apprentice!)
        if (hasHeavy('apprentice') || Math.random() < 0.78) {
          openUpgradeDraft(false);
          return;
        }
      }
    } else {
      G.waveTimer -= dt;
      if (G.waveTimer <= 0) {
        startNextWave();
      }
    }

    // 2. Rebuild Spatial Hash Grid for O(1) enemy lookups
    enemyGrid.clear();
    for (let i = 0; i < G.enemies.length; i++) {
      const e = G.enemies[i];
      enemyGrid.insert(e, e.x, e.y, e.r);
    }

    // 3. Player Tank Movement, Dash, Aiming & Firing
    updateTank(dt);

    // 4. Nexus rotation, hover follow, Nexus Guns, Tesla Nexus
    updateNexus(dt);

    // 5. Drones (Akimbo, Valkyrie, Bunker Turrets)
    updateDrones(dt);

    // 6. Gravity Wells, Bullets, Mines, Beams, Lightning, Shockwaves
    updateProjectilesAndPowers(dt);

    // 7. Friendly Minions (Nicy, NicyTank, Skeletons)
    updateMinions(dt);

    // 8. Enemies & Bosses AI
    updateEnemies(dt);

    // 9. Pickups (Medkits & Coins)
    updatePickups(dt);

    // 10. Voronoi Shards & Particles
    destruction.update(dt, G.walls);

    // 11. Floating texts
    for (let i = G.floatingTexts.length - 1; i >= 0; i--) {
      const ft = G.floatingTexts[i];
      ft.y -= 24 * dt;
      ft.life -= dt;
      if (ft.life <= 0) G.floatingTexts.splice(i, 1);
    }

    updateSidebarHUD();
  }

  function updateMenuDemo(dt) {
    // Autonomous lively demo battle behind the Main Menu!
    G.nexus.rot += dt * 1.4;
    const t = G.tank;
    t.recoil = Math.max(0, t.recoil - dt * 18);
    t.muzzleFlash = Math.max(0, t.muzzleFlash - dt);

    // Orbit gently in courtyard
    const targetX = ARENA_W * 0.5 + Math.cos(G.time * 0.7) * 95;
    const targetY = 205 + Math.sin(G.time * 1.1) * 44;
    const dx = targetX - t.x;
    const dy = targetY - t.y;
    t.x += dx * dt * 2.2;
    t.y += dy * dt * 2.2;
    t.hullAngle = Math.atan2(dy, dx);
    t.treadPhase += dt * 14;

    // Keep 5 wandering goofy blobs on the menu floor
    if (G.enemies.length < 5 && Math.random() < dt * 1.4) {
      const types = ['mini', 'hater', 'speeder', 'painter', 'feeder'];
      spawnEnemy(types[Math.floor(Math.random() * types.length)]);
    }

    // Aim at closest demo enemy and shoot!
    let nearest = null;
    let bestD = 999;
    for (const e of G.enemies) {
      e.age += dt;
      const a = Math.atan2(G.nexus.y - e.y, G.nexus.x - e.x);
      e.x += Math.cos(a) * e.speed * 0.45 * dt;
      e.y += Math.sin(a) * e.speed * 0.45 * dt;
      if (Math.hypot(e.x - G.nexus.x, e.y - G.nexus.y) < 34) {
        e.y = ARENA_H - 16;
      }
      const d = Math.hypot(e.x - t.x, e.y - t.y);
      if (d < bestD) { bestD = d; nearest = e; }
    }
    if (nearest) {
      t.turretAngle = Math.atan2(nearest.y - t.y, nearest.x - t.x);
      t.fireCd -= dt;
      if (t.fireCd <= 0) {
        t.fireCd = 0.55;
        t.recoil = 3.5;
        t.muzzleFlash = 0.08;
        spawnBullet({
          x: t.x + Math.cos(t.turretAngle) * 15,
          y: t.y + Math.sin(t.turretAngle) * 15,
          angle: t.turretAngle,
          speed: 230,
          r: 3.5,
          dmg: 2,
          kind: 'normal',
          life: 1.5,
        });
      }
    }

    for (let i = G.bullets.length - 1; i >= 0; i--) {
      const b = G.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || pointHitsWall(b.x, b.y, 2)) {
        G.bullets.splice(i, 1);
        continue;
      }
      for (let j = G.enemies.length - 1; j >= 0; j--) {
        const e = G.enemies[j];
        if (Math.hypot(e.x - b.x, e.y - b.y) <= e.r + b.r) {
          const lt = lighting.sampleSpriteLight(e.x, e.y);
          destruction.shatterSprite(Sprites.getEnemyCanvas(e.type, 0, lt), e.x, e.y, b.vx * 0.3, b.vy * 0.3, 75, 4);
          G.enemies.splice(j, 1);
          G.bullets.splice(i, 1);
          break;
        }
      }
    }
  }

  function updateTank(dt) {
    const t = G.tank;
    t.recoil = Math.max(0, t.recoil - dt * 20);
    t.muzzleFlash = Math.max(0, t.muzzleFlash - dt);
    if (t.dashCd > 0) t.dashCd = Math.max(0, t.dashCd - dt);
    if (t.chillTimer > 0) t.chillTimer = Math.max(0, t.chillTimer - dt);

    let mx = 0;
    let my = 0;
    if (keys['KeyW'] || keys['ArrowUp']) my -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) my += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) mx += 1;

    if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my);
      mx /= len;
      my /= len;
      t.dashDirX = mx;
      t.dashDirY = my;
    }

    // Dash burst
    let speed = G.stats.moveSpeed * (t.chillTimer > 0 ? 0.55 : 1);
    if (G.overdriveTimer > 0) speed *= 1.25;

    if (t.dashTimer > 0) {
      t.dashTimer -= dt;
      const dashSpd = hasHeavy('overdrive_thrusters') ? 355 : 295;
      t.vx = t.dashDirX * dashSpd;
      t.vy = t.dashDirY * dashSpd;
      if (Math.random() < 0.65) {
        destruction.spawnBurst(t.x, t.y, 1, ['#f6c858', '#78f0ff', '#a8b0c8'], 10, 40, 0.1, 0.22, 2);
      }
    } else {
      t.vx = mx * speed;
      t.vy = my * speed;
    }

    const prevX = t.x;
    const prevY = t.y;
    t.x += t.vx * dt;
    t.y += t.vy * dt;

    const tankR = G.flags.behemoth ? 15 : 10.5;
    resolveCircleWalls(t, tankR);

    // Collide with Nexus unless Nexus Follower is active
    if (!G.nexus.mobile) {
      const nr = getNexusRadius() + tankR;
      const ndx = t.x - G.nexus.x;
      const ndy = t.y - G.nexus.y;
      const nd = Math.hypot(ndx, ndy);
      if (nd < nr && nd > 0.01) {
        t.x = G.nexus.x + (ndx / nd) * nr;
        t.y = G.nexus.y + (ndy / nd) * nr;
      }
    }

    // Smooth hull angle & persistent tread marks
    const moved = Math.hypot(t.x - prevX, t.y - prevY);
    if (moved > 0.15) {
      const desired = Math.atan2(t.y - prevY, t.x - prevX);
      let diff = desired - t.hullAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      t.hullAngle += diff * Math.min(1, dt * 16);
      t.treadPhase += moved * 0.45;
      t.treadAccum += moved;
      if (t.treadAccum >= 5) {
        t.treadAccum = 0;
        destruction.stampTread(t.x, t.y, t.hullAngle, G.flags.behemoth);
      }
    }

    // Aim turret at cursor
    t.turretAngle = Math.atan2(mouse.y - t.y, mouse.x - t.x);

    // Shooting & Charge Shot handling
    const effectiveInterval = G.overdriveTimer > 0 ? G.stats.shotInterval * 0.5 : G.stats.shotInterval;
    if (t.fireCd > 0) t.fireCd -= dt;

    if (G.flags.charge) {
      if (mouse.down && t.fireCd <= 0) {
        t.charging = true;
        t.chargeLevel = Math.min(G.flags.chargeMax || 2.5, t.chargeLevel + dt * 2.0);
      } else if (t.charging && !mouse.down) {
        firePlayerVolley(t.chargeLevel);
        t.charging = false;
        t.chargeLevel = 1;
        t.fireCd = effectiveInterval;
      }
    } else if (mouse.down && t.fireCd <= 0) {
      firePlayerVolley(1);
      t.fireCd = effectiveInterval;
    }

    // Tank Ramming (kills Mini, Bug, Superbug, Junior, or ANYTHING with Behemoth / active Dash!)
    const canCrushAll = G.flags.behemoth || t.dashTimer > 0;
    enemyGrid.query(t.x, t.y, tankR + 24, (e) => {
      if (e.hp <= 0) return;
      const d = Math.hypot(e.x - t.x, e.y - t.y);
      if (d <= tankR + e.r) {
        if (e.type === 'frostmite') {
          t.chillTimer = 1.6;
        }
        if (canCrushAll || e.type === 'mini' || e.type === 'junior' || e.type === 'bug' || e.type === 'superbug' || e.type === 'smaller') {
          const ramDmg = e.isBoss ? (G.flags.behemoth ? 6 : 2) : 99;
          if (!e.isBoss || t.dashTimer > 0 || G.flags.behemoth) {
            damageEnemy(e, ramDmg, 'ram', t.vx * 1.4, t.vy * 1.4);
          }
          if (e.isBoss && e.hp > 0) {
            // Bounce off boss hull cleanly
            const ang = Math.atan2(t.y - e.y, t.x - e.x);
            t.x += Math.cos(ang) * 14;
            t.y += Math.sin(ang) * 14;
          }
        } else if (e.type === 'eye') {
          // The Eye nudges your tank slightly!
          const ang = Math.atan2(t.y - e.y, t.x - e.x);
          t.x += Math.cos(ang) * 4;
          t.y += Math.sin(ang) * 4;
        }
      }
    });

    // The Future: Crackling Cyan Laser-Shield Blade in front of barrel!
    if (G.flags.laserShield) {
      const sx = t.x + Math.cos(t.turretAngle) * 24;
      const sy = t.y + Math.sin(t.turretAngle) * 24;
      enemyGrid.query(sx, sy, 28, (e) => {
        if (e.hp <= 0) return;
        if (Math.hypot(e.x - sx, e.y - sy) <= e.r + 14) {
          damageEnemy(e, e.isBoss ? 18 * dt : 99, 'laserShield', Math.cos(t.turretAngle) * 80, Math.sin(t.turretAngle) * 80);
          if (t.shieldHitTimer <= 0) {
            t.shieldHitTimer = 0.08;
            destruction.spawnBurst(e.x, e.y, 4, ['#e6feff', '#38e8ff'], 40, 100, 0.08, 0.18, 2);
          }
        }
      });
      if (t.shieldHitTimer > 0) t.shieldHitTimer -= dt;
    }

    // Orbital Sawblades shredding enemies around your tank!
    if (G.stats.sawCount > 0) {
      const orbitR = G.flags.behemoth ? 34 : 26;
      for (let i = 0; i < G.stats.sawCount; i++) {
        const a = G.time * 4.2 + (i / G.stats.sawCount) * Math.PI * 2;
        const sx = t.x + Math.cos(a) * orbitR;
        const sy = t.y + Math.sin(a) * orbitR;
        enemyGrid.query(sx, sy, 18, (e) => {
          if (e.hp <= 0) return;
          if (Math.hypot(e.x - sx, e.y - sy) <= e.r + 7) {
            damageEnemy(e, e.isBoss ? 14 * dt : 4, 'saw', -Math.sin(a) * 90, Math.cos(a) * 90);
          }
        });
      }
    }
  }

  function triggerDash() {
    if (G.mode !== 'playing') return;
    const t = G.tank;
    if (t.dashCd > 0) return;
    t.dashTimer = 0.16;
    t.dashCd = G.stats.dashCooldown;
    SFX.dash();
    destruction.spawnBurst(t.x, t.y, 8, ['#f6c858', '#fff4cc', '#78f0ff'], 35, 110, 0.12, 0.28, 2);

    if (G.flags.shockwaveDash) {
      triggerExplosion(t.x, t.y, 65, Math.max(3, G.stats.shotDamage * 2.2), false);
    }
  }

  function triggerTeleport() {
    if (G.mode !== 'playing' || !G.flags.teleport) return;
    const t = G.tank;
    const oldX = t.x;
    const oldY = t.y;
    const tx = Math.max(WALL_T + 12, Math.min(ARENA_W - WALL_T - 12, mouse.x));
    const ty = Math.max(WALL_T + 12, Math.min(ARENA_H - WALL_T - 12, mouse.y));
    t.x = tx;
    t.y = ty;
    resolveCircleWalls(t, G.flags.behemoth ? 15 : 10.5);
    G.lightningArcs.push({ x0: oldX, y0: oldY, x1: t.x, y1: t.y, life: 0.22, maxLife: 0.22 });
    spawnShockwave(t.x, t.y, 38, '#58f0ff');
    SFX.teleport();
    // Stun/damage foes right at blink arrival
    enemyGrid.query(t.x, t.y, 40, (e) => {
      if (e.hp > 0 && Math.hypot(e.x - t.x, e.y - t.y) <= 38 + e.r) {
        damageEnemy(e, Math.max(2, G.stats.shotDamage), 'lightning', 0, 0);
      }
    });
  }

  function updateNexus(dt) {
    const n = G.nexus;
    n.rot += dt * (n.hp < 5 ? 3.2 : 1.7);
    if (n.hitFlash > 0) n.hitFlash = Math.max(0, n.hitFlash - dt);

    // Nexus Follower hovers smoothly behind your Tank!
    if (n.mobile) {
      const targetX = G.tank.x - Math.cos(G.tank.hullAngle) * 26;
      const targetY = G.tank.y - Math.sin(G.tank.hullAngle) * 26;
      n.x += (targetX - n.x) * Math.min(1, dt * 2.6);
      n.y += (targetY - n.y) * Math.min(1, dt * 2.6);
      resolveCircleWalls(n, getNexusRadius());
    }

    // Sweeping Nexus Gun(s)!
    if (n.gunCount > 0) {
      n.gunAngle1 += n.gunDir1 * dt * 1.9;
      if (n.gunAngle1 > Math.PI * 0.85) n.gunDir1 = -1;
      if (n.gunAngle1 < Math.PI * 0.15) n.gunDir1 = 1;

      if (n.gunCount >= 2) {
        n.gunAngle2 += n.gunDir2 * dt * 1.9;
        if (n.gunAngle2 > Math.PI * 0.85) n.gunDir2 = -1;
        if (n.gunAngle2 < Math.PI * 0.15) n.gunDir2 = 1;
      }

      n.gunCd -= dt;
      if (n.gunCd <= 0 && G.enemies.length > 0) {
        n.gunCd = Math.max(0.12, G.stats.shotInterval * 1.15);
        const volley = Math.min(6, Math.max(1, Math.ceil(G.stats.shotCount * 0.6)));
        const fireFrom = (ox, ang) => {
          for (let i = 0; i < volley; i++) {
            const sp = volley > 1 ? (Math.random() - 0.5) * 0.35 : 0;
            spawnBullet({
              x: n.x + ox + Math.cos(ang) * 10,
              y: n.y + Math.sin(ang) * 10,
              angle: ang + sp,
              speed: Math.min(540, G.stats.shotSpeed),
              r: Math.max(2.5, Math.min(10, 3.2 * G.stats.bulletSize)),
              dmg: G.stats.shotDamage,
              kind: G.flags.ceramic ? 'ceramic' : 'nexus',
              life: 2.2,
              pierce: G.flags.piercing,
              bounces: G.stats.bounces,
              ceramicDepth: G.flags.ceramic ? 1 : 0,
            });
          }
        };
        if (n.gunCount === 1) {
          fireFrom(0, n.gunAngle1);
        } else {
          fireFrom(-9, n.gunAngle1);
          fireFrom(9, n.gunAngle2);
        }
        SFX.nexusShot();
      }
    }

    // Tesla Nexus auto-zap!
    if (n.teslaLevel > 0) {
      n.teslaCd -= dt;
      if (n.teslaCd <= 0) {
        let best = null;
        let bestD = 122 + n.teslaLevel * 14;
        enemyGrid.query(n.x, n.y, bestD, (e) => {
          if (e.hp <= 0) return;
          const d = Math.hypot(e.x - n.x, e.y - n.y);
          if (d < bestD) { bestD = d; best = e; }
        });
        if (best) {
          n.teslaCd = Math.max(0.32, 0.92 - n.teslaLevel * 0.16);
          G.lightningArcs.push({ x0: n.x, y0: n.y, x1: best.x, y1: best.y, life: 0.18, maxLife: 0.18 });
          damageEnemy(best, G.stats.shotDamage * 1.4, 'lightning', 0, 0);
          triggerChainLightning(best, G.stats.shotDamage, Math.min(4, n.teslaLevel + 1));
        } else {
          n.teslaCd = 0.15;
        }
      }
    }
  }

  function updateDrones(dt) {
    for (let i = 0; i < G.drones.length; i++) {
      const d = G.drones[i];
      d.fireCd -= dt;

      if (d.kind === 'akimbo') {
        const orbitA = G.time * 1.7 + d.orbitOffset;
        const tx = G.tank.x + Math.cos(orbitA) * 24;
        const ty = G.tank.y + Math.sin(orbitA) * 24;
        d.x += (tx - d.x) * Math.min(1, dt * 6);
        d.y += (ty - d.y) * Math.min(1, dt * 6);
        d.angle = Math.atan2(mouse.y - d.y, mouse.x - d.x);

        if (mouse.down && d.fireCd <= 0) {
          d.fireCd = Math.max(0.11, G.stats.shotInterval * 1.25);
          const shots = Math.min(5, Math.max(1, Math.ceil(G.stats.shotCount * 0.5)));
          for (let s = 0; s < shots; s++) {
            spawnBullet({
              x: d.x + Math.cos(d.angle) * 9,
              y: d.y + Math.sin(d.angle) * 9,
              angle: d.angle + (shots > 1 ? (Math.random() - 0.5) * 0.3 : 0),
              speed: Math.min(560, G.stats.shotSpeed),
              r: Math.max(2.2, Math.min(9, 2.8 * G.stats.bulletSize)),
              dmg: Math.max(1, G.stats.shotDamage * 0.85),
              kind: G.flags.ceramic ? 'ceramic' : 'normal',
              life: 2.0,
              pierce: G.flags.piercing,
              bounces: G.stats.bounces,
              ceramicDepth: G.flags.ceramic ? 1 : 0,
            });
          }
          SFX.akimboShot();
        }
      } else {
        // Valkyrie or Bunker Turret — auto-targets nearest enemy!
        if (d.kind === 'valkyrie') {
          d.orbitPhase += dt * 1.45;
          const tx = G.nexus.x + Math.cos(d.orbitPhase) * 44;
          const ty = G.nexus.y + Math.sin(d.orbitPhase) * 34;
          d.x += (tx - d.x) * Math.min(1, dt * 6);
          d.y += (ty - d.y) * Math.min(1, dt * 6);
        }

        let target = null;
        let bestD = d.kind === 'bunker' ? 195 : 230;
        for (let k = 0; k < G.enemies.length; k++) {
          const e = G.enemies[k];
          const dist = Math.hypot(e.x - d.x, e.y - d.y);
          if (dist < bestD) { bestD = dist; target = e; }
        }
        if (target) {
          d.angle = Math.atan2(target.y - d.y, target.x - d.x);
          if (d.fireCd <= 0) {
            d.fireCd = d.kind === 'bunker' ? 0.36 : 0.44;
            spawnBullet({
              x: d.x + Math.cos(d.angle) * 10,
              y: d.y + Math.sin(d.angle) * 10,
              angle: d.angle,
              speed: 310,
              r: 2.8,
              dmg: Math.max(1, G.stats.shotDamage * 0.9),
              kind: d.kind === 'valkyrie' ? 'nexus' : 'normal',
              life: 1.6,
              pierce: G.flags.piercing,
              bounces: G.stats.bounces > 0 ? 1 : 0,
            });
            SFX.akimboShot();
          }
        }
      }
    }
  }

  function updateProjectilesAndPowers(dt) {
    // 1. Gravity Wells pull enemies away from Nexus!
    for (let i = G.gravityWells.length - 1; i >= 0; i--) {
      const gw = G.gravityWells[i];
      gw.life -= dt;
      if (gw.life <= 0) {
        G.gravityWells.splice(i, 1);
        continue;
      }
      enemyGrid.query(gw.x, gw.y, gw.r, (e) => {
        if (e.hp <= 0 || e.isBoss) return;
        const dx = gw.x - e.x;
        const dy = gw.y - e.y;
        const d = Math.hypot(dx, dy);
        if (d > 4 && d < gw.r) {
          const pull = (1 - d / gw.r) * gw.power * dt;
          e.x += (dx / d) * pull;
          e.y += (dy / d) * pull;
        }
      });
    }

    // 2. Bullets
    const mineCap = Math.min(28, G.stats.shotCount + G.stats.mineCapBonus);
    for (let i = G.bullets.length - 1; i >= 0; i--) {
      const b = G.bullets[i];
      b.age += dt;
      b.life -= dt;

      // Mining Trip converts flying shots into floor mines!
      if (b.canMine && b.age > 0.55 && G.mines.length < mineCap) {
        G.mines.push({ x: b.x, y: b.y, r: 6, life: 22, blink: 0, dmg: Math.max(2, G.stats.shotDamage * 1.8) });
        SFX.mineArm();
        G.bullets.splice(i, 1);
        continue;
      }

      // Prism Split mid-flight refraction!
      if (b.canSplit && !b.splitDone && b.age > 0.24) {
        b.splitDone = true;
        const baseA = Math.atan2(b.vy, b.vx);
        for (const off of [-0.26, 0.26]) {
          spawnBullet({
            x: b.x, y: b.y,
            angle: baseA + off,
            speed: b.speed,
            r: Math.max(2, b.r * 0.78),
            dmg: b.dmg * 0.75,
            kind: b.kind === 'normal' ? 'nexus' : b.kind,
            life: b.life * 0.85,
            pierce: b.pierce,
            bounces: b.bounces,
            ceramicDepth: b.ceramicDepth,
          });
        }
      }

      // Homing / Ricochet Magnet steering
      if (G.stats.homingStrength > 0 && b.kind !== 'flame') {
        let best = null;
        let bestD = 110;
        enemyGrid.query(b.x, b.y, 110, (e) => {
          if (e.hp <= 0 || b.hitIds.has(e)) return;
          const d = Math.hypot(e.x - b.x, e.y - b.y);
          if (d < bestD) { bestD = d; best = e; }
        });
        if (best) {
          const curA = Math.atan2(b.vy, b.vx);
          const desA = Math.atan2(best.y - b.y, best.x - b.x);
          let diff = desA - curA;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const newA = curA + Math.max(-G.stats.homingStrength * dt, Math.min(G.stats.homingStrength * dt, diff));
          b.vx = Math.cos(newA) * b.speed;
          b.vy = Math.sin(newA) * b.speed;
        }
      }

      const nextX = b.x + b.vx * dt;
      const nextY = b.y + b.vy * dt;

      // Wall bounce / impact
      const wallHit = pointHitsWall(nextX, nextY, Math.min(4, b.r * 0.6));
      if (wallHit) {
        if (b.bounces > 0 && wallHit !== 'edge') {
          b.bounces--;
          const hitX = pointHitsWall(nextX, b.y, Math.min(4, b.r * 0.6));
          const hitY = pointHitsWall(b.x, nextY, Math.min(4, b.r * 0.6));
          if (hitX) b.vx = -b.vx;
          if (hitY) b.vy = -b.vy;
          if (!hitX && !hitY) { b.vx = -b.vx; b.vy = -b.vy; }
          SFX.bounce();
          destruction.spawnBurst(b.x, b.y, 3, ['#ffd65c', '#fff6d0'], 35, 85, 0.08, 0.16, 1);
        } else {
          if (b.ceramicDepth > 0) triggerCeramicShatter(b.x, b.y, b.ceramicDepth);
          if (G.flags.explosive && b.kind !== 'flame') triggerExplosion(b.x, b.y, 26 + G.stats.explosionRadius * 0.5, b.dmg, false);
          G.bullets.splice(i, 1);
          continue;
        }
      } else {
        b.x = nextX;
        b.y = nextY;
      }

      if (b.life <= 0) {
        G.bullets.splice(i, 1);
        continue;
      }

      // Enemy hit check via Spatial Hash Grid!
      let destroyed = false;
      enemyGrid.query(b.x, b.y, b.r + 24, (e) => {
        if (destroyed || e.hp <= 0 || b.hitIds.has(e)) return;
        const d = Math.hypot(e.x - b.x, e.y - b.y);
        if (d <= e.r + b.r) {
          b.hitIds.add(e);
          const src = b.kind === 'flame' ? 'flame' : b.kind === 'spike' ? 'spike' : b.kind === 'nexus' ? 'nexusBullet' : 'bullet';
          damageEnemy(e, b.dmg, src, b.vx * 0.35, b.vy * 0.35);

          if (G.stats.chainLightning > 0 && b.kind !== 'flame') {
            triggerChainLightning(e, b.dmg, G.stats.chainLightning);
          }
          if (b.ceramicDepth > 0) {
            triggerCeramicShatter(b.x, b.y, b.ceramicDepth);
          }
          if (G.flags.explosive && b.kind !== 'flame') {
            triggerExplosion(b.x, b.y, 24 + G.stats.explosionRadius * 0.5, b.dmg, false);
          }
          if (!b.pierce) {
            destroyed = true;
            return true;
          }
        }
      });

      if (destroyed) G.bullets.splice(i, 1);
    }

    // 3. Armed Proximity Landmines
    for (let i = G.mines.length - 1; i >= 0; i--) {
      const m = G.mines[i];
      m.life -= dt;
      m.blink += dt * 7;
      if (m.life <= 0) {
        G.mines.splice(i, 1);
        continue;
      }
      let tripped = false;
      enemyGrid.query(m.x, m.y, 20, (e) => {
        if (e.hp > 0 && Math.hypot(e.x - m.x, e.y - m.y) <= e.r + m.r + 4) {
          tripped = true;
          return true;
        }
      });
      if (tripped) {
        triggerExplosion(m.x, m.y, 46, m.dmg, false);
        G.mines.splice(i, 1);
      }
    }

    // 4. Visual transient beams, lightning arcs & shockwaves
    for (let i = G.beams.length - 1; i >= 0; i--) {
      G.beams[i].life -= dt;
      if (G.beams[i].life <= 0) G.beams.splice(i, 1);
    }
    for (let i = G.lightningArcs.length - 1; i >= 0; i--) {
      G.lightningArcs[i].life -= dt;
      if (G.lightningArcs[i].life <= 0) G.lightningArcs.splice(i, 1);
    }
    for (let i = G.shockwaves.length - 1; i >= 0; i--) {
      const sw = G.shockwaves[i];
      sw.life -= dt;
      sw.r = sw.maxR * (1 - sw.life / sw.maxLife);
      if (sw.life <= 0) G.shockwaves.splice(i, 1);
    }
  }

  function updateMinions(dt) {
    const speedMul = G.flags.homingMinions ? 1.35 : 1.0;
    for (let i = G.minions.length - 1; i >= 0; i--) {
      const m = G.minions[i];
      m.life -= dt;
      if (m.life <= 0) {
        G.minions.splice(i, 1);
        continue;
      }

      m.turnTimer -= dt;
      if (m.turnTimer <= 0) {
        m.turnTimer = 0.14;
        if (G.flags.homingMinions && G.enemies.length > 0) {
          // Scarecrew homing AI!
          let best = null;
          let bestD = 999;
          for (let k = 0; k < G.enemies.length; k++) {
            const e = G.enemies[k];
            const d = Math.hypot(e.x - m.x, e.y - m.y);
            if (d < bestD) { bestD = d; best = e; }
          }
          if (best) m.angle = Math.atan2(best.y - m.y, best.x - m.x);
        } else if (m.kind === 'nicy') {
          // Patrol near Nexus
          const distN = Math.hypot(m.x - G.nexus.x, m.y - G.nexus.y);
          if (distN > 78) m.angle = Math.atan2(G.nexus.y - m.y, G.nexus.x - m.x) + (Math.random() - 0.5) * 0.7;
          else m.angle += (Math.random() - 0.5) * 1.1;
        } else if (m.kind === 'skeleton' || m.kind === 'babySkeleton') {
          m.angle += (Math.random() - 0.5) * 1.6;
        } else {
          m.angle += (Math.random() - 0.5) * 0.28;
        }
      }

      const spd = (m.kind === 'nicyTank' ? 88 : 66) * speedMul;
      m.vx = Math.cos(m.angle) * spd;
      m.vy = Math.sin(m.angle) * spd;
      m.x += m.vx * dt;
      m.y += m.vy * dt;

      if (resolveCircleWalls(m, m.r)) {
        if (m.kind === 'nicyTank') {
          if (G.flags.ceramic) triggerCeramicShatter(m.x, m.y, 1);
          G.minions.splice(i, 1);
          continue;
        }
        m.angle += Math.PI + (Math.random() - 0.5) * 0.6;
      }

      let dead = false;
      enemyGrid.query(m.x, m.y, m.r + 22, (e) => {
        if (dead || e.hp <= 0) return;
        if (Math.hypot(e.x - m.x, e.y - m.y) <= e.r + m.r) {
          damageEnemy(e, e.isBoss ? 2 : 99, 'minion', m.vx * 0.6, m.vy * 0.6);
          if (m.kind === 'nicyTank' && G.flags.ceramic) triggerCeramicShatter(m.x, m.y, 1);
          if (m.kind === 'nicyTank' && G.flags.explosive) triggerExplosion(m.x, m.y, 34, Math.max(2, G.stats.shotDamage), false);
          m.hp--;
          if (m.hp <= 0) {
            if (m.kind === 'skeleton' && G.flags.ceramic) {
              for (let b = 0; b < 3; b++) spawnMinion('babySkeleton', m.x, m.y);
            }
            dead = true;
            return true;
          }
        }
      });
      if (dead) G.minions.splice(i, 1);
    }
  }

  function updateEnemies(dt) {
    const nx = G.nexus.x;
    const ny = G.nexus.y;
    const nRad = getNexusRadius();

    for (let i = G.enemies.length - 1; i >= 0; i--) {
      const e = G.enemies[i];
      e.age += dt;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.chillTimer > 0) e.chillTimer = Math.max(0, e.chillTimer - dt);
      if (e.dodgeCd > 0) e.dodgeCd = Math.max(0, e.dodgeCd - dt);

      // Flame DoT burning
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.burnTick += dt;
        if (e.burnTick >= 0.35) {
          e.burnTick = 0;
          destruction.spawnBurst(e.x, e.y - 4, 2, ['#ffa630', '#ffe884'], 10, 32, 0.1, 0.22, 2);
          damageEnemy(e, Math.max(0.8, G.stats.shotDamage * 0.55), 'flame', 0, 0);
          if (e.hp <= 0) continue;
        }
      }

      const spd = e.speed * (e.chillTimer > 0 ? 0.5 : 1.0);
      const distNexus = Math.hypot(nx - e.x, ny - e.y);

      // Painter leaves persistent neon-yellow pixel trail!
      if (e.type === 'painter') {
        e.paintCd -= dt;
        if (e.paintCd <= 0) {
          e.paintCd = 0.08;
          destruction.stampPaint(e.x, e.y, 3, '#f0e230');
        }
      }

      // Spawner & Hive Matriarch birth Juniors!
      if (e.type === 'spawner' || e.type === 'matriarch') {
        e.spawnCd -= dt;
        if (e.spawnCd <= 0 && G.enemies.length < 130) {
          e.spawnCd = e.type === 'matriarch' ? 2.4 : 3.2;
          const cnt = e.type === 'matriarch' ? 3 : 1;
          for (let s = 0; s < cnt; s++) {
            spawnEnemy(e.type === 'matriarch' && s === 0 ? 'bug' : 'junior', e.x + (Math.random() - 0.5) * 16, e.y + (Math.random() - 0.5) * 16);
          }
          destruction.spawnBurst(e.x, e.y, 5, ['#d686ba', '#f8c6e4'], 20, 60, 0.14, 0.28, 2);
        }
      }

      // Iron Juggernaut summons armored Bugs occasionally
      if (e.type === 'juggernaut') {
        e.spawnCd -= dt;
        if (e.spawnCd <= 0 && G.enemies.length < 120) {
          e.spawnCd = 4.0;
          spawnEnemy('bug', e.x - 16, e.y + 10);
          spawnEnemy('bug', e.x + 16, e.y + 10);
          G.shake = Math.max(G.shake, 3.5);
        }
      }

      // Prism Overlord teleports laterally across lanes!
      if (e.type === 'prism') {
        e.spawnCd -= dt;
        if (e.spawnCd <= 0) {
          e.spawnCd = 3.8;
          const ox = e.x;
          const oy = e.y;
          e.x = 70 + Math.random() * (ARENA_W - 140);
          e.y = Math.max(105, Math.min(275, e.y - 12));
          G.lightningArcs.push({ x0: ox, y0: oy, x1: e.x, y1: e.y, life: 0.24, maxLife: 0.24 });
          SFX.teleport();
        }
      }

      // Healer mends nearby allies with green pixel tether!
      if (e.type === 'healer') {
        e.healCd -= dt;
        if (e.healCd <= 0) {
          e.healCd = 1.5;
          enemyGrid.query(e.x, e.y, 82, (ally) => {
            if (ally !== e && ally.hp > 0 && ally.hp < ally.maxHp) {
              ally.hp = Math.min(ally.maxHp, ally.hp + 1);
              G.addFloatingText(ally.x, ally.y - 8, '+1', '#62f296');
            }
          });
        }
      }

      // Dodger sidesteps incoming bullets!
      if (e.type === 'dodger' && e.dodgeCd <= 0) {
        for (let bIdx = 0; bIdx < G.bullets.length; bIdx++) {
          const b = G.bullets[bIdx];
          if (Math.hypot(b.x - e.x, b.y - e.y) < 38) {
            const perp = Math.atan2(b.vy, b.vx) + (Math.random() < 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5);
            e.x += Math.cos(perp) * 18;
            e.y += Math.sin(perp) * 18;
            resolveCircleWalls(e, e.r);
            e.dodgeCd = 0.9;
            break;
          }
        }
      }

      // AI State Machine
      if (e.aiState === 'enter') {
        e.stateTimer -= dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (e.stateTimer <= 0) {
          e.aiState = (e.type === 'mini' || e.type === 'spawner') ? 'wander' : 'march';
          e.stateTimer = 0.7 + Math.random() * 0.9;
        }
      } else if (e.aiState === 'flank') {
        // Roundabout hugs outer fortress walls!
        const tx = e.side < 0 ? 40 : ARENA_W - 40;
        const ty = e.flankStage === 0 ? 310 : 62;
        const a = Math.atan2(ty - e.y, tx - e.x);
        e.x += Math.cos(a) * spd * dt;
        e.y += Math.sin(a) * spd * dt;
        e.angle = a;
        if (Math.hypot(tx - e.x, ty - e.y) < 22) {
          if (e.flankStage === 0) e.flankStage = 1;
          else e.aiState = 'march';
        }
      } else if (e.aiState === 'hide') {
        // Hider retreats to bottom corner for 5.5s then ambushes!
        const tx = e.side < 0 ? 44 : ARENA_W - 44;
        const ty = 314;
        const d = Math.hypot(tx - e.x, ty - e.y);
        if (d > 10) {
          const a = Math.atan2(ty - e.y, tx - e.x);
          e.x += Math.cos(a) * spd * dt;
          e.y += Math.sin(a) * spd * dt;
        } else {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) e.aiState = 'march';
        }
      } else if (e.aiState === 'yolo') {
        // Yolo hyper-bounces wildly off arena walls!
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (pointHitsWall(e.x + e.vx * dt, e.y, e.r)) e.vx = -e.vx;
        if (pointHitsWall(e.x, e.y + e.vy * dt, e.r)) e.vy = -e.vy;
        resolveCircleWalls(e, e.r);
      } else if (e.aiState === 'aim') {
        // Sniper / DerSpieler lock-on telegraph before lunge!
        e.stateTimer -= dt;
        e.angle = Math.atan2(ny - e.y, nx - e.x);
        if (e.stateTimer <= 0) {
          e.aiState = 'lunge';
          e.vx = Math.cos(e.angle) * (e.type === 'derspieler' ? 235 : 195);
          e.vy = Math.sin(e.angle) * (e.type === 'derspieler' ? 235 : 195);
          SFX.dash();
        }
      } else if (e.aiState === 'lunge') {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (resolveCircleWalls(e, e.r)) e.aiState = 'march';
      } else {
        // March / Wander toward Nexus (or Tank for The Eye!)
        const targetX = e.type === 'eye' ? G.tank.x : nx;
        const targetY = e.type === 'eye' ? G.tank.y : ny;
        let baseA = Math.atan2(targetY - e.y, targetX - e.x);

        // Sniper & DerSpieler initiate telegraphed lunge in range!
        if ((e.type === 'sniper' && distNexus < 112) || (e.type === 'derspieler' && distNexus < 145)) {
          e.aiState = 'aim';
          e.stateTimer = 0.75;
          continue;
        }

        if (e.aiState === 'wander') {
          e.stateTimer -= dt;
          baseA += Math.sin(e.age * 3.1 + i) * 0.9;
          if (e.stateTimer <= 0) e.aiState = 'march';
        } else if (e.type === 'flashlight' || e.type === 'speeder' || e.type === 'ninja') {
          baseA += Math.sin(e.age * 7.2 + i) * 0.55;
        } else {
          baseA += Math.sin(e.age * 2.4 + i) * 0.16;
        }

        e.angle = baseA;
        e.vx = Math.cos(baseA) * spd;
        e.vy = Math.sin(baseA) * spd;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (resolveCircleWalls(e, e.r) && e.type !== 'eye') {
          // Slide cleanly around interior barricades!
          const slideDir = e.x < ARENA_W * 0.5 ? -1 : 1;
          e.x += slideDir * spd * dt * 0.85;
        }
      }

      // Check Nexus arrival!
      if (e.type !== 'eye' && Math.hypot(e.x - nx, e.y - ny) <= nRad + e.r) {
        hitNexus(e.dmg, e);
        if (e.type === 'bomber') {
          destruction.stampScorch(e.x, e.y, 24);
          spawnShockwave(e.x, e.y, 44, '#ff6438');
        }
        G.enemies.splice(i, 1);
      }
    }
  }

  function updatePickups(dt) {
    const tankR = G.flags.behemoth ? 18 : 14;
    for (let i = G.pickups.length - 1; i >= 0; i--) {
      const p = G.pickups[i];
      p.life -= dt;
      p.bob += dt * 5;
      if (p.life <= 0) {
        G.pickups.splice(i, 1);
        continue;
      }
      const d = Math.hypot(G.tank.x - p.x, G.tank.y - p.y);
      // Gentle pickup magnet when close
      if (d < 46 && d > 1) {
        p.x += ((G.tank.x - p.x) / d) * 110 * dt;
        p.y += ((G.tank.y - p.y) / d) * 110 * dt;
      }
      if (d <= tankR + 8) {
        if (p.kind === 'heart') {
          G.nexus.hp += p.val;
          G.nexus.maxHp = Math.max(G.nexus.maxHp, G.nexus.hp);
          SFX.heal();
          G.addFloatingText(p.x, p.y - 8, `+${p.val} HP`, '#62f296');
        } else {
          G.runBonusCoins += p.val;
          SFX.coin(false);
          G.addFloatingText(p.x, p.y - 8, '+1 COIN', '#ffd65c');
        }
        G.pickups.splice(i, 1);
      }
    }
  }

  // =========================================================================
  // RENDERING PIPELINE (Pure Pixel Art + 4×4 Bayer Dynamic Lighting!)
  // =========================================================================
  function render() {
    ctx.imageSmoothingEnabled = false;

    // 1. Collect all dynamic light sources for this frame
    lighting.beginFrame(G.time);

    // Spinning Cyan Nexus light!
    if (G.mode !== 'dying' && G.mode !== 'gameover') {
      const nPulse = 1.0 + Math.sin(G.time * 4.2) * 0.1;
      const nRad = (G.nexus.form === 'giant' ? 148 : G.nexus.form === 'micro' ? 92 : 122) * nPulse;
      lighting.addLight(G.nexus.x, G.nexus.y, nRad, G.nexus.hitFlash > 0 ? 1.45 : 1.08, G.nexus.hp < 5 ? 'warm' : 'cool');
    }

    // Tank headlamp / muzzle flash / Overdrive / Laser-Shield lights
    if (G.tank.muzzleFlash > 0) {
      lighting.addLight(G.tank.x + Math.cos(G.tank.turretAngle) * 18, G.tank.y + Math.sin(G.tank.turretAngle) * 18, 78, 1.05, 'warm');
    }
    if (G.overdriveTimer > 0) {
      lighting.addLight(G.tank.x, G.tank.y, 92, 0.95, 'warm');
    }
    if (G.flags.laserShield && G.mode === 'playing') {
      lighting.addLight(G.tank.x + Math.cos(G.tank.turretAngle) * 24, G.tank.y + Math.sin(G.tank.turretAngle) * 24, 58, 0.72, 'cool');
    }

    // Glowing enemies, beams, flames, shockwaves, gravity wells
    for (let i = 0; i < G.enemies.length; i++) {
      const e = G.enemies[i];
      if (e.type === 'flashlight' || e.type === 'yolo') lighting.addLight(e.x, e.y, 58, 0.72, 'warm');
      else if (e.type === 'prism' || e.type === 'frostmite') lighting.addLight(e.x, e.y, 64, 0.65, 'cool');
      else if (e.burnTimer > 0) lighting.addLight(e.x, e.y, 44, 0.55, 'warm');
    }
    for (let i = 0; i < G.beams.length; i++) {
      const bm = G.beams[i];
      const mx = (bm.x0 + bm.x1) * 0.5;
      const my = (bm.y0 + bm.y1) * 0.5;
      lighting.addLight(mx, my, 110, 0.95, 'cool');
      lighting.addLight(bm.x1, bm.y1, 70, 0.85, 'warm');
    }
    for (let i = 0; i < G.shockwaves.length; i++) {
      const sw = G.shockwaves[i];
      lighting.addLight(sw.x, sw.y, sw.maxR * 1.5, 0.9 * (sw.life / sw.maxLife), sw.color.includes('ff') ? 'warm' : 'cool');
    }
    for (let i = 0; i < G.bullets.length; i++) {
      const b = G.bullets[i];
      if (b.kind === 'flame') lighting.addLight(b.x, b.y, 38, 0.45, 'warm');
    }

    ctx.save();
    if (G.shake > 0.2) {
      ctx.translate(
        Math.round((Math.random() - 0.5) * G.shake * 2),
        Math.round((Math.random() - 0.5) * G.shake * 2)
      );
    }

    // 2. Draw pre-baked masonry floor & normal-mapped amber fortress walls
    ctx.drawImage(backdropCanvas, 0, 0);

    // 3. Draw wall braziers (crisp flickering pixel fire)
    for (let i = 0; i < G.arena.torches.length; i++) {
      const tc = G.arena.torches[i];
      const f = ((Math.floor(G.time * 10) + i) & 1);
      ctx.fillStyle = '#24141a';
      ctx.fillRect(tc.x - 4, tc.y - 3, 8, 6);
      ctx.fillStyle = '#687490';
      ctx.fillRect(tc.x - 3, tc.y - 2, 6, 4);
      ctx.fillStyle = '#f06424';
      ctx.fillRect(tc.x - 2, tc.y - 4 - f, 4, 4);
      ctx.fillStyle = '#ffe878';
      ctx.fillRect(tc.x - 1, tc.y - 3 - f, 2, 2);
    }

    // 4. Draw permanent settled Voronoi shards, scorch craters, Painter splatters & treads (O(1) blit!)
    destruction.renderDecals(ctx);

    // 5. Gravity Wells (pixel vortex rings)
    for (const gw of G.gravityWells) {
      const cx = Math.round(gw.x);
      const cy = Math.round(gw.y);
      ctx.fillStyle = '#07030c';
      ctx.fillRect(cx - 5, cy - 5, 10, 10);
      ctx.fillStyle = '#7e3ac4';
      for (let a = 0; a < 12; a++) {
        const ang = G.time * 6 + (a / 12) * Math.PI * 2;
        const rad = 7 + ((a + Math.floor(G.time * 24)) % 14);
        ctx.fillRect(Math.round(cx + Math.cos(ang) * rad), Math.round(cy + Math.sin(ang) * rad), 2, 2);
      }
    }

    // 6. Armed Proximity Landmines
    for (const m of G.mines) {
      const lt = lighting.sampleSpriteLight(m.x, m.y);
      const mc = Sprites.getProjectileCanvas('mine', 4, lt);
      ctx.drawImage(mc, Math.round(m.x - mc.width * 0.5), Math.round(m.y - mc.height * 0.5));
      if (Math.sin(m.blink) > 0) {
        ctx.fillStyle = '#ff3838';
        ctx.fillRect(Math.round(m.x - 1), Math.round(m.y - 1), 2, 2);
      }
    }

    // 7. Pickups (Medkits & Spinning Coins)
    const coinFrame = Math.floor(G.time * 8) & 3;
    for (const p of G.pickups) {
      if (p.life < 3 && (Math.floor(G.time * 12) & 1) === 0) continue;
      const lt = lighting.sampleSpriteLight(p.x, p.y);
      const bobY = Math.round(Math.sin(p.bob) * 2);
      lighting.drawPixelShadow(ctx, p.x, p.y + 4, 4, 2, lt);
      const pc = Sprites.getPickupCanvas(p.kind, coinFrame, lt);
      ctx.drawImage(pc, Math.round(p.x - pc.width * 0.5), Math.round(p.y - pc.height * 0.5 + bobY));
    }

    // 8. Spinning Cyan Nexus Crystal + Aegis Shield + Nexus Guns
    if (G.mode !== 'dying' && G.mode !== 'gameover') {
      const n = G.nexus;
      const lt = lighting.sampleSpriteLight(n.x, n.y);
      const nRad = getNexusRadius();
      lighting.drawPixelShadow(ctx, n.x, n.y + 4, nRad * 0.85, nRad * 0.45, lt);

      const rotStep = Math.floor(((n.rot % (Math.PI * 0.5)) / (Math.PI * 0.5)) * 16) & 15;
      const nCanvas = Sprites.getNexusCanvas(n.form, rotStep, n.hp / Math.max(1, n.maxHp), lt);
      ctx.drawImage(nCanvas, Math.round(n.x - nCanvas.width * 0.5), Math.round(n.y - nCanvas.height * 0.5));

      // Aegis Crystal pixel hex-barrier rings!
      if (n.shields > 0) {
        const sr = nRad + 6;
        for (let s = 0; s < n.shields * 6; s++) {
          const a = G.time * 2.2 + (s / (n.shields * 6)) * Math.PI * 2;
          ctx.fillStyle = (s & 1) ? '#58f0ff' : '#e6feff';
          ctx.fillRect(Math.round(n.x + Math.cos(a) * sr), Math.round(n.y + Math.sin(a) * sr), 2, 2);
        }
      }

      // Mounted Sweeping Nexus Guns
      if (n.gunCount > 0) {
        const drawNG = (ox, ang) => {
          const gc = Sprites.getMiniTurretCanvas('nexus', lt, ang);
          ctx.save();
          ctx.translate(Math.round(n.x + ox), Math.round(n.y));
          ctx.rotate(ang);
          ctx.drawImage(gc, -7, -8);
          ctx.restore();
        };
        if (n.gunCount === 1) drawNG(0, n.gunAngle1);
        else { drawNG(-9, n.gunAngle1); drawNG(9, n.gunAngle2); }
      }
    }

    // 9. Friendly Minions (Nicy, NicyTank, Skeletons)
    for (const m of G.minions) {
      const lt = lighting.sampleSpriteLight(m.x, m.y);
      lighting.drawPixelShadow(ctx, m.x, m.y + 2, m.r, m.r * 0.5, lt);
      const mc = Sprites.getMinionCanvas(m.kind, lt);
      ctx.drawImage(mc, Math.round(m.x - mc.width * 0.5), Math.round(m.y - mc.height * 0.5));
    }

    // 10. Enemies & Bosses (Normal-Mapped + Sniper Sightlines + Boss HP Bars!)
    for (const e of G.enemies) {
      const lt = lighting.sampleSpriteLight(e.x, e.y);
      lighting.drawPixelShadow(ctx, e.x, e.y + 2, e.r * 0.9, e.r * 0.5, lt);

      // Sniper / DerSpieler crisp 1px dithered sightline telegraph
      if (e.aiState === 'aim') {
        drawPixelLine(ctx, e.x, e.y, G.nexus.x, G.nexus.y, e.type === 'derspieler' ? '#ffd65c' : '#ff5864', 3);
      }

      // Healer pixel tether lines
      if (e.type === 'healer') {
        enemyGrid.query(e.x, e.y, 82, (ally) => {
          if (ally !== e && ally.hp > 0 && ally.hp < ally.maxHp) {
            drawPixelLine(ctx, e.x, e.y, ally.x, ally.y, '#62f296', 4);
          }
        });
      }

      let stage = 0;
      if (e.type === 'cloaker') stage = Math.sin(G.time * 4 + e.cloakPhase) > 0 ? 1 : 0;
      else if (e.isBoss) stage = Math.min(3, Math.floor((1 - e.hp / Math.max(1, e.maxHp)) * 4));

      const ec = Sprites.getEnemyCanvas(e.type, stage, lt, e.hitFlash > 0, e.chillTimer > 0);
      const bob = e.isBoss ? Math.round(Math.sin(G.time * 5) * 1) : 0;
      ctx.drawImage(ec, Math.round(e.x - ec.width * 0.5), Math.round(e.y - ec.height * 0.5 + bob));

      // Crisp miniature pixel HP bar for multi-HP enemies & Bosses
      if (e.maxHp > 1 && e.hp < e.maxHp || e.isBoss) {
        const bw = e.isBoss ? 36 : Math.max(12, e.r * 2);
        const bh = e.isBoss ? 4 : 2;
        const bx = Math.round(e.x - bw * 0.5);
        const by = Math.round(e.y - e.r - (e.isBoss ? 9 : 6));
        ctx.fillStyle = '#181020';
        ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        ctx.fillStyle = '#382436';
        ctx.fillRect(bx, by, bw, bh);
        const fill = Math.max(1, Math.round((e.hp / e.maxHp) * bw));
        ctx.fillStyle = e.isBoss ? '#ff5864' : '#f6b84c';
        ctx.fillRect(bx, by, fill, bh);
      }
    }

    // 11. Drones (Akimbo, Valkyrie, Bunker Turrets)
    for (const d of G.drones) {
      const lt = lighting.sampleSpriteLight(d.x, d.y);
      lighting.drawPixelShadow(ctx, d.x, d.y + 3, 5, 3, lt);
      const dc = Sprites.getMiniTurretCanvas(d.kind, lt, d.angle);
      ctx.save();
      ctx.translate(Math.round(d.x), Math.round(d.y));
      ctx.rotate(d.angle);
      ctx.drawImage(dc, -7, -8);
      ctx.restore();
    }

    // 12. Player Tank Hull, Evolving Turret, Orbital Saws & Laser-Shield
    {
      const t = G.tank;
      const lt = lighting.sampleSpriteLight(t.x, t.y);
      const paint = ownsHeavy('rainblow') ? save.paint : 'emerald';

      // Orbital Sawblades
      if (G.stats.sawCount > 0 && G.mode === 'playing') {
        const orbitR = G.flags.behemoth ? 34 : 26;
        const sc = Sprites.getProjectileCanvas('saw', 5, lt);
        for (let i = 0; i < G.stats.sawCount; i++) {
          const a = G.time * 4.2 + (i / G.stats.sawCount) * Math.PI * 2;
          const sx = t.x + Math.cos(a) * orbitR;
          const sy = t.y + Math.sin(a) * orbitR;
          ctx.save();
          ctx.translate(Math.round(sx), Math.round(sy));
          ctx.rotate(G.time * 14);
          ctx.drawImage(sc, -(sc.width >> 1), -(sc.height >> 1));
          ctx.restore();
        }
      }

      // Shadow
      lighting.drawPixelShadow(ctx, t.x, t.y + 3, G.flags.behemoth ? 16 : 11, G.flags.behemoth ? 11 : 7, lt);

      // Tank Hull
      const treadFrame = Math.floor(t.treadPhase) & 3;
      const hullC = Sprites.getTankHullCanvas(paint, treadFrame, G.flags.behemoth, lt, t.hullAngle);
      ctx.save();
      ctx.translate(Math.round(t.x), Math.round(t.y));
      ctx.rotate(t.hullAngle);
      ctx.drawImage(hullC, -(hullC.width >> 1), -(hullC.height >> 1));
      ctx.restore();

      // Tank Turret (with recoil kickback!)
      const chargeStage = t.charging ? Math.min(3, Math.floor((t.chargeLevel - 1) * 1.6) + 1) : 0;
      const turC = Sprites.getTankTurretCanvas(paint, getTurretVisualStyle(), chargeStage, lt, t.turretAngle);
      const rx = -Math.cos(t.turretAngle) * t.recoil;
      const ry = -Math.sin(t.turretAngle) * t.recoil;
      ctx.save();
      ctx.translate(Math.round(t.x + rx), Math.round(t.y + ry));
      ctx.rotate(t.turretAngle);
      ctx.drawImage(turC, -11, -11);
      ctx.restore();

      // The Future: Crackling Cyan Pixel Laser-Shield arc!
      if (G.flags.laserShield && G.mode === 'playing') {
        const baseA = t.turretAngle;
        for (let s = -5; s <= 5; s++) {
          const a = baseA + s * 0.12;
          const px = Math.round(t.x + Math.cos(a) * 24);
          const py = Math.round(t.y + Math.sin(a) * 24);
          ctx.fillStyle = ((s + Math.floor(G.time * 24)) & 1) ? '#38e8ff' : '#ecfeff';
          ctx.fillRect(px - 1, py - 1, 3, 3);
        }
      }

      // Overdrive golden pixel sparkles
      if (G.overdriveTimer > 0 && G.mode === 'playing') {
        for (let s = 0; s < 4; s++) {
          const a = G.time * 8 + s * 1.57;
          ctx.fillStyle = '#ffe868';
          ctx.fillRect(Math.round(t.x + Math.cos(a) * 16), Math.round(t.y + Math.sin(a) * 16), 2, 2);
        }
      }
    }

    // 13. Bullets
    for (const b of G.bullets) {
      const lt = lighting.sampleSpriteLight(b.x, b.y);
      const bc = Sprites.getProjectileCanvas(b.kind, b.r, lt);
      ctx.drawImage(bc, Math.round(b.x - bc.width * 0.5), Math.round(b.y - bc.height * 0.5));
    }

    // 14. Crisp Pixel Laser Beams, Chain Lightning & Shockwave Rings
    for (const bm of G.beams) {
      const frac = bm.life / bm.maxLife;
      const w = Math.max(2, Math.round(bm.width * frac));
      drawThickPixelBeam(ctx, bm.x0, bm.y0, bm.x1, bm.y1, w, '#38d8f0', '#ecfeff');
    }
    for (const arc of G.lightningArcs) {
      drawJaggedPixelLightning(ctx, arc.x0, arc.y0, arc.x1, arc.y1);
    }
    for (const sw of G.shockwaves) {
      drawPixelCircle(ctx, sw.x, sw.y, sw.r, sw.color);
    }

    // 15. Airborne Voronoi Shards & Crisp Pixel Sparks
    destruction.renderShardsAndParticles(ctx);

    // 16. Menu Cheerleaders & Confetti!
    for (const ch of G.cheerleaders) {
      ctx.save();
      ctx.translate(Math.round(ch.x), Math.round(ch.y));
      ctx.rotate(ch.rot);
      ctx.fillStyle = ch.color;
      ctx.fillRect(-4, -5, 8, 10);
      ctx.fillStyle = '#fff2c4';
      ctx.fillRect(-3, -4, 6, 4);
      ctx.fillStyle = '#181020';
      ctx.fillRect(-2, -3, 1, 1);
      ctx.fillRect(1, -3, 1, 1);
      // Pom-poms!
      ctx.fillStyle = ch.pom;
      ctx.fillRect(-7, -7, 3, 3);
      ctx.fillRect(4, -7, 3, 3);
      ctx.restore();
    }

    // 17. Multi-Source 4×4 Bayer-Dithered Dynamic Lighting Overlay!
    lighting.renderOverlay(ctx, G.bossDarken);

    // 18. Crisp Floating Combat Popups & Boss Banner & OH GOD Popups (drawn above lighting!)
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    for (const ft of G.floatingTexts) {
      const tx = Math.round(ft.x);
      const ty = Math.round(ft.y);
      ctx.fillStyle = '#160e1e';
      ctx.fillText(ft.text, tx + 1, ty + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, tx, ty);
    }

    if (G.bossBannerTimer > 0) {
      const by = 82;
      ctx.fillStyle = 'rgba(20, 12, 28, 0.88)';
      ctx.fillRect(60, by - 12, ARENA_W - 120, 22);
      ctx.strokeStyle = '#ff5864';
      ctx.lineWidth = 2;
      ctx.strokeRect(61, by - 11, ARENA_W - 122, 20);
      ctx.font = 'bold 10px monospace';
      ctx.fillStyle = '#ffe8a8';
      ctx.fillText(G.bossBannerText, ARENA_W * 0.5, by + 3);
    }

    if (G.mode === 'dying') {
      ctx.font = 'bold 11px monospace';
      for (const p of G.ohGodPopups) {
        if (p.delay > 0 || p.life <= 0) continue;
        const tw = Math.ceil(ctx.measureText(p.text).width) + 14;
        const cx = Math.max(tw * 0.5 + 22, Math.min(ARENA_W - tw * 0.5 - 22, p.x));
        const bx = Math.round(cx - tw * 0.5);
        const by = Math.round(p.y - 9);
        ctx.fillStyle = '#ff5864';
        ctx.fillRect(bx - 1, by - 1, tw + 2, 18);
        ctx.fillStyle = '#180c1c';
        ctx.fillRect(bx, by, tw, 16);
        ctx.fillStyle = '#ff6e78';
        ctx.fillText(p.text, Math.round(cx), Math.round(p.y + 3));
      }
    }

    // Crisp custom pixel crosshair during active play
    if (G.mode === 'playing') {
      const mx = Math.round(mouse.x);
      const my = Math.round(mouse.y);
      ctx.fillStyle = '#181020';
      ctx.fillRect(mx - 6, my - 1, 4, 3);
      ctx.fillRect(mx + 3, my - 1, 4, 3);
      ctx.fillRect(mx - 1, my - 6, 3, 4);
      ctx.fillRect(mx - 1, my + 3, 3, 4);
      ctx.fillStyle = G.flags.teleport ? '#58f0ff' : '#ffe884';
      ctx.fillRect(mx - 5, my, 3, 1);
      ctx.fillRect(mx + 3, my, 3, 1);
      ctx.fillRect(mx, my - 5, 1, 3);
      ctx.fillRect(mx, my + 3, 1, 3);
      ctx.fillRect(mx, my, 1, 1);
    }

    ctx.restore();
  }

  // Pure 1px integer Bresenham / stepped pixel line helpers (zero anti-aliased strokes!)
  function drawPixelLine(c, x0, y0, x1, y1, color, step = 1) {
    c.fillStyle = color;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy) || 1;
    const steps = Math.floor(dist / step);
    for (let i = 0; i <= steps; i++) {
      const t = i / Math.max(1, steps);
      c.fillRect(Math.round(x0 + dx * t), Math.round(y0 + dy * t), 1, 1);
    }
  }

  function drawThickPixelBeam(c, x0, y0, x1, y1, width, outerCol, innerCol) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy) || 1;
    const steps = Math.ceil(dist / 2);
    const half = Math.floor(width * 0.5);
    c.fillStyle = outerCol;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      c.fillRect(Math.round(x0 + dx * t) - half, Math.round(y0 + dy * t) - half, width, width);
    }
    const ih = Math.max(1, Math.floor(width * 0.25));
    c.fillStyle = innerCol;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      c.fillRect(Math.round(x0 + dx * t) - ih, Math.round(y0 + dy * t) - ih, ih * 2, ih * 2);
    }
  }

  function drawJaggedPixelLightning(c, x0, y0, x1, y1) {
    const segs = 6;
    let px = x0;
    let py = y0;
    for (let i = 1; i <= segs; i++) {
      const t = i / segs;
      const nx = x0 + (x1 - x0) * t + (i < segs ? (Math.random() - 0.5) * 14 : 0);
      const ny = y0 + (y1 - y0) * t + (i < segs ? (Math.random() - 0.5) * 14 : 0);
      drawPixelLine(c, px, py, nx, ny, '#38e8ff', 1);
      drawPixelLine(c, px + 1, py, nx + 1, ny, '#ecfeff', 2);
      px = nx;
      py = ny;
    }
  }

  function drawPixelCircle(c, cx, cy, r, color) {
    const pts = Math.max(16, Math.round(r * 2.4));
    c.fillStyle = color;
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      c.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 2, 2);
    }
  }

  // =========================================================================
  // UI BINDINGS: SIDEBAR HUD, MODALS, SHOP, BESTIARY, CODEX & LEVER
  // =========================================================================
  const ui = {};
  let lastBuildHash = '';

  function cacheDOM() {
    const ids = [
      'hudWave', 'hudWaveState', 'hudTimerBar', 'hudRushBtn',
      'hudNexusHp', 'hudNexusFill', 'hudShieldBadge', 'hudCoins',
      'hudDashFill', 'hudStatRow', 'hudBuildList', 'hudCombo',
      'btnLamp', 'btnMute', 'btnPause', 'btnBestiary', 'btnCodex',
      'leverHandle', 'leverDetonate', 'leverStatus',
      'titleOverlay', 'titleBest', 'titleCoins', 'btnPlay', 'btnFancy', 'btnShop', 'btnTitleBestiary', 'btnTitleCodex', 'btnHelp',
      'arenaPickerWrap', 'arenaPickerSelect',
      'upgradeModal', 'upgradeCards', 'upgradeBanner', 'btnReroll',
      'shopModal', 'shopCoins', 'shopGrid', 'paintPickerWrap', 'paintSwatches', 'btnShopClose',
      'bestiaryModal', 'bestiaryGrid', 'bestiarySub', 'btnBestiaryClose',
      'codexModal', 'codexGrid', 'codexSub', 'btnCodexClose',
      'helpModal', 'btnHelpClose',
      'noteModal', 'btnNoteAccept',
      'pauseModal', 'btnResume', 'btnPauseMenu',
      'gameoverModal', 'goWave', 'goKills', 'goCoinsEarned', 'goTotalCoins', 'btnRetry', 'btnGoShop', 'btnGoMenu',
    ];
    for (const id of ids) ui[id] = document.getElementById(id);
  }

  function updateSidebarHUD() {
    if (!ui.hudWave) return;
    ui.hudWave.textContent = G.mode === 'menu' ? 'STANDBY' : `WAVE ${G.wave}`;
    if (G.mode === 'menu') {
      ui.hudWaveState.textContent = 'Ready to deploy';
      ui.hudTimerBar.style.width = '100%';
    } else if (G.waveActive) {
      const rem = G.enemies.length + G.spawnQueue.length;
      ui.hudWaveState.textContent = `${rem} FOES LEFT`;
      ui.hudTimerBar.style.width = '100%';
    } else {
      ui.hudWaveState.textContent = `NEXT IN ${Math.ceil(G.waveTimer)}s`;
      const pct = Math.max(0, Math.min(100, (G.waveTimer / 12) * 100));
      ui.hudTimerBar.style.width = `${pct}%`;
    }
    ui.hudRushBtn.disabled = G.mode !== 'playing' || G.waveActive;

    const hpDisp = Math.max(0, Math.ceil(G.nexus.hp));
    const maxHp = Math.max(1, Math.ceil(G.nexus.maxHp));
    ui.hudNexusHp.textContent = `${hpDisp} / ${maxHp}`;
    ui.hudNexusFill.style.width = `${Math.min(100, (hpDisp / maxHp) * 100)}%`;
    ui.hudNexusFill.classList.toggle('low', hpDisp <= 4);
    ui.hudShieldBadge.textContent = G.nexus.shields > 0 ? `⛨ ${G.nexus.shields}` : '';

    ui.hudCoins.textContent = `${save.coins + (G.mode === 'playing' || G.mode === 'upgrade' ? G.runBonusCoins : 0)}`;

    const dashReady = G.tank.dashCd <= 0 ? 100 : Math.max(0, (1 - G.tank.dashCd / Math.max(0.1, G.stats.dashCooldown || 1.9)) * 100);
    ui.hudDashFill.style.width = `${dashReady}%`;

    ui.hudCombo.textContent = G.overdriveTimer > 0
      ? `OVERDRIVE ${G.overdriveTimer.toFixed(1)}s`
      : G.combo >= 3 ? `${G.combo}× COMBO` : '';

    if (G.stats && G.stats.shotInterval) {
      const rof = (1 / G.stats.shotInterval).toFixed(1);
      ui.hudStatRow.innerHTML =
        `<span>DMG <b>${G.stats.shotDamage.toFixed(1)}</b></span>` +
        `<span>SHOTS <b>${G.stats.shotCount}</b></span>` +
        `<span>ROF <b>${rof}/s</b></span>` +
        `<span>SPD <b>${Math.round(G.stats.moveSpeed)}</b></span>`;
    }

    // Build stack pixel icons (only rebuild DOM when upgrades change)
    const buildHash = G.boughtUpgrades.map((b) => `${b.id}:${b.count}`).join(',');
    if (buildHash !== lastBuildHash) {
      lastBuildHash = buildHash;
      ui.hudBuildList.innerHTML = '';
      if (G.boughtUpgrades.length === 0) {
        ui.hudBuildList.innerHTML = '<div class="build-empty">No upgrades yet</div>';
      } else {
        for (const item of G.boughtUpgrades) {
          const def = UPGRADES.find((u) => u.id === item.id);
          if (!def) continue;
          const chip = document.createElement('div');
          chip.className = 'build-chip';
          chip.title = `${def.name}${item.count > 1 ? ` ×${item.count}` : ''} — ${def.desc}`;
          const ic = Sprites.renderUpgradeIconCanvas(def.icon, def.accent);
          const copy = document.createElement('canvas');
          copy.width = 24; copy.height = 24;
          copy.getContext('2d').drawImage(ic, 0, 0);
          chip.appendChild(copy);
          if (item.count > 1) {
            const b = document.createElement('span');
            b.className = 'chip-cnt';
            b.textContent = `×${item.count}`;
            chip.appendChild(b);
          }
          ui.hudBuildList.appendChild(chip);
        }
      }
    }

    // Update menu stats
    if (ui.titleBest) ui.titleBest.textContent = `BEST WAVE ${save.bestWave}`;
    if (ui.titleCoins) ui.titleCoins.textContent = `${save.coins} COINS`;
  }

  function renderUpgradeModal() {
    ui.upgradeCards.innerHTML = '';
    ui.upgradeBanner.textContent = G.nextUpgradeMultiplier > 1
      ? `DOUBLE TROUBLE ACTIVE! NEXT PICK APPLIES ×${G.nextUpgradeMultiplier}!`
      : `WAVE ${G.wave} COMPLETE — CHOOSE ONE UPGRADE`;

    G.draftChoices.forEach((choice, idx) => {
      const { upg, mod } = choice;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `upg-card${mod ? ' ' + mod.cls : ''}${upg.isNew ? ' is-new' : ''}`;

      const topRow = document.createElement('div');
      topRow.className = 'upg-top';
      const cat = document.createElement('span');
      cat.className = 'upg-cat';
      cat.textContent = upg.isNew ? `${upg.cat} · NEW` : upg.cat;
      topRow.appendChild(cat);

      if (mod) {
        const mb = document.createElement('span');
        mb.className = `upg-mod ${mod.cls}`;
        mb.textContent = mod.label;
        mb.title = mod.tip;
        topRow.appendChild(mb);
      } else {
        const hk = document.createElement('span');
        hk.className = 'upg-hk';
        hk.textContent = `[${idx + 1}]`;
        topRow.appendChild(hk);
      }
      card.appendChild(topRow);

      const iconWrap = document.createElement('div');
      iconWrap.className = 'upg-icon';
      const ic = Sprites.renderUpgradeIconCanvas(upg.icon, upg.accent);
      const copy = document.createElement('canvas');
      copy.width = 24; copy.height = 24;
      copy.getContext('2d').drawImage(ic, 0, 0);
      iconWrap.appendChild(copy);
      card.appendChild(iconWrap);

      const name = document.createElement('div');
      name.className = 'upg-name';
      name.textContent = upg.name;
      card.appendChild(name);

      const desc = document.createElement('p');
      desc.className = 'upg-desc';
      desc.textContent = upg.desc;
      card.appendChild(desc);

      const ul = document.createElement('ul');
      ul.className = 'upg-bullets';
      for (const b of upg.bullets) {
        const li = document.createElement('li');
        li.textContent = b;
        ul.appendChild(li);
      }
      if (mod) {
        const li = document.createElement('li');
        li.className = 'mod-line';
        li.textContent = mod.tip;
        ul.appendChild(li);
      }
      card.appendChild(ul);

      card.addEventListener('click', () => pickUpgradeChoice(idx));
      ui.upgradeCards.appendChild(card);
    });

    // Reroll button state
    if (G.rerollsLeft > 0) {
      ui.btnReroll.textContent = `REROLL (FREE ×${G.rerollsLeft})`;
      ui.btnReroll.disabled = false;
    } else if (save.coins >= 1) {
      ui.btnReroll.textContent = 'REROLL (1 COIN)';
      ui.btnReroll.disabled = false;
    } else {
      ui.btnReroll.textContent = 'REROLL (NEED 1 COIN)';
      ui.btnReroll.disabled = true;
    }

    ui.upgradeModal.hidden = false;
  }

  function renderShopModal() {
    ui.shopCoins.textContent = `${save.coins} COINS`;
    ui.shopGrid.innerHTML = '';

    for (const hu of HEAVY_UPGRADES) {
      const owned = ownsHeavy(hu.id);
      const disabled = save.disabledHeavy.includes(hu.id);
      const card = document.createElement('div');
      card.className = `shop-item${owned ? ' owned' : ''}${disabled ? ' toggled-off' : ''}`;

      const icWrap = document.createElement('div');
      icWrap.className = 'shop-ic';
      const ic = Sprites.renderUpgradeIconCanvas(hu.icon, hu.isNew ? '#58f0ff' : '#f6b84c');
      const copy = document.createElement('canvas');
      copy.width = 24; copy.height = 24;
      copy.getContext('2d').drawImage(ic, 0, 0);
      icWrap.appendChild(copy);
      card.appendChild(icWrap);

      const body = document.createElement('div');
      body.className = 'shop-body';
      body.innerHTML = `<div class="shop-name">${hu.name}${hu.isNew ? ' <span class="tag-new">NEW</span>' : ''}</div><div class="shop-desc">${hu.desc}</div>`;
      card.appendChild(body);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'px-btn shop-buy';
      if (owned) {
        if (hu.toggleable) {
          btn.textContent = disabled ? 'OFF' : 'ON';
          btn.addEventListener('click', () => {
            if (disabled) save.disabledHeavy = save.disabledHeavy.filter((x) => x !== hu.id);
            else save.disabledHeavy.push(hu.id);
            writeSave();
            SFX.uiClick();
            renderShopModal();
          });
        } else {
          btn.textContent = 'OWNED';
          btn.disabled = true;
        }
      } else {
        btn.textContent = `${hu.cost} C`;
        btn.disabled = save.coins < hu.cost;
        btn.addEventListener('click', () => {
          if (save.coins < hu.cost) return;
          save.coins -= hu.cost;
          save.heavy.push(hu.id);
          writeSave();
          SFX.coin(true);
          refreshArenaPicker();
          renderShopModal();
          updateSidebarHUD();
        });
      }
      card.appendChild(btn);
      ui.shopGrid.appendChild(card);
    }

    // Rainblow Load Tank Paint Picker
    ui.paintPickerWrap.hidden = !ownsHeavy('rainblow');
    if (ownsHeavy('rainblow')) {
      ui.paintSwatches.innerHTML = '';
      for (const pid of TANK_PAINTS) {
        const ramp = Sprites.RAMPS[pid];
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `paint-btn${save.paint === pid ? ' active' : ''}`;
        const mid = ramp.stops[2];
        b.style.backgroundColor = `rgb(${mid[0]},${mid[1]},${mid[2]})`;
        b.title = ramp.name;
        b.addEventListener('click', () => {
          save.paint = pid;
          writeSave();
          SFX.uiSelect();
          renderShopModal();
        });
        ui.paintSwatches.appendChild(b);
      }
    }
  }

  function renderBestiaryModal() {
    const entries = Object.entries(ENEMIES);
    ui.bestiarySub.textContent = `${save.seenEnemies.length} / ${entries.length} ENCOUNTERED`;
    ui.bestiaryGrid.innerHTML = '';
    const lt = { lx: -0.25, ly: -0.65, lz: 0.72, intensity: 1.1 };

    for (const [id, def] of entries) {
      const seen = save.seenEnemies.includes(id);
      const card = document.createElement('div');
      card.className = `dex-card${seen ? '' : ' locked'}${def.isBoss ? ' is-boss' : ''}`;

      const spr = document.createElement('canvas');
      spr.width = 48; spr.height = 48;
      const sctx = spr.getContext('2d');
      sctx.imageSmoothingEnabled = false;
      const raw = Sprites.getEnemyCanvas(id, 0, lt, false, false);
      const scale = def.isBoss ? 1 : 2;
      const dw = raw.width * scale;
      const dh = raw.height * scale;
      sctx.drawImage(raw, Math.round((48 - dw) * 0.5), Math.round((48 - dh) * 0.5), dw, dh);
      if (!seen) {
        sctx.globalCompositeOperation = 'source-in';
        sctx.fillStyle = '#1d1628';
        sctx.fillRect(0, 0, 48, 48);
      }

      card.appendChild(spr);
      const info = document.createElement('div');
      info.className = 'dex-info';
      info.innerHTML =
        `<div class="dex-head"><span>${seen ? def.name : '???'}</span><span class="dex-tag">${def.tag}</span></div>` +
        `<div class="dex-meta">Wave ${def.unlockWave}+ · HP ${seen ? def.hp : '?'} · DMG ${seen ? def.dmg : '?'}</div>` +
        `<div class="dex-desc">${seen ? def.desc : 'Encounter this foe in combat to unlock its Bestiary dossier.'}</div>`;
      card.appendChild(info);
      ui.bestiaryGrid.appendChild(card);
    }
  }

  function renderCodexModal() {
    ui.codexSub.textContent = `${save.seenUpgrades.length} / ${UPGRADES.length} DISCOVERED`;
    ui.codexGrid.innerHTML = '';

    for (const u of UPGRADES) {
      const seen = save.seenUpgrades.includes(u.id);
      const card = document.createElement('div');
      card.className = `dex-card${seen ? '' : ' locked'}`;
      const ic = Sprites.renderUpgradeIconCanvas(u.icon, u.accent);
      const copy = document.createElement('canvas');
      copy.width = 24; copy.height = 24;
      copy.className = 'codex-ic';
      copy.getContext('2d').drawImage(ic, 0, 0);
      card.appendChild(copy);

      const info = document.createElement('div');
      info.className = 'dex-info';
      info.innerHTML =
        `<div class="dex-head"><span>${seen ? u.name : '???'}</span><span class="dex-tag">${u.isNew ? 'NEW' : u.cat}</span></div>` +
        `<div class="dex-desc">${seen ? u.desc : (u.tier === 1 ? 'Unlock via Dream of Stars in Heavy Shop.' : u.tier === 2 ? 'Unlock via Incredible Feat in Heavy Shop.' : 'Draft this upgrade during a run to log it.')}</div>`;
      card.appendChild(info);
      ui.codexGrid.appendChild(card);
    }
  }

  function showGameOverModal() {
    ui.goWave.textContent = `WAVE ${G.wave}`;
    ui.goKills.textContent = `${G.killCount}`;
    ui.goCoinsEarned.textContent = `+0`;
    ui.goTotalCoins.textContent = `${save.coins}`;
    ui.gameoverModal.hidden = false;

    // Animated Coin Tally! (homage to original Scratch `Coins` sprite bounce!)
    let shown = 0;
    const target = G.pendingCoins;
    const stepTime = Math.max(35, Math.min(120, Math.floor(900 / Math.max(1, target))));
    const timer = setInterval(() => {
      if (G.mode !== 'gameover') { clearInterval(timer); return; }
      shown = Math.min(target, shown + Math.max(1, Math.ceil(target / 18)));
      ui.goCoinsEarned.textContent = `+${shown}`;
      SFX.coin(false);
      if (shown >= target) clearInterval(timer);
    }, stepTime);
  }

  function refreshArenaPicker() {
    if (!ui.arenaPickerWrap) return;
    ui.arenaPickerWrap.hidden = !ownsHeavy('arena_architect');
    ui.arenaPickerSelect.innerHTML = '';
    for (const a of ARENAS) {
      const opt = document.createElement('option');
      opt.value = a.id;
      opt.textContent = a.isNew ? `${a.name} (NEW)` : a.name;
      if (a.id === save.arenaId) opt.selected = true;
      ui.arenaPickerSelect.appendChild(opt);
    }
  }

  // Pull-down Self-Destruct Lever (homage to original `LoseButton`!)
  let leverArmed = false;
  function resetLever() {
    leverArmed = false;
    if (ui.leverHandle) ui.leverHandle.classList.remove('pulled');
    if (ui.leverDetonate) ui.leverDetonate.hidden = true;
    if (ui.leverStatus) ui.leverStatus.textContent = 'PULL LEVER TO ARM';
  }

  function startGame() {
    SFX.unlock();
    SFX.uiSelect();
    hideAllModals();
    ui.titleOverlay.hidden = true;
    resetLever();
    resetRunStats();
    G.arena = selectArenaForRun();
    rebuildWallsAndBackdrop();
    G.mode = 'playing';

    if (hasHeavy('lucky_day')) {
      openUpgradeDraft(false);
    } else {
      G.waveTimer = 2.5;
    }
    updateSidebarHUD();
  }

  function returnToMenu() {
    hideAllModals();
    resetLever();
    resetRunStats();
    G.arena = ARENAS.find((a) => a.id === save.arenaId) || ARENAS[0];
    rebuildWallsAndBackdrop();
    G.mode = 'menu';
    ui.titleOverlay.hidden = false;
    refreshArenaPicker();
    updateSidebarHUD();
  }

  function hideAllModals() {
    for (const m of [ui.upgradeModal, ui.shopModal, ui.bestiaryModal, ui.codexModal, ui.helpModal, ui.noteModal, ui.pauseModal, ui.gameoverModal]) {
      if (m) m.hidden = true;
    }
  }

  function launchCheerleaders() {
    SFX.unlock();
    SFX.cheer();
    const cols = ['#ff5864', '#38e8ff', '#62e078', '#ffd65c', '#c868ff', '#ff9642'];
    const n = 8 + Math.floor(Math.random() * 6);
    for (let i = 0; i < n; i++) {
      G.cheerleaders.push({
        x: 40 + Math.random() * (ARENA_W - 80),
        y: ARENA_H + 8,
        vx: (Math.random() - 0.5) * 140,
        vy: -(250 + Math.random() * 130),
        rot: Math.random() * 6,
        omega: (Math.random() - 0.5) * 10,
        color: cols[i % cols.length],
        pom: cols[(i + 2) % cols.length],
      });
    }
  }

  // =========================================================================
  // INPUT & EVENT WIRING
  // =========================================================================
  function canvasCoords(evt) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((evt.clientX - rect.left) / rect.width) * ARENA_W;
    mouse.y = ((evt.clientY - rect.top) / rect.height) * ARENA_H;
  }

  function bindEvents() {
    canvas.addEventListener('mousemove', canvasCoords);
    canvas.addEventListener('mousedown', (e) => {
      SFX.unlock();
      canvasCoords(e);
      if (e.button === 0) mouse.down = true;
      if (e.button === 2) {
        mouse.rightDown = true;
        if (G.flags.teleport) triggerTeleport();
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) mouse.down = false;
      if (e.button === 2) mouse.rightDown = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', (e) => {
      keys[e.code] = true;
      if (e.code === 'Space') {
        if (G.mode === 'playing') {
          e.preventDefault();
          if (G.flags.teleport) {
            triggerTeleport();
          } else if (!G.waveActive && G.waveTimer > 1) {
            G.waveTimer = 0.25;
            SFX.uiClick();
          }
        }
      } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        if (G.mode === 'playing') triggerDash();
      } else if (e.code === 'KeyL') {
        lighting.duskMode = !lighting.duskMode;
        ui.btnLamp.textContent = lighting.duskMode ? 'Dusk [L]' : 'Bright [L]';
        SFX.uiClick();
      } else if (e.code === 'KeyM') {
        const m = SFX.toggleMute();
        ui.btnMute.textContent = m ? 'SFX Off [M]' : 'SFX On [M]';
      } else if (e.code === 'KeyP' || e.code === 'Escape') {
        if (G.mode === 'playing') {
          G.mode = 'paused';
          ui.pauseModal.hidden = false;
          SFX.uiClick();
        } else if (G.mode === 'paused') {
          G.mode = 'playing';
          ui.pauseModal.hidden = true;
          SFX.uiClick();
        }
      } else if (G.mode === 'upgrade') {
        if (e.code === 'Digit1') pickUpgradeChoice(0);
        else if (e.code === 'Digit2') pickUpgradeChoice(1);
        else if (e.code === 'Digit3') pickUpgradeChoice(2);
      }
    });
    window.addEventListener('keyup', (e) => { keys[e.code] = false; });

    // Buttons
    ui.btnPlay.addEventListener('click', startGame);
    ui.btnFancy.addEventListener('click', launchCheerleaders);
    ui.btnShop.addEventListener('click', () => { SFX.unlock(); SFX.uiClick(); renderShopModal(); ui.shopModal.hidden = false; });
    ui.btnShopClose.addEventListener('click', () => { SFX.uiClick(); ui.shopModal.hidden = true; });
    ui.btnTitleBestiary.addEventListener('click', () => { SFX.unlock(); SFX.uiClick(); renderBestiaryModal(); ui.bestiaryModal.hidden = false; });
    ui.btnTitleCodex.addEventListener('click', () => { SFX.unlock(); SFX.uiClick(); renderCodexModal(); ui.codexModal.hidden = false; });
    ui.btnHelp.addEventListener('click', () => { SFX.unlock(); SFX.uiClick(); ui.helpModal.hidden = false; });
    ui.btnHelpClose.addEventListener('click', () => { SFX.uiClick(); ui.helpModal.hidden = true; });

    ui.btnBestiary.addEventListener('click', () => {
      SFX.uiClick();
      renderBestiaryModal();
      ui.bestiaryModal.hidden = false;
      if (G.mode === 'playing') G.mode = 'paused';
    });
    ui.btnBestiaryClose.addEventListener('click', () => {
      SFX.uiClick();
      ui.bestiaryModal.hidden = true;
      if (G.mode === 'paused' && ui.pauseModal.hidden) G.mode = 'playing';
    });
    ui.btnCodex.addEventListener('click', () => {
      SFX.uiClick();
      renderCodexModal();
      ui.codexModal.hidden = false;
      if (G.mode === 'playing') G.mode = 'paused';
    });
    ui.btnCodexClose.addEventListener('click', () => {
      SFX.uiClick();
      ui.codexModal.hidden = true;
      if (G.mode === 'paused' && ui.pauseModal.hidden) G.mode = 'playing';
    });

    ui.btnLamp.addEventListener('click', () => {
      lighting.duskMode = !lighting.duskMode;
      ui.btnLamp.textContent = lighting.duskMode ? 'Dusk [L]' : 'Bright [L]';
      SFX.uiClick();
    });
    ui.btnMute.addEventListener('click', () => {
      const m = SFX.toggleMute();
      ui.btnMute.textContent = m ? 'SFX Off [M]' : 'SFX On [M]';
    });
    ui.btnPause.addEventListener('click', () => {
      if (G.mode === 'playing') { G.mode = 'paused'; ui.pauseModal.hidden = false; SFX.uiClick(); }
      else if (G.mode === 'paused') { G.mode = 'playing'; ui.pauseModal.hidden = true; SFX.uiClick(); }
    });
    ui.btnResume.addEventListener('click', () => { G.mode = 'playing'; ui.pauseModal.hidden = true; SFX.uiClick(); });
    ui.btnPauseMenu.addEventListener('click', () => { SFX.uiClick(); returnToMenu(); });

    ui.hudRushBtn.addEventListener('click', () => {
      if (G.mode === 'playing' && !G.waveActive) {
        G.waveTimer = 0.2;
        SFX.uiClick();
      }
    });

    ui.btnReroll.addEventListener('click', () => {
      if (G.mode !== 'upgrade') return;
      if (G.rerollsLeft > 0) {
        G.rerollsLeft--;
        openUpgradeDraft(true);
      } else if (save.coins >= 1) {
        save.coins -= 1;
        writeSave();
        SFX.coin(false);
        openUpgradeDraft(true);
        updateSidebarHUD();
      }
    });

    ui.btnNoteAccept.addEventListener('click', executeWallBreach);

    ui.btnRetry.addEventListener('click', startGame);
    ui.btnGoShop.addEventListener('click', () => {
      returnToMenu();
      renderShopModal();
      ui.shopModal.hidden = false;
    });
    ui.btnGoMenu.addEventListener('click', returnToMenu);

    ui.arenaPickerSelect.addEventListener('change', () => {
      save.arenaId = ui.arenaPickerSelect.value;
      writeSave();
      G.arena = ARENAS.find((a) => a.id === save.arenaId) || ARENAS[0];
      rebuildWallsAndBackdrop();
      SFX.uiSelect();
    });

    // Self-Destruct Pull Lever
    ui.leverHandle.addEventListener('click', () => {
      if (G.mode !== 'playing') return;
      leverArmed = !leverArmed;
      SFX.play('knock', { vol: 0.45, rate: leverArmed ? 0.85 : 1.15 });
      ui.leverHandle.classList.toggle('pulled', leverArmed);
      ui.leverDetonate.hidden = !leverArmed;
      ui.leverStatus.textContent = leverArmed ? 'ARMED — CASH OUT?' : 'PULL LEVER TO ARM';
    });
    ui.leverDetonate.addEventListener('click', () => {
      if (G.mode !== 'playing' || !leverArmed) return;
      resetLever();
      G.nexus.hp = 0;
      triggerNexusDeath();
    });
  }

  // =========================================================================
  // BOOT & 60 FPS MAIN LOOP
  // =========================================================================
  let lastTs = 0;
  function loop(ts) {
    if (!lastTs) lastTs = ts;
    const rawDt = Math.min(0.05, Math.max(0.001, (ts - lastTs) * 0.001));
    lastTs = ts;

    update(rawDt);
    render();
    requestAnimationFrame(loop);
  }

  function boot() {
    loadSave();
    SFX.init();
    cacheDOM();
    bindEvents();
    ui.btnMute.textContent = SFX.isMuted() ? 'SFX Off [M]' : 'SFX On [M]';
    ui.btnLamp.textContent = lighting.duskMode ? 'Dusk [L]' : 'Bright [L]';
    returnToMenu();
    requestAnimationFrame(loop);
  }

  window.NTR.Game = { boot, state: G, save };
  window.addEventListener('DOMContentLoaded', boot);
})();
