import * as THREE from 'three';
import { type CharacterDefinition } from '../definitions/CharacterDefinition';
import { type HumanoidRig } from '../rig/HumanoidSkeletonFactory';
import { CharacterSkinningSystem } from '../rig/CharacterSkinningSystem';
import { buildTaperedTube } from './LoftedMeshBuilder';

export interface HeadGeometryResult {
  headSkinGeometry: THREE.BufferGeometry;
  eyeballGeometry: THREE.BufferGeometry;
  eyelashGeometry: THREE.BufferGeometry;
  browGeometry: THREE.BufferGeometry;
  lipGeometry: THREE.BufferGeometry;
}

function gaussian2D(dx: number, dy: number, sx: number, sy: number): number {
  return Math.exp(-0.5 * ((dx * dx) / (sx * sx) + (dy * dy) / (sy * sy)));
}

/**
 * Builds a continuous, organically sculpted hybrid anime + semi-realistic 3D head
 * with orbital eye sockets, cheekbones, continuous nose bridge/tip/nostrils,
 * sculpted lips/smile, jawline, chin, and detailed ears.
 */
export class HeadGeometryFactory {
  static build(def: CharacterDefinition, rig: HumanoidRig): HeadGeometryResult {
    const headPos = rig.bindPositions.head;
    const hs = def.proportions.headScale;
    const f = def.facial;

    const headCenterY = headPos.y + 0.072 * hs;
    const eyeX = 0.036 * f.eyeSpacing * hs;
    const eyeY = headCenterY + 0.006 * hs;

    // 1. High-resolution continuous head mesh (56 x 40)
    const headGeo = new THREE.SphereGeometry(0.108 * hs, 56, 40);
    const pos = headGeo.getAttribute('position');
    const uv = headGeo.getAttribute('uv');
    const v = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);

      // Base head proportions
      v.x *= f.faceWidth * 0.96;
      v.y *= f.faceLength * 1.16;
      v.z *= 1.03;

      // Taper lower half into an organic anime/semi-realistic jaw & chin
      if (v.y < 0) {
        const t = Math.min(1, Math.abs(v.y) / (0.125 * hs));
        const jawCurve = THREE.MathUtils.lerp(1.0, 0.48 * f.jawWidth, Math.pow(t, 1.35));
        v.x *= jawCurve;
        if (v.z > 0) {
          v.z *= THREE.MathUtils.lerp(1.0, 0.78 * f.chinLength, t * 0.72);
          v.y -= Math.pow(t, 1.4) * 0.014 * f.chinLength;
        } else {
          v.z *= THREE.MathUtils.lerp(1.0, 0.56, t);
        }
      }

      // Front-face anatomical sculpting (only on front hemisphere)
      if (v.z > 0.02) {
        const nx = v.x / hs;
        const ny = v.y / hs;

        // Brow ridge
        const browBump =
          (gaussian2D(nx - 0.034, ny - 0.026, 0.024, 0.01) +
            gaussian2D(nx + 0.034, ny - 0.026, 0.024, 0.01)) *
          0.0055;
        v.z += browBump * hs;

        // Orbital eye socket recesses (so eyeballs sit naturally inside)
        const leftSocket = gaussian2D(nx - 0.036, ny - 0.006, 0.019, 0.013);
        const rightSocket = gaussian2D(nx + 0.036, ny - 0.006, 0.019, 0.013);
        v.z -= (leftSocket + rightSocket) * 0.015 * hs;

        // Cheekbones & warm cheek fullness
        const cheekL = gaussian2D(nx - 0.052, ny + 0.018, 0.024, 0.02);
        const cheekR = gaussian2D(nx + 0.052, ny + 0.018, 0.024, 0.02);
        v.z += (cheekL + cheekR) * 0.011 * hs;

        // Continuous sculpted nose: bridge + rounded tip + subtle nostril wings
        const noseBridge = gaussian2D(nx, ny - 0.002, 0.009, 0.022) * 0.016;
        const noseTip = gaussian2D(nx, ny + 0.022, 0.012, 0.01) * 0.024 * f.noseLength;
        const alaeL = gaussian2D(nx - 0.013, ny + 0.026, 0.007, 0.007) * 0.009;
        const alaeR = gaussian2D(nx + 0.013, ny + 0.026, 0.007, 0.007) * 0.009;
        v.z += (noseBridge + noseTip + alaeL + alaeR) * hs;

        // Philtrum & mouth muzzle fullness
        const muzzle = gaussian2D(nx, ny + 0.05, 0.028, 0.018) * 0.009;
        v.z += muzzle * hs;

        // Chin projection
        const chin = gaussian2D(nx, ny + 0.088, 0.018, 0.014) * 0.012 * f.chinLength;
        v.z += chin * hs;
      }

      pos.setXYZ(i, v.x, v.y, v.z);

