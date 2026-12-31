import { HostAuthorityValidator } from './HostAuthorityContract';
import {
  MATCH_PLAYER_LIMITS,
  type ConnectionLifecycleState,
  type PlayerRegistration,
  type RoomStateSnapshot,
} from './MultiplayerTypes';
import {
  createEnvelope,
  parseEnvelope,
  type CharacterSelectedPayload,
  type HeartbeatPayload,
  type JoinRejectedPayload,
  type JoinRequestPayload,
  type KillClaimPayload,
  type KillConfirmedPayload,
  type NetworkEnvelope,
  type PlayerTransformPayload,
  type WorldSnapshotPayload,
} from './NetworkProtocol';
import { type TransportDiagnostics, WebRTCOfflineTransport } from './WebRTCOfflineTransport';

export type SessionRole = 'none' | 'host' | 'client';

export type LobbyFlowState =
  | 'idle'
  | 'hosting'
  | 'joining'
  | 'waiting_for_answer'
  | 'connected_lobby'
  | 'in_match'
  | 'host_disconnected'
  | 'room_full'
  | 'error';

export interface SessionDiagnostics {
  role: SessionRole;
  flowState: LobbyFlowState;
  roomCode: string;
  localPlayerId: string;
  connectedPlayers: number;
  rttMs: number | null;
  lastReceivedAtMs: number | null;
  transport: TransportDiagnostics;
  errorMessage: string | null;
}

export interface SessionSnapshotListener {
  onRoomUpdate?: (room: RoomStateSnapshot | null) => void;
  onFlowUpdate?: (state: LobbyFlowState, error?: string | null) => void;
  onRemoteTransforms?: (players: PlayerTransformPayload[]) => void;
  onConnectionState?: (state: ConnectionLifecycleState) => void;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'BB-';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function generatePlayerId(prefix = 'P'): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

const HEARTBEAT_INTERVAL_MS = 2000;
const DISCONNECT_TIMEOUT_MS = 7000;

/**
 * Coordinates an offline local WebRTC multiplayer session using a strict
 * host-authoritative star topology. No fake or simulated remote players exist.
 */
export class MultiplayerSessionManager {
  readonly transport = new WebRTCOfflineTransport();
  readonly authority = new HostAuthorityValidator();

  private role: SessionRole = 'none';
  private flowState: LobbyFlowState = 'idle';
  private room: RoomStateSnapshot | null = null;
  private localPlayerId = generatePlayerId();
  private localProfile: Omit<PlayerRegistration, 'connected'> | null = null;
  private hostPlayerId: string | null = null;
  private seq = 0;

  private lastSeenByPeer = new Map<string, number>();
  private peerToPlayerId = new Map<string, string>();
  private latestTransforms = new Map<string, PlayerTransformPayload>();
  private seenKillIds = new Set<string>();

  private rttMs: number | null = null;
  private lastReceivedAtMs: number | null = null;
  private errorMessage: string | null = null;

  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private snapshotTimer: ReturnType<typeof setInterval> | null = null;
  private listeners: SessionSnapshotListener;

  private unsubMsg: (() => void) | null = null;
  private unsubState: (() => void) | null = null;
  private unsubClose: (() => void) | null = null;

  constructor(listeners: SessionSnapshotListener = {}) {
    this.listeners = listeners;
    this.unsubMsg = this.transport.onMessage((raw, fromPeerId) => {
      this.handleRawMessage(raw, fromPeerId);
    });
    this.unsubState = this.transport.onStateChange((state) => {
      this.listeners.onConnectionState?.(state);
    });
    this.unsubClose = this.transport.onPeerClose((peerId, reason) => {
      this.handlePeerClosed(peerId, reason);
    });
  }

  getLocalPlayerId(): string {
    return this.localPlayerId;
  }

  getRole(): SessionRole {
    return this.role;
  }

  getRoom(): RoomStateSnapshot | null {
    return this.room;
  }

  getFlowState(): LobbyFlowState {
    return this.flowState;
  }

