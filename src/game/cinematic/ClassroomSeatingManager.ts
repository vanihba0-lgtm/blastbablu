import { CLASSROOM_SEATS, getClassroomSeatWorldPosition } from './ClassroomLayout';

export interface CinematicParticipant {
  playerId: string;
  nickname: string;
  characterId: string;
}

export interface AssignedSeat extends CinematicParticipant {
  seatIndex: number;
  x: number;
  y: number;
  z: number;
  facingYaw: number;
  isFrontRow: boolean;
}

/**
 * Deterministically assigns 2–12 real multiplayer participants to unique classroom seats
 * (prioritizing center/front rows so joined players are always clearly framed),
 * and returns the remaining seat indices for softly blurred background students.
 */
export function assignClassroomSeats(
  participants: readonly CinematicParticipant[],
  floorTopY: number,
): { playerSeats: AssignedSeat[]; backgroundSeatIndices: number[] } {
  // Deterministic sort by playerId so every multiplayer peer computes the exact same seating
  const sorted = [...participants]
    .slice(0, 12)
    .sort((a, b) => a.playerId.localeCompare(b.playerId));

  // Center-focused seat priority order inside the 4x4 classroom layout
  const priorityOrder = [5, 6, 4, 7, 1, 2, 0, 3, 9, 10, 8, 11, 13, 14, 12, 15];
  const used = new Set<number>();
  const playerSeats: AssignedSeat[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const p = sorted[i];
    const seatIndex = priorityOrder[i % priorityOrder.length];
    used.add(seatIndex);
    const pos = getClassroomSeatWorldPosition(seatIndex, floorTopY);
    playerSeats.push({
      ...p,
      seatIndex,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      facingYaw: pos.facingYaw,
      isFrontRow: CLASSROOM_SEATS[seatIndex].isFrontRow,
    });
  }

  const backgroundSeatIndices: number[] = [];
  for (let i = 0; i < CLASSROOM_SEATS.length; i++) {
    if (!used.has(i)) backgroundSeatIndices.push(i);
  }

  return { playerSeats, backgroundSeatIndices };
}
