import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isOpen, type Bridge } from '../shared/bridge';
import { BOOTH, FAR_SPOT, FISHING_SPOT, SHOP } from '../shared/fishing';
import type { Mover } from '../shared/movement';
import { RIVER } from '../shared/village';
import { FONT } from './nameTags';
import { box, WOOD, type Part } from './shapes';

/** 물고기 번호마다의 색 */
export const FISH_COLORS = [0x9fb4c0, 0xb98a4e, 0x5c5a66, 0xffb52e, 0xcfe3ea, 0xf07fa0];
/** 교환대 지붕 높이 */
export const BOOTH_TOP = 2.9;
const BOARD_H = 0.55;
const LEAP_SECONDS = 0.9;

/** 낚시터 발판, 광장의 교환대와 길 안내 팻말 */
export function places(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];
  // 강 양쪽 발판과 물가 난간
  for (const [spot, start, rail] of [[FISHING_SPOT, FISHING_SPOT.minX, RIVER.minX + 0.7], [FAR_SPOT, RIVER.maxX - 0.75, RIVER.maxX - 0.85]] as const) {
    const depth = spot.maxZ - spot.minZ;
    for (let i = 0; i < 7; i++) parts.push([start + i * 0.5, 0, spot.minZ, 0.44, 0.012, depth, 0xc99a5e]);
    for (const z of [spot.minZ, (spot.minZ + spot.maxZ) / 2, spot.maxZ]) parts.push([rail, -0.2, z - 0.1, 0.2, 0.9, 0.2, WOOD]);
    parts.push([rail + 0.05, 0.55, spot.minZ, 0.1, 0.1, depth, WOOD]);
  }

  const { minX: bx, maxX: ex, minZ: bz, maxZ: ez } = BOOTH;
  parts.push([bx, 0, bz, ex - bx, 1, ez - bz, 0xd9a866], [bx - 0.1, 1, bz - 0.1, ex - bx + 0.2, 0.12, ez - bz + 0.2, WOOD]);
  for (const x of [bx, ex - 0.15]) parts.push([x, 1, bz, 0.15, 1.7, 0.15, WOOD], [x, 1, ez - 0.15, 0.15, 1.7, 0.15, WOOD]);
  // 줄무늬 지붕
  for (let i = 0; i < 8; i++)
    parts.push([bx - 0.2 + i * 0.55, 2.7, bz - 0.3, 0.55, 0.16, ez - bz + 0.8, i % 2 ? 0xfff6e2 : 0xe0483e]);
  // 받을 수 있는 색 블록
  [0xe0483e, 0xffcf3f, 0x3fa65a, 0x3f7fe0, 0x8a5cc7, 0xf58ab3].forEach((color, i) =>
    parts.push([bx + 0.3 + i * 0.6, 1.12, ez - 0.75, 0.42, 0.42, 0.42, color]),
  );
  // 옷가게: 분홍 줄무늬 지붕과 옷걸이, 진열한 모자
  const { minX: sx, maxX: tx, minZ: sz, maxZ: tz } = SHOP;
  parts.push([sx, 0, sz, tx - sx, 1, tz - sz, 0xf3d9c0], [sx - 0.1, 1, sz - 0.1, tx - sx + 0.2, 0.12, tz - sz + 0.2, WOOD]);
  for (const x of [sx, tx - 0.15]) parts.push([x, 1, sz, 0.15, 1.7, 0.15, WOOD], [x, 1, tz - 0.15, 0.15, 1.7, 0.15, WOOD]);
  for (let i = 0; i < 8; i++) parts.push([sx - 0.2 + i * 0.55, 2.7, sz - 0.3, 0.55, 0.16, tz - sz + 0.8, i % 2 ? 0xfff6e2 : 0xf08bb4]);
  parts.push([sx + 0.15, 2, sz + 0.3, tx - sx - 0.3, 0.05, 0.05, WOOD]);
  [0xffd23f, 0x7ccf73, 0xe8604c, 0x3f7fe0, 0xb77be0].forEach((color, i) => parts.push([sx + 0.45 + i * 0.68, 1.35, sz + 0.22, 0.42, 0.62, 0.2, color]));
  [0xf0cf7a, 0x3f7fe0, 0xffd034, 0xa9794a].forEach((color, i) =>
    parts.push([sx + 0.4 + i * 0.9, 1.12, tz - 0.7, 0.5, 0.05, 0.5, color], [sx + 0.52 + i * 0.9, 1.17, tz - 0.58, 0.26, 0.16, 0.26, color]));
  // 길 안내와 낚시터 팻말 기둥
  parts.push([GUIDE.x - 0.07, 0, GUIDE.z - 0.12, 0.14, 1.5, 0.1, WOOD], [SPOT.x - 0.07, 0, SPOT.z - 0.05, 0.14, 1.24, 0.04, WOOD]);
  parts.push([FAR.x - 0.07, 0, FAR.z - 0.02, 0.14, 1.24, 0.04, WOOD], [BUILD.x + 0.02, 0, BUILD.z - 0.07, 0.04, 1.24, 0.14, WOOD]);
  group.add(new THREE.Mesh(mergeGeometries(parts.map(box)), new THREE.MeshLambertMaterial({ vertexColors: true })));

  group.add(
    board('색 블록 교환대', 3.2, (bx + ex) / 2, 2.35, ez + 0.02, true),
    board('옷가게', 2.2, (sx + tx) / 2, 2.35, tz + 0.02, true),
    board('낚시터 →', 2.4, GUIDE.x, 1.5, GUIDE.z),
    board('낚시터', 1.8, SPOT.x, 1.5, SPOT.z, true),
    board('강 건너 낚시터', 2.6, FAR.x, 1.5, FAR.z, true),
  );
  return group;
}
const GUIDE = { x: 10.5, z: -3 };
const SPOT = { x: 50.6, z: FISHING_SPOT.minZ - 0.5 };
const FAR = { x: 61.6, z: FAR_SPOT.maxZ + 0.5 };
const BUILD = { x: 51.2, z: -3.6 };

