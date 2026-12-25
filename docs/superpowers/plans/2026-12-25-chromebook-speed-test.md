# 크롬북 속도 시험 마을 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 집 30채와 캐릭터 30명이 있는 3D 마을을 실제 크롬북에서 열어, 설계한 크기로 게임을 만들어도 되는지 숫자로 확인한다.

**Architecture:** 블록·배치·이동·측정 규칙은 화면과 분리된 순수 TypeScript로 만들고 자동 시험한다. Three.js 화면이 그 규칙을 불러 그린다. 서버 없이 HTML 파일 하나로 묶어 크롬북에서 바로 연다. 규칙 코드와 그리기 코드는 다음 단계에서 계속 쓴다.

**Tech Stack:** TypeScript, Three.js, Vite, vite-plugin-singlefile, Vitest, Playwright(이미 설치된 것 사용)

**Spec:** `docs/superpowers/specs/2026-12-24-class-village-design.md`

## 전체 순서에서 이 계획의 위치

설계 8장의 단계마다 계획을 하나씩 만든다. 속도 시험 결과에 따라 집터 크기와 그래픽이 바뀔 수 있으므로 다음 계획은 결과를 보고 쓴다.

1. **속도 시험 (이 계획)**
2. 함께 접속하기와 이동 → 3. 문제와 재료 → 4. 집 짓기와 저장 → 5. 낚시와 교환대 → 6. 함께 짓는 다리 → 7. 선생님·운영자 화면 → 8. 여러 반 동시 접속 시험

이번에 만들지 않는 것: 서버, 로그인, 문제, 블록 놓기, 낚시. 인터넷 배포도 하지 않는다.

## Global Constraints

- 집터는 가로 12 × 세로 12 × 높이 10칸, 한 반 최대 30명.
- 목표: 초당 30장 이상, 첫 화면 10초 이내.
- 이동은 방향키 또는 WASD, 시점은 자동으로 따라온다. 모든 활동은 키보드만으로 가능.
- 캐릭터끼리는 서로 통과한다. 그림자는 단순한 원형.
- 집은 집터마다 하나로 합쳐 보이는 면만 그린다.
- 화면 문구는 모두 한국어. 실행 중 외부 인터넷 요청 0건.
- 좌표: 1칸 = 1, y가 위. 저장소 루트는 `/home/user`. 패키지는 설치 시점의 안정판을 쓰고 lock 파일로 고정한다.

## Review Focus

1. 한글 입력 상태에서 WASD를 누름 → 똑같이 움직여야 한다 (Task 4)
2. 키를 누른 채 다른 창으로 감 → 돌아왔을 때 혼자 걷지 않아야 한다 (Task 4)
3. 화면이 잠깐 멈춰 한 프레임이 길어짐 → 벽을 뚫고 지나가지 않아야 한다 (Task 3)
4. 측정 중 탭을 가림 → 엉터리 결과 대신 다시 측정하라고 안내해야 한다 (Task 5)
5. 3D(WebGL)를 쓸 수 없는 기기 → 빈 화면 대신 이유를 알려야 한다 (Task 6)

---

### Task 1: 프로젝트 준비와 블록 집터

**Files:** Create `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`, `src/shared/constants.ts`, `src/shared/plotGrid.ts`, `src/shared/sampleHouse.ts` · Test `tests/plotGrid.test.ts`

**Interfaces (Produces):**
- `constants.ts`: `PLOT_W=12`, `PLOT_D=12`, `PLOT_H=10`, `MAX_STUDENTS=30`, `WALK_SPEED=4.5`
- `enum Block { Empty=0, Wood=1, Stone=2, Dirt=3, Glass=4, Door=5, Window=6 }`
- `class PlotGrid { get(x,y,z): Block; set(x,y,z,b: Block): boolean; count(): number }` — 범위 밖 `get`은 `Empty`, 범위 밖 `set`은 `false`. 내부는 `Uint8Array(1440)`.
- `sampleHouse(seed: number): PlotGrid`

- [ ] **Step 1:** `/home/user`에서 `git init`, 패키지 설치. scripts: `dev`, `build`(`tsc --noEmit && vite build`), `test`(`vitest run`). `.gitignore`: `node_modules`, `dist`, `test-results`, 점으로 시작하는 홈 폴더 설정 파일(`.gitignore` 제외). 설계와 계획 문서를 첫 커밋에 넣는다.
- [ ] **Step 2: 실패하는 시험**

