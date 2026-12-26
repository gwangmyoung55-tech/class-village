// 기본 문제를 종류마다 두 개씩 담은 확인용 종이를 만든다: npm run problems
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' });
const { KEYS, UNITS, makeBasic } = await vite.ssrLoadModule('/src/server/quiz/basic.ts');
const { makeDice } = await vite.ssrLoadModule('/src/server/quiz/problem.ts');
const { readMath } = await vite.ssrLoadModule('/src/shared/mathText.ts');
await vite.close();

const fractions = (text) =>
  readMath(text).map((m) =>
    typeof m === 'string' ? m : `${m.whole}<span class="f"><i>${m.top}</i><i>${m.bottom}</i></span>`)
    .join('').replaceAll('\n', '<br>');
const dice = makeDice(Math.random);
const card = ({ problem: p }) => `<article>
  <p class="q">${fractions(p.text)}</p>
  ${p.choices ? `<ol>${p.choices.map((c) => `<li>${fractions(c)}</li>`).join('')}</ol>` : ''}
  <p><b>정답</b> ${fractions(/\//.test(p.answer) && !p.choices ? `{${p.answer}}` : p.answer)} ${p.suffix ?? ''}${p.reduced ? ' (기약분수만 정답)' : ''}</p>
  <p><b>힌트</b> ${fractions(p.hint)}</p><p><b>풀이</b><br>${fractions(p.solution)}</p></article>`;
const html = `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>기본 문제 확인</title>
<style>body{max-width:960px;margin:0 auto;padding:24px;font:17px/1.6 'Noto Sans KR','Noto Sans CJK KR','Malgun Gothic','Apple SD Gothic Neo',sans-serif;color:#27314a;word-break:keep-all}
h1{font-size:28px}h2{margin:36px 0 12px;font-size:22px}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr));gap:14px}
article{padding:14px 18px;border:1px solid #c5cbd9;border-radius:10px;break-inside:avoid}p{margin:0 0 8px}.q{font-size:19px;font-weight:700}ol{margin:0 0 8px;padding-left:24px}
.f{display:inline-flex;flex-direction:column;margin:0 3px;vertical-align:middle;text-align:center;line-height:1.2}.f i{padding:0 4px;font-style:normal}.f i+i{border-top:2px solid}</style>
<h1>기본 문제 확인</h1><p>문제 종류 ${KEYS.length}가지를 두 개씩 뽑았어요. 게임에서는 숫자가 매번 바뀌어요.</p>
${UNITS.map((u) => `<h2>${u.semester}학기 · ${u.name}</h2><section>${KEYS.filter((k) => k.startsWith(`${u.id}.`))
  .flatMap((key) => [0, 1].map(() => card(makeBasic(dice, { key })))).join('')}</section>`).join('')}</html>`;
mkdirSync('dist', { recursive: true });
writeFileSync('dist/problems.html', html);
console.log(`문제 종류 ${KEYS.length}가지 → dist/problems.html`);
