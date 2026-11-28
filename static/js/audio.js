/* ==========================================================================
   /happybirthdaymain — Hệ thống âm thanh chuẩn Media Playback:
   - Nhạc nền: HTML5 <audio autoplay loop> (happybirthdaymain.mp3 — giọng Đô trưởng),
     cấu hình navigator.audioSession.type = "playback" + MediaSession API để vượt
     chế độ im lặng trên điện thoại và tự động phát ngay khi truy cập trang.
   - Hiệu ứng tương tác (SFX): Web Audio hòa âm ngũ cung Đô trưởng (C Major) tách
     2 bus (melodic + foley), EQ khoang tần số 2.5 kHz, phòng vang đồng nhịp 81 BPM,
     Compressor + Safety Limiter và cơ chế ducking nhạc nền êm ái theo từng khoảnh khắc.
   ========================================================================== */
const Sound = (() => {
  "use strict";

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

  // Hợp âm dự phòng Cmaj9 -> Am9 -> Fmaj7 -> G6/9 (chỉ dùng nếu không tải được file mp3)
  const BAR = 4.8;
  const CHORDS = [
    [48, 64, 67, 71, 74],
    [45, 64, 67, 71, 72],
    [41, 60, 65, 69, 72],
    [43, 62, 67, 71, 74],
  ];
  const PAT = [1, 2, 3, 4, 3, 2, 4, 3];
  const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function getCfg() {
    return (typeof CONFIG !== "undefined" && CONFIG && CONFIG.sound) || {};
  }

  function targetBgmVol() {
    const v = getCfg().musicVolume;
    return typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0.05, v)) : 0.54;
  }

  function targetSfxVol() {
    const v = getCfg().sfxVolume;
    return typeof v === "number" && Number.isFinite(v) ? Math.min(1.5, Math.max(0.1, v)) : 1.0;
  }

  let ctx = null;
  let sfxBus = null;
  let foleyBus = null;
  let sfxDrive = null;
  let master = null;
  let noiseBuf = null;

  let enabled = true;
  let userMuted = false;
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
  let baseBgmVol = targetBgmVol();
  let duckFactor = 1;
  let duckTarget = 1;
  let duckHoldUntil = 0;
  let duckReleaseMs = 680;
  let duckRaf = 0;
  let duckLastTs = 0;

  let procedural = false;
  let procTimer = 0;
  let bar = 0;
  let nextBar = 0;

  function effectiveSfxDrive() {
    const base = targetSfxVol();
    // Trên iOS, <audio>.volume bị khóa cứng ở 1.0 (lớn hơn ~5.3dB so với Desktop 0.54)
    // nên cộng bù lực vào trước Limiter để SFX vẫn sắc nét cân bằng mà tuyệt đối không vỡ tiếng.
    return isVolumeWritable ? base : Math.min(1.65, base * 1.42);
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

  function syncUI() {
    const btn = document.getElementById("snd");
    if (!btn) return;
    const standby = enabled && autoplayBlocked;
    btn.classList.toggle("is-muted", !enabled);
    btn.classList.toggle("is-standby", standby);
    btn.setAttribute("aria-pressed", String(enabled));
    const label = !enabled
      ? "Âm thanh: Đang tắt (nhấn để bật)"
      : standby
        ? "Chạm bất kỳ đâu để phát nhạc nền"
        : "Âm thanh: Đang phát (nhấn để tắt)";
    btn.setAttribute("aria-label", label);
    btn.title = label;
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
        const photos = typeof CONFIG !== "undefined" && CONFIG && Array.isArray(CONFIG.photos) ? CONFIG.photos : [];
        const artSrc = photos[0] && photos[0].src ? resolveUrl(photos[0].src) : "";
        const artwork = artSrc ? [{ src: artSrc, sizes: "512x512", type: "image/jpeg" }] : [];
        const name = (typeof CONFIG !== "undefined" && CONFIG && CONFIG.name) || "pupu’s gift";
        ms.metadata = new window.MediaMetadata({
          title: "Happy Birthday — Nhạc nền",
          artist: name,
          album: "Giải · Chương I",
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
    duckReleaseMs = 680;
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
          duckReleaseMs = 680;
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
    const domEl = document.getElementById("hb-bgm");
    const domSrc = domEl && domEl.getAttribute("src");
    if (domSrc) return domSrc;
    return getCfg().music || "/static/audio/happybirthdaymain.mp3";
  }

  function ensureBgmElement() {
    if (bgAudio) return bgAudio;
    const src = getMusicSrc();
    if (!src) return null;

    let el = document.getElementById("hb-bgm");
    if (!el) {
      el = document.createElement("audio");
      el.id = "hb-bgm";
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
    baseBgmVol = targetBgmVol();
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
        baseBgmVol = targetBgmVol();
        applyBgmVolume();
      }
      syncMediaSession(true);
      syncUI();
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
      syncUI();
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
      if (enabled && !userMuted) startProceduralFallback();
    });

    return bgAudio;
  }

  function startBgmPlayback({ fadeInMs = 0 } = {}) {
    if (!enabled || userMuted) return;
    if (mp3Failed) {
      startProceduralFallback();
      return;
    }

    configureAudioSession();
    const el = ensureBgmElement();
    if (!el) {
      startProceduralFallback();
      return;
    }
    cancelVolumeFade();

    const vol = targetBgmVol();
    if (!el.paused && !el.ended) {
      hasPlayedOnce = true;
      autoplayBlocked = false;
      removeGestureUnlockListeners();
      if (isVolumeWritable) fadeBgmVolume(vol, Math.min(fadeInMs, 240));
      syncMediaSession(true);
      syncUI();
      return;
    }
    if (playInFlight) return;

    internalPause = false;
    el.muted = false;
    if (isVolumeWritable) {
      baseBgmVol = fadeInMs > 0 ? vol * 0.65 : vol;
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
      syncUI();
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
            if (fadeInMs > 0) fadeBgmVolume(vol, fadeInMs);
            else {
              baseBgmVol = vol;
              applyBgmVolume();
            }
          }
          syncMediaSession(true);
          syncUI();
        })
        .catch((err) => {
          playInFlight = false;
          if (err && err.name === "AbortError") return;
          autoplayBlocked = true;
          attachGestureUnlockListeners();
          syncUI();
        });
    } else {
      hasPlayedOnce = true;
      playInFlight = false;
      autoplayBlocked = false;
      removeGestureUnlockListeners();
      if (isVolumeWritable) {
        if (fadeInMs > 0) fadeBgmVolume(vol, fadeInMs);
        else {
          baseBgmVol = vol;
          applyBgmVolume();
        }
      }
      syncMediaSession(true);
      syncUI();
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
    if (e && e.target && typeof e.target.closest === "function" && e.target.closest("#snd")) {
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
     Web Audio API cho hiệu ứng tương tác (SFX) + dự phòng khi thiếu MP3
     Đường tín hiệu:
       sfxBus (melodic) + foleyBus (tactile)
       -> Phòng vang ấm (HPF 280Hz -> Delay 0.24s/0.37s -> LPF 2.7kHz)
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
    const len = Math.floor(c.sampleRate * 1.5);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const ch = buf.getChannelData(0);
    // Pha 60% nhiễu trắng + 40% nhiễu hồng mềm cho tiếng giấy & gió tự nhiên, giàu chi tiết dải cao
    let b0 = 0, b1 = 0, b2 = 0;
    let peak = 0.001;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      const pink = (b0 + b1 + b2 + w * 0.18) * 1.35;
      const sample = w * 0.6 + pink * 0.4;
      ch[i] = sample;
      const a = Math.abs(sample);
      if (a > peak) peak = a;
    }
    const norm = 0.92 / peak;
    for (let i = 0; i < len; i++) ch[i] *= norm;
    return buf;
  }

  function ensureContext() {
    if (!enabled) return null;
    configureAudioSession();
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
      } catch (_) {
        return null;
      }

      sfxBus = ctx.createGain();
      sfxBus.gain.value = 1.0;

      foleyBus = ctx.createGain();
      foleyBus.gain.value = 1.15;

      // Không gian vang ấm đồng bộ không khí bài hát (lọc trầm 280Hz để không đục dải bass nhạc nền)
      const revIn = ctx.createBiquadFilter();
      revIn.type = "highpass";
      revIn.frequency.value = 280;

      const d1 = ctx.createDelay(1.2);
      const d2 = ctx.createDelay(1.2);
      d1.delayTime.value = 0.24;
      d2.delayTime.value = 0.37;

      const damp = ctx.createBiquadFilter();
      damp.type = "lowpass";
      damp.frequency.value = 2700;

      const fb = ctx.createGain();
      fb.gain.value = 0.22;

      const wet = ctx.createGain();
      wet.gain.value = 0.23;

      const foleyWet = ctx.createGain();
      foleyWet.gain.value = 0.08;

      revIn.connect(d1);
      d1.connect(damp);
      damp.connect(d2);
      d2.connect(fb);
      fb.connect(d1);
      damp.connect(wet);
      d2.connect(wet);

      // Tách dải tần thông minh khỏi nền nhạc ấm (giảm nhẹ vùng 360Hz, làm sáng rõ dải 2.5kHz, mượt >7.2kHz)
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

      sfxBus.connect(antiMud);
      sfxBus.connect(revIn);
      foleyBus.connect(antiMud);
      foleyBus.connect(foleyWet);
      foleyWet.connect(revIn);
      wet.connect(antiMud);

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
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, vol, type = "sine", delay = 0, attack = 0.009, bus = sfxBus) {
    const c = ensureContext();
    const targetBus = bus || sfxBus;
    if (!c || !targetBus) return;
    const t = c.currentTime + Math.max(0.004, delay);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(attack, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0002, t + dur);
    osc.connect(g);
    g.connect(targetBus);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  // Nốt celesta / hộp nhạc 3 bậc họa âm trong trẻo, xuyên sáng êm ái trên nền nhạc
  function chimeTone(freq, dur, vol, delay = 0, bus = sfxBus) {
    tone(freq, dur, vol, "triangle", delay, 0.007, bus);
    if (freq * 2 < 8400) {
      tone(freq * 2, dur * 0.62, vol * 0.36, "sine", delay + 0.004, 0.006, bus);
    }
    if (freq * 3 < 7600) {
      tone(freq * 3, dur * 0.28, vol * 0.14, "sine", delay + 0.002, 0.004, bus);
    }
  }

  function noiseBurst(dur, freqFrom, freqTo, q, vol, delay = 0, bus = foleyBus) {
    const c = ensureContext();
    const targetBus = bus || foleyBus || sfxBus;
    if (!c || !noiseBuf || !targetBus) return;
    const t = c.currentTime + Math.max(0.004, delay);
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const filter = c.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(Math.max(100, freqFrom), t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqTo), t + Math.max(0.015, dur));
    filter.Q.value = q;

    // Bù suy hao năng lượng do lọc bandpass để tiếng giấy/chạm luôn nổi rõ đúng chủ ý
    const midFreq = Math.sqrt(Math.max(100, freqFrom) * Math.max(80, freqTo));
    const bpMakeup = Math.min(
      4.6,
      Math.max(1.6, Math.sqrt((c.sampleRate * 0.5 * Math.max(0.7, q)) / Math.max(220, midFreq)) * 0.82)
    );
    const peakGain = Math.min(2.4, Math.max(0.0002, vol * bpMakeup));

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peakGain, t + Math.min(0.032, dur * 0.22));
    g.gain.exponentialRampToValueAtTime(0.0002, t + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(targetBus);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  function startProceduralFallback() {
    if (procedural || !enabled) return;
    const c = ensureContext();
    if (!c) return;
    procedural = true;
    bar = 0;
    nextBar = c.currentTime + 0.2;
    procTimer = setInterval(() => {
      if (!ctx || !enabled) return;
      while (nextBar < ctx.currentTime + 1.5) {
        const ch = CHORDS[bar % CHORDS.length];
        const t = nextBar;
        [0, 7].forEach((iv, i) => {
          const d = Math.max(0, t - ctx.currentTime);
          tone(midiToFreq(ch[0] + iv), BAR, 0.032 / (i + 1), "sine", d, 1.2);
        });
        PAT.forEach((p, i) => {
          if (Math.random() < 0.78) {
            const d = Math.max(0, t + (i * BAR) / 8 - ctx.currentTime);
            tone(midiToFreq(ch[p]), 1.5, 0.044, "triangle", d, 0.015);
          }
        });
        bar++;
        nextBar += BAR;
      }
    }, 450);
  }

  function stopProceduralFallback() {
    clearInterval(procTimer);
    procTimer = 0;
    procedural = false;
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
      stopProceduralFallback();
    }

    syncUI();
    return enabled;
  }

  function toggle() {
    if (enabled && autoplayBlocked && !userMuted && bgAudio && bgAudio.paused) {
      return setEnabled(true);
    }
    return setEnabled(!enabled);
  }

  /* ------------------------------------------------------------------------
     Tự động phát ngay khi truy cập trang & phục hồi mượt khi quay lại tab
     ------------------------------------------------------------------------ */
  function initAutoplay() {
    configureAudioSession();
    ensureBgmElement();
    attachGestureUnlockListeners();
    startBgmPlayback({ fadeInMs: 0 });
    syncUI();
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

  return {
    get on() {
      return enabled;
    },
    syncUI,
    init() {
      if (!enabled || userMuted) return;
      configureAudioSession();
      startBgmPlayback({ fadeInMs: 0 });
      ensureContext();
      syncUI();
    },
    toggle,
    setEnabled,
    getState() {
      return {
        enabled,
        userMuted,
        autoplayBlocked,
        playing: Boolean(bgAudio && !bgAudio.paused && !bgAudio.ended),
      };
    },

    // Tiếng chạm từng nhịp bánh sinh nhật / chọn ảnh (ngũ cung Đô trưởng ngọt ngào, nổi rõ trên nền nhạc)
    blip(n = 0) {
      if (!enabled) return;
      const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
      const f = notes[Math.abs(n) % notes.length];
      noiseBurst(0.036, 2600, 1450, 2.0, 0.24, 0);
      chimeTone(f, 0.34, 0.3, 0);
      if (n > 0 && n % 10 === 0) {
        chimeTone(f * 1.5 <= 2200 ? f * 1.5 : f, 0.5, 0.2, 0.045);
      }
    },

    // Tiếng lật ảnh kỷ niệm 3D trong hộp xem chi tiết (nhẹ gọn như lá bài giấy ảnh)
    cardFlip(toBack = true) {
      if (!enabled) return;
      duckBgm(0.82, 160, 480);
      noiseBurst(0.22, toBack ? 1900 : 1250, toBack ? 780 : 2100, 1.4, 0.36, 0);
      const pair = toBack ? [659.25, 783.99] : [783.99, 523.25];
      chimeTone(pair[0], 0.44, 0.23, 0.015);
      chimeTone(pair[1], 0.56, 0.22, 0.08);
    },

    // Hợp âm chúc mừng lấp lánh (hoàn tất bánh kem / mở bất ngờ / mốc kỷ niệm)
    chime() {
      if (!enabled) return;
      duckBgm(0.66, 620, 980);
      [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51].forEach((f, i) => {
        chimeTone(f, 1.5, i === 5 ? 0.2 : 0.24, i * 0.078);
      });
      noiseBurst(0.58, 3400, 1500, 1.5, 0.22, 0.06);
    },

    // Tiếng mở nắp hộp quà đầu trang
    giftOpen() {
      if (!enabled) return;
      duckBgm(0.7, 460, 860);
      noiseBurst(0.38, 1650, 560, 1.15, 0.44, 0);
      noiseBurst(0.2, 3100, 1400, 1.7, 0.24, 0.05);
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        chimeTone(f, 1.28, 0.24, 0.04 + i * 0.072);
      });
    },

    // Tiếng mở dấu sáp & phong thư cuối trang
    envelopeOpen() {
      if (!enabled) return;
      duckBgm(0.72, 460, 860);
      noiseBurst(0.055, 2900, 1350, 2.2, 0.3, 0);
      noiseBurst(0.36, 1850, 680, 1.3, 0.4, 0.035);
      [523.25, 659.25, 783.99, 987.77, 1046.5].forEach((f, i) => {
        chimeTone(f, 1.38, 0.22, 0.07 + i * 0.085);
      });
    },
  };
})();
