import { within, type Area, type At } from './area';
import { FISH } from './constants';

/** 강가의 낚시터 */
export const FISHING_SPOT: Area = { minX: 49.5, maxX: 52, minZ: 5, maxZ: 13 };
/** 다리 건너 낚시터 */
export const FAR_SPOT: Area = { minX: 60, maxX: 62.5, minZ: -12, maxZ: -4 };
/** 광장의 교환대. 걸어서 지나갈 수 없다. */
export const BOOTH: Area = { minX: 4, maxX: 8, minZ: -8, maxZ: -6.5 };
const TRADE_AREA: Area = { minX: BOOTH.minX - 1.5, maxX: BOOTH.maxX + 1.5, minZ: BOOTH.minZ - 1.5, maxZ: BOOTH.maxZ + 2.5 };

/** 교환대 맞은편의 옷가게 */
export const SHOP: Area = { ...BOOTH, minX: -8, maxX: -4 };
const SHOP_AREA: Area = { ...TRADE_AREA, minX: SHOP.minX - 1.5, maxX: SHOP.maxX + 1.5 };
export const canShop = (at: At) => within(at, SHOP_AREA);

/** 어느 낚시터에 서 있는지 */
export const fishingSpot = (at: At) => (within(at, FISHING_SPOT) ? 'near' : within(at, FAR_SPOT) ? 'far' : null);
export const canTrade = (at: At) => within(at, TRADE_AREA);

/** roll(0 이상 1 미만)에 해당하는 물고기 번호. far는 다리 건너 낚시터인지 */
export function pickFish(roll: number, far: boolean): number {
  const weights = FISH.map((f) => (f.far && !far ? 0 : f.weight));
  let left = roll * weights.reduce((a, b) => a + b);
  return weights.findIndex((w) => (left -= w) < 0);
}
