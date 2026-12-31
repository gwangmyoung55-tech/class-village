import assert from 'node:assert/strict';
import { join, sleep } from './client.mjs';
import { changeSaved, check, makeClass, startServer } from './start.mjs';

let server = await startServer();
const names = ['하람', '도윤', '서아', '지우', '민준'];
const [STRAW, CROWN, GLASSES, FISHER, BUILDER, EXPLORER, BALLOON] = [3, 6, 7, 12, 13, 14, 15];
const codes = [];
for (let i = 0; i < 7; i++) codes.push(await makeClass(server.url, names));
const { port, folder } = server;
const restart = async (sql) => {
  await server.stop({ keep: true });
  if (sql) changeSaved(folder, sql);
  server = await startServer({ port, folder });
};
const last = (c, t) => c.of(t).at(-1);
const settle = () => sleep(300);
const fish = async (c) => (await settle(), last(c, 'stock').fish);
const buy = async (c, item) => {
  const n = (c.buys = (c.buys ?? 0) + 1);
  c.send({ t: 'buy', n, item });
  return c.wait('bought', (m) => m.n === n);
};
const enter = async (code, i) => {
  const c = await join(server.url, code, names[i], i);
  await c.wait('items');
  c.look = c.of('welcome')[0].people.find((p) => p.id === i).look;
  return c;
};
// 옷가게 앞에서 시작한다. 하람은 물고기가 많고 도윤은 하나, 서아는 없다.
await restart(`
  UPDATE students SET x = -6, z = -5 WHERE id < 3;
  UPDATE stock SET fish = '[2,1,1,0,0,0]' WHERE student = 0;
  UPDATE stock SET fish = '[1,0,0,0,0,0]' WHERE student = 1`);

await Promise.all([
  check('물고기로 바꾸면 곧바로 입고 친구에게 보이며, 가진 수는 친구에게 보내지 않는다', async () => {
    const [a, b] = [await enter(codes[0], 0), await enter(codes[0], 1)];
    assert.deepEqual(await buy(a, STRAW), { ...(last(a, 'bought')), item: STRAW });
    assert.equal(last(a, 'bought').why, undefined);
    assert.deepEqual(await fish(a), [1, 1, 1, 0, 0, 0]);
    assert.equal(last(b, 'look').id, 0);
    assert.equal(last(b, 'look').look.hat, STRAW);
    assert.ok(last(a, 'items').owned.includes(STRAW));
    assert.equal(b.of('items').length, 1);
    assert.ok(!last(b, 'items').owned.includes(STRAW));
    // 다시 바꿔도 물고기를 더 받지 않는다
    assert.equal((await buy(a, STRAW)).why, 'owned');
    assert.equal((await buy(a, CROWN)).why, undefined);
    assert.deepEqual(await fish(a), [1, 1, 0, 0, 0, 0]);
  }),

  check('한꺼번에 여러 번 눌러도 한 번만 바뀐다', async () => {
    const a = await enter(codes[1], 0);
    for (let n = 1; n <= 20; n++) a.send({ t: 'buy', n, item: GLASSES });
    await a.wait('bought', (m) => m.n === 20);
    assert.equal(a.of('bought').filter((m) => !m.why).length, 1);
    assert.deepEqual(await fish(a), [1, 1, 1, 0, 0, 0]);
  }),

  check('물고기가 모자라거나 가게 앞이 아니면 바꾸지 못한다', async () => {
    const [b, c, d] = [await enter(codes[2], 1), await enter(codes[2], 2), await enter(codes[2], 3)];
    assert.equal((await buy(b, 0)).why, 'fish');
    assert.equal((await buy(b, CROWN)).why, 'fish');
    assert.equal((await buy(c, STRAW)).why, 'fish');
    assert.equal((await buy(d, STRAW)).why, 'place');
    assert.deepEqual(await fish(b), [1, 0, 0, 0, 0, 0]);
  }),

  check('가진 것만 갈아입고, 다시 들어와도 그대로다', async () => {
    const [a, b] = [await enter(codes[3], 0), await enter(codes[3], 1)];
    await buy(a, GLASSES);
    const look = { ...a.look, style: 5, face: -1 };
    a.send({ t: 'wear', look });
    await b.wait('look', (m) => m.look.style === 5);
    const before = a.of('look').length;
    a.send({ t: 'wear', look: { ...look, hat: CROWN } });
    a.send({ t: 'wear', look: { ...look, outfit: 5 } });
    a.send({ t: 'wear', look: { ...look, style: 77 } });
    await settle();
    // 거절해도 보낼 때마다 지금 모습을 하나씩 돌려준다
    assert.deepEqual(a.of('look').slice(before).map((m) => m.look), [look, look, look]);
    assert.deepEqual(last(b, 'look').look, look);
    a.send({ t: 'wear', look: { ...look, face: GLASSES } });
    await b.wait('look', (m) => m.look.face === GLASSES && m.look.style === 5);
    a.close();
    await settle();
    assert.deepEqual((await enter(codes[3], 0)).look, { ...look, face: GLASSES });
  }),

  check('친구 집터 3곳에 가 보면 탐험가 모자를 받고, 내 집터와 빈 집터는 세지 않는다', async () => {
    const a = await enter(codes[4], 3);
    // 0~4번 집터는 북쪽에 나란히 있다. 앞길을 따라 걸어간다.
    let { x, z } = last(a, 'welcome').people.find((p) => p.id === 3);
    const walk = async (tx, tz) => {
      while (Math.hypot(tx - x, tz - z) > 0.01) {
        const d = Math.hypot(tx - x, tz - z);
        const step = Math.min(0.5, d);
        x += ((tx - x) / d) * step;
        z += ((tz - z) / d) * step;
        a.send({ t: 'move', x, z, heading: 0 });
        await sleep(100);
      }
    };
    const front = last(a, 'welcome');
    assert.ok(front);
    a.send({ t: 'home' });
    ({ x, z } = await a.wait('fix'));
    const z0 = z;
    await walk(x + 16, z0); // 4번
    assert.equal(a.of('items').length, 1);
    await walk(x - 32, z0); // 내 집터를 지나 2번
    assert.equal(a.of('items').length, 1);
    await walk(x - 16, z0); // 1번
    assert.deepEqual((await a.wait('items', (m) => m.won)).won, [EXPLORER]);
    a.close();
  }),
]);

