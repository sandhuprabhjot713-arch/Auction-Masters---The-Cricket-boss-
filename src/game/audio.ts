// Procedural Web Audio API sound & documentary music engine (zero external audio files)

class AuctionAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private musicTimer: number | null = null;
  private masterGain: GainNode | null = null;
  private musicActive = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.5;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock() {
    this.ensureContext();
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.5, this.ctx.currentTime, 0.05);
    }
    if (muted) {
      this.stopIntroMusic();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public startIntroMusic() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.musicActive) return;
    this.musicActive = true;

    const chords = [
      [110, 164.81, 220, 261.63], // Am
      [87.31, 130.81, 174.61, 220], // F
      [130.81, 196, 261.63, 329.63], // C
      [98, 146.83, 196, 246.94], // G
    ];
    let step = 0;

    const playChord = () => {
      if (!this.musicActive || !this.ctx || !this.masterGain || this.muted) return;
      const now = this.ctx.currentTime;
      const notes = chords[step % chords.length];
      step += 1;

      notes.forEach((freq, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = idx === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(idx === 0 ? 280 : 620, now);
        filter.frequency.exponentialRampToValueAtTime(idx === 0 ? 480 : 1200, now + 1.2);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(idx === 0 ? 0.09 : 0.045, now + 0.35);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.7);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 2.8);
      });

      // Soft documentary pulse bass hit
      const pulse = this.ctx.createOscillator();
      const pulseGain = this.ctx.createGain();
      pulse.type = 'sine';
      pulse.frequency.setValueAtTime(80, now);
      pulse.frequency.exponentialRampToValueAtTime(36, now + 0.25);
      pulseGain.gain.setValueAtTime(0.18, now);
      pulseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      pulse.connect(pulseGain);
      pulseGain.connect(this.masterGain);
      pulse.start(now);
      pulse.stop(now + 0.38);
    };

    playChord();
    this.musicTimer = window.setInterval(playChord, 2600);
  }

  public stopIntroMusic() {
    this.musicActive = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public playCameraShutter() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.045);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 3200;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now);
  }

  public playBid(bidLakhs: number, isUser: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    // Escalate tone subtly with bid price
    const priceFactor = Math.min(1, bidLakhs / 2000);
    const baseFreq = (isUser ? 520 : 390) + priceFactor * 260;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isUser ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, now + 0.09);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isUser ? 0.2 : 0.12, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playWarningTick(twice: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const count = twice ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const t = now + i * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(twice ? 740 : 620, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.13);
    }
  }

  public playGavelSlam(sold: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Wooden gavel thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(190, now);
    thump.frequency.exponentialRampToValueAtTime(52, now + 0.16);
    thumpGain.gain.setValueAtTime(0.45, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    thump.connect(thumpGain);
    thumpGain.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.26);

    // Crisp wood knock transient
    const bufSize = Math.floor(ctx.sampleRate * 0.07);
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.18));
    }
    const knock = ctx.createBufferSource();
    knock.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1150;
    const knockGain = ctx.createGain();
    knockGain.gain.setValueAtTime(0.32, now);
    knockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    knock.connect(bp);
    bp.connect(knockGain);
    knockGain.connect(this.masterGain);
    knock.start(now);

    if (sold) {
      // Bright celebratory triad + filtered applause noise swell
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const t = now + 0.08 + i * 0.055;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.11, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.75);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.8);
      });

      const appSize = Math.floor(ctx.sampleRate * 1.1);
      const appBuf = ctx.createBuffer(1, appSize, ctx.sampleRate);
      const appData = appBuf.getChannelData(0);
      for (let i = 0; i < appSize; i++) {
        const env = Math.sin((i / appSize) * Math.PI);
        appData[i] = (Math.random() * 2 - 1) * env * 0.4;
      }
      const app = ctx.createBufferSource();
      app.buffer = appBuf;
      const appFilter = ctx.createBiquadFilter();
      appFilter.type = 'bandpass';
      appFilter.frequency.value = 1600;
      appFilter.Q.value = 0.7;
      const appGain = ctx.createGain();
      appGain.gain.setValueAtTime(0.16, now + 0.06);
      appGain.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
      app.connect(appFilter);
      appFilter.connect(appGain);
      appGain.connect(this.masterGain);
      app.start(now + 0.06);
    } else {
      // Unsold gentle low tone
      const low = ctx.createOscillator();
      const lg = ctx.createGain();
      low.type = 'sine';
      low.frequency.setValueAtTime(280, now + 0.08);
      low.frequency.exponentialRampToValueAtTime(195, now + 0.42);
      lg.gain.setValueAtTime(0.12, now + 0.08);
      lg.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      low.connect(lg);
      lg.connect(this.masterGain);
      low.start(now + 0.08);
      low.stop(now + 0.48);
    }
  }

  public playCrowdCheer(kind: '4' | '6' | 'W') {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const duration = kind === '6' ? 2.0 : kind === 'W' ? 1.7 : 1.3;
    const size = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, size, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < size; i++) {
      const p = i / size;
      const env = Math.min(1, p * 8) * Math.pow(1 - p, 1.35);
      data[i] = (Math.random() * 2 - 1) * env * 0.6;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(kind === '6' ? 1150 : kind === 'W' ? 920 : 1350, now);
    filter.frequency.linearRampToValueAtTime(kind === '6' ? 1850 : 1200, now + duration * 0.45);
    filter.Q.value = 0.65;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(kind === '6' ? 0.34 : 0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now);

    if (kind === '6' || kind === '4') {
      // Crisp bat crack transient
      const crack = ctx.createOscillator();
      const cg = ctx.createGain();
      crack.type = 'triangle';
      crack.frequency.setValueAtTime(kind === '6' ? 420 : 340, now);
      crack.frequency.exponentialRampToValueAtTime(95, now + 0.09);
      cg.gain.setValueAtTime(0.35, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      crack.connect(cg);
      cg.connect(this.masterGain);
      crack.start(now);
      crack.stop(now + 0.11);
    } else {
      // Stump clatter
      [780, 1020, 620].forEach((freq, i) => {
        const st = ctx.createOscillator();
        const sg = ctx.createGain();
        st.type = 'square';
        st.frequency.setValueAtTime(freq, now + i * 0.045);
        sg.gain.setValueAtTime(0.08, now + i * 0.045);
        sg.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.08);
        st.connect(sg);
        sg.connect(this.masterGain!);
        st.start(now + i * 0.045);
        st.stop(now + i * 0.045 + 0.09);
      });
    }
  }

  public playTrophyFanfare() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Brass-like ascending championship fanfare (C major triumph)
    const notes: Array<[number, number, number]> = [
      [261.63, 0.0, 0.25],
      [329.63, 0.22, 0.25],
      [392.0, 0.44, 0.28],
      [523.25, 0.72, 0.95],
      [392.0, 1.05, 0.28],
      [523.25, 1.32, 1.4],
    ];
    notes.forEach(([freq, offset, dur]) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + offset);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, now + offset);
      filter.frequency.exponentialRampToValueAtTime(620, now + offset + dur);
      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.linearRampToValueAtTime(0.095, now + offset + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.05);
    });

    // Long roaring stadium crowd cheer underneath
    const duration = 3.2;
    const size = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, size, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < size; i++) {
      const p = i / size;
      const env = Math.min(1, p * 5) * Math.pow(1 - p, 0.85);
      data[i] = (Math.random() * 2 - 1) * env * 0.5;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1250, now);
    bp.frequency.linearRampToValueAtTime(1750, now + 1.2);
    bp.Q.value = 0.55;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.28, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + duration);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    noise.start(now);
  }
}

export const auctionAudio = new AuctionAudioEngine();
