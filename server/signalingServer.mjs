import crypto from 'node:crypto';
import http from 'node:http';
import { pathToFileURL } from 'node:url';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_PAYLOAD_BYTES = 64 * 1024;
const MAX_PLAYERS_PER_ROOM = 12;
const RATE_LIMIT_WINDOW_MS = 10_000;
const RATE_LIMIT_MAX_MESSAGES = 120;
const HEARTBEAT_INTERVAL_MS = 15_000;
const CLIENT_TIMEOUT_MS = 45_000;

function isValidIceUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  return /^(stuns?|turns?):/i.test(trimmed);
}

/**
 * Build ICE server configuration from environment variables ONLY.
 * Validates URL schemes and never hardcodes TURN credentials or secrets.
 */
export function buildIceConfigFromEnv(env = process.env) {
  const stunRaw = env.STUN_URLS || 'stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302';
  const stunUrls = stunRaw
    .split(',')
    .map((s) => s.trim())
    .filter(isValidIceUrl);

  const iceServers = [];
  if (stunUrls.length > 0) {
    iceServers.push({ urls: stunUrls });
  }
  const turnUrl = env.TURN_URL ? env.TURN_URL.trim() : '';
  const hasTurn = turnUrl.length > 0 && isValidIceUrl(turnUrl);
  if (hasTurn) {
    const turnEntry = { urls: [turnUrl] };
    if (env.TURN_USERNAME) turnEntry.username = env.TURN_USERNAME;
    if (env.TURN_CREDENTIAL) turnEntry.credential = env.TURN_CREDENTIAL;
    iceServers.push(turnEntry);
  }
  return { iceServers, hasTurn };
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

function createRoomId() {
  return `rm_${crypto.randomBytes(6).toString('hex')}`;
}

function sanitizeNickname(raw) {
  if (typeof raw !== 'string') return 'Player';
  const cleaned = raw.trim().slice(0, 20);
  return cleaned.length > 0 ? cleaned : 'Player';
}

/**
 * Starts the BLAST BABLU! Online Signalling & Matchmaking Server.
 * Uses only Node.js built-ins (node:http + node:crypto) for RFC 6455 WebSockets.
 */
export function startSignalingServer(options = {}) {
  const port = options.port ?? Number(process.env.PORT || 8787);
  const host = options.host ?? '0.0.0.0';
  const allowedOrigins = (options.allowedOrigins ?? process.env.ALLOWED_ORIGINS ?? '*')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const iceConfig = options.iceConfig ?? buildIceConfigFromEnv(process.env);

  /** @type {Map<string, any>} */
  const clients = new Map();
  /** @type {Map<string, any>} */
  const rooms = new Map();

  function isOriginAllowed(origin) {
    if (!origin || allowedOrigins.includes('*')) return true;
    return allowedOrigins.includes(origin);
  }

  function sendJson(client, payload) {
    if (client.closed || client.socket.destroyed) return;
    try {
      const buf = Buffer.from(JSON.stringify(payload), 'utf8');
      client.socket.write(encodeWsFrame(0x1, buf));
    } catch {
      // Ignore write failures on dying sockets
    }
  }

  function sendError(client, code, message) {
    sendJson(client, { type: 'ERROR', code, message });
  }

  function getRoomSummaries() {
    const now = Date.now();
    const list = [];
    for (const room of rooms.values()) {
      if (room.status === 'lobby' && room.players.size < room.maxPlayers) {
        list.push({
          roomId: room.roomId,
          hostPlayerId: room.hostPlayerId,
          hostNickname: room.hostNickname,
          playerCount: room.players.size,
          maxPlayers: room.maxPlayers,
          transportMode: 'online',
          platform: room.hostPlatform || 'browser',
          status: room.status,
          discoveredAtMs: now,
        });
      }
    }
    return list;
  }

  function broadcastRoomList() {
    const roomsList = getRoomSummaries();
    for (const c of clients.values()) {
      if (c.playerId && !c.roomId) {
        sendJson(c, { type: 'ROOM_LIST', rooms: roomsList });
      }
    }
  }

  function removeClientFromRoom(client, reason = 'left') {
    if (!client.roomId) return;
    const room = rooms.get(client.roomId);
    const oldRoomId = client.roomId;
    client.roomId = null;
    if (!room) return;

    room.players.delete(client.playerId);

    if (room.hostPlayerId === client.playerId) {
      // Host departed: close room and notify all remaining peers
      for (const peerId of room.players) {
        const peer = clients.get(peerId);
        if (peer) {
          peer.roomId = null;
          sendJson(peer, {
            type: 'HOST_DISCONNECTED',
            roomId: oldRoomId,
            reason: reason === 'timeout' ? 'Host connection timed out.' : 'Host closed the room.',
          });
        }
      }
      rooms.delete(oldRoomId);
    } else {
      const hostClient = clients.get(room.hostPlayerId);
      if (hostClient) {
        sendJson(hostClient, {
          type: 'PEER_LEFT',
          roomId: oldRoomId,
          peerId: client.playerId,
          playerCount: room.players.size,
        });
      }
      for (const peerId of room.players) {
        const peer = clients.get(peerId);
        if (peer && peer.playerId !== room.hostPlayerId) {
          sendJson(peer, {
            type: 'ROOM_UPDATED',
            roomId: oldRoomId,
            playerCount: room.players.size,
            maxPlayers: room.maxPlayers,
          });
        }
      }
    }
    broadcastRoomList();
  }

  function createRoomForClient(client) {
    if (client.roomId) {
      removeClientFromRoom(client, 'switched_room');
    }
    const roomId = createRoomId();
    const room = {
      roomId,
      hostPlayerId: client.playerId,
      hostNickname: client.nickname,
      hostPlatform: client.platform,
      maxPlayers: MAX_PLAYERS_PER_ROOM,
      status: 'lobby',
      players: new Set([client.playerId]),
      createdAtMs: Date.now(),
    };
    rooms.set(roomId, room);
    client.roomId = roomId;

    sendJson(client, {
      type: 'ROOM_ASSIGNED',
      roomId,
      hostPlayerId: client.playerId,
      isHost: true,
      playerCount: 1,
      maxPlayers: room.maxPlayers,
    });
    broadcastRoomList();
    return room;
  }

  function joinRoomForClient(client, roomId) {
    const room = rooms.get(roomId);
    if (!room) {
      sendError(client, 'ROOM_NOT_FOUND', 'That match is no longer available.');
      return false;
    }
    if (room.status !== 'lobby') {
      sendError(client, 'MATCH_IN_PROGRESS', 'That match has already started.');
      return false;
    }
    if (room.players.size >= room.maxPlayers && !room.players.has(client.playerId)) {
      sendError(client, 'ROOM_FULL', `Match is full (maximum ${room.maxPlayers} players).`);
      return false;
    }

    // Idempotent duplicate-join guard: already in this exact room
    if (room.players.has(client.playerId) && client.roomId === roomId) {
      sendJson(client, {
        type: 'ROOM_ASSIGNED',
        roomId,
        hostPlayerId: room.hostPlayerId,
        isHost: room.hostPlayerId === client.playerId,
        playerCount: room.players.size,
        maxPlayers: room.maxPlayers,
      });
      return true;
    }

    // Prevent being in multiple matches at the same time
    if (client.roomId && client.roomId !== roomId) {
      removeClientFromRoom(client, 'switched_room');
    }

    if (!room.players.has(client.playerId)) {
      room.players.add(client.playerId);
    }
    client.roomId = roomId;

    sendJson(client, {
      type: 'ROOM_ASSIGNED',
      roomId,
      hostPlayerId: room.hostPlayerId,
      isHost: false,
      playerCount: room.players.size,
      maxPlayers: room.maxPlayers,
    });

    const hostClient = clients.get(room.hostPlayerId);
    if (hostClient) {
      sendJson(hostClient, {
        type: 'PEER_JOINED',
        roomId,
        peerId: client.playerId,
        nickname: client.nickname,
        characterId: client.characterId,
        inputMode: client.inputMode,
        playerCount: room.players.size,
      });
    }
    broadcastRoomList();
    return true;
  }

  function handleClientMessage(client, rawText) {
    const now = Date.now();
    // Per-client sliding-window rate limiting
    if (now - client.rateWindowStart > RATE_LIMIT_WINDOW_MS) {
      client.rateWindowStart = now;
      client.rateCount = 0;
    }
    client.rateCount += 1;
    if (client.rateCount > RATE_LIMIT_MAX_MESSAGES) {
      sendError(client, 'RATE_LIMITED', 'Too many requests. Please slow down.');
      return;
    }

    if (rawText.length > MAX_PAYLOAD_BYTES) {
      sendError(client, 'PAYLOAD_TOO_LARGE', 'Signalling message exceeds size limit.');
      return;
    }

    let msg;
    try {
      msg = JSON.parse(rawText);
    } catch {
      sendError(client, 'BAD_JSON', 'Malformed JSON message.');
      return;
    }

    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') {
      sendError(client, 'BAD_MESSAGE', 'Missing message type.');
      return;
    }

    client.lastSeenMs = now;

    if (msg.type === 'PING') {
      sendJson(client, { type: 'PONG', ts: now });
      return;
    }

    if (msg.type === 'REGISTER') {
      const requestedId =
        typeof msg.playerId === 'string' && msg.playerId.trim().length > 0
          ? msg.playerId.trim().slice(0, 48)
          : `P-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

      // If previous socket registered same playerId, replace it cleanly
      const prev = clients.get(requestedId);
      if (prev && prev !== client) {
        removeClientFromRoom(prev, 'replaced');
        prev.closed = true;
        prev.socket.destroy();
      }

      if (client.playerId && clients.get(client.playerId) === client) {
        clients.delete(client.playerId);
      }

      client.playerId = requestedId;
      client.nickname = sanitizeNickname(msg.nickname);
      client.characterId = typeof msg.characterId === 'string' ? msg.characterId.slice(0, 24) : 'PLAYER_001';
      client.inputMode = msg.inputMode === 'mobile' ? 'mobile' : 'desktop';
      client.platform =
        msg.platform === 'android' || msg.platform === 'windows' ? msg.platform : 'browser';
      clients.set(client.playerId, client);

      sendJson(client, {
        type: 'REGISTERED',
        playerId: client.playerId,
        iceServers: iceConfig.iceServers,
        hasTurn: iceConfig.hasTurn,
        rooms: getRoomSummaries(),
      });
      return;
    }

    if (!client.playerId) {
      sendError(client, 'NOT_REGISTERED', 'Client must REGISTER before room actions.');
      return;
    }

    if (msg.type === 'LIST_ROOMS') {
      sendJson(client, { type: 'ROOM_LIST', rooms: getRoomSummaries() });
      return;
    }

    if (msg.type === 'CREATE_ROOM') {
      createRoomForClient(client);
      return;
    }

    if (msg.type === 'JOIN_ROOM') {
      if (typeof msg.roomId !== 'string' || !msg.roomId) {
        sendError(client, 'INVALID_ROOM', 'Missing target room identifier.');
        return;
      }
      joinRoomForClient(client, msg.roomId);
      return;
    }

    if (msg.type === 'FIND_MATCH') {
      // Automatic matchmaking: pick the fullest open lobby room, or create a new one
      const openRooms = Array.from(rooms.values())
        .filter((r) => r.status === 'lobby' && r.players.size < r.maxPlayers && r.hostPlayerId !== client.playerId)
        .sort((a, b) => b.players.size - a.players.size);

      if (openRooms.length > 0) {
        const joined = joinRoomForClient(client, openRooms[0].roomId);
        if (joined) return;
      }
      createRoomForClient(client);
      return;
    }

    if (msg.type === 'LEAVE_ROOM' || msg.type === 'CANCEL_MATCH') {
      removeClientFromRoom(client, 'left');
      sendJson(client, { type: 'LEFT_ROOM' });
      return;
    }

    if (msg.type === 'SET_ROOM_STATUS') {
      if (!client.roomId) return;
      const room = rooms.get(client.roomId);
      if (!room || room.hostPlayerId !== client.playerId) return;
      if (msg.status === 'active' || msg.status === 'lobby') {
        room.status = msg.status;
        broadcastRoomList();
      }
      return;
    }

    // Automatic WebRTC SDP / ICE relay — players NEVER see or copy these messages
    if (msg.type === 'SIGNAL') {
      if (!client.roomId) {
        sendError(client, 'NOT_IN_ROOM', 'Cannot relay signal outside a room.');
        return;
      }
      const room = rooms.get(client.roomId);
      if (!room) return;
      const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
      if (!targetId || !room.players.has(targetId)) {
        sendError(client, 'TARGET_NOT_FOUND', 'Target peer is not in your room.');
        return;
      }
      const target = clients.get(targetId);
      if (!target || target.closed) {
        sendError(client, 'TARGET_OFFLINE', 'Target peer disconnected.');
        return;
      }
      sendJson(target, {
        type: 'SIGNAL',
        fromId: client.playerId,
        roomId: client.roomId,
        signal: msg.signal,
      });
      return;
    }

    sendError(client, 'UNKNOWN_TYPE', `Unsupported message type: ${msg.type}`);
  }

  const server = http.createServer((req, res) => {
    const origin = req.headers.origin;
    if (isOriginAllowed(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin || '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (url.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          ok: true,
          connectedClients: clients.size,
          activeRooms: rooms.size,
          hasTurn: iceConfig.hasTurn,
        }),
      );
      return;
    }

    if (url.pathname === '/ice-config') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(iceConfig));
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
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

    const client = {
      socket,
      playerId: null,
      nickname: 'Player',
      characterId: 'PLAYER_001',
      inputMode: 'desktop',
      platform: 'browser',
      roomId: null,
      lastSeenMs: Date.now(),
      rateWindowStart: Date.now(),
      rateCount: 0,
      closed: false,
      buffer: Buffer.alloc(0),
    };

    const closeClient = () => {
      if (client.closed) return;
      client.closed = true;
      removeClientFromRoom(client, 'disconnect');
      if (client.playerId && clients.get(client.playerId) === client) {
        clients.delete(client.playerId);
      }
      try {
        socket.destroy();
      } catch {
        // Ignore
      }
    };

    socket.on('data', (chunk) => {
      client.buffer = Buffer.concat([client.buffer, chunk]);
      while (client.buffer.length >= 2) {
        const byte0 = client.buffer[0];
        const byte1 = client.buffer[1];
        const opcode = byte0 & 0x0f;
        const masked = (byte1 & 0x80) !== 0;
        let payloadLen = byte1 & 0x7f;
        let offset = 2;

        if (payloadLen === 126) {
          if (client.buffer.length < 4) return;
          payloadLen = client.buffer.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (client.buffer.length < 10) return;
          const bigLen = client.buffer.readBigUInt64BE(2);
          if (bigLen > BigInt(MAX_PAYLOAD_BYTES * 2)) {
            closeClient();
            return;
          }
          payloadLen = Number(bigLen);
          offset = 10;
        }

        const maskBytes = masked ? 4 : 0;
        if (client.buffer.length < offset + maskBytes + payloadLen) return;

        let payload = client.buffer.subarray(offset + maskBytes, offset + maskBytes + payloadLen);
        if (masked) {
          const mask = client.buffer.subarray(offset, offset + 4);
          const unmasked = Buffer.allocUnsafe(payloadLen);
          for (let i = 0; i < payloadLen; i++) {
            unmasked[i] = payload[i] ^ mask[i & 3];
          }
          payload = unmasked;
        }

        client.buffer = client.buffer.subarray(offset + maskBytes + payloadLen);

        if (opcode === 0x8) {
          // Close frame
          closeClient();
          return;
        }
        if (opcode === 0x9) {
          // Ping -> Pong
          socket.write(encodeWsFrame(0xA, payload));
          client.lastSeenMs = Date.now();
          continue;
        }
        if (opcode === 0xA) {
          // Pong
          client.lastSeenMs = Date.now();
          continue;
        }
        if (opcode === 0x1) {
          handleClientMessage(client, payload.toString('utf8'));
        }
      }
    });

    socket.on('close', closeClient);
    socket.on('error', closeClient);
  });

  const heartbeat = setInterval(() => {
    const now = Date.now();
    for (const c of clients.values()) {
      if (now - c.lastSeenMs > CLIENT_TIMEOUT_MS) {
        removeClientFromRoom(c, 'timeout');
        c.closed = true;
        try {
          c.socket.destroy();
        } catch {
          // Ignore
        }
        clients.delete(c.playerId);
      } else if (!c.closed && !c.socket.destroyed) {
        try {
          c.socket.write(encodeWsFrame(0x9, Buffer.alloc(0)));
        } catch {
          // Ignore
        }
      }
    }
  }, HEARTBEAT_INTERVAL_MS);

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      resolve({
        server,
        port: actualPort,
        url: `ws://127.0.0.1:${actualPort}`,
        httpUrl: `http://127.0.0.1:${actualPort}`,
        close: () =>
          new Promise((res) => {
            clearInterval(heartbeat);
            for (const c of clients.values()) {
              c.closed = true;
              try {
                c.socket.destroy();
              } catch {
                // Ignore
              }
            }
            clients.clear();
            rooms.clear();
            server.close(() => res());
          }),
      });
    });
  });
}

// Allow direct execution: node server/signalingServer.mjs
const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  startSignalingServer()
    .then((inst) => {
      console.log(`[BLAST BABLU!] Signalling server listening on ${inst.url} (health: ${inst.httpUrl}/health)`);
    })
    .catch((err) => {
      console.error('[BLAST BABLU!] Signalling server failed to start:', err);
      process.exit(1);
    });
}
