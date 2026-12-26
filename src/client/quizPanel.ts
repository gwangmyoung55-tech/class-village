import { REWARD_BAIT, REWARD_BLOCKS } from '../shared/constants';
import type { ClientMessage, ProblemView, Result, ServerMessage } from '../shared/protocol';
import { moveBetweenButtons } from './arrowButtons';
import { writeMath } from './mathText';
import './quiz.css';

type Answer = Extract<ClientMessage, { t: 'answer' }>;

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** 급하게 누른 Enter에 결과가 사라지지 않도록 다음 단추를 잠깐 막는다 */
const READ_RIGHT_MS = 800;
const READ_SOLUTION_MS = 2000;
const FORM_HELP = '숫자로 써 주세요. 분수는 3/4, 대분수는 1 3/4처럼 써요.';

/** 마을 위에 뜨는 문제 창. 채점은 서버가 하고 여기서는 묻고 보여 주기만 한다. */
export class QuizPanel {
  private readonly panel = el('quiz');
  private readonly input = el<HTMLInputElement>('quiz-input');
  private readonly status = el('quiz-status');
  private view?: ProblemView;
  /** 보냈지만 아직 결과를 듣지 못한 답 */
  private pending?: Answer;
  /** 이 문제는 끝나서 다음 문제를 받을 차례 */
  private done = false;
  /** 이 시각이 지나야 답할 수 있다 */
  private readyAt = 0;
  private nextAt = 0;
  private timer?: ReturnType<typeof setInterval>;

