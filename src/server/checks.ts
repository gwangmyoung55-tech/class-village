import { MAX_STUDENTS } from '../shared/constants';
import { OPEN_MINUTES, PASSWORD_LENGTH, MAX_PROBLEMS, type ClassCommand, type DeskCommand } from '../shared/staff';
import type { EnterRequest, NewClass } from './classObject';
import { isLookChoice } from '../shared/looks';
import { UNITS } from '../shared/units';
import { grade } from './quiz/grade';
import type { Problem } from './quiz/problem';
import type { QuizSetup } from './quizStore';

/** 밖에서 온 값이 약속과 맞는지 살피는 함수들 */

const isPin = (v: unknown): v is string => typeof v === 'string' && /^\d{4}$/.test(v);
export const isName = (v: unknown): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= 10 && v === v.trim() && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(v.replaceAll('\u200d', ''));

/** 32바이트 난수를 글자로 적은 것 */
export const isSecret = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{43}$/.test(v);

export const isLogin = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9가-힣_-]{2,20}$/.test(v);
export const isPassword = (v: unknown): v is string =>
  typeof v === 'string' && v.length >= PASSWORD_LENGTH.min && v.length <= PASSWORD_LENGTH.max;
/** 확인만 할 비밀번호. 길이 규칙이 바뀌어도 들어올 수 있게 넉넉히 받는다. */
export const isTyped = (v: unknown): v is string => typeof v === 'string' && v.length >= 1 && v.length <= 200;

export function isEnter(v: unknown): v is EnterRequest {
  const { name, pin, look, device } = (v ?? {}) as Partial<EnterRequest>;
  return isName(name) && isPin(pin) && (look === undefined || isLookChoice(look)) && (device === undefined || isSecret(device));
}

export function isNewClass(v: unknown): v is NewClass {
  const { name, students, openMinutes, quiz } = (v ?? {}) as Partial<NewClass>;
  return (
    isName(name) &&
    typeof openMinutes === 'number' &&
    openMinutes >= 0 &&
    openMinutes <= 24 * 60 &&
    Array.isArray(students) &&
    students.length >= 1 &&
    students.length <= MAX_STUDENTS &&
    students.every((s) => isName(s?.name) && isPin(s?.pin)) &&
    new Set(students.map((s) => s.name)).size === students.length &&
    (quiz === undefined || isQuizSetup(quiz))
  );
}

function isQuizSetup(v: unknown): v is QuizSetup {
  const { source, units = [], problems = [] } = (v ?? {}) as Partial<QuizSetup>;
  return (
    (source === 'mix' || source === 'basic' || source === 'teacher') &&
    Array.isArray(units) && units.every((id) => UNITS.some((u) => u.id === id)) && new Set(units).size === units.length &&
    Array.isArray(problems) && problems.length <= MAX_PROBLEMS && problems.every(isProblem)
  );
}

const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim() !== '' && v.length <= max;

/** 스스로 적은 정답이 맞다고 채점되는 문제만 받는다. 풀이는 비워 둘 수 있다. */
export function isProblem(v: unknown): v is Problem {
  const { text, answer, hint, solution, choices, suffix, reduced } = (v ?? {}) as Partial<Problem>;
  if (!isText(text, 300) || !isText(answer, 80) || !isText(hint, 300)) return false;
  if (typeof solution !== 'string' || solution.length > 500) return false;
  if (suffix !== undefined && !isText(suffix, 10)) return false;
  if (reduced !== undefined && typeof reduced !== 'boolean') return false;
  if (choices === undefined) return answer.length <= 40 && !/\/\s*0+$/.test(answer.normalize('NFKC')) && grade(v as Problem, answer) === 'right';
  return (
    Array.isArray(choices) && choices.length >= 2 && choices.length <= 4 && choices.every((c) => isText(c, 80)) &&
    new Set(choices.map((c) => c.trim())).size === choices.length && choices.includes(answer)
  );
}

const isId = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

/** 약속에 있는 칸만 골라 담는다. 다르면 null */
export function readCommand(v: unknown): ClassCommand | null {
  const c = (v ?? {}) as Record<string, unknown>;
  const { id, name } = c;
  switch (c.do) {
    case 'open': {
      const { minutes } = c;
      return Number.isInteger(minutes) && (minutes as number) >= OPEN_MINUTES.min && (minutes as number) <= OPEN_MINUTES.max
        ? { do: 'open', minutes: minutes as number }
        : null;
    }
    case 'extend':
    case 'close':
      return { do: c.do };
    case 'rename':
      return isName(name) ? { do: 'rename', name } : null;
    case 'addStudents': {
      const { names } = c;
      return Array.isArray(names) && names.length >= 1 && names.length <= MAX_STUDENTS && names.every(isName)
        ? { do: 'addStudents', names }
        : null;
    }
    case 'renameStudent':
      return isId(id) && isName(name) ? { do: 'renameStudent', id, name } : null;
    case 'resetPin':
    case 'removeStudent':
    case 'restorePlot':
    case 'removeProblem':
      return isId(id) ? { do: c.do, id } : null;
    case 'lockPlot':
      return isId(id) && typeof c.locked === 'boolean' ? { do: 'lockPlot', id, locked: c.locked } : null;
    case 'setQuiz': {
      if (!isQuizSetup(c.quiz)) return null;
      const { source, units = [] } = c.quiz;
      return { do: 'setQuiz', quiz: { source, units } };
    }
    case 'saveProblem': {
      if ((id !== undefined && !isId(id)) || !isProblem(c.problem)) return null;
      const { text, answer, hint, solution, choices, suffix, reduced } = c.problem;
      const problem: Problem = {
        text, answer, hint, solution,
        ...(choices && { choices }), ...(suffix && { suffix }), ...(reduced && { reduced }),
      };
      return { do: 'saveProblem', ...(id !== undefined && { id }), problem };
    }
    default:
      return null;
  }
}

export function readDeskCommand(v: unknown): DeskCommand | null {
  const { do: what, id } = (v ?? {}) as Record<string, unknown>;
  if (what === 'invite') return { do: 'invite' };
  return (what === 'dropInvite' || what === 'reset' || what === 'stop' || what === 'resume') && isId(id) ? { do: what, id } : null;
}
