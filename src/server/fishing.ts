import { BITE_AFTER_MS, HOOK_WITHIN_MS } from '../shared/constants';

type Cast = { n: number; biting: boolean; timer: ReturnType<typeof setTimeout> };

/** 지금 던져 놓은 낚싯줄. 미끼는 잡은 순간에만 저장에서 줄이므로, 서버가 멈춰 이것이 사라져도 잃는 것이 없다. */
export class Fishing {
  private readonly casts = new Map<number, Cast>();

  /** 앞서 던진 줄이 있으면 거두고 새로 던진다. */
  cast(student: number, n: number, on: { bite(): void; late(): void }): void {
    this.cancel(student);
    const wait = BITE_AFTER_MS.min + Math.random() * (BITE_AFTER_MS.max - BITE_AFTER_MS.min);
    const cast: Cast = {
      n,
      biting: false,
      timer: setTimeout(() => {
        cast.biting = true;
        cast.timer = setTimeout(() => {
          this.casts.delete(student);
          on.late();
        }, HOOK_WITHIN_MS);
        on.bite();
      }, wait),
    };
    this.casts.set(student, cast);
  }

  /** 줄을 당긴다. 그런 줄이 없으면 late */
  pull(student: number, n: number): 'caught' | 'early' | 'late' {
    const cast = this.casts.get(student);
    if (cast?.n !== n) return 'late';
    this.cancel(student);
    return cast.biting ? 'caught' : 'early';
  }

  cancel(student: number): void {
    const cast = this.casts.get(student);
    if (!cast) return;
    clearTimeout(cast.timer);
    this.casts.delete(student);
  }
}
