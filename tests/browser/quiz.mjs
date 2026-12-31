import assert from 'node:assert/strict';
import { makeClass, pinOf, startServer } from '../server/start.mjs';
import { check, launch, root } from './open.mjs';

const server = await startServer();
const browser = await launch();
const sum = { text: '더해 보세요.\n{1/2} + {1/4}', answer: '3/4', hint: '통분해요 {2/4}', solution: '비밀풀이 {3/4}' };
const pick = { text: '가장 큰 수는?', choices: ['{1/2}', '9', '3'], answer: '9', hint: '견주어 봐요', solution: '9가 가장 커요' };
const teacher = (...problems) => ({ source: 'teacher', problems });

async function play(quiz, { minutes = 60, route } = {}) {
  const code = await makeClass(server.url, ['하람', '도윤'], minutes, '시험 반', quiz);
  const page = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  page.setDefaultTimeout(10_000);
  Object.assign(page, { code, problems: [], sent: [], heard: [] });
  page.on('console', (m) => m.type() === 'error' && page.problems.push(m.text()));
  page.on('pageerror', (e) => page.problems.push(String(e)));
  page.on('websocket', (ws) => {
    ws.on('framesent', (f) => page.sent.push(String(f.payload)));
    ws.on('framereceived', (f) => page.heard.push(String(f.payload)));
  });
  if (route) await page.routeWebSocket(/\/live$/, route);
  await page.goto(server.url);
  await enter(page, '하람', 0);
  return page;
}
async function enter(page, name, i) {
  await page.getByLabel('반 코드').fill(page.code);
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name, exact: true }).click();
  await page.getByLabel('비밀번호').fill(pinOf(i));
  await page.keyboard.press('Enter');
  await page.getByText('블록 20 · 미끼 3').waitFor();
}
const says = (page, text) => page.getByRole('dialog').getByText(text).waitFor();
const type = async (page, text) => {
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
};
// 다음으로 넘어가는 단추가 눌리게 된 뒤에 Enter
const next = async (page) => {
  await page.locator('#quiz-next:not([aria-disabled=true])').waitFor();
  await page.keyboard.press('Enter');
};
const ready = (page) => page.getByText('초 뒤에 답할 수 있어요').waitFor({ state: 'hidden' });
const at = (page) => page.evaluate(() => ({ ...window.__village.player }));
const count = (list, text) => list.filter((m) => m.includes(text)).length;

