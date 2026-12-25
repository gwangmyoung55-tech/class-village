import { PLOT_D, PLOT_H, PLOT_W } from './constants';

export enum Block {
  Empty = 0,
  Wood = 1,
  Stone = 2,
  Dirt = 3,
  Glass = 4,
  Door = 5,
  Window = 6,
}

/** 한 학생의 집터. 좌표는 집터 안에서의 칸 번호이고 y가 위다. */
export class PlotGrid {
  private readonly cells = new Uint8Array(PLOT_W * PLOT_H * PLOT_D);

  get(x: number, y: number, z: number): Block {
    return inside(x, y, z) ? this.cells[index(x, y, z)] : Block.Empty;
  }

  /** 집터 밖이면 아무것도 하지 않고 false를 돌려준다. */
  set(x: number, y: number, z: number, block: Block): boolean {
    if (!inside(x, y, z)) return false;
    this.cells[index(x, y, z)] = block;
    return true;
  }

  count(): number {
    return this.cells.reduce((n, b) => n + (b === Block.Empty ? 0 : 1), 0);
  }
}

function inside(x: number, y: number, z: number): boolean {
  return x >= 0 && x < PLOT_W && y >= 0 && y < PLOT_H && z >= 0 && z < PLOT_D;
}

function index(x: number, y: number, z: number): number {
  return x + PLOT_W * (z + PLOT_D * y);
}
