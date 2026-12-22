/**
 * Landmark kit (plan 16): the ONE shared helper of the background landmarks.
 *
 * Copied from docs/plans/16-background-landmarks.md (§4), frozen while the six tracks worked in
 * parallel. Changed by track A in the integration round (§17): plate first in the buffer +
 * setLabelVisible, softer 112-triangle mound, plate kept on screen (|plateX| <= 2.5).
 *
 * Local frame of a landmark: +X = right as seen from the tree, +Y = up, +Z = towards the tree.
 * While building, y = 0 is the TOP of the snowy mound (the kit lifts everything by
 * LANDMARK_MOUND_HEIGHT + lift). In the finished group, y = 0 is the ground. 1 unit = 1 scene metre.
 * One landmark = one Mesh = one draw call: non-indexed flat triangles with baked vertex colours.
 */
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  Mesh,
  MeshLambertMaterial,
  SRGBColorSpace,
} from 'three';
import type { PerfTier } from '@/types';

export type Vec3 = readonly [number, number, number];

/** Ring order after the LED sign (owner decision, 2026-12-22). */
export const LANDMARK_SLUGS = [
  'thang-long-capital',
  'fpt-university',
  'dai-hoc-cong-doan',
  'tay-ho-riverview',
  'homestay',
] as const;
export type LandmarkSlug = (typeof LANDMARK_SLUGS)[number];

export interface LandmarkBuildOptions {
  tier: PerfTier;
  /** Name-plate text ('\n' starts a second line). null or '' = no plate. */
  label?: string | null;
}

export interface LandmarkBuild {
  /** Origin on the ground at the centre of the mound; local +Z faces the tree. */
  group: Group;
  /** Height of the mound top above the ground: LANDMARK_MOUND_HEIGHT + lift. */
  baseHeight: number;
  /** Triangles drawn on high/mid tier (core + detail). */
  triangles: number;
  /** Triangles drawn on low tier (core only). */
  coreTriangles: number;
  setTier(tier: PerfTier): void;
  /**
   * Show or hide the name plate (track A hides it unless the landmark faces the camera, so the
   * plates of two neighbouring mounds never land on the same spot). No-op without a plate.
   */
  setLabelVisible(on: boolean): void;
  /** Optional per-frame hook; it must not allocate. Static landmarks omit it. */
  update?(time: number): void;
  dispose(): void;
}

export type LandmarkBuilder = (opts: LandmarkBuildOptions) => LandmarkBuild;

/** What every `src/scene/landmarks/<slug>.ts` exports. */
export interface LandmarkModule {
  SLUG: LandmarkSlug;
  TRIANGLE_BUDGET: number;
  /** Signature features, same order as the checklist of that landmark in plan 16. */
  SIGNATURE: readonly string[];
  build: LandmarkBuilder;
}

export const LANDMARK_MOUND_HEIGHT = 0.55;
/** Triangles the kit adds in finish(): the mound always, the plate when a label is given. */
export const LANDMARK_MOUND_TRIANGLES = 112;
export const LANDMARK_PLATE_TRIANGLES = 16;
/** Geometry above the mound must stay inside |x| <= HALF_WIDTH, |z| <= PAD_B. */
export const LANDMARK_HALF_WIDTH = 3.6;
/** Highest point allowed, measured from the GROUND (so a landmark may be MAX_TOP - baseHeight tall). */
export const LANDMARK_MAX_TOP = 6.75;
/** The mound top is the superellipse (|x| / PAD_A)^4 + (|z| / PAD_B)^4 <= 1. */
export const LANDMARK_PAD_A = 4.0;
export const LANDMARK_PAD_B = 1.95;
export const LANDMARK_SNOW = '#e8efff';
export const LANDMARK_SNOW_SHADE = '#8a9acb';
/** Mound top and lower slope: dimmer and bluer than roof snow, so mounds read as night hills. */
export const LANDMARK_SNOW_TOP = '#b4c1e4';
export const LANDMARK_SNOW_FOOT = '#5a6a9e';
export const LANDMARK_FONT = '"Be Vietnam Pro", "Segoe UI", Roboto, Arial, sans-serif';
export const LANDMARK_SHEET_W = 1024;
export const LANDMARK_SHEET_H = 256;

