import assert from 'node:assert/strict';
import { connect, join, login, sleep } from './client.mjs';
import { check, makeClass, startServer } from './start.mjs';

const server = await startServer();
const { url } = server;
const names = ['하람', '도윤', '서아'];
const pair = async () => {
  const code = await makeClass(url, names);
  const a = await join(url, code, '하람', 0);
  const b = await join(url, code, '도윤', 1);
  return { code, a, b };
};
const movesOf = (c, id) => c.of('moves').flatMap((m) => m.moves).filter((m) => m[0] === id);

const tests = [
  ['서로 보고, 걸으면 바로 전해진다', async () => {
    const { a, b } = await pair();
    const seen = await a.wait('joined');
    assert.equal(seen.person.name, '도윤');
    const welcome = await b.wait('welcome');
    assert.equal(welcome.you, 1);
    assert.deepEqual(welcome.people.map((p) => p.name).sort(), ['도윤', '하람']);
    assert.deepEqual(welcome.plots, names.map((name, index) => ({ index, name })));
    assert.ok(!JSON.stringify(welcome).includes('pin'));
    const at = Date.now();
    a.send({ t: 'move', x: 0, z: -0.4, heading: 0 });
    const m = await b.wait('moves');
    assert.ok(m.at - at < 500);
    assert.deepEqual(m.moves, [[0, 0, -0.4, 0]]);
    a.send({ t: 'say', phrase: 0 });
    assert.deepEqual((({ id, phrase }) => [id, phrase])(await b.wait('said')), [0, 0]);
  }],
  ['움직일 때만, 1초에 많아야 11번 보낸다', async () => {
    const { a, b } = await pair();
    await sleep(1000);
    assert.equal(b.of('moves').length, 0);
    for (let i = 1; i <= 60; i++) {
      a.send({ t: 'move', x: i * 0.05, z: 0, heading: 0 });
      await sleep(33);
    }
    await sleep(200);
    const times = b.of('moves').map((m) => m.at);
    for (const t of times) assert.ok(times.filter((u) => u >= t && u < t + 1000).length <= 11);
    assert.deepEqual(movesOf(b, 0).at(-1), [0, 3, 0, 0]);
  }],
  ['순간 이동은 돌려보내고 전하지 않는다', async () => {
    const { a, b } = await pair();
    a.send({ t: 'move', x: 10, z: 0, heading: 0 });
    const fix = await a.wait('fix');
    assert.deepEqual([fix.x, fix.z], [0, 0]);
    await sleep(300);
    assert.equal(b.of('moves').length, 0);
  }],
  ['같은 별명은 나중 접속만 남는다', async () => {
    const { code, a, b } = await pair();
    const again = await join(url, code, '하람', 0);
    assert.equal((await a.wait('bye')).reason, 'replaced');
    assert.equal((await again.wait('welcome')).people.length, 2);
    await sleep(300);
    assert.equal(a.closed, true);
    let here = 1;
    for (const m of b.got) {
      if (m.t === 'left' && m.id === 0) here--;
      if (m.t === 'joined' && m.person.id === 0) here++;
    }
    assert.equal(here, 1);
  }],
  ['끊겼다 돌아오면 있던 자리에서 이어진다', async () => {
    const { code, a, b } = await pair();
    a.send({ t: 'move', x: 0.3, z: -0.2, heading: 1 });
    await b.wait('moves');
    a.close();
    await b.wait('left');
    const back = await connect(url, code, a.token);
    const me = (await back.wait('welcome')).people.find((p) => p.id === 0);
    assert.deepEqual([me.x, me.z, me.heading], [0.3, -0.2, 1]);
  }],
  ['허락받지 않은 연결은 끊는다', async () => {
    const { code } = await pair();
    const wrong = await connect(url, code);
    wrong.send({ t: 'hello', token: 'x'.repeat(43) });
    assert.equal((await wrong.wait('bye')).reason, 'login');
    const silent = await connect(url, code);
    silent.send({ t: 'move', x: 0, z: 0, heading: 0 });
    await sleep(6000);
    // 인터넷이 느린 아이가 입장 화면으로 쫓겨나지 않도록 이유 없이 끊어 다시 접속하게 한다
    assert.equal(silent.closed, true);
    assert.deepEqual(silent.got, []);
    // 없는 반이면 코드를 새로 묻게 하고 끊는다
    const nowhere = await connect(url, 'ZZZZZZ');
    assert.equal((await nowhere.wait('bye')).reason, 'login');
    await sleep(200);
    assert.equal(nowhere.closed, true);
    assert.equal(nowhere.got.length, 1);
  }],
  ['다른 반의 토큰으로는 들어갈 수 없다', async () => {
    const [one, two] = [await makeClass(url, names), await makeClass(url, names)];
    const c = await connect(url, two);
    c.send({ t: 'hello', token: await login(url, one, '하람', 0) });
    assert.equal((await c.wait('bye')).reason, 'login');
  }],
  ['깨진 메시지가 쏟아져도 다른 아이들은 멀쩡하다', async () => {
    const { code, a, b } = await pair();
    const bad = await join(url, code, '서아', 2);
    for (let i = 0; i < 50; i++) bad.send(['{', 'x'.repeat(5000), '{"t":"move","x":null}', 'null'][i % 4]);
    bad.ws.send(new Uint8Array(100));
    a.send({ t: 'move', x: 0.2, z: 0, heading: 0 });
    await b.wait('moves', (m) => m.moves.some((v) => v[0] === 0));
    assert.equal(b.closed, false);
  }],
  ['시간이 되면 모두 내보내고 문을 닫는다', async () => {
    const code = await makeClass(url, names, 4 / 60);
    const a = await join(url, code, '하람', 0);
    assert.equal((await a.wait('bye', undefined, 8000)).reason, 'closed');
    await assert.rejects(login(url, code, '하람', 0), /403/);
    const late = await connect(url, code);
    late.send({ t: 'hello', token: a.token });
    assert.match((await late.wait('bye')).reason, /closed/);
  }],
  ['소식 없이 사라진 연결은 30초 뒤 치운다', async () => {
    const { a, b } = await pair();
    // a는 ping을 보내지 않고, b는 계속 살아 있다
    let step = 0;
    const alive = setInterval(() => {
      b.send('ping');
      b.send({ t: 'move', x: (++step % 2) * 0.2, z: 0, heading: 0 });
    }, 5000);
    await b.wait('pong', undefined, 7000);
    await b.wait('left', (m) => m.id === 0, 45000);
    clearInterval(alive);
    assert.equal(b.closed, false);
    assert.equal(a.of('bye').length, 0);
  }],
];
await Promise.all(tests.map(([name, body]) => check(name, body)));

await check('30명이 함께 걸어도 모두가 모두를 본다', async () => {
  const many = Array.from({ length: 30 }, (_, i) => `아이${i}`);
  const code = await makeClass(url, many);
  const all = await Promise.all(many.map((n, i) => join(url, code, n, i)));
  for (let step = 1; step <= 50; step++) {
    all.forEach((c, i) => {
      // 교환대에 닿지 않는 광장 안에서 걷는다
      const far = 0.24 * (step <= 25 ? step : 50 - step);
      c.send({ t: 'move', x: Math.cos(i) * far, z: Math.sin(i) * far, heading: i });
    });
    await sleep(100);
  }
  await sleep(300);
  for (const c of all) {
    assert.equal(c.closed, false);
    assert.equal(c.of('fix').length, 0);
    const seen = new Set(c.of('moves').flatMap((m) => m.moves.map((v) => v[0])));
    assert.equal(seen.size, 30);
    assert.ok(c.of('moves').length <= 60, `${c.of('moves').length}번`);
  }
});

await server.stop();
process.exit();
