import { findPath, isClear } from '../shared/path';
import type { Mover } from '../shared/movement';
import type { Solid } from '../shared/village';

type At = { x: number; z: number };
const ARRIVED = 0.25;
/** 이만큼 나아가지 못하면 길을 다시 찾고, 또 막히면 그만둔다 */
const STUCK_SECONDS = 0.5;

/** 톡 누른 곳까지 걸어가는 일 */
export class Journey {
  private path: At[];
  private from: At;
  private still = 0;
  private retried = false;

  /** near보다 가까워지면 다 온 것으로 친다 */
  constructor(player: Mover, readonly to: At, private readonly solid: Solid, private readonly near = 0) {
    this.path = findPath(player, to, solid, near);
    this.from = player;
  }

  /** 지금 걸을 방향. 다 왔으면 'arrived', 갈 수 없으면 'stuck' */
  next(m: Mover, dt: number): number | 'arrived' | 'stuck' {
    const left = Math.hypot(this.to.x - m.x, this.to.z - m.z);
    if (left < Math.max(ARRIVED, this.near)) return 'arrived';
    if (Math.hypot(m.x - this.from.x, m.z - this.from.z) > 0.3) {
      this.from = m;
      this.still = 0;
    } else if ((this.still += dt) > STUCK_SECONDS) {
      if (this.retried) return 'stuck';
      this.retried = true;
      this.still = 0;
      this.path = findPath(m, this.to, this.solid, this.near);
    }
    // 곧게 갈 수 있는 데까지는 모퉁이를 거치지 않는다
    while (this.path.length > 1 && isClear(m, this.path[1], this.solid)) this.path.shift();
    const [step] = this.path;
    if (!step) return 'stuck';
    if (Math.hypot(step.x - m.x, step.z - m.z) < ARRIVED) {
      this.path.shift();
      if (this.path.length === 0) return left < 1.5 ? 'arrived' : 'stuck';
    }
    const [at] = this.path;
    return Math.atan2(at.x - m.x, -(at.z - m.z));
  }
}
