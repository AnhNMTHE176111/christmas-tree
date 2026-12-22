import { CanvasTexture, Color, SRGBColorSpace } from 'three';
import { BOX_PATTERN_CELL, COLORS } from '@/config';
import type { BoxContent, GiftKind } from '@/types';

/** Atlas layout: 4 × 2 cells of BOX_PATTERN_CELL px. Cells 0..4 = box patterns, 5 = plain white. */
export const ATLAS_COLS = 4;
export const ATLAS_ROWS = 2;
export const WHITE_CELL = 5;
/** Texels kept clear around each cell so mipmaps don't bleed between neighbours. */
const PAD = 6;

export type PatternKind = 'stars' | 'dots' | 'stripes' | 'snowflakes' | 'checks';
const PATTERNS: readonly PatternKind[] = ['stars', 'dots', 'stripes', 'snowflakes', 'checks'];

export interface UvRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

/** UV rectangle of an atlas cell (inset by PAD texels). flipY is on, so v grows upward. */
export function cellRect(cell: number): UvRect {
  const col = cell % ATLAS_COLS;
  const row = Math.floor(cell / ATLAS_COLS);
  const W = ATLAS_COLS * BOX_PATTERN_CELL;
  const H = ATLAS_ROWS * BOX_PATTERN_CELL;
  const x0 = col * BOX_PATTERN_CELL + PAD;
  const y0 = row * BOX_PATTERN_CELL + PAD;
  const x1 = (col + 1) * BOX_PATTERN_CELL - PAD;
  const y1 = (row + 1) * BOX_PATTERN_CELL - PAD;
  return { u0: x0 / W, u1: x1 / W, v0: 1 - y1 / H, v1: 1 - y0 / H };
}

/** Wrap paper is the box colour lifted 8% toward white (plan 07). */
export function paperColor(wrap: string): string {
  return '#' + new Color(wrap).lerp(new Color(COLORS.snow), 0.08).getHexString();
}

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot + (i * Math.PI) / 5 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.45;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
}

function snowflake(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const ex = x + Math.cos(a) * r;
    const ey = y + Math.sin(a) * r;
    g.moveTo(x, y);
    g.lineTo(ex, ey);
    // little side twigs
    for (const s of [-1, 1]) {
      const bx = x + Math.cos(a) * r * 0.55;
      const by = y + Math.sin(a) * r * 0.55;
      g.moveTo(bx, by);
      g.lineTo(bx + Math.cos(a + s * 0.7) * r * 0.35, by + Math.sin(a + s * 0.7) * r * 0.35);
    }
  }
  g.stroke();
}

/** Draw one wrapping-paper pattern into a cell (seamless enough for a single face). */
function drawPattern(
  g: CanvasRenderingContext2D,
  kind: PatternKind,
  x0: number,
  y0: number,
  size: number,
  base: string,
  motif: string,
) {
  g.save();
  g.beginPath();
  g.rect(x0, y0, size, size);
  g.clip();
  g.fillStyle = base;
  g.fillRect(x0, y0, size, size);
  // Soft paper sheen so flat faces don't look like plastic.
  const sheen = g.createLinearGradient(x0, y0, x0 + size, y0 + size);
  sheen.addColorStop(0, 'rgba(255,255,255,0.10)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.08)');
  g.fillStyle = sheen;
  g.fillRect(x0, y0, size, size);
  g.fillStyle = motif;
  g.strokeStyle = motif;
  const n = 4; // motifs per row
  const step = size / n;
  switch (kind) {
    case 'stars':
      for (let r = 0; r <= n; r++)
        for (let c = 0; c <= n; c++) {
          const off = r % 2 ? step / 2 : 0;
          star(g, x0 + c * step + off, y0 + r * step, step * 0.24, (r + c) * 0.4);
        }
      g.globalAlpha = 0.6;
      for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++) {
          g.beginPath();
          g.arc(x0 + c * step + step * 0.75, y0 + r * step + step * 0.55, 2.2, 0, Math.PI * 2);
          g.fill();
        }
      break;
    case 'dots':
      for (let r = 0; r <= n * 2; r++)
        for (let c = 0; c <= n * 2; c++) {
          const off = r % 2 ? step / 4 : 0;
          g.beginPath();
          g.arc(x0 + (c * step) / 2 + off, y0 + (r * step) / 2, step * 0.1, 0, Math.PI * 2);
          g.fill();
        }
      break;
    case 'stripes': {
      g.lineWidth = step * 0.26;
      for (let i = -n * 2; i <= n * 2; i++) {
        g.beginPath();
        g.moveTo(x0 + i * step, y0 + size);
        g.lineTo(x0 + i * step + size, y0);
        g.stroke();
      }
      g.globalAlpha = 0.5;
      g.strokeStyle = COLORS.gold;
      g.lineWidth = 2;
      for (let i = -n * 2; i <= n * 2; i++) {
        g.beginPath();
        g.moveTo(x0 + i * step + step * 0.5, y0 + size);
        g.lineTo(x0 + i * step + step * 0.5 + size, y0);
        g.stroke();
      }
      break;
    }
    case 'snowflakes':
      g.lineWidth = 2.4;
      g.lineCap = 'round';
      for (let r = 0; r <= n; r++)
        for (let c = 0; c <= n; c++) {
          const off = r % 2 ? step / 2 : 0;
          snowflake(g, x0 + c * step + off, y0 + r * step + step * 0.2, step * 0.26);
        }
      break;
    case 'checks': {
      g.globalAlpha = 0.85;
      const s = step / 2;
      for (let r = 0; r < n * 2; r++)
        for (let c = 0; c < n * 2; c++)
          if ((r + c) % 2 === 0) g.fillRect(x0 + c * s, y0 + r * s, s, s);
      g.globalAlpha = 1;
      g.fillStyle = base;
      for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++) {
          g.beginPath();
          g.arc(x0 + c * step + step / 2, y0 + r * step + step / 2, step * 0.16, 0, Math.PI * 2);
          g.fill();
        }
      break;
    }
  }
  g.restore();
}

