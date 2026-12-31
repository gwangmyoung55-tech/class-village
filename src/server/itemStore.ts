import { FREE_BAIT } from '../shared/constants';
import { canWear, dressed, NONE, payment, SLOTS } from '../shared/items';
import type { Look } from '../shared/protocol';
import type { StockStore } from './stockStore';

type Kept = { owned: Set<number>; visited: Set<number> };

/** 학생마다 가진 소품과 가 본 친구 집터. 걸을 때마다 살피므로 한 번 읽은 것은 기억해 둔다. */
export class ItemStore {
  private readonly kept = new Map<number, Kept>();

  constructor(private readonly storage: DurableObjectStorage, private readonly stocks: StockStore) {}

  /** 소품이 없던 때 만든 반에도 표와 칸을 더한다. */
  prepare(): void {
    const { sql } = this.storage;
    sql.exec(`
      CREATE TABLE IF NOT EXISTS items (student INTEGER NOT NULL, item INTEGER NOT NULL, PRIMARY KEY (student, item));
      CREATE TABLE IF NOT EXISTS visits (student INTEGER NOT NULL, plot INTEGER NOT NULL, PRIMARY KEY (student, plot));
    `);
    const add = (table: string, column: string, start: number) => {
      if (!sql.exec('SELECT 1 FROM pragma_table_info(?) WHERE name = ?', table, column).toArray().length)
        sql.exec(`ALTER TABLE ${table} ADD COLUMN ${column} INTEGER NOT NULL DEFAULT ${start}`);
    };
    // bait_opening은 마지막으로 미끼를 받은 때의 열린 횟수
    add('stock', 'bait_opening', 0);
    for (const slot of SLOTS) add('students', slot, NONE);
  }

  owned(student: number): ReadonlySet<number> {
    return this.of(student).owned;
  }

  /** 마을이 열린 뒤 처음 들어왔으면 미끼를 준다. 이미 받았으면 false */
  giveBait(student: number): boolean {
    return this.storage.sql
      .exec(
        `UPDATE stock SET bait = bait + ?, bait_opening = (SELECT opening FROM info)
          WHERE student = ? AND bait_opening < (SELECT opening FROM info) RETURNING 1`,
        FREE_BAIT, student,
      )
      .toArray().length > 0;
  }

  /** 물고기를 내고 소품을 받아 곧바로 걸친다. 셋을 함께 저장한다. */
  buy(student: number, item: number, look: Look): Look | 'owned' | 'fish' {
    const { owned } = this.of(student);
    if (owned.has(item)) return 'owned';
    const paid = payment(this.stocks.read(student).fish, item);
    if (!paid) return 'fish';
    const next = dressed(look, item);
    this.storage.transactionSync(() => {
      this.stocks.pay(student, paid);
      this.storage.sql.exec('INSERT INTO items VALUES (?, ?)', student, item);
      this.save(student, next);
    });
    owned.add(item);
    return next;
  }

  /** 기념 소품을 준다. 이미 있으면 false */
  award(student: number, item: number): boolean {
    const { owned } = this.of(student);
    if (owned.has(item)) return false;
    this.storage.sql.exec('INSERT INTO items VALUES (?, ?)', student, item);
    owned.add(item);
    return true;
  }

  /** 가진 것만 걸쳤으면 저장한다. */
  wear(student: number, look: Look): boolean {
    if (!canWear(look, this.of(student).owned)) return false;
    this.save(student, look);
    return true;
  }

  isNew(student: number, plot: number): boolean {
    return !this.of(student).visited.has(plot);
  }

  /** 친구 집터에 가 본 것을 적고 모두 몇 곳인지 돌려준다. */
  visit(student: number, plot: number): number {
    const { visited } = this.of(student);
    if (!visited.has(plot)) {
      this.storage.sql.exec('INSERT INTO visits VALUES (?, ?)', student, plot);
      visited.add(plot);
    }
    return visited.size;
  }

  /** 학생이 반에서 나갔을 때. 표는 명단을 지울 때 함께 지운다. */
  forget(student: number): void {
    this.kept.delete(student);
  }

  private save(student: number, l: Look): void {
    this.storage.sql.exec(
      'UPDATE students SET style = ?, hair = ?, outfit = ?, shirt = ?, hat = ?, face = ?, back = ? WHERE id = ?',
      l.style, l.hair, l.outfit, l.shirt, l.hat, l.face, l.back, student,
    );
  }

  private of(student: number): Kept {
    let kept = this.kept.get(student);
    if (!kept) {
      const { sql } = this.storage;
      kept = {
        owned: new Set(sql.exec<{ item: number }>('SELECT item FROM items WHERE student = ?', student).toArray().map((r) => r.item)),
        visited: new Set(sql.exec<{ plot: number }>('SELECT plot FROM visits WHERE student = ?', student).toArray().map((r) => r.plot)),
      };
      this.kept.set(student, kept);
    }
    return kept;
  }
}
