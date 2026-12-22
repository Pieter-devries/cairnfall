#!/usr/bin/env node
/**
 * Zero-dependency pure Node v22 RFC-6455 WebSocket Room Server for Cairnfall Multiplayer.
 * Owned by @code-multiplayer-rust.
 *
 * Usage:
 *   - Attach to an existing HTTP server: `attachMultiplayerServer(httpServer)`
 *   - Run standalone: `PORT=4174 node scripts/multiplayer-server.ts`
 */

import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import type { Duplex } from 'node:stream';
import { fileURLToPath } from 'node:url';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const WS_PATH = '/ws';
const MAX_PLAYERS = 4;
const MAX_FRAME_BYTES = 64 * 1024; // 64KB hard limit
const MAX_ROOM_CODE_LEN = 8;
const MAX_NAME_LEN = 24;

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface DecodedFrame {
  opcode: number;
  payload: Buffer;
}

export interface DecodeResult {
  frames: DecodedFrame[];
  error: { code: number; reason: string } | null;
}

export interface MultiplayerServerOptions {
  wsPath?: string;
  maxFrameBytes?: number;
}

interface RoomPlayer {
  id: string;
  name: string;
  factionId: number;
  isAi: boolean;
  aiStyle: number;
  client: WsClient | null;
}

interface WsClient {
  id: string;
  shortId: number;
  socket: Duplex;
  roomCode: string | null;
  slot: number;
  closed: boolean;
  decoder: FrameDecoder;
}

interface Room {
  code: string;
  hostId: string | null;
  started: boolean;
  moduleFlags: number;
  seed: number;
  tick: number;
  seq: number;
  players: RoomPlayer[];
  peers: Set<WsClient>;
}

export interface MultiplayerServerHandle {
  rooms: Map<string, Room>;
  clients: Set<WsClient>;
  close(): void;
}

// ---------------------------------------------------------------------------
// RFC-6455 Frame Codec (unmasked server frames, masked client frames)
// ---------------------------------------------------------------------------

/**
 * Encodes a single unmasked server WebSocket frame.
 */
