export type NetworkTransportMode = 'online' | 'offline_local';

export type ConnectionLifecycleState =
  | 'disconnected'
  | 'signaling'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export type MatchLifecycleState =
  | 'lobby'
  | 'cinematic'
  | 'active'
  | 'completed';

export interface PlayerRegistration {
  playerId: string;
  characterId: string;
  nickname: string;
  inputMode: 'desktop' | 'mobile';
  ready: boolean;
  connected: boolean;
}

export interface RoomStateSnapshot {
  roomCode: string;
  transportMode: NetworkTransportMode;
  hostPlayerId: string;
  minPlayers: number;
  maxPlayers: number;
  matchState: MatchLifecycleState;
  players: PlayerRegistration[];
  kittuTargetCount: number;
  kittusDefeated: number;
}

export interface ClientInputMessage {
  type: 'client_input';
  playerId: string;
  seq: number;
  timestampMs: number;
  moveX: number;
  moveY: number;
  yaw: number;
  pitch: number;
  aiming: boolean;
  shooting: boolean;
  jumping: boolean;
}

export interface KillClaimEvent {
  kittuId: string;
  attackerPlayerId: string;
  timestampMs: number;
}

export interface AuthoritativeScoreEntry {
  playerId: string;
  characterId: string;
  kills: number;
}

/**
 * Transport-independent interface implemented later by:
 * - Offline local transport (WebRTC DataChannels + local QR/manual signaling)
 * - Online transport (WebRTC + signaling/STUN/TURN or dedicated relay)
 */
export interface MultiplayerTransport {
  readonly mode: NetworkTransportMode;
  getState(): ConnectionLifecycleState;
  createRoom(hostPlayer: Omit<PlayerRegistration, 'connected'>): Promise<{ roomCode: string }>;
  joinRoom(roomCode: string, player: Omit<PlayerRegistration, 'connected'>): Promise<void>;
  send(message: unknown): void;
  onMessage(handler: (message: unknown, fromPlayerId: string) => void): () => void;
  onStateChange(handler: (state: ConnectionLifecycleState) => void): () => void;
  disconnect(): Promise<void>;
}

export const MATCH_PLAYER_LIMITS = {
  minPlayers: 2,
  maxPlayers: 10,
  defaultKittuCount: 100,
} as const;
