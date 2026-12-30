import { expect, test } from 'vitest';
import { stepMover, turnTo } from '../src/shared/movement';

test('1초에 4.5칸 걷는다', () => {
  let m = { x: 0, z: 0, heading: 0 };
  for (let i = 0; i < 60; i++) m = stepMover(m, { heading: m.heading, speed: 1 }, 1 / 60, () => false);
  expect(Math.hypot(m.x, m.z)).toBeCloseTo(4.5, 1);
});

test('heading 0은 -z를 보고, 오른쪽으로 돌수록 +x로 간다', () => {
  const ahead = stepMover({ x: 0, z: 0, heading: 0 }, { heading: 0, speed: 1 }, 0.1, () => false);
  expect(ahead.z).toBeCloseTo(-0.45);
  const right = stepMover({ x: 0, z: 0, heading: 0 }, { heading: Math.PI / 2, speed: 0.5 }, 0.1, () => false);
  expect(right.heading).toBeCloseTo(Math.PI / 2);
  expect(right.x).toBeCloseTo(0.225);
});

test('프레임이 길어져도 벽을 뚫지 않는다', () => {
  const wall = (_x: number, z: number) => z <= -2 && z > -3;
  const m = stepMover({ x: 0, z: 0, heading: 0 }, { heading: 0, speed: 1 }, 5, wall);
  expect(m.z).toBeGreaterThan(-2);
});

test('긴 프레임이 이어져도 얇은 벽 앞에서 멈춘다', () => {
  const wall = (_x: number, z: number) => z <= -2 && z > -3;
  let m = { x: 0, z: 0, heading: 0 };
  for (let i = 0; i < 20; i++) m = stepMover(m, { heading: m.heading, speed: 1 }, 0.5, wall);
  expect(m.z).toBeGreaterThan(-2);
  expect(m.z).toBeLessThan(-1.4);
});

test('벽에 비스듬히 부딪히면 벽을 따라 미끄러진다', () => {
  let m = { x: 0, z: -1.5, heading: Math.PI / 4 };
  for (let i = 0; i < 60; i++)
    m = stepMover(m, { heading: m.heading, speed: 1 }, 1 / 60, (_x, z) => z <= -2);
  expect(Math.abs(m.x)).toBeGreaterThan(2);
  expect(m.z).toBeGreaterThan(-2);
});

test('블록에 몸이 걸쳐 있어도 끼지 않고 빠져나온다', () => {
  const solid = (x: number, z: number) => x > 0.2 && x < 1.2 && Math.abs(z) < 0.5;
  let m = { x: 0, z: 0, heading: -Math.PI / 2 };
  for (let i = 0; i < 30; i++) m = stepMover(m, { heading: m.heading, speed: 1 }, 1 / 60, solid);
  expect(m.x).toBeLessThan(-1);
  m = { x: 0, z: 0, heading: Math.PI / 2 };
  for (let i = 0; i < 30; i++) m = stepMover(m, { heading: m.heading, speed: 1 }, 1 / 60, solid);
  expect(m.x).toBeLessThanOrEqual(0.2);
});

test('가까운 쪽으로 돈다', () => {
  expect(turnTo(0, 3)).toBeCloseTo(3);
  expect(turnTo(0, 4)).toBeCloseTo(4 - 2 * Math.PI);
  expect(turnTo(20 * Math.PI, 0.1)).toBeCloseTo(0.1);
});
