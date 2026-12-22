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
/** Fog distances for CAMERA_DEFAULT_DISTANCE; shifted by (fitted distance − 7.2) at runtime. */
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
export const CAMERA_TARGET = { x: 0, y: 1.85, z: 0 };
export const CAMERA_DEFAULT_DISTANCE = 7.2;
/**
 * M4: looks slightly down (was atan(0.2 / 7.2) ≈ 0.028) so the gift ring under the tree reads as a
 * ring and the boxes behind the trunk peek out (plan 00 review note).
 */
export const CAMERA_DEFAULT_PITCH = 0.1;
export const PITCH_MIN = -0.15;
export const PITCH_MAX = 0.35;
/**
 * Lowest camera height above the ground (m). Pitching down while zoomed out used to sink the camera
 * below the ground disc (single-sided, so it vanished and the sky showed underneath).
 */
export const CAMERA_MIN_HEIGHT = 0.6;
export const DISTANCE_MIN = 4.5;
/** Plan 05 had 10; the fitted default on a 430×932 viewport needs ≈ 12.2 to frame all 5 boxes. */
export const DISTANCE_MAX = 12.5;
/** The fitted width must fill at most this fraction of the viewport (margin on both sides). */
export const CAMERA_FIT_WIDTH = 0.95;
/**
 * Widest thing to frame at the default view: the gift boxes at ±72° from the front
 * (BOX_RING_RADIUS·sin 72° + half a rotated, scaled box ≈ 2.22 m, 0.59 m in front of the trunk).
 */
export const CAMERA_FIT_HALF_WIDTH = 2.22;
export const CAMERA_FIT_DEPTH = 0.59;
export const YAW_DAMPING = 0.92; // per 1/60 s
export const AUTO_ROTATE_SPEED = 0.08; // rad/s
export const AUTO_ROTATE_IDLE_S = 4;
export const AUTO_ROTATE_EASE_S = 1;
export const CAMERA_FLY_S = 1.0;

// ---------- Intro fly-in after the start screen (plan 10) ----------
/**
 * Plan 10 says "from distance 12" — that was 12 / 7.2 ≈ 1.67× the designed default distance. The
 * default is now fitted to the viewport (≈ 12.2 on a 430×932 phone), so the intro starts at a
 * multiple of the fitted default instead; 1.45× keeps the tree out of the thickest fog.
 */
export const INTRO_DISTANCE_FACTOR = 1.45;
/** "pitch .4" in plan 10, clamped by the rig to PITCH_MAX. */
export const INTRO_PITCH = PITCH_MAX;
export const INTRO_S = 2;
export const INTRO_REDUCED_S = 0.3;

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

// ---------- Assets (plan 12) ----------
/**
 * Resolve a path inside public/ against Vite's base URL (GitHub Pages serves under /<repo>/).
 * Never hardcode "/images/..." in code; always go through this helper.
 */
