/**
 * LED sign "Merry Christmas Nguyệt" (plan 16 §5.5–5.7): text rasterised on a hidden canvas, one
 * character at a time (so every dot knows its character), sampled into a staggered dot lattice and
 * drawn as ONE `Points` draw call. Three letters flicker like shorting bulbs; the heart beats.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  NormalBlending,
  Points,
  ShaderMaterial,
} from 'three';
import type { PerfTier } from '@/types';
import type { SharedUniforms } from '../app-scene';
import {
  LED_COVERAGE,
  LED_DOT_PITCH,
  LED_DOT_SIZE,
  LED_FLICKER,
  LED_FONT_FAMILY,
  LED_FONT_PX,
  LED_FONT_WEIGHT,
  LED_GROUP_COUNT,
  LED_GROUP_HEART,
  LED_GROUP_STEADY,
  LED_HEART,
  LED_LINE1,
  LED_LINE2,
  LED_LOW_SIZE,
  LED_LOW_SOFT,
  LED_MAX_DOTS,
} from './led-config';
import { type Dot, type DotMask, sampleCapped } from './led-dots';
import { signLevels } from './led-flicker';

export interface LedLetterInfo {
  line: 1 | 2;
  index: number;
  char: string;
  dots: number;
  group: number;
  /** Metres in the slot frame, before the arch is applied: [minX, minY, maxX, maxY]. */
  bbox: [number, number, number, number];
}

export interface LedSignInfo {
  text: string;
  dotCount: number;
  letters: LedLetterInfo[];
}

export interface LedSign {
  points: Points;
  /** Per frame; no allocation. `time` = scene seconds (ignored while the clock is frozen). */
  update(time: number): void;
  /** 0 = hidden (sunk in the snow), 1 = fully lit. */
  setFade(fade: number): void;
  setTier(tier: PerfTier): void;
  setReducedMotion(on: boolean): void;
  /** Freeze the flicker clock at t (tests), null = follow the scene clock. */
  setFrozenTime(t: number | null): void;
  /** Current uLevel values (copy). */
  levels(): number[];
  info(): LedSignInfo;
  dispose(): void;
}

export interface LedSignOptions {
  line1: string;
  line2: string;
  shared: SharedUniforms;
  tier: PerfTier;
  reducedMotion: boolean;
}

const vertexShader = /* glsl */ `
uniform float uPointScale;
uniform float uSize;
uniform float uFade;
uniform float uLevel[${LED_GROUP_COUNT}];
attribute vec3 aColor;
attribute float aGroup;
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = max(1.0, uSize * uPointScale / -mv.z);
  float level = uLevel[int(aGroup + 0.5)];
  vColor = aColor * level;
  // A dimmed bulb is still a bulb (it hides what is behind it a little less).
  vAlpha = uFade * clamp(0.55 + 0.45 * level, 0.0, 1.0);
}
`;

const fragmentShader = /* glsl */ `
uniform float uSoft;
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  if (d > 1.0) discard;
  // Bright bulb core, soft falloff (the low tier widens it to fake the missing bloom).
  float core = 1.0 - smoothstep(0.3, 0.55, d);
  float halo = (1.0 - d) * (1.0 - d);
  float a = max(core, halo * 0.5 * uSoft);
  gl_FragColor = vec4(vColor * (0.7 + 0.6 * core), a * vAlpha);
}
`;

interface LineRaster {
  mask: DotMask;
  chars: string[];
  /** Ink bounds in mask pixels. */
  ink: { x0: number; y0: number; x1: number; y1: number };
  /** Baseline row in mask pixels. */
  baseline: number;
}

const ASCENT_EM = 1.35;
const DESCENT_EM = 0.6;
const PAD_EM = 0.55;

function context(w: number, h: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w));
  canvas.height = Math.max(1, Math.ceil(h));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('LED sign: no 2D canvas');
  return ctx;
}

