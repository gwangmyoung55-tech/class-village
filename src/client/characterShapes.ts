import * as THREE from 'three';
import type { Look } from '../shared/protocol';
import { DINO, HANBOK, itemPieces, RAINCOAT } from './itemShapes';
import { ball, both, box, cut, isFar, makeFar, merge, part, stick, turned, WHITE, type V3 } from './softShapes';

/** 사람마다 다른 색을 어디에 칠하는지. own은 조각에 정해진 색 그대로 */
export type Tint = 'own' | 'hair' | 'shirt' | 'pants' | 'leg' | 'robe' | 'sleeve';
/** 어떻게 움직이는지. upper는 숨 쉴 때 오르내리는 윗몸, back은 머리 모양에 따라 뒤로 물러나는 등의 소품 */
export type Joint = 'leg' | 'arm' | 'eyes' | 'upper' | 'lower' | 'back';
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

const [TEE, HOODIE, OVERALLS] = [0, 1, 2];
export const DRESS = 3;
const BUNNY = 5;
/** 모자나 옷에 달린 모자가 머리 위를 덮는지. 토끼 머리띠는 덮지 않는다. */
const inHood = (look: Look) => look.hat < 0 && (look.outfit === RAINCOAT || look.outfit === DINO);
const coversHead = (look: Look) => (look.hat >= 0 && look.hat !== BUNNY) || inHood(look);
export const SKIN = 0xf3c6a0;
const HEAD: V3 = [0.42, 0.37, 0.39];
const HEAD_Y = 1.2;

/** 얼굴 앞면의 깊이. 눈과 볼을 얼굴에 붙인다 */
const faceZ = (x: number, y: number) =>
  -HEAD[2] * Math.sqrt(Math.max(0, 1 - (x / HEAD[0]) ** 2 - ((y - HEAD_Y) / HEAD[1]) ** 2));

