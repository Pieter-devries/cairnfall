/**
 * Zero-dependency browser WebSocket client for Cairnfall online room lobby & lockstep relay.
 * Talks to /ws attached by scripts/multiplayer-server.ts.
 * Owned by @code-ui.
 */

export interface MpLobbyPlayer {
  id: string;
  name: string;
  factionId: number;
  isAi: boolean;
  aiStyle: number;
}

export interface MpRoomMessage {
  type: string;
  roomCode?: string;
  slot?: number;
  playerId?: string | number;
  moduleFlags?: number;
  players?: MpLobbyPlayer[];
  action?: string;
  payload?: Record<string, unknown>;
  code?: string;
  message?: string;
}

export class MultiplayerClient {
  onEvent: (msg: MpRoomMessage) => void;
  ws: WebSocket | null;
  connected: boolean;
  connecting: boolean;
  pendingQueue: Array<Record<string, unknown>>;

  constructor(onEvent: (msg: MpRoomMessage) => void = () => {}) {
    this.onEvent = onEvent;
    this.ws = null;
    this.connected = false;
    this.connecting = false;
    this.pendingQueue = [];
  }

  getUrl(): string {
    if (typeof window === 'undefined' || !window.location) return 'ws://127.0.0.1:4173/ws';
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  connect(): void {
    if (typeof WebSocket === 'undefined') {
      this.onEvent({ type: 'error', code: 'NO_WS', message: 'WebSocket unavailable' });
      return;
    }
    if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;
    this.connecting = true;
    const ws = new WebSocket(this.getUrl());
    this.ws = ws;

    ws.addEventListener('open', () => {
      this.connected = true;
      this.connecting = false;
      this.onEvent({ type: 'ws_open' });
      while (this.pendingQueue.length > 0 && ws.readyState === 1) {
        const next = this.pendingQueue.shift();
        if (next) ws.send(JSON.stringify(next));
      }
    });

    ws.addEventListener('message', (ev: MessageEvent) => {
      let msg: unknown = null;
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      if (msg && typeof msg === 'object') {
        this.onEvent(msg as MpRoomMessage);
      }
    });

    ws.addEventListener('close', () => {
      this.connected = false;
      this.connecting = false;
      if (this.ws === ws) this.ws = null;
      this.onEvent({ type: 'ws_close' });
    });

    ws.addEventListener('error', () => {
      this.onEvent({ type: 'error', code: 'WS_ERROR', message: 'Connection error' });
    });
  }

  send(msg: Record<string, unknown>): boolean {
    if (!this.ws || this.ws.readyState !== 1) {
      this.pendingQueue.push(msg);
      this.connect();
      return false;
    }
    this.ws.send(JSON.stringify(msg));
    return true;
  }

  createRoom({ name = 'Warden', factionId = 0, moduleFlags = 0 } = {}): boolean {
    return this.send({ type: 'create_room', name, factionId, moduleFlags });
  }

  joinRoom({ roomCode, name = 'Rival', factionId = 1 }: { roomCode: string; name?: string; factionId?: number }): boolean {
    return this.send({ type: 'join_room', roomCode, name, factionId });
  }

  addAi({ aiStyle = 0, factionId = 2 } = {}): boolean {
    return this.send({ type: 'add_ai', aiStyle, factionId });
  }

  removeAi(slot: number): boolean {
    return this.send({ type: 'remove_ai', slot });
  }

  setOrder(factionId: number): boolean {
    return this.send({ type: 'set_order', factionId });
  }

  setModules(moduleFlags: number): boolean {
    return this.send({ type: 'set_modules', moduleFlags });
  }

  startMatch(seed?: number): boolean {
    return this.send(seed !== undefined ? { type: 'start_match', seed } : { type: 'start_match' });
  }

  sendCmd(action: string, payload: Record<string, unknown> = {}): boolean {
    return this.send({ type: 'cmd', action, payload });
  }

  leaveRoom(): void {
    if (this.ws && this.ws.readyState === 1) {
      this.ws.send(JSON.stringify({ type: 'leave_room' }));
    }
  }

  disconnect(): void {
    this.pendingQueue = [];
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore close race
      }
      this.ws = null;
    }
    this.connected = false;
    this.connecting = false;
  }
}
