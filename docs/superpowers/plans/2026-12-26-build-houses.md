# 블록 집 짓기와 저장 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 문제를 풀어 얻은 블록을 내 집터에 하나씩 놓고 부수며 집을 짓고, 다른 아이들은 그 모습을 바로 보고 들어가 구경한다.

**Architecture:** 놓을 자리 고르기와 걷기 규칙은 `src/shared`의 순수 코드다. 서버는 집터마다 칸 전체를 짧은 글 한 줄로 저장하고, 재료와 함께 한 번에 바꾼다. 화면은 누르는 즉시 먼저 보여 주고, 서버가 거절하면 그 칸만 되돌린다.

**Tech Stack:** 3단계 구성 그대로. 새 의존성 없음.

**Spec:** `docs/superpowers/specs/2026-12-24-class-village-design.md` (4장 '집 짓기'와 '마을', 7장, 8장 4번)

## Global Constraints

- 집터는 12 × 12 × 높이 10칸. 내 집터에서만 놓고 부순다. 어느 집터인지는 서버가 학생 번호로 정하고 기기에서 받지 않는다.
- 놓으면 블록 1개를 쓰고, 부수면 1개를 전부 돌려받는다. 나무·돌·흙·유리·문·창문 가운데 원하는 종류로 쓴다. 중력은 없다.
- 놓일 자리가 반짝이고, 누른 채 걸으면 이어 놓는다. 높낮이는 전용 키로 고른다. 모든 활동은 키보드만으로 가능하다.
- 갇히면 키 하나로 집터 앞으로 나온다.
- 블록과 재료는 바뀔 때마다 저장한다. 이미 인터넷에 있는 반도 그대로 열려야 한다.
- 무료 한도: 블록 하나에 저장 두 줄까지.
- 인터넷에 새 버전을 올리는 일은 이 계획에 없다. 끝난 뒤 따로 묻는다.

정한 것: 문 블록은 지나갈 수 있다(그래야 방에 드나들며 구경한다). `H`는 갇혔을 때만이 아니라 언제든 내 집터 앞으로 간다(처음 온 아이가 집터를 찾아 헤매지 않게). 캐릭터는 블록 위로 올라가지 않는다. 카메라는 고른 높이를 따라 올라간다.

조작: `Space` 놓기, `X` 부수기, `Q`/`E` 블록 바꾸기, `R`/`F` 높이 올리기/내리기, `H` 우리 집.

이번에 만들지 않는 것: 특별한 색 블록(5단계), 집터 되돌리기와 잠그기(7단계).

## Review Focus

1. 블록이 1개 남았는데 빠르게 여러 번 놓음, 끊겼다 이어짐 → 재료가 음수가 되거나 블록이 늘지 않고, 화면이 서버와 같아진다 (Task 2, 4)
2. 친구가 서 있는 자리에 놓음, 나간 자리에 벽이 생긴 뒤 다시 들어옴 → 아무도 블록 속에 끼어 움직이지 못하게 되지 않는다 (Task 1, 2)
3. 사방을 막아 갇힘 → `H`로 나온다. 화면 카메라가 벽 속으로 들어가지 않는다 (Task 3, 4)
4. 조작한 메시지(남의 집터, 집터 밖, 없는 블록, 먼 곳) → 아무것도 바뀌지 않는다 (Task 2)
5. 문제 창이나 비밀번호 칸에서 Space, X, H를 누름 → 블록이 놓이거나 이동하지 않는다 (Task 4)

---

### Task 1: 집 짓기 규칙

**Files:** Create `src/shared/build.ts` · Modify `src/shared/{plotGrid,village,movement,protocol,constants}.ts` · Test `tests/{build,plotGrid,village,movement,protocol}.test.ts`

