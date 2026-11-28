/* Gallery lưu ảnh giấy bảo tàng + chế độ xem chi tiết Photocard 3D trong phòng tối Obsidian.
   Trong lightbox: kéo để xoay · chạm để lật · chạm đúp để đặt lại · chạm ra ngoài / Esc để đóng. */
const Gallery = (() => {
  const lb = $('#lb');
  const BACK = 'static/images/back.png';
  const IMG_PREFIX = 'static/images/';
  const C = {
    drag: .4, damping: 2.6, maxSpin: 900, hoverTilt: 13,
    tiltRate: 7, goalRate: 6.5, floatAmp: .011, tapMs: 260, tapSlop: 8
  };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const wrapDev = a => ((((a + 90) % 180) + 180) % 180) - 90;
  const smooth3 = x => x * x * (3 - 2 * x);
  const RAD = Math.PI / 180;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const HINT_DELAY = .35;
  const HINT_CYCLE = 5.4;
  const HINT_KEYS = [
    [0, 0, 0],
    [1.0, 32, 3.0],
    [2.2, -22, -2.0],
    [3.05, 0, 0],
    [HINT_CYCLE, 0, 0]
  ];

  const st = {
    yaw: 0, pitch: 0, vy: 0, vp: 0, tx: 0, ty: 0, px: 0, py: 0,
    hover: false, dragging: false, goal: null, idle: 1, w: 0, h: 0, ratio: .778, ph: 0,
    hintOn: false, hintT: 0, hy: 0, hp: 0
  };
  let wrap = null, scene = null, card = null;
  let on = false, raf = 0, last = 0, current = null, loadToken = 0;

  function evalHint(t) {
    if (t <= HINT_DELAY) return [0, 0];
    const elapsed = t - HINT_DELAY;
    const amp = elapsed < HINT_CYCLE ? 1 : .82;
    const tau = elapsed % HINT_CYCLE;
    for (let i = 1; i < HINT_KEYS.length; i++) {
      const a = HINT_KEYS[i - 1], b = HINT_KEYS[i];
      if (tau <= b[0]) {
        const u = b[0] > a[0] ? smooth3((tau - a[0]) / (b[0] - a[0])) : 1;
        return [
          (a[1] + (b[1] - a[1]) * u) * amp,
          (a[2] + (b[2] - a[2]) * u) * amp
        ];
      }
    }
    return [0, 0];
  }

  function stopHint() {
    if (!st.hintOn) return;
    st.yaw += st.hy;
    st.pitch += st.hp;
    st.hy = st.hp = 0;
    st.hintOn = false;
  }

  const preloadedPool = new Map();
  let preloadStarted = false;

  const optimized = (src, width) =>
    src && src.startsWith(IMG_PREFIX) ? 'img/' + src.slice(IMG_PREFIX.length) + '?w=' + width : src;
  const srcSetFor = src =>
    src && src.startsWith(IMG_PREFIX)
      ? optimized(src, 640) + ' 640w, ' + optimized(src, 960) + ' 960w, ' + optimized(src, 1200) + ' 1200w'
      : '';

  function setPhoto(im, src, width, sizes) {
    im.dataset.fallback = '';
    im.onerror = () => {
      if (!im.dataset.fallback) {
        im.dataset.fallback = '1';
        im.removeAttribute('srcset');
        im.removeAttribute('sizes');
        im.src = src;
      } else {
        im.dispatchEvent(new CustomEvent('imgfail'));
      }
    };
    const set = srcSetFor(src);
    if (set) {
      im.srcset = set;
      im.sizes = sizes;
      im.src = optimized(src, width);
    } else {
      im.removeAttribute('srcset');
      im.removeAttribute('sizes');
      im.src = src;
    }
  }

  /* Tải & giải mã âm thầm đúng phiên bản ảnh (srcset + sizes) trước khi người dùng thấy */
  function warmPhoto(src, width, sizes, { urgent = false, photoObj = null } = {}) {
    if (!src) return Promise.resolve(null);
    const key = src + '|' + width + '|' + sizes;
    const existing = preloadedPool.get(key);
    if (existing) {
      if (urgent && existing.img && 'fetchPriority' in existing.img && !existing.ready) {
        try { existing.img.fetchPriority = 'high'; } catch (_) {}
      }
      return existing.promise;
    }

    const im = new Image();
    im.decoding = 'async';
    if ('fetchPriority' in im) {
      try { im.fetchPriority = urgent ? 'high' : 'low'; } catch (_) {}
    }

    const entry = { img: im, ready: false, promise: null };
    entry.promise = new Promise(resolve => {
      const done = () => {
        if (photoObj && im.naturalWidth && im.naturalHeight) {
          photoObj.ratio = im.naturalWidth / im.naturalHeight;
        }
        if (im.naturalWidth > 0 && typeof im.decode === 'function') {
          im.decode().catch(() => {}).finally(() => {
            entry.ready = true;
            resolve(im);
          });
        } else {
          entry.ready = true;
          resolve(im);
        }
      };
      im.addEventListener('load', done, { once: true });
      im.addEventListener('imgfail', () => {
        entry.ready = true;
        resolve(null);
      }, { once: true });
      setPhoto(im, src, width, sizes);
      if (im.complete && im.naturalWidth > 0) done();
    });

    preloadedPool.set(key, entry);
    return entry.promise;
  }

  const CARD_SIZES = '(min-width:760px) 540px, min(100vw, 500px)';
  const LIGHTBOX_SIZES = 'min(86vw, 620px)';

  function preloadLightbox(index) {
    const photos = (typeof CONFIG !== 'undefined' && CONFIG && Array.isArray(CONFIG.photos)) ? CONFIG.photos : [];
    const p = photos[index];
    if (!p) return;
    warmPhoto(p.src, 1200, LIGHTBOX_SIZES, { urgent: true, photoObj: p });
    warmPhoto(p.back || BACK, 800, LIGHTBOX_SIZES, { urgent: false });
  }

  function preloadAll({ urgent = false } = {}) {
    const photos = (typeof CONFIG !== 'undefined' && CONFIG && Array.isArray(CONFIG.photos)) ? CONFIG.photos : [];
    if (!photos.length) return;
    if (preloadStarted && !urgent) return;
    preloadStarted = true;

    const tasks = [];
    photos.forEach(p => {
      tasks.push(() => warmPhoto(p.src, 960, CARD_SIZES, { urgent, photoObj: p }));
    });
    tasks.push(() => warmPhoto(BACK, 800, LIGHTBOX_SIZES, { urgent: false }));
    photos.forEach(p => {
      tasks.push(() => warmPhoto(p.src, 1200, LIGHTBOX_SIZES, { urgent: false, photoObj: p }));
      if (p.back) tasks.push(() => warmPhoto(p.back, 800, LIGHTBOX_SIZES, { urgent: false }));
    });

    let cursor = 0;
    const workers = urgent ? 3 : 2;
    const next = () => {
      if (cursor >= tasks.length) return;
      const run = tasks[cursor++];
      run().finally(next);
    };
    for (let i = 0; i < workers; i++) next();
  }

  function build() {
    const g = $('#gallery');
    g.innerHTML = '';
    CONFIG.photos.forEach((p, i) => {
      const f = document.createElement('figure');
      f.className = 'pol rv';
      f.dataset.index = i;
      f.tabIndex = 0;
      f.setAttribute('role', 'button');
      f.setAttribute('aria-label', 'Xem ảnh: ' + p.caption);
      f.style.setProperty('--r', ((i * 37 % 9) - 4) * 0.45 + 'deg');

      const meta = document.createElement('span');
      meta.className = 'pol-num';
      meta.setAttribute('aria-hidden', 'true');
      meta.textContent = 'No. ' + String(i + 1).padStart(2, '0');

      const im = new Image();
      im.alt = p.caption;
      im.loading = 'eager';
      im.decoding = 'async';
      im.draggable = false;
      im.addEventListener('load', () => {
        if (im.naturalWidth && im.naturalHeight) p.ratio = im.naturalWidth / im.naturalHeight;
      }, { once: true });
      im.addEventListener('imgfail', () => {
        const d = document.createElement('div');
        d.className = 'ph';
        d.textContent = 'No. ' + String(i + 1).padStart(2, '0');
        d.style.setProperty('--a', ['3/4', '1', '4/5', '5/6'][i % 4]);
        im.replaceWith(d);
      });
      setPhoto(im, p.src, 960, CARD_SIZES);

      const c = document.createElement('figcaption');
      c.textContent = p.caption;
      f.append(meta, im, c);
      const openIt = () => open(p, i);
      f.onclick = openIt;
      f.onkeydown = e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openIt(); }
      };
      g.appendChild(f);
    });
  }

  function buildWrap() {
    wrap = document.createElement('div');
    wrap.className = 'pc-wrap';
    wrap.innerHTML =
      '<div class="pc-scene"><div class="pc-card">' +
      '<i class="pc-edge pc-e-t"></i><i class="pc-edge pc-e-b"></i><i class="pc-edge pc-e-l"></i><i class="pc-edge pc-e-r"></i>' +
      '<div class="pc-face pc-front"><img alt=""><span class="pc-fx pc-glare"></span><span class="pc-fx pc-shine"></span></div>' +
      '<div class="pc-face pc-back"><img alt="mặt sau">' +
      '<div class="pc-note-card">' +
      '<span class="pc-note-head"></span>' +
      '<div class="pc-note-body"><p class="pc-note-text"></p></div>' +
      '<span class="pc-note-foot"><i></i><b></b><i></i></span>' +
      '</div>' +
      '<span class="pc-fx pc-glare"></span><span class="pc-fx pc-shine"></span></div>' +
      '</div></div>' +
      '<p id="lbCap" class="script" aria-live="polite"></p>' +
      '<p class="pc-tip">Kéo để xoay 3D · Chạm để lật xem lưu bút mặt sau</p>';
    lb.prepend(wrap);
    scene = wrap.querySelector('.pc-scene');
    card = scene.querySelector('.pc-card');

    wrap.querySelectorAll('.pc-face img').forEach(img => {
      img.addEventListener('imgfail', () => img.closest('.pc-face').classList.add('no-img'));
    });
    const front = wrap.querySelector('.pc-front img');
    front.addEventListener('load', () => {
      if (front.dataset.token !== String(loadToken)) return;
      if (front.naturalWidth && front.naturalHeight) applyRatio(front.naturalWidth / front.naturalHeight);
    });
    bind();
  }

  function fit() {
    if (!scene) return;
    const vv = window.visualViewport;
    const vw = (vv && vv.width) || innerWidth;
    const vh = (vv && vv.height) || innerHeight;
    const cs = getComputedStyle(lb);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    const availW = Math.max(100, vw - padX);
    const availH = Math.max(100, vh - padY);
    const ui = vh < 520 ? 105 : 148;
    const sideReserve = vh < 520 ? 84 : 0;
    const ratio = st.ratio || .778;
    const w = Math.max(100, Math.min(availW - sideReserve, 620, (availH - ui) * ratio));
    scene.style.setProperty('--pcw', w.toFixed(1) + 'px');
    scene.style.setProperty('--pc-ratio', ratio.toFixed(4));
    st.w = w;
    st.h = w / ratio;
  }

  function applyRatio(ratio) {
    if (!ratio || !isFinite(ratio)) return;
    st.ratio = ratio;
    if (current) current.ratio = ratio;
    fit();
  }

  function open(p, index) {
    if (!wrap) buildWrap();
    current = p;
    const idx = Number.isInteger(index) ? index : CONFIG.photos.indexOf(p);
    const front = wrap.querySelector('.pc-front img');
    const back = wrap.querySelector('.pc-back img');
    wrap.querySelectorAll('.pc-face').forEach(f => f.classList.remove('no-img'));

    wrap.querySelector('#lbCap').textContent = p.caption;
    front.alt = p.caption;

    const headEl = wrap.querySelector('.pc-note-head');
    const noteEl = wrap.querySelector('.pc-note-text');
    const backFace = wrap.querySelector('.pc-back');
    const numStr = String((idx >= 0 ? idx : 0) + 1).padStart(2, '0');
    if (headEl) headEl.textContent = 'Kỷ niệm No. ' + numStr;
    if (noteEl) noteEl.textContent = p.note || '';
    if (backFace) backFace.classList.toggle('has-note', Boolean(p.note));

    st.ratio = p.ratio || .778;
    fit();

    front.dataset.token = String(++loadToken);
    setPhoto(front, p.src, 1200, LIGHTBOX_SIZES);
    setPhoto(back, p.back || BACK, 800, LIGHTBOX_SIZES);
    if (front.complete && front.naturalWidth) applyRatio(front.naturalWidth / front.naturalHeight);
    if (idx >= 0) {
      preloadLightbox(idx + 1);
      preloadLightbox(idx - 1);
    }

    Object.assign(st, {
      yaw: 0, pitch: 0, vy: 0, vp: 0, tx: 0, ty: 0, px: 0, py: 0,
      hover: false, dragging: false, goal: null, idle: 1, ph: Math.random() * Math.PI * 2,
      hintOn: !reduceMotion, hintT: 0, hy: 0, hp: 0
    });
    on = true;
    lb.classList.add('on');
    document.body.classList.add('lb-open');
    last = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
    if (typeof Sound !== 'undefined' && Sound.blip) Sound.blip(idx >= 0 ? idx : 0);
    document.dispatchEvent(new CustomEvent('gallery:open', { detail: { index: idx } }));
  }

  function close() {
    if (!on) return;
    on = false;
    lb.classList.remove('on');
    document.body.classList.remove('lb-open');
    cancelAnimationFrame(raf);
    document.dispatchEvent(new Event('gallery:close'));
  }

  function flip() {
    stopHint();
    st.vy = st.vp = 0;
    const nextYaw = (Math.round(st.yaw / 180) + 1) * 180;
    st.goal = { yaw: nextYaw, pitch: Math.round(st.pitch / 360) * 360 };
    const toBack = Math.abs((((nextYaw % 360) + 360) % 360) - 180) < 90;
    if (typeof Sound !== 'undefined' && Sound.cardFlip) Sound.cardFlip(toBack);
  }
  function reset() { stopHint(); st.vy = st.vp = 0; st.goal = { yaw: Math.round(st.yaw / 360) * 360, pitch: Math.round(st.pitch / 360) * 360 }; }

  function bind() {
    let drag = null, lastTap = 0, tapTimer = 0;
    lb.onclick = e => { if (!scene || !scene.contains(e.target)) close(); };
    addEventListener('keydown', esc);

    scene.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (drag) return;
      stopHint();
      drag = { id: e.pointerId, lx: e.clientX, ly: e.clientY, lt: performance.now(), sx: e.clientX, sy: e.clientY, moved: false };
      st.dragging = true; st.goal = null; st.vy = st.vp = 0;
      try { scene.setPointerCapture(e.pointerId); } catch (_) {}
    });
    scene.addEventListener('pointermove', e => {
      if (drag && e.pointerId === drag.id) {
        const now = performance.now();
        const dx = e.clientX - drag.lx, dy = e.clientY - drag.ly;
        const dt = Math.max(1, now - drag.lt) / 1000;
        if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > C.tapSlop) { drag.moved = true; clearTimeout(tapTimer); }
        const dYaw = dx * C.drag, dPitch = -dy * C.drag;
        st.yaw += dYaw; st.pitch += dPitch;
        st.vy = clamp(st.vy * .5 + dYaw / dt * .5, -C.maxSpin, C.maxSpin);
        st.vp = clamp(st.vp * .5 + dPitch / dt * .5, -C.maxSpin, C.maxSpin);
        drag.lx = e.clientX; drag.ly = e.clientY; drag.lt = now;
      } else if (!drag && e.pointerType === 'mouse') {
        const r = scene.getBoundingClientRect();
        st.px = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1);
        st.py = clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1);
        st.hover = true;
      }
    });
    const up = e => {
      if (!drag || e.pointerId !== drag.id) return;
      const now = performance.now();
      if (now - drag.lt > 90) st.vy = st.vp = 0;
      if (!drag.moved) {
        if (now - lastTap < C.tapMs) { lastTap = 0; clearTimeout(tapTimer); reset(); }
        else { lastTap = now; tapTimer = setTimeout(flip, C.tapMs); }
      } else lastTap = 0;
      st.dragging = false; drag = null;
      try { scene.releasePointerCapture(e.pointerId); } catch (_) {}
    };
    scene.addEventListener('pointerup', up);
    scene.addEventListener('pointercancel', up);
    scene.addEventListener('pointerleave', () => st.hover = false);
    scene.addEventListener('contextmenu', e => e.preventDefault());
  }
  const esc = e => e.key === 'Escape' && close();

  function step(dt, t) {
    if (st.goal) {
      const k = 1 - Math.exp(-C.goalRate * dt);
      st.yaw += (st.goal.yaw - st.yaw) * k;
      st.pitch += (st.goal.pitch - st.pitch) * k;
      if (Math.abs(st.goal.yaw - st.yaw) < .05 && Math.abs(st.goal.pitch - st.pitch) < .05) {
        st.yaw = ((st.goal.yaw % 360) + 360) % 360;
        st.pitch = ((st.goal.pitch % 360) + 360) % 360;
        st.goal = null;
      }
    } else if (!st.dragging) {
      st.yaw += st.vy * dt; st.pitch += st.vp * dt;
      const damp = Math.exp(-C.damping * dt);
      st.vy *= damp; st.vp *= damp;
      if (Math.abs(st.vy) < 1) st.vy = 0;
      if (Math.abs(st.vp) < 1) st.vp = 0;
    }

    if (st.hintOn && !st.dragging && !st.goal) {
      st.hintT += dt;
      const [hy, hp] = evalHint(st.hintT);
      st.hy = hy;
      st.hp = hp;
    }

    let tx = 0, ty = 0;
    if (!st.dragging && st.hover) { tx = -st.py * C.hoverTilt; ty = st.px * C.hoverTilt; }
    const k = 1 - Math.exp(-C.tiltRate * dt);
    st.tx += (tx - st.tx) * k;
    st.ty += (ty - st.ty) * k;
    const idleTarget = st.dragging || st.goal ? .3 : 1;
    st.idle += (idleTarget - st.idle) * k;

    render(t);
  }

  function render(t) {
    const amp = reduceMotion ? 0 : st.idle;
    const w = st.w || (scene && scene.clientWidth);
    if (!w) return;
    const fy = Math.sin(t * 1.08 + st.ph) * C.floatAmp * w * amp;
    const frx = Math.sin(t * .78 + st.ph) * 1.4 * amp;
    const fry = Math.cos(t * .63 + st.ph) * 1.9 * amp;
    const rx = st.pitch + st.hp + st.tx + frx;
    const ry = st.yaw + st.hy + st.ty + fry;
    card.style.transform = `translate3d(0,${fy.toFixed(2)}px,0) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg)`;

    const devX = wrapDev(rx), devY = wrapDev(ry);
    const nx = clamp(devY / 32, -1, 1), ny = clamp(-devX / 32, -1, 1);
    const facing = Math.cos(devX * RAD) * Math.cos(devY * RAD);
    const mag = Math.min(1, Math.hypot(devX, devY) / 35);
    const s = card.style;
    s.setProperty('--mx', (50 + nx * 50).toFixed(1) + '%');
    s.setProperty('--my', (50 + ny * 50).toFixed(1) + '%');
    s.setProperty('--sx', (50 - nx * 30).toFixed(1) + '%');
    s.setProperty('--glare', (facing * (.28 + .68 * mag)).toFixed(3));
  }

  function loop(now) {
    if (!on) return;
    const dt = Math.min(.05, (now - last) / 1000 || .016);
    last = now;
    step(dt, now / 1000);
    raf = requestAnimationFrame(loop);
  }

  const refit = () => { if (on) fit(); };
  addEventListener('resize', refit);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', refit);
  document.addEventListener('visibilitychange', () => {
    if (!on) return;
    if (document.hidden) cancelAnimationFrame(raf);
    else { last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); }
  });

  return { build, open, close, preloadAll, preloadLightbox };
})();
