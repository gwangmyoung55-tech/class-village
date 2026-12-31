import { WALK_SPEED } from './constants';
import type { Mover } from './movement';
import type { Look, Move, Person } from './protocol';
import type { Solid } from './village';

const SPEED_LIMIT = WALK_SPEED * 1.3;
/** 인터넷이 고르지 않아 한꺼번에 도착하는 것을 봐주는 거리 */
const SLACK = 0.5;
const MAX_SAVED_SECONDS = 2;
const SAY_EVERY_MS = 1000;

type Seat = {
  person: Person;
  /** 지금 더 갈 수 있는 거리. 시간이 지나면 차오른다. */
  budget: number;
  checkedAt: number;
  saidAt: number;
};

/** 한 마을에 지금 들어와 있는 사람들과 그 규칙 */
export class Room {
  private readonly seats = new Map<number, Seat>();
  private readonly moved = new Set<number>();

  constructor(private readonly solid: Solid) {}

  join(person: Person, now: number): void {
    this.seats.set(person.id, { person, budget: SLACK, checkedAt: now, saidAt: -Infinity });
  }

  leave(id: number): void {
    this.seats.delete(id);
    this.moved.delete(id);
  }

  move(id: number, to: Mover, now: number): 'ok' | 'fix' {
    const seat = this.seats.get(id);
    if (!seat) return 'fix';
    const seconds = Math.max(0, now - seat.checkedAt) / 1000;
    seat.budget = Math.min(seat.budget + seconds * SPEED_LIMIT, MAX_SAVED_SECONDS * SPEED_LIMIT + SLACK);
    seat.checkedAt = now;

    const distance = Math.hypot(to.x - seat.person.x, to.z - seat.person.z);
    if (distance > seat.budget || this.solid(to.x, to.z)) return 'fix';
    seat.budget -= distance;
    seat.person = { ...seat.person, x: to.x, z: to.z, heading: to.heading };
    this.moved.add(id);
    return 'ok';
  }

  /** 거리를 따지지 않고 옮긴다. */
  put(id: number, to: Mover): void {
    const seat = this.seats.get(id);
    if (!seat) return;
    seat.person = { ...seat.person, ...to };
    this.moved.add(id);
  }

  dress(id: number, look: Look): void {
    const seat = this.seats.get(id);
    if (seat) seat.person = { ...seat.person, look };
  }

  say(id: number, now: number): boolean {
    const seat = this.seats.get(id);
    if (!seat || now - seat.saidAt < SAY_EVERY_MS) return false;
    seat.saidAt = now;
    return true;
  }

  /** 지난번에 꺼낸 뒤로 움직인 사람들의 지금 위치 */
  takeMoves(): Move[] {
    const moves = [...this.moved].map((id): Move => {
      const { x, z, heading } = this.seats.get(id)!.person;
      return [id, x, z, heading];
    });
    this.moved.clear();
    return moves;
  }

  get(id: number): Person | undefined {
    return this.seats.get(id)?.person;
  }

  people(): Person[] {
    return [...this.seats.values()].map((s) => s.person);
  }
}
