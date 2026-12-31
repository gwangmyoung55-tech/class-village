import { FISH } from './constants';
import { FREE_OUTFITS, isBasicLook, startLook } from './looks';
import type { Look } from './protocol';

export type Slot = 'hat' | 'face' | 'back';
export const SLOTS: Slot[] = ['hat', 'face', 'back'];
export const NONE = -1;

/** 소품. cost는 물고기 마릿수, rare면 드문 물고기여야 한다. how는 기념 소품을 받는 순간. 순서는 저장된 번호다. */
export const ITEMS: { name: string; slot: 'outfit' | Slot; cost?: number; rare?: true; how?: string }[] = [
  { name: '비옷', slot: 'outfit', cost: 3 },
  { name: '공룡 잠옷', slot: 'outfit', cost: 3 },
  { name: '한복', slot: 'outfit', cost: 3 },
  { name: '밀짚모자', slot: 'hat', cost: 1 },
  { name: '털모자', slot: 'hat', cost: 1 },
  { name: '토끼 머리띠', slot: 'hat', cost: 2 },
  { name: '왕관', slot: 'hat', cost: 1, rare: true },
  { name: '동그란 안경', slot: 'face', cost: 1 },
  { name: '별 선글라스', slot: 'face', cost: 2 },
  { name: '책가방', slot: 'back', cost: 1 },
  { name: '곰 인형 가방', slot: 'back', cost: 2 },
  { name: '나비 날개', slot: 'back', cost: 1, rare: true },
  { name: '낚시 모자', slot: 'hat', how: '첫 물고기를 잡으면 받아요' },
  { name: '건축가 안전모', slot: 'hat', how: '우리 집터에 블록을 50개 놓으면 받아요' },
  { name: '탐험가 모자', slot: 'hat', how: '친구 집터 3곳에 가 보면 받아요' },
  { name: '축하 풍선', slot: 'back', how: '우리 반이 다리를 완성하면 받아요' },
];
export const KEEPSAKE = { fish: 12, house: 13, visits: 14, bridge: 15 };
export const HOUSE_BLOCKS = 50;
export const VISITS = 3;

export const isForSale = (item: number) => ITEMS[item]?.cost !== undefined;
/** 옷인 소품은 무료 옷 뒤에 이어진다 */
export const outfitOf = (item: number) => FREE_OUTFITS + item;
/** 그 소품을 걸친 모습 */
export const dressed = (look: Look, item: number): Look => {
  const { slot } = ITEMS[item];
  return { ...look, [slot]: slot === 'outfit' ? outfitOf(item) : item };
};

/** 속도 시험용: 사람마다 다른 소품을 모두 걸친 모습 */
export function fullyDressed(i: number): Look {
  let look = startLook(i);
  for (const slot of ['outfit', ...SLOTS] as const) {
    const choices = ITEMS.flatMap((item, k) => (item.slot === slot ? [k] : []));
    look = dressed(look, choices[i % choices.length]);
  }
  return look;
}

const RARITY = ['흔함', '드묾', '아주 드묾'];
/** 흔한 것부터 */
const CHEAPEST = FISH.map((_, i) => i).sort(
  (a, b) => RARITY.indexOf(FISH[a].rarity) - RARITY.indexOf(FISH[b].rarity) || FISH[b].weight - FISH[a].weight || a - b,
);

/** 값으로 낼 물고기 번호마다의 마릿수. 흔한 물고기부터 쓰며, 모자라면 null */
export function payment(fish: number[], item: number): number[] | null {
  const { cost, rare } = ITEMS[item];
  if (cost === undefined) return null;
  let left = cost;
  const paid = FISH.map(() => 0);
  for (const kind of CHEAPEST) {
    if (rare && !isRare(kind)) continue;
    paid[kind] = Math.min(left, fish[kind] ?? 0);
    left -= paid[kind];
  }
  return left ? null : paid;
}

export const isRare = (fish: number) => FISH[fish].rarity !== '흔함';
/** 값에 모자란 마릿수 */
export function missing(fish: number[], item: number): number {
  const { cost = 0, rare } = ITEMS[item];
  return Math.max(0, cost - fish.reduce((sum, n, i) => sum + (rare && !isRare(i) ? 0 : n), 0));
}

/** 무료이거나 가진 것만 걸쳤는지 */
export function canWear(look: Look, owned: ReadonlySet<number>): boolean {
  if (!isBasicLook(look)) return false;
  if (look.outfit >= FREE_OUTFITS && !owned.has(look.outfit - FREE_OUTFITS)) return false;
  return SLOTS.every((slot) => look[slot] === NONE || (ITEMS[look[slot]]?.slot === slot && owned.has(look[slot])));
}
