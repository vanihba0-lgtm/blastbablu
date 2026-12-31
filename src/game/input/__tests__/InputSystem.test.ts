import { describe, expect, it } from 'vitest';
import { InputManager } from '../InputManager';

describe('InputManager', () => {
  it('normalizes diagonal digital movement and resets edge-triggered presses', () => {
    const input = new InputManager();
    input.setAction('moveForward', true);
    input.setAction('moveRight', true);
    input.setAction('jump', true);

    const frame1 = input.consumeFrame();
    expect(Math.hypot(frame1.move.x, frame1.move.y)).toBeCloseTo(1, 5);
    expect(frame1.pressed.jump).toBe(true);
    expect(frame1.held.jump).toBe(true);

    // Next frame keeps held state but clears pressed edge trigger
    const frame2 = input.consumeFrame();
    expect(frame2.pressed.jump).toBe(false);
    expect(frame2.held.jump).toBe(true);
  });

  it('clamps analog touch movement and clears cleanly', () => {
    const input = new InputManager();
    input.setAnalogMove(3, 4);
    const frame = input.consumeFrame();
    expect(frame.move.x).toBeCloseTo(0.6, 4);
    expect(frame.move.y).toBeCloseTo(0.8, 4);

    input.clearAnalogMove();
    const after = input.consumeFrame();
    expect(after.move.x).toBe(0);
    expect(after.move.y).toBe(0);
  });

  it('accumulates and resets look deltas and weapon switch deltas', () => {
    const input = new InputManager();
    input.addLookDelta(0.12, -0.04);
    input.addLookDelta(0.08, 0.02);
    input.addWeaponSwitchDelta(1);

    const f1 = input.consumeFrame();
    expect(f1.lookDeltaX).toBeCloseTo(0.2, 5);
    expect(f1.lookDeltaY).toBeCloseTo(-0.02, 5);
    expect(f1.weaponSwitchDelta).toBe(1);
    expect(f1.pressed.switchWeapon).toBe(true);

    const f2 = input.consumeFrame();
    expect(f2.lookDeltaX).toBe(0);
    expect(f2.weaponSwitchDelta).toBe(0);
    expect(f2.pressed.switchWeapon).toBe(false);
  });
});