/** Shared by every landmark material; track A may drive them (tier, isolation "daylight" view). */
export const landmarkUniforms = {
  uSelfLight: { value: 0.3 },
  uGlow: { value: 1 },
  uFogScale: { value: 0.45 },
};

export function setLandmarkTier(tier: PerfTier): void {
  landmarkUniforms.uSelfLight.value = tier === 'low' ? 0.38 : 0.3;
  landmarkUniforms.uGlow.value = tier === 'low' ? 1.25 : 1;
}

export function insideLandmarkPad(x: number, z: number, tolerance = 1e-6): boolean {
  return (Math.abs(x) / LANDMARK_PAD_A) ** 4 + (Math.abs(z) / LANDMARK_PAD_B) ** 4 <= 1 + tolerance;
}

export interface FaceOptions {
  /** Self-emission as a multiple of the face colour (lit windows, signs, lamps). Default 0. */
  glow?: number;
  /** false = skip the baked directional shade (decals, light sources). Default true. */
  shade?: boolean;
}

export interface BoxOptions extends FaceOptions {
  /** Colour of the +Y face, e.g. LANDMARK_SNOW for a snow-capped roof. Default: the box colour. */
  top?: string;
  /** Faces to emit: x/X = left/right, y/Y = bottom/top, z/Z = back/front. Default 'xXYzZ'. */
  faces?: string;
}

export interface PrismOptions extends FaceOptions {
  /** Arc in degrees: 0 = +Z (towards the tree), 90 = +X, 270 = -X. Default 0..360. */
  from?: number;
  to?: number;
  /** Emit the top cap (ignored when r1 = 0). Default true. */
  cap?: boolean;
  /** Colour of the top cap. Default: the prism colour. */
  top?: string;
}

export interface BlobOptions extends FaceOptions {
  /** Sides of the blob. Default 5 (20 triangles). */
  sides?: number;
  /** Colour of the top fan, e.g. LANDMARK_SNOW. Default: the blob colour. */
  top?: string;
}

export interface WindowOptions {
  /** Bottom-left corner of the grid as seen from the front of the wall. */
  origin: Vec3;
  /** Unit vector along the wall, left to right when looking at it. Default +X (wall faces +Z). */
  right?: Vec3;
  cols: number;
  rows: number;
  /** Cell pitch and window size in metres. */
  cellW: number;
  cellH: number;
  winW: number;
  winH: number;
  /** Colour of unlit glass; null = emit lit windows only (saves triangles). */
  dark: string | null;
  /** Colour(s) of lit windows. Default '#ffd58a'. */
  lit?: string | readonly string[];
  /** Share of lit windows, 0..1, deterministic from the kit seed. Default 0.35. */
  litRatio?: number;
  /** Glow of lit windows. Default 1. */
  glow?: number;
  /** Return true to leave the cell (col, row) empty; row 0 is the bottom row. */
  skip?: (col: number, row: number) => boolean;
  /** Offset out of the wall against z-fighting. Default 0.012. */
  lift?: number;
}

export interface TextOptions extends FaceOptions {
  /** Centre of the decal and its size in metres. */
  center: Vec3;
  width: number;
  height: number;
  /** Text colour. Without `bg` only the glyphs are visible (alpha-tested, free-standing letters). */
  color: string;
  /** Opaque panel colour behind the text. */
  bg?: string;
  /** Outline colour of the glyphs. */
  stroke?: string;
  /** Default +X / +Y (a wall facing the tree). Use up = [0, 0, -1] to lay text flat on the ground. */
  right?: Vec3;
  up?: Vec3;
  /** CSS font family list and weight. Default LANDMARK_FONT, 600. */
  font?: string;
  weight?: number;
  /** Sheet pixels per metre of decal width. Default 160. */
  resolution?: number;
  /** Offset along the decal normal against z-fighting. Default 0.015. */
  lift?: number;
}

type Uv3 = readonly [number, number, number, number, number, number];

interface Frame {
  x: number;
  y: number;
  z: number;
  cos: number;
  sin: number;
}

interface Bucket {
  pos: number[];
  nor: number[];
  col: number[];
  uv: number[];
  glow: number[];
}

