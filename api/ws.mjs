import crypto from 'node:crypto';
import http from 'node:http';
import { createDistributedSignalingCoordinator } from '../server/createSignalingHandler.mjs';
import { createStateStoreFromEnv } from '../server/stateStore.mjs';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_FRAME_BYTES = 64 * 1024;
const INBOX_POLL_MS = 1000;
const HEARTBEAT_MS = 20_000;

const store = createStateStoreFromEnv(process.env);
const coordinator = createDistributedSignalingCoordinator({ store, env: process.env });

const allowedOrigins = (process.env.ALLOWED_ORIGINS || '*')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

function isOriginAllowed(origin) {
  if (!origin || allowedOrigins.includes('*')) return true;
  return allowedOrigins.includes(origin);
}

function encodeWsFrame(opcode, payloadBuffer) {
  const len = payloadBuffer.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuffer]);
}

/**
 * Vercel Function WebSocket endpoint (Fluid Compute, Node.js runtime, max 300s on Hobby).
 *
 * Uses zero-dependency RFC 6455 framing on an exported `http.Server`, which is
 * directly supported by Vercel Functions WebSockets under Fluid Compute.
 * All shared room/session/relay state lives in Upstash Redis (via UPSTASH_REDIS_REST_URL
 * & UPSTASH_REDIS_REST_TOKEN) — never in process-local memory.
 */
const server = http.createServer((req, res) => {
  const origin = req.headers.origin;
  if (isOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
  }
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(
    JSON.stringify({
      ok: true,
      endpoint: '/api/ws',
      transport: 'websocket',
      store: store.kind,
      maxDurationSec: 300,
    }),
  );
});

server.on('upgrade', (req, socket) => {
  const origin = req.headers.origin;
  if (!isOriginAllowed(origin)) {
    socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
    socket.destroy();
    return;
  }

  const key = req.headers['sec-websocket-key'];
  if (!key || typeof key !== 'string') {
    socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
    socket.destroy();
    return;
  }

  const acceptKey = crypto
    .createHash('sha1')
    .update(key + WS_GUID)
    .digest('base64');

  socket.write(
    [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${acceptKey}`,
      '',
      '',
    ].join('\r\n'),
  );

  const conn = {
    connId: crypto.randomUUID(),
    playerId: null,
    closed: false,
    send(payload) {
      if (this.closed || socket.destroyed) return;
      try {
        socket.write(encodeWsFrame(0x1, Buffer.from(JSON.stringify(payload), 'utf8')));
      } catch {
        // Ignore write error on closing socket
      }
    },
  };

  let buffer = Buffer.alloc(0);
  let fragmentedChunks = [];
  let inboxDraining = false;
  let msgChain = Promise.resolve();

  const runDrain = () => {
    if (conn.closed || !conn.playerId || inboxDraining) return;
    inboxDraining = true;
    void coordinator
      .drainPending(conn.playerId, (p) => conn.send(p))
      .catch((err) => {
        console.error('[BLAST BABLU!] /api/ws inbox drain failed:', err);
      })
      .finally(() => {
        inboxDraining = false;
      });
  };

  // Poll shared Redis inbox while this socket is open (non-overlapping guard prevents duplicates)
  const inboxTimer = setInterval(runDrain, INBOX_POLL_MS);

  const pingTimer = setInterval(() => {
    if (!conn.closed && !socket.destroyed) {
      try {
        socket.write(encodeWsFrame(0x9, Buffer.alloc(0)));
      } catch {
        // Ignore
      }
    }
  }, HEARTBEAT_MS);

  const cleanup = () => {
    if (conn.closed) return;
    conn.closed = true;
    clearInterval(inboxTimer);
    clearInterval(pingTimer);
    void coordinator.handleClose(conn);
    try {
      socket.destroy();
    } catch {
      // Ignore
    }
  };

  const enqueueTextMessage = (text) => {
    msgChain = msgChain
      .then(() => coordinator.handleMessage(conn, text))
      .catch((err) => {
        console.error('[BLAST BABLU!] /api/ws handleMessage failed:', err);
      });
  };

  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 2) {
      const fin = (buffer[0] & 0x80) !== 0;
      const opcode = buffer[0] & 0x0f;
      const masked = (buffer[1] & 0x80) !== 0;
      let payloadLen = buffer[1] & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (buffer.length < 4) return;
        payloadLen = buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (buffer.length < 10) return;
        const bigLen = buffer.readBigUInt64BE(2);
        if (bigLen > BigInt(MAX_FRAME_BYTES * 2)) {
          cleanup();
          return;
        }
        payloadLen = Number(bigLen);
        offset = 10;
      }

      const maskBytes = masked ? 4 : 0;
      if (buffer.length < offset + maskBytes + payloadLen) return;

      let payload = buffer.subarray(offset + maskBytes, offset + maskBytes + payloadLen);
      if (masked) {
        const mask = buffer.subarray(offset, offset + 4);
        const unmasked = Buffer.allocUnsafe(payloadLen);
        for (let i = 0; i < payloadLen; i++) {
          unmasked[i] = payload[i] ^ mask[i & 3];
        }
        payload = unmasked;
      }

      buffer = buffer.subarray(offset + maskBytes + payloadLen);

      if (opcode === 0x8) {
        cleanup();
        return;
      }
      if (opcode === 0x9) {
        socket.write(encodeWsFrame(0xA, payload));
        continue;
      }
      if (opcode === 0xA) {
        continue;
      }
      if (opcode === 0x1 || opcode === 0x0) {
        if (opcode === 0x1) {
          fragmentedChunks = [payload];
        } else if (fragmentedChunks.length > 0) {
          fragmentedChunks.push(payload);
        }
        if (fin && fragmentedChunks.length > 0) {
          const fullPayload = Buffer.concat(fragmentedChunks);
          fragmentedChunks = [];
          enqueueTextMessage(fullPayload.toString('utf8'));
        }
      }
    }
  });

  socket.on('close', cleanup);
  socket.on('error', cleanup);
});

export default server;
