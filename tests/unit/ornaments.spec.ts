import { describe, expect, it } from 'vitest';
import { TREE_HEIGHT } from '@/config';
import { layoutCards } from '@/cards/card-layout';
import {
  BOW_MIN_SPACING,
  ORNAMENT_CARD_CLEARANCE,
  ORNAMENT_COUNTS,
  ORNAMENT_MAX_COUNTS,
  ORNAMENT_MIN_SPACING,
  ORNAMENT_TIP_CLEARANCE,
  ORNAMENT_Y_MIN,
} from '@/scene/ornament-config';
import {
  cardExclusions,
  distanceToSegment,
  layoutOrnaments,
  ornamentExtent,
  pointExclusions,
  sampleOrnamentPool,
  seedFromStoredState,
  type OrnamentLayout,
  type Vec3,
} from '@/scene/ornament-layout';
import { treeEnvelopeAt, treeRadiusAt } from '@/scene/tree-shape';

const allCentres = (l: OrnamentLayout): Vec3[] => [...l.baubles, ...l.snowflakes, ...l.bows];
const allSites = (l: OrnamentLayout) =>
  [...l.baubles, ...l.snowflakes, ...l.bows].map((o) => o.site);
const dist = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const SEEDS = Array.from({ length: 40 }, (_, i) => (i * 2654435761) >>> 0);

describe('ornament pool (Poisson disc on the foliage)', () => {
  it('is deterministic', () => {
    expect(sampleOrnamentPool(123)).toEqual(sampleOrnamentPool(123));
    expect(layoutOrnaments()).toEqual(layoutOrnaments());
    expect(sampleOrnamentPool(1)).not.toEqual(sampleOrnamentPool(2));
  });

  it('keeps every pair of sites at least the minimum spacing apart', () => {
    const pool = sampleOrnamentPool();
    let min = Infinity;
    for (let i = 0; i < pool.length; i++) {
      for (let j = i + 1; j < pool.length; j++) min = Math.min(min, dist(pool[i]!, pool[j]!));
    }
    expect(min).toBeGreaterThanOrEqual(ORNAMENT_MIN_SPACING);
  });

  it('puts sites on the tiered foliage surface', () => {
    for (const s of sampleOrnamentPool()) {
      const rho = Math.hypot(s.x, s.z);
      expect(rho).toBeCloseTo(s.rho, 6);
      // On the surface: never outside the cone envelope (y may be drooped below the sampled height).
      expect(rho).toBeLessThanOrEqual(treeEnvelopeAt(s.y) * 1.02);
      expect(rho).toBeGreaterThan(0.05);
    }
  });

  it('is biased toward the lower half and the tier skirts', () => {
    const pool = sampleOrnamentPool().slice(0, 150);
    const lower = pool.filter((s) => s.y < TREE_HEIGHT / 2).length;
    expect(lower / pool.length).toBeGreaterThan(0.55);
    const edge = pool.filter((s) => s.f < 0.4).length;
    expect(edge / pool.length).toBeGreaterThan(0.55);
  });
});

