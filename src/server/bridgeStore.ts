import { isOpen, type Bridge } from '../shared/bridge';
import { BRIDGE_PER_STUDENT, GIVE_PER_OPENING } from '../shared/constants';
import type { GiveRefusal } from '../shared/protocol';

/** 반이 함께 짓는 다리. 누가 얼마나 냈는지는 이번 몫을 세는 데만 쓰고 밖으로 내보내지 않는다. */
export class BridgeStore {
  private finished = false;

  constructor(private readonly storage: DurableObjectStorage) {}

  /** 다리가 없던 때 만든 반에도 표를 더한다. 재료 표가 먼저 있어야 한다. */
  prepare(): void {
    const { sql } = this.storage;
    if (!sql.exec("SELECT 1 FROM sqlite_master WHERE name = 'bridge'").toArray().length)
      // opening은 마을이 열린 횟수. 닫혔던 마을을 다시 열 때 1씩 올린다. need는 첫 블록을 보탤 때 굳는다.
      sql.exec(`
        CREATE TABLE bridge (given INTEGER NOT NULL, need INTEGER);
        INSERT INTO bridge VALUES (0, NULL);
        ALTER TABLE info ADD COLUMN opening INTEGER NOT NULL DEFAULT 1;
        ALTER TABLE stock ADD COLUMN gave INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE stock ADD COLUMN gave_opening INTEGER NOT NULL DEFAULT 0;
      `);
    this.finished = isOpen(this.read());
  }

  /** 건널 수 있는지. 걸을 때마다 묻기 때문에 저장소를 읽지 않는다. */
  get open(): boolean {
    return this.finished;
  }

  read(): Bridge {
    return this.storage.sql
      .exec<Bridge>('SELECT given, COALESCE(need, (SELECT COUNT(*) FROM students) * ?) AS need FROM bridge', BRIDGE_PER_STUDENT)
      .one();
  }

  /** 닫혔던 마을을 다시 열 때마다 부른다. 모두가 다시 보탤 수 있게 된다. */
  nextOpening(): void {
    this.storage.sql.exec('UPDATE info SET opening = opening + 1');
  }

  /** 되는 만큼만 받고 받은 수를 돌려준다. */
  give(student: number, wanted: number): number | GiveRefusal {
    if (this.finished) return 'done';
    const { sql } = this.storage;
    const { blocks, gave, opening } = sql
      .exec<{ blocks: number; gave: number; opening: number }>(
        `SELECT blocks, opening, CASE WHEN gave_opening = opening THEN gave ELSE 0 END AS gave
          FROM stock, info WHERE student = ?`,
        student,
      )
      .one();
    if (gave >= GIVE_PER_OPENING) return 'limit';
    if (blocks < 1) return 'stock';
    // 학생을 모두 세는 일이므로 낼 수 있을 때만 읽는다
    const { given, need } = this.read();
    const taken = Math.min(wanted, blocks, GIVE_PER_OPENING - gave, need - given);
    this.storage.transactionSync(() => {
      sql.exec(
        'UPDATE stock SET blocks = blocks - ?, gave = ?, gave_opening = ? WHERE student = ?',
        taken, gave + taken, opening, student,
      );
      sql.exec('UPDATE bridge SET given = ?, need = ?', given + taken, need);
    });
    this.finished = given + taken >= need;
    return taken;
  }
}