**Interfaces (Produces):**
```ts
PlotGrid.encode(): string; PlotGrid.load(text: string): void     // 이어진 같은 칸을 묶은 짧은 글, 빈 집은 ''
plotFront(i): Mover                                             // 집터 앞, 집터를 바라봄, 바로 첫 블록을 놓을 수 있는 자리
overlaps(m: {x,z}, plot, cell: {x,z}): boolean                  // 몸(반지름 0.3)이 그 칸에 걸치는지
targetCell(m: Mover, plot: number): { x, z } | null              // 바라보는 쪽에서 몸에 걸치지 않는 첫 칸
ClientMessage += { t:'build'; n; x; y; z; block } | { t:'home' }  // block 0은 부수기
ServerMessage: welcome += houses: string[]; stock += n?: number;
  += { t:'built'; cells: [plot,x,y,z,block][] } | { t:'refused'; x; y; z; block; reason: 'stock'|'person'|'other' }
```
- [ ] 시험: 저장 글이 되돌아옴·빈 집은 `''`·망가진 글은 빈 칸; 문은 지나가고 카메라에는 막힘; 집터 30개 모두 `plotFront`에서 막히지 않고 `targetCell`이 있음; 어느 방향·자리에서도 고른 칸이 몸에 걸치지 않음; 이미 블록에 걸쳐 있으면 빠져나올 수 있음; 메시지 거르기
- [ ] 실패 확인 → 구현 → 통과 → 커밋 `feat: house building rules`

### Task 2: 서버의 집

**Files:** Create `src/server/houseStore.ts` · Modify `src/server/classObject.ts`, `src/shared/room.ts` · Test `tests/server/build.mjs`, `tests/room.test.ts`

`new HouseStore(sql)`: `prepare()`, `plots: PlotGrid[]`, `build(student, cell, block): 'ok' | 'stock' | 'other'`. `Room.put(id, at)`은 거리 확인 없이 옮긴다. 놓는 칸이 1·2층이고 다른 사람이 걸쳐 있으면 `person`(문은 괜찮음). 캐릭터와 4칸보다 멀면 `other`. 바뀐 칸은 움직임과 함께 0.1초마다 묶어 모두에게 보낸다(본인 집터는 본인이 무시). 들어올 때 저장된 자리가 막혔으면 집터 앞에서 시작한다.

- [ ] 시험(진짜 서버): 놓기·부수기와 재료; 다른 아이에게 전해짐; 한꺼번에 60개를 보내도 가진 만큼만; 찬 칸에 또 놓기·빈 칸 부수기는 재료 그대로; 조작 메시지; 친구가 서 있는 자리; `home`; 막힌 자리에서 다시 들어오기; 서버를 껐다 켜도 그대로; 집 표가 없는 옛 반
- [ ] 실패 확인 → 구현 → 통과 → 커밋 `feat: save houses`

### Task 3: 바뀌는 집 그리기

**Files:** Modify `src/client/{villageScene,plotMesh,followCamera}.ts` · Test `tests/{plotMesh,followCamera}.test.ts`

`Village += setHouses(houses: string[])`, `setBlock(plot, x, y, z, block)`, `house(plot): PlotGrid`, `setTarget(target: { x, y, z, block } | null)`. 바뀐 집은 한 프레임에 두 채까지만 다시 만든다. 창문에는 창틀, 문에는 문판과 손잡이를 그린다. 카메라는 `lift`만큼 부드럽게 올라간다.

- [ ] 시험: 문·창문의 덧그림이 보이는 옆면에만 생김, 올라간 카메라도 블록 속에 들어가지 않음, 속도 시험의 삼각형 수가 1단계 한도 안 → 구현 → 커밋 `feat: draw houses as they change`

### Task 4: 짓기 조작

**Files:** Create `src/client/{builder,notice}.ts`, `build.css` · Modify `index.html`, `src/client/game.ts`, `README.md` · Test `tests/browser/build.mjs`

집터 가까이 가면 짓기 막대가 보인다. 재료가 없으면 `블록이 없어요. P 키로 문제를 풀면 받을 수 있어요`, 사람이 있으면 `친구가 서 있어서 놓을 수 없어요`.

- [ ] 시험(브라우저 두 개): 키보드만으로 `H`→`Space`→친구 화면에 보임→`X`; 누른 채 뒤로 걸어 줄 놓기; 높이와 종류; 재료 없음 안내; 갇혔다 `H`; 문제 창에서 새지 않음; 새로고침과 서버 재시작 뒤 같은 집; 콘솔 오류 없음
- [ ] 실패 확인 → 구현 → 화면을 눈으로 확인 → 전체 시험 → 커밋 `feat: build houses with blocks`
