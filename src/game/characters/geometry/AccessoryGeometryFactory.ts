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
 * - Olive-sage 6-panel baseball cap sitting naturally above the forehead & eyebrows
 * - Curved front '26' panel patch
 * - Black beaded bracelet on anatomical LEFT wrist (+X)
 * - Silver kada on anatomical RIGHT wrist (-X)
 */
export class AccessoryGeometryFactory {
  static build(def: CharacterDefinition, rig: HumanoidRig): AccessoryGeometryResult {
    const result: AccessoryGeometryResult = {};
    const hs = def.proportions.headScale;
    const headPos = rig.bindPositions.head;
    const headCenterY = headPos.y + 0.072 * hs;

    if (def.accessories.cap) {
      const capParts: THREE.BufferGeometry[] = [];

      // Main cap crown (positioned high enough that brow & eyes are 100% clear)
      const dome = new THREE.SphereGeometry(0.116 * hs, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.5);
      dome.scale(def.facial.faceWidth * 1.01, 0.92, 1.07);
      dome.rotateX(THREE.MathUtils.degToRad(-14));
      dome.translate(headPos.x, headCenterY + 0.044 * hs, headPos.z - 0.008 * hs);
      capParts.push(dome);

      // Top cap button
      const button = new THREE.SphereGeometry(0.011 * hs, 10, 8);
      button.scale(1, 0.5, 1);
      button.translate(headPos.x, headCenterY + 0.149 * hs, headPos.z - 0.032 * hs);
      capParts.push(button);

      // Smooth curved baseball visor projecting forward above forehead bangs
      const visor = new THREE.CylinderGeometry(
        0.115 * hs,
        0.123 * hs,
        0.008 * hs,
        24,
        1,
        false,
        -Math.PI * 0.34,
        Math.PI * 0.68,
      );
      visor.scale(0.95, 1, 1.38);
      visor.rotateX(THREE.MathUtils.degToRad(4));
      visor.translate(headPos.x, headCenterY + 0.056 * hs, headPos.z + 0.064 * hs);
      capParts.push(visor);

      // Back adjustable strap
      const strap = new THREE.BoxGeometry(0.064 * hs, 0.015 * hs, 0.012 * hs);
      strap.translate(headPos.x, headCenterY + 0.025 * hs, headPos.z - 0.122 * hs);
      capParts.push(strap);

      result.capDome = CharacterSkinningSystem.mergeGeometries(capParts);

      // Curved front '26' panel patch sitting flush on the front crown
      const badge = new THREE.CylinderGeometry(
        0.1185 * hs,
        0.1195 * hs,
        0.054 * hs,
        20,
        1,
        true,
        -0.34,
        0.68,
      );
      badge.rotateX(THREE.MathUtils.degToRad(-22));
      badge.translate(headPos.x, headCenterY + 0.095 * hs, headPos.z - 0.005 * hs);
      result.capBadge = badge;
    }

    if (def.accessories.leftWrist?.type === 'beaded_bracelet') {
      const wrist = rig.bindPositions.leftWrist;
      const beads: THREE.BufferGeometry[] = [];
      const count = 14;
      const radius = 0.032;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        const bead = new THREE.SphereGeometry(0.0068, 10, 8);
        bead.translate(
          wrist.x + Math.cos(angle) * radius,
          wrist.y + 0.014,
          wrist.z + Math.sin(angle) * radius,
        );
        beads.push(bead);
      }
      result.leftWristBracelet = CharacterSkinningSystem.mergeGeometries(beads);
    }

    if (def.accessories.rightWrist?.type === 'silver_kada') {
      const wrist = rig.bindPositions.rightWrist;
      const kada = new THREE.TorusGeometry(0.034, 0.006, 12, 26);
      kada.rotateX(Math.PI * 0.5);
      kada.translate(wrist.x, wrist.y + 0.014, wrist.z);
      result.rightWristKada = kada;
    }

    return result;
  }
}
