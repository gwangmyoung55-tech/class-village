import { describe, expect, test } from 'vitest';
import { KEYS, makeBasic, UNITS } from '../src/server/quiz/basic';
import { grade } from '../src/server/quiz/grade';
import { makeDice, type Problem } from '../src/server/quiz/problem';

// 되풀이해도 같은 숫자가 나오는 난수 (mulberry32)
function seeded(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
const many = (key: string, count = 300) =>
  Array.from({ length: count }, (_, i) => makeBasic(makeDice(seeded(i * 7919 + 1)), { key }).problem);

// 게임 코드를 쓰지 않는 계산기: 식 한 줄을 [분자, 분모]로 계산한다
type Q = [bigint, bigint];
const add = ([a, b]: Q, [c, d]: Q): Q => [a * d + c * b, b * d];
const mul = ([a, b]: Q, [c, d]: Q): Q => [a * c, b * d];
function calc(line: string): Q {
  const tokens = line.match(/\{[^}]+\}|[\d.]+|[-+×÷()]/g)!;
  let i = 0;
  const atom = (): Q => {
    const t = tokens[i++];
    if (t === '(') {
      const v = sum();
      i++;
      return v;
    }
    return number(t.replace(/[{}]/g, ''));
  };
  const product = (): Q => {
    let v = atom();
    while (tokens[i] === '×' || tokens[i] === '÷') {
      const op = tokens[i++];
      const [n, d] = atom();
      v = mul(v, op === '×' ? [n, d] : [d, n]);
    }
    return v;
  };
  const sum = (): Q => {
    let v = product();
    while (tokens[i] === '+' || tokens[i] === '-') {
      const op = tokens[i++];
      const [n, d] = product();
      v = add(v, op === '+' ? [n, d] : [-n, d]);
    }
    return v;
  };
  const v = sum();
  expect(i).toBe(tokens.length);
  return v;
}
function number(t: string): Q {
  const m = /^(?:(\d+) )?(\d+)\/(\d+)$/.exec(t);
  if (m) return [BigInt(m[1] ?? 0) * BigInt(m[3]) + BigInt(m[2]), BigInt(m[3])];
  const [whole, point = ''] = t.split('.');
  return [BigInt(whole + point), 10n ** BigInt(point.length)];
}
const same = ([a, b]: Q, [c, d]: Q) => a * d === c * b;
const nums = (p: Problem) => p.text.match(/\d+(\.\d+)?/g)!.map(Number);
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

test('단원은 열두 개이고 저마다 두 종류 이상의 문제가 있다', () => {
  expect(UNITS.length).toBe(12);
  for (const u of UNITS) expect(KEYS.filter((k) => k.startsWith(u.id + '.')).length).toBeGreaterThanOrEqual(2);
});

describe.each(KEYS)('%s', (key) => {
  test('읽을 수 있고 답이 맞다', () => {
    const all = many(key);
    for (const p of all) {
      const show = JSON.stringify(p);
      expect(show).not.toMatch(/NaN|undefined|null|Infinity|\d{8}/);
      expect(p.text + p.hint + p.solution + p.answer, show).not.toMatch(/\d\.(?!\d)/);
      expect(p.text.length, show).toBeLessThan(200);
      expect(p.hint.length, show).toBeGreaterThan(8);
      expect(p.solution.replace(/[{}]/g, ''), show).toContain(p.answer.replace(/[{}]/g, ''));
      expect(show, show).not.toMatch(/(\{[^}]+\}) = \1(?!\d)/);
      if (p.choices) {
        expect(new Set(p.choices).size, show).toBe(p.choices.length);
        expect(p.choices.length).toBeGreaterThanOrEqual(3);
        expect(p.choices.length).toBeLessThanOrEqual(4);
        expect(p.choices.filter((_, i) => grade(p, String(i)) === 'right'), show).toEqual([p.answer]);
      } else {
        expect(grade(p, p.answer), show).toBe('right');
        expect(p.answer, show).not.toMatch(/^-|^0$/);
      }
    }
    // 새 숫자로 다시 냈을 때 같은 문제가 자꾸 나오지 않는다
    expect(new Set(all.map((p) => p.text + p.choices)).size).toBeGreaterThanOrEqual(3);
  });
});

