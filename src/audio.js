// Your riding plays the music: every pass of the flat is a kick, every turn a
// snare, every launch and landing a chord. All synthesised, no files.
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];
let key = 0; // each level plays in its own
const hz = (n) => 220 * 2 ** ((n + key) / 12);

export class Audio {
  constructor() { this.muted = false; this.step = 0; }

  /** Call from a tap: browsers keep audio off until then. */
  start() {
    if (this.ctx) { this.ctx.resume().catch(() => {}); return; }
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    try { this.ctx = new Context(); } catch { return; }
    const { ctx } = this;
    ctx.resume().catch(() => {});
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const wind = ctx.createBufferSource();
    wind.buffer = this.noise;
    wind.loop = true;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'bandpass';
    this.wind = ctx.createGain();
    this.wind.gain.value = 0;
    wind.connect(this.filter).connect(this.wind).connect(this.master);
    wind.start();
  }

  place(world) { key = world.key; this.muffle = world.id === 'ocean' ? 0.4 : world.id === 'space' ? 0.7 : 1; }

  mute(on) {
    this.muted = on;
    if (this.ctx) this.master.gain.setTargetAtTime(on ? 0 : 0.5, this.ctx.currentTime, 0.02);
  }

  quiet() { if (this.ctx) this.wind.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); }

  update(sim) {
    if (!this.ctx) return;
    const air = sim.mode === 'air', speed = air ? 5 : Math.abs(sim.v), now = this.ctx.currentTime;
    this.wind.gain.setTargetAtTime(Math.min(0.22, speed * 0.016), now, 0.05);
    this.filter.frequency.setTargetAtTime(Math.min(9000, air ? 500 + sim.h * 90 : 700 + speed * 170) * (this.muffle || 1), now, 0.05);
  }

  tone(freq, { type = 'square', at = 0, length = 0.2, gain = 0.12, to = freq } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + at, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + length);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + length);
  }

  hiss(length, gain, freq) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise;
    f.type = 'highpass';
    f.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 0.5, length);
  }

  /** A crowd made of filtered noise: `bright` is the vowel, `slide` where it ends up. */
  crowd(gain, length, bright, slide = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const [mul, level] of [[1, 1], [2.3, 0.5]]) {
      const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      s.buffer = this.noise;
      s.loop = true;
      f.type = 'bandpass';
      f.Q.value = 2.5;
      f.frequency.setValueAtTime(bright * mul, t);
      f.frequency.linearRampToValueAtTime(bright * mul * slide, t + length);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain * level, t + 0.18);
      g.gain.exponentialRampToValueAtTime(0.0001, t + length);
      s.connect(f).connect(g).connect(this.master);
      s.start(t, Math.random() * 0.8);
      s.stop(t + length);
    }
  }

  event(e) {
    const chord = (notes, gap, o) => notes.forEach((n, i) => this.tone(hz(n), { at: i * gap, ...o }));
    switch (e.type) {
      case 'bottom':
        this.tone(130, { type: 'sine', to: 42, length: 0.22, gain: 0.7 });
        this.tone(hz(SCALE[this.step++ % 4] - 24), { type: 'triangle', length: 0.4, gain: 0.35 });
        break;
      case 'turn': this.hiss(0.12, 0.22, 2500); break;
      case 'act':
        if (e.quality === 'perfect') chord([24, 31], 0.05, { length: 0.16, gain: 0.1 });
        else if (e.quality === 'good') this.tone(hz(12), { length: 0.12, gain: 0.08 });
        else this.tone(hz(-5), { to: hz(-10), length: 0.16, gain: 0.08 });
        break;
      case 'levelup': chord([12, 16, 19, 24, 28], 0.06, { length: 0.3, gain: 0.09 }); break;
      case 'upgrade': chord([19, 24, 31], 0.07, { type: 'triangle', length: 0.4, gain: 0.18 }); break;
      case 'shot':
        if (e.big) { this.tone(240, { to: 60, length: 0.25, gain: 0.16 }); this.hiss(0.2, 0.16, 700); } else this.tone(1500, { to: 260, length: 0.09, gain: 0.05 });
        break;
      case 'throw': this.tone(500, { type: 'triangle', to: 1200, length: 0.25, gain: 0.07 }); break;
      case 'boost': chord([19, 24, 28, 31], 0.04, { length: 0.22, gain: 0.1 }); break;
      case 'saved': chord([12, 7, 12, 19], 0.07, { type: 'triangle', length: 0.3, gain: 0.18 }); break;
      case 'shockwave': this.tone(80, { type: 'sine', to: 24, length: 0.7, gain: 0.8 }); this.hiss(0.6, 0.3, 300); break;
      case 'tumble': this.tone(900, { type: 'triangle', to: 260, length: 0.5, gain: 0.07 }); break;
      case 'hit':
        this.tone(190, { to: 60, length: 0.16, gain: 0.2 });
        this.tone(420, { type: 'triangle', to: 1100, length: 0.3, gain: 0.12 });
        this.crowd(0.35, 0.7, 700, 0.7);
        break;
      case 'star':
        if (e.big) chord([24, 28, 31, 36], 0.05, { length: 0.3, gain: 0.1 });
        else this.tone(hz(SCALE[Math.min(10, e.index)] + 12), { length: 0.15, gain: 0.1 });
        break;
      case 'lip': this.tone(90, { length: 0.08, gain: 0.2 }); break;
      case 'launch':
        if (e.speed > 9) this.crowd(0.25, 1.2, 420, 1.5);
        if (e.quality === 'perfect') chord([12, 15, 19, 24], 0.05, { length: 0.25, gain: 0.09 });
        else chord([7, 12], 0.06, { length: 0.2, gain: 0.07 });
        break;
      case 'land':
        this.tone(110, { type: 'sine', to: 38, length: 0.3, gain: 0.8 });
        this.hiss(0.25, 0.3, 1200);
        { const power = Math.min(1, 0.25 + e.points / 5000); this.crowd(power * 0.7, 0.8 + power * 1.8, 850, 1.15); }
        if (e.quality === 'clean') chord([0, 7, 12, 15], 0, { type: 'triangle', length: 0.5, gain: 0.13 });
        break;
      case 'bail':
        this.crowd(0.6, 1.3, 620, 0.55);
        this.hiss(0.7, 0.45, 500);
        this.tone(300, { type: 'sawtooth', to: 50, length: 0.6, gain: 0.14 });
        break;
      case 'done': this.crowd(0.7, 3.5, 850, 1.1); chord([0, 7, 12, 15, 19, 24], 0.1, { length: 0.5, gain: 0.1 }); break;
    }
  }
}
