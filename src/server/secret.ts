import { hashPin } from './pin';

/** 헷갈리는 글자(0 O 1 I L)는 쓰지 않는다 */
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export const randomLetters = (length: number) =>
  Array.from(crypto.getRandomValues(new Uint32Array(length)), (n) => LETTERS[n % LETTERS.length]).join('');

export const randomPin = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 10_000).padStart(4, '0');

/** 비밀번호를 저장할 꼴로 바꾼다. */
export async function seal(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt, pin: await hashPin(password, salt) };
}

/** 로그인한 동안 비밀번호 대신 쓰는 난수. 저장할 때는 sha256으로 바꾼다. */
export const newToken = () => base64Url(crypto.getRandomValues(new Uint8Array(32)));

export async function sha256(text: string): Promise<string> {
  return base64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
}

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
