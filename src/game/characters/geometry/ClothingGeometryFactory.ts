import * as THREE from 'three';
import { type CharacterDefinition } from '../definitions/CharacterDefinition';
import { type HumanoidRig } from '../rig/HumanoidSkeletonFactory';
import { CharacterSkinningSystem } from '../rig/CharacterSkinningSystem';
import { buildLoftedGeometry, buildTaperedTube, type LoftRing } from './LoftedMeshBuilder';

export interface ClothingGeometryResult {
  topGeometry: THREE.BufferGeometry;
  topAccentGeometry: THREE.BufferGeometry;
  bottomGeometry: THREE.BufferGeometry;
  leftShoeBody: THREE.BufferGeometry;
  leftShoeSole: THREE.BufferGeometry;
  rightShoeBody: THREE.BufferGeometry;
  rightShoeSole: THREE.BufferGeometry;
}

/**
 * Generates fitted, organic lofted clothing and footwear geometry:
 * - Continuous lofted hoodie torso with waist drape folds and raglan-blended short sleeves
 * - Draped resting hood, curved drawstrings, kangaroo pocket, and ribbed hem
 * - Continuous lofted cargo joggers with knee folds, ankle cuffs, and outer-thigh cargo pockets
 * - Ergonomic lofted sage clog-style footwear with heel strap and rivets
 */
