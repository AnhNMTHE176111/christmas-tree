import gsap from 'gsap';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Camera,
  Color,
  ConeGeometry,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from 'three';
import {
  CARD_FACE_BRIGHTNESS,
  CARD_FLIP_S,
  CARD_GLOW_SIZE,
  CARD_HEIGHT,
  CARD_HIDDEN_SHADE,
  CARD_HIT_SIZE,
  CARD_OPEN_SCALE,
  CARD_PULSE,
  CARD_PULSE_PERIOD_S,
  CARD_STRING_INSET,
  CARD_STRING_OPACITY,
  CARD_STRING_RISE,
  CARD_SWAY_AMPLITUDE,
  CARD_SWAY_SPEED,
  CARD_TILT,
  CARD_WIDTH,
  COLORS,
  LAYER_PICKABLE,
  PICK_OCCLUDER_RADIUS,
  TREE_FOLIAGE_BOTTOM,
  TREE_HEIGHT,
  TREE_INNER_CONE_COLOR,
  TREE_RADIUS,
} from '@/config';
import { addHitProxy } from '@/interaction/picker';
import type { SharedUniforms } from '@/scene/app-scene';
import { CARD_FADE_FACING } from '@/scene/polish-config';
import type { PickInfo } from '@/types';
import { HANGING_CARD_COUNT, layoutCards, type CardPlacement } from './card-layout';
import { createCardAtlas, waitForCardFonts } from './card-texture';

