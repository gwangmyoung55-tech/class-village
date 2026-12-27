import { REWARD_BAIT, REWARD_BLOCKS, START_BAIT, START_BLOCKS } from '../shared/constants';
import type { ProblemView, Result } from '../shared/protocol';
import { MAX_PROBLEMS, type QuizChoice, type Results } from '../shared/staff';
import { KEYS, makeBasic, unitOf } from './quiz/basic';
import { makeDice, type Problem } from './quiz/problem';
import { answer, ask, NEW_QUIZ, type Origin, type QuizState, type Source } from './quiz/quiz';

/** 반을 만들 때의 문제 설정 */
export type QuizSetup = { source: QuizChoice['source']; units?: string[]; problems?: Problem[] };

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
    this.sql.exec('INSERT INTO stock (student, blocks, bait) SELECT id, ?, ? FROM students', START_BLOCKS, START_BAIT);
  }

  /** 마지막으로 쓴 선생님 문제 번호. 번호를 다시 쓰면 지운 문제의 기록이나 아직 푸는 아이의 답이 새 문제에 붙는다. */
  prepareIds(): void {
    if (this.sql.exec("SELECT 1 FROM sqlite_master WHERE name = 'problem_ids'").toArray().length) return;
    this.sql.exec(`
      CREATE TABLE problem_ids (last INTEGER NOT NULL);
      INSERT INTO problem_ids SELECT COALESCE(MAX(id), 0) FROM problems;
    `);
  }

  configure({ source, units = [], problems = [] }: QuizSetup): void {
    this.choose({ source, units });
    for (const p of problems) this.save(p);
  }

  choice(): QuizChoice {
    const { source, units } = this.sql.exec<{ source: QuizChoice['source']; units: string }>('SELECT source, units FROM quiz_setup').one();
    return { source, units: JSON.parse(units) };
  }

  choose({ source, units }: QuizChoice): void {
    this.sql.exec('UPDATE quiz_setup SET source = ?, units = ?', source, JSON.stringify(units));
  }

  problems(): { id: number; problem: Problem }[] {
    return this.sql
      .exec<{ id: number; data: string }>('SELECT id, data FROM problems ORDER BY id')
      .toArray()
      .map(({ id, data }) => ({ id, problem: JSON.parse(data) }));
  }

  /** id를 주면 그 문제를 고친다. 지금 풀고 있는 아이는 고치기 전 문제를 마저 푼다. */
  save(problem: Problem, id?: number): 'ok' | 'full' | 'missing' {
    const data = JSON.stringify(problem);
    if (id !== undefined)
      return this.sql.exec('UPDATE problems SET data = ? WHERE id = ? RETURNING 1', data, id).toArray().length ? 'ok' : 'missing';
    if (this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM problems').one().n >= MAX_PROBLEMS) return 'full';
    const { last } = this.sql.exec<{ last: number }>('UPDATE problem_ids SET last = last + 1 RETURNING last').one();
    this.sql.exec('INSERT INTO problems (id, data) VALUES (?, ?)', last, data);
    return 'ok';
  }

  drop(id: number): void {
    this.sql.exec('DELETE FROM problems WHERE id = ?', id);
  }

  /** since부터의 풀이 기록 */
  results(since: number): Results {
    const students = this.sql
      .exec<Results['students'][number]>(
        `SELECT s.name, COALESCE(SUM(f.solved), 0) AS solved, COUNT(f.at) - COALESCE(SUM(f.solved), 0) AS failed
          FROM students s LEFT JOIN finished f ON f.student = s.id AND f.at >= ? GROUP BY s.id ORDER BY s.id`,
        since,
      )
      .toArray();
    const missed = this.sql
      .exec<{ kind: string; key: string; tried: number; wrongs: number; data: string | null }>(
        `SELECT f.kind, f.key, COUNT(*) AS tried, SUM(f.wrongs) AS wrongs, p.data
          FROM finished f LEFT JOIN problems p ON f.kind = 'teacher' AND p.id = CAST(f.key AS INTEGER)
          WHERE f.at >= ? GROUP BY f.kind, f.key HAVING SUM(f.wrongs) > 0 ORDER BY wrongs DESC, tried LIMIT 10`,
        since,
      )
      .toArray();
    return {
      students,
      missed: missed.map(({ kind, key, tried, wrongs, data }) => ({
        tried, wrongs,
        ...(kind === 'teacher'
          ? { unit: '선생님 문제', example: data ? (JSON.parse(data) as Problem).text : '(지운 문제)' }
          : KEYS.includes(key)
            ? { unit: unitOf(key).name, example: makeBasic(dice, { key }).problem.text }
            : { unit: '기본 문제', example: '(없어진 문제)' }),
      })),
    };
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
