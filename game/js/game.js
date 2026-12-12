'use strict';
(function () {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  canvas.width = RENDER.VW; canvas.height = RENDER.VH;
  const s = SIM.create();
  const keys = {}; let last = 0;
  const mouse = { sx: RENDER.VW / 2, sy: RENDER.VH / 2, down: false };

  canvas.addEventListener('mousemove', e => {
    const r = canvas.getBoundingClientRect();
    mouse.sx = (e.clientX - r.left) * (RENDER.VW / r.width);
    mouse.sy = (e.clientY - r.top) * (RENDER.VH / r.height);
  });
  canvas.addEventListener('mousedown', e => {
    if (e.button === 0) mouse.down = true;
    if (e.button === 2) keys['__melee'] = true;
  });
  addEventListener('mouseup', e => { if (e.button === 0) mouse.down = false; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k)) e.preventDefault();
    if (!keys[k]) {
      if (s.phase === 'title' && k === 'enter') SIM.start(s);
      else if (['dead','win'].includes(s.phase) && k === 'enter') s.phase = 'title';
      else if (k === 'f11') { e.preventDefault(); s.phase = 'title'; }
      else if (k === 'tab') { e.preventDefault(); keys['__cycle'] = true; }
      else if (k === 'z') keys['__shell'] = true;
      else if (k === 'x') keys['__roll'] = true;
      else if (k === 'c') keys['__crouch'] = !keys['__crouch'];
      else if (k === 'r') keys['__reload'] = true;
      else if (k === 'f') keys['__kick'] = true;
      else if (k === 'q') keys['__peekL'] = true;
      else if (k === 'e') keys['__peekR'] = true;
    }
    keys[k] = true;
  });
  addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });

  const ONESHOT = ['__melee','__kick','__roll','__shell','__peekL','__peekR','__reload','__cycle'];

  function frame(ts) {
    requestAnimationFrame(frame);
    if (!last) last = ts;
    const dt = Math.min(0.05, (ts - last) / 1000); last = ts;
    if (s.phase !== 'title') {
      const scale = Math.min(RENDER.VW / 60, RENDER.VH / 40);
      const cam = RENDER.getCam();
      SIM.step(s, {
        u: keys['arrowup'] || keys['w'], d: keys['arrowdown'] || keys['s'],
        l: keys['arrowleft'] || keys['a'], r: keys['arrowright'] || keys['d'],
        sneak: !!keys['shift'], walk: !!keys['control'] || !!keys['alt'],
        crouchToggle: !!keys['__crouch'],
        fire: mouse.down, melee: !!keys['__melee'], kick: !!keys['__kick'],
        roll: !!keys['__roll'], shell: !!keys['__shell'], peekL: !!keys['__peekL'], peekR: !!keys['__peekR'],
        reload: !!keys['__reload'], cycle: !!keys['__cycle'],
        aimX: cam.x + mouse.sx / scale,
        aimY: cam.y + mouse.sy / scale,
      }, dt);
      for (const k of ONESHOT) keys[k] = false;
    }
    RENDER.draw(ctx, s);
  }
  requestAnimationFrame(frame);
})();
