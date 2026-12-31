import { BrandDesignId, EngineSoundType } from '../vehicles/VehicleConfig';

interface EngineAcousticProfile {
  /** Firing pulses per crank revolution (cylinders / 2) */
  pulsesPerRev: number;
  /** Fundamental multiplier for subtle intake/rumble sub-order */
  subRatio: number;
  subGain: number;
  /** Idle chug modulation depth (unequal-length boxer/V8 rumble!) */
  lopeDepth: number;
  /** Harmonic profile coefficients for PeriodicWave combustion shape */
  harmonics: number[];
  /** Exhaust resonator center freqs (Hz) */
  chestFreq: number;
  barkFreq: number;
  raspFreq: number;
  barkQ: number;
  raspGain: number;
  /** Distortion drive amount */
  drive: number;
  /** Turbocharger presence (0 = NA, 0.6..1.0 = big turbo flutter) */
  turboLevel: number;
  /** Exhaust crackle / overrun pop intensity */
  crackleLevel: number;
  /** True for electric dual-stage inverter + stator hum cars */
  isElectric?: boolean;
}

const ELECTRIC_PROFILE: EngineAcousticProfile = {
  pulsesPerRev: 2,
  subRatio: 0.5,
  subGain: 0.08,
  lopeDepth: 0.0,
  harmonics: [1.0, 0.14, 0.36, 0.06, 0.18, 0.04, 0.08, 0.02],
  chestFreq: 260,
  barkFreq: 1380,
  raspFreq: 3400,
  barkQ: 4.5,
  raspGain: 0.35,
  drive: 2,
  turboLevel: 0.0,
  crackleLevel: 0.0,
  isElectric: true,
};

