import { expect, test } from 'vitest';
import { beside, pick, pickOnPlane, type Ray } from '../src/shared/pick';
import { Block, PlotGrid } from '../src/shared/plotGrid';

/** 눈에서 그 자리를 바라보는 눈길 */
function look(from: [number, number, number], at: [number, number, number]): Ray {
  const d = at.map((v, k) => v - from[k]);
  const far = Math.hypot(...d);
  return { from, to: d.map((v) => v / far) as [number, number, number] };
}
const EYE: [number, number, number] = [5.5, 5, 16];

test('빈 땅을 가리키면 그 칸에 놓는다', () => {
  const hit = pick(new PlotGrid(), look(EYE, [3.5, 0, 7.5]))!;
  expect(beside(hit)).toEqual({ x: 3, y: 0, z: 7 });
  expect(pick(new PlotGrid(), look(EYE, [3.5, 0, 13]))).toBeNull();
  expect(pick(new PlotGrid(), look(EYE, [3.5, 9, 7.5]))).toBeNull();
});

test('블록의 윗면을 가리키면 위에, 옆면을 가리키면 옆에 놓는다', () => {
  const g = new PlotGrid();
  g.set(5, 0, 6, Block.Wood);
  const top = pick(g, look(EYE, [5.5, 1, 6.5]))!;
  expect(top.cell).toEqual([5, 0, 6]);
  expect(beside(top)).toEqual({ x: 5, y: 1, z: 6 });
  expect(beside(pick(g, look(EYE, [5.5, 0.5, 7]))!)).toEqual({ x: 5, y: 0, z: 7 });
  expect(beside(pick(g, look([12, 4, 6.5], [6, 0.5, 6.5]))!)).toEqual({ x: 6, y: 0, z: 6 });
});

test('곧게 내려다보거나 축과 나란해도 찾는다', () => {
  expect(beside(pick(new PlotGrid(), { from: [2.5, 8, 2.5], to: [0, -1, 0] })!)).toEqual({ x: 2, y: 0, z: 2 });
  expect(pick(new PlotGrid(), { from: [2.5, 8, 2.5], to: [1, 0, 0] })).toBeNull();
});

test('누른 채 움직이면 처음 면과 같은 층에 이어진다', () => {
  const g = new PlotGrid();
  const first = pick(g, look(EYE, [3.5, 0, 7.5]))!;
  g.set(3, 0, 7, Block.Wood);
  // 방금 놓은 블록을 가리켜도 그 위나 앞이 아니라 땅의 층이다
  expect(beside(pickOnPlane(look(EYE, [3.5, 0, 7.5]), first)!)).toEqual({ x: 3, y: 0, z: 7 });
  expect(beside(pickOnPlane(look(EYE, [6.5, 0, 7.5]), first)!)).toEqual({ x: 6, y: 0, z: 7 });
  expect(pickOnPlane(look(EYE, [6.5, 9, 7.5]), first)).toBeNull();
});
