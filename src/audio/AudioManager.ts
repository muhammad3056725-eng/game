import { AudioSettings } from '../game/types';
import { BrandDesignId, EngineSoundType } from '../vehicles/VehicleConfig';
import { EnvironmentAudio } from './EnvironmentAudio';
import { VehicleAudio } from './VehicleAudio';

export class AudioManager {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private fxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private envGain: GainNode | null = null;
  private vehicleAudio: VehicleAudio | null = null;
  private envAudio: EnvironmentAudio | null = null;
  private settings: AudioSettings;
  private pendingProfile: BrandDesignId = 'hyper';
  private pendingSoundType: EngineSoundType = 'hyper';
  public unlocked = false;

  constructor(initial: AudioSettings) {
    this.settings = AudioManager.sanitize(initial);
  }

  private static sanitize(s: AudioSettings): AudioSettings {
    const clamp01 = (v: number | undefined, fallback: number) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;
    return {
      master: clamp01(s?.master, 0.75),
      engine: clamp01(s?.engine, 0.85),
      effects: clamp01(s?.effects, 0.8),
      music: clamp01(s?.music, 0.5),
      environment: clamp01(s?.environment, 0.65),
    };
  }

  public unlock(): void {
    // A context already exists (possibly suspended/interrupted by the OS):
    // resume that one instead of leaking a second AudioContext + node graph.
    if (this.ctx && this.ctx.state !== 'closed') {
      if (this.ctx.state !== 'running') {
        void this.ctx
          .resume()
          .then(() => {
            this.unlocked = this.ctx?.state === 'running';
          })
          .catch(() => {
            this.unlocked = false;
          });
      } else {
        this.unlocked = true;
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      // Master dynamics compressor keeps layered combustion, turbo, screech & crashes punchy without clipping
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4.5;
      this.compressor.attack.value = 0.008;
      this.compressor.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.engineGain = this.ctx.createGain();
      this.fxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.envGain = this.ctx.createGain();

      this.engineGain.connect(this.compressor);
      this.fxGain.connect(this.compressor);
      this.musicGain.connect(this.compressor);
      this.envGain.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.vehicleAudio = new VehicleAudio(this.ctx, this.engineGain, this.fxGain);
      this.vehicleAudio.setEngineProfile(this.pendingProfile, this.pendingSoundType);
      this.vehicleAudio.start();
      this.envAudio = new EnvironmentAudio(this.ctx, this.envGain);
      this.applySettings(this.settings);
      this.unlocked = this.ctx.state === 'running';
      if (this.ctx.state !== 'running') {
        void this.ctx
          .resume()
          .then(() => {
            this.unlocked = this.ctx?.state === 'running';
          })
          .catch(() => {
            this.unlocked = false;
          });
      }
    } catch {
      // Partial construction must not leak a half-built context that the
      // next unlock() would either reuse broken or duplicate.
      this.dispose();
    }
  }

  public setEngineProfile(designId: BrandDesignId, soundType: EngineSoundType = 'hyper'): void {
    this.pendingProfile = designId;
    this.pendingSoundType = soundType;
    this.vehicleAudio?.setEngineProfile(designId, soundType);
  }

  public applySettings(settings: AudioSettings): void {
    // Clamp: a corrupted/legacy save must not push NaN/>1 gains into the graph.
    this.settings = AudioManager.sanitize(settings);
    if (!this.ctx || !this.masterGain || !this.engineGain || !this.fxGain || !this.musicGain || !this.envGain) {
      return;
    }
    const s = this.settings;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(s.master, now, 0.04);
    this.engineGain.gain.setTargetAtTime(s.engine, now, 0.04);
    this.fxGain.gain.setTargetAtTime(s.effects, now, 0.04);
    this.musicGain.gain.setTargetAtTime(s.music, now, 0.04);
    this.envGain.gain.setTargetAtTime(s.environment, now, 0.04);
  }

  public update(
    rpm: number,
    maxRpm: number,
    throttle: number,
    tireSlip: number,
    speedKmh: number,
    rainIntensity: number,
    drivingActive: boolean,
    opts?: { offRoad?: boolean; onDirt?: boolean; insideCabin?: boolean; garageMode?: boolean; nitroActive?: boolean }
  ): void {
    if (!this.unlocked) return;
    this.vehicleAudio?.update(rpm, maxRpm, throttle, tireSlip, speedKmh, drivingActive, opts);
    this.envAudio?.update(speedKmh, rainIntensity, drivingActive && !opts?.garageMode);
  }

  public playShift(): void {
    this.vehicleAudio?.playShiftPop();
  }

  public playBlowOff(intensity = 0.8): void {
    this.vehicleAudio?.playBlowOffFlutter(intensity);
  }

  public playCollision(intensity: number): void {
    this.vehicleAudio?.playCollision(intensity);
  }

  public playCheckpoint(isFinish = false): void {
    this.vehicleAudio?.playChime(isFinish ? 880 : 620);
  }

  public playCountdown(go: boolean): void {
    this.vehicleAudio?.playChime(go ? 920 : 440);
  }

  public dispose(): void {
    this.unlocked = false;
    this.vehicleAudio?.dispose();
    this.vehicleAudio = null;
    this.envAudio?.dispose();
    this.envAudio = null;
    for (const node of [
      this.engineGain,
      this.fxGain,
      this.musicGain,
      this.envGain,
      this.compressor,
      this.masterGain,
    ]) {
      try {
        node?.disconnect();
      } catch {
        // Already disconnected.
      }
    }
    this.compressor = null;
    this.masterGain = null;
    this.engineGain = null;
    this.fxGain = null;
    this.musicGain = null;
    this.envGain = null;
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => undefined);
    }
    this.ctx = null;
  }
}
