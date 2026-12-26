/** 문제 하나. 글 속의 {3/4}, {1 3/4}, {□/12}는 화면에서 분수로 그린다. */
export type Problem = {
  text: string;
  /** 객관식이면 맞는 보기의 글 */
  answer: string;
  hint: string;
  solution: string;
  choices?: string[];
  /** 답 칸 옆에 보이는 단위 */
  suffix?: string;
  /** 기약분수로 써야 맞는 문제 */
  reduced?: boolean;
};

export type Dice = {
  int(min: number, max: number): number;
  pick<T>(from: T[]): T;
  shuffle<T>(from: T[]): T[];
};

export function makeDice(random: () => number): Dice {
  const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  return {
    int,
    pick: (from) => from[int(0, from.length - 1)],
    shuffle(from) {
      const a = [...from];
      for (let i = a.length - 1; i > 0; i--) {
        const j = int(0, i);
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    },
  };
}

export type Maker = (d: Dice) => Problem;
