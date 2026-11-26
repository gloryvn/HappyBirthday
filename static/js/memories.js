/* Chuỗi kỷ niệm sợi chỉ đồng tự chạy + lời chúc lan mực + bản khắc Hộp quà, Bánh kem, Phong bì
   Đồng bộ hệ thống thị giác GIẢI — không dùng biểu tượng rườm rà hay màu neon. */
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
  const LOZENGE = 'M0 -4.8 L4.8 0 L0 4.8 L-4.8 0 Z';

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
     PHẦN 1 — Sợi chỉ ký ức đồng cổ tự chạy
     ====================================================================== */
  let pols = [], segs = [], svg = null, grad = null, spark = null, startDot = null, endHeart = null;
  let G = null;
  let state = 'idle';
  let playing = false;
  let focused = null, focusRaf = 0;

  const skipBtn = mk('button', '', document.body);
  skipBtn.id = 'memSkip'; skipBtn.type = 'button'; skipBtn.textContent = 'Bỏ qua hoạt ảnh';
  skipBtn.setAttribute('aria-label', 'Bỏ qua hiệu ứng tự chạy');
  const hint = mk('div', '', document.body);
  hint.id = 'memHint'; hint.textContent = 'Cuộn tự do · Chạm vào từng ảnh để xem mặt sau';
  hint.setAttribute('role', 'status');
  let hintTimer = 0;

  function setup() {
    if (svg) svg.remove();
    pols = [...gal.querySelectorAll('.pol')];
    if (!pols.length) return;
    gal.classList.add('mem-auto');
    pols.forEach(f => {
      if (!f.querySelector('.mem-pin')) { const p = mk('i', 'mem-pin', f); p.innerHTML = '<b></b>'; p.setAttribute('aria-hidden', 'true'); }
      f.classList.remove('mem-on', 'mem-drop', 'mem-focus');
    });
    focused = null;

    svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'mem-string');
    svg.setAttribute('aria-hidden', 'true');
    let html =
      '<defs>' +
      '<linearGradient id="memGrad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1000">' +
      '<stop offset="0" stop-color="#dfb88e"/><stop offset=".35" stop-color="#b95c72"/>' +
      '<stop offset=".7" stop-color="#d493a3"/><stop offset="1" stop-color="#9e4358"/></linearGradient>' +
      '<radialGradient id="memSparkGrad"><stop offset="0" stop-color="#fffaf7" stop-opacity="1"/>' +
      '<stop offset=".5" stop-color="#e8c3a0" stop-opacity=".58"/><stop offset="1" stop-color="#d493a3" stop-opacity="0"/></radialGradient>' +
      '</defs>';
    for (let i = 0; i <= pols.length; i++) {
      html += '<g class="mem-seg"><path class="mem-glow"/><path class="mem-line"/></g>' +
              '<g class="mem-bead-pos"><path class="mem-bead" d="' + LOZENGE + '"/></g>';
    }
    html += '<g class="mem-start-pos"><circle class="mem-start" r="4.5"/></g>' +
            '<g class="mem-end-pos"><path class="mem-end" d="' + LOZENGE + '" transform="scale(1.65)"/></g>' +
            '<g class="mem-spark"><circle r="11" fill="url(#memSparkGrad)"/><circle r="2.6" fill="#a34358"/></g>';
    svg.innerHTML = html;
    gal.appendChild(svg);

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
    return { W, H, pins, bottoms, centers, S: { x: W / 2, y: 12 }, E: { x: W / 2, y: H - 28 } };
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
    const swing = Math.min(W * .2, 110);
    ends.forEach(([A, B], i) => {
      const s = segs[i];
      const dy = B.y - A.y, dir = i % 2 ? 1 : -1, sw = swing * (i === 0 || i === n ? .5 : 1);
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

  const topIn = el => el.getBoundingClientRect().top - s3.getBoundingClientRect().top + s3.scrollTop;
  const maxScroll = () => Math.max(0, s3.scrollHeight - s3.clientHeight);
  const toViewport = p => { const r = gal.getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; };
  function photoView(i) {
    const ch = s3.clientHeight, gt = topIn(gal), c = G.centers[i];
    let y = gt + c.y - ch / 2;
    const pinTop = gt + G.pins[i].y - 64;
    if (y > pinTop) y = pinTop;
    return y;
  }
  function firstView() {
    let y = photoView(0);
    const head = topIn(galSec) + 6, bottom = topIn(gal) + G.bottoms[0].y + 40;
    if (bottom - head <= s3.clientHeight) y = Math.min(y, head);
    return clamp(y, 0, maxScroll());
  }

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
      if (now - dustT > 85) { dustT = now; const v = toViewport(pt); FX.burst(v.x, v.y, 1, 's', 1.2); }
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
      FX.burst(v.x, v.y, 10, 's', 3.5);
      FX.burst(v.x, v.y, 4, 'h', 2.8);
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
    s3.style.overflowY = 'hidden';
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
    cam.y = topIn(galSec) - 6;
    if (!await sleep(650, my)) return;
    startDot.classList.add('on');
    if (!await sleep(220, my)) return;

    for (let i = 0; i < pols.length; i++) {
      if (!await drawSeg(i, i ? 1100 : 820, my)) return;
      spark.classList.remove('on');
      popPhoto(i);
      cam.y = photoView(i);
      if (!await sleep(1600, my)) return;
    }
    if (!await drawSeg(pols.length, 950, my)) return;
    spark.classList.remove('on');
    segs[pols.length].bead.classList.add('on');
    endHeart.classList.add('on');
    { const v = toViewport(G.E); FX.burst(v.x, v.y, 18, 'h', 4.5); FX.burst(v.x, v.y, 14, 's', 5); }
    if (typeof Sound !== 'undefined') Sound.chime();
    if (!await sleep(1200, my)) return;
    finish(my);
  }

  async function finish(my) {
    skipBtn.classList.remove('on');
    spark.classList.remove('on');
    camStop();
    const from = s3.scrollTop, to = firstView();
    const dur = clamp(Math.abs(to - from) * .7, 700, 2300);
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

  new IntersectionObserver(entries => {
    const e = entries[entries.length - 1];
    if (e.isIntersecting && state === 'armed' && s3.classList.contains('on') && !document.body.classList.contains('lb-open')) play();
  }, { root: s3, rootMargin: '0px 0px -35% 0px', threshold: 0 }).observe(gal);

  if (typeof Gallery !== 'undefined') {
    const origBuild = Gallery.build;
    Gallery.build = function () { const r = origBuild.apply(this, arguments); setup(); return r; };
    if (gal.querySelector('.pol')) setup();
  }

  /* ======================================================================
     PHẦN 2 — Birthday Wishes hiện chữ mềm mại như mực lan trên giấy ngà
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

    const delayFor = ch => /[.!?…]/.test(ch) ? 400 : /[,;:]/.test(ch) ? 200 : ch === ' ' ? 22 : 28 + Math.random() * 16;

    async function run() {
      if (tstate !== 'armed' || !items.length) return;
      tstate = 'typing';
      box.classList.add('draw-on');
      const my = ++tk;
      await wait(420); if (my !== tk) return;
      for (let k = 0; k < items.length; k++) {
        const { steps } = items[k];
        for (let i = 0; i < steps.length; i++) {
          const st = steps[i];
          if (st.el) st.el.classList.add('on');
          await wait(delayFor(st.ch));
          if (my !== tk) return;
        }
        if (k < items.length - 1) { await wait(480); if (my !== tk) return; }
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
        FX.burst(r.right, r.top + r.height * .4, 10, 'h', 3.5);
        FX.burst(r.right, r.top + r.height * .4, 8, 's', 3.5);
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

    box.addEventListener('click', () => { if (tstate === 'typing') finishAll(); });

    new IntersectionObserver(entries => {
      const e = entries[entries.length - 1];
      if (e.isIntersecting && tstate === 'armed' && s3.classList.contains('on') && !playing) run();
    }, { root: s3, threshold: .3 }).observe(box);

    prep();
    return { reset };
  })();

  /* ======================================================================
     PHẦN 3 — Bản khắc thủ công Hộp quà, Bánh kem, Phong bì & Hoa văn sách
     ====================================================================== */
  const Art = (() => {
    const gift = $('#gift'), cakeSvg = $('#cake svg'), env = $('#env'), last = $('#last');

    /* ----- 1. Hộp quà nhung hồng phấn & ruy-băng lụa champagne (Stage 1) ----- */
    function buildGift() {
      if (!gift) return;
      gift.classList.add('art-gift');
      const boxEl = gift.querySelector('.box'), lidEl = gift.querySelector('.lid');
      if (boxEl) {
        boxEl.innerHTML =
          '<svg class="art-svg" viewBox="0 0 180 180" aria-hidden="true">' +
          '<defs>' +
            '<linearGradient id="gfBox" x1="0" y1="74" x2="180" y2="168" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0" stop-color="#d08394"/><stop offset=".55" stop-color="#b35a6f"/><stop offset="1" stop-color="#8f3c51"/>' +
            '</linearGradient>' +
            '<linearGradient id="gfRib" x1="0" y1="70" x2="180" y2="165" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0" stop-color="#fbf0dc"/><stop offset=".48" stop-color="#e3c397"/><stop offset="1" stop-color="#b88c5b"/>' +
            '</linearGradient>' +
            '<radialGradient id="gfRay" cx="50%" cy="85%" r="75%">' +
              '<stop offset="0" stop-color="#fffaf5" stop-opacity=".95"/><stop offset=".55" stop-color="#f0c8b0" stop-opacity=".46"/><stop offset="1" stop-color="#e3a6b4" stop-opacity="0"/>' +
            '</radialGradient>' +
          '</defs>' +
          '<g class="gift-rays">' +
            '<path d="M90 84 L40 16 L60 12 L90 78 L90 8 L104 10 L90 78 L128 14 L144 22 Z" fill="url(#gfRay)"/>' +
          '</g>' +
          '<ellipse class="dr-fill s1" cx="90" cy="166" rx="62" ry="7" fill="#5e293822"/>' +
          '<rect class="dr s1" pathLength="1" x="28" y="76" width="124" height="86" rx="6" fill="url(#gfBox)" stroke="#6e293b" stroke-width="1.7"/>' +
          '<rect class="dr s2" pathLength="1" x="34" y="82" width="112" height="74" rx="3" fill="none" stroke="#fff2e652" stroke-width="1"/>' +
          '<rect class="dr s2" pathLength="1" x="28" y="111" width="124" height="18" fill="url(#gfRib)" stroke="#8c6338" stroke-width="1.4"/>' +
          '<rect class="dr s2" pathLength="1" x="78" y="76" width="24" height="86" fill="url(#gfRib)" stroke="#8c6338" stroke-width="1.4"/>' +
          '<path class="dr s3" pathLength="1" d="M82 79 V159 M98 79 V159 M31 115 H149 M31 125 H149" fill="none" stroke="#fffaf599" stroke-width="1" stroke-dasharray="3 3"/>' +
          '<rect class="dr s3" pathLength="1" x="75" y="108" width="30" height="24" rx="3" fill="url(#gfRib)" stroke="#8c6338" stroke-width="1.5"/>' +
          '<path class="dr s4" pathLength="1" d="M90 124.5 C88 122.6, 84 119.5, 84 116.8 C84 114.8, 85.5 113.6, 87.2 113.6 C88.4 113.6, 89.4 114.3, 90 115.3 C90.6 114.3, 91.6 113.6, 92.8 113.6 C94.5 113.6, 96 114.8, 96 116.8 C96 119.5, 92 122.6, 90 124.5 Z" fill="#a34358" stroke="#6e293b" stroke-width="1.1"/>' +
          '</svg>';
      }
      if (lidEl) {
        lidEl.innerHTML =
          '<svg class="art-svg" viewBox="0 0 180 180" aria-hidden="true">' +
          '<defs>' +
            '<linearGradient id="gfLid" x1="18" y1="54" x2="162" y2="86" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0" stop-color="#da8fa0"/><stop offset=".52" stop-color="#bc6277"/><stop offset="1" stop-color="#964056"/>' +
            '</linearGradient>' +
            '<linearGradient id="gfBowA" x1="25" y1="18" x2="90" y2="66" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0" stop-color="#fdf4e6"/><stop offset=".48" stop-color="#e5c599"/><stop offset="1" stop-color="#b88c5b"/>' +
            '</linearGradient>' +
            '<linearGradient id="gfBowB" x1="30" y1="22" x2="150" y2="68" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0" stop-color="#f2ddc0"/><stop offset=".55" stop-color="#d4ad7d"/><stop offset="1" stop-color="#9e7445"/>' +
            '</linearGradient>' +
          '</defs>' +
          '<path class="dr s3" pathLength="1" d="M84 56 C62 24, 28 26, 34 46 C38 58, 62 60, 84 58 Z" fill="url(#gfBowB)" stroke="#8c6338" stroke-width="1.5" stroke-linejoin="round"/>' +
          '<path class="dr s3" pathLength="1" d="M96 56 C118 24, 152 26, 146 46 C142 58, 118 60, 96 58 Z" fill="url(#gfBowB)" stroke="#8c6338" stroke-width="1.5" stroke-linejoin="round"/>' +
          '<path class="dr s4" pathLength="1" d="M84 58 C58 18, 18 28, 25 50 C30 64, 62 63, 84 59 Z" fill="url(#gfBowA)" stroke="#8c6338" stroke-width="1.6" stroke-linejoin="round"/>' +
          '<path class="dr s4" pathLength="1" d="M96 58 C122 18, 162 28, 155 50 C150 64, 118 63, 96 59 Z" fill="url(#gfBowA)" stroke="#8c6338" stroke-width="1.6" stroke-linejoin="round"/>' +
          '<path class="dr s5" pathLength="1" d="M77 53 C58 39, 41 41, 37 49 M103 53 C122 39, 139 41, 143 49" fill="none" stroke="#fffaf5aa" stroke-width="1.4" stroke-linecap="round"/>' +
          '<rect class="dr s2" pathLength="1" x="20" y="56" width="140" height="22" rx="4" fill="url(#gfLid)" stroke="#6e293b" stroke-width="1.7"/>' +
          '<path class="dr s3" pathLength="1" d="M26 61 H154" fill="none" stroke="#fffaf566" stroke-width="1.2" stroke-linecap="round"/>' +
          '<rect class="dr s3" pathLength="1" x="77" y="56" width="26" height="22" fill="url(#gfBowA)" stroke="#8c6338" stroke-width="1.5"/>' +
          '<path class="dr s5" pathLength="1" d="M84 59 C69 68, 56 80, 48 96 L58 92 L63 100 C71 83, 78 72, 88 61 Z" fill="url(#gfBowA)" stroke="#8c6338" stroke-width="1.4" stroke-linejoin="round"/>' +
          '<path class="dr s5" pathLength="1" d="M96 59 C111 68, 124 80, 132 96 L122 92 L117 100 C109 83, 102 72, 92 61 Z" fill="url(#gfBowA)" stroke="#8c6338" stroke-width="1.4" stroke-linejoin="round"/>' +
          '<rect class="dr s5" pathLength="1" x="80" y="46" width="20" height="16" rx="3" fill="url(#gfBowA)" stroke="#8c6338" stroke-width="1.6"/>' +
          '</svg>';
      }
    }

    /* ----- 2. Bánh sinh nhật 3 tầng hồng phấn & kem vani (Stage 2) ----- */
    function buildCake() {
      if (!cakeSvg) return;
      cakeSvg.setAttribute('viewBox', '0 0 240 240');
      cakeSvg.classList.add('art-svg');
      cakeSvg.innerHTML =
        '<defs>' +
          '<linearGradient id="ckPlate" x1="16" y1="196" x2="224" y2="230" gradientUnits="userSpaceOnUse">' +
            '<stop offset="0" stop-color="#fffdf9"/><stop offset=".6" stop-color="#f7ece3"/><stop offset="1" stop-color="#e8d4c5"/>' +
          '</linearGradient>' +
          '<linearGradient id="ckT1" x1="28" y1="144" x2="212" y2="204" gradientUnits="userSpaceOnUse">' +
            '<stop offset="0" stop-color="#f8dde4"/><stop offset=".55" stop-color="#ecc0cc"/><stop offset="1" stop-color="#dba1b2"/>' +
          '</linearGradient>' +
          '<linearGradient id="ckT2" x1="52" y1="96" x2="188" y2="148" gradientUnits="userSpaceOnUse">' +
            '<stop offset="0" stop-color="#fffbf7"/><stop offset=".55" stop-color="#f8ebe0"/><stop offset="1" stop-color="#ebd5c4"/>' +
          '</linearGradient>' +
          '<linearGradient id="ckT3" x1="76" y1="54" x2="164" y2="98" gradientUnits="userSpaceOnUse">' +
            '<stop offset="0" stop-color="#f4d2dc"/><stop offset=".55" stop-color="#e5b2c2"/><stop offset="1" stop-color="#d292a6"/>' +
          '</linearGradient>' +
          '<linearGradient id="ckCream" x1="0" y1="50" x2="0" y2="185" gradientUnits="userSpaceOnUse">' +
            '<stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#fff7f9"/><stop offset="1" stop-color="#f7e6ec"/>' +
          '</linearGradient>' +
          '<linearGradient id="ckFlame" x1="0" y1="8" x2="0" y2="30" gradientUnits="userSpaceOnUse">' +
            '<stop offset="0" stop-color="#fffdf4"/><stop offset=".48" stop-color="#f2c978"/><stop offset="1" stop-color="#d17b4e"/>' +
          '</linearGradient>' +
        '</defs>' +

        '<path class="dr s1" pathLength="1" d="M76 228 C82 218, 98 216, 103 206 H137 C142 216, 158 218, 164 228 Z" fill="url(#ckPlate)" stroke="#a67e54" stroke-width="1.7" stroke-linejoin="round"/>' +
        '<path class="dr s1" pathLength="1" d="M66 228 H174" fill="none" stroke="#a67e54" stroke-width="1.9" stroke-linecap="round"/>' +
        '<ellipse class="dr s1" pathLength="1" cx="120" cy="204" rx="102" ry="12" fill="url(#ckPlate)" stroke="#a67e54" stroke-width="1.8"/>' +
        '<ellipse class="dr s2" pathLength="1" cx="120" cy="203" rx="90" ry="8" fill="none" stroke="#cfa97e" stroke-width="1.1" stroke-dasharray="4 4"/>' +

        '<rect class="dr s2" pathLength="1" x="28" y="144" width="184" height="58" rx="8" fill="url(#ckT1)" stroke="#8c3b4f" stroke-width="1.7"/>' +
        '<rect class="dr s2" pathLength="1" x="52" y="96" width="136" height="50" rx="7" fill="url(#ckT2)" stroke="#9e6d5a" stroke-width="1.6"/>' +
        '<rect class="dr s3" pathLength="1" x="76" y="54" width="88" height="44" rx="6" fill="url(#ckT3)" stroke="#8c3b4f" stroke-width="1.6"/>' +

        '<path class="dr s3" pathLength="1" d="M38 178 Q58 188 79 178 T120 178 T161 178 T202 178" fill="none" stroke="#fffaf7cc" stroke-width="1.5" stroke-linecap="round"/>' +
        '<path class="dr s3" pathLength="1" d="M60 126 Q75 134 90 126 T120 126 T150 126 T180 126" fill="none" stroke="#b3546c55" stroke-width="1.4" stroke-linecap="round"/>' +
        '<path class="dr s4" pathLength="1" d="M38 197 H202" fill="none" stroke="#ebd1a9" stroke-width="4.2" stroke-linecap="round" stroke-dasharray="0 11"/>' +
        '<path class="dr s4" pathLength="1" d="M60 144 H180" fill="none" stroke="#f2dec0" stroke-width="3.8" stroke-linecap="round" stroke-dasharray="0 10"/>' +
        '<path class="dr s4" pathLength="1" d="M82 96 H158" fill="none" stroke="#ebd1a9" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="0 9"/>' +

        '<path class="dr s3" pathLength="1" d="M28 152 Q28 144 36 144 H204 Q212 144 212 152 C212 160, 204 160, 202 156 C199 152, 193 153, 191 163 C189 172, 181 172, 179 161 C177 153, 169 153, 167 164 C165 174, 156 174, 154 162 C152 153, 144 153, 141 160 C138 167, 130 167, 127 158 C124 152, 116 152, 113 165 C110 175, 101 175, 98 162 C95 153, 87 153, 84 161 C81 169, 73 169, 70 159 C67 152, 59 152, 56 164 C53 173, 45 173, 43 161 C41 153, 35 153, 33 158 C31 161, 28 158, 28 152 Z" fill="url(#ckCream)" stroke="#9e5468" stroke-width="1.5" stroke-linejoin="round"/>' +
        '<path class="dr s3" pathLength="1" d="M52 103 Q52 96 60 96 H180 Q188 96 188 103 C188 109, 181 110, 178 105 C175 101, 168 102, 166 112 C164 120, 156 120, 154 110 C152 102, 144 102, 141 109 C138 116, 130 116, 127 107 C124 101, 116 101, 113 113 C110 122, 102 122, 99 111 C96 102, 88 102, 85 110 C82 117, 74 117, 71 107 C68 101, 62 102, 59 108 C56 112, 52 109, 52 103 Z" fill="url(#ckCream)" stroke="#9e5468" stroke-width="1.45" stroke-linejoin="round"/>' +
        '<path class="dr s4" pathLength="1" d="M76 60 Q76 54 83 54 H157 Q164 54 164 60 C164 66, 158 66, 155 62 C152 59, 146 60, 143 68 C140 75, 133 75, 130 66 C127 60, 121 60, 118 70 C115 77, 107 77, 104 67 C101 60, 95 60, 92 66 C89 72, 83 72, 81 64 C79 60, 76 64, 76 60 Z" fill="url(#ckCream)" stroke="#9e5468" stroke-width="1.45" stroke-linejoin="round"/>' +

        '<g class="cake-berries">' +
          '<path class="dr s4" pathLength="1" d="M40 142 Q44 130 52 128 M200 142 Q196 130 188 128 M64 94 Q68 83 75 81 M176 94 Q172 83 165 81 M90 52 Q93 42 99 40 M150 52 Q147 42 141 40" fill="none" stroke="#5f7850" stroke-width="1.45" stroke-linecap="round"/>' +
          '<circle class="dr s4" pathLength="1" cx="40" cy="144" r="6" fill="#ab3751" stroke="#691c2e" stroke-width="1.35"/>' +
          '<circle class="dr s4" pathLength="1" cx="200" cy="144" r="6" fill="#ab3751" stroke="#691c2e" stroke-width="1.35"/>' +
          '<circle class="dr s4" pathLength="1" cx="64" cy="96" r="5.5" fill="#ab3751" stroke="#691c2e" stroke-width="1.35"/>' +
          '<circle class="dr s4" pathLength="1" cx="176" cy="96" r="5.5" fill="#ab3751" stroke="#691c2e" stroke-width="1.35"/>' +
          '<circle class="dr s5" pathLength="1" cx="90" cy="54" r="5" fill="#ab3751" stroke="#691c2e" stroke-width="1.35"/>' +
          '<circle class="dr s5" pathLength="1" cx="150" cy="54" r="5" fill="#ab3751" stroke="#691c2e" stroke-width="1.35"/>' +
          '<path class="dr s5" pathLength="1" d="M120 124 C113 116 105 119 108 125 C110 129 116 126 120 124 C124 126 130 129 132 125 C135 119 127 116 120 124 Z M117 126 L112 134 M123 126 L128 134" fill="none" stroke="#b58352" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>' +
        '</g>' +

        '<g class="cake-candles">' +
          '<rect class="dr s4" pathLength="1" x="98.5" y="29" width="7" height="25" rx="2" fill="#f9ece0" stroke="#8c3b4f" stroke-width="1.45"/>' +
          '<rect class="dr s4" pathLength="1" x="116.5" y="26" width="7" height="28" rx="2" fill="#f9ece0" stroke="#8c3b4f" stroke-width="1.45"/>' +
          '<rect class="dr s4" pathLength="1" x="134.5" y="29" width="7" height="25" rx="2" fill="#f9ece0" stroke="#8c3b4f" stroke-width="1.45"/>' +
          '<path class="dr s4" pathLength="1" d="M99.5 37 L104.5 34 M99.5 45 L104.5 42 M117.5 34 L122.5 31 M117.5 42 L122.5 39 M117.5 50 L122.5 47 M135.5 37 L140.5 34 M135.5 45 L140.5 42" fill="none" stroke="#c25d76" stroke-width="1.3" stroke-linecap="round"/>' +
          '<path class="dr s4" pathLength="1" d="M102 29 V24 M120 26 V21 M138 29 V24" fill="none" stroke="#42222c" stroke-width="1.45" stroke-linecap="round"/>' +
        '</g>' +

        '<g class="flame"><circle class="dr-fill s5" cx="102" cy="17" r="9.5" fill="#f0c36e4d"/><path class="dr s5" pathLength="1" d="M102 7 C96.8 14.5, 96.8 23, 102 24.5 C107.2 23, 107.2 14.5, 102 7 Z" fill="url(#ckFlame)" stroke="#ba6534" stroke-width="1.15"/><ellipse class="dr-fill s5" cx="102" cy="20" rx="2" ry="3.4" fill="#fffdf5"/></g>' +
        '<g class="flame"><circle class="dr-fill s5" cx="120" cy="14" r="10.5" fill="#f0c36e55"/><path class="dr s5" pathLength="1" d="M120 4 C114.2 12, 114.2 20.5, 120 22 C125.8 20.5, 125.8 12, 120 4 Z" fill="url(#ckFlame)" stroke="#ba6534" stroke-width="1.15"/><ellipse class="dr-fill s5" cx="120" cy="17.5" rx="2.1" ry="3.6" fill="#fffdf5"/></g>' +
        '<g class="flame"><circle class="dr-fill s5" cx="138" cy="17" r="9.5" fill="#f0c36e4d"/><path class="dr s5" pathLength="1" d="M138 7 C132.8 14.5, 132.8 23, 138 24.5 C143.2 23, 143.2 14.5, 138 7 Z" fill="url(#ckFlame)" stroke="#ba6534" stroke-width="1.15"/><ellipse class="dr-fill s5" cx="138" cy="20" rx="2" ry="3.4" fill="#fffdf5"/></g>';
    }

    /* ----- 3. Hoa văn đầu trang sách & Phong thư hồng phấn niêm sáp (Stage 3) ----- */
    function ornamentSvg(cls) {
      const s = document.createElementNS(NS, 'svg');
      s.setAttribute('viewBox', '0 0 240 24');
      s.setAttribute('class', 'art-svg paper-ornament ' + (cls || ''));
      s.setAttribute('aria-hidden', 'true');
      s.innerHTML =
        '<path class="dr s1" pathLength="1" d="M20 12 H104 M136 12 H220" fill="none" stroke="#cba076" stroke-width="1" stroke-linecap="round"/>' +
        '<path class="dr s2" pathLength="1" d="M120 17.5 C117.8 15.6, 113.5 12.2, 113.5 9.4 C113.5 7.6, 115 6.4, 116.8 6.4 C118.1 6.4, 119.3 7.1, 120 8.2 C120.7 7.1, 121.9 6.4, 123.2 6.4 C125 6.4, 126.5 7.6, 126.5 9.4 C126.5 12.2, 122.2 15.6, 120 17.5 Z" fill="#e8b8c4" stroke="#9e4358" stroke-width="1.15"/>' +
        '<circle class="dr s3" pathLength="1" cx="98" cy="12" r="1.5" fill="#cba076"/><circle class="dr s3" pathLength="1" cx="142" cy="12" r="1.5" fill="#cba076"/>';
      return s;
    }

    function buildEnvelope() {
      if (box && !box.querySelector('.paper-ornament')) {
        box.prepend(ornamentSvg('head'));
      }
      if (last && !last.querySelector('.paper-ornament')) {
        last.prepend(ornamentSvg('head'));
        last.appendChild(ornamentSvg('foot'));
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
              '<stop offset="0" stop-color="#e8cbd0"/><stop offset="1" stop-color="#d4aeb6"/>' +
            '</linearGradient>' +
            '<linearGradient id="evLiner" x1="0" y1="6" x2="0" y2="120" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0" stop-color="#fffbf8"/><stop offset="1" stop-color="#f7e6e2"/>' +
            '</linearGradient>' +
          '</defs>' +
          '<rect class="dr s1" pathLength="1" x="4" y="4" width="292" height="182" rx="5" fill="url(#evBack)" stroke="#8c5462" stroke-width="1.5"/>' +
          '<path class="dr s2" pathLength="1" d="M14 14 H286 V115 L150 140 L14 115 Z" fill="url(#evLiner)" stroke="#c99c72" stroke-width="1.1"/>' +
          '</svg>';
      }

      if (front) {
        front.innerHTML =
          '<svg class="art-svg" viewBox="0 0 300 190" aria-hidden="true">' +
          '<defs>' +
            '<linearGradient id="evSideL" x1="0" y1="20" x2="165" y2="160" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0" stop-color="#f6e4e7"/><stop offset="1" stop-color="#e8ccd2"/>' +
            '</linearGradient>' +
            '<linearGradient id="evSideR" x1="300" y1="20" x2="135" y2="160" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0" stop-color="#f3dfe3"/><stop offset="1" stop-color="#e3c5cc"/>' +
            '</linearGradient>' +
            '<linearGradient id="evBot" x1="150" y1="88" x2="150" y2="190" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0" stop-color="#faecef"/><stop offset=".55" stop-color="#eed6dc"/><stop offset="1" stop-color="#e2c2ca"/>' +
            '</linearGradient>' +
          '</defs>' +
          '<path class="dr s2" pathLength="1" d="M4 6 L150 102 L4 184 Z" fill="url(#evSideL)" stroke="#9a5e6d" stroke-width="1.45" stroke-linejoin="round"/>' +
          '<path class="dr s2" pathLength="1" d="M296 6 L150 102 L296 184 Z" fill="url(#evSideR)" stroke="#9a5e6d" stroke-width="1.45" stroke-linejoin="round"/>' +
          '<path class="dr s3" pathLength="1" d="M4 184 L136 98 Q150 89 164 98 L296 184 Q296 186 292 186 H8 Q4 186 4 184 Z" fill="url(#evBot)" stroke="#9a5e6d" stroke-width="1.5" stroke-linejoin="round"/>' +
          '<path class="dr s4" pathLength="1" d="M18 178 H282" fill="none" stroke="#c99c7288" stroke-width="1"/>' +
          '</svg>';
      }

      if (flap) {
        flap.innerHTML =
          '<svg class="art-svg" viewBox="0 0 300 114" aria-hidden="true">' +
          '<defs>' +
            '<linearGradient id="evFlap" x1="150" y1="0" x2="150" y2="112" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0" stop-color="#fbedf0"/><stop offset=".65" stop-color="#efd4db"/><stop offset="1" stop-color="#e2bec8"/>' +
            '</linearGradient>' +
          '</defs>' +
          '<path class="dr s3" pathLength="1" d="M4 6 Q4 4 8 4 H292 Q296 4 296 6 L160 104 Q150 112 140 104 Z" fill="url(#evFlap)" stroke="#9a5e6d" stroke-width="1.5" stroke-linejoin="round"/>' +
          '<path class="dr s4" pathLength="1" d="M22 12 L142 94 Q150 100 158 94 L278 12" fill="none" stroke="#c99c7299" stroke-width="1"/>' +
          '</svg>';
      }

      if (seal) {
        seal.innerHTML =
          '<svg class="art-svg" viewBox="0 0 68 68" aria-hidden="true">' +
          '<defs>' +
            '<radialGradient id="evWax" cx="35%" cy="30%" r="70%">' +
              '<stop offset="0" stop-color="#c4566e"/><stop offset=".52" stop-color="#9c334a"/><stop offset="1" stop-color="#6b1d30"/>' +
            '</radialGradient>' +
          '</defs>' +
          '<path class="dr s4" pathLength="1" d="M28 42 L16 58 L23 55 L27 61 L34 45 Z" fill="#dfc094" stroke="#8c6338" stroke-width="1.15" stroke-linejoin="round"/>' +
          '<path class="dr s4" pathLength="1" d="M40 42 L52 58 L45 55 L41 61 L34 45 Z" fill="#dfc094" stroke="#8c6338" stroke-width="1.15" stroke-linejoin="round"/>' +
          '<path class="dr s5" pathLength="1" d="M34 10 C39 10, 42 12, 46 12 C51 12, 54 15, 54 20 C54 24, 57 27, 57 32 C57 37, 54 40, 54 44 C54 49, 50 52, 45 52 C41 52, 38 55, 34 55 C30 55, 27 52, 23 52 C18 52, 14 49, 14 44 C14 40, 11 37, 11 32 C11 27, 14 24, 14 20 C14 15, 17 12, 22 12 C26 12, 29 10, 34 10 Z" fill="url(#evWax)" stroke="#541424" stroke-width="1.5" stroke-linejoin="round"/>' +
          '<circle class="dr s5" pathLength="1" cx="34" cy="32.5" r="15" fill="none" stroke="#edd0a8" stroke-width="1.1"/>' +
          '<path class="dr s6" pathLength="1" d="M34 40.5 C31.2 38, 25 33.2, 25 28.6 C25 25.8, 27.2 23.8, 29.8 23.8 C31.6 23.8, 33 24.8, 34 26.3 C35 24.8, 36.4 23.8, 38.2 23.8 C40.8 23.8, 43 25.8, 43 28.6 C43 33.2, 36.8 38, 34 40.5 Z" fill="none" stroke="#fff3e8" stroke-width="1.35" stroke-linejoin="round"/>' +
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

  const replay = $('#replay');
  if (replay) replay.addEventListener('click', () => { reset(); Typer.reset(); Art.reset(); });
})();
