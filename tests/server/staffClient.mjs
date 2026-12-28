// 시험용 선생님과 운영자
import { randomBytes } from 'node:crypto';

export const OPERATOR = 'test-operator-password';
export const device = () => randomBytes(32).toString('base64url');

export async function staff(url, path, body, token) {
  const r = await fetch(`${url}/api/staff/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: token ? { authorization: `Bearer ${token}` } : {},
    ...(body && { body: JSON.stringify(body) }),
  });
  const text = await r.text();
  return { status: r.status, ...(text && JSON.parse(text)) };
}

export async function operator(url, password = OPERATOR) {
  const { token } = await staff(url, 'operate', { password });
  return (path, body) => staff(url, path, body, token);
}

export async function makeInvite(ask) {
  return (await ask('desk', { do: 'invite' })).desk.invites[0].code;
}

/** 가입까지 마친 선생님. ask(path, body)로 요청한다. */
export async function makeTeacher(url, op, login, password = 'teacher-pass-1') {
  const dev = device();
  const { token, error } = await staff(url, 'join', { invite: await makeInvite(op), login, password, device: dev });
  if (!token) throw new Error(`가입 실패 ${error}`);
  const ask = (path, body) => staff(url, path, body, token);
  return Object.assign(ask, { token, device: dev, login, password });
}
