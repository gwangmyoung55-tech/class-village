import type { Mover } from '../shared/movement';
import type { BlockAt } from '../shared/village';

const BACK = 5;
const UP = 3;
const EYE = 1.3;
const TURN_RATE = 5;
const RETURN_RATE = 3;
const LIFT_RATE = 4;
const STEP = 0.02;
const CLEARANCE = 0.25;

/** 캐릭터 뒤를 부드럽게 따라가고, 집에 가리면 캐릭터 쪽으로 다가온다. */
export class FollowCamera {
  private heading: number;
  private reach = 1;
  /** 높은 곳에 지을 때 더 올라간 만큼 */
  lift = 0;

  constructor(player: Mover) {
    this.heading = player.heading;
  }

  /** 카메라가 너무 가까워 머리 속이 보일 상황인지 */
  get insideHead(): boolean {
    return this.reach < 0.2;
  }

  update(player: Mover, dt: number, blockAt: BlockAt, lift = 0): { x: number; y: number; z: number } {
    // 여러 바퀴 돌았어도 가까운 쪽으로만 돈다
    const turn = player.heading - this.heading;
    const nearest = turn - 2 * Math.PI * Math.round(turn / (2 * Math.PI));
    this.heading += nearest * (1 - Math.exp(-TURN_RATE * dt));
    this.lift += (lift - this.lift) * (1 - Math.exp(-LIFT_RATE * dt));
    const open = this.openReach(player, blockAt);
    const eased = this.reach + (1 - this.reach) * (1 - Math.exp(-RETURN_RATE * dt));
    this.reach = Math.min(open, eased);
    return this.at(player, this.reach);
  }

  /** 눈높이에서 뒤로 물러나며 처음 막히는 곳까지의 비율 */
  private openReach(player: Mover, blockAt: BlockAt): number {
    for (let r = 0; r <= 1; r += STEP) {
      const p = this.at(player, r);
      for (const [dx, dy, dz] of PROBES)
        if (blockAt(p.x + dx, p.y + dy, p.z + dz)) return Math.max(0, r - STEP);
    }
    return 1;
  }

  private at(player: Mover, reach: number): { x: number; y: number; z: number } {
    return {
      x: player.x - Math.sin(this.heading) * BACK * reach,
      y: EYE + (UP + this.lift - EYE) * reach,
      z: player.z + Math.cos(this.heading) * BACK * reach,
    };
  }
}

const PROBES = [-CLEARANCE, CLEARANCE].flatMap((x) =>
  [-CLEARANCE, CLEARANCE].flatMap((y) => [-CLEARANCE, CLEARANCE].map((z) => [x, y, z])),
);
