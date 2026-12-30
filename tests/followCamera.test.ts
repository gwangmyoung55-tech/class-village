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

test('등 뒤로 가 달라고 하면 부드럽게 돈다', () => {
  const cam = new FollowCamera(player);
  const right = { ...player, heading: Math.PI / 2 };
  cam.center(right.heading);
  const first = cam.update(right, 1 / 60, clear);
  expect(first.x).toBeLessThan(0);
  expect(first.x).toBeGreaterThan(-2);
  let last = first;
  for (let i = 0; i < 120; i++) last = cam.update(right, 1 / 60, clear);
  expect(last.x).toBeCloseTo(-5, 1);
});

test('몸만 돌리면 카메라는 그대로 있다', () => {
  const cam = new FollowCamera(player);
  for (let i = 0; i < 60; i++) cam.update({ ...player, heading: 2 }, 1 / 60, clear);
  expect(cam.heading).toBe(0);
});

test('걸으면 천천히 등 뒤로 돌아오지만 내 쪽으로 걸어올 때는 돌지 않고, 집을 지을 때는 가로세로에 맞춘다', () => {
  const after = (going: number, steady: boolean, heading = 0) => {
    const cam = new FollowCamera({ ...player, heading });
    for (let i = 0; i < 300; i++) cam.trail(going, 1 / 60, steady);
    return cam.heading;
  };
  expect(after(1, false)).toBeCloseTo(1, 1);
  expect(after(Math.PI, false)).toBe(0);
  expect(after(Math.PI / 2, true)).toBe(0);
  expect(after(Math.PI / 2, true, 0.6)).toBeCloseTo(0, 1);
  expect(after(0, true, 1)).toBeCloseTo(Math.PI / 2, 1);
});

test('끌면 그만큼 돌고, 위아래로는 정한 만큼만 움직인다', () => {
  const cam = new FollowCamera(player);
  cam.center(1);
  cam.drag(0.5, 100);
  const p = cam.update(player, 1 / 60, clear);
  expect(cam.heading).toBeCloseTo(0.5);
  expect(p.y).toBeCloseTo(7);
  cam.drag(0, -100);
  expect(cam.update(player, 1 / 60, clear).y).toBeGreaterThan(1);
});

test('벽에 등을 대면 카메라가 머리에 겹친다고 알린다', () => {
  const cam = new FollowCamera(player);
  cam.update(player, 1 / 60, clear);
  expect(cam.insideHead).toBe(false);
  cam.update(player, 1 / 60, (_x, _y, z) => z > 0.3);
  expect(cam.insideHead).toBe(true);
});

test('높은 곳에 지을 때는 부드럽게 올라가고, 끝나면 내려온다', () => {
  const cam = new FollowCamera(player);
  const first = cam.update(player, 1 / 60, clear, 6);
  expect(first.y).toBeLessThan(4);
  let p = first;
  for (let i = 0; i < 180; i++) p = cam.update(player, 1 / 60, clear, 6);
  expect(p.y).toBeCloseTo(9, 1);
  expect(cam.lift).toBeCloseTo(6, 1);
  for (let i = 0; i < 180; i++) p = cam.update(player, 1 / 60, clear);
  expect(p.y).toBeCloseTo(3, 1);
});

test('올라간 카메라도 지붕 속으로 들어가지 않는다', () => {
  const cam = new FollowCamera(player);
  const roof = (_x: number, y: number) => y > 4 && y < 5;
  for (let i = 0; i < 180; i++) expect(cam.update(player, 1 / 60, roof, 8).y).toBeLessThan(4);
});

test('여러 바퀴 돈 뒤 집으로 가도 카메라가 빙빙 돌지 않는다', () => {
  const cam = new FollowCamera({ ...player, heading: 10 * Math.PI });
  cam.center(0);
  const p = cam.update(player, 1 / 60, clear);
  expect(p.x).toBeCloseTo(0);
  expect(p.z).toBeCloseTo(5);
});

test('벌리고 오므리면 부드럽게 다가가고 멀어지되 끝이 있다', () => {
  const cam = new FollowCamera(player);
  cam.zoomBy(5);
  const first = cam.update(player, 1 / 60, clear);
  expect(first.z).toBeLessThan(7);
  let p = first;
  for (let i = 0; i < 120; i++) p = cam.update(player, 1 / 60, clear);
  expect(p.z).toBeCloseTo(11, 1);
  cam.zoomBy(-9);
  for (let i = 0; i < 120; i++) p = cam.update(player, 1 / 60, clear);
  expect(p.z).toBeCloseTo(2.75, 1);
});
