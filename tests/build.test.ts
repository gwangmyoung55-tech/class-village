import { expect, test } from 'vitest';
import { overlaps, targetCell } from '../src/shared/build';
import { PLOT_D, PLOT_W } from '../src/shared/constants';
import { stepMover } from '../src/shared/movement';
import { Block, PlotGrid } from '../src/shared/plotGrid';
import { makeSolid, plotFront, plotOrigin } from '../src/shared/village';

const empty = () => Array.from({ length: 30 }, () => new PlotGrid());

test('집터 앞에 서면 바로 첫 블록을 놓을 수 있고, 집을 가득 채워도 막히지 않는다', () => {
  const plots = empty();
  for (const g of plots) for (let x = 0; x < 12; x++) for (let z = 0; z < 12; z++) g.set(x, 0, z, Block.Wood);
  const solid = makeSolid(plots);
  for (let i = 0; i < 30; i++) {
    const at = plotFront(i);
    expect(targetCell(at, i)).toEqual({ x: expect.any(Number), z: PLOT_D - 1 });
    for (const [dx, dz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]])
      expect(solid(at.x + dx, at.z + dz)).toBe(false);
    expect(stepMover(at, { heading: at.heading, speed: -1 }, 0.1, solid).z).toBeGreaterThan(at.z);
  }
});

test('어디서 어느 쪽을 봐도 고른 칸은 내 집터 안이고, 몸에 걸치지 않고, 바로 앞이다', () => {
  const o = plotOrigin(8);
  let found = 0;
  for (let x = -1.5; x <= 13.5; x += 0.37)
    for (let z = -1.5; z <= 13.5; z += 0.41)
      for (let h = 0; h < 6.3; h += 0.35) {
        const m = { x: o.x + x, z: o.z + z, heading: h };
        const cell = targetCell(m, 8);
        if (!cell) continue;
        found++;
        expect(cell.x >= 0 && cell.x < PLOT_W && cell.z >= 0 && cell.z < PLOT_D).toBe(true);
        expect(overlaps(m, 8, cell)).toBe(false);
        expect(Math.hypot(cell.x + 0.5 - x, cell.z + 0.5 - z)).toBeLessThan(2.8);
      }
  expect(found).toBeGreaterThan(15_000);
});

test('집터 밖을 보면 고른 칸이 없다', () => {
  const o = plotOrigin(3);
  expect(targetCell({ x: o.x + 0.5, z: o.z + 5, heading: -Math.PI / 2 }, 3)).toBeNull();
  expect(targetCell({ x: 0, z: 0, heading: 0 }, 3)).toBeNull();
});

test('뒤로 걸으며 놓으면 한 줄로 이어진다', () => {
  const o = plotOrigin(3);
  const plots = empty();
  let m = { x: o.x + 5.5, z: o.z + 2.5, heading: 0 };
  for (let i = 0; i < 120; i++) {
    const cell = targetCell(m, 3);
    if (cell) plots[3].set(cell.x, 0, cell.z, Block.Stone);
    m = stepMover(m, { heading: m.heading, speed: -1 }, 1 / 60, makeSolid(plots));
  }
  for (let z = 1; z <= 9; z++) expect(plots[3].get(5, 0, z), String(z)).toBe(Block.Stone);
});

test('집터 앞에서 비스듬히 봐도 가까운 칸을 고른다', () => {
  expect(targetCell({ ...plotFront(4), heading: 0.95 }, 4)).toEqual({ x: 4, z: 11 });
});
