import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join as path } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { connect, join, login, sleep } from './client.mjs';
import { check, makeClass, post, startServer } from './start.mjs';

let server = await startServer();
const names = ['하람', '도윤'];
const problem = { text: '3 + 4', answer: '7', hint: '손가락을 써요', solution: '비밀풀이' };
const teacher = (problems = [problem]) => ({ source: 'teacher', problems });
const make = (quiz) => makeClass(server.url, names, 60, '시험 반', quiz);
const last = (c, t) => c.of(t).at(-1);
async function ask(c) {
  const n = c.of('problem').length;
  c.send({ t: 'ask' });
  for (let i = 0; c.of('problem').length === n; i++) {
    assert.ok(i < 300, '문제가 오지 않음');
    await sleep(10);
  }
  return last(c, 'problem').problem;
}
const reply = (c, id, attempt, text) => c.send({ t: 'answer', id, attempt, text });
const stock = async (c) => (await sleep(150), (({ blocks, bait }) => ({ blocks, bait }))(last(c, 'stock')));

await Promise.all([
  check('맞히면 재료를 받고, 같은 답을 여러 번 보내도 한 번만 받는다', async () => {
    const code = await make(teacher());
    const [a, b] = [await join(server.url, code, '하람', 0), await join(server.url, code, '도윤', 1)];
    assert.deepEqual(await stock(a), { blocks: 20, bait: 3 });
    const p = await ask(a);
    assert.deepEqual(p, { id: 1, unit: '선생님 문제', text: '3 + 4', attempt: 1, waitMs: 0 });
    for (let i = 0; i < 10; i++) reply(a, p.id, 1, ' 7 ');
    await a.wait('result', (m) => m.result.kind === 'right');
    assert.deepEqual(await stock(a), { blocks: 40, bait: 4 });
    // 끊겼다 다시 들어와 같은 답을 또 보내도 결과만 다시 온다
    a.close();
    const again = await connect(server.url, code, a.token);
    reply(again, p.id, 1, '7');
    assert.equal((await again.wait('result')).result.kind, 'right');
    assert.deepEqual(await stock(again), { blocks: 40, bait: 4 });
    // 다른 아이에게는 아무것도 가지 않는다
    assert.deepEqual(await stock(b), { blocks: 20, bait: 3 });
    assert.equal(b.of('problem').length + b.of('result').length, 0);
    assert.equal(b.of('stock').length, 1);
  }),

  check('틀리면 힌트, 5초, 풀이 순서로 이어진다', async () => {
    const code = await make(teacher());
    const a = await join(server.url, code, '하람', 0);
    const { id } = await ask(a);
    reply(a, id, 1, '8');
    const wrong = (await a.wait('result')).result;
    assert.deepEqual([wrong.kind, wrong.hint, wrong.waitMs], ['wrong', '손가락을 써요', 5000]);
    assert.ok(!JSON.stringify(a.got).includes('비밀풀이'));
    reply(a, id, 2, '7'); // 기다리지 않고 답함
    await a.wait('problem', (m) => m.problem.attempt === 2 && m.problem.waitMs > 3000);
    assert.deepEqual(await stock(a), { blocks: 20, bait: 3 });
    await sleep(5000);
    reply(a, id, 2, '9');
    const over = (await a.wait('result', (m) => m.result.attempt === 2)).result;
    assert.deepEqual([over.kind, over.answer, over.solution], ['solution', '7', '비밀풀이']);
    assert.deepEqual(await stock(a), { blocks: 20, bait: 3 });
    assert.equal((await ask(a)).id, 2);
  }),

  check('고른 단원만 나오고, 정답이 함께 오지 않는다', async () => {
    const code = await make({ source: 'basic', units: ['box'] });
    const a = await join(server.url, code, '하람', 0);
    const p = await ask(a);
    assert.equal(p.unit, '직육면체');
    assert.doesNotMatch(JSON.stringify(a.got), /"(answer|solution|hint)"/);
    assert.deepEqual(await ask(a), p, '다시 물으면 같은 문제');
  }),

  check('섞어서일 때 이미 맞힌 선생님 문제는 다시 나오지 않는다', async () => {
    const code = await make({ source: 'mix', problems: [problem] });
    const a = await join(server.url, code, '하람', 0);
    let teacherSeen = 0;
    let basicSeen = 0;
    // 기본 문제는 답을 모르므로, 선생님 문제가 나올 때까지 다른 아이들로도 해 본다
    for (const [i, name] of names.entries()) {
      const c = i ? await join(server.url, code, name, i) : a;
      const p = await ask(c);
      if (p.unit !== '선생님 문제') { basicSeen++; continue; }
      teacherSeen++;
      reply(c, p.id, 1, '7');
      await c.wait('result');
      assert.notEqual((await ask(c)).unit, '선생님 문제');
    }
    assert.equal(teacherSeen + basicSeen, 2);
  }),

  check('조작한 메시지에는 보상도 탈도 없다', async () => {
    const code = await make(teacher());
    const a = await join(server.url, code, '하람', 0);
    reply(a, 1, 1, '7'); // 문제를 받기도 전에
    const { id } = await ask(a);
    for (const bad of [
      { t: 'answer', id: id + 5, attempt: 1, text: '7' }, { t: 'answer', id, attempt: 2, text: '7' },
      { t: 'answer', id, attempt: 1, text: '7'.repeat(41) }, { t: 'answer', id, attempt: 1, text: 7 },
      { t: 'answer', id, attempt: 1 }, { t: 'stock', blocks: 999, bait: 9 }, { t: 'answer', id, attempt: 1, text: '9'.repeat(40) },
    ]) a.send(bad);
    assert.deepEqual(await stock(a), { blocks: 20, bait: 3 });
    assert.equal(a.closed, false);
    const nobody = await connect(server.url, code);
    nobody.send({ t: 'ask' });
    await sleep(200);
    assert.deepEqual(nobody.got, []);
  }),

  check('잘못된 문제로는 반을 만들 수 없다', async () => {
    const students = [{ name: '하람', pin: '1000' }];
    for (const quiz of [
      { source: 'x' }, { source: 'basic', units: ['없는 단원'] }, { source: 'teacher', problems: [{ text: '?' }] },
      { source: 'teacher', problems: [{ ...problem, choices: ['1', '2'] }] }, { source: 'teacher', problems: 3 },
    ]) {
      const r = await post(`${server.url}/dev/class`, { name: '반', students, openMinutes: 5, quiz });
      assert.equal(r.status, 400, JSON.stringify(quiz));
    }
  }),
]);

