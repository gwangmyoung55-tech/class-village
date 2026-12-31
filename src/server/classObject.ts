import { DurableObject } from 'cloudflare:workers';
import { EXTEND_MINUTES, type ClassCommand, type ClassView, type CommandDone, type Pin, type Results } from '../shared/staff';
import { canGive } from '../shared/bridge';
import { overlaps, REACH } from '../shared/build';
import { canShop, canTrade, fishingSpot, pickFish } from '../shared/fishing';
import { FREE_BAIT } from '../shared/constants';
import { HOUSE_BLOCKS, KEEPSAKE, VISITS } from '../shared/items';
import { blocked } from '../shared/movement';
import { Block } from '../shared/plotGrid';
import {
  parseClientMessage, type BuiltCell, type ByeReason, type ClientMessage, type FishingMiss, type BuyRefusal, type GiveRefusal, type Look, type LookChoice, type Person, type Refusal,
  type ServerMessage,
} from '../shared/protocol';
import { Room } from '../shared/room';
import { makeSolid, plotAt, plotFront, plotOrigin } from '../shared/village';
import { ItemStore } from './itemStore';
import { BridgeStore } from './bridgeStore';
import { Fishing } from './fishing';
import { HouseStore } from './houseStore';
import { PasswordGate, type LockedRow } from './passwordGate';
import { samePin } from './pin';
import { QuizStore, type QuizSetup } from './quizStore';
import { Roster } from './roster';
import { newToken, randomPin, seal, sha256 } from './secret';
import { StockStore } from './stockStore';

export type NewClass = {
  name: string;
  students: { name: string; pin: string }[];
  openMinutes: number;
  quiz?: QuizSetup;
};
export type ClassInfo = { name: string; open: boolean; students: string[] };
/** device는 기기가 스스로 정한 난수. 전에 들어왔던 기기인지 알아보는 데만 쓴다. */
export type EnterRequest = { name: string; pin: string; look?: LookChoice; device?: string };
export type EnterResult = { token: string } | { error: 'none' | 'closed' | 'wrong' | 'locked' };

