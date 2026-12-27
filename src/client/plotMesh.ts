import { PLOT_D, PLOT_H, PLOT_W } from '../shared/constants';
import { Block, type PlotGrid } from '../shared/plotGrid';

export type PlotMesh = {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
};

/** 블록마다의 대표 색 */
export const BLOCK_COLORS: Record<Block, number> = {
  [Block.Empty]: 0x000000,
  [Block.Wood]: 0xd9a866,
  [Block.Stone]: 0xc4c0b8,
  [Block.Dirt]: 0xc9694a,
  [Block.Glass]: 0x9fd8ec,
  [Block.Door]: 0x9a6340,
  [Block.Window]: 0xfaf3e6,
  [Block.Red]: 0xe0483e,
  [Block.Yellow]: 0xffcf3f,
  [Block.Green]: 0x3fa65a,
  [Block.Blue]: 0x3f7fe0,
  [Block.Purple]: 0x8a5cc7,
  [Block.Pink]: 0xf58ab3,
};

/** 옆면 위에 덧그리는 네모: 왼쪽, 아래, 오른쪽, 위, 색 */
type Patch = [left: number, bottom: number, right: number, top: number, color: number];
const PATCHES: Partial<Record<Block, Patch[]>> = {
  [Block.Window]: [[0.1, 0.1, 0.47, 0.9, 0x7cc4e0], [0.53, 0.1, 0.9, 0.9, 0x7cc4e0]],
  [Block.Door]: [[0.14, 0.08, 0.86, 0.92, 0xc98a56], [0.7, 0.42, 0.8, 0.54, 0xffd34d]],
  [Block.Glass]: [[0.14, 0.52, 0.3, 0.86, 0xe9f8fd]],
};
const PATCH_LIFT = 0.008;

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

  const face = (corners: number[][], n: number[], color: number[]) => {
    const first = positions.length / 3;
    for (const corner of corners) {
      positions.push(...corner);
      normals.push(...n);
      colors.push(...color);
    }
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };

  for (let y = 0; y < PLOT_H; y++)
    for (let z = 0; z < PLOT_D; z++)
      for (let x = 0; x < PLOT_W; x++) {
        const block = g.get(x, y, z);
        if (block === Block.Empty) continue;
        // 블록 사이가 구분되도록 번갈아 조금 다른 밝기를 준다
        const color = linearRgb(BLOCK_COLORS[block], (x + y + z) % 2 ? 1 : 0.94);
        for (const { n, corners } of FACES) {
          const next = g.get(x + n[0], y + n[1], z + n[2]);
          // 문은 지나다니는 자리라서 그 옆 블록의 면도 보인다
          if (next !== Block.Empty && (next !== Block.Door || block === Block.Door)) continue;
          face(corners.map(([cx, cy, cz]) => [x + cx, y + cy, z + cz]), n, color);
          if (n[1] !== 0) continue;
          (PATCHES[block] ?? []).forEach(([left, bottom, right, top, hex], i) => {
            const [a, b, , d] = corners;
            const at = (u: number, v: number) =>
              [x, y, z].map((o, k) => o + a[k] + u * (b[k] - a[k]) + v * (d[k] - a[k]) + n[k] * PATCH_LIFT * (i + 1));
            face([at(left, bottom), at(right, bottom), at(right, top), at(left, top)], n, linearRgb(hex, 1));
          });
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
