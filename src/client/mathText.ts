import { readMath } from '../shared/mathText';

/** 글을 화면에 쓴다. {3/4}은 분수로 그리고 소리로는 '4분의 3'이라고 읽힌다. */
export function writeMath(into: HTMLElement, text: string): void {
  into.replaceChildren(
    ...readMath(text).map((part) => {
      if (typeof part === 'string') return part;
      const { whole, top, bottom } = part;
      const all = document.createElement('span');
      all.className = 'math';
      all.setAttribute('role', 'img');
      all.setAttribute('aria-label', `${whole && `${whole}${/[2459]$/.test(whole) ? '와' : '과'} `}${bottom}분의 ${top}`);
      const fraction = document.createElement('span');
      fraction.className = 'fraction';
      for (const n of [top, bottom]) fraction.appendChild(document.createElement('span')).textContent = n;
      all.append(whole, fraction);
      return all;
    }),
  );
}
