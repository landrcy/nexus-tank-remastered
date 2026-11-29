/* ==========================================================================
   sfx.js — Real CC0 Foley Audio Engine (Zero Synthesized Oscillators)
   Pooled HTML5 <audio> elements with preservesPitch = false tape pitch shifts,
   velocity/intensity power-curve volume mapping, and minGap anti-spam.
   ========================================================================== */

window.NTR = window.NTR || {};

window.NTR.SFX = (() => {
  let muted = false;
  let unlocked = false;

  const POOL_SIZE = 6;
  const pools = {};
  const lastPlayed = {};

  // Curated groups mapped to real recorded CC0 1.0 files in sounds/
  const GROUPS = {
    plop: ['plop_1.mp3', 'plop_2.mp3', 'plop_3.mp3', 'plop_4.mp3'],
    pop: ['pop_1.mp3', 'pop_2.mp3', 'pop_3.mp3', 'pop_4.mp3'],
    boom: ['boom.mp3'],
    firecracker: ['firecracker.mp3'],
    crash: ['crash.mp3'],
    rumble: ['rumble.ogg'],
    glass: ['glass_crack.mp3'],
    ice: ['ice_1.mp3', 'ice_2.mp3'],
    laser: ['laser.mp3'],
    laserOn: ['laserOn.ogg'],
    zoom: ['zoom.ogg'],
    dyson: ['dyson.ogg'],
    metal: ['metal1.mp3', 'metal2.mp3'],
    clink: ['clink_1.mp3', 'clink_2.mp3', 'clink_3.mp3'],
    thump: ['thump.mp3'],
    knock: ['knock_1.mp3', 'knock_2.mp3'],
    coin: ['coin.mp3'],
    coins: ['coins.mp3'],
    chime: ['chime_1.mp3', 'chime_2.mp3', 'chime_3.mp3'],
    magic: ['magic1.mp3', 'magic2.mp3', 'magic3.mp3'],
    spell: ['spell.mp3'],
    whoosh: ['whoosh_1.mp3', 'whoosh_2.mp3'],
    fire: ['fire.mp3'],
    click: ['click.ogg'],
    select: ['select.mp3'],
    scroll: ['scroll.ogg'],
    bell: ['bell.mp3'],
  };

  function buildPools() {
    for (const [group, files] of Object.entries(GROUPS)) {
      pools[group] = files.map((file) => {
        const list = [];
        for (let i = 0; i < POOL_SIZE; i++) {
          const a = new Audio(`sounds/${file}`);
          a.preload = 'auto';
          a.preservesPitch = false;
          a.mozPreservesPitch = false;
          a.webkitPreservesPitch = false;
          list.push(a);
        }
        return { list, idx: 0 };
      });
    }
  }

  function impactVol(speed, minSpd, maxSpd, maxVol) {
    if (speed <= minSpd) return 0;
    const t = Math.min(1, (speed - minSpd) / Math.max(1, maxSpd - minSpd));
    return maxVol * Math.pow(t, 1.85);
  }

  function unlock() {
    if (unlocked) return;
    unlocked = true;
  }

  function play(group, { vol = 0.45, rate = 1.0, jitter = 0.08, minGap = 0.04 } = {}) {
    if (muted || !pools[group]) return;
    const now = performance.now() * 0.001;
    const prev = lastPlayed[group] || 0;
    if (now - prev < minGap) return;
    lastPlayed[group] = now;

    const variants = pools[group];
    const variant = variants[Math.floor(Math.random() * variants.length)];
    const audio = variant.list[variant.idx];
    variant.idx = (variant.idx + 1) % variant.list.length;

    try {
      audio.pause();
      audio.currentTime = 0;
      const pitch = Math.max(0.35, Math.min(2.6, rate * (1 + (Math.random() * 2 - 1) * jitter)));
      audio.playbackRate = pitch;
      audio.preservesPitch = false;
      audio.mozPreservesPitch = false;
      audio.webkitPreservesPitch = false;
      audio.volume = Math.max(0, Math.min(1, vol));
      const p = audio.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) {
      // Ignore autoplay errors before first interaction
    }
  }

  // Domain-specific Foley presets (layered real CC0 recordings)
  const api = {
    init() {
      buildPools();
      const saved = localStorage.getItem('ntr_muted');
      if (saved === '1') muted = true;
    },
    unlock,
    isMuted: () => muted,
    setMuted(v) {
      muted = !!v;
      localStorage.setItem('ntr_muted', muted ? '1' : '0');
    },
    toggleMute() {
      api.setMuted(!muted);
      return muted;
    },
    impactVol,
    play,

    shot(sizeScale = 1, isFast = false) {
      const rate = isFast ? 1.45 : Math.max(0.55, 1.15 - (sizeScale - 1) * 0.35);
      play('plop', { vol: isFast ? 0.24 : 0.36, rate, jitter: 0.12, minGap: isFast ? 0.032 : 0.048 });
      if (sizeScale >= 1.7) {
        play('thump', { vol: 0.32, rate: 0.72, jitter: 0.08, minGap: 0.08 });
      }
    },
    akimboShot() {
      play('plop', { vol: 0.2, rate: 1.72, jitter: 0.14, minGap: 0.05 });
    },
    nexusShot() {
      play('clink', { vol: 0.22, rate: 1.55, jitter: 0.12, minGap: 0.055 });
    },
    beam() {
      play('laser', { vol: 0.44, rate: 0.92, jitter: 0.08, minGap: 0.08 });
      play('laserOn', { vol: 0.26, rate: 1.15, jitter: 0.06, minGap: 0.12 });
    },
    flame() {
      play('fire', { vol: 0.26, rate: 1.35, jitter: 0.15, minGap: 0.09 });
    },
    lightning() {
      play('glass', { vol: 0.24, rate: 2.1, jitter: 0.15, minGap: 0.05 });
      play('laser', { vol: 0.22, rate: 1.75, jitter: 0.12, minGap: 0.06 });
    },
    hit(armored = false) {
      if (armored) {
        play('metal', { vol: 0.34, rate: 1.4, jitter: 0.12, minGap: 0.045 });
      } else {
        play('pop', { vol: 0.28, rate: 1.15, jitter: 0.15, minGap: 0.035 });
      }
    },
    kill(isBoss = false) {
      if (isBoss) {
        play('boom', { vol: 0.75, rate: 0.65, jitter: 0.05, minGap: 0.1 });
        play('crash', { vol: 0.65, rate: 0.78, jitter: 0.06, minGap: 0.1 });
      } else {
        play('pop', { vol: 0.38, rate: 0.92, jitter: 0.18, minGap: 0.03 });
      }
    },
    ceramicShatter() {
      play('glass', { vol: 0.32, rate: 1.65, jitter: 0.14, minGap: 0.045 });
    },
    cryoHit() {
      play('ice', { vol: 0.34, rate: 1.45, jitter: 0.12, minGap: 0.05 });
    },
    bounce() {
      play('clink', { vol: 0.26, rate: 1.65, jitter: 0.14, minGap: 0.04 });
    },
    explode(big = false) {
      play(big ? 'boom' : 'firecracker', { vol: big ? 0.65 : 0.44, rate: big ? 0.75 : 1.05, jitter: 0.12, minGap: 0.055 });
      if (big) play('rumble', { vol: 0.48, rate: 0.85, jitter: 0.08, minGap: 0.14 });
    },
    dash() {
      play('whoosh', { vol: 0.4, rate: 1.35, jitter: 0.1, minGap: 0.08 });
    },
    teleport() {
      play('zoom', { vol: 0.45, rate: 1.35, jitter: 0.08, minGap: 0.07 });
    },
    nexusHit(blocked = false) {
      if (blocked) {
        play('chime', { vol: 0.4, rate: 1.55, jitter: 0.08, minGap: 0.06 });
      } else {
        play('thump', { vol: 0.6, rate: 0.78, jitter: 0.08, minGap: 0.06 });
        play('glass', { vol: 0.4, rate: 0.88, jitter: 0.1, minGap: 0.08 });
      }
    },
    nexusExplode() {
      play('boom', { vol: 0.82, rate: 0.58, jitter: 0.02, minGap: 0.1 });
      play('crash', { vol: 0.7, rate: 0.7, jitter: 0.02, minGap: 0.1 });
      play('rumble', { vol: 0.65, rate: 0.65, jitter: 0.02, minGap: 0.1 });
    },
    wallBreach() {
      play('crash', { vol: 0.8, rate: 0.68, jitter: 0.04, minGap: 0.05 });
      play('boom', { vol: 0.7, rate: 0.72, jitter: 0.04, minGap: 0.05 });
      play('rumble', { vol: 0.6, rate: 0.78, jitter: 0.04, minGap: 0.05 });
    },
    coin(big = false) {
      play(big ? 'coins' : 'coin', { vol: 0.48, rate: big ? 1.0 : 1.08, jitter: 0.1, minGap: 0.045 });
    },
    heal() {
      play('chime', { vol: 0.45, rate: 1.25, jitter: 0.08, minGap: 0.06 });
    },
    upgradeOpen() {
      play('scroll', { vol: 0.45, rate: 1.15, jitter: 0.06, minGap: 0.08 });
    },
    upgradePick(isDouble = false) {
      play('magic', { vol: 0.52, rate: isDouble ? 1.28 : 1.05, jitter: 0.08, minGap: 0.06 });
      if (isDouble) play('chime', { vol: 0.48, rate: 1.4, jitter: 0.05, minGap: 0.06 });
    },
    waveStart(isBoss = false) {
      if (isBoss) {
        play('dyson', { vol: 0.58, rate: 0.8, jitter: 0.04, minGap: 0.2 });
        play('bell', { vol: 0.55, rate: 0.72, jitter: 0.03, minGap: 0.2 });
      } else {
        play('bell', { vol: 0.36, rate: 1.18, jitter: 0.06, minGap: 0.15 });
      }
    },
    cheer() {
      play('chime', { vol: 0.52, rate: 1.45, jitter: 0.1, minGap: 0.05 });
      play('magic', { vol: 0.42, rate: 1.35, jitter: 0.1, minGap: 0.05 });
    },
    necromancy() {
      play('spell', { vol: 0.32, rate: 0.9, jitter: 0.12, minGap: 0.07 });
    },
    mineArm() {
      play('knock', { vol: 0.24, rate: 1.5, jitter: 0.1, minGap: 0.06 });
    },
    uiClick() {
      play('click', { vol: 0.35, rate: 1.15, jitter: 0.06, minGap: 0.04 });
    },
    uiSelect() {
      play('select', { vol: 0.42, rate: 1.05, jitter: 0.06, minGap: 0.05 });
    },
    overdrive() {
      play('dyson', { vol: 0.55, rate: 1.25, jitter: 0.04, minGap: 0.2 });
    },
    shardBounce(speed) {
      const v = impactVol(speed, 28, 220, 0.18);
      if (v > 0.03) play('knock', { vol: v, rate: 1.45, jitter: 0.2, minGap: 0.07 });
    },
  };

  return api;
})();
