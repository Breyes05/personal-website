// Bubble Room: bubble physics, popping, interest cards, "Just bubbles" and screensaver modes.
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var INTERESTS = [
    { name: 'Music', hue: 200, text: [
      'Hip hop, R&B, and oldies are always on rotation, with Steve Lacy, Omar Apollo, and Kid Cudi among my favorites.',
      'I also play bass with my friends, and the last concert I went to was J. Cole on his Fall Off Tour!' ] },
    { name: 'Games', hue: 120, text: [
      'I love both video games and board games.',
      'In Catan, wheat is my favorite resource. In Mario Kart 8, Yoshi and Waluigi Pinball is my favorite character and track combo. In Rocket League my rank is GC1!' ] },
    { name: 'Cooking', hue: 340, text: [
      'Cooking means a lot to me, whether I’m meal prepping for the week or sharing a meal with close friends and family.',
      'A few things I’ve made: steak, mac and cheese, chicken adobo, and mango sticky rice Krispy treats.' ] },
    { name: 'Sports', hue: 28, text: [
      'In my free time I play soccer, basketball, and ping pong, and I like to work out. Soccer has been part of my life for over 10 years.',
      'I also want to get better at pool, so I can stop scratching the cue ball.' ] },
    { name: 'Goals', hue: 265, text: [
      'Outside of my career, I want to learn to grow my own plants, set up a saltwater aquarium, and see more of the world.',
      'At the top of my travel list: The Philippines, Japan, and Greece.' ] }
  ];

  var canvas = document.getElementById('room');
  var ctx = canvas.getContext('2d');
  var W = 0, H = 0, DPR = 1;
  var bubbles = [];
  var gravity = false;
  var saver = false;
  var popped = 0;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function sizeTier(t) {
    var x = Math.random();
    if (t === 'large' || (t == null && x > 0.65)) return rand(72, 90);
    return rand(58, 72);
  }

  /* ---------- Sprites: each bubble is rendered once, then drawn every frame ---------- */
  function makeCanvas(r) {
    var c = document.createElement('canvas');
    var s = Math.ceil((r * 2 + 8) * DPR);
    c.width = c.height = s;
    var g = c.getContext('2d');
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.translate(r + 4, r + 4);
    return { c: c, g: g };
  }
  // Soft elliptical glow: radial gradient squashed into an ellipse
  function softEllipse(g, x, y, rx, ry, rot, stops) {
    g.save();
    g.translate(x, y); g.rotate(rot); g.scale(1, ry / rx);
    var grd = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    stops.forEach(function (s) { grd.addColorStop(s[0], s[1]); });
    g.fillStyle = grd;
    g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  // The thin-film color: rotates slowly, strongest at the rim, clear in the middle
  function filmSprite(b, mono) {
    var r = b.r, o = makeCanvas(r), g = o.g;
    g.save();
    g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.clip();
    if (mono) {
      // one color per bubble, slightly lighter on the side facing the light
      var one = g.createLinearGradient(-r, -r, r, r);
      one.addColorStop(0, 'hsl(' + b.hue + ', 100%, 72%)');
      one.addColorStop(1, 'hsl(' + b.hue + ', 95%, 52%)');
      g.fillStyle = one;
    } else if (g.createConicGradient) {
      var cg = g.createConicGradient(0, 0, 0);
      // six colors around the rim; the last stop repeats the first so there is no seam
      for (var i = 0; i <= 6; i++) {
        var h = (b.hue + (i % 6) * 60) % 360;
        cg.addColorStop(i / 6, 'hsla(' + h + ', 95%, ' + (i % 2 ? 72 : 64) + '%, 1)');
      }
      g.fillStyle = cg;
    } else g.fillStyle = 'hsl(' + b.hue + ',90%,70%)';
    g.fillRect(-r, -r, r * 2, r * 2);
    if (!mono) {
      // swirl of a second band so the film doesn't look like a clean color wheel
      var sw = g.createLinearGradient(-r, -r, r, r);
      sw.addColorStop(0, 'hsla(' + ((b.hue + 180) % 360) + ',90%,70%,0.35)');
      sw.addColorStop(0.5, 'rgba(255,255,255,0)');
      sw.addColorStop(1, 'hsla(' + ((b.hue + 90) % 360) + ',90%,70%,0.35)');
      g.fillStyle = sw; g.fillRect(-r, -r, r * 2, r * 2);
    }
    // carve out the middle: a bubble is nearly invisible face-on and colorful at grazing angles
    g.globalCompositeOperation = 'destination-out';
    var hole = g.createRadialGradient(0, 0, 0, 0, 0, r);
    hole.addColorStop(0, 'rgba(0,0,0,1)');
    hole.addColorStop(0.8, 'rgba(0,0,0,0.98)');
    hole.addColorStop(0.92, 'rgba(0,0,0,0.65)');
    hole.addColorStop(0.985, 'rgba(0,0,0,0.1)');
    hole.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = hole; g.fillRect(-r, -r, r * 2, r * 2);
    g.restore();
    return o.c;
  }

  // Lighting: fixed in place (the light source doesn't spin with the bubble)
  function lightSprite(b) {
    var r = b.r, o = makeCanvas(r), g = o.g;
    g.save();
    g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.clip();
    // faint sky reflected across the top half
    var sky = g.createLinearGradient(0, -r, 0, r * 0.2);
    sky.addColorStop(0, 'rgba(255,255,255,0.05)');
    sky.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sky; g.fillRect(-r, -r, r * 2, r * 2);
    // main window reflection, soft and curved with the surface
    // sits up near the top-left edge, curving with the surface
    softEllipse(g, -r * 0.5, -r * 0.52, r * 0.26, r * 0.12, -0.78, [[0, 'rgba(255,255,255,0.88)'], [0.45, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]);
    // tiny hot specular point inside it
    softEllipse(g, -r * 0.54, -r * 0.56, r * 0.07, r * 0.045, -0.78, [[0, 'rgba(255,255,255,0.95)'], [1, 'rgba(255,255,255,0)']]);
    g.restore();
    // bright rim where light grazes the edge, strongest toward the light
    var rim = g.createLinearGradient(-r, -r, r, r);
    rim.addColorStop(0, 'rgba(255,255,255,0.75)');
    rim.addColorStop(0.5, 'rgba(255,255,255,0.18)');
    rim.addColorStop(1, 'rgba(255,255,255,0.45)');
    g.strokeStyle = rim;
    g.lineWidth = Math.max(1, r * 0.025);
    g.beginPath(); g.arc(0, 0, r - g.lineWidth / 2, 0, Math.PI * 2); g.stroke();
    return o.c;
  }

  // Interest orbs: glossy gel spheres lit from above, with light glowing through the bottom
  function orbSprite(b) {
    var r = b.r, o = makeCanvas(r), g = o.g, h = b.hue;
    var body = g.createRadialGradient(0, r * 0.35, r * 0.05, 0, 0, r);
    body.addColorStop(0, 'hsl(' + h + ',100%,80%)');
    body.addColorStop(0.45, 'hsl(' + h + ',85%,55%)');
    body.addColorStop(0.85, 'hsl(' + h + ',85%,38%)');
    body.addColorStop(1, 'hsl(' + h + ',90%,28%)');
    g.fillStyle = body;
    g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
    g.save();
    g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.clip();
    // light passing through and pooling at the bottom
    softEllipse(g, 0, r * 0.62, r * 0.62, r * 0.32, 0, [[0, 'hsla(' + h + ',100%,88%,0.75)'], [1, 'hsla(' + h + ',100%,80%,0)']]);
    // broad glossy dome highlight across the top
    var dome = g.createLinearGradient(0, -r, 0, -r * 0.05);
    dome.addColorStop(0, 'rgba(255,255,255,0.8)');
    dome.addColorStop(1, 'rgba(255,255,255,0.02)');
    g.fillStyle = dome;
    g.beginPath(); g.ellipse(0, -r * 0.5, r * 0.7, r * 0.44, 0, 0, Math.PI * 2); g.fill();
    // sharp window glint
    softEllipse(g, -r * 0.32, -r * 0.6, r * 0.2, r * 0.08, -0.4, [[0, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]);
    g.restore();
    // label
    g.fillStyle = '#fff';
    g.font = '600 ' + Math.round(r * 0.28) + 'px "Albert Sans", system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0,30,60,0.5)'; g.shadowBlur = 4; g.shadowOffsetY = 1;
    g.fillText(b.interest.name, 0, r * 0.12);
    return o.c;
  }

  function buildSprites(b) {
    if (b.interest) b.orb = orbSprite(b);
    else { b.film = filmSprite(b); b.filmMono = null; b.light = lightSprite(b); }
  }

  function resize() {
    var oldDPR = DPR;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    var r = canvas.getBoundingClientRect();
    W = r.width; H = r.height;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    bubbles.forEach(function (b) {
      b.x = Math.min(Math.max(b.r, b.x), W - b.r); b.y = Math.min(Math.max(b.r, b.y), H - b.r);
      if (DPR !== oldDPR) buildSprites(b);
    });
    if (reduce) draw();
  }

  function addBubble(opts) {
    var small = Math.min(W, H) < 600, k = small ? 0.6 : 1;
    var r = opts.r || (opts.interest ? (small ? 54 : 80) : sizeTier(opts.tier) * k);
    var ang = rand(0, Math.PI * 2), sp = rand(40, 90);
    var b = {
      x: opts.x != null ? opts.x : rand(r, W - r),
      y: opts.y != null ? opts.y : rand(r + 80, H - r),
      vx: opts.vx != null ? opts.vx : Math.cos(ang) * sp,
      vy: opts.vy != null ? opts.vy : Math.sin(ang) * sp,
      r: r, hue: opts.hue != null ? opts.hue : rand(0, 360), interest: opts.interest || null, special: opts.special || null,
      spin: rand(0, Math.PI * 2), wobble: rand(0, Math.PI * 2), born: performance.now()
    };
    buildSprites(b);
    bubbles.push(b);
    return b;
  }

  /* ---------- Special bubble: an aurora ---------- */
  function drawAurora(b, x, y, r, size, t) {
    ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = 'rgba(8,30,70,0.35)'; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.globalCompositeOperation = 'lighter';
    [['61,255,176', 0], ['41,211,255', 2.1], ['155,107,255', 4.2]].forEach(function (c) {
      var bx = x + Math.cos(t * 0.7 + c[1]) * r * 0.4, by = y + Math.sin(t * 0.9 + c[1]) * r * 0.35;
      var g = ctx.createRadialGradient(bx, by, 0, bx, by, r * 0.85);
      g.addColorStop(0, 'rgba(' + c[0] + ',0.75)'); g.addColorStop(1, 'rgba(' + c[0] + ',0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    });
    ctx.restore();
    ctx.save(); ctx.translate(x, y);
    ctx.save(); ctx.rotate(b.spin); ctx.globalAlpha = 0.5; ctx.drawImage(b.film, -size / 2, -size / 2, size, size); ctx.restore();
    ctx.drawImage(b.light, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  /* Full-screen effects when a special bubble pops */
  var effects = [];
  function startEffect(type, x, y, r) {
    if (reduce) return;
    effects.push({ type: type, x: x, y: y, r: r, start: performance.now(), dur: 3600 });
  }
  function drawEffects(now) {
    var t = now / 1000;
    for (var i = effects.length - 1; i >= 0; i--) {
      var fx = effects[i], e = (now - fx.start) / fx.dur;
      if (e >= 1) { effects.splice(i, 1); continue; }
      ctx.save();
      if (fx.type === 'aurora') {
        var al = 0.42 * Math.sin(Math.PI * e);
        [['61,255,176', 0.1, 0], ['41,211,255', 0.17, 1.6], ['155,107,255', 0.24, 3.1]].forEach(function (c) {
          ctx.strokeStyle = 'rgba(' + c[0] + ',' + al + ')'; ctx.lineWidth = Math.max(16, H * 0.032);
          ctx.shadowColor = 'rgba(' + c[0] + ',' + Math.min(1, al * 1.6) + ')'; ctx.shadowBlur = 60;
          ctx.beginPath();
          for (var px = -40; px <= W + 40; px += 16) {
            var py = H * c[1] + Math.sin(px / 140 + t * 1.6 + c[2]) * H * 0.035;
            if (px === -40) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.stroke();
        });
      }
      ctx.restore();
    }
  }

  /* ---------- Drawing ---------- */
  function drawBubble(b, now) {
    var grow = Math.min(1, (now - b.born) / 300);
    var s = 0.4 + 0.6 * grow;
    var r = b.r * s, size = (b.r * 2 + 8) * s;
    if (b.interest) {
      ctx.save();
      ctx.shadowColor = 'hsla(' + b.hue + ',80%,25%,0.4)';
      ctx.shadowBlur = 26; ctx.shadowOffsetY = 14;
      ctx.drawImage(b.orb, b.x - size / 2, b.y - size / 2, size, size);
      ctx.restore();
      return;
    }
    if (b.special === 'aurora') { drawAurora(b, b.x, b.y, r, size, now / 1000); return; }
    // a soap film wobbles very slightly as it moves
    var wob = 1 + Math.sin(now / 700 + b.wobble) * 0.012;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(wob, 2 - wob);
    var film = b.film;
    if (saver) film = b.filmMono || (b.filmMono = filmSprite(b, true));
    ctx.save(); ctx.rotate(b.spin); ctx.globalAlpha = saver ? 0.8 : 0.62;
    ctx.drawImage(film, -size / 2, -size / 2, size, size);
    ctx.restore();
    ctx.drawImage(b.light, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  var sparks = [];
  function burst(x, y, r, hue) {
    var n = 10 + Math.round(r / 6);
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2 + rand(-0.2, 0.2), s = rand(120, 260);
      sparks.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, hue: hue });
    }
    sparks.push({ ring: true, x: x, y: y, r: r, life: 1 });
  }
  function draw(now) {
    now = now || performance.now();
    ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < bubbles.length; i++) if (!bubbles[i].interest) drawBubble(bubbles[i], now);
    for (var j = 0; j < bubbles.length; j++) if (bubbles[j].interest) drawBubble(bubbles[j], now);
    drawEffects(now);
    for (var k = 0; k < sparks.length; k++) {
      var s = sparks[k];
      ctx.globalAlpha = Math.max(0, s.life);
      if (s.ring) {
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r * (1.6 - 0.6 * s.life), 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.fillStyle = 'hsl(' + s.hue + ',100%,92%)';
        ctx.beginPath(); ctx.arc(s.x, s.y, 2.6, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- Physics ---------- */
  var drag = null;
  function step(dt) {
    for (var i = 0; i < bubbles.length; i++) {
      var b = bubbles[i];
      if (drag && drag.b === b) continue;
      if (gravity) { b.vy += 900 * dt; b.vx *= 0.999; b.vy *= 0.999; }
      else {
        var sp = Math.hypot(b.vx, b.vy), target = 70;
        if (sp > 0.01) { var f = 1 + (target / sp - 1) * Math.min(1, dt * 0.6); b.vx *= f; b.vy *= f; }
        else { b.vx = rand(-1, 1) * target; b.vy = rand(-1, 1) * target; }
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.spin += dt * 0.35;
      var bounce = gravity ? 0.78 : 1;
      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * bounce; }
      if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * bounce; }
      if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy) * bounce; }
      if (b.y > H - b.r) { b.y = H - b.r; b.vy = -Math.abs(b.vy) * bounce; if (gravity && Math.abs(b.vy) < 30) b.vy = 0; }
    }
    // in screensaver mode bubbles pass through each other
    if (!saver) for (var a = 0; a < bubbles.length; a++) for (var c = a + 1; c < bubbles.length; c++) {
      var p = bubbles[a], q = bubbles[c];
      var dx = q.x - p.x, dy = q.y - p.y, dist = Math.hypot(dx, dy), min = p.r + q.r;
      if (dist === 0 || dist >= min) continue;
      var nx = dx / dist, ny = dy / dist;
      var mp = (drag && drag.b === p) ? 1e6 : p.r * p.r, mq = (drag && drag.b === q) ? 1e6 : q.r * q.r;
      var overlap = min - dist, tot = mp + mq;
      p.x -= nx * overlap * (mq / tot); p.y -= ny * overlap * (mq / tot);
      q.x += nx * overlap * (mp / tot); q.y += ny * overlap * (mp / tot);
      var rel = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
      if (rel > 0) continue;
      var imp = (2 * rel) / tot * (gravity ? 0.9 : 1);
      p.vx += imp * mq * nx; p.vy += imp * mq * ny;
      q.vx -= imp * mp * nx; q.vy -= imp * mp * ny;
    }
    for (var s = sparks.length - 1; s >= 0; s--) {
      var k = sparks[s];
      k.life -= dt * 2.2;
      if (!k.ring) { k.x += k.vx * dt; k.y += k.vy * dt; k.vx *= 0.92; k.vy *= 0.92; }
      if (k.life <= 0) sparks.splice(s, 1);
    }
  }
  var last = performance.now();
  function loop(now) {
    var dt = Math.min(0.033, (now - last) / 1000); last = now;
    step(dt); draw(now);
    requestAnimationFrame(loop);
  }

  /* ---------- Interaction ---------- */
  function pick(x, y) {
    for (var i = bubbles.length - 1; i >= 0; i--) { var b = bubbles[i]; if (b.interest && Math.hypot(b.x - x, b.y - y) <= b.r) return b; }
    for (var j = bubbles.length - 1; j >= 0; j--) { var c = bubbles[j]; if (!c.interest && Math.hypot(c.x - x, c.y - y) <= c.r) return c; }
    return null;
  }
  function local(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  var countEl = document.getElementById('count');

  function popBubble(b) {
    burst(b.x, b.y, b.r, b.hue);
    bubbles.splice(bubbles.indexOf(b), 1);
    popped++;
    countEl.textContent = popped + ' popped';
    if (b.special) startEffect(b.special, b.x, b.y, b.r);
    // big bubbles split in two, as long as the halves aren't smaller than the smallest size
    var minR = 58 * (Math.min(W, H) < 600 ? 0.6 : 1);
    if (!b.special && b.r * 0.6 >= minR) {
      for (var s = 0; s < 2; s++) {
        var a = s * Math.PI - Math.PI / 2 + rand(-0.5, 0.5);
        addBubble({ x: b.x + Math.cos(a) * b.r * 0.35, y: b.y + Math.sin(a) * b.r * 0.35, r: b.r * 0.6, hue: (b.hue + 50 * s) % 360, vx: Math.cos(a) * 150 + b.vx, vy: Math.sin(a) * 150 + b.vy });
      }
    }
    if (reduce) draw();
  }
  canvas.addEventListener('pointerdown', function (e) {
    var p = local(e), b = pick(p.x, p.y);
    if (!b) return;
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('dragging');
    drag = { b: b, ox: p.x - b.x, oy: p.y - b.y, sx: p.x, sy: p.y, hist: [{ x: p.x, y: p.y, t: performance.now() }], moved: false };
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!drag) return;
    var p = local(e);
    if (Math.hypot(p.x - drag.sx, p.y - drag.sy) > 6) drag.moved = true;
    drag.b.x = Math.min(Math.max(drag.b.r, p.x - drag.ox), W - drag.b.r);
    drag.b.y = Math.min(Math.max(drag.b.r, p.y - drag.oy), H - drag.b.r);
    drag.hist.push({ x: p.x, y: p.y, t: performance.now() });
    if (drag.hist.length > 6) drag.hist.shift();
    if (reduce) draw();
  });
  function endDrag() {
    if (!drag) return;
    canvas.classList.remove('dragging');
    var b = drag.b;
    if (!drag.moved) { if (b.interest) openCard(b.interest); else popBubble(b); }
    else {
      var h = drag.hist, a = h[0], z = h[h.length - 1], dt = Math.max(0.016, (z.t - a.t) / 1000);
      b.vx = Math.max(-1400, Math.min(1400, (z.x - a.x) / dt));
      b.vy = Math.max(-1400, Math.min(1400, (z.y - a.y) / dt));
    }
    drag = null;
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('keydown', function (e) { if (e.key === ' ') { e.preventDefault(); shake(); } });

  document.getElementById('add').addEventListener('click', function () {
    // rare surprise: about 1 in 8 blown bubbles is an aurora
    var special = Math.random() < 0.125 ? 'aurora' : null;
    addBubble({ x: W / 2 + rand(-60, 60), y: H - 160, vy: -rand(160, 260), vx: rand(-80, 80), special: special, hue: special === 'aurora' ? 160 : undefined });
    if (reduce) draw();
  });
  var gBtn = document.getElementById('gravity');
  gBtn.addEventListener('click', function () { gravity = !gravity; gBtn.setAttribute('aria-pressed', String(gravity)); });
  function shake() { bubbles.forEach(function (b) { b.vx += rand(-500, 500); b.vy += rand(-600, 200); }); }
  document.getElementById('shake').addEventListener('click', shake);

  /* ---------- Just bubbles: take the interest orbs out, or put them back ---------- */
  var jBtn = document.getElementById('just');
  var introText = document.getElementById('intro-text');
  var justBubbles = false;
  function placeInterests() {
    INTERESTS.forEach(function (it, i) {
      addBubble({ interest: it, hue: it.hue, x: (W / (INTERESTS.length + 1)) * (i + 1), y: H * (i % 2 ? 0.6 : 0.74) });
    });
  }
  var stageEl = document.querySelector('.stage');
  // Interest orbs and the header show only when neither "Just bubbles" nor the screensaver is on
  function syncMode() {
    var hide = justBubbles || saver;
    stageEl.classList.toggle('just', hide);
    stageEl.classList.toggle('saver', saver);
    var has = bubbles.some(function (b) { return b.interest; });
    if (hide && has) {
      bubbles.filter(function (b) { return b.interest; }).forEach(function (b) { if (!saver) burst(b.x, b.y, b.r, b.hue); });
      bubbles = bubbles.filter(function (b) { return !b.interest; });
    } else if (!hide && !has) placeInterests();
    introText.textContent = hide ? 'Grab and fling the bubbles, or tap to pop them.' : 'Grab and fling the bubbles, or tap to pop them. The big glossy ones are things I love.';
    if (reduce) draw();
  }
  jBtn.addEventListener('click', function () {
    justBubbles = !justBubbles;
    jBtn.setAttribute('aria-pressed', String(justBubbles));
    syncMode();
  });

  /* ---------- Screensaver ---------- */
  var sBtn = document.getElementById('saver');
  var idleTimer = null;
  function wake() {
    stageEl.classList.remove('idle');
    clearTimeout(idleTimer);
    if (saver) idleTimer = setTimeout(function () { stageEl.classList.add('idle'); }, 2500);
  }
  function setSaver(on) {
    saver = on;
    sBtn.setAttribute('aria-pressed', String(on));
    syncMode();
    if (on) {
      if (stageEl.requestFullscreen && !document.fullscreenElement) stageEl.requestFullscreen().catch(function () {});
    } else if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    wake();
  }
  sBtn.addEventListener('click', function () { setSaver(!saver); });
  stageEl.addEventListener('pointermove', wake);
  stageEl.addEventListener('pointerdown', wake);
  document.addEventListener('keydown', function (e) { if (saver) wake(); if (e.key === 'Escape' && saver && !document.fullscreenElement) setSaver(false); });
  document.addEventListener('fullscreenchange', function () { setTimeout(resize, 50); });

  /* ---------- Cards ---------- */
  var dialog = document.getElementById('dialog');
  function orbStyle(hue) { return 'radial-gradient(circle at 50% 75%, hsl(' + hue + ',100%,80%) 0, hsl(' + hue + ',85%,55%) 48%, hsl(' + hue + ',90%,30%) 100%)'; }
  function fillText(el, paras) { el.innerHTML = ''; paras.forEach(function (t) { var p = document.createElement('p'); p.textContent = t; el.appendChild(p); }); }
  function openCard(it) {
    document.getElementById('card-title').textContent = it.name;
    fillText(document.getElementById('card-text'), it.text);
    document.getElementById('card-orb').style.background = orbStyle(it.hue);
    if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', '');
  }
  document.getElementById('close').addEventListener('click', function () { dialog.close ? dialog.close() : dialog.removeAttribute('open'); });
  dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });

  var items = document.getElementById('items');
  INTERESTS.forEach(function (it) {
    var el = document.createElement('button');
    el.type = 'button';
    el.className = 'glass item';
    el.innerHTML = '<span class="dot" aria-hidden="true"></span><span><span class="h3"></span><span class="p"></span></span>';
    el.querySelector('.dot').style.background = orbStyle(it.hue);
    el.querySelector('.h3').textContent = it.name;
    el.querySelector('.p').textContent = it.text.join(' ');
    el.addEventListener('click', function () { openCard(it); });
    items.appendChild(el);
  });

  /* ---------- Start ---------- */
  resize();
  window.addEventListener('resize', resize);
  placeInterests();
  var n = W < 600 ? 7 : 13;
  for (var i = 0; i < n; i++) addBubble({});
  for (var li = 0; li < (W < 600 ? 2 : 4); li++) addBubble({ tier: 'large' });
  // labels use the web font: rebuild orb sprites once it has loaded
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { bubbles.forEach(function (b) { if (b.interest) buildSprites(b); }); if (reduce) draw(); });
  if (reduce) draw(); else requestAnimationFrame(function (t) { last = t; loop(t); });
})();
