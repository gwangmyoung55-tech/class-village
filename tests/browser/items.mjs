import assert from 'node:assert/strict';
import { changeSaved, makeClass, pinOf, startServer } from '../server/start.mjs';
import { check, launch, root } from './open.mjs';

let server = await startServer();
const names = ['하람', '도윤'];
const codes = await Promise.all(Array.from({ length: 3 }, () => makeClass(server.url, names)));
await server.stop({ keep: true });
// 하람은 낚시터 옆, 도윤은 옷가게 옆에서 시작한다. 물고기 0번은 피라미, 2번은 메기
changeSaved(server.folder, `
  UPDATE students SET x = -6, z = -3, heading = 0 WHERE id = 1;
  UPDATE students SET x = -6, z = -3, heading = 0 WHERE id = 0;
  UPDATE stock SET fish = '[2,0,1,0,0,0]' WHERE student = 1`);
server = await startServer({ port: server.port, folder: server.folder });
const browser = await launch();

async function enter(code, i, size = { width: 1366, height: 768 }) {
  const page = await (await browser.newContext({ viewport: size })).newPage();
  page.setDefaultTimeout(20_000);
  page.problems = [];
  page.on('console', (m) => m.type() === 'error' && page.problems.push(m.text()));
  page.on('pageerror', (e) => page.problems.push(String(e)));
  await page.addInitScript((me) => {
    window.lookOf = (id) => {
      const seen = window.__village?.seen();
      return id === me ? seen?.look : seen?.people.find((p) => p.id === id)?.look;
    };
  }, i);
  await page.goto(server.url);
  await page.getByLabel('반 코드').fill(code);
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: names[i], exact: true }).click();
  await page.getByLabel('비밀번호').fill(pinOf(i));
  await page.keyboard.press('Enter');
  await page.locator('#stock', { hasText: '블록 20' }).waitFor();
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
const shop = (page) => page.getByRole('dialog', { name: '옷가게' });
const closet = (page) => page.getByRole('dialog', { name: '옷장' });
const toShop = async (page) => {
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(() => window.__village.player.z < -4.6);
  await page.keyboard.up('ArrowUp');
  await page.locator('#activity', { hasText: '옷가게 구경하기' }).waitFor();
};
/** 방향키로 그 이름의 단추까지 가서 누른다 */
const choose = async (page, name) => {
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('ArrowRight');
    if (await page.evaluate((n) => document.activeElement.textContent.startsWith(n), name)) return page.keyboard.press('Enter');
  }
  assert.fail(`${name} 단추에 가지 못함`);
};
const worn = (page, id) => page.evaluate((i) => window.lookOf(i), id);

await Promise.all([
  run('키보드만으로 물고기를 소품과 바꿔 걸치고 친구에게도 보인다', async (enter) => {
    const [a, b] = [await enter(codes[0], 0), await enter(codes[0], 1)];
    await b.getByText('오늘의 선물로 미끼 2개를 받았어요!').waitFor();
    await b.getByText('기념 소품을 받았어요: 낚시 모자!').waitFor();
    await toShop(b);
    await b.screenshot({ path: root + 'test-results/shop-outside.png' });
    await b.keyboard.press('Space');
    await shop(b).getByText('흔한 물고기 2마리 · 드문 물고기 1마리').waitFor();
    await choose(b, '비옷');
    await shop(b).getByText('피라미 2마리, 메기 1마리와 바꿔요.').waitFor();
    await b.waitForTimeout(300);
    await b.screenshot({ path: root + 'test-results/shop.png' });
    // 입어 보기만 하면 아무것도 바뀌지 않는다
    assert.equal((await worn(b, 1)).outfit < 4, true);
    await choose(b, '머리');
    await choose(b, '왕관');
    await shop(b).getByText('메기 1마리와 바꿔요.').waitFor();
    await choose(b, '바꾸기');
    await shop(b).getByText('이제 내 거예요! 지금 걸치고 있어요: 왕관').waitFor();
    await choose(b, '왕관');
    await shop(b).getByText('가지고 있어요. 옷장(V 키)에서').waitFor();
    await choose(b, '옷');
    await choose(b, '한복');
    await shop(b).getByText('물고기가 1마리 더 필요해요.').waitFor();
    assert.equal(await b.locator('#shop-buy').isVisible(), false);
    await b.keyboard.press('Escape');
    for (const page of [a, b]) await page.waitForFunction(() => window.lookOf(1)?.hat === 6);
    // 옷장에서 벗고 머리 모양과 옷 색을 바꾼다
    await b.keyboard.press('KeyV');
    await choose(b, '긴 머리');
    await choose(b, '머리 소품');
    await b.waitForTimeout(300);
    await b.screenshot({ path: root + 'test-results/closet.png' });
    await choose(b, '탐험가 모자');
    await closet(b).locator('#closet-status', { hasText: '친구 집터 3곳에 가 보면 받아요' }).waitFor();
    await choose(b, '낚시 모자');
    await a.waitForFunction(() => window.lookOf(1)?.hat === 12);
    await choose(b, '없음');
    await a.waitForFunction(() => window.lookOf(1)?.hat === -1);
    assert.deepEqual(await worn(a, 1), await worn(b, 1));
    // 걸친 채로 다시 들어온다
    await b.reload();
    await b.waitForFunction(() => window.lookOf(1)?.style === 5);
  }),

  run('낮은 화면에서도 고르고 바꿀 수 있고, 한글 입력 상태와 단축키가 겹치지 않는다', async (enter) => {
    const page = await enter(codes[1], 1, { width: 640, height: 400 });
    await toShop(page);
    await page.locator('#activity').click();
    await shop(page).getByRole('button', { name: '얼굴' }).click();
    await shop(page).getByRole('button', { name: '동그란 안경' }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: root + 'test-results/shop-low.png' });
    const buy = shop(page).getByRole('button', { name: '바꾸기' });
    const box = await buy.boundingBox();
    assert.ok(box.y >= 0 && box.y + box.height <= 400, JSON.stringify(box));
    // 빠르게 두 번 눌러도 한 번만 바뀐다
    await buy.dblclick();
    await shop(page).getByText('지금 걸치고 있어요: 동그란 안경').waitFor();
    await page.locator('#stock', { hasText: '물고기 2' }).waitFor({ state: 'attached' });
    // 다른 창이 열려 있으면 옷장이 열리지 않는다
    await page.keyboard.press('KeyV');
    assert.equal(await closet(page).isVisible(), false);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: '옷장' }).click();
    await closet(page).getByRole('button', { name: '얼굴' }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: root + 'test-results/closet-low.png' });
    assert.equal(await closet(page).getByRole('button', { name: '동그란 안경' }).getAttribute('aria-pressed'), 'true');
  }),

  run('옷장에서 빠르게 여러 번 골라도 마지막에 고른 모습이 남는다', async (enter) => {
    const page = await enter(codes[2], 0);
    await page.keyboard.press('KeyV');
    for (const name of ['단발', '양갈래', '곱슬', '긴 머리', '포니테일', '양갈래'])
      await closet(page).getByRole('button', { name, exact: true }).click();
    const picked = (await worn(page, 0)).style;
    assert.equal(picked, 2);
    await page.waitForTimeout(600);
    assert.equal((await worn(page, 0)).style, 2);
    await page.keyboard.press('Escape');
    await page.reload();
    await page.waitForFunction(() => window.lookOf(0)?.style === 2);
  }),
]);

await browser.close();
await server.stop();
process.exit();
