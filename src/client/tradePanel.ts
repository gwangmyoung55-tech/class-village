import { FISH } from '../shared/constants';
import { canTrade } from '../shared/fishing';
import type { ClientMessage, ServerMessage } from '../shared/protocol';
import { Panel } from './panel';
import { FISH_COLORS } from './places';
import type { Village } from './villageScene';

const el = (id: string) => document.getElementById(id)!;

/** 광장 교환대의 창. 물고기를 색 블록으로 바꾼다. */
export class TradePanel extends Panel {
  private readonly rows: { row: HTMLElement; count: HTMLElement }[];
  private fish: number[] = [];
  private n = 0;

  constructor(
    private readonly village: Village,
    private readonly send: (m: ClientMessage) => void,
  ) {
    super('trade');
    this.rows = FISH.map(({ name, rarity, price }, kind) => {
      const row = document.createElement('li');
      const color = document.createElement('i');
      const count = document.createElement('span');
      const button = document.createElement('button');
      color.style.background = `#${FISH_COLORS[kind].toString(16).padStart(6, '0')}`;
      button.type = 'button';
      button.textContent = `1마리를 색 블록 ${price}개로`;
      button.setAttribute('aria-label', `${name} 1마리를 색 블록 ${price}개로 바꾸기`);
      button.onclick = () => this.trade(kind);
      row.append(color, `${name} (${rarity})`, count, button);
      return { row, count };
    });
    el('trade-fish').append(...this.rows.map((r) => r.row));
    el('trade-all').onclick = () => this.trade(null);
  }

  get prompt(): string | null {
    return canTrade(this.village.player) ? '물고기 교환하기' : null;
  }

  setFish(fish: number[]): void {
    this.fish = fish;
    this.rows.forEach(({ row, count }, i) => {
      row.hidden = !fish[i];
      count.textContent = `${fish[i]}마리`;
    });
    const colors = fish.reduce((sum, n, i) => sum + n * FISH[i].price, 0);
    el('trade-none').hidden = colors > 0;
    el('trade-all').hidden = colors === 0;
    el('trade-all').textContent = `모두 색 블록 ${colors}개로 바꾸기`;
    this.keepFocus();
  }

  receive(m: Extract<ServerMessage, { t: 'traded' }>): void {
    if (m.n !== this.n) return;
    this.setWaiting(false);
    if (m.colors) this.say(`색 블록 ${m.colors}개를 받았어요! 우리 집에서 C 키를 누르면 쓸 수 있어요.`);
    else if (m.why === 'save') this.say('저장하지 못했어요. 선생님께 알려 주세요.');
    else if (m.why === 'place') this.say('교환대 앞에서만 바꿀 수 있어요.');
  }

  private trade(kind: number | null): void {
    if (this.waiting || !this.fish.some((n, i) => n > 0 && (kind === null || kind === i))) return;
    this.setWaiting(true);
    this.send({ t: 'trade', n: ++this.n, fish: kind });
  }
}
