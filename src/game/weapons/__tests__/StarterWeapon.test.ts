import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ROSTER_SLOTS } from '../../characters/definitions/CharacterRegistry';
import {
  findClosestKittuHit,
  STARTER_WEAPON_CONFIG,
  WeaponFireValidator,
} from '../StarterWeapon';

describe('12-Character Roster', () => {
  it('contains exactly 12 selectable slots with UPPERCASE display names and Arbhit implemented', () => {
    expect(ROSTER_SLOTS).toHaveLength(12);
    expect(ROSTER_SLOTS[0].playerId).toBe('PLAYER_001');
    expect(ROSTER_SLOTS[0].nickname).toBe('ARBHIT');
    expect(ROSTER_SLOTS[0].implemented).toBe(true);

    for (const slot of ROSTER_SLOTS) {
      expect(slot.nickname).toBe(slot.nickname.toUpperCase());
      expect(slot.capsuleColor).toBeTruthy();
    }

    // Remaining 11 slots are placeholder capsules until final 3D models are created
    const placeholders = ROSTER_SLOTS.slice(1);
    expect(placeholders).toHaveLength(11);
    expect(placeholders.every((s) => !s.implemented)).toBe(true);
  });
});

describe('StarterWeapon validation and hit detection', () => {
  it('accepts valid shots, blocks duplicates, cooldown spam, and out-of-range spoofing', () => {
    const validator = new WeaponFireValidator(STARTER_WEAPON_CONFIG);
    const known = new Set(['p1', 'p2']);

    const valid = validator.validate(
      {
        shotId: 's1',
        shooterId: 'p1',
        originX: 0,
        originY: 1.5,
        originZ: 0,
        dirX: 0,
        dirY: 0,
        dirZ: -1,
        maxRange: STARTER_WEAPON_CONFIG.maxRange,
        ts: 1000,
      },
      known,
    );
    expect(valid.accepted).toBe(true);

    // Duplicate shotId rejected
    expect(
      validator.validate(
        {
          shotId: 's1',
          shooterId: 'p1',
          originX: 0,
          originY: 1.5,
          originZ: 0,
          dirX: 0,
          dirY: 0,
          dirZ: -1,
          maxRange: STARTER_WEAPON_CONFIG.maxRange,
          ts: 2000,
        },
        known,
      ).accepted,
    ).toBe(false);

    // Rapid-fire spam rejected
    expect(
      validator.validate(
        {
          shotId: 's2',
          shooterId: 'p1',
          originX: 0,
          originY: 1.5,
          originZ: 0,
          dirX: 0,
          dirY: 0,
          dirZ: -1,
          maxRange: STARTER_WEAPON_CONFIG.maxRange,
          ts: 1050,
        },
        known,
      ).accepted,
    ).toBe(false);

    // Excessive range rejected
    expect(
      validator.validate(
        {
          shotId: 's3',
          shooterId: 'p2',
          originX: 0,
          originY: 1.5,
          originZ: 0,
          dirX: 0,
          dirY: 0,
          dirZ: -1,
          maxRange: STARTER_WEAPON_CONFIG.maxRange + 40,
          ts: 2000,
        },
        known,
      ).accepted,
    ).toBe(false);

    // Unknown shooter rejected
    expect(
      validator.validate(
        {
          shotId: 's4',
          shooterId: 'intruder',
          originX: 0,
          originY: 1.5,
          originZ: 0,
          dirX: 0,
          dirY: 0,
          dirZ: -1,
          maxRange: STARTER_WEAPON_CONFIG.maxRange,
          ts: 3000,
        },
        known,
      ).accepted,
    ).toBe(false);
  });

  it('finds the closest valid Kittu target within weapon maxRange along the exact ray', () => {
    const origin = new THREE.Vector3(0, 1.2, 0);
    const dir = new THREE.Vector3(0, 0, -1);

    const hit = findClosestKittuHit(origin, dir, 55, [
      {
        kittuId: 'far_out_of_range',
        typeId: 'type_01',
        pointValue: 10,
        position: new THREE.Vector3(0, 1.2, -90),
        hitRadius: 1.0,
      },
      {
        kittuId: 'target_near',
        typeId: 'type_01',
        pointValue: 10,
        position: new THREE.Vector3(0.2, 1.2, -18),
        hitRadius: 0.9,
      },
      {
        kittuId: 'target_behind',
        typeId: 'type_01',
        pointValue: 10,
        position: new THREE.Vector3(0, 1.2, -32),
        hitRadius: 0.9,
      },
    ]);

    expect(hit).not.toBeNull();
    expect(hit?.target.kittuId).toBe('target_near');
    expect(hit!.distance).toBeGreaterThan(16);
    expect(hit!.distance).toBeLessThan(19);
  });
});
