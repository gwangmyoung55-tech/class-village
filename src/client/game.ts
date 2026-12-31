import { within } from '../shared/area';
import { isOpen, type Bridge } from '../shared/bridge';
import type { Area, At } from '../shared/area';
import { BOOTH, SHOP } from '../shared/fishing';
import { ITEMS } from '../shared/items';
import type { Mover } from '../shared/movement';
import { PlotGrid } from '../shared/plotGrid';
import { PHRASES, type ByeReason, type ClientMessage, type ServerMessage } from '../shared/protocol';
import { RIVER } from '../shared/village';
import { Angler } from './angler';
import { BridgePanel } from './bridgePanel';
import { Builder } from './builder';
import { ClosetPanel } from './closetPanel';
import { ClosingClock } from './closing';
import { Connection } from './connection';
import './game.css';
import { listenGestures } from './gestures';
import { Keyboard } from './keyboard';
import { Login, type Session } from './login';
import { LookPreview } from './lookPreview';
import { makeNotice } from './notice';
import { Panel } from './panel';
import './panels.css';
import { phraseBar } from './phraseBar';
import { QuizPanel } from './quizPanel';
import { RemotePeople } from './remotePeople';
import { ShopPanel } from './shopPanel';
import './places.css';
import './style.css';
import { TradePanel } from './tradePanel';
import { createVillage, type Village } from './villageScene';
import type { Stick } from './walker';
import { Wardrobe } from './wardrobe';

declare global {
  interface Window {
    /** 자동 시험에서 마을 상태를 확인할 때 쓴다 */
    __village?: Village;
  }
}

const SCREENS = ['no-3d', 'lost', 'code', 'names', 'pin', 'closed', 'replaced', 'connecting', 'playing'] as const;
type Screen = (typeof SCREENS)[number];
const STILL: Stick = { ahead: 0, right: 0 };
const SEND_EVERY_MS = 100;
const SAVED = 'village-session';
/** 이만큼 기다려도 못 들어가면 이유를 알린다 */
const TROUBLE_AFTER_MS = 8_000;
const CHEER_MS = 8_000;

const el = (id: string) => document.getElementById(id)!;
let screen: Screen;

function show(next: Screen): void {
  screen = next;
  for (const id of SCREENS) el(id).hidden = id !== next;
}

/** 가게 건물을 눌렀는지. 가장자리도 넉넉히 친다. */
const isOn = (at: At, { minX, maxX, minZ, maxZ }: Area) =>
  within(at, { minX: minX - 0.6, maxX: maxX + 0.6, minZ: minZ - 0.6, maxZ: maxZ + 0.6 });

