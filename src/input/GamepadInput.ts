export interface GamepadSample {
  connected: boolean;
  steer: number;
  throttle: number;
  brake: number;
  handbrake: boolean;
}

export class GamepadInput {
  public poll(): GamepadSample {
    const none: GamepadSample = {
      connected: false,
      steer: 0,
      throttle: 0,
      brake: 0,
      handbrake: false,
    };
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return none;
    const pads = navigator.getGamepads();
    const gp = pads.find((p) => p && p.connected);
    if (!gp) return none;

    const rawSteer = gp.axes[0] || 0;
    const steer = Math.abs(rawSteer) < 0.08 ? 0 : -rawSteer;
    const throttle = gp.buttons[7]?.value || 0;
    const brake = gp.buttons[6]?.value || 0;
    const handbrake = Boolean(gp.buttons[0]?.pressed || gp.buttons[1]?.pressed);
    return { connected: true, steer, throttle, brake, handbrake };
  }
}
