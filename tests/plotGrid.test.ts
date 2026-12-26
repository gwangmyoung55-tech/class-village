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

test('짧은 글로 적었다가 그대로 되돌린다', () => {
  const g = new PlotGrid();
  expect(g.encode()).toBe('');
  g.set(0, 0, 0, Block.Wood);
  g.set(11, 9, 11, Block.Window);
  for (let x = 0; x < 12; x++) g.set(x, 3, 5, Block.Door);
  const copy = new PlotGrid();
  copy.set(4, 4, 4, Block.Dirt); // 앞의 내용은 남지 않는다
  copy.load(g.encode());
  expect(copy).toEqual(g);
  expect(g.encode().length).toBeLessThan(40);
  copy.load('');
  expect(copy.count()).toBe(0);
});

test('망가진 글이나 모르는 블록은 빈 칸으로 읽는다', () => {
  const g = new PlotGrid();
  for (const bad of ['zzzzzB', '1Z', '???', '5']) {
    g.load(bad);
    expect(g.get(0, 0, 0) === Block.Empty || g.get(0, 0, 0) === Block.Wood).toBe(true);
    expect(g.count()).toBeLessThanOrEqual(1440);
  }
  g.load('1Z1B');
  expect([g.get(0, 0, 0), g.get(1, 0, 0)]).toEqual([Block.Empty, Block.Wood]);
});
