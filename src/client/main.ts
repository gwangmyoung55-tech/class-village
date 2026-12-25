import { Keyboard } from './keyboard';
import './style.css';
import { createVillage, type Village } from './villageScene';

declare global {
  interface Window {
    /** 자동 시험에서 마을 상태를 확인할 때 쓴다 */
    __village?: Village;
  }
}

const canvas = document.querySelector('canvas')!;

function start(): void {
  let village: Village;
  try {
    village = createVillage(canvas);
  } catch {
    document.querySelector<HTMLElement>('#no-3d')!.hidden = false;
    return;
  }
  window.__village = village;
  window.addEventListener('resize', village.resize);
  const keyboard = new Keyboard(window);

  let last = performance.now();
  requestAnimationFrame(function loop(now) {
    village.update(Math.max(0, now - last) / 1000, keyboard.read());
    village.render();
    last = now;
    requestAnimationFrame(loop);
  });
}

start();
