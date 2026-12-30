import { nearestQuarter, turnTo, type Mover } from '../shared/movement';
import type { BlockAt } from '../shared/village';

const BACK = 5;
const UP = 3;
const EYE = 1.3;
/** 등 뒤로 가 달라고 했을 때 */
const CENTER_RATE = 6;
/** 옆으로 걸을 때 1초에 등 뒤로 돌아오는 각도 */
const TRAIL_SPEED = 1.5;
/** 이보다 뒤쪽으로 걸으면 내게 다가오는 것이라 돌지 않는다 */
const TOWARD_ME = 2.6;
const TILT = { min: -1.6, max: 4 };
const TILT_RATE = 1.5;
const ZOOM = { min: 0.55, max: 2.2 };
const ZOOM_RATE = 14;
const RETURN_RATE = 3;
const LIFT_RATE = 4;
const STEP = 0.02;
const CLEARANCE = 0.25;

/** 캐릭터 뒤를 부드럽게 따라가고, 집에 가리면 캐릭터 쪽으로 다가온다. */
export class FollowCamera {
  /** 지금 카메라가 보는 방향 */
  heading: number;
  /** 이 방향까지 돌아가는 중 */
  private goal?: number;
  /** 끌어서 위아래로 옮긴 만큼 */
  private tilt = 0;
  /** 멀고 가까운 정도. 1이 보통 */
  private zoom = 1;
  private wanted = 1;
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

  /** 카메라가 보는 방향. 돌아가는 중이면 다 돌았을 때의 방향 */
  get view(): number {
    return this.goal ?? this.heading;
  }

  /** 끌어서 둘러본다. turn은 라디안, rise는 칸 */
  drag(turn: number, rise: number): void {
    this.goal = undefined;
    this.heading += turn;
    this.tilt = Math.min(TILT.max, Math.max(TILT.min, this.tilt + rise));
  }

  /** 0보다 크면 멀어진다 */
  zoomBy(by: number): void {
    this.wanted = Math.min(ZOOM.max, Math.max(ZOOM.min, this.wanted * Math.exp(by)));
  }

  /** 그 방향을 보는 캐릭터의 등 뒤로 간다 */
  center(heading: number): void {
    this.goal = heading;
  }

  /** 걷는 동안 천천히 등 뒤로 돌아온다. steady면 등 뒤로 가지 않고 집의 가로세로에 맞춘다. */
  trail(going: number, dt: number, steady: boolean): void {
    this.tilt *= Math.exp(-TILT_RATE * dt);
    if (this.goal !== undefined) return;
    const off = turnTo(this.heading, steady ? nearestQuarter(this.heading) : going);
    if (Math.abs(off) > TOWARD_ME) return;
    // 돌아야 할 각도를 넘겨 돌지 않는다
    this.heading += Math.sin(off) * Math.min(1, TRAIL_SPEED * dt);
  }

  update(player: Mover, dt: number, blockAt: BlockAt, lift = 0): { x: number; y: number; z: number } {
    if (this.goal !== undefined) {
      const turn = turnTo(this.heading, this.goal);
      this.heading += turn * (1 - Math.exp(-CENTER_RATE * dt));
      if (Math.abs(turn) < 0.01) this.goal = undefined;
    }
    this.zoom += (this.wanted - this.zoom) * (1 - Math.exp(-ZOOM_RATE * dt));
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
    const back = BACK * this.zoom * reach;
    return {
      x: player.x - Math.sin(this.heading) * back,
      y: EYE + ((UP - EYE) * this.zoom + this.lift + this.tilt) * reach,
      z: player.z + Math.cos(this.heading) * back,
    };
  }
}

const PROBES = [-CLEARANCE, CLEARANCE].flatMap((x) =>
  [-CLEARANCE, CLEARANCE].flatMap((y) => [-CLEARANCE, CLEARANCE].map((z) => [x, y, z])),
);
