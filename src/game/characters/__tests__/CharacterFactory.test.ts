import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CHARACTER_DEFINITIONS, ROSTER_SLOTS } from '../definitions/CharacterRegistry';
import { CharacterFactory } from '../factory/CharacterFactory';
import { HUMANOID_BONE_NAMES } from '../rig/HumanoidSkeletonFactory';

describe('CharacterFactory & Humanoid Rigging', () => {
  it('maintains exactly 12 fixed uppercase roster slots with PLAYER_009 pending replacement', () => {
    expect(ROSTER_SLOTS).toHaveLength(12);
    const p9 = ROSTER_SLOTS.find((r) => r.playerId === 'PLAYER_009');
    expect(p9?.nickname).toBe('SLOT 09 (TBD)');
  });

  it('builds Arbhit with complete humanoid skeleton, skin weights, clothing, and wrist accessories', () => {
    const arbhit = CharacterFactory.create(CHARACTER_DEFINITIONS.PLAYER_001);

    // All 28 standard humanoid bones exist
    expect(arbhit.rig.skeleton.bones).toHaveLength(HUMANOID_BONE_NAMES.length);
    for (const boneName of HUMANOID_BONE_NAMES) {
      expect(arbhit.rig.bones[boneName]).toBeInstanceOf(THREE.Bone);
    }

    // Verify all meshes are genuine SkinnedMeshes with normalized skin weights
    expect(arbhit.meshes.length).toBeGreaterThanOrEqual(12);
    for (const mesh of arbhit.meshes) {
      expect(mesh).toBeInstanceOf(THREE.SkinnedMesh);
      const weights = mesh.geometry.getAttribute('skinWeight');
      expect(weights).toBeDefined();
      const sum0 = weights.getX(0) + weights.getY(0) + weights.getZ(0) + weights.getW(0);
      expect(sum0).toBeCloseTo(1, 3);
    }

    // Verify fixed Arbhit facial & accessory meshes exist
    const meshNames = arbhit.meshes.map((m) => m.name);
    expect(meshNames).toContain('HeadSkin');
    expect(meshNames).toContain('EyeSclera');
    expect(meshNames).toContain('EyeIris');
    expect(meshNames).toContain('Eyelashes');
    expect(meshNames).toContain('Eyebrows');
    expect(meshNames).toContain('Lips');
    expect(meshNames).toContain('CapDome');
    expect(meshNames).toContain('CapBadge26');
    expect(meshNames).toContain('LeftWristBeadedBracelet');
    expect(meshNames).toContain('RightWristSilverKada');
    expect(meshNames).toContain('LeftShoeBody');
    expect(meshNames).toContain('RightShoeBody');

    // Verify wrist accessories are bound to their exact anatomical wrist bones
    const leftBracelet = arbhit.meshes.find((m) => m.name === 'LeftWristBeadedBracelet')!;
    const rightKada = arbhit.meshes.find((m) => m.name === 'RightWristSilverKada')!;
    expect(leftBracelet.geometry.getAttribute('skinIndex').getX(0)).toBe(arbhit.rig.boneIndices.leftWrist);
    expect(rightKada.geometry.getAttribute('skinIndex').getX(0)).toBe(arbhit.rig.boneIndices.rightWrist);

    arbhit.dispose();
  });

  it('animates Idle, Walk, Run, and Jump clips and keeps multiple instances independent', () => {
    const instA = CharacterFactory.create(CHARACTER_DEFINITIONS.LAB_MALE_TEMPLATE);
    const instB = CharacterFactory.create(CHARACTER_DEFINITIONS.LAB_FEMALE_TEMPLATE);

    // Play different animations on each instance
    instA.animation.play('walk', 0);
    instB.animation.play('jump', 0);

    instA.animation.update(0.5);
    instB.animation.update(0.45);

    const legRotA = instA.rig.bones.leftUpperLeg.quaternion.clone();
    const legRotB = instB.rig.bones.leftUpperLeg.quaternion.clone();

    // Bones actually deformed away from identity and differ between instances
    expect(legRotA.angleTo(new THREE.Quaternion())).toBeGreaterThan(0.3);
    expect(legRotB.angleTo(new THREE.Quaternion())).toBeGreaterThan(0.3);
    expect(legRotA.angleTo(legRotB)).toBeGreaterThan(0.3);

    // Verify Run clip also drives arm/leg deformation
    instA.animation.play('run', 0);
    instA.animation.update(0.16);
    expect(instA.rig.bones.leftForearm.quaternion.angleTo(new THREE.Quaternion())).toBeGreaterThan(0.3);

    instA.dispose();
    instB.dispose();
  });
});
