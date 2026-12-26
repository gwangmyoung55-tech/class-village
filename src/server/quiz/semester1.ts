import { add, frac, gcd, lcm, plain, settle, show, sub } from './fraction';
import type { Dice, Maker } from './problem';

/** 1보다 작은 기약분수 */
export function proper(d: Dice, bottoms: number[]) {
  for (;;) {
    const bottom = d.pick(bottoms);
    const top = d.int(1, bottom - 1);
    if (gcd(top, bottom) === 1) return frac(top, bottom);
  }
}

/** 분모가 서로 다른 두 분수 */
function twoFractions(d: Dice) {
  for (;;) {
    const a = proper(d, [2, 3, 4, 5, 6, 8, 9, 10, 12]);
    const b = proper(d, [2, 3, 4, 5, 6, 8, 9, 10, 12]);
    if (a.d !== b.d && lcm(a.d, b.d) <= 60) return [a, b];
  }
}

const mixedText = (whole: number, top: number, bottom: number) => `{${whole ? `${whole} ` : ''}${top}/${bottom}}`;

export const semester1: Record<string, Maker> = {
  'mix.addsub': (d) => {
    const b = d.int(12, 39);
    const a = b + d.int(11, 45);
    const c = d.int(6, 29);
    return {
      text: `계산해 보세요.\n${a} - ${b} + ${c}`,
      answer: String(a - b + c),
      hint: '덧셈과 뺄셈이 섞여 있으면 앞에서부터 차례로 계산해요.',
      solution: `${a} - ${b} = ${a - b}\n${a - b} + ${c} = ${a - b + c}`,
    };
  },
  'mix.muldiv': (d) => {
    const b = d.int(2, 9);
    const q = d.int(3, 12);
    const c = d.int(2, 9);
    return {
      text: `계산해 보세요.\n${b * q} ÷ ${b} × ${c}`,
      answer: String(q * c),
      hint: '곱셈과 나눗셈이 섞여 있으면 앞에서부터 차례로 계산해요.',
      solution: `${b * q} ÷ ${b} = ${q}\n${q} × ${c} = ${q * c}`,
    };
  },
  'mix.order': (d) => {
    const [a, b, c] = [d.int(10, 40), d.int(3, 9), d.int(3, 9)];
    const e = d.int(2, a);
    return {
      text: `계산해 보세요.\n${a} + ${b} × ${c} - ${e}`,
      answer: String(a + b * c - e),
      hint: '곱셈을 가장 먼저 계산한 다음, 앞에서부터 차례로 계산해요.',
      solution: `${b} × ${c} = ${b * c}\n${a} + ${b * c} = ${a + b * c}\n${a + b * c} - ${e} = ${a + b * c - e}`,
    };
  },
  'mix.paren': (d) => {
    const b = d.int(3, 15);
    const a = b + d.int(2, 9);
    const [c, e] = [d.int(3, 9), d.int(5, 30)];
    return {
      text: `계산해 보세요.\n${e} + (${a} - ${b}) × ${c}`,
      answer: String(e + (a - b) * c),
      hint: '( ) 안을 가장 먼저, 그다음 곱셈, 마지막으로 덧셈을 해요.',
      solution: `${a} - ${b} = ${a - b}\n${a - b} × ${c} = ${(a - b) * c}\n${e} + ${(a - b) * c} = ${e + (a - b) * c}`,
    };
  },
  'mix.word': (d) => {
    const people = d.int(3, 8);
    const each = d.int(4, 12);
    const more = d.int(2, 9);
    return {
      text: `사탕 ${people * each}개를 ${people}명이 똑같이 나누어 가졌어요. 하람이는 자기 몫을 받은 뒤 ${more}개를 더 받았어요. 하람이가 가진 사탕은 모두 몇 개일까요?`,
      answer: String(each + more),
      suffix: '개',
      hint: '먼저 한 명이 받은 사탕 수를 나눗셈으로 구해요.',
      solution: `${people * each} ÷ ${people} + ${more}\n= ${each} + ${more}\n= ${each + more}`,
    };
  },

  'factor.gcd': (d) => {
    const g = d.int(2, 12);
    const [p, q] = d.pick([[2, 3], [3, 4], [2, 5], [3, 5], [4, 5], [1, 3], [5, 6]]);
    return {
      text: `두 수의 최대공약수를 구해 보세요.\n${g * p}, ${g * q}`,
      answer: String(g),
      hint: '두 수를 모두 나누어떨어지게 하는 수 중에서 가장 큰 수를 찾아요.',
      solution: `${g * p} = ${g} × ${p}\n${g * q} = ${g} × ${q}\n최대공약수는 ${g}`,
    };
  },
  'factor.lcm': (d) => {
    const g = d.int(2, 6);
    const [p, q] = d.pick([[2, 3], [3, 4], [2, 5], [3, 5], [1, 2], [1, 3]]);
    return {
      text: `두 수의 최소공배수를 구해 보세요.\n${g * p}, ${g * q}`,
      answer: String(g * p * q),
      hint: '큰 수의 배수를 차례로 쓰고, 작은 수로도 나누어떨어지는 첫 번째 수를 찾아요.',
      solution: `${g * p} = ${g} × ${p}\n${g * q} = ${g} × ${q}\n최소공배수는 ${g} × ${p} × ${q} = ${g * p * q}`,
    };
  },
  'factor.count': (d) => {
    const n = d.pick([12, 16, 18, 20, 24, 28, 30, 32, 36, 40, 42, 45, 48]);
    const all = Array.from({ length: n }, (_, i) => i + 1).filter((k) => n % k === 0);
    return {
      text: `${n}의 약수는 모두 몇 개일까요?`,
      answer: String(all.length),
      suffix: '개',
      hint: '곱해서 그 수가 되는 두 수를 1부터 짝 지어 찾아요.',
      solution: `약수: ${all.join(', ')}\n모두 ${all.length}개`,
    };
  },
  'factor.not': (d) => {
    const n = d.pick([12, 18, 20, 24, 30, 36, 40, 42, 48]);
    const small = Array.from({ length: 12 }, (_, i) => i + 2).filter((k) => k < n);
    const yes = d.shuffle(small.filter((k) => n % k === 0)).slice(0, 3);
    const no = d.pick(small.filter((k) => n % k !== 0));
    return {
      text: `다음 중 ${n}의 약수가 아닌 것은 어느 것일까요?`,
      choices: d.shuffle([...yes, no]).map(String),
      answer: String(no),
      hint: `${n} ÷ (보기의 수)를 해서 나머지가 남는 것을 찾아요.`,
      solution: `${n} ÷ ${no} = ${Math.floor(n / no)} … ${n % no}\n나누어떨어지지 않으므로 ${no}`,
    };
  },
  'factor.bus': (d) => {
    const g = d.int(2, 5);
    const [p, q] = d.pick([[2, 3], [3, 4], [1, 2], [2, 5]]);
    const [a, b] = [g * p, g * q];
    return {
      text: `빨간 버스는 ${a}분마다, 파란 버스는 ${b}분마다 출발해요. 두 버스가 방금 동시에 출발했다면 다음에 동시에 출발하는 것은 몇 분 뒤일까요?`,
      answer: String(g * p * q),
      suffix: '분',
      hint: '두 수의 공배수 중에서 가장 작은 수를 찾아요.',
      solution: `두 수 ${a}, ${b}의 최소공배수는 ${g * p * q}\n${g * p * q}분 뒤`,
    };
  },

  'relation.table': (d) => {
    const k = d.int(3, 9);
    const n = d.int(7, 15);
    const times = d.int(0, 1) === 1;
    const f = (x: number) => (times ? x * k : x + k);
    return {
      text: `□가 1, 2, 3, 4일 때 △는 차례로 ${[1, 2, 3, 4].map(f).join(', ')}입니다. 같은 규칙이라면 □가 ${n}일 때 △는 얼마일까요?`,
      answer: String(f(n)),
      hint: '□에 어떤 수를 곱하거나 더하면 △가 되는지 1, 2, 3, 4 모두에서 확인해 봐요.',
      solution: `△ = □ ${times ? '×' : '+'} ${k}\n${n} ${times ? '×' : '+'} ${k} = ${f(n)}`,
    };
  },
  'relation.word': (d) => {
    const [thing, part, each, unit] = d.pick<[string, string, number, string]>([
      ['세발자전거', '바퀴', 3, '대'], ['자동차', '바퀴', 4, '대'], ['거미', '다리', 8, '마리'], ['잠자리', '다리', 6, '마리'],
    ]);
    const n = d.int(6, 15);
    return {
      text: `${thing} 한 ${unit}의 ${part}는 ${each}개예요. ${thing} ${n}${unit}의 ${part}는 모두 몇 개일까요?`,
      answer: String(n * each),
      suffix: '개',
      hint: `${thing} 수가 1씩 늘어날 때 ${part} 수는 ${each}씩 늘어나요.`,
      solution: `(${part} 수) = (${thing} 수) × ${each}\n${n} × ${each} = ${n * each}`,
    };
  },
  'relation.formula': (d) => {
    const k = d.int(2, 9);
    const older = d.int(0, 1) === 1;
    const answer = older ? `△ = □ + ${k}` : `△ = □ × ${k}`;
    return {
      text: older
        ? `형은 동생보다 ${k}살 많아요. 동생의 나이를 □, 형의 나이를 △라고 할 때 알맞은 식은 어느 것일까요?`
        : `한 상자에 귤이 ${k}개씩 들어 있어요. 상자 수를 □, 귤 수를 △라고 할 때 알맞은 식은 어느 것일까요?`,
      choices: d.shuffle([`△ = □ + ${k}`, `△ = □ - ${k}`, `△ = □ × ${k}`, `□ = △ × ${k}`]),
      answer,
      hint: '□에 10을 넣어 △가 얼마가 되어야 하는지 생각해 봐요.',
      solution: `□가 10이면 △는 ${older ? 10 + k : 10 * k}\n알맞은 식은 ${answer}`,
    };
  },

  'fraction.simplify': (d) => {
    const a = proper(d, [3, 4, 5, 6, 7, 8, 9, 10]);
    const k = d.int(2, 6);
    return {
      text: `기약분수로 나타내 보세요.\n{${a.n * k}/${a.d * k}}`,
      answer: plain(a),
      reduced: true,
      hint: '분모와 분자를 두 수의 최대공약수로 나누어요.',
      solution: `두 수 ${a.n * k}, ${a.d * k}의 최대공약수는 ${k}\n${a.n * k} ÷ ${k} = ${a.n}, ${a.d * k} ÷ ${k} = ${a.d}\n기약분수는 ${show(a)}`,
    };
  },
  'fraction.fill': (d) => {
    const a = proper(d, [2, 3, 4, 5, 6, 7, 8, 9]);
    const k = d.int(2, 7);
    return {
      text: `□에 알맞은 수를 구해 보세요.\n${show(a)} = {□/${a.d * k}}`,
      answer: String(a.n * k),
      hint: '분모에 얼마를 곱했는지 찾고, 분자에도 같은 수를 곱해요.',
      solution: `${a.d} × ${k} = ${a.d * k}, 분자에도 똑같이 ${k}배\n${a.n} × ${k} = ${a.n * k}`,
    };
  },
  'fraction.compare': (d) => {
    const [a, b] = twoFractions(d);
    const m = lcm(a.d, b.d);
    const [x, y] = [(a.n * m) / a.d, (b.n * m) / b.d];
    const choices = [`${show(a)} 쪽이 더 커요`, `${show(b)} 쪽이 더 커요`, '두 분수의 크기가 같아요'];
    const answer = choices[x > y ? 0 : 1];
    return {
      text: `두 분수의 크기를 비교해 보세요.\n${show(a)}, ${show(b)}`,
      choices,
      answer,
      hint: '분모를 같게 통분한 다음 분자의 크기를 비교해요.',
      solution: `통분하면 {${x}/${m}}, {${y}/${m}}\n${answer}`,
    };
  },

  'fraction-add.proper': (d) => {
    const [a, b] = twoFractions(d);
    const m = lcm(a.d, b.d);
    const [x, y] = [(a.n * m) / a.d, (b.n * m) / b.d];
    return {
      text: `계산해 보세요.\n${show(a)} + ${show(b)}`,
      answer: plain(add(a, b)),
      hint: '분모를 같게 통분한 다음 분자끼리 더해요.',
      solution: `${show(a)} + ${show(b)}\n= {${x}/${m}} + {${y}/${m}}\n= ${settle(x + y, m)}`,
    };
  },
  'fraction-add.mixed': (d) => {
    const [a, b] = twoFractions(d);
    const [p, q] = [d.int(1, 4), d.int(1, 4)];
    const m = lcm(a.d, b.d);
    const [x, y] = [(a.n * m) / a.d, (b.n * m) / b.d];
    const total = add(add(a, b), frac(p + q));
    return {
      text: `계산해 보세요.\n${mixedText(p, a.n, a.d)} + ${mixedText(q, b.n, b.d)}`,
      answer: plain(total),
      hint: '자연수는 자연수끼리, 분수는 통분해서 분수끼리 더해요.',
      solution: `= ${mixedText(p, x, m)} + ${mixedText(q, y, m)}\n자연수끼리 ${p + q}, 분수끼리 {${x + y}/${m}}\n= ${show(total)}`,
    };
  },
  'fraction-add.sub': (d) => {
    const [one, two] = twoFractions(d);
    const m = lcm(one.d, two.d);
    const [a, b] = one.n * two.d > two.n * one.d ? [one, two] : [two, one];
    return {
      text: `계산해 보세요.\n${show(a)} - ${show(b)}`,
      answer: plain(sub(a, b)),
      hint: '분모를 같게 통분한 다음 분자끼리 빼요.',
      solution: `= {${(a.n * m) / a.d}/${m}} - {${(b.n * m) / b.d}/${m}}\n= ${settle((a.n * m) / a.d - (b.n * m) / b.d, m)}`,
    };
  },
  'fraction-add.borrow': (d) => {
    const [one, two] = twoFractions(d);
    // 앞의 분수가 더 작아서 자연수에서 1을 받아내림해야 한다
    const [a, b] = one.n * two.d < two.n * one.d ? [one, two] : [two, one];
    const q = d.int(1, 3);
    const p = q + d.int(1, 3);
    const m = lcm(a.d, b.d);
    const [x, y] = [(a.n * m) / a.d, (b.n * m) / b.d];
    const left = sub(add(frac(p), a), add(frac(q), b));
    return {
      text: `계산해 보세요.\n${mixedText(p, a.n, a.d)} - ${mixedText(q, b.n, b.d)}`,
      answer: plain(left),
      hint: '통분했을 때 분수끼리 뺄 수 없으면 자연수에서 1을 분수로 바꾸어 빼요.',
      solution: `= ${mixedText(p, x, m)} - ${mixedText(q, y, m)}\n= ${mixedText(p - 1, x + m, m)} - ${mixedText(q, y, m)}\n= ${show(left)}`,
    };
  },
  'fraction-add.word': (d) => {
    const [a, b] = twoFractions(d);
    return {
      text: `물통에 물을 어제는 ${show(a)} L, 오늘은 ${show(b)} L 부었어요. 이틀 동안 부은 물은 모두 몇 L일까요?`,
      answer: plain(add(a, b)),
      suffix: 'L',
      hint: '두 분수를 통분해서 더해요.',
      solution: `${show(a)} + ${show(b)} = ${show(add(a, b))}`,
    };
  },

  'area.perimeter': (d) => {
    const [w, h] = [d.int(5, 15), d.int(3, 12)];
    return {
      text: `가로 ${w} cm, 세로 ${h} cm인 직사각형의 둘레는 몇 cm일까요?`,
      answer: String(2 * (w + h)),
      suffix: 'cm',
      hint: '직사각형은 마주 보는 변의 길이가 같아요. 가로와 세로를 더해 2배 해요.',
      solution: `(${w} + ${h}) × 2 = ${2 * (w + h)}`,
    };
  },
  'area.parallelogram': (d) => {
    const [w, h] = [d.int(4, 15), d.int(3, 12)];
    return {
      text: `밑변의 길이가 ${w} cm, 높이가 ${h} cm인 평행사변형의 넓이는 몇 cm²일까요?`,
      answer: String(w * h),
      suffix: 'cm²',
      hint: '평행사변형을 잘라 옮기면 직사각형이 돼요. 밑변과 높이를 곱해요.',
      solution: `${w} × ${h} = ${w * h}`,
    };
  },
  'area.triangle': (d) => {
    const [w, h] = [d.int(2, 8) * 2, d.int(3, 13)];
    return {
      text: `밑변의 길이가 ${w} cm, 높이가 ${h} cm인 삼각형의 넓이는 몇 cm²일까요?`,
      answer: String((w * h) / 2),
      suffix: 'cm²',
      hint: '똑같은 삼각형 두 개를 붙이면 평행사변형이 돼요.',
      solution: `${w} × ${h} ÷ 2 = ${(w * h) / 2}`,
    };
  },
  'area.trapezoid': (d) => {
    const a = d.int(3, 8);
    const b = a + d.int(1, 6);
    const h = d.int(2, 5) * 2;
    return {
      text: `윗변이 ${a} cm, 아랫변이 ${b} cm, 높이가 ${h} cm인 사다리꼴의 넓이는 몇 cm²일까요?`,
      answer: String(((a + b) * h) / 2),
      suffix: 'cm²',
      hint: '똑같은 사다리꼴 두 개를 붙이면 평행사변형이 돼요. 그 밑변은 윗변과 아랫변을 더한 길이예요.',
      solution: `(${a} + ${b}) × ${h} ÷ 2 = ${((a + b) * h) / 2}`,
    };
  },
  'area.rhombus': (d) => {
    const [p, q] = [d.int(2, 7) * 2, d.int(3, 14)];
    return {
      text: `두 대각선의 길이가 ${p} cm, ${q} cm인 마름모의 넓이는 몇 cm²일까요?`,
      answer: String((p * q) / 2),
      suffix: 'cm²',
      hint: '두 대각선을 가로와 세로로 하는 직사각형을 그리면, 마름모는 그 절반이에요.',
      solution: `${p} × ${q} ÷ 2 = ${(p * q) / 2}`,
    };
  },
};
