/**
 * Contract for future Mini Militia-style zero-token local hotspot discovery
 * implemented by native platform plugins:
 *  - Android: Capacitor native UDP broadcast / mDNS + local TCP/UDP socket plugin
 *  - Windows: Tauri Rust native UDP broadcast / mDNS + local TCP/UDP socket commands
 *
 * Uses the exact same NetworkProtocol.ts envelopes and HostAuthorityContract.ts rules.
 */
export interface DiscoveredLanRoom {
  roomCode: string;
  hostNickname: string;
  hostAddress: string;
  port: number;
  playerCount: number;
  maxPlayers: number;
  platform: 'android' | 'windows';
  discoveredAtMs: number;
}

export interface NativeLanTransportAdapter {
  readonly isAvailable: boolean;
  startAdvertisingRoom(info: {
    roomCode: string;
    hostNickname: string;
    port: number;
    playerCount: number;
    maxPlayers: number;
  }): Promise<void>;
  stopAdvertisingRoom(): Promise<void>;
  discoverRooms(timeoutMs?: number): Promise<DiscoveredLanRoom[]>;
  connectToRoom(room: DiscoveredLanRoom): Promise<void>;
  sendRaw(data: string): void;
  onRawMessage(handler: (data: string, fromAddress: string) => void): () => void;
  disconnect(): Promise<void>;
}

/**
 * Honest unavailable adapter used in browser builds and before native plugins are compiled.
 */
export class UnavailableNativeLanAdapter implements NativeLanTransportAdapter {
  readonly isAvailable = false;

  async startAdvertisingRoom(): Promise<void> {
    throw new Error('Native LAN discovery requires the installed Android APK or Windows desktop app.');
  }

  async stopAdvertisingRoom(): Promise<void> {
    // No-op
  }

  async discoverRooms(): Promise<DiscoveredLanRoom[]> {
    return [];
  }

  async connectToRoom(): Promise<void> {
    throw new Error('Native LAN connection requires the installed Android APK or Windows desktop app.');
  }

  sendRaw(): void {
    // No-op
  }

  onRawMessage(): () => void {
    return () => {};
  }

  async disconnect(): Promise<void> {
    // No-op
  }
}

/**
 * Selects the best available LAN transport adapter at runtime:
 * - Capacitor Android plugin if running inside the installed Android APK
 * - Tauri 2 Rust bridge if running inside the installed Windows desktop app
 * - Honest UnavailableNativeLanAdapter in pure browser environments
 */
export function createPlatformNativeLanAdapter(): NativeLanTransportAdapter {
  if (typeof window === 'undefined') {
    return new UnavailableNativeLanAdapter();
  }
  const win = window as unknown as {
    Capacitor?: { Plugins?: { BlastBabluLan?: NativeLanTransportAdapter } };
    __BLAST_BABLU_TAURI_LAN__?: NativeLanTransportAdapter;
  };
  const androidPlugin = win.Capacitor?.Plugins?.BlastBabluLan;
  if (androidPlugin && androidPlugin.isAvailable) {
    return androidPlugin;
  }
  const tauriBridge = win.__BLAST_BABLU_TAURI_LAN__;
  if (tauriBridge && tauriBridge.isAvailable) {
    return tauriBridge;
  }
  return new UnavailableNativeLanAdapter();
}
