/* ==========================================================================
   /co-ma-la-duoc — Hệ thống âm thanh Web Audio tinh tế (Hộp nhạc & Chuông pha lê)
   Không cần file MP3 ngoài, siêu nhẹ, tự kích hoạt mượt ngay thao tác chạm đầu tiên.
   ========================================================================== */
(() => {
  "use strict";

  const cfg = (window.CMLD_CONFIG && window.CMLD_CONFIG.sound) || {};

  let ctx = null;
  let master = null;
  let ambBus = null;
  let sfxBus = null;
  let noiseBuf = null;
  let enabled = cfg.enabled !== false;
  let ambientStarted = false;
  let ambInterval = 0;
  let chimeTimer = 0;
  let bar = 0;
  let nextBar = 0;

  let lastHoverAt = 0;
  let lastSnapAt = 0;
  let lastTypeAt = 0;
  let lastDragAt = 0;

  // Hợp âm Fmaj9 -> Em7 -> Dm9 -> Bbmaj9 ấm áp, lãng mạn
  const CHORDS = [
    [53, 69, 72, 76, 79],
    [52, 67, 71, 74, 79],
    [50, 65, 69, 72, 76],
    [46, 65, 69, 72, 74],
  ];
  const ARP_PATTERN = [1, 2, 3, 4, 3, 2, 4, 2];
  const BAR_SEC = 5.4;

  // Thang âm ngũ cung F trưởng trong trẻo cho hiệu ứng tương tác
  const PENTA = [65, 67, 69, 72, 74, 77, 79, 81, 84, 86, 89];

  const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function updateButtonUI() {
    const btn = document.getElementById("btn-sound");
    if (!btn) return;
    const active = enabled;
    btn.setAttribute("aria-pressed", String(active));
    btn.classList.toggle("is-muted", !active);
    btn.title = active ? "Âm thanh: Đang bật (nhấn để tắt)" : "Âm thanh: Đang tắt (nhấn để bật)";
    btn.setAttribute("aria-label", btn.title);
  }

  function buildNoiseBuffer(c) {
    const len = Math.floor(c.sampleRate * 0.6);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      // Lọc nhẹ sang pink-like noise êm tai, không chói
      lastOut = (lastOut + 0.06 * white) / 1.06;
      data[i] = lastOut * 2.4;
    }
    return buf;
  }

  function ensureContext() {
    if (ctx) {
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
    } catch (_) {
      return null;
    }

    const masterVol = cfg.masterVolume ?? 0.55;
    master = ctx.createGain();
    master.gain.value = enabled ? masterVol : 0;
    master.connect(ctx.destination);

    // Không gian vang ấm áp (stereo-feel dual soft delay + lowpass)
    const d1 = ctx.createDelay(1.2);
    const d2 = ctx.createDelay(1.2);
    d1.delayTime.value = 0.37;
    d2.delayTime.value = 0.53;

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 2150;

    const fb = ctx.createGain();
    fb.gain.value = 0.32;

    const wet = ctx.createGain();
    wet.gain.value = 0.48;

    d1.connect(lp);
    lp.connect(d2);
    d2.connect(fb);
    fb.connect(d1);
    lp.connect(wet);
    d2.connect(wet);
    wet.connect(master);

    ambBus = ctx.createGain();
    ambBus.gain.value = cfg.ambientVolume ?? 0.16;
    ambBus.connect(master);
    ambBus.connect(d1);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = cfg.sfxVolume ?? 0.42;
    sfxBus.connect(master);
    sfxBus.connect(d1);

    noiseBuf = buildNoiseBuffer(ctx);

    if (cfg.ambient !== false) startAmbient();
    return ctx;
  }

  function canPlay() {
    if (!enabled) return false;
    const c = ensureContext();
    return Boolean(c && c.state === "running");
  }

  /* ----- Bộ phát nốt chuông pha lê / hộp nhạc êm dịu ----- */
  function bell(freq, when, vol = 0.08, dur = 1.1, type = "sine", bus = sfxBus, overtone = 0.22) {
    if (!ctx) return;
    const t = Math.max(ctx.currentTime, when);

    const o1 = ctx.createOscillator();
    const g1 = ctx.createGain();
    o1.type = type;
    o1.frequency.setValueAtTime(freq, t);

    g1.gain.setValueAtTime(0.0001, t);
    g1.gain.linearRampToValueAtTime(vol, t + 0.014);
    g1.gain.exponentialRampToValueAtTime(0.0006, t + dur);

    o1.connect(g1);
    g1.connect(bus || sfxBus);
    o1.start(t);
    o1.stop(t + dur + 0.05);

    if (overtone > 0 && freq * 2 < 7500) {
      const o2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      o2.type = "sine";
      o2.frequency.setValueAtTime(freq * 2, t);
      g2.gain.setValueAtTime(0.0001, t);
      g2.gain.linearRampToValueAtTime(vol * overtone, t + 0.008);
      g2.gain.exponentialRampToValueAtTime(0.0004, t + dur * 0.42);
      o2.connect(g2);
      g2.connect(bus || sfxBus);
      o2.start(t);
      o2.stop(t + dur * 0.45 + 0.04);
    }
  }

  /* ----- Luồng gió nhẹ cho chuyển cảnh / lật thẻ ----- */
  function breeze(dur = 0.22, fStart = 650, fEnd = 1200, vol = 0.032) {
    if (!ctx || !noiseBuf) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(fStart, t);
    bp.frequency.exponentialRampToValueAtTime(Math.max(120, fEnd), t + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.32);
    g.gain.exponentialRampToValueAtTime(0.0004, t + dur);

    src.connect(bp);
    bp.connect(g);
    g.connect(sfxBus);
    src.start(t);
    src.stop(t + dur + 0.03);
  }

  /* ----- Nhạc nền hộp nhạc du dương cực nhẹ ----- */
  function scheduleAmbientBar() {
    if (!ctx || ctx.state !== "running") return;
    while (nextBar < ctx.currentTime + 1.6) {
      const ch = CHORDS[bar % CHORDS.length];
      const t0 = nextBar;

      // Đệm ấm ở quãng trầm
      [0, 7].forEach((semi, idx) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        const v = 0.032 / (idx + 1);
        o.type = "sine";
        o.frequency.value = midiToFreq(ch[0] + semi);
        o.detune.value = idx ? 5 : -5;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(v, t0 + 1.8);
        g.gain.setValueAtTime(v, t0 + BAR_SEC - 1.4);
        g.gain.linearRampToValueAtTime(0.0001, t0 + BAR_SEC);
        o.connect(g);
        g.connect(ambBus);
        o.start(t0);
        o.stop(t0 + BAR_SEC + 0.08);
      });

      // Các nốt gảy rải thưa nhẹ nhàng
      ARP_PATTERN.forEach((pIdx, step) => {
        if (Math.random() < 0.72) {
          const noteTime = t0 + (step * BAR_SEC) / 8;
          bell(midiToFreq(ch[pIdx]), noteTime, 0.048, 1.55, "triangle", ambBus, 0.14);
        }
      });

      bar++;
      nextBar += BAR_SEC;
    }
  }

  function scheduleWindChime() {
    clearTimeout(chimeTimer);
    chimeTimer = setTimeout(() => {
      if (ctx && ctx.state === "running" && enabled) {
        const hi = [77, 81, 84, 86, 88, 89, 93];
        const count = 1 + ((Math.random() * 2) | 0);
        const now = ctx.currentTime + 0.05;
        for (let i = 0; i < count; i++) {
          const m = hi[(Math.random() * hi.length) | 0];
          bell(midiToFreq(m), now + i * 0.26, 0.032, 2.1, "sine", ambBus, 0.18);
        }
      }
      scheduleWindChime();
    }, 8500 + Math.random() * 8500);
  }

  function startAmbient() {
    if (ambientStarted || !ctx) return;
    ambientStarted = true;
    bar = 0;
    nextBar = ctx.currentTime + 0.25;
    scheduleAmbientBar();
    ambInterval = setInterval(scheduleAmbientBar, 450);
    scheduleWindChime();
  }

  /* ----- API hiệu ứng âm thanh cho từng chuyển động ----- */
  const Sound = {
    unlock() {
      const c = ensureContext();
      if (c && c.state === "suspended") {
        c.resume().catch(() => {});
      }
      updateButtonUI();
    },

    toggle() {
      enabled = !enabled;
      const c = ensureContext();
      updateButtonUI();
      if (!c || !master) return;
      if (enabled && c.state === "suspended") c.resume().catch(() => {});
      const t = c.currentTime;
      const target = enabled ? (cfg.masterVolume ?? 0.55) : 0;
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(target, t + 0.32);
      if (enabled) {
        bell(midiToFreq(77), t + 0.04, 0.06, 0.55, "sine", sfxBus, 0.2);
        bell(midiToFreq(84), t + 0.14, 0.055, 0.7, "sine", sfxBus, 0.2);
      }
    },

    hover() {
      const now = performance.now();
      if (now - lastHoverAt < 95 || !canPlay()) return;
      lastHoverAt = now;
      const notes = [86, 88, 89, 93];
      const m = notes[(Math.random() * notes.length) | 0];
      bell(midiToFreq(m), ctx.currentTime, 0.018, 0.16, "sine", sfxBus, 0);
    },

    click() {
      if (!canPlay()) return;
      const t = ctx.currentTime;
      bell(midiToFreq(77), t, 0.065, 0.35, "triangle", sfxBus, 0.2);
      bell(midiToFreq(84), t + 0.065, 0.055, 0.48, "sine", sfxBus, 0.18);
    },

    transition(forward = true) {
      if (!canPlay()) return;
      const t = ctx.currentTime;
      breeze(0.28, forward ? 520 : 980, forward ? 1180 : 480, 0.026);
      const seq = forward ? [65, 69, 72, 76] : [76, 72, 69];
      seq.forEach((m, i) => {
        bell(midiToFreq(m), t + 0.04 + i * 0.075, 0.048, 0.85, "sine", sfxBus, 0.18);
      });
    },

    sketch(stepIndex = 0) {
      if (!canPlay()) return;
      const m = PENTA[stepIndex % PENTA.length];
      bell(midiToFreq(m), ctx.currentTime, 0.042, 0.75, "triangle", sfxBus, 0.16);
    },

    pieceSnap(progress = 0) {
      const now = performance.now();
      if (now - lastSnapAt < 72 || !canPlay()) return;
      lastSnapAt = now;
      const idx = Math.min(PENTA.length - 1, Math.max(0, Math.round(progress * (PENTA.length - 1))));
      const m = PENTA[idx];
      bell(midiToFreq(m), ctx.currentTime, 0.028, 0.22, "triangle", sfxBus, 0.12);
    },

    puzzleComplete() {
      if (!canPlay()) return;
      const t = ctx.currentTime;
      breeze(0.36, 620, 1500, 0.03);
      [65, 69, 72, 76, 79, 84].forEach((m, i) => {
        bell(midiToFreq(m), t + i * 0.075, 0.068, 1.35, "sine", sfxBus, 0.25);
      });
    },

    flip(toBack = true) {
      if (!canPlay()) return;
      const t = ctx.currentTime;
      breeze(0.22, toBack ? 580 : 1080, toBack ? 1160 : 560, 0.03);
      const pair = toBack ? [76, 81] : [81, 77];
      bell(midiToFreq(pair[0]), t + 0.02, 0.052, 0.5, "sine", sfxBus, 0.15);
      bell(midiToFreq(pair[1]), t + 0.1, 0.058, 0.68, "sine", sfxBus, 0.18);
    },

    dragShimmer(speed = 0) {
      const now = performance.now();
      if (speed < 180 || now - lastDragAt < 180 || !canPlay()) return;
      lastDragAt = now;
      const m = PENTA[4 + ((Math.random() * 5) | 0)];
      bell(midiToFreq(m), ctx.currentTime, 0.016, 0.28, "sine", sfxBus, 0);
    },

    candleLight() {
      if (!canPlay()) return;
      const t = ctx.currentTime;
      breeze(0.24, 900, 1850, 0.024);
      [72, 77, 81, 84, 88].forEach((m, i) => {
        bell(midiToFreq(m), t + i * 0.055, 0.052, 1.15, "sine", sfxBus, 0.24);
      });
    },

    typeKey(charIndex = 0) {
      const now = performance.now();
      if (now - lastTypeAt < 46 || !canPlay()) return;
      lastTypeAt = now;
      const softScale = [72, 74, 76, 77, 79, 81, 84];
      const m = softScale[(charIndex * 3 + ((Math.random() * 2) | 0)) % softScale.length];
      bell(midiToFreq(m), ctx.currentTime, 0.021, 0.13, "triangle", sfxBus, 0.08);
    },

    birthdayMelody() {
      if (!canPlay()) return;
      const t = ctx.currentTime + 0.08;
      // Giai điệu hộp nhạc "Happy Birthday" câu mở đầu dịu dàng, sâu lắng
      const notes = [
        [72, 0.0, 0.34],
        [72, 0.36, 0.22],
        [74, 0.62, 0.58],
        [72, 1.24, 0.58],
        [77, 1.86, 0.62],
        [76, 2.52, 1.35],
      ];
      notes.forEach(([m, offset, dur]) => {
        bell(midiToFreq(m), t + offset, 0.072, dur + 0.55, "sine", sfxBus, 0.26);
      });
      // Hợp âm nền nhẹ đỡ câu kết
      [60, 64, 67].forEach((m) => {
        bell(midiToFreq(m), t + 2.52, 0.032, 1.8, "triangle", sfxBus, 0);
      });
    },
  };

  // Tự mở khóa AudioContext ở thao tác người dùng đầu tiên
  const unlockOnce = () => {
    Sound.unlock();
  };
  ["pointerdown", "keydown", "touchstart"].forEach((ev) => {
    addEventListener(ev, unlockOnce, { passive: true });
  });

  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.hidden && ctx.state === "running") {
      ctx.suspend().catch(() => {});
    } else if (!document.hidden && enabled && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
  });

  window.CMLDSound = Sound;
})();
