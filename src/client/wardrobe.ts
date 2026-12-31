import { startLook } from '../shared/looks';
import type { ClientMessage, Look } from '../shared/protocol';

/** 내가 가진 소품과 지금 모습. 갈아입으면 바로 보여 주고 서버의 답으로 맞춘다. */
export class Wardrobe {
  look: Look = startLook(0);
  owned: ReadonlySet<number> = new Set();
  /** 아직 답을 듣지 못한 갈아입기 */
  private waiting = 0;

  constructor(
    private readonly send: (m: ClientMessage) => void,
    private readonly changed: (look: Look) => void,
  ) {}

  /** 새로 이어졌다 */
  start(look: Look): void {
    this.waiting = 0;
    this.look = look;
    this.changed(look);
  }

  setOwned(owned: number[]): void {
    this.owned = new Set(owned);
    this.changed(this.look);
  }

  wear(change: Partial<Look>): void {
    const look = { ...this.look, ...change };
    this.waiting++;
    this.look = look;
    this.changed(look);
    this.send({ t: 'wear', look });
  }

  /** 서버가 알려 준 내 모습. 뒤이어 고른 것이 있으면 마지막 답을 기다린다. */
  receive(look: Look): void {
    this.waiting = Math.max(0, this.waiting - 1);
    if (this.waiting) return;
    this.look = look;
    this.changed(look);
  }
}
