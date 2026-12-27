import { writeMath } from '../client/mathText';
import { isNumber } from '../server/quiz/grade';
import { UNITS } from '../shared/units';
import { MAX_PROBLEMS, type ClassView, type Problem, type QuizChoice } from '../shared/staff';
import { button, confirmed, field, h, openDialog, toast } from './dom';
import type { Run } from './classPage';
import { browseBasics } from './basics';

/** 고르다 만 문제 설정. 저장하면 비운다. units는 표시한 단원 그대로다 */
export type QuizDraft = { quiz?: QuizChoice };

const SOURCES: [QuizChoice['source'], string, string][] = [
  ['mix', '섞어서', '선생님 문제와 기본 문제가 반반씩 나와요.'],
  ['teacher', '선생님 문제만', '선생님이 넣은 문제만 나와요. 문제가 없으면 기본 문제가 나와요.'],
  ['basic', '기본 문제만', '5학년 수학 기본 문제만 나와요.'],
];

export function problemsTab({ quiz, problems }: ClassView, run: Run, draft: QuizDraft): HTMLElement[] {
  const math = (text: string) => {
    const p = h('p', { class: 'math-text' });
    writeMath(p, text);
    return p;
  };
  return [
    h('section', {}, h('h2', {}, '어떤 문제를 낼까요?'), choiceForm(quiz, run, draft)),
    h('section', {},
      h('div', { class: 'row between' },
        h('h2', {}, `선생님 문제 ${problems.length}개`),
        button('문제 넣기', () => edit(run), { class: 'main', key: 'new-problem', disabled: problems.length >= MAX_PROBLEMS })),
      problems.length === 0 && h('p', { class: 'empty' }, '아직 넣은 문제가 없어요.'),
      h('ul', { class: 'list' }, ...problems.map(({ id, problem }) =>
        h('li', {},
          h('div', { class: 'grow' }, math(problem.text), h('small', {}, `정답 ${problem.answer}${problem.suffix ?? ''}`)),
          button('고치기', () => edit(run, id, problem), { key: `edit-${id}` }),
          button('지우기', async () => {
            if (await confirmed('문제를 지울까요?', '지운 문제는 되돌릴 수 없어요. 아이들의 풀이 기록은 남아요.', '문제 지우기'))
              await run({ do: 'removeProblem', id });
          }, { key: `drop-${id}` })))),
    ),
  ] as HTMLElement[];
}

function choiceForm(saved: QuizChoice, run: Run, draft: QuizDraft): HTMLElement {
  const quiz = draft.quiz ?? saved;
  const all = !draft.quiz && saved.units.length === 0;
  const boxes = UNITS.map((u) => ({ u, input: h('input', { type: 'checkbox', checked: all || quiz.units.includes(u.id) }) }));
  const units = h('fieldset', {},
    h('legend', {}, '기본 문제를 낼 단원'),
    ...[1, 2].map((semester) =>
      h('div', { class: 'units' }, h('strong', {}, `${semester}학기`),
        ...boxes.filter(({ u }) => u.semester === semester).map(({ u, input }) => h('label', {}, input, u.name)))),
  );
  const radios = SOURCES.map(([id, name, help]) => ({
    id,
    row: h('label', { class: 'choice' },
      h('input', { type: 'radio', name: 'source', value: id, checked: id === quiz.source }), h('span', {}, h('strong', {}, name), h('small', {}, help))),
  }));
  const read = (): QuizChoice => ({
    source: radios.find((r) => r.row.querySelector('input')!.checked)!.id,
    units: boxes.filter((b) => b.input.checked).map((b) => b.u.id),
  });
  const onchange = () => {
    draft.quiz = read();
    unsaved.hidden = false;
  };
  const unsaved = h('span', { class: 'lock', hidden: !draft.quiz }, '아직 저장하지 않았어요');
  const submit = async (e: Event) => {
    e.preventDefault();
    const kept = draft.quiz;
    const { source, units: chosen } = read();
    if (!chosen.length) return toast('단원을 하나 이상 골라 주세요.');
    draft.quiz = undefined;
    if (await run({ do: 'setQuiz', quiz: { source, units: chosen.length === UNITS.length ? [] : chosen } }))
      toast('저장했어요. 다음 문제부터 바뀌어요.');
    else draft.quiz = kept;
  };
  return h('form', { onsubmit: submit, onchange }, ...radios.map((r) => r.row), units,
    h('div', { class: 'row' }, h('button', { class: 'main', key: 'save-quiz' }, '저장하기'),
      button('기본 문제 훑어보기', browseBasics, { key: 'browse' }), unsaved));
}

