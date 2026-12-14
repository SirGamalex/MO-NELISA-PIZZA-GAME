// Tiny synthesized sound effects (no audio files yet).
export class Sfx {
  constructor() {
    this.ctx = null;
    this.volume = 0.25;
  }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  tone(freq, dur, type = 'sine', vol = 1, slide = 0) {
    const c = this.ensure();
    if (!c || !this.volume) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), c.currentTime + dur);
    g.gain.setValueAtTime(this.volume * vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + dur);
  }
  noise(dur, vol = 0.5, freq = 1200) {
    const c = this.ensure();
    if (!c || !this.volume) return;
    const buf = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass';
    f.frequency.value = freq;
    g.gain.value = this.volume * vol;
    s.buffer = buf;
    s.connect(f).connect(g).connect(c.destination);
    s.start();
  }
  ding() { this.tone(1320, 0.5, 'sine', 0.5); setTimeout(() => this.tone(990, 0.6, 'sine', 0.4), 120); }
  thud() { this.tone(140, 0.15, 'triangle', 0.8, -60); }
  puff() { this.noise(0.25, 0.4, 900); }
  tick() { this.tone(700 + Math.random() * 200, 0.05, 'square', 0.15); }
  slice() { this.noise(0.18, 0.6, 2500); }
  cash() { this.tone(1500, 0.08, 'square', 0.3); setTimeout(() => this.tone(2000, 0.2, 'square', 0.3), 80); }
  bad() { this.tone(200, 0.3, 'sawtooth', 0.3, -80); }
}
