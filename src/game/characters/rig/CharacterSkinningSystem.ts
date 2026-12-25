import * as THREE from 'three';
import { type HumanoidBoneName, type HumanoidRig } from './HumanoidSkeletonFactory';

export interface BoneSegment {
  bone: HumanoidBoneName;
  startBone: HumanoidBoneName;
  endBone: HumanoidBoneName;
  radius: number;
}

/**
 * Bone segments used for smooth capsule-distance skin weight calculation.
 */
const DEFAULT_SEGMENTS: BoneSegment[] = [
  { bone: 'pelvis', startBone: 'pelvis', endBone: 'spine', radius: 0.16 },
  { bone: 'spine', startBone: 'spine', endBone: 'chest', radius: 0.16 },
  { bone: 'chest', startBone: 'chest', endBone: 'neck', radius: 0.18 },
  { bone: 'neck', startBone: 'neck', endBone: 'head', radius: 0.07 },
  { bone: 'head', startBone: 'head', endBone: 'head', radius: 0.14 },

  { bone: 'leftClavicle', startBone: 'chest', endBone: 'leftUpperArm', radius: 0.09 },
  { bone: 'leftUpperArm', startBone: 'leftUpperArm', endBone: 'leftForearm', radius: 0.07 },
  { bone: 'leftForearm', startBone: 'leftForearm', endBone: 'leftWrist', radius: 0.06 },
  { bone: 'leftWrist', startBone: 'leftWrist', endBone: 'leftHand', radius: 0.045 },
  { bone: 'leftHand', startBone: 'leftHand', endBone: 'leftFingers', radius: 0.045 },
  { bone: 'leftFingers', startBone: 'leftFingers', endBone: 'leftFingers', radius: 0.04 },

  { bone: 'rightClavicle', startBone: 'chest', endBone: 'rightUpperArm', radius: 0.09 },
  { bone: 'rightUpperArm', startBone: 'rightUpperArm', endBone: 'rightForearm', radius: 0.07 },
  { bone: 'rightForearm', startBone: 'rightForearm', endBone: 'rightWrist', radius: 0.06 },
  { bone: 'rightWrist', startBone: 'rightWrist', endBone: 'rightHand', radius: 0.045 },
  { bone: 'rightHand', startBone: 'rightHand', endBone: 'rightFingers', radius: 0.045 },
  { bone: 'rightFingers', startBone: 'rightFingers', endBone: 'rightFingers', radius: 0.04 },

  { bone: 'leftUpperLeg', startBone: 'leftUpperLeg', endBone: 'leftLowerLeg', radius: 0.11 },
  { bone: 'leftLowerLeg', startBone: 'leftLowerLeg', endBone: 'leftAnkle', radius: 0.08 },
  { bone: 'leftAnkle', startBone: 'leftAnkle', endBone: 'leftFoot', radius: 0.06 },
  { bone: 'leftFoot', startBone: 'leftFoot', endBone: 'leftToes', radius: 0.07 },
  { bone: 'leftToes', startBone: 'leftToes', endBone: 'leftToes', radius: 0.05 },

  { bone: 'rightUpperLeg', startBone: 'rightUpperLeg', endBone: 'rightLowerLeg', radius: 0.11 },
  { bone: 'rightLowerLeg', startBone: 'rightLowerLeg', endBone: 'rightAnkle', radius: 0.08 },
  { bone: 'rightAnkle', startBone: 'rightAnkle', endBone: 'rightFoot', radius: 0.06 },
  { bone: 'rightFoot', startBone: 'rightFoot', endBone: 'rightToes', radius: 0.07 },
  { bone: 'rightToes', startBone: 'rightToes', endBone: 'rightToes', radius: 0.05 },
];

