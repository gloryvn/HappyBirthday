/* ==========================================================================
   GIẢI — Các cảnh nghệ thuật tương tác cho từng chương (scenes.js)
   - film:     Chương 2 — Cuộn phim 35mm hoài niệm 5 mốc thời gian
   - jake:     Chương 3 — Photocard 3D của Jake (đồng bộ /jake)
   - puzzle3d: Chương 4 — 80 mảnh ghép 3D khối nổi + Thẻ kỷ niệm 3D
   - finale:   Chương 5 — Đóng bìa sau & Ổ khóa chiếc rương 333
   ========================================================================== */
window.GiaiScenes = (() => {
  "use strict";

  const CFG = window.GIAI_CONFIG;
  const ASSETS = window.GIAI_ASSETS || {};
  const SFX = window.GiaiSound;
  const FX = window.GiaiFX;

  const TAU = Math.PI * 2;
  const RAD = Math.PI / 180;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const wrapDev = (a) => ((((a + 90) % 180) + 180) % 180) - 90;
  const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isTouch = matchMedia("(pointer: coarse)").matches;

  function esc(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  /* ========================================================================
     CHƯƠNG 2: SỢI CHỈ KÝ ỨC — HÀNH TRÌNH CUỘN NGANG HOÀI NIỆM (PU = 15129)
     - 8 trạm liên tục từ trái sang phải (①..⑤ → Biểu thức P → Biểu thức U → PU = 15129)
     - Mỗi mốc tuần tự: Ảnh mốc lớn → Khoảng thời gian → Phép toán thoáng → Sợi chỉ nối sang phải
     - Camera lò xo tắt dần mượt mà, vuốt/kéo 1:1 linh hoạt giữa mọi chặng
     ======================================================================== */
  function mountFilm(root, { onDone, setReplay }) {
    const MOODS = [
      "rgba(232, 168, 86, 0.28)",  // ① Rạp phim — vàng đèn chiếu
      "rgba(154, 214, 122, 0.24)", // ② Công viên Ánh Sáng — xanh nắng sớm
      "rgba(130, 186, 236, 0.24)", // ③ Vi vu Đà Lạt — xanh trời cao nguyên
      "rgba(246, 166, 126, 0.28)", // ④ Săn mây — cam hồng bình minh
      "rgba(248, 178, 88, 0.30)",  // ⑤ Dạo đêm — vàng ấm phố đêm
      "rgba(238, 188, 98, 0.26)",  // Trạm P — ánh vàng hoài niệm
      "rgba(226, 174, 118, 0.26)", // Trạm U — vàng hồng ngày sinh
      "rgba(248, 200, 104, 0.30)", // Trạm PU — rực sáng 15129
    ];
    const TILTS = ["-1.15deg", "1.05deg", "-0.9deg", "1.15deg", "-1.0deg"];

    const items = CFG.milestones.map((m, i) => ({
      ...m,
      parts: m.parts || [],
      sum: m.sum ?? (m.parts || []).reduce((a, b) => a + b, 0),
      mood: MOODS[i % MOODS.length],
      tilt: TILTS[i % TILTS.length],
      src: (ASSETS.memories && ASSETS.memories[i]) || "",
    }));

    const IDX_P = items.length;       // 5
    const IDX_U = items.length + 1;   // 6
    const IDX_PU = items.length + 2;  // 7
    const TOTAL_STATIONS = items.length + 3; // 8
    const pad2 = (n) => String(n).padStart(2, "0");

    root.innerHTML = `
      <div class="scene-view film-scene" id="film-scene">
        <div class="film-aura" aria-hidden="true"></div>
        <div class="mem-vignette" aria-hidden="true"></div>

        <header class="scene-head">
          <p class="scene-head__eyebrow" id="film-eyebrow">Chương II · Ký ức Đà Lạt</p>
          <h2 class="scene-head__title" id="film-title">Dấu Vết Thời Gian</h2>
        </header>

        <div class="mem-viewport" id="mem-viewport">
          <div class="mem-cam" id="mem-cam">
            <div class="mem-track" id="mem-track">
              <svg class="mem-svg" id="mem-svg" aria-hidden="true">
                <defs>
                  <linearGradient id="mem-gold-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stop-color="#8c6e42" stop-opacity="0.65"/>
                    <stop offset="50%" stop-color="#cbb082" stop-opacity="0.95"/>
                    <stop offset="100%" stop-color="#f2e3c6" stop-opacity="1"/>
                  </linearGradient>
                </defs>
                <path class="mem-thread-guide" id="mem-thread-guide" d=""/>
                <path class="mem-thread-silk" id="mem-thread-silk" d=""/>
                <circle class="mem-thread-bead" id="mem-thread-bead" cx="0" cy="0" r="3.2"/>
              </svg>

              ${items.map((m, i) => `
                <article class="mem-station mem-station--milestone" data-st="${i}" style="--tilt: ${m.tilt};">
                  <div class="mem-milestone-layout">
                    <!-- CỘT ẢNH: ĐINH GHIM + ẢNH IN VIỀN GIẤY LƯU TRỮ -->
                    <div class="mem-photo-col">
                      <span class="mem-pin" aria-hidden="true"></span>
                      <span class="mem-hanger" aria-hidden="true"></span>
                      <div class="mem-photo-wrap">
                        <span class="mem-clasp" aria-hidden="true"></span>
                        <div class="mem-frame">
                          <div class="mem-window">
                            <img src="${esc(m.src)}" alt="${esc(m.label)}" draggable="false" decoding="async">
                          </div>
                          <div class="mem-frame__meta">
                            <span>Mốc ${pad2(i + 1)}</span>
                            <span class="mem-frame__stamp">${esc(m.time.replace("–", "·"))}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <!-- CỘT LỜI GIẢI: THỜI GIAN TƯƠNG ỨNG → DÒNG PHÉP TOÁN -->
                    <div class="mem-content-col">
                      <div class="mem-time-block">
                        <div class="mem-place-row">
                          <span class="mem-mark">${m.mark}</span>
                          <h3 class="mem-label">${esc(m.label)}</h3>
                        </div>
                        <div class="mem-time-rule">
                          <span>${esc(m.time)}</span>
                        </div>
                        <p class="mem-excerpt">${esc(m.excerpt || "")}</p>
                      </div>

                      <div class="mem-math" aria-live="polite">
                        <div class="film-tokens" data-tokens="${i}">
                          ${m.parts.map((n, pi) => `<span class="ftok" data-ti="${pi}">${pad2(n)}</span>${pi < m.parts.length - 1 ? `<span class="fop" data-oi="${pi}">+</span>` : ""}`).join("")}
                        </div>
                        <div class="film-hero-sum">
                          <span class="film-hero-sum__eq">=</span>
                          <span class="film-hero-sum__val" data-sum="${i}">0</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              `).join("")}

              <!-- CHẶNG 6: GIẢI MÃ BIỂU THỨC P (THOÁNG, TRỰC QUAN, CHỮ LỚN) -->
              <article class="mem-station mem-station--solve" data-st="${IDX_P}">
                <span class="mem-pin" aria-hidden="true"></span>
                <span class="mem-hanger" aria-hidden="true"></span>
                <div class="solve-stage">
                  <div class="solve-pair">
                    <div class="solve-polaroid" data-sv="pPic2" style="--r: -2.4deg;">
                      <img src="${esc(items[1].src)}" alt="${esc(items[1].label)}" draggable="false">
                      <span class="solve-polaroid__cap">② = 66</span>
                    </div>
                    <div class="solve-ghost-cancel" data-sv="pGhost">
                      <span class="solve-ghost-cancel__expr">① − ①</span>
                      <span class="solve-ghost-cancel__sub">tự triệt tiêu</span>
                    </div>
                    <div class="solve-polaroid" data-sv="pPic5" style="--r: 2.4deg;">
                      <img src="${esc(items[4].src)}" alt="${esc(items[4].label)}" draggable="false">
                      <span class="solve-polaroid__cap">⑤ = 98</span>
                    </div>
                  </div>

                  <div class="solve-divider" aria-hidden="true"></div>

                  <div class="solve-flow">
                    <div class="solve-row" data-sv="pRule">
                      <b class="pu-hi">P =</b>
                      <span class="solve-frac">
                        <span class="n">(<span class="pu-cancel" data-sv="c1">① + </span><b class="pu-hi">⑤</b><span class="pu-cancel" data-sv="c2"> − ①</span> + <b class="pu-hi">②</b>)²</span>
                        <span class="d">ngày sinh − tháng sinh</span>
                      </span>
                    </div>

                    <div class="solve-row" data-sv="pSub">
                      <span class="solve-part" data-sv="p1">
                        <span>=</span>
                        <span class="solve-frac">
                          <span class="n">(98 + 66)²</span>
                          <span class="d">15 − 12</span>
                        </span>
                      </span>
                      <span class="solve-part" data-sv="p2">
                        <span>=</span>
                        <span class="solve-frac">
                          <span class="n">164²</span>
                          <span class="d">3</span>
                        </span>
                      </span>
                    </div>

                    <div class="solve-result" data-sv="pRes">
                      <span class="solve-result__lhs">P =</span>
                      <span class="solve-frac">
                        <span class="n">26896</span>
                        <span class="d">3</span>
                      </span>
                    </div>
                  </div>
                </div>
              </article>

              <!-- CHẶNG 7: GIẢI MÃ BIỂU THỨC U (DẤU ẤN NGÀY SINH 15/12/2009) -->
              <article class="mem-station mem-station--solve" data-st="${IDX_U}">
                <span class="mem-pin" aria-hidden="true"></span>
                <span class="mem-hanger" aria-hidden="true"></span>
                <div class="solve-stage">
                  <div class="solve-bday" data-sv="uBday">
                    <div class="solve-bday__unit">
                      <span class="solve-bday__num">1<span class="solve-bday__last">5</span></span>
                      <span class="solve-bday__lbl">Ngày</span>
                    </div>
                    <span class="solve-bday__sep">·</span>
                    <div class="solve-bday__unit">
                      <span class="solve-bday__num">1<span class="solve-bday__last">2</span></span>
                      <span class="solve-bday__lbl">Tháng</span>
                    </div>
                    <span class="solve-bday__sep">·</span>
                    <div class="solve-bday__unit">
                      <span class="solve-bday__num">200<span class="solve-bday__last">9</span></span>
                      <span class="solve-bday__lbl">Năm</span>
                    </div>
                  </div>

                  <p class="solve-caption" data-sv="uNote">Lấy chữ số cuối của ngày, tháng và năm sinh: <b class="pu-hi">5</b>, <b class="pu-hi">2</b> và <b class="pu-hi">9</b></p>
                  <div class="solve-divider" aria-hidden="true"></div>

                  <div class="solve-flow">
                    <div class="solve-row" data-sv="uRule">
                      <b class="pu-hi">U =</b>
                      <span class="solve-frac">
                        <span class="n">ngày sinh + tháng sinh</span>
                        <span class="d">số cuối ngày + số cuối tháng + số cuối năm</span>
                      </span>
                    </div>

                    <div class="solve-row" data-sv="uSub">
                      <span>=</span>
                      <span class="solve-frac">
                        <span class="n">15 + 12</span>
                        <span class="d"><span class="pu-digit">5</span> + <span class="pu-digit">2</span> + <span class="pu-digit">9</span></span>
                      </span>
                    </div>

                    <div class="solve-result" data-sv="uRes">
                      <span class="solve-result__lhs">U =</span>
                      <span class="solve-frac">
                        <span class="n">27</span>
                        <span class="d">16</span>
                      </span>
                    </div>
                  </div>
                </div>
              </article>

              <!-- CHẶNG 8: HỘI TỤ NĂM DẤU VẾT → PU = 15129 -->
              <article class="mem-station mem-station--solve" data-st="${IDX_PU}">
                <span class="mem-pin" aria-hidden="true"></span>
                <span class="mem-hanger" aria-hidden="true"></span>
                <div class="solve-stage">
                  <div class="pu-gallery" id="pu-gallery">
                    ${items.map((m, i) => `
                      <div class="pu-polaroid" data-pi="${i}">
                        <img src="${esc(m.src)}" alt="${esc(m.label)}" draggable="false">
                        <span class="pu-polaroid__cap">${m.mark} = ${m.sum}</span>
                      </div>
                    `).join("")}
                  </div>

                  <div class="solve-flow">
                    <div class="solve-row" data-sv="fRow">
                      <span class="solve-part" data-sv="f1">
                        <b class="pu-hi">PU = P × U =</b>
                        <span class="solve-frac"><span class="n">26896</span><span class="d">3</span></span>
                        <span>×</span>
                        <span class="solve-frac"><span class="n">27</span><span class="d">16</span></span>
                      </span>
                      <span class="solve-part" data-sv="f2">
                        <span>=</span>
                        <b class="pu-hi">1681 × 9</b>
                      </span>
                    </div>

                    <div class="pu-final-hero" data-sv="fHero">
                      <span class="pu-final__label">Con số manh mối PU</span>
                      <span class="pu-final__num" data-sv="fNum" aria-label="15129">
                        ${"15129".split("").map((d) => `<span class="pu-final__d">${d}</span>`).join("")}
                      </span>
                    </div>
                  </div>

                  <div class="scene-footer" data-sv="footer">
                    <button class="btn-gold btn-gold--sm" id="film-done" type="button">
                      <span>Tiếp tục</span>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6.5 18.5 12 13 17.5"/></svg>
                    </button>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </div>

        <nav class="mem-nav-bar" aria-label="Điều hướng các chặng ký ức">
          <button class="mem-nav-btn" id="mem-prev" type="button" aria-label="Chặng trước">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
          </button>
          <span class="mem-nav-index" id="mem-nav-index" aria-live="polite">01 / 08</span>
          <button class="mem-nav-btn" id="mem-next" type="button" aria-label="Chặng tiếp theo">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
          </button>
        </nav>
      </div>
    `;

    const eyebrowEl = root.querySelector("#film-eyebrow");
    const titleEl = root.querySelector("#film-title");
    const viewportEl = root.querySelector("#mem-viewport");
    const camEl = root.querySelector("#mem-cam");
    const trackEl = root.querySelector("#mem-track");
    const svgEl = root.querySelector("#mem-svg");
    const guidePath = root.querySelector("#mem-thread-guide");
    const silkPath = root.querySelector("#mem-thread-silk");
    const beadEl = root.querySelector("#mem-thread-bead");
    const navIndexEl = root.querySelector("#mem-nav-index");
    const navPrevBtn = root.querySelector("#mem-prev");
    const navNextBtn = root.querySelector("#mem-next");
    const stations = Array.from(root.querySelectorAll(".mem-station"));
    const polaroids = Array.from(root.querySelectorAll(".pu-polaroid"));
    const finalDigits = Array.from(root.querySelectorAll(".pu-final__d"));
    const sv = (k) => root.querySelector(`[data-sv="${k}"]`);

    /* ---------- TRẠNG THÁI CAMERA LÒ XO & SỢI CHỈ KÝ ỨC ---------- */
    let destroyed = false;
    let rafId = 0;
    let vw = 1200;
    let vh = 700;
    let stride = 840;
    let stationW = 800;
    let stationCx = [];
    let stationPathLen = [];
    let totalPathLen = 1;

    let activeIdx = 0;
    let moodIdx = -1;
    let camX = 0;
    let camVel = 0;
    let camTarget = 0;
    let smoothTiltY = 0;
    let smoothZoomZ = 0;
    let threadLen = 0;
    let threadTargetLen = 0;

    let manualControl = false;
    let autoTimer = 0;
    let wheelTimer = 0;
    let revealGen = 0;
    const revealed = new Array(TOTAL_STATIONS).fill(false);
    const revealing = new Array(TOTAL_STATIONS).fill(false);

    function waitFor(ms, checkAlive) {
      if (reduceMotion) return Promise.resolve();
      return new Promise((resolve) => {
        const start = performance.now();
        function step() {
          if (!checkAlive() || performance.now() - start >= ms) { resolve(); return; }
          requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      });
    }

    /* Đo tọa độ thuần (không chịu ảnh hưởng CSS transform) của tâm đinh ghim trong .mem-track */
    function pinPosInTrack(pin) {
      let x = pin.offsetWidth * 0.5;
      let y = pin.offsetHeight * 0.5;
      let cur = pin;
      while (cur && cur !== trackEl) {
        x += cur.offsetLeft;
        y += cur.offsetTop;
        cur = cur.offsetParent;
      }
      return { x, y };
    }

    /* Xây dựng tọa độ 8 trạm & đường cong sợi chỉ ký ức đi qua đúng tâm các đinh ghim */
    function layoutTrack(preserveCam = true) {
      const prevStride = stride || 1;
      const ratio = preserveCam ? camX / prevStride : activeIdx;

      vw = viewportEl.clientWidth || window.innerWidth;
      vh = viewportEl.clientHeight || window.innerHeight;
      const isNarrow = vw <= 760;
      stride = isNarrow ? Math.round(vw * 0.96) : Math.round(clamp(vw * 0.8, 760, 1000));
      stationW = isNarrow ? Math.round(vw * 0.94) : Math.min(stride - 40, 900);

      stationCx = [];
      stations.forEach((st, i) => {
        const cx = i * stride;
        stationCx.push(cx);
        st.style.width = `${stationW}px`;
        st.style.left = `${cx - stationW / 2}px`;
      });

      const worldW = (TOTAL_STATIONS - 1) * stride + stride;
      trackEl.style.width = `${worldW}px`;
      svgEl.setAttribute("width", String(worldW));
      svgEl.setAttribute("height", String(vh));
      svgEl.setAttribute("viewBox", `0 0 ${worldW} ${vh}`);

      const pinPts = stations.map((st, i) => {
        const pin = st.querySelector(".mem-pin");
        return pin ? pinPosInTrack(pin) : { x: stationCx[i], y: 32 };
      });

      const droop = isNarrow ? 22 : 34;
      const leadX = pinPts[0].x - stride * 0.56;
      const leadY = pinPts[0].y + droop * 0.55;
      let d = `M ${leadX.toFixed(1)} ${leadY.toFixed(1)} `;
      d += `C ${(leadX + stride * 0.22).toFixed(1)} ${(leadY + 4).toFixed(1)}, ${(pinPts[0].x - stride * 0.2).toFixed(1)} ${(pinPts[0].y + 10).toFixed(1)}, ${pinPts[0].x.toFixed(1)} ${pinPts[0].y.toFixed(1)}`;

      for (let i = 0; i < TOTAL_STATIONS - 1; i++) {
        const p0 = pinPts[i];
        const p1 = pinPts[i + 1];
        const dx = p1.x - p0.x;
        const dip = droop + (i % 2 === 0 ? 4 : -3);
        d += ` C ${(p0.x + dx * 0.34).toFixed(1)} ${(p0.y + dip).toFixed(1)}, ${(p1.x - dx * 0.34).toFixed(1)} ${(p1.y + dip).toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
      }

      guidePath.setAttribute("d", d);
      silkPath.setAttribute("d", d);

      totalPathLen = Math.max(1, silkPath.getTotalLength());
      silkPath.style.strokeDasharray = `${totalPathLen}`;

      // Tìm chiều dài cung chính xác tại từng đinh ghim (X tăng đơn điệu)
      stationPathLen = pinPts.map((pt) => {
        let lo = 0;
        let hi = totalPathLen;
        for (let k = 0; k < 18; k++) {
          const mid = (lo + hi) * 0.5;
          if (silkPath.getPointAtLength(mid).x < pt.x) lo = mid;
          else hi = mid;
        }
        return (lo + hi) * 0.5;
      });

      camTarget = stationCx[activeIdx];
      camX = preserveCam ? clamp(ratio * stride, 0, stationCx[TOTAL_STATIONS - 1]) : camTarget;
      const targetIdxForThread = clamp(
        revealed.reduce((acc, done, idx) => (done ? Math.max(acc, idx + 1) : acc), activeIdx),
        0,
        TOTAL_STATIONS - 1
      );
      threadTargetLen = Math.max(threadTargetLen, stationPathLen[targetIdxForThread]);
      if (preserveCam) threadLen = Math.min(threadLen, totalPathLen);
    }

    function updateHeaderAndMood(idx) {
      if (idx === moodIdx) return;
      moodIdx = idx;
      if (navIndexEl) navIndexEl.textContent = `${pad2(idx + 1)} / ${pad2(TOTAL_STATIONS)}`;
      if (navPrevBtn) navPrevBtn.disabled = idx <= 0;
      if (navNextBtn) navNextBtn.disabled = idx >= TOTAL_STATIONS - 1;

      if (idx === IDX_P) {
        eyebrowEl.textContent = "Chương II · Giải mã P";
        titleEl.textContent = "Biểu thức P";
      } else if (idx === IDX_U) {
        eyebrowEl.textContent = "Chương II · Giải mã U";
        titleEl.textContent = "Biểu thức U";
      } else if (idx === IDX_PU) {
        eyebrowEl.textContent = "Chương II · Hội tụ";
        titleEl.textContent = "Con số manh mối PU";
      } else {
        eyebrowEl.textContent = "Chương II · Ký ức Đà Lạt";
        titleEl.textContent = "Dấu Vết Thời Gian";
      }
    }

    /* Hoàn tất tức thì bất kỳ trạm nào (khi người dùng vuốt nhảy qua nhanh) */
    function finishStationInstant(i) {
      if (i < 0 || i >= TOTAL_STATIONS) return;
      const st = stations[i];
      st.classList.add("is-lit");

      if (i < items.length) {
        st.classList.add("is-photo", "is-time", "is-math", "is-done");
        st.querySelectorAll(".ftok, .fop").forEach((n) => {
          n.classList.add("is-in");
          n.classList.remove("is-lit");
        });
        const sumEl = st.querySelector(`[data-sum="${i}"]`);
        if (sumEl) {
          sumEl.textContent = String(items[i].sum);
          sumEl.classList.add("is-in");
        }
      } else if (i === IDX_P) {
        ["pPic2", "pPic5", "pGhost", "pRule", "pSub", "p1", "p2", "pRes"]
          .forEach((k) => { const n = sv(k); if (n) n.classList.add("is-in"); });
        sv("pPic2").classList.add("is-glow");
        sv("pPic5").classList.add("is-glow");
        ["c1", "c2"].forEach((k) => { const n = sv(k); if (n) n.classList.add("is-crossed"); });
      } else if (i === IDX_U) {
        ["uBday", "uNote", "uRule", "uSub", "uRes"]
          .forEach((k) => { const n = sv(k); if (n) n.classList.add("is-in"); });
        sv("uBday").classList.add("is-lit");
      } else if (i === IDX_PU) {
        polaroids.forEach((p, pi) => {
          p.classList.toggle("is-glow", pi === 1 || pi === 4);
          p.classList.toggle("is-dim", pi !== 1 && pi !== 4);
        });
        ["fRow", "f1", "f2", "fHero", "footer"]
          .forEach((k) => { const n = sv(k); if (n) n.classList.add("is-in"); });
        finalDigits.forEach((d) => d.classList.add("is-in"));
      }

      revealed[i] = true;
      revealing[i] = false;
    }

    function extendThreadAndAutoAdvance(i, myGen, delayMs = 1850) {
      const nextIdx = Math.min(i + 1, TOTAL_STATIONS - 1);
      threadTargetLen = Math.max(threadTargetLen, stationPathLen[nextIdx]);
      if (stations[nextIdx]) {
        stations[nextIdx].classList.add("is-lit");
        if (nextIdx < items.length) {
          setTimeout(() => {
            if (!destroyed && myGen === revealGen) stations[nextIdx].classList.add("is-photo");
          }, 520);
        }
      }

      if (!manualControl && activeIdx === i && i < TOTAL_STATIONS - 1) {
        clearTimeout(autoTimer);
        autoTimer = setTimeout(() => {
          if (destroyed || manualControl || myGen !== revealGen || activeIdx !== i) return;
          goToStation(i + 1, false);
        }, delayMs);
      }
    }

    /* Trình diễn 3 nhịp cho từng mốc ảnh ①..⑤ */
    async function revealMilestone(i) {
      if (destroyed || i < 0 || i >= items.length) return;
      if (revealed[i] || revealing[i]) {
        stations[i].classList.add("is-lit");
        return;
      }

      const myGen = revealGen;
      const alive = () => !destroyed && myGen === revealGen;
      revealing[i] = true;

      const st = stations[i];
      const item = items[i];
      const ftoks = Array.from(st.querySelectorAll(".ftok"));
      const fops = Array.from(st.querySelectorAll(".fop"));
      const sumEl = st.querySelector(`[data-sum="${i}"]`);

      if (reduceMotion) {
        finishStationInstant(i);
        extendThreadAndAutoAdvance(i, myGen, 1200);
        return;
      }

      threadTargetLen = Math.max(threadTargetLen, stationPathLen[i]);
      st.classList.add("is-lit");

      // NHỊP 1: Hình ảnh mốc lớn treo hoài niệm
      await waitFor(140, alive);
      if (!alive()) return;
      st.classList.add("is-photo");
      SFX.filmClick();

      // NHỊP 2: Khoảng thời gian tương ứng & trích dẫn
      await waitFor(800, alive);
      if (!alive()) return;
      st.classList.add("is-time");

      // NHỊP 3: Phép toán tách 5 số & tổng nhũ vàng
      await waitFor(840, alive);
      if (!alive()) return;
      st.classList.add("is-math");

      await waitFor(260, alive);
      if (!alive()) return;
      sumEl.classList.add("is-in");

      let acc = 0;
      for (let k = 0; k < ftoks.length; k++) {
        if (!alive()) return;
        ftoks[k].classList.add("is-in", "is-lit");
        if (fops[k]) fops[k].classList.add("is-in");
        acc += item.parts[k];
        sumEl.textContent = String(acc);
        SFX.letterPop(k + i);
        await waitFor(235, alive);
        if (!alive()) return;
        ftoks[k].classList.remove("is-lit");
      }

      st.classList.add("is-done");
      revealed[i] = true;
      revealing[i] = false;
      SFX.stepChime(i % 4);
      extendThreadAndAutoAdvance(i, myGen, 1850);
    }

    /* Chặng 6: Trình diễn trực quan Biểu thức P */
    async function revealStageP() {
      if (destroyed || revealed[IDX_P] || revealing[IDX_P]) return;
      const myGen = revealGen;
      const alive = () => !destroyed && myGen === revealGen;
      revealing[IDX_P] = true;

      if (reduceMotion) {
        finishStationInstant(IDX_P);
        extendThreadAndAutoAdvance(IDX_P, myGen, 1200);
        return;
      }

      threadTargetLen = Math.max(threadTargetLen, stationPathLen[IDX_P]);
      stations[IDX_P].classList.add("is-lit");

      await waitFor(220, alive);
      if (!alive()) return;
      sv("pPic2").classList.add("is-in", "is-glow");
      sv("pPic5").classList.add("is-in", "is-glow");
      sv("pRule").classList.add("is-in");
      SFX.stepChime(0);

      await waitFor(760, alive);
      if (!alive()) return;
      sv("c1").classList.add("is-crossed");
      sv("c2").classList.add("is-crossed");
      sv("pGhost").classList.add("is-in");
      SFX.keyTick();

      await waitFor(720, alive);
      if (!alive()) return;
      sv("pSub").classList.add("is-in");
      sv("p1").classList.add("is-in");

      await waitFor(660, alive);
      if (!alive()) return;
      sv("p2").classList.add("is-in");
      SFX.keyTick();

      await waitFor(620, alive);
      if (!alive()) return;
      sv("pRes").classList.add("is-in");
      SFX.stepChime(1);

      revealed[IDX_P] = true;
      revealing[IDX_P] = false;
      extendThreadAndAutoAdvance(IDX_P, myGen, 2000);
    }

    /* Chặng 7: Trình diễn trực quan Biểu thức U */
    async function revealStageU() {
      if (destroyed || revealed[IDX_U] || revealing[IDX_U]) return;
      const myGen = revealGen;
      const alive = () => !destroyed && myGen === revealGen;
      revealing[IDX_U] = true;

      if (reduceMotion) {
        finishStationInstant(IDX_U);
        extendThreadAndAutoAdvance(IDX_U, myGen, 1200);
        return;
      }

      threadTargetLen = Math.max(threadTargetLen, stationPathLen[IDX_U]);
      stations[IDX_U].classList.add("is-lit");

      await waitFor(220, alive);
      if (!alive()) return;
      sv("uBday").classList.add("is-in");
      SFX.stepChime(2);

      await waitFor(620, alive);
      if (!alive()) return;
      sv("uBday").classList.add("is-lit");
      sv("uNote").classList.add("is-in");
      SFX.keyTick();

      await waitFor(680, alive);
      if (!alive()) return;
      sv("uRule").classList.add("is-in");

      await waitFor(680, alive);
      if (!alive()) return;
      sv("uSub").classList.add("is-in");
      SFX.keyTick();

      await waitFor(640, alive);
      if (!alive()) return;
      sv("uRes").classList.add("is-in");
      SFX.stepChime(3);

      revealed[IDX_U] = true;
      revealing[IDX_U] = false;
      extendThreadAndAutoAdvance(IDX_U, myGen, 1950);
    }

    /* Chặng 8: Hội tụ P × U = 15129 */
    async function revealStagePU() {
      if (destroyed || revealed[IDX_PU] || revealing[IDX_PU]) return;
      const myGen = revealGen;
      const alive = () => !destroyed && myGen === revealGen;
      revealing[IDX_PU] = true;

      if (reduceMotion) {
        finishStationInstant(IDX_PU);
        return;
      }

      threadTargetLen = stationPathLen[IDX_PU];
      stations[IDX_PU].classList.add("is-lit");

      await waitFor(260, alive);
      if (!alive()) return;
      polaroids.forEach((p, pi) => {
        p.classList.toggle("is-glow", pi === 1 || pi === 4);
        p.classList.toggle("is-dim", pi !== 1 && pi !== 4);
      });
      sv("fRow").classList.add("is-in");
      sv("f1").classList.add("is-in");
      SFX.stepChime(1);

      await waitFor(740, alive);
      if (!alive()) return;
      sv("f2").classList.add("is-in");
      SFX.keyTick();

      await waitFor(580, alive);
      if (!alive()) return;
      sv("fHero").classList.add("is-in");

      await waitFor(240, alive);
      if (!alive()) return;
      for (let i = 0; i < finalDigits.length; i++) {
        if (!alive()) return;
        finalDigits[i].classList.add("is-in");
        SFX.letterPop(i + 2);
        await waitFor(125, alive);
      }
      if (!alive()) return;

      SFX.clueReveal();
      sv("footer").classList.add("is-in");
      revealed[IDX_PU] = true;
      revealing[IDX_PU] = false;
      const r = sv("fNum").getBoundingClientRect();
      if (r.width > 0) FX.sparkBurst(r.left + r.width / 2, r.top + r.height / 2, 46);
    }

    function triggerStation(idx) {
      if (idx < items.length) revealMilestone(idx);
      else if (idx === IDX_P) revealStageP();
      else if (idx === IDX_U) revealStageU();
      else if (idx === IDX_PU) revealStagePU();
    }

    function goToStation(nextIdx, fromUser = true) {
      if (destroyed) return;
      const target = clamp(nextIdx, 0, TOTAL_STATIONS - 1);
      if (fromUser) {
        manualControl = true;
        clearTimeout(autoTimer);
      }

      for (let k = 0; k < target; k++) {
        if (!revealed[k]) finishStationInstant(k);
      }

      activeIdx = target;
      camTarget = stationCx[activeIdx];
      threadTargetLen = Math.max(threadTargetLen, stationPathLen[activeIdx]);
      updateHeaderAndMood(activeIdx);
      triggerStation(activeIdx);
    }

    function replayAll() {
      if (destroyed) return;
      ++revealGen;
      clearTimeout(autoTimer);
      manualControl = false;

      stations.forEach((st, i) => {
        revealed[i] = false;
        revealing[i] = false;
        st.classList.remove("is-lit", "is-photo", "is-time", "is-math", "is-done");
        if (i < items.length) {
          st.querySelectorAll(".ftok, .fop").forEach((n) => n.classList.remove("is-in", "is-lit"));
          const sumEl = st.querySelector(`[data-sum="${i}"]`);
          if (sumEl) {
            sumEl.textContent = "0";
            sumEl.classList.remove("is-in");
          }
        }
      });

      root.querySelectorAll("[data-sv]").forEach((n) => {
        n.classList.remove("is-in", "is-glow", "is-lit", "is-crossed");
      });
      polaroids.forEach((p) => p.classList.remove("is-dim", "is-glow"));
      finalDigits.forEach((d) => d.classList.remove("is-in"));

      threadLen = 0;
      threadTargetLen = stationPathLen[0];
      activeIdx = 0;
      camTarget = stationCx[0];
      updateHeaderAndMood(0);
      revealMilestone(0);
    }

    /* ---------- VÒNG LẶP CAMERA LÒ XO TẮT DẦN & SỢI CHỈ KÝ ỨC ---------- */
    let dragging = false;
    let lastTime = performance.now();

    function tick(now) {
      if (destroyed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const omega = dragging ? 26 : 4.2;
      const zeta = dragging ? 1.0 : 0.96;
      const acc = omega * omega * (camTarget - camX) - 2 * zeta * omega * camVel;
      camVel += acc * dt;
      camX += camVel * dt;

      if (!dragging && Math.abs(camTarget - camX) < 0.25 && Math.abs(camVel) < 0.8) {
        camX = camTarget;
        camVel = 0;
      }

      const targetTiltY = clamp(-camVel * 0.0042, -5.2, 5.2);
      const targetZoomZ = -clamp(Math.abs(camVel) * 0.022, 0, 26);
      const blend = 1 - Math.exp(-dt * 9.5);
      smoothTiltY += (targetTiltY - smoothTiltY) * blend;
      smoothZoomZ += (targetZoomZ - smoothZoomZ) * blend;

      camEl.style.transform = `translate3d(0, 0, ${smoothZoomZ.toFixed(2)}px) rotateY(${smoothTiltY.toFixed(3)}deg)`;
      trackEl.style.transform = `translate3d(${(vw * 0.5 - camX).toFixed(2)}px, 0, 0)`;

      const nearest = clamp(Math.round(camX / stride), 0, TOTAL_STATIONS - 1);
      updateHeaderAndMood(nearest);
      if (FX && FX.setCameraOffset) {
        FX.setCameraOffset(-camX * 0.045, 0);
      }

      for (let i = 0; i < TOTAL_STATIONS; i++) {
        const offset = (stationCx[i] - camX) / stride;
        const absD = Math.min(1.45, Math.abs(offset));
        const sc = 1 - absD * 0.1;
        const op = clamp(1 - absD * 0.66, 0.14, 1);
        const ty = absD * 14;
        const ry = clamp(offset * -9.5, -13.5, 13.5);
        const st = stations[i];
        st.style.transform = `translate3d(0, ${ty.toFixed(1)}px, 0) scale(${sc.toFixed(4)}) rotateY(${ry.toFixed(2)}deg)`;
        st.style.opacity = op.toFixed(3);
        st.classList.toggle("is-focused", absD < 0.24);
        if (dragging && i < items.length && absD < 0.78) {
          st.classList.add("is-lit", "is-photo");
        }
      }

      const tBlend = 1 - Math.exp(-dt * 2.9);
      threadLen += (threadTargetLen - threadLen) * tBlend;
      const clampedLen = clamp(threadLen, 0, totalPathLen);
      const dashOff = Math.max(0, totalPathLen - clampedLen);
      silkPath.style.strokeDashoffset = `${dashOff.toFixed(2)}`;

      const pt = silkPath.getPointAtLength(clampedLen);
      beadEl.setAttribute("cx", pt.x.toFixed(1));
      beadEl.setAttribute("cy", pt.y.toFixed(1));
      beadEl.style.opacity = clampedLen > 4 && clampedLen < totalPathLen - 2 ? "1" : "0.72";

      rafId = requestAnimationFrame(tick);
    }

    /* ---------- TƯƠNG TÁC VUỐT / KÉO NGANG 1:1, CON LĂN & PHÍM MŨI TÊN ---------- */
    let drag = null;

    viewportEl.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      manualControl = true;
      clearTimeout(autoTimer);
      dragging = true;
      viewportEl.classList.add("is-dragging");
      try { viewportEl.setPointerCapture(e.pointerId); } catch {}
      drag = {
        id: e.pointerId,
        sx: e.clientX,
        lastX: e.clientX,
        lastT: performance.now(),
        vx: 0,
        startCam: camX,
      };
    });

    viewportEl.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const now = performance.now();
      const dt = Math.max(4, now - drag.lastT);
      const instVx = ((e.clientX - drag.lastX) / dt) * 1000;
      drag.vx = drag.vx * 0.55 + instVx * 0.45;
      drag.lastX = e.clientX;
      drag.lastT = now;

      const raw = drag.startCam - (e.clientX - drag.sx);
      const maxX = stationCx[TOTAL_STATIONS - 1];
      if (raw < 0) camTarget = raw * 0.28;
      else if (raw > maxX) camTarget = maxX + (raw - maxX) * 0.28;
      else camTarget = raw;
    });

    function endDrag(e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      const dx = (e ? e.clientX : drag.lastX) - drag.sx;
      const vx = drag.vx;
      drag = null;
      dragging = false;
      viewportEl.classList.remove("is-dragging");

      camVel = clamp(-vx * 0.48, -1400, 1400);

      let next = activeIdx;
      const threshold = stride * 0.16;
      if (dx < -threshold || vx < -260) next = activeIdx + 1;
      else if (dx > threshold || vx > 260) next = activeIdx - 1;
      else next = Math.round(camX / stride);

      goToStation(next, true);
    }

    viewportEl.addEventListener("pointerup", endDrag);
    viewportEl.addEventListener("pointercancel", endDrag);

    let wheelAccum = 0;
    const onWheel = (e) => {
      if (destroyed) return;
      e.preventDefault();
      manualControl = true;
      clearTimeout(autoTimer);
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      wheelAccum += delta;
      clearTimeout(wheelTimer);
      if (Math.abs(wheelAccum) > 65) {
        const dir = wheelAccum > 0 ? 1 : -1;
        wheelAccum = 0;
        goToStation(activeIdx + dir, true);
      } else {
        wheelTimer = setTimeout(() => { wheelAccum = 0; }, 180);
      }
    };
    viewportEl.addEventListener("wheel", onWheel, { passive: false });

    const onKey = (e) => {
      if (e.key === "ArrowRight") goToStation(activeIdx + 1, true);
      else if (e.key === "ArrowLeft") goToStation(activeIdx - 1, true);
    };
    window.addEventListener("keydown", onKey);

    const onResize = () => layoutTrack(true);
    window.addEventListener("resize", onResize);

    if (navPrevBtn) navPrevBtn.addEventListener("click", () => goToStation(activeIdx - 1, true));
    if (navNextBtn) navNextBtn.addEventListener("click", () => goToStation(activeIdx + 1, true));

    root.querySelector("#film-done").addEventListener("click", () => {
      SFX.pageTurn();
      if (onDone) onDone();
    });

    if (setReplay) setReplay(() => replayAll(), "Xem lại sợi chỉ ký ức");

    layoutTrack(false);
    threadLen = 0;
    threadTargetLen = stationPathLen[0];
    updateHeaderAndMood(0);
    lastTime = performance.now();
    rafId = requestAnimationFrame(tick);
    revealMilestone(0);

    return () => {
      destroyed = true;
      ++revealGen;
      cancelAnimationFrame(rafId);
      clearTimeout(autoTimer);
      clearTimeout(wheelTimer);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      if (FX && FX.setCameraOffset) FX.setCameraOffset(0, 0);
      if (setReplay) setReplay(null);
      root.innerHTML = "";
    };
  }

  /* ========================================================================
     CHƯƠNG 3: PHOTOCARD 3D CỦA JAKE (tương tự /jake)
     ======================================================================== */
  function mountJake(root, { onDone, setReplay }) {
    const front = ASSETS.jakeFront || "";
    const back = ASSETS.jakeBack || "";
    const startDate = (CFG.jake && CFG.jake.startDate) || "2024-02-06";

    root.innerHTML = `
      <div class="scene-view jake-scene" id="jake-scene">
        <div class="jake-aura" id="jake-aura" aria-hidden="true"></div>

        <header class="scene-head">
          <p class="scene-head__eyebrow">Chương III · Hiện vật lưu trữ</p>
          <h2 class="scene-head__title">Jake</h2>
        </header>

        <div class="jake-stage">
          <div class="jake-shadow" id="jake-shadow" aria-hidden="true"></div>
          <div class="jake-card" id="jake-card" role="img" aria-label="Photocard 3D của Jake">
            <i class="jc-edge jc-edge--t"></i>
            <i class="jc-edge jc-edge--b"></i>
            <i class="jc-edge jc-edge--l"></i>
            <i class="jc-edge jc-edge--r"></i>

            <div class="jc-face jc-face--front ${front ? "" : "is-missing"}" style="${front ? `--shape: url('${esc(front)}');` : ""}">
              ${front ? `<img src="${esc(front)}" alt="Jake Photocard mặt trước" draggable="false" decoding="async">` : ""}
              <div class="jc-fx jc-glare"></div>
              <div class="jc-fx jc-shine"></div>
              <div class="jc-fallback">Không tìm thấy ảnh mặt trước</div>
            </div>

            <div class="jc-face jc-face--back ${back ? "" : "is-missing"}" style="${back ? `--shape: url('${esc(back)}');` : (front ? `--shape: url('${esc(front)}');` : "")}">
              ${back ? `<img src="${esc(back)}" alt="Jake Photocard mặt sau" draggable="false" decoding="async">` : ""}
              <div class="jc-counter" aria-hidden="true">
                <span class="jc-counter__line">Bạn đã bên</span>
                <span class="jc-counter__brand">ENHYPEN</span>
                <span class="jc-counter__line">được</span>
                <span class="jc-counter__num" id="jc-days">0</span>
                <span class="jc-counter__line">ngày rồi</span>
              </div>
              <div class="jc-fx jc-glare"></div>
              <div class="jc-fx jc-shine"></div>
              <div class="jc-fallback">Không tìm thấy ảnh mặt sau</div>
            </div>
          </div>
        </div>

        <div class="scene-footer">
          <button class="pill-btn" id="jc-flip" type="button">
            <svg viewBox="0 0 24 24"><path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/></svg>
            <span>Lật mặt sau</span>
          </button>
          <button class="btn-gold btn-gold--sm" id="jc-done" type="button">
            <span>Tiếp tục</span>
            <svg viewBox="0 0 24 24"><path d="M5 12h13M13 6.5 18.5 12 13 17.5"/></svg>
          </button>
        </div>
      </div>
    `;

    const scene = root.querySelector("#jake-scene");
    const card = root.querySelector("#jake-card");
    const shadow = root.querySelector("#jake-shadow");
    const aura = root.querySelector("#jake-aura");
    const daysEl = root.querySelector("#jc-days");

    // Đếm ngày bên ENHYPEN giống hệt /jake
    const [sy, sm, sd] = startDate.split("-").map(Number);
    const startUtc = Date.UTC(sy, sm - 1, sd);
    const nowD = new Date();
    const todayUtc = Date.UTC(nowD.getFullYear(), nowD.getMonth(), nowD.getDate());
    daysEl.textContent = String(Math.max(0, Math.round((todayUtc - startUtc) / 86400000)));

    const size = { w: 280, h: 354 };
    function measure() {
      size.w = card.offsetWidth || size.w;
      size.h = card.offsetHeight || size.h;
    }

    root.querySelectorAll(".jc-face").forEach((face) => {
      const img = face.querySelector("img");
      if (!img) { face.classList.add("is-missing"); return; }
      const isFront = face.classList.contains("jc-face--front");
      const ok = () => {
        face.classList.add("is-loaded");
        if (isFront && img.naturalWidth && img.naturalHeight) {
          scene.style.setProperty("--jc-ratio", (img.naturalWidth / img.naturalHeight).toFixed(4));
          measure();
        }
      };
      const fail = () => face.classList.add("is-missing");
      img.addEventListener("load", ok);
      img.addEventListener("error", fail);
      if (img.complete) (img.naturalWidth > 0 ? ok : fail)();
    });

    // Trạng thái xoay 3D — khởi đầu bằng cú xoay điện ảnh nhẹ vào khung hình
    const st = {
      yaw: reduceMotion ? 0 : -200,
      pitch: reduceMotion ? 0 : 12,
      vYaw: 0,
      vPitch: 0,
      tilt: { x: 0, y: 0 },
      goal: reduceMotion ? null : { yaw: 0, pitch: 0 },
      dragging: false,
      hover: false,
      pointer: { x: 0, y: 0 },
      idle: 1,
    };

    function flip() {
      SFX.cardFlip();
      st.vYaw = st.vPitch = 0;
      st.goal = {
        yaw: (Math.round(st.yaw / 180) + 1) * 180,
        pitch: Math.round(st.pitch / 360) * 360,
      };
    }

    function reset() {
      SFX.cardFlip();
      st.vYaw = st.vPitch = 0;
      st.goal = {
        yaw: Math.round(st.yaw / 360) * 360,
        pitch: Math.round(st.pitch / 360) * 360,
      };
    }

    // Kéo xoay & nhấp đúp
    let drag = null;
    let lastTap = 0;
    function onDown(e) {
      if (e.target.closest("button")) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (drag) return;
      drag = {
        id: e.pointerId,
        lx: e.clientX, ly: e.clientY, lt: performance.now(),
        sx: e.clientX, sy: e.clientY, moved: false,
      };
      st.dragging = true;
      st.goal = null;
      st.vYaw = st.vPitch = 0;
      scene.classList.add("is-dragging");
      try { scene.setPointerCapture(e.pointerId); } catch (_) {}
    }

    function onMove(e) {
      if (drag && e.pointerId === drag.id) {
        const now = performance.now();
        const dx = e.clientX - drag.lx;
        const dy = e.clientY - drag.ly;
        const dt = Math.max(1, now - drag.lt) / 1000;
        if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) drag.moved = true;
        const dYaw = dx * 0.42;
        const dPitch = -dy * 0.42;
        st.yaw += dYaw;
        st.pitch += dPitch;
        st.vYaw = clamp(st.vYaw * 0.5 + (dYaw / dt) * 0.5, -850, 850);
        st.vPitch = clamp(st.vPitch * 0.5 + (dPitch / dt) * 0.5, -850, 850);
        drag.lx = e.clientX; drag.ly = e.clientY; drag.lt = now;
      } else if (e.pointerType === "mouse" && !drag) {
        st.pointer.x = clamp((e.clientX / innerWidth - 0.5) * 2, -1, 1);
        st.pointer.y = clamp((e.clientY / innerHeight - 0.5) * 2, -1, 1);
        st.hover = true;
      }
    }

    function onUp(e) {
      if (!drag || e.pointerId !== drag.id) return;
      const now = performance.now();
      if (now - drag.lt > 90) st.vYaw = st.vPitch = 0;
      if (e.type === "pointerup" && !drag.moved) {
        if (now - lastTap < 320) { lastTap = 0; reset(); }
        else lastTap = now;
      } else lastTap = 0;
      st.dragging = false;
      drag = null;
      scene.classList.remove("is-dragging");
      try { scene.releasePointerCapture(e.pointerId); } catch (_) {}
    }

    scene.addEventListener("pointerdown", onDown);
    scene.addEventListener("pointermove", onMove);
    scene.addEventListener("pointerup", onUp);
    scene.addEventListener("pointercancel", onUp);
    root.querySelector("#jc-flip").addEventListener("click", flip);
    if (setReplay) setReplay(reset, "Đặt lại góc nhìn");
    root.querySelector("#jc-done").addEventListener("click", () => {
      SFX.pageTurn();
      if (onDone) onDone();
    });

    const onResize = () => measure();
    window.addEventListener("resize", onResize);
    measure();

    let rafId = 0;
    let last = performance.now();
    function tick(now) {
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;

      if (st.goal) {
        const k = 1 - Math.exp(-5.6 * dt);
        st.yaw += (st.goal.yaw - st.yaw) * k;
        st.pitch += (st.goal.pitch - st.pitch) * k;
        if (Math.abs(st.goal.yaw - st.yaw) < 0.06 && Math.abs(st.goal.pitch - st.pitch) < 0.06) {
          st.yaw = ((st.goal.yaw % 360) + 360) % 360;
          st.pitch = ((st.goal.pitch % 360) + 360) % 360;
          st.goal = null;
        }
      } else if (!st.dragging) {
        st.yaw += st.vYaw * dt;
        st.pitch += st.vPitch * dt;
        const damp = Math.exp(-2.6 * dt);
        st.vYaw *= damp;
        st.vPitch *= damp;
        if (Math.abs(st.vYaw) < 1) st.vYaw = 0;
        if (Math.abs(st.vPitch) < 1) st.vPitch = 0;
      }

      let tx = 0, ty = 0;
      if (!st.dragging && st.hover) {
        tx = -st.pointer.y * 13;
        ty = st.pointer.x * 13;
      }
      const k = 1 - Math.exp(-7 * dt);
      st.tilt.x += (tx - st.tilt.x) * k;
      st.tilt.y += (ty - st.tilt.y) * k;
      st.idle += ((st.dragging || st.goal ? 0.3 : 1) - st.idle) * k;

      const t = now / 1000;
      const amp = reduceMotion ? 0 : st.idle;
      const fy = Math.sin(t * 1.1) * 0.012 * size.w * amp;
      const rx = st.pitch + st.tilt.x + Math.sin(t * 0.8) * 1.6 * amp;
      const ry = st.yaw + st.tilt.y + Math.cos(t * 0.65) * 2.2 * amp;

      card.style.transform = `translate3d(0, ${fy.toFixed(2)}px, 0) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg)`;

      const devX = wrapDev(rx), devY = wrapDev(ry);
      const nx = clamp(devY / 32, -1, 1);
      const ny = clamp(-devX / 32, -1, 1);
      const facing = Math.cos(devX * RAD) * Math.cos(devY * RAD);
      const mag = Math.min(1, Math.hypot(devX, devY) / 35);

      card.style.setProperty("--mx", `${(50 + nx * 50).toFixed(1)}%`);
      card.style.setProperty("--my", `${(50 + ny * 50).toFixed(1)}%`);
      card.style.setProperty("--sx", `${(50 - nx * 30).toFixed(1)}%`);
      card.style.setProperty("--glare", (facing * (0.3 + 0.7 * mag)).toFixed(3));

      const shX = -nx * size.w * 0.14;
      const shY = size.h * 0.5 + size.w * 0.18;
      const squash = 0.35 + 0.65 * Math.max(0, Math.cos(devY * RAD));
      shadow.style.transform = `translate(calc(-50% + ${shX.toFixed(1)}px), ${shY.toFixed(1)}px) scale(${squash.toFixed(3)}, 1)`;
      shadow.style.opacity = (0.5 + 0.36 * Math.max(0, facing)).toFixed(3);
      aura.style.transform = `translate3d(${(nx * 24).toFixed(1)}px, ${(-ny * 24).toFixed(1)}px, 0)`;

      rafId = requestAnimationFrame(tick);
    }
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      if (setReplay) setReplay(null);
      root.innerHTML = "";
    };
  }

  /* ========================================================================
     CHƯƠNG 4: GHÉP TRANH 3D NGHỆ THUẬT (80 MẢNH KHỐI NỔI PHỐI CẢNH 3D)
     + THẺ KỶ NIỆM 3D CÓ MẶT SAU
     ======================================================================== */
  function mountPuzzle3D(root, { onDone, setReplay }) {
    const imgUrl = ASSETS.puzzle || "";
    const COLS = (CFG.puzzle && CFG.puzzle.cols) || 10;
    const ROWS = (CFG.puzzle && CFG.puzzle.rows) || 8;
    const question = (CFG.puzzle && CFG.puzzle.question) || "Có mã là được, bạn đã tìm thấy chưa?";

    root.innerHTML = `
      <div class="scene-view puzzle-scene" id="puzzle-scene">
        <canvas class="puzzle-canvas" id="pz-canvas" aria-hidden="true"></canvas>

        <header class="scene-head">
          <p class="scene-head__eyebrow">Chương IV · Phục dựng ký ức</p>
          <h2 class="scene-head__title">Có mã là được</h2>
        </header>

        <div class="pz-stage" id="pz-stage">
          <div class="pz-aura" aria-hidden="true"></div>
          <div class="pz-card" id="pz-card" role="button" tabindex="0" aria-label="Bức tranh kỷ niệm 3D. Kéo để xoay, chạm để lật mặt sau.">
            <i class="pz-edge pz-edge--t"></i>
            <i class="pz-edge pz-edge--b"></i>
            <i class="pz-edge pz-edge--l"></i>
            <i class="pz-edge pz-edge--r"></i>

            <div class="pz-face pz-face--front">
              <img id="pz-img" src="${esc(imgUrl)}" alt="Bức tranh ghép 80 mảnh" draggable="false" decoding="async">
              <span class="pz-glare" aria-hidden="true"></span>
              <span class="pz-shine" aria-hidden="true"></span>
            </div>

            <div class="pz-face pz-face--back">
              <span class="pz-back__orn" aria-hidden="true">Chương IV</span>
              <p class="pz-back__q">${esc(question)}</p>
              <p class="pz-back__sub">Chúc bạn tuổi mới Mã đáo thành công nhé.</p>
              <span class="pz-glare" aria-hidden="true"></span>
              <span class="pz-shine" aria-hidden="true"></span>
            </div>
          </div>
        </div>

        <p class="pz-status" id="pz-status"></p>

        <div class="scene-footer">
          <button class="pill-btn" id="pz-flip" type="button" hidden>
            <svg viewBox="0 0 24 24"><path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/></svg>
            <span id="pz-flip-label">Lật mặt sau</span>
          </button>
          <button class="btn-gold btn-gold--sm" id="pz-done" type="button" hidden>
            <span>Tiếp tục</span>
            <svg viewBox="0 0 24 24"><path d="M5 12h13M13 6.5 18.5 12 13 17.5"/></svg>
          </button>
        </div>
      </div>
    `;

    const scene = root.querySelector("#puzzle-scene");
    const cv = root.querySelector("#pz-canvas");
    const ctx = cv.getContext("2d");
    const stage = root.querySelector("#pz-stage");
    const card = root.querySelector("#pz-card");
    const imgEl = root.querySelector("#pz-img");
    const statusEl = root.querySelector("#pz-status");
    const btnFlip = root.querySelector("#pz-flip");
    const flipLabel = root.querySelector("#pz-flip-label");
    const btnDone = root.querySelector("#pz-done");

    // Tạo cạnh khớp lồi/lõm nhất quán cho lưới 10x8
    const vEdges = Array.from({ length: ROWS }, () => Array(COLS + 1).fill(0));
    const hEdges = Array.from({ length: ROWS + 1 }, () => Array(COLS).fill(0));
    let seed = 421601;
    const nextBit = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed & 0x10000 ? 1 : -1;
    };
    for (let r = 0; r < ROWS; r++) for (let c = 1; c < COLS; c++) vEdges[r][c] = nextBit();
    for (let r = 1; r < ROWS; r++) for (let c = 0; c < COLS; c++) hEdges[r][c] = nextBit();

    function drawEdge(g, x, y, len, tx, ty, nx, ny, sign, depth) {
      const pt = (t, o = 0) => [x + tx * len * t + nx * o * sign, y + ty * len * t + ny * o * sign];
      if (!sign) { g.lineTo(...pt(1, 0)); return; }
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

    function roundRect(g, x, y, w, h, r) {
      const rad = Math.min(r, w / 2, h / 2);
      g.beginPath();
      g.moveTo(x + rad, y);
      g.arcTo(x + w, y, x + w, y + h, rad);
      g.arcTo(x + w, y + h, x, y + h, rad);
      g.arcTo(x, y + h, x, y, rad);
      g.arcTo(x, y, x + w, y, rad);
      g.closePath();
    }

    // Nhân ma trận xoay 3D Euler (Rx * Ry * Rz)
    function rotMatrix(rx, ry, rz) {
      const cx = Math.cos(rx), sx = Math.sin(rx);
      const cy = Math.cos(ry), sy = Math.sin(ry);
      const cz = Math.cos(rz), sz = Math.sin(rz);
      return [
        cy * cz,                    -cy * sz,                   sy,
        sx * sy * cz + cx * sz,     -sx * sy * sz + cx * cz,    -sx * cy,
        -cx * sy * cz + sx * sz,    cx * sy * sz + sx * cz,     cx * cy,
      ];
    }

    function mulMat(A, B) {
      const C = new Array(9);
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          C[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c];
        }
      }
      return C;
    }

    let W = 0, H = 0, DPR = 1;
    let boardRect = null;
    let sprites = null;
    let fullBoard = null;
    let pieces = [];
    let glints = [];
    let assembling = false;
    let sweeping = false;
    let startTime = 0;
    let sweepStart = 0;
    let destroyed = false;
    let rafId = 0;
    let snapSoundCd = 0;

    function resizeCanvas() {
      const box = scene.getBoundingClientRect();
      DPR = Math.min(devicePixelRatio || 1, 2);
      W = Math.max(1, box.width);
      H = Math.max(1, box.height);
      cv.width = Math.round(W * DPR);
      cv.height = Math.round(H * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      const sr = stage.getBoundingClientRect();
      boardRect = {
        left: sr.left - box.left,
        top: sr.top - box.top,
        width: sr.width,
        height: sr.height,
        cx: sr.left - box.left + sr.width / 2,
        cy: sr.top - box.top + sr.height / 2,
      };
    }

    function buildPieceSprites(img, bw, bh) {
      const full = document.createElement("canvas");
      full.width = Math.max(1, Math.round(bw * DPR));
      full.height = Math.max(1, Math.round(bh * DPR));
      const fg = full.getContext("2d");
      fg.setTransform(DPR, 0, 0, DPR, 0, 0);

      const ir = img.naturalWidth / img.naturalHeight;
      const br = bw / bh;
      let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
      if (ir > br) { sw = img.naturalHeight * br; sx = (img.naturalWidth - sw) / 2; }
      else { sh = img.naturalWidth / br; sy = (img.naturalHeight - sh) / 2; }

      fg.save();
      roundRect(fg, 0, 0, bw, bh, 12);
      fg.clip();
      fg.drawImage(img, sx, sy, sw, sh, 0, 0, bw, bh);
      fg.restore();

      const cw = bw / COLS;
      const ch = bh / ROWS;
      const depth = Math.min(cw, ch) * 0.23;
      const pad = Math.ceil(depth * 1.35 + 4);
      const list = [];

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const signs = {
            top: r > 0 ? -hEdges[r][c] : 0,
            right: c < COLS - 1 ? vEdges[r][c + 1] : 0,
            bottom: r < ROWS - 1 ? hEdges[r + 1][c] : 0,
            left: c > 0 ? -vEdges[r][c] : 0,
          };

          const swCss = cw + pad * 2;
          const shCss = ch + pad * 2;
          const gx = c * cw;
          const gy = r * ch;

          // 1) Mặt ảnh mảnh ghép + đường vát ánh vàng tinh tế
          const face = document.createElement("canvas");
          face.width = Math.ceil(swCss * DPR);
          face.height = Math.ceil(shCss * DPR);
          const pg = face.getContext("2d");
          pg.setTransform(DPR, 0, 0, DPR, 0, 0);

          pg.save();
          roundRect(pg, pad - gx, pad - gy, bw, bh, 12);
          pg.clip();
          tracePiece(pg, pad, pad, cw, ch, signs, depth);
          pg.clip();
          pg.drawImage(full, 0, 0, full.width, full.height, pad - gx, pad - gy, bw, bh);
          tracePiece(pg, pad, pad, cw, ch, signs, depth);
          pg.lineWidth = 1.25;
          pg.strokeStyle = "rgba(255, 238, 198, 0.56)";
          pg.stroke();
          pg.restore();

          // 2) Lớp cạnh dày 3D ánh đồng vàng (vẽ xếp tầng khi mảnh nghiêng)
          const bevel = document.createElement("canvas");
          bevel.width = face.width;
          bevel.height = face.height;
          const bg = bevel.getContext("2d");
          bg.setTransform(DPR, 0, 0, DPR, 0, 0);
          bg.save();
          roundRect(bg, pad - gx, pad - gy, bw, bh, 12);
          bg.clip();
          tracePiece(bg, pad, pad, cw, ch, signs, depth);
          const grad = bg.createLinearGradient(0, 0, swCss, shCss);
          grad.addColorStop(0, "#d7b06e");
          grad.addColorStop(0.5, "#87612c");
          grad.addColorStop(1, "#4d3417");
          bg.fillStyle = grad;
          bg.fill();
          bg.restore();

          list.push({
            r, c, face, bevel,
            w: face.width / DPR,
            h: face.height / DPR,
            pad,
            tx: gx + cw / 2 - bw / 2,
            ty: gy + ch / 2 - bh / 2,
            cw, ch,
          });
        }
      }
      fullBoard = full;
      sprites = list;
    }

    const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4);
    const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

    function startAssembly() {
      if (!sprites || !boardRect) return;
      if (reduceMotion) {
        finishAssembly();
        return;
      }

      stage.classList.remove("is-ready");
      btnFlip.hidden = true;
      btnDone.hidden = true;
      if (setReplay) setReplay(null);
      statusEl.textContent = "";

      const maxD = Math.hypot(0.5, 0.5);
      pieces = sprites.map((sp) => {
        const nx = (sp.c + 0.5) / COLS - 0.5;
        const ny = (sp.r + 0.5) / ROWS - 0.5;
        const dist = Math.hypot(nx, ny);
        const ang = Math.atan2(ny, nx);

        // Xoáy ốc 3D từ ngoài vào tâm, nhiều tầng chiều sâu Z (cả phía trước lẫn phía sau)
        const order = 1 - dist / maxD;
        const spiral = ((ang + Math.PI) / TAU) * 0.22;
        const delay = 0.14 + order * 2.05 + spiral + rand(-0.08, 0.1);
        const dur = rand(1.15, 1.52);

        const orbitR = rand(Math.max(boardRect.width, 320) * 0.65, Math.max(boardRect.width, 380) * 1.12);
        const orbitA = ang + rand(-0.9, 0.9);
        const startX = Math.cos(orbitA) * orbitR;
        const startY = Math.sin(orbitA) * orbitR * 0.72;
        const startZ = Math.random() < 0.55 ? rand(-560, -180) : rand(240, 620);

        return {
          sp,
          sx: startX, sy: startY, sz: startZ,
          swirl: (Math.random() < 0.5 ? 1 : -1) * rand(1.1, 2.4),
          srx: rand(-2.8, 2.8),
          sry: rand(-3.4, 3.4),
          srz: rand(-2.2, 2.2),
          delay, dur,
          locked: false,
          lockAt: 0,
        };
      });

      glints = [];
      assembling = true;
      sweeping = false;
      startTime = performance.now();
      cv.classList.add("is-visible");
    }

    function finishAssembly() {
      assembling = false;
      sweeping = false;
      cv.classList.remove("is-visible");
      ctx.clearRect(0, 0, W, H);
      stage.classList.add("is-ready");
      btnFlip.hidden = false;
      btnDone.hidden = false;
      statusEl.textContent = "";
      if (setReplay) {
        setReplay(() => {
          cardSt.yaw = cardSt.pitch = 0;
          cardSt.goal = null;
          flipLabel.textContent = "Lật mặt sau";
          startAssembly();
        }, "Ghép lại 3D");
      }
    }

    function drawStar(x, y, r, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "#fff1cc";
      ctx.translate(x, y);
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(r * 0.18, -r * 0.18, r, 0);
      ctx.quadraticCurveTo(r * 0.18, r * 0.18, 0, r);
      ctx.quadraticCurveTo(-r * 0.18, r * 0.18, -r, 0);
      ctx.quadraticCurveTo(-r * 0.18, -r * 0.18, 0, -r);
      ctx.fill();
      ctx.restore();
    }

    /* ---------- Thẻ 3D tương tác sau khi ghép xong ---------- */
    const cardSt = {
      yaw: 0, pitch: 0, vYaw: 0, vPitch: 0,
      tilt: { x: 0, y: 0 }, goal: null,
      dragging: false, hover: false, pointer: { x: 0, y: 0 },
    };

    function flipCard() {
      SFX.cardFlip();
      const nextFlip = (Math.round(cardSt.yaw / 180) + 1) * 180;
      cardSt.vYaw = cardSt.vPitch = 0;
      cardSt.goal = { yaw: nextFlip, pitch: 0 };
      const isBack = Math.abs(Math.round(nextFlip / 180)) % 2 === 1;
      flipLabel.textContent = isBack ? "Xem mặt tranh" : "Lật mặt sau";
    }

    let drag = null;
    card.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      drag = { id: e.pointerId, lx: e.clientX, ly: e.clientY, lt: performance.now(), sx: e.clientX, sy: e.clientY, moved: false };
      cardSt.dragging = true;
      cardSt.goal = null;
      cardSt.vYaw = cardSt.vPitch = 0;
      card.classList.add("is-dragging");
      try { card.setPointerCapture(e.pointerId); } catch (_) {}
    });

    card.addEventListener("pointermove", (e) => {
      if (drag && e.pointerId === drag.id) {
        const now = performance.now();
        const dx = e.clientX - drag.lx;
        const dy = e.clientY - drag.ly;
        const dt = Math.max(1, now - drag.lt) / 1000;
        if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) drag.moved = true;
        const dyaw = dx * 0.42;
        const dpitch = -dy * 0.42;
        cardSt.yaw += dyaw;
        cardSt.pitch = clamp(cardSt.pitch + dpitch, -65, 65);
        cardSt.vYaw = clamp(cardSt.vYaw * 0.5 + (dyaw / dt) * 0.5, -700, 700);
        cardSt.vPitch = clamp(cardSt.vPitch * 0.5 + (dpitch / dt) * 0.5, -500, 500);
        drag.lx = e.clientX; drag.ly = e.clientY; drag.lt = now;
      } else if (e.pointerType === "mouse") {
        cardSt.pointer.x = clamp((e.clientX / innerWidth - 0.5) * 2, -1, 1);
        cardSt.pointer.y = clamp((e.clientY / innerHeight - 0.5) * 2, -1, 1);
        cardSt.hover = true;
      }
    });

    function endCardDrag(e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (e.type === "pointerup" && !drag.moved) flipCard();
      cardSt.dragging = false;
      drag = null;
      card.classList.remove("is-dragging");
      try { card.releasePointerCapture(e.pointerId); } catch (_) {}
    }
    card.addEventListener("pointerup", endCardDrag);
    card.addEventListener("pointercancel", endCardDrag);
    btnFlip.addEventListener("click", flipCard);
    root.querySelector("#pz-done").addEventListener("click", () => {
      SFX.pageTurn();
      if (onDone) onDone();
    });

    /* ---------- Vòng lặp render 3D ghép tranh + Thẻ 3D ---------- */
    const FOCAL = 1040;
    let last = performance.now();

    function frame(now) {
      if (destroyed) return;
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;

      if (assembling && boardRect) {
        const elapsed = (now - startTime) / 1000;
        ctx.clearRect(0, 0, W, H);

        // Quỹ đạo máy quay 3D lượn nhẹ để lộ rõ chiều sâu các mảnh đang bay, rồi về thẳng mặt
        const camProgress = clamp(elapsed / 3.85, 0, 1);
        const camEase = easeInOutCubic(camProgress);
        const camPitch = (1 - camEase) * 0.34;    // ~20° nghiêng trên nhìn xuống
        const camYaw = (1 - camEase) * -0.36;     // ~-21° xoay góc điện ảnh
        const camMat = rotMatrix(camPitch, camYaw, 0);

        // Vẽ khung sàn ánh vàng nhạt gợi vị trí bức tranh trong không gian 3D
        const hw = boardRect.width / 2;
        const hh = boardRect.height / 2;
        const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => {
          const cx3 = camMat[0] * x + camMat[1] * y;
          const cy3 = camMat[3] * x + camMat[4] * y;
          const cz3 = camMat[6] * x + camMat[7] * y;
          const sc = FOCAL / (FOCAL + cz3);
          return [boardRect.cx + cx3 * sc, boardRect.cy + cy3 * sc];
        });
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(...corners[0]);
        for (let i = 1; i < 4; i++) ctx.lineTo(...corners[i]);
        ctx.closePath();
        ctx.strokeStyle = `rgba(230, 198, 138, ${(0.18 * (1 - camEase * 0.5)).toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = "rgba(18, 13, 28, 0.32)";
        ctx.fill();
        ctx.restore();

        let lockedCount = 0;
        const renderList = [];

        for (const p of pieces) {
          const t = clamp((elapsed - p.delay) / p.dur, 0, 1);
          if (t <= 0) continue;

          const e = easeOutQuart(t);
          const inv = 1 - e;

          // Đường bay xoáy ốc 3D hướng về đúng tọa độ đích (tx, ty, 0)
          const swirlAngle = p.swirl * inv * inv;
          const ox = p.sx * inv;
          const oy = p.sy * inv;
          const x = p.sp.tx + ox * Math.cos(swirlAngle) - oy * Math.sin(swirlAngle);
          const y = p.sp.ty + ox * Math.sin(swirlAngle) + oy * Math.cos(swirlAngle);
          const z = p.sz * inv * inv;

          const rx = p.srx * inv * inv;
          const ry = p.sry * inv * inv;
          const rz = p.srz * inv * inv;

          if (t >= 1) {
            lockedCount++;
            if (!p.locked) {
              p.locked = true;
              p.lockAt = elapsed;
              if (now - snapSoundCd > 52) {
                snapSoundCd = now;
                SFX.puzzleSnap(lockedCount / pieces.length);
              }
              // Hạt sáng vàng tại mối nối khi mảnh khóa vào vị trí
              const gx = boardRect.cx + p.sp.tx;
              const gy = boardRect.cy + p.sp.ty;
              for (let k = 0; k < 2; k++) {
                glints.push({
                  x: gx + rand(-12, 12),
                  y: gy + rand(-12, 12),
                  r: rand(4, 9),
                  age: 0,
                  life: rand(0.45, 0.8),
                });
              }
            }
          }

          // Biến đổi vị trí theo máy quay 3D
          const cx3 = camMat[0] * x + camMat[1] * y + camMat[2] * z;
          const cy3 = camMat[3] * x + camMat[4] * y + camMat[5] * z;
          const cz3 = camMat[6] * x + camMat[7] * y + camMat[8] * z;

          if (cz3 < -FOCAL + 120) continue;

          const M = mulMat(camMat, rotMatrix(rx, ry, rz));
          const sc = FOCAL / (FOCAL + cz3);

          renderList.push({
            p, t, inv, z,
            px: boardRect.cx + cx3 * sc,
            py: boardRect.cy + cy3 * sc,
            cz3, sc, M,
          });
        }

        // Sắp xếp chiều sâu từ xa tới gần (Painter's algorithm)
        renderList.sort((a, b) => b.cz3 - a.cz3);

        for (const item of renderList) {
          const { p, t, inv, z, px, py, sc, M } = item;
          const alpha = clamp(t * 2.4, 0, 1);

          // Bóng đổ mềm xuống mặt phẳng bức tranh khi mảnh còn lơ lửng
          if (inv > 0.02) {
            const shOff = clamp(Math.abs(z) * 0.09, 2, 34);
            ctx.save();
            ctx.globalAlpha = 0.28 * alpha * clamp(1 - Math.abs(z) / 700, 0.12, 0.9);
            ctx.translate(px + shOff * 0.55, py + shOff);
            ctx.transform(M[0] * sc, M[3] * sc, M[1] * sc, M[4] * sc, 0, 0);
            ctx.drawImage(p.sp.bevel, -p.sp.w / 2, -p.sp.h / 2, p.sp.w, p.sp.h);
            ctx.restore();
          }

          // Các lát cạnh dày 3D nổi khối đồng vàng dọc theo pháp tuyến 3D của mảnh
          const nx = M[2], ny = M[5], nz = M[8];
          const thickPx = 6.5 * sc * clamp(inv * 2.2 + 0.12, 0.12, 1);
          const slices = inv > 0.03 ? 4 : 0;
          for (let s = slices; s >= 1; s--) {
            const k = (s / slices) * thickPx;
            ctx.save();
            ctx.globalAlpha = alpha * 0.92;
            ctx.translate(px - nx * k, py - ny * k);
            ctx.transform(M[0] * sc, M[3] * sc, M[1] * sc, M[4] * sc, 0, 0);
            ctx.drawImage(p.sp.bevel, -p.sp.w / 2, -p.sp.h / 2, p.sp.w, p.sp.h);
            ctx.restore();
          }

          // Mặt chính mảnh ghép (nếu lật mặt sau tạm hiển thị lớp đồng vàng sang trọng)
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(px, py);
          ctx.transform(M[0] * sc, M[3] * sc, M[1] * sc, M[4] * sc, 0, 0);
          ctx.drawImage(nz >= 0 ? p.sp.face : p.sp.bevel, -p.sp.w / 2, -p.sp.h / 2, p.sp.w, p.sp.h);

          // Ánh sáng phản chiếu động khi mảnh xoay qua đèn chiếu
          const glint = Math.max(0, 1 - Math.abs(nz - 0.82) * 3.5) * inv;
          if (glint > 0.04) {
            ctx.globalCompositeOperation = "lighter";
            ctx.fillStyle = `rgba(255, 232, 180, ${(glint * 0.24).toFixed(3)})`;
            ctx.fillRect(-p.sp.cw / 2, -p.sp.ch / 2, p.sp.cw, p.sp.ch);
          }

          // Vệt lóe vàng nhẹ khoảnh khắc mảnh khóa khớp
          if (p.locked && elapsed - p.lockAt < 0.42) {
            const lp = 1 - (elapsed - p.lockAt) / 0.42;
            ctx.globalCompositeOperation = "lighter";
            ctx.fillStyle = `rgba(255, 234, 178, ${(lp * 0.34).toFixed(3)})`;
            ctx.fillRect(-p.sp.cw / 2, -p.sp.ch / 2, p.sp.cw, p.sp.ch);
          }
          ctx.restore();
        }

        // Hạt sao lóe sáng ở các mối ghép
        glints = glints.filter((g) => {
          g.age += dt;
          if (g.age >= g.life) return false;
          const a = Math.sin((g.age / g.life) * Math.PI);
          drawStar(g.x, g.y, g.r * (0.7 + 0.5 * a), a * 0.9);
          return true;
        });

        // Khi đủ 80 mảnh đã khóa -> vệt sáng vàng quét qua mặt tranh rồi chuyển mượt sang Thẻ 3D
        if (lockedCount === pieces.length && camProgress >= 1) {
          if (!sweeping) {
            sweeping = true;
            sweepStart = now;
            SFX.puzzleComplete();
            FX.sparkBurst(boardRect.cx, boardRect.cy, 36);
            stage.classList.add("is-ready");
          }
          const sp = (now - sweepStart) / 850;
          if (sp < 1 && fullBoard) {
            ctx.save();
            roundRect(ctx, boardRect.left, boardRect.top, boardRect.width, boardRect.height, 12);
            ctx.clip();
            const beamX = boardRect.left - boardRect.width * 0.35 + sp * boardRect.width * 1.7;
            const gr = ctx.createLinearGradient(beamX - 90, boardRect.top, beamX + 90, boardRect.top + boardRect.height * 0.4);
            gr.addColorStop(0, "rgba(255, 240, 200, 0)");
            gr.addColorStop(0.5, `rgba(255, 244, 214, ${(0.55 * (1 - sp)).toFixed(3)})`);
            gr.addColorStop(1, "rgba(255, 240, 200, 0)");
            ctx.fillStyle = gr;
            ctx.fillRect(boardRect.left, boardRect.top, boardRect.width, boardRect.height);
            ctx.restore();
          } else {
            finishAssembly();
          }
        }
      }

      // Cập nhật Thẻ 3D tương tác khi đã sẵn sàng
      if (stage.classList.contains("is-ready")) {
        if (cardSt.goal) {
          const k = 1 - Math.exp(-6.2 * dt);
          cardSt.yaw += (cardSt.goal.yaw - cardSt.yaw) * k;
          cardSt.pitch += (cardSt.goal.pitch - cardSt.pitch) * k;
          if (Math.abs(cardSt.goal.yaw - cardSt.yaw) < 0.08 && Math.abs(cardSt.goal.pitch - cardSt.pitch) < 0.08) {
            cardSt.yaw = ((cardSt.goal.yaw % 360) + 360) % 360;
            cardSt.pitch = 0;
            cardSt.goal = null;
          }
        } else if (!cardSt.dragging) {
          cardSt.yaw += cardSt.vYaw * dt;
          cardSt.pitch = clamp(cardSt.pitch + cardSt.vPitch * dt, -60, 60);
          const damp = Math.exp(-3 * dt);
          cardSt.vYaw *= damp;
          cardSt.vPitch *= damp;
          if (Math.abs(cardSt.vYaw) < 0.8) cardSt.vYaw = 0;
          if (Math.abs(cardSt.vPitch) < 0.8) cardSt.vPitch = 0;
        }

        const tx = !cardSt.dragging && cardSt.hover ? -cardSt.pointer.y * 10 : 0;
        const ty = !cardSt.dragging && cardSt.hover ? cardSt.pointer.x * 12 : 0;
        const k = 1 - Math.exp(-6 * dt);
        cardSt.tilt.x += (tx - cardSt.tilt.x) * k;
        cardSt.tilt.y += (ty - cardSt.tilt.y) * k;

        const t = now / 1000;
        const fy = reduceMotion ? 0 : Math.sin(t * 1.2) * 5;
        const rx = cardSt.pitch + cardSt.tilt.x + (reduceMotion ? 0 : Math.sin(t * 0.85) * 1.4);
        const ry = cardSt.yaw + cardSt.tilt.y + (reduceMotion ? 0 : Math.cos(t * 0.7) * 2.0);
        card.style.transform = `translate3d(0, ${fy.toFixed(2)}px, 0) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;

        const devX = wrapDev(rx), devY = wrapDev(ry);
        const nx = clamp(devY / 30, -1, 1);
        const ny = clamp(-devX / 30, -1, 1);
        card.style.setProperty("--mx", `${(50 + nx * 45).toFixed(1)}%`);
        card.style.setProperty("--my", `${(50 + ny * 45).toFixed(1)}%`);
        card.style.setProperty("--sx", `${(50 - nx * 28).toFixed(1)}%`);
        card.style.setProperty("--glare", (0.25 + 0.5 * Math.min(1, Math.hypot(devX, devY) / 34)).toFixed(3));
      }

      rafId = requestAnimationFrame(frame);
    }

    function bootPuzzle() {
      if (destroyed) return;
      if (imgEl.naturalWidth && imgEl.naturalHeight) {
        scene.style.setProperty("--pz-ratio", (imgEl.naturalWidth / imgEl.naturalHeight).toFixed(4));
      }
      requestAnimationFrame(() => {
        if (destroyed) return;
        resizeCanvas();
        if (imgEl.naturalWidth > 0 && boardRect.width > 0) {
          buildPieceSprites(imgEl, boardRect.width, boardRect.height);
          startAssembly();
        } else {
          finishAssembly();
        }
      });
    }

    if (imgEl.complete && imgEl.naturalWidth > 0) bootPuzzle();
    else {
      imgEl.addEventListener("load", bootPuzzle, { once: true });
      imgEl.addEventListener("error", finishAssembly, { once: true });
    }

    const onResize = () => {
      resizeCanvas();
      if (!assembling && imgEl.naturalWidth > 0 && boardRect.width > 0) {
        buildPieceSprites(imgEl, boardRect.width, boardRect.height);
      }
    };
    window.addEventListener("resize", onResize);
    rafId = requestAnimationFrame(frame);

    return () => {
      destroyed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      if (setReplay) setReplay(null);
      root.innerHTML = "";
    };
  }

  /* ========================================================================
     CHƯƠNG 5: CAO TRÀO SÁCH HÓA DẢI LỤA BÌA SÁCH, QUẤN RƯƠNG & MỞ KHÓA 3·3·3
     ======================================================================== */
  function buildDialStripMarkup(stepY = 14) {
    let out = "";
    for (let k = 0; k < 40; k++) {
      const d = k % 10;
      const y = k * stepY;
      const yStr = y.toFixed(1);
      out += `
        <rect x="0.9" y="${(y - 5.4).toFixed(1)}" width="11.2" height="10.8" rx="1.2" fill="#231f26" stroke="rgba(232,226,236,0.22)" stroke-width="0.45"/>
        <line x1="0" y1="${(y + 6.9).toFixed(1)}" x2="13" y2="${(y + 6.9).toFixed(1)}" stroke="#050407" stroke-width="1.2"/>
        <line x1="0.8" y1="${(y + 6.1).toFixed(1)}" x2="12.2" y2="${(y + 6.1).toFixed(1)}" stroke="rgba(255,255,255,0.16)" stroke-width="0.45"/>
        <text x="6.5" y="${yStr}" text-anchor="middle" dominant-baseline="central" class="fin-dial-num">${d}</text>`;
    }
    return out;
  }

  function renderFullBlossom(cx, cy, s, rot, tint = 0) {
    const pA = tint === 0 ? "#fbf5e8" : tint === 1 ? "#e6efe7" : "#f7ede2";
    const pB = tint === 0 ? "#eee4cf" : tint === 1 ? "#d0e2d6" : "#eadcd6";
    const edge = tint === 2 ? "#e2b2b6" : "#d5cbba";
    let petals = "";
    for (let i = 0; i < 5; i++) {
      const fill = i % 2 === 0 ? pA : pB;
      petals += `<path d="M0,-1.8 C2.6,-3.2 4.3,-7.6 1.6,-10.2 C0.7,-9.2 0,-9.0 -0.8,-10.0 C-4.1,-7.8 -2.8,-3.1 0,-1.8 Z" fill="${fill}" stroke="${edge}" stroke-width="0.35" transform="rotate(${i * 72})" opacity="0.95"/>`;
    }
    // Nhụy hoa mảnh tỏa ra và đốm phấn hồng nâu kiểu tranh sơn dầu
    let stamens = "";
    for (let i = 0; i < 6; i++) {
      stamens += `<line x1="0" y1="0" x2="0" y2="-4.3" stroke="#f7f1df" stroke-width="0.42" transform="rotate(${i * 60 + 18})"/>`;
      stamens += `<circle cx="0" cy="-4.5" r="0.62" fill="#e6b05c" transform="rotate(${i * 60 + 18})"/>`;
    }
    return `
      <g transform="translate(${cx},${cy}) scale(${s}) rotate(${rot})">
        ${petals}
        <circle cx="0" cy="0" r="2.75" fill="#d98587"/>
        ${stamens}
        <circle cx="0" cy="0" r="1.25" fill="#7c3335"/>
      </g>`;
  }

  function renderSideBlossom(cx, cy, s, rot) {
    return `
      <g transform="translate(${cx},${cy}) scale(${s}) rotate(${rot})">
        <path d="M-4.6,0 C-5.8,-4.8 -2.8,-8.8 0,-9.2 C2.8,-8.8 5.8,-4.8 4.6,0 Z" fill="#f7f1e3" stroke="#d5c6bd" stroke-width="0.4"/>
        <path d="M-3.1,0.5 C-3.6,-3.6 -1.5,-7.2 0.2,-7.6 C2.2,-7.1 3.6,-3.5 2.9,0.5 Z" fill="#eedad7" opacity="0.88"/>
        <path d="M-2.8,0.2 Q0,2.8 2.8,0.2 Q1.1,4.1 -1.1,4.1 Z" fill="#4f7868"/>
      </g>`;
  }

  function renderBudPair(cx, cy, s, rot) {
    return `
      <g transform="translate(${cx},${cy}) scale(${s}) rotate(${rot})">
        <ellipse cx="-2.4" cy="-2.6" rx="2.1" ry="3.2" fill="#f2ddd9" stroke="#caa7a8" stroke-width="0.35"/>
        <ellipse cx="2.2" cy="-1.2" rx="1.8" ry="2.8" fill="#dce7de" stroke="#9db8aa" stroke-width="0.35"/>
        <path d="M-3.5,0.2 Q0,2.4 3.4,0.4" fill="none" stroke="#476c5b" stroke-width="1.3" stroke-linecap="round"/>
      </g>`;
  }

  function buildAlmondBlossomsMarkup() {
    // Tổng hợp 24 bông hoa hạnh nhân nở rộ, hoa khum nghiêng và chồi nụ trên nắp thiếc Van Gogh
    const full = [
      { cx: 286, cy: 173, s: 0.92, r: 12, t: 0 },
      { cx: 332, cy: 158, s: 1.04, r: -18, t: 1 },
      { cx: 365, cy: 194, s: 0.84, r: 24, t: 2 },
      { cx: 222, cy: 204, s: 0.88, r: 30, t: 0 },
      { cx: 256, cy: 225, s: 0.78, r: -14, t: 1 },
      { cx: 308, cy: 215, s: 0.96, r: 44, t: 0 },
      { cx: 404, cy: 169, s: 0.98, r: -8, t: 0 },
      { cx: 452, cy: 178, s: 0.86, r: 16, t: 2 },
      { cx: 484, cy: 200, s: 1.05, r: 22, t: 0 },
      { cx: 544, cy: 212, s: 0.88, r: -25, t: 1 },
      { cx: 432, cy: 235, s: 1.08, r: 8, t: 0 },
      { cx: 336, cy: 243, s: 0.88, r: 36, t: 2 },
      { cx: 382, cy: 266, s: 0.92, r: 19, t: 0 },
      { cx: 512, cy: 246, s: 0.86, r: -32, t: 0 },
      { cx: 584, cy: 198, s: 0.78, r: 15, t: 1 },
      { cx: 556, cy: 174, s: 0.72, r: -40, t: 2 },
    ];
    const side = [
      { cx: 196, cy: 218, s: 0.86, r: -28 },
      { cx: 274, cy: 152, s: 0.76, r: 18 },
      { cx: 422, cy: 202, s: 0.82, r: -14 },
      { cx: 468, cy: 258, s: 0.84, r: 26 },
      { cx: 616, cy: 210, s: 0.74, r: 34 },
    ];
    const buds = [
      { cx: 312, cy: 141, s: 0.88, r: -12 },
      { cx: 492, cy: 162, s: 0.82, r: 22 },
      { cx: 356, cy: 224, s: 0.8, r: 45 },
      { cx: 530, cy: 232, s: 0.84, r: -18 },
      { cx: 446, cy: 278, s: 0.86, r: 10 },
    ];
    return [
      ...buds.map((b) => renderBudPair(b.cx, b.cy, b.s, b.r)),
      ...side.map((b) => renderSideBlossom(b.cx, b.cy, b.s, b.r)),
      ...full.map((b) => renderFullBlossom(b.cx, b.cy, b.s, b.r, b.t)),
    ].join("");
  }

  function buildSkirtBlossomsMarkup() {
    // Khóm hoa hạnh nhân dày dặn viền mép trước nắp thiếc màu ngọc bích/kem đúng theo ảnh mẫu
    const cluster = [
      { cx: 176, cy: 228, s: 0.74, r: -18, t: 1 },
      { cx: 196, cy: 235, s: 0.94, r: 12, t: 1 },
      { cx: 218, cy: 241, s: 1.06, r: -24, t: 0 },
      { cx: 240, cy: 247, s: 0.86, r: 28, t: 1 },
      { cx: 262, cy: 254, s: 0.72, r: 8, t: 2 },
      { cx: 382, cy: 281, s: 0.78, r: -14, t: 0 },
      { cx: 414, cy: 290, s: 0.94, r: 16, t: 1 },
      { cx: 452, cy: 299, s: 0.8, r: -22, t: 0 },
    ];
    return cluster.map((b) => renderFullBlossom(b.cx, b.cy, b.s, b.r, b.t)).join("");
  }

  function mountFinale(root, {
    code,
    getBookRect,
    onDissolveUpdate,
    onBookDissolve,
    onPrepareReplay,
    onReplay,
    onAdmire,
    setSkip,
  }) {
    const f = CFG.finale;
    const targetDigits = String(code || "333").replace(/\D/g, "").padEnd(3, "3").slice(0, 3).split("").map(Number);

    const STEP_Y = 14;
    const WIN_CY = 88.5;
    const BASE_VIEW = [0, 0, 800, 620];
    const INTRO_VIEW = [132, 66, 560, 434];
    const LOCK_VIEW = [204, 286, 212, 165];
    const EPILOGUE_VIEW = [0, -10, 800, 620];

    root.innerHTML = `
      <div class="scene-view finale-scene" id="finale-scene">
        <svg width="0" height="0" style="position:absolute;pointer-events:none" aria-hidden="true">
          <defs>
            <filter id="book-organic-dissolve" x="-15%" y="-15%" width="130%" height="130%">
              <feTurbulence type="fractalNoise" baseFrequency="0.015 0.02" numOctaves="2" seed="11" result="noise"/>
              <feDisplacementMap id="book-disp-map" in="SourceGraphic" in2="noise" scale="0" xChannelSelector="R" yChannelSelector="G"/>
            </filter>
          </defs>
        </svg>
        <div class="finale-backdrop" id="finale-backdrop" aria-hidden="true"></div>
        <div class="finale-letterbox finale-letterbox--top" aria-hidden="true"></div>
        <div class="finale-letterbox finale-letterbox--bottom" aria-hidden="true"></div>

        <canvas class="finale-cv finale-cv--back" id="finale-cv-back" aria-hidden="true"></canvas>

        <div class="finale-stage-wrap" id="finale-stage-wrap">
          <svg
            id="finale-chest-svg"
            class="finale-chest-svg"
            viewBox="0 0 800 620"
            preserveAspectRatio="xMidYMid meet"
            role="img"
            aria-label="Chiếc rương hoa hạnh nhân được khóa bằng ổ khóa hồng mã số ${esc(targetDigits.join(""))}"
          >
            <defs>
              <radialGradient id="fin-floor-shadow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="#020101" stop-opacity="0.92"/>
                <stop offset="52%" stop-color="#070504" stop-opacity="0.52"/>
                <stop offset="100%" stop-color="#070504" stop-opacity="0"/>
              </radialGradient>

              <radialGradient id="fin-table-pool" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="#d8b581" stop-opacity="0.16"/>
                <stop offset="48%" stop-color="#8c673c" stop-opacity="0.06"/>
                <stop offset="100%" stop-color="#090807" stop-opacity="0"/>
              </radialGradient>

              <linearGradient id="fin-lid-sheen" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="#fff8e8" stop-opacity="0"/>
                <stop offset="48%" stop-color="#fff8e8" stop-opacity="0.34"/>
                <stop offset="100%" stop-color="#fff8e8" stop-opacity="0"/>
              </linearGradient>

              <linearGradient id="fin-under-bounce" x1="0%" y1="100%" x2="0%" y2="0%">
                <stop offset="0%" stop-color="#ffd585" stop-opacity="0.65"/>
                <stop offset="100%" stop-color="#ffd585" stop-opacity="0"/>
              </linearGradient>

              <linearGradient id="fin-tin-front" x1="0%" y1="0%" x2="96%" y2="100%">
                <stop offset="0%" stop-color="#271d17"/>
                <stop offset="44%" stop-color="#150f0c"/>
                <stop offset="86%" stop-color="#0e0a08"/>
                <stop offset="100%" stop-color="#2c1f16"/>
              </linearGradient>

              <linearGradient id="fin-corner-gleam" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="#4e3726" stop-opacity="0"/>
                <stop offset="42%" stop-color="#8b6647" stop-opacity="0.34"/>
                <stop offset="68%" stop-color="#d4a77a" stop-opacity="0.22"/>
                <stop offset="100%" stop-color="#4e3726" stop-opacity="0"/>
              </linearGradient>

              <linearGradient id="fin-tin-side" x1="0%" y1="10%" x2="100%" y2="90%">
                <stop offset="0%" stop-color="#160f0b"/>
                <stop offset="38%" stop-color="#5d422d"/>
                <stop offset="72%" stop-color="#2e2016"/>
                <stop offset="100%" stop-color="#120c08"/>
              </linearGradient>

              <linearGradient id="fin-lip-shadow" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#050302" stop-opacity="0.72"/>
                <stop offset="100%" stop-color="#050302" stop-opacity="0"/>
              </linearGradient>

              <linearGradient id="fin-inner-cavity" x1="16%" y1="0%" x2="84%" y2="100%">
                <stop offset="0%" stop-color="#25160b"/>
                <stop offset="50%" stop-color="#764b25"/>
                <stop offset="100%" stop-color="#1c1008"/>
              </linearGradient>

              <radialGradient id="fin-chest-glow" cx="50%" cy="76%" r="58%">
                <stop offset="0%" stop-color="#fff8e0" stop-opacity="1"/>
                <stop offset="28%" stop-color="#ffd079" stop-opacity="0.86"/>
                <stop offset="58%" stop-color="#e3827f" stop-opacity="0.36"/>
                <stop offset="100%" stop-color="#f4b678" stop-opacity="0"/>
              </radialGradient>

              <linearGradient id="fin-lid-teal" x1="8%" y1="0%" x2="92%" y2="100%">
                <stop offset="0%" stop-color="#5fa1b3"/>
                <stop offset="32%" stop-color="#408498"/>
                <stop offset="68%" stop-color="#2a6276"/>
                <stop offset="100%" stop-color="#1b4657"/>
              </linearGradient>

              <linearGradient id="fin-lid-skirt" x1="0%" y1="0%" x2="100%" y2="20%">
                <stop offset="0%" stop-color="#1c4a5c"/>
                <stop offset="44%" stop-color="#31758b"/>
                <stop offset="74%" stop-color="#4b97ae"/>
                <stop offset="100%" stop-color="#173e4d"/>
              </linearGradient>

              <linearGradient id="fin-chrome" x1="12%" y1="0%" x2="88%" y2="100%">
                <stop offset="0%" stop-color="#ffffff"/>
                <stop offset="28%" stop-color="#dde2e9"/>
                <stop offset="62%" stop-color="#96a0ab"/>
                <stop offset="86%" stop-color="#dfe4eb"/>
                <stop offset="100%" stop-color="#69717a"/>
              </linearGradient>

              <linearGradient id="fin-chrome-dark" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#7c848e"/>
                <stop offset="100%" stop-color="#383d44"/>
              </linearGradient>

              <linearGradient id="fin-pink-body" x1="16%" y1="4%" x2="86%" y2="96%">
                <stop offset="0%" stop-color="#ffe7f2"/>
                <stop offset="28%" stop-color="#fbc4dd"/>
                <stop offset="70%" stop-color="#ef9ec3"/>
                <stop offset="100%" stop-color="#cc6f9b"/>
              </linearGradient>

              <radialGradient id="fin-pink-sheen" cx="40%" cy="32%" r="60%">
                <stop offset="0%" stop-color="#ffffff" stop-opacity="0.45"/>
                <stop offset="60%" stop-color="#ffd9ea" stop-opacity="0.1"/>
                <stop offset="100%" stop-color="#b85b86" stop-opacity="0.22"/>
              </radialGradient>

              <linearGradient id="fin-pink-shackle" x1="0%" y1="0%" x2="100%" y2="85%">
                <stop offset="0%" stop-color="#ffe4ef"/>
                <stop offset="40%" stop-color="#f7afd0"/>
                <stop offset="100%" stop-color="#c66994"/>
              </linearGradient>

              <linearGradient id="fin-sky-blue" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#a2e8ff"/>
                <stop offset="46%" stop-color="#53c4f2"/>
                <stop offset="100%" stop-color="#248fc3"/>
              </linearGradient>

              <linearGradient id="fin-wheel-cylinder" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#030204" stop-opacity="0.94"/>
                <stop offset="16%" stop-color="#121015" stop-opacity="0.64"/>
                <stop offset="36%" stop-color="#ffffff" stop-opacity="0.18"/>
                <stop offset="50%" stop-color="#000000" stop-opacity="0"/>
                <stop offset="66%" stop-color="#ffffff" stop-opacity="0.14"/>
                <stop offset="84%" stop-color="#100e13" stop-opacity="0.68"/>
                <stop offset="100%" stop-color="#030204" stop-opacity="0.96"/>
              </linearGradient>

              <linearGradient id="fin-wheel-glint" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#ffe2a8" stop-opacity="0"/>
                <stop offset="50%" stop-color="#ffe7bc" stop-opacity="0.88"/>
                <stop offset="100%" stop-color="#ffd5ec" stop-opacity="0"/>
              </linearGradient>

              <linearGradient id="fin-gold-trace" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#fff9e6" stop-opacity="0.96"/>
                <stop offset="42%" stop-color="#e8c383" stop-opacity="0.92"/>
                <stop offset="76%" stop-color="#a8dce6" stop-opacity="0.72"/>
                <stop offset="100%" stop-color="#f7dca4" stop-opacity="0.92"/>
              </linearGradient>

              <filter id="fin-soft-glow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="8" result="blur"/>
                <feMerge>
                  <feMergeNode in="blur"/>
                  <feMergeNode in="SourceGraphic"/>
                </feMerge>
              </filter>

              <filter id="fin-trace-glow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="2.6" result="blur"/>
                <feMerge>
                  <feMergeNode in="blur"/>
                  <feMergeNode in="SourceGraphic"/>
                </feMerge>
              </filter>

              <clipPath id="fin-lid-top-clip">
                <path d="M138,205 Q134,199 144,194 L309,129 Q320,125 334,128 L657,201 Q669,204 662,211 L497,294 Q487,299 472,295 L145,212 Q139,209 138,205 Z"/>
              </clipPath>

              <clipPath id="fin-lid-skirt-clip">
                <path d="M133,204 Q131,210 144,213 L472,296 Q487,300 499,294 L665,210 L666,232 Q666,237 659,241 L498,324 Q486,330 471,326 L142,240 Q132,237 132,230 Z"/>
              </clipPath>

              <clipPath id="fin-dial-clip-0"><rect x="48.5" y="70" width="13" height="37" rx="1.6"/></clipPath>
              <clipPath id="fin-dial-clip-1"><rect x="65.5" y="70" width="13" height="37" rx="1.6"/></clipPath>
              <clipPath id="fin-dial-clip-2"><rect x="82.5" y="70" width="13" height="37" rx="1.6"/></clipPath>
            </defs>

            <!-- Quầng sáng phản chiếu nhẹ trên mặt bàn tối & bóng tiếp xúc dưới chiếc rương -->
            <g id="chest-shadow-group">
              <ellipse cx="404" cy="410" rx="345" ry="118" transform="rotate(6 404 410)" fill="url(#fin-table-pool)"/>
              <ellipse cx="406" cy="404" rx="292" ry="98" transform="rotate(6 406 404)" fill="url(#fin-floor-shadow)"/>
              <ellipse cx="404" cy="398" rx="236" ry="62" transform="rotate(7 404 398)" fill="rgba(0,0,0,0.62)"/>
            </g>

            <!-- Nhóm ánh sáng tỏa ra khi nắp rương mở -->
            <g class="chest-open-aura" id="chest-open-aura">
              <ellipse cx="402" cy="242" rx="235" ry="132" fill="url(#fin-chest-glow)" filter="url(#fin-soft-glow)"/>
              <polygon points="210,235 142,46 654,54 584,235" fill="url(#fin-chest-glow)" opacity="0.58"/>
            </g>

            <!-- Thân rương thiếc đen nâu nhám & cạnh phải ánh đồng -->
            <g id="chest-base">
              <!-- Viền thành kép & lòng rương phía trong -->
              <path d="M140,226 L321,136 L658,214 L486,310 Z" fill="#18100a" stroke="#5c3f24" stroke-width="2"/>
              <path d="M149,227 L322,141 L648,216 L485,305 Z" fill="url(#fin-inner-cavity)" stroke="#9a6b3d" stroke-width="1"/>
              <path d="M149,227 L322,141 L648,216 L485,305 Z" fill="url(#fin-chest-glow)" class="chest-inner-glow"/>

              <!-- Mặt thân rương phía trước -->
              <path d="M138,225 L485,314 L485,436 Q485,451 468,447 L153,360 Q140,356 140,340 Z" fill="url(#fin-tin-front)"/>
              <!-- Bóng đổ dưới gờ nắp đè lên thân rương -->
              <path d="M138,225 L485,314 L485,333 L139,243 Z" fill="url(#fin-lip-shadow)"/>

              <!-- Mặt thân bên phải (ánh đồng phản chiếu mềm mại) -->
              <path d="M485,314 L660,224 L656,336 Q655,350 644,356 L485,445 Q478,448 485,436 Z" fill="url(#fin-tin-side)"/>
              <path d="M485,314 L660,224 L660,242 L485,332 Z" fill="url(#fin-lip-shadow)"/>

              <!-- Dải sáng hình trụ ở góc bo đứng phía trước-phải & gờ cuộn đáy hộp thiếc -->
              <path d="M468,310 L492,312 L492,443 L468,446 Z" fill="url(#fin-corner-gleam)"/>
              <path d="M142,349 L474,442 Q486,445 496,439 L652,350" stroke="rgba(246,214,174,0.16)" stroke-width="1.6" fill="none"/>

              <!-- Bóng đổ mềm của ổ khóa hồng hắt lên mặt trước rương -->
              <ellipse cx="309" cy="368" rx="46" ry="56" fill="rgba(0,0,0,0.48)" filter="url(#fin-soft-glow)" class="chest-lock-shadow"/>

              <!-- Khuyên khoen thép 3D gắn dưới thân rương -->
              <g id="chest-staple" transform="translate(309, 294)">
                <rect x="-13" y="-3" width="26" height="14" rx="4.5" fill="url(#fin-chrome-dark)" stroke="#3e444b" stroke-width="0.9"/>
                <rect x="-12" y="-3" width="24" height="11" rx="4" fill="url(#fin-chrome)" stroke="#626972" stroke-width="0.7"/>
                <path d="M-7,3 C-7,23 7,23 7,3" fill="none" stroke="rgba(0,0,0,0.45)" stroke-width="5.2" stroke-linecap="round"/>
                <path d="M-7,3 C-7,22 7,22 7,3" fill="none" stroke="url(#fin-chrome)" stroke-width="4" stroke-linecap="round"/>
              </g>
            </g>

            <!-- Nắp rương tranh Hoa Hạnh Nhân Van Gogh -->
            <g id="chest-lid" class="chest-lid">
              <!-- Phần nền nắp trên -->
              <path d="M138,205 Q134,199 144,194 L309,129 Q320,125 334,128 L657,201 Q669,204 662,211 L497,294 Q487,299 472,295 L145,212 Q139,209 138,205 Z" fill="url(#fin-lid-teal)"/>

              <!-- Tranh sơn dầu impasto cành cây & hoa hạnh nhân trên nắp -->
              <g clip-path="url(#fin-lid-top-clip)">
                <!-- Nét cọ nền trời ngọc lam đậm nhạt có chiều sâu -->
                <path d="M130,188 L355,116 M185,222 L495,134 M275,256 L595,168 M380,290 L672,204" stroke="rgba(162,222,234,0.22)" stroke-width="20" fill="none"/>
                <path d="M150,204 L430,126 M250,238 L545,152 M340,274 L640,184" stroke="rgba(18,52,68,0.34)" stroke-width="12" fill="none"/>
                <path d="M210,168 L280,148 M330,185 L410,164 M475,222 L565,196 M275,232 L355,212" stroke="rgba(196,236,240,0.16)" stroke-width="5" stroke-linecap="round" fill="none"/>

                <!-- Cành cây hạnh nhân sơn dầu 3 lớp vỏ (nâu đậm / nâu vừa / ánh sáng vàng nâu) -->
                <g fill="none" stroke-linecap="round">
                  <!-- Lớp bóng sẫm -->
                  <path d="M178,229 C238,203 274,183 332,163 C376,148 412,159 466,177 C516,193 558,196 614,188" stroke="#36200f" stroke-width="8.2"/>
                  <path d="M274,191 C304,206 335,229 378,257 C408,276 436,283 480,286" stroke="#3b2312" stroke-width="6.4"/>
                  <path d="M352,159 C382,186 415,216 470,226 C508,233 546,239 586,220" stroke="#3d2413" stroke-width="5.4"/>
                  <path d="M236,199 C258,177 286,163 318,144" stroke="#452a16" stroke-width="4.0"/>
                  <path d="M412,165 C446,155 484,159 518,173" stroke="#452a16" stroke-width="3.6"/>
                  <!-- Lớp vỏ giữa ấm -->
                  <path d="M178,228 C238,202 274,182 332,162 C376,147 412,158 466,176 C516,192 558,195 614,187" stroke="#5e3e20" stroke-width="5.2"/>
                  <path d="M274,190 C304,205 335,228 378,256 C408,275 436,282 480,285" stroke="#664424" stroke-width="4.0"/>
                  <path d="M352,158 C382,185 415,215 470,225 C508,232 546,238 586,219" stroke="#6c4927" stroke-width="3.4"/>
                  <!-- Vệt sáng trên thân cành -->
                  <path d="M180,225 C240,199 276,179 332,159 M388,156 C418,162 452,172 485,184" stroke="#a07749" stroke-width="1.6"/>
                  <path d="M294,200 C328,222 362,248 408,269" stroke="#997044" stroke-width="1.3"/>
                </g>

                ${buildAlmondBlossomsMarkup()}
                <!-- Dải ánh sáng phản chiếu lướt qua lớp sơn dầu nắp thiếc khi rương xuất hiện -->
                <rect id="chest-lid-sheen" class="chest-lid-sheen" x="-160" y="95" width="180" height="260" transform="skewX(-28)" fill="url(#fin-lid-sheen)"/>
              </g>

              <!-- Viền vát phản quang giữa mặt nắp & gờ nắp -->
              <path d="M140,206 L474,292 Q487,296 498,290 L661,207" stroke="rgba(182,234,244,0.52)" stroke-width="2.2" fill="none"/>

              <!-- Gờ cạnh nắp màu xanh lam ngọc -->
              <path d="M133,204 Q131,210 144,213 L472,296 Q487,300 499,294 L665,210 L666,232 Q666,237 659,241 L498,324 Q486,330 471,326 L142,240 Q132,237 132,230 Z" fill="url(#fin-lid-skirt)"/>

              <!-- Khóm hoa ở mép gờ nắp -->
              <g clip-path="url(#fin-lid-skirt-clip)">
                <path d="M148,225 C190,238 228,242 268,255" stroke="#366664" stroke-width="4.5" fill="none" opacity="0.65"/>
                <path d="M366,277 C408,288 442,296 476,304" stroke="#2d5758" stroke-width="3.2" fill="none" opacity="0.55"/>
                ${buildSkirtBlossomsMarkup()}
                <!-- Ánh vàng từ lòng rương hắt ngược lên mép dưới nắp khi rương mở -->
                <rect x="125" y="218" width="545" height="114" fill="url(#fin-under-bounce)" class="lid-under-glow"/>
              </g>

              <!-- Đường viền chỉ sáng đáy mép nắp -->
              <path d="M136,235 L472,324 Q486,328 499,321 L661,237" stroke="rgba(155,222,234,0.34)" stroke-width="1" fill="none"/>

              <!-- Mặt trên chốt khóa bạc đính đinh tán + tay cài 3 thùy hình đám mây nổi 3D -->
              <g transform="translate(309, 254) rotate(14)">
                <!-- Bóng gờ nổi dưới tấm chốt -->
                <rect x="-15" y="-2" width="30" height="17" rx="8" fill="url(#fin-chrome-dark)"/>
                <rect x="-15" y="-4" width="30" height="17" rx="8" fill="url(#fin-chrome)" stroke="#5b626b" stroke-width="0.9"/>
                <circle cx="-8.5" cy="4.5" r="2.2" fill="#848d96" stroke="#ffffff" stroke-width="0.65"/>
                <circle cx="8.5" cy="4.5" r="2.2" fill="#848d96" stroke="#ffffff" stroke-width="0.65"/>
                <!-- Trục khớp bản lề -->
                <rect x="-8.5" y="10" width="17" height="6" rx="2.2" fill="url(#fin-chrome)" stroke="#4c525b" stroke-width="0.9"/>
                <line x1="-6" y1="12.2" x2="6" y2="12.2" stroke="rgba(255,255,255,0.75)" stroke-width="0.9"/>
                <!-- Gờ dày nổi bên dưới tay cài đám mây -->
                <path d="M-9,17 C-19,19 -19,33 -9,36 C-6,43 6,43 9,36 C19,33 19,19 9,17 Z" fill="url(#fin-chrome-dark)"/>
                <!-- Tay cài hình đám mây 3 thùy chính diện -->
                <path d="M-9,15 C-19,17 -19,31 -9,34 C-6,41 6,41 9,34 C19,31 19,17 9,15 Z" fill="url(#fin-chrome)" stroke="#525861" stroke-width="1"/>
                <!-- Lỗ khuyết vát cạnh qua khoen -->
                <ellipse cx="0" cy="27" rx="4.5" ry="7.4" fill="#140f0c" stroke="#89929c" stroke-width="1.1"/>
              </g>
            </g>

            <!-- Ổ KHÓA HỒNG 3 MÃ SỐ "tree" (Dựng khối 3D chi tiết sát chuẩn ảnh mẫu) -->
            <g id="pink-padlock" class="pink-padlock">
              <g id="padlock-pendulum">
                <!-- Gọng khóa cong (bật trượt lên khi mở) -->
                <g id="padlock-shackle" class="padlock-shackle">
                  <!-- Hõm lỗ bên vai phải nơi chân gọng cắm vào -->
                  <ellipse cx="83" cy="54" rx="7.2" ry="2.6" fill="#9c4870"/>
                  <!-- Bóng sẫm mép dưới gọng hồng -->
                  <path d="M23,55 L23,37 C23,12 83,12 83,37 L83,56" fill="none" stroke="#9e4871" stroke-width="13.2" stroke-linecap="round"/>
                  <!-- Thân gọng hồng bóng -->
                  <path d="M23,55 L23,37 C23,12 83,12 83,37 L83,56" fill="none" stroke="url(#fin-pink-shackle)" stroke-width="12" stroke-linecap="round"/>
                  <!-- Viền ánh sáng bóng dọc đỉnh gọng -->
                  <path d="M24.5,35 C25.5,14.5 79,14.5 81.5,35" fill="none" stroke="rgba(255,248,252,0.72)" stroke-width="2.8" stroke-linecap="round"/>
                  <!-- Cổ ống khóa màu xanh trời bên trái gọng -->
                  <path d="M20.8,39 C19.8,46 19.3,51 19.8,56 L30.7,56 C31,51 31.6,44 33.2,38.5 C29.6,35.6 23.4,36 20.8,39 Z" fill="url(#fin-sky-blue)" stroke="#2178a4" stroke-width="0.8"/>
                  <path d="M23.5,41 C23,46 22.8,50 23,53" stroke="rgba(240,252,255,0.75)" stroke-width="1.8" stroke-linecap="round" fill="none"/>
                </g>

                <!-- Khoen thép móc phía trước gọng (lồng chặt ổ khóa vào rương) -->
                <path d="M48,14 C48,26 57,26 57,10" fill="none" stroke="url(#fin-chrome)" stroke-width="4.2" stroke-linecap="round"/>

                <!-- Thân ổ khóa màu hồng pastel với khối 3D & hai vai bo tròn -->
                <g id="padlock-body">
                  <!-- Nút gạt mở khóa màu xanh trời bên hông trái (thụt vào nhẹ khi mở) -->
                  <g class="padlock-side-bar" id="padlock-side-bar">
                    <rect x="6.2" y="69" width="8.2" height="39" rx="4.1" fill="url(#fin-sky-blue)" stroke="#20749f" stroke-width="0.75"/>
                    <line x1="8.8" y1="73" x2="8.8" y2="104" stroke="rgba(240,252,255,0.72)" stroke-width="1.4" stroke-linecap="round"/>
                  </g>

                  <!-- Lớp vát dày mặt đáy & hông thân khóa (tạo chiều sâu khối nhựa dẻo) -->
                  <path d="M12,69
                           Q12,51 27,51
                           Q36,51 40,57
                           Q54,61 68,57
                           Q72,51 81,51
                           Q96,51 96,69
                           L96,113.5
                           Q96,133 76,133
                           L32,133
                           Q12,133 12,113.5 Z"
                        fill="#b85b86"/>

                  <!-- Khung mặt chính bo vai tròn -->
                  <path d="M12,67
                           Q12,50 27,50
                           Q36,50 40,56
                           Q54,60 68,56
                           Q72,50 81,50
                           Q96,50 96,67
                           L96,112
                           Q96,131 76,131
                           L32,131
                           Q12,131 12,112 Z"
                        fill="url(#fin-pink-body)" stroke="#c76e98" stroke-width="1"/>

                  <!-- Phủ bóng mềm bề mặt mặt trước -->
                  <path d="M13,67 Q13,51 27,51 Q36,51 40,57 Q54,61 68,57 Q72,51 81,51 Q95,51 95,67 L95,112 Q95,130 76,130 L32,130 Q13,130 13,112 Z" fill="url(#fin-pink-sheen)" pointer-events="none"/>

                  <!-- Vệt sáng bóng cạnh trên hai vai -->
                  <path d="M16.5,64 Q18,53 28,53 Q35,53 39,58 Q54,62 69,58 Q73,53 81,53 Q91,53 92,64" fill="none" stroke="rgba(255,250,253,0.75)" stroke-width="2" stroke-linecap="round"/>

                  <!-- Rãnh ngang nối giữa các bánh răng số -->
                  <rect x="44" y="86.6" width="52" height="3.8" fill="rgba(154, 72, 112, 0.38)"/>
                  <rect x="44" y="87.8" width="52" height="1.2" fill="rgba(255, 238, 246, 0.62)"/>

                  <!-- Biểu tượng CÂY 3 TẦNG XANH COBALT bên trái thân khóa -->
                  <g transform="translate(32.5, 62)">
                    <path d="M0,0.8 C4.6,0.8 7.4,5 6.8,10.6 C10.5,12.6 11.4,19 7.5,24 C12.2,27 12.6,37.6 6.4,43.3 C3.4,45.8 -3.4,45.8 -6.4,43.3 C-12.6,37.6 -12.2,27 -7.5,24 C-11.4,19 -10.5,12.6 -6.8,10.6 C-7.4,5 -4.6,0.8 0,0.8 Z" fill="#0d3cb5" opacity="0.35"/>
                    <path d="M0,0
                             C4.6,0 7.4,4.2 6.8,9.8
                             C10.5,11.8 11.4,18.2 7.5,23.2
                             C12.2,26.2 12.6,36.8 6.4,42.5
                             C3.4,45 -3.4,45 -6.4,42.5
                             C-12.6,36.8 -12.2,26.2 -7.5,23.2
                             C-11.4,18.2 -10.5,11.8 -6.8,9.8
                             C-7.4,4.2 -4.6,0 0,0 Z"
                          fill="#1b59e6"/>
                    <rect x="-1.4" y="42" width="2.8" height="11.5" rx="1" fill="#1b59e6"/>
                    <line x1="0" y1="11" x2="0" y2="49" stroke="#f7faff" stroke-width="1.25" stroke-linecap="round"/>
                    <path d="M0,18 L-3.6,13.5 M0,26 L4,21 M0,33 L-4.8,28 M0,39 L4.6,34" stroke="#f7faff" stroke-width="1.05" stroke-linecap="round"/>
                    <line x1="-3.5" y1="7" x2="-3.5" y2="9.5" stroke="#f7faff" stroke-width="0.9" stroke-linecap="round"/>
                    <line x1="3.4" y1="7.5" x2="3.4" y2="10" stroke="#f7faff" stroke-width="0.9" stroke-linecap="round"/>
                    <line x1="-6" y1="19" x2="-6" y2="21.5" stroke="#f7faff" stroke-width="0.9" stroke-linecap="round"/>
                    <line x1="5.8" y1="18" x2="5.8" y2="20.5" stroke="#f7faff" stroke-width="0.9" stroke-linecap="round"/>
                    <line x1="-6.6" y1="33" x2="-6.6" y2="35.6" stroke="#f7faff" stroke-width="0.9" stroke-linecap="round"/>
                    <line x1="6.4" y1="32.5" x2="6.4" y2="35" stroke="#f7faff" stroke-width="0.9" stroke-linecap="round"/>
                  </g>

                  <!-- 3 Ô BÁNH RĂNG SỐ ĐEN KIM LOẠI CÓ KHÍA VẠCH & ÁNH LÓE KHI CHỐT SỐ -->
                  ${[0, 1, 2].map((i) => {
                    const wx = 48.5 + i * 17;
                    return `
                    <g class="fin-wheel-wrap">
                      <rect x="${wx - 1.3}" y="68.4" width="15.6" height="40.2" rx="2.4" fill="#9a466e" opacity="0.48"/>
                      <rect x="${wx - 1.1}" y="68.8" width="15.2" height="39.4" rx="2.3" fill="#2c2428" stroke="rgba(255,232,242,0.52)" stroke-width="0.75"/>
                      <g clip-path="url(#fin-dial-clip-${i})">
                        <rect x="${wx}" y="70" width="13" height="37" fill="#151217"/>
                        <g id="dial-strip-${i}" transform="translate(${wx}, ${WIN_CY - 10 * STEP_Y})">
                          ${buildDialStripMarkup(STEP_Y)}
                        </g>
                        <!-- Bề mặt trụ kim loại bo cong sáng tối lên các chữ số -->
                        <rect x="${wx}" y="70" width="13" height="37" fill="url(#fin-wheel-cylinder)" pointer-events="none"/>
                        <!-- Vệt sáng lóe qua ô số khi vừa chốt đúng mã -->
                        <rect id="wheel-glint-${i}" class="fin-wheel-glint" x="${wx}" y="70" width="13" height="37" fill="url(#fin-wheel-glint)" pointer-events="none"/>
                        <!-- Rãnh chia khía hai bên bánh xe -->
                        <line x1="${wx + 0.6}" y1="70" x2="${wx + 0.6}" y2="107" stroke="rgba(255,255,255,0.25)" stroke-width="0.7"/>
                        <line x1="${wx + 12.4}" y1="70" x2="${wx + 12.4}" y2="107" stroke="rgba(0,0,0,0.65)" stroke-width="0.7"/>
                      </g>
                    </g>`;
                  }).join("")}

                  <!-- Chữ viết tay "tree" màu trắng bên dưới cụm số -->
                  <g transform="translate(55, 114)" fill="none" stroke="#fff8fc" stroke-width="2.05" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M2.5,1.2 L0.8,9.8 Q0.6,12 2.8,11.6 M-1.4,4.6 L4.6,4.2"/>
                    <path d="M7.8,11.5 L8.8,5.2 Q10.4,4.2 12.4,5.4"/>
                    <path d="M14.2,8.4 Q19.2,8.2 19.2,5.8 Q19.2,4.4 16.8,4.6 Q14.2,5 14,8.2 Q14,11.5 17.5,11.2 Q19.2,11 20.3,9.6"/>
                    <path d="M22.2,8.4 Q27.2,8.2 27.2,5.8 Q27.2,4.4 24.8,4.6 Q22.2,5 22,8.2 Q22,11.5 25.5,11.2 Q27.4,10.9 28.6,9.2"/>
                  </g>
                </g>
              </g>
            </g>

            <!-- Đường nét ánh vàng mảnh phác họa hình khối rương & ổ khóa khi các hạt sáng hội tụ -->
            <g id="chest-rim-trace" class="chest-rim-trace" filter="url(#fin-trace-glow)">
              <path pathLength="100" stroke-width="1.65" d="M138,205 Q134,199 144,194 L309,129 Q320,125 334,128 L657,201 Q669,204 662,211 L497,294 Q487,299 472,295 L145,212 Q139,209 138,205 Z"/>
              <path pathLength="100" stroke-width="1.2" d="M136,235 L472,324 Q486,328 499,321 L661,237"/>
              <path pathLength="100" stroke-width="1.35" d="M138,225 L140,340 Q140,356 153,360 L468,447 Q485,451 496,439 L644,356 Q655,350 656,336 L660,224"/>
              <path pathLength="100" stroke-width="1.05" d="M485,314 L485,442"/>
              <path pathLength="100" stroke-width="1.4" transform="translate(256, 300) scale(0.95)" d="M23,54 L23,37 C23,12 83,12 83,37 L83,55 M12,67 Q12,50 27,50 Q36,50 40,56 Q54,60 68,56 Q72,50 81,50 Q96,50 96,67 L96,112 Q96,131 76,131 L32,131 Q12,131 12,112 Z"/>
            </g>

            <!-- Điểm lóe sao kim loại tinh tế, thanh mảnh trên móc mây bạc khi chiếc rương hiện trọn -->
            <g id="hasp-glint" class="hasp-glint" transform="translate(309, 272)">
              <circle cx="0" cy="0" r="8" fill="url(#fin-chest-glow)" opacity="0.48"/>
              <path d="M0,-14 Q0.75,-0.75 14,0 Q0.75,0.75 0,14 Q-0.75,0.75 -14,0 Q-0.75,-0.75 0,-14 Z" fill="#fffaf0"/>
            </g>
          </svg>
        </div>

        <canvas class="finale-cv finale-cv--front" id="finale-cv-front" aria-hidden="true"></canvas>

        <!-- Dòng kể chuyện mảnh nhẹ nhàng chạy dưới đáy sân khấu khi đang chiếu -->
        <p class="finale-caption" id="finale-caption" aria-live="polite"></p>

        <!-- Tấm lưu chiểu tổng kết sau khi rương đã mở -->
        <div class="finale-card" id="finale-card">
          <div class="finale-card__inner">
            <p class="finale-eyebrow">${esc(f.eyebrow)}</p>
            <h2 class="finale-title">${esc(f.title)}</h2>
            <p class="finale-msg">${esc(f.message)}</p>

            <div class="chest-lock" aria-label="${esc(f.codeLabel)}: ${esc(targetDigits.join(""))}">
              <p class="chest-lock__label">${esc(f.codeLabel)}</p>
              <div class="chest-dials">
                ${targetDigits.map((d, i) => `<span class="chest-dial is-locked" data-i="${i}">${d}</span>`).join("")}
              </div>
            </div>

            <p class="finale-quote">${esc(f.quote)}</p>

            <div class="scene-footer scene-footer--finale">
              <button class="pill-btn" id="finale-replay-climax" type="button">Xem lại màn mở rương</button>
              <button class="pill-btn" id="finale-admire" type="button">Ngắm bìa sau</button>
              <button class="btn-gold btn-gold--sm" id="finale-replay" type="button">
                <span>Đọc lại từ đầu</span>
              </button>
            </div>
          </div>
        </div>

        <div class="finale-admire-bar">
          <button class="pill-btn" id="finale-back-card" type="button">Hiện lại chiếc rương</button>
        </div>
      </div>
    `;

    const scene = root.querySelector("#finale-scene");
    const backdropEl = root.querySelector("#finale-backdrop");
    const stageWrap = root.querySelector("#finale-stage-wrap");
    const cvBack = root.querySelector("#finale-cv-back");
    const cvFront = root.querySelector("#finale-cv-front");
    const ctxBack = cvBack.getContext("2d");
    const ctxFront = cvFront.getContext("2d");
    const svgEl = root.querySelector("#finale-chest-svg");
    const shadowGroupEl = root.querySelector("#chest-shadow-group");
    const baseEl = root.querySelector("#chest-base");
    const lidEl = root.querySelector("#chest-lid");
    const lidSheenEl = root.querySelector("#chest-lid-sheen");
    const padlockEl = root.querySelector("#pink-padlock");
    const pendulumEl = root.querySelector("#padlock-pendulum");
    const rimTraceEl = root.querySelector("#chest-rim-trace");
    const rimTracePaths = rimTraceEl ? Array.from(rimTraceEl.querySelectorAll("path")) : [];
    const haspGlintEl = root.querySelector("#hasp-glint");
    const captionEl = root.querySelector("#finale-caption");
    const cardEl = root.querySelector("#finale-card");
    const dialStrips = [0, 1, 2].map((i) => root.querySelector(`#dial-strip-${i}`));
    const wheelGlints = [0, 1, 2].map((i) => root.querySelector(`#wheel-glint-${i}`));

    const easeInOutSine = (x) => -(Math.cos(Math.PI * x) - 1) / 2;
    const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
    const easeInOutQuint = (x) => (x < 0.5 ? 16 * x * x * x * x * x : 1 - Math.pow(-2 * x + 2, 5) / 2);
    const easeOutBack = (x) => {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    };
    const lerp = (a, b, t) => a + (b - a) * t;
    const quadBezier = (a, b, c, u) => {
      const inv = 1 - u;
      return inv * inv * a + 2 * inv * u * b + u * u * c;
    };

    const CHEST_CONTOUR_TARGETS = [
      [146, 204], [220, 168], [316, 130], [418, 148], [528, 172], [652, 204],
      [578, 248], [488, 294], [388, 272], [272, 242], [186, 218],
      [274, 191], [352, 162], [435, 178], [520, 194], [392, 248], [472, 226],
      [144, 238], [248, 266], [362, 296], [484, 324], [580, 278], [658, 236],
      [144, 344], [260, 382], [385, 418], [484, 442], [585, 392], [652, 342],
      [309, 264], [309, 322], [304, 376],
    ];

    let W = 0;
    let H = 0;
    let dpr = 1;
    let destroyed = false;
    let rafId = null;
    let startTime = performance.now();
    let lastDrawNow = startTime;
    let letterboxFired = false;
    let dissolveCompleteFired = false;
    let chestRevealFired = false;
    let padlockSettleFired = false;
    let latchPressFired = false;
    let shacklePopFired = false;
    let epilogueFired = false;
    let currentViewBox = [...INTRO_VIEW];
    let currentCaptionText = "";

    // Con lắc siêu nhỏ cho ổ khóa hồng & độ nhấn cận cảnh khi từng vòng số chốt đúng 3·3·3
    let pendAngle = 0;
    let pendVel = 0;
    let lockedCount = 0;
    let smoothPunch = 0;
    let shackleRecoil = 0;

    // Thị sai 3D tương tác nhẹ theo con trỏ chuột ở màn lưu chiểu cuối
    let ptrTargetX = 0;
    let ptrTargetY = 0;
    let ptrX = 0;
    let ptrY = 0;

    // Bộ hạt tàn giấy vàng & bụi ánh sáng bóc tách hữu cơ từ viền trang sách đang tan rồi hội tụ về rương
    let bookEmbers = [];
    let emberSpawnAccum = 0;
    let cachedBookRect = null;
    let activeDissolveRing = null;
    let activeDissolveP = 0;

    const dialState = targetDigits.map((target) => ({
      pos: 10,
      lastInt: 10,
      locked: false,
      targetPos: 20 + target,
    }));

    function syncSize(redraw = true) {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = scene.clientWidth || window.innerWidth;
      H = scene.clientHeight || window.innerHeight;
      cvBack.width = Math.round(W * dpr);
      cvBack.height = Math.round(H * dpr);
      cvFront.width = Math.round(W * dpr);
      cvFront.height = Math.round(H * dpr);
      if (redraw && !destroyed && typeof drawCanvasStage === "function") {
        drawCanvasStage(lastDrawNow, 0);
      }
    }

    // 36 hạt bụi sáng trong luồng đèn chiếu & 6 ngôi sao mảnh trầm lắng ở viền xa
    const dustMotes = Array.from({ length: 36 }, () => ({
      x: rand(0.14, 0.86),
      y: rand(0.08, 0.88),
      vx: rand(-6, 6),
      vy: rand(-14, -4),
      r: rand(0.7, 1.85),
      phase: rand(0, TAU),
      speed: rand(0.9, 2.2),
      warm: Math.random() < 0.78,
    }));

    const quietStars = [
      { x: 0.13, y: 0.18, r: 12, speed: 1.1, p: 0.3 },
      { x: 0.84, y: 0.16, r: 14, speed: 1.0, p: 1.8 },
      { x: 0.09, y: 0.56, r: 9,  speed: 1.3, p: 2.9 },
      { x: 0.90, y: 0.54, r: 11, speed: 1.2, p: 4.1 },
      { x: 0.22, y: 0.78, r: 9,  speed: 1.4, p: 0.9 },
      { x: 0.77, y: 0.76, r: 10, speed: 1.1, p: 3.4 },
    ];

    // 10 lá giấy mỏng mờ uốn cong nhẹ bóc từ viền ngoài đôi trang [20, 21] & tan dứt điểm trước khi rương hiện trọn
    const dissolveLeaves = Array.from({ length: 10 }, (_, i) => {
      const ang = (i / 10) * TAU + 0.35;
      return {
        delay: 0.16 + (i % 5) * 0.14 + Math.floor(i / 5) * 0.18,
        dur: 1.38 + (i % 3) * 0.16,
        rx: clamp(0.5 + Math.cos(ang) * 0.36 + rand(-0.05, 0.05), 0.1, 0.9),
        ry: clamp(0.5 + Math.sin(ang) * 0.34 + rand(-0.05, 0.05), 0.12, 0.88),
        driftX: Math.cos(ang) * rand(42, 86),
        liftY: rand(95, 165),
        swayAmp: rand(12, 26),
        swayFreq: rand(1.2, 2.0),
        swayPh: rand(0, TAU),
        w: rand(26, 38),
        h: rand(36, 52),
        curl: rand(5, 10),
        tilt0: rand(-0.35, 0.35),
        vRot: rand(-0.9, 0.9),
        flipFreq: rand(2.0, 3.2),
        flipPh: rand(0, TAU),
      };
    });

    // 10 mảnh ký tự ký ức mảnh mai (Cormorant Garamond) thoát nhẹ khỏi trang chữ rồi tan hẳn vào bụi vàng
    const MEMORY_TOKENS = ["Giải", "I", "II", "III", "IV", "V", "15·12", "16·01", "3", "·"];
    const memoryGlyphs = MEMORY_TOKENS.map((text, i) => {
      const side = i % 2 === 0 ? -1 : 1;
      const frac = i / Math.max(1, MEMORY_TOKENS.length - 1);
      return {
        text,
        delay: 0.24 + frac * 0.92,
        dur: 1.18 + (i % 3) * 0.14,
        rx: clamp(0.5 + side * rand(0.1, 0.36), 0.12, 0.88),
        ry: clamp(0.24 + (i % 5) * 0.13 + rand(-0.04, 0.04), 0.16, 0.84),
        dx: side * rand(16, 44),
        lift: rand(60, 118),
        size: text.length > 2 ? rand(14, 18) : rand(15, 21),
        swayPh: rand(0, TAU),
      };
    });

    // 18 cánh hoa Hạnh Nhân tông trắng ngà & phớt hồng chỉ nhẹ nhàng bay lên từ lòng rương khi mở nắp
    const almondPetals = Array.from({ length: 18 }, () => ({
      x: rand(0.32, 0.68),
      y: rand(0.28, 0.68),
      vx: rand(-14, 14),
      vy: rand(-30, -12),
      size: rand(4.6, 8.2),
      rot: rand(0, TAU),
      vrot: rand(-1.3, 1.3),
      pitch: rand(0, TAU),
      vpitch: rand(1.1, 2.5),
      blush: Math.random() < 0.45,
      alpha: rand(0.48, 0.88),
    }));

    function setCaption(txt) {
      if (currentCaptionText === txt) return;
      currentCaptionText = txt;
      captionEl.textContent = txt;
      captionEl.classList.toggle("is-visible", Boolean(txt));
    }

    function applyDialTransform(idx, pos) {
      const strip = dialStrips[idx];
      if (!strip) return;
      const wx = 48.5 + idx * 17;
      const ty = WIN_CY - pos * STEP_Y;
      strip.setAttribute("transform", `translate(${wx}, ${ty.toFixed(2)})`);
    }

    function setSvgViewBox(vb) {
      currentViewBox = vb;
      svgEl.setAttribute("viewBox", vb.map((n) => n.toFixed(2)).join(" "));
    }

    function flashWheelGlint(idx) {
      const g = wheelGlints[idx];
      if (!g) return;
      g.classList.remove("is-flashing");
      void g.getBoundingClientRect();
      g.classList.add("is-flashing");
    }

    // Chuyển tọa độ từ SVG sang tọa độ thực trên màn hình canvas
    function getChestAnchorOnScreen() {
      const rect = svgEl.getBoundingClientRect();
      const sceneRect = scene.getBoundingClientRect();
      const vw = currentViewBox[2];
      const vh = currentViewBox[3];
      const fitScale = Math.min(rect.width / vw, rect.height / vh);
      const drawW = vw * fitScale;
      const drawH = vh * fitScale;
      const offX = rect.left - sceneRect.left + (rect.width - drawW) * 0.5;
      const offY = rect.top - sceneRect.top + (rect.height - drawH) * 0.5;
      const mapPt = (sx, sy) => ({
        x: offX + (sx - currentViewBox[0]) * fitScale,
        y: offY + (sy - currentViewBox[1]) * fitScale,
      });
      const center = mapPt(404, 286);
      const rightEdge = mapPt(645, 286);
      const topEdge = mapPt(404, 154);
      return {
        cx: center.x,
        cy: center.y,
        rx: Math.max(115, Math.abs(rightEdge.x - center.x) * 1.18),
        ry: Math.max(66, Math.abs(center.y - topEdge.y) * 1.0),
        scale: fitScale,
        mapPt,
      };
    }

    function readLiveBookRect() {
      if (typeof getBookRect === "function") {
        const r = getBookRect();
        if (r && r.width > 40 && r.height > 40) {
          cachedBookRect = r;
          return r;
        }
      }
      if (cachedBookRect) return cachedBookRect;
      const fw = Math.min(W * 0.66, 620);
      const fh = Math.min(H * 0.56, 440);
      return { left: (W - fw) * 0.5, top: (H - fh) * 0.5, right: (W + fw) * 0.5, bottom: (H + fh) * 0.5, width: fw, height: fh };
    }

    // Phát hạt tàn giấy ngà & bụi vàng hữu cơ bám theo vòng biên mềm đang co dần của quyển sách
    function spawnEmberOnOrganicRim(ring, br, t) {
      const theta = Math.random() * TAU;
      const organicWave = 0.68 + 0.15 * Math.sin(3 * theta + t * 1.4) + 0.09 * Math.cos(5 * theta - t * 1.1);
      const radialSpread = rand(0.62, 1.04) * organicWave;
      const sx = clamp(ring.cx + Math.cos(theta) * ring.rx * radialSpread, br.left - 8, br.right + 8);
      const sy = clamp(ring.cy + Math.sin(theta) * ring.ry * radialSpread, br.top - 8, br.bottom + 8);
      const outX = Math.cos(theta);
      const outY = Math.sin(theta);
      const target = CHEST_CONTOUR_TARGETS[Math.floor(Math.random() * CHEST_CONTOUR_TARGETS.length)];
      const swirlSign = Math.random() < 0.5 ? 1 : -1;
      const kindRoll = Math.random();
      bookEmbers.push({
        x: sx,
        y: sy,
        px: sx,
        py: sy,
        vx: outX * rand(12, 42) + rand(-18, 18),
        vy: outY * rand(8, 28) - rand(22, 56),
        txSvg: target[0] + rand(-12, 12),
        tySvg: target[1] + rand(-10, 10),
        age: 0,
        bornAt: t,
        life: rand(1.95, 3.0),
        size: kindRoll < 0.24 ? rand(1.5, 2.35) : rand(0.7, 1.45),
        swirl: swirlSign * rand(0.34, 0.88),
        seed: rand(0, TAU),
        tealShift: Math.random() < 0.36,
        arrived: 0,
      });
    }

    function updateBookDissolve(t, dt) {
      if (epilogueFired) {
        activeDissolveRing = null;
        activeDissolveP = 1;
        return;
      }

      // Khung giờ tan biến sách hữu cơ 2.25s (t = 0.25s -> 2.50s), co mềm từ 4 góc vào gáy sáng
      if (t < 0.25) {
        activeDissolveP = 0;
        activeDissolveRing = null;
        readLiveBookRect();
        onDissolveUpdate?.(0, W * 0.5, H * 0.5, W, H);
        return;
      }

      if (t <= 2.54) {
        const br = readLiveBookRect();
        const rawP = clamp((t - 0.25) / 2.25, 0, 1);
        const p = easeInOutSine(rawP);
        activeDissolveP = p;

        const cx = (br.left + br.right) * 0.5;
        const cy = (br.top + br.bottom) * 0.5 - p * 12;
        const rx = lerp(br.width * 0.94, 14, Math.pow(p, 0.88));
        const ry = lerp(br.height * 0.98, 18, Math.pow(p, 0.88));
        const ring = { cx, cy, rx, ry };
        activeDissolveRing = ring;

        onDissolveUpdate?.(p, cx, cy, rx, ry);

        if (rawP > 0.02 && rawP < 0.94 && bookEmbers.length < 215 && dt > 0) {
          const density = W < 640 ? 74 : 112;
          emberSpawnAccum += density * dt * (1.15 - p * 0.45);
          while (emberSpawnAccum >= 1 && bookEmbers.length < 215) {
            emberSpawnAccum -= 1;
            spawnEmberOnOrganicRim(ring, br, t);
          }
        }
      } else {
        activeDissolveRing = null;
        activeDissolveP = 1;
        if (!dissolveCompleteFired) {
          dissolveCompleteFired = true;
          onBookDissolve?.();
        }
      }
    }

    function updateDialWheels(t) {
      targetDigits.forEach((digit, idx) => {
        const d = dialState[idx];
        const tStart = 7.0 + idx * 0.88;
        const spinDur = 1.12 + idx * 0.14;
        const settleDur = 0.22;

        if (t < tStart) {
          applyDialTransform(idx, 10);
          return;
        }
        const elapsed = t - tStart;
        if (elapsed < spinDur) {
          const u = elapsed / spinDur;
          d.pos = lerp(10, d.targetPos + 0.15, easeOutCubic(u));
          const curInt = Math.floor(d.pos);
          if (curInt !== d.lastInt) {
            d.lastInt = curInt;
            if (!d.locked) SFX.dialTick();
          }
          applyDialTransform(idx, d.pos);
        } else if (elapsed < spinDur + settleDur) {
          const settleU = (elapsed - spinDur) / settleDur;
          d.pos = lerp(d.targetPos + 0.15, d.targetPos, easeOutBack(settleU));
          applyDialTransform(idx, d.pos);
          if (!d.locked) {
            d.locked = true;
            lockedCount += 1;
            SFX.dialLock(idx);
            flashWheelGlint(idx);
            pendVel += (idx % 2 === 0 ? 15 : -13);
            if (idx === targetDigits.length - 1) {
              const pt = svgEl.getBoundingClientRect();
              FX.sparkBurst(pt.left + pt.width * 0.54, pt.top + pt.height * 0.5, 20);
            }
          }
        } else {
          d.pos = d.targetPos;
          applyDialTransform(idx, d.targetPos);
        }
      });
    }

    // Dần lộ diện từng lớp chất liệu chiếc rương & phác nét viền vàng ánh sáng (t = 1.85s -> 4.65s)
    function applyChestLayerReveal(t) {
      if (epilogueFired) return;

      // 1. Nền phòng trưng bày sẫm dần mượt mà sau lưng luồng hạt đang hội tụ
      if (backdropEl) {
        const bgU = easeInOutSine(clamp((t - 1.55) / 1.55, 0, 1));
        backdropEl.style.opacity = bgU.toFixed(3);
      }

      // 2. Đường nét ánh vàng phác họa hình khối chiếc rương khi hạt sáng đổ về
      if (rimTraceEl) {
        if (t >= 1.82 && t <= 4.35) {
          const fadeIn = easeOutCubic(clamp((t - 1.82) / 0.72, 0, 1));
          const fadeOut = t > 3.05 ? 1 - easeInOutSine(clamp((t - 3.05) / 1.25, 0, 1)) : 1;
          rimTraceEl.style.opacity = (fadeIn * fadeOut * 0.9).toFixed(3);
          rimTracePaths.forEach((pathEl, idx) => {
            const pU = easeInOutCubic(clamp((t - (1.84 + idx * 0.09)) / 1.18, 0, 1));
            pathEl.style.strokeDashoffset = (100 * (1 - pU)).toFixed(2);
          });
        } else {
          rimTraceEl.style.opacity = "0";
        }
      }

      // 3. Lộ diện từng lớp: bóng bàn -> thân thiếc đen đồng -> nắp Hoa Hạnh Nhân -> ổ khóa hồng
      if (t < 4.5) {
        const sU = easeOutCubic(clamp((t - 1.85) / 1.2, 0, 1));
        const bU = easeOutCubic(clamp((t - 2.15) / 1.3, 0, 1));
        const lU = easeOutCubic(clamp((t - 2.38) / 1.35, 0, 1));
        const pU = easeOutCubic(clamp((t - 2.74) / 1.15, 0, 1));
        if (shadowGroupEl) shadowGroupEl.style.opacity = sU.toFixed(3);
        if (baseEl) baseEl.style.opacity = bU.toFixed(3);
        if (lidEl) lidEl.style.opacity = lU.toFixed(3);
        if (padlockEl) padlockEl.style.opacity = pU.toFixed(3);
      } else {
        if (shadowGroupEl && shadowGroupEl.style.opacity !== "") shadowGroupEl.style.opacity = "";
        if (baseEl && baseEl.style.opacity !== "") baseEl.style.opacity = "";
        if (lidEl && lidEl.style.opacity !== "") lidEl.style.opacity = "";
        if (padlockEl && padlockEl.style.opacity !== "") padlockEl.style.opacity = "";
      }

      // 4. Điểm sao lóe kim loại mảnh tinh tế trên móc khóa mây mạ bạc
      if (haspGlintEl) {
        if (t >= 3.65 && t <= 4.75) {
          const gu = (t - 3.65) / 1.1;
          const pulse = Math.pow(Math.sin(gu * Math.PI), 1.8);
          const sc = 0.4 + 0.58 * pulse;
          const rot = lerp(8, 28, gu);
          haspGlintEl.style.opacity = (pulse * 0.82).toFixed(3);
          haspGlintEl.setAttribute("transform", `translate(309, 272) rotate(${rot.toFixed(1)}) scale(${sc.toFixed(3)})`);
        } else {
          haspGlintEl.style.opacity = "0";
        }
      }
    }

    // Đạo diễn góc máy nghệ thuật (SVG viewBox + Camera 3D Perspective + Focus Pull + Light Sweep)
    function applyCameraChoreography(t, dt) {
      const targetPunch = lockedCount * 3.8;
      smoothPunch += (targetPunch - smoothPunch) * Math.min(1, dt * 6.5);
      shackleRecoil *= Math.exp(-7.5 * dt);

      ptrX += (ptrTargetX - ptrX) * Math.min(1, dt * 4.5);
      ptrY += (ptrTargetY - ptrY) * Math.min(1, dt * 4.5);

      let vb = [...BASE_VIEW];
      let opacity = 0;
      let blurPx = 0;
      let bright = 1;
      let tx = 0;
      let ty = 0;
      let rx = 0;
      let ry = 0;
      let rz = 0;
      let sc = 1;
      let macroFocus = 0;

      if (t < 1.82) {
        vb = [...INTRO_VIEW];
        opacity = 0;
        blurPx = 8.5;
        bright = 0.52;
        ty = 22;
        rx = 10;
        ry = -8.5;
        sc = 0.95;
      } else if (t < 5.2) {
        // Hồi II: Kéo nét điện ảnh (rack-focus) từ nét phác vàng sang lớp sơn dầu Hoa Hạnh Nhân sắc nét
        const uWrap = easeOutCubic(clamp((t - 1.82) / 0.72, 0, 1));
        const uFocus = easeOutCubic(clamp((t - 1.98) / 1.95, 0, 1));
        const uExpose = easeOutCubic(clamp((t - 1.95) / 2.35, 0, 1));
        const uPan = easeInOutCubic(clamp((t - 2.22) / 2.92, 0, 1));
        vb = INTRO_VIEW.map((v, i) => lerp(v, BASE_VIEW[i], uPan));
        opacity = uWrap;
        blurPx = lerp(8.5, 0, uFocus);
        bright = lerp(0.56, 1.04, uExpose);
        ty = lerp(22, 0, uFocus);
        rx = lerp(9.5, 1.6, uPan);
        ry = lerp(-8.5, 2.4, uPan);
        sc = lerp(0.955, 1.0, uFocus);
      } else if (t < 6.9) {
        // Hồi III: Quỹ đạo máy quay cong chữ S dolly-in lướt qua hoa viền nắp & chốt bạc tới ổ khóa hồng
        const u = easeInOutQuint(clamp((t - 5.2) / 1.7, 0, 1));
        const arcMid = [82, 174, 488, 378];
        vb = BASE_VIEW.map((v, i) => quadBezier(v, arcMid[i], LOCK_VIEW[i], u));
        opacity = 1;
        bright = lerp(1.04, 1.02, u);
        rx = lerp(1.6, 0.5, u) + Math.sin(u * Math.PI) * 2.4;
        ry = lerp(2.4, 0, u) - Math.sin(u * Math.PI) * 5.2;
        rz = -Math.sin(u * Math.PI) * 1.25;
        macroFocus = u;
      } else if (t < 11.4) {
        // Hồi IV: Cận cảnh sắc nét ổ khóa hồng 3·3·3 + nhịp máy thở nhẹ & nhấn sâu khi từng số khóa vào khớp
        const breathX = Math.sin(t * 1.15) * 0.7;
        const breathY = Math.cos(t * 0.92) * 0.55;
        const punch = smoothPunch + shackleRecoil * 6;
        vb = [
          LOCK_VIEW[0] + punch * 0.5 + breathX,
          LOCK_VIEW[1] + punch * 0.38 + breathY,
          LOCK_VIEW[2] - punch,
          LOCK_VIEW[3] - punch * 0.78,
        ];
        opacity = 1;
        bright = 1.02 + shackleRecoil * 0.14;
        rx = Math.sin(t * 0.8) * 0.45 - shackleRecoil * 1.4;
        ry = Math.cos(t * 0.7) * 0.65;
        rz = Math.sin(t * 0.55) * 0.25;
        macroFocus = 1;
      } else if (t < 12.85) {
        // Hồi V: Rút máy quay nghệ thuật (crane pull-back) toàn cảnh chiếc rương từ từ mở nắp tỏa sáng
        const u = easeInOutCubic(clamp((t - 11.4) / 1.45, 0, 1));
        const startPunch = smoothPunch;
        const fromV = [
          LOCK_VIEW[0] + startPunch * 0.5,
          LOCK_VIEW[1] + startPunch * 0.38,
          LOCK_VIEW[2] - startPunch,
          LOCK_VIEW[3] - startPunch * 0.78,
        ];
        const craneMid = [96, 128, 520, 404];
        vb = fromV.map((v, i) => quadBezier(v, craneMid[i], EPILOGUE_VIEW[i], u));
        opacity = 1;
        bright = 1.03;
        rx = Math.sin(u * Math.PI) * 4.5;
        ry = Math.sin(u * Math.PI) * 3.2;
        ty = Math.sin(u * Math.PI) * 6;
        macroFocus = 1 - u;
      } else {
        // Epilogue: Góc toàn cảnh cân bằng có nhịp thở & nghiêng 3D dịu nhẹ theo chuột
        vb = [...EPILOGUE_VIEW];
        opacity = 1;
        bright = 1.02;
        rx = Math.sin(t * 0.75) * 0.55 - ptrY * 3.2;
        ry = Math.cos(t * 0.6) * 0.75 + ptrX * 4.6;
        macroFocus = 0;
      }

      setSvgViewBox(vb);

      stageWrap.style.opacity = opacity.toFixed(3);
      stageWrap.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
      stageWrap.style.filter = blurPx > 0.08
        ? `blur(${blurPx.toFixed(2)}px) brightness(${bright.toFixed(3)})`
        : bright !== 1 ? `brightness(${bright.toFixed(3)})` : "";

      // Dải ánh sáng bóng lướt mượt qua lớp sơn dầu nắp thiếc Hoa Hạnh Nhân trong Hồi II
      if (lidSheenEl) {
        if (t >= 2.85 && t <= 4.95) {
          const su = (t - 2.85) / 2.1;
          const sx = lerp(-180, 680, easeInOutCubic(su));
          const sop = Math.sin(su * Math.PI) * 0.74;
          lidSheenEl.setAttribute("x", sx.toFixed(1));
          lidSheenEl.style.opacity = sop.toFixed(3);
        } else {
          lidSheenEl.style.opacity = "0";
        }
      }

      return macroFocus;
    }

    function drawCrossStar(ctx, x, y, r, rot, alpha) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.globalAlpha = alpha;

      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.72);
      glow.addColorStop(0, "rgba(255, 248, 224, 0.85)");
      glow.addColorStop(0.4, "rgba(250, 212, 134, 0.28)");
      glow.addColorStop(1, "rgba(250, 212, 134, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, TAU);
      ctx.fill();

      ctx.fillStyle = "#fff5d6";
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(r * 0.08, -r * 0.08, r, 0);
      ctx.quadraticCurveTo(r * 0.08, r * 0.08, 0, r);
      ctx.quadraticCurveTo(-r * 0.08, r * 0.08, -r, 0);
      ctx.quadraticCurveTo(-r * 0.08, -r * 0.08, 0, -r);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    // Luồng đèn chiếu phòng trưng bày chiếu chéo từ trên xuống tôn chiếc rương Hoa Hạnh Nhân
    function drawStageSpotlight(ctx, t, anchor, macroFocus) {
      const fade = easeInOutSine(clamp((t - 1.35) / 1.75, 0, 1));
      if (fade <= 0.01) return;

      const srcX = lerp(W * 0.34, W * 0.44, macroFocus);
      const srcY = -H * 0.1;
      const dstX = anchor.cx;
      const dstY = anchor.cy + 14 * anchor.scale;
      const beamHalfW = lerp(Math.min(W * 0.36, 360), Math.min(W * 0.22, 220), macroFocus);

      ctx.save();
      // Luồng đèn chiếu nghiêng thanh thoát
      const beamGrad = ctx.createLinearGradient(srcX, srcY, dstX, dstY + 120);
      beamGrad.addColorStop(0, `rgba(250, 228, 184, ${0.145 * fade})`);
      beamGrad.addColorStop(0.55, `rgba(222, 188, 134, ${0.058 * fade})`);
      beamGrad.addColorStop(1, "rgba(222, 188, 134, 0)");
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(srcX - 42, srcY);
      ctx.lineTo(srcX + 42, srcY);
      ctx.lineTo(dstX + beamHalfW, dstY + 130);
      ctx.lineTo(dstX - beamHalfW, dstY + 130);
      ctx.closePath();
      ctx.fill();

      // Vầng sáng hội tụ nhẹ ngay trên bề mặt khi bụi vàng tụ lại thành chiếc rương (t = 1.55s -> 3.45s)
      if (t >= 1.5 && t <= 3.65) {
        const convU = Math.sin(clamp((t - 1.5) / 2.15, 0, 1) * Math.PI);
        const convR = Math.max(130, anchor.rx * 1.18);
        const conv = ctx.createRadialGradient(dstX, dstY, 6, dstX, dstY, convR);
        conv.addColorStop(0, `rgba(255, 236, 184, ${0.16 * convU})`);
        conv.addColorStop(0.42, `rgba(186, 214, 218, ${0.075 * convU})`);
        conv.addColorStop(1, "rgba(6, 5, 5, 0)");
        ctx.fillStyle = conv;
        ctx.beginPath();
        ctx.arc(dstX, dstY, convR, 0, TAU);
        ctx.fill();
      }

      // Vầng sáng dịu quanh thân rương tạo chiều sâu chiaroscuro
      const auraR = Math.max(180, anchor.rx * lerp(1.8, 1.35, macroFocus));
      const aura = ctx.createRadialGradient(dstX, dstY - 12, 10, dstX, dstY, auraR);
      aura.addColorStop(0, `rgba(244, 210, 152, ${(0.11 + 0.05 * macroFocus) * fade})`);
      aura.addColorStop(0.5, `rgba(42, 74, 96, ${0.12 * fade})`);
      aura.addColorStop(1, "rgba(6, 5, 5, 0)");
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();

      // Vài đốm sao mảnh tĩnh lặng ở vùng rìa xa
      const starDim = 1 - macroFocus * 0.65;
      quietStars.forEach((st) => {
        const pulse = 0.4 + 0.6 * Math.pow(Math.sin(t * st.speed + st.p), 2);
        drawCrossStar(ctx, st.x * W, st.y * H, st.r * (0.85 + 0.25 * pulse), t * 0.04, pulse * 0.52 * fade * starDim);
      });
    }

    // Quầng ánh nến ấm hữu cơ ở tâm gáy sách tan dần thành mây sáng (không đường kẻ thẳng)
    function drawOrganicDissolveHalo(ctx, t) {
      if (!activeDissolveRing || activeDissolveP <= 0.01 || activeDissolveP >= 0.98) return;
      const env = Math.sin(clamp(activeDissolveP, 0, 1) * Math.PI);
      if (env <= 0.02) return;
      const { cx, cy, rx, ry } = activeDissolveRing;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const haloR = Math.max(90, Math.max(rx, ry) * 0.95);
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, haloR);
      grad.addColorStop(0, `rgba(255, 240, 198, ${0.14 * env})`);
      grad.addColorStop(0.45, `rgba(232, 186, 114, ${0.065 * env})`);
      grad.addColorStop(1, "rgba(232, 186, 114, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, haloR, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // Đầu tia sáng li ti dẫn đầu từng nét vàng đang phác họa dáng chiếc rương & ổ khóa
    function drawRimTraceSparks(ctx, t, anchor) {
      if (t < 1.84 || t > 3.28 || !anchor.mapPt || !rimTracePaths.length) return;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      rimTracePaths.forEach((pathEl, idx) => {
        const pU = easeInOutCubic(clamp((t - (1.84 + idx * 0.09)) / 1.18, 0, 1));
        if (pU <= 0.02 || pU >= 0.99) return;
        let totalLen = 0;
        try { totalLen = pathEl.getTotalLength(); } catch (_) { return; }
        if (!totalLen) return;
        const pt = pathEl.getPointAtLength(totalLen * pU);
        const sx = idx === 4 ? 256 + pt.x * 0.95 : pt.x;
        const sy = idx === 4 ? 300 + pt.y * 0.95 : pt.y;
        const sc = anchor.mapPt(sx, sy);
        const sparkAlpha = Math.sin(pU * Math.PI) * 0.9;
        const r = 9 * clamp(anchor.scale, 0.55, 1.15);
        const g = ctx.createRadialGradient(sc.x, sc.y, 0, sc.x, sc.y, r);
        g.addColorStop(0, `rgba(255, 252, 238, ${sparkAlpha})`);
        g.addColorStop(0.38, `rgba(242, 206, 138, ${sparkAlpha * 0.52})`);
        g.addColorStop(1, "rgba(242, 206, 138, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sc.x, sc.y, r, 0, TAU);
        ctx.fill();
      });
      ctx.restore();
    }

    // Cập nhật & vẽ các hạt bụi giấy ánh vàng bóc tách từ sách rồi uốn cong hội tụ về viền chiếc rương
    function drawDissolveEmbers(ctx, dt, t, anchor) {
      if (!bookEmbers.length) return;
      if (t > 4.6) {
        bookEmbers = [];
        return;
      }

      const globalFade = t > 3.55 ? clamp(1 - (t - 3.55) / 0.85, 0, 1) : 1;
      if (globalFade <= 0.01) {
        bookEmbers = [];
        return;
      }

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      bookEmbers = bookEmbers.filter((e) => {
        e.age += dt;
        if (e.age >= e.life) return false;
        e.px = e.x;
        e.py = e.y;

        const lifeU = e.age / e.life;
        // Gió xoáy curl-noise dịu nhẹ ở giai đoạn bóc khỏi mặt giấy
        const curlX = Math.sin(e.y * 0.012 + t * 1.9 + e.seed) * 32;
        const curlY = Math.cos(e.x * 0.012 - t * 1.6 + e.seed) * 26 - 18;

        // Từ t >= 1.55s trở đi, các hạt bắt đầu uốn đường cong duyên dáng hội tụ về đường viền rương
        const convergeGate = clamp((t - 1.55) / 0.85, 0, 1) * clamp((e.age - 0.35) / 0.55, 0, 1);

        if (convergeGate > 0.01 && anchor.mapPt) {
          const dst = anchor.mapPt(e.txSvg, e.tySvg);
          const dx = dst.x - e.x;
          const dy = dst.y - e.y;
          const dist = Math.hypot(dx, dy) + 0.001;
          const nx = dx / dist;
          const ny = dy / dist;
          // Lực xoắn tiếp tuyến nhẹ giúp dòng hạt bay cong mềm như nét cọ ánh sáng
          const tanX = -ny * e.swirl;
          const tanY = nx * e.swirl;
          const pull = (195 + 140 * convergeGate) * clamp(dist / 120, 0.28, 1.45);
          e.vx += ((nx + tanX * clamp(dist / 160, 0, 1)) * pull + curlX * (1 - convergeGate)) * dt;
          e.vy += ((ny + tanY * clamp(dist / 160, 0, 1)) * pull + curlY * (1 - convergeGate)) * dt;
          const damp = Math.exp(-(2.2 + 2.4 * convergeGate) * dt);
          e.vx *= damp;
          e.vy *= damp;
          if (dist < 18) e.arrived = Math.min(1, e.arrived + dt * 2.8);
        } else {
          e.vx += curlX * dt;
          e.vy += curlY * dt;
          const damp = Math.exp(-1.15 * dt);
          e.vx *= damp;
          e.vy *= damp;
        }

        e.x += e.vx * dt;
        e.y += e.vy * dt;

        const fadeIn = clamp(lifeU / 0.14, 0, 1);
        const fadeOut = lifeU > 0.65 ? Math.pow(1 - (lifeU - 0.65) / 0.35, 1.4) : 1;
        const arriveFade = 1 - e.arrived * 0.85;
        const alpha = fadeIn * fadeOut * arriveFade * globalFade;
        if (alpha <= 0.01) return e.arrived < 0.98;

        const speed = Math.hypot(e.vx, e.vy);
        const tealMix = e.tealShift ? convergeGate * 0.72 : 0;
        const rCol = Math.round(lerp(255, 198, tealMix));
        const gCol = Math.round(lerp(236, 232, tealMix));
        const bCol = Math.round(lerp(184, 238, tealMix));

        // Đuôi ánh sáng mảnh khi hạt lướt cong về chiếc rương
        if (speed > 28) {
          const tailLen = Math.min(16, speed * 0.055);
          const dirX = e.vx / speed;
          const dirY = e.vy / speed;
          const tGrad = ctx.createLinearGradient(e.x, e.y, e.x - dirX * tailLen, e.y - dirY * tailLen);
          tGrad.addColorStop(0, `rgba(${rCol}, ${gCol}, ${bCol}, ${alpha * 0.65})`);
          tGrad.addColorStop(1, `rgba(${rCol}, ${gCol}, ${bCol}, 0)`);
          ctx.strokeStyle = tGrad;
          ctx.lineWidth = Math.max(0.8, e.size * 0.72);
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(e.x - dirX * tailLen, e.y - dirY * tailLen);
          ctx.stroke();
        }

        // Hào quang mềm + lõi sao tinh tế
        const haloR = e.size * (2.6 + e.arrived * 1.4);
        const halo = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, haloR);
        halo.addColorStop(0, `rgba(255, 250, 232, ${alpha * 0.92})`);
        halo.addColorStop(0.38, `rgba(${rCol}, ${gCol}, ${bCol}, ${alpha * 0.42})`);
        halo.addColorStop(1, `rgba(${rCol}, ${gCol}, ${bCol}, 0)`);
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(e.x, e.y, haloR, 0, TAU);
        ctx.fill();

        return e.arrived < 0.98;
      });

      ctx.restore();
    }

    // 10 lá giấy mỏng mờ bóc nhẹ từ viền đôi trang [20, 21] & tự tan vào bụi vàng trước khi rương hiện trọn
    function drawDissolvingPages(ctx, t) {
      if (t > 2.65) return;
      const br = readLiveBookRect();
      const spreadScale = clamp(Math.min(W, 1100) / 920, 0.62, 1.0);
      const globalFade = t > 2.05 ? clamp(1 - (t - 2.05) / 0.55, 0, 1) : 1;

      dissolveLeaves.forEach((p, idx) => {
        const u = (t - p.delay) / p.dur;
        if (u <= 0 || u >= 1) return;

        const fadeIn = easeOutCubic(clamp(u / 0.18, 0, 1));
        const fadeOut = u > 0.45 ? Math.pow(1 - (u - 0.45) / 0.55, 1.55) : 1;
        const alpha = fadeIn * fadeOut * 0.66 * globalFade;
        if (alpha <= 0.01) return;

        const x0 = br.left + br.width * p.rx;
        const y0 = br.top + br.height * p.ry;
        const liftU = easeOutCubic(u);
        const sway = Math.sin(u * TAU * p.swayFreq + p.swayPh) * p.swayAmp * u * spreadScale;
        const cx = x0 + p.driftX * u * spreadScale + sway;
        const cy = y0 - p.liftY * liftU * spreadScale;
        const rot = p.tilt0 + p.vRot * u;

        const pw = p.w * (1 - u * 0.30) * spreadScale;
        const ph = p.h * (1 - u * 0.24) * spreadScale;
        const cosFlip = Math.cos(u * p.flipFreq + p.flipPh);
        const flipScale = 0.24 + 0.76 * Math.abs(cosFlip);
        const litSide = cosFlip >= 0;
        const arch = p.curl * Math.sin(u * 4.4 + idx) * spreadScale;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.scale(flipScale, 1);
        ctx.globalAlpha = alpha;

        const hw = pw * 0.5;
        const hh = ph * 0.5;
        const tailAlpha = clamp(1 - Math.max(0, u - 0.35) * 1.45, 0.08, 0.88);
        const grad = ctx.createLinearGradient(-hw, -hh, hw, hh);
        if (litSide) {
          grad.addColorStop(0, "rgba(253, 246, 232, 0.92)");
          grad.addColorStop(0.58, `rgba(238, 222, 192, ${(0.78 * tailAlpha + 0.12).toFixed(2)})`);
          grad.addColorStop(1, `rgba(216, 184, 134, ${(0.45 * tailAlpha).toFixed(2)})`);
        } else {
          grad.addColorStop(0, "rgba(232, 216, 188, 0.84)");
          grad.addColorStop(0.55, `rgba(206, 182, 144, ${(0.72 * tailAlpha + 0.1).toFixed(2)})`);
          grad.addColorStop(1, `rgba(176, 146, 102, ${(0.38 * tailAlpha).toFixed(2)})`);
        }

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(-hw + arch * 0.35, -hh);
        ctx.quadraticCurveTo(arch * 0.16, -hh - Math.abs(arch) * 0.16, hw + arch * 0.35, -hh);
        ctx.bezierCurveTo(hw - arch * 0.75, -hh * 0.3, hw + arch * 0.85, hh * 0.35, hw - arch * 0.25, hh);
        ctx.quadraticCurveTo(-arch * 0.16, hh + Math.abs(arch) * 0.14, -hw - arch * 0.25, hh);
        ctx.bezierCurveTo(-hw + arch * 0.85, hh * 0.35, -hw - arch * 0.75, -hh * 0.3, -hw + arch * 0.35, -hh);
        ctx.closePath();
        ctx.fill();

        const giltBoost = clamp((u - 0.34) / 0.42, 0, 1);
        ctx.strokeStyle = `rgba(246, 218, 158, ${(0.36 + 0.42 * giltBoost).toFixed(2)})`;
        ctx.lineWidth = 0.75 + giltBoost * 0.65;
        ctx.stroke();

        ctx.globalAlpha = alpha * (litSide ? 0.24 : 0.14);
        ctx.strokeStyle = "#5b452f";
        ctx.lineWidth = 0.55;
        for (let ln = -2; ln <= 2; ln++) {
          const ly = ln * (ph * 0.14);
          const lineW = ln === 2 ? hw * 0.3 : hw * 0.54;
          ctx.beginPath();
          ctx.moveTo(-hw * 0.54, ly);
          ctx.lineTo(lineW, ly);
          ctx.stroke();
        }
        ctx.restore();
      });

      // Các ký tự ký ức nhỏ bằng phông serif mảnh trôi lên từ trang sách rồi tan vào không khí
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      memoryGlyphs.forEach((g) => {
        const u = (t - g.delay) / g.dur;
        if (u <= 0 || u >= 1) return;
        const a = Math.sin(u * Math.PI) * 0.32 * globalFade;
        if (a <= 0.01) return;
        const gx = br.left + br.width * g.rx + g.dx * u + Math.sin(u * 3.6 + g.swayPh) * 9;
        const gy = br.top + br.height * g.ry - g.lift * easeOutCubic(u);
        ctx.font = `italic 500 ${Math.round(g.size * spreadScale)}px "Cormorant Garamond", Georgia, serif`;
        ctx.fillStyle = `rgba(244, 224, 182, ${a.toFixed(3)})`;
        ctx.fillText(g.text, gx, gy);
      });
      ctx.restore();
    }

    function drawVolumetricChestRays(ctx, t, anchor) {
      if (t < 11.75) return;
      const openU = easeOutCubic(clamp((t - 11.75) / 1.45, 0, 1));
      const ox = anchor.cx - 18 * anchor.scale;
      const oy = anchor.cy - 20 * anchor.scale;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const rayAngles = [-0.46, -0.2, 0.05, 0.28, 0.5];
      rayAngles.forEach((ang, i) => {
        const sway = Math.sin(t * 0.72 + i * 1.4) * 0.035;
        const a = ang + sway;
        const len = Math.max(210, anchor.rx * (1.58 + (i % 2) * 0.28));
        const wTop = (52 + i * 8) * (anchor.scale || 1);
        const ex = ox + Math.sin(a) * len;
        const ey = oy - Math.cos(a) * len;
        const grad = ctx.createLinearGradient(ox, oy, ex, ey);
        grad.addColorStop(0, `rgba(255, 234, 174, ${0.16 * openU})`);
        grad.addColorStop(0.52, `rgba(244, 188, 128, ${0.065 * openU})`);
        grad.addColorStop(1, "rgba(244, 188, 128, 0)");

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(ox - 16 * anchor.scale, oy);
        ctx.lineTo(ox + 16 * anchor.scale, oy);
        ctx.lineTo(ex + wTop, ey);
        ctx.lineTo(ex - wTop, ey);
        ctx.closePath();
        ctx.fill();
      });
      ctx.restore();
    }

    function drawAtmosphereParticles(ctx, dt, t, anchor) {
      const dustFade = clamp((t - 0.9) / 1.5, 0, 1);
      if (dustFade > 0.01) {
        dustMotes.forEach((m) => {
          m.x += (m.vx * dt) / Math.max(400, W);
          m.y += (m.vy * dt) / Math.max(400, H);
          if (m.y < 0.02) { m.y = 0.92; m.x = rand(0.14, 0.86); }
          if (m.x < 0.04) m.x = 0.96;
          if (m.x > 0.96) m.x = 0.04;

          const tw = 0.32 + 0.68 * Math.pow(Math.sin(t * m.speed + m.phase), 2);
          ctx.fillStyle = m.warm
            ? `rgba(255, 236, 188, ${tw * 0.58 * dustFade})`
            : `rgba(210, 230, 245, ${tw * 0.42 * dustFade})`;
          ctx.beginPath();
          ctx.arc(m.x * W, m.y * H, m.r, 0, TAU);
          ctx.fill();
        });
      }

      // Chỉ khi nắp rương mở mới có những cánh hoa hạnh nhân trắng ngà / phớt hồng bay nhẹ lên từ luồng sáng
      if (t < 11.82) return;
      const petalFade = clamp((t - 11.82) / 1.15, 0, 1);
      almondPetals.forEach((p) => {
        const sway = Math.sin(t * 1.2 + p.pitch) * 14;
        p.x += ((p.vx + sway) * dt) / Math.max(400, W);
        p.y += (p.vy * dt) / Math.max(400, H);
        p.rot += p.vrot * dt;
        p.pitch += p.vpitch * dt;

        if (p.y < 0.02) {
          p.y = clamp(anchor.cy / H + rand(-0.05, 0.04), 0.16, 0.72);
          p.x = clamp(anchor.cx / W + rand(-0.14, 0.14), 0.1, 0.9);
        }

        const px = p.x * W;
        const py = p.y * H;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(p.rot);
        const foreshorten = 0.35 + 0.65 * Math.abs(Math.cos(p.pitch));
        ctx.scale(1, foreshorten);
        ctx.globalAlpha = p.alpha * petalFade * 0.86;

        const s = p.size;
        const grad = ctx.createRadialGradient(-s * 0.2, 0, 0.5, 0, 0, s);
        if (p.blush) {
          grad.addColorStop(0, "#fff5f7");
          grad.addColorStop(0.65, "#f2ccd4");
          grad.addColorStop(1, "#d99ea9");
        } else {
          grad.addColorStop(0, "#fffcf2");
          grad.addColorStop(0.65, "#f2ead8");
          grad.addColorStop(1, "#d8dfda");
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(-s * 0.85, 0);
        ctx.bezierCurveTo(-s * 0.35, -s * 0.72, s * 0.65, -s * 0.56, s * 0.9, 0);
        ctx.bezierCurveTo(s * 0.65, s * 0.56, -s * 0.35, s * 0.72, -s * 0.85, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      });
    }

    function drawCanvasStage(now, dt, macroFocus = 0) {
      lastDrawNow = now;
      const t = (now - startTime) / 1000;

      ctxBack.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctxBack.clearRect(0, 0, W, H);
      ctxFront.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctxFront.clearRect(0, 0, W, H);

      const anchor = getChestAnchorOnScreen();

      drawStageSpotlight(ctxBack, t, anchor, macroFocus);
      drawOrganicDissolveHalo(ctxFront, t);
      drawDissolvingPages(ctxFront, t);
      drawDissolveEmbers(ctxFront, dt, t, anchor);
      drawRimTraceSparks(ctxFront, t, anchor);
      drawVolumetricChestRays(ctxFront, t, anchor);
      drawAtmosphereParticles(ctxFront, dt, t, anchor);
    }

    syncSize(false);

    function finishToEpilogue(playChord = true) {
      if (epilogueFired || destroyed) return;
      epilogueFired = true;
      setSkip?.(null);
      setCaption("");

      bookEmbers = [];
      activeDissolveRing = null;
      activeDissolveP = 1;

      scene.classList.add("is-letterboxed", "is-chest-visible", "is-pressing-latch", "is-unlocked", "is-chest-open", "is-epilogue");
      if (backdropEl) backdropEl.style.opacity = "1";
      if (rimTraceEl) rimTraceEl.style.opacity = "0";
      if (haspGlintEl) haspGlintEl.style.opacity = "0";
      if (shadowGroupEl) shadowGroupEl.style.opacity = "";
      if (baseEl) baseEl.style.opacity = "";
      if (lidEl) lidEl.style.opacity = "";
      if (padlockEl) padlockEl.style.opacity = "";
      padlockEl.classList.add("is-unlocked");
      lidEl.classList.add("is-open");
      if (pendulumEl) pendulumEl.setAttribute("transform", "rotate(0 53 18)");
      if (lidSheenEl) lidSheenEl.style.opacity = "0";
      setSvgViewBox(EPILOGUE_VIEW);
      stageWrap.style.opacity = "1";
      stageWrap.style.filter = "";
      stageWrap.style.transform = "translate3d(0, 0, 0)";

      targetDigits.forEach((digit, idx) => {
        dialState[idx].locked = true;
        dialState[idx].pos = 20 + digit;
        applyDialTransform(idx, 20 + digit);
      });
      lockedCount = targetDigits.length;

      if (!dissolveCompleteFired) {
        dissolveCompleteFired = true;
      }
      onBookDissolve?.();
      if (playChord) SFX.finaleChord();
      cardEl.classList.add("is-shown");
    }

    function skipToEpilogue() {
      startTime = performance.now() - 13500;
      finishToEpilogue(true);
    }

    function restartClimaxSequence() {
      if (destroyed) return;
      letterboxFired = false;
      dissolveCompleteFired = false;
      chestRevealFired = false;
      padlockSettleFired = false;
      latchPressFired = false;
      shacklePopFired = false;
      epilogueFired = false;
      pendAngle = 0;
      pendVel = 0;
      lockedCount = 0;
      smoothPunch = 0;
      shackleRecoil = 0;
      bookEmbers = [];
      emberSpawnAccum = 0;
      activeDissolveRing = null;
      activeDissolveP = 0;
      cachedBookRect = null;

      cardEl.classList.remove("is-shown");
      scene.classList.remove("is-chest-open", "is-unlocked", "is-pressing-latch", "is-epilogue", "is-chest-visible", "is-letterboxed");
      if (backdropEl) backdropEl.style.opacity = "0";
      if (rimTraceEl) rimTraceEl.style.opacity = "0";
      rimTracePaths.forEach((p) => { p.style.strokeDashoffset = "100"; });
      if (haspGlintEl) haspGlintEl.style.opacity = "0";
      if (shadowGroupEl) shadowGroupEl.style.opacity = "0";
      if (baseEl) baseEl.style.opacity = "0";
      if (lidEl) lidEl.style.opacity = "0";
      if (padlockEl) padlockEl.style.opacity = "0";
      padlockEl.classList.remove("is-unlocked");
      lidEl.classList.remove("is-open");
      setSvgViewBox(INTRO_VIEW);
      stageWrap.style.opacity = "0";

      targetDigits.forEach((digit, idx) => {
        dialState[idx].pos = 10;
        dialState[idx].lastInt = 10;
        dialState[idx].locked = false;
        dialState[idx].targetPos = 20 + digit;
        applyDialTransform(idx, 10);
      });

      onPrepareReplay?.();
      setSkip?.(skipToEpilogue);
      startTime = performance.now();
    }

    const onPointerMove = (e) => {
      if (!epilogueFired || destroyed) return;
      const r = scene.getBoundingClientRect();
      if (!r.width || !r.height) return;
      ptrTargetX = clamp(((e.clientX - r.left) / r.width - 0.5) * 2, -1, 1);
      ptrTargetY = clamp(((e.clientY - r.top) / r.height - 0.5) * 2, -1, 1);
    };
    const onPointerLeave = () => {
      ptrTargetX = 0;
      ptrTargetY = 0;
    };
    scene.addEventListener("pointermove", onPointerMove);
    scene.addEventListener("pointerleave", onPointerLeave);

    let prevFrame = performance.now();
    function tick(now) {
      if (destroyed) return;
      const dt = Math.min((now - prevFrame) / 1000, 0.05);
      prevFrame = now;
      const t = (now - startTime) / 1000;

      if (t >= 0.08 && !letterboxFired) {
        letterboxFired = true;
        scene.classList.add("is-letterboxed");
      }

      updateBookDissolve(t, dt);

      if (t >= 2.02 && !chestRevealFired) {
        chestRevealFired = true;
        scene.classList.add("is-chest-visible");
        SFX.chestReveal();
      }

      if (t >= 2.82 && !padlockSettleFired) {
        padlockSettleFired = true;
        pendVel += 8.5;
      }

      applyChestLayerReveal(t);
      const macroFocus = applyCameraChoreography(t, dt);

      if (t >= 6.9) updateDialWheels(t);

      // Dao động con lắc nhẹ có hồn ở ổ khóa hồng
      if (pendulumEl) {
        if (t >= 2.75 && t < 11.78) {
          const gentleAir = Math.sin(t * 1.45) * (1 - macroFocus * 0.65) * 0.9;
          const force = (-pendAngle + gentleAir) * 26;
          pendVel = (pendVel + force * dt) * Math.exp(-3.8 * dt);
          pendAngle += pendVel * dt;
          pendulumEl.setAttribute("transform", `rotate(${pendAngle.toFixed(2)} 53 18)`);
        } else if (t >= 11.78) {
          pendAngle *= Math.exp(-6 * dt);
          pendulumEl.setAttribute("transform", `rotate(${pendAngle.toFixed(2)} 53 18)`);
        }
      }

      if (t >= 10.60 && !latchPressFired) {
        latchPressFired = true;
        scene.classList.add("is-pressing-latch");
      }

      if (t >= 10.78 && !shacklePopFired) {
        shacklePopFired = true;
        shackleRecoil = 1.0;
        scene.classList.add("is-unlocked");
        padlockEl.classList.add("is-unlocked");
        pendVel -= 22;
        SFX.padlockOpen();
        const r = svgEl.getBoundingClientRect();
        FX.sparkBurst(r.left + r.width * 0.5, r.top + r.height * 0.42, 24);
      }

      if (t >= 11.78) {
        scene.classList.add("is-chest-open");
        lidEl.classList.add("is-open");
      }
      if (t >= 13.05 && !epilogueFired) {
        finishToEpilogue(true);
      }

      if (!epilogueFired) {
        if (t < 2.15) setCaption("Trang cuối khép lại — những dòng chữ khẽ tan thành bụi vàng bay lên...");
        else if (t < 5.2) setCaption("Ánh sáng hội tụ, phác nên dáng hình chiếc rương Hoa Hạnh Nhân...");
        else if (t < 6.9) setCaption("Ánh nhìn khẽ tiến lại gần ổ khóa hồng mang bí mật cuối cùng...");
        else if (t < 10.75) setCaption(`Từng vòng số khẽ xoay về đúng mật mã ${targetDigits.join(" · ")}...`);
        else setCaption("Lẫy khóa bật mở — ánh sáng dịu dàng tỏa ra từ lòng rương.");
      }

      drawCanvasStage(now, dt, macroFocus);
      rafId = requestAnimationFrame(tick);
    }

    const onResize = () => syncSize(true);
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(onResize) : null;
    if (ro) ro.observe(scene);
    window.addEventListener("resize", onResize);

    if (reduceMotion) {
      finishToEpilogue(false);
    } else {
      setSkip?.(skipToEpilogue);
      rafId = requestAnimationFrame(tick);
    }

    root.querySelector("#finale-replay-climax").addEventListener("click", restartClimaxSequence);
    root.querySelector("#finale-admire").addEventListener("click", () => {
      scene.classList.add("is-admiring");
      if (onAdmire) onAdmire(true);
    });
    root.querySelector("#finale-back-card").addEventListener("click", () => {
      scene.classList.remove("is-admiring");
      if (onAdmire) onAdmire(false);
    });
    root.querySelector("#finale-replay").addEventListener("click", () => {
      if (onReplay) onReplay();
    });

    return () => {
      destroyed = true;
      setSkip?.(null);
      if (rafId) cancelAnimationFrame(rafId);
      if (ro) ro.disconnect();
      scene.removeEventListener("pointermove", onPointerMove);
      scene.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("resize", onResize);
      root.innerHTML = "";
    };
  }

  return {
    mountFilm,
    mountJake,
    mountPuzzle3D,
    mountFinale,
  };
})();
