export type SpeedResult = { valid: boolean; averageFps: number; slowFps: number };
export type Verdict = 'good' | 'adjust' | 'retry';

export const MIN_FRAMES = 60;
// 목표는 30장. 30Hz로 고정된 화면은 29.97장쯤으로 재지므로 조금 여유를 둔다
const PASS_FPS = 29;
const TARGET_LOAD_MS = 10_000;

export class SpeedMeter {
  private readonly frames: number[] = [];
  private wasHidden = false;

  /** 직전 프레임과의 간격(ms) */
  frame(ms: number): void {
    this.frames.push(ms);
  }

  /** 측정 중 화면이 가려졌다. 가려진 동안은 브라우저가 그리기를 멈추므로 결과를 믿을 수 없다. */
  hidden(): void {
    this.wasHidden = true;
  }

  get frameCount(): number {
    return this.frames.length;
  }

  result(): SpeedResult {
    if (this.frames.length === 0) return { valid: false, averageFps: 0, slowFps: 0 };
    const slowest = [...this.frames]
      .sort((a, b) => b - a)
      .slice(0, Math.ceil(this.frames.length * 0.05));
    return {
      valid: !this.wasHidden && this.frames.length >= MIN_FRAMES,
      averageFps: fps(this.frames),
      slowFps: fps(slowest),
    };
  }
}

export function verdict(r: SpeedResult, loadMs: number): Verdict {
  if (!r.valid) return 'retry';
  return r.averageFps >= PASS_FPS && loadMs <= TARGET_LOAD_MS ? 'good' : 'adjust';
}

function fps(frames: number[]): number {
  return (1000 * frames.length) / frames.reduce((a, b) => a + b, 0);
}
