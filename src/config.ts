/**
 * All "magic numbers" for geometry, colors, timing and interaction live here (plan 00).
 * Colors mirror the CSS tokens in src/ui/styles/tokens.css (plan 03).
 */

// ---------- Colors (plan 03) ----------
export const COLORS = {
  bgDeep: '#070b1f',
  bgMid: '#0b1026',
  bgHorizon: '#1a2a5a',
  snow: '#f4f7ff',
  pine: '#1f7a4d',
  pineLight: '#6fd3a0',
  gold: '#ffd166',
  goldDeep: '#e0a62a',
  red: '#e63946',
  redDeep: '#b4232f',
  cream: '#fff5e1',
  ink: '#2b1d14',
} as const;

/** String light palette with weights 4:2:1:3 (plan 03). */
export const LIGHT_PALETTE: ReadonlyArray<{ color: string; weight: number }> = [
  { color: '#ffd166', weight: 4 },
  { color: '#ff6b6b', weight: 2 },
  { color: '#4ecdc4', weight: 1 },
  { color: '#ffe8a3', weight: 3 },
];

// ---------- Renderer ----------
export const MAX_DPR = 2;
export const MID_TIER_DPR = 1.5;
export const TONE_MAPPING_EXPOSURE = 1.1;
export const CAMERA_FOV = 45;
export const CAMERA_NEAR = 0.1;
export const CAMERA_FAR = 100;

/** Fixed seed for procedural scene generation so the look is identical on every load. */
export const SCENE_SEED = 20261224;

// ---------- Tree (plan 04) ----------
export const TREE_HEIGHT = 4.2;
export const TREE_RADIUS = 1.5;
/** Exponent of the overall cone profile r(y) = R * (1 - y/H)^p. */
export const TREE_PROFILE_EXP = 0.9;
/** Number of visible foliage tiers. */
export const TREE_TIERS = 5;
/** How much narrower the top of each tier is compared to its flared skirt (0..1). */
export const TREE_TIER_DEPTH = 0.5;
/** Height of the trunk visible below the lowest tier (y where foliage starts). */
export const TREE_FOLIAGE_BOTTOM = 0.42;
export const TREE_PARTICLES = 14000;
/** Share of particles placed deep inside the canopy (dim fill so tiers read as volumes). */
export const TREE_INNER_SHARE = 0.2;
/** Share of particles forming the bright frosted rim along the bottom edge of each tier. */
export const TREE_RIM_SHARE = 0.16;
/** World-space particle size; multiplied by aSize in [0.6, 1.6]. */
export const TREE_PARTICLE_SIZE = 0.036;
export const TREE_INTENSITY = 0.75;
export const TREE_FROST_COLOR = '#d8f3ff';
export const TREE_INNER_CONE_COLOR = '#0a2e1f';
/** Inner cone base radius as a fraction of TREE_RADIUS (kept inside the particle shell). */
export const TREE_INNER_CONE_RADIUS = 0.45;
export const TREE_INNER_CONE_OPACITY = 0.9;
export const TRUNK_RADIUS = 0.18;
export const TRUNK_HEIGHT = 0.6;
export const TRUNK_COLOR = '#3b2414';

// ---------- String lights (plan 04) ----------
export const LIGHT_COUNT = 220;
export const LIGHT_TURNS = 4.5;
export const LIGHT_OFFSET = 1.02;
export const LIGHT_SIZE = 0.062;
/** Rendered quad is larger than the bulb so the halo fits. */
export const LIGHT_HALO_SCALE = 3.2;
export const LIGHT_INTENSITY = 1.45;
export const LIGHT_WIRE_COLOR = '#ffd166';
export const LIGHT_WIRE_OPACITY = 0.25;
export const TREE_POINT_LIGHT = { color: '#ffcf70', intensity: 3, distance: 4, decay: 1.4, y: 1.2 };
export const HEMI_LIGHT = { sky: '#8fb0ff', ground: '#0b1026', intensity: 0.7 };

