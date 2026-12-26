import { RETRY_MS } from '../../shared/constants';
import type { ProblemView, Result } from '../../shared/protocol';
import { grade } from './grade';
import type { Problem } from './problem';

export type Origin = { kind: 'basic' | 'teacher'; key: string };
export type Source = Origin & { unit: string; problem: Problem };
export type Finished = Origin & { wrongs: number; solved: boolean };

/** 학생 한 명이 지금 풀고 있는 문제 */
export type QuizState = {
  lastId: number;
  /** 이 시각이 지나야 답할 수 있다 */
  retryAt: number;
  current?: Source & { id: number; wrongs: number };
  /** 두 번 틀려서 비슷한 문제를 새로 내야 하는 종류 */
  again?: Origin;
  /** 마지막으로 알린 결과. 연결이 끊겨 못 들었을 때 다시 알려 준다. */
  last?: Result;
};
export const NEW_QUIZ: QuizState = { lastId: 0, retryAt: 0 };

/** 풀던 문제를 보여 주거나, 없으면 새로 낸다. */
export function ask(
  s: QuizState,
  now: number,
  next: (again?: Origin) => Source,
): { state: QuizState; view: ProblemView } {
  let { current } = s;
  if (!current) {
    current = { ...next(s.again), id: s.lastId + 1, wrongs: 0 };
    s = { ...s, lastId: current.id, current, again: undefined };
  }
  const { id, unit, wrongs, problem } = current;
  const { text, choices, suffix, hint } = problem;
  return {
    state: s,
    view: {
      id, unit, text,
      ...(choices && { choices }),
      ...(suffix && { suffix }),
      attempt: wrongs + 1,
      waitMs: waitMs(s, now),
      ...(wrongs > 0 && { hint }),
    },
  };
}

/** 답을 채점한다. 받을 수 없는 답이면 결과가 없다. */
export function answer(
  s: QuizState,
  { id, attempt, text }: { id: number; attempt: number; text: string },
  now: number,
): { state: QuizState; result?: Result; reward?: boolean; finished?: Finished } {
  const { current, last } = s;
  if (last && last.id === id && last.attempt === attempt)
    return { state: s, result: 'waitMs' in last ? { ...last, waitMs: waitMs(s, now) } : last };
  if (!current || current.id !== id || current.wrongs + 1 !== attempt || now < s.retryAt) return { state: s };

  const { kind, key, problem, wrongs } = current;
  const mark = grade(problem, text);
  if (mark === 'form' || mark === 'reduce') return { state: s, result: { id, attempt, kind: mark } };
  if (mark === 'right') {
    const result: Result = { id, attempt, kind: 'right' };
    return {
      state: { ...s, current: undefined, last: result },
      result, reward: true, finished: { kind, key, wrongs, solved: true },
    };
  }

  const retryAt = now + RETRY_MS;
  if (wrongs === 0) {
    const result: Result = { id, attempt, kind: 'wrong', hint: problem.hint, waitMs: RETRY_MS };
    return { state: { ...s, retryAt, current: { ...current, wrongs: 1 }, last: result }, result };
  }
  const result: Result = {
    id, attempt, kind: 'solution', answer: shown(problem), solution: problem.solution, waitMs: RETRY_MS,
  };
  return {
    state: { ...s, retryAt, current: undefined, again: { kind, key }, last: result },
    result, finished: { kind, key, wrongs: wrongs + 1, solved: false },
  };
}

const waitMs = (s: QuizState, now: number) => Math.max(0, s.retryAt - now);

const shown = ({ answer, choices }: Problem) => (!choices && /^(\d+ )?\d+\/\d+$/.test(answer) ? `{${answer}}` : answer);
