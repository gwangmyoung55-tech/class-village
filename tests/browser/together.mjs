import assert from 'node:assert/strict';
import { makeClass, pinOf, startServer } from '../server/start.mjs';
import { check, launch, root } from './open.mjs';

let server = await startServer();
const browser = await launch();
const names = ['하람', '도윤', '서아'];
const size = { width: 640, height: 400 };

async function open(problems = []) {
  const context = await browser.newContext({ viewport: size });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('request', (r) => !r.url().startsWith(server.url) && !/^(blob|data):/.test(r.url()) && problems.push(r.url()));
  page.frames_ = [];
  page.on('websocket', (ws) => ws.on('framesent', (f) => page.frames_.push(f.payload)));
  await page.goto(server.url);
  return page;
}
// 키보드만으로 들어간다
async function enter(page, code, name, pin) {
  await page.getByLabel('반 코드').waitFor();
  await page.keyboard.type(code.toLowerCase());
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name, exact: true }).waitFor();
  for (let i = 0; i < names.indexOf(name); i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.getByLabel('비밀번호').waitFor();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.type(pin);
  await page.keyboard.press('Enter');
}
const inGame = (page) => page.getByRole('button', { name: /안녕!/ }).waitFor();
const people = (page) => page.evaluate(() =>
  window.__village.seen().people.map(({ id, name, x, z }) => ({ id, name, x, z })));
const sees = (page, count) => page.waitForFunction((n) => window.__village.seen().people.length === n, count, { timeout: 10_000 });

await check('키보드만으로 들어가 서로 보고, 걷고, 인사한다', async () => {
  const problems = [];
  const code = await makeClass(server.url, names);
  const [a, b] = await Promise.all([open(problems), open(problems)]);
  await enter(a, code, '하람', pinOf(0));
  await inGame(a);
  assert.ok(!a.frames_.some((f) => String(f).includes('move')), '입장 화면의 방향키가 이동으로 전해짐');
  await enter(b, code, '도윤', pinOf(1));
  await inGame(b);
  await Promise.all([sees(a, 1), sees(b, 1)]);
  assert.equal((await people(a))[0].name, '도윤');
  const [before] = await people(b);
  assert.equal(before.name, '하람');
  await a.keyboard.down('ArrowUp');
  await a.waitForTimeout(1300);
  await a.keyboard.up('ArrowUp');
  await a.waitForTimeout(600);
  const [after] = await people(b);
  assert.ok(Math.hypot(after.x - before.x, after.z - before.z) >= 3, JSON.stringify({ before, after }));
  const mine = await a.evaluate(() => window.__village.player);
  assert.ok(Math.hypot(after.x - mine.x, after.z - mine.z) < 0.01, '멈춘 자리가 다름');
  await a.keyboard.press('1');
  await b.waitForFunction(() => window.__village.seen().phraseOf(0) === '안녕!');
  await b.setViewportSize({ width: 1366, height: 768 });
  await b.waitForTimeout(500);
  await b.screenshot({ path: root + 'test-results/together.png' });
  assert.deepEqual(problems, []);
  await Promise.all([a.context().close(), b.context().close()]);
});

await check('잘못되면 이유를 알려 준다', async () => {
  const [code, closed, soon] = await Promise.all([
    makeClass(server.url, names), makeClass(server.url, names, 0), makeClass(server.url, names, 20 / 60)]);
  const page = await open();
  await page.route('**/api/class/*', (r) => r.fulfill({ status: 429, body: '{}' }), { times: 1 });
  await page.getByLabel('반 코드').fill('ZZZZZZ');
  await page.keyboard.press('Enter');
  await page.getByText('1분 뒤에 다시 해 주세요').waitFor();
  await page.keyboard.press('Enter');
  await page.getByText('반 코드를 다시 확인해 주세요').waitFor();
  await page.getByLabel('반 코드').fill(closed);
  await page.keyboard.press('Enter');
  await page.getByText('지금은 마을이 쉬는 시간이에요').waitFor();
  await page.reload();
  await enter(page, code, '서아', '9999');
  for (let i = 0; i < 5; i++) {
    await page.getByText('비밀번호가 맞지 않아요').waitFor();
    await page.getByLabel('비밀번호').fill('9999');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
  }
  await page.getByText('5분 뒤에 다시 해 주세요').waitFor();
  await page.reload();
  await enter(page, soon, '하람', pinOf(0));
  await inGame(page);
  await page.getByText('지금은 마을이 쉬는 시간이에요').waitFor({ timeout: 25_000 });
  await page.context().close();
});

await check('입장 화면에서 막히지 않는다', async () => {
  const code = await makeClass(server.url, names);
  const page = await open();
  await page.getByLabel('반 코드').fill('ㅁㅠㅊ234');
  await page.keyboard.press('Enter');
  await page.getByText('한/영 키를 눌러').waitFor();
  await page.getByLabel('반 코드').fill('');
  await enter(page, code, '하람', '12');
  const pin = page.getByLabel('비밀번호');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await pin.evaluate((e) => e.selectionStart), 1);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await page.getByRole('radio', { name: '단발', checked: true }).waitFor();
  await page.context().setOffline(true);
  await page.locator('#pin-back').click();
  await page.getByRole('button', { name: '도윤', exact: true }).waitFor();
  await page.context().close();
});

