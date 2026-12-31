export const PLOT_W = 12;
export const PLOT_D = 12;
export const PLOT_H = 10;
export const MAX_STUDENTS = 30;
/** 1초에 걷는 칸 수 */
export const WALK_SPEED = 4.5;

/** 처음 접속할 때 가지는 재료 */
export const START_BLOCKS = 20;
export const START_BAIT = 1;
/** 마을이 열릴 때마다 처음 들어온 순간 모두에게 주는 미끼. 문제를 어려워해도 낚시와 소품을 즐기게 한다. */
export const FREE_BAIT = 2;
/** 문제 하나를 맞히면 받는 재료 */
export const REWARD_BLOCKS = 20;
export const REWARD_BAIT = 1;
/** 틀린 뒤 다시 답할 수 있을 때까지 */
export const RETRY_MS = 5000;

/** 물고기. price는 교환대에서 받는 색 블록 수, weight는 잡히는 비율, far는 다리 건너에서만 잡히는 것. 순서는 저장에 쓰이므로 바꾸지 않는다. */
export const FISH: { name: string; rarity: '흔함' | '드묾' | '아주 드묾'; price: number; weight: number; far?: true }[] = [
  { name: '피라미', rarity: '흔함', price: 5, weight: 40 },
  { name: '붕어', rarity: '흔함', price: 5, weight: 35 },
  { name: '메기', rarity: '드묾', price: 10, weight: 20 },
  { name: '황금잉어', rarity: '아주 드묾', price: 20, weight: 5 },
  { name: '은어', rarity: '드묾', price: 10, weight: 20, far: true },
  { name: '무지개송어', rarity: '아주 드묾', price: 20, weight: 5, far: true },
];
/** 던진 뒤 찌가 가라앉을 때까지 */
export const BITE_AFTER_MS = { min: 2000, max: 6000 };
/** 찌가 가라앉은 뒤 이 안에 당겨야 한다. 느린 인터넷에서 오가는 시간도 들어 있다. */
export const HOOK_WITHIN_MS = 2500;

/** 다리에 필요한 블록은 학생 수의 이만큼 배 */
export const BRIDGE_PER_STUDENT = 20;
/** 한 명이 마을이 열릴 때마다 다리에 보탤 수 있는 블록 */
export const GIVE_PER_OPENING = 10;
