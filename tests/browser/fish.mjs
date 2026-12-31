import assert from 'node:assert/strict';
import { changeSaved, makeClass, pinOf, startServer } from '../server/start.mjs';
import { check, launch, root } from './open.mjs';

let server = await startServer();
const names = ['하람', '도윤'];
const teacher = { source: 'teacher', problems: [{ text: '1 + 1', answer: '2', hint: '세어 봐요', solution: '2예요' }] };
// 걸어가는 시간을 아끼려고 하람은 낚시터 옆, 도윤은 교환대 옆에서 시작하게 저장된 자리를 고친다
const codes = await Promise.all(Array.from({ length: 5 }, () => makeClass(server.url, names, 60, '시험 반', teacher)));
await server.stop({ keep: true });
changeSaved(server.folder, `
  UPDATE students SET x = 49, z = 9, heading = 1.57 WHERE id = 0;
  UPDATE students SET x = 6, z = -3 WHERE id = 1;
  UPDATE stock SET bait_opening = 99;
  UPDATE stock SET fish = '[2,0,1,0,0,0]' WHERE student = 1`);
server = await startServer({ port: server.port, folder: server.folder });
const browser = await launch();

async function enter(code, i, { size = { width: 900, height: 560 }, delay = 0 } = {}) {
  const page = await (await browser.newContext({ viewport: size })).newPage();
  page.setDefaultTimeout(20_000);
  Object.assign(page, { problems: [], sent: [] });
  page.on('console', (m) => m.type() === 'error' && page.problems.push(m.text()));
  page.on('pageerror', (e) => page.problems.push(String(e)));
  page.on('websocket', (ws) => ws.on('framesent', (f) => page.sent.push(String(f.payload))));
  if (delay)
    await page.routeWebSocket(/\/live$/, (ws) => {
      const real = ws.connectToServer();
      ws.onMessage((m) => setTimeout(() => real.send(m), delay));
      real.onMessage((m) => setTimeout(() => ws.send(m), delay));
    });
  await page.goto(server.url);
  await page.getByLabel('반 코드').fill(code);
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: names[i], exact: true }).click();
  await page.getByLabel('비밀번호').fill(pinOf(i));
  await page.keyboard.press('Enter');
  await stock(page, '블록 20');
  return page;
}
const run = (name, body) =>
  check(name, async () => {
    const open = [];
    try {
      await body(async (...args) => (open.push(await enter(...args)), open.at(-1)));
      for (const page of open) assert.deepEqual(page.problems, []);
    } finally {
      await Promise.all(open.map((page) => page.context().close()));
    }
  });
const stock = (page, text) => page.locator('#stock', { hasText: text }).waitFor();
const prompt = (page, text) => page.locator('#activity', { hasText: text }).waitFor();
const hold = async (page, key, done) => {
  await page.keyboard.down(key);
  await page.waitForFunction(done);
  await page.keyboard.up(key);
};
const toSpot = async (page) => {
  await hold(page, 'ArrowUp', () => window.__village.player.x > 50.2);
  await prompt(page, '낚싯줄 던지기');
};
const cast = async (page) => {
  await page.keyboard.press('Space');
  await prompt(page, '찌가 가라앉을 때까지 기다려요');
  await stock(page, '미끼 0');
};
const toBooth = async (page) => {
  await hold(page, 'ArrowUp', () => window.__village.player.z < -4.6);
  await prompt(page, '물고기 교환하기');
};
const dialog = (page) => page.getByRole('dialog', { name: '색 블록 교환대' });
const count = (page, text) => page.sent.filter((m) => m.includes(text)).length;

