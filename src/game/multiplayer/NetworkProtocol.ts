import { type RoomStateSnapshot } from './MultiplayerTypes';

export const PROTOCOL_VERSION = 2;
export const MAX_MESSAGE_BYTES = 16 * 1024;
export const MAX_ARENA_COORD = 400;

export type NetworkMessageType =
  | 'HELLO'
  | 'JOIN_REQUEST'
  | 'JOIN_ACCEPTED'
  | 'JOIN_REJECTED'
  | 'PLAYER_DISCONNECTED'
  | 'RECONNECT_REQUEST'
  | 'HEARTBEAT'
  | 'HEARTBEAT_ACK'
  | 'LEAVE_REQUEST'
  | 'ROOM_STATE'
  | 'CHARACTER_SELECTED'
  | 'READY_TOGGLE'
  | 'MATCH_STARTING'
  | 'MATCH_STARTED'
  | 'MATCH_ENDED'
  | 'PLAYER_TRANSFORM'
  | 'PLAYER_ACTION'
  | 'WORLD_SNAPSHOT'
  | 'KILL_CLAIM'
  | 'KILL_CONFIRMED'
  | 'HOST_DISCONNECTED'
  | 'ERROR';

export interface NetworkEnvelope<TPayload = unknown> {
  v: number;
  type: NetworkMessageType;
  id: string;
  senderId: string;
  roomCode: string;
  seq: number;
  ts: number;
  payload: TPayload;
}

export interface JoinRequestPayload {
  playerId: string;
  nickname: string;
  characterId: string;
  inputMode: 'desktop' | 'mobile';
}

export interface JoinRejectedPayload {
  reason: string;
}

export interface CharacterSelectedPayload {
  playerId: string;
  characterId: string;
}

export interface ReadyTogglePayload {
  playerId: string;
  ready: boolean;
}

export interface MatchEndedPayload {
  winnerPlayerIds: string[];
  totalDefeated: number;
  endedAt: number;
}

export interface PlayerActionPayload {
  playerId: string;
  action: 'shoot' | 'reload' | 'jump' | 'interact';
}

export interface ErrorPayload {
  code: string;
  message: string;
}

export interface HeartbeatPayload {
  pingTs: number;
}

export interface PlayerTransformPayload {
  playerId: string;
  characterId: string;
  x: number;
  y: number;
  z: number;
  facingYaw: number;
  aiming: boolean;
  shooting: boolean;
  grounded: boolean;
}

export interface WorldSnapshotPayload {
  players: PlayerTransformPayload[];
  kittusDefeated: number;
}

export interface KillClaimPayload {
  kittuId: string;
  attackerPlayerId: string;
}

export interface KillConfirmedPayload {
  kittuId: string;
  attackerPlayerId: string;
  newKillCount: number;
  totalDefeated: number;
}

const VALID_TYPES = new Set<NetworkMessageType>([
  'HELLO',
  'JOIN_REQUEST',
  'JOIN_ACCEPTED',
  'JOIN_REJECTED',
  'PLAYER_DISCONNECTED',
  'RECONNECT_REQUEST',
  'HEARTBEAT',
  'HEARTBEAT_ACK',
  'LEAVE_REQUEST',
  'ROOM_STATE',
  'CHARACTER_SELECTED',
  'READY_TOGGLE',
  'MATCH_STARTING',
  'MATCH_STARTED',
  'MATCH_ENDED',
  'PLAYER_TRANSFORM',
  'PLAYER_ACTION',
  'WORLD_SNAPSHOT',
  'KILL_CLAIM',
  'KILL_CONFIRMED',
  'HOST_DISCONNECTED',
  'ERROR',
]);

export function createEnvelope<TPayload>(
  type: NetworkMessageType,
  senderId: string,
  roomCode: string,
  seq: number,
  payload: TPayload,
): NetworkEnvelope<TPayload> {
  return {
    v: PROTOCOL_VERSION,
    type,
    id: `${senderId}-${seq}`,
    senderId,
    roomCode,
    seq,
    ts: Date.now(),
    payload,
  };
}

export function isValidTransformPayload(p: unknown): p is PlayerTransformPayload {
  if (!p || typeof p !== 'object') return false;
  const t = p as Record<string, unknown>;
  if (typeof t.playerId !== 'string' || t.playerId.length === 0) return false;
  if (typeof t.characterId !== 'string') return false;
  for (const key of ['x', 'y', 'z', 'facingYaw'] as const) {
    const val = t[key];
    if (typeof val !== 'number' || !Number.isFinite(val)) return false;
  }
  if (
    Math.abs(t.x as number) > MAX_ARENA_COORD ||
    Math.abs(t.z as number) > MAX_ARENA_COORD ||
    (t.y as number) < -5 ||
    (t.y as number) > 50
  ) {
    return false;
  }
  return (
    typeof t.aiming === 'boolean' &&
    typeof t.shooting === 'boolean' &&
    typeof t.grounded === 'boolean'
  );
}

export function parseEnvelope(
  raw: string,
): { ok: true; envelope: NetworkEnvelope } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Message must be a string.' };
  }
  if (raw.length > MAX_MESSAGE_BYTES) {
    return { ok: false, error: 'Message exceeds max byte limit.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Malformed JSON.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Envelope must be an object.' };
  }

  const env = parsed as Record<string, unknown>;
  if (env.v !== PROTOCOL_VERSION) {
    return { ok: false, error: `Unsupported protocol version: ${String(env.v)}` };
  }
  if (typeof env.type !== 'string' || !VALID_TYPES.has(env.type as NetworkMessageType)) {
    return { ok: false, error: `Unknown message type: ${String(env.type)}` };
  }
  if (typeof env.id !== 'string' || typeof env.senderId !== 'string' || typeof env.roomCode !== 'string') {
    return { ok: false, error: 'Missing envelope identifier fields.' };
  }
  if (typeof env.seq !== 'number' || !Number.isInteger(env.seq) || env.seq < 0) {
    return { ok: false, error: 'Invalid sequence number.' };
  }
  if (typeof env.ts !== 'number' || !Number.isFinite(env.ts)) {
    return { ok: false, error: 'Invalid timestamp.' };
  }

  // Validate critical gameplay payload shapes
  if (env.type === 'PLAYER_TRANSFORM' && !isValidTransformPayload(env.payload)) {
    return { ok: false, error: 'Invalid PLAYER_TRANSFORM payload.' };
  }
  if (env.type === 'WORLD_SNAPSHOT') {
    const ws = env.payload as Partial<WorldSnapshotPayload> | undefined;
    if (!ws || !Array.isArray(ws.players) || !ws.players.every(isValidTransformPayload)) {
      return { ok: false, error: 'Invalid WORLD_SNAPSHOT payload.' };
    }
  }

  return { ok: true, envelope: env as unknown as NetworkEnvelope };
}

export type RoomStateEnvelope = NetworkEnvelope<RoomStateSnapshot>;
