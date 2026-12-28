// 여러 반이 한꺼번에 들어와 놀 때: 느려지지 않는지, 다른 반이 섞이지 않는지
// 인터넷 서버에서: CROWD_URL=https://게임주소 CROWD_PASSWORD=운영자비밀번호 node tests/server/crowd.mjs
// 그때는 끝나고 시험 반을 지우고 시험 선생님을 정지한다.
import assert from 'node:assert/strict';
import { connect, sleep } from './client.mjs';
import { randomBytes } from 'node:crypto';
import { check, post, startServer } from './start.mjs';
import { makeTeacher, operator, OPERATOR } from './staffClient.mjs';

const MARKS = ['가', '나', '다', '라', '마', '바', '사'];
const KIDS = 30;
const WALK_MS = 15_000;

const online = process.env.CROWD_URL;
let server = online ? null : await startServer({ devTools: false, vars: { OPERATOR_PASSWORD: OPERATOR } });
const url = online ?? server.url;
const op = await operator(url, online ? process.env.CROWD_PASSWORD : OPERATOR);
const tag = randomBytes(3).toString('hex');
// 앞의 네 반은 한 선생님, 나머지는 다른 선생님의 반이다
const teachers = [];
for (const part of ['a', 'b']) teachers.push(await makeTeacher(url, op, `crowd-${part}-${tag}`, randomBytes(12).toString('hex')));
const middle = (list, part) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * part))];

const classes = await Promise.all(MARKS.map(async (mark, k) => {
  const teacher = teachers[k < 4 ? 0 : 1];
  const { code } = await teacher('classes', { name: `${mark}반` });
  const tell = async (c) => {
    const r = await teacher(`classes/${code}`, c);
    assert.equal(r.status, 200, `${mark}반 ${c.do} ${r.error}`);
    return r;
  };
  // 별명 '하람'은 모든 반에 있다
  const { pins } = await tell({ do: 'addStudents', names: ['하람', ...Array.from({ length: KIDS - 1 }, (_, i) => `${mark}아이${i + 1}`)] });
  await tell({ do: 'saveProblem', problem: { text: `${mark}반 문제`, answer: String(k + 1), hint: `${mark}반 힌트`, solution: '' } });
  await tell({ do: 'setQuiz', quiz: { source: 'teacher', units: [] } });
  await tell({ do: 'open', minutes: 40 });
  return { mark, k, code, teacher, tell, pins, blocks: (k % 5) + 1, view: async () => (await teacher(`classes/${code}`)).view };
}));

const enter = async (c, i) => {
  const info = await fetch(`${url}/api/class/${c.code}`);
  assert.equal(info.status, 200, `반 찾기 ${info.status}`);
  const r = await post(`${url}/api/class/${c.code}/enter`, c.pins[i]);
  assert.equal(r.status, 200, `들어가기 ${r.status}`);
  return Object.assign(await connect(url, c.code, r.json.token), { token: r.json.token });
};

await check(`${MARKS.length}개 반 ${MARKS.length * KIDS}명이 같은 학교에서 한꺼번에 들어온다`, async () => {
  const waits = [];
  await Promise.all(classes.map(async (c) => {
    c.kids = await Promise.all(c.pins.map(async (_, i) => {
      const start = performance.now();
      const kid = await enter(c, i);
      waits.push(performance.now() - start);
      return kid;
    }));
  }));
  console.log(`  들어오는 데 걸린 시간: 보통 ${(middle(waits, 0.5) / 1000).toFixed(1)}초, 가장 늦은 아이 ${(middle(waits, 1) / 1000).toFixed(1)}초`);
  assert.ok(middle(waits, 1) < 15_000);
});

await check('모두 걷는 동안 친구의 움직임이 바로 보인다', async () => {
  const delays = [];
  for (const c of classes) {
    c.sent = new Map();
    c.kids[0].ws.addEventListener('message', ({ data }) => {
      const m = JSON.parse(data);
      if (m.t !== 'moves') return;
      for (const [id, x, z] of m.moves) {
        const at = c.sent.get(`${id} ${x} ${z}`);
        if (at !== undefined) delays.push(performance.now() - at);
      }
    });
  }
  const end = performance.now() + WALK_MS;
  let step = 0;
  while (performance.now() < end) {
    step++;
    for (const c of classes)
      c.kids.forEach((kid, i) => {
        // 광장 안에서 저마다 다른 크기로 돈다
        const far = 1 + (i % 10) * 0.2;
        const angle = i + (step * 0.24) / far;
        const at = { x: Math.round(Math.cos(angle) * far * 100) / 100, z: Math.round(Math.sin(angle) * far * 100) / 100 };
        c.sent.set(`${i} ${at.x} ${at.z}`, performance.now());
        kid.send({ t: 'move', ...at, heading: 0 });
      });
    await sleep(100);
  }
  await sleep(300);
  console.log(`  친구에게 보이기까지: 보통 ${middle(delays, 0.5).toFixed(0)}ms, 느린 5% ${middle(delays, 0.95).toFixed(0)}ms, 가장 느림 ${middle(delays, 1).toFixed(0)}ms (${delays.length}번)`);
  assert.ok(delays.length > WALK_MS / 100 * MARKS.length * 10, '잰 것이 너무 적음');
  assert.ok(middle(delays, 0.95) < 500);
  for (const c of classes) for (const kid of c.kids) assert.equal(kid.closed, false);
});

