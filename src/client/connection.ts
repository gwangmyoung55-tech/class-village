import type { ClientMessage, ServerMessage } from '../shared/protocol';

const PING_EVERY_MS = 10_000;
const MAX_WAIT_SECONDS = 10;

export type ConnectionState = 'open' | 'retrying';
type Listener = { message(m: ServerMessage): void; state(s: ConnectionState): void };

/** 마을 서버와의 실시간 연결. 끊기면 스스로 다시 접속한다. */
export class Connection {
  private ws?: WebSocket;
  private state?: ConnectionState;
  private tries = 0;
  private heard = true;
  private ended = false;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private pingTimer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly url: string,
    private readonly token: string,
    private readonly on: Listener,
  ) {
    this.open();
  }

  /** 이어져 있지 않으면 버린다. */
  send(m: ClientMessage): void {
    if (this.state === 'open') this.ws!.send(JSON.stringify(m));
  }

  close(): void {
    this.ended = true;
    clearTimeout(this.retryTimer);
    this.drop();
  }

  private open(): void {
    const ws = new WebSocket(this.url);
    this.ws = ws;
    this.heard = true;
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', token: this.token } satisfies ClientMessage));
    ws.onclose = () => this.retry();
    ws.onmessage = ({ data }) => {
      this.heard = true;
      if (data === 'pong') return;
      const m = JSON.parse(data) as ServerMessage;
      if (m.t === 'welcome') {
        this.tries = 0;
        this.change('open');
      }
      if (m.t === 'bye') this.close();
      this.on.message(m);
    };
    this.pingTimer = setInterval(() => {
      if (!this.heard) return this.retry();
      this.heard = false;
      if (ws.readyState === WebSocket.OPEN) ws.send('ping');
    }, PING_EVERY_MS);
  }

  private retry(): void {
    this.drop();
    if (this.ended) return;
    this.change('retrying');
    this.retryTimer = setTimeout(() => this.open(), Math.min(2 ** this.tries++, MAX_WAIT_SECONDS) * 1000);
  }

  private drop(): void {
    clearInterval(this.pingTimer);
    if (!this.ws) return;
    this.ws.onopen = this.ws.onclose = this.ws.onmessage = null;
    this.ws.close();
    this.ws = undefined;
  }

  private change(state: ConnectionState): void {
    if (this.state === state) return;
    this.state = state;
    this.on.state(state);
  }
}
