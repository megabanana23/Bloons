// Cutting Up Racer — Procedural 4-Channel Web Audio Synthesizer

const ENGINE_PROFILES = {
  i4:      { baseHz: 34, mult: 0.022, waveA: 'sawtooth', waveB: 'triangle', detune: 1.5, cutoff: 480 },
  diesel:  { baseHz: 28, mult: 0.018, waveA: 'sawtooth', waveB: 'square',   detune: 0.5, cutoff: 320 },
  twin:    { baseHz: 40, mult: 0.025, waveA: 'sawtooth', waveB: 'square',   detune: 1.33, cutoff: 620 },
  v8:      { baseHz: 26, mult: 0.017, waveA: 'sawtooth', waveB: 'sawtooth', detune: 1.25, cutoff: 420 },
  i6:      { baseHz: 32, mult: 0.021, waveA: 'sawtooth', waveB: 'triangle', detune: 1.5, cutoff: 560 },
  rotary:  { baseHz: 46, mult: 0.029, waveA: 'sawtooth', waveB: 'square',   detune: 2.0, cutoff: 840 },
  i4_bike: { baseHz: 52, mult: 0.032, waveA: 'sawtooth', waveB: 'triangle', detune: 1.5, cutoff: 980 },
  v10:     { baseHz: 42, mult: 0.026, waveA: 'sawtooth', waveB: 'sawtooth', detune: 1.5, cutoff: 880 },
  flat6:   { baseHz: 38, mult: 0.025, waveA: 'sawtooth', waveB: 'triangle', detune: 1.49, cutoff: 780 },
};

export class CuttingUpAudio {
  constructor() {
    this.ctx = null;
    this.started = false;
    this.muted = false;
    this.masterVol = 0.85;
    this.engineVol = 0.90;
    this.windVol = 0.75;
    this.fxVol = 0.80;
    this.currentProfile = 'i4';
  }

  unlock() {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    this.ctx = new AC();
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    // Master & channel buses
    this.masterGain = this.ctx.createGain();
    this.engineBus = this.ctx.createGain();
    this.windBus = this.ctx.createGain();
    this.fxBus = this.ctx.createGain();

    this.engineBus.connect(this.masterGain);
    this.windBus.connect(this.masterGain);
    this.fxBus.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Continuous Engine Synth (2 oscillators -> resonant lowpass -> engineLevel -> engineBus)
    this.engOscA = this.ctx.createOscillator();
    this.engOscB = this.ctx.createOscillator();
    this.engFilter = this.ctx.createBiquadFilter();
    this.engLevel = this.ctx.createGain();

    this.engOscA.type = 'sawtooth';
    this.engOscB.type = 'triangle';
    this.engFilter.type = 'lowpass';
    this.engFilter.Q.value = 3.2;
    this.engLevel.gain.value = 0.0001;

    this.engOscA.connect(this.engFilter);
    this.engOscB.connect(this.engFilter);
    this.engFilter.connect(this.engLevel);
    this.engLevel.connect(this.engineBus);

    this.engOscA.start();
    this.engOscB.start();

    // Shared white noise buffer for wind, rain, whooshes, pops & crashes
    const len = this.ctx.sampleRate * 2;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    // Continuous Wind & Road Surface Loop
    this.windSrc = this.ctx.createBufferSource();
    this.windSrc.buffer = this.noiseBuf;
    this.windSrc.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 420;
    this.windFilter.Q.value = 0.8;
    this.windLevel = this.ctx.createGain();
    this.windLevel.gain.value = 0.0001;

    this.windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windLevel);
    this.windLevel.connect(this.windBus);
    this.windSrc.start();

