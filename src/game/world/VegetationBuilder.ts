import * as THREE from 'three';
import { type CollisionWorld } from './CollisionWorld';
import { sampleIslandHeight } from './TerrainBuilder';
import { createSeededRandom, ISLAND_DISTRICTS, WORLD_CONFIG } from './WorldConfig';

import { createWorldTextures } from './WorldTextures';

export interface VegetationBundle {
  group: THREE.Group;
  updateWind: (timeSec: number) => void;
  dispose: () => void;
}

function isClearOfStructures(x: number, z: number): boolean {
  const college = ISLAND_DISTRICTS.find((d) => d.id === 'mvsr_college')!;
  if (Math.hypot(x - college.centerX, z - college.centerZ) < 42) return false;

  const ind = ISLAND_DISTRICTS.find((d) => d.id === 'old_industrial')!;
  if (Math.hypot(x - ind.centerX, z - ind.centerZ) < 34) return false;

  const crash = ISLAND_DISTRICTS.find((d) => d.id === 'crash_zone')!;
  if (Math.hypot(x - crash.centerX, z - crash.centerZ) < 26) return false;

  const village = ISLAND_DISTRICTS.find((d) => d.id === 'village')!;
  if (Math.hypot(x - village.centerX, z - village.centerZ) < 26) return false;

  return true;
}

/**
 * Upgraded tropical vegetation & rock scatter using InstancedMesh for high performance:
 * - Multi-cluster broadleaf canopies (3 offset layered crowns per tree, varied greens)
 * - Curved 6-frond coconut palms along beaches & coastal settlements
 * - Bushes, undergrowth, and weathered rocky outcrops
 * - Gentle environmental wind sway on foliage groups
 * - Registers solid trunk & boulder cylinder colliders in CollisionWorld
 */