      // Planar-front cylindrical UV mapping for clean face texture alignment
      if (v.z > 0) {
        const uVal = 0.5 + v.x / (0.22 * hs);
        const vVal = 0.5 + v.y / (0.26 * hs);
        uv.setXY(i, THREE.MathUtils.clamp(uVal, 0.02, 0.98), THREE.MathUtils.clamp(vVal, 0.02, 0.98));
      } else {
        // Back of head maps to neutral skin edge
        uv.setXY(i, 0.05, 0.85);
      }
    }

    headGeo.computeVertexNormals();
    headGeo.translate(headPos.x, headCenterY, headPos.z);

    // Sculpted ears (outer helix + lobe)
    const earParts: THREE.BufferGeometry[] = [];
    for (const sign of [1, -1]) {
      const earShell = buildTaperedTube(
        [
          new THREE.Vector3(headPos.x + sign * 0.098 * hs, headCenterY + 0.016 * hs, headPos.z - 0.002),
          new THREE.Vector3(headPos.x + sign * 0.112 * hs, headCenterY + 0.008 * hs, headPos.z - 0.014),
          new THREE.Vector3(headPos.x + sign * 0.109 * hs, headCenterY - 0.022 * hs, headPos.z - 0.014),
          new THREE.Vector3(headPos.x + sign * 0.099 * hs, headCenterY - 0.032 * hs, headPos.z - 0.002),
        ],
        (t) => (0.009 - t * 0.002) * hs,
        10,
        8,
        0.7,
      );
      earParts.push(earShell);
    }

    const headSkinGeometry = CharacterSkinningSystem.mergeGeometries([headGeo, ...earParts]);

    // 2. Eyeballs (seated cleanly in orbital sockets, UV-oriented forward)
    const eyeballParts: THREE.BufferGeometry[] = [];
    const lashParts: THREE.BufferGeometry[] = [];
    const browParts: THREE.BufferGeometry[] = [];

    for (const sign of [1, -1]) {
      const ex = headPos.x + sign * eyeX;
      const ez = headPos.z + 0.088 * hs;

      // Eyeball sphere rotated so UV (0.5, 0.5) faces +Z directly
      const eye = new THREE.SphereGeometry(0.0155 * f.eyeSize * hs, 20, 16);
      eye.rotateY(-Math.PI * 0.5);
      eye.scale(1.06, 0.94, 0.85);
      eye.translate(ex, eyeY, ez);
      eyeballParts.push(eye);

      // Smooth curved upper eyelid & lash line hugging the eyeball
      const upperLash = buildTaperedTube(
        [
          new THREE.Vector3(ex - sign * 0.016 * f.eyeSize * hs, eyeY - 0.001 * hs, ez + 0.006 * hs),
          new THREE.Vector3(ex - sign * 0.006 * f.eyeSize * hs, eyeY + 0.0085 * f.eyeSize * hs, ez + 0.0135 * hs),
          new THREE.Vector3(ex + sign * 0.007 * f.eyeSize * hs, eyeY + 0.008 * f.eyeSize * hs, ez + 0.013 * hs),
          new THREE.Vector3(ex + sign * 0.0165 * f.eyeSize * hs, eyeY + 0.0005 * hs, ez + 0.005 * hs),
        ],
        (t) => (0.0014 + Math.sin(t * Math.PI) * 0.0014) * hs,
        10,
        6,
      );
      lashParts.push(upperLash);

      // Tapered, arched eyebrows sitting cleanly on the brow ridge
      const browTilt = THREE.MathUtils.degToRad(f.browAngleDeg);
      const brow = buildTaperedTube(
        [
          new THREE.Vector3(ex - sign * 0.016 * hs, eyeY + 0.022 * hs, ez + 0.013 * hs),
          new THREE.Vector3(ex - sign * 0.002 * hs, eyeY + 0.0265 * hs - Math.sin(browTilt) * 0.002, ez + 0.0155 * hs),
          new THREE.Vector3(ex + sign * 0.014 * hs, eyeY + 0.0255 * hs, ez + 0.011 * hs),
          new THREE.Vector3(ex + sign * 0.022 * hs, eyeY + 0.021 * hs, ez + 0.004 * hs),
        ],
        (t) => (0.0034 * (1 - t * 0.55) + 0.001) * hs,
        10,
        6,
        0.55,
      );
      browParts.push(brow);
    }

    // 3. Sculpted smiling lips (warm, natural curve)
    const mouthY = headCenterY - 0.052 * hs;
    const mouthZ = headPos.z + 0.097 * hs;
    const mw = 0.022 * f.mouthWidth * hs;

    const upperLip = buildTaperedTube(
      [
        new THREE.Vector3(headPos.x - mw, mouthY + 0.002 * hs, mouthZ - 0.007 * hs),
        new THREE.Vector3(headPos.x - mw * 0.35, mouthY + 0.0045 * hs, mouthZ + 0.004 * hs),
        new THREE.Vector3(headPos.x, mouthY + 0.003 * hs, mouthZ + 0.0055 * hs),
        new THREE.Vector3(headPos.x + mw * 0.35, mouthY + 0.0045 * hs, mouthZ + 0.004 * hs),
        new THREE.Vector3(headPos.x + mw, mouthY + 0.002 * hs, mouthZ - 0.007 * hs),
      ],
      (t) => Math.sin(t * Math.PI) * 0.0032 * hs + 0.0006 * hs,
      12,
      6,
      0.7,
    );

    const lowerLip = buildTaperedTube(
      [
        new THREE.Vector3(headPos.x - mw * 0.85, mouthY - 0.001 * hs, mouthZ - 0.005 * hs),
        new THREE.Vector3(headPos.x, mouthY - 0.0055 * hs, mouthZ + 0.0045 * hs),
        new THREE.Vector3(headPos.x + mw * 0.85, mouthY - 0.001 * hs, mouthZ - 0.005 * hs),
      ],
      (t) => Math.sin(t * Math.PI) * 0.0038 * hs + 0.0006 * hs,
      10,
      6,
      0.75,
    );

    return {
      headSkinGeometry,
      eyeballGeometry: CharacterSkinningSystem.mergeGeometries(eyeballParts),
      eyelashGeometry: CharacterSkinningSystem.mergeGeometries(lashParts),
      browGeometry: CharacterSkinningSystem.mergeGeometries(browParts),
      lipGeometry: CharacterSkinningSystem.mergeGeometries([upperLip, lowerLip]),
    };
  }
}
