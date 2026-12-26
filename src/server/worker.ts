import game from '../../dist/game/index.html';
import { MAX_STUDENTS } from '../shared/constants';
import { isLook } from '../shared/looks';
import type { ClassObject, EnterRequest, NewClass } from './classObject';
import { samePin } from './pin';
import { UNITS } from './quiz/basic';
import { grade } from './quiz/grade';
import type { Problem } from './quiz/problem';
import type { QuizSetup } from './quizStore';

export { ClassObject } from './classObject';

type Env = {
  CLASSES: DurableObjectNamespace<ClassObject>;
  /** '1'이면 시험용 반 만들기를 켠다. 인터넷에 올리는 서버에는 두지 않는다. */
  DEV_TOOLS?: string;
  /** 인터넷 서버에 반을 만드는 동안에만 잠깐 두는 비밀 열쇠 */
  CLASS_KEY?: string;
  LIMIT: RateLimit;
};

// 헷갈리는 글자(0 O 1 I L)는 쓰지 않는다
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const MAX_BODY = 65_536;
const MAX_PROBLEMS = 100;
const ENTER_STATUS = { none: 404, closed: 403, wrong: 401, locked: 423 };

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/' && (request.method === 'GET' || request.method === 'HEAD'))
      return new Response(game, {
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'max-age=300' },
      });
    if (pathname === '/dev/class' && request.method === 'POST' && (await mayCreate(request, env)))
      return createClass(request, env);

    const [, code, action] = /^\/api\/class\/([A-Za-z0-9]{6})(?:\/(enter|leave|live))?$/.exec(pathname) ?? [];
    if (!code) return fail(404, 'none');
    // 학교에서는 여러 반이 인터넷 주소 하나를 함께 쓰므로 넉넉하게 둔다
    const { success } = await env.LIMIT.limit({ key: request.headers.get('cf-connecting-ip') ?? 'local' });
    if (!success) return fail(429, 'busy');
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

async function mayCreate(request: Request, env: Env): Promise<boolean> {
  if (env.DEV_TOOLS === '1') return true;
  if (!isSecret(env.CLASS_KEY)) return false;
  const [mine, theirs] = await Promise.all(
    [env.CLASS_KEY, request.headers.get('x-class-key') ?? ''].map((s) =>
      crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)),
    ),
  );
  return samePin(new Uint8Array(mine), new Uint8Array(theirs));
}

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
  const { name, students, openMinutes, quiz } = (v ?? {}) as Partial<NewClass>;
  return (
    isName(name) &&
    typeof openMinutes === 'number' &&
    openMinutes >= 0 &&
    openMinutes <= 24 * 60 &&
    Array.isArray(students) &&
    students.length >= 1 &&
    students.length <= MAX_STUDENTS &&
    students.every((s) => isName(s?.name) && isPin(s?.pin)) &&
    new Set(students.map((s) => s.name)).size === students.length &&
    (quiz === undefined || isQuizSetup(quiz))
  );
}

function isQuizSetup(v: unknown): v is QuizSetup {
  const { source, units = [], problems = [] } = (v ?? {}) as Partial<QuizSetup>;
  return (
    (source === 'mix' || source === 'basic' || source === 'teacher') &&
    Array.isArray(units) && units.every((id) => UNITS.some((u) => u.id === id)) &&
    Array.isArray(problems) && problems.length <= MAX_PROBLEMS && problems.every(isProblem)
  );
}

const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim() !== '' && v.length <= max;

/** 스스로 적은 정답이 맞다고 채점되는 문제만 받는다. */
function isProblem(v: unknown): v is Problem {
  const { text, answer, hint, solution, choices, suffix, reduced } = (v ?? {}) as Partial<Problem>;
  if (!isText(text, 300) || !isText(answer, 40) || !isText(hint, 300) || !isText(solution, 500)) return false;
  if (suffix !== undefined && !isText(suffix, 10)) return false;
  if (reduced !== undefined && typeof reduced !== 'boolean') return false;
  if (choices === undefined) return grade(v as Problem, answer) === 'right';
  return (
    Array.isArray(choices) && choices.length >= 2 && choices.length <= 4 && choices.every((c) => isText(c, 80)) &&
    new Set(choices).size === choices.length && choices.includes(answer)
  );
}
