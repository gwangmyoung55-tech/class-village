import assert from 'node:assert/strict';
import { makeClass, pinOf, startServer } from '../server/start.mjs';
import { makeTeacher, operator, OPERATOR } from '../server/staffClient.mjs';
import { check, launch, root } from './open.mjs';

const server = await startServer({ vars: { OPERATOR_PASSWORD: OPERATOR } });
const op = await operator(server.url);
const browser = await launch();

async function open(path, size = { width: 1366, height: 768 }) {
  const page = await (await browser.newContext({ viewport: size })).newPage();
  page.setDefaultTimeout(15_000);
  page.problems = [];
  page.on('console', (m) => m.type() === 'error' && page.problems.push(m.text()));
  page.on('pageerror', (e) => page.problems.push(String(e)));
  await page.goto(server.url + path);
  return page;
}
const shot = (page, name) => page.screenshot({ path: root + `test-results/${name}.png` });
const click = (page, name) => page.getByRole('button', { name, exact: true }).click();
const says = (page, text) => page.getByText(text).first().waitFor();
const yes = (page, name) => page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
const fits = async (page) =>
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '옆으로 넘침');

async function play(code, name, pin) {
  const page = await open('/');
  await page.getByLabel('반 코드').fill(code);
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name, exact: true }).click();
  await page.getByLabel('비밀번호').fill(pin);
  await page.keyboard.press('Enter');
  await page.locator('#stock', { hasText: '블록' }).waitFor();
  return page;
}
async function signIn(teacher, size) {
  const page = await open('/teacher', size);
  await page.getByLabel('아이디').fill(teacher.login);
  await page.getByLabel('비밀번호').fill(teacher.password);
  await page.keyboard.press('Enter');
  await page.getByRole('heading', { name: '우리 반', exact: true }).waitFor();
  return page;
}

await check('운영자가 초대 코드를 만들고, 선생님이 가입해 반을 열고, 아이가 선생님 문제를 풀면 결과가 보인다', async () => {
  const boss = await open('/operator');
  await boss.getByLabel('비밀번호').fill('wrong');
  await boss.keyboard.press('Enter');
  await says(boss, '맞지 않아요');
  boss.problems.length = 0;
  await boss.getByLabel('비밀번호').fill(OPERATOR);
  await boss.keyboard.press('Enter');
  await click(boss, '초대 코드 만들기');
  const invite = await boss.locator('.big').first().textContent();

  const t = await open('/teacher');
  await click(t, '가입하기');
  await t.getByLabel('초대 코드').fill(invite);
  await t.getByLabel('아이디').fill('햇살샘');
  await t.getByLabel('비밀번호', { exact: true }).fill('sunny-class-5');
  await t.getByLabel('비밀번호 한 번 더').fill('sunny-class-6');
  await t.keyboard.press('Enter');
  await says(t, '서로 달라요');
  await t.getByLabel('비밀번호 한 번 더').fill('sunny-class-5');
  await t.keyboard.press('Enter');
  await says(t, '아직 반이 없어요');
  await click(t, '새 반 만들기');
  await t.getByLabel('반 이름').fill('햇살반');
  await t.keyboard.press('Enter');
  await says(t, '먼저 학생 메뉴에서');
  const code = await t.locator('.code strong').textContent();

  await click(t, '학생');
  await t.getByLabel('별명 (한 줄에 하나씩)').fill('하람\n<b>별</b>\n하람');
  await click(t, '학생 넣기');
  await says(t, "'하람'이 두 번 있어요");
  await t.getByLabel('별명 (한 줄에 하나씩)').fill('하람\n\n 도윤 \n<i>별</i>');
  await click(t, '학생 넣기');
  await says(t, '비밀번호 카드');
  await shot(t, 'staff-pins');
  await t.keyboard.press('Escape');
  await t.keyboard.press('Escape');
  const pin = /\d{4}/.exec(await t.locator('.pin', { hasText: '하람' }).textContent())[0];
  assert.equal(await t.locator('.pin').count(), 3);
  await click(t, '다 적었어요');
  await says(t, '<i>별</i>');
  await shot(t, 'staff-students');

  // 적다 만 별명은 다른 일을 해도 남는다
  await t.getByLabel('별명 (한 줄에 하나씩)').fill('적다 만 별명');
  await click(t, '도윤의 별명 바꾸기');
  await t.getByLabel('새 별명').fill('도도');
  await t.keyboard.press('Enter');
  await says(t, '도도');
  assert.equal(await t.getByLabel('별명 (한 줄에 하나씩)').inputValue(), '적다 만 별명');

  await click(t, '문제');
  await click(t, '기본 문제 훑어보기');
  await says(t, '정답: ');
  await t.getByLabel('단원', { exact: true }).selectOption({ index: 4 });
  await shot(t, 'staff-basics');
  await click(t, '닫기');
  // 고르다 만 설정은 문제를 넣고 지워도 남는다
  await t.getByLabel(/선생님 문제만/).check();
  await click(t, '문제 넣기');
  const form = t.getByRole('dialog');
  await form.getByLabel('문제', { exact: true }).fill('{1/2} + {1/4}은 얼마일까요?');
  await form.getByLabel('정답', { exact: true }).fill('12cm');
  await says(t, '단위는 정답에서 빼고');
  await form.getByLabel('정답', { exact: true }).fill('3/0');
  await form.getByLabel('힌트').fill('통분해 보세요');
  await form.getByRole('button', { name: '저장하기' }).click();
  await says(t, '정답을 채점할 수 없어요');
  t.problems.length = 0;
  await form.getByLabel('정답', { exact: true }).fill('3/4');
  await shot(t, 'staff-problem');
  await form.getByRole('button', { name: '저장하기' }).dblclick();
  await form.waitFor({ state: 'hidden' });
  await says(t, '정답 3/4');
  await says(t, '선생님 문제 1개');
  // 객관식
  await click(t, '문제 넣기');
  await form.getByLabel('문제', { exact: true }).fill('짝수는?');
  await form.getByLabel('객관식으로 내기').check();
  await form.getByLabel('보기 1', { exact: true }).fill('3');
  await form.getByLabel('보기 2', { exact: true }).fill('4');
  await form.getByLabel('힌트').fill('둘씩 묶어요');
  await form.getByRole('button', { name: '저장하기' }).click();
  await says(t, '어느 보기가 정답인지');
  await form.getByLabel('보기 2이 정답').check();
  await form.getByRole('button', { name: '저장하기' }).click();
  await form.waitFor({ state: 'hidden' });
  await says(t, '선생님 문제 2개');
  await t.getByRole('button', { name: '지우기', exact: true }).last().click();
  await yes(t, '문제 지우기');
  await says(t, '선생님 문제 1개');
  assert.ok(await t.getByLabel(/선생님 문제만/).isChecked());
  await click(t, '저장하기');
  await says(t, '다음 문제부터 바뀌어요');
  await shot(t, 'staff-problems');

  await click(t, '마을');
  await t.getByLabel('분 동안').fill('30');
  await click(t, '마을 열기');
  await says(t, '초 남음');
  const kid = await play(code, '하람', pin);
  await kid.keyboard.press('p');
  await kid.getByRole('dialog').getByText(/얼마일까요|짝수는/).waitFor();
  await shot(kid, 'staff-kid');
  await kid.keyboard.type('9');
  await kid.keyboard.press('Enter');
  await kid.getByText('통분해 보세요').waitFor();
  await kid.getByText('초 뒤에 답할 수 있어요').waitFor({ state: 'hidden' });
  await kid.keyboard.type('3/4');
  await kid.keyboard.press('Enter');
  await kid.getByText('정답이에요').first().waitFor();

  await click(t, '결과');
  const row = t.getByRole('row', { name: /하람/ });
  await row.waitFor();
  assert.deepEqual(await row.getByRole('cell').allTextContents(), ['1', '0']);
  await t.getByRole('row', { name: /선생님 문제/ }).waitFor();
  assert.equal(await t.getByRole('button', { name: '마지막으로 연 뒤' }).getAttribute('aria-pressed'), 'true');
  await shot(t, 'staff-results');
  await click(t, '마을');
  await click(t, '지금 닫기');
  await yes(t, '마을 닫기');
  await says(t, '마을이 닫혀 있어요');
  await kid.getByText('지금은 마을이 쉬는 시간이에요').waitFor();

  await boss.reload();
  await click(boss, '햇살샘 정지');
  await yes(boss, '계정 정지');
  await says(boss, '정지됨');
  await shot(boss, 'staff-operator');
  assert.deepEqual([...t.problems, ...boss.problems, ...kid.problems], []);
  await click(t, '← 반 목록');
  await says(t, '로그인이 끝났어요');
});