await check('마을이 열릴 때마다 처음 들어온 순간에만 미끼 2개를 준다', async () => {
  const bait = async (i) => {
    const c = await enter(codes[5], i);
    await settle();
    c.close();
    return [last(c, 'stock').bait, c.of('present').length];
  };
  assert.deepEqual(await bait(0), [3, 1]);
  assert.deepEqual(await bait(0), [3, 0]);
  await restart('UPDATE info SET opening = opening + 1');
  assert.deepEqual(await bait(0), [5, 1]);
  assert.deepEqual(await bait(0), [5, 0]);
  assert.deepEqual(await bait(1), [3, 1]);
});

await check('저장에 실패하면 물고기도 소품도 그대로다', async () => {
  await restart(`CREATE TRIGGER full BEFORE INSERT ON items WHEN NEW.item = ${STRAW} BEGIN SELECT RAISE(ABORT, 'full'); END`);
  const a = await enter(codes[2], 1);
  assert.equal((await buy(a, STRAW)).why, 'save');
  assert.deepEqual(await fish(a), [1, 0, 0, 0, 0, 0]);
  assert.equal((await buy(a, GLASSES)).why, undefined);
  await restart('DROP TRIGGER full');
});

await check('집에 블록 50개를 놓으면 안전모를 받고, 다리가 완성되면 모두 풍선을 받는다', async () => {
  // 바닥을 한 줄 비워 둔 48개짜리 집. 두 개만 더 놓으면 된다
  await restart(`
    INSERT OR REPLACE INTO houses SELECT id, '48B' FROM students WHERE id = 4;
    UPDATE bridge SET given = 99, need = 100;
    UPDATE students SET x = 51, z = 0 WHERE id < 2`);
  const a = await enter(codes[6], 4);
  a.send({ t: 'home' });
  await a.wait('fix');
  const [b, c] = [await enter(codes[6], 0), await enter(codes[6], 1)];
  const count = last(a, 'welcome').houses[4];
  assert.ok(count.length > 0, '집을 읽음');
  let n = 0;
  for (const [x, z] of [[2, 11], [3, 11], [4, 11], [5, 11]]) {
    a.send({ t: 'build', n: ++n, x, y: 0, z, block: 1 });
    await a.wait('stock', (m) => m.n === n);
  }
  assert.deepEqual((await a.wait('items', (m) => m.won)).won, [BUILDER]);
  b.send({ t: 'give', n: 1, blocks: 1 });
  for (const one of [a, b, c]) assert.deepEqual((await one.wait('items', (m) => m.won?.includes(BALLOON))).won, [BALLOON]);
  // 나중에 온 아이도 받는다
  const d = await enter(codes[6], 2);
  assert.ok(last(d, 'items').won.includes(BALLOON));
});

await check('소품이 없던 예전 반도 가진 것을 지키고, 이미 해낸 아이는 소품을 받는다', async () => {
  await restart(`
    DROP TABLE items; DROP TABLE visits;
    ALTER TABLE stock DROP COLUMN bait_opening;
    ALTER TABLE students DROP COLUMN hat; ALTER TABLE students DROP COLUMN face; ALTER TABLE students DROP COLUMN back;
    UPDATE stock SET fish = '[0,2,0,0,0,0]', blocks = 7 WHERE student = 1;
    UPDATE stock SET fish = '[0,0,0,0,0,0]', colors = 0 WHERE student = 2`);
  const [b, c] = [await enter(codes[0], 1), await enter(codes[0], 2)];
  assert.deepEqual(last(b, 'items'), { ...last(b, 'items'), owned: [FISHER], won: [FISHER] });
  assert.deepEqual(last(c, 'items').owned, []);
  assert.deepEqual([last(b, 'stock').blocks, last(b, 'stock').fish], [7, [0, 2, 0, 0, 0, 0]]);
  assert.deepEqual([b.look.hat, b.look.face, b.look.back], [-1, -1, -1]);
});

await server.stop();
process.exit();
