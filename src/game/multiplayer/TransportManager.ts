import {
  type ConnectionLifecycleState,
  type NetworkTransportMode,
  type PlayerRegistration,
  type RoomSummary,
} from './MultiplayerTypes';

export interface PeerDiagnostics {
  peerId: string;
  connectionState: string;
  iceConnectionState?: string;
  selectedCandidateType?: string;
  usingTurnRelay?: boolean;
  reliableChannelState: string;
  stateChannelState: string;
}

export interface TransportDiagnostics {
  mode: NetworkTransportMode;
  state: ConnectionLifecycleState;
  available: boolean;
  serverStatus?: 'offline' | 'connecting' | 'online' | 'error';
  messagesSent: number;
  messagesReceived: number;
  invalidMessagesDropped: number;
  peers: PeerDiagnostics[];
  lastDisconnectReason: string | null;
}

export type TransportChannel = 'reliable' | 'state';

export interface UnifiedTransportAdapter {
  readonly mode: NetworkTransportMode;
  isAvailable(): boolean;
  getState(): ConnectionLifecycleState;
  getDiagnostics(): TransportDiagnostics;
  onStateChange(handler: (state: ConnectionLifecycleState, detail?: string | null) => void): () => void;
  onMessage(handler: (raw: string, fromPeerId: string, channel: TransportChannel) => void): () => void;
  onPeerOpen(handler: (peerId: string) => void): () => void;
  onPeerClose(handler: (peerId: string, reason: string) => void): () => void;
  onRoomsDiscovered(handler: (rooms: RoomSummary[]) => void): () => void;
  onRoomAssigned(
    handler: (info: {
      roomId: string;
      hostPlayerId: string;
      isHost: boolean;
      playerCount: number;
      maxPlayers: number;
    }) => void,
  ): () => void;

  /** Connects to the signalling service (online) or initializes local discovery listener (LAN). */
  connect(profile: Omit<PlayerRegistration, 'connected'>): Promise<void>;
  /** Refreshes available rooms automatically without any manual code input. */
  discoverRooms(): Promise<RoomSummary[]>;
  /** Creates a room and begins advertising / registering it automatically. */
  createRoom(profile: Omit<PlayerRegistration, 'connected'>): Promise<{ roomId: string }>;
  /** Joins a discovered room automatically. */
  joinRoom(room: RoomSummary, profile: Omit<PlayerRegistration, 'connected'>): Promise<void>;
  /** Automatic matchmaking (online: joins open lobby or creates one automatically). */
  quickMatch(profile: Omit<PlayerRegistration, 'connected'>): Promise<{ roomId: string; isHost: boolean }>;

  sendToPeer(peerId: string, raw: string, channel?: TransportChannel): boolean;
  broadcast(raw: string, channel?: TransportChannel): void;
  recordInvalidMessage(): void;
  disconnectAll(reason?: string): Promise<void>;
}

/**
 * Coordinates the single active multiplayer transport (online OR offline LAN)
 * so game logic and MultiplayerSessionManager remain completely transport-agnostic.
 */
export class TransportManager {
  private adapters = new Map<NetworkTransportMode, UnifiedTransportAdapter>();
  private activeMode: NetworkTransportMode = 'offline_local';

  register(adapter: UnifiedTransportAdapter): void {
    this.adapters.set(adapter.mode, adapter);
  }

  getActiveMode(): NetworkTransportMode {
    return this.activeMode;
  }

  getAdapter(mode: NetworkTransportMode): UnifiedTransportAdapter {
    const adapter = this.adapters.get(mode);
    if (!adapter) {
      throw new Error(`No multiplayer transport registered for mode "${mode}".`);
    }
    return adapter;
  }

  getActive(): UnifiedTransportAdapter {
    return this.getAdapter(this.activeMode);
  }

  async switchMode(mode: NetworkTransportMode): Promise<UnifiedTransportAdapter> {
    if (this.activeMode !== mode) {
      const prev = this.adapters.get(this.activeMode);
      if (prev) {
        await prev.disconnectAll('Switched multiplayer mode.');
      }
      this.activeMode = mode;
    }
    return this.getAdapter(mode);
  }
}
