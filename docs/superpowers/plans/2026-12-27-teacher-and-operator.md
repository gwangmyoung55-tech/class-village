# 선생님 화면과 운영자 화면 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 선생님이 초대 코드로 가입해 반을 만들고, 마을을 여닫고, 학생·문제·집터를 돌보고, 결과를 본다. 운영자는 초대 코드와 선생님 계정을 돌본다.

**Architecture:** 계정, 초대 코드, 로그인, '반 코드 → 반' 표는 새 Durable Object `StaffObject` 하나에 둔다. 반의 내용은 지금처럼 반마다의 `ClassObject`에 있고, Worker가 선생님 요청마다 `StaffObject`에 주인인지 물은 뒤 반에 명령을 넘긴다. 화면은 게임과 따로 묶은 일반 웹 화면(`/teacher`, `/operator`)이다.

**Tech Stack:** 6단계 구성 그대로. 새 의존성 없음.

**Spec:** `docs/superpowers/specs/2026-12-24-class-village-design.md` (3장, 5장, 7장, 8장 7번)

## Global Constraints

- 선생님 가입은 운영자가 준 초대 코드로만 한다. 이메일을 받지 않는다. 비밀번호를 잊으면 운영자가 다시 정해 준다.
- 운영자 화면은 초대 코드 만들기, 선생님 비밀번호 재설정, 계정 정지만 있다.
- 모든 선생님 요청은 그 반의 주인인지 서버가 확인한다. 다른 반의 학생·기록은 볼 수 없다.
- 반 코드는 새로 바꿀 수 있고, 반을 지우면 자료도 모두 지워진다. 한 반은 최대 30명이고 선생님 한 명이 여러 반을 만든다.
- 시간을 정해 연다. 5분 전과 1분 전에 알리고, 시간이 되면 저장한 뒤 닫는다. 연장과 즉시 닫기가 된다.
- 문제·정답·힌트 입력, 수정, 삭제. "선생님 문제만 / 섞어서 / 기본 문제만" 선택.
- 별명 등록, 비밀번호 재설정, 내보내기. 실명, 이메일, 생년월일은 받지 않는다.
- 집터를 마을을 열었을 때의 상태로 되돌리거나 잠근다.
- 학생별 푼 문제 수와 자주 틀린 문제는 선생님만 본다. 순위는 없다.
- 이미 인터넷에 있는 반도 그대로 열려야 한다.
- 인터넷에 새 버전을 올리는 일은 이 계획에 없다. 끝난 뒤 따로 묻는다.

정한 것:
- 운영자 비밀번호는 서버의 비밀 값 `OPERATOR_PASSWORD`이며 `npm run operator`가 새로 뽑아 넣는다. 없으면 운영자 화면에 들어갈 수 없고, 바꾸면 앞선 로그인은 끊긴다.
- 로그인은 12시간, 브라우저 탭을 닫으면 끝난다. 쿠키 대신 요청 머리글로 보낸다.
- 초대 코드는 한 번만 쓰고 14일 뒤 못 쓴다.
- 새로 만드는 반은 코드와 상관없는 번호로 저장해 코드를 바꿔도 자료가 옮겨 다니지 않는다. 표에 없는 코드는 전처럼 코드로 반을 찾는다(전에 만든 시험 반).
- 닫힌 마을을 다시 열 때마다 `opening`이 1 커져 다리에 또 보탤 수 있다. 연장은 올리지 않는다.
- 비밀번호는 서버가 뽑고 한 번만 보여 준다. 새로 정하면 그 아이의 접속은 끊긴다.
- 집터를 되돌리면 그동안 쓴 블록은 돌려주고 그동안 부순 블록은 거둔다. 모자라면 0까지만 줄인다.
- 내보내기는 반에서 빼는 것이며 그 아이의 집과 기록이 지워진다.
- 기본 문제는 선생님 화면에서 종류마다 하나씩 훑어볼 수 있다.
- 선생님은 집을 그림으로 본다. 선생님이 마을에 들어가는 기능은 만들지 않는다.

## Review Focus

1. 다른 선생님의 반 코드로 보낸 명령, 로그인 없이·정지된 뒤 보낸 명령 → 아무것도 보이거나 바뀌지 않는다 (Task 1, 2)
2. 아이들이 접속해 있는 동안 학생을 내보내거나 집터를 되돌림 → 그 아이와 친구들의 화면이 서버와 같아지고 아무도 갇히지 않는다 (Task 2, 3)
3. 반 코드를 바꾸거나 반을 지운 뒤 옛 코드로 들어옴 → 들어올 수 없다 (Task 1)
4. 아이가 선생님 아이디로 일부러 비밀번호를 틀림 → 선생님이 쓰던 기기에서는 잠기지 않는다 (Task 1)
5. 별명·문제에 넣은 특별한 글자(`<b>`)나 채점되지 않는 정답 → 글자 그대로 보이고, 틀린 정답은 저장되지 않는다 (Task 2, 4)

---

### Task 1: 계정과 반 표

**Files:** Create `src/server/{staffObject,staffApi,passwordGate,secret,checks}.ts`, `src/shared/staff.ts` · Modify `src/server/{worker,classObject}.ts`, `wrangler.jsonc` · Test `tests/server/staff.mjs`

- [x] 시험(진짜 서버): 초대 코드 가입, 한 번만; 로그인과 잠금; 운영자; 정지와 재설정; 남의 반; 코드 바꾸기; 반 지우기 → 구현 → 커밋

### Task 2: 반을 돌보는 명령

**Files:** Create `src/server/roster.ts` · Modify `src/server/{classObject,houseStore,quizStore,bridgeStore}.ts` · Test `tests/server/teach.mjs`

**Interfaces:** `ClassObject.view(): ClassView | null`, `command(c: ClassCommand): Promise<CommandDone>`, `results(all: boolean): Results`.

- [x] 시험: 열기·연장·닫기와 `opening`; 학생 등록·비밀번호·내보내기; 집터 되돌리기와 재료·잠그기; 문제 넣기·고치기·지우기·고르기; 결과 → 구현 → 커밋

### Task 3: 게임 화면의 알림

**Files:** Create `src/client/closing.ts` · Modify `src/shared/protocol.ts`, `src/client/{game,builder,villageScene}.ts`, `index.html`

`ServerMessage`: welcome `+ closesIn`, `+ { t:'time'; closesIn } | { t:'signs'; plots } | { t:'house'; plot; house }`, `Refusal += 'locked'`.

### Task 4: 선생님·운영자 화면

**Files:** Create `staff.html`, `vite.staff.config.ts`, `src/staff/*`, `scripts/operator.mjs` · Modify `package.json`, `scripts/demo.mjs`, `README.md` · Test `tests/browser/staff.mjs`

- [x] 시험(브라우저): 가입부터 반 만들기, 학생 등록, 열기, 아이가 들어와 선생님 문제를 풀고 결과가 보이기까지; 닫힘 예고; 운영자 화면 → 구현 → 눈으로 확인 → 전체 시험 → 커밋
