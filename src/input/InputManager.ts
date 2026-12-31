import { clamp } from '../utils/MathUtils';
import { VehicleControlInput } from '../vehicles/VehicleController';
import { GamepadInput } from './GamepadInput';
import { TouchInput } from './TouchInput';

export class InputManager {
  public readonly touch = new TouchInput();
  private readonly gamepad = new GamepadInput();
  private readonly keys = new Set<string>();
  private shiftUpPending = false;
  private shiftDownPending = false;

  public onCameraSwitch?: () => void;
  public onResetVehicle?: () => void;
  public onPauseToggle?: () => void;
  public onInteract?: () => void;
  public onFirstGesture?: () => void;

  constructor() {
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.onFirstGesture?.();
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (!this.keys.has(code)) {
      if (code === 'KeyC') this.onCameraSwitch?.();
      if (code === 'KeyR') this.onResetVehicle?.();
      if (code === 'Escape' || code === 'KeyP') this.onPauseToggle?.();
      if (code === 'KeyE' || code === 'Enter') this.onInteract?.();
      if (code === 'KeyQ') this.shiftDownPending = true;
      if (code === 'KeyF' || code === 'ShiftLeft') this.shiftUpPending = true;
    }
    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.touch.reset();
  };

  public sampleVehicleInput(touchSensitivity = 1.0): VehicleControlInput {
    const gp = this.gamepad.poll();

    let throttle = 0;
    let brake = 0;
    let steer = 0;
    let handbrake = false;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touch.throttle) throttle = 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touch.brake) brake = 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;
    if (this.touch.left) steer += clamp(touchSensitivity, 0.5, 1.5);
    if (this.touch.right) steer -= clamp(touchSensitivity, 0.5, 1.5);
    if (this.keys.has('Space') || this.touch.handbrake) handbrake = true;

    if (gp.connected) {
      throttle = Math.max(throttle, gp.throttle);
      brake = Math.max(brake, gp.brake);
      if (Math.abs(gp.steer) > Math.abs(steer)) steer = gp.steer;
      handbrake = handbrake || gp.handbrake;
    }

    const shiftUp = this.shiftUpPending || this.touch.shiftUpQueued;
    const shiftDown = this.shiftDownPending || this.touch.shiftDownQueued;
    this.shiftUpPending = false;
    this.shiftDownPending = false;
    this.touch.shiftUpQueued = false;
    this.touch.shiftDownQueued = false;

    return {
      throttle,
      brake,
      steer: clamp(steer, -1, 1),
      handbrake,
      shiftUp,
      shiftDown,
    };
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }
}
