import { expect, test } from 'vitest';
import { hashPin, samePin } from '../src/server/pin';

const salt = (n: number) => new Uint8Array(16).fill(n);

test('같은 번호와 소금은 같고, 어느 하나라도 다르면 다르다', async () => {
  const a = await hashPin('1234', salt(1));
  expect(samePin(a, await hashPin('1234', salt(1)))).toBe(true);
  expect(samePin(a, await hashPin('1235', salt(1)))).toBe(false);
  expect(samePin(a, await hashPin('1234', salt(2)))).toBe(false);
  expect(samePin(a, a.slice(0, 8))).toBe(false);
});
