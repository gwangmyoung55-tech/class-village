import type { Pin } from '../shared/staff';
import { button, h, openDialog } from './dom';

/** 새 비밀번호를 한 번만 보여 준다. 오려서 나눠 줄 수 있게 인쇄한다. */
export function showPins(pins: Pin[], code: string): Promise<void> {
  return openDialog((close) => [
    h('div', { class: 'print' },
      h('h2', {}, '비밀번호 카드'),
      h('p', { class: 'no-print' }, '이 비밀번호는 지금만 볼 수 있어요. 인쇄하거나 적어 두세요. 잊으면 언제든 새로 정할 수 있어요.'),
      h('div', { class: 'cards' }, ...pins.map(({ name, pin }) =>
        h('div', { class: 'pin' }, h('strong', {}, name), h('span', {}, `비밀번호 ${pin}`), h('small', {}, `반 코드 ${code}`), h('small', {}, location.host)))),
    ),
    h('div', { class: 'row end no-print' }, button('인쇄하기', () => window.print()), button('다 적었어요', close, { class: 'main' })),
  ], '비밀번호 카드', true);
}
