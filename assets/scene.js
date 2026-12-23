/* Scroll journey. One fixed canvas behind the page, drawn entirely in code.
   Chapters follow the sections: solar system (top), city (about), pond (projects),
   aurora (skills), lake meadow (contact). A boy with headphones walks through them
   with a real gait, then sits on the meadow with a laptop while a white dog keeps him company.
   Trees and clouds are pre-rendered once, so each frame is only a few drawImage calls. */
(function () {
  const canvas = document.getElementById('scene');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TAU = Math.PI * 2;
  const PAR = 1.35; // how fast the world moves past with scroll

  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);

  let W = 0, H = 0, quality = 1, dpr = 1;
  let docMax = 1, targetY = 0, y = 0, p = 0, lastY = 0;
  let anchors = [0, 1, 2, 3, 4, 5];
  let time = 0, phase = 0, last = performance.now();
  let stars = [], clouds = [], petals = [], ripples = [], flowers = [], swans = [], ducks = [];
  let rippleTimer = 0, sakura = null, pine = null, cloudSprites = [];
  let acc = 0, cnt = 0;

  const groundY = () => H * 0.8;
  const unitL = () => clamp(H * 0.08, 30, 76);

  // ---------- offscreen sprites (built once) ----------
  function mk(w, h) {
    const c = document.createElement('canvas');
    c.width = w * 2; c.height = h * 2;
    const g = c.getContext('2d');
    g.scale(2, 2);
    return { c, g, w, h, ox: 0, oy: 0 };
  }

  function makeSakura() {
    const s = mk(340, 340), g = s.g;
    s.ox = 170; s.oy = 335;
    const pink = ['#ffd6e5', '#ffc1d9', '#fff0f6', '#f5a9c8', '#ffe3ee'];
    const blossoms = (cx, cy, n, spread) => {
      for (let i = 0; i < n; i++) {
        g.globalAlpha = rand(0.72, 0.96);
        g.fillStyle = pink[(Math.random() * pink.length) | 0];
        g.beginPath();
        g.arc(cx + rand(-spread, spread), cy + rand(-spread * 0.7, spread * 0.6), rand(3, 6.5), 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;
    };
    const limb = (x, yy, ang, len, w, d) => {
      const x2 = x + Math.sin(ang) * len, y2 = yy - Math.cos(ang) * len;
      g.strokeStyle = d > 2 ? '#5a3d2e' : '#7a5542';
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x, yy);
      g.quadraticCurveTo((x + x2) / 2 + rand(-4, 4), (yy + y2) / 2, x2, y2);
      g.stroke();
      if (d === 0) { blossoms(x2, y2, 26, 30); return; }
      const n = d > 3 ? 2 : 3;
      for (let i = 0; i < n; i++) limb(x2, y2, ang + rand(-0.75, 0.75), len * rand(0.66, 0.8), Math.max(1, w * 0.7), d - 1);
      if (d <= 2) blossoms(x2, y2, 6, 18);
    };
    g.lineCap = 'round';
    limb(170, 335, 0, 80, 15, 4);
    return s;
  }

  function makePine() {
    const s = mk(120, 200), g = s.g;
    s.ox = 60; s.oy = 200;
    g.fillStyle = '#4a3428';
    g.fillRect(56, 150, 8, 50);
    const shades = ['#2c6b52', '#245c46', '#1b4c3a'];
    for (let t = 0; t < 3; t++) {
      const y0 = 14 + t * 44, hw = 20 + t * 12;
      g.fillStyle = shades[t];
      g.beginPath();
      g.moveTo(60, y0);
      g.lineTo(60 - hw, y0 + 62);
      g.lineTo(60 + hw, y0 + 62);
      g.closePath();
      g.fill();
    }
    return s;
  }

  function makeCloud(seed) {
    const s = mk(220, 120), g = s.g;
    const blobs = [[70, 70, 42], [110, 58, 52], [150, 72, 40], [96, 84, 34], [136, 88, 32]];
    const shade = seed % 2 ? 'rgba(170,205,222,0.95)' : 'rgba(186,214,230,0.95)';
    g.fillStyle = shade;
    blobs.forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y + 9, r, 0, TAU); g.fill(); });
    g.fillStyle = '#ffffff';
    blobs.forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); });
    return s;
  }

  function buildSprites() {
    sakura = makeSakura();
    pine = makePine();
    cloudSprites = [makeCloud(0), makeCloud(1), makeCloud(2)];
  }

  function buildStatic() {
    stars = Array.from({ length: Math.round(110 * quality) + 30 }, () => ({
      x: Math.random(), y: Math.random() * 0.72, s: rand(0.6, 1.8), tw: rand(0, TAU), b: rand(0.4, 1)
    }));
    clouds = Array.from({ length: 9 }, (_, k) => ({
      x: Math.random(), v: rand(4, 11) * (k % 2 ? 1 : -1), yf: rand(0.06, 0.42),
      s: rand(0.8, 1.7), i: k % 3, o: rand(0.6, 0.95)
    }));
    flowers = Array.from({ length: 56 }, () => ({
      x: Math.random(), y: rand(0.83, 0.97), r: rand(1.4, 2.8),
      c: ['#ffd6e5', '#ffffff', '#ffe6a6', '#c8f2d4'][(Math.random() * 4) | 0]
    }));
    city = [0.35, 0.65, 1].map((depth, li) => ({
      depth,
      color: ['#1e333c', '#163039', '#0f2328'][li],
      list: Array.from({ length: 18 + li * 8 }, () => {
        const wins = [];
        for (let r = 0; r < 6; r++) for (let c = 0; c < 3; c++) {
          if (Math.random() < 0.42) wins.push([0.18 + c * 0.27, 0.1 + r * 0.14]);
        }
        return { x: Math.random(), w: rand(0.035, 0.08), h: rand(0.22, 0.55) * (0.8 + li * 0.12), wins };
      })
    }));
    swans = [
      { base: 0.22, y: 0.7, s: 1, speed: 0.012, dir: 1, ph: 0.6 },
      { base: 0.7, y: 0.74, s: 0.8, speed: 0.009, dir: -1, ph: 2.2 },
    ];
    ducks = [
      { base: 0.1, y: 0.7, s: 1, speed: 0.05, dir: 1, ph: 0 },
      { base: 0.6, y: 0.75, s: 0.75, speed: 0.06, dir: -1, ph: 1.7 },
    ];
  }
  let city = [];

  function initFx() {
    petals = Array.from({ length: Math.round(26 * quality) + 8 }, () => newPetal(true));
    ripples = [];
  }
  function newPetal(anywhere) {
    return {
      x: Math.random() * (W || 1),
      y: anywhere ? Math.random() * (H || 1) : -20,
      s: rand(3, 5.5), r: rand(0, TAU), vr: rand(-2.5, 2.5),
      vx: rand(-22, -6), vy: rand(24, 50),
    };
  }

  function computeAnchors() {
    const ids = ['top', 'about', 'projects', 'skills', 'contact'];
    anchors = ids.map((id) => {
      const el = document.getElementById(id);
      return el ? el.getBoundingClientRect().top + window.scrollY : 0;
    });
    docMax = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    anchors.push(docMax);
  }

  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2) * quality;
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    initFx();
    computeAnchors();
  }

  // ---------- drawing helpers ----------
  function wrapX(base, par) {
    const span = W + 500;
    let x = (base - p * par * W) % span;
    if (x < 0) x += span;
    return x - 250;
  }
  const treeX = (frac, par) => wrapX(frac * (W + 500), par);

  function sky(a, stops) {
    const g = ctx.createLinearGradient(0, 0, 0, groundY());
    stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
    ctx.globalAlpha = a; ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function glow(x, yy, r, rgb, al) {
    const g = ctx.createRadialGradient(x, yy, 0, x, yy, r);
    g.addColorStop(0, `rgba(${rgb},${al})`);
    g.addColorStop(0.4, `rgba(${rgb},${al * 0.35})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, yy, r, 0, TAU); ctx.fill();
  }

  function hill(a, color, baseY, amp, freq, seed) {
    ctx.globalAlpha = a; ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W + 16; x += 16) {
      const yy = baseY + Math.sin(x * freq + seed) * amp + Math.sin(x * freq * 2.7 + seed * 1.9) * amp * 0.35;
      ctx.lineTo(x, yy);
    }
    ctx.lineTo(W + 16, H);
    ctx.closePath();
    ctx.fill();
  }

  function water(a, top, bottom, yTop) {
    const g = ctx.createLinearGradient(0, yTop, 0, H);
    g.addColorStop(0, top); g.addColorStop(1, bottom);
    ctx.globalAlpha = a; ctx.fillStyle = g;
    ctx.fillRect(0, yTop, W, H - yTop);
    ctx.strokeStyle = 'rgba(240,252,248,1)';
    ctx.lineWidth = 1;
    for (let r = 0; r < 6; r++) {
      ctx.globalAlpha = a * (0.3 - r * 0.04);
      ctx.beginPath();
      const yy0 = yTop + 10 + r * ((H - yTop) / 9);
      for (let x = 0; x <= W + 20; x += 20) {
        const yy = yy0 + Math.sin(x * 0.02 + time * 1.4 + r * 1.9) * 1.6;
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
  }

  function ground(a, top, bottom) {
    const yy = groundY();
    const g = ctx.createLinearGradient(0, yy, 0, H);
    g.addColorStop(0, top); g.addColorStop(1, bottom);
    ctx.globalAlpha = a; ctx.fillStyle = g;
    ctx.fillRect(0, yy, W, H - yy + 2);
  }

  function drawSprite(s, x, yy, sc, a) {
    ctx.globalAlpha = a;
    ctx.drawImage(s.c, x - s.ox * sc, yy - s.oy * sc, s.w * sc, s.h * sc);
  }

  function reflect(s, x, yy, sc, a) {
    ctx.save();
    ctx.globalAlpha = a * 0.22;
    ctx.translate(x, yy);
    ctx.scale(1, -0.55);
    ctx.drawImage(s.c, -s.ox * sc, -s.oy * sc, s.w * sc, s.h * sc);
    ctx.restore();
  }

  function starfield(a, par) {
    for (const s of stars) {
      const x = ((((s.x - p * par) % 1) + 1) % 1) * W;
      ctx.globalAlpha = a * s.b * (0.55 + 0.45 * Math.sin(time * 1.6 + s.tw));
      ctx.fillStyle = '#eaf6ff';
      ctx.fillRect(x, s.y * H, s.s, s.s);
    }
  }

  function drawClouds(a, par) {
    const u = H * 0.0022;
    for (const c of clouds) {
      const x = wrapX(c.x * (W + 500) + time * c.v, par * 0.5);
      const sprite = cloudSprites[c.i];
      ctx.globalAlpha = a * c.o;
      ctx.drawImage(sprite.c, x, c.yf * H, sprite.w * c.s * u, sprite.h * c.s * u);
    }
  }

  function drawFlowers(a) {
    for (const f of flowers) {
      ctx.globalAlpha = a * 0.9;
      ctx.fillStyle = f.c;
      ctx.beginPath(); ctx.arc(f.x * W, f.y * H, f.r, 0, TAU); ctx.fill();
    }
  }

  function drawPetals(a) {
    ctx.fillStyle = '#ffc9de';
    ctx.globalAlpha = a;
    for (const q of petals) {
      ctx.save();
      ctx.translate(q.x, q.y); ctx.rotate(q.r); ctx.scale(1, 0.55);
      ctx.beginPath(); ctx.arc(0, 0, q.s, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  function drawFlies(a, n, hue) {
    const sz = clamp(H * 0.011, 5, 10);
    for (let k = 0; k < n; k++) {
      const t = time * 0.4 + k * 2.3;
      const x = W * (0.18 + 0.27 * k + 0.05 * Math.sin(t * 0.7));
      const yy = H * (0.28 + 0.1 * Math.sin(t * 1.1 + k));
      const flap = Math.abs(Math.cos(time * 14 + k));
      ctx.save();
      ctx.translate(x, yy);
      ctx.globalAlpha = a;
      ctx.fillStyle = k % 2 ? hue[0] : hue[1];
      for (const sg of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(sg * sz * 0.7 * flap, -sz * 0.2, sz * 0.8 * flap + 0.5, sz * 0.9, sg * 0.3, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#2b2118';
      ctx.fillRect(-0.6, -sz * 0.5, 1.2, sz * 1.1);
      ctx.restore();
    }
  }

  // ---------- chapter 0: solar system ----------
  function planetBall(x, yy, r, light, dark, a) {
    const g = ctx.createRadialGradient(x - r * 0.4, yy - r * 0.4, r * 0.1, x, yy, r);
    g.addColorStop(0, light); g.addColorStop(1, dark);
    ctx.globalAlpha = a; ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, yy, r, 0, TAU); ctx.fill();
  }

  function drawEarth(x, yy, r, a) {
    planetBall(x, yy, r, '#a8e6ff', '#123c74', a);
    ctx.save();
    ctx.beginPath(); ctx.arc(x, yy, r, 0, TAU); ctx.clip();
    ctx.globalAlpha = a * 0.92;
    ctx.fillStyle = '#5cc98a';
    const rot = time * 0.35 + p * 2;
    for (let k = 0; k < 3; k++) {
      const ox = Math.cos(rot + k * 2.1) * r * 0.9;
      ctx.beginPath();
      ctx.ellipse(x + ox, yy + (k - 1) * r * 0.45, r * 0.42, r * 0.2, 0.3 * k, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    const ma = time * 1.1 + p * 3;
    ctx.globalAlpha = a; ctx.fillStyle = '#dfe6ee';
    ctx.beginPath();
    ctx.arc(x + Math.cos(ma) * r * 2.3, yy + Math.sin(ma) * r * 1.4, Math.max(1.2, r * 0.27), 0, TAU);
    ctx.fill();
  }

  function drawSolar(a) {
    sky(a, ['#02040a', '#061224', '#0a2034']);
    starfield(a, 0.06);
    const m = Math.min(W, H), cx = W * 0.5, cy = H * 0.44, sr = m * 0.045;
    glow(cx, cy, sr * 7, '255,210,140', 0.6);
    ctx.globalAlpha = a; ctx.fillStyle = '#ffe3a8';
    ctx.beginPath(); ctx.arc(cx, cy, sr, 0, TAU); ctx.fill();
    const planets = [
      { r: m * 0.17, size: 4, light: '#eadcc0', dark: '#5a4530', speed: 1.5, ph: 0.3 },
      { earth: true, r: m * 0.24, size: 9, speed: 1.0, ph: 1.2 },
      { r: m * 0.32, size: 5.5, light: '#f5b39a', dark: '#6a2f2a', speed: 0.7, ph: 2.4 },
      { r: m * 0.43, size: 12, light: '#f6e6bf', dark: '#6b5530', speed: 0.45, ph: 4.0, ring: true },
    ];
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(200,240,225,0.12)';
    for (const q of planets) {
      ctx.globalAlpha = a;
      ctx.beginPath(); ctx.ellipse(cx, cy, q.r, q.r * 0.55, 0, 0, TAU); ctx.stroke();
    }
    for (const q of planets) {
      const ang = q.ph + p * 2.2 * q.speed + time * 0.06 * q.speed;
      const x = cx + Math.cos(ang) * q.r, yy = cy + Math.sin(ang) * q.r * 0.55;
      if (q.earth) { drawEarth(x, yy, q.size, a); continue; }
      planetBall(x, yy, q.size, q.light, q.dark, a);
      if (q.ring) {
        ctx.globalAlpha = a * 0.75;
        ctx.strokeStyle = 'rgba(246,230,191,0.75)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(x, yy, q.size * 2.3, q.size * 0.55, -0.25, 0, TAU); ctx.stroke();
      }
    }
  }

  // ---------- chapter 1: city at dusk ----------
  function drawCity(a) {
    sky(a, ['#12222b', '#213a45', '#5d7470', '#d8a07c']);
    const gy = groundY();
    glow(W * 0.74, gy - H * 0.22, H * 0.42, '255,214,160', 0.5);
    drawClouds(a * 0.7, 0.2);
    city.forEach((layer, li) => {
      const span = 2.2 * W;
      ctx.fillStyle = layer.color;
      for (const b of layer.list) {
        const bx = b.x * span - p * PAR * W * layer.depth;
        const x = ((bx % span) + span) % span - 0.6 * W;
        const bw = b.w * W * (1 + li * 0.2), bh = b.h * H;
        if (x + bw < -10 || x > W + 10) continue;
        ctx.globalAlpha = a;
        ctx.fillRect(x, gy - bh, bw, bh + 4);
        if (li > 0) {
          ctx.globalAlpha = a * 0.75;
          ctx.fillStyle = '#ffd99e';
          for (const w of b.wins) ctx.fillRect(x + w[0] * bw, gy - bh + w[1] * bh, bw * 0.08, bh * 0.05);
          ctx.fillStyle = layer.color;
        }
      }
    });
    ground(a, '#2e3f40', '#111b1c');
    // street lamps
    for (let k = 0; k < 7; k++) {
      const lx = (((k / 7) + 0.03 - p * PAR * 0.6) % 1 + 1) % 1 * W;
      glow(lx, gy + H * 0.04, H * 0.09, '255,214,150', 0.35 * a);
    }
  }

  // ---------- chapter 2: pond with sakura ----------
  const PONDS_FAR = [{ f: 0.05, s: 0.7 }, { f: 0.45, s: 0.62 }, { f: 0.88, s: 0.66 }];
  const PONDS_NEAR = [{ f: 0.2, s: 1.2 }, { f: 0.72, s: 1.35 }];

  function drawDuck(x, yy, s, dir, a) {
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, yy); ctx.scale(dir * s, s);
    ctx.fillStyle = '#f7f3e8';
    ctx.beginPath(); ctx.ellipse(0, 0, 16, 8, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-13, -2); ctx.lineTo(-23, -9); ctx.lineTo(-18, 3); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(12, -9, 7, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f0a85c';
    ctx.beginPath(); ctx.moveTo(17, -10); ctx.lineTo(26, -8); ctx.lineTo(17, -6); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawPond(a) {
    const shore = H * 0.64;
    sky(a, ['#7ccaf0', '#b9e4f6', '#f1f8e4']);
    drawClouds(a * 0.8, 0.35);
    hill(a, '#b8ddb0', H * 0.6, 12, 0.004, 0.6);
    const u = H * 0.0016;
    for (const t of PONDS_FAR) drawSprite(sakura, treeX(t.f, 0.4), H * 0.6, u * t.s, a * 0.95);
    water(a, '#7cc6c0', '#2a6e72', shore);
    for (const t of PONDS_NEAR) reflect(sakura, treeX(t.f, 1.0), shore, u * t.s, a);
    for (const t of PONDS_NEAR) drawSprite(sakura, treeX(t.f, 1.0), shore, u * t.s, a);
    // ripples
    for (const r of ripples) {
      ctx.globalAlpha = a * (1 - r.t / 2.4) * 0.5;
      ctx.strokeStyle = '#eafaf4';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(r.x, r.y, r.t * 34, r.t * 9, 0, 0, TAU); ctx.stroke();
    }
    // lily pads
    ctx.fillStyle = '#9fdc9a';
    for (let i = 0; i < 6; i++) {
      const x = (((i * 0.17 + p * 0.22 * (i % 2 ? 1 : -1)) % 1) + 1) % 1 * W;
      ctx.globalAlpha = a * 0.85;
      ctx.beginPath(); ctx.ellipse(x, H * (0.7 + 0.04 * ((i * 37) % 10) / 10), 18, 6, 0, 0, TAU); ctx.fill();
    }
    for (const d of ducks) {
      const f = (((d.base + d.dir * (p * d.speed * 14 + time * 0.012)) % 1) + 1) % 1;
      drawDuck(f * (W + 120) - 60, H * d.y + Math.sin(time * 2 + d.ph) * 2, d.s * clamp(H / 820, 0.7, 1.2), d.dir, a);
    }
    drawFlies(a, 3, ['#ffb36b', '#ff8f6b']);
    drawPetals(a);
    ground(a, '#9bd88c', '#3c7046');
  }

  // ---------- chapter 3: aurora over the hills ----------
  function drawAurora(a) {
    sky(a, ['#03070f', '#0a1b2b', '#103a3e']);
    starfield(a, 0.04);
    glow(W * 0.82, H * 0.16, H * 0.2, '220,240,255', 0.2);
    ctx.globalAlpha = a; ctx.fillStyle = '#eef8ff';
    ctx.beginPath(); ctx.arc(W * 0.82, H * 0.16, H * 0.028, 0, TAU); ctx.fill();
    for (let b = 0; b < 3; b++) {
      const base = H * (0.2 + b * 0.085) + Math.sin(time * 0.2 + b) * H * 0.012;
      const c = b % 2 ? '120,255,205' : '125,205,255';
      ctx.beginPath();
      ctx.moveTo(0, base + H * 0.12);
      for (let x = 0; x <= W + 16; x += 16) {
        const yy = base + Math.sin(x * 0.0032 + time * 0.35 + b * 1.7) * H * 0.03 + Math.sin(x * 0.009 - time * 0.5 + b) * H * 0.01;
        ctx.lineTo(x, yy);
      }
      for (let x = W + 16; x >= 0; x -= 16) ctx.lineTo(x, base + H * 0.12 + Math.sin(x * 0.004 + time * 0.3) * H * 0.01);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, base - H * 0.05, 0, base + H * 0.16);
      g.addColorStop(0, `rgba(${c},0)`);
      g.addColorStop(0.5, `rgba(${c},0.3)`);
      g.addColorStop(1, `rgba(${c},0)`);
      ctx.globalAlpha = a; ctx.fillStyle = g; ctx.fill();
    }
    hill(a, '#0f3a33', H * 0.7, 18, 0.005, 2.1);
    const pu = H * 0.0021;
    for (const t of [{ f: 0.1, s: 0.8 }, { f: 0.36, s: 1.05 }, { f: 0.6, s: 0.75 }, { f: 0.86, s: 1.1 }]) {
      drawSprite(pine, treeX(t.f, 0.9), groundY() - H * 0.01, pu * t.s, a * 0.9);
    }
    ground(a, '#1e4b3d', '#0a2219');
  }

  // ---------- chapter 4: lake meadow, the boy's resting place ----------
  const LAKE_TREES = [{ f: 0.04, s: 1.3, kind: 'sakura' }, { f: 0.38, s: 1.0, kind: 'pine' }, { f: 0.84, s: 1.25, kind: 'sakura' }];

  function drawSwan(x, yy, s, dir, a) {
    ctx.save();
    ctx.globalAlpha = a * 0.22; ctx.fillStyle = '#f7f5ef';
    ctx.beginPath(); ctx.ellipse(x, yy + 10 * s, 20 * s, 4 * s, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = a;
    ctx.translate(x, yy); ctx.scale(dir * s, s);
    ctx.fillStyle = '#f7f5ef';
    ctx.beginPath(); ctx.ellipse(0, 0, 22, 9, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#f7f5ef'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(14, -3); ctx.quadraticCurveTo(20, -22, 16, -24); ctx.stroke();
    ctx.beginPath(); ctx.arc(17, -26, 4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f0a85c';
    ctx.beginPath(); ctx.moveTo(20, -27); ctx.lineTo(27, -25); ctx.lineTo(20, -23); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawLake(a) {
    const shore = H * 0.62;
    sky(a, ['#4aa8e6', '#8fd0f0', '#d7f2f2', '#fbf1d6']);
    glow(W * 0.18, H * 0.36, H * 0.42, '255,240,200', 0.55);
    drawClouds(a, 0.45);
    hill(a, '#8fb3c9', H * 0.5, 26, 0.0028, 4.0);
    hill(a, '#6f9fb4', H * 0.56, 16, 0.0045, 1.0);
    const u = H * 0.0019, pu = H * 0.0021;
    for (const t of LAKE_TREES) {
      const x = treeX(t.f, 0.9);
      if (t.kind === 'pine') drawSprite(pine, x, shore + H * 0.01, pu * t.s, a * 0.95);
      else drawSprite(sakura, x, shore + H * 0.01, u * t.s, a * 0.95);
    }
    water(a, '#7cc6c6', '#2b6f78', shore);
    for (const t of LAKE_TREES) {
      const x = treeX(t.f, 0.9);
      if (t.kind === 'pine') reflect(pine, x, shore, pu * t.s, a);
      else reflect(sakura, x, shore, u * t.s, a);
    }
    for (const s of swans) {
      const f = (((s.base + s.dir * (time * s.speed + p * 0.25)) % 1) + 1) % 1;
      drawSwan(f * (W + 160) - 80, H * s.y + Math.sin(time * 1.3 + s.ph) * 1.5, s.s * clamp(H / 820, 0.6, 1.2), s.dir, a);
    }
    drawFlies(a, 2, ['#ffe08a', '#ffb8d2']);
    ground(a, '#a2d88a', '#3f7a48');
    drawFlowers(a);
    drawPetals(a);
  }

  // ---------- boy with headphones ----------
  function seg(a, b, w, color) {
    ctx.strokeStyle = color; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  }
  function circle(c, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(c[0], c[1], r, 0, TAU); ctx.fill();
  }
  function rr(x, yy, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, yy);
    ctx.arcTo(x + w, yy, x + w, yy + h, r);
    ctx.arcTo(x + w, yy + h, x, yy + h, r);
    ctx.arcTo(x, yy + h, x, yy, r);
    ctx.arcTo(x, yy, x + w, yy, r);
    ctx.closePath();
  }
  function shoe(pt, L, color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(pt[0] + 0.2 * L, pt[1] + 0.01 * L, 0.28 * L, 0.13 * L, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#34443f';
    ctx.beginPath(); ctx.ellipse(pt[0] + 0.2 * L, pt[1] + 0.1 * L, 0.27 * L, 0.04 * L, 0, 0, TAU); ctx.fill();
  }

  // Walking uses two-bone legs: the thigh swings from the hip and the knee flexes during swing.
  // Sitting blends each joint to a fixed seated pose.
  function legPts(hip, lp, L, sit, amp, gy) {
    const t = 0.42 * Math.sin(lp) * amp;
    const f = 0.95 * Math.max(0, Math.cos(lp)) * amp;
    const s = t - f;
    const knW = [hip[0] + 0.98 * L * Math.sin(t), hip[1] + 0.98 * L * Math.cos(t)];
    const anW = [knW[0] + 0.98 * L * Math.sin(s), knW[1] + 0.98 * L * Math.cos(s)];
    const knS = [hip[0] + 0.85 * L, hip[1]];
    const anS = [hip[0] + 1.15 * L, gy - 0.04 * L];
    return {
      kn: [lerp(knW[0], knS[0], sit), lerp(knW[1], knS[1], sit)],
      an: [lerp(anW[0], anS[0], sit), lerp(anW[1], anS[1], sit)],
    };
  }

  function armPts(sh, hip, ap, L, sit, amp) {
    const aa = 0.5 * Math.sin(ap) * amp;
    const el = [sh[0] + 0.8 * L * Math.sin(aa), sh[1] + 0.8 * L * Math.cos(aa)];
    const fa = aa + 0.45 * amp + 0.12;
    const hw = [el[0] + 0.75 * L * Math.sin(fa), el[1] + 0.75 * L * Math.cos(fa)];
    const elS = [sh[0] + 0.55 * L, sh[1] + 0.85 * L];
    const hS = [hip[0] + 0.92 * L, hip[1] - 0.1 * L];
    return {
      el: [lerp(el[0], elS[0], sit), lerp(el[1], elS[1], sit)],
      hd: [lerp(hw[0], hS[0], sit), lerp(hw[1], hS[1], sit)],
    };
  }

  function drawHead(c, r, sit, pulse) {
    const hx = c[0], hy = c[1];
    ctx.fillStyle = '#1d1915';
    ctx.beginPath(); ctx.arc(hx - r * 0.04, hy - r * 0.02, r * 1.05, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f4c9a4';
    ctx.beginPath(); ctx.arc(hx, hy, r, 0, TAU); ctx.fill();
    ctx.fillStyle = '#1d1915';
    ctx.beginPath(); ctx.arc(hx, hy, r * 1.02, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
    ctx.beginPath(); ctx.ellipse(hx - r * 0.1, hy - r * 0.44, r * 0.82, r * 0.3, -0.12, 0, TAU); ctx.fill();
    // eye and smile, facing right
    const ey = hy + r * 0.06 + sit * r * 0.14;
    ctx.fillStyle = '#1d1915';
    ctx.beginPath(); ctx.arc(hx + r * 0.36, ey, r * 0.11, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(hx + r * 0.4, ey - r * 0.04, r * 0.035, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(240,130,130,0.35)';
    ctx.beginPath(); ctx.ellipse(hx + r * 0.2, hy + r * 0.4, r * 0.2, r * 0.11, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#7a4a3a'; ctx.lineWidth = Math.max(1.2, r * 0.07);
    ctx.beginPath(); ctx.arc(hx + r * 0.28, hy + r * 0.3, r * 0.18, 0.15 * Math.PI, 0.6 * Math.PI); ctx.stroke();
    // headphones
    glow(hx, hy, r * 2.4, '134,233,191', 0.12 + 0.08 * pulse);
    ctx.strokeStyle = '#86e9bf'; ctx.lineWidth = Math.max(2, r * 0.2);
    ctx.beginPath(); ctx.arc(hx, hy - r * 0.05, r * 1.2, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.fillStyle = '#86e9bf';
    for (const sg of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(hx + sg * r * 1.12, hy + r * 0.22, r * 0.3 * (1 + 0.04 * pulse), r * 0.44, 0, 0, TAU); ctx.fill();
    }
  }

  function drawLaptop(hip, L, sit) {
    const lx = hip[0] + 0.78 * L, ly = hip[1] - 0.14 * L;
    ctx.save();
    ctx.globalAlpha *= sit;
    ctx.translate(lx, ly); ctx.rotate(-0.16);
    ctx.fillStyle = '#c9dcd3';
    rr(-0.52 * L, -0.66 * L, 1.04 * L, 0.64 * L, 0.07 * L); ctx.fill();
    ctx.fillStyle = '#2fae80';
    ctx.beginPath(); ctx.arc(0, -0.34 * L, 0.07 * L, 0, TAU); ctx.fill();
    ctx.fillStyle = '#9fb9ae';
    rr(-0.6 * L, -0.02 * L, 1.2 * L, 0.09 * L, 0.04 * L); ctx.fill();
    ctx.restore();
    glow(lx, ly - 0.4 * L, 1.1 * L, '134,233,191', 0.14 * sit * ctx.globalAlpha);
  }

  function drawBoy(x, a, sit, pulse) {
    const L = unitL(), gy = lerp(groundY(), H * 0.97, sit), ph = phase, amp = 1 - sit;
    const bob = 0.05 * L * Math.abs(Math.sin(ph)) * amp;
    const hip = [x, lerp(gy - 1.96 * L - bob, gy - 0.5 * L, sit)];
    const lean = lerp(0.05, 0.16, sit);
    const sh = [hip[0] + Math.sin(lean) * 1.35 * L, hip[1] - Math.cos(lean) * 1.35 * L];
    const hr = 0.46 * L;
    const hd = [sh[0] + lerp(0.05 * L, 0.24 * L, sit), sh[1] - hr * 1.15 - lerp(0.05 * L, 0.2 * L, sit)];

    ctx.save();
    ctx.globalAlpha = a;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';

    const legs = [0, Math.PI].map((off) => legPts(hip, ph + off, L, sit, amp, gy));
    const arms = [Math.PI, 0].map((off) => armPts(sh, hip, ph + off, L, sit, amp));

    // far leg and far arm (darker)
    seg(hip, legs[0].kn, 0.42 * L, '#1d3140');
    seg(legs[0].kn, legs[0].an, 0.36 * L, '#1d3140');
    shoe(legs[0].an, L, '#cfd8d2');
    seg(sh, arms[0].el, 0.3 * L, '#1f6a58');
    seg(arms[0].el, arms[0].hd, 0.27 * L, '#1f6a58');
    circle(arms[0].hd, 0.15 * L, '#e6b58f');

    // torso and hips
    seg(hip, sh, 0.84 * L, '#2f8c74');
    circle(hip, 0.42 * L, '#243a4a');

    // head
    drawHead(hd, hr, sit, pulse);

    // laptop on the lap, then near leg and near arm in front of it
    if (sit > 0.02) drawLaptop(hip, L, sit);

    seg(hip, legs[1].kn, 0.42 * L, '#2a4a5c');
    seg(legs[1].kn, legs[1].an, 0.36 * L, '#2a4a5c');
    shoe(legs[1].an, L, '#eef1ec');
    seg(sh, arms[1].el, 0.3 * L, '#34967c');
    seg(arms[1].el, arms[1].hd, 0.27 * L, '#34967c');
    circle(arms[1].hd, 0.15 * L, '#f1c39d');
    ctx.restore();
  }

  // White fluffy dog, drawn mirrored so it faces the boy.
  function fluffEllipse(cx, cy, rx, ry, col, bump) {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); ctx.fill();
    for (let k = 0; k < 16; k++) {
      const an = (k / 16) * TAU;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(an) * rx * 0.96, cy + Math.sin(an) * ry * 0.96, bump, 0, TAU);
      ctx.fill();
    }
  }
  function drawDog(x, a, L, gy) {
    const s = L * 0.62, wag = Math.sin(time * 9);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, gy); ctx.scale(-1, 1);
    ctx.fillStyle = 'rgba(8,28,20,0.35)';
    ctx.beginPath(); ctx.ellipse(0, 0, 1.5 * s, 0.22 * s, 0, 0, TAU); ctx.fill();
    // tail
    fluffEllipse(-1.25 * s, -1.25 * s + wag * 0.12 * s, 0.34 * s, 0.3 * s, '#f6f2ea', 0.14 * s);
    // legs
    ctx.fillStyle = '#e8e0cf';
    rr(-0.6 * s, -0.42 * s, 0.3 * s, 0.44 * s, 0.12 * s); ctx.fill();
    rr(0.2 * s, -0.42 * s, 0.3 * s, 0.44 * s, 0.12 * s); ctx.fill();
    // body and head
    fluffEllipse(0, -1.0 * s, 0.95 * s, 0.85 * s, '#f6f2ea', 0.22 * s);
    fluffEllipse(0.85 * s, -1.95 * s, 0.62 * s, 0.56 * s, '#f6f2ea', 0.2 * s);
    ctx.fillStyle = '#e4d8c2';
    ctx.beginPath(); ctx.ellipse(0.5 * s, -2.4 * s, 0.2 * s, 0.36 * s, -0.3, 0, TAU); ctx.fill();
    // face
    ctx.fillStyle = '#2a2320';
    ctx.beginPath(); ctx.arc(1.1 * s, -2.02 * s, 0.075 * s, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(1.4 * s, -1.98 * s, 0.07 * s, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f29aae';
    ctx.beginPath(); ctx.ellipse(1.22 * s, -1.7 * s, 0.1 * s, 0.07 * s, 0, 0, TAU); ctx.fill();
    // mint collar
    ctx.strokeStyle = '#86e9bf'; ctx.lineWidth = 0.1 * s;
    ctx.beginPath(); ctx.moveTo(0.45 * s, -1.55 * s); ctx.lineTo(0.95 * s, -1.42 * s); ctx.stroke();
    ctx.restore();
  }

  // ---------- chapter blending ----------
  function chapterAt(yy) {
    for (let i = 0; i < 5; i++) {
      if (i === 4 || yy < anchors[i + 1]) {
        const span = Math.max(1, anchors[i + 1] - anchors[i]);
        const local = clamp((yy - anchors[i]) / span);
        const t = (i < 4 && local > 0.8) ? smooth(0.8, 1, local) : 0;
        return { i, t };
      }
    }
    return { i: 4, t: 0 };
  }

  function drawChapter(i, a) {
    if (a <= 0.01) return;
    if (i === 0) drawSolar(a);
    else if (i === 1) drawCity(a);
    else if (i === 2) drawPond(a);
    else if (i === 3) drawAurora(a);
    else drawLake(a);
  }

  // ---------- adaptive quality: hold 60 fps ----------
  function monitor(ms) {
    if (ms > 100) return; // tab switch or stall
    acc += ms; cnt++;
    if (cnt >= 60) {
      const avg = acc / cnt;
      if (avg > 17 && quality > 0.5) { quality = Math.max(0.5, quality - 0.25); resize(); }
      acc = 0; cnt = 0;
    }
  }

  // ---------- per-frame state ----------
  function updateFx(d) {
    for (const q of petals) {
      q.x += (q.vx + Math.sin(time * 0.7 + q.y * 0.01) * 18) * d;
      q.y += q.vy * d;
      q.r += q.vr * d;
      if (q.y > H + 20 || q.x < -30) Object.assign(q, newPetal(false));
    }
    rippleTimer -= d;
    if (rippleTimer <= 0) {
      ripples.push({ x: rand(0.1, 0.9) * W, y: rand(0.68, 0.76) * H, t: 0 });
      rippleTimer = rand(1.2, 2.2);
    }
    for (const r of ripples) r.t += d;
    ripples = ripples.filter((r) => r.t < 2.4);
  }

  // ---------- main loop ----------
  function frame(now) {
    const raw = now - last;
    last = now;
    const d = Math.min(0.05, raw / 1000);
    if (!reduce) { time += d; monitor(raw); }

    y += (targetY - y) * (1 - Math.exp(-d * 9));
    p = clamp(y / docMax);
    const vel = d > 0 ? (y - lastY) / d : 0;
    lastY = y;
    const speed = clamp(Math.abs(vel) / (H * 1.5));
    if (!reduce) { phase += d * (3.4 + 9 * speed); updateFx(d); }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const st = chapterAt(y);
    if (st.t > 0) { drawChapter(st.i, 1 - st.t); drawChapter(st.i + 1, st.t); }
    else drawChapter(st.i, 1);

    const boyA = smooth(anchors[1] - H * 0.4, anchors[1] - H * 0.05, y);
    if (boyA > 0.01) {
      const sit = smooth(anchors[4] - H * 0.1, anchors[4] + H * 0.5, y);
      const L = unitL();
      const x = W * 0.4;
      const pulse = 0.5 + 0.5 * Math.sin(time * 5);
      if (sit > 0.45) drawDog(x + 1.9 * L, boyA * smooth(0.45, 0.85, sit), L, lerp(groundY(), H * 0.97, sit));
      drawBoy(x, boyA, sit, pulse);
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', () => {
    clearTimeout(resize._t);
    resize._t = setTimeout(resize, 120);
  });
  window.addEventListener('scroll', () => { targetY = window.scrollY; }, { passive: true });
  window.addEventListener('load', computeAnchors);

  targetY = window.scrollY; y = targetY; lastY = y;
  buildSprites();
  buildStatic();
  resize();
  requestAnimationFrame(frame);
})();
