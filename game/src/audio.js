// Small WebAudio synthesiser: every sound in the game is generated here, so the
// entry ships no audio files. Nothing plays until the player's first click
// unlocks the AudioContext.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      this.ctx = new AudioCtor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  get t() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  tone(freq, dur = 0.16, opts = {}) {
    if (!this.ctx) return;
    const { type = 'sine', gain = 0.18, slide = null, delay = 0 } = opts;
    const t0 = this.t + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, from, to, opts = {}) {
    if (!this.ctx) return;
    if (!this.noiseBuffer) {
      const len = Math.floor(this.ctx.sampleRate * 1.2);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    }
    const { gain = 0.16, q = 1.2, delay = 0 } = opts;
    const t0 = this.t + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + dur);
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(amp).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  mine() {
    this.noise(0.14, 900, 180, { gain: 0.14, q: 0.8 });
    this.tone(120, 0.1, { type: 'triangle', gain: 0.12, slide: 62 });
  }

  place() {
    this.noise(0.09, 1600, 600, { gain: 0.09, q: 1.4 });
    this.tone(320, 0.07, { type: 'square', gain: 0.05, slide: 260 });
  }

  collect(index) {
    const steps = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26];
    const semis = steps[Math.min(index, steps.length - 1)];
    const base = 523.25 * Math.pow(2, semis / 12);
    this.tone(base, 0.42, { type: 'sine', gain: 0.16 });
    this.tone(base * 1.5, 0.5, { type: 'sine', gain: 0.09, delay: 0.05 });
    this.tone(base * 2, 0.6, { type: 'triangle', gain: 0.05, delay: 0.1 });
  }

  flip(up) {
    this.noise(0.42, up ? 260 : 1500, up ? 1700 : 220, { gain: 0.15, q: 1.8 });
    this.tone(up ? 190 : 420, 0.4, { type: 'sine', gain: 0.1, slide: up ? 470 : 150 });
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, i) => this.tone(n, 0.7, { type: 'sine', gain: 0.16, delay: i * 0.11 }));
    notes.forEach((n, i) => this.tone(n * 0.5, 0.9, { type: 'triangle', gain: 0.06, delay: i * 0.11 }));
  }

  lose() {
    [392, 329.63, 261.63, 196].forEach((n, i) => this.tone(n, 0.55, { type: 'triangle', gain: 0.13, delay: i * 0.14 }));
  }

  ui() {
    this.tone(660, 0.08, { type: 'sine', gain: 0.08, slide: 880 });
  }
}
