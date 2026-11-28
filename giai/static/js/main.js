/* ==========================================================================
   GIẢI — Quyển sách 3D tương tác trực tiếp bằng tay (main.js)
   - Camera lò xo giảm chấn tới hạn (critically-damped spring) tự nhiên như mắt & tay người đọc
   - Người đọc tự tay kéo lật từng trang 1:1 (kéo trái để lật tới, kéo phải để lật lùi)
   - Trên điện thoại: kéo mượt 1:1 giữa trang trái <-> trang phải và lật trang 3D tự nhiên
   - Khóa mật mã từng chương: không thể lật qua nếu chưa giải mã; nhập đúng sẽ tự động lật sang chương kế
   ========================================================================== */
(() => {
  "use strict";

  const CFG = window.GIAI_CONFIG;
  const ASSETS = window.GIAI_ASSETS || {};
  const SFX = window.GiaiSound;
  const FX = window.GiaiFX;
  const SCENES = window.GiaiScenes;
  const SOLUTIONS = window.GiaiSolutions || { has: () => false, play: () => ({ done: Promise.resolve(), skipToEnd() {}, destroy() {} }) };

  const $ = (s) => document.querySelector(s);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isMobile = () => innerWidth <= 760;

  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

  /* ========================================================================
     Bản đồ toàn bộ 10 đôi trang vật lý của quyển sách Giai.pdf
     ======================================================================== */
  const SPREADS = [
    { L: 2,  R: 3,  label: "Giải · Trang mở đầu",            chIdx: -1 },
    { L: 4,  R: 5,  label: "Lời đề từ",                      chIdx: -1 },
    { L: 6,  R: 7,  label: "Mục lục & Lời giới thiệu",       chIdx: -1 },
    { L: 8,  R: 9,  label: "Chương một · Ngày Sinh Nhật",    chIdx: 0, lockChapter: 1 },
    { L: 10, R: 11, label: "Chương hai · Dấu Vết Thời Gian", chIdx: 1 },
    { L: 12, R: 13, label: "Chương hai · Dấu Vết Thời Gian", chIdx: 1 },
    { L: 14, R: 15, label: "Chương hai · Dấu Vết Thời Gian", chIdx: 1, lockChapter: 2 },
    { L: 16, R: 17, label: "Chương ba · Jake",               chIdx: 2, lockChapter: 3 },
    { L: 18, R: 19, label: "Chương bốn · Có mã là được",     chIdx: 3, lockChapter: 4 },
    { L: 20, R: 21, label: "Chương năm · Tìm kiếm đích đến", chIdx: 4, isFinaleSpread: true },
  ];

  const el = {
    theater: $("#theater"),
    glow: $("#glow"),
    beam: $(".projector-beam"),
    viewport: $("#viewport"),
    camera: $("#camera"),
    book: $("#book"),
    closed: $("#closed"),
    pageL: $("#pageL"),
    pageR: $("#pageR"),
    leaf: $("#leaf"),
    leafFront: $("#leafFront"),
    leafBack: $("#leafBack"),
    leafShadeF: $("#leafShadeF"),
    leafShadeB: $("#leafShadeB"),

    opening: $("#opening"),
    btnOpen: $("#btn-open"),

    titlecard: $("#titlecard"),
    tcRoman: $("#tc-roman"),
    tcTitle: $("#tc-title"),
    tcDate: $("#tc-date"),

    gateLayer: $("#gate-layer"),
    gateForm: $("#gate-form"),
    gateChapter: $("#gate-chapter"),
    gateLabel: $("#gate-label"),
    gateHint: $("#gate-hint"),
    gateInput: $("#gate-input"),
    gateError: $("#gate-error"),
    gateSubmit: $("#gate-submit"),
    gatePeek: $("#gate-peek"),
    gatePeekLabel: $("#gate-peek-label"),

    hud: $("#hud"),
    hudChapter: $("#hud-chapter"),
    hudFolioBtn: $("#hud-folio-btn"),
    hudDots: Array.from(document.querySelectorAll("#hud-dots span")),
    hudBtn: $("#hud-btn"),
    hudLabel: $("#hud-label"),

    btnSkip: $("#btn-skip"),
    btnReplay: $("#btn-replay"),
    btnSound: $("#btn-sound"),
    sceneRoot: $("#scene-root"),
  };

  let cornerReplayHandler = null;
  function setCornerReplay(fn, title = "Phát lại") {
    cornerReplayHandler = fn || null;
    if (!el.btnReplay) return;
    el.btnReplay.hidden = !fn;
    el.btnReplay.title = title;
    el.btnReplay.setAttribute("aria-label", title);
  }

  let finaleSkipHandler = null;
  function setCornerSkip(fn) {
    finaleSkipHandler = typeof fn === "function" ? fn : null;
    if (el.btnSkip) el.btnSkip.hidden = !finaleSkipHandler;
  }

  setCornerSkip(null);
  setCornerReplay(null);

  /* ========================================================================
     Tải & giải mã âm thầm toàn bộ ảnh các chương kế tiếp (tránh chớp trống khi mở cảnh)
     ======================================================================== */
  const decodedImages = new Map(); // url -> { img, promise, ready }

  function warmImageUrl(url, { urgent = false } = {}) {
    if (!url) return Promise.resolve(null);
    const existing = decodedImages.get(url);
    if (existing) {
      if (urgent && existing.img && "fetchPriority" in existing.img && !existing.ready) {
        try { existing.img.fetchPriority = "high"; } catch (_) {}
      }
      return existing.promise;
    }

    const im = new Image();
    im.decoding = "async";
    if ("fetchPriority" in im) {
      try { im.fetchPriority = urgent ? "high" : "low"; } catch (_) {}
    }

    const entry = { img: im, ready: false, promise: null };
    entry.promise = new Promise((resolve) => {
      const finish = () => {
        if (im.naturalWidth > 0 && typeof im.decode === "function") {
          im.decode().catch(() => {}).finally(() => {
            entry.ready = true;
            resolve(im);
          });
        } else {
          entry.ready = true;
          resolve(im);
        }
      };
      im.addEventListener("load", finish, { once: true });
      im.addEventListener("error", () => {
        entry.ready = true;
        resolve(null);
      }, { once: true });
      im.src = url;
      if (im.complete) finish();
    });

    decodedImages.set(url, entry);
    return entry.promise;
  }

  function chapterImageUrls(chapterId) {
    if (chapterId === 2) return Array.isArray(ASSETS.memories) ? ASSETS.memories.filter(Boolean) : [];
    if (chapterId === 3) return [ASSETS.jakeFront, ASSETS.jakeBack].filter(Boolean);
    if (chapterId === 4) return [ASSETS.puzzle].filter(Boolean);
    return [];
  }

  function preloadChapterAssets(chapterId, { urgent = false } = {}) {
    const urls = chapterImageUrls(chapterId);
    if (!urls.length) return Promise.resolve([]);
    return Promise.all(urls.map((u) => warmImageUrl(u, { urgent })));
  }

  function waitChapterAssets(chapterId, timeoutMs = 2200) {
    const p = preloadChapterAssets(chapterId, { urgent: true });
    return Promise.race([p, new Promise((r) => setTimeout(r, timeoutMs))]);
  }

  let finale3dLoadPromise = null;
  function warmFinale3D() {
    if (window.GiaiFinale3D && finale3dLoadPromise) return finale3dLoadPromise;
    if (!ASSETS.finale3dModule) return Promise.resolve(null);
    if (!finale3dLoadPromise) {
      finale3dLoadPromise = Promise.all([
        import(ASSETS.finale3dModule).catch(() => null),
        ASSETS.chestLidTop ? warmImageUrl(ASSETS.chestLidTop, { urgent: true }) : Promise.resolve(null),
        ASSETS.chestLidSkirt ? warmImageUrl(ASSETS.chestLidSkirt, { urgent: true }) : Promise.resolve(null),
        ASSETS.chestLidBump ? warmImageUrl(ASSETS.chestLidBump, { urgent: true }) : Promise.resolve(null),
        ASSETS.coverFront ? warmImageUrl(ASSETS.coverFront, { urgent: true }) : Promise.resolve(null),
        ASSETS.coverBack ? warmImageUrl(ASSETS.coverBack, { urgent: true }) : Promise.resolve(null),
      ])
        .then(([mod, topImg, skirtImg, bumpImg, coverFrontImg, coverBackImg]) => {
          const api = window.GiaiFinale3D || mod || null;
          if (api && typeof api.setPreloadedImages === "function") {
            api.setPreloadedImages({
              top: topImg,
              skirt: skirtImg,
              bump: bumpImg,
              coverFront: coverFrontImg,
              coverBack: coverBackImg,
            });
          }
          return api;
        })
        .catch(() => null);
    }
    return finale3dLoadPromise;
  }

  let standbyTimer = 0;
  function scheduleFinaleStandby(delayMs = 200) {
    clearTimeout(standbyTimer);
    standbyTimer = setTimeout(() => {
      if (bookMode !== "open" || spreadIdx !== SPREADS.length - 1 || reduceMotion) return;
      warmFinale3D().then((api) => {
        if (bookMode === "open" && spreadIdx === SPREADS.length - 1 && api && typeof api.prepareStandby === "function") {
          api.prepareStandby({ width: innerWidth, height: innerHeight });
        }
      });
    }, delayMs);
  }

  function preloadForSpread(idx) {
    // Luôn nạp sẵn chương hiện tại (nếu có cảnh) và chương kế tiếp để mở cảnh tức thì
    if (idx <= 3) {
      preloadChapterAssets(2, { urgent: idx >= 2 });
    } else if (idx <= 6) {
      preloadChapterAssets(2, { urgent: true });
      preloadChapterAssets(3, { urgent: idx >= 5 });
    } else if (idx === 7) {
      preloadChapterAssets(3, { urgent: true });
      preloadChapterAssets(4, { urgent: true });
      warmFinale3D();
    } else if (idx >= 8) {
      preloadChapterAssets(4, { urgent: true });
      warmFinale3D();
      // Khi người đọc tới Trang cuối (Chương 5): tiền dựng & tiền biên dịch ngầm toàn bộ WebGL theo từng frame rảnh!
      if (idx === SPREADS.length - 1) {
        scheduleFinaleStandby(160);
      }
    }
  }

  // Giải mã ngay 2 ảnh bìa, sau đó nạp âm thầm lần lượt ảnh Chương 2 -> 3 -> 4 (2 ảnh/lượt để không nghẽn nhạc nền)
  Promise.all([ASSETS.coverFront, ASSETS.coverBack].filter(Boolean).map((u) => warmImageUrl(u, { urgent: true })))
    .finally(() => {
      const queue = [
        ...chapterImageUrls(2),
        ...chapterImageUrls(3),
        ...chapterImageUrls(4),
      ];
      let cursor = 0;
      const runWorker = () => {
        if (cursor >= queue.length) return;
        const url = queue[cursor++];
        warmImageUrl(url, { urgent: false }).finally(runWorker);
      };
      setTimeout(() => {
        runWorker();
        runWorker();
      }, 650);
    });

  /* ========================================================================
     Tiện ích thời gian & kích thước
     ======================================================================== */
  let runGen = 0;

  function sleep(ms) {
    const gen = runGen;
    return new Promise((resolve) => {
      if (reduceMotion) { resolve(); return; }
      const start = performance.now();
      function tick() {
        if (gen !== runGen || performance.now() - start >= ms) { resolve(); return; }
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  }

  function pageWidth() {
    return (el.book.offsetWidth || 640) / 2;
  }

  function pageHeight() {
    return el.book.offsetHeight || pageWidth() * 1.418;
  }

  /* ========================================================================
     Dựng nội dung từng trang sách (cache HTML để kéo 60fps không giật)
     ======================================================================== */
  const pageHtmlCache = new Map();

  function pageMarkup(id, side) {
    if (id == null) return "";
    const key = `${id}:${side}`;
    if (pageHtmlCache.has(key)) return pageHtmlCache.get(key);

    const def = CFG.pages[id];
    if (!def) return "";

    const sideCls = side === "left" ? "pg--left" : "pg--right";
    let html = "";
    if (def.kind === "cover") {
      html = `<div class="pg pg--cover ${sideCls}"><img src="${ASSETS.coverFront}" alt="Bìa trước Giải" draggable="false"></div>`;
    } else if (def.kind === "backcover") {
      html = `<div class="pg pg--backcover ${sideCls}"><img src="${ASSETS.coverBack}" alt="Bìa sau Giải" draggable="false"></div>`;
    } else if (def.kind === "endpaper") {
      html = `<div class="pg pg--endpaper ${sideCls}"></div>`;
    } else {
      const bodyHtml = (def.html || "")
        .replaceAll("{{coverFront}}", ASSETS.coverFront || "")
        .replaceAll("{{coverBack}}", ASSETS.coverBack || "");

      html = `
        <div class="pg ${sideCls} ${def.cls || ""}" data-p="${id}">
          <header class="pg-head">
            <span>Giải</span>
            <span class="pg-head__right"><span>${CFG.sign}</span><span>${CFG.author}</span></span>
          </header>
          <div class="pg-body">${bodyHtml}</div>
          <footer class="pg-foot">${typeof id === "number" ? id : ""}</footer>
        </div>
      `;
    }

    pageHtmlCache.set(key, html);
    return html;
  }

  function isReadablePage(id) {
    if (id == null) return false;
    const def = CFG.pages[id];
    return Boolean(def && def.kind === "paper" && (def.html || "").trim().length > 0);
  }

  function chapterById(id) {
    return CFG.chapters.find((c) => c.id === id) || null;
  }

  /* ========================================================================
     Trạng thái sách & tiến trình giải mã
     ======================================================================== */
  let bookMode = "closed-front"; // "closed-front" | "open" | "closed-back" | "transition"
  let spreadIdx = 0;
  let activeSide = "right";      // Trên điện thoại: "left" | "right"
  let solvedChapters = new Set();
  let autoPromptedChapters = new Set();
  let autoGateTimer = 0;
  let finaleCode = "333";
  let isBusy = false;            // Đang trong hoạt cảnh tự động (mở bìa, khói, tự lật sau khi giải đúng)
  let closingAnim = null;        // Trạng thái đóng sách đồng bộ 1 vòng lặp rAF duy nhất (0 xung đột camera, 0 giật!)

  let spread = { L: null, R: null };

  function currentSpreadDef() {
    return SPREADS[spreadIdx] || SPREADS[0];
  }

  function isCurrentSpreadLocked() {
    const def = currentSpreadDef();
    return Boolean(def.lockChapter && !solvedChapters.has(def.lockChapter));
  }

  function setSpreadPages(L, R) {
    spread.L = L;
    spread.R = R;
    el.pageL.innerHTML = pageMarkup(L, "left");
    el.pageR.innerHTML = pageMarkup(R, "right");
    el.pageL.classList.toggle("is-empty", L == null);
    el.pageR.classList.toggle("is-empty", R == null);
  }

  /* ========================================================================
     CAMERA LÒ XO GIẢM CHẤN TỚI HẠN (Critically-damped Spring Physics)
     Chuyển động mềm, có quán tính thật như cầm quyển sách trên tay
     ======================================================================== */
  function makeSpring(v = 0) {
    return { p: v, v: 0, t: v };
  }

  function snapSpring(s, v) {
    s.p = s.t = v;
    s.v = 0;
  }

  function stepSpring(s, dt, omega = 5.4, zeta = 0.98) {
    const accel = omega * omega * (s.t - s.p) - 2 * zeta * omega * s.v;
    s.v += accel * dt;
    s.p += s.v * dt;
  }

  const cam = {
    x: makeSpring(0),
    y: makeSpring(-76),
    scale: makeSpring(0.78),
    rx: makeSpring(6),
    ry: makeSpring(0),
    rz: makeSpring(0),
    omega: 5.4,
    zeta: 0.98,
  };

  function setCamTarget(shot, { omega = 5.4, zeta = 0.98 } = {}) {
    cam.omega = omega;
    cam.zeta = zeta;
    if (shot.x != null) cam.x.t = shot.x;
    if (shot.y != null) cam.y.t = shot.y;
    if (shot.scale != null) cam.scale.t = shot.scale;
    if (shot.rx != null) cam.rx.t = shot.rx;
    if (shot.ry != null) cam.ry.t = shot.ry;
    if (shot.rz != null) cam.rz.t = shot.rz;
  }

  function snapCam(shot) {
    snapSpring(cam.x, shot.x);
    snapSpring(cam.y, shot.y);
    snapSpring(cam.scale, shot.scale);
    snapSpring(cam.rx, shot.rx);
    snapSpring(cam.ry, shot.ry);
    snapSpring(cam.rz, shot.rz || 0);
  }

  /* Tư thế camera tự nhiên theo góc nhìn con người đọc sách */
  function openingShot() {
    const pw = pageWidth();
    const ph = pageHeight();
    if (innerWidth >= 900) {
      const fitScale = clamp((innerHeight * 0.72) / Math.max(220, ph), 0.7, 0.9);
      const rightShift = Math.min(innerWidth * 0.17, 230);
      return {
        x: -0.5 * pw * fitScale + rightShift,
        y: 0,
        scale: fitScale,
        rx: 5.0,
        ry: -4.0,
        rz: -1.2,
      };
    }
    const reserveBottom = 224;
    const availH = Math.max(220, innerHeight - reserveBottom - 36);
    const fitScale = clamp(availH / Math.max(200, ph), 0.56, 0.78);
    const centerShiftY = -Math.round(reserveBottom * 0.44);
    return {
      x: -0.5 * pw * fitScale,
      y: centerShiftY,
      scale: fitScale,
      rx: 5.2,
      ry: 0,
      rz: -1.2,
    };
  }

  function readingShot(side = activeSide, { close = false } = {}) {
    const pw = pageWidth();
    if (isMobile()) {
      const s = close ? 1.03 : 1.0;
      const isLeft = side === "left";
      return {
        x: (isLeft ? 0.5 : -0.5) * pw * s,
        y: -18,
        scale: s,
        rx: 2.4,
        ry: isLeft ? 2.0 : -2.0,
        rz: 0,
      };
    }
    // Desktop: tư thế đọc sách trọn đôi trang rất tự nhiên, nghiêng rất nhẹ hướng về trang đang giải mã
    const def = currentSpreadDef();
    const lean = close ? -0.1 * pw : (isReadablePage(def.L) ? 0 : -0.05 * pw);
    const s = close ? 1.04 : 0.99;
    return {
      x: lean,
      y: -8,
      scale: s,
      rx: close ? 4.6 : 5.6,
      ry: close ? -2.8 : 0,
      rz: 0,
    };
  }

  function finaleShot(admiring = false) {
    const pw = pageWidth();
    if (!admiring && innerWidth >= 920) {
      const s = 0.92;
      return {
        x: 0.5 * pw * s - Math.min(innerWidth * 0.22, 260),
        y: -6,
        scale: s,
        rx: 5.0,
        ry: 8,
        rz: -1.2,
      };
    }
    const s = isMobile() ? 0.88 : 0.96;
    return {
      x: 0.5 * pw * s,
      y: isMobile() ? -14 : -8,
      scale: s,
      rx: 5.0,
      ry: 0,
      rz: 0,
    };
  }

  /* Cận cảnh trang phải khi hiển thị lời giải từng bước ngay trên mặt giấy */
  function solutionShot() {
    const pw = pageWidth();
    const s = isMobile() ? 1.04 : 1.15;
    return {
      x: -0.5 * pw * s,
      y: isMobile() ? -24 : -18,
      scale: s,
      rx: isMobile() ? 2.0 : 3.2,
      ry: 0,
      rz: 0,
    };
  }

  /* Trạng thái tờ giấy đang được kéo hoặc tự động lật (góc 0° -> -180°) */
  const leafSt = {
    active: false,
    deg: 0,
    dragSlideX: null, // khi đang kéo 1:1 trang trái <-> trang phải trên điện thoại
  };

  function applyLeafTransform(deg) {
    leafSt.deg = deg;
    const raw = clamp(Math.abs(deg) / 180, 0, 1);
    const shadowAmt = Math.sin(raw * Math.PI);
    const frontOp = deg > -90 ? shadowAmt * 0.44 : 0;
    const backOp = deg <= -90 ? shadowAmt * 0.44 : 0;

    el.leaf.style.transform = `translate3d(0, 0, 3px) rotateY(${deg.toFixed(2)}deg)`;
    el.leafShadeF.style.opacity = frontOp.toFixed(3);
    el.leafShadeB.style.opacity = backOp.toFixed(3);
  }

  /* ========================================================================
     Cập nhật HUD, gợi ý kéo trang & khóa chương
     ======================================================================== */
  function updateUI() {
    if (bookMode !== "open") {
      el.hud.classList.remove("is-visible");
      el.viewport.classList.remove("is-draggable");
      if (!unmountScene) setCornerReplay(null);
      return;
    }

    const def = currentSpreadDef();
    const locked = isCurrentSpreadLocked();
    const canDrag = !isBusy && (!gateState.active || gateState.peeking);

    preloadForSpread(spreadIdx);

    el.viewport.classList.toggle("is-draggable", canDrag);
    el.hud.classList.add("is-visible");
    el.hudChapter.textContent = def.label;

    if (el.hudFolioBtn) {
      const twoReadable = isMobile() && isReadablePage(def.L) && isReadablePage(def.R) && canDrag;
      if (twoReadable) {
        el.hudFolioBtn.hidden = false;
        el.hudFolioBtn.textContent = activeSide === "left"
          ? `Tr. ${def.L} / ${def.R} →`
          : `← Tr. ${def.L} / ${def.R}`;
      } else {
        el.hudFolioBtn.hidden = true;
      }
    }

    // Thanh tiến độ 5 chương tối giản
    el.hudDots.forEach((dot, i) => {
      const chId = i + 1;
      dot.classList.toggle("is-done", solvedChapters.has(chId));
      dot.classList.toggle("is-current", def.chIdx === i);
    });

    // Biểu tượng phát lại tinh tế ở góc trên bên phải khi xem lại chương đã mở khóa
    const ch = def.lockChapter ? chapterById(def.lockChapter) : null;
    const canRewatch = Boolean(ch && (ch.scene || SOLUTIONS.has(ch.id)) && solvedChapters.has(ch.id) && canDrag);
    if (canRewatch) {
      const label =
        ch.scene === "film" ? "Xem lại cuộn phim"
          : ch.scene === "jake" ? "Xem lại Photocard"
            : ch.scene === "puzzle" ? "Xem lại ghép tranh 3D"
              : "Xem lại lời giải";
      setCornerReplay(() => rewatchCurrentScene(), label);
    } else if (!unmountScene && !activeSolution) {
      setCornerReplay(null);
    }

    // Chỉ hiển thị nút hành động duy nhất khi thực sự cần (nhập mật mã / khép sách kết thúc)
    if (locked && (!gateState.active || gateState.peeking)) {
      el.hudLabel.textContent = "Nhập mật mã";
      el.hudBtn.hidden = false;
    } else if (def.isFinaleSpread && canDrag && (!isMobile() || activeSide === "right")) {
      el.hudLabel.textContent = "Khép lại hành trình";
      el.hudBtn.hidden = false;
    } else {
      el.hudBtn.hidden = true;
    }
  }

  /* ========================================================================
     Tự động hiện ô nhập mật mã nhẹ nhàng lần đầu đọc xong câu hỏi (có thể xem lại trang)
     ======================================================================== */
  function cancelAutoGate() {
    clearTimeout(autoGateTimer);
    autoGateTimer = 0;
  }

  function maybeScheduleAutoGate() {
    cancelAutoGate();
    if (bookMode !== "open" || isBusy || gateState.active) return;
    const def = currentSpreadDef();
    if (!def.lockChapter || solvedChapters.has(def.lockChapter)) return;
    if (autoPromptedChapters.has(def.lockChapter)) return;
    // Trên điện thoại: chỉ tự hiện sau khi người dùng đã kéo sang trang phải (chứa câu hỏi / công thức)
    if (isMobile() && activeSide !== "right") return;

    autoGateTimer = setTimeout(() => {
      if (bookMode !== "open" || isBusy || gateState.active || pageDrag) return;
      const cur = currentSpreadDef();
      if (cur.lockChapter && !solvedChapters.has(cur.lockChapter)) {
        autoPromptedChapters.add(cur.lockChapter);
        openCodeGate(chapterById(cur.lockChapter));
      }
    }, 2400);
  }

  /* ========================================================================
     CỬ CHỈ KÉO LẬT TRANG BẰNG TAY 1:1 (Mouse & Touch)
     ======================================================================== */
  let pageDrag = null;

  function beginLeafDragForward(nextDef) {
    el.leafFront.innerHTML = pageMarkup(spread.R, "right");
    el.leafBack.innerHTML = pageMarkup(nextDef.L, "left");
    el.pageR.innerHTML = pageMarkup(nextDef.R, "right");
    el.pageR.classList.toggle("is-empty", nextDef.R == null);
    el.leaf.classList.add("is-turning");
    leafSt.active = true;
    applyLeafTransform(0);
  }

  function beginLeafDragBackward(prevDef) {
    el.leafFront.innerHTML = pageMarkup(prevDef.R, "right");
    el.leafBack.innerHTML = pageMarkup(spread.L, "left");
    el.pageL.innerHTML = pageMarkup(prevDef.L, "left");
    el.pageL.classList.toggle("is-empty", prevDef.L == null);
    el.leaf.classList.add("is-turning");
    leafSt.active = true;
    applyLeafTransform(-180);
  }

  /* Lò xo mượt hoàn tất (hoặc thả rơi về) cú lật tờ giấy theo vận tốc tay thả */
  function settleLeafSpring(startDeg, targetDeg, startDegVel = 0, onBeforeHide) {
    const gen = runGen;
    if (reduceMotion) {
      applyLeafTransform(targetDeg);
      if (onBeforeHide) onBeforeHide();
      el.leaf.classList.remove("is-turning");
      leafSt.active = false;
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      let deg = startDeg;
      let vel = clamp(startDegVel, -950, 950);
      let last = performance.now();
      const omega = 9.2;
      const zeta = 0.96;

      function step(now) {
        if (gen !== runGen) {
          el.leaf.classList.remove("is-turning");
          leafSt.active = false;
          resolve();
          return;
        }
        const dt = Math.min(0.04, (now - last) / 1000 || 0.016);
        last = now;

        const a = omega * omega * (targetDeg - deg) - 2 * zeta * omega * vel;
        vel += a * dt;
        deg += vel * dt;

        // Kẹp gọn trong biên vật lý của gáy sách [-180°, 0°]
        if (deg < -180) { deg = -180; vel = 0; }
        if (deg > 0) { deg = 0; vel = 0; }

        applyLeafTransform(deg);

        if (Math.abs(targetDeg - deg) < 0.35 && Math.abs(vel) < 12) {
          applyLeafTransform(targetDeg);
          if (onBeforeHide) onBeforeHide();
          requestAnimationFrame(() => {
            el.leaf.classList.remove("is-turning");
            el.leafShadeF.style.opacity = "0";
            el.leafShadeB.style.opacity = "0";
            leafSt.active = false;
            resolve();
          });
          return;
        }
        requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
  }

  el.viewport.addEventListener("pointerdown", (e) => {
    if (bookMode !== "open" || isBusy) return;
    if (gateState.active && !gateState.peeking) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.target.closest("button, input, a, .gate-layer, .hud, .corner-btn")) return;
    if (pageDrag) return;

    cancelAutoGate();
    pageDrag = {
      id: e.pointerId,
      sx: e.clientX,
      sy: e.clientY,
      lx: e.clientX,
      lt: performance.now(),
      vx: 0,
      mode: "pending", // "pending" | "slide" | "turnNext" | "turnPrev" | "locked" | "closeFinale"
      startCamX: cam.x.p,
      progress: 0,
    };
  });

  el.viewport.addEventListener("pointermove", (e) => {
    if (!pageDrag || e.pointerId !== pageDrag.id) return;
    const now = performance.now();
    const dx = e.clientX - pageDrag.sx;
    const dy = e.clientY - pageDrag.sy;
    const stepDx = e.clientX - pageDrag.lx;
    const dt = Math.max(1, now - pageDrag.lt) / 1000;
    pageDrag.vx = pageDrag.vx * 0.45 + (stepDx / dt) * 0.55;
    pageDrag.lx = e.clientX;
    pageDrag.lt = now;

    const def = currentSpreadDef();

    // Khóa hướng kéo ngay khi vượt ngưỡng 8px ngang
    if (pageDrag.mode === "pending") {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.15) {
        // Người dùng đang cuộn dọc nội dung trang -> hủy kéo ngang
        pageDrag = null;
        return;
      }

      const twoReadable = isReadablePage(def.L) && isReadablePage(def.R);
      if (dx < 0) {
        // KÉO SANG TRÁI (đọc tiếp / lật trang tới)
        if (isMobile() && activeSide === "left" && twoReadable) {
          pageDrag.mode = "slide";
          pageDrag.startCamX = cam.x.p;
        } else if (isCurrentSpreadLocked()) {
          pageDrag.mode = "locked";
          // Không hé lộ nội dung chương sau khi còn khóa -> đặt giấy lót tối bên dưới
          beginLeafDragForward({ L: "endBack", R: "endBack" });
        } else if (def.isFinaleSpread) {
          pageDrag.mode = "closeFinale";
          el.book.classList.add("is-closing-cover");
          beginLeafDragForward({ L: 23, R: null });
        } else if (spreadIdx < SPREADS.length - 1) {
          pageDrag.mode = "turnNext";
          beginLeafDragForward(SPREADS[spreadIdx + 1]);
        } else {
          pageDrag = null;
          return;
        }
      } else {
        // KÉO SANG PHẢI (xem trang trái / lật trang lùi)
        if (isMobile() && activeSide === "right" && twoReadable) {
          pageDrag.mode = "slide";
          pageDrag.startCamX = cam.x.p;
        } else if (spreadIdx > 0) {
          pageDrag.mode = "turnPrev";
          beginLeafDragBackward(SPREADS[spreadIdx - 1]);
        } else {
          pageDrag = null;
          return;
        }
      }

      el.viewport.classList.add("is-dragging");
      try { el.viewport.setPointerCapture(e.pointerId); } catch (_) {}
    }

    const span = Math.max(140, Math.min(pageWidth() * 0.92, innerWidth * 0.66));

    if (pageDrag.mode === "slide") {
      // Kéo lướt 1:1 trực tiếp dưới ngón tay trên điện thoại giữa trang trái & trang phải
      const pw = pageWidth();
      const s = cam.scale.p;
      const minX = -0.5 * pw * s - 24;
      const maxX = 0.5 * pw * s + 24;
      const nextX = clamp(pageDrag.startCamX + dx * 0.96, minX, maxX);
      leafSt.dragSlideX = nextX;
      cam.x.t = nextX;
      cam.omega = 14;
    } else if (pageDrag.mode === "turnNext") {
      const p = clamp(-dx / span, 0, 1);
      pageDrag.progress = p;
      applyLeafTransform(-p * 180);
    } else if (pageDrag.mode === "closeFinale") {
      const p = clamp(-dx / span, 0, 1);
      pageDrag.progress = p;
      applyLeafTransform(-p * 180);
      // Người dùng chỉ cần khởi động thao tác đóng trang (vượt ngưỡng nhẹ 20%) -> lập tức kích hoạt hoạt ảnh liên tục không giật!
      if (p >= 0.20) {
        const curDeg = leafSt.deg;
        const degVel = clamp((pageDrag.vx / Math.max(180, pageWidth())) * 180, -780, -180);
        const dragPid = pageDrag.id;
        pageDrag = null;
        leafSt.dragSlideX = null;
        el.viewport.classList.remove("is-dragging");
        try { el.viewport.releasePointerCapture(dragPid); } catch (_) {}
        startContinuousFinaleFromLeaf({ startDeg: curDeg, startDegVel: degVel, leafAlreadyPrepared: true });
        return;
      }
    } else if (pageDrag.mode === "turnPrev") {
      const p = clamp(dx / span, 0, 1);
      pageDrag.progress = p;
      applyLeafTransform(-180 + p * 180);
    } else if (pageDrag.mode === "locked") {
      // Lực cản đàn hồi mềm (~18° tối đa) tạo cảm giác trang đang bị niêm phong chờ mật mã
      const resist = 18 * (1 - Math.exp(-Math.max(0, -dx) / 95));
      pageDrag.progress = resist / 180;
      applyLeafTransform(-resist);
    }
  });

  async function finishPageDrag(e) {
    if (!pageDrag || e.pointerId !== pageDrag.id) return;
    const d = pageDrag;
    pageDrag = null;
    leafSt.dragSlideX = null;
    el.viewport.classList.remove("is-dragging");
    try { el.viewport.releasePointerCapture(e.pointerId); } catch (_) {}

    if (d.mode === "pending") {
      // Nhấn nhẹ vào mép góc phải dưới -> lật trang êm như chạm góc giấy
      const rect = el.pageR.getBoundingClientRect();
      const tappedCorner = e.type === "pointerup"
        && rect.width > 0
        && e.clientX > rect.right - 68
        && e.clientY > rect.bottom - 68;
      if (tappedCorner) {
        await stepForwardAction();
      }
      return;
    }

    const def = currentSpreadDef();

    if (d.mode === "slide") {
      const pw = pageWidth();
      const moved = e.clientX - d.sx;
      const commitLeft = (activeSide === "right") && (moved > pw * 0.18 || d.vx > 280);
      const commitRight = (activeSide === "left") && (moved < -pw * 0.18 || d.vx < -280);
      if (commitLeft) activeSide = "left";
      else if (commitRight) activeSide = "right";
      setCamTarget(readingShot(activeSide), { omega: 5.4, zeta: 0.98 });
      updateUI();
      maybeScheduleAutoGate();
      return;
    }

    if (d.mode === "locked") {
      // Đàn hồi đóng nhẹ trang lại -> báo khóa & mở ô nhập mật mã
      isBusy = true;
      SFX.wrong();
      await settleLeafSpring(leafSt.deg, 0, 180, () => {
        setSpreadPages(def.L, def.R);
      });
      isBusy = false;
      updateUI({ lockWarn: true });
      const ch = chapterById(def.lockChapter);
      if (ch) {
        if (gateState.active && gateState.peeking) togglePeek(false);
        else openCodeGate(ch);
      }
      return;
    }

    if (d.mode === "closeFinale") {
      const commit = d.progress > 0.10 || d.vx < -180;
      if (commit) {
        const curDeg = leafSt.deg;
        const degVel = clamp((d.vx / Math.max(180, pageWidth())) * 180, -780, -180);
        await startContinuousFinaleFromLeaf({ startDeg: curDeg, startDegVel: degVel, leafAlreadyPrepared: true });
      } else {
        isBusy = true;
        await settleLeafSpring(leafSt.deg, 0, 140, () => {
          el.book.classList.remove("is-closing-cover");
          setSpreadPages(def.L, def.R);
        });
        isBusy = false;
        updateUI();
      }
      return;
    }

    if (d.mode === "turnNext") {
      const commit = d.progress > 0.26 || d.vx < -320;
      const nextDef = SPREADS[spreadIdx + 1];
      isBusy = true;
      if (commit && nextDef) {
        if (gateState.active) closeCodeGate();
        SFX.pageTurn();
        FX.pageSparkles(innerWidth * 0.5, innerHeight * 0.48, -1);
        const degVel = clamp((d.vx / Math.max(180, pageWidth())) * 180, -720, -180);
        // Nếu đang xem lại ở trạng thái peek và quay lại chương khóa -> giữ trang bình thường
        const nextSide = isReadablePage(nextDef.L) ? "left" : "right";
        activeSide = nextSide;
        setCamTarget(readingShot(activeSide), { omega: 5.0, zeta: 0.98 });
        await settleLeafSpring(leafSt.deg, -180, degVel, () => {
          spreadIdx++;
          setSpreadPages(nextDef.L, nextDef.R);
          setPageFade(false, false);
        });
        isBusy = false;
        updateUI();
        maybeScheduleAutoGate();
      } else {
        await settleLeafSpring(leafSt.deg, 0, 120, () => {
          setSpreadPages(def.L, def.R);
        });
        setCamTarget(readingShot(activeSide), { omega: 5.4, zeta: 0.98 });
        isBusy = false;
        updateUI();
      }
      return;
    }

    if (d.mode === "turnPrev") {
      const commit = d.progress > 0.26 || d.vx > 320;
      const prevDef = SPREADS[spreadIdx - 1];
      isBusy = true;
      if (commit && prevDef) {
        if (gateState.active) closeCodeGate();
        SFX.pageTurn();
        FX.pageSparkles(innerWidth * 0.5, innerHeight * 0.48, 1);
        const degVel = clamp((d.vx / Math.max(180, pageWidth())) * 180, 180, 720);
        activeSide = "right";
        setCamTarget(readingShot("right"), { omega: 5.0, zeta: 0.98 });
        await settleLeafSpring(leafSt.deg, 0, degVel, () => {
          spreadIdx--;
          setSpreadPages(prevDef.L, prevDef.R);
          setPageFade(false, false);
        });
        isBusy = false;
        updateUI();
      } else {
        await settleLeafSpring(leafSt.deg, -180, -120, () => {
          setSpreadPages(def.L, def.R);
        });
        setCamTarget(readingShot(activeSide), { omega: 5.4, zeta: 0.98 });
        isBusy = false;
        updateUI();
      }
    }
  }

  el.viewport.addEventListener("pointerup", finishPageDrag);
  el.viewport.addEventListener("pointercancel", finishPageDrag);

  /* Lật trang tới tự động bằng lò xo tự nhiên (dùng khi mở khóa đúng mật mã / bấm phím / chạm góc) */
  async function autoTurnToNextSpread() {
    if (spreadIdx >= SPREADS.length - 1) return;
    const nextDef = SPREADS[spreadIdx + 1];
    isBusy = true;
    cancelAutoGate();

    beginLeafDragForward(nextDef);
    await nextFrame();
    await nextFrame();

    const nextSide = isReadablePage(nextDef.L) ? "left" : "right";
    activeSide = nextSide;
    setCamTarget(readingShot(activeSide), { omega: 4.8, zeta: 0.98 });

    SFX.pageTurn();
    FX.pageSparkles(innerWidth * 0.5, innerHeight * 0.48, -1);
    await settleLeafSpring(0, -180, -160, () => {
      spreadIdx++;
      setSpreadPages(nextDef.L, nextDef.R);
      setPageFade(false, false);
    });

    isBusy = false;
    updateUI();
    maybeScheduleAutoGate();
  }

  async function autoTurnToPrevSpread() {
    if (spreadIdx <= 0 || isBusy) return;
    const prevDef = SPREADS[spreadIdx - 1];
    isBusy = true;
    cancelAutoGate();

    beginLeafDragBackward(prevDef);
    await nextFrame();
    await nextFrame();

    activeSide = "right";
    setCamTarget(readingShot("right"), { omega: 4.8, zeta: 0.98 });

    SFX.pageTurn();
    FX.pageSparkles(innerWidth * 0.5, innerHeight * 0.48, 1);
    await settleLeafSpring(-180, 0, 160, () => {
      spreadIdx--;
      setSpreadPages(prevDef.L, prevDef.R);
      setPageFade(false, false);
    });

    isBusy = false;
    updateUI();
  }

  async function stepForwardAction() {
    if (bookMode !== "open" || isBusy) return;
    const def = currentSpreadDef();
    if (isMobile() && activeSide === "left" && isReadablePage(def.R)) {
      activeSide = "right";
      setCamTarget(readingShot("right"), { omega: 5.4, zeta: 0.98 });
      updateUI();
      maybeScheduleAutoGate();
      return;
    }
    if (isCurrentSpreadLocked()) {
      SFX.wrong();
      updateUI({ lockWarn: true });
      const ch = chapterById(def.lockChapter);
      if (ch) openCodeGate(ch);
      return;
    }
    if (def.isFinaleSpread) {
      await closeBookToFinale();
      return;
    }
    await autoTurnToNextSpread();
  }

  async function stepBackwardAction() {
    if (bookMode !== "open" || isBusy) return;
    const def = currentSpreadDef();
    if (isMobile() && activeSide === "right" && isReadablePage(def.L)) {
      activeSide = "left";
      setCamTarget(readingShot("left"), { omega: 5.4, zeta: 0.98 });
      updateUI();
      return;
    }
    await autoTurnToPrevSpread();
  }

  // Hỗ trợ thêm phím mũi tên trái/phải & phím Escape để tạm đóng phiếu giải mã đọc lại trang
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && gateState.active && !gateState.peeking) {
      e.preventDefault();
      togglePeek(true);
      return;
    }
    if (bookMode !== "open" || isBusy) return;
    if (gateState.active && !gateState.peeking) return;
    if (e.key === "ArrowRight") stepForwardAction();
    else if (e.key === "ArrowLeft") stepBackwardAction();
  });

  /* ========================================================================
     Khối sách 3D đóng (kéo xoay ngắm 360° ở màn mở đầu & bìa sau)
     ======================================================================== */
  const closedSt = {
    mode: "spin",
    ry: -26,
    rx: 5,
    rz: -3.2,
    targetRy: 0,
    targetRx: 0,
    targetRz: 0,
    vRy: 0,
    dragging: false,
  };

  let pointer = { x: 0, y: 0 };
  let bookDrag = null;

  el.closed.addEventListener("pointerdown", (e) => {
    if (!el.book.classList.contains("is-closed")) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    bookDrag = { id: e.pointerId, lx: e.clientX, ly: e.clientY, lt: performance.now() };
    closedSt.dragging = true;
    closedSt.vRy = 0;
    el.closed.classList.add("is-dragging");
    try { el.closed.setPointerCapture(e.pointerId); } catch (_) {}
  });

  el.closed.addEventListener("pointermove", (e) => {
    if (!bookDrag || e.pointerId !== bookDrag.id) return;
    const now = performance.now();
    const dx = e.clientX - bookDrag.lx;
    const dy = e.clientY - bookDrag.ly;
    const dt = Math.max(1, now - bookDrag.lt) / 1000;
    const dry = dx * 0.48;
    closedSt.ry += dry;
    closedSt.rx = clamp(closedSt.rx - dy * 0.24, -22, 22);
    closedSt.vRy = clamp(closedSt.vRy * 0.5 + (dry / dt) * 0.5, -260, 260);
    bookDrag.lx = e.clientX;
    bookDrag.ly = e.clientY;
    bookDrag.lt = now;
  });

  function endBookDrag(e) {
    if (!bookDrag || e.pointerId !== bookDrag.id) return;
    closedSt.dragging = false;
    bookDrag = null;
    el.closed.classList.remove("is-dragging");
    try { el.closed.releasePointerCapture(e.pointerId); } catch (_) {}
  }
  el.closed.addEventListener("pointerup", endBookDrag);
  el.closed.addEventListener("pointercancel", endBookDrag);

  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    pointer.x = clamp((e.clientX / innerWidth - 0.5) * 2, -1, 1);
    pointer.y = clamp((e.clientY / innerHeight - 0.5) * 2, -1, 1);
  }, { passive: true });

  addEventListener("resize", () => {
    if (bookMode === "closed-front") setCamTarget(openingShot());
    else if (bookMode === "closed-back") {
      setCamTarget(finaleShot(Boolean(el.sceneRoot.querySelector(".finale-scene.is-admiring"))));
    } else if (bookMode === "open") {
      setCamTarget(activeSolution ? solutionShot() : readingShot(activeSide));
      if (!activeSolution) updateUI();
    }
  });

  /* ========================================================================
     Vòng lặp render 60fps: Camera lò xo hữu cơ + phản ứng 1:1 theo tay kéo
     ======================================================================== */
  let lastFrame = performance.now();

  function renderLoop(now) {
    const dt = Math.min(0.04, (now - lastFrame) / 1000 || 0.016);
    const t = now / 1000;
    lastFrame = now;

    // Khi sách đã tan biến hoặc khuất sau cảnh đặc biệt, bỏ qua cập nhật DOM 3D để tiết kiệm GPU điện thoại
    if (el.viewport.classList.contains("is-dissolved") || el.viewport.classList.contains("is-behind")) {
      requestAnimationFrame(renderLoop);
      return;
    }

    // 1. Tính mục tiêu camera tức thời theo lực kéo tờ giấy / lướt trang
    let leafLift = 0;
    if (leafSt.active && bookMode === "open") {
      const p = clamp(Math.abs(leafSt.deg) / 180, 0, 1);
      leafLift = Math.sin(p * Math.PI);
    }

    // Khi đang trong hoạt cảnh đóng trang nối liền cinematic: chạy chung 1 vòng lặp rAF duy nhất (0 xung đột, 0 giật!)
    if (closingAnim) {
      const a = closingAnim;
      if (a.gen !== runGen || el.viewport.classList.contains("is-dissolved")) {
        closingAnim = null;
        a.resolve();
      } else {
        const u = clamp((now - a.tStart) / a.durMs, 0, 1);
        const u2 = u * u;
        const u3 = u2 * u;
        const leafF = clamp((u3 - 2 * u2 + u) * a.k0 + (-2 * u3 + 3 * u2) + (u3 - u2) * a.k1, 0, 1);
        applyLeafTransform(a.fromDeg + a.deltaDeg * leafF);

        const camU = u < 0.5 ? 4 * u3 : 1 - Math.pow(-2 * u + 2, 3) * 0.5;
        snapSpring(cam.x, a.c0.x + (a.c1.x - a.c0.x) * camU);
        snapSpring(cam.y, a.c0.y + (a.c1.y - a.c0.y) * camU);
        snapSpring(cam.scale, a.c0.scale + (a.c1.scale - a.c0.scale) * camU);
        snapSpring(cam.rx, a.c0.rx + (a.c1.rx - a.c0.rx) * camU);
        snapSpring(cam.ry, a.c0.ry + (a.c1.ry - a.c0.ry) * camU);
        snapSpring(cam.rz, a.c0.rz + (a.c1.rz - a.c0.rz) * camU);

        if (u >= 1) {
          closingAnim = null;
          a.resolve();
          // Nếu bàn giao WebGL vừa ẩn xong viewport trong callback -> dừng cập nhật DOM ngay frame này!
          if (el.viewport.classList.contains("is-dissolved")) {
            requestAnimationFrame(renderLoop);
            return;
          }
        }
      }
    }

    const isDirectClosing = Boolean(closingAnim);

    if (!isDirectClosing) {
      stepSpring(cam.x, dt, cam.omega, cam.zeta);
      stepSpring(cam.y, dt, cam.omega, cam.zeta);
      stepSpring(cam.scale, dt, cam.omega, cam.zeta);
      stepSpring(cam.rx, dt, cam.omega, cam.zeta);
      stepSpring(cam.ry, dt, cam.omega, cam.zeta);
      stepSpring(cam.rz, dt, cam.omega, cam.zeta);
    }

    // 2. Độ nghiêng & nhịp thở tự nhiên gắn theo vận tốc lướt ngang (giống xoay ánh mắt người)
    const velHeadRy = isDirectClosing ? 0 : clamp(-cam.x.v * 0.0085, -5.5, 5.5);
    const velBreathScale = isDirectClosing ? 0 : -clamp(Math.abs(cam.x.v) * 0.000075, 0, 0.045);

    // Khi đang kéo lật tờ giấy: camera lùi nhẹ tự nhiên theo góc nâng tờ giấy rồi êm ái về trang đọc
    const turnScale = isDirectClosing ? 0 : -leafLift * (isMobile() ? 0.2 : 0.075);
    const turnRx = isDirectClosing ? 0 : leafLift * (isMobile() ? 9.5 : 6.0);
    const turnRy = isDirectClosing ? 0 : leafLift * (pageDrag && pageDrag.mode === "turnPrev" ? 4.5 : -4.5);
    const turnXBias = !isDirectClosing && isMobile() && leafSt.active && bookMode === "open"
      ? -cam.x.p * leafLift * 0.55
      : 0;

    // Nhịp thở cầm sách rất nhẹ, hữu cơ (khi đang chuyển giao sang WebGL đóng sách -> giữ tĩnh 100% để khớp pixel)
    const breathe = (reduceMotion || bookMode === "transition") ? 0 : (leafSt.active ? 0.3 : 1);
    const driftY = Math.sin(t * 0.85) * 2.6 * breathe;
    const driftRx = Math.sin(t * 0.55) * 0.75 * breathe;
    const driftRy = Math.cos(t * 0.42) * 1.1 * breathe;
    const driftRz = Math.sin(t * 0.34) * 0.25 * breathe;

    const gazeX = (reduceMotion || isMobile()) ? 0 : -pointer.y * 1.6 * breathe;
    const gazeY = (reduceMotion || isMobile()) ? 0 : pointer.x * 2.2 * breathe;

    const fx = cam.x.p + turnXBias;
    const fy = cam.y.p + driftY;
    const fScale = Math.max(0.5, cam.scale.p + velBreathScale + turnScale);
    const fRx = cam.rx.p + turnRx + driftRx + gazeX;
    const fRy = cam.ry.p + velHeadRy + turnRy + driftRy + gazeY;
    const fRz = cam.rz.p + driftRz;

    el.camera.style.transform =
      `translate3d(${fx.toFixed(2)}px, ${fy.toFixed(2)}px, 0) ` +
      `scale(${fScale.toFixed(4)}) ` +
      `rotateX(${fRx.toFixed(2)}deg) ` +
      `rotateY(${fRy.toFixed(2)}deg) ` +
      `rotateZ(${fRz.toFixed(2)}deg)`;

    // Đồng bộ quầng sáng, tia đèn & bụi bokeh parallax nhẹ nhàng
    const normX = clamp(fx / Math.max(200, innerWidth * 0.5), -1.3, 1.3);
    const normY = clamp(fy / Math.max(200, innerHeight * 0.5), -1.3, 1.3);
    FX.setCameraOffset(normX + fRy * 0.02, normY + fRx * 0.015, fScale);

    if (el.glow) {
      const gx = (-normX * 22 - fRy * 1.0).toFixed(1);
      const gy = (-normY * 18 - fRx * 0.8).toFixed(1);
      el.glow.style.transform = `translate3d(calc(-50% + ${gx}px), calc(-50% + ${gy}px), 0)`;
    }
    if (el.beam) {
      const bRot = (-fRy * 0.24 + fRz * 0.7).toFixed(2);
      const bShift = (-normX * 14).toFixed(1);
      el.beam.style.transform = `translate3d(calc(-50% + ${bShift}px), 0, 0) rotate(${bRot}deg)`;
    }

    // Khối sách đóng xoay tròn / bìa sau lơ lửng
    if (el.book.classList.contains("is-closed")) {
      if (closedSt.mode === "spin") {
        if (!closedSt.dragging) {
          closedSt.ry += (reduceMotion ? 0 : 13.5) * dt + closedSt.vRy * dt;
          closedSt.vRy *= Math.exp(-3.0 * dt);
          const rk = 1 - Math.exp(-2.6 * dt);
          closedSt.rx += ((reduceMotion ? 0 : Math.sin(t * 0.52) * 4.5 + 3.2) - closedSt.rx) * rk;
          closedSt.rz += ((reduceMotion ? 0 : Math.cos(t * 0.38) * 2.2 - 2.4) - closedSt.rz) * rk;
        }
      } else if (closedSt.mode === "settle") {
        const sk = 1 - Math.exp(-6.0 * dt);
        closedSt.ry += (closedSt.targetRy - closedSt.ry) * sk;
        closedSt.rx += (closedSt.targetRx - closedSt.rx) * sk;
        closedSt.rz += (closedSt.targetRz - closedSt.rz) * sk;
      } else if (closedSt.mode === "backSway") {
        if (!closedSt.dragging) {
          const bk = 1 - Math.exp(-2.4 * dt);
          closedSt.ry += ((180 + (reduceMotion ? 0 : Math.sin(t * 0.56) * 16)) - closedSt.ry) * bk;
          closedSt.rx += ((reduceMotion ? 0 : Math.cos(t * 0.44) * 5 + 2.5) - closedSt.rx) * bk;
          closedSt.rz += ((reduceMotion ? 0 : Math.sin(t * 0.36) * 2.2) - closedSt.rz) * bk;
        }
      }

      el.closed.style.transform =
        `rotateX(${closedSt.rx.toFixed(2)}deg) rotateY(${closedSt.ry.toFixed(2)}deg) rotateZ(${closedSt.rz.toFixed(2)}deg)`;

      const sheenPos = 50 + Math.sin((closedSt.ry * Math.PI) / 180) * 48;
      el.closed.style.setProperty("--sheen", `${sheenPos.toFixed(1)}%`);
    }

    requestAnimationFrame(renderLoop);
  }

  /* ========================================================================
     Ô nhập mật mã chương (chữ mờ dần -> kiểm tra server -> khói tan -> tự động lật)
     ======================================================================== */
  let gateState = {
    active: false,
    chapterId: 0,
    peeking: false,
  };

  function setPageFade(faded, peeking = false) {
    el.book.querySelectorAll(".page .pg").forEach((pg) => {
      pg.classList.toggle("is-fading", faded && !peeking);
      pg.classList.toggle("is-peeking", faded && peeking);
    });
  }

  function openCodeGate(ch) {
    if (!ch) return;
    cancelAutoGate();
    gateState = { active: true, chapterId: ch.id, peeking: false };

    el.gateChapter.textContent = `${ch.roman} · ${ch.title}`;
    el.gateLabel.textContent = ch.codeLabel || "Con số manh mối";
    el.gateHint.textContent = ch.codeHint || "Nhập con số bí mật rồi nhấn Tiếp tục";
    el.gateInput.value = "";
    el.gateError.textContent = "";
    el.gateError.classList.remove("is-shown");
    el.gateForm.classList.remove("is-solved", "is-shake");
    el.gateSubmit.disabled = false;
    el.gateLayer.classList.remove("is-peeking");
    el.gatePeekLabel.textContent = "Đọc lại trang sách";

    updateUI();
    setPageFade(true, false);
    setCamTarget(readingShot(activeSide, { close: true }), { omega: 4.2, zeta: 0.98 });

    setTimeout(() => {
      if (!gateState.active) return;
      el.gateLayer.classList.add("is-visible");
      el.gateLayer.setAttribute("aria-hidden", "false");
      SFX.slipReveal?.();
      if (!isMobile()) {
        setTimeout(() => {
          if (gateState.active && !gateState.peeking) el.gateInput.focus({ preventScroll: true });
        }, 220);
      }
    }, 420);
  }

  function closeCodeGate(keepHudHidden = false) {
    gateState.active = false;
    gateState.peeking = false;
    el.gateLayer.classList.remove("is-visible", "is-peeking");
    el.gateLayer.setAttribute("aria-hidden", "true");
    if (keepHudHidden) el.hud.classList.remove("is-visible");
    else updateUI();
  }

  function togglePeek(forceState) {
    if (!gateState.active) return;
    const next = typeof forceState === "boolean" ? forceState : !gateState.peeking;
    gateState.peeking = next;
    el.gateLayer.classList.toggle("is-peeking", next);
    setPageFade(true, next);
    setCamTarget(readingShot(activeSide, { close: !next }), { omega: 5.0, zeta: 0.98 });
    updateUI();
    if (!next && !isMobile()) {
      setTimeout(() => el.gateInput.focus({ preventScroll: true }), 160);
    }
  }

  el.gatePeek.addEventListener("click", () => togglePeek(true));

  el.gateInput.addEventListener("input", () => {
    const cleaned = el.gateInput.value.replace(/\D+/g, "");
    if (cleaned !== el.gateInput.value) el.gateInput.value = cleaned;
    el.gateError.classList.remove("is-shown");
    SFX.keyTick();
  });

  el.gateForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!gateState.active || el.gateSubmit.disabled) return;
    const code = el.gateInput.value.trim();
    if (!code) {
      el.gateError.textContent = "Hãy nhập con số manh mối của chương này nhé.";
      el.gateError.classList.add("is-shown");
      el.gateForm.classList.remove("is-shake");
      void el.gateForm.offsetWidth;
      el.gateForm.classList.add("is-shake");
      SFX.wrong();
      el.gateInput.focus();
      return;
    }

    el.gateSubmit.disabled = true;
    try {
      const resp = await fetch(ASSETS.verifyUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chapter: gateState.chapterId,
          code,
          tzOffset: new Date().getTimezoneOffset(),
        }),
      });
      const data = await resp.json();
      if (data && data.ok) {
        if (data.finale) finaleCode = data.finale;
        const ch = chapterById(gateState.chapterId);
        solvedChapters.add(gateState.chapterId);
        el.gateInput.blur();
        el.gateForm.classList.add("is-solved");
        SFX.unlockSmoke();
        gateState.active = false;
        await handleChapterUnlocked(ch);
      } else {
        el.gateSubmit.disabled = false;
        el.gateError.textContent = "Con số chưa khớp với manh mối… hãy thử lại nhé.";
        el.gateError.classList.add("is-shown");
        el.gateForm.classList.remove("is-shake");
        void el.gateForm.offsetWidth;
        el.gateForm.classList.add("is-shake");
        SFX.wrong();
        el.gateInput.select();
      }
    } catch (_) {
      el.gateSubmit.disabled = false;
      el.gateError.textContent = "Không thể kiểm tra mật mã lúc này. Vui lòng thử lại.";
      el.gateError.classList.add("is-shown");
      SFX.wrong();
    }
  });

  /* ========================================================================
     Hoạt cảnh lời giải trên trang sách + Khói tan + Tự động lật chương kế
     ======================================================================== */
  let unmountScene = null;
  let activeSolution = null;
  let solutionContinueCb = null;
  let solutionReplayCb = null;

  function clearActiveSolution() {
    if (activeSolution) {
      activeSolution.destroy();
      activeSolution = null;
    }
    solutionContinueCb = null;
    solutionReplayCb = null;
    setCornerReplay(null);
    if (el.btnSkip) el.btnSkip.hidden = true;
  }

  /* Chạy lời giải từng bước ngay trên mặt trang sách và chờ người dùng bấm Tiếp tục */
  async function runOnPageSolution(ch, { isReplay = false } = {}) {
    const gen = runGen;
    isBusy = true;
    activeSide = "right";
    setCamTarget(solutionShot(), { omega: 4.5, zeta: 0.98 });

    el.hud.classList.add("is-visible");
    el.hudChapter.textContent = `${ch.roman} · Lời giải ${ch.title}`;
    el.hudBtn.hidden = true;
    setCornerReplay(null);

    const playOnce = async () => {
      if (activeSolution) { activeSolution.destroy(); activeSolution = null; }
      setCornerReplay(null);
      if (el.btnSkip) el.btnSkip.hidden = false;
      activeSolution = SOLUTIONS.play(ch.id, el.pageR);
      await activeSolution.done;
      if (gen !== runGen) return;
      if (el.btnSkip) el.btnSkip.hidden = true;
      setCornerReplay(() => { if (solutionReplayCb) solutionReplayCb(); }, "Phát lại lời giải");
      el.hudLabel.textContent = isReplay ? "Đóng" : "Tiếp tục";
      el.hudBtn.hidden = false;
    };

    await playOnce();
    if (gen !== runGen) return;

    await new Promise((resolve) => {
      solutionReplayCb = async () => {
        el.hudBtn.hidden = true;
        await playOnce();
      };
      solutionContinueCb = () => {
        solutionContinueCb = null;
        solutionReplayCb = null;
        setCornerReplay(null);
        resolve();
      };
    });
  }

  async function showTitleCard(roman, title, date, holdMs = 1350) {
    el.tcRoman.textContent = roman;
    el.tcTitle.textContent = title;
    el.tcDate.textContent = date || "";
    el.titlecard.classList.add("is-visible");
    SFX.chapterReveal?.();
    await sleep(holdMs);
    el.titlecard.classList.remove("is-visible");
    await sleep(480);
  }

  async function dissolveBookInSmoke() {
    const activePage = activeSide === "left" ? el.pageL : el.pageR;
    const rect = activePage.getBoundingClientRect();
    const cx = rect.width ? rect.left + rect.width / 2 : innerWidth / 2;
    const cy = rect.height ? rect.top + rect.height / 2 : innerHeight / 2;
    FX.smokeDissolve(cx, cy, Math.max(rect.width * 1.35, 320), Math.max(rect.height * 1.1, 380));

    el.hud.classList.remove("is-visible");

    // Nhẹ nhàng tiến gần vào làn khói đang dâng
    setCamTarget({
      scale: cam.scale.p + 0.14,
      y: cam.y.p - 12,
      rx: cam.rx.p + 5,
    }, { omega: 3.4, zeta: 0.98 });

    await sleep(340);
    closeCodeGate(true);
    el.viewport.classList.add("is-dissolved");
    await sleep(980);
    el.viewport.classList.add("is-behind");
  }

  function mountChapterScene(mountFn, opts) {
    if (unmountScene) { unmountScene(); unmountScene = null; }
    setCornerReplay(null);
    setCornerSkip(null);
    const instant = Boolean(opts && opts.instantHandover);
    el.theater.classList.toggle("is-finale-live", instant);
    el.theater.classList.toggle("is-scene-active", !instant);
    el.theater.classList.remove("is-finale-dissolved");
    el.hud.classList.remove("is-visible");
    el.sceneRoot.setAttribute("aria-hidden", "false");
    el.sceneRoot.classList.toggle("is-instant", instant);
    unmountScene = mountFn(el.sceneRoot, { ...opts, setReplay: setCornerReplay, setSkip: setCornerSkip });
    if (instant) {
      el.sceneRoot.classList.add("is-active");
    } else {
      requestAnimationFrame(() => el.sceneRoot.classList.add("is-active"));
    }
  }

  async function clearChapterScene() {
    setCornerReplay(null);
    FX.setAmbientPaused?.(false);
    el.sceneRoot.classList.remove("is-instant", "is-active");
    el.theater.classList.remove("is-scene-active", "is-finale-live", "is-finale-dissolved");
    el.viewport.classList.remove("is-instant");
    await sleep(660);
    if (unmountScene) { unmountScene(); unmountScene = null; }
    el.sceneRoot.setAttribute("aria-hidden", "true");
  }

  /* Khi giải đúng mật mã -> lời giải trên trang (nếu có) -> khói tan -> cảnh đặc biệt -> TỰ ĐỘNG lật sang chương kế */
  async function handleChapterUnlocked(ch) {
    const gen = runGen;
    isBusy = true;

    // Nếu chương có hoạt cảnh lời giải trực tiếp trên trang (Chương 1...) -> chạy lời giải trước rồi mới tan khói
    if (ch && SOLUTIONS.has(ch.id)) {
      await sleep(260);
      closeCodeGate(true);
      if (gen !== runGen) return;
      await runOnPageSolution(ch, { isReplay: false });
      if (gen !== runGen) return;
      SFX.unlockSmoke();
    }

    // Nạp chắc chắn ảnh cảnh chương hiện tại trong lúc khói tan + nạp sớm chương kế tiếp
    const readyPromise = ch && ch.scene ? waitChapterAssets(ch.id, 2200) : Promise.resolve();
    if (ch && ch.id) preloadChapterAssets(ch.id + 1, { urgent: false });

    await Promise.all([dissolveBookInSmoke(), readyPromise]);
    clearActiveSolution();
    if (gen !== runGen) return;

    const proceedToNextChapter = async () => {
      if (gen !== runGen) return;
      const nextCh = CFG.chapters[ch.id]; // ch.id là 1-based nên index = ch.id là chương kế tiếp
      if (nextCh) {
        await showTitleCard(nextCh.roman, nextCh.title, nextCh.date, 1350);
        if (gen !== runGen) return;
      }

      // Khôi phục trang sách hiện tại rồi TỰ ĐỘNG lật mượt sang trang đầu của chương tiếp theo
      setPageFade(false, false);
      snapCam(readingShot("right"));
      el.viewport.classList.remove("is-behind");
      requestAnimationFrame(() => el.viewport.classList.remove("is-dissolved"));
      await sleep(520);
      if (gen !== runGen) return;

      await autoTurnToNextSpread();
    };

    if (!ch || !ch.scene) {
      await proceedToNextChapter();
      return;
    }

    const mountMap = {
      film: SCENES.mountFilm,
      jake: SCENES.mountJake,
      puzzle: SCENES.mountPuzzle3D,
    };
    const mountFn = mountMap[ch.scene];
    if (!mountFn) {
      await proceedToNextChapter();
      return;
    }

    mountChapterScene(mountFn, {
      onDone: async () => {
        await clearChapterScene();
        if (gen === runGen) await proceedToNextChapter();
      },
    });
  }

  /* Xem lại lời giải hoặc cảnh ký ức của một chương đã giải mã (không cần nhập lại mật mã) */
  async function rewatchCurrentScene() {
    const def = currentSpreadDef();
    const ch = def.lockChapter ? chapterById(def.lockChapter) : null;
    if (!ch || !solvedChapters.has(ch.id) || isBusy) return;

    if (!ch.scene && SOLUTIONS.has(ch.id)) {
      const gen = runGen;
      await runOnPageSolution(ch, { isReplay: true });
      if (gen !== runGen) return;
      clearActiveSolution();
      setCamTarget(readingShot(activeSide), { omega: 5.0, zeta: 0.98 });
      isBusy = false;
      updateUI();
      return;
    }

    if (!ch.scene) return;
    const mountMap = {
      film: SCENES.mountFilm,
      jake: SCENES.mountJake,
      puzzle: SCENES.mountPuzzle3D,
    };
    const mountFn = mountMap[ch.scene];
    if (!mountFn) return;

    const gen = runGen;
    isBusy = true;
    const readyPromise = waitChapterAssets(ch.id, 1800);
    el.viewport.classList.add("is-dissolved");
    await Promise.all([sleep(480), readyPromise]);
    if (gen !== runGen) return;
    el.viewport.classList.add("is-behind");

    mountChapterScene(mountFn, {
      onDone: async () => {
        await clearChapterScene();
        if (gen !== runGen) return;
        el.viewport.classList.remove("is-behind");
        requestAnimationFrame(() => el.viewport.classList.remove("is-dissolved"));
        await sleep(450);
        isBusy = false;
        updateUI();
      },
    });
  }

  /* ========================================================================
     Mở sách (bìa cứng mở ra trang đầu — sau đó người dùng tự tay kéo từng trang)
     ======================================================================== */
  async function openBook() {
    if (bookMode !== "closed-front" || isBusy) return;
    const gen = ++runGen;
    isBusy = true;
    SFX.unlock();

    el.opening.classList.add("is-hidden");

    // Ổn định quyển sách về mặt bìa trước mượt mà
    closedSt.mode = "settle";
    closedSt.targetRy = Math.round(closedSt.ry / 360) * 360;
    closedSt.targetRx = 0;
    closedSt.targetRz = 0;

    const pw = pageWidth();
    setCamTarget({
      x: -0.5 * pw * 0.96,
      y: isMobile() ? -26 : -14,
      scale: 0.96,
      rx: 7,
      ry: -4,
      rz: 0,
    }, { omega: 4.8, zeta: 0.98 });

    await sleep(680);
    if (gen !== runGen) return;

    // Mở bìa cứng trước sang đôi trang đầu tiên [2, 3]
    spreadIdx = 0;
    activeSide = "right";
    el.book.classList.remove("is-closed", "is-back-closed");
    el.book.classList.add("is-opening-cover");
    setSpreadPages(null, 3);
    el.leafFront.innerHTML = pageMarkup(1, "right");
    el.leafBack.innerHTML = pageMarkup(2, "left");
    el.pageR.innerHTML = pageMarkup(3, "right");
    el.leaf.classList.add("is-turning");
    leafSt.active = true;
    applyLeafTransform(0);

    await nextFrame();
    await nextFrame();
    if (gen !== runGen) return;

    bookMode = "open";
    setCamTarget(readingShot("right"), { omega: 4.6, zeta: 0.98 });
    SFX.bookOpen();
    FX.pageSparkles(innerWidth * 0.5, innerHeight * 0.48, -1);

    await settleLeafSpring(0, -180, -140, () => {
      el.book.classList.remove("is-opening-cover");
      setSpreadPages(2, 3);
    });
    if (gen !== runGen) return;

    isBusy = false;
    updateUI();
  }

  /* ========================================================================
     Chương 5 -> Quyển sách tan thành ánh sáng hội tụ, lộ diện chiếc rương & mở khóa 333
     ======================================================================== */
  let lastBookMaskKey = "";

  function clearViewportDissolveMask() {
    lastBookMaskKey = "";
    el.viewport.classList.remove("is-finale-dissolving");
    el.viewport.style.maskImage = "";
    el.viewport.style.webkitMaskImage = "";
    el.viewport.style.filter = "";
    el.viewport.style.opacity = "";

    el.book.classList.remove("is-finale-dissolving");
    el.book.style.maskImage = "";
    el.book.style.webkitMaskImage = "";
    el.book.style.opacity = "";
    el.book.style.removeProperty("--dissolve-ink");
    el.book.style.removeProperty("--dissolve-edge");
    el.book.style.removeProperty("--dissolve-warm");
    el.book.style.removeProperty("--dissolve-spine");
  }

  function finaleClosedBookShot() {
    const pw = pageWidth();
    const ph = pageHeight();
    const s = isMobile()
      ? clamp(Math.min((innerWidth * 0.74) / Math.max(180, pw), (innerHeight * 0.56) / Math.max(240, ph)), 0.70, 0.88)
      : clamp((innerHeight * 0.56) / Math.max(260, ph), 0.74, 0.90);
    return {
      x: 0.5 * pw * s,
      y: 0,
      scale: s,
      rx: 0,
      ry: 0,
      rz: 0,
    };
  }

  function finaleBookLiftShot(progress = 0) {
    const pw = pageWidth();
    const baseScale = isMobile()
      ? clamp((innerWidth * 0.88) / Math.max(240, pw * 2), 0.46, 0.72)
      : clamp((innerWidth * 0.72) / Math.max(360, pw * 2), 0.74, 0.90);
    const p = clamp(progress, 0, 1);
    return {
      x: 0,
      y: (isMobile() ? 8 : 6) - p * 24,
      scale: baseScale * (1 - p * 0.055),
      rx: 14 + p * 9,
      ry: -2.2 + p * 4.2,
      rz: -p * 1.0,
    };
  }

  function getClosedBookRect() {
    const targetEl = el.book.classList.contains("is-closed") ? el.closed : el.book;
    const r = targetEl.getBoundingClientRect();
    if (r.width > 40 && r.height > 40) {
      const left = clamp(r.left, 8, innerWidth - 40);
      const right = clamp(r.right, left + 40, innerWidth - 8);
      const top = clamp(r.top, 8, innerHeight - 40);
      const bottom = clamp(r.bottom, top + 40, innerHeight - 8);
      return { left, top, right, bottom, width: right - left, height: bottom - top };
    }
    const fh = Math.min(innerHeight * 0.56, 480);
    const fw = fh / 1.418;
    const left = (innerWidth - fw) * 0.5;
    const top = (innerHeight - fh) * 0.5;
    return { left, top, right: left + fw, bottom: top + fh, width: fw, height: fh };
  }

  async function closeBookToFinale() {
    await startContinuousFinaleFromLeaf({ startDeg: 0, startDegVel: -165, leafAlreadyPrepared: false });
  }

  function predictedClosedBookRect(shot = finaleClosedBookShot()) {
    const pw = pageWidth();
    const ph = pageHeight();
    const s = shot.scale;
    // Khớp chính xác phép chiếu perspective: 2200px với mặt Bìa Sau nổi +thick/2 (~14px) -> 0 forced layout reflow!
    const persp = 2200 / (2200 - 14 * s);
    const w = pw * s * persp;
    const h = ph * s * persp;
    const left = (innerWidth - w) * 0.5;
    const top = (innerHeight - h) * 0.5;
    return { left, top, right: left + w, bottom: top + h, width: w, height: h };
  }

  /* ========================================================================
     Cú máy One-Take 60fps Không Giật: Đóng Quyển Sách = FRAME 0 của Cinematic Sequence
     - Toàn bộ WebGLRenderer, PMREM, Texture, 13.5k hạt & PSO đã được tiền dựng ngầm
       theo từng frame rảnh từ lúc người đọc mở Trang 20–21 (prepareStandby)!
     - Ngay khi kích hoạt (bấm nút hoặc kéo nhẹ trang 21): chi phí main-thread < 1.5ms,
       không chặn khung hình đầu tiên, nối thẳng 1 vòng lặp rAF sang 2 vòng bay 3D!
     ======================================================================== */
  async function startContinuousFinaleFromLeaf({ startDeg = 0, startDegVel = -165, leafAlreadyPrepared = false } = {}) {
    if (isBusy) return;
    isBusy = true;
    const gen = runGen;
    cancelAutoGate();
    clearTimeout(standbyTimer);
    el.hud.classList.remove("is-visible");
    bookMode = "transition";

    // 1. Chuẩn bị tờ bìa cuối ngay ở đúng góc hiện tại (0 cấp phát nặng)
    clearViewportDissolveMask();
    el.viewport.classList.remove("is-instant", "is-dissolved", "is-behind");
    el.book.classList.remove("is-closed", "is-back-closed");
    el.book.classList.add("is-closing-cover");
    if (!leafAlreadyPrepared) {
      setSpreadPages(20, 21);
      beginLeafDragForward({ L: 23, R: null });
      applyLeafTransform(startDeg);
    }

    // 2. KÍCH HOẠT NGAY ánh đèn điện ảnh, tan bụi nền & tiếng đóng sách ở Frame 0!
    el.theater.classList.add("is-finale-live");
    SFX.bookClose();
    FX.setAmbientPaused?.(true);

    const c1 = finaleClosedBookShot();
    const targetRect = predictedClosedBookRect(c1);

    // 3. KHÔNG BAO GIỜ chặn Frame 0 để dựng WebGL!
    //    - Nếu gói standby đã dựng sẵn xong (< 1ms): mount tức thì (hiện ngay letterbox, phụ đề & nút Bỏ qua!)
    //    - Nếu người dùng bấm quá nhanh lúc standby đang dựng dở: cho chạy nốt theo các frame rảnh song song trong lúc bìa đang gập!
    let controller = null;
    let mountedEarly = false;
    const apiNow = window.GiaiFinale3D;
    const standbyReadyNow = Boolean(apiNow && typeof apiNow.isStandbyReady === "function" && apiNow.isStandbyReady());

    const mountEarlyWithStandby = () => {
      if (mountedEarly || gen !== runGen || el.viewport.classList.contains("is-dissolved")) return;
      mountedEarly = true;
      mountFinaleSceneNow({
        gen,
        awaitHandover: true,
        initialSeekSec: null,
        fixedBookRect: targetRect,
        onReadyController: (ctrl) => { controller = ctrl; },
      });
    };

    let standbyPromise = null;
    if (standbyReadyNow) {
      mountEarlyWithStandby();
    } else {
      standbyPromise = warmFinale3D().then((api) => {
        if (!api || gen !== runGen) return false;
        if (typeof api.prepareStandby === "function") {
          return api.prepareStandby({ width: innerWidth, height: innerHeight }).then((ok) => {
            if (ok && closingAnim && gen === runGen) {
              // Gói standby vừa dựng xong giữa chừng lúc bìa đang gập -> gắn ngay (<1ms) trước khi bìa đóng hẳn!
              mountEarlyWithStandby();
            }
            return ok;
          });
        }
        return false;
      });
    }

    // 4. Chạy chuyển động Cubic Hermite gập bìa + căn camera đồng bộ trong CÙNG 1 vòng lặp renderLoop duy nhất!
    const fromDeg = clamp(startDeg, -179.5, 0);
    const deltaDeg = -180 - fromDeg;
    const remainRatio = Math.abs(deltaDeg) / 180;
    const closeDur = reduceMotion ? 0 : clamp(0.22 + remainRatio * 0.54, 0.26, 0.76);

    const c0 = {
      x: cam.x.p,
      y: cam.y.p,
      scale: cam.scale.p,
      rx: cam.rx.p,
      ry: cam.ry.p,
      rz: cam.rz.p,
    };

    const finishHandoverNow = () => {
      applyLeafTransform(-180);
      el.leaf.classList.remove("is-turning");
      el.leafShadeF.style.opacity = "0";
      el.leafShadeB.style.opacity = "0";
      leafSt.active = false;
      el.book.classList.remove("is-closing-cover");
      el.book.classList.add("is-closed", "is-back-closed");
      closedSt.mode = "settle";
      closedSt.ry = closedSt.targetRy = 180;
      closedSt.rx = closedSt.targetRx = 0;
      closedSt.rz = closedSt.targetRz = 0;
      el.closed.style.transform = "rotateX(0deg) rotateY(180deg) rotateZ(0deg)";
      snapCam(c1);
      el.camera.style.transform =
        `translate3d(${c1.x.toFixed(2)}px, ${c1.y.toFixed(2)}px, 0) ` +
        `scale(${Math.max(0.5, c1.scale).toFixed(4)}) rotateX(0deg) rotateY(0deg) rotateZ(0deg)`;

      if (mountedEarly && controller) {
        // Dùng tọa độ toán học đã khớp chính xác (<0.5px) -> 0 forced layout reflow trên frame bàn giao!
        controller.completeHandover(targetRect);
        return true;
      }
      return false;
    };

    if (closeDur > 0.01) {
      const k0 = clamp((startDegVel * closeDur) / deltaDeg, 0.35, 1.65);
      await new Promise((resolve) => {
        closingAnim = {
          gen,
          tStart: performance.now(),
          durMs: closeDur * 1000,
          fromDeg,
          deltaDeg,
          k0,
          k1: 0.35,
          c0,
          c1,
          resolve: () => {
            if (gen === runGen && !el.viewport.classList.contains("is-dissolved")) {
              finishHandoverNow();
            }
            resolve();
          },
        };
      });
    } else {
      finishHandoverNow();
    }

    if (gen !== runGen || el.viewport.classList.contains("is-dissolved")) {
      closingAnim = null;
      isBusy = false;
      return;
    }

    // Nhánh dự phòng duy nhất nếu người dùng kích hoạt ngay lúc vừa mở trang & gói standby chưa kịp xong
    if (standbyPromise) {
      await Promise.race([standbyPromise, new Promise((r) => setTimeout(r, 1500))]);
    }
    if (gen !== runGen || el.viewport.classList.contains("is-dissolved")) {
      isBusy = false;
      return;
    }
    if (mountedEarly && controller) {
      controller.completeHandover(targetRect);
    } else {
      mountFinaleSceneNow({ gen, awaitHandover: false, initialSeekSec: null, fixedBookRect: targetRect });
    }
    isBusy = false;
  }

  function mountFinaleSceneNow({ gen, awaitHandover = false, initialSeekSec = null, fixedBookRect = null, onReadyController = null } = {}) {
    const dissolveBookNow = () => {
      if (gen !== runGen) return;
      clearViewportDissolveMask();
      el.viewport.classList.add("is-dissolved");
      el.book.classList.remove("is-awakening");
      el.theater.classList.add("is-finale-dissolved");
      FX.setAmbientPaused?.(true);
    };

    const handleWebGLTakeover = () => {
      if (gen !== runGen) return;
      clearViewportDissolveMask();
      el.viewport.classList.add("is-instant", "is-dissolved", "is-behind");
      el.book.classList.remove("is-awakening");
      FX.setAmbientPaused?.(true);
    };

    // Tan biến đa tầng thuần GPU (chỉ dùng cho nhánh dự phòng SVG nếu trình duyệt không hỗ trợ WebGL)
    const applyBookDissolveFrame = (p) => {
      if (gen !== runGen) return;
      if (p <= 0.001) {
        clearViewportDissolveMask();
        el.viewport.classList.remove("is-dissolved", "is-behind");
        el.book.classList.add("is-awakening");
        el.book.style.setProperty("--dissolve-spine", "0.68");
        setCamTarget(finaleBookLiftShot(0), { omega: 3.2, zeta: 0.94 });
        return;
      }
      if (p >= 0.999) {
        dissolveBookNow();
        return;
      }
      el.viewport.classList.remove("is-dissolved", "is-behind");
      el.viewport.classList.add("is-finale-dissolving");
      el.book.classList.add("is-awakening", "is-finale-dissolving");

      const inkP = clamp((p - 0.02) / 0.52, 0, 1);
      const edgeP = clamp(p / 0.44, 0, 1);
      const warmP = Math.sin(clamp(p, 0, 1) * Math.PI) * 0.92;
      const spineP = clamp(0.68 + Math.sin(clamp(p / 0.86, 0, 1) * Math.PI) * 0.42, 0, 1);

      el.book.style.setProperty("--dissolve-ink", inkP.toFixed(3));
      el.book.style.setProperty("--dissolve-edge", edgeP.toFixed(3));
      el.book.style.setProperty("--dissolve-warm", warmP.toFixed(3));
      el.book.style.setProperty("--dissolve-spine", spineP.toFixed(3));

      const maskP = Math.pow(clamp(p, 0, 1), 0.92);
      const rxPct = Math.round((118 - maskP * 112) * 2) / 2;
      const ryPct = Math.round((124 - maskP * 108) * 2) / 2;
      const cyPct = Math.round((50 - maskP * 4) * 2) / 2;
      const maskKey = `${rxPct}|${ryPct}|${cyPct}`;
      if (maskKey !== lastBookMaskKey) {
        lastBookMaskKey = maskKey;
        const maskVal = `radial-gradient(ellipse ${rxPct}% ${ryPct}% at 50% ${cyPct}%, rgba(0,0,0,1) 0%, rgba(0,0,0,0.92) 34%, rgba(0,0,0,0.4) 68%, rgba(0,0,0,0) 100%)`;
        el.book.style.maskImage = maskVal;
        el.book.style.webkitMaskImage = maskVal;
      }

      const bookOp = p > 0.66 ? clamp(1 - (p - 0.66) / 0.34, 0, 1) : 1;
      el.book.style.opacity = bookOp.toFixed(3);

      setCamTarget(finaleBookLiftShot(p), { omega: 2.9, zeta: 0.95 });
    };

    const prepareBookForReplay = (meta = {}) => {
      if (gen !== runGen) return;
      if (meta && meta.isWebGL) {
        el.theater.classList.remove("is-finale-dissolved");
        el.viewport.classList.add("is-instant", "is-dissolved", "is-behind");
        FX.setAmbientPaused?.(true);
        return;
      }
      FX.setAmbientPaused?.(false);
      bookMode = "transition";
      setSpreadPages(20, 21);
      clearViewportDissolveMask();
      el.book.classList.remove("is-closed", "is-back-closed");
      el.book.classList.add("is-awakening");
      el.book.style.setProperty("--dissolve-spine", "0.55");
      el.viewport.classList.remove("is-dissolved", "is-behind");
      snapCam(finaleBookLiftShot(0));
      SFX.finaleWindup();
    };

    const hasWebGLFinale = Boolean(
      window.GiaiFinale3D &&
      typeof window.GiaiFinale3D.mount === "function" &&
      (!window.GiaiFinale3D.isSupported || window.GiaiFinale3D.isSupported())
    );

    mountChapterScene(SCENES.mountFinale, {
      code: finaleCode,
      instantHandover: hasWebGLFinale,
      awaitHandover: hasWebGLFinale && awaitHandover,
      onReadyController,
      getBookRect: fixedBookRect ? () => fixedBookRect : getClosedBookRect,
      onWebGLTakeover: handleWebGLTakeover,
      onDissolveUpdate: applyBookDissolveFrame,
      onBookDissolve: dissolveBookNow,
      onPrepareReplay: prepareBookForReplay,
      onReplay: replayAll,
      initialSeekSec,
      onAdmire: (admiring) => {
        clearViewportDissolveMask();
        el.book.classList.remove("is-awakening");
        el.viewport.classList.remove("is-instant");
        FX.setAmbientPaused?.(!admiring);
        if (admiring) {
          el.theater.classList.remove("is-finale-dissolved");
          el.book.classList.add("is-closed", "is-back-closed");
          bookMode = "closed-back";
          closedSt.mode = "backSway";
          closedSt.ry = 180;
          closedSt.rx = 3;
          closedSt.rz = 0;
          el.viewport.classList.remove("is-dissolved", "is-behind");
          setCamTarget(finaleShot(true), { omega: 4.6, zeta: 0.98 });
        } else {
          el.viewport.classList.add("is-dissolved", "is-behind");
        }
      },
    });
  }

  async function launchGrandFinale({ alreadyClosedBook = false, initialSeekSec = null } = {}) {
    if (isBusy && !alreadyClosedBook) return;
    isBusy = true;
    const gen = runGen;
    cancelAutoGate();
    el.hud.classList.remove("is-visible");

    bookMode = "transition";
    clearViewportDissolveMask();
    el.viewport.classList.remove("is-instant", "is-dissolved", "is-behind");
    el.book.classList.remove("is-closing-cover", "is-awakening");
    el.book.classList.add("is-closed", "is-back-closed");
    closedSt.mode = "settle";
    closedSt.ry = closedSt.targetRy = 180;
    closedSt.rx = closedSt.targetRx = 0;
    closedSt.rz = closedSt.targetRz = 0;
    el.closed.style.transform = "rotateX(0deg) rotateY(180deg) rotateZ(0deg)";
    snapCam(finaleClosedBookShot());

    const moduleReady = Promise.race([warmFinale3D(), new Promise((r) => setTimeout(r, 1800))]);
    await Promise.all([nextFrame(), moduleReady]);
    if (gen !== runGen) { isBusy = false; return; }
    await nextFrame();
    if (gen !== runGen) { isBusy = false; return; }

    mountFinaleSceneNow({ gen, awaitHandover: false, initialSeekSec });
    isBusy = false;
  }

  /* ========================================================================
     Xem lại toàn bộ hành trình từ đầu
     ======================================================================== */
  async function replayAll() {
    ++runGen;
    closingAnim = null;
    clearTimeout(standbyTimer);
    window.GiaiFinale3D?.disposeStandby?.();
    cancelAutoGate();
    clearActiveSolution();
    setCornerSkip(null);
    isBusy = false;
    closeCodeGate();
    await clearChapterScene();

    solvedChapters.clear();
    autoPromptedChapters.clear();
    spreadIdx = 0;
    activeSide = "right";
    bookMode = "closed-front";

    clearViewportDissolveMask();
    el.viewport.classList.remove("is-instant", "is-behind", "is-dissolved", "is-draggable", "is-dragging");
    el.theater.classList.remove("is-finale-live", "is-finale-dissolved", "is-scene-active");
    el.book.classList.add("is-closed");
    el.book.classList.remove("is-back-closed", "is-opening-cover", "is-closing-cover", "is-awakening");
    el.hud.classList.remove("is-visible");

    closedSt.mode = "spin";
    closedSt.ry = -26;
    closedSt.rx = 5;
    closedSt.rz = -3.2;
    closedSt.vRy = 0;
    snapCam(openingShot());

    el.opening.classList.remove("is-hidden");
  }

  /* ========================================================================
     Sự kiện các nút điều khiển
     ======================================================================== */
  el.btnOpen.addEventListener("click", () => openBook());

  if (el.btnSkip) {
    el.btnSkip.addEventListener("click", () => {
      if (finaleSkipHandler) finaleSkipHandler();
      else if (activeSolution) activeSolution.skipToEnd();
    });
  }

  if (el.btnReplay) {
    el.btnReplay.addEventListener("click", () => {
      if (cornerReplayHandler) cornerReplayHandler();
    });
  }

  function syncSoundButton(st) {
    if (!el.btnSound) return;
    const state = st || (typeof SFX.getState === "function" ? SFX.getState() : { enabled: SFX.isEnabled() });
    const on = Boolean(state.enabled);
    const standby = Boolean(state.autoplayBlocked && on);
    el.btnSound.setAttribute("aria-pressed", String(on));
    el.btnSound.classList.toggle("is-standby", standby);
    const label = !on
      ? "Âm thanh: Đang tắt (nhấn để bật)"
      : standby
        ? "Chạm bất kỳ đâu để phát nhạc nền"
        : "Âm thanh: Đang phát (nhấn để tắt)";
    el.btnSound.setAttribute("aria-label", label);
    el.btnSound.title = label;
  }

  if (typeof SFX.onStateChange === "function") {
    SFX.onStateChange(syncSoundButton);
  }
  syncSoundButton();

  el.btnSound.addEventListener("click", () => {
    SFX.toggle();
    syncSoundButton();
  });

  if (el.hudFolioBtn) {
    el.hudFolioBtn.addEventListener("click", () => {
      if (bookMode !== "open" || isBusy) return;
      const def = currentSpreadDef();
      if (!isReadablePage(def.L) || !isReadablePage(def.R)) return;
      activeSide = activeSide === "left" ? "right" : "left";
      setCamTarget(readingShot(activeSide), { omega: 5.4, zeta: 0.98 });
      updateUI();
      maybeScheduleAutoGate();
    });
  }

  el.hudBtn.addEventListener("click", () => {
    if (solutionContinueCb) { solutionContinueCb(); return; }
    if (bookMode !== "open" || isBusy) return;
    const def = currentSpreadDef();
    if (gateState.active && gateState.peeking) {
      togglePeek(false);
      return;
    }
    if (isCurrentSpreadLocked()) {
      openCodeGate(chapterById(def.lockChapter));
      return;
    }
    if (def.isFinaleSpread) {
      closeBookToFinale();
    }
  });

  /* ========================================================================
     Khởi động: dựng quyển sách 3D đóng xoay tròn ở cảnh mở đầu
     (Chỉ trên localhost: hỗ trợ đầy đủ query debug ?page=, ?spread=, ?chapter=,
      ?solution=, ?scene=, ?gate=1, ?unlock=1, ?side=, ?close=1, ?finaleDebug=1&t=N)
     ======================================================================== */
  el.book.classList.add("is-closed");
  snapCam(openingShot());
  requestAnimationFrame(renderLoop);

  if (location.hostname === "127.0.0.1" || location.hostname === "localhost") {
    const qs = new URLSearchParams(location.search);
    const hasDebugParam =
      qs.has("finaleDebug") ||
      qs.has("page") ||
      qs.has("spread") ||
      qs.has("chapter") ||
      qs.has("scene") ||
      qs.has("solution");

    if (hasDebugParam) {
      const unlockAll = qs.get("unlock") === "1";
      const tParam = qs.get("t");
      const seekSec = tParam !== null && !Number.isNaN(parseFloat(tParam)) ? parseFloat(tParam) : null;
      const sceneParam = (qs.get("scene") || "").trim().toLowerCase();
      const pageParam = qs.has("page") ? parseInt(qs.get("page"), 10) : NaN;
      const spreadParam = qs.has("spread") ? parseInt(qs.get("spread"), 10) : NaN;
      const chapterParam = qs.has("chapter") ? parseInt(qs.get("chapter"), 10) : NaN;
      const solutionParam = qs.has("solution") ? parseInt(qs.get("solution"), 10) : NaN;
      const sideParam = (qs.get("side") || "").trim().toLowerCase();
      const autoGate = qs.get("gate") === "1";
      const autoClose = qs.get("close") === "1";

      const unlockUpTo = (maxChId) => {
        for (let id = 1; id <= maxChId; id++) solvedChapters.add(id);
      };
      if (unlockAll) unlockUpTo(5);

      const jumpToOpenSpread = (idx, preferredSide = null) => {
        const sIdx = clamp(idx, 0, SPREADS.length - 1);
        const def = SPREADS[sIdx];
        if (!unlockAll) {
          if (def.isFinaleSpread) unlockUpTo(4);
          else if (def.chIdx > 0) unlockUpTo(def.chIdx);
        }
        el.opening.classList.add("is-hidden");
        el.book.classList.remove("is-closed", "is-back-closed", "is-opening-cover", "is-closing-cover");
        el.viewport.classList.remove("is-dissolved", "is-behind");
        spreadIdx = sIdx;
        bookMode = "open";
        if (preferredSide === "left" || preferredSide === "right") {
          activeSide = preferredSide;
        } else {
          activeSide = isReadablePage(def.R) ? "right" : "left";
        }
        setSpreadPages(def.L, def.R);
        snapCam(readingShot(activeSide));
        updateUI();
        return def;
      };

      const launchDebugFinale = () => {
        unlockUpTo(5);
        el.opening.classList.add("is-hidden");
        spreadIdx = SPREADS.length - 1;
        if (autoClose && seekSec === null) {
          jumpToOpenSpread(SPREADS.length - 1, "right");
          // Nạp & tiền dựng ngầm gói WebGL (giống người đọc thật đang đọc Trang 21) rồi kích hoạt cú đóng 60fps
          warmFinale3D()
            .then((api) => api?.prepareStandby?.({ width: innerWidth, height: innerHeight }))
            .then(() => { setTimeout(() => { closeBookToFinale(); }, 120); });
          return;
        }
        el.book.classList.add("is-closed", "is-back-closed");
        closedSt.mode = "settle";
        closedSt.ry = closedSt.targetRy = 180;
        closedSt.rx = closedSt.targetRx = 0;
        closedSt.rz = closedSt.targetRz = 0;
        snapCam(finaleClosedBookShot());
        setTimeout(() => {
          launchGrandFinale({ alreadyClosedBook: true, initialSeekSec: seekSec });
        }, 80);
      };

      if (qs.get("finaleDebug") === "1" || sceneParam === "finale") {
        launchDebugFinale();
      } else if (sceneParam === "backcover" || pageParam === 23) {
        unlockUpTo(5);
        el.opening.classList.add("is-hidden");
        el.book.classList.add("is-closed", "is-back-closed");
        bookMode = "closed-back";
        closedSt.mode = "backSway";
        closedSt.ry = 180;
        closedSt.rx = 3;
        closedSt.rz = 0;
        snapCam(finaleShot(true));
      } else if (sceneParam === "film" || sceneParam === "jake" || sceneParam === "puzzle") {
        const cfgMap = {
          film: { chId: 2, spread: 6, mountFn: SCENES.mountFilm },
          jake: { chId: 3, spread: 7, mountFn: SCENES.mountJake },
          puzzle: { chId: 4, spread: 8, mountFn: SCENES.mountPuzzle3D },
        };
        const target = cfgMap[sceneParam];
        unlockUpTo(target.chId);
        jumpToOpenSpread(target.spread, "right");
        el.viewport.classList.add("is-dissolved", "is-behind");
        waitChapterAssets(target.chId, 2000).then(() => {
          mountChapterScene(target.mountFn, {
            onDone: async () => {
              await clearChapterScene();
              el.viewport.classList.remove("is-behind");
              requestAnimationFrame(() => el.viewport.classList.remove("is-dissolved"));
              updateUI();
            },
          });
        });
      } else if (!Number.isNaN(solutionParam) && SOLUTIONS.has(solutionParam)) {
        unlockUpTo(solutionParam);
        const solSpread = SPREADS.findIndex((s) => s.lockChapter === solutionParam);
        jumpToOpenSpread(solSpread >= 0 ? solSpread : 3, "right");
        const ch = chapterById(solutionParam);
        if (ch) {
          setTimeout(async () => {
            await runOnPageSolution(ch, { isReplay: false });
            clearActiveSolution();
            setCamTarget(readingShot(activeSide), { omega: 5.0, zeta: 0.98 });
            isBusy = false;
            updateUI();
          }, 120);
        }
      } else if (pageParam === 1 || sceneParam === "cover") {
        // Giữ nguyên màn mở đầu bìa trước 3D
      } else if (!Number.isNaN(pageParam) && pageParam >= 2 && pageParam <= 21) {
        const idx = SPREADS.findIndex((s) => s.L === pageParam || s.R === pageParam);
        const pageSide = sideParam || (pageParam % 2 === 0 ? "left" : "right");
        const def = jumpToOpenSpread(idx >= 0 ? idx : 0, pageSide);
        if (autoGate && def.lockChapter) {
          setTimeout(() => openCodeGate(chapterById(def.lockChapter)), 120);
        } else if (autoClose && def.isFinaleSpread) {
          setTimeout(() => closeBookToFinale(), 160);
        }
      } else if (!Number.isNaN(spreadParam) && spreadParam >= 0 && spreadParam < SPREADS.length) {
        const def = jumpToOpenSpread(spreadParam, sideParam || null);
        if (autoGate && def.lockChapter) {
          setTimeout(() => openCodeGate(chapterById(def.lockChapter)), 120);
        } else if (autoClose && def.isFinaleSpread) {
          setTimeout(() => closeBookToFinale(), 160);
        }
      } else if (!Number.isNaN(chapterParam) && chapterParam >= 1 && chapterParam <= 5) {
        const chapterStartSpreads = { 1: 3, 2: 4, 3: 7, 4: 8, 5: 9 };
        const def = jumpToOpenSpread(chapterStartSpreads[chapterParam] ?? 3, sideParam || "right");
        if (autoGate && def.lockChapter) {
          setTimeout(() => openCodeGate(chapterById(def.lockChapter)), 120);
        } else if (autoClose && def.isFinaleSpread) {
          setTimeout(() => closeBookToFinale(), 160);
        }
      }
    }
  }
})();
