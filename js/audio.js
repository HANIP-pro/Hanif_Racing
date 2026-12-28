// audio.js - Procedural Web Audio API sound engine with NOS jet boost & engine RPM synth

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.unlocked = false;
    this.master = null;
    this.engOsc1 = null;
    this.engOsc2 = null;
    this.engFilter = null;
    this.engGain = null;
    this.screechGain = null;
    this.screechFilter = null;
    this.windGain = null;
    this.nosGain = null;
    this.nosFilter = null;
    this.nosOsc = null;
    this.nosOscGain = null;
    this._lastHitTime = 0;
  }

  unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.42;
      this.master.connect(this.ctx.destination);

      // Engine synth
      this.engFilter = this.ctx.createBiquadFilter();
      this.engFilter.type = 'lowpass';
      this.engFilter.frequency.value = 320;
      this.engFilter.Q.value = 2.8;

      this.engGain = this.ctx.createGain();
      this.engGain.gain.value = 0.0;

      this.engOsc1 = this.ctx.createOscillator();
      this.engOsc1.type = 'sawtooth';
      this.engOsc1.frequency.value = 65;

      this.engOsc2 = this.ctx.createOscillator();
      this.engOsc2.type = 'triangle';
      this.engOsc2.frequency.value = 130;

      const subGain = this.ctx.createGain();
      subGain.gain.value = 0.55;

      this.engOsc1.connect(this.engFilter);
      this.engOsc2.connect(subGain);
      subGain.connect(this.engFilter);
      this.engFilter.connect(this.engGain);
      this.engGain.connect(this.master);
      this.engOsc1.start();
      this.engOsc2.start();

      // Shared white noise buffer
      const len = this.ctx.sampleRate * 1.5;
      const noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      // Tire screech
      const screechSrc = this.ctx.createBufferSource();
      screechSrc.buffer = noiseBuf;
      screechSrc.loop = true;
      this.screechFilter = this.ctx.createBiquadFilter();
      this.screechFilter.type = 'bandpass';
      this.screechFilter.frequency.value = 1650;
      this.screechFilter.Q.value = 4.2;
      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0.0;
      screechSrc.connect(this.screechFilter);
      this.screechFilter.connect(this.screechGain);
      this.screechGain.connect(this.master);
      screechSrc.start();

      // Wind rush
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const windFilter = this.ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 460;
      windFilter.Q.value = 0.7;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.0;
      windSrc.connect(windFilter);
      windFilter.connect(this.windGain);
      this.windGain.connect(this.master);
      windSrc.start();

      // NOS jet roar + turbo whine
      const nosSrc = this.ctx.createBufferSource();
      nosSrc.buffer = noiseBuf;
      nosSrc.loop = true;
      this.nosFilter = this.ctx.createBiquadFilter();
      this.nosFilter.type = 'bandpass';
      this.nosFilter.frequency.value = 920;
      this.nosFilter.Q.value = 1.6;
      this.nosGain = this.ctx.createGain();
      this.nosGain.gain.value = 0.0;
      nosSrc.connect(this.nosFilter);
      this.nosFilter.connect(this.nosGain);
      this.nosGain.connect(this.master);
      nosSrc.start();

      this.nosOsc = this.ctx.createOscillator();
      this.nosOsc.type = 'sine';
      this.nosOsc.frequency.value = 620;
      this.nosOscGain = this.ctx.createGain();
      this.nosOscGain.gain.value = 0.0;
      this.nosOsc.connect(this.nosOscGain);
      this.nosOscGain.connect(this.master);
      this.nosOsc.start();

      this.unlocked = true;
    } catch {
      // Audio unavailable
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  updateContinuous(speedRatio, throttle, driftIntensity, nosLevel, active) {
    if (!this.unlocked || !this.ctx || !this.engGain) return;
    const t = this.ctx.currentTime;
    if (!active || this.muted) {
      this.engGain.gain.setTargetAtTime(0, t, 0.08);
      this.screechGain.gain.setTargetAtTime(0, t, 0.08);
      this.windGain.gain.setTargetAtTime(0, t, 0.08);
      this.nosGain.gain.setTargetAtTime(0, t, 0.06);
      this.nosOscGain.gain.setTargetAtTime(0, t, 0.06);
      return;
    }

    const gearPos = (speedRatio * 5.0) % 1.0;
    const rpm = 0.22 + 0.56 * speedRatio + 0.26 * (speedRatio > 0.05 ? gearPos : 0) + nosLevel * 0.22;
    const f1 = 58 + rpm * 210 + throttle * 18;
    this.engOsc1.frequency.setTargetAtTime(f1, t, 0.045);
    this.engOsc2.frequency.setTargetAtTime(f1 * 1.98, t, 0.045);
    this.engFilter.frequency.setTargetAtTime(280 + rpm * 1250 + throttle * 450, t, 0.05);
    this.engGain.gain.setTargetAtTime(0.065 + throttle * 0.055 + speedRatio * 0.04, t, 0.06);

    this.screechGain.gain.setTargetAtTime(driftIntensity * 0.095, t, 0.04);
    this.screechFilter.frequency.setTargetAtTime(1400 + driftIntensity * 650, t, 0.06);

    const wind = Math.max(0, speedRatio - 0.35) * 0.09 + nosLevel * 0.08;
    this.windGain.gain.setTargetAtTime(wind, t, 0.08);

    // NOS turbo whistle + jet roar
    this.nosGain.gain.setTargetAtTime(nosLevel * 0.16, t, 0.04);
    this.nosFilter.frequency.setTargetAtTime(880 + nosLevel * 720, t, 0.06);
    this.nosOscGain.gain.setTargetAtTime(nosLevel * 0.045, t, 0.04);
    this.nosOsc.frequency.setTargetAtTime(520 + speedRatio * 480 + nosLevel * 280, t, 0.06);
  }

  _beep(freq, dur, gain = 0.16, type = 'triangle', slideTo = null, delay = 0) {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  playCountdown(n) {
    if (n <= 0) {
      this._beep(880, 0.42, 0.22, 'sawtooth', 1175);
      this._beep(440, 0.42, 0.16, 'triangle');
    } else {
      this._beep(440, 0.18, 0.17, 'triangle');
    }
  }

  playCheckpoint() {
    this._beep(660, 0.12, 0.11, 'sine', 880);
  }

  playLap(isBest = false) {
    this._beep(523.25, 0.14, 0.16, 'triangle', null, 0);
    this._beep(659.25, 0.14, 0.16, 'triangle', null, 0.11);
    this._beep(783.99, 0.28, 0.18, 'triangle', null, 0.22);
    if (isBest) this._beep(1046.5, 0.36, 0.16, 'sine', null, 0.34);
  }

  playFinish(pos) {
    const notes = pos === 1 ? [523, 659, 784, 1046] : [440, 554, 659];
    notes.forEach((f, idx) => this._beep(f, 0.32, 0.18, 'triangle', null, idx * 0.12));
  }

  playImpact(strength) {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = performance.now();
    if (now - this._lastHitTime < 140) return;
    this._lastHitTime = now;
    const k = Math.min(1, Math.max(0.18, strength / 24));
    this._beep(145, 0.14, 0.24 * k, 'sawtooth', 42);
    this._beep(85, 0.18, 0.22 * k, 'triangle', 32);
  }
}
