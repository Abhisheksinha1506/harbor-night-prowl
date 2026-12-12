// Enemy roster, weapon and tuning values derive from GPL-licensed scripts; see Credits in README.md.
'use strict';
// levels/harbor_area.lua. Units: meters; 1 m = PX px on screen.
const DATA = (() => {
  const PX = 14; // pixels per meter
  const WORLD = { w: 160, h: 100 };

  // ---- materials (from harbor_area.lua collisionMaterialTypes) ----
  // noise multipliers for footsteps; bullets: 'block' stops shots,
  // 'shootthrough' lets bullets pass (chainlink fences in the original)
  const MATERIALS = {
    SAND:  { noise: { sneak: 0.3, walk: 0.4, run: 0.5 }, color: '#b89a5e' },
    STONE: { noise: { sneak: 0.5, walk: 0.6, run: 0.7 }, color: '#6f6a63' },
    WOOD:  { noise: { sneak: 0.7, walk: 0.8, run: 0.9 }, color: '#7a5c3a' },
    METAL: { noise: { sneak: 0.9, walk: 1.0, run: 1.1 }, color: '#5a6470' },
  };
  // ground zones: [x,y,w,h,material] — first match wins
  const GROUND = [
    [0, 52, 58, 48, 'SAND'],      // sand lot, south-west
    [58, 0, 102, 100, 'STONE'],   // main yard + storage (stone/concrete)
    [58, 0, 12, 100, 'METAL'],    // dock edge strip
  ];

  // ---- walls / obstacles: [x,y,w,h,material,flags] flags: 'fence'=bullets pass ----
  const WALLS = [
    [0, 0, 160, 1, 'STONE'], [0, 99, 160, 1, 'STONE'], [0, 0, 1, 100, 'STONE'], [159, 0, 1, 100, 'STONE'],
    // storage building shell x70-148 y14-78, door gaps north & south
    [70, 14, 78, 1, 'STONE'], [70, 77, 30, 1, 'STONE'], [118, 77, 30, 1, 'STONE'],
    [70, 14, 1, 63, 'STONE'], [147, 14, 1, 63, 'STONE'],
    // interior shelf aisles (wood crates rows) inside storage
    [78, 26, 1, 40, 'WOOD'], [92, 26, 1, 40, 'WOOD'], [106, 26, 1, 40, 'WOOD'], [120, 26, 1, 40, 'WOOD'],
    [85, 30, 6, 3, 'WOOD'], [99, 44, 6, 3, 'WOOD'], [113, 30, 6, 3, 'WOOD'], [127, 50, 6, 3, 'WOOD'],
    [85, 60, 6, 3, 'WOOD'], [113, 62, 6, 3, 'WOOD'],
    // container stacks north yard
    [18, 10, 12, 3, 'METAL'], [34, 10, 12, 3, 'METAL'], [26, 16, 12, 3, 'METAL'],
    [44, 26, 12, 3, 'METAL'], [60, 12, 12, 3, 'METAL'],
    // fences around sand lot with two gaps
    [58, 52, 1, 20, 'METAL', 'fence'], [58, 80, 1, 19, 'METAL', 'fence'],
    [40, 52, 1, 20, 'METAL', 'fence'], [40, 80, 1, 19, 'METAL', 'fence'],
    [40, 52, 18, 1, 'METAL', 'fence'], [40, 71, 18, 1, 'METAL', 'fence'],
    // warehouse annex west of storage
    [66, 20, 1, 30, 'STONE'], [66, 50, 1, 20, 'STONE'],
    // scattered crates / pallets (solid)
    [10, 60, 4, 3, 'WOOD'], [20, 75, 4, 3, 'WOOD'], [30, 58, 4, 3, 'WOOD'],
    [50, 85, 5, 3, 'WOOD'], [14, 88, 5, 3, 'WOOD'],
    // forklift park NE of storage
    [150, 82, 8, 6, 'METAL'],
  ];

  // ---- breakables: [x,y,w,h,type] type: barrel|crate|gas|extinguisher|ebox ----
  const BREAKABLES = [
    [100, 20, 1.2, 1.2, 'barrel'], [102.5, 21, 1.2, 1.2, 'barrel'], [101, 23, 1.2, 1.2, 'gas'],
    [136, 70, 1.2, 1.2, 'barrel'], [138, 72, 1.2, 1.2, 'crate'],
    [76, 60, 1.5, 1.2, 'crate'], [94, 66, 1.5, 1.2, 'gas'], [122, 40, 1.5, 1.2, 'crate'],
    [88, 36, 1.0, 1.0, 'extinguisher'], [130, 24, 1.0, 1.0, 'extinguisher'],
    [144, 30, 1.2, 1.0, 'ebox'], [64, 34, 1.2, 1.0, 'ebox'],
    [24, 40, 1.2, 1.2, 'barrel'], [46, 44, 1.2, 1.2, 'crate'],
  ];
  const BREAKABLE_STATS = {
    barrel:      { hp: 60, dmg: 150, radius: 10, noise: 100, noiseDist: 40 },
    crate:       { hp: 60, dmg: 100, radius: 10, noise: 100, noiseDist: 40 },
    gas:         { hp: 60, dmg: 150, radius: 10, noise: 100, noiseDist: 40 },
    extinguisher:{ hp: 60, dmg: 100, radius: 10, noise: 100, noiseDist: 40 },
    ebox:        { hp: 20, dmg: 0,   radius: 1,  noise: 100, noiseDist: 40 },
  };

  // ---- lamps (light sources; radius in meters) ----
  const LAMPS = [
    [20, 30, 14], [48, 48, 14], [80, 20, 12], [105, 45, 12], [130, 60, 12],
    [85, 70, 12], [140, 20, 12], [30, 70, 12], [152, 86, 12], [8, 20, 12],
  ];
  const AMBIENT_LIGHT = 0.18; // night harbor

  // ---- player (Jett, hero.lua / player_base.lua) ----
  const PLAYER = {
    hp: 100,
    radius: 0.35,
    speeds: { sneak: 0.75, walk: 1.4, run: 3.2, crouch: 1.0, roll: 3.8 },
    rollTime: 0.45,
    melee: { strike: { dmg: 15, reach: 1.7, arc: 2.1, knock: 4 }, kick: { dmg: 15, reach: 1.5, arc: 2.4, knock: 5 }, backstabBonus: 100 },
    meleeCooldown: 0.6,
    aimTurnSpeed: 720,          // deg/s — snappy top-down equivalent
    start: { x: 6, y: 50 },
  };

  // ---- weapons (weapons/*.lua + projectiles/*_shot.lua) ----
  // dmgAt(range): linear attenuation from attenStart to maxRange
  const WEAPONS = {
    m16:     { name: 'M16',     ammo: 25, mag: 25, rate: 7.5, auto: true,  pellets: 1,  dmg: 15, spread: 1.0, recoil: 0.75, recoilMax: 7, attenStart: 75, maxRange: 200, reload: 2.2, noise: 30, tracer: '#ffd54f' },
    pistol: { name: 'Pistol', ammo: 12, mag: 12, rate: 5,   auto: false, pellets: 1,  dmg: 15, spread: 0.4, recoil: 3,    recoilMax: 10, attenStart: 40, maxRange: 80,  reload: 1.6, noise: 30, tracer: '#a5d6a7' },
    shotgun: { name: 'Shotgun', ammo: 10, mag: 10, rate: 1.5, auto: false, pellets: 15, dmg: 3,  spread: 6.5, recoil: 10,   recoilMax: 12, attenStart: 15, maxRange: 30,  reload: 2.8, noise: 30, tracer: '#ff8a65' },
  };
  const BULLET_SPEED = 55; // m/s
  const RECOIL_RECOVER = 7.5; // deg/s

  // ---- enemies (levels/harbor_area.lua roster) ----
  // stats: hp 60 (thug.lua), weapon, patrol path (m), ai knobs from source
  const ENEMIES = [
    { name: 'Exit Guard Thug',   weapon: 'm16',     path: [[146, 46], [150, 42], [150, 54], [146, 58]], stupidity: .5, aggressiveness: 1.0, chicken: 0,   shootDelay: .12, aimErr: 10, lowHp: 10, visionFar: [20, 50], hearing: .45, vision: .05 },
    { name: 'Backup Thug',       weapon: 'm16',     path: [[138, 30], [142, 40], [136, 52], [140, 62]], stupidity: .5, aggressiveness: 1.0, chicken: 0,   shootDelay: .3,  aimErr: 10, lowHp: 10, visionFar: [20, 50], hearing: .45, vision: .05 },
    { name: 'Jack Thug',         weapon: 'm16',     path: [[60, 8], [90, 8], [120, 8], [140, 20]],  stupidity: .2, aggressiveness: .5, chicken: 0,   shootDelay: .2,  aimErr: 2,  lowHp: 0,  visionFar: [40, 55], hearing: .45, vision: .15 },
    { name: 'George Thug',       weapon: 'shotgun', path: null, pos: [144, 84],             stupidity: .2, aggressiveness: .8, chicken: .2, shootDelay: .2,  aimErr: 3,  lowHp: 33, visionFar: [20, 50], hearing: .45, vision: .05, idle: true },
    { name: 'Tim Thug',          weapon: 'shotgun', path: [[44, 60], [52, 60], [52, 68], [44, 68]], stupidity: .3, aggressiveness: .7, chicken: .1, shootDelay: .3,  aimErr: 4,  lowHp: 15, visionFar: [20, 50], hearing: .45, vision: .05 },
    { name: 'Bert Patrol',       weapon: 'pistol', path: [[126, 70], [132, 74], [124, 79.5], [118, 74.5]], stupidity: .25, aggressiveness: .5, chicken: .2, shootDelay: .3, aimErr: 4, lowHp: 15, visionFar: [20, 50], hearing: .58, vision: .05 },
    { name: 'Sam Thug',          weapon: 'shotgun', path: [[84, 90], [100, 92], [96, 86], [82, 84]], stupidity: .4, aggressiveness: .7, chicken: .2, shootDelay: .3,  aimErr: 4,  lowHp: 30, visionFar: [20, 50], hearing: .58, vision: .05, retreat: true },
    { name: 'Shooter Thug',      weapon: 'shotgun', path: [[20, 66], [30, 64], [34, 72], [22, 74]], stupidity: .5, aggressiveness: 1.0, chicken: 0, shootDelay: .3,  aimErr: 5,  lowHp: 10, visionFar: [20, 50], hearing: .58, vision: .05 },
    { name: 'Joe Thug',          weapon: 'shotgun', path: [[108, 20], [117, 21.5], [122, 36], [111, 34]], stupidity: .5, aggressiveness: 1.0, chicken: 0, shootDelay: .3,  aimErr: 5,  lowHp: 0,  visionFar: [20, 50], hearing: .58, vision: .05 },
    { name: 'Hart Thug',         weapon: 'pistol', path: [[142, 20], [146, 30], [144, 44], [138, 40]], stupidity: .5, aggressiveness: 1.0, chicken: 0, shootDelay: .3,  aimErr: 5,  lowHp: 10, visionFar: [20, 50], hearing: .45, vision: .05 },
    { name: 'Bill Thug',         weapon: 'pistol', path: [[16, 80], [28, 82], [36, 90], [20, 92]], stupidity: .5, aggressiveness: .8, chicken: .5, shootDelay: .5,  aimErr: 6,  lowHp: 45, visionFar: [20, 50], hearing: .25, vision: .15 },
    { name: 'Ron Thug',     weapon: 'pistol', pos: [62, 88],                          stupidity: .5, aggressiveness: .8, chicken: 0,   shootDelay: .3,  aimErr: 4,  lowHp: 0,  visionFar: [20, 50], hearing: .45, vision: .15, idle: true },
  ];
  const ENEMY = { hp: 60, radius: 0.35, patrolSpeed: 1.2, alertSpeed: 1.6, fightSpeed: 2.6, meleeRange: 1.6, visionInner: 40 * Math.PI / 180, visionOuter: 90 * Math.PI / 180, alertTime: 20, meleeDmg: 15, meleeBackstab: 115 };

  // ---- exit / objective ----
  const EXIT = { x: 154, y: 48, w: 4, h: 12, label: 'Pier Exit' };

  return { PX, WORLD, MATERIALS, GROUND, WALLS, BREAKABLES, BREAKABLE_STATS, LAMPS, AMBIENT_LIGHT, PLAYER, WEAPONS, BULLET_SPEED, RECOIL_RECOVER, ENEMIES, ENEMY, EXIT };
})();
if (typeof module !== 'undefined') module.exports = DATA;
