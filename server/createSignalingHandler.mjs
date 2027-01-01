import crypto from 'node:crypto';
import { buildIceConfigFromEnv } from './signalingServer.mjs';

const MAX_PAYLOAD_BYTES = 64 * 1024;
const MAX_PLAYERS_PER_ROOM = 12;
const STALE_CLIENT_MS = 90_000;

function createRoomId() {
  return `rm_${crypto.randomBytes(6).toString('hex')}`;
}

function sanitizeNickname(raw) {
  if (typeof raw !== 'string') return 'Player';
  const cleaned = raw.trim().slice(0, 20);
  return cleaned.length > 0 ? cleaned : 'Player';
}

function roomToSummary(room) {
  return {
    roomId: room.roomId,
    hostPlayerId: room.hostPlayerId,
    hostNickname: room.hostNickname,
    playerCount: room.playerIds.length,
    maxPlayers: room.maxPlayers,
    transportMode: 'online',
    platform: room.hostPlatform || 'browser',
    status: room.status,
    discoveredAtMs: Date.now(),
  };
}

/**
 * Stateless, Redis-backed WebSocket signalling coordinator for Vercel Functions
 * (Fluid Compute, 300s max duration) and multi-instance deployments.
 *
 * No durable room or presence state is stored in process memory.
 * Cross-instance messages (PEER_JOINED, PEER_LEFT, SIGNAL, HOST_DISCONNECTED)
 * are delivered locally if the target socket is on this instance, otherwise
 * queued in the target's shared Redis inbox.
 */