const DEG = Math.PI / 180;
const X_AXIS: Vec3 = [1, 0, 0];
const Y_AXIS: Vec3 = [0, 1, 0];
const WHITE_U = 4 / LANDMARK_SHEET_W;
const WHITE_V = 1 - 4 / LANDMARK_SHEET_H;
const WHITE: Uv3 = [WHITE_U, WHITE_V, WHITE_U, WHITE_V, WHITE_U, WHITE_V];

const bucket = (): Bucket => ({ pos: [], nor: [], col: [], uv: [], glow: [] });

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Lambert + vertex colours + optional text sheet, patched with: a self-light term (the scene has
 * only a dim hemisphere light), a per-vertex glow (attribute `aGlow`) and a reduced fog.
 */
export function createLandmarkMaterial(map: CanvasTexture | null): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true, map, alphaTest: 0.4 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, landmarkUniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float aGlow;\nvarying float vGlow;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vGlow;\nuniform float uSelfLight;\nuniform float uGlow;\nuniform float uFogScale;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (uSelfLight + vGlow * uGlow);',
      )
      .replace(
        '#include <fog_fragment>',
        '#if defined( USE_FOG ) && !defined( FOG_EXP2 )\ngl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, smoothstep( fogNear, fogFar, vFogDepth ) * uFogScale );\n#endif',
      );
  };
  material.customProgramCacheKey = () => 'landmark-v1';
  return material;
}

export class LandmarkKit {
  /** Deterministic random in [0, 1): the same seed gives the same landmark on every load. */
  readonly random: () => number;
  private readonly core = bucket();
  private readonly extra = bucket();
  private readonly plateBucket = bucket();
  private target: Bucket;
  private readonly frames: Frame[] = [];
  private frame: Frame;
  private readonly lift: number;
  private readonly base: number;
  private readonly tmp = new Color();
  private readonly canvas: HTMLCanvasElement | null = null;
  private readonly ctx: CanvasRenderingContext2D | null = null;
  private shelfX = 16;
  private shelfY = 0;
  private shelfH = 12;

  /**
   * @param seed  Seed of `random` and of the lit-window pattern.
   * @param lift  Extra height of the snowy hill (0..3 m). Low, wide landmarks use it to rise above
   *              the lower half of the tree, which hides the centre of the ring from the camera.
   */
  constructor(seed = 1, lift = 0) {
    this.random = mulberry32(seed);
    this.target = this.core;
    this.lift = Math.min(3, Math.max(0, lift));
    this.base = LANDMARK_MOUND_HEIGHT + this.lift;
    this.frame = this.rootFrame();
    if (typeof document !== 'undefined') {
      this.canvas = document.createElement('canvas');
      this.canvas.width = LANDMARK_SHEET_W;
      this.canvas.height = LANDMARK_SHEET_H;
      this.ctx = this.canvas.getContext('2d');
      if (this.ctx) {
        // Texel block sampled by every face that has no text.
        this.ctx.fillStyle = '#ffffff';
        this.ctx.fillRect(0, 0, 12, 12);
      }
    }
  }

  /** Enter a child frame: translate, then rotate about +Y (degrees, counter-clockwise from above). */
  push(x: number, y: number, z: number, yawDeg = 0): this {
    const f = this.frame;
    const c = Math.cos(yawDeg * DEG);
    const s = Math.sin(yawDeg * DEG);
    this.frames.push(f);
    this.frame = {
      x: f.x + x * f.cos + z * f.sin,
      y: f.y + y,
      z: f.z - x * f.sin + z * f.cos,
      cos: f.cos * c - f.sin * s,
      sin: f.sin * c + f.cos * s,
    };
    return this;
  }

  pop(): this {
    const f = this.frames.pop();
    if (f) this.frame = f;
    return this;
  }

  /** Geometry emitted inside `fn` is "detail": it is not drawn on the low tier. */
  detail(fn: () => void): this {
    const previous = this.target;
    this.target = this.extra;
    fn();
    this.target = previous;
    return this;
  }

  /** Triangle a, b, c counter-clockwise when seen from its front. */
  tri(a: Vec3, b: Vec3, c: Vec3, color: string, o: FaceOptions = {}): this {
    this.put(a, b, c, color, o, WHITE);
    return this;
  }