const ENGINE_PROFILES: Record<BrandDesignId, EngineAcousticProfile> = {
  // 2JZ-GTE Inline-6 Twin/Single Turbo — smooth howling 6-cyl rasp + BIG stututu turbo!
  supra: {
    pulsesPerRev: 3,
    subRatio: 0.5,
    subGain: 0.36,
    lopeDepth: 0.14,
    harmonics: [0.95, 0.72, 0.88, 0.52, 0.68, 0.44, 0.36, 0.25, 0.3, 0.18, 0.14, 0.12],
    chestFreq: 195,
    barkFreq: 740,
    raspFreq: 2150,
    barkQ: 2.2,
    raspGain: 0.48,
    drive: 16,
    turboLevel: 1.0,
    crackleLevel: 1.0,
  },
  // VR38DETT V6 Twin-Turbo — deep metallic trumpet note + crisp twin-turbo hiss
  gtr: {
    pulsesPerRev: 3,
    subRatio: 0.5,
    subGain: 0.44,
    lopeDepth: 0.12,
    harmonics: [1.0, 0.64, 0.82, 0.58, 0.42, 0.5, 0.28, 0.22, 0.16, 0.14, 0.1, 0.08],
    chestFreq: 168,
    barkFreq: 660,
    raspFreq: 1850,
    barkQ: 2.6,
    raspGain: 0.4,
    drive: 14,
    turboLevel: 0.88,
    crackleLevel: 0.85,
  },
  // Supercharged Cross-Plane V8 — choppy muscular low-end rumble + roar
  mustang: {
    pulsesPerRev: 4,
    subRatio: 0.25,
    subGain: 0.68,
    lopeDepth: 0.34,
    harmonics: [1.0, 0.92, 0.48, 0.76, 0.38, 0.52, 0.24, 0.34, 0.18, 0.2, 0.11, 0.09],
    chestFreq: 132,
    barkFreq: 520,
    raspFreq: 1420,
    barkQ: 1.9,
    raspGain: 0.32,
    drive: 20,
    turboLevel: 0.48, // supercharger whine!
    crackleLevel: 0.95,
  },
  // Flat-6 Naturally Aspirated — crisp metallic motorsport howl
  porsche: {
    pulsesPerRev: 3,
    subRatio: 0.5,
    subGain: 0.3,
    lopeDepth: 0.09,
    harmonics: [0.85, 0.62, 0.95, 0.44, 0.78, 0.58, 0.46, 0.32, 0.28, 0.22, 0.16, 0.12],
    chestFreq: 215,
    barkFreq: 860,
    raspFreq: 2450,
    barkQ: 2.9,
    raspGain: 0.58,
    drive: 13,
    turboLevel: 0.0,
    crackleLevel: 0.8,
  },
  // S58 Straight-6 Twin-Turbo — metallic German touring car bark
  bmw: {
    pulsesPerRev: 3,
    subRatio: 0.5,
    subGain: 0.4,
    lopeDepth: 0.14,
    harmonics: [0.92, 0.76, 0.7, 0.6, 0.54, 0.38, 0.34, 0.24, 0.2, 0.14, 0.1, 0.08],
    chestFreq: 185,
    barkFreq: 720,
    raspFreq: 2050,
    barkQ: 2.4,
    raspGain: 0.44,
    drive: 15,
    turboLevel: 0.65,
    crackleLevel: 0.9,
  },
  // Unequal-Length Boxer-4 Turbo — unmistakable thrumming Subaru rally rumble + anti-lag pops!
  rally: {
    pulsesPerRev: 2,
    subRatio: 0.5,
    subGain: 0.76,
    lopeDepth: 0.44,
    harmonics: [1.0, 0.86, 0.64, 0.72, 0.48, 0.38, 0.28, 0.22, 0.18, 0.14, 0.1, 0.07],
    chestFreq: 148,
    barkFreq: 590,
    raspFreq: 1620,
    barkQ: 2.0,
    raspGain: 0.38,
    drive: 19,
    turboLevel: 0.92,
    crackleLevel: 1.25,
  },
  // Naturally Aspirated V10 — exotic F1-style shrieking wail
  lambo: {
    pulsesPerRev: 5,
    subRatio: 0.4,
    subGain: 0.25,
    lopeDepth: 0.08,
    harmonics: [0.8, 0.6, 0.9, 0.72, 0.85, 0.55, 0.62, 0.42, 0.38, 0.28, 0.22, 0.16],
    chestFreq: 240,
    barkFreq: 980,
    raspFreq: 2850,
    barkQ: 3.1,
    raspGain: 0.66,
    drive: 15,
    turboLevel: 0.0,
    crackleLevel: 0.95,
  },
  // Flat-Plane Crank V8 — sharp Italian exotic shriek
  ferrari: {
    pulsesPerRev: 4,
    subRatio: 0.5,
    subGain: 0.28,
    lopeDepth: 0.08,
    harmonics: [0.88, 0.55, 0.92, 0.62, 0.82, 0.48, 0.56, 0.36, 0.32, 0.24, 0.18, 0.14],
    chestFreq: 225,
    barkFreq: 920,
    raspFreq: 2680,
    barkQ: 3.0,
    raspGain: 0.62,
    drive: 15,
    turboLevel: 0.35,
    crackleLevel: 0.9,
  },
  // Hypercar V12 + Hybrid/Twin-Turbo Jet
  hyper: {
    pulsesPerRev: 6,
    subRatio: 0.33,
    subGain: 0.24,
    lopeDepth: 0.06,
    harmonics: [0.78, 0.65, 0.86, 0.74, 0.9, 0.62, 0.68, 0.48, 0.44, 0.34, 0.26, 0.2],
    chestFreq: 255,
    barkFreq: 1050,
    raspFreq: 3100,
    barkQ: 3.2,
    raspGain: 0.72,
    drive: 14,
    turboLevel: 0.82,
    crackleLevel: 1.0,
  },
};

function makeAsymmetricDriveCurve(amount: number): Float32Array<ArrayBuffer> {
  const n = 512;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const k = Math.max(1, amount);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    // Slight asymmetry generates warm even + crunchy odd exhaust harmonics
    const biased = x + 0.12 * x * x;
    curve[i] = Math.tanh(biased * (1 + k * 0.16)) / Math.tanh(1 + k * 0.16);
  }
  return curve;
}

function makeShortReverbIR(ctx: AudioContext, duration = 0.24): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * duration);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.pow(1 - t, 2.8) * (1 - Math.exp(-i / 180));
      const white = Math.random() * 2 - 1;
      lp = lp * 0.68 + white * 0.32;
      data[i] = lp * env * 0.85;
    }
  }
  return buf;
}

export class VehicleAudio {
  private ctx: AudioContext;
  private engineBus: GainNode;
  private fxBus: GainNode;

  private profile: EngineAcousticProfile = ENGINE_PROFILES.supra;
  private designId: BrandDesignId = 'supra';

  // Combustion oscillator bank
  private oscPrimary: OscillatorNode;
  private oscHarmonic: OscillatorNode;
  private oscSub: OscillatorNode;
  private oscLope: OscillatorNode;
  private lopeGain: GainNode;
  private primaryGain: GainNode;
  private harmonicGain: GainNode;
  private subGain: GainNode;

