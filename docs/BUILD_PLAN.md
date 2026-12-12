# Build Plan — Harbor Night Prowl Harbor Area

## Mechanics from source (implemented faithfully)
- Player speeds: sneak .5-1, walk 1.3-1.5, run 3-3.5, crouch 1, roll 3-4 m/s
- Weapons: M16 (25rd, 7.5/s, dmg15, 75-200m atten), Beretta (12rd, 5/s,
  dmg15, 40-80m), Shotgun (10rd, 1.5/s, 15 pellets dmg3, 15-30m, 6.5° spread)
- Recoil error per shot with recovery; reload; weapon cycle order m16→beretta→shotgun
- Melee: strike/kick dmg15, 1.5-1.7m reach, front arc; backstab +100 bonus
- Enemy state machine: patrol/idle → alert (vision cone 40°/90°, distance
  attenuation 20-50m, light-dependent) → fight (strafe, shoot bursts,
  melee <1.6m, evade, retreat when hp<lowHp & chicken roll)
- Per-enemy knobs from harbor_area.lua: stupidity, aggressiveness, chicken,
  shootDelay, aimInaccuracy, healthLowThreshold, hearingLimit, visionLimit
- Noise: footsteps scaled by material (SAND/STONE/WOOD/METAL) and speed;
  gunshots ~30m; explosions 40m
- Breakables: barrels/crates/gas (60hp, 150/100dmg r10m), eboxes (20hp)
- Win: reach end trigger (pier exit); lose: hp 0

## Adaptation
Top-down 2D canvas instead of 3rd-person DirectX9 — same systems, readable
stealth gameplay. 1m = 14px, night lighting with lamp radius + vision cones.

## Verification
- `node game/tests/smoke.js`: 21 assertions (movement, walls, weapons,
  pellets, damage, backstab, vision on/off, hearing, explosion, win, lose,
  60s soak)
- BFS walkability: exit reachable from start; all patrol nodes unblocked
