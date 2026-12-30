import { beforeEach, expect, test } from 'vitest';
import { Keyboard } from '../src/client/keyboard';

let t: EventTarget;
let kb: Keyboard;
beforeEach(() => {
  t = new EventTarget();
  kb = new Keyboard(t);
});

function ev(type: string, code: string, key = code): Event {
  return Object.assign(new Event(type, { cancelable: true }), { code, key });
}

test('한글 입력 상태에서도 W로 걷는다', () => {
  t.dispatchEvent(ev('keydown', 'KeyW', 'ㅈ'));
  expect(kb.read()).toEqual({ ahead: 1, right: 0 });
});

test('창을 벗어나면 멈춘다', () => {
  t.dispatchEvent(ev('keydown', 'ArrowUp'));
  t.dispatchEvent(new Event('blur'));
  expect(kb.read()).toEqual({ ahead: 0, right: 0 });
});

test('위와 아래를 함께 누르면 서 있는다', () => {
  t.dispatchEvent(ev('keydown', 'ArrowUp'));
  t.dispatchEvent(ev('keydown', 'ArrowDown'));
  expect(kb.read()).toEqual({ ahead: 0, right: 0 });
});

test('왼쪽은 -1이고 떼면 멈춘다', () => {
  t.dispatchEvent(ev('keydown', 'ArrowLeft'));
  expect(kb.read()).toEqual({ ahead: 0, right: -1 });
  t.dispatchEvent(ev('keyup', 'ArrowLeft'));
  expect(kb.read()).toEqual({ ahead: 0, right: 0 });
});

test('방향키로 페이지가 움직이지 않는다', () => {
  const arrow = ev('keydown', 'ArrowDown');
  t.dispatchEvent(arrow);
  expect(arrow.defaultPrevented).toBe(true);
  const enter = ev('keydown', 'Enter');
  t.dispatchEvent(enter);
  expect(enter.defaultPrevented).toBe(false);
});

test('Ctrl+W 같은 단축키로는 걷지 않는다', () => {
  t.dispatchEvent(Object.assign(ev('keydown', 'KeyW'), { ctrlKey: true }));
  expect(kb.read()).toEqual({ ahead: 0, right: 0 });
});

test('놀고 있지 않을 때는 방향키를 건드리지 않는다', () => {
  let playing = false;
  const quiet = new EventTarget();
  const other = new Keyboard(quiet, () => playing);
  const arrow = ev('keydown', 'ArrowRight');
  quiet.dispatchEvent(arrow);
  expect(arrow.defaultPrevented).toBe(false);
  playing = true;
  expect(other.read()).toEqual({ ahead: 0, right: 0 });
  quiet.dispatchEvent(ev('keydown', 'ArrowRight'));
  expect(other.read()).toEqual({ ahead: 0, right: 1 });
});

test('dispose 뒤에는 듣지 않는다', () => {
  kb.dispose();
  t.dispatchEvent(ev('keydown', 'KeyW'));
  expect(kb.read()).toEqual({ ahead: 0, right: 0 });
});

test('한 프레임보다 짧게 톡 누른 것도 한 번은 알아챈다', () => {
  t.dispatchEvent(ev('keydown', 'ArrowLeft'));
  t.dispatchEvent(ev('keyup', 'ArrowLeft'));
  expect(kb.read()).toEqual({ ahead: 0, right: -1 });
  expect(kb.read()).toEqual({ ahead: 0, right: 0 });
});
