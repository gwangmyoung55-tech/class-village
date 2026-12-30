import { BLOCK_COLORS } from '../client/blockColors';
import { PLOT_D, PLOT_H, PLOT_W } from '../shared/constants';
import { Block, PlotGrid } from '../shared/plotGrid';

const U = 9;
const WIDTH = (PLOT_W + PLOT_D) * U;
/** 낮은 집도 그림 크기가 너무 들쭉날쭉하지 않게 한다 */
const LOWEST = 4;

/** 집을 비스듬히 위에서 본 그림. turned면 반대쪽에서 본다. 앞쪽(길 쪽)이 z가 큰 쪽이다. */
export function housePicture(house: string, turned: boolean, label: string): HTMLCanvasElement {
  const plot = new PlotGrid();
  plot.load(house);
  const top = Math.max(LOWEST, 1 + highest(plot));
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH * 2;
  canvas.height = (((PLOT_W + PLOT_D) * U) / 2 + top * U + 6) * 2;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', label);
  const g = canvas.getContext('2d')!;
  g.scale(2, 2);
  const at = (x: number, y: number, z: number): [number, number] => [
    WIDTH / 2 + (x - z) * U,
    top * U + ((x + z) * U) / 2 - y * U + 2,
  ];
  const face = (color: string, ...points: [number, number, number][]) => {
    g.fillStyle = color;
    g.strokeStyle = 'rgba(39, 49, 74, 0.25)';
    g.beginPath();
    points.forEach((p) => g.lineTo(...at(...p)));
    g.closePath();
    g.fill();
    g.stroke();
  };
  face('#a9d98a', [0, 0, 0], [PLOT_W, 0, 0], [PLOT_W, 0, PLOT_D], [0, 0, PLOT_D]);
  // 먼 칸부터 그려 앞 칸이 가리게 한다
  for (let y = 0; y < top; y++)
    for (let z = 0; z < PLOT_D; z++)
      for (let x = 0; x < PLOT_W; x++) {
        const block = turned ? plot.get(PLOT_W - 1 - x, y, PLOT_D - 1 - z) : plot.get(x, y, z);
        if (block === Block.Empty) continue;
        const shade = (by: number) =>
          `rgb(${[16, 8, 0].map((s) => Math.round(((BLOCK_COLORS[block] >> s) & 255) * by)).join(',')})`;
        face(shade(0.86), [x, y, z + 1], [x + 1, y, z + 1], [x + 1, y + 1, z + 1], [x, y + 1, z + 1]);
        face(shade(0.7), [x + 1, y, z], [x + 1, y, z + 1], [x + 1, y + 1, z + 1], [x + 1, y + 1, z]);
        face(shade(1), [x, y + 1, z], [x + 1, y + 1, z], [x + 1, y + 1, z + 1], [x, y + 1, z + 1]);
      }
  return canvas;
}

/** 블록이 있는 가장 높은 층. 없으면 -1 */
function highest(plot: PlotGrid): number {
  for (let y = PLOT_H - 1; y >= 0; y--)
    for (let z = 0; z < PLOT_D; z++) for (let x = 0; x < PLOT_W; x++) if (plot.get(x, y, z) !== Block.Empty) return y;
  return -1;
}
