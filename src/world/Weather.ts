import { WEATHER_PRESETS, WeatherConfig } from '../game/GameConfig';
import { WeatherType } from '../game/types';
import { lerp } from '../utils/MathUtils';

export class WeatherSystem {
  public currentType: WeatherType = 'clear';
  public gripMultiplier = 1.0;
  public roadWetness = 0.0;
  public rainIntensity = 0.0;
  public fogMultiplier = 1.0;
  public sunDimming = 1.0;
  public sprayAmount = 0.0;

  constructor(initial: WeatherType) {
    this.setWeatherImmediate(initial);
  }

  public setWeatherImmediate(type: WeatherType): void {
    this.currentType = type;
    const cfg = WEATHER_PRESETS[type];
    this.gripMultiplier = cfg.gripMultiplier;
    this.roadWetness = cfg.roadWetness;
    this.rainIntensity = cfg.rainIntensity;
    this.fogMultiplier = cfg.fogMultiplier;
    this.sunDimming = cfg.sunDimming;
    this.sprayAmount = cfg.sprayAmount;
  }

  public setWeather(type: WeatherType): void {
    this.currentType = type;
  }

  public update(dt: number): WeatherConfig {
    const target = WEATHER_PRESETS[this.currentType];
    const safeDt = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    const k = Math.min(1, safeDt * 1.4);
    this.gripMultiplier = lerp(this.gripMultiplier, target.gripMultiplier, k);
    this.roadWetness = lerp(this.roadWetness, target.roadWetness, k);
    this.rainIntensity = lerp(this.rainIntensity, target.rainIntensity, k);
    this.fogMultiplier = lerp(this.fogMultiplier, target.fogMultiplier, k);
    this.sunDimming = lerp(this.sunDimming, target.sunDimming, k);
    this.sprayAmount = lerp(this.sprayAmount, target.sprayAmount, k);
    return {
      label: target.label,
      gripMultiplier: this.gripMultiplier,
      roadWetness: this.roadWetness,
      rainIntensity: this.rainIntensity,
      fogMultiplier: this.fogMultiplier,
      sunDimming: this.sunDimming,
      sprayAmount: this.sprayAmount,
    };
  }
}
