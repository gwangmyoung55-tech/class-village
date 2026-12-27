/** 단추 묶음에서 방향키로 옮겨 다닌다. 묶음의 onkeydown에 넣는다. */
export function moveBetweenButtons(e: KeyboardEvent): void {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.code];
  if (!step) return;
  e.preventDefault();
  const buttons = [...(e.currentTarget as HTMLElement).querySelectorAll('button')].filter((b) => !b.closest('[hidden]'));
  const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
  const next = at < 0 && step < 0 ? buttons.length - 1 : at + step;
  buttons[(next + buttons.length) % buttons.length].focus();
}
