import {
  type ConnectionLifecycleState,
  type PlayerRegistration,
  type RoomSummary,
} from './MultiplayerTypes';
import {
  type PeerDiagnostics,
  type TransportChannel,
  type TransportDiagnostics,
  type UnifiedTransportAdapter,
} from './TransportManager';

interface ManagedPeer {
  peerId: string;
  pc: RTCPeerConnection;
  reliableChannel: RTCDataChannel | null;
  stateChannel: RTCDataChannel | null;
  pendingIce: RTCIceCandidateInit[];
  remoteDescSet: boolean;
  offering: boolean;
  iceRestarted: boolean;
  selectedCandidateType: string;
  usingTurnRelay: boolean;
}

interface SignallingServerMessage {
  type: string;
  playerId?: string;
  iceServers?: RTCIceServer[];
  rooms?: RoomSummary[];
  roomId?: string;
  hostPlayerId?: string;
  isHost?: boolean;
  playerCount?: number;
  maxPlayers?: number;
  peerId?: string;
  fromId?: string;
  signal?: {
    kind: 'offer' | 'answer' | 'ice';
    sdp?: string;
    candidate?: RTCIceCandidateInit;
  };
  code?: string;
  message?: string;
  reason?: string;
}

function getDefaultSignalingUrl(): string {
  if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SIGNALING_URL) {
    return String(import.meta.env.VITE_SIGNALING_URL);
  }
  if (typeof window !== 'undefined' && window.location) {
    const isLocalhost =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (isLocalhost) {
      return `ws://${window.location.hostname}:8787`;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/api/ws`;
  }
  return 'ws://localhost:8787';
}

/**
 * Automatic online multiplayer transport.
 * Uses WebSocket signalling + matchmaking server for automatic room discovery,
 * automatic WebRTC offer/answer/ICE trickling, and configurable STUN/TURN.
 * Players NEVER see or exchange SDP, ICE, IPs, ports, or room codes.
 */
export class WebRTCOnlineTransport implements UnifiedTransportAdapter {
  readonly mode = 'online' as const;

  private wsUrl: string;
  private ws: WebSocket | null = null;
  private state: ConnectionLifecycleState = 'disconnected';
  private serverStatus: 'offline' | 'connecting' | 'online' | 'error' = 'offline';
  private iceServers: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];

  private localPlayerId: string | null = null;
  private currentRoomId: string | null = null;
  private isHost = false;
  private peers = new Map<string, ManagedPeer>();

  private stateHandlers = new Set<(state: ConnectionLifecycleState, detail?: string | null) => void>();
  private messageHandlers = new Set<(raw: string, fromPeerId: string, channel: TransportChannel) => void>();
  private peerOpenHandlers = new Set<(peerId: string) => void>();
  private peerCloseHandlers = new Set<(peerId: string, reason: string) => void>();
  private roomsHandlers = new Set<(rooms: RoomSummary[]) => void>();
  private roomAssignedHandlers = new Set<
    (info: {
      roomId: string;
      hostPlayerId: string;
      isHost: boolean;
      playerCount: number;
      maxPlayers: number;
    }) => void
  >();

  private messagesSent = 0;
  private messagesReceived = 0;
  private invalidMessagesDropped = 0;
  private lastDisconnectReason: string | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private statsTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  private manualDisconnect = false;
  private lastProfile: Omit<PlayerRegistration, 'connected'> | null = null;
  private pendingOutboundSignals: Array<Record<string, unknown>> = [];
  private pendingQuickMatchResolve: ((res: { roomId: string; isHost: boolean }) => void) | null = null;
  private pendingCreateResolve: ((res: { roomId: string }) => void) | null = null;

  constructor(wsUrl?: string) {
    this.wsUrl = wsUrl || getDefaultSignalingUrl();
  }

  getSignalingUrl(): string {
    return this.wsUrl;
  }

  isAvailable(): boolean {
    return typeof WebSocket !== 'undefined' && typeof RTCPeerConnection !== 'undefined';
  }

  getState(): ConnectionLifecycleState {
    return this.state;
  }

  private setState(next: ConnectionLifecycleState, detail: string | null = null): void {
    this.state = next;
    for (const h of this.stateHandlers) h(next, detail);
  }

  onStateChange(handler: (state: ConnectionLifecycleState, detail?: string | null) => void): () => void {
    this.stateHandlers.add(handler);
    return () => this.stateHandlers.delete(handler);
  }

  onMessage(handler: (raw: string, fromPeerId: string, channel: TransportChannel) => void): () => void {
    this.messageHandlers.add(handler);
    return () => this.messageHandlers.delete(handler);
  }

  onPeerOpen(handler: (peerId: string) => void): () => void {
    this.peerOpenHandlers.add(handler);
    return () => this.peerOpenHandlers.delete(handler);
  }

  onPeerClose(handler: (peerId: string, reason: string) => void): () => void {
    this.peerCloseHandlers.add(handler);
    return () => this.peerCloseHandlers.delete(handler);
  }

  onRoomsDiscovered(handler: (rooms: RoomSummary[]) => void): () => void {
    this.roomsHandlers.add(handler);
    return () => this.roomsHandlers.delete(handler);
  }

  onRoomAssigned(
    handler: (info: {
      roomId: string;
      hostPlayerId: string;
      isHost: boolean;
      playerCount: number;
      maxPlayers: number;
    }) => void,
  ): () => void {
    this.roomAssignedHandlers.add(handler);
    return () => this.roomAssignedHandlers.delete(handler);
  }

  recordInvalidMessage(): void {
    this.invalidMessagesDropped += 1;
  }

  getDiagnostics(): TransportDiagnostics {
    const peerList: PeerDiagnostics[] = [];
    for (const p of this.peers.values()) {
      peerList.push({
        peerId: p.peerId,
        connectionState: p.pc.connectionState,
        iceConnectionState: p.pc.iceConnectionState,
        selectedCandidateType: p.selectedCandidateType,
        usingTurnRelay: p.usingTurnRelay,
        reliableChannelState: p.reliableChannel?.readyState ?? 'none',
        stateChannelState: p.stateChannel?.readyState ?? 'none',
      });
    }
    return {
      mode: this.mode,
      state: this.state,
      available: this.isAvailable(),
      serverStatus: this.serverStatus,
      messagesSent: this.messagesSent,
      messagesReceived: this.messagesReceived,
      invalidMessagesDropped: this.invalidMessagesDropped,
      peers: peerList,
      lastDisconnectReason: this.lastDisconnectReason,
    };
  }

  private sendWs(payload: Record<string, unknown>): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('Online matchmaking server is not connected.');
    }
    this.ws.send(JSON.stringify(payload));
  }

  private sendSignalQueued(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
      return;
    }
    if (this.pendingOutboundSignals.length < 64) {
      this.pendingOutboundSignals.push(payload);
    }
  }

  private flushOutboundSignals(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const queued = this.pendingOutboundSignals.splice(0, this.pendingOutboundSignals.length);
    for (const payload of queued) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  async connect(profile: Omit<PlayerRegistration, 'connected'>): Promise<void> {
    if (!this.isAvailable()) {
      this.serverStatus = 'error';
      this.setState('connection_failed', 'WebSocket or WebRTC is unavailable in this environment.');
      throw new Error('Online multiplayer requires WebSocket and WebRTC support.');
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.localPlayerId === profile.playerId) {
      return;
    }

    this.manualDisconnect = false;
    this.lastProfile = profile;
    this.serverStatus = 'connecting';
    this.setState('searching', 'Connecting to online matchmaking service...');
    this.localPlayerId = profile.playerId;

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;

      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.serverStatus = 'error';
          this.setState('connection_failed', 'Online matchmaking server timed out.');
          try {
            ws.close();
          } catch {
            // Ignore
          }
          reject(new Error('Could not reach the online matchmaking server.'));
        }
      }, 6000);

      ws.onopen = () => {
        this.reconnectAttempts = 0;
        ws.send(
          JSON.stringify({
            type: 'REGISTER',
            playerId: profile.playerId,
            nickname: profile.nickname,
            characterId: profile.characterId,
            inputMode: profile.inputMode,
            platform: 'browser',
            resumeRoomId: this.currentRoomId ?? undefined,
          }),
        );
      };

      ws.onmessage = (ev) => {
        if (typeof ev.data !== 'string') return;
        let msg: SignallingServerMessage;
        try {
          msg = JSON.parse(ev.data) as SignallingServerMessage;
        } catch {
          this.invalidMessagesDropped += 1;
          return;
        }

        if (msg.type === 'REGISTERED' && !settled) {
          settled = true;
          clearTimeout(timeout);
          this.serverStatus = 'online';
          if (Array.isArray(msg.iceServers) && msg.iceServers.length > 0) {
            this.iceServers = msg.iceServers;
          }
          if (Array.isArray(msg.rooms)) {
            for (const h of this.roomsHandlers) h(msg.rooms);
          }
          this.startPing();
          this.flushOutboundSignals();
          this.setState(this.peers.size > 0 ? 'connected' : 'disconnected', null);
          resolve();
          return;
        }

        this.handleSignallingMessage(msg);
      };

      ws.onerror = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          this.serverStatus = 'error';
          this.setState('connection_failed', 'Unable to connect to online matchmaking server.');
          reject(new Error('Online matchmaking server is offline or unreachable.'));
        }
      };

      ws.onclose = () => {
        this.stopPing();
        this.serverStatus = 'offline';
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          this.setState('connection_failed', 'Online matchmaking server connection closed.');
          reject(new Error('Online matchmaking server closed the connection.'));
          return;
        }
        // Safe auto-reconnect for Vercel Hobby's 300s (5-min) WebSocket limit.
        // Keep active WebRTC P2P DataChannels open during signalling rotation!
        if (!this.manualDisconnect && this.lastProfile) {
          this.scheduleReconnect();
        }
      };
    });
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer || this.manualDisconnect || !this.lastProfile) return;
    if (this.reconnectAttempts >= 6) {
      this.setState('connection_failed', 'Lost connection to online matchmaking server.');
      return;
    }
    this.reconnectAttempts += 1;
    const baseDelay = Math.min(1000 * 2 ** (this.reconnectAttempts - 1), 10_000);
    const jitter = Math.floor(Math.random() * 400);
    this.setState('reconnecting', 'Refreshing signalling connection…');
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.manualDisconnect && this.lastProfile) {
        void this.connect(this.lastProfile).catch(() => {
          this.scheduleReconnect();
        });
      }
    }, baseDelay + jitter);
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'PING' }));
      }
    }, 15000);

    this.statsTimer = setInterval(() => {
      void this.refreshPeerIceStats();
    }, 2500);
  }

  private stopPing(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.statsTimer) {
      clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
  }

  private async refreshPeerIceStats(): Promise<void> {
    for (const peer of this.peers.values()) {
      if (peer.pc.connectionState !== 'connected' || typeof peer.pc.getStats !== 'function') {
        continue;
      }
      try {
        const stats = await peer.pc.getStats();
        let selectedLocalId: string | null = null;
        stats.forEach((report) => {
          if (report.type === 'candidate-pair' && report.state === 'succeeded' && report.nominated) {
            selectedLocalId = report.localCandidateId ?? null;
          }
        });
        if (selectedLocalId) {
          stats.forEach((report) => {
            if (report.id === selectedLocalId && report.type === 'local-candidate') {
              const candType = typeof report.candidateType === 'string' ? report.candidateType : 'unknown';
              peer.selectedCandidateType = candType;
              peer.usingTurnRelay = candType === 'relay';
            }
          });
        }
      } catch {
        // Ignore transient getStats errors
      }
    }
  }

  async discoverRooms(): Promise<RoomSummary[]> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return [];
    }
    return new Promise<RoomSummary[]>((resolve) => {
      const timeout = setTimeout(() => {
        unsub();
        resolve([]);
      }, 3500);
      const unsub = this.onRoomsDiscovered((rooms) => {
        clearTimeout(timeout);
        unsub();
        resolve(rooms);
      });
      this.sendWs({ type: 'LIST_ROOMS' });
    });
  }

  async createRoom(profile: Omit<PlayerRegistration, 'connected'>): Promise<{ roomId: string }> {
    await this.connect(profile);
    this.setState('connecting', 'Creating online match room...');
    return new Promise<{ roomId: string }>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingCreateResolve = null;
        reject(new Error('Timed out creating online room.'));
      }, 6000);
      this.pendingCreateResolve = (res) => {
        clearTimeout(timer);
        resolve(res);
      };
      this.sendWs({ type: 'CREATE_ROOM' });
    });
  }

  async joinRoom(room: RoomSummary, profile: Omit<PlayerRegistration, 'connected'>): Promise<void> {
    await this.connect(profile);
    this.setState('connecting', 'Joining match...');
    this.sendWs({ type: 'JOIN_ROOM', roomId: room.roomId });
  }

  async quickMatch(
    profile: Omit<PlayerRegistration, 'connected'>,
  ): Promise<{ roomId: string; isHost: boolean }> {
    await this.connect(profile);
    this.setState('searching', 'Finding an open match...');
    return new Promise<{ roomId: string; isHost: boolean }>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingQuickMatchResolve = null;
        reject(new Error('Timed out waiting for matchmaking.'));
      }, 7000);
      this.pendingQuickMatchResolve = (res) => {
        clearTimeout(timer);
        resolve(res);
      };
      this.sendWs({ type: 'FIND_MATCH' });
    });
  }

  private handleSignallingMessage(msg: SignallingServerMessage): void {
    if (msg.type === 'ROOM_LIST' && Array.isArray(msg.rooms)) {
      for (const h of this.roomsHandlers) h(msg.rooms);
      return;
    }

    if (msg.type === 'ROOM_ASSIGNED' && msg.roomId && msg.hostPlayerId) {
      this.currentRoomId = msg.roomId;
      this.isHost = Boolean(msg.isHost);
      const info = {
        roomId: msg.roomId,
        hostPlayerId: msg.hostPlayerId,
        isHost: this.isHost,
        playerCount: msg.playerCount ?? 1,
        maxPlayers: msg.maxPlayers ?? 10,
      };
      this.pendingCreateResolve?.({ roomId: info.roomId });
      this.pendingCreateResolve = null;
      this.pendingQuickMatchResolve?.({ roomId: info.roomId, isHost: info.isHost });
      this.pendingQuickMatchResolve = null;

      for (const h of this.roomAssignedHandlers) h(info);

      if (this.isHost) {
        this.setState('connected', 'Online room ready. Waiting for players...');
      } else {
        this.setState('connecting', 'Negotiating direct connection with host...');
      }
      return;
    }

    // Host automatically sends a WebRTC offer whenever a new peer joins
    if (msg.type === 'PEER_JOINED' && msg.peerId && this.isHost) {
      void this.initiateOfferToPeer(msg.peerId);
      return;
    }

    if (msg.type === 'PEER_LEFT' && msg.peerId) {
      this.closePeer(msg.peerId, 'Peer left the room.');
      return;
    }

    if (msg.type === 'HOST_DISCONNECTED') {
      this.setState('host_disconnected', msg.reason ?? 'The host closed the match.');
      this.closeAllPeers('Host disconnected.');
      return;
    }

    if (msg.type === 'SIGNAL' && msg.fromId && msg.signal) {
      void this.handleIncomingSignal(msg.fromId, msg.signal);
      return;
    }

    if (msg.type === 'ERROR') {
      this.setState('connection_failed', msg.message ?? 'Matchmaking error.');
    }
  }

  private getOrCreatePeer(peerId: string): ManagedPeer {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    const managed: ManagedPeer = {
      peerId,
      pc,
      reliableChannel: null,
      stateChannel: null,
      pendingIce: [],
      remoteDescSet: false,
      offering: false,
      iceRestarted: false,
      selectedCandidateType: 'unknown',
      usingTurnRelay: false,
    };
    this.peers.set(peerId, managed);

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendSignalQueued({
          type: 'SIGNAL',
          targetId: peerId,
          signal: { kind: 'ice', candidate: ev.candidate.toJSON() },
        });
      }
    };

    pc.oniceconnectionstatechange = () => {
      const ics = pc.iceConnectionState;
      if (ics === 'connected' || ics === 'completed') {
        managed.iceRestarted = false;
        this.setState('connected');
      } else if (ics === 'failed' && this.isHost && !managed.iceRestarted) {
        managed.iceRestarted = true;
        void this.restartIceForPeer(peerId);
      }
    };

    pc.ondatachannel = (ev) => {
      if (ev.channel.label === 'bb-state') {
        this.wireChannel(managed, ev.channel, 'state');
      } else {
        this.wireChannel(managed, ev.channel, 'reliable');
      }
    };

    pc.onconnectionstatechange = () => {
      const cs = pc.connectionState;
      if (cs === 'connected') {
        this.setState('connected');
      } else if (cs === 'disconnected') {
        this.setState('reconnecting', `Connection unstable with ${peerId}`);
      } else if (cs === 'failed' || cs === 'closed') {
        this.closePeer(peerId, `Peer ${peerId} state: ${cs}`);
      }
    };

    return managed;
  }

  private wireChannel(peer: ManagedPeer, dc: RTCDataChannel, kind: TransportChannel): void {
    if (kind === 'reliable') peer.reliableChannel = dc;
    else peer.stateChannel = dc;

    dc.onopen = () => {
      if (kind === 'reliable') {
        this.setState('connected');
        for (const h of this.peerOpenHandlers) h(peer.peerId);
      }
    };

    dc.onmessage = (ev) => {
      if (typeof ev.data !== 'string') return;
      this.messagesReceived += 1;
      for (const h of this.messageHandlers) h(ev.data, peer.peerId, kind);
    };

    dc.onclose = () => {
      this.lastDisconnectReason = `Channel (${kind}) closed for ${peer.peerId}`;
    };
  }

  private async restartIceForPeer(peerId: string): Promise<void> {
    const peer = this.peers.get(peerId);
    if (!peer || peer.offering) return;
    peer.offering = true;
    try {
      const offer = await peer.pc.createOffer({ iceRestart: true });
      await peer.pc.setLocalDescription(offer);
      this.sendSignalQueued({
        type: 'SIGNAL',
        targetId: peerId,
        signal: { kind: 'offer', sdp: peer.pc.localDescription?.sdp ?? '' },
      });
    } catch (err) {
      this.lastDisconnectReason = `ICE restart failed for ${peerId}: ${err instanceof Error ? err.message : String(err)}`;
    } finally {
      peer.offering = false;
    }
  }

  private async initiateOfferToPeer(peerId: string): Promise<void> {
    const peer = this.getOrCreatePeer(peerId);
    if (peer.offering || peer.pc.connectionState === 'connected') return;
    peer.offering = true;
    try {
      const reliable = peer.pc.createDataChannel('bb-reliable', { ordered: true });
      const stateCh = peer.pc.createDataChannel('bb-state', { ordered: false, maxRetransmits: 0 });
      this.wireChannel(peer, reliable, 'reliable');
      this.wireChannel(peer, stateCh, 'state');

      const offer = await peer.pc.createOffer();
      await peer.pc.setLocalDescription(offer);
      this.sendSignalQueued({
        type: 'SIGNAL',
        targetId: peerId,
        signal: { kind: 'offer', sdp: peer.pc.localDescription?.sdp ?? '' },
      });
    } catch (err) {
      const reason = `Offer negotiation failed for ${peerId}: ${err instanceof Error ? err.message : String(err)}`;
      this.lastDisconnectReason = reason;
      this.setState('connection_failed', reason);
    } finally {
      peer.offering = false;
    }
  }

  private async handleIncomingSignal(
    fromId: string,
    signal: NonNullable<SignallingServerMessage['signal']>,
  ): Promise<void> {
    const peer = this.getOrCreatePeer(fromId);

    try {
      if (signal.kind === 'offer' && signal.sdp) {
        if (peer.pc.signalingState !== 'stable' && peer.pc.signalingState !== 'have-remote-offer') {
          return;
        }
        await peer.pc.setRemoteDescription({ type: 'offer', sdp: signal.sdp });
        peer.remoteDescSet = true;
        await this.flushPendingIce(peer);

        const answer = await peer.pc.createAnswer();
        await peer.pc.setLocalDescription(answer);
        this.sendSignalQueued({
          type: 'SIGNAL',
          targetId: fromId,
          signal: { kind: 'answer', sdp: peer.pc.localDescription?.sdp ?? '' },
        });
        return;
      }

      if (signal.kind === 'answer' && signal.sdp) {
        if (peer.pc.signalingState !== 'have-local-offer') {
          return;
        }
        await peer.pc.setRemoteDescription({ type: 'answer', sdp: signal.sdp });
        peer.remoteDescSet = true;
        await this.flushPendingIce(peer);
        return;
      }

      if (signal.kind === 'ice' && signal.candidate) {
        if (peer.remoteDescSet) {
          try {
            await peer.pc.addIceCandidate(signal.candidate);
          } catch {
            // Ignore stale ICE candidate
          }
        } else {
          peer.pendingIce.push(signal.candidate);
        }
      }
    } catch (err) {
      const reason = `WebRTC signalling failed for ${fromId}: ${err instanceof Error ? err.message : String(err)}`;
      this.lastDisconnectReason = reason;
      this.setState('connection_failed', reason);
    }
  }

  private async flushPendingIce(peer: ManagedPeer): Promise<void> {
    const queued = peer.pendingIce.splice(0, peer.pendingIce.length);
    for (const cand of queued) {
      try {
        await peer.pc.addIceCandidate(cand);
      } catch {
        // Ignore stale ICE candidate
      }
    }
  }

  private closePeer(peerId: string, reason: string): void {
    const peer = this.peers.get(peerId);
    if (!peer) return;
    this.lastDisconnectReason = reason;
    try {
      peer.reliableChannel?.close();
      peer.stateChannel?.close();
      peer.pc.close();
    } catch {
      // Ignore
    }
    this.peers.delete(peerId);
    for (const h of this.peerCloseHandlers) h(peerId, reason);
  }

  private closeAllPeers(reason: string): void {
    for (const peerId of Array.from(this.peers.keys())) {
      this.closePeer(peerId, reason);
    }
  }

  setMatchStatus(status: 'lobby' | 'active'): void {
    if (this.isHost && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'SET_ROOM_STATUS', status }));
    }
  }

  cancelMatchmaking(): void {
    this.pendingQuickMatchResolve = null;
    this.pendingCreateResolve = null;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ type: 'CANCEL_MATCH' }));
      } catch {
        // Ignore
      }
    }
    this.closeAllPeers('Matchmaking cancelled.');
    this.currentRoomId = null;
    this.isHost = false;
    this.setState('disconnected', null);
  }

  sendToPeer(peerId: string, raw: string, channel: TransportChannel = 'reliable'): boolean {
    const peer = this.peers.get(peerId);
    if (!peer) return false;
    const dc = channel === 'state' ? peer.stateChannel : peer.reliableChannel;
    if (!dc || dc.readyState !== 'open') return false;
    dc.send(raw);
    this.messagesSent += 1;
    return true;
  }

  broadcast(raw: string, channel: TransportChannel = 'reliable'): void {
    for (const peerId of this.peers.keys()) {
      this.sendToPeer(peerId, raw, channel);
    }
  }

  async disconnectAll(reason = 'Disconnected by user.'): Promise<void> {
    this.manualDisconnect = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.reconnectAttempts = 0;
    this.stopPing();
    this.lastDisconnectReason = reason;
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.currentRoomId) {
      try {
        this.ws.send(JSON.stringify({ type: 'LEAVE_ROOM' }));
      } catch {
        // Ignore
      }
    }
    this.closeAllPeers(reason);
    this.currentRoomId = null;
    this.isHost = false;
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    this.serverStatus = 'offline';
    this.setState('disconnected');
  }
}
