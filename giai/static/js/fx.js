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
  let puzzlePieces = [];
  let fallingPetals = [];
  let smokes = [];
  let sparks = [];
  let fxDirty = false;
  let ambientPaused = false;
  let dustOpacity = 1;
  let dustCleared = false;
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
    warm: makeMoteSprite(36, "rgba(252,236,204,0.92)", "rgba(224,188,132,0.28)", "rgba(224,188,132,0)"),
    linen: makeMoteSprite(36, "rgba(238,226,208,0.72)", "rgba(196,178,150,0.2)", "rgba(196,178,150,0)"),
  };

  /* Dựng sẵn 2 dáng mảnh ghép xếp hình cổ điển ánh đồng ngà (thuần sprite, 0 overhead mỗi frame) */
  function makePuzzleSprite(variant) {
    const s = 68;
    const c = document.createElement("canvas");
    c.width = c.height = s;
    const g = c.getContext("2d");
    g.translate(s * 0.5, s * 0.5);

    const h = 15; // nửa cạnh thân mảnh ghép
    const n = 4.2; // độ rộng cổ mộng
    const k = 7.4; // độ nhô đầu mộng tròn
    const r = 4.8; // độ phình mộng

    // Vẽ cạnh ghép có mộng lồi (+1), khuyết lõm (-1) hoặc cạnh phẳng (0)
    function edge(gCtx, x0, y0, x1, y1, dir) {
      if (dir === 0) {
        gCtx.lineTo(x1, y1);
        return;
      }
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.hypot(dx, dy);
      const ux = dx / len;
      const uy = dy / len;
      // Vector pháp tuyến hướng ra ngoài (theo chiều kim đồng hồ)
      const nx = uy * dir;
      const ny = -ux * dir;
      const pt = (along, out) => [x0 + ux * (len * along) + nx * out, y0 + uy * (len * along) + ny * out];

      const p1 = pt(0.35, 0);
      const c1 = pt(0.40, -n * 0.18);
      const c2 = pt(0.32, k * 0.92);
      const mid = pt(0.50, k);
      const c3 = pt(0.68, k * 0.92);
      const c4 = pt(0.60, -n * 0.18);
      const p2 = pt(0.65, 0);

      gCtx.lineTo(p1[0], p1[1]);
      gCtx.bezierCurveTo(c1[0], c1[1], c2[0] - ux * (r * 0.35), c2[1] - uy * (r * 0.35), mid[0], mid[1]);
      gCtx.bezierCurveTo(c3[0] + ux * (r * 0.35), c3[1] + uy * (r * 0.35), c4[0], c4[1], p2[0], p2[1]);
      gCtx.lineTo(x1, y1);
    }

    const dirs = variant === 0 ? [1, 1, -1, 0] : [1, -1, -1, 1];
    g.beginPath();
    g.moveTo(-h, -h);
    edge(g, -h, -h, h, -h, dirs[0]);
    edge(g, h, -h, h, h, dirs[1]);
    edge(g, h, h, -h, h, dirs[2]);
    edge(g, -h, h, -h, -h, dirs[3]);
    g.closePath();

    const grad = g.createLinearGradient(-h, -h, h, h);
    if (variant === 0) {
      grad.addColorStop(0, "rgba(255, 240, 206, 0.50)");
      grad.addColorStop(0.52, "rgba(226, 190, 134, 0.30)");
      grad.addColorStop(1, "rgba(176, 138, 88, 0.16)");
    } else {
      grad.addColorStop(0, "rgba(248, 232, 204, 0.44)");
      grad.addColorStop(0.52, "rgba(210, 178, 132, 0.26)");
      grad.addColorStop(1, "rgba(162, 130, 92, 0.14)");
    }
    g.fillStyle = grad;
    g.fill();

    // Viền mảnh ánh đồng vàng ấm bắt sáng đèn giúp dáng mảnh ghép rõ nét mà vẫn dịu mắt
    g.strokeStyle = "rgba(255, 242, 210, 0.64)";
    g.lineWidth = 1.25;
    g.lineJoin = "round";
    g.stroke();

    return c;
  }

  /* Dựng sẵn 2 cánh hoa Hạnh Nhân (trắng ngà & hồng phớt ấm) đồng bộ bìa sách & chiếc rương cuối */
  function makePetalSprite(blush) {
    const w = 44;
    const h = 32;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    const cx = w * 0.5;
    const cy = h * 0.5;
    const s = 15.5;
    const grad = g.createRadialGradient(cx - s * 0.2, cy - s * 0.1, 1, cx, cy, s);
    if (blush) {
      grad.addColorStop(0, "rgba(255, 242, 244, 0.96)");
      grad.addColorStop(0.56, "rgba(244, 192, 204, 0.82)");
      grad.addColorStop(1, "rgba(214, 142, 158, 0.34)");
    } else {
      grad.addColorStop(0, "rgba(255, 250, 238, 0.96)");
      grad.addColorStop(0.58, "rgba(244, 230, 204, 0.80)");
      grad.addColorStop(1, "rgba(212, 194, 166, 0.30)");
    }
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(cx - s * 0.86, cy);
    g.bezierCurveTo(cx - s * 0.34, cy - s * 0.74, cx + s * 0.66, cy - s * 0.56, cx + s * 0.92, cy);
    g.bezierCurveTo(cx + s * 0.66, cy + s * 0.56, cx - s * 0.34, cy + s * 0.74, cx - s * 0.86, cy);
    g.closePath();
    g.fill();
    return c;
  }

  const puzzleSprites = [makePuzzleSprite(0), makePuzzleSprite(1)];
  const petalSprites = {
    ivory: makePetalSprite(false),
    blush: makePetalSprite(true),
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
      r: rand(0.75, 1.95) * z,
      vy: rand(4, 12) * z,
      vx: rand(-3.5, 3.5),
      ph: Math.random() * TAU,
      sp: rand(0.35, 0.95),
      warm: Math.random() < 0.72,
    };
  }

  /* Mảnh ghép bay nhẹ trong gió — phân bố thưa ở nền sâu, không gây rối mắt */
  function makePuzzlePiece(initial, idx = 0, total = 6) {
    const z = rand(0.52, 0.96);
    const compact = W < 640;
    // Trên điện thoại: ưu tiên vùng sáng trên & dưới quyển sách; trên máy tính: trải thoáng hai bên và toàn nền
    const pickY = () => {
      if (compact) {
        return idx % 2 === 0 ? rand(0.06, 0.21) * H : rand(0.78, 0.92) * H;
      }
      return rand(0.08, 0.86) * H;
    };
    let x, y;
    if (initial) {
      const band = (idx + rand(0.15, 0.85)) / Math.max(1, total);
      x = band * W;
      y = pickY();
    } else {
      x = -rand(28, 70);
      y = pickY();
    }
    return {
      x,
      y,
      z,
      size: rand(24, 36) * (0.74 + 0.34 * z),
      vx: rand(10, 19) * (0.65 + 0.45 * z),
      vy: rand(-4.5, 3.2) * z,
      rot: rand(0, TAU),
      vrot: rand(-0.24, 0.24),
      pitch: rand(0, TAU),
      vpitch: rand(0.3, 0.62),
      ph: rand(0, TAU),
      swayAmp: rand(5, 11),
      swaySp: rand(0.36, 0.64),
      alpha: rand(0.42, 0.62) * (0.68 + 0.32 * z),
      sprite: puzzleSprites[idx % puzzleSprites.length],
    };
  }

  /* Một vài cánh hoa rơi nhẹ nhàng phía sau trong làn gió ấm */
  function makeFallingPetal(initial, idx = 0, total = 7) {
    const z = rand(0.46, 0.96);
    let x, y;
    if (initial) {
      x = ((idx + rand(0.1, 0.9)) / Math.max(1, total)) * W;
      y = rand(0.05, 0.92) * H;
    } else if (Math.random() < 0.72) {
      x = rand(-0.08, 0.92) * W;
      y = -rand(18, 56);
    } else {
      x = -rand(18, 44);
      y = rand(0.05, 0.62) * H;
    }
    return {
      x,
      y,
      z,
      size: rand(13, 21) * (0.72 + 0.34 * z),
      vx: rand(5, 13) * (0.65 + 0.4 * z),
      vy: rand(14, 24) * (0.65 + 0.45 * z),
      rot: rand(0, TAU),
      vrot: rand(-0.62, 0.62),
      pitch: rand(0, TAU),
      vpitch: rand(0.72, 1.48),
      ph: rand(0, TAU),
      swayAmp: rand(10, 22),
      swaySp: rand(0.65, 1.12),
      alpha: rand(0.36, 0.58) * (0.68 + 0.32 * z),
      blush: idx % 2 === 1,
    };
  }

  function resize() {
    W = innerWidth;
    H = innerHeight;
    DPR = Math.min(devicePixelRatio || 1, W < 768 ? 1.5 : 1.75);
    [dustCv, fxCv].forEach((cv) => {
      cv.width = Math.round(W * DPR);
      cv.height = Math.round(H * DPR);
    });
    dCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
    fCtx.setTransform(DPR, 0, 0, DPR, 0, 0);

    // Hạt bụi giấy mịn trong vệt đèn ấm
    const count = Math.round(Math.min(36, Math.max(16, (W * H) / 36000)));
    motes = Array.from({ length: count }, () => makeMote(true));

    // Chỉ một ít mảnh ghép bay nhẹ trong gió (4 trên điện thoại, 6 trên máy tính)
    const pCount = W < 640 ? 4 : 6;
    puzzlePieces = Array.from({ length: pCount }, (_, i) => makePuzzlePiece(true, i, pCount));

    // Một vài cánh hoa rơi nhẹ phía sau (5 trên điện thoại, 8 trên máy tính)
    const fCount = W < 640 ? 5 : 8;
    fallingPetals = Array.from({ length: fCount }, (_, i) => makeFallingPetal(true, i, fCount));
  }

  function setCameraOffset(nx, ny, zoom = 1) {
    camOffset.x = nx;
    camOffset.y = ny;
    camOffset.zoom = zoom;
  }

  function setAmbientPaused(paused) {
    ambientPaused = Boolean(paused);
    if (!ambientPaused) dustCleared = false;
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

    const targetDustOp = ambientPaused ? 0 : 1;
    const dustK = 1 - Math.exp(-(ambientPaused ? 2.4 : 3.6) * dt);
    dustOpacity += (targetDustOp - dustOpacity) * dustK;
    if (Math.abs(targetDustOp - dustOpacity) < 0.004) dustOpacity = targetDustOp;

    if (dustOpacity <= 0.004) {
      if (!dustCleared) {
        dCtx.clearRect(0, 0, W, H);
        dustCleared = true;
      }
    } else {
      dustCleared = false;
      dCtx.clearRect(0, 0, W, H);
      const cx = W * 0.5;
      const cy = H * 0.5;
      const dFade = dustOpacity;

      // 1. Mảnh ghép bay nhẹ trong làn gió phía sau quyển sách
      for (let i = 0; i < puzzlePieces.length; i++) {
        const p = puzzlePieces[i];
        if (!reduceMotion) {
          const windY = Math.sin(t * p.swaySp + p.ph) * p.swayAmp;
          p.x += p.vx * dt;
          p.y += (p.vy + windY) * dt;
          p.rot += p.vrot * dt;
          p.pitch += p.vpitch * dt;
          if (p.x > W + 54 || p.y < -54 || p.y > H + 54) {
            Object.assign(p, makePuzzlePiece(false, i, puzzlePieces.length));
          }
        }
        const px = cx + (p.x - cx + (pointer.x * 14 + camOffset.x * 44) * p.z) * (1 + (camOffset.zoom - 1) * 0.14 * p.z);
        const py = cy + (p.y - cy + (pointer.y * 10 + camOffset.y * 34) * p.z) * (1 + (camOffset.zoom - 1) * 0.14 * p.z);

        // Làm mờ mềm khi đi sát mép màn hình & sáng nhẹ thêm khi đi qua luồng đèn phía trên
        const edgeFade = Math.min(
          Math.min(1, Math.max(0, (px + 30) / 90)),
          Math.min(1, Math.max(0, (W + 30 - px) / 90)),
          Math.min(1, Math.max(0, (py + 30) / 80)),
          Math.min(1, Math.max(0, (H + 30 - py) / 80))
        );
        if (edgeFade <= 0.01) continue;
        const lampBoost = 1 + 0.34 * Math.max(0, 1 - Math.hypot((px - cx) / Math.max(260, W * 0.42), (py - H * 0.34) / Math.max(240, H * 0.52)));
        const foreshorten = 0.42 + 0.58 * Math.abs(Math.cos(p.pitch));

        dCtx.save();
        dCtx.globalAlpha = Math.min(0.74, p.alpha * edgeFade * lampBoost) * dFade;
        dCtx.translate(px, py);
        dCtx.rotate(p.rot);
        dCtx.scale(1, foreshorten);
        dCtx.drawImage(p.sprite, -p.size * 0.5, -p.size * 0.5, p.size, p.size);
        dCtx.restore();
      }

      // 2. Một vài cánh hoa rơi nhẹ nhàng trong không gian phía sau
      for (let i = 0; i < fallingPetals.length; i++) {
        const pt = fallingPetals[i];
        if (!reduceMotion) {
          const swayX = Math.sin(t * pt.swaySp + pt.ph) * pt.swayAmp;
          pt.x += (pt.vx + swayX) * dt;
          pt.y += pt.vy * dt;
          pt.rot += pt.vrot * dt;
          pt.pitch += pt.vpitch * dt;
          if (pt.y > H + 34 || pt.x > W + 44) {
            Object.assign(pt, makeFallingPetal(false, i, fallingPetals.length));
          }
        }
        const px = cx + (pt.x - cx + (pointer.x * 16 + camOffset.x * 48) * pt.z) * (1 + (camOffset.zoom - 1) * 0.16 * pt.z);
        const py = cy + (pt.y - cy + (pointer.y * 11 + camOffset.y * 36) * pt.z) * (1 + (camOffset.zoom - 1) * 0.16 * pt.z);
        const edgeFade = Math.min(
          Math.min(1, Math.max(0, (py + 22) / 72)),
          Math.min(1, Math.max(0, (H + 22 - py) / 86))
        );
        if (edgeFade <= 0.01) continue;
        const lampBoost = 1 + 0.28 * Math.max(0, 1 - Math.hypot((px - cx) / Math.max(280, W * 0.44), (py - H * 0.38) / Math.max(260, H * 0.55)));
        const foreshorten = 0.36 + 0.64 * Math.abs(Math.cos(pt.pitch));
        const pw = pt.size;
        const ph = pt.size * 0.72;

        dCtx.save();
        dCtx.globalAlpha = Math.min(0.72, pt.alpha * edgeFade * lampBoost) * dFade;
        dCtx.translate(px, py);
        dCtx.rotate(pt.rot);
        dCtx.scale(1, foreshorten);
        dCtx.drawImage(pt.blush ? petalSprites.blush : petalSprites.ivory, -pw * 0.5, -ph * 0.5, pw, ph);
        dCtx.restore();
      }

      // 3. Hạt bụi giấy mịn trong vệt đèn ấm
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
        const sz = m.r * 7.2;
        const lampBoost = 1 + 0.32 * Math.max(0, 1 - Math.hypot((px - cx) / Math.max(260, W * 0.42), (py - H * 0.36) / Math.max(240, H * 0.52)));
        dCtx.globalAlpha = Math.min(0.75, tw * (0.2 + 0.36 * m.z) * lampBoost) * dFade;
        dCtx.drawImage(m.warm ? moteSprites.warm : moteSprites.linen, px - sz / 2, py - sz / 2, sz, sz);
      }
      dCtx.globalAlpha = 1;
    }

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

  return { smokeDissolve, sparkBurst, pageSparkles, setCameraOffset, setAmbientPaused };
})();
