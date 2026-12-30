import { PLOT_D, PLOT_H, PLOT_W } from '../shared/constants';
import { Block, type PlotGrid } from '../shared/plotGrid';
import { DOOR_UPPER, tileUv } from './blockArt';

export type PlotMesh = {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  uvs: Float32Array;
  /** 앞쪽은 막힌 블록, clearFrom부터는 뒤가 비치는 블록 */
  indices: Uint32Array;
  clearFrom: number;
};

/** 뒤가 비치는 블록 */
const isClear = (b: Block) => b === Block.Glass || b === Block.Window;
/** 막힌 이웃이 많은 구석일수록 어둡다: 이웃 3, 2, 1, 0 */
const CORNER_LIGHT = [0.58, 0.72, 0.86, 1];

// 면마다 법선과, 바깥에서 봤을 때 시계 반대 방향인 네 꼭짓점
const FACES: { n: number[]; corners: number[][] }[] = [
  { n: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { n: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 1, 0], corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

/** 꼭짓점마다, 그 면 앞에서 맞닿은 세 칸까지의 거리. 뒤의 하나는 대각선 칸이다. */
const AROUND = FACES.map(({ n, corners }) =>
  corners.map((corner) => {
    const [i, j] = [0, 1, 2].filter((k) => n[k] === 0);
    const at = (di: number, dj: number) => n.map((v, k) => v + (k === i ? di : k === j ? dj : 0));
    const [a, b] = [corner[i] ? 1 : -1, corner[j] ? 1 : -1];
    return [...at(a, 0), ...at(0, b), ...at(a, b)];
  }),
);

/** 집터 하나를 보이는 면만 모아 한 덩어리로 만든다. */
export function buildPlotMesh(g: PlotGrid): PlotMesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const plain: number[] = [];
  const clear: number[] = [];
  const shades = (x: number, y: number, z: number) => {
    const b = g.get(x, y, z);
    // 땅에 닿는 곳도 어둡게 해서 떠 보이지 않게 한다
    return y < 0 || (b !== Block.Empty && b !== Block.Door && !isClear(b)) ? 1 : 0;
  };

  const light = [1, 1, 1, 1];

  for (let y = 0; y < PLOT_H; y++)
    for (let z = 0; z < PLOT_D; z++)
      for (let x = 0; x < PLOT_W; x++) {
        const block = g.get(x, y, z);
        if (block === Block.Empty) continue;
        const tile = block === Block.Door && g.get(x, y - 1, z) === Block.Door ? DOOR_UPPER : block;
        // 같은 그림이 되풀이되어 보이지 않도록 칸마다 밝기를 아주 조금 달리한다
        const own = 0.97 + (((x * 7 + y * 13 + z * 5) % 7) / 6) * 0.06;
        for (let f = 0; f < FACES.length; f++) {
          const { n, corners } = FACES[f];
          const next = g.get(x + n[0], y + n[1], z + n[2]);
          // 비치는 블록과, 지나다니는 자리인 문 옆에서는 붙어 있는 면도 보인다
          if (next !== Block.Empty && (next === block || !(next === Block.Door || isClear(next)))) continue;
          const first = positions.length / 3;
          const [left, bottom, right, top] = tileUv(tile, n[1] ? 'top' : 'side');
          for (let k = 0; k < 4; k++) {
            const d = AROUND[f][k];
            const a = shades(x + d[0], y + d[1], z + d[2]);
            const b = shades(x + d[3], y + d[4], z + d[5]);
            light[k] = CORNER_LIGHT[a && b ? 0 : 3 - a - b - shades(x + d[6], y + d[7], z + d[8])];
          }
          corners.forEach((corner, k) => {
            positions.push(x + corner[0], y + corner[1], z + corner[2]);
            normals.push(n[0], n[1], n[2]);
            const c = linear(Math.min(1, light[k] * own));
            colors.push(c, c, c);
            uvs.push(k === 0 || k === 3 ? left : right, k < 2 ? bottom : top);
          });
          // 구석의 그늘이 고르게 번지도록 밝은 쪽 대각선으로 나눈다
          const into = isClear(block) ? clear : plain;
          if (light[0] + light[2] >= light[1] + light[3]) into.push(first, first + 1, first + 2, first, first + 2, first + 3);
          else into.push(first + 1, first + 2, first + 3, first + 1, first + 3, first);
        }
      }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colors: new Float32Array(colors),
    uvs: new Float32Array(uvs),
    indices: new Uint32Array([...plain, ...clear]),
    clearFrom: plain.length,
  };
}

/** Three.js의 꼭짓점 색은 선형 값이어야 한다. */
const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
