/**
 * Pure maths for the Jungkook "legendary card pull" reveal (plan 07, owner feedback 2026-12-22):
 * timeline, card layout in the free area above the reveal panel and particle motion. No DOM here,
 * so everything is unit-testable (tests/unit/legend-fx.spec.ts).
 */

/** Seconds (at GSAP time scale 1) of each beat of the pull. */
export const LEGEND_TIMELINE = {
  /** Anticipation: dim, purple glow builds, light is sucked inward. */
  charge: 0.55,
  /** Flash attack / fade. */
  flashIn: 0.06,
  flashOut: 0.55,
  /** Shockwave ring expansion. */
  ring: 0.8,
  /** Card starts its spin-in this long after the burst. */
  cardDelay: 0.05,
  /** Spin-in duration (decelerating, lands on the front face). */
  cardSpin: 0.95,
  /** Panel may slide in this long after the burst (card has landed). */
  panelAfterBurst: 1.0,
  /** Idle loops start at this absolute time. */
  idle: 2.45,
  /** Reduced motion: whole fade + glow. */
  reduced: 0.45,
} as const;

export type LegendPhase = 'charge' | 'burst' | 'card' | 'idle';

/** Absolute start time (s) of the burst. */
export const LEGEND_BURST_AT = LEGEND_TIMELINE.charge;
/** Absolute time (s) the card starts to spin in. */
export const LEGEND_CARD_AT = LEGEND_BURST_AT + LEGEND_TIMELINE.cardDelay;
/** Absolute time (s) the card has landed on its front face. */
export const LEGEND_LAND_AT = LEGEND_CARD_AT + LEGEND_TIMELINE.cardSpin;

/** Phase of the full-motion timeline at absolute time `t` (s). */
export function legendPhaseAt(t: number): LegendPhase {
  if (t < LEGEND_BURST_AT) return 'charge';
  if (t < LEGEND_CARD_AT) return 'burst';
  if (t < LEGEND_TIMELINE.idle) return 'card';
  return 'idle';
}

/** Free screen area (CSS px of the full-screen reveal layer). */
export interface LegendViewport {
  width: number;
  height: number;
  /** Top of the free area (safe area + layer padding). */
  top: number;
  /** Top edge of the reveal panel. */
  panelTop: number;
}

export interface LegendFit {
  /** Card width / height. */
  aspect: number;
  /** How far the figure rises above the card's top edge, as a fraction of the card height. */
  pop: number;
  /** Fraction of the free height the card + pop-out may fill. */
  fillHeight: number;
  /** Fraction of the screen width the card may fill. */
  fillWidth: number;
  /** Absolute cap on the card width (desktop). */
  maxWidth: number;
}

export const LEGEND_FIT: LegendFit = {
  aspect: 0.68,
  pop: 0.15,
  fillHeight: 0.9,
  fillWidth: 0.78,
  maxWidth: 360,
};

export interface LegendLayout {
  /** Card centre (CSS px). */
  cx: number;
  cy: number;
  width: number;
  height: number;
  /** Height (px) the figure pops out above the card. */
  pop: number;
  /** Centre (px) of the card + pop-out composite: the middle of the free area. */
  compositeY: number;
}

/**
 * Card size and position: the composite (card + head popping out above it) is centred in the free
 * area between the top padding and the panel, as large as fits (`fillHeight` / `fillWidth`).
 */
export function legendCardLayout(v: LegendViewport, fit: LegendFit = LEGEND_FIT): LegendLayout {
  const freeTop = Math.max(0, v.top);
  const freeBottom = Math.max(freeTop + 1, Math.min(v.height, v.panelTop));
  const freeH = freeBottom - freeTop;
  const byH = (fit.fillHeight * freeH) / (1 + fit.pop);
  const byW = Math.min(fit.fillWidth * v.width, fit.maxWidth) / fit.aspect;
  const height = Math.max(40, Math.min(byH, byW));
  const width = height * fit.aspect;
  const pop = height * fit.pop;
  const compositeY = (freeTop + freeBottom) / 2;
  // Composite spans [cy - h/2 - pop, cy + h/2]; its middle is cy - pop/2.
  const cy = compositeY + pop / 2;
  return { cx: v.width / 2, cy, width, height, pop, compositeY };
}

// ---------------- particles ----------------

export const easeInCubic = (k: number): number => k * k * k;
export const easeOutCubic = (k: number): number => 1 - Math.pow(1 - k, 3);
export const clamp01 = (k: number): number => (k < 0 ? 0 : k > 1 ? 1 : k);

/**
 * Charge particle sucked into the centre along a spiral: at k = 0 it sits at radius r0 / angle a0,
 * at k = 1 it reaches the centre having turned `swirl` radians. Accelerates (ease-in).
 */
export function spiralIn(
  r0: number,
  a0: number,
  swirl: number,
  k: number,
): { x: number; y: number; r: number } {
  const e = easeInCubic(clamp01(k));
  const r = r0 * (1 - e);
  const a = a0 + swirl * e;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r, r };
}

/** Mutable burst / drift particle. Positions are relative to the burst centre (px). */
export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds lived / total. */
  age: number;
  life: number;
  size: number;
  /** Sprite index (colour / shape). */
  sprite: number;
  /** Sideways sway amplitude (px/s) for drifting sparkles; 0 for burst sparks. */
  sway: number;
  phase: number;
}

/**
 * Advance one particle by `dt` s: exponential air drag `drag` (1/s), gravity `gravity` (px/s², +y
 * is down) and a sine sway. Returns false once it has died.
 */
export function stepParticle(p: Particle, dt: number, drag: number, gravity: number): boolean {
  p.age += dt;
  if (p.age >= p.life) return false;
  const k = Math.exp(-drag * dt);
  p.vx *= k;
  p.vy = p.vy * k + gravity * dt;
  p.x += (p.vx + p.sway * Math.cos(p.phase + p.age * 2.1)) * dt;
  p.y += p.vy * dt;
  return true;
}

/** Opacity over a particle's life: quick fade-in, hold, fade-out over the last 40 %. */
export function particleAlpha(p: Pick<Particle, 'age' | 'life'>): number {
  const k = p.age / p.life;
  if (k <= 0 || k >= 1) return 0;
  const fadeIn = Math.min(1, k / 0.08);
  const fadeOut = k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1;
  return fadeIn * fadeOut;
}

/** Outward burst velocity for random numbers u1 (direction) and u2 (speed), both in [0, 1). */
export function burstVelocity(
  u1: number,
  u2: number,
  minSpeed: number,
  maxSpeed: number,
): { vx: number; vy: number } {
  const a = u1 * Math.PI * 2;
  // Square-root bias: more fast sparks than slow ones, so the burst reads as an explosion.
  const s = minSpeed + (maxSpeed - minSpeed) * Math.sqrt(u2);
  return { vx: Math.cos(a) * s, vy: Math.sin(a) * s };
}

/** Start angles (rad) of `count` evenly spaced god-ray wedges rotated by `rotation`. */
export function rayAngles(count: number, rotation: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(rotation + (i / count) * Math.PI * 2);
  return out;
}
