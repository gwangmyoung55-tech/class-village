import { expect, test } from 'vitest';
import { DOOR_UPPER, tileUv } from '../src/client/blockArt';
import { buildPlotMesh, type PlotMesh } from '../src/client/plotMesh';
import { Block, PlotGrid } from '../src/shared/plotGrid';

const faces = (m: PlotMesh) => m.indices.length / 6;

function filled(cells: number[][]): PlotGrid {
  const g = new PlotGrid();
  for (const [x, y, z] of cells) g.set(x, y, z, Block.Wood);
  return g;
}

function full(): PlotGrid {
  const cells: number[][] = [];
  for (let x = 0; x < 12; x++)
    for (let y = 0; y < 10; y++) for (let z = 0; z < 12; z++) cells.push([x, y, z]);
  return filled(cells);
}

test('바깥에서 보이는 면만 만든다', () => {
  expect(faces(buildPlotMesh(new PlotGrid()))).toBe(0);
  expect(faces(buildPlotMesh(filled([[0, 0, 0]])))).toBe(6);
  expect(faces(buildPlotMesh(filled([[0, 0, 0], [1, 0, 0]])))).toBe(10);
  expect(faces(buildPlotMesh(full()))).toBe(768);
});

test('모든 면이 바깥쪽을 향한다', () => {
  const { positions: p, normals: n, indices } = buildPlotMesh(filled([[3, 2, 5]]));
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i] * 3, indices[i + 1] * 3, indices[i + 2] * 3];
    const u = [0, 1, 2].map((k) => p[b + k] - p[a + k]);
    const v = [0, 1, 2].map((k) => p[c + k] - p[a + k]);
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    expect(cross[0] * n[a] + cross[1] * n[a + 1] + cross[2] * n[a + 2]).toBeGreaterThan(0);
    // 법선이 블록 중심에서 바깥으로 향한다
    const out = [3.5, 2.5, 5.5].map((mid, k) => (p[a + k] - mid) * n[a + k]);
    expect(out[0] + out[1] + out[2]).toBeCloseTo(0.5);
  }
});

test('비치는 블록은 뒤에 모으고, 붙어 있는 블록의 면도 그린다', () => {
  const g = new PlotGrid();
  g.set(3, 0, 5, Block.Stone);
  g.set(4, 0, 5, Block.Wood);
  expect(faces(buildPlotMesh(g))).toBe(10);
  for (const clear of [Block.Glass, Block.Window]) {
    g.set(4, 0, 5, clear);
    const m = buildPlotMesh(g);
    expect(m.clearFrom).toBe(6 * 6);
    expect(faces(m)).toBe(6 + 5);
  }
  g.set(4, 0, 5, Block.Door);
  const m = buildPlotMesh(g);
  expect([faces(m), m.clearFrom]).toEqual([6 + 5, 11 * 6]);
});

test('블록마다 제 그림을 쓰고, 문 위의 문은 위쪽 반이다', () => {
  const g = new PlotGrid();
  g.set(0, 0, 0, Block.Door);
  g.set(0, 1, 0, Block.Door);
  g.set(5, 0, 5, Block.Wood);
  const { positions: p, normals: n, uvs } = buildPlotMesh(g);
  for (let i = 0; i < p.length / 3; i += 4) {
    const mid = [0, 1, 2].map((k) => (p[i * 3 + k] + p[(i + 2) * 3 + k]) / 2 - n[i * 3 + k] / 2);
    const tile = mid[0] > 1 ? Block.Wood : mid[1] > 1 ? DOOR_UPPER : Block.Door;
    const [left, bottom, right, top] = tileUv(tile, n[i * 3 + 1] ? 'top' : 'side');
    const seen = Array.from(uvs.slice(i * 2, i * 2 + 8));
    [left, bottom, right, bottom, right, top, left, top].forEach((v, k) => expect(seen[k]).toBeCloseTo(v));
  }
});

test('막힌 구석과 땅에 닿는 곳은 어둡다', () => {
  const high = new PlotGrid();
  high.set(3, 4, 5, Block.Wood);
  const plain = Math.min(...buildPlotMesh(high).colors);
  high.set(4, 5, 5, Block.Wood);
  expect(Math.min(...buildPlotMesh(high).colors)).toBeLessThan(plain * 0.9);
  const low = new PlotGrid();
  low.set(3, 0, 5, Block.Wood);
  expect(Math.min(...buildPlotMesh(low).colors)).toBeLessThan(plain * 0.9);
});
