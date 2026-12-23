/* Page behaviour: reveal on scroll, nav state, image accordion,
   particle portrait (hover, hold and swipe), copy-email button. */
(function () {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = window.matchMedia('(hover: hover)').matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- Reveal on scroll ----------
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    });
  }, { threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

  // ---------- Nav: highlight the section in view ----------
  const links = new Map();
  document.querySelectorAll('.nav a.link').forEach((a) => links.set(a.getAttribute('href').slice(1), a));
  const navObs = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      const a = links.get(e.target.id);
      if (a && e.isIntersecting) {
        links.forEach((l) => l.classList.remove('on'));
        a.classList.add('on');
      }
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  links.forEach((_, id) => { const el = document.getElementById(id); if (el) navObs.observe(el); });

  // ---------- Copy email ----------
  const copyBtn = document.querySelector('[data-copy]');
  if (copyBtn) {
    const label = copyBtn.textContent;
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(copyBtn.dataset.copy);
        copyBtn.textContent = 'Email copied';
      } catch (err) {
        copyBtn.textContent = 'Copy failed';
      }
      setTimeout(() => { copyBtn.textContent = label; }, 2200);
    });
  }

  // ---------- Image accordion ----------
  document.querySelectorAll('[data-accordion]').forEach((acc) => {
    const panels = Array.from(acc.querySelectorAll('.acc-panel'));
    const open = (target) => panels.forEach((p) => {
      const on = p === target;
      p.classList.toggle('active', on);
      p.setAttribute('aria-expanded', String(on));
    });
    panels.forEach((p) => {
      p.tabIndex = 0;
      p.setAttribute('role', 'button');
      if (fine) p.addEventListener('mouseenter', () => open(p));
      p.addEventListener('click', () => open(p));
      p.addEventListener('focus', () => open(p));
      p.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(p); }
      });
    });
    open(panels[0]);
  });

  // ---------- Particle portrait ----------
  document.querySelectorAll('[data-particle-portrait]').forEach((wrap) => {
    const canvas = wrap.querySelector('canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const src = wrap.dataset.src;

    let W = 0, H = 0, dpr = 1, parts = [], waves = [], rafId = 0, running = false;
    let photo = null;
    const ptr = { x: -9999, y: -9999, vx: 0, vy: 0, inside: false, down: false };

    // Draw the source (photo if present, otherwise initials) and sample it into particles.
    function sample() {
      const off = document.createElement('canvas');
      off.width = W; off.height = H;
      const g = off.getContext('2d');
      const drawInitials = () => {
        const r = Math.min(W, H) * 0.34;
        const grd = g.createRadialGradient(W / 2, H / 2, r * 0.1, W / 2, H / 2, r);
        grd.addColorStop(0, '#c6f7de');
        grd.addColorStop(0.6, '#6fdcb0');
        grd.addColorStop(1, '#1f8a64');
        g.fillStyle = grd;
        g.beginPath(); g.arc(W / 2, H / 2, r, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#04140e';
        g.font = `700 ${Math.round(r * 0.9)}px Inter, system-ui, sans-serif`;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('SB', W / 2, H / 2 + r * 0.04);
      };
      if (photo && photo.naturalWidth) {
        const s = Math.min((W * 0.8) / photo.naturalWidth, (H * 0.86) / photo.naturalHeight);
        const dw = photo.naturalWidth * s, dh = photo.naturalHeight * s;
        g.drawImage(photo, (W - dw) / 2, (H - dh) / 2, dw, dh);
      } else {
        drawInitials();
      }
      let data;
      try {
        data = g.getImageData(0, 0, W, H).data;
      } catch (err) {
        // Tainted canvas (for example, opened from file://): fall back to initials.
        g.clearRect(0, 0, W, H);
        drawInitials();
        data = g.getImageData(0, 0, W, H).data;
      }
      const step = Math.max(3, Math.round(Math.sqrt((W * H) / 3800)));
      parts = [];
      for (let y = 0; y < H; y += step) {
        for (let x = 0; x < W; x += step) {
          const i = (y * W + x) * 4;
          if (data[i + 3] < 140) continue;
          parts.push({
            hx: x, hy: y, x, y, vx: 0, vy: 0,
            c: `rgb(${data[i]},${data[i + 1]},${data[i + 2]})`,
            s: step * 0.66,
          });
        }
      }
    }

    function resize() {
      const r = wrap.getBoundingClientRect();
      W = r.width; H = r.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sample();
      draw();
    }

    function step() {
      const R = ptr.down ? 190 : 125;
      const F = ptr.down ? 1.7 : 1.0;
      waves.forEach((w) => { w.r += 7; w.life -= 0.022; });
      waves = waves.filter((w) => w.life > 0);
      for (const q of parts) {
        if (ptr.inside) {
          const dx = q.x - ptr.x, dy = q.y - ptr.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < R * R) {
            const d = Math.sqrt(d2) + 0.001;
            const f = 1 - d / R;
            const push = f * f * F * 2.2;
            q.vx += (dx / d) * push + ptr.vx * f * 0.1;
            q.vy += (dy / d) * push + ptr.vy * f * 0.1;
          }
        }
        for (const w of waves) {
          const dx = q.x - w.x, dy = q.y - w.y;
          const d = Math.sqrt(dx * dx + dy * dy) + 0.001;
          const band = Math.abs(d - w.r);
          if (band < 28) {
            const k = (1 - band / 28) * w.life * 1.8;
            q.vx += (dx / d) * k;
            q.vy += (dy / d) * k;
          }
        }
        q.vx += (q.hx - q.x) * 0.045;
        q.vy += (q.hy - q.y) * 0.045;
        q.vx *= 0.84; q.vy *= 0.84;
        q.x += q.vx; q.y += q.vy;
      }
      ptr.vx *= 0.8; ptr.vy *= 0.8;
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      for (const q of parts) {
        ctx.fillStyle = q.c;
        ctx.fillRect(q.x, q.y, q.s, q.s);
      }
    }

    function loop() {
      step();
      draw();
      rafId = requestAnimationFrame(loop);
    }
    function start() {
      if (running || reduce) return;
      running = true;
      rafId = requestAnimationFrame(loop);
    }
    function stop() {
      running = false;
      cancelAnimationFrame(rafId);
    }

    function local(e) {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    canvas.addEventListener('pointermove', (e) => {
      const p = local(e);
      if (ptr.inside) {
        ptr.vx = clamp(p.x - ptr.x, -40, 40);
        ptr.vy = clamp(p.y - ptr.y, -40, 40);
      }
      ptr.x = p.x; ptr.y = p.y; ptr.inside = true;
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
      const p = local(e);
      ptr.x = p.x; ptr.y = p.y; ptr.inside = true; ptr.down = true;
      waves.push({ x: p.x, y: p.y, r: 0, life: 1 });
    });
    const release = (e) => {
      if (!ptr.down) return;
      ptr.down = false;
      const p = local(e);
      waves.push({ x: p.x, y: p.y, r: 0, life: 0.85 });
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', () => { ptr.down = false; ptr.inside = false; });
    canvas.addEventListener('pointerleave', () => { if (!ptr.down) { ptr.inside = false; ptr.x = -9999; ptr.y = -9999; } });

    const visible = new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop()), { threshold: 0 });
    visible.observe(wrap);

    let resizeTimer = 0;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 150);
    });

    const img = new Image();
    img.onload = () => { photo = img; resize(); };
    img.onerror = () => { photo = null; resize(); };
    img.src = src;
    resize();
  });
})();
