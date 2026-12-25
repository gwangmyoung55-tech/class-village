import { expect, test } from 'vitest';
import { FollowCamera } from '../src/client/followCamera';

const clear = () => false;
const player = { x: 0, z: 0, heading: 0 };

test('캐릭터 뒤 5칸, 위 3칸에서 따라간다', () => {
  const p = new FollowCamera(player).update(player, 1 / 60, clear);
  expect(p.x).toBeCloseTo(0);
  expect(p.y).toBeCloseTo(3);
  expect(p.z).toBeCloseTo(5);
});

test('집에 가리면 집 안으로 들어가지 않게 당겨진다', () => {
  const house = (_x: number, _y: number, z: number) => z > 2;
  const p = new FollowCamera(player).update(player, 1 / 60, house);
  expect(p.z).toBeLessThan(2);
  expect(p.z).toBeGreaterThan(0.5);
});

test('방향을 바꾸면 부드럽게 따라 돈다', () => {
  const cam = new FollowCamera(player);
  const right = { ...player, heading: Math.PI / 2 };
  const first = cam.update(right, 1 / 60, clear);
  expect(first.x).toBeLessThan(0);
  expect(first.x).toBeGreaterThan(-2);
  let last = first;
  for (let i = 0; i < 120; i++) last = cam.update(right, 1 / 60, clear);
  expect(last.x).toBeCloseTo(-5, 1);
});

test('벽에 등을 대면 카메라가 머리에 겹친다고 알린다', () => {
  const cam = new FollowCamera(player);
  cam.update(player, 1 / 60, clear);
  expect(cam.insideHead).toBe(false);
  cam.update(player, 1 / 60, (_x, _y, z) => z > 0.3);
  expect(cam.insideHead).toBe(true);
});
