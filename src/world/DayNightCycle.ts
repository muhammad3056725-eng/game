import { TIME_OF_DAY_PRESETS, TimeOfDayConfig } from '../game/GameConfig';
import { TimeOfDayPreset } from '../game/types';

export class DayNightCycle {
  public preset: TimeOfDayPreset = 'goldenHour';
  public dynamicEnabled = false;
  public currentHour = 17.5;
  private lastAppliedPreset: TimeOfDayPreset;

  constructor(preset: TimeOfDayPreset, dynamicEnabled: boolean) {
    this.preset = preset;
    this.lastAppliedPreset = preset;
    this.dynamicEnabled = dynamicEnabled;
    this.currentHour = TIME_OF_DAY_PRESETS[preset].hour;
  }

  public setPreset(preset: TimeOfDayPreset): void {
    // applyAllSettings() re-applies every setting on any change (audio
    // slider, quality, ...). Re-applying the configured preset must not
    // reset the clock, or the dynamic cycle jumps back to the start hour
    // whenever an unrelated setting changes. Only a genuinely new pick
    // (different from the last one applied) moves the clock.
    if (preset === this.lastAppliedPreset) return;
    this.lastAppliedPreset = preset;
    this.preset = preset;
    this.currentHour = TIME_OF_DAY_PRESETS[preset].hour;
  }

  public update(dt: number): TimeOfDayConfig {
    if (this.dynamicEnabled) {
      // Full day in ~8 minutes
      this.currentHour = (this.currentHour + dt * 0.05) % 24;
      if (this.currentHour >= 5 && this.currentHour < 10) this.preset = 'morning';
      else if (this.currentHour >= 10 && this.currentHour < 16) this.preset = 'afternoon';
      else if (this.currentHour >= 16 && this.currentHour < 18.3) this.preset = 'goldenHour';
      else if (this.currentHour >= 18.3 && this.currentHour < 20.5) this.preset = 'sunset';
      else this.preset = 'night';
    }
    return TIME_OF_DAY_PRESETS[this.preset];
  }

  public getTimeLabel(): string {
    const h = Math.floor(this.currentHour) % 24;
    const m = Math.floor((this.currentHour - Math.floor(this.currentHour)) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
}
