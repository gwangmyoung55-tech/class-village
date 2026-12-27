import type { Problem } from '../server/quiz/problem';
import type { Bridge } from './bridge';

export type { Problem };
/** units를 비우면 모든 단원에서 낸다 */
export type QuizChoice = { source: 'mix' | 'basic' | 'teacher'; units: string[] };

export const OPEN_MINUTES = { min: 5, max: 240 };
export const EXTEND_MINUTES = 10;
export const PASSWORD_LENGTH = { min: 8, max: 64 };
export const MAX_PROBLEMS = 100;

/** 선생님이 보는 학생 한 명. house는 집터의 블록(PlotGrid 글) */
export type StudentView = { id: number; name: string; online: boolean; locked: boolean; house: string };
export type ClassView = {
  name: string;
  /** 닫힐 때까지 남은 시간. 닫혀 있으면 null */
  closesIn: number | null;
  students: StudentView[];
  bridge: Bridge;
  quiz: QuizChoice;
  problems: { id: number; problem: Problem }[];
};

/** 선생님이 반에 시키는 일 */
export type ClassCommand =
  | { do: 'open'; minutes: number }
  | { do: 'extend' }
  | { do: 'close' }
  | { do: 'rename'; name: string }
  | { do: 'addStudents'; names: string[] }
  | { do: 'renameStudent'; id: number; name: string }
  | { do: 'resetPin'; id: number }
  | { do: 'removeStudent'; id: number }
  | { do: 'restorePlot'; id: number }
  | { do: 'lockPlot'; id: number; locked: boolean }
  | { do: 'setQuiz'; quiz: QuizChoice }
  /** id가 없으면 새 문제 */
  | { do: 'saveProblem'; id?: number; problem: Problem }
  | { do: 'removeProblem'; id: number };

/** 이때 한 번만 볼 수 있는 학생 비밀번호 */
export type Pin = { name: string; pin: string };
/** full: 자리가 없음, name: 이미 있는 별명, missing: 없어진 학생이나 문제, closed: 마을이 닫혀 있음 */
export type CommandError = 'none' | 'full' | 'name' | 'missing' | 'closed';
export type CommandDone = { view: ClassView; pins?: Pin[] } | { error: CommandError };

export type Results = {
  students: { name: string; solved: number; failed: number }[];
  /** 많이 틀린 것부터 */
  missed: { unit: string; example: string; tried: number; wrongs: number }[];
};

export type MyClass = { code: string; name: string };
export type Me = { role: 'operator' } | { role: 'teacher'; login: string; classes: MyClass[] };

export type Desk = {
  invites: { id: number; code: string; until: number }[];
  teachers: { id: number; login: string; stopped: boolean; classes: number }[];
};
export type DeskCommand = { do: 'invite' } | { do: 'dropInvite' | 'reset' | 'stop' | 'resume'; id: number };
