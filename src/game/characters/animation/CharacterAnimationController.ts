import * as THREE from 'three';
import { type HumanoidBoneName, type HumanoidRig } from '../rig/HumanoidSkeletonFactory';

export type LocomotionClipName = 'idle' | 'walk' | 'run' | 'jump';

function eulerTrack(
  boneName: HumanoidBoneName,
  times: number[],
  rotationsDeg: Array<[number, number, number]>,
): THREE.QuaternionKeyframeTrack {
  const values: number[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'XYZ');
  for (const [rx, ry, rz] of rotationsDeg) {
    e.set(
      THREE.MathUtils.degToRad(rx),
      THREE.MathUtils.degToRad(ry),
      THREE.MathUtils.degToRad(rz),
      'XYZ',
    );
    q.setFromEuler(e);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values);
}

function posOffsetTrack(
  boneName: HumanoidBoneName,
  basePos: THREE.Vector3,
  times: number[],
  offsets: Array<[number, number, number]>,
): THREE.VectorKeyframeTrack {
  const values: number[] = [];
  for (const [dx, dy, dz] of offsets) {
    values.push(basePos.x + dx, basePos.y + dy, basePos.z + dz);
  }
  return new THREE.VectorKeyframeTrack(`${boneName}.position`, times, values);
}

/**
 * Generates shared in-place humanoid animation clips compatible with every
 * character built from HumanoidSkeletonFactory.
 */