    this.started = true;
    this.applyVolumes();
  }

  applySettings(settings) {
    this.muted = Boolean(settings.muted);
    this.masterVol = settings.masterVol ?? 0.85;
    this.engineVol = settings.engineVol ?? 0.90;
    this.windVol = settings.windVol ?? 0.75;
    this.fxVol = settings.fxVol ?? 0.80;
    this.applyVolumes();
  }

  applyVolumes() {
    if (!this.started || !this.ctx) return;
    const now = this.ctx.currentTime;
    const master = this.muted ? 0 : this.masterVol;
    this.masterGain.gain.setTargetAtTime(master * 0.45, now, 0.03);
    this.engineBus.gain.setTargetAtTime(this.engineVol, now, 0.03);
    this.windBus.gain.setTargetAtTime(this.windVol, now, 0.03);
    this.fxBus.gain.setTargetAtTime(this.fxVol, now, 0.03);
  }

  setEngineProfile(engineType) {
    if (!this.started || engineType === this.currentProfile) return;
    this.currentProfile = engineType;
    const prof = ENGINE_PROFILES[engineType] || ENGINE_PROFILES.i4;
    this.engOscA.type = prof.waveA;
    this.engOscB.type = prof.waveB;
  }

  updateContinuous({ active, rpm, redlineRpm, speedKmh, throttle, engineType, exhaust, rain }) {
    if (!this.started || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (!active) {
      this.engLevel.gain.setTargetAtTime(0.0001, now, 0.08);
      this.windLevel.gain.setTargetAtTime(0.0001, now, 0.08);
      return;
    }

    this.setEngineProfile(engineType);
    const prof = ENGINE_PROFILES[engineType] || ENGINE_PROFILES.i4;
    const rpmNorm = Math.max(0.1, Math.min(1.15, rpm / Math.max(3000, redlineRpm)));
    const exhaustBoost = exhaust === 'titanium' ? 1.28 : (exhaust === 'performance' ? 1.15 : (exhaust === 'straight' ? 1.08 : 1.0));

    const freq = (prof.baseHz + rpm * prof.mult) * (throttle ? 1.03 : 0.98);
    this.engOscA.frequency.setTargetAtTime(freq, now, 0.03);
    this.engOscB.frequency.setTargetAtTime(freq * prof.detune, now, 0.03);
    this.engFilter.frequency.setTargetAtTime(
      (prof.cutoff + rpmNorm * 1450) * exhaustBoost * (throttle ? 1.18 : 0.72),
      now,
      0.04
    );
    const engGain = (0.12 + rpmNorm * 0.14 + (throttle ? 0.06 : 0)) * exhaustBoost;
    this.engLevel.gain.setTargetAtTime(Math.min(0.42, engGain), now, 0.04);

    // Wind & tire surface noise
    const speedNorm = Math.max(0, Math.min(1.2, speedKmh / 280));
    const windGain = speedNorm * speedNorm * (rain ? 0.24 : 0.14);
    this.windFilter.frequency.setTargetAtTime(rain ? 680 + speedNorm * 1100 : 280 + speedNorm * 620, now, 0.06);
    this.windLevel.gain.setTargetAtTime(Math.max(0.0001, windGain), now, 0.06);
  }

  playCut(multiplier = 1, isSplit = false) {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const baseFreq = (isSplit ? 660 : 520) + Math.min(12, multiplier) * 42;

    const notes = isSplit ? [baseFreq, baseFreq * 1.25, baseFreq * 1.5] : [baseFreq, baseFreq * 1.2];
    notes.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = isSplit ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.045);
      g.gain.setValueAtTime(0.001, now + idx * 0.045);
      g.gain.linearRampToValueAtTime(isSplit ? 0.24 : 0.18, now + idx * 0.045 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.045 + 0.20);
      osc.connect(g).connect(this.fxBus);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.22);
    });
  }

  playWhoosh(intensity = 0.6, oncoming = false) {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.Q.value = 1.6;
    flt.frequency.setValueAtTime(oncoming ? 1100 : 750, now);
    flt.frequency.exponentialRampToValueAtTime(160, now + 0.26);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18 * intensity, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    src.connect(flt).connect(g).connect(this.fxBus);
    src.start(now);
    src.stop(now + 0.30);
  }

  playPop(intensity = 0.9) {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const bursts = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < bursts; i++) {
      const t = now + i * (0.055 + Math.random() * 0.045);
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 950 + Math.random() * 700;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.28 * intensity, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
      src.connect(flt).connect(g).connect(this.fxBus);
      src.start(t);
      src.stop(t + 0.075);
    }
  }

  playBov(intensity = 0.6) {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.045;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = 2600 - i * 350;
      flt.Q.value = 5.0;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11 * intensity * (1 - i * 0.25), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      src.connect(flt).connect(g).connect(this.fxBus);
      src.start(t);
      src.stop(t + 0.06);
    }
  }

  playScrape() {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'highpass';
    flt.frequency.value = 1800;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    src.connect(flt).connect(g).connect(this.fxBus);
    src.start(now);
    src.stop(now + 0.16);
  }

  playCrash() {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    // Low thud
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.42);
    og.gain.setValueAtTime(0.45, now);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    osc.connect(og).connect(this.fxBus);
    osc.start(now);
    osc.stop(now + 0.48);

    // Metallic crunch noise
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(980, now);
    flt.frequency.exponentialRampToValueAtTime(220, now + 0.50);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.36, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    src.connect(flt).connect(g).connect(this.fxBus);
    src.start(now);
    src.stop(now + 0.58);
  }

  playUiClick(pitch = 640) {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, now);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    osc.connect(g).connect(this.fxBus);
    osc.start(now);
    osc.stop(now + 0.07);
  }
}
