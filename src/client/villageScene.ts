import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MAX_STUDENTS, PLOT_D, PLOT_H, PLOT_W, WALK_SPEED } from '../shared/constants';
import { within } from '../shared/area';
import { FAR_BANK, isOpen, type Bridge } from '../shared/bridge';
import { BOOTH, SHOP } from '../shared/fishing';
import { stepMover, type Mover, type Step } from '../shared/movement';
import { fullyDressed } from '../shared/items';
import { isNearPlot } from '../shared/build';
import { pick, pickOnPlane, type Hit, type Ray } from '../shared/pick';
import { Block, type PlotGrid } from '../shared/plotGrid';
import type { Look, PlotSign } from '../shared/protocol';
import { makeBlockAt, makeSolid, plotOrigin, RIVER, SPAWN, WORLD, type BlockAt } from '../shared/village';
import { Characters } from './character';
import { drawBlockArt } from './blockArt';
import { BLOCK_COLORS } from './blockColors';
import { BlockEffects } from './blockEffects';
import { BridgeModel } from './bridgeModel';
import { Confetti } from './confetti';
import { FollowCamera } from './followCamera';
import { GoalMark } from './goalMark';
import { Journey } from './journey';
import { NameTags } from './nameTags';
import { buildPlotMesh } from './plotMesh';
import { BOOTH_TOP, BridgeSign, places, Tackle, type Float } from './places';
import { plotSigns } from './plotSigns';
import type { DrawnPerson } from './remotePeople';
import { Walker, type Stick } from './walker';

/** 놓거나 부술 칸. block은 지금 고른 블록 */
export type Target = { x: number; y: number; z: number; block: Block };

type At = { x: number; z: number };

export type Village = {
  readonly player: Mover;
  /** 화면을 기준으로 누른 쪽으로 걷는다. 속도 시험의 자동 조종은 걸음을 바로 정한다. */
  update(dt: number, input: Stick | Step): void;
  /** 카메라가 내 등 뒤로 간다 */
  lookFromBehind(): void;
  /** 끌어서 둘러본다 */
  lookAround(turn: number, rise: number): void;
  /** 0보다 크면 카메라가 멀어진다 */
  zoom(by: number): void;
  /** 화면에서 가리키는 자리(픽셀) */
  pointAt(at: { x: number; y: number } | null): void;
  /** 가리킨 내 집터의 칸. plane을 주면 그 면을 넓게 편 평면에서 찾는다 */
  pick(plane?: Hit): Hit | null;
  /** 가리킨 땅. 집을 가리켰으면 그 앞 */
  pointedGround(): At | null;
  /** 그곳까지 걸어간다. 방향키를 누르면 그만둔다. near보다 가까워지면 다 온 것으로 치고 done을, 갈 수 없으면 failed를 부른다 */
  goTo(to: At, near?: number, done?: () => void, failed?: () => void): void;
  /** 톡 누른 곳으로 걸어가는 중인지 */
  readonly isGoing: boolean;
  /** 걸어가던 것을 그만둔다 */
  halt(): void;
  /** 서 있으면 그쪽을 본다 */
  face(to: At): void;
  /** 다른 자리로 옮겨 세운다 */
  put(player: Mover): void;
  render(): void;
  /** 모두 처음 자리로 돌리고, 나는 정한 자리에서 시작한다 */
  restart(player: Mover): void;
  /** 화면을 그리는 크기의 비율. 1이면 화면 그대로 */
  setScale(scale: number): void;
  resize(): void;
  stats(): { drawCalls: number; triangles: number };
  /** 그래픽 장치 이름 */
  gpuName(): string;
  /** 내 학생 번호와 모습 */
  setMe(id: number, look: Look): void;
  /** 나를 뺀 다른 아이들. 프레임마다 update 앞에서 부른다. */
  setPeople(people: DrawnPerson[]): void;
  setSigns(signs: PlotSign[]): void;
  showPhrase(id: number, text: string): void;
  /** 서버가 보낸 모든 집. 집터 번호 순서 */
  setHouses(houses: string[]): void;
  setHouse(plot: number, house: string): void;
  setBlock(plot: number, x: number, y: number, z: number, block: Block): void;
  house(plot: number): PlotGrid;
  /** 내 집터에서 놓거나 부순 느낌을 준다. 부쉈으면 broken은 있던 블록 */
  feel(x: number, y: number, z: number, placed: Block, broken: Block): void;
  /** 내 집터에서 반짝일 칸 */
  setTarget(target: Target | null): void;
  /** 짓는 높이만큼 카메라를 올린다. 짓지 않으면 null */
  setBuildLevel(level: number | null): void;
  /** 내 낚싯줄의 찌 */
  setFloat(float: Float): void;
  /** 잡은 물고기가 튀어 오른다 */
  leap(fish: number): void;
  /** 우리 반 다리를 지금 모은 만큼 그리고, 완성되었으면 건널 수 있게 한다 */
  setBridge(bridge: Bridge): void;
  /** 내 둘레에 색종이를 뿌린다 */
  celebrate(): void;
  /** 내가 갈아입었다 */
  wear(look: Look): void;
  /** 자동 시험용: 지금 보이는 다른 아이들과 떠 있는 말 */
  seen(): { look?: Look; people: DrawnPerson[]; phraseOf(id: number): string | undefined };
};

