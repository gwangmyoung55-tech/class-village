import { expect, test } from 'vitest';
import { Block, PlotGrid } from '../src/shared/plotGrid';
import { sampleHouse } from '../src/shared/sampleHouse';

test('범위 안에 놓고 읽는다', () => {
  const g = new PlotGrid();
  expect(g.set(11, 9, 11, Block.Stone)).toBe(true);
  expect(g.get(11, 9, 11)).toBe(Block.Stone);
  expect(g.count()).toBe(1);
});

test('집터 밖에는 놓을 수 없다', () => {
  const g = new PlotGrid();
  for (const [x, y, z] of [[-1, 0, 0], [12, 0, 0], [0, 10, 0], [0, 0, 12]]) {
    expect(g.set(x, y, z, Block.Wood)).toBe(false);
    expect(g.get(x, y, z)).toBe(Block.Empty);
  }
  expect(g.count()).toBe(0);
});

test('견본 집은 충분히 크고 매번 같다', () => {
  for (let s = 0; s < 30; s++) {
    expect(sampleHouse(s).count()).toBeGreaterThanOrEqual(500);
    expect(sampleHouse(s)).toEqual(sampleHouse(s));
  }
  expect(sampleHouse(1)).not.toEqual(sampleHouse(2));
});

test('견본 집 문으로 걸어 들어갈 수 있다', () => {
  for (let s = 0; s < 30; s++) {
    const g = sampleHouse(s);
    for (let z = 8; z < 12; z++)
      for (const x of [5, 6]) for (const y of [0, 1]) expect(g.get(x, y, z)).toBe(Block.Empty);
  }
});
