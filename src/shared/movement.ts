import { WALK_SPEED } from './constants';
import type { Solid } from './village';

/** heading 0은 -z 방향이고, 오른쪽(+x)으로 돌수록 커진다. */
export type Mover = { x: number; z: number; heading: number };
/** 각 값은 -1에서 1. turn은 왼쪽이 -1, 오른쪽이 1. */
export type MoveInput = { forward: number; turn: number };

const TURN_SPEED = 2.5;
/** 몸의 반지름 */
export const RADIUS = 0.3;
const MAX_DT = 0.1;
const MAX_STEP = 0.2;

export function stepMover(m: Mover, input: MoveInput, dt: number, solid: Solid): Mover {
  const time = Math.min(dt, MAX_DT);
  const heading = m.heading + input.turn * TURN_SPEED * time;
  const distance = input.forward * WALK_SPEED * time;
  const steps = Math.ceil(Math.abs(distance) / MAX_STEP);
  const dx = (Math.sin(heading) * distance) / steps;
  const dz = (-Math.cos(heading) * distance) / steps;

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
