import { expect, test } from 'vitest';
import { canGive, CROSSING, FAR_BANK, isOpen } from '../src/shared/bridge';
import { canTrade, fishingSpot } from '../src/shared/fishing';
import { stepMover } from '../src/shared/movement';
import { MAX_STUDENTS } from '../src/shared/constants';
import { isNearPlot } from '../src/shared/build';
import { makeSolid, RIVER, SPAWN } from '../src/shared/village';

test('필요한 수를 채워야 열린다', () => {
  expect(isOpen({ given: 199, need: 200 })).toBe(false);
  expect(isOpen({ given: 200, need: 200 })).toBe(true);
  expect(isOpen({ given: 0, need: 0 })).toBe(false);
});

test('완성되기 전에는 강을 건널 수 없고, 완성되면 다리로만 건넌다', () => {
  let open = false;
  const solid = makeSolid([], () => open);
  const walk = (z: number) => {
    let m = { x: 50, z, heading: Math.PI / 2 };
    for (let i = 0; i < 400; i++) m = stepMover(m, { heading: m.heading, speed: 1 }, 1 / 60, solid);
    return m.x;
  };
  expect(walk(0)).toBeLessThan(RIVER.minX);
  expect(solid(63, 0)).toBe(true);
  open = true;
  expect(walk(0)).toBeGreaterThan(RIVER.maxX);
  expect(walk(0)).toBeLessThanOrEqual(FAR_BANK.maxX);
  expect(walk(3)).toBeLessThan(RIVER.minX);
  expect(solid(FAR_BANK.maxX + 1, 0)).toBe(true);
  expect(solid(63, FAR_BANK.maxZ + 1)).toBe(true);
  expect(solid(56, CROSSING.maxZ + 0.1)).toBe(true);
});

test('다리 앞에서만 보탤 수 있다', () => {
  expect(canGive({ x: 51, z: 0 })).toBe(true);
  expect(canGive(SPAWN)).toBe(false);
  expect(canGive({ x: 51, z: 9 })).toBe(false);
});

test('강 건너 낚시터는 다리를 건너 걸어서 닿는다', () => {
  const solid = makeSolid([], () => true);
  expect(fishingSpot({ x: 51, z: 9 })).toBe('near');
  expect(fishingSpot({ x: 60.4, z: -8 })).toBe('far');
  expect(solid(60.4, -8)).toBe(false);
  expect(fishingSpot({ x: 63, z: 0 })).toBeNull();
});

test('집을 짓는 자리와 다른 일을 하는 자리가 겹치지 않는다', () => {
  for (let i = 0; i < MAX_STUDENTS; i++)
    for (let x = -52; x < 52; x += 0.1)
      for (let z = -15; z < 15; z += 0.1)
        if (isNearPlot({ x, z }, i) && (canGive({ x, z }) || canTrade({ x, z }) || fishingSpot({ x, z })))
          throw new Error(`집터 ${i}: ${x}, ${z}`);
});
