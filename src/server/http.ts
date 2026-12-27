import type { ClassObject } from './classObject';
import type { StaffObject } from './staffObject';

export type Env = {
  CLASSES: DurableObjectNamespace<ClassObject>;
  STAFF: DurableObjectNamespace<StaffObject>;
  /** '1'이면 시험용 반 만들기를 켠다. 인터넷에 올리는 서버에는 두지 않는다. */
  DEV_TOOLS?: string;
  /** 인터넷 서버에 반을 만드는 동안에만 잠깐 두는 비밀 열쇠 */
  CLASS_KEY?: string;
  /** 운영자 비밀번호. npm run operator가 넣는다. 없으면 운영자 화면에 들어갈 수 없다. */
  OPERATOR_PASSWORD?: string;
  LIMIT: RateLimit;
  /** 선생님·운영자 로그인과 가입 */
  LOGIN_LIMIT: RateLimit;
};

const MAX_BODY = 65_536;

export const staffOf = (env: Env) => env.STAFF.get(env.STAFF.idFromName('staff'));

export function fail(status: number, error: string): Response {
  return Response.json({ error }, { status });
}

export async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > MAX_BODY) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
