import { PLOT_D, PLOT_H, PLOT_W } from './constants';

export enum Block {
  Empty = 0,
  Wood = 1,
  Stone = 2,
  Dirt = 3,
  Glass = 4,
  Door = 5,
  Window = 6,
  // 여기부터는 교환대에서 받는 색 블록
  Red = 7,
  Yellow = 8,
  Green = 9,
  Blue = 10,
  Purple = 11,
  Pink = 12,
}
export const LAST_BLOCK = Block.Pink;
export const isColor = (block: Block) => block >= Block.Red;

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

  /** 기본 블록과 색 블록의 수 */
  tally(): { blocks: number; colors: number } {
    const colors = this.cells.reduce((n, b) => n + (isColor(b) ? 1 : 0), 0);
    return { blocks: this.count() - colors, colors };
  }

  /** 이어진 같은 칸을 '몇 개(36진수) + 블록(A가 빈 칸)'으로 묶은 글. 끝의 빈 칸은 적지 않는다. */
  encode(): string {
    let text = '';
    for (let i = 0; i < this.cells.length; ) {
      const block = this.cells[i];
      let end = i + 1;
      while (end < this.cells.length && this.cells[end] === block) end++;
      if (block !== Block.Empty || end < this.cells.length)
        text += (end - i).toString(36) + String.fromCharCode(65 + block);
      i = end;
    }
    return text;
  }

  load(text: string): void {
    this.cells.fill(Block.Empty);
    let i = 0;
    for (const [, count, letter] of text.matchAll(/([0-9a-z]+)([A-Z])/g)) {
      const block = letter.charCodeAt(0) - 65;
      const end = i + parseInt(count, 36);
      if (block <= LAST_BLOCK) this.cells.fill(block, i, end);
      i = end;
    }
  }
}

export function inside(x: number, y: number, z: number): boolean {
  return x >= 0 && x < PLOT_W && y >= 0 && y < PLOT_H && z >= 0 && z < PLOT_D;
}

function index(x: number, y: number, z: number): number {
  return x + PLOT_W * (z + PLOT_D * y);
}
