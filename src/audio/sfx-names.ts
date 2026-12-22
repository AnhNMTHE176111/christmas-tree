/** Every sound effect the app can play (plan 08). Cards (plan 06) and gifts (plan 07) use subsets. */
export const SFX_NAMES = [
  'tap-bell',
  'card-open',
  'star-shine',
  'wrong-swipe',
  'paper-tear',
  'gift-pop',
  'jumpscare',
  'reveal-legendary',
] as const;

export type SfxName = (typeof SFX_NAMES)[number];

export interface SfxOptions {
  /** Playback-rate multiplier (1 = original pitch/speed). */
  rate?: number;
  /** 0..1, multiplied with the per-effect gain. */
  volume?: number;
  /** Effect variant, e.g. the tear step 0..2 for 'paper-tear' (pitch rises per step). */
  variant?: number;
}

/**
 * The `sfx` hook handed to the cards/gifts flows. A bare number is shorthand for `{ variant }`, so this
 * function is directly assignable to `CardsFlowDeps.sfx` and `TearFlowDeps.sfx` (`(name, variant?)`).
 */
export type SfxFn = (name: SfxName, opts?: number | SfxOptions) => void;

export function isSfxName(x: unknown): x is SfxName {
  return typeof x === 'string' && (SFX_NAMES as readonly string[]).includes(x);
}

/** Normalises the `number | SfxOptions` argument of {@link SfxFn}. */
export function normalizeSfxOptions(opts?: number | SfxOptions): Required<SfxOptions> {
  const o: SfxOptions = typeof opts === 'number' ? { variant: opts } : (opts ?? {});
  const rate = o.rate !== undefined && Number.isFinite(o.rate) && o.rate > 0 ? o.rate : 1;
  const volume =
    o.volume !== undefined && Number.isFinite(o.volume) ? Math.min(1, Math.max(0, o.volume)) : 1;
  const variant =
    o.variant !== undefined && Number.isFinite(o.variant) ? Math.max(0, Math.floor(o.variant)) : 0;
  return { rate, volume, variant };
}
