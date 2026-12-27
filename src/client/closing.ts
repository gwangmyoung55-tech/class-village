const MINUTE = 60_000;
const WARN_AT = [5, 1];

/** 마을이 닫힐 때까지 남은 시간. 5분 전부터 화면 위에 보이고, 5분 전과 1분 전에 한 번씩 알린다. */
export class ClosingClock {
  private closesAt = Infinity;
  /** 아직 알리지 않은 것 */
  private warnings: number[] = [];

  /** 이미 지난 알림은 하지 않는다. 연장되면 다시 알린다. */
  set(closesIn: number, now: number): void {
    this.closesAt = now + closesIn;
    this.warnings = WARN_AT.filter((m) => closesIn > m * MINUTE);
  }

  clear(): void {
    this.set(Infinity, 0);
  }

  /** 화면 위에 보일 글과 지금 알릴 글 */
  read(now: number): { chip: string | null; warning: string | null } {
    const left = this.closesAt - now;
    const due = this.warnings.filter((m) => left <= m * MINUTE);
    this.warnings = this.warnings.filter((m) => !due.includes(m));
    const minutes = Math.max(1, Math.ceil(left / MINUTE));
    return {
      chip: left <= WARN_AT[0] * MINUTE ? `${minutes}분 뒤 닫혀요` : null,
      warning: due.length ? `${due.at(-1)}분 뒤에 마을이 닫혀요. 지은 집은 모두 저장돼 있어요` : null,
    };
  }
}
