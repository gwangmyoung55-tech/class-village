import { within, type Area, type At } from './area';

/** 반이 함께 모은 블록과 필요한 블록 */
export type Bridge = { given: number; need: number };

/** 다리 위에서 걸을 수 있는 곳. 양쪽 땅과 조금 겹친다. */
export const CROSSING: Area = { minX: 51.9, maxX: 60.1, minZ: -1.4, maxZ: 1.4 };
/** 숲으로 둘러싸인 강 건너 빈터 */
export const FAR_BANK: Area = { minX: 60, maxX: 67, minZ: -13, maxZ: 8 };
/** 옆 집터에서 집을 짓는 자리(x<49)와 겹치지 않는다 */
const GIVE_AREA: Area = { minX: 49, maxX: 52, minZ: -2.5, maxZ: 2.5 };

export const isOpen = ({ given, need }: Bridge) => need > 0 && given >= need;
export const canGive = (at: At) => within(at, GIVE_AREA);
