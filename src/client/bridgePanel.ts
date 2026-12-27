import { canGive, isOpen, type Bridge } from '../shared/bridge';
import type { ClientMessage, GiveRefusal, ServerMessage } from '../shared/protocol';
import { Panel } from './panel';
import type { Village } from './villageScene';

const el = (id: string) => document.getElementById(id)!;

const REFUSALS: Record<GiveRefusal, string> = {
  place: '다리 앞에서만 보탤 수 있어요.',
  stock: '블록이 없어요. 문제를 풀면 받을 수 있어요.',
  limit: '이번에 보탤 수 있는 블록을 모두 보탰어요.',
  done: '다리가 이미 완성되었어요!',
  save: '저장하지 못했어요. 선생님께 알려 주세요.',
};

/** 다리에 기본 블록을 보태는 창. 반 전체가 모은 수와 내가 더 보탤 수 있는 수만 보여 준다. */
export class BridgePanel extends Panel {
  private readonly buttons = [1, 5, 10].map((amount) => ({ amount, button: el(`give-${amount}`) }));
  private bridge: Bridge = { given: 0, need: 0 };
  private blocks = 0;
  private gifts = 0;
  private n = 0;

  constructor(
    private readonly village: Village,
    private readonly send: (m: ClientMessage) => void,
  ) {
    super('give');
    for (const { amount, button } of this.buttons) button.onclick = () => this.give(Math.min(amount, this.most));
  }

  get prompt(): string | null {
    return !isOpen(this.bridge) && canGive(this.village.player) ? '다리에 블록 보태기' : null;
  }

  setBridge(bridge: Bridge): void {
    this.bridge = bridge;
    if (isOpen(bridge)) this.close();
    this.draw();
  }

  setStock(blocks: number, gifts: number): void {
    Object.assign(this, { blocks, gifts });
    this.draw();
  }

  receive(m: Extract<ServerMessage, { t: 'gave' }>): void {
    if (m.n !== this.n) return;
    this.setWaiting(false);
    this.say(m.why ? REFUSALS[m.why] : `블록 ${m.blocks}개를 보탰어요. 고마워요!`);
  }

  /** 지금 한 번에 보탤 수 있는 가장 많은 수 */
  private get most(): number {
    return Math.max(0, Math.min(this.blocks, this.gifts, this.bridge.need - this.bridge.given));
  }

  private give(blocks: number): void {
    if (this.waiting || blocks < 1) return;
    this.setWaiting(true);
    this.send({ t: 'give', n: ++this.n, blocks });
  }

  private draw(): void {
    const { given, need } = this.bridge;
    const bar = el('give-bar') as HTMLProgressElement;
    bar.max = Math.max(1, need);
    bar.value = given;
    el('give-total').textContent = `우리 반이 모은 블록 ${given} / ${need}개`;
    const { most } = this;
    el('give-mine').textContent =
      this.gifts < 1
        ? '이번에 보탤 수 있는 블록을 모두 보탰어요. 마을이 다음에 열리면 또 보탤 수 있어요.'
        : this.blocks < 1
          ? '가진 블록이 없어요. 문제를 풀면 받을 수 있어요.'
          : `이번에 ${this.gifts}개까지 더 보탤 수 있어요. 나는 블록이 ${this.blocks}개 있어요.`;
    // 1개, 5개, 그리고 보탤 수 있는 만큼 모두
    for (const { amount, button } of this.buttons) button.hidden = amount === 10 ? most < 1 : most <= amount;
    el('give-10').textContent = `${most}개 보태기`;
    this.keepFocus();
  }
}
