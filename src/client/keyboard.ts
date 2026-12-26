import type { MoveInput } from '../shared/movement';

// 한글 입력 상태에서도 같도록 글자(key)가 아니라 자판 위치(code)로 구분한다
const KEYS: Record<string, keyof typeof NOTHING_HELD> = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
};
const NOTHING_HELD = { up: 0, down: 0, left: 0, right: 0 };

export class Keyboard {
  private readonly pressed = new Set<string>();

  /** isActive가 false인 동안에는 키를 건드리지 않아 글자 입력에 쓸 수 있다. */
  constructor(
    private readonly target: EventTarget,
    private readonly isActive: () => boolean = () => true,
  ) {
    target.addEventListener('keydown', this.onDown);
    target.addEventListener('keyup', this.onUp);
    target.addEventListener('blur', this.onBlur);
  }

  read(): MoveInput {
    const held = { ...NOTHING_HELD };
    for (const code of this.pressed) held[KEYS[code]] = 1;
    return { forward: held.up - held.down, turn: held.right - held.left };
  }

  dispose(): void {
    this.target.removeEventListener('keydown', this.onDown);
    this.target.removeEventListener('keyup', this.onUp);
    this.target.removeEventListener('blur', this.onBlur);
    this.pressed.clear();
  }

  private readonly onDown = (e: Event): void => {
    const { code, ctrlKey, metaKey, altKey } = e as KeyboardEvent;
    if (!this.isActive() || !(code in KEYS) || ctrlKey || metaKey || altKey) return;
    this.pressed.add(code);
    if (code.startsWith('Arrow')) e.preventDefault();
  };

  private readonly onUp = (e: Event): void => {
    this.pressed.delete((e as KeyboardEvent).code);
  };

  private readonly onBlur = (): void => this.pressed.clear();
}
