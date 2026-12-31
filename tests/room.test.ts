import { beforeEach, expect, test } from 'vitest';
import type { Person } from '../src/shared/protocol';
import { Room } from '../src/shared/room';
import { makeSolid } from '../src/shared/village';

const person = (id: number, x = 0, z = 0): Person => ({
  id, name: `아이${id}`, look: { style: 0, hair: 0, outfit: 0, shirt: 0, hat: -1, face: -1, back: -1 }, x, z, heading: 0,
});
let room: Room;
beforeEach(() => {
  room = new Room(makeSolid([]));
  room.join(person(1), 0);
});

test('걷는 속도의 이동은 받고 순간 이동은 돌려보낸다', () => {
  expect(room.move(1, { x: 0, z: -0.45, heading: 1 }, 100)).toBe('ok');
  expect(room.get(1)).toMatchObject({ x: 0, z: -0.45, heading: 1 });
  expect(room.move(1, { x: 5, z: -0.45, heading: 1 }, 200)).toBe('fix');
  expect(room.get(1)).toMatchObject({ x: 0, z: -0.45 });
});

test('막힌 곳으로는 갈 수 없다', () => {
  room.join(person(2, 51, 0), 0);
  expect(room.move(2, { x: 56, z: 0, heading: 0 }, 2000)).toBe('fix');
});

test('잘게 나눠 보내도 정해진 속도보다 빨라지지 않는다', () => {
  let x = 0;
  for (let i = 1; i <= 20; i++) {
    if (room.move(1, { x: x + 0.6, z: 0, heading: 0 }, i * 50) === 'ok') x += 0.6;
  }
  expect(x).toBeGreaterThan(4);
  expect(x).toBeLessThanOrEqual(6.5);
});

test('오래 서 있었다고 멀리 건너뛸 수 없다', () => {
  expect(room.move(1, { x: 0, z: -13, heading: 0 }, 600_000)).toBe('fix');
});

test('움직인 사람의 마지막 위치만 한 번 꺼낸다', () => {
  room.join(person(2, 3, 0), 0);
  room.move(1, { x: 0, z: -0.3, heading: 0 }, 100);
  room.move(1, { x: 0, z: -0.6, heading: 0.5 }, 200);
  expect(room.takeMoves()).toEqual([[1, 0, -0.6, 0.5]]);
  expect(room.takeMoves()).toEqual([]);
});

test('나간 사람은 어디에도 남지 않는다', () => {
  room.move(1, { x: 0, z: -0.3, heading: 0 }, 100);
  room.leave(1);
  expect(room.people()).toEqual([]);
  expect(room.takeMoves()).toEqual([]);
  expect(room.move(1, { x: 0, z: -0.4, heading: 0 }, 200)).toBe('fix');
});

test('말은 1초에 한 번', () => {
  expect(room.say(1, 5000)).toBe(true);
  expect(room.say(1, 5500)).toBe(false);
  expect(room.say(1, 6000)).toBe(true);
  expect(room.say(9, 6000)).toBe(false);
});

test('집으로 보낼 때는 거리를 따지지 않고, 다른 아이들에게도 알린다', () => {
  room.join({ id: 5, name: '나', look: { style: 0, hair: 0, outfit: 0, shirt: 0, hat: -1, face: -1, back: -1 }, x: 0, z: 0, heading: 0 }, 0);
  room.put(5, { x: 40, z: -40, heading: 1 });
  expect(room.get(5)).toMatchObject({ x: 40, z: -40, heading: 1 });
  expect(room.takeMoves()).toContainEqual([5, 40, -40, 1]);
});
