/* ==========================================================================
   /co-ma-la-duoc — Hệ thống âm thanh chuẩn Media Playback:
   - Nhạc nền: HTML5 <audio autoplay loop> (comaladuoc.mp3 — giọng Fa trưởng),
     cấu hình navigator.audioSession.type = "playback" + MediaSession API để vượt
     chế độ im lặng trên điện thoại và tự động phát ngay khi truy cập trang.
   - Hiệu ứng chuyển động & xuất hiện (SFX): Web Audio ngũ cung Fa trưởng (F Major)
     tách 2 bus (melodic + foley), EQ khoang tần số 2.5 kHz, phòng vang đồng nhịp
     76 BPM, Compressor + Safety Limiter và ducking nhạc nền êm ái theo khoảnh khắc.
   ========================================================================== */
(() => {
  "use strict";

  const cfg = (window.CMLD_CONFIG && window.CMLD_CONFIG.sound) || {};
  const TARGET_BGM_VOLUME =
    typeof cfg.musicVolume === "number" && Number.isFinite(cfg.musicVolume)
      ? Math.min(1, Math.max(0.05, cfg.musicVolume))
      : 0.54;
  const MASTER_SFX_GAIN =
    typeof cfg.masterVolume === "number" && Number.isFinite(cfg.masterVolume)
      ? Math.min(1.5, Math.max(0.1, cfg.masterVolume))
      : 1.0;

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
  let sfxDrive = null;
  let ambBus = null;
  let sfxBus = null;
  let foleyBus = null;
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

  // Quản lý âm lượng BGM 2 lớp: baseBgmVol (fade vào/ra) × duckFactor (nhường không gian mượt cho SFX)
  let baseBgmVol = TARGET_BGM_VOLUME;
  let duckFactor = 1;
  let duckTarget = 1;
  let duckHoldUntil = 0;
  let duckReleaseMs = 700;
  let duckRaf = 0;
  let duckLastTs = 0;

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

  // Thang âm ngũ cung Fa trưởng (F Major: F-G-A-C-D) thuận hòa tuyệt đối trên mọi hợp âm comaladuoc.mp3
  const PENTA = [65, 67, 69, 72, 74, 77, 79, 81, 84, 86, 89];

  const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function effectiveSfxDrive() {
    // Trên iOS, <audio>.volume cố định ở 1.0 (lớn hơn Desktop 0.54 khoảng +5.3dB)
    // nên cộng bù lực vào trước Safety Limiter để SFX luôn sắc rõ hài hòa trên mọi thiết bị.
    return isVolumeWritable ? MASTER_SFX_GAIN : Math.min(1.65, MASTER_SFX_GAIN * 1.42);
  }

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
     Điều chỉnh âm lượng êm ái & Ducking theo từng hiệu ứng (Desktop & Android)
     ------------------------------------------------------------------------ */
  function cancelVolumeFade() {
    if (fadeRaf) {
      cancelAnimationFrame(fadeRaf);
      fadeRaf = 0;
    }
  }

  function applyBgmVolume() {
    if (!bgAudio || !isVolumeWritable) return;
    const v = Math.min(1, Math.max(0, baseBgmVol * duckFactor));
    try {
      bgAudio.volume = v;
    } catch (_) {}
  }

  function resetDuck() {
    if (duckRaf) {
      cancelAnimationFrame(duckRaf);
      duckRaf = 0;
    }
    duckFactor = 1;
    duckTarget = 1;
    duckHoldUntil = 0;
    duckReleaseMs = 700;
    duckLastTs = 0;
  }

  function duckBgm(depth = 0.72, holdMs = 260, releaseMs = 720) {
    if (!enabled || userMuted || !bgAudio || bgAudio.paused || !isVolumeWritable) return;
    const clamped = Math.min(1, Math.max(0.45, depth));
    const now = performance.now();
    duckTarget = Math.min(duckTarget, clamped);
    duckHoldUntil = Math.max(duckHoldUntil, now + Math.max(40, holdMs));
    duckReleaseMs = Math.max(duckReleaseMs, Math.max(240, releaseMs));

    if (!duckRaf) {
      duckLastTs = now;
      const step = (ts) => {
        const dt = Math.min(60, Math.max(4, ts - duckLastTs));
        duckLastTs = ts;
        if (!bgAudio || !enabled || userMuted) {
          duckRaf = 0;
          return;
        }
        if (ts < duckHoldUntil) {
          const kAtk = 1 - Math.exp(-dt / 42);
          duckFactor += (duckTarget - duckFactor) * kAtk;
        } else {
          duckTarget = 1;
          const tau = Math.max(150, duckReleaseMs * 0.42);
          const kRel = 1 - Math.exp(-dt / tau);
          duckFactor += (1 - duckFactor) * kRel;
        }
        applyBgmVolume();
        if (ts >= duckHoldUntil && Math.abs(1 - duckFactor) < 0.003) {
          duckFactor = 1;
          duckTarget = 1;
          duckReleaseMs = 700;
          applyBgmVolume();
          duckRaf = 0;
          return;
        }
        duckRaf = requestAnimationFrame(step);
      };
      duckRaf = requestAnimationFrame(step);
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
    const clampedTarget = Math.min(1, Math.max(0, targetVol));
    if (!bgAudio) {
      baseBgmVol = clampedTarget;
      if (onDone) onDone();
      return;
    }
    if (!isVolumeWritable || durMs <= 16) {
      baseBgmVol = clampedTarget;
      applyBgmVolume();
      if (onDone) onDone();
      return;
    }

    const fromVol = baseBgmVol;
    const start = performance.now();
    function step(now) {
      const p = Math.min(1, (now - start) / durMs);
      const eased = 1 - Math.pow(1 - p, 2);
      baseBgmVol = Math.min(1, Math.max(0, fromVol + (clampedTarget - fromVol) * eased));
      applyBgmVolume();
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
    baseBgmVol = TARGET_BGM_VOLUME;
    applyBgmVolume();
    syncMasterGain();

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
        baseBgmVol = TARGET_BGM_VOLUME;
        applyBgmVolume();
      }
      syncMediaSession(true);
      updateButtonUI();
    });

    bgAudio.addEventListener("pause", () => {
      playInFlight = false;
      if (bgAudio.ended) return;
      resetDuck();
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
      baseBgmVol = fadeInMs > 0 ? TARGET_BGM_VOLUME * 0.65 : TARGET_BGM_VOLUME;
      applyBgmVolume();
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
              baseBgmVol = TARGET_BGM_VOLUME;
              applyBgmVolume();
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
          baseBgmVol = TARGET_BGM_VOLUME;
          applyBgmVolume();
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
      resetDuck();
      syncMediaSession(false);
      return;
    }
    const doPause = () => {
      if (enabled && !userMuted) return;
      resetDuck();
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
     Đường tín hiệu:
       sfxBus (melodic) + foleyBus (tactile)
       -> Phòng vang đồng nhịp 76 BPM (HPF 280Hz -> Delay 0.26s/0.395s -> LPF 2.7kHz)
       -> EQ khoang tần số (-1.8dB @ 360Hz, +3.2dB @ 2.5kHz, -2dB @ 7.2kHz)
       -> sfxDrive (bù lực trên iOS) -> Glue Compressor -> Safety Limiter -> master
     ------------------------------------------------------------------------ */
  function syncMasterGain() {
    if (!ctx) return;
    if (sfxDrive) {
      sfxDrive.gain.setTargetAtTime(effectiveSfxDrive(), ctx.currentTime, 0.04);
    }
    if (master) {
      master.gain.setTargetAtTime(enabled ? 1.0 : 0.0001, ctx.currentTime, 0.05);
    }
  }

  function buildNoiseBuffer(c) {
    const len = Math.floor(c.sampleRate * 1.2);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    // Pha 60% nhiễu trắng + 40% nhiễu hồng mềm, chuẩn hóa biên độ để dải giấy/chạm sắc rõ
    let b0 = 0, b1 = 0, b2 = 0;
    let peak = 0.001;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      const pink = (b0 + b1 + b2 + w * 0.18) * 1.35;
      const sample = w * 0.6 + pink * 0.4;
      data[i] = sample;
      const a = Math.abs(sample);
      if (a > peak) peak = a;
    }
    const norm = 0.92 / peak;
    for (let i = 0; i < len; i++) data[i] *= norm;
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

    // Không gian vang ấm đồng nhịp 76 BPM (lọc trầm 280Hz tránh đục bass nhạc nền)
    const revIn = ctx.createBiquadFilter();
    revIn.type = "highpass";
    revIn.frequency.value = 280;

    const d1 = ctx.createDelay(1.2);
    const d2 = ctx.createDelay(1.2);
    d1.delayTime.value = 0.26;
    d2.delayTime.value = 0.395;

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 2700;

    const fb = ctx.createGain();
    fb.gain.value = 0.22;

    const wet = ctx.createGain();
    wet.gain.value = 0.24;

    const foleyWet = ctx.createGain();
    foleyWet.gain.value = 0.08;

    // Tách phổ tần tinh tế khỏi nền nhạc ấm (giảm nhẹ vùng 360Hz, làm sáng rõ dải 2.5kHz, mượt >7.2kHz)
    const antiMud = ctx.createBiquadFilter();
    antiMud.type = "peaking";
    antiMud.frequency.value = 360;
    antiMud.Q.value = 0.9;
    antiMud.gain.value = -1.8;

    const presence = ctx.createBiquadFilter();
    presence.type = "peaking";
    presence.frequency.value = 2500;
    presence.Q.value = 0.85;
    presence.gain.value = 3.2;

    const airSmooth = ctx.createBiquadFilter();
    airSmooth.type = "highshelf";
    airSmooth.frequency.value = 7200;
    airSmooth.gain.value = -2.0;

    sfxDrive = ctx.createGain();
    sfxDrive.gain.value = effectiveSfxDrive();

    revIn.connect(d1);
    d1.connect(lp);
    lp.connect(d2);
    d2.connect(fb);
    fb.connect(d1);
    lp.connect(wet);
    d2.connect(wet);
    wet.connect(antiMud);

    ambBus = ctx.createGain();
    ambBus.gain.value = cfg.ambientVolume ?? 0.16;
    ambBus.connect(antiMud);
    ambBus.connect(revIn);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = cfg.sfxVolume ?? 1.0;
    sfxBus.connect(antiMud);
    sfxBus.connect(revIn);

    foleyBus = ctx.createGain();
    foleyBus.gain.value = (cfg.sfxVolume ?? 1.0) * 1.15;
    foleyBus.connect(antiMud);
    foleyBus.connect(foleyWet);
    foleyWet.connect(revIn);

    antiMud.connect(presence);
    presence.connect(airSmooth);
    airSmooth.connect(sfxDrive);

    let outNode = sfxDrive;
    if (typeof ctx.createDynamicsCompressor === "function") {
      const glue = ctx.createDynamicsCompressor();
      glue.threshold.value = -14;
      glue.knee.value = 14;
      glue.ratio.value = 2.6;
      glue.attack.value = 0.005;
      glue.release.value = 0.14;

      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -1.8;
      limiter.knee.value = 4;
      limiter.ratio.value = 16;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.07;

      sfxDrive.connect(glue);
      glue.connect(limiter);
      outNode = limiter;
    }

    master = ctx.createGain();
    master.gain.value = enabled ? 1.0 : 0.0001;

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

  /* ----- Bộ phát nốt chuông pha lê / celesta 3 bậc họa âm sắc gọn & hài hòa ----- */
  function bell(freq, when, vol = 0.18, dur = 1.05, type = "triangle", bus = sfxBus, overtone = 0.34) {
    if (!ctx || !bus) return;
    const t = Math.max(ctx.currentTime + 0.004, when);

    const o1 = ctx.createOscillator();
    const g1 = ctx.createGain();
    o1.type = type;
    o1.frequency.setValueAtTime(freq, t);

    g1.gain.setValueAtTime(0.0001, t);
    g1.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(0.008, dur * 0.25));
    g1.gain.exponentialRampToValueAtTime(0.0003, t + dur);

    o1.connect(g1);
    g1.connect(bus);
    o1.start(t);
    o1.stop(t + dur + 0.05);

    if (overtone > 0 && freq * 2 < 8400) {
      const o2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      o2.type = "sine";
      o2.frequency.setValueAtTime(freq * 2, t);
      g2.gain.setValueAtTime(0.0001, t);
      g2.gain.linearRampToValueAtTime(Math.max(0.0002, vol * overtone), t + 0.006);
      g2.gain.exponentialRampToValueAtTime(0.0003, t + dur * 0.56);
      o2.connect(g2);
      g2.connect(bus);
      o2.start(t);
      o2.stop(t + dur * 0.6 + 0.04);
    }

    if (overtone >= 0.18 && freq * 3 < 7600) {
      const o3 = ctx.createOscillator();
      const g3 = ctx.createGain();
      o3.type = "sine";
      o3.frequency.setValueAtTime(freq * 3, t);
      g3.gain.setValueAtTime(0.0001, t);
      g3.gain.linearRampToValueAtTime(Math.max(0.0002, vol * overtone * 0.4), t + 0.004);
      g3.gain.exponentialRampToValueAtTime(0.0003, t + dur * 0.26);
      o3.connect(g3);
      g3.connect(bus);
      o3.start(t);
      o3.stop(t + dur * 0.3 + 0.04);
    }
  }

  /* ----- Luồng gió giấy / chuyển cảnh có bù suy hao bộ lọc bandpass ----- */
  function breeze(dur = 0.24, fStart = 720, fEnd = 1450, vol = 0.28, q = 1.45, delay = 0) {
    const targetBus = foleyBus || sfxBus;
    if (!ctx || !noiseBuf || !targetBus) return;
    const t = ctx.currentTime + Math.max(0.004, delay);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = q;
    bp.frequency.setValueAtTime(Math.max(100, fStart), t);
    bp.frequency.exponentialRampToValueAtTime(Math.max(100, fEnd), t + Math.max(0.015, dur));

    const midFreq = Math.sqrt(Math.max(100, fStart) * Math.max(100, fEnd));
    const bpMakeup = Math.min(
      4.6,
      Math.max(1.6, Math.sqrt((ctx.sampleRate * 0.5 * Math.max(0.7, q)) / Math.max(220, midFreq)) * 0.82)
    );
    const peakGain = Math.min(2.4, Math.max(0.0002, vol * bpMakeup));

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peakGain, t + Math.min(0.036, dur * 0.24));
    g.gain.exponentialRampToValueAtTime(0.0003, t + dur);

    src.connect(bp);
    bp.connect(g);
    g.connect(targetBus);
    src.start(t);
    src.stop(t + dur + 0.05);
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
        const v = 0.036 / (idx + 1);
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
          bell(midiToFreq(ch[pIdx]), noteTime, 0.052, 1.55, "triangle", ambBus, 0.16);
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
        const hi = [77, 81, 84, 86, 89, 93];
        const count = 1 + ((Math.random() * 2) | 0);
        const now = ctx.currentTime + 0.05;
        for (let i = 0; i < count; i++) {
          const m = hi[(Math.random() * hi.length) | 0];
          bell(midiToFreq(m), now + i * 0.26, 0.036, 2.1, "sine", ambBus, 0.18);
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
        bell(midiToFreq(77), t + 0.04, 0.21, 0.58, "triangle", sfxBus, 0.34);
        bell(midiToFreq(84), t + 0.13, 0.2, 0.72, "sine", sfxBus, 0.3);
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
      // Ngũ cung Fa trưởng tinh khiết (A5, C6, D6, F6) — không cấn hợp âm Bb
      const notes = [81, 84, 86, 89];
      const m = notes[(Math.random() * notes.length) | 0];
      bell(midiToFreq(m), ctx.currentTime, 0.145, 0.2, "sine", sfxBus, 0.24);
    },

    click() {
      if (!canPlay()) return;
      const t = ctx.currentTime;
      breeze(0.045, 2400, 1250, 0.25, 1.9);
      bell(midiToFreq(77), t, 0.28, 0.4, "triangle", sfxBus, 0.36);
      bell(midiToFreq(84), t + 0.062, 0.24, 0.52, "sine", sfxBus, 0.3);
    },

    // Chuyển giữa 4 màn hình
    transition(forward = true) {
      if (!canPlay()) return;
      const t = ctx.currentTime;
      duckBgm(0.78, 280, 700);
      breeze(0.34, forward ? 700 : 1450, forward ? 1650 : 600, 0.36, 1.35);
      const seq = forward ? [65, 69, 72, 74, 77] : [77, 74, 72, 69];
      seq.forEach((m, i) => {
        bell(midiToFreq(m), t + 0.03 + i * 0.068, 0.24, 0.96, "triangle", sfxBus, 0.36);
      });
    },

    // Nét khắc hộp quà & bánh kem xuất hiện
    sketch(stepIndex = 0) {
      if (!canPlay()) return;
      const m = PENTA[stepIndex % PENTA.length];
      breeze(0.065, 2500, 1450, 0.25, 1.8);
      bell(midiToFreq(m), ctx.currentTime, 0.26, 0.78, "triangle", sfxBus, 0.36);
    },

    // 80 mảnh puzzle 3D bay khớp vào vị trí
    pieceSnap(progress = 0) {
      const now = performance.now();
      if (now - lastSnapAt < 68 || !canPlay()) return;
      lastSnapAt = now;
      const idx = Math.min(PENTA.length - 1, Math.max(0, Math.round(progress * (PENTA.length - 1))));
      const m = PENTA[idx];
      breeze(0.042, 2650, 1450, 0.27, 2.0);
      bell(midiToFreq(m), ctx.currentTime, 0.25, 0.27, "triangle", sfxBus, 0.34);
    },

    // Hoàn tất bức tranh 80 mảnh
    puzzleComplete() {
      if (!canPlay()) return;
      const t = ctx.currentTime;
      duckBgm(0.66, 680, 980);
      breeze(0.42, 760, 2000, 0.34, 1.35);
      [65, 69, 72, 74, 77, 81, 84].forEach((m, i) => {
        bell(midiToFreq(m), t + i * 0.07, 0.24, 1.55, "triangle", sfxBus, 0.36);
      });
    },

    // Lật thẻ kỷ niệm 3D xem câu hỏi mặt sau
    flip(toBack = true) {
      if (!canPlay()) return;
      const t = ctx.currentTime;
      duckBgm(0.82, 160, 480);
      breeze(0.24, toBack ? 760 : 1420, toBack ? 1600 : 660, 0.38, 1.35);
      const pair = toBack ? [72, 77] : [77, 72];
      bell(midiToFreq(pair[0]), t + 0.018, 0.25, 0.54, "triangle", sfxBus, 0.34);
      bell(midiToFreq(pair[1]), t + 0.088, 0.25, 0.72, "sine", sfxBus, 0.32);
    },

    // Lấp lánh nhẹ khi xoay thẻ 3D
    dragShimmer(speed = 0) {
      const now = performance.now();
      if (speed < 180 || now - lastDragAt < 170 || !canPlay()) return;
      lastDragAt = now;
      const m = PENTA[4 + ((Math.random() * 5) | 0)];
      bell(midiToFreq(m), ctx.currentTime, 0.165, 0.34, "sine", sfxBus, 0.26);
    },

    // Thắp sáng 3 ngọn nến trên bánh kem khắc nét
    candleLight() {
      if (!canPlay()) return;
      const t = ctx.currentTime;
      duckBgm(0.7, 460, 840);
      breeze(0.3, 960, 2300, 0.34, 1.4);
      [72, 77, 81, 84, 89].forEach((m, i) => {
        bell(midiToFreq(m), t + i * 0.056, 0.24, 1.35, "triangle", sfxBus, 0.36);
      });
    },

    // Tiếng gõ từng chữ lời chúc sinh nhật
    typeKey(charIndex = 0) {
      const now = performance.now();
      if (now - lastTypeAt < 46 || !canPlay()) return;
      lastTypeAt = now;
      const softScale = [72, 74, 77, 79, 81, 84];
      const m = softScale[(charIndex * 3 + ((Math.random() * 2) | 0)) % softScale.length];
      breeze(0.024, 2800, 1600, 0.16, 2.1);
      bell(midiToFreq(m), ctx.currentTime, 0.185, 0.17, "triangle", sfxBus, 0.26);
    },

    // Câu mở đầu hộp nhạc "Happy Birthday" trên giọng Fa trưởng nổi rõ trên nền comaladuoc.mp3
    birthdayMelody() {
      if (!canPlay()) return;
      duckBgm(0.6, 3200, 1200);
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
        bell(midiToFreq(m), t + offset, 0.27, dur + 0.65, "triangle", sfxBus, 0.38);
      });
      [60, 64, 67].forEach((m) => {
        bell(midiToFreq(m), t + 2.52, 0.13, 1.95, "sine", sfxBus, 0.14);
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
    resetDuck();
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