function head() {
  const skull = ball(SKIN, [0, HEAD_Y, 0], HEAD, undefined, [16, 10]);
  // 멀리서는 깜빡임이 보이지 않아 눈을 머리에 붙여 둔다
  if (isFar()) return [skull, ...both((k) => ball(EYE, [k * EYE_X, EYE_Y, faceZ(EYE_X, EYE_Y) + 0.02], [0.055, 0.08, 0.04]))];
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

function curls(top: boolean) {
  const COUNT = isFar() ? 16 : 24;
  return Array.from({ length: COUNT }, (_, i): V3 => {
    const y = 1 - (2 * (i + 0.5)) / COUNT;
    const r = Math.sqrt(1 - y * y);
    return [r * Math.cos(i * 2.39996), y, r * Math.sin(i * 2.39996)];
  })
    .filter(([, y, z]) => y > 0.2 === top && y > -0.62 && (z > -0.25 || y > 0.52))
    .map(([x, y, z]) => ball(WHITE, [x * 0.43, 1.3 + y * 0.36, 0.05 + z * 0.4], [0.155, 0.145, 0.155], undefined, [6, 4]));
}

/** 머리 모양. STYLE_NAMES와 차례가 같다. */
const HAIR: (() => THREE.BufferGeometry[])[] = [
  () => [
    cap([0, 1.32, 0.05], [0.45, 0.36, 0.415]),
    ...bangs([[-0.2, 1.41, 0.13, 0.5], [-0.03, 1.43, 0.14, 0.35], [0.16, 1.42, 0.14, 0.2]]),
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
  ],
  () => [cap()],
  () => [
    cap(), ...bangs(EVEN_BANGS),
    ball(WHITE, [0, 0.98, 0.25], [0.37, 0.44, 0.16], undefined, [12, 6]),
    ...both((k) => ball(WHITE, [k * 0.36, 1.02, 0.08], [0.1, 0.34, 0.13], [0, 0, k * 0.05])),
  ],
];

/** 모자를 쓰면 숨기는 솟은 머리. 없는 머리 모양은 빠져 있다. */
const TOPS: Record<number, () => THREE.BufferGeometry[]> = {
  0: () => [
    ball(WHITE, [0.05, 1.68, 0.02], [0.05, 0.1, 0.05], [0, 0, -0.5]),
    ball(WHITE, [-0.04, 1.67, 0.06], [0.045, 0.075, 0.045], [0, 0, 0.5]),
  ],
  // 뒤에서도 꽁지가 머리 위로 솟아 보이게 높이 묶는다
  3: () => [ball(WHITE, [0, 1.72, 0.4], [0.17, 0.15, 0.17], [-0.5, 0, 0], [9, 7])],
  4: () => curls(true),
};
/** 옷에 달린 모자를 쓰면 그 속에 넣는 꽁지와 곱슬 */
const LOOSE: Record<number, () => THREE.BufferGeometry[]> = {
  3: () => [
    ball(WHITE, [0, 1.42, 0.58], [0.16, 0.34, 0.13], [-0.18, 0, 0], [8, 7]),
    ball(WHITE, [0, 1.06, 0.62], [0.085, 0.17, 0.075], [0.15, 0, 0]),
  ],
  4: () => curls(false),
};
const PONY = 3;
export const hairShape = (style: number) => merge([...HAIR[style](), ...(LOOSE[style]?.() ?? []), ...(TOPS[style]?.() ?? [])]);

const always = () => true;
const wearing = (...outfits: number[]) => (look: Look) => outfits.includes(look.outfit);
const DARKER = new THREE.Color().setScalar(0.72);
const YELLOW = 0xffd34d;

const makePieces = (): Piece[] => [
  { name: 'head', geometry: merge(head()), tint: 'own', joint: 'upper', wears: always },
  { name: 'eyes', geometry: merge(eyes()), tint: 'own', joint: 'eyes', wears: always },
  { name: 'leg', geometry: stick(WHITE, 0.095, 0.16, [0, -0.18, 0]), tint: 'leg', joint: 'leg', wears: always },
  { name: 'shoe', geometry: ball(0xfaf3e6, [0, -0.345, -0.03], [0.115, 0.08, 0.16]), tint: 'own', joint: 'leg', wears: (look) => look.outfit !== RAINCOAT },
  { name: 'arm', geometry: merge([stick(SKIN, 0.055, 0.18, [0, -0.2, 0]), ball(SKIN, [0, -0.335, 0], [0.07, 0.075, 0.07])]), tint: 'own', joint: 'arm', wears: always },
  { name: 'short-sleeve', geometry: stick(WHITE, 0.07, 0.13, [0, -0.08, 0]), tint: 'shirt', joint: 'arm', wears: wearing(TEE, OVERALLS, DRESS) },
  { name: 'long-sleeve', geometry: stick(WHITE, 0.075, 0.23, [0, -0.13, 0]), tint: 'sleeve', joint: 'arm', wears: wearing(HOODIE, RAINCOAT, DINO, HANBOK) },
  { name: 'top', geometry: turned([[0.001, 0.42], [0.22, 0.42], [0.26, 0.5], [0.235, 0.7], [0.16, 0.86], [0.001, 0.9]], WHITE, [1, 1, 0.82]), tint: 'shirt', joint: 'upper', wears: wearing(TEE, HOODIE, OVERALLS) },
  { name: 'hips', geometry: turned([[0.001, 0.3], [0.2, 0.3], [0.265, 0.38], [0.272, 0.5], [0.001, 0.52]], WHITE, [1, 1, 0.84]), tint: 'pants', joint: 'lower', wears: wearing(TEE, HOODIE, OVERALLS) },
  { name: 'dress', geometry: turned([[0.001, 0.3], [0.3, 0.3], [0.33, 0.34], [0.24, 0.6], [0.17, 0.84], [0.001, 0.9]], WHITE, [1, 1, 0.85]), tint: 'robe', joint: 'upper', wears: wearing(DRESS, RAINCOAT, DINO, HANBOK) },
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
  ...HAIR.map((_, style): Piece => ({ name: `hair-${style}`, geometry: merge(HAIR[style]()), tint: 'hair', joint: 'upper', wears: (look) => look.style === style })),
  ...Object.entries(TOPS).map(([style, make]): Piece => ({
    name: `hair-top-${style}`, geometry: merge(make()), tint: 'hair', joint: 'upper', wears: (look) => look.style === Number(style) && !coversHead(look),
  })),
  ...Object.entries(LOOSE).map(([style, make]): Piece => ({
    name: `hair-loose-${style}`, geometry: merge(make()), tint: 'hair', joint: 'upper', wears: (look) => look.style === Number(style) && !(Number(style) === PONY ? coversHead(look) : inHood(look)),
  })),
  // 모자챙을 뚫지 않게 챙 아래로 내려 묶은 꽁지
  { name: 'low-pony', geometry: ball(WHITE, [0, 1.17, 0.5], [0.13, 0.27, 0.11], [-0.15, 0, 0], [8, 7]), tint: 'hair', joint: 'upper', wears: (look) => look.style === PONY && coversHead(look) && !inHood(look) },
  { name: 'twin-ties', geometry: merge(both((k) => ball(WHITE, [k * 0.45, 1.33, 0.1], [0.075, 0.075, 0.075], undefined, [6, 5]))), tint: 'own', joint: 'upper', wears: (look) => look.style === 2 },
  { name: 'pony-tie', geometry: ball(YELLOW, [0, 1.6, 0.36], [0.13, 0.06, 0.13]), tint: 'own', joint: 'upper', wears: (look) => look.style === PONY && !coversHead(look) },
  ...itemPieces(),
];

export const PIECES = makePieces();
const SMALL = ['eyes', 'strings', 'buttons', 'twin-ties', 'pony-tie', 'hair-top-0'];
/** 멀리 있는 사람의 몸. 면이 적고 작은 것이 없다. */
export const FAR_PIECES = makeFar(makePieces).filter((p) => !SMALL.includes(p.name));

export const isPair = (piece: Piece) => piece.joint === 'leg' || piece.joint === 'arm';
export const trianglesOf = (look: Look, pieces = PIECES) =>
  pieces.filter((p) => p.wears(look)).reduce((sum, p) => sum + (p.geometry.index!.count / 3) * (isPair(p) ? 2 : 1), 0);
