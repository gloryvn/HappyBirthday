/* ==========================================================================
   GIẢI — Hệ thống âm thanh:
   - Nhạc nền: HTML5 <audio autoplay loop> chuẩn luồng Media Playback
     (navigator.audioSession = "playback" + MediaSession API), vượt chế độ
     im lặng trên điện thoại, phát ngay khi truy cập trang và lặp liên tục giai.mp3.
   - Hiệu ứng chuyển động & xuất hiện (SFX): Web Audio cân bằng hài hòa với
     giai.mp3 — đủ rõ nét, tinh tế mà không lấn át giai điệu nền.
   ========================================================================== */
window.GiaiSound = (() => {
  "use strict";

  const ASSETS = window.GIAI_ASSETS || {};
  const BGM_TRACKS = Array.isArray(ASSETS.bgmTracks)
    ? ASSETS.bgmTracks.filter((t) => t && typeof t.src === "string" && t.src.length > 0)
    : [];

  // Nhạc nền giai.mp3 vang rõ ngay từ đoạn mở đầu hộp nhạc; SFX tách nhẹ, không lấn át
  const TARGET_BGM_VOLUME = 0.72;
  const MASTER_SFX_GAIN = 0.68;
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
  let sfxBus = null;
  let master = null;
  let noiseBuf = null;

  let enabled = true;
  let userMuted = false;
  let autoplayBlocked = false;
  let hasPlayedOnce = false;

  let bgAudio = null;
  let trackIdx = 0;
  let isVolumeWritable = true;
  let playInFlight = false;
  let internalPause = false;
  let gestureListenersAttached = false;
  let mediaSessionHandlersBound = false;
  let fadeRaf = 0;

  const failedTracks = new Set();
  const prefetchedSrcs = new Set();
  const stateListeners = new Set();

  let ambientTimer = 0;
  let ambientRunning = false;

  // Hợp âm dự phòng (chỉ dùng nếu không tải được file giai.mp3)
  const CHORDS = [
    [293.66, 349.23, 440.0, 523.25, 659.25],
    [233.08, 293.66, 349.23, 440.0, 587.33],
    [261.63, 349.23, 440.0, 523.25, 659.25],
    [220.0, 293.66, 329.63, 440.0, 523.25],
  ];
  let chordIdx = 0;

  /* ------------------------------------------------------------------------
     Cấu hình luồng âm thanh Media Playback (không dùng luồng thông báo/ambient)
     Giúp phát được nhạc nền bình thường ngay cả khi gạt nút im lặng trên iPhone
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

  function getStateSnapshot() {
    return {
      enabled,
      userMuted,
      autoplayBlocked,
      playing: Boolean(bgAudio && !bgAudio.paused && !bgAudio.ended),
      trackIndex: trackIdx,
      trackCount: BGM_TRACKS.length,
    };
  }

  function notifyStateChange() {
    const snap = getStateSnapshot();
    stateListeners.forEach((fn) => {
      try {
        fn(snap);
      } catch (_) {}
    });
  }

  /* ------------------------------------------------------------------------
     Media Session API — Đăng ký trình phát nhạc chuẩn hệ điều hành
     (Hiển thị thông tin bài nhạc & đồng bộ điều khiển tai nghe / màn hình khóa)
     ------------------------------------------------------------------------ */
  function syncMediaSession(isPlaying) {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !navigator.mediaSession) {
      return;
    }
    const ms = navigator.mediaSession;
    const track = BGM_TRACKS[trackIdx];

    if (track && typeof window.MediaMetadata === "function") {
      try {
        const artwork = ASSETS.coverFront
          ? [{ src: resolveUrl(ASSETS.coverFront), sizes: "512x512", type: "image/jpeg" }]
          : [];
        ms.metadata = new window.MediaMetadata({
          title: track.title || "Giải — Nhạc nền",
          artist: "pupu’s gift",
          album: "Giải",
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
      if (BGM_TRACKS.length > 1) {
        bindAction("nexttrack", () => {
          userMuted = false;
          enabled = true;
          switchToTrack((trackIdx + 1) % BGM_TRACKS.length, { fadeInMs: 250 });
        });
        bindAction("previoustrack", () => {
          userMuted = false;
          enabled = true;
          switchToTrack((trackIdx - 1 + BGM_TRACKS.length) % BGM_TRACKS.length, { fadeInMs: 250 });
        });
      }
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

  function warmNextTrack() {
    if (BGM_TRACKS.length < 2) return;
    const nextIdx = (trackIdx + 1) % BGM_TRACKS.length;
    const nextSrc = BGM_TRACKS[nextIdx].src;
    if (!nextSrc || prefetchedSrcs.has(nextSrc)) return;
    prefetchedSrcs.add(nextSrc);

    setTimeout(() => {
      if (!enabled || userMuted) return;
      fetch(nextSrc, { credentials: "same-origin" })
        .then((res) => (res.ok ? res.blob() : null))
        .catch(() => {
          prefetchedSrcs.delete(nextSrc);
        });
    }, 1800);
  }

  /* ------------------------------------------------------------------------
     Khởi tạo thẻ <audio> thuần Media Pipeline (không đi qua createMediaElementSource
     để đảm bảo iOS Safari & Android luôn định tuyến đúng luồng Media Playback)
     ------------------------------------------------------------------------ */
  function ensureBgmElement() {
    if (bgAudio) return bgAudio;
    if (BGM_TRACKS.length === 0) return null;

    let el = document.getElementById("giai-bgm");
    if (!el) {
      el = document.createElement("audio");
      el.id = "giai-bgm";
      el.hidden = true;
      el.setAttribute("aria-hidden", "true");
      (document.body || document.documentElement).appendChild(el);
    }

    el.preload = "auto";
    el.autoplay = true;
    el.playsInline = true;
    el.setAttribute("playsinline", "");
    el.setAttribute("webkit-playsinline", "");
    el.loop = BGM_TRACKS.length === 1;
    el.muted = false;

    const firstUrl = resolveUrl(BGM_TRACKS[trackIdx].src);
    if (!el.getAttribute("src") || resolveUrl(el.getAttribute("src")) !== firstUrl) {
      el.src = BGM_TRACKS[trackIdx].src;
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

    // Ngay khi dữ liệu âm thanh sẵn sàng -> thử phát ngay nếu chưa kịp chạy lúc mới vào trang
    const retryAutoplayWhenReady = () => {
      if (enabled && !userMuted && !hasPlayedOnce && bgAudio.paused && !playInFlight) {
        startBgmPlayback({ fadeInMs: 0 });
      }
    };
    bgAudio.addEventListener("loadeddata", retryAutoplayWhenReady);
    bgAudio.addEventListener("canplay", retryAutoplayWhenReady);

    bgAudio.addEventListener("playing", () => {
      hasPlayedOnce = true;
      playInFlight = false;
      autoplayBlocked = false;
      failedTracks.delete(trackIdx);
      removeGestureUnlockListeners();
      if (isVolumeWritable && !fadeRaf) {
        try {
          bgAudio.volume = TARGET_BGM_VOLUME;
        } catch (_) {}
      }
      syncMediaSession(true);
      notifyStateChange();
      warmNextTrack();
    });

    bgAudio.addEventListener("pause", () => {
      playInFlight = false;
      if (bgAudio.ended) return;
      syncMediaSession(false);

      // Chỉ coi là người dùng chủ động tắt nếu nhạc ĐÃ từng phát trước đó (tránh lỗi pause lúc autoplay bị chặn)
      if (hasPlayedOnce && !internalPause && document.visibilityState === "visible" && enabled && !autoplayBlocked) {
        userMuted = true;
        enabled = false;
        syncMasterGain();
      }
      internalPause = false;
      notifyStateChange();
    });

    // Hết bài hiện tại -> lặp lại bài (giai.mp3) hoặc chuyển bài kế tiếp (nếu nhiều bài)
    bgAudio.addEventListener("ended", () => {
      playInFlight = false;
      if (!enabled || userMuted || BGM_TRACKS.length === 0) return;
      const nextIdx = (trackIdx + 1) % BGM_TRACKS.length;
      switchToTrack(nextIdx, { fadeInMs: 0 });
    });

    bgAudio.addEventListener("error", () => {
      playInFlight = false;
      failedTracks.add(trackIdx);
      if (failedTracks.size < BGM_TRACKS.length) {
        const nextIdx = (trackIdx + 1) % BGM_TRACKS.length;
        switchToTrack(nextIdx, { fadeInMs: 0 });
      } else if (enabled && !userMuted) {
        startFallbackAmbient();
      }
    });

    return bgAudio;
  }

  function switchToTrack(nextIndex, { fadeInMs = 0 } = {}) {
    if (BGM_TRACKS.length === 0) return;
    const el = ensureBgmElement();
    if (!el) return;

    trackIdx = ((nextIndex % BGM_TRACKS.length) + BGM_TRACKS.length) % BGM_TRACKS.length;
    const targetSrc = BGM_TRACKS[trackIdx].src;

    cancelVolumeFade();
    if (resolveUrl(el.currentSrc || el.getAttribute("src") || "") !== resolveUrl(targetSrc)) {
      el.src = targetSrc;
    } else {
      try {
        el.currentTime = 0;
      } catch (_) {}
    }

    syncMediaSession(false);
    startBgmPlayback({ fadeInMs });
  }

  function startBgmPlayback({ fadeInMs = 0 } = {}) {
    if (!enabled || userMuted) return;
    if (BGM_TRACKS.length === 0 || failedTracks.size >= BGM_TRACKS.length) {
      startFallbackAmbient();
      return;
    }

    configureAudioSession();
    const el = ensureBgmElement();
    if (!el) return;
    cancelVolumeFade();

    if (!el.paused && !el.ended) {
      hasPlayedOnce = true;
      autoplayBlocked = false;
      removeGestureUnlockListeners();
      if (isVolumeWritable) {
        fadeBgmVolume(TARGET_BGM_VOLUME, Math.min(fadeInMs, 240));
      }
      syncMediaSession(true);
      notifyStateChange();
      return;
    }
    if (playInFlight) return;

    internalPause = false;
    el.muted = false;
    if (isVolumeWritable) {
      try {
        // Không bắt đầu từ 0.02 để đoạn dạo hộp nhạc đầu giai.mp3 vang rõ ngay lập tức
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
      notifyStateChange();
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
          notifyStateChange();
        })
        .catch((err) => {
          playInFlight = false;
          if (err && err.name === "AbortError") return;
          autoplayBlocked = true;
          attachGestureUnlockListeners();
          notifyStateChange();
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
      notifyStateChange();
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
    ensure();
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
     Tách bạch nhẹ nhàng khỏi giai.mp3 (+1.8dB @ 2.6kHz + Compressor mềm)
     để nghe rõ từng thao tác mà tuyệt đối không lấn át nhạc nền
     ------------------------------------------------------------------------ */
  function syncMasterGain() {
    if (master && ctx) {
      master.gain.setTargetAtTime(enabled ? MASTER_SFX_GAIN : 0.0001, ctx.currentTime, 0.06);
    }
  }

  function ensure() {
    if (!enabled) return null;
    configureAudioSession();
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();

      sfxBus = ctx.createGain();
      sfxBus.gain.value = 1.0;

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
      master.gain.value = MASTER_SFX_GAIN;

      sfxBus.connect(presence);
      outNode.connect(master);
      master.connect(ctx.destination);

      // Buffer nhiễu trắng dùng cho tiếng lật giấy, trượt phiếu & làn khói
      const len = ctx.sampleRate * 2;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, vol, type = "sine", delay = 0, attack = 0.014) {
    const c = ensure();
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

  // Nốt chuông nhẹ tinh tế kèm họa âm quãng tám dịu
  function chimeTone(freq, dur, vol, delay = 0) {
    tone(freq, dur, vol, "triangle", delay, 0.012);
    tone(freq * 2, dur * 0.62, vol * 0.25, "sine", delay + 0.008, 0.012);
  }

  function noiseBurst(dur, freqFrom, freqTo, q, vol, delay = 0) {
    const c = ensure();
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
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.05, dur * 0.24));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(sfxBus);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  function scheduleAmbient() {
    if (!ambientRunning || !enabled) return;
    const c = ensure();
    if (!c) return;
    const chord = CHORDS[chordIdx % CHORDS.length];
    chordIdx++;

    chord.forEach((f, i) => {
      if (i < 3) tone(f * 0.5, 4.6, 0.02, "sine", i * 0.22);
      if (Math.random() < 0.72) {
        tone(f, 2.4, 0.024, "triangle", 0.35 + i * 0.55 + Math.random() * 0.35);
      }
    });

    ambientTimer = setTimeout(scheduleAmbient, 5200);
  }

  function startFallbackAmbient() {
    if (ambientRunning || !enabled) return;
    ambientRunning = true;
    scheduleAmbient();
  }

  function stopFallbackAmbient() {
    clearTimeout(ambientTimer);
    ambientTimer = 0;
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
      ensure();
      if (ambientRunning) {
        stopFallbackAmbient();
        scheduleAmbient();
      }
    } else {
      removeGestureUnlockListeners();
      autoplayBlocked = false;
      stopBgmPlayback({ fadeOutMs: 200 });
      stopFallbackAmbient();
    }

    notifyStateChange();
    return enabled;
  }

  function toggle() {
    // Nếu trình duyệt vừa chặn autoplay ban đầu -> chạm nút loa sẽ phát nhạc ngay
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
    if (BGM_TRACKS.length === 0) return;
    ensureBgmElement();
    attachGestureUnlockListeners();
    startBgmPlayback({ fadeInMs: 0 });
  }

  window.addEventListener("load", () => {
    if (enabled && !userMuted && !hasPlayedOnce && bgAudio && bgAudio.paused && !playInFlight) {
      startBgmPlayback({ fadeInMs: 0 });
    }
  });

  window.addEventListener("pageshow", () => {
    if (enabled && !userMuted && bgAudio && bgAudio.paused && !playInFlight) {
      startBgmPlayback({ fadeInMs: 0 });
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && enabled && !userMuted && !autoplayBlocked) {
      if (bgAudio && bgAudio.paused && !bgAudio.ended) {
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
    unlock() {
      if (!enabled || userMuted) return;
      configureAudioSession();
      startBgmPlayback({ fadeInMs: 0 });
      ensure();
    },
    toggle,
    setEnabled,
    isEnabled: () => enabled,
    getState: getStateSnapshot,
    onStateChange(fn) {
      if (typeof fn !== "function") return () => {};
      stateListeners.add(fn);
      return () => stateListeners.delete(fn);
    },

    // Tiếng sột soạt giấy cotton nhẹ rõ khi lật từng trang sách
    pageTurn() {
      noiseBurst(0.38, 1350, 520, 1.2, 0.26, 0);
      noiseBurst(0.24, 2600, 1050, 1.9, 0.14, 0.06);
    },

    // Tiếng mở bìa sách cứng trang trọng, hòa mượt cùng giai.mp3
    bookOpen() {
      noiseBurst(0.52, 680, 260, 1.0, 0.3, 0);
      noiseBurst(0.28, 2100, 920, 1.7, 0.12, 0.08);
      chimeTone(293.66, 1.5, 0.11, 0.04);
      chimeTone(440.0, 1.65, 0.1, 0.16);
      chimeTone(587.33, 1.6, 0.08, 0.28);
    },

    // Tiếng đóng bìa sách chắc chắn
    bookClose() {
      noiseBurst(0.34, 360, 115, 0.9, 0.34, 0.06);
      tone(146.83, 0.5, 0.15, "sine", 0.06, 0.01);
      tone(220.0, 0.4, 0.07, "triangle", 0.08, 0.01);
    },

    // Tiếng phiếu giải mã giấy ngà trượt xuất hiện
    slipReveal() {
      noiseBurst(0.26, 1850, 760, 1.5, 0.18, 0);
      chimeTone(587.33, 0.58, 0.065, 0.05);
      chimeTone(880.0, 0.64, 0.05, 0.13);
    },

    // Tiếng màn chuyển chương điện ảnh xuất hiện
    chapterReveal() {
      noiseBurst(0.62, 520, 1400, 1.1, 0.1, 0);
      chimeTone(293.66, 1.45, 0.09, 0.04);
      chimeTone(440.0, 1.55, 0.085, 0.16);
      chimeTone(659.25, 1.6, 0.075, 0.28);
    },

    // Tiếng gõ số & gạch triệt tiêu gọn nhẹ
    keyTick() {
      noiseBurst(0.03, 2500, 1450, 2.4, 0.08, 0);
      tone(740 + Math.random() * 60, 0.07, 0.07, "triangle", 0, 0.006);
    },

    // Tiếng báo mật mã chưa đúng / trang đang niêm phong
    wrong() {
      tone(195, 0.24, 0.12, "triangle", 0, 0.008);
      tone(98, 0.2, 0.055, "sawtooth", 0, 0.01);
      tone(164, 0.3, 0.11, "triangle", 0.095, 0.008);
    },

    // Tiếng giải mã thành công + làn khói tan biến
    unlockSmoke() {
      [440, 554.37, 659.25, 880].forEach((f, i) => {
        chimeTone(f, 1.65, 0.11, i * 0.08);
      });
      noiseBurst(1.6, 920, 230, 0.85, 0.22, 0.22);
      noiseBurst(0.85, 2500, 1050, 1.6, 0.08, 0.32);
    },

    // Tiếng chuyển khung & ảnh kỷ niệm xuất hiện (Chương 2)
    filmClick() {
      noiseBurst(0.068, 2800, 1150, 2.3, 0.2, 0);
      chimeTone(523.25, 0.78, 0.085, 0.04);
    },

    // Tiếng lật photocard / thẻ kỷ niệm 3D
    cardFlip() {
      noiseBurst(0.2, 2200, 800, 1.5, 0.22, 0);
      chimeTone(659.25, 0.5, 0.085, 0.025);
    },

    // Tiếng mảnh ghép 3D bay khớp vào vị trí
    puzzleSnap(progress = 0.5) {
      const f = 520 + progress * 460 + (Math.random() - 0.5) * 40;
      noiseBurst(0.038, 2600, 1400, 2.3, 0.09, 0);
      chimeTone(f, 0.18, 0.08, 0.005);
    },

    // Hợp âm hoàn tất bức tranh 3D
    puzzleComplete() {
      [392, 493.88, 587.33, 783.99, 987.77].forEach((f, i) => {
        chimeTone(f, 2.0, 0.11, i * 0.09);
      });
      noiseBurst(0.65, 3000, 1350, 1.7, 0.07, 0.12);
    },

    // Tiếng xoay bánh răng ổ khóa số 333
    dialTick() {
      noiseBurst(0.028, 3100, 1700, 2.5, 0.11, 0);
      tone(980 + Math.random() * 140, 0.05, 0.065, "triangle", 0, 0.004);
    },

    // Tiếng chốt khớp từng con số trên ổ khóa
    dialLock(index) {
      const notes = [523.25, 659.25, 783.99];
      const f = notes[index % 3];
      noiseBurst(0.042, 2300, 4000, 3.0, 0.16, 0);
      tone(f, 0.98, 0.13, "triangle", 0.01, 0.008);
      tone(f * 1.5, 0.78, 0.07, "sine", 0.03, 0.01);
      tone(f * 2, 0.68, 0.04, "sine", 0.045, 0.01);
    },

    // Tiếng giấy nâng nhẹ & dòng hợp âm celesta khi trang sách tan thành bụi vàng
    finaleWindup() {
      const shimmer = [293.66, 329.63, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0];
      noiseBurst(0.9, 460, 1550, 1.0, 0.15, 0.03);
      noiseBurst(1.45, 320, 1180, 0.9, 0.12, 0.5);
      shimmer.forEach((f, i) => {
        const d = 0.08 + i * 0.165;
        chimeTone(f, 1.4, 0.075, d);
      });
      tone(146.83, 2.3, 0.1, "sine", 0.42);
      tone(220.0, 2.1, 0.075, "sine", 0.68);
    },

    // Hợp âm & chuông cao khi đường viền vàng hội tụ thành chiếc rương hoa hạnh nhân
    chestReveal() {
      tone(146.83, 2.6, 0.13, "sine", 0);
      tone(220.0, 2.4, 0.1, "sine", 0.05);
      noiseBurst(0.95, 360, 980, 1.1, 0.11, 0.06);
      [587.33, 739.99, 880.0, 1174.66].forEach((f, i) => {
        chimeTone(f, 1.9, 0.1, 0.15 + i * 0.09);
      });
    },

    // Hai tiếng lẫy bấm + bật gọng khóa kép và làn sáng mở nắp rương ấm áp
    padlockOpen() {
      noiseBurst(0.042, 1350, 2600, 2.8, 0.19, 0);
      tone(987.77, 0.1, 0.09, "triangle", 0.005, 0.005);
      noiseBurst(0.064, 2100, 4000, 3.0, 0.24, 0.11);
      chimeTone(1479.98, 0.2, 0.12, 0.115);
      noiseBurst(0.13, 900, 2200, 1.7, 0.12, 0.18);
      noiseBurst(0.7, 260, 880, 1.15, 0.11, 0.26);
      [293.66, 369.99, 440.0, 587.33, 659.25, 880.0].forEach((f, i) => {
        if (i < 2) tone(f, 2.25, 0.11, "sine", 0.22 + i * 0.06);
        else chimeTone(f, 2.2, 0.11, 0.22 + i * 0.06);
      });
    },

    finaleChord() {
      [293.66, 369.99, 440, 587.33, 739.99, 880].forEach((f, i) => {
        chimeTone(f, 3.2, 0.12, i * 0.1);
      });
    },

    // Nốt hộp nhạc nhẹ rõ theo từng chữ cái hiện số quy ước (âm giai ngũ cung)
    letterPop(idx = 0) {
      const scale = [392.0, 440.0, 493.88, 587.33, 659.25, 783.99, 880.0, 987.77];
      const f = scale[idx % scale.length];
      chimeTone(f, 0.26, 0.075, 0);
    },

    // Tiếng cộng dồn tổng nhẹ rõ
    sumTick(progress = 0.5) {
      const f = 460 + progress * 380;
      chimeTone(f, 0.13, 0.06, 0);
    },

    // Tiếng chốt mỗi bước suy luận toán học & xuất hiện dòng giải
    stepChime(step = 0) {
      const base = [440, 523.25, 587.33, 659.25][step % 4];
      chimeTone(base, 0.68, 0.1, 0);
      tone(base * 1.5, 0.58, 0.06, "sine", 0.045, 0.01);
    },

    // Hợp âm bừng sáng khi lộ đáp án 1512 / 15129
    clueReveal() {
      [440, 554.37, 659.25, 880, 1108.73].forEach((f, i) => {
        chimeTone(f, 1.95, 0.11, i * 0.075);
      });
      noiseBurst(0.55, 3400, 1500, 1.7, 0.07, 0.08);
    },
  };
})();
