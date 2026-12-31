export class VehicleAudio {
  private ctx: AudioContext;
  private output: GainNode;
  private fxOutput: GainNode;
  private oscMain: OscillatorNode;
  private oscSub: OscillatorNode;
  private oscTurbo: OscillatorNode;
  private engineFilter: BiquadFilterNode;
  private engineGain: GainNode;
  private turboGain: GainNode;
  private screechGain: GainNode;
  private screechFilter: BiquadFilterNode;
  private started = false;

  constructor(ctx: AudioContext, engineBus: GainNode, fxBus: GainNode) {
    this.ctx = ctx;
    this.output = engineBus;
    this.fxOutput = fxBus;

    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 340;
    this.engineFilter.Q.value = 3.2;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;

    this.oscMain = ctx.createOscillator();
    this.oscMain.type = 'sawtooth';
    this.oscMain.frequency.value = 55;

    this.oscSub = ctx.createOscillator();
    this.oscSub.type = 'triangle';
    this.oscSub.frequency.value = 27.5;

    this.oscTurbo = ctx.createOscillator();
    this.oscTurbo.type = 'sine';
    this.oscTurbo.frequency.value = 950;
    this.turboGain = ctx.createGain();
    this.turboGain.gain.value = 0.0;

    this.oscMain.connect(this.engineFilter);
    this.oscSub.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.output);

    this.oscTurbo.connect(this.turboGain);
    this.turboGain.connect(this.output);

    // Tire screech white noise through bandpass
    const bufferSize = ctx.sampleRate * 1.5;
    const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    noise.loop = true;

    this.screechFilter = ctx.createBiquadFilter();
    this.screechFilter.type = 'bandpass';
    this.screechFilter.frequency.value = 1400;
    this.screechFilter.Q.value = 6.5;

    this.screechGain = ctx.createGain();
    this.screechGain.gain.value = 0;

    noise.connect(this.screechFilter);
    this.screechFilter.connect(this.screechGain);
    this.screechGain.connect(this.fxOutput);
    noise.start();
  }

  public start(): void {
    if (this.started) return;
    this.oscMain.start();
    this.oscSub.start();
    this.oscTurbo.start();
    this.started = true;
  }

  public update(rpm: number, maxRpm: number, throttle: number, tireSlip: number, active: boolean): void {
    if (!this.started) return;
    const now = this.ctx.currentTime;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.turboGain.gain.setTargetAtTime(0, now, 0.08);
      this.screechGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }

    const rpmNorm = Math.max(0, Math.min(1.2, rpm / Math.max(1000, maxRpm)));
    const baseFreq = 42 + rpmNorm * 145;
    this.oscMain.frequency.setTargetAtTime(baseFreq, now, 0.04);
    this.oscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.04);

    const cutoff = 220 + rpmNorm * 980 + throttle * 520;
    this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.05);

    const engVol = 0.08 + throttle * 0.14 + rpmNorm * 0.08;
    this.engineGain.gain.setTargetAtTime(engVol, now, 0.05);

    // Subtle turbo spool whine above mid RPM
    const turboFreq = 820 + rpmNorm * 1650;
    const turboVol = Math.max(0, (rpmNorm - 0.42) * throttle * 0.045);
    this.oscTurbo.frequency.setTargetAtTime(turboFreq, now, 0.08);
    this.turboGain.gain.setTargetAtTime(turboVol, now, 0.08);

    // Tire screech
    const scVol = tireSlip > 0.15 ? Math.min(0.16, (tireSlip - 0.15) * 0.18) : 0;
    this.screechGain.gain.setTargetAtTime(scVol, now, 0.04);
    this.screechFilter.frequency.setTargetAtTime(1150 + tireSlip * 520, now, 0.05);
  }

  public playShiftPop(): void {
    if (!this.started) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.08);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.fxOutput);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playCollision(intensity: number): void {
    if (!this.started || intensity < 1.2) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.32, intensity * 0.025);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.18);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.fxOutput);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playChime(pitch = 660): void {
    if (!this.started) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.25, now + 0.14);
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g);
    g.connect(this.fxOutput);
    osc.start(now);
    osc.stop(now + 0.28);
  }
}
