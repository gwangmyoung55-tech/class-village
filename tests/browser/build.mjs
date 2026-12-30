import assert from 'node:assert/strict';
import { makeClass, pinOf, startServer } from '../server/start.mjs';
import { check, launch, root } from './open.mjs';

let server = await startServer();
const browser = await launch();
const teacher = { source: 'teacher', problems: [{ text: '1 + 1', answer: '2', hint: '세어 봐요', solution: '2예요' }] };
const make = () => makeClass(server.url, ['하람', '도윤'], 60, '시험 반', teacher);

async function enter(code, i, size = { width: 900, height: 560 }, delay = 0) {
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
  await page.getByRole('button', { name: ['하람', '도윤'][i], exact: true }).click();
  await page.getByLabel('비밀번호').fill(pinOf(i));
  await page.keyboard.press('Enter');
  await stock(page, 20);
  return page;
}
const stock = (page, n) => page.getByText(new RegExp(`^블록 ${n} · 미끼`)).waitFor();
const block = (page, plot, x, y, z) => page.evaluate((c) => window.__village.house(c[0]).get(c[1], c[2], c[3]), [plot, x, y, z]);
const count = (page, plot) => page.evaluate((p) => window.__village.house(p).count(), plot);
const until = (page, plot, x, y, z, want) =>
  page.waitForFunction((c) => window.__village.house(c[0]).get(c[1], c[2], c[3]) === c[4], [plot, x, y, z, want]);
const at = (page) => page.evaluate(() => ({ ...window.__village.player }));
const home = async (page) => {
  await page.keyboard.press('h');
  await page.getByRole('group', { name: '집 짓기' }).waitFor();
};
/** 화면이 느려도 같도록, 시간이 아니라 집터 0에서 본 자리와 방향이 맞을 때까지 누른다 */
const hold = async (page, keys, done) => {
  for (const k of keys) await page.keyboard.down(k);
  await page.waitForFunction(done);
  for (const k of [...keys].reverse()) await page.keyboard.up(k);
};
/** 옆 칸 앞으로 걸어가 다시 집을 바라본다 */
const sideStep = async (page, key) => {
  const { x } = await at(page);
  await page.keyboard.down(key);
  await page.waitForFunction((from) => Math.abs(window.__village.player.x - from) > 1.1, x);
  await page.keyboard.up(key);
  await page.waitForTimeout(300);
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => Math.abs(Math.sin(window.__village.player.heading)) < 0.01);
};
const run = (name, body) =>
  check(name, async () => {
    const open = [];
    try {
      await body(async (...args) => {
        const page = await enter(...args);
        open.push(page);
        return page;
      });
    } finally {
      await Promise.all(open.map((page) => page.context().close()));
    }
  });
const builds = (page) => page.sent.filter((m) => m.includes('"build"')).length;