  getDiagnostics(): SessionDiagnostics {
    return {
      role: this.role,
      flowState: this.flowState,
      roomCode: this.room?.roomCode ?? '—',
      localPlayerId: this.localPlayerId,
      connectedPlayers: this.room?.players.filter((p) => p.connected).length ?? 0,
      rttMs: this.rttMs,
      lastReceivedAtMs: this.lastReceivedAtMs,
      transport: this.transport.getDiagnostics(),
      errorMessage: this.errorMessage,
    };
  }

  private setFlow(next: LobbyFlowState, error: string | null = null): void {
    this.flowState = next;
    this.errorMessage = error;
    this.listeners.onFlowUpdate?.(next, error);
  }

  private emitRoom(): void {
    this.listeners.onRoomUpdate?.(this.room ? { ...this.room, players: [...this.room.players] } : null);
  }

  private nextSeq(): number {
    this.seq += 1;
    return this.seq;
  }

  // --- HOST API ---
  createHostRoom(nickname: string, characterId: string, inputMode: 'desktop' | 'mobile'): RoomStateSnapshot {
    this.cleanupTimers();
    this.authority.reset();
    this.latestTransforms.clear();
    this.peerToPlayerId.clear();
    this.lastSeenByPeer.clear();
    this.seenKillIds.clear();

    const roomCode = generateRoomCode();
    this.role = 'host';
    this.hostPlayerId = this.localPlayerId;
    this.localProfile = {
      playerId: this.localPlayerId,
      nickname: nickname.trim() || 'Host',
      characterId,
      inputMode,
      ready: true,
    };

    this.room = {
      roomCode,
      transportMode: 'offline_local',
      hostPlayerId: this.localPlayerId,
      minPlayers: MATCH_PLAYER_LIMITS.minPlayers,
      maxPlayers: MATCH_PLAYER_LIMITS.maxPlayers,
      matchState: 'lobby',
      players: [{ ...this.localProfile, connected: true }],
      kittuTargetCount: MATCH_PLAYER_LIMITS.defaultKittuCount,
      kittusDefeated: 0,
    };

    this.setFlow('hosting');
    this.emitRoom();
    this.startTimers();
    return this.room;
  }

  async createInviteOffer(): Promise<{ offerToken: string; pendingPeerId: string }> {
    if (this.role !== 'host' || !this.room) {
      throw new Error('Only an active host can create pairing offers.');
    }
    if (this.room.players.length >= this.room.maxPlayers) {
      throw new Error('Room is full (maximum 10 players).');
    }
    const pendingPeerId = generatePlayerId('SLOT');
    return this.transport.createHostOffer(this.room.roomCode, this.localPlayerId, pendingPeerId);
  }

  async acceptClientAnswer(pendingPeerId: string, answerToken: string): Promise<void> {
    if (this.role !== 'host') {
      throw new Error('Only the host can accept client answers.');
    }
    const bundle = await this.transport.acceptClientAnswer(pendingPeerId, answerToken);
    this.lastSeenByPeer.set(pendingPeerId, Date.now());
    this.peerToPlayerId.set(pendingPeerId, bundle.senderId);
    if (this.room) {
      this.setFlow('connected_lobby');
    }
  }

  startMatch(): { started: boolean; reason?: string } {
    if (this.role !== 'host' || !this.room) {
      return { started: false, reason: 'Only the host can start the match.' };
    }
    const check = this.authority.canStartMatch(this.room);
    if (!check.allowed) {
      return { started: false, reason: check.reason };
    }
    this.room.matchState = 'active';
    this.broadcastReliable('MATCH_STARTED', { startedAt: Date.now() });
    this.broadcastRoomState();
    this.setFlow('in_match');
    this.emitRoom();
    return { started: true };
  }

