/* ==========================================================================
   /co-ma-la-duoc — Hệ thống âm thanh chuẩn Media Playback:
   - Nhạc nền: HTML5 <audio autoplay loop> (comaladuoc.mp3), cấu hình
     navigator.audioSession.type = "playback" + MediaSession API để vượt chế
     độ im lặng trên điện thoại và tự động phát ngay khi truy cập trang.
   - Hiệu ứng chuyển động & xuất hiện (SFX): Web Audio giọng Fa trưởng (F Major)
     qua Presence High-Shelf + DynamicsCompressor mềm, tách bạch tinh tế trên
     nền comaladuoc.mp3 mà không lấn át nhạc nền.
   ========================================================================== */
(() => {
  "use strict";

  const cfg = (window.CMLD_CONFIG && window.CMLD_CONFIG.sound) || {};
  const TARGET_BGM_VOLUME =
    typeof cfg.musicVolume === "number" && Number.isFinite(cfg.musicVolume)
      ? Math.min(1, Math.max(0.05, cfg.musicVolume))
      : 0.72;
  const MASTER_SFX_GAIN =
    typeof cfg.masterVolume === "number" && Number.isFinite(cfg.masterVolume)
      ? Math.min(1, Math.max(0.1, cfg.masterVolume))
      : 0.68;

  const GESTURE_EVENTS = [
    "pointerdown",
    "pointerup",
    "mousedown",
    "mouseup",
    "touchstart",
    "touchend",
    "click",
    "keydown",
  ];

  let ctx = null;
  let master = null;
  let ambBus = null;
  let sfxBus = null;
  let noiseBuf = null;

  let enabled = cfg.enabled !== false;
  let userMuted = !enabled;
  let autoplayBlocked = false;
  let hasPlayedOnce = false;

  let bgAudio = null;
  let isVolumeWritable = true;
  let playInFlight = false;
  let internalPause = false;
  let gestureListenersAttached = false;
  let mediaSessionHandlersBound = false;
  let mp3Failed = false;
  let fadeRaf = 0;

  let ambientStarted = false;
  let ambInterval = 0;
  let chimeTimer = 0;
  let bar = 0;
  let nextBar = 0;

  let lastHoverAt = 0;
  let lastSnapAt = 0;
  let lastTypeAt = 0;
  let lastDragAt = 0;

  // Hợp âm dự phòng Fmaj9 -> Em7 -> Dm9 -> Bbmaj9 (chỉ dùng nếu không tải được file mp3)
  const CHORDS = [
    [53, 69, 72, 76, 79],
    [52, 67, 71, 74, 79],
    [50, 65, 69, 72, 76],
    [46, 65, 69, 72, 74],
  ];
  const ARP_PATTERN = [1, 2, 3, 4, 3, 2, 4, 2];
  const BAR_SEC = 5.4;

  // Thang âm ngũ cung Fa trưởng (F Major) đồng bộ tuyệt đối với comaladuoc.mp3
  const PENTA = [65, 67, 69, 72, 74, 77, 79, 81, 84, 86, 89];

  const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

  /* ------------------------------------------------------------------------
     Cấu hình luồng âm thanh Media Playback (vượt chế độ im lặng trên iPhone)
     ------------------------------------------------------------------------ */
  function configureAudioSession() {
    try {
      if (typeof navigator !== "undefined" && "audioSession" in navigator && navigator.audioSession) {
        if (navigator.audioSession.type !== "playback") {
          navigator.audioSession.type = "playback";
        }
      }
    } catch (_) {}
  }

  function resolveUrl(src) {
    try {
      return new URL(src, window.location.href).href;
    } catch (_) {
      return src;
    }
  }

  function updateButtonUI() {
    const btn = document.getElementById("btn-sound");
    if (!btn) return;
    const active = enabled;
    const standby = active && autoplayBlocked;
    btn.setAttribute("aria-pressed", String(active));
    btn.classList.toggle("is-muted", !active);
    btn.classList.toggle("is-standby", standby);
    btn.title = !active
      ? "Âm thanh: Đang tắt (nhấn để bật)"
      : standby
        ? "Chạm bất kỳ đâu để phát nhạc nền"
        : "Âm thanh: Đang phát (nhấn để tắt)";
    btn.setAttribute("aria-label", btn.title);
  }

  /* ------------------------------------------------------------------------
     Media Session API — Trình phát nhạc chuẩn hệ điều hành
     ------------------------------------------------------------------------ */
  function syncMediaSession(isPlaying) {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !navigator.mediaSession) {
      return;
    }
    const ms = navigator.mediaSession;

    if (typeof window.MediaMetadata === "function") {
      try {
        const imgSrc = document.body && document.body.dataset ? document.body.dataset.puzzleImage : "";
        const artwork = imgSrc ? [{ src: resolveUrl(imgSrc), sizes: "512x512", type: "image/webp" }] : [];
        ms.metadata = new window.MediaMetadata({
          title: "Có mã là được — Nhạc nền",
          artist: "pupu’s gift",
          album: "Giải · Chương IV",
          artwork,
        });
      } catch (_) {}
    }

    try {
      ms.playbackState = isPlaying ? "playing" : "paused";
    } catch (_) {}

    if (bgAudio && typeof ms.setPositionState === "function") {
      try {
        const dur = bgAudio.duration;
        if (Number.isFinite(dur) && dur > 0) {
          ms.setPositionState({
            duration: dur,
            playbackRate: bgAudio.playbackRate || 1,
            position: Math.min(dur, Math.max(0, bgAudio.currentTime || 0)),
          });
        }
      } catch (_) {}
    }

    if (!mediaSessionHandlersBound && typeof ms.setActionHandler === "function") {
      mediaSessionHandlersBound = true;
      const bindAction = (action, handler) => {
        try {
          ms.setActionHandler(action, handler);
        } catch (_) {}
      };
      bindAction("play", () => setEnabled(true));
      bindAction("pause", () => setEnabled(false));
      bindAction("stop", () => setEnabled(false));
    }
  }

  /* ------------------------------------------------------------------------
     Điều chỉnh âm lượng êm ái trên Desktop & Android (iOS dùng âm lượng cứng)
     ------------------------------------------------------------------------ */
  function cancelVolumeFade() {
    if (fadeRaf) {
      cancelAnimationFrame(fadeRaf);
      fadeRaf = 0;
    }
  }

  function detectWritableVolume(audioEl) {
    if (!audioEl) return false;
    const prev = audioEl.volume;
    try {
      const probe = prev > 0.5 ? 0.45 : 0.55;
      audioEl.volume = probe;
      const writable = Math.abs(audioEl.volume - prev) > 0.001;
      audioEl.volume = prev;
      return writable;
    } catch (_) {
      return false;
    }
  }

  function fadeBgmVolume(targetVol, durMs, onDone) {
    cancelVolumeFade();
    if (!bgAudio) {
      if (onDone) onDone();
      return;
    }
    const clampedTarget = Math.min(1, Math.max(0, targetVol));
    if (!isVolumeWritable || durMs <= 16) {
      try {
        bgAudio.volume = clampedTarget;
      } catch (_) {}
      if (onDone) onDone();
      return;
    }

    const fromVol = bgAudio.volume;
    const start = performance.now();
    function step(now) {
      const p = Math.min(1, (now - start) / durMs);
      const eased = 1 - Math.pow(1 - p, 2);
      try {
        bgAudio.volume = Math.min(1, Math.max(0, fromVol + (clampedTarget - fromVol) * eased));
      } catch (_) {}
      if (p < 1) {
        fadeRaf = requestAnimationFrame(step);
      } else {
        fadeRaf = 0;
        if (onDone) onDone();
      }
    }
    fadeRaf = requestAnimationFrame(step);
  }

  /* ------------------------------------------------------------------------
     Thẻ <audio> thuần Media Pipeline (không qua createMediaElementSource)
     ------------------------------------------------------------------------ */
  function getMusicSrc() {
    const domEl = document.getElementById("cmld-bgm");
    const domSrc = domEl && domEl.getAttribute("src");
    if (domSrc) return domSrc;
    return cfg.music || "/static/audio/comaladuoc.mp3";
  }

  function ensureBgmElement() {
    if (bgAudio) return bgAudio;
    const src = getMusicSrc();
    if (!src) return null;

    let el = document.getElementById("cmld-bgm");
    if (!el) {
      el = document.createElement("audio");
      el.id = "cmld-bgm";
      el.hidden = true;
      el.setAttribute("aria-hidden", "true");
      (document.body || document.documentElement).appendChild(el);
    }

    el.preload = "auto";
    el.autoplay = true;
    el.loop = true;
    el.playsInline = true;
    el.setAttribute("playsinline", "");
    el.setAttribute("webkit-playsinline", "");
    el.muted = false;

    if (!el.getAttribute("src") || resolveUrl(el.getAttribute("src")) !== resolveUrl(src)) {
      el.src = src;
    }

    bgAudio = el;
    isVolumeWritable = detectWritableVolume(bgAudio);
    if (isVolumeWritable) {
      try {
        bgAudio.volume = TARGET_BGM_VOLUME;
      } catch (_) {}
    }

    bgAudio.addEventListener("loadedmetadata", () => {
      if (!bgAudio.paused) syncMediaSession(true);
    });

    const retryWhenReady = () => {
      if (enabled && !userMuted && !hasPlayedOnce && bgAudio.paused && !playInFlight && !mp3Failed) {
        startBgmPlayback({ fadeInMs: 0 });
      }
    };
    bgAudio.addEventListener("loadeddata", retryWhenReady);
    bgAudio.addEventListener("canplay", retryWhenReady);

    bgAudio.addEventListener("playing", () => {
      hasPlayedOnce = true;
      mp3Failed = false;
      playInFlight = false;
      autoplayBlocked = false;
      removeGestureUnlockListeners();
      if (isVolumeWritable && !fadeRaf) {
        try {
          bgAudio.volume = TARGET_BGM_VOLUME;
        } catch (_) {}
      }
      syncMediaSession(true);
      updateButtonUI();
    });

    bgAudio.addEventListener("pause", () => {
      playInFlight = false;
      if (bgAudio.ended) return;
      syncMediaSession(false);

      if (hasPlayedOnce && !internalPause && document.visibilityState === "visible" && enabled && !autoplayBlocked) {
        userMuted = true;
        enabled = false;
        syncMasterGain();
      }
      internalPause = false;
      updateButtonUI();
    });

    bgAudio.addEventListener("ended", () => {
      playInFlight = false;
      if (!enabled || userMuted) return;
      try {
        bgAudio.currentTime = 0;
      } catch (_) {}
      startBgmPlayback({ fadeInMs: 0 });
    });

    bgAudio.addEventListener("error", () => {
      playInFlight = false;
      mp3Failed = true;
      if (enabled && !userMuted) startFallbackAmbient();
    });

    return bgAudio;
  }

  function startBgmPlayback({ fadeInMs = 0 } = {}) {
    if (!enabled || userMuted) return;
    if (mp3Failed) {
      startFallbackAmbient();
      return;
    }

    configureAudioSession();
    const el = ensureBgmElement();
    if (!el) {
      startFallbackAmbient();
      return;
    }
    cancelVolumeFade();

    if (!el.paused && !el.ended) {
      hasPlayedOnce = true;
      autoplayBlocked = false;
      removeGestureUnlockListeners();
      if (isVolumeWritable) fadeBgmVolume(TARGET_BGM_VOLUME, Math.min(fadeInMs, 240));
      syncMediaSession(true);
      updateButtonUI();
      return;
    }
    if (playInFlight) return;

    internalPause = false;
    el.muted = false;
    if (isVolumeWritable) {
      try {
        el.volume = fadeInMs > 0 ? TARGET_BGM_VOLUME * 0.65 : TARGET_BGM_VOLUME;
      } catch (_) {}
    }

    playInFlight = true;
    let playPromise;
    try {
      playPromise = el.play();
    } catch (_) {
      playInFlight = false;
      autoplayBlocked = true;
      attachGestureUnlockListeners();
      updateButtonUI();
      return;
    }

    if (playPromise && typeof playPromise.then === "function") {
      playPromise
        .then(() => {
          hasPlayedOnce = true;
          playInFlight = false;
          autoplayBlocked = false;
          removeGestureUnlockListeners();
          if (isVolumeWritable) {
            if (fadeInMs > 0) fadeBgmVolume(TARGET_BGM_VOLUME, fadeInMs);
            else {
              try {
                el.volume = TARGET_BGM_VOLUME;
              } catch (_) {}
            }
          }
          syncMediaSession(true);
          updateButtonUI();
        })
        .catch((err) => {
          playInFlight = false;
          if (err && err.name === "AbortError") return;
          autoplayBlocked = true;
          attachGestureUnlockListeners();
          updateButtonUI();
        });
    } else {
      hasPlayedOnce = true;
      playInFlight = false;
      autoplayBlocked = false;
      removeGestureUnlockListeners();
      if (isVolumeWritable) {
        if (fadeInMs > 0) fadeBgmVolume(TARGET_BGM_VOLUME, fadeInMs);
        else {
          try {
            el.volume = TARGET_BGM_VOLUME;
          } catch (_) {}
        }
      }
      syncMediaSession(true);
      updateButtonUI();
    }
  }

  function stopBgmPlayback({ fadeOutMs = 200 } = {}) {
    if (!bgAudio) return;
    playInFlight = false;
    if (bgAudio.paused) {
      syncMediaSession(false);
      return;
    }
    const doPause = () => {
      if (enabled && !userMuted) return;
      internalPause = true;
      try {
        bgAudio.pause();
      } catch (_) {}
      syncMediaSession(false);
    };
    if (isVolumeWritable && fadeOutMs > 0) {
      fadeBgmVolume(0, fadeOutMs, doPause);
    } else {
      doPause();
    }
  }

  /* ------------------------------------------------------------------------
     Mở khóa phát nhạc tức thì ngay ở thao tác đầu tiên nếu trình duyệt chặn autoplay
     ------------------------------------------------------------------------ */
  function onFirstUserGesture(e) {
    if (!enabled || userMuted) return;
    if (e && e.target && typeof e.target.closest === "function" && e.target.closest("#btn-sound")) {
      return;
    }
    configureAudioSession();
    startBgmPlayback({ fadeInMs: 0 });
    ensureContext();
  }

  function attachGestureUnlockListeners() {
    if (gestureListenersAttached) return;
    gestureListenersAttached = true;
    GESTURE_EVENTS.forEach((evt) => {
      window.addEventListener(evt, onFirstUserGesture, { capture: true, passive: true });
    });
  }

  function removeGestureUnlockListeners() {
    if (!gestureListenersAttached) return;
    gestureListenersAttached = false;
    GESTURE_EVENTS.forEach((evt) => {
      window.removeEventListener(evt, onFirstUserGesture, true);
    });
  }

  /* ------------------------------------------------------------------------
     Web Audio API cho hiệu ứng chuyển động & xuất hiện (SFX)
     Đường tín hiệu: sfxBus -> Presence High-Shelf (+1.8dB @ 2.6kHz) -> Compressor -> master
     ------------------------------------------------------------------------ */
  function syncMasterGain() {
    if (master && ctx) {
      master.gain.setTargetAtTime(enabled ? MASTER_SFX_GAIN : 0.0001, ctx.currentTime, 0.06);
    }
  }

  function buildNoiseBuffer(c) {
    const len = Math.floor(c.sampleRate * 0.8);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.14 * white) / 1.14;
      data[i] = lastOut * 2.2;
    }
    return buf;
  }

  function ensureContext() {
    if (!enabled) return null;
    configureAudioSession();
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

    // Không gian vang ấm áp dịu nhẹ
    const d1 = ctx.createDelay(1.2);
    const d2 = ctx.createDelay(1.2);
    d1.delayTime.value = 0.32;
    d2.delayTime.value = 0.48;

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 2350;

    const fb = ctx.createGain();
    fb.gain.value = 0.24;

    const wet = ctx.createGain();
    wet.gain.value = 0.28;

    const presence = ctx.createBiquadFilter();
    presence.type = "highshelf";
    presence.frequency.value = 2600;
    presence.gain.value = 1.8;

    let outNode = presence;
    if (typeof ctx.createDynamicsCompressor === "function") {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 16;
      comp.ratio.value = 4;
      comp.attack.value = 0.005;
      comp.release.value = 0.14;
      presence.connect(comp);
      outNode = comp;
    }

    master = ctx.createGain();
    master.gain.value = enabled ? MASTER_SFX_GAIN : 0.0001;

    d1.connect(lp);
    lp.connect(d2);
    d2.connect(fb);
    fb.connect(d1);
    lp.connect(wet);
    d2.connect(wet);
    wet.connect(presence);

    ambBus = ctx.createGain();
    ambBus.gain.value = cfg.ambientVolume ?? 0.16;
    ambBus.connect(presence);
    ambBus.connect(d1);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = cfg.sfxVolume ?? 1.0;
    sfxBus.connect(presence);
    sfxBus.connect(d1);

    outNode.connect(master);
    master.connect(ctx.destination);

    noiseBuf = buildNoiseBuffer(ctx);
    return ctx;
  }

  function canPlay() {
    if (!enabled) return false;
    const c = ensureContext();
    return Boolean(c);
  }

  /* ----- Bộ phát nốt chuông pha lê / hộp nhạc sắc gọn & hài hòa ----- */
  function bell(freq, when, vol = 0.09, dur = 1.05, type = "triangle", bus = sfxBus, overtone = 0.24) {
    if (!ctx || !bus) return;
    const t = Math.max(ctx.currentTime, when);

    const o1 = ctx.createOscillator();
    const g1 = ctx.createGain();
    o1.type = type;
    o1.frequency.setValueAtTime(freq, t);

    g1.gain.setValueAtTime(0.0001, t);
    g1.gain.linearRampToValueAtTime(vol, t + 0.011);
    g1.gain.exponentialRampToValueAtTime(0.0005, t + dur);

    o1.connect(g1);
    g1.connect(bus);
    o1.start(t);
    o1.stop(t + dur + 0.05);

    if (overtone > 0 && freq * 2 < 7800) {
      const o2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      o2.type = "sine";
      o2.frequency.setValueAtTime(freq * 2, t);
      g2.gain.setValueAtTime(0.0001, t);
      g2.gain.linearRampToValueAtTime(vol * overtone, t + 0.007);
      g2.gain.exponentialRampToValueAtTime(0.0004, t + dur * 0.48);
      o2.connect(g2);
      g2.connect(bus);
      o2.start(t);
      o2.stop(t + dur * 0.52 + 0.04);
    }
  }

  /* ----- Luồng gió giấy / chuyển cảnh rõ nhẹ ----- */
  function breeze(dur = 0.24, fStart = 720, fEnd = 1450, vol = 0.14) {
    if (!ctx || !noiseBuf || !sfxBus) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 1.45;
    bp.frequency.setValueAtTime(fStart, t);
    bp.frequency.exponentialRampToValueAtTime(Math.max(120, fEnd), t + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.045, dur * 0.26));
    g.gain.exponentialRampToValueAtTime(0.0004, t + dur);

    src.connect(bp);
    bp.connect(g);
    g.connect(sfxBus);
    src.start(t);
    src.stop(t + dur + 0.04);
  }

  /* ----- Nhạc nền hộp nhạc dự phòng (chỉ chạy nếu file comaladuoc.mp3 lỗi) ----- */
  function scheduleAmbientBar() {
    if (!ctx || !enabled) return;
    while (nextBar < ctx.currentTime + 1.6) {
      const ch = CHORDS[bar % CHORDS.length];
      const t0 = nextBar;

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
      if (ctx && enabled && ambientStarted) {
        const hi = [77, 81, 84, 86, 88, 89, 93];
        const count = 1 + ((Math.random() * 2) | 0);
        const now = ctx.currentTime + 0.05;
        for (let i = 0; i < count; i++) {
          const m = hi[(Math.random() * hi.length) | 0];
          bell(midiToFreq(m), now + i * 0.26, 0.032, 2.1, "sine", ambBus, 0.18);
        }
        scheduleWindChime();
      }
    }, 8500 + Math.random() * 8500);
  }

  function startFallbackAmbient() {
    if (ambientStarted || !enabled) return;
    const c = ensureContext();
    if (!c) return;
    ambientStarted = true;
    bar = 0;
    nextBar = c.currentTime + 0.25;
    scheduleAmbientBar();
    ambInterval = setInterval(scheduleAmbientBar, 450);
    scheduleWindChime();
  }

  function stopFallbackAmbient() {
    clearInterval(ambInterval);
    clearTimeout(chimeTimer);
    ambInterval = 0;
    chimeTimer = 0;
    ambientStarted = false;
  }

  /* ------------------------------------------------------------------------
     Bật / tắt âm thanh thống nhất (BGM + SFX)
     ------------------------------------------------------------------------ */
  function setEnabled(nextOn) {
    enabled = Boolean(nextOn);
    userMuted = !enabled;
    syncMasterGain();

    if (enabled) {
      configureAudioSession();
      startBgmPlayback({ fadeInMs: 220 });
      ensureContext();
    } else {
      removeGestureUnlockListeners();
      autoplayBlocked = false;
      stopBgmPlayback({ fadeOutMs: 200 });
      stopFallbackAmbient();
    }

    updateButtonUI();
    return enabled;
  }

  /* ----- API hiệu ứng âm thanh cho từng chuyển động & xuất hiện ----- */
  const Sound = {
    unlock() {
      if (!enabled || userMuted) return;
      configureAudioSession();
      startBgmPlayback({ fadeInMs: 0 });
      ensureContext();
      updateButtonUI();
    },

    toggle() {
      if (enabled && autoplayBlocked && !userMuted && bgAudio && bgAudio.paused) {
        return setEnabled(true);
      }
      const next = setEnabled(!enabled);
      if (next && ctx) {
        const t = ctx.currentTime;
        bell(midiToFreq(77), t + 0.04, 0.09, 0.55, "triangle", sfxBus, 0.22);
        bell(midiToFreq(84), t + 0.13, 0.085, 0.7, "sine", sfxBus, 0.22);
      }
      return next;
    },

    setEnabled,

    getState() {
      return {
        enabled,
        userMuted,
        autoplayBlocked,
        playing: Boolean(bgAudio && !bgAudio.paused && !bgAudio.ended),
      };
    },

    hover() {
      const now = performance.now();
      if (now - lastHoverAt < 95 || !canPlay()) return;
      lastHoverAt = now;
      const notes = [86, 88, 89, 93];
      const m = notes[(Math.random() * notes.length) | 0];
      bell(midiToFreq(m), ctx.currentTime, 0.042, 0.18, "sine", sfxBus, 0.1);
    },

    click() {
      if (!canPlay()) return;
      const t = ctx.currentTime;
      breeze(0.04, 2200, 1200, 0.065);
      bell(midiToFreq(77), t, 0.1, 0.36, "triangle", sfxBus, 0.22);
      bell(midiToFreq(84), t + 0.065, 0.085, 0.48, "sine", sfxBus, 0.2);
    },

    // Chuyển giữa 4 màn hình
    transition(forward = true) {
      if (!canPlay()) return;
      const t = ctx.currentTime;
      breeze(0.32, forward ? 640 : 1280, forward ? 1450 : 540, 0.17);
      const seq = forward ? [65, 69, 72, 76] : [76, 72, 69];
      seq.forEach((m, i) => {
        bell(midiToFreq(m), t + 0.035 + i * 0.072, 0.095, 0.9, "triangle", sfxBus, 0.22);
      });
    },

    // Nét khắc hộp quà & bánh kem xuất hiện
    sketch(stepIndex = 0) {
      if (!canPlay()) return;
      const m = PENTA[stepIndex % PENTA.length];
      breeze(0.055, 2400, 1500, 0.06);
      bell(midiToFreq(m), ctx.currentTime, 0.085, 0.72, "triangle", sfxBus, 0.2);
    },

    // 80 mảnh puzzle 3D bay khớp vào vị trí
    pieceSnap(progress = 0) {
      const now = performance.now();
      if (now - lastSnapAt < 72 || !canPlay()) return;
      lastSnapAt = now;
      const idx = Math.min(PENTA.length - 1, Math.max(0, Math.round(progress * (PENTA.length - 1))));
      const m = PENTA[idx];
      breeze(0.042, 2600, 1400, 0.09);
      bell(midiToFreq(m), ctx.currentTime, 0.085, 0.24, "triangle", sfxBus, 0.18);
    },

    // Hoàn tất bức tranh 80 mảnh
    puzzleComplete() {
      if (!canPlay()) return;
      const t = ctx.currentTime;
      breeze(0.4, 720, 1850, 0.18);
      [65, 69, 72, 76, 79, 84].forEach((m, i) => {
        bell(midiToFreq(m), t + i * 0.075, 0.115, 1.45, "triangle", sfxBus, 0.26);
      });
    },

    // Lật thẻ kỷ niệm 3D xem câu hỏi mặt sau
    flip(toBack = true) {
      if (!canPlay()) return;
      const t = ctx.currentTime;
      breeze(0.24, toBack ? 680 : 1280, toBack ? 1420 : 620, 0.21);
      const pair = toBack ? [76, 81] : [81, 77];
      bell(midiToFreq(pair[0]), t + 0.02, 0.095, 0.52, "triangle", sfxBus, 0.2);
      bell(midiToFreq(pair[1]), t + 0.095, 0.105, 0.7, "sine", sfxBus, 0.22);
    },

    // Lấp lánh nhẹ khi xoay thẻ 3D
    dragShimmer(speed = 0) {
      const now = performance.now();
      if (speed < 180 || now - lastDragAt < 180 || !canPlay()) return;
      lastDragAt = now;
      const m = PENTA[4 + ((Math.random() * 5) | 0)];
      bell(midiToFreq(m), ctx.currentTime, 0.048, 0.3, "sine", sfxBus, 0.14);
    },

    // Thắp sáng 3 ngọn nến trên bánh kem khắc nét
    candleLight() {
      if (!canPlay()) return;
      const t = ctx.currentTime;
      breeze(0.28, 960, 2100, 0.15);
      [72, 77, 81, 84, 88].forEach((m, i) => {
        bell(midiToFreq(m), t + i * 0.055, 0.1, 1.25, "triangle", sfxBus, 0.25);
      });
    },

    // Tiếng gõ từng chữ lời chúc sinh nhật
    typeKey(charIndex = 0) {
      const now = performance.now();
      if (now - lastTypeAt < 46 || !canPlay()) return;
      lastTypeAt = now;
      const softScale = [72, 74, 76, 77, 79, 81, 84];
      const m = softScale[(charIndex * 3 + ((Math.random() * 2) | 0)) % softScale.length];
      bell(midiToFreq(m), ctx.currentTime, 0.055, 0.14, "triangle", sfxBus, 0.12);
    },

    // Câu mở đầu hộp nhạc "Happy Birthday" trên giọng Fa trưởng hài hòa với comaladuoc.mp3
    birthdayMelody() {
      if (!canPlay()) return;
      const t = ctx.currentTime + 0.08;
      const notes = [
        [72, 0.0, 0.34],
        [72, 0.36, 0.22],
        [74, 0.62, 0.58],
        [72, 1.24, 0.58],
        [77, 1.86, 0.62],
        [76, 2.52, 1.35],
      ];
      notes.forEach(([m, offset, dur]) => {
        bell(midiToFreq(m), t + offset, 0.125, dur + 0.6, "triangle", sfxBus, 0.26);
      });
      [60, 64, 67].forEach((m) => {
        bell(midiToFreq(m), t + 2.52, 0.06, 1.85, "sine", sfxBus, 0);
      });
    },
  };

  /* ------------------------------------------------------------------------
     Tự động phát ngay khi truy cập trang & phục hồi mượt khi quay lại tab
     ------------------------------------------------------------------------ */
  function initAutoplay() {
    configureAudioSession();
    if (!enabled) {
      updateButtonUI();
      return;
    }
    ensureBgmElement();
    attachGestureUnlockListeners();
    startBgmPlayback({ fadeInMs: 0 });
    updateButtonUI();
  }

  window.addEventListener("load", () => {
    if (enabled && !userMuted && !hasPlayedOnce && bgAudio && bgAudio.paused && !playInFlight && !mp3Failed) {
      startBgmPlayback({ fadeInMs: 0 });
    }
  });

  window.addEventListener("pageshow", () => {
    if (enabled && !userMuted && bgAudio && bgAudio.paused && !playInFlight && !mp3Failed) {
      startBgmPlayback({ fadeInMs: 0 });
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && enabled && !userMuted && !autoplayBlocked) {
      if (bgAudio && bgAudio.paused && !bgAudio.ended && !mp3Failed) {
        configureAudioSession();
        startBgmPlayback({ fadeInMs: 220 });
      }
      if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
    }
  });

  window.addEventListener("pagehide", () => {
    if (bgAudio && !bgAudio.paused) {
      internalPause = true;
      cancelVolumeFade();
      try {
        bgAudio.pause();
      } catch (_) {}
    }
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAutoplay, { once: true });
  } else {
    initAutoplay();
  }

  window.CMLDSound = Sound;
})();
