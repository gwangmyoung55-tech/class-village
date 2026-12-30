import { expect, test } from 'vitest';
import { WheelReader } from '../src/client/gestures';

let time = 0;
const wheel = (e: object) => ({ ctrlKey: false, deltaX: 0, deltaY: 0, deltaMode: 0, wheelDeltaY: 0, timeStamp: (time += 1000), ...e });

test('두 손가락으로 밀면 둘러보고, 섞인 떨림은 버린다', () => {
  const swipe = new WheelReader().read(wheel({ deltaX: 24, deltaY: 3, wheelDeltaY: -9 }));
  expect(swipe).toEqual({ turn: 0.1, rise: -0 });
});

test('벌리면 가까워지고 오므리면 멀어진다', () => {
  expect(new WheelReader().read(wheel({ ctrlKey: true, deltaY: -5 }))).toEqual({ zoom: expect.closeTo(-0.06) });
  expect(new WheelReader().read(wheel({ ctrlKey: true, deltaY: 500 }))).toEqual({ zoom: expect.closeTo(0.24) });
});

test('마우스 바퀴는 확대와 축소이고, 터치패드를 밀던 중에는 바퀴로 보지 않는다', () => {
  const r = new WheelReader();
  expect(r.read(wheel({ deltaY: 100, wheelDeltaY: -120 }))).toEqual({ zoom: 0.13 });
  r.read(wheel({ deltaY: 30, wheelDeltaY: -90 }));
  expect(r.read(wheel({ deltaY: 80, wheelDeltaY: -240, timeStamp: time + 10 }))).toHaveProperty('rise');
});

test('한꺼번에 크게 밀려도 화면이 휙 돌지 않는다', () => {
  expect((new WheelReader().read(wheel({ deltaX: 5000 })) as { turn: number }).turn).toBeLessThan(0.4);
});
