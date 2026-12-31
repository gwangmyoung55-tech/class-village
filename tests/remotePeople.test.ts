import { beforeEach, expect, test } from 'vitest';
import { RemotePeople } from '../src/client/remotePeople';
import type { Person } from '../src/shared/protocol';

const person = (id: number): Person => ({ id, name: `아이${id}`, look: { style: 0, hair: 0, outfit: 0, shirt: 0, hat: -1, face: -1, back: -1 }, x: 0, z: 0, heading: 0 });
let r: RemotePeople;
beforeEach(() => {
  r = new RemotePeople();
  r.join(person(1), 0);
});
const one = (now: number) => r.at(now)[0];

test('받은 두 위치 사이를 0.15초 늦게 이어 그린다', () => {
  r.moves([[1, 0, 0, 0]], 1000);
  r.moves([[1, 0.4, 0, 0]], 1100);
  expect(one(1150).x).toBeCloseTo(0);
  expect(one(1200).x).toBeCloseTo(0.2);
  expect(one(1250).x).toBeCloseTo(0.4);
});

test('소식이 끊기면 앞질러 가지 않고 멈춘다', () => {
  r.moves([[1, 0, 0, 0]], 1000);
  r.moves([[1, 0.4, 0, 0]], 1100);
  one(1200);
  expect(one(1260)).toMatchObject({ x: 0.4 });
  expect(one(9000)).toMatchObject({ x: 0.4, moved: 0 });
});

test('오래 서 있다 걷기 시작해도 툭 튀지 않는다', () => {
  r.moves([[1, 0.4, 0, 0]], 10_000);
  expect(one(10_010).x).toBe(0);
  expect(one(10_100).x).toBeCloseTo(0.2);
  expect(one(10_150).x).toBeCloseTo(0.4);
});

test('방향은 가까운 쪽으로 돈다', () => {
  r.moves([[1, 0, 0, 3.1]], 1000);
  r.moves([[1, 0, 0, -3.1]], 1100);
  expect(Math.abs(one(1200).heading)).toBeGreaterThan(3.1);
});

test('아주 먼 곳으로는 미끄러지지 않고 바로 간다', () => {
  r.moves([[1, 0, 0, 0]], 1000);
  r.moves([[1, 20, 0, 0]], 1100);
  expect(one(1200)).toMatchObject({ x: 0 });
  expect(one(1251)).toMatchObject({ x: 20, moved: 0 });
});

test('걸은 거리를 알려 준다', () => {
  r.moves([[1, 0, 0, 0]], 1000);
  r.moves([[1, 0.4, 0, 0]], 1100);
  one(1150);
  expect(one(1200).moved).toBeCloseTo(0.2);
});

test('나간 사람과 모르는 사람은 그리지 않는다', () => {
  r.leave(1);
  r.moves([[1, 1, 0, 0], [7, 1, 0, 0]], 1000);
  expect(r.at(2000)).toEqual([]);
});

test('다시 접속하면 새 명단으로 바꾼다', () => {
  r.reset([person(2), person(3)], 0);
  expect(r.at(1000).map((p) => p.id)).toEqual([2, 3]);
});
