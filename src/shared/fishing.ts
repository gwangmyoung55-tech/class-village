import { FISH } from './constants';

type At = { x: number; z: number };
type Area = { minX: number; maxX: number; minZ: number; maxZ: number };

/** 강가의 낚시터 */
export const FISHING_SPOT: Area = { minX: 49.5, maxX: 52, minZ: 5, maxZ: 13 };
/** 광장의 교환대. 걸어서 지나갈 수 없다. */
export const BOOTH: Area = { minX: 4, maxX: 8, minZ: -8, maxZ: -6.5 };
const TRADE_AREA: Area = { minX: BOOTH.minX - 1.5, maxX: BOOTH.maxX + 1.5, minZ: BOOTH.minZ - 1.5, maxZ: BOOTH.maxZ + 2.5 };

export const within = ({ x, z }: At, a: Area) => x >= a.minX && x <= a.maxX && z >= a.minZ && z <= a.maxZ;
export const canFish = (at: At) => within(at, FISHING_SPOT);
export const canTrade = (at: At) => within(at, TRADE_AREA);

/** roll(0 이상 1 미만)에 해당하는 물고기 번호. far는 다리 건너 낚시터인지 */
export function pickFish(roll: number, far: boolean): number {
  const weights = FISH.map((f) => (f.far && !far ? 0 : f.weight));
  let left = roll * weights.reduce((a, b) => a + b);
  return weights.findIndex((w) => (left -= w) < 0);
}
