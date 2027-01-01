import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinnedObject } from 'three/examples/jsm/utils/SkeletonUtils.js';

export type ArbhitClipName = 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'land';

export interface ArbhitGltfInstance {
  root: THREE.Group;
  play(clip: ArbhitClipName, fadeDuration?: number): void;
  update(dt: number): void;
  dispose(): void;
  availableClips: string[];
}

const ARBHIT_GLB_URL = '/assets/characters/arbhit/rigged/arbhit_character_rigged.glb';

const CLIP_ALIAS_MAP: Record<ArbhitClipName, string[]> = {
  idle: ['Idle', 'idle'],
  walk: ['Walk', 'walk'],
  run: ['Run', 'run'],
  jump: ['Jump', 'jump'],
  fall: ['Fall', 'fall'],
  land: ['Land', 'land'],
};

let cachedGltfPromise: Promise<GLTF> | null = null;

function loadArbhitGltfAsset(): Promise<GLTF> {
  if (!cachedGltfPromise) {
    const loader = new GLTFLoader();
    cachedGltfPromise = loader.loadAsync(ARBHIT_GLB_URL).catch((err) => {
      // Allow retry if a transient network failure occurred
      cachedGltfPromise = null;
      throw err;
    });
  }
  return cachedGltfPromise;
}

/**
 * Loads the real rigged ARBHIT GLB exported from Blender 5.3.1 (cp10_v3_full -> 22-bone armature
 * + 6 NLA animation clips) and creates an independently animated SkeletonUtils clone per player.
 */
export async function createArbhitGltfInstance(): Promise<ArbhitGltfInstance> {
  const gltf = await loadArbhitGltfAsset();
  const clonedScene = cloneSkinnedObject(gltf.scene);

  const root = new THREE.Group();
  root.name = 'ARBHIT_GLB_ROOT';
  root.add(clonedScene);

  // Enable crisp shadows on every mesh without altering approved Blender materials
  clonedScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (obj.material) {
        // Ensure frustum culling never clips animated skinned sub-meshes unexpectedly
        obj.frustumCulled = false;
      }
    }
  });

  // Ground the model cleanly at local y = 0 (sole bottom)
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(clonedScene);
  if (Number.isFinite(box.min.y)) {
    clonedScene.position.y -= box.min.y;
  }

  // Build per-instance AnimationMixer and clip action map
  const mixer = new THREE.AnimationMixer(clonedScene);
  const clipByName = new Map<string, THREE.AnimationAction>();
  const availableClips: string[] = [];

  for (const clip of gltf.animations) {
    availableClips.push(clip.name);
    const action = mixer.clipAction(clip);
    action.enabled = true;
    const lower = clip.name.toLowerCase();
    if (lower === 'jump' || lower === 'land') {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    } else {
      action.setLoop(THREE.LoopRepeat, Infinity);
    }
    clipByName.set(clip.name, action);
  }

  let currentClip: ArbhitClipName | null = null;
  let currentAction: THREE.AnimationAction | null = null;

  const findAction = (target: ArbhitClipName): THREE.AnimationAction | null => {
    for (const candidate of CLIP_ALIAS_MAP[target]) {
      const exact = clipByName.get(candidate);
      if (exact) return exact;
    }
    return clipByName.get('Idle') ?? clipByName.values().next().value ?? null;
  };

  const play = (clip: ArbhitClipName, fadeDuration = 0.16) => {
    if (currentClip === clip) return;
    const nextAction = findAction(clip);
    if (!nextAction) return;

    if (currentAction && currentAction !== nextAction) {
      nextAction.reset();
      nextAction.play();
      currentAction.crossFadeTo(nextAction, fadeDuration, false);
    } else if (!currentAction) {
      nextAction.reset();
      nextAction.play();
    }
    currentClip = clip;
    currentAction = nextAction;
  };

  // Start in Idle immediately
  play('idle', 0);

  return {
    root,
    availableClips,
    play,
    update(dt: number) {
      mixer.update(dt);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(clonedScene);
    },
  };
}
