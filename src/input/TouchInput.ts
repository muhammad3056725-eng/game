type TouchControl = 'left' | 'right' | 'throttle' | 'brake' | 'handbrake' | 'nitro';

/**
 * Touch button state with multitouch reference counting.
 *
 * The UI binds each button with plain boolean assignment
 * (`touch.throttle = true/false`) from pointer events. With a plain boolean,
 * a second finger touching GAS and lifting turned the throttle off while the
 * first finger was still holding it. Counting presses fixes that: each
 * `= true` is a press, each `= false` a release, and the control stays on
 * until every press is released.
 *
 * One press can produce several release events in the same tick
 * (pointerup + lostpointercapture, pointerleave + pointercancel), so
 * releases within 60 ms of the previous one — with no press in between —
 * are coalesced into a single release.
 */
export class TouchInput {
  private counts: Record<TouchControl, number> = {
    left: 0, right: 0, throttle: 0, brake: 0, handbrake: 0, nitro: 0,
  };
  private lastReleaseAt: Record<TouchControl, number> = {
    left: -Infinity, right: -Infinity, throttle: -Infinity,
    brake: -Infinity, handbrake: -Infinity, nitro: -Infinity,
  };
  public shiftUpQueued = false;
  public shiftDownQueued = false;

  private set(control: TouchControl, active: boolean): void {
    if (active) {
      this.counts[control]++;
      this.lastReleaseAt[control] = -Infinity;
    } else {
      const now = Date.now();
      if (now - this.lastReleaseAt[control] < 60) return; // duplicate release event
      this.lastReleaseAt[control] = now;
      this.counts[control] = Math.max(0, this.counts[control] - 1);
    }
  }

  public get left(): boolean { return this.counts.left > 0; }
  public set left(v: boolean) { this.set('left', v); }
  public get right(): boolean { return this.counts.right > 0; }
  public set right(v: boolean) { this.set('right', v); }
  public get throttle(): boolean { return this.counts.throttle > 0; }
  public set throttle(v: boolean) { this.set('throttle', v); }
  public get brake(): boolean { return this.counts.brake > 0; }
  public set brake(v: boolean) { this.set('brake', v); }
  public get handbrake(): boolean { return this.counts.handbrake > 0; }
  public set handbrake(v: boolean) { this.set('handbrake', v); }
  public get nitro(): boolean { return this.counts.nitro > 0; }
  public set nitro(v: boolean) { this.set('nitro', v); }

  public reset(): void {
    (Object.keys(this.counts) as TouchControl[]).forEach((k) => {
      this.counts[k] = 0;
      this.lastReleaseAt[k] = -Infinity;
    });
    // A shift queued before blur/pause must not fire on resume.
    this.shiftUpQueued = false;
    this.shiftDownQueued = false;
  }
}
