/**
 * Lightweight procedural Web Audio synthesizer for VICE HORIZON.
 * Zero external audio assets — generates Cheetah supercar, normal car,
 * helicopter rotor/missile, gunshots, and Susanoo effects on the fly.
 */
export class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = false;

    this._engineOsc1 = null;
    this._engineOsc2 = null;
    this._engineFilter = null;
    this._engineGain = null;

    this._heliOsc = null;
    this._heliLfo = null;
    this._heliLfoGain = null;
    this._heliGain = null;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this._initLoops();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _initLoops() {
    const ctx = this.ctx;
    // Car Engine Loop (dual oscillator + lowpass filter)
    this._engineOsc1 = ctx.createOscillator();
    this._engineOsc2 = ctx.createOscillator();
    this._engineFilter = ctx.createBiquadFilter();
    this._engineGain = ctx.createGain();

    this._engineOsc1.type = 'sawtooth';
    this._engineOsc2.type = 'triangle';
    this._engineFilter.type = 'lowpass';
    this._engineFilter.frequency.value = 260;
    this._engineGain.gain.value = 0;

    this._engineOsc1.connect(this._engineFilter);
    this._engineOsc2.connect(this._engineFilter);
    this._engineFilter.connect(this._engineGain);
    this._engineGain.connect(ctx.destination);
    this._engineOsc1.start();
    this._engineOsc2.start();

    // Helicopter Rotor Loop (low rumble modulated by blade LFO)
    this._heliOsc = ctx.createOscillator();
    this._heliOsc.type = 'sawtooth';
    this._heliOsc.frequency.value = 54;

    const heliFilter = ctx.createBiquadFilter();
    heliFilter.type = 'lowpass';
    heliFilter.frequency.value = 180;

    this._heliGain = ctx.createGain();
    this._heliGain.gain.value = 0;

    this._heliLfo = ctx.createOscillator();
    this._heliLfo.type = 'sine';
    this._heliLfo.frequency.value = 8;
    this._heliLfoGain = ctx.createGain();
    this._heliLfoGain.gain.value = 0.035;

    this._heliOsc.connect(heliFilter);
    heliFilter.connect(this._heliGain);
    this._heliLfo.connect(this._heliLfoGain);
    this._heliLfoGain.connect(this._heliGain.gain);
    this._heliGain.connect(ctx.destination);
    this._heliOsc.start();
    this._heliLfo.start();
  }

  updateVehicleAudio(inCar, carType, speedKmh, boosting, inHeli, rotorSpin) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    if (inCar) {
      const spd = Math.min(1, speedKmh / 140);
      if (carType === 'CHEETAH') {
        // Aggressive V12 supercar roar
        const baseFreq = 68 + spd * 165 + (boosting ? 38 : 0);
        this._engineOsc1.type = 'sawtooth';
        this._engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.05);
        this._engineOsc2.frequency.setTargetAtTime(baseFreq * 1.5, now, 0.05);
        this._engineFilter.frequency.setTargetAtTime(340 + spd * 950 + (boosting ? 450 : 0), now, 0.06);
        this._engineGain.gain.setTargetAtTime(0.055 + spd * 0.05, now, 0.06);
      } else {
        // Normal sedan / roadster purr
        const baseFreq = 46 + spd * 85 + (boosting ? 22 : 0);
        this._engineOsc1.type = 'triangle';
        this._engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.06);
        this._engineOsc2.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.06);
        this._engineFilter.frequency.setTargetAtTime(190 + spd * 340, now, 0.08);
        this._engineGain.gain.setTargetAtTime(0.038 + spd * 0.03, now, 0.06);
      }
    } else {
      this._engineGain.gain.setTargetAtTime(0, now, 0.08);
    }

    if (inHeli) {
      const spin = Math.max(0.15, rotorSpin);
      this._heliOsc.frequency.setTargetAtTime(48 + spin * 24, now, 0.08);
      this._heliLfo.frequency.setTargetAtTime(5 + spin * 11, now, 0.08);
      this._heliGain.gain.setTargetAtTime(0.055 * spin, now, 0.08);
    } else {
      this._heliGain.gain.setTargetAtTime(0, now, 0.1);
    }
  }

  _noiseBurst(duration, filterFreq, gainAmt) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainAmt, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  playShot(weaponId) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (weaponId === 'M4') {
      this._noiseBurst(0.09, 1400, 0.16);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.07);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start();
      osc.stop(now + 0.075);
    } else if (weaponId === 'PISTOL') {
      this._noiseBurst(0.13, 1050, 0.2);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.1);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start();
      osc.stop(now + 0.11);
    } else if (weaponId === 'KATANA' || weaponId === 'CLAW' || weaponId === 'FIST') {
      this._noiseBurst(0.12, 700, 0.08);
    }
  }

  playMissile() {
    if (!this.ctx || this.muted) return;
    this._noiseBurst(0.28, 520, 0.18);
  }

  playExplosion() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._noiseBurst(0.45, 220, 0.28);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.4);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start();
    osc.stop(now + 0.43);
  }

  playSusanooActivate() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(90, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.25);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.75);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start();
    osc.stop(now + 0.82);
  }

  playSusanooSlash() {
    if (!this.ctx || this.muted) return;
    this._noiseBurst(0.24, 950, 0.22);
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.22);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start();
    osc.stop(now + 0.24);
  }
}
