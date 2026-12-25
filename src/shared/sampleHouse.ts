import { Block, PlotGrid } from './plotGrid';

const WALLS = [Block.Wood, Block.Stone, Block.Dirt];
const ROOFS = [Block.Dirt, Block.Wood, Block.Stone];

/** 속도 시험용 견본 집. 같은 seed는 언제나 같은 집이다. */
export function sampleHouse(seed: number): PlotGrid {
  const g = new PlotGrid();
  const wall = WALLS[seed % 3];
  const roof = ROOFS[(seed + Math.floor(seed / 3)) % 3];
  const pane = seed % 4 < 2 ? Block.Window : Block.Glass;
  const twoStorey = seed % 5 < 2;

  if (twoStorey) {
    walls(g, 0, 2, wall, pane);
    slab(g, 3, 1, Block.Wood);
    walls(g, 4, 6, wall, pane);
    [0, 1, 3].forEach((inset, i) => slab(g, 7 + i, inset, roof));
  } else {
    walls(g, 0, 3, wall, pane);
    [0, 1, 2, 3, 4].forEach((inset, i) => slab(g, 4 + i, inset, roof));
  }

  // 방을 나누는 벽
  for (let x = 1; x <= 10; x++)
    for (let y = 0; y <= 2; y++) if (x < 5 || x > 6) g.set(x, y, 5, wall);

  // 문 자리는 비우고 위에 문틀을 둔다
  for (const x of [5, 6]) {
    for (const y of [0, 1]) g.set(x, y, 10, Block.Empty);
    g.set(x, 2, 10, Block.Door);
  }
  return g;
}

function walls(g: PlotGrid, bottom: number, top: number, wall: Block, pane: Block): void {
  for (let i = 1; i <= 10; i++)
    for (let y = bottom; y <= top; y++) {
      const b = y === bottom + 1 && [3, 4, 7, 8].includes(i) ? pane : wall;
      for (const edge of [1, 10]) {
        g.set(i, y, edge, b);
        g.set(edge, y, i, b);
      }
    }
}

function slab(g: PlotGrid, y: number, inset: number, block: Block): void {
  for (let x = inset; x < 12 - inset; x++)
    for (let z = inset; z < 12 - inset; z++) g.set(x, y, z, block);
}
