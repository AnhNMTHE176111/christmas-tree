import type { GiftKind } from '@/types';
import { createBtsTicketsReveal } from './bts-tickets';
import { createChickenFeetReveal } from './chicken-feet';
import { createJumpscareReveal } from './jumpscare';
import { createJungkookReveal } from './jungkook';
import { createToyReveal } from './toy';
import type { GiftReveal } from './types';

export type { GiftReveal, GiftSfx, RevealContext, RevealScene3D } from './types';
export { getToyMesh } from './toy';

/** One reveal per gift kind (plan 07). */
export const REVEALS: Record<GiftKind, () => GiftReveal> = {
  jumpscare: createJumpscareReveal,
  'bts-tickets': createBtsTicketsReveal,
  toy: createToyReveal,
  jungkook: createJungkookReveal,
  'chicken-feet': createChickenFeetReveal,
};
