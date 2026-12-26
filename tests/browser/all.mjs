// 브라우저 시험을 동시에 돌린다
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const run = (file) =>
  new Promise((done) =>
    spawn(process.execPath, [fileURLToPath(new URL(file, import.meta.url))], { stdio: 'inherit' }).on('exit', done));
const codes = await Promise.all(['./village.mjs', './speedTest.mjs', './together.mjs', './quiz.mjs'].map(run));
process.exit(codes.some(Boolean) ? 1 : 0);
