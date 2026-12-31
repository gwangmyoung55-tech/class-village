import * as THREE from 'three';
import type { Look } from '../shared/protocol';
import { Characters } from './character';

/** 얼굴이 보이도록 비스듬히 앞을 본다 */
const FRONT = Math.PI - 0.35;
/** 등의 소품이 보이도록 돌아선다 */
const BACK = -0.45;
const STEP = Math.PI / 4;
const DRAG = 0.012;

/** 돌려 볼 수 있는 내 모습. 하나를 여러 창이 나눠 쓴다. */
export class LookPreview {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(24, 1, 0.1, 20);
  private readonly person = new Characters(1);
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer?: THREE.WebGLRenderer;
  private heading = FRONT;
  private toward = FRONT;
  private running = false;
  private last = 0;

  constructor(private readonly box: HTMLElement) {
    const canvas = (this.canvas = box.querySelector('canvas')!);
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      // 미리보기를 그릴 수 없어도 고를 수는 있다
      box.hidden = true;
      return;
    }
    const sun = new THREE.DirectionalLight(0xfff4dc, 1.8);
    sun.position.set(-3, 6, 4);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xd8dccb, 2.7), sun, this.person.object);
    this.camera.position.set(0, 1.6, 5.9);
    this.camera.lookAt(0, 1, 0);
    const [left, right] = box.querySelectorAll<HTMLElement>('.turns button');
    left.onclick = () => (this.toward -= STEP);
    right.onclick = () => (this.toward += STEP);
    canvas.onpointerdown = (e) => canvas.setPointerCapture(e.pointerId);
    canvas.onpointermove = (e) => {
      if (canvas.hasPointerCapture(e.pointerId)) this.heading = this.toward -= e.movementX * DRAG;
    };
  }

  wear(look: Look): void {
    this.person.setLook(0, look);
  }

  /** 앞모습이나 뒷모습이 보이게 가까운 쪽으로 돌린다 */
  face(back: boolean): void {
    const to = back ? BACK : FRONT;
    this.toward = to + Math.round((this.toward - to) / (Math.PI * 2)) * Math.PI * 2;
  }

  /** 창 안의 자리로 옮겨 보이기 시작한다 */
  start(spot: HTMLElement, look: Look): void {
    spot.append(this.box);
    this.wear(look);
    this.heading = this.toward = FRONT;
    if (this.running || !this.renderer) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  private readonly frame = (now: number) => {
    const renderer = this.renderer!;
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
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    this.heading += (this.toward - this.heading) * (this.calm.matches ? 1 : Math.min(1, dt * 10));
    this.person.place(0, { x: 0, z: 0, heading: this.heading }, 0);
    this.person.commit(dt, this.calm.matches);
    renderer.render(this.scene, this.camera);
    requestAnimationFrame(this.frame);
  };
}
