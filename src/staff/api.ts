import type { ClassCommand, CommandDone, Desk, DeskCommand, Me, Results } from '../shared/staff';

const TOKEN = 'village-staff';
const DEVICE = 'village-staff-device';

const MESSAGES: Record<string, string> = {
  offline: '인터넷에 연결할 수 없어요. 잠시 뒤에 다시 해 주세요.',
  busy: '요청이 너무 많아요. 1분 뒤에 다시 해 주세요.',
  invite: '초대 코드가 맞지 않거나 이미 쓴 코드예요.',
  taken: '이미 있는 아이디예요. 다른 아이디를 정해 주세요.',
  wrong: '아이디나 비밀번호가 맞지 않아요.',
  locked: '비밀번호를 여러 번 틀려서 잠겼어요. 5분 뒤에 다시 해 주세요.',
  stopped: '정지된 계정이에요. 운영자에게 물어봐 주세요.',
  full: '더 넣을 자리가 없어요.',
  name: '이미 있는 별명이에요.',
  missing: '다른 창에서 이미 지웠어요. 새로고침해 주세요.',
  closed: '마을이 이미 닫혔어요.',
  none: '없는 반이에요. 반 목록에서 다시 골라 주세요.',
  bad: '적은 내용을 다시 확인해 주세요.',
};

export class ApiError extends Error {
  constructor(readonly code: string) {
    super(MESSAGES[code] ?? '일이 잘 안 됐어요. 잠시 뒤에 다시 해 주세요.');
  }
}

let onSignedOut = () => {};
/** 로그인이 끊겼을 때 할 일 */
export const whenSignedOut = (action: () => void) => (onSignedOut = action);
export const signedIn = () => sessionStorage.getItem(TOKEN) !== null;

async function call<T>(path: string, body?: object): Promise<T> {
  const token = sessionStorage.getItem(TOKEN);
  let r: Response;
  try {
    r = await fetch(`/api/staff/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: token ? { authorization: `Bearer ${token}` } : {},
      ...(body && { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError('offline');
  }
  if (r.status === 204) return undefined as T;
  const json = (await r.json().catch(() => ({ error: 'server' }))) as T & { error?: string };
  if (r.ok) return json;
  if (json.error === 'login') {
    sessionStorage.removeItem(TOKEN);
    onSignedOut();
  }
  throw new ApiError(json.error ?? 'server');
}

/** 이 기기에서 전에 로그인했는지 서버가 알아보는 난수. 아이들이 일부러 틀려도 이 기기는 잠기지 않는다. */
function device(): string {
  let id = localStorage.getItem(DEVICE);
  if (!id) {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    id = btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
    localStorage.setItem(DEVICE, id);
  }
  return id;
}

async function enter(path: string, body: object): Promise<void> {
  const { token } = await call<{ token: string }>(path, { ...body, device: device() });
  sessionStorage.setItem(TOKEN, token);
}

type Done = Exclude<CommandDone, { error: unknown }>;
export type DeskDone = { desk: Desk; password?: string };

export const api = {
  join: (invite: string, login: string, password: string) => enter('join', { invite, login, password }),
  login: (login: string, password: string) => enter('login', { login, password }),
  operate: (password: string) => enter('operate', { password }),
  async logout(): Promise<void> {
    await call('logout', {}).catch(() => {});
    sessionStorage.removeItem(TOKEN);
  },
  me: () => call<Me>('me'),
  changePassword: (old: string, next: string) => call<void>('password', { old, next, device: device() }),
  makeClass: (name: string) => call<{ code: string }>('classes', { name }),
  view: (code: string) => call<Done>(`classes/${code}`),
  command: (code: string, c: ClassCommand) => call<Done>(`classes/${code}`, c),
  results: (code: string, all: boolean) => call<Results>(`classes/${code}/results${all ? '?all=1' : ''}`),
  newCode: (code: string) => call<{ code: string }>(`classes/${code}`, { do: 'newCode' }),
  deleteClass: (code: string) => call<void>(`classes/${code}`, { do: 'delete' }),
  desk: () => call<DeskDone>('desk'),
  deskCommand: (c: DeskCommand) => call<DeskDone>('desk', c),
};
