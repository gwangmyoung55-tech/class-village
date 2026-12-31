import type { Look } from './protocol';

export const HAIRS = [0x4a2f22, 0x222831, 0x7a4a2a, 0xd9a441];
export const SHIRTS = [0x3f7fe0, 0xe8604c, 0x6bbf59, 0xffb13d, 0xb77be0, 0x2fa59a, 0xf08bb4];
// 저장된 번호가 가리키므로 순서를 바꾸지 않고 뒤에만 더한다
export const STYLE_NAMES = ['짧은 머리', '단발', '양갈래', '포니테일', '곱슬', '긴 머리'];
export const OUTFIT_NAMES = ['티셔츠', '후드티', '멜빵바지', '원피스'];

const COUNTS: Record<keyof Look, number> = {
  style: STYLE_NAMES.length,
  hair: HAIRS.length,
  outfit: OUTFIT_NAMES.length,
  shirt: SHIRTS.length,
};

/** 고르지 않은 것은 빠져 있어도 된다 */
export function isLookChoice(v: unknown): v is Partial<Look> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const choice = v as Partial<Look>;
  return (Object.keys(COUNTS) as (keyof Look)[]).every((k) => choice[k] === undefined || isIndex(choice[k], COUNTS[k]));
}

/** 아직 고르지 않은 아이의 모습. 골고루 나뉜다. */
export const startLook = (id: number): Look => ({
  style: id % COUNTS.style,
  hair: id % COUNTS.hair,
  outfit: (id + Math.floor(id / COUNTS.outfit)) % COUNTS.outfit,
  shirt: id % COUNTS.shirt,
});

function isIndex(v: unknown, length: number): boolean {
  return Number.isInteger(v) && (v as number) >= 0 && (v as number) < length;
}
