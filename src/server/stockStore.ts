import { FISH, GIVE_PER_OPENING } from '../shared/constants';
import type { Stock } from '../shared/protocol';

type Row = { blocks: number; bait: number; colors: number; fish: string; gifts: number };

/** 학생마다 가진 것. 한 줄에 모아 두어 무엇을 하든 저장 한 줄로 끝난다. */
export class StockStore {
  constructor(private readonly sql: SqlStorage) {}

  /** 낚시가 없던 때 만든 반이면 칸을 더한다. 표는 QuizStore가 먼저 만든다. */
  prepare(): void {
    const columns = this.sql.exec<{ name: string }>("SELECT name FROM pragma_table_info('stock')").toArray();
    if (columns.some((c) => c.name === 'fish')) return;
    this.sql.exec('ALTER TABLE stock ADD COLUMN colors INTEGER NOT NULL DEFAULT 0');
    this.sql.exec("ALTER TABLE stock ADD COLUMN fish TEXT NOT NULL DEFAULT '[]'");
  }

  read(student: number): Stock {
    const row = this.sql
      .exec<Row>(
        `SELECT blocks, bait, colors, fish, ? - CASE WHEN gave_opening = opening THEN gave ELSE 0 END AS gifts
          FROM stock, info WHERE student = ?`,
        GIVE_PER_OPENING, student,
      )
      .one();
    const fish = JSON.parse(row.fish) as number[];
    return { ...row, fish: FISH.map((_, i) => fish[i] ?? 0) };
  }

  /** 미끼 1개를 쓰고 물고기를 넣는다. 미끼가 없으면 false */
  land(student: number, kind: number): boolean {
    const { bait, fish } = this.read(student);
    if (bait < 1) return false;
    fish[kind]++;
    this.sql.exec('UPDATE stock SET bait = bait - 1, fish = ? WHERE student = ?', JSON.stringify(fish), student);
    return true;
  }

  /** 물고기 번호마다 그만큼 덜어 낸다. */
  pay(student: number, paid: number[]): void {
    const { fish } = this.read(student);
    this.sql.exec('UPDATE stock SET fish = ? WHERE student = ?', JSON.stringify(fish.map((n, i) => n - paid[i])), student);
  }

  /** 물고기를 색 블록으로 바꾸고 받은 수를 돌려준다. kind가 null이면 모두 */
  trade(student: number, kind: number | null): number {
    const { fish } = this.read(student);
    const sold = fish.map((n, i) => (kind === null ? n : i === kind ? Math.min(n, 1) : 0));
    const colors = sold.reduce((sum, n, i) => sum + n * FISH[i].price, 0);
    if (colors)
      this.sql.exec(
        'UPDATE stock SET colors = colors + ?, fish = ? WHERE student = ?',
        colors, JSON.stringify(fish.map((n, i) => n - sold[i])), student,
      );
    return colors;
  }
}
