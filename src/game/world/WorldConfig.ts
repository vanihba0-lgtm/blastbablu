/**
 * Single source of truth for the BLAST BABLU! island world.
 * All coordinates are deterministic and shared identically by every multiplayer client.
 */

export const WORLD_CONFIG = {
  worldHalfSize: 750,
  playableHalfSize: 640,
  terrainSegments: 192,
  oceanSize: 3400,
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
    radius: 68,
    plannedKittuSpawns: 18,
    summary: 'Main starting campus with multi-storey academic block, prepared classroom, canteen, library, labs, gate, courtyard, and adjacent park.',
  },
  {
    id: 'village',
    name: 'Village Settlement',
    centerX: 178,
    centerZ: 52,
    radius: 68,
    plannedKittuSpawns: 18,
    summary: 'South Indian village lanes with tiled-roof houses, traditional huts, concrete homes, garden plaza, and compound walls.',
  },
  {
    id: 'deep_forest',
    name: 'Deep Green Forest',
    centerX: -205,
    centerZ: 165,
    radius: 110,
    plannedKittuSpawns: 16,
    summary: 'Dense broadleaf canopy, undergrowth, fallen logs, winding dirt trails, abandoned borewell & rusted water pipelines.',
  },
  {
    id: 'highlands',
    name: 'Highlands',
    centerX: -190,
    centerZ: -185,
    radius: 95,
    plannedKittuSpawns: 10,
    summary: 'Elevated rolling hills, rocky outcrops, viewpoints, and winding hillside routes.',
  },
  {
    id: 'coastal_settlement',
    name: 'Coastal Settlement',
    centerX: 285,
    centerZ: 225,
    radius: 85,
    plannedKittuSpawns: 12,
    summary: 'Sandy beach, fishing huts, coconut palms, wooden pier, and moored boats.',
  },
  {
    id: 'old_industrial',
    name: 'Old Industrial Area',
    centerX: 245,
    centerZ: -165,
    radius: 74,
    plannedKittuSpawns: 10,
    summary: 'Weathered warehouses, open loading sheds, concrete yards, water tower, and fenced perimeter.',
  },
  {
    id: 'crash_zone',
    name: 'Spaceship Crash Zone',
    centerX: -34,
    centerZ: -84,
    radius: 46,
    plannedKittuSpawns: 10,
    summary: 'Relocated scorched impact crater close to MVSR College NW wing, prepared for future spaceship staging and cinematic emergence.',
  },
  {
    id: 'hidden_wilderness',
    name: 'Hidden Wilderness',
    centerX: -325,
    centerZ: -24,
    radius: 92,
    plannedKittuSpawns: 6,
    summary: 'Secluded lake, cliff ridge, cave entrance arch, mossy stone ruins, dense forest edge, and secret paths.',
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
  // Primary paved roads linking major expanded districts
  {
    id: 'primary_college_to_village',
    tier: 'primary',
    width: 9.0,
    points: [
      [0, 38],
      [44, 48],
      [98, 52],
      [142, 54],
      [178, 52],
    ],
  },
  {
    id: 'primary_village_to_coastal',
    tier: 'primary',
    width: 8.5,
    points: [
      [178, 52],
      [212, 108],
      [246, 168],
      [285, 225],
    ],
  },
  {
    id: 'primary_village_to_industrial',
    tier: 'primary',
    width: 8.5,
    points: [
      [178, 52],
      [204, -12],
      [226, -86],
      [245, -165],
    ],
  },
  {
    id: 'primary_college_to_highlands',
    tier: 'primary',
    width: 8.0,
    points: [
      [-18, 38],
      [-72, 14],
      [-118, -36],
      [-156, -110],
      [-190, -185],
    ],
  },
  {
    id: 'primary_industrial_to_crash',
    tier: 'primary',
    width: 7.4,
    points: [
      [245, -165],
      [168, -138],
      [88, -112],
      [18, -94],
      [-34, -84],
    ],
  },
  // Secondary streets & park / crash-zone access roads
  {
    id: 'secondary_campus_drive',
    tier: 'secondary',
    width: 6.5,
    points: [
      [0, 52],
      [0, 34],
      [-32, 24],
      [-38, -10],
      [-36, -44],
      [-34, -84],
    ],
  },
  {
    id: 'secondary_campus_park_loop',
    tier: 'secondary',
    width: 5.2,
    points: [
      [22, 42],
      [58, 74],
      [68, 108],
      [28, 118],
      [-4, 88],
      [0, 52],
    ],
  },
  {
    id: 'secondary_village_lane',
    tier: 'secondary',
    width: 5.4,
    points: [
      [148, 22],
      [174, 34],
      [206, 48],
      [226, 20],
    ],
  },
  {
    id: 'secondary_college_to_coastal_shortcut',
    tier: 'secondary',
    width: 6.4,
    points: [
      [68, 108],
      [142, 148],
      [218, 192],
      [285, 225],
    ],
  },
  // Exploration dirt trails & forest routes
  {
    id: 'trail_college_to_forest',
    tier: 'trail',
    width: 4.5,
    points: [
      [-18, 38],
      [-62, 74],
      [-118, 112],
      [-168, 142],
      [-205, 165],
    ],
  },
  {
    id: 'trail_forest_to_wilderness',
    tier: 'trail',
    width: 4.2,
    points: [
      [-205, 165],
      [-254, 116],
      [-292, 48],
      [-325, -24],
    ],
  },
  {
    id: 'trail_highlands_to_crash',
    tier: 'trail',
    width: 4.4,
    points: [
      [-190, -185],
      [-132, -148],
      [-78, -112],
      [-34, -84],
    ],
  },
  {
    id: 'trail_wilderness_to_highlands',
    tier: 'trail',
    width: 4.2,
    points: [
      [-325, -24],
      [-288, -88],
      [-242, -144],
      [-190, -185],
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