describe('layoutOrnaments', () => {
  it('fills the full counts even with all 9 cards excluded (many seeds)', () => {
    for (const seed of SEEDS) {
      const l = layoutOrnaments(cardExclusions(layoutCards(seed)));
      expect(l.baubles.length, `seed ${seed}`).toBe(ORNAMENT_MAX_COUNTS.baubles);
      expect(l.snowflakes.length, `seed ${seed}`).toBe(ORNAMENT_MAX_COUNTS.snowflakes);
      expect(l.bows.length, `seed ${seed}`).toBe(ORNAMENT_MAX_COUNTS.bows);
    }
  });

  it('keeps ornaments ≥ 0.32 m from every card centre and its string', () => {
    for (const seed of SEEDS) {
      const cards = layoutCards(seed);
      const caps = cardExclusions(cards);
      for (const o of allCentres(layoutOrnaments(caps))) {
        for (const c of cards) {
          expect(dist(o, c), `seed ${seed}`).toBeGreaterThanOrEqual(ORNAMENT_CARD_CLEARANCE);
        }
        for (const cap of caps) {
          expect(distanceToSegment(o, cap.a, cap.b)).toBeGreaterThanOrEqual(cap.radius);
        }
      }
    }
  });

  it('never reaches below y 0.35 or into the top 0.25 m', () => {
    for (const seed of SEEDS.slice(0, 10)) {
      const { minY, maxY } = ornamentExtent(layoutOrnaments(cardExclusions(layoutCards(seed))));
      expect(minY).toBeGreaterThanOrEqual(ORNAMENT_Y_MIN);
      expect(maxY).toBeLessThanOrEqual(TREE_HEIGHT - ORNAMENT_TIP_CLEARANCE);
    }
  });

  it('keeps the min spacing between the sites that are used', () => {
    const sites = allSites(layoutOrnaments(cardExclusions(layoutCards(42))));
    for (let i = 0; i < sites.length; i++) {
      for (let j = i + 1; j < sites.length; j++) {
        expect(dist(sites[i]!, sites[j]!)).toBeGreaterThanOrEqual(ORNAMENT_MIN_SPACING);
      }
    }
    expect(new Set(sites.map((s) => s.index)).size).toBe(sites.length);
  });

  it('uses the plan 14 colour mix for baubles', () => {
    const b = layoutOrnaments().baubles;
    const share = (hex: string) => b.filter((x) => x.color === hex).length / b.length;
    expect(share('#c8102e')).toBeCloseTo(0.4, 1);
    expect(share('#d4a017')).toBeCloseTo(0.3, 1);
    expect(share('#ebe6dc')).toBeCloseTo(0.2, 1);
    expect(share('#c0c6cc')).toBeCloseTo(0.1, 1);
    expect(b.some((x) => x.matte)).toBe(true);
    expect(b.some((x) => !x.matte)).toBe(true);
  });

  it('keeps bows apart from each other', () => {
    for (const seed of SEEDS.slice(0, 10)) {
      const bows = layoutOrnaments(cardExclusions(layoutCards(seed))).bows;
      for (let i = 0; i < bows.length; i++) {
        for (let j = i + 1; j < bows.length; j++) {
          expect(dist(bows[i]!.site, bows[j]!.site)).toBeGreaterThanOrEqual(BOW_MIN_SPACING);
        }
      }
    }
  });

  it('has both red and gold bows', () => {
    const colors = new Set(layoutOrnaments().bows.map((w) => w.color));
    expect(colors).toEqual(new Set(['#c8102e', '#d4a017']));
  });

  it('point exclusions remove ornaments near the points', () => {
    const p = { x: 0, y: 1.2, z: treeRadiusAt(1.2) };
    const l = layoutOrnaments(pointExclusions([p], 0.4));
    for (const o of allCentres(l)) expect(dist(o, p)).toBeGreaterThanOrEqual(0.4);
  });
});

describe('perf tier counts', () => {
  it('low < mid ≤ high and never exceed the allocated maximum', () => {
    const { low, mid, high } = ORNAMENT_COUNTS;
    expect(low.baubles).toBeLessThan(mid.baubles);
    expect(mid.baubles).toBeLessThanOrEqual(high.baubles);
    expect(low.snowflakes).toBeLessThan(high.snowflakes);
    expect(low.baubles).toBeLessThanOrEqual(60);
    expect(low.snowflakes).toBeLessThanOrEqual(12);
    for (const c of [low, mid, high]) {
      expect(c.baubles).toBeLessThanOrEqual(ORNAMENT_MAX_COUNTS.baubles);
      expect(c.snowflakes).toBeLessThanOrEqual(ORNAMENT_MAX_COUNTS.snowflakes);
      expect(c.bows).toBeLessThanOrEqual(ORNAMENT_MAX_COUNTS.bows);
    }
  });

  it('the low-tier prefix is still spread over the whole tree', () => {
    const b = layoutOrnaments(cardExclusions(layoutCards(7))).baubles.slice(
      0,
      ORNAMENT_COUNTS.low.baubles,
    );
    const ys = b.map((x) => x.y);
    expect(Math.min(...ys)).toBeLessThan(1);
    expect(Math.max(...ys)).toBeGreaterThan(3);
    // All four quadrants around the trunk get some.
    const quadrants = new Set(
      b.map((x) => Math.floor((x.site.theta % (2 * Math.PI)) / (Math.PI / 2))),
    );
    expect(quadrants.size).toBe(4);
  });
});

describe('seedFromStoredState', () => {
  it('reads the store seed', () => {
    expect(seedFromStoredState(JSON.stringify({ version: 1, seed: 1234 }))).toBe(1234);
    expect(seedFromStoredState(JSON.stringify({ version: 1, seed: -1 }))).toBe(0xffffffff);
  });
  it('returns null for missing / corrupt / foreign data', () => {
    expect(seedFromStoredState(null)).toBeNull();
    expect(seedFromStoredState('{oops')).toBeNull();
    expect(seedFromStoredState(JSON.stringify({ version: 2, seed: 5 }))).toBeNull();
    expect(seedFromStoredState(JSON.stringify({ version: 1 }))).toBeNull();
    expect(seedFromStoredState('null')).toBeNull();
  });
});
