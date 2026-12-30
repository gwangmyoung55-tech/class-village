import { MAX_STUDENTS } from '../shared/constants';
import { sampleHouse } from '../shared/sampleHouse';
import { Keyboard } from './keyboard';
import { listenGestures } from './gestures';
import { verdict, type SpeedResult, type Verdict } from './speedMeter';
import { SpeedTest } from './speedTest';
import './panels.css';
import './style.css';
import { createVillage, type Village } from './villageScene';
import type { Stick } from './walker';

declare global {
  interface Window {
    /** 자동 시험에서 마을 상태를 확인할 때 쓴다 */
    __village?: Village;
  }
}

const MESSAGES: Record<Verdict, string> = {
  good: '이 크롬북에서 잘 돌아가요!',
  adjust: '조금 더 가볍게 만들어야 해요.',
  retry: '측정 중에 화면이 가려졌어요. 다시 측정해 주세요.',
};
const RESIZED = '측정 중에 창 크기가 바뀌었어요. 다시 측정해 주세요.';
const SCREENS = ['no-3d', 'lost', 'reload', 'menu', 'measuring', 'walking', 'result'] as const;
const STILL: Stick = { ahead: 0, right: 0 };
// 주소 끝에 #fast를 붙이면 짧게 잰다 (자동 시험용)
const MEASURE_MS = location.hash === '#fast' ? 2_000 : 20_000;

const canvas = document.querySelector('canvas')!;
const el = (id: string) => document.getElementById(id)!;

function show(screen: (typeof SCREENS)[number]): void {
  for (const id of SCREENS) el(id).hidden = id !== screen;
}

function start(): void {
  let village: Village;
  try {
    const plots = Array.from({ length: MAX_STUDENTS }, (_, i) => sampleHouse(i));
    village = createVillage(canvas, { plots, crowd: true });
  } catch {
    show('no-3d');
    return;
  }
  window.__village = village;

  const keyboard = new Keyboard(window);
  let test: SpeedTest | undefined;
  let walking = false;
  let lost = false;
  let resized = false;
  // 가려진 동안은 그리기가 멈춰서 첫 화면 시간을 잴 수 없다
  let hiddenAtFirst = document.hidden;
  let loadMs = 0;

  const menu = () => {
    walking = false;
    el('small').hidden = true;
    show('menu');
    el('start').focus();
  };
  const walk = () => {
    walking = true;
    show('walking');
  };
  const measure = () => {
    if (window.innerWidth < screen.width * 0.9) {
      menu();
      el('small').hidden = false;
      return;
    }
    resized = false;
    show('measuring');
    test = new SpeedTest(
      village,
      MEASURE_MS,
      (round) => (el('measuring').textContent = `속도를 재고 있어요 (${round}/2)`),
      (results) => {
        test = undefined;
        report(results, loadMs, village.gpuName(), resized);
      },
    );
  };

  el('start').addEventListener('click', measure);
  el('again').addEventListener('click', measure);
  el('walk').addEventListener('click', walk);
  el('walk-after').addEventListener('click', walk);
  el('reload-now').addEventListener('click', () => location.reload());
  window.addEventListener('resize', () => {
    village.resize();
    if (!test) return;
    resized = true;
    test.spoil();
  });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && walking) menu();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    if (loadMs === 0) hiddenAtFirst = true;
    test?.spoil();
  });
  canvas.addEventListener('webglcontextlost', () => {
    lost = true;
    walking = false;
    show('lost');
  });

  listenGestures(canvas, () => walking, () => walking, {
    turn: village.lookAround,
    zoom: village.zoom,
    point: village.pointAt,
    tap() {
      const at = village.pointedGround();
      if (at) village.goTo(at);
    },
  });

  let last = performance.now();
  requestAnimationFrame(function loop(now) {
    if (lost) return;
    const ms = Math.max(0, now - last);
    last = now;
    const input = test ? test.frame(ms) : walking ? keyboard.read() : STILL;
    village.update(ms / 1000, input);
    village.render();
    requestAnimationFrame(loop);
  });
  // 첫 화면이 실제로 그려진 다음 프레임에서 걸린 시간을 적는다
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      loadMs = performance.now();
      if (lost) return;
      if (hiddenAtFirst) {
        show('reload');
        el('reload-now').focus();
      } else menu();
    }),
  );
}

function report(results: SpeedResult[], loadMs: number, gpu: string, resized: boolean): void {
  // 두 번 중 한 번이라도 가려졌으면 다시 잰다
  const main = { ...results[0], valid: results.every((r) => r.valid) };
  el('verdict').textContent = resized ? RESIZED : MESSAGES[verdict(main, loadMs)];
  el('load').textContent = `${(loadMs / 1000).toFixed(1)}초`;
  results.forEach((r, i) => {
    el(`fps-${i}`).textContent =
      `1초에 평균 ${r.averageFps.toFixed(1)}장, 느린 순간 ${r.slowFps.toFixed(1)}장`;
  });
  el('screen').textContent = `${window.innerWidth}×${window.innerHeight}`;
  const memory = (navigator as { deviceMemory?: number }).deviceMemory;
  el('device').textContent = [
    `CPU ${navigator.hardwareConcurrency}개`,
    memory && `메모리 약 ${memory}GB`,
    gpu,
  ]
    .filter(Boolean)
    .join(', ');
  show('result');
  el('again').focus();
}

start();
