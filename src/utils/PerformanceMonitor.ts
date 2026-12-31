export class PerformanceMonitor {
  private frames = 0;
  private accumTime = 0;
  public fps = 60;
  public frameTimeMs = 16.6;
  public physicsTimeMs = 0;
  public drawCalls = 0;
  private physStart = 0;

  beginPhysics(): void {
    this.physStart = performance.now();
  }

  endPhysics(): void {
    const elapsed = performance.now() - this.physStart;
    this.physicsTimeMs = this.physicsTimeMs * 0.85 + elapsed * 0.15;
  }

  tickFrame(dtSeconds: number, drawCalls: number): void {
    this.frames++;
    this.accumTime += dtSeconds;
    this.frameTimeMs = this.frameTimeMs * 0.9 + dtSeconds * 1000 * 0.1;
    this.drawCalls = drawCalls;
    if (this.accumTime >= 0.5) {
      this.fps = Math.round(this.frames / this.accumTime);
      this.frames = 0;
      this.accumTime = 0;
    }
  }
}
