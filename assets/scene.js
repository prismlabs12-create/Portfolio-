/* Scroll journey engine.
   One fixed canvas behind the page. Five chapters follow the page sections:
   Solar system (hero) -> City (about) -> Pond (projects) -> Aurora (skills) -> Lake (contact).
   An animated boy with headphones walks through the chapters as you scroll,
   then sits on a bench by the lake. All drawing is procedural and kept light for 60 fps on phones. */
(function () {
  const canvas = document.getElementById('scene');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TAU = Math.PI * 2;

  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);

  // ---------- state ----------
  let W = 0, H = 0, dpr = 1, quality = 1;
  const dprCap = Math.min(window.devicePixelRatio || 1, 2);
  let docMax = 1, targetY = 0, y = 0, p = 0, vel = 0, lastY = 0;
  let anchors = [0, 1, 2, 3, 4, 5];
  let time = 0, dt = 0, last = performance.now(), phase = 0;
  let stars = [], city = [], trees = [], ducks = [], swans = [], ripples = [];
  let lastRipple = 0;
  let acc = 0, cnt = 0;

  // ---------- layout ----------
  function groundY() { return H * 0.78; }

  function build() {
    const n = Math.round(110 * quality) + 20;
    stars = Array.from({ length: n }, () => ({
      x: Math.random(), y: Math.random() * 0.72, s: rand(0.5, 1.6), tw: rand(0, TAU), d: rand(0.2, 1)
    }));
    // City: 3 depth layers of buildings with lit windows
    city = [0.3, 0.6, 1].map((depth, li) => {
      const list = [];
      const count = 16 + li * 6;
      for (let k = 0; k < count; k++) {
        const wins = [];
        for (let r = 0; r < 6; r++) for (let c = 0; c < 3; c++) {
          if (Math.random() < 0.45) wins.push([0.18 + c * 0.27, 0.1 + r * 0.14]);
        }
        list.push({ x: Math.random() * 3, w: rand(0.04, 0.09), h: rand(0.25, 0.6) * (0.8 + li * 0.15), wins });
      }
      return { depth, list, color: ['#22363f', '#1a2d35', '#11212a'][li] };
    });
    // Trees (shared shape for pond and lake)
    trees = [0, 1, 2].map((li) => ({
      depth: [0.25, 0.5, 0.85][li],
      size: [0.05, 0.07, 0.11][li],
      count: 9 + li * 3,
      seed: Array.from({ length: 16 }, () => Math.random())
    }));
    ducks = [
      { base: 0.10, y: 0.66, s: 1.0, speed: 0.04, dir: 1, ph: 0.0 },
      { base: 0.60, y: 0.71, s: 0.75, speed: 0.05, dir: -1, ph: 1.7 },
    ];
    swans = [
      { base: 0.25, y: 0.69, s: 1.0, speed: 0.012, dir: 1, ph: 0.6 },
      { base: 0.72, y: 0.73, s: 0.8, speed: 0.009, dir: -1, ph: 2.2 },
    ];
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
    dpr = dprCap * quality;
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    build();
    computeAnchors();
  }

  // ---------- shared drawing helpers ----------
  function bg(a, top, bottom) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, top); g.addColorStop(1, bottom);
    ctx.globalAlpha = a; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  function starfield(a, parallax) {
    for (const s of stars) {
      const x = ((((s.x + p * parallax * s.d) % 1) + 1) % 1) * W;
      ctx.globalAlpha = a * (0.25 + 0.55 * (0.5 + 0.5 * Math.sin(time * 1.6 + s.tw)));
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, s.y * H, s.s, s.s);
    }
  }

  function ground(a, color, top) {
    ctx.globalAlpha = a; ctx.fillStyle = color;
    ctx.fillRect(0, top || groundY(), W, H - (top || groundY()) + 2);
  }

  function waterBand(a, topColor, bottomColor) {
    const g = ctx.createLinearGradient(0, H * 0.62, 0, H * 0.78);
    g.addColorStop(0, topColor); g.addColorStop(1, bottomColor);
    ctx.globalAlpha = a; ctx.fillStyle = g;
    ctx.fillRect(0, H * 0.62, W, H * 0.16);
    // gentle ripple lines, cheap: a few polylines
    ctx.strokeStyle = 'rgba(230,245,240,0.22)'; ctx.lineWidth = 1;
    for (let r = 0; r < 7; r++) {
      const yy = H * (0.645 + r * 0.02);
      ctx.beginPath();
      for (let x = 0; x <= W; x += 40) {
        const off = Math.sin(x * 0.02 + time * 1.2 + r * 1.7) * 2.2;
        if (x === 0) ctx.moveTo(x, yy + off); else ctx.lineTo(x, yy + off);
      }
      ctx.globalAlpha = a * (0.5 - r * 0.05);
      ctx.stroke();
    }
  }

  function treeLayer(t, a, color, baseY, pFactor) {
    const span = t.count * W * 0.22;
    const off = p * span * t.depth;
    ctx.fillStyle = color;
    for (let k = 0; k < t.count; k++) {
      const x0 = k * W * 0.22 - off;
      const x = ((x0 % span) + span) % span - W * 0.1;
      const r = H * t.size * (0.7 + t.seed[k % 16] * 0.6);
      ctx.globalAlpha = a;
      ctx.fillRect(x - r * 0.08, baseY - r * 0.6, r * 0.16, r * 0.6);
      ctx.beginPath(); ctx.arc(x, baseY - r * 1.1, r, 0, TAU); ctx.fill();
    }
    return pFactor;
  }

  // ---------- Chapter 1: solar system ----------
  function drawEarth(x, yy, r, a) {
    const eg = ctx.createRadialGradient(x - r * 0.4, yy - r * 0.4, r * 0.2, x, yy, r);
    eg.addColorStop(0, '#8fdcff'); eg.addColorStop(1, '#1b4a8c');
    ctx.globalAlpha = a; ctx.fillStyle = eg;
    ctx.beginPath(); ctx.arc(x, yy, r, 0, TAU); ctx.fill();
    const spin = time * 0.6 + p * 10;
    ctx.fillStyle = 'rgba(120,200,150,0.85)';
    for (let k = 0; k < 3; k++) {
      const off = Math.cos(spin + k * 2.1);
      ctx.beginPath();
      ctx.ellipse(x + off * r * 0.6, yy + (k - 1) * r * 0.4, r * 0.35, r * 0.18, 0, 0, TAU);
      ctx.fill();
    }
    const ma = time * 1.2;
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.arc(x + Math.cos(ma) * r * 2.4, yy + Math.sin(ma) * r * 2.4, Math.max(1, r * 0.22), 0, TAU); ctx.fill();
  }

  function drawSolar(a) {
    bg(a, '#060a10', '#0d1420');
    starfield(a, 0.12);
    const m = Math.min(W, H), cx = W * 0.5, cy = H * 0.46;
    const planets = [
      { r: m * 0.16, size: 4, color: '#d8b48a', speed: 1.6, ph: 0.3 },
      { r: m * 0.23, size: 6, earth: true, speed: 1.0, ph: 1.2 },
      { r: m * 0.31, size: 5, color: '#e5896b', speed: 0.7, ph: 2.4 },
      { r: m * 0.41, size: 11, color: '#e8cf9a', speed: 0.45, ph: 4.0, ring: true },
    ];
    ctx.globalAlpha = a; ctx.strokeStyle = 'rgba(246,241,227,0.07)'; ctx.lineWidth = 1;
    for (const q of planets) { ctx.beginPath(); ctx.ellipse(cx, cy, q.r, q.r * 0.55, 0, 0, TAU); ctx.stroke(); }
    const sr = m * 0.035;
    const sg = ctx.createRadialGradient(cx, cy, 0, cx, cy, sr * 5);
    sg.addColorStop(0, 'rgba(255,214,140,0.85)');
    sg.addColorStop(0.3, 'rgba(240,160,90,0.25)');
    sg.addColorStop(1, 'rgba(240,160,90,0)');
    ctx.globalAlpha = a; ctx.fillStyle = sg;
    ctx.beginPath(); ctx.arc(cx, cy, sr * 5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd98e'; ctx.beginPath(); ctx.arc(cx, cy, sr, 0, TAU); ctx.fill();
    for (const q of planets) {
      const ang = q.ph + p * TAU * q.speed * 0.6 + time * 0.08;
      const x = cx + Math.cos(ang) * q.r, yy = cy + Math.sin(ang) * q.r * 0.55;
      if (q.earth) { drawEarth(x, yy, q.size, a); continue; }
      ctx.globalAlpha = a; ctx.fillStyle = q.color;
      ctx.beginPath(); ctx.arc(x, yy, q.size, 0, TAU); ctx.fill();
      if (q.ring) {
        ctx.strokeStyle = 'rgba(232,207,154,0.6)';
        ctx.beginPath(); ctx.ellipse(x, yy, q.size * 2.2, q.size * 0.6, -0.3, 0, TAU); ctx.stroke();
      }
    }
  }

  // ---------- Chapter 2: city at dusk ----------
  function drawCity(a) {
    bg(a, '#1b2a33', '#c58a5d');
    const sunX = W * 0.7, sunY = groundY() - H * 0.12;
    const sg = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, H * 0.35);
    sg.addColorStop(0, 'rgba(255,205,140,0.7)'); sg.addColorStop(1, 'rgba(255,205,140,0)');
    ctx.globalAlpha = a; ctx.fillStyle = sg;
    ctx.beginPath(); ctx.arc(sunX, sunY, H * 0.35, 0, TAU); ctx.fill();

    const gy = groundY();
    city.forEach((layer, li) => {
      const span = 3 * W;
      const off = p * span * layer.depth * 0.6;
      ctx.fillStyle = layer.color;
      for (const b of layer.list) {
        const bx = b.x * W - off;
        const x = ((bx % span) + span) % span - W * 0.2;
        const bw = b.w * W * (1 + li * 0.2), bh = b.h * H;
        if (x + bw < -10 || x > W + 10) continue;
        ctx.globalAlpha = a;
        ctx.fillRect(x, gy - bh, bw, bh + 4);
        if (li > 0) {
          ctx.globalAlpha = a * 0.7; ctx.fillStyle = '#f6d28b';
          for (const w of b.wins) ctx.fillRect(x + w[0] * bw, gy - bh + w[1] * bh, bw * 0.08, bh * 0.05);
          ctx.fillStyle = layer.color;
        }
      }
    });
    // Street with perspective lines
    ground(a, '#2a2f2c');
    ctx.globalAlpha = a * 0.25; ctx.strokeStyle = '#f6d28b'; ctx.lineWidth = 1.5;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath(); ctx.moveTo(W * 0.5, gy + 2);
      ctx.lineTo(W * 0.5 + i * W * 0.35, H); ctx.stroke();
    }
  }

  // ---------- Chapter 3: pond with ducks ----------
  function drawDuck(x, yy, s, dir, a) {
    ctx.save(); ctx.globalAlpha = a; ctx.translate(x, yy); ctx.scale(dir * s, s);
    ctx.fillStyle = '#f7f3e8';
    ctx.beginPath(); ctx.ellipse(0, 0, 16, 8, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-13, -2); ctx.lineTo(-23, -9); ctx.lineTo(-18, 3); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(12, -9, 7, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e9a25a';
    ctx.beginPath(); ctx.moveTo(17, -10); ctx.lineTo(26, -8); ctx.lineTo(17, -6); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawPond(a) {
    bg(a, '#e9b98a', '#f6e4c4');
    treeLayer(trees[0], a * 0.7, '#4f6b3e', H * 0.62, 0);
    waterBand(a, '#4b8f8a', '#1c4b4f');
    // lily pads
    ctx.fillStyle = 'rgba(140,200,130,0.35)';
    for (let i = 0; i < 7; i++) {
      const x = (((i * 0.163 + p * 0.25 * (i % 2 ? 1 : -1)) % 1) + 1) % 1 * W;
      const yy = H * (0.66 + 0.06 * ((i * 37) % 10) / 10);
      ctx.globalAlpha = a; ctx.beginPath(); ctx.ellipse(x, yy, 18, 6, 0, 0, TAU); ctx.fill();
    }
    const sz = clamp(W / 1200, 0.7, 1.2);
    for (const d of ducks) {
      const f = (((d.base + d.dir * (p * d.speed * 14 + time * 0.01)) % 1) + 1) % 1;
      const x = f * (W + 120) - 60;
      drawDuck(x, H * d.y + Math.sin(time * 2 + d.ph) * 2, d.s * sz, d.dir, a);
    }
    ground(a, '#3f5e36');
  }

  // ---------- Chapter 4: aurora ----------
  function drawAurora(a) {
    bg(a, '#060b14', '#0c1c2a');
    starfield(a, 0.05);
    for (let b = 0; b < 3; b++) {
      const yBase = H * (0.26 + b * 0.09) + p * H * 0.15 * (b % 2 ? 1 : -1);
      const col = b % 2 ? '95,211,166' : '127,200,248';
      ctx.beginPath(); ctx.moveTo(0, H * 0.7);
      for (let x = 0; x <= W; x += 16) {
        const yy = yBase + Math.sin(x * 0.0035 + time * 0.4 + b) * 40 + Math.sin(x * 0.011 - time * 0.6 + b * 2) * 14;
        ctx.lineTo(x, yy);
      }
      ctx.lineTo(W, H * 0.7); ctx.closePath();
      const g = ctx.createLinearGradient(0, yBase - 80, 0, yBase + 150);
      g.addColorStop(0, `rgba(${col},0)`);
      g.addColorStop(0.45, `rgba(${col},0.16)`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = a; ctx.fillStyle = g; ctx.fill();
    }
    treeLayer(trees[1], a * 0.8, '#0d2a20', groundY() + H * 0.01, 0);
    ground(a, '#0f2a1e');
  }

  // ---------- Chapter 5: lake, trees, swans ----------
  function drawSwan(x, yy, s, dir, a) {
    ctx.save(); ctx.globalAlpha = a * 0.25; ctx.fillStyle = '#f7f5ef';
    ctx.beginPath(); ctx.ellipse(x, yy + 10 * s, 20 * s, 4 * s, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = a;
    ctx.translate(x, yy); ctx.scale(dir * s, s);
    ctx.fillStyle = '#f7f5ef';
    ctx.beginPath(); ctx.ellipse(0, 0, 22, 9, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#f7f5ef'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(14, -3); ctx.quadraticCurveTo(20, -22, 16, -24); ctx.stroke();
    ctx.fillStyle = '#f7f5ef'; ctx.beginPath(); ctx.arc(17, -26, 4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e9a25a'; ctx.beginPath(); ctx.moveTo(20, -27); ctx.lineTo(27, -25); ctx.lineTo(20, -23); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawNature(a) {
    bg(a, '#4f7f86', '#f2c792');
    const sunX = W * 0.3, sunY = H * 0.5;
    const sg = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, H * 0.4);
    sg.addColorStop(0, 'rgba(255,230,180,0.65)'); sg.addColorStop(1, 'rgba(255,230,180,0)');
    ctx.globalAlpha = a; ctx.fillStyle = sg;
    ctx.beginPath(); ctx.arc(sunX, sunY, H * 0.4, 0, TAU); ctx.fill();
    treeLayer(trees[0], a * 0.7, '#2f5540', H * 0.62, 0);
    treeLayer(trees[1], a * 0.85, '#1f4232', H * 0.64, 0);
    waterBand(a, '#8cc3c4', '#2b6a70');
    for (const s of swans) {
      const f = (((s.base + s.dir * (time * s.speed + p * 0.25)) % 1) + 1) % 1;
      const x = f * (W + 160) - 80;
      drawSwan(x, H * s.y + Math.sin(time * 1.3 + s.ph) * 1.5, s.s * clamp(W / 1200, 0.7, 1.2), s.dir, a);
    }
    treeLayer(trees[2], a * 0.95, '#14301f', groundY() + H * 0.02, 0);
    ground(a, '#3f5e36');
  }

  // ---------- Boy with headphones ----------
  function drawBench(x, gy, s, a) {
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#7a4e2d';
    ctx.fillRect(x - 34 * s, gy - 22 * s, 84 * s, 6 * s);
    ctx.fillRect(x - 28 * s, gy - 16 * s, 5 * s, 16 * s);
    ctx.fillRect(x + 40 * s, gy - 16 * s, 5 * s, 16 * s);
    ctx.fillRect(x - 34 * s, gy - 30 * s, 84 * s, 5 * s);
    ctx.restore();
  }

  function drawBoy(x, gy, a, sit, speed) {
    const s = clamp(H / 820, 0.75, 1.35);
    const L = 46 * s, T = 44 * s, R = 12 * s, A = 34 * s;
    const amp = 1 - sit;
    const sw = Math.sin(phase) * amp;
    const bob = Math.abs(Math.sin(phase * 2)) * 2 * s * amp;
    const hx = x + Math.sin(phase) * 2 * s * amp;
    const hy = lerp(gy - L, gy - L * 0.5, sit) - bob;

    ctx.save();
    ctx.globalAlpha = a;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (sit > 0.02) drawBench(x, gy, s, a * sit);
    ctx.globalAlpha = a;

    // far leg
    drawLeg(hx, hy, L, -sw, sit, s, '#1f2a33', a);

    // torso (hoodie)
    const shX = hx + lerp(0, 8 * s, sit);
    const shY = hy - T * lerp(1, 0.92, sit);
    ctx.strokeStyle = '#3d8f7a'; ctx.lineWidth = 17 * s;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(shX, shY); ctx.stroke();

    // far arm
    drawArm(shX, shY, A, -sw, sit, s, '#2f7a68');

    // head
    const headY = shY - R - 4 * s;
    ctx.fillStyle = '#d9a77c';
    ctx.beginPath(); ctx.arc(shX + 2 * s, headY, R, 0, TAU); ctx.fill();
    ctx.fillStyle = '#1d1a17';
    ctx.beginPath(); ctx.arc(shX + 2 * s, headY, R + 0.5 * s, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();

    // headphones
    ctx.strokeStyle = '#f4a261'; ctx.lineWidth = 3.2 * s;
    ctx.beginPath(); ctx.arc(shX + 2 * s, headY - 1 * s, R + 3 * s, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.fillStyle = '#f4a261';
    const pulse = 1 + Math.sin(time * 6) * 0.03 * (1 - sit * 0.5);
    ctx.fillRect(shX + 2 * s - R - 5 * s, headY - 2 * s, 5 * s * pulse, 10 * s);
    ctx.fillRect(shX + 2 * s + R, headY - 2 * s, 5 * s * pulse, 10 * s);

    // near arm, near leg
    drawArm(shX, shY, A, sw, sit, s, '#3d8f7a');
    drawLeg(hx, hy, L, sw, sit, s, '#2c3b46', a);

    ctx.restore();
  }

  function drawLeg(hx, hy, L, swing, sit, s, color, a) {
    const kneeStand = [hx + swing * L * 0.5, hy + L * 0.5];
    const kneeSit = [hx + L * 0.6, hy];
    const kx = lerp(kneeStand[0], kneeSit[0], sit), ky = lerp(kneeStand[1], kneeSit[1], sit);
    const fx = kx + lerp(-swing * L * 0.4, 0, sit), fy = ky + L * 0.5;
    ctx.strokeStyle = color; ctx.lineWidth = 9 * s;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
    ctx.fillStyle = '#f2efe6';
    ctx.fillRect(fx - 2 * s, fy - 2 * s, 12 * s, 5 * s);
  }

  function drawArm(shX, shY, A, swing, sit, s, color) {
    const sx = shX, sy = shY + 6 * s;
    const ex = lerp(sx + swing * A * 0.5, sx + A * 0.25, sit), ey = lerp(sy + A * 0.5, sy + A * 0.4, sit);
    const hx2 = lerp(ex + swing * A * 0.4, ex + A * 0.35, sit), hy2 = lerp(ey + A * 0.5, ey + A * 0.1, sit);
    ctx.strokeStyle = color; ctx.lineWidth = 7 * s;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.lineTo(hx2, hy2); ctx.stroke();
  }

  // ---------- chapters and scroll mapping ----------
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
    else drawNature(a);
  }

  // ---------- adaptive quality: keep 60 fps ----------
  function monitor(ms) {
    if (ms > 100) return; // tab switch or stall, ignore
    acc += ms; cnt++;
    if (cnt >= 60) {
      const avg = acc / cnt;
      if (avg > 17 && quality > 0.5) { quality = Math.max(0.5, quality - 0.25); resize(); }
      acc = 0; cnt = 0;
    }
  }

  // ---------- main loop ----------
  function frame(now) {
    const raw = now - last;
    last = now;
    dt = Math.min(0.05, raw / 1000);
    if (!reduce) { time += dt; monitor(raw); }

    y += (targetY - y) * (1 - Math.exp(-dt * 9));
    p = clamp(y / docMax);
    vel = dt > 0 ? (y - lastY) / dt : 0;
    lastY = y;
    const speed = clamp(Math.abs(vel) / (H * 1.2));
    if (!reduce) phase += dt * (2.4 + 9 * speed);

    ctx.clearRect(0, 0, W, H);
    const st = chapterAt(y);
    if (st.t > 0) { drawChapter(st.i, 1 - st.t); drawChapter(st.i + 1, st.t); }
    else drawChapter(st.i, 1);

    const boyA = smooth(anchors[1] - H * 0.35, anchors[1] - H * 0.05, y);
    if (boyA > 0.01) {
      const sit = smooth(anchors[4] + (anchors[5] - anchors[4]) * 0.55, anchors[5] - H * 0.05, y);
      drawBoy(W * 0.42, groundY(), boyA, sit, speed);
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  window.addEventListener('scroll', () => { targetY = window.scrollY; }, { passive: true });
  window.addEventListener('load', computeAnchors);

  targetY = window.scrollY; y = targetY; lastY = y;
  resize();
  requestAnimationFrame(frame);
})();
