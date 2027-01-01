import { HostAuthorityValidator } from './HostAuthorityContract';
import {
  MATCH_PLAYER_LIMITS,
  type ConnectionLifecycleState,
  type NetworkTransportMode,
  type PlayerRegistration,
  type RoomStateSnapshot,
  type RoomSummary,
} from './MultiplayerTypes';
import { createPlatformNativeLanAdapter } from './NativeLanTransport';
import {
  createEnvelope,
  parseEnvelope,
  type CharacterSelectedPayload,
  type HeartbeatPayload,
  type JoinRejectedPayload,
  type JoinRequestPayload,
  type KillClaimPayload,
  type KillConfirmedPayload,
  type MatchEndedPayload,
  type NetworkEnvelope,
  type PlayerTransformPayload,
  type ReadyTogglePayload,
  type WorldSnapshotPayload,
} from './NetworkProtocol';
import { OfflineLanTransport } from './OfflineLanTransport';
import { type TransportChannel, type TransportDiagnostics, TransportManager } from './TransportManager';
import { WebRTCOnlineTransport } from './WebRTCOnlineTransport';

export type SessionRole = 'none' | 'host' | 'client';

export type LobbyFlowState =
  | 'idle'
  | 'searching'
  | 'room_found'
  | 'connecting'
  | 'connected_lobby'
  | 'synchronising'
  | 'reconnecting'
  | 'match_starting'
  | 'in_match'
  | 'match_ended'
  | 'host_disconnected'
  | 'room_full'
  | 'connection_failed'
  | 'error';

export interface SessionDiagnostics {
  role: SessionRole;
  mode: NetworkTransportMode;
  flowState: LobbyFlowState;
  roomId: string;
  localPlayerId: string;
  connectedPlayers: number;
  rttMs: number | null;
  lastReceivedAtMs: number | null;
  transport: TransportDiagnostics;
  errorMessage: string | null;
}

export interface SessionSnapshotListener {
  onRoomUpdate?: (room: RoomStateSnapshot | null) => void;
  onRoomsDiscovered?: (rooms: RoomSummary[]) => void;
  onFlowUpdate?: (state: LobbyFlowState, error?: string | null) => void;
  onRemoteTransforms?: (players: PlayerTransformPayload[]) => void;
  onConnectionState?: (state: ConnectionLifecycleState) => void;
}

function generatePlayerId(prefix = 'P'): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

const HEARTBEAT_INTERVAL_MS = 2000;
const DISCONNECT_TIMEOUT_MS = 7000;

/**
 * Unified, zero-manual-code multiplayer session manager.
 * Drives both Online (WebSocket matchmaking + automatic WebRTC SDP/ICE relay)
 * and Offline LAN (automatic native UDP broadcast discovery + local socket).
 *
 * Players NEVER type, copy, paste, or scan room codes, IP addresses, SDP tokens, or QR codes.
 */
export class MultiplayerSessionManager {
  readonly transportManager = new TransportManager();
  readonly onlineTransport: WebRTCOnlineTransport;
  readonly lanTransport: OfflineLanTransport;
  readonly authority = new HostAuthorityValidator();

  private role: SessionRole = 'none';
  private flowState: LobbyFlowState = 'idle';
  private room: RoomStateSnapshot | null = null;
  private discoveredRooms: RoomSummary[] = [];
  private localPlayerId = generatePlayerId();
  private localProfile: Omit<PlayerRegistration, 'connected'> | null = null;
  private hostPlayerId: string | null = null;
  private seq = 0;

  private lastSeenByPeer = new Map<string, number>();
  private lastSeqByPeer = new Map<string, number>();
  private peerToPlayerId = new Map<string, string>();
  private latestTransforms = new Map<string, PlayerTransformPayload>();
  private seenKillIds = new Set<string>();

  private rttMs: number | null = null;
  private lastReceivedAtMs: number | null = null;
  private errorMessage: string | null = null;

  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private snapshotTimer: ReturnType<typeof setInterval> | null = null;
  private countdownTimer: ReturnType<typeof setInterval> | null = null;
  private countdownSeconds: number | null = null;
  private listeners: SessionSnapshotListener;
  private unsubs: Array<() => void> = [];

