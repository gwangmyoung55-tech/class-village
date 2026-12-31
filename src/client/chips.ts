/** 고르는 단추 하나. note는 이름 아래 작은 글, color가 있으면 이름 대신 색 동그라미 */
export type Chip = { key: string; name: string; note?: string; color?: number; on: boolean; off?: boolean; pick: () => void };

/** 단추를 그린다. 같은 단추들이면 바꾸기만 하고, 새로 그려도 고르던 자리를 지킨다. */
export function fillChips(box: HTMLElement, chips: Chip[]): void {
  const old = [...box.querySelectorAll<HTMLButtonElement>('button')];
  const same = old.length === chips.length && chips.every((c, i) => c.key === old[i].dataset.key);
  const focused = old.find((b) => b === document.activeElement)?.dataset.key;
  const buttons = same ? old : chips.map(() => document.createElement('button'));
  chips.forEach((c, i) => {
    const b = buttons[i];
    b.type = 'button';
    b.dataset.key = c.key;
    b.onclick = c.pick;
    b.setAttribute('aria-pressed', String(c.on));
    b.classList.toggle('off', !!c.off);
    if (c.color !== undefined) {
      b.className = 'dot';
      b.style.background = `#${c.color.toString(16).padStart(6, '0')}`;
      b.setAttribute('aria-label', c.name);
      b.title = c.name;
      return;
    }
    const note = document.createElement('small');
    note.textContent = c.note ?? '';
    b.replaceChildren(c.name, ...(c.note ? [note] : []));
  });
  if (same) return;
  box.replaceChildren(...buttons);
  if (focused) buttons.find((b) => b.dataset.key === focused)?.focus();
}
