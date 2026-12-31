import { DamageState } from '../game/types';

export class VehicleDamage {
  public state: DamageState = {
    frontBumper: 0,
    rearBumper: 0,
    doors: 0,
    hood: 0,
    trunk: 0,
    headlights: 0,
    windows: 0,
  };

  public applyImpact(localX: number, localZ: number, intensity: number): void {
    // NaN intensity would slip past the amount check and poison damage state.
    if (!Number.isFinite(localX) || !Number.isFinite(localZ) || !Number.isFinite(intensity)) return;
    const amount = Math.min(0.45, Math.max(0, intensity) * 0.032);
    if (amount < 0.03) return;

    if (localZ > 0.45) {
      this.state.frontBumper = Math.min(1, this.state.frontBumper + amount * 1.15);
      this.state.hood = Math.min(1, this.state.hood + amount * 0.55);
      this.state.headlights = Math.min(1, this.state.headlights + amount * 0.7);
    } else if (localZ < -0.45) {
      this.state.rearBumper = Math.min(1, this.state.rearBumper + amount * 1.1);
      this.state.trunk = Math.min(1, this.state.trunk + amount * 0.5);
    } else if (Math.abs(localX) > 0.25) {
      this.state.doors = Math.min(1, this.state.doors + amount);
      this.state.windows = Math.min(1, this.state.windows + amount * 0.35);
    }
  }

  public getAverageDamage(): number {
    const s = this.state;
    return (
      (s.frontBumper +
        s.rearBumper +
        s.doors +
        s.hood +
        s.trunk +
        s.headlights +
        s.windows) /
      7
    );
  }

  public repair(): void {
    this.state.frontBumper = 0;
    this.state.rearBumper = 0;
    this.state.doors = 0;
    this.state.hood = 0;
    this.state.trunk = 0;
    this.state.headlights = 0;
    this.state.windows = 0;
  }
}
