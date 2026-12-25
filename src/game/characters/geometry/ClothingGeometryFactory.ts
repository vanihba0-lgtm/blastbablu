import * as THREE from 'three';
import { type CharacterDefinition } from '../definitions/CharacterDefinition';
import { type HumanoidRig } from '../rig/HumanoidSkeletonFactory';
import { CharacterSkinningSystem } from '../rig/CharacterSkinningSystem';

export interface ClothingGeometryResult {
  topGeometry: THREE.BufferGeometry;
  topAccentGeometry: THREE.BufferGeometry;
  bottomGeometry: THREE.BufferGeometry;
  leftShoeBody: THREE.BufferGeometry;
  leftShoeSole: THREE.BufferGeometry;
  rightShoeBody: THREE.BufferGeometry;
  rightShoeSole: THREE.BufferGeometry;
}

function makeSegment(
  start: THREE.Vector3,
  end: THREE.Vector3,
  rTop: number,
  rBottom: number,
  radialSegments = 16,
  heightSegments = 6,
): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(end, start);
  const len = Math.max(dir.length(), 0.01);
  const geom = new THREE.CylinderGeometry(rTop, rBottom, len, radialSegments, heightSegments);
  const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
  const quat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, -1, 0),
    dir.clone().normalize(),
  );
  geom.applyMatrix4(new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1)));
  return geom;
}

/**
 * Generates tailored 3D clothing and footwear meshes positioned in bind pose
 * for skeletal skinning.
 */
