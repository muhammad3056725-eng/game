export class EnvironmentAudio {
  private ctx: AudioContext;
  private windLowGain: GainNode;
  private windLowFilter: BiquadFilterNode;
  private windHighGain: GainNode;
  private windHighFilter: BiquadFilterNode;
  private rainGain: GainNode;
  private sources: AudioBufferSourceNode[] = [];

  constructor(ctx: AudioContext, envBus: GainNode) {
    this.ctx = ctx;

    const bufferSize = ctx.sampleRate * 2;
    const brownBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const whiteBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const bd = brownBuf.getChannelData(0);
    const wd = whiteBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      wd[i] = white;
      last = (last + 0.025 * white) / 1.025;
      bd[i] = last * 3.1;
    }

    // Low aerodynamic buffeting rumble
    const windLow = ctx.createBufferSource();
    windLow.buffer = brownBuf;
    windLow.loop = true;
    this.windLowFilter = ctx.createBiquadFilter();
    this.windLowFilter.type = 'lowpass';
    this.windLowFilter.frequency.value = 180;
    this.windLowGain = ctx.createGain();
    this.windLowGain.gain.value = 0;
    windLow.connect(this.windLowFilter);
    this.windLowFilter.connect(this.windLowGain);
    this.windLowGain.connect(envBus);
    windLow.start();
    this.sources.push(windLow);

    // High A-pillar / mirror whistle rush at fast speeds
    const windHigh = ctx.createBufferSource();
    windHigh.buffer = whiteBuf;
    windHigh.loop = true;
    this.windHighFilter = ctx.createBiquadFilter();
    this.windHighFilter.type = 'bandpass';
    this.windHighFilter.frequency.value = 780;
    this.windHighFilter.Q.value = 1.8;
    this.windHighGain = ctx.createGain();
    this.windHighGain.gain.value = 0;
    windHigh.connect(this.windHighFilter);
    this.windHighFilter.connect(this.windHighGain);
    this.windHighGain.connect(envBus);
    windHigh.start();
    this.sources.push(windHigh);

    // Crisp rain noise
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = whiteBuf;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 2600;
    rainFilter.Q.value = 0.55;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(envBus);
    rainSrc.start();
    this.sources.push(rainSrc);
  }

  public dispose(): void {
    for (const src of this.sources) {
      try {
        src.stop();
      } catch {
        // Already stopped.
      }
      try {
        src.disconnect();
      } catch {
        // Already disconnected.
      }
    }
    this.sources = [];
    for (const node of [this.windLowGain, this.windHighGain, this.rainGain]) {
      try {
        node.disconnect();
      } catch {
        // Already disconnected.
      }
    }
  }

  public update(speedKmh: number, rainIntensity: number, active: boolean): void {
    const now = this.ctx.currentTime;
    if (!active) {
      this.windLowGain.gain.setTargetAtTime(0.01, now, 0.2);
      this.windHighGain.gain.setTargetAtTime(0, now, 0.2);
      this.rainGain.gain.setTargetAtTime(rainIntensity * 0.035, now, 0.2);
      return;
    }
    const speedRatio = Math.min(1, speedKmh / 280);
    this.windLowGain.gain.setTargetAtTime(speedRatio * 0.14, now, 0.08);
    this.windLowFilter.frequency.setTargetAtTime(140 + speedRatio * 260, now, 0.1);
    this.windHighGain.gain.setTargetAtTime(Math.max(0, speedRatio - 0.18) * 0.055, now, 0.08);
    this.windHighFilter.frequency.setTargetAtTime(640 + speedRatio * 1250, now, 0.1);
    this.rainGain.gain.setTargetAtTime(rainIntensity * 0.09, now, 0.16);
  }
}