// ---------- Star (plan 04) ----------
export const STAR_OUTER_RADIUS = 0.32;
export const STAR_INNER_RADIUS = 0.14;
export const STAR_DEPTH = 0.06;
export const STAR_Y_OFFSET = 0.22;
export const STAR_EMISSIVE_LOCKED = 0.6;
export const STAR_EMISSIVE_UNLOCKED = 2.2;
export const STAR_SPIN_SPEED = 0.6;
export const STAR_HALO_LOCKED = 0.5;
export const STAR_HALO_UNLOCKED = 1.6;
export const STAR_SPARKLES = 120;
export const STAR_TRANSITION_S = 1.2;
export const STAR_HIT_RADIUS = 0.5;

// ---------- Snow (plan 04) ----------
export const SNOW_COUNT = 1200;
export const SNOW_NEAR_COUNT = 150;
export const SNOW_BOX = { x: 14, y: 8, z: 14 };
export const SNOW_SIZE = 0.045;
export const SNOW_NEAR_SIZE = 0.055;
export const SNOW_ALPHA = 0.7;
export const SNOW_FALL_SPEED: [number, number] = [0.25, 0.6];

// ---------- Sky, mountains, ground (plan 04) ----------
/**
 * Sky gradient stops (top → horizon). Lighter than the CSS tokens on purpose: ACES tone mapping in
 * the OutputPass darkens deep blues, so these are pre-compensated to land near --bg-deep/--bg-horizon.
 */
export const SKY_GRADIENT: ReadonlyArray<[number, string]> = [
  [0, '#0e1747'],
  [0.55, '#1a2766'],
  [1, '#3a4f96'],
];
export const SKY_STARS = 300;
export const SKY_STAR_RADIUS = 45;
export const MOUNTAIN_LAYERS: ReadonlyArray<{
  radius: number;
  height: number;
  base: number;
  color: string;
  snowCap: string;
  seed: number;
}> = [
  { radius: 38, height: 11, base: -1.5, color: '#2c3f80', snowCap: '#9fb3e8', seed: 11 },
  { radius: 30, height: 7, base: -1.5, color: '#1b2a5c', snowCap: '#7d92cc', seed: 23 },
];
export const GROUND_RADIUS = 40;
export const GROUND_COLOR = '#b9c8f0';
export const FOG_NEAR = 9;
export const FOG_FAR = 18;

// ---------- Post FX (plan 04) ----------
// radius tuned down from plan 04 (0.4): the widest mip produced a grey haze over the tree.
export const BLOOM = { strength: 0.55, radius: 0.15, threshold: 0.85 };
export const BLOOM_MID_STRENGTH = 0.35;
export const PERF_SAMPLE_S = 2;
export const PERF_MID_FPS = 50;
export const PERF_LOW_FPS = 45;

// ---------- Camera rig (plan 05) ----------
export const CAMERA_TARGET = { x: 0, y: 1.9, z: 0 };
export const CAMERA_DEFAULT_DISTANCE = 7.2;
/** atan((2.1 - 1.9) / 7.2): camera at (0, 2.1, 7.2) looking at (0, 1.9, 0). */
export const CAMERA_DEFAULT_PITCH = Math.atan2(0.2, 7.2);
export const PITCH_MIN = -0.15;
export const PITCH_MAX = 0.35;
export const DISTANCE_MIN = 4.5;
export const DISTANCE_MAX = 10;
/** Tree (plus margin) must fit this fraction of the viewport width on narrow screens. */
export const CAMERA_FIT_WIDTH = 0.92;
export const YAW_DAMPING = 0.92; // per 1/60 s
export const AUTO_ROTATE_SPEED = 0.08; // rad/s
export const AUTO_ROTATE_IDLE_S = 4;
export const AUTO_ROTATE_EASE_S = 1;
export const CAMERA_FLY_S = 1.0;

// ---------- Gestures (plan 05) ----------
export const DRAG_THRESHOLD_PX = 6;
export const TAP_MAX_MS = 250;
export const TAP_MAX_MOVE_PX = 8;
export const DOUBLE_TAP_MAX_MS = 320;
export const DOUBLE_TAP_MAX_DIST_PX = 24;
export const SWIPE_MIN_PX = 48;
export const SWIPE_MAX_MS = 600;
export const SWIPE_MAX_ANGLE_DEG = 35;
export const YAW_PER_PX = 0.0062;
export const PITCH_PER_PX = 0.0025;
export const WHEEL_ZOOM_PER_PX = 0.0012;

// ---------- Picking (plan 05) ----------
export const LAYER_PICKABLE = 1;
export const HIT_PROXY_SCALE = 1.4;
