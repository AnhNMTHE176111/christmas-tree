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
import { HANGING_CARD_COUNT } from '@/content';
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

export { HANGING_CARD_COUNT };
const TAU = Math.PI * 2;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
/**
 * Slot step between neighbouring height bands: the step coprime with n (so every slot is used
 * exactly once) closest to 4n/9. Plan 06 used i·2π/n; with 9 cards a step of 4 (160°) keeps the
 * angles evenly spread but stops cards in adjacent bands sitting almost on top of each other near
 * the narrow tip. Fewer cards get the nearest equivalent (6 cards → step 1 or 5, i.e. 60°).
 */
export function slotStep(n: number): number {
  let best = 1;
  for (let s = 1; s < n; s++) {
    if (gcd(s, n) !== 1) continue;
    if (Math.abs(s - (4 * n) / 9) < Math.abs(best - (4 * n) / 9)) best = s;
  }
  return best;
}
const SLOT_STEP = slotStep(HANGING_CARD_COUNT);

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
 * Seeded placement of the hanging cards (1..N−1) around the tree (plan 06). Deterministic for a seed; ids are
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
