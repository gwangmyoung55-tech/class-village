import { isNearPlot, targetCell } from '../shared/build';
import { PLOT_H } from '../shared/constants';
import { Block, isColor } from '../shared/plotGrid';
import type { BuiltCell, ClientMessage, ServerMessage, Stock } from '../shared/protocol';
import './build.css';
import { blockPictures } from './blockArt';
import type { Village } from './villageScene';

type Kind = [Block, string];
const BASIC: Kind[] = [
  [Block.Wood, '나무'],
  [Block.Stone, '돌'],
  [Block.Dirt, '흙'],
  [Block.Glass, '유리'],
  [Block.Door, '문'],
  [Block.Window, '창문'],
];
const COLORS: Kind[] = [
  [Block.Red, '빨강'],
  [Block.Yellow, '노랑'],
  [Block.Green, '초록'],
  [Block.Blue, '파랑'],
  [Block.Purple, '보라'],
  [Block.Pink, '분홍'],
];
/** 누르고 있을 때 가장 빠르게 이어 놓는 간격 */
const HOLD_EVERY_MS = 60;

type Cell = { x: number; y: number; z: number };
/** 보냈지만 아직 답을 듣지 못한 일 */
type Pending = Cell & { n: number; cost: number; colored: boolean };
type Verb = 'place' | 'remove';

const el = (id: string) => document.getElementById(id)!;
const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y && a.z === b.z;

/** 내 집터에 블록을 놓고 부순다. 먼저 화면에 보여 주고, 서버가 거절하면 그 칸을 되돌린다. */
export class Builder {
  private me = 0;
  private kind = 0;
  private level = 0;
  private palette = BASIC;
  private stock: Stock = { blocks: 0, bait: 0, colors: 0, fish: [], gifts: 0 };
  private baitInUse = false;
  private pending: Pending[] = [];
  private lastRequest = 0;
  private readonly held = new Map<string, Verb>();
  /** 누르고 있는 동안 같은 칸에 거듭하지 않는다 */
  private lastCell?: Cell;
  private actedAt = 0;
  /** 집으로 보내 달라고 하고 답을 기다리는 중. 그동안 보낸 옛 자리는 서버가 나를 되돌려 놓게 한다. */
  goingHome = false;
  private readonly bar = el('build');
  private readonly pictures = blockPictures();