const GRASS = 0x8ccf6b;
const SAND = 0xecd9a4;
const WATER = 0x4db3dc;
const SKY = 0xa9dcf5;
const ROADS = [-48, -32, -16, 0, 16, 32, 48];
const TREES = 80;
/** 여럿이 한꺼번에 지어도 버벅거리지 않도록 한 프레임에 다시 그리는 집 수 */
const REBUILDS_PER_FRAME = 2;
/** 지을 때는 놓일 자리가 캐릭터에 가리지 않게 카메라를 조금 올린다 */
const BUILD_VIEW = 2.5;
/** 이 안에서 가리킨 땅을 찾는다 */
const FARTHEST_TAP = 60;
const FAR_WALK = 25;
/** 집터에서 이만큼 떨어진 데까지는 집을 짓는 것으로 보고 곧게 걷는다 */
const BUILD_AROUND = 1.5;
/** 블록 그림에서 이보다 옅은 곳은 유리다 */
const SEE_THROUGH = 0.7;

/** 3D를 쓸 수 없는 기기에서는 오류를 던진다. */
export function createVillage(
  canvas: HTMLCanvasElement,
  { plots, crowd }: { plots: PlotGrid[]; crowd: boolean },
): Village {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 60, 150);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8dccb, 2.7));
  const sun = new THREE.DirectionalLight(0xfff4dc, 1.8);
  sun.position.set(-30, 60, 40);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);

  let bridgeOpen = false;
  const solid = makeSolid(plots, () => bridgeOpen);
  const houseAt = makeBlockAt(plots);
  /** 카메라가 들어가면 안 되는 곳 */
  const blockAt: BlockAt = (x, y, z) => houseAt(x, y, z) || (y < BOOTH_TOP && (within({ x, z }, BOOTH) || within({ x, z }, SHOP)));

  const tackle = new Tackle();
  const bridge = new BridgeModel();
  const bridgeSign = new BridgeSign();
  const confetti = new Confetti();
  const effects = new BlockEffects();
  const goalMark = new GoalMark();
  // 속도 시험에서는 가장 무거운 완성된 다리를 그린다
  bridge.show(crowd ? { given: 1, need: 1 } : { given: 0, need: 0 });
  scene.add(ground(), bridge.object, bridgeSign.object, places(), tackle.object, confetti.object, effects.object, goalMark.object, ...trees());
  const art = new THREE.CanvasTexture(drawBlockArt());
  art.colorSpace = THREE.SRGBColorSpace;
  art.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const houseMaterial = [
    // 창틀은 막힌 블록과 함께 그린다
    new THREE.MeshLambertMaterial({ vertexColors: true, map: art, alphaTest: SEE_THROUGH }),
    paneMaterial(art),
  ];
  const houses = plots.map((_, i) => {
    const house = new THREE.Mesh(new THREE.BufferGeometry(), houseMaterial);
    const { x, z } = plotOrigin(i);
    house.position.set(x, 0, z);
    house.visible = false;
    scene.add(house);
    return house;
  });
  const dirty = new Set<number>();
  const rebuild = (i: number) => {
    dirty.delete(i);
    houses[i].geometry.dispose();
    const { positions, normals, colors, uvs, indices, clearFrom } = buildPlotMesh(plots[i]);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.addGroup(0, indices.length, 0);
    if (indices.length > clearFrom) geometry.addGroup(clearFrom, indices.length - clearFrom, 1);
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    houses[i].geometry = geometry;
    houses[i].visible = indices.length > 0;
  };
  plots.forEach((_, i) => rebuild(i));

  const people = new Characters(MAX_STUDENTS);
  // 속도 시험에서는 모두 소품을 걸친 가장 무거운 모습으로 그린다
  if (crowd) for (let i = 0; i < MAX_STUDENTS; i++) people.setLook(i, fullyDressed(i));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const tags = new NameTags();
  let signs = plotSigns([]);
  const marker = targetMarker();
  scene.add(people.object, tags.object, signs, marker.object);

  /** 머리 위에 지붕이 있으면 카메라를 올려도 천장에 붙을 뿐이다 */
  const underRoof = ({ x, z }: Mover) => {
    for (let y = 2; y < PLOT_H; y++) if (blockAt(x, y, z)) return true;
    return false;
  };

  const start: Mover = { ...SPAWN, heading: 0 };
  let player = start;
  let follow = new FollowCamera(start);
  const walker = new Walker();
  let time = 0;
  let me = 0;
  let myLook: Look | undefined;
  let others: DrawnPerson[] = [];
  let scale = 1;
  let target: Target | null = null;
  let buildLevel: number | null = null;
  let pointer: { x: number; y: number } | null = null;
  let journey: { walk: Journey; done?: () => void; failed?: () => void } | null = null;

  /** 가리키는 자리로 뻗은 눈길. 마을 좌표 */
  const caster = new THREE.Raycaster();
  function sight(): THREE.Ray | null {
    if (!pointer) return null;
    camera.updateMatrixWorld();
    caster.setFromCamera(new THREE.Vector2((pointer.x / window.innerWidth) * 2 - 1, 1 - (pointer.y / window.innerHeight) * 2), camera);
    return caster.ray;
  }
  /** 톡 누른 곳으로 걷는 중이면 갈 방향을 더한다 */
  function guide(stick: Stick, dt: number): Stick {
    if (!journey) return stick;
    if (stick.ahead !== 0 || stick.right !== 0) {
      village.halt();
      return stick;
    }
    const next = journey.walk.next(player, dt);
    if (typeof next === 'number') return { ahead: 0, right: 0, toward: next };
    const { done, failed } = journey;
    village.halt();
    (next === 'arrived' ? done : failed)?.();
    return stick;
  }

  const village: Village = {
    get player() {
      return player;
    },

    update(dt, input) {
      time += dt;
      const before = player;
      const building = !crowd && isNearPlot(before, me, BUILD_AROUND);
      if ('speed' in input) {
        player = stepMover(before, input, dt, solid);
        follow.center(player.heading);
      } else {
        player = walker.step(before, guide(input, dt), follow.view, building, dt, solid);
        if (walker.going !== undefined) follow.trail(walker.going, dt, building);
      }
      const now = player;
      if (crowd) {
        for (let i = 1; i < people.size; i++) people.place(i, stroller(i, time), WALK_SPEED * 0.6 * dt);
      } else {
        for (let i = 0; i < people.size; i++) people.hide(i);
        for (const p of others) people.place(p.id, p, p.moved);
      }
      people.place(me, now, Math.hypot(now.x - before.x, now.z - before.z));

      tackle.update(dt, now);
      confetti.update(dt, now);
      effects.update(dt);
      goalMark.update(dt);
      const lift = buildLevel !== null && !underRoof(now) ? buildLevel + BUILD_VIEW : 0;
      const eye = follow.update(now, dt, blockAt, lift);
      if (follow.insideHead) people.hideBody(me);
      camera.position.set(eye.x, eye.y, eye.z);
      // 캐릭터보다 조금 앞을 바라본다
      const view = follow.heading;
      camera.lookAt(now.x + Math.sin(view) * 0.5, 1.4 + Math.max(0, follow.lift - BUILD_VIEW) * 0.75, now.z - Math.cos(view) * 0.5);
      people.commit(dt, calm.matches, camera);
      if (target) marker.pulse(time);
      const clock = performance.now();
      for (const p of [...others, { id: me, ...now }]) tags.place(p.id, p, camera.position, clock);
    },

    restart(next) {
      village.put(next);
      follow = new FollowCamera(next);
      time = 0;
    },

    put(next) {
      player = { x: next.x, z: next.z, heading: next.heading };
      walker.stop();
      village.halt();
    },

    zoom: (by) => follow.zoomBy(by),
    pointAt(at) {
      pointer = at;
    },

    pick(plane) {
      const ray = sight();
      if (!ray) return null;
      const o = plotOrigin(me);
      const local: Ray = { from: [ray.origin.x - o.x, ray.origin.y, ray.origin.z - o.z], to: ray.direction.toArray() };
      return plane ? pickOnPlane(local, plane) : pick(plots[me], local);
    },

    pointedGround() {
      const ray = sight();
      if (!ray) return null;
      const at = new THREE.Vector3();
      for (let far = 0; far < FARTHEST_TAP; far += 0.1) {
        ray.at(far, at);
        if (at.y <= 0 || blockAt(at.x, at.y, at.z)) {
          ray.at(Math.max(0, far - 0.4), at);
          return { x: at.x, z: at.z };
        }
      }
      // 하늘이나 아주 먼 곳을 누르면 그쪽으로 걸어간다
      const { x, z } = ray.direction;
      const flat = Math.hypot(x, z) / FAR_WALK;
      return { x: player.x + x / flat, z: player.z + z / flat };
    },

    goTo(to, near, done, failed) {
      journey = { walk: new Journey(player, to, solid, near), done, failed };
      goalMark.show(done ? null : to);
    },

    get isGoing() {
      return journey !== null;
    },

    halt() {
      journey = null;
      goalMark.show(null);
    },

    face: (to) => walker.face(Math.atan2(to.x - player.x, -(to.z - player.z))),


    lookFromBehind: () => follow.center(player.heading),
    lookAround(turn, rise) {
      follow.drag(turn, rise);
      walker.swing(turn);
    },

    render() {
      if (dirty.has(me)) rebuild(me);
      for (const i of [...dirty].slice(0, REBUILDS_PER_FRAME)) rebuild(i);
      renderer.render(scene, camera);
    },

    setScale(s) {
      scale = s;
      village.resize();
    },

    resize() {
      const { innerWidth: w, innerHeight: h } = window;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1) * scale);
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },

    stats() {
      const { calls, triangles } = renderer.info.render;
      return { drawCalls: calls, triangles };
    },

    gpuName() {
      const gl = renderer.getContext();
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    },

    wear(look) {
      myLook = look;
      people.setLook(me, look);
    },
    setMe(id, look) {
      me = id;
      this.wear(look);
      tags.forget(id);
    },

    setPeople(next) {
      const known = new Map(others.map((p) => [p.id, p]));
      for (const p of next) {
        const old = known.get(p.id);
        if (old?.look !== p.look) people.setLook(p.id, p.look);
        tags.setName(p.id, p.name);
        known.delete(p.id);
      }
      for (const id of known.keys()) tags.forget(id);
      others = next;
    },

    setSigns(next) {
      scene.remove(signs);
      signs.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        o.material.map?.dispose();
        o.material.dispose();
      });
      signs = plotSigns(next);
      scene.add(signs);
    },

    showPhrase(id, text) {
      tags.say(id, text, performance.now());
    },

    setHouses(next) {
      next.forEach((text, i) => village.setHouse(i, text));
    },

    setHouse(i, text) {
      if (plots[i].encode() === text) return;
      plots[i].load(text);
      dirty.add(i);
    },

    setBlock(plot, x, y, z, block) {
      if (plots[plot].get(x, y, z) === block) return;
      plots[plot].set(x, y, z, block);
      dirty.add(plot);
    },

    house: (plot) => plots[plot],

    feel(x, y, z, placed, broken) {
      const o = plotOrigin(me);
      const at = [o.x + x + 0.5, y + 0.5, o.z + z + 0.5] as const;
      if (placed !== Block.Empty) effects.place(...at, BLOCK_COLORS[placed]);
      else effects.break(...at, BLOCK_COLORS[broken]);
    },

    setFloat(float) {
      tackle.float = float;
    },

    leap: (fish) => tackle.leap(fish),

    setBridge(next) {
      bridgeOpen = isOpen(next);
      bridge.show(next);
      bridgeSign.show(next);
    },

    celebrate: () => confetti.start(),

    setBuildLevel(level) {
      buildLevel = level;
    },

    setTarget(next) {
      target = next;
      marker.object.visible = next !== null;
      if (!next) return;
      const { x, z } = plotOrigin(me);
      const full = plots[me].get(next.x, next.y, next.z) !== Block.Empty;
      marker.show(x + next.x, next.y, z + next.z, full ? null : BLOCK_COLORS[next.block]);
    },

    seen() {
      return { look: myLook, people: others, phraseOf: (id) => tags.phraseOf(id) };
    },
  };
  village.resize();
  return village;
}

