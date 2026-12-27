import { writeMath } from '../client/mathText';
import { MAX_STUDENTS } from '../shared/constants';
import { EXTEND_MINUTES, OPEN_MINUTES, type ClassCommand, type ClassView, type Results } from '../shared/staff';
import { api, ApiError } from './api';
import { askText, button, confirmed, field, h, redraw, toast } from './dom';
import { housePicture } from './housePicture';
import { showPins } from './pins';
import { problemsTab, type QuizDraft } from './problems';

/** 반에 일을 시키고 화면을 새로 그린다. 됐으면 true. onError를 주면 안 된 까닭을 그쪽에서 알린다. */
export type Run = (c: ClassCommand, onError?: (code: string, message: string) => void) => Promise<boolean>;

const TABS = [['village', '마을'], ['students', '학생'], ['problems', '문제'], ['results', '결과'], ['settings', '반 설정']] as const;
type Tab = (typeof TABS)[number][0];
const REFRESH_MS = 10_000;

/** 반 하나를 돌보는 화면. 떠날 때 부를 함수를 돌려준다. */
export function classPage(into: HTMLElement, startCode: string, back: () => void): () => void {
  let code = startCode;
  let view: ClassView;
  let closesAt: number | null = null;
  let tab: Tab = 'village';
  let chosenMinutes = 40;
  let turned = false;
  /** 아직 저장하지 않은 것. 다른 일을 하느라 새로 그려도 남는다 */
  let typedNames = '';
  const draft: QuizDraft = {};
  /** 답을 기다리는 명령. 두 번 눌러도 한 번만 보낸다 */
  const pending = new Set<string>();
  let all = false;
  let results: Results | undefined;
  let resultsError = '';
  let resultsAsked = 0;
  let gone = false;
  /** 나중에 보낸 요청의 답을 앞선 답이 덮지 않게 한다 */
  let asked = 0;

  const left = () => (closesAt === null ? null : Math.max(0, closesAt - Date.now()));
  const take = (next: ClassView) => {
    view = next;
    closesAt = next.closesIn === null ? null : Date.now() + next.closesIn;
  };

  const run: Run = async (c, onError) => {
    const what = JSON.stringify(c);
    if (pending.has(what)) return false;
    pending.add(what);
    const n = ++asked;
    try {
      const done = await api.command(code, c);
      if (n === asked) take(done.view);
      draw();
      if (done.pins) await showPins(done.pins, code);
      return true;
    } catch (e) {
      const { message } = e as Error;
      if (onError) onError(e instanceof ApiError ? e.code : '', message);
      else toast(message);
      return false;
    } finally {
      pending.delete(what);
    }
  };

  async function refresh(quiet = false): Promise<void> {
    if (pending.size) return;
    const n = ++asked;
    try {
      const done = await api.view(code);
      if (gone || n !== asked) return;
      take(done.view);
      draw();
    } catch (e) {
      if (gone || quiet) return;
      toast((e as Error).message);
      if (e instanceof ApiError && e.code === 'none') back();
    }
  }

  async function loadResults(): Promise<void> {
    const n = ++resultsAsked;
    results = undefined;
    resultsError = '';
    draw();
    try {
      const got = await api.results(code, all);
      if (n === resultsAsked) results = got;
    } catch (e) {
      if (n === resultsAsked) resultsError = (e as Error).message;
    }
    if (tab === 'results') draw();
  }

  function draw(): void {
    if (gone || !view) return;
    const body = { village: villageTab, students: studentsTab, problems: () => problemsTab(view, run, draft), results: resultsTab, settings: settingsTab }[tab]();
    redraw(into,
      h('div', { class: 'row between' },
        h('div', { class: 'row' }, button('← 반 목록', back, { key: 'back' }), h('h1', {}, view.name)),
        h('p', { class: 'code' }, '반 코드 ', h('strong', {}, code))),
      h('nav', { 'aria-label': '반 메뉴' }, ...TABS.map(([id, name]) =>
        button(name, () => {
          tab = id;
          if (id === 'results') void loadResults();
          else draw();
        }, { key: `tab-${id}`, 'aria-current': id === tab ? 'page' : undefined }))),
      ...body);
  }

  function villageTab(): HTMLElement[] {
    const ms = left();
    const online = view.students.filter((s) => s.online).length;
    const minutes = h('input', { type: 'number', min: OPEN_MINUTES.min, max: OPEN_MINUTES.max, value: chosenMinutes, required: true, key: 'minutes' });
    // 새로 그려도 적은 시간이 남게 한다
    minutes.oninput = () => (chosenMinutes = minutes.valueAsNumber || chosenMinutes);
    const open = (n: number) => run({ do: 'open', minutes: n });
    const status = ms === null || ms === 0
      ? h('section', { class: 'status' },
          h('h2', {}, '마을이 닫혀 있어요'),
          view.students.length === 0
            ? h('p', {}, '먼저 학생 메뉴에서 별명을 넣어 주세요.')
            : h('form', { class: 'row', onsubmit: (e: Event) => { e.preventDefault(); void open(minutes.valueAsNumber); } },
                h('label', { class: 'row' }, minutes, '분 동안'),
                h('button', { class: 'main', key: 'open' }, '마을 열기')),
          h('small', {}, '5분 전과 1분 전에 아이들에게 알리고, 시간이 되면 저절로 닫혀요.'))
      : h('section', { class: 'status open' },
          h('h2', {}, '마을이 열려 있어요 · ', h('span', { id: 'left' }, remaining(ms))),
          h('p', {}, `지금 ${online}명이 들어와 있어요.`),
          h('div', { class: 'row' },
            button(`${EXTEND_MINUTES}분 더`, () => run({ do: 'extend' }), { class: 'main', key: 'extend' }),
            button('지금 닫기', async () => {
              if (await confirmed('마을을 닫을까요?', '들어와 있는 아이들이 모두 나가요. 지은 것은 저장돼요.', '마을 닫기')) await run({ do: 'close' });
            }, { key: 'close' })));
    const { given, need } = view.bridge;
    return [
      status,
      h('section', {},
        h('h2', {}, '함께 짓는 다리'),
        h('p', {}, need === 0 ? '학생을 넣으면 필요한 블록 수가 정해져요.' : given >= need ? '다리를 완성했어요!' : `블록 ${given} / ${need}개를 모았어요.`)),
      h('section', {},
        h('div', { class: 'row between' }, h('h2', {}, '집'),
          button(turned ? '앞에서 보기' : '뒤에서 보기', () => ((turned = !turned), draw()), { key: 'turn' })),
        view.students.length === 0 && h('p', { class: 'empty' }, '아직 학생이 없어요.'),
        h('div', { class: 'houses' }, ...view.students.map((s) =>
          h('article', {},
            housePicture(s.house, turned, `${s.name}의 집`),
            h('strong', {}, s.name, s.online && h('span', { class: 'on' }, ' 접속 중'), s.locked && h('span', { class: 'lock' }, ' 잠김')),
            h('div', { class: 'row' },
              button('되돌리기', async () => {
                if (await confirmed(`${s.name}의 집을 되돌릴까요?`, '마지막으로 마을을 열었을 때의 모습으로 돌아가요. 그 뒤에 지은 것은 사라지고 블록은 돌려줘요.', '집 되돌리기'))
                  if (await run({ do: 'restorePlot', id: s.id })) toast(`${s.name}의 집을 되돌렸어요.`);
              }, { key: `restore-${s.id}`, 'aria-label': `${s.name}의 집 되돌리기` }),
              button(s.locked ? '잠금 풀기' : '잠그기', () => run({ do: 'lockPlot', id: s.id, locked: !s.locked }), {
                key: `lock-${s.id}`, 'aria-label': `${s.name}의 집터 ${s.locked ? '잠금 풀기' : '잠그기'}`,
              })))))),
    ] as HTMLElement[];
  }

  function studentsTab(): HTMLElement[] {
    const free = MAX_STUDENTS - view.students.length;
    const names = h('textarea', { rows: 6, placeholder: '하람\n도윤\n별똥별', key: 'names', value: typedNames });
    names.oninput = () => (typedNames = names.value);
    const add = async (e: Event) => {
      e.preventDefault();
      const list = names.value.split('\n').map((n) => n.trim().normalize('NFC')).filter(Boolean);
      if (!list.length) return toast('별명을 적어 주세요.');
      const long = list.find((n) => n.length > 10);
      if (long) return toast(`'${long}'이 너무 길어요. 10글자까지 쓸 수 있어요.`);
      const seen = new Set(view.students.map((s) => s.name));
      const twice = list.find((n) => seen.has(n) || !seen.add(n));
      if (twice) return toast(`'${twice}'이 두 번 있어요. 별명은 서로 달라야 해요.`);
      if (list.length > free) return toast(`지금은 ${free}명까지 더 넣을 수 있어요.`);
      const typed = names.value;
      // 새로 그리기 전에 비워야 넣은 별명이 다시 나오지 않는다
      typedNames = '';
      if (!(await run({ do: 'addStudents', names: list }))) names.value = typedNames = typed;
    };
    return [
      h('section', {},
        h('h2', {}, `학생 ${view.students.length}명`),
        h('ul', { class: 'list' }, ...view.students.map((s) =>
          h('li', {},
            h('strong', { class: 'grow' }, s.name),
            button('별명 바꾸기', async () => {
              const name = await askText(`${s.name}의 별명 바꾸기`, '새 별명', s.name, 10);
              if (name) await run({ do: 'renameStudent', id: s.id, name: name.normalize('NFC') });
            }, { key: `rename-${s.id}`, 'aria-label': `${s.name}의 별명 바꾸기` }),
            button('비밀번호 새로', async () => {
              if (await confirmed(`${s.name}의 비밀번호를 새로 정할까요?`, '지금 비밀번호는 쓸 수 없게 되고, 들어와 있으면 나가게 돼요.', '새로 정하기')) await run({ do: 'resetPin', id: s.id });
            }, { key: `pin-${s.id}`, 'aria-label': `${s.name}의 비밀번호 새로 정하기` }),
            button('내보내기', async () => {
              if (await confirmed(`${s.name}을(를) 반에서 내보낼까요?`, '이 아이의 집, 재료, 풀이 기록이 모두 지워지고 되돌릴 수 없어요.', '반에서 내보내기')) await run({ do: 'removeStudent', id: s.id });
            }, { key: `remove-${s.id}`, 'aria-label': `${s.name} 내보내기` }))))),
      h('section', {},
        h('h2', {}, '학생 넣기'),
        free === 0
          ? h('p', {}, `한 반은 ${MAX_STUDENTS}명까지예요.`)
          : h('form', { onsubmit: add },
              field('별명 (한 줄에 하나씩)', names, `10글자까지, ${free}명 더 넣을 수 있어요. 아이의 실제 이름은 쓰지 마세요. 비밀번호는 저절로 정해져요.`),
              h('button', { class: 'main', key: 'add' }, '학생 넣기'))),
    ];
  }

  function resultsTab(): HTMLElement[] {
    const pick = (value: boolean, name: string) =>
      button(name, () => ((all = value), void loadResults()), { key: `all-${value}`, 'aria-pressed': all === value });
    const choose = h('div', { class: 'row' }, pick(false, '마지막으로 연 뒤'), pick(true, '처음부터 모두'), button('새로 보기', loadResults, { key: 'again' }));
    if (!results) return [h('section', {}, choose, h('p', {}, resultsError || '결과를 불러오고 있어요.'))];
    const example = (text: string) => {
      const td = h('td', { class: 'math-text' });
      writeMath(td, text);
      return td;
    };
    return [
      h('section', {}, choose, h('small', {}, '선생님만 볼 수 있어요. 아이들 화면에는 나오지 않아요.')),
      h('section', {},
        h('h2', {}, '자주 틀린 문제'),
        results.missed.length === 0
          ? h('p', { class: 'empty' }, '아직 틀린 문제가 없어요.')
          : h('table', {},
              h('thead', {}, h('tr', {}, ...['단원', '문제 (기본 문제는 비슷한 예시)', '푼 횟수', '틀린 횟수'].map((t) => h('th', { scope: 'col' }, t)))),
              h('tbody', {}, ...results.missed.map((m) =>
                h('tr', {}, h('td', {}, m.unit), example(m.example), h('td', {}, String(m.tried)), h('td', {}, String(m.wrongs))))))),
      h('section', {},
        h('h2', {}, '학생별 푼 문제'),
        h('table', {},
          h('thead', {}, h('tr', {}, ...['별명', '맞힌 문제', '두 번 틀린 문제'].map((t) => h('th', { scope: 'col' }, t)))),
          h('tbody', {}, ...results.students.map((s) =>
            h('tr', {}, h('th', { scope: 'row' }, s.name), h('td', {}, String(s.solved)), h('td', {}, String(s.failed))))))),
    ];
  }

  function settingsTab(): HTMLElement[] {
    return [
      h('section', {}, h('h2', {}, '반 이름'),
        button('반 이름 바꾸기', async () => {
          const name = await askText('반 이름 바꾸기', '새 이름', view.name, 10);
          if (name) await run({ do: 'rename', name });
        }, { key: 'rename' })),
      h('section', {}, h('h2', {}, '반 코드'),
        h('p', {}, '코드가 다른 사람에게 알려졌다면 새로 바꾸세요. 옛 코드로는 들어올 수 없게 돼요.'),
        button('반 코드 새로 바꾸기', async () => {
          if (!(await confirmed('반 코드를 새로 바꿀까요?', '아이들에게 새 코드를 알려 줘야 해요. 지금 들어와 있는 아이는 나갔다가 새 코드로 들어와야 할 수 있어요.', '코드 바꾸기'))) return;
          try {
            code = (await api.newCode(code)).code;
            draw();
            toast(`새 반 코드는 ${code}예요.`);
          } catch (e) {
            toast((e as Error).message);
          }
        }, { key: 'code' })),
      h('section', {}, h('h2', {}, '반 지우기'),
        h('p', {}, '학생, 집, 문제, 풀이 기록이 모두 지워지고 되돌릴 수 없어요.'),
        button('반 지우기', async () => {
          if (!(await confirmed(`${view.name}을(를) 지울까요?`, '학생, 집, 문제, 풀이 기록이 모두 지워지고 되돌릴 수 없어요.', '모두 지우기'))) return;
          try {
            await api.deleteClass(code);
            back();
            toast('반을 지웠어요.');
          } catch (e) {
            toast((e as Error).message);
          }
        }, { class: 'danger', key: 'delete' })),
    ];
  }

  const tick = setInterval(() => {
    const box = document.getElementById('left');
    const ms = left();
    if (box && ms !== null) box.textContent = remaining(ms);
    if (box && ms === 0) void refresh(true);
  }, 1000);
  // 적고 있는 동안에는 새로 그리지 않는다
  const poll = setInterval(() => {
    const busy = document.querySelector('dialog') || document.activeElement?.matches('input, textarea');
    if (tab === 'village' && !document.hidden && !busy) void refresh(true);
  }, REFRESH_MS);
  redraw(into, h('p', {}, '반을 불러오고 있어요.'));
  void refresh();
  return () => {
    gone = true;
    clearInterval(tick);
    clearInterval(poll);
  };
}

function remaining(ms: number): string {
  const s = Math.ceil(ms / 1000);
  return s >= 60 ? `${Math.floor(s / 60)}분 ${s % 60}초 남음` : `${s}초 남음`;
}
