import * as THREE from 'three';
import { HAIRS, SHIRTS, startLook } from '../shared/looks';
import type { Mover } from '../shared/movement';
import type { Look } from '../shared/protocol';
import { ARM_SPLAY, DRESS, EYE_Y, FAR_PIECES, HIP, isPair, PIECES, SHOULDER, SKIN, type Piece } from './characterShapes';
import { DINO, HANBOK, RAINCOAT } from './itemShapes';

const PANTS = [0x34405e, 0x6a4b3a, 0x4d5a88];
const YELLOW = 0xffd23f;
const GREEN = 0x7ccf73;
const CREAM = 0xfff3d6;
/** 옷가게 옷의 색. 없으면 고른 옷 색 */
const ROBE: Record<number, number> = { [RAINCOAT]: YELLOW, [DINO]: GREEN };
const SLEEVE: Record<number, number> = { ...ROBE, [HANBOK]: CREAM };
const LEG: Record<number, number> = { [DRESS]: SKIN, [DINO]: GREEN, [HANBOK]: 0xffffff };
/** 뒷머리가 긴 머리 모양이면 등의 소품을 뒤로 물린다 */
const BEHIND = [0, 0.1, 0, 0.06, 0.08, 0.18];
const SWING = 0.6;
/** 이보다 멀면 면이 적은 몸으로 그린다 */
const NEAR = 12;
const ALL = [...PIECES, ...FAR_PIECES];
const BLINK = 0.12;

/** mesh는 ALL에서 몇 번째 조각인지 */
type Worn = { mesh: number; piece: Piece; color: THREE.Color };
type Body = {
  at: Mover;
  /** 그림자만 남기고 몸을 숨길 수 있다 */
  shown: 'all' | 'shadow' | 'none';
  walked: number;
  /** 팔다리를 흔드는 크기. 멈출 때 뚝 서지 않게 한다 */
  swing: number;
  /** 등의 소품을 뒤로 물리는 거리 */
  behind: number;
  near: Worn[];
  far: Worn[];
};

/** 모든 캐릭터를 한꺼번에 그린다. 조각 하나를 모든 사람 몫만큼 한 번에 그린다. */
export class Characters {
  readonly object = new THREE.Group();
  private readonly meshes: THREE.InstancedMesh[];
  private readonly shadows: THREE.InstancedMesh;
  private readonly bodies: Body[];
  private time = 0;

