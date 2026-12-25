import * as THREE from 'three';
import { type CharacterDefinition } from '../definitions/CharacterDefinition';
import { type HumanoidRig } from '../rig/HumanoidSkeletonFactory';
import { CharacterSkinningSystem } from '../rig/CharacterSkinningSystem';

/**
 * Generates layered, stylized hair geometry with distinct locks and volume
 * rather than a featureless sphere.
 */
export class HairGeometryFactory {
  static build(def: CharacterDefinition, rig: HumanoidRig): THREE.BufferGeometry {
    const headPos = rig.bindPositions.head;
    const hs = def.proportions.headScale;
    const parts: THREE.BufferGeometry[] = [];

    // Base hair crown
    const crown = new THREE.SphereGeometry(0.119 * hs, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62);
    crown.scale(def.facial.faceWidth * 1.04, 1.08, 1.06);
    crown.rotateX(THREE.MathUtils.degToRad(-12));
    crown.translate(headPos.x, headPos.y + 0.075 * hs, headPos.z - 0.006);
    parts.push(crown);

    if (def.hairStyle === 'thick_swept') {
      // Thick textured side & back locks (tucked cleanly under cap when worn)
      for (let i = -3; i <= 3; i++) {
        const lock = new THREE.ConeGeometry(0.024 * hs, 0.075 * hs, 7);
        lock.rotateX(THREE.MathUtils.degToRad(150));
        lock.rotateZ(THREE.MathUtils.degToRad(i * 12));
        lock.translate(
          headPos.x + i * 0.026 * hs,
          headPos.y + 0.055 * hs,
          headPos.z - 0.095 * hs,
        );
        parts.push(lock);
      }
      // Front temple locks
      for (const sign of [1, -1]) {
        const sideburn = new THREE.BoxGeometry(0.018 * hs, 0.058 * hs, 0.026 * hs);
        sideburn.rotateZ(THREE.MathUtils.degToRad(sign * 8));
        sideburn.translate(
          headPos.x + sign * 0.098 * hs,
          headPos.y + 0.068 * hs,
          headPos.z + 0.032 * hs,
        );
        parts.push(sideburn);
      }
    } else if (def.hairStyle === 'layered_bob') {
      for (let i = 0; i < 10; i++) {
        const angle = (i / 10) * Math.PI * 1.4 + Math.PI * 0.8;
        const strand = new THREE.CylinderGeometry(0.022 * hs, 0.012 * hs, 0.14 * hs, 7);
        strand.translate(
          headPos.x + Math.cos(angle) * 0.105 * hs,
          headPos.y + 0.025 * hs,
          headPos.z + Math.sin(angle) * 0.105 * hs,
        );
        parts.push(strand);
      }
    } else {
      // Short taper
      const back = new THREE.CylinderGeometry(0.108 * hs, 0.088 * hs, 0.07 * hs, 14, 1, false, Math.PI * 0.55, Math.PI * 0.9);
      back.translate(headPos.x, headPos.y + 0.045 * hs, headPos.z - 0.012);
      parts.push(back);
    }

    return CharacterSkinningSystem.mergeGeometries(parts);
  }
}