/** 창틀을 뺀 유리만 그린다. 깊이를 남기지 않아서 유리 너머의 유리도 보인다. */
function paneMaterial(map: THREE.Texture): THREE.Material {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, map, transparent: true, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <alphatest_fragment>',
      `if (diffuseColor.a >= ${SEE_THROUGH}) discard;`,
    );
  };
  return material;
}

/** 놓일 자리에서 반짝이는 네모와, 높이를 가늠하게 하는 바닥 표시 */
function targetMarker() {
  const box = new THREE.BoxGeometry(1.03, 1.03, 1.03);
  const fill = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: 0x27314a }));
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x27314a, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  const object = new THREE.Group();
  object.add(fill, edges, floor);
  object.visible = false;
  let strength = 0;
  return {
    object,
    /** 색이 없으면 이미 블록이 있어 부술 수 있는 칸이다 */
    show(x: number, y: number, z: number, color: number | null) {
      object.position.set(x + 0.5, y + 0.5, z + 0.5);
      floor.position.y = 0.02 - (y + 0.5);
      fill.material.color.setHex(color ?? 0xffffff);
      edges.material.color.setHex(color === null ? 0xd0342c : 0x27314a);
      strength = color === null ? 0.15 : 0.6;
    },
    pulse(time: number) {
      fill.material.opacity = strength + 0.12 * Math.sin(time * 6);
    },
  };
}

