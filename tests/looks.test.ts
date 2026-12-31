import { expect, test } from 'vitest';
import { HAIRS, isLookChoice, OUTFIT_NAMES, SHIRTS, startLook, STYLE_NAMES } from '../src/shared/looks';

test('모두 고르거나 일부만 골라도 된다', () => {
  for (const look of [{ style: 5, hair: 3, outfit: 3, shirt: 6 }, { hair: 1, shirt: 2 }, { style: 0 }, {}])
    expect(isLookChoice(look)).toBe(true);
});

test.each([
  ['없는 머리 모양', { style: 6 }],
  ['없는 옷', { outfit: 4 }],
  ['없는 머리색', { hair: 4 }],
  ['없는 옷 색', { style: 1, shirt: 7 }],
  ['음수', { style: -1 }],
  ['소수', { outfit: 0.5 }],
  ['글자', { style: '1' }],
  ['빈 값', { style: null }],
  ['모습이 아닌 것', null],
  ['배열', []],
  ['숫자', 3],
])('%s은(는) 받지 않는다', (_name, look) => {
  expect(isLookChoice(look)).toBe(false);
});

test('처음 모습은 골고루 나뉘고, 색은 전과 같다', () => {
  const looks = Array.from({ length: 30 }, (_, id) => startLook(id));
  expect(new Set(looks.map((l) => l.style)).size).toBe(STYLE_NAMES.length);
  expect(new Set(looks.map((l) => l.outfit)).size).toBe(OUTFIT_NAMES.length);
  expect(new Set(looks.map((l) => JSON.stringify(l))).size).toBe(30);
  looks.forEach((l, id) => {
    expect(isLookChoice(l)).toBe(true);
    expect([l.hair, l.shirt]).toEqual([id % HAIRS.length, id % SHIRTS.length]);
  });
});
