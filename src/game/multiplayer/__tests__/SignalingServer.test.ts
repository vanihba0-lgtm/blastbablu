import { afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error ESM server module has no .d.ts
import { buildIceConfigFromEnv, startSignalingServer } from '../../../../server/signalingServer.mjs';
import { OfflineLanTransport } from '../OfflineLanTransport';
import { type DiscoveredLanRoom, type NativeLanTransportAdapter } from '../NativeLanTransport';
import { TransportManager } from '../TransportManager';

interface TestWsMessage {
  type: string;
  [key: string]: unknown;
}

function connectWs(url: string): Promise<{
  ws: WebSocket;
  nextMessage: (predicate?: (m: TestWsMessage) => boolean) => Promise<TestWsMessage>;
  sendJson: (payload: Record<string, unknown>) => void;
  close: () => void;
}> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const queue: TestWsMessage[] = [];
    const waiters: Array<{
      predicate?: (m: TestWsMessage) => boolean;
      resolve: (m: TestWsMessage) => void;
    }> = [];

    ws.onmessage = (ev) => {
      const msg = JSON.parse(String(ev.data)) as TestWsMessage;
      const idx = waiters.findIndex((w) => !w.predicate || w.predicate(msg));
      if (idx >= 0) {
        const [waiter] = waiters.splice(idx, 1);
        waiter.resolve(msg);
      } else {
        queue.push(msg);
      }
    };

    ws.onopen = () => {
      resolve({
        ws,
        nextMessage: (predicate) => {
          const idx = queue.findIndex((m) => !predicate || predicate(m));
          if (idx >= 0) {
            const [hit] = queue.splice(idx, 1);
            return Promise.resolve(hit);
          }
          return new Promise<TestWsMessage>((res) => {
            waiters.push({ predicate, resolve: res });
          });
        },
        sendJson: (payload) => ws.send(JSON.stringify(payload)),
        close: () => ws.close(),
      });
    };

    ws.onerror = () => reject(new Error('WebSocket failed to connect'));
  });
}

describe('SignalingServer & Unified Transports', () => {
  let serverInstance: {
    url: string;
    httpUrl: string;
    close: () => Promise<void>;
  } | null = null;

  afterEach(async () => {
    if (serverInstance) {
      await serverInstance.close();
      serverInstance = null;
    }
  });

  it('builds ICE config strictly from environment variables without hardcoded secrets', () => {
    const stunOnly = buildIceConfigFromEnv({});
    expect(stunOnly.hasTurn).toBe(false);
    expect(stunOnly.iceServers.length).toBeGreaterThanOrEqual(1);

    const withTurn = buildIceConfigFromEnv({
      STUN_URLS: 'stun:example.com:3478',
      TURN_URL: 'turn:turn.example.com:3478',
      TURN_USERNAME: 'u-test',
      TURN_CREDENTIAL: 'p-test',
    });
    expect(withTurn.hasTurn).toBe(true);
    expect(withTurn.iceServers.length).toBe(2);
    expect(withTurn.iceServers[1]).toEqual({
      urls: ['turn:turn.example.com:3478'],
      username: 'u-test',
      credential: 'p-test',
    });
  });

  it('handles health, automatic matchmaking, SDP/ICE relay, and host disconnect cleanup', async () => {
    const srv = await startSignalingServer({ port: 0 });
    serverInstance = srv;
    const healthRes = await fetch(`${srv.httpUrl}/health`);
    const health = (await healthRes.json()) as { ok: boolean; activeRooms: number };
    expect(health.ok).toBe(true);
    expect(health.activeRooms).toBe(0);

    const host = await connectWs(srv.url);
    const client = await connectWs(srv.url);

    host.sendJson({
      type: 'REGISTER',
      playerId: 'HOST-1',
      nickname: 'Arbhit',
      characterId: 'PLAYER_001',
      inputMode: 'mobile',
      platform: 'android',
    });
    const hostReg = await host.nextMessage((m) => m.type === 'REGISTERED');
    expect(hostReg.playerId).toBe('HOST-1');

    client.sendJson({
      type: 'REGISTER',
      playerId: 'CLIENT-2',
      nickname: 'Chikar',
      characterId: 'PLAYER_002',
      inputMode: 'desktop',
      platform: 'windows',
    });
    await client.nextMessage((m) => m.type === 'REGISTERED');

    // Zero-code automatic matchmaking: host creates, client auto-matches
    host.sendJson({ type: 'FIND_MATCH' });
    const hostAssigned = await host.nextMessage((m) => m.type === 'ROOM_ASSIGNED');
    expect(hostAssigned.isHost).toBe(true);
    const roomId = hostAssigned.roomId as string;

    client.sendJson({ type: 'FIND_MATCH' });
    const clientAssigned = await client.nextMessage((m) => m.type === 'ROOM_ASSIGNED');
    expect(clientAssigned.isHost).toBe(false);
    expect(clientAssigned.roomId).toBe(roomId);

    const peerJoined = await host.nextMessage((m) => m.type === 'PEER_JOINED');
    expect(peerJoined.peerId).toBe('CLIENT-2');

    // Automatic WebRTC signal relay (players never see SDP/ICE)
    host.sendJson({
      type: 'SIGNAL',
      targetId: 'CLIENT-2',
      signal: { kind: 'offer', sdp: 'v=0-fake-offer' },
    });
    const relayed = await client.nextMessage((m) => m.type === 'SIGNAL');
    expect(relayed.fromId).toBe('HOST-1');
    expect((relayed.signal as { kind: string }).kind).toBe('offer');

    // Host closes room -> client receives HOST_DISCONNECTED & room list clears
    host.close();
    const hostGone = await client.nextMessage((m) => m.type === 'HOST_DISCONNECTED');
    expect(hostGone.roomId).toBe(roomId);

    const healthAfterRes = await fetch(`${srv.httpUrl}/health`);
    const healthAfter = (await healthAfterRes.json()) as { activeRooms: number };
    expect(healthAfter.activeRooms).toBe(0);

    client.close();
  });

  it('deduplicates and expires rooms in OfflineLanTransport with a native adapter', async () => {
    const mockRooms: DiscoveredLanRoom[] = [
      {
        roomCode: 'lan_a',
        hostNickname: 'Arbhit',
        hostAddress: '192.168.43.1',
        port: 47778,
        playerCount: 1,
        maxPlayers: 10,
        platform: 'android',
        discoveredAtMs: Date.now(),
      },
      {
        roomCode: 'lan_a',
        hostNickname: 'Arbhit',
        hostAddress: '192.168.43.1',
        port: 47778,
        playerCount: 2,
        maxPlayers: 10,
        platform: 'android',
        discoveredAtMs: Date.now(),
      },
    ];

    const mockNative: NativeLanTransportAdapter = {
      isAvailable: true,
      startAdvertisingRoom: async () => {},
      stopAdvertisingRoom: async () => {},
      discoverRooms: async () => mockRooms,
      connectToRoom: async () => {},
      sendRaw: () => {},
      onRawMessage: () => () => {},
      disconnect: async () => {},
    };

    const lan = new OfflineLanTransport(mockNative);
    const found = await lan.discoverRooms();
    expect(found.length).toBe(1);
    expect(found[0].playerCount).toBe(2);

    const manager = new TransportManager();
    manager.register(lan);
    expect(manager.getActiveMode()).toBe('offline_local');
    expect(manager.getActive().isAvailable()).toBe(true);
    lan.dispose();
  });
});
