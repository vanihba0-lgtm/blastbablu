/**
 * Shared state store interface for BLAST BABLU! signalling.
 * - UpstashRedisRestStore: used on Vercel Hobby / Fluid Compute so multiple
 *   stateless function instances share rooms, presence, rate limits, and
 *   per-player signal inboxes without relying on process-local memory.
 * - MemoryStateStore: used for standalone local development and automated tests.
 */

const CLIENT_TTL_SEC = 120;
const ROOM_TTL_SEC = 3600;
const INBOX_TTL_SEC = 120;
const RATE_WINDOW_SEC = 10;

const KEY = {
  client: (id) => `bb:client:${id}`,
  clientsIndex: 'bb:clients',
  room: (id) => `bb:room:${id}`,
  roomsIndex: 'bb:rooms',
  inbox: (id) => `bb:inbox:${id}`,
  rate: (id) => `bb:rate:${id}`,
};

export class UpstashRedisRestStore {
  constructor(url, token) {
    this.url = url.replace(/\/+$/, '');
    this.token = token;
    this.kind = 'upstash-redis-rest';
  }

  async cmd(...args) {
    const res = await fetch(this.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(args),
    });
    if (!res.ok) {
      throw new Error(`Redis REST error: HTTP ${res.status}`);
    }
    const json = await res.json();
    if (json.error) {
      throw new Error(`Redis command failed: ${json.error}`);
    }
    return json.result;
  }

  async ping() {
    const r = await this.cmd('PING');
    return r === 'PONG';
  }

  async upsertClient(client) {
    const data = JSON.stringify({ ...client, lastSeenMs: Date.now() });
    await this.cmd('SET', KEY.client(client.playerId), data, 'EX', CLIENT_TTL_SEC);
    await this.cmd('SADD', KEY.clientsIndex, client.playerId);
  }

  async getClient(playerId) {
    const raw = await this.cmd('GET', KEY.client(playerId));
    return raw ? JSON.parse(raw) : null;
  }

  async removeClient(playerId) {
    await this.cmd('DEL', KEY.client(playerId));
    await this.cmd('SREM', KEY.clientsIndex, playerId);
  }

  async createRoom(room) {
    await this.cmd('SET', KEY.room(room.roomId), JSON.stringify(room), 'EX', ROOM_TTL_SEC);
    await this.cmd('SADD', KEY.roomsIndex, room.roomId);
  }

  async getRoom(roomId) {
    const raw = await this.cmd('GET', KEY.room(roomId));
    return raw ? JSON.parse(raw) : null;
  }

  async updateRoom(room) {
    await this.cmd('SET', KEY.room(room.roomId), JSON.stringify(room), 'EX', ROOM_TTL_SEC);
  }

  async deleteRoom(roomId) {
    await this.cmd('DEL', KEY.room(roomId));
    await this.cmd('SREM', KEY.roomsIndex, roomId);
  }

  async listRooms() {
    const ids = (await this.cmd('SMEMBERS', KEY.roomsIndex)) || [];
    const results = [];
    for (const id of ids) {
      const room = await this.getRoom(id);
      if (room) {
        results.push(room);
      } else {
        await this.cmd('SREM', KEY.roomsIndex, id);
      }
    }
    return results;
  }

  async countActiveClients() {
    const ids = (await this.cmd('SMEMBERS', KEY.clientsIndex)) || [];
    let count = 0;
    for (const id of ids) {
      const c = await this.getClient(id);
      if (c) count += 1;
      else await this.cmd('SREM', KEY.clientsIndex, id);
    }
    return count;
  }

  async enqueueInbox(playerId, message) {
    const key = KEY.inbox(playerId);
    await this.cmd('RPUSH', key, JSON.stringify(message));
    await this.cmd('EXPIRE', key, INBOX_TTL_SEC);
  }

  async multiExec(commands) {
    const res = await fetch(`${this.url}/multi-exec`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(commands),
    });
    if (!res.ok) {
      throw new Error(`Redis REST multi-exec error: HTTP ${res.status}`);
    }
    const json = await res.json();
    if (!Array.isArray(json)) {
      throw new Error('Unexpected Redis multi-exec response');
    }
    return json.map((entry) => {
      if (entry && entry.error) {
        throw new Error(`Redis transaction command failed: ${entry.error}`);
      }
      return entry?.result;
    });
  }

  async drainInbox(playerId) {
    const key = KEY.inbox(playerId);
    // Atomic LRANGE + DEL prevents losing ICE candidates / SDP answers pushed mid-drain
    const results = await this.multiExec([
      ['LRANGE', key, 0, -1],
      ['DEL', key],
    ]);
    const items = Array.isArray(results[0]) ? results[0] : [];
    return items.map((s) => JSON.parse(s));
  }

  async checkRateLimit(playerId, maxPerWindow = 120) {
    const key = KEY.rate(playerId);
    const count = await this.cmd('INCR', key);
    if (count === 1) {
      await this.cmd('EXPIRE', key, RATE_WINDOW_SEC);
    }
    return count <= maxPerWindow;
  }
}

export class MemoryStateStore {
  constructor() {
    this.kind = 'memory';
    this.clients = new Map();
    this.rooms = new Map();
    this.inboxes = new Map();
    this.rates = new Map();
  }

  async ping() {
    return true;
  }

  async upsertClient(client) {
    this.clients.set(client.playerId, { ...client, lastSeenMs: Date.now() });
  }

  async getClient(playerId) {
    const c = this.clients.get(playerId);
    if (!c) return null;
    if (Date.now() - c.lastSeenMs > CLIENT_TTL_SEC * 1000) {
      this.clients.delete(playerId);
      return null;
    }
    return { ...c };
  }

  async removeClient(playerId) {
    this.clients.delete(playerId);
  }

  async createRoom(room) {
    this.rooms.set(room.roomId, structuredClone(room));
  }

  async getRoom(roomId) {
    const r = this.rooms.get(roomId);
    return r ? structuredClone(r) : null;
  }

  async updateRoom(room) {
    this.rooms.set(room.roomId, structuredClone(room));
  }

  async deleteRoom(roomId) {
    this.rooms.delete(roomId);
  }

  async listRooms() {
    return Array.from(this.rooms.values()).map((r) => structuredClone(r));
  }

  async countActiveClients() {
    const now = Date.now();
    for (const [id, c] of this.clients.entries()) {
      if (now - c.lastSeenMs > CLIENT_TTL_SEC * 1000) {
        this.clients.delete(id);
      }
    }
    return this.clients.size;
  }

  async enqueueInbox(playerId, message) {
    const list = this.inboxes.get(playerId) ?? [];
    list.push(structuredClone(message));
    this.inboxes.set(playerId, list);
  }

  async drainInbox(playerId) {
    const list = this.inboxes.get(playerId) ?? [];
    this.inboxes.delete(playerId);
    return list.map((m) => structuredClone(m));
  }

  async checkRateLimit(playerId, maxPerWindow = 120) {
    const now = Date.now();
    const cur = this.rates.get(playerId);
    if (!cur || now - cur.start > RATE_WINDOW_SEC * 1000) {
      this.rates.set(playerId, { start: now, count: 1 });
      return true;
    }
    cur.count += 1;
    return cur.count <= maxPerWindow;
  }
}

export function createStateStoreFromEnv(env = process.env) {
  const url = env.UPSTASH_REDIS_REST_URL?.trim();
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (url && token) {
    return new UpstashRedisRestStore(url, token);
  }
  return new MemoryStateStore();
}
