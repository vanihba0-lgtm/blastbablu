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
 * for skeletal skinning, including resting hood, drawstrings, kangaroo pocket,
 * cargo pockets, and clog-style shoes.
 */
export class ClothingGeometryFactory {
  static build(def: CharacterDefinition, rig: HumanoidRig): ClothingGeometryResult {
    const p = rig.bindPositions;
    const shW = def.proportions.shoulderWidth;
    const waistW = def.proportions.waistWidth;
    const chestD = def.proportions.chestDepth;
    const hipW = def.proportions.hipWidth;
    const bulk = def.proportions.muscleBulk;

    // 1. TOP (Short-sleeved hooded top or athletic tee)
    const topParts: THREE.BufferGeometry[] = [];
    const accentParts: THREE.BufferGeometry[] = [];

    // Upper torso (chest -> spine)
    const upperTorso = makeSegment(
      p.chest.clone().add(new THREE.Vector3(0, 0.145, 0)),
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
      p.pelvis.clone().add(new THREE.Vector3(0, -0.025, 0)),
      0.138 * waistW,
      0.152 * hipW,
      20,
      6,
    );
    lowerTorso.scale(1.0, 1.0, 0.75 * chestD);
    topParts.push(lowerTorso);

    // Short sleeves on upper arms
    for (const side of ['left', 'right'] as const) {
      const shoulder = p[`${side}UpperArm`];
      const elbow = p[`${side}Forearm`];
      const sleeveEnd = shoulder.clone().lerp(elbow, 0.64);
      const sleeve = makeSegment(
        shoulder.clone().add(new THREE.Vector3(0, 0.02, 0)),
        sleeveEnd,
        0.07 * bulk,
        0.062 * bulk,
        14,
        4,
      );
      topParts.push(sleeve);

      const cuff = makeSegment(
        sleeveEnd.clone().add(new THREE.Vector3(0, 0.012, 0)),
        sleeveEnd.clone().add(new THREE.Vector3(0, -0.01, 0)),
        0.063 * bulk,
        0.063 * bulk,
        14,
        1,
      );
      accentParts.push(cuff);
    }

    if (def.clothing.topStyle === 'hooded_henley_short_sleeve') {
      // Resting hood draped behind neck & upper back
      const hoodBack = new THREE.SphereGeometry(0.115, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
      hoodBack.scale(1.12, 0.75, 0.95);
      hoodBack.rotateX(THREE.MathUtils.degToRad(-112));
      hoodBack.translate(p.neck.x, p.neck.y - 0.04, p.neck.z - 0.072);
      topParts.push(hoodBack);

      const hoodCollar = new THREE.TorusGeometry(0.088, 0.028, 10, 20);
      hoodCollar.rotateX(THREE.MathUtils.degToRad(74));
      hoodCollar.translate(p.neck.x, p.neck.y - 0.028, p.neck.z - 0.008);
      accentParts.push(hoodCollar);

      // Two front drawstrings with aglet tips
      for (const sign of [1, -1]) {
        const cord = new THREE.CylinderGeometry(0.0042, 0.0042, 0.175, 6);
        cord.rotateZ(THREE.MathUtils.degToRad(sign * -2));
        cord.translate(
          p.chest.x + sign * 0.026,
          p.chest.y + 0.015,
          p.chest.z + 0.118 * chestD,
        );
        accentParts.push(cord);

        const aglet = new THREE.CylinderGeometry(0.0055, 0.0048, 0.018, 6);
        aglet.translate(
          p.chest.x + sign * 0.029,
          p.chest.y - 0.078,
          p.chest.z + 0.116 * chestD,
        );
        accentParts.push(aglet);
      }

      // Small circular chest emblem on anatomical left chest (+X)
      const chestBadge = new THREE.CylinderGeometry(0.016, 0.016, 0.004, 14);
      chestBadge.rotateX(Math.PI * 0.5);
      chestBadge.translate(p.chest.x + 0.068, p.chest.y + 0.045, p.chest.z + 0.112 * chestD);
      accentParts.push(chestBadge);

      // Kangaroo front pocket on lower torso
      const pocket = new THREE.BoxGeometry(0.185 * waistW, 0.11, 0.024);
      pocket.translate(p.spine.x, p.spine.y - 0.035, p.spine.z + 0.102 * chestD);
      accentParts.push(pocket);

      // Ribbed bottom hem
      const hem = makeSegment(
        p.pelvis.clone().add(new THREE.Vector3(0, 0.01, 0)),
        p.pelvis.clone().add(new THREE.Vector3(0, -0.032, 0)),
        0.151 * hipW,
        0.148 * hipW,
        20,
        2,
      );
      hem.scale(1.0, 1.0, 0.75 * chestD);
      accentParts.push(hem);
    } else {
      const collar = new THREE.TorusGeometry(0.072, 0.014, 8, 18);
      collar.rotateX(THREE.MathUtils.degToRad(84));
      collar.translate(p.chest.x, p.chest.y + 0.145, p.chest.z + 0.005);
      accentParts.push(collar);
    }

    // 2. BOTTOMS (Cargo Joggers or Joggers)
    const bottomParts: THREE.BufferGeometry[] = [];
    const pelvisWrap = new THREE.SphereGeometry(0.15 * hipW, 18, 12);
    pelvisWrap.scale(1.05, 0.74, 0.79);
    pelvisWrap.translate(p.pelvis.x, p.pelvis.y - 0.02, p.pelvis.z);
    bottomParts.push(pelvisWrap);

    for (const side of ['left', 'right'] as const) {
      const hip = p[`${side}UpperLeg`];
      const knee = p[`${side}LowerLeg`];
      const ankle = p[`${side}Ankle`];
      const sign = side === 'left' ? 1 : -1;

      // Thigh
      bottomParts.push(makeSegment(hip, knee, 0.096 * bulk, 0.074 * bulk, 16, 6));
      // Knee fold ring
      const kneeFold = new THREE.TorusGeometry(0.068 * bulk, 0.01, 6, 14);
      kneeFold.rotateX(Math.PI * 0.5);
      kneeFold.translate(knee.x, knee.y + 0.02, knee.z);
      bottomParts.push(kneeFold);

      // Calf
      bottomParts.push(makeSegment(knee, ankle.clone().add(new THREE.Vector3(0, 0.045, 0)), 0.073 * bulk, 0.055 * bulk, 16, 6));
      // Jogger ankle cuff
      bottomParts.push(
        makeSegment(
          ankle.clone().add(new THREE.Vector3(0, 0.048, 0)),
          ankle.clone().add(new THREE.Vector3(0, 0.012, 0)),
          0.052,
          0.048,
          14,
          2,
        ),
      );

      // Cargo pockets on outer thighs
      if (def.clothing.bottomStyle === 'cargo_pants') {
        const pocketPos = hip.clone().lerp(knee, 0.48);
        const cargoPocket = new THREE.BoxGeometry(0.026, 0.125, 0.092);
        cargoPocket.translate(pocketPos.x + sign * 0.084 * bulk, pocketPos.y, pocketPos.z);
        bottomParts.push(cargoPocket);

        const pocketFlap = new THREE.BoxGeometry(0.03, 0.026, 0.096);
        pocketFlap.translate(pocketPos.x + sign * 0.086 * bulk, pocketPos.y + 0.052, pocketPos.z);
        bottomParts.push(pocketFlap);
      }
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
        const upper = new THREE.SphereGeometry(0.059, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
        upper.scale(0.92, 0.85, 1.9);
        upper.translate(foot.x, baseY + 0.015, centerZ + 0.012);
        bodyParts.push(upper);

        // Heel strap
        const strap = new THREE.TorusGeometry(0.046, 0.0085, 6, 14, Math.PI);
        strap.rotateY(Math.PI * 0.5);
        strap.rotateX(THREE.MathUtils.degToRad(-22));
        strap.translate(foot.x, baseY + 0.034, foot.z - 0.026);
        bodyParts.push(strap);

        // Side strap rivets
        for (const rSign of [1, -1]) {
          const rivet = new THREE.CylinderGeometry(0.007, 0.007, 0.006, 8);
          rivet.rotateZ(Math.PI * 0.5);
          rivet.translate(foot.x + rSign * 0.048, baseY + 0.032, foot.z - 0.005);
          soleParts.push(rivet);
        }
      } else {
        const upper = new THREE.BoxGeometry(0.088, 0.052, 0.21, 2, 2, 3);
        upper.translate(foot.x, baseY + 0.026, centerZ + 0.01);
        bodyParts.push(upper);
      }

      const sole = new THREE.BoxGeometry(0.098, 0.024, 0.226, 2, 1, 3);
      sole.translate(foot.x, baseY + 0.002, centerZ + 0.012);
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