  /** canBuild는 마을에서 놀고 있는 동안에만 true */
  constructor(
    private readonly village: Village,
    private readonly send: (m: ClientMessage) => void,
    private readonly notify: (text: string) => void,
    private readonly canBuild: () => boolean,
    /** 집터가 아닌 곳에서 Space로 할 일이 있으면 하고 true */
    private readonly actElsewhere: () => boolean,
  ) {
    this.onClick(el('build-colors'), () => this.show(this.palette === BASIC ? COLORS : BASIC));
    this.onClick(el('build-up'), () => this.raise(1));
    this.onClick(el('build-down'), () => this.raise(-1));
    this.onClick(el('build-place'), () => this.press('place'));
    this.onClick(el('build-remove'), () => this.press('remove'));
    this.onClick(el('home'), () => this.goHome());
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => this.held.clear());
    this.show(BASIC);
    this.raise(0);
  }

  /** 새로 이어졌을 때. 답을 못 들은 일은 서버가 보낸 집에 이미 반영되어 있거나 없던 일이다. */
  welcome(me: number, houses: string[]): void {
    if (me !== this.me) {
      this.show(BASIC);
      this.raise(-PLOT_H);
    }
    this.me = me;
    this.goingHome = false;
    this.pending = [];
    this.village.setHouses(houses);
  }

  /** 마을을 떠날 때 */
  reset(): void {
    this.held.clear();
    this.goingHome = false;
    this.pending = [];
    this.village.setTarget(null);
  }

  receive(m: Extract<ServerMessage, { t: 'stock' | 'built' | 'refused' }>): void {
    if (m.t === 'stock') {
      this.stock = m;
      this.pending = this.pending.filter((p) => p.n > (m.n ?? 0));
      this.showStock();
    } else if (m.t === 'built') {
      for (const cell of m.cells) this.apply(cell);
    } else {
      const i = this.pending.findIndex((p) => same(p, m));
      if (i >= 0) this.pending.splice(i, 1);
      this.apply([this.me, m.x, m.y, m.z, m.block]);
      this.showStock();
      if (m.reason === 'locked') this.notify('선생님이 우리 집터를 잠갔어요. 지금은 지을 수 없어요');
      if (m.reason === 'person') this.notify('친구가 서 있어서 놓을 수 없어요');
      if (m.reason === 'stock') this.notifyEmpty();
      if (m.reason === 'busy') this.notify('너무 빨라요. 잠깐 쉬었다가 해 보세요');
      if (m.reason === 'save') this.notify('저장하지 못했어요. 선생님께 알려 주세요');
    }
  }

  /** 선생님이 집을 통째로 바꿨다. 앞서 놓은 칸의 답도 모두 이 안에 들어 있거나 곧 다시 온다. */
  replace(plot: number, house: string): void {
    if (plot === this.me) this.lastCell = undefined;
    this.village.setHouse(plot, house);
  }

  /** 놓거나 부수는 동안에는 보던 쪽을 그대로 보아야 한 줄로 이어진다 */
  get keepsFacing(): boolean {
    return this.held.size > 0 && this.isNear();
  }

  /** 프레임마다 걷기 뒤에 부른다. */
  update(now: number): void {
    const active = this.canBuild();
    if (!active) this.held.clear();
    const near = active && this.isNear();
    this.bar.hidden = !near;
    const verb = [...this.held.values()].at(-1);
    if (near && verb && now - this.actedAt >= HOLD_EVERY_MS) this.act(verb, false);
    const cell = near ? this.target() : null;
    this.village.setTarget(cell && { ...cell, block: this.palette[this.kind][0] });
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (!this.canBuild() || e.ctrlKey || e.altKey || e.metaKey) return;
    // 단추에 가 있을 때 Space는 그 단추를 누른다
    if (e.code === 'Space' && document.activeElement instanceof HTMLButtonElement) return;
    if (e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    switch (e.code) {
      case 'Space':
      case 'KeyX': {
        if (e.code === 'Space' && !this.isNear() && this.actElsewhere()) return;
        const verb = e.code === 'Space' ? 'place' : 'remove';
        this.held.delete(e.code);
        this.held.set(e.code, verb);
        return this.press(verb);
      }
      case 'KeyQ':
        return this.pick(this.kind + this.palette.length - 1);
      case 'KeyE':
        return this.pick(this.kind + 1);
      case 'KeyC':
        return this.show(this.palette === BASIC ? COLORS : BASIC);
      case 'KeyR':
        return this.raise(1);
      case 'KeyF':
        return this.raise(-1);
      case 'KeyZ':
        return this.village.lookFromBehind();
      case 'KeyH':
        return this.goHome();
    }
  };

  private onClick(button: HTMLElement, action: () => void): void {
    button.onclick = () => {
      if (this.canBuild()) action();
      button.blur();
    };
  }

  /** 미끼는 잡았을 때 서버가 줄인다. 던져 둔 동안에는 하나를 뺀 수를 보여 준다. */
  useBait(using: boolean): void {
    this.baitInUse = using;
    this.showStock();
  }

  /** 기본 블록이나 색 블록 가운데 고를 것을 늘어놓는다. */
  private show(palette: Kind[]): void {
    this.palette = palette;
    el('build-kinds').replaceChildren(
      ...palette.map(([block, name], i) => {
        const b = document.createElement('button');
        const color = document.createElement('i');
        color.style.backgroundImage = this.pictures(block);
        b.type = 'button';
        b.append(color, name);
        this.onClick(b, () => this.pick(i));
        return b;
      }),
    );
    el('build-colors').setAttribute('aria-pressed', String(palette === COLORS));
    this.pick(0);
  }

  private pick(i: number): void {
    this.kind = i % this.palette.length;
    [...el('build-kinds').children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === this.kind)));
  }

  private raise(by: number): void {
    this.level = Math.min(PLOT_H - 1, Math.max(0, this.level + by));
    el('build-level').textContent = `높이 ${this.level + 1}`;
  }

  private goHome(): void {
    if (this.goingHome) return;
    this.held.clear();
    this.raise(-PLOT_H);
    this.send({ t: 'home' });
    this.goingHome = true;
  }

  private isNear(): boolean {
    return isNearPlot(this.village.player, this.me);
  }

  private target(): Cell | null {
    const cell = targetCell(this.village.player, this.me);
    return cell && { ...cell, y: this.level };
  }

  private press(verb: Verb): void {
    this.lastCell = undefined;
    this.act(verb, true);
  }

  /** explain은 못 하는 까닭을 말해 줄지 */
  private act(verb: Verb, explain: boolean): void {
    if (this.goingHome) return;
    const cell = this.target();
    if (!cell) {
      if (!explain) return;
      return this.notify(
        this.isNear() ? '우리 집터 쪽을 바라보세요' : '여기는 우리 집터가 아니에요. H 키를 누르면 우리 집으로 가요',
      );
    }
    if (this.lastCell && same(this.lastCell, cell)) return;
    const old = this.village.house(this.me).get(cell.x, cell.y, cell.z);
    const block = verb === 'place' ? this.palette[this.kind][0] : Block.Empty;
    if ((block === Block.Empty) === (old === Block.Empty)) {
      if (explain && verb === 'place') this.notify('이미 블록이 있어요. R 키로 높이를 올려 보세요');
      return;
    }
    this.lastCell = cell;
    const colored = isColor(verb === 'place' ? block : old);
    if (verb === 'place' && this.left(colored) <= 0) return this.notifyEmpty();
    this.actedAt = performance.now();
    this.pending.push({ ...cell, n: ++this.lastRequest, cost: verb === 'place' ? 1 : -1, colored });
    this.village.setBlock(this.me, cell.x, cell.y, cell.z, block);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) this.village.feel(cell.x, cell.y, cell.z, block, old);
    this.send({ t: 'build', n: this.lastRequest, ...cell, block });
    this.showStock();
    if (block === Block.Door && cell.y <= 1 && !this.hasDoorBeside(cell))
      this.notify('문은 위아래로 두 칸을 놓아야 드나들 수 있어요');
  }

  private hasDoorBeside({ x, y, z }: Cell): boolean {
    const house = this.village.house(this.me);
    return [y - 1, y + 1].some((level) => house.get(x, level, z) === Block.Door);
  }

  /** 아직 답을 기다리는 칸은 내가 본 대로 둔다. 마지막 답이 오면 서버와 같아진다. */
  private apply([plot, x, y, z, block]: BuiltCell): void {
    if (plot === this.me && this.pending.some((p) => same(p, { x, y, z }))) return;
    this.village.setBlock(plot, x, y, z, block);
  }

  private left(colored: boolean): number {
    const known = colored ? this.stock.colors : this.stock.blocks;
    return this.pending.reduce((left, p) => (p.colored === colored ? left - p.cost : left), known);
  }

  private showStock(): void {
    const { bait, fish } = this.stock;
    const parts = [
      `블록 ${Math.max(0, this.left(false))}`,
      `미끼 ${bait - (this.baitInUse && bait ? 1 : 0)}`,
      `물고기 ${fish.reduce((a, b) => a + b, 0)}`,
      `색 블록 ${Math.max(0, this.left(true))}`,
    ];
    el('stock').textContent = parts.join(' · ');
  }

  private notifyEmpty(): void {
    this.notify(
      this.palette === COLORS
        ? '색 블록이 없어요. 낚시로 잡은 물고기를 광장 교환대에서 바꿀 수 있어요'
        : '블록이 없어요. P 키로 문제를 풀면 받을 수 있어요',
    );
  }
}