  constructor(listeners: SessionSnapshotListener = {}, options?: { signalingUrl?: string }) {
    this.listeners = listeners;
    this.onlineTransport = new WebRTCOnlineTransport(options?.signalingUrl);
    this.lanTransport = new OfflineLanTransport(createPlatformNativeLanAdapter());

    this.transportManager.register(this.onlineTransport);
    this.transportManager.register(this.lanTransport);

    this.bindTransportListeners(this.onlineTransport);
    this.bindTransportListeners(this.lanTransport);
  }

  private bindTransportListeners(transport: WebRTCOnlineTransport | OfflineLanTransport): void {
    this.unsubs.push(
      transport.onMessage((raw, fromPeerId, channel) => {
        if (transport.mode !== this.transportManager.getActiveMode()) return;
        this.handleRawMessage(raw, fromPeerId, channel);
      }),
      transport.onStateChange((state, detail) => {
        if (transport.mode !== this.transportManager.getActiveMode()) return;
        this.listeners.onConnectionState?.(state);
        if (state === 'searching') this.setFlow('searching', detail ?? null);
        else if (state === 'room_found') this.setFlow('room_found', detail ?? null);
        else if (state === 'connecting') this.setFlow('connecting', detail ?? null);
        else if (state === 'reconnecting') this.setFlow('reconnecting', detail ?? null);
        else if (state === 'host_disconnected') {
          this.setFlow('host_disconnected', detail ?? 'The host closed the match.');
        } else if (state === 'connection_failed') {
          this.setFlow('connection_failed', detail ?? 'Connection failed.');
        }
      }),
      transport.onPeerOpen((peerId) => {
        if (transport.mode !== this.transportManager.getActiveMode()) return;
        this.lastSeenByPeer.set(peerId, Date.now());
        if (this.role === 'client') {
          this.sendJoinHandshakeIfClient();
        }
      }),
      transport.onPeerClose((peerId, reason) => {
        if (transport.mode !== this.transportManager.getActiveMode()) return;
        this.handlePeerClosed(peerId, reason);
      }),
      transport.onRoomsDiscovered((rooms) => {
        if (transport.mode !== this.transportManager.getActiveMode()) return;
        this.discoveredRooms = rooms;
        this.listeners.onRoomsDiscovered?.([...rooms]);
      }),
      transport.onRoomAssigned((info) => {
        if (transport.mode !== this.transportManager.getActiveMode()) return;
        this.hostPlayerId = info.hostPlayerId;
        this.role = info.isHost ? 'host' : 'client';
        if (info.isHost && this.localProfile) {
          this.room = {
            roomCode: info.roomId,
            transportMode: transport.mode,
            hostPlayerId: this.localPlayerId,
            minPlayers: MATCH_PLAYER_LIMITS.minPlayers,
            maxPlayers: info.maxPlayers,
            matchState: 'lobby',
            players: [{ ...this.localProfile, connected: true }],
            kittuTargetCount: MATCH_PLAYER_LIMITS.defaultKittuCount,
            kittusDefeated: 0,
          };
          this.setFlow('connected_lobby');
          this.emitRoom();
          this.startTimers();
        } else {
          this.room = {
            roomCode: info.roomId,
            transportMode: transport.mode,
            hostPlayerId: info.hostPlayerId,
            minPlayers: MATCH_PLAYER_LIMITS.minPlayers,
            maxPlayers: info.maxPlayers,
            matchState: 'lobby',
            players: [],
            kittuTargetCount: MATCH_PLAYER_LIMITS.defaultKittuCount,
            kittusDefeated: 0,
          };
          this.setFlow('synchronising', 'Connecting to host lobby...');
          this.startTimers();
        }
      }),
    );
  }

  getLocalPlayerId(): string {
    return this.localPlayerId;
  }

  getMode(): NetworkTransportMode {
    return this.transportManager.getActiveMode();
  }

  getRole(): SessionRole {
    return this.role;
  }

  getRoom(): RoomStateSnapshot | null {
    return this.room;
  }

  getDiscoveredRooms(): RoomSummary[] {
    return this.discoveredRooms;
  }

  getFlowState(): LobbyFlowState {
    return this.flowState;
  }

  getCountdownSeconds(): number | null {
    return this.countdownSeconds;
  }

  getDiagnostics(): SessionDiagnostics {
    return {
      role: this.role,
      mode: this.transportManager.getActiveMode(),
      flowState: this.flowState,
      roomId: this.room?.roomCode ?? '—',
      localPlayerId: this.localPlayerId,
      connectedPlayers: this.room?.players.filter((p) => p.connected).length ?? 0,
      rttMs: this.rttMs,
      lastReceivedAtMs: this.lastReceivedAtMs,
      transport: this.transportManager.getActive().getDiagnostics(),
      errorMessage: this.errorMessage,
    };
  }

