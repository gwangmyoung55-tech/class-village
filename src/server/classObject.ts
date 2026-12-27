import { DurableObject } from 'cloudflare:workers';
import { HAIRS, SHIRTS } from '../shared/looks';
import { canGive } from '../shared/bridge';
import { overlaps, REACH } from '../shared/build';
import { canTrade, fishingSpot, pickFish } from '../shared/fishing';
import { blocked } from '../shared/movement';
import { Block } from '../shared/plotGrid';
import {
  parseClientMessage, type BuiltCell, type ByeReason, type ClientMessage, type FishingMiss, type GiveRefusal, type Look, type Person, type Refusal,
  type ServerMessage,
} from '../shared/protocol';
import { Room } from '../shared/room';
import { makeSolid, plotFront, plotOrigin, SPAWN } from '../shared/village';
import { BridgeStore } from './bridgeStore';
import { Fishing } from './fishing';
import { HouseStore } from './houseStore';
import { LoginLimit } from './loginLimit';
import { hashPin, samePin } from './pin';
import { QuizStore, type QuizSetup } from './quizStore';
import { StockStore } from './stockStore';

export type NewClass = {
  name: string;
  students: { name: string; pin: string }[];
  openMinutes: number;
  quiz?: QuizSetup;
};
export type ClassInfo = { name: string; open: boolean; students: string[] };
/** device는 기기가 스스로 정한 난수. 전에 들어왔던 기기인지 알아보는 데만 쓴다. */
export type EnterRequest = { name: string; pin: string; look?: Look; device?: string };
export type EnterResult = { token: string } | { error: 'none' | 'closed' | 'wrong' | 'locked' };

type LimitRow = { id: number; fails: number; locked_until: number | null };
type StudentRow = LimitRow & {
  name: string;
  salt: ArrayBuffer;
  pin: ArrayBuffer;
  hair: number;
  shirt: number;
  x: number;
  z: number;
  heading: number;
};

/** 연결마다 남겨 두는 기록. 서버가 쉬었다 깨어나도 지워지지 않는다. */
type Tag = { person: Person | null; since: number };

const HELLO_WITHIN_MS = 5_000;
const SEND_EVERY_MS = 100;
/**
 * 이보다 많으면 사람이 아니므로 끊는다. 인터넷이 몇 초 멈췄다 밀린 것이 한꺼번에 와도 이보다 훨씬 적다.
 * 그 아래에서는 버리지 않는다. 답을 못 들으면 기기가 서버와 어긋나기 때문이다.
 */
const ABUSE_PER_SECOND = 600;
const SILENT_MS = 30_000;
const SWEEP_EVERY_MS = 5_000;
const DEVICES_PER_STUDENT = 5;

