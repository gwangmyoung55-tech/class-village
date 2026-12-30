import { fishingSpot } from '../shared/fishing';
import { FISH } from '../shared/constants';
import type { ClientMessage, FishingMiss, ServerMessage } from '../shared/protocol';
import type { Village } from './villageScene';

/** 던지자마자 실수로 한 번 더 누른 것은 당긴 것으로 치지 않는다 */
const SETTLE_MS = 500;
/** 서버가 이만큼 말이 없으면 던진 줄이 없어진 것으로 본다 */
const GIVE_UP_MS = 15_000;
/** 이보다 움직이면 줄을 거둔다 */
const STEP = 0.1;
const EAST = Math.PI / 2;

const MISSES: Record<FishingMiss, string> = {
  bait: '미끼가 없어요. P 키로 문제를 풀면 받을 수 있어요',
  place: '낚시터에서만 낚시할 수 있어요',
  early: '너무 일찍 당겼어요. 미끼는 그대로 있어요',
  late: '놓쳤어요! 미끼는 그대로 있으니 다시 던져 보세요',
  save: '저장하지 못했어요. 선생님께 알려 주세요',
};

/** 내 낚시. 언제 무는지와 무엇이 잡혔는지는 서버가 알려 준다. */
export class Angler {
  private state: 'idle' | 'wait' | 'bite' | 'pull' = 'idle';
  private n = 0;
  private castAt = 0;
  private from = { x: 0, z: 0 };
  private bait = 0;

  constructor(
    private readonly village: Village,
    private readonly send: (m: ClientMessage) => void,
    private readonly notify: (text: string) => void,
    private readonly useBait: (using: boolean) => void,
  ) {}

  /** 할 수 있는 일을 알리는 말. 낚시터가 아니면 null */
  get prompt(): string | null {
    if (this.state === 'idle') return fishingSpot(this.village.player) ? '낚싯줄 던지기' : null;
    return this.state === 'wait' ? '찌가 가라앉을 때까지 기다려요' : '지금이에요! 당기기';
  }

  get isOut(): boolean {
    return this.state !== 'idle';
  }

  get isWaiting(): boolean {
    return this.state === 'wait';
  }

  get isBiting(): boolean {
    return this.state === 'bite';
  }

  setBait(bait: number): void {
    this.bait = bait;
  }

  press(): void {
    const now = performance.now();
    if (this.state === 'idle') {
      if (this.bait < 1) return this.notify(MISSES.bait);
      const { x, z } = this.village.player;
      this.village.put({ x, z, heading: fishingSpot({ x, z }) === 'far' ? -EAST : EAST });
      this.village.lookFromBehind();
      this.from = { x, z };
      this.castAt = now;
      this.enter('wait');
      this.send({ t: 'cast', n: ++this.n });
    } else if (this.state === 'bite' || (this.state === 'wait' && now - this.castAt > SETTLE_MS)) {
      this.enter('pull');
      this.send({ t: 'hook', n: this.n });
    }
  }

  /** 걷거나 다른 일을 시작하면 줄을 거둔다. 물고 있었다면 그대로 잡힌다. */
  stop(): void {
    if (this.state === 'wait' || this.state === 'bite') this.send({ t: 'hook', n: this.n });
    this.reset();
  }

  /** 새로 이어졌거나 마을을 떠날 때. 던져 둔 줄은 서버에도 없다. */
  reset(): void {
    if (this.state !== 'idle') this.enter('idle');
  }

  /** 프레임마다 걷기 뒤에 부른다. active는 마을에서 놀고 있는 동안에만 true */
  update(now: number, active: boolean): void {
    if (this.state === 'idle') return;
    const { x, z } = this.village.player;
    if (!active || Math.hypot(x - this.from.x, z - this.from.z) > STEP) this.stop();
    else if (now - this.castAt > GIVE_UP_MS) this.reset();
  }

  receive(m: Extract<ServerMessage, { t: 'bite' | 'fished' }>): void {
    if (m.t === 'bite') {
      if (this.state === 'wait' && m.n === this.n) this.enter('bite');
      return;
    }
    const mine = m.n === this.n && this.state !== 'idle';
    if (mine) this.enter('idle');
    if (m.fish !== null) {
      const { name, rarity } = FISH[m.fish];
      this.village.leap(m.fish);
      this.notify(rarity === '흔함' ? `${name}를 잡았어요!` : `${rarity === '드묾' ? '드문' : '아주 드문'} ${name}를 잡았어요!`);
    } else if (mine) this.notify(MISSES[m.why]);
  }

  private enter(state: Angler['state']): void {
    this.state = state;
    this.village.setFloat(state === 'idle' ? null : state === 'wait' ? 'wait' : 'bite');
    this.useBait(state !== 'idle');
  }
}
