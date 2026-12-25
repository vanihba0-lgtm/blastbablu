import * as THREE from 'three';
import { type CharacterDefinition } from '../definitions/CharacterDefinition';
import { type HumanoidRig } from '../rig/HumanoidSkeletonFactory';
import { CharacterSkinningSystem } from '../rig/CharacterSkinningSystem';

export interface AccessoryGeometryResult {
  capDome?: THREE.BufferGeometry;
  capBadge?: THREE.BufferGeometry;
  leftWristBracelet?: THREE.BufferGeometry;
  rightWristKada?: THREE.BufferGeometry;
}

/**
 * Generates fixed character accessories (green cap with '26',
 * anatomical left wrist beaded bracelet, anatomical right wrist silver kada).
 */
export class AccessoryGeometryFactory {
  static build(def: CharacterDefinition, rig: HumanoidRig): AccessoryGeometryResult {
    const result: AccessoryGeometryResult = {};
    const hs = def.proportions.headScale;

    if (def.accessories.cap) {
      const headPos = rig.bindPositions.head;
      const dome = new THREE.SphereGeometry(0.123 * hs, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.54);
      dome.scale(def.facial.faceWidth * 1.05, 0.96, 1.08);
      dome.rotateX(THREE.MathUtils.degToRad(-8));
      dome.translate(headPos.x, headPos.y + 0.088 * hs, headPos.z - 0.004);

      // Curved visor
      const visor = new THREE.CylinderGeometry(0.122 * hs, 0.128 * hs, 0.012 * hs, 16, 1, false, -Math.PI * 0.36, Math.PI * 0.72);
      visor.scale(0.95, 1, 1.35);
      visor.rotateX(THREE.MathUtils.degToRad(10));
      visor.translate(headPos.x, headPos.y + 0.105 * hs, headPos.z + 0.068 * hs);

      result.capDome = CharacterSkinningSystem.mergeGeometries([dome, visor]);

      // Front '26' emblem
      const badge = new THREE.CircleGeometry(0.032 * hs, 18);
      badge.translate(headPos.x, headPos.y + 0.145 * hs, headPos.z + 0.124 * hs);
      result.capBadge = badge;
    }

    if (def.accessories.leftWrist?.type === 'beaded_bracelet') {
      const wrist = rig.bindPositions.leftWrist;
      const beads: THREE.BufferGeometry[] = [];
      const count = 14;
      const radius = 0.034;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        const bead = new THREE.SphereGeometry(0.0068, 8, 8);
        bead.translate(
          wrist.x + Math.cos(angle) * radius,
          wrist.y + 0.01,
          wrist.z + Math.sin(angle) * radius,
        );
        beads.push(bead);
      }
      result.leftWristBracelet = CharacterSkinningSystem.mergeGeometries(beads);
    }

    if (def.accessories.rightWrist?.type === 'silver_kada') {
      const wrist = rig.bindPositions.rightWrist;
      const kada = new THREE.TorusGeometry(0.035, 0.0058, 10, 24);
      kada.rotateX(Math.PI * 0.5);
      kada.translate(wrist.x, wrist.y + 0.012, wrist.z);
      result.rightWristKada = kada;
    }

    return result;
  }
}