  constructor(private readonly count: number) {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.meshes = ALL.map((p) => new THREE.InstancedMesh(p.geometry, material, count * (isPair(p) ? 2 : 1)));
    this.shadows = new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.42, 16).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x1d3a1a, transparent: true, opacity: 0.25, depthWrite: false }),
      count,
    );
    for (const mesh of [...this.meshes, this.shadows]) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.object.add(mesh);
    }
    this.bodies = Array.from({ length: count }, (_, i) => ({
      at: { x: 0, z: 0, heading: 0 }, shown: 'none', walked: i, swing: 0, behind: 0, near: [], far: [],
    }));
    for (let i = 0; i < count; i++) this.setLook(i, startLook(i));
  }

  setLook(i: number, look: Look): void {
    const pants = PANTS[i % PANTS.length];
    const colors = {
      own: 0xffffff,
      hair: HAIRS[look.hair],
      shirt: SHIRTS[look.shirt],
      pants,
      leg: LEG[look.outfit] ?? pants,
      robe: ROBE[look.outfit] ?? SHIRTS[look.shirt],
      sleeve: SLEEVE[look.outfit] ?? SHIRTS[look.shirt],
    };
    this.bodies[i].behind = BEHIND[look.style];
    const worn = ALL.flatMap((piece, mesh): Worn[] =>
      piece.wears(look) ? [{ mesh, piece, color: new THREE.Color(colors[piece.tint]) }] : []);
    this.bodies[i].near = worn.filter((w) => w.mesh < PIECES.length);
    this.bodies[i].far = worn.filter((w) => w.mesh >= PIECES.length);
  }

  /** 마을에 없는 사람 */
  hide(i: number): void {
    this.bodies[i].shown = 'none';
  }

  /** 그림자만 남기고 몸을 숨긴다 */
  hideBody(i: number): void {
    this.bodies[i].shown = 'shadow';
  }

  /** moved는 이번 프레임에 걸은 거리 */
  place(i: number, at: Mover, moved: number): void {
    const body = this.bodies[i];
    body.at = { x: at.x, z: at.z, heading: at.heading };
    body.shown = 'all';
    body.walked += moved;
    body.swing += ((moved === 0 ? 0 : SWING) - body.swing) * 0.3;
  }

  /** 화면에 보이는 사람만 그릴 준비를 한다. calm이면 튀거나 숨 쉬거나 깜빡이지 않는다. */
  commit(dt: number, calm: boolean, camera?: THREE.Camera): void {
    this.time += dt;
    for (const mesh of [...this.meshes, this.shadows]) mesh.count = 0;
    if (camera) {
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    }
    this.bodies.forEach((body, i) => {
      const { x, z } = body.at;
      if (body.shown === 'none') return;
      if (camera && !frustum.intersectsSphere(around.set(center.set(x, 0.95, z), 1.2))) return;
      add(this.shadows, local.makeTranslation(x, 0.02, z));
      if (body.shown === 'all') this.draw(body, i, calm, !camera || camera.position.distanceTo(center) < NEAR ? body.near : body.far);
    });
    for (const mesh of [...this.meshes, this.shadows]) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  private draw(body: Body, i: number, calm: boolean, pieces: Worn[]): void {
    const { at, walked, swing } = body;
    const angle = Math.sin(walked * 4) * swing;
    const walking = swing / SWING;
    const hop = calm ? 0 : Math.abs(Math.cos(walked * 4)) * 0.06 * walking;
    const breath = calm ? 0 : Math.sin(this.time * 2.2 + i) * 0.01 * (1 - walking);
    // 사람마다 다른 때에 3~5초마다 깜빡인다
    const shut = !calm && (this.time + i * 1.7) % (3 + (i % 5) * 0.5) < BLINK;
    base.makeRotationY(-at.heading).setPosition(at.x, hop, at.z);
    for (const { mesh, piece, color } of pieces) {
      const target = this.meshes[mesh];
      if (isPair(piece)) {
        const [x, y, z] = piece.joint === 'leg' ? HIP : SHOULDER;
        for (const side of [-1, 1]) {
          // 같은 쪽 팔과 다리는 서로 반대로 흔들린다
          local.makeRotationX(angle * (piece.joint === 'leg' ? -side : side));
          if (piece.joint === 'arm') local.multiply(turn.makeRotationZ(side * ARM_SPLAY));
          local.setPosition(side * x, y + (piece.joint === 'arm' ? breath : 0), z);
          add(target, local.premultiply(base), color);
        }
        continue;
      }
      if (piece.joint === 'eyes') local.makeScale(1, shut ? 0.12 : 1, 1).setPosition(0, EYE_Y + breath, 0);
      else local.makeTranslation(0, piece.joint === 'lower' ? 0 : breath, piece.joint === 'back' ? body.behind : 0);
      add(target, local.premultiply(base), color);
    }
  }

  get size(): number {
    return this.count;
  }
}

function add(mesh: THREE.InstancedMesh, matrix: THREE.Matrix4, color?: THREE.Color): void {
  mesh.setMatrixAt(mesh.count, matrix);
  if (color) mesh.setColorAt(mesh.count, color);
  mesh.count++;
}

const base = new THREE.Matrix4();
const local = new THREE.Matrix4();
const turn = new THREE.Matrix4();
const view = new THREE.Matrix4();
const frustum = new THREE.Frustum();
const around = new THREE.Sphere();
const center = new THREE.Vector3();
