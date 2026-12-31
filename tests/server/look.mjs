import assert from 'node:assert/strict';
import { connect } from './client.mjs';
import { changeSaved, check, makeClass, pinOf, post, startServer } from './start.mjs';

let server = await startServer();
const { port, folder } = server;
const BARE = { hat: -1, face: -1, back: -1 };
const names = ['하람', '도윤', '서아'];
const restart = async (sql) => {
  await server.stop({ keep: true });
  if (sql) changeSaved(folder, sql);
  server = await startServer({ port, folder });
};
/** i번 아이가 모습을 골라 들어갔을 때 모두에게 보이는 모습 */
async function lookAfter(code, i, look) {
  const { status, json } = await post(`${server.url}/api/class/${code}/enter`, { name: names[i], pin: pinOf(i), look });
  assert.equal(status, 200);
  const c = await connect(server.url, code, json.token);
  const { you, people } = await c.wait('welcome');
  c.close();
  return people.find((p) => p.id === you).look;
}
const code = await makeClass(server.url, names);

await check('고른 것만 바뀌고 나머지는 지난번 그대로다', async () => {
  assert.deepEqual(await lookAfter(code, 0, { style: 4, hair: 1, outfit: 3, shirt: 6 }), { style: 4, hair: 1, outfit: 3, shirt: 6, ...BARE });
  assert.deepEqual(await lookAfter(code, 0, { style: 0 }), { style: 0, hair: 1, outfit: 3, shirt: 6, ...BARE });
  // 전에 열어 둔 화면은 색 두 가지만 보낸다
  assert.deepEqual(await lookAfter(code, 0, { hair: 0, shirt: 2 }), { style: 0, hair: 0, outfit: 3, shirt: 2, ...BARE });
  assert.deepEqual(await lookAfter(code, 0), { style: 0, hair: 0, outfit: 3, shirt: 2, ...BARE });
});

await check('머리 모양과 옷이 없던 예전 반도 색을 지키고, 다시 켜도 고른 모습이 남는다', async () => {
  await restart(`
    ALTER TABLE students DROP COLUMN style;
    ALTER TABLE students DROP COLUMN outfit;
    UPDATE students SET hair = 3, shirt = 5 WHERE id = 1`);
  const old = await lookAfter(code, 1);
  assert.deepEqual([old.hair, old.shirt], [3, 5]);
  assert.equal(old.style, 1);
  await lookAfter(code, 1, { style: 5, outfit: 0 });
  await restart();
  assert.deepEqual(await lookAfter(code, 1), { style: 5, hair: 3, outfit: 0, shirt: 5, ...BARE });
});

await server.stop();
process.exit();
