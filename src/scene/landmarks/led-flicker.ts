/**
 * "Shorting bulb" flicker of the LED sign (plan 16 §5.7). Pure and deterministic: the CPU computes
 * a handful of levels per frame and writes them to the `uLevel[5]` uniform.
 *
 * Time is cut into slots of P seconds (5.5–7.5 s, per letter). A slot has no fault 20 % of the
 * time; otherwise one fault of 0.25–0.8 s starts in [1.0, P − 1.85] of the slot, so two faults are
 * always more than 2 s apart. Inside a fault the level changes on an 11 Hz step chosen by a hash:
 * irregular, never a strobe. A quarter of the faults are "brown-outs" (steady dim). Each fault ends
 * with an 80 ms surge, then the bulb is steady again.
 */
import { LED_EMBER, LED_FLICKER, LED_GROUP_COUNT, LED_HEART } from './led-config';

/** Integer hash of three ints → [0, 1). */
export function hash3(a: number, b: number, c: number): number {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b);
  h ^= Math.imul((b | 0) + 0x632be5ab, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h ^= Math.imul((c | 0) + 0x1b873593, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export const FLICKER_STEP_HZ = 11;
export const FLICKER_SURGE_S = 0.08;
export const FLICKER_SURGE = 1.15;
const NO_FAULT = 0.2;
const BROWNOUT = 0.25;

/** Slot length of a letter, seconds. */
export const flickerPeriod = (seed: number): number => 5.5 + 2 * hash3(seed, 7, 7);

/**
 * Brightness multiplier of a flickering letter at time t (seconds): 1 = steady, never below
 * LED_EMBER (mild: never below 0.45), 1.15 during the surge that ends a fault.
 */
export function flickerLevel(t: number, seed: number, mild = false): number {
  const period = flickerPeriod(seed);
  const slot = Math.floor(t / period);
  const u = t - slot * period;
  if (hash3(seed, slot, -1) < NO_FAULT) return 1;
  const duration = 0.25 + 0.55 * hash3(seed, slot, -2);
  const start = 1 + (period - 2.85) * hash3(seed, slot, -3);
  if (u < start) return 1;
  const e = u - start;
  if (e >= duration) return e < duration + FLICKER_SURGE_S ? FLICKER_SURGE : 1;
  if (hash3(seed, slot, -4) < BROWNOUT) return mild ? 0.7 : 0.35;
  const step = Math.floor(e * FLICKER_STEP_HZ);
  const r = hash3(seed, slot, step);
  if (r < 0.45) return 1;
  // Deep dips only on every third step: at most 3 per fault, never two in a row.
  const deepAllowed = step % 3 === ((slot % 3) + 3) % 3;
  if (r < 0.75 || !deepAllowed) return mild ? 0.7 : 0.55;
  return mild ? 0.45 : LED_EMBER;
}

/** Heartbeat ("lub-dub") of the heart outline: 1 ± LED_HEART.pulse. */
export function heartLevel(t: number): number {
  const phase = (((t / LED_HEART.period) % 1) + 1) % 1;
  const lub = Math.exp(-(((phase - 0.08) / 0.05) ** 2));
  const dub = 0.65 * Math.exp(-(((phase - 0.26) / 0.06) ** 2));
  return 1 - LED_HEART.pulse + 2 * LED_HEART.pulse * Math.min(1, lub + dub);
}

/**
 * Fills `out` (length ≥ LED_GROUP_COUNT) with the level of every group at time t. No allocation.
 * Reduced motion: everything steady at 1.
 */
export function signLevels(t: number, reducedMotion: boolean, out: Float32Array | number[]): void {
  for (let g = 0; g < LED_GROUP_COUNT; g++) out[g] = 1;
  if (reducedMotion) return;
  for (let i = 0; i < LED_FLICKER.length; i++) {
    const f = LED_FLICKER[i]!;
    out[f.group] = flickerLevel(t, f.seed, f.mild);
  }
  out[4] = heartLevel(t);
}