export function buildSharedLocomotionClips(rig: HumanoidRig): Record<LocomotionClipName, THREE.AnimationClip> {
  const pelvisBase = rig.bones.pelvis.position.clone();

  // 1. IDLE (2.4s loop)
  const idleTimes = [0, 0.6, 1.2, 1.8, 2.4];
  const idleClip = new THREE.AnimationClip('idle', 2.4, [
    posOffsetTrack('pelvis', pelvisBase, idleTimes, [
      [0, 0, 0],
      [0, -0.006, 0],
      [0, 0, 0],
      [0, -0.006, 0],
      [0, 0, 0],
    ]),
    eulerTrack('spine', idleTimes, [
      [1, 0, 0],
      [2.5, 1, 0],
      [1, 0, 0],
      [2.5, -1, 0],
      [1, 0, 0],
    ]),
    eulerTrack('chest', idleTimes, [
      [0, 0, 0],
      [-2, 0, 0],
      [0, 0, 0],
      [-2, 0, 0],
      [0, 0, 0],
    ]),
    eulerTrack('head', idleTimes, [
      [0, 0, 0],
      [1.5, 3, 0],
      [0, 0, 0],
      [1.5, -3, 0],
      [0, 0, 0],
    ]),
    eulerTrack('leftUpperArm', idleTimes, [
      [2, 0, 7],
      [4, 0, 8],
      [2, 0, 7],
      [0, 0, 6.5],
      [2, 0, 7],
    ]),
    eulerTrack('rightUpperArm', idleTimes, [
      [2, 0, -7],
      [0, 0, -6.5],
      [2, 0, -7],
      [4, 0, -8],
      [2, 0, -7],
    ]),
    eulerTrack('leftForearm', idleTimes, [
      [-10, 0, 0],
      [-12, 0, 0],
      [-10, 0, 0],
      [-9, 0, 0],
      [-10, 0, 0],
    ]),
    eulerTrack('rightForearm', idleTimes, [
      [-10, 0, 0],
      [-9, 0, 0],
      [-10, 0, 0],
      [-12, 0, 0],
      [-10, 0, 0],
    ]),
  ]);

  // 2. WALK (1.0s in-place loop)
  const walkTimes = [0, 0.25, 0.5, 0.75, 1.0];
  const walkClip = new THREE.AnimationClip('walk', 1.0, [
    posOffsetTrack('pelvis', pelvisBase, walkTimes, [
      [0, -0.02, 0],
      [0, 0.015, 0],
      [0, -0.02, 0],
      [0, 0.015, 0],
      [0, -0.02, 0],
    ]),
    eulerTrack('pelvis', walkTimes, [
      [2, -5, 1],
      [2, 0, 0],
      [2, 5, -1],
      [2, 0, 0],
      [2, -5, 1],
    ]),
    eulerTrack('spine', walkTimes, [
      [4, 4, 0],
      [3, 0, 0],
      [4, -4, 0],
      [3, 0, 0],
      [4, 4, 0],
    ]),
    eulerTrack('chest', walkTimes, [
      [3, 5, 0],
      [2, 0, 0],
      [3, -5, 0],
      [2, 0, 0],
      [3, 5, 0],
    ]),
    eulerTrack('head', walkTimes, [
      [-3, -4, 0],
      [-2, 0, 0],
      [-3, 4, 0],
      [-2, 0, 0],
      [-3, -4, 0],
    ]),
    // Legs (opposite to arms)
    eulerTrack('leftUpperLeg', walkTimes, [
      [-26, 0, 0],
      [2, 0, 0],
      [24, 0, 0],
      [-14, 0, 0],
      [-26, 0, 0],
    ]),
    eulerTrack('leftLowerLeg', walkTimes, [
      [8, 0, 0],
      [4, 0, 0],
      [18, 0, 0],
      [48, 0, 0],
      [8, 0, 0],
    ]),
    eulerTrack('leftFoot', walkTimes, [
      [-10, 0, 0],
      [0, 0, 0],
      [14, 0, 0],
      [-12, 0, 0],
      [-10, 0, 0],
    ]),
    eulerTrack('rightUpperLeg', walkTimes, [
      [24, 0, 0],
      [-14, 0, 0],
      [-26, 0, 0],
      [2, 0, 0],
      [24, 0, 0],
    ]),
    eulerTrack('rightLowerLeg', walkTimes, [
      [18, 0, 0],
      [48, 0, 0],
      [8, 0, 0],
      [4, 0, 0],
      [18, 0, 0],
    ]),
    eulerTrack('rightFoot', walkTimes, [
      [14, 0, 0],
      [-12, 0, 0],
      [-10, 0, 0],
      [0, 0, 0],
      [14, 0, 0],
    ]),
    // Arms
    eulerTrack('leftUpperArm', walkTimes, [
      [22, 0, 6],
      [0, 0, 6],
      [-24, 0, 6],
      [0, 0, 6],
      [22, 0, 6],
    ]),
    eulerTrack('leftForearm', walkTimes, [
      [-12, 0, 0],
      [-18, 0, 0],
      [-32, 0, 0],
      [-18, 0, 0],
      [-12, 0, 0],
    ]),
    eulerTrack('rightUpperArm', walkTimes, [
      [-24, 0, -6],
      [0, 0, -6],
      [22, 0, -6],
      [0, 0, -6],
      [-24, 0, -6],
    ]),
    eulerTrack('rightForearm', walkTimes, [
      [-32, 0, 0],
      [-18, 0, 0],
      [-12, 0, 0],
      [-18, 0, 0],
      [-32, 0, 0],
    ]),
  ]);

  // 3. RUN (0.64s in-place loop)
  const runTimes = [0, 0.16, 0.32, 0.48, 0.64];
  const runClip = new THREE.AnimationClip('run', 0.64, [
    posOffsetTrack('pelvis', pelvisBase, runTimes, [
      [0, -0.05, 0],
      [0, 0.04, 0],
      [0, -0.05, 0],
      [0, 0.04, 0],
      [0, -0.05, 0],
    ]),
    eulerTrack('pelvis', runTimes, [
      [8, -8, 2],
      [8, 0, 0],
      [8, 8, -2],
      [8, 0, 0],
      [8, -8, 2],
    ]),
    eulerTrack('spine', runTimes, [
      [10, 7, 0],
      [8, 0, 0],
      [10, -7, 0],
      [8, 0, 0],
      [10, 7, 0],
    ]),
    eulerTrack('chest', runTimes, [
      [8, 8, 0],
      [6, 0, 0],
      [8, -8, 0],
      [6, 0, 0],
      [8, 8, 0],
    ]),
    eulerTrack('head', runTimes, [
      [-12, -8, 0],
      [-10, 0, 0],
      [-12, 8, 0],
      [-10, 0, 0],
      [-12, -8, 0],
    ]),
    eulerTrack('leftUpperLeg', runTimes, [
      [-48, 0, 0],
      [-10, 0, 0],
      [42, 0, 0],
      [-28, 0, 0],
      [-48, 0, 0],
    ]),
    eulerTrack('leftLowerLeg', runTimes, [
      [22, 0, 0],
      [12, 0, 0],
      [35, 0, 0],
      [88, 0, 0],
      [22, 0, 0],
    ]),
    eulerTrack('leftFoot', runTimes, [
      [-15, 0, 0],
      [5, 0, 0],
      [24, 0, 0],
      [-18, 0, 0],
      [-15, 0, 0],
    ]),
    eulerTrack('rightUpperLeg', runTimes, [
      [42, 0, 0],
      [-28, 0, 0],
      [-48, 0, 0],
      [-10, 0, 0],
      [42, 0, 0],
    ]),
    eulerTrack('rightLowerLeg', runTimes, [
      [35, 0, 0],
      [88, 0, 0],
      [22, 0, 0],
      [12, 0, 0],
      [35, 0, 0],
    ]),
    eulerTrack('rightFoot', runTimes, [
      [24, 0, 0],
      [-18, 0, 0],
      [-15, 0, 0],
      [5, 0, 0],
      [24, 0, 0],
    ]),
    eulerTrack('leftUpperArm', runTimes, [
      [46, 0, 8],
      [0, 0, 8],
      [-52, 0, 8],
      [0, 0, 8],
      [46, 0, 8],
    ]),
    eulerTrack('leftForearm', runTimes, [
      [-72, 0, 0],
      [-80, 0, 0],
      [-92, 0, 0],
      [-80, 0, 0],
      [-72, 0, 0],
    ]),
    eulerTrack('rightUpperArm', runTimes, [
      [-52, 0, -8],
      [0, 0, -8],
      [46, 0, -8],
      [0, 0, -8],
      [-52, 0, -8],
    ]),
    eulerTrack('rightForearm', runTimes, [
      [-92, 0, 0],
      [-80, 0, 0],
      [-72, 0, 0],
      [-80, 0, 0],
      [-92, 0, 0],
    ]),
  ]);

  // 4. JUMP (1.1s in-place cycle: crouch -> launch -> apex -> land -> recover)
  const jumpTimes = [0, 0.18, 0.45, 0.72, 0.9, 1.1];
  const jumpClip = new THREE.AnimationClip('jump', 1.1, [
    posOffsetTrack('pelvis', pelvisBase, jumpTimes, [
      [0, 0, 0],
      [0, -0.14, 0],
      [0, 0.36, 0],
      [0, 0.12, 0],
      [0, -0.12, 0],
      [0, 0, 0],
    ]),
    eulerTrack('spine', jumpTimes, [
      [0, 0, 0],
      [14, 0, 0],
      [-6, 0, 0],
      [4, 0, 0],
      [12, 0, 0],
      [0, 0, 0],
    ]),
    eulerTrack('leftUpperLeg', jumpTimes, [
      [0, 0, 0],
      [-42, 0, 0],
      [-32, 0, 0],
      [-18, 0, 0],
      [-38, 0, 0],
      [0, 0, 0],
    ]),
    eulerTrack('leftLowerLeg', jumpTimes, [
      [0, 0, 0],
      [78, 0, 0],
      [54, 0, 0],
      [20, 0, 0],
      [68, 0, 0],
      [0, 0, 0],
    ]),
    eulerTrack('rightUpperLeg', jumpTimes, [
      [0, 0, 0],
      [-42, 0, 0],
      [-18, 0, 0],
      [-22, 0, 0],
      [-38, 0, 0],
      [0, 0, 0],
    ]),
    eulerTrack('rightLowerLeg', jumpTimes, [
      [0, 0, 0],
      [78, 0, 0],
      [28, 0, 0],
      [22, 0, 0],
      [68, 0, 0],
      [0, 0, 0],
    ]),
    eulerTrack('leftUpperArm', jumpTimes, [
      [2, 0, 7],
      [28, 0, 12],
      [-120, 0, 22],
      [-85, 0, 28],
      [16, 0, 14],
      [2, 0, 7],
    ]),
    eulerTrack('rightUpperArm', jumpTimes, [
      [2, 0, -7],
      [28, 0, -12],
      [-120, 0, -22],
      [-85, 0, -28],
      [16, 0, -14],
      [2, 0, -7],
    ]),
    eulerTrack('leftForearm', jumpTimes, [
      [-10, 0, 0],
      [-35, 0, 0],
      [-24, 0, 0],
      [-30, 0, 0],
      [-32, 0, 0],
      [-10, 0, 0],
    ]),
    eulerTrack('rightForearm', jumpTimes, [
      [-10, 0, 0],
      [-35, 0, 0],
      [-24, 0, 0],
      [-30, 0, 0],
      [-32, 0, 0],
      [-10, 0, 0],
    ]),
  ]);

  return {
    idle: idleClip,
    walk: walkClip,
    run: runClip,
    jump: jumpClip,
  };
}

