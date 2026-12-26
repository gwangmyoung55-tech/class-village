import { expect, test } from 'vitest';
import { grade } from '../src/server/quiz/grade';
import type { Problem } from '../src/server/quiz/problem';

const p = (answer: string, more: Partial<Problem> = {}): Problem => ({ text: '', hint: '', solution: '', answer, ...more });

test.each([
  ['0.5', '0.50'], ['0.5', '.5'], ['1200', ' 1,200 '], ['7', '７'], ['3/4', '6/8'], ['3/4', '0.75'], ['3/4', '３／４'],
  ['1 3/4', '7/4'], ['1 3/4', '1  3/4'], ['1 3/4', '1과 3/4'], ['1 3/4', '1과3/4'], ['2', '4/2'], ['3/4', '3 / 4'], ['1 1/2', '1½'], ['1/2', '½'], ['2 3/4', '2와 3/4'], ['3/4', '4분의 3'], ['1 3/4', '1과 4분의 3'],
])('%s의 답으로 "%s"은 맞다', (answer, text) => expect(grade(p(answer), text)).toBe('right'));

test('단위를 붙여 써도 맞다', () => {
  expect(grade(p('12', { suffix: 'cm' }), '12 cm')).toBe('right');
  expect(grade(p('12', { suffix: 'cm²' }), '12cm2')).toBe('right');
  expect(grade(p('5', { suffix: '개' }), '5개')).toBe('right');
  expect(grade(p('60', { suffix: '°' }), '60도')).toBe('right');
  expect(grade(p('24', { suffix: 'cm' }), '24CM')).toBe('right');
  expect(grade(p('1 3/4', { suffix: 'L' }), '1 3/4 l')).toBe('right');
  expect(grade(p('24', { suffix: '분' }), '24분 뒤')).toBe('right');
});

test.each(['', '   ', 'abc', '3/0', '1 3/0', '1/2/3', '1 2', '-', '.', '1..2', '12 kg'])('"%s"은 읽을 수 없다', (text) =>
  expect(grade(p('12', { suffix: 'cm' }), text)).toBe('form'));

test('다른 수는 틀렸다', () => {
  expect(grade(p('3/4'), '3/5')).toBe('wrong');
  expect(grade(p('1 3/4'), '3/4')).toBe('wrong');
  expect(grade(p('12'), '-12')).toBe('wrong');
});

test('기약분수로 써야 하는 문제', () => {
  const q = p('3/4', { reduced: true });
  expect(grade(q, '3/4')).toBe('right');
  expect(grade(q, '6/8')).toBe('reduce');
  expect(grade(q, '0.75')).toBe('form');
  expect(grade(q, '4/6')).toBe('wrong');
  expect(grade(p('1 1/2', { reduced: true }), '3/2')).toBe('right');
});

test('글자 답은 띄어쓰기와 쉼표를 보지 않는다', () => {
  expect(grade(p('이등변 삼각형'), ' 이등변삼각형 ')).toBe('right');
  expect(grade(p('나, 다'), '나다')).toBe('right');
  expect(grade(p('마름모'), '사다리꼴')).toBe('wrong');
  expect(grade(p('마름모'), '')).toBe('form');
});

test('객관식은 보기 번호로 답한다', () => {
  const q = p('나', { choices: ['가', '나', '다'] });
  expect(grade(q, '1')).toBe('right');
  expect(grade(q, '0')).toBe('wrong');
  for (const bad of ['3', '-1', '나', '', '1.0']) expect(grade(q, bad)).toBe('form');
});
