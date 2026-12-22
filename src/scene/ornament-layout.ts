import {
  CARD_HEIGHT,
  CARD_STRING_INSET,
  CARD_STRING_RISE,
  CARD_TILT,
  TREE_FOLIAGE_BOTTOM,
  TREE_HEIGHT,
  TREE_TIERS,
} from '@/config';
import { seededRng, shuffle, type Rng } from '@/state/rng';
import {
  BAUBLE_COLORS,
  BAUBLE_HANG,
  BAUBLE_SHADE_JITTER,
  BAUBLE_SIZES,
  BOW_COLORS,
  BOW_MIN_SPACING,
  BOW_RED_SHARE,
  BOW_WIDTH,
  ORNAMENT_CARD_CLEARANCE,
  ORNAMENT_EDGE_EXP,
  ORNAMENT_EDGE_FLOOR,
  ORNAMENT_LOWER_BIAS,
  ORNAMENT_MAX_COUNTS,
  ORNAMENT_MIN_SPACING,
  ORNAMENT_POOL_ATTEMPTS,
  ORNAMENT_POOL_SIZE,
  ORNAMENT_RADIUS_EXP,
  ORNAMENT_RHO_RANGE,
  ORNAMENT_SEED,
  ORNAMENT_TIER_F_MAX,
  ORNAMENT_TIP_CLEARANCE,
  ORNAMENT_Y_MIN,
  SNOWFLAKE_SIZE,
  SNOWFLAKE_SPIN,
  type OrnamentCounts,
} from './ornament-config';
import { foliageU, tierFraction, treeRadiusAt } from './tree-shape';

/**
 * Pure placement of the tree ornaments (plan 14). No three.js here so it is unit-testable.
 * Coordinates are root-local and follow the card convention: x = sin(θ)·ρ, z = cos(θ)·ρ.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** A point on the foliage surface where an ornament is attached. */
export interface OrnamentSite extends Vec3 {
  /** Index in the Poisson pool (stable id: per-ornament attributes are derived from it). */
  index: number;
  theta: number;
  rho: number;
  /** Position within the tier (0 = skirt edge). */
  f: number;
}

/** Line segment with a clearance radius; ornaments whose centre falls inside are removed. */
export interface Capsule {
  a: Vec3;
  b: Vec3;
  radius: number;
}

export interface BaublePlacement extends Vec3 {
  site: OrnamentSite;
  radius: number;
  color: string;
  /** Lightness multiplier around 1. */
  shade: number;
  matte: boolean;
}

export interface SnowflakePlacement extends Vec3 {
  site: OrnamentSite;
  theta: number;
  size: number;
  phase: number;
  /** Signed spin speed around the outward normal (rad/s). */
  spin: number;
}

export interface BowPlacement extends Vec3 {
  site: OrnamentSite;
  theta: number;
  width: number;
  color: string;
  /** Small roll around the outward normal (rad) so bows aren't all perfectly level. */
  roll: number;
}

export interface OrnamentLayout {
  baubles: BaublePlacement[];
  snowflakes: SnowflakePlacement[];
  bows: BowPlacement[];
}

/** Highest y a site may use (tip clearance minus room for the largest bauble). */
export const ORNAMENT_Y_MAX = TREE_HEIGHT - ORNAMENT_TIP_CLEARANCE;
const MAX_BAUBLE_R = Math.max(...BAUBLE_SIZES.map((s) => s.radius));
/** How far an ornament can reach below / above its site (bow tails, flake radius, hanging bauble). */
const REACH_DOWN = Math.max(
  MAX_BAUBLE_R * (1 + BAUBLE_HANG.down),
  BOW_WIDTH * 1.1 * 0.6,
  SNOWFLAKE_SIZE[1] / 2,
);
const REACH_UP = Math.max(BOW_WIDTH * 1.1 * 0.3, SNOWFLAKE_SIZE[1] / 2);
/** Lowest site y such that nothing reaches below ORNAMENT_Y_MIN. */
const SITE_Y_MIN = Math.max(TREE_FOLIAGE_BOTTOM + 0.04, ORNAMENT_Y_MIN + REACH_DOWN + 0.01);
/** Highest site y such that nothing pokes into the tip zone. */
const SITE_Y_MAX = ORNAMENT_Y_MAX - REACH_UP - 0.01;

