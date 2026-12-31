import assert from 'node:assert/strict';
import { connect, sleep } from './client.mjs';
import { changeSaved, check, post, startServer } from './start.mjs';
import { makeTeacher, operator, OPERATOR } from './staffClient.mjs';

let server = await startServer({ devTools: false, vars: { OPERATOR_PASSWORD: OPERATOR } });
const { url } = server;
const op = await operator(url);
const t = await makeTeacher(url, op, 'teach');
const last = (c, what) => c.of(what).at(-1);

async function newClass(names, open = true) {
  const { code } = await t('classes', { name: '시험 반' });
  const tell = (c) => t(`classes/${code}`, c);
  const { pins } = names.length ? await tell({ do: 'addStudents', names }) : { pins: [] };
  if (open) await tell({ do: 'open', minutes: 30 });
  const login = (name, pin = pins.find((p) => p.name === name).pin) => post(`${url}/api/class/${code}/enter`, { name, pin });
  const enter = async (name) => connect(url, code, (await login(name)).json.token);
  return { code, tell, pins, login, enter, view: async () => (await t(`classes/${code}`)).view };
}
const front = async (c) => {
  c.send({ t: 'home' });
  await c.wait('fix', (m) => m.home);
};
/** 자기 집터 맨 앞줄에 블록을 놓는다. 집 앞은 x=3.5라 0~6칸에 닿는다. */
const build = async (c, x, block, y = 0) => {
  const n = (c.n = (c.n ?? 0) + 1);
  c.send({ t: 'build', n, x, y, z: 11, block });
  await c.wait('stock', (m) => m.n === n);
};