  private setFlow(next: LobbyFlowState, error: string | null = null): void {
    this.flowState = next;
    this.errorMessage = error;
    this.listeners.onFlowUpdate?.(next, error);
  }

  private emitRoom(): void {
    this.listeners.onRoomUpdate?.(
      this.room ? { ...this.room, players: [...this.room.players] } : null,
    );
  }

  private nextSeq(): number {
    this.seq += 1;
    return this.seq;
  }

  private buildProfile(
    nickname: string,
    characterId: string,
    inputMode: 'desktop' | 'mobile',
  ): Omit<PlayerRegistration, 'connected'> {
    const profile = {
      playerId: this.localPlayerId,
      nickname: nickname.trim() || 'Player',
      characterId,
      inputMode,
      ready: true,
    };
    this.localProfile = profile;
    return profile;
  }

  async selectMode(
    mode: NetworkTransportMode,
    nickname: string,
    characterId: string,
    inputMode: 'desktop' | 'mobile',
  ): Promise<RoomSummary[]> {
    this.cleanupTimers();
    this.room = null;
    this.role = 'none';
    this.emitRoom();

    const adapter = await this.transportManager.switchMode(mode);
    const profile = this.buildProfile(nickname, characterId, inputMode);
    this.discoveredRooms = [];
    this.listeners.onRoomsDiscovered?.([]);

    try {
      await adapter.connect(profile);
      return await adapter.discoverRooms();
    } catch (err) {
      this.setFlow(
        'connection_failed',
        err instanceof Error ? err.message : 'Unable to connect to multiplayer service.',
      );
      return [];
    }
  }

  async refreshRooms(): Promise<RoomSummary[]> {
    const adapter = this.transportManager.getActive();
    try {
      const rooms = await adapter.discoverRooms();
      this.discoveredRooms = rooms;
      this.listeners.onRoomsDiscovered?.([...rooms]);
      return rooms;
    } catch (err) {
      this.setFlow(
        'connection_failed',
        err instanceof Error ? err.message : 'Failed to refresh available rooms.',
      );
      return [];
    }
  }

  async createRoom(
    nickname: string,
    characterId: string,
    inputMode: 'desktop' | 'mobile',
  ): Promise<void> {
    this.cleanupTimers();
    this.authority.reset();
    this.latestTransforms.clear();
    this.peerToPlayerId.clear();
    this.lastSeenByPeer.clear();
    this.lastSeqByPeer.clear();
    this.seenKillIds.clear();

    const profile = this.buildProfile(nickname, characterId, inputMode);
    const adapter = this.transportManager.getActive();
    try {
      await adapter.createRoom(profile);
    } catch (err) {
      this.setFlow(
        'connection_failed',
        err instanceof Error ? err.message : 'Unable to create match room.',
      );
    }
  }

  async joinDiscoveredRoom(
    room: RoomSummary,
    nickname: string,
    characterId: string,
    inputMode: 'desktop' | 'mobile',
  ): Promise<void> {
    this.cleanupTimers();
    const profile = this.buildProfile(nickname, characterId, inputMode);
    const adapter = this.transportManager.getActive();
    try {
      await adapter.joinRoom(room, profile);
    } catch (err) {
      this.setFlow(
        'connection_failed',
        err instanceof Error ? err.message : 'Unable to join selected room.',
      );
    }
  }

  async quickMatch(
    nickname: string,
    characterId: string,
    inputMode: 'desktop' | 'mobile',
  ): Promise<void> {
    this.cleanupTimers();
    this.authority.reset();
    this.latestTransforms.clear();
    this.seenKillIds.clear();

    const profile = this.buildProfile(nickname, characterId, inputMode);
    const adapter = this.transportManager.getActive();
    try {
      await adapter.quickMatch(profile);
    } catch (err) {
      this.setFlow(
        'connection_failed',
        err instanceof Error ? err.message : 'Matchmaking failed.',
      );
    }
  }