export function encodeFrame(opcode: number, payload: Buffer | Uint8Array | string = Buffer.alloc(0)): Buffer {
  const buf = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  const len = buf.length;
  let header: Buffer;

  if (len <= 125) {
    header = Buffer.allocUnsafe(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = len;
  } else if (len <= 0xffff) {
    header = Buffer.allocUnsafe(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }

  return Buffer.concat([header, buf]);
}

function encodeCloseFrame(code = 1000, reason = ''): Buffer {
  const reasonBuf = Buffer.from(String(reason).slice(0, 120), 'utf8');
  const payload = Buffer.allocUnsafe(2 + reasonBuf.length);
  payload.writeUInt16BE(code, 0);
  reasonBuf.copy(payload, 2);
  return encodeFrame(0x8, payload);
}

/**
 * Incremental RFC-6455 client-frame parser supporting 7-bit, 16-bit (126), and 64-bit (127)
 * lengths, masking, fragmentation, ping/pong, close, and a strict 64KB frame limit.
 */
class FrameDecoder {
  private maxBytes: number;
  private buffer: Buffer = Buffer.alloc(0);
  private fragments: Buffer[] = [];
  private fragmentOpcode: number | null = null;
  private fragmentBytes = 0;

  constructor({ maxBytes = MAX_FRAME_BYTES }: { maxBytes?: number } = {}) {
    this.maxBytes = maxBytes;
  }

  push(chunk: Buffer): DecodeResult {
    this.buffer = this.buffer.length === 0 ? chunk : Buffer.concat([this.buffer, chunk]);
    const frames: DecodedFrame[] = [];

    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (!masked) {
        return { frames, error: { code: 1002, reason: 'Client frames must be masked' } };
      }

      if (payloadLen === 126) {
        if (this.buffer.length < 4) break;
        payloadLen = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this.buffer.length < 10) break;
        const bigLen = this.buffer.readBigUInt64BE(2);
        if (bigLen > BigInt(this.maxBytes)) {
          return { frames, error: { code: 1009, reason: 'Frame exceeds 64KB limit' } };
        }
        payloadLen = Number(bigLen);
        offset = 10;
      }

      if (payloadLen > this.maxBytes) {
        return { frames, error: { code: 1009, reason: 'Frame exceeds 64KB limit' } };
      }

      const totalFrameLen = offset + 4 + payloadLen;
      if (this.buffer.length < totalFrameLen) break;

      const mask = this.buffer.subarray(offset, offset + 4);
      const maskedPayload = this.buffer.subarray(offset + 4, totalFrameLen);
      const payload = Buffer.allocUnsafe(payloadLen);
      for (let i = 0; i < payloadLen; i++) {
        payload[i] = maskedPayload[i] ^ mask[i & 3];
      }

      this.buffer = this.buffer.subarray(totalFrameLen);

      // Control frames (ping/pong/close) may arrive interleaved between fragments.
      if (opcode >= 0x8) {
        if (!fin || payloadLen > 125) {
          return { frames, error: { code: 1002, reason: 'Invalid control frame' } };
        }
        frames.push({ opcode, payload });
        continue;
      }

      // Data frame reassembly
      if (opcode === 0x0) {
        if (this.fragmentOpcode === null) {
          return { frames, error: { code: 1002, reason: 'Unexpected continuation frame' } };
        }
        this.fragmentBytes += payload.length;
        if (this.fragmentBytes > this.maxBytes) {
          return { frames, error: { code: 1009, reason: 'Message exceeds 64KB limit' } };
        }
        this.fragments.push(payload);
        if (fin) {
          frames.push({ opcode: this.fragmentOpcode, payload: Buffer.concat(this.fragments) });
          this.fragments = [];
          this.fragmentOpcode = null;
          this.fragmentBytes = 0;
        }
      } else if (opcode === 0x1 || opcode === 0x2) {
        if (this.fragmentOpcode !== null) {
          return { frames, error: { code: 1002, reason: 'Interleaved data frame' } };
        }
        if (fin) {
          frames.push({ opcode, payload });
        } else {
          this.fragmentOpcode = opcode;
          this.fragments = [payload];
          this.fragmentBytes = payload.length;
        }
      } else {
        return { frames, error: { code: 1003, reason: 'Unsupported opcode' } };
      }
    }

    return { frames, error: null };
  }
}

// ---------------------------------------------------------------------------
// Room & Lockstep Relay State
// ---------------------------------------------------------------------------

function generateRoomCode(existingRooms: Map<string, Room>): string {
  for (let attempt = 0; attempt < 64; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) {
      code += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
    }
    if (!existingRooms.has(code)) return code;
  }
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

function clampInt(value: unknown, min: number, max: number, fallback: number = min): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(n)));
}

function sanitizeName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().slice(0, MAX_NAME_LEN);
  return trimmed || fallback;
}

function normalizeRoomCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toUpperCase();
  if (code.length < 3 || code.length > MAX_ROOM_CODE_LEN || !/^[A-Z0-9]+$/.test(code)) {
    return null;
  }
  return code;
}

/**
 * Attaches the Cairnfall WebSocket multiplayer room server to an `http.Server` on `/ws`.
 */
