// Auto-reconnecting WebSocket client

type EventHandler = (data: any) => void;

export class WsClient {
  private ws: WebSocket | null = null;
  private url: string;
  private handlers = new Map<string, EventHandler[]>();
  private reconnectDelay = 1000;
  private maxReconnectDelay = 30000;
  private shouldReconnect = true;

  constructor(url: string) {
    this.url = url;
  }

  connect(): void {
    this.shouldReconnect = true;
    this.ws = new WebSocket(this.url);

    this.ws.onopen = () => {
      console.log('[ws] connected');
      this.reconnectDelay = 1000;
      this.emit('connected', null);
    };

    this.ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        this.emit(msg.type, msg);
      } catch {
        console.warn('[ws] invalid message', event.data);
      }
    };

    this.ws.onclose = () => {
      console.log('[ws] disconnected');
      this.emit('disconnected', null);
      if (this.shouldReconnect) {
        setTimeout(() => this.connect(), this.reconnectDelay);
        this.reconnectDelay = Math.min(this.reconnectDelay * 2, this.maxReconnectDelay);
      }
    };

    this.ws.onerror = (err) => {
      console.error('[ws] error', err);
      this.ws?.close();
    };
  }

  send(type: string, targetUserIds: string[], payload: any): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        type,
        target_user_ids: targetUserIds,
        payload,
      }));
    }
  }

  on(event: string, handler: EventHandler): void {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, []);
    }
    this.handlers.get(event)!.push(handler);
  }

  private emit(event: string, data: any): void {
    this.handlers.get(event)?.forEach(h => h(data));
  }

  disconnect(): void {
    this.shouldReconnect = false;
    this.ws?.close();
  }
}
