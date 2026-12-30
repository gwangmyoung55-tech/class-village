import assert from 'node:assert/strict';
import { makeClass, pinOf, startServer } from '../server/start.mjs';
import { check, launch, root } from './open.mjs';

// 터치패드만으로 놀 수 있는지. 두 손가락으로 톡은 오른쪽 단추로, 밀기와 벌리기는 바퀴 신호로 온다.
const server = await startServer();
const browser = await launch();
const teacher = { source: 'teacher', problems: [{ text: '1 + 1', answer: '2', hint: '세어 봐요', solution: '2예요' }] };

async function enter() {
  const code = await makeClass(server.url, ['하람'], 60, '시험 반', teacher);
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  page.setDefaultTimeout(25_000);
  page.problems = [];
  page.on('pageerror', (e) => page.problems.push(String(e)));
  await page.goto(server.url);
  await page.getByLabel('반 코드').fill(code);
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: '하람', exact: true }).click();
  await page.getByLabel('비밀번호').fill(pinOf(0));
  await page.keyboard.press('Enter');
  await stock(page, 20);
  return page;
}
const stock = (page, n) => page.getByText(new RegExp(`^블록 ${n} · 미끼`)).waitFor();
const player = (page) => page.evaluate(() => ({ ...window.__village.player }));
const blocks = (page) => page.evaluate(() => {
  const found = [];
  const h = window.__village.house(0);
  for (let y = 0; y < 10; y++) for (let z = 0; z < 12; z++) for (let x = 0; x < 12; x++) if (h.get(x, y, z)) found.push([x, y, z].join());
  return found;
});
const count = (page, n) => page.waitForFunction((want) => window.__village.house(0).count() === want, n);
const still = async (page) => {
  let before = await player(page);
  for (;;) {
    await page.waitForTimeout(300);
    const now = await player(page);
    if (now.x === before.x && now.z === before.z) return now;
    before = now;
  }
};
const tap = async (page, x, y, button = 'left') => {
  await page.mouse.move(x, y, { steps: 3 });
  await page.mouse.click(x, y, { button });
};
const home = async (page) => {
  await page.keyboard.press('h');
  await page.getByRole('group', { name: '집 짓기' }).waitFor();
  await page.waitForTimeout(1200);
};
const run = (name, body) =>
  check(name, async () => {
    const page = await enter();
    try {
      await body(page);
      assert.deepEqual(page.problems, []);
    } catch (e) {
      await page.screenshot({ path: root + 'test-results/touchpad-fail.png' });
      throw e;
    } finally {
      await page.context().close();
    }
  });

await Promise.all([
run('갈 곳을 톡 누르면 걸어가고, 방향키를 누르면 그만둔다', async (page) => {
  const from = await player(page);
  await tap(page, 900, 260);
  await page.waitForFunction((x) => window.__village.player.x > x + 1.5, from.x);
  const there = await still(page);
  assert.ok(there.z < from.z - 1, JSON.stringify({ from, there }));
  // 하늘을 눌러도 그쪽으로 간다
  await tap(page, 500, 150);
  assert.ok(await page.evaluate(() => window.__village.isGoing));
  await page.waitForTimeout(400);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(300);
  const a = await player(page);
  await page.waitForTimeout(700);
  const b = await player(page);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.05, '그만두지 않음');
}),

run('두 손가락으로 밀면 둘러보고 벌리면 가까워지며, 페이지는 넘어가거나 커지지 않는다', async (page) => {
  await page.evaluate(() => {
    window.kept = [];
    window.addEventListener('wheel', (e) => window.kept.push(e.defaultPrevented));
  });
  await page.mouse.move(640, 300);
  for (let i = 0; i < 12; i++) await page.mouse.wheel(32, 0);
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => window.__village.player.heading > 1);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -8);
  await page.keyboard.up('Control');
  assert.ok((await page.evaluate(() => window.kept)).every(Boolean));
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorX), 'none');
}),

run('톡 눌러 놓고 위에 쌓고, 두 손가락으로 톡 눌러 부순다', async (page) => {
  await home(page);
  await page.getByText('터치패드로 톡 누르면 놓고').waitFor();
  await tap(page, 640, 340);
  await count(page, 1);
  await stock(page, 19);
  const [first] = await blocks(page);
  await page.waitForTimeout(800);
  await page.screenshot({ path: root + 'test-results/touchpad-build.png' });
  // 놓은 블록을 가리키면 그 위나 옆에 놓인다
  await page.mouse.click(640, 340);
  await count(page, 2);
  assert.ok((await blocks(page)).includes(first));
  await page.waitForTimeout(400);
  await page.mouse.click(640, 340, { button: 'right' });
  await count(page, 1);
  await stock(page, 19);
  // 손이 닿지 않는 곳은 다가가서 놓는다
  const before = await player(page);
  await tap(page, 560, 170);
  await count(page, 2);
  const after = await player(page);
  assert.ok(Math.hypot(after.x - before.x, after.z - before.z) > 1, '다가가지 않음');
}),

