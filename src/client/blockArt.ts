import { Block } from '../shared/plotGrid';
import { BLOCK_COLORS } from './blockColors';

/** 블록 그림을 모두 한 장에 모은 것. 한 장이라 집 하나를 한 번에 그릴 수 있다. 줄마다 윗면, 옆면 */
const TILE = 64;
/** 멀리서 이웃 그림이 번지지 않도록 둘레에 더 그려 두는 너비 */
const EDGE = 16;
const CELL = TILE + EDGE * 2;
/** 문 위에 놓인 문은 손잡이 없이 창이 난 위쪽 반이다 */
export const DOOR_UPPER = 13;
const COLUMNS = 14;
type Tile = Block | typeof DOOR_UPPER;
const WIDTH = CELL * COLUMNS;
const HEIGHT = CELL * 2;

type Side = 'top' | 'side';
/** 그림에서의 자리: 왼쪽, 아래, 오른쪽, 위 */
export function tileUv(block: Tile, side: Side): [number, number, number, number] {
  const left = block * CELL + EDGE;
  const top = (side === 'top' ? 0 : CELL) + EDGE;
  return [left / WIDTH, 1 - (top + TILE) / HEIGHT, (left + TILE) / WIDTH, 1 - top / HEIGHT];
}

type Pen = CanvasRenderingContext2D;
type Dice = () => number;
type Paint = (g: Pen, dice: Dice) => void;

/** 모든 블록 그림을 한 장에 그린다 */
export function drawBlockArt(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const all = canvas.getContext('2d')!;
  const tile = document.createElement('canvas');
  tile.width = tile.height = TILE;
  const g = tile.getContext('2d')!;
  // 빈 칸의 검은색이 멀리서 이웃 그림에 번지지 않게 한다
  fill(all, tone(BLOCK_COLORS[Block.Wood], 0.9), 0, 0, CELL, HEIGHT);
  for (let block = 1; block < COLUMNS; block++)
    (['top', 'side'] as const).forEach((side, row) => {
      g.clearRect(0, 0, TILE, TILE);
      paintOf(block as Tile, side)(g, seeded(block * 7 + row));
      all.save();
      all.beginPath();
      all.rect(block * CELL, row * CELL, CELL, CELL);
      all.clip();
      for (const dx of [-TILE, 0, TILE]) for (const dy of [-TILE, 0, TILE]) all.drawImage(tile, block * CELL + EDGE + dx, row * CELL + EDGE + dy);
      all.restore();
    });
  return canvas;
}

/** 언제나 같은 그림이 나오도록 정해진 차례의 수를 쓴다 */
function seeded(n: number): Dice {
  let s = n * 2654435761;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) | 0;
    return ((s ^ (s >>> 13)) >>> 0) / 4294967296;
  };
}

function tone(hex: number, by: number): string {
  const mix = (c: number) => Math.round(by > 1 ? c + (255 - c) * (by - 1) : c * by);
  return `rgb(${mix((hex >> 16) & 255)},${mix((hex >> 8) & 255)},${mix(hex & 255)})`;
}
const fill = (g: Pen, color: string, x = 0, y = 0, w = TILE, h = TILE) => {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
};
/** 위와 왼쪽은 밝게, 아래와 오른쪽은 어둡게 해서 도드라져 보이게 한다 */
function bevel(g: Pen, x: number, y: number, w: number, h: number, t: number, light = 0.35, dark = 0.22): void {
  fill(g, `rgba(255,255,255,${light})`, x, y, w, t);
  fill(g, `rgba(255,255,255,${light * 0.6})`, x, y + t, t, h - t);
  fill(g, `rgba(40,20,20,${dark})`, x, y + h - t, w, t);
  fill(g, `rgba(40,20,20,${dark * 0.7})`, x + w - t, y, t, h - t);
}
function speckle(g: Pen, dice: Dice, count: number, strength: number): void {
  for (let i = 0; i < count; i++) {
    const size = 2 + Math.floor(dice() * 3);
    fill(g, dice() < 0.5 ? `rgba(255,255,255,${strength * dice()})` : `rgba(50,30,20,${strength * dice()})`, dice() * TILE, dice() * TILE, size, size);
  }
}

