import { MAX_STUDENTS } from '../shared/constants';
import { Block, isColor, PlotGrid } from '../shared/plotGrid';

/** 놓고 부수기를 되풀이해 하루 저장 한도를 다 쓰지 못하게 한다 */
const BURST = 60;
const PER_SECOND = 6;

/** 집터마다의 블록. 집 하나를 글 한 줄로 저장해서 블록 하나를 바꿀 때 재료까지 두 줄만 쓴다. */
export class HouseStore {
  /** 학생 번호가 곧 집터 번호다. 서버가 깨어 있는 동안에는 여기 있는 것을 본다. */
  readonly plots = Array.from({ length: MAX_STUDENTS }, () => new PlotGrid());

  private readonly pace = new Map<number, { left: number; at: number }>();

  constructor(private readonly storage: DurableObjectStorage) {}

  private get sql(): SqlStorage {
    return this.storage.sql;
  }

  /** 표가 없으면 만들고, 저장된 집을 읽는다. */
  prepare(): void {
    this.sql.exec('CREATE TABLE IF NOT EXISTS houses (student INTEGER PRIMARY KEY, data TEXT NOT NULL)');
    for (const { student, data } of this.sql.exec<{ student: number; data: string }>('SELECT student, data FROM houses'))
      this.plots[student].load(data);
  }

  encoded(): string[] {
    return this.plots.map((p) => p.encode());
  }

  /** 칸을 바꾸고 재료를 셈한다. block이 빈 칸이면 부순다. */
  build(student: number, x: number, y: number, z: number, block: Block, now: number): 'ok' | 'stock' | 'busy' | 'save' | 'other' {
    const plot = this.plots[student];
    const placing = block !== Block.Empty;
    if (placing === (plot.get(x, y, z) !== Block.Empty)) return 'other';
    if (!this.takeTurn(student, now)) return 'busy';
    const old = plot.get(x, y, z);
    // 색 블록은 색 블록으로, 기본 블록은 기본 블록으로 셈한다
    const kind = isColor(placing ? block : old) ? 'colors' : 'blocks';
    try {
      return this.storage.transactionSync(() => {
        const paid = this.sql.exec(
          placing
            ? `UPDATE stock SET ${kind} = ${kind} - 1 WHERE student = ? AND ${kind} > 0 RETURNING 1`
            : `UPDATE stock SET ${kind} = ${kind} + 1 WHERE student = ? RETURNING 1`,
          student,
        );
        if (!paid.toArray().length) return 'stock';
        plot.set(x, y, z, block);
        this.sql.exec('INSERT OR REPLACE INTO houses VALUES (?, ?)', student, plot.encode());
        return 'ok';
      });
    } catch (e) {
      console.error('집을 저장하지 못함', e);
      plot.set(x, y, z, old);
      return 'save';
    }
  }

  private takeTurn(student: number, now: number): boolean {
    const p = this.pace.get(student) ?? { left: BURST, at: now };
    const left = Math.min(BURST, p.left + (Math.max(0, now - p.at) / 1000) * PER_SECOND);
    this.pace.set(student, { left: left >= 1 ? left - 1 : left, at: now });
    return left >= 1;
  }
}
