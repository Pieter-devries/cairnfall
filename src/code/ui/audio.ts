/**
 * SOTA Zero-Asset Procedural Web Audio Foley Engine for Cairnfall (Strict TypeScript).
 * Signal chain: Voices -> masterGain (+ parallel stereo canyon ConvolverNode reverb)
 *   -> DynamicsCompressorNode -> soft-saturation WaveShaperNode -> destination.
 * Includes pre-baked Karplus-Strong bowstring, gravel/stone bursts, wind bed,
 * signature per-tower combat foley (per-kind throttled), explosions, lightning,
 * blacksmith anvil upgrades, Chimera forge-horn, and multi-voice brass war-horns.
 * Owned by @code-ui.
 */

const SHOT_COOLDOWNS_MS: readonly number[] = [80, 95, 115, 95, 110, 90, 105, 115];

function makeSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return (): number => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function makeSoftClipCurve(samples = 256, drive = 1.35): Float32Array<ArrayBuffer> {
  const buf = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buf);
  const norm = Math.tanh(drive);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

export class SoundFx {
  muted: boolean;
  ctx: AudioContext | null;
  masterGain: GainNode | null;
  reverbSend: GainNode | null;
  convolver: ConvolverNode | null;
  reverbGain: GainNode | null;
  compressor: DynamicsCompressorNode | null;
  shaper: WaveShaperNode | null;
  noiseWhite: AudioBuffer | null;
  noiseGravel: AudioBuffer | null;
  bowBuffer: AudioBuffer | null;
  windBuffer: AudioBuffer | null;
  windSource: AudioBufferSourceNode | null;
  windGain: GainNode | null;
  lastImpactMs: number;
  lastShotMs: Float64Array;
  lastExplosionMs: number;
  lastLightningMs: number;
  lastDeathMs: number;

  constructor() {
    this.muted = false;
    this.ctx = null;
    this.masterGain = null;
    this.reverbSend = null;
    this.convolver = null;
    this.reverbGain = null;
    this.compressor = null;
    this.shaper = null;
    this.noiseWhite = null;
    this.noiseGravel = null;
    this.bowBuffer = null;
    this.windBuffer = null;
    this.windSource = null;
    this.windGain = null;
    this.lastImpactMs = 0;
    this.lastShotMs = new Float64Array(8);
    this.lastExplosionMs = 0;
    this.lastLightningMs = 0;
    this.lastDeathMs = 0;
  }

