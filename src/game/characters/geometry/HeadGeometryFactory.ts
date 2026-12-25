import * as THREE from 'three';
import { type CharacterDefinition } from '../definitions/CharacterDefinition';
import { type HumanoidRig } from '../rig/HumanoidSkeletonFactory';
import { CharacterSkinningSystem } from '../rig/CharacterSkinningSystem';
import { buildTaperedTube } from './LoftedMeshBuilder';

export interface HeadGeometryResult {
  headSkinGeometry: THREE.BufferGeometry;
  scleraGeometry: THREE.BufferGeometry;
  irisGeometry: THREE.BufferGeometry;
  eyelashGeometry: THREE.BufferGeometry;
  browGeometry: THREE.BufferGeometry;
  lipGeometry: THREE.BufferGeometry;
}

function gaussian2D(dx: number, dy: number, sx: number, sy: number): number {
  return Math.exp(-0.5 * ((dx * dx) / (sx * sx) + (dy * dy) / (sy * sy)));
}

/**
 * Builds an organically sculpted hybrid anime + semi-realistic 3D human head:
 * - Natural adult male cranium, temples, cheekbones, and mandibular jaw
 * - Recessed orbital eye sockets with separate almond sclera, domed planar-UV iris,
 *   and upper/lower eyelid contours
 * - Continuous nose bridge, tip, alae, and philtrum
 * - Sculpted upper/lower lips with a warm natural smile
 * - Detailed outer-helix & inner-bowl ears
 */
export class HeadGeometryFactory {
  static build(def: CharacterDefinition, rig: HumanoidRig): HeadGeometryResult {
    const headPos = rig.bindPositions.head;
    const hs = def.proportions.headScale;
    const f = def.facial;

    const headCenterY = headPos.y + 0.074 * hs;
    const eyeX = 0.035 * f.eyeSpacing * hs;
    const eyeY = headCenterY + 0.004 * hs;

    // 1. High-resolution continuous head mesh (64 x 48)
    const headGeo = new THREE.SphereGeometry(0.108 * hs, 64, 48);
    const pos = headGeo.getAttribute('position');
    const uv = headGeo.getAttribute('uv');
    const v = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);

      // Base adult male head proportions
      v.x *= f.faceWidth * 0.97;
      v.y *= f.faceLength * 1.15;
      v.z *= 1.04;

      // Natural adult male jaw & chin (avoid sharp V-cone; keep mandibular width)
      if (v.y < 0) {
        const t = Math.min(1, Math.abs(v.y) / (0.124 * hs));
        const jawCurve = THREE.MathUtils.lerp(1.0, 0.56 * f.jawWidth, Math.pow(t, 1.55));
        v.x *= jawCurve;

        // Subtle gonial (jaw) angle fullness
        const jawCorner = gaussian2D(Math.abs(v.x) / hs - 0.064, v.y / hs + 0.062, 0.018, 0.018);
        v.x += Math.sign(v.x) * jawCorner * 0.008 * hs;

        if (v.z > 0) {
          v.z *= THREE.MathUtils.lerp(1.0, 0.82 * f.chinLength, t * 0.65);
          v.y -= Math.pow(t, 1.5) * 0.011 * f.chinLength;
        } else {
          v.z *= THREE.MathUtils.lerp(1.0, 0.58, t);
        }
      }

      // Front-face anatomical sculpting
      if (v.z > 0.015) {
        const nx = v.x / hs;
        const ny = v.y / hs;

        // Gentle brow ridge
        const browBump =
          (gaussian2D(nx - 0.034, ny - 0.025, 0.024, 0.009) +
            gaussian2D(nx + 0.034, ny - 0.025, 0.024, 0.009)) *
          0.005;
        v.z += browBump * hs;

        // Recessed orbital sockets so sclera sits naturally inside
        const leftSocket = gaussian2D(nx - 0.035, ny - 0.004, 0.019, 0.012);
        const rightSocket = gaussian2D(nx + 0.035, ny - 0.004, 0.019, 0.012);
        v.z -= (leftSocket + rightSocket) * 0.014 * hs;

        // Cheekbones & warm cheek volume
        const cheekL = gaussian2D(nx - 0.052, ny + 0.018, 0.026, 0.022);
        const cheekR = gaussian2D(nx + 0.052, ny + 0.018, 0.026, 0.022);
        v.z += (cheekL + cheekR) * 0.011 * hs;

        // Continuous sculpted nose: bridge + tip + left/right alae + subtle philtrum
        const noseBridge = gaussian2D(nx, ny - 0.004, 0.0085, 0.022) * 0.016;
        const noseTip = gaussian2D(nx, ny + 0.022, 0.0115, 0.01) * 0.023 * f.noseLength;
        const alaeL = gaussian2D(nx - 0.013, ny + 0.026, 0.007, 0.0065) * 0.01;
        const alaeR = gaussian2D(nx + 0.013, ny + 0.026, 0.007, 0.0065) * 0.01;
        const philtrum = gaussian2D(nx, ny + 0.039, 0.005, 0.007) * -0.0025;
        v.z += (noseBridge + noseTip + alaeL + alaeR + philtrum) * hs;

        // Mouth muzzle & chin
        const muzzle = gaussian2D(nx, ny + 0.052, 0.026, 0.016) * 0.008;
        const chin = gaussian2D(nx, ny + 0.088, 0.02, 0.014) * 0.012 * f.chinLength;
        v.z += (muzzle + chin) * hs;
      }

