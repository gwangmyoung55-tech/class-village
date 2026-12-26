import type { Dice, Maker, Problem } from './problem';
import { semester1 } from './semester1';
import { semester2 } from './semester2';

/** 5학년 수학 단원 (2022 개정 교육과정). weight가 크면 더 자주 나온다. */
export const UNITS: { id: string; name: string; semester: 1 | 2; weight: number }[] = [
  { id: 'mix', name: '자연수의 혼합 계산', semester: 1, weight: 1 },
  { id: 'factor', name: '약수와 배수', semester: 1, weight: 1 },
  { id: 'relation', name: '대응 관계', semester: 1, weight: 1 },
  { id: 'fraction', name: '약분과 통분', semester: 1, weight: 2 },
  { id: 'fraction-add', name: '분수의 덧셈과 뺄셈', semester: 1, weight: 2 },
  { id: 'area', name: '다각형의 둘레와 넓이', semester: 1, weight: 1 },
  { id: 'range', name: '수의 범위와 어림하기', semester: 2, weight: 1 },
  { id: 'fraction-mul', name: '분수의 곱셈', semester: 2, weight: 2 },
  { id: 'congruent', name: '합동과 대칭', semester: 2, weight: 1 },
  { id: 'decimal', name: '소수의 곱셈', semester: 2, weight: 2 },
  { id: 'box', name: '직육면체', semester: 2, weight: 1 },
  { id: 'average', name: '평균과 가능성', semester: 2, weight: 1 },
];

const MAKERS: Record<string, Maker> = { ...semester1, ...semester2 };
export const KEYS = Object.keys(MAKERS);
const unitOf = (key: string) => UNITS.find((u) => key.startsWith(`${u.id}.`))!;

/** key를 주면 같은 종류의 문제를 새 숫자로, 아니면 고른 단원에서 하나 만든다. */
export function makeBasic(d: Dice, want: { units?: string[]; key?: string }): { key: string; unit: string; problem: Problem } {
  let key = want.key;
  if (!key || !MAKERS[key]) {
    const chosen = UNITS.filter((u) => !want.units?.length || want.units.includes(u.id));
    const unit = d.pick((chosen.length ? chosen : UNITS).flatMap((u) => Array<typeof u>(u.weight).fill(u)));
    key = d.pick(KEYS.filter((k) => unitOf(k) === unit));
  }
  return { key, unit: unitOf(key).name, problem: MAKERS[key](d) };
}
