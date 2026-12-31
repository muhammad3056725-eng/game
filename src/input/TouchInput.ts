export class TouchInput {
  public left = false;
  public right = false;
  public throttle = false;
  public brake = false;
  public handbrake = false;
  public nitro = false;
  public shiftUpQueued = false;
  public shiftDownQueued = false;

  public reset(): void {
    this.left = false;
    this.right = false;
    this.throttle = false;
    this.brake = false;
    this.handbrake = false;
    this.nitro = false;
  }
}
