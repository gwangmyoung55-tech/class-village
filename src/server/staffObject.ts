import { DurableObject } from 'cloudflare:workers';
import type { Desk, MyClass } from '../shared/staff';
import { PasswordGate, type LockedRow } from './passwordGate';
import { hashPin, samePin } from './pin';
import { newToken, randomLetters, seal, sha256 } from './secret';

const SESSION_MS = 12 * 60 * 60_000;
const INVITE_MS = 14 * 24 * 60 * 60_000;
const MAX_CLASSES = 20;
/** 세션 표에서 운영자를 뜻하는 번호. 선생님은 1부터 */
const OPERATOR = 0;

type TeacherRow = LockedRow & { login: string; stopped: number };
type SessionError = { error: string };
export type Who = { role: 'operator' } | { role: 'teacher'; id: number; login: string };

/** 선생님 계정, 초대 코드, 로그인, 반 코드 표. 온 서비스에 하나만 있다. */
export class StaffObject extends DurableObject<{ OPERATOR_PASSWORD?: string }> {
  private readonly sql = this.ctx.storage.sql;
  private readonly gate = new PasswordGate(this.sql, 'teachers', 'teacher');

  constructor(ctx: DurableObjectState, env: { OPERATOR_PASSWORD?: string }) {
    super(ctx, env);
    if (this.sql.exec("SELECT 1 FROM sqlite_master WHERE name = 'teachers'").toArray().length) return;
    this.sql.exec(`
      CREATE TABLE teachers (
        id INTEGER PRIMARY KEY AUTOINCREMENT, login TEXT NOT NULL UNIQUE, salt BLOB NOT NULL, pin BLOB NOT NULL,
        stopped INTEGER NOT NULL DEFAULT 0, fails INTEGER NOT NULL DEFAULT 0, locked_until INTEGER
      );
      ${PasswordGate.DEVICES('teacher')}
      CREATE TABLE invites (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL UNIQUE, until INTEGER NOT NULL);
      CREATE TABLE sessions (hash TEXT PRIMARY KEY, teacher INTEGER NOT NULL, stamp TEXT, until INTEGER NOT NULL);
      CREATE TABLE classes (code TEXT PRIMARY KEY, room TEXT NOT NULL, teacher INTEGER NOT NULL, name TEXT NOT NULL, made INTEGER NOT NULL);
    `);
  }

  async join(invite: string, login: string, password: string, device: string): Promise<{ token: string } | SessionError> {
    const valid = () => this.sql.exec('SELECT 1 FROM invites WHERE code = ? AND until > ?', invite, Date.now()).toArray().length > 0;
    if (!valid()) return { error: 'invite' };
    const sealed = await seal(password);
    const deviceHash = await sha256(device);
    const session = await newSession();
    // 비밀번호를 바꾸는 동안 다른 사람이 같은 초대 코드를 썼을 수 있다
    if (!valid()) return { error: 'invite' };
    if (this.sql.exec('SELECT 1 FROM teachers WHERE login = ?', login).toArray().length) return { error: 'taken' };
    const id = this.ctx.storage.transactionSync(() => {
      this.sql.exec('DELETE FROM invites WHERE code = ?', invite);
      const { id } = this.sql
        .exec<{ id: number }>('INSERT INTO teachers (login, salt, pin) VALUES (?, ?, ?) RETURNING id', login, sealed.salt, sealed.pin)
        .one();
      this.gate.remember(id, deviceHash);
      return id;
    });
    return { token: this.begin(id, session) };
  }

  async login(login: string, password: string, device: string): Promise<{ token: string } | SessionError> {
    const deviceHash = await sha256(device);
    const [teacher] = this.sql.exec<TeacherRow>('SELECT * FROM teachers WHERE login = ?', login).toArray();
    if (!teacher) {
      // 없는 아이디인지 걸린 시간으로 알 수 없게 한다
      await hashPin(password, new Uint8Array(16));
      return { error: 'wrong' };
    }
    const verdict = await this.gate.check(teacher, password, deviceHash);
    if (verdict !== 'ok') return { error: verdict };
    const session = await newSession();
    if (!this.same(teacher)) return { error: 'wrong' };
    if (teacher.stopped) return { error: 'stopped' };
    this.gate.remember(teacher.id, deviceHash);
    return { token: this.begin(teacher.id, session) };
  }

  async operate(password: string): Promise<{ token: string } | SessionError> {
    const stamp = await this.operatorStamp();
    if (!stamp || !samePin(bytes(stamp), bytes(await sha256(`operator:${password}`)))) return { error: 'wrong' };
    return { token: this.begin(OPERATOR, await newSession(), stamp) };
  }

  async logout(token: string): Promise<void> {
    this.sql.exec('DELETE FROM sessions WHERE hash = ?', await sha256(token));
  }

  async who(token: string): Promise<Who | null> {
    const hash = await sha256(token);
    const stamp = await this.operatorStamp();
    const [s] = this.sql
      .exec<{ teacher: number; stamp: string | null; login: string | null; stopped: number | null }>(
        `SELECT s.teacher, s.stamp, t.login, t.stopped FROM sessions s LEFT JOIN teachers t ON t.id = s.teacher
          WHERE s.hash = ? AND s.until > ?`,
        hash, Date.now(),
      )
      .toArray();
    if (!s) return null;
    if (s.teacher === OPERATOR) return stamp && s.stamp === stamp ? { role: 'operator' } : null;
    return s.login !== null && !s.stopped ? { role: 'teacher', id: s.teacher, login: s.login } : null;
  }

