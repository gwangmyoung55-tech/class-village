import { expect, test } from 'vitest';
import { STOPS, Tour } from '../src/client/tour';
import { stepMover } from '../src/shared/movement';
import { sampleHouse } from '../src/shared/sampleHouse';
import { makeSolid } from '../src/shared/village';

const solid = makeSolid(Array.from({ length: 30 }, (_, i) => sampleHouse(i)));

test.each([60, 10])('초당 %i장일 때 막히지 않고 모든 곳에서 마을 안쪽을 본다', (fps) => {
  const tour = new Tour();
  let m = { ...Tour.START };
  const looked = new Set<number>();
  for (let i = 0; i < 90 * fps; i++) {
    m = stepMover(m, tour.steer(m, 1 / fps), 1 / fps, solid);
    STOPS.forEach((s, k) => {
      if (Math.hypot(s.x - m.x, s.z - m.z) < 2 && Math.cos(m.heading - s.look) > 0.99) looked.add(k);
    });
  }
  expect(looked.size).toBe(STOPS.length);
});
