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
     CHƯƠNG 2: RẠP PHIM 35MM 5 MỐC THỜI GIAN & GIẢI MÃ CÔNG THỨC PU = 15129
     - Tối giản nút bấm: vuốt trái/phải để tiến lùi giữa 5 mốc ảnh và màn công thức PU
     - Chạm thẳng ảnh để tạm dừng/phát · Nút phát lại nằm tinh tế ở góc phải trên
     - Sắc màu sống động, quầng sáng theo tâm trạng từng ảnh & con số nhũ vàng chạy mượt
     ======================================================================== */
  function mountFilm(root, { onDone, setReplay }) {
    const MOODS = [
      "rgba(232, 168, 86, 0.28)",  // ① Rạp phim — vàng đèn chiếu
      "rgba(154, 214, 122, 0.24)", // ② Công viên Ánh Sáng — xanh nắng sớm
      "rgba(130, 186, 236, 0.24)", // ③ Vi vu Đà Lạt — xanh trời cao nguyên
      "rgba(246, 166, 126, 0.28)", // ④ Săn mây — cam hồng bình minh
      "rgba(248, 178, 88, 0.30)",  // ⑤ Dạo đêm — vàng ấm phố đêm
    ];

    const items = CFG.milestones.map((m, i) => ({
      ...m,
      parts: m.parts || [],
      sum: m.sum ?? (m.parts || []).reduce((a, b) => a + b, 0),
      mood: MOODS[i % MOODS.length],
      src: (ASSETS.memories && ASSETS.memories[i]) || "",
    }));

    const pad2 = (n) => String(n).padStart(2, "0");

    root.innerHTML = `
      <div class="scene-view film-scene is-act1" id="film-scene">
        <div class="film-aura" aria-hidden="true"></div>
        <div class="film-sprockets film-sprockets--top" aria-hidden="true"></div>
        <div class="film-sprockets film-sprockets--bottom" aria-hidden="true"></div>

        <header class="scene-head">
          <p class="scene-head__eyebrow" id="film-eyebrow">Chương hai · Ký ức Đà Lạt</p>
          <h2 class="scene-head__title" id="film-title">Dấu Vết Thời Gian</h2>
        </header>

        <!-- MÀN 1: 5 MỐC THỜI GIAN 35MM & CON SỐ TỔNG NHŨ VÀNG -->
        <div class="film-act" id="film-act1">
          <div class="film-stage">
            <div class="film-frame-wrap">
              <div class="film-frame" id="film-frame" role="button" tabindex="0" aria-label="Chạm để tạm dừng hoặc tiếp tục phát">
                <div class="film-window" id="film-window">
                  ${items.map((m, i) => `
                    <div class="film-slide" data-i="${i}">
                      <img src="${esc(m.src)}" alt="${esc(m.label)}" draggable="false" decoding="async">
                    </div>
                  `).join("")}
                  <div class="film-quartz" id="film-quartz" aria-hidden="true"></div>
                  <div class="film-leak" aria-hidden="true"></div>
                  <div class="film-pause-badge" id="film-pause-badge" aria-hidden="true"></div>
                </div>
                <span class="film-code">KODAK 5219 · 35MM</span>
                <span class="film-counter" id="film-counter">01 / 05</span>
              </div>
            </div>

            <div class="film-info" id="film-info">
              <div class="film-mark-row">
                <span class="film-mark" id="film-mark">①</span>
                <span class="film-note" id="film-note"></span>
              </div>
              <h3 class="film-label" id="film-label"></h3>
              <p class="film-excerpt" id="film-excerpt"></p>

              <div class="film-calc-card" aria-live="polite">
                <div class="film-calc-top">
                  <span class="film-time">
                    <span class="film-time__dot" aria-hidden="true"></span>
                    <span id="film-time-text"></span>
                  </span>
                </div>
                <div class="film-calc-body">
                  <div class="film-tokens" id="film-tokens"></div>
                  <div class="film-hero-sum">
                    <span class="film-hero-sum__eq">=</span>
                    <span class="film-hero-sum__val" id="film-hero-sum">0</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="film-strip" id="film-strip" role="tablist" aria-label="Năm mốc thời gian">
            ${items.map((m, i) => `
              <button class="strip-item" type="button" data-i="${i}" role="tab">
                <img class="strip-thumb" src="${esc(m.src)}" alt="" draggable="false">
                <span class="strip-meta">
                  <span class="strip-mark">${m.mark}</span>
                  <span class="strip-val" data-val-i="${i}">—</span>
                </span>
                <i class="strip-bar" aria-hidden="true"></i>
              </button>
            `).join("")}
          </div>
        </div>

        <!-- MÀN 2: 5 TẤM POLAROID HỘI TỤ & GIẢI BIỂU THỨC P, U -> PU = 15129 -->
        <div class="film-act" id="film-act2" hidden>
          <div class="pu-gallery" id="pu-gallery">
            ${items.map((m, i) => `
              <div class="pu-polaroid" data-pi="${i}">
                <img src="${esc(m.src)}" alt="${esc(m.label)}" draggable="false">
                <span class="pu-polaroid__cap">${m.mark} = ${m.sum}</span>
              </div>
            `).join("")}
          </div>

          <div class="pu-grid">
            <div class="pu-card" data-pu="cardP">
              <span class="pu-card__head">Biểu thức P · Triệt tiêu ① − ①</span>
              <div class="pu-eq">
                <b class="pu-hi">P =</b>
                <span class="pu-frac">
                  <span class="n">(<span class="pu-cancel" data-pu="c1">① + </span><b class="pu-hi">⑤</b><span class="pu-cancel" data-pu="c2"> − ①</span> + <b class="pu-hi">②</b>)²</span>
                  <span class="d">ngày sinh − tháng sinh</span>
                </span>
              </div>
              <div class="pu-eq">
                <span class="pu-part" data-pu="p1">
                  <span>=</span>
                  <span class="pu-frac">
                    <span class="n">(98 + 66)²</span>
                    <span class="d">15 − 12</span>
                  </span>
                </span>
                <span class="pu-part" data-pu="p2">
                  <span>=</span>
                  <span class="pu-frac">
                    <span class="n">164²</span>
                    <span class="d">3</span>
                  </span>
                </span>
                <span class="pu-part" data-pu="p3">
                  <span>=</span>
                  <span class="pu-frac">
                    <span class="n pu-hi">26896</span>
                    <span class="d pu-hi">3</span>
                  </span>
                </span>
              </div>
              <p class="pu-note" data-pu="pNote">① tự triệt tiêu · chỉ còn ② (66) và ⑤ (98)</p>
            </div>

            <div class="pu-card" data-pu="cardU">
              <span class="pu-card__head">Biểu thức U · Ngày sinh 15/12/2009</span>
              <div class="pu-eq">
                <b class="pu-hi">U =</b>
                <span class="pu-frac">
                  <span class="n">ngày sinh + tháng sinh</span>
                  <span class="d">số cuối ngày + số cuối tháng + số cuối năm</span>
                </span>
              </div>
              <div class="pu-eq">
                <span class="pu-part" data-pu="u1">
                  <span>=</span>
                  <span class="pu-frac">
                    <span class="n">15 + 12</span>
                    <span class="d"><span class="pu-digit">5</span> + <span class="pu-digit">2</span> + <span class="pu-digit">9</span></span>
                  </span>
                </span>
                <span class="pu-part" data-pu="u2">
                  <span>=</span>
                  <span class="pu-frac">
                    <span class="n pu-hi">27</span>
                    <span class="d pu-hi">16</span>
                  </span>
                </span>
              </div>
              <p class="pu-note" data-pu="uNote">1<b class="pu-hi">5</b> / 1<b class="pu-hi">2</b> / 200<b class="pu-hi">9</b> → số cuối: 5, 2 và 9</p>
            </div>
          </div>

          <div class="pu-final" data-pu="final">
            <div class="pu-eq">
              <span class="pu-part" data-pu="f1">
                <b class="pu-hi">PU = P × U =</b>
                <span class="pu-frac"><span class="n">26896</span><span class="d">3</span></span>
                <span>×</span>
                <span class="pu-frac"><span class="n">27</span><span class="d">16</span></span>
              </span>
              <span class="pu-part" data-pu="f2">
                <span>=</span>
                <b class="pu-hi">1681 × 9</b>
              </span>
            </div>
            <div class="pu-final__code-wrap">
              <span class="pu-final__label">✦ Con số manh mối PU ✦</span>
              <span class="pu-final__num" data-pu="fNum" aria-label="15129">
                ${"15129".split("").map((d) => `<span class="pu-final__d">${d}</span>`).join("")}
              </span>
            </div>
          </div>

          <div class="scene-footer">
            <button class="btn-gold btn-gold--sm" id="film-done" type="button">
              <span>Tiếp tục</span>
              <svg viewBox="0 0 24 24"><path d="M5 12h13M13 6.5 18.5 12 13 17.5"/></svg>
            </button>
          </div>
        </div>
      </div>
    `;

    const sceneEl = root.querySelector("#film-scene");
    const eyebrowEl = root.querySelector("#film-eyebrow");
    const titleEl = root.querySelector("#film-title");
    const act1El = root.querySelector("#film-act1");
    const act2El = root.querySelector("#film-act2");
    const frameEl = root.querySelector("#film-frame");
    const pauseBadge = root.querySelector("#film-pause-badge");
    const quartzEl = root.querySelector("#film-quartz");
    const slides = Array.from(root.querySelectorAll(".film-slide"));
    const stripItems = Array.from(root.querySelectorAll(".strip-item"));
    const infoEl = root.querySelector("#film-info");
    const markEl = root.querySelector("#film-mark");
    const noteEl = root.querySelector("#film-note");
    const labelEl = root.querySelector("#film-label");
    const timeEl = root.querySelector("#film-time-text");
    const excerptEl = root.querySelector("#film-excerpt");
    const tokensEl = root.querySelector("#film-tokens");
    const heroSumEl = root.querySelector("#film-hero-sum");
    const counterEl = root.querySelector("#film-counter");
    const polaroids = Array.from(root.querySelectorAll(".pu-polaroid"));
    const finalDigits = Array.from(root.querySelectorAll(".pu-final__d"));
    const pq = (k) => root.querySelector(`[data-pu="${k}"]`);

    let act = 1;
    let idx = 0;
    let paused = false;
    let destroyed = false;
    let slideGen = 0;
    let act2Gen = 0;
    let act2Done = false;
    let autoTimer = 0;
    let badgeTimer = 0;
    const SLIDE_MS = 5200;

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

    function markSumCollected(i) {
      const valEl = root.querySelector(`[data-val-i="${i}"]`);
      if (valEl) valEl.textContent = String(items[i].sum);
      if (stripItems[i]) stripItems[i].classList.add("is-done");
    }

    function flashPauseGlyph(isPaused) {
      pauseBadge.innerHTML = isPaused
        ? `<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>`
        : `<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5-11-6.5Z"/></svg>`;
      pauseBadge.classList.add("is-flash");
      clearTimeout(badgeTimer);
      badgeTimer = setTimeout(() => pauseBadge.classList.remove("is-flash"), 650);
    }

    /* Hoạt ảnh tách 5 số và chạy mượt con số tổng nhũ vàng cỡ lớn */
    async function animateMilestoneTokens(item, myGen, myIdx) {
      const alive = () => !destroyed && act === 1 && myGen === slideGen;
      tokensEl.innerHTML = item.parts
        .map((n, pi) => `<span class="ftok" data-ti="${pi}">${pad2(n)}</span>${pi < item.parts.length - 1 ? `<span class="fop" data-oi="${pi}">+</span>` : ""}`)
        .join("");

      const ftoks = Array.from(tokensEl.querySelectorAll(".ftok"));
      const fops = Array.from(tokensEl.querySelectorAll(".fop"));
      heroSumEl.classList.remove("is-in");
      heroSumEl.textContent = "0";

      if (reduceMotion) {
        ftoks.forEach((n) => n.classList.add("is-in"));
        fops.forEach((n) => n.classList.add("is-in"));
        heroSumEl.textContent = String(item.sum);
        heroSumEl.classList.add("is-in");
        markSumCollected(myIdx);
        return;
      }

      await waitFor(220, alive);
      if (!alive()) return;
      heroSumEl.classList.add("is-in");

      let acc = 0;
      for (let i = 0; i < ftoks.length; i++) {
        if (!alive()) return;
        ftoks[i].classList.add("is-in", "is-lit");
        if (fops[i]) fops[i].classList.add("is-in");
        acc += item.parts[i];
        heroSumEl.textContent = String(acc);
        SFX.letterPop(i + myIdx);
        await waitFor(230, alive);
        if (!alive()) return;
        ftoks[i].classList.remove("is-lit");
      }

      SFX.stepChime(myIdx % 4);
      markSumCollected(myIdx);
    }

    function scheduleNextSlide() {
      clearTimeout(autoTimer);
      if (paused || destroyed || act !== 1) return;
      autoTimer = setTimeout(() => {
        if (destroyed || act !== 1 || paused) return;
        if (idx < items.length - 1) showSlide(idx + 1, true);
        else enterAct2();
      }, SLIDE_MS);
    }

    function showSlide(nextIdx, playClick = false) {
      if (destroyed) return;
      idx = clamp(nextIdx, 0, items.length - 1);
      const item = items[idx];
      const myGen = ++slideGen;

      if (playClick) SFX.filmClick();
      sceneEl.style.setProperty("--mood", item.mood);
      frameEl.classList.toggle("is-alt", idx % 2 === 1);
      quartzEl.textContent = item.time.replace("–", " ");

      slides.forEach((s, i) => {
        s.classList.remove("is-current");
        if (i === idx) {
          void s.offsetWidth;
          s.classList.add("is-current");
        }
      });

      stripItems.forEach((t, i) => {
        t.classList.remove("is-active");
        t.setAttribute("aria-selected", String(i === idx));
        if (i === idx) {
          void t.offsetWidth;
          t.classList.add("is-active");
        }
      });

      counterEl.textContent = `${pad2(idx + 1)} / ${pad2(items.length)}`;
      infoEl.classList.add("is-switching");

      setTimeout(() => {
        if (destroyed || myGen !== slideGen) return;
        markEl.textContent = item.mark;
        noteEl.textContent = item.note;
        labelEl.textContent = item.label;
        timeEl.textContent = item.time;
        excerptEl.textContent = item.excerpt || "";
        infoEl.classList.remove("is-switching");
        animateMilestoneTokens(item, myGen, idx);
      }, 150);

      scheduleNextSlide();
    }

    /* ---------- MÀN 2: GIẢI BIỂU THỨC P, U VÀ P × U = 15129 ---------- */
    function resetAct2Visuals() {
      act2Done = false;
      polaroids.forEach((p) => p.classList.remove("is-dim", "is-glow", "is-cancel"));
      ["cardP", "cardU", "p1", "p2", "p3", "pNote", "u1", "u2", "uNote", "final", "f1", "f2"]
        .forEach((k) => { const n = pq(k); if (n) n.classList.remove("is-in"); });
      ["c1", "c2"].forEach((k) => { const n = pq(k); if (n) n.classList.remove("is-crossed"); });
      finalDigits.forEach((d) => d.classList.remove("is-in"));
    }

    async function runAct2Animation() {
      const myGen = ++act2Gen;
      const alive = () => !destroyed && act === 2 && myGen === act2Gen;
      resetAct2Visuals();

      if (reduceMotion) {
        polaroids.forEach((p, i) => {
          if (i === 1 || i === 4) p.classList.add("is-glow");
          else p.classList.add("is-dim");
        });
        ["c1", "c2"].forEach((k) => pq(k).classList.add("is-crossed"));
        ["cardP", "cardU", "p1", "p2", "p3", "pNote", "u1", "u2", "uNote", "final", "f1", "f2"]
          .forEach((k) => pq(k).classList.add("is-in"));
        finalDigits.forEach((d) => d.classList.add("is-in"));
        act2Done = true;
        return;
      }

      await waitFor(240, alive);
      if (!alive()) return;

      pq("cardP").classList.add("is-in");
      polaroids.forEach((p, i) => {
        if (i === 0 || i === 1 || i === 4) p.classList.add("is-glow");
        else p.classList.add("is-dim");
      });
      SFX.stepChime(0);
      await waitFor(680, alive);
      if (!alive()) return;

      pq("c1").classList.add("is-crossed");
      pq("c2").classList.add("is-crossed");
      polaroids[0].classList.remove("is-glow");
      polaroids[0].classList.add("is-cancel");
      pq("pNote").classList.add("is-in");
      SFX.keyTick();
      await waitFor(720, alive);
      if (!alive()) return;

      pq("p1").classList.add("is-in");
      await waitFor(600, alive);
      if (!alive()) return;
      pq("p2").classList.add("is-in");
      SFX.keyTick();
      await waitFor(560, alive);
      if (!alive()) return;
      pq("p3").classList.add("is-in");
      SFX.stepChime(1);
      await waitFor(700, alive);
      if (!alive()) return;

      pq("cardU").classList.add("is-in");
      SFX.stepChime(2);
      await waitFor(480, alive);
      if (!alive()) return;
      pq("uNote").classList.add("is-in");
      pq("u1").classList.add("is-in");
      await waitFor(620, alive);
      if (!alive()) return;
      pq("u2").classList.add("is-in");
      SFX.stepChime(3);
      await waitFor(680, alive);
      if (!alive()) return;

      pq("final").classList.add("is-in");
      await waitFor(220, alive);
      if (!alive()) return;
      pq("f1").classList.add("is-in");
      await waitFor(680, alive);
      if (!alive()) return;
      pq("f2").classList.add("is-in");
      SFX.keyTick();
      await waitFor(520, alive);
      if (!alive()) return;

      // Từng chữ số của 15129 sáng bừng nhũ vàng lần lượt
      for (let i = 0; i < finalDigits.length; i++) {
        if (!alive()) return;
        finalDigits[i].classList.add("is-in");
        SFX.letterPop(i + 2);
        await waitFor(110, alive);
      }
      if (!alive()) return;

      SFX.clueReveal();
      act2Done = true;
      const r = pq("fNum").getBoundingClientRect();
      if (r.width > 0) FX.sparkBurst(r.left + r.width / 2, r.top + r.height / 2, 42);
    }

    function enterAct2() {
      if (destroyed || act === 2) return;
      clearTimeout(autoTimer);
      items.forEach((_, i) => markSumCollected(i));
      act = 2;
      sceneEl.classList.remove("is-act1");
      sceneEl.classList.add("is-act2");
      sceneEl.style.setProperty("--mood", "rgba(238, 186, 98, 0.26)");
      eyebrowEl.textContent = "Chương hai · Liên kết năm dấu vết";
      titleEl.textContent = "Giải mã biểu thức PU";
      act1El.hidden = true;
      act2El.hidden = false;
      if (setReplay) setReplay(() => runAct2Animation(), "Phát lại phép tính");
      SFX.pageTurn();
      runAct2Animation();
    }

    function enterAct1(startIdx = 0) {
      if (destroyed) return;
      ++act2Gen;
      act = 1;
      paused = false;
      sceneEl.classList.remove("is-act2", "is-paused");
      sceneEl.classList.add("is-act1");
      eyebrowEl.textContent = "Chương hai · Ký ức Đà Lạt";
      titleEl.textContent = "Dấu Vết Thời Gian";
      act2El.hidden = true;
      act1El.hidden = false;
      if (setReplay) setReplay(() => showSlide(0, true), "Xem lại từ mốc đầu");
      showSlide(startIdx, true);
    }

    /* Tiến / lùi tự nhiên bằng thao tác vuốt ngang (chuột & cảm ứng) hoặc phím mũi tên */
    function stepForward() {
      if (act === 1) {
        if (idx < items.length - 1) showSlide(idx + 1, true);
        else enterAct2();
      } else if (act2Done) {
        SFX.pageTurn();
        if (onDone) onDone();
      }
    }

    function stepBackward() {
      if (act === 2) {
        enterAct1(items.length - 1);
      } else if (idx > 0) {
        showSlide(idx - 1, true);
      }
    }

    let swipe = null;
    sceneEl.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      swipe = { id: e.pointerId, sx: e.clientX, sy: e.clientY };
    });

    sceneEl.addEventListener("pointerup", (e) => {
      if (!swipe || e.pointerId !== swipe.id) return;
      const dx = e.clientX - swipe.sx;
      const dy = e.clientY - swipe.sy;
      swipe = null;
      if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        if (dx < 0) stepForward();
        else stepBackward();
        return;
      }
      // Chạm nhẹ trực tiếp vào khung ảnh -> tạm dừng / phát tiếp tinh tế
      if (act === 1 && Math.hypot(dx, dy) < 10 && e.target.closest("#film-frame")) {
        paused = !paused;
        sceneEl.classList.toggle("is-paused", paused);
        flashPauseGlyph(paused);
        if (paused) clearTimeout(autoTimer);
        else scheduleNextSlide();
      }
    });

    const onKey = (e) => {
      if (e.key === "ArrowRight") stepForward();
      else if (e.key === "ArrowLeft") stepBackward();
    };
    window.addEventListener("keydown", onKey);

    stripItems.forEach((t) => t.addEventListener("click", () => showSlide(Number(t.dataset.i), true)));
    root.querySelector("#film-done").addEventListener("click", () => {
      SFX.pageTurn();
      if (onDone) onDone();
    });

    if (setReplay) setReplay(() => showSlide(0, true), "Xem lại từ mốc đầu");
    showSlide(0, false);

    return () => {
      destroyed = true;
      ++slideGen;
      ++act2Gen;
      clearTimeout(autoTimer);
      clearTimeout(badgeTimer);
      window.removeEventListener("keydown", onKey);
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
          <p class="scene-head__eyebrow">Chương ba · Bí mật sau lưng Jake</p>
          <h2 class="scene-head__title">Jake · Photocard 3D</h2>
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

        <p class="jake-toast" id="jake-toast" role="status" aria-live="polite"></p>

        <div class="scene-footer">
          <button class="pill-btn" id="jc-flip" type="button">
            <svg viewBox="0 0 24 24"><path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/></svg>
            <span>Lật mặt sau</span>
          </button>
          <button class="pill-btn" id="jc-motion" type="button" aria-pressed="false">
            <svg viewBox="0 0 24 24"><rect x="8" y="4" width="8" height="16" rx="2"/><path d="M4 9.5v5M20 9.5v5"/></svg>
            <span>Cảm biến</span>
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
    const toast = root.querySelector("#jake-toast");
    const motionBtn = root.querySelector("#jc-motion");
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
      motionOn: false,
      gyro: { x: 0, y: 0 },
      idle: 1,
    };

    let toastTimer = 0;
    function notify(msg) {
      toast.textContent = msg;
      toast.classList.add("is-visible");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2600);
    }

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
      gyroBase = null;
    }

    // Gyroscope (cảm biến nghiêng điện thoại)
    let gyroBase = null;
    let gyroGot = false;
    let gyroWait = 0;

    function onOrient(e) {
      if (e.beta == null || e.gamma == null) return;
      gyroGot = true;
      if (!gyroBase) gyroBase = { b: e.beta, g: e.gamma };
      const db = wrap180(e.beta - gyroBase.b);
      const dg = wrap180(e.gamma - gyroBase.g);
      st.gyro.x = clamp(db / 35, -1, 1) * 24;
      st.gyro.y = clamp(-dg / 35, -1, 1) * 24;
    }

    function stopMotion() {
      window.removeEventListener("deviceorientation", onOrient);
      clearTimeout(gyroWait);
      st.motionOn = false;
      st.gyro.x = st.gyro.y = 0;
      gyroBase = null;
      motionBtn.setAttribute("aria-pressed", "false");
    }

    async function toggleMotion() {
      if (st.motionOn) {
        stopMotion();
        notify("Đã tắt cảm biến nghiêng");
        return;
      }
      if (!("DeviceOrientationEvent" in window)) {
        notify("Thiết bị này không hỗ trợ cảm biến — bạn vẫn có thể kéo xoay 3D.");
        return;
      }
      if (typeof DeviceOrientationEvent.requestPermission === "function") {
        try {
          const res = await DeviceOrientationEvent.requestPermission();
          if (res !== "granted") { notify("Chưa được cấp quyền cảm biến."); return; }
        } catch (_) { notify("Chưa được cấp quyền cảm biến."); return; }
      }
      gyroGot = false;
      gyroBase = null;
      window.addEventListener("deviceorientation", onOrient);
      st.motionOn = true;
      motionBtn.setAttribute("aria-pressed", "true");
      gyroWait = setTimeout(() => {
        if (!gyroGot && st.motionOn) {
          stopMotion();
          notify("Không nhận được dữ liệu cảm biến (cần điện thoại và HTTPS).");
        }
      }, 1500);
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
    motionBtn.addEventListener("click", toggleMotion);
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
      if (!st.dragging) {
        if (st.motionOn) { tx = st.gyro.x; ty = st.gyro.y; }
        else if (st.hover) { tx = -st.pointer.y * 13; ty = st.pointer.x * 13; }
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
      clearTimeout(toastTimer);
      stopMotion();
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
          <p class="scene-head__eyebrow">Chương bốn · 80 mảnh ghép 3D</p>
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
              <span class="pz-back__orn" aria-hidden="true">✦</span>
              <p class="pz-back__q">${esc(question)}</p>
              <p class="pz-back__sub">Chúc bạn tuổi mới Mã đáo thành công nhé!</p>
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
     CHƯƠNG 5: KẾT THÚC HÀNH TRÌNH & CON SỐ MỞ KHÓA CHIẾC RƯƠNG (333)
     ======================================================================== */
  function mountFinale(root, { code, onReplay, onAdmire }) {
    const f = CFG.finale;
    const digits = String(code || "333").split("");

    root.innerHTML = `
      <div class="scene-view finale-scene" id="finale-scene">
        <div class="finale-card" id="finale-card">
          <p class="finale-eyebrow">${esc(f.eyebrow)}</p>
          <h2 class="finale-title">${esc(f.title)}</h2>
          <p class="finale-msg">${esc(f.message)}</p>

          <div class="chest-lock" aria-label="${esc(f.codeLabel)}: ${esc(digits.join(""))}">
            <p class="chest-lock__label">${esc(f.codeLabel)}</p>
            <div class="chest-dials">
              ${digits.map((_, i) => `<span class="chest-dial" data-i="${i}">0</span>`).join("")}
            </div>
          </div>

          <p class="finale-quote">${esc(f.quote)}</p>

          <div class="scene-footer">
            <button class="pill-btn" id="finale-admire" type="button">Ngắm bìa sau</button>
            <button class="btn-gold btn-gold--sm" id="finale-replay" type="button">
              <span>Xem lại hành trình</span>
            </button>
          </div>
        </div>

        <div class="finale-admire-bar">
          <button class="pill-btn" id="finale-back-card" type="button">Hiện lại mã rương</button>
        </div>
      </div>
    `;

    const scene = root.querySelector("#finale-scene");
    const card = root.querySelector("#finale-card");
    const dials = Array.from(root.querySelectorAll(".chest-dial"));

    let timers = [];
    let destroyed = false;

    timers.push(setTimeout(() => {
      if (destroyed) return;
      card.classList.add("is-shown");

      // Cuộn từng vòng số ổ khóa đồng cổ rồi khóa vào đúng 3 · 3 · 3
      dials.forEach((dial, idx) => {
        const stopAt = 750 + idx * 580;
        const start = performance.now();
        let tickCount = 0;

        function spin() {
          if (destroyed) return;
          const el = performance.now() - start;
          if (el < stopAt) {
            dial.textContent = String((tickCount++) % 10);
            if (tickCount % 2 === 0) SFX.dialTick();
            timers.push(setTimeout(spin, 58 + (el / stopAt) * 55));
          } else {
            dial.textContent = digits[idx];
            dial.classList.add("is-locked");
            SFX.dialLock(idx);
            if (idx === dials.length - 1) {
              SFX.finaleChord();
              const r = dial.getBoundingClientRect();
              FX.sparkBurst(r.left + r.width / 2, r.top + r.height / 2, 58);
            }
          }
        }
        timers.push(setTimeout(spin, 260 + idx * 140));
      });
    }, 180));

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
      timers.forEach(clearTimeout);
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
