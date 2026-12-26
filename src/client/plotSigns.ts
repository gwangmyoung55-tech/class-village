import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MAX_STUDENTS, PLOT_D, PLOT_W } from '../shared/constants';
import type { PlotSign } from '../shared/protocol';
import { plotOrigin } from '../shared/village';
import { FONT } from './nameTags';

const ROW = 64;
const WIDTH = 384;

/** 집터 앞의 별명 팻말. 글자를 그림 한 장에 모아 한 번에 그린다. */
export function plotSigns(signs: PlotSign[]): THREE.Group {
  const group = new THREE.Group();
  if (signs.length === 0) return group;

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = ROW * MAX_STUDENTS;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#fff6e2';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#4a2f22';
  g.font = `700 40px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';

  const boards: THREE.BufferGeometry[] = [];
  const posts: THREE.BufferGeometry[] = [];
  signs.forEach(({ index, name }, row) => {
    g.fillText(name, WIDTH / 2, row * ROW + 35, WIDTH - 24);
    const origin = plotOrigin(index);
    const x = origin.x + PLOT_W / 2;
    const z = origin.z + PLOT_D + 0.4;
    posts.push(
      new THREE.BoxGeometry(0.14, 0.85, 0.14).translate(x, 0.425, z),
      new THREE.BoxGeometry(2.6, 0.6, 0.1).translate(x, 1.1, z),
    );
    const board = new THREE.PlaneGeometry(2.4, 0.4).translate(x, 1.1, z + 0.06);
    const uv = board.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (row + 1 - uv.getY(i)) / MAX_STUDENTS);
    boards.push(board);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  group.add(
    new THREE.Mesh(mergeGeometries(posts), new THREE.MeshLambertMaterial({ color: 0xa9764a })),
    new THREE.Mesh(mergeGeometries(boards), new THREE.MeshBasicMaterial({ map })),
  );
  return group;
}
