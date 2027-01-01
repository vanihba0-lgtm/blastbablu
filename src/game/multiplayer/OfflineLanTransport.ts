import {
  type ConnectionLifecycleState,
  type PlayerRegistration,
  type RoomSummary,
} from './MultiplayerTypes';
import {
  type DiscoveredLanRoom,
  type NativeLanTransportAdapter,
  UnavailableNativeLanAdapter,
} from './NativeLanTransport';
import {
  type TransportChannel,
  type TransportDiagnostics,
  type UnifiedTransportAdapter,
} from './TransportManager';

const LAN_DEFAULT_PORT = 47778;
const ROOM_EXPIRATION_MS = 10_000;

/**
 * Unified Offline LAN Transport.
 * Wraps the platform-native LAN discovery & socket bridge (Android Capacitor plugin
 * or Windows Tauri 2 Rust commands).
 *
 * ZERO manual connection-code sharing: discovers rooms automatically via UDP broadcast.
 * In pure browsers (where raw UDP/TCP sockets are restricted by the browser sandbox),
 * this adapter honestly reports `isAvailable() === false` instead of faking rooms.
 */
export class OfflineLanTransport implements UnifiedTransportAdapter {
  readonly mode = 'offline_local' as const;

  private native: NativeLanTransportAdapter;
  private state: ConnectionLifecycleState = 'disconnected';
  private discovered = new Map<string, RoomSummary>();
  private messagesSent = 0;
  private messagesReceived = 0;
  private invalidMessagesDropped = 0;
  private lastDisconnectReason: string | null = null;
  private unsubNative: (() => void) | null = null;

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

  constructor(nativeAdapter?: NativeLanTransportAdapter) {
    this.native = nativeAdapter ?? new UnavailableNativeLanAdapter();
    this.unsubNative = this.native.onRawMessage((data, fromAddress) => {
      this.messagesReceived += 1;
      for (const h of this.messageHandlers) h(data, fromAddress, 'reliable');
    });
  }

  isAvailable(): boolean {
    return this.native.isAvailable;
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
    return {
      mode: this.mode,
      state: this.state,
      available: this.native.isAvailable,
      messagesSent: this.messagesSent,
      messagesReceived: this.messagesReceived,
      invalidMessagesDropped: this.invalidMessagesDropped,
      peers: [],
      lastDisconnectReason: this.lastDisconnectReason,
    };
  }

  async connect(): Promise<void> {
    if (!this.native.isAvailable) {
      this.setState(
        'connection_failed',
        'Automatic LAN discovery requires the installed Android APK or Windows app. Pure browsers cannot open raw UDP/TCP discovery sockets.',
      );
      return;
    }
    this.setState('searching', 'Scanning local Wi-Fi / hotspot for rooms...');
  }

  async discoverRooms(): Promise<RoomSummary[]> {
    if (!this.native.isAvailable) {
      for (const h of this.roomsHandlers) h([]);
      return [];
    }

    this.setState('searching', 'Searching local network...');
    const found = await this.native.discoverRooms(2500);
    const now = Date.now();

    // Deduplicate & expire stale rooms
    for (const [id, existing] of this.discovered.entries()) {
      if (now - existing.discoveredAtMs > ROOM_EXPIRATION_MS) {
        this.discovered.delete(id);
      }
    }

    for (const room of found) {
      this.discovered.set(room.roomCode, {
        roomId: room.roomCode,
        hostPlayerId: room.roomCode,
        hostNickname: room.hostNickname,
        playerCount: room.playerCount,
        maxPlayers: room.maxPlayers,
        transportMode: 'offline_local',
        platform: room.platform,
        status: 'lobby',
        hostAddress: room.hostAddress,
        port: room.port,
        discoveredAtMs: room.discoveredAtMs || now,
      });
    }

    const list = Array.from(this.discovered.values());
    if (list.length > 0) {
      this.setState('room_found', `Found ${list.length} local room(s).`);
    } else {
      this.setState('disconnected', 'No local rooms found yet.');
    }
    for (const h of this.roomsHandlers) h(list);
    return list;
  }

  async createRoom(profile: Omit<PlayerRegistration, 'connected'>): Promise<{ roomId: string }> {
    if (!this.native.isAvailable) {
      throw new Error(
        'Automatic LAN hosting requires the installed Android APK or Windows app.',
      );
    }
    const roomId = `lan_${profile.playerId}_${Date.now().toString(36)}`;
    await this.native.startAdvertisingRoom({
      roomCode: roomId,
      hostNickname: profile.nickname,
      port: LAN_DEFAULT_PORT,
      playerCount: 1,
      maxPlayers: 10,
    });
    for (const h of this.roomAssignedHandlers) {
      h({
        roomId,
        hostPlayerId: profile.playerId,
        isHost: true,
        playerCount: 1,
        maxPlayers: 12,
      });
    }
    this.setState('connected', 'Advertising room on local Wi-Fi / hotspot...');
    return { roomId };
  }

  async joinRoom(room: RoomSummary): Promise<void> {
    if (!this.native.isAvailable) {
      throw new Error('Automatic LAN joining requires the installed Android APK or Windows app.');
    }
    this.setState('connecting', `Connecting to ${room.hostNickname}'s room...`);
    const target: DiscoveredLanRoom = {
      roomCode: room.roomId,
      hostNickname: room.hostNickname,
      hostAddress: room.hostAddress ?? '',
      port: room.port ?? LAN_DEFAULT_PORT,
      playerCount: room.playerCount,
      maxPlayers: room.maxPlayers,
      platform: room.platform === 'windows' ? 'windows' : 'android',
      discoveredAtMs: room.discoveredAtMs,
    };
    await this.native.connectToRoom(target);
    this.setState('connected');
    for (const h of this.peerOpenHandlers) h(target.hostAddress || room.hostPlayerId);
  }

  async quickMatch(profile: Omit<PlayerRegistration, 'connected'>): Promise<{ roomId: string; isHost: boolean }> {
    const rooms = await this.discoverRooms();
    const open = rooms.find((r) => r.playerCount < r.maxPlayers);
    if (open) {
      await this.joinRoom(open);
      return { roomId: open.roomId, isHost: false };
    }
    const created = await this.createRoom(profile);
    return { roomId: created.roomId, isHost: true };
  }

  sendToPeer(_peerId: string, raw: string): boolean {
    if (!this.native.isAvailable) return false;
    this.native.sendRaw(raw);
    this.messagesSent += 1;
    return true;
  }

  broadcast(raw: string): void {
    if (!this.native.isAvailable) return;
    this.native.sendRaw(raw);
    this.messagesSent += 1;
  }

  async disconnectAll(reason = 'LAN session ended.'): Promise<void> {
    this.lastDisconnectReason = reason;
    await this.native.stopAdvertisingRoom();
    await this.native.disconnect();
    this.discovered.clear();
    this.setState('disconnected');
  }

  dispose(): void {
    this.unsubNative?.();
    this.unsubNative = null;
  }
}
