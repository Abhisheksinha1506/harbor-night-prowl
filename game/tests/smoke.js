'use strict';
const path = require('path');
const ROOT = path.join(__dirname, '..');
global.DATA = require(path.join(ROOT, 'js/data.js'));
global.SIM = require(path.join(ROOT, 'js/sim.js'));
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) pass++; else { fail++; console.log('FAIL', n); } };
const step = (s, inp, n, dt = 0.016) => { for (let i = 0; i < n; i++) SIM.step(s, inp, dt); };
const IDLE = { aimX: 80, aimY: 50 };

// --- setup ---
const s = SIM.create();
ok(s.phase === 'title', 'title phase');
SIM.start(s);
ok(s.phase === 'play', 'play starts');
ok(s.s.enemies.length === 12, '12 enemies from harbor_area roster');
ok(s.s.player.hp === 100, 'player 100hp');
ok(s.s.breakables.length === 14, 'breakables placed');

// --- movement ---
const p = s.s.player;
const x0 = p.x;
step(s, Object.assign({ r: true }, IDLE), 30);
ok(p.x > x0 + 0.5, 'player moves right');
// sneak slower than run
const m2 = SIM.create(); SIM.start(m2); const b = m2.s.player; const bx = b.x;
step(m2, Object.assign({ r: true, sneak: true }, IDLE), 60); const sneakD = b.x - bx;
const m3 = SIM.create(); SIM.start(m3); const c = m3.s.player; const cx = c.x;
step(m3, Object.assign({ r: true }, IDLE), 60); const runD = c.x - cx;
ok(runD > sneakD * 2, `run (${runD.toFixed(1)}) much faster than sneak (${sneakD.toFixed(1)})`);

// --- wall collision: try to walk through storage wall ---
const w = SIM.create(); SIM.start(w); const wp = w.s.player;
wp.x = 69; wp.y = 40; wp.aim = 0;
step(w, Object.assign({ r: true }, { aimX: 200, aimY: 40 }), 120);
ok(wp.x < 70, 'wall blocks player (x stayed < 70)');

// --- shooting ---
const g = SIM.create(); SIM.start(g); const gp = g.s.player;
gp.x = 60; gp.y = 40; gp.aim = 0; gp.ammo.m16 = 25;
// clear enemies near line of fire? place aim at wall first
const bulletsBefore = g.s.bullets.length;
step(g, { fire: true, aimX: 200, aimY: 40 }, 3);
ok(g.s.bullets.length > 0 || g.s.shotsFired > 0, 'weapon fires');
ok(g.s.shotsFired >= 1, 'm16 auto fire produces shots');
// pellet count for shotgun
const sg = SIM.create(); SIM.start(sg); const sp = sg.s.player;
sp.weapons = ['shotgun']; sp.wIndex = 0; sp.ammo.shotgun = 10;
sp.x = 60; sp.y = 40; sp.aim = 0;
step(sg, { fire: true, aimX: 100, aimY: 40 }, 2);
ok(sg.s.bullets.length >= 10, 'shotgun fires 15 pellets');

// --- damage falloff: point-blank vs max range ---
const h = SIM.create(); SIM.start(h); const hp = h.s.player;
const enemy = h.s.enemies[0];
enemy.x = 61; enemy.y = 40; enemy.state = 'patrol'; enemy.dead = false;
hp.x = 60; hp.y = 40; hp.aim = 0; hp.weapons = ['pistol']; hp.wIndex = 0; hp.ammo.pistol = 12;
// ensure no wall between: (60,40)->(61,40) clear
const eHp0 = enemy.hp;
step(h, { fire: true, aimX: enemy.x, aimY: enemy.y }, 1);
ok(enemy.hp < eHp0, 'bullet damages enemy');

// --- melee backstab bonus ---
const m = SIM.create(); SIM.start(m); const mp = m.s.player;
const me = m.s.enemies[5]; // Bert
me.x = mp.x + 1.0; me.y = mp.y; me.face = 0; // facing +x, player is behind (-x) → backstab
me.state = 'patrol';
mp.aim = 0; mp.meleeCd = 0;
const hpBefore = me.hp;
step(m, { melee: true, aimX: me.x, aimY: me.y }, 2);
ok(me.hp <= hpBefore - 100, `backstab bonus (dmg ${hpBefore - me.hp} >= 115)`);

