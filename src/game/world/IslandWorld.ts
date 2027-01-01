import * as THREE from 'three';
import { createMvsrCollege } from './CollegeBuilder';
import { createRemainingDistricts } from './DistrictsBuilder';
import { createRoadNetwork } from './RoadBuilder';
import { createTerrainAndOcean, sampleIslandHeight } from './TerrainBuilder';
import { createIslandVegetation } from './VegetationBuilder';
import { getDistrictAt, ISLAND_DISTRICTS, KITTU_SPAWN_REGIONS, PLAYER_SPAWN_POINT, WORLD_CONFIG } from './WorldConfig';

export { sampleIslandHeight, getDistrictAt, ISLAND_DISTRICTS, KITTU_SPAWN_REGIONS, PLAYER_SPAWN_POINT, WORLD_CONFIG };

export interface IslandWorldBundle {
  group: THREE.Group;
  oceanMesh: THREE.Mesh;
  sampleGroundHeight: (x: number, z: number) => number;
  dispose: () => void;
}

/**
 * Assembles the complete deterministic, continuous BLAST BABLU! island world.
 * Every connected multiplayer client generates the exact same world geometry and heights.
 */
export function createIslandWorld(): IslandWorldBundle {
  const group = new THREE.Group();
  group.name = 'blast_bablu_island_world';

  const terrain = createTerrainAndOcean();
  const roads = createRoadNetwork();
  const college = createMvsrCollege();
  const districts = createRemainingDistricts();
  const vegetation = createIslandVegetation();

  group.add(terrain.group);
  group.add(roads.group);
  group.add(college.group);
  group.add(districts.group);
  group.add(vegetation.group);

  return {
    group,
    oceanMesh: terrain.oceanMesh,
    sampleGroundHeight: sampleIslandHeight,
    dispose: () => {
      terrain.dispose();
      roads.dispose();
      college.dispose();
      districts.dispose();
      vegetation.dispose();
    },
  };
}
