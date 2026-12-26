// 빌드한 파일을 실제 브라우저로 여는 공용 도구
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
export const PAGE = new URL('../../dist/speed/speed.html', import.meta.url).href;
export const root = fileURLToPath(new URL('../../', import.meta.url));

export const launch = () =>
  chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

export async function openPage(browser, { size, hash = '', init } = {}) {
  const page = await browser.newPage({ viewport: size ?? { width: 1366, height: 768 } });
  const problems = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('request', (r) => /^(https?|wss?):/.test(r.url()) && problems.push('요청 ' + r.url()));
  if (init) await page.addInitScript(init);
  await page.goto(PAGE + hash);
  return { page, problems };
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