/** One shared atlas for every box: 5 wrapping papers + a white cell for ribbon/body parts. */
export function createPatternAtlas(boxes: readonly BoxContent[]): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = ATLAS_COLS * BOX_PATTERN_CELL;
  c.height = ATLAS_ROWS * BOX_PATTERN_CELL;
  const g = c.getContext('2d')!;
  g.fillStyle = COLORS.snow;
  g.fillRect(0, 0, c.width, c.height);
  boxes.forEach((box, i) => {
    const col = i % ATLAS_COLS;
    const row = Math.floor(i / ATLAS_COLS);
    drawPattern(
      g,
      PATTERNS[i % PATTERNS.length]!,
      col * BOX_PATTERN_CELL,
      row * BOX_PATTERN_CELL,
      BOX_PATTERN_CELL,
      paperColor(box.wrapColor),
      box.ribbonColor,
    );
  });
  // White cell for vertex-coloured solid parts.
  const wc = WHITE_CELL % ATLAS_COLS;
  const wr = Math.floor(WHITE_CELL / ATLAS_COLS);
  g.fillStyle = 'white';
  g.fillRect(wc * BOX_PATTERN_CELL, wr * BOX_PATTERN_CELL, BOX_PATTERN_CELL, BOX_PATTERN_CELL);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Radial glow (white core → transparent), tinted by the material colour. */
export function createGlowTexture(): CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.12)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** Ground blob under a box: dark contact shadow fading into a faint warm light pool. */
export function createGroundGlowTexture(): CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d')!;
  const shadow = new Color(COLORS.bgDeep);
  const gold = new Color(COLORS.gold);
  const rgba = (col: Color, a: number) =>
    `rgba(${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)},${a})`;
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, rgba(shadow, 0.42));
  grad.addColorStop(0.4, rgba(shadow, 0.32));
  grad.addColorStop(0.62, rgba(shadow, 0.08));
  grad.addColorStop(0.75, rgba(gold, 0.05));
  grad.addColorStop(1, rgba(gold, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** Emoji shown floating above an opened box. TODO(owner): swap for thumbnails if wanted. */
export const GIFT_ICONS: Record<GiftKind, string> = {
  jumpscare: '👻',
  'bts-tickets': '🎫',
  toy: '💗',
  jungkook: '🐰',
  'chicken-feet': '🍗',
};

export interface IconAtlas {
  texture: CanvasTexture;
  /** Atlas rect of a gift kind's emoji. */
  cellOf(kind: GiftKind): UvRect;
}

/**
 * All gift emoji in one texture (one draw call for every floating icon, see sprite-batch.ts).
 * Drawn once up front so opening a gift never creates / uploads a texture mid-animation.
 */
export function createGiftIconAtlas(): IconAtlas {
  const kinds = Object.keys(GIFT_ICONS) as GiftKind[];
  const s = 128;
  const cols = 3;
  const rows = Math.ceil(kinds.length / cols);
  const c = document.createElement('canvas');
  c.width = cols * s;
  c.height = rows * s;
  const g = c.getContext('2d')!;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `${Math.round(s * 0.72)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  g.shadowColor = 'rgba(255, 209, 102, 0.9)';
  g.shadowBlur = 14;
  const cells = new Map<GiftKind, UvRect>();
  kinds.forEach((kind, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    g.fillText(GIFT_ICONS[kind], col * s + s / 2, row * s + s / 2 + 6);
    // flipY: canvas row 0 is the top of the texture (v = 1).
    cells.set(kind, {
      u0: (col * s) / c.width,
      u1: ((col + 1) * s) / c.width,
      v0: 1 - ((row + 1) * s) / c.height,
      v1: 1 - (row * s) / c.height,
    });
  });
  const texture = new CanvasTexture(c);
  texture.colorSpace = SRGBColorSpace;
  return { texture, cellOf: (kind) => cells.get(kind)! };
}
