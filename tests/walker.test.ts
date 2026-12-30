import { beforeEach, expect, test } from 'vitest';
import { Walker, type Stick } from '../src/client/walker';
import type { Mover } from '../src/shared/movement';

const UP: Stick = { ahead: 1, right: 0 };
const DOWN: Stick = { ahead: -1, right: 0 };
const LEFT: Stick = { ahead: 0, right: -1 };
const NONE: Stick = { ahead: 0, right: 0 };

let w: Walker;
let m: Mover;
beforeEach(() => {
  w = new Walker();
  m = { x: 0, z: 0, heading: 0 };
});
function hold(stick: Stick, seconds: number, { view = 0, straight = false, fps = 60 } = {}): void {
  for (let i = 0; i < Math.round(seconds * fps); i++) m = w.step(m, stick, view, straight, 1 / fps, () => false);
}

test('누른 쪽으로 몸을 돌려 걷는다', () => {
  hold(LEFT, 1);
  expect(m.heading).toBeCloseTo(-Math.PI / 2);
  expect(m.x).toBeLessThan(-3);
  expect(Math.abs(m.z)).toBeLessThan(0.3);
  hold(DOWN, 1);
  expect(Math.cos(m.heading)).toBeCloseTo(-1);
  expect(m.z).toBeGreaterThan(3);
});

test('방향은 카메라가 보는 쪽을 기준으로 한다', () => {
  hold(UP, 1, { view: Math.PI / 2 });
  expect(m.x).toBeGreaterThan(3);
});

test.each([60, 20])('초당 %i장: 톡 누르면 제자리에서 방향만 바뀐다', (fps) => {
  hold(LEFT, 0.05, { fps });
  hold(NONE, 0.5, { fps });
  expect(m.heading).toBeCloseTo(-Math.PI / 2);
  expect(Math.hypot(m.x, m.z)).toBe(0);
});

test('이미 보고 있는 쪽은 누르자마자 걷는다', () => {
  hold(UP, 0.05);
  expect(m.z).toBeLessThan(0);
});

test('부드럽게 출발하고 금방 멈춘다', () => {
  hold(UP, 1 / 60);
  expect(-m.z).toBeLessThan((4.5 / 60) * 0.5);
  hold(UP, 0.5);
  const before = m.z;
  hold(NONE, 1);
  expect(before - m.z).toBeGreaterThan(0);
  expect(before - m.z).toBeLessThan(0.25);
});

test('빠르기는 대각선으로 걸어도 1초에 4.5칸을 넘지 않는다', () => {
  hold({ ahead: 1, right: 1 }, 1);
  const { x, z } = m;
  hold({ ahead: 1, right: 1 }, 1);
  expect(Math.hypot(m.x - x, m.z - z)).toBeCloseTo(4.5, 1);
});

test('집을 지을 때는 카메라가 비뚤어도 곧게 걷는다', () => {
  hold(LEFT, 1, { view: 0.3, straight: true });
  expect(m.heading).toBeCloseTo(-Math.PI / 2);
});

test('옮겨 세우면 걷던 기운이 남지 않는다', () => {
  hold(LEFT, 0.5);
  w.stop();
  m = { x: 0, z: 0, heading: 1 };
  hold(NONE, 0.5);
  expect(m).toEqual({ x: 0, z: 0, heading: 1 });
});

test('놓기 키를 누르고 있으면 보던 쪽을 보며 옆걸음과 뒷걸음을 한다', () => {
  hold({ ...LEFT, keepFacing: true }, 1);
  expect(m.heading).toBe(0);
  expect(m.x).toBeLessThan(-3);
  expect(m.z).toBeCloseTo(0);
  hold({ ...DOWN, keepFacing: true }, 1);
  expect(m.heading).toBe(0);
  expect(m.z).toBeGreaterThan(3);
  // 놓기 키를 떼면 걷던 쪽으로 돌아선다
  hold(DOWN, 0.5);
  expect(Math.cos(m.heading)).toBeCloseTo(-1);
});

test('도는 도중에 놓기 키를 눌러도 끝까지 돈다', () => {
  hold(LEFT, 0.05);
  hold({ ...NONE, keepFacing: true }, 0.5);
  expect(m.heading).toBeCloseTo(-Math.PI / 2);
});
