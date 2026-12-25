import * as THREE from 'three';
import { type CharacterDefinition } from '../definitions/CharacterDefinition';
import { type HumanoidRig } from '../rig/HumanoidSkeletonFactory';
import { CharacterSkinningSystem } from '../rig/CharacterSkinningSystem';
import { buildTaperedTube } from './LoftedMeshBuilder';

/**
 * Generates organic swept hair locks that frame the forehead (strictly above the brow line),
 * temples, ears, and nape of the neck without ever occluding the eye region.
 */
export class HairGeometryFactory {
  static build(def: CharacterDefinition, rig: HumanoidRig): THREE.BufferGeometry {
    const headPos = rig.bindPositions.head;
    const hs = def.proportions.headScale;
    const headCenterY = headPos.y + 0.072 * hs;
    const strands: THREE.BufferGeometry[] = [];

    // Upper-back hair cap (stays strictly behind & above the forehead)
    const hairCap = new THREE.SphereGeometry(0.112 * hs, 20, 14, Math.PI * 0.55, Math.PI * 1.9, 0, Math.PI * 0.6);
    hairCap.scale(def.facial.faceWidth * 0.99, 1.08, 1.04);
    hairCap.rotateY(Math.PI * 0.5);
    hairCap.translate(headPos.x, headCenterY + 0.008 * hs, headPos.z - 0.008 * hs);
    strands.push(hairCap);

    if (def.hairStyle === 'thick_swept') {
      // Swept forehead bangs under the cap brim (kept strictly at y >= headCenterY + 0.040, well above eyes)
      const bangCurves: Array<Array<[number, number, number]>> = [
        [
          [-0.04, 0.072, 0.078],
          [-0.055, 0.054, 0.095],
          [-0.074, 0.042, 0.088],
        ],
        [
          [-0.015, 0.075, 0.084],
          [-0.028, 0.055, 0.102],
          [-0.045, 0.044, 0.098],
        ],
        [
          [0.015, 0.075, 0.084],
          [0.006, 0.054, 0.103],
          [-0.008, 0.045, 0.101],
        ],
        [
          [0.042, 0.072, 0.078],
          [0.056, 0.052, 0.094],
          [0.072, 0.041, 0.085],
        ],
      ];

      for (const pts of bangCurves) {
        strands.push(
          buildTaperedTube(
            pts.map(([x, y, z]) => new THREE.Vector3(headPos.x + x * hs, headCenterY + y * hs, headPos.z + z * hs)),
            (t) => (0.013 * (1 - t * 0.68) + 0.002) * hs,
            10,
            7,
            0.55,
          ),
        );
      }

      // Temple & sideburn curls framing the ears
      for (const sign of [1, -1]) {
        strands.push(
          buildTaperedTube(
            [
              new THREE.Vector3(headPos.x + sign * 0.084 * hs, headCenterY + 0.048 * hs, headPos.z + 0.036 * hs),
              new THREE.Vector3(headPos.x + sign * 0.099 * hs, headCenterY + 0.02 * hs, headPos.z + 0.024 * hs),
              new THREE.Vector3(headPos.x + sign * 0.098 * hs, headCenterY - 0.012 * hs, headPos.z + 0.014 * hs),
            ],
            (t) => (0.013 * (1 - t * 0.62) + 0.002) * hs,
            10,
            7,
            0.65,
          ),
        );

        // Outward wavy flick behind ear
        strands.push(
          buildTaperedTube(
            [
              new THREE.Vector3(headPos.x + sign * 0.092 * hs, headCenterY + 0.028 * hs, headPos.z - 0.025 * hs),
              new THREE.Vector3(headPos.x + sign * 0.11 * hs, headCenterY + 0.004 * hs, headPos.z - 0.045 * hs),
              new THREE.Vector3(headPos.x + sign * 0.122 * hs, headCenterY - 0.014 * hs, headPos.z - 0.056 * hs),
            ],
            (t) => (0.014 * (1 - t * 0.72) + 0.002) * hs,
            10,
            7,
            0.7,
          ),
        );
      }

      // Back wavy nape curls
      for (let i = -3; i <= 3; i++) {
        const xOff = i * 0.024;
        const zOff = -0.094 + Math.abs(i) * 0.008;
        strands.push(
          buildTaperedTube(
            [
              new THREE.Vector3(headPos.x + xOff * hs, headCenterY + 0.024 * hs, headPos.z + zOff * hs),
              new THREE.Vector3(headPos.x + xOff * 1.08 * hs, headCenterY - 0.018 * hs, headPos.z + (zOff - 0.012) * hs),
              new THREE.Vector3(headPos.x + xOff * 1.15 * hs, headCenterY - 0.048 * hs, headPos.z + (zOff - 0.022) * hs),
            ],
            (t) => (0.016 * (1 - t * 0.68) + 0.002) * hs,
            10,
            7,
            0.7,
          ),
        );
      }
    } else if (def.hairStyle === 'layered_bob') {
      for (let i = 0; i < 10; i++) {
        const angle = (i / 10) * Math.PI * 1.4 + Math.PI * 0.8;
        const cx = Math.cos(angle) * 0.104 * hs;
        const cz = Math.sin(angle) * 0.104 * hs;
        strands.push(
          buildTaperedTube(
            [
              new THREE.Vector3(headPos.x + cx * 0.9, headCenterY + 0.05 * hs, headPos.z + cz * 0.9),
              new THREE.Vector3(headPos.x + cx * 1.06, headCenterY - 0.01 * hs, headPos.z + cz * 1.06),
              new THREE.Vector3(headPos.x + cx * 1.02, headCenterY - 0.075 * hs, headPos.z + cz * 1.02),
            ],
            (t) => (0.017 * (1 - t * 0.55) + 0.003) * hs,
            10,
            7,
          ),
        );
      }
    } else {
      for (let i = -2; i <= 2; i++) {
        const xOff = i * 0.026;
        strands.push(
          buildTaperedTube(
            [
              new THREE.Vector3(headPos.x + xOff * hs, headCenterY + 0.03 * hs, headPos.z - 0.09 * hs),
              new THREE.Vector3(headPos.x + xOff * hs, headCenterY - 0.025 * hs, headPos.z - 0.098 * hs),
            ],
            (t) => (0.015 * (1 - t * 0.6) + 0.003) * hs,
            8,
            6,
          ),
        );
      }
    }

    return CharacterSkinningSystem.mergeGeometries(strands);
  }
}
