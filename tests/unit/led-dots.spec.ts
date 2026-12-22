import { describe, expect, it } from 'vitest';
import { type DotMask, ROW_FACTOR, sampleCapped, sampleDots } from '@/scene/landmarks/led-dots';

function rectMask(
  width: number,
  height: number,
  rects: Array<[number, number, number, number, number]>,
): DotMask {
  const alpha = new Uint8Array(width * height);
  const owner = new Int16Array(width * height).fill(-1);
  for (const [x0, y0, x1, y1, id] of rects) {
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        alpha[y * width + x] = 255;
        owner[y * width + x] = id;
      }
    }
  }
  return { width, height, alpha, owner };
}

describe('LED dot sampling (plan 16 §5.6)', () => {
  it('fills a solid rectangle at ≈ area / (pitch² · 0.866) dots', () => {
    const mask = rectMask(400, 200, [[0, 0, 400, 200, 0]]);
    const pitch = 8;
    const dots = sampleDots(mask, { pitch, coverage: 0.42 });
    const expected = (400 * 200) / (pitch * pitch * ROW_FACTOR);
    expect(dots.length).toBeGreaterThan(expected * 0.9);
    expect(dots.length).toBeLessThan(expected * 1.1);
  });

  it('staggers odd rows by half a pitch and never packs dots closer than 0.6 pitch', () => {
    const pitch = 10;
    const dots = sampleDots(rectMask(200, 120, [[0, 0, 200, 120, 0]]), { pitch, coverage: 0.42 });
    const rows = new Map<number, number[]>();
    for (const d of dots) rows.set(d.y, [...(rows.get(d.y) ?? []), d.x]);
    const ys = [...rows.keys()].sort((a, b) => a - b);
    expect(ys[1]! - ys[0]!).toBeCloseTo(pitch * ROW_FACTOR);
    const first = Math.min(...rows.get(ys[0]!)!);
    const second = Math.min(...rows.get(ys[1]!)!);
    expect(second - first).toBeCloseTo(pitch / 2);
    for (let i = 0; i < dots.length; i++) {
      for (let j = i + 1; j < dots.length; j++) {
        const d = Math.hypot(dots[i]!.x - dots[j]!.x, dots[i]!.y - dots[j]!.y);
        expect(d).toBeGreaterThanOrEqual(0.6 * pitch);
      }
    }
  });

  it('gives each dot the owner of its cell', () => {
    const mask = rectMask(200, 60, [
      [0, 0, 90, 60, 3],
      [110, 0, 200, 60, 7],
    ]);
    const dots = sampleDots(mask, { pitch: 6, coverage: 0.42 });
    expect(dots.length).toBeGreaterThan(0);
    for (const d of dots) expect(d.owner).toBe(d.x < 100 ? 3 : 7);
  });

  it('drops cells below the coverage threshold', () => {
    const width = 100;
    const height = 50;
    const alpha = new Uint8Array(width * height).fill(90); // ≈ 0.35 coverage everywhere
    const owner = new Int16Array(width * height).fill(0);
    expect(sampleDots({ width, height, alpha, owner }, { pitch: 5, coverage: 0.42 })).toEqual([]);
    alpha.fill(120); // ≈ 0.47
    expect(
      sampleDots({ width, height, alpha, owner }, { pitch: 5, coverage: 0.42 }).length,
    ).toBeGreaterThan(0);
  });

  it('returns nothing for an empty mask', () => {
    expect(sampleDots(rectMask(64, 64, []), { pitch: 4, coverage: 0.42 })).toEqual([]);
  });

  it('widens the pitch until the shared budget fits', () => {
    const a = rectMask(600, 300, [[0, 0, 600, 300, 0]]);
    const b = rectMask(300, 300, [[0, 0, 300, 300, 1]]);
    const uncapped = sampleDots(a, { pitch: 4, coverage: 0.42 }).length;
    expect(uncapped).toBeGreaterThan(4096);
    const r = sampleCapped(
      [
        { mask: a, pitch: 4 },
        { mask: b, pitch: 4 },
      ],
      0.42,
      4096,
    );
    expect(r.total).toBeLessThanOrEqual(4096);
    expect(r.total).toBe(r.layers[0]!.length + r.layers[1]!.length);
    expect(r.scale).toBeGreaterThan(1);
    expect(r.layers[1]!.every((d) => d.owner === 1)).toBe(true);
  });
});
