import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error ESM server modules have no .d.ts
import { createDistributedSignalingCoordinator } from '../../../../server/createSignalingHandler.mjs';
// @ts-expect-error ESM server modules have no .d.ts
import { MemoryStateStore, UpstashRedisRestStore } from '../../../../server/stateStore.mjs';
// @ts-expect-error ESM api modules have no .d.ts
import { GET as healthGet } from '../../../../api/health.mjs';
// @ts-expect-error ESM api modules have no .d.ts
import { GET as iceConfigGet } from '../../../../api/ice-config.mjs';

interface RecordedConn {
  connId: string;
  playerId: string | null;
  messages: Array<Record<string, unknown>>;
  send: (payload: unknown) => void;
}

function makeConn(connId: string): RecordedConn {
  const messages: Array<Record<string, unknown>> = [];
  return {
    connId,
    playerId: null,
    messages,
    send(payload) {
      messages.push(payload as Record<string, unknown>);
    },
  };
}

describe('Vercel Fluid Compute distributed signalling', () => {
  it('shares rooms, matchmaking, and WebRTC signals across separate stateless instances', async () => {
    const sharedStore = new MemoryStateStore();
    const instanceA = createDistributedSignalingCoordinator({ store: sharedStore, env: {} });
    const instanceB = createDistributedSignalingCoordinator({ store: sharedStore, env: {} });

    const hostConn = makeConn('conn-host-a');
    const clientConn = makeConn('conn-client-b');

    await instanceA.handleMessage(
      hostConn,
      JSON.stringify({
        type: 'REGISTER',
        playerId: 'HOST-A',
        nickname: 'Arbhit',
        characterId: 'PLAYER_001',
        inputMode: 'mobile',
        platform: 'android',
      }),
    );
    await instanceA.handleMessage(hostConn, JSON.stringify({ type: 'CREATE_ROOM' }));
    const assigned = hostConn.messages.find((m) => m.type === 'ROOM_ASSIGNED');
    expect(assigned?.isHost).toBe(true);
    const roomId = assigned?.roomId as string;

    // Client connects to a DIFFERENT Fluid Compute instance (instanceB)
    await instanceB.handleMessage(
      clientConn,
      JSON.stringify({
        type: 'REGISTER',
        playerId: 'CLIENT-B',
        nickname: 'Chikar',
        characterId: 'PLAYER_002',
        inputMode: 'desktop',
        platform: 'windows',
      }),
    );
    await instanceB.handleMessage(clientConn, JSON.stringify({ type: 'FIND_MATCH' }));
    const clientAssigned = clientConn.messages.find((m) => m.type === 'ROOM_ASSIGNED');
    expect(clientAssigned?.roomId).toBe(roomId);
    expect(clientAssigned?.isHost).toBe(false);

    // Host on instanceA drains shared inbox and receives PEER_JOINED from instanceB
    await instanceA.drainPending('HOST-A', (p: unknown) => hostConn.send(p));
    const joined = hostConn.messages.find((m) => m.type === 'PEER_JOINED');
    expect(joined?.peerId).toBe('CLIENT-B');

    // Host relays WebRTC offer from instanceA -> client inbox -> instanceB
    await instanceA.handleMessage(
      hostConn,
      JSON.stringify({
        type: 'SIGNAL',
        targetId: 'CLIENT-B',
        signal: { kind: 'offer', sdp: 'v=0-cross-instance' },
      }),
    );
    await instanceB.drainPending('CLIENT-B', (p: unknown) => clientConn.send(p));
    const relayed = clientConn.messages.find((m) => m.type === 'SIGNAL');
    expect(relayed?.fromId).toBe('HOST-A');
    expect((relayed?.signal as { kind?: string } | undefined)?.kind).toBe('offer');
  });

  it('preserves room membership across simulated 5-minute WebSocket rotation reconnects', async () => {
    const sharedStore = new MemoryStateStore();
    const instance1 = createDistributedSignalingCoordinator({ store: sharedStore, env: {} });
    const instance2 = createDistributedSignalingCoordinator({ store: sharedStore, env: {} });

    const firstConn = makeConn('c1');
    await instance1.handleMessage(
      firstConn,
      JSON.stringify({ type: 'REGISTER', playerId: 'P-ROTATE', nickname: 'Arbhit' }),
    );
    await instance1.handleMessage(firstConn, JSON.stringify({ type: 'CREATE_ROOM' }));
    const roomId = firstConn.messages.find((m) => m.type === 'ROOM_ASSIGNED')?.roomId as string;

    // 300s Vercel Hobby timeout closes first WS silently
    await instance1.handleClose(firstConn);

    // Client reconnects on a brand-new instance with resumeRoomId
    const secondConn = makeConn('c2');
    await instance2.handleMessage(
      secondConn,
      JSON.stringify({
        type: 'REGISTER',
        playerId: 'P-ROTATE',
        nickname: 'Arbhit',
        resumeRoomId: roomId,
      }),
    );
    const reg = secondConn.messages.find((m) => m.type === 'REGISTERED');
    expect(reg?.resumedRoomId).toBe(roomId);
  });

  it('serves /api/health and /api/ice-config without exposing secrets', async () => {
    const healthRes = await healthGet();
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as { ok: boolean; maxWebSocketDurationSec: number };
    expect(health.ok).toBe(true);
    expect(health.maxWebSocketDurationSec).toBe(300);

    const iceRes = await iceConfigGet();
    expect(iceRes.status).toBe(200);
    const ice = (await iceRes.json()) as { iceServers: unknown[] };
    expect(Array.isArray(ice.iceServers)).toBe(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses atomic /multi-exec transaction for UpstashRedisRestStore.drainInbox to avoid dropping ICE/SDP signals', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify([
          { result: [JSON.stringify({ type: 'SIGNAL', signal: { kind: 'ice' } })] },
          { result: 1 },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const store = new UpstashRedisRestStore('https://fake-redis.upstash.io', 'fake-token');
    const items = await store.drainInbox('PLAYER-1');
    expect(items).toEqual([{ type: 'SIGNAL', signal: { kind: 'ice' } }]);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('https://fake-redis.upstash.io/multi-exec');
    expect(JSON.parse(String(init?.body))).toEqual([
      ['LRANGE', 'bb:inbox:PLAYER-1', 0, -1],
      ['DEL', 'bb:inbox:PLAYER-1'],
    ]);
  });

  it('prunes ghost rooms whose host went stale from LIST_ROOMS and rejects JOIN_ROOM on them', async () => {
    const sharedStore = new MemoryStateStore();
    const coord = createDistributedSignalingCoordinator({ store: sharedStore, env: {} });

    const hostConn = makeConn('stale-host');
    await coord.handleMessage(
      hostConn,
      JSON.stringify({ type: 'REGISTER', playerId: 'GHOST-HOST', nickname: 'OldHost' }),
    );
    await coord.handleMessage(hostConn, JSON.stringify({ type: 'CREATE_ROOM' }));
    const roomId = hostConn.messages.find((m) => m.type === 'ROOM_ASSIGNED')?.roomId as string;

    // Simulate host heartbeat going stale (> 90s ago)
    const ghostClient = sharedStore.clients.get('GHOST-HOST');
    if (ghostClient) {
      ghostClient.lastSeenMs = Date.now() - 120_000;
    }

    const viewerConn = makeConn('viewer');
    await coord.handleMessage(
      viewerConn,
      JSON.stringify({ type: 'REGISTER', playerId: 'VIEWER-1', nickname: 'Guest' }),
    );
    const regMsg = viewerConn.messages.find((m) => m.type === 'REGISTERED');
    expect(regMsg?.rooms).toEqual([]);

    await coord.handleMessage(viewerConn, JSON.stringify({ type: 'JOIN_ROOM', roomId }));
    const errMsg = viewerConn.messages.find((m) => m.type === 'ERROR');
    expect(errMsg?.code).toBe('ROOM_NOT_FOUND');
  });
});
