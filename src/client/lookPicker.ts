import { HAIR_NAMES, HAIRS, OUTFIT_NAMES, SHIRT_NAMES, SHIRTS, STYLE_NAMES } from '../shared/looks';
import type { Look, LookChoice } from '../shared/protocol';
import './look.css';
import type { LookPreview } from './lookPreview';

const KINDS = ['style', 'hair', 'outfit', 'shirt'] as const;
const PLAIN: Look = { style: 0, hair: 0, outfit: 0, shirt: 0, hat: -1, face: -1, back: -1 };
/** 비밀번호 화면에서 모습을 고르고 미리 본다. */
export class LookPicker {
  constructor(
    private readonly form: HTMLFormElement,
    private readonly preview: LookPreview,
  ) {
    choices('style', STYLE_NAMES);
    choices('hair', HAIR_NAMES, HAIRS);
    choices('outfit', OUTFIT_NAMES);
    choices('shirt', SHIRT_NAMES, SHIRTS);
    form.addEventListener('change', () => this.preview.wear({ ...PLAIN, ...this.chosen() }));
  }

  /** 새 아이가 고르기 시작한다 */
  start(): void {
    this.preview.start(document.getElementById('pin-look')!, { ...PLAIN, ...this.chosen() });
  }

  /** 고른 것만 담는다. 하나도 고르지 않았으면 undefined */
  chosen(): LookChoice | undefined {
    const picked = KINDS.flatMap((kind) => {
      const input = this.form.querySelector<HTMLInputElement>(`input[name="${kind}"]:checked`);
      return input ? [[kind, Number(input.value)] as const] : [];
    });
    return picked.length ? Object.fromEntries(picked) : undefined;
  }
}

/** colors가 있으면 색 동그라미로, 없으면 이름으로 보인다 */
function choices(kind: keyof Look, names: string[], colors?: number[]): void {
  document.getElementById(`${kind}-choices`)!.append(
    ...names.map((name, i) => {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = kind;
      input.value = String(i);
      const chip = document.createElement('span');
      if (colors) {
        input.setAttribute('aria-label', name);
        label.title = name;
        chip.style.background = `#${colors[i].toString(16).padStart(6, '0')}`;
      } else chip.textContent = name;
      label.append(input, chip);
      return label;
    }),
  );
}