```ts
test('범위 안에 놓고 읽는다', () => {
  const g = new PlotGrid();
  expect(g.set(11, 9, 11, Block.Stone)).toBe(true);
  expect(g.get(11, 9, 11)).toBe(Block.Stone);
  expect(g.count()).toBe(1);
});
test('집터 밖에는 놓을 수 없다', () => {
  const g = new PlotGrid();
  for (const [x, y, z] of [[-1,0,0],[12,0,0],[0,10,0],[0,0,12]]) {
    expect(g.set(x, y, z, Block.Wood)).toBe(false);
    expect(g.get(x, y, z)).toBe(Block.Empty);
  }
  expect(g.count()).toBe(0);
});
test('견본 집은 충분히 크고 매번 같다', () => {
  for (let s = 0; s < 30; s++) {
    expect(sampleHouse(s).count()).toBeGreaterThanOrEqual(500);
    expect(sampleHouse(s)).toEqual(sampleHouse(s));
  }
  expect(sampleHouse(1)).not.toEqual(sampleHouse(2));
});
```

- [ ] **Step 3:** `npm test` → 모듈이 없어 FAIL
- [ ] **Step 4:** 구현. 견본 집은 바닥·벽·층 바닥·계단식 지붕·문·창문이 있고 seed로 재료와 층수가 달라진다. 걸어서 드나들 수 있게 문 자리는 높이 2칸을 비운다.
- [ ] **Step 5:** `npm test` → PASS, 커밋 `feat: add plot grid and sample houses`

### Task 2: 보이는 면만 모으기

**Files:** Create `src/client/plotMesh.ts` · Test `tests/plotMesh.test.ts`

**Interfaces:** Consumes `PlotGrid`, `Block` · Produces `buildPlotMesh(g: PlotGrid): { positions: Float32Array; normals: Float32Array; colors: Float32Array; indices: Uint32Array }`, `BLOCK_COLORS: Record<Block, number>`

- [ ] **Step 1: 실패하는 시험** — `faces(m) = m.indices.length / 6`

```ts
expect(faces(buildPlotMesh(new PlotGrid()))).toBe(0);
expect(faces(buildPlotMesh(filled([[0,0,0]])))).toBe(6);
expect(faces(buildPlotMesh(filled([[0,0,0],[1,0,0]])))).toBe(10);
expect(faces(buildPlotMesh(full()))).toBe(768);   // 2×(12×12 + 12×10 + 12×10)
```

모든 면의 삼각형 방향이 `normals`와 같은 쪽인지(외적과 법선의 내적 > 0)도 시험한다.
- [ ] **Step 2:** `npx vitest run tests/plotMesh.test.ts` → FAIL
- [ ] **Step 3:** 구현. 이웃 칸이 `Empty`일 때만 면을 추가하고 면마다 꼭짓점 4개. 이번 단계에서 유리와 창문은 불투명한 하늘색.
- [ ] **Step 4:** PASS 확인, 커밋 `feat: build plot meshes from visible faces`

### Task 3: 마을 배치와 걷기

**Files:** Create `src/shared/village.ts`, `src/shared/movement.ts` · Test `tests/village.test.ts`, `tests/movement.test.ts`

**Interfaces:**
- Consumes `PlotGrid`, 상수
- Produces `plotOrigin(i: number): {x: number; z: number}`, `RIVER = {minX: 52, maxX: 60}`, `WORLD = {minX: -52, maxX: 76, minZ: -52, maxZ: 52}`, `SPAWN = {x: 0, z: 0}`, `makeSolid(plots: PlotGrid[]): (x: number, z: number) => boolean`
- Produces `type Mover = {x: number; z: number; heading: number}`, `type MoveInput = {forward: number; turn: number}`(각 -1~1), `stepMover(m: Mover, input: MoveInput, dt: number, solid: (x,z)=>boolean): Mover`

배치: 간격 16의 6×6 칸(`cx`, `cz` = 0~5)에서 가운데 2×2 칸은 광장. 행 순서로 앞의 30칸을 쓴다. `origin = (cx*16 - 46, cz*16 - 46)`.

- [ ] **Step 1: 실패하는 시험**