export class ClothingGeometryFactory {
  static build(def: CharacterDefinition, rig: HumanoidRig): ClothingGeometryResult {
    const p = rig.bindPositions;
    const shW = def.proportions.shoulderWidth;
    const waistW = def.proportions.waistWidth;
    const chestD = def.proportions.chestDepth;
    const hipW = def.proportions.hipWidth;
    const bulk = def.proportions.muscleBulk;

    // 1. TOP (Short-sleeved hooded henley or athletic tee)
    const topParts: THREE.BufferGeometry[] = [];
    const accentParts: THREE.BufferGeometry[] = [];

    // Upper torso (chest -> spine)
    const upperTorso = makeSegment(
      p.chest.clone().add(new THREE.Vector3(0, 0.14, 0)),
      p.spine,
      0.168 * shW,
      0.136 * waistW,
      20,
      8,
    );
    upperTorso.scale(1.0, 1.0, 0.72 * chestD);
    topParts.push(upperTorso);

    // Lower torso (spine -> pelvis hem)
    const lowerTorso = makeSegment(
      p.spine,
      p.pelvis.clone().add(new THREE.Vector3(0, -0.02, 0)),
      0.138 * waistW,
      0.15 * hipW,
      20,
      6,
    );
    lowerTorso.scale(1.0, 1.0, 0.74 * chestD);
    topParts.push(lowerTorso);

    // Short sleeves on upper arms
    for (const side of ['left', 'right'] as const) {
      const shoulder = p[`${side}UpperArm`];
      const elbow = p[`${side}Forearm`];
      const sleeveEnd = shoulder.clone().lerp(elbow, 0.62);
      const sleeve = makeSegment(
        shoulder.clone().add(new THREE.Vector3(0, 0.02, 0)),
        sleeveEnd,
        0.068 * bulk,
        0.06 * bulk,
        14,
        4,
      );
      topParts.push(sleeve);

      const cuff = makeSegment(
        sleeveEnd.clone().add(new THREE.Vector3(0, 0.012, 0)),
        sleeveEnd.clone().add(new THREE.Vector3(0, -0.01, 0)),
        0.061 * bulk,
        0.061 * bulk,
        14,
        1,
      );
      accentParts.push(cuff);
    }

    if (def.clothing.topStyle === 'hooded_henley_short_sleeve') {
      // Hood resting behind neck/upper back + front henley placket
      const hood = new THREE.TorusGeometry(0.095, 0.036, 10, 18, Math.PI * 1.45);
      hood.rotateX(THREE.MathUtils.degToRad(68));
      hood.rotateZ(THREE.MathUtils.degToRad(-25));
      hood.translate(p.neck.x, p.neck.y - 0.03, p.neck.z - 0.05);
      accentParts.push(hood);

      const placket = new THREE.BoxGeometry(0.032, 0.13, 0.018);
      placket.translate(p.chest.x, p.chest.y + 0.04, p.chest.z + 0.105 * chestD);
      accentParts.push(placket);
    } else {
      const collar = new THREE.TorusGeometry(0.072, 0.014, 8, 18);
      collar.rotateX(THREE.MathUtils.degToRad(84));
      collar.translate(p.chest.x, p.chest.y + 0.145, p.chest.z + 0.005);
      accentParts.push(collar);
    }

    // 2. BOTTOMS (Joggers)
    const bottomParts: THREE.BufferGeometry[] = [];
    const pelvisWrap = new THREE.SphereGeometry(0.148 * hipW, 18, 12);
    pelvisWrap.scale(1.04, 0.72, 0.78);
    pelvisWrap.translate(p.pelvis.x, p.pelvis.y - 0.02, p.pelvis.z);
    bottomParts.push(pelvisWrap);

    for (const side of ['left', 'right'] as const) {
      const hip = p[`${side}UpperLeg`];
      const knee = p[`${side}LowerLeg`];
      const ankle = p[`${side}Ankle`];

      // Thigh
      bottomParts.push(makeSegment(hip, knee, 0.094 * bulk, 0.072 * bulk, 16, 6));
      // Knee & calf
      bottomParts.push(makeSegment(knee, ankle.clone().add(new THREE.Vector3(0, 0.04, 0)), 0.071 * bulk, 0.054 * bulk, 16, 6));
      // Jogger ankle cuff
      bottomParts.push(
        makeSegment(
          ankle.clone().add(new THREE.Vector3(0, 0.045, 0)),
          ankle.clone().add(new THREE.Vector3(0, 0.01, 0)),
          0.051,
          0.048,
          14,
          2,
        ),
      );
    }

    // 3. FOOTWEAR (Clog-style or Sneaker)
    const buildShoe = (side: 'left' | 'right') => {
      const foot = p[`${side}Foot`];
      const toes = p[`${side}Toes`];
      const centerZ = (foot.z + toes.z) * 0.5;
      const baseY = foot.y - 0.022;

      const bodyParts: THREE.BufferGeometry[] = [];
      const soleParts: THREE.BufferGeometry[] = [];

      if (def.clothing.shoeStyle === 'clog') {
        const upper = new THREE.SphereGeometry(0.058, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
        upper.scale(0.88, 0.82, 1.85);
        upper.translate(foot.x, baseY + 0.014, centerZ + 0.01);
        bodyParts.push(upper);

        // Heel strap
        const strap = new THREE.TorusGeometry(0.045, 0.008, 6, 12, Math.PI);
        strap.rotateY(Math.PI * 0.5);
        strap.rotateX(THREE.MathUtils.degToRad(-20));
        strap.translate(foot.x, baseY + 0.032, foot.z - 0.025);
        bodyParts.push(strap);
      } else {
        const upper = new THREE.BoxGeometry(0.088, 0.052, 0.21, 2, 2, 3);
        upper.translate(foot.x, baseY + 0.026, centerZ + 0.01);
        bodyParts.push(upper);
      }

      const sole = new THREE.BoxGeometry(0.094, 0.022, 0.22, 2, 1, 3);
      sole.translate(foot.x, baseY + 0.002, centerZ + 0.01);
      soleParts.push(sole);

      return {
        body: CharacterSkinningSystem.mergeGeometries(bodyParts),
        sole: CharacterSkinningSystem.mergeGeometries(soleParts),
      };
    };

    const leftShoe = buildShoe('left');
    const rightShoe = buildShoe('right');

    return {
      topGeometry: CharacterSkinningSystem.mergeGeometries(topParts),
      topAccentGeometry: CharacterSkinningSystem.mergeGeometries(accentParts),
      bottomGeometry: CharacterSkinningSystem.mergeGeometries(bottomParts),
      leftShoeBody: leftShoe.body,
      leftShoeSole: leftShoe.sole,
      rightShoeBody: rightShoe.body,
      rightShoeSole: rightShoe.sole,
    };
  }
}