export function assetUrl(path: string): string {
  if (/^(?:[a-z]+:)?\/\//i.test(path) || path.startsWith('data:')) return path;
  const base = import.meta.env.BASE_URL || '/';
  return base.replace(/\/?$/, '/') + path.replace(/^\/+/, '');
}

// ---------- Cards on the tree (plan 06) ----------
export const CARD_WIDTH = 0.34;
export const CARD_HEIGHT = 0.44;
/** Cards 1..9 are spread over [min, max] × TREE_HEIGHT in 9 equal bands, jittered by ±jitter·H. */
export const CARD_Y_RANGE: [number, number] = [0.22, 0.86];
export const CARD_Y_JITTER = 0.03;
export const CARD_THETA_JITTER = 0.25;
/** ρ = (outermost tiered radius around the card's height) × this. */
export const CARD_RADIUS_FACTOR = 1.06;
export const CARD_MIN_DISTANCE = 0.45;
export const CARD_LAYOUT_ATTEMPTS = 20;
export const CARD_TILT = (5 * Math.PI) / 180;
export const CARD_SWAY_AMPLITUDE = 0.06;
export const CARD_SWAY_SPEED = 1.3;
/** Unviewed cards pulse 1 ↔ 1.04 every 2 s. */
export const CARD_PULSE = 0.04;
export const CARD_PULSE_PERIOD_S = 2;
/** Hanging string: from the card top up to (ρ·0.8, y + 0.18) on the canopy. */
export const CARD_STRING_INSET = 0.8;
export const CARD_STRING_RISE = 0.18;
export const CARD_STRING_OPACITY = 0.6;
/** Card face brightness multiplier: keeps cream under the bloom threshold so text stays crisp. */
export const CARD_FACE_BRIGHTNESS = 0.82;
/** Far-side cards blend toward the dark canopy colour, keeping this much of their own colour. */
export const CARD_HIDDEN_SHADE = 0.04;
/** Canvas cell per card in the texture atlas (≈ card aspect 0.34:0.44). */
export const CARD_TEXTURE_CELL = { w: 396, h: 512 };
export const CARD_TEXTURE_ANISOTROPY = 4;
export const CARD_GLOW_SIZE = 0.75;
/** Hit proxy size (plan 06: 0.5 × 0.6). */
export const CARD_HIT_SIZE = { w: 0.5, h: 0.6 };
/** Pick occluder (invisible cone on the PICKABLE layer) so cards behind the tree aren't tappable. */
export const PICK_OCCLUDER_RADIUS = 0.5;

// Card open / close choreography (plan 06)
export const CARD_FOCUS_DISTANCE = 1.6;
/** Look slightly below the card so it sits in the upper half, above the overlay panel. */
export const CARD_FOCUS_LOOK_BELOW = 0.24;
export const CARD_FLY_S = 0.9;
export const CARD_SWITCH_FLY_S = 0.6;
export const CARD_OPEN_SCALE = 1.35;
export const CARD_FLIP_S = 0.7;
/** Overlay starts opening when the camera flight is this far along. */
export const CARD_OVERLAY_AT = 0.6;
export const CARD_OVERLAY_IN_S = 0.4;
export const CARD_OVERLAY_OUT_S = 0.3;
export const CARD_CROSSFADE_S = 0.25;
export const CARD_RESTORE_S = 0.8;
/**
 * The focused 3D card dissolves while its overlay rises (CARD_OVERLAY_IN_S) and, after close, fades
 * back in over CARD_REAPPEAR_S starting at this fraction of its flip back (past edge-on).
 */
export const CARD_REAPPEAR_S = 0.45;
export const CARD_REAPPEAR_AT = 0.4;

/**
 * Upper bound for one shader warm-up step at boot. compileAsync polls KHR_parallel_shader_compile;
 * if the context is lost meanwhile the poll never completes. Warm-up only saves a hitch later, so it
 * must never hold the start button: after this the boot moves on (programs compile on first use).
 */
export const WARMUP_MAX_MS = 4_000;
/** Star unlock sequence: look up at the star. */
export const STAR_FOCUS = { yOffset: 0.2, distance: 5.5, duration: 1.2 };
/** Return to the default view this long after the unlock if the user does nothing. */
export const STAR_UNLOCK_RETURN_S = 2;
/** Tapping the unlocked star: fly close to the top, star "blooms". */
export const TOP_FOCUS_DISTANCE = 3.2;
/** Aim this far below the star so it stays visible above the (tall) card-10 panel. */
export const TOP_FOCUS_LOOK_BELOW = 0.7;
export const STAR_BLOOM_SCALE = 1.6;
export const STAR_BURST_PARTICLES = 200;
export const STAR_BURST_S = 1.4;
export const CONFETTI_PIECES = 42;
export const CONFETTI_S = 3;

// ---------- UI (plan 03) ----------
export const TOAST_MS = 2500;
export const HINT_DELAY_S = 1.5;
export const HINT_SHOW_S = 3;

// ---------- Gift boxes (plan 07) ----------
export const BOX_RING_RADIUS = 1.9;
/** Angle step between boxes (5 boxes → 72°). */
export const BOX_ANGLE_STEP = (72 * Math.PI) / 180;
/**
 * Ring offset relative to card 1's angle (plan 07 uses a fixed +20°; see "Ghi chú implement"):
 * 0 puts one box front-centre at the default view (card 1 facing the camera) so all 5 are framed.
 */
export const BOX_ANGLE_OFFSET = 0;
/** Seeded spin around Y (±25°) and size jitter (0.9–1.15). */
export const BOX_SPIN_JITTER = (25 * Math.PI) / 180;
export const BOX_SCALE_RANGE: [number, number] = [0.9, 1.15];
export const BOX_SIZE = { w: 0.5, h: 0.4, d: 0.5 };
export const BOX_LID = { w: 0.54, h: 0.09, d: 0.54 };
export const BOX_RIBBON_WIDTH = 0.08;
/** Paper bands sit this far outside the body to avoid z-fighting. */
export const BOX_WRAP_OFFSET = 0.004;
export const BOX_HIT_SIZE = 0.7;
export const BOX_LID_OPEN_ANGLE = (110 * Math.PI) / 180;
export const BOX_BOB = { amount: 0.03, period: 2.4 };
export const BOX_PATTERN_CELL = 256;
/** Albedo-proportional self-illumination so camera-facing sides stay readable. */
export const BOX_SELF_LIGHT = 0.35;
/** Ground glow under each box (fake AO + light pool). */
export const BOX_GROUND_GLOW_SIZE = 1.1;
export const BOX_INNER_GLOW_SIZE = 0.9;
export const BOX_ICON_SIZE = 0.3;

// Tear flow (plan 07)
export const GIFT_FOCUS = { lift: 0.55, scale: 1.3, lookUp: 0.08, distance: 2.9, pitch: 0.25 };
export const GIFT_FOCUS_S = 0.9;
/** Other boxes fade to this opacity while one is focused. */
export const GIFT_OTHERS_OPACITY = 0.25;
export const GIFT_WRAP_FLY = { distance: 0.9, drop: 0.6, duration: 0.65 };
export const GIFT_WRONG_SHAKE = { angle: (6 * Math.PI) / 180, duration: 0.35 };
export const GIFT_LID_OPEN_S = 0.5;
/** Reveal starts this long after the lid opened. */
export const GIFT_REVEAL_DELAY_S = 0.4;
export const GIFT_POINT_LIGHT = { color: '#ffc861', peak: 2, rest: 0.6, distance: 2.2 };
export const GIFT_CONFETTI = { count: 120, duration: 1.8, speed: [0.9, 1.9] as [number, number] };
export const GIFT_BIG_CONFETTI = { count: 360, duration: 3, speed: [1.6, 3.4] as [number, number] };
/** Camera while a reveal panel is up: farther back, aiming below the box so it sits above the panel. */
export const GIFT_REVEAL_VIEW = { distance: 5.2, lookBelow: 0.45, duration: 0.7 };
export const GIFT_CLOSE_S = 0.3;
export const GIFT_RESTORE_S = 0.8;
/** Single tap on a wrapped box: show the "double tap" hint after the double-tap window passed. */
export const GIFT_TAP_HINT_DELAY_MS = 380;

// Reveals (plan 07)
export const JUMPSCARE_S = 1.5;
export const JUMPSCARE_REDUCED_S = 0.8;
/**
 * Toy reveal (plan 07). Placed every frame so its centre projects to the middle of the phone screen
 * (or of the free area above the panel), `fit.distance` m in front of the camera (in front of the
 * opened box), and sized to fit: `fit` fractions are of the free half
 * height / screen width; `tilt` covers wobble + some drag tilt. `light` = baked studio light.
 */
export const TOY_FLOAT = {
  spin: 0.6,
  wobble: 0.08,
  color: '#c68a62',
  fit: { distance: 2.4, fillHeight: 0.78, fillWidth: 0.9, tilt: 0.2, bob: 0.04 },
  light: { ambient: 0.1, key: 0.7, fill: 0.1, spec: 0.25, rim: 0.2 },
};
export const HEARTS_COUNT = 25;
