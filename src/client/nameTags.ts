import * as THREE from 'three';
import type { Mover } from '../shared/movement';

const FONT = "'Noto Sans KR', 'Noto Sans CJK KR', 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif";
const NAME_DISTANCE = 25;
const PHRASE_MS = 4000;

type Tag = { name?: THREE.Sprite; phrase?: THREE.Sprite; until: number };

/** 머리 위의 이름표와 말풍선 */
export class NameTags {
  readonly object = new THREE.Group();
  private readonly tags = new Map<number, Tag>();

  setName(id: number, name: string): void {
    const tag = this.tag(id);
    if (tag.name?.userData.text === name) return;
    this.remove(tag.name);
    this.object.add((tag.name = label(name, '#27314a', '#ffffff', 0.3)));
  }

  say(id: number, text: string, now: number): void {
    const tag = this.tag(id);
    this.remove(tag.phrase);
    this.object.add((tag.phrase = label(text, '#ffffff', '#27314a', 0.42)));
    tag.until = now + PHRASE_MS;
  }

  place(id: number, m: Mover, camera: THREE.Vector3, now: number): void {
    const tag = this.tags.get(id);
    if (!tag) return;
    if (tag.name) {
      tag.name.position.set(m.x, 2.2, m.z);
      tag.name.visible = tag.name.position.distanceTo(camera) < NAME_DISTANCE;
    }
    if (tag.phrase && now >= tag.until) {
      this.remove(tag.phrase);
      tag.phrase = undefined;
    }
    tag.phrase?.position.set(m.x, tag.name ? 2.65 : 2.3, m.z);
  }

  forget(id: number): void {
    const tag = this.tags.get(id);
    this.remove(tag?.name);
    this.remove(tag?.phrase);
    this.tags.delete(id);
  }

  /** 지금 떠 있는 말 */
  phraseOf(id: number): string | undefined {
    return this.tags.get(id)?.phrase?.userData.text;
  }

  private tag(id: number): Tag {
    let tag = this.tags.get(id);
    if (!tag) this.tags.set(id, (tag = { until: 0 }));
    return tag;
  }

  private remove(sprite?: THREE.Sprite): void {
    if (!sprite) return;
    this.object.remove(sprite);
    sprite.material.map?.dispose();
    sprite.material.dispose();
  }
}

function label(text: string, background: string, color: string, height: number): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d')!;
  const font = `700 40px ${FONT}`;
  g.font = font;
  canvas.width = Math.ceil(g.measureText(text).width) + 40;
  canvas.height = 64;
  g.font = font;
  g.fillStyle = background;
  g.beginPath();
  g.roundRect(0, 0, canvas.width, canvas.height, 18);
  g.fill();
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, canvas.width / 2, 34);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false }));
  sprite.center.set(0.5, 0);
  sprite.scale.set((height * canvas.width) / canvas.height, height, 1);
  sprite.userData.text = text;
  return sprite;
}

export { FONT };
