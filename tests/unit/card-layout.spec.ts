import { describe, expect, it } from 'vitest';
import { CARD_MIN_DISTANCE, CARD_Y_JITTER, CARD_Y_RANGE, TREE_HEIGHT } from '@/config';
import { cardRadiusAt, layoutCards, minPairDistance, slotStep } from '@/cards/card-layout';
import { treeRadiusAt } from '@/scene/tree-shape';

describe('layoutCards', () => {
  it('is deterministic for a seed', () => {
    expect(layoutCards(12345)).toEqual(layoutCards(12345));
  });

  it('changes with the seed', () => {
    expect(layoutCards(1)).not.toEqual(layoutCards(2));
  });

  it('places ids 1..6 exactly once', () => {
    expect(layoutCards(777).map((c) => c.id)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('slotStep visits every slot once and keeps 160° for 9 cards', () => {
    expect(slotStep(9)).toBe(4);
    for (const n of [3, 4, 5, 6, 7, 8, 9, 10, 12]) {
      const s = slotStep(n);
      const slots = new Set(Array.from({ length: n }, (_, i) => (i * s) % n));
      expect(slots.size, `n=${n}`).toBe(n);
    }
  });

  it('keeps every pair at least the minimum distance apart (many seeds)', () => {
    for (let seed = 0; seed < 300; seed++) {
      const d = minPairDistance(layoutCards(seed * 2654435761));
      expect(d, `seed ${seed}`).toBeGreaterThanOrEqual(CARD_MIN_DISTANCE);
    }
  });

  it('keeps y within the configured band and outside the foliage', () => {
    const lo = (CARD_Y_RANGE[0] - CARD_Y_JITTER) * TREE_HEIGHT;
    const hi = (CARD_Y_RANGE[1] + CARD_Y_JITTER) * TREE_HEIGHT;
    for (let seed = 0; seed < 50; seed++) {
      for (const c of layoutCards(seed)) {
        expect(c.y).toBeGreaterThanOrEqual(lo);
        expect(c.y).toBeLessThanOrEqual(hi);
        expect(c.rho).toBeGreaterThan(treeRadiusAt(c.y));
        expect(Math.hypot(c.x, c.z)).toBeCloseTo(c.rho, 6);
        expect(Math.atan2(c.x, c.z)).toBeCloseTo(
          Math.atan2(Math.sin(c.theta), Math.cos(c.theta)),
          6,
        );
      }
    }
  });

  it('shuffles ids over the height bands (numbers do not simply climb)', () => {
    let climbing = 0;
    for (let seed = 0; seed < 20; seed++) {
      const ys = layoutCards(seed).map((c) => c.y);
      if (ys.every((y, i) => i === 0 || y > ys[i - 1]!)) climbing++;
    }
    expect(climbing).toBe(0);
  });

  it('cardRadiusAt clears the widest skirt below the card centre', () => {
    for (let y = 1; y < 3.6; y += 0.05) {
      expect(cardRadiusAt(y)).toBeGreaterThanOrEqual(treeRadiusAt(y));
      expect(cardRadiusAt(y)).toBeGreaterThanOrEqual(treeRadiusAt(y - 0.2));
    }
  });
});
