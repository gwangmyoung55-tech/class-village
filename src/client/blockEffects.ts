import * as THREE from 'three';

const CHIPS = 12;
const POP_SECONDS = 0.16;
const CHIP_SECONDS = 0.5;
const GRAVITY = 14;

/** 내가 블록을 놓으면 살짝 튀고, 부수면 조각이 흩어진다. */
export class BlockEffects {
  readonly object = new THREE.Group();
  private readonly pop: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  private readonly chips: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  private readonly speeds = Array.from({ length: CHIPS }, () => new THREE.Vector3());
  private readonly piece = new THREE.Object3D();
  private popped = Infinity;
  private broke = Infinity;

  constructor() {
    const box = new THREE.BoxGeometry(1, 1, 1);
    this.pop = new THREE.Mesh(box, new THREE.MeshLambertMaterial({ transparent: true }));
    this.chips = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial(), CHIPS);
    this.chips.frustumCulled = false;
    this.object.add(this.pop, this.chips);
    this.update(0);
  }

  /** 자리는 칸 한가운데 */
  place(x: number, y: number, z: number, color: number): void {
    this.pop.position.set(x, y, z);
    this.pop.material.color.setHex(color);
    this.popped = 0;
  }

  break(x: number, y: number, z: number, color: number): void {
    this.chips.position.set(x, y, z);
    this.chips.material.color.setHex(color);
    for (const v of this.speeds) v.set((Math.random() - 0.5) * 5, 1 + Math.random() * 3.5, (Math.random() - 0.5) * 5);
    this.broke = 0;
  }

  update(dt: number): void {
    this.popped += dt;
    this.broke += dt;
    this.pop.visible = this.popped < POP_SECONDS;
    if (this.pop.visible) {
      const left = 1 - this.popped / POP_SECONDS;
      this.pop.scale.setScalar(1.005 + 0.2 * Math.sin(left * Math.PI * 0.75));
      this.pop.material.opacity = 0.75 * left;
    }
    this.chips.visible = this.broke < CHIP_SECONDS;
    if (!this.chips.visible) return;
    const t = this.broke;
    this.speeds.forEach((v, i) => {
      this.piece.position.set(v.x * (0.06 + t), v.y * t - (GRAVITY * t * t) / 2, v.z * (0.06 + t));
      this.piece.rotation.set(t * v.z * 3, i, t * v.x * 3);
      this.piece.scale.setScalar(0.2 * (1 - t / CHIP_SECONDS));
      this.piece.updateMatrix();
      this.chips.setMatrixAt(i, this.piece.matrix);
    });
    this.chips.instanceMatrix.needsUpdate = true;
  }
}
