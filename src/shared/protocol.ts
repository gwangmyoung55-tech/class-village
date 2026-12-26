import type { Mover } from './movement';

/** 색 번호. 실제 색은 화면 쪽에서 정한다. */
export type Look = { hair: number; shirt: number };
export type Person = Mover & { id: number; name: string; look: Look };
export type Move = [id: number, x: number, z: number, heading: number];
export type PlotSign = { index: number; name: string };

export type ClientMessage =
  | { t: 'hello'; token: string }
  | { t: 'move'; x: number; z: number; heading: number }
  | { t: 'say'; phrase: number };

export type ByeReason = 'closed' | 'replaced' | 'login';
export type ServerMessage =
  | { t: 'welcome'; you: number; people: Person[]; plots: PlotSign[] }
  | { t: 'joined'; person: Person }
  | { t: 'left'; id: number }
  | { t: 'moves'; moves: Move[] }
  | { t: 'said'; id: number; phrase: number }
  | { t: 'fix'; x: number; z: number; heading: number }
  | { t: 'bye'; reason: ByeReason };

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
    default:
      return null;
  }
}

function isNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}
