import { describe, expect, it } from 'vitest';
import {
  CINEMATIC_TIMELINE,
  sampleCinematicState,
  TOTAL_CINEMATIC_DURATION_SEC,
} from '../CinematicStateMachine';
import {
  CLASSROOM_SEATS,
  getClassroomToCrashDirection,
} from '../ClassroomLayout';
import { assignClassroomSeats } from '../ClassroomSeatingManager';

describe('Story Cinematic State Machine & Classroom Systems', () => {
  it('progresses cleanly through all 12 cinematic stages with contiguous timing', () => {
    expect(CINEMATIC_TIMELINE).toHaveLength(12);
    expect(CINEMATIC_TIMELINE[0].stage).toBe('SPACE_ESTABLISHING');
    expect(CINEMATIC_TIMELINE[11].stage).toBe('PLAYABLE_CLASSROOM');

    for (let i = 1; i < CINEMATIC_TIMELINE.length; i++) {
      expect(CINEMATIC_TIMELINE[i].startSec).toBe(CINEMATIC_TIMELINE[i - 1].endSec);
    }

    expect(sampleCinematicState(0).stage).toBe('SPACE_ESTABLISHING');
    expect(sampleCinematicState(14).stage).toBe('MYSTERIOUS_INCIDENT');
    expect(sampleCinematicState(20).caption).toBe('BABLU... BABLU... BABLU...');
    expect(sampleCinematicState(27).stage).toBe('CLASSROOM_ESTABLISHING');
    expect(sampleCinematicState(43).stage).toBe('CRASH_IMPACT');
    expect(sampleCinematicState(47).stage).toBe('CLASSROOM_CHAOS');
    expect(sampleCinematicState(TOTAL_CINEMATIC_DURATION_SEC + 1).isComplete).toBe(true);
  });

  it('aligns classroom north windows directly toward the relocated Crash Zone (-34, -84)', () => {
    const dir = getClassroomToCrashDirection();
    // Classroom is at (-22, 10), Crash Zone is at (-34, -84) => clearly north (-Z) and slightly west (-X)
    expect(dir.dz).toBeLessThan(-0.95);
    expect(dir.dx).toBeLessThan(0);
    expect(Math.hypot(dir.dx, dir.dz)).toBeCloseTo(1, 5);
  });

  it('dynamically assigns unique, deterministic seats for 2..12 real participants with background fill', () => {
    for (const count of [2, 4, 8, 10, 11, 12]) {
      const players = Array.from({ length: count }, (_, i) => ({
        playerId: `P_${String(count - i).padStart(2, '0')}`,
        nickname: `PLAYER ${i + 1}`,
        characterId: `PLAYER_${String(i + 1).padStart(3, '0')}`,
      }));

      const resA = assignClassroomSeats(players, 2.64);
      const resB = assignClassroomSeats([...players].reverse(), 2.64);

      expect(resA.playerSeats).toHaveLength(count);
      expect(resA.backgroundSeatIndices).toHaveLength(CLASSROOM_SEATS.length - count);

      // Unique seat indices (no players stacked inside each other)
      const uniqueSeats = new Set(resA.playerSeats.map((s) => s.seatIndex));
      expect(uniqueSeats.size).toBe(count);

      // Identical deterministic seating regardless of network arrival order
      expect(resA.playerSeats.map((s) => `${s.playerId}:${s.seatIndex}`)).toEqual(
        resB.playerSeats.map((s) => `${s.playerId}:${s.seatIndex}`),
      );
    }
  });
});
