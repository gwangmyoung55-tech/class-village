import game from '../../dist/game/index.html';
import staffPage from '../../dist/staff/staff.html';
import { isEnter, isNewClass, isSecret } from './checks';
import { fail, readJson, staffOf, type Env } from './http';
import { samePin } from './pin';
import { randomLetters } from './secret';
import { staffApi } from './staffApi';

export { ClassObject } from './classObject';
export { StaffObject } from './staffObject';

const ENTER_STATUS = { none: 404, closed: 403, wrong: 401, locked: 423 };
const HTML = { 'content-type': 'text/html; charset=utf-8', 'x-content-type-options': 'nosniff' };

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (request.method === 'GET' || request.method === 'HEAD') {
      if (pathname === '/') return new Response(game, { headers: { ...HTML, 'cache-control': 'max-age=300' } });
      if (pathname === '/teacher' || pathname === '/operator')
        // 다른 누리집이 이 화면을 몰래 끼워 넣지 못하게 한다
        return new Response(staffPage, {
          headers: {
            ...HTML, 'cache-control': 'no-cache', 'referrer-policy': 'no-referrer',
            'content-security-policy':
              "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
          },
        });
    }
    if (pathname === '/dev/class' && request.method === 'POST' && (await mayCreate(request, env)))
      return createClass(request, env);

    const [, staffPath] = /^\/api\/staff\/([\w/]+)$/.exec(pathname) ?? [];
    const [, typed, action] = /^\/api\/class\/([A-Za-z0-9]{6})(?:\/(enter|leave|live))?$/.exec(pathname) ?? [];
    if (!staffPath && !typed) return fail(404, 'none');
    // 학교에서는 여러 반이 인터넷 주소 하나를 함께 쓰므로 넉넉하게 둔다
    const ip = request.headers.get('cf-connecting-ip') ?? 'local';
    if (!(await env.LIMIT.limit({ key: ip })).success) return fail(429, 'busy');
    if (staffPath) return staffApi(request, env, staffPath, ip);

    const code = typed.toUpperCase();
    // 표에 없는 코드는 선생님 화면이 생기기 전에 만든 반이거나 시험용 반이다
    const known = await staffOf(env).roomOf(code);
    const room = env.CLASSES.get(known ? env.CLASSES.idFromString(known) : env.CLASSES.idFromName(code));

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
    const code = randomLetters(6);
    if (await env.CLASSES.get(env.CLASSES.idFromName(code)).create(body)) return Response.json({ code });
  }
}
