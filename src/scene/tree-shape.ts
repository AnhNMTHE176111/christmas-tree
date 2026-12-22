import {
  TREE_FOLIAGE_BOTTOM,
  TREE_HEIGHT,
  TREE_PROFILE_EXP,
  TREE_RADIUS,
  TREE_TIER_DEPTH,
  TREE_TIERS,
} from '@/config';

/**
 * Pure helpers describing the tree silhouette. Lights, cards (M3) and gift boxes (M4) use these so
 * changing TREE_HEIGHT / TREE_RADIUS keeps everything attached to the tree.
 */

/** Foliage height parameter u in [0, 1] (0 = lowest skirt, 1 = tip) for a world y. */
export function foliageU(y: number): number {
  const u = (y - TREE_FOLIAGE_BOTTOM) / (TREE_HEIGHT - TREE_FOLIAGE_BOTTOM);
  return Math.min(1, Math.max(0, u));
}

/** Smooth cone envelope (outermost radius) at world y. */
export function treeEnvelopeAt(y: number): number {
  return TREE_RADIUS * Math.pow(1 - foliageU(y), TREE_PROFILE_EXP);
}

/**
 * Position within the current tier: 0 at the flared bottom (skirt), → 1 at the narrow top.
 * Tiers are a sawtooth on top of the envelope so each tier reads as a separate skirt.
 */
export function tierFraction(y: number): number {
  const t = foliageU(y) * TREE_TIERS;
  return t - Math.floor(t);
}

/** Tiered surface radius at world y (what the particles hug). */
export function treeRadiusAt(y: number): number {
  const f = tierFraction(y);
  return treeEnvelopeAt(y) * (1 - TREE_TIER_DEPTH * Math.pow(f, 0.85));
}

/** World y of the top of the foliage (tip). Star sits slightly above. */
export const TREE_TIP_Y = TREE_HEIGHT;