await Promise.all([
  check('시간을 정해 열고, 연장하고, 닫으면 모두 나간다. 다시 열면 떠난 자리에서 시작한다', async () => {
    const c = await newClass(['하람', '도윤'], false);
    assert.equal((await c.login('하람')).status, 403);
    assert.equal((await c.tell({ do: 'extend' })).error, 'closed');
    for (const minutes of [0, 4, 241, 5.5, '30']) assert.equal((await c.tell({ do: 'open', minutes })).status, 400);
    const { view } = await c.tell({ do: 'open', minutes: 30 });
    assert.ok(Math.abs(view.closesIn - 30 * 60_000) < 5000);
    const a = await c.enter('하람');
    assert.ok(Math.abs(last(a, 'welcome').closesIn - 30 * 60_000) < 5000);
    assert.deepEqual((await c.view()).students.map((s) => s.online), [true, false]);
    // 열려 있을 때 또 열어도 그대로다
    assert.ok((await c.tell({ do: 'open', minutes: 200 })).view.closesIn < 31 * 60_000);
    assert.ok((await c.tell({ do: 'extend' })).view.closesIn > 39 * 60_000);
    assert.ok((await a.wait('time')).closesIn > 39 * 60_000);
    a.send({ t: 'move', x: 1, z: 0, heading: 0 });
    await sleep(200);
    assert.equal((await c.tell({ do: 'close' })).view.closesIn, null);
    assert.equal((await a.wait('bye')).reason, 'closed');
    assert.equal((await c.login('하람')).status, 403);
    await c.tell({ do: 'open', minutes: 5 });
    const again = await c.enter('하람');
    assert.equal(last(again, 'welcome').people[0].x, 1);
  }),

  check('별명을 넣으면 비밀번호를 한 번 알려 주고, 겹치거나 30명을 넘으면 하나도 넣지 않는다', async () => {
    const c = await newClass(['하람']);
    assert.match(c.pins[0].pin, /^\d{4}$/);
    const many = (n, from = 0) => Array.from({ length: n }, (_, i) => `친구${from + i}`);
    assert.equal((await c.tell({ do: 'addStudents', names: ['도윤', '하람'] })).error, 'name');
    assert.equal((await c.tell({ do: 'addStudents', names: ['도윤', '도윤'] })).error, 'name');
    assert.equal((await c.tell({ do: 'addStudents', names: many(30) })).error, 'full');
    assert.equal((await c.tell({ do: 'addStudents', names: ['열한글자가넘는긴별명이에요'] })).status, 400);
    assert.equal((await c.view()).students.length, 1);
    const a = await c.enter('하람');
    const { pins, view } = await c.tell({ do: 'addStudents', names: many(29) });
    assert.equal(view.students.length, 30);
    assert.equal(JSON.stringify(view).includes(pins[0].pin + '"'), false);
    assert.equal((await a.wait('signs')).plots.length, 30);
    const b = await connect(url, c.code, (await c.login('친구5', pins[5].pin)).json.token);
    assert.equal((await b.wait('stock')).blocks, 20);
  }),

  check('비밀번호를 새로 정하면 접속이 끊기고 새 비밀번호로만 들어온다. 별명을 바꾸면 이어서 논다', async () => {
    const c = await newClass(['하람', '도윤']);
    const a = await c.enter('하람');
    // 여러 번 틀려 잠긴 아이도 새 비밀번호로 들어온다
    for (let i = 0; i < 5; i++) await c.login('하람', '0000' === c.pins[0].pin ? '0001' : '0000');
    assert.equal((await c.login('하람')).status, 423);
    const { pins } = await c.tell({ do: 'resetPin', id: 0 });
    assert.equal((await a.wait('bye')).reason, 'login');
    if (pins[0].pin !== c.pins[0].pin) assert.equal((await c.login('하람')).status, 401);
    const { token } = (await c.login('하람', pins[0].pin)).json;
    const again = await connect(url, c.code, token);
    assert.equal((await c.tell({ do: 'renameStudent', id: 0, name: '도윤' })).error, 'name');
    await c.tell({ do: 'renameStudent', id: 0, name: '별똥별' });
    await sleep(200);
    assert.ok(again.closed);
    assert.equal(again.of('bye').length, 0);
    assert.equal(last(await connect(url, c.code, token), 'welcome').people[0].name, '별똥별');
  }),

  check('내보낸 아이의 집과 기록이 지워지고, 같은 자리에 온 아이에게 남지 않는다', async () => {
    const c = await newClass(['하람', '도윤']);
    const [a, b] = [await c.enter('하람'), await c.enter('도윤')];
    await front(a);
    await build(a, 0, 1);
    await b.wait('built');
    await c.tell({ do: 'lockPlot', id: 0, locked: true });
    const { view } = await c.tell({ do: 'removeStudent', id: 0 });
    assert.deepEqual(view.students.map((s) => s.name), ['도윤']);
    assert.equal((await a.wait('bye')).reason, 'login');
    assert.deepEqual(await b.wait('house').then(({ plot, house }) => [plot, house]), [0, '']);
    assert.deepEqual((await b.wait('signs')).plots, [{ index: 1, name: '도윤' }]);
    assert.equal((await c.login('하람')).status, 401);
    assert.equal((await c.tell({ do: 'resetPin', id: 0 })).error, 'missing');
    const added = await c.tell({ do: 'addStudents', names: ['서아'] });
    assert.deepEqual(added.view.students.map(({ id, name, house, locked }) => [id, name, house, locked]), [[0, '서아', '', false], [1, '도윤', '', false]]);
    const s = await connect(url, c.code, (await c.login('서아', added.pins[0].pin)).json.token);
    assert.equal((await s.wait('stock')).blocks, 20);
  }),

  check('집터를 되돌리면 연 때의 집이 되고 블록 수가 맞는다. 잠근 집터에는 지을 수 없다', async () => {
    const c = await newClass(['하람', '도윤']);
    const first = await c.enter('하람');
    await front(first);
    for (const x of [0, 1, 2]) await build(first, x, 1);
    await c.tell({ do: 'close' });
    await c.tell({ do: 'open', minutes: 30 });
    const [a, b] = [await c.enter('하람'), await c.enter('도윤')];
    await front(a);
    const opened = last(a, 'welcome').houses[0];
    a.n = 100;
    // 하나를 부수고 둘을 새로 놓는다: 17 + 1 - 2 = 16
    await build(a, 0, 0);
    await build(a, 5, 2);
    await build(a, 6, 2);
    assert.equal(last(a, 'stock').blocks, 16);
    const before = a.of('stock').length;
    const { view } = await c.tell({ do: 'restorePlot', id: 0 });
    assert.equal(view.students[0].house, opened);
    await sleep(300);
    for (const w of [a, b]) assert.equal(last(w, 'house').house, opened);
    // 앞서 놓은 칸을 되돌린 뒤에 알리지 않는다
    const at = last(b, 'house').at;
    assert.ok(b.of('built').every((m) => m.at <= at));
    assert.equal(a.of('stock').length, before + 1);
    assert.equal(last(a, 'stock').blocks, 17);
    await c.tell({ do: 'lockPlot', id: 0, locked: true });
    await build(a, 5, 2);
    assert.equal(last(a, 'refused').reason, 'locked');
    assert.equal(last(a, 'stock').blocks, 17);
    await c.tell({ do: 'lockPlot', id: 0, locked: false });
    await build(a, 5, 2);
    assert.equal(last(a, 'stock').blocks, 16);
  }),

  check('되돌린 집의 벽 속에 있게 된 아이는 집 앞으로 나온다', async () => {
    const c = await newClass(['하람', '도윤']);
    const first = await c.enter('하람');
    await front(first);
    await build(first, 3, 1);
    await c.tell({ do: 'close' });
    await c.tell({ do: 'open', minutes: 30 });
    const a = await c.enter('하람');
    await front(a);
    await build(a, 3, 0);
    const home = last(a, 'fix');
    a.send({ t: 'move', x: home.x, z: home.z - 0.9, heading: 0 });
    await sleep(200);
    const fixes = a.of('fix').length;
    await c.tell({ do: 'restorePlot', id: 0 });
    await sleep(200);
    assert.equal(a.of('fix').length, fixes + 1);
    assert.equal(last(a, 'fix').z, home.z);
  }),

  check('선생님 문제를 넣고 고치고 지우며, 채점되지 않는 정답은 받지 않는다. 결과는 선생님만 본다', async () => {
    const c = await newClass(['하람', '도윤']);
    const sum = { text: '<b>1 + 1</b>은?', answer: '2', hint: '세어 보세요', solution: '' };
    for (const bad of [{ ...sum, text: ' ' }, { ...sum, hint: '' }, { ...sum, answer: '2/4', reduced: true }, { ...sum, answer: '3/0' }, { ...sum, choices: ['1', '3'] }, { ...sum, choices: ['2'] }])
      assert.equal((await c.tell({ do: 'saveProblem', problem: bad })).status, 400, JSON.stringify(bad));
    await c.tell({ do: 'saveProblem', problem: { ...sum, extra: 'x' } });
    assert.equal((await c.tell({ do: 'setQuiz', quiz: { source: 'teacher', units: ['nope'] } })).status, 400);
    const { view } = await c.tell({ do: 'setQuiz', quiz: { source: 'teacher', units: ['area'] } });
    assert.deepEqual(view.quiz, { source: 'teacher', units: ['area'] });
    assert.deepEqual(view.problems, [{ id: 1, problem: sum }]);
    const a = await c.enter('하람');
    const answer = async (text, id, attempt) => {
      a.send({ t: 'answer', id, attempt, text });
      return (await a.wait('result', (m) => m.result.id === id && m.result.attempt === attempt)).result.kind;
    };
    const ask = async (id) => (a.send({ t: 'ask' }), (await a.wait('problem', (m) => m.problem.id === id)).problem);
    assert.equal((await ask(1)).text, sum.text);
    assert.equal(await answer('2', 1, 1), 'right');
    await ask(2);
    assert.equal(await answer('3', 2, 1), 'wrong');
    await sleep(5100);
    assert.equal(await answer('4', 2, 2), 'solution');
    const results = (all) => t(`classes/${c.code}/results${all ? '?all=1' : ''}`);
    const { students, missed } = await results(false);
    assert.deepEqual(students, [{ name: '하람', solved: 1, failed: 1 }, { name: '도윤', solved: 0, failed: 0 }]);
    assert.deepEqual(missed, [{ tried: 2, wrongs: 2, unit: '선생님 문제', example: sum.text }]);
    // 고치고 지워도 기록은 남고, 새 문제가 지운 번호를 물려받지 않는다
    assert.equal((await c.tell({ do: 'saveProblem', id: 1, problem: { ...sum, answer: '3', text: '1 + 2' } })).view.problems[0].problem.answer, '3');
    await c.tell({ do: 'removeProblem', id: 1 });
    assert.equal((await c.tell({ do: 'saveProblem', id: 1, problem: sum })).error, 'missing');
    assert.equal((await c.tell({ do: 'saveProblem', problem: sum })).view.problems[0].id, 2);
    // 아이가 풀고 있는 문제를 지우고 새로 넣어도 번호가 겹치지 않는다
    await ask(3);
    await c.tell({ do: 'removeProblem', id: 2 });
    assert.equal((await c.tell({ do: 'saveProblem', problem: sum })).view.problems[0].id, 3);
    assert.equal((await results(true)).missed[0].example, '(지운 문제)');
    await c.tell({ do: 'close' });
    await sleep(20);
    await c.tell({ do: 'open', minutes: 30 });
    assert.equal((await results(false)).students[0].solved, 0);
    assert.equal((await results(true)).students[0].solved, 1);
  }),
]);

