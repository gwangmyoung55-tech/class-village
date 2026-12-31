import { expect, test } from 'vitest';
import { canWear, dressed, isForSale, ITEMS, KEEPSAKE, outfitOf, payment } from '../src/shared/items';
import { startLook } from '../src/shared/looks';
import { canShop, canTrade } from '../src/shared/fishing';
import { parseClientMessage } from '../src/shared/protocol';
import { plotAt, plotFront, plotOrigin, SPAWN } from '../src/shared/village';

const [RAINCOAT, STRAW, CROWN, GLASSES] = ['비옷', '밀짚모자', '왕관', '동그란 안경'].map((n) => ITEMS.findIndex((i) => i.name === n));

test('옷가게 소품은 12개, 기념 소품은 4개다', () => {
  expect(ITEMS.filter((_, i) => isForSale(i))).toHaveLength(12);
  expect(ITEMS.filter((i) => i.how)).toHaveLength(4);
  expect(Object.values(KEEPSAKE).every((i) => ITEMS[i].how && !isForSale(i))).toBe(true);
});

test('흔한 물고기부터 쓴다', () => {
  expect(payment([1, 1, 1, 1, 0, 0], RAINCOAT)).toEqual([1, 1, 1, 0, 0, 0]);
  expect(payment([5, 0, 0, 0, 0, 0], RAINCOAT)).toEqual([3, 0, 0, 0, 0, 0]);
  expect(payment([0, 0, 0, 1, 0, 0], STRAW)).toEqual([0, 0, 0, 1, 0, 0]);
});

test('모자라거나, 드문 물고기가 없거나, 파는 것이 아니면 바꿀 수 없다', () => {
  expect(payment([1, 1, 0, 0, 0, 0], RAINCOAT)).toBeNull();
  expect(payment([9, 9, 0, 0, 0, 0], CROWN)).toBeNull();
  expect(payment([9, 9, 1, 1, 0, 0], CROWN)).toEqual([0, 0, 1, 0, 0, 0]);
  expect(payment([9, 9, 9, 9, 9, 9], KEEPSAKE.fish)).toBeNull();
});

test('가진 것만 제자리에 걸칠 수 있다', () => {
  const look = startLook(3);
  const owned = new Set([RAINCOAT, STRAW]);
  expect(canWear(look, new Set())).toBe(true);
  expect(canWear(dressed(dressed(look, STRAW), RAINCOAT), owned)).toBe(true);
  expect(dressed(look, RAINCOAT).outfit).toBe(outfitOf(RAINCOAT));
  for (const bad of [{ hat: CROWN }, { face: STRAW }, { hat: RAINCOAT }, { hat: 99 }, { hat: -2 }, { outfit: outfitOf(1) }, { outfit: 99 }, { style: 9 }])
    expect(canWear({ ...look, ...bad }, owned), JSON.stringify(bad)).toBe(false);
  expect(canWear(dressed(look, GLASSES), owned)).toBe(false);
});

test('잘못된 요청은 버린다', () => {
  const look = startLook(0);
  expect(parseClientMessage(JSON.stringify({ t: 'wear', look }))).toEqual({ t: 'wear', look });
  expect(parseClientMessage(JSON.stringify({ t: 'buy', n: 1, item: STRAW }))).toEqual({ t: 'buy', n: 1, item: STRAW });
  for (const bad of [{ t: 'buy', n: 1, item: KEEPSAKE.bridge }, { t: 'buy', n: 1, item: -1 }, { t: 'buy', item: 3 }, { t: 'wear' }, { t: 'wear', look: { ...look, hat: 'x' } }, { t: 'wear', look: { style: 0 } }])
    expect(parseClientMessage(JSON.stringify(bad))).toBeNull();
});

test('어느 집터에 와 있는지 안다', () => {
  for (let i = 0; i < 30; i++) {
    const { x, z } = plotOrigin(i);
    expect(plotAt({ x: x + 6, z: z + 6 })).toBe(i);
    expect(plotAt(plotFront(i))).toBe(i);
  }
  expect(plotAt(SPAWN)).toBeNull();
  expect(plotAt({ x: -32, z: -32 })).toBeNull();
});

test('옷가게와 교환대 앞은 겹치지 않는다', () => {
  expect([canShop({ x: -6, z: -5 }), canTrade({ x: -6, z: -5 })]).toEqual([true, false]);
  expect([canShop({ x: 6, z: -5 }), canTrade({ x: 6, z: -5 })]).toEqual([false, true]);
});
