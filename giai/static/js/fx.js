/* ==========================================================================
   GIẢI — Khí quyển phòng đọc sách cổ điển (fx.js)
   - Tinh giản, trầm tĩnh, không màu tím neon hay sao lấp lánh kiểu AI:
     chỉ giữ hạt bụi giấy mịn trong vệt nắng chiều ấm áp & làn sương mờ khi chuyển cảnh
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
  let smokes = [];
  let sparks = [];
  let fxDirty = false;
  let pointer = { x: 0, y: 0 };
  let camOffset = { x: 0, y: 0, zoom: 1 };

  function makeMoteSprite(size, c0, c1, c2) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    const r = size / 2;
    const gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, c0);
    gr.addColorStop(0.4, c1);
    gr.addColorStop(1, c2);
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
    return c;
  }

  const moteSprites = {
    warm: makeMoteSprite(36, "rgba(242,226,196,0.85)", "rgba(204,174,126,0.24)", "rgba(204,174,126,0)"),
    linen: makeMoteSprite(36, "rgba(232,222,206,0.68)", "rgba(186,170,148,0.18)", "rgba(186,170,148,0)"),
  };

  function makePuffSprite(tint) {
    const s = 220;
    const c = document.createElement("canvas");
    c.width = c.height = s;
    const g = c.getContext("2d");
    const blobs = [
      [110, 110, 96, 0.36],
      [82, 98, 66, 0.25],
      [138, 102, 64, 0.24],
      [104, 134, 62, 0.22],
      [116, 80, 56, 0.18],
    ];
    blobs.forEach(([x, y, r, a]) => {
      const gr = g.createRadialGradient(x, y, r * 0.08, x, y, r);
      gr.addColorStop(0, `rgba(${tint}, ${a})`);
      gr.addColorStop(0.48, `rgba(${tint}, ${a * 0.42})`);
      gr.addColorStop(1, `rgba(${tint}, 0)`);
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    });
    return c;
  }

  const smokeSprites = [
    makePuffSprite("214, 202, 184"),
    makePuffSprite("176, 162, 144"),
    makePuffSprite("204, 180, 142"),
  ];

  function makeMote(anyY) {
    const z = rand(0.25, 1.0);
    return {
      x: Math.random() * W,
      y: anyY ? Math.random() * H : H + rand(12, 60),
      z,
      r: rand(0.7, 1.8) * z,
      vy: rand(4, 12) * z,
      vx: rand(-3.5, 3.5),
      ph: Math.random() * TAU,
      sp: rand(0.35, 0.95),
      warm: Math.random() < 0.65,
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

    // Hạt bụi giấy thưa, tinh tế như phòng đọc sách yên tĩnh
    const count = Math.round(Math.min(34, Math.max(14, (W * H) / 38000)));
    motes = Array.from({ length: count }, () => makeMote(true));
  }

  function setCameraOffset(nx, ny, zoom = 1) {
    camOffset.x = nx;
    camOffset.y = ny;
    camOffset.zoom = zoom;
  }

  /* Hạt bụi giấy bay khẽ theo luồng gió trang sách lật */
  function pageSparkles(cx = W * 0.5, cy = H * 0.5, dir = -1) {
    if (reduceMotion) return;
    const count = W < 640 ? 7 : 11;
    for (let i = 0; i < count; i++) {
      sparks.push({
        x: cx + rand(-20, 20),
        y: cy + rand(-H * 0.2, H * 0.2),
        vx: dir * rand(32, 96) + rand(-14, 14),
        vy: rand(-38, -6),
        r: rand(0.9, 2.0),
        age: -rand(0, 0.2),
        life: rand(0.65, 1.15),
        color: Math.random() < 0.65 ? "#e8d6b4" : "#c8ae82",
      });
    }
    fxDirty = true;
  }

  function smokeDissolve(cx = W * 0.5, cy = H * 0.5, spreadW = Math.min(W * 0.54, 480), spreadH = Math.min(H * 0.58, 480)) {
    if (reduceMotion) return;
    const count = W < 640 ? 34 : 52;
    for (let i = 0; i < count; i++) {
      const delay = rand(0, 0.5);
      smokes.push({
        x: cx + rand(-spreadW * 0.5, spreadW * 0.5),
        y: cy + rand(-spreadH * 0.44, spreadH * 0.48),
        vx: rand(-20, 20),
        vy: rand(-62, -22),
        size: rand(125, 240),
        grow: rand(85, 155),
        rot: rand(0, TAU),
        vr: rand(-0.34, 0.34),
        swayPh: rand(0, TAU),
        swayAmp: rand(10, 26),
        age: -delay,
        life: rand(1.8, 2.7),
        alpha: rand(0.42, 0.72),
        sprite: smokeSprites[i % smokeSprites.length],
      });
    }

    const embers = W < 640 ? 14 : 24;
    for (let i = 0; i < embers; i++) {
      sparks.push({
        x: cx + rand(-spreadW * 0.4, spreadW * 0.4),
        y: cy + rand(-spreadH * 0.36, spreadH * 0.4),
        vx: rand(-26, 26),
        vy: rand(-95, -32),
        r: rand(1.0, 2.4),
        age: -rand(0, 0.36),
        life: rand(1.0, 1.8),
        color: Math.random() < 0.65 ? "#ebd7b2" : "#c7a16b",
      });
    }
    fxDirty = true;
  }

  function sparkBurst(cx = W * 0.5, cy = H * 0.5, count = 24) {
    if (reduceMotion) return;
    const n = Math.min(count, 28);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const sp = rand(36, 138);
      sparks.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 24,
        r: rand(1.1, 2.6),
        age: -rand(0, 0.12),
        life: rand(0.8, 1.45),
        color: Math.random() < 0.6 ? "#f2e3c6" : "#cbb082",
      });
    }
    fxDirty = true;
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    const t = now / 1000;
    last = now;

    dCtx.clearRect(0, 0, W, H);
    const cx = W * 0.5;
    const cy = H * 0.5;

    for (const m of motes) {
      if (!reduceMotion) {
        m.y -= m.vy * dt;
        m.x += (m.vx + Math.sin(t * 0.4 + m.ph) * 7) * dt;
        if (m.y < -20) Object.assign(m, makeMote(false));
        if (m.x < -20) m.x = W + 16;
        if (m.x > W + 20) m.x = -16;
      }
      const tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * m.sp + m.ph));
      const px = cx + (m.x - cx + (pointer.x * 12 + camOffset.x * 52) * m.z) * (1 + (camOffset.zoom - 1) * 0.18 * m.z);
      const py = cy + (m.y - cy + (pointer.y * 9 + camOffset.y * 40) * m.z) * (1 + (camOffset.zoom - 1) * 0.18 * m.z);
      const sz = m.r * 6.8;
      dCtx.globalAlpha = tw * (0.18 + 0.34 * m.z);
      dCtx.drawImage(m.warm ? moteSprites.warm : moteSprites.linen, px - sz / 2, py - sz / 2, sz, sz);
    }
    dCtx.globalAlpha = 1;

    if (smokes.length || sparks.length) {
      fCtx.clearRect(0, 0, W, H);

      smokes = smokes.filter((s) => {
        s.age += dt;
        if (s.age < 0) return true;
        if (s.age >= s.life) return false;
        const p = s.age / s.life;
        s.x += (s.vx + Math.sin(s.swayPh + s.age * 1.9) * s.swayAmp) * dt;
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
        sp.vx *= Math.exp(-1.5 * dt);
        sp.vy *= Math.exp(-0.8 * dt);
        const a = Math.sin(p * Math.PI) * 0.82;

        fCtx.save();
        fCtx.globalAlpha = a;
        fCtx.fillStyle = sp.color;
        fCtx.beginPath();
        fCtx.arc(sp.x, sp.y, sp.r, 0, TAU);
        fCtx.fill();
        fCtx.restore();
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
