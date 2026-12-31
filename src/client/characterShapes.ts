import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Look } from '../shared/protocol';

type V3 = [number, number, number];
/** 사람마다 다른 색을 어디에 칠하는지. own은 조각에 정해진 색 그대로 */
export type Tint = 'own' | 'hair' | 'shirt' | 'pants' | 'leg';
/** 어떻게 움직이는지. upper는 숨 쉴 때 오르내리는 윗몸 */
export type Joint = 'leg' | 'arm' | 'eyes' | 'upper' | 'lower';
export type Piece = {
  name: string;
  geometry: THREE.BufferGeometry;
  tint: Tint;
  joint: Joint;
  wears: (look: Look) => boolean;
};

/** 다리와 팔이 도는 축. 왼쪽은 x가 반대다. */
export const HIP: V3 = [0.12, 0.42, 0];
export const SHOULDER: V3 = [0.235, 0.8, 0];
export const ARM_SPLAY = 0.37;
export const EYE_Y = 1.17;
const EYE_X = 0.155;
const EYE = 0x3a2622;
/** 소품을 걸칠 자리 */
export const SLOTS: Record<'hat' | 'face' | 'back', V3> = { hat: [0, 1.6, 0.04], face: [0, EYE_Y, -0.4], back: [0, 0.68, 0.22] };

const [TEE, HOODIE, OVERALLS, DRESS] = [0, 1, 2, 3];
const WHITE = 0xffffff;
export const SKIN = 0xf3c6a0;
const HEAD: V3 = [0.42, 0.37, 0.39];
const HEAD_Y = 1.2;

/** 멀리 있는 사람을 만드는 동안에는 면을 줄인다 */
let far = false;
const cut = (n: number, least: number) => (far ? Math.max(least, Math.round(n * 0.55)) : n);

function part(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, at: V3 = [0, 0, 0], size: V3 = [1, 1, 1], turn: V3 = [0, 0, 0]) {
  const g = geometry.index ? geometry : geometry.toNonIndexed();
  g.deleteAttribute('uv');
  g.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size)));
  const { r, g: green, b } = new THREE.Color(color);
  const colors = new Float32Array(g.getAttribute('position').count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([r, green, b], i);
  return g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}
const ball = (color: number, at: V3, size: V3, turn?: V3, detail: [number, number] = [8, 6]) =>
  part(new THREE.SphereGeometry(1, cut(detail[0], 5), cut(detail[1], 4)), color, at, size, turn);
const stick = (color: number, r: number, length: number, at: V3, turn?: V3) =>
  part(new THREE.CapsuleGeometry(r, length, cut(2, 1), cut(8, 5)), color, at, [1, 1, 1], turn);
const turned = (points: [number, number][], color: number, size: V3) =>
  part(new THREE.LatheGeometry(new THREE.SplineCurve(points.map((p) => new THREE.Vector2(...p))).getPoints(cut(7, 5)), cut(13, 8)), color, [0, 0, 0], size);
const box = (color: THREE.ColorRepresentation, size: V3, at: V3, turn?: V3) => part(new THREE.BoxGeometry(1, 1, 1), color, at, size, turn);
const both = <T>(make: (side: 1 | -1) => T): T[] => [make(-1), make(1)];

/** 얼굴 앞면의 깊이. 눈과 볼을 얼굴에 붙인다 */
const faceZ = (x: number, y: number) =>
  -HEAD[2] * Math.sqrt(Math.max(0, 1 - (x / HEAD[0]) ** 2 - ((y - HEAD_Y) / HEAD[1]) ** 2));

function head() {
  const skull = ball(SKIN, [0, HEAD_Y, 0], HEAD, undefined, [16, 10]);
  // 멀리서는 깜빡임이 보이지 않아 눈을 머리에 붙여 둔다
  if (far) return [skull, ...both((k) => ball(EYE, [k * EYE_X, EYE_Y, faceZ(EYE_X, EYE_Y) + 0.02], [0.055, 0.08, 0.04]))];
  return [
    skull,
    ...both((k) => ball(SKIN, [k * 0.41, 1.15, 0.02], [0.05, 0.075, 0.06], undefined, [6, 4])),
    ...both((k) => ball(0xf29a8c, [k * 0.245, 1.07, faceZ(0.245, 1.07) + 0.006], [0.05, 0.034, 0.01], [0, -k * 0.65, 0], [8, 4])),
    part(new THREE.TorusGeometry(0.034, 0.0095, 3, 7, Math.PI), 0xa8473f, [0, 1.075, faceZ(0, 1.075) - 0.003], [1, 0.8, 1], [0, 0, Math.PI]),
  ];
}
function eyes() {
  const x = EYE_X;
  const z = faceZ(x, EYE_Y);
  // 깜빡일 때 눈높이를 축으로 납작해지도록 눈높이를 0으로 둔다
  return both((k) => [
    ball(EYE, [k * x, 0, z + 0.004], [0.052, 0.078, 0.022], [0, -k * 0.35, 0], [10, 6]),
    ball(WHITE, [k * x + 0.018, 0.03, z - 0.018], [0.018, 0.024, 0.008], undefined, [6, 4]),
    ball(WHITE, [k * x - 0.018, -0.03, z - 0.017], [0.009, 0.012, 0.006], undefined, [5, 4]),
  ]).flat();
}

