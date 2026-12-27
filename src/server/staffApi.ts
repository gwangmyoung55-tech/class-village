import type { Me } from '../shared/staff';
import { isLogin, isName, isPassword, isSecret, isTyped, readCommand, readDeskCommand } from './checks';
import { fail, readJson, staffOf, type Env } from './http';
import type { Who } from './staffObject';

const LOGIN_STATUS: Record<string, number> = { invite: 403, taken: 409, wrong: 401, locked: 423, stopped: 403 };

/** /api/staff/ 아래의 요청. path는 그 뒤의 글. 로그인한 사람은 authorization 머리글로 알아본다. */
export async function staffApi(request: Request, env: Env, path: string, ip: string): Promise<Response> {
  const staff = staffOf(env);
  const get = request.method === 'GET';
  const body = get ? {} : (((await readJson(request)) ?? {}) as Record<string, unknown>);

  if (!get && (path === 'join' || path === 'login' || path === 'operate')) {
    if (!(await env.LOGIN_LIMIT.limit({ key: ip })).success) return fail(429, 'busy');
    const { password, device } = body;
    const login = typeof body.login === 'string' ? body.login.trim().toLowerCase() : '';
    let done;
    if (path === 'operate') {
      if (!isTyped(password)) return fail(400, 'bad');
      done = await staff.operate(password);
    } else if (path === 'join') {
      const invite = typeof body.invite === 'string' ? body.invite.trim().toUpperCase() : '';
      if (!isLogin(login) || !isPassword(password) || !isSecret(device)) return fail(400, 'bad');
      done = await staff.join(invite, login, password, device);
    } else {
      if (!isTyped(password) || !isSecret(device)) return fail(400, 'bad');
      done = await staff.login(login, password, device);
    }
    return 'error' in done ? fail(LOGIN_STATUS[done.error], done.error) : Response.json(done);
  }

  const token = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  const who: Who | null = isSecret(token) ? await staff.who(token) : null;
  if (!token || !who) return fail(401, 'login');

  if (path === 'logout' && !get) {
    await staff.logout(token);
    return new Response(null, { status: 204 });
  }
  if (path === 'me' && get) {
    const me: Me = who.role === 'operator' ? { role: 'operator' } : { role: 'teacher', login: who.login, classes: await staff.classesOf(who.id) };
    return Response.json(me);
  }

  if (path === 'desk') {
    if (who.role !== 'operator') return fail(403, 'role');
    if (get) return Response.json({ desk: await staff.desk() });
    const c = readDeskCommand(body);
    if (!c) return fail(400, 'bad');
    let password: string | null = null;
    if (c.do === 'invite') await staff.invite();
    else if (c.do === 'dropInvite') await staff.dropInvite(c.id);
    else if (c.do === 'reset') password = await staff.resetPassword(c.id);
    else await staff.setStopped(c.id, c.do === 'stop');
    return Response.json({ desk: await staff.desk(), ...(password && { password }) });
  }

  if (who.role !== 'teacher') return fail(403, 'role');
  if (path === 'password' && !get) {
    if (!isTyped(body.old) || !isPassword(body.next) || !isSecret(body.device)) return fail(400, 'bad');
    const { error } = await staff.changePassword(who.id, token, body.old, body.next, body.device);
    // 401은 로그인이 끊겼다는 뜻으로만 쓴다
    return error ? fail(error === 'locked' ? 423 : 409, error) : new Response(null, { status: 204 });
  }
  if (path === 'classes' && !get) {
    if (!isName(body.name)) return fail(400, 'bad');
    if (!(await staff.hasRoomFor(who.id))) return fail(409, 'full');
    const room = env.CLASSES.newUniqueId();
    await env.CLASSES.get(room).create({ name: body.name, students: [], openMinutes: 0 });
    return Response.json({ code: await staff.addClass(who.id, room.toString(), body.name) });
  }

  const [, code, results] = /^classes\/([A-Z0-9]{6})(\/results)?$/.exec(path) ?? [];
  const room = code && (await staff.ownRoom(who.id, code));
  if (!room) return fail(404, 'none');
  const village = env.CLASSES.get(env.CLASSES.idFromString(room));
  if (results) {
    if (!get) return fail(405, 'bad');
    return Response.json(await village.results(new URL(request.url).searchParams.get('all') === '1'));
  }
  if (get) {
    const view = await village.view();
    if (view) return Response.json({ view });
    // 지우다 만 반이다
    await staff.dropClass(room);
    return fail(404, 'none');
  }
  if (body.do === 'newCode') return Response.json({ code: await staff.changeCode(room) });
  if (body.do === 'delete') {
    // 자료를 먼저 지운다. 표에서 빼다 실패하면 다시 지울 수 있다.
    await village.wipe();
    await staff.dropClass(room);
    return new Response(null, { status: 204 });
  }
  const command = readCommand(body);
  if (!command) return fail(400, 'bad');
  const done = await village.command(command);
  if ('error' in done) return fail(done.error === 'none' ? 404 : 409, done.error);
  if (command.do === 'rename') await staff.renameClass(room, command.name);
  return Response.json(done);
}
