import * as THREE from 'three';
import { createMvsrCollege } from './CollegeBuilder';
import { CollisionWorld } from './CollisionWorld';
import { createRemainingDistricts } from './DistrictsBuilder';
import { createEnvironmentProps } from './EnvironmentPropsBuilder';
import { createRoadNetwork } from './RoadBuilder';
import { createTerrainAndOcean, sampleIslandHeight } from './TerrainBuilder';
import { createIslandVegetation } from './VegetationBuilder';
import { CLASSROOM_ORIGIN } from '../cinematic/ClassroomLayout';
import {
  createSeededRandom,
  getDistrictAt,
  ISLAND_DISTRICTS,
  KITTU_SPAWN_REGIONS,
  PLAYER_SPAWN_POINT,
  WORLD_CONFIG,
} from './WorldConfig';

export { sampleIslandHeight, getDistrictAt, ISLAND_DISTRICTS, KITTU_SPAWN_REGIONS, PLAYER_SPAWN_POINT, WORLD_CONFIG };

export interface IslandWorldBundle {
  group: THREE.Group;
  oceanMesh: THREE.Mesh;
  collisionWorld: CollisionWorld;
  sampleGroundHeight: (x: number, z: number) => number;
  sampleWalkableHeight: (x: number, z: number) => number;
  setQuality: (quality: 'low' | 'medium' | 'high') => void;
  update: (timeSec: number) => void;
  dispose: () => void;
}

/**
 * Assembles the complete deterministic, continuous BLAST BABLU! island world,
 * registers all static & dynamic colliders into CollisionWorld, and drives subtle
 * environmental ambience (wind sway, animated ocean waves, drifting pollen, circling birds).
 */
export function createIslandWorld(): IslandWorldBundle {
  const group = new THREE.Group();
  group.name = 'blast_bablu_island_world';

  const collisionWorld = new CollisionWorld();
  const terrain = createTerrainAndOcean();
  const roads = createRoadNetwork(collisionWorld);
  const college = createMvsrCollege(collisionWorld);
  const districts = createRemainingDistricts(collisionWorld);
  const vegetation = createIslandVegetation(collisionWorld);
  const envProps = createEnvironmentProps(collisionWorld);

  group.add(terrain.group);
  group.add(roads.group);
  group.add(college.group);
  group.add(districts.group);
  group.add(vegetation.group);
  group.add(envProps.group);

  // Subtle ambient airborne pollen / dust motes
  const rand = createSeededRandom(WORLD_CONFIG.seed + 909);
  const moteCount = 180;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const mx = (rand() - 0.5) * 260;
    const mz = (rand() - 0.5) * 260;
    motePos[i * 3] = mx;
    motePos[i * 3 + 1] = Math.max(1.5, sampleIslandHeight(mx, mz)) + 1.2 + rand() * 8.0;
    motePos[i * 3 + 2] = mz;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: '#f8f3d4',
    size: 0.42,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const pollen = new THREE.Points(moteGeo, moteMat);
  pollen.name = 'ambient_pollen';
  group.add(pollen);

  // Subtle distant circling birds
  const birdGroup = new THREE.Group();
  birdGroup.name = 'ambient_birds';
  const birdGeo = new THREE.ConeGeometry(0.45, 1.8, 3);
  birdGeo.rotateZ(Math.PI / 2);
  const birdMat = new THREE.MeshBasicMaterial({ color: '#1e293b' });
  const birds: Array<{ mesh: THREE.Mesh; radius: number; speed: number; y: number; phase: number }> = [];
  for (let i = 0; i < 6; i++) {
    const mesh = new THREE.Mesh(birdGeo, birdMat);
    birdGroup.add(mesh);
    birds.push({
      mesh,
      radius: 55 + i * 18,
      speed: 0.16 + i * 0.02,
      y: 38 + (i % 3) * 8,
      phase: (i / 6) * Math.PI * 2,
    });
  }
  group.add(birdGroup);

  const update = (timeSec: number) => {
    terrain.update(timeSec);
    vegetation.updateWind(timeSec);
    pollen.position.x = Math.sin(timeSec * 0.22) * 3.5;
    pollen.position.y = Math.cos(timeSec * 0.31) * 0.8;
    for (const b of birds) {
      const ang = b.phase + timeSec * b.speed;
      b.mesh.position.set(Math.cos(ang) * b.radius, b.y + Math.sin(timeSec * 1.6 + b.phase) * 1.2, Math.sin(ang) * b.radius);
      b.mesh.rotation.y = -ang;
    }
  };

  const industrialDistrict = ISLAND_DISTRICTS.find((d) => d.id === 'old_industrial')!;
  const collegeBaseY = sampleIslandHeight(0, 0);
  const industrialBaseY = sampleIslandHeight(industrialDistrict.centerX, industrialDistrict.centerZ);

  // Exact top-of-surface query including paved roads, MVSR courtyard (+0.12), and industrial yard (+0.15)
  // so character soles sit flush on TOP of roads/pads instead of sinking underneath them.
  const sampleWalkableHeight = (x: number, z: number): number => {
    let h = sampleIslandHeight(x, z);
    const roadOff = roads.getSurfaceOffset(x, z);
    if (roadOff > 0) h += roadOff;
    if (Math.abs(x) <= 33 && z >= -27 && z <= 35) {
      h = Math.max(h, collegeBaseY + 0.12);
    }
    if (
      Math.abs(x - CLASSROOM_ORIGIN.x) <= CLASSROOM_ORIGIN.width / 2 &&
      Math.abs(z - CLASSROOM_ORIGIN.z) <= CLASSROOM_ORIGIN.depth / 2
    ) {
      h = Math.max(h, collegeBaseY + 0.24);
    }
    if (
      Math.abs(x - industrialDistrict.centerX) <= 28 &&
      Math.abs(z - industrialDistrict.centerZ) <= 24
    ) {
      h = Math.max(h, industrialBaseY + 0.15);
    }
    return h;
  };

  return {
    group,
    oceanMesh: terrain.oceanMesh,
    collisionWorld,
    sampleGroundHeight: sampleIslandHeight,
    sampleWalkableHeight,
    setQuality: (quality) => vegetation.setQuality(quality),
    update,
    dispose: () => {
      terrain.dispose();
      roads.dispose();
      college.dispose();
      districts.dispose();
      vegetation.dispose();
      envProps.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      birdGeo.dispose();
      birdMat.dispose();
      collisionWorld.clear();
    },
  };
}
