import type { Mover, MoveInput } from '../shared/movement';

type Stop = { x: number; z: number; look: number };

const CORNER: Stop = { x: -48, z: -48, look: (Math.PI * 3) / 4 };
const EDGE: Stop = { x: -16, z: -48, look: Math.PI };
const PLAZA: Stop = { x: -16, z: -16, look: (Math.PI * 3) / 4 };

/** 집이 가장 많이 보이는 마을 모서리에서 시작해, 멈출 때마다 마을 안쪽을 바라본다. */
export const STOPS: Stop[] = [CORNER, EDGE, PLAZA, EDGE];
const ARRIVED = 1.5;
const LOOK_SECONDS = 5;

/** 속도를 잴 때 언제나 같은 길로 걷게 하는 자동 조종 */
export class Tour {
  static readonly START: Mover = { x: CORNER.x, z: CORNER.z, heading: CORNER.look };
  private at = 0;
  private looked = 0;

  steer(m: Mover, dt: number): MoveInput {
    const stop = STOPS[this.at];
    if (Math.hypot(stop.x - m.x, stop.z - m.z) < ARRIVED) {
      const diff = angle(stop.look - m.heading);
      if (Math.abs(diff) < 0.05) this.looked += dt;
      if (this.looked < LOOK_SECONDS) return { forward: 0, turn: turnBy(diff) };
      this.looked = 0;
      this.at = (this.at + 1) % STOPS.length;
    }
    const { x, z } = STOPS[this.at];
    const diff = angle(Math.atan2(x - m.x, -(z - m.z)) - m.heading);
    // 많이 돌아야 하면 제자리에서 먼저 돈다
    return { forward: Math.abs(diff) < 0.3 ? 1 : 0, turn: turnBy(diff) };
  }
}

function angle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function turnBy(diff: number): number {
  return Math.max(-1, Math.min(1, diff * 3));
}