await check('아이가 노는 동안 집터를 되돌리고 잠그면 아이 화면도 바뀐다', async () => {
  const teacher = await makeTeacher(server.url, op, 'plots');
  const { code } = await teacher('classes', { name: '집 반' });
  const { pins } = await teacher(`classes/${code}`, { do: 'addStudents', names: ['하람', '도윤', '서아', '이안'] });
  await teacher(`classes/${code}`, { do: 'open', minutes: 40 });
  const kid = await play(code, '하람', pins[0].pin);
  const t = await signIn(teacher, { width: 1024, height: 700 });
  await click(t, '집 반 들어가기');
  await says(t, '하람 접속 중');
  await kid.keyboard.press('h');
  const stock = (text) => kid.locator('#stock', { hasText: text }).waitFor();
  await kid.locator('#build:not([hidden])').waitFor();
  await kid.keyboard.press('Space');
  await stock('블록 19');
  await click(t, '← 반 목록');
  await click(t, '집 반 들어가기');
  await says(t, '하람 접속 중');
  await t.getByRole('heading', { name: '집', exact: true }).scrollIntoViewIfNeeded();
  await t.mouse.wheel(0, 500);
  await t.waitForTimeout(300);
  await shot(t, 'staff-village');
  await fits(t);
  await click(t, '하람의 집 되돌리기');
  await yes(t, '집 되돌리기');
  await stock('블록 20');
  await click(t, '하람의 집터 잠그기');
  await says(t, '하람 접속 중 잠김');
  await kid.keyboard.press('Space');
  await kid.getByText('선생님이 우리 집터를 잠갔어요').waitFor();
  await click(t, '반 설정');
  await click(t, '반 코드 새로 바꾸기');
  await yes(t, '코드 바꾸기');
  await says(t, '새 반 코드는');
  assert.notEqual(await t.locator('.code strong').textContent(), code);
  await click(t, '반 지우기');
  await yes(t, '모두 지우기');
  await says(t, '아직 반이 없어요');
  await kid.getByText('지금은 마을이 쉬는 시간이에요').waitFor();
  assert.deepEqual([...t.problems, ...kid.problems], []);
});

await check('마을이 닫히기 5분 전부터 남은 시간이 보인다', async () => {
  const code = await makeClass(server.url, ['하람'], 5.25);
  const kid = await play(code, '하람', pinOf(0));
  assert.equal(await kid.locator('#closing').isVisible(), false);
  await kid.getByText('5분 뒤에 마을이 닫혀요').waitFor({ timeout: 30_000 });
  assert.equal(await kid.locator('#closing').textContent(), '5분 뒤 닫혀요');
  await shot(kid, 'staff-closing');
  assert.deepEqual(kid.problems, []);
});

await browser.close();
await server.stop();
process.exit();
