'use strict';
/* Harbor Night Prowl renderer: a container harbor at night seen from above.
   Concrete yard, sand lot, warehouse with pallet racks, shipping
   containers, chain-link fences, street lamps that cut pools of light out
   of the dark, thugs with torches of attention, tracers and explosions.
   Reads the simulation state and draws it; it never changes the rules.

   The canvas keeps the 960 x 600 shape because game.js turns mouse
   positions into world positions with that shape and getCam(). */
const RENDER = (() => {
  const D = DATA;
  const VW = 960, VH = 600;
  const SC = Math.min(VW / 60, VH / 40);   // pixels per metre, as game.js expects
  const M = 24;                             // metres of water drawn around the yard
  const BODY = 0.75;                        // drawn body radius in metres (hit size is unchanged)
  const TAU = Math.PI * 2;
  const rnd = n => FX.rnd(n);
  const INK = '#05070c';
  const FONT = "'Trebuchet MS',Verdana,sans-serif";
  const cam = { x: 0, y: 0 };
  const look = { last: 0, world: null, decals: [], seen: new WeakSet(), dead: new WeakSet(), lights: [], fog: null, hurt: 0, hp: 0 };
  const calmQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  /** Sizes the canvas to its CSS box (kept at 16:10) and maps the 960 x 600 stage onto it. */
  function begin(ctx) {
    const c = ctx.canvas, ratio = Math.min(2, window.devicePixelRatio || 1), r = c.getBoundingClientRect();
    const pw = Math.max(1, Math.round((r.width || VW) * ratio)), ph = Math.max(1, Math.round((r.height || VH) * ratio));
    if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; }
    const v = FX.view, now = performance.now() / 1000;
    v.dt = Math.min(0.05, look.last ? now - look.last : 0); look.last = now;
    v.t += v.dt; v.calm = calmQuery.matches;
    v.k = Math.min(pw / VW, ph / VH); v.x = 0; v.y = 0; v.w = VW; v.h = VH;
    ctx.setTransform(v.k, 0, 0, v.k, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    return v;
  }

  /** One cached canvas per key; rebuilt, and the old one dropped, when the scale changes. */
  const layers = {};
  function layer(key, w, h, paint, scale) {
    scale = scale || FX.view.k;
    const hit = layers[key];
    if (hit && hit.k === scale) return hit.canvas;
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * scale); c.height = Math.ceil(h * scale);
    const g = c.getContext('2d'); g.scale(scale, scale); g.lineJoin = 'round'; g.lineCap = 'round';
    paint(g, w, h);
    layers[key] = { k: scale, canvas: c };
    return c;
  }

  // ---------- the yard (painted once) ----------
  const m = v => v * SC;
  function paintWater(g, w, h) {
    g.fillStyle = FX.fade(g, 0, 0, 0, h, ['#06121f', '#0a1c2e', '#06121f']); g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,170,220,.08)'; g.lineWidth = 2;
    for (let i = 0; i < 600; i++) { const x = rnd(i) * w, y = rnd(i + 7) * h, l = 10 + rnd(i + 3) * 30; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 3, x + l, y); g.stroke(); }
  }
  function concrete(g, x0, y0, w, h, n0, tint) {
    g.fillStyle = tint; g.fillRect(m(x0), m(y0), m(w), m(h));
    for (let y = y0; y < y0 + h; y += 4) for (let x = x0; x < x0 + w; x += 4) {
      const n = n0 + x * 7 + y * 13; g.fillStyle = `rgba(${rnd(n) < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + rnd(n + 1) * 0.04})`;
      g.fillRect(m(x), m(y), m(Math.min(4, x0 + w - x)), m(Math.min(4, y0 + h - y)));
    }
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1;
    for (let x = x0; x <= x0 + w; x += 4) { g.beginPath(); g.moveTo(m(x), m(y0)); g.lineTo(m(x), m(y0 + h)); g.stroke(); }
    for (let y = y0; y <= y0 + h; y += 4) { g.beginPath(); g.moveTo(m(x0), m(y)); g.lineTo(m(x0 + w), m(y)); g.stroke(); }
    for (let i = 0; i < w * h / 160; i++) { const n = n0 + i * 31, x = x0 + rnd(n) * w, y = y0 + rnd(n + 2) * h; g.fillStyle = 'rgba(0,0,0,.12)'; FX.disc(g, m(x), m(y), m(0.3 + rnd(n + 4) * 0.8), m(0.2 + rnd(n + 5) * 0.5)); g.fill(); }
  }
  function paintYard(g) {
    const W = D.WORLD.w, H = D.WORLD.h;
    g.save(); g.translate(m(M), m(M));
    // quay wall
    g.fillStyle = '#3b3f46'; g.fillRect(m(-1.5), m(-1.5), m(W + 3), m(H + 3));
    concrete(g, 0, 0, W, H, 11, '#4f535a');
    // sand lot
    g.fillStyle = '#8f7a4e'; g.fillRect(0, m(52), m(58), m(48));
    for (let i = 0; i < 2600; i++) { g.fillStyle = rnd(i) < 0.5 ? 'rgba(60,45,20,.35)' : 'rgba(230,210,160,.25)'; g.fillRect(rnd(i + 1) * m(58), m(52) + rnd(i + 2) * m(48), 2, 2); }
    for (let i = 0; i < 30; i++) { g.strokeStyle = 'rgba(60,45,20,.3)'; g.lineWidth = 3; const x = rnd(i + 9) * 58, y = 52 + rnd(i + 10) * 48; g.beginPath(); g.moveTo(m(x), m(y)); g.lineTo(m(x + 4), m(y + 1)); g.stroke(); }
    // rail tracks along the dock edge
    for (const rx of [61, 66]) { g.fillStyle = 'rgba(40,30,25,.6)'; for (let y = 0; y < H; y += 1.2) g.fillRect(m(rx - 0.6), m(y), m(2.4), m(0.5)); g.fillStyle = '#8d939b'; g.fillRect(m(rx - 0.25), 0, 3, m(H)); g.fillRect(m(rx + 1.4), 0, 3, m(H)); }
    // warehouse floor
    g.fillStyle = '#3d4450'; g.fillRect(m(70), m(14), m(78), m(64));
    g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 1;
    for (let x = 70; x < 148; x += 2) { g.beginPath(); g.moveTo(m(x), m(14)); g.lineTo(m(x), m(78)); g.stroke(); }
    g.fillStyle = 'rgba(255,214,0,.55)'; for (const ax of [85, 99, 113, 127]) { g.fillRect(m(ax), m(24), 2, m(44)); }
    // parking lines and hatching near the forklift park
    g.strokeStyle = 'rgba(255,214,0,.6)'; g.lineWidth = 2;
    for (let x = 148; x < 159; x += 3) { g.beginPath(); g.moveTo(m(x), m(80)); g.lineTo(m(x), m(90)); g.stroke(); }
    for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(m(150 + k * 1.5), m(46)); g.lineTo(m(152 + k * 1.5), m(44)); g.stroke(); }
    // walls, containers, racks and fences
    const conts = ['#b23a2c', '#1f6f8b', '#d08a1e', '#2e7d32', '#5d4b8a'];
    D.WALLS.forEach((w, i) => {
      const [x, y, ww, hh, mat, flag] = w;
      if (flag === 'fence') {
        g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(m(x) + 4, m(y) + 4, Math.max(3, m(ww)), Math.max(3, m(hh)));
        g.strokeStyle = 'rgba(190,205,215,.45)'; g.lineWidth = 1;
        const L = Math.max(ww, hh), horiz = ww > hh;
        for (let k = 0; k < L * 2; k++) { const a = k / 2; g.beginPath(); if (horiz) { g.moveTo(m(x + a), m(y)); g.lineTo(m(x + a + 0.5), m(y + 1)); g.moveTo(m(x + a + 0.5), m(y)); g.lineTo(m(x + a), m(y + 1)); } else { g.moveTo(m(x), m(y + a)); g.lineTo(m(x + 1), m(y + a + 0.5)); g.moveTo(m(x + 1), m(y + a)); g.lineTo(m(x), m(y + a + 0.5)); } g.stroke(); }
        g.fillStyle = '#9aa6ae'; for (let k = 0; k <= L; k += 4) { FX.disc(g, m(horiz ? x + k : x + 0.5), m(horiz ? y + 0.5 : y + k), 3); g.fill(); }
        return;
      }
      if (x <= 0 && ww === 1 || y <= 0 && hh === 1 || x >= 159 || y >= 99) { g.fillStyle = '#2b2f36'; g.fillRect(m(x), m(y), m(ww), m(hh)); g.fillStyle = 'rgba(255,214,0,.7)'; for (let k = 0; k < Math.max(ww, hh); k += 2) g.fillRect(m(ww > hh ? x + k : x + 0.2), m(ww > hh ? y + 0.2 : y + k), ww > hh ? m(1) : m(0.6), ww > hh ? m(0.6) : m(1)); return; }
      g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(m(x) + 6, m(y) + 6, m(ww), m(hh));
      if (mat === 'STONE') {
        g.fillStyle = FX.fade(g, m(x), m(y), m(x + ww), m(y + hh), ['#8a8178', '#5e574f']); g.fillRect(m(x), m(y), m(ww), m(hh));
        g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1;
        for (let k = 0; k < Math.max(ww, hh); k += 1) { g.beginPath(); if (ww > hh) { g.moveTo(m(x + k), m(y)); g.lineTo(m(x + k), m(y + hh)); } else { g.moveTo(m(x), m(y + k)); g.lineTo(m(x + ww), m(y + k)); } g.stroke(); }
        g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(m(x), m(y), m(ww), 2);
      } else if (mat === 'WOOD') {
        const horiz = ww > hh, L = horiz ? ww : hh, T = horiz ? hh : ww;
        for (let k = 0; k < L; k += 1.5) {
          const n = i * 50 + k, cx = horiz ? x + k : x, cy = horiz ? y : y + k, cw = horiz ? Math.min(1.5, L - k) : T, ch = horiz ? T : Math.min(1.5, L - k);
          g.fillStyle = ['#9c7445', '#8a6438', '#a87d4c'][Math.floor(rnd(n) * 3)]; g.fillRect(m(cx) + 1, m(cy) + 1, m(cw) - 2, m(ch) - 2);
          g.strokeStyle = 'rgba(40,25,10,.6)'; g.lineWidth = 1; g.strokeRect(m(cx) + 1.5, m(cy) + 1.5, m(cw) - 3, m(ch) - 3);
          g.beginPath(); g.moveTo(m(cx) + 2, m(cy) + 2); g.lineTo(m(cx + cw) - 2, m(cy + ch) - 2); g.stroke();
        }
      } else {
        if (x === 150 && y === 82) { // forklift park: a parked truck
          FX.box(g, m(x), m(y), m(ww), m(hh), 6); g.fillStyle = '#c9a227'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke();
          g.fillStyle = '#2b2f36'; g.fillRect(m(x + 0.8), m(y + 0.8), m(2.4), m(hh - 1.6)); g.fillStyle = 'rgba(160,200,230,.5)'; g.fillRect(m(x + 1.2), m(y + 1.2), m(1.4), m(hh - 2.4));
          g.fillStyle = '#6b5a1a'; for (let k = 0; k < 3; k++) g.fillRect(m(x + 4), m(y + 0.8 + k * 1.6), m(3.4), m(1));
          return;
        }
        const col = conts[i % conts.length];
        g.fillStyle = FX.fade(g, m(x), m(y), m(x), m(y + hh), [col, col, 'rgba(0,0,0,.4)']); g.fillRect(m(x), m(y), m(ww), m(hh));
        g.fillStyle = 'rgba(0,0,0,.25)'; for (let k = 0.4; k < ww; k += 0.6) g.fillRect(m(x + k), m(y), 2, m(hh));
        g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 1.5; g.strokeRect(m(x) + 0.75, m(y) + 0.75, m(ww) - 1.5, m(hh) - 1.5);
        g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(m(x), m(y), m(ww), 2);
      }
    });
    // lamp posts
    for (const [lx, ly] of D.LAMPS) { g.fillStyle = 'rgba(0,0,0,.4)'; FX.disc(g, m(lx) + 3, m(ly) + 3, 5); g.fill(); FX.disc(g, m(lx), m(ly), 4.5); g.fillStyle = '#3a3f47'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.2; g.stroke(); FX.disc(g, m(lx), m(ly), 2.5); g.fillStyle = '#fff4c2'; g.fill(); }
    g.restore();
  }
  function yardLayer() {
    const v = FX.view, W = D.WORLD.w + M * 2, H = D.WORLD.h + M * 2;
    return layer('harbor', m(W), m(H), (g, w, h) => { paintWater(g, w, h); paintYard(g); }, Math.min(v.k, 1.5));
  }

  // ---------- props and people ----------
  function breakable(ctx, b, t) {
    const x = m(b.x), y = m(b.y), w = m(b.w), h = m(b.h), r = Math.max(w, h) / 2;
    FX.shadow(ctx, x + 3, y + 3, r, r * 0.8, 0.45);
    if (b.type === 'barrel' || b.type === 'gas') {
      FX.disc(ctx, x, y, r); FX.ink(ctx, FX.fade(ctx, x - r, y - r, x + r, y + r, b.type === 'gas' ? ['#ff8a80', '#c62828'] : ['#ff8a50', '#bf360c']), 1.4, INK);
      ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 1.2; FX.disc(ctx, x, y, r * 0.65); ctx.stroke();
      if (b.type === 'gas') { ctx.fillStyle = '#ffd600'; FX.disc(ctx, x, y, r * 0.35); ctx.fill(); FX.text(ctx, '!', x, y + 1, { size: 9, weight: 900, color: INK }); }
      else { ctx.fillStyle = '#3e2723'; FX.disc(ctx, x + r * 0.35, y - r * 0.2, 1.8); ctx.fill(); }
    } else if (b.type === 'crate') {
      ctx.fillStyle = '#a87d4c'; ctx.fillRect(x - w / 2, y - h / 2, w, h); ctx.strokeStyle = '#4e342e'; ctx.lineWidth = 1.4; ctx.strokeRect(x - w / 2, y - h / 2, w, h);
      ctx.beginPath(); ctx.moveTo(x - w / 2, y - h / 2); ctx.lineTo(x + w / 2, y + h / 2); ctx.moveTo(x + w / 2, y - h / 2); ctx.lineTo(x - w / 2, y + h / 2); ctx.stroke();
    } else if (b.type === 'extinguisher') {
      FX.box(ctx, x - w * 0.3, y - h / 2, w * 0.6, h, 3); FX.ink(ctx, '#e53935', 1.2, INK); ctx.fillStyle = '#212121'; ctx.fillRect(x - 1.5, y - h / 2 - 3, 3, 4);
    } else {
      ctx.fillStyle = '#78909c'; ctx.fillRect(x - w / 2, y - h / 2, w, h); ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.strokeRect(x - w / 2, y - h / 2, w, h);
      FX.poly(ctx, [x + 1, y - h * 0.4, x - 3, y + 1, x, y + 1, x - 1, y + h * 0.4, x + 3, y - 1, x, y - 1]); ctx.fillStyle = '#ffeb3b'; ctx.fill();
      if (Math.sin(t * 9 + b.x) > 0.7) FX.glow(ctx, x, y, 10, '#80d8ff', 0.6);
    }
    const max = D.BREAKABLE_STATS[b.type].hp;
    if (b.hp < max) FX.bar(ctx, x - 9, y - r - 7, 18, 4, b.hp / max, ['#ffe082', '#ffa000']);
  }
  function person(ctx, x, y, a, o) {
    const R = m(BODY) * (o.crouch ? 0.85 : 1), t = o.t;
    FX.shadow(ctx, x + 3, y + 3, R * 1.1, R * 0.85, 0.45);
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    const step = o.moving ? Math.sin(t * 14 + (o.seed || 0)) * R * 0.3 : 0;
    for (const sd of [-1, 1]) { FX.disc(ctx, step * sd, sd * R * 0.45, R * 0.3); ctx.fillStyle = '#1b1b1b'; ctx.fill(); }
    // gun held forward
    ctx.fillStyle = '#263238'; ctx.fillRect(R * 0.2, R * 0.15, R * (o.long ? 1.7 : 1.2), R * 0.28);
    for (const sd of [-1, 1]) { FX.disc(ctx, R * 0.55, sd * R * 0.35 + R * 0.25, R * 0.22); FX.ink(ctx, o.skin, 1, INK); }
    ctx.beginPath(); ctx.ellipse(0, 0, R * 0.62, R * 0.95, 0, 0, TAU); FX.ink(ctx, o.hurt ? '#fff' : FX.fade(ctx, -R, -R, R, R, o.coat), 1.5, INK);
    FX.disc(ctx, R * 0.05, 0, R * 0.45); FX.ink(ctx, o.head, 1.4, INK);
    if (o.visor) { ctx.fillStyle = o.visor; ctx.fillRect(R * 0.25, -R * 0.3, R * 0.2, R * 0.6); FX.glow(ctx, R * 0.4, 0, R * 1.2, o.visor, 0.5); }
    ctx.restore();
  }
  function thug(ctx, e, t) {
    const x = m(e.x), y = m(e.y), R = m(BODY), mm = FX.mem(e);
    const moving = mm.px !== undefined && Math.hypot(e.x - mm.px, e.y - mm.py) > 0.001; mm.px = e.x; mm.py = e.y;
    if (e.state === 'alert' || e.state === 'fight') {
      const far = e.visionFar[1] * SC, col = e.state === 'fight' ? '255,82,82' : '255,213,79';
      const gr = ctx.createRadialGradient(x, y, 0, x, y, far); gr.addColorStop(0, `rgba(${col},.18)`); gr.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, far, e.face - D.ENEMY.visionOuter, e.face + D.ENEMY.visionOuter); ctx.closePath(); ctx.fill();
    } else {
      // a torch beam shows which way a calm thug is looking
      const gr = ctx.createRadialGradient(x, y, 0, x, y, m(9)); gr.addColorStop(0, 'rgba(255,240,200,.16)'); gr.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, m(9), e.face - 0.35, e.face + 0.35); ctx.closePath(); ctx.fill();
    }
    person(ctx, x, y, e.face, { t, moving, seed: e.i, coat: e.state === 'fight' ? ['#8d3b33', '#4a1a16'] : ['#6d5a4b', '#3b2f26'], head: '#2b2b2b', skin: '#c99a76', long: e.weapon !== 'pistol', hurt: mm.hp !== undefined && e.hp < mm.hp });
    mm.hp = e.hp;
    if (e.state === 'alert' || e.state === 'fight') {
      const fight = e.state === 'fight';
      FX.box(ctx, x - 7, y - R - 22, 14, 15, 5); FX.ink(ctx, fight ? '#ef5350' : '#ffb300', 1.4, INK);
      FX.text(ctx, fight ? '!' : '?', x, y - R - 14, { size: 12, weight: 900, color: '#fff' });
    }
    if (e.det > 0 && e.det < 1 && e.state !== 'fight') FX.bar(ctx, x - 11, y - R - 7, 22, 4, e.det, ['#ffe082', '#ffa000']);
    if (e.state === 'fight' || e.hp < D.ENEMY.hp) FX.bar(ctx, x - 11, y + R + 4, 22, 4, e.hp / D.ENEMY.hp, ['#a5d6a7', '#43a047']);
  }
  function corpse(ctx, e) {
    const x = m(e.x), y = m(e.y), R = m(BODY);
    ctx.save(); ctx.translate(x, y); ctx.rotate(e.face + 2.2);
    ctx.beginPath(); ctx.ellipse(0, 0, R * 1.2, R * 0.6, 0, 0, TAU); FX.ink(ctx, '#3b2f26', 1.2, INK);
    FX.disc(ctx, R * 1.2, 0, R * 0.42); FX.ink(ctx, '#2b2b2b', 1.2, INK);
    ctx.restore();
  }
  function jett(ctx, p, t, s) {
    const x = m(p.x), y = m(p.y), mm = FX.mem(p);
    const moving = mm.px !== undefined && Math.hypot(p.x - mm.px, p.y - mm.py) > 0.001; mm.px = p.x; mm.py = p.y;
    if (p.rollT > 0) for (let k = 1; k <= 3; k++) { ctx.globalAlpha = 0.18 * (4 - k); FX.disc(ctx, x - Math.cos(Math.atan2(p.rollDy || 0, p.rollDx || 1)) * k * 5, y - Math.sin(Math.atan2(p.rollDy || 0, p.rollDx || 1)) * k * 5, m(BODY)); ctx.fillStyle = '#4fc3f7'; ctx.fill(); }
    ctx.globalAlpha = 1;
    person(ctx, x, y, p.aim, { t, moving, crouch: p.mode === 'crouch' || p.mode === 'sneak', coat: ['#37474f', '#1c262b'], head: '#263238', skin: '#d7a77f', visor: '#4fc3f7', long: p.weapons[p.wIndex] !== 'pistol', hurt: p.hurtT > 0 });
    if (p.meleeAnim > 0) { ctx.strokeStyle = `rgba(255,255,255,${Math.min(1, p.meleeAnim * 4)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, m(1.4), p.aim - 1, p.aim + 1); ctx.stroke(); }
    // aim reticle on the ground ahead
    const ax = x + Math.cos(p.aim) * m(3), ay = y + Math.sin(p.aim) * m(3);
    ctx.strokeStyle = 'rgba(79,195,247,.5)'; ctx.lineWidth = 1.2; FX.disc(ctx, ax, ay, 4); ctx.stroke();
    const quiet = { sneak: 1, crouch: 1 }[p.mode];
    if (quiet) { ctx.strokeStyle = 'rgba(129,212,250,.35)'; ctx.setLineDash([3, 4]); FX.disc(ctx, x, y, m(BODY) + 5); ctx.stroke(); ctx.setLineDash([]); }
  }

  // ---------- lighting ----------
  function fogCanvas(ctx) {
    const c = ctx.canvas;
    if (!look.fog || look.fog.width !== c.width || look.fog.height !== c.height) { look.fog = document.createElement('canvas'); look.fog.width = c.width; look.fog.height = c.height; }
    return look.fog;
  }
  function darkness(ctx, s, v) {
    const f = fogCanvas(ctx), g = f.getContext('2d'), w = s.s;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, f.width, f.height);
    g.setTransform(v.k, 0, 0, v.k, 0, 0);
    g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(2,4,14,.72)'; g.fillRect(0, 0, VW, VH);
    g.translate(-m(cam.x), -m(cam.y));
    g.globalCompositeOperation = 'destination-out';
    const punch = (x, y, r, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(0.6, `rgba(0,0,0,${a * 0.7})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
    for (const [lx, ly, lr] of D.LAMPS) punch(m(lx), m(ly), m(lr * 0.9), 0.95);
    if (!w.player.dead) punch(m(w.player.x), m(w.player.y), m(7), 0.8);
    for (const b of w.bullets) punch(m(b.x), m(b.y), m(3), 0.7);
    for (const L of look.lights) punch(L.x, L.y, L.r * (L.t / L.life), Math.min(1, L.t / L.life * 1.4));
    const ex = D.EXIT; punch(m(ex.x + ex.w / 2), m(ex.y + ex.h / 2), m(6), 0.6);
    ctx.drawImage(f, 0, 0, VW, VH);
    // warm colour in the lamp pools
    ctx.save(); ctx.translate(-m(cam.x), -m(cam.y)); ctx.globalCompositeOperation = 'lighter';
    const flick = v.calm ? 1 : 0.95 + Math.sin(v.t * 13) * 0.03;
    for (const [lx, ly, lr] of D.LAMPS) FX.glow(ctx, m(lx), m(ly), m(lr * 0.8) * flick, '#ffcc66', 0.16);
    for (const L of look.lights) FX.glow(ctx, L.x, L.y, L.r * 0.7, L.color, L.t / L.life * 0.6);
    ctx.restore();
  }

  // ---------- HUD ----------
  function hud(ctx, s, v) {
    const w = s.s, p = w.player, top = VH - 66;
    FX.box(ctx, 12, top, VW - 24, 56, 12); FX.ink(ctx, 'rgba(6,10,18,.88)', 1.5, 'rgba(79,195,247,.45)');
    FX.text(ctx, 'JETT', 30, top + 22, { size: 13, weight: 800, align: 'left', font: FONT, color: '#4fc3f7' });
    FX.bar(ctx, 30, top + 30, 160, 14, p.hp / D.PLAYER.hp, p.hp > 30 ? ['#a5d6a7', '#43a047'] : ['#ff8a80', '#c62828']);
    FX.text(ctx, `${Math.ceil(p.hp)}`, 110, top + 38, { size: 11, weight: 700, color: '#fff' });
    const wn = p.weapons[p.wIndex], wd = D.WEAPONS[wn];
    FX.text(ctx, wd.name, 222, top + 22, { size: 15, weight: 800, align: 'left', font: FONT, color: '#ffe082' });
    if (p.reloading > 0) { FX.text(ctx, 'RELOADING', 222, top + 42, { size: 12, weight: 700, align: 'left', color: '#ffb300' }); FX.bar(ctx, 310, top + 36, 120, 6, 1 - p.reloading / wd.reload, ['#ffe082', '#ffa000']); }
    else { const per = Math.min(wd.mag, 25), pw = Math.min(6, 200 / per); for (let k = 0; k < wd.mag; k++) { ctx.fillStyle = k < p.ammo[wn] ? wd.tracer : 'rgba(255,255,255,.12)'; ctx.fillRect(222 + k * (pw + 1), top + 34, pw, 12); } }
    p.weapons.forEach((k, i) => FX.text(ctx, D.WEAPONS[k].name, 470 + i * 70, top + 22, { size: 11, weight: i === p.wIndex ? 800 : 400, color: i === p.wIndex ? '#ffe082' : '#78909c' }));
    const modeNames = { sneak: 'SNEAK', walk: 'WALK', run: 'RUN', crouch: 'CROUCH' };
    FX.text(ctx, `${modeNames[p.mode]}${p.rollT > 0 ? ' · ROLL' : ''}`, 540, top + 44, { size: 13, weight: 800, color: p.mode === 'run' ? '#ffab91' : '#81d4fa' });
    FX.text(ctx, `kills ${w.kills}`, 660, top + 44, { size: 13, weight: 700, color: '#cfd8dc' });
    let near = null, nd = 1e9;
    for (const e of w.enemies) { if (e.dead || (e.state !== 'alert' && e.state !== 'fight')) continue; const d = Math.hypot(e.x - p.x, e.y - p.y); if (d < nd) { nd = d; near = e; } }
    if (near) FX.text(ctx, `${near.state === 'fight' ? 'ENGAGED' : 'SPOTTED?'} — ${near.name} (${nd.toFixed(0)}m)`, VW - 30, top + 22, { size: 13, weight: 800, align: 'right', color: near.state === 'fight' ? '#ef5350' : '#ffb300', fit: 260 });
    else FX.text(ctx, 'unseen', VW - 30, top + 22, { size: 13, weight: 700, align: 'right', color: '#80cbc4' });
    FX.text(ctx, 'mouse aim · LMB fire · RMB strike · F kick · X roll · C crouch · Shift sneak · Z shell · R reload · Tab weapon · Q/E peek', VW / 2, top - 8, { size: 11, color: 'rgba(207,216,220,.7)', line: INK, width: 3 });
    if (s.msgT > 0 && s.phase === 'play') { ctx.globalAlpha = Math.min(1, s.msgT * 2); FX.text(ctx, s.msg, VW / 2, 34, { size: 18, weight: 800, font: FONT, color: '#fff3e0', line: INK, width: 5 }); ctx.globalAlpha = 1; }
  }

  // ---------- title / end ----------
  function drawTitle(ctx, v) {
    const t = v.t;
    const c = layer('title', VW, VH, g => {
      g.fillStyle = FX.fade(g, 0, 0, 0, 330, ['#03050c', '#0b1530', '#1a2748']); g.fillRect(0, 0, VW, 330);
      for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(255,255,255,${0.2 + rnd(i) * 0.6})`; g.fillRect(rnd(i + 1) * VW, rnd(i + 2) * 260, 1.4, 1.4); }
      g.fillStyle = '#e8ecf5'; FX.disc(g, 760, 90, 34); g.fill();
      FX.glow(g, 760, 90, 120, '#9fb4ff', 0.25);
      // cranes and stacked containers on the far quay
      g.fillStyle = '#060912';
      for (const [cx, hh] of [[140, 210], [330, 240], [600, 200]]) { g.fillRect(cx, 330 - hh, 10, hh); g.fillRect(cx - 60, 330 - hh, 170, 10); g.fillRect(cx + 90, 330 - hh, 4, 60); for (let k = 0; k < 8; k++) { g.beginPath(); g.moveTo(cx, 330 - hh + 10 + k * 20); g.lineTo(cx + 10, 330 - hh + 30 + k * 20); g.strokeStyle = '#060912'; g.lineWidth = 2; g.stroke(); } }
      const cc = ['#3a1712', '#10283a', '#3a2a0c', '#142a16'];
      for (let k = 0; k < 26; k++) { const x = k * 38, h = 22 * (1 + Math.floor(rnd(k) * 3)); g.fillStyle = cc[k % 4]; g.fillRect(x, 330 - h, 36, h); g.fillStyle = 'rgba(0,0,0,.35)'; for (let j = 0; j < 36; j += 4) g.fillRect(x + j, 330 - h, 1, h); }
      g.fillStyle = '#1a1d24'; g.fillRect(0, 326, VW, 10);
      g.fillStyle = FX.fade(g, 0, 336, 0, VH, ['#0b1a2e', '#040a14']); g.fillRect(0, 336, VW, VH - 336);
    });
    ctx.drawImage(c, 0, 0, VW, VH);
    // moon and lamp reflections ripple on the water
    for (let k = 0; k < 18; k++) { const y = 345 + k * 14, wv = v.calm ? 0 : Math.sin(t * 2 + k) * 6; ctx.fillStyle = `rgba(200,215,255,${0.25 - k * 0.012})`; ctx.fillRect(760 - 26 + wv - k, y, 52 + k * 2, 2); }
    for (const lx of [90, 420, 880]) { FX.glow(ctx, lx, 300, 60, '#ffcc66', 0.5); for (let k = 0; k < 10; k++) { ctx.fillStyle = `rgba(255,204,102,${0.2 - k * 0.018})`; ctx.fillRect(lx - 8 + (v.calm ? 0 : Math.sin(t * 3 + k + lx) * 4), 345 + k * 12, 16, 2); } }
    // searchlight sweep
    const sa = v.calm ? -0.6 : -1.1 + Math.sin(t * 0.5) * 0.5;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const gr = ctx.createRadialGradient(335, 90, 0, 335, 90, 700); gr.addColorStop(0, 'rgba(200,220,255,.25)'); gr.addColorStop(1, 'rgba(200,220,255,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(335, 90); ctx.arc(335, 90, 700, sa - 0.07, sa + 0.07); ctx.closePath(); ctx.fill(); ctx.restore();
    FX.vignette(ctx, 0.6);
    FX.text(ctx, 'HARBOR NIGHT', VW / 2, 150, { size: 72, weight: 900, font: FONT, color: FX.fade(ctx, 0, 100, 0, 160, ['#e1f5fe', '#4fc3f7', '#0277bd']), line: INK, width: 8 });
    FX.text(ctx, 'PROWL', VW / 2, 218, { size: 56, weight: 900, font: FONT, color: '#ffcc66', line: INK, width: 7 });
    FX.text(ctx, 'Stay in the shadows', VW / 2, 262, { size: 20, font: FONT, color: '#cfd8dc', line: INK, width: 4 });
    FX.box(ctx, VW / 2 - 330, 380, 660, 132, 14); FX.ink(ctx, 'rgba(4,8,16,.85)', 1.5, 'rgba(79,195,247,.5)');
    FX.text(ctx, 'Infiltrate the harbor, stay unseen, reach the pier exit.', VW / 2, 408, { size: 16, font: FONT, color: '#eceff1' });
    FX.text(ctx, 'Sneak in shadows. Watch the vision cones. Watch your step on metal.', VW / 2, 432, { size: 14, font: FONT, color: '#b0bec5' });
    FX.text(ctx, '12 thugs patrol the yard. Explosive barrels. One exit.', VW / 2, 456, { size: 14, font: FONT, color: '#b0bec5' });
    FX.text(ctx, 'WASD move · mouse aim · LMB fire · RMB melee · Shift sneak', VW / 2, 490, { size: 14, weight: 700, color: '#ffe082' });
    ctx.globalAlpha = v.calm ? 1 : 0.7 + Math.sin(t * 4) * 0.3;
    FX.text(ctx, 'Press Enter to deploy', VW / 2, 560, { size: 26, weight: 900, font: FONT, color: '#4fc3f7', line: INK, width: 5 });
    ctx.globalAlpha = 1;
  }
  function drawEnd(ctx, s) {
    const win = s.phase === 'win', w = s.s;
    ctx.fillStyle = win ? 'rgba(2,10,8,.7)' : 'rgba(14,2,4,.78)'; ctx.fillRect(0, 0, VW, VH);
    FX.box(ctx, VW / 2 - 290, VH / 2 - 100, 580, 200, 16); FX.ink(ctx, 'rgba(4,8,16,.95)', 2, win ? '#66bb6a' : '#ef5350');
    FX.text(ctx, win ? 'EXFILTRATED' : 'K.I.A.', VW / 2, VH / 2 - 40, { size: 48, weight: 900, font: FONT, color: win ? '#66bb6a' : '#ef5350', line: INK, width: 6 });
    FX.text(ctx, win ? `Score ${s.score} — ${w.kills} thugs down in ${w.time.toFixed(0)}s` : 'The harbor keeps its secrets.', VW / 2, VH / 2 + 8, { size: 18, font: FONT, color: '#eceff1' });
    FX.text(ctx, 'Enter — title screen', VW / 2, VH / 2 + 56, { size: 16, weight: 700, color: '#ffe082' });
  }

  // ---------- events seen between frames ----------
  function watch(s, v) {
    const w = s.s;
    if (look.world !== w) { look.world = w; look.decals = []; look.lights = []; look.seen = new WeakSet(); look.dead = new WeakSet(); FX.clear(); look.hp = w.player.hp; }
    for (const b of w.bullets) if (!look.seen.has(b)) {
      look.seen.add(b);
      const a = Math.atan2(b.vy, b.vx), x = m(b.x), y = m(b.y);
      look.lights.push({ x, y, r: m(4), t: 0.08, life: 0.08, color: '#ffd180' });
      FX.burst(3, 120, { x, y, vx: Math.cos(a) * 80, vy: Math.sin(a) * 80, life: 0.12, size: 2, color: '#fff3c4', kind: 'spark' });
    }
    for (const e of w.enemies) if (e.dead && !look.dead.has(e)) { look.dead.add(e); look.decals.push({ kind: 'blood', x: m(e.x), y: m(e.y), r: m(0.9 + Math.random() * 0.4), a: Math.random() * TAU }); }
    for (const b of w.breakables) if (b.dead && !look.dead.has(b)) {
      look.dead.add(b);
      const x = m(b.x), y = m(b.y), big = b.type !== 'ebox';
      look.decals.push({ kind: 'scorch', x, y, r: m(big ? 3.2 : 1), a: 0 });
      if (big) {
        look.lights.push({ x, y, r: m(16), t: 0.6, life: 0.6, color: '#ff8a3d' });
        FX.burst(26, 340, { x, y, life: 0.6, size: 4, color: '#ffb74d', kind: 'spark', drag: 2 });
        FX.burst(12, 90, { x, y, life: 1.6, size: 12, grow: 40, color: '#3a3a40', kind: 'smoke', alpha: 0.6 });
        FX.emit({ x, y, life: 0.4, size: 10, grow: m(9), color: '#ffe0b2', kind: 'ring', width: 5 });
      } else FX.burst(10, 160, { x, y, life: 0.4, size: 2, color: '#80d8ff', kind: 'spark' });
    }
    for (const L of look.lights) L.t -= v.dt;
    look.lights = look.lights.filter(L => L.t > 0);
    if (w.player.hp < look.hp) look.hurt = 0.4;
    look.hp = w.player.hp; look.hurt = Math.max(0, look.hurt - v.dt);
  }

  // ---------- frame ----------
  function draw(ctx, s) {
    const v = begin(ctx), t = v.t;
    if (s.phase === 'title') { drawTitle(ctx, v); return; }
    const w = s.s, p = w.player;
    cam.x += (p.x - (cam.x + VW / SC / 2)) * 0.12;
    cam.y += (p.y - (cam.y + VH / SC / 2)) * 0.12;
    watch(s, v);
    ctx.fillStyle = '#06121f'; ctx.fillRect(0, 0, VW, VH);
    ctx.save(); ctx.translate(-m(cam.x), -m(cam.y));
    const yard = yardLayer(), W = D.WORLD.w + M * 2, H = D.WORLD.h + M * 2;
    ctx.drawImage(yard, -m(M), -m(M), m(W), m(H));
    for (const d of look.decals) {
      ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.a);
      if (d.kind === 'blood') { ctx.fillStyle = 'rgba(110,8,8,.75)'; FX.disc(ctx, 0, 0, d.r, d.r * 0.7); ctx.fill(); FX.disc(ctx, d.r * 0.9, d.r * 0.3, d.r * 0.3); ctx.fill(); }
      else { const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, d.r); gr.addColorStop(0, 'rgba(10,8,6,.8)'); gr.addColorStop(1, 'rgba(10,8,6,0)'); ctx.fillStyle = gr; FX.disc(ctx, 0, 0, d.r); ctx.fill(); }
      ctx.restore();
    }
    // pier exit
    const ex = D.EXIT, pulse = v.calm ? 0.5 : 0.5 + Math.sin(t * 3) * 0.25;
    ctx.fillStyle = `rgba(102,187,106,${0.15 + pulse * 0.15})`; ctx.fillRect(m(ex.x), m(ex.y), m(ex.w), m(ex.h));
    ctx.strokeStyle = '#66bb6a'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.strokeRect(m(ex.x), m(ex.y), m(ex.w), m(ex.h)); ctx.setLineDash([]);
    for (let k = 0; k < 3; k++) { FX.poly(ctx, [m(ex.x + 1), m(ex.y + 3 + k * 3), m(ex.x + 3), m(ex.y + 4 + k * 3), m(ex.x + 1), m(ex.y + 5 + k * 3)], false); ctx.strokeStyle = `rgba(165,214,167,${0.4 + pulse * 0.5})`; ctx.lineWidth = 3; ctx.stroke(); }
    FX.text(ctx, ex.label.toUpperCase(), m(ex.x + ex.w / 2), m(ex.y) - 8, { size: 12, weight: 800, color: '#a5d6a7', line: INK, width: 3 });
    // sound ripples
    for (const n of w.noise) { ctx.strokeStyle = `rgba(200,230,255,${n.t * 0.35})`; ctx.lineWidth = 1.5; FX.disc(ctx, m(n.x), m(n.y), m(n.radius) * (1 - n.t / 0.6) * 0.5 + 4); ctx.stroke(); }
    for (const b of w.breakables) if (!b.dead) breakable(ctx, b, t);
    for (const e of w.enemies) if (e.dead) corpse(ctx, e);
    for (const e of w.enemies) if (!e.dead) thug(ctx, e, t);
    if (!p.dead) jett(ctx, p, t, s);
    // thrown shells arc from the hand to where they land
    for (const sh of w.shells) { const k = 1 - sh.t / 0.7, x = m(sh.x + (sh.tx - sh.x) * k), y = m(sh.y + (sh.ty - sh.y) * k) - Math.sin(k * Math.PI) * 14; FX.shadow(ctx, m(sh.x + (sh.tx - sh.x) * k), m(sh.y + (sh.ty - sh.y) * k), 3, 1.5, 0.4); ctx.fillStyle = '#ffca28'; ctx.fillRect(x - 2, y - 1, 4, 2); }
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const b of w.bullets) { const x = m(b.x), y = m(b.y), tx = m(b.x - b.vx * 0.03), ty = m(b.y - b.vy * 0.03); ctx.strokeStyle = b.owner === 'player' ? 'rgba(255,245,180,.95)' : 'rgba(255,120,110,.95)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke(); }
    ctx.restore();
    for (const pt of w.parts) { ctx.globalAlpha = Math.min(1, pt.t * 2.5); ctx.fillStyle = pt.color; FX.disc(ctx, m(pt.x), m(pt.y), 2); ctx.fill(); }
    ctx.globalAlpha = 1;
    FX.particles(ctx);
    ctx.restore();
    darkness(ctx, s, v);
    FX.vignette(ctx, 0.5);
    if (look.hurt > 0) { ctx.fillStyle = `rgba(220,0,20,${look.hurt * 0.4})`; ctx.fillRect(0, 0, VW, VH); }
    hud(ctx, s, v);
    if (s.phase === 'dead' || s.phase === 'win') drawEnd(ctx, s);
  }
  return { draw, VW, VH, getCam: () => cam };
})();
