import { expect, test } from 'vitest';
import { parseClientMessage, PHRASES } from '../src/shared/protocol';

test('올바른 메시지는 그대로 읽는다', () => {
  for (const m of [
    { t: 'hello', token: 'abc' },
    { t: 'move', x: 1.5, z: -2, heading: 0.3 },
    { t: 'say', phrase: PHRASES.length - 1 },
  ])
    expect(parseClientMessage(JSON.stringify(m))).toEqual(m);
});

test.each([
  ['너무 긴 글', JSON.stringify({ t: 'hello', token: 'x'.repeat(257) })],
  ['깨진 글', '{'],
  ['빈 값', 'null'],
  ['글이 아닌 것', new ArrayBuffer(4)],
  ['위치가 빈 값', '{"t":"move","x":null,"z":0,"heading":0}'],
  ['끝없이 큰 위치', '{"t":"move","x":1e999,"z":0,"heading":0}'],
  ['없는 문구', '{"t":"say","phrase":99}'],
  ['소수 문구', '{"t":"say","phrase":0.5}'],
  ['음수 문구', '{"t":"say","phrase":-1}'],
  ['모르는 종류', '{"t":"nope"}'],
  ['배열', '[]'],
])('%s은(는) 버린다', (_name, raw) => {
  expect(parseClientMessage(raw)).toBeNull();
});

test('약속에 없는 내용은 떼어 낸다', () => {
  expect(parseClientMessage('{"t":"say","phrase":0,"name":"선생님"}')).toEqual({ t: 'say', phrase: 0 });
});

test('문제 달라는 말과 답', () => {
  expect(parseClientMessage('{"t":"ask"}')).toEqual({ t: 'ask' });
  const ok = { t: 'answer', id: 3, attempt: 1, text: '1 3/4' };
  expect(parseClientMessage(JSON.stringify({ ...ok, extra: 1 }))).toEqual(ok);
  for (const bad of [{ id: 1.5 }, { id: '3' }, { attempt: null }, { text: 7 }, { text: 'ㄱ'.repeat(41) }])
    expect(parseClientMessage(JSON.stringify({ ...ok, ...bad }))).toBeNull();
});

test('블록 놓기와 집으로 가기', () => {
  expect(parseClientMessage('{"t":"home"}')).toEqual({ t: 'home' });
  const ok = { t: 'build', n: 1, x: 0, y: 9, z: 11, block: 6 };
  expect(parseClientMessage(JSON.stringify(ok))).toEqual(ok);
  expect(parseClientMessage(JSON.stringify({ ...ok, block: 0 }))).toEqual({ ...ok, block: 0 });
  for (const bad of [{ x: 12 }, { x: -1 }, { y: 10 }, { z: 0.5 }, { z: '1' }, { block: 13 }, { block: -1 }, { n: null }])
    expect(parseClientMessage(JSON.stringify({ ...ok, ...bad }))).toBeNull();
});

test('낚시와 교환', () => {
  for (const ok of [{ t: 'cast', n: 1 }, { t: 'hook', n: 1 }, { t: 'trade', n: 2, fish: 5 }, { t: 'trade', n: 2, fish: null }])
    expect(parseClientMessage(JSON.stringify(ok))).toEqual(ok);
  for (const bad of [{ t: 'cast' }, { t: 'hook', n: 'a' }, { t: 'trade', n: 1 }, { t: 'trade', n: 1, fish: 6 }, { t: 'trade', n: 1, fish: -1 }, { t: 'trade', n: 1, fish: 0.5 }])
    expect(parseClientMessage(JSON.stringify(bad))).toBeNull();
});

test('다리에 블록 보태기', () => {
  expect(parseClientMessage('{"t":"give","n":1,"blocks":10}')).toEqual({ t: 'give', n: 1, blocks: 10 });
  for (const blocks of [0, -1, 11, 1.5, '3', null])
    expect(parseClientMessage(JSON.stringify({ t: 'give', n: 1, blocks }))).toBeNull();
});
