import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const SPACESHIP_GLB_URL = '/assets/spaceship/spaceship.glb';

export interface SpaceshipInstance {
  root: THREE.Group;
  engineMaterials: THREE.MeshStandardMaterial[];
  stripMaterials: THREE.MeshStandardMaterial[];
  setEngineIntensity: (intensity: number) => void;
  setStripIntensity: (intensity: number) => void;
  dispose: () => void;
}

let cachedShipPromise: Promise<GLTF> | null = null;

function loadSpaceshipGltf(): Promise<GLTF> {
  if (!cachedShipPromise) {
    const loader = new GLTFLoader();
    cachedShipPromise = loader.loadAsync(SPACESHIP_GLB_URL).catch((err) => {
      cachedShipPromise = null;
      throw err;
    });
  }
  return cachedShipPromise;
}

/**
 * Loads the real Blender-exported angular spacecraft GLB (`public/assets/spaceship/spaceship.glb`)
 * and exposes controllable engine core and cyan strip emission channels for cinematic scenes.
 */
export async function loadSpaceshipInstance(): Promise<SpaceshipInstance> {
  const gltf = await loadSpaceshipGltf();
  const clone = gltf.scene.clone(true);
  const root = new THREE.Group();
  root.name = 'SPACESHIP_CINEMATIC_ROOT';
  root.add(clone);

  const engineMaterials: THREE.MeshStandardMaterial[] = [];
  const stripMaterials: THREE.MeshStandardMaterial[] = [];

  clone.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    const n = obj.name.toUpperCase();
    if (obj.material instanceof THREE.MeshStandardMaterial) {
      const mat = obj.material.clone();
      obj.material = mat;
      if (n.includes('ENGINE_CORE')) {
        mat.emissive = new THREE.Color('#6ee7ff');
        mat.emissiveIntensity = 4.5;
        engineMaterials.push(mat);
      } else if (n.includes('LIGHT') || n.includes('STRIP') || n.includes('STRIPE')) {
        mat.emissive = new THREE.Color('#38d9ff');
        mat.emissiveIntensity = 2.6;
        stripMaterials.push(mat);
      }
    }
  });

  return {
    root,
    engineMaterials,
    stripMaterials,
    setEngineIntensity: (intensity: number) => {
      for (const m of engineMaterials) m.emissiveIntensity = intensity;
    },
    setStripIntensity: (intensity: number) => {
      for (const m of stripMaterials) m.emissiveIntensity = intensity;
    },
    dispose: () => {
      for (const m of engineMaterials) m.dispose();
      for (const m of stripMaterials) m.dispose();
    },
  };
}
