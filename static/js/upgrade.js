/* Nâng cấp hiệu ứng & UX — đồng bộ ngôn ngữ biên tập thủ công GIẢI */
(() => {
  const el = (t, c, p = document.body) => { const e = document.createElement(t); e.className = c; p.appendChild(e); return e; };
  const root = document.documentElement;
  const finePointer = matchMedia('(hover:hover) and (pointer:fine)').matches;

  /* Chuyển cảnh êm dịu như sang trang giấy mới */
  const wipe = el('div', ''); wipe.id = 'wipe';
  const mo = new MutationObserver(ms => ms.forEach(m => {
    if (m.target.classList.contains('on') && !(m.oldValue || '').split(' ').includes('on')) {
      wipe.classList.remove('go'); void wipe.offsetWidth; wipe.classList.add('go');
    }
  }));
  document.querySelectorAll('.stage').forEach(s => mo.observe(s, { attributes: true, attributeFilter: ['class'], attributeOldValue: true }));

  /* Thanh chỉ báo đọc mảnh ở mép trên trang lưu bút */
  const sp = el('div', ''); sp.id = 'sp';
  const s3 = $('#s3');
  let spRaf = 0;
  s3.addEventListener('scroll', () => {
    if (spRaf) return;
    spRaf = requestAnimationFrame(() => {
      spRaf = 0;
      sp.style.scale = (s3.scrollTop / (s3.scrollHeight - s3.clientHeight || 1)) + ' 1';
      document.body.classList.toggle('s3-scrolled', s3.classList.contains('on') && s3.scrollTop > 64);
    });
  }, { passive: true });

  /* Bánh kem: bộ đếm tabular-nums + thanh tiến độ mảnh + gợn sóng + lời chúc 4 làn */
  const pw = document.createElement('div'); pw.className = 'pw';
  pw.innerHTML = '<span class="cnt"></span><div class="prog"><i></i></div>';
  $('#s2').insertBefore(pw, $('#msg'));
  const cnt = pw.firstChild;
  const setP = (n, t) => {
    root.style.setProperty('--p', n / t);
    cnt.textContent = String(n).padStart(2, '0') + ' / ' + String(t).padStart(2, '0');
  };
  setP(0, CONFIG.taps);
  document.addEventListener('cake:reset', () => setP(0, CONFIG.taps));

  const lanes = [
    { dx: -88, curve: 'L' },
    { dx: 88,  curve: 'R' },
    { dx: -38, curve: 'CL' },
    { dx: 38,  curve: 'CR' },
  ];
  let laneIdx = 0;
  const activeWishes = [];

  document.addEventListener('cake:tap', ({ detail: { n, x, y, total } }) => {
    setP(n, total);
    const r = el('span', 'rip'); r.style.left = x + 'px'; r.style.top = y + 'px';

    const wishes = CONFIG.tapWishes || [];
    const wishText = wishes[n - 1] || (wishes.length ? wishes[(n - 1) % wishes.length] : '+1');

    const lane = lanes[laneIdx % lanes.length];
    laneIdx++;

    const p = el('span', 'plus');
    p.textContent = wishText;
    p.style.left = x + 'px';
    p.style.top = (y - 10) + 'px';
    p.style.setProperty('--dx', lane.dx + 'px');
    p.style.setProperty('--lane', lane.curve);

    const sameLane = activeWishes.filter(w => w.curve === lane.curve);
    sameLane.forEach(w => { w.el.style.opacity = '0'; w.el.style.transition = 'opacity .28s'; });

    const entry = { el: p, curve: lane.curve, timer: 0 };
    activeWishes.push(entry);
    entry.timer = setTimeout(() => {
      r.remove(); p.remove();
      const i = activeWishes.indexOf(entry);
      if (i >= 0) activeWishes.splice(i, 1);
    }, 2600);

    navigator.vibrate && navigator.vibrate(n >= total ? [40, 40, 80] : 8);
    if (n % 10 === 0 && n < total) FX.burst(innerWidth / 2, innerHeight * .35, 18, 's', 5);
  });

  /* Polaroid nghiêng 3D tinh tế theo con trỏ trên máy tính */
  if (finePointer) {
    const g = $('#gallery');
    g.addEventListener('pointermove', e => {
      const f = e.target.closest('.pol'); if (!f || e.pointerType !== 'mouse') return;
      const b = f.getBoundingClientRect();
      f.style.setProperty('--ty', ((e.clientX - b.left) / b.width - .5) * 12 + 'deg');
      f.style.setProperty('--tx', -((e.clientY - b.top) / b.height - .5) * 12 + 'deg');
    });
    g.addEventListener('pointerout', e => {
      const f = e.target.closest('.pol'); if (f) { f.style.removeProperty('--tx'); f.style.removeProperty('--ty'); }
    });
  }

  /* Lightbox: nút đóng kiến trúc 44x44px dùng SVG sắc nét */
  const lb = $('#lb');
  let sx = null, mv = false;

  const closeBtn = el('button', 'lb-close', lb);
  closeBtn.type = 'button';
  closeBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  closeBtn.setAttribute('aria-label', 'Đóng ảnh');
  closeBtn.onclick = e => { e.stopPropagation(); Gallery.close(); };

  lb.addEventListener('pointerdown', e => {
    if (e.target.closest('.pc-scene, .lb-close')) { sx = null; return; }
    sx = e.clientX; mv = false;
  });
  lb.addEventListener('pointermove', e => {
    if (sx == null) return;
    if (Math.abs(e.clientX - sx) > 8) mv = true;
  });
  lb.addEventListener('pointerup', () => { sx = null; });
  lb.addEventListener('click', e => { if (mv) { mv = false; e.stopImmediatePropagation(); } }, true);
})();