function inkBounds(mask: DotMask): LineRaster['ink'] {
  let x0 = mask.width;
  let y0 = mask.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < mask.height; y++) {
    for (let x = 0; x < mask.width; x++) {
      if ((mask.alpha[y * mask.width + x] ?? 0) > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? { x0: 0, y0: 0, x1: 1, y1: 1 } : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

/**
 * Rasterise a line one character at a time at its position in the whole string (prefix widths keep
 * the kerning), so overlapping strokes of a script font still tell their owner apart.
 */
function rasterLine(text: string, ownerBase: number): LineRaster {
  const px = LED_FONT_PX;
  const font = `${LED_FONT_WEIGHT} ${px}px ${LED_FONT_FAMILY}`;
  const chars = Array.from(text);
  const measure = context(8, 8);
  measure.font = font;
  const prefix = chars.map((_, i) => measure.measureText(chars.slice(0, i).join('')).width);
  const total = measure.measureText(text).width;
  prefix.push(total);
  const pad = PAD_EM * px;
  const width = Math.ceil(total + 2 * pad);
  const height = Math.ceil((ASCENT_EM + DESCENT_EM) * px);
  const baseline = ASCENT_EM * px;
  const alpha = new Uint8Array(width * height);
  const owner = new Int16Array(width * height).fill(-1);

  const maxAdvance = Math.max(...chars.map((_, i) => prefix[i + 1]! - prefix[i]!));
  const scratch = context(maxAdvance + 2 * pad + 2, height);
  scratch.font = font;
  scratch.fillStyle = '#ffffff';
  scratch.textBaseline = 'alphabetic';
  chars.forEach((ch, i) => {
    if (ch.trim() === '') return;
    const left = Math.floor(prefix[i]!); // mask x of the scratch origin is `left`
    const w = Math.min(scratch.canvas.width, width - left);
    scratch.clearRect(0, 0, scratch.canvas.width, height);
    scratch.fillText(ch, pad + (prefix[i]! - left), baseline);
    const data = scratch.getImageData(0, 0, w, height).data;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < w; x++) {
        const a = data[(y * w + x) * 4 + 3] ?? 0;
        if (a === 0) continue;
        const m = y * width + left + x;
        if (a > (alpha[m] ?? 0)) {
          alpha[m] = a;
          owner[m] = ownerBase + i;
        }
      }
    }
  });
  const mask: DotMask = { width, height, alpha, owner };
  return { mask, chars, ink: inkBounds(mask), baseline };
}

/** Classic heart curve, stroked (outline only). */
function rasterHeart(pxPerM: number, owner: number): { mask: DotMask; pad: number } {
  const b = LED_HEART.box;
  const w = (b.x1 - b.x0) * pxPerM;
  const h = (b.y1 - b.y0) * pxPerM;
  const pad = LED_HEART.stroke * pxPerM;
  const ctx = context(w + 2 * pad, h + 2 * pad);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = LED_HEART.stroke * pxPerM;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const steps = 96;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const hx = 16 * Math.sin(t) ** 3;
    const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    // hx ∈ [-16, 16], hy ∈ [-17, 12]
    const x = pad + ((hx + 16) / 32) * w;
    const y = pad + ((12 - hy) / 29) * h;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  const data = ctx.getImageData(0, 0, width, height).data;
  const alpha = new Uint8Array(width * height);
  const own = new Int16Array(width * height).fill(-1);
  for (let i = 0; i < alpha.length; i++) {
    const a = data[i * 4 + 3] ?? 0;
    alpha[i] = a;
    if (a > 0) own[i] = owner;
  }
  return { mask: { width, height, alpha, owner: own }, pad };
}

function linear(hex: string, intensity: number): [number, number, number] {
  const c = new Color(hex);
  return [c.r * intensity, c.g * intensity, c.b * intensity];
}

export function createLedSign(opts: LedSignOptions): LedSign {
  const line1 = opts.line1.normalize('NFC');
  const line2 = opts.line2.normalize('NFC');
  const r1 = rasterLine(line1, 0);
  const n1 = r1.chars.length;
  const r2 = rasterLine(line2, n1);
  const heartOwner = n1 + r2.chars.length;

  // Line 1: ink fitted to the arch width, centred on x = 0, baseline at LED_LINE1.baseline.
  const ink1W = r1.ink.x1 - r1.ink.x0;
  const m1 = Math.min(LED_LINE1.em / LED_FONT_PX, (2 * LED_LINE1.halfWidth) / ink1W);
  const cx1 = (r1.ink.x0 + r1.ink.x1) / 2;
  const to1 = (d: Dot): [number, number] => [
    (d.x - cx1) * m1,
    LED_LINE1.baseline + (r1.baseline - d.y) * m1,
  ];
  // Line 2: ink centred in its box, as large as LED_LINE2.em allows.
  const box2 = LED_LINE2.box;
  const ink2W = r2.ink.x1 - r2.ink.x0;
  const ink2H = r2.ink.y1 - r2.ink.y0;
  const m2 = Math.min(
    LED_LINE2.em / LED_FONT_PX,
    (0.96 * (box2.x1 - box2.x0)) / ink2W,
    (0.98 * (box2.y1 - box2.y0)) / ink2H,
  );
  const cx2 = (r2.ink.x0 + r2.ink.x1) / 2;
  const cy2 = (r2.ink.y0 + r2.ink.y1) / 2;
  const to2 = (d: Dot): [number, number] => [
    (box2.x0 + box2.x1) / 2 + (d.x - cx2) * m2,
    (box2.y0 + box2.y1) / 2 + (cy2 - d.y) * m2,
  ];
  // Heart: rasterised at the line-1 resolution.
  const heartPx = 1 / m1;
  const heart = rasterHeart(heartPx, heartOwner);
  const hb = LED_HEART.box;
  const toH = (d: Dot): [number, number] => [
    hb.x0 + (d.x - heart.pad) / heartPx,
    hb.y1 - (d.y - heart.pad) / heartPx,
  ];

  const sampled = sampleCapped(
    [
      { mask: r1.mask, pitch: LED_DOT_PITCH / m1 },
      { mask: r2.mask, pitch: LED_DOT_PITCH / m2 },
      { mask: heart.mask, pitch: LED_DOT_PITCH * heartPx },
    ],
    LED_COVERAGE,
    LED_MAX_DOTS,
  );

  const groupOf = (owner: number): number => {
    if (owner === heartOwner) return LED_GROUP_HEART;
    const line = owner < n1 ? 1 : 2;
    const index = owner < n1 ? owner : owner - n1;
    return LED_FLICKER.find((f) => f.line === line && f.index === index)?.group ?? LED_GROUP_STEADY;
  };
  const colors = [
    linear(LED_LINE1.color, LED_LINE1.intensity),
    linear(LED_LINE2.color, LED_LINE2.intensity),
    linear(LED_HEART.color, LED_HEART.intensity),
  ] as const;

  const total = sampled.total;
  const position = new Float32Array(total * 3);
  const color = new Float32Array(total * 3);
  const group = new Float32Array(total);
  const letters: LedLetterInfo[] = [
    ...r1.chars.map((char, index) => ({ line: 1 as const, index, char })),
    ...r2.chars.map((char, index) => ({ line: 2 as const, index, char })),
  ].map((l, owner) => ({
    ...l,
    dots: 0,
    group: groupOf(owner),
    bbox: [Infinity, Infinity, -Infinity, -Infinity] as [number, number, number, number],
  }));

  let n = 0;
  const transforms = [to1, to2, toH] as const;
  sampled.layers.forEach((dots, layer) => {
    const to = transforms[layer]!;
    const rgb = colors[layer]!;
    for (const d of dots) {
      const [x, y] = to(d);
      const letter = letters[d.owner];
      if (letter) {
        letter.dots++;
        letter.bbox[0] = Math.min(letter.bbox[0], x);
        letter.bbox[1] = Math.min(letter.bbox[1], y);
        letter.bbox[2] = Math.max(letter.bbox[2], x);
        letter.bbox[3] = Math.max(letter.bbox[3], y);
      }
      const arch = layer === 0 ? LED_LINE1.sag * (x / LED_LINE1.halfWidth) ** 2 : 0;
      position[n * 3] = x;
      position[n * 3 + 1] = y - arch;
      position[n * 3 + 2] = 0;
      color[n * 3] = rgb[0];
      color[n * 3 + 1] = rgb[1];
      color[n * 3 + 2] = rgb[2];
      group[n] = groupOf(d.owner);
      n++;
    }
  });
  for (const l of letters) if (l.dots === 0) l.bbox = [0, 0, 0, 0];

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('aColor', new BufferAttribute(color, 3));
  geometry.setAttribute('aGroup', new BufferAttribute(group, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const level = new Float32Array(LED_GROUP_COUNT).fill(1);
  const uniforms = {
    uPointScale: opts.shared.uPointScale,
    uSize: { value: LED_DOT_SIZE },
    uSoft: { value: 1 },
    uFade: { value: 1 },
    uLevel: { value: level },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    blending: NormalBlending,
    transparent: true,
    depthWrite: false,
  });
  const points = new Points(geometry, material);
  points.name = 'led-sign';

  let reduced = opts.reducedMotion;
  let frozen: number | null = null;
  const setTier = (tier: PerfTier) => {
    uniforms.uSize.value = LED_DOT_SIZE * (tier === 'low' ? LED_LOW_SIZE : 1);
    uniforms.uSoft.value = tier === 'low' ? LED_LOW_SOFT : 1;
  };
  setTier(opts.tier);
  signLevels(0, reduced, level);

  const info: LedSignInfo = {
    text: `${line1} ${line2}`,
    dotCount: total,
    letters: letters.filter((l) => l.char.trim() !== ''),
  };

  return {
    points,
    update(time) {
      signLevels(frozen ?? time, reduced, level);
    },
    setFade(fade) {
      uniforms.uFade.value = fade;
    },
    setTier,
    setReducedMotion(on) {
      reduced = on;
      signLevels(frozen ?? 0, reduced, level);
    },
    setFrozenTime(t) {
      frozen = t;
      if (t !== null) signLevels(t, reduced, level);
    },
    levels: () => Array.from(level),
    info: () => info,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
