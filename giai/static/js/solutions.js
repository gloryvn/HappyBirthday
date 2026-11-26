/* ==========================================================================
   GIẢI — Hoạt cảnh hiển thị đáp án & hướng dẫn giải trực tiếp trên trang sách
   Hiện hỗ trợ:
   - Chương 1 (1. Ngày Sinh Nhật): HAPPY BIRTHDAY TO YOU -> 4384 -> 84 -> 756 -> 1512
   ========================================================================== */
window.GiaiSolutions = (() => {
  "use strict";

  const SFX = window.GiaiSound;
  const FX = window.GiaiFX;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  function letterValue(ch) {
    const n = ch.charCodeAt(0) - 64; // A=1..Z=26
    return n * (n - 1);
  }

  // Ba hàng cân đối trên mặt trang A5: HAPPY / BIRTHDAY / TO  YOU
  const CH1_ROWS = [
    ["H", "A", "P", "P", "Y"],
    ["B", "I", "R", "T", "H", "D", "A", "Y"],
    ["T", "O", " ", "Y", "O", "U"],
  ];

  const BIRTHDAY = { day: 15, month: 12, year: 2009 };

  function playChapter1(pageEl) {
    const pg = pageEl && pageEl.querySelector(".pg");
    if (!pg) {
      return { done: Promise.resolve(), skipToEnd() {}, destroy() {} };
    }

    // Dọn lớp lời giải cũ nếu đang xem lại
    const old = pg.querySelector(".sol-layer");
    if (old) old.remove();

    pg.classList.remove("is-fading", "is-peeking");
    pg.classList.add("is-solving");

    const daySum = BIRTHDAY.day + BIRTHDAY.month;        // 15 + 12 = 27
    const dayDiff = BIRTHDAY.day - BIRTHDAY.month;       // 15 - 12 = 3
    const monthLast = BIRTHDAY.month % 10;               // 2
    const monthLead = Math.floor(BIRTHDAY.month / 10);   // 1

    const layer = document.createElement("div");
    layer.className = "sol-layer";
    layer.innerHTML = `
      <div class="sol-ch1">
        <div class="sol-banner" data-el="banner">
          <p class="sol-banner__eyebrow">✦ Lời giải · Ngày Sinh Nhật ✦</p>
          <p class="sol-banner__rule">Quy ước: vị trí <b>n</b> → <b>n × (n − 1)</b> (A=0, B=2, …, Z=650)</p>
        </div>

        <div class="sol-phrase" aria-label="HAPPY BIRTHDAY TO YOU">
          ${CH1_ROWS.map((row, ri) => `
            <div class="sol-row ${ri === 2 ? "sol-row--gap" : ""}">
              ${row.map((ch) => {
                if (ch === " ") return `<span class="sol-spacer" aria-hidden="true"></span>`;
                const val = letterValue(ch);
                return `
                  <span class="sol-tile" data-ch="${ch}" data-val="${val}">
                    <span class="sol-letter">${ch}</span>
                    <span class="sol-val">${val}</span>
                  </span>
                `;
              }).join("")}
            </div>
          `).join("")}
        </div>

        <div class="sol-divider" data-el="divider" aria-hidden="true"></div>

        <div class="sol-sum-wrap" data-el="sumWrap">
          <div class="sol-sum-line">
            <span>Tổng các giá trị =</span>
            <span class="sol-sum-num" data-el="sumNum">0</span>
          </div>
          <p class="sol-subnote" data-el="keepNote">Giữ lại hai chữ số cuối cùng → <b class="sol-hi">84</b></p>
        </div>

        <div class="sol-steps">
          <div class="sol-bday-pill" data-el="bday">
            <span>Ngày sinh:</span>
            <strong>${String(BIRTHDAY.day).padStart(2, "0")}/${String(BIRTHDAY.month).padStart(2, "0")}/${BIRTHDAY.year}</strong>
            <span>(ngày ${BIRTHDAY.day} · tháng ${BIRTHDAY.month})</span>
          </div>

          <div class="sol-eq-card" data-el="eq1">
            <div class="sol-eq-row">
              <span class="sol-part" data-el="eq1a">
                <b class="sol-hi">84</b>
                <span>×</span>
                <span class="sol-eq-frac"><span class="n">${BIRTHDAY.day} + ${BIRTHDAY.month}</span><span class="d">${BIRTHDAY.day} − ${BIRTHDAY.month}</span></span>
              </span>
              <span class="sol-part" data-el="eq1b">
                <span>= 84 ×</span>
                <span class="sol-eq-frac"><span class="n">${daySum}</span><span class="d">${dayDiff}</span></span>
              </span>
              <span class="sol-part" data-el="eq1c">
                <span>=</span>
                <b class="sol-hi">756</b>
              </span>
            </div>
          </div>

          <div class="sol-eq-card" data-el="eq2">
            <div class="sol-eq-row">
              <span class="sol-part" data-el="eq2a">
                <span>Số cuối tháng</span>
                <span><span class="sol-dim">${monthLead}</span><span class="sol-month-digit">${monthLast}</span></span>
                <span>:</span>
              </span>
              <span class="sol-part" data-el="eq2b">
                <span>756 × <b class="sol-hi">${monthLast}</b> =</span>
                <b class="sol-hi">1512</b>
              </span>
            </div>
          </div>
        </div>

        <div class="sol-final" data-el="final">
          <p class="sol-final__label">✦ Manh mối đầu tiên ✦</p>
          <p class="sol-final__code">1512</p>
          <p class="sol-final__note">Chính là ngày sinh nhật 15/12 của bạn!</p>
        </div>
      </div>
    `;
    pg.appendChild(layer);

    const q = (name) => layer.querySelector(`[data-el="${name}"]`);
    const tiles = Array.from(layer.querySelectorAll(".sol-tile"));
    const sumNumEl = q("sumNum");

    let cancelled = false;
    let skipped = false;

    function wait(ms) {
      if (reduceMotion || skipped || cancelled) return Promise.resolve();
      return new Promise((resolve) => {
        const start = performance.now();
        function check() {
          if (cancelled || skipped || performance.now() - start >= ms) { resolve(); return; }
          requestAnimationFrame(check);
        }
        requestAnimationFrame(check);
      });
    }

    function applyFinalState() {
      q("banner").classList.add("is-in");
      tiles.forEach((t) => {
        t.classList.remove("is-lit", "is-summing");
        t.classList.add("is-char", "is-val");
      });
      q("divider").classList.add("is-in");
      q("sumWrap").classList.add("is-in");
      sumNumEl.innerHTML = `<span class="sol-d-head">43</span><span class="sol-d-tail">84</span>`;
      sumNumEl.classList.add("is-split");
      q("keepNote").classList.add("is-in");
      q("bday").classList.add("is-in");
      ["eq1", "eq1a", "eq1b", "eq1c", "eq2", "eq2a", "eq2b", "final"].forEach((k) => {
        q(k).classList.add("is-in");
      });
    }

    const done = (async () => {
      if (reduceMotion) {
        applyFinalState();
        return;
      }

      // Nhịp 1: Tiêu đề lời giải & quy ước n × (n - 1)
      await wait(220);
      if (cancelled) return;
      q("banner").classList.add("is-in");
      await wait(450);

      // Nhịp 2: Dòng chữ lớn H A P P Y  B I R T H D A Y  T O  Y O U hiện dần từng chữ
      for (let i = 0; i < tiles.length; i++) {
        if (cancelled || skipped) break;
        tiles[i].classList.add("is-char");
        await wait(55);
      }
      await wait(360);

      // Nhịp 3: Con số quy ước tương ứng rơi xuống dưới từng chữ cái kèm nốt hộp nhạc
      for (let i = 0; i < tiles.length; i++) {
        if (cancelled || skipped) break;
        const tile = tiles[i];
        tile.classList.add("is-val", "is-lit");
        SFX.letterPop(i);
        await wait(115);
        tile.classList.remove("is-lit");
      }
      if (cancelled) return;
      if (skipped) { applyFinalState(); return; }

      await wait(340);

      // Nhịp 4: Đường kẻ ngang vẽ ra + hiệu ứng tính tổng dồn từng chữ cái (0 -> 4384)
      q("divider").classList.add("is-in");
      await wait(240);
      q("sumWrap").classList.add("is-in");
      await wait(220);

      let runningTotal = 0;
      for (let i = 0; i < tiles.length; i++) {
        if (cancelled || skipped) break;
        const tile = tiles[i];
        const v = Number(tile.dataset.val) || 0;
        runningTotal += v;
        tile.classList.add("is-summing");
        sumNumEl.textContent = String(runningTotal);
        if (v > 0) SFX.sumTick(i / tiles.length);
        await wait(105);
        tile.classList.remove("is-summing");
      }
      if (cancelled) return;
      if (skipped) { applyFinalState(); return; }

      // Chốt tổng 4384 -> tách giữ lại 2 chữ số cuối: 84
      SFX.stepChime(0);
      await wait(520);
      if (cancelled) return;
      if (skipped) { applyFinalState(); return; }

      sumNumEl.innerHTML = `<span class="sol-d-head">43</span><span class="sol-d-tail">84</span>`;
      await wait(40);
      sumNumEl.classList.add("is-split");
      q("keepNote").classList.add("is-in");
      SFX.stepChime(1);
      await wait(860);
      if (cancelled) return;
      if (skipped) { applyFinalState(); return; }

      // Nhịp 5: Áp dụng ngày sinh 15/12/2009 -> 84 × (15+12)/(15-12) = 84 × 27/3 = 756
      q("bday").classList.add("is-in");
      await wait(520);
      if (cancelled) return;
      if (skipped) { applyFinalState(); return; }

      q("eq1").classList.add("is-in");
      await wait(160);
      q("eq1a").classList.add("is-in");
      await wait(780);
      if (cancelled) return;
      if (skipped) { applyFinalState(); return; }

      q("eq1b").classList.add("is-in");
      SFX.keyTick();
      await wait(680);
      if (cancelled) return;
      if (skipped) { applyFinalState(); return; }

      q("eq1c").classList.add("is-in");
      SFX.stepChime(2);
      await wait(780);
      if (cancelled) return;
      if (skipped) { applyFinalState(); return; }

      // Nhịp 6: Nhân với chữ số cuối của tháng sinh (12 -> 2): 756 × 2 = 1512
      q("eq2").classList.add("is-in");
      await wait(160);
      q("eq2a").classList.add("is-in");
      await wait(620);
      if (cancelled) return;
      if (skipped) { applyFinalState(); return; }

      q("eq2b").classList.add("is-in");
      SFX.stepChime(3);
      await wait(580);
      if (cancelled) return;
      if (skipped) { applyFinalState(); return; }

      // Nhịp 7: Bừng sáng đáp án cuối cùng 1512 ngay trên trang sách kèm tia sáng vàng
      q("final").classList.add("is-in");
      SFX.clueReveal();
      const rect = pageEl.getBoundingClientRect();
      if (rect.width > 0) {
        FX.sparkBurst(rect.left + rect.width * 0.5, rect.top + rect.height * 0.78, 30);
      }
    })();

    return {
      done,
      skipToEnd() {
        skipped = true;
        applyFinalState();
      },
      destroy() {
        cancelled = true;
        layer.remove();
        pg.classList.remove("is-solving");
      },
    };
  }

  return {
    has(chapterId) {
      return chapterId === 1;
    },
    play(chapterId, pageEl) {
      if (chapterId === 1) return playChapter1(pageEl);
      return { done: Promise.resolve(), skipToEnd() {}, destroy() {} };
    },
  };
})();