await check('6단계에서 만든 반도 열리고, 닫았다 다시 열면 다리에 또 보탤 수 있다', async () => {
  const c = await newClass(['하람', '도윤']);
  await server.stop({ keep: true });
  changeSaved(server.folder, `DROP TABLE opened_houses; DROP TABLE locks; DROP TABLE problem_ids; ALTER TABLE info DROP COLUMN opened_at;
    UPDATE students SET x = 51, z = 0`);
  server = await startServer({ port: server.port, folder: server.folder, devTools: false });
  let n = 0;
  const give = async (a, blocks) => {
    a.send({ t: 'give', n: ++n, blocks });
    return (await a.wait('gave', (m) => m.n === n)).blocks;
  };
  const a = await c.enter('하람');
  assert.equal(await give(a, 10), 10);
  assert.equal(await give(a, 1), 0);
  await c.tell({ do: 'extend' });
  assert.equal(await give(a, 1), 0);
  await c.tell({ do: 'close' });
  const { view } = await c.tell({ do: 'open', minutes: 30 });
  assert.equal(view.bridge.given, 10);
  assert.equal(await give(await c.enter('하람'), 10), 10);
});

await check('내보낸 아이의 소품과 가 본 집터는 같은 자리에 온 아이에게 남지 않는다', async () => {
  const c = await newClass(['하람', '도윤']);
  await server.stop({ keep: true });
  changeSaved(server.folder, `INSERT INTO items SELECT id, 3 FROM students WHERE id = 0; INSERT INTO visits SELECT id, 1 FROM students WHERE id = 0;
    UPDATE students SET hat = 3 WHERE id = 0`);
  server = await startServer({ port: server.port, folder: server.folder, devTools: false });
  const a = await c.enter('하람');
  assert.deepEqual((await a.wait('items')).owned, [3]);
  await c.tell({ do: 'removeStudent', id: 0 });
  const added = await c.tell({ do: 'addStudents', names: ['서아'] });
  const s = await connect(url, c.code, (await c.login('서아', added.pins[0].pin)).json.token);
  assert.deepEqual((await s.wait('items')).owned, []);
  assert.equal(last(s, 'welcome').people.find((p) => p.id === 0).look.hat, -1);
  assert.equal((await s.wait('stock')).bait, 3);
});

await server.stop();
process.exit();
