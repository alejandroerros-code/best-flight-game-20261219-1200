// WebAudio synth: propeller engine, wind, ring chime, warnings. No audio files.
export class FlightAudio {
  constructor() { this.ctx = null; this.muted = false; }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.5; this.master.connect(this.ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch follows throttle + speed.
    this.engineOsc = this.ctx.createOscillator(); this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = this.ctx.createOscillator(); this.engineOsc2.type = 'square';
    this.engineFilter = this.ctx.createBiquadFilter(); this.engineFilter.type = 'lowpass'; this.engineFilter.frequency.value = 420;
    this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter); this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); this.engineOsc2.start();
    // Wind: filtered noise, gain follows airspeed.
    const len = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0); let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; data[i] = last * 3.2; }
    this.wind = this.ctx.createBufferSource(); this.wind.buffer = buf; this.wind.loop = true;
    this.windFilter = this.ctx.createBiquadFilter(); this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 700;
    this.windGain = this.ctx.createGain(); this.windGain.gain.value = 0;
    this.wind.connect(this.windFilter); this.windFilter.connect(this.windGain); this.windGain.connect(this.master);
    this.wind.start();
  }
  update(throttle, speed, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, on = flying && !this.muted;
    const rpm = 52 + throttle * 78 + speed * 0.22;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(rpm * 2.02, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(300 + throttle * 900, t, 0.1);
    this.engineGain.gain.setTargetAtTime(on ? 0.05 + throttle * 0.075 : 0, t, 0.12);
    this.windGain.gain.setTargetAtTime(on ? Math.min(0.16, speed / 700) : 0, t, 0.2);
    this.windFilter.frequency.setTargetAtTime(420 + speed * 7, t, 0.2);
  }
  tone(freq, dur = 0.18, type = 'sine', gain = 0.16, when = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  ringChime(perfect) { this.tone(880, 0.22); this.tone(1318, 0.3, 'sine', 0.14, 0.09); if (perfect) this.tone(1760, 0.4, 'sine', 0.13, 0.18); }
  warning() { this.tone(196, 0.16, 'square', 0.07); }
  thud() { this.tone(64, 0.4, 'sine', 0.3); this.tone(48, 0.55, 'triangle', 0.24, 0.03); }
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.42, 'triangle', 0.15, i * 0.13)); }
  toggleMute() { this.muted = !this.muted; if (this.master) this.master.gain.value = this.muted ? 0 : 0.5; return this.muted; }
}
