import * as THREE from 'three';
import { ISLAND_DISTRICTS, WORLD_CONFIG } from './WorldConfig';
import { createWorldTextures } from './WorldTextures';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function getDistrict(id: string) {
  return ISLAND_DISTRICTS.find((d) => d.id === id)!;
}

const COLLEGE = getDistrict('mvsr_college');
const VILLAGE = getDistrict('village');
const INDUSTRIAL = getDistrict('old_industrial');
const HIGHLANDS = getDistrict('highlands');
const CRASH = getDistrict('crash_zone');
const COASTAL = getDistrict('coastal_settlement');
const WILDERNESS = getDistrict('hidden_wilderness');

/**
 * Deterministic heightfield for the entire continuous island.
 * Shared identically by terrain mesh, roads, buildings, vegetation, and PlayerController.
 */
export function sampleIslandHeight(x: number, z: number): number {
  const angle = Math.atan2(z, x);
  const dist = Math.hypot(x, z);

  // Irregular natural coastline with bays and peninsulas for the expanded 1,500m island
  const coastRadius =
    562 +
    46 * Math.sin(angle * 2.0 + 0.4) +
    32 * Math.cos(angle * 3.0 - 0.8) +
    22 * Math.sin(angle * 5.0 + 1.1) +
    15 * Math.cos(angle * 7.0 - 0.3);

  const edgeMask = 1 - smoothstep(coastRadius - 96, coastRadius + 30, dist);
  if (edgeMask <= 0.0005) {
    return -7.5;
  }

  // Rolling organic landmass base
  const hills =
    2.6 +
    2.3 * Math.sin(x * 0.011 + 0.5) * Math.cos(z * 0.01 - 0.3) +
    1.25 * Math.sin(x * 0.024 - z * 0.02) +
    0.6 * Math.cos(x * 0.048 + z * 0.042);

  let h = hills * edgeMask - 7.5 * (1 - edgeMask);

  // Flatten coastal beach smoothly toward sea level
  const coastalDist = Math.hypot(x - COASTAL.centerX, z - COASTAL.centerZ);
  const coastalBlend = 1 - smoothstep(38, 108, coastalDist);
  h = h * (1 - coastalBlend * 0.65) + 1.2 * (coastalBlend * 0.65);

  // Elevate Highlands district naturally
  const highlandDist = Math.hypot(x - HIGHLANDS.centerX, z - HIGHLANDS.centerZ);
  const highlandPeak = 1 - smoothstep(14, 118, highlandDist);
  h += highlandPeak * 21.5 * edgeMask;

  // Carve Hidden Wilderness secluded lake basin
  const wildDist = Math.hypot(x - WILDERNESS.centerX, z - WILDERNESS.centerZ);
  const lakeDip = 1 - smoothstep(18, 48, wildDist);
  h -= lakeDip * 5.8;

  // Carve relocated Spaceship Crash Zone impact crater with raised ejecta rim (NW of MVSR College)
  const crashDist = Math.hypot(x - CRASH.centerX, z - CRASH.centerZ);
  if (crashDist < 42) {
    const rim = Math.exp(-Math.pow((crashDist - 21) / 6.5, 2)) * 3.4;
    const bowl = (1 - smoothstep(0, 19, crashDist)) * 3.8;
    h += rim - bowl;
  }

  // Blend flat, buildable pads for MVSR College, Village, and Old Industrial Area
  const collegeDist = Math.hypot(x - COLLEGE.centerX, z - COLLEGE.centerZ);
  const collegeFlat = 1 - smoothstep(38, 60, collegeDist);
  h = h * (1 - collegeFlat) + 2.4 * collegeFlat;

  const villageDist = Math.hypot(x - VILLAGE.centerX, z - VILLAGE.centerZ);
  const villageFlat = 1 - smoothstep(34, 72, villageDist);
  h = h * (1 - villageFlat * 0.85) + 2.2 * (villageFlat * 0.85);

  const indDist = Math.hypot(x - INDUSTRIAL.centerX, z - INDUSTRIAL.centerZ);
  const indFlat = 1 - smoothstep(36, 70, indDist);
  h = h * (1 - indFlat * 0.9) + 2.6 * (indFlat * 0.9);

  return h;
}

