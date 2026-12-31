import { buildIceConfigFromEnv } from '../server/signalingServer.mjs';
import { createStateStoreFromEnv } from '../server/stateStore.mjs';

export async function GET() {
  const store = createStateStoreFromEnv(process.env);
  const iceConfig = buildIceConfigFromEnv(process.env);
  let storeOk = false;
  let activeRooms = 0;
  let connectedClients = 0;

  try {
    storeOk = await store.ping();
    if (storeOk) {
      const rooms = await store.listRooms();
      activeRooms = rooms.length;
      connectedClients = await store.countActiveClients();
    }
  } catch (err) {
    console.error('[BLAST BABLU!] /api/health store check failed:', err);
  }

  const configuredRedis = store.kind === 'upstash-redis-rest';
  const status = storeOk ? 200 : 503;

  return Response.json(
    {
      ok: storeOk,
      service: 'blast-bablu-signaling',
      store: store.kind,
      distributedStateConfigured: configuredRedis,
      hasTurn: iceConfig.hasTurn,
      activeRooms,
      connectedClients,
      maxWebSocketDurationSec: 300,
    },
    { status },
  );
}
