# 귀여운 캐릭터 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 상자 캐릭터를 둥근 캐릭터로 바꾸고, 머리 모양 6가지와 옷 4가지를 미리 보며 고르게 한다.

**Architecture:** 모습은 번호 네 개(`Look`)로 저장하고 보낸다. 몸은 코드로 만든 조각들이며, 조각 하나가 InstancedMesh 하나다. 매 프레임 화면에 보이는 사람만 채워 그린다. 미리보기는 같은 `Characters`를 작은 화면에 하나만 그린다.

**Tech Stack:** TypeScript, three 0.188, Durable Objects SQLite, vitest, Playwright

**Spec:** docs/superpowers/specs/2026-12-31-cute-characters-design.md

## Global Constraints

- 캐릭터 한 명은 삼각형 3,000개 이하, 30명은 90,000개 이하. 캐릭터를 그리는 횟수는 40번 이하.
- 머리색 4가지, 옷 색 7가지, 바지 색은 지금 그대로. 그림 파일은 내려받지 않는다.
- 키보드만으로 모두 고를 수 있다. 움직임 줄이기를 켜면 튀기, 숨쉬기, 깜빡임이 없다.
- 이미 있는 반의 색, 집, 재료, 물고기는 그대로다.

## Review Focus

- 전에 열어 둔 화면이 색 두 가지만 보낸다 → 색만 바뀐다 (작업 1)
- 예전 반을 두 번 껐다 켠다 → 고른 머리 모양이 다시 바뀌지 않는다 (작업 1)
- 한 가지만 고르고 들어간다 → 나머지는 지난번 그대로 (작업 1, 3)
- 낮은 화면(640×400)에서 고른다 → 들어가기 단추까지 닿는다 (작업 3)
- 다른 별명으로 돌아가 다시 고른다 → 앞 아이가 고른 것이 남지 않는다 (작업 3)

### Task 1: 모습 번호와 저장

**Files:** `src/shared/looks.ts`, `src/shared/protocol.ts`, `src/server/{checks,classObject,roster}.ts`; tests `tests/looks.test.ts`, `tests/server/enter.mjs`, `tests/server/bridge.mjs`

**Produces:** `Look = { style; hair; outfit; shirt }` (모두 number), `isLookChoice(v): v is Partial<Look>`, `startLook(id): Look`, `STYLE_NAMES`, `OUTFIT_NAMES`

- [x] 시험: 일부만 고른 것은 통과, 없는 번호·소수·모르는 모양은 거절, `startLook` 30명에 모든 모양이 나온다
- [x] 서버 시험: 한 가지만 보내면 그것만 바뀐다. `style`, `outfit` 칸이 없는 예전 반을 켜면 칸이 생기고, 색은 그대로이며, 다시 켜도 고른 모양이 남는다
- [x] 실패 확인 → 구현 → 통과 확인 → 커밋

### Task 2: 둥근 몸과 움직임

**Files:** create `src/client/characterShapes.ts`; rewrite `src/client/character.ts`; modify `src/client/villageScene.ts`; test `tests/character.test.ts`

**Produces:** `PIECES`, `piecesOf(look): Piece[]`, `FAR_PIECES`, `trianglesOf(look, pieces?): number`, `SLOTS`, `Characters.setLook/hide/hideBody/place/commit(dt, calm, camera?)`

- [x] 시험: 모든 모양과 옷 조합이 3,000개 이하, 조각 종류+그림자가 40 이하, 머리 모양마다 뒤에서 본 윤곽이 다르다, 화면 밖과 숨긴 사람은 그리지 않는다, `calm`이면 서 있는 동안 아무것도 움직이지 않는다
- [x] 실패 확인 → 구현 → 통과 확인 → 그림으로 앞뒤 확인 → 커밋

### Task 3: 고르는 화면

**Files:** create `src/client/lookPicker.ts`, `src/client/look.css`; modify `src/client/login.ts`, `index.html`; test `tests/browser/together.mjs`

**Produces:** `LookPicker { start(): void; chosen(): Partial<Look> | undefined }`

- [x] 브라우저 시험: 키보드로 네 줄을 고르면 친구 화면에 같은 모습이 보인다, 하나만 고르면 그것만 보낸다, 미리보기가 바뀌고 돌아간다, 640×400에서 들어가기 단추가 눌린다, 다른 별명으로 가면 비워진다
- [x] 실패 확인 → 구현 → 통과 확인 → 화면 확인 → 커밋

### Task 4: 전체 확인

- [x] `npm run build`, 단위·서버·브라우저 시험, 30명 화면의 삼각형과 그리는 횟수를 전과 비교, README 고치기, 커밋