export function attachMultiplayerServer(
  httpServer: http.Server,
  options: MultiplayerServerOptions = {},
): MultiplayerServerHandle {
  const wsPath = options.wsPath || WS_PATH;
  const maxFrameBytes = options.maxFrameBytes || MAX_FRAME_BYTES;

  const rooms = new Map<string, Room>();
  const clients = new Set<WsClient>();
  const openSockets = new Set<Duplex>();
  let nextClientSeq = 1;
  let nextAiSeq = 1;

  function sendRaw(client: WsClient, buf: Buffer): void {
    if (client.closed || client.socket.destroyed) return;
    try {
      client.socket.write(buf);
    } catch {
      client.closed = true;
    }
  }

  function sendJson(client: WsClient, obj: Record<string, unknown>): void {
    if (client.closed) return;
    sendRaw(client, encodeFrame(0x1, Buffer.from(JSON.stringify(obj), 'utf8')));
  }

  function sendError(client: WsClient, code: string, message: string): void {
    sendJson(client, { type: 'error', code, message });
  }

  function closeClient(
    client: WsClient,
    code = 1000,
    reason = '',
    { immediate = false }: { immediate?: boolean } = {},
  ): void {
    if (client.closed) {
      if (immediate && !client.socket.destroyed) client.socket.destroy();
      return;
    }
    client.closed = true;
    try {
      const frame = encodeCloseFrame(code, reason);
      if (immediate) {
        client.socket.write(frame);
        client.socket.destroy();
      } else {
        client.socket.end(frame);
        // Prevent half-open sockets (e.g. after 1009 oversized-frame reject) from leaking FDs.
        const sock = client.socket;
        const killer = setTimeout(() => {
          if (!sock.destroyed) sock.destroy();
        }, 250);
        if (typeof killer.unref === 'function') killer.unref();
      }
    } catch {
      client.socket.destroy();
    }
    cleanupClient(client);
  }

  function serializeRoom(room: Room): Record<string, unknown> {
    return {
      roomCode: room.code,
      hostId: room.hostId,
      started: room.started,
      moduleFlags: room.moduleFlags,
      seed: room.seed,
      tick: room.tick,
      players: room.players.map((p, idx) => ({
        slot: idx,
        id: p.id,
        name: p.name,
        factionId: p.factionId,
        isAi: p.isAi,
        aiStyle: p.aiStyle,
      })),
    };
  }

  function broadcast(room: Room, obj: Record<string, unknown>): void {
    const frame = encodeFrame(0x1, Buffer.from(JSON.stringify(obj), 'utf8'));
    for (const member of room.peers) {
      sendRaw(member, frame);
    }
  }

  function reindexSlots(room: Room): void {
    room.players.forEach((p, idx) => {
      if (!p.isAi && p.client) {
        p.client.slot = idx;
      }
    });
  }

  function leaveCurrentRoom(client: WsClient, { notify = true }: { notify?: boolean } = {}): void {
    const code = client.roomCode;
    if (!code) return;
    client.roomCode = null;
    const prevSlot = client.slot;
    client.slot = -1;

    const room = rooms.get(code);
    if (!room) return;

    room.peers.delete(client);
    const pIdx = room.players.findIndex((p) => !p.isAi && p.id === client.id);
    if (pIdx !== -1 && !room.started) {
      room.players.splice(pIdx, 1);
      reindexSlots(room);
    }

    if (room.peers.size === 0) {
      rooms.delete(code);
      return;
    }

    // Promote a new human host if host departed.
    if (room.hostId === client.id) {
      const nextHuman = room.peers.values().next().value as WsClient | undefined;
      room.hostId = nextHuman ? nextHuman.id : null;
    }

    if (notify) {
      broadcast(room, {
        type: 'player_left',
        roomCode: room.code,
        playerId: client.id,
        slot: prevSlot,
      });
      broadcast(room, {
        type: 'room_state',
        ...serializeRoom(room),
      });
    }
  }

  function cleanupClient(client: WsClient): void {
    if (!clients.has(client)) return;
    clients.delete(client);
    leaveCurrentRoom(client, { notify: true });
  }

  function handleMessage(client: WsClient, rawMsg: unknown): void {
    if (!rawMsg || typeof rawMsg !== 'object' || Array.isArray(rawMsg)) {
      sendError(client, 'BAD_MESSAGE', 'Expected JSON object');
      return;
    }

    const msg = rawMsg as Record<string, unknown>;
    const type = typeof msg.type === 'string' ? msg.type : '';

    switch (type) {
      case 'create_room': {
        leaveCurrentRoom(client, { notify: true });
        const code = generateRoomCode(rooms);
        const factionId = clampInt(msg.factionId, 0, 3, 0);
        const moduleFlags = clampInt(msg.moduleFlags, 0, 0xffffffff, 0) >>> 0;
        const name = sanitizeName(msg.name, `Player ${client.shortId}`);

        const room: Room = {
          code,
          hostId: client.id,
          started: false,
          moduleFlags,
          seed: 0,
          tick: 0,
          seq: 0,
          players: [
            {
              id: client.id,
              name,
              factionId,
              isAi: false,
              aiStyle: 0,
              client,
            },
          ],
          peers: new Set([client]),
        };

        rooms.set(code, room);
        client.roomCode = code;
        client.slot = 0;

        sendJson(client, { type: 'room_created', roomCode: code, slot: 0, playerId: client.id });
        broadcast(room, { type: 'room_state', ...serializeRoom(room) });
        break;
      }

      case 'join_room': {
        const code = normalizeRoomCode(msg.roomCode);
        if (!code) {
          sendError(client, 'ROOM_NOT_FOUND', 'Invalid room code');
          return;
        }
        const room = rooms.get(code);
        if (!room) {
          sendError(client, 'ROOM_NOT_FOUND', `Room ${code} does not exist`);
          return;
        }
        if (room.started) {
          sendError(client, 'MATCH_STARTED', 'Match already in progress');
          return;
        }
        if (room.players.length >= MAX_PLAYERS) {
          sendError(client, 'ROOM_FULL', 'Room is full');
          return;
        }

        leaveCurrentRoom(client, { notify: true });

        const factionId = clampInt(msg.factionId, 0, 3, room.players.length % 4);
        const name = sanitizeName(msg.name, `Player ${client.shortId}`);
        const slot = room.players.length;

        room.players.push({
          id: client.id,
          name,
          factionId,
          isAi: false,
          aiStyle: 0,
          client,
        });
        room.peers.add(client);
        client.roomCode = code;
        client.slot = slot;

        sendJson(client, { type: 'room_joined', roomCode: code, slot, playerId: client.id });
        broadcast(room, { type: 'room_state', ...serializeRoom(room) });
        break;
      }

      case 'add_ai': {
        const room = client.roomCode ? rooms.get(client.roomCode) : null;
        if (!room) {
          sendError(client, 'NOT_IN_ROOM', 'Must be in a room');
          return;
        }
        if (room.hostId !== client.id) {
          sendError(client, 'HOST_ONLY', 'Only host can add AI slots');
          return;
        }
        if (room.started) {
          sendError(client, 'MATCH_STARTED', 'Cannot edit lobby after start');
          return;
        }
        if (room.players.length >= MAX_PLAYERS) {
          sendError(client, 'ROOM_FULL', 'Room is full');
          return;
        }

        const aiStyle = clampInt(msg.aiStyle, 0, 3, 0);
        const factionId = clampInt(msg.factionId, 0, 3, room.players.length % 4);
        const styleNames = ['Architect', 'Rusher', 'Alchemist', 'Brutal'];
        const aiId = `ai-${nextAiSeq++}`;

        room.players.push({
          id: aiId,
          name: `AI ${styleNames[aiStyle]}`,
          factionId,
          isAi: true,
          aiStyle,
          client: null,
        });
        broadcast(room, { type: 'room_state', ...serializeRoom(room) });
        break;
      }

      case 'remove_ai': {
        const room = client.roomCode ? rooms.get(client.roomCode) : null;
        if (!room) {
          sendError(client, 'NOT_IN_ROOM', 'Must be in a room');
          return;
        }
        if (room.hostId !== client.id) {
          sendError(client, 'HOST_ONLY', 'Only host can remove AI slots');
          return;
        }
        if (room.started) {
          sendError(client, 'MATCH_STARTED', 'Cannot edit lobby after start');
          return;
        }

        const slot = clampInt(msg.slot, 0, room.players.length - 1, -1);
        if (slot < 0 || !room.players[slot]?.isAi) {
          sendError(client, 'INVALID_SLOT', 'Target slot is not an AI player');
          return;
        }

        room.players.splice(slot, 1);
        reindexSlots(room);
        broadcast(room, { type: 'room_state', ...serializeRoom(room) });
        break;
      }

      case 'set_order': {
        const room = client.roomCode ? rooms.get(client.roomCode) : null;
        if (!room || client.slot < 0) {
          sendError(client, 'NOT_IN_ROOM', 'Must be seated in a room');
          return;
        }
        if (room.started) {
          sendError(client, 'MATCH_STARTED', 'Cannot change order after start');
          return;
        }
        const entry = room.players[client.slot];
        if (!entry || entry.id !== client.id) {
          sendError(client, 'NOT_IN_ROOM', 'Invalid seat');
          return;
        }
        entry.factionId = clampInt(msg.factionId, 0, 3, entry.factionId);
        broadcast(room, { type: 'room_state', ...serializeRoom(room) });
        break;
      }

      case 'set_modules': {
        const room = client.roomCode ? rooms.get(client.roomCode) : null;
        if (!room) {
          sendError(client, 'NOT_IN_ROOM', 'Must be in a room');
          return;
        }
        if (room.hostId !== client.id) {
          sendError(client, 'HOST_ONLY', 'Only host can toggle modules');
          return;
        }
        if (room.started) {
          sendError(client, 'MATCH_STARTED', 'Cannot change modules after start');
          return;
        }
        const flags = Number(msg.moduleFlags);
        if (!Number.isInteger(flags) || flags < 0 || flags > 0xffffffff) {
          sendError(client, 'INVALID_MODULES', 'moduleFlags must be a u32 integer');
          return;
        }
        room.moduleFlags = flags >>> 0;
        broadcast(room, { type: 'room_state', ...serializeRoom(room) });
        break;
      }

      case 'start_match': {
        const room = client.roomCode ? rooms.get(client.roomCode) : null;
        if (!room) {
          sendError(client, 'NOT_IN_ROOM', 'Must be in a room');
          return;
        }
        if (room.hostId !== client.id) {
          sendError(client, 'HOST_ONLY', 'Only host can start match');
          return;
        }
        if (room.started) {
          sendError(client, 'MATCH_STARTED', 'Match already started');
          return;
        }
        if (room.players.length < 2) {
          sendError(client, 'NEED_PLAYERS', 'At least 2 players required to start');
          return;
        }

        room.started = true;
        room.tick = 0;
        room.seq = 0;
        const providedSeed = Number(msg.seed);
        room.seed = Number.isInteger(providedSeed)
          ? (providedSeed >>> 0)
          : crypto.randomBytes(4).readUInt32BE(0);

        broadcast(room, {
          type: 'match_started',
          ...serializeRoom(room),
        });
        break;
      }

      case 'cmd': {
        const room = client.roomCode ? rooms.get(client.roomCode) : null;
        if (!room || !room.started || client.slot < 0) {
          sendError(
            client,
            'NOT_IN_MATCH',
            'Commands allowed only for seated players in active match',
          );
          return;
        }
        const seated = room.players[client.slot];
        if (!seated || seated.isAi || seated.id !== client.id) {
          sendError(client, 'NOT_IN_MATCH', 'Spectators or outsiders cannot send commands');
          return;
        }
        const action = typeof msg.action === 'string' ? msg.action.trim() : '';
        if (!action || action.length > 32) {
          sendError(client, 'INVALID_CMD', 'Command action must be a short string');
          return;
        }

        let payload: Record<string, unknown>;
        if (msg.payload && typeof msg.payload === 'object' && !Array.isArray(msg.payload)) {
          payload = msg.payload as Record<string, unknown>;
        } else {
          const { type: _t, action: _a, ...rest } = msg;
          payload = rest;
        }

        room.tick += 1;
        room.seq += 1;

        broadcast(room, {
          type: 'cmd',
          roomCode: room.code,
          tick: room.tick,
          seq: room.seq,
          playerId: client.slot,
          senderId: client.id,
          action,
          payload,
        });
        break;
      }

      case 'leave_room': {
        if (!client.roomCode) {
          sendError(client, 'NOT_IN_ROOM', 'Not currently in a room');
          return;
        }
        leaveCurrentRoom(client, { notify: true });
        sendJson(client, { type: 'room_left' });
        break;
      }

      default:
        sendError(client, 'UNKNOWN_TYPE', `Unknown message type: ${type || '(empty)'}`);
        break;
    }
  }

  function onUpgrade(req: http.IncomingMessage, socket: Duplex, head: Buffer): void {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(req.url || '/', 'http://localhost');
    } catch {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }

    if (parsedUrl.pathname !== wsPath) {
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }

    const upgrade = String(req.headers.upgrade || '').toLowerCase();
    const connection = String(req.headers.connection || '').toLowerCase();
    const wsKey = req.headers['sec-websocket-key'];
    if (
      upgrade !== 'websocket' ||
      !connection.includes('upgrade') ||
      typeof wsKey !== 'string' ||
      wsKey.trim() === ''
    ) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }

    const accept = crypto
      .createHash('sha1')
      .update(wsKey.trim() + WS_GUID)
      .digest('base64');

    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${accept}`,
        '\r\n',
      ].join('\r\n'),
    );

    const shortId = nextClientSeq++;
    const client: WsClient = {
      id: `p-${shortId}`,
      shortId,
      socket,
      roomCode: null,
      slot: -1,
      closed: false,
      decoder: new FrameDecoder({ maxBytes: maxFrameBytes }),
    };
    clients.add(client);
    openSockets.add(socket);

    function consumeChunk(chunk: Buffer): void {
      if (client.closed) return;
      const { frames, error } = client.decoder.push(chunk);
      for (const frame of frames) {
        if (frame.opcode === 0x8) {
          closeClient(client, 1000, 'Bye');
          return;
        }
        if (frame.opcode === 0x9) {
          // Ping -> Pong
          sendRaw(client, encodeFrame(0xA, frame.payload));
          continue;
        }
        if (frame.opcode === 0xA) {
          continue;
        }
        if (frame.opcode === 0x2) {
          sendError(client, 'BINARY_UNSUPPORTED', 'Use UTF-8 JSON text frames');
          continue;
        }
        if (frame.opcode === 0x1) {
          let parsed: unknown;
          try {
            parsed = JSON.parse(frame.payload.toString('utf8'));
          } catch {
            sendError(client, 'BAD_JSON', 'Malformed JSON payload');
            continue;
          }
          handleMessage(client, parsed);
        }
      }
      if (error) {
        closeClient(client, error.code, error.reason);
      }
    }

    if (head && head.length > 0) {
      consumeChunk(head);
    }

    socket.on('data', consumeChunk);
    socket.on('end', () => cleanupClient(client));
    socket.on('close', () => {
      openSockets.delete(socket);
      cleanupClient(client);
    });
    socket.on('error', () => {
      openSockets.delete(socket);
      cleanupClient(client);
    });
  }

  httpServer.on('upgrade', onUpgrade);

  return {
    rooms,
    clients,
    close(): void {
      httpServer.off('upgrade', onUpgrade);
      for (const client of Array.from(clients)) {
        closeClient(client, 1001, 'Server shutting down', { immediate: true });
      }
      for (const socket of Array.from(openSockets)) {
        if (!socket.destroyed) socket.destroy();
      }
      openSockets.clear();
    },
  };
}

// Standalone execution: `PORT=4174 node scripts/multiplayer-server.ts`
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4174);
  const host = process.env.HOST || '127.0.0.1';
  const server = http.createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, wsPath: WS_PATH }));
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
  });
  attachMultiplayerServer(server);
  server.listen(port, host, () => {
    console.log(`Cairnfall multiplayer WS server listening on ws://${host}:${port}${WS_PATH}`);
  });
}
