// 운영자 비밀번호를 새로 뽑아 인터넷 서버에 넣는다. 저장소나 파일에는 남기지 않는다.
// 사용법: npm run operator -- https://게임주소
import { spawnSync } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const [url] = process.argv.slice(2);
if (!url?.startsWith('https://')) throw new Error('https://로 시작하는 게임 주소를 적어 주세요.');
const letters = '23456789abcdefghjkmnpqrstuvwxyz';
const password = Array.from({ length: 4 }, () => Array.from({ length: 5 }, () => letters[randomInt(letters.length)]).join('')).join('-');
const r = spawnSync('npx', ['wrangler', 'secret', 'put', 'OPERATOR_PASSWORD'], {
  cwd: fileURLToPath(new URL('../', import.meta.url)), input: password, encoding: 'utf8', env: { ...process.env, CI: '1' },
});
if (r.status !== 0) throw new Error(r.stderr || r.stdout);
console.log(`\n운영자 화면: ${url.replace(/\/$/, '')}/operator\n운영자 비밀번호: ${password}`);
