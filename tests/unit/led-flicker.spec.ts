import { describe, expect, it } from 'vitest';
import { LED_EMBER, LED_FLICKER, LED_GROUP_COUNT } from '@/scene/landmarks/led-config';
import { flickerLevel, heartLevel, signLevels } from '@/scene/landmarks/led-flicker';

const DT = 1 / 120;
const SPAN = 120;
const sample = (seed: number, mild: boolean): number[] => {
  const out: number[] = [];
  for (let i = 0; i < SPAN / DT; i++) out.push(flickerLevel(i * DT, seed, mild));
  return out;
};

/**
 * Faults = runs of samples below 1. A fault may hold steps back at full level (it lasts ≤ 0.8 s),
 * so runs closer than 0.9 s are merged; a surge (≥ 1) is not part of a fault.
 */
function faults(levels: number[]): Array<{ start: number; end: number; values: number[] }> {
  const runs: Array<{ start: number; end: number; values: number[] }> = [];
  levels.forEach((v, i) => {
    if (v >= 1) return;
    const t = i * DT;
    const last = runs[runs.length - 1];
    if (last && t - last.end < 0.9) {
      last.end = t;
      last.values.push(v);
    } else runs.push({ start: t, end: t, values: [v] });
  });
  return runs;
}

describe('flickerLevel (plan 16 §5.7)', () => {
  for (const letter of LED_FLICKER) {
    describe(`seed ${letter.seed} (${letter.mild ? 'mild' : 'full'})`, () => {
      const levels = sample(letter.seed, letter.mild);

      it('is deterministic', () => {
        expect(sample(letter.seed, letter.mild)).toEqual(levels);
      });

      it('is steady (≥ 1) at least 85 % of the time', () => {
        const steady = levels.filter((v) => v >= 1).length / levels.length;
        expect(steady).toBeGreaterThanOrEqual(0.85);
      });

      it('never goes fully dark', () => {
        const min = Math.min(...levels);
        expect(min).toBeGreaterThanOrEqual(letter.mild ? 0.45 : LED_EMBER);
        expect(Math.max(...levels)).toBeLessThanOrEqual(1.15);
      });

      it('dips deep at most 3 times in any 1 s window (no strobe)', () => {
        const dips: number[] = [];
        levels.forEach((v, i) => {
          if (v <= 0.2 && !((levels[i - 1] ?? 1) <= 0.2)) dips.push(i * DT);
        });
        for (const t of dips)
          expect(dips.filter((d) => d >= t && d < t + 1).length).toBeLessThanOrEqual(3);
      });

      it('keeps faults at least 2 s apart, with both kinds present in 120 s', () => {
        const runs = faults(levels);
        expect(runs.length).toBeGreaterThan(5);
        for (let i = 1; i < runs.length; i++) {
          expect(runs[i]!.start - runs[i - 1]!.end).toBeGreaterThanOrEqual(2);
        }
        const brownout = (r: { values: number[] }) =>
          r.values.length > 6 && r.values.every((v) => v === r.values[0]);
        expect(runs.some(brownout)).toBe(true);
        expect(runs.some((r) => !brownout(r))).toBe(true);
      });
    });
  }

  it('the three letters are rarely dim together (< 5 % of the time)', () => {
    const all = LED_FLICKER.map((l) => sample(l.seed, l.mild));
    let together = 0;
    for (let i = 0; i < all[0]!.length; i++) if (all.every((a) => a[i]! < 1)) together++;
    expect(together / all[0]!.length).toBeLessThan(0.05);
  });

  it('heart beats within ±12 %', () => {
    let lo = Infinity;
    let hi = -Infinity;
    for (let t = 0; t < 10; t += 0.01) {
      lo = Math.min(lo, heartLevel(t));
      hi = Math.max(hi, heartLevel(t));
    }
    expect(lo).toBeCloseTo(0.88, 2);
    expect(hi).toBeCloseTo(1.12, 2);
  });

  it('signLevels: group 0 steady, reduced motion = all 1, no allocation needed', () => {
    const out = new Float32Array(LED_GROUP_COUNT);
    for (let t = 0; t < 60; t += 0.05) {
      signLevels(t, false, out);
      expect(out[0]).toBe(1);
      signLevels(t, true, out);
      expect(Array.from(out)).toEqual([1, 1, 1, 1, 1]);
    }
  });
});
