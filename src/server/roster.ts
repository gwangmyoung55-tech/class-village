import { MAX_STUDENTS, START_BAIT, START_BLOCKS } from '../shared/constants';
import { startLook } from '../shared/looks';
import type { PlotSign } from '../shared/protocol';
import { SPAWN } from '../shared/village';

type Sealed = { salt: Uint8Array; pin: Uint8Array };

/** 반의 학생 명단. 학생 번호(0~29)가 곧 집터 번호라서 빈 번호부터 채운다. */
export class Roster {
  constructor(private readonly storage: DurableObjectStorage) {}

  /** 전에 만든 반이면 머리 모양과 옷을 더하고 골고루 정해 준다 */
  prepare(): void {
    const { sql } = this.storage;
    if (sql.exec("SELECT 1 FROM pragma_table_info('students') WHERE name = 'style'").toArray().length) return;
    this.storage.transactionSync(() => {
      sql.exec('ALTER TABLE students ADD COLUMN style INTEGER NOT NULL DEFAULT 0');
      sql.exec('ALTER TABLE students ADD COLUMN outfit INTEGER NOT NULL DEFAULT 0');
      for (const { index } of this.signs()) {
        const { style, outfit } = startLook(index);
        sql.exec('UPDATE students SET style = ?, outfit = ? WHERE id = ?', style, outfit, index);
      }
    });
  }

  signs(): PlotSign[] {
    return this.storage.sql.exec<PlotSign>('SELECT id AS "index", name FROM students ORDER BY id').toArray();
  }

  has(id: number): boolean {
    return this.nameOf(id) !== undefined;
  }

  nameOf(id: number): string | undefined {
    return this.storage.sql.exec<{ name: string }>('SELECT name FROM students WHERE id = ?', id).toArray()[0]?.name;
  }

  /** 넣을 수 없는 까닭. 넣을 수 있으면 null */
  refusal(names: string[]): 'full' | 'name' | null {
    const now = this.signs().map((s) => s.name);
    if (new Set([...now, ...names]).size < now.length + names.length) return 'name';
    return now.length + names.length > MAX_STUDENTS ? 'full' : null;
  }

  /** 모두 넣거나 하나도 넣지 않는다. 처음 재료도 준다. */
  add(rows: ({ name: string } & Sealed)[]): void {
    const { sql } = this.storage;
    const taken = new Set(this.signs().map((s) => s.index));
    const free = Array.from({ length: MAX_STUDENTS }, (_, id) => id).filter((id) => !taken.has(id));
    this.storage.transactionSync(() =>
      rows.forEach(({ name, salt, pin }, i) => {
        const id = free[i];
        const look = startLook(id);
        sql.exec(
          'INSERT INTO students (id, name, salt, pin, style, hair, outfit, shirt, x, z, heading) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)',
          id, name, salt, pin, look.style, look.hair, look.outfit, look.shirt, SPAWN.x, SPAWN.z,
        );
        sql.exec('INSERT INTO stock (student, blocks, bait) VALUES (?, ?, ?)', id, START_BLOCKS, START_BAIT);
      }),
    );
  }

  rename(id: number, name: string): void {
    this.storage.sql.exec('UPDATE students SET name = ? WHERE id = ?', name, id);
  }

  /** 집을 뺀 모든 기록을 지운다. 다음에 이 번호를 받는 아이에게 남지 않는다. */
  remove(id: number): void {
    const { sql } = this.storage;
    this.storage.transactionSync(() => {
      for (const table of ['stock', 'quiz', 'finished', 'devices', 'tokens', 'items', 'visits']) sql.exec(`DELETE FROM ${table} WHERE student = ?`, id);
      sql.exec('DELETE FROM students WHERE id = ?', id);
    });
  }
}
