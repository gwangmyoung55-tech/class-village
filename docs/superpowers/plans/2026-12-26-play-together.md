# 함께 접속하기와 이동 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 한 반 학생들이 반 코드·별명·비밀번호로 같은 마을에 들어와 서로 걷는 모습을 보고, 정해진 문구로 인사한다.

**Architecture:** 반 하나가 Durable Object 하나다. 이동 확인과 접속 규칙은 순수 코드(`Room`)로 두고, Durable Object는 저장과 실시간 연결만 맡는다. 게임 화면은 1단계의 마을·걷기·카메라를 그대로 쓰고 서버가 보낸 다른 아이들을 그린다.

**Tech Stack:** 1단계 구성 + Cloudflare Workers, Durable Objects(SQLite), wrangler. 서버 시험은 `wrangler dev`를 띄워 한다(`vitest-pool-workers`는 현재 쓰는 Vitest 5를 지원하지 않는다).

**Spec:** `docs/superpowers/specs/2026-12-24-class-village-design.md` (3장, 4장 '마을', 7장, 8장 2번)

## Global Constraints

- 한 반 최대 30명. 다른 반의 마을·학생·기록은 볼 수 없다.
- 학생 입장: 반 코드 → 별명 고르기 → 숫자 4자리 비밀번호. 실명, 이메일, 생년월일은 받지 않는다.
- 위치는 1초에 최대 10번, 움직일 때만, 묶어서 보낸다. 서버가 속도와 범위를 확인한다.
- 대화는 정해진 문구와 이모티콘만. 서버는 문구 번호만 받는다.
- 같은 별명으로 두 곳에서 들어오면 나중 접속만 남는다. 끊기면 알리고 자동으로 다시 접속한다.
- 닫힌 동안에는 `지금은 마을이 쉬는 시간이에요` 화면만 보인다.
- 모든 활동은 키보드만으로 가능. 화면 문구는 모두 한국어.
- 저장소가 공개이므로 비밀번호, 토큰, 실제 학생 자료를 커밋하지 않는다. 시험 자료는 지어낸 별명만 쓴다.
- **인터넷 배포는 이 계획에 없다.** 끝난 뒤 따로 허락을 받는다.

이번에 만들지 않는 것: 선생님 화면(반 만들기, 여닫기 버튼, 닫힘 예고), 문제, 집 짓기, 낚시. 반은 개발용 명령으로 만들고, 집터는 별명 팻말만 있는 빈터로 둔다. 속도 시험은 별도 페이지로 남긴다.

## Review Focus

1. 연결이 잠깐 끊긴 사이 다시 들어옴 → 같은 자리에서 이어지고 유령 캐릭터가 남지 않는다 (Task 3, 5)
2. 비밀번호를 계속 찍어 봄 → 잠기고, 다른 학생은 영향을 받지 않는다 (Task 2)
3. 조작된 메시지(엄청 긴 글, 숫자가 아닌 위치, 모르는 종류) → 무시하고 서버와 다른 아이들은 멀쩡하다 (Task 1, 3)
4. 접속 중에 마을 시간이 끝남 → 멈춘 화면이 아니라 쉬는 시간 안내가 보인다 (Task 3, 5)
5. 비밀번호 칸에 WASD나 방향키를 누름 → 글자 입력과 이동이 섞이지 않는다 (Task 5)

---

### Task 1: 메시지 약속과 방 규칙

**Files:** Create `src/shared/protocol.ts`, `src/shared/room.ts` · Modify `src/shared/constants.ts` · Test `tests/protocol.test.ts`, `tests/room.test.ts`

**Interfaces (Produces):**

