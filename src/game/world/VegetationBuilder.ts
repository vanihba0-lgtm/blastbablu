import * as THREE from 'three';
import { type CollisionWorld } from './CollisionWorld';
import { sampleIslandHeight } from './TerrainBuilder';
import { createSeededRandom, ISLAND_DISTRICTS, WORLD_CONFIG } from './WorldConfig';
import { createWorldTextures } from './WorldTextures';

export type VegetationCollisionClass =
  | 'solid_major'
  | 'solid_medium'
  | 'passthrough_small';

export const VEGETATION_COLLISION_POLICY: Record<
  'broadleaf_tree' | 'small_tree' | 'coconut_palm' | 'boulder' | 'large_bush' | 'grass_clump',
  VegetationCollisionClass
> = {
  broadleaf_tree: 'solid_major',
  coconut_palm: 'solid_major',
  boulder: 'solid_major',
  small_tree: 'solid_medium',
  large_bush: 'passthrough_small',
  grass_clump: 'passthrough_small',
};

export interface VegetationBundle {
  group: THREE.Group;
  updateWind: (timeSec: number) => void;
  setQuality: (quality: 'low' | 'medium' | 'high') => void;
  dispose: () => void;
}

/**
 * Builds a realistic multi-blade grass tuft geometry (7 thin, tapered, gently curved
 * blades arranged irregularly at varied heights, widths, bends, and base-to-tip shading).
 * Replaces the previous artificial ice-cream-cone grass completely.
 */