await check('키보드로 고른 모습이 미리보기와 친구 화면에 보이고, 고른 것만 바뀐다', async () => {
  const problems = [];
  const code = await makeClass(server.url, names);
  const [friend, page] = [await open(problems), await open(problems)];
  await enter(friend, code, '도윤', pinOf(1));
  await inGame(friend);
  const lookOf = (id) => friend.evaluate((id) => window.__village.seen().people.find((p) => p.id === id)?.look, id);
  const canvas = page.locator('#look-canvas');
  await enter(page, code, '서아', '');
  await page.keyboard.press('Tab');
  // 앞서 빈 비밀번호로 Enter를 눌러 생긴 안내를 지운다
  await page.evaluate(() => (document.querySelector('#pin-error').textContent = ''));
  const before = await canvas.screenshot();
  // 머리 모양: 긴 머리, 머리색: 금색, 옷: 원피스, 옷 색: 빨강
  for (const steps of [5, 3, 3, 1]) {
    await page.keyboard.press('Space');
    for (let i = 0; i < steps; i++) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Tab');
  }
  for (const name of ['긴 머리', '금색', '원피스', '빨강']) await page.getByRole('radio', { name, checked: true }).waitFor();
  const front = await canvas.screenshot();
  assert.ok(!front.equals(before), '고르면 미리보기가 바뀐다');
  for (let i = 0; i < 4; i++) await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  assert.ok(!(await canvas.screenshot()).equals(front), '돌리면 다른 쪽이 보인다');
  assert.equal(await page.locator('#pin-error').textContent(), '', '돌리는 단추로 들어가려 하지 않는다');
  // 다른 별명으로 가면 앞에서 고른 것이 남지 않는다
  await page.locator('#pin-back').click();
  await page.getByRole('button', { name: '하람', exact: true }).click();
  assert.equal(await page.locator('#pin-form input:checked').count(), 0);
  await page.getByLabel('비밀번호').fill(pinOf(0));
  await page.getByText('긴 머리', { exact: true }).click();
  await page.getByRole('button', { name: '들어가기' }).click();
  await inGame(page);
  await sees(friend, 1);
  assert.deepEqual(await lookOf(0), { style: 5, hair: 0, outfit: 0, shirt: 0, hat: -1, face: -1, back: -1 });
  assert.deepEqual(problems, []);
  for (const p of [friend, page]) await p.context().close();
});

await check('실시간 연결이 막혀도 이유를 알려 주고 돌아갈 수 있다', async () => {
  const code = await makeClass(server.url, names);
  const page = await open();
  await page.addInitScript(() => {
    window.WebSocket = class {
      static OPEN = 1;
      constructor() { setTimeout(() => this.onclose?.(), 10); }
      close() {}
    };
  });
  await page.reload();
  await enter(page, code, '하람', pinOf(0));
  await page.getByText('마을에 연결하지 못했어요').waitFor({ timeout: 15_000 });
  await page.getByRole('button', { name: '처음으로' }).click();
  await page.getByLabel('반 코드').waitFor();
  assert.equal(await page.getByText('다시 연결하고 있어요').isVisible(), false);
  await page.waitForTimeout(3000);
  assert.equal(await page.getByText('다시 연결하고 있어요').isVisible(), false);
  await page.reload();
  await page.getByLabel('반 코드').waitFor();
  await page.context().close();
});

await check('다른 곳에서 들어오면 먼저 쪽에 알리고, 새로고침해도 이어진다', async () => {
  const code = await makeClass(server.url, names);
  const [a, b] = await Promise.all([open(), open()]);
  await enter(a, code, '하람', pinOf(0));
  await inGame(a);
  await enter(b, code, '하람', pinOf(0));
  await inGame(b);
  await a.getByText('다른 곳에서 접속했어요').waitFor();
  await b.reload();
  await inGame(b);
  await b.getByRole('button', { name: '나가기' }).click();
  await sees(b, 0);
  await b.getByLabel('반 코드').waitFor();
  await b.reload();
  await b.getByLabel('반 코드').waitFor();
  await Promise.all([a.context().close(), b.context().close()]);
});

await check('서버가 끊겼다 돌아오면 저절로 다시 이어진다', async () => {
  const code = await makeClass(server.url, names);
  const [a, b] = await Promise.all([open(), open()]);
  await enter(a, code, '하람', pinOf(0));
  await enter(b, code, '도윤', pinOf(1));
  await Promise.all([sees(a, 1), sees(b, 1)]);
  const { port, folder, stop } = server;
  await stop({ keep: true });
  await a.getByText('다시 연결하고 있어요').waitFor();
  server = await startServer({ port, folder });
  await a.getByText('다시 연결하고 있어요').waitFor({ state: 'hidden', timeout: 25_000 });
  await b.getByText('다시 연결하고 있어요').waitFor({ state: 'hidden', timeout: 25_000 });
  await Promise.all([sees(a, 1), sees(b, 1)]);
  await Promise.all([a.context().close(), b.context().close()]);
});

await browser.close();
await server.stop();
process.exit();
