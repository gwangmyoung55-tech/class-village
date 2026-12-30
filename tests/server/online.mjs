// 인터넷에 올린 서버처럼 DEV_TOOLS 없이 켠다
import assert from 'node:assert/strict';
import { check, startServer } from './start.mjs';

const key = 'k'.repeat(43);
const [locked, server] = await Promise.all([
  startServer({ devTools: false }),
  startServer({ devTools: false, vars: { CLASS_KEY: key } }),
]);
const make = (url, headers = {}) =>
  fetch(`${url}/dev/class`, {
    method: 'POST', headers,
    body: JSON.stringify({ name: '시험 반', students: [{ name: '하람', pin: '4821' }], openMinutes: 5 }),
  });

await check('열쇠가 맞을 때만 반을 만든다', async () => {
  assert.equal((await make(server.url)).status, 404);
  assert.equal((await make(server.url, { 'x-class-key': 'x'.repeat(43) })).status, 404);
  assert.equal((await make(server.url, { 'x-class-key': key })).status, 200);
  // 열쇠를 정해 두지 않은 서버에서는 무엇을 보내도 만들 수 없다
  for (const guess of [key, '', 'undefined']) assert.equal((await make(locked.url, { 'x-class-key': guess })).status, 404);
});

await check('반 코드를 마구 찍으면 막는다', async () => {
  const count = {};
  // 1분마다 새로 세므로, 도중에 1분이 바뀌더라도 막힐 때까지 보낸다
  for (let i = 0; i < 52 && !(count[429] >= 50); i++) {
    const all = await Promise.all(Array.from({ length: 50 }, () => fetch(`${server.url}/api/class/ZZZZZZ`)));
    for (const r of all) count[r.status] = (count[r.status] ?? 0) + 1;
  }
  assert.ok(count[404] >= 500, JSON.stringify(count));
  assert.ok(count[429] >= 50, JSON.stringify(count));
  assert.equal((await fetch(server.url)).status, 200);
});

await Promise.all([locked.stop(), server.stop()]);
process.exit();
