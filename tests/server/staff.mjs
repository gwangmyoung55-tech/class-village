import assert from 'node:assert/strict';
import { check, makeClass, post, savedNames, startServer } from './start.mjs';
import { device, makeInvite, makeTeacher, operator, OPERATOR, staff } from './staffClient.mjs';

let server = await startServer({ devTools: true, vars: { OPERATOR_PASSWORD: OPERATOR } });
const { url } = server;
const op = await operator(url);
const codes = async (ask) => (await ask('me')).classes.map((c) => c.code);
const student = (code) => fetch(`${url}/api/class/${code}`).then(async (r) => ({ status: r.status, ...(await r.json()) }));

await check('초대 코드로만 가입하고, 코드는 한 번만 쓴다', async () => {
  const invite = await makeInvite(op);
  const me = { login: '김선생', password: 'teacher-pass-1', device: device() };
  assert.equal((await staff(url, 'join', { ...me, invite: 'WRONG234' })).error, 'invite');
  assert.equal((await staff(url, 'join', { ...me, invite, password: 'short' })).status, 400);
  assert.equal((await staff(url, 'join', { ...me, invite, login: '<b>' })).status, 400);
  // 둘이 한꺼번에 써도 한 명만 된다
  const both = await Promise.all(['가나', '다라'].map((login) => staff(url, 'join', { ...me, login, invite: invite.toLowerCase() })));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 403]);
  assert.equal((await staff(url, 'join', { ...me, invite: await makeInvite(op), login: both[0].status === 200 ? '가나' : '다라' })).error, 'taken');
  assert.equal((await op('desk')).desk.teachers.length, 1);
});

await check('로그인하지 않았거나 역할이 다르면 아무것도 할 수 없다', async () => {
  const t = await makeTeacher(url, op, 'role');
  for (const [path, body] of [['me'], ['desk'], ['desk', { do: 'invite' }], ['classes', { name: '반' }], ['password', { old: 'a', next: 'bbbbbbbbbb', device: device() }]]) {
    assert.equal((await staff(url, path, body)).status, 401, path);
    assert.equal((await staff(url, path, body, device())).status, 401, path);
  }
  assert.equal((await t('desk')).status, 403);
  assert.equal((await t('desk', { do: 'reset', id: 1 })).status, 403);
  assert.equal((await op('classes', { name: '반' })).status, 403);
  assert.equal((await staff(url, 'operate', { password: 'x' })).status, 401);
  await t('logout', {});
  assert.equal((await t('me')).status, 401);
});

await check('아이가 선생님 아이디로 여러 번 틀려도 선생님이 쓰던 기기는 잠기지 않는다', async () => {
  const t = await makeTeacher(url, op, 'lock');
  const stranger = device();
  const login = (password, dev) => staff(url, 'login', { login: 'LOCK ', password, device: dev });
  for (let i = 0; i < 5; i++) assert.equal((await login('guess-guess', stranger)).error, 'wrong');
  assert.equal((await login(t.password, stranger)).error, 'locked');
  assert.equal((await login(t.password, t.device)).status, 200);
  assert.equal((await staff(url, 'login', { login: '없는사람', password: 'x', device: stranger })).error, 'wrong');
});

await check('남의 반은 보거나 바꿀 수 없고, 다른 선생님 화면에 나오지 않는다', async () => {
  const [a, b] = [await makeTeacher(url, op, 'own-a'), await makeTeacher(url, op, 'own-b')];
  const { code } = await a('classes', { name: '가 반' });
  assert.deepEqual((await b('me')).classes, []);
  for (const [path, body] of [
    [`classes/${code}`], [`classes/${code}/results`], [`classes/${code}`, { do: 'open', minutes: 30 }],
    [`classes/${code}`, { do: 'addStudents', names: ['하람'] }], [`classes/${code}`, { do: 'newCode' }], [`classes/${code}`, { do: 'delete' }],
  ])
    assert.equal((await b(path, body)).status, 404, JSON.stringify(body));
  const { view } = await a(`classes/${code}`);
  assert.deepEqual([view.name, view.closesIn, view.students.length], ['가 반', null, 0]);
  // 선생님 화면이 생기기 전에 만든 반은 누구의 반도 아니다
  const old = await makeClass(url, ['하람']);
  assert.equal((await student(old)).open, true);
  assert.equal((await a(`classes/${old}`)).status, 404);
});

