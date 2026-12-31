import type { Look, LookChoice } from './protocol';

export const HAIRS = [0x4a2f22, 0x222831, 0x7a4a2a, 0xd9a441];
export const SHIRTS = [0x3f7fe0, 0xe8604c, 0x6bbf59, 0xffb13d, 0xb77be0, 0x2fa59a, 0xf08bb4];
// 저장된 번호가 가리키므로 순서를 바꾸지 않고 뒤에만 더한다
export const STYLE_NAMES = ['짧은 머리', '단발', '양갈래', '포니테일', '곱슬', '긴 머리'];
/** HAIRS, SHIRTS와 차례가 같다 */
export const HAIR_NAMES = ['갈색', '검정', '밤색', '금색'];
export const SHIRT_NAMES = ['파랑', '빨강', '초록', '주황', '보라', '청록', '분홍'];
/** 누구나 입는 옷. 그 뒤 번호는 옷가게의 옷이다. */
export const OUTFIT_NAMES = ['티셔츠', '후드티', '멜빵바지', '원피스'];
export const FREE_OUTFITS = OUTFIT_NAMES.length;
const SHOP_OUTFITS = 3;

type Basic = 'style' | 'hair' | 'outfit' | 'shirt';
const COUNTS: Record<Basic, number> = {
  style: STYLE_NAMES.length,
  hair: HAIRS.length,
  outfit: OUTFIT_NAMES.length,
  shirt: SHIRTS.length,
};

const KINDS = Object.keys(COUNTS) as Basic[];

/** 들어올 때 고른 모습. 무료인 것만 되고, 고르지 않은 것은 빠져 있어도 된다. */
export function isLookChoice(v: unknown): v is LookChoice {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const choice = v as LookChoice;
  return KINDS.every((k) => choice[k] === undefined || isIndex(choice[k], COUNTS[k]));
}

/** 번호가 있는 모습인지. 가진 옷인지는 따로 살핀다. */
export const isBasicLook = (look: Look) =>
  KINDS.every((k) => isIndex(look[k], COUNTS[k] + (k === 'outfit' ? SHOP_OUTFITS : 0)));

/** 아직 고르지 않은 아이의 모습. 골고루 나뉜다. */
export const startLook = (id: number): Look => ({
  style: id % COUNTS.style,
  hair: id % COUNTS.hair,
  outfit: (id + Math.floor(id / COUNTS.outfit)) % COUNTS.outfit,
  shirt: id % COUNTS.shirt,
  hat: -1,
  face: -1,
  back: -1,
});

function isIndex(v: unknown, length: number): boolean {
  return Number.isInteger(v) && (v as number) >= 0 && (v as number) < length;
}
