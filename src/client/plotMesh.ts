import { PLOT_D, PLOT_H, PLOT_W } from '../shared/constants';
import { Block, type PlotGrid } from '../shared/plotGrid';

export type PlotMesh = {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
};

export const BLOCK_COLORS: Record<Block, number> = {
  [Block.Empty]: 0x000000,
  [Block.Wood]: 0xd9a866,
  [Block.Stone]: 0xc4c0b8,
  [Block.Dirt]: 0xc9694a,
  [Block.Glass]: 0x9fd8ec,
  [Block.Door]: 0x3f7fa8,
  [Block.Window]: 0x7cc4e0,
};

// 면마다 법선과, 바깥에서 봤을 때 시계 반대 방향인 네 꼭짓점
const FACES: { n: number[]; corners: number[][] }[] = [
  { n: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { n: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 1, 0], corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

/** 집터 하나를 보이는 면만 모아 한 덩어리로 만든다. */
export function buildPlotMesh(g: PlotGrid): PlotMesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let y = 0; y < PLOT_H; y++)
    for (let z = 0; z < PLOT_D; z++)
      for (let x = 0; x < PLOT_W; x++) {
        const block = g.get(x, y, z);
        if (block === Block.Empty) continue;
        // 블록 사이가 구분되도록 번갈아 조금 다른 밝기를 준다
        const color = linearRgb(BLOCK_COLORS[block], (x + y + z) % 2 ? 1 : 0.94);
        for (const { n, corners } of FACES) {
          if (g.get(x + n[0], y + n[1], z + n[2]) !== Block.Empty) continue;
          const first = positions.length / 3;
          for (const [cx, cy, cz] of corners) {
            positions.push(x + cx, y + cy, z + cz);
            normals.push(...n);
            colors.push(...color);
          }
          indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
        }
      }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colors: new Float32Array(colors),
    indices: new Uint32Array(indices),
  };
}

/** Three.js의 꼭짓점 색은 선형 값이어야 한다. */
function linearRgb(hex: number, brightness: number): number[] {
  return [16, 8, 0].map((shift) => {
    const c = (((hex >> shift) & 255) / 255) * brightness;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
}
