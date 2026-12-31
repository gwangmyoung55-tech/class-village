import { FISH } from '../shared/constants';
import { canShop } from '../shared/fishing';
import { dressed, isForSale, isRare, ITEMS, missing, payment } from '../shared/items';
import type { ClientMessage, ServerMessage } from '../shared/protocol';
import { fillChips } from './chips';
import type { LookPreview } from './lookPreview';
import { Panel } from './panel';
import type { Village } from './villageScene';
import type { Wardrobe } from './wardrobe';

const el = (id: string) => document.getElementById(id)!;
const TABS = [['outfit', '옷'], ['hat', '머리'], ['face', '얼굴'], ['back', '등']] as const;

/** 광장 옷가게의 창. 입어 보고 물고기와 바꾼다. */
export class ShopPanel extends Panel {
  private tab: (typeof TABS)[number][0] = 'outfit';
  /** 입어 보는 소품 */
  private trying: number | null = null;
  private fish: number[] = FISH.map(() => 0);
  private n = 0;

  constructor(
    private readonly village: Village,
    private readonly send: (m: ClientMessage) => void,
    private readonly wardrobe: Wardrobe,
    private readonly preview: LookPreview,
  ) {
    super('shop');
    el('shop-buy').onclick = () => this.buy();
  }

  get prompt(): string | null {
    return canShop(this.village.player) ? '옷가게 구경하기' : null;
  }

  override open(): void {
    this.trying = null;
    super.open();
    this.preview.start(el('shop-look'), this.wardrobe.look);
    this.preview.face(this.tab === 'back');
    this.show();
  }

  setFish(fish: number[]): void {
    this.fish = fish;
    this.show();
  }

  show(): void {
    if (!this.isOpen) return;
    const { look, owned } = this.wardrobe;
    const { trying } = this;
    const count = (rare: boolean) => this.fish.reduce((sum, n, i) => sum + (isRare(i) === rare ? n : 0), 0);
    el('shop-fish').textContent = `흔한 물고기 ${count(false)}마리 · 드문 물고기 ${count(true)}마리`;
    fillChips(el('shop-tabs'), TABS.map(([key, name]) => ({ key, name, on: key === this.tab, pick: () => this.choose(key) })));
    fillChips(
      el('shop-items'),
      ITEMS.flatMap(({ name, slot, cost, rare }, i) => {
        if (slot !== this.tab || !isForSale(i)) return [];
        const note = owned.has(i) ? '가지고 있어요' : `${rare ? '드문 ' : ''}물고기 ${cost}마리`;
        return [{ key: String(i), name, note, on: i === trying, pick: () => this.tryOn(i) }];
      }),
    );
    const paid = trying === null || owned.has(trying) ? null : payment(this.fish, trying);
    el('shop-price').textContent = this.price(paid);
    el('shop-buy').hidden = !paid;
    this.preview.wear(trying === null ? look : dressed(look, trying));
    this.keepFocus();
  }

  receive(m: Extract<ServerMessage, { t: 'bought' }>): void {
    if (m.n !== this.n) return;
    this.setWaiting(false);
    if (!m.why) this.say(`이제 내 거예요! 지금 걸치고 있어요: ${ITEMS[m.item].name}`);
    else if (m.why === 'save') this.say('저장하지 못했어요. 선생님께 알려 주세요.');
    else if (m.why === 'place') this.say('옷가게 앞에서만 바꿀 수 있어요.');
    this.show();
  }

  private price(paid: number[] | null): string {
    const { trying } = this;
    if (trying === null) return '마음에 드는 것을 눌러 입어 보세요.';
    if (this.wardrobe.owned.has(trying)) return '가지고 있어요. 옷장(V 키)에서 언제든 걸칠 수 있어요.';
    if (paid) return `${paid.flatMap((n, i) => (n ? [`${FISH[i].name} ${n}마리`] : [])).join(', ')}와 바꿔요.`;
    return `${ITEMS[trying].rare ? '드문 ' : ''}물고기가 ${missing(this.fish, trying)}마리 더 필요해요.`;
  }

  private choose(tab: (typeof TABS)[number][0]): void {
    this.tab = tab;
    this.trying = null;
    this.say('');
    this.preview.face(tab === 'back');
    this.show();
  }

  private tryOn(item: number): void {
    this.trying = item;
    this.say('');
    this.show();
  }

  private buy(): void {
    if (this.waiting || this.trying === null) return;
    this.setWaiting(true);
    this.send({ t: 'buy', n: ++this.n, item: this.trying });
  }
}
