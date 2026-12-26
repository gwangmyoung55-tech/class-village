import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join as path } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { connect, join, sleep } from './client.mjs';
import { check, makeClass, startServer } from './start.mjs';

let server = await startServer();
const names = ['하람', '도윤', '서아'];
const make = () => makeClass(server.url, names);
const enter = (code, i) => join(server.url, code, names[i], i);
const last = (c, t) => c.of(t).at(-1);
const settle = () => sleep(300);
const build = (c, x, y, z, block) => c.send({ t: 'build', n: (c.n = (c.n ?? 0) + 1), x, y, z, block });
const blocks = (c) => last(c, 'stock').blocks;
const answered = (c) => c.wait('stock', (m) => m.n === c.n, 10_000).then(settle);
const cellsOf = (c) => c.of('built').flatMap((m) => m.cells);
const place = (m) => ({ x: m.x, z: m.z });
// 집터 앞에서 바로 닿는 칸들
const NEAR = [1, 2, 3, 4, 5];

await Promise.all([
  check('놓으면 1개를 쓰고 부수면 돌려받으며, 친구에게 바로 보인다', async () => {
    const code = await make();
    const [a, b] = [await enter(code, 0), await enter(code, 1)];
    assert.deepEqual(last(a, 'welcome').houses, Array(30).fill(''));
    a.send({ t: 'home' });
    const home = await a.wait('fix');
    await b.wait('moves', (m) => m.moves.some(([id, x, z]) => id === 0 && x === home.x && z === home.z));
    build(a, 3, 0, 11, 1);
    await b.wait('built');
    assert.deepEqual(cellsOf(b), [[0, 3, 0, 11, 1]]);
    await settle();
    assert.equal(blocks(a), 19);
    assert.equal(last(a, 'stock').n, a.n);
    assert.equal(b.of('stock').length, 1);
    build(a, 3, 0, 11, 2); // 이미 찬 칸
    const no = await a.wait('refused');
    assert.deepEqual([no.block, no.reason], [1, 'other']);
    build(a, 3, 0, 11, 0);
    build(a, 3, 0, 11, 0); // 빈 칸 부수기
    await settle();
    assert.equal(blocks(a), 20);
    assert.deepEqual(cellsOf(b).at(-1), [0, 3, 0, 11, 0]);
    // 문과 높은 곳도 된다
    build(a, 4, 9, 11, 5);
    await settle();
    const late = await enter(code, 2);
    assert.notEqual(last(late, 'welcome').houses[0], '');
    assert.equal(last(late, 'welcome').houses[1], '');
  }),

  check('한꺼번에 많이 보내도 가진 만큼만 놓인다', async () => {
    const code = await make();
    const a = await enter(code, 0);
    a.send({ t: 'home' });
    await a.wait('fix');
    for (let i = 0; i < 100; i++) build(a, NEAR[i % 5], Math.floor(i / 5) % 10, 11 - Math.floor(i / 50), 1);
    await answered(a);
    assert.equal(blocks(a), 0);
    assert.equal(last(a, 'stock').n, a.n);
    assert.equal(cellsOf(a).filter((c) => c[4] === 1).length, 20);
    assert.ok(a.of('refused').some((m) => m.reason === 'stock' && m.block === 0));
    assert.equal(a.of('refused').length, 80);
  }),

  check('놓고 부수기를 끝없이 되풀이하면 멈추게 하고, 심하면 연결을 끊는다', async () => {
    const a = await enter(await make(), 0);
    a.send({ t: 'home' });
    await a.wait('fix');
    for (let i = 0; i < 120; i++) build(a, 3, 0, 11, i % 2 ? 0 : 1);
    await answered(a);
    assert.ok(cellsOf(a).length <= 70, `${cellsOf(a).length}번 저장함`);
    assert.ok(a.of('refused').some((m) => m.reason === 'busy'));
    assert.equal(last(a, 'stock').n, 120);
    for (let i = 0; i < 3000; i++) a.send({ t: 'move', x: 0, z: 0, heading: 0 });
    for (let i = 0; i < 100 && !a.closed; i++) await sleep(50);
    assert.equal(a.closed, true);
  }),

  check('남의 집터, 먼 곳, 집터 밖, 없는 블록은 바뀌지 않는다', async () => {
    const code = await make();
    const [a, b] = [await enter(code, 0), await enter(code, 1)];
    build(a, 3, 0, 11, 1); // 아직 광장에 있다
    assert.equal((await a.wait('refused')).reason, 'other');
    a.send({ t: 'home' });
    await a.wait('fix');
    build(a, 3, 0, 2, 1); // 집터 안이지만 멀다
    for (const bad of [{ x: 12 }, { y: 10 }, { z: -1 }, { block: 7 }, { x: 3.5 }, { x: null }])
      a.send({ t: 'build', n: 1, x: 3, y: 0, z: 11, block: 1, ...bad });
    a.send({ t: 'build', n: 1, plot: 1, x: 3, y: 0, z: 11, block: 1 }); // 집터 번호는 무시된다
    await settle();
    assert.deepEqual(cellsOf(b), [[0, 3, 0, 11, 1]]);
    assert.equal(a.closed, false);
  }),

  check('친구가 서 있는 자리에는 놓을 수 없고, 막힌 자리에서 다시 들어오면 집 앞에서 시작한다', async () => {
    const code = await make();
    const [a, b] = [await enter(code, 0), await enter(code, 1)];
    a.send({ t: 'home' });
    b.send({ t: 'home' });
    const home = await a.wait('fix');
    const bHome = await b.wait('fix');
    // 도윤이 하람의 집터로 걸어온다
    let at = { ...bHome };
    const goal = { x: home.x, z: home.z - 1 };
    while (Math.hypot(goal.x - at.x, goal.z - at.z) > 0.01) {
      const d = Math.hypot(goal.x - at.x, goal.z - at.z);
      const s = Math.min(0.4, d) / d;
      at = { ...at, x: at.x + (goal.x - at.x) * s, z: at.z + (goal.z - at.z) * s };
      b.send({ t: 'move', x: at.x, z: at.z, heading: 0 });
      await sleep(100);
    }
    await settle();
    build(a, 3, 0, 11, 1);
    assert.equal((await a.wait('refused')).reason, 'person');
    assert.equal(blocks(a), 20);
    build(a, 3, 2, 11, 1); // 머리 위는 괜찮다
    build(a, 3, 0, 11, 5); // 문도 괜찮다
    await settle();
    assert.equal(blocks(a), 18);
    b.close();
    await a.wait('left');
    build(a, 3, 1, 11, 1);
    await settle();
    const again = await connect(server.url, code, b.token);
    const me = last(again, 'welcome').people.find((p) => p.id === 1);
    assert.deepEqual(place(me), place(bHome));
  }),
]);