export class ClothingGeometryFactory {
  static build(def: CharacterDefinition, rig: HumanoidRig): ClothingGeometryResult {
    const p = rig.bindPositions;
    const shW = def.proportions.shoulderWidth;
    const waistW = def.proportions.waistWidth;
    const chestD = def.proportions.chestDepth;
    const hipW = def.proportions.hipWidth;
    const bulk = def.proportions.muscleBulk;

    const topParts: THREE.BufferGeometry[] = [];
    const accentParts: THREE.BufferGeometry[] = [];

    // 1. CONTINUOUS LOFTED TORSO GARMENT
    const torsoRings: LoftRing[] = [
      // Collar opening
      {
        center: p.chest.clone().add(new THREE.Vector3(0, 0.165, 0)),
        rx: 0.088 * shW,
        rz: 0.072 * chestD,
      },
      // Shoulder slope
      {
        center: p.chest.clone().add(new THREE.Vector3(0, 0.125, 0)),
        rx: 0.172 * shW,
        rz: 0.112 * chestD,
        profile: (a) => 1 + Math.cos(a * 2) * 0.03,
      },
      // Upper chest
      {
        center: p.chest.clone().add(new THREE.Vector3(0, 0.05, 0)),
        rx: 0.174 * shW,
        rz: 0.122 * chestD,
        profile: (a) => 1 + (Math.cos(a) > 0 ? 0.04 : 0),
      },
      // Mid ribcage
      {
        center: p.spine.clone().lerp(p.chest, 0.45),
        rx: 0.154 * waistW,
        rz: 0.108 * chestD,
      },
      // Waist (gentle fabric fold wave)
      {
        center: p.spine.clone(),
        rx: 0.144 * waistW,
        rz: 0.104 * chestD,
        profile: (a) => 1 + Math.sin(a * 6) * 0.022,
      },
      // Lower waist / pocket zone
      {
        center: p.pelvis.clone().lerp(p.spine, 0.4),
        rx: 0.154 * hipW,
        rz: 0.114 * chestD,
        profile: (a) => 1 + Math.sin(a * 5 + 0.7) * 0.026,
      },
      // Top of hem
      {
        center: p.pelvis.clone().add(new THREE.Vector3(0, 0.005, 0)),
        rx: 0.156 * hipW,
        rz: 0.116 * chestD,
        profile: (a) => 1 + Math.sin(a * 6) * 0.02,
      },
      // Hem bottom tuck
      {
        center: p.pelvis.clone().add(new THREE.Vector3(0, -0.028, 0)),
        rx: 0.148 * hipW,
        rz: 0.108 * chestD,
      },
    ];
    topParts.push(buildLoftedGeometry(torsoRings, 28, false, true));

    // Lofted short sleeves blending smoothly from chest/shoulder into upper arm
    for (const side of ['left', 'right'] as const) {
      const sign = side === 'left' ? 1 : -1;
      const shoulder = p[`${side}UpperArm`];
      const elbow = p[`${side}Forearm`];
      const sleeveEnd = shoulder.clone().lerp(elbow, 0.58);

      const sleeveRings: LoftRing[] = [
        {
          center: shoulder.clone().add(new THREE.Vector3(-sign * 0.045, 0.015, 0)),
          rx: 0.072 * bulk,
          rz: 0.078 * bulk,
        },
        {
          center: shoulder.clone().add(new THREE.Vector3(sign * 0.006, -0.015, 0)),
          rx: 0.068 * bulk,
          rz: 0.072 * bulk,
        },
        {
          center: shoulder.clone().lerp(sleeveEnd, 0.55),
          rx: 0.063 * bulk,
          rz: 0.065 * bulk,
          profile: (a) => 1 + Math.sin(a * 4) * 0.025,
        },
        {
          center: sleeveEnd,
          rx: 0.062 * bulk,
          rz: 0.064 * bulk,
          profile: (a) => 1 + Math.sin(a * 5) * 0.02,
        },
      ];
      topParts.push(buildLoftedGeometry(sleeveRings, 18, true, true));

      // Sleeve cuff edge
      accentParts.push(
        buildLoftedGeometry(
          [
            { center: sleeveEnd.clone().add(new THREE.Vector3(0, 0.01, 0)), rx: 0.063 * bulk, rz: 0.065 * bulk },
            { center: sleeveEnd.clone().add(new THREE.Vector3(0, -0.008, 0)), rx: 0.062 * bulk, rz: 0.064 * bulk },
          ],
          18,
        ),
      );
    }

    if (def.clothing.topStyle === 'hooded_henley_short_sleeve') {
      // Draped resting hood around neck & upper back
      const hoodOuter = buildTaperedTube(
        [
          new THREE.Vector3(p.chest.x + 0.062, p.chest.y + 0.14, p.chest.z + 0.055),
          new THREE.Vector3(p.neck.x + 0.095, p.neck.y - 0.035, p.neck.z - 0.015),
          new THREE.Vector3(p.neck.x, p.neck.y - 0.062, p.neck.z - 0.115),
          new THREE.Vector3(p.neck.x - 0.095, p.neck.y - 0.035, p.neck.z - 0.015),
          new THREE.Vector3(p.chest.x - 0.062, p.chest.y + 0.14, p.chest.z + 0.055),
        ],
        (t) => 0.024 + Math.sin(t * Math.PI) * 0.022,
        18,
        10,
        0.78,
      );
      topParts.push(hoodOuter);

      // Curved front drawstrings with aglet tips
      for (const sign of [1, -1]) {
        const cord = buildTaperedTube(
          [
            new THREE.Vector3(p.chest.x + sign * 0.026, p.chest.y + 0.125, p.chest.z + 0.088 * chestD),
            new THREE.Vector3(p.chest.x + sign * 0.028, p.chest.y + 0.04, p.chest.z + 0.122 * chestD),
            new THREE.Vector3(p.chest.x + sign * 0.031, p.chest.y - 0.055, p.chest.z + 0.118 * chestD),
          ],
          () => 0.0042,
          10,
          6,
        );
        accentParts.push(cord);
      }

      // Left chest circular emblem
      const chestBadge = new THREE.CylinderGeometry(0.015, 0.015, 0.004, 16);
      chestBadge.rotateX(Math.PI * 0.5);
      chestBadge.translate(p.chest.x + 0.072, p.chest.y + 0.045, p.chest.z + 0.118 * chestD);
      accentParts.push(chestBadge);

      // Kangaroo front pocket
      const pocketRings: LoftRing[] = [
        {
          center: new THREE.Vector3(p.spine.x, p.spine.y + 0.025, p.spine.z + 0.058 * chestD),
          rx: 0.076 * waistW,
          rz: 0.062 * chestD,
        },
        {
          center: new THREE.Vector3(p.spine.x, p.spine.y - 0.085, p.spine.z + 0.062 * chestD),
          rx: 0.105 * waistW,
          rz: 0.066 * chestD,
        },
      ];
      accentParts.push(buildLoftedGeometry(pocketRings, 16));
    }

    // 2. CONTINUOUS LOFTED CARGO JOGGERS
    const bottomParts: THREE.BufferGeometry[] = [];

    // Waistband -> Hip shell
    const hipRings: LoftRing[] = [
      {
        center: p.pelvis.clone().add(new THREE.Vector3(0, 0.035, 0)),
        rx: 0.152 * hipW,
        rz: 0.112 * chestD,
      },
      {
        center: p.pelvis.clone().add(new THREE.Vector3(0, -0.025, 0)),
        rx: 0.158 * hipW,
        rz: 0.12 * chestD,
      },
      {
        center: p.pelvis.clone().add(new THREE.Vector3(0, -0.085, 0)),
        rx: 0.152 * hipW,
        rz: 0.112 * chestD,
      },
    ];
    bottomParts.push(buildLoftedGeometry(hipRings, 24));

    // Continuous lofted legs with thigh/knee/calf anatomy + cloth fold waves
    for (const side of ['left', 'right'] as const) {
      const sign = side === 'left' ? 1 : -1;
      const hip = p[`${side}UpperLeg`];
      const knee = p[`${side}LowerLeg`];
      const ankle = p[`${side}Ankle`];

      const legRings: LoftRing[] = [
        { center: hip.clone().add(new THREE.Vector3(0, 0.03, 0)), rx: 0.098 * bulk, rz: 0.102 * bulk },
        { center: hip.clone().lerp(knee, 0.35), rx: 0.09 * bulk, rz: 0.094 * bulk },
        {
          center: hip.clone().lerp(knee, 0.72),
          rx: 0.078 * bulk,
          rz: 0.082 * bulk,
          profile: (a) => 1 + Math.sin(a * 4) * 0.03,
        },
        // Knee with fabric fold
        {
          center: knee.clone().add(new THREE.Vector3(0, 0.01, 0.005)),
          rx: 0.072 * bulk,
          rz: 0.076 * bulk,
          profile: (a) => 1 + Math.cos(a * 5) * 0.035,
        },
        // Upper calf
        {
          center: knee.clone().lerp(ankle, 0.32).add(new THREE.Vector3(0, 0, -0.004)),
          rx: 0.074 * bulk,
          rz: 0.078 * bulk,
        },
        // Lower calf taper
        {
          center: knee.clone().lerp(ankle, 0.72),
          rx: 0.06 * bulk,
          rz: 0.064 * bulk,
          profile: (a) => 1 + Math.sin(a * 5) * 0.025,
        },
        // Above ankle cuff (slight jogger gather)
        {
          center: ankle.clone().add(new THREE.Vector3(0, 0.06, 0)),
          rx: 0.056,
          rz: 0.058,
          profile: (a) => 1 + Math.sin(a * 6) * 0.03,
        },
        // Ribbed ankle cuff
        { center: ankle.clone().add(new THREE.Vector3(0, 0.042, 0)), rx: 0.049, rz: 0.051 },
        { center: ankle.clone().add(new THREE.Vector3(0, 0.012, 0)), rx: 0.047, rz: 0.049 },
      ];
      bottomParts.push(buildLoftedGeometry(legRings, 20));

      // Tailored outer-thigh cargo pocket
      if (def.clothing.bottomStyle === 'cargo_pants') {
        const pocketPos = hip.clone().lerp(knee, 0.46);
        const pocketRings: LoftRing[] = [
          {
            center: new THREE.Vector3(pocketPos.x + sign * 0.078 * bulk, pocketPos.y + 0.062, pocketPos.z),
            rx: 0.02,
            rz: 0.046,
          },
          {
            center: new THREE.Vector3(pocketPos.x + sign * 0.08 * bulk, pocketPos.y + 0.038, pocketPos.z),
            rx: 0.024,
            rz: 0.048,
          },
          {
            center: new THREE.Vector3(pocketPos.x + sign * 0.078 * bulk, pocketPos.y - 0.055, pocketPos.z),
            rx: 0.02,
            rz: 0.045,
          },
        ];
        bottomParts.push(buildLoftedGeometry(pocketRings, 12, true, true));
      }
    }

    // 3. ERGONOMIC LOFTED SAGE CLOGS
    const buildShoe = (side: 'left' | 'right') => {
      const foot = p[`${side}Foot`];
      const toes = p[`${side}Toes`];
      const baseY = foot.y - 0.02;

      const bodyParts: THREE.BufferGeometry[] = [];
      const soleParts: THREE.BufferGeometry[] = [];

      if (def.clothing.shoeStyle === 'clog') {
        const clogRings: LoftRing[] = [
          { center: new THREE.Vector3(foot.x, baseY + 0.028, foot.z - 0.045), rx: 0.042, rz: 0.02 },
          { center: new THREE.Vector3(foot.x, baseY + 0.034, foot.z), rx: 0.048, rz: 0.03 },
          { center: new THREE.Vector3(foot.x, baseY + 0.032, (foot.z + toes.z) * 0.5), rx: 0.052, rz: 0.048 },
          { center: new THREE.Vector3(foot.x, baseY + 0.026, toes.z + 0.025), rx: 0.05, rz: 0.042 },
          { center: new THREE.Vector3(foot.x, baseY + 0.015, toes.z + 0.058), rx: 0.032, rz: 0.022 },
        ];
        bodyParts.push(buildLoftedGeometry(clogRings, 18, true, true));

        // Heel strap
        const strap = buildTaperedTube(
          [
            new THREE.Vector3(foot.x + 0.046, baseY + 0.034, foot.z - 0.005),
            new THREE.Vector3(foot.x + 0.038, baseY + 0.042, foot.z - 0.045),
            new THREE.Vector3(foot.x, baseY + 0.044, foot.z - 0.055),
            new THREE.Vector3(foot.x - 0.038, baseY + 0.042, foot.z - 0.045),
            new THREE.Vector3(foot.x - 0.046, baseY + 0.034, foot.z - 0.005),
          ],
          () => 0.0075,
          12,
          6,
          0.6,
        );
        bodyParts.push(strap);

        // Side strap rivets
        for (const rSign of [1, -1]) {
          const rivet = new THREE.CylinderGeometry(0.007, 0.007, 0.006, 10);
          rivet.rotateZ(Math.PI * 0.5);
          rivet.translate(foot.x + rSign * 0.048, baseY + 0.034, foot.z - 0.005);
          soleParts.push(rivet);
        }
      } else {
        const upper = new THREE.BoxGeometry(0.088, 0.052, 0.21, 2, 2, 3);
        upper.translate(foot.x, baseY + 0.026, (foot.z + toes.z) * 0.5 + 0.01);
        bodyParts.push(upper);
      }

      // Contoured outsole
      const soleRings: LoftRing[] = [
        { center: new THREE.Vector3(foot.x, baseY + 0.014, foot.z - 0.045), rx: 0.044, rz: 0.02 },
        { center: new THREE.Vector3(foot.x, baseY + 0.006, (foot.z + toes.z) * 0.5), rx: 0.054, rz: 0.09 },
        { center: new THREE.Vector3(foot.x, baseY + 0.004, toes.z + 0.04), rx: 0.042, rz: 0.03 },
      ];
      soleParts.push(buildLoftedGeometry(soleRings, 16, true, true));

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
