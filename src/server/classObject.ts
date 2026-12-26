import { DurableObject } from 'cloudflare:workers';
import { HAIRS, SHIRTS } from '../shared/looks';
import type { Look } from '../shared/protocol';
import { SPAWN } from '../shared/village';
import { LoginLimit } from './loginLimit';
import { hashPin, samePin } from './pin';

export type NewClass = { name: string; students: { name: string; pin: string }[]; openMinutes: number };
export type ClassInfo = { name: string; open: boolean; students: string[] };
export type EnterRequest = { name: string; pin: string; look?: Look };
export type EnterResult = { token: string } | { error: 'none' | 'closed' | 'wrong' | 'locked' };

type StudentRow = {
  id: number;
  name: string;
  salt: ArrayBuffer;
  pin: ArrayBuffer;
  hair: number;
  shirt: number;
  x: number;
  z: number;
  heading: number;
  fails: number;
  locked_until: number | null;
};

/** 반 하나. 학생 번호(0~29)가 곧 집터 번호다. */
export class ClassObject extends DurableObject {
  private readonly sql = this.ctx.storage.sql;

  /** 같은 코드의 반이 이미 있으면 false */
  async create({ name, students, openMinutes }: NewClass): Promise<boolean> {
    if (this.exists()) return false;
    const rows = await Promise.all(
      students.map(async (s) => {
        const salt = crypto.getRandomValues(new Uint8Array(16));
        return { name: s.name, salt, pin: await hashPin(s.pin, salt) };
      }),
    );
    if (this.exists()) return false;
    const openUntil = Date.now() + openMinutes * 60_000;
    this.sql.exec(`
      CREATE TABLE info (name TEXT NOT NULL, open_until INTEGER NOT NULL);
      CREATE TABLE students (
        id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, salt BLOB NOT NULL, pin BLOB NOT NULL,
        hair INTEGER NOT NULL, shirt INTEGER NOT NULL,
        x REAL NOT NULL, z REAL NOT NULL, heading REAL NOT NULL,
        fails INTEGER NOT NULL DEFAULT 0, locked_until INTEGER
      );
      CREATE TABLE tokens (hash TEXT PRIMARY KEY, student INTEGER NOT NULL);
    `);
    this.sql.exec('INSERT INTO info VALUES (?, ?)', name, openUntil);
    rows.forEach((s, id) =>
      this.sql.exec(
        'INSERT INTO students (id, name, salt, pin, hair, shirt, x, z, heading) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)',
        id, s.name, s.salt, s.pin, id % HAIRS.length, id % SHIRTS.length, SPAWN.x, SPAWN.z,
      ),
    );
    await this.ctx.storage.setAlarm(openUntil);
    return true;
  }

  describe(): ClassInfo | null {
    if (!this.exists()) return null;
    const { name } = this.sql.exec<{ name: string }>('SELECT name FROM info').one();
    const students = this.sql.exec<{ name: string }>('SELECT name FROM students ORDER BY id').toArray();
    return { name, open: this.isOpen(), students: students.map((s) => s.name) };
  }

  async enter({ name, pin, look }: EnterRequest): Promise<EnterResult> {
    if (!this.exists()) return { error: 'none' };
    if (!this.isOpen()) return { error: 'closed' };
    const [student] = this.sql.exec<StudentRow>('SELECT * FROM students WHERE name = ?', name).toArray();
    if (!student) return { error: 'wrong' };

    const limit = new LoginLimit({ fails: student.fails, lockedUntil: student.locked_until });
    if (limit.lockedUntil(Date.now()) !== null) return { error: 'locked' };
    // 확인하는 동안 한꺼번에 들어온 다른 시도도 세도록, 먼저 틀린 것으로 적어 둔다
    limit.fail(Date.now());
    this.saveLimit(student.id, limit);
    if (!samePin(await hashPin(pin, new Uint8Array(student.salt)), new Uint8Array(student.pin)))
      return { error: 'wrong' };
    limit.ok();
    this.saveLimit(student.id, limit);
    if (!this.isOpen()) return { error: 'closed' };

    if (look) this.sql.exec('UPDATE students SET hair = ?, shirt = ? WHERE id = ?', look.hair, look.shirt, student.id);
    const token = base64Url(crypto.getRandomValues(new Uint8Array(32)));
    const hash = await tokenHash(token);
    this.sql.exec('DELETE FROM tokens WHERE student = ?', student.id);
    this.sql.exec('INSERT INTO tokens VALUES (?, ?)', hash, student.id);
    return { token };
  }

  /** 마을이 닫히는 시간 */
  async alarm(): Promise<void> {
    if (this.isOpen()) return;
    this.sql.exec('DELETE FROM tokens');
  }

  private exists(): boolean {
    return this.sql.exec("SELECT 1 FROM sqlite_master WHERE name = 'info'").toArray().length > 0;
  }

  private isOpen(): boolean {
    return Date.now() < this.sql.exec<{ t: number }>('SELECT open_until AS t FROM info').one().t;
  }

  private saveLimit(id: number, { state }: LoginLimit): void {
    this.sql.exec('UPDATE students SET fails = ?, locked_until = ? WHERE id = ?', state.fails, state.lockedUntil, id);
  }
}

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

async function tokenHash(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return base64Url(new Uint8Array(digest));
}