const cap = (at: V3 = [0, 1.275, 0.06], size: V3 = [0.455, 0.405, 0.425]) => ball(WHITE, at, size, undefined, [14, 9]);
const bangs = (list: [x: number, y: number, w: number, turn: number][]) =>
  list.map(([x, y, w, turn]) => ball(WHITE, [x, y, faceZ(x * 0.9, y) + 0.035], [w, 0.115, 0.07], [0.35, 0, turn]));
const EVEN_BANGS: Parameters<typeof bangs>[0] = [[-0.21, 1.39, 0.12, 0.1], [0, 1.4, 0.14, 0], [0.21, 1.39, 0.12, -0.1]];

function curls() {
  const COUNT = far ? 16 : 24;
  return Array.from({ length: COUNT }, (_, i): V3 => {
    const y = 1 - (2 * (i + 0.5)) / COUNT;
    const r = Math.sqrt(1 - y * y);
    return [r * Math.cos(i * 2.39996), y, r * Math.sin(i * 2.39996)];
  })
    .filter(([, y, z]) => y > -0.62 && (z > -0.25 || y > 0.52))
    .map(([x, y, z]) => ball(WHITE, [x * 0.43, 1.3 + y * 0.36, 0.05 + z * 0.4], [0.155, 0.145, 0.155], undefined, [6, 4]));
}

/** 머리 모양. STYLE_NAMES와 차례가 같다. */
const HAIR: (() => THREE.BufferGeometry[])[] = [
  () => [
    cap([0, 1.32, 0.05], [0.45, 0.36, 0.415]),
    ...bangs([[-0.2, 1.41, 0.13, 0.5], [-0.03, 1.43, 0.14, 0.35], [0.16, 1.42, 0.14, 0.2]]),
    ball(WHITE, [0.05, 1.68, 0.02], [0.05, 0.1, 0.05], [0, 0, -0.5]),
    ball(WHITE, [-0.04, 1.67, 0.06], [0.045, 0.075, 0.045], [0, 0, 0.5]),
  ],
  () => [
    cap(), ...bangs(EVEN_BANGS),
    ...both((k) => ball(WHITE, [k * 0.375, 1.1, 0.03], [0.12, 0.25, 0.2], [0, 0, k * 0.08])),
    ball(WHITE, [0, 1.07, 0.24], [0.4, 0.25, 0.2], undefined, [12, 6]),
  ],
  () => [
    cap(), ...bangs([[-0.17, 1.41, 0.16, 0.45], [0.17, 1.41, 0.16, -0.45]]),
    ...both((k) => ball(WHITE, [k * 0.54, 1.13, 0.12], [0.12, 0.23, 0.12], [0, 0, k * 0.25], [9, 7])),
  ],
  () => [
    cap([0, 1.31, 0.05], [0.45, 0.37, 0.42]), ...bangs([[-0.14, 1.42, 0.2, 0.4], [0.2, 1.41, 0.13, -0.35]]),
    // 뒤에서도 꽁지가 머리 위로 솟아 보이게 높이 묶는다
    ball(WHITE, [0, 1.72, 0.4], [0.17, 0.15, 0.17], [-0.5, 0, 0], [9, 7]),
    ball(WHITE, [0, 1.42, 0.58], [0.16, 0.34, 0.13], [-0.18, 0, 0], [8, 7]),
    ball(WHITE, [0, 1.06, 0.62], [0.085, 0.17, 0.075], [0.15, 0, 0]),
  ],
  () => [cap(), ...curls()],
  () => [
    cap(), ...bangs(EVEN_BANGS),
    ball(WHITE, [0, 0.98, 0.25], [0.37, 0.44, 0.16], undefined, [12, 6]),
    ...both((k) => ball(WHITE, [k * 0.36, 1.02, 0.08], [0.1, 0.34, 0.13], [0, 0, k * 0.05])),
  ],
];

const merge = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts)!;
export const hairShape = (style: number) => merge(HAIR[style]());

const always = () => true;
const wearing = (...outfits: number[]) => (look: Look) => outfits.includes(look.outfit);
const DARKER = new THREE.Color().setScalar(0.72);
const YELLOW = 0xffd34d;

