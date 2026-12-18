// Sounds made in code (no audio files to download), in the manner of board's synth.js: pops with their pitch varied, each tower's
// shot, booms, zaps, coins, the boss, and a quiet looping tune. Created after the first tap, as browsers require. Pops are capped at a
// few every 50 ms, so a big round doesn't turn into noise (ai/plan_0.md, "Design: rendering and performance").
export class Synth {
  constructor() {
    this.ctx = null;
    this.volume = 0.7;
    this.musicVolume = 0.35;
    this.muted = false;
    this.recent = [];
    this.musicOn = false;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(this.ctx.destination);
    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = this.musicVolume;
    this.musicBus.connect(this.master);
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    if (this.wantMusic) this.startMusic();
    return true;
  }

  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = this.muted ? 0 : v; }
  setMusic(v) { this.musicVolume = v; if (this.musicBus) this.musicBus.gain.value = v; }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : this.volume; }
  get ok() { return this.ctx && !this.muted && this.ctx.state === 'running'; }

  env(node, t, a, peak, d, dest = this.master) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    node.connect(g).connect(dest);
    return g;
  }

  noiseSrc(t, dur, rate = 1) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.playbackRate.value = rate;
    s.start(t, Math.random() * 0.5, dur + 0.05);
    return s;
  }

  tone(type, f0, f1, t, a, peak, d) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + a + d);
    o.start(t); o.stop(t + a + d + 0.05);
    this.env(o, t, a, peak, d);
  }

  /** Not more than `n` of a kind of sound in 50 ms */
  throttle(kind, n = 3) {
    const now = performance.now();
    this.recent = this.recent.filter((r) => now - r.t < 50);
    if (this.recent.filter((r) => r.k === kind).length >= n) return false;
    this.recent.push({ k: kind, t: now });
    return true;
  }

  pop(big = false) {
    if (!this.ok || !this.throttle('pop', big ? 2 : 3)) return;
    const t = this.ctx.currentTime;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = big ? 600 : 1400 + Math.random() * 1600;
    f.Q.value = 1.4;
    this.noiseSrc(t, big ? 0.25 : 0.06).connect(f);
    this.env(f, t, 0.002, big ? 0.7 : 0.35, big ? 0.22 : 0.05);
    this.tone('sine', big ? 220 : 700 + Math.random() * 500, big ? 80 : 300, t, 0.002, big ? 0.35 : 0.12, big ? 0.2 : 0.05);
  }

  shot(kind) {
    if (!this.ok || !this.throttle('shot', 2)) return;
    const t = this.ctx.currentTime;
    if (kind === 'lob') { this.tone('triangle', 220, 140, t, 0.005, 0.08, 0.1); return; }
    if (kind === 'bee') { this.tone('sawtooth', 330, 360, t, 0.01, 0.025, 0.12); return; }
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 2500;
    this.noiseSrc(t, 0.04, 1.5).connect(f);
    this.env(f, t, 0.002, 0.08, 0.035);
  }

  boom() {
    if (!this.ok || !this.throttle('boom', 2)) return;
    const t = this.ctx.currentTime;
    this.tone('sine', 120, 45, t, 0.005, 0.4, 0.25);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 700;
    this.noiseSrc(t, 0.25).connect(f);
    this.env(f, t, 0.003, 0.3, 0.22);
  }

  zap() {
    if (!this.ok || !this.throttle('zap', 2)) return;
    const t = this.ctx.currentTime;
    this.tone('square', 900, 240, t, 0.003, 0.06, 0.12);
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = 3000;
    this.noiseSrc(t, 0.1, 2).connect(f);
    this.env(f, t, 0.003, 0.12, 0.08);
  }

  whoosh() {
    if (!this.ok || !this.throttle('whoosh', 1)) return;
    const t = this.ctx.currentTime;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass'; f.Q.value = 1;
    f.frequency.setValueAtTime(400, t);
    f.frequency.exponentialRampToValueAtTime(1600, t + 0.25);
    this.noiseSrc(t, 0.35).connect(f);
    this.env(f, t, 0.06, 0.2, 0.25);
  }

  coin() {
    if (!this.ok || !this.throttle('coin', 1)) return;
    const t = this.ctx.currentTime;
    this.tone('triangle', 1320, 1320, t, 0.005, 0.12, 0.09);
    this.tone('triangle', 1760, 1760, t + 0.07, 0.005, 0.12, 0.16);
  }

  click() {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    this.tone('triangle', 660, 520, t, 0.002, 0.08, 0.05);
  }

  place() {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    this.tone('sine', 180, 120, t, 0.003, 0.35, 0.12);
    this.tone('triangle', 520, 780, t + 0.04, 0.005, 0.1, 0.1);
  }

  upgrade() {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    [523, 659, 784, 1047].forEach((f, i) => this.tone('triangle', f, f, t + i * 0.06, 0.005, 0.12, 0.12));
  }

  leak() {
    if (!this.ok || !this.throttle('leak', 1)) return;
    const t = this.ctx.currentTime;
    this.tone('sine', 300, 140, t, 0.005, 0.25, 0.25);
  }

  horn() {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    this.tone('sawtooth', 220, 220, t, 0.05, 0.08, 0.4);
    this.tone('sawtooth', 330, 330, t + 0.02, 0.05, 0.05, 0.4);
  }

  roar() {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    this.tone('sawtooth', 90, 55, t, 0.15, 0.35, 1.0);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 500;
    this.noiseSrc(t, 1.2, 0.5).connect(f);
    this.env(f, t, 0.2, 0.3, 0.9);
  }

  jingle(win = true) {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    const notes = win ? [523, 659, 784, 1047, 784, 1047] : [392, 349, 311, 262];
    notes.forEach((f, i) => this.tone('triangle', f, f, t + i * 0.13, 0.01, 0.16, 0.25));
  }

  /** A quiet plucked tune that loops: four chords, a little arpeggio over each */
  startMusic() {
    this.wantMusic = true;
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    const chords = [[262, 330, 392], [220, 262, 330], [175, 220, 262], [196, 247, 294]];
    const beat = 0.42;
    let next = this.ctx.currentTime + 0.1, bar = 0;
    const tick = () => {
      if (!this.musicOn) return;
      while (next < this.ctx.currentTime + 1.0) {
        const ch = chords[bar % chords.length];
        for (let i = 0; i < 8; i++) {
          const f = ch[[0, 1, 2, 1, 0, 2, 1, 2][i]] * (i % 4 === 3 ? 2 : 1);
          const t = next + i * beat / 2;
          const o = this.ctx.createOscillator();
          o.type = 'triangle';
          o.frequency.value = f;
          o.start(t); o.stop(t + 0.5);
          this.env(o, t, 0.01, i % 4 === 0 ? 0.09 : 0.05, 0.4, this.musicBus);
        }
        const bass = this.ctx.createOscillator();
        bass.type = 'sine';
        bass.frequency.value = ch[0] / 2;
        bass.start(next); bass.stop(next + beat * 4);
        this.env(bass, next, 0.05, 0.1, beat * 3.6, this.musicBus);
        next += beat * 4;
        bar++;
      }
      this.musicTimer = setTimeout(tick, 400);
    };
    tick();
  }

  stopMusic() { this.musicOn = false; this.wantMusic = false; clearTimeout(this.musicTimer); }
}