function start(): void {
  const canvas = document.querySelector('canvas')!;
  let village: Village;
  try {
    village = createVillage(canvas, { plots: Array.from({ length: 30 }, () => new PlotGrid()), crowd: false });
  } catch {
    show('no-3d');
    return;
  }
  window.__village = village;
  window.addEventListener('resize', village.resize);

  const remote = new RemotePeople();
  let connection: Connection | undefined;
  let online = false;
  let sent: Mover = village.player;
  let sentAt = 0;
  let lost = false;
  let troubleTimer: ReturnType<typeof setTimeout> | undefined;

  const help = new Panel('help');
  const isPanelOpen = () => quiz.isOpen || panels.some((p) => p.isOpen);
  const quiz = new QuizPanel((m) => connection?.send(m), () => screen === 'playing' && online && !isPanelOpen());
  const isPlaying = () => screen === 'playing' && online && !isPanelOpen();
  const notify = makeNotice(el('notice'));
  /** 서버가 지금 자리를 알고 셈하게 한다 */
  const act = (m: ClientMessage) => {
    sendPosition();
    connection?.send(m);
  };
  const trade = new TradePanel(village, act);
  const giving = new BridgePanel(village, act);
  const preview = new LookPreview(el('look-preview'));
  const wardrobe = new Wardrobe((m) => connection?.send(m), (look) => {
    village.wear(look);
    shop.show();
    closet.show();
  });
  const shop = new ShopPanel(village, act, wardrobe, preview);
  const closet = new ClosetPanel(wardrobe, preview, isPlaying);
  const panels: Panel[] = [help, trade, giving, shop, closet];
  /** 차례로 알릴 선물. 다른 알림이나 창에 가리지 않게 기다린다. */
  let gifts: string[] = [];
  let me = -1;
  let bridge: Bridge | undefined;
  const clock = new ClosingClock();
  let cheerSoon = false;
  let cheerTimer: ReturnType<typeof setTimeout> | undefined;
  const builder = new Builder(village, act, notify, isPlaying, actHere);
  const angler = new Angler(village, act, notify, (using) => builder.useBait(using));

  /** 낚시터, 교환대, 다리 앞에서 할 일을 한다. 그런 곳이 아니면 false */
  function actHere(): boolean {
    if (builder.goingHome) return true;
    if (angler.prompt) angler.press();
    else if (trade.prompt) trade.open();
    else if (shop.prompt) shop.open();
    else if (giving.prompt) giving.open();
    else return false;
    return true;
  }
  el('activity').onclick = () => {
    if (isPlaying()) actHere();
    el('activity').blur();
  };

  function showActivity(): void {
    const text = isPlaying() ? (angler.prompt ?? trade.prompt ?? shop.prompt ?? giving.prompt) : null;
    el('activity').hidden = !text;
    el('activity').classList.toggle('waiting', angler.isWaiting);
    el('activity').classList.toggle('now', angler.isBiting);
    if (text && el('activity-text').textContent !== text) el('activity-text').textContent = text;
  }
  const keyboard = new Keyboard(window, () => screen === 'playing' && !isPanelOpen());

  el('help-open').onclick = () => {
    if (isPlaying()) help.open();
  };

  /** 톡 누른 곳에 따라 낚거나, 짓거나, 창을 열거나, 걸어간다 */
  function tap(second: boolean): void {
    if (builder.goingHome) return;
    if (angler.isOut) return void actHere();
    if (builder.tap(second) || second) return;
    const at = village.pointedGround();
    if (!at) return;
    const booth = isOn(at, BOOTH) ? trade : isOn(at, SHOP) ? shop : null;
    // 강가에 서서 물이나 그 너머를 눌렀는지
    const river = village.player.x < RIVER.minX ? at.x >= RIVER.minX : at.x <= RIVER.maxX;
    if (booth ? booth.prompt : river && (angler.prompt ?? giving.prompt)) actHere();
    else village.goTo(at);
  }
  listenGestures(canvas, () => screen === 'playing', isPlaying, {
    turn: village.lookAround,
    zoom: village.zoom,
    point(at) {
      village.pointAt(at);
      builder.setPointing(at !== null);
    },
    tap,
  });

  /** 짓던 다리가 완성되면 함께 축하한다. 문제나 다른 창을 가리지 않도록 창을 닫을 때까지 기다린다. 끊긴 사이에 완성되었어도 다시 이어지면 본다. */
  function setBridge(next: Bridge): void {
    if (bridge && !isOpen(bridge) && isOpen(next)) cheerSoon = true;
    bridge = next;
    village.setBridge(next);
    giving.setBridge(next);
  }
  function cheer(): void {
    cheerSoon = false;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) village.celebrate();
    el('cheer').hidden = false;
    clearTimeout(cheerTimer);
    cheerTimer = setTimeout(hideCheer, CHEER_MS);
  }
  function hideCheer(): void {
    cheerSoon = false;
    el('cheer').hidden = true;
  }

  function sendPosition(): void {
    if (builder.goingHome) return;
    const p = village.player;
    if (p.x === sent.x && p.z === sent.z && p.heading === sent.heading) return;
    connection?.send({ t: 'move', x: p.x, z: p.z, heading: p.heading });
    sent = p;
    sentAt = performance.now();
  }

  const login = new Login(show, (session) => {
    sessionStorage.setItem(SAVED, JSON.stringify(session));
    play(session);
  }, preview);

  function play({ code, token }: Session): void {
    show('connecting');
    el('trouble').hidden = true;
    clearTimeout(troubleTimer);
    troubleTimer = setTimeout(() => {
      if (screen !== 'connecting') return;
      el('trouble').hidden = false;
      el('give-up').focus();
    }, TROUBLE_AFTER_MS);
    const url = `${location.origin.replace('http', 'ws')}/api/class/${code}/live`;
    connection = new Connection(url, token, {
      message: receive,
      state(s) {
        online = s === 'open';
        el('retrying').hidden = online || screen !== 'playing';
      },
    });
  }

  /** 서버에도 나갔다고 알려, 다음 아이가 내 별명으로 이어서 들어오지 못하게 한다. */
  async function quit(): Promise<void> {
    connection?.close();
    online = false;
    quiz.reset();
    angler.reset();
    for (const p of panels) p.close();
    gifts = [];
    bridge = undefined;
    hideCheer();
    clock.clear();
    builder.reset();
    el('retrying').hidden = true;
    const saved = sessionStorage.getItem(SAVED);
    sessionStorage.removeItem(SAVED);
    remote.reset([], 0);
    login.start();
    if (!saved) return;
    const { code, token } = JSON.parse(saved) as Session;
    await fetch(`/api/class/${code}/leave`, { method: 'POST', body: JSON.stringify({ token }), keepalive: true }).catch(
      () => {},
    );
  }

  function receive(m: ServerMessage): void {
    const now = performance.now();
    switch (m.t) {
      case 'welcome': {
        const mine = m.people.find((p) => p.id === m.you)!;
        me = m.you;
        village.setMe(m.you, mine.look);
        wardrobe.start(mine.look);
        village.setSigns(m.plots);
        angler.reset();
        trade.resume();
        giving.resume();
        shop.resume();
        setBridge(m.bridge);
        clock.set(m.closesIn, now);
        builder.welcome(m.you, m.houses);
        village.restart(mine);
        sent = village.player;
        remote.reset(m.people.filter((p) => p !== mine), now);
        if (!lost) show('playing');
        quiz.resume();
        break;
      }
      case 'joined':
        return remote.join(m.person, now);
      case 'left':
        return remote.leave(m.id);
      case 'moves':
        return remote.moves(m.moves, now);
      case 'said':
        return village.showPhrase(m.id, PHRASES[m.phrase]);
      case 'fix':
        if (m.home) builder.goingHome = false;
        // 집으로 가는 답을 기다리는 동안의 다른 답은 이미 지난 일이다
        else if (builder.goingHome) break;
        village.put(m);
        sent = village.player;
        if (m.home) village.lookFromBehind();
        break;
      case 'stock':
        angler.setBait(m.bait);
        trade.setFish(m.fish);
        shop.setFish(m.fish);
        giving.setStock(m.blocks, m.gifts);
        return builder.receive(m);
      case 'bite':
      case 'fished':
        return angler.receive(m);
      case 'traded':
        return trade.receive(m);
      case 'bought':
        return shop.receive(m);
      case 'items':
        wardrobe.setOwned(m.owned);
        for (const i of m.won ?? []) gifts.push(`기념 소품을 받았어요: ${ITEMS[i].name}! V 키로 옷장을 열어 보세요`);
        break;
      case 'present':
        gifts.push(`오늘의 선물로 미끼 ${m.bait}개를 받았어요!`);
        break;
      case 'look':
        if (m.id === me) wardrobe.receive(m.look);
        else remote.dress(m.id, m.look);
        break;
      case 'time':
        return clock.set(m.closesIn, now);
      case 'signs':
        return village.setSigns(m.plots);
      case 'house':
        return builder.replace(m.plot, m.house);
      case 'bridge':
        return setBridge(m.bridge);
      case 'gave':
        return giving.receive(m);
      case 'built':
      case 'refused':
        return builder.receive(m);
      case 'problem':
      case 'result':
        return quiz.receive(m);
      case 'bye':
        return leave(m.reason);
    }
  }

  function leave(reason: ByeReason): void {
    el('retrying').hidden = true;
    online = false;
    quiz.reset();
    angler.reset();
    for (const p of panels) p.close();
    gifts = [];
    bridge = undefined;
    hideCheer();
    clock.clear();
    builder.reset();
    sessionStorage.removeItem(SAVED);
    remote.reset([], 0);
    if (lost) return;
    if (reason === 'login') login.start();
    else show(reason);
  }

  phraseBar(el('phrases'), isPlaying, (phrase) => connection?.send({ t: 'say', phrase }));
  el('quit').onclick = quit;
  el('give-up').onclick = quit;
  for (const b of document.querySelectorAll<HTMLElement>('.to-start')) b.onclick = () => login.start();
  canvas.addEventListener('webglcontextlost', () => {
    lost = true;
    connection?.close();
    show('lost');
  });

  let last = performance.now();
  requestAnimationFrame(function loop(now) {
    if (lost) return;
    const dt = Math.max(0, now - last) / 1000;
    last = now;
    const playing = isPlaying();
    const others = remote.at(performance.now());
    village.setPeople(others);
    // 막아 둔 동안 톡 누른 키가 남지 않도록 언제나 읽는다
    const stick = keyboard.read();
    if (!playing) village.halt();
    // 걷기 시작하면 다시 내 앞 칸에 짓는다
    if (stick.ahead !== 0 || stick.right !== 0) builder.setPointing(false);
    const input = playing && !builder.goingHome ? { ...stick, keepFacing: builder.keepsFacing } : STILL;
    // 줄을 던져 둔 동안 돌아서면 찌가 보이지 않으므로 강을 본 채 앞뒤로만 걷는다
    village.update(dt, angler.isOut ? { ...input, right: 0, keepFacing: true } : input);
    angler.update(now, playing && !builder.goingHome);
    builder.update(now);
    canvas.style.cursor = playing && builder.isPointing ? 'crosshair' : '';
    showActivity();
    if (cheerSoon && playing) cheer();
    if (gifts.length && playing && el('notice').hidden && el('cheer').hidden) notify(gifts.shift()!);
    const { chip, warning } = clock.read(now);
    el('closing').hidden = !chip;
    if (chip && el('closing').textContent !== chip) el('closing').textContent = chip;
    if (warning) notify(warning);
    village.render();
    el('count').textContent = `지금 ${others.length + 1}명`;

    if (playing && now - sentAt >= SEND_EVERY_MS) sendPosition();
    requestAnimationFrame(loop);
  });

  const saved = sessionStorage.getItem(SAVED);
  if (saved) play(JSON.parse(saved) as Session);
  else login.start();
}

start();