      pos.setXYZ(i, v.x, v.y, v.z);

      if (v.z > 0) {
        const uVal = 0.5 + v.x / (0.22 * hs);
        const vVal = 0.5 + v.y / (0.26 * hs);
        uv.setXY(i, THREE.MathUtils.clamp(uVal, 0.02, 0.98), THREE.MathUtils.clamp(vVal, 0.02, 0.98));
      } else {
        uv.setXY(i, 0.05, 0.85);
      }
    }

    headGeo.computeVertexNormals();
    headGeo.translate(headPos.x, headCenterY, headPos.z);

    // Detailed ears (outer helix + inner concha lobe)
    const earParts: THREE.BufferGeometry[] = [];
    for (const sign of [1, -1]) {
      const outerHelix = buildTaperedTube(
        [
          new THREE.Vector3(headPos.x + sign * 0.097 * hs, headCenterY + 0.017 * hs, headPos.z - 0.002),
          new THREE.Vector3(headPos.x + sign * 0.112 * hs, headCenterY + 0.01 * hs, headPos.z - 0.014),
          new THREE.Vector3(headPos.x + sign * 0.109 * hs, headCenterY - 0.022 * hs, headPos.z - 0.014),
          new THREE.Vector3(headPos.x + sign * 0.098 * hs, headCenterY - 0.032 * hs, headPos.z - 0.003),
        ],
        (t) => (0.0085 - t * 0.0018) * hs,
        10,
        8,
        0.7,
      );
      earParts.push(outerHelix);

      const earBowl = new THREE.SphereGeometry(0.014 * hs, 10, 8);
      earBowl.scale(0.35, 1.15, 0.65);
      earBowl.translate(headPos.x + sign * 0.101 * hs, headCenterY - 0.006 * hs, headPos.z - 0.008);
      earParts.push(earBowl);
    }

    const headSkinGeometry = CharacterSkinningSystem.mergeGeometries([headGeo, ...earParts]);

    // 2. Separate Eye Whites (Sclera), Domed Planar-UV Irises, Eyelids & Eyebrows
    const scleraParts: THREE.BufferGeometry[] = [];
    const irisParts: THREE.BufferGeometry[] = [];
    const lashParts: THREE.BufferGeometry[] = [];
    const browParts: THREE.BufferGeometry[] = [];

    for (const sign of [1, -1]) {
      const ex = headPos.x + sign * eyeX;
      const ez = headPos.z + 0.094 * hs;

      // Almond sclera seated in orbital socket
      const sclera = new THREE.SphereGeometry(0.016 * f.eyeSize * hs, 18, 14);
      sclera.scale(1.18, 0.68, 0.45);
      sclera.rotateY(THREE.MathUtils.degToRad(sign * 10));
      sclera.translate(ex, eyeY, ez);
      scleraParts.push(sclera);

      // Domed planar-UV iris disc (zero equirectangular distortion; crisp pupil & catchlights)
      const iris = new THREE.CircleGeometry(0.0082 * f.eyeSize * hs, 24);
      const irisPos = iris.getAttribute('position');
      for (let k = 0; k < irisPos.count; k++) {
        const ix = irisPos.getX(k);
        const iy = irisPos.getY(k);
        const rNorm = Math.min(1, Math.hypot(ix, iy) / (0.0082 * f.eyeSize * hs));
        irisPos.setZ(k, (1 - rNorm * rNorm) * 0.0022 * hs);
      }
      iris.computeVertexNormals();
      iris.rotateY(THREE.MathUtils.degToRad(sign * 8));
      iris.translate(ex, eyeY, ez + 0.0072 * hs);
      irisParts.push(iris);

      // Curved upper eyelid & lash line
      const upperLid = buildTaperedTube(
        [
          new THREE.Vector3(ex - sign * 0.0175 * f.eyeSize * hs, eyeY - 0.0015 * hs, ez + 0.002 * hs),
          new THREE.Vector3(ex - sign * 0.007 * f.eyeSize * hs, eyeY + 0.0085 * f.eyeSize * hs, ez + 0.0085 * hs),
          new THREE.Vector3(ex + sign * 0.007 * f.eyeSize * hs, eyeY + 0.008 * f.eyeSize * hs, ez + 0.008 * hs),
          new THREE.Vector3(ex + sign * 0.0175 * f.eyeSize * hs, eyeY - 0.0005 * hs, ez + 0.001 * hs),
        ],
        (t) => (0.0012 + Math.sin(t * Math.PI) * 0.0013) * hs,
        12,
        6,
      );
      lashParts.push(upperLid);

      // Subtle lower eyelid rim
      const lowerLid = buildTaperedTube(
        [
          new THREE.Vector3(ex - sign * 0.0155 * f.eyeSize * hs, eyeY - 0.0025 * hs, ez + 0.002 * hs),
          new THREE.Vector3(ex, eyeY - 0.008 * f.eyeSize * hs, ez + 0.0072 * hs),
          new THREE.Vector3(ex + sign * 0.0155 * f.eyeSize * hs, eyeY - 0.002 * hs, ez + 0.0015 * hs),
        ],
        () => 0.0008 * hs,
        10,
        5,
      );
      lashParts.push(lowerLid);

      // Tapered curved eyebrow sitting cleanly on brow ridge
      const browTilt = THREE.MathUtils.degToRad(f.browAngleDeg);
      const brow = buildTaperedTube(
        [
          new THREE.Vector3(ex - sign * 0.016 * hs, eyeY + 0.02 * hs, ez + 0.008 * hs),
          new THREE.Vector3(ex - sign * 0.002 * hs, eyeY + 0.0245 * hs - Math.sin(browTilt) * 0.002, ez + 0.0105 * hs),
          new THREE.Vector3(ex + sign * 0.013 * hs, eyeY + 0.0235 * hs, ez + 0.007 * hs),
          new THREE.Vector3(ex + sign * 0.021 * hs, eyeY + 0.019 * hs, ez + 0.001 * hs),
        ],
        (t) => (0.0032 * (1 - t * 0.55) + 0.0009) * hs,
        10,
        6,
        0.55,
      );
      browParts.push(brow);
    }

    // 3. Sculpted smiling lips embedded naturally in lower face
    const mouthY = headCenterY - 0.052 * hs;
    const mouthZ = headPos.z + 0.097 * hs;
    const mw = 0.022 * f.mouthWidth * hs;

    const upperLip = buildTaperedTube(
      [
        new THREE.Vector3(headPos.x - mw, mouthY + 0.0025 * hs, mouthZ - 0.007 * hs),
        new THREE.Vector3(headPos.x - mw * 0.35, mouthY + 0.0045 * hs, mouthZ + 0.0045 * hs),
        new THREE.Vector3(headPos.x, mouthY + 0.0032 * hs, mouthZ + 0.0055 * hs),
        new THREE.Vector3(headPos.x + mw * 0.35, mouthY + 0.0045 * hs, mouthZ + 0.0045 * hs),
        new THREE.Vector3(headPos.x + mw, mouthY + 0.0025 * hs, mouthZ - 0.007 * hs),
      ],
      (t) => Math.sin(t * Math.PI) * 0.0032 * hs + 0.0005 * hs,
      12,
      6,
      0.7,
    );

    const lowerLip = buildTaperedTube(
      [
        new THREE.Vector3(headPos.x - mw * 0.85, mouthY - 0.0005 * hs, mouthZ - 0.005 * hs),
        new THREE.Vector3(headPos.x, mouthY - 0.005 * hs, mouthZ + 0.0048 * hs),
        new THREE.Vector3(headPos.x + mw * 0.85, mouthY - 0.0005 * hs, mouthZ - 0.005 * hs),
      ],
      (t) => Math.sin(t * Math.PI) * 0.0038 * hs + 0.0005 * hs,
      10,
      6,
      0.75,
    );

    return {
      headSkinGeometry,
      scleraGeometry: CharacterSkinningSystem.mergeGeometries(scleraParts),
      irisGeometry: CharacterSkinningSystem.mergeGeometries(irisParts),
      eyelashGeometry: CharacterSkinningSystem.mergeGeometries(lashParts),
      browGeometry: CharacterSkinningSystem.mergeGeometries(browParts),
      lipGeometry: CharacterSkinningSystem.mergeGeometries([upperLip, lowerLip]),
    };
  }
}
