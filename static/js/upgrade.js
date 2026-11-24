/* Nâng cấp hiệu ứng & UX — nạp sau main.js (xóa file này + upgrade.css để quay về bản cũ) */
(() => {
  const R = (a, b) => a + Math.random() * (b - a);
  const el = (t, c, p = document.body) => { const e = document.createElement(t); e.className = c; p.appendChild(e); return e; };
  const root = document.documentElement;
  const mobile = matchMedia('(max-width:760px)').matches;
  const finePointer = matchMedia('(hover:hover) and (pointer:fine)').matches;

  /* Chuyển cảnh: vòng sáng loang ra mỗi khi đổi stage */
  const wipe = el('div', ''); wipe.id = 'wipe';
  const mo = new MutationObserver(ms => ms.forEach(m => {
    if (m.target.classList.contains('on') && !(m.oldValue || '').split(' ').includes('on')) {
      wipe.classList.remove('go'); void wipe.offsetWidth; wipe.classList.add('go');
    }
  }));
  document.querySelectorAll('.stage').forEach(s => mo.observe(s, { attributes: true, attributeFilter: ['class'], attributeOldValue: true }));

  /* Thanh tiến độ cuộn ở trang chúc mừng (gộp cập nhật vào 1 frame) */
  const sp = el('div', ''); sp.id = 'sp';
  const s3 = $('#s3');
  let spRaf = 0;
  s3.addEventListener('scroll', () => {
    if (spRaf) return;
    spRaf = requestAnimationFrame(() => {
      spRaf = 0;
      sp.style.scale = (s3.scrollTop / (s3.scrollHeight - s3.clientHeight || 1)) + ' 1';
    });
  }, { passive: true });

  /* Bóng bay sinh động trôi nhẹ ở nền (không tương tác vỡ) */
  const cols = [
    { base: CONFIG.colors.pink, light: '#ffe8ef', knot: '#e69bb0' },
    { base: CONFIG.colors.cherry, light: '#ff85a2', knot: '#ad1438' },
    { base: CONFIG.colors.gold, light: '#fff4d1', knot: '#c49e4e' },
    { base: '#ff8fab', light: '#ffd1dc', knot: '#d86584' },
    { base: '#9fd8ff', light: '#e0f2ff', knot: '#66b0e8' },
    { base: '#c7a6ff', light: '#eedeff', knot: '#9c73e0' },
    { base: '#70e0b8', light: '#d1faec', knot: '#42b58c' }
  ];

  document.querySelectorAll('.fls').forEach((f, k) => {
    const count = k ? (mobile ? 7 : 11) : (mobile ? 5 : 8);
    for (let i = 0; i < count; i++) {
      const c = cols[i % cols.length], b = el('div', 'bl', f);
      b.style.cssText = `left:${R(2, 92)}%;--w:${R(44, 72)}px;--t:${R(12, 22)}s;--d:${R(-20, 0)}s`;
      b.innerHTML = `
        <svg viewBox="0 0 50 82" style="overflow:visible;display:block;width:100%;height:auto;">
          <defs>
            <radialGradient id="bg_${k}_${i}" cx="35%" cy="30%" r="65%">
              <stop offset="0%" stop-color="${c.light}" stop-opacity="0.95"/>
              <stop offset="50%" stop-color="${c.base}" stop-opacity="0.85"/>
              <stop offset="100%" stop-color="${c.knot}" stop-opacity="0.95"/>
            </radialGradient>
          </defs>
          <!-- Thân bóng tròn bóng bẩy -->
          <ellipse cx="25" cy="28" rx="21" ry="26" fill="url(#bg_${k}_${i})"/>
          <!-- Vệt phản quang ánh sáng -->
          <ellipse cx="17" cy="18" rx="5" ry="9" fill="#ffffff" opacity="0.65" transform="rotate(-25 17 18)"/>
          <ellipse cx="33" cy="38" rx="2.5" ry="4" fill="#ffffff" opacity="0.3" transform="rotate(20 33 38)"/>
          <!-- Nút thắt bóng -->
          <path d="M25 54 l-4 6 h8 z" fill="${c.knot}"/>
          <!-- Dây bóng uốn lượn mềm mại -->
          <path d="M25 60 q-5 8 0 14 t 4 12" stroke="#8a6a75" fill="none" stroke-width="1.4" opacity="0.6"/>
        </svg>
      `;
    }
  });

  /* Bánh kem: bộ đếm + thanh tiến độ + gợn sóng + lời chúc bay lên + rung điện thoại */
  const pw = document.createElement('div'); pw.className = 'pw';
  pw.innerHTML = '<span class="cnt"></span><div class="prog"><i></i></div>';
  $('#s2').insertBefore(pw, $('#msg'));
  const cnt = pw.firstChild, setP = (n, t) => { root.style.setProperty('--p', n / t); cnt.textContent = n + ' / ' + t; };
  setP(0, CONFIG.taps);
  document.addEventListener('cake:reset', () => setP(0, CONFIG.taps));
  /* Hệ thống "làn bay" — mỗi câu chúc bay theo 1 làn riêng, không chồng nhau */
  const lanes = [
    { dx: -90, curve: 'L' },   // bay chéo trái
    { dx: 90,  curve: 'R' },   // bay chéo phải
    { dx: -40, curve: 'CL' },  // bay giữa-lệch-trái
    { dx: 40,  curve: 'CR' },  // bay giữa-lệch-phải
  ];
  let laneIdx = 0;
  const activeWishes = [];

  document.addEventListener('cake:tap', ({ detail: { n, x, y, total } }) => {
    setP(n, total);
    const r = el('span', 'rip'); r.style.left = x + 'px'; r.style.top = y + 'px';

    const wishes = CONFIG.tapWishes || [];
    const wishText = wishes[n - 1] || (wishes.length ? wishes[(n - 1) % wishes.length] : '+1');

    // Chọn làn bay, xoay vòng qua 4 làn
    const lane = lanes[laneIdx % lanes.length];
    laneIdx++;

    const p = el('span', 'plus');
    p.textContent = wishText;
    p.style.left = x + 'px';
    p.style.top = (y - 10) + 'px';
    p.style.setProperty('--dx', lane.dx + 'px');
    p.style.setProperty('--lane', lane.curve);

    // Nếu làn này đang có câu chúc cũ chưa bay hết → đẩy nhanh nó mờ đi
    const sameLane = activeWishes.filter(w => w.curve === lane.curve);
    sameLane.forEach(w => { w.el.style.opacity = '0'; w.el.style.transition = 'opacity .3s'; });

    const entry = { el: p, curve: lane.curve, timer: 0 };
    activeWishes.push(entry);
    entry.timer = setTimeout(() => {
      r.remove(); p.remove();
      const i = activeWishes.indexOf(entry);
      if (i >= 0) activeWishes.splice(i, 1);
    }, 2600);

    navigator.vibrate && navigator.vibrate(n >= total ? [40, 40, 80] : 8);
    if (n % 10 === 0 && n < total) FX.burst(innerWidth / 2, innerHeight * .35, 26, 's', 6);
  });

  /* Vệt lấp lánh theo chuột (chỉ thiết bị có chuột thật) */
  if (finePointer) {
    let lt = 0;
    addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' || e.timeStamp - lt < 40) return;
      lt = e.timeStamp; FX.burst(e.clientX, e.clientY, 1, 's', 1.5);
    });
  }

  /* Polaroid nghiêng 3D theo con trỏ (không chạy trên cảm ứng) */
  if (finePointer) {
    const g = $('#gallery');
    g.addEventListener('pointermove', e => {
      const f = e.target.closest('.pol'); if (!f || e.pointerType !== 'mouse') return;
      const b = f.getBoundingClientRect();
      f.style.setProperty('--ty', ((e.clientX - b.left) / b.width - .5) * 16 + 'deg');
      f.style.setProperty('--tx', -((e.clientY - b.top) / b.height - .5) * 16 + 'deg');
    });
    g.addEventListener('pointerout', e => {
      const f = e.target.closest('.pol'); if (f) { f.style.removeProperty('--tx'); f.style.removeProperty('--ty'); }
    });
  }

  /* Lightbox: chỉ giữ nút đóng (×), bỏ prev/next/count/vuốt đổi ảnh) */
  const lb = $('#lb');
  let sx = null, mv = false;

  const closeBtn = el('button', 'lb-close', lb);
  closeBtn.type = 'button';
  closeBtn.textContent = '×';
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
  lb.addEventListener('pointerup', e => { sx = null; });
  lb.addEventListener('click', e => { if (mv) { mv = false; e.stopImmediatePropagation(); } }, true);
})();
