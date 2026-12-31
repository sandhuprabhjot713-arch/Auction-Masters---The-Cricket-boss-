import type { ClientWsMessage, ServerWsMessage } from './multiplayerTypes';

const CLIENT_ID_KEY = 'cricket_boss_client_id_v1';

export function getOrCreateClientId(): string {
  try {
    const existing = sessionStorage.getItem(CLIENT_ID_KEY);
    if (existing && existing.length >= 6) return existing;
    const fresh = `p_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
    sessionStorage.setItem(CLIENT_ID_KEY, fresh);
    return fresh;
  } catch {
    return `p_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function getInviteUrl(roomCode: string): string {
  if (typeof window === 'undefined') return '';
  const cleanCode = roomCode.trim().toUpperCase().slice(0, 8);
  const url = new URL(window.location.pathname || '/', window.location.origin);
  url.searchParams.set('room', cleanCode);
  return url.toString();
}

export function getRoomCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('room');
  return raw ? raw.trim().toUpperCase().slice(0, 8) : null;
}

export type MessageHandler = (msg: ServerWsMessage) => void;
export type StatusHandler = (connected: boolean) => void;

/**
 * Real WebSocket client with auto-reconnect and idempotent pending queue.
 * Connects to /ws on the same host & port as the Express server.
 */
export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private onMessage: MessageHandler | null = null;
  private onStatus: StatusHandler | null = null;
  private reconnectTimer: number | null = null;
  private manuallyClosed = false;
  private pending: ClientWsMessage[] = [];
  private lastJoinPayload: ClientWsMessage | null = null;

  public connect(onMessage: MessageHandler, onStatus: StatusHandler) {
    this.onMessage = onMessage;
    this.onStatus = onStatus;
    this.manuallyClosed = false;
    this.openSocket();
  }

  private openSocket() {
    if (typeof window === 'undefined') return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      this.onStatus?.(true);
      // Re-join room seamlessly on reconnect
      if (this.lastJoinPayload && this.lastJoinPayload.type === 'room:join') {
        this.rawSend(this.lastJoinPayload);
      }
      const queued = [...this.pending];
      this.pending = [];
      for (const msg of queued) {
        this.rawSend(msg);
      }
    };

    ws.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(String(evt.data)) as ServerWsMessage;
        this.onMessage?.(parsed);
      } catch {
        // ignore malformed frames
      }
    };

    ws.onclose = () => {
      this.ws = null;
      this.onStatus?.(false);
      if (!this.manuallyClosed) {
        this.reconnectTimer = window.setTimeout(() => this.openSocket(), 1600);
      }
    };

    ws.onerror = () => {
      // onclose handles reconnect cleanly
    };
  }

  private rawSend(msg: ClientWsMessage) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public send(msg: ClientWsMessage) {
    if (msg.type === 'room:join') {
      this.lastJoinPayload = msg;
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.rawSend(msg);
    } else {
      this.pending.push(msg);
      this.openSocket();
    }
  }

  public updateReconnectRoom(msg: ClientWsMessage | null) {
    this.lastJoinPayload = msg;
  }

  public disconnect() {
    this.manuallyClosed = true;
    this.lastJoinPayload = null;
    this.pending = [];
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore close errors
      }
      this.ws = null;
    }
  }
}
