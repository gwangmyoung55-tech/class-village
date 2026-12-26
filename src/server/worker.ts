import { MAX_STUDENTS } from '../shared/constants';
import { isLook } from '../shared/looks';
import type { ClassObject, EnterRequest, NewClass } from './classObject';

export { ClassObject } from './classObject';

type Env = {
  CLASSES: DurableObjectNamespace<ClassObject>;
  /** '1'이면 시험용 반 만들기를 켠다. 인터넷에 올리는 서버에는 두지 않는다. */
  DEV_TOOLS?: string;
};

// 헷갈리는 글자(0 O 1 I L)는 쓰지 않는다
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const MAX_BODY = 4096;
const ENTER_STATUS = { none: 404, closed: 403, wrong: 401, locked: 423 };

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/dev/class' && request.method === 'POST' && env.DEV_TOOLS === '1')
      return createClass(request, env);

    const [, code, action] = /^\/api\/class\/([A-Za-z0-9]{6})(?:\/(enter|leave|live))?$/.exec(pathname) ?? [];
    if (!code) return fail(404, 'none');
    const room = env.CLASSES.get(env.CLASSES.idFromName(code.toUpperCase()));

    if (!action && request.method === 'GET') {
      const info = await room.describe();
      return info ? Response.json(info) : fail(404, 'none');
    }
    if (action === 'enter' && request.method === 'POST') {
      const body = await readJson(request);
      if (!isEnter(body)) return fail(400, 'bad');
      const result = await room.enter({ name: body.name, pin: body.pin, look: body.look, device: body.device });
      return 'error' in result ? fail(ENTER_STATUS[result.error], result.error) : Response.json(result);
    }
    if (action === 'leave' && request.method === 'POST') {
      const { token } = ((await readJson(request)) ?? {}) as { token?: unknown };
      if (!isSecret(token)) return fail(400, 'bad');
      await room.leave(token);
      return new Response(null, { status: 204 });
    }
    if (action === 'live' && request.headers.get('Upgrade') === 'websocket') return room.fetch(request);
    return fail(405, 'bad');
  },
} satisfies ExportedHandler<Env>;

async function createClass(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  if (!isNewClass(body)) return fail(400, 'bad');
  for (;;) {
    const code = Array.from(crypto.getRandomValues(new Uint32Array(6)), (n) => LETTERS[n % LETTERS.length]).join('');
    if (await env.CLASSES.get(env.CLASSES.idFromName(code)).create(body)) return Response.json({ code });
  }
}

function fail(status: number, error: string): Response {
  return Response.json({ error }, { status });
}

async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > MAX_BODY) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const isPin = (v: unknown): v is string => typeof v === 'string' && /^\d{4}$/.test(v);
const isName = (v: unknown): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= 10 && v === v.trim();

/** 32바이트 난수를 글자로 적은 것 */
const isSecret = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{43}$/.test(v);

function isEnter(v: unknown): v is EnterRequest {
  const { name, pin, look, device } = (v ?? {}) as Partial<EnterRequest>;
  return isName(name) && isPin(pin) && (look === undefined || isLook(look)) && (device === undefined || isSecret(device));
}

function isNewClass(v: unknown): v is NewClass {
  const { name, students, openMinutes } = (v ?? {}) as Partial<NewClass>;
  return (
    isName(name) &&
    typeof openMinutes === 'number' &&
    openMinutes >= 0 &&
    openMinutes <= 24 * 60 &&
    Array.isArray(students) &&
    students.length >= 1 &&
    students.length <= MAX_STUDENTS &&
    students.every((s) => isName(s?.name) && isPin(s?.pin)) &&
    new Set(students.map((s) => s.name)).size === students.length
  );
}