await Promise.all([
  check('키보드만으로 문제를 풀고 재료를 받는다', async () => {
    const page = await play(teacher(sum));
    await page.keyboard.press('p');
    await says(page, '더해 보세요');
    assert.equal(await page.getByLabel('답', { exact: true }).inputValue(), '', '여는 키가 답 칸에 들어감');
    assert.equal(await page.getByRole('dialog').getByRole('img').first().getAttribute('aria-label'), '2분의 1');
    await type(page, '6/8');
    await says(page, '정답이에요! 블록 20개와 미끼 1개를 받았어요');
    await page.getByText('블록 40 · 미끼 4').waitFor();
    await next(page);
    await says(page, '더해 보세요');
    assert.equal(await page.getByLabel('답', { exact: true }).inputValue(), '');
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    const before = await at(page);
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(500);
    await page.keyboard.up('ArrowUp');
    assert.notEqual((await at(page)).z, before.z, '닫은 뒤 걷지 못함');
    assert.deepEqual(page.problems, []);
    await page.context().close();
  }),

  check('틀리면 힌트, 5초 기다림, 풀이, 비슷한 문제로 이어진다', async () => {
    const page = await play(teacher(sum));
    await page.keyboard.press('p');
    await says(page, '더해 보세요');
    await type(page, '모름');
    await says(page, '숫자로 써 주세요. 분수는 3/4, 대분수는 1 3/4처럼 써요');
    await page.getByLabel('답', { exact: true }).fill('');
    await type(page, '2/6');
    await says(page, '아쉬워요. 힌트를 보고 다시 해 보세요');
    await says(page, '통분해요');
    assert.equal(count(page.heard, '비밀풀이'), 0);
    const sent = count(page.sent, '"answer"');
    await page.keyboard.press('Enter');
    assert.equal(count(page.sent, '"answer"'), sent, '기다리는 동안 답이 나감');
    await page.screenshot({ path: root + 'test-results/quiz-hint.png' });
    // 닫았다 열어도 힌트와 기다림이 이어진다
    await page.keyboard.press('Escape');
    await page.keyboard.press('p');
    await says(page, '통분해요');
    await page.getByText('초 뒤에 답할 수 있어요').waitFor();
    await ready(page);
    await page.getByLabel('답', { exact: true }).fill('');
    await type(page, '1');
    await says(page, '비밀풀이');
    // 급하게 한 번 더 눌러도 풀이가 사라지지 않는다
    await page.waitForTimeout(400);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    assert.ok(await page.getByText('비밀풀이').isVisible(), '풀이를 읽기도 전에 넘어감');
    await page.screenshot({ path: root + 'test-results/quiz-solution.png' });
    await page.getByRole('button', { name: '다시 도전하기' }).waitFor();
    await next(page);
    await says(page, '더해 보세요');
    await ready(page);
    await type(page, '3/4');
    await page.getByText('블록 40 · 미끼 4').waitFor();
    assert.deepEqual(page.problems, []);
    await page.context().close();
  }),

  check('객관식은 숫자 키로도 방향키로도 고르고, 인사나 걷기로 새지 않는다', async () => {
    const page = await play(teacher(pick));
    // 걷는 키를 누른 채 창을 연다
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(300);
    await page.keyboard.press('p');
    await says(page, '가장 큰 수는?');
    const stopped = await at(page);
    await page.keyboard.up('ArrowUp');
    await page.keyboard.press('Enter'); // 고르기 전에는 답이 나가지 않는다
    assert.equal(count(page.sent, '"answer"'), 0);
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowLeft');
    await page.screenshot({ path: root + 'test-results/quiz-choice.png' });
    await page.keyboard.press('Enter');
    await says(page, '정답이에요!');
    await next(page);
    await page.getByRole('dialog').getByRole('button', { name: /9/ }).waitFor();
    await page.keyboard.press('2');
    await says(page, '정답이에요!');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    assert.deepEqual(await at(page), stopped, '문제를 푸는 동안이나 닫은 뒤에 걸음');
    assert.equal(count(page.sent, '"say"'), 0);
    await page.keyboard.press('2');
    await page.waitForTimeout(200);
    assert.equal(count(page.sent, '"say"'), 1);
    await page.getByText('블록 60 · 미끼 5').waitFor();
    await page.context().close();
  }),

  check('답을 보낸 순간 끊겨도 보상은 한 번이고 결과가 보인다', async () => {
    let cut = 0;
    const page = await play(teacher(sum), {
      route: (ws) => {
        const up = ws.connectToServer();
        ws.onMessage((m) => {
          up.send(m);
          if (String(m).includes('"answer"') && !cut++) setTimeout(() => (up.close(), ws.close()), 0);
        });
        up.onMessage((m) => (String(m).includes('"result"') && cut === 1 && !page.again ? (page.again = true) : ws.send(m)));
      },
    });
    await page.keyboard.press('p');
    await says(page, '더해 보세요');
    await type(page, '3/4');
    await says(page, '정답이에요!');
    await page.getByText('블록 40 · 미끼 4').waitFor();
    assert.ok(cut >= 2, '답을 다시 보내지 않음');
    await page.context().close();
  }),

  check('마을이 닫히거나 다른 아이가 들어오면 앞 아이의 문제가 남지 않는다', async () => {
    const closing = await play(teacher(sum), { minutes: 20 / 60 });
    await closing.keyboard.press('p');
    await says(closing, '더해 보세요');
    await closing.getByText('지금은 마을이 쉬는 시간이에요').waitFor({ timeout: 30_000 });
    assert.equal(await closing.getByRole('dialog').isVisible(), false);
    await closing.context().close();

    const page = await play(teacher(sum, pick));
    await page.keyboard.press('p');
    await says(page, '문제');
    await page.keyboard.type('12345');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: '나가기' }).click();
    await enter(page, '도윤', 1);
    assert.equal(await page.getByRole('dialog').isVisible(), false);
    const asks = count(page.sent, '"ask"');
    await page.keyboard.press('p');
    await page.waitForTimeout(500);
    assert.equal(count(page.sent, '"ask"'), asks + 1);
    await page.context().close();
  }),
]);

await browser.close();
await server.stop();
process.exit();