await check('서버를 껐다 켜도 재료와 풀던 문제가 그대로다', async () => {
  const code = await make(teacher());
  const token = await login(server.url, code, '하람', 0);
  const a = await connect(server.url, code, token);
  const first = await ask(a);
  reply(a, first.id, 1, '7');
  await a.wait('result');
  const second = await ask(a);
  const { port, folder, stop } = server;
  await stop({ keep: true });
  server = await startServer({ port, folder });
  const b = await connect(server.url, code, token);
  assert.deepEqual(await stock(b), { blocks: 40, bait: 4 });
  assert.deepEqual(await ask(b), second);
});

await check('재료 표가 생기기 전에 만든 반도 처음 재료를 가지고 열린다', async () => {
  const code = await make();
  const token = await login(server.url, code, '하람', 0);
  const { port, folder, stop } = server;
  await stop({ keep: true });
  let old = 0;
  for (const file of readdirSync(folder, { recursive: true }).filter((f) => f.endsWith('.sqlite'))) {
    const db = new DatabaseSync(path(folder, file));
    if (db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'stock'").get()) {
      for (const t of ['stock', 'quiz', 'finished', 'problems', 'quiz_setup', 'bridge']) db.exec(`DROP TABLE ${t}`);
      for (const t of ['opened_houses', 'locks', 'problem_ids']) db.exec(`DROP TABLE ${t}`);
      db.exec('ALTER TABLE info DROP COLUMN opening; ALTER TABLE info DROP COLUMN opened_at');
      old++;
    }
    db.close();
  }
  assert.ok(old > 0);
  server = await startServer({ port, folder });
  const a = await connect(server.url, code, token);
  assert.deepEqual(await stock(a), { blocks: 20, bait: 3 });
  assert.equal((await ask(a)).id, 1);
});

await server.stop();
process.exit();
