import {
  DEFAULT_INPUT_SENSITIVITY,
  DEFAULT_KEY_BINDINGS,
  type GameAction,
  type InputSensitivityConfig,
  type KeyBindingMap,
} from './InputTypes';
import { type InputManager } from './InputManager';

export interface DesktopInputOptions {
  targetElement: HTMLElement;
  inputManager: InputManager;
  bindings?: KeyBindingMap;
  sensitivity?: InputSensitivityConfig;
  onPointerLockChange?: (locked: boolean) => void;
  onPauseRequested?: () => void;
}

/**
 * Keyboard & mouse adapter for laptop/desktop gameplay.
 * Supports configurable bindings, pointer lock capture/release, mouse wheel
 * weapon switching, and safe reset on focus loss or pause.
 */
export class DesktopInputAdapter {
  private target: HTMLElement;
  private input: InputManager;
  private bindings: KeyBindingMap;
  private sensitivity: InputSensitivityConfig;
  private onPointerLockChange?: (locked: boolean) => void;
  private onPauseRequested?: () => void;
  private pointerLocked = false;
  private attached = false;

  constructor(options: DesktopInputOptions) {
    this.target = options.targetElement;
    this.input = options.inputManager;
    this.bindings = options.bindings ?? DEFAULT_KEY_BINDINGS;
    this.sensitivity = options.sensitivity ?? DEFAULT_INPUT_SENSITIVITY;
    this.onPointerLockChange = options.onPointerLockChange;
    this.onPauseRequested = options.onPauseRequested;
  }

  attach(): void {
    if (this.attached) return;
    this.attached = true;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    this.target.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    this.target.addEventListener('wheel', this.handleWheel, { passive: false });
    this.target.addEventListener('contextmenu', this.handleContextMenu);
  }

  detach(): void {
    if (!this.attached) return;
    this.attached = false;

    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.target.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    this.target.removeEventListener('wheel', this.handleWheel);
    this.target.removeEventListener('contextmenu', this.handleContextMenu);
    this.releasePointerLock();
    this.input.resetAll();
  }

  requestPointerLock(): void {
    if (typeof this.target.requestPointerLock === 'function') {
      try {
        const result = this.target.requestPointerLock() as unknown as Promise<void> | undefined;
        if (result && typeof result.catch === 'function') {
          result.catch(() => {
            // Pointer lock may be rejected without a direct user gesture or in sandboxed previews.
          });
        }
      } catch {
        // Ignore gracefully.
      }
    }
  }

  releasePointerLock(): void {
    if (document.pointerLockElement === this.target && typeof document.exitPointerLock === 'function') {
      document.exitPointerLock();
    }
  }

  setMouseSensitivity(value: number): void {
    this.sensitivity = { ...this.sensitivity, mouseSensitivity: value };
  }

  private resolveKeyAction(code: string): GameAction | null {
    const b = this.bindings;
    if (b.moveForward.includes(code)) return 'moveForward';
    if (b.moveBackward.includes(code)) return 'moveBackward';
    if (b.moveLeft.includes(code)) return 'moveLeft';
    if (b.moveRight.includes(code)) return 'moveRight';
    if (b.sprint.includes(code)) return 'sprint';
    if (b.jump.includes(code)) return 'jump';
    if (b.reload.includes(code)) return 'reload';
    if (b.interact.includes(code)) return 'interact';
    if (b.pause.includes(code)) return 'pause';
    if (b.weaponSlot1.includes(code) || b.weaponSlot2.includes(code)) return 'switchWeapon';
    return null;
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    const action = this.resolveKeyAction(e.code);
    if (!action) return;

    if (e.code === 'Space' || e.code.startsWith('Arrow')) {
      e.preventDefault();
    }

    if (action === 'pause') {
      if (e.repeat) return;
      e.preventDefault();
      this.input.triggerAction('pause');
      this.releasePointerLock();
      this.onPauseRequested?.();
      return;
    }

    if (this.bindings.weaponSlot1.includes(e.code)) {
      this.input.addWeaponSwitchDelta(-1);
      return;
    }
    if (this.bindings.weaponSlot2.includes(e.code)) {
      this.input.addWeaponSwitchDelta(1);
      return;
    }

    this.input.setAction(action, true);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    const action = this.resolveKeyAction(e.code);
    if (!action || action === 'pause' || action === 'switchWeapon') return;
    this.input.setAction(action, false);
  };

  private handleMouseDown = (e: MouseEvent) => {
    if (!this.pointerLocked) {
      this.requestPointerLock();
    }
    if (e.button === 0) {
      this.input.setAction('shoot', true);
    } else if (e.button === 2) {
      this.input.setAction('aim', true);
    }
  };

  private handleMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.input.setAction('shoot', false);
    } else if (e.button === 2) {
      this.input.setAction('aim', false);
    }
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (!this.pointerLocked) return;
    this.input.addLookDelta(
      e.movementX * this.sensitivity.mouseSensitivity,
      e.movementY * this.sensitivity.mouseSensitivity,
    );
  };

  private handleWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (e.deltaY !== 0) {
      this.input.addWeaponSwitchDelta(e.deltaY > 0 ? 1 : -1);
    }
  };

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private handlePointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.target;
    if (!this.pointerLocked) {
      this.input.setAction('shoot', false);
      this.input.setAction('aim', false);
    }
    this.onPointerLockChange?.(this.pointerLocked);
  };

  private handleBlur = () => {
    this.input.resetAll();
  };
}
