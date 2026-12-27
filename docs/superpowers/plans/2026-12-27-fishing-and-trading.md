# 낚시와 교환대 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 미끼로 물고기를 잡고, 광장의 교환대에서 색 블록으로 바꿔 내 집에 쓴다.

**Architecture:** 물고기 표와 장소는 `src/shared/fishing.ts`의 순수 코드다. 언제 무는지, 무엇이 잡혔는지는 서버만 정하고 화면은 듣기만 한다. 재료·색 블록·물고기는 `stock` 표의 한 줄에 모아 잡기와 교환이 저장 한 줄로 끝난다.

**Tech Stack:** 4단계 구성 그대로. 새 의존성 없음.

**Spec:** `docs/superpowers/specs/2026-12-24-class-village-design.md` (4장 '낚시'와 '마을', 7장, 8장 5번)

## Global Constraints

- 낚시터에서 미끼 1개를 쓰고 던진다. 찌가 가라앉을 때 키를 누르면 잡고, 놓치면 미끼를 돌려받는다.
- 물고기는 흔함·드묾·아주 드묾 6종. 교환대에서 색 블록 5·10·20개로 바꾼다. 6종 중 2종은 다리 건너(6단계)에서만 잡힌다.
- 낚시 결과와 재료는 서버가 정한다. 무엇이 물었는지는 잡기 전에 보내지 않는다. 요청마다 번호를 붙인다.
- 모든 활동은 키보드만으로 가능하다. 숫자는 `src/shared/constants.ts`에 모은다.
- 이미 인터넷에 있는 반도 그대로 열려야 한다.
- 인터넷에 새 버전을 올리는 일은 이 계획에 없다. 끝난 뒤 따로 묻는다.

정한 것: 물고기는 피라미·붕어(흔함), 메기·은어(드묾), 황금잉어·무지개송어(아주 드묾)이고 은어와 무지개송어는 다리 건너에 산다. 색 블록은 한 종류로 세고, 놓을 때 여섯 색(빨강·노랑·초록·파랑·보라·분홍) 가운데 고른다(받은 블록을 원하는 종류로 쓰는 기본 블록과 같은 규칙). 부수면 색 블록으로 돌려받는다. 너무 일찍 당겨도 놓친 것으로 보고 미끼를 돌려준다. 미끼는 잡은 순간에만 저장에서 줄이므로, 기다리다 연결이 끊겨도 잃지 않는다.

조작: 낚시터와 교환대에서는 `Space`(집터에서는 놓기 그대로), 짓기에서 `C`로 기본·색 블록 바꾸기.

이번에 만들지 않는 것: 다리 건너 낚시터(6단계), 다른 아이의 낚싯줄 보여 주기.

## Review Focus

1. 찌를 기다리다 걷기, `H`, 문제 창, 끊김, 새로고침 → 미끼를 잃지 않고, 다시 던질 수 있다 (Task 2, 4)
2. 조작한 메시지(낚시터 밖, 물기 전에 당기기 반복, 없는 물고기 교환, 한꺼번에 교환 여러 번) → 재료가 늘거나 음수가 되지 않는다 (Task 2)
3. 색 블록을 놓고 부수기, 색이 떨어졌을 때 → 기본 블록과 섞이지 않는다 (Task 2, 4)
4. 인터넷이 느린 아이도 찌를 보고 누르면 잡힌다 (Task 2)
5. Space를 길게 눌러 교환 창을 열어도 저절로 교환되지 않는다 (Task 4)

---

### Task 1: 낚시 규칙

**Files:** Create `src/shared/fishing.ts` · Modify `src/shared/{constants,plotGrid,protocol,village}.ts` · Test `tests/{fishing,protocol,village}.test.ts`

**Interfaces (Produces):**
```ts
FISH: { name; rarity; price; weight; far? }[]            // constants.ts
pickFish(roll: number, far: boolean): number             // roll 0~1
canFish(at: {x,z}): boolean; canTrade(at: {x,z}): boolean
Block.Red=7 … Block.Pink=12; isColor(block): boolean
ClientMessage += { t:'cast'; n } | { t:'hook'; n } | { t:'trade'; n; fish: number | null }   // null은 모두
ServerMessage: stock += colors, fish: number[]
  += { t:'bite'; n } | { t:'fished'; n; fish: number|null; why?: 'bait'|'place'|'early'|'late'|'save' }
   | { t:'traded'; n; colors; why?: 'place'|'none'|'save' }
```
- [ ] 시험: 물고기 비율과 다리 건너 물고기 제외, 장소 안팎, 교환대는 걸어서 못 지나감, 메시지 거르기 → 구현 → 커밋 `feat: fishing rules`

### Task 2: 서버의 낚시와 교환

**Files:** Create `src/server/{stockStore,fishing}.ts` · Modify `src/server/{classObject,quizStore,houseStore}.ts` · Test `tests/server/fish.mjs`

`StockStore`: `prepare()`(빠진 칸 더하기), `read(student)`, `land(student, fish): boolean`, `trade(student, fish | null): number`. `Fishing`: `cast(id, n, on)`, `pull(id, n): boolean | null`, `cancel(id)`.

- [ ] 시험(진짜 서버): 잡기와 미끼 셈; 일찍·늦게; 미끼 없음; 장소 밖; 던진 채 나가기; 교환 한 마리·모두·없는 물고기·여러 번; 색 블록 놓고 부수기; 껐다 켜기; 칸이 없던 4단계 반 → 구현 → 커밋 `feat: fishing and trading on the server`

### Task 3: 낚시터와 교환대 그리기

**Files:** Create `src/client/places.ts` · Modify `src/client/{villageScene,plotMesh}.ts`

`Village += setFloat(float: { state: 'wait' | 'bite' } | null)`, `leap(fish: number)`. 낚시터 나무 발판과 팻말, 광장의 교환대와 낚시터 방향 팻말, 낚싯대·줄·찌, 튀어 오르는 물고기.

- [ ] 구현 → 화면을 눈으로 확인 → 커밋 `feat: draw the fishing spot and trading post`

### Task 4: 조작

**Files:** Create `src/client/{angler,tradePanel}.ts`, `places.css` · Modify `index.html`, `src/client/{builder,game,quizPanel}.ts`, `README.md` · Test `tests/browser/fish.mjs`

- [ ] 시험(브라우저): 키보드만으로 던지고 잡기; 걷기·H·문제 창으로 그만두면 미끼가 돌아옴; 교환 창에서 바꾸고 색 블록 놓기; 길게 누른 Space; 끊겼다 이어짐; 느린 인터넷; 콘솔 오류 없음 → 구현 → 눈으로 확인 → 전체 시험 → 커밋 `feat: fish and trade`
