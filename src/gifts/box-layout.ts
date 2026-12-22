import {
  BOX_ANGLE_OFFSET,
  BOX_ANGLE_STEP,
  BOX_RING_RADIUS,
  BOX_SCALE_RANGE,
  BOX_SPIN_JITTER,
} from '@/config';
import { randRange, seededRng } from '@/state/rng';

/** Salt so box jitter does not correlate with card placement / gift map (same seed). */
const BOX_SALT = 0x5bd1e995;

export interface BoxPlacement {
  id: string;
  index: number;
  /** Angle around the trunk; x = sin(θ)·r, z = cos(θ)·r. Root yaw −θ brings the box to the front. */
  theta: number;
  x: number;
  z: number;
  /** Seeded extra spin around Y on top of facing outward (±BOX_SPIN_JITTER). */
  spin: number;
  scale: number;
}

/**
 * Pure placement of the gift boxes (plan 07): a ring of radius BOX_RING_RADIUS around the trunk,
 * evenly spaced, starting at `baseTheta` (card 1's angle) + BOX_ANGLE_OFFSET so that one box sits
 * front-centre at the default view. Spin and size jitter come from the persisted seed.
 */
export function layoutBoxes(ids: readonly string[], seed: number, baseTheta = 0): BoxPlacement[] {
  const rng = seededRng((seed ^ BOX_SALT) >>> 0);
  return ids.map((id, index) => {
    const theta = baseTheta + BOX_ANGLE_OFFSET + index * BOX_ANGLE_STEP;
    return {
      id,
      index,
      theta,
      x: Math.sin(theta) * BOX_RING_RADIUS,
      z: Math.cos(theta) * BOX_RING_RADIUS,
      spin: randRange(rng, -BOX_SPIN_JITTER, BOX_SPIN_JITTER),
      scale: randRange(rng, BOX_SCALE_RANGE[0], BOX_SCALE_RANGE[1]),
    };
  });
}
