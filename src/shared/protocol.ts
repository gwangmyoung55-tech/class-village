import type { Bridge } from './bridge';
import { FISH, GIVE_PER_OPENING } from './constants';
import { isForSale } from './items';
import type { Mover } from './movement';
import { inside, LAST_BLOCK, type Block } from './plotGrid';

/** 머리 모양, 머리색, 옷, 옷 색의 번호와 머리·얼굴·등에 걸친 소품의 번호. 걸치지 않았으면 -1 */
export type Look = { style: number; hair: number; outfit: number; shirt: number; hat: number; face: number; back: number };
/** 들어올 때 고를 수 있는 것 */
export type LookChoice = Partial<Pick<Look, 'style' | 'hair' | 'outfit' | 'shirt'>>;
export type Person = Mover & { id: number; name: string; look: Look };
export type Move = [id: number, x: number, z: number, heading: number];
export type PlotSign = { index: number; name: string };

export type ClientMessage =
  | { t: 'hello'; token: string }
  | { t: 'move'; x: number; z: number; heading: number }
  | { t: 'say'; phrase: number }
  | { t: 'ask' }
  /** 내 집터의 칸을 바꾼다. block이 0이면 부순다. n은 1씩 커지는 요청 번호 */
  | { t: 'build'; n: number; x: number; y: number; z: number; block: Block }
  | { t: 'home' }
  /** 낚싯줄 던지기와 당기기. n은 던질 때마다 1씩 커진다. */
  | { t: 'cast'; n: number }
  | { t: 'hook'; n: number }
  /** 물고기 한 마리를 색 블록으로 바꾼다. null이면 모두 */
  | { t: 'trade'; n: number; fish: number | null }
  /** 다리에 기본 블록을 보탠다 */
  | { t: 'give'; n: number; blocks: number }
  /** 물고기를 옷가게의 소품과 바꾼다 */
  | { t: 'buy'; n: number; item: number }
  /** 옷장에서 갈아입는다. 보낼 때마다 look을 하나씩 돌려받는다. */
  | { t: 'wear'; look: Look }
  | { t: 'answer'; id: number; attempt: number; text: string };

/** 학생에게 보이는 문제. 정답과 풀이는 담지 않는다. */
export type ProblemView = {
  id: number;
  unit: string;
  text: string;
  choices?: string[];
  suffix?: string;
  /** 이 문제에 몇 번째로 하는 답인지. 1부터 */
  attempt: number;
  /** 이만큼 지나야 답할 수 있다 */
  waitMs: number;
  hint?: string;
};
export type Result = { id: number; attempt: number } & (
  | { kind: 'right' }
  | { kind: 'wrong'; hint: string; waitMs: number }
  | { kind: 'solution'; answer: string; solution: string; waitMs: number }
  /** form: 읽을 수 없는 답, reduce: 덜 약분한 답. 틀린 횟수로 세지 않는다. */
  | { kind: 'form' | 'reduce' }
);

/** 가진 것. fish는 물고기 번호마다의 마릿수, gifts는 이번에 다리에 더 보탤 수 있는 수 */
export type Stock = { blocks: number; bait: number; colors: number; fish: number[]; gifts: number };
/** limit: 이번 몫을 다 냄, done: 이미 완성됨 */
/** fish: 물고기가 모자람, owned: 이미 가짐 */
export type BuyRefusal = 'place' | 'fish' | 'owned' | 'save';
export type GiveRefusal = 'place' | 'stock' | 'limit' | 'done' | 'save';
/** bait: 미끼 없음, place: 낚시터가 아님, early·late: 놓침, save: 저장하지 못함 */
export type FishingMiss = 'bait' | 'place' | 'early' | 'late' | 'save';
export type BuiltCell = [plot: number, x: number, y: number, z: number, block: Block];
/** locked: 선생님이 집터를 잠금, person: 다른 아이가 서 있음, busy: 너무 빠름, save: 저장하지 못함, other: 알릴 까닭이 없는 어긋남 */
export type Refusal = 'locked' | 'stock' | 'person' | 'busy' | 'save' | 'other';
export type ByeReason = 'closed' | 'replaced' | 'login';
export type ServerMessage =
  | { t: 'welcome'; you: number; people: Person[]; plots: PlotSign[]; houses: string[]; bridge: Bridge; closesIn: number }
  /** 마을이 닫힐 때까지 남은 시간이 바뀌었다 */
  | { t: 'time'; closesIn: number }
  /** 학생이 늘거나 줄었다 */
  | { t: 'signs'; plots: PlotSign[] }
  /** 선생님이 집터를 되돌리거나 비웠다 */
  | { t: 'house'; plot: number; house: string }
  | { t: 'joined'; person: Person }
  | { t: 'left'; id: number }
  | { t: 'moves'; moves: Move[] }
  | { t: 'said'; id: number; phrase: number }
  /** home은 집으로 보낸 답이라는 뜻 */
  | { t: 'fix'; x: number; z: number; heading: number; home?: true }
  | { t: 'bye'; reason: ByeReason }
  | { t: 'problem'; problem: ProblemView }
  | { t: 'result'; result: Result }
  /** n번 요청까지 셈한 재료 */
  | ({ t: 'stock'; n?: number } & Stock)
  | { t: 'built'; cells: BuiltCell[] }
  /** 바꾸지 못했다. block은 그 칸에 실제로 있는 블록 */
  | { t: 'refused'; x: number; y: number; z: number; block: Block; reason: Refusal }
  /** 찌가 가라앉았다 */
  | { t: 'bite'; n: number }
  | { t: 'fished'; n: number; fish: number }
  | { t: 'fished'; n: number; fish: null; why: FishingMiss }
  /** 받은 색 블록 수. 0이면 바꾸지 못했다. */
  | { t: 'traded'; n: number; colors: number; why?: 'place' | 'none' | 'save' }
  | { t: 'bridge'; bridge: Bridge }
  /** 보탠 블록 수. 0이면 보태지 못했다. */
  | { t: 'gave'; n: number; blocks: number; why?: GiveRefusal }
  | { t: 'bought'; n: number; item: number; why?: BuyRefusal }
  /** 내가 가진 소품. won은 방금 받은 기념 소품. 다른 아이에게는 보내지 않는다. */
  | { t: 'items'; owned: number[]; won?: number[] }
  /** 마을이 열린 뒤 처음 들어와 받은 미끼 */
  | { t: 'present'; bait: number }
  /** 누가 갈아입었다 */
  | { t: 'look'; id: number; look: Look };