const cardVertex = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
attribute vec4 aCell;
attribute float aShade;
varying float vShade;
varying vec2 vUv;
varying vec2 vLocal;
varying vec4 vCell;
void main() {
  vLocal = uv;
  vShade = aShade;
  vCell = aCell;
  vUv = aCell.xy + uv * aCell.zw;
  vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const cardFragment = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform sampler2D uAtlas;
uniform vec3 uBackA;
uniform vec3 uBackB;
uniform vec3 uGold;
uniform float uBrightness;
uniform float uHiddenShade;
uniform vec3 uHiddenColor;
varying float vShade;
varying vec2 vUv;
varying vec2 vLocal;
varying vec4 vCell;
void main() {
  vec3 col;
  if (gl_FrontFacing) {
    vec4 t = texture2D(uAtlas, vUv);
    if (t.a < 0.5) discard;
    col = t.rgb;
  } else {
    // Back: mirrored cell alpha for the same rounded outline, red/cream diagonal stripes, gold rim.
    vec2 p = vec2(1.0 - vLocal.x, vLocal.y);
    float a = texture2D(uAtlas, vCell.xy + p * vCell.zw).a;
    if (a < 0.5) discard;
    float s = step(0.5, fract((p.x * 0.77 + p.y) * 7.0));
    col = mix(uBackA, uBackB, s);
    float edge = min(min(p.x, 1.0 - p.x) * 0.77, min(p.y, 1.0 - p.y));
    col = mix(uGold, col, smoothstep(0.035, 0.045, edge));
  }
  // Cards on the far side of the tree fade out completely (vShade → 0), sinking into the foliage
  // colour on the way so the transition never shows a dark rectangle.
  if (vShade < 0.01) discard;
  col *= uBrightness;
  gl_FragColor = vec4(mix(mix(uHiddenColor, col, uHiddenShade), col, vShade), vShade);
  #include <fog_fragment>
}
`;

const glowVertex = /* glsl */ `
uniform float uPointScale;
uniform float uSize;
attribute float aGlow;
varying float vGlow;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  vGlow = aGlow;
  gl_PointSize = aGlow > 0.001 ? uSize * uPointScale / -mv.z : 0.0;
}
`;
const glowFragment = /* glsl */ `
uniform vec3 uColor;
varying float vGlow;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float a = pow(1.0 - d, 2.2) * vGlow;
  gl_FragColor = vec4(uColor * a, 1.0);
}
`;

/** Distance of the "viewed" glow sprite behind the card plane (m). */
const GLOW_BEHIND = 0.2;

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface FocusTarget {
  /** Card centre in root-local coordinates (what the camera target becomes after yaw = −theta). */
  position: Vector3;
  /** Outward normal (root-local). */
  normal: Vector3;
  theta: number;
}

export interface Cards3DHandle {
  /** Parent group of everything card-related (add to app.root). */
  group: Group;
  markViewed(id: number): void;
  /** Sync the viewed set (e.g. after a reset). */
  setViewed(ids: readonly number[]): void;
  focusTargetOf(id: number): FocusTarget;
  /** Re-place cards for a new seed (debug reset). */
  applyLayout(seed: number): void;
  placements(): readonly CardPlacement[];
  /** Open: scale up + flip 180°. Close: back to rest. */
  setOpen(id: number, open: boolean, duration?: number): Promise<void>;
  /**
   * Fade one card out of (or back into) the scene. Used while its reading overlay is open: the
   * flipped card would otherwise fill the screen behind the panel with its striped back.
   */
  setHidden(id: number, hidden: boolean, duration?: number, delay?: number): void;
  /** Show every card again at once (debug reset / state sync). */
  showAll(): void;
  /** 1 = fully shown, 0 = faded out by setHidden (independent of the far-side shading). */
  visibilityOf(id: number): number;
  /** Resolves once the card faces were redrawn with the web fonts. */
  fontsReady: Promise<void>;
  update(dt: number, time: number): void;
}

interface CardRig {
  id: number;
  index: number;
  root: Group; // named card:<id>, positioned + oriented on the tree
  anim: Object3D; // open/close tween (scale, flip)
  pivot: Object3D; // hang point at the top edge: sway + pulse
  body: Object3D; // card centre
  phase: number;
  viewed: boolean;
  glow: number;
  /** setHidden() fade: 1 visible … 0 hidden (tweened). */
  vis: { value: number };
  placement: CardPlacement;
}

export interface Cards3DOptions {
  seed: number;
  viewedCards: readonly number[];
  shared: SharedUniforms;
  /** Used to shade cards on the far side of the tree. */
  camera: Camera;
  reducedMotion?: boolean;
}

/**
 * The 9 hanging cards (plan 06). Rendering is batched for the draw-call budget (plan 04, ≤ 40):
 * one InstancedMesh for all card faces/backs (canvas atlas), one LineSegments for the strings, one
 * Points for the "viewed" glow. Per-card Object3D rigs (never rendered) drive the animation and
 * carry the pick info + hit proxies, so picking / screenPositionOf work on `card:<id>`.
 */
export function createCards3D(opts: Cards3DOptions): Cards3DHandle {
  const group = new Group();
  group.name = 'cards';
  const atlas = createCardAtlas(HANGING_CARD_COUNT);

  const rigs: CardRig[] = [];
  for (let i = 0; i < HANGING_CARD_COUNT; i++) {
    const id = i + 1;
    const root = new Group();
    root.name = `card:${id}`;
    root.userData.pick = { type: 'card', id } satisfies PickInfo;
    const anim = new Object3D();
    const pivot = new Object3D();
    pivot.position.y = CARD_HEIGHT / 2;
    const body = new Object3D();
    body.position.y = -CARD_HEIGHT / 2;
    body.updateMatrix();
    pivot.add(body);
    anim.add(pivot);
    root.add(anim);
    const proxy = addHitProxy(root, 'box', { x: CARD_HIT_SIZE.w, y: CARD_HIT_SIZE.h, z: 0.05 }, 1);
    proxy.name = `card:${id}#hit`;
    group.add(root);
    rigs.push({
      id,
      index: i,
      root,
      anim,
      pivot,
      body,
      phase: i * 1.7,
      viewed: opts.viewedCards.includes(id),
      glow: 0,
      vis: { value: 1 },
      placement: { id, x: 0, y: 0, z: 0, theta: 0, rho: 1 },
    });
  }
  const rigById = (id: number) => {
    const r = rigs[id - 1];
    if (!r) throw new Error(`no hanging card ${id}`);
    return r;
  };

  // ---- Instanced card mesh
  const cardGeo = new PlaneGeometry(CARD_WIDTH, CARD_HEIGHT);
  const cells = new Float32Array(HANGING_CARD_COUNT * 4);
  rigs.forEach((r) => cells.set(atlas.cellUv(r.index), r.index * 4));
  cardGeo.setAttribute('aCell', new InstancedBufferAttribute(cells, 4));
  const shade = new Float32Array(HANGING_CARD_COUNT).fill(1);
  const shadeAttr = new InstancedBufferAttribute(shade, 1);
  cardGeo.setAttribute('aShade', shadeAttr);
  const cardMat = new ShaderMaterial({
    uniforms: {
      ...UniformsUtils.clone(UniformsLib.fog),
      uAtlas: { value: atlas.texture },
      uBackA: { value: new Color(COLORS.red) },
      uBackB: { value: new Color(COLORS.cream) },
      uGold: { value: new Color(COLORS.gold) },
      uBrightness: { value: CARD_FACE_BRIGHTNESS },
      uHiddenShade: { value: CARD_HIDDEN_SHADE },
      uHiddenColor: { value: new Color(TREE_INNER_CONE_COLOR) },
    },
    vertexShader: cardVertex,
    fragmentShader: cardFragment,
    side: DoubleSide,
    fog: true,
    // Blended so far-side cards can fade out. Still writes depth; drawn right after the inner cone
    // (renderOrder 1) and before the additive foliage particles (2), like an opaque mesh would be.
    transparent: true,
    depthWrite: true,
  });
  const mesh = new InstancedMesh(cardGeo, cardMat, HANGING_CARD_COUNT);
  mesh.name = 'cards-mesh';
  mesh.frustumCulled = false;
  mesh.renderOrder = 1.5;
  group.add(mesh);

  // ---- Strings (one draw call)
  const stringPos = new Float32Array(HANGING_CARD_COUNT * 6);
  const stringGeo = new BufferGeometry();
  stringGeo.setAttribute('position', new BufferAttribute(stringPos, 3));
  // RGBA per vertex: the string fades out together with its card (alpha = facing shade).
  const stringCol = new Float32Array(HANGING_CARD_COUNT * 8);
  const gold = new Color(COLORS.gold);
  for (let i = 0; i < HANGING_CARD_COUNT * 2; i++) {
    stringCol[i * 4] = gold.r;
    stringCol[i * 4 + 1] = gold.g;
    stringCol[i * 4 + 2] = gold.b;
    stringCol[i * 4 + 3] = 1;
  }
  const stringColAttr = new BufferAttribute(stringCol, 4);
  stringGeo.setAttribute('color', stringColAttr);
  const strings = new LineSegments(
    stringGeo,
    new LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: CARD_STRING_OPACITY,
      depthWrite: false,
    }),
  );
  strings.name = 'card-strings';
  strings.frustumCulled = false;
  group.add(strings);

  // ---- Viewed glow (one draw call)
  const glowPos = new Float32Array(HANGING_CARD_COUNT * 3);
  const glowVal = new Float32Array(HANGING_CARD_COUNT);
  const glowGeo = new BufferGeometry();
  glowGeo.setAttribute('position', new BufferAttribute(glowPos, 3));
  const glowAttr = new BufferAttribute(glowVal, 1);
  glowGeo.setAttribute('aGlow', glowAttr);
  const glowMat = new ShaderMaterial({
    uniforms: {
      uPointScale: opts.shared.uPointScale,
      uSize: { value: CARD_GLOW_SIZE },
      uColor: { value: new Color(COLORS.gold) },
    },
    vertexShader: glowVertex,
    fragmentShader: glowFragment,
    blending: AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const glow = new Points(glowGeo, glowMat);
  glow.name = 'card-glow';
  glow.frustumCulled = false;
  glow.renderOrder = 2;
  group.add(glow);

  // ---- Pick occluder: invisible cone inside the canopy on the PICKABLE layer. The picker stops at
  // it, so cards on the far side of the tree can't be tapped through the foliage.
  const occH = TREE_HEIGHT - TREE_FOLIAGE_BOTTOM;
  const occluder = new Mesh(
    new ConeGeometry(TREE_RADIUS * PICK_OCCLUDER_RADIUS, occH, 16, 1, true),
    new MeshBasicMaterial({ visible: false, side: DoubleSide }),
  );
  occluder.position.y = TREE_FOLIAGE_BOTTOM + occH / 2;
  occluder.layers.set(LAYER_PICKABLE);
  occluder.userData.pickOccluder = true;
  occluder.name = 'pick-occluder';
  group.add(occluder);

  let placements: CardPlacement[] = [];
  const tmpTop = new Vector3();

  function applyLayout(seed: number) {
    placements = layoutCards(seed);
    for (const p of placements) {
      const r = rigById(p.id);
      r.placement = p;
      r.root.position.set(p.x, p.y, p.z);
      // Face outward (+z → (sinθ, 0, cosθ)), top leaning slightly back toward the trunk.
      r.root.rotation.set(-CARD_TILT, p.theta, 0, 'YXZ');
      r.root.updateMatrix();
      // String: card top → a point on the canopy above and slightly inside.
      tmpTop.set(0, CARD_HEIGHT / 2, 0).applyMatrix4(r.root.matrix);
      const o = r.index * 6;
      stringPos[o] = tmpTop.x;
      stringPos[o + 1] = tmpTop.y;
      stringPos[o + 2] = tmpTop.z;
      const inset = p.rho * CARD_STRING_INSET;
      stringPos[o + 3] = Math.sin(p.theta) * inset;
      stringPos[o + 4] = tmpTop.y + CARD_STRING_RISE;
      stringPos[o + 5] = Math.cos(p.theta) * inset;
      // Glow sits behind the card. Deep enough that the card (which writes depth) still hides the
      // screen-facing sprite when seen at an angle; at 0.04 m it washed oblique cards out.
      glowPos[r.index * 3] = p.x - Math.sin(p.theta) * GLOW_BEHIND;
      glowPos[r.index * 3 + 1] = p.y;
      glowPos[r.index * 3 + 2] = p.z - Math.cos(p.theta) * GLOW_BEHIND;
    }
    stringGeo.attributes.position!.needsUpdate = true;
    glowGeo.attributes.position!.needsUpdate = true;
  }

  const drawAll = () => rigs.forEach((r) => atlas.draw(r.index, r.id, r.viewed));
  applyLayout(opts.seed);
  drawAll();
  // Redraw once the web fonts are in (canvas text otherwise uses the fallback font).
  const fontsReady = waitForCardFonts().then(drawAll);

  function setViewedFlag(r: CardRig, viewed: boolean) {
    if (r.viewed === viewed) return;
    r.viewed = viewed;
    atlas.draw(r.index, r.id, viewed);
  }

  const m = new Matrix4();
  const camLocal = new Vector3();
  const inv = new Matrix4();
  const glowOut = new Float32Array(HANGING_CARD_COUNT);
  return {
    group,
    fontsReady,
    markViewed(id) {
      if (id < 1 || id > HANGING_CARD_COUNT) return;
      setViewedFlag(rigById(id), true);
    },
    setViewed(ids) {
      for (const r of rigs) setViewedFlag(r, ids.includes(r.id));
    },
    focusTargetOf(id) {
      const p = rigById(id).placement;
      return {
        position: new Vector3(p.x, p.y, p.z),
        normal: new Vector3(Math.sin(p.theta), 0, Math.cos(p.theta)),
        theta: p.theta,
      };
    },
    applyLayout,
    placements: () => placements,
    setOpen(id, open, duration = CARD_FLIP_S) {
      const r = rigById(id);
      gsap.killTweensOf([r.anim.scale, r.anim.rotation]);
      const s = open ? CARD_OPEN_SCALE : 1;
      return new Promise<void>((resolve) => {
        gsap.to(r.anim.scale, { x: s, y: s, z: s, duration, ease: 'power2.inOut' });
        gsap.to(r.anim.rotation, {
          y: open ? Math.PI : 0,
          duration,
          ease: 'power2.inOut',
          onComplete: () => resolve(),
        });
      });
    },
    setHidden(id, hidden, duration = 0.35, delay = 0) {
      const r = rigById(id);
      gsap.killTweensOf(r.vis);
      const value = hidden ? 0 : 1;
      if (duration <= 0 && delay <= 0) r.vis.value = value;
      else gsap.to(r.vis, { value, duration, delay, ease: hidden ? 'power1.in' : 'power1.out' });
    },
    showAll() {
      for (const r of rigs) {
        gsap.killTweensOf(r.vis);
        r.vis.value = 1;
      }
    },
    visibilityOf: (id) => rigById(id).vis.value,
    update(dt, time) {
      let glowDirty = false;
      let stringsDirty = false;
      // Camera position in the cards' (root-local) space, for the far-side shading.
      group.updateWorldMatrix(true, false);
      opts.camera.getWorldPosition(camLocal);
      camLocal.applyMatrix4(inv.copy(group.matrixWorld).invert());
      for (let i = 0; i < rigs.length; i++) {
        const r = rigs[i]!;
        r.pivot.rotation.z = opts.reducedMotion
          ? 0
          : CARD_SWAY_AMPLITUDE * Math.sin(time * CARD_SWAY_SPEED + r.phase);
        const pulse =
          r.viewed || opts.reducedMotion
            ? 1
            : 1 +
              (CARD_PULSE / 2) *
                (1 + Math.sin((time * Math.PI * 2) / CARD_PULSE_PERIOD_S + r.phase));
        r.pivot.scale.setScalar(pulse);
        const target = r.viewed ? 1 : 0;
        if (r.glow !== target)
          r.glow += Math.sign(target - r.glow) * Math.min(Math.abs(target - r.glow), dt * 1.5);
        const p = r.placement;
        const dx = camLocal.x - p.x;
        const dz = camLocal.z - p.z;
        const facing =
          (dx * Math.sin(p.theta) + dz * Math.cos(p.theta)) / (Math.hypot(dx, dz) || 1);
        const sh = smoothstep(CARD_FADE_FACING[0], CARD_FADE_FACING[1], facing) * r.vis.value;
        if (shade[i] !== sh) {
          shade[i] = sh;
          stringCol[i * 8 + 3] = sh;
          stringCol[i * 8 + 7] = sh;
          stringsDirty = true;
        }
        const g = r.glow * sh * sh;
        if (glowOut[i] !== g) {
          glowOut[i] = g;
          glowVal[i] = g;
          glowDirty = true;
        }
        // instance matrix = root · anim · pivot · body (all relative to `group`)
        r.anim.updateMatrix();
        r.pivot.updateMatrix();
        m.copy(r.root.matrix)
          .multiply(r.anim.matrix)
          .multiply(r.pivot.matrix)
          .multiply(r.body.matrix);
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
      shadeAttr.needsUpdate = true;
      if (stringsDirty) stringColAttr.needsUpdate = true;
      if (glowDirty) glowAttr.needsUpdate = true;
    },
  };
}
