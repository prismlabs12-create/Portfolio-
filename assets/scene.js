/* Scroll world. One fixed canvas behind the page, drawn in code.
   Five chapters follow the sections: orbit (top), night city (about), reflecting basin (projects),
   aurora (skills), terrace (contact). A man with headphones walks through them with a real gait,
   then sits with a laptop at the end, beside a white robot dog.
   Backgrounds are rendered once per resize; each frame is a few drawImage calls and simple paths. */
(function () {
  const canvas = document.getElementById('scene');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TAU = Math.PI * 2;
  const LIME = '200,245,96';
  const FOREST = '47,107,80';
  const INK = '238,243,239';

  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);

  let W = 0, H = 0, dpr = 1, quality = 1;
  let targetY = 0, y = 0, lastY = 0, docMax = 1;
  let anchors = [0, 1, 2, 3, 4, 5];
  let time = 0, phase = 0, last = performance.now();
  let acc = 0, cnt = 0, rippleTimer = 0;
  let bgs = [], skyFar = null, skyNear = null, aurora = null, ripples = [];

  const groundY = () => H * 0.8;
  // The boy is smaller on phones so he crosses the copy without hiding it.
  const unitL = () => (W >= 860 ? clamp(H * 0.08, 30, 76) : clamp(H * 0.055, 26, 46));
  const wide = () => W >= 860;
  const planet = () => (wide()
    ? { x: W * 0.72, y: H * 0.46, r: Math.min(W * 0.3, H * 0.3) }
    : { x: W * 0.5, y: H * 0.9, r: Math.min(W * 0.3, H * 0.2) });

  // ---------- offscreen canvases (built on resize) ----------
  function canvasOf(w, h, scale) {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * scale);
    c.height = Math.ceil(h * scale);
    const g = c.getContext('2d');
    g.setTransform(scale, 0, 0, scale, 0, 0);
    return { c, g };
  }

  function stars(g, n, maxY) {
    for (let k = 0; k < n; k++) {
      g.fillStyle = `rgba(${INK},${rand(0.1, 0.5).toFixed(2)})`;
      g.beginPath(); g.arc(rand(0, W), rand(0, maxY), rand(0.4, 1.1), 0, TAU); g.fill();
    }
  }

  // Skyline strip: buildings stand on the horizon and never extend below it,
  // so the same strip can be mirrored for the water reflection.
  function buildSkyline(near) {
    const base = groundY();
    const w = Math.ceil(W * 2.2);
    const { c, g } = canvasOf(w, base, Math.min(dpr, 1.5));
    let x = 0;
    while (x < w) {
      const bw = rand(26, 70) * (near ? 1.2 : 0.9);
      const bh = rand(0.12, near ? 0.5 : 0.34) * H;
      const top = base - bh;
      g.fillStyle = near ? '#06140e' : '#0c2219';
      g.fillRect(x, top, bw, bh);
      g.fillStyle = `rgba(${LIME},${near ? 0.5 : 0.22})`;
      for (let wy = top + 10; wy < base - 8; wy += 11) {
        for (let wx = x + 6; wx < x + bw - 6; wx += 8) {
          if (Math.random() < 0.13) g.fillRect(wx, wy, 2, 3);
        }
      }
      if (Math.random() < 0.25) g.fillRect(x + bw / 2, top - 0.1 * H, 1, 0.1 * H);
      x += bw + rand(3, 14);
    }
    return { c, w, h: base };
  }

  function buildAurora() {
    const aw = Math.ceil(W * 2), ah = Math.ceil(H * 0.5);
    const { c, g } = canvasOf(aw, ah, Math.min(dpr, 1.5));
    const bands = [
      { col: LIME, y: 0.3, amp: 0.12, ph: 0 },
      { col: FOREST, y: 0.22, amp: 0.1, ph: 1.7 },
      { col: LIME, y: 0.4, amp: 0.08, ph: 3.1 },
    ];
    for (const b of bands) {
      for (const [wd, al] of [[70, 0.03], [38, 0.05], [16, 0.09]]) {
        g.strokeStyle = `rgba(${b.col},${al})`;
        g.lineWidth = wd; g.lineCap = 'round';
        g.beginPath();
        for (let x = 0; x <= aw; x += 12) {
          const yy = ah * b.y + Math.sin(x * 0.0045 + b.ph) * ah * b.amp + Math.sin(x * 0.0013 + b.ph * 2) * ah * 0.05;
          if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
        }
        g.stroke();
      }
    }
    return { c, w: aw, h: ah };
  }

  // Each chapter's static backdrop: gradients, contour lines, stars and horizon light.
  function buildBg(i) {
    const base = groundY();
    const { c, g } = canvasOf(W, H, Math.min(dpr, 1.5));
    const vgrad = (stops) => {
      const gr = g.createLinearGradient(0, 0, 0, H);
      stops.forEach(([o, col]) => gr.addColorStop(o, col));
      return gr;
    };
    const b = base / H;
    if (i === 0) {
      g.fillStyle = vgrad([[0, '#030605'], [0.55, '#09150f'], [1, '#050b08']]);
      g.fillRect(0, 0, W, H);
      const p = planet();
      // topographic contour lines around the planet
      for (let k = 1; k <= 12; k++) {
        g.beginPath();
        for (let s = 0; s <= 96; s++) {
          const th = (s / 96) * TAU;
          const r = p.r * (1.15 + 0.09 * k) * (1 + 0.035 * Math.sin(3 * th + k * 0.7) + 0.025 * Math.sin(5 * th - k * 0.45));
          const px = p.x + r * Math.cos(th), py = p.y + r * Math.sin(th) * 0.8;
          if (s === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.closePath();
        g.strokeStyle = `rgba(${LIME},${k % 4 === 0 ? 0.11 : 0.05})`;
        g.lineWidth = 1; g.stroke();
      }
      stars(g, 120, H);
    } else if (i === 1) {
      g.fillStyle = vgrad([[0, '#030706'], [b, '#0b1c15'], [1, '#050c09']]);
      g.fillRect(0, 0, W, H);
      const glow = g.createRadialGradient(W * 0.5, base, 0, W * 0.5, base, W * 0.8);
      glow.addColorStop(0, `rgba(${LIME},0.16)`);
      glow.addColorStop(1, `rgba(${LIME},0)`);
      g.fillStyle = glow; g.fillRect(0, 0, W, H);
      stars(g, 50, base * 0.8);
      g.fillStyle = `rgba(${LIME},0.5)`; g.fillRect(0, base, W, 1);
    } else if (i === 2) {
      g.fillStyle = vgrad([[0, '#030706'], [b, '#0a1711'], [b, '#0b2119'], [1, '#030806']]);
      g.fillRect(0, 0, W, H);
      stars(g, 60, base * 0.8);
      g.fillStyle = `rgba(${LIME},0.5)`; g.fillRect(0, base, W, 1);
    } else if (i === 3) {
      g.fillStyle = vgrad([[0, '#020504'], [b, '#08130e'], [1, '#050b08']]);
      g.fillRect(0, 0, W, H);
      stars(g, 90, base * 0.7);
    } else {
      g.fillStyle = vgrad([[0, '#030605'], [b, '#07110d'], [b, '#0a1d15'], [1, '#040b08']]);
      g.fillRect(0, 0, W, H);
      g.fillStyle = `rgba(${LIME},0.35)`; g.fillRect(0, base, W, 1);
    }
    return { c };
  }

  // ---------- anchors ----------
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
    skyFar = buildSkyline(false);
    skyNear = buildSkyline(true);
    aurora = buildAurora();
    bgs = [0, 1, 2, 3, 4].map(buildBg);
    computeAnchors();
  }

  // ---------- drawing helpers ----------
  function glow(x, yy, r, rgb, al) {
    const g = ctx.createRadialGradient(x, yy, 0, x, yy, r);
    g.addColorStop(0, `rgba(${rgb},${al})`);
    g.addColorStop(0.4, `rgba(${rgb},${al * 0.35})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, yy, r, 0, TAU); ctx.fill();
  }

  // Tiles a strip horizontally, moving by x0 pixels.
  function drawStrip(s, x0, a) {
    if (!s || a <= 0.01) return;
    ctx.globalAlpha = a;
    const sw = s.w;
    for (let x = -(((x0 % sw) + sw) % sw); x < W; x += sw) ctx.drawImage(s.c, x, 0, sw, s.h);
  }

  // ---------- chapters ----------
  function drawOrbit(a) {
    const p = planet();
    const rot = reduce ? 0 : time * 0.09;
    ctx.globalAlpha = a;
    glow(p.x, p.y, p.r * 1.35, LIME, 0.07);
    ctx.strokeStyle = `rgba(${LIME},0.42)`; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.stroke();
    ctx.strokeStyle = `rgba(${LIME},0.16)`; ctx.lineWidth = 1;
    for (let k = -4; k <= 4; k++) {
      const f = k / 5;
      const rx = p.r * Math.sqrt(1 - f * f);
      ctx.beginPath(); ctx.ellipse(p.x, p.y + p.r * f, rx, rx * 0.22, 0, 0, TAU); ctx.stroke();
    }
    for (let m = 0; m < 10; m++) {
      const th = (m * Math.PI) / 10 + rot;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * Math.abs(Math.cos(th)), p.r, 0, 0, TAU); ctx.stroke();
    }
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(-0.32);
    ctx.strokeStyle = `rgba(${LIME},0.3)`;
    ctx.beginPath(); ctx.ellipse(0, 0, p.r * 1.6, p.r * 0.42, 0, 0, TAU); ctx.stroke();
    const an = reduce ? 0 : time * 0.35;
    ctx.fillStyle = `rgb(${LIME})`;
    ctx.beginPath(); ctx.arc(Math.cos(an) * p.r * 1.6, Math.sin(an) * p.r * 0.42, 3, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawCity(a) {
    drawStrip(skyFar, y * 0.22, 0.85 * a);
    drawStrip(skyNear, y * 0.5, a);
    ctx.globalAlpha = a;
    ctx.fillStyle = `rgba(${LIME},0.55)`;
    const off = (y * 1.2) % 64;
    for (let x = -off; x < W; x += 64) ctx.fillRect(x, H * 0.93, 28, 2);
    ctx.globalAlpha = 1;
  }

  function drawBasin(a) {
    const base = groundY();
    drawStrip(skyFar, y * 0.22, 0.6 * a);
    drawStrip(skyNear, y * 0.5, 0.9 * a);
    // mirrored skyline in the water
    ctx.save();
    ctx.beginPath(); ctx.rect(0, base, W, H - base); ctx.clip();
    ctx.translate(0, base); ctx.scale(1, -0.55); ctx.translate(0, -base);
    drawStrip(skyNear, y * 0.5, 0.3 * a);
    ctx.restore();
    for (const r of ripples) {
      const k = r.t / 2.4;
      const rx = lerp(4, W * 0.1, k);
      ctx.strokeStyle = `rgba(${LIME},${((1 - k) * 0.35 * a).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(r.x, r.y, rx, rx * 0.2, 0, 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawAurora(a) {
    drawStrip(skyFar, y * 0.15, 0.5 * a);
    const ox = -((time * 16) % aurora.w);
    ctx.globalAlpha = a;
    ctx.drawImage(aurora.c, ox, 0, aurora.w, aurora.h);
    ctx.drawImage(aurora.c, ox + aurora.w, 0, aurora.w, aurora.h);
    ctx.globalAlpha = 1;
  }

  // Perspective floor grid for the terrace where the boy sits.
  function drawTerrace(a) {
    const base = groundY(), vx = W / 2;
    ctx.globalAlpha = a;
    ctx.strokeStyle = `rgba(${LIME},0.12)`; ctx.lineWidth = 1;
    for (let k = -10; k <= 10; k++) {
      ctx.beginPath(); ctx.moveTo(vx, base); ctx.lineTo(vx + k * W * 0.16, H); ctx.stroke();
    }
    const off = (y * 0.004) % 1;
    for (let r = 0; r < 10; r++) {
      const f = (r + off) / 9;
      const yy = base + (H - base) * f * f;
      ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawChapter(i, a) {
    if (a <= 0.01) return;
    ctx.globalAlpha = a;
    ctx.drawImage(bgs[i].c, 0, 0, W, H);
    ctx.globalAlpha = 1;
    if (i === 0) drawOrbit(a);
    else if (i === 1) drawCity(a);
    else if (i === 2) drawBasin(a);
    else if (i === 3) drawAurora(a);
    else drawTerrace(a);
  }

  // Blend the last 20% of each chapter into the next.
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

  // ---------- the boy: two-bone legs, arms in counter-phase, seated pose blended in ----------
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
    ctx.fillStyle = '#2a3832';
    ctx.beginPath(); ctx.ellipse(pt[0] + 0.2 * L, pt[1] + 0.1 * L, 0.27 * L, 0.04 * L, 0, 0, TAU); ctx.fill();
  }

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
    ctx.fillStyle = '#14110d';
    ctx.beginPath(); ctx.arc(hx - r * 0.04, hy - r * 0.02, r * 1.05, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e9b899';
    ctx.beginPath(); ctx.arc(hx, hy, r, 0, TAU); ctx.fill();
    ctx.fillStyle = '#14110d';
    ctx.beginPath(); ctx.arc(hx, hy, r * 1.02, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
    ctx.beginPath(); ctx.ellipse(hx - r * 0.1, hy - r * 0.44, r * 0.82, r * 0.3, -0.12, 0, TAU); ctx.fill();
    const ey = hy + r * 0.06 + sit * r * 0.14;
    ctx.fillStyle = '#14110d';
    ctx.beginPath(); ctx.arc(hx + r * 0.36, ey, r * 0.11, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#7a4a3a'; ctx.lineWidth = Math.max(1.2, r * 0.07);
    ctx.beginPath(); ctx.arc(hx + r * 0.28, hy + r * 0.3, r * 0.18, 0.15 * Math.PI, 0.6 * Math.PI); ctx.stroke();
    // headphones in lime
    glow(hx, hy, r * 2.4, LIME, 0.1 + 0.06 * pulse);
    ctx.strokeStyle = `rgb(${LIME})`; ctx.lineWidth = Math.max(2, r * 0.2);
    ctx.beginPath(); ctx.arc(hx, hy - r * 0.05, r * 1.2, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.fillStyle = `rgb(${LIME})`;
    for (const sg of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(hx + sg * r * 1.12, hy + r * 0.22, r * 0.3, r * 0.44, 0, 0, TAU); ctx.fill();
    }
  }

  function drawLaptop(hip, L, sit) {
    const lx = hip[0] + 0.78 * L, ly = hip[1] - 0.14 * L;
    ctx.save();
    ctx.globalAlpha *= sit;
    ctx.translate(lx, ly); ctx.rotate(-0.16);
    ctx.fillStyle = '#d4ddd8';
    rr(-0.52 * L, -0.66 * L, 1.04 * L, 0.64 * L, 0.07 * L); ctx.fill();
    ctx.fillStyle = `rgb(${LIME})`;
    ctx.beginPath(); ctx.arc(0, -0.34 * L, 0.07 * L, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8fa39b';
    rr(-0.6 * L, -0.02 * L, 1.2 * L, 0.09 * L, 0.04 * L); ctx.fill();
    ctx.restore();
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

    seg(hip, legs[0].kn, 0.42 * L, '#17303a');
    seg(legs[0].kn, legs[0].an, 0.36 * L, '#17303a');
    shoe(legs[0].an, L, '#b9c6bf');
    seg(sh, arms[0].el, 0.3 * L, '#1a5c48');
    seg(arms[0].el, arms[0].hd, 0.27 * L, '#1a5c48');
    circle(arms[0].hd, 0.15 * L, '#d9a583');

    seg(hip, sh, 0.84 * L, '#1f7a5c');
    circle(hip, 0.42 * L, '#17242c');

    drawHead(hd, hr, sit, pulse);

    if (sit > 0.02) drawLaptop(hip, L, sit);

    seg(hip, legs[1].kn, 0.42 * L, '#22384a');
    seg(legs[1].kn, legs[1].an, 0.36 * L, '#22384a');
    shoe(legs[1].an, L, '#e9efe9');
    seg(sh, arms[1].el, 0.3 * L, '#2a8f6c');
    seg(arms[1].el, arms[1].hd, 0.27 * L, '#2a8f6c');
    circle(arms[1].hd, 0.15 * L, '#e9b899');
    ctx.restore();
  }

  // White robot dog with a lime visor, facing the boy. Breathes slightly while it waits.
  function drawRobotDog(x, a, L, gy) {
    const s = L * 0.6;
    const bob = reduce ? 0 : Math.sin(time * 2.2) * 0.025 * s;
    const bodyY = gy - 1.0 * s + bob;
    const white = '#eef3ef', shade = '#c5d1ca';
    ctx.save();
    ctx.globalAlpha = a;
    ctx.lineCap = 'round';
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(x, gy, 1.7 * s, 0.2 * s, 0, 0, TAU); ctx.fill();
    for (const lx of [-0.95, -0.5, 0.5, 0.95]) {
      const top = [x + lx * s, bodyY + 0.2 * s];
      const knee = [x + (lx + (lx < 0 ? -0.12 : 0.12)) * s, gy - 0.5 * s];
      const foot = [x + lx * s, gy - 0.02 * s];
      seg(top, knee, 0.16 * s, shade);
      seg(knee, foot, 0.14 * s, shade);
      circle(knee, 0.07 * s, '#0b1410');
    }
    ctx.fillStyle = white;
    rr(x - 1.15 * s, bodyY - 0.5 * s, 2.3 * s, 0.7 * s, 0.3 * s); ctx.fill();
    ctx.fillStyle = shade;
    rr(x - 1.1 * s, bodyY + 0.05 * s, 2.2 * s, 0.15 * s, 0.08 * s); ctx.fill();
    seg([x + 1.15 * s, bodyY - 0.35 * s], [x + 1.55 * s, bodyY - 0.7 * s], 0.1 * s, white);
    ctx.fillStyle = white;
    rr(x - 2.0 * s, bodyY - 0.95 * s, 1.2 * s, 0.85 * s, 0.3 * s); ctx.fill();
    rr(x - 2.35 * s, bodyY - 0.55 * s, 0.5 * s, 0.4 * s, 0.15 * s); ctx.fill();
    seg([x - 1.4 * s, bodyY - 0.95 * s], [x - 1.5 * s, bodyY - 1.35 * s], 0.05 * s, white);
    circle([x - 1.5 * s, bodyY - 1.38 * s], 0.07 * s, `rgb(${LIME})`);
    glow(x - 1.5 * s, bodyY - 0.62 * s, 0.9 * s, LIME, 0.22);
    ctx.fillStyle = `rgb(${LIME})`;
    rr(x - 1.9 * s, bodyY - 0.7 * s, 0.7 * s, 0.18 * s, 0.09 * s); ctx.fill();
    ctx.restore();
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

  function updateFx(d) {
    rippleTimer -= d;
    if (rippleTimer <= 0) {
      ripples.push({ x: rand(0.1, 0.9) * W, y: rand(0.84, 0.95) * H, t: 0 });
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
      // The contact section ends at the page bottom, which can sit above its top edge, so the
      // seating ramp finishes before the last screen of scrolling rather than after the anchor.
      const sit = smooth(anchors[4] - H * 1.0, anchors[4] - H * 0.25, y);
      const L = unitL();
      const x = W * (wide() ? 0.4 : 0.36);
      const pulse = reduce ? 0.5 : 0.5 + 0.5 * Math.sin(time * 5);
      if (sit > 0.45) {
        drawRobotDog(x + 2.5 * L, boyA * smooth(0.45, 0.85, sit), L, lerp(groundY(), H * 0.97, sit));
      }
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
  resize();
  requestAnimationFrame(frame);
})();
