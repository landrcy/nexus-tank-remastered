/* ==========================================================================
   data.js — Complete Remaster Catalog:
   - 5 Fortress Arenas (classic + new) + 1000+ HP breach geometry
   - 66 Wild Upgrades (52 iconic Scratch classics + 14 brand-new Remaster upgrades)
   - 18 Permanent Coin Heavy Upgrades (15 classics + 3 new)
   - 29 Enemies & Milestone Bosses for Wave Director & Bestiary
   ========================================================================== */

window.NTR = window.NTR || {};

window.NTR.Data = (() => {
  const ARENA_W = 480;
  const ARENA_H = 360;
  const WALL_T = 18;

  // Perimeter wall pieces (bottom gate gap: x=196..284; breach gaps: left y=148..224, top-right x=376..442)
  function buildPerimeterWalls(breached) {
    const walls = [];
    // Top wall (split if breached on top-right)
    if (breached) {
      walls.push({ x: 0, y: 0, w: 376, h: WALL_T, perimeter: true, side: 'top' });
      walls.push({ x: 442, y: 0, w: ARENA_W - 442, h: WALL_T, perimeter: true, side: 'top' });
    } else {
      walls.push({ x: 0, y: 0, w: ARENA_W, h: WALL_T, perimeter: true, side: 'top' });
    }
    // Left wall (split if breached on left-mid)
    if (breached) {
      walls.push({ x: 0, y: WALL_T, w: WALL_T, h: 148 - WALL_T, perimeter: true, side: 'left' });
      walls.push({ x: 0, y: 224, w: WALL_T, h: ARENA_H - WALL_T - 224, perimeter: true, side: 'left' });
    } else {
      walls.push({ x: 0, y: WALL_T, w: WALL_T, h: ARENA_H - WALL_T * 2, perimeter: true, side: 'left' });
    }
    // Right wall (intact)
    walls.push({ x: ARENA_W - WALL_T, y: WALL_T, w: WALL_T, h: ARENA_H - WALL_T * 2, perimeter: true, side: 'right' });
    // Bottom wall (gate opening x=196..284)
    walls.push({ x: 0, y: ARENA_H - WALL_T, w: 196, h: WALL_T, perimeter: true, side: 'bottom' });
    walls.push({ x: 284, y: ARENA_H - WALL_T, w: ARENA_W - 284, h: WALL_T, perimeter: true, side: 'bottom' });
    return walls;
  }

  const ARENAS = [
    {
      id: 'classic',
      name: 'Classic Courtyard',
      desc: 'The iconic open fortress hall. Pure sightlines, zero excuses.',
      interior: [],
      torches: [
        { x: 40, y: 26, r: 78 }, { x: 440, y: 26, r: 78 },
        { x: 26, y: 185, r: 70 }, { x: 454, y: 185, r: 70 },
        { x: 186, y: 334, r: 74 }, { x: 294, y: 334, r: 74 },
      ],
    },
    {
      id: 'bunker',
      name: 'Bunker Bar',
      desc: 'Classic "Life is Hard" center barricade splits the horde in two.',
      interior: [
        { x: 190, y: 204, w: 100, h: 22 },
      ],
      torches: [
        { x: 40, y: 26, r: 76 }, { x: 440, y: 26, r: 76 },
        { x: 240, y: 200, r: 72 },
        { x: 186, y: 334, r: 72 }, { x: 294, y: 334, r: 72 },
      ],
    },
    {
      id: 'pong',
      name: 'Pong Ricochet',
      desc: 'Offset asymmetric bars built for Bouncy Bullets trickshots.',
      interior: [
        { x: 64, y: 78, w: 96, h: 20 },
        { x: 320, y: 264, w: 96, h: 20 },
      ],
      torches: [
        { x: 40, y: 26, r: 76 }, { x: 440, y: 26, r: 76 },
        { x: 112, y: 76, r: 64 }, { x: 368, y: 262, r: 64 },
        { x: 186, y: 334, r: 72 }, { x: 294, y: 334, r: 72 },
      ],
    },
    {
      id: 'bastions',
      name: 'Twin Bastions',
      desc: 'NEW — Twin forward gatehouses funnel enemies through a killbox.',
      isNew: true,
      interior: [
        { x: 114, y: 188, w: 42, h: 42 },
        { x: 324, y: 188, w: 42, h: 42 },
      ],
      torches: [
        { x: 40, y: 26, r: 76 }, { x: 440, y: 26, r: 76 },
        { x: 135, y: 184, r: 72 }, { x: 345, y: 184, r: 72 },
        { x: 186, y: 334, r: 72 }, { x: 294, y: 334, r: 72 },
      ],
    },
    {
      id: 'pillars',
      name: 'Citadel Pillars',
      desc: 'NEW — Four stone columns for high-speed tank kiting & ricochets.',
      isNew: true,
      interior: [
        { x: 112, y: 114, w: 28, h: 28 },
        { x: 340, y: 114, w: 28, h: 28 },
        { x: 112, y: 242, w: 28, h: 28 },
        { x: 340, y: 242, w: 28, h: 28 },
      ],
      torches: [
        { x: 126, y: 110, r: 72 }, { x: 354, y: 110, r: 72 },
        { x: 126, y: 238, r: 72 }, { x: 354, y: 238, r: 72 },
        { x: 186, y: 334, r: 68 }, { x: 294, y: 334, r: 68 },
      ],
    },
  ];

  // =========================================================================
  // 66 WILD UPGRADES ("Upgrade Spaghetti" — 52 Classic + 14 Brand-New!)
  // unlockTier: 0 = base pool, 1 = Dream of Stars, 2 = Incredible Feat
  // =========================================================================
  const UPGRADES = [
    // --- WEAPON & FIREPOWER CLASSICS ---
    { id: 'machine_gun', name: 'Machine Gun', cat: 'WEAPON', icon: 'rapid', accent: '#f6b84c', tier: 0,
      desc: 'Halves your firing cooldown for blistering automatic fire.',
      bullets: ['Fire cooldown × 0.5'],
      apply(g) { g.stats.shotInterval *= 0.5; } },

    { id: 'double_shot', name: 'Double Shot', cat: 'WEAPON', icon: 'multi', accent: '#f6b84c', tier: 0,
      desc: 'Doubles projectiles per volley and packs heavier impact.',
      bullets: ['Shot count × 2', 'Bullet damage + 1'],
      apply(g) { g.stats.shotCount = Math.max(2, g.stats.shotCount * 2); g.stats.shotDamage += 1; } },

    { id: 'piercing', name: 'Piercing Bullets', cat: 'WEAPON', icon: 'pierce', accent: '#38d8f0', tier: 0,
      desc: 'Shots punch cleanly through entire columns of enemies.',
      bullets: ['Bullets pierce through foes', 'Double: +1 damage'],
      apply(g, isDbl) { g.flags.piercing = true; if (isDbl) g.stats.shotDamage += 1; } },

    { id: 'giant_bullets', name: 'Giant Bullets', cat: 'WEAPON', icon: 'giant', accent: '#ff9642', tier: 0,
      desc: 'Doubles projectile size for huge forgiving hitboxes.',
      bullets: ['Bullet size × 1.8', 'Bullet damage + 0.75'],
      apply(g) { g.stats.bulletSize *= 1.8; g.stats.shotDamage += 0.75; } },

    { id: 'minigun', name: 'Minigun', cat: 'WEAPON', icon: 'rapid', accent: '#ffd65c', tier: 0,
      desc: 'Transforms your turret into a blazing rotary lead hose.',
      bullets: ['Fire cooldown × 0.3', 'Bullet speed × 1.4', 'Bullet size × 0.6'],
      apply(g) { g.stats.shotInterval *= 0.3; g.stats.shotSpeed *= 1.4; g.stats.bulletSize *= 0.6; } },

    { id: 'shotgun', name: 'Shotgun', cat: 'WEAPON', icon: 'multi', accent: '#ff8a44', tier: 0,
      desc: 'Wide buckshot spread that shreds swarms up close.',
      bullets: ['Shot count × 3', 'Bullet speed × 1.35', 'Bullet size × 0.65', 'Damage + 0.5'],
      apply(g) { g.stats.shotCount = Math.max(3, g.stats.shotCount * 3); g.stats.shotSpeed *= 1.35; g.stats.bulletSize *= 0.65; g.stats.shotDamage += 0.5; } },

    { id: 'heavy_cannon', name: 'Heavy Cannon', cat: 'WEAPON', icon: 'giant', accent: '#d87038', tier: 0,
      desc: 'Massive armor-cracking shells at the cost of tank agility.',
      bullets: ['Bullet size × 2', 'Bullet damage + 1.5', 'Move speed × 0.7'],
      apply(g) { g.stats.bulletSize *= 2.0; g.stats.shotDamage += 1.5; g.stats.moveSpeed *= 0.7; } },

    { id: 'bouncy', name: 'Bouncy Bullets', cat: 'WEAPON', icon: 'bounce', accent: '#f8c448', tier: 0,
      desc: 'Shots ricochet off fortress walls with crisp metallic clinks.',
      bullets: ['+1 wall bounce (+2 on Double)', 'Great on Pong & Pillars'],
      apply(g, isDbl) { g.stats.bounces += isDbl ? 2 : 1; } },

    { id: 'speed_of_light', name: 'Speed of Light', cat: 'TANK', icon: 'speed', accent: '#78f0ff', tier: 0,
      desc: 'Supercharges movement, muzzle velocity, and fire rate together.',
      bullets: ['Move speed × 1.4', 'Bullet speed × 1.5', 'Fire cooldown × 0.68'],
      apply(g) { g.stats.moveSpeed *= 1.4; g.stats.shotSpeed *= 1.5; g.stats.shotInterval *= 0.68; } },

    { id: 'akimbo', name: 'Akimbo', cat: 'WEAPON', icon: 'tank', accent: '#62e078', tier: 0,
      desc: 'Deploys a hovering mini-turret drone that tracks you and mirrors your fire.',
      bullets: ['+1 orbiting Akimbo gun drone', 'Bullet damage + 0.5'],
      apply(g) { g.spawnAkimboDrone(); g.stats.shotDamage += 0.5; } },

    { id: 'reinforcements', name: 'Reinforcements', cat: 'WEAPON', icon: 'multi', accent: '#f6b84c', tier: 0,
      desc: 'Clean, reliable extra barrel output every volley.',
      bullets: ['Shot count + 1'],
      apply(g) { g.stats.shotCount += 1; } },

    { id: 'dual_barrels', name: 'Dual Barrels', cat: 'WEAPON', icon: 'multi', accent: '#ffba52', tier: 0,
      desc: 'Twin-linked cannon barrels blasting two extra rounds every shot.',
      bullets: ['Shot count + 2', 'Bullet damage + 1'],
      apply(g) { g.stats.shotCount += 2; g.stats.shotDamage += 1; } },

    { id: 'charge', name: 'Charge Shot', cat: 'WEAPON', icon: 'rapid', accent: '#70e8ff', tier: 0,
      desc: 'Hold fire to supercharge your barrel up to 2.5× volley size, release to unleash!',
      bullets: ['Hold LMB to charge up to 2.5× shots', 'Double: up to 4× burst!'],
      apply(g, isDbl) { g.flags.charge = true; g.flags.chargeMax = Math.max(g.flags.chargeMax || 2.5, isDbl ? 4.0 : 2.5); } },

    { id: 'ray_of_doom', name: 'Ray of Doom', cat: 'WEAPON', icon: 'beam', accent: '#ff5c70', tier: 0,
      desc: 'Hyper-velocity needle stream firing at insane frequency.',
      bullets: ['Bullet speed × 3.2', 'Fire cooldown × 0.25', 'Bullet size × 0.45', 'Damage + 1'],
      apply(g) { g.stats.shotSpeed *= 3.2; g.stats.shotInterval *= 0.25; g.stats.bulletSize *= 0.45; g.stats.shotDamage += 1; } },

    { id: 'mine_trip', name: 'Mining Trip', cat: 'WEAPON', icon: 'mine', accent: '#f05c54', tier: 0,
      desc: 'In-flight shots arm into blinking proximity landmines across the arena.',
      bullets: ['Shots deploy exploding mines', 'Mine cap scales with Shot Count'],
      apply(g, isDbl) { g.flags.mines = true; g.stats.mineCapBonus += isDbl ? 6 : 3; } },

    { id: 'lucky_draw', name: 'Lucky Draw', cat: 'WEAPON', icon: 'chaos', accent: '#ffd65c', tier: 0,
      desc: 'Every single trigger pull rolls +1 to +4 surprise bonus bullets!',
      bullets: ['+1..4 random bonus shots per volley'],
      apply(g) { g.stats.luckyDrawBonus += 4; } },

    { id: 'fear_the_death', name: 'Fear the Death', cat: 'WEAPON', icon: 'giant', accent: '#c858ff', tier: 0,
      desc: 'Colossal slow-moving spheres of annihilation that crush entire lanes.',
      bullets: ['Bullet size × 3', 'Bullet damage + 2.5', 'Bullet speed × 0.55', 'Cooldown × 2.0'],
      apply(g) { g.stats.bulletSize *= 3; g.stats.shotDamage += 2.5; g.stats.shotSpeed *= 0.55; g.stats.shotInterval *= 2.0; } },

    { id: 'beheaded', name: 'Beheaded Devil', cat: 'WEAPON', icon: 'giant', accent: '#ff524c', tier: 0,
      desc: 'Fast, oversized demonic rounds with crisp extra punch.',
      bullets: ['Bullet speed + 70', 'Bullet size × 1.7', 'Bullet damage + 1'],
      apply(g) { g.stats.shotSpeed += 70; g.stats.bulletSize *= 1.7; g.stats.shotDamage += 1; } },

    { id: 'beam', name: 'Beam', cat: 'WEAPON', icon: 'beam', accent: '#38e8ff', tier: 0,
      desc: 'Fires an enormous instant piercing Bayer-lit cyan laser beam!',
      bullets: ['Instant full-arena piercing laser', 'Damage + 1.8', 'Fire cooldown × 1.65'],
      apply(g) { g.flags.beam = true; g.stats.shotInterval *= 1.65; g.stats.shotDamage += 1.8; } },

    { id: 'ceramic', name: 'I Like to Destroy', cat: 'WEAPON', icon: 'ceramic', accent: '#e8c4a0', tier: 0,
      desc: 'Fires faceted ceramic tiles that shatter on impact into 4 razor spikes!',
      bullets: ['Shots shatter into 4 directional spikes', 'Double: recursive spike shatters!'],
      apply(g, isDbl) { g.flags.ceramic = true; if (isDbl) g.flags.ceramicDouble = true; } },

    { id: 'over_9000', name: 'Over 9,000', cat: 'WEAPON', icon: 'multi', accent: '#ffdd48', tier: 0,
      desc: 'Immediately rockets your volley count straight up to 10 (or +6 if higher).',
      bullets: ['Shot count = max(10, current + 6)'],
      apply(g) { g.stats.shotCount = Math.max(10, g.stats.shotCount + 6); } },

    { id: 'knocker', name: 'Knocker', cat: 'WEAPON', icon: 'explode', accent: '#ff7c32', tier: 0,
      desc: 'Every shot detonates in a fiery pixel explosion that damages armored Bugs too!',
      bullets: ['Explosive AoE splash on every hit', 'Hurts bullet-immune Bugs!', 'Bullet damage + 1'],
      apply(g, isDbl) { g.flags.explosive = true; g.stats.explosionRadius += isDbl ? 22 : 14; g.stats.shotDamage += 1; } },

    { id: 'ammo_vault', name: 'Ammo Vault', cat: 'WEAPON', icon: 'multi', accent: '#f6c858', tier: 1,
      desc: 'Resets shot count to 1, then permanently adds +1 shot every 2 waves!',
      bullets: ['Shot count → 1 now', '+1 shot every 2 waves (+2 on Double)'],
      apply(g, isDbl) { g.stats.shotCount = 1; g.stats.ammoVaultRate += isDbl ? 2 : 1; } },

    { id: 'schrottgun', name: 'Shoot Gun', cat: 'WEAPON', icon: 'multi', accent: '#ffa844', tier: 2,
      desc: 'Pure unhinged bullet storm with ridiculous wide-angle spray.',
      bullets: ['Shot count × 2', 'Bullet damage + 2', 'Wild 44° shotgun spread'],
      apply(g) { g.stats.shotCount = Math.max(2, g.stats.shotCount * 2); g.stats.shotDamage += 2; g.flags.wildSpread = true; } },

    // --- NEXUS BUILD CLASSICS ---
    { id: 'big_nexus', name: 'Giant Nexus', cat: 'NEXUS', icon: 'nexus', accent: '#38d8f0', tier: 0,
      desc: 'Doubles Nexus HP and expands the crystal into a towering monument.',
      bullets: ['Nexus HP × 2', 'Larger crystal hitbox'],
      apply(g) { g.nexus.hp = Math.round(g.nexus.hp * 2); g.nexus.maxHp = Math.max(g.nexus.maxHp, g.nexus.hp); g.nexus.form = 'giant'; } },

    { id: 'small_nexus', name: 'Small Nexus', cat: 'NEXUS', icon: 'nexus', accent: '#7cf4ff', tier: 0,
      desc: 'Compacts the Nexus into a nimble Micro crystal that is harder to hit!',
      bullets: ['Tiny Nexus hitbox', 'Nexus HP + 4'],
      apply(g) { g.nexus.hp += 4; g.nexus.maxHp = Math.max(g.nexus.maxHp, g.nexus.hp); g.nexus.form = 'micro'; } },

    { id: 'nexus_gun', name: 'Nexus Gun', cat: 'NEXUS', icon: 'nexusGun', accent: '#38d8f0', tier: 0,
      desc: 'Mounts an automated sweeping cannon directly atop your Nexus!',
      bullets: ['Auto-sweeping Nexus turret', 'Double: Dual counter-sweeping guns!'],
      apply(g, isDbl) { g.nexus.gunCount = Math.min(2, g.nexus.gunCount + (isDbl ? 2 : 1)); if (g.nexus.form === 'normal') g.nexus.form = 'danger'; } },

    { id: 'backfire_nexus', name: 'Backfire Nexus', cat: 'NEXUS', icon: 'shield', accent: '#58e4ff', tier: 0,
      desc: '25% chance attacking enemies harmlessly vaporize against the Nexus crystal.',
      bullets: ['+25% Nexus dodge/reflect chance (stacks up to 75%)'],
      apply(g) { g.nexus.backfireChance = Math.min(0.75, g.nexus.backfireChance + 0.25); } },

    { id: 'minion_nexus', name: 'Minion Nexus', cat: 'MINION', icon: 'minion', accent: '#48e0ff', tier: 0,
      desc: 'Halves Nexus HP so the crystal births a loyal squad of Nicy defenders each wave.',
      bullets: ['Nexus HP × 0.5 (min 2)', 'Spawns 8 Nicy defenders every wave'],
      apply(g, isDbl) { g.nexus.hp = Math.max(2, Math.floor(g.nexus.hp * 0.5)); g.stats.nicyPerWave += isDbl ? 16 : 8; } },

    { id: 'regenerator', name: 'Regenerator', cat: 'NEXUS', icon: 'heart', accent: '#5ee886', tier: 0,
      desc: 'Sacrifices half your current HP to mend the crystal after every wave.',
      bullets: ['Nexus HP × 0.5 (min 2)', '+2 Nexus HP each wave (+4 Double)'],
      apply(g, isDbl) { g.nexus.hp = Math.max(2, Math.floor(g.nexus.hp * 0.5)); g.stats.regenPerWave += isDbl ? 4 : 2; } },

    { id: 'nexus_follower', name: 'Nexus Follower', cat: 'NEXUS', icon: 'nexus', accent: '#62f2ff', tier: 0,
      desc: 'Equips the Nexus with hover thrusters — it glides right behind your Tank!',
      bullets: ['Mobile Nexus follows your Tank!', 'Kite enemies around the whole fortress'],
      apply(g) { g.nexus.mobile = true; g.nexus.form = 'mobile'; } },

    { id: 'care_package', name: 'Care Package', cat: 'NEXUS', icon: 'heart', accent: '#ff7078', tier: 0,
      desc: 'Emergency reinforcement drop straight to the Nexus.',
      bullets: ['Nexus HP + 8', 'Drops 2 field medkits'],
      apply(g) { g.nexus.hp += 8; g.nexus.maxHp = Math.max(g.nexus.maxHp, g.nexus.hp); g.spawnHealthDrop(g.tank.x - 24, g.tank.y); g.spawnHealthDrop(g.tank.x + 24, g.tank.y); } },

    { id: 'vampire', name: 'Vampire', cat: 'NEXUS', icon: 'heart', accent: '#e03c58', tier: 0,
      desc: 'Drains HP now, then heals your Nexus with every enemy you obliterate!',
      bullets: ['Nexus HP - 8 (min 1)', 'Every kill heals +0.08 Nexus HP'],
      apply(g) { g.nexus.hp = Math.max(1, g.nexus.hp - 8); g.stats.vampireHeal += 0.08; } },

    { id: 'minor_improvement', name: 'Minor Improvement', cat: 'NEXUS', icon: 'heart', accent: '#68e294', tier: 0,
      desc: 'Cashes in your excess bullet velocity as pure Nexus HP!',
      bullets: ['Nexus HP + (Bullet Speed / 20)', 'Resets Bullet Speed to baseline'],
      apply(g) { const bonus = Math.max(3, Math.round(g.stats.shotSpeed / 20)); g.nexus.hp += bonus; g.nexus.maxHp = Math.max(g.nexus.maxHp, g.nexus.hp); g.stats.shotSpeed = 210; } },

    { id: 'lucky_nexus', name: 'Lucky Nexus', cat: 'CHAOS', icon: 'chaos', accent: '#78f0ff', tier: 1,
      desc: 'Roll the dice on crystal stability: lose up to 6 HP or surge up to +28 HP!',
      bullets: ['Nexus HP + random(-6 .. +28)'],
      apply(g) { const d = Math.floor(Math.random() * 35) - 6; g.nexus.hp = Math.max(1, g.nexus.hp + d); g.nexus.maxHp = Math.max(g.nexus.maxHp, g.nexus.hp); g.addFloatingText(g.nexus.x, g.nexus.y - 16, d >= 0 ? `+${d} HP!` : `${d} HP!`, d >= 0 ? '#68f294' : '#ff6268'); } },

    // --- TANK, MINION & WACKY CLASSICS ---
    { id: 'behemoth', name: 'The Behemoth', cat: 'TANK', icon: 'tank', accent: '#62e078', tier: 0,
      desc: 'Grows your tank to 1.7× size with a spiked ram plow that crushes ANY enemy on contact!',
      bullets: ['Tank size × 1.7 + Spiked Ram Plow', 'Ram kills EVERYTHING (even Superbugs!)', 'Move speed + 22, Shot damage + 1'],
      apply(g) { g.flags.behemoth = true; g.stats.moveSpeed += 22; g.stats.shotDamage += 1; } },

    { id: 'vrmmm', name: 'Vrmmm', cat: 'TANK', icon: 'speed', accent: '#72f088', tier: 0,
      desc: 'Turbocharges your tank drivetrain to blisteringly fast drift speeds.',
      bullets: ['Move speed × 1.65'],
      apply(g) { g.stats.moveSpeed *= 1.65; } },

    { id: 'additional_velocity', name: 'Additional Velocity', cat: 'TANK', icon: 'speed', accent: '#8ef69e', tier: 0,
      desc: 'Flat drivetrain upgrade for crisp interception across the courtyard.',
      bullets: ['Move speed + 42'],
      apply(g) { g.stats.moveSpeed += 42; } },

    { id: 'barracks', name: 'Barracks', cat: 'MINION', icon: 'tank', accent: '#62e078', tier: 0,
      desc: 'Replaces standard shells with friendly rolling NicyTank mini-drones!',
      bullets: ['Shoot autonomous NicyTank drones!', 'Inherits Ceramic & Explosive synergies', 'Fire cooldown × 1.65'],
      apply(g) { g.flags.barracks = true; g.stats.shotInterval *= 1.65; } },

    { id: 'necromancer', name: 'Necromancer', cat: 'MINION', icon: 'skull', accent: '#c884ff', tier: 0,
      desc: 'Slain enemies have an 18% chance to rise as loyal Skeleton warriors!',
      bullets: ['18% kill chance → Skeleton minion', 'Ceramic splits Skeletons into Babies!', 'Nexus HP × 0.6 (min 2)'],
      apply(g, isDbl) { g.nexus.hp = Math.max(2, Math.floor(g.nexus.hp * 0.6)); g.stats.necroChance = Math.min(0.6, g.stats.necroChance + (isDbl ? 0.30 : 0.18)); } },

    { id: 'scarecrew', name: 'Scarecrew', cat: 'MINION', icon: 'minion', accent: '#58e8ff', tier: 2,
      desc: 'Gives all friendly minions (Nicy, NicyTanks, Skeletons) ruthless enemy-homing AI!',
      bullets: ['All minions lock onto & hunt enemies', 'Minion speed × 1.35'],
      apply(g) { g.flags.homingMinions = true; } },

    { id: 'unpossible', name: 'Unpossible!', cat: 'TANK', icon: 'lightning', accent: '#7cf4ff', tier: 2,
      desc: 'Press [Space] or [Right-Click] to instantly blink-teleport your Tank to your cursor!',
      bullets: ['Instant cursor blink teleport', 'Stuns nearby enemies on arrival'],
      apply(g) { g.flags.teleport = true; } },

    { id: 'the_future', name: 'The Future', cat: 'TANK', icon: 'shield', accent: '#38f0ff', tier: 2,
      desc: 'Projects a crackling cyan plasma blade in front of your barrel that vaporizes anything it touches!',
      bullets: ['Front plasma laser-shield blade', 'Slices right through Bugs & Superbugs!'],
      apply(g) { g.flags.laserShield = true; } },

    { id: 'sentry', name: 'Sentry?', cat: 'CHAOS', icon: 'nexusGun', accent: '#f6b84c', tier: 0,
      desc: 'Bolts your hull into the stone floor for insane firepower (Shift Dash still scoots you!).',
      bullets: ['Fire cooldown × 0.5, Shots × 2, Size × 1.6', 'Damage + 1.5', 'Base driving speed = 0 (Dash still works!)'],
      apply(g) { g.stats.shotInterval *= 0.5; g.stats.shotCount = Math.max(2, g.stats.shotCount * 2); g.stats.bulletSize *= 1.6; g.stats.shotDamage += 1.5; g.stats.moveSpeed = 0; } },

    { id: 'roulette', name: 'Roulette', cat: 'CHAOS', icon: 'chaos', accent: '#ff7094', tier: 0,
      desc: 'Massive rapid shells, but enemies gain a cheeky 30% chance to dodge!',
      bullets: ['Bullet size × 1.8, Cooldown × 0.5', 'Damage + 1', 'Enemies gain 30% dodge chance'],
      apply(g) { g.stats.bulletSize *= 1.8; g.stats.shotInterval *= 0.5; g.stats.shotDamage += 1; g.flags.roulette = true; } },

    { id: 'challenge_accepted', name: 'Challenge Accepted', cat: 'CHAOS', icon: 'skull', accent: '#ff524c', tier: 0,
      desc: 'Double Nexus HP, double enemies, and +50% end-of-run Coin payout!',
      bullets: ['Nexus HP × 2', 'Enemy wave size × 1.8', 'Run Coins × 1.5'],
      apply(g) { g.nexus.hp = Math.round(g.nexus.hp * 2); g.nexus.maxHp = Math.max(g.nexus.maxHp, g.nexus.hp); g.stats.enemyCountMul *= 1.8; g.stats.coinMul *= 1.5; } },

    { id: 'challenge_declined', name: 'Challenge Declined', cat: 'CHAOS', icon: 'shield', accent: '#7cb8ff', tier: 0,
      desc: 'Cuts wave swarms in half at the cost of half your Nexus HP.',
      bullets: ['Enemy wave size × 0.55', 'Nexus HP × 0.5 (min 2)'],
      apply(g) { g.stats.enemyCountMul *= 0.55; g.nexus.hp = Math.max(2, Math.floor(g.nexus.hp * 0.5)); } },

    { id: 'double_trouble', name: 'Double Trouble', cat: 'CHAOS', icon: 'chaos', accent: '#ffd65c', tier: 0,
      desc: 'The VERY NEXT upgrade you draft will trigger TWICE (including Double synergies)!',
      bullets: ['Next upgrade activates ×2!'],
      apply(g) { g.nextUpgradeMultiplier = Math.max(2, g.nextUpgradeMultiplier + 1); } },

    { id: 'blue_blessing', name: 'Blue Blessing', cat: 'CHAOS', icon: 'nexus', accent: '#58d8ff', tier: 0,
      desc: 'Pure all-around crystalline blessing across every stat.',
      bullets: ['+3 Nexus HP, +1 Shot, +1 Damage', '+20 Move Speed, +35 Bullet Speed'],
      apply(g) { g.nexus.hp += 3; g.nexus.maxHp = Math.max(g.nexus.maxHp, g.nexus.hp); g.stats.shotCount += 1; g.stats.shotDamage += 1; g.stats.moveSpeed += 20; g.stats.shotSpeed += 35; } },

    { id: 'evil_pact', name: 'Evil Pact', cat: 'CHAOS', icon: 'curse', accent: '#d858ff', tier: 0,
      desc: 'Unthinkable power: doubles Nexus HP, Shots, Damage & Speed — drains 1 HP per wave.',
      bullets: ['Nexus HP, Shots, Damage × 2', 'Move & Bullet Speed × 1.4', '-1 Nexus HP every wave'],
      apply(g, isDbl) { g.nexus.hp = Math.round(g.nexus.hp * 2); g.nexus.maxHp = Math.max(g.nexus.maxHp, g.nexus.hp); g.stats.shotCount = Math.max(2, g.stats.shotCount * 2); g.stats.shotDamage *= 2; g.stats.moveSpeed *= 1.4; g.stats.shotSpeed *= 1.4; g.stats.drainPerWave += isDbl ? 2 : 1; } },

    { id: 'chaos', name: 'Chaos', cat: 'CHAOS', icon: 'chaos', accent: '#ff64b8', tier: 1,
      desc: 'Embrace pure Upgrade Spaghetti — randomly scrambles all your stats!',
      bullets: ['Randomizes Fire Rate, Shots, Speed & Size', 'Guaranteed +1 Damage & +3 Coins'],
      apply(g) {
        g.stats.shotInterval = 0.08 + Math.random() * 0.55;
        g.stats.shotSpeed = 140 + Math.random() * 340;
        g.stats.moveSpeed = 65 + Math.random() * 145;
        g.stats.shotCount = 1 + Math.floor(Math.random() * 9);
        g.stats.bulletSize = 0.65 + Math.random() * 1.9;
        g.stats.shotDamage += 1;
        g.runBonusCoins += 3;
      } },

    { id: 'witch_curse', name: "Witch's Curse", cat: 'CHAOS', icon: 'curse', accent: '#b856e8', tier: 0,
      desc: '"Better luck next time!" — bites 2 HP off your Nexus, but drops 3 shiny Coins.',
      bullets: ['Nexus HP - 2 (min 1)', '+3 Bonus Coins right now'],
      apply(g) { g.nexus.hp = Math.max(1, g.nexus.hp - 2); g.runBonusCoins += 3; } },

    // =========================================================================
    // 14 BRAND-NEW REMASTER UPGRADES!
    // =========================================================================
    { id: 'chain_lightning', name: 'Chain Lightning', cat: 'WEAPON', icon: 'lightning', accent: '#4ce8ff', tier: 0, isNew: true,
      desc: 'NEW — Hits arc crackling 1px pixel lightning bolts to up to 3 nearby enemies!',
      bullets: ['Arcs to 3 nearby foes (5 on Double)', 'Zaps past armored shields'],
      apply(g, isDbl) { g.stats.chainLightning += isDbl ? 5 : 3; } },

    { id: 'cryo_rounds', name: 'Cryo Rounds', cat: 'WEAPON', icon: 'cryo', accent: '#8ce0ff', tier: 0, isNew: true,
      desc: 'NEW — Frosted shells chill enemies by 50% and shatter frozen foes into ice shards!',
      bullets: ['Chills & slows enemies 50% for 2.5s', 'Frozen kills shatter into icy splash!'],
      apply(g) { g.flags.cryo = true; g.stats.shotDamage += 0.5; } },

    { id: 'gravity_well', name: 'Gravity Well', cat: 'WEAPON', icon: 'gravity', accent: '#b868ff', tier: 0, isNew: true,
      desc: 'NEW — Every 4th volley spawns a brief dark-violet singularity pulling enemies off the Nexus!',
      bullets: ['Pulls nearby enemies away from Nexus', 'Crushes grouped hordes for splash combos'],
      apply(g, isDbl) { g.flags.gravityWell = true; g.stats.gravityPower += isDbl ? 2 : 1; } },

    { id: 'orbital_saws', name: 'Orbital Sawblades', cat: 'TANK', icon: 'saw', accent: '#d0ddf2', tier: 0, isNew: true,
      desc: 'NEW — 3 spinning normal-mapped steel sawblades orbit your tank and shred Bugs!',
      bullets: ['+3 orbiting steel sawblades', 'Shreds bullet-immune Bugs & swarmers!'],
      apply(g, isDbl) { g.stats.sawCount += isDbl ? 5 : 3; } },

    { id: 'flamethrower', name: 'Flamethrower', cat: 'WEAPON', icon: 'flame', accent: '#ff7a28', tier: 0, isNew: true,
      desc: 'NEW — Ignites enemies with roaring Bayer-lit ember cones that burn right through armor!',
      bullets: ['Ember cone burns enemies over time', 'Melts Bugs & Plagues!', 'Fire cooldown × 0.45'],
      apply(g) { g.flags.flamethrower = true; g.stats.shotInterval *= 0.45; } },

    { id: 'tesla_nexus', name: 'Tesla Nexus', cat: 'NEXUS', icon: 'lightning', accent: '#38e8ff', tier: 0, isNew: true,
      desc: 'NEW — The Nexus auto-zaps the closest encroaching enemy with high-voltage pixel lightning!',
      bullets: ['Auto-zaps enemies within 115px', 'Double: faster arcs & +2 chain jumps'],
      apply(g, isDbl) { g.nexus.teslaLevel += isDbl ? 2 : 1; } },

    { id: 'prism_split', name: 'Prism Split', cat: 'WEAPON', icon: 'pierce', accent: '#98e2ff', tier: 0, isNew: true,
      desc: 'NEW — Bullets refract mid-flight into 2 angled prism rounds!',
      bullets: ['Projectiles split ×2 mid-flight', 'Wild synergy with Bouncy & Ceramic'],
      apply(g) { g.flags.prismSplit = true; } },

    { id: 'valkyrie_drones', name: 'Valkyrie Drones', cat: 'MINION', icon: 'nexusGun', accent: '#68b4ff', tier: 0, isNew: true,
      desc: 'NEW — Deploys 2 autonomous cobalt hover-drones orbiting & defending the Nexus!',
      bullets: ['+2 hovering auto-aiming Nexus drones', 'Fires fast precision bolts at nearest foe'],
      apply(g, isDbl) { g.spawnValkyrieDrones(isDbl ? 4 : 2); } },

    { id: 'shockwave_dash', name: 'Shockwave Dash', cat: 'TANK', icon: 'explode', accent: '#ff9638', tier: 0, isNew: true,
      desc: 'NEW — Your [Shift] Dash unleashes a fiery kinetic shockwave that blasts & crushes Bugs!',
      bullets: ['Dash detonates 65px shockwave ring', 'Shortens Dash cooldown by 35%'],
      apply(g) { g.flags.shockwaveDash = true; g.stats.dashCooldown *= 0.65; } },

    { id: 'vampiric_shields', name: 'Aegis Crystal', cat: 'NEXUS', icon: 'shield', accent: '#58f0ff', tier: 1, isNew: true,
      desc: 'NEW — Every 14 kills weaves a shimmering hex-barrier around the Nexus blocking 1 full hit!',
      bullets: ['+1 instant Nexus Shield charge', 'Regenerates 1 shield every 14 kills (max 4)'],
      apply(g, isDbl) { g.flags.aegisShield = true; g.nexus.shields = Math.min(4, g.nexus.shields + (isDbl ? 2 : 1)); } },

    { id: 'ricochet_magnet', name: 'Homing Rounds', cat: 'WEAPON', icon: 'bounce', accent: '#ffba52', tier: 1, isNew: true,
      desc: 'NEW — Bullets curve magnetically toward nearby enemies while flying!',
      bullets: ['Bullets gently steer toward targets', 'Unlocks insane Bouncy + Shotgun sweeps'],
      apply(g, isDbl) { g.stats.homingStrength += isDbl ? 4.5 : 2.6; } },

    { id: 'bunker_turret', name: 'Bunker Turret', cat: 'MINION', icon: 'nexusGun', accent: '#f0be58', tier: 1, isNew: true,
      desc: 'NEW — Drops an automated brass Sentry Turret right where you stand, and every 2 waves!',
      bullets: ['Instant deployable Brass Turret', 'Deploys another every 2 waves (max 5)'],
      apply(g, isDbl) { g.flags.bunkerTurrets = true; g.spawnBunkerTurret(g.tank.x, g.tank.y); if (isDbl) g.spawnBunkerTurret(g.tank.x + 22, g.tank.y); } },

    { id: 'overclock_core', name: 'Overclock Core', cat: 'TANK', icon: 'rapid', accent: '#ffe052', tier: 2, isNew: true,
      desc: 'NEW — Rapid kills charge Overdrive; at 18× combo your tank blazes at 2× fire rate for 5s!',
      bullets: ['18-kill streak triggers 5s Golden Overdrive', '2× fire rate + blazing warm aura'],
      apply(g) { g.flags.overclock = true; } },

    { id: 'golden_touch', name: 'Golden Touch', cat: 'CHAOS', icon: 'coin', accent: '#ffdc58', tier: 2, isNew: true,
      desc: 'NEW — Enemies have a 12% chance to drop gleaming physical Coins right onto the arena floor!',
      bullets: ['12% kill chance → physical Coin pickup', 'Drive over Coins to bank them instantly'],
      apply(g, isDbl) { g.stats.goldDropChance += isDbl ? 0.22 : 0.12; } },
  ];

  // =========================================================================
  // 18 PERMANENT COIN HEAVY UPGRADES (15 Classics + 3 New Remaster!)
  // =========================================================================
  const HEAVY_UPGRADES = [
    { id: 'lucky_day', name: 'Lucky Day', cost: 5, icon: 'chaos',
      desc: 'Start every single run by immediately drafting an upgrade before Wave 1.' },
    { id: 'live_long', name: 'Live Long & Ignorant', cost: 5, icon: 'heart',
      desc: 'Begin every run with +5 extra starting Nexus HP.' },
    { id: 'dream_stars', name: 'Dream of Stars', cost: 7, icon: 'nexus',
      desc: 'Unlocks Tier-1 Exotic Upgrades (Ammo Vault, Chaos, Lucky Nexus, Homing, Aegis, Bunker Turret).' },
    { id: 'amberlance', name: 'Amberlance', cost: 7, icon: 'heart',
      desc: 'Slain enemies occasionally drop pulsing pixel Medkits (+1..3 Nexus HP).' },
    { id: 'cautious_warrior', name: 'Cautious Warrior', cost: 7, icon: 'shield', toggleable: true,
      desc: 'Toggleable: Cuts enemy swarm size in half for chill runs.' },
    { id: 'bold_champion', name: 'Bold Champion', cost: 9, icon: 'skull', toggleable: true,
      desc: 'Toggleable: Doubles enemy swarms for chaotic action & +40% Coins!' },
    { id: 'apprentice', name: 'The Apprentice', cost: 10, icon: 'rapid',
      desc: 'Guarantees an Upgrade Draft after EVERY single cleared wave (100% instead of 78%).' },
    { id: 'autumn_child', name: 'Autumn Child', cost: 10, icon: 'heart',
      desc: 'Begin every run with +10 additional starting Nexus HP.' },
    { id: 'winter_storm', name: 'Winter Storm', cost: 10, icon: 'multi',
      desc: 'Start every run firing 2 bullets per volley right from Wave 1.' },
    { id: 'caremaker', name: 'Cautious Caremaker', cost: 12, icon: 'coin',
      desc: 'Doubles the Coins you earn at the end of every run!' },
    { id: 'long_term', name: 'Long-Term Relationship', cost: 15, icon: 'chaos',
      desc: 'Awards a massive random stat blessing automatically at Waves 10, 20, 30, and 40!' },
    { id: 'stubbornery', name: 'Ancient Stubbornery', cost: 15, icon: 'shield',
      desc: '12% chance any wave spawns as a tiny breather wave.' },
    { id: 'incredible_feat', name: 'Incredible Feat', cost: 20, icon: 'lightning',
      desc: 'Unlocks Tier-2 Legendary Upgrades (Unpossible!, The Future, Scarecrew, Shoot Gun, Overclock, Golden Touch).' },
    { id: 'new_challenger', name: 'A New Challenger', cost: 22, icon: 'skull',
      desc: 'Summons colossal 5× Omega Megabug mega-bosses at Waves 25 & 50 (+15 bonus Coins!).' },
    { id: 'rainblow', name: 'Rainblow Load', cost: 18, icon: 'tank',
      desc: 'Unlocks all 8 normal-mapped Tank Paint finishes in the garage!' },
    // 3 NEW REMASTER HEAVY UPGRADES
    { id: 'tactical_reroll', name: 'Tactical Reroll', cost: 8, icon: 'chaos', isNew: true,
      desc: 'NEW — Grants 1 FREE upgrade reroll on every single Upgrade Draft!' },
    { id: 'arena_architect', name: 'Arena Architect', cost: 6, icon: 'ceramic', isNew: true,
      desc: 'NEW — Choose any of the 5 Fortress Arenas directly from the Main Menu.' },
    { id: 'overdrive_thrusters', name: 'Overdrive Thrusters', cost: 12, icon: 'speed', isNew: true,
      desc: 'NEW — Cuts Tank [Shift] Dash cooldown by 40% and boosts dash ram force!' },
  ];

  // =========================================================================
  // 29 ENEMIES & BOSSES (Classic Scratch Roster + Brand-New Remaster Roster)
  // =========================================================================
  const ENEMIES = {
    mini: { name: 'Mini', unlockWave: 1, hp: 1, speed: 44, dmg: 1, r: 7, tag: 'BASIC',
      desc: 'Classic goofy round blob. Wanders clumsily before waddling straight at your Nexus.' },
    junior: { name: 'Junior', unlockWave: 8, hp: 1, speed: 52, dmg: 1, r: 5, tag: 'SWARM', noDirectSpawn: true,
      desc: 'Tiny spawnling birthed by Spawners and the Hive Matriarch.' },
    hater: { name: 'Hater', unlockWave: 2, hp: 2, speed: 50, dmg: 1, r: 8, tag: 'BRAWLER',
      desc: 'Grumpy crimson brawler. Tougher than a Mini and heads directly for the Nexus.' },
    speeder: { name: 'Speeder', unlockWave: 3, hp: 1, speed: 78, dmg: 1, r: 7, tag: 'FAST',
      desc: 'Golden high-velocity dart blob that zips across the courtyard.' },
    feeder: { name: 'Feeder', unlockWave: 4, hp: 3, speed: 38, dmg: 2, r: 10, tag: 'HEAVY',
      desc: 'Chubby magenta glutton that bites 2 full HP off your Nexus if it arrives!' },
    sniper: { name: 'Sniper', unlockWave: 5, hp: 2, speed: 48, dmg: 1, r: 8, tag: 'RANGED',
      desc: 'Locks onto your Nexus from 105px away, paints a sightline, and lunges in!' },
    bug: { name: 'Armored Bug', unlockWave: 6, hp: 2, speed: 44, dmg: 1, r: 8, tag: 'ARMORED', bulletImmune: true,
      desc: 'Deflects normal bullets! Crush it by ramming with your Tank, explosions, fire, lightning, or minions.' },
    cloaker: { name: 'Cloaker', unlockWave: 7, hp: 2, speed: 52, dmg: 1, r: 8, tag: 'STEALTH',
      desc: 'Phases in and out via checkerboard stealth stipple as it sneaks up.' },
    spawner: { name: 'Spawner', unlockWave: 8, hp: 4, speed: 34, dmg: 1, r: 11, tag: 'SUMMONER',
      desc: 'Hive mother that wanders the floor birthing waves of Juniors until eliminated.' },
    eye: { name: 'The Eye', unlockWave: 9, hp: 3, speed: 54, dmg: 1, r: 8, tag: 'HUNTER',
      desc: 'Bloodshot floating eyeball that locks onto YOUR TANK to bully and shove you off aim!' },
    dodger: { name: 'Dodger', unlockWave: 10, hp: 2, speed: 58, dmg: 1, r: 7, tag: 'AGILE',
      desc: 'Mint acrobat that sidesteps incoming bullets when it spots them approaching!' },
    flashlight: { name: 'Flashlight', unlockWave: 11, hp: 2, speed: 68, dmg: 1, r: 7, tag: 'ERRATIC',
      desc: 'Luminous golden moth casting warm light as it weaves wildly toward the Nexus.' },
    roundabout: { name: 'Roundabout', unlockWave: 12, hp: 3, speed: 56, dmg: 1, r: 8, tag: 'FLANKER',
      desc: 'Hugs the outer fortress walls all the way around to flank the Nexus from the sides!' },
    bomber: { name: 'Bomber', unlockWave: 13, hp: 2, speed: 50, dmg: 3, r: 8, tag: 'NEW', isNew: true,
      desc: 'NEW — Volatile ticking gremlin! Snipe it inside enemy packs for a chain-reaction blast, or lose 3 HP!' },
    ninja: { name: 'Ninja', unlockWave: 14, hp: 2, speed: 62, dmg: 1, r: 7, tag: 'EVASIVE',
      desc: '50% chance to smoke-poof dodge standard bullets. Hit it with splash, beams, or ramming!' },
    smaller: { name: 'Smaller', unlockWave: 15, hp: 1, speed: 68, dmg: 1, r: 4, tag: 'TINY',
      desc: 'Microscopic crimson menace. Blink and it slips right through your volley.' },
    blackplague: { name: 'Black Plague', unlockWave: 16, hp: 4, speed: 42, dmg: 2, r: 9, tag: 'IMMUNE', bulletImmune: true,
      desc: 'Toxic shadow orb immune to normal bullets. Destroy with explosions, beams, fire, minions, or ramming!' },
    shieldbearer: { name: 'Shieldbearer', unlockWave: 17, hp: 4, speed: 40, dmg: 1, r: 9, tag: 'NEW', isNew: true,
      desc: 'NEW — Carries a brass riot-shield that ricochets frontal bullets! Flank, bounce, or pierce it.' },
    hider: { name: 'Hider', unlockWave: 18, hp: 3, speed: 58, dmg: 2, r: 8, tag: 'SNEAKY',
      desc: 'Darts into a bottom fortress corner and camps for 6 seconds before ambushing!' },
    healer: { name: 'Healer', unlockWave: 19, hp: 3, speed: 42, dmg: 1, r: 8, tag: 'NEW', isNew: true,
      desc: 'NEW — Emerald mystic projecting pixel tethers that heal nearby enemies. Eliminate first!' },
    yolo: { name: 'Yolo', unlockWave: 20, hp: 2, speed: 108, dmg: 1, r: 7, tag: 'CHAOS',
      desc: 'Blazing orange pinball maniac ricocheting off fortress walls at breakneck speed!' },
    frostmite: { name: 'Frostmite', unlockWave: 21, hp: 3, speed: 56, dmg: 1, r: 7, tag: 'NEW', isNew: true,
      desc: 'NEW — Crystalline ice spider that chills your Tank treads if it bumps into you!' },
    derspieler: { name: 'DerSpieler', unlockWave: 22, hp: 4, speed: 56, dmg: 2, r: 9, tag: 'STRIKER',
      desc: 'Charges from 140px out and rockets straight at the Nexus crystal!' },
    superbug: { name: 'Superbug', unlockWave: 24, hp: 3, speed: 48, dmg: 2, r: 10, tag: 'RAM ONLY', ramOnly: true,
      desc: 'Golden dreadnought beetle — ONLY killable by ramming with your Tank (or Laser-Shield / Sawblades)!' },
    painter: { name: 'Painter', unlockWave: 26, hp: 4, speed: 50, dmg: 1, r: 8, tag: 'ARTIST',
      desc: 'Paints permanent bright-yellow pixel trails across the arena floor and bursts in a giant splat!' },

    // --- MILESTONE BOSSES ---
    juggernaut: { name: 'Iron Juggernaut', unlockWave: 10, hp: 55, speed: 24, dmg: 8, r: 21, tag: 'BOSS', isBoss: true, isNew: true,
      desc: 'WAVE 10 BOSS — Riveted steel siege ram that shakes the fortress and spawns armored escorts!' },
    matriarch: { name: 'Hive Matriarch', unlockWave: 20, hp: 105, speed: 22, dmg: 10, r: 21, tag: 'BOSS', isBoss: true, isNew: true,
      desc: 'WAVE 20 BOSS — Pulsing brood queen birthing relentless swarms of Juniors and Bugs!' },
    prism: { name: 'Prism Overlord', unlockWave: 30, hp: 165, speed: 28, dmg: 12, r: 20, tag: 'BOSS', isBoss: true, isNew: true,
      desc: 'WAVE 30 BOSS — Crystalline monolith that periodically teleports across lanes and reflects stray fire!' },
    megabug: { name: 'Omega Megabug', unlockWave: 25, hp: 130, speed: 26, dmg: 15, r: 20, tag: 'BOSS', isBoss: true,
      desc: 'CLASSIC MEGA-BOSS — 4-stage cracking armored titan! Also invades during 1000+ HP Wall-Breach chaos!' },
  };

  const TANK_PAINTS = ['emerald', 'crimson', 'cobalt', 'brass', 'amethyst', 'frost', 'obsidian', 'coral'];

  const OH_GOD_LINES = [
    'OH GOD!', 'MY BEST FRIEND!', 'NOT THE WHIRLY THINGY!', 'WHOOPS!',
    'CRITICAL PIXEL FAILURE', 'NEXUS GO BOOM', 'GG NO RE', 'WELL THAT ESCALATED',
  ];

  return {
    ARENA_W,
    ARENA_H,
    WALL_T,
    ARENAS,
    UPGRADES,
    HEAVY_UPGRADES,
    ENEMIES,
    TANK_PAINTS,
    OH_GOD_LINES,
    buildPerimeterWalls,
  };
})();
