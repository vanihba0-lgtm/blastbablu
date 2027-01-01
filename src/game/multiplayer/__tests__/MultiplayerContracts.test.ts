import { describe, expect, it } from 'vitest';
import { HostAuthorityValidator } from '../HostAuthorityContract';
import { type RoomStateSnapshot } from '../MultiplayerTypes';

function makeRoom(playerCount: number): RoomStateSnapshot {
  const players = Array.from({ length: playerCount }, (_, idx) => ({
    playerId: `p${idx + 1}`,
    characterId: `PLAYER_00${idx + 1}`,
    nickname: `Player ${idx + 1}`,
    inputMode: idx % 2 === 0 ? ('mobile' as const) : ('desktop' as const),
    ready: true,
    connected: true,
  }));
  return {
    roomCode: 'BB-TEST',
    transportMode: 'offline_local',
    hostPlayerId: 'p1',
    minPlayers: 2,
    maxPlayers: 12,
    matchState: 'active',
    players,
    kittuTargetCount: 100,
    kittusDefeated: 0,
  };
}

describe('HostAuthorityValidator', () => {
  it('enforces 2-to-12 player match limits and unique character reservations', () => {
    const validator = new HostAuthorityValidator();
    expect(validator.canStartMatch(makeRoom(1)).allowed).toBe(false);
    expect(validator.canStartMatch(makeRoom(2)).allowed).toBe(true);
    expect(validator.canStartMatch(makeRoom(10)).allowed).toBe(true);
    expect(validator.canStartMatch(makeRoom(11)).allowed).toBe(true);
    expect(validator.canStartMatch(makeRoom(12)).allowed).toBe(true);
    expect(validator.canStartMatch(makeRoom(13)).allowed).toBe(false);

    const room = makeRoom(2);
    expect(validator.canReserveCharacter(room, 'p2', 'PLAYER_001')).toBe(false);
    expect(validator.canReserveCharacter(room, 'p2', 'PLAYER_003')).toBe(true);
  });

  it('prevents duplicate Kittu kill credit and handles winner ties', () => {
    const validator = new HostAuthorityValidator();
    const room = makeRoom(2);

    expect(
      validator.registerKillClaim(room, { kittuId: 'k1', attackerPlayerId: 'p1', timestampMs: 100 }).accepted,
    ).toBe(true);
    expect(
      validator.registerKillClaim(room, { kittuId: 'k1', attackerPlayerId: 'p2', timestampMs: 101 }).accepted,
    ).toBe(false);
    expect(
      validator.registerKillClaim(room, { kittuId: 'k2', attackerPlayerId: 'p2', timestampMs: 120 }).accepted,
    ).toBe(true);

    expect(validator.getDefeatedCount()).toBe(2);
    expect(validator.getWinnerPlayerIds(room.players)).toEqual(['p1', 'p2']);
  });
});
