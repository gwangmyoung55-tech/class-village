// 인터넷에 올린 게임에 시험 반을 만든다. 별명은 모두 지어낸 것이고 비밀번호는 매번 새로 뽑는다.
// 사용법: npm run online-class -- https://게임주소 [여는 시간(분), 최대 1440]
import { spawnSync } from 'node:child_process';
import { randomBytes, randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const [url, minutes = '1440'] = process.argv.slice(2);
if (!url?.startsWith('https://')) throw new Error('https://로 시작하는 게임 주소를 적어 주세요.');
const names = ['하람', '도윤', '서아', '지우', '민재', '라온', '별똥별', '솜사탕', '고래', '도토리'];
const students = names.map((name) => ({ name, pin: String(randomInt(10_000)).padStart(4, '0') }));

function secret(args, input) {
  const r = spawnSync('npx', ['wrangler', 'secret', ...args], {
    cwd: fileURLToPath(new URL('../', import.meta.url)), input, encoding: 'utf8', env: { ...process.env, CI: '1' },
  });
  if (r.status !== 0) throw new Error(r.stderr || r.stdout);
}

// 열쇠는 반을 만드는 동안에만 두고 곧바로 지운다
const key = randomBytes(32).toString('base64url');
secret(['put', 'CLASS_KEY'], key);
try {
  let r;
  for (let i = 0; i < 15; i++) {
    r = await fetch(`${url}/dev/class`, {
      method: 'POST',
      headers: { 'x-class-key': key },
      body: JSON.stringify({ name: '시험 반', students, openMinutes: Number(minutes) }),
    });
    if (r.status !== 404) break;
    await new Promise((done) => setTimeout(done, 2000)); // 열쇠가 퍼질 때까지
  }
  if (!r.ok) throw new Error(`반을 만들지 못했어요 (${r.status}).`);
  console.log(`\n반 코드: ${(await r.json()).code}  (${minutes}분 동안 열려요)`);
  for (const s of students) console.log(`  ${s.name}  비밀번호 ${s.pin}`);
} finally {
  secret(['delete', 'CLASS_KEY']);
}
