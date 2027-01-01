/**
 * Single source of truth for the playable MVSR Engineering College classroom
 * and its exact alignment toward the relocated Spaceship Crash Zone (-34, -84).
 *
 * Shared by CollegeBuilder (geometry & colliders), ClassroomSeatingManager
 * (dynamic 2–12 player seating + background students), CinematicCameraController,
 * and gameplay handoff spawn positioning.
 */

export const CLASSROOM_ORIGIN = {
  x: -22,
  z: 10,
  width: 14, // X extent: [-29, -15]
  depth: 11, // Z extent: [4.5, 15.5]
  height: 4.1,
} as const;

/** Relocated Spaceship Crash Zone coordinates (from WorldConfig.ts). */
export const CRASH_ZONE_TARGET = {
  x: -34,
  z: -84,
} as const;

/** Open walkable doorway on the south wall facing the MVSR courtyard. */
export const CLASSROOM_DOORWAY = {
  localX: 3.4,
  localZ: 5.35,
  width: 2.3,
  worldX: CLASSROOM_ORIGIN.x + 3.4,
  worldZ: CLASSROOM_ORIGIN.z + 5.35,
} as const;

export interface ClassroomSeat {
  seatIndex: number;
  localX: number;
  localZ: number;
  facingYaw: number; // Looking east (+X) toward blackboard/teacher
  isFrontRow: boolean;
}

/**
 * 16 desk seating positions inside the classroom (4 rows × 4 seats).
 * First 12 seats dynamically accommodate 2–12 real joined multiplayer participants;
 * remaining seats hold blurred background students so the class feels alive.
 */
export const CLASSROOM_SEATS: readonly ClassroomSeat[] = (() => {
  const seats: ClassroomSeat[] = [];
  let idx = 0;
  for (let row = 0; row < 4; row++) {
    const localX = 2.0 - row * 2.35;
    for (let col = 0; col < 4; col++) {
      const localZ = -3.45 + col * 2.3;
      seats.push({
        seatIndex: idx++,
        localX,
        localZ,
        facingYaw: Math.PI / 2, // Facing blackboard (+X)
        isFrontRow: row < 2,
      });
    }
  }
  return seats;
})();

export function getClassroomSeatWorldPosition(
  seatIndex: number,
  floorTopY: number,
): { x: number; y: number; z: number; facingYaw: number } {
  const seat = CLASSROOM_SEATS[seatIndex % CLASSROOM_SEATS.length];
  return {
    x: CLASSROOM_ORIGIN.x + seat.localX - 0.58,
    y: floorTopY,
    z: CLASSROOM_ORIGIN.z + seat.localZ,
    facingYaw: seat.facingYaw,
  };
}

/** Returns the normalized world direction from the classroom north windows toward the crash zone. */
export function getClassroomToCrashDirection(): { dx: number; dz: number; yawRad: number } {
  const rawX = CRASH_ZONE_TARGET.x - CLASSROOM_ORIGIN.x;
  const rawZ = CRASH_ZONE_TARGET.z - CLASSROOM_ORIGIN.z;
  const len = Math.hypot(rawX, rawZ) || 1;
  return {
    dx: rawX / len,
    dz: rawZ / len,
    yawRad: Math.atan2(rawX, rawZ),
  };
}

export const TEACHER_POSITION = {
  localX: 4.8,
  localZ: 0.0,
  facingYaw: -Math.PI / 2, // Facing students (-X)
} as const;
