'use strict';
//  - player: sneak/walk/run/crouch/roll speeds, 3 weapons with real stats,
//    melee strike/kick with backstab bonus, shell distraction, noise by material
//  - enemies: patrol/idle -> alert (vision cone + hearing) -> fight
//    (strafe/shoot/melee/evade/retreat) state machine from thug_AI.lua
//  - breakables: barrels/crates/gas explode with AoE damage + noise
const SIM = (() => {
  const D = DATA;
  const TAU = Math.PI * 2;
  const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // ---------- geometry ----------
  function segHitsRect(x1, y1, x2, y2, r) {
    // slab test segment vs rect (r in meters)
    const dx = x2 - x1, dy = y2 - y1;
    let t0 = 0, t1 = 1;
    for (const [p, d, lo, hi] of [[x1, dx, r.x, r.x + r.w], [y1, dy, r.y, r.y + r.h]]) {
      if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return false; continue; }
      let a = (lo - p) / d, b = (hi - p) / d; if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return false;
    }
    return true;
  }
  function losBlocked(x1, y1, x2, y2, shootThroughOk) {
    for (const w of D.WALLS) {
      if (shootThroughOk && w[5] === 'fence') continue;
      if (segHitsRect(x1, y1, x2, y2, { x: w[0], y: w[1], w: w[2], h: w[3] })) return true;
    }
    return false;
  }
  function moveBlocked(x, y, r) {
    if (x < r || y < r || x > D.WORLD.w - r || y > D.WORLD.h - r) return true;
    for (const w of D.WALLS) {
      if (x > w[0] - r && x < w[0] + w[2] + r && y > w[1] - r && y < w[1] + w[3] + r) return true;
    }
    for (const b of state.breakables) {
      if (!b.dead && x > b.x - r - b.w / 2 && x < b.x + r + b.w / 2 && y > b.y - r - b.h / 2 && y < b.y + r + b.h / 2) return true;
    }
    return false;
  }
  function materialAt(x, y) {
    for (const g of D.GROUND) if (x >= g[0] && x < g[0] + g[2] && y >= g[1] && y < g[1] + g[3]) return g[4];
    return 'STONE';
  }
  function lightAt(x, y) {
    let l = D.AMBIENT_LIGHT;
    for (const [lx, ly, lr] of D.LAMPS) {
      const d = Math.hypot(x - lx, y - ly);
      if (d < lr) l = Math.max(l, 1 - d / lr);
    }
    return clamp(l, 0, 1);
  }

  // ---------- state ----------
  let state = null;
  function create() {
    return { phase: 'title', time: 0, kills: 0, shots: 0, msg: '', msgT: 0 };
  }
  function toast(w, m) { const u = w.ui || w; u.msg = m; u.msgT = 2; }

  function start(s) {
    const st = state = {
      phase: 'play', time: 0, kills: 0, shotsFired: 0, noise: [], parts: [],
      player: {
        x: D.PLAYER.start.x, y: D.PLAYER.start.y, vx: 0, vy: 0, r: D.PLAYER.radius,
        hp: D.PLAYER.hp, aim: 0, mode: 'run', weapons: ['m16', 'pistol', 'shotgun'],
        wIndex: 0, ammo: { m16: 25, pistol: 12, shotgun: 10 }, reloading: 0,
        recoil: 0, fireCd: 0, meleeCd: 0, rollT: 0, rollDx: 0, rollDy: 0,
        meleeAnim: 0, hurtT: 0, stepT: 0, peekT: 0, peekDx: 0, dead: false,
      },
      enemies: D.ENEMIES.map((e, i) => {
        const path = e.path || [[e.pos[0], e.pos[1]]];
        return {
          ...e, i, x: path[0][0], y: path[0][1], path, pathI: 1, waitT: 0,
          hp: D.ENEMY.hp, dead: false, state: e.idle ? 'idle' : 'patrol',
          det: 0, lastKnown: null, alertT: 0, fightT: 0, shootT: 0, meleeT: 0,
          strafeDir: 1, evadeT: 0, retreating: false, face: 0, scanT: 0,
        };
      }),
      bullets: [], shells: [], breakables: D.BREAKABLES.map(([x, y, w, h, t]) => ({ x, y, w, h, type: t, ...D.BREAKABLE_STATS[t], dead: false })),
    };
    st.ui = s;
    s.s = st;
    s.phase = 'play'; s.msg = 'Harbor Area — reach the pier exit'; s.msgT = 3;
  }

  // ---------- noise ----------
  // enemies hear noise events; radius scaled per-enemy by hearingLimit
  function emitNoise(s, x, y, radius, loud = 1) {
    s.noise.push({ x, y, radius, loud, t: 0.6 });
  }
  function stepNoise(s, dt) {
    for (let i = s.noise.length - 1; i >= 0; i--) {
      s.noise[i].t -= dt;
      if (s.noise[i].t <= 0) s.noise.splice(i, 1);
    }
  }
  function heardBy(enemy, n) {
    const d = Math.hypot(enemy.x - n.x, enemy.y - n.y);
    const r = n.radius * (1.3 - enemy.hearing * 0.9); // hearingLimit .05-.58
    return d < r;
  }

  // ---------- vision ----------
  function canSee(s, e, px, py) {
    const d = Math.hypot(e.x - px, e.y - py);
    const far = e.visionFar[1]; // meters
    if (d > far) return false;
    const ang = Math.atan2(py - e.y, px - e.x);
    const diff = Math.abs(angDiff(e.face, ang));
    if (diff > D.ENEMY.visionOuter) return false;
    if (losBlocked(e.x, e.y, px, py, false)) return false;
    return true;
  }
  // detection rate 0..1 per second while visible
  function visionRate(s, e, px, py) {
    const d = Math.hypot(e.x - px, e.y - py);
    const ang = Math.abs(angDiff(e.face, Math.atan2(py - e.y, px - e.x)));
    const cone = ang < D.ENEMY.visionInner ? 1 : clamp(1 - (ang - D.ENEMY.visionInner) / (D.ENEMY.visionOuter - D.ENEMY.visionInner), 0.15, 1);
    const distF = clamp(1.3 - d / e.visionFar[1], 0.1, 1);
    const light = lightAt(px, py); // player in darkness is harder to see
    const lightF = 0.25 + light * 0.75;
    const crouchF = s.player.mode === 'crouch' ? 0.55 : 1;
    return 1.6 * cone * distF * lightF * crouchF / (1 + e.vision * 8);
  }

  // ---------- player ----------
  function playerNoiseRadius(s) {
    const p = s.player;
    const speed = Math.hypot(p.vx, p.vy);
    if (speed < 0.2) return 0;
    const mode = p.rollT > 0 ? 'run' : p.mode;
    const mat = D.MATERIALS[materialAt(p.x, p.y)];
    const base = { sneak: 5, walk: 10, run: 18, crouch: 3 }[mode] || 10;
    return base * mat.noise[mode === 'crouch' ? 'sneak' : mode] / 0.7;
  }

  function updatePlayer(s, inp, dt) {
    const p = s.player;
    if (p.dead) return;
    s.time += dt;
    if (p.hurtT > 0) p.hurtT -= dt;
    if (p.meleeCd > 0) p.meleeCd -= dt;
    if (p.fireCd > 0) p.fireCd -= dt;
    if (p.recoil > 0) p.recoil = Math.max(0, p.recoil - D.RECOIL_RECOVER * dt);
    if (p.peekT > 0) {
      p.peekT -= dt;
      const nx = p.x + p.peekDx * 5 * dt, ny = p.y + p.peekDy * 5 * dt;
      if (!moveBlocked(nx, p.y, p.r)) p.x = nx;
      if (!moveBlocked(p.x, ny, p.r)) p.y = ny;
      return;
    }
    if (p.rollT > 0) {
      p.rollT -= dt;
      p.x += p.rollDx * D.PLAYER.speeds.roll * dt;
      p.y += p.rollDy * D.PLAYER.speeds.roll * dt;
      collideAxis(p, 0, 0); // clamp into bounds via moveBlocked below
      if (moveBlocked(p.x, p.y, p.r)) { p.x -= p.rollDx * D.PLAYER.speeds.roll * dt; p.y -= p.rollDy * D.PLAYER.speeds.roll * dt; }
      return;
    }
    if (p.reloading > 0) {
      p.reloading -= dt;
      if (p.reloading <= 0) p.ammo[p.weapons[p.wIndex]] = D.WEAPONS[p.weapons[p.wIndex]].mag; // reserve ammo unlimited
    }
    // aim toward mouse (world coords passed in inp.aimX/aimY)
    if (inp.aimX != null) p.aim = Math.atan2(inp.aimY - p.y, inp.aimX - p.x);
    // movement: screen-relative WASD, world axes
    let mx = (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
    let my = (inp.d ? 1 : 0) - (inp.u ? 1 : 0);
    const ml = Math.hypot(mx, my);
    if (ml > 0) { mx /= ml; my /= ml; }
    // mode: sneak hold / crouch toggle / walk hold(CAPSLOCK-ish 'wkey') / run
    let mode = 'run';
    if (inp.sneak) mode = 'sneak';
    else if (inp.crouchToggle) mode = 'crouch';
    else if (inp.walk) mode = 'walk';
    p.mode = mode;
    let sp = D.PLAYER.speeds[mode];
    // backpedal is slower (original: can't run flat-out backwards)
    const fx = Math.cos(p.aim), fy = Math.sin(p.aim);
    const fwd = mx * fx + my * fy;
    if (fwd < -0.3 && mode === 'run') sp *= 0.75;
    p.vx = mx * sp; p.vy = my * sp;
    collideAxis(p, p.vx * dt, 0);
    collideAxis(p, 0, p.vy * dt);
    // footstep noise
    if (ml > 0 && mode !== 'crouch') {
      p.stepT -= dt;
      if (p.stepT <= 0) {
        p.stepT = { sneak: 0.55, walk: 0.38, run: 0.26 }[mode];
        const r = playerNoiseRadius(s);
        if (r > 0) emitNoise(s, p.x, p.y, r);
      }
    }
    // reload
    if (inp.reload && p.reloading <= 0) {
      const wname = p.weapons[p.wIndex];
      if (p.ammo[wname] < D.WEAPONS[wname].mag) p.reloading = D.WEAPONS[wname].reload;
    }
    // weapon cycle
    if (inp.cycle) { p.wIndex = (p.wIndex + 1) % p.weapons.length; p.reloading = 0; }
    // fire
    const wname = p.weapons[p.wIndex];
    const w = D.WEAPONS[wname];
    if (inp.fire && p.fireCd <= 0 && p.reloading <= 0 && p.ammo[wname] > 0) {
      if (w.auto || !p.fireHeld) {
        fireWeapon(s, p, wname);
        p.fireHeld = true;
      }
    } else p.fireHeld = false;
    if (!inp.fire) p.fireHeld = false;
    // melee
    if (inp.melee && p.meleeCd <= 0) doMelee(s, p, 'strike', inp);
    if (inp.kick && p.meleeCd <= 0) doMelee(s, p, 'kick', inp);
    // roll
    if (inp.roll && p.rollT <= 0) {
      const dx = ml > 0 ? mx : Math.cos(p.aim), dy = ml > 0 ? my : Math.sin(p.aim);
      p.rollT = D.PLAYER.rollTime; p.rollDx = dx; p.rollDy = dy;
      emitNoise(s, p.x, p.y, 12);
    }
    // peek: quick sidestep perpendicular to aim
    if (inp.peekL && p.peekT <= 0) { p.peekT = 0.28; const a = p.aim + Math.PI / 2; p.peekDx = Math.cos(a); p.peekDy = Math.sin(a); }
    if (inp.peekR && p.peekT <= 0) { p.peekT = 0.28; const a = p.aim - Math.PI / 2; p.peekDx = Math.cos(a); p.peekDy = Math.sin(a); }
    // shell distraction
    if (inp.shell && s.shells.length < 3) {
      s.shells.push({ x: p.x, y: p.y, t: 0.7, tx: p.x + Math.cos(p.aim) * 6, ty: p.y + Math.sin(p.aim) * 6 });
      emitNoise(s, p.x, p.y, 6);
    }
  }
  // axis-separated move: slide along walls
  function collideAxis(p, dx, dy) {
    if (dx !== 0 && !moveBlocked(p.x + dx, p.y, p.r)) p.x += dx;
    if (dy !== 0 && !moveBlocked(p.x, p.y + dy, p.r)) p.y += dy;
  }

  function fireWeapon(s, p, wname) {
    const w = D.WEAPONS[wname];
    if (p.ammo[wname] <= 0) return;
    p.ammo[wname]--;
    p.fireCd = 1 / w.rate;
    p.recoil = Math.min(w.recoilMax, p.recoil + w.recoil);
    s.shotsFired++;
    const spreadBase = w.spread + p.recoil * 0.4;
    for (let i = 0; i < w.pellets; i++) {
      const a = p.aim + (Math.random() - 0.5) * 2 * spreadBase * Math.PI / 180 + (Math.random() - 0.5) * 0.02;
      s.bullets.push({
        x: p.x + Math.cos(a) * 0.6, y: p.y + Math.sin(a) * 0.6,
        vx: Math.cos(a) * D.BULLET_SPEED, vy: Math.sin(a) * D.BULLET_SPEED,
        dist: 0, maxDist: w.maxRange, dmg: w.dmg, attenStart: w.attenStart,
        owner: 'player', wname, life: w.maxRange / D.BULLET_SPEED + 0.1,
      });
    }
    emitNoise(s, p.x, p.y, w.noise);
    burst(s, p.x + Math.cos(p.aim) * 0.8, p.y + Math.sin(p.aim) * 0.8, '#ffca28', 3);
  }

  function doMelee(s, p, kind, inp) {
    const m = D.PLAYER.melee[kind];
    p.meleeCd = D.PLAYER.meleeCooldown;
    p.meleeAnim = 0.25;
    const reach = m.reach, arc = m.arc;
    let hitAny = false;
    for (const e of s.enemies) {
      if (e.dead) continue;
      const d = dist(p, e);
      if (d > reach + D.ENEMY.radius) continue;
      const ang = Math.atan2(e.y - p.y, e.x - p.x);
      const diff = Math.abs(angDiff(p.aim, ang));
      if (diff > arc / 2 + 0.3) continue;
      // backstab: attacker behind enemy's facing
      const behind = Math.abs(angDiff(e.face, Math.atan2(p.y - e.y, p.x - e.x))) > Math.PI * 0.65;
      const dmg = m.dmg + (behind ? D.PLAYER.melee.backstabBonus : 0);
      hurtEnemy(s, e, dmg, p.x, p.y);
      e.x += Math.cos(ang) * m.knock * 0.3; e.y += Math.sin(ang) * m.knock * 0.3;
      hitAny = true;
    }
    if (hitAny) burst(s, p.x + Math.cos(p.aim) * 1, p.y + Math.sin(p.aim) * 1, '#ef9a9a', 6);
    emitNoise(s, p.x, p.y, 5);
  }

  // ---------- enemies ----------
  function hurtEnemy(s, e, dmg, fx, fy) {
    if (e.dead) return;
    e.hp -= dmg;
    // getting shot reveals the player position
    e.lastKnown = { x: s.player.x, y: s.player.y };
    if (e.state === 'patrol' || e.state === 'idle') { e.state = 'alert'; e.alertT = 0; }
    else if (e.state === 'alert') e.det = Math.max(e.det, 0.6);
    if (e.hp <= 0) {
      e.dead = true; e.state = 'dead';
      s.kills++;
      toast(s, `${e.name} down`);
      burst(s, e.x, e.y, '#8d6e63', 14);
      emitNoise(s, e.x, e.y, 10);
    }
  }

  function updateEnemy(s, e, dt) {
    if (e.dead) return;
    e._ox = e.x; e._oy = e.y;
    const p = s.player;
    e.scanT -= dt;
    const seesPlayer = !p.dead && canSee(s, e, p.x, p.y);

    // perception: vision builds det, hearing snaps to alert
    if (seesPlayer) {
      e.det = Math.min(1, e.det + visionRate(s, e, p.x, p.y) * dt);
      e.lastKnown = { x: p.x, y: p.y };
    } else {
      e.det = Math.max(0, e.det - dt * 0.25);
    }
    for (const n of s.noise) {
      if (heardBy(e, n) && e.state !== 'fight') {
        e.lastKnown = { x: n.x, y: n.y };
        if (e.state === 'patrol' || e.state === 'idle') { e.state = 'alert'; e.alertT = 0; }
        else if (e.state === 'alert') e.det = Math.max(e.det, 0.4);
      }
    }

    if (e.state === 'patrol' || e.state === 'idle') {
      if (e.det >= 1 || (e.state === 'idle' && seesPlayer && e.det > 0.5)) { e.state = 'alert'; e.alertT = 0; e.lastKnown = { x: p.x, y: p.y }; }
      if (e.path && e.path.length > 1 && !e.idle) {
        const [tx, ty] = e.path[e.pathI];
        const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy);
        if (d < 0.6) { e.waitT += dt; if (e.waitT > 1.2) { e.waitT = 0; e.pathI = (e.pathI + 1) % e.path.length; } }
        else {
          const sp = D.ENEMY.patrolSpeed;
          e.x += dx / d * sp * dt; e.y += dy / d * sp * dt;
          e.face = Math.atan2(dy, dx);
        }
      } else if (e.idle) {
        // idle scan: slow sine look-around
        e.face += Math.sin(s.time * 0.7 + e.i * 2.1) * dt * 0.9;
      }
    } else if (e.state === 'alert') {
      e.alertT += dt;
      // turn toward last known, advance cautiously
      if (e.lastKnown) {
        const dx = e.lastKnown.x - e.x, dy = e.lastKnown.y - e.y, d = Math.hypot(dx, dy);
        e.face = Math.atan2(dy, dx);
        if (d > 2 && e.alertT < D.ENEMY.alertTime * 0.7) {
          const sp = D.ENEMY.alertSpeed;
          e.x += dx / d * sp * dt; e.y += dy / d * sp * dt;
        }
      }
      // escalate to fight if sees player up close or det full
      if (seesPlayer && (e.det >= 0.9 || dist(e, p) < 14)) { e.state = 'fight'; e.fightT = 0; e.shootT = 0.4; }
      if (e.alertT > D.ENEMY.alertTime) { e.state = e.path && e.path.length > 1 && !e.idle ? 'patrol' : 'idle'; e.det = 0; e.lastKnown = null; }
    } else if (e.state === 'fight') {
      e.fightT += dt;
      if (!p.dead && seesPlayer) {
        e.det = 1; e.lastKnown = { x: p.x, y: p.y };
        const d = dist(e, p);
        const angTo = Math.atan2(p.y - e.y, p.x - e.x);
        e.face = angTo;
        // low-hp chicken check → retreat
        if (e.hp <= e.lowHp && Math.random() < e.chicken * dt * 2 && e.retreating !== true) {
          e.retreating = true;
        }
        if (e.retreating) {
          // run back toward patrol start / away from player
          const bx = e.path ? e.path[0][0] : e.x, by = e.path ? e.path[0][1] : e.y;
          const dx = bx - e.x, dy = by - e.y, dd = Math.hypot(dx, dy) || 1;
          e.x += dx / dd * D.ENEMY.fightSpeed * 1.1 * dt; e.y += dy / dd * D.ENEMY.fightSpeed * 1.1 * dt;
          if (dd < 4) e.retreating = false;
        } else if (d > 14) {
          // close distance
          e.x += Math.cos(angTo) * D.ENEMY.fightSpeed * dt; e.y += Math.sin(angTo) * D.ENEMY.fightSpeed * dt;
        } else {
          // strafe orbit + shoot
          const strafe = Math.sin(e.fightT * 1.7 + e.i) * e.strafeDir;
          const px = -Math.sin(angTo), py = Math.cos(angTo);
          e.x += px * strafe * D.ENEMY.fightSpeed * 0.6 * dt;
          e.y += py * strafe * D.ENEMY.fightSpeed * 0.6 * dt;
          // random evade
          e.evadeT -= dt;
          if (e.evadeT <= 0) { e.evadeT = 1.2 + Math.random() * 1.5; if (Math.random() < 0.5) e.strafeDir *= -1; }
          // melee when close
          e.meleeT -= dt;
          if (d < D.ENEMY.meleeRange + p.r && e.meleeT <= 0) {
            e.meleeT = 1.1;
            const behind = Math.abs(angDiff(p.aim, Math.atan2(e.y - p.y, e.x - p.x))) > Math.PI * 0.6;
            damagePlayer(s, D.ENEMY.meleeDmg + (behind ? D.PLAYER.melee.backstabBonus : 0), e);
            burst(s, (p.x + e.x) / 2, (p.y + e.y) / 2, '#ef9a9a', 5);
          }
          // shoot
          e.shootT -= dt;
          if (e.shootT <= 0) {
            e.shootT = e.shootDelay + Math.random() * 0.35;
            enemyFire(s, e);
          }
        }
      } else {
        // lost sight: hunt lastKnown briefly then alert-decay
        if (e.lastKnown) {
          const dx = e.lastKnown.x - e.x, dy = e.lastKnown.y - e.y, d = Math.hypot(dx, dy);
          e.face = Math.atan2(dy, dx);
          if (d > 1.5) { e.x += dx / d * D.ENEMY.fightSpeed * 0.8 * dt; e.y += dy / d * D.ENEMY.fightSpeed * 0.8 * dt; }
          else { e.state = 'alert'; e.alertT = D.ENEMY.alertTime * 0.5; e.det = 0.7; }
        } else { e.state = 'alert'; e.alertT = 0; }
      }
    }
    collide(e);
  }
  function collide(e) {
    // axis-separated slide using the position captured at update start
    const r = D.ENEMY.radius;
    if (moveBlocked(e.x, e.y, r)) {
      const dx = e.x - e._ox, dy = e.y - e._oy;
      if (!moveBlocked(e._ox + dx, e._oy, r)) { e.x = e._ox + dx; e.y = e._oy; }
      else if (!moveBlocked(e._ox, e._oy + dy, r)) { e.x = e._ox; e.y = e._oy + dy; }
      else { e.x = e._ox; e.y = e._oy; }
    }
    e.x = clamp(e.x, r, D.WORLD.w - r);
    e.y = clamp(e.y, r, D.WORLD.h - r);
  }

  function enemyFire(s, e) {
    const w = D.WEAPONS[e.weapon];
    const p = s.player;
    if (p.dead) return;
    // aim with error
    const base = Math.atan2(p.y - e.y, p.x - e.x);
    const err = (Math.random() - 0.5) * 2 * e.aimErr * Math.PI / 180 + (Math.random() - 0.5) * w.spread * Math.PI / 180;
    const a = base + err;
    s.bullets.push({
      x: e.x + Math.cos(a) * 0.6, y: e.y + Math.sin(a) * 0.6,
      vx: Math.cos(a) * D.BULLET_SPEED, vy: Math.sin(a) * D.BULLET_SPEED,
      dist: 0, maxDist: w.maxRange, dmg: w.dmg, attenStart: w.attenStart,
      owner: e, wname: e.weapon, life: w.maxRange / D.BULLET_SPEED + 0.1,
    });
    emitNoise(s, e.x, e.y, w.noise * 0.6);
    burst(s, e.x + Math.cos(a), e.y + Math.sin(a), '#ffab91', 2);
  }

  function damagePlayer(s, dmg, src) {
    const p = s.player;
    if (p.dead || p.rollT > 0) return; // roll dodges
    p.hp -= dmg;
    p.hurtT = 0.3;
    toast(s, `Hit! ${Math.max(0, Math.ceil(p.hp))} HP`);
    burst(s, p.x, p.y, '#ef5350', 8);
    if (p.hp <= 0) { p.hp = 0; p.dead = true; const u = s.ui || s; u.phase = 'dead'; toast(s, 'You went down in the harbor…'); u.msgT = 999; }
  }

  // ---------- bullets ----------
  function updateBullets(s, dt) {
    for (let i = s.bullets.length - 1; i >= 0; i--) {
      const b = s.bullets[i];
      const nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
      const stepLen = Math.hypot(nx - b.x, ny - b.y);
      b.dist += stepLen; b.x = nx; b.y = ny; b.life -= dt;
      let dead = b.life <= 0 || b.dist > b.maxDist;
      // wall hit (fences are shoot-through)
      if (!dead) {
        for (const w of D.WALLS) {
          if (w[5] === 'fence') continue;
          if (segHitsRect(b.x - b.vx * dt, b.y - b.vy * dt, b.x, b.y, { x: w[0], y: w[1], w: w[2], h: w[3] })) {
            burst(s, b.x, b.y, '#90a4ae', 3);
            dead = true; break;
          }
        }
      }
      // breakables
      if (!dead) {
        for (const br of s.breakables) {
          if (br.dead) continue;
          if (b.x > br.x - br.w / 2 && b.x < br.x + br.w / 2 && b.y > br.y - br.h / 2 && b.y < br.y + br.h / 2) {
            br.hp -= b.dmg;
            if (br.hp <= 0) explode(s, br);
            dead = true; break;
          }
        }
      }
      // characters
      if (!dead) {
        if (b.owner === 'player') {
          for (const e of s.enemies) {
            if (e.dead) continue;
            if (Math.hypot(b.x - e.x, b.y - e.y) < D.ENEMY.radius + 0.15) {
              const fall = b.dist < b.attenStart ? 1 : clamp((b.maxDist - b.dist) / (b.maxDist - b.attenStart), 0, 1);
              hurtEnemy(s, e, b.dmg * fall, b.x, b.y);
              dead = true; break;
            }
          }
        } else {
          const p = s.player;
          if (!p.dead && Math.hypot(b.x - p.x, b.y - p.y) < p.r + 0.15) {
            const fall = b.dist < b.attenStart ? 1 : clamp((b.maxDist - b.dist) / (b.maxDist - b.attenStart), 0, 1);
            damagePlayer(s, b.dmg * fall, b.owner);
            dead = true;
          }
        }
      }
      if (dead) s.bullets.splice(i, 1);
    }
    // shells (distractors)
    for (let i = s.shells.length - 1; i >= 0; i--) {
      const sh = s.shells[i];
      sh.t -= dt;
      if (sh.t <= 0) {
        emitNoise(s, sh.tx, sh.ty, 14);
        burst(s, sh.tx, sh.ty, '#d7ccc8', 4);
        s.shells.splice(i, 1);
      }
    }
  }

  // ---------- breakables / explosions ----------
  function explode(s, br) {
    br.dead = true;
    const st = D.BREAKABLE_STATS[br.type];
    burst(s, br.x, br.y, '#ff7043', 22);
    burst(s, br.x, br.y, '#ffee58', 10);
    emitNoise(s, br.x, br.y, st.noiseDist);
    if (st.dmg > 0) {
      const hurt = (c, isPlayer) => {
        const d = Math.hypot(c.x - br.x, c.y - br.y);
        if (d < st.radius) {
          const dmg = st.dmg * (1 - d / st.radius);
          if (isPlayer) damagePlayer(s, dmg, br); else hurtEnemy(s, c, dmg, br.x, br.y);
        }
      };
      for (const e of s.enemies) if (!e.dead) hurt(e, false);
      if (!s.player.dead) hurt(s.player, true);
    }
  }

  // ---------- particles ----------
  function burst(s, x, y, color, n) {
    for (let i = 0; i < n; i++) s.parts.push({ x, y, vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.5) * 6, t: 0.5 + Math.random() * 0.3, color });
  }

  // ---------- win/lose ----------
  function checkEnd(s) {
    if (s.phase !== 'play') return;
    const p = s.player, ex = D.EXIT;
    if (p.x > ex.x && p.x < ex.x + ex.w && p.y > ex.y && p.y < ex.y + ex.h) {
      const u = s.ui || s; u.phase = 'win';
      const timeBonus = Math.max(0, Math.round((300 - s.time) / 10));
      u.score = s.kills * 100 + timeBonus;
      toast(s, `EXFILTRATED — ${s.kills} thugs down, score ${u.score}`);
      u.msgT = 999;
    }
  }

  // ---------- main step ----------
  function step(s, inp, dt) {
    dt = Math.min(dt, 0.05);
    const w = s.s; if (!w) return;
    state = w;
    if (s.phase === 'title') return;
    if (['dead', 'win'].includes(s.phase)) {
      for (const pt of w.parts) { pt.t -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; }
      w.parts = w.parts.filter(p => p.t > 0);
      if (s.msgT > 0 && s.msgT < 900) s.msgT -= dt;
      return;
    }
    updatePlayer(w, inp, dt);
    for (const e of w.enemies) updateEnemy(w, e, dt);
    updateBullets(w, dt);
    stepNoise(w, dt);
    for (const pt of w.parts) { pt.t -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; }
    w.parts = w.parts.filter(p => p.t > 0);
    if (s.msgT > 0 && s.msgT < 900) s.msgT -= dt;
    checkEnd(w);
  }
  return { create, start, step, PX: D.PX, materialAt, lightAt, losBlocked };
})();
if (typeof module !== 'undefined') module.exports = SIM;
