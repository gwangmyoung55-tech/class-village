import assert from 'node:assert/strict';
import { changeSaved, makeClass, pinOf, startServer } from '../server/start.mjs';
import { check, launch, root } from './open.mjs';

let server = await startServer();
const names = ['하람', '도윤'];
const codes = await Promise.all(Array.from({ length: 4 }, () => makeClass(server.url, names)));
const alone = await makeClass(server.url, names.slice(0, 1));
await server.stop({ keep: true });
// 모두 다리 앞에서 동쪽을 보고 시작한다. 모두 7개만 더 모으면 완성된다.
changeSaved(server.folder, `
  UPDATE students SET x = 50.5, z = id * 0.8, heading = 1.5707963;
  UPDATE bridge SET given = 33, need = 40`);
changeSaved(server.folder, 'UPDATE bridge SET given = 0, need = NULL WHERE (SELECT COUNT(*) FROM students) = 1');
server = await startServer({ port: server.port, folder: server.folder });
const browser = await launch();

async function enter(code, i, { size = { width: 900, height: 560 }, cut = false } = {}) {
  const page = await (await browser.newContext({ viewport: size })).newPage();
  page.setDefaultTimeout(20_000);
  Object.assign(page, { problems: [], sent: [] });
  page.on('console', (m) => m.type() === 'error' && page.problems.push(m.text()));
  page.on('pageerror', (e) => page.problems.push(String(e)));
  page.on('websocket', (ws) => ws.on('framesent', (f) => page.sent.push(String(f.payload))));
  if (cut) {
    let live;
    let broken = false;
    await page.routeWebSocket(/\/live$/, (ws) => {
      if (broken) return void ws.close();
      live = ws;
      ws.connectToServer();
    });
    page.cut = () => ((broken = true), live.close());
    page.mend = () => (broken = false);
  }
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
const dialog = (page) => page.getByRole('dialog', { name: '함께 짓는 다리' });
const shot = (page, name) => page.screenshot({ path: root + `test-results/${name}.png` });
const cheer = (page) => page.getByText('우리 반이 다리를 완성했어요!');
const x = (page) => page.evaluate(() => window.__village.player.x);

await Promise.all([
  run('블록을 보태 다리를 완성하면 둘 다 축하를 보고, 건너가서 낚시한다', async (enter) => {
    const page = await enter(codes[0], 0, { size: { width: 1366, height: 768 } });
    const friend = await enter(codes[0], 1);
    await prompt(page, '다리에 블록 보태기');
    // 아직은 강을 건널 수 없다
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(700);
    await page.keyboard.up('ArrowUp');
    assert.ok((await x(page)) < 52);
    await shot(page, 'bridge-before');
    await page.keyboard.press('Space');
    await dialog(page).getByText('우리 반이 모은 블록 33 / 40개').waitFor();
    await dialog(page).getByText('이번에 10개까지 더 보탤 수 있어요. 나는 블록이 20개 있어요.').waitFor();
    await dialog(page).getByRole('button', { name: '7개 보태기' }).waitFor();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await dialog(page).getByText('블록 1개를 보탰어요. 고마워요!').waitFor();
    await dialog(page).getByText('우리 반이 모은 블록 34 / 40개').waitFor();
    await stock(page, '블록 19');
    await shot(page, 'give');
    // 친구의 창에도 반 전체의 수가 보이고, 완성되면 창이 닫힌다
    await friend.keyboard.press('Space');
    await dialog(friend).getByText('우리 반이 모은 블록 34 / 40개').waitFor();
    await dialog(page).getByRole('button', { name: '6개 보태기' }).click();
    await Promise.all([cheer(page).waitFor(), cheer(friend).waitFor()]);
    assert.ok(await dialog(page).isHidden());
    assert.ok(await dialog(friend).isHidden());
    await page.waitForTimeout(2000);
    await shot(page, 'cheer');
    await stock(page, '블록 13');
    assert.ok(await page.locator('#activity').isHidden());
    await hold(page, 'ArrowUp', () => window.__village.player.x > 56);
    await shot(page, 'crossing');
    await hold(page, 'ArrowUp', () => window.__village.player.x > 60.8);
    // 톡 눌러 돌아서고, 화면을 등 뒤로 옮긴 뒤 걷는다
    await page.keyboard.press('ArrowLeft');
    await page.waitForFunction(() => window.__village.player.heading < 0.05);
    await page.keyboard.press('KeyZ');
    await page.waitForTimeout(1200);
    await hold(page, 'ArrowUp', () => window.__village.player.z < -6);
    await prompt(page, '낚싯줄 던지기');
    await page.keyboard.press('Space');
    await prompt(page, '지금이에요! 당기기');
    await cheer(page).waitFor({ state: 'hidden' });
    await shot(page, 'far-bite');
    await page.keyboard.press('Space');
    await page.locator('#notice', { hasText: /잡았어요|놓쳤어요/ }).waitFor();
    // 강 건너에서도 집으로 갈 수 있다
    await page.keyboard.press('KeyH');
    await page.waitForFunction(() => window.__village.player.x < 0);
  }),

  run('혼자인 반에서 처음에는 짓다 만 다리와 울타리가 보인다', async (enter) => {
    const page = await enter(alone, 0, { size: { width: 1366, height: 768 } });
    await prompt(page, '다리에 블록 보태기');
    await shot(page, 'bridge-start');
    await page.keyboard.press('Space');
    await dialog(page).getByText('우리 반이 모은 블록 0 / 20개').waitFor();
    await dialog(page).getByRole('button', { name: '10개 보태기' }).click();
    await dialog(page).getByText('마을이 다음에 열리면 또 보탤 수 있어요').waitFor();
    await stock(page, '블록 10');
  }),

  run('이번 몫을 다 보태면 더 보탤 수 없다고 알린다', async (enter) => {
    const page = await enter(codes[1], 0, { size: { width: 1024, height: 600 } });
    await prompt(page, '다리에 블록 보태기');
    await page.keyboard.press('Space');
    await page.locator('#give-5').click();
    await dialog(page).getByText('블록 5개를 보탰어요. 고마워요!').waitFor();
    // 하나 남은 다리: 1개 단추만 남는다
    await dialog(page).getByRole('button', { name: '1개 보태기' }).click();
    await stock(page, '블록 14');
    await dialog(page).getByText('우리 반이 모은 블록 39 / 40개').waitFor();
    await dialog(page).getByText('이번에 4개까지 더 보탤 수 있어요.').waitFor();
    assert.deepEqual(await dialog(page).getByRole('button').allInnerTexts(), ['1개 보태기', 'Esc 마을로']);
    await page.keyboard.press('Escape');
    assert.ok(await dialog(page).isHidden());
  }),

  run('문제를 푸는 동안 완성되면 창을 닫은 뒤에 축하한다', async (enter) => {
    const page = await enter(codes[3], 0, { size: { width: 1024, height: 600 } });
    const friend = await enter(codes[3], 1);
    await page.keyboard.press('KeyP');
    await page.getByRole('dialog').waitFor();
    await friend.keyboard.press('Space');
    await friend.locator('#give-10').click();
    await cheer(friend).waitFor();
    await page.waitForTimeout(1000);
    assert.ok(await cheer(page).isHidden());
    await page.keyboard.press('Escape');
    await cheer(page).waitFor();
    const box = await page.locator('#cheer').boundingBox();
    assert.ok(box.y > 143, '알림을 가림');
  }),

  run('끊긴 사이에 완성되어도 다시 이어지면 축하를 보고 건널 수 있다', async (enter) => {
    const page = await enter(codes[2], 0, { cut: true });
    const friend = await enter(codes[2], 1);
    page.cut();
    await page.getByText('다시 연결하고 있어요').waitFor();
    await friend.keyboard.press('Space');
    await friend.locator('#give-10').click();
    await cheer(friend).waitFor();
    page.mend();
    await cheer(page).waitFor();
    await hold(page, 'ArrowUp', () => window.__village.player.x > 61);
    // 처음 들어온 아이에게는 지난 축하를 다시 보이지 않는다
    await friend.reload();
    await friend.waitForFunction(() => window.__village?.player.x > 48);
    await friend.waitForTimeout(500);
    assert.ok(await cheer(friend).isHidden());
  }),
]);

await browser.close();
await server.stop();
process.exit();
