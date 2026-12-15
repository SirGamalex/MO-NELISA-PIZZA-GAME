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

// Background music: a light, original accordion-and-mandolin style tune in A minor, made on the fly
// (no audio files). It loops forever at its own volume (Settings > Music).
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
// [midi note or 0 for a rest, length in eighth notes]
const MELODY = [
  [69, 2], [72, 1], [71, 1], [69, 2], [64, 2], [65, 1], [67, 1], [69, 2], [72, 2], [71, 2],
  [69, 1], [67, 1], [65, 2], [64, 2], [62, 1], [64, 1], [65, 2], [69, 2], [67, 4],
  [67, 2], [71, 1], [69, 1], [67, 2], [62, 2], [64, 1], [65, 1], [67, 2], [71, 2], [69, 2],
  [67, 1], [65, 1], [64, 2], [72, 2], [71, 1], [69, 1], [68, 2], [71, 2], [69, 4],
];
const BASS = [45, 52, 45, 52, 41, 48, 41, 48, 43, 50, 43, 50, 40, 47, 45, 45]; // one per two eighths
export class Music {
  constructor(sfx) {
    this.sfx = sfx;
    this.volume = 0.12;
    this.playing = false;
    this.gain = null;
  }
  setVolume(v) {
    this.volume = v;
    if (this.gain) this.gain.gain.value = v;
    if (v > 0 && !this.playing) this.start();
  }
  // browsers only allow sound after a click or key press; call this from one
  start() {
    if (this.playing || !this.volume) return;
    const c = this.sfx.ensure();
    if (!c) return;
    this.playing = true;
    this.gain = c.createGain();
    this.gain.gain.value = this.volume;
    this.gain.connect(c.destination);
    this.next = c.currentTime + 0.1;
    this.step = 0;
    this.bassStep = 0;
    this.bassNext = this.next;
    this.timer = setInterval(() => this.schedule(), 100);
  }
  stop() {
    clearInterval(this.timer);
    this.playing = false;
    this.gain?.disconnect();
    this.gain = null;
  }
  voice(freq, t, dur, type, vol, tremolo) {
    const c = this.sfx.ctx;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (tremolo) { // mandolin-style quick tremolo
      const lfo = c.createOscillator(), lg = c.createGain();
      lfo.frequency.value = 11; lg.gain.value = vol * 0.5;
      lfo.connect(lg).connect(g.gain);
      lfo.start(t); lfo.stop(t + dur);
    }
    o.connect(g).connect(this.gain);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  schedule() {
    const c = this.sfx.ctx;
    if (!c || !this.gain) return;
    const eighth = 0.24;
    while (this.next < c.currentTime + 0.5) {
      const [n, len] = MELODY[this.step % MELODY.length];
      if (n) this.voice(NOTE(n), this.next, len * eighth * 0.95, 'triangle', 0.35, len >= 2);
      this.next += len * eighth;
      this.step++;
    }
    while (this.bassNext < c.currentTime + 0.5) {
      const n = BASS[this.bassStep % BASS.length];
      this.voice(NOTE(n), this.bassNext, eighth * 1.6, 'sine', 0.4, false);
      // an "oom-pah" chord on the off beat
      for (const k of [12, 15, 19]) this.voice(NOTE(n + k), this.bassNext + eighth, eighth * 0.7, 'square', 0.03, false);
      this.bassNext += eighth * 2;
      this.bassStep++;
    }
  }
}
