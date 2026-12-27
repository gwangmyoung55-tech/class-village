type Child = Node | string | false | null | undefined;
type Props = Record<string, unknown>;

/** 요소를 만든다. on으로 시작하면 이벤트, data-로 시작하거나 글이면 속성으로 넣는다. 글은 언제나 글자 그대로 보인다. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || (v === false && !k.startsWith('aria-'))) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'value') (e as unknown as HTMLInputElement).value = String(v);
    else e.setAttribute(k, v === true && !k.startsWith('aria-') ? '' : String(v));
  }
  e.append(...children.filter((c): c is Node | string => c !== false && c !== null && c !== undefined));
  return e;
}

export function button(text: string, onclick: () => unknown, props: Props = {}): HTMLButtonElement {
  return h('button', { type: 'button', onclick, ...props }, text);
}

let fields = 0;
/** 이름표가 붙은 입력 칸 */
export function field(label: string, input: HTMLElement, help?: string): HTMLElement {
  input.id ||= `field-${++fields}`;
  if (help) input.setAttribute('aria-describedby', `${input.id}-help`);
  return h('div', { class: 'field' }, h('label', { for: input.id }, label), input, help && h('small', { id: `${input.id}-help` }, help));
}

/** 새로 그려도 누르던 단추에 그대로 있게 한다. 단추마다 key 속성을 달아 알아본다. */
export function redraw(into: HTMLElement, ...children: Child[]): void {
  const key = into.contains(document.activeElement) ? document.activeElement?.getAttribute('key') : null;
  into.replaceChildren(...children.filter((c): c is Node | string => Boolean(c)));
  if (key) into.querySelector<HTMLElement>(`[key="${CSS.escape(key)}"]`)?.focus();
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function toast(text: string): void {
  const box = document.getElementById('toast')!;
  box.textContent = text;
  box.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('on'), 4000);
}

/** 창을 띄운다. 닫히면 끝난다. keep이면 Esc로 닫히지 않는다. */
export function openDialog(build: (close: () => void) => Child[], label: string, keep = false): Promise<void> {
  return new Promise((done) => {
    const dialog = h('dialog', { 'aria-label': label });
    const close = () => dialog.close();
    dialog.append(...build(close).filter((c): c is Node | string => Boolean(c)));
    if (keep) {
      dialog.setAttribute('closedby', 'none');
      dialog.addEventListener('cancel', (e) => e.preventDefault());
      dialog.addEventListener('keydown', (e) => e.key === 'Escape' && e.preventDefault());
    }
    dialog.addEventListener('close', () => {
      dialog.remove();
      done();
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}

/** 되돌릴 수 없는 일을 하기 전에 묻는다. */
export async function confirmed(title: string, text: string, yes: string): Promise<boolean> {
  let answer = false;
  await openDialog((close) => [
    h('h2', {}, title),
    h('p', {}, text),
    h('div', { class: 'row end' }, button('그만두기', close, { autofocus: true }), button(yes, () => ((answer = true), close()), { class: 'danger' })),
  ], title);
  return answer;
}

/** 한 줄 글을 묻는다. 그만두면 null */
export async function askText(title: string, label: string, value: string, maxlength: number, yes = '바꾸기'): Promise<string | null> {
  let answer: string | null = null;
  await openDialog((close) => {
    const input = h('input', { type: 'text', value, maxlength, required: true, autocomplete: 'off' });
    const submit = (e: Event) => {
      e.preventDefault();
      if (!input.value.trim()) return;
      answer = input.value.trim();
      close();
    };
    return [
      h('form', { onsubmit: submit }, h('h2', {}, title), field(label, input),
        h('div', { class: 'row end' }, button('그만두기', close), h('button', { class: 'main' }, yes))),
    ];
  }, title);
  return answer;
}
