export interface GamepadSample {
  connected: boolean;
  steer: number;
  throttle: number;
  brake: number;
  handbrake: boolean;
  nitro: boolean;
  shiftUp: boolean;
  shiftDown: boolean;
}

const NONE: GamepadSample = {
  connected: false,
  steer: 0,
  throttle: 0,
  brake: 0,
  handbrake: false,
  nitro: false,
  shiftUp: false,
  shiftDown: false,
};

function buttonValue(gp: Gamepad, index: number): number {
  const v = gp.buttons[index]?.value;
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v as number)) : 0;
}
function buttonPressed(gp: Gamepad, index: number): boolean {
  return Boolean(gp.buttons[index]?.pressed);
}

/**
 * Standard-mapping gamepad: left stick / D-pad steer, RT throttle, LT brake,
 * A/B handbrake, X nitro, RB/LB shift up/down (edge-triggered, since poll()
 * runs every physics step and a held bumper must shift only once).
 */
export class GamepadInput {
  private prevShiftUp = false;
  private prevShiftDown = false;

  public poll(): GamepadSample {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return NONE;
    const pads = navigator.getGamepads();
    const gp = pads ? Array.from(pads).find((p) => p && p.connected) : undefined;
    if (!gp) {
      this.prevShiftUp = false;
      this.prevShiftDown = false;
      return NONE;
    }

    const rawSteer = Number.isFinite(gp.axes[0]) ? gp.axes[0] : 0;
    const DEADZONE = 0.08;
    // Rescale past the deadzone so steering starts at 0, not a 0.08 jump.
    // Sign: stick right (+axis) must steer right (-1 in vehicle input).
    let steer =
      Math.abs(rawSteer) < DEADZONE
        ? 0
        : -Math.sign(rawSteer) * Math.min(1, (Math.abs(rawSteer) - DEADZONE) / (1 - DEADZONE));
    if (steer === 0) {
      if (buttonPressed(gp, 14)) steer = 1; // D-pad left
      else if (buttonPressed(gp, 15)) steer = -1; // D-pad right
    }

    const shiftUpHeld = buttonPressed(gp, 5); // RB
    const shiftDownHeld = buttonPressed(gp, 4); // LB
    const shiftUp = shiftUpHeld && !this.prevShiftUp;
    const shiftDown = shiftDownHeld && !this.prevShiftDown;
    this.prevShiftUp = shiftUpHeld;
    this.prevShiftDown = shiftDownHeld;

    return {
      connected: true,
      steer,
      throttle: buttonValue(gp, 7),
      brake: buttonValue(gp, 6),
      handbrake: buttonPressed(gp, 0) || buttonPressed(gp, 1),
      nitro: buttonPressed(gp, 2), // X / Square
      shiftUp,
      shiftDown,
    };
  }
}
