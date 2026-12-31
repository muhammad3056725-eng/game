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
    this.settings = { ...initial };
  }

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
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
      this.unlocked = true;
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Ignore audio failures gracefully
    }
  }

  public setEngineProfile(designId: BrandDesignId, soundType: EngineSoundType = 'hyper'): void {
    this.pendingProfile = designId;
    this.pendingSoundType = soundType;
    this.vehicleAudio?.setEngineProfile(designId, soundType);
  }

  public applySettings(settings: AudioSettings): void {
    this.settings = { ...settings };
    if (!this.ctx || !this.masterGain || !this.engineGain || !this.fxGain || !this.musicGain || !this.envGain) {
      return;
    }
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(settings.master, now, 0.04);
    this.engineGain.gain.setTargetAtTime(settings.engine, now, 0.04);
    this.fxGain.gain.setTargetAtTime(settings.effects, now, 0.04);
    this.musicGain.gain.setTargetAtTime(settings.music, now, 0.04);
    this.envGain.gain.setTargetAtTime(settings.environment, now, 0.04);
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
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