/** 다른 아이들: 길을 따라 네모나게 돈다 */
function stroller(i: number, time: number): Mover {
  const left = i % (ROADS.length - 1);
  const top = (i * 5) % (ROADS.length - 1);
  const x0 = ROADS[left];
  const z0 = ROADS[top];
  const w = ROADS[Math.min(left + 1 + (i % 2), ROADS.length - 1)] - x0;
  const d = ROADS[Math.min(top + 1 + (i % 3), ROADS.length - 1)] - z0;
  const side = ((i % 5) - 2) * 0.5;
  let s = (time * WALK_SPEED * 0.6 + i * 13) % (2 * (w + d));
  if (s < w) return { x: x0 + s, z: z0 + side, heading: Math.PI / 2 };
  s -= w;
  if (s < d) return { x: x0 + w + side, z: z0 + s, heading: Math.PI };
  s -= d;
  if (s < w) return { x: x0 + w - s, z: z0 + d + side, heading: -Math.PI / 2 };
  s -= w;
  return { x: x0 + side, z: z0 + d - s, heading: 0 };
}

/** 바닥은 겹쳐 깜박이지 않도록 깊이를 쓰지 않고 정한 순서대로 가장 먼저 그린다. */
function ground(): THREE.Mesh {
  const size = (min: number, max: number) => max - min;
  const pieces = [rect(-200, -200, 400, 400, GRASS)];
  for (const r of ROADS) {
    pieces.push(rect(r - 1.5, ROADS[0] - 1.5, 3, 99, SAND), rect(ROADS[0] - 1.5, r - 1.5, 99, 3, SAND));
  }
  pieces.push(rect(48, -1.5, 5, 3, SAND), rect(-10, -10, 20, 20, SAND), rect(-6, -6, 12, 12, 0xf5e7bd));
  for (let i = 0; i < MAX_STUDENTS; i++) {
    const { x, z } = plotOrigin(i);
    pieces.push(rect(x, z, PLOT_W, PLOT_D, 0xa9d98a));
  }
  pieces.push(
    rect(RIVER.minX - 0.6, -200, size(RIVER.minX, RIVER.maxX) + 1.2, 400, 0xd3bd84),
    rect(RIVER.minX, -200, size(RIVER.minX, RIVER.maxX), 400, WATER),
    rect(RIVER.maxX, -1.5, 14, 3, SAND),
  );
  const r = random(1);
  for (let i = 0; i < 160; i++)
    pieces.push(rect(RIVER.minX + 0.5 + r() * 6, -60 + r() * 120, 1, 0.12, 0x9adcf4));
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false, depthWrite: false });
  const mesh = new THREE.Mesh(mergeGeometries(pieces), material);
  mesh.renderOrder = -1;
  return mesh;
}