export function createIslandVegetation(collision?: CollisionWorld): VegetationBundle {
  const group = new THREE.Group();
  group.name = 'island_vegetation';
  const rand = createSeededRandom(WORLD_CONFIG.seed + 303);

  const forest = ISLAND_DISTRICTS.find((d) => d.id === 'deep_forest')!;
  const coastal = ISLAND_DISTRICTS.find((d) => d.id === 'coastal_settlement')!;
  const highlands = ISLAND_DISTRICTS.find((d) => d.id === 'highlands')!;

  const treeTransforms: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];
  const palmTransforms: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];
  const bushTransforms: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];
  const rockTransforms: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];

  for (let i = 0; i < 420; i++) {
    const inForest = i < 190;
    const x = inForest
      ? forest.centerX + (rand() - 0.5) * 130
      : (rand() - 0.5) * 440;
    const z = inForest
      ? forest.centerZ + (rand() - 0.5) * 130
      : (rand() - 0.5) * 440;
    const y = sampleIslandHeight(x, z);
    if (y < 1.6 || y > 18 || !isClearOfStructures(x, z)) continue;
    treeTransforms.push({ x, y, z, s: 0.78 + rand() * 0.72, r: rand() * Math.PI * 2 });
  }

  for (let i = 0; i < 110; i++) {
    const nearCoast = i < 55;
    const x = nearCoast
      ? coastal.centerX + (rand() - 0.5) * 90
      : (rand() - 0.5) * 460;
    const z = nearCoast
      ? coastal.centerZ + (rand() - 0.5) * 90
      : (rand() - 0.5) * 460;
    const y = sampleIslandHeight(x, z);
    if (y < 0.7 || y > 4.2 || !isClearOfStructures(x, z)) continue;
    palmTransforms.push({ x, y, z, s: 0.85 + rand() * 0.5, r: rand() * Math.PI * 2 });
  }

  for (let i = 0; i < 240; i++) {
    const x = (rand() - 0.5) * 420;
    const z = (rand() - 0.5) * 420;
    const y = sampleIslandHeight(x, z);
    if (y < 1.2 || y > 15 || !isClearOfStructures(x, z)) continue;
    bushTransforms.push({ x, y, z, s: 0.65 + rand() * 0.85, r: rand() * Math.PI * 2 });
  }

  for (let i = 0; i < 140; i++) {
    const onHighland = i < 70;
    const x = onHighland
      ? highlands.centerX + (rand() - 0.5) * 110
      : (rand() - 0.5) * 450;
    const z = onHighland
      ? highlands.centerZ + (rand() - 0.5) * 110
      : (rand() - 0.5) * 450;
    const y = sampleIslandHeight(x, z);
    if (y < 0.1 || !isClearOfStructures(x, z)) continue;
    rockTransforms.push({ x, y, z, s: 0.7 + rand() * 1.9, r: rand() * Math.PI * 2 });
  }

  const dummy = new THREE.Object3D();

  const textures = typeof document !== 'undefined' ? createWorldTextures() : null;

  // Broadleaf trunks + 3-cluster layered canopies for natural non-spherical silhouettes
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.52, 5.4, 7);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: textures ? '#b09174' : '#5c432c',
    map: textures?.barkMap ?? null,
    roughness: 0.94,
  });
  const canopyGeo = new THREE.IcosahedronGeometry(2.35, 1);
  const canopyMainMat = new THREE.MeshStandardMaterial({
    color: textures ? '#b7d4a6' : '#2d6332',
    map: textures?.foliageMap ?? null,
    roughness: 0.88,
  });
  const canopyLightMat = new THREE.MeshStandardMaterial({
    color: textures ? '#cee6ad' : '#3f7d3a',
    map: textures?.foliageMap ?? null,
    roughness: 0.86,
  });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeTransforms.length);
  const canopyA = new THREE.InstancedMesh(canopyGeo, canopyMainMat, treeTransforms.length);
  const canopyB = new THREE.InstancedMesh(canopyGeo, canopyLightMat, treeTransforms.length);
  const canopyC = new THREE.InstancedMesh(canopyGeo, canopyMainMat, treeTransforms.length);
  trunks.castShadow = true;
  canopyA.castShadow = true;
  canopyB.castShadow = true;
  canopyA.receiveShadow = true;

  for (let i = 0; i < treeTransforms.length; i++) {
    const t = treeTransforms[i];
    dummy.position.set(t.x, t.y + 2.5 * t.s, t.z);
    dummy.rotation.set(0, t.r, 0);
    dummy.scale.setScalar(t.s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    // Lower broad cluster
    dummy.position.set(t.x + Math.cos(t.r) * 1.1 * t.s, t.y + 5.6 * t.s, t.z + Math.sin(t.r) * 1.1 * t.s);
    dummy.scale.set(t.s * 1.18, t.s * 0.72, t.s * 1.05);
    dummy.updateMatrix();
    canopyA.setMatrixAt(i, dummy.matrix);

    // Upper sunlit cluster
    dummy.position.set(t.x - Math.sin(t.r) * 0.85 * t.s, t.y + 7.1 * t.s, t.z + Math.cos(t.r) * 0.85 * t.s);
    dummy.scale.set(t.s * 0.92, t.s * 0.78, t.s * 0.96);
    dummy.updateMatrix();
    canopyB.setMatrixAt(i, dummy.matrix);

    // Side counterweight cluster
    dummy.position.set(t.x - Math.cos(t.r) * 1.2 * t.s, t.y + 5.9 * t.s, t.z - Math.sin(t.r) * 1.2 * t.s);
    dummy.scale.set(t.s * 0.88, t.s * 0.68, t.s * 0.9);
    dummy.updateMatrix();
    canopyC.setMatrixAt(i, dummy.matrix);

    collision?.addCylinder(`tree_${i}`, t.x, t.z, 0.52 * t.s, t.y, t.y + 5.5 * t.s);
  }
  trunks.instanceMatrix.needsUpdate = true;
  canopyA.instanceMatrix.needsUpdate = true;
  canopyB.instanceMatrix.needsUpdate = true;
  canopyC.instanceMatrix.needsUpdate = true;

  const foliageSwayGroup = new THREE.Group();
  foliageSwayGroup.add(canopyA, canopyB, canopyC);
  group.add(trunks, foliageSwayGroup);

  // Coconut palms with 6 arching radiating frond blades
  const palmTrunkGeo = new THREE.CylinderGeometry(0.2, 0.36, 8.6, 6);
  const frondGeo = new THREE.BoxGeometry(0.7, 0.09, 3.6);
  const palmCrownMat = new THREE.MeshStandardMaterial({ color: '#4c8234', roughness: 0.84 });
  const palmTrunks = new THREE.InstancedMesh(palmTrunkGeo, trunkMat, palmTransforms.length);
  const palmFronds = new THREE.InstancedMesh(frondGeo, palmCrownMat, palmTransforms.length * 6);
  palmTrunks.castShadow = true;

  for (let i = 0; i < palmTransforms.length; i++) {
    const t = palmTransforms[i];
    dummy.position.set(t.x, t.y + 4.1 * t.s, t.z);
    dummy.rotation.set(0.08, t.r, 0.05);
    dummy.scale.setScalar(t.s);
    dummy.updateMatrix();
    palmTrunks.setMatrixAt(i, dummy.matrix);

    for (let f = 0; f < 6; f++) {
      const ang = t.r + (f / 6) * Math.PI * 2;
      const fx = t.x + Math.sin(ang) * 1.65 * t.s;
      const fz = t.z + Math.cos(ang) * 1.65 * t.s;
      dummy.position.set(fx, t.y + 8.3 * t.s, fz);
      dummy.rotation.set(0.42, ang, 0);
      dummy.scale.setScalar(t.s);
      dummy.updateMatrix();
      palmFronds.setMatrixAt(i * 6 + f, dummy.matrix);
    }

    collision?.addCylinder(`palm_${i}`, t.x, t.z, 0.36 * t.s, t.y, t.y + 8.5 * t.s);
  }
  palmTrunks.instanceMatrix.needsUpdate = true;
  palmFronds.instanceMatrix.needsUpdate = true;
  group.add(palmTrunks, palmFronds);

  // Undergrowth bushes (non-solid so players can brush through foliage naturally)
  const bushGeo = new THREE.IcosahedronGeometry(1.1, 0);
  const bushMat = new THREE.MeshStandardMaterial({ color: '#3b7338', roughness: 0.92 });
  const bushes = new THREE.InstancedMesh(bushGeo, bushMat, bushTransforms.length);
  for (let i = 0; i < bushTransforms.length; i++) {
    const b = bushTransforms[i];
    dummy.position.set(b.x, b.y + 0.5 * b.s, b.z);
    dummy.rotation.set(0, b.r, 0);
    dummy.scale.set(b.s * 1.35, b.s * 0.68, b.s * 1.18);
    dummy.updateMatrix();
    bushes.setMatrixAt(i, dummy.matrix);
  }
  bushes.instanceMatrix.needsUpdate = true;
  group.add(bushes);

  // Solid weathered rocks & highland boulders
  const rockGeo = new THREE.DodecahedronGeometry(1.4, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    color: textures ? '#c2c4c4' : '#75787b',
    map: textures?.rockMap ?? null,
    roughness: 0.94,
  });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockTransforms.length);
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  for (let i = 0; i < rockTransforms.length; i++) {
    const r = rockTransforms[i];
    dummy.position.set(r.x, r.y + 0.35 * r.s, r.z);
    dummy.rotation.set(r.r * 0.3, r.r, r.r * 0.2);
    dummy.scale.set(r.s * 1.25, r.s * 0.72, r.s * 1.05);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
    collision?.addCylinder(`rock_${i}`, r.x, r.z, 1.35 * r.s, r.y - 0.5, r.y + 1.6 * r.s);
  }
  rocks.instanceMatrix.needsUpdate = true;
  group.add(rocks);

  const updateWind = (timeSec: number) => {
    const gust = 0.012 + Math.sin(timeSec * 0.55) * 0.008;
    foliageSwayGroup.rotation.z = Math.sin(timeSec * 1.15) * gust;
    foliageSwayGroup.rotation.x = Math.cos(timeSec * 0.85) * gust * 0.7;
    palmFronds.position.x = Math.sin(timeSec * 1.4) * 0.14;
    palmFronds.position.z = Math.cos(timeSec * 1.05) * 0.09;
  };

  return {
    group,
    updateWind,
    dispose: () => {
      trunkGeo.dispose();
      trunkMat.dispose();
      canopyGeo.dispose();
      canopyMainMat.dispose();
      canopyLightMat.dispose();
      palmTrunkGeo.dispose();
      frondGeo.dispose();
      palmCrownMat.dispose();
      bushGeo.dispose();
      bushMat.dispose();
      rockGeo.dispose();
      rockMat.dispose();
      textures?.dispose();
    },
  };
}
