import * as THREE from 'three';

/** 톡 누른 곳, 걸어가는 동안 땅에 보이는 동그라미 */
export class GoalMark {
  readonly object = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.42, 28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }),
  );
  private time = 0;

  constructor() {
    this.object.visible = false;
  }

  show(at: { x: number; z: number } | null): void {
    this.object.visible = at !== null;
    if (at) this.object.position.set(at.x, 0.05, at.z);
    this.time = 0;
  }

  update(dt: number): void {
    this.time += dt;
    this.object.scale.setScalar(1 + 0.6 * Math.exp(-this.time * 8) + 0.08 * Math.sin(this.time * 6));
  }
}
