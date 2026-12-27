import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isOpen, type Bridge } from '../shared/bridge';
import { RIVER } from '../shared/village';
import { box, WOOD, type Part } from './shapes';

const LENGTH = RIVER.maxX - RIVER.minX;
const STEP = 0.5;
const HALF = 1.5;
const INDICES_PER_BOX = 36;

/** 보탠 블록만큼 자라는 다리. 조각을 짓는 순서대로 늘어놓고 앞에서부터 그린다. */
export class BridgeModel {
  readonly object = new THREE.Group();
  private readonly bridge: THREE.Mesh;
  private readonly fence: THREE.Mesh;
  private readonly start: number;
  private readonly unfinished: number;

  constructor() {
    const { parts, start, unfinished } = pieces();
    this.start = start;
    this.unfinished = unfinished;
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.bridge = new THREE.Mesh(mergeGeometries(parts.map(box)), material);
    this.fence = new THREE.Mesh(mergeGeometries(fence().map(box)), material);
    this.object.add(this.bridge, this.fence);
  }

  show(bridge: Bridge): void {
    const open = isOpen(bridge);
    const grown = this.start + Math.ceil(((this.unfinished - this.start) * bridge.given) / Math.max(1, bridge.need));
    this.bridge.geometry.setDrawRange(0, open ? Infinity : grown * INDICES_PER_BOX);
    this.fence.visible = !open;
  }
}

/** 완성되기 전에는 건널 수 없다는 것을 알리는 입구의 빨갛고 흰 울타리 */
function fence(): Part[] {
  const x = RIVER.minX + 0.15;
  const parts: Part[] = [-1.2, 1.1].map((z) => [x, 0, z, 0.1, 1, 0.1, WOOD]);
  for (const y of [0.4, 0.75])
    for (let i = 0; i < 7; i++) parts.push([x - 0.06, y, -HALF + 0.03 + i * 0.42, 0.06, 0.2, 0.42, i % 2 ? 0xfff6e2 : 0xe0483e]);
  return parts;
}

/** start는 처음부터 있는 짓다 만 조각 수. unfinished는 완성되기 전까지 그릴 조각 수. 바닥 마지막 줄과 깃발은 완성될 때 놓는다. */
function pieces(): { parts: Part[]; start: number; unfinished: number } {
  const parts: Part[] = [];
  const at = (from: number, to: number, step: number) => {
    const list = [];
    for (let x = from; x <= to + 0.001; x += step) list.push(RIVER.minX + x);
    return list;
  };
  // 건널 수 있을 것처럼 보이지 않도록 바닥을 난간보다 나중에 놓는다. 바닥은 땅과 높이가 같아야 발이 묻히지 않는다.
  for (const x of at(1, LENGTH - 1, 2)) for (const z of [-HALF, HALF - 0.3]) parts.push([x, -0.5, z, 0.3, 0.4, 0.3, 0x8a5f3d]);
  for (const x of at(0, LENGTH, 2)) for (const z of [-HALF - 0.1, HALF - 0.1]) parts.push([x - 0.1, -0.2, z, 0.2, 1.3, 0.2, WOOD]);
  const floor = (from: number, to: number) => {
    for (const x of at(from, to, STEP)) for (let i = 0; i < 3; i++) parts.push([x, -0.1, -HALF + i, 0.45, 0.112, 0.98, i % 2 ? 0xd3a567 : 0xc99a5e]);
  };
  floor(0, 1.5);
  const start = parts.length;
  for (const y of [0.5, 0.95])
    for (const x of at(0, LENGTH - 2, 2)) for (const z of [-HALF - 0.05, HALF - 0.05]) parts.push([x, y, z, 2, 0.1, 0.1, WOOD]);
  floor(2, LENGTH - STEP);
  const unfinished = parts.length - 3;
  const flags = [0xe0483e, 0xffcf3f, 0x3fa65a, 0x3f7fe0, 0x8a5cc7, 0xf58ab3];
  at(0.35, LENGTH - 0.5, STEP).forEach((x, i) => {
    for (const z of [-HALF - 0.04, HALF - 0.04]) parts.push([x, 0.68, z, 0.24, 0.26, 0.08, flags[i % flags.length]]);
  });
  return { parts, start, unfinished };
}
