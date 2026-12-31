import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type V3 = [number, number, number];
export const WHITE = 0xffffff;

/** 멀리 있는 사람을 만드는 동안에는 면을 줄인다 */
let far = false;
export const isFar = () => far;
export function makeFar<T>(make: () => T): T {
  far = true;
  try {
    return make();
  } finally {
    far = false;
  }
}
export const cut = (n: number, least: number) => (far ? Math.max(least, Math.round(n * 0.55)) : n);

export function part(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, at: V3 = [0, 0, 0], size: V3 = [1, 1, 1], turn: V3 = [0, 0, 0]) {
  const g = geometry;
  // 합치려면 모두 번호가 있어야 한다
  if (!g.index) g.setIndex(Array.from({ length: g.getAttribute('position').count }, (_, i) => i));
  g.deleteAttribute('uv');
  g.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size)));
  const { r, g: green, b } = new THREE.Color(color);
  const colors = new Float32Array(g.getAttribute('position').count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([r, green, b], i);
  return g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}
export const ball = (color: number, at: V3, size: V3, turn?: V3, detail: [number, number] = [8, 6]) =>
  part(new THREE.SphereGeometry(1, cut(detail[0], 5), cut(detail[1], 4)), color, at, size, turn);
export const stick = (color: number, r: number, length: number, at: V3, turn?: V3) =>
  part(new THREE.CapsuleGeometry(r, length, cut(2, 1), cut(8, 5)), color, at, [1, 1, 1], turn);
export const turned = (points: [number, number][], color: number, size: V3) =>
  part(new THREE.LatheGeometry(new THREE.SplineCurve(points.map((p) => new THREE.Vector2(...p))).getPoints(cut(7, 5)), cut(13, 8)), color, [0, 0, 0], size);
export const box = (color: THREE.ColorRepresentation, size: V3, at: V3, turn?: V3) => part(new THREE.BoxGeometry(1, 1, 1), color, at, size, turn);
export const both = <T>(make: (side: 1 | -1) => T): T[] => [make(-1), make(1)];
export const merge = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts)!;