/** 나무판, 벽돌처럼 재질이 보이는 그림 */
function paintOf(block: Tile, side: Side): Paint {
  if (block === DOOR_UPPER) return side === 'top' ? paintOf(Block.Door, side) : door(BLOCK_COLORS[Block.Door], true);
  const color = BLOCK_COLORS[block];
  switch (block) {
    case Block.Wood:
      return (g, dice) => {
        for (let i = 0; i < 4; i++) {
          const y = i * 16;
          fill(g, tone(color, [1, 0.94, 1.08, 0.97][i]), 0, y, TILE, 16);
          for (let k = 0; k < 3; k++) fill(g, 'rgba(120,70,25,0.16)', dice() * 40, y + 4 + k * 4, 12 + dice() * 26, 1);
          fill(g, 'rgba(255,240,210,0.3)', 0, y, TILE, 1.5);
          fill(g, 'rgba(95,55,20,0.5)', 0, y + 14.5, TILE, 1.5);
          const seam = i % 2 ? 20 : 48;
          fill(g, 'rgba(95,55,20,0.45)', seam, y, 1.5, 15);
          for (const nail of [seam - 4, seam + 4]) fill(g, 'rgba(85,50,20,0.55)', nail, y + 7, 2, 2);
        }
      };
    case Block.Stone:
      return bricks(color, 'rgb(120,115,110)', 2, 32, 0.09);
    case Block.Dirt:
      return bricks(color, 'rgb(236,214,190)', 4, 32, 0.1);
    case Block.Glass:
      return pane(0xeaf7fb, 4);
    case Block.Window:
      return side === 'top' ? (g) => (fill(g, tone(color, 0.97)), bevel(g, 0, 0, TILE, TILE, 3)) : windowFrame(color);
    case Block.Door:
      return side === 'top' ? (g) => fill(g, tone(color, 1)) : door(color, false);
    default:
      return (g, dice) => {
        fill(g, tone(color, 1));
        // 붓으로 칠한 나무판
        for (let i = 0; i < 14; i++) fill(g, `rgba(255,255,255,${0.04 + dice() * 0.06})`, dice() * 30, dice() * TILE, 16 + dice() * 24, 1);
        for (let i = 0; i < 4; i++) {
          fill(g, 'rgba(255,255,255,0.22)', 0, i * 16, TILE, 1.5);
          fill(g, 'rgba(40,20,30,0.2)', 0, i * 16 + 14.5, TILE, 1.5);
        }
      };
  }
}

function bricks(color: number, mortar: string, rows: number, width: number, vary: number): Paint {
  return (g, dice) => {
    fill(g, mortar);
    const h = TILE / rows;
    for (let r = 0; r < rows; r++)
      for (let c = -1; c < TILE / width; c++) {
        const x = c * width + (r % 2 ? width / 2 : 0);
        // 옆 블록과 이어지는 벽돌은 양쪽에서 같은 색이어야 한다
        const same = (c + TILE / width) % (TILE / width);
        const shade = 1 + vary * (((r * 5 + same * 3) % 5) / 2 - 1);
        fill(g, tone(color, shade), x + 1, r * h + 1, width - 2, h - 2);
        fill(g, 'rgba(255,255,255,0.22)', x + 1, r * h + 1, width - 2, 2);
        fill(g, 'rgba(50,25,20,0.18)', x + 1, r * h + h - 3, width - 2, 2);
      }
    speckle(g, dice, 50, 0.12);
  };
}

const PANE = 'rgba(165,220,238,0.42)';
function pane(frame: number, width: number): Paint {
  return (g) => {
    fill(g, tone(frame, 1));
    bevel(g, 0, 0, TILE, TILE, 1.5, 0.6, 0.18);
    hole(g, width, width, TILE - width * 2, TILE - width * 2);
  };
}
/** 비치는 유리와 빛줄기 */
function hole(g: Pen, x: number, y: number, w: number, h: number): void {
  g.clearRect(x, y, w, h);
  fill(g, PANE, x, y, w, h);
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.fillStyle = 'rgba(255,255,255,0.5)';
  for (const [at, wide] of [[0.25, 0.16], [0.5, 0.07]]) {
    g.beginPath();
    g.moveTo(x + w * at, y);
    g.lineTo(x + w * (at + wide), y);
    g.lineTo(x + w * (at + wide) - h * 0.55, y + h);
    g.lineTo(x + w * at - h * 0.55, y + h);
    g.fill();
  }
  g.restore();
}
function windowFrame(color: number): Paint {
  return (g) => {
    fill(g, tone(color, 1));
    bevel(g, 0, 0, TILE, TILE, 2, 0.6, 0.2);
    for (const x of [8, 34]) for (const y of [8, 32]) {
      fill(g, 'rgba(90,70,50,0.3)', x - 1.5, y - 1.5, 25, 23);
      hole(g, x, y, 22, 20);
    }
    fill(g, tone(color, 0.9), 2, 55, 60, 7);
    fill(g, 'rgba(255,255,255,0.7)', 2, 55, 60, 2);
  };
}
function door(color: number, upper: boolean): Paint {
  const leaf = 0xc98a56;
  return (g) => {
    fill(g, tone(color, 0.86));
    fill(g, tone(leaf, 1), 6, upper ? 5 : 0, 52, TILE);
    if (upper) {
      fill(g, 'rgba(70,35,15,0.45)', 13, 14, 38, 30);
      for (const x of [15, 33.5]) {
        fill(g, '#a9dcec', x, 16, 15.5, 26);
        fill(g, 'rgba(255,255,255,0.45)', x + 2, 18, 4, 20);
      }
      return;
    }
    for (const x of [12, 35]) {
      fill(g, tone(leaf, 0.86), x, 16, 17, 40);
      bevel(g, x, 16, 17, 40, 2, 0.2, 0.3);
    }
    g.fillStyle = '#ffd34d';
    g.beginPath();
    g.arc(53, 10, 3.4, 0, 7);
    g.fill();
    fill(g, 'rgba(255,255,255,0.7)', 51.5, 8, 2, 2);
  };
}

/** 단추에 보일 블록 그림. 옆면을 그린다. */
export function blockPictures(): (block: Block) => string {
  const art = drawBlockArt();
  const one = document.createElement('canvas');
  one.width = one.height = TILE;
  const g = one.getContext('2d')!;
  return (block) => {
    g.clearRect(0, 0, TILE, TILE);
    g.drawImage(art, block * CELL + EDGE, CELL + EDGE, TILE, TILE, 0, 0, TILE, TILE);
    return `url(${one.toDataURL()})`;
  };
}