function distanceToSegmentSq(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number {
  const abX = b.x - a.x;
  const abY = b.y - a.y;
  const abZ = b.z - a.z;
  const apX = p.x - a.x;
  const apY = p.y - a.y;
  const apZ = p.z - a.z;
  const lenSq = abX * abX + abY * abY + abZ * abZ;
  if (lenSq < 1e-8) {
    return apX * apX + apY * apY + apZ * apZ;
  }
  const t = Math.max(0, Math.min(1, (apX * abX + apY * abY + apZ * abZ) / lenSq));
  const cx = a.x + abX * t - p.x;
  const cy = a.y + abY * t - p.y;
  const cz = a.z + abZ * t - p.z;
  return cx * cx + cy * cy + cz * cz;
}

export class CharacterSkinningSystem {
  /**
   * Computes smooth 4-bone skinIndex and skinWeight attributes for a geometry
   * in bind-pose space, and returns a THREE.SkinnedMesh bound to the rig's skeleton.
   */
  static createSmoothSkinnedMesh(
    geometry: THREE.BufferGeometry,
    material: THREE.Material | THREE.Material[],
    rig: HumanoidRig,
    name: string,
    allowedBones?: HumanoidBoneName[],
  ): THREE.SkinnedMesh {
    const pos = geometry.getAttribute('position');
    const vertexCount = pos.count;

    const skinIndices = new Uint16Array(vertexCount * 4);
    const skinWeights = new Float32Array(vertexCount * 4);

    const segments = allowedBones
      ? DEFAULT_SEGMENTS.filter((s) => allowedBones.includes(s.bone))
      : DEFAULT_SEGMENTS;

    const v = new THREE.Vector3();
    const candidates: Array<{ idx: number; weight: number }> = [];

    for (let i = 0; i < vertexCount; i++) {
      v.fromBufferAttribute(pos, i);
      candidates.length = 0;

      for (const seg of segments) {
        const a = rig.bindPositions[seg.startBone];
        const b = rig.bindPositions[seg.endBone];
        // Head segment extends slightly above the head bone center
        let dSq = distanceToSegmentSq(v, a, b);
        if (seg.bone === 'head') {
          const headTop = new THREE.Vector3(a.x, a.y + 0.14, a.z);
          dSq = distanceToSegmentSq(v, a, headTop);
        }
        const normDist = Math.sqrt(dSq) / seg.radius;
        const w = 1 / Math.pow(Math.max(normDist, 0.05), 3.2);
        candidates.push({ idx: rig.boneIndices[seg.bone], weight: w });
      }

      candidates.sort((x, y) => y.weight - x.weight);
      const top = candidates.slice(0, 4);
      let sum = 0;
      for (const c of top) sum += c.weight;
      if (sum <= 0) sum = 1;

      for (let k = 0; k < 4; k++) {
        if (k < top.length) {
          skinIndices[i * 4 + k] = top[k].idx;
          skinWeights[i * 4 + k] = top[k].weight / sum;
        } else {
          skinIndices[i * 4 + k] = 0;
          skinWeights[i * 4 + k] = 0;
        }
      }
    }

    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.bind(rig.skeleton);
    return mesh;
  }

  /**
   * Binds every vertex of a geometry 100% to a single bone (e.g., cap -> head,
   * wrist bracelet -> leftWrist, silver kada -> rightWrist).
   */
  static createRigidSkinnedMesh(
    geometry: THREE.BufferGeometry,
    material: THREE.Material | THREE.Material[],
    rig: HumanoidRig,
    boneName: HumanoidBoneName,
    name: string,
  ): THREE.SkinnedMesh {
    const vertexCount = geometry.getAttribute('position').count;
    const boneIdx = rig.boneIndices[boneName];

    const skinIndices = new Uint16Array(vertexCount * 4);
    const skinWeights = new Float32Array(vertexCount * 4);

    for (let i = 0; i < vertexCount; i++) {
      skinIndices[i * 4] = boneIdx;
      skinWeights[i * 4] = 1;
    }

    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.bind(rig.skeleton);
    return mesh;
  }

  /**
   * Merges multiple positioned BufferGeometries into a single BufferGeometry
   * (converting indexed geometries to non-indexed so attributes match cleanly).
   */
  static mergeGeometries(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry {
    const nonIndexed = geometries.map((g) => (g.index ? g.toNonIndexed() : g));
    let totalVerts = 0;
    for (const g of nonIndexed) {
      totalVerts += g.getAttribute('position').count;
    }

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);

    let offset = 0;
    for (const g of nonIndexed) {
      if (!g.getAttribute('normal')) {
        g.computeVertexNormals();
      }
      const pos = g.getAttribute('position');
      const norm = g.getAttribute('normal');
      const uv = g.getAttribute('uv');

      for (let i = 0; i < pos.count; i++) {
        const pIdx = (offset + i) * 3;
        positions[pIdx] = pos.getX(i);
        positions[pIdx + 1] = pos.getY(i);
        positions[pIdx + 2] = pos.getZ(i);

        normals[pIdx] = norm.getX(i);
        normals[pIdx + 1] = norm.getY(i);
        normals[pIdx + 2] = norm.getZ(i);

        const uvIdx = (offset + i) * 2;
        if (uv) {
          uvs[uvIdx] = uv.getX(i);
          uvs[uvIdx + 1] = uv.getY(i);
        }
      }
      offset += pos.count;
    }

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    return merged;
  }
}
