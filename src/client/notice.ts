const SHOW_MS = 3000;

/** 화면 가운데 위에 잠깐 떴다 사라지는 안내 */
export function makeNotice(box: HTMLElement): (text: string) => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (text) => {
    box.textContent = text;
    box.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => (box.hidden = true), SHOW_MS);
  };
}
