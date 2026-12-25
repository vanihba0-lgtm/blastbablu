import * as THREE from 'three';
import { type CharacterDefinition } from '../definitions/CharacterDefinition';
import { type HumanoidRig } from '../rig/HumanoidSkeletonFactory';
import { CharacterSkinningSystem } from '../rig/CharacterSkinningSystem';

/**
 * Generates layered, stylized hair geometry with distinct wavy locks,
 * bangs under the cap visor, temple tufts, and back curls.
 */
export class HairGeometryFactory {
  static build(def: CharacterDefinition, rig: HumanoidRig): THREE.BufferGeometry {
    const headPos = rig.bindPositions.head;
    const hs = def.proportions.headScale;
    const parts: THREE.BufferGeometry[] = [];

    // Base hair crown
    const crown = new THREE.SphereGeometry(0.116 * hs, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62);
    crown.scale(def.facial.faceWidth * 1.03, 1.06, 1.05);
    crown.rotateX(THREE.MathUtils.degToRad(-12));
    crown.translate(headPos.x, headPos.y + 0.074 * hs, headPos.z - 0.006);
    parts.push(crown);

    if (def.hairStyle === 'thick_swept') {
      // Front messy bangs peeking out under the baseball cap visor
      for (let i = -2; i <= 2; i++) {
        const bang = new THREE.ConeGeometry(0.018 * hs, 0.044 * hs, 7);
        bang.rotateX(THREE.MathUtils.degToRad(122));
        bang.rotateZ(THREE.MathUtils.degToRad(i * -14));
        bang.translate(
          headPos.x + i * 0.024 * hs,
          headPos.y + 0.098 * hs,
          headPos.z + 0.096 * hs - Math.abs(i) * 0.008,
        );
        parts.push(bang);
      }

      // Wavy side-temple tufts curling around ears
      for (const sign of [1, -1]) {
        const temple = new THREE.ConeGeometry(0.02 * hs, 0.062 * hs, 7);
        temple.rotateX(THREE.MathUtils.degToRad(165));
        temple.rotateZ(THREE.MathUtils.degToRad(sign * -18));
        temple.translate(
          headPos.x + sign * 0.1 * hs,
          headPos.y + 0.075 * hs,
          headPos.z + 0.026 * hs,
        );
        parts.push(temple);

        const curlOut = new THREE.ConeGeometry(0.018 * hs, 0.048 * hs, 7);
        curlOut.rotateZ(THREE.MathUtils.degToRad(sign * -58));
        curlOut.rotateY(THREE.MathUtils.degToRad(sign * -25));
        curlOut.translate(
          headPos.x + sign * 0.108 * hs,
          headPos.y + 0.058 * hs,
          headPos.z - 0.048 * hs,
        );
        parts.push(curlOut);
      }

      // Back wavy nape locks (matching turnaround_back & face_profile)
      for (let i = -3; i <= 3; i++) {
        const lock = new THREE.ConeGeometry(0.025 * hs, 0.078 * hs, 7);
        lock.rotateX(THREE.MathUtils.degToRad(146));
        lock.rotateZ(THREE.MathUtils.degToRad(i * 11));
        lock.translate(
          headPos.x + i * 0.025 * hs,
          headPos.y + 0.052 * hs,
          headPos.z - 0.094 * hs,
        );
        parts.push(lock);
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
      const back = new THREE.CylinderGeometry(0.108 * hs, 0.088 * hs, 0.07 * hs, 14, 1, false, Math.PI * 0.55, Math.PI * 0.9);
      back.translate(headPos.x, headPos.y + 0.045 * hs, headPos.z - 0.012);
      parts.push(back);
    }

    return CharacterSkinningSystem.mergeGeometries(parts);
  }
}
