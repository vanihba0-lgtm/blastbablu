import * as THREE from 'three';

/**
 * Standard humanoid bone names shared across all 10 playable characters
 * and both male/female body templates.
 */
export const HUMANOID_BONE_NAMES = [
  'root',
  'pelvis',
  'spine',
  'chest',
  'neck',
  'head',
  'leftClavicle',
  'leftUpperArm',
  'leftForearm',
  'leftWrist',
  'leftHand',
  'leftFingers',
  'rightClavicle',
  'rightUpperArm',
  'rightForearm',
  'rightWrist',
  'rightHand',
  'rightFingers',
  'leftUpperLeg',
  'leftLowerLeg',
  'leftAnkle',
  'leftFoot',
  'leftToes',
  'rightUpperLeg',
  'rightLowerLeg',
  'rightAnkle',
  'rightFoot',
  'rightToes',
] as const;

export type HumanoidBoneName = (typeof HUMANOID_BONE_NAMES)[number];

export interface BodyProportions {
  heightScale: number;
  shoulderWidth: number;
  hipWidth: number;
  chestDepth: number;
  waistWidth: number;
  armLengthScale: number;
  legLengthScale: number;
  headScale: number;
  muscleBulk: number;
}

export interface HumanoidRig {
  rootBone: THREE.Bone;
  skeleton: THREE.Skeleton;
  bones: Record<HumanoidBoneName, THREE.Bone>;
  boneIndices: Record<HumanoidBoneName, number>;
  /** World-space (bind-pose) positions of each bone for skin weight calculation */
  bindPositions: Record<HumanoidBoneName, THREE.Vector3>;
}

/**
 * Constructs a genuine, reusable Three.js humanoid skeleton with
 * full hierarchy: pelvis, spine, chest, neck, head, clavicles,
 * arms, elbows, forearms, wrists, hands, fingers, legs, knees, ankles, feet, toes.
 */
export class HumanoidSkeletonFactory {
  static create(proportions: BodyProportions): HumanoidRig {
    const s = proportions.heightScale;
    const legS = proportions.legLengthScale;
    const armS = proportions.armLengthScale;
    const shW = proportions.shoulderWidth;
    const hipW = proportions.hipWidth;

    const bones = {} as Record<HumanoidBoneName, THREE.Bone>;
    for (const name of HUMANOID_BONE_NAMES) {
      const bone = new THREE.Bone();
      bone.name = name;
      bones[name] = bone;
    }

    // Build parent-child hierarchy with local offsets (bind pose facing +Z)
    const root = bones.root;
    root.position.set(0, 0, 0);

    const pelvisY = 0.92 * s * legS;
    bones.pelvis.position.set(0, pelvisY, 0);
    root.add(bones.pelvis);

    bones.spine.position.set(0, 0.14 * s, 0);
    bones.pelvis.add(bones.spine);

    bones.chest.position.set(0, 0.22 * s, 0);
    bones.spine.add(bones.chest);

    bones.neck.position.set(0, 0.21 * s, 0);
    bones.chest.add(bones.neck);

    bones.head.position.set(0, 0.10 * s, 0);
    bones.neck.add(bones.head);

    // Left arm (+X is anatomical left when facing +Z)
    bones.leftClavicle.position.set(0.05 * shW, 0.16 * s, 0);
    bones.chest.add(bones.leftClavicle);

    bones.leftUpperArm.position.set(0.14 * shW, -0.02 * s, 0);
    bones.leftClavicle.add(bones.leftUpperArm);

    bones.leftForearm.position.set(0, -0.27 * s * armS, 0);
    bones.leftUpperArm.add(bones.leftForearm);

    bones.leftWrist.position.set(0, -0.24 * s * armS, 0);
    bones.leftForearm.add(bones.leftWrist);

    bones.leftHand.position.set(0, -0.04 * s * armS, 0);
    bones.leftWrist.add(bones.leftHand);

    bones.leftFingers.position.set(0, -0.07 * s * armS, 0);
    bones.leftHand.add(bones.leftFingers);

    // Right arm (-X is anatomical right when facing +Z)
    bones.rightClavicle.position.set(-0.05 * shW, 0.16 * s, 0);
    bones.chest.add(bones.rightClavicle);

    bones.rightUpperArm.position.set(-0.14 * shW, -0.02 * s, 0);
    bones.rightClavicle.add(bones.rightUpperArm);

    bones.rightForearm.position.set(0, -0.27 * s * armS, 0);
    bones.rightUpperArm.add(bones.rightForearm);

    bones.rightWrist.position.set(0, -0.24 * s * armS, 0);
    bones.rightForearm.add(bones.rightWrist);

    bones.rightHand.position.set(0, -0.04 * s * armS, 0);
    bones.rightWrist.add(bones.rightHand);

    bones.rightFingers.position.set(0, -0.07 * s * armS, 0);
    bones.rightHand.add(bones.rightFingers);

    // Left leg (+X)
    bones.leftUpperLeg.position.set(0.095 * hipW, -0.04 * s, 0);
    bones.pelvis.add(bones.leftUpperLeg);

    bones.leftLowerLeg.position.set(0, -0.42 * s * legS, 0);
    bones.leftUpperLeg.add(bones.leftLowerLeg);

    bones.leftAnkle.position.set(0, -0.39 * s * legS, 0);
    bones.leftLowerLeg.add(bones.leftAnkle);

    bones.leftFoot.position.set(0, -0.04 * s * legS, 0.04 * s);
    bones.leftAnkle.add(bones.leftFoot);

    bones.leftToes.position.set(0, -0.02 * s * legS, 0.10 * s);
    bones.leftFoot.add(bones.leftToes);

    // Right leg (-X)
    bones.rightUpperLeg.position.set(-0.095 * hipW, -0.04 * s, 0);
    bones.pelvis.add(bones.rightUpperLeg);

    bones.rightLowerLeg.position.set(0, -0.42 * s * legS, 0);
    bones.rightUpperLeg.add(bones.rightLowerLeg);

    bones.rightAnkle.position.set(0, -0.39 * s * legS, 0);
    bones.rightLowerLeg.add(bones.rightAnkle);

    bones.rightFoot.position.set(0, -0.04 * s * legS, 0.04 * s);
    bones.rightAnkle.add(bones.rightFoot);

    bones.rightToes.position.set(0, -0.02 * s * legS, 0.10 * s);
    bones.rightFoot.add(bones.rightToes);

    root.updateMatrixWorld(true);

    const boneList = HUMANOID_BONE_NAMES.map((name) => bones[name]);
    const boneIndices = {} as Record<HumanoidBoneName, number>;
    const bindPositions = {} as Record<HumanoidBoneName, THREE.Vector3>;

    boneList.forEach((bone, idx) => {
      const name = bone.name as HumanoidBoneName;
      boneIndices[name] = idx;
      const worldPos = new THREE.Vector3();
      bone.getWorldPosition(worldPos);
      bindPositions[name] = worldPos;
    });

    const skeleton = new THREE.Skeleton(boneList);
    skeleton.calculateInverses();

    return {
      rootBone: root,
      skeleton,
      bones,
      boneIndices,
      bindPositions,
    };
  }
}