function rect(x: number, z: number, w: number, d: number, color: number): THREE.BufferGeometry {
  return paint(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x + w / 2, 0, z + d / 2), color);
}

function paint(g: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const { r, g: green, b } = new THREE.Color(color);
  const colors = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([r, green, b], i);
  return g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/** 마을 둘레와 강 건너 숲. 걸어갈 수 없는 곳에만 심는다. */
function trees(): THREE.Object3D[] {
  const r = random(2);
  const spots = Array.from({ length: TREES }, (_, i) => {
    const along = -60 + r() * 120;
    const out = 4 + r() * 12;
    if (i % 5 < 2) {
      const x = RIVER.maxX + 2 + r() * 14;
      // 강 건너 빈터와 그 뒤에 서는 카메라 자리는 비워 둔다
      const clear = x < FAR_BANK.maxX + 5 && along > FAR_BANK.minZ - 4 && along < FAR_BANK.maxZ + 4;
      return { x: clear ? x + 12 : x, z: along };
    }
    if (i % 5 === 2) return { x: WORLD.minX - out, z: along };
    return { x: -50 + r() * 98, z: i % 5 === 3 ? WORLD.minZ - out : WORLD.maxZ + out };
  });
  const trunk = new THREE.CylinderGeometry(0.25, 0.3, 1.4, 6).translate(0, 0.7, 0);
  const lower = new THREE.ConeGeometry(1.8, 2.6, 7).translate(0, 2.3, 0);
  const upper = new THREE.ConeGeometry(1.3, 2.2, 7).translate(0, 3.9, 0);
  const layers: [THREE.BufferGeometry, number][] = [[trunk, 0x8a5f3d], [lower, 0x4fa35a], [upper, 0x62b765]];
  const matrix = new THREE.Matrix4();
  return layers.map(([geometry, color]) => {
    const material = new THREE.MeshLambertMaterial({ color, flatShading: true });
    const mesh = new THREE.InstancedMesh(geometry, material, TREES);
    spots.forEach(({ x, z }, i) => {
      const s = 0.9 + ((i * 7) % 10) / 12;
      mesh.setMatrixAt(i, matrix.makeScale(s, s, s).setPosition(x, 0, z));
    });
    mesh.computeBoundingSphere();
    return mesh;
  });
}

/** 매번 같은 순서로 나오는 0~1 사이 수 */
function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807 + 11) % 2147483647;
    return s / 2147483647;
  };
}
