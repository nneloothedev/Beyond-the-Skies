import { FlightState, GameSettings, LandingQuality } from '../types';

/**
 * 100% procedural Web Audio API soundscape & effects engine.
 * Safe against suspended/blocked browser audio contexts.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private windSource: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  private musicInterval: number | null = null;
  private isMusicPlaying = false;
  private isInitialized = false;
  private chordIndex = 0;

  private settings: GameSettings;

  constructor(settings: GameSettings) {
    this.settings = settings;
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = settings;
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(settings.masterVolume, now, 0.05);
    this.musicGain.gain.setTargetAtTime(settings.musicVolume * 0.35, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(settings.sfxVolume, now, 0.05);
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.settings.masterVolume;
        this.masterGain.connect(this.ctx.destination);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = this.settings.musicVolume * 0.35;
        this.musicGain.connect(this.masterGain);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.settings.sfxVolume;
        this.sfxGain.connect(this.masterGain);

        this.initWindNode();
        this.isInitialized = true;
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Audio failure never prevents gameplay
    }
  }

  private initWindNode(): void {
    if (!this.ctx || !this.sfxGain) return;
    // Create 3-second seamless pink-ish noise buffer
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.96300 * b1 + white * 0.2965164;
      b2 = 0.57000 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.08;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 320;
    filter.Q.value = 0.65;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start();

    this.windSource = src;
    this.windFilter = filter;
    this.windGain = gain;
  }

  public updateWind(airspeedKmh: number, flightState: FlightState, active: boolean): void {
    if (!this.isInitialized || !this.ctx || !this.windGain || !this.windFilter) return;
    const now = this.ctx.currentTime;

    if (!active || flightState === 'landed') {
      this.windGain.gain.setTargetAtTime(0, now, 0.15);
      return;
    }

    const speedNorm = Math.min(1.4, Math.max(0, airspeedKmh / 180));
    if (flightState === 'parachute') {
      // Subdued breezy canopy wind
      const targetVol = 0.06 + speedNorm * 0.12;
      const targetFreq = 260 + speedNorm * 220;
      this.windGain.gain.setTargetAtTime(targetVol, now, 0.12);
      this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.12);
    } else {
      // Intense rushing wingsuit airspeed wind
      const targetVol = 0.1 + Math.pow(speedNorm, 1.35) * 0.38;
      const targetFreq = 320 + speedNorm * 950;
      this.windGain.gain.setTargetAtTime(targetVol, now, 0.08);
      this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.08);
    }
  }

  public startAmbientMusic(inMenu: boolean): void {
    if (!this.isInitialized || !this.ctx || !this.musicGain) return;
    if (this.isMusicPlaying) {
      this.musicGain.gain.setTargetAtTime(
        this.settings.musicVolume * (inMenu ? 0.36 : 0.18),
        this.ctx.currentTime,
        0.4
      );
      return;
    }

    this.isMusicPlaying = true;
    const chords = [
      [220.0, 277.18, 329.63, 440.0], // A major
      [196.0, 246.94, 293.66, 392.0], // G major
      [174.61, 220.0, 261.63, 349.23], // F major7 feel
      [164.81, 207.65, 246.94, 329.63], // E major/sus
    ];

    const playPadChord = () => {
      if (!this.ctx || !this.musicGain || this.ctx.state !== 'running') return;
      const chord = chords[this.chordIndex % chords.length];
      this.chordIndex++;
      const now = this.ctx.currentTime;

      chord.forEach((freq, idx) => {
        if (!this.ctx || !this.musicGain) return;
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const env = this.ctx.createGain();

        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.value = freq;

        filter.type = 'lowpass';
        filter.frequency.value = 950;

        env.gain.setValueAtTime(0.0001, now);
        env.gain.exponentialRampToValueAtTime(0.08 / chord.length, now + 1.4);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 5.6);

        osc.connect(filter);
        filter.connect(env);
        env.connect(this.musicGain);

        osc.start(now);
        osc.stop(now + 5.8);
      });
    };

    playPadChord();
    this.musicInterval = window.setInterval(playPadChord, 4800);
  }

  public playUiClick(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.045);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playParachuteDeploy(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // Fabric snap + whoosh
    const dur = 0.75;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / data.length;
      const env = Math.sin(t * Math.PI) * Math.exp(-t * 2.4);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + dur);
    filter.Q.value = 1.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.65, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);

    // Low canopy thump
    const thump = this.ctx.createOscillator();
    const thumpGain = this.ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(140, now + 0.12);
    thump.frequency.exponentialRampToValueAtTime(48, now + 0.42);
    thumpGain.gain.setValueAtTime(0.28, now + 0.12);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    thump.connect(thumpGain);
    thumpGain.connect(this.sfxGain);
    thump.start(now + 0.12);
    thump.stop(now + 0.48);
  }

  public playCheckpoint(comboIndex = 1): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const baseFreq = 523.25 * Math.pow(1.05946, Math.min(comboIndex, 8));
    [baseFreq, baseFreq * 1.25, baseFreq * 1.5].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.05;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playCollectible(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [880, 1174.66, 1567.98].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.04;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  public playLanding(quality: LandingQuality, crashed: boolean): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // Ground contact thud
    const thump = this.ctx.createOscillator();
    const thumpGain = this.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(crashed ? 95 : 110, now);
    thump.frequency.exponentialRampToValueAtTime(34, now + 0.28);
    thumpGain.gain.setValueAtTime(crashed ? 0.5 : 0.3, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    thump.connect(thumpGain);
    thumpGain.connect(this.sfxGain);
    thump.start(now);
    thump.stop(now + 0.32);

    if (!crashed) {
      const notes =
        quality === 'PERFECT LANDING'
          ? [523.25, 659.25, 783.99, 1046.5]
          : quality === 'EXCELLENT LANDING'
          ? [440, 554.37, 659.25]
          : [392, 493.88, 587.33];
      notes.forEach((f, i) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        const t = now + 0.08 + i * 0.07;
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.48);
      });
    }
  }

  public dispose(): void {
    if (this.musicInterval !== null) {
      clearInterval(this.musicInterval);
      this.musicInterval = null;
    }
    try {
      this.windSource?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.ctx = null;
    this.isInitialized = false;
  }
}
