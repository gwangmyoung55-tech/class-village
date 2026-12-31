import assert from 'node:assert/strict';
import { connect, join, sleep } from './client.mjs';
import { changeSaved, check, makeClass, startServer } from './start.mjs';

let server = await startServer();
const names = ['하람', '도윤', '서아'];
const make = () => makeClass(server.url, names);
const last = (c, t) => c.of(t).at(-1);
const settle = () => sleep(300);
const stock = async (c) => (await settle(), (({ blocks, bait, colors, fish }) => ({ blocks, bait, colors, fish }))(last(c, 'stock')));
const cast = (c) => c.send({ t: 'cast', n: (c.n = (c.n ?? 0) + 1) });
const hook = (c) => c.send({ t: 'hook', n: c.n });
const bite = (c) => c.wait('bite', (m) => m.n === c.n, 8000);
const fished = (c) => c.wait('fished', (m) => m.n === c.n, 5000);
const trade = async (c, fish) => {
  const n = (c.trades = (c.trades ?? 0) + 1);
  c.send({ t: 'trade', n, fish });
  return c.wait('traded', (m) => m.n === n);
};
const sum = (list) => list.reduce((a, b) => a + b, 0);

// 걸어가는 시간을 아끼려고, 서버를 꺼 둔 사이 저장된 자리를 고쳐 둔다. 하람은 낚시터, 도윤은 교환대, 서아는 광장
const codes = await Promise.all(Array.from({ length: 7 }, make));
const { port, folder } = server;
const restart = async (sql) => {
  await server.stop({ keep: true });
  if (sql) changeSaved(folder, sql);
  server = await startServer({ port, folder });
};
await restart(`
  UPDATE students SET x = 51, z = 9 WHERE id = 0;
  UPDATE students SET x = 6, z = -6 WHERE id = 1;
  UPDATE stock SET bait_opening = 99;
  UPDATE stock SET bait = 3 WHERE student = 0;
  UPDATE stock SET fish = '[2,1,1,0,0,1]' WHERE student = 1;
  UPDATE students SET x = 6, z = -7.2 WHERE id = 2;
`);
const enter = (code, i) => join(server.url, code, names[i], i);

