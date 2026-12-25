import { expect, test } from 'vitest';
import { Block, PlotGrid } from '../src/shared/plotGrid';
import { makeSolid, plotOrigin, RIVER, SPAWN, WORLD } from '../src/shared/village';

test('집터 30개가 서로, 그리고 광장과 겹치지 않는다', () => {
  const o = Array.from({ length: 30 }, (_, i) => plotOrigin(i));
  for (let a = 0; a < 30; a++) {
    for (let b = a + 1; b < 30; b++)
      expect(Math.abs(o[a].x - o[b].x) >= 16 || Math.abs(o[a].z - o[b].z) >= 16).toBe(true);
    expect(o[a].x >= 16 || o[a].x + 12 <= -16 || o[a].z >= 16 || o[a].z + 12 <= -16).toBe(true);
    expect(o[a].x + 12).toBeLessThan(RIVER.minX);
  }
});

test('몸이 닿는 높이의 블록과 강, 마을 밖만 막힌다', () => {
  const plots = Array.from({ length: 30 }, () => new PlotGrid());
  plots[7].set(2, 0, 3, Block.Wood);
  plots[7].set(4, 1, 3, Block.Wood);
  plots[7].set(6, 2, 3, Block.Wood);
  const solid = makeSolid(plots);
  const { x, z } = plotOrigin(7);
  expect(solid(x + 2.5, z + 3.5)).toBe(true);
  expect(solid(x + 4.5, z + 3.5)).toBe(true);
  expect(solid(x + 6.5, z + 3.5)).toBe(false);
  expect(solid(x + 2.5, z + 4.5)).toBe(false);
  expect(solid((RIVER.minX + RIVER.maxX) / 2, 0)).toBe(true);
  expect(solid(WORLD.minX - 0.1, 0)).toBe(true);
  expect(solid(0, WORLD.maxZ + 0.1)).toBe(true);
  expect(solid(SPAWN.x, SPAWN.z)).toBe(false);
});
