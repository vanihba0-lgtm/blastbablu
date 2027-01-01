/**
 * Single source of truth for the BLAST BABLU! island world.
 * All coordinates are deterministic and shared identically by every multiplayer client.
 */

export const WORLD_CONFIG = {
  worldHalfSize: 320,
  playableHalfSize: 270,
  terrainSegments: 120,
  oceanSize: 1600,
  seaLevel: 0,
  seed: 26012026,
} as const;

export type DistrictId =
  | 'mvsr_college'
  | 'village'
  | 'deep_forest'
  | 'highlands'
  | 'coastal_settlement'
  | 'old_industrial'
  | 'crash_zone'
  | 'hidden_wilderness';

export interface DistrictDefinition {
  id: DistrictId;
  name: string;
  centerX: number;
  centerZ: number;
  radius: number;
  /** Target number of future Kittu spawn points in this region (total = 100). */
  plannedKittuSpawns: number;
  summary: string;
}

export const ISLAND_DISTRICTS: readonly DistrictDefinition[] = [
  {
    id: 'mvsr_college',
    name: 'MVSR ENGINEERING COLLEGE',
    centerX: 0,
    centerZ: 0,
    radius: 56,
    plannedKittuSpawns: 18,
    summary: 'Main starting campus with multi-storey academic block, prepared classroom, canteen, library, labs, gate, and courtyard.',
  },
  {
    id: 'village',
    name: 'Village Settlement',
    centerX: 92,
    centerZ: 28,
    radius: 52,
    plannedKittuSpawns: 18,
    summary: 'South Indian village lanes with tiled-roof houses, traditional huts, concrete homes, tea stalls, and compound walls.',
  },
  {
    id: 'deep_forest',
    name: 'Deep Green Forest',
    centerX: -102,
    centerZ: 88,
    radius: 68,
    plannedKittuSpawns: 16,
    summary: 'Dense broadleaf canopy, undergrowth, fallen logs, winding dirt trails, and hidden clearings.',
  },
  {
    id: 'highlands',
    name: 'Highlands',
    centerX: -90,
    centerZ: -102,
    radius: 62,
    plannedKittuSpawns: 10,
    summary: 'Elevated rolling hills, rocky outcrops, viewpoints, and winding hillside routes.',
  },
  {
    id: 'coastal_settlement',
    name: 'Coastal Settlement',
    centerX: 142,
    centerZ: 122,
    radius: 56,
    plannedKittuSpawns: 12,
    summary: 'Sandy beach, fishing huts, coconut palms, wooden pier, and moored boats.',
  },
  {
    id: 'old_industrial',
    name: 'Old Industrial Area',
    centerX: 128,
    centerZ: -86,
    radius: 50,
    plannedKittuSpawns: 10,
    summary: 'Weathered warehouses, open loading sheds, concrete yards, water tower, and fenced perimeter.',
  },
  {
    id: 'crash_zone',
    name: 'Spaceship Crash Zone',
    centerX: -48,
    centerZ: -148,
    radius: 42,
    plannedKittuSpawns: 10,
    summary: 'Scorched impact crater, disturbed terrain, broken trees, wreckage blockout visible from MVSR classroom windows.',
  },
  {
    id: 'hidden_wilderness',
    name: 'Hidden Wilderness',
    centerX: -168,
    centerZ: -16,
    radius: 54,
    plannedKittuSpawns: 6,
    summary: 'Secluded lake, cliff ridge, cave entrance arch, mossy stone ruins, and secret paths.',
  },
] as const;

export type RoadTier = 'primary' | 'secondary' | 'trail';

export interface RoadDefinition {
  id: string;
  tier: RoadTier;
  width: number;
  points: ReadonlyArray<readonly [number, number]>;
}

export const ISLAND_ROADS: readonly RoadDefinition[] = [
  // Primary paved roads linking major districts
  {
    id: 'primary_college_to_village',
    tier: 'primary',
    width: 8.5,
    points: [
      [0, 38],
      [26, 40],
      [56, 36],
      [92, 28],
    ],
  },
  {
    id: 'primary_village_to_coastal',
    tier: 'primary',
    width: 8.0,
    points: [
      [92, 28],
      [112, 62],
      [126, 94],
      [142, 122],
    ],
  },
  {
    id: 'primary_village_to_industrial',
    tier: 'primary',
    width: 8.0,
    points: [
      [92, 28],
      [104, -8],
      [118, -48],
      [128, -86],
    ],
  },
  {
    id: 'primary_college_to_highlands',
    tier: 'primary',
    width: 7.5,
    points: [
      [-18, 38],
      [-50, 12],
      [-74, -36],
      [-90, -82],
    ],
  },
  {
    id: 'primary_industrial_to_crash',
    tier: 'primary',
    width: 7.0,
    points: [
      [128, -86],
      [76, -108],
      [22, -124],
      [-30, -138],
    ],
  },
  // Secondary streets
  {
    id: 'secondary_campus_drive',
    tier: 'secondary',
    width: 6.2,
    points: [
      [0, 48],
      [0, 28],
      [-26, 22],
      [-32, -8],
    ],
  },
  {
    id: 'secondary_village_lane',
    tier: 'secondary',
    width: 5.0,
    points: [
      [72, 12],
      [90, 20],
      [114, 34],
      [128, 16],
    ],
  },
  // Exploration dirt trails
  {
    id: 'trail_college_to_forest',
    tier: 'trail',
    width: 4.2,
    points: [
      [-18, 38],
      [-46, 58],
      [-76, 74],
      [-102, 88],
    ],
  },
  {
    id: 'trail_forest_to_wilderness',
    tier: 'trail',
    width: 3.8,
    points: [
      [-102, 88],
      [-136, 56],
      [-154, 18],
      [-168, -16],
    ],
  },
  {
    id: 'trail_highlands_to_crash',
    tier: 'trail',
    width: 4.0,
    points: [
      [-90, -102],
      [-72, -126],
      [-56, -142],
    ],
  },
] as const;

export const PLAYER_SPAWN_POINT = { x: 0, z: 32 } as const;

export const KITTU_SPAWN_REGIONS = ISLAND_DISTRICTS.map((d) => ({
  districtId: d.id,
  name: d.name,
  centerX: d.centerX,
  centerZ: d.centerZ,
  radius: d.radius,
  count: d.plannedKittuSpawns,
}));

export function getDistrictAt(x: number, z: number): DistrictDefinition | null {
  let closest: DistrictDefinition | null = null;
  let bestDist = Infinity;
  for (const d of ISLAND_DISTRICTS) {
    const dist = Math.hypot(x - d.centerX, z - d.centerZ);
    if (dist <= d.radius && dist < bestDist) {
      bestDist = dist;
      closest = d;
    }
  }
  return closest;
}

/** Deterministic PRNG (Mulberry32) so every multiplayer peer builds the exact same world. */
export function createSeededRandom(seed: number = WORLD_CONFIG.seed): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
