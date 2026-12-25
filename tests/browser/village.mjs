import assert from 'node:assert/strict';
import { check, launch, openPage, root } from './open.mjs';

const browser = await launch();
const small = { width: 480, height: 270 };
const ready = (page) => page.waitForFunction(() => window.__village?.stats().drawCalls > 0, null, { timeout: 15000 });

await check('오류와 외부 요청 없이 열리고, 그리기 횟수가 200 이하다', async () => {
  const { page, problems } = await openPage(browser);
  await ready(page);
  const stats = await page.evaluate(() => window.__village.stats());
  console.log('  ', stats);
  assert.ok(stats.drawCalls <= 200);
  assert.deepEqual(problems, []);
  await page.screenshot({ path: root + 'test-results/village.png' });
  await page.close();
});

await check('위 방향키로 걷는다', async () => {
  const { page } = await openPage(browser, { size: small });
  await ready(page);
  await page.getByRole('button', { name: '자유롭게 걷기' }).click();
  const at = () => page.evaluate(() => ({ ...window.__village.player }));
  const a = await at();
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(1000);
  await page.keyboard.up('ArrowUp');
  const b = await at();
  assert.ok(Math.hypot(b.x - a.x, b.z - a.z) >= 3, JSON.stringify({ a, b }));
  await page.close();
});

await check('창 크기를 바꾸면 화면도 따라 바뀐다', async () => {
  const { page } = await openPage(browser);
  await ready(page);
  const size = () => page.evaluate(() => {
    const c = document.querySelector('canvas');
    return [c.width, c.height, c.clientWidth, c.clientHeight];
  });
  assert.deepEqual(await size(), [1366, 768, 1366, 768]);
  await page.setViewportSize({ width: 1000, height: 600 });
  await page.waitForFunction(() => document.querySelector('canvas').width === 1000);
  assert.deepEqual(await size(), [1000, 600, 1000, 600]);
  await page.close();
});

await check('3D를 쓸 수 없으면 이유를 알려 준다', async () => {
  const { page } = await openPage(browser, {
    init: () => { HTMLCanvasElement.prototype.getContext = () => null; },
  });
  await page.getByText('이 기기에서는 3D 화면을 열 수 없어요').waitFor({ timeout: 5000 });
  await page.close();
});

await browser.close();
