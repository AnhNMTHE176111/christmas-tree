/**
 * Glyph mask → LED dots (plan 16 §5.6). Pure: no DOM, no three.js.
 *
 * Dots sit on a staggered (hexagonal) lattice: rows `pitch · √3/2` apart, odd rows shifted by half
 * a pitch. A dot is kept when the mean coverage of its lattice cell reaches `coverage`; it belongs
 * to the owner (character index) that covers the brightest pixel of the cell.
 */

export interface DotMask {
  width: number;
  height: number;
  /** Coverage per pixel, 0..255, row-major, y down. */
  alpha: ArrayLike<number>;
  /** Owner per pixel (e.g. character index), -1 = none. */
  owner: ArrayLike<number>;
}

export interface Dot {
  /** Cell centre in mask pixels (y down). */
  x: number;
  y: number;
  owner: number;
}

export interface SampleOptions {
  /** Lattice pitch in mask pixels. */
  pitch: number;
  /** Minimum mean coverage of a cell, 0..1. */
  coverage: number;
}

export const ROW_FACTOR = Math.sqrt(3) / 2;

/** One pass over the lattice at the given pitch. */
export function sampleDots(mask: DotMask, opts: SampleOptions): Dot[] {
  const { width, height, alpha, owner } = mask;
  const pitch = opts.pitch;
  const rowStep = pitch * ROW_FACTOR;
  const threshold = opts.coverage * 255;
  const dots: Dot[] = [];
  if (!(pitch > 0)) return dots;
  const rows = Math.floor(height / rowStep);
  for (let r = 0; r < rows; r++) {
    const cy = rowStep * (r + 0.5);
    const shift = r % 2 === 1 ? pitch / 2 : 0;
    const y0 = Math.max(0, Math.ceil(cy - rowStep / 2 - 0.5));
    const y1 = Math.min(height - 1, Math.ceil(cy + rowStep / 2 - 0.5) - 1);
    if (y1 < y0) continue;
    const cols = Math.floor((width - shift) / pitch);
    for (let c = 0; c < cols; c++) {
      const cx = shift + pitch * (c + 0.5);
      const x0 = Math.max(0, Math.ceil(cx - pitch / 2 - 0.5));
      const x1 = Math.min(width - 1, Math.ceil(cx + pitch / 2 - 0.5) - 1);
      if (x1 < x0) continue;
      let sum = 0;
      let best = -1;
      let bestOwner = -1;
      for (let y = y0; y <= y1; y++) {
        const row = y * width;
        for (let x = x0; x <= x1; x++) {
          const a = alpha[row + x] ?? 0;
          sum += a;
          if (a > best) {
            best = a;
            bestOwner = owner[row + x] ?? -1;
          }
        }
      }
      const count = (y1 - y0 + 1) * (x1 - x0 + 1);
      if (sum >= threshold * count && bestOwner >= 0) dots.push({ x: cx, y: cy, owner: bestOwner });
    }
  }
  return dots;
}

export interface DotLayer {
  mask: DotMask;
  /** Pitch of this layer in its own mask pixels. */
  pitch: number;
}

export interface CappedResult {
  /** Dots per layer, in that layer's mask pixels. */
  layers: Dot[][];
  /** Pitch multiplier finally used (1 = as asked). */
  scale: number;
  total: number;
}

/**
 * Samples several masks with a shared dot budget: while the total exceeds `maxDots`, every pitch
 * grows by 10 % and the masks are sampled again.
 */
export function sampleCapped(
  layers: readonly DotLayer[],
  coverage: number,
  maxDots: number,
): CappedResult {
  let scale = 1;
  for (let attempt = 0; attempt < 40; attempt++) {
    const out = layers.map((l) => sampleDots(l.mask, { pitch: l.pitch * scale, coverage }));
    const total = out.reduce((n, d) => n + d.length, 0);
    if (total <= maxDots) return { layers: out, scale, total };
    scale *= 1.1;
  }
  return { layers: layers.map(() => []), scale, total: 0 };
}
