import { describe, expect, it } from 'vitest';
import { InputManager } from '../../input/InputManager';
import { DEFAULT_PLAYER_MOVEMENT_CONFIG, PlayerController } from '../../core/PlayerController';
import { CollisionWorld } from '../CollisionWorld';

describe('Physics & Terrain Following (PlayerController)', () => {
  it('follows downhill slopes smoothly instead of floating at the previous altitude', () => {
    // Linear downhill slope from y=10 at z=0 to y=0 at z=-20
    const getGroundHeight = (_x: number, z: number) => Math.max(0, 10 + z * 0.5);
    const input = new InputManager();
    const controller = new PlayerController({
      ...DEFAULT_PLAYER_MOVEMENT_CONFIG,
      arenaHalfSize: 50,
      spawnX: 0,
      spawnZ: 0,
      getGroundHeight,
    });

    expect(controller.getState().y).toBeCloseTo(10, 2);

    // Move forward (-Z, downhill) for ~1.5s
    input.setAction('moveForward', true);
    for (let i = 0; i < 60; i++) {
      controller.step(input.consumeFrame(), 0.025);
    }

    const s = controller.getState();
    const expectedGround = getGroundHeight(s.x, s.z);
    expect(s.z).toBeLessThan(-2);
    expect(s.grounded).toBe(true);
    expect(Math.abs(s.y - expectedGround)).toBeLessThan(0.25);
  });

  it('transitions to airborne and falls under gravity when walking off a ledge', () => {
    // Elevated plateau (y=5) for z >= 0, sudden drop to y=0 for z < 0
    const getGroundHeight = (_x: number, z: number) => (z >= 0 ? 5 : 0);
    const input = new InputManager();
    const controller = new PlayerController({
      ...DEFAULT_PLAYER_MOVEMENT_CONFIG,
      arenaHalfSize: 50,
      spawnX: 0,
      spawnZ: 0.4,
      stepDownHeight: 0.65,
      getGroundHeight,
    });

    expect(controller.getState().y).toBe(5);
    expect(controller.getState().grounded).toBe(true);

    let wentAirborne = false;
    input.setAction('moveForward', true);
    for (let i = 0; i < 80; i++) {
      controller.step(input.consumeFrame(), 0.025);
      if (!controller.getState().grounded) wentAirborne = true;
    }

    const s = controller.getState();
    expect(wentAirborne).toBe(true);
    expect(s.z).toBeLessThan(0);
    expect(s.y).toBe(0);
    expect(s.grounded).toBe(true);
  });

  it('blocks walking straight up an impossibly steep cliff (> maxWalkableSlopeDeg)', () => {
    // Steep wall rising 4m over 1m (~76 deg) at z < -1
    const getGroundHeight = (_x: number, z: number) => {
      if (z >= -1) return 0;
      if (z <= -2) return 4;
      return (-1 - z) * 4;
    };
    const input = new InputManager();
    const controller = new PlayerController({
      ...DEFAULT_PLAYER_MOVEMENT_CONFIG,
      arenaHalfSize: 50,
      spawnX: 0,
      spawnZ: 0,
      maxWalkableSlopeDeg: 42,
      getGroundHeight,
    });

    input.setAction('moveForward', true);
    for (let i = 0; i < 60; i++) {
      controller.step(input.consumeFrame(), 0.025);
    }

    // Player should be blocked near the base of the cliff, not standing at y=4
    expect(controller.getState().y).toBeLessThan(1.5);
  });
});

describe('CollisionWorld (Static, Doorway, & PvP)', () => {
  it('blocks players from passing through building walls while leaving doorways open', () => {
    const cw = new CollisionWorld();
    // South wall split into two segments with an open 2m doorway from x=1 to x=3
    cw.addBox('wall_left', -2, 0, 6, 0.4, 0, 4);
    cw.addBox('wall_right', 4, 0, 2, 0.4, 0, 4);

    const wallHit = cw.resolveStaticCollisions(-2, 0, 0.1, 0.42, 1.72);
    expect(wallHit.collided).toBe(true);
    expect(wallHit.z).toBeGreaterThanOrEqual(0.6);

    const doorwayPass = cw.resolveStaticCollisions(2, 0, 0, 0.42, 1.72);
    expect(doorwayPass.collided).toBe(false);
    expect(doorwayPass.x).toBe(2);
    expect(doorwayPass.z).toBe(0);
  });

  it('blocks players from passing through solid tree trunks', () => {
    const cw = new CollisionWorld();
    cw.addCylinder('tree_0', 5, 5, 0.6, 0, 6);

    const res = cw.resolveStaticCollisions(5.3, 0, 5.0, 0.42, 1.72);
    expect(res.collided).toBe(true);
    const dist = Math.hypot(res.x - 5, res.z - 5);
    expect(dist).toBeGreaterThanOrEqual(1.0);
  });

  it('separates overlapping players via capsule-vs-capsule collision without stacking', () => {
    const cw = new CollisionWorld();
    const res = cw.resolveRemotePlayerCollisions(0.2, 0, 0, 0.42, 1.72, [{ x: 0, y: 0, z: 0 }]);
    expect(res.collided).toBe(true);
    const dist = Math.hypot(res.x, res.z);
    expect(dist).toBeGreaterThanOrEqual(0.84);
  });

  it('activates sprint speed multiplier with Shift and prevents tunnelling through thin walls', () => {
    const input = new InputManager();
    const cw = new CollisionWorld();
    // Thin concrete wall at z = -3
    cw.addBox('thin_wall', 0, -3, 12, 0.35, 0, 4);

    const controller = new PlayerController({
      ...DEFAULT_PLAYER_MOVEMENT_CONFIG,
      arenaHalfSize: 50,
      spawnX: 0,
      spawnZ: 0,
      resolveCollision: (x, y, z, r, h) => cw.resolveStaticCollisions(x, y, z, r, h),
    });

    input.setAction('moveForward', true);
    input.setAction('sprint', true);
    for (let i = 0; i < 60; i++) {
      controller.step(input.consumeFrame(), 0.025);
    }

    const s = controller.getState();
    expect(s.sprinting).toBe(true);
    // Must stop safely in front of the thin wall (never tunnel past z = -3)
    expect(s.z).toBeGreaterThan(-2.9);

    input.setAction('sprint', false);
    controller.step(input.consumeFrame(), 0.016);
    expect(controller.getState().sprinting).toBe(false);
  });
});
