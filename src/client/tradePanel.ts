import { FISH } from '../shared/constants';
import { canTrade } from '../shared/fishing';
import type { ClientMessage, ServerMessage } from '../shared/protocol';
import { moveBetweenButtons } from './arrowButtons';
import { FISH_COLORS } from './places';
import type { Village } from './villageScene';

const el = (id: string) => document.getElementById(id)!;

/** 광장 교환대의 창. 물고기를 색 블록으로 바꾼다. */
export class TradePanel {
  private readonly panel = el('trade');
  private readonly rows: { row: HTMLElement; count: HTMLElement }[];
  private fish: number[] = [];
  private n = 0;
  private waiting = false;

  constructor(
    private readonly village: Village,
    private readonly send: (m: ClientMessage) => void,
  ) {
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
    el('trade-close').onclick = () => this.close();
    this.panel.onkeydown = (e) => {
      // 길게 누른 Enter가 물고기를 잇달아 바꾸지 않게 한다
      if (e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter')) e.preventDefault();
      else moveBetweenButtons(e);
    };
    window.addEventListener('keydown', (e) => {
      if (this.isOpen && e.code === 'Escape' && !e.isComposing) this.close();
    });
  }

  get isOpen(): boolean {
    return !this.panel.hidden;
  }

  get prompt(): string | null {
    return canTrade(this.village.player) ? '물고기 교환하기' : null;
  }

  open(): void {
    this.say('');
    this.setWaiting(false);
    this.panel.hidden = false;
    for (const id of ['top', 'bottom']) el(id).inert = true;
    // 길게 누른 Space가 단추를 누르지 않도록 단추가 아니라 창에 둔다
    this.panel.focus();
  }

  close(): void {
    if (!this.isOpen) return;
    this.panel.hidden = true;
    for (const id of ['top', 'bottom']) el(id).inert = false;
    (document.activeElement as HTMLElement | null)?.blur();
  }

  /** 새로 이어졌을 때. 답을 못 들은 교환의 결과는 새로 받은 재료에 들어 있다. */
  resume(): void {
    this.setWaiting(false);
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
    // 누른 단추가 사라졌으면 방향키를 다시 쓸 수 있게 창으로 돌아온다
    const at = document.activeElement;
    if (this.isOpen && (!this.panel.contains(at) || at?.closest('[hidden]'))) this.panel.focus();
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

  private setWaiting(waiting: boolean): void {
    this.waiting = waiting;
    for (const b of this.panel.querySelectorAll('button:not(#trade-close)')) b.setAttribute('aria-disabled', String(waiting));
  }

  private say(text: string): void {
    el('trade-status').textContent = text;
  }
}
