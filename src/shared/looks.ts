import type { Look } from './protocol';

export const HAIRS = [0x4a2f22, 0x222831, 0x7a4a2a, 0xd9a441];
export const SHIRTS = [0x3f7fe0, 0xe8604c, 0x6bbf59, 0xffb13d, 0xb77be0, 0x2fa59a, 0xf08bb4];

export function isLook(v: unknown): v is Look {
  const { hair, shirt } = (v ?? {}) as Partial<Look>;
  return isIndex(hair, HAIRS.length) && isIndex(shirt, SHIRTS.length);
}

function isIndex(v: unknown, length: number): boolean {
  return Number.isInteger(v) && (v as number) >= 0 && (v as number) < length;
}
