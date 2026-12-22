/**
 * Ornament constants (plan 14): glossy baubles, snowflakes and satin bows on the particle tree.
 * Kept apart from src/config.ts (like polish-config.ts) so this feature doesn't touch the shared
 * camera / tree / card numbers.
 */
import type { PerfTier } from '@/types';

/** Fixed seed so the decoration looks the same on every load (independent of the user's seed). */
export const ORNAMENT_SEED = 20261225;

// ---------- Placement ----------
/** Minimum centre-to-centre distance between two ornaments (m). */
export const ORNAMENT_MIN_SPACING = 0.16;
/** Nothing may reach below this world y (gift boxes live under it). */
export const ORNAMENT_Y_MIN = 0.35;
/** Keep the last metres below the tip free so the star reads clearly. */
export const ORNAMENT_TIP_CLEARANCE = 0.25;
/** Exclusion radius around each hanging card (centre → top of its string, as a capsule). */
export const ORNAMENT_CARD_CLEARANCE = 0.32;
/** Site position within a tier: f = 0 is the flared skirt edge, 1 the narrow top. */
export const ORNAMENT_TIER_F_MAX = 0.78;
/** Candidate weight ∝ radius^RADIUS_EXP · (1 + lowerBias·(1−u)) · (edgeFloor + (1−edgeFloor)·(1−f)^edgeExp). */
export const ORNAMENT_LOWER_BIAS = 0.2;
/** < 1 gives the narrow top more ornaments per m² than pure area weighting (fuller look). */
export const ORNAMENT_RADIUS_EXP = 0.3;
export const ORNAMENT_EDGE_EXP = 1.2;
export const ORNAMENT_EDGE_FLOOR = 0.35;
/** Sites sit on the tiered surface: ρ = treeRadiusAt(y) · [min, max]. */
export const ORNAMENT_RHO_RANGE: [number, number] = [0.95, 1.02];
/** Pool of Poisson-disc sites sampled once; cards then remove some and the rest get a kind. */
export const ORNAMENT_POOL_SIZE = 440;
export const ORNAMENT_POOL_ATTEMPTS = 30000;

// ---------- Counts per perf tier ----------
export interface OrnamentCounts {
  baubles: number;
  snowflakes: number;
  bows: number;
}
export const ORNAMENT_COUNTS: Record<PerfTier, OrnamentCounts> = {
  high: { baubles: 150, snowflakes: 34, bows: 16 },
  mid: { baubles: 125, snowflakes: 28, bows: 16 },
  low: { baubles: 60, snowflakes: 12, bows: 16 },
};
/** Upper bound (instance buffers are allocated once at this size). */
export const ORNAMENT_MAX_COUNTS: OrnamentCounts = ORNAMENT_COUNTS.high;

// ---------- Baubles ----------
/** Radii of the 3 sizes (m) and how often each occurs. */
export const BAUBLE_SIZES: ReadonlyArray<{ radius: number; weight: number }> = [
  { radius: 0.05, weight: 0.34 },
  { radius: 0.064, weight: 0.42 },
  { radius: 0.082, weight: 0.24 },
];
/** Colour mix (plan 14) and the share of each colour rendered with the matte (pearl) material. */
export const BAUBLE_COLORS: ReadonlyArray<{ color: string; weight: number; matte: number }> = [
  { color: '#c8102e', weight: 0.4, matte: 0.12 }, // red
  { color: '#d4a017', weight: 0.3, matte: 0.3 }, // gold
  { color: '#ebe6dc', weight: 0.2, matte: 0.7 }, // pearl white
  { color: '#c0c6cc', weight: 0.1, matte: 0 }, // silver
];
/** ± lightness jitter per bauble so a colour isn't perfectly uniform. */
export const BAUBLE_SHADE_JITTER = 0.08;
export const BAUBLE_SEGMENTS = { width: 18, height: 12 };
export const BAUBLE_GLOSS = { metalness: 0.85, roughness: 0.22, envIntensity: 0.6 };
export const BAUBLE_MATTE = { metalness: 0.3, roughness: 0.55, envIntensity: 0.45 };
/** Self illumination ∝ albedo so the colour still reads on the dark side / without env map. */
export const BAUBLE_SELF_LIGHT = 0.06;
/** Extra self illumination when the env map is dropped (perf tier low). */
export const BAUBLE_SELF_LIGHT_LOW = 0.32;
/** The bauble centre hangs this many radii below and outside its site on the foliage. */
export const BAUBLE_HANG = { down: 0.6, out: 0.55 };
/** Gold cap on top of each bauble: radius / height as multiples of the bauble radius. */
export const BAUBLE_CAP = { radius: 0.3, height: 0.3, color: '#e0b443' };

// ---------- Snowflakes ----------
export const SNOWFLAKE_SIZE: [number, number] = [0.2, 0.26];
/** Spin around the outward normal (rad/s, random sign per flake). */
export const SNOWFLAKE_SPIN: [number, number] = [0.15, 0.4];
/** Tilt the flake's face up a little (rad) so it isn't seen edge-on from the default camera. */
export const SNOWFLAKE_TILT_UP = 0.12;
/** Brightness = base + amp·sin(t·speed + phase) (plan 14: 0.6 + 0.4 sin). */
export const SNOWFLAKE_SPARKLE = { base: 0.72, amp: 0.3, speed: 2 };
export const SNOWFLAKE_COLOR = '#f2f7ff';
export const SNOWFLAKE_TEXTURE_SIZE = 128;

// ---------- Bows ----------
export const BOW_COLORS = { red: '#c8102e', gold: '#d4a017' };
/** Share of the (non-star) bows that are red. */
export const BOW_RED_SHARE = 0.55;
/** Bows keep at least this distance from each other so they don't cluster. */
export const BOW_MIN_SPACING = 0.5;
/** Bow width (m) on the branches, and the big one under the star. */
export const BOW_WIDTH = 0.3;
export const STAR_BOW_SCALE = 2;
/** Star bow knot sits this far under the star centre and in front of the axis. */
export const STAR_BOW_OFFSET = { down: 0.3, forward: 0.08 };
export const BOW_SATIN = { metalness: 0.3, roughness: 0.45, envIntensity: 0.5 };
export const BOW_SELF_LIGHT = 0.08;

// ---------- Shared look ----------
/**
 * Ornaments shrink away as they turn to the far side of the tree (the particle canopy doesn't
 * occlude them). facing = cos(outward direction, direction to camera); scale = smoothstep(a, b).
 */
export const ORNAMENT_HIDE_FACING: [number, number] = [-0.42, -0.12];
/** PMREM blur of the RoomEnvironment reflection map. */
export const ORNAMENT_ENV_BLUR = 0.04;
