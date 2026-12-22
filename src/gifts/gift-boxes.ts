import gsap from 'gsap';
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NormalBlending,
  PlaneGeometry,
  PointLight,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  BOX_BOB,
  BOX_GROUND_GLOW_SIZE,
  BOX_HIT_SIZE,
  BOX_ICON_SIZE,
  BOX_INNER_GLOW_SIZE,
  BOX_LID,
  BOX_LID_OPEN_ANGLE,
  BOX_RIBBON_WIDTH,
  BOX_SELF_LIGHT,
  BOX_SIZE,
  BOX_WRAP_OFFSET,
  COLORS,
  GIFT_OTHERS_OPACITY,
  GIFT_POINT_LIGHT,
  LAYER_PICKABLE,
} from '@/config';
import type { BoxContent, GiftKind } from '@/types';
import { layoutBoxes, type BoxPlacement } from './box-layout';
import {
  cellRect,
  createGlowTexture,
  createGroundGlowTexture,
  createPatternAtlas,
  createGiftIconAtlas,
  WHITE_CELL,
  type UvRect,
} from './gift-textures';
import { createSpriteBatch } from './sprite-batch';

/** Lid overlaps the body by this much (it sits over the top edge like a real box lid). */
const LID_OVERLAP = 0.03;
const LID_BOTTOM = BOX_SIZE.h - LID_OVERLAP;
export const LID_TOP = LID_BOTTOM + BOX_LID.h;
/** Paper bands, top to bottom = tear order. */
export const BAND_COUNT = 3;
const BAND_H = BOX_SIZE.h / BAND_COUNT;
const ICON_Y = BOX_SIZE.h + 0.32;

export interface GiftBox {
  id: string;
  content: BoxContent;
  placement: BoxPlacement;
  /** Ring position; rotation.y = θ + spin (front faces outward, jittered). */
  group: Group;
  /** Focus lift / scale (tear flow tweens this). */
  lift: Group;
  /** Idle bob (scale.y) and wrong-swipe shake (rotation). */
  bob: Group;
  /** Merged single-draw-call representation used while idle. */
  staticMesh: Mesh;
  /** Articulated representation used while the box is focused. */
  parts: Group;
  body: Mesh;
  /** bands[k] is torn by tear step k. */
  bands: Mesh[];
  lidPivot: Group;
  lid: Mesh;
  bow: Mesh;
  /** Invisible pick proxy, named `box:<id>`. */
  hit: Mesh;
  innerGlow: Sprite;
  icon: Sprite;
  opened: boolean;
  kind: GiftKind | null;
  articulated: boolean;
  phase: number;
}

export interface GiftBoxesHandle {
  group: Group;
  boxes: readonly GiftBox[];
  /** Warm light used by the opening animation (intensity 0 when unused). */
  light: PointLight;
  get(id: string): GiftBox | undefined;
  /** Re-place the ring (seed / card 1 angle changed). */
  applyLayout(seed: number, baseTheta: number): void;
  /** Instant 3D state: wrapped (all paper, lid closed) or opened (lid open, glow, icon). */
  setOpened(id: string, kind: GiftKind | null, opened: boolean): void;
  /** Swap between the merged mesh (idle) and the articulated parts (focused). */
  setArticulated(id: string, on: boolean): void;
  /** Put bands / lid / bow back to their wrapped rest transforms. */
  resetParts(box: GiftBox): void;
  /** Fade every box except `focusId` (null = restore all). */
  fadeOthers(focusId: string | null, duration: number): Promise<void>;
  /** Outward-facing rotation (no jitter) – the box front faces the camera at yaw = −θ. */
  facingRotation(box: GiftBox): number;
  /** Material for a flying paper band (transparent clone, caller disposes). */
  makeFadingMaterial(): MeshStandardMaterial;
  update(dt: number, time: number): void;
}

// ------------------------------------------------------------------------------------------------
// Geometry helpers: every part ends up with position / normal / uv / color so parts can be merged.

function paint(geo: BufferGeometry, color: Color, from = 0, to?: number): BufferGeometry {
  const n = geo.getAttribute('position').count;
  let attr = geo.getAttribute('color') as BufferAttribute | undefined;
  if (!attr) {
    attr = new BufferAttribute(new Float32Array(n * 3).fill(1), 3);
    geo.setAttribute('color', attr);
  }
  for (let i = from; i < (to ?? n); i++) attr.setXYZ(i, color.r, color.g, color.b);
  return geo;
}

