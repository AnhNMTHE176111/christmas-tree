import {
  CARD_HEIGHT,
  CARD_LAYOUT_ATTEMPTS,
  CARD_MIN_DISTANCE,
  CARD_RADIUS_FACTOR,
  CARD_THETA_JITTER,
  CARD_Y_JITTER,
  CARD_Y_RANGE,
  TREE_HEIGHT,
} from '@/config';
import { treeRadiusAt } from '@/scene/tree-shape';
import { randRange, seededRng, shuffle } from '@/state/rng';

export interface CardPlacement {
  id: number;
  /** Card centre in root-local coordinates. */
  x: number;
  y: number;
  z: number;
  /** Angle around the trunk; x = sin(θ)·ρ, z = cos(θ)·ρ. Root yaw −θ brings the card to the front. */
  theta: number;
  rho: number;
}

export const HANGING_CARD_COUNT = 9;
const TAU = Math.PI * 2;
/**
 * Angular slot for band i. Plan 06 uses i·2π/9; stepping 4 slots (160°) between neighbouring height
 * bands keeps the 9 angles evenly spread but stops cards in adjacent bands sitting almost on top of
 * each other near the narrow tip (where i·40° alone breaks the 0.45 m minimum distance).
 */
const SLOT_STEP = 4;

/**
 * Radius that clears the foliage over the card's whole height: the tiered silhouette flares out at
 * each skirt, so use the widest radius between the card's bottom edge and its centre.
 */
export function cardRadiusAt(y: number): number {
  let r = 0;
  const steps = 8;
  for (let i = 0; i <= steps; i++) {
    r = Math.max(r, treeRadiusAt(y - (CARD_HEIGHT * 0.5 * i) / steps));
  }
  return r * CARD_RADIUS_FACTOR;
}

export function minPairDistance(cards: readonly CardPlacement[]): number {
  let min = Infinity;
  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      const a = cards[i]!;
      const b = cards[j]!;
      min = Math.min(min, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
    }
  }
  return min;
}

/**
 * Seeded placement of cards 1..9 around the tree (plan 06). Deterministic for a seed; ids are
 * shuffled over the height bands so numbers don't simply climb the tree. Returns placements sorted
 * by id.
 */
export function layoutCards(seed: number): CardPlacement[] {
  const rng = seededRng(seed);
  const ids = shuffle(
    Array.from({ length: HANGING_CARD_COUNT }, (_, i) => i + 1),
    rng,
  );
  const [y0, y1] = CARD_Y_RANGE;
  const band = (y1 - y0) / HANGING_CARD_COUNT;
  let best: CardPlacement[] = [];
  let bestMin = -Infinity;
  for (let attempt = 0; attempt < CARD_LAYOUT_ATTEMPTS; attempt++) {
    const cards: CardPlacement[] = ids.map((id, i) => {
      const yNorm = y0 + band * (i + 0.5) + randRange(rng, -CARD_Y_JITTER, CARD_Y_JITTER);
      const y = yNorm * TREE_HEIGHT;
      const slot = (i * SLOT_STEP) % HANGING_CARD_COUNT;
      const theta =
        (slot * TAU) / HANGING_CARD_COUNT + randRange(rng, -CARD_THETA_JITTER, CARD_THETA_JITTER);
      const rho = cardRadiusAt(y);
      return { id, x: Math.sin(theta) * rho, y, z: Math.cos(theta) * rho, theta, rho };
    });
    const d = minPairDistance(cards);
    if (d > bestMin) {
      best = cards;
      bestMin = d;
    }
    if (d >= CARD_MIN_DISTANCE) break;
  }
  return best.sort((a, b) => a.id - b.id);
}
