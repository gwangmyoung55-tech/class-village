import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { check, launch, openPage, root } from './open.mjs';

const browser = await launch();
const size = { width: 480, height: 270 };
const start = (page) => page.getByRole('button', { name: '속도 시험 시작' });
const result = (page) => page.locator('#result');

await check('속도 시험은 5MB 이하 파일 하나다', () => {
  assert.deepEqual(readdirSync(root + 'dist/speed'), ['speed.html']);
  assert.ok(statSync(root + 'dist/speed/speed.html').size <= 5 * 1024 * 1024);
});

await check('Enter만으로 시작해 결과까지 간다', async () => {
  const { page, problems } = await openPage(browser, { size, hash: '#fast' });
  await start(page).waitFor({ timeout: 5000 });
  await page.keyboard.press('Enter');
  await page.getByText('속도를 재고 있어요').waitFor();
  await result(page).waitFor({ timeout: 60000 });
  const text = await result(page).innerText();
  for (const word of ['첫 화면', '100% 화면', '70% 화면', '480×270', '이 화면을 사진으로 찍어 보내 주세요.'])
    assert.ok(text.includes(word), word + '\n' + text);
  assert.match(text, /이 크롬북에서 잘 돌아가요!|조금 더 가볍게 만들어야 해요\./);
  assert.deepEqual(problems, []);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.screenshot({ path: root + 'test-results/result.png' });
  await page.close();
});

await check('측정 중 화면이 가려지면 다시 재라고 한다', async () => {
  const { page } = await openPage(browser, { size, hash: '#fast' });
  await start(page).click({ timeout: 5000 });
  await page.getByText('속도를 재고 있어요').waitFor();
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
  });
  await page.getByText('측정 중에 화면이 가려졌어요. 다시 측정해 주세요.').waitFor({ timeout: 60000 });
  await page.close();
});

await check('그래픽이 끊기면 결과 대신 이유를 알려 준다', async () => {
  const { page } = await openPage(browser, { size, hash: '#fast' });
  await start(page).click({ timeout: 5000 });
  await page.getByText('속도를 재고 있어요').waitFor();
  await page.evaluate(() =>
    document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
  await page.getByText('3D 화면이 멈췄어요').waitFor({ timeout: 5000 });
  await page.waitForTimeout(3000);
  assert.equal(await result(page).isVisible(), false);
  await page.close();
});

await check('자유롭게 걷다가 Esc로 돌아온다', async () => {
  const { page } = await openPage(browser, { size });
  await start(page).waitFor({ timeout: 5000 });
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  const at = () => page.evaluate(() => ({ ...window.__village.player }));
  const a = await at();
  await page.keyboard.down('w');
  await page.waitForTimeout(1000);
  await page.keyboard.up('w');
  const b = await at();
  assert.ok(Math.hypot(b.x - a.x, b.z - a.z) >= 3);
  await page.keyboard.press('Escape');
  await start(page).waitFor({ timeout: 5000 });
  await page.close();
});

await check('측정하는 길이 마을에서 가장 무거운 풍경을 포함한다', async () => {
  const { page } = await openPage(browser, { size });
  await start(page).waitFor({ timeout: 5000 });
  const { heaviest, tour } = await page.evaluate(async () => {
    const v = window.__village;
    const next = () => new Promise(requestAnimationFrame);
    let heaviest = 0;
    for (const x of [-48, 0, 48])
      for (const z of [-48, 0, 48])
        for (let k = 0; k < 8; k++) {
          v.restart({ x, z, heading: (k * Math.PI) / 4 });
          await next();
          await next();
          heaviest = Math.max(heaviest, v.stats().triangles);
        }
    document.querySelector('#start').click();
    const tour = [];
    const from = performance.now();
    while (performance.now() - from < 21000) {
      await next();
      if (performance.now() - from > 1000) tour.push(v.stats().triangles);
    }
    return { heaviest, tour };
  });
  const max = Math.max(...tour);
  const average = tour.reduce((a, b) => a + b, 0) / tour.length;
  console.log('  ', { heaviest, max, average: Math.round(average) });
  assert.ok(max >= heaviest * 0.95, '가장 무거운 풍경');
  assert.ok(average >= heaviest * 0.65, '평균');
  await page.close();
});

await check('측정 중 창 크기가 바뀌면 다시 재라고 한다', async () => {
  const { page } = await openPage(browser, { size, hash: '#fast' });
  await start(page).click({ timeout: 5000 });
  await page.getByText('속도를 재고 있어요').waitFor();
  await page.setViewportSize({ width: 470, height: 200 });
  await page.getByText('측정 중에 창 크기가 바뀌었어요. 다시 측정해 주세요.').waitFor({ timeout: 20000 });
  await page.close();
});

await check('창이 작으면 재지 않고 창을 키우라고 한다', async () => {
  const { page } = await openPage(browser, {
    size, hash: '#fast',
    init: () => Object.defineProperty(screen, 'width', { value: 1366 }),
  });
  await start(page).click({ timeout: 5000 });
  await page.getByText('창이 작아요').waitFor({ timeout: 5000 });
  assert.equal(await page.getByText('속도를 재고 있어요').isVisible(), false);
  await page.close();
});

await check('가려진 채 열리면 새로고침하라고 한다', async () => {
  const { page } = await openPage(browser, {
    size,
    init: () => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      setTimeout(() => delete document.hidden, 1500);
    },
  });
  await page.getByRole('button', { name: '새로고침' }).waitFor({ timeout: 5000 });
  assert.equal(await start(page).isVisible(), false);
  await page.close();
});

await check('걷다가 그래픽이 끊긴 뒤 Esc를 눌러도 안내가 남는다', async () => {
  const { page } = await openPage(browser, { size });
  await page.getByRole('button', { name: '자유롭게 걷기' }).click({ timeout: 5000 });
  await page.evaluate(() =>
    document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
  await page.getByText('3D 화면이 멈췄어요').waitFor({ timeout: 5000 });
  await page.keyboard.press('Escape');
  assert.equal(await page.getByText('3D 화면이 멈췄어요').isVisible(), true);
  await page.close();
});

await browser.close();
