export interface RenderStats {
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
}

export class PerformanceMonitor {
  private frames = 0;
  private accumTime = 0;
  public fps = 60;
  public frameTimeMs = 16.6;
  public physicsTimeMs = 0;
  public drawCalls = 0;
  public triangles = 0;
  public geometries = 0;
  public textures = 0;
  public jsHeapMb: number | null = null;
  private physStart = 0;

  beginPhysics(): void {
    this.physStart = performance.now();
  }

  endPhysics(): void {
    const elapsed = performance.now() - this.physStart;
    this.physicsTimeMs = this.physicsTimeMs * 0.85 + elapsed * 0.15;
  }

  tickFrame(dtSeconds: number, stats: RenderStats): void {
    this.frames++;
    this.accumTime += dtSeconds;
    this.frameTimeMs = this.frameTimeMs * 0.9 + dtSeconds * 1000 * 0.1;
    this.drawCalls = stats.drawCalls;
    this.triangles = stats.triangles;
    this.geometries = stats.geometries;
    this.textures = stats.textures;
    if (this.accumTime >= 0.5) {
      this.fps = Math.round(this.frames / this.accumTime);
      this.frames = 0;
      this.accumTime = 0;
      const mem = (performance as { memory?: { usedJSHeapSize: number } }).memory;
      this.jsHeapMb = mem ? Math.round((mem.usedJSHeapSize / (1024 * 1024)) * 10) / 10 : null;
    }
  }
}
