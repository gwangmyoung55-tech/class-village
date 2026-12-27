import type { Desk } from '../shared/staff';
import { api, type DeskDone } from './api';
import { button, confirmed, h, openDialog, redraw, toast } from './dom';

/** 초대 코드 만들기, 선생님 비밀번호 재설정, 계정 정지 */
export async function operatorPage(into: HTMLElement): Promise<void> {
  const take = ({ desk, password }: DeskDone, login = ''): void => {
    draw(desk);
    if (password) void showPassword(login, password);
  };
  const run = async (action: () => Promise<DeskDone>, login?: string) => {
    try {
      take(await action(), login);
    } catch (e) {
      toast((e as Error).message);
    }
  };

  function draw({ invites, teachers }: Desk): void {
    redraw(into,
      h('h1', {}, '운영자'),
      h('section', {},
        h('div', { class: 'row between' }, h('h2', {}, '초대 코드'),
          button('초대 코드 만들기', () => run(() => api.deskCommand({ do: 'invite' })), { class: 'main', key: 'invite' })),
        h('p', {}, `선생님께 코드와 가입 주소를 알려 주세요. 가입 주소: ${location.origin}/teacher`),
        invites.length === 0 && h('p', { class: 'empty' }, '쓸 수 있는 초대 코드가 없어요.'),
        h('ul', { class: 'list' }, ...invites.map((i) =>
          h('li', {},
            h('strong', { class: 'grow big' }, i.code),
            h('small', {}, `${new Date(i.until).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })}까지 한 번`),
            button('지우기', () => run(() => api.deskCommand({ do: 'dropInvite', id: i.id })), { key: `drop-${i.id}`, 'aria-label': `${i.code} 지우기` }))))),
      h('section', {},
        h('h2', {}, `선생님 ${teachers.length}명`),
        teachers.length === 0 && h('p', { class: 'empty' }, '아직 가입한 선생님이 없어요.'),
        h('ul', { class: 'list' }, ...teachers.map((t) =>
          h('li', {},
            h('strong', { class: 'grow' }, t.login, t.stopped && h('span', { class: 'lock' }, ' 정지됨')),
            h('small', {}, `반 ${t.classes}개`),
            button('비밀번호 새로', async () => {
              if (await confirmed(`${t.login} 선생님의 비밀번호를 새로 정할까요?`, '지금 비밀번호는 쓸 수 없게 되고 로그인이 끊겨요.', '새로 정하기'))
                await run(() => api.deskCommand({ do: 'reset', id: t.id }), t.login);
            }, { key: `reset-${t.id}`, 'aria-label': `${t.login} 비밀번호 새로 정하기` }),
            t.stopped
              ? button('정지 풀기', () => run(() => api.deskCommand({ do: 'resume', id: t.id })), { key: `stop-${t.id}`, 'aria-label': `${t.login} 정지 풀기` })
              : button('정지', async () => {
                  if (await confirmed(`${t.login} 선생님의 계정을 정지할까요?`, '로그인할 수 없게 돼요. 반과 자료는 그대로 남고, 언제든 풀 수 있어요.', '계정 정지'))
                    await run(() => api.deskCommand({ do: 'stop', id: t.id }));
                }, { key: `stop-${t.id}`, 'aria-label': `${t.login} 정지` }))))),
    );
  }
  // 다른 창에 다녀온 사이 선생님이 가입했을 수 있다
  const again = () => {
    if (!into.isConnected) return document.removeEventListener('visibilitychange', again);
    if (!document.hidden && !document.querySelector('dialog')) void run(api.desk);
  };
  document.addEventListener('visibilitychange', again);
  redraw(into, h('p', {}, '불러오고 있어요.'));
  await run(api.desk);
}

const showPassword = (login: string, password: string) =>
  openDialog((close) => [
    h('h2', {}, '새 비밀번호'),
    h('p', {}, `${login} 선생님께 알려 주세요. 이 비밀번호는 지금만 볼 수 있어요.`),
    h('p', { class: 'big' }, h('strong', {}, password)),
    h('div', { class: 'row end' }, button('다 적었어요', close, { class: 'main' })),
  ], '새 비밀번호', true);