const makePieces = (): Piece[] => [
  { name: 'head', geometry: merge(head()), tint: 'own', joint: 'upper', wears: always },
  { name: 'eyes', geometry: merge(eyes()), tint: 'own', joint: 'eyes', wears: always },
  { name: 'leg', geometry: stick(WHITE, 0.095, 0.16, [0, -0.18, 0]), tint: 'leg', joint: 'leg', wears: always },
  { name: 'shoe', geometry: ball(0xfaf3e6, [0, -0.345, -0.03], [0.115, 0.08, 0.16]), tint: 'own', joint: 'leg', wears: always },
  { name: 'arm', geometry: merge([stick(SKIN, 0.055, 0.18, [0, -0.2, 0]), ball(SKIN, [0, -0.335, 0], [0.07, 0.075, 0.07])]), tint: 'own', joint: 'arm', wears: always },
  { name: 'short-sleeve', geometry: stick(WHITE, 0.07, 0.13, [0, -0.08, 0]), tint: 'shirt', joint: 'arm', wears: wearing(TEE, OVERALLS, DRESS) },
  { name: 'long-sleeve', geometry: stick(WHITE, 0.075, 0.23, [0, -0.13, 0]), tint: 'shirt', joint: 'arm', wears: wearing(HOODIE) },
  { name: 'top', geometry: turned([[0.001, 0.42], [0.22, 0.42], [0.26, 0.5], [0.235, 0.7], [0.16, 0.86], [0.001, 0.9]], WHITE, [1, 1, 0.82]), tint: 'shirt', joint: 'upper', wears: wearing(TEE, HOODIE, OVERALLS) },
  { name: 'hips', geometry: turned([[0.001, 0.3], [0.2, 0.3], [0.265, 0.38], [0.272, 0.5], [0.001, 0.52]], WHITE, [1, 1, 0.84]), tint: 'pants', joint: 'lower', wears: wearing(TEE, HOODIE, OVERALLS) },
  { name: 'dress', geometry: turned([[0.001, 0.3], [0.3, 0.3], [0.33, 0.34], [0.24, 0.6], [0.17, 0.84], [0.001, 0.9]], WHITE, [1, 1, 0.85]), tint: 'shirt', joint: 'upper', wears: wearing(DRESS) },
  {
    name: 'hood', tint: 'shirt', joint: 'upper', wears: wearing(HOODIE),
    geometry: merge([
      part(new THREE.TorusGeometry(0.17, 0.065, cut(5, 3), cut(12, 8)), WHITE, [0, 0.86, 0.03], [1.1, 1, 1], [Math.PI / 2 - 0.25, 0, 0]),
      ball(WHITE, [0, 0.8, 0.19], [0.2, 0.15, 0.1]),
      box(DARKER, [0.26, 0.12, 0.05], [0, 0.6, -0.195]),
    ]),
  },
  { name: 'strings', geometry: merge(both((k) => box(WHITE, [0.022, 0.1, 0.02], [k * 0.05, 0.74, -0.222]))), tint: 'own', joint: 'upper', wears: wearing(HOODIE) },
  {
    name: 'bib', tint: 'pants', joint: 'upper', wears: wearing(OVERALLS),
    geometry: merge([
      box(WHITE, [0.28, 0.19, 0.07], [0, 0.63, -0.185], [-0.1, 0, 0]),
      box(WHITE, [0.28, 0.16, 0.07], [0, 0.63, 0.19], [0.1, 0, 0]),
      ...both((k) => part(new THREE.TorusGeometry(0.19, 0.026, cut(4, 3), cut(10, 5), Math.PI), WHITE, [k * 0.1, 0.68, 0], [1, 1, 1], [0, Math.PI / 2, 0])),
    ]),
  },
  { name: 'buttons', geometry: merge(both((k) => ball(YELLOW, [k * 0.1, 0.68, -0.222], [0.025, 0.025, 0.015], undefined, [6, 4]))), tint: 'own', joint: 'upper', wears: wearing(OVERALLS) },
  ...HAIR.map((_, style): Piece => ({ name: `hair-${style}`, geometry: hairShape(style), tint: 'hair', joint: 'upper', wears: (look) => look.style === style })),
  { name: 'twin-ties', geometry: merge(both((k) => ball(WHITE, [k * 0.45, 1.33, 0.1], [0.075, 0.075, 0.075], undefined, [6, 5]))), tint: 'own', joint: 'upper', wears: (look) => look.style === 2 },
  { name: 'pony-tie', geometry: ball(YELLOW, [0, 1.6, 0.36], [0.13, 0.06, 0.13]), tint: 'own', joint: 'upper', wears: (look) => look.style === 3 },
];

export const PIECES = makePieces();
const SMALL = ['eyes', 'strings', 'buttons', 'twin-ties', 'pony-tie'];
/** 멀리 있는 사람의 몸. 면이 적고 작은 것이 없다. */
export const FAR_PIECES = ((far = true), makePieces()).filter((p) => !SMALL.includes(p.name));
far = false;

export const isPair = (piece: Piece) => piece.joint === 'leg' || piece.joint === 'arm';
export const trianglesOf = (look: Look, pieces = PIECES) =>
  pieces.filter((p) => p.wears(look)).reduce((sum, p) => sum + (p.geometry.index!.count / 3) * (isPair(p) ? 2 : 1), 0);
