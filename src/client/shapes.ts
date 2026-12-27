import * as THREE from 'three';

export const WOOD = 0xa9764a;
export type Part = [x: number, y: number, z: number, w: number, h: number, d: number, color: number];

/** 합쳐서 한 번에 그릴 수 있게 색을 입힌 상자 */
export function box([x, y, z, w, h, d, color]: Part): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).translate(x + w / 2, y + h / 2, z + d / 2);
  const { r, g: green, b } = new THREE.Color(color);
  const colors = Array.from({ length: g.attributes.position.count }, () => [r, green, b]).flat();
  return g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
}
