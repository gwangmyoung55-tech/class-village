# 문제와 재료 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 마을 어디서나 키 하나로 5학년 수학 문제를 풀고, 맞히면 블록 20개와 미끼 1개를 받는다.

**Architecture:** 문제 만들기·채점·진행 규칙은 `src/server/quiz/`의 순수 코드다. 정답이 학생 기기에 실리지 않도록 화면 쪽에서는 불러오지 않는다. 반의 Durable Object가 학생마다 지금 문제와 재료를 저장하고, 이미 있는 실시간 연결로 주고받는다.

**Tech Stack:** 2단계 구성 그대로. 새 의존성 없음.

**Spec:** `docs/superpowers/specs/2026-12-24-class-village-design.md` (4장 '문제', 7장, 8장 3번)

## Global Constraints

- 맞히면 블록 20개 + 미끼 1개. 다시 도전해 맞혀도 똑같다. 처음에는 블록 20개와 미끼 1개를 가진다. 숫자는 `src/shared/constants.ts`에 모은다.
- 틀리면 힌트, 두 번 틀리면 풀이와 비슷한 새 문제. 틀린 뒤 5초 동안은 다시 답할 수 없고 서버가 지킨다.
- 짧은 답은 앞뒤 공백과 쉼표를 무시한다. 분수 `3/4`, 대분수 `1 3/4`. 기약분수가 필요하면 문제에 표시한다.
- 정답·힌트·풀이는 스펙이 정한 때가 되기 전에는 기기로 보내지 않는다. 채점과 보상은 서버가 한다.
- 같은 답이 두 번 도착해도 보상은 한 번이다(문제 번호 + 몇 번째 답인지).
- 모든 활동은 키보드만으로 가능. 화면 문구는 한국어. 순위는 보이지 않는다.
- 인터넷에 이미 있는 반(재료 표가 없는 반)도 새 서버에서 그대로 열려야 한다.
- 인터넷에 새 버전을 올리는 일은 이 계획에 없다. 끝난 뒤 따로 묻는다.

단원은 2026학년도 5학년(2022 개정) 12개: 자연수의 혼합 계산 / 약수와 배수 / 대응 관계 / 약분과 통분 / 분수의 덧셈과 뺄셈 / 다각형의 둘레와 넓이 / 수의 범위와 어림하기 / 분수의 곱셈 / 합동과 대칭 / 소수의 곱셈 / 직육면체 / 평균과 가능성.

이번에 만들지 않는 것: 선생님이 문제를 넣는 화면과 결과 화면(7단계). 다만 저장 자리와 고르는 규칙, 단원 고르기는 이번에 넣고 개발용 반 만들기로 시험한다.

## Review Focus

1. 답을 보낸 순간 연결이 끊겼다 이어짐 → 보상은 한 번만 받고 결과가 보인다 (Task 3, 4)
2. 전각 숫자, `1과 3/4`, `12 cm`, `3/0`, 빈칸 같은 답 → 뜻이 같으면 맞고, 읽을 수 없으면 틀린 횟수로 세지 않고 쓰는 법을 알려 준다 (Task 1, 2)
3. 문제 창에서 숫자·방향키를 누름 → 인사말이나 걷기로 새지 않고, 걷던 키를 누른 채 창을 열어도 닫은 뒤 혼자 걷지 않는다 (Task 4)
4. 문제를 푸는 중에 마을이 닫히거나 다른 곳에서 접속함 → 문제 창이 남지 않고 안내가 보인다 (Task 4)
5. 조작한 메시지(5초 안에 다시 답하기, 남의 문제 번호, 아주 긴 답) → 보상이 없고 서버가 멀쩡하다 (Task 2, 3)

---

### Task 1: 기본 문제와 채점

**Files:** Create `src/server/quiz/{problem,fraction,grade,semester1,semester2,basic}.ts`, `scripts/problem-sheet.ts` · Test `tests/{grade,basic}.test.ts`

**Interfaces (Produces):**
```ts
type Problem = { text: string; answer: string; hint: string; solution: string;
  choices?: string[]; suffix?: string; reduced?: boolean };
type Grade = 'right' | 'wrong' | 'form' | 'reduce';     // form: 읽을 수 없음, reduce: 기약분수가 아님
grade(p: Problem, text: string): Grade                  // 객관식은 text가 보기 번호 '0'부터
type Dice = { int(min, max): number; pick<T>(a: T[]): T; shuffle<T>(a: T[]): T[] }
makeDice(random: () => number): Dice
UNITS: { id: string; name: string; semester: 1 | 2 }[]
makeBasic(dice: Dice, want: { units?: string[]; key?: string }): { key: string; unit: string; problem: Problem }
```
`{3/4}`, `{1 3/4}`, `{□/12}`는 화면에서 분수로 그린다. 분수·소수 단원은 다른 단원의 두 배로 나온다. `key`를 주면 같은 종류에서 새 숫자로 낸다.

- [ ] 시험: `0.50`=`0.5`, ` 1,200 `=`1200`, `７`=`7`, `6/8`=`3/4`, `7/4`=`1 3/4`=`1과 3/4`, `12 cm`(suffix cm), `0.75`=`3/4`; `3/0`, ``, `abc`, `1/2/3` → `form`; reduced에서 `6/8` → `reduce`; 글자 답은 공백 무시
- [ ] 시험: 모든 종류 × 숫자 300벌 — 자기 정답이 `right`, 풀이에 정답이 있음, 보기는 3~4개이고 서로 다름, 식은 시험 쪽의 별도 계산기로 다시 계산해 같음, 최대공약수·범위 등은 하나씩 세어 같음
- [ ] 실패 확인 → 구현 → 통과 → `npm run problems`가 종류마다 예시 두 개씩 담은 `dist/problems.html`을 만든다 → 커밋 `feat: make and grade 5th grade maths problems`

