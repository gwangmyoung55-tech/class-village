import { moveBetweenButtons } from './arrowButtons';

const el = (id: string) => document.getElementById(id)!;

/** 마을 위에 뜨는 창. id가 x면 닫는 단추는 x-close, 알림은 x-status */
export class Panel {
  protected readonly panel: HTMLElement;
  protected waiting = false;

  constructor(private readonly id: string) {
    this.panel = el(id);
    el(`${id}-close`).onclick = () => this.close();
    this.panel.onkeydown = (e) => {
      // 길게 누른 Enter가 단추를 잇달아 누르지 않게 한다
      if (e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter')) e.preventDefault();
      else moveBetweenButtons(e);
    };
    window.addEventListener('keydown', (e) => {
      if (this.isOpen && e.code === 'Escape' && !e.isComposing) this.close();
    });
  }

  get isOpen(): boolean {
    return !this.panel.hidden;
  }

  open(): void {
    this.say('');
    this.setWaiting(false);
    this.panel.hidden = false;
    for (const id of ['top', 'bottom']) el(id).inert = true;
    // 길게 누른 Space가 단추를 누르지 않도록 단추가 아니라 창에 둔다
    this.panel.focus();
  }

  close(): void {
    if (!this.isOpen) return;
    this.panel.hidden = true;
    for (const id of ['top', 'bottom']) el(id).inert = false;
    (document.activeElement as HTMLElement | null)?.blur();
  }

  /** 새로 이어졌을 때. 답을 못 들은 일의 결과는 새로 받은 재료에 들어 있다. */
  resume(): void {
    this.setWaiting(false);
  }

  /** 누른 단추가 사라졌으면 방향키를 다시 쓸 수 있게 창으로 돌아온다 */
  protected keepFocus(): void {
    const at = document.activeElement;
    if (this.isOpen && (!this.panel.contains(at) || at?.closest('[hidden]'))) this.panel.focus();
  }

  protected setWaiting(waiting: boolean): void {
    this.waiting = waiting;
    for (const b of this.panel.querySelectorAll(`button:not(#${this.id}-close)`)) b.setAttribute('aria-disabled', String(waiting));
  }

  protected say(text: string): void {
    el(`${this.id}-status`).textContent = text;
  }
}
