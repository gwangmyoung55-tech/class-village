import type { MoveInput, Mover } from '../shared/movement';
import { PlotGrid } from '../shared/plotGrid';
import { PHRASES, type ByeReason, type ServerMessage } from '../shared/protocol';
import { Connection } from './connection';
import './game.css';
import { Keyboard } from './keyboard';
import { Login, type Session } from './login';
import './panels.css';
import { phraseBar } from './phraseBar';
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

  const keyboard = new Keyboard(window);
  const remote = new RemotePeople();
  let connection: Connection | undefined;
  let online = false;
  let sent: Mover = village.player;
  let sentAt = 0;
  let lost = false;

  const login = new Login(show, (session) => {
    sessionStorage.setItem(SAVED, JSON.stringify(session));
    play(session);
  });

  function play({ code, token }: Session): void {
    show('connecting');
    const url = `${location.origin.replace('http', 'ws')}/api/class/${code}/live`;
    connection = new Connection(url, token, {
      message: receive,
      state(s) {
        online = s === 'open';
        el('retrying').hidden = online;
      },
    });
  }

  function receive(m: ServerMessage): void {
    const now = performance.now();
    switch (m.t) {
      case 'welcome': {
        const me = m.people.find((p) => p.id === m.you)!;
        village.setMe(me.id, me.look);
        village.setSigns(m.plots);
        village.restart(me);
        sent = village.player;
        remote.reset(m.people.filter((p) => p !== me), now);
        if (!lost) show('playing');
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
        sent = village.player = { x: m.x, z: m.z, heading: m.heading };
        break;
      case 'bye':
        return leave(m.reason);
    }
  }

  function leave(reason: ByeReason): void {
    el('retrying').hidden = true;
    online = false;
    sessionStorage.removeItem(SAVED);
    remote.reset([], 0);
    if (lost) return;
    if (reason === 'login') login.start();
    else show(reason);
  }

  phraseBar(el('phrases'), () => screen === 'playing' && online, (phrase) => connection?.send({ t: 'say', phrase }));
  el('quit').onclick = () => {
    sessionStorage.removeItem(SAVED);
    location.reload();
  };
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
    const playing = screen === 'playing' && online;
    const others = remote.at(performance.now());
    village.setPeople(others);
    village.update(dt, playing ? keyboard.read() : STILL);
    village.render();
    el('count').textContent = `지금 ${others.length + 1}명`;

    const p = village.player;
    if (playing && now - sentAt >= SEND_EVERY_MS && (p.x !== sent.x || p.z !== sent.z || p.heading !== sent.heading)) {
      connection!.send({ t: 'move', x: p.x, z: p.z, heading: p.heading });
      sent = p;
      sentAt = now;
    }
    requestAnimationFrame(loop);
  });

  const saved = sessionStorage.getItem(SAVED);
  if (saved) play(JSON.parse(saved) as Session);
  else login.start();
}

start();