```ts
type Look = { hair: number; shirt: number };            // 색 번호
type Person = { id: number; name: string; look: Look; x: number; z: number; heading: number };
type ClientMessage =
  | { t: 'hello'; token: string }
  | { t: 'move'; x: number; z: number; heading: number }
  | { t: 'say'; phrase: number };
type ServerMessage =
  | { t: 'welcome'; you: number; people: Person[]; plots: { index: number; name: string }[] }
  | { t: 'joined'; person: Person } | { t: 'left'; id: number }
  | { t: 'moves'; moves: [id: number, x: number, z: number, heading: number][] }
  | { t: 'said'; id: number; phrase: number }
  | { t: 'fix'; x: number; z: number; heading: number }
  | { t: 'bye'; reason: 'closed' | 'replaced' | 'login' };
const PHRASES: string[];      // 안녕! / 우리 집 구경 올래? / 같이 가자! / 도와줘! / 고마워! / 멋지다! / 👍 / 😊
function parseClientMessage(raw: unknown): ClientMessage | null;   // 256자를 넘으면 null
class Room {
  constructor(solid: Solid);
  join(p: Person, now: number): void;
  leave(id: number): void;
  move(id: number, to: Mover, now: number): 'ok' | 'fix';
  say(id: number, now: number): boolean;                 // 1초에 한 번
  takeMoves(): [number, number, number, number][];       // 지난번 이후 움직인 사람만
  get(id: number): Person | undefined;
  people(): Person[];
}
```

이동 허용: 지난 확인 이후 시간 × `WALK_SPEED` × 1.3 + 0.5칸 이내(쌓이는 시간은 최대 2초), 도착 지점이 막히지 않음.

- [ ] **Step 1: 실패하는 시험**
  - `parseClientMessage`: 올바른 세 종류는 그대로. `'x'.repeat(257)`, `'{'`, `null`, `{t:'move',x:null,z:0,heading:0}`, `{t:'say',phrase:99}`, `{t:'nope'}`는 모두 `null`. `NaN`과 `Infinity`가 들어올 길이 없음을 `1e999`로 시험.
  - `Room`: 0.1초 뒤 0.45칸 이동은 `ok`, 0.1초 뒤 5칸은 `fix`이고 위치 그대로, 강 안쪽(56, 0)은 시간이 충분해도 `fix`, 잘게 나눠 20번 보내도 1초에 6.5칸을 넘지 못함, 두 번 움직여도 `takeMoves()`에는 마지막 위치 한 줄이고 다음 호출은 `[]`, 나간 사람은 `people()`과 `takeMoves()`에 없음, 0.5초 간격의 두 번째 `say`는 `false`.
- [ ] **Step 2:** `npm test` → 두 파일 FAIL
- [ ] **Step 3:** 구현 → `npm test` PASS → 커밋 `feat: add room rules and messages`

### Task 2: 반과 학생 입장

**Files:** Create `src/server/worker.ts`, `src/server/classObject.ts`, `src/server/pin.ts`, `src/server/loginLimit.ts`, `wrangler.jsonc`, `scripts/dev-class.mjs`, `tests/server/start.mjs`, `tests/server/enter.mjs` · Test `tests/pin.test.ts`, `tests/loginLimit.test.ts` · Modify `package.json`, `tsconfig.json`

**Interfaces (Produces):**
- `hashPin(pin: string, salt: Uint8Array): Promise<Uint8Array>` (PBKDF2-SHA256, 100,000회), `samePin(a, b): boolean`(걸리는 시간이 일정)
- `class LoginLimit { fail(now): void; ok(): void; lockedUntil(now): number | null }` — 연속 5번 틀리면 5분 잠금
- HTTP: `GET /api/class/:code` → `{ name, open, students: string[] }`, 없는 반은 404. `POST /api/class/:code/enter {name, pin, look?}` → `{ token }` / 401 `wrong` / 423 `locked` / 403 `closed`
- 개발용 `POST /dev/class {name, students: {name, pin}[], openMinutes}` → `{ code }`. 환경 값 `DEV_TOOLS="1"`일 때만 있고, 이 값은 커밋하지 않는 `.dev.vars`에만 둔다.
- 반 코드는 헷갈리는 글자(0 O 1 I L)를 뺀 대문자·숫자 6자리.
- 토큰은 32바이트 난수이며 해시만 저장한다. 마을이 닫히면 모두 지운다.
- npm script `server`(`wrangler dev --local`), `test:server`. `start.mjs`의 `startServer(): Promise<{ url, stop }>`는 빈 포트와 임시 저장 폴더를 쓴다.

