import type { Me, MyClass } from '../shared/staff';
import { PASSWORD_LENGTH } from '../shared/staff';
import { api, signedIn, whenSignedOut } from './api';
import { classPage } from './classPage';
import { askText, button, field, h, openDialog, redraw, toast } from './dom';
import { operatorPage } from './operator';
import './staff.css';

const app = document.getElementById('app')!;
const isOperator = location.pathname === '/operator';
if (isOperator) document.title = '우리 반 마을 운영자';
let leave = () => {};

/** 화면을 바꾸기 전에 앞 화면의 일을 멈춘다. */
function page(...header: HTMLElement[]): HTMLElement {
  leave();
  leave = () => {};
  for (const d of document.querySelectorAll('dialog')) d.close();
  const main = h('main', {});
  app.replaceChildren(...header, main);
  return main;
}

const header = (name: string, ...more: HTMLElement[]) =>
  h('header', {}, h('strong', {}, '우리 반 마을'), h('span', { class: 'grow' }, name), ...more, button('로그아웃', async () => {
    await api.logout();
    signIn();
  }));

/** 답을 기다리는 동안 두 번 눌리지 않게 하고, 안 되면 까닭을 보여 준다. */
function form(title: string, help: string, fields: HTMLElement[], submit: string, action: () => Promise<void>, ...after: HTMLElement[]): HTMLElement {
  const error = h('p', { class: 'error', role: 'alert' });
  const go = h('button', { class: 'main' }, submit);
  const onsubmit = async (e: Event) => {
    e.preventDefault();
    go.disabled = true;
    error.textContent = '';
    try {
      await action();
    } catch (e) {
      error.textContent = (e as Error).message;
    }
    go.disabled = false;
  };
  return h('section', { class: 'narrow' }, h('h1', {}, title), h('p', {}, help), h('form', { onsubmit }, ...fields, error, go), ...after);
}

const password = (autocomplete: string) => h('input', { type: 'password', autocomplete, required: true, maxlength: PASSWORD_LENGTH.max });

function signIn(message?: string): void {
  if (message) toast(message);
  const main = page();
  const pass = password('current-password');
  if (isOperator) {
    main.append(form('운영자 로그인', '운영자 비밀번호를 적어 주세요.', [field('비밀번호', pass)], '들어가기', async () => {
      await api.operate(pass.value.trim());
      await home();
    }));
    pass.focus();
    return;
  }
  const login = h('input', { type: 'text', autocomplete: 'username', required: true, maxlength: 20, autocapitalize: 'none', spellcheck: 'false' });
  main.append(form('선생님 로그인', '아이들이 들어가는 화면은 첫 화면에 따로 있어요.', [field('아이디', login), field('비밀번호', pass)], '들어가기',
    async () => {
      await api.login(login.value, pass.value);
      await home();
    },
    h('p', {}, '초대 코드를 받으셨나요? ', button('가입하기', join)),
    h('small', {}, '비밀번호를 잊으셨다면 운영자에게 새로 정해 달라고 하세요.')));
  login.focus();
}

function join(): void {
  const main = page();
  const invite = h('input', { type: 'text', required: true, maxlength: 12, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
  const login = h('input', { type: 'text', autocomplete: 'username', required: true, maxlength: 20, autocapitalize: 'none', spellcheck: 'false' });
  const pass = password('new-password');
  const again = password('new-password');
  main.append(form('선생님 가입', '운영자에게 받은 초대 코드가 있어야 해요. 이메일은 받지 않아요.', [
    field('초대 코드', invite),
    field('아이디', login, '2~20글자. 한글, 영어, 숫자, -, _를 쓸 수 있어요.'),
    field('비밀번호', pass, `${PASSWORD_LENGTH.min}글자 이상. 아이들이 짐작할 수 없는 것으로 정해 주세요.`),
    field('비밀번호 한 번 더', again),
  ], '가입하기', async () => {
    if (!/^[a-z0-9가-힣_-]{2,20}$/.test(login.value.trim().toLowerCase())) throw new Error('아이디는 2~20글자의 한글, 영어, 숫자, -, _로 정해 주세요.');
    if (pass.value.length < PASSWORD_LENGTH.min) throw new Error(`비밀번호는 ${PASSWORD_LENGTH.min}글자 이상이어야 해요.`);
    if (pass.value !== again.value) throw new Error('두 비밀번호가 서로 달라요.');
    await api.join(invite.value, login.value, pass.value);
    await home();
  }, button('로그인으로 돌아가기', () => signIn())));
  invite.focus();
}

async function home(): Promise<void> {
  const me: Me = await api.me();
  if (me.role === 'operator') {
    if (!isOperator) return void (await api.logout(), signIn('선생님 계정으로 로그인해 주세요.'));
    return operatorPage(page(header('운영자')));
  }
  if (isOperator) return void (await api.logout(), signIn('운영자 비밀번호로 로그인해 주세요.'));
  classes(me.login, me.classes);
}

function classes(login: string, list: MyClass[]): void {
  const head = () => header(`${login} 선생님`, button('비밀번호 바꾸기', changePassword));
  const main = page(head());
  const open = (code: string) => {
    const into = page(head());
    leave = classPage(into, code, () => void start());
  };
  redraw(main,
    h('div', { class: 'row between' }, h('h1', {}, '우리 반'),
      button('새 반 만들기', async () => {
        const name = await askText('새 반 만들기', '반 이름 (10글자까지)', '', 10, '반 만들기');
        if (!name) return;
        try {
          open((await api.makeClass(name)).code);
        } catch (e) {
          toast((e as Error).message);
        }
      }, { class: 'main' })),
    list.length === 0 ? h('p', { class: 'empty' }, '아직 반이 없어요. 새 반을 만들어 보세요.') : null,
    h('ul', { class: 'list classes' }, ...list.map((c) =>
      h('li', {}, h('strong', { class: 'grow' }, c.name), h('small', {}, `반 코드 ${c.code}`), button('들어가기', () => open(c.code), { 'aria-label': `${c.name} 들어가기` })))));
}

function changePassword(): Promise<void> {
  return openDialog((close) => {
    const old = password('current-password');
    const next = password('new-password');
    const again = password('new-password');
    return [
      form('비밀번호 바꾸기', '다른 곳에서 한 로그인은 모두 끊겨요.', [
        field('지금 비밀번호', old), field('새 비밀번호', next, `${PASSWORD_LENGTH.min}글자 이상`), field('새 비밀번호 한 번 더', again),
      ], '바꾸기', async () => {
        if (next.value.length < PASSWORD_LENGTH.min) throw new Error(`비밀번호는 ${PASSWORD_LENGTH.min}글자 이상이어야 해요.`);
        if (next.value !== again.value) throw new Error('두 비밀번호가 서로 달라요.');
        await api.changePassword(old.value, next.value);
        close();
        toast('비밀번호를 바꿨어요.');
      }, button('그만두기', close)),
    ];
  }, '비밀번호 바꾸기');
}

async function start(): Promise<void> {
  if (!signedIn()) return signIn();
  try {
    await home();
  } catch (e) {
    if (!signedIn()) return;
    const main = page();
    main.append(h('section', { class: 'narrow' }, h('p', {}, (e as Error).message), button('다시 하기', () => void start(), { class: 'main' })));
  }
}

whenSignedOut(() => signIn('로그인이 끝났어요. 다시 로그인해 주세요.'));
void start();
