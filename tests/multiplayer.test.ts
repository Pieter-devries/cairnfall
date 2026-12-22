/**
 * Integration tests for Cairnfall's zero-dependency RFC-6455 WebSocket room server.
 * Owned by @code-multiplayer-rust.
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { attachMultiplayerServer } from '../scripts/multiplayer-server.ts';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

interface WsMsg {
  type: string;
  [key: string]: unknown;
}

interface WsPlayer {
  id: string;
  name: string;
  factionId: number;
  isAi: boolean;
  aiStyle: number;
}

interface RoomStateMsg extends WsMsg {
  players: WsPlayer[];
  moduleFlags: number;
  hostId: string;
}

interface MatchStartedMsg extends WsMsg {
  seed: number;
  players: WsPlayer[];
}

interface CmdMsg extends WsMsg {
  seq: number;
  tick: number;
  playerId: number;
  action: string;
  payload: Record<string, unknown>;
}

interface InboxItem {
  opcode: number;
  json?: WsMsg;
  payload?: Buffer;
}

interface CloseInfo {
  code: number;
  reason: string;
}

interface Waiter {
  predicate: (item: InboxItem) => boolean;
  resolve: (item: InboxItem) => void;
}

interface WsClient {
  sendJson: (obj: Record<string, unknown>) => void;
  sendRawText: (text: string) => void;
  sendPing: (data?: string) => void;
  nextJson: <T extends WsMsg = WsMsg>(
    predicate?: (m: T) => boolean,
    timeoutMs?: number,
  ) => Promise<T>;
  nextPong: (timeoutMs?: number) => Promise<Buffer>;
  waitClose: (timeoutMs?: number) => Promise<CloseInfo>;
  close: () => void;
  destroy: () => void;
}

function encodeClientFrame(opcode: number, payloadBuf: Buffer | Uint8Array): Buffer {
  const payload = Buffer.isBuffer(payloadBuf) ? payloadBuf : Buffer.from(payloadBuf);
  const len = payload.length;
  const mask = crypto.randomBytes(4);
  let header: Buffer;

  if (len <= 125) {
    header = Buffer.allocUnsafe(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 0x80 | len;
  } else if (len <= 0xffff) {
    header = Buffer.allocUnsafe(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 0x80 | 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 0x80 | 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }

  const masked = Buffer.allocUnsafe(len);
  for (let i = 0; i < len; i++) {
    masked[i] = payload[i] ^ mask[i & 3];
  }
  return Buffer.concat([header, mask, masked]);
}

function createWsClient(port: number, wsPath = '/ws'): Promise<WsClient> {
  return new Promise((resolve, reject) => {
    const key = crypto.randomBytes(16).toString('base64');
    const expectedAccept = crypto
      .createHash('sha1')
      .update(key + WS_GUID)
      .digest('base64');

    const req = http.request({
      hostname: '127.0.0.1',
      port,
      path: wsPath,
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': key,
      },
    });

    req.on('error', reject);
    req.on('upgrade', (res, socket, head) => {
      assert.equal(res.statusCode, 101);
      assert.equal(res.headers['sec-websocket-accept'], expectedAccept);

      let buf: Buffer = head && head.length > 0 ? Buffer.from(head) : Buffer.alloc(0);
      const inbox: InboxItem[] = [];
      const waiters: Waiter[] = [];
      let closeInfo: CloseInfo | null = null;
      const closeWaiters: Array<(info: CloseInfo) => void> = [];

      function notifyFrame(item: InboxItem): void {
        if (waiters.length > 0) {
          const w = waiters.shift()!;
          if (w.predicate(item)) {
            w.resolve(item);
            return;
          }
          waiters.unshift(w);
        }
        inbox.push(item);
      }

      function parseBuffer(): void {
        while (buf.length >= 2) {
          const b0 = buf[0];
          const b1 = buf[1];
          const opcode = b0 & 0x0f;
          const masked = (b1 & 0x80) !== 0;
          assert.equal(masked, false, 'server frames must be unmasked per RFC-6455');
          let len = b1 & 0x7f;
          let off = 2;
          if (len === 126) {
            if (buf.length < 4) return;
            len = buf.readUInt16BE(2);
            off = 4;
          } else if (len === 127) {
            if (buf.length < 10) return;
            len = Number(buf.readBigUInt64BE(2));
            off = 10;
          }
          if (buf.length < off + len) return;
          const payload = buf.subarray(off, off + len);
          buf = buf.subarray(off + len);

          if (opcode === 0x1) {
            notifyFrame({ opcode, json: JSON.parse(payload.toString('utf8')) as WsMsg });
          } else if (opcode === 0x8) {
            const code = payload.length >= 2 ? payload.readUInt16BE(0) : 1005;
            const reason = payload.length > 2 ? payload.subarray(2).toString('utf8') : '';
            closeInfo = { code, reason };
            while (closeWaiters.length > 0) closeWaiters.shift()!(closeInfo);
          } else {
            notifyFrame({ opcode, payload: Buffer.from(payload) });
          }
        }
      }

      socket.on('data', (chunk: Buffer | string) => {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        buf = buf.length === 0 ? bytes : Buffer.concat([buf, bytes]);
        parseBuffer();
      });

      socket.on('close', () => {
        if (!closeInfo) {
          closeInfo = { code: 1006, reason: 'socket closed' };
          while (closeWaiters.length > 0) closeWaiters.shift()!(closeInfo);
        }
      });

      socket.on('error', () => {
        if (!closeInfo) {
          closeInfo = { code: 1006, reason: 'socket error' };
          while (closeWaiters.length > 0) closeWaiters.shift()!(closeInfo);
        }
      });

      parseBuffer();

      resolve({
        sendJson(obj: Record<string, unknown>): void {
          socket.write(encodeClientFrame(0x1, Buffer.from(JSON.stringify(obj), 'utf8')));
        },
        sendRawText(text: string): void {
          socket.write(encodeClientFrame(0x1, Buffer.from(text, 'utf8')));
        },
        sendPing(data = 'ping'): void {
          socket.write(encodeClientFrame(0x9, Buffer.from(data, 'utf8')));
        },
        nextJson<T extends WsMsg = WsMsg>(
          predicate: (m: T) => boolean = () => true,
          timeoutMs = 2500,
        ): Promise<T> {
          const idx = inbox.findIndex(
            (item) => item.opcode === 0x1 && item.json !== undefined && predicate(item.json as T),
          );
          if (idx !== -1) {
            return Promise.resolve(inbox.splice(idx, 1)[0].json as T);
          }
          return new Promise<T>((resFn, rejFn) => {
            const entry: Waiter = {
              predicate: (item) =>
                item.opcode === 0x1 && item.json !== undefined && predicate(item.json as T),
              resolve: (item) => {
                clearTimeout(timer);
                resFn(item.json as T);
              },
            };
            const timer = setTimeout(() => {
              const wi = waiters.indexOf(entry);
              if (wi !== -1) waiters.splice(wi, 1);
              rejFn(new Error(`Timed out waiting for WS JSON message (inbox=${JSON.stringify(inbox)})`));
            }, timeoutMs);
            waiters.push(entry);
          });
        },
        nextPong(timeoutMs = 2500): Promise<Buffer> {
          const idx = inbox.findIndex((item) => item.opcode === 0xA && item.payload !== undefined);
          if (idx !== -1) {
            return Promise.resolve(inbox.splice(idx, 1)[0].payload!);
          }
          return new Promise<Buffer>((resFn, rejFn) => {
            const timer = setTimeout(() => rejFn(new Error('Timed out waiting for pong')), timeoutMs);
            waiters.push({
              predicate: (item) => item.opcode === 0xA && item.payload !== undefined,
              resolve: (item) => {
                clearTimeout(timer);
                resFn(item.payload!);
              },
            });
          });
        },
        waitClose(timeoutMs = 2500): Promise<CloseInfo> {
          if (closeInfo) return Promise.resolve(closeInfo);
          return new Promise<CloseInfo>((resFn, rejFn) => {
            const timer = setTimeout(() => rejFn(new Error('Timed out waiting for WS close')), timeoutMs);
            closeWaiters.push((info) => {
              clearTimeout(timer);
              resFn(info);
            });
          });
        },
        close(): void {
          if (!socket.destroyed) {
            socket.end(encodeClientFrame(0x8, Buffer.alloc(0)));
          }
        },
        destroy(): void {
          socket.destroy();
        },
      });
    });
    req.end();
  });
}

async function withServer(
  fn: (ctx: { port: number; ws: ReturnType<typeof attachMultiplayerServer> }) => Promise<void>,
): Promise<void> {
  const server = http.createServer();
  const ws = attachMultiplayerServer(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as AddressInfo;
  try {
    await fn({ port: addr.port, ws });
  } finally {
    ws.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('full 2-human + AI_BRUTAL room flow and deterministic lockstep cmd relay', async () => {
  await withServer(async ({ port, ws }) => {
    const p1 = await createWsClient(port);
    const p2 = await createWsClient(port);

    try {
      // Human #1 creates room
      p1.sendJson({ type: 'create_room', name: 'HostOne', factionId: 1 });
      const created = await p1.nextJson((m) => m.type === 'room_created');
      const roomCode = created.roomCode as string;
      assert.equal(typeof roomCode, 'string');
      assert.equal(created.slot, 0);

      // Human #2 joins room
      p2.sendJson({ type: 'join_room', roomCode, name: 'RivalTwo', factionId: 2 });
      const joined = await p2.nextJson((m) => m.type === 'room_joined');
      assert.equal(joined.roomCode, roomCode);
      assert.equal(joined.slot, 1);

      // Host adds AI_BRUTAL (aiStyle = 3)
      p1.sendJson({ type: 'add_ai', aiStyle: 3, factionId: 3 });
      const stateWithAi = await p2.nextJson<RoomStateMsg>(
        (m) => m.type === 'room_state' && m.players.length === 3,
      );
      assert.equal(stateWithAi.players[2].isAi, true);
      assert.equal(stateWithAi.players[2].aiStyle, 3);

      // Human #2 changes Rim Order
      p2.sendJson({ type: 'set_order', factionId: 0 });
      const stateOrder = await p1.nextJson<RoomStateMsg>(
        (m) => m.type === 'room_state' && m.players[1]?.factionId === 0,
      );
      assert.equal(stateOrder.players[1].factionId, 0);

      // Host toggles module flags
      p1.sendJson({ type: 'set_modules', moduleFlags: 0b10101 });
      const stateMods = await p2.nextJson<RoomStateMsg>(
        (m) => m.type === 'room_state' && m.moduleFlags === 0b10101,
      );
      assert.equal(stateMods.moduleFlags, 0b10101);

      // Host starts match with deterministic seed
      p1.sendJson({ type: 'start_match', seed: 424242 });
      const [start1, start2] = await Promise.all([
        p1.nextJson<MatchStartedMsg>((m) => m.type === 'match_started'),
        p2.nextJson<MatchStartedMsg>((m) => m.type === 'match_started'),
      ]);
      assert.deepEqual(start1, start2);
      assert.equal(start1.seed, 424242);
      assert.equal(start1.players.length, 3);

      // Relay lockstep place_tower & send_merc commands
      p1.sendJson({ type: 'cmd', action: 'place_tower', col: 4, row: 5, kind: 5 });
      p2.sendJson({ type: 'cmd', action: 'send_merc', targetPlayer: 2, mercId: 3 });

      const [cmd1a, cmd2a] = await Promise.all([
        p1.nextJson<CmdMsg>((m) => m.type === 'cmd' && m.seq === 1),
        p2.nextJson<CmdMsg>((m) => m.type === 'cmd' && m.seq === 1),
      ]);
      const [cmd1b, cmd2b] = await Promise.all([
        p1.nextJson<CmdMsg>((m) => m.type === 'cmd' && m.seq === 2),
        p2.nextJson<CmdMsg>((m) => m.type === 'cmd' && m.seq === 2),
      ]);

      assert.deepEqual(cmd1a, cmd2a);
      assert.equal(cmd1a.tick, 1);
      assert.equal(cmd1a.playerId, 0);
      assert.equal(cmd1a.action, 'place_tower');
      assert.deepEqual(cmd1a.payload, { col: 4, row: 5, kind: 5 });

      assert.deepEqual(cmd1b, cmd2b);
      assert.equal(cmd1b.tick, 2);
      assert.equal(cmd1b.playerId, 1);
      assert.equal(cmd1b.action, 'send_merc');
      assert.deepEqual(cmd1b.payload, { targetPlayer: 2, mercId: 3 });

      assert.equal(ws.rooms.size, 1);
    } finally {
      p1.close();
      p2.close();
    }
  });
});

test('malformed JSON, invalid rooms, outsider cmds, oversized frames, ping/pong, and disconnect cleanup', async () => {
  await withServer(async ({ port, ws }) => {
    const host = await createWsClient(port);
    const peer = await createWsClient(port);
    const outsider = await createWsClient(port);

    try {
      // Ping / Pong
      host.sendPing('cairn');
      const pong = await host.nextPong();
      assert.equal(pong.toString('utf8'), 'cairn');

      // Malformed JSON rejected safely
      host.sendRawText('{not-valid-json');
      const badJsonErr = await host.nextJson((m) => m.type === 'error');
      assert.equal(badJsonErr.code, 'BAD_JSON');

      // Invalid room code rejected safely
      peer.sendJson({ type: 'join_room', roomCode: 'NOPE99' });
      const roomErr = await peer.nextJson((m) => m.type === 'error');
      assert.equal(roomErr.code, 'ROOM_NOT_FOUND');

      // Outsider cmd rejected safely
      outsider.sendJson({ type: 'cmd', action: 'place_tower', col: 1, row: 1, kind: 0 });
      const cmdErr = await outsider.nextJson((m) => m.type === 'error');
      assert.equal(cmdErr.code, 'NOT_IN_MATCH');

      // Oversized frame (>64KB) rejected with close code 1009 without crashing server
      const big = Buffer.alloc(65 * 1024, 0x41);
      outsider.sendRawText(big.toString('utf8'));
      const closeInfo = await outsider.waitClose();
      assert.equal(closeInfo.code, 1009);

      // Healthy peers still work normally + host disconnect promotes peer and cleans up on exit
      host.sendJson({ type: 'create_room', name: 'HostA', factionId: 0 });
      const created = await host.nextJson((m) => m.type === 'room_created');
      peer.sendJson({
        type: 'join_room',
        roomCode: created.roomCode as string,
        name: 'PeerB',
        factionId: 1,
      });
      await peer.nextJson((m) => m.type === 'room_joined');
      await peer.nextJson<RoomStateMsg>((m) => m.type === 'room_state' && m.players.length === 2);

      host.sendJson({ type: 'add_ai', aiStyle: 0, factionId: 2 });
      await peer.nextJson<RoomStateMsg>((m) => m.type === 'room_state' && m.players.length === 3);
      host.sendJson({ type: 'remove_ai', slot: 2 });
      await peer.nextJson<RoomStateMsg>((m) => m.type === 'room_state' && m.players.length === 2);

      // Disconnect host -> peer becomes host
      host.destroy();
      const leftMsg = await peer.nextJson((m) => m.type === 'player_left');
      assert.equal(leftMsg.roomCode, created.roomCode);
      const promoted = await peer.nextJson<RoomStateMsg>(
        (m) => m.type === 'room_state' && m.players.length === 1,
      );
      assert.equal(promoted.players[0].name, 'PeerB');
      assert.equal(promoted.hostId, promoted.players[0].id);

      // Leave room -> room removed cleanly
      peer.sendJson({ type: 'leave_room' });
      await peer.nextJson((m) => m.type === 'room_left');
      assert.equal(ws.rooms.size, 0);
    } finally {
      host.close();
      peer.close();
      outsider.destroy();
    }
  });
});