await check('반 코드를 바꾸면 옛 코드로 들어올 수 없고, 반을 지우면 자료가 없어진다', async () => {
  const t = await makeTeacher(url, op, 'codes');
  const { code } = await t('classes', { name: '나 반' });
  await t(`classes/${code}`, { do: 'addStudents', names: ['지울아이', '도윤'] });
  await t(`classes/${code}`, { do: 'open', minutes: 30 });
  const next = (await t(`classes/${code}`, { do: 'newCode' })).code;
  assert.equal((await student(code)).status, 404);
  // 옛 코드로 다시 잇는 기기에는 끝없이 기다리게 하지 않고 코드를 새로 묻는다
  const first = await new Promise((done, no) => {
    const ws = new WebSocket(`${url.replace('http', 'ws')}/api/class/${code}/live`);
    ws.onmessage = (e) => done(JSON.parse(e.data));
    ws.onerror = () => no(new Error('이어지지 않음'));
  });
  assert.deepEqual(first, { t: 'bye', reason: 'login' });
  assert.deepEqual((await student(next)).students, ['지울아이', '도윤']);
  assert.deepEqual(await codes(t), [next]);
  assert.equal((await t(`classes/${next}`, { do: 'rename', name: '다 반' })).view.name, '다 반');
  assert.equal((await t('me')).classes[0].name, '다 반');
  assert.equal((await t(`classes/${next}`, { do: 'delete' })).status, 204);
  assert.equal((await student(next)).status, 404);
  assert.deepEqual(await codes(t), []);
  assert.equal((await t(`classes/${next}`)).status, 404);
});

await check('운영자가 비밀번호를 새로 정하거나 정지하면 앞선 로그인이 끊긴다', async () => {
  const t = await makeTeacher(url, op, 'reset');
  const { code } = await t('classes', { name: '라 반' });
  const id = (await op('desk')).desk.teachers.find((x) => x.login === 'reset').id;
  const { password } = await op('desk', { do: 'reset', id });
  assert.equal((await t('me')).status, 401);
  const login = (p) => staff(url, 'login', { login: 'reset', password: p, device: t.device });
  assert.equal((await login(t.password)).error, 'wrong');
  const { token } = await login(password);
  const again = (path, body) => staff(url, path, body, token);
  assert.deepEqual(await codes(again), [code]);
  assert.equal((await again('password', { old: 'nope', next: 'new-password-2', device: t.device })).error, 'wrong');
  // 아이가 다른 기기에서 일부러 틀려도 바꿀 수 있다
  for (let i = 0; i < 5; i++) await staff(url, 'login', { login: 'reset', password: 'guess', device: device() });
  assert.equal((await again('password', { old: password, next: 'new-password-2', device: t.device })).status, 204);
  assert.equal((await again('me')).status, 200);
  await op('desk', { do: 'stop', id });
  assert.equal((await again(`classes/${code}`, { do: 'open', minutes: 30 })).status, 401);
  assert.equal((await login('new-password-2')).error, 'stopped');
  await op('desk', { do: 'resume', id });
  assert.equal((await login('new-password-2')).status, 200);
});

await check('선생님 화면은 다른 누리집에 끼워 넣을 수 없고, 서버를 껐다 켜도 계정이 남는다', async () => {
  for (const page of ['teacher', 'operator']) {
    const r = await fetch(`${url}/${page}`);
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  }
  const t = await makeTeacher(url, op, 'stay');
  const { code } = await t('classes', { name: '마 반' });
  await server.stop({ keep: true });
  assert.equal(savedNames(server.folder).includes('지울아이'), false, '지운 반의 자료가 남음');
  assert.ok(savedNames(server.folder).includes('하람'));
  // 운영자 비밀번호를 바꾸면 앞선 운영자 로그인은 끊긴다
  server = await startServer({ port: server.port, folder: server.folder, devTools: false, vars: { OPERATOR_PASSWORD: 'another-operator-pw' } });
  assert.deepEqual(await codes(t), [code]);
  assert.equal((await op('desk')).status, 401);
  assert.equal((await post(`${url}/dev/class`, {})).status, 404);
  await server.stop({ keep: true });
  server = await startServer({ port: server.port, folder: server.folder, devTools: false });
  assert.equal((await staff(url, 'operate', { password: '' })).status, 400);
  assert.equal((await staff(url, 'operate', { password: 'undefined' })).status, 401);
});

await server.stop();
process.exit();