function createGrassBladeClusterGeometry(seedOffset = 0): THREE.BufferGeometry {
  const rand = createSeededRandom(WORLD_CONFIG.seed + 881 + seedOffset);
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  let vBase = 0;

  const bladeCount = 7;
  const cRoot = new THREE.Color('#273d1d');
  const cMid = new THREE.Color('#477034');
  const cTip = new THREE.Color('#7ca252');

  for (let b = 0; b < bladeCount; b++) {
    const angle = (b / bladeCount) * Math.PI * 2 + (rand() - 0.5) * 0.65;
    const ox = Math.cos(angle) * (0.04 + rand() * 0.14);
    const oz = Math.sin(angle) * (0.04 + rand() * 0.14);
    const yaw = rand() * Math.PI * 2;
    const rx = Math.cos(yaw);
    const rz = Math.sin(yaw);
    const leanX = -rz;
    const leanZ = rx;

    const halfW = 0.024 + rand() * 0.018;
    const h = 0.28 + rand() * 0.34;
    const bend = 0.06 + rand() * 0.14;
    const tintShift = 0.86 + rand() * 0.28;

    // 3-segment tapered curved blade (base -> lower-mid -> upper-mid -> sharp tip)
    const p0x = ox - rx * halfW;
    const p0z = oz - rz * halfW;
    const p1x = ox + rx * halfW;
    const p1z = oz + rz * halfW;

    const m1h = h * 0.42;
    const m1b = bend * 0.22;
    const m1w = halfW * 0.72;
    const p2x = ox + leanX * m1b - rx * m1w;
    const p2z = oz + leanZ * m1b - rz * m1w;
    const p3x = ox + leanX * m1b + rx * m1w;
    const p3z = oz + leanZ * m1b + rz * m1w;

    const m2h = h * 0.76;
    const m2b = bend * 0.62;
    const m2w = halfW * 0.38;
    const p4x = ox + leanX * m2b - rx * m2w;
    const p4z = oz + leanZ * m2b - rz * m2w;
    const p5x = ox + leanX * m2b + rx * m2w;
    const p5z = oz + leanZ * m2b + rz * m2w;

    const tipX = ox + leanX * bend;
    const tipZ = oz + leanZ * bend;

    positions.push(
      p0x, 0, p0z,
      p1x, 0, p1z,
      p2x, m1h, p2z,
      p3x, m1h, p3z,
      p4x, m2h, p4z,
      p5x, m2h, p5z,
      tipX, h, tipZ,
    );

    const r0 = cRoot.clone().multiplyScalar(tintShift);
    const r1 = cRoot.clone().lerp(cMid, 0.65).multiplyScalar(tintShift);
    const r2 = cMid.clone().lerp(cTip, 0.55).multiplyScalar(tintShift);
    const r3 = cTip.clone().multiplyScalar(tintShift);

    colors.push(
      r0.r, r0.g, r0.b,
      r0.r, r0.g, r0.b,
      r1.r, r1.g, r1.b,
      r1.r, r1.g, r1.b,
      r2.r, r2.g, r2.b,
      r2.r, r2.g, r2.b,
      r3.r, r3.g, r3.b,
    );

    indices.push(
      vBase + 0, vBase + 1, vBase + 2,
      vBase + 1, vBase + 3, vBase + 2,
      vBase + 2, vBase + 3, vBase + 4,
      vBase + 3, vBase + 5, vBase + 4,
      vBase + 4, vBase + 5, vBase + 6,
    );
    vBase += 7;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function isClearOfStructures(x: number, z: number): boolean {
  const college = ISLAND_DISTRICTS.find((d) => d.id === 'mvsr_college')!;
  if (Math.hypot(x - college.centerX, z - college.centerZ) < 46) return false;

  const ind = ISLAND_DISTRICTS.find((d) => d.id === 'old_industrial')!;
  if (Math.hypot(x - ind.centerX, z - ind.centerZ) < 40) return false;

  const crash = ISLAND_DISTRICTS.find((d) => d.id === 'crash_zone')!;
  if (Math.hypot(x - crash.centerX, z - crash.centerZ) < 30) return false;

  const village = ISLAND_DISTRICTS.find((d) => d.id === 'village')!;
  if (Math.hypot(x - village.centerX, z - village.centerZ) < 28) return false;

  // Keep central campus park gathering plaza clear of random trees
  if (Math.hypot(x - 32, z - 86) < 16) return false;

  return true;
}

/**
 * Darker, grounded tropical vegetation system across the expanded 800m island.
 *
 * WIND FIX:
 * Previous versions rotated the world-origin `foliageSwayGroup` and translated
 * `palmFronds` globally, causing distant tree canopies to lift/drop by meters
 * and detach from their trunks. All tree trunks, canopies, and palm fronds are
 * now rigidly locked together at their exact world coordinates. Zero floating!
 *
 * Only lightweight ground grass blades perform a tiny subtle uniform breeze.
 */
export function createIslandVegetation(collision?: CollisionWorld): VegetationBundle {
  const group = new THREE.Group();
  group.name = 'island_vegetation';
  const rand = createSeededRandom(WORLD_CONFIG.seed + 303);

  const forest = ISLAND_DISTRICTS.find((d) => d.id === 'deep_forest')!;
  const coastal = ISLAND_DISTRICTS.find((d) => d.id === 'coastal_settlement')!;
  const highlands = ISLAND_DISTRICTS.find((d) => d.id === 'highlands')!;

  const treeTransforms: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];
  const smallTreeTransforms: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];
  const palmTransforms: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];
  const bushTransforms: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];
  const grassTransforms: Array<{ x: number; y: number; z: number; s: number; r: number; dry: boolean }> = [];
  const rockTransforms: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];

  // Broadleaf tropical trees (heavier density in expanded Deep Green Forest & Hidden Wilderness)
  const wildArea = ISLAND_DISTRICTS.find((d) => d.id === 'hidden_wilderness')!;
  for (let i = 0; i < 950; i++) {
    let x: number;
    let z: number;
    if (i < 380) {
      x = forest.centerX + (rand() - 0.5) * 230;
      z = forest.centerZ + (rand() - 0.5) * 230;
    } else if (i < 540) {
      x = wildArea.centerX + (rand() - 0.5) * 180;
      z = wildArea.centerZ + (rand() - 0.5) * 180;
    } else {
      x = (rand() - 0.5) * 1020;
      z = (rand() - 0.5) * 1020;
    }
    const y = sampleIslandHeight(x, z);
    if (y < 1.6 || y > 21 || !isClearOfStructures(x, z)) continue;
    treeTransforms.push({ x, y, z, s: 0.8 + rand() * 0.78, r: rand() * Math.PI * 2 });
  }

  // Smaller understory & sapling trees for varied silhouettes
  for (let i = 0; i < 520; i++) {
    const inForest = i < 200;
    const x = inForest
      ? forest.centerX + (rand() - 0.5) * 210
      : (rand() - 0.5) * 980;
    const z = inForest
      ? forest.centerZ + (rand() - 0.5) * 210
      : (rand() - 0.5) * 980;
    const y = sampleIslandHeight(x, z);
    if (y < 1.4 || y > 18 || !isClearOfStructures(x, z)) continue;
    smallTreeTransforms.push({ x, y, z, s: 0.52 + rand() * 0.36, r: rand() * Math.PI * 2 });
  }

  // Coconut palms along beaches and expanded coastal belt
  for (let i = 0; i < 260; i++) {
    const nearCoast = i < 110;
    const x = nearCoast
      ? coastal.centerX + (rand() - 0.5) * 170
      : (rand() - 0.5) * 1100;
    const z = nearCoast
      ? coastal.centerZ + (rand() - 0.5) * 170
      : (rand() - 0.5) * 1100;
    const y = sampleIslandHeight(x, z);
    if (y < 0.7 || y > 4.2 || !isClearOfStructures(x, z)) continue;
    palmTransforms.push({ x, y, z, s: 0.85 + rand() * 0.5, r: rand() * Math.PI * 2 });
  }

  // Undergrowth bushes (soft decorative foliage)
  for (let i = 0; i < 680; i++) {
    const x = (rand() - 0.5) * 980;
    const z = (rand() - 0.5) * 980;
    const y = sampleIslandHeight(x, z);
    if (y < 1.2 || y > 18 || !isClearOfStructures(x, z)) continue;
    bushTransforms.push({ x, y, z, s: 0.62 + rand() * 0.86, r: rand() * Math.PI * 2 });
  }

  // Dense district-aware natural grass blade clusters across the 1,500m island (pass-through)
  const wild = wildArea;
  const village = ISLAND_DISTRICTS.find((d) => d.id === 'village')!;
  const industrial = ISLAND_DISTRICTS.find((d) => d.id === 'old_industrial')!;
  const crash = ISLAND_DISTRICTS.find((d) => d.id === 'crash_zone')!;

  const grassLush: Array<{ x: number; y: number; z: number; s: number; r: number; nx: number; nz: number }> = [];
  const grassDark: Array<{ x: number; y: number; z: number; s: number; r: number; nx: number; nz: number }> = [];
  const grassDry: Array<{ x: number; y: number; z: number; s: number; r: number; nx: number; nz: number }> = [];

  for (let i = 0; i < 6400; i++) {
    // Rich clustered distribution around forest, wilderness, park/campus outskirts, village & meadows
    let x: number;
    let z: number;
    if (i < 1500) {
      x = forest.centerX + (rand() - 0.5) * 250;
      z = forest.centerZ + (rand() - 0.5) * 250;
    } else if (i < 2350) {
      x = wild.centerX + (rand() - 0.5) * 195;
      z = wild.centerZ + (rand() - 0.5) * 195;
    } else if (i < 3100) {
      // Campus lawns, park surroundings & road corridor
      x = (rand() - 0.5) * 210;
      z = 36 + (rand() - 0.5) * 210;
    } else if (i < 3750) {
      x = village.centerX + (rand() - 0.5) * 165;
      z = village.centerZ + (rand() - 0.5) * 165;
    } else {
      x = (rand() - 0.5) * 980;
      z = (rand() - 0.5) * 980;
    }

    const y = sampleIslandHeight(x, z);
    if (y < 0.85 || y > 19.5) continue;

    // Keep grass out of central MVSR courtyard, industrial concrete pad, park center plaza, and crater core
    const collegeDist = Math.hypot(x, z - 4);
    if (collegeDist < 36) continue;
    if (Math.hypot(x - 32, z - 86) < 8.5) continue;
    const indDist = Math.hypot(x - industrial.centerX, z - industrial.centerZ);
    if (indDist < 32 && rand() > 0.14) continue;
    const crashDist = Math.hypot(x - crash.centerX, z - crash.centerZ);
    if (crashDist < 19) continue;
    if (Math.hypot(x - village.centerX, z - village.centerZ) < 18 && rand() > 0.42) continue;

    // Compute subtle terrain slope alignment
    const eps = 0.6;
    const hL = sampleIslandHeight(x - eps, z);
    const hR = sampleIslandHeight(x + eps, z);
    const hD = sampleIslandHeight(x, z - eps);
    const hU = sampleIslandHeight(x, z + eps);
    const nx = Math.max(-0.35, Math.min(0.35, (hL - hR) / (2 * eps)));
    const nz = Math.max(-0.35, Math.min(0.35, (hD - hU) / (2 * eps)));

    const dForest = Math.hypot(x - forest.centerX, z - forest.centerZ);
    const dWild = Math.hypot(x - wild.centerX, z - wild.centerZ);
    const dHigh = Math.hypot(x - highlands.centerX, z - highlands.centerZ);
    const dCoast = Math.hypot(x - coastal.centerX, z - coastal.centerZ);

    const isDryZone = y < 1.35 || dHigh < 96 || dCoast < 84 || indDist < 42 || crashDist < 32;
    const isDarkZone = dForest < 120 || dWild < 92;

    const entry = {
      x,
      y: y - 0.03,
      z,
      s: isDarkZone ? 0.96 + rand() * 0.8 : dHigh < 96 ? 0.56 + rand() * 0.5 : 0.78 + rand() * 0.7,
      r: rand() * Math.PI * 2,
      nx,
      nz,
    };

    if (isDarkZone && rand() > 0.22) {
      grassDark.push(entry);
    } else if (isDryZone || rand() > 0.78) {
      grassDry.push(entry);
    } else {
      grassLush.push(entry);
    }
  }

  // Weathered rocks & highland boulders
  for (let i = 0; i < 300; i++) {
    const onHighland = i < 130;
    const x = onHighland
      ? highlands.centerX + (rand() - 0.5) * 200
      : (rand() - 0.5) * 1050;
    const z = onHighland
      ? highlands.centerZ + (rand() - 0.5) * 200
      : (rand() - 0.5) * 1050;
    const y = sampleIslandHeight(x, z);
    if (y < 0.1 || !isClearOfStructures(x, z)) continue;
    rockTransforms.push({ x, y, z, s: 0.72 + rand() * 2.0, r: rand() * Math.PI * 2 });
  }

  const dummy = new THREE.Object3D();
  const textures = typeof document !== 'undefined' ? createWorldTextures() : null;

  // Darker, richer natural PBR materials
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.52, 5.4, 7);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: textures ? '#876d55' : '#4a3524',
    map: textures?.barkMap ?? null,
    roughness: 0.96,
  });
  const canopyGeo = new THREE.IcosahedronGeometry(2.35, 1);
  const canopyMainMat = new THREE.MeshStandardMaterial({
    color: textures ? '#7ea372' : '#244f28',
    map: textures?.foliageMap ?? null,
    roughness: 0.9,
  });
  const canopyLightMat = new THREE.MeshStandardMaterial({
    color: textures ? '#95b57b' : '#2f612d',
    map: textures?.foliageMap ?? null,
    roughness: 0.88,
  });

  // 1. Broadleaf trees (rigidly anchored trunk + 3-cluster canopy)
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

    dummy.position.set(t.x + Math.cos(t.r) * 1.1 * t.s, t.y + 5.6 * t.s, t.z + Math.sin(t.r) * 1.1 * t.s);
    dummy.scale.set(t.s * 1.18, t.s * 0.72, t.s * 1.05);
    dummy.updateMatrix();
    canopyA.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x - Math.sin(t.r) * 0.85 * t.s, t.y + 7.1 * t.s, t.z + Math.cos(t.r) * 0.85 * t.s);
    dummy.scale.set(t.s * 0.92, t.s * 0.78, t.s * 0.96);
    dummy.updateMatrix();
    canopyB.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x - Math.cos(t.r) * 1.2 * t.s, t.y + 5.9 * t.s, t.z - Math.sin(t.r) * 1.2 * t.s);
    dummy.scale.set(t.s * 0.88, t.s * 0.68, t.s * 0.9);
    dummy.updateMatrix();
    canopyC.setMatrixAt(i, dummy.matrix);

    if (VEGETATION_COLLISION_POLICY.broadleaf_tree !== 'passthrough_small') {
      collision?.addCylinder(`tree_${i}`, t.x, t.z, 0.52 * t.s, t.y, t.y + 5.5 * t.s);
    }
  }
  trunks.instanceMatrix.needsUpdate = true;
  canopyA.instanceMatrix.needsUpdate = true;
  canopyB.instanceMatrix.needsUpdate = true;
  canopyC.instanceMatrix.needsUpdate = true;
  group.add(trunks, canopyA, canopyB, canopyC);

  // 2. Smaller understory trees (solid medium trunk colliders)
  const smallTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, smallTreeTransforms.length);
  const smallCrowns = new THREE.InstancedMesh(canopyGeo, canopyLightMat, smallTreeTransforms.length);
  smallTrunks.castShadow = true;
  smallCrowns.castShadow = true;
  for (let i = 0; i < smallTreeTransforms.length; i++) {
    const t = smallTreeTransforms[i];
    dummy.position.set(t.x, t.y + 2.2 * t.s, t.z);
    dummy.rotation.set(0, t.r, 0);
    dummy.scale.set(t.s * 0.85, t.s * 0.95, t.s * 0.85);
    dummy.updateMatrix();
    smallTrunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x, t.y + 5.2 * t.s, t.z);
    dummy.scale.set(t.s * 1.05, t.s * 0.8, t.s * 1.02);
    dummy.updateMatrix();
    smallCrowns.setMatrixAt(i, dummy.matrix);

    if (VEGETATION_COLLISION_POLICY.small_tree !== 'passthrough_small') {
      collision?.addCylinder(`small_tree_${i}`, t.x, t.z, 0.42 * t.s, t.y, t.y + 4.4 * t.s);
    }
  }
  smallTrunks.instanceMatrix.needsUpdate = true;
  smallCrowns.instanceMatrix.needsUpdate = true;
  group.add(smallTrunks, smallCrowns);

  // 3. Coconut palms (rigidly attached fronds — zero detachment)
  const palmTrunkGeo = new THREE.CylinderGeometry(0.2, 0.36, 8.6, 6);
  const frondGeo = new THREE.BoxGeometry(0.7, 0.09, 3.6);
  const palmCrownMat = new THREE.MeshStandardMaterial({ color: '#345e27', roughness: 0.86 });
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

    if (VEGETATION_COLLISION_POLICY.coconut_palm !== 'passthrough_small') {
      collision?.addCylinder(`palm_${i}`, t.x, t.z, 0.36 * t.s, t.y, t.y + 8.5 * t.s);
    }
  }
  palmTrunks.instanceMatrix.needsUpdate = true;
  palmFronds.instanceMatrix.needsUpdate = true;
  group.add(palmTrunks, palmFronds);

  // 4. Undergrowth bushes (darker forest tone, pass-through decorative)
  const bushGeo = new THREE.IcosahedronGeometry(1.1, 0);
  const bushMat = new THREE.MeshStandardMaterial({ color: '#295228', roughness: 0.94 });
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

  // 5. Realistic multi-blade instanced grass clusters (zero cone geometry!)
  const grassGeo = createGrassBladeClusterGeometry(1);
  const grassLushMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: '#c9e0a6',
    roughness: 0.94,
    side: THREE.DoubleSide,
  });
  const grassDarkMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: '#88a878',
    roughness: 0.96,
    side: THREE.DoubleSide,
  });
  const grassDryMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: '#cfc082',
    roughness: 0.96,
    side: THREE.DoubleSide,
  });

  const grassLushMesh = new THREE.InstancedMesh(grassGeo, grassLushMat, grassLush.length);
  const grassDarkMesh = new THREE.InstancedMesh(grassGeo, grassDarkMat, grassDark.length);
  const grassDryMesh = new THREE.InstancedMesh(grassGeo, grassDryMat, grassDry.length);
  grassLushMesh.receiveShadow = true;
  grassDarkMesh.receiveShadow = true;
  grassDryMesh.receiveShadow = true;

  const populateGrassMesh = (
    mesh: THREE.InstancedMesh,
    list: Array<{ x: number; y: number; z: number; s: number; r: number; nx: number; nz: number }>,
  ) => {
    for (let i = 0; i < list.length; i++) {
      const g = list[i];
      dummy.position.set(g.x, g.y, g.z);
      dummy.rotation.set(g.nz * 0.5, g.r, -g.nx * 0.5);
      dummy.scale.set(g.s * 1.15, g.s, g.s * 1.15);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  populateGrassMesh(grassLushMesh, grassLush);
  populateGrassMesh(grassDarkMesh, grassDark);
  populateGrassMesh(grassDryMesh, grassDry);
  group.add(grassLushMesh, grassDarkMesh, grassDryMesh);

  // Also avoid unused variable warning
  void grassTransforms;

  // 6. Solid weathered rocks & highland boulders
  const rockGeo = new THREE.DodecahedronGeometry(1.4, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    color: textures ? '#9a9c9e' : '#585b5f',
    map: textures?.rockMap ?? null,
    roughness: 0.95,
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
    if (VEGETATION_COLLISION_POLICY.boulder !== 'passthrough_small') {
      collision?.addCylinder(`rock_${i}`, r.x, r.z, 1.35 * r.s, r.y - 0.5, r.y + 1.6 * r.s);
    }
  }
  rocks.instanceMatrix.needsUpdate = true;
  group.add(rocks);

  // Subtle coherent breeze kept tiny on ground grass only; trees stay rigidly anchored
  // to their trunks with zero floating or detachment artifacts.
  const maxLush = grassLush.length;
  const maxDark = grassDark.length;
  const maxDry = grassDry.length;

  const setQuality = (quality: 'low' | 'medium' | 'high') => {
    const ratio = quality === 'low' ? 0.35 : quality === 'medium' ? 0.7 : 1.0;
    grassLushMesh.count = Math.max(1, Math.floor(maxLush * ratio));
    grassDarkMesh.count = Math.max(1, Math.floor(maxDark * ratio));
    grassDryMesh.count = Math.max(1, Math.floor(maxDry * ratio));
  };

  const updateWind = (timeSec: number) => {
    const sway = Math.sin(timeSec * 1.15) * 0.0005;
    grassLushMesh.rotation.z = sway;
    grassDarkMesh.rotation.z = -sway * 0.7;
    grassDryMesh.rotation.z = sway * 0.85;
  };

  return {
    group,
    updateWind,
    setQuality,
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
      grassGeo.dispose();
      grassLushMat.dispose();
      grassDarkMat.dispose();
      grassDryMat.dispose();
      rockGeo.dispose();
      rockMat.dispose();
      textures?.dispose();
    },
  };
}