export function createDistributedSignalingCoordinator({ store, env = process.env }) {
  const iceConfig = buildIceConfigFromEnv(env);
  /** @type {Map<string, { send: (msg: unknown) => void }>} */
  const localSockets = new Map();

  async function deliver(playerId, payload) {
    const local = localSockets.get(playerId);
    if (local) {
      local.send(payload);
      return;
    }
    await store.enqueueInbox(playerId, payload);
  }

  async function cleanupStaleRoomMembers(room) {
    const now = Date.now();
    const alive = [];
    for (const pid of room.playerIds) {
      const c = await store.getClient(pid);
      if (c && now - c.lastSeenMs <= STALE_CLIENT_MS) {
        alive.push(pid);
      }
    }
    if (alive.length !== room.playerIds.length) {
      room.playerIds = alive;
      if (alive.length === 0 || !alive.includes(room.hostPlayerId)) {
        await store.deleteRoom(room.roomId);
        return null;
      }
      await store.updateRoom(room);
    }
    return room;
  }

  async function listOpenRooms() {
    const rooms = await store.listRooms();
    const open = [];
    for (const r of rooms) {
      const live = await cleanupStaleRoomMembers(r);
      if (live && live.status === 'lobby' && live.playerIds.length < live.maxPlayers) {
        open.push(roomToSummary(live));
      }
    }
    return open;
  }

  async function leaveRoom(client, reason = 'left') {
    if (!client.roomId) return;
    const oldRoomId = client.roomId;
    client.roomId = null;
    await store.upsertClient(client);

    const room = await store.getRoom(oldRoomId);
    if (!room) return;

    room.playerIds = room.playerIds.filter((id) => id !== client.playerId);

    if (room.hostPlayerId === client.playerId) {
      for (const peerId of room.playerIds) {
        const peer = await store.getClient(peerId);
        if (peer) {
          peer.roomId = null;
          await store.upsertClient(peer);
        }
        await deliver(peerId, {
          type: 'HOST_DISCONNECTED',
          roomId: oldRoomId,
          reason: reason === 'timeout' ? 'Host connection timed out.' : 'Host closed the room.',
        });
      }
      await store.deleteRoom(oldRoomId);
    } else {
      await store.updateRoom(room);
      await deliver(room.hostPlayerId, {
        type: 'PEER_LEFT',
        roomId: oldRoomId,
        peerId: client.playerId,
        playerCount: room.playerIds.length,
      });
      for (const peerId of room.playerIds) {
        if (peerId !== room.hostPlayerId) {
          await deliver(peerId, {
            type: 'ROOM_UPDATED',
            roomId: oldRoomId,
            playerCount: room.playerIds.length,
            maxPlayers: room.maxPlayers,
          });
        }
      }
    }
  }

  async function createRoomFor(client, send) {
    if (client.roomId) {
      await leaveRoom(client, 'switched_room');
    }
    const room = {
      roomId: createRoomId(),
      hostPlayerId: client.playerId,
      hostNickname: client.nickname,
      hostPlatform: client.platform,
      maxPlayers: MAX_PLAYERS_PER_ROOM,
      status: 'lobby',
      playerIds: [client.playerId],
      createdAtMs: Date.now(),
    };
    await store.createRoom(room);
    client.roomId = room.roomId;
    await store.upsertClient(client);

    send({
      type: 'ROOM_ASSIGNED',
      roomId: room.roomId,
      hostPlayerId: client.playerId,
      isHost: true,
      playerCount: 1,
      maxPlayers: room.maxPlayers,
    });
    return room;
  }

  async function joinRoomFor(client, roomId, send) {
    const rawRoom = await store.getRoom(roomId);
    if (!rawRoom) {
      send({ type: 'ERROR', code: 'ROOM_NOT_FOUND', message: 'That match is no longer available.' });
      return false;
    }
    const room = await cleanupStaleRoomMembers(rawRoom);
    if (!room) {
      send({ type: 'ERROR', code: 'ROOM_EXPIRED', message: 'Host disconnected — this room has expired.' });
      return false;
    }
    if (room.playerIds.includes(client.playerId) && client.roomId === roomId) {
      send({
        type: 'ROOM_ASSIGNED',
        roomId,
        hostPlayerId: room.hostPlayerId,
        isHost: room.hostPlayerId === client.playerId,
        playerCount: room.playerIds.length,
        maxPlayers: room.maxPlayers,
      });
      return true;
    }
    if (room.status !== 'lobby') {
      send({ type: 'ERROR', code: 'MATCH_IN_PROGRESS', message: 'That match has already started.' });
      return false;
    }
    if (room.playerIds.length >= room.maxPlayers) {
      send({ type: 'ERROR', code: 'ROOM_FULL', message: `Match is full (maximum ${room.maxPlayers} players).` });
      return false;
    }

    if (client.roomId && client.roomId !== roomId) {
      await leaveRoom(client, 'switched_room');
    }

    if (!room.playerIds.includes(client.playerId)) {
      room.playerIds.push(client.playerId);
    }
    await store.updateRoom(room);
    client.roomId = roomId;
    await store.upsertClient(client);

    send({
      type: 'ROOM_ASSIGNED',
      roomId,
      hostPlayerId: room.hostPlayerId,
      isHost: room.hostPlayerId === client.playerId,
      playerCount: room.playerIds.length,
      maxPlayers: room.maxPlayers,
    });

    if (room.hostPlayerId !== client.playerId) {
      await deliver(room.hostPlayerId, {
        type: 'PEER_JOINED',
        roomId,
        peerId: client.playerId,
        nickname: client.nickname,
        characterId: client.characterId,
        inputMode: client.inputMode,
        playerCount: room.playerIds.length,
      });
    }
    return true;
  }

  function registerLocalSocket(playerId, send) {
    localSockets.set(playerId, { send });
  }

  function unregisterLocalSocket(playerId) {
    localSockets.delete(playerId);
  }

  async function drainPending(playerId, send) {
    const queued = await store.drainInbox(playerId);
    for (const msg of queued) {
      send(msg);
    }
  }

  async function handleMessage(conn, rawText) {
    const send = (payload) => conn.send(payload);
    if (typeof rawText !== 'string' || rawText.length > MAX_PAYLOAD_BYTES) {
      send({ type: 'ERROR', code: 'PAYLOAD_TOO_LARGE', message: 'Message exceeds size limit.' });
      return;
    }

    let msg;
    try {
      msg = JSON.parse(rawText);
    } catch {
      send({ type: 'ERROR', code: 'BAD_JSON', message: 'Malformed JSON message.' });
      return;
    }

    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') {
      send({ type: 'ERROR', code: 'BAD_MESSAGE', message: 'Missing message type.' });
      return;
    }

    const rateKey = conn.playerId || conn.connId;
    const allowed = await store.checkRateLimit(rateKey);
    if (!allowed) {
      send({ type: 'ERROR', code: 'RATE_LIMITED', message: 'Too many requests. Please slow down.' });
      return;
    }

    if (msg.type === 'PING') {
      if (conn.playerId) {
        const existing = await store.getClient(conn.playerId);
        if (existing) {
          existing.lastSeenMs = Date.now();
          await store.upsertClient(existing);
        }
        await drainPending(conn.playerId, send);
      }
      send({ type: 'PONG', ts: Date.now() });
      return;
    }

    if (msg.type === 'REGISTER') {
      const playerId =
        typeof msg.playerId === 'string' && msg.playerId.trim().length > 0
          ? msg.playerId.trim().slice(0, 48)
          : `P-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

      if (conn.playerId && conn.playerId !== playerId) {
        unregisterLocalSocket(conn.playerId);
      }

      const prev = await store.getClient(playerId);
      const client = {
        playerId,
        nickname: sanitizeNickname(msg.nickname),
        characterId: typeof msg.characterId === 'string' ? msg.characterId.slice(0, 24) : 'PLAYER_001',
        inputMode: msg.inputMode === 'mobile' ? 'mobile' : 'desktop',
        platform:
          msg.platform === 'android' || msg.platform === 'windows' ? msg.platform : 'browser',
        roomId: null,
        lastSeenMs: Date.now(),
      };

      // Support seamless reconnect across Vercel Fluid Compute instances (300s rotate)
      const resumeRoomId =
        typeof msg.resumeRoomId === 'string' && msg.resumeRoomId.length > 0
          ? msg.resumeRoomId
          : prev?.roomId ?? null;

      if (resumeRoomId) {
        const room = await store.getRoom(resumeRoomId);
        if (room && room.playerIds.includes(playerId)) {
          client.roomId = resumeRoomId;
        }
      }

      conn.playerId = playerId;
      registerLocalSocket(playerId, send);
      await store.upsertClient(client);

      send({
        type: 'REGISTERED',
        playerId,
        resumedRoomId: client.roomId,
        iceServers: iceConfig.iceServers,
        hasTurn: iceConfig.hasTurn,
        rooms: await listOpenRooms(),
      });

      await drainPending(playerId, send);
      return;
    }

    if (!conn.playerId) {
      send({ type: 'ERROR', code: 'NOT_REGISTERED', message: 'Client must REGISTER first.' });
      return;
    }

    const client = await store.getClient(conn.playerId);
    if (!client) {
      send({ type: 'ERROR', code: 'SESSION_EXPIRED', message: 'Session expired. Re-registering.' });
      return;
    }

    if (msg.type === 'LIST_ROOMS') {
      send({ type: 'ROOM_LIST', rooms: await listOpenRooms() });
      return;
    }

    if (msg.type === 'CREATE_ROOM') {
      await createRoomFor(client, send);
      return;
    }

    if (msg.type === 'JOIN_ROOM') {
      if (typeof msg.roomId !== 'string' || !msg.roomId) {
        send({ type: 'ERROR', code: 'INVALID_ROOM', message: 'Missing room identifier.' });
        return;
      }
      await joinRoomFor(client, msg.roomId, send);
      return;
    }

    if (msg.type === 'FIND_MATCH') {
      const rooms = await store.listRooms();
      const candidates = [];
      for (const r of rooms) {
        const live = await cleanupStaleRoomMembers(r);
        if (
          live &&
          live.status === 'lobby' &&
          live.playerIds.length < live.maxPlayers &&
          live.hostPlayerId !== client.playerId
        ) {
          candidates.push(live);
        }
      }
      candidates.sort((a, b) => b.playerIds.length - a.playerIds.length);
      if (candidates.length > 0) {
        const ok = await joinRoomFor(client, candidates[0].roomId, send);
        if (ok) return;
      }
      await createRoomFor(client, send);
      return;
    }

    if (msg.type === 'LEAVE_ROOM' || msg.type === 'CANCEL_MATCH') {
      await leaveRoom(client, 'left');
      send({ type: 'LEFT_ROOM' });
      return;
    }

    if (msg.type === 'SET_ROOM_STATUS') {
      if (!client.roomId) return;
      const room = await store.getRoom(client.roomId);
      if (!room || room.hostPlayerId !== client.playerId) return;
      if (msg.status === 'active' || msg.status === 'lobby') {
        room.status = msg.status;
        await store.updateRoom(room);
      }
      return;
    }

    if (msg.type === 'SIGNAL') {
      if (!client.roomId) {
        send({ type: 'ERROR', code: 'NOT_IN_ROOM', message: 'Cannot relay signal outside a room.' });
        return;
      }
      const room = await store.getRoom(client.roomId);
      if (!room) return;
      const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
      if (!targetId || !room.playerIds.includes(targetId)) {
        send({ type: 'ERROR', code: 'TARGET_NOT_FOUND', message: 'Target peer not in your room.' });
        return;
      }
      await deliver(targetId, {
        type: 'SIGNAL',
        fromId: client.playerId,
        roomId: client.roomId,
        signal: msg.signal,
      });
      return;
    }

    send({ type: 'ERROR', code: 'UNKNOWN_TYPE', message: `Unsupported message type: ${msg.type}` });
  }

  async function handleClose(conn) {
    if (!conn.playerId) return;
    unregisterLocalSocket(conn.playerId);
    // Do NOT delete the room immediately on WS close during a 5-minute Vercel rotation.
    // Explicit LEAVE_ROOM / CANCEL_MATCH removes immediately; silent drops expire via TTL.
    const existing = await store.getClient(conn.playerId);
    if (existing) {
      existing.lastSeenMs = Date.now();
      await store.upsertClient(existing);
    }
  }

  return {
    store,
    iceConfig,
    handleMessage,
    handleClose,
    drainPending,
    listOpenRooms,
  };
}
