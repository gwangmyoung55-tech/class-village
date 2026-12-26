type Bytes = Uint8Array<ArrayBuffer>;

/** 비밀번호를 그대로 저장하지 않도록 되돌릴 수 없는 값으로 바꾼다. */
export async function hashPin(pin: string, salt: Bytes): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100_000 }, key, 256);
  return new Uint8Array(bits);
}

/** 어디가 다른지 걸린 시간으로 알 수 없게 끝까지 비교한다. */
export function samePin(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let different = 0;
  for (let i = 0; i < a.length; i++) different |= a[i] ^ b[i];
  return different === 0;
}
