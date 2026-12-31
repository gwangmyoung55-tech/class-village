import * as THREE from 'three';
import { ITEMS, outfitOf, type Slot } from '../shared/items';
import type { Look } from '../shared/protocol';
import type { Piece } from './characterShapes';
import { ball, both, box, cut, isFar, merge, part, WHITE, type V3 } from './softShapes';

/** 옷가게 옷의 번호 */
export const [RAINCOAT, DINO, HANBOK] = [0, 1, 2].map(outfitOf);

type Shapes = THREE.BufferGeometry[];
const DARK = 0x33262a;
const GOLD = 0xffd034;
const RED = 0xe8604c;
const BLUE = 0x3f7fe0;

/** 옷에 달린 모자. 얼굴은 열고 뒤통수는 목까지 감싼다 */
const hood = () =>
  part(new THREE.SphereGeometry(1, cut(16, 8), cut(9, 5), 0, Math.PI * 2, 0, Math.PI * 0.62), WHITE, [0, 1.27, 0.03], [0.53, 0.52, 0.55], [0.66, 0, 0]);
/** 멀리서는 보이지 않는 것 */
const near = (make: () => Shapes): Shapes => (isFar() ? [] : make());
const dome = (color: number, at: V3, size: V3, tilt = 0) =>
  part(new THREE.SphereGeometry(1, cut(13, 7), cut(5, 3), 0, Math.PI * 2, 0, Math.PI / 2), color, at, size, [tilt, 0, 0]);
/** 챙. 가운데가 뚫려 있어도 머리에 가려 보이지 않는다 */
const brim = (color: number, inner: number, outer: number, y: number, drop = 0, tilt = 0.08) =>
  part(new THREE.CylinderGeometry(inner, outer, 0.03 + drop, cut(18, 9), 1, drop > 0), color, [0, y, 0.05], [1, 1, 1], [tilt, 0, 0]);
/** 모자 띠 */
const band = (color: number, radius: number, height: number, y: number, tilt: number) =>
  part(new THREE.CylinderGeometry(radius, radius * 1.03, height, cut(14, 8), 1, true), color, [0, y, 0.06], [1, 1, 0.96], [tilt, 0, 0]);
const ring = (color: number, radius: number, thick: number, at: V3, turn: V3 = [0, 0, 0]) =>
  part(new THREE.TorusGeometry(radius, thick, cut(4, 3), cut(12, 8)), color, at, [1, 1, 1], turn);
const cone = (color: number, radius: number, height: number, at: V3, turn: V3 = [0, 0, 0]) =>
  part(new THREE.ConeGeometry(radius, height, 4), color, at, [1, 1, 1], turn);
const line = (color: number, from: V3, to: V3) => {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
  return part(new THREE.CylinderGeometry(0.008, 0.008, a.distanceTo(b), 3, 1, true), color, a.add(b).multiplyScalar(0.5).toArray(), [1, 1, 1], [turn.x, turn.y, turn.z]);
};
function star(color: number, outer: number, inner: number, at: V3, turn: V3) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer;
    const t = Math.PI / 2 + (i * Math.PI) / 5;
    shape[i ? 'lineTo' : 'moveTo'](r * Math.cos(t), r * Math.sin(t));
  }
  return part(new THREE.ShapeGeometry(shape).rotateY(Math.PI), color, at, [1, 1, 1], turn);
}

const tiny: [number, number] = [6, 4];