/** Relative candidate density at height y: grows with radius, more in the lower half, at tier edges. */
export function siteWeight(y: number): number {
  const f = tierFraction(y);
  if (f > ORNAMENT_TIER_F_MAX) return 0;
  const u = foliageU(y);
  const edge = ORNAMENT_EDGE_FLOOR + (1 - ORNAMENT_EDGE_FLOOR) * Math.pow(1 - f, ORNAMENT_EDGE_EXP);
  return (
    Math.pow(treeRadiusAt(y), ORNAMENT_RADIUS_EXP) * (1 + ORNAMENT_LOWER_BIAS * (1 - u)) * edge
  );
}

let weightMax = 0;
function maxWeight(): number {
  if (weightMax > 0) return weightMax;
  for (let i = 0; i <= 2000; i++) {
    weightMax = Math.max(
      weightMax,
      siteWeight(SITE_Y_MIN + ((SITE_Y_MAX - SITE_Y_MIN) * i) / 2000),
    );
  }
  return weightMax;
}

const poolCache = new Map<string, OrnamentSite[]>();

/**
 * Poisson-disc (dart throwing) sites on the tiered foliage surface. Candidates follow
 * `siteWeight`, so the earliest accepted sites carry the bias; later ones fill the gaps. Callers
 * use the sites in order, which keeps every prefix well spread.
 */
export function sampleOrnamentPool(
  seed = ORNAMENT_SEED,
  size = ORNAMENT_POOL_SIZE,
  minSpacing = ORNAMENT_MIN_SPACING,
): OrnamentSite[] {
  const cacheKey = `${seed}:${size}:${minSpacing}`;
  const cached = poolCache.get(cacheKey);
  if (cached) return cached;
  const rng = seededRng(seed);
  const wMax = maxWeight();
  const sites: OrnamentSite[] = [];
  // Uniform 3D hash grid (cell = min spacing): a candidate only checks the 27 cells around it.
  const grid = new Map<number, OrnamentSite[]>();
  const cell = (v: number) => Math.floor(v / minSpacing) + 512;
  const key = (ix: number, iy: number, iz: number) => (ix * 1024 + iy) * 1024 + iz;
  const min2 = minSpacing * minSpacing;
  const tierH = (TREE_HEIGHT - TREE_FOLIAGE_BOTTOM) / TREE_TIERS;

  for (let attempt = 0; attempt < ORNAMENT_POOL_ATTEMPTS && sites.length < size; attempt++) {
    const y0 = SITE_Y_MIN + rng() * (SITE_Y_MAX - SITE_Y_MIN);
    if (rng() * wMax > siteWeight(y0)) continue;
    const f = tierFraction(y0);
    // Skirts droop at their flared edge (same shape as the particles in tree.ts).
    const y = y0 - Math.pow(1 - f, 3) * tierH * 0.15;
    if (y < SITE_Y_MIN) continue;
    const theta = rng() * Math.PI * 2;
    const rho =
      treeRadiusAt(y0) *
      (ORNAMENT_RHO_RANGE[0] + rng() * (ORNAMENT_RHO_RANGE[1] - ORNAMENT_RHO_RANGE[0]));
    const x = Math.sin(theta) * rho;
    const z = Math.cos(theta) * rho;
    const cx = cell(x);
    const cy = cell(y);
    const cz = cell(z);
    let ok = true;
    for (let ix = cx - 1; ix <= cx + 1 && ok; ix++) {
      for (let iy = cy - 1; iy <= cy + 1 && ok; iy++) {
        for (let iz = cz - 1; iz <= cz + 1 && ok; iz++) {
          const list = grid.get(key(ix, iy, iz));
          if (!list) continue;
          for (const s of list) {
            const dx = s.x - x;
            const dy = s.y - y;
            const dz = s.z - z;
            if (dx * dx + dy * dy + dz * dz < min2) {
              ok = false;
              break;
            }
          }
        }
      }
    }
    if (!ok) continue;
    const site: OrnamentSite = { index: sites.length, x, y, z, theta, rho, f };
    sites.push(site);
    const k = key(cx, cy, cz);
    const list = grid.get(k);
    if (list) list.push(site);
    else grid.set(k, [site]);
  }
  poolCache.set(cacheKey, sites);
  return sites;
}

