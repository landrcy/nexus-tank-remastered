# Nexus Tank Remastered

Pure pixel-art wave-defense tank shooter inspired by thebananaboy's classic Scratch game **Nexus Tank (Upgrade spaghetti)**, rebuilt on the **Pixel Toybox** rendering, lighting, destruction, and CC0 Foley audio architecture.

**Play:** https://landrcy.github.io/nexus-tank-remastered/

## Features

- **Procedural 3D Normal-Mapped Pixel Art:** Dynamic local-space Blinn-Phong lighting, 2×2 checkerboard ramps, 1px dark tinted ink outlines, and quantized LRU offscreen caching for rock-solid 60 FPS.
- **4×4 Bayer-Dithered Dynamic Lighting:** Moody lit stone fortress with flickering braziers, glowing cyan Nexus aura, warm muzzle flashes, laser beams, explosions, and a `[L]` Dusk/Bright toggle.
- **Organic Voronoi Destruction (Zero Early Deletion):** Defeated enemies and bosses burst into tumbling Voronoi pixel chunks that bake permanently onto the fortress floor alongside scorch craters, tread marks, and Painter splatters.
- **66 Wild Upgrades ("Upgrade Spaghetti"):** 52 classic fan-favorites + 14 brand-new Remaster upgrades (`Chain Lightning`, `Cryo Rounds`, `Gravity Well`, `Orbital Sawblades`, `Flamethrower`, `Tesla Nexus`, `Prism Split`, `Valkyrie Drones`, `Shockwave Dash`, `Aegis Crystal`, `Homing Rounds`, `Bunker Turret`, `Overclock Core`, `Golden Touch`) plus `DOUBLE`, `+5 HP`, `CURSED`, and `MORE!` card modifiers.
- **29 Quirky Enemies & 4 Milestone Bosses:** Classic Snipers, bullet-immune Bugs, RAM-ONLY Superbugs, Spawners, Eyes, Ninjas, Painters, plus new Bombers, Shieldbearers, Healers, Frostmites, and bosses (`Iron Juggernaut`, `Hive Matriarch`, `Omega Megabug`, `Prism Overlord`).
- **18 Permanent Coin Heavy Upgrades:** Including Tank Paint finishes (`Rainblow Load`), `Arena Architect` (5 Fortress Arenas), `Tactical Reroll`, and `Overdrive Thrusters`.
- **Classic Easter Eggs:** Interactive animated Main Menu with the **Fancy!** Cheerleader button, Pull-Down Self-Destruct Lever, and the secret **1000+ HP Wall-Breach** note that physically shatters the fortress walls into Voronoi stone chunks!
- **Real CC0 Foley Audio Only:** 43 pooled CC0 1.0 recordings with tape-style pitch shifts (`preservesPitch = false`) and zero synthesized oscillators.

## Controls

- `WASD` / Arrow Keys — Drive Tank
- `Mouse` + `Hold Left-Click` — Aim & Fire (hold to charge with *Charge Shot*)
- `Shift` — Tactical Dash (crushes Bugs & Superbugs!)
- `Space` — Rush next wave (or blink-teleport to cursor with *Unpossible!*)
- `1` / `2` / `3` — Quick-pick Upgrade cards
- `L` — Toggle Moody Dusk / Bright Courtyard lighting
- `M` — Toggle SFX mute
- `P` / `Esc` — Pause
