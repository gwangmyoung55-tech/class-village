import { expect, test } from 'vitest';
import { SpeedMeter, verdict } from '../src/client/speedMeter';

function run(frames: number[]) {
  const m = new SpeedMeter();
  for (const ms of frames) m.frame(ms);
  return m.result();
}

test('평균과 느린 순간의 속도를 잰다', () => {
  expect(run(Array(300).fill(20))).toEqual({ valid: true, averageFps: 50, slowFps: 50 });
  const mixed = run([...Array(95).fill(20), ...Array(5).fill(100)]);
  expect(mixed.slowFps).toBeCloseTo(10);
  expect(mixed.averageFps).toBeCloseTo(41.7, 1);
});

test('설계 목표에 맞춰 판정한다', () => {
  expect(verdict({ valid: true, averageFps: 30, slowFps: 20 }, 10000)).toBe('good');
  expect(verdict({ valid: true, averageFps: 28.9, slowFps: 20 }, 3000)).toBe('adjust');
  expect(verdict({ valid: true, averageFps: 60, slowFps: 50 }, 10001)).toBe('adjust');
  expect(verdict({ valid: false, averageFps: 60, slowFps: 60 }, 3000)).toBe('retry');
});

test('화면이 가려졌거나 너무 짧게 재면 믿지 않는다', () => {
  const hidden = new SpeedMeter();
  for (let i = 0; i < 100; i++) hidden.frame(20);
  hidden.hidden();
  expect(hidden.result().valid).toBe(false);
  expect(run(Array(59).fill(20)).valid).toBe(false);
  expect(run(Array(60).fill(20)).valid).toBe(true);
  expect(run([])).toEqual({ valid: false, averageFps: 0, slowFps: 0 });
});

test('30Hz로 고정된 화면은 목표를 채운 것으로 본다', () => {
  expect(verdict(run(Array(600).fill(1000 / 29.97)), 3000)).toBe('good');
  expect(verdict(run([...Array(599).fill(1000 / 30), 2000 / 30]), 3000)).toBe('good');
});
