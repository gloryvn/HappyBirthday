/* ==========================================================================
   /happybirthdaymain — Hệ thống âm thanh chuẩn Media Playback:
   - Nhạc nền: HTML5 <audio autoplay loop> (happybirthdaymain.mp3), cấu hình
     navigator.audioSession.type = "playback" + MediaSession API để vượt chế
     độ im lặng trên điện thoại và tự động phát ngay khi truy cập trang.
   - Hiệu ứng tương tác (SFX): Web Audio tổng hợp giọng Đô trưởng (C Major)
     qua bộ lọc Presence + Compressor mềm, rõ nét hài hòa với nhạc nền.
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
    return typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0.05, v)) : 0.72;
  }

  function targetSfxVol() {
    const v = getCfg().sfxVolume;
    return typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0.1, v)) : 0.68;
  }

  let ctx = null;
  let sfxBus = null;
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

  let procedural = false;
  let procTimer = 0;
  let bar = 0;
  let nextBar = 0;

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
    if (isVolumeWritable) {
      try {
        bgAudio.volume = targetBgmVol();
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
          bgAudio.volume = targetBgmVol();
        } catch (_) {}
      }
      syncMediaSession(true);
      syncUI();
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
      try {
        el.volume = fadeInMs > 0 ? vol * 0.65 : vol;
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
              try {
                el.volume = vol;
              } catch (_) {}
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
          try {
            el.volume = vol;
          } catch (_) {}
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
     Đường tín hiệu: sfxBus -> Presence High-Shelf (+1.8dB @ 2.6kHz) -> Compressor -> master
     ------------------------------------------------------------------------ */
  function syncMasterGain() {
    if (master && ctx) {
      master.gain.setTargetAtTime(enabled ? targetSfxVol() : 0.0001, ctx.currentTime, 0.06);
    }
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

      // Vang nhẹ ấm áp hòa cùng không khí phòng giấy lãng mạn
      const dly = ctx.createDelay(1.2);
      dly.delayTime.value = 0.34;
      const damp = ctx.createBiquadFilter();
      damp.type = "lowpass";
      damp.frequency.value = 2300;
      const fb = ctx.createGain();
      fb.gain.value = 0.24;
      const wet = ctx.createGain();
      wet.gain.value = 0.26;
      dly.connect(damp);
      damp.connect(fb);
      fb.connect(dly);
      damp.connect(wet);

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
      master.gain.value = targetSfxVol();

      sfxBus.connect(presence);
      sfxBus.connect(dly);
      wet.connect(presence);
      outNode.connect(master);
      master.connect(ctx.destination);

      const len = ctx.sampleRate * 1.5;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, vol, type = "sine", delay = 0, attack = 0.012) {
    const c = ensureContext();
    if (!c || !sfxBus) return;
    const t = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(attack, dur * 0.35));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(sfxBus);
    osc.start(t);
    osc.stop(t + dur + 0.04);
  }

  function chimeTone(freq, dur, vol, delay = 0) {
    tone(freq, dur, vol, "triangle", delay, 0.01);
    tone(freq * 2, dur * 0.62, vol * 0.25, "sine", delay + 0.008, 0.01);
  }

  function noiseBurst(dur, freqFrom, freqTo, q, vol, delay = 0) {
    const c = ensureContext();
    if (!c || !noiseBuf || !sfxBus) return;
    const t = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const filter = c.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(freqFrom, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqTo), t + dur);
    filter.Q.value = q;

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.045, dur * 0.24));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(sfxBus);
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
          tone(midiToFreq(ch[0] + iv), BAR, 0.025 / (i + 1), "sine", d, 1.2);
        });
        PAT.forEach((p, i) => {
          if (Math.random() < 0.78) {
            const d = Math.max(0, t + (i * BAR) / 8 - ctx.currentTime);
            tone(midiToFreq(ch[p]), 1.5, 0.036, "triangle", d, 0.015);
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

    // Tiếng chạm từng nhịp bánh sinh nhật / chọn ảnh (ngũ cung Đô trưởng ngọt ngào, rõ nhẹ)
    blip(n = 0) {
      if (!enabled) return;
      const notes = [523.25, 587.33, 659.25, 783.99, 880.0];
      const f = notes[Math.abs(n) % notes.length];
      noiseBurst(0.032, 2400, 1300, 2.3, 0.075, 0);
      chimeTone(f, 0.28, 0.105, 0);
    },

    // Hợp âm chúc mừng lấp lánh (hoàn tất bánh kem / mở bất ngờ / mốc kỷ niệm)
    chime() {
      if (!enabled) return;
      [523.25, 659.25, 783.99, 987.77, 1046.5].forEach((f, i) => {
        chimeTone(f, 1.35, 0.115, i * 0.085);
      });
      noiseBurst(0.55, 3200, 1400, 1.7, 0.08, 0.08);
    },

    // Tiếng mở nắp hộp quà đầu trang
    giftOpen() {
      if (!enabled) return;
      noiseBurst(0.36, 1500, 580, 1.25, 0.24, 0);
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        chimeTone(f, 1.15, 0.105, 0.04 + i * 0.075);
      });
    },

    // Tiếng mở dấu sáp & phong thư cuối trang
    envelopeOpen() {
      if (!enabled) return;
      noiseBurst(0.34, 1950, 760, 1.4, 0.22, 0);
      [523.25, 659.25, 783.99, 987.77].forEach((f, i) => {
        chimeTone(f, 1.25, 0.095, 0.06 + i * 0.09);
      });
    },
  };
})();
