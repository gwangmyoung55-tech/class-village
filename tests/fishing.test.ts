import { expect, test } from 'vitest';
import { FISH } from '../src/shared/constants';
import { BOOTH, canTrade, FISHING_SPOT, fishingSpot, pickFish } from '../src/shared/fishing';
import { Block, isColor, PlotGrid } from '../src/shared/plotGrid';
import { makeSolid, plotFront, RIVER, SPAWN } from '../src/shared/village';

const share = (far: boolean) => {
  const n = FISH.map(() => 0);
  for (let i = 0; i < 1000; i++) n[pickFish((i + 0.5) / 1000, far)]++;
  return n;
};

test('물고기는 6종이고 흔함·드묾·아주 드묾이 색 블록 5·10·20개다', () => {
  expect(FISH.map((f) => [f.rarity, f.price]).sort().map(String)).toEqual(
    [['드묾', 10], ['드묾', 10], ['아주 드묾', 20], ['아주 드묾', 20], ['흔함', 5], ['흔함', 5]].map(String),
  );
});

test('흔한 물고기가 가장 많이 잡히고, 2종은 다리 건너에서만 잡힌다', () => {
  const near = share(false);
  FISH.forEach((f, i) => expect(near[i] > 0).toBe(!f.far));
  expect(FISH.filter((f) => f.far)).toHaveLength(2);
  const of = (rarity: string) => near.reduce((n, c, i) => n + (FISH[i].rarity === rarity ? c : 0), 0);
  expect(of('흔함')).toBeGreaterThan(of('드묾') * 2);
  expect(of('드묾')).toBeGreaterThan(of('아주 드묾') * 2);
  expect(share(true).every((n) => n > 0)).toBe(true);
  expect(pickFish(0.999999, false)).toBeLessThan(FISH.length);
});

test('낚시터는 걸어서 닿는 강가이고, 광장과 집 앞에서는 낚시할 수 없다', () => {
  const solid = makeSolid([]);
  const { minX, minZ, maxZ } = FISHING_SPOT;
  for (const z of [minZ, (minZ + maxZ) / 2, maxZ]) {
    expect(fishingSpot({ x: RIVER.minX - 0.31, z })).toBe('near');
    expect(solid(minX, z)).toBe(false);
  }
  expect(fishingSpot(SPAWN)).toBeNull();
  for (let i = 0; i < 30; i++) expect(fishingSpot(plotFront(i)) || canTrade(plotFront(i))).toBeFalsy();
});

test('교환대는 막혀 있고, 바로 앞에 서면 쓸 수 있다', () => {
  const solid = makeSolid(Array.from({ length: 30 }, () => new PlotGrid()));
  const x = (BOOTH.minX + BOOTH.maxX) / 2;
  expect(solid(x, (BOOTH.minZ + BOOTH.maxZ) / 2)).toBe(true);
  expect(solid(x, BOOTH.maxZ + 0.4)).toBe(false);
  expect(canTrade({ x, z: BOOTH.maxZ + 0.4 })).toBe(true);
  expect(canTrade(SPAWN)).toBe(false);
  expect(solid(SPAWN.x, SPAWN.z)).toBe(false);
});

test('색 블록은 여섯 가지다', () => {
  const all = Array.from({ length: 13 }, (_, b) => b as Block);
  expect(all.filter(isColor)).toEqual([Block.Red, Block.Yellow, Block.Green, Block.Blue, Block.Purple, Block.Pink]);
  const g = new PlotGrid();
  g.set(1, 2, 3, Block.Pink);
  const copy = new PlotGrid();
  copy.load(g.encode());
  expect(copy.get(1, 2, 3)).toBe(Block.Pink);
});