function edit(run: Run, id?: number, old?: Problem): Promise<void> {
  const title = old ? '문제 고치기' : '문제 넣기';
  return openDialog((close) => {
    const area = (value: string, maxlength: number, rows = 2) => h('textarea', { rows, maxlength, value });
    const line = (value: string, maxlength: number) => h('input', { type: 'text', value, maxlength, autocomplete: 'off' });
    const text = area(old?.text ?? '', 300, 3);
    const answer = line(old && !old.choices ? old.answer : '', 40);
    const suffix = line(old?.suffix ?? '', 10);
    const reduced = h('input', { type: 'checkbox', checked: old?.reduced });
    const hint = area(old?.hint ?? '', 300);
    const solution = area(old?.solution ?? '', 500);
    const choices = [0, 1, 2, 3].map((i) => {
      const value = old?.choices?.[i] ?? '';
      return {
        right: h('input', { type: 'radio', name: 'right', 'aria-label': `보기 ${i + 1}이 정답`, checked: value !== '' && value === old?.answer }),
        text: h('input', { type: 'text', value, maxlength: 80, 'aria-label': `보기 ${i + 1}`, autocomplete: 'off' }),
      };
    });
    const pick = h('input', { type: 'checkbox', checked: Boolean(old?.choices) });
    const asText = h('p', { class: 'note' });
    const typed = h('div', {}, field('정답', answer, '분수는 3/4, 대분수는 1 3/4처럼 써요.'), asText, field('답 칸 옆에 보일 단위 (없어도 돼요)', suffix),
      h('label', { class: 'check' }, reduced, '기약분수로 써야 맞아요'));
    const picked = h('fieldset', {}, h('legend', {}, '보기 (2~4개, 정답에 표시)'),
      ...choices.map((c) => h('div', { class: 'row' }, c.right, c.text)));
    const preview = h('p', { class: 'math-text preview' });
    const problem = h('p', { class: 'error', role: 'alert' });
    const update = () => {
      typed.hidden = pick.checked;
      picked.hidden = !pick.checked;
      const word = answer.value.trim();
      asText.hidden = !word || isNumber(word);
      asText.textContent = `아이들이 '${word}'라고 똑같이 써야 맞아요.${/\d/.test(word) ? ' 단위는 정답에서 빼고 아래 칸에 적어 주세요.' : ''}`;
      writeMath(preview, text.value || '문제를 적으면 여기에 보여요.');
    };
    update();

    const read = (): Problem | string => {
      const base = { text: text.value.trim(), hint: hint.value.trim(), solution: solution.value.trim() };
      if (!base.text) return '문제를 적어 주세요.';
      if (!base.hint) return '힌트를 적어 주세요. 한 번 틀리면 보여 줘요.';
      if (!pick.checked) {
        if (!answer.value.trim()) return '정답을 적어 주세요.';
        return { ...base, answer: answer.value.trim(), ...(suffix.value.trim() && { suffix: suffix.value.trim() }), ...(reduced.checked && { reduced: true }) };
      }
      const filled = choices.map((c) => ({ right: c.right.checked, text: c.text.value.trim() })).filter((c) => c.text);
      const right = filled.find((c) => c.right);
      if (filled.length < 2) return '보기를 2개 이상 적어 주세요.';
      if (new Set(filled.map((c) => c.text)).size < filled.length) return '똑같은 보기가 있어요.';
      return right ? { ...base, choices: filled.map((c) => c.text), answer: right.text } : '어느 보기가 정답인지 표시해 주세요.';
    };
    const submit = async (e: Event) => {
      e.preventDefault();
      const made = read();
      problem.textContent = typeof made === 'string' ? made : '';
      if (typeof made === 'string') return;
      const saved = await run({ do: 'saveProblem', ...(id !== undefined && { id }), problem: made }, (code, message) => {
        problem.textContent = code === 'bad' ? '정답을 채점할 수 없어요. 분수의 분모나 기약분수 표시를 다시 확인해 주세요.' : message;
      });
      if (saved) close();
    };
    return [
      h('form', { onsubmit: submit, oninput: update },
        h('h2', {}, title),
        field('문제', text, '분수는 {3/4}, 대분수는 {1 3/4}처럼 묶어 쓰면 분수 모양으로 보여요.'),
        h('div', { class: 'field' }, h('small', {}, '아이들에게 보이는 모습'), preview),
        h('label', { class: 'check' }, pick, '객관식으로 내기'),
        typed, picked,
        field('힌트', hint, '한 번 틀리면 보여 줘요.'),
        field('풀이 (없어도 돼요)', solution, '두 번 틀리면 정답과 함께 보여 줘요.'),
        problem,
        h('div', { class: 'row end' }, button('그만두기', close), h('button', { class: 'main' }, '저장하기'))),
    ];
  }, title);
}