  /** Quad a, b, c, d counter-clockwise when seen from its front. */
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, color: string, o: FaceOptions = {}): this {
    this.put(a, b, c, color, o, WHITE);
    this.put(a, c, d, color, o, WHITE);
    return this;
  }

  /** Axis-aligned box (in the current frame). 2 triangles per face, no bottom by default. */
  box(
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    color: string,
    o: BoxOptions = {},
  ): this {
    const faces = o.faces ?? 'xXYzZ';
    if (faces.includes('Z'))
      this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color, o);
    if (faces.includes('z'))
      this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color, o);
    if (faces.includes('X'))
      this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], color, o);
    if (faces.includes('x'))
      this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color, o);
    if (faces.includes('Y'))
      this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], o.top ?? color, o);
    if (faces.includes('y'))
      this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color, o);
    return this;
  }

  /**
   * N-gon frustum around the vertical axis (cx, cz): cylinder (r0 = r1), cone (r1 = 0), or an arc
   * of one (`from`/`to`). 2 triangles per side, +1 per side for the top cap.
   */
  prism(
    cx: number,
    cz: number,
    y0: number,
    y1: number,
    r0: number,
    r1: number,
    sides: number,
    color: string,
    o: PrismOptions = {},
  ): this {
    const from = (o.from ?? 0) * DEG;
    const step = (((o.to ?? 360) - (o.from ?? 0)) * DEG) / sides;
    const at = (i: number, r: number, y: number): Vec3 => [
      cx + r * Math.sin(from + i * step),
      y,
      cz + r * Math.cos(from + i * step),
    ];
    for (let i = 0; i < sides; i++) {
      const a = at(i, r0, y0);
      const b = at(i + 1, r0, y0);
      const c = at(i + 1, r1, y1);
      const d = at(i, r1, y1);
      this.put(a, b, c, color, o, WHITE);
      this.put(a, c, d, color, o, WHITE);
      if (r1 > 0 && o.cap !== false) this.put([cx, y1, cz], d, c, o.top ?? color, o, WHITE);
    }
    return this;
  }

  /** Low-poly faceted ball centred on (cx, cy, cz): tree crowns, bushes, lamp globes. */
  blob(cx: number, cy: number, cz: number, r: number, color: string, o: BlobOptions = {}): this {
    const n = o.sides ?? 5;
    const side: PrismOptions = { glow: o.glow, shade: o.shade, cap: false };
    this.prism(cx, cz, cy - 0.8 * r, cy - 0.2 * r, 0, r, n, color, side);
    this.prism(cx, cz, cy - 0.2 * r, cy + 0.4 * r, r, 0.8 * r, n, color, side);
    this.prism(cx, cz, cy + 0.4 * r, cy + r, 0.8 * r, 0, n, o.top ?? color, side);
    return this;
  }

  /** Grid of window quads on a vertical wall; a deterministic share of them is lit and glows. */
  windows(o: WindowOptions): this {
    const r = o.right ?? X_AXIS;
    const lift = o.lift ?? 0.012;
    const nx = -r[2] * lift;
    const nz = r[0] * lift;
    const lit = typeof o.lit === 'string' ? [o.lit] : (o.lit ?? []);
    const ratio = o.litRatio ?? 0.35;
    const glow = o.glow ?? 1;
    const dark = o.dark;
    for (let row = 0; row < o.rows; row++) {
      for (let col = 0; col < o.cols; col++) {
        const on = this.random() < ratio;
        const color = lit[Math.floor(this.random() * lit.length)] ?? '#ffd58a';
        if (o.skip?.(col, row)) continue;
        const s = col * o.cellW + (o.cellW - o.winW) / 2;
        const t = o.origin[1] + row * o.cellH + (o.cellH - o.winH) / 2;
        const at = (ds: number, dt: number): Vec3 => [
          o.origin[0] + r[0] * (s + ds) + nx,
          t + dt,
          o.origin[2] + r[2] * (s + ds) + nz,
        ];
        const a = at(0, 0);
        const b = at(o.winW, 0);
        const c = at(o.winW, o.winH);
        const d = at(0, o.winH);
        if (on) this.quad(a, b, c, d, color, { glow, shade: false });
        else if (dark !== null) this.quad(a, b, c, d, dark);
      }
    }
    return this;
  }

  /**
   * Text decal (2 triangles) drawn into this landmark's canvas sheet. Vietnamese is fine: the text
   * is NFC-normalised and auto-fitted. '\n' starts a new line. Call it AFTER fonts are ready
   * (track A guarantees this for builders). Without a canvas (unit tests) it emits a flat panel.
   */
  text(str: string, o: TextOptions): this {
    const r = o.right ?? X_AXIS;
    const u = o.up ?? Y_AXIS;
    const lift = o.lift ?? 0.015;
    const nx = (r[1] * u[2] - r[2] * u[1]) * lift;
    const ny = (r[2] * u[0] - r[0] * u[2]) * lift;
    const nz = (r[0] * u[1] - r[1] * u[0]) * lift;
    const at = (s: number, t: number): Vec3 => [
      o.center[0] + r[0] * s + u[0] * t + nx,
      o.center[1] + r[1] * s + u[1] * t + ny,
      o.center[2] + r[2] * s + u[2] * t + nz,
    ];
    const hw = o.width / 2;
    const hh = o.height / 2;
    const a = at(-hw, -hh);
    const b = at(hw, -hh);
    const c = at(hw, hh);
    const d = at(-hw, hh);
    const face: FaceOptions = { glow: o.glow, shade: false };
    const rect = this.draw(str, o);
    if (!rect) return this.quad(a, b, c, d, o.bg ?? o.color, face);
    const [u0, v0, u1, v1] = rect;
    this.put(a, b, c, '#ffffff', face, [u0, v0, u1, v0, u1, v1]);
    this.put(a, c, d, '#ffffff', face, [u0, v0, u1, v1, u0, v1]);
    return this;
  }

  /**
   * Adds the snowy mound and (when `opts.label` is set) the name plate at x = plateX, then builds
   * the single mesh. Call it exactly once, last.
   */
  finish(name: string, opts: LandmarkBuildOptions, plateX = -2.75): LandmarkBuild {
    this.frames.length = 0;
    this.frame = this.rootFrame();
    this.target = this.core;
    this.mound();
    if (opts.label) {
      // Beyond ±2.5 m the plate (at the front foot, nearer the camera) leaves a portrait screen.
      plateX = Math.max(-2.5, Math.min(2.5, plateX));
      // The plate goes FIRST in the buffer: hiding it is just a drawRange start offset.
      this.target = this.plateBucket;
      this.plate(opts.label, plateX);
      this.target = this.core;
    }

    const { core, extra, plateBucket } = this;
    const attribute = (key: keyof Bucket, size: number): BufferAttribute =>
      new BufferAttribute(
        new Float32Array([...plateBucket[key], ...core[key], ...extra[key]]),
        size,
      );
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', attribute('pos', 3));
    geometry.setAttribute('normal', attribute('nor', 3));
    geometry.setAttribute('color', attribute('col', 3));
    geometry.setAttribute('uv', attribute('uv', 2));
    geometry.setAttribute('aGlow', attribute('glow', 1));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    let texture: CanvasTexture | null = null;
    if (this.canvas) {
      texture = new CanvasTexture(this.canvas);
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = 4;
    }
    const material = createLandmarkMaterial(texture);
    const mesh = new Mesh(geometry, material);
    mesh.name = `${name}:mesh`;
    const group = new Group();
    group.name = name;
    group.add(mesh);

    const plateVertices = plateBucket.pos.length / 3;
    const coreVertices = plateVertices + core.pos.length / 3;
    const allVertices = coreVertices + extra.pos.length / 3;
    let low = opts.tier === 'low';
    let plateShown = true;
    const applyRange = () => {
      const start = plateShown ? 0 : plateVertices;
      geometry.setDrawRange(start, (low ? coreVertices : allVertices) - start);
    };
    const setTier = (tier: PerfTier): void => {
      setLandmarkTier(tier);
      low = tier === 'low';
      applyRange();
    };
    setTier(opts.tier);

    return {
      group,
      baseHeight: this.base,
      triangles: allVertices / 3,
      coreTriangles: coreVertices / 3,
      setTier,
      setLabelVisible: (on: boolean) => {
        if (on === plateShown) return;
        plateShown = on;
        applyRange();
      },
      dispose: () => {
        geometry.dispose();
        material.dispose();
        texture?.dispose();
      },
    };
  }

  private rootFrame(): Frame {
    return { x: 0, y: this.base, z: 0, cos: 1, sin: 0 };
  }

  private put(a: Vec3, b: Vec3, c: Vec3, color: string, o: FaceOptions, uv: Uv3): void {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    if (length < 1e-10) return; // Degenerate (e.g. the tip of a cone): skip.

    const f = this.frame;
    const wx = (nx * f.cos + nz * f.sin) / length;
    const wy = ny / length;
    const wz = (-nx * f.sin + nz * f.cos) / length;
    // Baked "key light from the tree": front 1.0, top 1.05, sides 0.78, back 0.68.
    const shade =
      o.shade === false ? 1 : 0.84 + 0.16 * wz + 0.21 * Math.max(0, wy) - 0.06 * Math.abs(wx);
    const rgb = this.tmp.set(color);
    const glow = o.glow ?? 0;
    const t = this.target;
    const points = [a, b, c] as const;
    for (let i = 0; i < 3; i++) {
      const p = points[i] ?? a;
      t.pos.push(f.x + p[0] * f.cos + p[2] * f.sin, f.y + p[1], f.z - p[0] * f.sin + p[2] * f.cos);
      t.nor.push(wx, wy, wz);
      t.col.push(rgb.r * shade, rgb.g * shade, rgb.b * shade);
      t.uv.push(uv[i * 2] ?? WHITE_U, uv[i * 2 + 1] ?? WHITE_V);
      t.glow.push(glow);
    }
  }

  /** Reserve a rectangle of the sheet, draw the text, return its UV rect [u0, v0, u1, v1]. */
  private draw(str: string, o: TextOptions): readonly [number, number, number, number] | null {
    const ctx = this.ctx;
    if (!ctx) return null;
    const w = Math.min(LANDMARK_SHEET_W - 8, Math.round(o.width * (o.resolution ?? 160)));
    const h = Math.max(8, Math.round((w * o.height) / o.width));
    if (this.shelfX + w + 4 > LANDMARK_SHEET_W) {
      this.shelfX = 0;
      this.shelfY += this.shelfH + 4;
      this.shelfH = 0;
    }
    if (this.shelfY + h > LANDMARK_SHEET_H) {
      console.warn(`[landmark] text sheet is full; "${str}" is drawn as a flat panel`);
      return null;
    }
    const x = this.shelfX;
    const y = this.shelfY;
    this.shelfX += w + 4;
    this.shelfH = Math.max(this.shelfH, h);

    if (o.bg) {
      ctx.fillStyle = o.bg;
      ctx.fillRect(x, y, w, h);
    }
    const lines = str.normalize('NFC').split('\n');
    const family = o.font ?? LANDMARK_FONT;
    const weight = o.weight ?? 600;
    let size = h / (lines.length * 1.45);
    ctx.font = `${weight} ${size}px ${family}`;
    const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
    if (widest > w * 0.94) size *= (w * 0.94) / widest;
    ctx.font = `${weight} ${size}px ${family}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    lines.forEach((line, i) => {
      const cy = y + (h * (i + 0.5)) / lines.length + size * 0.04;
      if (o.stroke) {
        ctx.strokeStyle = o.stroke;
        ctx.lineWidth = size * 0.12;
        ctx.strokeText(line, x + w / 2, cy);
      }
      ctx.fillStyle = o.color;
      ctx.fillText(line, x + w / 2, cy);
    });
    return [
      x / LANDMARK_SHEET_W,
      1 - (y + h) / LANDMARK_SHEET_H,
      (x + w) / LANDMARK_SHEET_W,
      1 - y / LANDMARK_SHEET_H,
    ];
  }

  /**
   * Snowy mound (112 triangles): flat superellipse top at y = 0, a rounded brow, a shoulder and a
   * wider, bluer foot down to the ground. Radii wobble a little (seeded, never past the plate line)
   * so the hill is not a clean pale mesa.
   */
  private mound(): void {
    const n = 16;
    const growA = 0.4 + 0.15 * this.lift;
    const growB = 0.4 + 0.45 * this.lift;
    const wobble = mulberry32(0x5eed + Math.round(this.lift * 100));
    const jitter = Array.from({ length: n }, () => 0.8 + 0.2 * wobble());
    const ring = (i: number, grow: number, y: number): Vec3 => {
      const t = (i / n) * Math.PI * 2;
      const c = Math.cos(t);
      const s = Math.sin(t);
      const g = grow * (jitter[i % n] ?? 1);
      return [
        (LANDMARK_PAD_A + g * growA) * Math.sign(c) * Math.sqrt(Math.abs(c)),
        y,
        (LANDMARK_PAD_B + g * growB) * Math.sign(s) * Math.sqrt(Math.abs(s)),
      ];
    };
    // Profile from the top edge down: [outward growth share, depth share, colour].
    const profile: ReadonlyArray<readonly [number, number, string]> = [
      [0, 0, LANDMARK_SNOW_TOP],
      [0.1, 0.1, LANDMARK_SNOW_TOP],
      [0.38, 0.45, LANDMARK_SNOW_SHADE],
      [1, 1, LANDMARK_SNOW_FOOT],
    ];
    for (let i = 0; i < n; i++) {
      this.put([0, 0, 0], ring(i + 1, 0, 0), ring(i, 0, 0), LANDMARK_SNOW_TOP, {}, WHITE);
      for (let k = 1; k < profile.length; k++) {
        const [g0, d0] = profile[k - 1]!;
        const [g1, d1, color] = profile[k]!;
        const u0 = ring(i, g0, -this.base * d0);
        const u1 = ring(i + 1, g0, -this.base * d0);
        const l0 = ring(i, g1, -this.base * d1);
        const l1 = ring(i + 1, g1, -this.base * d1);
        this.put(l1, l0, u0, color, {}, WHITE);
        this.put(l1, u0, u1, color, {}, WHITE);
      }
    }
  }

  /** Wooden name plate stuck in the snow at the foot of the mound, with a snow cap (16 triangles). */
  private plate(label: string, x: number): void {
    const y0 = 0.05 - this.base;
    const y1 = y0 + 0.62;
    const footA = LANDMARK_PAD_A + 0.4 + 0.15 * this.lift;
    const footB = LANDMARK_PAD_B + 0.4 + 0.45 * this.lift;
    const z = footB * Math.max(0, 1 - (Math.abs(x) / footA) ** 4) ** 0.25 + 0.06;
    this.box(x - 0.7, x + 0.7, y0, y1, z - 0.06, z, '#5a3d2b', { faces: 'xXZ' });
    this.box(x - 0.74, x + 0.74, y1, y1 + 0.05, z - 0.09, z + 0.03, LANDMARK_SNOW, {
      faces: 'xXYZ',
    });
    this.text(label, {
      center: [x, (y0 + y1) / 2, z],
      width: 1.3,
      height: 0.54,
      color: '#ffe9c4',
      glow: 0.6,
    });
  }
}

/**
 * Sanity rules shared by every landmark unit test and by the debug API.
 * Returns the list of problems; an empty list means the landmark respects the contract.
 */
export function checkLandmark(build: LandmarkBuild, maxTriangles: number): string[] {
  const problems = new Set<string>();
  const mesh = build.group.children[0];
  if (build.group.children.length !== 1 || !(mesh instanceof Mesh)) {
    return ['the group must contain exactly one Mesh (one draw call)'];
  }
  if (build.triangles > maxTriangles) {
    problems.add(`triangles ${build.triangles} > budget ${maxTriangles}`);
  }
  if (build.coreTriangles > build.triangles || build.coreTriangles < LANDMARK_MOUND_TRIANGLES) {
    problems.add(`coreTriangles ${build.coreTriangles} is out of range`);
  }
  const position = (mesh.geometry as BufferGeometry).getAttribute('position');
  const top = build.baseHeight;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    if (!Number.isFinite(x + y + z)) {
      problems.add('a vertex is not finite');
      continue;
    }
    if (y < -1e-4) problems.add('geometry below the ground (y < 0)');
    if (y > LANDMARK_MAX_TOP + 1e-4) problems.add('geometry above LANDMARK_MAX_TOP');
    const plateZone = z > LANDMARK_PAD_B + 0.2 && y < 0.8;
    if (plateZone) continue;
    if (
      y > top + 0.2 &&
      (Math.abs(x) > LANDMARK_HALF_WIDTH + 1e-4 || Math.abs(z) > LANDMARK_PAD_B)
    ) {
      problems.add('geometry outside the envelope (|x| <= 3.6, |z| <= 1.95)');
    }
    if (y >= top - 1e-4 && y <= top + 0.2 && !insideLandmarkPad(x, z, 1e-3)) {
      problems.add('footprint outside the mound top (see insideLandmarkPad)');
    }
  }
  return [...problems];
}
