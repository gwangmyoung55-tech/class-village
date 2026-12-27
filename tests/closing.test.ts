import { expect, test } from 'vitest';
import { ClosingClock } from '../src/client/closing';

const min = (n: number) => n * 60_000;

test('5분 전과 1분 전에 한 번씩 알린다', () => {
  const c = new ClosingClock();
  c.set(min(40), 0);
  expect(c.read(min(34))).toEqual({ chip: null, warning: null });
  expect(c.read(min(35)).warning).toContain('5분 뒤');
  expect(c.read(min(35) + 16)).toEqual({ chip: '5분 뒤 닫혀요', warning: null });
  expect(c.read(min(37) + 1)).toEqual({ chip: '3분 뒤 닫혀요', warning: null });
  expect(c.read(min(39)).warning).toContain('1분 뒤');
  expect(c.read(min(41))).toEqual({ chip: '1분 뒤 닫혀요', warning: null });
});

test('늦게 들어오면 지난 알림은 하지 않고, 연장되면 다시 알린다', () => {
  const c = new ClosingClock();
  expect(c.read(0)).toEqual({ chip: null, warning: null });
  c.set(min(3), 0);
  expect(c.read(0)).toEqual({ chip: '3분 뒤 닫혀요', warning: null });
  c.set(min(13), 0);
  expect(c.read(0).chip).toBeNull();
  expect(c.read(min(8)).warning).toContain('5분 뒤');
  c.clear();
  expect(c.read(min(999))).toEqual({ chip: null, warning: null });
});
