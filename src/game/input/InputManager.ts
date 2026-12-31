import {
  createEmptyActionRecord,
  type GameAction,
  type InputFrameState,
} from './InputTypes';

/**
 * Shared action-based input hub.
 * Both Desktop (keyboard/mouse) and Mobile (BATTLEGLYPH touch) adapters feed into
 * this manager; gameplay systems only read normalized InputFrameState snapshots.
 */
export class InputManager {
  private held: Record<GameAction, boolean> = createEmptyActionRecord();
  private pressed: Record<GameAction, boolean> = createEmptyActionRecord();
  private analogMoveX = 0;
  private analogMoveY = 0;
  private hasAnalogMove = false;
  private lookDeltaX = 0;
  private lookDeltaY = 0;
  private weaponSwitchDelta = 0;

  setAction(action: GameAction, active: boolean): void {
    if (active && !this.held[action]) {
      this.pressed[action] = true;
    }
    this.held[action] = active;
  }

  triggerAction(action: GameAction): void {
    this.pressed[action] = true;
  }

  setAnalogMove(x: number, y: number): void {
    const mag = Math.hypot(x, y);
    if (mag > 1) {
      this.analogMoveX = x / mag;
      this.analogMoveY = y / mag;
    } else {
      this.analogMoveX = x;
      this.analogMoveY = y;
    }
    this.hasAnalogMove = mag > 0.001;
  }

  clearAnalogMove(): void {
    this.analogMoveX = 0;
    this.analogMoveY = 0;
    this.hasAnalogMove = false;
  }

  addLookDelta(dx: number, dy: number): void {
    this.lookDeltaX += dx;
    this.lookDeltaY += dy;
  }

  addWeaponSwitchDelta(delta: number): void {
    this.weaponSwitchDelta += delta;
    if (delta !== 0) {
      this.pressed.switchWeapon = true;
    }
  }

  /**
   * Returns a normalized snapshot and resets per-frame deltas and edge triggers.
   */
  consumeFrame(): InputFrameState {
    let mx = 0;
    let my = 0;

    if (this.hasAnalogMove) {
      mx = this.analogMoveX;
      my = this.analogMoveY;
    } else {
      if (this.held.moveRight) mx += 1;
      if (this.held.moveLeft) mx -= 1;
      if (this.held.moveForward) my += 1;
      if (this.held.moveBackward) my -= 1;
      const mag = Math.hypot(mx, my);
      if (mag > 1) {
        mx /= mag;
        my /= mag;
      }
    }

    const frame: InputFrameState = {
      move: { x: mx, y: my },
      lookDeltaX: this.lookDeltaX,
      lookDeltaY: this.lookDeltaY,
      weaponSwitchDelta: this.weaponSwitchDelta,
      held: { ...this.held },
      pressed: { ...this.pressed },
    };

    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.weaponSwitchDelta = 0;
    this.pressed = createEmptyActionRecord();

    return frame;
  }

  resetAll(): void {
    this.held = createEmptyActionRecord();
    this.pressed = createEmptyActionRecord();
    this.clearAnalogMove();
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.weaponSwitchDelta = 0;
  }
}
