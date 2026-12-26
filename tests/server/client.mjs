// 시험용 학생: 서버와 메시지를 주고받고 받은 것을 모두 적어 둔다
import { pinOf, post } from './start.mjs';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function login(url, code, name, i) {
  const r = await post(`${url}/api/class/${code}/enter`, { name, pin: pinOf(i) });
  if (r.status !== 200) throw new Error(`입장 실패 ${r.status}`);
  return r.json.token;
}

export async function connect(url, code, token) {
  const ws = new WebSocket(`${url.replace('http', 'ws')}/api/class/${code}/live`);
  const got = [];
  const c = {
    ws, got, closed: false,
    send: (m) => ws.send(typeof m === 'string' ? m : JSON.stringify(m)),
    of: (t) => got.filter((m) => m.t === t),
    async wait(t, where = () => true, ms = 3000) {
      const end = Date.now() + ms;
      for (;;) {
        const m = got.find((m) => m.t === t && where(m));
        if (m) return m;
        if (Date.now() > end) throw new Error(`${t}을(를) 받지 못함: ${JSON.stringify(got).slice(0, 300)}`);
        await sleep(10);
      }
    },
    close: () => ws.close(),
  };
  ws.onmessage = (e) => got.push(e.data === 'pong' ? { t: 'pong', at: Date.now() } : { ...JSON.parse(e.data), at: Date.now() });
  ws.onclose = () => (c.closed = true);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error('연결 실패')); });
  if (token) {
    c.send({ t: 'hello', token });
    await c.wait('welcome');
  }
  return c;
}

export async function join(url, code, name, i) {
  const token = await login(url, code, name, i);
  return Object.assign(await connect(url, code, token), { token });
}
