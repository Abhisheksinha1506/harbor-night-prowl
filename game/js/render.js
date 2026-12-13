'use strict';
// Harbor Night Prowl — canvas renderer. Top-down night infiltration:
// moonlit harbor ground zones, textured storage building, ribbed
// containers, chainlink fences, lamp pools, stealth-agent player,
// thug sprites with vision cones, shells/noise rings, lighting pass.
const RENDER = (() => {
  const D = DATA;
  const VW = 960, VH = 600;
  const FX = (typeof window !== 'undefined' ? window.FX : require('./fx.js'));
  let cam = { x: 0, y: 0 };
  let T = 0;

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // ---------- ground ----------
  function groundZone(ctx, g, X, Y, scale) {
    const m = D.MATERIALS[g[4]];
    ctx.fillStyle = m.color;
    ctx.fillRect(X(g[0]), Y(g[1]), g[2] * scale, g[3] * scale);
    const x0 = X(g[0]), y0 = Y(g[1]), w = g[2] * scale, h = g[3] * scale;
    if (g[4] === 'SAND') {
      // ripples + speckles
      ctx.strokeStyle = 'rgba(120,90,40,0.25)'; ctx.lineWidth = 1;
      for (let i = 0; i < 12; i++) {
        const ry = y0 + ((i * 37) % h);
        ctx.beginPath(); ctx.moveTo(x0, ry); ctx.quadraticCurveTo(x0 + w / 2, ry + 6, x0 + w, ry); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(90,60,20,0.2)';
      for (let i = 0; i < 40; i++) ctx.fillRect(x0 + ((i * 89) % w), y0 + ((i * 53) % h), 2, 2);
    } else if (g[4] === 'STONE') {
      // concrete expansion joints + stains
      ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 1;
      const step = 10 * scale;
      for (let gx = x0; gx < x0 + w; gx += step) { ctx.beginPath(); ctx.moveTo(gx, y0); ctx.lineTo(gx, y0 + h); ctx.stroke(); }
      for (let gy = y0; gy < y0 + h; gy += step) { ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x0 + w, gy); ctx.stroke(); }
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      for (let i = 0; i < 8; i++) {
        const sx = x0 + ((i * 137) % w), sy = y0 + ((i * 71) % h);
        ctx.beginPath(); ctx.ellipse(sx, sy, 14 + (i % 3) * 8, 8 + (i % 2) * 5, 0.4, 0, 7); ctx.fill();
      }
    } else if (g[4] === 'METAL') {
      // dock plate with hazard stripe edge
      ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(x0, y0, w, 4);
      ctx.fillStyle = 'rgba(0,0,0,0.15)';
      for (let i = 0; i < 6; i++) ctx.fillRect(x0 + ((i * 53) % w), y0 + ((i * 29) % h), 8, 3);
      // hazard chevrons along water edge
      ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip();
      for (let i = -2; i < w / 14; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(255,180,0,0.25)' : 'rgba(20,20,20,0.2)';
        ctx.beginPath();
        ctx.moveTo(x0 + i * 14, y0 + h); ctx.lineTo(x0 + i * 14 + 7, y0 + h); ctx.lineTo(x0 + i * 14 + 14, y0); ctx.lineTo(x0 + i * 14 + 7, y0);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    // water beyond east edge (x>=160 boundary visual)
  }

  // ---------- walls / structures ----------
  function drawWall(ctx, w, X, Y, scale, t) {
    const fence = w[5] === 'fence';
    const mat = D.MATERIALS[w[4]];
    const x = X(w[0]), y = Y(w[1]), ww = w[2] * scale, wh = w[3] * scale;
    if (fence) {
      // chainlink: translucent mesh over dark frame
      ctx.fillStyle = 'rgba(90,110,125,0.25)'; ctx.fillRect(x, y, ww, wh);
      ctx.strokeStyle = 'rgba(200,220,235,0.5)'; ctx.lineWidth = 0.7;
      const cell = Math.max(6, scale * 0.8);
      ctx.beginPath();
      for (let d = -wh; d < ww + wh; d += cell * 2) {
        ctx.moveTo(x + d, y); ctx.lineTo(x + d + wh, y + wh);
        ctx.moveTo(x + d + wh, y); ctx.lineTo(x + d, y + wh);
      }
      ctx.stroke();
      // posts
      ctx.fillStyle = '#37474f';
      const n = Math.max(1, Math.round(w[2] / 4));
      for (let i = 0; i <= n; i++) ctx.fillRect(x + (ww / n) * i - 1.5, y - 2, 3, wh + 4);
      ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(x, y, ww, 1.5);
      return;
    }
    const col = mat.color;
    ctx.fillStyle = col; ctx.fillRect(x, y, ww, wh);
    // top bevel
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(x, y, ww, Math.min(3, wh * 0.3));
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(x, y + wh - Math.min(3, wh * 0.3), ww, Math.min(3, wh * 0.3));
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, ww - 1, wh - 1);
    if (w[4] === 'STONE') {
      // stone block seams
      ctx.strokeStyle = 'rgba(0,0,0,0.2)';
      const bh = Math.max(6, scale * 1.2);
      for (let gy = y + bh; gy < y + wh; gy += bh) { ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + ww, gy); ctx.stroke(); }
      for (let gx = x + scale; gx < x + ww; gx += scale * 2) { ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx, y + wh); ctx.stroke(); }
    } else if (w[4] === 'METAL') {
      // container ribs
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      for (let gx = x + scale; gx < x + ww; gx += scale * 1.5) { ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx, y + wh); ctx.stroke(); }
      // rust streaks
      ctx.fillStyle = 'rgba(140,70,20,0.18)';
      for (let i = 0; i < 3; i++) ctx.fillRect(x + ((i * 31) % Math.max(4, ww - 6)), y + 2, 2.5, Math.min(wh - 4, scale * 2));
    } else if (w[4] === 'WOOD') {
      // plank lines
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      for (let gy = y + scale * 0.8; gy < y + wh; gy += scale * 0.8) { ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + ww, gy); ctx.stroke(); }
    }
  }

  // ---------- sprites ----------
  function drawAgent(ctx, x, y, aim, mode, r, rollT, hurtT, t) {
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.7, r, r * 0.42, 0, 0, 7); ctx.fill();
    const crouch = mode === 'crouch' ? 0.8 : 1;
    // body — dark tactical suit
    const bg = ctx.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.2, x, y, r * 1.1);
    bg.addColorStop(0, hurtT > 0 ? '#fff' : '#3d5a80'); bg.addColorStop(1, hurtT > 0 ? '#ccc' : '#1b2a3d');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(x, y * 0 + y, r * crouch, 0, 7); ctx.fill();
    ctx.strokeStyle = '#0a1626'; ctx.lineWidth = 1.5; ctx.stroke();
    // shoulders
    ctx.fillStyle = '#22364d';
    ctx.beginPath(); ctx.arc(x, y - r * 0.55 * crouch, r * 0.55, Math.PI, 0); ctx.fill();
    // head + cap
    ctx.fillStyle = hurtT > 0 ? '#fff' : '#d9a066';
    ctx.beginPath(); ctx.arc(x, y - r * 0.75 * crouch, r * 0.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#101820';
    ctx.beginPath(); ctx.arc(x, y - r * 0.85 * crouch, r * 0.52, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    // visor stripe toward aim
    ctx.strokeStyle = '#66d9ff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(aim) * r * 0.4, y - r * 0.75 * crouch + Math.sin(aim) * r * 0.2);
    ctx.lineTo(x + Math.cos(aim) * r * 0.85, y - r * 0.75 * crouch + Math.sin(aim) * r * 0.55); ctx.stroke();
    // gun toward aim
    const gx = x + Math.cos(aim) * r * 0.9, gy = y + Math.sin(aim) * r * 0.9;
    ctx.strokeStyle = '#37474f'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + Math.cos(aim) * r * 0.4, y + Math.sin(aim) * r * 0.4);
    ctx.lineTo(gx, gy); ctx.stroke();
    // roll dash streaks
    if (rollT > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const bx = x - Math.cos(aim) * (r + i * 7), by = y - Math.sin(aim) * (r + i * 7);
        ctx.beginPath(); ctx.moveTo(bx - 3, by); ctx.lineTo(bx + 5, by); ctx.stroke();
      }
    }
    // sneak indicator — low profile ripple
    if (mode === 'sneak' || mode === 'crouch') {
      ctx.strokeStyle = 'rgba(129,212,250,0.6)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x, y, r + 3, 0, 7); ctx.stroke();
    }
  }

  function drawThug(ctx, e, X, Y, scale, t) {
    const ex = X(e.x), ey = Y(e.y), r = D.ENEMY.radius * scale;
    if (e.dead) {
      // corpse — sprawled, X eyes
      ctx.fillStyle = '#3e2723';
      ctx.beginPath(); ctx.ellipse(ex, ey + r * 0.5, r * 1.3, r * 0.5, e.face, 0, 7); ctx.fill();
      ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
      const c = Math.cos(e.face), s2 = Math.sin(e.face);
      ctx.beginPath(); ctx.moveTo(ex - 4 * c - 3 * s2, ey - 3 * s2 + 4 * c); ctx.lineTo(ex + 4 * c - 3 * s2, ey + 3 * s2 + 4 * c); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ex - 4 * c + 3 * s2, ey - 3 * s2 + 4 * c); ctx.lineTo(ex + 4 * c + 3 * s2, ey + 3 * s2 + 4 * c); ctx.stroke();
      return;
    }
    const stateCol = e.state === 'fight' ? '#e53935' : e.state === 'alert' ? '#fb8c00' : '#8d6e63';
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(ex, ey + r * 0.7, r, r * 0.4, 0, 0, 7); ctx.fill();
    // legs (walk cycle by patrol)
    const moving = e.state === 'patrol' || e.state === 'chase';
    const step = moving ? Math.sin(t * 8 + e.i * 2) * 3 : 0;
    ctx.strokeStyle = '#263238'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ex - 3, ey + r * 0.4); ctx.lineTo(ex - 3 + step, ey + r); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ex + 3, ey + r * 0.4); ctx.lineTo(ex + 3 - step, ey + r); ctx.stroke();
    // torso — jacket
    const tg = ctx.createRadialGradient(ex - 2, ey - 3, 1, ex, ey, r);
    tg.addColorStop(0, lighten(stateCol, 30)); tg.addColorStop(1, stateCol);
    ctx.fillStyle = tg;
    ctx.beginPath(); ctx.arc(ex, ey, r, 0, 7); ctx.fill();
    ctx.strokeStyle = '#3e2723'; ctx.lineWidth = 1.5; ctx.stroke();
    // head
    ctx.fillStyle = '#d9a066'; ctx.beginPath(); ctx.arc(ex, ey - r * 0.55, r * 0.55, 0, 7); ctx.fill();
    ctx.fillStyle = '#3e2723'; ctx.beginPath(); ctx.arc(ex, ey - r * 0.7, r * 0.55, Math.PI, 0); ctx.fill();
    // eyes toward facing
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(ex + Math.cos(e.face) * r * 0.15 - Math.sin(e.face) * 2, ey - r * 0.6, 1.6, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(ex + Math.cos(e.face) * r * 0.15 + Math.sin(e.face) * 2, ey - r * 0.6, 1.6, 0, 7); ctx.fill();
    ctx.fillStyle = '#222';
    ctx.beginPath(); ctx.arc(ex + Math.cos(e.face) * r * 0.35, ey - r * 0.6, 0.9, 0, 7); ctx.fill();
    // weapon hint
    ctx.strokeStyle = '#455a64'; ctx.lineWidth = 2.5;
    const wa = e.face;
    ctx.beginPath(); ctx.moveTo(ex + Math.cos(wa) * r * 0.6, ey + Math.sin(wa) * r * 0.6);
    ctx.lineTo(ex + Math.cos(wa) * r * 1.3, ey + Math.sin(wa) * r * 1.3); ctx.stroke();
    // state icon + meters
    ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center';
    if (e.state === 'alert') { ctx.fillStyle = '#ffb300'; ctx.fillText('?', ex, ey - r - 6); }
    if (e.state === 'fight') {
      ctx.fillStyle = '#ef5350'; ctx.fillText('!', ex, ey - r - 6);
      FX && FX.glow && FX.glow(ctx, ex, ey, r * 2.4, '#ef5350', 0.12);
    }
    if (e.det > 0 && e.det < 1 && e.state !== 'fight') {
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(ex - 11, ey - r - 11, 22, 3);
      ctx.fillStyle = '#ffb300'; ctx.fillRect(ex - 11, ey - r - 11, 22 * e.det, 3);
    }
    if (e.state === 'fight' || e.hp < D.ENEMY.hp) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(ex - 11, ey + r + 4, 22, 3);
      ctx.fillStyle = '#66bb6a'; ctx.fillRect(ex - 11, ey + r + 4, 22 * Math.max(0, e.hp / D.ENEMY.hp), 3);
    }
    ctx.textAlign = 'left';
  }
  function lighten(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, (n >> 16) + amt), g = Math.min(255, ((n >> 8) & 255) + amt), b = Math.min(255, (n & 255) + amt);
    return `rgb(${r},${g},${b})`;
  }

  // ---------- main draw ----------
  function draw(ctx, s) {
    T += 1 / 60;
    ctx.fillStyle = '#05070d'; ctx.fillRect(0, 0, VW, VH);
    if (s.phase === 'title') return drawTitle(ctx, s);
    const p = s.s.player;
    const scale = Math.min(VW / 60, VH / 40);
    cam.x += (p.x - (cam.x + VW / scale / 2)) * 0.12;
    cam.y += (p.y - (cam.y + VH / scale / 2)) * 0.12;
    const X = wx => (wx - cam.x) * scale, Y = wy => (wy - cam.y) * scale;

    // deep water beyond world east edge (visual only)
    const waterX = X(160);
    if (waterX < VW) {
      const wg = ctx.createLinearGradient(waterX, 0, VW, 0);
      wg.addColorStop(0, 'rgba(10,40,80,0.9)'); wg.addColorStop(1, '#061a33');
      ctx.fillStyle = wg; ctx.fillRect(waterX, 0, VW - waterX, VH);
      // wave shimmer
      ctx.strokeStyle = 'rgba(120,180,255,0.25)'; ctx.lineWidth = 1;
      for (let i = 0; i < 14; i++) {
        const wy = (i * 53 + T * 20) % VH;
        ctx.beginPath(); ctx.moveTo(waterX + 4, wy); ctx.lineTo(VW - 10, wy + Math.sin(T * 2 + i) * 2); ctx.stroke();
      }
    }

    // ground zones
    for (const g of D.GROUND) groundZone(ctx, g, X, Y, scale);
    // grid texture
    ctx.strokeStyle = 'rgba(255,255,255,0.045)'; ctx.lineWidth = 1;
    for (let gx = Math.floor(cam.x / 10) * 10; gx < cam.x + VW / scale; gx += 10) {
      ctx.beginPath(); ctx.moveTo(X(gx), 0); ctx.lineTo(X(gx), VH); ctx.stroke();
    }
    for (let gy = Math.floor(cam.y / 10) * 10; gy < cam.y + VH / scale; gy += 10) {
      ctx.beginPath(); ctx.moveTo(0, Y(gy)); ctx.lineTo(VW, Y(gy)); ctx.stroke();
    }

    // exit marker — green zone with beacon
    const ex = D.EXIT;
    const pulse = 0.5 + 0.3 * Math.sin(T * 3);
    ctx.fillStyle = `rgba(102,187,106,${0.18 + pulse * 0.1})`;
    ctx.fillRect(X(ex.x), Y(ex.y), ex.w * scale, ex.h * scale);
    ctx.strokeStyle = '#66bb6a'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -T * 20;
    ctx.strokeRect(X(ex.x), Y(ex.y), ex.w * scale, ex.h * scale); ctx.setLineDash([]);
    FX && FX.glow && FX.glow(ctx, X(ex.x + ex.w / 2), Y(ex.y + ex.h / 2), 26, '#66bb6a', 0.3 + pulse * 0.2);
    txt(ctx, 'PIER EXIT', X(ex.x + ex.w / 2), Y(ex.y) - 8, 11, '#a5d6a7', 'center', true);

    // breakables — detailed per type
    for (const b of s.s.breakables) {
      if (b.dead) continue;
      const bx = X(b.x - b.w / 2), by = Y(b.y - b.h / 2), bw = b.w * scale, bh = b.h * scale;
      if (b.type === 'barrel' || b.type === 'gas') {
        const col = b.type === 'gas' ? '#c62828' : '#bf360c';
        const g2 = ctx.createLinearGradient(bx, by, bx + bw, by);
        g2.addColorStop(0, col); g2.addColorStop(0.5, lighten(col, 40)); g2.addColorStop(1, col);
        ctx.fillStyle = g2; rr(ctx, bx, by, bw, bh, 3); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1; rr(ctx, bx, by, bw, bh, 3); ctx.stroke();
        // ribs
        ctx.strokeStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath(); ctx.moveTo(bx + bw * 0.3, by); ctx.lineTo(bx + bw * 0.3, by + bh); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(bx + bw * 0.7, by); ctx.lineTo(bx + bw * 0.7, by + bh); ctx.stroke();
        // hazard diamond
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.fillRect(bx + bw / 2 - 3, by + bh / 2 - 3, 6, 6);
        if (b.type === 'gas') { ctx.fillStyle = '#ff5252'; ctx.font = 'bold 8px monospace'; ctx.textAlign = 'center'; ctx.fillText('!', bx + bw / 2, by + bh / 2 + 3); ctx.textAlign = 'left'; }
      } else if (b.type === 'crate') {
        ctx.fillStyle = '#8d6e63'; rr(ctx, bx, by, bw, bh, 2); ctx.fill();
        const cg = ctx.createLinearGradient(bx, by, bx, by + bh);
        cg.addColorStop(0, 'rgba(255,255,255,0.15)'); cg.addColorStop(1, 'rgba(0,0,0,0.2)');
        ctx.fillStyle = cg; rr(ctx, bx, by, bw, bh, 2); ctx.fill();
        ctx.strokeStyle = '#4e342e'; ctx.lineWidth = 1.5; rr(ctx, bx, by, bw, bh, 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + bw, by + bh); ctx.moveTo(bx + bw, by); ctx.lineTo(bx, by + bh); ctx.stroke();
      } else if (b.type === 'extinguisher') {
        ctx.fillStyle = '#e53935'; rr(ctx, bx + bw * 0.2, by, bw * 0.6, bh, 3); ctx.fill();
        ctx.fillStyle = '#78909c'; ctx.fillRect(bx + bw * 0.4, by - 2, bw * 0.2, 3);
        ctx.fillStyle = '#fff'; ctx.fillRect(bx + bw * 0.35, by + bh * 0.4, bw * 0.3, bh * 0.2);
      } else { // ebox — electrical panel
        ctx.fillStyle = '#78909c'; rr(ctx, bx, by, bw, bh, 2); ctx.fill();
        ctx.fillStyle = '#eceff1'; ctx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
        ctx.fillStyle = '#ffb300'; ctx.fillRect(bx + bw * 0.3, by + bh * 0.3, 3, 3);
        ctx.fillStyle = '#ff5252'; ctx.fillRect(bx + bw * 0.6, by + bh * 0.3, 3, 3);
      }
      // hp bar when damaged
      if (b.hp < D.BREAKABLE_STATS[b.type].hp) {
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(bx, by - 5, bw, 3);
        ctx.fillStyle = '#ffd54f'; ctx.fillRect(bx, by - 5, bw * (b.hp / D.BREAKABLE_STATS[b.type].hp), 3);
      }
    }

    // walls
    for (const w of D.WALLS) drawWall(ctx, w, X, Y, scale, T);

    // lamps — pole + glow drawn in light pass
    for (const [lx, ly, lr] of D.LAMPS) {
      const x = X(lx), y = Y(ly);
      ctx.fillStyle = '#37474f'; ctx.fillRect(x - 1, y - scale * 0.6, 2.5, scale * 0.6);
      ctx.fillStyle = '#ffd54f';
      ctx.beginPath(); ctx.arc(x, y - scale * 0.7, 2.5, 0, 7); ctx.fill();
      FX && FX.glow && FX.glow(ctx, x, y - scale * 0.7, 10, '#ffd54f', 0.5);
    }

    // enemy vision cones
    for (const e of s.s.enemies) {
      if (e.dead || (e.state !== 'alert' && e.state !== 'fight')) continue;
      const col = e.state === 'fight' ? '255,82,82' : '255,213,79';
      const grad = ctx.createRadialGradient(X(e.x), Y(e.y), 0, X(e.x), Y(e.y), e.visionFar[1] * scale);
      grad.addColorStop(0, `rgba(${col},0.13)`); grad.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.moveTo(X(e.x), Y(e.y));
      ctx.arc(X(e.x), Y(e.y), e.visionFar[1] * scale, e.face - D.ENEMY.visionOuter, e.face + D.ENEMY.visionOuter);
      ctx.closePath(); ctx.fill();
      // inner cone brighter
      const grad2 = ctx.createRadialGradient(X(e.x), Y(e.y), 0, X(e.x), Y(e.y), e.visionFar[0] * scale);
      grad2.addColorStop(0, `rgba(${col},0.10)`); grad2.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = grad2;
      ctx.beginPath(); ctx.moveTo(X(e.x), Y(e.y));
      ctx.arc(X(e.x), Y(e.y), e.visionFar[0] * scale, e.face - D.ENEMY.visionInner, e.face + D.ENEMY.visionInner);
      ctx.closePath(); ctx.fill();
    }

    // noise rings (footsteps / gunshots)
    for (const n of s.s.noise) {
      const a = Math.min(1, n.t * 2);
      ctx.strokeStyle = `rgba(255,213,79,${0.5 * a})`; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(X(n.x), Y(n.y), (n.radius || 5) * scale * (1.2 - n.t), 0, 7); ctx.stroke();
    }

    // shells in flight
    for (const sh of s.s.shells) {
      FX && FX.glow && FX.glow(ctx, X(sh.tx), Y(sh.ty), 10, '#d7ccc8', 0.5);
      ctx.fillStyle = '#d7ccc8'; ctx.beginPath(); ctx.arc(X(sh.tx), Y(sh.ty), 2.5, 0, 7); ctx.fill();
    }

    // enemies
    for (const e of s.s.enemies) drawThug(ctx, e, X, Y, scale, T);

    // player
    if (!p.dead) {
      const px = X(p.x), py = Y(p.y), r = p.r * scale;
      drawAgent(ctx, px, py, p.aim, p.mode, r, p.rollT || 0, p.hurtT || 0, T);
      // melee arc flash
      if (p.meleeAnim > 0) {
        ctx.strokeStyle = `rgba(255,255,255,${Math.min(1, p.meleeAnim * 3)})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(px, py, r * 2.2, p.aim - 1, p.aim + 1); ctx.stroke();
      }
    }

    // bullets — tracers with glow
    for (const b of s.s.bullets) {
      const tx = X(b.x - b.vx * 0.02), ty = Y(b.y - b.vy * 0.02);
      const col = b.owner === 'player' ? '#fff9c4' : '#ff8a80';
      ctx.strokeStyle = col; ctx.lineWidth = 2;
      ctx.shadowColor = col; ctx.shadowBlur = 4;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(X(b.x), Y(b.y)); ctx.stroke();
      ctx.shadowBlur = 0;
    }

    // particles — sparks/debris
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const pt of s.s.parts) {
      ctx.globalAlpha = Math.min(1, pt.t * 2.5);
      FX && FX.glow && FX.glow(ctx, X(pt.x), Y(pt.y), 5, pt.color, 0.5 * Math.min(1, pt.t * 2));
      ctx.fillStyle = pt.color;
      ctx.fillRect(X(pt.x) - 1.5, Y(pt.y) - 1.5, 3, 3);
    }
    ctx.restore(); ctx.globalAlpha = 1;

    // ---- night lighting pass ----
    ctx.fillStyle = 'rgba(3,5,12,0.62)'; ctx.fillRect(0, 0, VW, VH);
    ctx.globalCompositeOperation = 'destination-out';
    const punch = (wx, wy, r, strength = 1) => {
      const g = ctx.createRadialGradient(X(wx), Y(wy), 0, X(wx), Y(wy), r * scale);
      g.addColorStop(0, `rgba(0,0,0,${strength})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X(wx), Y(wy), r * scale, 0, 7); ctx.fill();
    };
    for (const [lx, ly, lr] of D.LAMPS) punch(lx, ly, lr * 0.95, 0.95);
    punch(p.x, p.y, 7.5, 0.85);
    for (const b of s.s.bullets) punch(b.x, b.y, 3, 0.7);
    for (const pt of s.s.parts) if (pt.t > 0.3) punch(pt.x, pt.y, 2, 0.5);
    for (const sh of s.s.shells) punch(sh.tx, sh.ty, 3, 0.5);
    ctx.globalCompositeOperation = 'source-over';

    drawHUD(ctx, s);
    if (['dead', 'win'].includes(s.phase)) drawEnd(ctx, s);
    if (s.msgT > 0 && s.phase === 'play') {
      FX && FX.panel && FX.panel(ctx, VW / 2 - 200, 22, 400, 28, { radius: 8, fill: 'rgba(8,10,16,0.8)', border: '#ffd54f' });
      txt(ctx, s.msg, VW / 2, 37, 15, '#ffd54f', 'center', true);
    }
  }
  function txt(ctx, str, x, y, size, color, align, bold) {
    ctx.fillStyle = color; ctx.font = `${bold ? 'bold ' : ''}${size}px monospace`;
    ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function drawHUD(ctx, s) {
    const p = s.s.player;
    // bottom console
    ctx.fillStyle = 'rgba(5,8,14,0.88)'; ctx.fillRect(0, VH - 46, VW, 46);
    ctx.fillStyle = '#4fc3f7'; ctx.fillRect(0, VH - 46, VW, 2);
    // hp bar
    ctx.fillStyle = 'rgba(255,255,255,0.1)'; rr(ctx, 14, VH - 36, 150, 13, 6); ctx.fill();
    const hpF = Math.max(0, p.hp / D.PLAYER.hp);
    if (hpF > 0) {
      const hg = ctx.createLinearGradient(14, 0, 164, 0);
      hg.addColorStop(0, hpF > 0.3 ? '#66bb6a' : '#ef5350'); hg.addColorStop(1, hpF > 0.3 ? '#43a047' : '#c62828');
      ctx.fillStyle = hg; rr(ctx, 14, VH - 36, Math.max(13, 150 * hpF), 13, 6); ctx.fill();
    }
    txt(ctx, `HP ${Math.ceil(p.hp)}`, 22, VH - 29, 11, '#fff', 'left', true);
    // mode chip
    const modeNames = { sneak: 'SNEAK', walk: 'WALK', run: 'RUN', crouch: 'CROUCH' };
    ctx.fillStyle = '#4fc3f7'; rr(ctx, 172, VH - 38, 74, 17, 8); ctx.fill();
    txt(ctx, modeNames[p.mode], 209, VH - 29, 10, '#06222e', 'center', true);
    if (p.rollT > 0) { ctx.fillStyle = '#ffd54f'; rr(ctx, 252, VH - 38, 52, 17, 8); ctx.fill(); txt(ctx, 'ROLL', 278, VH - 29, 10, '#3e2723', 'center', true); }
    // weapon
    const wname = p.weapons[p.wIndex];
    const w = D.WEAPONS[wname];
    ctx.fillStyle = '#ffd54f'; ctx.font = 'bold 15px monospace'; ctx.textAlign = 'left';
    ctx.fillText(`${w.name}  ${p.reloading > 0 ? 'RELOADING…' : p.ammo[wname] + '/' + w.mag}`, 320, VH - 28);
    txt(ctx, `kills ${s.s.kills} · ${s.s.time.toFixed(0)}s`, 320, VH - 12, 11, '#90a4ae', 'left');
    // controls hint (dim)
    txt(ctx, 'WASD move · mouse aim · LMB fire · RMB strike · F kick · X roll · C crouch · SHIFT sneak · Z shell · R reload · TAB weapon', 14, VH - 54, 9, 'rgba(144,164,174,0.8)', 'left');
    // threat indicator
    let nearest = null, nd = 1e9;
    for (const e of s.s.enemies) {
      if (e.dead || (e.state !== 'alert' && e.state !== 'fight')) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < nd) { nd = d; nearest = e; }
    }
    if (nearest) {
      txt(ctx, `${nearest.state === 'fight' ? 'ENGAGED' : 'SPOTTED?'} — ${nearest.name} (${nd.toFixed(0)}m)`, VW - 16, VH - 30, 13, nearest.state === 'fight' ? '#ef5350' : '#ffb300', 'right', true);
      // directional arrow toward threat
      const a = Math.atan2(nearest.y - p.y, nearest.x - p.x);
      ctx.save(); ctx.translate(VW - 40, VH - 66); ctx.rotate(a);
      ctx.fillStyle = nearest.state === 'fight' ? '#ef5350' : '#ffb300';
      ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-4, -5); ctx.lineTo(-4, 5); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  function drawTitle(ctx, s) {
    // moonlit harbor backdrop
    const g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, '#060a18'); g.addColorStop(0.6, '#0d1830'); g.addColorStop(1, '#05070d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    // moon
    FX && FX.glow && FX.glow(ctx, VW * 0.72, 90, 90, '#8fb4ff', 0.4);
    ctx.fillStyle = '#dfe8ff'; ctx.beginPath(); ctx.arc(VW * 0.72, 90, 34, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(160,180,220,0.5)';
    ctx.beginPath(); ctx.arc(VW * 0.71, 84, 7, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(VW * 0.74, 96, 5, 0, 7); ctx.fill();
    // stars
    for (let i = 0; i < 70; i++) {
      const sx = (i * 137) % VW, sy = (i * 89) % (VH * 0.5);
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(T * 2 + i));
      ctx.globalAlpha = tw * 0.8; ctx.fillStyle = '#fff';
      ctx.fillRect(sx, sy, i % 6 === 0 ? 2 : 1, i % 6 === 0 ? 2 : 1);
    }
    ctx.globalAlpha = 1;
    // water + container silhouettes
    const wy = VH * 0.62;
    ctx.fillStyle = '#0a2038'; ctx.fillRect(0, wy, VW, VH - wy);
    ctx.strokeStyle = 'rgba(120,180,255,0.2)'; ctx.lineWidth = 1;
    for (let i = 0; i < 12; i++) {
      const yy = wy + 10 + ((i * 23 + T * 15) % (VH - wy - 15));
      ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(VW, yy + Math.sin(T + i) * 2); ctx.stroke();
    }
    // container stacks silhouette
    for (let i = 0; i < 8; i++) {
      const cx = VW * (0.1 + i * 0.11), ch = 30 + (i % 3) * 18;
      ctx.fillStyle = ['#1a2f45', '#2a1f35', '#142a20', '#33241a'][i % 4];
      ctx.fillRect(cx, wy - ch, 70, ch);
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      for (let r = 0; r < ch; r += 7) { ctx.beginPath(); ctx.moveTo(cx, wy - ch + r); ctx.lineTo(cx + 70, wy - ch + r); ctx.stroke(); }
    }
    // lamp posts
    for (let i = 0; i < 5; i++) {
      const lx = VW * (0.15 + i * 0.17);
      ctx.fillStyle = '#1c2733'; ctx.fillRect(lx, wy - 60, 4, 60);
      FX && FX.glow && FX.glow(ctx, lx + 2, wy - 62, 26, '#ffd54f', 0.4);
      ctx.fillStyle = '#ffd54f'; ctx.beginPath(); ctx.arc(lx + 2, wy - 62, 4, 0, 7); ctx.fill();
    }
    // title text
    ctx.textAlign = 'center';
    txt(ctx, 'HARBOR NIGHT PROWL', VW / 2, VH * 0.3, 42, '#4fc3f7', 'center', true);
    txt(ctx, 'Stay in the shadows', VW / 2, VH * 0.3 + 36, 17, '#90a4ae', 'center');
    txt(ctx, 'Infiltrate the harbor, stay unseen, reach the pier exit.', VW / 2, VH * 0.3 + 66, 13, '#cfd8dc', 'center');
    txt(ctx, 'Sneak in shadows. Watch the vision cones. Watch your step on metal.', VW / 2, VH * 0.3 + 88, 12, '#78909c', 'center');
    txt(ctx, 'WASD move · mouse aim · LMB fire · RMB melee · SHIFT sneak · ENTER deploy', VW / 2, VH * 0.3 + 128, 13, '#ffd54f', 'center', true);
    txt(ctx, '12 thugs patrol the yard. Explosive barrels. One exit.', VW / 2, VH * 0.3 + 154, 11, '#546e7a', 'center');
  }

  function drawEnd(ctx, s) {
    ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(0, 0, VW, VH);
    ctx.textAlign = 'center';
    const win = s.phase === 'win';
    FX && FX.glow && FX.glow(ctx, VW / 2, VH / 2 - 40, 120, win ? '#66bb6a' : '#ef5350', 0.4);
    txt(ctx, win ? 'EXFILTRATED' : 'K.I.A.', VW / 2, VH / 2 - 40, 44, win ? '#66bb6a' : '#ef5350', 'center', true);
    txt(ctx, win ? `Score ${s.score} — ${s.s.kills} thugs down in ${s.s.time.toFixed(0)}s` : 'The harbor keeps its secrets.', VW / 2, VH / 2 + 4, 16, '#cfd8dc', 'center');
    txt(ctx, 'ENTER — title', VW / 2, VH / 2 + 46, 15, '#ffd54f', 'center', true);
  }

  return { draw, VW, VH, getCam: () => cam };
})();
if (typeof module !== 'undefined') module.exports = RENDER;