export const PHRASES = [
  '안녕!',
  '우리 집 구경 올래?',
  '같이 가자!',
  '도와줘!',
  '고마워!',
  '멋지다!',
  '👍',
  '😊',
];

const MAX_LENGTH = 256;
export const MAX_ANSWER = 40;

/** 학생 기기에서 온 글을 읽는다. 약속과 다르면 null */
export function parseClientMessage(raw: unknown): ClientMessage | null {
  if (typeof raw !== 'string' || raw.length > MAX_LENGTH) return null;
  let m: Record<string, unknown> | null;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  switch (m?.t) {
    case 'hello':
      return typeof m.token === 'string' ? { t: 'hello', token: m.token } : null;
    case 'move': {
      const { x, z, heading } = m;
      return isNumber(x) && isNumber(z) && isNumber(heading) ? { t: 'move', x, z, heading } : null;
    }
    case 'say': {
      const { phrase } = m;
      return isNumber(phrase) && Number.isInteger(phrase) && phrase >= 0 && phrase < PHRASES.length
        ? { t: 'say', phrase }
        : null;
    }
    case 'cast':
    case 'hook':
      return Number.isInteger(m.n) ? { t: m.t, n: m.n as number } : null;
    case 'trade': {
      const { n, fish } = m;
      const known = fish === null || (Number.isInteger(fish) && (fish as number) >= 0 && (fish as number) < FISH.length);
      return Number.isInteger(n) && known ? { t: 'trade', n: n as number, fish: fish as number | null } : null;
    }
    case 'give': {
      const { n, blocks } = m;
      return Number.isInteger(n) && Number.isInteger(blocks) && (blocks as number) >= 1 && (blocks as number) <= GIVE_PER_OPENING
        ? { t: 'give', n: n as number, blocks: blocks as number }
        : null;
    }
    case 'buy': {
      const { n, item } = m;
      return Number.isInteger(n) && Number.isInteger(item) && isForSale(item as number)
        ? { t: 'buy', n: n as number, item: item as number }
        : null;
    }
    case 'wear': {
      const { style, hair, outfit, shirt, hat, face, back } = (m.look ?? {}) as Look;
      const look = { style, hair, outfit, shirt, hat, face, back };
      return Object.values(look).every(Number.isInteger) ? { t: 'wear', look } : null;
    }
    case 'home':
      return { t: 'home' };
    case 'build': {
      const { n, x, y, z, block } = m;
      return [n, x, y, z, block].every(Number.isInteger) &&
        inside(x as number, y as number, z as number) && (block as number) >= 0 && (block as number) <= LAST_BLOCK
        ? ({ t: 'build', n, x, y, z, block } as ClientMessage)
        : null;
    }
    case 'ask':
      return { t: 'ask' };
    case 'answer': {
      const { id, attempt, text } = m;
      return Number.isInteger(id) && Number.isInteger(attempt) && typeof text === 'string' && text.length <= MAX_ANSWER
        ? { t: 'answer', id: id as number, attempt: attempt as number, text }
        : null;
    }
    default:
      return null;
  }
}

function isNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}
