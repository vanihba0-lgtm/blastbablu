import * as THREE from 'three';
import { ISLAND_DISTRICTS, WORLD_CONFIG } from './WorldConfig';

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

  // Irregular natural coastline with bays and peninsulas (non-circular)
  const coastRadius =
    238 +
    22 * Math.sin(angle * 2.0 + 0.4) +
    15 * Math.cos(angle * 3.0 - 0.8) +
    10 * Math.sin(angle * 5.0 + 1.1) +
    7 * Math.cos(angle * 7.0 - 0.3);

  const edgeMask = 1 - smoothstep(coastRadius - 56, coastRadius + 18, dist);
  if (edgeMask <= 0.0005) {
    return -7.5;
  }

  // Rolling organic landmass base
  const hills =
    2.4 +
    2.1 * Math.sin(x * 0.017 + 0.5) * Math.cos(z * 0.015 - 0.3) +
    1.1 * Math.sin(x * 0.036 - z * 0.029) +
    0.55 * Math.cos(x * 0.065 + z * 0.055);

  let h = hills * edgeMask - 7.5 * (1 - edgeMask);

  // Flatten coastal beach smoothly toward sea level
  const coastalDist = Math.hypot(x - COASTAL.centerX, z - COASTAL.centerZ);
  const coastalBlend = 1 - smoothstep(26, 72, coastalDist);
  h = h * (1 - coastalBlend * 0.65) + 1.2 * (coastalBlend * 0.65);

  // Elevate Highlands district naturally
  const highlandDist = Math.hypot(x - HIGHLANDS.centerX, z - HIGHLANDS.centerZ);
  const highlandPeak = 1 - smoothstep(10, 74, highlandDist);
  h += highlandPeak * 18.5 * edgeMask;

  // Carve Hidden Wilderness secluded lake basin
  const wildDist = Math.hypot(x - WILDERNESS.centerX, z - WILDERNESS.centerZ);
  const lakeDip = 1 - smoothstep(12, 34, wildDist);
  h -= lakeDip * 5.8;

  // Carve Spaceship Crash Zone impact crater with raised ejecta rim
  const crashDist = Math.hypot(x - CRASH.centerX, z - CRASH.centerZ);
  if (crashDist < 48) {
    const rim = Math.exp(-Math.pow((crashDist - 24) / 7.5, 2)) * 3.8;
    const bowl = (1 - smoothstep(0, 22, crashDist)) * 4.4;
    h += rim - bowl;
  }

  // Blend flat, buildable pads for MVSR College, Village, and Old Industrial Area
  const collegeDist = Math.hypot(x - COLLEGE.centerX, z - COLLEGE.centerZ);
  const collegeFlat = 1 - smoothstep(38, 62, collegeDist);
  h = h * (1 - collegeFlat) + 2.4 * collegeFlat;

  const villageDist = Math.hypot(x - VILLAGE.centerX, z - VILLAGE.centerZ);
  const villageFlat = 1 - smoothstep(26, 56, villageDist);
  h = h * (1 - villageFlat * 0.85) + 2.2 * (villageFlat * 0.85);

  const indDist = Math.hypot(x - INDUSTRIAL.centerX, z - INDUSTRIAL.centerZ);
  const indFlat = 1 - smoothstep(28, 54, indDist);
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

  const cDeepSand = new THREE.Color('#c2a56d');
  const cBeach = new THREE.Color('#dbc38e');
  const cGrassLow = new THREE.Color('#4d7c3f');
  const cGrassMid = new THREE.Color('#3e6a35');
  const cEarth = new THREE.Color('#8e6e48');
  const cRock = new THREE.Color('#6f7276');
  const cScorched = new THREE.Color('#2d2729');
  const cCampus = new THREE.Color('#5b8447');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = sampleIslandHeight(x, z);
    pos.setY(i, y);

    const crashDist = Math.hypot(x - CRASH.centerX, z - CRASH.centerZ);
    const collegeDist = Math.hypot(x - COLLEGE.centerX, z - COLLEGE.centerZ);

    if (y < 0.2) {
      tmp.copy(cDeepSand);
    } else if (y < 1.35) {
      tmp.copy(cBeach).lerp(cGrassLow, smoothstep(0.55, 1.35, y));
    } else if (y > 11.5) {
      tmp.copy(cGrassMid).lerp(cRock, smoothstep(11.5, 19.5, y));
    } else {
      const n = 0.5 + 0.5 * Math.sin(x * 0.045) * Math.cos(z * 0.045);
      const micro = 0.94 + 0.12 * (0.5 + 0.5 * Math.sin(x * 0.17 + z * 0.13));
      tmp.copy(cGrassLow).lerp(cGrassMid, n * 0.72).multiplyScalar(micro);
      if (y > 6.8) {
        tmp.lerp(cEarth, smoothstep(6.8, 11.0, y) * 0.48);
      }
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

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
  });

  const terrainMesh = new THREE.Mesh(geo, terrainMat);
  terrainMesh.name = 'island_terrain';
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Tropical blue-green surrounding ocean with gentle animated wave surface
  const oceanGeo = new THREE.PlaneGeometry(WORLD_CONFIG.oceanSize, WORLD_CONFIG.oceanSize, 28, 28);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanBaseY = new Float32Array((oceanGeo.attributes.position as THREE.BufferAttribute).count);
  const oceanMat = new THREE.MeshStandardMaterial({
    color: '#196f8c',
    roughness: 0.22,
    metalness: 0.18,
    transparent: true,
    opacity: 0.88,
  });
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.name = 'island_ocean';
  oceanMesh.position.y = WORLD_CONFIG.seaLevel;
  oceanMesh.receiveShadow = true;
  group.add(oceanMesh);

  // Subtle shoreline foam ring around the island perimeter
  const foamGeo = new THREE.RingGeometry(212, 248, 64);
  foamGeo.rotateX(-Math.PI / 2);
  const foamMat = new THREE.MeshBasicMaterial({
    color: '#d8f1f7',
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  });
  const foamRing = new THREE.Mesh(foamGeo, foamMat);
  foamRing.position.y = WORLD_CONFIG.seaLevel + 0.08;
  group.add(foamRing);

  // Secluded Hidden Wilderness lake surface
  const lakeGeo = new THREE.CircleGeometry(24, 32);
  lakeGeo.rotateX(-Math.PI / 2);
  const lakeMat = new THREE.MeshStandardMaterial({
    color: '#227c93',
    roughness: 0.18,
    metalness: 0.2,
    transparent: true,
    opacity: 0.86,
  });
  const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
  lakeMesh.position.set(WILDERNESS.centerX, 0.35, WILDERNESS.centerZ);
  lakeMesh.name = 'wilderness_lake';
  group.add(lakeMesh);

  const oceanPos = oceanGeo.attributes.position as THREE.BufferAttribute;
  const update = (timeSec: number) => {
    for (let i = 0; i < oceanPos.count; i++) {
      const ox = oceanPos.getX(i);
      const oz = oceanPos.getZ(i);
      const wave =
        Math.sin(ox * 0.025 + timeSec * 1.1) * 0.22 +
        Math.cos(oz * 0.022 + timeSec * 0.85) * 0.18;
      oceanPos.setY(i, oceanBaseY[i] + wave);
    }
    oceanPos.needsUpdate = true;
    foamMat.opacity = 0.14 + Math.sin(timeSec * 0.9) * 0.05;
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
    },
  };
}
