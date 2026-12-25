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
  eyelashGeometry: THREE.BufferGeometry;
}

/**
 * Builds an expressive hybrid anime + semi-realistic 3D head
 * with sculpted jawline, chin, cheeks, nose bridge/tip, ears,
 * almond eyes with upper lash lines, thick arched eyebrows, and smiling lips.
 */
export class HeadGeometryFactory {
  static build(def: CharacterDefinition, rig: HumanoidRig): HeadGeometryResult {
    const headPos = rig.bindPositions.head;
    const hs = def.proportions.headScale;
    const f = def.facial;

    // 1. Sculpted cranium + jaw + chin + cheekbones
    const cranium = new THREE.SphereGeometry(0.11 * hs, 32, 28);
    const posAttr = cranium.getAttribute('position');
    const v = new THREE.Vector3();

    for (let i = 0; i < posAttr.count; i++) {
      v.fromBufferAttribute(posAttr, i);
      v.x *= f.faceWidth;
      v.y *= f.faceLength * 1.15;

      // Subtle brow ridge
      if (v.z > 0.06 && v.y > 0.01 && v.y < 0.045) {
        v.z += 0.006;
      }

      // Eye socket slight recess for natural anime/semi-real depth
      if (v.z > 0.075 && v.y > -0.008 && v.y < 0.024 && Math.abs(v.x) > 0.02 && Math.abs(v.x) < 0.062) {
        v.z -= 0.0065;
      }

      // Taper lower half into a defined jaw & chin
      if (v.y < 0) {
        const t = Math.min(1, Math.abs(v.y) / (0.125 * hs));
        const jawTaper = THREE.MathUtils.lerp(1.0, 0.54 * f.jawWidth, Math.pow(t, 1.25));
        v.x *= jawTaper;
        if (v.z > 0) {
          v.z *= THREE.MathUtils.lerp(1.0, 0.8 * f.chinLength, t * 0.68);
          v.y -= t * 0.015 * f.chinLength;
        } else {
          v.z *= THREE.MathUtils.lerp(1.0, 0.62, t);
        }
      }

      // Cheekbone definition
      if (v.z > 0.035 && v.y > -0.035 && v.y < 0.015 && Math.abs(v.x) > 0.045) {
        v.z += 0.007;
        v.x += Math.sign(v.x) * 0.003;
      }

      posAttr.setXYZ(i, v.x, v.y, v.z);
    }
    cranium.computeVertexNormals();
    cranium.translate(headPos.x, headPos.y + 0.066 * hs, headPos.z);

    // Sculpted nose: bridge + rounded tip
    const noseBridge = new THREE.BoxGeometry(0.014 * hs, 0.034 * f.noseLength * hs, 0.018 * hs);
    noseBridge.rotateX(THREE.MathUtils.degToRad(-16));
    noseBridge.translate(headPos.x, headPos.y + 0.062 * hs, headPos.z + 0.104 * hs);

    const noseTip = new THREE.SphereGeometry(0.0125 * hs, 10, 10);
    noseTip.scale(1.18, 0.78, 0.95);
    noseTip.translate(headPos.x, headPos.y + 0.044 * hs, headPos.z + 0.114 * hs);

    // Ears with natural angle
    const leftEar = new THREE.SphereGeometry(0.021 * hs, 12, 10);
    leftEar.scale(0.42, 1.18, 0.72);
    leftEar.rotateY(THREE.MathUtils.degToRad(14));
    leftEar.translate(headPos.x + 0.105 * f.faceWidth * hs, headPos.y + 0.058 * hs, headPos.z - 0.005);

    const rightEar = new THREE.SphereGeometry(0.021 * hs, 12, 10);
    rightEar.scale(0.42, 1.18, 0.72);
    rightEar.rotateY(THREE.MathUtils.degToRad(-14));
    rightEar.translate(headPos.x - 0.105 * f.faceWidth * hs, headPos.y + 0.058 * hs, headPos.z - 0.005);

    const headSkinGeometry = CharacterSkinningSystem.mergeGeometries([
      cranium,
      noseBridge,
      noseTip,
      leftEar,
      rightEar,
    ]);

    // 2. Expressive Almond Eyes (Sclera, Iris, Upper Lash Line) & Arched Eyebrows
    const eyeX = 0.04 * f.eyeSpacing * hs;
    const eyeY = headPos.y + 0.073 * hs;
    const eyeZ = headPos.z + 0.092 * hs;

    const scleraParts: THREE.BufferGeometry[] = [];
    const irisParts: THREE.BufferGeometry[] = [];
    const browParts: THREE.BufferGeometry[] = [];
    const lashParts: THREE.BufferGeometry[] = [];

    for (const sign of [1, -1]) {
      const sclera = new THREE.SphereGeometry(0.0155 * f.eyeSize * hs, 14, 12);
      sclera.scale(1.22, 0.72, 0.5);
      sclera.rotateY(THREE.MathUtils.degToRad(sign * 10));
      sclera.translate(headPos.x + sign * eyeX, eyeY, eyeZ);
      scleraParts.push(sclera);

      const iris = new THREE.SphereGeometry(0.0092 * f.eyeSize * hs, 14, 12);
      iris.scale(1.0, 1.04, 0.44);
      iris.translate(headPos.x + sign * eyeX, eyeY, eyeZ + 0.0068 * hs);
      irisParts.push(iris);

      // Upper eyelid / lash arch
      const lash = new THREE.TorusGeometry(0.0165 * f.eyeSize * hs, 0.0022 * hs, 6, 12, Math.PI * 0.85);
      lash.rotateZ(THREE.MathUtils.degToRad(14));
      lash.scale(1.15, 0.55, 0.6);
      lash.translate(headPos.x + sign * eyeX, eyeY + 0.0025 * hs, eyeZ + 0.0075 * hs);
      lashParts.push(lash);

      // Thick arched eyebrow (inner + outer segment)
      const browInner = new THREE.BoxGeometry(0.022 * hs, 0.0062 * hs, 0.008 * hs);
      browInner.rotateZ(THREE.MathUtils.degToRad(sign * (f.browAngleDeg - 4)));
      browInner.translate(headPos.x + sign * (eyeX - 0.007 * hs), eyeY + 0.022 * hs, eyeZ + 0.007 * hs);
      browParts.push(browInner);

      const browOuter = new THREE.BoxGeometry(0.018 * hs, 0.0052 * hs, 0.007 * hs);
      browOuter.rotateZ(THREE.MathUtils.degToRad(sign * (f.browAngleDeg + 12)));
      browOuter.translate(headPos.x + sign * (eyeX + 0.01 * hs), eyeY + 0.021 * hs, eyeZ + 0.004 * hs);
      browParts.push(browOuter);
    }

    // 3. Confident Subtle Smile (upper & lower lip curve)
    const upperLip = new THREE.TorusGeometry(0.02 * f.mouthWidth * hs, 0.0034 * hs, 6, 12, Math.PI * 0.78);
    upperLip.rotateZ(THREE.MathUtils.degToRad(-160));
    upperLip.scale(1.0, 0.48, 0.7);
    upperLip.translate(headPos.x, headPos.y + 0.021 * hs, headPos.z + 0.1 * hs);

    const lowerLip = new THREE.TorusGeometry(0.017 * f.mouthWidth * hs, 0.0038 * hs, 6, 12, Math.PI * 0.72);
    lowerLip.rotateZ(THREE.MathUtils.degToRad(-155));
    lowerLip.scale(1.0, 0.45, 0.7);
    lowerLip.translate(headPos.x, headPos.y + 0.014 * hs, headPos.z + 0.099 * hs);

    const lipGeometry = CharacterSkinningSystem.mergeGeometries([upperLip, lowerLip]);

    return {
      headSkinGeometry,
      scleraGeometry: CharacterSkinningSystem.mergeGeometries(scleraParts),
      irisGeometry: CharacterSkinningSystem.mergeGeometries(irisParts),
      browGeometry: CharacterSkinningSystem.mergeGeometries(browParts),
      lipGeometry,
      eyelashGeometry: CharacterSkinningSystem.mergeGeometries(lashParts),
    };
  }
}
