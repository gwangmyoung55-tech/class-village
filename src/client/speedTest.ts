import type { MoveInput } from '../shared/movement';
import { SPAWN } from '../shared/village';
import { MIN_FRAMES, SpeedMeter, type SpeedResult } from './speedMeter';
import { Tour } from './tour';
import type { Village } from './villageScene';

/** 화면을 그리는 크기의 비율. 첫 번째 결과로 판정한다. */
export const SCALES = [1, 0.7];
const WARM_UP_MS = 1000;

/** 같은 길을 화면 크기만 바꿔 가며 돌고 속도를 잰다. */
export class SpeedTest {
  private readonly results: SpeedResult[] = [];
  private meter = new SpeedMeter();
  private tour = new Tour();
  private elapsed = 0;

  constructor(
    private readonly village: Village,
    private readonly measureMs: number,
    private readonly onRound: (round: number) => void,
    private readonly onDone: (results: SpeedResult[]) => void,
  ) {
    this.beginRound();
  }

  /** 프레임마다 부른다. ms는 직전 프레임과의 간격 */
  frame(ms: number): MoveInput {
    this.elapsed += ms;
    if (this.elapsed > WARM_UP_MS) this.meter.frame(ms);
    // 아주 느린 기기도 믿을 만한 수의 프레임을 모을 때까지 잰다
    if (this.elapsed >= WARM_UP_MS + this.measureMs && this.meter.frameCount >= MIN_FRAMES) this.endRound();
    return this.tour.steer(this.village.player);
  }

  hidden(): void {
    this.meter.hidden();
  }

  private beginRound(): void {
    this.meter = new SpeedMeter();
    this.tour = new Tour();
    this.elapsed = 0;
    this.village.player = { ...SPAWN, heading: 0 };
    this.village.setScale(SCALES[this.results.length]);
    this.onRound(this.results.length + 1);
  }

  private endRound(): void {
    this.results.push(this.meter.result());
    if (this.results.length < SCALES.length) return this.beginRound();
    this.village.setScale(1);
    this.onDone(this.results);
  }
}
