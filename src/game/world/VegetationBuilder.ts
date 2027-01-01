import * as THREE from 'three';
import { sampleIslandHeight } from './TerrainBuilder';
import { createSeededRandom, ISLAND_DISTRICTS, WORLD_CONFIG } from './WorldConfig';

export interface VegetationBundle {
  group: THREE.Group;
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
 * High-performance InstancedMesh vegetation & rock scatter across the entire island.
 * Uses only 6 draw calls total for hundreds of trees, palms, bushes, and boulders.
 */
export function createIslandVegetation(): VegetationBundle {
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

  // Broadleaf tropical trees (heavier density in Deep Green Forest)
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

  // Coconut palms around coastal belt and edges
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

  // Undergrowth bushes
  for (let i = 0; i < 240; i++) {
    const x = (rand() - 0.5) * 420;
    const z = (rand() - 0.5) * 420;
    const y = sampleIslandHeight(x, z);
    if (y < 1.2 || y > 15 || !isClearOfStructures(x, z)) continue;
    bushTransforms.push({ x, y, z, s: 0.65 + rand() * 0.85, r: rand() * Math.PI * 2 });
  }

  // Highland & shoreline boulders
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

  // Broadleaf trunks & canopies
  const trunkGeo = new THREE.CylinderGeometry(0.32, 0.48, 5.2, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c432c', roughness: 0.94 });
  const canopyGeo = new THREE.DodecahedronGeometry(3.2, 1);
  const canopyMat = new THREE.MeshStandardMaterial({ color: '#2d6332', roughness: 0.88 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeTransforms.length);
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeTransforms.length);
  trunks.castShadow = true;
  canopies.castShadow = true;
  canopies.receiveShadow = true;
  for (let i = 0; i < treeTransforms.length; i++) {
    const t = treeTransforms[i];
    dummy.position.set(t.x, t.y + 2.4 * t.s, t.z);
    dummy.rotation.set(0, t.r, 0);
    dummy.scale.setScalar(t.s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x, t.y + 6.2 * t.s, t.z);
    dummy.scale.set(t.s * 1.1, t.s * 0.88, t.s * 1.05);
    dummy.updateMatrix();
    canopies.setMatrixAt(i, dummy.matrix);
  }
  trunks.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  group.add(trunks, canopies);

  // Coconut palms
  const palmTrunkGeo = new THREE.CylinderGeometry(0.22, 0.36, 8.6, 6);
  const palmCrownGeo = new THREE.ConeGeometry(3.2, 2.2, 7);
  const palmCrownMat = new THREE.MeshStandardMaterial({ color: '#4c8032', roughness: 0.86 });
  const palmTrunks = new THREE.InstancedMesh(palmTrunkGeo, trunkMat, palmTransforms.length);
  const palmCrowns = new THREE.InstancedMesh(palmCrownGeo, palmCrownMat, palmTransforms.length);
  palmTrunks.castShadow = true;
  for (let i = 0; i < palmTransforms.length; i++) {
    const t = palmTransforms[i];
    dummy.position.set(t.x, t.y + 4.1 * t.s, t.z);
    dummy.rotation.set(0.08, t.r, 0.05);
    dummy.scale.setScalar(t.s);
    dummy.updateMatrix();
    palmTrunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x, t.y + 8.4 * t.s, t.z);
    dummy.rotation.set(0, t.r, Math.PI);
    dummy.scale.setScalar(t.s);
    dummy.updateMatrix();
    palmCrowns.setMatrixAt(i, dummy.matrix);
  }
  palmTrunks.instanceMatrix.needsUpdate = true;
  palmCrowns.instanceMatrix.needsUpdate = true;
  group.add(palmTrunks, palmCrowns);

  // Bushes
  const bushGeo = new THREE.DodecahedronGeometry(1.15, 0);
  const bushMat = new THREE.MeshStandardMaterial({ color: '#3b7338', roughness: 0.92 });
  const bushes = new THREE.InstancedMesh(bushGeo, bushMat, bushTransforms.length);
  for (let i = 0; i < bushTransforms.length; i++) {
    const b = bushTransforms[i];
    dummy.position.set(b.x, b.y + 0.5 * b.s, b.z);
    dummy.rotation.set(0, b.r, 0);
    dummy.scale.set(b.s * 1.25, b.s * 0.72, b.s * 1.15);
    dummy.updateMatrix();
    bushes.setMatrixAt(i, dummy.matrix);
  }
  bushes.instanceMatrix.needsUpdate = true;
  group.add(bushes);

  // Rocks
  const rockGeo = new THREE.DodecahedronGeometry(1.4, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: '#75787b', roughness: 0.95 });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockTransforms.length);
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  for (let i = 0; i < rockTransforms.length; i++) {
    const r = rockTransforms[i];
    dummy.position.set(r.x, r.y + 0.4 * r.s, r.z);
    dummy.rotation.set(r.r * 0.3, r.r, r.r * 0.2);
    dummy.scale.set(r.s * 1.2, r.s * 0.75, r.s);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
  }
  rocks.instanceMatrix.needsUpdate = true;
  group.add(rocks);

  return {
    group,
    dispose: () => {
      trunkGeo.dispose();
      trunkMat.dispose();
      canopyGeo.dispose();
      canopyMat.dispose();
      palmTrunkGeo.dispose();
      palmCrownGeo.dispose();
      palmCrownMat.dispose();
      bushGeo.dispose();
      bushMat.dispose();
      rockGeo.dispose();
      rockMat.dispose();
    },
  };
}
