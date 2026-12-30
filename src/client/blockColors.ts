import { Block } from '../shared/plotGrid';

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
