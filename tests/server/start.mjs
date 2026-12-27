// 시험용 서버를 빈 포트와 임시 저장 폴더로 띄운다
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));

export const freePort = () =>
  new Promise((resolve) => {
    // 운영체제가 잠깐씩 빌려주는 번호(32768부터)를 피해, 동시에 도는 시험과 겹치지 않게 한다
    const port = 10_000 + Math.floor(Math.random() * 20_000);
    const s = createServer();
    s.once('error', () => resolve(freePort()));
    s.listen(port, '127.0.0.1', () => s.close(() => resolve(port)));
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

/** 꺼 둔 서버에 저장된 모든 반을 직접 고친다 */
export function changeSaved(folder, sql) {
  for (const file of readdirSync(folder, { recursive: true }).filter((f) => f.endsWith('.sqlite'))) {
    const db = new DatabaseSync(join(folder, file));
    if (db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'students'").get()) db.exec(sql);
    db.close();
  }
}

/** 꺼 둔 서버에 저장된 모든 별명 */
export function savedNames(folder) {
  return readdirSync(folder, { recursive: true }).filter((f) => f.endsWith('.sqlite')).flatMap((file) => {
    const db = new DatabaseSync(join(folder, file));
    const has = db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'students'").get();
    const names = has ? db.prepare('SELECT name FROM students').all().map((s) => s.name) : [];
    db.close();
    return names;
  });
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
