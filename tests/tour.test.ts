import { expect, test } from 'vitest';
import { Tour } from '../src/client/tour';
import { stepMover } from '../src/shared/movement';
import { sampleHouse } from '../src/shared/sampleHouse';
import { makeSolid, SPAWN } from '../src/shared/village';

const solid = makeSolid(Array.from({ length: 30 }, (_, i) => sampleHouse(i)));

test.each([60, 10])('초당 %i장일 때 막히지 않고 마을을 돈다', (fps) => {
  const tour = new Tour();
  let m = { ...SPAWN, heading: 0 };
  let walked = 0;
  for (let i = 0; i < 40 * fps; i++) {
    const next = stepMover(m, tour.steer(m), 1 / fps, solid);
    walked += Math.hypot(next.x - m.x, next.z - m.z);
    m = next;
  }
  expect(walked).toBeGreaterThan(40 * 4.5 * 0.85);
});
