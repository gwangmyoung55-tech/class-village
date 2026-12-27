import { writeMath } from '../client/mathText';
import { KEYS, makeBasic, unitOf } from '../server/quiz/basic';
import { makeDice } from '../server/quiz/problem';
import { UNITS } from '../shared/units';
import { button, field, h, openDialog } from './dom';

const dice = makeDice(Math.random);

/** 아이들에게 내기 전에 기본 문제를 종류마다 하나씩 보여 준다. */
export function browseBasics(): Promise<void> {
  return openDialog((close) => {
    const list = h('ol', { class: 'basics' });
    const unit = h('select', {}, ...UNITS.map((u) => h('option', { value: u.id }, `${u.semester}학기 ${u.name}`)));
    const math = (label: string, text: string) => {
      const p = h('p', { class: 'math-text' });
      writeMath(p, label + text);
      return p;
    };
    const show = () =>
      list.replaceChildren(...KEYS.filter((k) => unitOf(k).id === unit.value).map((key) => {
        const { text, choices, answer, suffix = '', hint, solution } = makeBasic(dice, { key }).problem;
        return h('li', {}, math('', text), choices ? math('보기: ', choices.join(', ')) : null,
          math('정답: ', (choices || !answer.includes('/') ? answer : `{${answer}}`) + suffix), math('힌트: ', hint), math('풀이: ', solution));
      }));
    unit.onchange = show;
    show();
    return [
      h('h2', {}, '기본 문제 훑어보기'),
      h('p', {}, '문제 종류마다 하나씩 보여요. 아이들에게는 숫자가 바뀌어 나와요.'),
      field('단원', unit),
      list,
      h('div', { class: 'row end' }, button('다른 숫자로 보기', show), button('닫기', close, { class: 'main' })),
    ];
  }, '기본 문제 훑어보기');
}
