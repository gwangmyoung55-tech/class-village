import { HAIRS, SHIRTS } from '../shared/looks';
import type { Look } from '../shared/protocol';

export type Session = { code: string; token: string };
type ClassInfo = { name: string; open: boolean; students: string[] };

const HAIR_NAMES = ['갈색', '검정', '밤색', '금색'];
const SHIRT_NAMES = ['파랑', '빨강', '초록', '주황', '보라', '청록', '분홍'];
const DEVICE = 'village-device';
const BUSY = '지금 접속이 너무 많아요. 1분 뒤에 다시 해 주세요.';
const OFFLINE = '인터넷 연결을 확인하고 다시 해 주세요.';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** 반 코드 → 별명 → 비밀번호. 들어가게 되면 onEnter를 부른다. */
export class Login {
  private code = '';
  private name = '';
  private info?: ClassInfo;

  constructor(
    private readonly show: (screen: 'code' | 'names' | 'pin' | 'closed') => void,
    private readonly onEnter: (session: Session) => void,
  ) {
    submit('code-form', () => this.findClass());
    submit('pin-form', () => this.enter());
    el('names-back').onclick = () => this.start();
    el('pin-back').onclick = () => this.chooseName(this.info!);
    el('name-list').onkeydown = moveBetweenButtons;
    swatches('hair', HAIRS, HAIR_NAMES);
    swatches('shirt', SHIRTS, SHIRT_NAMES);
  }

  start(): void {
    this.show('code');
    el('code-error').textContent = '';
    el<HTMLInputElement>('code-input').select();
  }

  private async findClass(): Promise<void> {
    const code = el<HTMLInputElement>('code-input').value.trim().toUpperCase();
    const error = el('code-error');
    error.textContent = '';
    if (/[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(code)) {
      error.textContent = '한/영 키를 눌러 영어로 바꾼 뒤 다시 써 주세요.';
      return;
    }
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      error.textContent = '반 코드는 글자와 숫자 6자리예요.';
      return;
    }
    let info: ClassInfo;
    try {
      const r = await fetch(`/api/class/${code}`);
      if (r.status === 404) {
        error.textContent = '반 코드를 다시 확인해 주세요.';
        return;
      }
      if (r.status === 429) {
        error.textContent = BUSY;
        return;
      }
      if (!r.ok) throw new Error(String(r.status));
      info = await r.json();
    } catch {
      error.textContent = OFFLINE;
      return;
    }
    this.code = code;
    if (!info.open) return this.show('closed');
    this.chooseName(info);
  }

  private chooseName(info: ClassInfo): void {
    this.info = info;
    el('class-name').textContent = info.name;
    el('name-list').replaceChildren(
      ...info.students.map((name) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = name;
        b.onclick = () => this.askPin(name);
        return b;
      }),
    );
    this.show('names');
    el('name-list').querySelector('button')?.focus();
  }

  private askPin(name: string): void {
    this.name = name;
    el('pin-name').textContent = name;
    el('pin-error').textContent = '';
    el<HTMLFormElement>('pin-form').reset();
    this.show('pin');
    el('pin-input').focus();
  }

  private async enter(): Promise<void> {
    const input = el<HTMLInputElement>('pin-input');
    const error = el('pin-error');
    error.textContent = '';
    if (!/^\d{4}$/.test(input.value)) {
      error.textContent = '비밀번호는 숫자 4자리예요.';
      return;
    }
    try {
      const r = await fetch(`/api/class/${this.code}/enter`, {
        method: 'POST',
        body: JSON.stringify({ name: this.name, pin: input.value, look: chosenLook(), device: deviceId() }),
      });
      if (r.ok) return this.onEnter({ code: this.code, token: (await r.json()).token });
      if (r.status === 403) return this.show('closed');
      if (r.status === 429) {
        error.textContent = BUSY;
        return;
      }
      if (r.status !== 401 && r.status !== 423) throw new Error(String(r.status));
      error.textContent =
        r.status === 401 ? '비밀번호가 맞지 않아요.' : '비밀번호를 여러 번 틀렸어요. 5분 뒤에 다시 해 주세요.';
      input.select();
    } catch {
      error.textContent = OFFLINE;
    }
  }
}

function submit(form: string, action: () => Promise<void>): void {
  let busy = false;
  el(form).onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    busy = true;
    await action().finally(() => (busy = false));
  };
}

/** 전에 이 기기로 들어온 적이 있는지 서버가 알아보게 하는 난수. 학생 정보는 담지 않는다. */
function deviceId(): string {
  let id = localStorage.getItem(DEVICE);
  if (!id) {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    id = btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
    localStorage.setItem(DEVICE, id);
  }
  return id;
}

/** 하나라도 고르지 않았으면 지난번 모습을 그대로 둔다. */
function chosenLook(): Look | undefined {
  const value = (name: string) =>
    document.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value;
  const [hair, shirt] = [value('hair'), value('shirt')];
  return hair && shirt ? { hair: Number(hair), shirt: Number(shirt) } : undefined;
}

function swatches(name: 'hair' | 'shirt', colors: number[], labels: string[]): void {
  el(`${name}-colors`).append(
    ...colors.map((color, i) => {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = name;
      input.value = String(i);
      input.setAttribute('aria-label', labels[i]);
      const chip = document.createElement('span');
      chip.style.background = `#${color.toString(16).padStart(6, '0')}`;
      label.title = labels[i];
      label.append(input, chip);
      return label;
    }),
  );
}

function moveBetweenButtons(e: KeyboardEvent): void {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.code];
  if (!step) return;
  e.preventDefault();
  const buttons = [...(e.currentTarget as HTMLElement).querySelectorAll('button')];
  const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
  buttons[(at + step + buttons.length) % buttons.length].focus();
}
