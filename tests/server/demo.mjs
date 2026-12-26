import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { check, freePort, post } from './start.mjs';

await check('npm run demo 하나로 시험 반이 준비된다', async () => {
  const child = spawn('npm', ['run', 'demo'], {
    cwd: fileURLToPath(new URL('../../', import.meta.url)), detached: true,
    env: { ...process.env, PORT: String(await freePort()) },
  });
  let log = '';
  child.stdout.on('data', (d) => (log += d));
  child.stderr.on('data', (d) => (log += d));
  try {
    const end = Date.now() + 60_000;
    while (!log.includes('민재') && Date.now() < end) await new Promise((r) => setTimeout(r, 100));
    const url = /주소: (http\S+)/.exec(log)?.[1];
    const code = /반 코드: (\w{6})/.exec(log)?.[1];
    assert.ok(url && code, log);
    assert.match(await (await fetch(url)).text(), /우리 반 마을/);
    const r = await post(`${url}/api/class/${code}/enter`, { name: '하람', pin: '1111' });
    assert.equal(r.status, 200);
  } finally {
    process.kill(-child.pid, 'SIGTERM');
  }
});
process.exit();