- [ ] **Step 1: 실패하는 시험** — `pin`(같은 번호와 소금은 같은 결과, 소금이 다르면 다른 결과), `loginLimit`(4번은 통과, 5번째에 잠김, 5분 뒤 풀림, 성공하면 횟수가 0), `enter.mjs`:
  - 맞는 비밀번호는 200과 43자 이상 토큰, 틀리면 401
  - 하람이 5번 틀리면 맞는 비밀번호도 423, 도윤은 그대로 200
  - 닫힌 반은 403, 없는 반 코드는 404, 비밀번호가 `12a4`나 5자리면 400
  - 반 두 개를 만들면 한 반의 이름 목록에 다른 반 학생이 없음
  - 응답 어디에도 비밀번호나 해시가 없음
  - `DEV_TOOLS` 없이 띄운 서버에서 `/dev/class`는 404
- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3:** 구현. 학생 번호 0~29가 곧 집터 번호. 31번째 학생이 있는 요청은 400.
- [ ] **Step 4:** `npm test && npm run test:server` PASS → 커밋 `feat: let students enter a class`

### Task 3: 실시간 마을

**Files:** Modify `src/server/classObject.ts` · Create `tests/server/client.mjs`, `tests/server/live.mjs`

**Interfaces:** Consumes Task 1~2 · Produces `GET /api/class/:code/live` WebSocket. 연결 뒤 5초 안에 `hello`를 보내야 한다(토큰을 주소에 넣지 않는다).

- [ ] **Step 1: 실패하는 시험** `live.mjs`
  - 두 명이 들어오면 서로 `welcome`/`joined`로 보고, 한 명이 걸으면 다른 쪽이 0.5초 안에 `moves`를 받는다
  - 움직이지 않는 1초 동안 `moves`가 오지 않고, 계속 움직여도 1초에 11번을 넘지 않는다
  - 10칸 순간 이동을 보내면 `fix`를 받고 다른 쪽에는 전달되지 않는다
  - 같은 학생이 다시 접속하면 먼저 연결은 `bye: replaced`, 다른 쪽에서 본 그 학생은 한 명
  - 연결을 끊었다 5초 안에 같은 토큰으로 돌아오면 마지막 자리에 있다
  - 틀린 토큰과 `hello` 없는 연결은 `bye: login` 뒤 끊긴다
  - 깨진 메시지 50개를 보내도 다른 두 명의 이동은 계속 전달된다
  - 3초 뒤 닫히는 반은 시간이 되면 모두 `bye: closed`를 받고, 그 뒤 입장은 403
  - 30명이 5초 동안 함께 걸을 때 모두가 29명의 이동을 받고 오류가 없다
- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3:** 구현. WebSocket Hibernation API를 쓰고, 연결마다 학생 번호와 위치를 `serializeAttachment`로 남겨 서버가 쉬었다 깨어나도 방을 되살린다. 묶어 보내기는 첫 이동 뒤 0.1초 타이머. 닫는 시간은 alarm. 초당 30개를 넘는 메시지는 버린다. 나갈 때 위치를 저장한다.
- [ ] **Step 4:** `npm run test:server` PASS → 커밋 `feat: share movement in real time`

### Task 4: 다른 아이들 그리기

**Files:** Create `src/client/remotePeople.ts`, `src/client/nameTags.ts`, `src/client/plotSigns.ts` · Modify `src/client/villageScene.ts`, `src/client/character.ts` · Test `tests/remotePeople.test.ts`

**Interfaces:**
- `class RemotePeople { reset(p: Person[]): void; join(p: Person, now): void; leave(id): void; moves(m, now): void; at(now): (Person & { moved: number })[] }` — 0.15초 늦게, 받은 위치 사이를 이어 그린다
- `createVillage(canvas, options: { plots: PlotGrid[]; crowd: boolean })` — 속도 시험은 견본 집과 `crowd: true`, 게임은 빈 집터와 `crowd: false`
- `Village`에 `setPeople(p: (Person & { moved: number })[])`, `setSigns(s: { index: number; name: string }[])`, `showPhrase(id: number, text: string)`, `setLook(look: Look)` 추가

