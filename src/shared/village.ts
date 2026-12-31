import { MAX_STUDENTS, PLOT_D, PLOT_W } from './constants';
import { within } from './area';
import { CROSSING, FAR_BANK } from './bridge';
import { BOOTH, SHOP } from './fishing';
import type { Mover } from './movement';
import { Block, type PlotGrid } from './plotGrid';

export type Solid = (x: number, z: number) => boolean;
export type BlockAt = (x: number, y: number, z: number) => boolean;
type FindBlock = (x: number, y: number, z: number) => Block;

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

/** 어느 집터에 와 있는지. 벽으로 둘러싸인 집도 있으므로 바로 옆까지 친다. */
export function plotAt({ x, z }: { x: number; z: number }): number | null {
  const near = 0.75;
  const at = PLOT_CELLS.findIndex((_, i) => {
    const o = plotOrigin(i);
    return x >= o.x - near && x <= o.x + PLOT_W + near && z >= o.z - near && z <= o.z + PLOT_D + near;
  });
  return at < 0 ? null : at;
}

/** 집터를 바라보며 바로 첫 블록을 놓을 수 있는 자리. 팻말을 가리지 않게 왼쪽에 선다. */
export function plotFront(i: number): Mover {
  const { x, z } = plotOrigin(i);
  return { x: x + 3.5, z: z + PLOT_D + 0.5, heading: 0 };
}

function makeFindBlock(plots: PlotGrid[]): FindBlock {
  const byCell = new Map(plots.map((g, i) => [PLOT_CELLS[i].cx + PLOT_CELLS[i].cz * COLUMNS, g]));
  return (x, y, z) => {
    const cx = Math.floor((x - FIRST) / PITCH);
    const cz = Math.floor((z - FIRST) / PITCH);
    if (cx < 0 || cx >= COLUMNS) return Block.Empty;
    const g = byCell.get(cx + cz * COLUMNS);
    if (!g) return Block.Empty;
    const bx = Math.floor(x - FIRST - cx * PITCH);
    const bz = Math.floor(z - FIRST - cz * PITCH);
    return g.get(bx, Math.floor(y), bz);
  };
}

/** 마을 좌표의 그 자리에 블록이 있는지 알려 주는 함수를 만든다. */
export function makeBlockAt(plots: PlotGrid[]): BlockAt {
  const find = makeFindBlock(plots);
  return (x, y, z) => find(x, y, z) !== Block.Empty;
}

/** 그 자리를 걸어서 지날 수 없는지 알려 주는 함수를 만든다. 문은 지나갈 수 있다. bridgeOpen은 다리가 완성되었는지 */
export function makeSolid(plots: PlotGrid[], bridgeOpen: () => boolean = () => false): Solid {
  const find = makeFindBlock(plots);
  const blocks = (x: number, y: number, z: number) => {
    const block = find(x, y, z);
    return block !== Block.Empty && block !== Block.Door;
  };
  return (x, z) => {
    if (x < WORLD.minX || x > WORLD.maxX || z < WORLD.minZ || z > WORLD.maxZ) return true;
    if (x >= RIVER.minX) return !bridgeOpen() || !(within({ x, z }, CROSSING) || within({ x, z }, FAR_BANK));
    if (within({ x, z }, BOOTH) || within({ x, z }, SHOP)) return true;
    return blocks(x, 0, z) || blocks(x, 1, z);
  };
}