run('Space를 누른 채 가리키는 곳을 옮기면 같은 층에 이어지고, X로 이어서 부순다', async (page) => {
  await home(page);
  await page.mouse.move(560, 350);
  await page.mouse.move(560, 340, { steps: 3 });
  await page.keyboard.down('Space');
  await page.mouse.move(860, 340, { steps: 20 });
  await page.waitForTimeout(2500);
  await page.keyboard.up('Space');
  const row = await blocks(page);
  assert.ok(row.length >= 3, row.join(' '));
  assert.ok(row.every((c) => c.split(',')[1] === '0'), '쌓여 올라감 ' + row.join(' '));
  await page.screenshot({ path: root + 'test-results/touchpad-row.png' });
  assert.equal(new Set(row.map((c) => c.split(',')[2])).size, 1, '한 줄이 아님 ' + row.join(' '));
  await stock(page, 20 - row.length);
  // 이어서 부수기: 줄의 오른쪽 끝 블록을 가리키고 왼쪽으로 옮긴다
  const spot = await page.evaluate(() => {
    for (let x = 1100; x > 300; x -= 6)
      for (let y = 250; y < 520; y += 6) {
        window.__village.pointAt({ x, y });
        const hit = window.__village.pick();
        if (hit && hit.cell[1] === 0 && hit.face[1] === 1) return { x: x - 6, y: y + 6 };
      }
  });
  await page.mouse.move(spot.x - 10, spot.y);
  await page.mouse.move(spot.x, spot.y, { steps: 3 });
  await page.keyboard.down('KeyX');
  await page.mouse.move(60, spot.y, { steps: 20 });
  await count(page, 0);
  await page.keyboard.up('KeyX');
  await stock(page, 20);
}),

run('교환대와 강을 톡 누르면 창이 열리고 낚싯줄을 던진다', async (page) => {
  const walk = async (x, z) => {
    await page.evaluate((to) => window.__village.goTo(to), { x, z });
    await page.waitForFunction(() => !window.__village.isGoing);
    await page.keyboard.press('KeyZ');
    await page.waitForTimeout(900);
  };
  await walk(6, -1);
  await walk(6, -4.6);
  await tap(page, 640, 330);
  await page.getByRole('dialog', { name: '색 블록 교환대' }).waitFor();
  await page.keyboard.press('Escape');
  await walk(46, 9);
  await walk(51, 9);
  await tap(page, 640, 300);
  await page.locator('#activity', { hasText: '찌가 가라앉을 때까지' }).waitFor();
  await page.locator('#activity', { hasText: '지금이에요' }).waitFor();
  await page.mouse.click(640, 300);
  await page.getByText(/를 잡았어요!/).waitFor();
}),

run('빈 땅을 가리키고 X를 눌러도 내 앞의 블록이 부서지지 않고, 이어 놓다가 E를 눌러도 엉뚱한 곳에 놓이지 않는다', async (page) => {
  await home(page);
  await page.keyboard.press('Space'); // 내 앞 칸
  await count(page, 1);
  await page.mouse.move(800, 350);
  await page.mouse.move(800, 340, { steps: 3 });
  await page.keyboard.press('KeyX');
  await page.getByText('부술 블록을 가리켜 보세요').waitFor();
  assert.equal((await blocks(page)).join(), '3,0,11');
  await page.keyboard.down('Space');
  await count(page, 2);
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(400);
  assert.equal((await blocks(page)).length, 2);
  await page.mouse.move(900, 340, { steps: 8 });
  await page.waitForTimeout(800);
  await page.keyboard.up('Space');
  assert.ok((await blocks(page)).length > 2, '이어지지 않음');
}),

run('조작법 창을 열고 닫을 수 있고, 그동안은 톡 눌러도 걷지 않는다', async (page) => {
  await page.getByRole('button', { name: '조작법' }).click();
  await page.getByRole('dialog', { name: '조작법' }).waitFor();
  await page.screenshot({ path: root + 'test-results/help.png' });
  const from = await player(page);
  await page.mouse.click(40, 400);
  await page.waitForTimeout(500);
  assert.deepEqual(await player(page), from);
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: '조작법' }).waitFor({ state: 'hidden' });
}),

]);
await browser.close();
await server.stop();
process.exit();
