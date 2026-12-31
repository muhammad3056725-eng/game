import { TIME_OF_DAY_PRESETS, TimeOfDayConfig } from '../game/GameConfig';
import { TimeOfDayPreset } from '../game/types';

export class DayNightCycle {
  public preset: TimeOfDayPreset = 'goldenHour';
  public dynamicEnabled = false;
  public currentHour = 17.5;

  constructor(preset: TimeOfDayPreset, dynamicEnabled: boolean) {
    this.preset = preset;
    this.dynamicEnabled = dynamicEnabled;
    this.currentHour = TIME_OF_DAY_PRESETS[preset].hour;
  }

  public setPreset(preset: TimeOfDayPreset): void {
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
