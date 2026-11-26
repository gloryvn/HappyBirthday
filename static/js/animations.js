/* Hiệu ứng lãng mạn nhẹ nhàng: cánh hoa ép, trái tim tối giản, bụi vàng champagne & gõ chữ */
const $ = s => document.querySelector(s);
const FX = (() => {
  const cv = $('#fx'), c = cv.getContext('2d');
  const D = Math.min(devicePixelRatio || 1, innerWidth < 760 ? 1.5 : 2);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W, H, P = [], run = false, last = 0, fw = null;
  const R = (a, b) => a + Math.random() * (b - a);
  const PALETTE = ['#d99ca9', '#c7798b', '#e5c19a', '#f0cfd6', '#b88a5e', '#a34358'];
  const col = () => PALETTE[Math.random() * PALETTE.length | 0];

  const rs = () => {
    const w = innerWidth, h = innerHeight;
    if (w === W && h === H) return;
    W = w; H = h; cv.width = W * D; cv.height = H * D;
    c.setTransform(D, 0, 0, D, 0, 0);
  };
  addEventListener('resize', rs); rs();

  function add(p) {
    if (reduceMotion) return;
    if (P.length > (W < 760 ? 220 : 320)) return;
    P.push(p);
    if (!run) { run = true; last = performance.now(); requestAnimationFrame(tick); }
  }

  function drawHeart(ctx, size) {
    const s = size * 0.45;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.7);
    ctx.bezierCurveTo(-s * 1.15, -s * 0.05, -s * 0.85, -s * 1.15, 0, -s * 0.42);
    ctx.bezierCurveTo(s * 0.85, -s * 1.15, s * 1.15, -s * 0.05, 0, s * 0.7);
    ctx.closePath();
    ctx.fill();
  }

  function tick(t) {
    const dt = Math.min((t - last) / 16.7, 3);
    last = t;
    c.clearRect(0, 0, W, H);
    P = P.filter(p => {
      if ((p.l -= dt) <= 0) return false;
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += p.vr * dt;
      c.save();
      c.globalAlpha = Math.min(0.88, p.l / 24);
      c.translate(p.x, p.y);
      c.rotate(p.r);
      c.fillStyle = p.c;

      if (p.k === 'h') {
        drawHeart(c, p.s);
      } else if (p.k === 's') {
        c.beginPath();
        c.arc(0, 0, p.s * 0.24, 0, 6.283);
        c.fill();
      } else if (p.k === 'd') {
        c.beginPath();
        c.arc(0, 0, p.s * 0.28, 0, 6.283);
        c.fill();
        c.globalAlpha *= 0.28;
        c.beginPath();
        c.arc(0, 0, p.s * 0.9, 0, 6.283);
        c.fill();
      } else {
        /* Cánh hoa hồng ép rơi nhẹ thay cho giấy vuông cứng */
        c.beginPath();
        c.ellipse(0, 0, p.s * 0.52, p.s * 0.28, 0, 0, 6.283);
        c.fill();
      }
      c.restore();
      return true;
    });
    P.length ? requestAnimationFrame(tick) : (run = false, c.clearRect(0, 0, W, H));
  }

  const burst = (x, y, n = 10, k = 's', sp = 4.5) => {
    for (let i = 0; i < n; i++) {
      const a = R(0, 6.283), v = R(0.8, sp);
      add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.2, g: .085, r: R(0, 6), vr: R(-.14, .14), s: R(5.5, 11), l: R(42, 86), c: col(), k });
    }
  };
  const confetti = (n = 54) => {
    for (let i = 0; i < n; i++) {
      add({ x: R(0, W), y: -12, vx: R(-1.2, 1.2), vy: R(0.9, 3.2), g: .024, r: R(0, 6), vr: R(-.1, .1), s: R(7, 12), l: R(115, 210), c: col(), k: 'c' });
    }
  };
  const fireworks = (ms = 3200) => {
    clear();
    const f = () => burst(R(W * .18, W * .82), R(H * .14, H * .48), 26, 'd', 5.8);
    f();
    fw = setInterval(f, 520);
    setTimeout(() => clearInterval(fw), ms);
  };
  const clear = () => { clearInterval(fw); P = []; };
  const type = (el, t, ms = 45) => new Promise(r => {
    el.textContent = '';
    let i = 0;
    (function f() {
      el.textContent = t.slice(0, ++i);
      i < t.length ? setTimeout(f, ms) : r();
    })();
  });

  /* Cánh hoa hồng mờ trôi nhẹ nhàng, thưa và tinh tế */
  const floaters = (el, n = 8) => {
    const count = Math.min(n, 9);
    for (let i = 0; i < count; i++) {
      const s = document.createElement('span');
      s.className = 'fl';
      const w = R(6, 11).toFixed(1);
      const h = (w * R(0.58, 0.78)).toFixed(1);
      s.style.cssText = `left:${R(4, 96)}%;width:${w}px;height:${h}px;animation-duration:${R(14, 24)}s;animation-delay:${R(-22, 0)}s;background:${col()}`;
      el.appendChild(s);
    }
  };

  const reveal = root => {
    const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('in')), { root, threshold: .15 });
    root.querySelectorAll('.rv').forEach(e => io.observe(e));
  };

  return { burst, confetti, fireworks, clear, type, floaters, reveal };
})();