export function isOnLand(x: number, z: number): boolean {
  return sampleIslandHeight(x, z) > WORLD_CONFIG.seaLevel + 0.35;
}

export interface TerrainBundle {
  group: THREE.Group;
  oceanMesh: THREE.Mesh;
  update: (timeSec: number) => void;
  dispose: () => void;
}

export function createTerrainAndOcean(): TerrainBundle {
  const group = new THREE.Group();
  group.name = 'island_terrain_and_ocean';

  const size = WORLD_CONFIG.worldHalfSize * 2;
  const segs = WORLD_CONFIG.terrainSegments;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const cDeepSand = new THREE.Color('#9c8357');
  const cBeach = new THREE.Color('#bfa678');
  const cGrassLow = new THREE.Color('#3b6431');
  const cGrassMid = new THREE.Color('#274725');
  const cForestFloor = new THREE.Color('#1e381d');
  const cEarth = new THREE.Color('#6b5034');
  const cVillageSoil = new THREE.Color('#7c6445');
  const cIndustrialGravel = new THREE.Color('#646869');
  const cRock = new THREE.Color('#51555a');
  const cScorched = new THREE.Color('#221c1d');
  const cCampus = new THREE.Color('#436b38');
  const tmp = new THREE.Color();

  const FOREST = getDistrict('deep_forest');
  const WILD = getDistrict('hidden_wilderness');

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = sampleIslandHeight(x, z);
    pos.setY(i, y);

    const crashDist = Math.hypot(x - CRASH.centerX, z - CRASH.centerZ);
    const collegeDist = Math.hypot(x - COLLEGE.centerX, z - COLLEGE.centerZ);
    const forestDist = Math.hypot(x - FOREST.centerX, z - FOREST.centerZ);
    const wildDist = Math.hypot(x - WILD.centerX, z - WILD.centerZ);
    const villageDist = Math.hypot(x - VILLAGE.centerX, z - VILLAGE.centerZ);
    const indDist = Math.hypot(x - INDUSTRIAL.centerX, z - INDUSTRIAL.centerZ);

    const organicNoise = 0.5 + 0.5 * Math.sin(x * 0.045 + Math.cos(z * 0.032)) * Math.cos(z * 0.043);
    const patchNoise = 0.5 + 0.5 * Math.sin(x * 0.11 - z * 0.09);
    const micro = 0.91 + 0.18 * (0.5 + 0.5 * Math.sin(x * 0.21 + z * 0.17));

    if (y < 0.2) {
      tmp.copy(cDeepSand);
    } else if (y < 1.35) {
      tmp.copy(cBeach).lerp(cGrassLow, smoothstep(0.55, 1.35, y)).multiplyScalar(micro);
    } else if (y > 11.5) {
      tmp.copy(cGrassMid).lerp(cRock, smoothstep(11.5, 19.5, y)).multiplyScalar(micro);
    } else {
      tmp.copy(cGrassLow).lerp(cGrassMid, organicNoise * 0.78).multiplyScalar(micro);
      // Irregular subtle soil patches between lush grass areas
      if (patchNoise > 0.76) {
        tmp.lerp(cEarth, (patchNoise - 0.76) * 1.4);
      }
      if (y > 6.8) {
        tmp.lerp(cEarth, smoothstep(6.8, 11.0, y) * 0.52);
      }
    }

    if (forestDist < 82) {
      tmp.lerp(cForestFloor, (1 - smoothstep(26, 82, forestDist)) * 0.68);
    }
    if (wildDist < 62) {
      tmp.lerp(cForestFloor, (1 - smoothstep(18, 62, wildDist)) * 0.55);
    }
    if (villageDist < 48) {
      tmp.lerp(cVillageSoil, (1 - smoothstep(18, 48, villageDist)) * (0.35 + patchNoise * 0.25));
    }
    if (indDist < 42) {
      tmp.lerp(cIndustrialGravel, (1 - smoothstep(20, 42, indDist)) * 0.72);
    }
    if (collegeDist < 52) {
      tmp.lerp(cCampus, 1 - smoothstep(34, 52, collegeDist));
    }
    if (crashDist < 34) {
      tmp.lerp(cScorched, (1 - smoothstep(8, 34, crashDist)) * 0.92);
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const textures = typeof document !== 'undefined' ? createWorldTextures() : null;
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: textures?.grassGroundMap ?? null,
    roughness: 0.95,
    metalness: 0.01,
  });

  const terrainMesh = new THREE.Mesh(geo, terrainMat);
  terrainMesh.name = 'island_terrain';
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Deeper tropical ocean with coherent directional multi-wave swells
  const oceanGeo = new THREE.PlaneGeometry(WORLD_CONFIG.oceanSize, WORLD_CONFIG.oceanSize, 36, 36);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanBaseY = new Float32Array((oceanGeo.attributes.position as THREE.BufferAttribute).count);
  const oceanMat = new THREE.MeshStandardMaterial({
    color: '#114e68',
    roughness: 0.2,
    metalness: 0.24,
    transparent: true,
    opacity: 0.9,
  });
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.name = 'island_ocean';
  oceanMesh.position.y = WORLD_CONFIG.seaLevel;
  oceanMesh.receiveShadow = true;
  group.add(oceanMesh);

  // Subtle shoreline foam ring around the expanded 1,500m island perimeter
  const foamGeo = new THREE.RingGeometry(495, 580, 96);
  foamGeo.rotateX(-Math.PI / 2);
  const foamMat = new THREE.MeshBasicMaterial({
    color: '#cdeaf2',
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  const foamRing = new THREE.Mesh(foamGeo, foamMat);
  foamRing.position.y = WORLD_CONFIG.seaLevel + 0.08;
  group.add(foamRing);

  // Secluded Hidden Wilderness lake surface
  const lakeGeo = new THREE.CircleGeometry(34, 40);
  lakeGeo.rotateX(-Math.PI / 2);
  const lakeMat = new THREE.MeshStandardMaterial({
    color: '#185e72',
    roughness: 0.18,
    metalness: 0.24,
    transparent: true,
    opacity: 0.88,
  });
  const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
  lakeMesh.position.set(WILDERNESS.centerX, 0.35, WILDERNESS.centerZ);
  lakeMesh.name = 'wilderness_lake';
  group.add(lakeMesh);

  const oceanPos = oceanGeo.attributes.position as THREE.BufferAttribute;
  let lastNormalUpdate = -1;
  const update = (timeSec: number) => {
    for (let i = 0; i < oceanPos.count; i++) {
      const ox = oceanPos.getX(i);
      const oz = oceanPos.getZ(i);
      // 3 coherent directional wave trains travelling smoothly across the island
      const w1 = Math.sin(ox * 0.018 + oz * 0.008 + timeSec * 0.95) * 0.28;
      const w2 = Math.sin(ox * 0.009 - oz * 0.021 + timeSec * 0.72) * 0.18;
      const w3 = Math.cos((ox + oz) * 0.032 - timeSec * 1.15) * 0.08;
      oceanPos.setY(i, oceanBaseY[i] + w1 + w2 + w3);
    }
    oceanPos.needsUpdate = true;
    // Refresh specular wave normals smoothly at ~12 Hz without overloading the GPU
    if (timeSec - lastNormalUpdate > 0.08) {
      lastNormalUpdate = timeSec;
      oceanGeo.computeVertexNormals();
    }
    foamMat.opacity = 0.11 + Math.sin(timeSec * 0.85) * 0.04;
  };

  return {
    group,
    oceanMesh,
    update,
    dispose: () => {
      geo.dispose();
      terrainMat.dispose();
      oceanGeo.dispose();
      oceanMat.dispose();
      foamGeo.dispose();
      foamMat.dispose();
      lakeGeo.dispose();
      lakeMat.dispose();
      textures?.dispose();
    },
  };
}
