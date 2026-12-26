import { PLOT_D, PLOT_W } from './constants';
import { RADIUS, type Mover } from './movement';
import { plotOrigin } from './village';

/** 이보다 멀리 있는 칸에는 놓거나 부술 수 없다 */
export const REACH = 4;
const STEP = 0.05;
const FAR = 2;

type Cell = { x: number; z: number };

/** 몸이 그 칸에 걸치는지 */
export function overlaps(m: { x: number; z: number }, plot: number, cell: Cell): boolean {
  const o = plotOrigin(plot);
  const [x, z] = [m.x - o.x - cell.x, m.z - o.z - cell.z];
  return x > -RADIUS && x < 1 + RADIUS && z > -RADIUS && z < 1 + RADIUS;
}

/** 바라보는 쪽에서 몸에 걸치지 않는 집터 안의 첫 칸. 손이 닿는 데 없으면 null */
export function targetCell(m: Mover, plot: number): Cell | null {
  const o = plotOrigin(plot);
  for (let d = 0; d <= FAR; d += STEP) {
    const cell = {
      x: Math.floor(m.x + Math.sin(m.heading) * d - o.x),
      z: Math.floor(m.z - Math.cos(m.heading) * d - o.z),
    };
    const inPlot = cell.x >= 0 && cell.x < PLOT_W && cell.z >= 0 && cell.z < PLOT_D;
    if (inPlot && !overlaps(m, plot, cell)) return cell;
  }
  return null;
}
