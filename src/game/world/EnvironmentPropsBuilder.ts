import * as THREE from 'three';
import { type CollisionWorld } from './CollisionWorld';
import { sampleIslandHeight } from './TerrainBuilder';
import { createSeededRandom, ISLAND_DISTRICTS, WORLD_CONFIG } from './WorldConfig';
import { createWorldTextures } from './WorldTextures';

export interface EnvironmentPropsBundle {
  group: THREE.Group;
  dispose: () => void;
}

/**
 * Populates the expanded BATTLEWORLD island with grounded outdoor spaces and
 * weathered environmental storytelling:
 * - Central Campus Park (SE of MVSR College): walkways, benches, lamps, flower beds, shade trees
 * - Village Garden Plaza: shade tree, flowering shrubs, stone border & seating
 * - Deep Green Forest & Hidden Wilderness: abandoned borewell platform, water pump,
 *   rusted exposed pipelines, pipe junctions/valves, old standpipe taps, drainage channels, fallen logs
 */
export function createEnvironmentProps(collision?: CollisionWorld): EnvironmentPropsBundle {
  const group = new THREE.Group();
  group.name = 'island_environment_props';

  const rand = createSeededRandom(WORLD_CONFIG.seed + 515);
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const textures = typeof document !== 'undefined' ? createWorldTextures() : null;
  if (textures) disposables.push(textures);

  const concreteMat = track(
    new THREE.MeshStandardMaterial({
      color: '#91948f',
      map: textures?.concreteMap ?? null,
      roughness: 0.94,
    }),
  );
  const darkConcreteMat = track(
    new THREE.MeshStandardMaterial({
      color: '#646762',
      map: textures?.rockMap ?? null,
      roughness: 0.96,
    }),
  );
  const rustPipeMat = track(
    new THREE.MeshStandardMaterial({
      color: '#6e4736',
      map: textures?.rockMap ?? null,
      roughness: 0.78,
      metalness: 0.42,
    }),
  );
  const valveRedMat = track(
    new THREE.MeshStandardMaterial({ color: '#8c342b', roughness: 0.65, metalness: 0.35 }),
  );
  const woodMat = track(
    new THREE.MeshStandardMaterial({
      color: '#7c5838',
      map: textures?.woodGrainMap ?? null,
      roughness: 0.92,
    }),
  );
  const mossLogMat = track(
    new THREE.MeshStandardMaterial({
      color: '#514635',
      map: textures?.barkMap ?? null,
      roughness: 0.97,
    }),
  );
  const lampPostMat = track(
    new THREE.MeshStandardMaterial({ color: '#2b343e', roughness: 0.62, metalness: 0.45 }),
  );
  const lampGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#fbbf24',
      emissiveIntensity: 0.48,
      roughness: 0.3,
    }),
  );
  const leafMat = track(
    new THREE.MeshStandardMaterial({
      color: '#3c6e34',
      map: textures?.foliageMap ?? null,
      roughness: 0.9,
    }),
  );
  const flowerMats = ['#d95f76', '#e6b84c', '#8f72d4', '#e37e4b', '#dce4f0'].map((c) =>
    track(new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 })),
  );

  // --- 1. CENTRAL CAMPUS PARK (SE of MVSR College, near campus park loop road) ---
  const parkCenter = { x: 32, z: 86 };
  const parkBaseY = sampleIslandHeight(parkCenter.x, parkCenter.z);
  const parkGroup = new THREE.Group();
  parkGroup.name = 'central_campus_park';

  // Stone gathering plaza circle in the center of the park
  const plaza = new THREE.Mesh(track(new THREE.CylinderGeometry(7.2, 7.6, 0.16, 20)), concreteMat);
  plaza.position.set(parkCenter.x, parkBaseY + 0.04, parkCenter.z);
  plaza.receiveShadow = true;
  parkGroup.add(plaza);

  // Stepping stone garden paths radiating outward
  const stoneGeo = track(new THREE.BoxGeometry(1.4, 0.14, 1.1));
  for (let a = 0; a < 4; a++) {
    const ang = a * (Math.PI / 2) + 0.35;
    for (let step = 1; step <= 7; step++) {
      const dist = 7.4 + step * 2.1;
      const sx = parkCenter.x + Math.cos(ang) * dist;
      const sz = parkCenter.z + Math.sin(ang) * dist;
      const sy = sampleIslandHeight(sx, sz);
      const tile = new THREE.Mesh(stoneGeo, concreteMat);
      tile.position.set(sx, sy + 0.04, sz);
      tile.rotation.y = ang + (rand() - 0.5) * 0.18;
      tile.receiveShadow = true;
      parkGroup.add(tile);
    }
  }

  // Park benches & lamp posts around the plaza
  const benchGeo = track(new THREE.BoxGeometry(2.6, 0.52, 0.72));
  const lampPoleGeo = track(new THREE.CylinderGeometry(0.08, 0.11, 4.4, 6));
  const lampHeadGeo = track(new THREE.SphereGeometry(0.28, 8, 8));
  for (let i = 0; i < 4; i++) {
    const ang = i * (Math.PI / 2) + Math.PI / 4;
    const bx = parkCenter.x + Math.cos(ang) * 8.6;
    const bz = parkCenter.z + Math.sin(ang) * 8.6;
    const by = sampleIslandHeight(bx, bz);
    const bench = new THREE.Mesh(benchGeo, woodMat);
    bench.position.set(bx, by + 0.32, bz);
    bench.rotation.y = -ang + Math.PI / 2;
    bench.castShadow = true;
    parkGroup.add(bench);
    collision?.addBox(`park_bench_${i}`, bx, bz, 2.2, 1.2, by, by + 0.9);

    const lx = parkCenter.x + Math.cos(ang + 0.25) * 11.2;
    const lz = parkCenter.z + Math.sin(ang + 0.25) * 11.2;
    const ly = sampleIslandHeight(lx, lz);
    const pole = new THREE.Mesh(lampPoleGeo, lampPostMat);
    pole.position.set(lx, ly + 2.2, lz);
    pole.castShadow = true;
    parkGroup.add(pole);
    const globe = new THREE.Mesh(lampHeadGeo, lampGlowMat);
    globe.position.set(lx, ly + 4.55, lz);
    parkGroup.add(globe);
    collision?.addCylinder(`park_lamp_${i}`, lx, lz, 0.22, ly, ly + 4.7);
  }

  // Organic flower beds with low stone borders (decorative pass-through)
  const bedBorderGeo = track(new THREE.CylinderGeometry(2.6, 2.8, 0.28, 12));
  const stemGeo = track(new THREE.IcosahedronGeometry(0.28, 0));
  for (let f = 0; f < 6; f++) {
    const ang = (f / 6) * Math.PI * 2 + 0.15;
    const fx = parkCenter.x + Math.cos(ang) * (13 + (f % 2) * 4.5);
    const fz = parkCenter.z + Math.sin(ang) * (13 + (f % 2) * 4.5);
    const fy = sampleIslandHeight(fx, fz);
    const border = new THREE.Mesh(bedBorderGeo, darkConcreteMat);
    border.position.set(fx, fy + 0.08, fz);
    border.receiveShadow = true;
    parkGroup.add(border);

    const bedShrub = new THREE.Mesh(track(new THREE.CylinderGeometry(2.25, 2.25, 0.22, 10)), leafMat);
    bedShrub.position.set(fx, fy + 0.22, fz);
    parkGroup.add(bedShrub);

    for (let p = 0; p < 8; p++) {
      const pa = rand() * Math.PI * 2;
      const pr = 0.4 + rand() * 1.65;
      const bloom = new THREE.Mesh(stemGeo, flowerMats[(f + p) % flowerMats.length]);
      bloom.position.set(fx + Math.cos(pa) * pr, fy + 0.42 + rand() * 0.16, fz + Math.sin(pa) * pr);
      bloom.scale.setScalar(0.75 + rand() * 0.55);
      parkGroup.add(bloom);
    }
  }
  group.add(parkGroup);

  // --- 2. VILLAGE GARDEN PLAZA ---
  const village = ISLAND_DISTRICTS.find((d) => d.id === 'village')!;
  const vgX = village.centerX - 18;
  const vgZ = village.centerZ + 22;
  const vgY = sampleIslandHeight(vgX, vgZ);
  const villageGarden = new THREE.Group();
  villageGarden.name = 'village_garden_plaza';
  const vgPad = new THREE.Mesh(track(new THREE.CylinderGeometry(5.5, 5.8, 0.18, 16)), darkConcreteMat);
  vgPad.position.set(vgX, vgY + 0.05, vgZ);
  vgPad.receiveShadow = true;
  villageGarden.add(vgPad);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const fx = vgX + Math.cos(a) * 4.8;
    const fz = vgZ + Math.sin(a) * 4.8;
    const fy = sampleIslandHeight(fx, fz);
    const shrub = new THREE.Mesh(track(new THREE.IcosahedronGeometry(0.65, 0)), leafMat);
    shrub.position.set(fx, fy + 0.4, fz);
    villageGarden.add(shrub);
    const flower = new THREE.Mesh(stemGeo, flowerMats[i % flowerMats.length]);
    flower.position.set(fx, fy + 0.82, fz);
    villageGarden.add(flower);
  }
  group.add(villageGarden);

  // --- 3. ABANDONED FOREST INFRASTRUCTURE (Deep Green Forest + Hidden Wilderness) ---
  const forest = ISLAND_DISTRICTS.find((d) => d.id === 'deep_forest')!;
  const wild = ISLAND_DISTRICTS.find((d) => d.id === 'hidden_wilderness')!;
  const infraGroup = new THREE.Group();
  infraGroup.name = 'forest_abandoned_infrastructure';

  // Helper to build a believable weathered borewell + pump + standpipe tap station
  const buildBorewellStation = (id: string, x: number, z: number, rotY: number) => {
    const y = sampleIslandHeight(x, z);
    const station = new THREE.Group();
    station.position.set(x, y, z);
    station.rotation.y = rotY;

    // Concrete platform & drainage rim
    const slab = new THREE.Mesh(track(new THREE.BoxGeometry(5.2, 0.34, 4.4)), darkConcreteMat);
    slab.position.y = 0.14;
    slab.receiveShadow = true;
    slab.castShadow = true;
    station.add(slab);

    // Borewell casing pipe & hand-pump head
    const casing = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.22, 1.45, 10)), rustPipeMat);
    casing.position.set(-1.1, 0.9, -0.4);
    casing.castShadow = true;
    station.add(casing);
    const pumpHandle = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.1, 0.95)), valveRedMat);
    pumpHandle.position.set(-1.1, 1.42, 0.18);
    pumpHandle.rotation.x = 0.38;
    station.add(pumpHandle);

    // Small weathered concrete overhead water tank on 4 corner piers
    const pierGeo = track(new THREE.BoxGeometry(0.32, 2.2, 0.32));
    for (const [px, pz] of [
      [0.6, -1.2],
      [1.8, -1.2],
      [0.6, 0.0],
      [1.8, 0.0],
    ]) {
      const pier = new THREE.Mesh(pierGeo, concreteMat);
      pier.position.set(px, 1.25, pz);
      pier.castShadow = true;
      station.add(pier);
    }
    const tank = new THREE.Mesh(track(new THREE.CylinderGeometry(0.92, 0.92, 1.25, 12)), concreteMat);
    tank.position.set(1.2, 2.85, -0.6);
    tank.castShadow = true;
    station.add(tank);

    // Old standpipe tap + small concrete trough
    const standpipe = new THREE.Mesh(track(new THREE.CylinderGeometry(0.07, 0.08, 1.05, 8)), rustPipeMat);
    standpipe.position.set(-1.4, 0.72, 1.25);
    station.add(standpipe);
    const spout = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 8)), valveRedMat);
    spout.rotation.x = Math.PI / 2;
    spout.position.set(-1.4, 1.12, 1.42);
    station.add(spout);
    const trough = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 0.42, 0.72)), darkConcreteMat);
    trough.position.set(-1.4, 0.42, 1.55);
    station.add(trough);

    // Simplified solid colliders
    collision?.addBox(`${id}_tank`, x + Math.cos(rotY) * 1.2, z - Math.sin(rotY) * 1.2, 1.9, 1.9, y, y + 3.5);
    collision?.addCylinder(`${id}_pump`, x - Math.cos(rotY) * 1.1, z + Math.sin(rotY) * 1.1, 0.42, y, y + 1.6);

    infraGroup.add(station);
  };

  buildBorewellStation('forest_borewell_1', forest.centerX + 34, forest.centerZ - 18, 0.4);
  buildBorewellStation('wilderness_borewell_1', wild.centerX + 42, wild.centerZ + 28, -0.6);

  // Helper to lay exposed rusted pipeline sections across forest terrain
  const layPipelineRun = (id: string, points: Array<[number, number]>, radius = 0.24) => {
    const saddleGeo = track(new THREE.BoxGeometry(0.75, 0.7, 0.45));
    const flangeGeo = track(new THREE.CylinderGeometry(radius * 1.38, radius * 1.38, 0.14, 10));
    const valveGeo = track(new THREE.TorusGeometry(radius * 1.15, 0.045, 6, 12));

    for (let i = 0; i < points.length - 1; i++) {
      const [x1, z1] = points[i];
      const [x2, z2] = points[i + 1];
      const y1 = sampleIslandHeight(x1, z1) + 0.42;
      const y2 = sampleIslandHeight(x2, z2) + 0.42;
      const p1 = new THREE.Vector3(x1, y1, z1);
      const p2 = new THREE.Vector3(x2, y2, z2);
      const len = p1.distanceTo(p2);
      const mid = p1.clone().add(p2).multiplyScalar(0.5);

      const pipe = new THREE.Mesh(
        track(new THREE.CylinderGeometry(radius, radius, len, 10)),
        rustPipeMat,
      );
      pipe.position.copy(mid);
      pipe.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        p2.clone().sub(p1).normalize(),
      );
      pipe.castShadow = true;
      pipe.receiveShadow = true;
      infraGroup.add(pipe);

      // Concrete support saddle & flange joint at segment start
      const saddle = new THREE.Mesh(saddleGeo, darkConcreteMat);
      saddle.position.set(x1, sampleIslandHeight(x1, z1) + 0.22, z1);
      infraGroup.add(saddle);

      const flange = new THREE.Mesh(flangeGeo, rustPipeMat);
      flange.position.copy(p1);
      flange.quaternion.copy(pipe.quaternion);
      infraGroup.add(flange);

      if (i % 2 === 1) {
        const wheel = new THREE.Mesh(valveGeo, valveRedMat);
        wheel.position.set(x1, y1 + radius + 0.24, z1);
        wheel.rotation.x = Math.PI / 2;
        infraGroup.add(wheel);
      }

      // Register simple midpoint cylinder collider for large pipe segments
      collision?.addCylinder(`${id}_seg_${i}`, mid.x, mid.z, radius + 0.16, mid.y - 0.5, mid.y + 0.5);
    }
  };

  layPipelineRun('forest_pipeline_a', [
    [forest.centerX + 36, forest.centerZ - 16],
    [forest.centerX + 20, forest.centerZ - 10],
    [forest.centerX + 4, forest.centerZ - 2],
    [forest.centerX - 12, forest.centerZ + 12],
    [forest.centerX - 28, forest.centerZ + 28],
  ]);

  layPipelineRun('forest_pipeline_b', [
    [wild.centerX + 42, wild.centerZ + 26],
    [wild.centerX + 26, wild.centerZ + 18],
    [wild.centerX + 10, wild.centerZ + 14],
    [wild.centerX - 8, wild.centerZ + 8],
  ], 0.2);

  // Old roadside water tap near MVSR-to-Forest trail entrance
  const tapX = -56;
  const tapZ = 68;
  const tapY = sampleIslandHeight(tapX, tapZ);
  const tapBase = new THREE.Mesh(track(new THREE.BoxGeometry(1.8, 0.24, 1.4)), darkConcreteMat);
  tapBase.position.set(tapX, tapY + 0.08, tapZ);
  infraGroup.add(tapBase);
  const tapPipe = new THREE.Mesh(track(new THREE.CylinderGeometry(0.07, 0.08, 1.0, 8)), rustPipeMat);
  tapPipe.position.set(tapX, tapY + 0.62, tapZ);
  infraGroup.add(tapPipe);
  const tapValve = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.08, 0.08)), valveRedMat);
  tapValve.position.set(tapX, tapY + 1.05, tapZ);
  infraGroup.add(tapValve);
  collision?.addCylinder('trail_old_tap', tapX, tapZ, 0.35, tapY, tapY + 1.2);

  // Fallen mossy logs across Deep Green Forest & Hidden Wilderness (pass-through or low step)
  const logGeo = track(new THREE.CylinderGeometry(0.32, 0.38, 5.2, 7));
  for (let i = 0; i < 24; i++) {
    const inForest = i < 16;
    const base = inForest ? forest : wild;
    const lx = base.centerX + (rand() - 0.5) * 140;
    const lz = base.centerZ + (rand() - 0.5) * 140;
    const ly = sampleIslandHeight(lx, lz);
    if (ly < 1.2) continue;
    const log = new THREE.Mesh(logGeo, mossLogMat);
    log.position.set(lx, ly + 0.22, lz);
    log.rotation.set(Math.PI / 2, rand() * Math.PI, 0.06);
    log.castShadow = true;
    log.receiveShadow = true;
    infraGroup.add(log);
  }

  group.add(infraGroup);

  return {
    group,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