test('식은 따로 계산해도 답이 같다', () => {
  let checked = 0;
  for (const key of KEYS)
    for (const p of many(key)) {
      const line = p.text.split('\n').at(-1)!;
      if (p.choices || !/^[\d.{}/ ()+×÷-]+$/.test(line) || !/ [-+×÷] /.test(line)) continue;
      expect(same(calc(line), number(p.answer)), `${p.text} → ${p.answer}`).toBe(true);
      checked++;
    }
  expect(checked).toBeGreaterThan(300 * 10);
});

test('하나씩 세어도 답이 같다', () => {
  for (const p of many('factor.gcd')) {
    const [a, b] = nums(p);
    expect(Math.max(...upTo(a).filter((n) => a % n === 0 && b % n === 0))).toBe(Number(p.answer));
  }
  for (const p of many('factor.lcm')) {
    const [a, b] = nums(p);
    expect(upTo(a * b).find((n) => n % a === 0 && n % b === 0)).toBe(Number(p.answer));
  }
  for (const p of many('factor.count')) {
    const [a] = nums(p);
    expect(upTo(a).filter((n) => a % n === 0).length).toBe(Number(p.answer));
  }
  for (const p of many('factor.not')) {
    const [n] = nums(p);
    for (const c of p.choices!) expect(Number(c)).toBeLessThan(n);
    expect(p.choices!.filter((c) => n % Number(c) !== 0)).toEqual([p.answer]);
  }
  for (const p of many('range.count')) {
    const [a, b] = nums(p);
    const from = p.text.includes('이상') ? (n: number) => n >= a : (n: number) => n > a;
    const to = p.text.includes('이하') ? (n: number) => n <= b : (n: number) => n < b;
    expect(p.text).toMatch(/\d+ (이상|초과) \d+ (이하|미만)/);
    expect(upTo(200).filter((n) => from(n) && to(n)).length).toBe(Number(p.answer));
  }
  for (const p of many('range.round')) {
    const n = nums(p).at(-1)!;
    const unit = p.text.includes('천의') ? 1000 : p.text.includes('백의') ? 100 : 10;
    const how = p.text.includes('반올림') ? Math.round : p.text.includes('올림') ? Math.ceil : Math.floor;
    expect(how(n / unit) * unit).toBe(Number(p.answer));
  }
  for (const p of many('average.mean')) {
    const n = nums(p);
    expect(new Set(n).size, p.text).toBeGreaterThan(1);
    expect(n.reduce((a, b) => a + b) / n.length).toBe(Number(p.answer));
  }
  for (const p of many('fraction.compare')) {
    const [a, b] = p.text.match(/\{[^}]+\}/g)!.map((t) => number(t.replace(/[{}]/g, '')));
    const big = a[0] * b[1] - b[0] * a[1];
    expect(p.choices![big > 0n ? 0 : big < 0n ? 1 : 2]).toBe(p.answer);
  }
  for (const p of many('fraction.fill')) {
    const [a, b, c] = nums(p);
    expect(a * c).toBe(b * Number(p.answer));
  }
});

test('단원을 고르면 그 단원만 나오고, 분수와 소수가 더 자주 나온다', () => {
  const dice = makeDice(seeded(5));
  for (let i = 0; i < 200; i++)
    expect(['평균과 가능성', '약수와 배수']).toContain(makeBasic(dice, { units: ['average', 'factor'] }).unit);
  const count: Record<string, number> = {};
  for (let i = 0; i < 6000; i++) {
    const { unit } = makeBasic(dice, {});
    count[unit] = (count[unit] ?? 0) + 1;
  }
  expect(Object.keys(count).length).toBe(12);
  expect(count['분수의 덧셈과 뺄셈'] / count['직육면체']).toBeGreaterThan(1.5);
});