const dist = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Distance from p to segment ab. */
export function distanceToSegment(p: Vec3, a: Vec3, b: Vec3): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const len2 = abx * abx + aby * aby + abz * abz;
  let t = len2 > 0 ? ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / len2 : 0;
  t = Math.min(1, Math.max(0, t));
  const dx = p.x - (a.x + abx * t);
  const dy = p.y - (a.y + aby * t);
  const dz = p.z - (a.z + abz * t);
  return Math.hypot(dx, dy, dz);
}

/** Minimal card shape needed for the exclusion zone (matches CardPlacement). */
export interface CardLike extends Vec3 {
  theta: number;
  rho: number;
}

/**
 * One capsule per hanging card: from the middle of the card's bottom edge up to the top of its
 * string (cards-3d.ts: card top → (ρ·CARD_STRING_INSET, top + CARD_STRING_RISE)), radius
 * ORNAMENT_CARD_CLEARANCE. Starting at the bottom edge (not the centre) keeps baubles from
 * touching the lower edge of the card; every point stays ≥ the clearance from the card centre.
 */
export function cardExclusions(
  cards: readonly CardLike[],
  radius = ORNAMENT_CARD_CLEARANCE,
): Capsule[] {
  return cards.map((c) => {
    const half = (CARD_HEIGHT / 2) * Math.cos(CARD_TILT);
    const topY = c.y + half + CARD_STRING_RISE;
    const inset = c.rho * CARD_STRING_INSET;
    return {
      a: { x: c.x, y: c.y - half, z: c.z },
      b: { x: Math.sin(c.theta) * inset, y: topY, z: Math.cos(c.theta) * inset },
      radius,
    };
  });
}

/** Point exclusions (e.g. for `excludeNear`) as zero-length capsules. */
export function pointExclusions(points: readonly Vec3[], radius: number): Capsule[] {
  return points.map((p) => ({
    a: { x: p.x, y: p.y, z: p.z },
    b: { x: p.x, y: p.y, z: p.z },
    radius,
  }));
}

function excluded(p: Vec3, extra: number, exclusions: readonly Capsule[]): boolean {
  for (const c of exclusions) {
    if (distanceToSegment(p, c.a, c.b) < c.radius + extra) return true;
  }
  return false;
}

/** Exact-proportion list of `n` picks from weighted options, shuffled with `rng`. */
function stratified<T extends { weight: number }>(options: readonly T[], n: number, rng: Rng): T[] {
  const total = options.reduce((a, o) => a + o.weight, 0);
  const out: T[] = [];
  let acc = 0;
  for (let i = 0; i < options.length; i++) {
    acc += options[i]!.weight / total;
    const upto = i === options.length - 1 ? n : Math.round(acc * n);
    while (out.length < upto) out.push(options[i]!);
  }
  return shuffle(out, rng);
}

/** Bauble centre: hangs a little below and outside its site. */
function hangBauble(site: OrnamentSite, radius: number): Vec3 {
  const out = radius * BAUBLE_HANG.out;
  return {
    x: site.x + Math.sin(site.theta) * out,
    y: site.y - radius * BAUBLE_HANG.down,
    z: site.z + Math.cos(site.theta) * out,
  };
}

/**
 * Turns the pool into ornaments: sites inside an exclusion are dropped, the rest are dealt out to
 * baubles / snowflakes / bows interleaved (largest deficit first) so every kind is spread over the
 * whole tree and every prefix (lower perf tiers draw only the first N of each kind) stays even.
 */
