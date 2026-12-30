import { blocked } from './movement';
import { WORLD, type Solid } from './village';

type At = { x: number; z: number };
const W = WORLD.maxX - WORLD.minX;
const D = WORLD.maxZ - WORLD.minZ;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const CORNERS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

const cellOf = ({ x, z }: At) => Math.floor(x - WORLD.minX) + Math.floor(z - WORLD.minZ) * W;
const middle = (i: number): At => ({ x: WORLD.minX + (i % W) + 0.5, z: WORLD.minZ + Math.floor(i / W) + 0.5 });

/** 집을 돌아가는 길. 갈 수 없는 곳이면 갈 수 있는 가장 가까운 곳까지의 길 */
export function findPath(from: At, to: At, solid: Solid): At[] {
  const start = cellOf(from);
  const free = (i: number) => {
    const { x, z } = middle(i);
    return !blocked(x, z, solid);
  };
  const before = new Map<number, number>([[start, -1]]);
  const queue = [start];
  let best = start;
  let near = Infinity;
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    const { x, z } = middle(i);
    const left = Math.hypot(x - to.x, z - to.z);
    if (left < near) [best, near] = [i, left];
    if (near < 0.75) break;
    const [cx, cz] = [i % W, Math.floor(i / W)];
    const at = (dx: number, dz: number) => (cx + dx < 0 || cx + dx >= W || cz + dz < 0 || cz + dz >= D ? -1 : i + dx + dz * W);
    const visit = (j: number) => {
      if (j < 0 || before.has(j) || !free(j)) return;
      before.set(j, i);
      queue.push(j);
    };
    for (const [dx, dz] of SIDES) visit(at(dx, dz));
    // 모서리를 비집고 지나가지 않는다
    for (const [dx, dz] of CORNERS) {
      const [a, b] = [at(dx, 0), at(0, dz)];
      if (a >= 0 && b >= 0 && free(a) && free(b)) visit(at(dx, dz));
    }
  }
  const path: At[] = [];
  for (let i = best; i !== -1 && i !== start; i = before.get(i)!) path.unshift(middle(i));
  if (near < 0.75 && !blocked(to.x, to.z, solid)) path.splice(Math.max(0, path.length - 1), 1, { x: to.x, z: to.z });
  return path;
}

/** 두 자리 사이를 곧게 걸을 수 있는지 */
export function isClear(a: At, b: At, solid: Solid): boolean {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
  for (let i = 1; i <= steps; i++)
    if (blocked(a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps, solid)) return false;
  return true;
}
