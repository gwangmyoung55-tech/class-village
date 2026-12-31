import assert from 'node:assert/strict';
import { connect, join, sleep } from './client.mjs';
import { changeSaved, check, makeClass, startServer } from './start.mjs';

let server = await startServer();
const names = ['하람', '도윤', '서아'];
const last = (c, t) => c.of(t).at(-1);
const settle = () => sleep(300);
const bridge = async (c) => (await settle(), [...c.of('welcome'), ...c.of('bridge')].at(-1).bridge);
const stock = async (c) => (await settle(), (({ blocks, gifts }) => [blocks, gifts])(last(c, 'stock')));
const give = async (c, blocks) => {
  const n = (c.gives = (c.gives ?? 0) + 1);
  c.send({ t: 'give', n, blocks });
  return c.wait('gave', (m) => m.n === n);
};
// 셋 모두 다리 앞에서 시작하게 저장된 자리를 고친다.
const codes = [];
for (let i = 0; i < 3; i++) codes.push(await makeClass(server.url, names));
const { port, folder } = server;
const restart = async (sql) => {
  await server.stop({ keep: true });
  if (sql) changeSaved(folder, sql);
  server = await startServer({ port, folder });
};
await restart('UPDATE students SET x = 51, z = id - 1');
const enter = (code, i) => join(server.url, code, names[i], i);

await Promise.all([
  check('블록을 보태면 모두의 화면에 반 전체의 수만 보이고, 한 번 열릴 때 10개까지다', async () => {
    const [a, b] = [await enter(codes[0], 0), await enter(codes[0], 1)];
    assert.deepEqual(await bridge(b), { given: 0, need: 60 });
    assert.deepEqual(await stock(a), [20, 10]);
    assert.equal((await give(a, 1)).blocks, 1);
    assert.equal((await give(a, 5)).blocks, 5);
    assert.deepEqual(await bridge(b), { given: 6, need: 60 });
    assert.equal((await give(a, 10)).blocks, 4);
    const no = await give(a, 1);
    assert.deepEqual([no.blocks, no.why], [0, 'limit']);
    assert.deepEqual(await stock(a), [10, 0]);
    assert.deepEqual(await stock(b), [20, 10]);
    assert.deepEqual(Object.keys(last(b, 'bridge')).sort(), ['at', 'bridge', 't']);
    assert.equal(b.of('gave').length, 0);
    a.close();
    const again = await connect(server.url, codes[0], a.token);
    assert.deepEqual(await stock(again), [10, 0]);
  }),

  check('한꺼번에 여러 번 보내거나 멀리서 보내도 몫을 넘지 못한다', async () => {
    const a = await enter(codes[1], 0);
    const got = await Promise.all(Array.from({ length: 30 }, () => give(a, 3)));
    assert.equal(got.reduce((sum, m) => sum + m.blocks, 0), 10);
    a.send({ t: 'give', n: 99, blocks: 11 });
    a.send({ t: 'give', n: 99, blocks: -5 });
    assert.deepEqual(await stock(a), [10, 0]);
    assert.deepEqual(await bridge(a), { given: 10, need: 60 });
    const b = await enter(codes[1], 1);
    b.send({ t: 'home' });
    await b.wait('fix');
    assert.equal((await give(b, 1)).why, 'place');
  }),
]);

await check('다시 열리면 또 보탤 수 있고, 가진 것보다 많이 내지 못하며, 시작할 때의 학생 수로 굳는다', async () => {
  await restart(`
    UPDATE info SET opening = opening + 1;
    UPDATE stock SET blocks = 4 WHERE student = 0;
    INSERT INTO students SELECT 3, '지우', salt, pin, hair, shirt, x, z, heading, 0, NULL, style, outfit, hat, face, back FROM students WHERE id = 0;
    INSERT INTO stock (student, blocks, bait) VALUES (3, 20, 1)`);
  const a = await enter(codes[1], 0);
  assert.deepEqual(await stock(a), [4, 10]);
  assert.equal((await give(a, 10)).blocks, 4);
  assert.equal((await give(a, 1)).why, 'stock');
  assert.deepEqual(await stock(a), [0, 6]);
  assert.deepEqual(await bridge(a), { given: 14, need: 60 });
  // 아직 시작하지 않은 반은 지금 학생 수로 보인다
  const c = await enter(codes[2], 2);
  assert.deepEqual(await bridge(c), { given: 0, need: 80 });
});

