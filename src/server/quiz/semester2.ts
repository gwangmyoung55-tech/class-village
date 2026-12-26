import { frac, mul, plain, settle, show } from './fraction';
import type { Dice, Maker } from './problem';
import { proper } from './semester1';

/** 정수 n을 소수점 아래 places자리 소수로 적는다. 끝의 0은 쓰지 않는다. */
function decimal(n: number, places: number): string {
  if (places === 0) return String(n);
  const digits = String(n).padStart(places + 1, '0');
  const point = digits.length - places;
  return `${digits.slice(0, point)}.${digits.slice(point)}`.replace(/\.?0+$/, '');
}

/** 끝자리가 0이 아닌 수 */
function notRound(d: Dice, min: number, max: number): number {
  for (;;) {
    const n = d.int(min, max);
    if (n % 10) return n;
  }
}

const BOTTOMS = [2, 3, 4, 5, 6, 7, 8, 9];

export const semester2: Record<string, Maker> = {
  'range.count': (d) => {
    const a = d.int(5, 60);
    const b = a + d.int(4, 12);
    const [from, to] = [d.pick(['이상', '초과']), d.pick(['이하', '미만'])];
    const first = from === '이상' ? a : a + 1;
    const last = to === '이하' ? b : b - 1;
    return {
      text: `${a} ${from} ${b} ${to}인 자연수는 모두 몇 개일까요?`,
      answer: String(last - first + 1),
      suffix: '개',
      hint: '이상과 이하는 그 수를 포함하고, 초과와 미만은 그 수를 포함하지 않아요.',
      solution: `가장 작은 수는 ${first}, 가장 큰 수는 ${last}\n${last} - ${first} + 1 = ${last - first + 1}`,
    };
  },
  'range.round': (d) => {
    const n = notRound(d, 1234, 8987);
    const how = d.pick(['올림', '버림', '반올림']);
    const [place, unit] = d.pick<[string, number]>([['십', 10], ['백', 100], ['천', 1000]]);
    const f = { 올림: Math.ceil, 버림: Math.floor, 반올림: Math.round }[how]!;
    const answer = f(n / unit) * unit;
    const rule = {
      올림: `${place}의 자리보다 아래에 0이 아닌 수가 있으면 ${place}의 자리를 1 크게 하고, 그 아래는 모두 0으로 써요.`,
      버림: `${place}의 자리보다 아래에 있는 수를 모두 0으로 바꾸어요.`,
      반올림: `${place}의 자리 바로 아래 숫자가 0~4이면 버리고, 5~9이면 올려요.`,
    }[how]!;
    return {
      text: `다음 수를 ${how}하여 ${place}의 자리까지 나타내 보세요.\n${n}`,
      answer: String(answer),
      hint: rule,
      solution: `${rule}\n${n} → ${answer}`,
    };
  },
  'range.word': (d) => {
    const size = d.pick([10, 100]);
    const packs = d.int(3, 12);
    const need = packs * size + d.int(1, size - 1);
    return {
      text: `공책 ${need}권이 필요해요. 가게에서 공책을 ${size}권씩 묶음으로만 판다면 적어도 몇 권을 사야 할까요?`,
      answer: String((packs + 1) * size),
      suffix: '권',
      hint: '묶음으로 나누고 몇 권이 모자라면 한 묶음을 더 사야 해요.',
      solution: `${packs}묶음은 ${packs * size}권이라 모자라요.\n${packs + 1}묶음 = ${(packs + 1) * size}권`,
    };
  },

  'fraction-mul.whole': (d) => {
    const a = proper(d, BOTTOMS);
    const k = d.int(2, 12);
    return {
      text: `계산해 보세요.\n${show(a)} × ${k}`,
      answer: plain(mul(a, frac(k))),
      hint: '분모는 그대로 두고 분자에 자연수를 곱해요.',
      solution: `${show(a)} × ${k} = ${settle(a.n * k, a.d)}`,
    };
  },
  'fraction-mul.proper': (d) => {
    const [a, b] = [proper(d, BOTTOMS), proper(d, BOTTOMS)];
    return {
      text: `계산해 보세요.\n${show(a)} × ${show(b)}`,
      answer: plain(mul(a, b)),
      hint: '분자는 분자끼리, 분모는 분모끼리 곱해요.',
      solution: `{${a.n} × ${b.n}/${a.d} × ${b.d}} = ${settle(a.n * b.n, a.d * b.d)}`,
    };
  },
  'fraction-mul.mixed': (d) => {
    const [a, b] = [proper(d, [2, 3, 4, 5]), proper(d, BOTTOMS)];
    const whole = d.int(1, 3);
    const big = frac(whole * a.d + a.n, a.d);
    return {
      text: `계산해 보세요.\n${show(big)} × ${show(b)}`,
      answer: plain(mul(big, b)),
      hint: '대분수를 가분수로 바꾼 다음 분자끼리, 분모끼리 곱해요.',
      solution: `${show(big)} = {${big.n}/${big.d}}\n{${big.n}/${big.d}} × ${show(b)} = ${settle(big.n * b.n, big.d * b.d)}`,
    };
  },
  'fraction-mul.word': (d) => {
    const [a, b] = [proper(d, BOTTOMS), proper(d, [2, 3, 4, 5])];
    return {
      text: `리본이 ${show(a)} m 있어요. 그중 ${show(b)}만큼을 선물 포장에 썼어요. 쓴 리본은 몇 m일까요?`,
      answer: plain(mul(a, b)),
      suffix: 'm',
      hint: '전체의 얼마만큼을 구할 때는 곱셈을 해요.',
      solution: `${show(a)} × ${show(b)} = ${settle(a.n * b.n, a.d * b.d)}`,
    };
  },

  'congruent.angle': (d) => {
    const [a, b] = [d.int(6, 16) * 5, d.int(6, 16) * 5];
    return {
      text: `서로 합동인 두 삼각형 ㄱㄴㄷ, ㄹㅁㅂ이 있어요. 점 ㄱ, ㄴ, ㄷ의 대응점은 차례로 점 ㄹ, ㅁ, ㅂ이에요. 각 ㄴㄱㄷ이 ${a}°, 각 ㄱㄴㄷ이 ${b}°일 때 각 ㄹㅂㅁ은 몇 도일까요?`,
      answer: String(180 - a - b),
      suffix: '°',
      hint: '각 ㄹㅂㅁ의 크기는 대응각인 각 ㄱㄷㄴ과 같아요. 삼각형의 세 각의 합은 180°예요.',
      solution: `(각 ㄹㅂㅁ) = (각 ㄱㄷㄴ)\n180 - ${a} - ${b} = ${180 - a - b}`,
    };
  },
  'congruent.side': (d) => {
    const [a, b] = [d.int(5, 12), d.int(5, 12)];
    const c = d.int(Math.abs(a - b) + 1, a + b - 1);
    return {
      text: `서로 합동인 두 삼각형 ㄱㄴㄷ, ㄹㅁㅂ이 있어요. 점 ㄱ, ㄴ, ㄷ의 대응점은 차례로 점 ㄹ, ㅁ, ㅂ이에요. 변 ㄱㄴ은 ${a} cm, 변 ㄴㄷ은 ${b} cm, 삼각형 ㄹㅁㅂ의 둘레는 ${a + b + c} cm일 때 변 ㄹㅂ은 몇 cm일까요?`,
      answer: String(c),
      suffix: 'cm',
      hint: '합동인 두 삼각형은 대응변의 길이가 같아서 둘레도 같아요.',
      solution: `(변 ㄹㅁ) = ${a}, (변 ㅁㅂ) = ${b}\n${a + b + c} - ${a} - ${b} = ${c}`,
    };
  },
  'congruent.axis': (d) => {
    const [name, n] = d.pick<[string, number]>([
      ['정삼각형', 3], ['정사각형', 4], ['정오각형', 5], ['정육각형', 6], ['정팔각형', 8],
    ]);
    return {
      text: `${name}의 대칭축은 모두 몇 개일까요?`,
      answer: String(n),
      suffix: '개',
      hint: '접었을 때 완전히 겹치는 직선을 꼭짓점과 변의 한가운데에서 찾아요.',
      solution: `정다각형의 대칭축 수는 변의 수와 같아요.\n${name}은 ${n}개`,
    };
  },
  'congruent.point': (d) => {
    const answer = d.pick(['평행사변형', '마름모', '직사각형', '정육각형', '원']);
    return {
      text: '다음 중 점대칭도형은 어느 것일까요?',
      choices: d.shuffle([answer, '정삼각형', '정오각형', '이등변삼각형']),
      answer,
      hint: '한 점을 중심으로 180° 돌렸을 때 처음 모양과 완전히 겹치는 도형을 찾아요.',
      solution: `180° 돌렸을 때 처음과 겹치는 도형은 ${answer}`,
    };
  },

  'decimal.whole': (d) => {
    const places = d.int(1, 2);
    const a = notRound(d, places === 1 ? 2 : 11, places === 1 ? 49 : 299);
    const k = d.int(3, 9);
    return {
      text: `계산해 보세요.\n${decimal(a, places)} × ${k}`,
      answer: decimal(a * k, places),
      hint: '자연수의 곱셈처럼 계산한 다음 소수점을 맞추어 찍어요.',
      solution: `${a} × ${k} = ${a * k}\n${decimal(a, places)} × ${k} = ${decimal(a * k, places)}`,
    };
  },
  'decimal.decimal': (d) => {
    const [a, b] = [notRound(d, 2, 39), notRound(d, 2, 29)];
    return {
      text: `계산해 보세요.\n${decimal(a, 1)} × ${decimal(b, 1)}`,
      answer: decimal(a * b, 2),
      hint: '소수 한 자리 수끼리 곱하면 소수점 아래가 모두 두 자리가 되도록 찍어요.',
      solution: `${a} × ${b} = ${a * b}\n${decimal(a, 1)} × ${decimal(b, 1)} = ${decimal(a * b, 2)}`,
    };
  },
  'decimal.point': (d) => {
    const [a, b] = [notRound(d, 12, 48), notRound(d, 12, 39)];
    const [p, q] = d.pick([[1, 0], [0, 1], [1, 1], [2, 0], [2, 1]]);
    return {
      text: `${a} × ${b} = ${a * b}입니다. 이것을 이용해 계산해 보세요.\n${decimal(a, p)} × ${decimal(b, q)}`,
      answer: decimal(a * b, p + q),
      hint: '곱하는 두 수의 소수점 아래 자리 수를 더한 만큼 소수점을 왼쪽으로 옮겨요.',
      solution: `소수점 아래 자리 수의 합은 ${p + q}\n${decimal(a, p)} × ${decimal(b, q)} = ${decimal(a * b, p + q)}`,
    };
  },
  'decimal.word': (d) => {
    const a = notRound(d, 11, 38);
    const k = d.int(3, 9);
    return {
      text: `서아는 날마다 ${decimal(a, 1)} km씩 걸어요. ${k}일 동안 걷는 거리는 모두 몇 km일까요?`,
      answer: decimal(a * k, 1),
      suffix: 'km',
      hint: '하루에 걷는 거리에 날수를 곱해요.',
      solution: `${decimal(a, 1)} × ${k} = ${decimal(a * k, 1)}`,
    };
  },

  'box.cube': (d) => {
    const a = d.int(3, 15);
    return {
      text: `한 모서리의 길이가 ${a} cm인 정육면체가 있어요. 모든 모서리의 길이의 합은 몇 cm일까요?`,
      answer: String(12 * a),
      suffix: 'cm',
      hint: '정육면체는 모서리가 12개이고 길이가 모두 같아요.',
      solution: `${a} × 12 = ${12 * a}`,
    };
  },
  'box.edges': (d) => {
    const [a, b, c] = [d.int(3, 12), d.int(3, 12), d.int(3, 12)];
    return {
      text: `가로 ${a} cm, 세로 ${b} cm, 높이 ${c} cm인 직육면체가 있어요. 모든 모서리의 길이의 합은 몇 cm일까요?`,
      answer: String(4 * (a + b + c)),
      suffix: 'cm',
      hint: '직육면체에는 길이가 같은 모서리가 4개씩 있어요.',
      solution: `(${a} + ${b} + ${c}) × 4 = ${4 * (a + b + c)}`,
    };
  },
  'box.parts': (d) => {
    const [question, n, why] = d.pick<[string, number, string]>([
      ['직육면체의 면은 모두 몇 개일까요?', 6, '위와 아래, 앞과 뒤, 왼쪽과 오른쪽에 2개씩 있어서 6개'],
      ['직육면체의 모서리는 모두 몇 개일까요?', 12, '길이가 같은 모서리가 4개씩 3묶음이라서 12개'],
      ['직육면체의 꼭짓점은 모두 몇 개일까요?', 8, '윗면에 4개, 아랫면에 4개라서 8개'],
      ['직육면체의 한 면과 수직으로 만나는 면은 모두 몇 개일까요?', 4, '마주 보는 면을 뺀 나머지 면이 모두 수직이라서 4개'],
    ]);
    return {
      text: question,
      answer: String(n),
      suffix: '개',
      hint: '상자를 떠올리며 위, 아래, 옆을 빠뜨리지 않고 세어 봐요.',
      solution: why,
    };
  },

  'average.mean': (d) => {
    const count = d.int(3, 5);
    const mean = d.int(6, 40);
    // 더하고 뺀 양이 같아서 평균은 늘 자연수다
    const numbers = Array.from({ length: count }, () => mean);
    for (let i = 0; i < count; i++) {
      const move = d.int(1, 3);
      numbers[i] -= move;
      numbers[(i + 1) % count] += move;
    }
    numbers[0] -= 2;
    numbers[1] += 2;
    // 옮긴 것이 서로 지워져 수가 모두 같아졌으면 다시 뽑는다
    if (new Set(numbers).size === 1) return semester2['average.mean'](d);
    const sum = mean * count;
    return {
      text: `다음 수들의 평균을 구해 보세요.\n${numbers.join(', ')}`,
      answer: String(mean),
      hint: '모두 더한 다음 수의 개수로 나누어요.',
      solution: `${numbers.join(' + ')} = ${sum}\n${sum} ÷ ${count} = ${mean}`,
    };
  },
  'average.missing': (d) => {
    const mean = d.int(10, 30);
    const [a, b] = [mean + d.int(-6, 6), mean + d.int(-6, 6)];
    const c = mean * 3 - a - b;
    return c < 1
      ? semester2['average.mean'](d)
      : {
          text: `제기를 세 번 찼는데 평균이 ${mean}개였어요. 첫 번째는 ${a}개, 두 번째는 ${b}개를 찼다면 세 번째는 몇 개를 찼을까요?`,
          answer: String(c),
          suffix: '개',
          hint: '평균에 횟수를 곱하면 세 번 동안 찬 개수의 합을 알 수 있어요.',
          solution: `${mean} × 3 = ${mean * 3}\n${mean * 3} - ${a} - ${b} = ${c}`,
        };
  },
  'average.chance': (d) => {
    const [event, answer, why] = d.pick([
      ['주사위 한 개를 굴릴 때 6 이하의 눈이 나올 가능성', '확실하다', '주사위 눈은 모두 6 이하'],
      ['주사위 한 개를 굴릴 때 7의 눈이 나올 가능성', '불가능하다', '주사위에는 7의 눈이 없음'],
      ['주사위 한 개를 굴릴 때 짝수의 눈이 나올 가능성', '반반이다', '여섯 눈 가운데 짝수는 2, 4, 6 세 개'],
      ['동전 한 개를 던질 때 그림면이 나올 가능성', '반반이다', '그림면과 숫자면 두 가지 가운데 하나'],
      ['흰 공만 들어 있는 주머니에서 공 한 개를 꺼낼 때 검은 공이 나올 가능성', '불가능하다', '주머니에 검은 공이 없음'],
      ['파란 구슬만 들어 있는 주머니에서 구슬 한 개를 꺼낼 때 파란 구슬이 나올 가능성', '확실하다', '구슬이 모두 파란색'],
    ]);
    return {
      text: `다음 일이 일어날 가능성을 골라 보세요.\n${event}`,
      choices: ['불가능하다', '반반이다', '확실하다'],
      answer,
      hint: '일어날 수 있는 경우를 모두 떠올려 보고, 그중 몇 가지가 해당하는지 세어 봐요.',
      solution: `${why}\n따라서 ${answer}`,
    };
  },
};
