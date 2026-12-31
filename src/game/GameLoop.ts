import { FIXED_PHYSICS_DT, MAX_PHYSICS_STEPS } from './GameConfig';

export interface GameLoopCallbacks {
  onFixedStep: (dt: number) => void;
  onRender: (frameDt: number, alpha: number) => void;
}

export class GameLoop {
  private running = false;
  private rafId = 0;
  private timerId = 0;
  private lastTime = 0;
  private accumulator = 0;
  private readonly callbacks: GameLoopCallbacks;
  private readonly isSoftwareGl: boolean;
  private readonly getGlContext: () => WebGL2RenderingContext | WebGLRenderingContext;
  private maxSteps = MAX_PHYSICS_STEPS;

  constructor(
    callbacks: GameLoopCallbacks,
    isSoftwareGl: boolean,
    getGlContext: () => WebGL2RenderingContext | WebGLRenderingContext
  ) {
    this.callbacks = callbacks;
    this.isSoftwareGl = isSoftwareGl;
    this.getGlContext = getGlContext;
  }

  public setMaxSteps(n: number): void {
    this.maxSteps = Math.max(1, Math.min(MAX_PHYSICS_STEPS, Math.floor(n) || 1));
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.accumulator = 0;
    this.scheduleNext(false);
  }

  public stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    clearTimeout(this.timerId);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.getGlContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.timerId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (!this.running) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.timerId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.timerId = window.setTimeout(cb, 80);
      }
    };
    this.timerId = window.setTimeout(poll, 5);
  }

  private scheduleNext(afterRender: boolean): void {
    if (!this.running) return;
    if (this.isSoftwareGl && afterRender) {
      this.afterDraw(this.tick);
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (!this.running) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const frameDt = Math.min(0.1, Math.max(0.001, rawDt));

    this.accumulator += frameDt;
    let steps = 0;
    while (this.accumulator >= FIXED_PHYSICS_DT && steps < this.maxSteps) {
      this.callbacks.onFixedStep(FIXED_PHYSICS_DT);
      this.accumulator -= FIXED_PHYSICS_DT;
      steps++;
    }
    if (this.accumulator >= FIXED_PHYSICS_DT) this.accumulator = FIXED_PHYSICS_DT * 0.999;
    const alpha = Math.min(1, Math.max(0, this.accumulator / FIXED_PHYSICS_DT));

    this.callbacks.onRender(frameDt, alpha);
    this.scheduleNext(true);
  };
}
