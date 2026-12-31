import {
  MATCH_PLAYER_LIMITS,
  type AuthoritativeScoreEntry,
  type KillClaimEvent,
  type PlayerRegistration,
  type RoomStateSnapshot,
} from './MultiplayerTypes';

/**
 * Pure host-authoritative state validation rules.
 * Guarantees:
 * - Minimum 2 players, maximum 10 players per match
 * - No duplicate character reservations in a room
 * - No duplicate Kittu kill credit (1 HP per Kittu)
 * - Only the host transitions the match to completed and computes winners/ties
 */
export class HostAuthorityValidator {
  private defeatedKittuIds = new Set<string>();
  private scores = new Map<string, number>();

  canStartMatch(room: RoomStateSnapshot): { allowed: boolean; reason?: string } {
    if (room.players.length < MATCH_PLAYER_LIMITS.minPlayers) {
      return {
        allowed: false,
        reason: `Need at least ${MATCH_PLAYER_LIMITS.minPlayers} players to start a match.`,
      };
    }
    if (room.players.length > MATCH_PLAYER_LIMITS.maxPlayers) {
      return {
        allowed: false,
        reason: `Maximum ${MATCH_PLAYER_LIMITS.maxPlayers} players allowed.`,
      };
    }
    const connected = room.players.filter((p) => p.connected);
    if (connected.length < MATCH_PLAYER_LIMITS.minPlayers) {
      return {
        allowed: false,
        reason: 'At least 2 connected players are required.',
      };
    }
    return { allowed: true };
  }

  canReserveCharacter(room: RoomStateSnapshot, playerId: string, characterId: string): boolean {
    return !room.players.some(
      (p) => p.playerId !== playerId && p.characterId === characterId,
    );
  }

  registerKillClaim(
    room: RoomStateSnapshot,
    claim: KillClaimEvent,
  ): { accepted: boolean; reason?: string } {
    if (room.matchState !== 'active') {
      return { accepted: false, reason: 'Match is not active.' };
    }
    const attackerExists = room.players.some((p) => p.playerId === claim.attackerPlayerId);
    if (!attackerExists) {
      return { accepted: false, reason: 'Unknown attacker player.' };
    }
    if (this.defeatedKittuIds.has(claim.kittuId)) {
      return { accepted: false, reason: 'Kittu already defeated.' };
    }
    this.defeatedKittuIds.add(claim.kittuId);
    this.scores.set(claim.attackerPlayerId, (this.scores.get(claim.attackerPlayerId) ?? 0) + 1);
    return { accepted: true };
  }

  getScoreboard(players: PlayerRegistration[]): AuthoritativeScoreEntry[] {
    return players
      .map((p) => ({
        playerId: p.playerId,
        characterId: p.characterId,
        kills: this.scores.get(p.playerId) ?? 0,
      }))
      .sort((a, b) => b.kills - a.kills);
  }

  getWinnerPlayerIds(players: PlayerRegistration[]): string[] {
    const board = this.getScoreboard(players);
    if (board.length === 0) return [];
    const topKills = board[0].kills;
    return board.filter((entry) => entry.kills === topKills).map((entry) => entry.playerId);
  }

  getDefeatedCount(): number {
    return this.defeatedKittuIds.size;
  }

  reset(): void {
    this.defeatedKittuIds.clear();
    this.scores.clear();
  }
}