/** 소품 번호마다의 모양. 옷(0~2)은 옷 조각에 더하는 장식이다. */
export const ITEM_SHAPES: Record<number, () => Shapes> = {
  3: () => [brim(0xf0cf7a, 0.62, 0.66, 1.52), dome(0xf0cf7a, [0, 1.52, 0.06], [0.42, 0.3, 0.4], 0.08), ...near(() => [band(RED, 0.425, 0.07, 1.56, 0.08)])],
  4: () => [
    dome(BLUE, [0, 1.42, 0.06], [0.5, 0.42, 0.47], 0.12),
    ...near(() => [ring(WHITE, 0.485, 0.07, [0, 1.45, 0.055], [Math.PI / 2 + 0.12, 0, 0])]),
    ball(WHITE, [0, 1.86, 0.1], [0.11, 0.11, 0.11], undefined, tiny),
  ],
  5: () => both((k) => [
    ball(WHITE, [k * 0.17, 1.82, 0.05], [0.085, 0.23, 0.06], [0, 0, -k * 0.2], [8, 6]),
    ...near(() => [ball(0xf7a9bd, [k * 0.17, 1.82, 0], [0.045, 0.16, 0.035], [0, 0, -k * 0.2], tiny)]),
  ]).flat(),
  6: () => [
    part(new THREE.CylinderGeometry(0.31, 0.29, 0.13, cut(14, 8)), GOLD, [0, 1.67, 0.04]),
    ...Array.from({ length: isFar() ? 4 : 7 }, (_, i) => {
      const t = (i / (isFar() ? 4 : 7)) * Math.PI * 2 - Math.PI / 2;
      const [x, z] = [Math.cos(t), Math.sin(t)];
      return [cone(GOLD, 0.075, 0.17, [x * 0.28, 1.8, 0.04 + z * 0.28]), ...near(() => [part(new THREE.OctahedronGeometry(0.04), i % 2 ? BLUE : RED, [x * 0.31, 1.68, 0.04 + z * 0.31])])];
    }).flat(),
  ],
  7: () => [
    ...both((k) => part(new THREE.TorusGeometry(0.098, 0.014, 3, cut(10, 6)), DARK, [k * 0.16, 1.17, -0.41], [1, 1, 1], [0, -k * 0.3, 0])),
    ...near(() => [box(DARK, [0.1, 0.02, 0.02], [0, 1.18, -0.425]), ...both((k) => box(DARK, [0.02, 0.02, 0.36], [k * 0.35, 1.19, -0.22], [0, k * 0.55, 0]))]),
  ],
  8: () => [
    ...both((k) => star(0xf0579a, 0.15, 0.085, [k * 0.165, 1.17, -0.43], [0, -k * 0.25, 0])),
    ...near(() => [
      ...both((k) => star(0x5b2a55, 0.1, 0.055, [k * 0.165, 1.17, -0.437], [0, -k * 0.25, 0])),
      box(0xf0579a, [0.12, 0.03, 0.02], [0, 1.18, -0.415]),
      ...both((k) => box(0xf0579a, [0.02, 0.02, 0.3], [k * 0.37, 1.19, -0.2], [0, k * 0.45, 0])),
    ]),
  ],
  9: () => [
    ball(RED, [0, 0.64, 0.29], [0.22, 0.24, 0.13], undefined, [9, 7]),
    ...near(() => [box(0xc94a38, [0.27, 0.13, 0.08], [0, 0.55, 0.38]), box(GOLD, [0.05, 0.05, 0.03], [0, 0.62, 0.42]), ring(0xc94a38, 0.06, 0.015, [0, 0.88, 0.27])]),
  ],
  10: () => [
    ball(0xb98252, [0, 0.56, 0.28], [0.18, 0.19, 0.12], undefined, [7, 5]),
    ball(0xb98252, [0, 0.78, 0.3], [0.16, 0.14, 0.12], undefined, [7, 5]),
    ...near(() => [
      ...both((k) => part(new THREE.OctahedronGeometry(1, 0), 0xb98252, [k * 0.12, 0.9, 0.3], [0.06, 0.06, 0.04])),
      ...both((k) => box(DARK, [0.03, 0.036, 0.02], [k * 0.055, 0.81, 0.412])),
      ...both((k) => part(new THREE.OctahedronGeometry(1, 0), 0xb98252, [k * 0.17, 0.45, 0.32], [0.07, 0.08, 0.07])),
      ball(0xf0d9b8, [0, 0.75, 0.405], [0.06, 0.045, 0.03], undefined, [5, 4]),
    ]),
  ],
  11: () => [
    ...both((k) => ball(0x7ec8f5, [k * 0.32, 0.92, 0.27], [0.28, 0.24, 0.02], [0, k * 0.3, k * 0.5], isFar() ? [5, 4] : [9, 5])),
    ...near(() => [
      ...both((k) => ball(0xf7a9d0, [k * 0.26, 0.56, 0.27], [0.2, 0.17, 0.02], [0, k * 0.3, -k * 0.4], [6, 4])),
      ball(0x6b5a9a, [0, 0.74, 0.25], [0.035, 0.2, 0.035], undefined, [5, 4]),
    ]),
  ],
  12: () => [
    brim(0x5d8f6b, 0.42, 0.6, 1.5, 0.13), dome(0x6fa67d, [0, 1.54, 0.06], [0.44, 0.27, 0.42], 0.08),
    ...near(() => [ball(0x4db3dc, [0.26, 1.62, -0.29], [0.09, 0.05, 0.03], [0, -0.6, 0.2], tiny), cone(0x4db3dc, 0.045, 0.07, [0.345, 1.64, -0.21], [0, 0, 1.6])]),
  ],
  13: () => [
    dome(0xffc22e, [0, 1.45, 0.05], [0.49, 0.41, 0.47], 0.08), brim(0xffc22e, 0.52, 0.54, 1.46),
    ...near(() => [part(new THREE.TorusGeometry(0.44, 0.035, 3, 10, Math.PI), WHITE, [0, 1.44, 0.05], [1, 0.95, 1], [0, Math.PI / 2, 0])]),
  ],
  14: () => [
    brim(0xa9794a, 0.62, 0.64, 1.5), dome(0xa9794a, [0, 1.5, 0.06], [0.42, 0.38, 0.39], 0.08),
    ...near(() => [band(0x5a3a22, 0.42, 0.075, 1.55, 0.08), ball(GOLD, [0, 1.56, -0.38], [0.05, 0.05, 0.02], undefined, [5, 4])]),
  ],
  // 이름표와 앞길을 가리지 않게 오른쪽에 낮게 띄운다
  15: () => ([[[0.52, 1.42, 0.4], RED], [[0.8, 1.52, 0.3], GOLD], [[0.66, 1.74, 0.42], BLUE]] as [V3, number][]).flatMap(([at, color]) => [
    isFar() ? part(new THREE.IcosahedronGeometry(1), color, at, [0.15, 0.18, 0.15]) : ball(color, at, [0.15, 0.18, 0.15], undefined, [7, 5]),
    ...near(() => [line(WHITE, [0.05, 0.7, 0.26], [at[0], at[1] - 0.18, at[2]])]),
  ]),
};
const bare = (look: Look) => look.hat < 0;

