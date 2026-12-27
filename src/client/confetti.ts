import * as THREE from 'three';

const PIECES = 160;
const LASTS_SECONDS = 8;
const AROUND = 7;
const HEIGHT = 7;
const COLORS = [0xe0483e, 0xffcf3f, 0x3fa65a, 0x3f7fe0, 0x8a5cc7, 0xf58ab3];

/** 다리가 완성되면 내 둘레에 흩날리는 색종이 */
export class Confetti {
  readonly object = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.14, 0.22),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    PIECES,
  );
  private readonly seeds = Array.from({ length: PIECES }, () => [Math.random(), Math.random(), Math.random()]);
  private readonly piece = new THREE.Object3D();
  private time = Infinity;

  constructor() {
    this.seeds.forEach((_, i) => this.object.setColorAt(i, new THREE.Color(COLORS[i % COLORS.length])));
    this.object.visible = false;
    this.object.frustumCulled = false;
  }

  start(): void {
    this.time = 0;
  }

  update(dt: number, { x, z }: { x: number; z: number }): void {
    this.time += dt;
    this.object.visible = this.time < LASTS_SECONDS;
    if (!this.object.visible) return;
    const { piece, time } = this;
    this.seeds.forEach(([a, b, c], i) => {
      // 위에서부터 차례로 내려오고, 땅에 닿으면 사라진다
      const y = HEIGHT + c * 6 - time * (1.6 + b);
      piece.position.set(x + (a - 0.5) * 2 * AROUND + Math.sin(time * 2 + i) * 0.3, y, z + (b - 0.5) * 2 * AROUND);
      piece.rotation.set(time * (2 + a * 3), time * (1 + c * 3), i);
      piece.scale.setScalar(y > 0 ? 1 : 0);
      piece.updateMatrix();
      this.object.setMatrixAt(i, piece.matrix);
    });
    this.object.instanceMatrix.needsUpdate = true;
  }
}
