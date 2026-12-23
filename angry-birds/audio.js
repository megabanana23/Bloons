// Procedural Web Audio SFX Engine for Angry Birds (shares 'pixel-arcade-muted' preference)

export class AngryBirdsAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try {
      this.muted = localStorage.getItem('pixel-arcade-muted') === 'true';
    } catch { /* ignore private browsing restrictions */ }
    this.volume = 0.34;
    this.lastImpactTime = 0;
    this.lastStretchTime = 0;
  }

  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem('pixel-arcade-muted', String(this.muted));
    } catch {}
    return this.muted;
  }

  playStretch(ratio) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this.lastStretchTime < 0.09) return;
    this.lastStretchTime = now;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const base = 135 + ratio * 155;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.linearRampToValueAtTime(base + 24, now + 0.05);
    gain.gain.setValueAtTime(this.volume * 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playEvent(evt) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    switch (evt.type) {
      case 'launch':
        this.playLaunch(now, evt.birdType, evt.power ?? 0.8);
        break;
      case 'ability':
        this.playAbility(now, evt.birdType);
        break;
      case 'fuse':
        this.playFuse(now);
        break;
      case 'impact':
        if (now - this.lastImpactTime < 0.045) return;
        this.lastImpactTime = now;
        this.playImpact(now, evt.material, evt.strength ?? 0.5);
        break;
      case 'break':
        this.playBreak(now, evt.material);
        break;
      case 'explosion':
        this.playExplosion(now);
        break;
      case 'pigHurt':
        if (now - this.lastImpactTime < 0.08) return;
        this.lastImpactTime = now;
        this.playPigHurt(now);
        break;
      case 'pigPop':
        this.playPigPop(now);
        break;
      case 'victory':
        this.playVictory(now, evt.stars || 1);
        break;
      case 'defeat':
        this.playDefeat(now);
        break;
      default:
        break;
    }
  }

  playLaunch(now, birdType, power) {
    // Elastic slingshot twang
    const twang = this.ctx.createOscillator();
    const tGain = this.ctx.createGain();
    twang.type = 'sawtooth';
    twang.frequency.setValueAtTime(140 + power * 70, now);
    twang.frequency.exponentialRampToValueAtTime(75, now + 0.14);
    tGain.gain.setValueAtTime(this.volume * 0.25, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    twang.connect(tGain).connect(this.ctx.destination);
    twang.start(now);
    twang.stop(now + 0.16);

    // Expressive bird launch chirp
    const chirp = this.ctx.createOscillator();
    const cGain = this.ctx.createGain();
    chirp.type = birdType === 'black' ? 'triangle' : 'sine';
    const pitches = {
      red: [520, 860],
      yellow: [640, 1180],
      blue: [880, 1420],
      black: [280, 440],
      white: [560, 760],
    };
    const [f0, f1] = pitches[birdType] || [520, 860];
    chirp.frequency.setValueAtTime(f0, now + 0.03);
    chirp.frequency.exponentialRampToValueAtTime(f1, now + 0.14);
    chirp.frequency.exponentialRampToValueAtTime(f0 * 0.9, now + 0.24);
    cGain.gain.setValueAtTime(0.001, now);
    cGain.gain.linearRampToValueAtTime(this.volume * 0.34, now + 0.04);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    chirp.connect(cGain).connect(this.ctx.destination);
    chirp.start(now + 0.02);
    chirp.stop(now + 0.27);
  }

  playAbility(now, birdType) {
    if (birdType === 'yellow') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(1550, now + 0.18);
      gain.gain.setValueAtTime(this.volume * 0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.23);
    } else if (birdType === 'blue') {
      [780, 980, 1240].forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        const t = now + idx * 0.035;
        osc.frequency.setValueAtTime(f, t);
        osc.frequency.exponentialRampToValueAtTime(f * 1.45, t + 0.07);
        gain.gain.setValueAtTime(this.volume * 0.26, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        osc.connect(gain).connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.1);
      });
    } else if (birdType === 'white') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.18);
      gain.gain.setValueAtTime(this.volume * 0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.22);
    } else {
      // Red battle pulse
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.16);
      gain.gain.setValueAtTime(this.volume * 0.36, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    }
  }

  playFuse(now) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.setValueAtTime(680, now + 0.07);
    gain.gain.setValueAtTime(this.volume * 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playImpact(now, material, strength) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const vol = this.volume * (0.14 + strength * 0.26);

    if (material === 'glass') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1450 + Math.random() * 400, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.07);
    } else if (material === 'stone' || material === 'boulder') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(130 + Math.random() * 40, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.09);
    } else {
      // wood / tnt
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(270 + Math.random() * 70, now);
      osc.frequency.exponentialRampToValueAtTime(125, now + 0.07);
    }

    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playBreak(now, material) {
    if (material === 'glass') {
      [1750, 2240, 2720].forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        const t = now + idx * 0.018;
        osc.frequency.setValueAtTime(f + Math.random() * 200, t);
        osc.frequency.exponentialRampToValueAtTime(f * 0.65, t + 0.09);
        gain.gain.setValueAtTime(this.volume * 0.2, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
        osc.connect(gain).connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.11);
      });
      return;
    }

    // Short filtered noise crack for wood / stone
    const dur = material === 'stone' ? 0.18 : 0.12;
    const bufferSize = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(material === 'stone' ? 240 : 620, now);
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(this.volume * 0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter).connect(gain).connect(this.ctx.destination);
    noise.start(now);
  }

  playExplosion(now) {
    const dur = 0.38;
    const bufferSize = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.26));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(460, now);
    filter.frequency.exponentialRampToValueAtTime(55, now + dur);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(this.volume * 0.72, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter).connect(gain).connect(this.ctx.destination);
    noise.start(now);

    // Sub punch
    const sub = this.ctx.createOscillator();
    const sGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(120, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.26);
    sGain.gain.setValueAtTime(this.volume * 0.6, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    sub.connect(sGain).connect(this.ctx.destination);
    sub.start(now);
    sub.stop(now + 0.29);
  }

  playPigHurt(now) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.linearRampToValueAtTime(360, now + 0.06);
    osc.frequency.linearRampToValueAtTime(190, now + 0.13);
    gain.gain.setValueAtTime(this.volume * 0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playPigPop(now) {
    // Cheerful cartoon pop + squeak
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.075);
    gain.gain.setValueAtTime(this.volume * 0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playVictory(now, stars) {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.09;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(this.volume * 0.34, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });

    // Extra sparkle chimes per star
    for (let s = 0; s < stars; s++) {
      const t = now + 0.45 + s * 0.16;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880 + s * 220, t);
      gain.gain.setValueAtTime(this.volume * 0.28, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    }
  }

  playDefeat(now) {
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.14;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(this.volume * 0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }
}
