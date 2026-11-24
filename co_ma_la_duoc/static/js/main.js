/* ==========================================================================
   /co-ma-la-duoc — hiệu ứng 3 màn hình:
   1. Màn chúc mừng: chữ hiện từng ký tự, vòng sáng, pháo giấy pastel
   2. Màn "Bạn thật tuyệt vời!": hộp quà nét vẽ + nút "Tiếp tục"
   3. Màn "Cùng xem lại nhé":
      - 80 mảnh puzzle (10×8) cắt khớp răng cưa bay ghép thành lego-picture.webp
      - Handoff mượt sang 3D Gallery Card xoay 360° & chạm lật xem câu hỏi mặt sau
   ========================================================================== */
(() => {
  "use strict";

  const C = window.CMLD_CONFIG || {};
  const $ = (s) => document.querySelector(s);
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const isTouch = matchMedia("(pointer: coarse)").matches;
  const TAU = Math.PI * 2;
  const RAD = Math.PI / 180;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const wrapDev = (a) => ((((a + 90) % 180) + 180) % 180) - 90;
  const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

  const el = {
    stage: $("#stage"),
    main: $("#panel-main"),
    gift: $("#panel-gift"),
    review: $("#panel-review"),
    title: $("#title"),
    eyebrow: $("#eyebrow-text"),
    message: $("#message"),
    cont: $("#btn-continue"),
    contLabel: $("#continue-label"),
    giftEyebrow: $("#gift-eyebrow"),
    giftTitle: $("#gift-title"),
    giftText: $("#gift-text"),
    toReview: $("#btn-to-review"),
    giftContLabel: $("#gift-continue-label"),
    back: $("#btn-back"),
    backLabel: $("#back-label"),
    reviewEyebrow: $("#review-eyebrow"),
    reviewTitle: $("#review-title"),
    cardStage: $("#card-stage"),
    cardAura: $("#card-aura"),
    cardShadow: $("#card-shadow"),
    pcScene: $("#pc-scene"),
    pcCard: $("#pc-card"),
    pcFrontImg: $("#pc-front-img"),
    cardBackHead: $("#card-back-head"),
    cardQuestion: $("#card-question"),
    cardQuestionSub: $("#card-question-sub"),
    reviewHint: $("#review-hint"),
    reviewActions: $("#review-actions"),
    btnFlip: $("#btn-flip"),
    flipLabel: $("#flip-label"),
    btnReplayPuzzle: $("#btn-replay-puzzle"),
    replayLabel: $("#replay-label"),
    btnBackGift: $("#btn-back-gift"),
    reviewBackLabel: $("#review-back-label"),
    puzzleCanvas: $("#puzzle-canvas"),
  };

  /* ------------------------------------------------------------------------
     Nội dung từ config.js
     ---------------------------------------------------------------------- */
  const reviewCfg = C.review || {};
  const puzzleImageUrl = (reviewCfg.image || "").trim() || document.body.dataset.puzzleImage || "";

  function applyContent() {
    if (C.eyebrow) el.eyebrow.textContent = C.eyebrow;
    if (C.message) el.message.innerHTML = C.message;
    if (C.continueLabel) el.contLabel.textContent = C.continueLabel;

    const g = C.gift || {};
    if (g.eyebrow) el.giftEyebrow.textContent = g.eyebrow;
    if (g.title) el.giftTitle.textContent = g.title;
    if (g.continueLabel) el.giftContLabel.textContent = g.continueLabel;
    if (g.backLabel) el.backLabel.textContent = g.backLabel;

    const paragraphs = Array.isArray(g.text) ? g.text : [];
    el.giftText.innerHTML = "";
    paragraphs.forEach((t, i) => {
      const p = document.createElement("p");
      p.className = "reveal";
      p.style.setProperty("--d", (0.7 + i * 0.15).toFixed(2) + "s");
      p.textContent = t;
      el.giftText.appendChild(p);
    });

    if (reviewCfg.eyebrow) el.reviewEyebrow.textContent = reviewCfg.eyebrow;
    if (reviewCfg.title) el.reviewTitle.textContent = reviewCfg.title;
    if (reviewCfg.cardBackHead) el.cardBackHead.textContent = reviewCfg.cardBackHead;
    if (reviewCfg.cardQuestion) el.cardQuestion.textContent = reviewCfg.cardQuestion;
    el.cardQuestionSub.textContent = reviewCfg.cardQuestionSub || "";
    if (reviewCfg.flipToBackLabel) el.flipLabel.textContent = reviewCfg.flipToBackLabel;
    if (reviewCfg.replayLabel) el.replayLabel.textContent = reviewCfg.replayLabel;
    if (reviewCfg.backLabel) el.reviewBackLabel.textContent = reviewCfg.backLabel;
    if (puzzleImageUrl && el.pcFrontImg.getAttribute("src") !== puzzleImageUrl) {
      el.pcFrontImg.src = puzzleImageUrl;
    }

    buildTitle(C.title || el.title.textContent.trim());
  }

  function buildTitle(text) {
    const t = el.title;
    const chars = Array.from(text);
    const n = chars.length;
    t.textContent = "";
    t.setAttribute("aria-label", text);
    t.style.setProperty("--n", String(Math.max(1, n)));

    const row = document.createElement("span");
    row.setAttribute("aria-hidden", "true");
    chars.forEach((ch, i) => {
      const s = document.createElement("span");
      s.className = "char";
      s.textContent = ch === " " ? "\u00A0" : ch;
      s.style.setProperty("--i", String(i));
      s.style.setProperty("--p", n > 1 ? ((i / (n - 1)) * 100).toFixed(2) + "%" : "50%");
      row.appendChild(s);
    });

    const shine = document.createElement("span");
    shine.className = "title__shine";
    shine.setAttribute("aria-hidden", "true");
    shine.textContent = text;

    t.append(row, shine);
  }

  function fitTitle() {
    const t = el.title;
    t.style.fontSize = "";
    const avail = t.clientWidth;
    const need = t.scrollWidth;
    if (avail > 0 && need > avail) {
      const fs = parseFloat(getComputedStyle(t).fontSize);
      t.style.fontSize = Math.floor(fs * (avail / need) * 0.97) + "px";
    }
  }

  /* ------------------------------------------------------------------------
     Parallax: các lớp nền trôi nhẹ theo con trỏ
     ---------------------------------------------------------------------- */
  const Parallax = (() => {
    const layers = Array.from(document.querySelectorAll("[data-depth]")).map((node) => ({
      node,
      depth: parseFloat(node.dataset.depth) || 0,
    }));
    const target = { x: 0, y: 0 };
    const cur = { x: 0, y: 0 };
    let pointerActive = false;

    if (finePointer) {
      addEventListener("pointermove", (e) => {
        if (e.pointerType !== "mouse") return;
        target.x = (e.clientX / innerWidth) * 2 - 1;
        target.y = (e.clientY / innerHeight) * 2 - 1;
        pointerActive = true;
      }, { passive: true });
      document.documentElement.addEventListener("mouseleave", () => {
        pointerActive = false;
      });
    }

    function step(dt, t) {
      if (!pointerActive) {
        target.x = Math.sin(t * 0.21) * 0.35;
        target.y = Math.cos(t * 0.17) * 0.3;
      }
      const k = 1 - Math.exp(-2.6 * dt);
      cur.x += (target.x - cur.x) * k;
      cur.y += (target.y - cur.y) * k;
      for (const l of layers) {
        l.node.style.translate = `${(cur.x * l.depth).toFixed(2)}px ${(cur.y * l.depth).toFixed(2)}px`;
      }
    }

    return { step, cur };
  })();

  /* ------------------------------------------------------------------------
     Bầu trời: hạt sáng lấp lánh + cánh hoa pastel
     ---------------------------------------------------------------------- */
  const Sky = (() => {
    const cv = $("#sky");
    const ctx = cv.getContext("2d");
    let W = 0, H = 0, DPR = 1;
    let stars = [];
    let bits = [];

    const STAR_RGB = ["255,255,255", "255,255,255", "255,240,245", "255,228,204", "236,140,170"];
    const BIT_COLORS = ["#f4b6c8", "#ee9fb7", "#e3829f", "#fde3ea", "#ffffff", "#f1d2b8", "#d9708f", "#fbcfdc"];
    const GRAVITY = 380;

    function makeSprite(rgb, kind) {
      const s = 64;
      const c = document.createElement("canvas");
      c.width = c.height = s;
      const g = c.getContext("2d");
      if (kind === "glow") {
        const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, `rgba(${rgb},1)`);
        gr.addColorStop(0.16, `rgba(${rgb},.8)`);
        gr.addColorStop(0.42, `rgba(${rgb},.18)`);
        gr.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = gr;
        g.fillRect(0, 0, s, s);
      } else {
        const gr = g.createRadialGradient(32, 32, 0, 32, 32, 22);
        gr.addColorStop(0, `rgba(${rgb},.6)`);
        gr.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = gr;
        g.fillRect(0, 0, s, s);
        g.fillStyle = `rgba(${rgb},1)`;
        g.beginPath();
        g.moveTo(32, 3);
        g.quadraticCurveTo(34.5, 29.5, 61, 32);
        g.quadraticCurveTo(34.5, 34.5, 32, 61);
        g.quadraticCurveTo(29.5, 34.5, 3, 32);
        g.quadraticCurveTo(29.5, 29.5, 32, 3);
        g.fill();
      }
      return c;
    }

    const sprites = {};
    STAR_RGB.forEach((rgb) => {
      if (!sprites[rgb]) sprites[rgb] = { glow: makeSprite(rgb, "glow"), spark: makeSprite(rgb, "spark") };
    });

    function makeStar(anyY) {
      const z = rand(0.35, 1);
      return {
        x: Math.random() * W,
        y: anyY ? Math.random() * H : H + rand(10, 60),
        z,
        r: rand(0.7, 1.9) * z,
        ph: Math.random() * TAU,
        tw: rand(0.6, 1.8),
        vy: rand(5, 13) * z,
        rgb: pick(STAR_RGB),
        spark: Math.random() < 0.2,
      };
    }

    function resize() {
      DPR = Math.min(devicePixelRatio || 1, 2);
      W = innerWidth;
      H = innerHeight;
      cv.width = Math.round(W * DPR);
      cv.height = Math.round(H * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      const count = Math.round(Math.min(95, Math.max(34, (W * H) / 15000)));
      stars = Array.from({ length: count }, () => makeStar(true));
    }

    function spawn(x, y, vx, vy) {
      const shapeRoll = Math.random();
      bits.push({
        x, y, vx, vy,
        rot: Math.random() * TAU,
        vr: rand(-3.5, 3.5),
        w: rand(7, 13),
        h: rand(4, 7),
        c: pick(BIT_COLORS),
        flip: Math.random() * TAU,
        fs: rand(3, 7),
        sway: Math.random() * TAU,
        life: 0,
        max: rand(5.5, 8),
        shape: shapeRoll < 0.2 ? "dot" : shapeRoll < 0.65 ? "petal" : "strip",
      });
    }

    function cannons() {
      if (reduceMotion) return;
      const each = W < 640 ? 26 : 40;
      for (let side = 0; side < 2; side++) {
        const dir = side === 0 ? 1 : -1;
        const x0 = side === 0 ? -8 : W + 8;
        for (let i = 0; i < each; i++) {
          const h = H * rand(0.42, 0.85);
          const vy = -Math.sqrt(2 * GRAVITY * h);
          const vx = dir * Math.abs(vy) * rand(0.22, 0.75) * Math.min(1.2, W / 900 + 0.35);
          spawn(x0, H * rand(0.88, 1.02), vx, vy);
        }
      }
    }

    function burst(x, y, n = 40) {
      if (reduceMotion) return;
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + rand(-1.35, 1.35);
        const sp = rand(210, 520);
        spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp);
      }
    }

    function rain(n = 36) {
      if (reduceMotion) return;
      for (let i = 0; i < n; i++) {
        spawn(Math.random() * W, -20 - Math.random() * H * 0.5, rand(-20, 20), rand(30, 80));
      }
    }

    function draw(dt, t) {
      ctx.clearRect(0, 0, W, H);
      const px = Parallax.cur.x, py = Parallax.cur.y;

      for (const s of stars) {
        if (dt) {
          s.y -= s.vy * dt;
          s.x += Math.sin(t * 0.3 + s.ph) * 0.08;
          if (s.y < -30) Object.assign(s, makeStar(false));
        }
        const tw = 0.5 + 0.5 * Math.sin(t * s.tw + s.ph);
        const alpha = (0.25 + 0.75 * tw) * (0.45 + 0.55 * s.z);
        const x = s.x + px * s.z * 22;
        const y = s.y + py * s.z * 16;
        const spr = sprites[s.rgb];
        ctx.globalAlpha = alpha;
        if (s.spark) {
          const size = s.r * 11 * (0.7 + 0.3 * tw);
          ctx.drawImage(spr.spark, x - size / 2, y - size / 2, size, size);
        } else {
          const size = s.r * 9;
          ctx.drawImage(spr.glow, x - size / 2, y - size / 2, size, size);
        }
      }
      ctx.globalAlpha = 1;

      if (bits.length) {
        const drag = Math.exp(-1.25 * dt);
        bits = bits.filter((b) => {
          b.life += dt;
          b.vx *= drag;
          b.vy += GRAVITY * dt;
          const terminal = 55 + b.w * 3.2;
          if (b.vy > terminal) b.vy += (terminal - b.vy) * Math.min(1, 4 * dt);
          b.x += b.vx * dt + Math.sin(b.sway + b.life * 2.2) * 26 * dt;
          b.y += b.vy * dt;
          b.rot += b.vr * dt;
          b.flip += b.fs * dt;
          if (b.y > H + 40 || b.life > b.max) return false;

          ctx.save();
          ctx.globalAlpha = Math.min(1, (b.max - b.life) / 0.9) * 0.95;
          ctx.translate(b.x, b.y);
          ctx.rotate(b.rot);
          ctx.fillStyle = b.c;
          if (b.shape === "dot") {
            ctx.beginPath();
            ctx.arc(0, 0, b.h * 0.55, 0, TAU);
            ctx.fill();
          } else {
            ctx.scale(1, Math.cos(b.flip));
            ctx.beginPath();
            if (b.shape === "petal") ctx.ellipse(0, 0, b.w * 0.55, b.h * 0.6, 0, 0, TAU);
            else ctx.rect(-b.w / 2, -b.h * 0.28, b.w, b.h * 0.56);
            ctx.fill();
          }
          ctx.restore();
          return true;
        });
      }
    }

    return { resize, draw, cannons, burst, rain };
  })();

  /* ------------------------------------------------------------------------
     Hiệu ứng 80 mảnh puzzle (10×8) ghép thành lego-picture.webp
     ---------------------------------------------------------------------- */
  const PuzzleShow = (() => {
    const cv = el.puzzleCanvas;
    const ctx = cv.getContext("2d");
    const COLS = Math.max(2, Number(reviewCfg.cols) || 10);
    const ROWS = Math.max(2, Number(reviewCfg.rows) || 8);

    let W = 0, H = 0, DPR = 1;
    let active = false;
    let finishing = false;
    let startAt = 0;
    let finishAt = 0;
    let elapsed = 0;
    let finishElapsed = 0;
    let totalAssembleTime = 0;
    let pieces = [];
    let sparkles = [];
    let fullCanvas = null;
    let cachedKey = "";
    let cachedSprites = null;
    let cachedRect = null;
    let onDone = null;
    let runToken = 0;

    // Đường biên răng cưa đối xứng tuyệt đối để 80 mảnh khớp khít 0px
    function makeEdges(rows, cols) {
      const vEdges = Array.from({ length: rows }, () => Array(cols + 1).fill(0));
      const hEdges = Array.from({ length: rows + 1 }, () => Array(cols).fill(0));
      let seed = 133791;
      const nextBit = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed & 0x10000 ? 1 : -1;
      };
      for (let r = 0; r < rows; r++) {
        for (let c = 1; c < cols; c++) vEdges[r][c] = nextBit();
      }
      for (let r = 1; r < rows; r++) {
        for (let c = 0; c < cols; c++) hEdges[r][c] = nextBit();
      }
      return { vEdges, hEdges };
    }

    const { vEdges, hEdges } = makeEdges(ROWS, COLS);

    function drawEdge(g, x, y, len, tx, ty, nx, ny, sign, depth) {
      const pt = (t, o = 0) => [x + tx * len * t + nx * o * sign, y + ty * len * t + ny * o * sign];
      if (!sign) {
        const end = pt(1, 0);
        g.lineTo(end[0], end[1]);
        return;
      }
      g.lineTo(...pt(0.32, 0));
      g.bezierCurveTo(...pt(0.39, 0.02 * depth), ...pt(0.41, -0.18 * depth), ...pt(0.36, 0.34 * depth));
      g.bezierCurveTo(...pt(0.30, 0.88 * depth), ...pt(0.42, 1.04 * depth), ...pt(0.50, 1.04 * depth));
      g.bezierCurveTo(...pt(0.58, 1.04 * depth), ...pt(0.70, 0.88 * depth), ...pt(0.64, 0.34 * depth));
      g.bezierCurveTo(...pt(0.59, -0.18 * depth), ...pt(0.61, 0.02 * depth), ...pt(0.68, 0));
      g.lineTo(...pt(1, 0));
    }

    function tracePiece(g, x, y, w, h, signs, depth) {
      g.beginPath();
      g.moveTo(x, y);
      drawEdge(g, x, y, w, 1, 0, 0, -1, signs.top, depth);
      drawEdge(g, x + w, y, h, 0, 1, 1, 0, signs.right, depth);
      drawEdge(g, x + w, y + h, w, -1, 0, 0, 1, signs.bottom, depth);
      drawEdge(g, x, y + h, h, 0, -1, -1, 0, signs.left, depth);
      g.closePath();
    }

    function roundRectPath(g, x, y, w, h, r) {
      const rad = Math.min(r, w / 2, h / 2);
      g.beginPath();
      g.moveTo(x + rad, y);
      g.arcTo(x + w, y, x + w, y + h, rad);
      g.arcTo(x + w, y + h, x, y + h, rad);
      g.arcTo(x, y + h, x, y, rad);
      g.arcTo(x, y, x + w, y, rad);
      g.closePath();
    }

    function resize() {
      DPR = Math.min(devicePixelRatio || 1, 2);
      W = innerWidth;
      H = innerHeight;
      cv.width = Math.round(W * DPR);
      cv.height = Math.round(H * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      if (active) {
        const rect = el.pcScene.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) cachedRect = rect;
      }
    }

    function ensureImageLoaded() {
      const img = el.pcFrontImg;
      return new Promise((resolve) => {
        if (img.complete && img.naturalWidth > 0) {
          resolve(img);
          return;
        }
        const done = () => resolve(img.naturalWidth > 0 ? img : null);
        img.addEventListener("load", done, { once: true });
        img.addEventListener("error", done, { once: true });
      });
    }

    function buildSprites(img, rectW, rectH, radius) {
      const key = `${Math.round(rectW)}x${Math.round(rectH)}@${DPR}`;
      if (cachedKey === key && cachedSprites && fullCanvas) {
        return { sprites: cachedSprites, full: fullCanvas };
      }

      // Vẽ toàn bộ ảnh khớp object-fit: cover + bo góc giống hệt thẻ 3D
      const full = document.createElement("canvas");
      full.width = Math.max(1, Math.round(rectW * DPR));
      full.height = Math.max(1, Math.round(rectH * DPR));
      const fg = full.getContext("2d");
      fg.setTransform(DPR, 0, 0, DPR, 0, 0);

      const imgRatio = img.naturalWidth / img.naturalHeight;
      const boxRatio = rectW / rectH;
      let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
      if (imgRatio > boxRatio) {
        sw = img.naturalHeight * boxRatio;
        sx = (img.naturalWidth - sw) / 2;
      } else {
        sh = img.naturalWidth / boxRatio;
        sy = (img.naturalHeight - sh) / 2;
      }

      fg.save();
      roundRectPath(fg, 0, 0, rectW, rectH, radius);
      fg.clip();
      fg.drawImage(img, sx, sy, sw, sh, 0, 0, rectW, rectH);
      fg.restore();

      // Cắt thành 80 mảnh puzzle (10×8) có tai lồi/lõm thật + viền ánh sáng nổi khối
      const cellW = rectW / COLS;
      const cellH = rectH / ROWS;
      const depth = Math.min(cellW, cellH) * 0.23;
      const pad = Math.ceil(depth * 1.35 + 3);
      const sprites = [];

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const signs = {
            top: r > 0 ? -hEdges[r][c] : 0,
            right: c < COLS - 1 ? vEdges[r][c + 1] : 0,
            bottom: r < ROWS - 1 ? hEdges[r + 1][c] : 0,
            left: c > 0 ? -vEdges[r][c] : 0,
          };

          const pc = document.createElement("canvas");
          const cw = cellW + pad * 2;
          const ch = cellH + pad * 2;
          pc.width = Math.ceil(cw * DPR);
          pc.height = Math.ceil(ch * DPR);
          const pg = pc.getContext("2d");
          pg.setTransform(DPR, 0, 0, DPR, 0, 0);

          const gx = c * cellW;
          const gy = r * cellH;

          // Cắt theo cả hình mảnh puzzle lẫn bo góc ngoài của thẻ
          pg.save();
          roundRectPath(pg, pad - gx, pad - gy, rectW, rectH, radius);
          pg.clip();
          tracePiece(pg, pad, pad, cellW, cellH, signs, depth);
          pg.clip();
          pg.drawImage(full, 0, 0, full.width, full.height, pad - gx, pad - gy, rectW, rectH);

          // Viền ánh sáng nhẹ tạo độ nổi cho từng mảnh ghép
          tracePiece(pg, pad, pad, cellW, cellH, signs, depth);
          pg.lineWidth = 1.15;
          pg.strokeStyle = "rgba(255, 250, 246, 0.52)";
          pg.stroke();
          pg.restore();

          // Đường mảnh mờ định hình mảnh khi bay
          pg.save();
          roundRectPath(pg, pad - gx, pad - gy, rectW, rectH, radius);
          pg.clip();
          tracePiece(pg, pad, pad, cellW, cellH, signs, depth);
          pg.lineWidth = 0.65;
          pg.strokeStyle = "rgba(110, 48, 70, 0.22)";
          pg.stroke();
          pg.restore();

          sprites.push({
            r, c,
            canvas: pc,
            drawW: pc.width / DPR,
            drawH: pc.height / DPR,
            pad,
            localX: gx,
            localY: gy,
            cellW, cellH,
          });
        }
      }

      cachedKey = key;
      cachedSprites = sprites;
      fullCanvas = full;
      return { sprites, full };
    }

    function addSparkles(x, y, count) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * TAU;
        const sp = rand(18, 65);
        sparkles.push({
          x, y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 12,
          r: rand(2.5, 6),
          life: 0,
          max: rand(0.45, 0.85),
          color: Math.random() < 0.55 ? "#ffffff" : "#f3c7a2",
        });
      }
    }

    const easeOutQuint = (t) => 1 - Math.pow(1 - t, 5);
    const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

    async function start(completeCb) {
      const token = ++runToken;
      onDone = completeCb;

      if (reduceMotion) {
        cancel();
        if (completeCb) completeCb();
        return;
      }

      el.cardStage.classList.remove("is-ready");
      el.reviewActions.classList.remove("is-visible");
      el.reviewHint.textContent = reviewCfg.assemblingText || "Đang ghép 80 mảnh ký ức...";

      const img = await ensureImageLoaded();
      if (token !== runToken) return;
      if (!img) {
        if (completeCb) completeCb();
        return;
      }

      GalleryCard.fit();
      resize();
      const rect = el.pcScene.getBoundingClientRect();
      if (!rect.width || !rect.height) {
        if (completeCb) completeCb();
        return;
      }
      cachedRect = rect;

      const cardRadius = clamp(rect.width * 0.024, 10, 16);
      const { sprites } = buildSprites(img, rect.width, rect.height, cardRadius);

      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxDist = Math.hypot(0.5, 0.5);
      const spreadX = Math.max(W * 0.44, rect.width * 0.88);
      const spreadY = Math.max(H * 0.42, rect.height * 0.95);

      sparkles = [];
      let maxEnd = 0;

      pieces = sprites.map((sp) => {
        const nx = (sp.c + 0.5) / COLS - 0.5;
        const ny = (sp.r + 0.5) / ROWS - 0.5;
        const dist = Math.hypot(nx, ny);
        const angle = Math.atan2(ny, nx);

        // Ghép từ viền ngoài xoáy nhẹ vào trung tâm (khoảnh khắc cao trào ở giữa ảnh)
        const radialOrder = 1 - dist / maxDist;
        const spiralBias = ((angle + Math.PI) / TAU) * 0.14;
        const delay = 0.12 + radialOrder * 1.68 + spiralBias + rand(-0.08, 0.12);
        const dur = rand(0.92, 1.18);
        if (delay + dur > maxEnd) maxEnd = delay + dur;

        // Vị trí khởi đầu phân tán mềm mại xung quanh khung hình
        const orbitAngle = angle + rand(-0.65, 0.65);
        const orbitR = rand(0.65, 1.18);
        const startX = cx + Math.cos(orbitAngle) * spreadX * orbitR;
        const startY = cy + Math.sin(orbitAngle) * spreadY * orbitR;

        // Điểm uốn tạo đường bay cong dịu dàng
        const targetCx = rect.left + sp.localX + sp.cellW / 2;
        const targetCy = rect.top + sp.localY + sp.cellH / 2;
        const midX = (startX + targetCx) * 0.5;
        const midY = (startY + targetCy) * 0.5;
        const perp = (Math.random() < 0.5 ? 1 : -1) * rand(35, 110);
        const dirA = Math.atan2(targetCy - startY, targetCx - startX) + Math.PI / 2;
        const ctrlX = midX + Math.cos(dirA) * perp;
        const ctrlY = midY + Math.sin(dirA) * perp;

        return {
          sp,
          startX, startY,
          ctrlX, ctrlY,
          startRot: rand(-0.85, 0.85),
          startScale: rand(0.56, 1.24),
          delay: Math.max(0.06, delay),
          dur,
          locked: false,
          lockT: 0,
        };
      });

      totalAssembleTime = maxEnd;
      startAt = performance.now();
      finishAt = 0;
      elapsed = 0;
      finishElapsed = 0;
      finishing = false;
      active = true;
      cv.classList.add("is-visible");
    }

    function cancel() {
      runToken++;
      active = false;
      finishing = false;
      pieces = [];
      sparkles = [];
      cv.classList.remove("is-visible");
      ctx.clearRect(0, 0, W, H);
    }

    function drawSparkleStar(g, x, y, r, alpha, color) {
      g.save();
      g.globalAlpha = alpha;
      g.fillStyle = color;
      g.translate(x, y);
      g.beginPath();
      g.moveTo(0, -r);
      g.quadraticCurveTo(r * 0.16, -r * 0.16, r, 0);
      g.quadraticCurveTo(r * 0.16, r * 0.16, 0, r);
      g.quadraticCurveTo(-r * 0.16, r * 0.16, -r, 0);
      g.quadraticCurveTo(-r * 0.16, -r * 0.16, 0, -r);
      g.fill();
      g.restore();
    }

    function step(dt, now) {
      if (!active || !cachedRect) return;

      const rect = el.pcScene.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        if (Math.abs(rect.width - cachedRect.width) > 4 || Math.abs(rect.height - cachedRect.height) > 4) {
          const cb = onDone;
          cancel();
          if (cb) cb();
          return;
        }
        cachedRect = rect;
      }
      const rx = cachedRect.left;
      const ry = cachedRect.top;
      const rw = cachedRect.width;
      const rh = cachedRect.height;
      const cardRadius = clamp(rw * 0.024, 10, 16);

      elapsed = Math.max(0, (now - startAt) / 1000);
      ctx.clearRect(0, 0, W, H);

      // 1. Khung viền mảnh phát sáng mời các mảnh puzzle tụ về
      const guideAlpha = finishing
        ? Math.max(0, 1 - finishElapsed / 0.35) * 0.45
        : Math.min(1, elapsed / 0.4) * 0.45;
      if (guideAlpha > 0.01) {
        ctx.save();
        roundRectPath(ctx, rx, ry, rw, rh, cardRadius);
        ctx.fillStyle = `rgba(255, 250, 246, ${(guideAlpha * 0.55).toFixed(3)})`;
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = `rgba(194, 90, 123, ${(guideAlpha * 0.65).toFixed(3)})`;
        ctx.stroke();
        ctx.restore();
      }

      // 2. Vẽ các mảnh đã ghép xong bên dưới (phẳng, khít liền mạch)
      const flying = [];
      let lockedCount = 0;

      for (const p of pieces) {
        const raw = (elapsed - p.delay) / p.dur;
        if (raw >= 1) {
          lockedCount++;
          if (!p.locked) {
            p.locked = true;
            p.lockT = elapsed;
            const tx = rx + p.sp.localX + p.sp.cellW / 2;
            const ty = ry + p.sp.localY + p.sp.cellH / 2;
            if (Math.random() < 0.42 || lockedCount === pieces.length) {
              addSparkles(tx, ty, lockedCount === pieces.length ? 10 : 2);
            }
          }
          const sp = p.sp;
          ctx.drawImage(sp.canvas, rx + sp.localX - sp.pad, ry + sp.localY - sp.pad, sp.drawW, sp.drawH);
        } else {
          flying.push({ p, raw });
        }
      }

      // 3. Vẽ các mảnh đang bay lượn phía trên (có bóng đổ mềm & xoay về 0°)
      flying.sort((a, b) => a.raw - b.raw);
      for (const { p, raw } of flying) {
        const sp = p.sp;
        const targetCx = rx + sp.localX + sp.cellW / 2;
        const targetCy = ry + sp.localY + sp.cellH / 2;

        // Giai đoạn chờ ngắn: mảnh xuất hiện lơ lửng mềm mại quanh màn hình
        const appear = clamp(elapsed / 0.42, 0, 1);
        const u = clamp(raw, 0, 1);
        const e = easeOutQuint(u);
        const inv = 1 - e;

        // Đường cong bậc hai (Quadratic Bezier)
        const drift = u <= 0 ? Math.sin(elapsed * 1.4 + p.startRot * 5) * 6 : 0;
        const x = inv * inv * p.startX + 2 * inv * e * p.ctrlX + e * e * targetCx + drift;
        const y = inv * inv * p.startY + 2 * inv * e * p.ctrlY + e * e * targetCy + drift * 0.6;
        const rot = p.startRot * inv;
        const scale = p.startScale + (1 - p.startScale) * easeOutCubic(u);
        const alpha = appear * (0.28 + 0.72 * easeOutCubic(clamp(u * 1.6, 0, 1)));

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.scale(scale, scale);
        ctx.drawImage(sp.canvas, -(sp.pad + sp.cellW / 2), -(sp.pad + sp.cellH / 2), sp.drawW, sp.drawH);
        ctx.restore();
      }

      // 4. Khi tất cả 80 mảnh đã khớp → hòa tan đường nối + vệt sáng lướt qua + bàn giao cho 3D Card
      if (!finishing && lockedCount === pieces.length && elapsed >= totalAssembleTime) {
        finishing = true;
        finishAt = now;
        finishElapsed = 0;
        Sky.burst(rx + rw / 2, ry + rh * 0.45, W < 640 ? 22 : 34);
      }

      if (finishing && fullCanvas) {
        finishElapsed = Math.max(0, (now - finishAt) / 1000);
        const dissolve = clamp(finishElapsed / 0.42, 0, 1);

        // Vẽ bức ảnh hoàn chỉnh mượt mà đè lên để xóa dần đường nối giữa 80 mảnh
        ctx.save();
        ctx.globalAlpha = dissolve;
        ctx.drawImage(fullCanvas, rx, ry, rw, rh);

        // Vệt sáng vàng hồng lướt chéo ngang bức ảnh vừa ghép xong
        const sheenT = clamp((finishElapsed - 0.05) / 0.72, 0, 1);
        if (sheenT > 0 && sheenT < 1) {
          roundRectPath(ctx, rx, ry, rw, rh, cardRadius);
          ctx.clip();
          const sweepX = rx - rw * 0.4 + (rw * 1.8) * easeOutCubic(sheenT);
          const grad = ctx.createLinearGradient(sweepX - rw * 0.25, ry, sweepX + rw * 0.25, ry + rh);
          grad.addColorStop(0, "rgba(255, 255, 255, 0)");
          grad.addColorStop(0.48, "rgba(255, 250, 244, 0.58)");
          grad.addColorStop(0.55, "rgba(247, 195, 210, 0.28)");
          grad.addColorStop(1, "rgba(255, 255, 255, 0)");
          ctx.fillStyle = grad;
          ctx.fillRect(rx, ry, rw, rh);
        }
        ctx.restore();

        // Kích hoạt 3D Gallery Card ngay bên dưới ở thời điểm bức ảnh đã sáng rực
        if (finishElapsed >= 0.62 && onDone) {
          const cb = onDone;
          onDone = null;
          cb();
          cv.classList.remove("is-visible");
        }
        if (finishElapsed >= 1.15) {
          active = false;
          finishing = false;
          ctx.clearRect(0, 0, W, H);
          return;
        }
      }

      // 5. Hạt sáng nhỏ lóe lên khi mảnh ghép khớp vào vị trí
      if (sparkles.length) {
        sparkles = sparkles.filter((s) => {
          s.life += dt;
          if (s.life >= s.max) return false;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.vx *= Math.exp(-3 * dt);
          s.vy *= Math.exp(-3 * dt);
          const p = s.life / s.max;
          const a = Math.sin(p * Math.PI);
          drawSparkleStar(ctx, s.x, s.y, s.r * (0.6 + 0.5 * a), a * 0.95, s.color);
          return true;
        });
      }
    }

    return { resize, start, cancel, step };
  })();

  /* ------------------------------------------------------------------------
     3D Gallery Card xoay được + câu hỏi ở mặt sau
     ---------------------------------------------------------------------- */
  const GalleryCard = (() => {
    const CFG = {
      drag: 0.42,
      damping: 2.6,
      maxSpin: 900,
      hoverTilt: 12,
      tiltRate: 7,
      goalRate: 6.5,
      floatAmp: 0.011,
      tapMs: 260,
      tapSlop: 8,
    };

    const st = {
      yaw: 0, pitch: 0,
      vy: 0, vp: 0,
      tx: 0, ty: 0,
      px: 0, py: 0,
      hover: false,
      dragging: false,
      goal: null,
      idle: 1,
      w: 440, h: 288,
      ratio: 1550 / 1014,
      ready: false,
      backShown: false,
    };

    function fit() {
      const vv = window.visualViewport;
      const vw = (vv && vv.width) || innerWidth;
      const vh = (vv && vv.height) || innerHeight;
      const landscapeShort = vh < 560 && vw > vh;
      const padX = vw < 640 ? 40 : 64;
      const reserveY = landscapeShort ? 132 : (vw < 640 ? 235 : 275);
      const maxW = vw < 640 ? 480 : 610;
      const availW = Math.max(220, Math.min(vw - padX, maxW));
      const availH = Math.max(150, vh - reserveY);
      const w = clamp(Math.min(availW, availH * st.ratio), 220, maxW);

      el.pcScene.style.setProperty("--card-w", w.toFixed(1) + "px");
      el.pcScene.style.setProperty("--card-ratio", st.ratio.toFixed(4));
      el.cardStage.style.setProperty("--card-w", w.toFixed(1) + "px");
      st.w = w;
      st.h = w / st.ratio;
    }

    function syncFlipLabel() {
      const isBack = Math.abs(wrap180(st.yaw)) > 90;
      if (isBack !== st.backShown) {
        st.backShown = isBack;
        el.flipLabel.textContent = isBack
          ? (reviewCfg.flipToFrontLabel || "Xem mặt ảnh")
          : (reviewCfg.flipToBackLabel || "Lật xem câu hỏi");
      }
    }

    function resetImmediate() {
      st.yaw = 0; st.pitch = 0;
      st.vy = 0; st.vp = 0;
      st.tx = 0; st.ty = 0;
      st.goal = null;
      st.dragging = false;
      st.hover = false;
      st.backShown = false;
      el.flipLabel.textContent = reviewCfg.flipToBackLabel || "Lật xem câu hỏi";
      el.pcCard.style.transform = "translate3d(0,0,0) rotateX(0deg) rotateY(0deg)";
    }

    function setReady(flag) {
      st.ready = flag;
      el.cardStage.classList.toggle("is-ready", flag);
      el.reviewActions.classList.toggle("is-visible", flag);
      if (flag) {
        el.reviewHint.textContent = (isTouch || innerWidth < 640)
          ? (reviewCfg.hintTouch || "Kéo để xoay 3D · Chạm để lật xem câu hỏi mặt sau")
          : (reviewCfg.hintPointer || "Kéo để xoay 3D · Chạm để lật mặt sau · Nhấp đúp để đặt lại");
      }
    }

    function flip() {
      if (!st.ready) return;
      st.vy = st.vp = 0;
      st.goal = {
        yaw: (Math.round(st.yaw / 180) + 1) * 180,
        pitch: Math.round(st.pitch / 360) * 360,
      };
    }

    function resetView() {
      if (!st.ready) return;
      st.vy = st.vp = 0;
      st.goal = {
        yaw: Math.round(st.yaw / 360) * 360,
        pitch: Math.round(st.pitch / 360) * 360,
      };
    }

    function initInput() {
      let drag = null;
      let lastTap = 0;
      let tapTimer = 0;

      el.pcScene.addEventListener("pointerdown", (e) => {
        if (!st.ready) return;
        if (e.pointerType === "mouse" && e.button !== 0) return;
        if (drag) return;
        drag = {
          id: e.pointerId,
          lx: e.clientX, ly: e.clientY,
          lt: performance.now(),
          sx: e.clientX, sy: e.clientY,
          moved: false,
        };
        st.dragging = true;
        st.goal = null;
        st.vy = st.vp = 0;
        el.pcScene.classList.add("is-dragging");
        try { el.pcScene.setPointerCapture(e.pointerId); } catch (_) {}
      });

      el.pcScene.addEventListener("pointermove", (e) => {
        if (!st.ready) return;
        if (drag && e.pointerId === drag.id) {
          const now = performance.now();
          const dx = e.clientX - drag.lx;
          const dy = e.clientY - drag.ly;
          const dt = Math.max(1, now - drag.lt) / 1000;
          if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > CFG.tapSlop) {
            drag.moved = true;
            clearTimeout(tapTimer);
          }
          const dYaw = dx * CFG.drag;
          const dPitch = -dy * CFG.drag;
          st.yaw += dYaw;
          st.pitch += dPitch;
          st.vy = clamp(st.vy * 0.5 + (dYaw / dt) * 0.5, -CFG.maxSpin, CFG.maxSpin);
          st.vp = clamp(st.vp * 0.5 + (dPitch / dt) * 0.5, -CFG.maxSpin, CFG.maxSpin);
          drag.lx = e.clientX;
          drag.ly = e.clientY;
          drag.lt = now;
        } else if (!drag && e.pointerType === "mouse") {
          const r = el.pcScene.getBoundingClientRect();
          st.px = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
          st.py = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
          st.hover = true;
        }
      });

      const onUp = (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const now = performance.now();
        if (now - drag.lt > 90) st.vy = st.vp = 0;
        if (e.type === "pointerup" && !drag.moved) {
          if (now - lastTap < CFG.tapMs) {
            lastTap = 0;
            clearTimeout(tapTimer);
            resetView();
          } else {
            lastTap = now;
            tapTimer = setTimeout(flip, CFG.tapMs);
          }
        } else {
          lastTap = 0;
        }
        st.dragging = false;
        drag = null;
        el.pcScene.classList.remove("is-dragging");
        try { el.pcScene.releasePointerCapture(e.pointerId); } catch (_) {}
      };

      el.pcScene.addEventListener("pointerup", onUp);
      el.pcScene.addEventListener("pointercancel", onUp);
      el.pcScene.addEventListener("pointerleave", () => { st.hover = false; });
      el.pcScene.addEventListener("contextmenu", (e) => e.preventDefault());

      el.pcCard.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          flip();
        }
      });

      el.pcFrontImg.addEventListener("load", () => {
        if (el.pcFrontImg.naturalWidth && el.pcFrontImg.naturalHeight) {
          st.ratio = el.pcFrontImg.naturalWidth / el.pcFrontImg.naturalHeight;
          fit();
        }
      });
      if (el.pcFrontImg.complete && el.pcFrontImg.naturalWidth) {
        st.ratio = el.pcFrontImg.naturalWidth / el.pcFrontImg.naturalHeight;
      }
    }

    function step(dt, t) {
      if (!st.ready || !el.review.classList.contains("is-active")) return;

      if (st.goal) {
        const k = 1 - Math.exp(-CFG.goalRate * dt);
        st.yaw += (st.goal.yaw - st.yaw) * k;
        st.pitch += (st.goal.pitch - st.pitch) * k;
        if (Math.abs(st.goal.yaw - st.yaw) < 0.05 && Math.abs(st.goal.pitch - st.pitch) < 0.05) {
          st.yaw = ((st.goal.yaw % 360) + 360) % 360;
          st.pitch = ((st.goal.pitch % 360) + 360) % 360;
          st.goal = null;
        }
      } else if (!st.dragging) {
        st.yaw += st.vy * dt;
        st.pitch += st.vp * dt;
        const damp = Math.exp(-CFG.damping * dt);
        st.vy *= damp;
        st.vp *= damp;
        if (Math.abs(st.vy) < 1) st.vy = 0;
        if (Math.abs(st.vp) < 1) st.vp = 0;
      }

      let tx = 0, ty = 0;
      if (!st.dragging && st.hover) {
        tx = -st.py * CFG.hoverTilt;
        ty = st.px * CFG.hoverTilt;
      }
      const k = 1 - Math.exp(-CFG.tiltRate * dt);
      st.tx += (tx - st.tx) * k;
      st.ty += (ty - st.ty) * k;
      const idleTarget = st.dragging || st.goal ? 0.25 : 1;
      st.idle += (idleTarget - st.idle) * k;

      const amp = reduceMotion ? 0 : st.idle;
      const fy = Math.sin(t * 1.15) * CFG.floatAmp * st.w * amp;
      const frx = Math.sin(t * 0.85) * 1.5 * amp;
      const fry = Math.cos(t * 0.7) * 2.1 * amp;
      const rx = st.pitch + st.tx + frx;
      const ry = st.yaw + st.ty + fry;

      el.pcCard.style.transform =
        `translate3d(0,${fy.toFixed(2)}px,0) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg)`;

      const devX = wrapDev(rx), devY = wrapDev(ry);
      const nx = clamp(devY / 32, -1, 1);
      const ny = clamp(-devX / 32, -1, 1);
      const cosY = Math.cos(devY * RAD);
      const facing = Math.cos(devX * RAD) * cosY;
      const mag = Math.min(1, Math.hypot(devX, devY) / 35);

      const cs = el.pcCard.style;
      cs.setProperty("--mx", (50 + nx * 50).toFixed(1) + "%");
      cs.setProperty("--my", (50 + ny * 50).toFixed(1) + "%");
      cs.setProperty("--sx", (50 - nx * 30).toFixed(1) + "%");
      cs.setProperty("--glare", (facing * (0.28 + 0.72 * mag)).toFixed(3));

      const squash = 0.35 + 0.65 * Math.max(0, cosY);
      el.cardShadow.style.transform = `translate(calc(-50% + ${(-nx * st.w * 0.08).toFixed(1)}px), 0) scaleX(${squash.toFixed(3)})`;
      el.cardAura.style.transform = `translate(calc(-50% + ${(nx * 18).toFixed(1)}px), calc(-50% + ${(-ny * 18).toFixed(1)}px))`;

      syncFlipLabel();
    }

    return { fit, initInput, resetImmediate, setReady, flip, resetView, step };
  })();

  /* ------------------------------------------------------------------------
     Vòng lặp chính
     ---------------------------------------------------------------------- */
  let last = performance.now();
  let clock = 0;
  let raf = 0;

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    clock += dt;
    Parallax.step(dt, clock);
    Sky.draw(dt, clock);
    PuzzleShow.step(dt, now);
    GalleryCard.step(dt, clock);
    raf = requestAnimationFrame(frame);
  }

  function startLoop() {
    cancelAnimationFrame(raf);
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------------
     Chuyển màn giữa 3 panel: Main -> Gift -> Review (80 mảnh ghép + 3D Card)
     ---------------------------------------------------------------------- */
  let busy = false;

  function show(next, onEnter) {
    const cur = document.querySelector(".panel.is-active");
    if (busy || !cur || cur === next) return;
    busy = true;
    if (cur === el.review) {
      PuzzleShow.cancel();
      GalleryCard.setReady(false);
    }
    cur.classList.add("is-leaving");
    setTimeout(() => {
      cur.classList.remove("is-active", "is-leaving");
      cur.setAttribute("aria-hidden", "true");
      cur.inert = true;
      next.inert = false;
      next.removeAttribute("aria-hidden");
      next.classList.add("is-active");
      if (next === el.main) requestAnimationFrame(fitTitle);
      if (next === el.review) {
        GalleryCard.fit();
        GalleryCard.resetImmediate();
      }
      const focusTarget =
        next === el.gift ? el.giftTitle :
        next === el.review ? el.reviewTitle :
        el.title;
      focusTarget.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
      busy = false;
      if (onEnter) onEnter();
    }, reduceMotion ? 0 : 560);
  }

  function launchReviewSequence() {
    GalleryCard.fit();
    GalleryCard.resetImmediate();
    GalleryCard.setReady(false);
    // Chờ tiêu đề "Cùng xem lại nhé" hiện lên nhẹ nhàng rồi 80 mảnh puzzle bay vào ghép
    setTimeout(() => {
      if (!el.review.classList.contains("is-active")) return;
      PuzzleShow.start(() => {
        GalleryCard.resetImmediate();
        GalleryCard.setReady(true);
      });
    }, reduceMotion ? 0 : 280);
  }

  function ripple(btn, e) {
    const r = btn.getBoundingClientRect();
    const x = (e.clientX || r.left + r.width / 2) - r.left;
    const y = (e.clientY || r.top + r.height / 2) - r.top;
    const s = document.createElement("span");
    s.className = "ripple";
    s.style.left = x + "px";
    s.style.top = y + "px";
    btn.appendChild(s);
    setTimeout(() => s.remove(), 800);
  }

  // Nút "Tiếp tục" ở Màn 1 -> sang Màn 2 ("Bạn thật tuyệt vời!")
  el.cont.addEventListener("click", (e) => {
    if (busy) return;
    ripple(el.cont, e);
    const r = el.cont.getBoundingClientRect();
    Sky.burst(r.left + r.width / 2, r.top + r.height / 2, innerWidth < 640 ? 28 : 42);
    navigator.vibrate && navigator.vibrate(12);
    setTimeout(() => show(el.gift), reduceMotion ? 0 : 240);
  });

  // Nút "Tiếp tục" ở Màn 2 -> sang Màn 3 ("Cùng xem lại nhé")
  el.toReview.addEventListener("click", (e) => {
    if (busy) return;
    ripple(el.toReview, e);
    const r = el.toReview.getBoundingClientRect();
    Sky.burst(r.left + r.width / 2, r.top + r.height / 2, innerWidth < 640 ? 24 : 36);
    navigator.vibrate && navigator.vibrate(12);

    const url = ((C.gift && C.gift.continueUrl) || "").trim();
    if (url) {
      setTimeout(() => document.body.classList.add("is-leaving-page"), 300);
      setTimeout(() => { location.href = url; }, reduceMotion ? 0 : 1000);
      return;
    }
    setTimeout(() => show(el.review, launchReviewSequence), reduceMotion ? 0 : 240);
  });

  // Nút "Xem lại" ở Màn 2 -> về Màn 1
  el.back.addEventListener("click", () => {
    show(el.main);
    setTimeout(() => Sky.rain(innerWidth < 640 ? 22 : 34), 1300);
  });

  // Các nút ở Màn 3
  el.btnFlip.addEventListener("click", () => GalleryCard.flip());
  el.btnReplayPuzzle.addEventListener("click", () => {
    if (busy) return;
    PuzzleShow.cancel();
    launchReviewSequence();
  });
  el.btnBackGift.addEventListener("click", () => {
    show(el.gift);
  });

  /* ------------------------------------------------------------------------
     Khởi động
     ---------------------------------------------------------------------- */
  applyContent();
  fitTitle();
  GalleryCard.initInput();
  GalleryCard.fit();
  Sky.resize();
  PuzzleShow.resize();

  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTitle);

  let resizeTimer = 0;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      Sky.resize();
      PuzzleShow.resize();
      fitTitle();
      GalleryCard.fit();
      if (reduceMotion) Sky.draw(0, 0);
    }, 120);
  };
  addEventListener("resize", onResize);
  if (window.visualViewport) window.visualViewport.addEventListener("resize", onResize);

  if (reduceMotion) {
    Sky.draw(0, 0);
  } else {
    startLoop();
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) cancelAnimationFrame(raf);
      else startLoop();
    });
    setTimeout(Sky.cannons, 1500);
  }
})();
