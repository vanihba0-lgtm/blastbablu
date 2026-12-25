import * as THREE from 'three';
import { type CharacterDefinition } from '../definitions/CharacterDefinition';
import { type HumanoidRig } from '../rig/HumanoidSkeletonFactory';
import { CharacterSkinningSystem } from '../rig/CharacterSkinningSystem';

function makeLimbSegment(
  start: THREE.Vector3,
  end: THREE.Vector3,
  rTop: number,
  rBottom: number,
  radialSegments = 14,
  heightSegments = 4,
): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(end, start);
  const len = Math.max(dir.length(), 0.01);
  const geom = new THREE.CylinderGeometry(rTop, rBottom, len, radialSegments, heightSegments);
  const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
  const quat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.clone().normalize(),
  );
  // Note: CylinderGeometry top is +Y, so we orient +Y from end -> start
  quat.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize());
  const mat = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
  geom.applyMatrix4(mat);
  return geom;
}

function makeJointSphere(pos: THREE.Vector3, radius: number, segs = 12): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(radius, segs, segs);
  g.translate(pos.x, pos.y, pos.z);
  return g;
}

/**
 * Generates smooth, balanced human-proportion body meshes (neck, torso core,
 * arms, hands, fingers, legs) ready for skeletal skinning.
 */
export class BodyGeometryFactory {
  static buildSkinGeometry(def: CharacterDefinition, rig: HumanoidRig): THREE.BufferGeometry {
    const p = rig.bindPositions;
    const bulk = def.proportions.muscleBulk;
    const parts: THREE.BufferGeometry[] = [];

    // Neck
    parts.push(makeLimbSegment(p.head, p.chest.clone().add(new THREE.Vector3(0, 0.16, 0)), 0.052, 0.062, 14, 3));

    // Upper chest / collarbone bridge (visible at neckline)
    const chestCollar = new THREE.SphereGeometry(0.115 * def.proportions.shoulderWidth, 16, 12);
    chestCollar.scale(1.15, 0.58, 0.72 * def.proportions.chestDepth);
    chestCollar.translate(p.chest.x, p.chest.y + 0.12, p.chest.z);
    parts.push(chestCollar);

    // Arms (Left & Right)
    for (const side of ['left', 'right'] as const) {
      const upperArm = p[`${side}UpperArm`];
      const forearm = p[`${side}Forearm`];
      const wrist = p[`${side}Wrist`];
      const hand = p[`${side}Hand`];
      const fingers = p[`${side}Fingers`];

      // Deltoid cap
      parts.push(makeJointSphere(upperArm, 0.056 * bulk, 12));
      // Upper arm
      parts.push(makeLimbSegment(upperArm, forearm, 0.048 * bulk, 0.04 * bulk, 12, 4));
      // Elbow
      parts.push(makeJointSphere(forearm, 0.039 * bulk, 10));
      // Forearm
      parts.push(makeLimbSegment(forearm, wrist, 0.04 * bulk, 0.029 * bulk, 12, 4));
      // Wrist
      parts.push(makeJointSphere(wrist, 0.028, 10));

      // Palm
      const palm = new THREE.BoxGeometry(0.052, 0.072, 0.026, 2, 2, 2);
      palm.translate(hand.x, hand.y - 0.015, hand.z + 0.004);
      parts.push(palm);

      // 4 main fingers + thumb
      const sign = side === 'left' ? 1 : -1;
      for (let f = 0; f < 4; f++) {
        const fx = fingers.x + (f - 1.5) * 0.013;
        const fingerStart = new THREE.Vector3(fx, hand.y - 0.045, hand.z + 0.004);
        const fingerEnd = new THREE.Vector3(fx, fingers.y - 0.038, fingers.z + 0.008);
        parts.push(makeLimbSegment(fingerStart, fingerEnd, 0.0068, 0.0052, 6, 2));
      }
      const thumbStart = new THREE.Vector3(hand.x - sign * 0.026, hand.y - 0.005, hand.z + 0.014);
      const thumbEnd = new THREE.Vector3(hand.x - sign * 0.038, hand.y - 0.045, hand.z + 0.028);
      parts.push(makeLimbSegment(thumbStart, thumbEnd, 0.008, 0.006, 6, 2));
    }

    // Ankles (visible between jogger cuff and shoe)
    for (const side of ['left', 'right'] as const) {
      const ankle = p[`${side}Ankle`];
      parts.push(makeLimbSegment(ankle.clone().add(new THREE.Vector3(0, 0.05, 0)), ankle, 0.044, 0.038, 12, 2));
    }

    return CharacterSkinningSystem.mergeGeometries(parts);
  }
}
