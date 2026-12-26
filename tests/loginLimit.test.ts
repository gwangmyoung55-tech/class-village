import { expect, test } from 'vitest';
import { LoginLimit } from '../src/server/loginLimit';

const MINUTE = 60_000;

test('연속 5번 틀리면 5분 동안 잠긴다', () => {
  const limit = new LoginLimit();
  for (let i = 0; i < 4; i++) limit.fail(1000);
  expect(limit.lockedUntil(1000)).toBeNull();
  limit.fail(1000);
  expect(limit.lockedUntil(1000)).toBe(1000 + 5 * MINUTE);
  expect(limit.lockedUntil(1000 + 5 * MINUTE)).toBeNull();
});

test('잠금이 풀리면 다시 5번의 기회가 있다', () => {
  const limit = new LoginLimit();
  for (let i = 0; i < 5; i++) limit.fail(0);
  for (let i = 0; i < 4; i++) limit.fail(6 * MINUTE);
  expect(limit.lockedUntil(6 * MINUTE)).toBeNull();
});

test('맞히면 처음부터 다시 센다', () => {
  const limit = new LoginLimit();
  for (let i = 0; i < 5; i++) limit.fail(0);
  limit.ok();
  expect(limit.lockedUntil(0)).toBeNull();
  for (let i = 0; i < 4; i++) limit.fail(0);
  expect(limit.lockedUntil(0)).toBeNull();
});

test('저장했다가 이어서 셀 수 있다', () => {
  const before = new LoginLimit();
  for (let i = 0; i < 4; i++) before.fail(0);
  const after = new LoginLimit(before.state);
  after.fail(0);
  expect(after.lockedUntil(0)).toBe(5 * MINUTE);
});