await Promise.all([
  run('키보드만으로 놓고 부수며, 친구 화면에 바로 보인다', async (enter) => {
    const code = await make();
    const [a, b] = [await enter(code, 0), await enter(code, 1)];
    assert.equal(await a.getByRole('group', { name: '집 짓기' }).isVisible(), false, '광장에서는 막대가 없다');
    await a.keyboard.press('Space');
    await a.getByText('H 키를 누르면 우리 집으로 가요').waitFor();
    await home(a);
    await a.keyboard.press('Space');
    await until(b, 0, 3, 0, 11, 1);
    await stock(a, 19);
    await a.keyboard.press('Space');
    await a.getByText('R 키로 높이를 올려 보세요').waitFor();
    // 종류와 높이
    await a.keyboard.press('KeyE');
    await a.keyboard.press('KeyE');
    await a.keyboard.press('KeyQ');
    await a.keyboard.press('KeyR');
    await a.keyboard.press('Space');
    await until(b, 0, 3, 1, 11, 2);
    await a.keyboard.press('KeyX');
    await until(b, 0, 3, 1, 11, 0);
    for (let i = 0; i < 3; i++) await a.keyboard.press('KeyE');
    await a.keyboard.press('Space');
    await a.getByText('문은 위아래로 두 칸을 놓아야 드나들 수 있어요').waitFor();
    await a.keyboard.press('KeyX');
    await until(b, 0, 3, 1, 11, 0);
    await a.keyboard.press('KeyF');
    await a.keyboard.press('KeyF'); // 바닥보다 내려가지 않는다
    await a.keyboard.press('KeyX');
    await until(b, 0, 3, 0, 11, 0);
    await stock(a, 20);
    assert.deepEqual([...a.problems, ...b.problems], []);
  }),

  run('누른 채 뒤로 걸으면 한 줄로 놓이고, 재료가 떨어지면 알려 준다', async (enter) => {
    const page = await enter(await make(), 0);
    await home(page);
    // 집터 안쪽(z -46~-34)으로 갔다가 뒷걸음으로 나온다
    await hold(page, ['ArrowUp'], () => window.__village.player.z < -43);
    await hold(page, ['Space', 'ArrowDown'], () => window.__village.player.z > -34.5);
    await page.waitForTimeout(400);
    const row = [];
    for (let z = 0; z < 12; z++) row.push(await block(page, 0, 3, 0, z));
    const text = row.join('');
    assert.match(text, /^0*1{8,}0*$/, '줄이 끊김 ' + text);
    await stock(page, 20 - text.replaceAll('0', '').length);
  }),

  run('톡 누르면 돌아서기만 하고, 끌면 화면이 돌고, 놓은 채 옆으로 걸으면 벽이 이어진다', async (enter) => {
    const page = await enter(await make(), 0);
    await home(page);
    await page.waitForTimeout(1000);
    const from = await at(page);
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction((h) => Math.abs(Math.sin(window.__village.player.heading - h)) > 0.999, from.heading);
    await page.keyboard.press('ArrowUp');
    await page.waitForTimeout(600);
    const back = await at(page);
    assert.ok(Math.hypot(back.x - from.x, back.z - from.z) < 0.1, '톡 눌렀는데 걸어감');
    await hold(page, ['Space', 'ArrowRight'], () => window.__village.house(0).get(8, 0, 11) === 1);
    await page.waitForTimeout(500);
    const row = [];
    for (let x = 3; x < 9; x++) row.push(await block(page, 0, x, 0, 11));
    assert.equal(row.join(''), '111111');
    assert.ok(Math.abs(Math.sin((await at(page)).heading)) < 0.01, '옆걸음인데 돌아섬');
    await page.keyboard.up('Space');
    await page.screenshot({ path: root + 'test-results/build-wall.png' });
    // 화면을 반의반 바퀴쯤 끌고 위 키를 누르면 이제 다른 쪽으로 걷는다
    await page.mouse.move(700, 300);
    await page.mouse.down();
    await page.mouse.move(700 - 345, 300, { steps: 8 });
    await page.mouse.up();
    await page.keyboard.press('ArrowUp');
    await page.waitForFunction(() => Math.abs(Math.sin(window.__village.player.heading)) > 0.99);
    assert.deepEqual(page.problems, []);
  }),

  run('재료가 없으면 문제 풀기를 알려 주고 음수가 되지 않는다', async (enter) => {
    const page = await enter(await make(), 0);
    await home(page);
    // 같은 칸에 놓고 옆 높이로 옮기기를 20번: 두 자리에서 높이 10칸씩
    for (let side = 0; side < 2; side++) {
      for (let y = 0; y < 10; y++) {
        await page.keyboard.press('Space');
        await page.keyboard.press('KeyR');
      }
      for (let y = 0; y < 10; y++) await page.keyboard.press('KeyF');
      if (side === 0) await sideStep(page, 'ArrowRight');
    }
    await stock(page, 0);
    assert.equal(await count(page, 0), 20);
    await sideStep(page, 'ArrowRight');
    await page.keyboard.press('Space');
    await page.getByText('블록이 없어요. P 키로 문제를 풀면 받을 수 있어요').waitFor();
    assert.equal(await count(page, 0), 20);
    await page.keyboard.press('KeyP');
    await page.getByRole('dialog').getByText('1 + 1').waitFor();
    await page.keyboard.type('2');
    await page.keyboard.press('Enter');
    await stock(page, 20);
  }),

  run('문제 창에서는 짓기 키가 새지 않고, 갇히면 H로 나온다', async (enter) => {
    const page = await enter(await make(), 0);
    await home(page);
    await page.keyboard.press('KeyP');
    await page.getByRole('dialog').getByText('1 + 1').waitFor();
    const before = await at(page);
    await page.keyboard.type(' xhre qf');
    await page.waitForTimeout(300);
    assert.equal(builds(page), 0);
    assert.deepEqual(await at(page), before);
    await page.keyboard.press('Escape');
    // 안으로 들어가 네 방향을 막는다
    await hold(page, ['ArrowUp'], () => window.__village.player.z < -38);
    for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) {
      await page.keyboard.press(key);
      await page.waitForTimeout(400);
      await page.keyboard.press('Space');
    }
    const inside = await at(page);
    for (const key of ['ArrowUp', 'ArrowDown']) {
      await page.keyboard.down(key);
      await page.waitForTimeout(700);
      await page.keyboard.up(key);
    }
    const still = await at(page);
    assert.ok(Math.hypot(still.x - inside.x, still.z - inside.z) < 1, '갇히지 않음');
    await page.screenshot({ path: root + 'test-results/build-inside.png' });
    await page.keyboard.press('h');
    await page.waitForFunction((z) => window.__village.player.z > z + 1.5, still.z);
    await page.screenshot({ path: root + 'test-results/build-out.png' });
    assert.deepEqual(page.problems, []);
  }),

  run('인터넷이 느리고 다른 키를 누르고 있어도 H를 누르면 집터 앞에 머문다', async (enter) => {
    const code = await make();
    await Promise.all(['ArrowLeft', 'ArrowDown'].map(async (key, i) => {
      const page = await enter(code, i, undefined, 150);
      await home(page);
      await hold(page, ['ArrowUp'], () => window.__village.player.z < -43);
      await page.waitForTimeout(2000);
      await page.keyboard.down(key);
      await page.keyboard.down('Space');
      await page.waitForTimeout(250);
      await page.keyboard.press('h');
      await page.waitForFunction(() => window.__village.player.z > -33.6);
      await page.waitForTimeout(500);
      await page.keyboard.up(key);
      await page.waitForTimeout(1000);
      assert.ok((await at(page)).z > -33.6, `${key}: 다시 집 안으로 끌려감`);
      await page.keyboard.up('Space');
      const front = () => page.evaluate((p) => [0, 1, 2, 3, 4, 5, 6].map((x) => window.__village.house(p).get(x, 0, 11)).join(''), i);
      assert.equal(await front(), '0000000', `${key}: 누르고 있던 Space로 집 앞에 블록이 생김`);
      const left = await count(page, i);
      await page.keyboard.press('h');
      // 집에 도착하기 전에 누른 것은 놓이지 않으므로 놓일 때까지 누른다
      for (let t = 0; t < 40 && (await count(page, i)) === left; t++) {
        await page.keyboard.press('Space');
        await page.waitForTimeout(100);
      }
      await page.waitForTimeout(1000);
      assert.equal(await count(page, i), left + 1, `${key}: 집 앞에서 놓을 수 없음`);
    }));
  }),

  run('친구가 서 있으면 놓지 못하고 까닭을 알려 준다', async (enter) => {
    const code = await make();
    const [a, b] = [await enter(code, 0), await enter(code, 1)];
    await home(a);
    await home(b);
    // 하람 집터(x -46)의 셋째 칸, 하람 바로 앞(z -34.5)까지 간다
    const face = async (key) => {
      await b.keyboard.press(key);
      await b.waitForTimeout(400);
      await b.keyboard.press('KeyZ');
      await b.waitForTimeout(1200);
    };
    await face('ArrowLeft');
    await hold(b, ['ArrowUp'], () => window.__village.player.x < -42.3);
    await face('ArrowRight');
    await hold(b, ['ArrowUp'], () => window.__village.player.z < -34.3);
    await a.waitForFunction(() => window.__village.seen().people.some((p) => p.id === 1 && p.x < -42 && p.z < -34));
    await a.keyboard.press('Space');
    await a.getByText('친구가 서 있어서 놓을 수 없어요').waitFor();
    await stock(a, 20);
    assert.equal(await count(a, 0), 0);
  }),

  run('작은 화면과 마우스로도 지을 수 있고, 막대가 서로 겹치지 않는다', async (enter) => {
    const page = await enter(await make(), 0, { width: 1024, height: 600 });
    await page.getByRole('button', { name: 'H 우리 집' }).click();
    const bar = page.getByRole('group', { name: '집 짓기' });
    await bar.getByRole('button', { name: '창문', exact: true }).click();
    assert.equal(await bar.getByRole('button', { name: '창문', exact: true }).getAttribute('aria-pressed'), 'true');
    await bar.getByRole('button', { name: '놓기' }).click();
    await until(page, 0, 3, 0, 11, 6);
    await page.keyboard.press('KeyR');
    await page.keyboard.press('Space');
    await until(page, 0, 3, 1, 11, 6);
    await bar.getByRole('button', { name: '부수기' }).click();
    await until(page, 0, 3, 1, 11, 0);
    const [top, build, phrases] = await Promise.all(['#top', '#build', '#phrases'].map((s) => page.locator(s).boundingBox()));
    assert.ok(build.y + build.height <= phrases.y && top.y + top.height < build.y, '막대가 겹침');
    assert.ok(phrases.y + phrases.height <= 600 && build.x >= 0 && build.x + build.width <= 1024);
    await page.screenshot({ path: root + 'test-results/build-small.png' });
  }),
]);

await run('새로고침해도, 서버를 껐다 켜도 집이 그대로다', async (enter) => {
  const page = await enter(await make(), 0);
  await home(page);
  await page.keyboard.press('Space');
  await stock(page, 19);
  await page.reload();
  await stock(page, 19);
  assert.equal(await block(page, 0, 3, 0, 11), 1);
  const { port, folder, stop } = server;
  await stop({ keep: true });
  await page.getByText('다시 연결하고 있어요').waitFor();
  await page.keyboard.press('Space');
  await page.keyboard.press('KeyX'); // 끊긴 동안에는 바뀌지 않는다
  assert.equal(await block(page, 0, 3, 0, 11), 1);
  server = await startServer({ port, folder });
  await page.getByText('다시 연결하고 있어요').waitFor({ state: 'hidden' });
  await stock(page, 19);
  await home(page);
  await page.keyboard.press('KeyX');
  await stock(page, 20);
  assert.equal(await count(page, 0), 0);
});

await browser.close();
await server.stop();
process.exit();
