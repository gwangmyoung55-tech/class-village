import { expect, test } from 'vitest';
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

test('문과 창문의 덧그림은 보이는 옆면에만, 면보다 살짝 앞에 그린다', () => {
  for (const [block, extra] of [[Block.Window, 2], [Block.Door, 2], [Block.Glass, 1], [Block.Wood, 0]]) {
    const g = new PlotGrid();
    g.set(3, 2, 5, block);
    const m = buildPlotMesh(g);
    expect(faces(m)).toBe(6 + 4 * extra);
    for (let i = 0; i < m.positions.length; i += 3) {
      const out = [3.5, 2.5, 5.5].reduce((s, mid, k) => s + (m.positions[i + k] - mid) * m.normals[i + k], 0);
      expect(out).toBeGreaterThan(0.499);
      expect(out).toBeLessThan(0.52);
    }
    // 옆이 모두 막히면 덧그림도 없다
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.set(3 + dx, 2, 5 + dz, Block.Wood);
    if (block !== Block.Door) expect(faces(buildPlotMesh(g))).toBe(4 * 5 + 2);
  }
});

test('문 옆 블록은 문 쪽 면도 그린다', () => {
  const g = new PlotGrid();
  g.set(3, 0, 5, Block.Stone);
  g.set(4, 0, 5, Block.Wood);
  const closed = faces(buildPlotMesh(g));
  g.set(4, 0, 5, Block.Door);
  const door = faces(buildPlotMesh(g));
  expect(closed).toBe(10);
  // 돌 6면 + 문은 돌에 닿지 않은 5면과 옆면 셋의 덧그림 둘씩
  expect(door).toBe(6 + 5 + 3 * 2);
});