await check('모두 문제를 풀고 집을 짓는 동안 한 반을 닫아도 다른 반은 그대로다', async () => {
  const last = classes.at(-1);
  await Promise.all(classes.map((c) => Promise.all(c.kids.map(async (kid) => {
    kid.send({ t: 'ask' });
    const { problem } = await kid.wait('problem', undefined, 10_000);
    kid.send({ t: 'answer', id: problem.id, attempt: 1, text: String(c.k + 1) });
    assert.equal((await kid.wait('result', undefined, 10_000)).result.kind, 'right');
    kid.send({ t: 'home' });
    await kid.wait('fix', (m) => m.home, 10_000);
    for (let n = 1; n <= c.blocks; n++) {
      kid.send({ t: 'build', n, x: n, y: 0, z: 11, block: 1 });
      await kid.wait('stock', (m) => m.n === n, 10_000);
    }
  }))));
  await last.tell({ do: 'close' });
  await Promise.all(last.kids.map((kid) => kid.wait('bye')));
  await sleep(300);
  for (const c of classes) for (const kid of c.kids) assert.equal(kid.closed, c === last, c.mark);
});

await check('어느 아이도 다른 반의 별명, 문제, 집을 받지 않았다', async () => {
  for (const c of classes) {
    const others = MARKS.filter((m) => m !== c.mark).flatMap((m) => [`${m}아이`, `${m}반`]);
    for (const kid of c.kids) {
      const heard = JSON.stringify(kid.got);
      assert.ok(heard.includes(`${c.mark}아이`) && heard.includes(`${c.mark}반 문제`));
      assert.deepEqual(others.filter((word) => heard.includes(word)), [], c.mark);
      assert.ok(kid.of('built').length <= KIDS * c.blocks);
    }
  }
  // 같은 별명이라도 다른 반의 비밀번호나 입장권으로는 들어갈 수 없다
  const [a, b] = classes;
  if (a.pins[0].pin !== b.pins[0].pin) assert.equal((await post(`${url}/api/class/${b.code}/enter`, a.pins[0])).status, 401);
  const lost = await connect(url, b.code);
  lost.send({ t: 'hello', token: a.kids[1].token });
  assert.equal((await lost.wait('bye')).reason, 'login');
  // 다른 선생님은 반을 볼 수 없다
  assert.equal((await teachers[1](`classes/${a.code}`)).status, 404);
  assert.equal((await teachers[0](`classes/${classes[5].code}/results`)).status, 404);
});

await check('반마다 집과 결과가 정확하고, 서버를 껐다 켜도 그대로다', async () => {
  const look = async () => {
    const seen = [];
    for (const c of classes) {
      const { students, missed } = await c.teacher(`classes/${c.code}/results`);
      const view = await c.view();
      assert.deepEqual(students.map((s) => [s.name, s.solved]), c.pins.map((p) => [p.name, 1]));
      assert.deepEqual(missed, []);
      assert.equal(new Set(view.students.map((s) => s.house)).size, 1, '아이마다 같은 모양으로 지었다');
      seen.push(view.students[0].house);
    }
    return seen;
  };
  const before = await look();
  // 블록 수가 다른 다섯 반의 집은 서로 다르다
  assert.equal(new Set(before).size, 5);
  for (const c of classes) for (const kid of c.kids) kid.close();
  if (online) return;
  await server.stop({ keep: true });
  server = await startServer({ port: server.port, folder: server.folder, devTools: false });
  assert.deepEqual(await look(), before);
});

if (online)
  await check('시험 반을 지우고 시험 선생님을 정지한다', async () => {
    for (const c of classes) assert.equal((await c.teacher(`classes/${c.code}`, { do: 'delete' })).status, 204);
    const { desk } = await op('desk');
    for (const t of desk.teachers.filter((t) => t.login.endsWith(tag))) await op('desk', { do: 'stop', id: t.id });
    for (const t of teachers) assert.equal((await t('me')).status, 401);
  });
await server?.stop();
process.exit();
