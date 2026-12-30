import { blocked } from './movement';
import { WORLD, type Solid } from './village';

type At = { x: number; z: number };
const W = WORLD.maxX - WORLD.minX;
const D = WORLD.maxZ - WORLD.minZ;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const CORNERS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

const cellOf = ({ x, z }: At) => Math.floor(x - WORLD.minX) + Math.floor(z - WORLD.minZ) * W;
const middle = (i: number): At => ({ x: WORLD.minX + (i % W) + 0.5, z: WORLD.minZ + Math.floor(i / W) + 0.5 });

/** 도착한 것으로 칠 가까움. 톡 누른 곳은 칸 한가운데가 아닐 수 있다 */
const HERE = 0.75;

/** 집을 돌아가는 길. near까지만 다가가면 되면 가장 먼저 닿는 곳에서 멈춘다. 갈 수 없는 곳이면 갈 수 있는 가장 가까운 곳까지의 길 */
export function findPath(from: At, to: At, solid: Solid, near = 0): At[] {
  const enough = Math.max(HERE, near - 0.2);
  const start = cellOf(from);
  // 0은 아직 모름, 1은 갈 수 있음, 2는 막힘
  const known = new Uint8Array(W * D);
  const free = (i: number) => {
    if (known[i] === 0) {
      const { x, z } = middle(i);
      known[i] = blocked(x, z, solid) ? 2 : 1;
    }
    return known[i] === 1;
  };
  const before = new Int32Array(W * D).fill(-2);
  before[start] = -1;
  const queue = [start];
  let best = start;
  let nearest = Infinity;
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    const { x, z } = middle(i);
    const left = Math.hypot(x - to.x, z - to.z);
    if (left < nearest) [best, nearest] = [i, left];
    if (nearest < enough) break;
    const [cx, cz] = [i % W, Math.floor(i / W)];
    const at = (dx: number, dz: number) => (cx + dx < 0 || cx + dx >= W || cz + dz < 0 || cz + dz >= D ? -1 : i + dx + dz * W);
    const visit = (j: number) => {
      if (j < 0 || before[j] !== -2 || !free(j)) return;
      before[j] = i;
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
  for (let i = best; i !== -1 && i !== start; i = before[i]) path.unshift(middle(i));
  if (near === 0 && nearest < HERE && !blocked(to.x, to.z, solid)) path.splice(Math.max(0, path.length - 1), 1, { x: to.x, z: to.z });
  return path;
}

/** 두 자리 사이를 곧게 걸을 수 있는지 */
export function isClear(a: At, b: At, solid: Solid): boolean {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
  for (let i = 1; i <= steps; i++)
    if (blocked(a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps, solid)) return false;
  return true;
}
