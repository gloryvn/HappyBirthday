/* ==========================================================================
   GIẢI — Hiệu ứng khí quyển & điện ảnh (fx.js)
   - Canvas nền (#dust): bokeh điện ảnh + bụi vàng đa tầng parallax theo camera
   - Canvas tiền cảnh (#fx): khói cuộn tan trang, bụi sáng bay theo mép giấy lật & sao vàng
   ========================================================================== */
window.GiaiFX = (() => {
  "use strict";

  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const dustCv = document.getElementById("dust");
  const fxCv = document.getElementById("fx");
  const dCtx = dustCv.getContext("2d");
  const fCtx = fxCv.getContext("2d");

  let W = 0, H = 0, DPR = 1;
  let motes = [];
  let bokehs = [];
  let smokes = [];
  let sparks = [];
  let fxDirty = false;
  let pointer = { x: 0, y: 0 };
  let camOffset = { x: 0, y: 0, zoom: 1 };

  /* Sprite bụi sáng & bokeh dựng sẵn -> vẽ 60fps cực nhẹ */
  function makeMoteSprite(size, c0, c1, c2) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    const r = size / 2;
    const gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, c0);
    gr.addColorStop(0.42, c1);
    gr.addColorStop(1, c2);
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
    return c;
  }

  const moteSprites = {
    warm: makeMoteSprite(48, "rgba(255,232,184,1)", "rgba(232,186,116,0.38)", "rgba(232,186,116,0)"),
    cool: makeMoteSprite(48, "rgba(234,226,255,0.9)", "rgba(182,162,235,0.3)", "rgba(182,162,235,0)"),
    bokehGold: makeMoteSprite(128, "rgba(248,208,136,0.22)", "rgba(236,184,104,0.09)", "rgba(236,184,104,0)"),
    bokehViolet: makeMoteSprite(128, "rgba(178,136,232,0.16)", "rgba(146,104,210,0.06)", "rgba(146,104,210,0)"),
  };

  /* Sprite mây khói nhiều lớp dựng sẵn */
  function makePuffSprite(tint) {
    const s = 220;
    const c = document.createElement("canvas");
    c.width = c.height = s;
    const g = c.getContext("2d");
    const blobs = [
      [110, 110, 96, 0.42],
      [82, 98, 66, 0.3],
      [138, 102, 64, 0.28],
      [104, 134, 62, 0.26],
      [116, 80, 56, 0.22],
    ];
    blobs.forEach(([x, y, r, a]) => {
      const gr = g.createRadialGradient(x, y, r * 0.08, x, y, r);
      gr.addColorStop(0, `rgba(${tint}, ${a})`);
      gr.addColorStop(0.48, `rgba(${tint}, ${a * 0.45})`);
      gr.addColorStop(1, `rgba(${tint}, 0)`);
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    });
    return c;
  }

  const smokeSprites = [
    makePuffSprite("224, 210, 194"),
    makePuffSprite("188, 174, 166"),
    makePuffSprite("235, 198, 146"),
  ];

  function makeMote(anyY) {
    const z = rand(0.28, 1.15);
    return {
      x: Math.random() * W,
      y: anyY ? Math.random() * H : H + rand(12, 60),
      z,
      r: rand(0.9, 2.5) * z,
      vy: rand(7, 19) * z,
      vx: rand(-5, 5),
      ph: Math.random() * TAU,
      sp: rand(0.55, 1.5),
      warm: Math.random() < 0.75,
    };
  }

  function makeBokeh() {
    const z = rand(0.22, 0.65);
    return {
      x: Math.random() * W,
      y: Math.random() * H,
      z,
      size: rand(75, 180) * (0.65 + z * 0.5),
      phX: Math.random() * TAU,
      phY: Math.random() * TAU,
      spX: rand(0.14, 0.34),
      spY: rand(0.12, 0.28),
      gold: Math.random() < 0.68,
    };
  }

  function resize() {
    DPR = Math.min(devicePixelRatio || 1, 1.75);
    W = innerWidth;
    H = innerHeight;
    [dustCv, fxCv].forEach((cv) => {
      cv.width = Math.round(W * DPR);
      cv.height = Math.round(H * DPR);
    });
    dCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
    fCtx.setTransform(DPR, 0, 0, DPR, 0, 0);

    const count = Math.round(Math.min(60, Math.max(24, (W * H) / 23000)));
    motes = Array.from({ length: count }, () => makeMote(true));
    bokehs = Array.from({ length: W < 640 ? 6 : 10 }, () => makeBokeh());
  }

  /* Liên kết độ sâu nền với chuyển động lướt của máy quay 3D */
  function setCameraOffset(nx, ny, zoom = 1) {
    camOffset.x = nx;
    camOffset.y = ny;
    camOffset.zoom = zoom;
  }

  /* Bụi ánh sáng mịn bay lượn nhẹ theo luồng gió của trang giấy đang lật */
  function pageSparkles(cx = W * 0.5, cy = H * 0.5, dir = -1) {
    if (reduceMotion) return;
    const count = W < 640 ? 12 : 18;
    for (let i = 0; i < count; i++) {
      sparks.push({
        x: cx + rand(-24, 24),
        y: cy + rand(-H * 0.24, H * 0.24),
        vx: dir * rand(42, 135) + rand(-18, 18),
        vy: rand(-55, -10),
        r: rand(1.3, 3.2),
        age: -rand(0, 0.26),
        life: rand(0.75, 1.35),
        color: Math.random() < 0.65 ? "#fae5b8" : "#e8bc78",
        star: Math.random() < 0.35,
      });
    }
    fxDirty = true;
  }

  function smokeDissolve(cx = W * 0.5, cy = H * 0.5, spreadW = Math.min(W * 0.56, 500), spreadH = Math.min(H * 0.62, 500)) {
    if (reduceMotion) return;
    const count = W < 640 ? 40 : 62;
    for (let i = 0; i < count; i++) {
      const delay = rand(0, 0.56);
      smokes.push({
        x: cx + rand(-spreadW * 0.52, spreadW * 0.52),
        y: cy + rand(-spreadH * 0.45, spreadH * 0.5),
        vx: rand(-24, 24),
        vy: rand(-74, -26),
        size: rand(120, 245),
        grow: rand(90, 165),
        rot: rand(0, TAU),
        vr: rand(-0.42, 0.42),
        swayPh: rand(0, TAU),
        swayAmp: rand(12, 32),
        age: -delay,
        life: rand(1.85, 2.85),
        alpha: rand(0.45, 0.78),
        sprite: smokeSprites[i % smokeSprites.length],
      });
    }

    const embers = W < 640 ? 24 : 42;
    for (let i = 0; i < embers; i++) {
      sparks.push({
        x: cx + rand(-spreadW * 0.45, spreadW * 0.45),
        y: cy + rand(-spreadH * 0.4, spreadH * 0.45),
        vx: rand(-34, 34),
        vy: rand(-125, -42),
        r: rand(1.6, 4.0),
        age: -rand(0, 0.42),
        life: rand(1.15, 2.1),
        color: Math.random() < 0.65 ? "#f7dfb0" : "#e9a968",
        star: Math.random() < 0.35,
      });
    }
    fxDirty = true;
  }

  function sparkBurst(cx = W * 0.5, cy = H * 0.5, count = 42) {
    if (reduceMotion) return;
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU);
      const sp = rand(55, 210);
      sparks.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 35,
        r: rand(2.2, 6.0),
        age: -rand(0, 0.14),
        life: rand(0.95, 1.8),
        color: Math.random() < 0.6 ? "#fff2cf" : "#e6c68a",
        star: Math.random() < 0.55,
      });
    }
    fxDirty = true;
  }

  function drawStar(g, x, y, r, color, alpha) {
    g.save();
    g.globalAlpha = alpha;
    g.fillStyle = color;
    g.translate(x, y);
    g.beginPath();
    g.moveTo(0, -r);
    g.quadraticCurveTo(r * 0.18, -r * 0.18, r, 0);
    g.quadraticCurveTo(r * 0.18, r * 0.18, 0, r);
    g.quadraticCurveTo(-r * 0.18, r * 0.18, -r, 0);
    g.quadraticCurveTo(-r * 0.18, -r * 0.18, 0, -r);
    g.fill();
    g.restore();
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    const t = now / 1000;
    last = now;

    dCtx.clearRect(0, 0, W, H);

    // 0. Vòng bokeh ánh nến trôi bồng bềnh sâu phía sau (parallax theo máy quay)
    const cx = W * 0.5;
    const cy = H * 0.5;
    const zScale = 1 + (camOffset.zoom - 1) * 0.28;

    for (const b of bokehs) {
      const dx = Math.sin(t * b.spX + b.phX) * 34;
      const dy = Math.cos(t * b.spY + b.phY) * 26;
      const bx = cx + (b.x - cx + dx + camOffset.x * b.z * 55) * zScale;
      const by = cy + (b.y - cy + dy + camOffset.y * b.z * 42) * zScale;
      const pulse = 0.72 + 0.28 * Math.sin(t * 0.6 + b.phX);
      dCtx.globalAlpha = pulse;
      dCtx.drawImage(b.gold ? moteSprites.bokehGold : moteSprites.bokehViolet, bx - b.size / 2, by - b.size / 2, b.size, b.size);
    }

    // 1. Hạt bụi vàng nổi trôi đa tầng chiều sâu theo camera
    for (const m of motes) {
      if (!reduceMotion) {
        m.y -= m.vy * dt;
        m.x += (m.vx + Math.sin(t * 0.5 + m.ph) * 11) * dt;
        if (m.y < -24) Object.assign(m, makeMote(false));
        if (m.x < -24) m.x = W + 20;
        if (m.x > W + 24) m.x = -20;
      }
      const tw = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * m.sp + m.ph));
      const px = cx + (m.x - cx + (pointer.x * 16 + camOffset.x * 68) * m.z) * (1 + (camOffset.zoom - 1) * 0.22 * m.z);
      const py = cy + (m.y - cy + (pointer.y * 12 + camOffset.y * 52) * m.z) * (1 + (camOffset.zoom - 1) * 0.22 * m.z);
      const sz = m.r * 7.8 * (1 + (camOffset.zoom - 1) * 0.14);
      dCtx.globalAlpha = tw * (0.28 + 0.52 * Math.min(1, m.z));
      dCtx.drawImage(m.warm ? moteSprites.warm : moteSprites.cool, px - sz / 2, py - sz / 2, sz, sz);
    }
    dCtx.globalAlpha = 1;

    // 2. Khói & tia lửa tiền cảnh
    if (smokes.length || sparks.length) {
      fCtx.clearRect(0, 0, W, H);

      smokes = smokes.filter((s) => {
        s.age += dt;
        if (s.age < 0) return true;
        if (s.age >= s.life) return false;
        const p = s.age / s.life;
        s.x += (s.vx + Math.sin(s.swayPh + s.age * 2.1) * s.swayAmp) * dt;
        s.y += s.vy * dt;
        s.vx *= Math.exp(-0.55 * dt);
        s.rot += s.vr * dt;

        const fadeIn = Math.min(1, p / 0.22);
        const fadeOut = p > 0.42 ? Math.pow(1 - (p - 0.42) / 0.58, 1.45) : 1;
        const a = s.alpha * fadeIn * fadeOut;
        const sz = s.size + s.grow * Math.pow(p, 0.72);

        fCtx.save();
        fCtx.globalAlpha = a;
        fCtx.translate(s.x, s.y);
        fCtx.rotate(s.rot);
        fCtx.drawImage(s.sprite, -sz / 2, -sz / 2, sz, sz);
        fCtx.restore();
        return true;
      });

      sparks = sparks.filter((sp) => {
        sp.age += dt;
        if (sp.age < 0) return true;
        if (sp.age >= sp.life) return false;
        const p = sp.age / sp.life;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= Math.exp(-1.4 * dt);
        sp.vy *= Math.exp(-0.7 * dt);
        const a = Math.sin(p * Math.PI) * 0.95;

        if (sp.star) {
          drawStar(fCtx, sp.x, sp.y, sp.r * 2.2, sp.color, a);
        } else {
          fCtx.save();
          fCtx.globalAlpha = a;
          fCtx.fillStyle = sp.color;
          fCtx.beginPath();
          fCtx.arc(sp.x, sp.y, sp.r, 0, TAU);
          fCtx.fill();
          fCtx.restore();
        }
        return true;
      });
    } else if (fxDirty) {
      fCtx.clearRect(0, 0, W, H);
      fxDirty = false;
    }

    requestAnimationFrame(frame);
  }

  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    pointer.x = (e.clientX / innerWidth - 0.5) * 2;
    pointer.y = (e.clientY / innerHeight - 0.5) * 2;
  }, { passive: true });

  addEventListener("resize", resize);
  resize();
  requestAnimationFrame(frame);

  return { smokeDissolve, sparkBurst, pageSparkles, setCameraOffset };
})();
