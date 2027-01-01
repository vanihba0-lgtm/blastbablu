import * as THREE from 'three';
import { type CollisionWorld } from './CollisionWorld';
import { sampleIslandHeight } from './TerrainBuilder';
import { createSeededRandom, ISLAND_DISTRICTS, WORLD_CONFIG } from './WorldConfig';
import { createWorldTextures } from './WorldTextures';

function findDistrict(id: string) {
  return ISLAND_DISTRICTS.find((d) => d.id === id)!;
}

export interface DistrictsBundle {
  group: THREE.Group;
  dispose: () => void;
}

/**
 * Constructs Districts 02, 05, 06, 07, and 08 using deterministic layouts
 * aligned to the shared terrain heightfield:
 * - District 02: Village Settlement (tiled houses, huts, tea stall, compound walls)
 * - District 05: Coastal Settlement (stilt huts, wooden pier, moored fishing boats)
 * - District 06: Old Industrial Area (warehouses, shed, concrete yard, water tower)
 * - District 07: Spaceship Crash Zone (crater ring, tilted alien wreckage blockout, crystals)
 * - District 08: Hidden Wilderness (stone ruins, cave mouth arch)
 */
export function createRemainingDistricts(collision?: CollisionWorld): DistrictsBundle {
  const group = new THREE.Group();
  group.name = 'island_districts';
  const rand = createSeededRandom(WORLD_CONFIG.seed + 77);
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const textures = typeof document !== 'undefined' ? createWorldTextures() : null;
  if (textures) disposables.push(textures);

  // Rich weathered earthy house palette (terracotta, muted ochre, dusty cream, faded blue, weathered sage)
  const plasterPalette = [
    ['#d9c3a5', 0.91],
    ['#b8c7c4', 0.89],
    ['#dfc79c', 0.9],
    ['#c99c80', 0.92],
    ['#b5c1cc', 0.88],
    ['#c7bfa8', 0.93],
    ['#a9b8a3', 0.9],
  ].map(([c, r]) =>
    track(
      new THREE.MeshStandardMaterial({
        color: c as string,
        map: textures?.plasterMap ?? null,
        roughness: r as number,
      }),
    ),
  );
  const tileRoofMat = track(
    new THREE.MeshStandardMaterial({
      color: '#b86c52',
      map: textures?.roofTileMap ?? null,
      roughness: 0.88,
    }),
  );
  const tileRoofDarkMat = track(
    new THREE.MeshStandardMaterial({
      color: '#8f4d3a',
      map: textures?.roofTileMap ?? null,
      roughness: 0.91,
    }),
  );
  const thatchMat = track(
    new THREE.MeshStandardMaterial({
      color: '#a38a56',
      map: textures?.dirtMap ?? null,
      roughness: 0.97,
    }),
  );
  const woodMat = track(
    new THREE.MeshStandardMaterial({
      color: '#8d6c4d',
      map: textures?.woodGrainMap ?? null,
      roughness: 0.92,
    }),
  );
  const concreteMat = track(
    new THREE.MeshStandardMaterial({
      color: '#8b8f91',
      map: textures?.concreteMap ?? null,
      roughness: 0.94,
    }),
  );
  const rustMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: '#6b5e57',
      map: textures?.rockMap ?? null,
      roughness: 0.78,
      metalness: 0.32,
    }),
  );
  const hullMat = track(new THREE.MeshStandardMaterial({ color: '#45505c', roughness: 0.35, metalness: 0.72 }));
  const glowMat = track(
    new THREE.MeshStandardMaterial({
      color: '#6ee7b7',
      emissive: '#10b981',
      emissiveIntensity: 0.85,
      roughness: 0.25,
    }),
  );
  const stoneMat = track(
    new THREE.MeshStandardMaterial({
      color: '#737874',
      map: textures?.rockMap ?? null,
      roughness: 0.96,
    }),
  );

  // --- DISTRICT 02: VILLAGE SETTLEMENT ---
  const village = findDistrict('village');
  const villageGroup = new THREE.Group();
  villageGroup.name = 'district_village';
  const houseOffsets: Array<[number, number, number, 'tiled' | 'hut' | 'concrete']> = [
    [-20, -10, 0.1, 'tiled'],
    [-8, -12, -0.05, 'concrete'],
    [8, -10, 0.15, 'tiled'],
    [22, -6, -0.1, 'hut'],
    [-22, 12, 0.08, 'hut'],
    [-6, 14, 0.0, 'tiled'],
    [12, 14, -0.12, 'concrete'],
    [26, 16, 0.2, 'tiled'],
    [-2, -24, 0.05, 'concrete'],
    [18, -22, -0.08, 'hut'],
  ];

  for (let i = 0; i < houseOffsets.length; i++) {
    const [ox, oz, rotY, kind] = houseOffsets[i];
    const x = village.centerX + ox;
    const z = village.centerZ + oz;
    const y = sampleIslandHeight(x, z);
    const hGroup = new THREE.Group();
    hGroup.position.set(x, y, z);
    hGroup.rotation.y = rotY;

    const w = kind === 'hut' ? 5.2 : 7.0 + rand() * 1.8;
    const d = kind === 'hut' ? 4.8 : 6.2 + rand() * 1.6;
    const h = kind === 'hut' ? 3.2 : 4.2;

    const body = new THREE.Mesh(
      track(new THREE.BoxGeometry(w, h, d)),
      plasterPalette[i % plasterPalette.length],
    );
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    hGroup.add(body);

    // Subtle door frame accent for grounded architectural feel
    const door = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 2.1, 0.14)), woodMat);
    door.position.set(0, 1.05, d * 0.5 + 0.04);
    hGroup.add(door);

    collision?.addBox(`village_house_${i}`, x, z, w, d, y, y + h + 1.5);

    if (kind === 'tiled') {
      const roof = new THREE.Mesh(
        track(new THREE.ConeGeometry(Math.max(w, d) * 0.72, 2.4, 4)),
        i % 2 === 0 ? tileRoofMat : tileRoofDarkMat,
      );
      roof.position.y = h + 1.15;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      hGroup.add(roof);
    } else if (kind === 'hut') {
      const roof = new THREE.Mesh(track(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 2.8, 8)), thatchMat);
      roof.position.y = h + 1.3;
      roof.castShadow = true;
      hGroup.add(roof);
    } else {
      const slab = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.6, 0.35, d + 0.6)), concreteMat);
      slab.position.y = h + 0.17;
      hGroup.add(slab);
    }
    villageGroup.add(hGroup);
  }
  group.add(villageGroup);

  // --- DISTRICT 05: COASTAL SETTLEMENT ---
  const coastal = findDistrict('coastal_settlement');
  const coastalGroup = new THREE.Group();
  coastalGroup.name = 'district_coastal_settlement';
  const hutSpots: Array<[number, number]> = [
    [-16, -6],
    [-4, -12],
    [10, -4],
    [-10, 10],
  ];
  for (let i = 0; i < hutSpots.length; i++) {
    const [ox, oz] = hutSpots[i];
    const x = coastal.centerX + ox;
    const z = coastal.centerZ + oz;
    const y = Math.max(0.4, sampleIslandHeight(x, z));
    const hut = new THREE.Mesh(track(new THREE.BoxGeometry(4.8, 3.0, 4.4)), woodMat);
    hut.position.set(x, y + 1.5, z);
    hut.castShadow = true;
    coastalGroup.add(hut);
    const roof = new THREE.Mesh(track(new THREE.ConeGeometry(3.8, 2.2, 6)), thatchMat);
    roof.position.set(x, y + 4.0, z);
    coastalGroup.add(roof);
    collision?.addBox(`coastal_hut_${i}`, x, z, 4.8, 4.4, y, y + 4.2);
  }

  // Wooden pier extending toward the ocean
  const pierY = WORLD_CONFIG.seaLevel + 1.1;
  const pierDeck = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 0.28, 24)), woodMat);
  pierDeck.position.set(coastal.centerX + 26, pierY, coastal.centerZ + 32);
  pierDeck.rotation.y = Math.PI / 5;
  pierDeck.receiveShadow = true;
  coastalGroup.add(pierDeck);

  // Two moored fishing boats
  const boatGeo = track(new THREE.BoxGeometry(1.8, 0.7, 5.2));
  const boatMat = track(new THREE.MeshStandardMaterial({ color: '#2b6b7c', roughness: 0.7 }));
  for (const [bx, bz, rot] of [
    [coastal.centerX + 34, coastal.centerZ + 42, 0.5],
    [coastal.centerX + 20, coastal.centerZ + 46, -0.2],
  ]) {
    const boat = new THREE.Mesh(boatGeo, boatMat);
    boat.position.set(bx, WORLD_CONFIG.seaLevel + 0.25, bz);
    boat.rotation.y = rot;
    coastalGroup.add(boat);
  }
  group.add(coastalGroup);

  // --- DISTRICT 06: OLD INDUSTRIAL AREA ---
  const ind = findDistrict('old_industrial');
  const indGroup = new THREE.Group();
  indGroup.name = 'district_old_industrial';
  const indY = sampleIslandHeight(ind.centerX, ind.centerZ);

  const yard = new THREE.Mesh(track(new THREE.BoxGeometry(56, 0.2, 48)), concreteMat);
  yard.position.set(ind.centerX, indY + 0.05, ind.centerZ);
  yard.receiveShadow = true;
  indGroup.add(yard);

  const wh1 = new THREE.Mesh(track(new THREE.BoxGeometry(20, 8.2, 12)), rustMetalMat);
  wh1.position.set(ind.centerX - 10, indY + 4.1, ind.centerZ - 10);
  wh1.castShadow = true;
  indGroup.add(wh1);
  collision?.addBox('ind_warehouse_1', ind.centerX - 10, ind.centerZ - 10, 20, 12, indY, indY + 8.5);

  const wh2 = new THREE.Mesh(track(new THREE.BoxGeometry(14, 6.5, 16)), concreteMat);
  wh2.position.set(ind.centerX + 14, indY + 3.25, ind.centerZ + 6);
  wh2.castShadow = true;
  indGroup.add(wh2);
  collision?.addBox('ind_warehouse_2', ind.centerX + 14, ind.centerZ + 6, 14, 16, indY, indY + 6.8);

  // Elevated water tower landmark
  const towerLegs = new THREE.Mesh(track(new THREE.CylinderGeometry(1.8, 2.8, 12, 6)), rustMetalMat);
  towerLegs.position.set(ind.centerX + 16, indY + 6, ind.centerZ - 14);
  indGroup.add(towerLegs);
  collision?.addCylinder('ind_water_tower', ind.centerX + 16, ind.centerZ - 14, 2.8, indY, indY + 14);
  const tank = new THREE.Mesh(track(new THREE.CylinderGeometry(3.2, 3.2, 4.2, 12)), concreteMat);
  tank.position.set(ind.centerX + 16, indY + 13.8, ind.centerZ - 14);
  tank.castShadow = true;
  indGroup.add(tank);
  group.add(indGroup);

  // --- DISTRICT 07: SPACESHIP CRASH ZONE ---
  const crash = findDistrict('crash_zone');
  const crashGroup = new THREE.Group();
  crashGroup.name = 'district_crash_zone';
  const crashY = sampleIslandHeight(crash.centerX, crash.centerZ);

  // Tilted metallic alien hull wreckage blockout (visible from MVSR classroom windows)
  const hull = new THREE.Mesh(track(new THREE.CylinderGeometry(4.2, 9.5, 14, 8)), hullMat);
  hull.position.set(crash.centerX, crashY + 3.2, crash.centerZ);
  hull.rotation.set(0.45, 0.3, -0.55);
  hull.castShadow = true;
  crashGroup.add(hull);
  collision?.addCylinder('crash_hull', crash.centerX, crash.centerZ, 8.5, crashY - 1, crashY + 10);

  // Glowing alien debris crystals around crater floor
  const crystalGeo = track(new THREE.OctahedronGeometry(1.2, 0));
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const cx = crash.centerX + Math.cos(ang) * (10 + rand() * 8);
    const cz = crash.centerZ + Math.sin(ang) * (10 + rand() * 8);
    const cy = sampleIslandHeight(cx, cz);
    const shard = new THREE.Mesh(crystalGeo, glowMat);
    shard.position.set(cx, cy + 0.8, cz);
    shard.scale.set(0.7 + rand() * 0.8, 1.3 + rand() * 1.1, 0.7 + rand() * 0.8);
    shard.rotation.set(rand() * 0.4, rand() * Math.PI, rand() * 0.4);
    crashGroup.add(shard);
  }
  group.add(crashGroup);

  // --- DISTRICT 08: HIDDEN WILDERNESS ---
  const wild = findDistrict('hidden_wilderness');
  const wildGroup = new THREE.Group();
  wildGroup.name = 'district_hidden_wilderness';

  // Mossy stone ruin arch beside the secluded lake
  const rx = wild.centerX - 24;
  const rz = wild.centerZ - 14;
  const ry = sampleIslandHeight(rx, rz);
  for (const offset of [-3.5, 3.5]) {
    const pillar = new THREE.Mesh(track(new THREE.BoxGeometry(1.8, 6.2, 1.8)), stoneMat);
    pillar.position.set(rx + offset, ry + 3.1, rz);
    pillar.castShadow = true;
    wildGroup.add(pillar);
    collision?.addBox(`ruin_pillar_${offset}`, rx + offset, rz, 1.8, 1.8, ry, ry + 6.4);
  }
  const lintel = new THREE.Mesh(track(new THREE.BoxGeometry(9.6, 1.4, 2.2)), stoneMat);
  lintel.position.set(rx, ry + 6.6, rz);
  lintel.castShadow = true;
  wildGroup.add(lintel);
  group.add(wildGroup);

  return {
    group,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
