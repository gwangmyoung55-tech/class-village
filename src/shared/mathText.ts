export type MathPart = string | { whole: string; top: string; bottom: string };

/** 글 속의 {3/4}, {1 3/4}을 분수로 골라낸다. */
export function readMath(text: string): MathPart[] {
  const parts: MathPart[] = [];
  let from = 0;
  for (const m of text.matchAll(/\{(?:(\d+) (?=[\d□]))?([^{}/]+)\/([^{}/]+)\}/g)) {
    if (m.index > from) parts.push(text.slice(from, m.index));
    parts.push({ whole: m[1] ?? '', top: m[2], bottom: m[3] });
    from = m.index + m[0].length;
  }
  if (from < text.length) parts.push(text.slice(from));
  return parts;
}
