import { describe, expect, it } from 'vitest';
import { InputManager } from '../../input/InputManager';
import { PlayerController } from '../PlayerController';

describe('PlayerController', () => {
  it('moves forward smoothly, jumps, lands, and clamps within arena bounds', () => {
    const input = new InputManager();
    const controller = new PlayerController();
    const startZ = controller.getState().z;

    input.setAction('moveForward', true);
    input.setAction('jump', true);
    controller.step(input.consumeFrame(), 0.016);

    expect(controller.getState().grounded).toBe(false);
    expect(controller.getState().y).toBeGreaterThan(0);

    // Step forward enough to move noticeably and land back on the ground
    for (let i = 0; i < 60; i++) {
      controller.step(input.consumeFrame(), 0.016);
    }
    expect(controller.getState().z).toBeLessThan(startZ - 2);
    expect(controller.getState().grounded).toBe(true);
    expect(controller.getState().y).toBe(0);
  });

  it('tracks shooting, ammo depletion, reload completion, and weapon switching', () => {
    const input = new InputManager();
    const controller = new PlayerController();

    input.triggerAction('shoot');
    const shot = controller.step(input.consumeFrame(), 0.016);
    expect(shot.firedShot).toBe(true);
    expect(controller.getState().ammo).toBe(11);

    input.addWeaponSwitchDelta(1);
    controller.step(input.consumeFrame(), 0.016);
    expect(controller.getState().weaponSlot).toBe(1);

    input.triggerAction('reload');
    controller.step(input.consumeFrame(), 0.016);
    expect(controller.getState().reloading).toBe(true);

    let reloaded = false;
    for (let i = 0; i < 30; i++) {
      const res = controller.step(input.consumeFrame(), 0.04);
      if (res.reloaded) reloaded = true;
    }
    expect(reloaded).toBe(true);
    expect(controller.getState().ammo).toBe(12);
    expect(controller.getState().reloading).toBe(false);
  });
});
