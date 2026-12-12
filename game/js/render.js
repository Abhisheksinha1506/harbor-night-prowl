'use strict';
const RENDER = (() => {
  const D = DATA;
  const VW = 960, VH = 600;
  let cam = { x: 0, y: 0 };

  function draw(ctx, s) {
    ctx.fillStyle = '#070a12'; ctx.fillRect(0, 0, VW, VH);
    if (s.phase === 'title') return drawTitle(ctx, s);
    const p = s.s.player;
    const scale = Math.min(VW / 60, VH / 40); // ~60m x 40m view
    cam.x += (p.x - (cam.x + VW / scale / 2)) * 0.12;
    cam.y += (p.y - (cam.y + VH / scale / 2)) * 0.12;
    const X = wx => (wx - cam.x) * scale, Y = wy => (wy - cam.y) * scale;

    // ground zones
    for (const g of D.GROUND) {
      ctx.fillStyle = D.MATERIALS[g[4]].color;
      ctx.fillRect(X(g[0]), Y(g[1]), g[2] * scale, g[3] * scale);
    }
    // ground grid texture hint
    ctx.strokeStyle = 'rgba(0,0,0,0.08)'; ctx.lineWidth = 1;
    for (let gx = Math.floor(cam.x / 10) * 10; gx < cam.x + VW / scale; gx += 10) {
      ctx.beginPath(); ctx.moveTo(X(gx), 0); ctx.lineTo(X(gx), VH); ctx.stroke();
    }
    for (let gy = Math.floor(cam.y / 10) * 10; gy < cam.y + VH / scale; gy += 10) {
      ctx.beginPath(); ctx.moveTo(0, Y(gy)); ctx.lineTo(VW, Y(gy)); ctx.stroke();
    }

    // exit marker
    const ex = D.EXIT;
    ctx.fillStyle = 'rgba(102,187,106,0.25)'; ctx.fillRect(X(ex.x), Y(ex.y), ex.w * scale, ex.h * scale);
    ctx.strokeStyle = '#66bb6a'; ctx.setLineDash([4, 4]); ctx.strokeRect(X(ex.x), Y(ex.y), ex.w * scale, ex.h * scale); ctx.setLineDash([]);
    ctx.fillStyle = '#a5d6a7'; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center';
    ctx.fillText('PIER EXIT', X(ex.x + ex.w / 2), Y(ex.y - 0.5));

    // breakables
    for (const b of s.s.breakables) {
      if (b.dead) continue;
      const bw = b.w * scale, bh = b.h * scale;
      const col = { barrel: '#bf360c', crate: '#8d6e63', gas: '#c62828', extinguisher: '#e53935', ebox: '#78909c' }[b.type];
      ctx.fillStyle = col; ctx.fillRect(X(b.x - b.w / 2), Y(b.y - b.h / 2), bw, bh);
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.strokeRect(X(b.x - b.w / 2), Y(b.y - b.h / 2), bw, bh);
      // hp bar for damaged
      if (b.hp < D.BREAKABLE_STATS[b.type].hp) {
        ctx.fillStyle = '#333'; ctx.fillRect(X(b.x - b.w / 2), Y(b.y - b.h / 2) - 4, bw, 3);
        ctx.fillStyle = '#ffd54f'; ctx.fillRect(X(b.x - b.w / 2), Y(b.y - b.h / 2) - 4, bw * (b.hp / D.BREAKABLE_STATS[b.type].hp), 3);
      }
    }

    // walls
    for (const w of D.WALLS) {
      const fence = w[5] === 'fence';
      ctx.fillStyle = fence ? 'rgba(120,144,156,0.55)' : D.MATERIALS[w[4]].color;
      ctx.fillRect(X(w[0]), Y(w[1]), w[2] * scale, w[3] * scale);
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.strokeRect(X(w[0]), Y(w[1]), w[2] * scale, w[3] * scale);
      if (fence) { // chainlink hint
        ctx.strokeStyle = 'rgba(255,255,255,0.15)';
        for (let i = 0; i < w[2] * 2; i++) {
          const fx = X(w[0]) + i * 7;
          ctx.beginPath(); ctx.moveTo(fx, Y(w[1])); ctx.lineTo(fx + 7, Y(w[1] + w[3])); ctx.stroke();
        }
      }
    }

    // lamps (glow drawn in light pass)
    for (const [lx, ly] of D.LAMPS) {
      ctx.fillStyle = '#ffd54f'; ctx.beginPath(); ctx.arc(X(lx), Y(ly), 2.5, 0, 7); ctx.fill();
    }

    // enemy vision cones (only when alert/fight)
    for (const e of s.s.enemies) {
      if (e.dead || (e.state !== 'alert' && e.state !== 'fight')) continue;
      const grad = ctx.createRadialGradient(X(e.x), Y(e.y), 0, X(e.x), Y(e.y), e.visionFar[1] * scale);
      const col = e.state === 'fight' ? '255,82,82' : '255,213,79';
      grad.addColorStop(0, `rgba(${col},0.14)`); grad.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(X(e.x), Y(e.y));
      ctx.arc(X(e.x), Y(e.y), e.visionFar[1] * scale, e.face - D.ENEMY.visionOuter, e.face + D.ENEMY.visionOuter);
      ctx.closePath(); ctx.fill();
    }

    // shells (distractors in flight)
    for (const sh of s.s.shells) {
      ctx.fillStyle = '#d7ccc8'; ctx.beginPath(); ctx.arc(X(sh.tx), Y(sh.ty), 2, 0, 7); ctx.fill();
    }

    // enemies
    for (const e of s.s.enemies) {
      if (e.dead) { drawCorpse(ctx, X, Y, e); continue; }
      const ex = X(e.x), ey = Y(e.y), r = D.ENEMY.radius * scale;
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(ex, ey + r * 0.6, r, r * 0.4, 0, 0, 7); ctx.fill();
      ctx.fillStyle = e.state === 'fight' ? '#e53935' : e.state === 'alert' ? '#fb8c00' : '#8d6e63';
      ctx.beginPath(); ctx.arc(ex, ey, r, 0, 7); ctx.fill();
      ctx.strokeStyle = '#3e2723'; ctx.lineWidth = 2; ctx.stroke();
      // facing tick
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + Math.cos(e.face) * r * 1.5, ey + Math.sin(e.face) * r * 1.5); ctx.stroke();
      // state icon
      ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center';
      if (e.state === 'alert') ctx.fillStyle = '#ffb300', ctx.fillText('?', ex, ey - r - 4);
      if (e.state === 'fight') ctx.fillStyle = '#ef5350', ctx.fillText('!', ex, ey - r - 4);
      // detection meter
      if (e.det > 0 && e.det < 1 && e.state !== 'fight') {
        ctx.fillStyle = '#333'; ctx.fillRect(ex - 10, ey - r - 8, 20, 3);
        ctx.fillStyle = '#ffb300'; ctx.fillRect(ex - 10, ey - r - 8, 20 * e.det, 3);
      }
      // hp bar in fight
      if (e.state === 'fight' || e.hp < D.ENEMY.hp) {
        ctx.fillStyle = '#333'; ctx.fillRect(ex - 10, ey + r + 3, 20, 3);
        ctx.fillStyle = '#66bb6a'; ctx.fillRect(ex - 10, ey + r + 3, 20 * (e.hp / D.ENEMY.hp), 3);
      }
      ctx.textAlign = 'left';
    }

    // player
    if (!p.dead) {
      const px = X(p.x), py = Y(p.y), r = p.r * scale;
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(px, py + r * 0.6, r, r * 0.4, 0, 0, 7); ctx.fill();
      ctx.fillStyle = p.hurtT > 0 ? '#fff' : '#4fc3f7';
      ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill();
      ctx.strokeStyle = '#01579b'; ctx.lineWidth = 2; ctx.stroke();
      // aim line + gun
      ctx.strokeStyle = '#b3e5fc'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(p.aim) * r * 1.6, py + Math.sin(p.aim) * r * 1.6); ctx.stroke();
      // crouch indicator
      if (p.mode === 'crouch') { ctx.strokeStyle = '#81d4fa'; ctx.beginPath(); ctx.arc(px, py, r + 2, 0, 7); ctx.stroke(); }
      if (p.rollT > 0) { ctx.strokeStyle = '#fff'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(px, py, r + 4, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
    }

    // bullets (tracers)
    for (const b of s.s.bullets) {
      const tx = X(b.x - b.vx * 0.02), ty = Y(b.y - b.vy * 0.02);
      ctx.strokeStyle = b.owner === 'player' ? '#fff9c4' : '#ff8a80';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(X(b.x), Y(b.y)); ctx.stroke();
    }

    // particles
    for (const pt of s.s.parts) {
      ctx.globalAlpha = Math.min(1, pt.t * 2.5);
      ctx.fillStyle = pt.color;
      ctx.fillRect(X(pt.x) - 1.5, Y(pt.y) - 1.5, 3, 3);
      ctx.globalAlpha = 1;
    }

    // ---- night lighting pass ----
    ctx.fillStyle = 'rgba(3,5,12,0.62)'; ctx.fillRect(0, 0, VW, VH);
    ctx.globalCompositeOperation = 'destination-out';
    const punch = (wx, wy, r, strength = 1) => {
      const g = ctx.createRadialGradient(X(wx), Y(wy), 0, X(wx), Y(wy), r * scale);
      g.addColorStop(0, `rgba(0,0,0,${strength})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X(wx), Y(wy), r * scale, 0, 7); ctx.fill();
    };
    for (const [lx, ly, lr] of D.LAMPS) punch(lx, ly, lr * 0.9, 0.95);
    punch(p.x, p.y, 7, 0.8); // personal glow
    for (const b of s.s.bullets) punch(b.x, b.y, 3, 0.7);
    for (const pt of s.s.parts) if (pt.t > 0.3) punch(pt.x, pt.y, 2, 0.5);
    ctx.globalCompositeOperation = 'source-over';

    drawHUD(ctx, s);
    if (['dead', 'win'].includes(s.phase)) drawEnd(ctx, s);
    if (s.msgT > 0 && s.phase === 'play') {
      ctx.textAlign = 'center'; ctx.fillStyle = '#ffd54f'; ctx.font = 'bold 16px monospace';
      ctx.fillText(s.msg, VW / 2, 30);
      ctx.textAlign = 'left';
    }
  }
  function drawCorpse(ctx, X, Y, e) {
    ctx.fillStyle = '#4e342e';
    ctx.beginPath(); ctx.ellipse(X(e.x), Y(e.y), D.ENEMY.radius * D.PX * 0.8, D.ENEMY.radius * D.PX * 0.4, 0.6, 0, 7); ctx.fill();
  }
  function drawHUD(ctx, s) {
    const p = s.s.player;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, VH - 44, VW, 44);
    // hp
    ctx.fillStyle = '#333'; ctx.fillRect(14, VH - 34, 140, 12);
    ctx.fillStyle = p.hp > 30 ? '#66bb6a' : '#ef5350'; ctx.fillRect(14, VH - 34, 140 * (p.hp / D.PLAYER.hp), 12);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px monospace'; ctx.fillText(`HP ${Math.ceil(p.hp)}`, 18, VH - 25);
    // weapon
    const wname = p.weapons[p.wIndex];
    const w = D.WEAPONS[wname];
    ctx.fillStyle = '#ffd54f'; ctx.font = 'bold 14px monospace';
    ctx.fillText(`${w.name}  ${p.reloading > 0 ? 'RELOADING…' : p.ammo[wname] + '/' + w.mag}`, 170, VH - 26);
    ctx.fillStyle = '#90a4ae'; ctx.font = '11px monospace';
    const modeNames = { sneak: 'SNEAK', walk: 'WALK', run: 'RUN', crouch: 'CROUCH' };
    ctx.fillText(`${modeNames[p.mode]}${p.rollT > 0 ? ' · ROLL' : ''}   kills ${s.s.kills}`, 170, VH - 12);
    // controls hint
    ctx.fillStyle = '#78909c'; ctx.font = '10px monospace';
    ctx.fillText('WASD move · mouse aim · LMB fire · RMB strike · F kick · X roll · C crouch · SHIFT sneak · Z shell · R reload · TAB weapon · Q/E peek', 14, VH - 50 > 0 ? VH - 50 : VH - 50);
    // threat indicator: nearest alerted enemy
    let nearest = null, nd = 1e9;
    for (const e of s.s.enemies) {
      if (e.dead || (e.state !== 'alert' && e.state !== 'fight')) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < nd) { nd = d; nearest = e; }
    }
    if (nearest) {
      ctx.textAlign = 'right';
      ctx.fillStyle = nearest.state === 'fight' ? '#ef5350' : '#ffb300';
      ctx.font = 'bold 13px monospace';
      ctx.fillText(`${nearest.state === 'fight' ? 'ENGAGED' : 'SPOTTED?'} — ${nearest.name} (${nd.toFixed(0)}m)`, VW - 14, VH - 26);
      ctx.textAlign = 'left';
    }
  }
  function drawTitle(ctx, s) {
    ctx.fillStyle = '#070a12'; ctx.fillRect(0, 0, VW, VH);
    // moonlit harbor backdrop
    const g = ctx.createRadialGradient(VW * 0.7, 80, 10, VW * 0.7, 80, 300);
    g.addColorStop(0, 'rgba(120,160,255,0.15)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#4fc3f7'; ctx.font = 'bold 44px monospace';
    ctx.fillText('HARBOR NIGHT PROWL', VW / 2, VH / 2 - 70);
    ctx.fillStyle = '#90a4ae'; ctx.font = '15px monospace';
    ctx.fillText('Stay in the shadows', VW / 2, VH / 2 - 44);
    ctx.fillStyle = '#cfd8dc'; ctx.font = '13px monospace';
    ctx.fillText('Infiltrate the harbor, stay unseen, reach the pier exit.', VW / 2, VH / 2 - 16);
    ctx.fillText('Sneak in shadows. Watch the vision cones. Watch your step on metal.', VW / 2, VH / 2 + 4);
    ctx.fillStyle = '#ffd54f'; ctx.font = 'bold 15px monospace';
    ctx.fillText('WASD move · mouse aim · LMB fire · RMB melee · SHIFT sneak · ENTER deploy', VW / 2, VH / 2 + 48);
    ctx.fillStyle = '#546e7a'; ctx.font = '11px monospace';
    ctx.fillText('12 thugs patrol the yard. Explosive barrels. One exit.', VW / 2, VH / 2 + 76);
  }
  function drawEnd(ctx, s) {
    ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(0, 0, VW, VH);
    ctx.textAlign = 'center';
    ctx.fillStyle = s.phase === 'win' ? '#66bb6a' : '#ef5350';
    ctx.font = 'bold 42px monospace';
    ctx.fillText(s.phase === 'win' ? 'EXFILTRATED' : 'K.I.A.', VW / 2, VH / 2 - 30);
    ctx.fillStyle = '#cfd8dc'; ctx.font = '16px monospace';
    ctx.fillText(s.phase === 'win' ? `Score ${s.score} — ${s.s.kills} thugs down in ${s.s.time.toFixed(0)}s` : 'The harbor keeps its secrets.', VW / 2, VH / 2 + 6);
    ctx.fillStyle = '#ffd54f'; ctx.font = 'bold 15px monospace';
    ctx.fillText('ENTER — title', VW / 2, VH / 2 + 50);
  }
  return { draw, VW, VH, getCam: () => cam };
})();
