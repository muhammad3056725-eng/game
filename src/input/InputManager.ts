import { clamp } from '../utils/MathUtils';
import { VehicleControlInput } from '../vehicles/VehicleController';
import { GamepadInput } from './GamepadInput';
import { TouchInput } from './TouchInput';

function isEditableElement(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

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
    document.addEventListener('visibilitychange', this.handleVisibility);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.onFirstGesture?.();
    if (isEditableElement(e.target)) return;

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
      if (code === 'KeyC' || code === 'KeyV') this.onCameraSwitch?.();
      if (code === 'KeyR') this.onResetVehicle?.();
      if (code === 'Escape' || code === 'KeyP') this.onPauseToggle?.();
      if (code === 'KeyE' || code === 'Enter') this.onInteract?.();
      if (code === 'KeyQ') this.shiftDownPending = true;
      if (code === 'KeyF') this.shiftUpPending = true;
    }
    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    // clearAll also drops queued shifts, which must not fire on refocus.
    this.clearAll();
  };

  private handleVisibility = (): void => {
    if (document.hidden) {
      this.clearAll();
    }
  };

  public clearAll(): void {
    this.keys.clear();
    this.touch.reset();
    this.shiftUpPending = false;
    this.shiftDownPending = false;
  }

  public sampleVehicleInput(touchSensitivity = 1.0): VehicleControlInput {
    const gp = this.gamepad.poll();

    let throttle = 0;
    let brake = 0;
    let steer = 0;
    let handbrake = false;
    let nitro = false;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touch.throttle) throttle = 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touch.brake) brake = 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;
    const touchSteerGain = clamp(Number.isFinite(touchSensitivity) ? touchSensitivity : 1, 0.5, 1.4) * 0.82;
    if (this.touch.left) steer += touchSteerGain;
    if (this.touch.right) steer -= touchSteerGain;
    if (this.keys.has('Space') || this.touch.handbrake) handbrake = true;
    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('KeyN') || this.touch.nitro) nitro = true;

    if (gp.connected) {
      throttle = Math.max(throttle, gp.throttle);
      brake = Math.max(brake, gp.brake);
      if (Math.abs(gp.steer) > Math.abs(steer)) steer = gp.steer;
      handbrake = handbrake || gp.handbrake;
      nitro = nitro || gp.nitro;
    }

    const shiftUp = this.shiftUpPending || this.touch.shiftUpQueued || (gp.connected && gp.shiftUp);
    const shiftDown = this.shiftDownPending || this.touch.shiftDownQueued || (gp.connected && gp.shiftDown);
    this.shiftUpPending = false;
    this.shiftDownPending = false;
    this.touch.shiftUpQueued = false;
    this.touch.shiftDownQueued = false;

    return {
      throttle,
      brake,
      steer: clamp(steer, -1, 1),
      handbrake,
      nitro,
      shiftUp,
      shiftDown,
    };
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibility);
  }
}