  /** canOpen은 마을에서 놀고 있는 동안에만 true */
  constructor(
    private readonly send: (m: ClientMessage) => void,
    private readonly canOpen: () => boolean,
  ) {
    el('quiz-form').onsubmit = (e) => {
      e.preventDefault();
      this.answer(this.input.value);
    };
    el('quiz-choices').onkeydown = moveBetweenButtons;
    el('quiz-next').onclick = () => {
      if (performance.now() >= this.nextAt) this.ask();
    };
    el('quiz-close').onclick = () => this.close();
    el('quiz-open').onclick = () => this.open();
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  get isOpen(): boolean {
    return !this.panel.hidden;
  }

  open(): void {
    if (this.isOpen || !this.canOpen()) return;
    this.panel.hidden = false;
    this.setBehind(true);
    this.timer = setInterval(() => this.showWait(), 200);
    if (!this.view || this.done) this.ask();
    else this.focus();
    this.showWait();
  }

  close(): void {
    if (!this.isOpen) return;
    this.panel.hidden = true;
    this.setBehind(false);
    clearInterval(this.timer);
    (document.activeElement as HTMLElement | null)?.blur();
  }

  /** 마을을 떠날 때. 다음 아이에게 앞 아이의 문제가 보이지 않게 한다. */
  reset(): void {
    this.close();
    this.view = this.pending = undefined;
    this.done = false;
    this.readyAt = 0;
    this.clear('');
  }

  /** 연결이 새로 이어졌을 때. 못 들은 결과가 있으면 같은 답을 다시 보낸다. */
  resume(): void {
    if (this.pending) this.send(this.pending);
    else if (this.isOpen && !this.done) this.send({ t: 'ask' });
  }

  receive(m: Extract<ServerMessage, { t: 'problem' | 'result' }>): void {
    if (m.t === 'problem') this.showProblem(m.problem);
    else if (m.result.id === this.view?.id) this.showResult(m.result);
    this.showWait();
  }

  private onKey(e: KeyboardEvent): void {
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    if (!this.isOpen) {
      if (e.code !== 'KeyP' || !this.canOpen()) return;
      e.preventDefault();
      return this.open();
    }
    if (e.code === 'Escape') return this.close();
    const n = Number(/^(?:Digit|Numpad)([1-4])$/.exec(e.code)?.[1]);
    if (n && !this.done && this.view?.choices && n <= this.view.choices.length) this.answer(String(n - 1));
  }

  private ask(): void {
    this.clear('문제를 가져오고 있어요.');
    this.view = undefined;
    this.done = false;
    this.send({ t: 'ask' });
    this.panel.focus();
  }

  private answer(text: string): void {
    if (!this.view || this.done || this.pending || performance.now() < this.readyAt) return;
    this.pending = { t: 'answer', id: this.view.id, attempt: this.view.attempt, text };
    this.say('답을 확인하고 있어요.');
    this.send(this.pending);
  }

  private showProblem(view: ProblemView): void {
    const same = this.view?.id === view.id;
    this.view = view;
    this.pending = undefined;
    this.done = false;
    this.readyAt = performance.now() + view.waitMs;
    if (!same) {
      this.clear('');
      el('quiz-unit').textContent = view.unit;
      writeMath(el('quiz-text'), view.text);
      el('quiz-form').hidden = Boolean(view.choices);
      el('quiz-suffix').textContent = view.suffix ?? '';
      el('quiz-choices').replaceChildren(
        ...(view.choices ?? []).map((choice, i) => {
          const b = document.createElement('button');
          b.type = 'button';
          const key = document.createElement('kbd');
          key.textContent = String(i + 1);
          const text = document.createElement('span');
          writeMath(text, choice);
          b.append(key, text);
          b.onclick = () => this.answer(String(i));
          return b;
        }),
      );
      if (this.isOpen) this.focus();
    } else this.say('');
    this.showHint(view.hint);
  }

  private showResult(result: Result): void {
    this.pending = undefined;
    if ('waitMs' in result) this.readyAt = performance.now() + result.waitMs;
    switch (result.kind) {
      case 'right':
        this.say(`정답이에요! 블록 ${REWARD_BLOCKS}개와 미끼 ${REWARD_BAIT}개를 받았어요.`, 'good');
        return this.finish('다음 문제', READ_RIGHT_MS);
      case 'solution':
        this.say('이번에는 풀이를 함께 봐요. 새 문제로 다시 도전할 수 있어요.');
        writeMath(el('quiz-answer'), result.answer);
        writeMath(el('quiz-steps'), result.solution);
        el('quiz-solution').hidden = false;
        return this.finish('다시 도전하기', READ_SOLUTION_MS);
      case 'wrong':
        this.view = { ...this.view!, attempt: result.attempt + 1, hint: result.hint };
        this.say('아쉬워요. 힌트를 보고 다시 해 보세요.');
        this.showHint(result.hint);
        break;
      case 'form':
        this.say(FORM_HELP);
        break;
      case 'reduce':
        this.say('더 약분할 수 있어요. 기약분수로 써 주세요.');
    }
    if (!this.view!.choices) this.input.select();
  }

  private finish(next: string, readMs: number): void {
    this.done = true;
    this.nextAt = performance.now() + readMs;
    el('quiz-form').hidden = true;
    el('quiz-choices').replaceChildren();
    this.showHint();
    el('quiz-next').textContent = next;
    el('quiz-next').hidden = false;
    if (this.isOpen) el('quiz-next').focus();
  }

  private clear(status: string): void {
    for (const id of ['quiz-unit', 'quiz-text', 'quiz-choices']) el(id).replaceChildren();
    for (const id of ['quiz-form', 'quiz-solution', 'quiz-next']) el(id).hidden = true;
    this.input.value = '';
    this.showHint();
    this.say(status);
  }

  private say(text: string, mood = ''): void {
    this.status.textContent = text;
    this.status.className = mood;
  }

  private showHint(hint?: string): void {
    el('quiz-hint').hidden = !hint;
    writeMath(el('quiz-hint-text'), hint ?? '');
  }

  private showWait(): void {
    const seconds = Math.ceil((this.readyAt - performance.now()) / 1000);
    const waiting = seconds > 0 && !this.done && Boolean(this.view);
    el('quiz-wait').textContent = waiting ? `${seconds}초 뒤에 답할 수 있어요.` : '';
    for (const b of this.panel.querySelectorAll('#quiz-submit, #quiz-choices button'))
      b.setAttribute('aria-disabled', String(waiting));
    el('quiz-next').setAttribute('aria-disabled', String(performance.now() < this.nextAt));
  }

  private focus(): void {
    // 보기 하나를 미리 골라 두면 남은 Enter로 답이 나갈 수 있어 묶음에만 둔다
    (this.view?.choices ? el('quiz-choices') : this.input).focus();
  }

  /** 창이 떠 있는 동안 뒤쪽 단추는 누를 수도 옮겨 갈 수도 없다. */
  private setBehind(behind: boolean): void {
    for (const id of ['top', 'phrases']) el(id).inert = behind;
  }
}
