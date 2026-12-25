import { MAX_STUDENTS } from './constants';
import { Block, type PlotGrid } from './plotGrid';

export type Solid = (x: number, z: number) => boolean;
export type BlockAt = (x: number, y: number, z: number) => boolean;

export const RIVER = { minX: 52, maxX: 60 };
export const WORLD = { minX: -52, maxX: 76, minZ: -52, maxZ: 52 };
export const SPAWN = { x: 0, z: 0 };

const PITCH = 16;
const COLUMNS = 6;
const FIRST = -46;

// 6×6 칸에서 가운데 2×2 광장을 뺀 앞의 30칸
const PLOT_CELLS = Array.from({ length: COLUMNS * COLUMNS }, (_, i) => ({
  cx: i % COLUMNS,
  cz: Math.floor(i / COLUMNS),
}))
  .filter(({ cx, cz }) => !((cx === 2 || cx === 3) && (cz === 2 || cz === 3)))
  .slice(0, MAX_STUDENTS);

/** 집터의 가장 작은 x, z 모서리 */
export function plotOrigin(i: number): { x: number; z: number } {
  const { cx, cz } = PLOT_CELLS[i];
  return { x: cx * PITCH + FIRST, z: cz * PITCH + FIRST };
}

/** 마을 좌표의 그 자리에 블록이 있는지 알려 주는 함수를 만든다. */
export function makeBlockAt(plots: PlotGrid[]): BlockAt {
  const byCell = new Map(plots.map((g, i) => [PLOT_CELLS[i].cx + PLOT_CELLS[i].cz * COLUMNS, g]));
  return (x, y, z) => {
    const cx = Math.floor((x - FIRST) / PITCH);
    const cz = Math.floor((z - FIRST) / PITCH);
    if (cx < 0 || cx >= COLUMNS) return false;
    const g = byCell.get(cx + cz * COLUMNS);
    if (!g) return false;
    const bx = Math.floor(x - FIRST - cx * PITCH);
    const bz = Math.floor(z - FIRST - cz * PITCH);
    return g.get(bx, Math.floor(y), bz) !== Block.Empty;
  };
}

/** 그 자리를 걸어서 지날 수 없는지 알려 주는 함수를 만든다. */
export function makeSolid(plots: PlotGrid[]): Solid {
  const blockAt = makeBlockAt(plots);
  return (x, z) => {
    if (x < WORLD.minX || x > WORLD.maxX || z < WORLD.minZ || z > WORLD.maxZ) return true;
    if (x >= RIVER.minX && x <= RIVER.maxX) return true;
    return blockAt(x, 0, z) || blockAt(x, 1, z);
  };
}
