import { expect, test } from 'vitest';
import { readMath } from '../src/shared/mathText';

test('글 속의 분수를 골라낸다', () => {
  expect(readMath('리본 {1 3/4} m, {□/12}개')).toEqual([
    '리본 ', { whole: '1', top: '3', bottom: '4' }, ' m, ', { whole: '', top: '□', bottom: '12' }, '개',
  ]);
});

test('분자나 분모가 식이어도 대분수로 보지 않는다', () => {
  expect(readMath('{4 × 4/7 × 5}')).toEqual([{ whole: '', top: '4 × 4', bottom: '7 × 5' }]);
});

test('분수가 없는 글은 그대로 둔다', () => {
  expect(readMath('24 ÷ 8')).toEqual(['24 ÷ 8']);
  expect(readMath('{이상한 글}')).toEqual(['{이상한 글}']);
});
