import { describe, expect, it } from 'vitest';
import { seededRng, shuffle } from '@/state/rng';

const take = (seed: number, n: number) => {
  const r = seededRng(seed);
  return Array.from({ length: n }, () => r());
};

describe('seededRng (mulberry32)', () => {
  it('produces the same sequence for the same seed', () => {
    expect(take(123456, 50)).toEqual(take(123456, 50));
  });

  it('produces different sequences for different seeds', () => {
    expect(take(1, 10)).not.toEqual(take(2, 10));
  });

  it('stays within [0, 1)', () => {
    for (const v of take(42, 5000)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('shuffle', () => {
  const input = ['jumpscare', 'bts-tickets', 'toy', 'jungkook', 'chicken-feet'];

  it('returns a permutation and does not mutate the input', () => {
    const copy = input.slice();
    const out = shuffle(input, seededRng(7));
    expect(input).toEqual(copy);
    expect(out).toHaveLength(input.length);
    expect(out.slice().sort()).toEqual(input.slice().sort());
  });

  it('is deterministic for a seed', () => {
    expect(shuffle(input, seededRng(99))).toEqual(shuffle(input, seededRng(99)));
  });

  it('produces different orders across seeds', () => {
    const orders = new Set<string>();
    for (let s = 0; s < 30; s++) orders.add(shuffle(input, seededRng(s)).join(','));
    expect(orders.size).toBeGreaterThan(5);
  });

  it('handles empty and single-element arrays', () => {
    expect(shuffle([], seededRng(1))).toEqual([]);
    expect(shuffle([1], seededRng(1))).toEqual([1]);
  });
});