  // Combustion roughness noise (exhaust air pulse)
  private noiseBuffer: AudioBuffer;
  private exhaustAirFilter: BiquadFilterNode;
  private exhaustAirGain: GainNode;

  // Distortion + 3-band exhaust body resonators
  private shaper: WaveShaperNode;
  private chestFilter: BiquadFilterNode;
  private barkFilter: BiquadFilterNode;
  private raspFilter: BiquadFilterNode;
  private chestGain: GainNode;
  private barkGain: GainNode;
  private raspGain: GainNode;
  private engineSum: GainNode;
  private cabinFilter: BiquadFilterNode;
  private engineMaster: GainNode;
  private reverbSend: GainNode;

  // Turbocharger spool whistle + intake air rush
  private turboOsc: OscillatorNode;
  private turboAirFilter: BiquadFilterNode;
  private turboAirGain: GainNode;
  private turboGain: GainNode;
  private turboBoost = 0;
  private prevThrottle = 0;
  private bovCooldown = 0;
  private crackleTimer = 0;
  private rpmNormSmoothed = 0;

  // Tire screech (dual resonant bands) + off-road dirt/gravel roll
  private screechLowFilter: BiquadFilterNode;
  private screechHighFilter: BiquadFilterNode;
  private screechLowGain: GainNode;
  private screechHighGain: GainNode;
  private gravelFilter: BiquadFilterNode;
  private gravelGain: GainNode;

  private started = false;
  private lastTickTime = 0;
  private loopSources: AudioBufferSourceNode[] = [];

  constructor(ctx: AudioContext, engineBus: GainNode, fxBus: GainNode) {
    this.ctx = ctx;
    this.engineBus = engineBus;
    this.fxBus = fxBus;

    // Shared looping white noise buffer
    const bufLen = Math.floor(ctx.sampleRate * 2.0);
    this.noiseBuffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const nd = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) nd[i] = Math.random() * 2 - 1;

    // Engine output chain: sum -> cabin EQ -> engineMaster -> engineBus (+ subtle outdoor reflection reverb)
    this.engineSum = ctx.createGain();
    this.engineSum.gain.value = 1.0;

    this.cabinFilter = ctx.createBiquadFilter();
    this.cabinFilter.type = 'lowpass';
    this.cabinFilter.frequency.value = 14000;
    this.cabinFilter.Q.value = 0.7;

    this.engineMaster = ctx.createGain();
    this.engineMaster.gain.value = 0;

    const reverb = ctx.createConvolver();
    reverb.buffer = makeShortReverbIR(ctx, 0.22);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.16;

    this.engineSum.connect(this.cabinFilter);
    this.cabinFilter.connect(this.engineMaster);
    this.engineMaster.connect(this.engineBus);
    this.engineMaster.connect(this.reverbSend);
    this.reverbSend.connect(reverb);
    reverb.connect(this.engineBus);

    // Asymmetric wave shaper for authentic gritty exhaust saturation
    this.shaper = ctx.createWaveShaper();
    this.shaper.oversample = '2x';
    this.shaper.curve = makeAsymmetricDriveCurve(this.profile.drive);

    // 3-band parallel exhaust pipe formants (no single muffled lowpass "oooo"!)
    this.chestFilter = ctx.createBiquadFilter();
    this.chestFilter.type = 'bandpass';
    this.chestFilter.Q.value = 1.3;
    this.chestGain = ctx.createGain();
    this.chestGain.gain.value = 0.72;

    this.barkFilter = ctx.createBiquadFilter();
    this.barkFilter.type = 'bandpass';
    this.barkGain = ctx.createGain();
    this.barkGain.gain.value = 0.68;

    this.raspFilter = ctx.createBiquadFilter();
    this.raspFilter.type = 'bandpass';
    this.raspFilter.Q.value = 1.8;
    this.raspGain = ctx.createGain();

    this.shaper.connect(this.chestFilter);
    this.shaper.connect(this.barkFilter);
    this.shaper.connect(this.raspFilter);
    this.chestFilter.connect(this.chestGain);
    this.barkFilter.connect(this.barkGain);
    this.raspFilter.connect(this.raspGain);
    this.chestGain.connect(this.engineSum);
    this.barkGain.connect(this.engineSum);
    this.raspGain.connect(this.engineSum);

