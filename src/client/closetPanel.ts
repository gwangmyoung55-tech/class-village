import { ITEMS, NONE, outfitOf, type Slot } from '../shared/items';
import { HAIR_NAMES, HAIRS, OUTFIT_NAMES, SHIRT_NAMES, SHIRTS, STYLE_NAMES } from '../shared/looks';
import type { Look } from '../shared/protocol';
import { fillChips, type Chip } from './chips';
import type { LookPreview } from './lookPreview';
import { Panel } from './panel';
import type { Wardrobe } from './wardrobe';

const el = (id: string) => document.getElementById(id)!;
const TABS = [['hair', '머리 모양'], ['outfit', '옷'], ['hat', '머리 소품'], ['face', '얼굴'], ['back', '등']] as const;
type Tab = (typeof TABS)[number][0];

/** 옷장. 어디서나 열어 가진 것으로 갈아입는다. */
export class ClosetPanel extends Panel {
  private tab: Tab = 'hair';

  constructor(
    private readonly wardrobe: Wardrobe,
    private readonly preview: LookPreview,
    canOpen: () => boolean,
  ) {
    super('closet');
    const open = () => canOpen() && this.open();
    el('closet-open').onclick = open;
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyV' || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
      if (open()) e.preventDefault();
    });
  }

  override open(): true {
    super.open();
    this.preview.start(el('closet-look'), this.wardrobe.look);
    this.preview.face(this.tab === 'back');
    this.show();
    return true;
  }

  show(): void {
    if (!this.isOpen) return;
    fillChips(el('closet-tabs'), TABS.map(([key, name]) => ({ key, name, on: key === this.tab, pick: () => this.choose(key) })));
    fillChips(el('closet-items'), this.items());
    fillChips(el('closet-colors'), this.colors());
    this.preview.wear(this.wardrobe.look);
    this.keepFocus();
  }

  private items(): Chip[] {
    const { tab } = this;
    if (tab === 'hair') return STYLE_NAMES.map((name, i) => this.chip('style', i, name));
    const slot: Slot | 'outfit' = tab;
    return [
      ...(slot === 'outfit' ? OUTFIT_NAMES.map((name, i) => this.chip('outfit', i, name)) : [this.chip(slot, NONE, '없음')]),
      ...ITEMS.flatMap(({ name, slot: s, how }, i) => {
        if (s !== slot) return [];
        if (this.wardrobe.owned.has(i)) return [this.chip(slot, slot === 'outfit' ? outfitOf(i) : i, name)];
        // 아직 받지 못한 기념 소품은 흐리게 보이고 받는 방법을 알려 준다
        return how ? [{ key: `${slot}-${i}`, name, note: how, on: false, off: true, pick: () => this.say(`${name}: ${how}`) }] : [];
      }),
    ];
  }

  private colors(): Chip[] {
    if (this.tab === 'hair') return HAIR_NAMES.map((name, i) => ({ ...this.chip('hair', i, name), color: HAIRS[i] }));
    if (this.tab === 'outfit') return SHIRT_NAMES.map((name, i) => ({ ...this.chip('shirt', i, name), color: SHIRTS[i] }));
    return [];
  }

  private chip(kind: keyof Look, value: number, name: string): Chip {
    return {
      key: `${kind}-${value}`, name, on: this.wardrobe.look[kind] === value,
      pick: () => {
        this.say('');
        this.wardrobe.wear({ [kind]: value });
      },
    };
  }

  private choose(tab: Tab): void {
    this.tab = tab;
    this.say(['hat', 'face', 'back'].includes(tab) ? '광장의 옷가게에서 물고기와 바꾼 소품도 여기에 모여요.' : '');
    this.preview.face(tab === 'back');
    this.show();
  }
}
