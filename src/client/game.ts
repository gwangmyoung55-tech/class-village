import type { MoveInput, Mover } from '../shared/movement';
import { PlotGrid } from '../shared/plotGrid';
import { PHRASES, type ByeReason, type ServerMessage } from '../shared/protocol';
import { Builder } from './builder';
import { Connection } from './connection';
import './game.css';
import { Keyboard } from './keyboard';
import { Login, type Session } from './login';
import { makeNotice } from './notice';
import './panels.css';
import { phraseBar } from './phraseBar';
import { QuizPanel } from './quizPanel';
import { RemotePeople } from './remotePeople';
import './style.css';
import { createVillage, type Village } from './villageScene';

declare global {
  interface Window {
    /** 자동 시험에서 마을 상태를 확인할 때 쓴다 */
    __village?: Village;
  }
}

const SCREENS = ['no-3d', 'lost', 'code', 'names', 'pin', 'closed', 'replaced', 'connecting', 'playing'] as const;
type Screen = (typeof SCREENS)[number];
const STILL: MoveInput = { forward: 0, turn: 0 };
const SEND_EVERY_MS = 100;
const SAVED = 'village-session';
/** 이만큼 기다려도 못 들어가면 이유를 알린다 */
const TROUBLE_AFTER_MS = 8_000;

const el = (id: string) => document.getElementById(id)!;
let screen: Screen;

function show(next: Screen): void {
  screen = next;
  for (const id of SCREENS) el(id).hidden = id !== next;
}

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

  const quiz = new QuizPanel((m) => connection?.send(m), () => screen === 'playing' && online);
  const isPlaying = () => screen === 'playing' && online && !quiz.isOpen;
  const builder = new Builder(
    village,
    (m) => {
      // 서버가 지금 자리를 알고 셈하게 한다
      sendPosition();
      connection?.send(m);
    },
    makeNotice(el('notice')),
    isPlaying,
  );
  const keyboard = new Keyboard(window, () => screen === 'playing' && !quiz.isOpen);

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
  });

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
        const me = m.people.find((p) => p.id === m.you)!;
        village.setMe(me.id, me.look);
        village.setSigns(m.plots);
        builder.welcome(me.id, m.houses);
        village.restart(me);
        sent = village.player;
        remote.reset(m.people.filter((p) => p !== me), now);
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
        sent = village.player = { x: m.x, z: m.z, heading: m.heading };
        break;
      case 'stock':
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
    village.update(dt, playing && !builder.goingHome ? keyboard.read() : STILL);
    builder.update(now);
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