    // Subtle direct unfiltered punch path so low RPM stays tight
    const dryLow = ctx.createBiquadFilter();
    dryLow.type = 'lowpass';
    dryLow.frequency.value = 260;
    const dryLowGain = ctx.createGain();
    dryLowGain.gain.value = 0.48;
    this.shaper.connect(dryLow);
    dryLow.connect(dryLowGain);
    dryLowGain.connect(this.engineSum);

    // Multi-cylinder combustion oscillators
    this.oscPrimary = ctx.createOscillator();
    this.oscHarmonic = ctx.createOscillator();
    this.oscSub = ctx.createOscillator();
    this.oscSub.type = 'sawtooth';

    this.primaryGain = ctx.createGain();
    this.primaryGain.gain.value = 0.46;
    this.harmonicGain = ctx.createGain();
    this.harmonicGain.gain.value = 0.34;
    this.subGain = ctx.createGain();

    // Lope / unequal-length cylinder firing AM modulation
    this.oscLope = ctx.createOscillator();
    this.oscLope.type = 'triangle';
    this.oscLope.frequency.value = 14;
    this.lopeGain = ctx.createGain();
    this.lopeGain.gain.value = 0.08;
    const lopeTarget = ctx.createGain();
    lopeTarget.gain.value = 1.0;

    this.oscPrimary.connect(this.primaryGain);
    this.oscHarmonic.connect(this.harmonicGain);
    this.oscSub.connect(this.subGain);
    this.primaryGain.connect(lopeTarget);
    this.harmonicGain.connect(lopeTarget);
    this.subGain.connect(lopeTarget);
    this.oscLope.connect(this.lopeGain);
    this.lopeGain.connect(lopeTarget.gain);
    lopeTarget.connect(this.shaper);

    // Exhaust rushing air / mechanical valve-train grit layer
    const airSrc = ctx.createBufferSource();
    airSrc.buffer = this.noiseBuffer;
    airSrc.loop = true;
    this.exhaustAirFilter = ctx.createBiquadFilter();
    this.exhaustAirFilter.type = 'bandpass';
    this.exhaustAirFilter.frequency.value = 620;
    this.exhaustAirFilter.Q.value = 0.85;
    this.exhaustAirGain = ctx.createGain();
    this.exhaustAirGain.gain.value = 0;
    airSrc.connect(this.exhaustAirFilter);
    this.exhaustAirFilter.connect(this.exhaustAirGain);
    this.exhaustAirGain.connect(this.shaper);
    airSrc.start();
    this.loopSources.push(airSrc);

    // Turbo spool jet whistle + induction hiss
    this.turboOsc = ctx.createOscillator();
    this.turboOsc.type = 'sine';
    this.turboOsc.frequency.value = 1200;
    this.turboGain = ctx.createGain();
    this.turboGain.gain.value = 0;
    this.turboOsc.connect(this.turboGain);
    this.turboGain.connect(this.cabinFilter);

    const turboNoise = ctx.createBufferSource();
    turboNoise.buffer = this.noiseBuffer;
    turboNoise.loop = true;
    this.turboAirFilter = ctx.createBiquadFilter();
    this.turboAirFilter.type = 'bandpass';
    this.turboAirFilter.frequency.value = 2400;
    this.turboAirFilter.Q.value = 1.6;
    this.turboAirGain = ctx.createGain();
    this.turboAirGain.gain.value = 0;
    turboNoise.connect(this.turboAirFilter);
    this.turboAirFilter.connect(this.turboAirGain);
    this.turboAirGain.connect(this.cabinFilter);
    turboNoise.start();
    this.loopSources.push(turboNoise);

    // Dual-band realistic rubber tire screech
    const scNoise = ctx.createBufferSource();
    scNoise.buffer = this.noiseBuffer;
    scNoise.loop = true;
    this.screechLowFilter = ctx.createBiquadFilter();
    this.screechLowFilter.type = 'bandpass';
    this.screechLowFilter.frequency.value = 740;
    this.screechLowFilter.Q.value = 4.2;
    this.screechLowGain = ctx.createGain();
    this.screechLowGain.gain.value = 0;

    this.screechHighFilter = ctx.createBiquadFilter();
    this.screechHighFilter.type = 'bandpass';
    this.screechHighFilter.frequency.value = 1780;
    this.screechHighFilter.Q.value = 8.5;
    this.screechHighGain = ctx.createGain();
    this.screechHighGain.gain.value = 0;

