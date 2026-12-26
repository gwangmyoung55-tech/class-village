/** 늘 약분되어 있는 분수 */
export type Frac = { n: number; d: number };

export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
export const lcm = (a: number, b: number): number => (a / gcd(a, b)) * b;

export function frac(n: number, d = 1): Frac {
  const g = gcd(Math.abs(n), d);
  return { n: n / g, d: d / g };
}
export const add = (a: Frac, b: Frac): Frac => frac(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Frac, b: Frac): Frac => frac(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Frac, b: Frac): Frac => frac(a.n * b.n, a.d * b.d);

/** 아이가 쓰는 답 모양: 3, 3/4, 1 3/4 */
export function plain({ n, d }: Frac): string {
  if (d === 1) return String(n);
  const whole = Math.floor(n / d);
  return whole ? `${whole} ${n % d}/${d}` : `${n}/${d}`;
}

/** 계산해서 나온 분수를 적고, 약분하거나 대분수로 바꿀 수 있으면 이어서 적는다. */
export function settle(n: number, d: number): string {
  const raw = `{${n}/${d}}`;
  const last = show(frac(n, d));
  return raw === last ? raw : `${raw} = ${last}`;
}

/** 화면에 분수로 그릴 모양 */
export function show(f: Frac): string {
  return f.d === 1 ? String(f.n) : `{${plain(f)}}`;
}
