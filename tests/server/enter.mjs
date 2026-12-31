import assert from 'node:assert/strict';
import { connect } from './client.mjs';
import { check, makeClass, pinOf, post, startServer } from './start.mjs';

const [server, plain] = await Promise.all([startServer(), startServer({ devTools: false })]);
const { url } = server;
const enter = (code, body) => post(`${url}/api/class/${code}/enter`, body);
const info = async (code) => {
  const r = await fetch(`${url}/api/class/${code}`);
  return { status: r.status, text: await r.text() };
};
const names = ['하람', '도윤', '서아'];

await check('맞는 비밀번호로만 들어간다', async () => {
  const code = await makeClass(url, names);
  assert.match(code, /^[2-9A-HJKMNP-Z]{6}$/);
  const good = await enter(code, { name: '하람', pin: pinOf(0), look: { hair: 1, shirt: 2 } });
  assert.equal(good.status, 200);
  assert.ok(good.json.token.length >= 43);
  const bad = await enter(code, { name: '하람', pin: '9999' });
  assert.deepEqual([bad.status, bad.json.error], [401, 'wrong']);
  assert.equal((await enter(code, { name: '없는아이', pin: '1000' })).status, 401);
  assert.equal((await enter(code.toLowerCase(), { name: '도윤', pin: pinOf(1) })).status, 200);
});

await check('계속 틀리면 그 학생만 잠긴다', async () => {
  const code = await makeClass(url, names);
  for (let i = 0; i < 5; i++) assert.equal((await enter(code, { name: '하람', pin: '9999' })).status, 401);
  const locked = await enter(code, { name: '하람', pin: pinOf(0) });
  assert.deepEqual([locked.status, locked.json.error], [423, 'locked']);
  assert.equal((await enter(code, { name: '도윤', pin: pinOf(1) })).status, 200);
});

await check('한꺼번에 찍어도 5번 넘게 시도할 수 없다', async () => {
  const code = await makeClass(url, names);
  const all = await Promise.all(Array.from({ length: 20 }, () => enter(code, { name: '하람', pin: '9999' })));
  assert.equal(all.filter((r) => r.status === 401).length, 5);
  assert.equal(all.filter((r) => r.status === 423).length, 15);
});

await check('친구가 일부러 틀려도 늘 쓰던 기기에서는 들어간다', async () => {
  const code = await makeClass(url, names);
  const mine = 'm'.repeat(43);
  const theirs = 't'.repeat(43);
  const go = (pin, device) => enter(code, { name: '하람', pin, device }).then((r) => r.status);
  assert.equal(await go(pinOf(0), mine), 200);
  for (let i = 0; i < 5; i++) assert.equal(await go('9999', theirs), 401);
  assert.equal(await go(pinOf(0), theirs), 423);
  assert.equal(await go(pinOf(0), mine), 200);
  // 늘 쓰던 기기에서도 마구 찍을 수는 없다
  for (let i = 0; i < 5; i++) assert.equal(await go('9999', mine), 401);
  assert.equal(await go(pinOf(0), mine), 423);
  assert.equal(await go(pinOf(0), 'short'), 400);
});

await check('나가면 그 토큰으로 다시 들어갈 수 없다', async () => {
  const code = await makeClass(url, names);
  const { token } = (await enter(code, { name: '하람', pin: pinOf(0) })).json;
  assert.equal((await post(`${url}/api/class/${code}/leave`, { token })).status, 204);
  assert.equal((await post(`${url}/api/class/${code}/leave`, 'null')).status, 400);
  const c = await connect(url, code);
  c.send({ t: 'hello', token });
  assert.equal((await c.wait('bye')).reason, 'login');
});

await check('닫힌 반, 없는 반, 잘못된 요청을 구분한다', async () => {
  const closed = await makeClass(url, names, 0);
  assert.equal((await enter(closed, { name: '하람', pin: pinOf(0) })).status, 403);
  assert.equal(JSON.parse((await info(closed)).text).open, false);
  assert.equal((await info('ZZZZZZ')).status, 404);
  assert.equal((await info('../../x')).status, 404);
  assert.equal((await enter('ZZZZZZ', { name: '하람', pin: '1000' })).status, 404);
  const code = await makeClass(url, names);
  for (const body of [
    { name: '하람', pin: '12a4' }, { name: '하람', pin: '12345' }, { name: '하람', pin: 1000 }, { pin: '1000' },
    { name: '하람', pin: '1000', look: { hair: 99, shirt: 0 } }, { name: '하람', pin: '1000', look: { style: 6 } }, { name: '하람', pin: '1000', look: null }, '{', 'null', 'x'.repeat(5000),
  ]) assert.equal((await enter(code, body)).status, 400, JSON.stringify(body).slice(0, 60));
});

await check('다른 반 학생과 비밀번호는 보이지 않는다', async () => {
  const a = await makeClass(url, names, 60, '가반');
  await makeClass(url, ['지우'], 60, '나반');
  const seen = await info(a);
  assert.deepEqual(JSON.parse(seen.text), { name: '가반', open: true, students: names });
});

await check('학생은 30명까지, 별명은 서로 달라야 한다', async () => {
  const many = (n) => Array.from({ length: n }, (_, i) => ({ name: `아이${i}`, pin: '1234' }));
  const make = (students) => post(`${url}/dev/class`, { name: '반', students, openMinutes: 1 });
  assert.equal((await make(many(30))).status, 200);
  assert.equal((await make(many(31))).status, 400);
  assert.equal((await make([...many(1), ...many(1)])).status, 400);
});

await check('개발용 명령은 평소 서버에 없다', async () => {
  const r = await post(`${plain.url}/dev/class`, { name: '반', students: [{ name: '가', pin: '1234' }], openMinutes: 1 });
  assert.equal(r.status, 404);
});

await Promise.all([server.stop(), plain.stop()]);
process.exit();
