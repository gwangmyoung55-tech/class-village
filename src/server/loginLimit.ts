const MAX_FAILS = 5;
const LOCK_MS = 5 * 60_000;

export type LimitState = { fails: number; lockedUntil: number | null };

/** 비밀번호를 연속으로 틀리면 잠시 막는다. */
export class LoginLimit {
  constructor(public state: LimitState = { fails: 0, lockedUntil: null }) {}

  fail(now: number): void {
    const fails = this.state.fails + 1;
    this.state = fails >= MAX_FAILS ? { fails: 0, lockedUntil: now + LOCK_MS } : { fails, lockedUntil: null };
  }

  ok(): void {
    this.state = { fails: 0, lockedUntil: null };
  }

  lockedUntil(now: number): number | null {
    const until = this.state.lockedUntil;
    return until !== null && now < until ? until : null;
  }
}