type StudentRow = LockedRow & Look & {
  name: string;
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
/** 한꺼번에 갈아입을 수 있는 횟수와 1초마다 되찾는 횟수 */
const CHANGES = 40;
const CHANGES_PER_SECOND = 3;
const SWEEP_EVERY_MS = 5_000;
const MINUTE = 60_000;
/** 연장을 되풀이해도 이보다 오래 열어 둘 수 없다 */
const LONGEST_MS = 6 * 60 * MINUTE;

/** 반 하나. 학생 번호(0~29)가 곧 집터 번호다. */
export class ClassObject extends DurableObject {
  private readonly sql = this.ctx.storage.sql;
  private readonly quiz = new QuizStore(this.sql);
  private readonly stocks = new StockStore(this.sql);
  private readonly fishing = new Fishing();
  private readonly houses = new HouseStore(this.ctx.storage);
  private readonly bridge = new BridgeStore(this.ctx.storage);
  private readonly roster = new Roster(this.ctx.storage);
  private readonly items = new ItemStore(this.ctx.storage, this.stocks);
  private readonly gate = new PasswordGate(this.sql, 'students', 'student');
  private readonly solid = makeSolid(this.houses.plots, () => this.bridge.open);
  private readonly room = new Room(this.solid);
  /** 아직 알리지 않은 바뀐 칸 */
  private built: BuiltCell[] = [];
  private readonly traffic = new WeakMap<WebSocket, { from: number; count: number }>();
  private readonly changes = new Map<number, { left: number; at: number }>();
  private readonly greeting = new WeakSet<WebSocket>();
  private bridgeGrew = false;
  private sending = false;
  private sweptAt = 0;

  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env as never);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    if (this.exists()) this.prepare();
    // 쉬었다 깨어났으면 이어져 있는 사람들로 방을 되살린다
    for (const ws of ctx.getWebSockets()) {
      const { person } = tagOf(ws);
      if (person) this.room.join(person, Date.now());
    }
  }

  /** 표를 갖춘다. 전에 만든 반이면 그 뒤에 생긴 표와 칸을 더한다. */
  private prepare(): void {
    this.quiz.prepare();
    this.quiz.prepareIds();
    this.stocks.prepare();
    this.bridge.prepare();
    this.houses.prepare();
    if (!this.sql.exec("SELECT 1 FROM pragma_table_info('info') WHERE name = 'opened_at'").toArray().length)
      this.sql.exec('ALTER TABLE info ADD COLUMN opened_at INTEGER NOT NULL DEFAULT 0');
    this.roster.prepare();
    this.items.prepare();
  }

  /** 같은 코드의 반이 이미 있으면 false */
  async create({ name, students, openMinutes, quiz }: NewClass): Promise<boolean> {
    if (this.exists()) return false;
    const rows = await sealAll(students);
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
      ${PasswordGate.DEVICES('student')}
      CREATE TABLE tokens (hash TEXT PRIMARY KEY, student INTEGER NOT NULL);
    `);
    this.sql.exec('INSERT INTO info VALUES (?, ?)', name, openUntil);
    this.prepare();
    this.roster.add(rows);
    if (quiz) this.quiz.configure(quiz);
    if (openMinutes) await this.ctx.storage.setAlarm(openUntil);
    return true;
  }

  describe(): ClassInfo | null {
    if (!this.exists()) return null;
    const { name } = this.sql.exec<{ name: string }>('SELECT name FROM info').one();
    return { name, open: this.isOpen(), students: this.roster.signs().map((s) => s.name) };
  }

  async enter({ name, pin, look, device }: EnterRequest): Promise<EnterResult> {
    if (!this.exists()) return { error: 'none' };
    const deviceHash = device ? await sha256(device) : null;
    if (!this.isOpen()) return { error: 'closed' };
    const [student] = this.sql.exec<StudentRow>('SELECT * FROM students WHERE name = ?', name).toArray();
    if (!student) return { error: 'wrong' };

    const verdict = await this.gate.check(student, pin, deviceHash);
    if (verdict !== 'ok') return { error: verdict };
    const token = newToken();
    const hash = await sha256(token);
    // 확인하는 동안 선생님이 비밀번호를 새로 정하거나 내보냈을 수 있다
    const [now] = this.sql.exec<StudentRow>('SELECT * FROM students WHERE id = ? AND name = ?', student.id, name).toArray();
    if (!now || !samePin(new Uint8Array(now.pin), new Uint8Array(student.pin))) return { error: 'wrong' };
    if (!this.isOpen()) return { error: 'closed' };

    if (look)
      this.sql.exec(
        `UPDATE students SET style = COALESCE(?, style), hair = COALESCE(?, hair),
          outfit = COALESCE(?, outfit), shirt = COALESCE(?, shirt) WHERE id = ?`,
        look.style ?? null, look.hair ?? null, look.outfit ?? null, look.shirt ?? null, student.id,
      );
    if (deviceHash) this.gate.remember(student.id, deviceHash);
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
    this.sendHome();
  }

  /** 모두 내보낸다. 자리는 떠날 때 저장된다. */
  private sendHome(): void {
    if (!this.exists()) return;
    this.sql.exec('DELETE FROM tokens');
    for (const ws of this.ctx.getWebSockets()) this.dismiss(ws, 'closed');
  }

  // 선생님. 이 반의 주인인지는 부르기 전에 StaffObject에서 확인한다.

  view(): ClassView | null {
    if (!this.exists()) return null;
    const { name } = this.sql.exec<{ name: string }>('SELECT name FROM info').one();
    return {
      name,
      closesIn: this.isOpen() ? this.openUntil() - Date.now() : null,
      students: this.roster.signs().map(({ index: id, name }) => ({
        id, name, online: this.room.get(id) !== undefined, locked: this.houses.locked.has(id), house: this.houses.plots[id].encode(),
      })),
      bridge: this.bridge.read(),
      quiz: this.quiz.choice(),
      problems: this.quiz.problems(),
    };
  }

  /** all이 아니면 마지막으로 연 뒤의 기록만 */
  results(all: boolean): Results {
    if (!this.exists()) return { students: [], missed: [] };
    return this.quiz.results(all ? 0 : this.sql.exec<{ t: number }>('SELECT opened_at AS t FROM info').one().t);
  }

  async command(c: ClassCommand): Promise<CommandDone> {
    if (!this.exists()) return { error: 'none' };
    let pins: Pin[] | undefined;
    if ('id' in c && c.do !== 'saveProblem' && c.do !== 'removeProblem' && !this.roster.has(c.id!)) return { error: 'missing' };
    switch (c.do) {
      case 'open':
        await this.open(c.minutes);
        break;
      case 'extend':
        if (!this.isOpen()) return { error: 'closed' };
        await this.keepOpenUntil(Math.min(this.openUntil() + EXTEND_MINUTES * MINUTE, Date.now() + LONGEST_MS));
        break;
      case 'close':
        this.sql.exec('UPDATE info SET open_until = MIN(open_until, ?)', Date.now());
        this.sendHome();
        break;
      case 'rename':
        this.sql.exec('UPDATE info SET name = ?', c.name);
        break;
      case 'addStudents': {
        const refusal = this.roster.refusal(c.names);
        if (refusal) return { error: refusal };
        pins = c.names.map((name) => ({ name, pin: randomPin() }));
        const rows = await sealAll(pins);
        // 그사이 다른 창에서 학생을 넣었을 수 있다
        const late = this.exists() ? this.roster.refusal(c.names) : 'none';
        if (late) return { error: late };
        this.roster.add(rows);
        this.broadcast({ t: 'signs', plots: this.roster.signs() });
        break;
      }
      case 'renameStudent':
        if (this.roster.nameOf(c.id) === c.name) break;
        if (this.roster.refusal([c.name]) === 'name') return { error: 'name' };
        this.roster.rename(c.id, c.name);
        // 이유 없이 끊으면 기기가 곧바로 다시 이어져 새 별명을 받는다
        for (const ws of this.socketsOf(c.id)) this.dismiss(ws);
        this.broadcast({ t: 'signs', plots: this.roster.signs() });
        break;
      case 'resetPin': {
        const name = this.roster.nameOf(c.id)!;
        pins = [{ name, pin: randomPin() }];
        const sealed = await seal(pins[0].pin);
        if (!this.exists() || this.roster.nameOf(c.id) !== name) return { error: 'missing' };
        this.gate.reset(c.id, sealed);
        this.signOut(c.id);
        break;
      }
      case 'removeStudent':
        this.signOut(c.id);
        this.roster.remove(c.id);
        this.items.forget(c.id);
        this.houses.clear(c.id);
        this.showHouse(c.id);
        this.broadcast({ t: 'signs', plots: this.roster.signs() });
        break;
      case 'restorePlot':
        this.houses.restore(c.id);
        this.showHouse(c.id);
        for (const ws of this.socketsOf(c.id)) send(ws, { t: 'stock', ...this.stocks.read(c.id) });
        break;
      case 'lockPlot':
        this.houses.lock(c.id, c.locked);
        break;
      case 'setQuiz':
        this.quiz.choose(c.quiz);
        break;
      case 'saveProblem': {
        const saved = this.quiz.save(c.problem, c.id);
        if (saved !== 'ok') return { error: saved };
        break;
      }
      case 'removeProblem':
        this.quiz.drop(c.id);
        break;
    }
    return { view: this.view()!, ...(pins && { pins }) };
  }

  /** 반을 지운다. 되돌릴 수 없다. */
  async wipe(): Promise<void> {
    this.sendHome();
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  /** 이미 열려 있으면 그대로 둔다. */
  private async open(minutes: number): Promise<void> {
    if (this.isOpen()) return;
    const now = Date.now();
    this.ctx.storage.transactionSync(() => {
      this.bridge.nextOpening();
      this.houses.remember();
      this.sql.exec('UPDATE info SET opened_at = ?', now);
    });
    await this.keepOpenUntil(now + minutes * MINUTE);
  }

  private async keepOpenUntil(time: number): Promise<void> {
    this.sql.exec('UPDATE info SET open_until = ?', time);
    this.broadcast({ t: 'time', closesIn: time - Date.now() });
    await this.ctx.storage.setAlarm(time);
  }

  private socketsOf(id: number): WebSocket[] {
    return this.ctx.getWebSockets().filter((ws) => tagOf(ws).person?.id === id);
  }

  /** 그 아이를 내보내고 다시 비밀번호를 적게 한다. */
  private signOut(id: number): void {
    this.sql.exec('DELETE FROM tokens WHERE student = ?', id);
    for (const ws of this.socketsOf(id)) this.dismiss(ws, 'login');
  }

  /** 통째로 바뀐 집을 모두에게 알리고, 갑자기 생긴 벽에 낀 아이를 꺼낸다. */
  private showHouse(plot: number): void {
    this.built = this.built.filter(([changed]) => changed !== plot);
    this.broadcast({ t: 'house', plot, house: this.houses.plots[plot].encode() });
    for (const { id, x, z } of this.room.people()) {
      if (!blocked(x, z, this.solid)) continue;
      const front = plotFront(id);
      this.room.put(id, front);
      for (const ws of this.socketsOf(id)) send(ws, { t: 'fix', ...front });
      this.sendSoon();
    }
  }

  /** 실시간 연결을 연다. 누구인지는 연결 뒤 hello로 밝힌다. */
  async fetch(): Promise<Response> {
    const { 0: client, 1: ws } = new WebSocketPair();
    if (!this.exists()) {
      // 반 코드가 바뀌었거나 반이 없어졌다. 기기가 끝없이 다시 잇지 않고 코드를 새로 묻게 한다.
      ws.accept();
      send(ws, { t: 'bye', reason: 'login' });
      ws.close(1000, 'login');
      return new Response(null, { status: 101, webSocket: client });
    }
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
    } else if (m.t === 'buy') {
      this.buy(ws, person.id, m);
    } else if (m.t === 'wear') {
      this.wear(ws, person.id, m.look);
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
      this.lookAround(ws, person.id);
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
    const person: Person = { id: s.id, name: s.name, look: lookOf(s), ...at };
    this.sweep();
    this.broadcast({ t: 'joined', person });
    this.room.join(person, Date.now());
    setTag(ws, { person, since: Date.now() });
    send(ws, {
      t: 'welcome', you: person.id, people: this.room.people(), plots: this.roster.signs(), houses: this.houses.encoded(),
      bridge: this.bridge.read(), closesIn: this.openUntil() - Date.now(),
    });
    const bait = attempt(() => this.items.giveBait(person.id));
    send(ws, { t: 'stock', ...this.stocks.read(person.id) });
    if (bait) send(ws, { t: 'present', bait: FREE_BAIT });
    // 기념 소품이 생기기 전에 이미 해낸 아이도 받는다
    const { fish, colors } = this.stocks.read(person.id);
    const plot = this.houses.plots[person.id];
    this.sendItems(ws, person.id, [
      ...(colors > 0 || fish.some((n) => n > 0) || plot.tally().colors > 0 ? [KEEPSAKE.fish] : []),
      ...(plot.count() >= HOUSE_BLOCKS ? [KEEPSAKE.house] : []),
      ...(this.bridge.open ? [KEEPSAKE.bridge] : []),
    ]);
  }

  /** 가진 소품을 알린다. earned에서 아직 없는 기념 소품은 준다. */
  private sendItems(ws: WebSocket, id: number, earned: number[] = []): void {
    const won = earned.filter((item) => attempt(() => this.items.award(id, item)));
    send(ws, { t: 'items', owned: [...this.items.owned(id)], ...(won.length && { won }) });
  }

  /** 막 해낸 일의 기념 소품을 준다. 이미 있으면 아무 일도 없다. */
  private award(ws: WebSocket, id: number, item: number): void {
    if (!this.items.owned(id).has(item)) this.sendItems(ws, id, [item]);
  }

  /** 친구 집터에 왔으면 적어 둔다. */
  private lookAround(ws: WebSocket, id: number): void {
    if (this.items.owned(id).has(KEEPSAKE.visits)) return;
    const plot = plotAt(this.room.get(id)!);
    if (plot === null || plot === id || !this.items.isNew(id, plot) || !this.roster.has(plot)) return;
    if ((attempt(() => this.items.visit(id, plot)) ?? 0) >= VISITS) this.award(ws, id, KEEPSAKE.visits);
  }

  private buy(ws: WebSocket, id: number, { n, item }: { n: number; item: number }): void {
    const refuse = (why: BuyRefusal) => send(ws, { t: 'bought', n, item, why });
    const me = this.room.get(id);
    if (!me || !canShop(me)) return refuse('place');
    const look = attempt(() => this.items.buy(id, item, me.look)) ?? 'save';
    if (typeof look === 'string') return refuse(look);
    send(ws, { t: 'stock', ...this.stocks.read(id) });
    this.sendItems(ws, id);
    this.dress(ws, id, look);
    send(ws, { t: 'bought', n, item });
  }

  private wear(ws: WebSocket, id: number, look: Look): void {
    const now = this.room.get(id)?.look;
    if (!now) return;
    const same = JSON.stringify(look) === JSON.stringify(lookOf(now));
    // 바꿀 수 없으면 지금 모습을 돌려주어 기기가 되돌리게 한다
    if (same || !this.takeTurn(id) || !attempt(() => this.items.wear(id, look))) return send(ws, { t: 'look', id, look: now });
    this.dress(ws, id, look);
  }

  private dress(ws: WebSocket, id: number, look: Look): void {
    this.room.dress(id, look);
    setTag(ws, { person: this.room.get(id)!, since: tagOf(ws).since });
    this.broadcast({ t: 'look', id, look });
  }

  /** 갈아입기를 되풀이해 하루 저장 한도를 다 쓰지 못하게 한다 */
  private takeTurn(id: number): boolean {
    const now = Date.now();
    const p = this.changes.get(id) ?? { left: CHANGES, at: now };
    const left = Math.min(CHANGES, p.left + ((now - p.at) / 1000) * CHANGES_PER_SECOND);
    this.changes.set(id, { left: left >= 1 ? left - 1 : left, at: now });
    return left >= 1;
  }

  private build(ws: WebSocket, id: number, m: Extract<ClientMessage, { t: 'build' }>): void {
    const { n, x, y, z, block } = m;
    const refusal = this.tryBuild(id, m);
    if (refusal) {
      send(ws, { t: 'refused', x, y, z, block: this.houses.plots[id].get(x, y, z), reason: refusal });
    } else {
      this.built.push([id, x, y, z, block]);
      this.sendSoon();
      if (block !== Block.Empty && !this.items.owned(id).has(KEEPSAKE.house) && this.houses.plots[id].count() >= HOUSE_BLOCKS)
        this.award(ws, id, KEEPSAKE.house);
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
    this.award(ws, id, KEEPSAKE.fish);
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
    if (!this.bridge.open) return;
    for (const other of this.ctx.getWebSockets()) {
      const { person } = tagOf(other);
      if (person) this.award(other, person.id, KEEPSAKE.bridge);
    }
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
    return this.exists() ? this.sql.exec<{ t: number }>('SELECT open_until AS t FROM info').one().t : 0;
  }
}

/** 비밀번호를 저장할 꼴로 바꾼다. */
const sealAll = (students: Pin[]) => Promise.all(students.map(async ({ name, pin }) => ({ name, ...(await seal(pin)) })));

/** 저장하지 못하면(하루 한도를 다 쓰는 등) undefined */
function attempt<T>(save: () => T): T | undefined {
  try {
    return save();
  } catch (e) {
    console.error('저장하지 못함', e);
  }
}

const lookOf = ({ style, hair, outfit, shirt, hat, face, back }: Look): Look => ({ style, hair, outfit, shirt, hat, face, back });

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