await Promise.all([
  run('키보드만으로 던지고 찌가 가라앉으면 당겨 잡는다', async (enter) => {
    const page = await enter(codes[0], 0, { size: { width: 1366, height: 768 } });
    await toSpot(page);
    await cast(page);
    await page.waitForTimeout(700);
    await page.screenshot({ path: root + 'test-results/fish-wait.png' });
    // 기다리는 동안 돌아서지 않아 찌가 늘 보인다
    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(500);
    await page.keyboard.up('ArrowLeft');
    assert.ok(Math.abs((await page.evaluate(() => window.__village.player.heading)) - Math.PI / 2) < 0.01);
    await prompt(page, '지금이에요! 당기기');
    await page.screenshot({ path: root + 'test-results/fish-bite.png' });
    await page.keyboard.press('Space');
    await page.getByText(/(피라미|붕어|메기|황금잉어)를 잡았어요!/).waitFor();
    await page.screenshot({ path: root + 'test-results/fish-caught.png' });
    await stock(page, '미끼 0 · 물고기 1');
    await page.keyboard.press('Space');
    await page.getByText('미끼가 없어요. P 키로 문제를 풀면 받을 수 있어요').waitFor();
  }),

  run('기다리다 걷거나, 문제 창을 열거나, 집에 가면 미끼가 돌아오고 다시 던질 수 있다', async (enter) => {
    const page = await enter(codes[1], 0);
    await toSpot(page);
    await cast(page);
    await page.keyboard.press('KeyP');
    await page.getByRole('dialog').getByText('1 + 1').waitFor();
    await page.keyboard.press('Escape');
    await stock(page, '미끼 1');
    await cast(page);
    await hold(page, 'ArrowDown', () => window.__village.player.x < 50);
    await toSpot(page);
    await stock(page, '미끼 1');
    await cast(page);
    await page.waitForTimeout(700);
    await page.keyboard.press('Space');
    await page.getByText('너무 일찍 당겼어요').waitFor();
    await stock(page, '미끼 1');
    await cast(page);
    await page.getByText('놓쳤어요!').waitFor();
    await stock(page, '미끼 1');
    await cast(page);
    await page.keyboard.press('KeyH');
    await page.getByRole('group', { name: '집 짓기' }).waitFor();
    await stock(page, '미끼 1 · 물고기 0');
    assert.equal(await page.locator('#activity').isVisible(), false);
  }),

  run('인터넷이 느려도 찌를 보고 당기면 잡히고, 새로고침해도 미끼를 잃지 않는다', async (enter) => {
    const page = await enter(codes[2], 0, { delay: 300 });
    await toSpot(page);
    await cast(page);
    await page.reload();
    await stock(page, '미끼 1');
    await prompt(page, '낚싯줄 던지기');
    await cast(page);
    await prompt(page, '지금이에요! 당기기');
    await page.waitForTimeout(700); // 보고 누르기까지
    await page.keyboard.press('Space');
    await page.getByText(/를 잡았어요!/).waitFor();
  }),

  run('교환대에서 바꾼 색 블록을 우리 집에 놓고 돌려받는다', async (enter) => {
    const page = await enter(codes[3], 1, { size: { width: 1024, height: 600 } });
    await stock(page, '물고기 3 · 색 블록 0');
    await page.screenshot({ path: root + 'test-results/booth.png' });
    await toBooth(page);
    // 길게 눌러도 저절로 바뀌지 않는다
    await page.keyboard.down('Space');
    await dialog(page).waitFor();
    for (let i = 0; i < 10; i++) await page.keyboard.down('Space');
    await page.keyboard.up('Space');
    await page.waitForTimeout(300);
    assert.equal(count(page, '"trade"'), 0);
    await page.screenshot({ path: root + 'test-results/trade.png' });
    await page.keyboard.press('ArrowDown');
    // 길게 눌러도 한 마리만 바꾼다
    await page.keyboard.down('Enter');
    await dialog(page).getByText('색 블록 5개를 받았어요!').waitFor();
    await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await page.waitForTimeout(300);
    assert.equal(count(page, '"trade"'), 1);
    await stock(page, '물고기 2 · 색 블록 5');
    await page.keyboard.press('ArrowDown'); // 메기 줄
    await page.keyboard.press('Enter');
    await stock(page, '물고기 1 · 색 블록 15');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await stock(page, '물고기 0 · 색 블록 20');
    await dialog(page).getByText('바꿀 물고기가 없어요').waitFor();
    await page.keyboard.press('Escape');
    await dialog(page).waitFor({ state: 'hidden' });
    // 우리 집
    await page.keyboard.press('KeyH');
    const bar = page.getByRole('group', { name: '집 짓기' });
    await bar.waitFor();
    await page.keyboard.press('KeyC');
    await bar.getByRole('button', { name: '노랑' }).waitFor();
    assert.ok((await bar.boundingBox()).height < 70, '막대가 두 줄이 됨');
    await page.keyboard.press('KeyE');
    await page.keyboard.press('Space');
    await stock(page, '블록 20 · 미끼 1 · 물고기 0 · 색 블록 19');
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => window.__village.house(1).get(3, 0, 11)), 8);
    await page.screenshot({ path: root + 'test-results/colors.png' });
    await page.keyboard.press('KeyC');
    await page.keyboard.press('KeyX'); // 기본 블록을 고른 채 부숴도 색 블록으로 돌아온다
    await stock(page, '블록 20 · 미끼 1 · 물고기 0 · 색 블록 20');
  }),

  run('교환 창이 떠 있는 동안 걷기와 짓기와 문제 키가 새지 않는다', async (enter) => {
    const page = await enter(codes[4], 1);
    await page.keyboard.press('KeyC');
    await toBooth(page);
    await page.locator('#activity').click();
    await dialog(page).waitFor();
    const before = await page.evaluate(() => ({ ...window.__village.player }));
    await page.keyboard.type('pwhx1');
    await page.waitForTimeout(400);
    assert.deepEqual(await page.evaluate(() => ({ ...window.__village.player })), before);
    assert.equal(count(page, '"home"') + count(page, '"say"') + count(page, '"ask"'), 0);
    await dialog(page).getByRole('button', { name: '모두 색 블록 20개로' }).click();
    await stock(page, '물고기 0 · 색 블록 20');
    await dialog(page).getByRole('button', { name: '마을로' }).click();
    await page.keyboard.press('KeyH');
    await page.keyboard.press('KeyC');
  }),
]);

await browser.close();
await server.stop();
process.exit();
