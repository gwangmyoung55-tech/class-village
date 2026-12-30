/** 화면을 이만큼 끌면 1라디안 돈다 */
const PIXELS_PER_RADIAN = 220;
const PIXELS_PER_CELL = 60;

/** 마우스나 터치패드로 끌어서 둘러본다. */
export function lookAround(canvas: HTMLElement, isActive: () => boolean, turn: (turn: number, rise: number) => void): void {
  let dragging: number | undefined;
  let last = { x: 0, y: 0 };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !isActive() || dragging !== undefined) return;
    dragging = e.pointerId;
    last = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== dragging) return;
    if (e.buttons === 0) return void (dragging = undefined);
    if (isActive()) turn((last.x - e.clientX) / PIXELS_PER_RADIAN, (e.clientY - last.y) / PIXELS_PER_CELL);
    last = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('lostpointercapture', (e) => {
    if (e.pointerId === dragging) dragging = undefined;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}