/** 글자판. back이면 뒤에서도 읽힌다. */
function board(text: string, width: number, x: number, y: number, z: number, back = false): THREE.Group {
  const canvas = document.createElement('canvas');
  canvas.height = 96;
  canvas.width = Math.round((96 * width) / BOARD_H);
  write(canvas, text);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const written = new THREE.MeshBasicMaterial({ map });
  const front = new THREE.Mesh(new THREE.PlaneGeometry(width, BOARD_H), written);
  const behind = new THREE.Mesh(
    new THREE.PlaneGeometry(width, BOARD_H).rotateY(Math.PI),
    back ? written : new THREE.MeshLambertMaterial({ color: WOOD }),
  );
  const group = new THREE.Group();
  group.add(front, behind);
  group.position.set(x, y, z);
  return group;
}

function write(canvas: HTMLCanvasElement, text: string): void {
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#fff6e2';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.strokeStyle = '#a9764a';
  g.lineWidth = 12;
  g.strokeRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#4a2f22';
  g.font = `700 58px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, canvas.width / 2, 52, canvas.width - 40);
}

/** 다리 앞에서 길을 바라보며 반이 모은 수를 알리는 팻말 */
export class BridgeSign {
  readonly object = board('함께 짓는 다리', 3.6, BUILD.x, 1.5, BUILD.z, true).rotateY(-Math.PI / 2);
  private text = '';

  show(bridge: Bridge): void {
    const text = isOpen(bridge) ? '우리 반이 지은 다리' : bridge.need ? `함께 짓는 다리 ${bridge.given}/${bridge.need}` : '함께 짓는 다리';
    if (text === this.text) return;
    this.text = text;
    const { map } = (this.object.children[0] as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>).material;
    write(map!.image as HTMLCanvasElement, text);
    map!.needsUpdate = true;
  }
}

/** wait: 기다림, bite: 찌가 가라앉음 */
export type Float = 'wait' | 'bite' | null;

/** 내 낚싯대와 줄, 찌, 잡혀서 튀어 오르는 물고기 */
export class Tackle {
  readonly object = new THREE.Group();
  private readonly gear = new THREE.Group();
  private readonly rod: THREE.Mesh;
  private readonly line: THREE.Line;
  private readonly bobber = new THREE.Group();
  private readonly ripple: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly fish: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  private leapFrom = -Infinity;
  private time = 0;
  float: Float = null;

  constructor() {
    this.rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.045, 1.9, 6).translate(0, 0.95, 0),
      new THREE.MeshLambertMaterial({ color: 0x6b4a2f }),
    );
    this.line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff }));
    this.line.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    this.line.frustumCulled = false;
    this.bobber.add(
      new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xe0483e })),
      new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xffffff })),
    );
    this.ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }),
    );
    this.gear.add(this.rod, this.line, this.bobber, this.ripple);
    const body = new THREE.SphereGeometry(0.28, 10, 8).scale(0.5, 0.8, 1.4);
    const tail = new THREE.ConeGeometry(0.24, 0.35, 4).rotateX(Math.PI / 2).scale(0.3, 1, 1).translate(0, 0, 0.5);
    this.fish = new THREE.Mesh(mergeGeometries([body, tail]), new THREE.MeshLambertMaterial());
    this.object.add(this.gear, this.fish);
  }

  leap(kind: number): void {
    this.fish.material.color.setHex(FISH_COLORS[kind]);
    this.leapFrom = this.time;
  }

  update(dt: number, player: Mover): void {
    this.time += dt;
    // 캐릭터 머리에 가리지 않게 오른쪽 앞에 던진다
    // 강 건너에서는 서쪽을 보므로 모두 뒤집는다
    const side = player.x < (RIVER.minX + RIVER.maxX) / 2 ? 1 : -1;
    const reach = side > 0 ? Math.max(player.x + 3.2, RIVER.minX + 2.6) : Math.min(player.x - 3.2, RIVER.maxX - 2.6);
    const water = { x: reach, z: player.z + side * 1.7 };
    this.gear.visible = this.float !== null;
    if (this.float) {
      const biting = this.float === 'bite';
      const bob = biting ? -0.16 + Math.sin(this.time * 25) * 0.05 : 0.04 + Math.sin(this.time * 3) * 0.04;
      this.bobber.position.set(water.x, bob, water.z);
      const wave = (this.time * (biting ? 2.5 : 0.6)) % 1;
      this.ripple.position.set(water.x, 0.03, water.z);
      this.ripple.scale.setScalar(0.2 + wave * (biting ? 1.2 : 0.5));
      this.ripple.material.opacity = (1 - wave) * 0.9;
      this.rod.position.set(player.x + side * 0.25, 0.75, player.z + side * 0.32);
      this.rod.rotation.x = side * 0.4;
      this.rod.rotation.z = side * (biting ? -1.15 : -0.85);
      const tip = this.rod.localToWorld(new THREE.Vector3(0, 1.9, 0));
      const points = this.line.geometry.attributes.position;
      points.setXYZ(0, tip.x, tip.y, tip.z);
      points.setXYZ(1, water.x, bob + 0.15, water.z);
      points.needsUpdate = true;
    }
    const t = (this.time - this.leapFrom) / LEAP_SECONDS;
    this.fish.visible = t < 1;
    if (t < 1) {
      this.fish.position.set(water.x + (player.x - water.x) * t, 0.8 * t + Math.sin(t * Math.PI) * 2.2, water.z + (player.z - water.z) * t);
      this.fish.rotation.set(t * 9, (side * Math.PI) / 2, 0);
    }
  }
}