/**
 * Reusable AnimationMixer controller supporting smooth crossfade blending,
 * speed scaling, pause/resume, and time scrubbing.
 */
export class CharacterAnimationController {
  readonly mixer: THREE.AnimationMixer;
  readonly clips: Record<LocomotionClipName, THREE.AnimationClip>;
  private actions: Record<LocomotionClipName, THREE.AnimationAction>;
  private activeName: LocomotionClipName = 'idle';
  private paused = false;

  constructor(root: THREE.Object3D, rig: HumanoidRig) {
    this.mixer = new THREE.AnimationMixer(root);
    this.clips = buildSharedLocomotionClips(rig);
    this.actions = {
      idle: this.mixer.clipAction(this.clips.idle),
      walk: this.mixer.clipAction(this.clips.walk),
      run: this.mixer.clipAction(this.clips.run),
      jump: this.mixer.clipAction(this.clips.jump),
    };
    this.actions.idle.play();
  }

  play(name: LocomotionClipName, fadeDuration = 0.22): void {
    if (name === this.activeName) return;
    const prev = this.actions[this.activeName];
    const next = this.actions[name];
    next.reset();
    next.setEffectiveTimeScale(1);
    next.setEffectiveWeight(1);
    next.play();
    prev.crossFadeTo(next, fadeDuration, true);
    this.activeName = name;
  }

  getActiveName(): LocomotionClipName {
    return this.activeName;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.mixer.timeScale = paused ? 0 : this.timeScale;
  }

  private timeScale = 1;

  setSpeed(speed: number): void {
    this.timeScale = speed;
    if (!this.paused) {
      this.mixer.timeScale = speed;
    }
  }

  update(deltaSeconds: number): void {
    this.mixer.update(deltaSeconds);
  }

  dispose(): void {
    this.mixer.stopAllAction();
  }
}
