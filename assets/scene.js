/* Scroll-driven background scenes.
   Each section declares data-scene="space | pond | aurora | constellation".
   As you scroll, the canvas behind the page changes scene and moves with your scroll. */
(function () {
  const canvas = document.getElementById('scene');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let W = 0, H = 0, dpr = 1;
  let scrollP = 0, time = 0, dt = 0, last = performance.now();
  let scene = 'space', prevScene = null, fade = 1;
  let mouse = { x: -9999, y: -9999 };
  let stars = [], nodes = [], ripples = [], lastRipple = 0;

  const rand = (a, b) => a + Math.random() * (b - a);

  // Ducks swim across the pond as you scroll. dir -1 means they swim left.
  const ducks = [
    { base: 0.10, y: 0.62, s: 1.0,  speed: 0.10, dir: 1,  phase: 0.0 },
    { base: 0.55, y: 0.74, s: 0.75, speed: 0.16, dir: -1, phase: 1.7 },
    { base: 0.30, y: 0.86, s: 0.6,  speed: 0.07, dir: 1,  phase: 3.1 },
  ];

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.floor(W * dpr); canvas.height = Math.floor(H * dpr);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    stars = Array.from({ length: 150 }, () => ({
      x: Math.random(), y: Math.random(), s: rand(0.5, 1.8), tw: rand(0, 6.3), d: rand(0.3, 1)
    }));
    nodes = Array.from({ length: 60 }, () => ({
      x: Math.random(), y: Math.random(), vx: rand(-0.006, 0.006), vy: rand(-0.006, 0.006), d: rand(0.2, 1)
    }));
  }

  function readScroll() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    scrollP = max > 0 ? window.scrollY / max : 0;
    const mid = window.innerHeight * 0.5;
    let found = scene;
    for (const s of document.querySelectorAll('[data-scene]')) {
      const r = s.getBoundingClientRect();
      if (r.top <= mid && r.bottom > mid) { found = s.dataset.scene; break; }
    }
    if (found !== scene) { prevScene = scene; scene = found; fade = 0; }
    if (reduce) { prevScene = null; fade = 1; }
  }

  function bg(c, top, bottom, a) {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, top); g.addColorStop(1, bottom);
    c.globalAlpha = a; c.fillStyle = g; c.fillRect(0, 0, W, H);
  }

  function twinkle(c, a, parallax) {
    for (const s of stars) {
      const x = ((((s.x + scrollP * parallax * s.d) % 1) + 1) % 1) * W;
      const tw = 0.5 + 0.5 * Math.sin(time * 2 + s.tw);
      c.globalAlpha = a * (0.25 + 0.6 * tw);
      c.fillStyle = '#ffffff';
      c.fillRect(x, s.y * H, s.s, s.s);
    }
  }

  // ---------- Scene 1: solar system, Earth spins, planets orbit with scroll ----------
  function drawEarth(c, x, y, r, a) {
    const eg = c.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.2, x, y, r);
    eg.addColorStop(0, '#8fdcff'); eg.addColorStop(1, '#1b4a8c');
    c.globalAlpha = a; c.fillStyle = eg;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    // Land masses slide across the disc as the Earth spins
    const spin = time * 0.9 + scrollP * 14;
    c.fillStyle = 'rgba(94,231,196,0.85)';
    for (let k = 0; k < 3; k++) {
      const off = Math.cos(spin + k * 2.1);
      c.beginPath();
      c.ellipse(x + off * r * 0.6, y + (k - 1) * r * 0.4, r * 0.35, r * 0.18, 0, 0, Math.PI * 2);
      c.fill();
    }
    // Moon
    const ma = time * 1.6;
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.beginPath();
    c.arc(x + Math.cos(ma) * r * 2.4, y + Math.sin(ma) * r * 2.4, Math.max(1, r * 0.22), 0, Math.PI * 2);
    c.fill();
  }

  function drawSpace(c, a) {
    bg(c, '#05060d', '#0b0c1f', a);
    twinkle(c, a, 0.15);
    const m = Math.min(W, H);
    const cx = W * 0.5, cy = H * 0.5;
    const planets = [
      { r: m * 0.17, size: 4,  color: '#c9a77c', speed: 1.6,  phase: 0.3 },
      { r: m * 0.24, size: 6,  earth: true,      speed: 1.0,  phase: 1.2 },
      { r: m * 0.32, size: 5,  color: '#ff8a65', speed: 0.7,  phase: 2.4 },
      { r: m * 0.42, size: 11, color: '#e7c98a', speed: 0.45, phase: 4.0, ring: true },
    ];
    c.globalAlpha = a;
    c.lineWidth = 1;
    c.strokeStyle = 'rgba(255,255,255,0.07)';
    for (const p of planets) {
      c.beginPath(); c.ellipse(cx, cy, p.r, p.r * 0.55, 0, 0, Math.PI * 2); c.stroke();
    }
    // Sun
    const sunR = m * 0.035;
    const sg = c.createRadialGradient(cx, cy, 0, cx, cy, sunR * 5);
    sg.addColorStop(0, 'rgba(255,200,90,0.9)');
    sg.addColorStop(0.25, 'rgba(255,160,60,0.3)');
    sg.addColorStop(1, 'rgba(255,120,40,0)');
    c.globalAlpha = a;
    c.fillStyle = sg; c.beginPath(); c.arc(cx, cy, sunR * 5, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffd27a'; c.beginPath(); c.arc(cx, cy, sunR, 0, Math.PI * 2); c.fill();

    for (const p of planets) {
      const ang = p.phase + scrollP * Math.PI * 2 * p.speed + time * 0.08;
      const x = cx + Math.cos(ang) * p.r;
      const y = cy + Math.sin(ang) * p.r * 0.55;
      if (p.earth) { drawEarth(c, x, y, p.size, a); continue; }
      c.globalAlpha = a;
      c.fillStyle = p.color;
      c.beginPath(); c.arc(x, y, p.size, 0, Math.PI * 2); c.fill();
      if (p.ring) {
        c.strokeStyle = 'rgba(231,201,138,0.6)';
        c.beginPath(); c.ellipse(x, y, p.size * 2.2, p.size * 0.6, -0.3, 0, Math.PI * 2); c.stroke();
      }
    }
  }

  // ---------- Scene 2: pond with ducks, lily pads and ripples ----------
  function drawDuck(c, x, y, s, dir, a) {
    c.save();
    c.globalAlpha = a;
    c.translate(x, y);
    c.scale(dir * s, s);
    c.fillStyle = '#f7f3e8';
    c.beginPath(); c.ellipse(0, 0, 16, 8, 0, 0, Math.PI * 2); c.fill();          // body
    c.beginPath(); c.moveTo(-13, -2); c.lineTo(-23, -9); c.lineTo(-18, 3); c.closePath(); c.fill(); // tail
    c.beginPath(); c.arc(12, -9, 7, 0, Math.PI * 2); c.fill();                    // head
    c.fillStyle = '#ffb347';
    c.beginPath(); c.moveTo(17, -10); c.lineTo(26, -8); c.lineTo(17, -6); c.closePath(); c.fill(); // beak
    c.fillStyle = '#1b1b1b';
    c.beginPath(); c.arc(14, -10, 1.4, 0, Math.PI * 2); c.fill();                 // eye
    c.restore();
  }

  function drawPond(c, a) {
    bg(c, '#0f2f3d', '#041a24', a);
    // Lily pads drift slowly with scroll
    c.fillStyle = 'rgba(120,220,160,0.22)';
    for (let i = 0; i < 9; i++) {
      const base = (i * 0.137) % 1;
      const x = ((((base + scrollP * 0.12 * (i % 2 ? 1 : -1) + time * 0.005) % 1) + 1) % 1) * W;
      const y = H * (0.55 + 0.4 * (((i * 37) % 100) / 100));
      c.globalAlpha = a * 0.8;
      c.beginPath(); c.ellipse(x, y, 24, 8, 0, 0, Math.PI * 2); c.fill();
    }
    // Ripples spawn across the water and fade out
    if (time - lastRipple > 0.9) {
      ripples.push({ x: rand(0, W), y: rand(H * 0.5, H * 0.95), t: 0 });
      lastRipple = time;
    }
    for (const r of ripples) r.t += dt;
    ripples = ripples.filter((r) => r.t < 1.4);
    for (const r of ripples) {
      const rad = r.t * 80;
      c.globalAlpha = a * 0.5 * (1 - r.t / 1.4);
      c.strokeStyle = 'rgba(180,230,255,1)';
      c.lineWidth = 1;
      c.beginPath(); c.ellipse(r.x, r.y, rad, rad * 0.3, 0, 0, Math.PI * 2); c.stroke();
    }
    // Ducks swim across as you scroll
    const sz = Math.min(1.4, Math.max(0.8, W / 1200));
    for (const d of ducks) {
      const f = ((((d.base + d.dir * (scrollP * d.speed * 10 + time * 0.012)) % 1) + 1) % 1);
      const x = f * (W + 120) - 60;
      const y = H * d.y + Math.sin(time * 2.4 + d.phase) * 3;
      drawDuck(c, x, y, d.s * sz, d.dir, a);
    }
  }

  // ---------- Scene 3: northern-lights style aurora bands ----------
  function drawAurora(c, a) {
    bg(c, '#03060e', '#0a1224', a);
    twinkle(c, a, 0.05);
    for (let b = 0; b < 4; b++) {
      const yBase = H * (0.28 + b * 0.09) + scrollP * H * 0.25 * (b % 2 ? 1 : -1);
      const col = b % 2 ? '94,231,196' : '124,140,255';
      c.beginPath();
      c.moveTo(0, H);
      for (let x = 0; x <= W; x += 14) {
        const y = yBase + Math.sin(x * 0.0035 + time * 0.5 + b) * 46 + Math.sin(x * 0.011 - time * 0.8 + b * 2) * 16;
        c.lineTo(x, y);
      }
      c.lineTo(W, H); c.closePath();
      const g = c.createLinearGradient(0, yBase - 90, 0, yBase + 170);
      g.addColorStop(0, `rgba(${col},0)`);
      g.addColorStop(0.45, `rgba(${col},0.2)`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.globalAlpha = a; c.fillStyle = g; c.fill();
    }
  }

  // ---------- Scene 4: drifting constellation that reacts to the cursor ----------
  function drawConstellation(c, a) {
    bg(c, '#06070f', '#0a0b1c', a);
    const pts = nodes.map((n) => {
      n.x = (n.x + n.vx * dt + 1) % 1;
      n.y = (n.y + n.vy * dt + 1) % 1;
      let x = ((n.x + scrollP * 0.25 * n.d) % 1) * W;
      let y = n.y * H;
      const dx = x - mouse.x, dy = y - mouse.y, d = Math.hypot(dx, dy);
      if (d < 140 && d > 0) { x += (dx / d) * (140 - d) * 0.25; y += (dy / d) * (140 - d) * 0.25; }
      return { x, y, d: n.d };
    });
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const dist = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
        if (dist < 130) {
          c.globalAlpha = a * 0.25 * (1 - dist / 130);
          c.strokeStyle = '#7c8cff';
          c.lineWidth = 1;
          c.beginPath(); c.moveTo(pts[i].x, pts[i].y); c.lineTo(pts[j].x, pts[j].y); c.stroke();
        }
      }
    }
    c.globalAlpha = a;
    c.fillStyle = '#c9d2ff';
    for (const p of pts) { c.beginPath(); c.arc(p.x, p.y, 1.6 + p.d, 0, Math.PI * 2); c.fill(); }
  }

  function drawScene(name, a) {
    if (a <= 0) return;
    if (name === 'space') drawSpace(ctx, a);
    else if (name === 'pond') drawPond(ctx, a);
    else if (name === 'aurora') drawAurora(ctx, a);
    else drawConstellation(ctx, a);
  }

  function frame(now) {
    dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;
    ctx.clearRect(0, 0, W, H);
    if (prevScene) {
      fade = Math.min(1, fade + dt * 1.1);
      drawScene(prevScene, 1 - fade);
      if (fade >= 1) prevScene = null;
    }
    drawScene(scene, prevScene ? fade : 1);
    ctx.globalAlpha = 1;
    if (!reduce) requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  window.addEventListener('scroll', () => {
    readScroll();
    if (reduce) requestAnimationFrame(frame);
  }, { passive: true });
  window.addEventListener('mousemove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });

  resize();
  readScroll();
  requestAnimationFrame(frame);
})();