    scNoise.connect(this.screechLowFilter);
    scNoise.connect(this.screechHighFilter);
    this.screechLowFilter.connect(this.screechLowGain);
    this.screechHighFilter.connect(this.screechHighGain);
    this.screechLowGain.connect(this.fxBus);
    this.screechHighGain.connect(this.fxBus);
    scNoise.start();
    this.loopSources.push(scNoise);

    // Off-road gravel / dirt rolling rumble
    const grNoise = ctx.createBufferSource();
    grNoise.buffer = this.noiseBuffer;
    grNoise.loop = true;
    this.gravelFilter = ctx.createBiquadFilter();
    this.gravelFilter.type = 'bandpass';
    this.gravelFilter.frequency.value = 420;
    this.gravelFilter.Q.value = 0.7;
    this.gravelGain = ctx.createGain();
    this.gravelGain.gain.value = 0;
    grNoise.connect(this.gravelFilter);
    this.gravelFilter.connect(this.gravelGain);
    this.gravelGain.connect(this.fxBus);
    grNoise.start();
    this.loopSources.push(grNoise);

    this.applyProfile(this.designId);
  }

  private soundType: EngineSoundType = 'hyper';

  public setEngineProfile(designId: BrandDesignId, soundType: EngineSoundType = 'jdm'): void {
    if (this.designId === designId && this.soundType === soundType) return;
    this.soundType = soundType;
    this.applyProfile(designId, soundType);
  }

  private applyProfile(designId: BrandDesignId, soundType?: EngineSoundType): void {
    this.designId = designId;
    const st = soundType || this.soundType;
    const p = st === 'electric' ? ELECTRIC_PROFILE : ENGINE_PROFILES[designId] || ENGINE_PROFILES.supra;
    this.profile = p;

    // Build custom periodic combustion waveform from harmonic bank
    const real = new Float32Array(p.harmonics.length + 1);
    const imag = new Float32Array(p.harmonics.length + 1);
    real[0] = 0;
    imag[0] = 0;
    for (let i = 0; i < p.harmonics.length; i++) {
      // Slight phase twist for asymmetric sharp exhaust pressure pulse
      real[i + 1] = p.harmonics[i] * 0.42;
      imag[i + 1] = p.harmonics[i] * 0.9;
    }
    const wave = this.ctx.createPeriodicWave(real, imag, { disableNormalization: false });
    this.oscPrimary.setPeriodicWave(wave);
    this.oscHarmonic.setPeriodicWave(wave);

    this.shaper.curve = makeAsymmetricDriveCurve(p.drive);
    this.subGain.gain.value = p.subGain * 0.42;
    this.chestFilter.frequency.value = p.chestFreq;
    this.barkFilter.frequency.value = p.barkFreq;
    this.barkFilter.Q.value = p.barkQ;
    this.raspFilter.frequency.value = p.raspFreq;
    this.raspGain.gain.value = p.raspGain;
  }

  public start(): void {
    if (this.started) return;
    this.oscPrimary.start();
    this.oscHarmonic.start();
    this.oscSub.start();
    this.oscLope.start();
    this.turboOsc.start();
    this.started = true;
    this.lastTickTime = this.ctx.currentTime;
  }

  public dispose(): void {
    const stop = (node: AudioScheduledSourceNode) => {
      try {
        node.stop();
      } catch {
        // Never started / already stopped.
      }
      try {
        node.disconnect();
      } catch {
        // Already disconnected.
      }
    };
    if (this.started) {
      stop(this.oscPrimary);
      stop(this.oscHarmonic);
      stop(this.oscSub);
      stop(this.oscLope);
      stop(this.turboOsc);
    }
    for (const src of this.loopSources) stop(src);
    this.loopSources = [];
    try {
      this.engineMaster.disconnect();
    } catch {
      // Already disconnected.
    }
    this.started = false;
  }

  public update(
    rpm: number,
    maxRpm: number,
    throttle: number,
    tireSlip: number,
    speedKmh: number,
    active: boolean,
    opts?: { offRoad?: boolean; onDirt?: boolean; insideCabin?: boolean; garageMode?: boolean; nitroActive?: boolean }
  ): void {
    if (!this.started) return;
    const now = this.ctx.currentTime;
    const dt = Math.min(0.1, Math.max(0.001, now - this.lastTickTime));
    this.lastTickTime = now;

    if (this.bovCooldown > 0) this.bovCooldown -= dt;
    if (this.crackleTimer > 0) this.crackleTimer -= dt;

    if (!active) {
      this.engineMaster.gain.setTargetAtTime(0, now, 0.08);
      this.turboGain.gain.setTargetAtTime(0, now, 0.08);
      this.turboAirGain.gain.setTargetAtTime(0, now, 0.08);
      this.screechLowGain.gain.setTargetAtTime(0, now, 0.06);
      this.screechHighGain.gain.setTargetAtTime(0, now, 0.06);
      this.gravelGain.gain.setTargetAtTime(0, now, 0.08);
      this.turboBoost = 0;
      this.prevThrottle = 0;
      return;
    }

    const p = this.profile;
    const rpmNorm = Math.max(0, Math.min(1.15, rpm / Math.max(1000, maxRpm)));
    this.rpmNormSmoothed += (rpmNorm - this.rpmNormSmoothed) * Math.min(1, dt * 16);
    const nitroOn = Boolean(opts?.nitroActive);

    if (p.isElectric) {
      // Authentic dual-stage EV electric motor stator hum + rising inverter whine!
      const speedNorm = Math.min(1, speedKmh / 260);
      const baseEvHz = 110 + speedNorm * 680 + throttle * 95;
      this.oscPrimary.frequency.setTargetAtTime(baseEvHz, now, 0.03);
      this.oscHarmonic.frequency.setTargetAtTime(baseEvHz * 3.01, now, 0.03);
      this.oscSub.frequency.setTargetAtTime(55 + speedNorm * 140, now, 0.04);
      this.lopeGain.gain.setTargetAtTime(0, now, 0.04);

      this.chestFilter.frequency.setTargetAtTime(220 + speedNorm * 520, now, 0.04);
      this.barkFilter.frequency.setTargetAtTime(1100 + speedNorm * 2200, now, 0.04);
      this.raspFilter.frequency.setTargetAtTime(2800 + speedNorm * 2600, now, 0.04);
      this.raspGain.gain.setTargetAtTime(0.18 + throttle * 0.25, now, 0.04);

      this.turboOsc.frequency.setTargetAtTime(1400 + speedNorm * 2800, now, 0.04);
      this.turboGain.gain.setTargetAtTime(0.015 + (speedNorm * 0.04 + throttle * 0.02), now, 0.04);
      this.turboAirFilter.frequency.setTargetAtTime(nitroOn ? 1100 : 2800, now, 0.06);
      this.turboAirGain.gain.setTargetAtTime(nitroOn ? 0.16 : 0, now, 0.05);
      this.exhaustAirGain.gain.setTargetAtTime(nitroOn ? 0.18 : 0.02 + speedNorm * 0.04, now, 0.04);

      const inside = Boolean(opts?.insideCabin);
      this.cabinFilter.frequency.setTargetAtTime(inside ? 2600 : 12000, now, 0.08);
      this.engineMaster.gain.setTargetAtTime((inside ? 0.11 : 0.16) + speedNorm * 0.1 + throttle * 0.08, now, 0.04);
    } else {
      // True cylinder firing frequency in Hz: (RPM / 60) * pulsesPerRev
      const firingHz = Math.max(20, (rpm / 60) * p.pulsesPerRev * 0.42);
      const jitter = Math.sin(now * 29) * 0.8 + Math.sin(now * 47) * 0.5;
      this.oscPrimary.frequency.setTargetAtTime(firingHz + jitter, now, 0.022);
      this.oscHarmonic.frequency.setTargetAtTime(firingHz * 2.008 - jitter * 0.6, now, 0.022);
      this.oscSub.frequency.setTargetAtTime(Math.max(18, firingHz * p.subRatio), now, 0.028);

      const lopeFreq = Math.max(6, Math.min(48, (rpm / 60) * 0.5));
      const lopeAmt = p.lopeDepth * Math.max(0.18, 1 - rpmNorm * 0.78);
      this.oscLope.frequency.setTargetAtTime(lopeFreq, now, 0.04);
      this.lopeGain.gain.setTargetAtTime(lopeAmt, now, 0.04);

      this.chestFilter.frequency.setTargetAtTime(p.chestFreq * (0.85 + rpmNorm * 0.9), now, 0.04);
      this.barkFilter.frequency.setTargetAtTime(p.barkFreq * (0.68 + rpmNorm * 1.15 + throttle * 0.25), now, 0.035);
      this.raspFilter.frequency.setTargetAtTime(p.raspFreq * (0.72 + rpmNorm * 0.85 + (nitroOn ? 0.25 : 0)), now, 0.035);
      this.raspGain.gain.setTargetAtTime(p.raspGain * (0.28 + throttle * 0.72 + (nitroOn ? 0.35 : 0)) * (0.4 + rpmNorm * 0.85), now, 0.035);

      this.exhaustAirFilter.frequency.setTargetAtTime(340 + rpmNorm * 1650 + throttle * 650 + (nitroOn ? 550 : 0), now, 0.04);
      this.exhaustAirGain.gain.setTargetAtTime(0.05 + throttle * 0.14 + rpmNorm * 0.08 + (nitroOn ? 0.18 : 0), now, 0.04);

      const inside = Boolean(opts?.insideCabin);
      this.cabinFilter.frequency.setTargetAtTime(inside ? 1750 : 13500, now, 0.08);
      this.reverbSend.gain.setTargetAtTime(inside ? 0.04 : opts?.garageMode ? 0.24 : 0.14, now, 0.08);

      const engVol = (inside ? 0.19 : 0.26) + throttle * 0.22 + rpmNorm * 0.14 + (nitroOn ? 0.08 : 0);
      this.engineMaster.gain.setTargetAtTime(engVol, now, 0.035);

      // Turbo boost + Nitro intake roar
      const targetBoost = p.turboLevel > 0 ? Math.max(0, (rpmNorm - 0.28) * (0.2 + throttle * 1.15) + (nitroOn ? 0.35 : 0)) : nitroOn ? 0.5 : 0;
      this.turboBoost += (targetBoost - this.turboBoost) * Math.min(1, dt * (targetBoost > this.turboBoost ? 3.2 : 6.0));
      const turboWhistleHz = 1150 + this.turboBoost * 2400 + rpmNorm * 1200;
      this.turboOsc.frequency.setTargetAtTime(turboWhistleHz, now, 0.05);
      this.turboGain.gain.setTargetAtTime(this.turboBoost * (p.turboLevel > 0 ? p.turboLevel : 0.4) * 0.032, now, 0.05);
      this.turboAirFilter.frequency.setTargetAtTime(nitroOn ? 1150 : 1600 + this.turboBoost * 2600, now, 0.06);
      this.turboAirGain.gain.setTargetAtTime(nitroOn ? 0.2 : this.turboBoost * p.turboLevel * throttle * 0.07, now, 0.05);

      const lifted = this.prevThrottle > 0.55 && throttle < 0.25;
      if (lifted) {
        if (this.turboBoost > 0.34 && p.turboLevel > 0.45 && this.bovCooldown <= 0) {
          this.playBlowOffFlutter(this.turboBoost * p.turboLevel);
          this.bovCooldown = 0.55;
        }
        if (rpmNorm > 0.48 && p.crackleLevel > 0.4 && this.crackleTimer <= 0) {
          const pops = 1 + Math.floor(Math.random() * 2 + p.crackleLevel * 0.8);
          for (let i = 0; i < pops; i++) {
            this.scheduleBackfirePop(0.03 + i * (0.065 + Math.random() * 0.075), 0.55 + Math.random() * 0.45);
          }
          this.crackleTimer = 0.42;
        }
      }
    }
    this.prevThrottle = throttle;

    // Dual-layer realistic tire screech
    const activeSlip = Math.max(0, tireSlip - 0.14);
    const scLow = Math.min(0.16, activeSlip * 0.21);
    const scHigh = Math.min(0.11, Math.max(0, tireSlip - 0.24) * 0.16);
    this.screechLowGain.gain.setTargetAtTime(scLow, now, 0.03);
    this.screechHighGain.gain.setTargetAtTime(scHigh, now, 0.03);
    this.screechLowFilter.frequency.setTargetAtTime(640 + tireSlip * 340, now, 0.04);
    this.screechHighFilter.frequency.setTargetAtTime(1600 + tireSlip * 680 + Math.sin(now * 23) * 45, now, 0.04);

    // Off-road gravel / dirt surface noise
    const onLoose = Boolean(opts?.offRoad || opts?.onDirt);
    const grVol = onLoose ? Math.min(0.18, (speedKmh / 140) * 0.16 + tireSlip * 0.08) : 0;
    this.gravelGain.gain.setTargetAtTime(grVol, now, 0.06);
    this.gravelFilter.frequency.setTargetAtTime(280 + speedKmh * 3.8, now, 0.06);
  }

  /**
   * Authentic turbocharger compressor surge flutter ("stututu-tutu") + air release!
   */
  public playBlowOffFlutter(intensity = 0.8): void {
    if (!this.started) return;
    const now = this.ctx.currentTime;
    const burstCount = this.designId === 'supra' || this.designId === 'rally' ? 4 : 2;
    const vol = Math.min(0.2, 0.08 + intensity * 0.1);

    for (let i = 0; i < burstCount; i++) {
      const t = now + i * 0.072;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3400 - i * 480, t);
      bp.Q.value = 3.2;
      const g = this.ctx.createGain();
      const peak = vol * Math.pow(0.68, i);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.014);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.068);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.fxBus);
      src.onended = () => {
        src.disconnect();
        bp.disconnect();
        g.disconnect();
      };
      src.start(t);
      src.stop(t + 0.075);
    }
  }

  private scheduleBackfirePop(delaySec: number, power = 0.8): void {
    const t = this.ctx.currentTime + delaySec;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    // Sharp mid-high crack
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(680 + Math.random() * 520, t);
    bp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.24 * power * Math.min(1.2, this.profile.crackleLevel), t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.fxBus);
    src.onended = () => {
      src.disconnect();
      bp.disconnect();
      g.disconnect();
    };
    src.start(t);
    src.stop(t + 0.095);

    // Exhaust pressure chest thump
    const thump = this.ctx.createOscillator();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(165 + Math.random() * 40, t);
    thump.frequency.exponentialRampToValueAtTime(48, t + 0.075);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.16 * power, t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    thump.connect(tg);
    tg.connect(this.fxBus);
    thump.onended = () => {
      thump.disconnect();
      tg.disconnect();
    };
    thump.start(t);
    thump.stop(t + 0.085);
  }

  public playShiftPop(): void {
    if (!this.started) return;
    // Quick ignition-cut dip + exhaust bang + turbo chirp!
    const now = this.ctx.currentTime;
    this.engineMaster.gain.setValueAtTime(this.engineMaster.gain.value * 0.22, now);
    this.engineMaster.gain.setTargetAtTime(0.32, now + 0.055, 0.03);
    this.scheduleBackfirePop(0.012, 1.0);
    if (this.profile.turboLevel > 0.45 && this.turboBoost > 0.25) {
      this.playBlowOffFlutter(this.turboBoost * 0.9);
    }
  }

  public playCollision(intensity: number): void {
    if (!this.started || intensity < 1.2) return;
    const now = this.ctx.currentTime;
    const norm = Math.min(1, intensity / 18);

    // 1. Sub-bass structural chassis impact thump
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(118 + norm * 30, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.24);
    const subG = this.ctx.createGain();
    subG.gain.setValueAtTime(0.18 + norm * 0.34, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    sub.connect(subG);
    subG.connect(this.fxBus);
    sub.start(now);
    sub.stop(now + 0.28);

    // 2. Metallic sheet-metal crunch noise
    const crunch = this.ctx.createBufferSource();
    crunch.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, now);
    bp.frequency.exponentialRampToValueAtTime(340, now + 0.22);
    bp.Q.value = 1.1;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.14 + norm * 0.32, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    crunch.connect(bp);
    bp.connect(cg);
    cg.connect(this.fxBus);
    crunch.start(now);
    crunch.stop(now + 0.25);

    // 3. High debris / glass scrape burst on harder hits
    if (norm > 0.35) {
      const debris = this.ctx.createBufferSource();
      debris.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 3200;
      const dg = this.ctx.createGain();
      dg.gain.setValueAtTime(norm * 0.14, now + 0.015);
      dg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      debris.connect(hp);
      hp.connect(dg);
      dg.connect(this.fxBus);
      debris.start(now + 0.015);
      debris.stop(now + 0.18);
    }
  }

  public playChime(pitch = 660): void {
    if (!this.started) return;
    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(pitch, now);
    osc2.frequency.setValueAtTime(pitch * 1.5, now);
    osc1.frequency.exponentialRampToValueAtTime(pitch * 1.02, now + 0.18);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.1, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc1.connect(g);
    osc2.connect(g);
    g.connect(this.fxBus);
    osc2.onended = () => {
      osc1.disconnect();
      osc2.disconnect();
      g.disconnect();
    };
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.3);
    osc2.stop(now + 0.3);
  }
}