  toggleReady(): void {
    if (!this.room || !this.localProfile) return;
    const nextReady = !this.localProfile.ready;
    this.localProfile.ready = nextReady;

    if (this.role === 'host') {
      const self = this.room.players.find((p) => p.playerId === this.localPlayerId);
      if (self) self.ready = nextReady;
      this.broadcastRoomState();
      this.emitRoom();
    } else if (this.hostPlayerId) {
      const payload: ReadyTogglePayload = { playerId: this.localPlayerId, ready: nextReady };
      const env = createEnvelope('READY_TOGGLE', this.localPlayerId, this.room.roomCode, this.nextSeq(), payload);
      this.transportManager.getActive().sendToPeer(this.hostPlayerId, JSON.stringify(env), 'reliable');
    }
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
      const payload: CharacterSelectedPayload = { playerId: this.localPlayerId, characterId };
      const env = createEnvelope(
        'CHARACTER_SELECTED',
        this.localPlayerId,
        this.room.roomCode,
        this.nextSeq(),
        payload,
      );
      this.transportManager.getActive().sendToPeer(this.hostPlayerId, JSON.stringify(env), 'reliable');
    }
  }

  cancelMatchmaking(): void {
    this.cleanupTimers();
    if (this.transportManager.getActiveMode() === 'online') {
      this.onlineTransport.cancelMatchmaking();
    }
    this.role = 'none';
    this.room = null;
    this.countdownSeconds = null;
    this.setFlow('idle', null);
    this.emitRoom();
  }

  startMatchWithCountdown(seconds = 3): { started: boolean; reason?: string } {
    if (this.role !== 'host' || !this.room) {
      return { started: false, reason: 'Only the host can start the match.' };
    }
    const check = this.authority.canStartMatch(this.room);
    if (!check.allowed) {
      return { started: false, reason: check.reason };
    }
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
    this.countdownSeconds = Math.max(1, Math.floor(seconds));
    this.broadcastReliable('MATCH_STARTING', { secondsLeft: this.countdownSeconds });
    this.setFlow('match_starting', `Match starting in ${this.countdownSeconds}…`);

    this.countdownTimer = setInterval(() => {
      if (this.countdownSeconds === null) return;
      this.countdownSeconds -= 1;
      if (this.countdownSeconds <= 0) {
        if (this.countdownTimer) {
          clearInterval(this.countdownTimer);
          this.countdownTimer = null;
        }
        this.countdownSeconds = null;
        this.startMatch();
      } else {
        this.broadcastReliable('MATCH_STARTING', { secondsLeft: this.countdownSeconds });
        this.setFlow('match_starting', `Match starting in ${this.countdownSeconds}…`);
      }
    }, 1000);

    return { started: true };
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
    if (this.transportManager.getActiveMode() === 'online') {
      this.onlineTransport.setMatchStatus('active');
    }
    this.broadcastReliable('MATCH_STARTED', { startedAt: Date.now() });
    this.broadcastRoomState();
    this.setFlow('in_match');
    this.emitRoom();
    return { started: true };
  }

  endMatch(): void {
    if (this.role !== 'host' || !this.room) return;
    this.room.matchState = 'completed';
    const winnerPlayerIds = this.authority.getWinnerPlayerIds(this.room.players);
    this.room.winnerPlayerIds = winnerPlayerIds;
    this.broadcastReliable<MatchEndedPayload>('MATCH_ENDED', {
      winnerPlayerIds,
      totalDefeated: this.room.kittusDefeated,
      endedAt: Date.now(),
    });
    this.broadcastRoomState();
    this.setFlow('match_ended');
    this.emitRoom();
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
    this.transportManager.getActive().sendToPeer(this.hostPlayerId, JSON.stringify(env), 'reliable');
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
      this.transportManager.getActive().sendToPeer(this.hostPlayerId, JSON.stringify(env), 'state');
    }
  }

  private broadcastReliable<T>(type: NetworkEnvelope['type'], payload: T): void {
    if (!this.room) return;
    const env = createEnvelope(type, this.localPlayerId, this.room.roomCode, this.nextSeq(), payload);
    this.transportManager.getActive().broadcast(JSON.stringify(env), 'reliable');
  }

  private broadcastRoomState(): void {
    if (!this.room) return;
    this.broadcastReliable('ROOM_STATE', this.room);
  }

  private handleRawMessage(raw: string, fromPeerId: string, _channel: TransportChannel): void {
    const active = this.transportManager.getActive();
    const parsed = parseEnvelope(raw);
    if (!parsed.ok) {
      active.recordInvalidMessage();
      return;
    }

    const env = parsed.envelope;

    // Basic duplicate/stale sequence guard for unreliable state packets
    if (env.type === 'PLAYER_TRANSFORM' || env.type === 'WORLD_SNAPSHOT') {
      const prevSeq = this.lastSeqByPeer.get(`${fromPeerId}:${env.type}`) ?? -1;
      if (env.seq <= prevSeq) return;
      this.lastSeqByPeer.set(`${fromPeerId}:${env.type}`, env.seq);
    }

    this.lastReceivedAtMs = Date.now();
    this.lastSeenByPeer.set(fromPeerId, this.lastReceivedAtMs);

    if (env.type === 'HEARTBEAT') {
      const hb = env.payload as HeartbeatPayload;
      const ack = createEnvelope('HEARTBEAT_ACK', this.localPlayerId, env.roomCode, this.nextSeq(), hb);
      active.sendToPeer(fromPeerId, JSON.stringify(ack), 'reliable');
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
    const active = this.transportManager.getActive();

    if (env.type === 'JOIN_REQUEST') {
      const req = env.payload as JoinRequestPayload;
      if (this.room.players.length >= this.room.maxPlayers) {
        const rej = createEnvelope<JoinRejectedPayload>(
          'JOIN_REJECTED',
          this.localPlayerId,
          this.room.roomCode,
          this.nextSeq(),
          { reason: `Room is full (maximum ${this.room.maxPlayers} players).` },
        );
        active.sendToPeer(fromPeerId, JSON.stringify(rej), 'reliable');
        return;
      }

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

    if (env.type === 'READY_TOGGLE') {
      const tog = env.payload as ReadyTogglePayload;
      const target = this.room.players.find((p) => p.playerId === tog.playerId);
      if (target && tog.playerId === env.senderId) {
        target.ready = Boolean(tog.ready);
        this.broadcastRoomState();
        this.emitRoom();
      }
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
      if (this.room.matchState === 'active') this.setFlow('in_match');
      else if (this.room.matchState === 'completed') this.setFlow('match_ended');
      else this.setFlow('connected_lobby');
      this.emitRoom();
      return;
    }

    if (env.type === 'JOIN_REJECTED') {
      const rej = env.payload as JoinRejectedPayload;
      this.setFlow(rej.reason.toLowerCase().includes('full') ? 'room_full' : 'error', rej.reason);
      return;
    }

    if (env.type === 'MATCH_STARTING') {
      const payload = env.payload as { secondsLeft?: number } | undefined;
      const secs = typeof payload?.secondsLeft === 'number' ? payload.secondsLeft : 3;
      this.countdownSeconds = secs;
      this.setFlow('match_starting', `Match starting in ${secs}…`);
      return;
    }

    if (env.type === 'MATCH_STARTED') {
      this.countdownSeconds = null;
      if (this.room) {
        this.room.matchState = 'active';
        this.emitRoom();
      }
      this.setFlow('in_match');
      return;
    }

    if (env.type === 'MATCH_ENDED') {
      if (this.room) {
        const end = env.payload as MatchEndedPayload;
        this.room.matchState = 'completed';
        this.room.winnerPlayerIds = end.winnerPlayerIds;
        this.emitRoom();
      }
      this.setFlow('match_ended');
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
      const pid = this.peerToPlayerId.get(peerId) ?? peerId;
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
    this.cleanupTimers();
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
      this.transportManager.getActive().broadcast(JSON.stringify(hb), 'reliable');

      if (this.role === 'client' && this.flowState === 'synchronising') {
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
        this.transportManager.getActive().broadcast(JSON.stringify(env), 'state');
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
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
  }

  async leave(): Promise<void> {
    if (this.role === 'host' && this.room) {
      this.broadcastReliable('HOST_DISCONNECTED', { reason: 'Host ended session.' });
    }
    this.cleanupTimers();
    await this.transportManager.getActive().disconnectAll('Session ended.');
    this.role = 'none';
    this.room = null;
    this.latestTransforms.clear();
    this.setFlow('idle');
    this.emitRoom();
  }

  dispose(): void {
    this.cleanupTimers();
    for (const u of this.unsubs) u();
    this.unsubs = [];
    void this.onlineTransport.disconnectAll('Disposed.');
    void this.lanTransport.disconnectAll('Disposed.');
    this.lanTransport.dispose();
  }
}
