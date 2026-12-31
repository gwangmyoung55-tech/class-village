import type { Mover } from '../shared/movement';
import type { Look, Move, Person } from '../shared/protocol';

/** 이만큼 늦게 그려서, 띄엄띄엄 오는 위치 사이를 부드럽게 잇는다 */
const DELAY_MS = 150;
const SEND_EVERY_MS = 100;
const JUMP = 10;

type Sample = Mover & { t: number };
type Track = { person: Person; samples: Sample[]; drawn: Mover };
export type DrawnPerson = Person & { moved: number };

/** 서버가 알려 준 다른 아이들의 움직임 */
export class RemotePeople {
  private readonly tracks = new Map<number, Track>();

  reset(people: Person[], now: number): void {
    this.tracks.clear();
    for (const p of people) this.join(p, now);
  }

  join(person: Person, now: number): void {
    const { x, z, heading } = person;
    this.tracks.set(person.id, { person, samples: [{ t: now - DELAY_MS, x, z, heading }], drawn: { x, z, heading } });
  }

  dress(id: number, look: Look): void {
    const track = this.tracks.get(id);
    if (track) track.person = { ...track.person, look };
  }

  leave(id: number): void {
    this.tracks.delete(id);
  }

  moves(moves: Move[], now: number): void {
    for (const [id, x, z, heading] of moves) {
      const samples = this.tracks.get(id)?.samples;
      if (!samples) continue;
      const last = samples[samples.length - 1];
      // 서 있던 동안은 소식이 없었으므로, 방금 전까지 그 자리에 있었던 것으로 본다
      if (now - last.t > SEND_EVERY_MS * 2) samples.push({ ...last, t: now - SEND_EVERY_MS });
      samples.push({ t: now, x, z, heading });
    }
  }

  /** 지금 화면에 그릴 모습. 프레임마다 한 번 부른다. */
  at(now: number): DrawnPerson[] {
    const t = now - DELAY_MS;
    return [...this.tracks.values()].map((track) => {
      const { samples, person, drawn } = track;
      while (samples.length > 1 && samples[1].t <= t) samples.shift();
      const next = between(samples[0], samples[1], t);
      const distance = Math.hypot(next.x - drawn.x, next.z - drawn.z);
      track.drawn = next;
      return { ...person, ...next, moved: distance > JUMP ? 0 : distance };
    });
  }
}

function between(a: Sample, b: Sample | undefined, t: number): Mover {
  if (!b || t <= a.t || Math.hypot(b.x - a.x, b.z - a.z) > JUMP) return { x: a.x, z: a.z, heading: a.heading };
  const f = (t - a.t) / (b.t - a.t);
  const turn = Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading));
  return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, heading: a.heading + turn * f };
}