/** 옷가게 옷의 장식과 걸치는 소품 */
export function itemPieces(): Piece[] {
  const pieces: Piece[] = [
    // 모자를 쓰면 옷에 달린 모자는 벗는다
    { name: 'coat-hood', geometry: hood(), tint: 'robe', joint: 'upper', wears: (l) => (l.outfit === RAINCOAT || l.outfit === DINO) && bare(l) },
    { name: 'boots', geometry: ball(RED, [0, -0.325, -0.03], [0.125, 0.1, 0.17]), tint: 'own', joint: 'leg', wears: (l) => l.outfit === RAINCOAT },
    { name: 'dino-tail', geometry: cone(0x7ccf73, 0.13, 0.42, [0, 0.42, 0.36], [1.9, 0, 0]), tint: 'own', joint: 'lower', wears: (l) => l.outfit === DINO },
    {
      name: 'hanbok-top', tint: 'own', joint: 'upper', wears: (l) => l.outfit === HANBOK,
      geometry: merge([
        part(new THREE.CylinderGeometry(0.17, 0.285, 0.27, cut(14, 8), 1, true), 0xfff3d6, [0, 0.745, 0], [1, 1, 0.9]),
        ...near(() => [
          ...both((k) => box(0x3f6fc0, [0.035, 0.18, 0.02], [k * 0.045, 0.78, -0.205], [0.4, 0, k * 0.42])),
          box(0x3f6fc0, [0.045, 0.3, 0.02], [0.035, 0.55, -0.265], [0.2, 0, 0.1]),
          box(0x3f6fc0, [0.045, 0.24, 0.02], [-0.03, 0.58, -0.26], [0.2, 0, -0.16]),
        ]),
      ]),
    },
    ...Object.entries(ITEM_SHAPES).map(([key, make]): Piece => {
      const item = Number(key);
      const slot = ITEMS[item].slot as Slot;
      return { name: `item-${item}`, geometry: merge(make()), tint: 'own', joint: slot === 'back' ? 'back' : 'upper', wears: (l) => l[slot] === item };
    }),
  ];
  if (isFar()) return pieces;
  return [
    ...pieces,
    { name: 'coat-buttons', geometry: merge([0.72, 0.58, 0.44].map((y) => ball(WHITE, [0, y, -0.205 - (0.72 - y) * 0.27], [0.026, 0.026, 0.02], undefined, [5, 4]))), tint: 'own', joint: 'upper', wears: (l) => l.outfit === RAINCOAT },
    { name: 'dino-belly', geometry: ball(0xdff5c8, [0, 0.55, -0.13], [0.17, 0.22, 0.14], [0.15, 0, 0]), tint: 'own', joint: 'upper', wears: (l) => l.outfit === DINO },
    {
      name: 'dino-face', tint: 'own', joint: 'upper', wears: (l) => l.outfit === DINO && bare(l),
      geometry: merge([
        ...both((k) => ball(WHITE, [k * 0.2, 1.73, -0.2], [0.075, 0.085, 0.05], undefined, tiny)),
        ...both((k) => ball(DARK, [k * 0.2, 1.73, -0.245], [0.035, 0.045, 0.02], undefined, [5, 4])),
        ...[0, 1, 2, 3].map((i) => cone(0xffb13d, 0.075, 0.16, [0, 1.84 - i * 0.03 - i * i * 0.035, 0.12 + i * 0.15], [i * 0.35 + 0.2, 0, 0])),
      ]),
    },
  ];
}
