// 서버 시험을 동시에 돌린다
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const run = (file) =>
  new Promise((done) =>
    spawn(process.execPath, [fileURLToPath(new URL(file, import.meta.url))], { stdio: 'inherit' }).on('exit', done));
const codes = await Promise.all(['./enter.mjs', './look.mjs', './items.mjs', './live.mjs', './quiz.mjs', './build.mjs', './fish.mjs', './bridge.mjs', './staff.mjs', './teach.mjs', './demo.mjs', './online.mjs'].map(run));
// 빠르기를 재므로 혼자 돌린다
codes.push(await run('./crowd.mjs'));
process.exit(codes.some(Boolean) ? 1 : 0);
