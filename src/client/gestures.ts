/** 화면을 이만큼 끌면 1라디안 돈다 */
const PIXELS_PER_RADIAN = 240;
const PIXELS_PER_CELL = 70;
/** 터치패드를 누를 때 손가락이 조금 밀려도 톡 누른 것으로 친다 */
const TAP_PIXELS = 9;
const TAP_MS = 500;
/** 이보다 덜 움직인 것은 자판을 치다 스친 것으로 본다 */
const HOVER_PIXELS = 5;
/** 손을 떼어도 미끄러지는 신호가 한꺼번에 와서 화면이 휙 돌지 않게 한다 */
const MOST_PIXELS = 90;
/** 두 손가락으로 민 바로 뒤에는 마우스 바퀴로 잘못 보지 않는다 */
const SWIPE_MS = 400;

export type Swipe = { zoom: number } | { turn: number; rise: number };
type WheelLike = Pick<WheelEvent, 'ctrlKey' | 'deltaX' | 'deltaY' | 'deltaMode' | 'timeStamp'> & { wheelDeltaY?: number };

/** 두 손가락으로 밀기, 오므리고 벌리기, 마우스 바퀴를 가려 읽는다. 브라우저에는 모두 같은 신호로 온다. */
export class WheelReader {
  private swipedAt = -Infinity;

  read(e: WheelLike): Swipe {
    const unit = e.deltaMode === 0 ? 1 : 33;
    const clamp = (v: number, most: number) => Math.max(-most, Math.min(most, v * unit));
    // 오므리고 벌리기는 Ctrl을 누른 바퀴로 온다
    if (e.ctrlKey) return { zoom: clamp(e.deltaY, 20) * 0.012 };
    const notch = e.deltaX === 0 && Math.abs(e.deltaY * unit) >= 50 && (e.deltaMode !== 0 || (e.wheelDeltaY ?? 1) % 120 === 0);
    if (notch && e.timeStamp - this.swipedAt > SWIPE_MS) return { zoom: Math.sign(e.deltaY) * 0.13 };
    this.swipedAt = e.timeStamp;
    let [x, y] = [clamp(e.deltaX, MOST_PIXELS), clamp(e.deltaY, MOST_PIXELS)];
    // 옆으로 밀 때 섞인 위아래 떨림은 버린다
    if (Math.abs(y) < Math.abs(x) * 0.4) y = 0;
    else if (Math.abs(x) < Math.abs(y) * 0.4) x = 0;
    return { turn: x / PIXELS_PER_RADIAN, rise: -y / PIXELS_PER_CELL };
  }
}

export type Gestures = {
  /** 둘러본다 */
  turn(turn: number, rise: number): void;
  /** 0보다 크면 멀어진다 */
  zoom(by: number): void;
  /** 가리키는 자리가 바뀌었다. 마을을 벗어나면 null */
  point(at: { x: number; y: number } | null): void;
  /** 톡 눌렀다. second는 두 손가락이나 오른쪽 단추, 터치 화면에서는 길게 누르기 */
  tap(second: boolean): void;
};

/** 터치패드와 마우스를 읽는다. 둘러보기와 확대는 isPlaying일 때, 브라우저의 동작 막기는 isInVillage일 때 */
export function listenGestures(canvas: HTMLElement, isInVillage: () => boolean, isPlaying: () => boolean, to: Gestures): void {
  let down: { id: number; x: number; y: number; at: number; second: boolean; dragging: boolean } | undefined;
  let last = { x: 0, y: 0 };
  let hover: { x: number; y: number } | undefined;

  canvas.addEventListener('pointerdown', (e) => {
    if (down || !isPlaying() || (e.button !== 0 && e.button !== 2)) return;
    // Mac에서는 Ctrl을 누른 채 누르는 것이 두 손가락으로 누르는 것과 같다
    down = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, second: e.button === 2 || e.ctrlKey, dragging: false };
    last = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (down?.id === e.pointerId) {
      // 단추를 뗀 것을 놓쳤으면 끌기를 그만둔다
      if (e.buttons === 0) down = undefined;
      else {
        down.dragging ||= Math.hypot(e.clientX - down.x, e.clientY - down.y) > TAP_PIXELS;
        if (!down.dragging) return;
        if (isPlaying()) to.turn((last.x - e.clientX) / PIXELS_PER_RADIAN, (e.clientY - last.y) / PIXELS_PER_CELL);
        last = { x: e.clientX, y: e.clientY };
        return;
      }
    }
    const at = { x: e.clientX, y: e.clientY };
    if (hover && Math.hypot(at.x - hover.x, at.y - hover.y) < HOVER_PIXELS) return;
    // 처음 들어온 자리는 움직인 것이 아니다
    if (hover) to.point(at);
    hover = at;
  });
  canvas.addEventListener('pointerup', (e) => {
    if (down?.id !== e.pointerId) return;
    const { dragging, second, at } = down;
    down = undefined;
    if (dragging || !isPlaying()) return;
    const long = e.timeStamp - at > TAP_MS;
    if (long && e.pointerType !== 'touch') return;
    hover = { x: e.clientX, y: e.clientY };
    to.point(hover);
    to.tap(second || long);
  });
  canvas.addEventListener('lostpointercapture', (e) => {
    if (down?.id === e.pointerId) down = undefined;
  });
  canvas.addEventListener('pointerleave', () => {
    hover = undefined;
    to.point(null);
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const wheel = new WheelReader();
  window.addEventListener(
    'wheel',
    (e) => {
      // 창 안에서는 글을 밀어 읽을 수 있어야 한다
      if (!isInVillage() || (e.target as Element).closest?.('.panel')) return;
      // 크롬북에서 두 손가락으로 옆으로 밀면 이전 페이지로 가고, 벌리면 페이지가 커진다
      e.preventDefault();
      if (!isPlaying()) return;
      const swipe = wheel.read(e);
      if ('zoom' in swipe) to.zoom(swipe.zoom);
      else to.turn(swipe.turn, swipe.rise);
    },
    { passive: false },
  );
}