  // --- CLIENT API ---
  async joinWithHostOffer(
    offerToken: string,
    nickname: string,
    characterId: string,
    inputMode: 'desktop' | 'mobile',
  ): Promise<{ answerToken: string; roomCode: string }> {
    this.cleanupTimers();
    this.role = 'client';
    this.localProfile = {
      playerId: this.localPlayerId,
      nickname: nickname.trim() || 'Player',
      characterId,
      inputMode,
      ready: true,
    };
    this.setFlow('joining');

    const { answerToken, roomCode, hostPlayerId } =
      await this.transport.acceptHostOfferAndCreateAnswer(offerToken, this.localPlayerId);
    this.hostPlayerId = hostPlayerId;
    this.room = {
      roomCode,
      transportMode: 'offline_local',
      hostPlayerId,
      minPlayers: MATCH_PLAYER_LIMITS.minPlayers,
      maxPlayers: MATCH_PLAYER_LIMITS.maxPlayers,
      matchState: 'lobby',
      players: [],
      kittuTargetCount: MATCH_PLAYER_LIMITS.defaultKittuCount,
      kittusDefeated: 0,
    };
    this.setFlow('waiting_for_answer');
    this.startTimers();
    return { answerToken, roomCode };
  }

  sendJoinHandshakeIfClient(): void {
    if (this.role !== 'client' || !this.hostPlayerId || !this.localProfile || !this.room) return;
    const payload: JoinRequestPayload = {
      playerId: this.localProfile.playerId,
      nickname: this.localProfile.nickname,
      characterId: this.localProfile.characterId,
      inputMode: this.localProfile.inputMode,
    };
    const env = createEnvelope('JOIN_REQUEST', this.localPlayerId, this.room.roomCode, this.nextSeq(), payload);
    this.transport.sendToPeer(this.hostPlayerId, JSON.stringify(env), 'reliable');
  }

  selectCharacter(characterId: string): void {
    if (!this.room || !this.localProfile) return;
    if (this.role === 'host') {
      if (!this.authority.canReserveCharacter(this.room, this.localPlayerId, characterId)) return;
      const self = this.room.players.find((p) => p.playerId === this.localPlayerId);
      if (self) self.characterId = characterId;
      this.localProfile.characterId = characterId;
      this.broadcastRoomState();
      this.emitRoom();
    } else if (this.hostPlayerId) {
      const payload: CharacterSelectedPayload = {
        playerId: this.localPlayerId,
        characterId,
      };
      const env = createEnvelope('CHARACTER_SELECTED', this.localPlayerId, this.room.roomCode, this.nextSeq(), payload);
      this.transport.sendToPeer(this.hostPlayerId, JSON.stringify(env), 'reliable');
    }
  }

  submitLocalTransform(transform: Omit<PlayerTransformPayload, 'playerId' | 'characterId'>): void {
    if (!this.room || !this.localProfile) return;
    const payload: PlayerTransformPayload = {
      playerId: this.localPlayerId,
      characterId: this.localProfile.characterId,
      ...transform,
    };
    if (this.role === 'host') {
      this.latestTransforms.set(this.localPlayerId, payload);
    } else if (this.hostPlayerId) {
      const env = createEnvelope('PLAYER_TRANSFORM', this.localPlayerId, this.room.roomCode, this.nextSeq(), payload);
      this.transport.sendToPeer(this.hostPlayerId, JSON.stringify(env), 'state');
    }
  }

  private broadcastReliable<T>(type: NetworkEnvelope['type'], payload: T): void {
    if (!this.room) return;
    const env = createEnvelope(type, this.localPlayerId, this.room.roomCode, this.nextSeq(), payload);
    this.transport.broadcast(JSON.stringify(env), 'reliable');
  }

  private broadcastRoomState(): void {
    if (!this.room) return;
    this.broadcastReliable('ROOM_STATE', this.room);
  }

