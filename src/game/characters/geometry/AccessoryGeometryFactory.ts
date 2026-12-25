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
 * Generates fixed character accessories:
 * - Olive-sage 6-panel baseball cap with curved visor, top button, back strap, and curved front '26' emblem
 * - Black beaded bracelet on anatomical LEFT wrist (+X)
 * - Silver kada on anatomical RIGHT wrist (-X)
 */
export class AccessoryGeometryFactory {
  static build(def: CharacterDefinition, rig: HumanoidRig): AccessoryGeometryResult {
    const result: AccessoryGeometryResult = {};
    const hs = def.proportions.headScale;

    if (def.accessories.cap) {
      const headPos = rig.bindPositions.head;
      const capParts: THREE.BufferGeometry[] = [];

      // Main cap dome
      const dome = new THREE.SphereGeometry(0.123 * hs, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52);
      dome.scale(def.facial.faceWidth * 1.04, 0.94, 1.08);
      dome.rotateX(THREE.MathUtils.degToRad(-9));
      dome.translate(headPos.x, headPos.y + 0.092 * hs, headPos.z - 0.005);
      capParts.push(dome);

      // Top cap button
      const button = new THREE.SphereGeometry(0.012 * hs, 10, 8);
      button.scale(1, 0.55, 1);
      button.translate(headPos.x, headPos.y + 0.207 * hs, headPos.z - 0.022 * hs);
      capParts.push(button);

      // Curved baseball visor
      const visor = new THREE.CylinderGeometry(
        0.122 * hs,
        0.129 * hs,
        0.011 * hs,
        20,
        1,
        false,
        -Math.PI * 0.35,
        Math.PI * 0.7,
      );
      visor.scale(0.94, 1, 1.38);
      visor.rotateX(THREE.MathUtils.degToRad(8));
      visor.translate(headPos.x, headPos.y + 0.106 * hs, headPos.z + 0.068 * hs);
      capParts.push(visor);

      // Back adjustable strap (visible in turnaround_back)
      const strap = new THREE.BoxGeometry(0.068 * hs, 0.016 * hs, 0.014 * hs);
      strap.translate(headPos.x, headPos.y + 0.092 * hs, headPos.z - 0.125 * hs);
      capParts.push(strap);

      result.capDome = CharacterSkinningSystem.mergeGeometries(capParts);

      // Curved front '26' panel patch sitting flush on the cap front
      const badge = new THREE.CylinderGeometry(
        0.1245 * hs,
        0.1255 * hs,
        0.062 * hs,
        16,
        1,
        true,
        -0.36,
        0.72,
      );
      badge.rotateX(THREE.MathUtils.degToRad(-18));
      badge.translate(headPos.x, headPos.y + 0.145 * hs, headPos.z - 0.002);
      result.capBadge = badge;
    }

    if (def.accessories.leftWrist?.type === 'beaded_bracelet') {
      const wrist = rig.bindPositions.leftWrist;
      const beads: THREE.BufferGeometry[] = [];
      const count = 14;
      const radius = 0.034;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        const bead = new THREE.SphereGeometry(0.0072, 10, 8);
        bead.translate(
          wrist.x + Math.cos(angle) * radius,
          wrist.y + 0.012,
          wrist.z + Math.sin(angle) * radius,
        );
        beads.push(bead);
      }
      result.leftWristBracelet = CharacterSkinningSystem.mergeGeometries(beads);
    }

    if (def.accessories.rightWrist?.type === 'silver_kada') {
      const wrist = rig.bindPositions.rightWrist;
      const kada = new THREE.TorusGeometry(0.036, 0.0064, 12, 26);
      kada.rotateX(Math.PI * 0.5);
      kada.translate(wrist.x, wrist.y + 0.013, wrist.z);
      result.rightWristKada = kada;
    }

    return result;
  }
}
