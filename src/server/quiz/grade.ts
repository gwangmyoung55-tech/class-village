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
  if (p.reduced && value.decimal) return 'form';
  return p.reduced && !value.reduced ? 'reduce' : 'right';
}

/** 수로 채점되는 정답인지. 아니면 글자가 똑같아야 맞다. */
export const isNumber = (answer: string) => readNumber(tidy(answer)) !== null;

/** 전각 글자와 ½ 같은 글자, '4분의 3'을 모두 3/4 꼴로 맞춘다. */
const tidy = (text: string) =>
  text
    .replace(/[¼-¾⅐-⅞]/g, ' $&')
    .normalize('NFKC')
    .replaceAll('⁄', '/')
    .replaceAll(',', '')
    .replace(/(\d+)\s*분의\s*(\d+)/g, '$2/$1')
    .trim();
const squeeze = (text: string) => text.replace(/\s/g, '');

function withoutUnit(text: string, suffix?: string): string {
  if (!suffix) return text;
  const given = text.toLowerCase().replace(/\s*뒤$/, '');
  const unit = [tidy(suffix).toLowerCase(), ...(suffix === '°' ? ['도'] : [])].find((u) => given.endsWith(u));
  return unit ? given.slice(0, -unit.length).trim() : text;
}

function readNumber(text: string): { n: bigint; d: bigint; reduced: boolean; decimal: boolean } | null {
  const fraction = /^(-?)(?:(\d{1,9})(?:\s+|\s*[과와]\s*))?(\d{1,9})\s*\/\s*(\d{1,9})$/.exec(text);
  if (fraction) {
    const [, sign, whole = '0', top, bottom] = fraction;
    const d = BigInt(bottom);
    if (d === 0n) return null;
    const n = BigInt(whole) * d + BigInt(top);
    return { n: sign ? -n : n, d, reduced: gcd(Number(top), Number(bottom)) === 1, decimal: false };
  }
  const decimal = /^(-?)(\d{0,9})(?:\.(\d{1,9}))?$/.exec(text);
  if (!decimal || !/\d/.test(text)) return null;
  const [, sign, whole, point = ''] = decimal;
  const n = BigInt(whole + point);
  return { n: sign ? -n : n, d: 10n ** BigInt(point.length), reduced: !point, decimal: Boolean(point) };
}
