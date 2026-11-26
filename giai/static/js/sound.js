/* ==========================================================================
   GIẢI — Âm thanh điện ảnh tổng hợp bằng Web Audio (không cần file nhạc)
   ========================================================================== */
window.GiaiSound = (() => {
  "use strict";

  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let enabled = true;
  let ambientTimer = 0;
  let ambientRunning = false;

  // Hợp âm hoài niệm dịu nhẹ (D minor 9 -> Bb maj7 -> F maj7 -> A sus4)
  const CHORDS = [
    [293.66, 349.23, 440.0, 523.25, 659.25],
    [233.08, 293.66, 349.23, 440.0, 587.33],
    [261.63, 349.23, 440.0, 523.25, 659.25],
    [220.0, 293.66, 329.63, 440.0, 523.25],
  ];
  let chordIdx = 0;

  function ensure() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);

      // Buffer nhiễu trắng dùng cho tiếng lật giấy & làn khói
      const len = ctx.sampleRate * 2;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, vol, type = "sine", delay = 0) {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.04);
  }

  function noiseBurst(dur, freqFrom, freqTo, q, vol, delay = 0) {
    const c = ensure();
    if (!c || !noiseBuf) return;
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
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  function scheduleAmbient() {
    if (!ambientRunning || !enabled) return;
    const c = ensure();
    if (!c) return;
    const chord = CHORDS[chordIdx % CHORDS.length];
    chordIdx++;

    // Nốt nền ấm dịu kiểu hộp nhạc xa xăm
    chord.forEach((f, i) => {
      if (i < 3) tone(f * 0.5, 4.6, 0.018, "sine", i * 0.22);
      if (Math.random() < 0.72) {
        tone(f, 2.4, 0.022, "triangle", 0.35 + i * 0.55 + Math.random() * 0.35);
      }
    });

    ambientTimer = setTimeout(scheduleAmbient, 5200);
  }

  function startAmbient() {
    ensure();
    if (ambientRunning) return;
    ambientRunning = true;
    scheduleAmbient();
  }

  function toggle() {
    enabled = !enabled;
    if (master && ctx) {
      master.gain.setTargetAtTime(enabled ? 0.55 : 0.0001, ctx.currentTime, 0.08);
    }
    if (enabled && ambientRunning) {
      clearTimeout(ambientTimer);
      scheduleAmbient();
    } else if (!enabled) {
      clearTimeout(ambientTimer);
    }
    return enabled;
  }

  return {
    unlock() {
      ensure();
      startAmbient();
    },
    toggle,
    isEnabled: () => enabled,

    // Tiếng sột soạt nhẹ khi lật từng trang sách
    pageTurn() {
      noiseBurst(0.38, 1200, 480, 1.3, 0.14, 0);
      noiseBurst(0.24, 2400, 900, 2.2, 0.06, 0.08);
    },

    // Tiếng mở bìa sách cứng trang trọng
    bookOpen() {
      noiseBurst(0.55, 620, 280, 1.0, 0.18, 0);
      tone(293.66, 1.6, 0.05, "sine", 0.05);
      tone(440.0, 1.8, 0.04, "triangle", 0.18);
    },

    // Tiếng đóng bìa sách chắc chắn
    bookClose() {
      noiseBurst(0.32, 340, 120, 0.9, 0.22, 0.08);
      tone(146.83, 0.5, 0.09, "sine", 0.08);
    },

    // Tiếng gõ số & sai mật mã
    keyTick() {
      tone(740 + Math.random() * 60, 0.06, 0.03, "triangle");
    },

    wrong() {
      tone(195, 0.24, 0.07, "sawtooth", 0);
      tone(164, 0.3, 0.06, "triangle", 0.09);
    },

    // Tiếng giải mã thành công + làn khói tan biến
    unlockSmoke() {
      [440, 554.37, 659.25, 880].forEach((f, i) => {
        tone(f, 1.7, 0.055, "triangle", i * 0.08);
      });
      noiseBurst(1.6, 780, 220, 0.85, 0.11, 0.25);
    },

    // Tiếng chuyển khung phim cổ điển
    filmClick() {
      noiseBurst(0.06, 2600, 1100, 3.0, 0.08, 0);
      tone(523.25, 0.75, 0.028, "sine", 0.05);
    },

    // Tiếng lật photocard
    cardFlip() {
      noiseBurst(0.18, 1900, 760, 1.8, 0.08, 0);
      tone(659.25, 0.45, 0.03, "sine", 0.03);
    },

    // Tiếng mảnh ghép 3D khớp vào vị trí
    puzzleSnap(progress = 0.5) {
      const f = 520 + progress * 460 + (Math.random() - 0.5) * 40;
      tone(f, 0.16, 0.028, "triangle");
    },

    // Hợp âm hoàn tất bức tranh 3D
    puzzleComplete() {
      [392, 493.88, 587.33, 783.99, 987.77].forEach((f, i) => {
        tone(f, 2.0, 0.055, "triangle", i * 0.09);
      });
    },

    // Tiếng xoay bánh răng ổ khóa số 333
    dialTick() {
      tone(980 + Math.random() * 140, 0.045, 0.035, "square");
    },

    dialLock(index) {
      const notes = [523.25, 659.25, 783.99];
      const f = notes[index % 3];
      noiseBurst(0.035, 2200, 3800, 4.0, 0.05, 0);
      tone(f, 0.95, 0.072, "triangle", 0.012);
      tone(f * 1.5, 0.72, 0.034, "sine", 0.035);
      tone(f * 2, 0.65, 0.02, "sine", 0.05);
    },

    // Tiếng giấy nâng nhẹ & dòng hợp âm celesta trầm ấm khi trang sách tan thành bụi vàng
    finaleWindup() {
      const shimmer = [293.66, 329.63, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0];
      // Làn hơi giấy cotton khẽ bốc lên (mềm mại, không gắt)
      noiseBurst(0.85, 420, 1380, 1.05, 0.045, 0.04);
      noiseBurst(1.45, 280, 960, 0.85, 0.036, 0.55);
      // Chuỗi nốt hộp nhạc rơi chậm như từng mảnh ký ức bay lên
      shimmer.forEach((f, i) => {
        const d = 0.08 + i * 0.165;
        tone(f, 1.35, 0.022, "triangle", d);
        tone(f * 2, 0.95, 0.009, "sine", d + 0.04);
      });
      // Nền trầm ấm kết nối sang khoảnh khắc rương hiện hình
      tone(146.83, 2.3, 0.038, "sine", 0.45);
      tone(220.0, 2.1, 0.026, "sine", 0.72);
    },

    // Hợp âm trầm ấm & chuông cao khi đường viền vàng hội tụ thành chiếc rương hoa hạnh nhân
    chestReveal() {
      tone(146.83, 2.6, 0.054, "sine", 0);
      tone(220.0, 2.4, 0.044, "sine", 0.05);
      noiseBurst(0.95, 320, 740, 1.15, 0.022, 0.08);
      [587.33, 739.99, 880.0, 1174.66].forEach((f, i) => {
        tone(f, 1.85, 0.025, "triangle", 0.16 + i * 0.09);
      });
    },

    // Hai tiếng lẫy bấm + bật gọng khóa kép và làn sáng mở nắp rương ấm áp
    padlockOpen() {
      // Lẫy thanh trượt xanh bên trái nhấn vào
      noiseBurst(0.038, 1200, 2400, 3.4, 0.068, 0);
      tone(987.77, 0.09, 0.032, "triangle", 0.005);
      // Gọng hồng bật nảy lên
      noiseBurst(0.058, 2000, 3800, 3.6, 0.09, 0.11);
      tone(1479.98, 0.16, 0.048, "triangle", 0.115);
      noiseBurst(0.12, 850, 2100, 1.8, 0.044, 0.18);
      // Làn hơi ấm nhẹ khi nắp rương từ từ mở ra
      noiseBurst(0.65, 240, 760, 1.2, 0.022, 0.28);
      // Hợp âm mở rương major-9th ấm áp
      [293.66, 369.99, 440.0, 587.33, 659.25, 880.0].forEach((f, i) => {
        tone(f, 2.2, 0.042, i < 2 ? "sine" : "triangle", 0.22 + i * 0.06);
      });
    },

    finaleChord() {
      [293.66, 369.99, 440, 587.33, 739.99, 880].forEach((f, i) => {
        tone(f, 3.2, 0.058, "triangle", i * 0.1);
      });
    },

    // Nốt hộp nhạc nhẹ theo từng chữ cái hiện số quy ước (âm giai ngũ cung ấm áp)
    letterPop(idx = 0) {
      const scale = [392.0, 440.0, 493.88, 587.33, 659.25, 783.99, 880.0, 987.77];
      const f = scale[idx % scale.length];
      tone(f, 0.24, 0.026, "triangle");
    },

    // Tiếng cộng dồn tổng nhẹ nhàng
    sumTick(progress = 0.5) {
      const f = 460 + progress * 380;
      tone(f, 0.11, 0.02, "sine");
    },

    // Tiếng chốt mỗi bước suy luận toán học
    stepChime(step = 0) {
      const base = [440, 523.25, 587.33, 659.25][step % 4];
      tone(base, 0.65, 0.042, "triangle", 0);
      tone(base * 1.5, 0.55, 0.022, "sine", 0.05);
    },

    // Hợp âm bừng sáng khi lộ đáp án 1512
    clueReveal() {
      [440, 554.37, 659.25, 880, 1108.73].forEach((f, i) => {
        tone(f, 1.9, 0.05, "triangle", i * 0.075);
      });
    },
  };
})();
