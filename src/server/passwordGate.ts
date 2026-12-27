import { LoginLimit } from './loginLimit';
import { hashPin, samePin } from './pin';

const DEVICES_PER_PERSON = 5;

type LimitRow = { id: number; fails: number; locked_until: number | null };
export type LockedRow = LimitRow & { salt: ArrayBuffer; pin: ArrayBuffer };

/** 비밀번호 확인과 잠금. 학생과 선생님이 함께 쓴다. 표마다 devices 표가 따로 있다. */
export class PasswordGate {
  constructor(
    private readonly sql: SqlStorage,
    private readonly table: 'students' | 'teachers',
    private readonly column: 'student' | 'teacher',
  ) {}

  static readonly DEVICES = (column: 'student' | 'teacher') => `
    CREATE TABLE devices (
      ${column} INTEGER NOT NULL, hash TEXT NOT NULL,
      fails INTEGER NOT NULL DEFAULT 0, locked_until INTEGER,
      UNIQUE (${column}, hash)
    );`;

  async check(row: LockedRow, password: string, device: string | null): Promise<'ok' | 'wrong' | 'locked'> {
    // 전에 들어왔던 기기는 따로 센다. 다른 사람이 다른 기기에서 일부러 틀려도 잠기지 않는다.
    const [known] = this.sql
      .exec<LimitRow>(`SELECT rowid AS id, fails, locked_until FROM devices WHERE ${this.column} = ? AND hash = ?`, row.id, device)
      .toArray();
    const counted = known ?? row;
    const save = ({ state }: LoginLimit) =>
      this.sql.exec(
        `UPDATE ${known ? 'devices' : this.table} SET fails = ?, locked_until = ? WHERE rowid = ?`,
        state.fails, state.lockedUntil, counted.id,
      );
    const limit = new LoginLimit({ fails: counted.fails, lockedUntil: counted.locked_until });
    if (limit.lockedUntil(Date.now()) !== null) return 'locked';
    // 확인하는 동안 한꺼번에 들어온 다른 시도도 세도록, 먼저 틀린 것으로 적어 둔다
    limit.fail(Date.now());
    save(limit);
    if (!samePin(await hashPin(password, new Uint8Array(row.salt)), new Uint8Array(row.pin))) return 'wrong';
    limit.ok();
    save(limit);
    return 'ok';
  }

  remember(id: number, device: string): void {
    this.sql.exec(`INSERT OR IGNORE INTO devices (${this.column}, hash) VALUES (?, ?)`, id, device);
    this.sql.exec(
      `DELETE FROM devices WHERE ${this.column} = ?1 AND rowid NOT IN
        (SELECT rowid FROM devices WHERE ${this.column} = ?1 ORDER BY rowid DESC LIMIT ?2)`,
      id, DEVICES_PER_PERSON,
    );
  }

  /** 비밀번호를 새로 정했을 때. 틀린 횟수와 기억한 기기를 지운다. */
  reset(id: number, { salt, pin }: { salt: Uint8Array; pin: Uint8Array }): void {
    this.sql.exec(`UPDATE ${this.table} SET salt = ?, pin = ?, fails = 0, locked_until = NULL WHERE id = ?`, salt, pin, id);
    this.sql.exec(`DELETE FROM devices WHERE ${this.column} = ?`, id);
  }
}