/** 반 하나. 학생 번호(0~29)가 곧 집터 번호다. */
export class ClassObject extends DurableObject {
  private readonly sql = this.ctx.storage.sql;
  private readonly quiz = new QuizStore(this.sql);
  private readonly stocks = new StockStore(this.sql);
  private readonly fishing = new Fishing();
  private readonly houses = new HouseStore(this.ctx.storage);
  private readonly bridge = new BridgeStore(this.ctx.storage);
  private readonly solid = makeSolid(this.houses.plots, () => this.bridge.open);
  private readonly room = new Room(this.solid);
  /** 아직 알리지 않은 바뀐 칸 */
  private built: BuiltCell[] = [];
  private readonly traffic = new WeakMap<WebSocket, { from: number; count: number }>();
  private readonly greeting = new WeakSet<WebSocket>();
  private bridgeGrew = false;
  private sending = false;
  private sweptAt = 0;

  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env as never);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    if (this.exists()) {
      this.quiz.prepare();
      this.stocks.prepare();
      this.bridge.prepare();
      this.houses.prepare();
    }
    // 쉬었다 깨어났으면 이어져 있는 사람들로 방을 되살린다
    for (const ws of ctx.getWebSockets()) {
      const { person } = tagOf(ws);
      if (person) this.room.join(person, Date.now());
    }
  }

  /** 같은 코드의 반이 이미 있으면 false */
  async create({ name, students, openMinutes, quiz }: NewClass): Promise<boolean> {
    if (this.exists()) return false;
    const rows = await Promise.all(
      students.map(async (s) => {
        const salt = crypto.getRandomValues(new Uint8Array(16));
        return { name: s.name, salt, pin: await hashPin(s.pin, salt) };
      }),
    );
    if (this.exists()) return false;
    const openUntil = Date.now() + openMinutes * 60_000;
    this.sql.exec(`
      CREATE TABLE info (name TEXT NOT NULL, open_until INTEGER NOT NULL);
      CREATE TABLE students (
        id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, salt BLOB NOT NULL, pin BLOB NOT NULL,
        hair INTEGER NOT NULL, shirt INTEGER NOT NULL,
        x REAL NOT NULL, z REAL NOT NULL, heading REAL NOT NULL,
        fails INTEGER NOT NULL DEFAULT 0, locked_until INTEGER
      );
      CREATE TABLE devices (
        student INTEGER NOT NULL, hash TEXT NOT NULL,
        fails INTEGER NOT NULL DEFAULT 0, locked_until INTEGER,
        UNIQUE (student, hash)
      );
      CREATE TABLE tokens (hash TEXT PRIMARY KEY, student INTEGER NOT NULL);
    `);
    this.sql.exec('INSERT INTO info VALUES (?, ?)', name, openUntil);
    rows.forEach((s, id) =>
      this.sql.exec(
        'INSERT INTO students (id, name, salt, pin, hair, shirt, x, z, heading) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)',
        id, s.name, s.salt, s.pin, id % HAIRS.length, id % SHIRTS.length, SPAWN.x, SPAWN.z,
      ),
    );
    this.quiz.prepare();
    this.stocks.prepare();
    this.bridge.prepare();
    this.houses.prepare();
    if (quiz) this.quiz.configure(quiz);
    await this.ctx.storage.setAlarm(openUntil);
    return true;
  }

  describe(): ClassInfo | null {
    if (!this.exists()) return null;
    const { name } = this.sql.exec<{ name: string }>('SELECT name FROM info').one();
    const students = this.sql.exec<{ name: string }>('SELECT name FROM students ORDER BY id').toArray();
    return { name, open: this.isOpen(), students: students.map((s) => s.name) };
  }

  async enter({ name, pin, look, device }: EnterRequest): Promise<EnterResult> {
    if (!this.exists()) return { error: 'none' };
    const deviceHash = device ? await sha256(device) : null;
    if (!this.isOpen()) return { error: 'closed' };
    const [student] = this.sql.exec<StudentRow>('SELECT * FROM students WHERE name = ?', name).toArray();
    if (!student) return { error: 'wrong' };

    // 전에 들어왔던 기기는 따로 센다. 친구가 다른 기기에서 일부러 틀려도 잠기지 않는다.
    const [known] = this.sql
      .exec<LimitRow>('SELECT rowid AS id, fails, locked_until FROM devices WHERE student = ? AND hash = ?', student.id, deviceHash)
      .toArray();
    const row = known ?? student;
    const save = (l: LoginLimit) => this.saveLimit(known ? 'devices' : 'students', row.id, l);
    const limit = new LoginLimit({ fails: row.fails, lockedUntil: row.locked_until });
    if (limit.lockedUntil(Date.now()) !== null) return { error: 'locked' };
    // 확인하는 동안 한꺼번에 들어온 다른 시도도 세도록, 먼저 틀린 것으로 적어 둔다
    limit.fail(Date.now());
    save(limit);
    if (!samePin(await hashPin(pin, new Uint8Array(student.salt)), new Uint8Array(student.pin)))
      return { error: 'wrong' };
    limit.ok();
    save(limit);
    if (!this.isOpen()) return { error: 'closed' };

    if (look) this.sql.exec('UPDATE students SET hair = ?, shirt = ? WHERE id = ?', look.hair, look.shirt, student.id);
    const token = base64Url(crypto.getRandomValues(new Uint8Array(32)));
    const hash = await sha256(token);
    if (deviceHash) this.remember(student.id, deviceHash);
    this.sql.exec('DELETE FROM tokens WHERE student = ?', student.id);
    this.sql.exec('INSERT INTO tokens VALUES (?, ?)', hash, student.id);
    return { token };
  }

  /** 나가기를 누르면 같은 기기를 쓰는 다음 아이가 이어서 들어올 수 없게 한다. */
  async leave(token: string): Promise<void> {
    const hash = await sha256(token);
    if (this.exists()) this.sql.exec('DELETE FROM tokens WHERE hash = ?', hash);
  }

  /** 마을이 닫히는 시간 */
  async alarm(): Promise<void> {
    if (this.isOpen()) {
      await this.ctx.storage.setAlarm(this.openUntil());
      return;
    }
    this.sql.exec('DELETE FROM tokens');
    for (const ws of this.ctx.getWebSockets()) this.dismiss(ws, 'closed');
  }

  /** 실시간 연결을 연다. 누구인지는 연결 뒤 hello로 밝힌다. */
  async fetch(): Promise<Response> {
    if (!this.exists()) return new Response(null, { status: 404 });
    const { 0: client, 1: ws } = new WebSocketPair();
    this.ctx.acceptWebSocket(ws);
    setTag(ws, { person: null, since: Date.now() });
    setTimeout(() => {
      if (!tagOf(ws).person) this.dismiss(ws);
    }, HELLO_WITHIN_MS);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (this.countMessage(ws) > ABUSE_PER_SECOND) return this.dismiss(ws);
    const m = parseClientMessage(raw);
    if (!m) return;
    if (m.t === 'hello') return this.greet(ws, m.token);

    const { person } = tagOf(ws);
    if (!person) return;
    if (m.t === 'build') {
      this.build(ws, person.id, m);
    } else if (m.t === 'home') {
      this.fishing.cancel(person.id);
      const home = plotFront(person.id);
      this.room.put(person.id, home);
      send(ws, { t: 'fix', ...home, home: true });
      this.sendSoon();
    } else if (m.t === 'cast') {
      this.cast(ws, person.id, m.n);
    } else if (m.t === 'hook') {
      this.hook(ws, person.id, m.n);
    } else if (m.t === 'trade') {
      this.trade(ws, person.id, m);
    } else if (m.t === 'give') {
      this.give(ws, person.id, m);
    } else if (m.t === 'ask') {
      this.sendProblem(ws, person.id);
    } else if (m.t === 'answer') {
      const result = this.quiz.answer(person.id, m, Date.now());
      if (!result) return this.sendProblem(ws, person.id);
      send(ws, { t: 'stock', ...this.stocks.read(person.id) });
      send(ws, { t: 'result', result });
    } else if (m.t === 'say') {
      if (this.room.say(person.id, Date.now())) this.broadcast({ t: 'said', id: person.id, phrase: m.phrase });
    } else if (this.room.move(person.id, m, Date.now()) === 'ok') {
      this.sendSoon();
    } else {
      const { x, z, heading } = this.room.get(person.id) ?? person;
      send(ws, { t: 'fix', x, z, heading });
    }
  }

  webSocketClose(ws: WebSocket): void {
    this.depart(ws);
  }

  webSocketError(ws: WebSocket): void {
    this.depart(ws);
  }

  private async greet(ws: WebSocket, token: string): Promise<void> {
    if (this.greeting.has(ws) || tagOf(ws).person) return;
    this.greeting.add(ws);
    const hash = await sha256(token);
    if (!this.isOpen()) return this.dismiss(ws, 'closed');
    const [s] = this.sql
      .exec<StudentRow>('SELECT students.* FROM students JOIN tokens ON student = id WHERE hash = ?', hash)
      .toArray();
    if (!s) return this.dismiss(ws, 'login');

    for (const other of this.ctx.getWebSockets())
      if (other !== ws && tagOf(other).person?.id === s.id) this.dismiss(other, 'replaced');
    // 앞선 연결이 떠나며 자리를 저장했으므로 다시 읽는다
    const saved = this.sql
      .exec<{ x: number; z: number; heading: number }>('SELECT x, z, heading FROM students WHERE id = ?', s.id)
      .one();
    // 떠나 있는 동안 그 자리에 벽이 생겼으면 집터 앞에서 시작한다
    const at = blocked(saved.x, saved.z, this.solid) ? plotFront(s.id) : saved;
    const person: Person = { id: s.id, name: s.name, look: { hair: s.hair, shirt: s.shirt }, ...at };
    this.sweep();
    this.broadcast({ t: 'joined', person });
    this.room.join(person, Date.now());
    setTag(ws, { person, since: Date.now() });
    const plots = this.sql.exec<{ index: number; name: string }>('SELECT id AS "index", name FROM students ORDER BY id');
    send(ws, {
      t: 'welcome', you: person.id, people: this.room.people(), plots: plots.toArray(), houses: this.houses.encoded(),
      bridge: this.bridge.read(),
    });
    send(ws, { t: 'stock', ...this.stocks.read(person.id) });
  }

  private build(ws: WebSocket, id: number, m: Extract<ClientMessage, { t: 'build' }>): void {
    const { n, x, y, z, block } = m;
    const refusal = this.tryBuild(id, m);
    if (refusal) {
      send(ws, { t: 'refused', x, y, z, block: this.houses.plots[id].get(x, y, z), reason: refusal });
    } else {
      this.built.push([id, x, y, z, block]);
      this.sendSoon();
    }
    send(ws, { t: 'stock', ...this.stocks.read(id), n });
  }

  private tryBuild(id: number, { x, y, z, block }: { x: number; y: number; z: number; block: Block }): Refusal | null {
    const me = this.room.get(id);
    const o = plotOrigin(id);
    if (!me || Math.hypot(o.x + x + 0.5 - me.x, o.z + z + 0.5 - me.z) > REACH) return 'other';
    // 내 위치는 서버에 조금 늦게 오므로 나는 살피지 않는다. 기기가 몸에 걸치지 않는 칸을 고른다.
    const inTheWay = block !== Block.Empty && block !== Block.Door && y <= 1;
    if (inTheWay && this.room.people().some((p) => p.id !== id && overlaps(p, id, { x, z }))) return 'person';
    const done = this.houses.build(id, x, y, z, block, Date.now());
    return done === 'ok' ? null : done;
  }

  private cast(ws: WebSocket, id: number, n: number): void {
    const miss = (why: FishingMiss) => send(ws, { t: 'fished', n, fish: null, why });
    const me = this.room.get(id);
    if (!me || !fishingSpot(me)) return miss('place');
    if (this.stocks.read(id).bait < 1) return miss('bait');
    this.fishing.cast(id, n, { bite: () => send(ws, { t: 'bite', n }), late: () => miss('late') });
  }

  private hook(ws: WebSocket, id: number, n: number): void {
    const miss = (why: FishingMiss) => send(ws, { t: 'fished', n, fish: null, why });
    const pulled = this.fishing.pull(id, n);
    if (pulled !== 'caught') return miss(pulled);
    const me = this.room.get(id);
    const fish = pickFish(Math.random(), me !== undefined && fishingSpot(me) === 'far');
    const landed = attempt(() => this.stocks.land(id, fish));
    if (!landed) return miss(landed === undefined ? 'save' : 'bait');
    send(ws, { t: 'stock', ...this.stocks.read(id) });
    send(ws, { t: 'fished', n, fish });
  }

  private trade(ws: WebSocket, id: number, { n, fish }: { n: number; fish: number | null }): void {
    const me = this.room.get(id);
    if (!me || !canTrade(me)) return send(ws, { t: 'traded', n, colors: 0, why: 'place' });
    const colors = attempt(() => this.stocks.trade(id, fish));
    if (!colors) return send(ws, { t: 'traded', n, colors: 0, why: colors === undefined ? 'save' : 'none' });
    send(ws, { t: 'stock', ...this.stocks.read(id) });
    send(ws, { t: 'traded', n, colors });
  }

  private give(ws: WebSocket, id: number, { n, blocks }: { n: number; blocks: number }): void {
    const refuse = (why: GiveRefusal) => send(ws, { t: 'gave', n, blocks: 0, why });
    const me = this.room.get(id);
    if (!me || !canGive(me)) return refuse('place');
    const given = attempt(() => this.bridge.give(id, blocks)) ?? 'save';
    if (typeof given === 'string') return refuse(given);
    send(ws, { t: 'stock', ...this.stocks.read(id) });
    send(ws, { t: 'gave', n, blocks: given });
    this.bridgeGrew = true;
    this.sendSoon();
  }

  private sendProblem(ws: WebSocket, student: number): void {
    send(ws, { t: 'problem', problem: this.quiz.ask(student, Date.now()) });
  }

  /** 연결을 끊는다. 이유를 알리지 않으면 학생 기기가 스스로 다시 접속한다. */
  private dismiss(ws: WebSocket, reason?: ByeReason): void {
    if (reason) send(ws, { t: 'bye', reason });
    this.depart(ws);
    try {
      ws.close(1000, reason);
    } catch {
      // 이미 끊긴 연결
    }
  }

  /** 자리를 저장하고 방에서 내보낸다. 여러 번 불러도 한 번만 한다. */
  private depart(ws: WebSocket): void {
    const { person, since } = tagOf(ws);
    if (!person) return;
    setTag(ws, { person: null, since });
    this.fishing.cancel(person.id);
    const { x, z, heading } = this.room.get(person.id) ?? person;
    this.sql.exec('UPDATE students SET x = ?, z = ?, heading = ? WHERE id = ?', x, z, heading, person.id);
    this.room.leave(person.id);
    this.broadcast({ t: 'left', id: person.id });
  }

  /** 움직임을 모았다가 0.1초마다 한 번에 보낸다. */
  private sendSoon(): void {
    if (this.sending) return;
    this.sending = true;
    setTimeout(() => {
      this.sending = false;
      if (this.built.length) this.broadcast({ t: 'built', cells: this.built });
      this.built = [];
      if (this.bridgeGrew) this.broadcast({ t: 'bridge', bridge: this.bridge.read() });
      this.bridgeGrew = false;
      const moves = this.room.takeMoves();
      if (moves.length) this.broadcast({ t: 'moves', moves });
      for (const ws of this.ctx.getWebSockets()) {
        const { person, since } = tagOf(ws);
        const now = person && this.room.get(person.id);
        if (now && now !== person) setTag(ws, { person: now, since });
      }
    }, SEND_EVERY_MS);
  }

  private broadcast(m: ServerMessage): void {
    const text = JSON.stringify(m);
    for (const ws of this.ctx.getWebSockets()) if (tagOf(ws).person) sendText(ws, text);
  }

  /** 이 연결이 지금 1초 동안 보낸 메시지 수 */
  private countMessage(ws: WebSocket): number {
    const now = Date.now();
    this.sweep();
    let t = this.traffic.get(ws);
    if (!t || now - t.from >= 1000) this.traffic.set(ws, (t = { from: now, count: 0 }));
    return ++t.count;
  }

  /** 노트북을 덮는 등 말없이 사라진 연결을 치운다. 누군가 움직일 때만 살핀다. */
  private sweep(): void {
    const now = Date.now();
    if (now - this.sweptAt < SWEEP_EVERY_MS) return;
    this.sweptAt = now;
    for (const ws of this.ctx.getWebSockets()) {
      const { person, since } = tagOf(ws);
      const heard = this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? since;
      if (person && now - heard > SILENT_MS) this.dismiss(ws);
    }
  }

  private exists(): boolean {
    return this.sql.exec("SELECT 1 FROM sqlite_master WHERE name = 'info'").toArray().length > 0;
  }

  private isOpen(): boolean {
    return Date.now() < this.openUntil();
  }

  private openUntil(): number {
    return this.sql.exec<{ t: number }>('SELECT open_until AS t FROM info').one().t;
  }

  private saveLimit(table: 'students' | 'devices', id: number, { state }: LoginLimit): void {
    this.sql.exec(`UPDATE ${table} SET fails = ?, locked_until = ? WHERE rowid = ?`, state.fails, state.lockedUntil, id);
  }

  private remember(student: number, device: string): void {
    this.sql.exec('INSERT OR IGNORE INTO devices (student, hash) VALUES (?, ?)', student, device);
    this.sql.exec(
      `DELETE FROM devices WHERE student = ?1 AND rowid NOT IN
        (SELECT rowid FROM devices WHERE student = ?1 ORDER BY rowid DESC LIMIT ?2)`,
      student, DEVICES_PER_STUDENT,
    );
  }
}

/** 저장하지 못하면(하루 한도를 다 쓰는 등) undefined */
function attempt<T>(save: () => T): T | undefined {
  try {
    return save();
  } catch (e) {
    console.error('저장하지 못함', e);
  }
}

function tagOf(ws: WebSocket): Tag {
  return (ws.deserializeAttachment() as Tag | null) ?? { person: null, since: 0 };
}

function setTag(ws: WebSocket, tag: Tag): void {
  ws.serializeAttachment(tag);
}

function send(ws: WebSocket, m: ServerMessage): void {
  sendText(ws, JSON.stringify(m));
}

function sendText(ws: WebSocket, text: string): void {
  try {
    ws.send(text);
  } catch {
    // 막 끊긴 연결. 곧 webSocketClose가 불린다.
  }
}

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return base64Url(new Uint8Array(digest));
}