  private handleRawMessage(raw: string, fromPeerId: string): void {
    const parsed = parseEnvelope(raw);
    if (!parsed.ok) {
      this.transport.recordInvalidMessage();
      return;
    }

    const env = parsed.envelope;
    this.lastReceivedAtMs = Date.now();
    this.lastSeenByPeer.set(fromPeerId, this.lastReceivedAtMs);

    if (env.type === 'HEARTBEAT') {
      const hb = env.payload as HeartbeatPayload;
      const ack = createEnvelope('HEARTBEAT_ACK', this.localPlayerId, env.roomCode, this.nextSeq(), hb);
      this.transport.sendToPeer(fromPeerId, JSON.stringify(ack), 'reliable');
      return;
    }

    if (env.type === 'HEARTBEAT_ACK') {
      const hb = env.payload as HeartbeatPayload;
      if (typeof hb?.pingTs === 'number') {
        this.rttMs = Math.max(0, Date.now() - hb.pingTs);
      }
      return;
    }

    if (this.role === 'host') {
      this.handleHostMessage(env, fromPeerId);
    } else if (this.role === 'client') {
      this.handleClientMessage(env);
    }
  }

  private handleHostMessage(env: NetworkEnvelope, fromPeerId: string): void {
    if (!this.room) return;

    if (env.type === 'JOIN_REQUEST') {
      const req = env.payload as JoinRequestPayload;
      if (this.room.players.length >= this.room.maxPlayers) {
        const rej = createEnvelope<JoinRejectedPayload>(
          'JOIN_REJECTED',
          this.localPlayerId,
          this.room.roomCode,
          this.nextSeq(),
          { reason: 'Room is full (maximum 10 players).' },
        );
        this.transport.sendToPeer(fromPeerId, JSON.stringify(rej), 'reliable');
        return;
      }

      // Avoid duplicate player IDs
      const existing = this.room.players.find((p) => p.playerId === req.playerId);
      if (existing) {
        existing.connected = true;
      } else {
        const charOk = this.authority.canReserveCharacter(this.room, req.playerId, req.characterId);
        this.room.players.push({
          playerId: req.playerId,
          nickname: req.nickname,
          characterId: charOk ? req.characterId : `SLOT_${this.room.players.length + 1}`,
          inputMode: req.inputMode,
          ready: true,
          connected: true,
        });
      }
      this.peerToPlayerId.set(fromPeerId, req.playerId);
      this.setFlow('connected_lobby');
      this.broadcastRoomState();
      this.emitRoom();
      return;
    }

    if (env.type === 'CHARACTER_SELECTED') {
      const sel = env.payload as CharacterSelectedPayload;
      if (this.authority.canReserveCharacter(this.room, sel.playerId, sel.characterId)) {
        const target = this.room.players.find((p) => p.playerId === sel.playerId);
        if (target) {
          target.characterId = sel.characterId;
          this.broadcastRoomState();
          this.emitRoom();
        }
      }
      return;
    }

    if (env.type === 'PLAYER_TRANSFORM') {
      const t = env.payload as PlayerTransformPayload;
      // Enforce sender identity matches claimed playerId
      if (t.playerId === env.senderId) {
        this.latestTransforms.set(t.playerId, t);
      }
      return;
    }

    if (env.type === 'KILL_CLAIM') {
      const claim = env.payload as KillClaimPayload;
      if (claim.attackerPlayerId !== env.senderId || this.seenKillIds.has(claim.kittuId)) return;
      const res = this.authority.registerKillClaim(this.room, {
        kittuId: claim.kittuId,
        attackerPlayerId: claim.attackerPlayerId,
        timestampMs: Date.now(),
      });
      if (res.accepted) {
        this.seenKillIds.add(claim.kittuId);
        this.room.kittusDefeated = this.authority.getDefeatedCount();
        const board = this.authority.getScoreboard(this.room.players);
        const kills = board.find((b) => b.playerId === claim.attackerPlayerId)?.kills ?? 0;
        this.broadcastReliable<KillConfirmedPayload>('KILL_CONFIRMED', {
          kittuId: claim.kittuId,
          attackerPlayerId: claim.attackerPlayerId,
          newKillCount: kills,
          totalDefeated: this.room.kittusDefeated,
        });
      }
    }
  }

