import { describe, expect, it } from 'vitest';
import { MAX_ARENA_COORD } from '../../multiplayer/NetworkProtocol';
import { isOnLand, sampleIslandHeight } from '../TerrainBuilder';
import { VEGETATION_COLLISION_POLICY } from '../VegetationBuilder';
import {
  createSeededRandom,
  getDistrictAt,
  ISLAND_DISTRICTS,
  ISLAND_ROADS,
  KITTU_SPAWN_REGIONS,
  PLAYER_SPAWN_POINT,
  WORLD_CONFIG,
} from '../WorldConfig';

describe('BLAST BABLU! Island World', () => {
  it('defines expanded 1500m island, 8 districts including MVSR ENGINEERING COLLEGE, and 100 planned Kittu spawns', () => {
    expect(WORLD_CONFIG.worldHalfSize).toBe(750);
    expect(WORLD_CONFIG.oceanSize).toBe(3400);
    expect(ISLAND_DISTRICTS.length).toBe(8);
    const college = ISLAND_DISTRICTS.find((d) => d.id === 'mvsr_college');
    expect(college?.name).toBe('MVSR ENGINEERING COLLEGE');

    const crash = ISLAND_DISTRICTS.find((d) => d.id === 'crash_zone');
    expect(crash).toBeDefined();
    // Relocated closer to MVSR College NW wing (< 100m away)
    expect(Math.hypot(crash!.centerX - college!.centerX, crash!.centerZ - college!.centerZ)).toBeLessThan(100);

    const totalSpawns = KITTU_SPAWN_REGIONS.reduce((sum, r) => sum + r.count, 0);
    expect(totalSpawns).toBe(100);
    expect(ISLAND_ROADS.length).toBeGreaterThanOrEqual(12);
    expect(WORLD_CONFIG.playableHalfSize).toBeLessThanOrEqual(MAX_ARENA_COORD);

    expect(VEGETATION_COLLISION_POLICY.broadleaf_tree).toBe('solid_major');
    expect(VEGETATION_COLLISION_POLICY.small_tree).toBe('solid_medium');
    expect(VEGETATION_COLLISION_POLICY.grass_clump).toBe('passthrough_small');
  });

  it('produces deterministic heights with dry campus spawn, elevated highlands, crater dip, and ocean border', () => {
    expect(sampleIslandHeight(0, 0)).toBe(sampleIslandHeight(0, 0));
    expect(isOnLand(PLAYER_SPAWN_POINT.x, PLAYER_SPAWN_POINT.z)).toBe(true);
    expect(getDistrictAt(PLAYER_SPAWN_POINT.x, PLAYER_SPAWN_POINT.z)?.id).toBe('mvsr_college');

    const campusY = sampleIslandHeight(0, 0);
    const highlandsY = sampleIslandHeight(-190, -185);
    const oceanY = sampleIslandHeight(700, 700);
    expect(highlandsY).toBeGreaterThan(campusY + 10);
    expect(oceanY).toBeLessThan(WORLD_CONFIG.seaLevel);

    const crash = ISLAND_DISTRICTS.find((d) => d.id === 'crash_zone')!;
    const crashCenterY = sampleIslandHeight(crash.centerX, crash.centerZ);
    const crashRimY = sampleIslandHeight(crash.centerX + 21, crash.centerZ);
    expect(crashRimY).toBeGreaterThan(crashCenterY + 2);
  });

  it('generates identical deterministic sequences across peers using createSeededRandom', () => {
    const r1 = createSeededRandom(WORLD_CONFIG.seed);
    const r2 = createSeededRandom(WORLD_CONFIG.seed);
    for (let i = 0; i < 10; i++) {
      expect(r1()).toBe(r2());
    }
  });
});
