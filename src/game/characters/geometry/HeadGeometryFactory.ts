import * as THREE from 'three';
import { type CharacterDefinition } from '../definitions/CharacterDefinition';
import { type HumanoidRig } from '../rig/HumanoidSkeletonFactory';
import { CharacterSkinningSystem } from '../rig/CharacterSkinningSystem';

export interface HeadGeometryResult {
  headSkinGeometry: THREE.BufferGeometry;
  scleraGeometry: THREE.BufferGeometry;
  irisGeometry: THREE.BufferGeometry;
  browGeometry: THREE.BufferGeometry;
  lipGeometry: THREE.BufferGeometry;
}

/**
 * Builds an expressive hybrid anime + semi-realistic 3D head
 * with sculpted jawline, chin, cheeks, nose, ears, eyes, eyebrows, and lips.
 */
export class HeadGeometryFactory {
  static build(def: CharacterDefinition, rig: HumanoidRig): HeadGeometryResult {
    const headPos = rig.bindPositions.head;
    const hs = def.proportions.headScale;
    const f = def.facial;

    // 1. Sculpted head sphere with anime/semi-realistic jaw & chin taper
    const cranium = new THREE.SphereGeometry(0.112 * hs, 28, 24);
    const posAttr = cranium.getAttribute('position');
    const v = new THREE.Vector3();

    for (let i = 0; i < posAttr.count; i++) {
      v.fromBufferAttribute(posAttr, i);
      // Scale width & length
      v.x *= f.faceWidth;
      v.y *= f.faceLength * 1.14;

      // Taper lower half into a clean jaw and chin
      if (v.y < 0) {
        const t = Math.min(1, Math.abs(v.y) / (0.125 * hs));
        const jawTaper = THREE.MathUtils.lerp(1.0, 0.56 * f.jawWidth, Math.pow(t, 1.3));
        v.x *= jawTaper;
        if (v.z > 0) {
          // Slight forward chin projection
          v.z *= THREE.MathUtils.lerp(1.0, 0.78 * f.chinLength, t * 0.7);
          v.y -= t * 0.014 * f.chinLength;
        } else {
          v.z *= THREE.MathUtils.lerp(1.0, 0.65, t);
        }
      }
      // Subtle cheek fullness
      if (v.z > 0.04 && v.y > -0.04 && v.y < 0.02) {
        v.z += 0.008;
      }
      posAttr.setXYZ(i, v.x, v.y, v.z);
    }
    cranium.computeVertexNormals();
    cranium.translate(headPos.x, headPos.y + 0.065 * hs, headPos.z);

    // Nose bridge + tip
    const nose = new THREE.ConeGeometry(0.013 * hs, 0.036 * f.noseLength * hs, 8);
    nose.rotateX(THREE.MathUtils.degToRad(68));
    nose.translate(headPos.x, headPos.y + 0.055 * hs, headPos.z + 0.112 * hs);

    // Ears
    const leftEar = new THREE.SphereGeometry(0.022 * hs, 10, 10);
    leftEar.scale(0.45, 1.15, 0.7);
    leftEar.translate(headPos.x + 0.106 * f.faceWidth * hs, headPos.y + 0.058 * hs, headPos.z - 0.006);

    const rightEar = new THREE.SphereGeometry(0.022 * hs, 10, 10);
    rightEar.scale(0.45, 1.15, 0.7);
    rightEar.translate(headPos.x - 0.106 * f.faceWidth * hs, headPos.y + 0.058 * hs, headPos.z - 0.006);

    const headSkinGeometry = CharacterSkinningSystem.mergeGeometries([
      cranium,
      nose,
      leftEar,
      rightEar,
    ]);

    // 2. Expressive Eyes (Sclera + Iris)
    const eyeX = 0.041 * f.eyeSpacing * hs;
    const eyeY = headPos.y + 0.072 * hs;
    const eyeZ = headPos.z + 0.095 * hs;

    const scleraParts: THREE.BufferGeometry[] = [];
    const irisParts: THREE.BufferGeometry[] = [];
    const browParts: THREE.BufferGeometry[] = [];

    for (const sign of [1, -1]) {
      const sclera = new THREE.SphereGeometry(0.016 * f.eyeSize * hs, 14, 12);
      sclera.scale(1.18, 0.85, 0.55);
      sclera.translate(headPos.x + sign * eyeX, eyeY, eyeZ);
      scleraParts.push(sclera);

      const iris = new THREE.SphereGeometry(0.0095 * f.eyeSize * hs, 12, 10);
      iris.scale(1.0, 1.1, 0.45);
      iris.translate(headPos.x + sign * eyeX, eyeY, eyeZ + 0.007 * hs);
      irisParts.push(iris);

      // Eyebrow
      const brow = new THREE.BoxGeometry(0.032 * hs, 0.0055 * hs, 0.008 * hs);
      brow.rotateZ(THREE.MathUtils.degToRad(sign * f.browAngleDeg));
      brow.translate(headPos.x + sign * eyeX, eyeY + 0.024 * hs, eyeZ + 0.006 * hs);
      browParts.push(brow);
    }

    // 3. Mouth / Lips
    const mouth = new THREE.BoxGeometry(0.036 * f.mouthWidth * hs, 0.0075 * hs, 0.01 * hs);
    mouth.translate(headPos.x, headPos.y + 0.018 * hs, headPos.z + 0.102 * hs);

    return {
      headSkinGeometry,
      scleraGeometry: CharacterSkinningSystem.mergeGeometries(scleraParts),
      irisGeometry: CharacterSkinningSystem.mergeGeometries(irisParts),
      browGeometry: CharacterSkinningSystem.mergeGeometries(browParts),
      lipGeometry: mouth,
    };
  }
}
