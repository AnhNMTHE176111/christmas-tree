/**
 * Every tunable of the LED sign "Merry Christmas Nguyệt" (plan 16 §5.5–5.7).
 * Coordinates are metres in slot 0's local frame: +X = right as seen from the tree (= screen right
 * when the sign is behind the tree), +Y = up from the ground, z = 0.
 */

/** Script font of the sign; the Vietnamese subset is loaded with the sign text (index.ts). */
export const LED_FONT_FAMILY = '"Dancing Script", "Patrick Hand", "Be Vietnam Pro", cursive';
export const LED_FONT_WEIGHT = 700;
/** Glyphs are rasterised at this size (px) before being sampled into dots. */
export const LED_FONT_PX = 160;
/** Spec used for document.fonts.load / check. */
export const LED_FONT_SPEC = `${LED_FONT_WEIGHT} ${LED_FONT_PX}px "Dancing Script"`;

/** Dot lattice: staggered rows, `pitch` apart. */
export const LED_DOT_PITCH = 0.04;
/** Keep a dot when the mean glyph coverage of its lattice cell is at least this. */
export const LED_COVERAGE = 0.42;
export const LED_MAX_DOTS = 4096;
/** World size of one dot (sprite diameter, metres). */
export const LED_DOT_SIZE = 0.095;
/** Low tier has no bloom: bigger dots and a wider soft halo fake the glow. */
export const LED_LOW_SIZE = 1.15;
export const LED_LOW_SOFT = 1.6;

/** Line 1 ("Merry Christmas"): arched over the star. */
export const LED_LINE1 = {
  /** Text is fitted to this width, centred on x = 0. */
  halfWidth: 3.05,
  /** Baseline at the centre; the ends sag by `sag · (x / halfWidth)²`. */
  baseline: 6.75,
  sag: 0.5,
  /** Upper bound of the font size (em, metres). */
  em: 0.95,
  color: '#ffe2a0',
  intensity: 1.25,
} as const;

/** Line 2 (the name): right of the star, centred in its box. */
export const LED_LINE2 = {
  box: { x0: 0.9, x1: 3.5, y0: 5.05, y1: 6.3 },
  em: 0.9,
  color: '#ff8f7a',
  // Plan: 1.15. Raised so the name glows as much as line 1 (thinner script strokes = fewer dots).
  intensity: 1.4,
} as const;

/** Heart outline, left of the star. */
export const LED_HEART = {
  box: { x0: -2.9, x1: -1.9, y0: 5.2, y1: 6.2 },
  /** Stroke width of the outline, metres. */
  stroke: 0.1,
  color: '#ff6b6b',
  intensity: 1.45,
  /** Heartbeat: ±amplitude, period in seconds. */
  pulse: 0.12,
  period: 2.4,
} as const;

/** Flicker groups (uniform `uLevel[group]`). 0 = steady, 4 = heart. */
export const LED_GROUP_STEADY = 0;
export const LED_GROUP_HEART = 4;
export const LED_GROUP_COUNT = 5;

export interface LedFlickerLetter {
  /** 1 = "Merry Christmas", 2 = the name. */
  line: 1 | 2;
  /** Character index in the line, spaces included. */
  index: number;
  group: 1 | 2 | 3;
  seed: number;
  /** Mild = never dips deep (letters of the name stay readable). */
  mild: boolean;
}

/** The "shorting bulbs": r of Merry, t of Christmas, y of Nguyệt (mild). */
export const LED_FLICKER: readonly LedFlickerLetter[] = [
  { line: 1, index: 2, group: 1, seed: 0x51a7, mild: false },
  { line: 1, index: 11, group: 2, seed: 0x2c4e9, mild: false },
  { line: 2, index: 3, group: 3, seed: 0x7d13, mild: true },
];

/** Never fully off: the floor of a shorting bulb. */
export const LED_EMBER = 0.14;