```ts
test('집터 30개가 서로, 그리고 광장과 겹치지 않는다', () => {
  const o = Array.from({ length: 30 }, (_, i) => plotOrigin(i));
  for (let a = 0; a < 30; a++) {
    for (let b = a + 1; b < 30; b++)
      expect(Math.abs(o[a].x - o[b].x) >= 16 || Math.abs(o[a].z - o[b].z) >= 16).toBe(true);
    expect(o[a].x >= 16 || o[a].x + 12 <= -16 || o[a].z >= 16 || o[a].z + 12 <= -16).toBe(true);
    expect(o[a].x + 12).toBeLessThan(RIVER.minX);
  }
});
test('1초에 4.5칸 걷는다', () => {
  let m = { x: 0, z: 0, heading: 0 };
  for (let i = 0; i < 60; i++) m = stepMover(m, { forward: 1, turn: 0 }, 1 / 60, () => false);
  expect(Math.hypot(m.x, m.z)).toBeCloseTo(4.5, 1);
});
test('프레임이 길어져도 벽을 뚫지 않는다', () => {
  const wall = (_x: number, z: number) => z <= -2 && z > -3;
  const m = stepMover({ x: 0, z: 0, heading: 0 }, { forward: 1, turn: 0 }, 5, wall);
  expect(m.z).toBeGreaterThan(-2);
});
test('벽에 비스듬히 부딪히면 벽을 따라 미끄러진다', () => {
  let m = { x: 0, z: -1.5, heading: Math.PI / 4 };
  for (let i = 0; i < 60; i++) m = stepMover(m, { forward: 1, turn: 0 }, 1 / 60, (_x, z) => z <= -2);
  expect(Math.abs(m.x)).toBeGreaterThan(2);
  expect(m.z).toBeGreaterThan(-2);
});
```

`makeSolid` 시험: 블록이 y=0 또는 1에 있으면 `true`, y=2에만 있으면 `false`, 강과 `WORLD` 밖은 `true`, `SPAWN`은 `false`.
- [ ] **Step 2:** 두 파일 시험 → FAIL
- [ ] **Step 3:** 구현. `heading=0`은 -z 방향, 회전 속도는 초당 2.5라디안, 캐릭터 반지름 0.3. `dt`는 최대 0.1초로 자르고, 0.2칸 이하로 나눠 x와 z를 따로 이동한다.
- [ ] **Step 4:** PASS 확인, 커밋 `feat: add village layout and walking`

### Task 4: 키보드

**Files:** Create `src/client/keyboard.ts` · Test `tests/keyboard.test.ts`

**Interfaces:** Consumes `MoveInput` · Produces `class Keyboard { constructor(target: EventTarget); read(): MoveInput; dispose(): void }`

- [ ] **Step 1: 실패하는 시험** — `ev(type, code, key)`는 `code`와 `key`를 가진 `Event`

```ts
test('한글 입력 상태에서도 W로 걷는다', () => {
  t.dispatchEvent(ev('keydown', 'KeyW', 'ㅈ'));
  expect(kb.read()).toEqual({ forward: 1, turn: 0 });
});
test('창을 벗어나면 멈춘다', () => {
  t.dispatchEvent(ev('keydown', 'ArrowUp', 'ArrowUp'));
  t.dispatchEvent(new Event('blur'));
  expect(kb.read()).toEqual({ forward: 0, turn: 0 });
});
```

위·아래를 함께 누르면 `forward: 0`, 왼쪽은 `turn: -1`, 방향키는 `defaultPrevented`가 `true`인 것도 시험한다.
- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3:** 구현. `event.key`가 아니라 `event.code`를 쓴다.
- [ ] **Step 4:** PASS 확인, 커밋 `feat: add keyboard controls`

### Task 5: 속도 측정과 판정

**Files:** Create `src/client/speedMeter.ts` · Test `tests/speedMeter.test.ts`

**Interfaces:** Produces `class SpeedMeter { frame(ms: number): void; hidden(): void; result(): SpeedResult }`, `type SpeedResult = { valid: boolean; averageFps: number; slowFps: number }`, `type Verdict = 'good' | 'adjust' | 'retry'`, `verdict(r: SpeedResult, loadMs: number): Verdict`

`frame`은 직전 프레임과의 간격(ms)을 받는다. `slowFps`는 가장 느린 5% 프레임의 평균 간격으로 계산한다.

- [ ] **Step 1: 실패하는 시험**

```ts
expect(run(Array(300).fill(20))).toEqual({ valid: true, averageFps: 50, slowFps: 50 });
const mixed = run([...Array(95).fill(20), ...Array(5).fill(100)]);
expect(mixed.slowFps).toBeCloseTo(10);
expect(mixed.averageFps).toBeCloseTo(41.7, 1);
expect(verdict({ valid: true, averageFps: 30, slowFps: 20 }, 10000)).toBe('good');
expect(verdict({ valid: true, averageFps: 28.9, slowFps: 20 }, 3000)).toBe('adjust');
expect(verdict({ valid: true, averageFps: 60, slowFps: 50 }, 10001)).toBe('adjust');
expect(verdict({ valid: false, averageFps: 60, slowFps: 60 }, 3000)).toBe('retry');
```

`hidden()`을 부르거나 프레임이 60개 미만이면 `valid`는 `false`인 것도 시험한다.
- [ ] **Step 2:** FAIL 확인 → **Step 3:** 구현 → **Step 4:** PASS 확인, 커밋 `feat: add speed meter`

### Task 6: 3D 마을 화면