/** Map uv (0..1) of vertices [from, to) into an atlas rect, optionally only a v sub-range. */
function mapUv(
  geo: BufferGeometry,
  rect: UvRect,
  from = 0,
  to?: number,
  vRange: [number, number] = [0, 1],
): BufferGeometry {
  const uv = geo.getAttribute('uv') as BufferAttribute;
  for (let i = from; i < (to ?? uv.count); i++) {
    const u = uv.getX(i);
    const v = vRange[0] + (vRange[1] - vRange[0]) * uv.getY(i);
    uv.setXY(i, rect.u0 + (rect.u1 - rect.u0) * u, rect.v0 + (rect.v1 - rect.v0) * v);
  }
  return geo;
}

const WHITE = new Color(1, 1, 1);

/** Solid (vertex-coloured) part: all uvs sample the white atlas cell. */
function solid(geo: BufferGeometry, color: Color): BufferGeometry {
  const r = cellRect(WHITE_CELL);
  const c = {
    u0: (r.u0 + r.u1) / 2,
    u1: (r.u0 + r.u1) / 2,
    v0: (r.v0 + r.v1) / 2,
    v1: (r.v0 + r.v1) / 2,
  };
  return paint(mapUv(geo, c), color);
}

function merge(parts: BufferGeometry[]): BufferGeometry {
  const geo = mergeGeometries(
    parts.map((p) => (p.index ? p : p)),
    false,
  );
  if (!geo) throw new Error('gift box: geometry merge failed');
  parts.forEach((p) => p.dispose());
  return geo;
}

/** One paper band (4 sides + ribbon strips) centred at y = 0. */
function bandGeometry(k: number, cell: number, ribbon: Color): BufferGeometry {
  const { w, d } = BOX_SIZE;
  const o = BOX_WRAP_OFFSET;
  const rect = cellRect(cell);
  // k = 0 is the top band; texture v runs bottom → top across the 3 bands so the paper is continuous.
  const vTop = 1 - k / BAND_COUNT;
  const vRange: [number, number] = [vTop - 1 / BAND_COUNT, vTop];
  const sides: Array<{ width: number; rotY: number; x: number; z: number }> = [
    { width: w + 2 * o, rotY: 0, x: 0, z: d / 2 + o },
    { width: w + 2 * o, rotY: Math.PI, x: 0, z: -(d / 2 + o) },
    { width: d + 2 * o, rotY: Math.PI / 2, x: w / 2 + o, z: 0 },
    { width: d + 2 * o, rotY: -Math.PI / 2, x: -(w / 2 + o), z: 0 },
  ];
  const geos: BufferGeometry[] = [];
  for (const s of sides) {
    const paper = paint(
      mapUv(new PlaneGeometry(s.width, BAND_H), rect, 0, undefined, vRange),
      WHITE,
    );
    paper.rotateY(s.rotY);
    paper.translate(s.x, 0, s.z);
    geos.push(paper);
    const strip = solid(new PlaneGeometry(BOX_RIBBON_WIDTH, BAND_H), ribbon);
    const push = 1.0 + (o * 1.5) / Math.max(Math.abs(s.x), Math.abs(s.z));
    strip.rotateY(s.rotY);
    strip.translate(s.x * push, 0, s.z * push);
    geos.push(strip);
  }
  return merge(geos);
}

function bodyGeometry(bodyColor: Color, inside: Color): BufferGeometry {
  const g = solid(new BoxGeometry(BOX_SIZE.w, BOX_SIZE.h, BOX_SIZE.d), bodyColor);
  // BoxGeometry faces: +x, −x, +y, −y, +z, −z (4 vertices each). +y is the inside seen when open.
  paint(g, inside, 8, 12);
  g.translate(0, BOX_SIZE.h / 2, 0);
  return g;
}

/** Lid (paper on top/sides, dark underside) + ribbon cross; origin at the rear-bottom edge pivot. */
function lidGeometry(cell: number, ribbon: Color, inside: Color): BufferGeometry {
  const rect = cellRect(cell);
  const lid = paint(new BoxGeometry(BOX_LID.w, BOX_LID.h, BOX_LID.d), WHITE);
  // sides: a thin strip of the paper; top: the whole cell; underside: solid dark.
  mapUv(lid, rect, 0, 8, [0.4, 0.58]);
  mapUv(lid, rect, 8, 12);
  mapUv(lid, rect, 16, 24, [0.4, 0.58]);
  const wr = cellRect(WHITE_CELL);
  const mid = {
    u0: (wr.u0 + wr.u1) / 2,
    u1: (wr.u0 + wr.u1) / 2,
    v0: (wr.v0 + wr.v1) / 2,
    v1: (wr.v0 + wr.v1) / 2,
  };
  mapUv(lid, mid, 12, 16);
  paint(lid, inside, 12, 16);
  const e = 0.005;
  const rx = solid(new BoxGeometry(BOX_LID.w + e, BOX_LID.h + e, BOX_RIBBON_WIDTH), ribbon);
  const rz = solid(new BoxGeometry(BOX_RIBBON_WIDTH, BOX_LID.h + e, BOX_LID.d + e), ribbon);
  const g = merge([lid, rx, rz]);
  // Pivot at the rear-bottom edge: the lid extends toward +z from there.
  g.translate(0, BOX_LID.h / 2, BOX_LID.d / 2);
  return g;
}