await check('서버를 껐다 켜도 집이 그대로이고, 집 표가 없던 반도 열린다', async () => {
  const code = await make();
  const a = await enter(code, 0);
  a.send({ t: 'home' });
  await a.wait('fix');
  for (const x of NEAR) build(a, x, 1, 11, 6);
  await settle();
  const { port, folder, stop } = server;
  await stop({ keep: true });
  server = await startServer({ port, folder });
  const b = await connect(server.url, code, a.token);
  assert.equal(blocks(b), 15);
  const house = last(b, 'welcome').houses[0];
  assert.match(house, /5G/);
  b.send({ t: 'home' });
  await b.wait('fix');
  build(b, 3, 1, 11, 0);
  await settle();
  assert.equal(blocks(b), 16);

  // 저장이 안 되면(무료 한도를 다 쓰는 등) 화면에도 남기지 않고 재료도 그대로다
  await server.stop({ keep: true });
  const change = (sql) => {
    for (const file of readdirSync(folder, { recursive: true }).filter((f) => f.endsWith('.sqlite'))) {
      const db = new DatabaseSync(path(folder, file));
      if (db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'houses'").get()) db.exec(sql);
      db.close();
    }
  };
  change("CREATE TRIGGER full BEFORE INSERT ON houses BEGIN SELECT RAISE(ABORT, 'full'); END");
  server = await startServer({ port, folder });
  const f = await connect(server.url, code, a.token);
  f.send({ t: 'home' });
  await f.wait('fix');
  build(f, 3, 0, 11, 1);
  const no = await f.wait('refused');
  assert.deepEqual([no.block, no.reason], [0, 'save']);
  await settle();
  assert.equal(blocks(f), 16);
  assert.equal(f.of('built').length, 0);

  await server.stop({ keep: true });
  change('DROP TRIGGER full');
  for (const file of readdirSync(folder, { recursive: true }).filter((f) => f.endsWith('.sqlite'))) {
    const db = new DatabaseSync(path(folder, file));
    db.exec('DROP TABLE IF EXISTS houses');
    db.close();
  }
  server = await startServer({ port, folder });
  const c = await connect(server.url, code, a.token);
  assert.equal(last(c, 'welcome').houses[0], '');
  c.send({ t: 'home' });
  await c.wait('fix');
  build(c, 3, 0, 11, 1);
  await settle();
  assert.equal(blocks(c), 15);
});

await server.stop();
process.exit();
