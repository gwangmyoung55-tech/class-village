import { WALK_SPEED } from './constants';
import type { Solid } from './village';

/** heading 0은 -z 방향이고, 오른쪽(+x)으로 돌수록 커진다. */
export type Mover = { x: number; z: number; heading: number };
/** 바라볼 방향과 걷는 빠르기. speed 1이 보통 걸음이다. course는 보는 쪽과 다른 쪽으로 걸을 때의 방향 */
export type Step = { heading: number; speed: number; course?: number };

/** 몸의 반지름 */
export const RADIUS = 0.3;
/** 오래 멈췄다 그려진 프레임도 이만큼만 지난 것으로 친다 */
export const MAX_DT = 0.1;
const MAX_STEP = 0.2;

export function stepMover(m: Mover, { heading, speed, course = heading }: Step, dt: number, solid: Solid): Mover {
  const distance = speed * WALK_SPEED * Math.min(dt, MAX_DT);
  const steps = Math.ceil(Math.abs(distance) / MAX_STEP);
  const dx = (Math.sin(course) * distance) / steps;
  const dz = (-Math.cos(course) * distance) / steps;

  let { x, z } = m;
  for (let i = 0; i < steps; i++) {
    // 친구가 놓은 블록에 이미 걸쳐 있으면, 몸 한가운데만 보고 빠져나오게 한다
    const stuck = blocked(x, z, solid) ? solid : (a: number, b: number) => blocked(a, b, solid);
    if (!stuck(x + dx, z)) x += dx;
    if (!stuck(x, z + dz)) z += dz;
  }
  return { x, z, heading };
}

export function blocked(x: number, z: number, solid: Solid): boolean {
  return (
    solid(x - RADIUS, z - RADIUS) ||
    solid(x + RADIUS, z - RADIUS) ||
    solid(x - RADIUS, z + RADIUS) ||
    solid(x + RADIUS, z + RADIUS)
  );
}

/** 가까운 쪽으로 돌 때의 각도. 오른쪽이 +이고 반 바퀴를 넘지 않는다. */
export function turnTo(from: number, to: number): number {
  const turn = to - from;
  return turn - 2 * Math.PI * Math.round(turn / (2 * Math.PI));
}

/** 동서남북 가운데 가장 가까운 방향 */
export const nearestQuarter = (heading: number): number => Math.round(heading / (Math.PI / 2)) * (Math.PI / 2);
