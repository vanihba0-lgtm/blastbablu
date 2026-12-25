import * as THREE from 'three';
import { type CharacterDefinition } from '../definitions/CharacterDefinition';
import { type HumanoidRig } from '../rig/HumanoidSkeletonFactory';
import { CharacterSkinningSystem } from '../rig/CharacterSkinningSystem';
import { buildLoftedGeometry, buildTaperedTube, type LoftRing } from './LoftedMeshBuilder';

/**
 * Generates continuous, anatomically lofted skin geometry:
 * - Smooth neck-to-trapezius-to-collarbone transition
 * - Continuous sculpted arm (deltoid -> bicep -> elbow -> forearm -> wrist)
 * - Sculpted palm and 5 curved articulated fingers per hand
 * - Continuous ankle transition
 */
export class BodyGeometryFactory {
  static buildSkinGeometry(def: CharacterDefinition, rig: HumanoidRig): THREE.BufferGeometry {
    const p = rig.bindPositions;
    const bulk = def.proportions.muscleBulk;
    const shW = def.proportions.shoulderWidth;
    const chestD = def.proportions.chestDepth;
    const parts: THREE.BufferGeometry[] = [];

    // 1. Continuous Neck -> Trapezius -> Upper Chest Collarbone
    const neckTop = p.head.clone().add(new THREE.Vector3(0, 0.02, 0));
    const neckMid = p.neck.clone();
    const chestTop = p.chest.clone().add(new THREE.Vector3(0, 0.145, 0));
    const chestMid = p.chest.clone().add(new THREE.Vector3(0, 0.08, 0));

    const neckTorsoRings: LoftRing[] = [
      { center: neckTop, rx: 0.052, rz: 0.054 },
      { center: neckMid, rx: 0.056, rz: 0.056 },
      { center: neckMid.clone().lerp(chestTop, 0.55), rx: 0.072 * shW, rz: 0.062 },
      { center: chestTop, rx: 0.122 * shW, rz: 0.082 * chestD },
      { center: chestMid, rx: 0.148 * shW, rz: 0.098 * chestD },
    ];
    parts.push(buildLoftedGeometry(neckTorsoRings, 22));

    // 2. Continuous Lofted Arms (Deltoid -> Bicep -> Elbow -> Forearm -> Wrist)
    for (const side of ['left', 'right'] as const) {
      const sign = side === 'left' ? 1 : -1;
      const clavicle = p[`${side}Clavicle`];
      const upperArm = p[`${side}UpperArm`];
      const elbow = p[`${side}Forearm`];
      const wrist = p[`${side}Wrist`];
      const hand = p[`${side}Hand`];
      const fingers = p[`${side}Fingers`];

      const armRings: LoftRing[] = [
        // Shoulder root tucked cleanly inside sleeve & torso
        {
          center: clavicle.clone().lerp(upperArm, 0.55).add(new THREE.Vector3(0, 0.018, 0)),
          rx: 0.052 * bulk,
          rz: 0.055 * bulk,
        },
        // Deltoid peak
        {
          center: upperArm.clone().add(new THREE.Vector3(sign * 0.008, -0.02, 0)),
          rx: 0.052 * bulk,
          rz: 0.054 * bulk,
        },
        // Mid bicep (just below short-sleeve hem)
        {
          center: upperArm.clone().lerp(elbow, 0.52),
          rx: 0.044 * bulk,
          rz: 0.046 * bulk,
        },
        // Elbow joint
        {
          center: elbow,
          rx: 0.037 * bulk,
          rz: 0.038 * bulk,
        },
        // Upper forearm (brachioradialis fullness)
        {
          center: elbow.clone().lerp(wrist, 0.28).add(new THREE.Vector3(0, 0, 0.004)),
          rx: 0.04 * bulk,
          rz: 0.042 * bulk,
        },
        // Lower forearm taper
        {
          center: elbow.clone().lerp(wrist, 0.72),
          rx: 0.031 * bulk,
          rz: 0.03 * bulk,
        },
        // Wrist (slightly flattened oval)
        {
          center: wrist,
          rx: 0.027,
          rz: 0.021,
        },
        // Palm base
        {
          center: wrist.clone().lerp(hand, 0.65).add(new THREE.Vector3(0, 0, 0.003)),
          rx: 0.032,
          rz: 0.016,
        },
        // Knuckle ridge
        {
          center: hand.clone().add(new THREE.Vector3(0, -0.028, 0.006)),
          rx: 0.034,
          rz: 0.013,
        },
        // Closed palm tip
        {
          center: hand.clone().add(new THREE.Vector3(0, -0.038, 0.007)),
          rx: 0.008,
          rz: 0.004,
        },
      ];
      parts.push(buildLoftedGeometry(armRings, 18));

      // 5 Sculpted, naturally curved fingers
      const fingerSpecs = [
        { xOff: -0.022, len: 0.056, r: 0.0066 },
        { xOff: -0.007, len: 0.064, r: 0.0068 },
        { xOff: 0.008, len: 0.06, r: 0.0066 },
        { xOff: 0.022, len: 0.05, r: 0.0058 },
      ];

      for (const f of fingerSpecs) {
        const base = new THREE.Vector3(hand.x + f.xOff * sign, hand.y - 0.032, hand.z + 0.006);
        const mid = new THREE.Vector3(base.x, base.y - f.len * 0.52, base.z + 0.006);
        const tip = new THREE.Vector3(base.x - sign * 0.004, fingers.y - f.len * 0.45, base.z + 0.015);
        parts.push(
          buildTaperedTube(
            [base, mid, tip],
            (t) => f.r * (1 - t * 0.35),
            8,
            7,
          ),
        );
      }

      // Thumb
      const thumbBase = new THREE.Vector3(hand.x - sign * 0.024, hand.y - 0.004, hand.z + 0.012);
      const thumbMid = new THREE.Vector3(hand.x - sign * 0.036, hand.y - 0.028, hand.z + 0.024);
      const thumbTip = new THREE.Vector3(hand.x - sign * 0.034, hand.y - 0.048, hand.z + 0.031);
      parts.push(
        buildTaperedTube(
          [thumbBase, thumbMid, thumbTip],
          (t) => 0.0082 * (1 - t * 0.32),
          8,
          7,
        ),
      );
    }

    // 3. Continuous Ankles
    for (const side of ['left', 'right'] as const) {
      const ankle = p[`${side}Ankle`];
      const foot = p[`${side}Foot`];
      const ankleRings: LoftRing[] = [
        { center: ankle.clone().add(new THREE.Vector3(0, 0.06, 0)), rx: 0.044, rz: 0.045 },
        { center: ankle, rx: 0.038, rz: 0.042 },
        { center: foot.clone().add(new THREE.Vector3(0, 0.015, -0.01)), rx: 0.04, rz: 0.055 },
      ];
      parts.push(buildLoftedGeometry(ankleRings, 14));
    }

    return CharacterSkinningSystem.mergeGeometries(parts);
  }
}
