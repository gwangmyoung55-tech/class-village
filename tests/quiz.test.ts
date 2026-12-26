import { expect, test } from 'vitest';
import type { Problem } from '../src/server/quiz/problem';
import { answer, ask, NEW_QUIZ, type QuizState, type Source } from '../src/server/quiz/quiz';

const problem: Problem = { text: '3 + 4', answer: '7', hint: '손가락', solution: '3 + 4 = 7' };
const source = (more: Partial<Problem> = {}): Source => ({ kind: 'basic', key: 'mix.x', unit: '혼합', problem: { ...problem, ...more } });
const start = (more?: Partial<Problem>) => ask(NEW_QUIZ, 0, () => source(more)).state;
const reply = (s: QuizState, id: number, attempt: number, text: string, now = 0) => answer(s, { id, attempt, text }, now);

test('문제를 받을 때 정답, 힌트, 풀이는 오지 않는다', () => {
  const { view } = ask(NEW_QUIZ, 0, () => source({ suffix: '개' }));
  expect(view).toEqual({ id: 1, unit: '혼합', text: '3 + 4', suffix: '개', attempt: 1, waitMs: 0 });
});

test('풀던 문제가 있으면 새로 내지 않는다', () => {
  const s = start();
  expect(ask(s, 0, () => { throw new Error('새로 냄'); }).view.id).toBe(1);
});

test('맞히면 보상은 한 번이고, 같은 답이 또 와도 같은 결과만 돌려준다', () => {
  const first = reply(start(), 1, 1, '7');
  expect(first).toMatchObject({ result: { id: 1, attempt: 1, kind: 'right' }, reward: true });
  expect(first.finished).toEqual({ kind: 'basic', key: 'mix.x', wrongs: 0, solved: true });
  const again = reply(first.state, 1, 1, '7');
  expect(again.result).toEqual(first.result);
  expect(again.reward).toBeFalsy();
  expect(again.finished).toBeUndefined();
  // 다음 문제를 받은 뒤에 늦게 온 것도 마찬가지다
  const next = ask(first.state, 0, () => source());
  expect(next.view.id).toBe(2);
  expect(reply(next.state, 1, 1, '7').reward).toBeFalsy();
});

test('한 번 틀리면 힌트를 주고, 5초 뒤 맞히면 보상은 똑같다', () => {
  const wrong = reply(start(), 1, 1, '8', 1000);
  expect(wrong.result).toEqual({ id: 1, attempt: 1, kind: 'wrong', hint: '손가락', waitMs: 5000 });
  expect(ask(wrong.state, 2000, () => source()).view).toMatchObject({ attempt: 2, waitMs: 4000, hint: '손가락' });
  expect(reply(wrong.state, 1, 2, '7', 5999)).toEqual({ state: wrong.state });
  const right = reply(wrong.state, 1, 2, '7', 6000);
  expect(right.reward).toBe(true);
  expect(right.finished).toMatchObject({ wrongs: 1, solved: true });
});

test('늦게 다시 받은 결과의 기다림은 그만큼 줄어 있다', () => {
  const wrong = reply(start(), 1, 1, '8', 1000);
  expect(reply(wrong.state, 1, 1, '8', 4000).result).toMatchObject({ kind: 'wrong', waitMs: 2000 });
});

test('두 번 틀리면 풀이를 보여 주고 같은 종류를 새로 낸다', () => {
  const one = reply(start(), 1, 1, '8', 0);
  const two = reply(one.state, 1, 2, '9', 5000);
  expect(two.result).toEqual({ id: 1, attempt: 2, kind: 'solution', answer: '7', solution: '3 + 4 = 7', waitMs: 5000 });
  expect(two.reward).toBeFalsy();
  expect(two.finished).toEqual({ kind: 'basic', key: 'mix.x', wrongs: 2, solved: false });
  let asked;
  const next = ask(two.state, 6000, (again) => ((asked = again), source()));
  expect(asked).toEqual({ kind: 'basic', key: 'mix.x' });
  expect(next.view).toMatchObject({ id: 2, attempt: 1, waitMs: 4000 });
  // 비슷한 문제는 한 번만이다
  const solved = reply(next.state, 2, 1, '7', 10_000);
  ask(solved.state, 10_000, (again) => ((asked = again), source()));
  expect(asked).toBeUndefined();
});

test('읽을 수 없는 답과 덜 약분한 답은 틀린 횟수로 세지 않는다', () => {
  const s = start({ answer: '3/4', reduced: true });
  for (const [text, kind] of [['', 'form'], ['6/8', 'reduce']]) {
    const r = reply(s, 1, 1, text);
    expect(r.result).toEqual({ id: 1, attempt: 1, kind });
    expect(r.state).toEqual(s);
  }
  expect(reply(s, 1, 1, '3/4').reward).toBe(true);
});

test('다른 번호로 온 답은 받지 않는다', () => {
  const s = start();
  for (const [id, attempt] of [[2, 1], [0, 1], [1, 2], [1, 0]]) expect(reply(s, id, attempt, '7')).toEqual({ state: s });
  expect(reply(NEW_QUIZ, 1, 1, '7')).toEqual({ state: NEW_QUIZ });
});

test('분수 정답은 화면에서 분수로 보이게 보낸다', () => {
  let s = start({ answer: '1 3/4' });
  s = reply(s, 1, 1, '1').state;
  expect(reply(s, 1, 2, '1', 5000).result).toMatchObject({ answer: '{1 3/4}' });
});