- [ ] **Step 1: 실패하는 시험** — 0.1초 간격의 두 위치 사이 가운데 시각에는 가운데 자리, 소식이 끊기면 마지막 자리에 멈춤(앞질러 가지 않음), 방향이 3.1에서 -3.1로 바뀔 때 짧은 쪽으로 돎, 10칸 넘게 떨어진 위치로는 미끄러지지 않고 바로 이동, `leave` 뒤 `at()`에 없음
- [ ] **Step 2:** FAIL 확인 → **Step 3:** 구현. 이름표와 말풍선은 캔버스 글자 그림을 `Sprite`로, 말풍선은 4초. 25칸보다 먼 이름표는 숨긴다.
- [ ] **Step 4:** `npm test`와 1단계 브라우저 시험이 그대로 PASS → 커밋 `feat: draw classmates with names`

### Task 5: 게임 화면

**Files:** Create `src/client/game.ts`, `src/client/connection.ts`, `src/client/login.ts`, `src/client/phraseBar.ts`, `src/client/game.css`, `speed.html`, `vite.speed.config.ts`, `tests/browser/together.mjs` · Modify `index.html`, `vite.config.ts`, `package.json`, `wrangler.jsonc`, `tests/browser/*.mjs`

- `index.html`은 게임(`dist/game`, 서버가 함께 내보냄), `speed.html`은 1단계 속도 시험(`dist/speed` 파일 하나).
- 입장 화면: 반 코드 → 별명 단추 목록 → 비밀번호와 머리·옷 색 → 마을. 토큰과 반 코드는 `sessionStorage`에만 둔다.
- 문구는 숫자 키 1~8, 화면 아래 단추로도 누른다.
- `class Connection { constructor(url, token, on: { message, state }); send(m: ClientMessage): void; close(): void }` — 끊기면 1, 2, 4, 8초(최대 10초) 간격으로 다시 접속. 이동은 바뀌었을 때만 0.1초마다.

- [ ] **Step 1: 실패하는 브라우저 시험** `together.mjs` (창 두 개)
  - 키보드만으로 하람과 도윤이 들어가고, 서로의 이름이 `__village`에 보인다
  - 하람이 1초 걸으면 도윤 창의 하람 위치가 3칸 이상 바뀐다
  - 하람이 `1`을 누르면 도윤 창에 `안녕!`이 보인다
  - 비밀번호 칸에서 방향키를 눌러도 이동 메시지가 없다
  - 서버를 껐다 켜면 `다시 연결하고 있어요`가 보였다 사라지고 서로 다시 보인다
  - 틀린 비밀번호는 `비밀번호가 맞지 않아요`, 잠기면 `5분 뒤에 다시 해 주세요`, 닫히면 `지금은 마을이 쉬는 시간이에요`, 다른 곳에서 들어오면 `다른 곳에서 접속했어요`
  - 콘솔 오류와 우리 서버 밖 요청 0건
- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3:** 구현하고 두 창의 화면을 찍어 직접 본다.
- [ ] **Step 4:** 모든 시험 PASS → 커밋 `feat: play together in the village`

### Task 6: 직접 해 보기

**Files:** Modify `README.md`, `scripts/dev-class.mjs`

- [ ] **Step 1:** `npm run demo`로 빌드, 서버, 별명 5개짜리 시험 반이 한 번에 준비되고 반 코드와 비밀번호가 출력된다. 서버 시험 하나로 이 명령이 동작함을 확인한다.
- [ ] **Step 2:** README에 게임 소개, 실행 방법, 시험 방법을 한국어로 적는다.
- [ ] **Step 3:** 전체 시험 PASS → 커밋 `docs: explain how to run the village`
- [ ] **Step 4:** 두 아이가 함께 있는 화면을 질문자에게 보낸다. 여러 크롬북에서 해 보려면 인터넷에 올려야 하므로, 주소·요금·공개 범위를 설명하고 허락을 구한다.

## 크롬북 속도 결과가 오면

- 잘 돌아감: 그대로 간다.
- 70% 화면에서만 30장 이상: 게임의 기본 화면 배율을 0.7로 바꾼다(`setScale`).
- 둘 다 느림: 먼 집 단순화와 보이는 거리 조절을 4단계(집 짓기) 전에 따로 한다. 이번 단계의 서버와 접속 코드는 영향을 받지 않는다.
