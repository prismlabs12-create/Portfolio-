/* Motion components: image accordion, particle portrait. Venom button is CSS + SVG filter. */
(function () {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Image accordion ----------
  document.querySelectorAll('[data-accordion]').forEach((root) => {
    const panels = root.querySelectorAll('.acc-panel');
    const activate = (p) => {
      panels.forEach((x) => x.classList.toggle('active', x === p));
    };
    panels.forEach((p) => {
      p.addEventListener('mouseenter', () => { if (window.matchMedia('(hover: hover)').matches) activate(p); });
      p.addEventListener('click', () => activate(p));
      p.setAttribute('tabindex', '0');
      p.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(p); } });
    });
    activate(panels[0]);
  });

  // ---------- Particle portrait ----------
  // Uses assets/portrait.jpg if present. Otherwise draws the initials "SB" and builds particles from that.
  document.querySelectorAll('[data-particle-portrait]').forEach((wrap) => {
    const canvas = wrap.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const src = wrap.dataset.src;
    let particles = [];
    let W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
    const mouse = { x: -9999, y: -9999, active: false };

    function buildTargets(img) {
      // Draw the source into an offscreen canvas sized to the wrap, then sample pixels.
      const off = document.createElement('canvas');
      off.width = W; off.height = H;
      const o = off.getContext('2d');
      if (img) {
        const ratio = Math.max(W / img.width, H / img.height) * 0.92;
        const iw = img.width * ratio, ih = img.height * ratio;
        o.drawImage(img, (W - iw) / 2, (H - ih) / 2, iw, ih);
      } else {
        o.fillStyle = '#fff';
        o.textAlign = 'center';
        o.textBaseline = 'middle';
        o.font = `800 ${Math.min(W, H) * 0.55}px Inter, "Segoe UI", system-ui, sans-serif`;
        o.fillText('SB', W / 2, H / 2);
      }
      const data = o.getImageData(0, 0, W, H).data;
      const step = Math.max(4, Math.round(Math.min(W, H) / 85));
      const out = [];
      for (let y = 0; y < H; y += step) {
        for (let x = 0; x < W; x += step) {
          const i = (y * W + x) * 4;
          const a = data[i + 3];
          const lum = (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11);
          if (a > 120 && lum > 40) {
            out.push({ x, y, r: data[i], g: data[i + 1], b: data[i + 2], lum });
          }
        }
      }
      return out;
    }

    function init(img) {
      const rect = wrap.getBoundingClientRect();
      W = Math.max(1, Math.floor(rect.width));
      H = Math.max(1, Math.floor(rect.height));
      canvas.width = W * dpr; canvas.height = H * dpr;
      canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const targets = buildTargets(img);
      particles = targets.map((t) => ({
        x: Math.random() * W, y: Math.random() * H,
        tx: t.x, ty: t.y,
        r: t.r, g: t.g, b: t.b,
        vx: 0, vy: 0,
        size: 1 + Math.random() * 1.2,
      }));
    }

    let rafId = null;
    function frame() {
      ctx.clearRect(0, 0, W, H);
      const radius = 90;
      for (const p of particles) {
        // spring towards target
        p.vx += (p.tx - p.x) * 0.06;
        p.vy += (p.ty - p.y) * 0.06;
        // mouse repulsion
        if (mouse.active) {
          const dx = p.x - mouse.x, dy = p.y - mouse.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < radius * radius) {
            const d = Math.sqrt(d2) || 1;
            const force = (radius - d) / radius * 3.2;
            p.vx += (dx / d) * force;
            p.vy += (dy / d) * force;
          }
        }
        p.vx *= 0.82; p.vy *= 0.82;
        p.x += p.vx; p.y += p.vy;

        ctx.fillStyle = `rgba(${p.r},${p.g},${p.b},0.95)`;
        ctx.fillRect(p.x, p.y, p.size, p.size);
      }
      if (!reduceMotion) rafId = requestAnimationFrame(frame);
    }

    // Load photo if provided, else fall back to initials.
    let sourceImg = null;
    function start(img) {
      sourceImg = img;
      cancelAnimationFrame(rafId);
      init(img);
      frame();
    }
    if (src) {
      const img = new Image();
      img.onload = () => start(img);
      img.onerror = () => start(null);
      img.src = src;
    } else {
      start(null);
    }

    wrap.addEventListener('mousemove', (e) => {
      const r = wrap.getBoundingClientRect();
      mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; mouse.active = true;
    });
    wrap.addEventListener('mouseleave', () => { mouse.active = false; });

    let resizeTimer;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => start(sourceImg), 200);
    });
  });
})();
