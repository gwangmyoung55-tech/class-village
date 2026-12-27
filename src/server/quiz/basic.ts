import { UNITS } from '../../shared/units';
import type { Dice, Maker, Problem } from './problem';
import { semester1 } from './semester1';
import { semester2 } from './semester2';

export { UNITS };

const MAKERS: Record<string, Maker> = { ...semester1, ...semester2 };
export const KEYS = Object.keys(MAKERS);
export const unitOf = (key: string) => UNITS.find((u) => key.startsWith(`${u.id}.`))!;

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
