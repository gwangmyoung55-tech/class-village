import { REWARD_BAIT, REWARD_BLOCKS, START_BAIT, START_BLOCKS } from '../shared/constants';
import type { ProblemView, Result } from '../shared/protocol';
import { makeBasic } from './quiz/basic';
import { makeDice, type Problem } from './quiz/problem';
import { answer, ask, NEW_QUIZ, type Origin, type QuizState, type Source } from './quiz/quiz';

/** 반의 문제 설정. units를 비우면 모든 단원에서 낸다. */
export type QuizSetup = { source: 'mix' | 'basic' | 'teacher'; units?: string[]; problems?: Problem[] };
export type Stock = { blocks: number; bait: number };

const dice = makeDice(Math.random);

/** 학생마다의 문제와 재료를 반의 저장소에 두고 꺼낸다. */
export class QuizStore {
  constructor(private readonly sql: SqlStorage) {}

  /** 재료 표가 없으면 만들고 모든 학생에게 처음 재료를 준다. 표가 생기기 전에 만든 반도 이때 갖춰진다. */
  prepare(): void {
    if (this.sql.exec("SELECT 1 FROM sqlite_master WHERE name = 'stock'").toArray().length) return;
    this.sql.exec(`
      CREATE TABLE stock (student INTEGER PRIMARY KEY, blocks INTEGER NOT NULL, bait INTEGER NOT NULL);
      CREATE TABLE quiz (student INTEGER PRIMARY KEY, state TEXT NOT NULL);
      CREATE TABLE finished (
        student INTEGER NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL,
        wrongs INTEGER NOT NULL, solved INTEGER NOT NULL, at INTEGER NOT NULL
      );
      CREATE INDEX finished_problem ON finished (student, kind, key, solved, at);
      CREATE TABLE problems (id INTEGER PRIMARY KEY, data TEXT NOT NULL);
      CREATE TABLE quiz_setup (source TEXT NOT NULL, units TEXT NOT NULL);
      INSERT INTO quiz_setup VALUES ('mix', '[]');
    `);
    this.sql.exec('INSERT INTO stock SELECT id, ?, ? FROM students', START_BLOCKS, START_BAIT);
  }

  configure({ source, units = [], problems = [] }: QuizSetup): void {
    this.sql.exec('UPDATE quiz_setup SET source = ?, units = ?', source, JSON.stringify(units));
    for (const p of problems) this.sql.exec('INSERT INTO problems (data) VALUES (?)', JSON.stringify(p));
  }

  stock(student: number): Stock {
    return this.sql.exec<Stock>('SELECT blocks, bait FROM stock WHERE student = ?', student).one();
  }

  ask(student: number, now: number): ProblemView {
    const before = this.read(student);
    const { state, view } = ask(before, now, (again) => this.next(student, again));
    if (state !== before) this.write(student, state);
    return view;
  }

  /** 채점, 보상, 기록을 사이에 쉬지 않고 한 번에 저장한다. */
  answer(student: number, reply: { id: number; attempt: number; text: string }, now: number): Result | undefined {
    const before = this.read(student);
    const { state, result, reward, finished } = answer(before, reply, now);
    if (state !== before) this.write(student, state);
    if (reward)
      this.sql.exec(
        'UPDATE stock SET blocks = blocks + ?, bait = bait + ? WHERE student = ?', REWARD_BLOCKS, REWARD_BAIT, student,
      );
    if (finished)
      this.sql.exec(
        'INSERT INTO finished VALUES (?, ?, ?, ?, ?, ?)',
        student, finished.kind, finished.key, finished.wrongs, finished.solved ? 1 : 0, now,
      );
    return result;
  }

  private next(student: number, again?: Origin): Source {
    const setup = this.sql.exec<{ source: string; units: string }>('SELECT source, units FROM quiz_setup').one();
    const similar = again?.kind === 'basic' ? again.key : undefined;
    if (setup.source === 'teacher' || (setup.source === 'mix' && !similar && dice.int(0, 1))) {
      const problem = this.teacherProblem(student, setup.source === 'mix');
      if (problem) return problem;
    }
    return { kind: 'basic', ...makeBasic(dice, { units: JSON.parse(setup.units), key: similar }) };
  }

  /** 이 학생이 가장 덜 풀어 본 선생님 문제 */
  private teacherProblem(student: number, unsolvedOnly: boolean): Source | null {
    const [row] = this.sql
      .exec<{ id: number; data: string }>(
        `SELECT p.id, p.data FROM problems p
          LEFT JOIN finished f ON f.student = ? AND f.kind = 'teacher' AND f.key = CAST(p.id AS TEXT)
          GROUP BY p.id HAVING ? = 0 OR COALESCE(SUM(f.solved), 0) = 0
          ORDER BY COUNT(f.at), RANDOM() LIMIT 1`,
        student, unsolvedOnly ? 1 : 0,
      )
      .toArray();
    return row ? { kind: 'teacher', key: String(row.id), unit: '선생님 문제', problem: JSON.parse(row.data) } : null;
  }

  private read(student: number): QuizState {
    const [row] = this.sql.exec<{ state: string }>('SELECT state FROM quiz WHERE student = ?', student).toArray();
    return row ? JSON.parse(row.state) : NEW_QUIZ;
  }

  private write(student: number, state: QuizState): void {
    this.sql.exec('INSERT OR REPLACE INTO quiz VALUES (?, ?)', student, JSON.stringify(state));
  }
}