  /** 비밀번호를 바꾸고 다른 곳의 로그인은 모두 끊는다. */
  async changePassword(id: number, token: string, old: string, next: string, device: string): Promise<{ error?: string }> {
    const hash = await sha256(token);
    const deviceHash = await sha256(device);
    const [teacher] = this.sql.exec<TeacherRow>('SELECT * FROM teachers WHERE id = ?', id).toArray();
    if (!teacher) return { error: 'wrong' };
    const verdict = await this.gate.check(teacher, old, deviceHash);
    if (verdict !== 'ok') return { error: verdict };
    const sealed = await seal(next);
    if (!this.same(teacher)) return { error: 'wrong' };
    this.gate.reset(id, sealed);
    this.gate.remember(id, deviceHash);
    this.sql.exec('DELETE FROM sessions WHERE teacher = ? AND hash <> ?', id, hash);
    return {};
  }

  // 운영자

  desk(): Desk {
    this.sql.exec('DELETE FROM invites WHERE until <= ?', Date.now());
    return {
      invites: this.sql.exec<Desk['invites'][number]>('SELECT id, code, until FROM invites ORDER BY id DESC').toArray(),
      teachers: this.sql
        .exec<{ id: number; login: string; stopped: number; classes: number }>(
          'SELECT id, login, stopped, (SELECT COUNT(*) FROM classes WHERE teacher = teachers.id) AS classes FROM teachers ORDER BY login',
        )
        .toArray()
        .map((t) => ({ ...t, stopped: t.stopped > 0 })),
    };
  }

  invite(): void {
    this.sql.exec('INSERT INTO invites (code, until) VALUES (?, ?)', randomLetters(8), Date.now() + INVITE_MS);
  }

  dropInvite(id: number): void {
    this.sql.exec('DELETE FROM invites WHERE id = ?', id);
  }

  /** 새 비밀번호를 한 번만 돌려준다. 없는 선생님이면 null */
  async resetPassword(id: number): Promise<string | null> {
    const password = randomLetters(10);
    const sealed = await seal(password);
    if (!this.sql.exec('SELECT 1 FROM teachers WHERE id = ?', id).toArray().length) return null;
    this.gate.reset(id, sealed);
    this.sql.exec('DELETE FROM sessions WHERE teacher = ?', id);
    return password;
  }

  setStopped(id: number, stopped: boolean): void {
    this.sql.exec('UPDATE teachers SET stopped = ? WHERE id = ?', stopped ? 1 : 0, id);
    if (stopped) this.sql.exec('DELETE FROM sessions WHERE teacher = ?', id);
  }

  // 반 표

  /** 학생이 적은 코드의 반. 표에 없으면 null */
  roomOf(code: string): string | null {
    return this.sql.exec<{ room: string }>('SELECT room FROM classes WHERE code = ?', code).toArray()[0]?.room ?? null;
  }

  /** 이 선생님의 반일 때만 돌려준다. */
  ownRoom(teacher: number, code: string): string | null {
    return (
      this.sql.exec<{ room: string }>('SELECT room FROM classes WHERE code = ? AND teacher = ?', code, teacher).toArray()[0]?.room ?? null
    );
  }

  classesOf(teacher: number): MyClass[] {
    return this.sql.exec<MyClass>('SELECT code, name FROM classes WHERE teacher = ? ORDER BY made', teacher).toArray();
  }

  hasRoomFor(teacher: number): boolean {
    return this.classesOf(teacher).length < MAX_CLASSES;
  }

  addClass(teacher: number, room: string, name: string): string {
    const code = this.newCode();
    this.sql.exec('INSERT INTO classes VALUES (?, ?, ?, ?, ?)', code, room, teacher, name, Date.now());
    return code;
  }

  renameClass(room: string, name: string): void {
    this.sql.exec('UPDATE classes SET name = ? WHERE room = ?', name, room);
  }

  changeCode(room: string): string {
    const code = this.newCode();
    this.sql.exec('UPDATE classes SET code = ? WHERE room = ?', code, room);
    return code;
  }

  dropClass(room: string): void {
    this.sql.exec('DELETE FROM classes WHERE room = ?', room);
  }

  private newCode(): string {
    for (;;) {
      const code = randomLetters(6);
      if (!this.roomOf(code)) return code;
    }
  }

  /** 기다리지 않고 적는다. 기다리는 사이에 비밀번호가 바뀌면 옛 비밀번호로 한 로그인이 남는다. */
  private begin(teacher: number, { token, hash }: { token: string; hash: string }, stamp: string | null = null): string {
    this.sql.exec('DELETE FROM sessions WHERE until <= ?', Date.now());
    this.sql.exec('INSERT INTO sessions VALUES (?, ?, ?, ?)', hash, teacher, stamp, Date.now() + SESSION_MS);
    return token;
  }

  /** 비밀번호를 확인하는 동안 운영자가 비밀번호를 바꾸거나 정지하지 않았는지 */
  private same(before: TeacherRow): boolean {
    const [now] = this.sql.exec<TeacherRow>('SELECT * FROM teachers WHERE id = ?', before.id).toArray();
    return now !== undefined && now.stopped === before.stopped && samePin(new Uint8Array(now.pin), new Uint8Array(before.pin));
  }

  /** 운영자 비밀번호가 바뀌면 달라지는 값. 앞선 로그인을 끊는 데 쓴다. 비밀번호가 없으면 null */
  private async operatorStamp(): Promise<string | null> {
    const password = this.env.OPERATOR_PASSWORD;
    return password && password.length >= 16 ? sha256(`operator:${password}`) : null;
  }
}

async function newSession() {
  const token = newToken();
  return { token, hash: await sha256(token) };
}

const bytes = (text: string) => new TextEncoder().encode(text);
