import { buildIceConfigFromEnv } from '../server/signalingServer.mjs';

export async function GET() {
  try {
    const iceConfig = buildIceConfigFromEnv(process.env);
    return Response.json(iceConfig, {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('[BLAST BABLU!] /api/ice-config failed:', err);
    return Response.json({ error: 'Unable to build ICE configuration' }, { status: 500 });
  }
}
