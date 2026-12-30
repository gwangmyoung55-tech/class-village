import { expect, test } from 'vitest';
import { Journey } from '../src/client/journey';
import { Walker } from '../src/client/walker';
import { blocked, type Mover } from '../src/shared/movement';
import { Block, PlotGrid } from '../src/shared/plotGrid';
import { sampleHouse } from '../src/shared/sampleHouse';
import { makeSolid, plotOrigin, type Solid } from '../src/shared/village';

function go(from: { x: number; z: number }, to: { x: number; z: number }, solid: Solid, near = 0, seconds = 60) {
  let m: Mover = { ...from, heading: 0 };
  const w = new Walker();
  const j = new Journey(m, to, solid, near);
  for (let i = 0; i < seconds * 60; i++) {
    const next = j.next(m, 1 / 60);
    if (typeof next === 'string') return { m, end: next, time: i / 60 };
    m = w.step(m, { ahead: 0, right: 0, toward: next }, 0, false, 1 / 60, solid);
    expect(blocked(m.x, m.z, solid)).toBe(false);
  }
  return { m, end: 'late', time: seconds };
}
const open: Solid = () => false;

test('톡 누른 곳까지 곧게 걸어가 멈춘다', () => {
  const { m, end, time } = go({ x: 0, z: 0 }, { x: 6, z: -8 }, open);
  expect(end).toBe('arrived');
  expect(Math.hypot(m.x - 6, m.z + 8)).toBeLessThan(0.3);
  expect(time).toBeLessThan(10 / 4.5 + 0.5);
});

test('집이 가득한 마을에서도 집을 돌아서 간다', () => {
  const solid = makeSolid(Array.from({ length: 30 }, (_, i) => sampleHouse(i)));
  for (const to of [{ x: 48, z: 48 }, { x: -48, z: 47 }, { x: 47, z: -48 }]) expect(go({ x: 0, z: 0 }, to, solid).end).toBe('arrived');
});

test('문으로 들어가고, 막힌 곳이면 가까운 데까지 가서 멈춘다', () => {
  const plots = Array.from({ length: 30 }, () => new PlotGrid());
  const o = plotOrigin(0);
  for (let x = 2; x < 9; x++) for (let z = 2; z < 9; z++) if (x === 2 || x === 8 || z === 2 || z === 8) for (const y of [0, 1]) plots[0].set(x, y, z, Block.Wood);
  const from = { x: o.x + 5.5, z: o.z + 13 };
  const inside = { x: o.x + 5.5, z: o.z + 5.5 };
  expect(go(from, inside, makeSolid(plots)).end).toBe('stuck');
  for (const y of [0, 1]) plots[0].set(3, y, 2, Block.Door);
  const { m, end } = go(from, inside, makeSolid(plots));
  expect(end).toBe('arrived');
  expect(Math.hypot(m.x - inside.x, m.z - inside.z)).toBeLessThan(0.3);
});

test('손이 닿을 만큼만 다가간다', () => {
  const { m, end } = go({ x: 0, z: 0 }, { x: 10, z: 0 }, open, 3.5);
  expect(end).toBe('arrived');
  expect(m.x).toBeLessThan(7);
});

test('손만 닿으면 되는 곳은 집을 돌아가지 않고 앞으로만 다가간다', () => {
  const plots = Array.from({ length: 30 }, () => new PlotGrid());
  const o = plotOrigin(0);
  for (let x = 1; x < 11; x++) for (let z = 1; z < 11; z++) if (x === 1 || x === 10 || z === 1 || z === 10) for (const y of [0, 1]) plots[0].set(x, y, z, Block.Wood);
  for (const y of [0, 1]) plots[0].set(5, y, 1, Block.Door);
  const { end, time } = go({ x: o.x + 5.5, z: o.z + 13 }, { x: o.x + 5.5, z: o.z + 8.5 }, makeSolid(plots), 3.5);
  expect(end).toBe('arrived');
  expect(time).toBeLessThan(1);
});
