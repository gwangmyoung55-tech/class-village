import { PLOT_D, PLOT_W } from './constants';
import { Block, type PlotGrid } from './plotGrid';

type Three = [number, number, number];
/** 집터 안의 좌표로 나타낸 눈길 */
export type Ray = { from: Three; to: Three };
/** 눈길이 처음 닿은 칸과 그 면의 방향. 빈 땅이면 cell의 y가 -1 */
export type Hit = { cell: Three; face: Three };

const FAR = 80;

/** 가리킨 블록이나 집터의 땅을 찾는다. 칸을 하나씩 건너가며 살핀다. */
export function pick(plot: PlotGrid, { from, to }: Ray): Hit | null {
  const cell = from.map(Math.floor) as Three;
  const next = from.map((v, k) => (to[k] === 0 ? Infinity : (cell[k] + (to[k] > 0 ? 1 : 0) - v) / to[k]));
  for (;;) {
    const k = next.indexOf(Math.min(...next));
    if (!(next[k] < FAR)) return null;
    const step = Math.sign(to[k]);
    cell[k] += step;
    next[k] += step / to[k];
    const face: Three = [0, 0, 0];
    face[k] = -step;
    if (cell[1] < 0) return cell[0] >= 0 && cell[0] < PLOT_W && cell[2] >= 0 && cell[2] < PLOT_D ? { cell, face } : null;
    if (plot.get(...cell) !== Block.Empty) return { cell, face };
  }
}

/** 처음 닿은 면을 넓게 편 평면에서 지금 가리키는 칸. 누른 채 움직일 때 블록이 내 쪽으로 쌓이지 않게 한다. */
export function pickOnPlane({ from, to }: Ray, { cell, face }: Hit): Hit | null {
  const k = face.findIndex((v) => v !== 0);
  const t = (cell[k] + (face[k] > 0 ? 1 : 0) - from[k]) / to[k];
  if (!(t > 0 && t < FAR)) return null;
  const at = from.map((v, i) => Math.floor(v + to[i] * t)) as Three;
  at[k] = cell[k];
  return { cell: at, face };
}

/** 놓으면 생길 칸 */
export const beside = ({ cell, face }: Hit) => ({ x: cell[0] + face[0], y: cell[1] + face[1], z: cell[2] + face[2] });
