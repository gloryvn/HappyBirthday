/* Chuỗi kỷ niệm tự chạy + lời chúc gõ chữ — nạp sau upgrade.js
   (xóa file này + memories.css để quay về bản cũ)

   1) Khi cuộn tới "Memories": trang tự chạy — một sợi dây kỷ niệm được vẽ dần,
      camera đi theo đầu sợi dây, từng ảnh lần lượt rơi xuống và được kẹp lên dây.
      Xong thì cuộn mượt về ảnh đầu tiên để người xem tự lướt khám phá tiếp.
   2) Khi cuộn tới "Birthday Wishes": các lời chúc hiện ra bằng hiệu ứng gõ chữ
      (chạm vào lá thư để hiện hết ngay). */
(() => {
  const s3 = $('#s3'), gal = $('#gallery'), galSec = $('#gal');
  if (!s3 || !gal) return;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NS = 'http://www.w3.org/2000/svg';
  const RAD = Math.PI / 180;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const easeIO = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const easeDraw = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const mk = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; };
  const HEART = 'M0 5C-1 4-6 1-6-2.2C-6-4.6-4.2-6-2.6-6C-1.4-6-.5-5.3 0-4.4C.5-5.3 1.4-6 2.6-6C4.2-6 6-4.6 6-2.2C6 1 1 4 0 5Z';

  /* ---------- Thời gian theo khung hình (tự tạm dừng khi ẩn tab) ---------- */
  let token = 0;
  const frame = () => new Promise(r => requestAnimationFrame(r));
  async function tween(ms, fn, my) {
    let t = 0, last = performance.now();
    while (t < ms) {
      const now = await frame();
      if (my !== token) return false;
      t += Math.min(50, Math.max(0, now - last)); last = now;
      fn(Math.min(1, t / ms));
    }
    return true;
  }
  const sleep = (ms, my) => tween(ms, () => {}, my);

  /* ======================================================================
     PHẦN 1 — Dây kỷ niệm tự chạy
     ====================================================================== */
  let pols = [], segs = [], svg = null, grad = null, spark = null, startDot = null, endHeart = null;
  let G = null;                 // hình học: vị trí kẹp / đáy / tâm của từng ảnh
  let state = 'idle';           // idle | armed | playing | done
  let playing = false;
  let focused = null, focusRaf = 0;

  const skipBtn = mk('button', '', document.body);
  skipBtn.id = 'memSkip'; skipBtn.type = 'button'; skipBtn.textContent = 'Bỏ qua ›';
  skipBtn.setAttribute('aria-label', 'Bỏ qua hiệu ứng tự chạy');
  const hint = mk('div', '', document.body);
  hint.id = 'memHint'; hint.textContent = 'Lướt xuống để khám phá từng kỷ niệm nhé ✨';
  hint.setAttribute('role', 'status');
  let hintTimer = 0;

  /* ----- Dựng sợi dây SVG + kẹp ảnh (gọi sau Gallery.build) ----- */
  function setup() {
    if (svg) svg.remove();
    pols = [...gal.querySelectorAll('.pol')];
    if (!pols.length) return;
    gal.classList.add('mem-auto');
    pols.forEach(f => {
      if (!f.querySelector('.mem-pin')) { const p = mk('i', 'mem-pin', f); p.innerHTML = '<b>♥</b>'; p.setAttribute('aria-hidden', 'true'); }
      f.classList.remove('mem-on', 'mem-drop', 'mem-focus');
    });
    focused = null;

    svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'mem-string');
    svg.setAttribute('aria-hidden', 'true');
    let html =
      '<defs>' +
      '<linearGradient id="memGrad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1000">' +
      '<stop offset="0" stop-color="#e6c27a"/><stop offset=".3" stop-color="#d6264f"/>' +
      '<stop offset=".6" stop-color="#ff8fab"/><stop offset="1" stop-color="#d6264f"/></linearGradient>' +
      '<radialGradient id="memSparkGrad"><stop offset="0" stop-color="#fff6c9" stop-opacity="1"/>' +
      '<stop offset=".45" stop-color="#ffd84d" stop-opacity=".55"/><stop offset="1" stop-color="#ff8fab" stop-opacity="0"/></radialGradient>' +
      '</defs>';
    for (let i = 0; i <= pols.length; i++) {
      html += '<g class="mem-seg"><path class="mem-glow"/><path class="mem-line"/></g>' +
              '<g class="mem-bead-pos"><path class="mem-bead" d="' + HEART + '"/></g>';
    }
    html += '<g class="mem-start-pos"><circle class="mem-start" r="5.5"/></g>' +
            '<g class="mem-end-pos"><path class="mem-end" d="' + HEART + '" transform="scale(2.1)"/></g>' +
            '<g class="mem-spark"><circle r="13" fill="url(#memSparkGrad)"/><circle r="3.2" fill="#fff"/></g>';
    svg.innerHTML = html;
    gal.appendChild(svg);   // thêm ở cuối để không làm lệch :nth-child của ảnh

    grad = svg.querySelector('#memGrad');
    spark = svg.querySelector('.mem-spark');
    startDot = svg.querySelector('.mem-start');
    endHeart = svg.querySelector('.mem-end');
    const segEls = svg.querySelectorAll('.mem-seg'), beadEls = svg.querySelectorAll('.mem-bead-pos');
    segs = [...segEls].map((g, i) => ({
      g, glow: g.querySelector('.mem-glow'), line: g.querySelector('.mem-line'),
      beadPos: beadEls[i], bead: beadEls[i].querySelector('.mem-bead'), len: 0, p: 0
    }));

    layout();
    if (reduce) { revealAll(false); state = 'done'; }
    else state = 'armed';
  }

  /* ----- Đo vị trí ảnh (bỏ qua transform đang chạy) & vẽ lại đường cong ----- */
  function measure() {
    const W = gal.clientWidth, H = gal.clientHeight;
    const pins = [], bottoms = [], centers = [];
    pols.forEach(f => {
      const cs = getComputedStyle(f);
      const w = f.offsetWidth, h = f.offsetHeight;
      const tr = (cs.translate || '').trim().split(/\s+/);
      const px = v => !v || v === 'none' ? 0 : v.endsWith('%') ? parseFloat(v) / 100 * w : parseFloat(v) || 0;
      const tx = px(tr[0]), ty = tr[1] ? (tr[1].endsWith('%') ? parseFloat(tr[1]) / 100 * h : parseFloat(tr[1]) || 0) : 0;
      const a = (parseFloat(cs.rotate) || 0) * RAD;
      const cx = f.offsetLeft + w / 2 + tx, cy = f.offsetTop + h / 2 + ty;
      pins.push({ x: cx + Math.sin(a) * h / 2, y: cy - Math.cos(a) * h / 2 });
      bottoms.push({ x: cx - Math.sin(a) * h / 2, y: cy + Math.cos(a) * h / 2 });
      centers.push({ x: cx, y: cy, h });
    });
    return { W, H, pins, bottoms, centers, S: { x: W / 2, y: 12 }, E: { x: W / 2, y: H - 30 } };
  }

  function applySeg(s) {
    const off = s.len * (1 - s.p);
    s.glow.style.strokeDashoffset = s.line.style.strokeDashoffset = off;
    s.g.classList.toggle('on', s.p > 0.001);
  }

  function layout() {
    if (!svg || !pols.length) return;
    G = measure();
    const { W, H } = G;
    if (!W || !H) return;
    svg.setAttribute('width', W); svg.setAttribute('height', H);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    grad.setAttribute('y2', H);
    const n = pols.length;
    const ends = [[G.S, G.pins[0]]];
    for (let i = 1; i < n; i++) ends.push([G.bottoms[i - 1], G.pins[i]]);
    ends.push([G.bottoms[n - 1], G.E]);
    const swing = Math.min(W * .22, 120);
    ends.forEach(([A, B], i) => {
      const s = segs[i];
      const dy = B.y - A.y, dir = i % 2 ? 1 : -1, sw = swing * (i === 0 || i === n ? .55 : 1);
      const c1x = clamp(A.x + dir * sw, 14, W - 14), c2x = clamp(B.x + dir * sw, 14, W - 14);
      const d = `M${A.x.toFixed(1)} ${A.y.toFixed(1)}C${c1x.toFixed(1)} ${(A.y + dy * .55).toFixed(1)} ${c2x.toFixed(1)} ${(B.y - dy * .5).toFixed(1)} ${B.x.toFixed(1)} ${B.y.toFixed(1)}`;
      s.line.setAttribute('d', d); s.glow.setAttribute('d', d);
      s.len = s.line.getTotalLength() || 1;
      const da = `${s.len} ${s.len}`;
      s.line.style.strokeDasharray = s.glow.style.strokeDasharray = da;
      applySeg(s);
      const mid = s.line.getPointAtLength(s.len * .5);
      s.beadPos.setAttribute('transform', `translate(${mid.x.toFixed(1)} ${mid.y.toFixed(1)})`);
    });
    svg.querySelector('.mem-start-pos').setAttribute('transform', `translate(${G.S.x} ${G.S.y})`);
    svg.querySelector('.mem-end-pos').setAttribute('transform', `translate(${G.E.x} ${G.E.y})`);
  }

  let layoutRaf = 0;
  const relayout = () => { if (layoutRaf) return; layoutRaf = requestAnimationFrame(() => { layoutRaf = 0; layout(); }); };
  new ResizeObserver(relayout).observe(gal);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);

  /* ----- Tọa độ trong vùng cuộn #s3 ----- */
  const topIn = el => el.getBoundingClientRect().top - s3.getBoundingClientRect().top + s3.scrollTop;
  const maxScroll = () => Math.max(0, s3.scrollHeight - s3.clientHeight);
  const toViewport = p => { const r = gal.getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; };
  function photoView(i) {
    const ch = s3.clientHeight, gt = topIn(gal), c = G.centers[i];
    let y = gt + c.y - ch / 2;
    const pinTop = gt + G.pins[i].y - 64;     // ảnh cao hơn màn hình: ưu tiên thấy kẹp + phần trên
    if (y > pinTop) y = pinTop;
    return y;
  }
  function firstView() {
    let y = photoView(0);
    const head = topIn(galSec) + 6, bottom = topIn(gal) + G.bottoms[0].y + 40;
    if (bottom - head <= s3.clientHeight) y = Math.min(y, head);   // vừa thấy tiêu đề "Memories" + ảnh đầu
    return clamp(y, 0, maxScroll());
  }

  /* ----- Camera: bám mượt theo mục tiêu ----- */
  const cam = { cur: 0, y: 0, raf: 0, last: 0, k: 3.4 };
  function camTick(now) {
    const dt = Math.min(.05, Math.max(0, now - cam.last) / 1000); cam.last = now;
    const y = clamp(cam.y, 0, maxScroll());
    cam.cur += (y - cam.cur) * (1 - Math.exp(-cam.k * dt));
    s3.scrollTop = cam.cur;
    cam.raf = requestAnimationFrame(camTick);
  }
  function camStart() { cam.cur = cam.y = s3.scrollTop; cam.last = performance.now(); cancelAnimationFrame(cam.raf); cam.raf = requestAnimationFrame(camTick); }
  function camStop() { cancelAnimationFrame(cam.raf); cam.raf = 0; }

  /* ----- Các bước của màn trình diễn ----- */
  let dustT = 0;
  function drawSeg(i, ms, my) {
    const s = segs[i];
    spark.classList.add('on');
    return tween(ms, p => {
      s.p = easeDraw(p); applySeg(s);
      const pt = s.line.getPointAtLength(s.len * s.p);
      spark.setAttribute('transform', `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`);
      cam.y = topIn(gal) + pt.y - s3.clientHeight * .42;
      const now = performance.now();
      if (now - dustT > 70) { dustT = now; const v = toViewport(pt); FX.burst(v.x, v.y, 1, 's', 1.3); }
    }, my);
  }

  function popPhoto(i, delay = 0, fx = true) {
    const f = pols[i];
    if (!f || f.classList.contains('mem-on')) return;
    f.style.animationDelay = delay ? delay + 'ms' : '';
    f.classList.add('mem-on', 'mem-drop', 'in');
    if (segs[i]) segs[i].bead.classList.add('on');
    if (fx && G) {
      const v = toViewport(G.pins[i]);
      FX.burst(v.x, v.y, 16, 's', 4);
      FX.burst(v.x, v.y, 5, 'h', 3);
      if (typeof Sound !== 'undefined') Sound.blip(i);
    }
  }
  gal.addEventListener('animationend', e => {
    if (e.animationName === 'memDrop' && e.target.classList.contains('pol')) {
      e.target.classList.remove('mem-drop'); e.target.style.animationDelay = '';
    }
  });

  function revealAll(stagger) {
    let k = 0;
    pols.forEach((f, i) => { if (!f.classList.contains('mem-on')) popPhoto(i, stagger ? (k++) * 90 : 0, false); });
    if (!stagger) pols.forEach(f => f.classList.remove('mem-drop'));
    segs.forEach(s => { s.p = 1; applySeg(s); s.bead.classList.add('on'); });
    startDot.classList.add('on'); endHeart.classList.add('on');
    spark.classList.remove('on');
  }

  function clearFocus() {
    if (focused) { focused.classList.remove('mem-focus'); focused = null; }
  }
  function updateFocus() {
    focusRaf = 0;
    if (state !== 'done' || reduce || !pols.length || !s3.classList.contains('on') || document.body.classList.contains('lb-open')) {
      clearFocus();
      return;
    }
    const sr = s3.getBoundingClientRect();
    const mid = sr.top + sr.height / 2;
    let best = null, bestDist = Infinity, curDist = Infinity;
    for (let i = 0; i < pols.length; i++) {
      const f = pols[i];
      if (!f.classList.contains('mem-on')) continue;
      const r = f.getBoundingClientRect();
      if (r.bottom < sr.top + 32 || r.top > sr.bottom - 32) continue;
      const dist = Math.abs((r.top + r.height / 2) - mid);
      const maxDist = Math.max(sr.height * .46, r.height * .55);
      if (dist > maxDist) continue;
      if (f === focused) curDist = dist;
      if (dist < bestDist) { bestDist = dist; best = f; }
    }
    if (best && focused && best !== focused && curDist < Infinity && curDist - bestDist < 14) {
      best = focused;
    }
    if (best !== focused) {
      if (focused) focused.classList.remove('mem-focus');
      focused = best;
      if (focused) focused.classList.add('mem-focus');
    }
  }
  function scheduleFocus() {
    if (focusRaf) return;
    focusRaf = requestAnimationFrame(updateFocus);
  }
  s3.addEventListener('scroll', scheduleFocus, { passive: true });
  addEventListener('resize', scheduleFocus);
  document.addEventListener('gallery:open', clearFocus);
  document.addEventListener('gallery:close', scheduleFocus);

  function lock() {
    playing = true;
    clearFocus();
    gal.classList.add('mem-playing');
    s3.style.overflowY = 'hidden';        // chặn cuộn tay + dừng quán tính đang trôi
    skipBtn.classList.add('on');
    hideHint();
  }
  function unlock() {
    playing = false;
    camStop();
    gal.classList.remove('mem-playing');
    s3.style.overflowY = '';
    skipBtn.classList.remove('on');
    if (spark) spark.classList.remove('on');
  }

  function showHint() {
    clearTimeout(hintTimer);
    hint.classList.add('on');
    hintTimer = setTimeout(hideHint, 4200);
    setTimeout(() => s3.addEventListener('scroll', hideHint, { once: true, passive: true }), 400);
  }
  function hideHint() { clearTimeout(hintTimer); hint.classList.remove('on'); }

  async function play() {
    if (state !== 'armed' || !pols.length) return;
    state = 'playing';
    const my = ++token;
    lock();
    layout();
    camStart();
    cam.y = topIn(galSec) - 6;                       // đưa tiêu đề "Memories" lên đầu màn hình
    if (!await sleep(700, my)) return;
    startDot.classList.add('on');
    if (!await sleep(250, my)) return;

    for (let i = 0; i < pols.length; i++) {
      if (!await drawSeg(i, i ? 1150 : 850, my)) return;
      spark.classList.remove('on');
      popPhoto(i);
      cam.y = photoView(i);
      if (!await sleep(1700, my)) return;
    }
    if (!await drawSeg(pols.length, 1000, my)) return;
    spark.classList.remove('on');
    segs[pols.length].bead.classList.add('on');
    endHeart.classList.add('on');
    { const v = toViewport(G.E); FX.burst(v.x, v.y, 26, 'h', 5); FX.burst(v.x, v.y, 20, 's', 6); }
    if (typeof Sound !== 'undefined') Sound.chime();
    if (!await sleep(1300, my)) return;
    finish(my);
  }

  /* Cuộn mượt về ảnh kỷ niệm đầu tiên rồi trả quyền lướt cho người xem */
  async function finish(my) {
    skipBtn.classList.remove('on');
    spark.classList.remove('on');
    camStop();
    const from = s3.scrollTop, to = firstView();
    const dur = clamp(Math.abs(to - from) * .7, 700, 2400);
    if (!await tween(dur, p => { s3.scrollTop = from + (to - from) * easeIO(p); }, my)) return;
    unlock();
    state = 'done';
    showHint();
    scheduleFocus();
  }

  function skip() {
    if (state !== 'playing') return;
    const my = ++token;
    revealAll(true);
    finish(my);
  }
  skipBtn.addEventListener('click', e => { e.stopPropagation(); skip(); });

  function reset() {
    token++;
    clearFocus();
    unlock();
    hideHint();
    if (!svg) return;
    pols.forEach(f => { f.classList.remove('mem-on', 'mem-drop', 'mem-focus'); f.style.animationDelay = ''; });
    segs.forEach(s => { s.p = 0; applySeg(s); s.bead.classList.remove('on'); });
    startDot.classList.remove('on'); endHeart.classList.remove('on');
    if (reduce) { revealAll(false); state = 'done'; } else state = 'armed';
  }

  /* Bắt đầu khi phần "Memories" cuộn vào khoảng 2/3 màn hình */
  new IntersectionObserver(entries => {
    const e = entries[entries.length - 1];
    if (e.isIntersecting && state === 'armed' && s3.classList.contains('on') && !document.body.classList.contains('lb-open')) play();
  }, { root: s3, rootMargin: '0px 0px -35% 0px', threshold: 0 }).observe(gal);

  /* Gắn vào Gallery.build để dựng dây ngay sau khi album được tạo */
  if (typeof Gallery !== 'undefined') {
    const origBuild = Gallery.build;
    Gallery.build = function () { const r = origBuild.apply(this, arguments); setup(); return r; };
    if (gal.querySelector('.pol')) setup();
  }

  /* ======================================================================
     PHẦN 2 — Birthday Wishes hiện chữ mềm mại (không con trỏ)
     ====================================================================== */
  const box = $('#wishes');
  const Typer = (() => {
    if (!box) return { reset() {} };
    const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('vi', { granularity: 'grapheme' }) : null;
    const split = t => seg ? Array.from(seg.segment(t), x => x.segment) : Array.from(t);
    const wait = ms => new Promise(r => setTimeout(r, ms));
    let items = [], tstate = 'armed', tk = 0;

    function prep() {
      items = [...box.querySelectorAll('p')].map(p => {
        const chars = split(p.textContent.normalize('NFC'));
        p.textContent = '';
        const frag = document.createDocumentFragment();
        const steps = [];
        chars.forEach(ch => {
          if (ch === ' ') {
            frag.appendChild(document.createTextNode(' '));
            steps.push({ ch, el: null });
          } else {
            const s = document.createElement('span');
            s.className = 'tw-c';
            s.textContent = ch;
            frag.appendChild(s);
            steps.push({ ch, el: s });
          }
        });
        p.appendChild(frag);
        return { p, steps };
      });
      if (reduce) finishAll();
    }

    const delayFor = ch => /[.!?…]/.test(ch) ? 420 : /[,;:]/.test(ch) ? 220 : ch === ' ' ? 24 : 30 + Math.random() * 18;

    async function run() {
      if (tstate !== 'armed' || !items.length) return;
      tstate = 'typing';
      box.classList.add('draw-on');
      const my = ++tk;
      await wait(450); if (my !== tk) return;
      for (let k = 0; k < items.length; k++) {
        const { steps } = items[k];
        for (let i = 0; i < steps.length; i++) {
          const st = steps[i];
          if (st.el) st.el.classList.add('on');
          await wait(delayFor(st.ch));
          if (my !== tk) return;
        }
        if (k < items.length - 1) { await wait(520); if (my !== tk) return; }
      }
      done();
    }

    function lastEl() {
      for (let k = items.length - 1; k >= 0; k--) {
        const steps = items[k].steps;
        for (let i = steps.length - 1; i >= 0; i--) {
          if (steps[i].el) return steps[i].el;
        }
      }
      return null;
    }

    function done() {
      tstate = 'done';
      if (reduce) return;
      const el = lastEl();
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.width || r.height || r.left) {
        FX.burst(r.right, r.top + r.height * .4, 14, 'h', 4);
        FX.burst(r.right, r.top + r.height * .4, 10, 's', 4);
      }
    }

    function finishAll() {
      tk++;
      box.classList.add('draw-on');
      items.forEach(o => o.steps.forEach(st => { if (st.el) st.el.classList.add('on'); }));
      done();
    }

    function reset() {
      tk++;
      tstate = 'armed';
      box.classList.remove('draw-on');
      box.classList.add('tw-reset');
      items.forEach(o => o.steps.forEach(st => { if (st.el) st.el.classList.remove('on'); }));
      void box.offsetWidth;
      box.classList.remove('tw-reset');
      if (reduce) finishAll();
    }

    // Chạm vào lá thư để hiện hết ngay
    box.addEventListener('click', () => { if (tstate === 'typing') finishAll(); });

    new IntersectionObserver(entries => {
      const e = entries[entries.length - 1];
      if (e.isIntersecting && tstate === 'armed' && s3.classList.contains('on') && !playing) run();
    }, { root: s3, threshold: .3 }).observe(box);

    prep();
    return { reset };
  })();

  /* ======================================================================
     PHẦN 3 — Vẽ từng nét cho Hộp quà, Bánh kem, Phong bì & Lá thư
     ====================================================================== */
  const Art = (() => {
    const gift = $('#gift'), cakeSvg = $('#cake svg'), env = $('#env'), last = $('#last');

    /* ----- 1. Hộp quà nghệ thuật (Stage 1) ----- */
    function buildGift() {
      if (!gift) return;
      gift.classList.add('art-gift');
      const boxEl = gift.querySelector('.box'), lidEl = gift.querySelector('.lid');
      if (boxEl) {
        boxEl.innerHTML =
          '<svg class="art-svg" viewBox="0 0 180 180" aria-hidden="true">' +
          '<defs>' +
            '<linearGradient id="gfBox" x1="0" y1="74" x2="180" y2="168" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0" stop-color="#ff7a9e"/><stop offset=".52" stop-color="#e93864"/><stop offset="1" stop-color="#c41e49"/>' +
            '</linearGradient>' +
            '<linearGradient id="gfRib" x1="0" y1="70" x2="180" y2="165" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0" stop-color="#fff3c4"/><stop offset=".45" stop-color="#f0c76e"/><stop offset="1" stop-color="#c89535"/>' +
            '</linearGradient>' +
            '<radialGradient id="gfRay" cx="50%" cy="85%" r="75%">' +
              '<stop offset="0" stop-color="#fff8d6" stop-opacity=".95"/><stop offset=".55" stop-color="#ffd86b" stop-opacity=".5"/><stop offset="1" stop-color="#ff8fab" stop-opacity="0"/>' +
            '</radialGradient>' +
          '</defs>' +
          /* Luồng sáng phép thuật bắn ra khi mở nắp hộp */
          '<g class="gift-rays">' +
            '<path d="M90 84 L35 12 L58 8 L90 78 L90 4 L106 6 L90 78 L132 10 L148 18 Z" fill="url(#gfRay)"/>' +
            '<circle cx="62" cy="34" r="3.5" fill="#fff6c9"/><circle cx="118" cy="28" r="3" fill="#ffd84d"/><circle cx="90" cy="20" r="4" fill="#fff"/>' +
          '</g>' +
          /* Bóng đổ dưới đáy hộp */
          '<ellipse class="dr-fill s1" cx="90" cy="166" rx="64" ry="8" fill="#5a2a3c29"/>' +
          /* Thân hộp quà */
          '<rect class="dr s1" pathLength="1" x="28" y="76" width="124" height="86" rx="12" fill="url(#gfBox)" stroke="#9e1739" stroke-width="2.6"/>' +
          /* Bóng đổ dưới mép nắp & vệt sáng bóng bên trái */
          '<path class="dr-fill s2" d="M30 78 H150 V90 H30 Z" fill="#7a0d2930"/>' +
          '<path class="dr s2" pathLength="1" d="M37 152 V90 Q37 85 42 85 H70" fill="none" stroke="#fff7" stroke-width="2.2" stroke-linecap="round"/>' +
          /* Dải ruy-băng ngang & dọc bằng lụa vàng kim */
          '<rect class="dr s2" pathLength="1" x="28" y="110" width="124" height="20" fill="url(#gfRib)" stroke="#9e6f1e" stroke-width="2.2"/>' +
          '<rect class="dr s2" pathLength="1" x="77" y="76" width="26" height="86" fill="url(#gfRib)" stroke="#9e6f1e" stroke-width="2.2"/>' +
          /* Đường chỉ khâu ánh kim trên ruy-băng */
          '<path class="dr s3" pathLength="1" d="M82 79 V159 M98 79 V159 M31 115 H149 M31 125 H149" fill="none" stroke="#fff9" stroke-width="1.2" stroke-dasharray="4 3"/>' +
          /* Khóa nơ vàng ở tâm giao nhau */
          '<rect class="dr s3" pathLength="1" x="75" y="108" width="30" height="24" rx="5" fill="url(#gfRib)" stroke="#9e6f1e" stroke-width="2.2"/>' +
          '<path class="dr s4" pathLength="1" d="M90 125 C88 123, 83 119, 83 116 C83 113.8, 85 112.5, 87 112.5 C88.4 112.5, 89.4 113.3, 90 114.4 C90.6 113.3, 91.6 112.5, 93 112.5 C95 112.5, 97 113.8, 97 116 C97 119, 92 123, 90 125 Z" fill="#d6264f" stroke="#9e1739" stroke-width="1.6"/>' +
          /* Họa tiết trái tim & sao vẽ tay trên giấy gói quà */
          '<path class="dr s4" pathLength="1" d="M52 100 C50.5 98.5, 46.5 95.5, 46.5 93 C46.5 91.2, 48 90, 49.5 90 C50.6 90, 51.5 90.6, 52 91.5 C52.5 90.6, 53.4 90, 54.5 90 C56 90, 57.5 91.2, 57.5 93 C57.5 95.5, 53.5 98.5, 52 100 Z" fill="#ffd8e4" stroke="#fff" stroke-width="1.5"/>' +
          '<path class="dr s4" pathLength="1" d="M128 100 C126.5 98.5, 122.5 95.5, 122.5 93 C122.5 91.2, 124 90, 125.5 90 C126.6 90, 127.5 90.6, 128 91.5 C128.5 90.6, 129.4 90, 130.5 90 C132 90, 133.5 91.2, 133.5 93 C133.5 95.5, 129.5 98.5, 128 100 Z" fill="#ffd8e4" stroke="#fff" stroke-width="1.5"/>' +
          '<path class="dr s5" pathLength="1" d="M52 141 L54 146 L59 148 L54 150 L52 155 L50 150 L45 148 L50 146 Z" fill="#fff4c7" stroke="#f0c76e" stroke-width="1.4" stroke-linejoin="round"/>' +
          '<path class="dr s5" pathLength="1" d="M128 141 L130 146 L135 148 L130 150 L128 155 L126 150 L121 148 L126 146 Z" fill="#fff4c7" stroke="#f0c76e" stroke-width="1.4" stroke-linejoin="round"/>' +
          '</svg>';
      }
      if (lidEl) {
        lidEl.innerHTML =
          '<svg class="art-svg" viewBox="0 0 180 180" aria-hidden="true">' +
          '<defs>' +
            '<linearGradient id="gfLid" x1="18" y1="54" x2="162" y2="86" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0" stop-color="#ff8fad"/><stop offset=".5" stop-color="#f0426e"/><stop offset="1" stop-color="#c91d49"/>' +
            '</linearGradient>' +
            '<linearGradient id="gfBowA" x1="25" y1="18" x2="90" y2="66" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0" stop-color="#fff4c9"/><stop offset=".45" stop-color="#f3c969"/><stop offset="1" stop-color="#c68f2b"/>' +
            '</linearGradient>' +
            '<linearGradient id="gfBowB" x1="30" y1="22" x2="150" y2="68" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0" stop-color="#ff9ebb"/><stop offset=".55" stop-color="#e32e5b"/><stop offset="1" stop-color="#a81339"/>' +
            '</linearGradient>' +
          '</defs>' +
          /* Hai cánh nơ lớp sau (vàng ánh kim) */
          '<path class="dr s3" pathLength="1" d="M84 56 C62 22, 26 24, 32 46 C36 58, 62 60, 84 58 Z" fill="url(#gfBowA)" stroke="#9e6f1e" stroke-width="2.3" stroke-linejoin="round"/>' +
          '<path class="dr s3" pathLength="1" d="M96 56 C118 22, 154 24, 148 46 C144 58, 118 60, 96 58 Z" fill="url(#gfBowA)" stroke="#9e6f1e" stroke-width="2.3" stroke-linejoin="round"/>' +
          /* Hai cánh nơ lớp trước (hồng ruby phồng mềm) */
          '<path class="dr s4" pathLength="1" d="M84 58 C56 14, 14 26, 22 50 C28 66, 62 64, 84 59 Z" fill="url(#gfBowB)" stroke="#961334" stroke-width="2.5" stroke-linejoin="round"/>' +
          '<path class="dr s4" pathLength="1" d="M96 58 C124 14, 166 26, 158 50 C152 66, 118 64, 96 59 Z" fill="url(#gfBowB)" stroke="#961334" stroke-width="2.5" stroke-linejoin="round"/>' +
          /* Nếp gấp lụa mềm bên trong cánh nơ */
          '<path class="dr s5" pathLength="1" d="M77 53 C57 38, 40 40, 36 49 M103 53 C123 38, 140 40, 144 49" fill="none" stroke="#ffe5ee" stroke-width="2" stroke-linecap="round"/>' +
          /* Nắp hộp quà */
          '<rect class="dr s2" pathLength="1" x="20" y="56" width="140" height="24" rx="8" fill="url(#gfLid)" stroke="#9e1739" stroke-width="2.6"/>' +
          '<path class="dr s3" pathLength="1" d="M28 62 H152" fill="none" stroke="#fff8" stroke-width="2" stroke-linecap="round"/>' +
          '<rect class="dr s3" pathLength="1" x="76" y="56" width="28" height="24" fill="url(#gfBowA)" stroke="#9e6f1e" stroke-width="2.2"/>' +
          /* Hai dải đuôi nơ uốn lượn rủ xuống qua nắp hộp */
          '<path class="dr s5" pathLength="1" d="M84 59 C68 68, 55 80, 46 98 L57 93 L63 102 C71 84, 78 72, 88 61 Z" fill="url(#gfBowA)" stroke="#9e6f1e" stroke-width="2.2" stroke-linejoin="round"/>' +
          '<path class="dr s5" pathLength="1" d="M96 59 C112 68, 125 80, 134 98 L123 93 L117 102 C109 84, 102 72, 92 61 Z" fill="url(#gfBowA)" stroke="#9e6f1e" stroke-width="2.2" stroke-linejoin="round"/>' +
          /* Nút thắt nơ trung tâm */
          '<rect class="dr s5" pathLength="1" x="79" y="45" width="22" height="18" rx="7" fill="url(#gfBowA)" stroke="#9e6f1e" stroke-width="2.4"/>' +
          '<path class="dr s6" pathLength="1" d="M90 58 C88.5 56.5, 85 53.5, 85 51.2 C85 49.5, 86.3 48.4, 87.8 48.4 C88.8 48.4, 89.5 49, 90 49.8 C90.5 49, 91.2 48.4, 92.2 48.4 C93.7 48.4, 95 49.5, 95 51.2 C95 53.5, 91.5 56.5, 90 58 Z" fill="#d6264f" stroke="#fff" stroke-width="1.3"/>' +
          /* Các ngôi sao lấp lánh quanh nơ */
          '<g class="gift-spark">' +
            '<path class="dr s6" pathLength="1" d="M22 14 L24.5 21.5 L32 24 L24.5 26.5 L22 34 L19.5 26.5 L12 24 L19.5 21.5 Z" fill="#fff6c9" stroke="#e6b44c" stroke-width="1.6" stroke-linejoin="round"/>' +
          '</g>' +
          '<g class="gift-spark">' +
            '<path class="dr s6" pathLength="1" d="M158 12 L160 17.5 L165.5 19.5 L160 21.5 L158 27 L156 21.5 L150.5 19.5 L156 17.5 Z" fill="#fff6c9" stroke="#e6b44c" stroke-width="1.5" stroke-linejoin="round"/>' +
          '</g>' +
          '<circle class="dr s6" pathLength="1" cx="90" cy="14" r="3" fill="#ffd84d" stroke="#fff" stroke-width="1.2"/>' +
          '</svg>';
      }
    }

    /* ----- 2. Bánh kem 3 tầng nghệ thuật (Stage 2) ----- */
    function buildCake() {
      if (!cakeSvg) return;
      cakeSvg.setAttribute('viewBox', '0 0 240 240');
      cakeSvg.classList.add('art-svg');
      cakeSvg.innerHTML =
        '<defs>' +
          '<linearGradient id="ckPlate" x1="16" y1="196" x2="224" y2="230" gradientUnits="userSpaceOnUse">' +
            '<stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#fff4e4"/><stop offset="1" stop-color="#f2dec4"/>' +
          '</linearGradient>' +
          '<linearGradient id="ckT1" x1="28" y1="144" x2="212" y2="204" gradientUnits="userSpaceOnUse">' +
            '<stop offset="0" stop-color="#ffd0df"/><stop offset=".55" stop-color="#ff9ebb"/><stop offset="1" stop-color="#ef789c"/>' +
          '</linearGradient>' +
          '<linearGradient id="ckT2" x1="52" y1="96" x2="188" y2="148" gradientUnits="userSpaceOnUse">' +
            '<stop offset="0" stop-color="#fff6e8"/><stop offset=".55" stop-color="#ffe0be"/><stop offset="1" stop-color="#f5c396"/>' +
          '</linearGradient>' +
          '<linearGradient id="ckT3" x1="76" y1="54" x2="164" y2="98" gradientUnits="userSpaceOnUse">' +
            '<stop offset="0" stop-color="#ffb8ce"/><stop offset=".55" stop-color="#ff85a8"/><stop offset="1" stop-color="#e35b84"/>' +
          '</linearGradient>' +
          '<linearGradient id="ckCream" x1="0" y1="50" x2="0" y2="185" gradientUnits="userSpaceOnUse">' +
            '<stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#fff7f9"/><stop offset="1" stop-color="#ffe3ec"/>' +
          '</linearGradient>' +
          '<linearGradient id="ckFlame" x1="0" y1="8" x2="0" y2="30" gradientUnits="userSpaceOnUse">' +
            '<stop offset="0" stop-color="#fffbe0"/><stop offset=".45" stop-color="#ffd84d"/><stop offset="1" stop-color="#ff6b35"/>' +
          '</linearGradient>' +
        '</defs>' +

        /* Bước 1: Chân đế bánh & đĩa sứ viền ren vàng */
        '<path class="dr s1" pathLength="1" d="M76 228 C82 218, 98 216, 103 206 H137 C142 216, 158 218, 164 228 Z" fill="url(#ckPlate)" stroke="#c79948" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path class="dr s1" pathLength="1" d="M66 228 H174" fill="none" stroke="#c79948" stroke-width="2.8" stroke-linecap="round"/>' +
        '<ellipse class="dr s1" pathLength="1" cx="120" cy="204" rx="102" ry="13" fill="url(#ckPlate)" stroke="#c79948" stroke-width="2.6"/>' +
        '<ellipse class="dr s2" pathLength="1" cx="120" cy="203" rx="90" ry="8.5" fill="none" stroke="#e6c27a" stroke-width="1.6" stroke-dasharray="5 4"/>' +

        /* Bước 2: Ba tầng cốt bánh bông lan mềm mại */
        '<rect class="dr s2" pathLength="1" x="28" y="144" width="184" height="58" rx="14" fill="url(#ckT1)" stroke="#b8254f" stroke-width="2.5"/>' +
        '<rect class="dr s2" pathLength="1" x="52" y="96" width="136" height="50" rx="12" fill="url(#ckT2)" stroke="#c46252" stroke-width="2.4"/>' +
        '<rect class="dr s3" pathLength="1" x="76" y="54" width="88" height="44" rx="10" fill="url(#ckT3)" stroke="#b8254f" stroke-width="2.4"/>' +

        /* Họa tiết dây kem thêu & chuỗi ngọc trai chân bánh */
        '<path class="dr s3" pathLength="1" d="M38 178 Q58 189 79 178 T120 178 T161 178 T202 178" fill="none" stroke="#fff9" stroke-width="2.2" stroke-linecap="round"/>' +
        '<path class="dr s3" pathLength="1" d="M60 126 Q75 135 90 126 T120 126 T150 126 T180 126" fill="none" stroke="#d6264f66" stroke-width="1.8" stroke-linecap="round"/>' +
        '<path class="dr s4" pathLength="1" d="M38 197 H202" fill="none" stroke="#ffe9a8" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="0 11"/>' +
        '<path class="dr s4" pathLength="1" d="M60 144 H180" fill="none" stroke="#fff5d6" stroke-width="4.8" stroke-linecap="round" stroke-dasharray="0 10"/>' +
        '<path class="dr s4" pathLength="1" d="M82 96 H158" fill="none" stroke="#ffe9a8" stroke-width="4.4" stroke-linecap="round" stroke-dasharray="0 9"/>' +

        /* Bước 3: Lớp kem tươi chảy tràn liền nét trên cả 3 tầng */
        '<path class="dr s3" pathLength="1" d="M28 154 Q28 144 40 144 H200 Q212 144 212 154 C212 162, 204 162, 202 157 C199 152, 193 153, 191 164 C189 174, 181 174, 179 162 C177 153, 169 153, 167 166 C165 177, 156 177, 154 163 C152 153, 144 153, 141 161 C138 169, 130 169, 127 159 C124 152, 116 152, 113 167 C110 179, 101 179, 98 164 C95 153, 87 153, 84 162 C81 171, 73 171, 70 160 C67 152, 59 152, 56 166 C53 176, 45 176, 43 162 C41 153, 35 153, 33 159 C31 163, 28 160, 28 154 Z" fill="url(#ckCream)" stroke="#c75072" stroke-width="2.1" stroke-linejoin="round"/>' +
        '<path class="dr s3" pathLength="1" d="M52 105 Q52 96 62 96 H178 Q188 96 188 105 C188 111, 181 112, 178 106 C175 101, 168 102, 166 113 C164 122, 156 122, 154 111 C152 102, 144 102, 141 110 C138 117, 130 117, 127 108 C124 101, 116 101, 113 114 C110 124, 102 124, 99 112 C96 102, 88 102, 85 111 C82 119, 74 119, 71 108 C68 101, 62 102, 59 109 C56 114, 52 111, 52 105 Z" fill="url(#ckCream)" stroke="#c75072" stroke-width="2" stroke-linejoin="round"/>' +
        '<path class="dr s4" pathLength="1" d="M76 62 Q76 54 85 54 H155 Q164 54 164 62 C164 68, 158 68, 155 63 C152 59, 146 60, 143 69 C140 77, 133 77, 130 67 C127 60, 121 60, 118 71 C115 79, 107 79, 104 68 C101 60, 95 60, 92 67 C89 74, 83 74, 81 65 C79 60, 76 66, 76 62 Z" fill="url(#ckCream)" stroke="#c75072" stroke-width="2" stroke-linejoin="round"/>' +

        /* Bước 4: Dâu/cherry căng mọng kèm cuống lá & cốm màu trang trí */
        '<g class="cake-berries">' +
          '<path class="dr s4" pathLength="1" d="M40 142 Q44 128 53 126 M200 142 Q196 128 187 126 M64 94 Q68 81 76 79 M176 94 Q172 81 164 79 M90 52 Q93 41 100 39 M150 52 Q147 41 140 39" fill="none" stroke="#4f7a38" stroke-width="2" stroke-linecap="round"/>' +
          '<circle class="dr s4" pathLength="1" cx="40" cy="144" r="7" fill="#e01e4b" stroke="#8f0d2c" stroke-width="1.8"/>' +
          '<circle class="dr s4" pathLength="1" cx="200" cy="144" r="7" fill="#e01e4b" stroke="#8f0d2c" stroke-width="1.8"/>' +
          '<circle class="dr s4" pathLength="1" cx="64" cy="96" r="6.5" fill="#e01e4b" stroke="#8f0d2c" stroke-width="1.8"/>' +
          '<circle class="dr s4" pathLength="1" cx="176" cy="96" r="6.5" fill="#e01e4b" stroke="#8f0d2c" stroke-width="1.8"/>' +
          '<circle class="dr s5" pathLength="1" cx="90" cy="54" r="6" fill="#e01e4b" stroke="#8f0d2c" stroke-width="1.8"/>' +
          '<circle class="dr s5" pathLength="1" cx="150" cy="54" r="6" fill="#e01e4b" stroke="#8f0d2c" stroke-width="1.8"/>' +
          /* Đốm sáng bóng trên quả cherry & trái tim trang trí giữa bánh */
          '<circle class="dr-fill s5" cx="38" cy="142" r="2" fill="#fff9"/><circle class="dr-fill s5" cx="198" cy="142" r="2" fill="#fff9"/>' +
          '<circle class="dr-fill s5" cx="62" cy="94" r="1.8" fill="#fff9"/><circle class="dr-fill s5" cx="174" cy="94" r="1.8" fill="#fff9"/>' +
          '<path class="dr s5" pathLength="1" d="M120 132 C118 130, 113 126, 113 122.5 C113 120, 115 118.5, 117 118.5 C118.4 118.5, 119.4 119.3, 120 120.4 C120.6 119.3, 121.6 118.5, 123 118.5 C125 118.5, 127 120, 127 122.5 C127 126, 122 130, 120 132 Z" fill="#ff5c8a" stroke="#b8254f" stroke-width="1.6"/>' +
          '<path class="dr s5" pathLength="1" d="M78 184 C76.8 182.8, 74 180.5, 74 178.5 C74 177, 75.2 176, 76.4 176 C77.2 176, 77.7 176.5, 78 177.2 C78.3 176.5, 78.8 176, 79.6 176 C80.8 176, 82 177, 82 178.5 C82 180.5, 79.2 182.8, 78 184 Z" fill="#fff" stroke="#d6264f" stroke-width="1.4"/>' +
          '<path class="dr s5" pathLength="1" d="M162 184 C160.8 182.8, 158 180.5, 158 178.5 C158 177, 159.2 176, 160.4 176 C161.2 176, 161.7 176.5, 162 177.2 C162.3 176.5, 162.8 176, 163.6 176 C164.8 176, 166 177, 166 178.5 C166 180.5, 163.2 182.8, 162 184 Z" fill="#fff" stroke="#d6264f" stroke-width="1.4"/>' +
        '</g>' +

        /* Bước 5: Ba cây nến sinh nhật kẻ sọc & bấc nến */
        '<g class="cake-candles">' +
          '<rect class="dr s5" pathLength="1" x="98" y="30" width="8" height="24" rx="3" fill="#fffdf9" stroke="#c75072" stroke-width="1.8"/>' +
          '<rect class="dr s5" pathLength="1" x="116" y="27" width="8" height="27" rx="3" fill="#fffdf9" stroke="#c75072" stroke-width="1.8"/>' +
          '<rect class="dr s5" pathLength="1" x="134" y="30" width="8" height="24" rx="3" fill="#fffdf9" stroke="#c75072" stroke-width="1.8"/>' +
          '<path class="dr s5" pathLength="1" d="M99 38 L105 34 M99 46 L105 42 M117 35 L123 31 M117 43 L123 39 M117 51 L123 47 M135 38 L141 34 M135 46 L141 42" fill="none" stroke="#ff6f91" stroke-width="1.8" stroke-linecap="round"/>' +
          '<path class="dr s5" pathLength="1" d="M102 30 V26 M120 27 V23 M138 30 V26" fill="none" stroke="#5a2a3c" stroke-width="1.6" stroke-linecap="round"/>' +
        '</g>' +

        /* Bước 6: Ngọn lửa nến 3 lớp lung linh */
        '<g class="flame"><circle class="dr-fill s6" cx="102" cy="18" r="9" fill="#ffd84d44"/><path class="dr s6" pathLength="1" d="M102 8 C96.5 15, 96.5 24, 102 25.5 C107.5 24, 107.5 15, 102 8 Z" fill="url(#ckFlame)" stroke="#ff8c24" stroke-width="1.4"/><ellipse class="dr-fill s6" cx="102" cy="21" rx="2.2" ry="3.6" fill="#fffdf5"/></g>' +
        '<g class="flame"><circle class="dr-fill s6" cx="120" cy="15" r="10" fill="#ffd84d44"/><path class="dr s6" pathLength="1" d="M120 5 C114 12.5, 114 21.5, 120 23 C126 21.5, 126 12.5, 120 5 Z" fill="url(#ckFlame)" stroke="#ff8c24" stroke-width="1.4"/><ellipse class="dr-fill s6" cx="120" cy="18.5" rx="2.3" ry="3.8" fill="#fffdf5"/></g>' +
        '<g class="flame"><circle class="dr-fill s6" cx="138" cy="18" r="9" fill="#ffd84d44"/><path class="dr s6" pathLength="1" d="M138 8 C132.5 15, 132.5 24, 138 25.5 C143.5 24, 143.5 15, 138 8 Z" fill="url(#ckFlame)" stroke="#ff8c24" stroke-width="1.4"/><ellipse class="dr-fill s6" cx="138" cy="21" rx="2.2" ry="3.6" fill="#fffdf5"/></g>';
    }

    /* ----- 3. Phong bì & Lá thư vẽ từng nét (Stage 3) ----- */
    function ornamentSvg(cls, idPrefix) {
      const s = document.createElementNS(NS, 'svg');
      s.setAttribute('viewBox', '0 0 240 28');
      s.setAttribute('class', 'art-svg paper-ornament ' + (cls || ''));
      s.setAttribute('aria-hidden', 'true');
      s.innerHTML =
        '<path class="dr s1" pathLength="1" d="M18 14 C44 4, 68 24, 98 14 C104 12, 108 12, 112 14 M222 14 C196 4, 172 24, 142 14 C136 12, 132 12, 128 14" fill="none" stroke="#d6264f" stroke-width="1.8" stroke-linecap="round"/>' +
        '<path class="dr s2" pathLength="1" d="M64 14 C58 8, 48 8, 44 13 M176 14 C182 8, 192 8, 196 13" fill="none" stroke="#e6b44c" stroke-width="1.5" stroke-linecap="round"/>' +
        '<path class="dr s2" pathLength="1" d="M120 21 C117.5 18.8, 112 14.5, 112 10.8 C112 8.4, 113.8 6.8, 116 6.8 C117.6 6.8, 119 7.7, 120 9.1 C121 7.7, 122.4 6.8, 124 6.8 C126.2 6.8, 128 8.4, 128 10.8 C128 14.5, 122.5 18.8, 120 21 Z" fill="#ff7a9e" stroke="#b8254f" stroke-width="1.7"/>' +
        '<circle class="dr s3" pathLength="1" cx="92" cy="14" r="2.2" fill="#e6c27a" stroke="#b88428" stroke-width="1"/><circle class="dr s3" pathLength="1" cx="148" cy="14" r="2.2" fill="#e6c27a" stroke="#b88428" stroke-width="1"/>';
      return s;
    }

    function buildEnvelope() {
      if (box && !box.querySelector('.paper-ornament')) {
        box.prepend(ornamentSvg('head', 'w'));
      }
      if (last && !last.querySelector('.paper-ornament')) {
        last.prepend(ornamentSvg('head', 'l1'));
        last.appendChild(ornamentSvg('foot', 'l2'));
      }
      if (!env) return;
      env.classList.add('art-env');
      const back = env.querySelector('.back'),
            front = env.querySelector('.front'),
            flap = env.querySelector('.flap'),
            seal = env.querySelector('.seal');
      [back, front, flap, seal].forEach(el => el && el.classList.add('env-part'));

      if (back) {
        back.innerHTML =
          '<svg class="art-svg" viewBox="0 0 300 190" aria-hidden="true">' +
          '<defs>' +
            '<linearGradient id="evBack" x1="0" y1="0" x2="300" y2="190" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0" stop-color="#f39cb6"/><stop offset="1" stop-color="#d97292"/>' +
            '</linearGradient>' +
            '<linearGradient id="evLiner" x1="0" y1="6" x2="0" y2="120" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0" stop-color="#fff7f0"/><stop offset="1" stop-color="#fde2ea"/>' +
            '</linearGradient>' +
          '</defs>' +
          '<rect class="dr s1" pathLength="1" x="4" y="4" width="292" height="182" rx="12" fill="url(#evBack)" stroke="#b3395d" stroke-width="2.5"/>' +
          '<path class="dr s2" pathLength="1" d="M14 14 H286 V115 L150 140 L14 115 Z" fill="url(#evLiner)" stroke="#e6b44c" stroke-width="1.4" stroke-dasharray="4 3"/>' +
          '</svg>';
      }

      if (front) {
        front.innerHTML =
          '<svg class="art-svg" viewBox="0 0 300 190" aria-hidden="true">' +
          '<defs>' +
            '<linearGradient id="evSideL" x1="0" y1="20" x2="165" y2="160" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0" stop-color="#ffd0df"/><stop offset="1" stop-color="#f39ab5"/>' +
            '</linearGradient>' +
            '<linearGradient id="evSideR" x1="300" y1="20" x2="135" y2="160" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0" stop-color="#ffc8da"/><stop offset="1" stop-color="#ee8fad"/>' +
            '</linearGradient>' +
            '<linearGradient id="evBot" x1="150" y1="88" x2="150" y2="190" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0" stop-color="#ffe0ea"/><stop offset=".55" stop-color="#f8b0c6"/><stop offset="1" stop-color="#eb8ba9"/>' +
            '</linearGradient>' +
          '</defs>' +
          /* Hai nếp gấp cánh bên trái & phải của phong bì */
          '<path class="dr s2" pathLength="1" d="M4 6 L150 102 L4 182 Z" fill="url(#evSideL)" stroke="#b83b60" stroke-width="2.3" stroke-linejoin="round"/>' +
          '<path class="dr s2" pathLength="1" d="M296 6 L150 102 L296 182 Z" fill="url(#evSideR)" stroke="#b83b60" stroke-width="2.3" stroke-linejoin="round"/>' +
          /* Nếp gấp túi dưới phong bì */
          '<path class="dr s3" pathLength="1" d="M4 182 L134 98 Q150 87 166 98 L296 182 Q296 186 290 186 H10 Q4 186 4 182 Z" fill="url(#evBot)" stroke="#b83b60" stroke-width="2.4" stroke-linejoin="round"/>' +
          /* Đường chỉ viền vàng kim & họa tiết hoa góc thư */
          '<path class="dr s4" pathLength="1" d="M16 176 H284 M24 168 L138 96 Q150 88 162 96 L276 168" fill="none" stroke="#fff9" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="5 4"/>' +
          '<path class="dr s4" pathLength="1" d="M26 164 C38 156, 48 168, 62 162 M274 164 C262 156, 252 168, 238 162" fill="none" stroke="#c98838" stroke-width="1.8" stroke-linecap="round"/>' +
          '<path class="dr s5" pathLength="1" d="M36 154 C34.5 152.5, 31 149.8, 31 147.2 C31 145.4, 32.3 144.2, 33.8 144.2 C34.8 144.2, 35.5 144.8, 36 145.6 C36.5 144.8, 37.2 144.2, 38.2 144.2 C39.7 144.2, 41 145.4, 41 147.2 C41 149.8, 37.5 152.5, 36 154 Z" fill="#fff0f5" stroke="#b83b60" stroke-width="1.4"/>' +
          '<path class="dr s5" pathLength="1" d="M264 154 C262.5 152.5, 259 149.8, 259 147.2 C259 145.4, 260.3 144.2, 261.8 144.2 C262.8 144.2, 263.5 144.8, 264 145.6 C264.5 144.8, 265.2 144.2, 266.2 144.2 C267.7 144.2, 269 145.4, 269 147.2 C269 149.8, 265.5 152.5, 264 154 Z" fill="#fff0f5" stroke="#b83b60" stroke-width="1.4"/>' +
          '</svg>';
      }

      if (flap) {
        flap.innerHTML =
          '<svg class="art-svg" viewBox="0 0 300 114" aria-hidden="true">' +
          '<defs>' +
            '<linearGradient id="evFlap" x1="150" y1="0" x2="150" y2="112" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0" stop-color="#f7a8c0"/><stop offset=".6" stop-color="#ec82a2"/><stop offset="1" stop-color="#df688d"/>' +
            '</linearGradient>' +
          '</defs>' +
          '<path class="dr s3" pathLength="1" d="M4 6 Q4 4 10 4 H290 Q296 4 296 6 L162 104 Q150 113 138 104 Z" fill="url(#evFlap)" stroke="#ab2e54" stroke-width="2.5" stroke-linejoin="round"/>' +
          '<path class="dr s4" pathLength="1" d="M22 12 L140 94 Q150 101 160 94 L278 12" fill="none" stroke="#ffe9b3" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="5 4"/>' +
          /* Họa tiết dây hoa vẽ tay trên nắp phong bì */
          '<path class="dr s4" pathLength="1" d="M88 30 C108 42, 122 24, 138 40 M212 30 C192 42, 178 24, 162 40" fill="none" stroke="#fff8" stroke-width="1.8" stroke-linecap="round"/>' +
          '</svg>';
      }

      if (seal) {
        seal.innerHTML =
          '<svg class="art-svg" viewBox="0 0 68 68" aria-hidden="true">' +
          '<defs>' +
            '<radialGradient id="evWax" cx="35%" cy="30%" r="70%">' +
              '<stop offset="0" stop-color="#ff6b8e"/><stop offset=".48" stop-color="#d6264f"/><stop offset="1" stop-color="#8c0d2c"/>' +
            '</radialGradient>' +
          '</defs>' +
          /* Hai dải ruy-băng vàng lấp ló dưới con dấu sáp */
          '<path class="dr s4" pathLength="1" d="M28 42 L14 60 L22 57 L26 64 L34 45 Z" fill="#f0c76e" stroke="#9e6f1e" stroke-width="1.6" stroke-linejoin="round"/>' +
          '<path class="dr s4" pathLength="1" d="M40 42 L54 60 L46 57 L42 64 L34 45 Z" fill="#f0c76e" stroke="#9e6f1e" stroke-width="1.6" stroke-linejoin="round"/>' +
          /* Viền sáp đóng dấu uốn lượn & vòng dập nổi */
          '<path class="dr s5" pathLength="1" d="M34 8 C39 8, 42 11, 46 10 C51 9, 55 13, 55 18 C55 22, 58 25, 58 30 C58 35, 55 38, 56 43 C57 48, 53 52, 48 52 C44 52, 41 56, 34 56 C27 56, 24 52, 20 52 C15 52, 11 48, 12 43 C13 38, 10 35, 10 30 C10 25, 13 22, 13 18 C13 13, 17 9, 22 10 C26 11, 29 8, 34 8 Z" fill="url(#evWax)" stroke="#750822" stroke-width="2.2" stroke-linejoin="round"/>' +
          '<circle class="dr s5" pathLength="1" cx="34" cy="32" r="16.5" fill="none" stroke="#f5cb76" stroke-width="1.6" stroke-dasharray="3 2.5"/>' +
          /* Trái tim dập nổi giữa dấu sáp */
          '<path class="dr s6" pathLength="1" d="M34 41 C31 38.2, 24 33, 24 27.8 C24 24.5, 26.5 22.2, 29.5 22.2 C31.5 22.2, 33 23.3, 34 25 C35 23.3, 36.5 22.2, 38.5 22.2 C41.5 22.2, 44 24.5, 44 27.8 C44 33, 37 38.2, 34 41 Z" fill="#ffd8e4" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>' +
          '</svg>';
      }

      new IntersectionObserver(entries => {
        const e = entries[entries.length - 1];
        if (e.isIntersecting && s3.classList.contains('on') && !playing) env.classList.add('draw-on');
      }, { root: s3, threshold: .22 }).observe(env);

      env.addEventListener('click', () => env.classList.add('draw-on'));
    }

    function reset() {
      if (env) env.classList.remove('draw-on');
    }

    buildGift();
    buildCake();
    buildEnvelope();
    return { reset };
  })();

  /* Replay: đặt lại cả dây kỷ niệm, lá thư và hiệu ứng vẽ */
  const replay = $('#replay');
  if (replay) replay.addEventListener('click', () => { reset(); Typer.reset(); Art.reset(); });
})();
