import { gcd } from './fraction';
import type { Problem } from './problem';

/** form: 무슨 답인지 읽을 수 없음, reduce: 값은 맞지만 기약분수가 아님 */
export type Grade = 'right' | 'wrong' | 'form' | 'reduce';

export function grade(p: Problem, text: string): Grade {
  if (p.choices) {
    if (!/^\d$/.test(text) || Number(text) >= p.choices.length) return 'form';
    return p.choices[Number(text)] === p.answer ? 'right' : 'wrong';
  }
  const given = tidy(text);
  const answer = readNumber(tidy(p.answer));
  if (!answer) {
    if (!given) return 'form';
    return squeeze(given) === squeeze(tidy(p.answer)) ? 'right' : 'wrong';
  }
  const value = readNumber(withoutUnit(given, p.suffix));
  if (!value) return 'form';
  if (value.n * answer.d !== answer.n * value.d) return 'wrong';
  return p.reduced && !value.reduced ? 'reduce' : 'right';
}

const tidy = (text: string) => text.normalize('NFKC').replace(/[,⁄]/g, (c) => (c === ',' ? '' : '/')).trim();
const squeeze = (text: string) => text.replace(/\s/g, '');

function withoutUnit(text: string, suffix?: string): string {
  const unit = suffix && tidy(suffix);
  return unit && text.endsWith(unit) ? text.slice(0, -unit.length).trim() : text;
}

function readNumber(text: string): { n: bigint; d: bigint; reduced: boolean } | null {
  const fraction = /^(-?)(?:(\d{1,9})(?:\s+|\s*과\s*))?(\d{1,9})\s*\/\s*(\d{1,9})$/.exec(text);
  if (fraction) {
    const [, sign, whole = '0', top, bottom] = fraction;
    const d = BigInt(bottom);
    if (d === 0n) return null;
    const n = BigInt(whole) * d + BigInt(top);
    return { n: sign ? -n : n, d, reduced: gcd(Number(top), Number(bottom)) === 1 };
  }
  const decimal = /^(-?)(\d{0,9})(?:\.(\d{1,9}))?$/.exec(text);
  if (!decimal || !/\d/.test(text)) return null;
  const [, sign, whole, point = ''] = decimal;
  const n = BigInt(whole + point);
  return { n: sign ? -n : n, d: 10n ** BigInt(point.length), reduced: !point };
}
