/* ==========================================================================
   GIẢI — Hệ thống âm thanh:
   - Nhạc nền: HTML5 <audio autoplay loop> chuẩn luồng Media Playback
     (navigator.audioSession = "playback" + MediaSession API), vượt chế độ
     im lặng trên điện thoại, phát ngay khi truy cập trang và lặp liên tục giai.mp3.
   - Hiệu ứng chuyển động & xuất hiện (SFX): Web Audio đồng bộ tuyệt đối giọng
     Rê trưởng (D Major) của giai.mp3, tách 2 bus (melodic + foley), phòng vang
     đồng nhịp 81 BPM, EQ khoang tần số 2.5 kHz, Compressor + Safety Limiter và
     ducking nhạc nền mượt mà theo từng khoảnh khắc điện ảnh.
   ========================================================================== */
window.GiaiSound = (() => {
  "use strict";

  const ASSETS = window.GIAI_ASSETS || {};
  const BGM_TRACKS = Array.isArray(ASSETS.bgmTracks)
    ? ASSETS.bgmTracks.filter((t) => t && typeof t.src === "string" && t.src.length > 0)
    : [];

  // Nhạc nền giai.mp3 ấm áp cân bằng; SFX tách phổ rõ nét, hòa âm thuần Rê trưởng (D Major)
  const TARGET_BGM_VOLUME = 0.54;
  const MASTER_SFX_GAIN = 1.0;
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

  // Thang âm ngũ cung Rê trưởng (D Major: D-E-F#-A-B) đồng điệu 100% với giai.mp3
  const D_PENTA = [440.0, 493.88, 587.33, 659.25, 739.99, 880.0, 987.77, 1174.66];
  const D_PENTA_HI = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51];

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
  let trackIdx = 0;
  let isVolumeWritable = true;
  let playInFlight = false;
  let internalPause = false;
  let gestureListenersAttached = false;
  let mediaSessionHandlersBound = false;
  let fadeRaf = 0;

  // Quản lý âm lượng BGM 2 lớp: baseBgmVol (fade vào/ra) × duckFactor (nhường không gian mượt cho SFX)
  let baseBgmVol = TARGET_BGM_VOLUME;
  let duckFactor = 1;
  let duckTarget = 1;
  let duckHoldUntil = 0;
  let duckReleaseMs = 700;
  let duckRaf = 0;
  let duckLastTs = 0;

  let tickSeq = 0;
  let dialSeq = 0;

  const failedTracks = new Set();
  const prefetchedSrcs = new Set();
  const stateListeners = new Set();

  let ambientTimer = 0;
  let ambientRunning = false;

  // Hợp âm dự phòng Rê trưởng ấm áp Dmaj9 -> Bm9 -> Gmaj7 -> A6/9 (chỉ dùng nếu không tải được giai.mp3)
  const CHORDS = [
    [293.66, 369.99, 440.0, 554.37, 659.25],
    [246.94, 293.66, 369.99, 440.0, 554.37],
    [196.0, 293.66, 369.99, 493.88, 587.33],
    [220.0, 329.63, 369.99, 493.88, 554.37],
  ];
  let chordIdx = 0;

  function effectiveSfxDrive() {
    // Trên iOS, <audio>.volume bị khóa cứng ở 1.0 (+5.3dB so với Desktop 0.54)
    // nên cộng bù lực trước Limiter để SFX luôn sắc rõ hài hòa trên mọi thiết bị.
    return isVolumeWritable ? MASTER_SFX_GAIN : Math.min(1.65, MASTER_SFX_GAIN * 1.42);
  }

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

  function duckBgm(depth = 0.72, holdMs = 280, releaseMs = 740) {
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
    baseBgmVol = TARGET_BGM_VOLUME;
    applyBgmVolume();
    syncMasterGain();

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
        baseBgmVol = TARGET_BGM_VOLUME;
        applyBgmVolume();
      }
      syncMediaSession(true);
      notifyStateChange();
      warmNextTrack();
    });

    bgAudio.addEventListener("pause", () => {
      playInFlight = false;
      if (bgAudio.ended) return;
      resetDuck();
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
              baseBgmVol = TARGET_BGM_VOLUME;
              applyBgmVolume();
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
          baseBgmVol = TARGET_BGM_VOLUME;
          applyBgmVolume();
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
     Đường tín hiệu:
       sfxBus (melodic) + foleyBus (tactile)
       -> Phòng vang thư phòng ấm đồng nhịp 81 BPM (HPF 280Hz -> Delay 0.24s/0.37s -> LPF 2.7kHz)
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
    const len = Math.floor(c.sampleRate * 2);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const ch = buf.getChannelData(0);
    // Pha 60% nhiễu trắng + 40% nhiễu hồng mềm cho tiếng lật giấy cotton, khói & chốt khóa tự nhiên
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

  function ensure() {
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

      // Phòng vang thư phòng ấm áp đồng điệu không gian của giai.mp3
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
      fb.gain.value = 0.23;

      const wet = ctx.createGain();
      wet.gain.value = 0.24;

      const foleyWet = ctx.createGain();
      foleyWet.gain.value = 0.08;

      revIn.connect(d1);
      d1.connect(damp);
      damp.connect(d2);
      d2.connect(fb);
      fb.connect(d1);
      damp.connect(wet);
      d2.connect(wet);

      // Tách phổ tần tinh tế khỏi dải trầm-trung dày của giai.mp3 (86.7% năng lượng < 800Hz)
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
    const c = ensure();
    const targetBus = bus || sfxBus;
    if (!c || !targetBus) return;
    const t = c.currentTime + Math.max(0.004, delay);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(attack, dur * 0.28));
    g.gain.exponentialRampToValueAtTime(0.0002, t + dur);
    osc.connect(g);
    g.connect(targetBus);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  // Nốt celesta / chuông pha lê 3 bậc họa âm xuyên sáng êm ái trên nền giai.mp3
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
    const c = ensure();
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

    // Bù suy hao năng lượng do lọc bandpass để tiếng lật trang, khóa & làn khói rõ nét tự nhiên
    const midFreq = Math.sqrt(Math.max(100, freqFrom) * Math.max(80, freqTo));
    const bpMakeup = Math.min(
      4.6,
      Math.max(1.6, Math.sqrt((c.sampleRate * 0.5 * Math.max(0.7, q)) / Math.max(220, midFreq)) * 0.82)
    );
    const peakGain = Math.min(2.4, Math.max(0.0002, vol * bpMakeup));

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peakGain, t + Math.min(0.036, dur * 0.22));
    g.gain.exponentialRampToValueAtTime(0.0002, t + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(targetBus);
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
      if (i < 3) tone(f * 0.5, 4.6, 0.028, "sine", i * 0.22);
      if (Math.random() < 0.72) {
        tone(f, 2.4, 0.034, "triangle", 0.35 + i * 0.55 + Math.random() * 0.35);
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

    // Tiếng sột soạt giấy cotton chân thực, sắc rõ khi lật từng trang sách
    pageTurn() {
      if (!enabled) return;
      duckBgm(0.86, 140, 420);
      noiseBurst(0.38, 1450, 540, 1.2, 0.4, 0);
      noiseBurst(0.24, 2900, 1150, 1.8, 0.28, 0.05);
    },

    // Tiếng mở bìa sách cứng trang trọng, hòa âm Rê trưởng mượt cùng giai.mp3
    bookOpen() {
      if (!enabled) return;
      duckBgm(0.68, 580, 920);
      noiseBurst(0.5, 720, 270, 1.0, 0.46, 0);
      noiseBurst(0.28, 2300, 960, 1.6, 0.26, 0.07);
      chimeTone(293.66, 1.55, 0.24, 0.04);
      chimeTone(440.0, 1.65, 0.23, 0.15);
      chimeTone(587.33, 1.65, 0.22, 0.26);
      chimeTone(739.99, 1.5, 0.18, 0.36);
    },

    // Tiếng đóng bìa sách chắc chắn, ấm trầm (gập trang cuối & khép bìa cứng)
    bookClose() {
      if (!enabled) return;
      duckBgm(0.72, 340, 680);
      noiseBurst(0.28, 1280, 420, 1.2, 0.32, 0);
      noiseBurst(0.34, 390, 115, 0.9, 0.50, 0.14);
      tone(146.83, 0.56, 0.30, "sine", 0.14, 0.008, foleyBus);
      tone(220.0, 0.44, 0.18, "triangle", 0.16, 0.008, sfxBus);
      chimeTone(440.0, 0.72, 0.14, 0.22);
    },

    // Tiếng lướt gió celesta Rê trưởng khi camera bay 2 vòng quanh quyển sách 3D đóng
    orbitWhoosh(loopIdx = 0) {
      if (!enabled) return;
      const isSecond = loopIdx >= 1;
      duckBgm(isSecond ? 0.66 : 0.74, 720, 960);
      noiseBurst(1.15, isSecond ? 420 : 320, isSecond ? 1480 : 1120, 0.95, 0.22, 0);
      const notes = isSecond
        ? [369.99, 440.0, 587.33, 739.99, 880.0]
        : [293.66, 369.99, 440.0, 587.33];
      notes.forEach((f, i) => {
        chimeTone(f, 1.45, isSecond ? 0.17 : 0.15, 0.06 + i * 0.15);
      });
    },

    // Tiếng rã hạt pha lê mượt như lụa khi quyển sách xoay 4 vòng và tan dần thành 15.500 chấm sáng
    bookDissolveShimmer() {
      if (!enabled) return;
      duckBgm(0.64, 1200, 1150);
      noiseBurst(1.05, 620, 2100, 1.05, 0.26, 0.02);
      noiseBurst(1.45, 380, 1450, 0.95, 0.20, 0.38);
      [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66].forEach((f, i) => {
        chimeTone(f, 1.60, 0.19, 0.04 + i * 0.13);
      });
      tone(146.83, 2.25, 0.22, "sine", 0.22);
      tone(220.0, 2.05, 0.16, "sine", 0.44);
    },

    // Tiếng gió xoay celesta Rê trưởng theo chuỗi 4 vòng xoay quyển sách vừa xoay vừa tan hạt
    bookSpinDissolve(phaseIdx = 0) {
      if (!enabled) return;
      const isLate = phaseIdx >= 1;
      duckBgm(isLate ? 0.64 : 0.72, 820, 980);
      noiseBurst(1.35, isLate ? 460 : 310, isLate ? 1680 : 1180, 0.95, 0.22, 0);
      const notes = isLate
        ? [440.0, 587.33, 739.99, 880.0, 1174.66]
        : [293.66, 369.99, 440.0, 587.33];
      notes.forEach((f, i) => {
        chimeTone(f, 1.55, isLate ? 0.18 : 0.15, 0.06 + i * 0.16);
      });
    },

    // Hợp âm tinh vân huyền ảo khi 15.5k hạt ánh sáng kết tụ thành Cung Nhân Mã 3D & vầng trăng ♐
    sagittariusForm() {
      if (!enabled) return;
      duckBgm(0.62, 1100, 1250);
      tone(146.83, 2.85, 0.22, "sine", 0.02, 0.24);
      tone(220.0, 2.60, 0.16, "sine", 0.10, 0.24);
      noiseBurst(1.15, 520, 1850, 1.05, 0.20, 0.06);
      [293.66, 440.0, 587.33, 739.99, 880.0, 1318.51].forEach((f, i) => {
        chimeTone(f, 2.10, 0.18, 0.08 + i * 0.14);
      });
    },

    // Tiếng bật dây cung & vệt mũi tên sao băng phóng vút ngang khung hình mở sang "15 - 12 - 2009"
    starArrowRelease() {
      if (!enabled) return;
      duckBgm(0.58, 620, 960);
      noiseBurst(0.14, 1650, 4200, 2.4, 0.34, 0);
      tone(293.66, 0.18, 0.24, "triangle", 0, 0.004);
      noiseBurst(0.88, 920, 3100, 1.15, 0.24, 0.04);
      [739.99, 880.0, 1174.66, 1479.98, 1760.0].forEach((f, i) => {
        chimeTone(f, 1.35, 0.20, 0.02 + i * 0.075);
      });
    },

    // Tiếng chuông hộp nhạc Rê trưởng khẽ vang theo từng chữ số Ngày -> Tháng -> Năm (1, 5, 1, 2, 2, 0, 0, 9)
    dateDigitChime(idx = 0) {
      if (!enabled) return;
      const notes = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51, 1479.98];
      const f = notes[Math.abs(idx) % notes.length];
      chimeTone(f, 0.95, 0.17, 0);
      tone(f * 0.5, 0.55, 0.08, "sine", 0.015, 0.008);
    },

    // Hợp âm hộp nhạc Rê trưởng 9 ấm áp khi dãy số "15 - 12 - 2009" bừng sáng trọn vẹn từ các hạt ánh sáng
    dateRevealChord() {
      if (!enabled) return;
      duckBgm(0.60, 1150, 1350);
      tone(146.83, 2.65, 0.22, "sine", 0.02, 0.18);
      [440.0, 587.33, 659.25, 739.99, 880.0, 1174.66, 1318.51].forEach((f, i) => {
        chimeTone(f, 2.25, 0.21, 0.05 + i * 0.105);
      });
    },

    // Tiếng phiếu giải mã giấy ngà trượt xuất hiện
    slipReveal() {
      if (!enabled) return;
      duckBgm(0.84, 180, 520);
      noiseBurst(0.26, 2000, 820, 1.45, 0.34, 0);
      chimeTone(587.33, 0.62, 0.2, 0.045);
      chimeTone(880.0, 0.7, 0.18, 0.125);
    },

    // Tiếng màn chuyển chương điện ảnh xuất hiện (Rê trưởng ấm sáng)
    chapterReveal() {
      if (!enabled) return;
      duckBgm(0.7, 560, 920);
      noiseBurst(0.64, 540, 1550, 1.1, 0.26, 0);
      chimeTone(293.66, 1.5, 0.22, 0.04);
      chimeTone(440.0, 1.6, 0.23, 0.15);
      chimeTone(587.33, 1.65, 0.22, 0.26);
      chimeTone(739.99, 1.6, 0.19, 0.37);
    },

    // Tiếng gõ số & gạch triệt tiêu gọn nhẹ, chuẩn tông Rê trưởng
    keyTick() {
      if (!enabled) return;
      const f = tickSeq++ % 2 === 0 ? 739.99 : 880.0;
      noiseBurst(0.032, 2600, 1450, 2.2, 0.26, 0);
      tone(f, 0.08, 0.24, "triangle", 0, 0.005);
    },

    // Tiếng báo mật mã chưa đúng / trang đang niêm phong (gọn êm, không chói gắt)
    wrong() {
      if (!enabled) return;
      duckBgm(0.84, 220, 480);
      noiseBurst(0.07, 920, 380, 1.4, 0.24, 0);
      tone(246.94, 0.22, 0.26, "triangle", 0, 0.008, foleyBus);
      tone(123.47, 0.2, 0.15, "sine", 0, 0.01, foleyBus);
      tone(196.0, 0.3, 0.25, "triangle", 0.095, 0.008, foleyBus);
    },

    // Tiếng giải mã thành công + làn khói tan biến (Rê trưởng bừng sáng)
    unlockSmoke() {
      if (!enabled) return;
      duckBgm(0.64, 820, 1100);
      [440.0, 587.33, 739.99, 880.0, 1174.66].forEach((f, i) => {
        chimeTone(f, 1.75, 0.24, i * 0.075);
      });
      noiseBurst(1.55, 1020, 250, 0.85, 0.36, 0.18);
      noiseBurst(0.85, 2700, 1100, 1.5, 0.2, 0.28);
    },

    // Tiếng chuyển khung & ảnh kỷ niệm xuất hiện (Chương 2 — nốt D5 chuẩn giọng giai.mp3)
    filmClick() {
      if (!enabled) return;
      noiseBurst(0.068, 2900, 1200, 2.1, 0.36, 0);
      chimeTone(587.33, 0.84, 0.26, 0.035);
    },

    // Tiếng lật photocard / thẻ kỷ niệm 3D
    cardFlip() {
      if (!enabled) return;
      duckBgm(0.82, 160, 460);
      noiseBurst(0.2, 2300, 840, 1.45, 0.36, 0);
      chimeTone(659.25, 0.48, 0.24, 0.02);
      chimeTone(739.99, 0.56, 0.22, 0.065);
    },

    // Tiếng mảnh ghép 3D bay khớp vào vị trí (lượng tử hóa theo ngũ cung Rê trưởng)
    puzzleSnap(progress = 0.5) {
      if (!enabled) return;
      const idx = Math.min(D_PENTA_HI.length - 1, Math.max(0, Math.round(progress * (D_PENTA_HI.length - 1))));
      const f = D_PENTA_HI[idx];
      noiseBurst(0.04, 2700, 1450, 2.1, 0.26, 0);
      chimeTone(f, 0.22, 0.25, 0.004);
    },

    // Hợp âm hoàn tất bức tranh 3D (Rê trưởng 9 rực rỡ)
    puzzleComplete() {
      if (!enabled) return;
      duckBgm(0.64, 720, 1050);
      [440.0, 587.33, 659.25, 739.99, 880.0, 1174.66].forEach((f, i) => {
        chimeTone(f, 2.05, 0.24, i * 0.082);
      });
      noiseBurst(0.65, 3200, 1400, 1.55, 0.22, 0.1);
    },

    // Tiếng xoay bánh răng đồng ổ khóa số 333 (thay đổi sắc thái đầm & khô sắc hơn khi quay chậm)
    dialTick(speedNorm = 1, wheelIdx = 0) {
      if (!enabled) return;
      const slow = speedNorm < 0.55;
      if (slow) {
        const deepNotes = [440.0, 493.88, 587.33];
        const f = deepNotes[(dialSeq++ + wheelIdx) % deepNotes.length];
        noiseBurst(0.036, 1750, 3200, 2.8, 0.36, 0);
        tone(220.0, 0.048, 0.14, "triangle", 0, 0.003);
        tone(f, 0.075, 0.22, "triangle", 0.004, 0.004);
      } else {
        const pings = [880.0, 987.77, 1174.66];
        const f = pings[dialSeq++ % pings.length];
        noiseBurst(0.028, 3200, 1750, 2.3, 0.28, 0);
        tone(f, 0.058, 0.19, "triangle", 0, 0.004);
      }
    },

    // Tiếng chốt khớp tăng tiến 3 tầng cho từng số 3-3-3 (D5 -> F#5 -> A5 + bi khóa sập "khục")
    dialLock(index) {
      if (!enabled) return;
      const idx = Math.abs(index || 0) % 3;
      const notes = [587.33, 739.99, 880.0];
      const f = notes[idx];
      if (idx === 0) {
        duckBgm(0.84, 200, 480);
        noiseBurst(0.046, 2100, 3900, 2.6, 0.34, 0);
        tone(f, 0.92, 0.25, "triangle", 0.006, 0.005);
        tone(f * 1.5, 0.70, 0.13, "sine", 0.022, 0.008);
      } else if (idx === 1) {
        duckBgm(0.72, 300, 560);
        noiseBurst(0.052, 2350, 4400, 2.7, 0.38, 0);
        tone(f, 1.05, 0.27, "triangle", 0.006, 0.005);
        tone(f * 1.5, 0.84, 0.16, "sine", 0.022, 0.008);
        chimeTone(f * 2, 0.65, 0.12, 0.032);
      } else {
        // Số 3 cuối: hạ sâu nhạc nền tạo khoảng lặng nín thở + tiếng bi khóa sập gọn trong thân khóa
        duckBgm(0.46, 780, 920);
        noiseBurst(0.062, 1400, 3600, 2.9, 0.44, 0);
        tone(146.83, 0.28, 0.24, "sine", 0, 0.004);
        tone(f, 1.35, 0.30, "triangle", 0.008, 0.005);
        tone(f * 1.5, 1.15, 0.18, "sine", 0.024, 0.008);
        chimeTone(f * 2, 0.95, 0.15, 0.038);
      }
    },

    // Tiếng giấy nâng nhẹ & dòng hợp âm celesta Rê trưởng khi trang sách tan thành bụi vàng
    finaleWindup() {
      if (!enabled) return;
      duckBgm(0.68, 1250, 1100);
      const shimmer = [293.66, 329.63, 369.99, 440.0, 587.33, 659.25, 739.99, 880.0];
      noiseBurst(0.95, 500, 1700, 1.0, 0.3, 0.03);
      noiseBurst(1.45, 340, 1250, 0.9, 0.25, 0.45);
      shimmer.forEach((f, i) => {
        const d = 0.08 + i * 0.16;
        chimeTone(f, 1.48, 0.19, d);
      });
      tone(146.83, 2.35, 0.24, "sine", 0.4);
      tone(220.0, 2.15, 0.18, "sine", 0.66);
    },

    // Hợp âm & chuông cao khi đường viền vàng hội tụ thành chiếc rương hoa hạnh nhân
    chestReveal() {
      if (!enabled) return;
      duckBgm(0.66, 760, 1050);
      tone(146.83, 2.65, 0.28, "sine", 0);
      tone(220.0, 2.45, 0.22, "sine", 0.05);
      noiseBurst(0.95, 400, 1100, 1.05, 0.26, 0.05);
      [587.33, 739.99, 880.0, 1174.66].forEach((f, i) => {
        chimeTone(f, 1.95, 0.24, 0.14 + i * 0.085);
      });
    },

    // Nấc 1: chạm thử lực lên nút bấm xanh bên hông
    latchTouch() {
      if (!enabled) return;
      duckBgm(0.42, 420, 620);
      noiseBurst(0.026, 2100, 3600, 2.8, 0.24, 0);
      tone(369.99, 0.055, 0.13, "triangle", 0, 0.003);
    },

    // Nấc 2: ấn lún sâu kịch đáy nút bấm xanh + hạ sâu nhạc nền chuẩn bị cho khoảng lặng nín thở
    latchPress() {
      if (!enabled) return;
      duckBgm(0.30, 1020, 880);
      noiseBurst(0.048, 1450, 2950, 2.6, 0.44, 0);
      tone(293.66, 0.12, 0.26, "triangle", 0, 0.004);
      tone(880.0, 0.08, 0.16, "triangle", 0.02, 0.004);
    },

    // Âm nền trầm treo & nhịp tim đôi rất êm trong lúc giữ nén lò xo chờ bật khóa
    suspenseHold() {
      if (!enabled) return;
      duckBgm(0.28, 920, 760);
      tone(146.83, 0.72, 0.19, "sine", 0.02, 0.16);
      tone(220.0, 0.68, 0.11, "sine", 0.06, 0.18);
      tone(73.42, 0.15, 0.26, "sine", 0.10, 0.014);
      tone(73.42, 0.18, 0.21, "sine", 0.30, 0.014);
      noiseBurst(0.18, 2400, 3900, 4.2, 0.09, 0.22);
    },

    // Đúng mili-giây lò xo bật tung gọng khóa: "TÁCH — KENG!" sắc lạnh (chưa đổ nhạc kết ngay!)
    shackleSpringPop() {
      if (!enabled) return;
      duckBgm(0.56, 480, 920);
      noiseBurst(0.052, 2400, 4900, 2.8, 0.50, 0);
      tone(1174.66, 0.14, 0.28, "triangle", 0.004, 0.003);
      noiseBurst(0.092, 1400, 3100, 2.1, 0.34, 0.048);
      chimeTone(1760.0, 0.36, 0.28, 0.016);
      chimeTone(1174.66, 0.42, 0.20, 0.065);
    },

    // Tiếng ổ khóa chạm nhẹ lên mặt bàn gỗ khi tháo ra đặt cạnh rương
    lockPlace() {
      if (!enabled) return;
      noiseBurst(0.038, 480, 1180, 1.9, 0.28, 0);
      tone(196.0, 0.075, 0.18, "sine", 0, 0.003);
      chimeTone(1318.51, 0.15, 0.09, 0.032);
    },

    // Tiếng gạt ngửa chốt mây 3 thùy mạ chrome thoát khỏi khoen bạc
    haspFlip() {
      if (!enabled) return;
      duckBgm(0.68, 220, 480);
      noiseBurst(0.055, 2800, 5200, 2.5, 0.36, 0);
      tone(587.33, 0.12, 0.17, "triangle", 0.006, 0.004);
      chimeTone(1174.66, 0.28, 0.22, 0.014);
    },

    // Khe nắp rương hé nhẹ 8.5° rò rỉ ánh sáng vàng ấm (dẫn nhịp trước khi bung rộng)
    lidCrackReveal() {
      if (!enabled) return;
      duckBgm(0.50, 760, 920);
      noiseBurst(0.46, 320, 1120, 1.4, 0.22, 0.02);
      [293.66, 440.0, 587.33, 880.0].forEach((f, i) => {
        chimeTone(f, 1.35, 0.16, 0.04 + i * 0.11);
      });
    },

    // Khoảnh khắc nắp Hoa Hạnh Nhân bung rộng 45°: hợp âm Rê trưởng 9 vỡ òa rực rỡ
    chestBloomChord() {
      if (!enabled) return;
      duckBgm(0.60, 1300, 1500);
      noiseBurst(0.85, 290, 1050, 1.1, 0.26, 0.02);
      tone(146.83, 2.9, 0.26, "sine", 0);
      [293.66, 369.99, 440.0, 587.33, 739.99, 880.0, 1174.66, 1318.51].forEach((f, i) => {
        if (i < 2) tone(f, 2.55, 0.23, "sine", 0.06 + i * 0.06);
        else chimeTone(f, 2.65, 0.24, 0.06 + i * 0.065);
      });
    },

    // Giữ tương thích cho nhánh dự phòng SVG nếu trình duyệt không bật WebGL
    padlockOpen() {
      if (!enabled) return;
      duckBgm(0.6, 1200, 1200);
      noiseBurst(0.044, 1450, 2800, 2.5, 0.38, 0);
      tone(987.77, 0.11, 0.22, "triangle", 0.005, 0.004);
      noiseBurst(0.068, 2200, 4200, 2.7, 0.44, 0.11);
      chimeTone(1479.98, 0.24, 0.26, 0.115);
      noiseBurst(0.14, 960, 2400, 1.6, 0.26, 0.18);
      noiseBurst(0.75, 290, 960, 1.1, 0.26, 0.25);
      [293.66, 369.99, 440.0, 587.33, 739.99, 880.0, 1174.66].forEach((f, i) => {
        if (i < 2) tone(f, 2.35, 0.23, "sine", 0.22 + i * 0.055);
        else chimeTone(f, 2.3, 0.23, 0.22 + i * 0.055);
      });
    },

    finaleChord() {
      if (!enabled) return;
      duckBgm(0.62, 1100, 1400);
      [293.66, 369.99, 440.0, 587.33, 739.99, 880.0, 1174.66].forEach((f, i) => {
        chimeTone(f, 3.2, 0.24, i * 0.095);
      });
    },

    // Nốt hộp nhạc sắc rõ theo từng chữ cái hiện số quy ước (ngũ cung Rê trưởng)
    letterPop(idx = 0) {
      if (!enabled) return;
      const f = D_PENTA[Math.abs(idx) % D_PENTA.length];
      noiseBurst(0.025, 2600, 1500, 2.2, 0.17, 0);
      chimeTone(f, 0.3, 0.25, 0);
    },

    // Tiếng cộng dồn tổng nhẹ rõ (lượng tử hóa theo ngũ cung Rê trưởng)
    sumTick(progress = 0.5) {
      if (!enabled) return;
      const idx = Math.min(D_PENTA.length - 2, Math.max(0, Math.round(progress * (D_PENTA.length - 2))));
      const f = D_PENTA[idx];
      chimeTone(f, 0.16, 0.22, 0);
    },

    // Tiếng chốt mỗi bước suy luận toán học & xuất hiện dòng giải (thuần Rê trưởng)
    stepChime(step = 0) {
      if (!enabled) return;
      const base = [440.0, 587.33, 659.25, 739.99][Math.abs(step) % 4];
      chimeTone(base, 0.76, 0.27, 0);
      tone(base * 1.5, 0.64, 0.17, "sine", 0.042, 0.008);
    },

    // Hợp âm bừng sáng khi lộ đáp án 1512 / 15129 (Rê trưởng rạng rỡ)
    clueReveal() {
      if (!enabled) return;
      duckBgm(0.64, 780, 1080);
      [440.0, 587.33, 739.99, 880.0, 1174.66].forEach((f, i) => {
        chimeTone(f, 2.0, 0.25, i * 0.072);
      });
      noiseBurst(0.58, 3400, 1500, 1.55, 0.22, 0.07);
    },
  };
})();