  private handleClientMessage(env: NetworkEnvelope): void {
    if (env.type === 'ROOM_STATE') {
      this.room = env.payload as RoomStateSnapshot;
      if (this.room.matchState === 'active') {
        this.setFlow('in_match');
      } else {
        this.setFlow('connected_lobby');
      }
      this.emitRoom();
      return;
    }

    if (env.type === 'JOIN_REJECTED') {
      const rej = env.payload as JoinRejectedPayload;
      this.setFlow(rej.reason.toLowerCase().includes('full') ? 'room_full' : 'error', rej.reason);
      return;
    }

    if (env.type === 'MATCH_STARTED') {
      if (this.room) {
        this.room.matchState = 'active';
        this.emitRoom();
      }
      this.setFlow('in_match');
      return;
    }

    if (env.type === 'WORLD_SNAPSHOT') {
      const snap = env.payload as WorldSnapshotPayload;
      const remotes = snap.players.filter((p) => p.playerId !== this.localPlayerId);
      this.listeners.onRemoteTransforms?.(remotes);
      return;
    }

    if (env.type === 'HOST_DISCONNECTED') {
      this.setFlow('host_disconnected', 'The host closed the match.');
    }
  }

  private handlePeerClosed(peerId: string, reason: string): void {
    if (this.role === 'host' && this.room) {
      const pid = this.peerToPlayerId.get(peerId);
      const target = this.room.players.find((p) => p.playerId === pid);
      if (target) {
        target.connected = false;
        this.latestTransforms.delete(target.playerId);
        this.broadcastRoomState();
        this.emitRoom();
      }
    } else if (this.role === 'client') {
      this.setFlow('host_disconnected', reason);
    }
  }

  private startTimers(): void {
    this.heartbeatTimer = setInterval(() => {
      if (!this.room) return;
      const now = Date.now();
      const hb = createEnvelope<HeartbeatPayload>(
        'HEARTBEAT',
        this.localPlayerId,
        this.room.roomCode,
        this.nextSeq(),
        { pingTs: now },
      );
      this.transport.broadcast(JSON.stringify(hb), 'reliable');

      // Ensure client completes handshake once channel opens
      if (this.role === 'client' && this.flowState === 'waiting_for_answer') {
        this.sendJoinHandshakeIfClient();
      }

      if (this.role === 'host') {
        for (const [peerId, seenAt] of this.lastSeenByPeer.entries()) {
          if (now - seenAt > DISCONNECT_TIMEOUT_MS) {
            this.handlePeerClosed(peerId, 'Heartbeat timeout.');
          }
        }
      }
    }, HEARTBEAT_INTERVAL_MS);

    // 20 Hz authoritative state broadcast from host
    if (this.role === 'host') {
      this.snapshotTimer = setInterval(() => {
        if (!this.room) return;
        const players = Array.from(this.latestTransforms.values());
        const env = createEnvelope<WorldSnapshotPayload>(
          'WORLD_SNAPSHOT',
          this.localPlayerId,
          this.room.roomCode,
          this.nextSeq(),
          {
            players,
            kittusDefeated: this.room.kittusDefeated,
          },
        );
        this.transport.broadcast(JSON.stringify(env), 'state');
        const remotes = players.filter((p) => p.playerId !== this.localPlayerId);
        this.listeners.onRemoteTransforms?.(remotes);
      }, 50);
    }
  }

  private cleanupTimers(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.snapshotTimer) {
      clearInterval(this.snapshotTimer);
      this.snapshotTimer = null;
    }
  }

  async leave(): Promise<void> {
    if (this.role === 'host' && this.room) {
      this.broadcastReliable('HOST_DISCONNECTED', { reason: 'Host ended session.' });
    }
    this.cleanupTimers();
    await this.transport.disconnectAll('Session ended.');
    this.role = 'none';
    this.room = null;
    this.latestTransforms.clear();
    this.setFlow('idle');
    this.emitRoom();
  }

  dispose(): void {
    this.cleanupTimers();
    this.unsubMsg?.();
    this.unsubState?.();
    this.unsubClose?.();
    void this.transport.disconnectAll('Disposed.');
  }
}