### Task 2: 문제 진행 규칙

**Files:** Create `src/server/quiz/quiz.ts` · Modify `src/shared/{constants,protocol}.ts` · Test `tests/quiz.test.ts`, `tests/protocol.test.ts`

**Interfaces (Produces):**
```ts
// protocol
type ProblemView = { id: number; unit: string; text: string; choices?: string[]; suffix?: string;
  attempt: number; waitMs: number; hint?: string }
type Result = { id: number; attempt: number } & ({ kind: 'right' } | { kind: 'wrong'; hint: string; waitMs: number }
  | { kind: 'solution'; answer: string; solution: string; waitMs: number } | { kind: 'form' | 'reduce' })
ClientMessage += { t: 'ask' } | { t: 'answer'; id: number; attempt: number; text: string }   // text 최대 40자
ServerMessage += { t: 'problem'; problem: ProblemView } | { t: 'result'; result: Result } | { t: 'stock'; blocks: number; bait: number }
// quiz
type Source = { kind: 'basic' | 'teacher'; key: string; unit: string; problem: Problem }
type QuizState = { lastId: number; retryAt: number; current?: Source & { id: number; wrongs: number }; retryKey?: ...; last?: Result }
ask(s, now, next: (after?: { kind, key }) => Source): { state; view: ProblemView }
answer(s, { id, attempt, text }, now): { state; result?: Result; reward?: boolean; finished?: { kind, key, wrongs, solved } }
```
- [ ] 시험: 맞음 → reward 한 번, 같은 메시지 다시 → 같은 결과·보상 없음; 첫 오답 → 힌트+5000; 5초 안의 답 → 결과 없음(지금 문제를 다시 보냄); 두 번째 오답 → 풀이, 다음 `ask`는 같은 key; `form`은 attempt를 올리지 않음; 다른 id → 결과 없음; view에는 answer/solution이 없고 hint는 한 번 틀린 뒤에만
- [ ] 실패 확인 → 구현 → 통과 → 커밋 `feat: quiz rules`

### Task 3: 저장과 보상

**Files:** Create `src/server/quizStore.ts` · Modify `src/server/{classObject,worker}.ts`, `tests/server/{start,all}.mjs` · Test `tests/server/quiz.mjs`

`NewClass`에 `quiz?: { source: 'mix' | 'basic' | 'teacher'; units?: string[]; problems?: Problem[] }`. `new QuizStore(sql)`: `prepare()`(표가 없으면 만들고 모든 학생에게 처음 재료), `configure(quiz)`, `stock(student)`, `ask(student, now)`, `answer(student, m, now)`. 섞어서일 때 선생님 문제는 아직 안 푼 것만 반반으로 나오고, 선생님 문제만일 때는 덜 푼 것부터 돈다. 푼 기록은 학생·출처·종류·틀린 횟수·맞힘·시각만 남긴다.

- [ ] 시험(진짜 서버): 처음 재료 20/1; 맞히면 40/2; 같은 답 두 번·동시에 열 번 → 40/2; 다시 접속해도 지금 문제와 재료가 그대로; 서버를 껐다 켜도 그대로; 다른 학생에게는 stock·problem이 가지 않음; 틀린 답과 5초; 긴 답 무시; 재료 표가 없는 옛 반도 20/1로 열림(표를 지우는 대신 2단계 커밋의 서버로 만든 저장 폴더를 새 서버로 연다)
- [ ] 실패 확인 → 구현 → 통과 → 커밋 `feat: keep materials and reward solved problems`

### Task 4: 문제 창

**Files:** Create `src/client/{quizPanel,mathText}.ts`, `quiz.css` · Modify `index.html`, `src/client/{game,login}.ts`, `README.md` · Test `tests/browser/quiz.mjs`

`P` 키나 단추로 열고 `Esc`로 닫는다. 위쪽에 `블록 20 · 미끼 1`. 객관식은 숫자 키 1~4, 방향키+Enter, 마우스. 문구: `정답이에요! 블록 20개와 미끼 1개를 받았어요`, `아쉬워요. 힌트를 보고 다시 해 보세요`, `N초 뒤에 답할 수 있어요`, `숫자로 써 주세요. 분수는 3/4, 대분수는 1 3/4처럼 써요`, `더 약분할 수 있어요. 기약분수로 써 주세요`.
`class QuizPanel { constructor(send, onClose); isOpen; open(); close(); receive(m); resume() }` — `resume()`은 다시 이어졌을 때 못 들은 결과가 있으면 같은 답을 다시 보내고, 아니면 지금 문제를 다시 받는다.

- [ ] 시험(브라우저): 키보드만으로 열기→맞히기→재료 증가→다음 문제; 두 번 틀려 풀이→비슷한 문제; 문제 창에서 숫자·방향키가 새지 않음; 걷는 키를 누른 채 열고 닫아도 멈춤; 답을 보내는 순간 끊겼다 이어져도 보상 한 번; 마을이 닫히면 안내; 페이지 어디에도 답이 미리 오지 않음
- [ ] 실패 확인 → 구현 → 화면을 눈으로 확인 → 전체 시험 → 커밋 `feat: solve problems in the village`
