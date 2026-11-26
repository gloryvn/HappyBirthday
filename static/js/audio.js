/* Hệ thống âm thanh Web Audio: nhạc nền dịu dàng + âm thanh tự phát.
   Đồng bộ nút âm thanh SVG kiến trúc (không ghi đè bằng emoji). */
const Sound = {
  on: true, ctx: null, master: null, buses: {}, musicBuf: null, procedural: false,
  BAR: 4.8,
  CHORDS: [[48, 64, 67, 71, 74], [45, 64, 67, 71, 72], [41, 60, 65, 69, 72], [43, 62, 67, 71, 74]],
  PAT: [1, 2, 3, 4, 3, 2, 4, 3],
  freq: m => 440 * Math.pow(2, (m - 69) / 12),
  syncUI() {
    const btn = document.getElementById('snd');
    if (!btn) return;
    btn.classList.toggle('is-muted', !this.on);
    btn.setAttribute('aria-pressed', String(this.on));
    const label = this.on ? 'Âm thanh: Đang bật (nhấn để tắt)' : 'Âm thanh: Đang tắt (nhấn để bật)';
    btn.setAttribute('aria-label', label);
    btn.title = label;
  },
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const c = this.ctx, s = CONFIG.sound || {};
    this.master = c.createGain(); this.master.gain.value = this.on ? 1 : 0; this.master.connect(c.destination);
    const dly = c.createDelay(1.2); dly.delayTime.value = .45;
    const damp = c.createBiquadFilter(); damp.type = 'lowpass'; damp.frequency.value = 2400;
    const fb = c.createGain(); fb.gain.value = .34;
    dly.connect(damp); damp.connect(fb); fb.connect(dly);
    const wet = c.createGain(); wet.gain.value = .55; dly.connect(wet); wet.connect(this.master);
    this.buses = {};
    [['music', s.musicVolume ?? .28], ['sfx', s.sfxVolume ?? .5], ['amb', s.ambientVolume ?? .13]].forEach(([k, v]) => {
      const g = c.createGain(); g.gain.value = v; g.connect(this.master); g.connect(dly); this.buses[k] = g;
    });
    this.startMusic(s); this.startAmbient(s);
    this.syncUI();
  },
  startMusic(s) {
    if (s.music) {
      fetch(s.music).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(b => this.ctx.decodeAudioData(b)).then(buf => {
          if (!this.ctx || this.musicBuf) return;
          this.musicBuf = buf;
          const src = this.ctx.createBufferSource();
          src.buffer = buf; src.loop = true; src.connect(this.buses.music); src.start();
        }).catch(() => this.startProcedural());
    } else this.startProcedural();
  },
  startProcedural() {
    if (this.procedural || !this.ctx) return; this.procedural = true;
    this.bar = 0; this.nextBar = this.ctx.currentTime + .2;
    setInterval(() => this.schedule(), 400);
  },
  schedule() {
    const c = this.ctx;
    while (this.nextBar < c.currentTime + 1.5) {
      const ch = this.CHORDS[this.bar % this.CHORDS.length], t = this.nextBar;
      this.pad(ch[0], t);
      this.PAT.forEach((p, i) => { if (Math.random() < .8) this.pluck(this.freq(ch[p]), t + i * this.BAR / 8); });
      this.bar++; this.nextBar += this.BAR;
    }
  },
  pad(m, t) {
    const c = this.ctx;
    [0, 7].forEach((iv, i) => {
      const o = c.createOscillator(), g = c.createGain(), v = .04 / (i + 1);
      o.type = 'sine'; o.frequency.value = this.freq(m + iv); o.detune.value = i ? 6 : -6;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 1.6);
      g.gain.setValueAtTime(v, t + this.BAR - 1); g.gain.linearRampToValueAtTime(0, t + this.BAR);
      o.connect(g); g.connect(this.buses.music); o.start(t); o.stop(t + this.BAR + .1);
    });
  },
  pluck(f, t) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.075, t + .02);
    g.gain.exponentialRampToValueAtTime(.0008, t + 1.5);
    o.connect(g); g.connect(this.buses.music); o.start(t); o.stop(t + 1.6);
  },
  startAmbient(s) {
    if (s.ambient === false) return;
    const lo = s.ambientMinDelay ?? 7000, hi = s.ambientMaxDelay ?? 16000;
    const tick = () => { this.ambTimer = setTimeout(() => { this.sparkle(); tick(); }, lo + Math.random() * (hi - lo)); };
    tick();
  },
  sparkle() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + .05, SC = [79, 81, 84, 86, 88, 91], n = 1 + (Math.random() * 2 | 0);
    for (let i = 0; i < n; i++) this.tone(this.freq(SC[Math.random() * SC.length | 0]), t + i * .28, .05 + Math.random() * .04, 2.4, this.buses.amb);
  },
  tone(f, t, vol, dur, bus) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .02);
    g.gain.exponentialRampToValueAtTime(.0008, t + dur);
    o.connect(g); g.connect(bus || this.buses.sfx); o.start(t); o.stop(t + dur + .1);
  },
  blip(n) { if (!this.on || !this.ctx) return; this.tone([523, 587, 659, 784, 880][n % 5], this.ctx.currentTime, .07, .2); },
  chime() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { if (this.on && this.ctx) this.tone(f, this.ctx.currentTime + i * .12, .09, .5); }); },
  toggle() {
    this.on = !this.on;
    this.syncUI();
    if (!this.ctx) return;
    const t = this.ctx.currentTime, g = this.master.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(this.on ? 1 : 0, t + .4);
  }
};