  nowMs(): number {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  ensureContext(): AudioContext | null {
    if (this.muted) return null;
    try {
      if (!this.ctx && typeof AudioContext !== 'undefined') {
        const ctx = new AudioContext();
        this.ctx = ctx;

        const comp = typeof ctx.createDynamicsCompressor === 'function' ? ctx.createDynamicsCompressor() : null;
        if (comp) {
          comp.threshold.setValueAtTime(-16, ctx.currentTime);
          comp.knee.setValueAtTime(18, ctx.currentTime);
          comp.ratio.setValueAtTime(6, ctx.currentTime);
          comp.attack.setValueAtTime(0.004, ctx.currentTime);
          comp.release.setValueAtTime(0.15, ctx.currentTime);
        }

        const shaper = typeof ctx.createWaveShaper === 'function' ? ctx.createWaveShaper() : null;
        if (shaper) {
          shaper.curve = makeSoftClipCurve(256, 1.35);
          shaper.oversample = '2x';
        }

        const master = ctx.createGain();
        master.gain.setValueAtTime(0.72, ctx.currentTime);

        const reverbSend = ctx.createGain();
        reverbSend.gain.setValueAtTime(1.0, ctx.currentTime);
        const reverbGain = ctx.createGain();
        reverbGain.gain.setValueAtTime(0.36, ctx.currentTime);

        let tail: AudioNode = master;
        if (comp) {
          master.connect(comp);
          tail = comp;
        }
        if (shaper) {
          tail.connect(shaper);
          tail = shaper;
        }
        tail.connect(ctx.destination);

        if (typeof ctx.createConvolver === 'function' && typeof ctx.createBuffer === 'function') {
          const conv = ctx.createConvolver();
          conv.buffer = this.buildCanyonIR(ctx, 1.35);
          reverbSend.connect(conv);
          conv.connect(reverbGain);
          reverbGain.connect(comp || master);
          this.convolver = conv;
        }

        this.masterGain = master;
        this.reverbSend = reverbSend;
        this.reverbGain = reverbGain;
        this.compressor = comp;
        this.shaper = shaper;

        this.bakeBuffers(ctx);
        this.startWindBed(ctx);
      }

      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.syncAmbientGain();
      return this.ctx;
    } catch {
      return null;
    }
  }

  buildCanyonIR(ctx: AudioContext, durationSec = 1.35): AudioBuffer {
    const sr = ctx.sampleRate;
    const len = Math.max(1, Math.floor(sr * durationSec));
    const ir = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const rand = makeSeededRand(0x4c1a9d1 + ch * 0x9e3779b9);
      const data = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, 2.35);
        const tap =
          i === Math.floor(sr * (0.042 + ch * 0.011)) || i === Math.floor(sr * (0.115 + ch * 0.019))
            ? 0.45
            : 0;
        const white = rand() * 2 - 1;
        lp = lp * 0.72 + white * 0.28;
        data[i] = (lp * 0.65 + tap) * env;
      }
    }
    return ir;
  }

  bakeBuffers(ctx: AudioContext): void {
    if (typeof ctx.createBuffer !== 'function') return;
    const sr = ctx.sampleRate;

    const wLen = Math.floor(sr * 0.4);
    const wBuf = ctx.createBuffer(1, wLen, sr);
    const wData = wBuf.getChannelData(0);
    const rW = makeSeededRand(0x51a7c3d1);
    for (let i = 0; i < wLen; i++) wData[i] = rW() * 2 - 1;
    this.noiseWhite = wBuf;

    const gLen = Math.floor(sr * 0.45);
    const gBuf = ctx.createBuffer(1, gLen, sr);
    const gData = gBuf.getChannelData(0);
    const rG = makeSeededRand(0x72b84e19);
    let prev = 0;
    for (let i = 0; i < gLen; i++) {
      const n = rG() * 2 - 1;
      const crack = rG() > 0.96 ? n * 1.9 : 0;
      prev = prev * 0.58 + n * 0.42;
      gData[i] = Math.max(-1, Math.min(1, prev * 0.75 + crack * 0.55));
    }
    this.noiseGravel = gBuf;

    const bLen = Math.floor(sr * 0.24);
    const bBuf = ctx.createBuffer(1, bLen, sr);
    const bData = bBuf.getChannelData(0);
    const period = Math.max(24, Math.floor(sr / 196));
    const rB = makeSeededRand(0x1f3d5a7b);
    const delayLine = new Float32Array(period);
    for (let i = 0; i < period; i++) delayLine[i] = rB() * 2 - 1;
    let idx = 0;
    for (let i = 0; i < bLen; i++) {
      const next = (idx + 1) % period;
      const val = 0.496 * (delayLine[idx] + delayLine[next]);
      delayLine[idx] = val;
      bData[i] = val * Math.pow(1 - i / bLen, 1.4);
      idx = next;
    }
    this.bowBuffer = bBuf;

    const windLen = Math.floor(sr * 2.4);
    const windBuf = ctx.createBuffer(1, windLen, sr);
    const windData = windBuf.getChannelData(0);
    const rWind = makeSeededRand(0x9a2c4f61);
    let wlp = 0;
    for (let i = 0; i < windLen; i++) {
      const lfo = 0.68 + 0.32 * Math.sin((i / windLen) * Math.PI * 2);
      wlp = wlp * 0.96 + (rWind() * 2 - 1) * 0.04;
      windData[i] = wlp * lfo * 1.8;
    }
    this.windBuffer = windBuf;
  }

  startWindBed(ctx: AudioContext): void {
    try {
      if (!this.windBuffer || typeof ctx.createBufferSource !== 'function') return;
      const src = ctx.createBufferSource();
      src.buffer = this.windBuffer;
      src.loop = true;
      const filt = typeof ctx.createBiquadFilter === 'function' ? ctx.createBiquadFilter() : null;
      const wg = ctx.createGain();
      wg.gain.setValueAtTime(this.muted ? 0.0 : 0.028, ctx.currentTime);
      if (filt) {
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(240, ctx.currentTime);
        filt.Q.setValueAtTime(0.9, ctx.currentTime);
        src.connect(filt);
        filt.connect(wg);
      } else {
        src.connect(wg);
      }
      wg.connect(this.masterGain || ctx.destination);
      src.start(ctx.currentTime);
      this.windSource = src;
      this.windGain = wg;
    } catch {
      // Ignore ambient bed init issues
    }
  }

  syncAmbientGain(): void {
    try {
      if (this.windGain && this.ctx) {
        const target = this.muted ? 0.0 : 0.028;
        this.windGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
      }
      if (this.masterGain && this.ctx) {
        const mTarget = this.muted ? 0.0 : 0.72;
        this.masterGain.gain.setTargetAtTime(mTarget, this.ctx.currentTime, 0.03);
      }
    } catch {
      // Safe no-op
    }
  }

  setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    this.syncAmbientGain();
  }

  connectOut(ctx: AudioContext, node: AudioNode, wet = 0): void {
    node.connect(this.masterGain || ctx.destination);
    if (wet > 0 && this.reverbSend) {
      const s = ctx.createGain();
      s.gain.setValueAtTime(wet, ctx.currentTime);
      node.connect(s);
      s.connect(this.reverbSend);
    }
  }

  haptic(pattern: number | number[]): void {
    if (this.muted) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore strict mobile permission blocks
    }
  }

  tone(
    freq: number,
    dur: number,
    type: OscillatorType = 'triangle',
    gainVal = 0.08,
    slideTo: number | null = null,
    delay = 0,
    filterHz: number | null = null,
    wet = 0.08,
  ): void {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const start = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(24, freq), start);
      if (slideTo !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(24, slideTo), start + dur);
      }
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(gainVal, start + Math.min(0.015, dur * 0.18));
      gain.gain.exponentialRampToValueAtTime(0.0006, start + dur);

      if (filterHz && typeof ctx.createBiquadFilter === 'function') {
        const filt = ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(filterHz, start);
        filt.Q.setValueAtTime(1.1, start);
        osc.connect(filt);
        filt.connect(gain);
      } else {
        osc.connect(gain);
      }
      this.connectOut(ctx, gain, wet);
      osc.start(start);
      osc.stop(start + dur + 0.03);
    } catch {
      // Never allow audio errors to interrupt input handlers
    }
  }

  noiseBurst(
    dur: number,
    filterHz: number,
    q = 1.2,
    gainVal = 0.04,
    delay = 0,
    type: BiquadFilterType = 'bandpass',
    gravel = false,
    wet = 0.12,
  ): void {
    try {
      const ctx = this.ensureContext();
      if (!ctx || typeof ctx.createBufferSource !== 'function' || typeof ctx.createBiquadFilter !== 'function') return;
      const buf = gravel ? (this.noiseGravel || this.noiseWhite) : this.noiseWhite;
      if (!buf) return;
      const start = ctx.currentTime + delay;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filt = ctx.createBiquadFilter();
      filt.type = type;
      filt.frequency.setValueAtTime(filterHz, start);
      filt.Q.setValueAtTime(q, start);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(gainVal, start + Math.min(0.008, dur * 0.2));
      gain.gain.exponentialRampToValueAtTime(0.0006, start + dur);
      src.connect(filt);
      filt.connect(gain);
      this.connectOut(ctx, gain, wet);
      src.start(start);
      src.stop(start + dur + 0.03);
    } catch {
      // Never allow audio errors to interrupt input handlers
    }
  }

  playBuffer(buf: AudioBuffer | null, rate = 1.0, gainVal = 0.08, delay = 0, wet = 0.15): void {
    try {
      const ctx = this.ensureContext();
      if (!ctx || !buf || typeof ctx.createBufferSource !== 'function') return;
      const start = ctx.currentTime + delay;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.setValueAtTime(rate, start);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainVal, start);
      src.connect(gain);
      this.connectOut(ctx, gain, wet);
      src.start(start);
    } catch {
      // Safe no-op
    }
  }

  playTowerShot(kind = 0): void {
    const k = Math.max(0, Math.min(7, kind | 0));
    const now = this.nowMs();
    if (now - this.lastShotMs[k] < SHOT_COOLDOWNS_MS[k]) return;
    this.lastShotMs[k] = now;

    switch (k) {
      case 0:
        this.playBuffer(this.bowBuffer, 1.15, 0.09, 0, 0.12);
        this.tone(420, 0.035, 'square', 0.02, 180, 0, 1800, 0.04);
        this.noiseBurst(0.055, 2200, 1.6, 0.024, 0.012, 'bandpass', false, 0.08);
        break;
      case 1:
        this.noiseBurst(0.095, 1650, 0.85, 0.042, 0, 'bandpass', false, 0.2);
        this.tone(1568, 0.14, 'sine', 0.024, 1320, 0.008, null, 0.26);
        this.tone(2349, 0.11, 'sine', 0.012, 2093, 0.015, null, 0.22);
        break;
      case 2:
        this.tone(125, 0.26, 'sine', 0.16, 28, 0, 240, 0.42);
        this.noiseBurst(0.14, 620, 0.7, 0.075, 0, 'lowpass', true, 0.48);
        this.noiseBurst(0.05, 2400, 1.0, 0.045, 0, 'highpass', false, 0.28);
        break;
      case 3:
        this.tone(1174.66, 0.16, 'sine', 0.036, 1190, 0, 3200, 0.28);
        this.tone(2349.32, 0.14, 'triangle', 0.02, 2420, 0.005, 4200, 0.25);
        this.noiseBurst(0.035, 3600, 2.8, 0.02, 0, 'bandpass', false, 0.12);
        break;
      case 4:
        this.tone(160, 0.16, 'sine', 0.075, 92, 0, 420, 0.26);
        this.tone(310, 0.09, 'triangle', 0.03, 520, 0.03, 980, 0.2);
        this.noiseBurst(0.15, 980, 0.75, 0.05, 0.01, 'bandpass', false, 0.28);
        break;
      case 5:
        this.tone(880, 0.085, 'sawtooth', 0.034, 240, 0, 2800, 0.24);
        this.tone(1760, 0.05, 'square', 0.018, 620, 0.015, 4000, 0.2);
        this.noiseBurst(0.06, 4600, 2.2, 0.034, 0, 'bandpass', false, 0.24);
        break;
      case 6:
        this.playBuffer(this.bowBuffer, 0.68, 0.12, 0, 0.2);
        this.tone(920, 0.11, 'triangle', 0.03, 2100, 0.012, 3400, 0.18);
        this.noiseBurst(0.06, 1200, 1.8, 0.04, 0, 'bandpass', true, 0.12);
        break;
      case 7:
        this.tone(92, 0.22, 'sine', 0.12, 34, 0, 220, 0.36);
        this.tone(1864, 0.18, 'triangle', 0.024, 1660, 0.01, 4800, 0.38);
        this.noiseBurst(0.08, 3900, 2.6, 0.032, 0.008, 'highpass', false, 0.32);
        break;
    }
  }

  playExplosion(tag = 'slag'): void {
    const now = this.nowMs();
    if (now - this.lastExplosionMs < 100) return;
    this.lastExplosionMs = now;
    if (tag === 'frost' || tag === 'brine') {
      this.noiseBurst(0.14, 2400, 1.1, 0.045, 0, 'bandpass', false, 0.3);
      this.tone(1320, 0.16, 'sine', 0.028, 780, 0, null, 0.3);
    } else {
      this.tone(96, 0.32, 'sine', 0.15, 24, 0, 210, 0.52);
      this.noiseBurst(0.24, 480, 0.65, 0.08, 0, 'lowpass', true, 0.56);
    }
  }

  playChainLightning(): void {
    const now = this.nowMs();
    if (now - this.lastLightningMs < 95) return;
    this.lastLightningMs = now;
    this.noiseBurst(0.075, 4200, 2.0, 0.04, 0, 'bandpass', false, 0.26);
    this.tone(1240, 0.06, 'sawtooth', 0.026, 360, 0, 3400, 0.2);
  }

  playCreepDeath(isBoss = false): void {
    const now = this.nowMs();
    if (!isBoss && now - this.lastDeathMs < 85) return;
    this.lastDeathMs = now;
    if (isBoss) {
      this.tone(82, 0.72, 'sine', 0.22, 22, 0, 190, 0.68);
      this.noiseBurst(0.42, 380, 0.7, 0.11, 0, 'lowpass', true, 0.65);
      this.tone(293.66, 0.55, 'sawtooth', 0.048, 220, 0.1, 900, 0.48);
      this.haptic([50, 30, 80]);
    } else {
      this.noiseBurst(0.065, 760, 1.0, 0.032, 0, 'bandpass', true, 0.14);
      this.tone(1318.5, 0.065, 'sine', 0.018, 1760, 0.015, null, 0.18);
    }
  }

  playChimeraFuse(): void {
    this.tone(92, 0.52, 'sine', 0.19, 26, 0, 220, 0.58);
    this.noiseBurst(0.32, 540, 0.8, 0.085, 0, 'lowpass', true, 0.52);
    this.tone(146.83, 0.95, 'sawtooth', 0.07, 146.83, 0.05, 680, 0.55);
    this.tone(220.0, 1.0, 'sawtooth', 0.062, 220.0, 0.08, 860, 0.55);
    this.tone(293.66, 1.1, 'triangle', 0.058, 293.66, 0.12, 1400, 0.52);
    this.haptic([30, 25, 60]);
  }

  playPlace(): void {
    this.tone(108, 0.16, 'triangle', 0.14, 34, 0, 280, 0.24);
    this.noiseBurst(0.09, 340, 0.8, 0.065, 0, 'lowpass', true, 0.26);
    this.tone(760, 0.06, 'square', 0.028, 510, 0.018, 2100, 0.14);
    this.tone(1140, 0.085, 'triangle', 0.032, 990, 0.02, 2800, 0.16);
    this.haptic(18);
  }

  playUpgrade(): void {
    this.tone(587.33, 0.26, 'triangle', 0.085, 584, 0, 3200, 0.34);
    this.tone(1480.0, 0.32, 'sine', 0.052, 1465, 0.004, null, 0.36);
    this.tone(2310.0, 0.24, 'sine', 0.026, 2290, 0.006, null, 0.3);
    this.noiseBurst(0.14, 3200, 1.0, 0.038, 0.035, 'highpass', false, 0.22);
    this.haptic([15, 25, 25]);
  }

  playSell(): void {
    this.tone(987.77, 0.09, 'sine', 0.058, 1046.5, 0, null, 0.22);
    this.tone(1318.51, 0.12, 'sine', 0.052, 1244.5, 0.05, null, 0.24);
    this.tone(1567.98, 0.18, 'triangle', 0.036, 1480, 0.095, null, 0.26);
    this.haptic(12);
  }

  playBlocked(): void {
    this.tone(142, 0.09, 'sawtooth', 0.052, 96, 0, 360, 0.1);
    this.tone(112, 0.11, 'sawtooth', 0.048, 82, 0.075, 310, 0.1);
    this.noiseBurst(0.06, 420, 1.4, 0.03, 0.01, 'bandpass', true, 0.12);
    this.haptic([25, 30, 25]);
  }

  playWaveStart(): void {
    this.tone(98.0, 0.78, 'sawtooth', 0.068, 96.5, 0, 480, 0.56);
    this.tone(98.7, 0.78, 'sawtooth', 0.052, 97.2, 0.01, 480, 0.56);
    this.tone(146.83, 0.85, 'sawtooth', 0.056, 145.0, 0.035, 580, 0.58);
    this.tone(49.0, 0.72, 'sine', 0.11, 36.0, 0, 150, 0.44);
    this.noiseBurst(0.28, 190, 0.7, 0.036, 0.02, 'lowpass', true, 0.42);
    this.haptic(30);
  }

  playBossHorn(): void {
    this.tone(65.41, 1.2, 'sawtooth', 0.088, 62.5, 0, 340, 0.68);
    this.tone(65.95, 1.2, 'sawtooth', 0.065, 63.0, 0.01, 340, 0.68);
    this.tone(98.0, 1.25, 'sawtooth', 0.075, 94.0, 0.04, 420, 0.68);
    this.tone(130.81, 1.12, 'triangle', 0.052, 126.0, 0.09, 520, 0.62);
    this.tone(41.2, 1.3, 'sine', 0.13, 31.0, 0, 120, 0.5);
    this.noiseBurst(0.32, 140, 0.8, 0.052, 0, 'lowpass', true, 0.58);
    this.haptic([40, 30, 60]);
  }

  playWaveClear(): void {
    this.tone(146.83, 0.56, 'triangle', 0.072, null, 0, 1300, 0.44);
    this.tone(220.0, 0.65, 'sine', 0.062, null, 0.09, null, 0.46);
    this.tone(293.66, 0.82, 'sine', 0.054, 291.5, 0.18, null, 0.5);
    this.haptic([15, 20]);
  }

  playImpact(kind = 'kill'): void {
    const now = this.nowMs();
    if (now - this.lastImpactMs < 90) return;
    this.lastImpactMs = now;
    if (kind === 'kill') {
      this.playCreepDeath(false);
    } else {
      this.playTowerShot(0);
    }
  }

  playVictory(): void {
    this.tone(146.83, 1.35, 'sawtooth', 0.058, null, 0, 620, 0.58);
    this.tone(220.0, 1.4, 'triangle', 0.068, null, 0.08, 1300, 0.58);
    this.tone(293.66, 1.5, 'sine', 0.062, null, 0.16, null, 0.6);
    this.tone(369.99, 1.6, 'sine', 0.05, null, 0.24, null, 0.6);
    this.tone(440.0, 1.65, 'triangle', 0.038, 438.0, 0.34, null, 0.62);
    this.haptic([25, 30, 25, 30, 50]);
  }

  playDefeat(): void {
    this.tone(110.0, 1.1, 'sawtooth', 0.078, 98.0, 0, 380, 0.6);
    this.tone(116.54, 1.1, 'sawtooth', 0.052, 92.5, 0.06, 340, 0.6);
    this.tone(65.41, 1.45, 'triangle', 0.1, 49.0, 0.12, 240, 0.62);
    this.noiseBurst(0.28, 150, 0.7, 0.045, 0.05, 'lowpass', true, 0.52);
    this.haptic([60, 40, 80]);
  }
}