await check('저장이 안 되면 블록도 다리도 그대로다', async () => {
  await restart("CREATE TRIGGER full BEFORE UPDATE ON bridge BEGIN SELECT RAISE(ABORT, 'full'); END");
  const b = await enter(codes[1], 1);
  assert.equal((await give(b, 5)).why, 'save');
  assert.deepEqual(await stock(b), [20, 10]);
  assert.deepEqual(await bridge(b), { given: 14, need: 60 });
});

await check('마지막 블록을 여럿이 보태도 넘치지 않고, 완성되면 건너가 그곳 물고기를 잡는다', async () => {
  await restart(`DROP TRIGGER full; UPDATE bridge SET given = 53, need = 60; UPDATE stock SET bait = 1;
    UPDATE students SET x = 61, z = -8 WHERE id = 3`);
  const [a, b, c] = [await enter(codes[1], 1), await enter(codes[1], 2), await enter(codes[1], 0)];
  // 아직 열리지 않아 강으로 들어갈 수 없다
  b.send({ t: 'move', x: 52.5, z: 0, heading: 0 });
  await b.wait('fix');
  const got = await Promise.all([give(a, 10), give(b, 10)]);
  assert.deepEqual(got.map((m) => m.blocks), [7, 0]);
  assert.equal(got[1].why, 'done');
  assert.deepEqual(await bridge(c), { given: 60, need: 60 });
  assert.equal((await stock(b))[0], 20);
  // 걸어서 건넌다
  let at = { x: 51, z: 1, heading: 0 };
  const fixes = b.of('fix').length;
  for (const goal of [{ x: 61, z: 0 }, { x: 61, z: -8 }])
    for (;;) {
      const d = Math.hypot(goal.x - at.x, goal.z - at.z);
      if (d < 0.01) break;
      const s = Math.min(0.45, d) / d;
      at = { x: at.x + (goal.x - at.x) * s, z: at.z + (goal.z - at.z) * s, heading: 0 };
      b.send({ t: 'move', ...at });
      await sleep(90);
    }
  await settle();
  assert.equal(b.of('fix').length, fixes);
  b.send({ t: 'cast', n: 1 });
  await b.wait('bite', undefined, 8000);
  b.send({ t: 'hook', n: 1 });
  assert.notEqual((await b.wait('fished')).fish, null);
  b.close();
  await settle();
  // 껐다 켜도 열려 있고 강 건너에서 이어진다
  await restart();
  const again = await connect(server.url, codes[1], b.token);
  const me = last(again, 'welcome').people.find((p) => p.id === 2);
  assert.ok(Math.abs(me.x - 61) < 0.1 && Math.abs(me.z + 8) < 0.1, JSON.stringify(me));
  assert.deepEqual(await bridge(again), { given: 60, need: 60 });
});

await check('5단계에서 만든 반도 가진 것을 지닌 채 열린다', async () => {
  await restart(`DROP TABLE bridge; ALTER TABLE info DROP COLUMN opening; ALTER TABLE stock DROP COLUMN gave;
    ALTER TABLE stock DROP COLUMN gave_opening; UPDATE stock SET blocks = 7; DELETE FROM students WHERE id = 3;
    UPDATE students SET x = 51, z = 0`);
  const a = await enter(codes[0], 0);
  assert.deepEqual(await stock(a), [7, 10]);
  assert.deepEqual(await bridge(a), { given: 0, need: 60 });
  assert.equal((await give(a, 2)).blocks, 2);
});

await server.stop();
process.exit();