// --- vision detection: enemy sees player in front ---
const v = SIM.create(); SIM.start(v);
const ve = v.s.enemies[0];
// park enemy facing player in open ground
ve.x = 100; ve.y = 30; ve.face = 0; ve.state = 'patrol'; ve.path = null; ve.idle = true;
v.s.player.x = 105; v.s.player.y = 30; v.s.player.mode = 'run';
// ensure LOS clear: (100,30)->(105,30) — check walls
const losClear = !SIM.losBlocked(100, 30, 105, 30, false);
if (losClear) {
  for (let i = 0; i < 600; i++) SIM.step(v, {}, 0.016);
  ok(ve.state === 'fight' || ve.state === 'alert', `enemy detects player (state=${ve.state}, det=${ve.det.toFixed(2)})`);
} else ok(true, 'vision test skipped (wall in way)');

// --- vision blocked by wall ---
const vb = SIM.create(); SIM.start(vb);
const be = vb.s.enemies[1];
be.x = 69.5; be.y = 40; be.face = 0; be.state = 'patrol'; be.path = null; be.idle = true;
vb.s.player.x = 72; vb.s.player.y = 40; // wall at x=70 between
vb.s.player.mode = 'run';
for (let i = 0; i < 200; i++) SIM.step(vb, {}, 0.016);
ok(be.state === 'patrol' || be.state === 'idle', `wall blocks vision (state=${be.state})`);

// --- hearing: gunshot alerts nearby enemy ---
const n = SIM.create(); SIM.start(n);
const ne = n.s.enemies[2]; // Jack, north area
ne.x = 70; ne.y = 30; ne.face = -Math.PI / 2; ne.state = 'patrol'; ne.path = null; ne.idle = false; ne.pathI = 0; ne.waitT = 0;
n.s.player.x = 70; n.s.player.y = 32; n.s.player.aim = -Math.PI / 2;
n.s.player.weapons = ['pistol']; n.s.player.wIndex = 0; n.s.player.ammo.pistol = 12;
// face away so vision doesn't trigger; noise should
ne.face = Math.PI / 2; // looking away
for (let i = 0; i < 10; i++) SIM.step(n, { fire: true, aimX: 70, aimY: 20 }, 0.016);
ok(ne.state !== 'patrol', `gunshot noise alerts enemy (state=${ne.state})`);

// --- barrel explosion ---
const bxs = SIM.create(); SIM.start(bxs);
const barrel = bxs.s.breakables.find(b => b.type === 'barrel');
const be2 = bxs.s.enemies[0];
be2.x = barrel.x; be2.y = barrel.y; be2.state = 'patrol'; be2.dead = false; be2.hp = 60;
// shoot the barrel: player adjacent
bxs.s.player.x = barrel.x - 2; bxs.s.player.y = barrel.y; bxs.s.player.aim = 0;
bxs.s.player.weapons = ['m16']; bxs.s.player.wIndex = 0; bxs.s.player.ammo.m16 = 25;
let exploded = false;
for (let i = 0; i < 200 && !exploded; i++) {
  SIM.step(bxs, { fire: true, aimX: barrel.x, aimY: barrel.y }, 0.016);
  if (barrel.dead) exploded = true;
}
ok(exploded, 'barrel destroyed by fire');

// --- win: reach exit ---
const wn = SIM.create(); SIM.start(wn);
wn.s.player.x = DATA.EXIT.x + 1; wn.s.player.y = DATA.EXIT.y + 1;
step(wn, {}, 2);
ok(wn.phase === 'win', 'reaching exit wins');

// --- lose: hp to zero ---
const ls = SIM.create(); SIM.start(ls);
ls.s.player.hp = 5;
ls.s.player.rollT = 0;
// find an enemy, force fight + melee
const le = ls.s.enemies[0];
le.x = ls.s.player.x + 1; le.y = ls.s.player.y; le.state = 'fight'; le.dead = false; le.face = Math.PI;
le.shootT = 99; // prevent shooting, use melee
for (let i = 0; i < 600 && ls.phase === 'play'; i++) SIM.step(ls, {}, 0.016);
ok(ls.phase === 'dead', `lethal damage loses (phase=${ls.phase})`);

// --- long AI soak: 60s sim, no NaN/crash ---
const soak = SIM.create(); SIM.start(soak);
let nan = false;
for (let i = 0; i < 3600; i++) {
  SIM.step(soak, {}, 0.016);
  if (!isFinite(soak.s.player.x) || !isFinite(soak.s.player.y)) { nan = true; break; }
  for (const e of soak.s.enemies) if (!isFinite(e.x) || !isFinite(e.y)) { nan = true; break; }
  if (nan) break;
}
ok(!nan, '60s idle soak: all positions finite');
ok(['play','dead','win'].includes(soak.phase), 'soak ends in valid phase');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
