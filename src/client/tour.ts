import type { Mover, MoveInput } from '../shared/movement';

// 광장에서 출발해 길을 따라 마을을 도는 순서
const STOPS = [
  { x: 0, z: -32 },
  { x: 32, z: -32 },
  { x: 32, z: 16 },
  { x: 0, z: 16 },
  { x: 0, z: 0 },
];
const ARRIVED = 1.5;

/** 속도를 잴 때 언제나 같은 길로 걷게 하는 자동 조종 */
export class Tour {
  private next = 0;

  steer(m: Mover): MoveInput {
    if (Math.hypot(STOPS[this.next].x - m.x, STOPS[this.next].z - m.z) < ARRIVED)
      this.next = (this.next + 1) % STOPS.length;
    const { x, z } = STOPS[this.next];
    const want = Math.atan2(x - m.x, -(z - m.z));
    const diff = Math.atan2(Math.sin(want - m.heading), Math.cos(want - m.heading));
    return {
      // 많이 돌아야 하면 제자리에서 먼저 돈다
      forward: Math.abs(diff) < 0.8 ? 1 : 0,
      turn: Math.max(-1, Math.min(1, diff * 3)),
    };
  }
}
