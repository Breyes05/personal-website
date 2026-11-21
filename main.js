// Portfolio interactions: time-of-day sky, poppable bubbles, glass gloss, card tilt, and the pokerbot card picture.
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var h = new Date().getHours();
  document.documentElement.setAttribute('data-time', h >= 5 && h < 9 ? 'morning' : h >= 9 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'evening' : 'night');

  /* Bubbles everywhere, and you can pop them */
  var box = document.getElementById('bubbles');
  var counter = document.getElementById('counter');
  var popped = 0;
  /* Bubble art: the same thin-film color and lighting as the Bubble Room */
  var DPR = Math.min(window.devicePixelRatio || 1, 2);
  function art(r) {
    var c = document.createElement('canvas');
    c.width = c.height = Math.ceil(r * 2 * DPR);
    var g = c.getContext('2d');
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.translate(r, r);
    return { c: c, g: g };
  }
  function softEllipse(g, x, y, rx, ry, rot, stops) {
    g.save();
    g.translate(x, y); g.rotate(rot); g.scale(1, ry / rx);
    var grd = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    stops.forEach(function (s) { grd.addColorStop(s[0], s[1]); });
    g.fillStyle = grd;
    g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  // Film tinted with the sky's own colors (pale aqua, sky blue, a hint of mint), fading to clear in the middle
  var SKY_TONES = ['hsl(195, 85%, 86%)', 'hsl(210, 90%, 82%)', 'hsl(0, 0%, 100%)', 'hsl(170, 70%, 84%)', 'hsl(200, 95%, 78%)', 'hsl(225, 80%, 88%)'];
  function filmArt(r) {
    var o = art(r), g = o.g;
    g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.clip();
    if (g.createConicGradient) {
      var cg = g.createConicGradient(Math.random() * Math.PI * 2, 0, 0);
      var start = Math.floor(Math.random() * SKY_TONES.length);
      for (var i = 0; i <= SKY_TONES.length; i++) cg.addColorStop(i / SKY_TONES.length, SKY_TONES[(start + i) % SKY_TONES.length]);
      g.fillStyle = cg;
    } else g.fillStyle = SKY_TONES[0];
    g.fillRect(-r, -r, r * 2, r * 2);
    g.globalCompositeOperation = 'destination-out';
    var hole = g.createRadialGradient(0, 0, 0, 0, 0, r);
    hole.addColorStop(0, 'rgba(0,0,0,1)');
    hole.addColorStop(0.8, 'rgba(0,0,0,0.98)');
    hole.addColorStop(0.92, 'rgba(0,0,0,0.65)');
    hole.addColorStop(0.985, 'rgba(0,0,0,0.1)');
    hole.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = hole; g.fillRect(-r, -r, r * 2, r * 2);
    o.c.className = 'film';
    return o.c;
  }
  function lightArt(r) {
    var o = art(r), g = o.g;
    g.save();
    g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.clip();
    var sky = g.createLinearGradient(0, -r, 0, r * 0.2);
    sky.addColorStop(0, 'rgba(255,255,255,0.05)');
    sky.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sky; g.fillRect(-r, -r, r * 2, r * 2);
    softEllipse(g, -r * 0.5, -r * 0.52, r * 0.26, r * 0.12, -0.78, [[0, 'rgba(255,255,255,0.88)'], [0.45, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]);
    softEllipse(g, -r * 0.54, -r * 0.56, r * 0.07, r * 0.045, -0.78, [[0, 'rgba(255,255,255,0.95)'], [1, 'rgba(255,255,255,0)']]);
    g.restore();
    var rim = g.createLinearGradient(-r, -r, r, r);
    rim.addColorStop(0, 'rgba(255,255,255,0.75)');
    rim.addColorStop(0.5, 'rgba(255,255,255,0.18)');
    rim.addColorStop(1, 'rgba(255,255,255,0.45)');
    g.strokeStyle = rim;
    g.lineWidth = Math.max(1, r * 0.025);
    g.beginPath(); g.arc(0, 0, r - g.lineWidth / 2, 0, Math.PI * 2); g.stroke();
    return o.c;
  }

  function makeBubble(fresh) {
    var b = document.createElement('span');
    b.className = 'bubble';
    var small = window.innerWidth < 600;
    var size = (Math.random() < 0.35 ? 144 + Math.random() * 36 : 116 + Math.random() * 28) * (small ? 0.6 : 1);
    b.style.width = b.style.height = size + 'px';
    b.appendChild(filmArt(size / 2));
    b.appendChild(lightArt(size / 2));
    b.style.left = Math.random() * 100 + '%';
    if (reduce) b.style.bottom = 8 + Math.random() * 80 + '%';
    else {
      var dur = 16 + Math.random() * 22;
      b.style.animationDuration = dur + 's';
      // start partway up for the first batch, but always below the top edge
      b.style.animationDelay = (fresh ? 0 : -Math.random() * dur * 0.6) + 's';
    }
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); pop(b); });
    box.appendChild(b);
  }
  function pop(b, reachedTop) {
    if (b.classList.contains('popped')) return;
    var r = b.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    var m = getComputedStyle(b).transform;
    b.style.animation = 'none';
    b.style.transform = m === 'none' ? '' : m;
    b.classList.add('popped');
    if (!reduce) for (var i = 0; i < 8; i++) {
      var sp = document.createElement('span');
      sp.className = 'spark';
      sp.style.left = cx + 'px'; sp.style.top = cy + 'px';
      document.body.appendChild(sp);
      (function (sp, a) {
        requestAnimationFrame(function () { requestAnimationFrame(function () {
          var d = r.width * 0.6 + 12;
          sp.style.transform = 'translate(' + Math.cos(a) * d + 'px,' + Math.sin(a) * d + 'px) scale(0.3)';
          sp.style.opacity = '0';
        }); });
        setTimeout(function () { sp.remove(); }, 500);
      })(sp, (i / 8) * Math.PI * 2);
    }
    if (!reachedTop) { // only pops the visitor makes count
      popped++;
      counter.textContent = popped === 1 ? '1 bubble popped' : popped + ' bubbles popped';
      counter.classList.add('show');
    }
    setTimeout(function () { b.remove(); makeBubble(true); }, 220);
  }
  for (var i = 0; i < (window.innerWidth < 600 ? 6 : 11); i++) makeBubble(false);

  // Bubbles pop when they float up to the top of the screen
  if (!reduce) (function watchTop() {
    box.querySelectorAll('.bubble:not(.popped)').forEach(function (b) {
      if (b.getBoundingClientRect().top <= 0) pop(b, true);
    });
    requestAnimationFrame(watchTop);
  })();

  /* Copy email, with a small Aero-style notification */
  var toast = document.getElementById('toast'), toastTimer = null;
  function notify(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('show'); }, 2200);
  }
  var copyBtn = document.getElementById('copy-email');
  var emailText = document.getElementById('email-text');
  function selectEmail() {
    var range = document.createRange();
    range.selectNodeContents(emailText);
    var sel = window.getSelection();
    sel.removeAllRanges(); sel.addRange(range);
  }
  copyBtn.addEventListener('click', function () {
    var email = emailText.textContent.trim();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(email).then(function () { notify('Email copied'); }, function () { selectEmail(); notify('Press Ctrl+C or ⌘C to copy'); });
    } else { selectEmail(); notify('Press Ctrl+C or ⌘C to copy'); }
  });

  /* Gloss follows the cursor; project cards tilt toward it */
  if (window.matchMedia('(hover: hover)').matches) {
    document.addEventListener('pointermove', function (e) {
      var t = e.target.closest && e.target.closest('.glass');
      if (!t) return;
      var r = t.getBoundingClientRect();
      t.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      t.style.setProperty('--my', (e.clientY - r.top) + 'px');
    }, { passive: true });
    if (!reduce) document.querySelectorAll('.project').forEach(function (card) {
      card.addEventListener('pointermove', function (e) {
        var r = card.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform = 'rotateY(' + (x * 8) + 'deg) rotateX(' + (-y * 8) + 'deg) translateY(-4px)';
      });
      card.addEventListener('pointerleave', function () { card.style.transform = ''; });
    });
  }

  /* pokerbot card picture: the solver's real 15 BB shove frequencies */
  var PUSH = [100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,0,0,0,100,100,100,100,100,100,100,100,100,0,0,0,0,100,100,100,100,100,100,100,100,100,0,0,0,0,100,100,100,100,100,100,100,100,100,0,0,0,0,100,100,0,0,100,100,100,100,100,100,0,0,0,100,100,0,0,0,0,32,100,100,100,0,0,0,100,100,0,0,0,0,0,0,100,100,100,0,0,100,0,0,0,0,0,0,0,0,100,100,0,0,100,0,0,0,0,0,0,0,0,0,100,0,0,100,0,0,0,0,0,0,0,0,0,0,100,0,100,0,0,0,0,0,0,0,0,0,0,0,100];
  var g = document.getElementById('mini-grid');
  PUSH.forEach(function (v) {
    var s = document.createElement('span');
    var t = v / 100, w = [236, 246, 240], c = [76, 182, 40];
    s.style.background = 'rgb(' + w.map(function (x, k) { return Math.round(x + (c[k] - x) * t); }).join(',') + ')';
    g.appendChild(s);
  });
})();
