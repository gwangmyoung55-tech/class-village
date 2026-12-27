import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Connection } from '../src/client/connection';
import type { ServerMessage } from '../src/shared/protocol';

class FakeSocket {
  static all: FakeSocket[] = [];
  static OPEN = 1;
  readyState = 0;
  sent: string[] = [];
  onopen?: () => void;
  onmessage?: (e: { data: string }) => void;
  onclose?: () => void;
  constructor(readonly url: string) {
    FakeSocket.all.push(this);
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  get(m: ServerMessage | 'pong') {
    this.onmessage?.({ data: m === 'pong' ? m : JSON.stringify(m) });
  }
  send(text: string) {
    this.sent.push(text);
  }
  close() {
    this.readyState = 3;
  }
}
const last = () => FakeSocket.all[FakeSocket.all.length - 1];
const welcome: ServerMessage = { t: 'welcome', you: 0, people: [], plots: [], houses: [], bridge: { given: 0, need: 0 }, closesIn: 0 };
let states: string[];
let c: Connection;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', FakeSocket);
  FakeSocket.all = [];
  states = [];
  c = new Connection('ws://x/live', 'tok', { message: () => {}, state: (s) => states.push(s) });
});
afterEach(() => {
  c.close();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('열리면 누구인지 밝히고, 환영받아야 이어진 것이다', () => {
  last().open();
  expect(last().sent).toEqual(['{"t":"hello","token":"tok"}']);
  expect(states).toEqual([]);
  last().get(welcome);
  expect(states).toEqual(['open']);
});

test('끊기면 1, 2, 4, 8, 10, 10초 뒤에 다시 해 본다', () => {
  for (const seconds of [1, 2, 4, 8, 10, 10]) {
    const count = FakeSocket.all.length;
    last().onclose?.();
    vi.advanceTimersByTime(seconds * 1000 - 1);
    expect(FakeSocket.all.length).toBe(count);
    vi.advanceTimersByTime(1);
    expect(FakeSocket.all.length).toBe(count + 1);
  }
  expect(states).toEqual(['retrying']);
  last().open();
  last().get(welcome);
  last().onclose?.();
  vi.advanceTimersByTime(1000);
  expect(states).toEqual(['retrying', 'open', 'retrying']);
});

test('대답 없는 연결은 끊긴 것으로 보고 다시 접속한다', () => {
  last().open();
  last().get(welcome);
  vi.advanceTimersByTime(10_000);
  expect(last().sent).toContain('ping');
  last().get('pong');
  vi.advanceTimersByTime(10_000);
  expect(states).toEqual(['open']);
  vi.advanceTimersByTime(10_000);
  expect(states).toEqual(['open', 'retrying']);
  vi.advanceTimersByTime(1000);
  expect(FakeSocket.all.length).toBe(2);
});

test('작별 인사를 받으면 다시 접속하지 않는다', () => {
  last().open();
  last().get({ t: 'bye', reason: 'replaced' });
  last().onclose?.();
  vi.advanceTimersByTime(60_000);
  expect(FakeSocket.all.length).toBe(1);
  expect(states).toEqual([]);
});

test('이어지지 않은 동안의 메시지는 버린다', () => {
  c.send({ t: 'say', phrase: 0 });
  last().open();
  c.send({ t: 'say', phrase: 0 });
  expect(last().sent.length).toBe(1);
  last().get(welcome);
  c.send({ t: 'say', phrase: 0 });
  expect(last().sent.length).toBe(2);
});