await Promise.all([
  check('찌가 가라앉은 뒤 당기면 미끼 1개로 물고기 1마리를 잡는다', async () => {
    const [a, c] = [await enter(codes[0], 0), await enter(codes[0], 1)];
    assert.deepEqual(await stock(a), { blocks: 20, bait: 3, colors: 0, fish: [0, 0, 0, 0, 0, 0] });
    const from = Date.now();
    cast(a);
    await bite(a);
    assert.ok(Date.now() - from >= 1900, '너무 빨리 묾');
    assert.ok(!a.of('fished').length && !/fish"/.test(JSON.stringify(a.of('bite'))), '무엇이 물었는지 미리 알려 줌');
    await sleep(900); // 느린 인터넷
    hook(a);
    const { fish } = await fished(a);
    assert.ok(fish >= 0 && fish <= 3, `다리 건너 물고기 ${fish}`);
    hook(a);
    const s = await stock(a);
    assert.equal(s.bait, 2);
    assert.equal(sum(s.fish), 1);
    assert.equal(s.fish[fish], 1);
    assert.equal(c.of('stock').length, 1);
    assert.equal(c.of('bite').length + c.of('fished').length, 0);
  }),

  check('너무 일찍 당기거나 늦으면 놓치고 미끼는 그대로다', async () => {
    const a = await enter(codes[1], 0);
    for (let i = 0; i < 20; i++) {
      cast(a);
      hook(a);
    }
    assert.deepEqual((await fished(a)).why, 'early');
    cast(a);
    await bite(a);
    assert.equal((await fished(a)).why, 'late');
    hook(a);
    const s = await stock(a);
    assert.deepEqual([s.bait, sum(s.fish)], [3, 0]);
  }),

  check('미끼가 없거나 낚시터가 아니면 던질 수 없고, 가진 미끼보다 많이 잡지 못한다', async () => {
    const [a, c] = [await enter(codes[2], 0), await enter(codes[2], 2)];
    cast(c);
    assert.equal((await fished(c)).why, 'place');
    for (let i = 0; i < 3; i++) {
      cast(a);
      cast(a); // 두 번 던져도 하나만 남는다
      await bite(a);
      hook(a);
      assert.notEqual((await fished(a)).fish, null);
    }
    cast(a);
    assert.equal((await fished(a)).why, 'bait');
    const s = await stock(a);
    assert.deepEqual([s.bait, sum(s.fish)], [0, 3]);
  }),

  check('던져 놓고 집에 가거나 끊겨도 미끼를 잃지 않고 다시 던질 수 있다', async () => {
    const a = await enter(codes[3], 0);
    cast(a);
    a.close();
    await sleep(200);
    const b = await connect(server.url, codes[3], a.token);
    await sleep(6500);
    assert.equal(b.of('bite').length + b.of('fished').length, 0);
    assert.equal((await stock(b)).bait, 3);
    cast(b);
    b.send({ t: 'home' });
    await b.wait('fix');
    hook(b);
    assert.equal((await fished(b)).fish, null);
    assert.equal((await stock(b)).bait, 3);
  }),

  check('교환대에서 물고기를 색 블록으로 바꾸고, 없는 물고기나 다른 곳에서는 안 된다', async () => {
    const [b, c] = [await enter(codes[4], 1), await enter(codes[4], 2)];
    assert.equal((await trade(b, 3)).why, 'none');
    assert.equal((await trade(b, 0)).colors, 5);
    assert.deepEqual(await stock(b), { blocks: 20, bait: 1, colors: 5, fish: [1, 1, 1, 0, 0, 1] });
    const many = await Promise.all(Array.from({ length: 10 }, () => trade(b, null)));
    assert.deepEqual(many.map((m) => m.colors).sort((x, y) => y - x).slice(0, 2), [5 + 5 + 10 + 20, 0]);
    assert.deepEqual(await stock(b), { blocks: 20, bait: 1, colors: 45, fish: [0, 0, 0, 0, 0, 0] });
    assert.equal((await trade(c, null)).why, 'place');
  }),

  check('인터넷이 멈췄다 이어져 밀린 메시지가 한꺼번에 와도 교환과 낚시에 답한다', async () => {
    const [a, b] = [await enter(codes[6], 0), await enter(codes[6], 1)];
    for (let i = 0; i < 150; i++) b.send({ t: 'move', x: 6, z: -6, heading: i / 10 });
    assert.equal((await trade(b, 0)).colors, 5);
    for (let i = 0; i < 150; i++) a.send({ t: 'move', x: 51, z: 9, heading: i / 10 });
    cast(a);
    hook(a);
    assert.equal((await fished(a)).why, 'early');
  }),

  check('교환대가 생긴 자리에 있던 아이는 집 앞에서 시작한다', async () => {
    const c = await enter(codes[6], 2);
    const { x, z } = last(c, 'welcome').people.find((p) => p.id === 2);
    assert.ok(z < -20, `${x}, ${z}`);
  }),

  check('색 블록은 색 블록으로 셈하고 돌려받는다', async () => {
    const b = await enter(codes[5], 1);
    await trade(b, 0);
    b.send({ t: 'home' });
    await b.wait('fix');
    let n = 0;
    const build = (x, y, block) => b.send({ t: 'build', n: ++n, x, y, z: 11, block });
    for (let y = 0; y < 7; y++) build(3, y, 7 + (y % 6));
    let s = await stock(b);
    assert.deepEqual([s.blocks, s.colors], [20, 0]);
    assert.deepEqual(b.of('refused').map((m) => m.reason), ['stock', 'stock']);
    build(4, 0, 1);
    build(3, 0, 0);
    build(4, 0, 0);
    build(4, 0, 2);
    s = await stock(b);
    assert.deepEqual([s.blocks, s.colors], [19, 1]);
  }),
]);

await check('껐다 켜도 그대로이고, 저장이 안 되면 미끼도 물고기도 그대로다', async () => {
  const before = await enter(codes[2], 0);
  const kept = await stock(before);
  assert.equal(sum(kept.fish), 3);
  await restart("UPDATE stock SET bait = 2 WHERE student = 0; CREATE TRIGGER full BEFORE UPDATE ON stock BEGIN SELECT RAISE(ABORT, 'full'); END");
  const a = await connect(server.url, codes[2], before.token);
  assert.deepEqual((await stock(a)).fish, kept.fish);
  cast(a);
  await bite(a);
  hook(a);
  assert.equal((await fished(a)).why, 'save');
  const s = await stock(a);
  assert.deepEqual([s.bait, sum(s.fish)], [2, 3]);
});

await check('4단계에서 만든 반도 재료를 지닌 채 열린다', async () => {
  await restart('DROP TRIGGER full; ALTER TABLE stock DROP COLUMN fish; ALTER TABLE stock DROP COLUMN colors; UPDATE stock SET blocks = 7');
  const a = await enter(codes[0], 0);
  assert.deepEqual(await stock(a), { blocks: 7, bait: 2, colors: 0, fish: [0, 0, 0, 0, 0, 0] });
});

await server.stop();
process.exit();
