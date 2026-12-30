import * as THREE from 'three';
import { HAIRS, SHIRTS } from '../shared/looks';
import type { Mover } from '../shared/movement';
import type { Look } from '../shared/protocol';

const PANTS = [0x34405e, 0x6a4b3a, 0x4d5a88];
const SKIN = 0xf3c6a0;
const EYE = 0x33262a;

// 몸의 각 부분: 크기, 중심 위치, 색. swing이 있으면 위쪽을 축으로 앞뒤로 흔들린다.
type Part = {
  size: [number, number, number];
  at: [number, number, number];
  color: (person: number, look: Look) => number;
  swing?: number;
};
const shirt = (_: number, look: Look) => SHIRTS[look.shirt];
const hair = (_: number, look: Look) => HAIRS[look.hair];
const pants = (i: number) => PANTS[i % PANTS.length];
const PARTS: Part[] = [
  { size: [0.22, 0.5, 0.24], at: [-0.13, 0.25, 0], color: pants, swing: 1 },
  { size: [0.22, 0.5, 0.24], at: [0.13, 0.25, 0], color: pants, swing: -1 },
  { size: [0.52, 0.55, 0.3], at: [0, 0.77, 0], color: shirt },
  { size: [0.15, 0.5, 0.2], at: [-0.34, 0.78, 0], color: shirt, swing: -1 },
  { size: [0.15, 0.5, 0.2], at: [0.34, 0.78, 0], color: shirt, swing: 1 },
  { size: [0.54, 0.5, 0.48], at: [0, 1.3, 0], color: () => SKIN },
  { size: [0.6, 0.16, 0.54], at: [0, 1.58, 0], color: hair },
  { size: [0.6, 0.36, 0.14], at: [0, 1.42, 0.22], color: hair },
  { size: [0.08, 0.11, 0.02], at: [-0.12, 1.3, -0.245], color: () => EYE },
  { size: [0.08, 0.11, 0.02], at: [0.12, 1.3, -0.245], color: () => EYE },
];

/** 모든 캐릭터를 한꺼번에 그린다. */
export class Characters {
  readonly object = new THREE.Group();
  private readonly bodies: THREE.InstancedMesh;
  private readonly shadows: THREE.InstancedMesh;
  private readonly walked: number[];
  /** 팔다리를 흔드는 크기. 멈출 때 뚝 서지 않게 한다 */
  private readonly swing: number[];

  constructor(private readonly count: number) {
    this.walked = Array.from({ length: count }, (_, i) => i);
    this.swing = Array.from({ length: count }, () => 0);
    this.bodies = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshLambertMaterial(),
      count * PARTS.length,
    );
    this.shadows = new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.45, 16).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x1d3a1a, transparent: true, opacity: 0.25, depthWrite: false }),
      count,
    );
    for (const mesh of [this.bodies, this.shadows]) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.object.add(mesh);
    }
    for (let i = 0; i < count; i++) this.setLook(i, { hair: i % HAIRS.length, shirt: i % SHIRTS.length });
  }

  setLook(i: number, look: Look): void {
    PARTS.forEach((part, k) => this.bodies.setColorAt(i * PARTS.length + k, paint.setHex(part.color(i, look))));
    this.bodies.instanceColor!.needsUpdate = true;
  }

  /** 마을에 없는 사람 */
  hide(i: number): void {
    this.hideBody(i);
    this.shadows.setMatrixAt(i, local);
  }

  /** 그림자만 남기고 몸을 숨긴다 */
  hideBody(i: number): void {
    local.makeScale(0, 0, 0);
    PARTS.forEach((_, k) => this.bodies.setMatrixAt(i * PARTS.length + k, local));
  }

  /** moved는 이번 프레임에 걸은 거리 */
  place(i: number, m: Mover, moved: number): void {
    this.walked[i] += moved;
    this.swing[i] += ((moved === 0 ? 0 : 0.6) - this.swing[i]) * 0.3;
    const angle = Math.sin(this.walked[i] * 4) * this.swing[i];
    base.makeRotationY(-m.heading).setPosition(m.x, 0, m.z);
    this.shadows.setMatrixAt(i, local.makeTranslation(m.x, 0.02, m.z));
    PARTS.forEach((part, k) => {
      const [w, h, d] = part.size;
      const [x, y, z] = part.at;
      local.makeRotationX(part.swing ? angle * part.swing : 0);
      // 흔들리는 부분은 위쪽 끝을 축으로 돈다
      const pivot = part.swing ? h / 2 : 0;
      local.setPosition(x, y + pivot, z);
      local.multiply(shape.makeScale(w, h, d).setPosition(0, -pivot, 0));
      this.bodies.setMatrixAt(i * PARTS.length + k, local.premultiply(base));
    });
  }

  commit(): void {
    this.bodies.instanceMatrix.needsUpdate = true;
    this.shadows.instanceMatrix.needsUpdate = true;
  }

  get size(): number {
    return this.count;
  }
}

const paint = new THREE.Color();
const base = new THREE.Matrix4();
const local = new THREE.Matrix4();
const shape = new THREE.Matrix4();

/** 디자인한 옷의 느낌을 보여 주는 등의 별무늬 */
export function backStar(): THREE.Mesh {
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.16 : 0.07;
    const t = Math.PI / 2 + (i * Math.PI) / 5;
    star[i === 0 ? 'moveTo' : 'lineTo'](r * Math.cos(t), r * Math.sin(t));
  }
  const geometry = new THREE.ShapeGeometry(star).translate(0, 0.8, 0.16);
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0xffd34d }));
}