export function layoutOrnaments(
  exclusions: readonly Capsule[] = [],
  counts: OrnamentCounts = ORNAMENT_MAX_COUNTS,
  seed = ORNAMENT_SEED,
): OrnamentLayout {
  const pool = sampleOrnamentPool(seed);
  const attrRng = seededRng((seed ^ 0x5bd1e995) >>> 0);
  const sizes = stratified(BAUBLE_SIZES, counts.baubles, attrRng);
  const colors = stratified(BAUBLE_COLORS, counts.baubles, attrRng);
  const total = counts.baubles + counts.snowflakes + counts.bows;
  const layout: OrnamentLayout = { baubles: [], snowflakes: [], bows: [] };
  const bowReds = Math.round(counts.bows * BOW_RED_SHARE);
  const bowColors = shuffle(
    Array.from({ length: counts.bows }, (_, i) => (i < bowReds ? BOW_COLORS.red : BOW_COLORS.gold)),
    attrRng,
  );

  for (const site of pool) {
    const placed = layout.baubles.length + layout.snowflakes.length + layout.bows.length;
    if (placed >= total) break;
    // Per-site attributes come from the site index, so they don't depend on the exclusions.
    const r = seededRng((seed + site.index * 2654435761) >>> 0);
    const k = placed + 1;
    const deficit = (want: number, have: number) =>
      have >= want ? -Infinity : (want * k) / total - have;
    const dB = deficit(counts.baubles, layout.baubles.length);
    const dS = deficit(counts.snowflakes, layout.snowflakes.length);
    let dW = deficit(counts.bows, layout.bows.length);
    // Bows are big: keep them apart, give a crowded site to another kind instead.
    if (dW > -Infinity && layout.bows.some((w) => dist(w.site, site) < BOW_MIN_SPACING))
      dW = -Infinity;
    if (dB === -Infinity && dS === -Infinity && dW === -Infinity) continue;

    if (dB >= dS && dB >= dW) {
      const i = layout.baubles.length;
      const radius = sizes[i]!.radius;
      const c = hangBauble(site, radius);
      if (excluded(c, radius, exclusions)) continue;
      const col = colors[i]!;
      layout.baubles.push({
        ...c,
        site,
        radius,
        color: col.color,
        shade: 1 + (r() * 2 - 1) * BAUBLE_SHADE_JITTER,
        matte: r() < col.matte,
      });
    } else if (dS >= dW) {
      const size = SNOWFLAKE_SIZE[0] + r() * (SNOWFLAKE_SIZE[1] - SNOWFLAKE_SIZE[0]);
      if (excluded(site, size / 2, exclusions)) continue;
      const spin =
        (SNOWFLAKE_SPIN[0] + r() * (SNOWFLAKE_SPIN[1] - SNOWFLAKE_SPIN[0])) * (r() < 0.5 ? -1 : 1);
      layout.snowflakes.push({
        x: site.x,
        y: site.y,
        z: site.z,
        site,
        theta: site.theta,
        size,
        phase: r() * Math.PI * 2,
        spin,
      });
    } else {
      if (excluded(site, BOW_WIDTH / 2, exclusions)) continue;
      layout.bows.push({
        x: site.x,
        y: site.y,
        z: site.z,
        site,
        theta: site.theta,
        width: BOW_WIDTH * (0.9 + 0.2 * r()),
        color: bowColors[layout.bows.length]!,
        roll: (r() - 0.5) * 0.3,
      });
    }
  }
  return layout;
}

/** Lowest / highest point any ornament reaches (for tests and sanity checks). */
export function ornamentExtent(layout: OrnamentLayout): { minY: number; maxY: number } {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const b of layout.baubles) {
    minY = Math.min(minY, b.y - b.radius);
    maxY = Math.max(maxY, b.y + b.radius * 1.3); // cap
  }
  for (const s of layout.snowflakes) {
    minY = Math.min(minY, s.y - s.size / 2);
    maxY = Math.max(maxY, s.y + s.size / 2);
  }
  for (const w of layout.bows) {
    // Bow geometry spans ~0.3 of its width above the knot and ~0.55 below (tails).
    minY = Math.min(minY, w.y - w.width * 0.6);
    maxY = Math.max(maxY, w.y + w.width * 0.3);
  }
  return { minY, maxY };
}

/**
 * Card seed from the persisted state JSON (same key/shape the store writes, plan 09), or null when
 * missing / unreadable. Lets the scene keep ornaments off the cards without a store reference.
 */
export function seedFromStoredState(raw: string | null): number | null {
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== 'object') return null;
    const { version, seed } = data as { version?: unknown; seed?: unknown };
    return version === 1 && typeof seed === 'number' && Number.isFinite(seed) ? seed >>> 0 : null;
  } catch {
    return null;
  }
}
