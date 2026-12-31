import * as THREE from 'three';
import { HAIRS, OUTFIT_NAMES, SHIRTS, STYLE_NAMES } from '../shared/looks';
import type { Look } from '../shared/protocol';
import { Characters } from './character';
import './look.css';

const HAIR_NAMES = ['갈색', '검정', '밤색', '금색'];
const SHIRT_NAMES = ['파랑', '빨강', '초록', '주황', '보라', '청록', '분홍'];
const KINDS = ['style', 'hair', 'outfit', 'shirt'] as const;
const PLAIN: Look = { style: 0, hair: 0, outfit: 0, shirt: 0, hat: -1, face: -1, back: -1 };
/** 얼굴이 보이도록 비스듬히 앞을 본다 */
const FRONT = Math.PI - 0.35;
const STEP = Math.PI / 4;
const DRAG = 0.012;

/** 비밀번호 화면에서 모습을 고르고 미리 본다. */
export class LookPicker {
  private readonly preview?: Preview;

  constructor(private readonly form: HTMLFormElement) {
    choices('style', STYLE_NAMES);
    choices('hair', HAIR_NAMES, HAIRS);
    choices('outfit', OUTFIT_NAMES);
    choices('shirt', SHIRT_NAMES, SHIRTS);
    const canvas = document.querySelector<HTMLCanvasElement>('#look-canvas')!;
    try {
      this.preview = new Preview(canvas);
    } catch {
      // 미리보기를 그릴 수 없어도 고를 수는 있다
      document.getElementById('look-preview')!.hidden = true;
    }
    form.addEventListener('change', () => this.preview?.wear({ ...PLAIN, ...this.chosen() }));
  }

  /** 새 아이가 고르기 시작한다 */
  start(): void {
    this.preview?.start({ ...PLAIN, ...this.chosen() });
  }

  /** 고른 것만 담는다. 하나도 고르지 않았으면 undefined */
  chosen(): Partial<Look> | undefined {
    const picked = KINDS.flatMap((kind) => {
      const input = this.form.querySelector<HTMLInputElement>(`input[name="${kind}"]:checked`);
      return input ? [[kind, Number(input.value)] as const] : [];
    });
    return picked.length ? Object.fromEntries(picked) : undefined;
  }
}

class Preview {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(24, 1, 0.1, 20);
  private readonly person = new Characters(1);
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  private heading = FRONT;
  private toward = FRONT;
  private running = false;
  private last = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    const sun = new THREE.DirectionalLight(0xfff4dc, 1.8);
    sun.position.set(-3, 6, 4);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xd8dccb, 2.7), sun, this.person.object);
    this.camera.position.set(0, 1.5, 5.3);
    this.camera.lookAt(0, 0.93, 0);
    document.getElementById('turn-left')!.onclick = () => (this.toward -= STEP);
    document.getElementById('turn-right')!.onclick = () => (this.toward += STEP);
    canvas.onpointerdown = (e) => canvas.setPointerCapture(e.pointerId);
    canvas.onpointermove = (e) => {
      if (canvas.hasPointerCapture(e.pointerId)) this.heading = this.toward -= e.movementX * DRAG;
    };
  }

  wear(look: Look): void {
    this.person.setLook(0, look);
  }

  start(look: Look): void {
    this.wear(look);
    this.heading = this.toward = FRONT;
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  private readonly frame = (now: number) => {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    // 화면이 바뀌어 보이지 않으면 멈춘다
    if (!w || !h) {
      this.running = false;
      return;
    }
    const dt = Math.min(0.1, Math.max(0, now - this.last) / 1000);
    this.last = now;
    const ratio = Math.min(window.devicePixelRatio, 2);
    if (this.canvas.width !== Math.floor(w * ratio) || this.canvas.height !== Math.floor(h * ratio)) {
      this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    this.heading += (this.toward - this.heading) * (this.calm.matches ? 1 : Math.min(1, dt * 10));
    this.person.place(0, { x: 0, z: 0, heading: this.heading }, 0);
    this.person.commit(dt, this.calm.matches);
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(this.frame);
  };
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
