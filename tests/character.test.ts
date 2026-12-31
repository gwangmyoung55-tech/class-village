import * as THREE from 'three';
import { expect, test } from 'vitest';
import { Characters } from '../src/client/character';
import { FAR_PIECES, hairShape, PIECES, trianglesOf } from '../src/client/characterShapes';
import { fullyDressed, ITEMS } from '../src/shared/items';
import { ITEM_SHAPES } from '../src/client/itemShapes';
import { OUTFIT_NAMES, startLook, STYLE_NAMES } from '../src/shared/looks';

const AT = { x: 0, z: 0, heading: 0 };
const meshes = (c: Characters) => c.object.children as THREE.InstancedMesh[];
const drawn = (c: Characters) => meshes(c).reduce((sum, m) => sum + (m.visible ? m.count : 0), 0);
const matrices = (c: Characters) => meshes(c).map((m) => [...m.instanceMatrix.array.slice(0, m.count * 16)]);
const look = (style: number, outfit: number) => ({ style, hair: 0, outfit, shirt: 0, hat: -1, face: -1, back: -1 });

test('어떤 모습이든 가볍다', () => {
  STYLE_NAMES.forEach((_, s) => OUTFIT_NAMES.forEach((_, o) => {
    expect(trianglesOf(look(s, o))).toBeLessThanOrEqual(3000);
    expect(trianglesOf(look(s, o), FAR_PIECES)).toBeLessThanOrEqual(1200);
  }));
  const crowd = Array.from({ length: 30 }, (_, id) => trianglesOf(startLook(id))).reduce((a, b) => a + b);
  expect(crowd).toBeLessThanOrEqual(90_000);
});

test('소품을 모두 걸쳐도 가볍다', () => {
  const weigh = (pieces: typeof PIECES, item: number) => pieces.find((p) => p.name === `item-${item}`)!.geometry.index!.count / 3;
  for (const item of Object.keys(ITEM_SHAPES).map(Number)) {
    expect(weigh(PIECES, item), ITEMS[item].name).toBeLessThanOrEqual(250);
    expect(weigh(FAR_PIECES, item), `멀리 ${ITEMS[item].name}`).toBeLessThanOrEqual(80);
  }
  expect(Object.keys(ITEM_SHAPES)).toHaveLength(ITEMS.filter((i) => i.slot !== 'outfit').length);
  for (let i = 0; i < 420; i++) expect(trianglesOf(fullyDressed(i))).toBeLessThanOrEqual(3800);
});

test('뒤에서 보아도 머리 모양의 윤곽이 서로 다르다', () => {
  // 뒤에서 본 그림을 잘게 나눈 칸으로 칠해 견준다
  const outline = (style: number) => {
    const g = hairShape(style).toNonIndexed().getAttribute('position');
    const cells = new Set<string>();
    const v = [0, 1, 2].map(() => new THREE.Vector3());
    for (let i = 0; i < g.count; i += 3) {
      v.forEach((p, k) => p.fromBufferAttribute(g, i + k));
      for (let a = 0; a <= 6; a++)
        for (let b = 0; a + b <= 6; b++) {
          const p = v[0].clone().multiplyScalar(1 - (a + b) / 6).addScaledVector(v[1], a / 6).addScaledVector(v[2], b / 6);
          cells.add(`${Math.round(p.x / 0.04)},${Math.round(p.y / 0.04)}`);
        }
    }
    return cells;
  };
  const all = STYLE_NAMES.map((_, s) => outline(s));
  all.forEach((a, i) => all.slice(i + 1).forEach((b, k) => {
    const both = [...a].filter((c) => b.has(c)).length;
    expect(both / (a.size + b.size - both), `${STYLE_NAMES[i]} / ${STYLE_NAMES[i + 1 + k]}`).toBeLessThan(0.93);
  }));
});

test('없는 사람과 화면 밖의 사람은 그리지 않는다', () => {
  const c = new Characters(3);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
  camera.position.set(0, 2, 6);
  camera.lookAt(0, 1, 0);
  for (let i = 0; i < 3; i++) c.hide(i);
  c.commit(0.016, true, camera);
  expect(drawn(c)).toBe(0);
  c.place(0, AT, 0);
  c.commit(0.016, true, camera);
  const one = drawn(c);
  expect(one).toBeGreaterThan(5);
  c.place(1, { x: 0, z: 40, heading: 0 }, 0);
  c.commit(0.016, true, camera);
  expect(drawn(c)).toBe(one);
  c.hideBody(0);
  c.commit(0.016, true, camera);
  expect(drawn(c)).toBe(1);
});

test('멀리 있는 사람은 가벼운 몸으로 그린다', () => {
  const c = new Characters(1);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
  const weight = (away: number) => {
    camera.position.set(0, 1, away);
    camera.lookAt(0, 1, 0);
    c.place(0, AT, 0);
    c.commit(0.016, true, camera);
    return meshes(c).reduce((sum, m) => sum + (m.visible ? m.count * m.geometry.index!.count : 0), 0);
  };
  expect(weight(20)).toBeGreaterThan(0);
  expect(weight(20)).toBeLessThan(weight(6) * 0.45);
});

test('서 있을 때 숨 쉬고, 움직임 줄이기에서는 가만히 있는다', () => {
  for (const calm of [true, false]) {
    const c = new Characters(1);
    const frames = new Set<string>();
    for (let i = 0; i < 400; i++) {
      c.place(0, AT, 0);
      c.commit(0.02, calm);
      frames.add(JSON.stringify(matrices(c)));
    }
    if (calm) expect(frames.size).toBe(1);
    else expect(frames.size).toBeGreaterThan(100);
  }
});

test('걸으면 팔다리가 움직이고, 움직임 줄이기에서는 튀지 않는다', () => {
  const highest = (calm: boolean) => {
    const c = new Characters(1);
    const shapes = new Set<string>();
    let top = 0;
    for (let i = 0; i < 100; i++) {
      c.place(0, AT, 0.07);
      c.commit(0.016, calm);
      shapes.add(JSON.stringify(matrices(c)));
      const head = meshes(c)[PIECES.findIndex((p) => p.name === 'head')];
      top = Math.max(top, head.instanceMatrix.array[13]);
    }
    expect(shapes.size).toBeGreaterThan(50);
    return top;
  };
  expect(highest(true)).toBe(0);
  expect(highest(false)).toBeGreaterThan(0.03);
});