/** Two loops + knot + two tails; origin on the lid's top centre. */
function bowGeometry(ribbon: Color): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const loop = solid(new TorusGeometry(0.07, 0.019, 8, 24), ribbon);
    loop.scale(1, 0.7, 1);
    loop.rotateZ(s * 0.5);
    loop.rotateY(s * 0.35);
    loop.translate(s * 0.068, 0.05, 0);
    parts.push(loop);
    const tail = solid(new BoxGeometry(0.036, 0.008, 0.16), ribbon);
    tail.rotateY(s * 0.55);
    tail.rotateX(0.18);
    tail.translate(s * 0.045, 0.008, 0.06);
    parts.push(tail);
  }
  const knot = solid(new SphereGeometry(0.034, 12, 8), ribbon.clone().multiplyScalar(0.85));
  knot.scale(1.1, 0.9, 0.9);
  knot.translate(0, 0.03, 0);
  parts.push(knot);
  return merge(parts);
}

/**
 * Boxes sit in front of the tree's warm light, so their camera-facing sides get almost no direct
 * light. Add a little self-illumination proportional to the albedo (keeps ribbons/paper colours
 * readable without adding a scene light that would also brighten the ground).
 */
function selfLit<T extends MeshStandardMaterial>(m: T): T {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * ${BOX_SELF_LIGHT.toFixed(3)};`,
    );
  };
  m.customProgramCacheKey = () => 'gift-self-lit';
  return m;
}

// ------------------------------------------------------------------------------------------------

export interface GiftBoxesOptions {
  boxes: readonly BoxContent[];
  seed: number;
  /** Card 1's angle: the ring starts there so one box is front-centre at the default view. */
  baseTheta: number;
  reducedMotion?: boolean;
}

export function createGiftBoxes(opts: GiftBoxesOptions): GiftBoxesHandle {
  const group = new Group();
  group.name = 'gifts';
  const atlas = createPatternAtlas(opts.boxes);
  const material = new MeshStandardMaterial({
    map: atlas,
    vertexColors: true,
    roughness: 0.55,
    metalness: 0.05,
  });
  selfLit(material);
  const faded = selfLit(material.clone());
  faded.transparent = true;
  faded.opacity = 1;
  faded.depthWrite = false;
  const glowTex = createGlowTexture();

  const light = new PointLight(GIFT_POINT_LIGHT.color, 0, GIFT_POINT_LIGHT.distance, 1.6);
  light.name = 'gift-light';
  group.add(light);

  const inside = new Color(COLORS.ink);
  const boxes: GiftBox[] = [];
  const placements = layoutBoxes(
    opts.boxes.map((b) => b.id),
    opts.seed,
    opts.baseTheta,
  );

  opts.boxes.forEach((content, i) => {
    const placement = placements[i]!;
    const ribbon = new Color(content.ribbonColor);
    const bodyColor = new Color(content.wrapColor).multiplyScalar(0.78);

    const boxGroup = new Group();
    boxGroup.name = `gift:${content.id}`;
    const lift = new Group();
    const bob = new Group();
    const parts = new Group();
    parts.visible = false;

    const body = new Mesh(bodyGeometry(bodyColor, inside), material);
    const bands: Mesh[] = [];
    for (let k = 0; k < BAND_COUNT; k++) {
      const band = new Mesh(bandGeometry(k, i, ribbon), material);
      band.position.y = BOX_SIZE.h - BAND_H * (k + 0.5);
      band.name = `gift:${content.id}:band${k}`;
      bands.push(band);
    }
    const lidPivot = new Group();
    lidPivot.position.set(0, LID_BOTTOM, -BOX_LID.d / 2);
    const lid = new Mesh(lidGeometry(i, ribbon, inside), material);
    lidPivot.add(lid);
    const bow = new Mesh(bowGeometry(ribbon), material);
    bow.position.y = LID_TOP;
    parts.add(body, ...bands, lidPivot, bow);

    const staticMesh = new Mesh(new BufferGeometry(), material);
    staticMesh.name = `gift:${content.id}:static`;
    bob.add(staticMesh, parts);

    const hit = new Mesh(
      new BoxGeometry(BOX_HIT_SIZE, BOX_HIT_SIZE, BOX_HIT_SIZE),
      new MeshBasicMaterial({ visible: false }),
    );
    hit.position.y = BOX_HIT_SIZE / 2 - 0.05;
    hit.layers.set(LAYER_PICKABLE);
    hit.name = `box:${content.id}`;
    hit.userData.pick = { type: 'box', id: content.id };

    const innerGlow = new Sprite(
      new SpriteMaterial({
        map: glowTex,
        color: COLORS.gold,
        blending: AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
    );
    innerGlow.position.y = BOX_SIZE.h + 0.02;
    innerGlow.scale.setScalar(BOX_INNER_GLOW_SIZE);
    innerGlow.visible = false;

    const icon = new Sprite(new SpriteMaterial({ transparent: true, depthWrite: false }));
    icon.position.y = ICON_Y;
    icon.scale.setScalar(BOX_ICON_SIZE);
    icon.visible = false;

    lift.add(bob, hit, innerGlow, icon);
    boxGroup.add(lift);
    group.add(boxGroup);

    boxes.push({
      id: content.id,
      content,
      placement,
      group: boxGroup,
      lift,
      bob,
      staticMesh,
      parts,
      body,
      bands,
      lidPivot,
      lid,
      bow,
      hit,
      innerGlow,
      icon,
      opened: false,
      kind: null,
      articulated: false,
      phase: placement.index * 1.37,
    });
  });

  // Ground shadow / light pools: one merged mesh for all boxes (1 draw call).
  const groundMat = new MeshBasicMaterial({
    map: createGroundGlowTexture(),
    transparent: true,
    depthWrite: false,
  });
  const ground = new Mesh(new BufferGeometry(), groundMat);
  ground.name = 'gift-ground';
  ground.renderOrder = -1;
  group.add(ground);

  // Opened-box glows and emoji icons: one draw call each for all boxes (the Sprites above are only
  // animation rigs; see sprite-batch.ts). Was 2 draw calls per opened box.
  const iconAtlas = createGiftIconAtlas();
  const glowBatch = createSpriteBatch({
    name: 'gift-glows',
    sprites: boxes.map((b) => b.innerGlow),
    parent: group,
    map: glowTex,
    color: COLORS.gold,
    blending: AdditiveBlending,
  });
  const iconBatch = createSpriteBatch({
    name: 'gift-icons',
    sprites: boxes.map((b) => b.icon),
    parent: group,
    map: iconAtlas.texture,
    blending: NormalBlending,
    cellOf: (_s, i) => {
      const kind = boxes[i]!.kind;
      return kind ? iconAtlas.cellOf(kind) : null;
    },
  });

  const byId = new Map(boxes.map((b) => [b.id, b]));
  const tmpM = new Matrix4();

  function placeRing() {
    const geos: BufferGeometry[] = [];
    for (const b of boxes) {
      const p = b.placement;
      b.group.position.set(p.x, 0, p.z);
      b.group.rotation.set(0, p.theta + p.spin, 0);
      b.group.scale.setScalar(p.scale);
      const s = BOX_GROUND_GLOW_SIZE * p.scale;
      const plane = new PlaneGeometry(s, s);
      plane.rotateX(-Math.PI / 2);
      plane.translate(p.x, 0.012, p.z);
      geos.push(plane);
    }
    ground.geometry.dispose();
    ground.geometry = mergeGeometries(geos, false) ?? new BufferGeometry();
    geos.forEach((g) => g.dispose());
  }

  /** Bake the visible articulated parts into the box's single static mesh. */
  function rebake(b: GiftBox) {
    const wasVisible = b.parts.visible;
    b.parts.visible = true; // traverseVisible() skips everything under a hidden root
    b.parts.updateMatrixWorld(true);
    const inv = new Matrix4().copy(b.parts.matrixWorld).invert();
    const geos: BufferGeometry[] = [];
    b.parts.traverseVisible((o) => {
      if (o === b.parts || !(o instanceof Mesh)) return;
      tmpM.multiplyMatrices(inv, o.matrixWorld);
      geos.push((o.geometry as BufferGeometry).clone().applyMatrix4(tmpM));
    });
    b.parts.visible = wasVisible;
    b.staticMesh.geometry.dispose();
    b.staticMesh.geometry = geos.length
      ? (mergeGeometries(geos, false) ?? new BufferGeometry())
      : new BufferGeometry();
    geos.forEach((g) => g.dispose());
  }

  function resetParts(b: GiftBox) {
    b.bands.forEach((band, k) => {
      gsap.killTweensOf([band.position, band.rotation, band.scale]);
      band.position.set(0, BOX_SIZE.h - BAND_H * (k + 0.5), 0);
      band.rotation.set(0, 0, 0);
      band.scale.setScalar(1);
      if (band.material !== material) {
        (band.material as MeshStandardMaterial).dispose();
        band.material = material;
      }
      band.visible = !b.opened;
    });
    gsap.killTweensOf([b.lidPivot.rotation, b.bow.position, b.bow.scale, b.bow.rotation]);
    b.lidPivot.rotation.set(b.opened ? -BOX_LID_OPEN_ANGLE : 0, 0, 0);
    b.bow.position.set(0, LID_TOP, 0);
    b.bow.rotation.set(0, 0, 0);
    b.bow.scale.setScalar(1);
    b.bow.visible = !b.opened;
  }

  function applyOpenedVisuals(b: GiftBox) {
    b.innerGlow.visible = b.opened;
    b.innerGlow.scale.setScalar(BOX_INNER_GLOW_SIZE);
    (b.innerGlow.material as SpriteMaterial).opacity = 1;
    b.icon.visible = b.opened && b.kind !== null;
    b.icon.position.y = ICON_Y;
    b.icon.scale.setScalar(BOX_ICON_SIZE);
    (b.icon.material as SpriteMaterial).opacity = 1;
  }

  const handle: GiftBoxesHandle = {
    group,
    boxes,
    light,
    get: (id) => byId.get(id),
    applyLayout(seed, baseTheta) {
      const next = layoutBoxes(
        boxes.map((b) => b.id),
        seed,
        baseTheta,
      );
      boxes.forEach((b, i) => (b.placement = next[i]!));
      placeRing();
    },
    setOpened(id, kind, opened) {
      const b = byId.get(id);
      if (!b) return;
      b.opened = opened;
      b.kind = kind;
      resetParts(b);
      applyOpenedVisuals(b);
      if (!b.articulated) rebake(b);
    },
    setArticulated(id, on) {
      const b = byId.get(id);
      if (!b || b.articulated === on) return;
      b.articulated = on;
      if (!on) rebake(b);
      b.parts.visible = on;
      b.staticMesh.visible = !on;
      b.bob.scale.set(1, 1, 1);
    },
    resetParts,
    fadeOthers(focusId, duration) {
      const fadeOut = focusId !== null;
      const targets: Array<{ opacity: number }> = [faded];
      for (const b of boxes) {
        if (b.id === focusId) {
          b.staticMesh.material = material;
          continue;
        }
        if (fadeOut) b.staticMesh.material = faded;
        targets.push(b.innerGlow.material as SpriteMaterial, b.icon.material as SpriteMaterial);
      }
      gsap.killTweensOf(targets);
      return new Promise((resolve) => {
        gsap.to(targets, {
          opacity: fadeOut ? GIFT_OTHERS_OPACITY : 1,
          duration,
          ease: 'power2.out',
          onComplete: () => {
            if (!fadeOut) for (const b of boxes) b.staticMesh.material = material;
            resolve();
          },
        });
      });
    },
    facingRotation: (b) => b.placement.theta,
    makeFadingMaterial() {
      const m = selfLit(material.clone());
      m.transparent = true;
      m.depthWrite = false;
      return m;
    },
    update(_dt, time) {
      const w = (Math.PI * 2) / BOX_BOB.period;
      for (const b of boxes) {
        if (b.articulated) continue;
        if (!b.opened && !opts.reducedMotion) {
          b.bob.scale.y = 1 + BOX_BOB.amount * (0.5 - 0.5 * Math.cos(time * w + b.phase));
        } else if (b.icon.visible) {
          b.icon.position.y = ICON_Y + 0.035 * Math.sin(time * 1.8 + b.phase);
          (b.icon.material as SpriteMaterial).rotation = 0.12 * Math.sin(time * 1.1 + b.phase);
        }
      }
      glowBatch.update();
      iconBatch.update();
    },
  };

  placeRing();
  for (const b of boxes) {
    resetParts(b);
    rebake(b);
  }
  return handle;
}
