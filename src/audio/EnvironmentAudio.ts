export class EnvironmentAudio {
  private ctx: AudioContext;
  private windGain: GainNode;
  private windFilter: BiquadFilterNode;
  private rainGain: GainNode;

  constructor(ctx: AudioContext, envBus: GainNode) {
    this.ctx = ctx;

    const bufferSize = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.0;
    }

    const windSrc = ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 320;
    this.windFilter.Q.value = 1.2;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(envBus);
    windSrc.start();

    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = buf;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'highpass';
    rainFilter.frequency.value = 1100;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(envBus);
    rainSrc.start();
  }

  public update(speedKmh: number, rainIntensity: number, active: boolean): void {
    const now = this.ctx.currentTime;
    if (!active) {
      this.windGain.gain.setTargetAtTime(0.015, now, 0.2);
      this.rainGain.gain.setTargetAtTime(rainIntensity * 0.04, now, 0.2);
      return;
    }
    const windLevel = Math.min(0.18, (speedKmh / 240) * 0.16);
    this.windGain.gain.setTargetAtTime(windLevel, now, 0.1);
    this.windFilter.frequency.setTargetAtTime(280 + speedKmh * 4.5, now, 0.12);
    this.rainGain.gain.setTargetAtTime(rainIntensity * 0.14, now, 0.18);
  }
}
