import { MAX_STUDENTS } from '../shared/constants';
import { Block, PlotGrid } from '../shared/plotGrid';

/** 집터마다의 블록. 집 하나를 글 한 줄로 저장해서 블록 하나를 바꿀 때 재료까지 두 줄만 쓴다. */
export class HouseStore {
  /** 학생 번호가 곧 집터 번호다. 서버가 깨어 있는 동안에는 여기 있는 것을 본다. */
  readonly plots = Array.from({ length: MAX_STUDENTS }, () => new PlotGrid());

  constructor(private readonly sql: SqlStorage) {}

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
  build(student: number, x: number, y: number, z: number, block: Block): 'ok' | 'stock' | 'other' {
    const plot = this.plots[student];
    const placing = block !== Block.Empty;
    if (placing === (plot.get(x, y, z) !== Block.Empty)) return 'other';
    const paid = this.sql.exec(
      placing
        ? 'UPDATE stock SET blocks = blocks - 1 WHERE student = ? AND blocks > 0 RETURNING blocks'
        : 'UPDATE stock SET blocks = blocks + 1 WHERE student = ? RETURNING blocks',
      student,
    );
    if (!paid.toArray().length) return 'stock';
    plot.set(x, y, z, block);
    this.sql.exec('INSERT OR REPLACE INTO houses VALUES (?, ?)', student, plot.encode());
    return 'ok';
  }
}
