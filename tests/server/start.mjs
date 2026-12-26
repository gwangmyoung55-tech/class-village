// 시험용 서버를 빈 포트와 임시 저장 폴더로 띄운다
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));

export const freePort = () =>
  new Promise((resolve) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

export async function startServer({ devTools = true, port, folder, vars = {} } = {}) {
  port ??= await freePort();
  const own = !folder;
  folder ??= mkdtempSync(join(tmpdir(), 'village-'));
  const args = [
    'dev', '--local', '--ip', '127.0.0.1', '--port', String(port), '--inspector-port', String(await freePort()),
    '--persist-to', folder, '--var', `DEV_TOOLS:${devTools ? 1 : 0}`, '--show-interactive-dev-session=false',
    ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`]),
  ];
  const child = spawn(join(root, 'node_modules/.bin/wrangler'), args, {
    cwd: root, detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' },
  });
  let log = '';
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('서버가 켜지지 않음\n' + log)), 40_000);
    const read = (d) => {
      log += d;
      if (log.includes('Ready on')) { clearTimeout(timer); resolve(); }
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.on('exit', () => reject(new Error('서버가 꺼짐\n' + log)));
  });
  const stop = async ({ keep = false } = {}) => {
    const gone = new Promise((r) => child.once('exit', r));
    process.kill(-child.pid, 'SIGTERM');
    await gone;
    if (own && !keep) rmSync(folder, { recursive: true, force: true });
  };
  return { url: `http://127.0.0.1:${port}`, port, folder, stop, log: () => log };
}

export async function check(name, body) {
  try {
    await body();
    console.log('PASS', name);
  } catch (e) {
    console.log('FAIL', name, '\n  ', e.message);
    process.exitCode = 1;
  }
}

export async function post(url, body) {
  const r = await fetch(url, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
  const text = await r.text();
  let json = {};
  try { json = JSON.parse(text); } catch {}
  return { status: r.status, text, json };
}

export async function makeClass(url, names, openMinutes = 60, name = '시험 반', quiz) {
  const students = names.map((n, i) => ({ name: n, pin: pinOf(i) }));
  const r = await post(`${url}/dev/class`, { name, students, openMinutes, quiz });
  if (r.status !== 200) throw new Error(`반 만들기 실패 ${r.status} ${r.text}`);
  return r.json.code;
}
export const pinOf = (i) => String(1000 + i);
