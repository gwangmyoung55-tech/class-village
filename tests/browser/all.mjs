// 브라우저 시험을 네 묶음으로 나눠 돌린다. 한꺼번에 돌리면 화면이 느려져 시간을 재는 시험이 어긋난다.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const run = (file) =>
  new Promise((done) =>
    spawn(process.execPath, [fileURLToPath(new URL(file, import.meta.url))], { stdio: 'inherit' }).on('exit', done));
const codes = [];
for (const group of [['./quiz.mjs', './village.mjs'], ['./fish.mjs', './bridge.mjs', './items.mjs'], ['./build.mjs', './speedTest.mjs', './together.mjs'], ['./staff.mjs', './touchpad.mjs']])
  codes.push(...(await Promise.all(group.map(run))));
process.exit(codes.some(Boolean) ? 1 : 0);