**Files:** Create `src/client/villageScene.ts`, `src/client/character.ts`, `src/client/followCamera.ts`, `src/client/main.ts`, `tests/browser/village.mjs` · Modify `index.html`

**Interfaces:**
- Consumes Task 1~4의 모든 Produces
- Produces `createVillage(canvas: HTMLCanvasElement): Village`, `Village = { update(dt: number, input: MoveInput): void; render(): void; setScale(s: number): void; resize(): void; player: Mover; stats(): { drawCalls: number; triangles: number } }`
- 시험용으로 `window.__village: Village`를 둔다.

- [ ] **Step 1: 실패하는 브라우저 시험** `node tests/browser/village.mjs` (빌드 결과를 열어 검사)
  - 콘솔 오류 0건, 외부 요청 0건
  - `ArrowUp`을 1초 누르면 `player` 위치가 3칸 이상 바뀐다
  - `stats().drawCalls`가 200 이하
  - 창 크기를 1366×768에서 1000×600으로 바꾸면 캔버스 크기가 따라 바뀐다
  - `getContext`가 `null`을 돌려주게 만든 페이지에서는 "이 기기에서는 3D 화면을 열 수 없어요"가 보인다
- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3:** 구현
  - 화면 느낌은 화면 비교 3번 그림: 잔디 `#8ccf6b`, 길 `#ecd9a4`, 물 `#4db3dc`, 하늘 `#a9dcf5`, 각진 나무, 블록 모양 캐릭터.
  - 광장, 집 30채(`sampleHouse(i)`), 강, 짓다 만 다리, 나무 80그루. 나무와 캐릭터 부위는 `InstancedMesh`.
  - 내 캐릭터 1명과 정해진 길을 도는 캐릭터 29명. 발밑은 원형 그림자.
  - 카메라는 캐릭터 뒤 5칸, 위 3칸에서 부드럽게 따라가고, 집에 가리면 `makeSolid`로 확인해 캐릭터 쪽으로 당긴다.
  - 화면 배율 상한은 1. 실시간 그림자는 쓰지 않는다.
- [ ] **Step 4:** 시험 PASS. 1366×768 화면을 찍어 직접 보고, 겹치거나 뚫려 보이는 곳을 고친다.
- [ ] **Step 5:** 커밋 `feat: render the village`

### Task 7: 시험 화면과 전달

**Files:** Create `src/client/speedTest.ts`, `src/client/speedTest.css`, `tests/browser/speedTest.mjs` · Modify `src/client/main.ts`, `index.html`, `vite.config.ts`

**Interfaces:** Consumes `Village`, `SpeedMeter`, `verdict` · Produces `dist/index.html` 파일 하나

화면 흐름: `속도 시험 시작` / `자유롭게 걷기` → 자동으로 마을을 도는 20초 측정을 화면 크기 100%와 70%로 두 번 → 결과.

- [ ] **Step 1: 실패하는 브라우저 시험** — 주소 끝에 `#fast`를 붙이면 측정이 2초로 줄어든다
  - `dist`에 `index.html` 하나만 있고 크기가 5MB 이하
  - `file://`로 열어도 시작 버튼이 보이고, Enter만으로 시작해 결과까지 간다
  - 결과에 `첫 화면`, `100% 화면`, `70% 화면`, 화면 크기, 판정 문구가 보인다
  - 측정 중 `visibilitychange`로 숨김 상태를 만들면 "다시 측정해 주세요"가 보인다
- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3:** 구현. 판정은 100% 결과 기준이며 문구는 정확히 다음과 같다.
  - good: `이 크롬북에서 잘 돌아가요!`
  - adjust: `조금 더 가볍게 만들어야 해요.`
  - retry: `측정 중에 화면이 가려졌어요. 다시 측정해 주세요.`

  결과 아래에 `이 화면을 사진으로 찍어 보내 주세요.`를 보여 준다. 결과는 어디에도 전송하지 않는다.
- [ ] **Step 4:** `npm test && npm run build && node tests/browser/village.mjs && node tests/browser/speedTest.mjs` → 모두 PASS, 커밋 `feat: add chromebook speed test`
- [ ] **Step 5:** `dist/index.html`을 질문자에게 전달하고, 크롬북에서 여는 방법을 안내한다. 이 컨테이너의 속도는 크롬북 속도가 아니므로 성능 결과로 보고하지 않는다.

## 결과에 따른 다음 결정

- **good:** 설계한 크기 그대로 2단계 계획을 쓴다.
- **adjust이고 70%에서 30 이상:** 기본 화면 크기를 70%로 정하고 2단계로 간다.
- **둘 다 30 미만:** 먼 집을 단순한 상자로 바꾸고, 보이는 거리를 줄인 뒤 다시 시험한다. 그래도 부족하면 집터 크기를 줄일지 질문자에게 묻는다.
