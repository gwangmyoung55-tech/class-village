import { PHRASES } from '../shared/protocol';

/** 정해진 말 고르기. 숫자 키나 단추로 고른다. */
export function phraseBar(bar: HTMLElement, isPlaying: () => boolean, say: (phrase: number) => void): void {
  bar.append(
    ...PHRASES.map((text, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      const key = document.createElement('kbd');
      key.textContent = String(i + 1);
      b.append(key, ` ${text}`);
      b.onclick = () => {
        say(i);
        b.blur();
      };
      return b;
    }),
  );
  window.addEventListener('keydown', (e) => {
    const n = Number(/^(?:Digit|Numpad)([1-8])$/.exec(e.code)?.[1]);
    if (n && isPlaying() && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) say(n - 1);
  });
}
