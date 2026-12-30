import { MAX_DT, nearestQuarter, stepMover, turnTo, type Mover } from '../shared/movement';
import type { Solid } from '../shared/village';

/** 화면을 기준으로 누른 쪽. 각 값은 -1에서 1. keepFacing이면 몸을 돌리지 않고 옆걸음과 뒷걸음을 한다. toward는 톡 누른 곳으로 걸어갈 때 화면과 상관없이 갈 방향 */
export type Stick = { ahead: number; right: number; keepFacing?: boolean; toward?: number };

/** 1초에 도는 각도. 반 바퀴에 0.22초쯤 걸린다. */
const TURN_SPEED = 14;
const START_SECONDS = 0.12;
const STOP_SECONDS = 0.08;
/** 서 있다가 다른 쪽을 이보다 짧게 누르면 걷지 않고 방향만 바꾼다 */
export const TAP_SECONDS = 0.14;
/** 이만큼은 돌지 않아도 이미 그쪽을 보고 있는 것으로 친다 */
const FACING = 0.35;
/** 덜 돌았을 때 엉뚱한 쪽으로 걷지 않게 한다 */
const WALK_WITHIN = 1;
/** 대각선으로 걷다 두 키를 떼는 사이의 틈은 방향을 바꾼 것으로 보지 않는다 */
const RELEASE_SECONDS = 0.08;

/** 누른 키를 걸음으로 바꾼다. 누른 쪽으로 몸을 돌리며 걷고, 부드럽게 출발하고 멈춘다. */
export class Walker {
  /** 지금 빠르기. 0에서 1 */
  private pace = 0;
  /** 보려는 방향. 키를 뗀 뒤에도 다 돌 때까지 남는다 */
  private aim?: number;
  /** 걷는 방향. 옆걸음이 아니면 보는 방향과 같다 */
  private course?: number;
  private held = 0;
  private turnFirst = false;
  /** 걷기 시작했을 때 누른 쪽과 카메라 방향. 걷는 동안 카메라가 돌아도 곧게 걷는다 */
  private from = { ahead: 0, right: 0, view: 0 };
  private changing = 0;

  /** 몸을 돌려 걷고 있는 방향. 서 있거나, 방향만 바꾸거나, 옆걸음 중이면 undefined */
  going?: number;

  stop(): void {
    this.pace = 0;
    this.held = 0;
    this.aim = this.course = this.going = undefined;
  }

  /** 서 있으면 그쪽을 본다 */
  face(heading: number): void {
    if (this.held === 0) this.aim = heading;
  }

  /** 걷는 동안 화면을 끌어 돌리면 걷는 쪽도 함께 돈다 */
  swing(turn: number): void {
    this.from.view += turn;
  }

  /** view는 카메라가 보는 방향. straight면 카메라가 비뚤어도 집의 가로세로에 맞춰 걷는다. */
  step(m: Mover, { ahead, right, keepFacing = false, toward }: Stick, view: number, straight: boolean, dt: number, solid: Solid): Mover {
    const time = Math.min(dt, MAX_DT);
    const pressed = ahead !== 0 || right !== 0 || toward !== undefined;
    let walking = false;
    if (pressed) {
      this.point(ahead, right, view, time);
      const { from } = this;
      const want = toward ?? (straight ? nearestQuarter(from.view) : from.view) + Math.atan2(from.right, from.ahead);
      if (this.held === 0) this.turnFirst = !keepFacing && toward === undefined && this.pace === 0 && Math.abs(turnTo(m.heading, want)) > FACING;
      if (!keepFacing) this.aim = want;
      this.course = keepFacing ? want : undefined;
      walking = !this.turnFirst || this.held >= TAP_SECONDS;
      this.held += time;
    } else {
      this.held = 0;
    }
    this.going = walking && !keepFacing ? this.aim : undefined;

    let left = this.aim === undefined ? 0 : turnTo(m.heading, this.aim);
    const turn = Math.max(-TURN_SPEED * time, Math.min(TURN_SPEED * time, left));
    left -= turn;
    if (left === 0 && (!pressed || keepFacing)) this.aim = undefined;

    const go = walking && (keepFacing || Math.abs(left) < WALK_WITHIN);
    this.pace = go ? Math.min(1, this.pace + time / START_SECONDS) : Math.max(0, this.pace - time / STOP_SECONDS);
    return stepMover(m, { heading: m.heading + turn, speed: this.pace, course: this.course }, dt, solid);
  }
  /** 누른 쪽이 바뀌었으면 지금 카메라를 기준으로 다시 정한다 */
  private point(ahead: number, right: number, view: number, time: number): void {
    const { from } = this;
    if (this.held > 0) {
      if (from.ahead === ahead && from.right === right) {
        this.changing = 0;
        return;
      }
      const letGo = (from.ahead === ahead && right === 0) || (from.right === right && ahead === 0);
      if (letGo && this.changing < RELEASE_SECONDS) {
        this.changing += time;
        return;
      }
    }
    this.changing = 0;
    this.from = { ahead, right, view };
  }
}
