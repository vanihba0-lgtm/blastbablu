export type GameAction =
  | 'moveForward'
  | 'moveBackward'
  | 'moveLeft'
  | 'moveRight'
  | 'sprint'
  | 'aim'
  | 'shoot'
  | 'jump'
  | 'reload'
  | 'switchWeapon'
  | 'interact'
  | 'pause';

export interface InputVector2 {
  x: number;
  y: number;
}

/**
 * Standardized platform-agnostic input frame consumed by gameplay systems.
 * Three.js movement, camera, and combat never depend directly on DOM events.
 */
export interface InputFrameState {
  /** Normalized movement vector: x = strafe (-1 left, +1 right), y = forward (-1 back, +1 fwd) */
  move: InputVector2;
  /** Accumulated camera look delta since previous consumeLookDelta() */
  lookDeltaX: number;
  lookDeltaY: number;
  /** Weapon switch step accumulated from scroll wheel or discrete buttons */
  weaponSwitchDelta: number;
  /** Currently held boolean actions */
  held: Record<GameAction, boolean>;
  /** Edge-triggered actions fired since previous frame */
  pressed: Record<GameAction, boolean>;
}

export interface KeyBindingMap {
  moveForward: string[];
  moveBackward: string[];
  moveLeft: string[];
  moveRight: string[];
  sprint: string[];
  jump: string[];
  reload: string[];
  interact: string[];
  pause: string[];
  weaponSlot1: string[];
  weaponSlot2: string[];
}

export const DEFAULT_KEY_BINDINGS: KeyBindingMap = {
  moveForward: ['KeyW', 'ArrowUp'],
  moveBackward: ['KeyS', 'ArrowDown'],
  moveLeft: ['KeyA', 'ArrowLeft'],
  moveRight: ['KeyD', 'ArrowRight'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  jump: ['Space'],
  reload: ['KeyR'],
  interact: ['KeyE'],
  pause: ['Escape'],
  weaponSlot1: ['Digit1'],
  weaponSlot2: ['Digit2'],
};

export interface InputSensitivityConfig {
  mouseSensitivity: number;
  touchLookSensitivity: number;
}

export const DEFAULT_INPUT_SENSITIVITY: InputSensitivityConfig = {
  mouseSensitivity: 0.0026,
  touchLookSensitivity: 0.0115,
};

export function createEmptyActionRecord(): Record<GameAction, boolean> {
  return {
    moveForward: false,
    moveBackward: false,
    moveLeft: false,
    moveRight: false,
    sprint: false,
    aim: false,
    shoot: false,
    jump: false,
    reload: false,
    switchWeapon: false,
    interact: false,
    pause: false,
  };
}
